import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../server/online/game';
import * as R from '../server/online/rooms';
import { isArabicAnswerMatch } from '../src/data/questionsBank';

const opts = (judging: 'auto' | 'host' = 'auto'): G.GameOptions => ({ judging, answerSeconds: 15, category: 'all', size: 5 });
const player = (id: string, seat: 'green' | 'orange'): G.Contestant => ({ id, name: id, seat, correct: 0 });
const firstNeutral = (g: G.Game) => g.cells.find((c) => c.owner === 'neutral')!.id;
const rightAnswer = (g: G.Game) => g.q!.question.answer;
const duel = (a: G.Contestant, b: G.Contestant): G.Duelists => ({
  green: a.seat === 'green' ? { id: a.id, name: a.name } : { id: b.id, name: b.name },
  orange: a.seat === 'orange' ? { id: a.id, name: a.name } : { id: b.id, name: b.name },
});

test('duel: duelists alternate questions of the same letter; first miss loses the letter', () => {
  const g = G.newGame(opts());
  const fares = player('فارس', 'green');
  const saad = player('سعد', 'orange');
  const cellId = firstNeutral(g);
  const letter = g.cells.find((c) => c.id === cellId)!.letter;
  assert.deepEqual(G.pickCell(g, cellId, 0, duel(fares, saad)), { ok: true });
  assert.equal(g.q!.turn, 'green', 'the picker (green) answers first');

  assert.ok('error' in G.answer(g, saad, rightAnswer(g), 1), 'not his turn yet');
  const q1 = g.q!.question.id;
  assert.deepEqual(G.answer(g, fares, rightAnswer(g), 1), { ok: true });
  assert.equal(g.q!.turn, 'orange');
  assert.equal(g.q!.number, 2);
  assert.notEqual(g.q!.question.id, q1, 'a new question');
  assert.equal(g.q!.question.letter, letter, 'same letter');

  assert.deepEqual(G.answer(g, saad, rightAnswer(g), 2), { ok: true });
  assert.equal(g.q!.turn, 'green');
  assert.deepEqual(G.answer(g, fares, 'جواب غلط تماماً', 3), { ok: true });
  assert.equal(g.q!.stage, 'resolved');
  assert.equal(g.q!.result!.winner, 'orange', 'سعد outlasted فارس');
  assert.equal(g.q!.result!.byName, 'سعد');
  assert.equal(g.cells.find((c) => c.id === cellId)!.owner, 'orange');
  assert.equal(fares.correct, 1);
  assert.equal(saad.correct, 1);
  assert.deepEqual(
    g.q!.history.map((h) => [h.name, h.correct]),
    [
      ['فارس', true],
      ['سعد', true],
      ['فارس', false],
    ],
  );

  G.tick(g, g.q!.deadline!);
  assert.equal(g.phase, 'pick');
  assert.equal(g.turn, 'orange', 'teams alternate picking');
});

test('duel: running out of time loses; teammates outside the duel cannot answer', () => {
  const g = G.newGame(opts());
  const fares = player('فارس', 'green');
  const mansh = player('منشار', 'green');
  const saad = player('سعد', 'orange');
  G.pickCell(g, firstNeutral(g), 0, duel(fares, saad));
  assert.ok('error' in G.answer(g, mansh, rightAnswer(g), 1), 'teammate cannot answer for him');
  assert.ok('error' in G.answer(g, fares, '   ', 1), 'empty answer does not count');
  G.tick(g, 15_000);
  assert.equal(g.q!.result!.winner, 'orange');
  assert.equal(g.q!.result!.reason, 'timeout');
  assert.equal(g.q!.history[0].timeout, true);
});

test('duel: question cap ends in a tie with no owner', () => {
  const g = G.newGame(opts());
  const fares = player('فارس', 'green');
  const saad = player('سعد', 'orange');
  const cellId = firstNeutral(g);
  G.pickCell(g, cellId, 0, duel(fares, saad));
  for (let i = 0; i < G.MAX_DUEL_QUESTIONS; i++) {
    const who = g.q!.turn === 'green' ? fares : saad;
    G.answer(g, who, rightAnswer(g), i + 1);
  }
  assert.equal(g.q!.stage, 'resolved');
  assert.equal(g.q!.result!.reason, 'tie');
  assert.equal(g.cells.find((c) => c.id === cellId)!.owner, 'neutral');
});

test('views: the current answer is hidden from players, shown to the presenter and after the duel', () => {
  const g = G.newGame(opts());
  const fares = player('فارس', 'green');
  const saad = player('سعد', 'orange');
  G.pickCell(g, firstNeutral(g), 0, duel(fares, saad));
  assert.equal(G.viewOf(g, { seesAnswer: false })!.question!.answer, null);
  assert.equal(G.viewOf(g, { seesAnswer: true })!.question!.answer, rightAnswer(g));
  G.answer(g, fares, 'غلط', 1);
  assert.equal(G.viewOf(g, { seesAnswer: false })!.question!.answer, rightAnswer(g));
});

test('answer matching forgives ال, hamza, taa marbuta and a one-letter typo', () => {
  assert.ok(isArabicAnswerMatch('الاحساء', 'الأحساء'));
  assert.ok(isArabicAnswerMatch('احساء', 'الأحساء'));
  assert.ok(isArabicAnswerMatch('بوصله', 'بوصلة'));
  assert.ok(isArabicAnswerMatch('تلسكب', 'تلسكوب'), 'missing letter');
  assert.ok(isArabicAnswerMatch('ديناصوز', 'ديناصور'), 'one wrong letter');
  assert.ok(isArabicAnswerMatch('عمر', 'عمر بن الخطاب'));
  assert.ok(!isArabicAnswerMatch('ثوم', 'ثور'), 'short answers must be exact');
  assert.ok(!isArabicAnswerMatch('كرة', 'كرة السلة'), 'generic first word is not enough');
});

test('host mode: presenter judges each spoken answer of the duel', () => {
  const g = G.newGame(opts('host'));
  const fares = player('فارس', 'green');
  const saad = player('سعد', 'orange');
  G.pickCell(g, firstNeutral(g), 0, duel(fares, saad));
  assert.ok('error' in G.answer(g, fares, rightAnswer(g), 1), 'no typing in host mode');
  G.judge(g, true, fares, 1);
  assert.equal(g.q!.turn, 'orange');
  G.judge(g, false, saad, 2);
  assert.equal(g.q!.result!.winner, 'green');
  assert.equal(fares.correct, 1);
});

test('a connected path ends the round and counts the win', () => {
  const g = G.newGame(opts());
  g.cells = g.cells.map((c) => (c.col === 0 && c.row < 4 ? { ...c, owner: 'green' } : c));
  const target = g.cells.find((c) => c.col === 0 && c.row === 4)!.id;
  const fares = player('فارس', 'green');
  const saad = player('سعد', 'orange');
  G.pickCell(g, target, 0, duel(fares, saad));
  G.answer(g, fares, rightAnswer(g), 1);
  G.answer(g, saad, 'غلط', 2);
  assert.equal(g.winner, 'green');
  assert.equal(g.scores.green, 1);
  G.tick(g, g.q!.deadline!);
  assert.equal(g.phase, 'over');
  const next = G.newGame(opts(), g);
  assert.equal(next.round, 2);
  assert.equal(next.turn, 'orange', 'the losing team starts the next round');
});

test('rotation: the picker plays the duel; teams alternate; every player gets a turn', () => {
  const room = R.createRoom()!;
  const join = (name: string) => (R.joinRoom(room, null, name) as { player: R.Player }).player;
  const fares = join('فارس'); // green
  const saad = join('سعد'); // orange
  const mansh = join('منشار'); // green
  const faisal = join('فيصل'); // orange
  const all = [fares, saad, mansh, faisal];
  for (const p of all) p.connected = 1;
  R.startGame(room);
  const g = room.game!;

  const duels: string[] = [];
  for (let i = 0; i < 4; i++) {
    const picker = R.currentPicker(room)!;
    for (const p of all) assert.equal(R.canPick(room, p), p === picker);
    const view = R.viewFor(room, fares).game!;
    assert.equal(view.picker!.name, picker.name);
    G.pickCell(g, firstNeutral(g), i * 100_000, R.nextDuel(room));
    duels.push(`${picker.name}:${g.q!.duelists.green!.name}-${g.q!.duelists.orange!.name}`);
    assert.ok([g.q!.duelists.green!.id, g.q!.duelists.orange!.id].includes(picker.id), 'the picker is in the duel');
    const opponent = g.q!.duelists.green!.id === picker.id ? g.q!.duelists.orange : g.q!.duelists.green;
    assert.equal(view.opponent!.name, opponent!.name, 'the announced opponent plays');
    G.skip(g, i * 100_000 + 1);
    G.tick(g, g.q!.deadline!);
  }
  assert.deepEqual(duels, ['فارس:فارس-سعد', 'فيصل:منشار-فيصل', 'فارس:فارس-سعد', 'فيصل:منشار-فيصل']);

  mansh.connected = 0;
  assert.equal(R.nextDuel(room).green!.name, 'فارس', 'offline players are skipped');
  R.rooms.delete(room.code);
});

test('rooms: owner, balanced teams, presenter seat, start rules', () => {
  const room = R.createRoom()!;
  const r1 = R.joinRoom(room, null, '  فارس  ');
  const r2 = R.joinRoom(room, null, 'سعد');
  const p1 = (r1 as { player: R.Player }).player;
  const p2 = (r2 as { player: R.Player }).player;
  assert.equal(p1.name, 'فارس');
  assert.ok(R.isOwner(room, p1));
  assert.notEqual(p1.seat, p2.seat);
  assert.ok('error' in R.joinRoom(room, null, 'سعد'), 'duplicate names are rejected');
  assert.deepEqual(R.startGame(room), { ok: true });
  R.backToLobby(room);
  R.updateSettings(room, { judging: 'host' });
  assert.equal(p1.seat, 'spectator', 'owner becomes the presenter');
  assert.ok('error' in R.startGame(room));
  R.joinRoom(room, null, 'نورة');
  assert.deepEqual(R.startGame(room), { ok: true });
  assert.equal(R.viewFor(room, p1).me!.isPresenter, true);
  R.rooms.delete(room.code);
});
