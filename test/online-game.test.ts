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
const open = (g: G.Game, extra = 0) => g.q!.buzzOpensAt! + extra;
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

test('presenter reads aloud: question hidden from players and TV, presenter opens the buzzer', () => {
  const g = G.newGame({ ...opts('host'), spoken: true, buzzOpen: 'presenter' });
  const fares = player('fares', 'green');
  G.pickCell(g, firstNeutral(g), 1_000);

  const playerView = G.viewOf(g, { seesAnswer: false })!.question!;
  const presenterView = G.viewOf(g, { seesAnswer: true })!.question!;
  assert.equal(playerView.text, null, 'players and display never see the spoken question');
  assert.equal(playerView.spoken, true);
  assert.ok(presenterView.text, 'presenter sees the text to read it');
  assert.equal(g.q!.buzzOpensAt, null);
  assert.equal(g.q!.deadline, null, 'no buzz countdown until the presenter opens it');
  assert.ok('error' in G.buzz(g, fares, 60_000), 'buzzer locked until the presenter opens it');

  assert.deepEqual(G.openBuzzer(g, 9_000), { ok: true });
  assert.deepEqual(G.buzz(g, fares, 9_001), { ok: true });

  // Reveal shows it to everyone; resolving always shows it.
  assert.deepEqual(G.revealQuestion(g), { ok: true });
  assert.ok(G.viewOf(g, { seesAnswer: false })!.question!.text);
});

test('instant buzzer lets players buzz while the presenter is still reading', () => {
  const g = G.newGame({ ...opts('host'), spoken: true, buzzOpen: 'instant' });
  const saad = player('saad', 'orange');
  G.pickCell(g, firstNeutral(g), 0);
  assert.equal(g.q!.buzzOpensAt, G.INSTANT_OPEN_MS);
  assert.equal(g.q!.deadline, G.INSTANT_OPEN_MS + G.SPOKEN_BUZZ_WINDOW_MS);
  assert.deepEqual(G.buzz(g, saad, G.INSTANT_OPEN_MS), { ok: true });
});

test('presenter mode without a timer never times out; presenter can fix the board', () => {
  const g = G.newGame({ ...opts('host'), answerSeconds: 0, buzzOpen: 'reading' });
  const fares = player('fares', 'green');
  G.pickCell(g, firstNeutral(g), 0);
  assert.equal(g.q!.deadline, null);
  G.buzz(g, fares, open(g));
  assert.equal(g.q!.deadline, null, 'no answer countdown');
  assert.equal(G.tick(g, 10 ** 9), false, 'nothing expires on its own');
  G.judge(g, false, fares, open(g, 5));
  assert.equal(g.q!.stage, 'steal');
  assert.equal(g.q!.deadline, null, 'no steal countdown');
  G.skip(g, open(g, 6));
  G.tick(g, open(g, 6) + G.RESULT_PAUSE_MS);
  assert.equal(g.phase, 'pick');

  // Board correction between questions
  const id = firstNeutral(g);
  assert.deepEqual(G.setCellOwner(g, id, 'orange'), { ok: true });
  assert.equal(g.cells.find((c) => c.id === id)!.owner, 'orange');
  assert.deepEqual(G.setCellOwner(g, id, 'neutral'), { ok: true });
  assert.ok('error' in G.setCellOwner(g, id, 'purple'));

  // Auto mode can't run without a clock
  assert.equal(G.newGame({ ...opts('auto'), answerSeconds: 0 }).answerSeconds, 15);
});

test('owner who steps away keeps the room; it passes on only after the grace period', () => {
  const room = R.createRoom()!;
  const owner = (R.joinRoom(room, null, 'فارس') as { player: R.Player }).player;
  const other = (R.joinRoom(room, null, 'سعد') as { player: R.Player }).player;
  other.connected = 1;
  owner.connected = 0;
  owner.offlineSince = 0;

  const wait = R.ensureOnlineOwner(room, 60_000);
  assert.equal(wait, R.OWNER_GRACE_MS - 60_000, 'still waiting for the owner');
  assert.equal(room.ownerToken, owner.token, 'sharing the link on WhatsApp keeps ownership');

  // Owner comes back in time: nothing changes
  owner.connected = 1;
  owner.offlineSince = null;
  assert.equal(R.ensureOnlineOwner(room, R.OWNER_GRACE_MS * 2), null);
  assert.equal(room.ownerToken, owner.token);

  // Owner really left
  owner.connected = 0;
  owner.offlineSince = 0;
  assert.equal(R.ensureOnlineOwner(room, R.OWNER_GRACE_MS + 1), null);
  assert.equal(room.ownerToken, other.token);
  R.rooms.delete(room.code);
});

test('owner can move players between teams, but not mid-question; presenter settings persist', () => {
  const room = R.createRoom()!;
  const fares = (R.joinRoom(room, null, 'فارس') as { player: R.Player }).player;
  const saad = (R.joinRoom(room, null, 'سعد') as { player: R.Player }).player;
  const noura = (R.joinRoom(room, null, 'نورة') as { player: R.Player }).player;
  R.updateSettings(room, { judging: 'host', spokenQuestion: true, buzzOpen: 'presenter', answerSeconds: 0 });
  assert.equal(room.settings.buzzOpen, 'presenter');
  assert.equal(room.settings.answerSeconds, 0);
  assert.equal(fares.seat, 'spectator', 'presenter sits out');
  assert.ok('error' in R.movePlayer(room, fares.id, 'green'), 'presenter never joins a team');

  assert.deepEqual(R.movePlayer(room, saad.id, 'green'), { ok: true });
  assert.deepEqual(R.movePlayer(room, noura.id, 'orange'), { ok: true });
  assert.deepEqual(R.startGame(room), { ok: true });
  assert.equal(room.game!.spoken, true);
  assert.equal(room.game!.buzzOpen, 'presenter');

  R.movePlayer(room, noura.id, 'green');
  assert.equal(noura.seat, 'green', 'moving between questions is allowed');
  R.movePlayer(room, noura.id, 'orange');
  G.pickCell(room.game!, firstNeutral(room.game!), 0);
  assert.ok('error' in R.movePlayer(room, noura.id, 'green'), 'locked during a question');

  R.backToLobby(room);
  R.updateSettings(room, { judging: 'auto' });
  assert.equal(room.settings.answerSeconds, 15, 'auto mode always has a timer');
  R.rooms.delete(room.code);
});
