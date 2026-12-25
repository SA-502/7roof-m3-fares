import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../server/online/game';
import * as R from '../server/online/rooms';
import { DEFAULT_CATEGORIES } from '../src/types/game';
import { createBoard, findWinningPath, replaceCellLetter } from '../src/utils/hexLogic';
import { isArabicAnswerMatch } from '../src/data/questionsBank';

const opts = (judging: 'auto' | 'host' = 'auto'): G.GameOptions => ({
  judging,
  answerSeconds: 15,
  categories: [...DEFAULT_CATEGORIES],
  size: 5,
});

const player = (id: string, seat: 'green' | 'orange'): G.Contestant => ({
  id,
  name: id,
  seat,
  correct: 0,
});

const firstNeutral = (g: G.Game) => g.cells.find((c) => c.owner === 'neutral')!.id;
const open = (g: G.Game, extra = 0) => g.q!.buzzOpensAt + extra;
const rightAnswer = (g: G.Game) => g.q!.question.answer;

test('hex rhombus geometry is 100% transpose-symmetric between Green and Orange', () => {
  const size = 5;
  for (let trial = 0; trial < 200; trial++) {
    const boardA = createBoard(size);
    for (const c of boardA) {
      c.owner = Math.random() < 0.5 ? 'green' : 'orange';
    }
    // Transpose (row, col) <-> (col, row) and swap colors
    const boardB = boardA.map((c) => {
      const src = boardA.find((x) => x.row === c.col && x.col === c.row)!;
      return {
        ...c,
        owner: src.owner === 'green' ? ('orange' as const) : ('green' as const),
      };
    });
    const greenWinsA = findWinningPath(boardA, size, 'green') !== null;
    const orangeWinsB = findWinningPath(boardB, size, 'orange') !== null;
    assert.equal(greenWinsA, orangeWinsB, 'exact isomorphism under transpose');
  }
});

test('open buzzer + 1-question cooldown prevents one fast player from monopolizing', () => {
  const g = G.newGame(opts());
  const fares = player('fares', 'green');
  const manshar = player('manshar', 'green');
  const saad = player('saad', 'orange');
  const faisal = player('faisal', 'orange');
  const rosters: G.OnlineRosters = {
    green: [fares, manshar],
    orange: [saad, faisal],
  };

  // Q1: Fares buzzes and wins the cell for Green
  const c1 = firstNeutral(g);
  assert.deepEqual(G.pickCell(g, c1, 0, rosters), { ok: true });
  assert.deepEqual(G.buzz(g, fares, open(g), rosters), { ok: true });
  assert.deepEqual(G.answer(g, fares, rightAnswer(g), open(g, 1), rosters), { ok: true });
  assert.equal(g.cells.find((c) => c.id === c1)!.owner, 'green');
  G.tick(g, open(g, 1) + G.RESULT_PAUSE_MS, rosters);
  assert.equal(g.turn, 'orange', 'Orange lost the cell, so Orange picks next');

  // Q2: Fares is on 1-question cooldown; Manshar, Saad, and Faisal can buzz
  const c2 = firstNeutral(g);
  assert.deepEqual(G.pickCell(g, c2, 50_000, rosters), { ok: true });
  assert.deepEqual(g.q!.cooldownPlayerIds, ['fares']);
  assert.ok('error' in G.buzz(g, fares, open(g), rosters), 'Fares rests for 1 question');
  assert.deepEqual(G.buzz(g, saad, open(g, 1), rosters), { ok: true }, 'Saad can buzz');
  assert.deepEqual(G.answer(g, saad, rightAnswer(g), open(g, 2), rosters), { ok: true });
  G.tick(g, open(g, 2) + G.RESULT_PAUSE_MS, rosters);

  // Q3: Fares is free again, and Saad now rests for 1 question!
  const c3 = firstNeutral(g);
  assert.deepEqual(G.pickCell(g, c3, 100_000, rosters), { ok: true });
  assert.deepEqual(g.q!.cooldownPlayerIds, ['saad']);
  assert.deepEqual(G.buzz(g, fares, open(g), rosters), { ok: true }, 'Fares is eligible again');

  // Single-player bypass: if Faisal goes offline, Saad is NOT locked out on Q4
  G.answer(g, fares, rightAnswer(g), open(g, 1), rosters);
  G.tick(g, open(g, 1) + G.RESULT_PAUSE_MS, rosters);
  const soloGreenRosters: G.OnlineRosters = { green: [fares], orange: [saad, faisal] };
  G.pickCell(g, firstNeutral(g), 150_000, soloGreenRosters);
  assert.deepEqual(g.q!.cooldownPlayerIds, [], 'solo online player never gets locked out');
});

test('after a miss: the other team may buzz, then it is open to everyone (auto mode, capped)', () => {
  const g = G.newGame(opts());
  const fares = player('fares', 'green');
  const saad = player('saad', 'orange');
  const faisal = player('faisal', 'orange');
  const rosters: G.OnlineRosters = { green: [fares], orange: [saad, faisal] };
  const view = () => G.viewOf(g, { seesAnswer: false })!.question!;

  G.pickCell(g, firstNeutral(g), 0, rosters);
  G.buzz(g, fares, open(g), rosters);
  let t = open(g, 1_000);
  G.answer(g, fares, 'تخمين قريب خاطئ', t, rosters);

  assert.deepEqual([view().stage, view().chance, view().buzzTeam], ['buzz', 'second', 'orange']);
  assert.deepEqual(view().wrongGuesses, [], 'the wrong guess stays hidden while the question is live');
  assert.ok('error' in G.buzz(g, fares, t + 5_000, rosters), 'only the other team for now');

  // Orange lets it pass: open to everyone, including Fares again
  t += G.SECOND_CHANCE_MS;
  G.tick(g, t, rosters);
  assert.deepEqual([view().stage, view().chance, view().buzzTeam], ['buzz', 'open', null]);
  const end = t + G.OPEN_WINDOW_MS;
  assert.equal(g.q!.deadline, end);
  assert.deepEqual(G.buzz(g, fares, t + 1, rosters), { ok: true });
  G.answer(g, fares, 'خطأ ثاني', t + 2, rosters);
  assert.ok('error' in G.buzz(g, fares, t + 3, rosters), 'short wait so others get a go');
  assert.deepEqual(G.buzz(g, faisal, t + 3, rosters), { ok: true });
  G.answer(g, faisal, 'خطأ ثالث', t + 4, rosters);
  assert.equal(g.q!.deadline, end, 'misses do not extend the open time');
  assert.deepEqual(G.buzz(g, fares, t + 4_000, rosters), { ok: true });
  G.answer(g, fares, rightAnswer(g), t + 4_001, rosters);
  assert.equal(g.q!.result!.winner, 'green');
  assert.equal(view().wrongGuesses.length, 3);
});

test('auto open time ends even if someone is mid-answer when it runs out', () => {
  const g = G.newGame(opts());
  const fares = player('fares', 'green');
  const saad = player('saad', 'orange');
  const rosters: G.OnlineRosters = { green: [fares], orange: [saad] };
  G.pickCell(g, firstNeutral(g), 0, rosters);
  G.buzz(g, fares, open(g), rosters);
  G.answer(g, fares, 'خطأ', open(g, 1), rosters);
  G.buzz(g, saad, open(g, 2), rosters);
  G.answer(g, saad, 'خطأ', open(g, 3), rosters);
  const end = g.q!.openUntil!;
  G.buzz(g, fares, end - 1, rosters);
  assert.equal(G.tick(g, end, rosters), false, 'they still get their answer time');
  G.tick(g, end + 15_000, rosters);
  assert.equal(g.q!.stage, 'resolved');
});

test('unanswered question refreshes cell letter and alternates turn', () => {
  const g = G.newGame(opts());
  const target = g.cells[0];
  const beforeLetter = target.letter;
  G.pickCell(g, target.id, 0);
  const tTimeout = open(g, G.BUZZ_WINDOW_MS);
  G.tick(g, tTimeout);
  assert.equal(g.q!.result!.winner, null);
  G.tick(g, tTimeout + G.RESULT_PAUSE_MS);
  const afterLetter = g.cells.find((c) => c.id === target.id)!.letter;
  assert.notEqual(afterLetter, beforeLetter, 'unanswered cell gets a fresh Arabic letter');
  assert.equal(g.turn, 'orange');

  const direct = replaceCellLetter(g.cells, target.id);
  assert.notEqual(direct.find((c) => c.id === target.id)!.letter, afterLetter);
});

test('auto mode swap requires consent from both teams (max once per cell)', () => {
  const g = G.newGame(opts());
  const fares = player('fares', 'green');
  const saad = player('saad', 'orange');
  G.pickCell(g, firstNeutral(g), 0);
  const firstQId = g.q!.question.id;

  // Green votes alone -> question does not change yet
  assert.deepEqual(G.voteSwap(g, fares, 500), { ok: true });
  assert.equal(g.q!.question.id, firstQId);
  assert.deepEqual(g.q!.swapVotes, { green: true, orange: false });

  // Orange agrees -> question swaps immediately
  assert.deepEqual(G.voteSwap(g, saad, 800), { ok: true });
  assert.notEqual(g.q!.question.id, firstQId);
  assert.equal(g.q!.swapped, true);

  // Second swap on the same cell is blocked
  assert.ok('error' in G.voteSwap(g, fares, 900));
});

test('smart Arabic answer matcher fixes multi-word exploits and supports famous names', () => {
  // Exact, ال-stripping across all words, hamza, taa marbuta, typos
  assert.ok(isArabicAnswerMatch('الاحساء', 'الأحساء'));
  assert.ok(isArabicAnswerMatch('احساء', 'الأحساء'));
  assert.ok(isArabicAnswerMatch('بوصله', 'بوصلة'));
  assert.ok(isArabicAnswerMatch('تلسكب', 'تلسكوب'));
  assert.ok(isArabicAnswerMatch('ديناصوز', 'ديناصور'));
  assert.ok(isArabicAnswerMatch('حفر باطن', 'حفر الباطن'));
  assert.ok(isArabicAnswerMatch('خليج عربي', 'الخليج العربي'));

  // Famous multi-word names & titles
  assert.ok(isArabicAnswerMatch('أبو بكر', 'أبو بكر الصديق'));
  assert.ok(isArabicAnswerMatch('عمر', 'عمر بن الخطاب'));
  assert.ok(isArabicAnswerMatch('خالد', 'خالد بن الوليد'));
  assert.ok(isArabicAnswerMatch('ميسي', 'ليونيل ميسي'));
  assert.ok(isArabicAnswerMatch('صلاح', 'محمد صلاح'));
  assert.ok(isArabicAnswerMatch('مكة', 'مكة المكرمة'));
  assert.ok(isArabicAnswerMatch('القرآن', 'القرآن الكريم'));

  // Generic single-word exploits MUST be rejected!
  assert.ok(!isArabicAnswerMatch('أبو', 'أبو بكر الصديق'), 'generic أبو alone rejected');
  assert.ok(!isArabicAnswerMatch('ظهران', 'ظهران الجنوب'), 'different city ظهران rejected');
  assert.ok(!isArabicAnswerMatch('الحجر', 'الحجر الأسود'), 'generic الحجر alone rejected');
  assert.ok(!isArabicAnswerMatch('الربع', 'الربع الخالي'), 'generic الربع alone rejected');
  assert.ok(!isArabicAnswerMatch('الخليج', 'الخليج العربي'), 'generic الخليج alone rejected');
  assert.ok(!isArabicAnswerMatch('حفر', 'حفر الباطن'), 'generic حفر alone rejected');
  assert.ok(!isArabicAnswerMatch('كرة', 'كرة السلة'), 'generic كرة alone rejected');
  assert.ok(!isArabicAnswerMatch('ذو', 'ذو القرنين'), 'generic ذو alone rejected');
  assert.ok(!isArabicAnswerMatch('ثوم', 'ثور'));
});

test('rooms: custom team names, multi-category settings, mid-round seat lock, presenter mode', () => {
  const room = R.createRoom()!;
  const p1 = (R.joinRoom(room, null, '  فارس  ', ['bank-أ-0']) as { player: R.Player }).player;
  const p2 = (R.joinRoom(room, null, 'سعد') as { player: R.Player }).player;
  p1.connected = 1;
  p2.connected = 1;

  assert.ok(room.seenIds.has('bank-أ-0'));
  assert.deepEqual(
    R.updateSettings(room, {
      greenName: 'صقور الشمال',
      orangeName: 'نجوم الجنوب',
      categories: ['world', 'sports', 'riddles'],
    }),
    { ok: true }
  );
  assert.equal(room.settings.greenName, 'صقور الشمال');
  assert.deepEqual(room.settings.categories, ['world', 'sports', 'riddles']);

  assert.deepEqual(R.startGame(room), { ok: true });
  assert.ok(room.game!.usedIds.has('bank-أ-0'), 'seeded seenIds carried into game');
  assert.ok('error' in R.setSeat(room, p1, 'orange'), 'cannot switch teams mid-round');

  R.backToLobby(room);
  R.updateSettings(room, { judging: 'host' });
  assert.equal(p1.seat, 'spectator', 'owner becomes neutral presenter');
  assert.ok('error' in R.startGame(room), 'needs at least 1 player per team besides presenter');
  R.joinRoom(room, null, 'نورة');
  assert.deepEqual(R.startGame(room), { ok: true });
  R.rooms.delete(room.code);
});

const oralOpts = (): G.GameOptions => ({ ...opts('host'), presenterReads: true });

test('presenter reads: the question text and id never reach players or displays', () => {
  const g = G.newGame(oralOpts());
  const fares = player('fares', 'green');
  const saad = player('saad', 'orange');
  const rosters: G.OnlineRosters = { green: [fares], orange: [saad] };
  const { question: text } = (G.pickCell(g, firstNeutral(g), 0, rosters), g.q!.question);

  const check = (stage: string) => {
    assert.equal(g.q!.stage, stage);
    const seen = G.viewOf(g, { seesAnswer: false })!.question!;
    assert.equal(seen.text, null);
    assert.ok(!JSON.stringify(seen).includes(text), `text leaked in ${stage}`);
    if (stage !== 'resolved') {
      assert.equal(seen.id, null);
      assert.equal(seen.answer, null);
      assert.equal(seen.hint, null);
    }
    assert.equal(G.viewOf(g, { seesAnswer: true })!.question!.text, text);
  };

  check('ready');
  G.startReading(g, 1_000);
  check('buzz');
  G.buzz(g, fares, 1_500, rosters);
  check('answer');
  G.judge(g, false, fares, 2_000, 'green', rosters);
  check('buzz');
  G.judge(g, true, null, 3_000, 'orange', rosters);
  check('resolved');
});

test('presenter reads: buzz may interrupt, then second chance, then open time with no clock', () => {
  const g = G.newGame(oralOpts());
  const fares = player('fares', 'green');
  const saad = player('saad', 'orange');
  const rosters: G.OnlineRosters = { green: [fares], orange: [saad] };
  G.pickCell(g, firstNeutral(g), 0, rosters);

  assert.ok('error' in G.buzz(g, fares, 500, rosters), 'locked until the presenter starts');
  assert.ok('error' in G.judge(g, true, null, 500, 'green', rosters));
  assert.equal(G.tick(g, 10 * 60_000), false, 'no clock runs while the presenter prepares');
  assert.deepEqual(G.swapQuestion(g, 600), { ok: true });
  assert.equal(g.q!.stage, 'ready', 'a swapped question is prepared again');

  assert.deepEqual(G.startReading(g, 1_000), { ok: true });
  assert.ok('error' in G.startReading(g, 1_100), 'double tap is harmless');
  assert.ok(g.q!.deadline! > 1_000 + G.BUZZ_WINDOW_MS, 'reading time is added to the window');
  assert.deepEqual(G.buzz(g, fares, 1_050, rosters), { ok: true }, 'may interrupt the reading');

  // Fares runs out of time just before the presenter taps "wrong": Orange must keep its chance
  G.tick(g, 16_050, rosters);
  assert.equal(g.q!.buzzTeam, 'orange');
  assert.ok(g.q!.deadline! > 16_050 + G.SECOND_CHANCE_MS, 'time to hear the question again');
  assert.ok('error' in G.judge(g, false, fares, 16_100, 'green', rosters));
  G.buzz(g, saad, 16_200, rosters);
  assert.ok('error' in G.judge(g, false, saad, 16_300, 'green', rosters));
  assert.equal(g.q!.answeringTeam, 'orange');

  G.judge(g, false, saad, 17_000, 'orange', rosters);
  assert.equal(g.q!.chance, 'open');
  assert.equal(g.q!.deadline, null);
  assert.equal(G.tick(g, 60 * 60_000, rosters), false, 'open time never runs out with a presenter');
  assert.deepEqual(G.buzz(g, fares, 60 * 60_000, rosters), { ok: true });
});

test('undo takes back each presenter step, including a won round, and a double tap takes back one', () => {
  const g = G.newGame(oralOpts());
  const fares = player('fares', 'green');
  const saad = player('saad', 'orange');
  const rosters: G.OnlineRosters = { green: [fares], orange: [saad] };
  const last = () => G.viewOf(g, { seesAnswer: true })!.undo!;

  // Green is one cell away from winning
  const target = g.cells.find((c) => c.row === 4 && c.col === 0)!.id;
  g.cells = g.cells.map((c) => (c.col === 0 && c.id !== target ? { ...c, owner: 'green' } : c));
  G.pickCell(g, target, 0, rosters);
  const text = g.q!.question.question;
  G.startReading(g, 1_000);
  G.buzz(g, fares, 2_000, rosters);
  G.judge(g, true, fares, 3_000, 'green', rosters);
  G.tick(g, 3_000 + G.RESULT_PAUSE_MS, rosters);
  assert.equal(g.phase, 'over', 'this board is won by that verdict');
  assert.deepEqual([g.scores.green, fares.correct, g.roundStats.green.correct], [1, 1, 1]);
  assert.equal(G.viewOf(g, { seesAnswer: false })!.undo, null, 'players are not offered undo');

  // Wrong tap: take the verdict back
  const step = last();
  assert.deepEqual(G.undo(g, step.id, 20_000), { ok: true });
  assert.ok('error' in G.undo(g, step.id, 20_001), 'double tap');
  assert.deepEqual([g.phase, g.q!.stage, g.winner], ['question', 'answer', null]);
  assert.deepEqual([g.scores.green, fares.correct, g.roundStats.green.correct], [0, 0, 0]);
  assert.equal(g.q!.question.question, text);
  assert.equal(g.cells.find((c) => c.id === target)!.owner, 'neutral');
  assert.ok(g.q!.deadline! >= 20_000 + G.UNDO_MIN_MS, 'the clock leaves time to judge again');

  // Wrong verdict → undo → the answering player is back
  G.judge(g, false, fares, 21_000, 'green', rosters);
  assert.equal(g.q!.chance, 'second');
  G.undo(g, last().id, 22_000);
  assert.deepEqual([g.q!.stage, g.q!.answeringPlayerId, g.q!.chance], ['answer', 'fares', 'first']);
  assert.equal(g.roundStats.green.wrong, 0);

  // Skip, then the board moved on to another letter: undo returns first to the pick, then to the question
  G.skip(g, 23_000);
  G.tick(g, 23_000 + G.RESULT_PAUSE_MS, rosters);
  G.pickCell(g, firstNeutral(g), 30_000, rosters);
  G.undo(g, last().id, 31_000);
  assert.equal(g.phase, 'pick');
  G.undo(g, last().id, 32_000);
  assert.deepEqual([g.q!.question.question, g.q!.stage], [text, 'answer']);

  // Back to the start of the letter, and nothing is left to undo
  G.undo(g, last().id, 33_000);
  assert.equal(g.phase, 'pick');
  assert.deepEqual(g.pickCounts, { green: 0, orange: 0 });
  assert.equal(G.viewOf(g, { seesAnswer: true })!.undo, null);
});

test('presenter keeps the role through a short disconnect, then the open question is dropped', () => {
  const room = R.createRoom()!;
  const join = (name: string) => {
    const p = (R.joinRoom(room, null, name) as { player: R.Player }).player;
    p.connected = 1;
    return p;
  };
  const host = join('المقدم');
  const others = [join('سعد'), join('نورة'), join('فهد')];
  R.updateSettings(room, { judging: 'host' });
  assert.equal(room.settings.presenterReads, true, 'presenter-only is the default with a presenter');
  R.startGame(room);
  const g = room.game!;
  G.pickCell(g, firstNeutral(g), 0, R.onlineRosters(room));

  host.connected = 0;
  host.offlineSince = 1_000;
  R.ensureOnlineOwner(room, 1_000 + R.PRESENTER_GRACE_MS - 1);
  assert.ok(R.isPresenter(room, host));
  assert.equal(g.q!.stage, 'ready');

  R.ensureOnlineOwner(room, 1_000 + R.PRESENTER_GRACE_MS);
  assert.equal(g.q!.stage, 'resolved', 'the hidden question is burned before anyone inherits it');
  assert.ok(others.some((p) => R.isPresenter(room, p)));
  R.rooms.delete(room.code);
});
