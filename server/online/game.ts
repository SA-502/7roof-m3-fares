/**
 * Server-side game rules for online rooms. Pure state transitions, no sockets or timers,
 * so they can be unit-tested directly. Every function returns { error } on an invalid move.
 *
 * Each letter is a duel: the player who picked it faces one player from the other team.
 * They take turns answering questions of that letter; the first to miss (wrong or out of time)
 * loses and the other wins the letter for their team. No buzzer race, so speed doesn't matter.
 */
import type { BoardSize, HexCell, QuestionCategory, Team, TriviaQuestion } from '../../src/types/game';
import { createBoard, findWinningPath } from '../../src/utils/hexLogic';
import { isArabicAnswerMatch, pickBankQuestion } from '../../src/data/questionsBank';
import type { DuelTurn, GamePhase, GameView, Judging, QuestionResult } from '../../src/online/protocol';

export const RESULT_PAUSE_MS = 4_000;
export const MAX_ANSWER_LENGTH = 60;
/** Safety stop: if both duelists keep answering, the letter stays neutral after this many questions. */
export const MAX_DUEL_QUESTIONS = 10;

export interface Contestant {
  id: string;
  name: string;
  seat: Team | 'spectator';
  correct: number;
}

export interface DuelSeat {
  id: string;
  name: string;
}
/** The duelist for each team (null = that team has no players; anyone on it may answer). */
export type Duelists = Record<Team, DuelSeat | null>;
const OPEN_DUEL: Duelists = { green: null, orange: null };

interface Duel {
  cellId: string;
  letter: string;
  duelists: Duelists;
  /** Team whose duelist answers the current question. */
  turn: Team;
  question: TriviaQuestion;
  number: number;
  deadline: number | null;
  history: DuelTurn[];
  stage: 'duel' | 'resolved';
  result: QuestionResult | null;
}

export interface Game {
  judging: Judging;
  answerSeconds: number;
  category: QuestionCategory;
  size: BoardSize;
  cells: HexCell[];
  phase: GamePhase;
  /** Team that picks the next letter (alternates every letter). */
  turn: Team;
  q: Duel | null;
  round: number;
  scores: { green: number; orange: number };
  winner: Team | null;
  winningPath: string[] | null;
  /** Carried across rounds in the same room so questions don't repeat. */
  usedIds: Set<string>;
  /** How many duels each team has played; rotates which player plays (and picks) next. */
  playCounts: { green: number; orange: number };
}

type Result = { ok: true } | { error: string };
const ok: Result = { ok: true };
export const other = (t: Team): Team => (t === 'green' ? 'orange' : 'green');

export interface GameOptions {
  judging: Judging;
  answerSeconds: number;
  category: QuestionCategory;
  size: BoardSize;
}

export function newGame(opts: GameOptions, previous?: Game | null): Game {
  return {
    ...opts,
    cells: createBoard(opts.size),
    phase: 'pick',
    turn: previous ? other(previous.winner ?? previous.turn) : 'green',
    q: null,
    round: previous ? previous.round + 1 : 1,
    scores: previous ? { ...previous.scores } : { green: 0, orange: 0 },
    winner: null,
    winningPath: null,
    usedIds: previous ? previous.usedIds : new Set(),
    playCounts: previous ? { ...previous.playCounts } : { green: 0, orange: 0 },
  };
}

function drawQuestion(g: Game, letter: string): TriviaQuestion | null {
  const q = pickBankQuestion(letter, g.category, g.usedIds);
  if (q) g.usedIds.add(q.id);
  return q;
}

/** The picker (on g.turn's team) opens a letter and starts the duel by answering first. */
export function pickCell(g: Game, cellId: string, now: number, duelists: Duelists = OPEN_DUEL): Result {
  if (g.phase !== 'pick') return { error: 'انتظر انتهاء الحرف الحالي' };
  const cell = g.cells.find((c) => c.id === cellId);
  if (!cell) return { error: 'خلية غير موجودة' };
  if (cell.owner !== 'neutral') return { error: 'هذا الحرف محسوم' };
  const question = drawQuestion(g, cell.letter);
  if (!question) return { error: 'ما فيه أسئلة لهذا الحرف' };
  if (duelists.green) g.playCounts.green += 1;
  if (duelists.orange) g.playCounts.orange += 1;
  g.q = {
    cellId,
    letter: cell.letter,
    duelists,
    turn: g.turn,
    question,
    number: 1,
    deadline: now + g.answerSeconds * 1000,
    history: [],
    stage: 'duel',
    result: null,
  };
  g.phase = 'question';
  return ok;
}

/** Owner/presenter replaces the current question (e.g. it's broken); same player, fresh timer. */
export function swapQuestion(g: Game, now: number): Result {
  const q = g.q;
  if (!q || q.stage !== 'duel') return { error: 'ما تقدر تغيّر السؤال الحين' };
  const question = drawQuestion(g, q.letter);
  if (!question) return { error: 'ما فيه سؤال بديل' };
  q.question = question;
  q.deadline = now + g.answerSeconds * 1000;
  return ok;
}

function resolve(g: Game, winner: Team | null, reason: QuestionResult['reason'], now: number) {
  const q = g.q!;
  q.stage = 'resolved';
  q.result = { winner, byName: winner ? q.duelists[winner]?.name ?? null : null, reason };
  q.deadline = now + RESULT_PAUSE_MS;
  if (winner) {
    g.cells = g.cells.map((c) => (c.id === q.cellId ? { ...c, owner: winner } : c));
    const path = findWinningPath(g.cells, g.size, winner);
    if (path) {
      g.winner = winner;
      g.winningPath = path;
      g.scores[winner] += 1;
    }
  }
}

function record(q: Duel, correct: boolean, text: string | null, timeout = false) {
  q.history.push({
    team: q.turn,
    name: q.duelists[q.turn]?.name ?? null,
    correct,
    text,
    timeout,
    question: q.question.question,
    answer: q.question.answer,
  });
}

/** After a correct answer the other duelist gets the next question of the same letter. */
function passTurn(g: Game, now: number) {
  const q = g.q!;
  if (q.number >= MAX_DUEL_QUESTIONS) {
    resolve(g, null, 'tie', now);
    return;
  }
  const question = drawQuestion(g, q.letter);
  if (!question) {
    resolve(g, null, 'tie', now);
    return;
  }
  q.turn = other(q.turn);
  q.question = question;
  q.number += 1;
  q.deadline = now + g.answerSeconds * 1000;
}

/** The current duelist missed: the other one outlasted them and wins the letter. */
function lose(g: Game, reason: 'wrong' | 'timeout', now: number) {
  resolve(g, other(g.q!.turn), reason, now);
}

export function isDuelistTurn(g: Game, player: Contestant): boolean {
  const q = g.q;
  if (!q || q.stage !== 'duel' || player.seat !== q.turn) return false;
  const seat = q.duelists[q.turn];
  return !seat || seat.id === player.id;
}

/** Auto mode: the duelist types the answer; the server checks it (forgiving spelling). */
export function answer(g: Game, player: Contestant, text: string, now: number): Result {
  if (g.judging !== 'auto') return { error: 'المقدم هو اللي يحكم في هذا الوضع' };
  if (!g.q || !isDuelistTurn(g, player)) return { error: 'مو دورك تجاوب' };
  const typed = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER_LENGTH);
  if (!typed) return { error: 'اكتب الإجابة' };
  const correct = isArabicAnswerMatch(typed, g.q.question.answer);
  record(g.q, correct, typed);
  if (correct) {
    player.correct += 1;
    passTurn(g, now);
  } else {
    lose(g, 'wrong', now);
  }
  return ok;
}

/** Host mode: the presenter marks the current duelist's spoken answer right or wrong. */
export function judge(g: Game, correct: boolean, answeredBy: Contestant | null, now: number): Result {
  if (g.judging !== 'host') return { error: 'الحكم تلقائي في هذا الوضع' };
  const q = g.q;
  if (!q || q.stage !== 'duel') return { error: 'ما فيه سؤال مفتوح' };
  record(q, correct, null);
  if (correct) {
    if (answeredBy && answeredBy.seat === q.turn) answeredBy.correct += 1;
    passTurn(g, now);
  } else {
    lose(g, 'wrong', now);
  }
  return ok;
}

/** Owner/presenter ends the letter with no winner. */
export function skip(g: Game, now: number): Result {
  if (!g.q || g.q.stage === 'resolved') return { error: 'ما فيه سؤال مفتوح' };
  resolve(g, null, 'skipped', now);
  return ok;
}

/** Called by the room timer when the current deadline passes. */
export function tick(g: Game, now: number): boolean {
  const q = g.q;
  if (g.phase !== 'question' || !q || q.deadline === null || now < q.deadline) return false;
  if (q.stage === 'duel') {
    record(q, false, null, true);
    lose(g, 'timeout', now);
  } else {
    // resolved: move on. Teams take turns picking, whoever won the letter.
    g.q = null;
    if (g.winner) {
      g.phase = 'over';
    } else {
      g.phase = 'pick';
      g.turn = other(g.turn);
    }
  }
  return true;
}

export function nextDeadline(g: Game | null): number | null {
  return g && g.phase === 'question' && g.q ? g.q.deadline : null;
}

export function viewOf(g: Game | null, opts: { seesAnswer: boolean }): GameView | null {
  if (!g) return null;
  const q = g.q;
  const resolved = q?.stage === 'resolved';
  return {
    size: g.size,
    cells: g.cells,
    phase: g.phase,
    turn: g.turn,
    picker: null, // filled in by the room, which knows the players
    opponent: null,
    round: g.round,
    scores: g.scores,
    winner: g.phase === 'over' || resolved ? g.winner : null,
    winningPath: g.phase === 'over' || resolved ? g.winningPath : null,
    question: q
      ? {
          cellId: q.cellId,
          letter: q.letter,
          text: q.question.question,
          categoryLabel: q.question.categoryLabel,
          stage: q.stage,
          duelists: q.duelists,
          turn: q.turn,
          number: q.number,
          deadline: q.deadline,
          // During the duel only the presenter sees the current answer; resolved shows it to all.
          answer: opts.seesAnswer || resolved ? q.question.answer : null,
          hint: opts.seesAnswer ? q.question.hint : null,
          history: q.history,
          result: q.result,
        }
      : null,
  };
}
