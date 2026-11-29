import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../server/online/game';
import * as R from '../server/online/rooms';

const opts = (judging: 'auto' | 'host' = 'auto'): G.GameOptions => ({ judging, answerSeconds: 15, category: 'all', size: 5 });
const player = (id: string, seat: 'green' | 'orange'): G.Contestant => ({ id, name: id, seat, correct: 0 });
const firstNeutral = (g: G.Game) => g.cells.find((c) => c.owner === 'neutral')!.id;
const wrongChoice = (g: G.Game) => g.q!.choices.find((c) => c !== g.q!.question.answer)!;

test('auto: first buzz answers correctly and wins the letter; winner picks next', () => {
  const g = G.newGame(opts());
  const a = player('a', 'green');
  const cellId = firstNeutral(g);
  assert.deepEqual(G.pickCell(g, cellId, 0), { ok: true });
  assert.equal(g.q!.choices.length, 4);
  assert.deepEqual(G.buzz(g, a, 1), { ok: true });
  assert.ok('error' in G.buzz(g, player('b', 'orange'), 2), 'second buzz is locked out');
  assert.deepEqual(G.answer(g, a, g.q!.question.answer, 3), { ok: true });
  assert.equal(g.q!.stage, 'resolved');
  assert.equal(g.cells.find((c) => c.id === cellId)!.owner, 'green');
  assert.equal(a.correct, 1);
  assert.equal(G.tick(g, 3 + G.RESULT_PAUSE_MS), true);
  assert.equal(g.phase, 'pick');
  assert.equal(g.turn, 'green');
});

test('auto: wrong answer passes to the other team, who can steal', () => {
  const g = G.newGame(opts());
  const a = player('a', 'green');
  const b = player('b', 'orange');
  const b2 = player('b2', 'orange');
  G.pickCell(g, firstNeutral(g), 0);
  G.buzz(g, a, 1);
  assert.ok('error' in G.answer(g, b, g.q!.question.answer, 2), 'only the buzzing player answers first');
  G.answer(g, a, wrongChoice(g), 2);
  assert.equal(g.q!.stage, 'steal');
  assert.equal(g.q!.answeringTeam, 'orange');
  assert.ok('error' in G.answer(g, b2, g.q!.eliminated[0], 3), 'eliminated choice is rejected');
  assert.ok('error' in G.answer(g, a, g.q!.question.answer, 3), 'green cannot answer during the steal');
  G.answer(g, b2, g.q!.question.answer, 3);
  assert.equal(g.q!.result!.winner, 'orange');
  assert.equal(g.q!.result!.byName, 'b2');
});

test('timeouts: nobody buzzes, or both teams run out of time', () => {
  const g = G.newGame(opts());
  G.pickCell(g, firstNeutral(g), 0);
  G.tick(g, G.BUZZ_WINDOW_MS);
  assert.equal(g.q!.result!.reason, 'timeout');
  assert.equal(g.q!.result!.winner, null);
  G.tick(g, G.BUZZ_WINDOW_MS + G.RESULT_PAUSE_MS);
  assert.equal(g.turn, 'orange', 'no winner: turn passes to the other team');

  G.pickCell(g, firstNeutral(g), 100_000);
  G.buzz(g, player('a', 'green'), 100_001);
  G.tick(g, 100_001 + 15_000);
  assert.equal(g.q!.stage, 'steal');
  G.tick(g, 100_001 + 30_000);
  assert.equal(g.q!.stage, 'resolved');
  assert.equal(g.q!.result!.winner, null);
});

test('host mode: presenter judges; players cannot pick choices', () => {
  const g = G.newGame(opts('host'));
  const a = player('a', 'green');
  G.pickCell(g, firstNeutral(g), 0);
  assert.equal(G.viewOf(g, { seesAnswer: false })!.question!.answer, null, 'players do not see the answer');
  assert.equal(G.viewOf(g, { seesAnswer: true })!.question!.answer, g.q!.question.answer, 'presenter sees it');
  G.buzz(g, a, 1);
  assert.ok('error' in G.answer(g, a, g.q!.question.answer, 2));
  G.judge(g, false, a, 2);
  assert.equal(g.q!.stage, 'steal');
  G.judge(g, true, null, 3);
  assert.equal(g.q!.result!.winner, 'orange');
});

test('a connected path ends the round and counts the win', () => {
  const g = G.newGame(opts());
  // Give green column 0 except the last row, then win the last cell through play.
  g.cells = g.cells.map((c) => (c.col === 0 && c.row < 4 ? { ...c, owner: 'green' } : c));
  const target = g.cells.find((c) => c.col === 0 && c.row === 4)!.id;
  const a = player('a', 'green');
  G.pickCell(g, target, 0);
  G.buzz(g, a, 1);
  G.answer(g, a, g.q!.question.answer, 2);
  assert.equal(g.winner, 'green');
  assert.equal(g.scores.green, 1);
  G.tick(g, 2 + G.RESULT_PAUSE_MS);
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
