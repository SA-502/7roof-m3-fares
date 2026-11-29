import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../server/online/game';
import * as R from '../server/online/rooms';

const opts = (judging: 'auto' | 'host' = 'auto'): G.GameOptions => ({ judging, answerSeconds: 15, category: 'all', size: 5 });
const player = (id: string, seat: 'green' | 'orange'): G.Contestant => ({ id, name: id, seat, correct: 0 });
const firstNeutral = (g: G.Game) => g.cells.find((c) => c.owner === 'neutral')!.id;
/** Server time at which the buzzer has opened for the current question. */
const open = (g: G.Game, extra = 0) => g.q!.buzzOpensAt + extra;
const wrongChoice = (g: G.Game) => g.q!.choices.find((c) => c !== g.q!.question.answer)!;

test('auto: first buzz answers correctly and wins the letter; winner picks next', () => {
  const g = G.newGame(opts());
  const a = player('a', 'green');
  const cellId = firstNeutral(g);
  assert.deepEqual(G.pickCell(g, cellId, 0), { ok: true });
  assert.equal(g.q!.choices.length, 4);
  assert.deepEqual(G.buzz(g, a, open(g)), { ok: true });
  assert.ok('error' in G.buzz(g, player('b', 'orange'), open(g, 1)), 'second buzz is locked out');
  assert.deepEqual(G.answer(g, a, g.q!.question.answer, open(g, 2)), { ok: true });
  assert.equal(g.q!.stage, 'resolved');
  assert.equal(g.cells.find((c) => c.id === cellId)!.owner, 'green');
  assert.equal(a.correct, 1);
  assert.equal(G.tick(g, open(g, 2) + G.RESULT_PAUSE_MS), true);
  assert.equal(g.phase, 'pick');
  assert.equal(g.turn, 'green');
});

test('auto: wrong answer passes to the other team, who can steal', () => {
  const g = G.newGame(opts());
  const a = player('a', 'green');
  const b = player('b', 'orange');
  const b2 = player('b2', 'orange');
  G.pickCell(g, firstNeutral(g), 0);
  G.buzz(g, a, open(g));
  assert.ok('error' in G.answer(g, b, g.q!.question.answer, open(g, 1)), 'only the buzzing player answers first');
  G.answer(g, a, wrongChoice(g), open(g, 1));
  assert.equal(g.q!.stage, 'steal');
  assert.equal(g.q!.answeringTeam, 'orange');
  assert.ok('error' in G.answer(g, b2, g.q!.eliminated[0], open(g, 2)), 'eliminated choice is rejected');
  assert.ok('error' in G.answer(g, a, g.q!.question.answer, open(g, 2)), 'green cannot answer during the steal');
  G.answer(g, b2, g.q!.question.answer, open(g, 2));
  assert.equal(g.q!.result!.winner, 'orange');
  assert.equal(g.q!.result!.byName, 'b2');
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

test('host mode: presenter judges; players cannot pick choices', () => {
  const g = G.newGame(opts('host'));
  const a = player('a', 'green');
  G.pickCell(g, firstNeutral(g), 0);
  assert.equal(G.viewOf(g, { seesAnswer: false })!.question!.answer, null, 'players do not see the answer');
  assert.equal(G.viewOf(g, { seesAnswer: true })!.question!.answer, g.q!.question.answer, 'presenter sees it');
  G.buzz(g, a, open(g));
  assert.ok('error' in G.answer(g, a, g.q!.question.answer, open(g, 1)));
  G.judge(g, false, a, open(g, 1));
  assert.equal(g.q!.stage, 'steal');
  G.judge(g, true, null, open(g, 2));
  assert.equal(g.q!.result!.winner, 'orange');
});

test('a connected path ends the round and counts the win', () => {
  const g = G.newGame(opts());
  // Give green column 0 except the last row, then win the last cell through play.
  g.cells = g.cells.map((c) => (c.col === 0 && c.row < 4 ? { ...c, owner: 'green' } : c));
  const target = g.cells.find((c) => c.col === 0 && c.row === 4)!.id;
  const a = player('a', 'green');
  G.pickCell(g, target, 0);
  G.buzz(g, a, open(g));
  G.answer(g, a, g.q!.question.answer, open(g, 1));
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
  const view = R.viewFor(room, p1);
  assert.equal(view.me!.isPresenter, true);
  R.rooms.delete(room.code);
});

test('anti-spam: buzzer is locked while reading; pressing early locks you out', () => {
  const g = G.newGame(opts());
  const spammer = player('spam', 'orange');
  const reader = player('reader', 'green');
  const laggy = player('laggy', 'green');
  G.pickCell(g, firstNeutral(g), 0);
  assert.ok(g.q!.buzzOpensAt >= 3_000 && g.q!.buzzOpensAt <= 6_000, 'reading time between 3 and 6 seconds');
  assert.equal(G.viewOf(g, { seesAnswer: false })!.question!.choices!.length, 4, 'choices visible to everyone while reading');

  const early = G.buzz(g, spammer, 500);
  assert.ok('error' in early && early.changed, 'false start is rejected and broadcast');
  assert.deepEqual(g.q!.lockedOut, ['spam']);
  assert.equal(g.q!.stage, 'buzz', 'a false start does not take the question');

  const lag = G.buzz(g, laggy, g.q!.buzzOpensAt - 100);
  assert.ok('error' in lag && !lag.changed, 'a press just before opening is ignored, not punished');
  assert.ok(!g.q!.lockedOut.includes('laggy'));

  assert.ok('error' in G.buzz(g, spammer, open(g, 10)), 'locked-out player stays out after opening');
  assert.deepEqual(G.buzz(g, reader, open(g, 20)), { ok: true });
  assert.equal(g.q!.answeringPlayerId, 'reader');

  G.answer(g, reader, wrongChoice(g), open(g, 30));
  assert.equal(g.q!.stage, 'steal');
  assert.deepEqual(G.answer(g, spammer, g.q!.question.answer, open(g, 40)), { ok: true }, 'lockout only covers the buzzer, the team can still steal');
});

test('a new question clears the lockout', () => {
  const g = G.newGame(opts());
  const spammer = player('spam', 'orange');
  G.pickCell(g, firstNeutral(g), 0);
  G.buzz(g, spammer, 1);
  G.swapQuestion(g, 2);
  assert.deepEqual(g.q!.lockedOut, []);
});
