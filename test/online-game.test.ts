import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../server/online/game';
import * as R from '../server/online/rooms';
import { isArabicAnswerMatch } from '../src/data/questionsBank';

const opts = (judging: 'auto' | 'host' = 'auto'): G.GameOptions => ({ judging, answerSeconds: 15, category: 'all', size: 5 });
const player = (id: string, seat: 'green' | 'orange'): G.Contestant => ({ id, name: id, seat, correct: 0 });
const firstNeutral = (g: G.Game) => g.cells.find((c) => c.owner === 'neutral')!.id;
/** Server time at which the buzzer has opened for the current question. */
const open = (g: G.Game, extra = 0) => g.q!.buzzOpensAt + extra;
const rightAnswer = (g: G.Game) => g.q!.question.answer;

test('auto: first buzz types the right answer and wins the letter; turns alternate', () => {
  const g = G.newGame(opts());
  const a = player('a', 'green');
  const cellId = firstNeutral(g);
  assert.deepEqual(G.pickCell(g, cellId, 0), { ok: true });
  assert.deepEqual(G.buzz(g, a, open(g)), { ok: true });
  assert.ok('error' in G.buzz(g, player('b', 'orange'), open(g, 1)), 'second buzz is locked out');
  assert.deepEqual(G.answer(g, a, rightAnswer(g), open(g, 2)), { ok: true });
  assert.equal(g.q!.stage, 'resolved');
  assert.equal(g.cells.find((c) => c.id === cellId)!.owner, 'green');
  assert.equal(a.correct, 1);
  assert.equal(G.tick(g, open(g, 2) + G.RESULT_PAUSE_MS), true);
  assert.equal(g.phase, 'pick');
  assert.equal(g.turn, 'orange', 'the other team picks next, even though green won the letter');
});

test('auto: a wrong typed answer is shown to everyone and the other team can steal', () => {
  const g = G.newGame(opts());
  const a = player('a', 'green');
  const b = player('b', 'orange');
  const b2 = player('b2', 'orange');
  G.pickCell(g, firstNeutral(g), 0);
  G.buzz(g, a, open(g));
  assert.ok('error' in G.answer(g, b, rightAnswer(g), open(g, 1)), 'only the buzzing player answers first');
  assert.ok('error' in G.answer(g, a, '   ', open(g, 1)), 'empty answer is rejected without using the turn');
  G.answer(g, a, 'كلام غلط تماماً', open(g, 1));
  assert.equal(g.q!.stage, 'steal');
  assert.equal(g.q!.answeringTeam, 'orange');
  const view = G.viewOf(g, { seesAnswer: false })!.question!;
  assert.deepEqual(view.wrongGuesses, [{ name: 'a', team: 'green', text: 'كلام غلط تماماً' }]);
  assert.equal(view.answer, null, 'the right answer stays hidden until resolved');
  assert.ok('error' in G.answer(g, a, rightAnswer(g), open(g, 2)), 'green cannot answer during the steal');
  G.answer(g, b2, rightAnswer(g), open(g, 2));
  assert.equal(g.q!.result!.winner, 'orange');
  assert.equal(g.q!.result!.byName, 'b2');
});

test('reading time: the buzzer opens after 2-4s; early presses are ignored, no punishment', () => {
  const g = G.newGame(opts());
  const eager = player('eager', 'orange');
  G.pickCell(g, firstNeutral(g), 0);
  const opensAt = g.q!.buzzOpensAt;
  assert.ok(opensAt >= 2_000 && opensAt <= 4_000);
  for (let t = 0; t < opensAt - G.BUZZ_OPEN_GRACE_MS; t += 100) {
    assert.ok('error' in G.buzz(g, eager, t), 'locked while reading');
  }
  assert.equal(g.q!.stage, 'buzz');
  assert.deepEqual(G.buzz(g, eager, opensAt), { ok: true }, 'the same player can buzz once it opens');
});

test('answer matching forgives ال, hamza, taa marbuta and a one-letter typo', () => {
  assert.ok(isArabicAnswerMatch('الاحساء', 'الأحساء'));
  assert.ok(isArabicAnswerMatch('احساء', 'الأحساء'));
  assert.ok(isArabicAnswerMatch('بوصله', 'بوصلة'));
  assert.ok(isArabicAnswerMatch('زرافه', 'زرافة'));
  assert.ok(isArabicAnswerMatch('تلسكب', 'تلسكوب'), 'missing letter');
  assert.ok(isArabicAnswerMatch('ديناصوز', 'ديناصور'), 'one wrong letter');
  assert.ok(isArabicAnswerMatch('عمر', 'عمر بن الخطاب'));
  assert.ok(!isArabicAnswerMatch('ثوم', 'ثور'), 'short answers must be exact');
  assert.ok(!isArabicAnswerMatch('كرة', 'كرة السلة'), 'generic first word is not enough');
  assert.ok(!isArabicAnswerMatch('تلفون', 'تلسكوب'));
});

test('timeouts: nobody buzzes, or both teams run out of time', () => {
  const g = G.newGame(opts());
  G.pickCell(g, firstNeutral(g), 0);
  const t0 = open(g, G.BUZZ_WINDOW_MS);
  G.tick(g, t0);
  assert.equal(g.q!.result!.reason, 'timeout');
  assert.equal(g.q!.result!.winner, null);
  G.tick(g, t0 + G.RESULT_PAUSE_MS);
  assert.equal(g.turn, 'orange', 'no winner: turn passes to the other team');

  G.pickCell(g, firstNeutral(g), 100_000);
  const t1 = open(g);
  G.buzz(g, player('a', 'green'), t1);
  G.tick(g, t1 + 15_000);
  assert.equal(g.q!.stage, 'steal');
  G.tick(g, t1 + 30_000);
  assert.equal(g.q!.stage, 'resolved');
  assert.equal(g.q!.result!.winner, null);
});

test('host mode: presenter judges; players cannot submit answers', () => {
  const g = G.newGame(opts('host'));
  const a = player('a', 'green');
  G.pickCell(g, firstNeutral(g), 0);
  assert.equal(G.viewOf(g, { seesAnswer: false })!.question!.answer, null, 'players do not see the answer');
  assert.equal(G.viewOf(g, { seesAnswer: true })!.question!.answer, rightAnswer(g), 'presenter sees it');
  G.buzz(g, a, open(g));
  assert.ok('error' in G.answer(g, a, rightAnswer(g), open(g, 1)));
  G.judge(g, false, a, open(g, 1));
  assert.equal(g.q!.stage, 'steal');
  G.judge(g, true, null, open(g, 2));
  assert.equal(g.q!.result!.winner, 'orange');
});

test('a connected path ends the round and counts the win', () => {
  const g = G.newGame(opts());
  g.cells = g.cells.map((c) => (c.col === 0 && c.row < 4 ? { ...c, owner: 'green' } : c));
  const target = g.cells.find((c) => c.col === 0 && c.row === 4)!.id;
  const a = player('a', 'green');
  G.pickCell(g, target, 0);
  G.buzz(g, a, open(g));
  G.answer(g, a, rightAnswer(g), open(g, 1));
  assert.equal(g.winner, 'green');
  assert.equal(g.scores.green, 1);
  G.tick(g, open(g, 1) + G.RESULT_PAUSE_MS);
  assert.equal(g.phase, 'over');
  const next = G.newGame(opts(), g);
  assert.equal(next.round, 2);
  assert.equal(next.scores.green, 1);
  assert.equal(next.turn, 'orange', 'the losing team starts the next round');
});

test('rooms: owner, balanced teams, presenter seat, start rules', () => {
  const room = R.createRoom()!;
  const r1 = R.joinRoom(room, null, '  فارس  ');
  const r2 = R.joinRoom(room, null, 'سعد');
  assert.ok('player' in r1 && 'player' in r2);
  const p1 = (r1 as { player: R.Player }).player;
  const p2 = (r2 as { player: R.Player }).player;
  assert.equal(p1.name, 'فارس');
  assert.ok(R.isOwner(room, p1));
  assert.notEqual(p1.seat, p2.seat, 'second player goes to the other team');
  assert.ok('error' in R.joinRoom(room, null, 'سعد'), 'duplicate names are rejected');
  assert.deepEqual(R.startGame(room), { ok: true });

  R.backToLobby(room);
  R.updateSettings(room, { judging: 'host' });
  assert.equal(p1.seat, 'spectator', 'owner becomes the presenter');
  assert.ok('error' in R.startGame(room), 'needs a player on each team besides the presenter');
  R.joinRoom(room, null, 'نورة');
  assert.deepEqual(R.startGame(room), { ok: true });
  assert.equal(R.viewFor(room, p1).me!.isPresenter, true);
  R.rooms.delete(room.code);
});

test('host mode: presenter can award the letter to either team without a buzz', () => {
  const g = G.newGame(opts('host'));
  G.pickCell(g, firstNeutral(g), 0);
  assert.equal(g.q!.stage, 'buzz');
  assert.ok('error' in G.judge(g, true, null, 1), 'needs a team when nobody buzzed');
  assert.ok('error' in G.judge(g, false, null, 1), 'nobody to mark wrong yet');
  assert.deepEqual(G.judge(g, true, null, 1, 'orange'), { ok: true }, 'works even during reading time');
  assert.equal(g.q!.result!.winner, 'orange');

  G.tick(g, 1 + G.RESULT_PAUSE_MS);
  G.pickCell(g, firstNeutral(g), 10_000);
  const a = player('a', 'green');
  G.buzz(g, a, open(g));
  assert.deepEqual(G.judge(g, true, a, open(g, 1), 'orange'), { ok: true }, 'can overrule and give it to the other team');
  assert.equal(g.q!.result!.winner, 'orange');
  assert.equal(g.q!.result!.byName, null);
  assert.equal(a.correct, 0);
});

test('picking rotates: teams alternate and each player of a team takes a turn', () => {
  const room = R.createRoom()!;
  const join = (name: string) => (R.joinRoom(room, null, name) as { player: R.Player }).player;
  const fares = join('فارس'); // green
  const saad = join('سعد'); // orange
  const mansh = join('منشار'); // green
  const faisal = join('فيصل'); // orange
  for (const p of [fares, saad, mansh, faisal]) p.connected = 1;
  assert.deepEqual([fares.seat, saad.seat, mansh.seat, faisal.seat], ['green', 'orange', 'green', 'orange']);
  R.startGame(room);
  const g = room.game!;

  const order: string[] = [];
  for (let i = 0; i < 6; i++) {
    const picker = R.currentPicker(room)!;
    order.push(picker.name);
    for (const p of [fares, saad, mansh, faisal]) {
      assert.equal(R.canPick(room, p), p === picker, `${p.name} can${p === picker ? '' : 'not'} pick on turn ${i}`);
    }
    G.pickCell(g, firstNeutral(g), i * 100_000);
    G.skip(g, i * 100_000 + 1);
    G.tick(g, i * 100_000 + 1 + G.RESULT_PAUSE_MS);
  }
  assert.deepEqual(order, ['فارس', 'سعد', 'منشار', 'فيصل', 'فارس', 'سعد']);

  // Offline players are skipped; nobody picks twice in a row.
  mansh.connected = 0;
  assert.equal(R.currentPicker(room)!.name, 'فارس');
  assert.equal(R.viewFor(room, saad).game!.picker!.name, 'فارس');
  R.rooms.delete(room.code);
});

test('face-off: one player per team buzzes, rotating every question; steal goes to the opponent', () => {
  const room = R.createRoom()!;
  const join = (name: string) => (R.joinRoom(room, null, name) as { player: R.Player }).player;
  const fares = join('فارس'); // green
  const saad = join('سعد'); // orange
  const mansh = join('منشار'); // green
  const faisal = join('فيصل'); // orange
  for (const p of [fares, saad, mansh, faisal]) p.connected = 1;
  R.startGame(room);
  const g = room.game!;

  const duels: string[] = [];
  for (let i = 0; i < 4; i++) {
    const t = i * 100_000;
    G.pickCell(g, firstNeutral(g), t, R.nextFaceoff(room));
    duels.push(`${g.q!.faceoff.green!.name}-${g.q!.faceoff.orange!.name}`);
    if (i === 0) {
      // only فارس and سعد may buzz; منشار (fast, but not in this duel) is refused
      assert.ok('error' in G.buzz(g, mansh, open(g)), 'teammate outside the duel cannot buzz');
      assert.deepEqual(G.buzz(g, saad, open(g, 1)), { ok: true });
      G.answer(g, saad, 'غلط', open(g, 2));
      assert.equal(g.q!.stage, 'steal');
      assert.ok('error' in G.answer(g, mansh, rightAnswer(g), open(g, 3)), 'steal is for the duel opponent only');
      assert.deepEqual(G.answer(g, fares, rightAnswer(g), open(g, 3)), { ok: true });
      assert.equal(g.q!.result!.winner, 'green');
    } else {
      G.skip(g, t + 1);
    }
    G.tick(g, g.q!.deadline!);
  }
  assert.deepEqual(duels, ['فارس-سعد', 'منشار-فيصل', 'فارس-سعد', 'منشار-فيصل']);

  // Swapping the question keeps the same duel.
  G.pickCell(g, firstNeutral(g), 900_000, R.nextFaceoff(room));
  const before = g.q!.faceoff;
  G.swapQuestion(g, 900_001);
  assert.deepEqual(g.q!.faceoff, before);
  R.rooms.delete(room.code);
});
