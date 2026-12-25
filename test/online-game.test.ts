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

test('steal hides wrong typed guess, uses half time, supports claimSteal, and prevents double-cell turn swing', () => {
  const g = G.newGame(opts());
  const fares = player('fares', 'green');
  const saad = player('saad', 'orange');
  const faisal = player('faisal', 'orange');
  const rosters: G.OnlineRosters = { green: [fares], orange: [saad, faisal] };

  // Green's turn to pick
  assert.equal(g.turn, 'green');
  const cellId = firstNeutral(g);
  G.pickCell(g, cellId, 0, rosters);
  G.buzz(g, fares, open(g), rosters);

  const wrongAt = open(g, 1000);
  G.answer(g, fares, 'تخمين قريب خاطئ', wrongAt, rosters);

  assert.equal(g.q!.stage, 'steal');
  assert.equal(g.q!.answeringTeam, 'orange');
  // Half-time steal for 15s -> 8s (8000ms)
  assert.equal(g.q!.deadline, wrongAt + 8_000);

  // Wrong guess MUST stay hidden from players during steal!
  const playerViewDuringSteal = G.viewOf(g, { seesAnswer: false })!.question!;
  assert.deepEqual(playerViewDuringSteal.wrongGuesses, []);

  // Saad claims the steal for Orange, locking out accidental collision from Faisal
  assert.deepEqual(G.claimSteal(g, saad), { ok: true });
  assert.ok('error' in G.claimSteal(g, faisal), 'second teammate cannot overwrite claim');
  assert.ok('error' in G.answer(g, faisal, rightAnswer(g), wrongAt + 500, rosters));
  assert.deepEqual(G.answer(g, saad, rightAnswer(g), wrongAt + 500, rosters), { ok: true });

  // Once resolved, wrong guesses are revealed to everyone
  const resolvedView = G.viewOf(g, { seesAnswer: false })!.question!;
  assert.equal(resolvedView.wrongGuesses.length, 1);

  // Orange stole Green's pick -> Green gets the next pick (no 2-cell snowball for Orange!)
  G.tick(g, wrongAt + 500 + G.RESULT_PAUSE_MS, rosters);
  assert.equal(g.turn, 'green');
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
  check('steal');
  G.judge(g, true, null, 3_000, 'orange', rosters);
  check('resolved');
});

test('presenter reads: buzzer opens on the first word, and the steal clock waits for a full re-read', () => {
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

  // Fares runs out of time just before the presenter taps "wrong": Orange must keep its steal
  G.tick(g, 1_050 + 15_000, rosters);
  assert.equal(g.q!.stage, 'steal');
  assert.ok('error' in G.judge(g, false, fares, 16_100, 'green', rosters));
  assert.equal(g.q!.stage, 'steal');

  assert.equal(g.q!.deadline, null);
  assert.equal(G.tick(g, 10 * 60_000), false, 'the steal clock waits for the presenter');
  assert.deepEqual(G.startStealClock(g, 30_000), { ok: true });
  assert.equal(g.q!.deadline, 38_000);
  assert.ok('error' in G.startStealClock(g, 31_000), 'the clock cannot be restarted');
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
