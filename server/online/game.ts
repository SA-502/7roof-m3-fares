/**
 * Server-side game rules for online rooms. Pure state transitions, no sockets or timers,
 * so they can be unit-tested directly. Every function returns { error } on an invalid move.
 */
import { randomInt } from 'node:crypto';
import type { BoardSize, HexCell, QuestionCategory, Team, TriviaQuestion } from '../../src/types/game';
import { createBoard, findWinningPath } from '../../src/utils/hexLogic';
import { pickBankQuestion } from '../../src/data/questionsBank';
import type {
  GamePhase,
  GameView,
  Judging,
  QuestionResult,
  QuestionStage,
} from '../../src/online/protocol';

export const BUZZ_WINDOW_MS = 30_000;
export const RESULT_PAUSE_MS = 3_500;
/**
 * Anti-spam: the buzzer stays locked while everyone reads the question. Pressing before it
 * opens is a false start and locks that player out of this question. Presses a moment before
 * opening are ignored instead of punished, to absorb network lag and clock drift.
 */
export const FALSE_START_GRACE_MS = 400;
export function readingTimeMs(text: string): number {
  return Math.min(6_000, Math.max(3_000, 1_500 + text.length * 40));
}

export interface Contestant {
  id: string;
  name: string;
  seat: Team | 'spectator';
  correct: number;
}

interface ActiveQuestion {
  cellId: string;
  question: TriviaQuestion;
  choices: string[];
  stage: QuestionStage;
  answeringTeam: Team | null;
  answeringPlayerId: string | null;
  answeringName: string | null;
  deadline: number | null;
  /** Server time when the buzzer unlocks. */
  buzzOpensAt: number;
  /** Players who pressed too early and can't buzz on this question. */
  lockedOut: string[];
  eliminated: string[];
  result: QuestionResult | null;
}

export interface Game {
  judging: Judging;
  answerSeconds: number;
  category: QuestionCategory;
  size: BoardSize;
  cells: HexCell[];
  phase: GamePhase;
  turn: Team;
  q: ActiveQuestion | null;
  round: number;
  scores: { green: number; orange: number };
  winner: Team | null;
  winningPath: string[] | null;
  /** Carried across rounds in the same room so questions don't repeat. */
  usedIds: Set<string>;
}

/** `changed` marks a rejected move that still changed state (e.g. a false-start lockout) and must be broadcast. */
type Result = { ok: true } | { error: string; changed?: boolean };
const ok: Result = { ok: true };
const other = (t: Team): Team => (t === 'green' ? 'orange' : 'green');

function shuffled<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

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
  };
}

function drawQuestion(g: Game, letter: string): TriviaQuestion | null {
  const q = pickBankQuestion(letter, g.category, g.usedIds);
  if (q) g.usedIds.add(q.id);
  return q;
}

function setQuestion(g: Game, cellId: string, question: TriviaQuestion, now: number) {
  const buzzOpensAt = now + readingTimeMs(question.question);
  g.q = {
    cellId,
    question,
    choices: shuffled(Array.from(new Set([question.answer, ...question.wrongChoices]))),
    stage: 'buzz',
    answeringTeam: null,
    answeringPlayerId: null,
    answeringName: null,
    deadline: buzzOpensAt + BUZZ_WINDOW_MS,
    buzzOpensAt,
    lockedOut: [],
    eliminated: [],
    result: null,
  };
  g.phase = 'question';
}

/** A player of the team whose turn it is (or the room owner) opens a letter. */
export function pickCell(g: Game, cellId: string, now: number): Result {
  if (g.phase !== 'pick') return { error: 'انتظر انتهاء السؤال الحالي' };
  const cell = g.cells.find((c) => c.id === cellId);
  if (!cell) return { error: 'خلية غير موجودة' };
  if (cell.owner !== 'neutral') return { error: 'هذا الحرف محسوم' };
  const question = drawQuestion(g, cell.letter);
  if (!question) return { error: 'ما فيه أسئلة لهذا الحرف' };
  setQuestion(g, cellId, question, now);
  return ok;
}

/** Owner swaps the question for another one of the same letter before anyone buzzes. */
export function swapQuestion(g: Game, now: number): Result {
  if (!g.q || g.q.stage !== 'buzz') return { error: 'ما تقدر تغيّر السؤال الحين' };
  const cell = g.cells.find((c) => c.id === g.q!.cellId)!;
  const question = drawQuestion(g, cell.letter);
  if (!question) return { error: 'ما فيه سؤال بديل' };
  setQuestion(g, cell.id, question, now);
  return ok;
}

export function buzz(g: Game, player: Contestant, now: number): Result {
  if (!g.q || g.q.stage !== 'buzz') return { error: 'الجرس مقفل' };
  if (player.seat === 'spectator') return { error: 'انضم لفريق عشان تضغط الجرس' };
  if (g.q.lockedOut.includes(player.id)) return { error: 'ضغطت قبل يفتح الجرس، انحرمت من هالسؤال' };
  if (now < g.q.buzzOpensAt) {
    if (now < g.q.buzzOpensAt - FALSE_START_GRACE_MS) {
      g.q.lockedOut.push(player.id);
      return { error: 'استعجلت! ضغطت قبل يفتح الجرس وانحرمت من هالسؤال', changed: true };
    }
    return { error: 'انتظر يفتح الجرس' };
  }
  g.q.stage = 'answer';
  g.q.answeringTeam = player.seat;
  g.q.answeringPlayerId = player.id;
  g.q.answeringName = player.name;
  g.q.deadline = now + g.answerSeconds * 1000;
  return ok;
}

function resolve(g: Game, winner: Team | null, byName: string | null, reason: QuestionResult['reason'], now: number) {
  const q = g.q!;
  q.stage = 'resolved';
  q.result = { winner, byName, reason };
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

/** A wrong answer or a timeout: give the other team one chance, otherwise nobody gets the letter. */
function miss(g: Game, reason: 'wrong' | 'timeout', now: number) {
  const q = g.q!;
  if (q.stage === 'answer' && q.answeringTeam) {
    q.stage = 'steal';
    q.answeringTeam = other(q.answeringTeam);
    q.answeringPlayerId = null;
    q.answeringName = null;
    q.deadline = now + g.answerSeconds * 1000;
    return;
  }
  resolve(g, null, null, reason, now);
}

function canAnswer(g: Game, player: Contestant): boolean {
  const q = g.q;
  if (!q || player.seat === 'spectator') return false;
  if (q.stage === 'answer') return q.answeringPlayerId === player.id;
  if (q.stage === 'steal') return q.answeringTeam === player.seat;
  return false;
}

/** Auto mode: the answering player picks one of the choices. */
export function answer(g: Game, player: Contestant, choice: string, now: number): Result {
  if (g.judging !== 'auto') return { error: 'المقدم هو اللي يحكم في هذا الوضع' };
  const q = g.q;
  if (!q || !canAnswer(g, player)) return { error: 'مو دورك تجاوب' };
  if (!q.choices.includes(choice) || q.eliminated.includes(choice)) return { error: 'اختيار غير صالح' };
  if (choice === q.question.answer) {
    player.correct += 1;
    resolve(g, player.seat as Team, player.name, 'correct', now);
  } else {
    q.eliminated.push(choice);
    miss(g, 'wrong', now);
  }
  return ok;
}

/** Host mode: the presenter marks the current answer right or wrong. */
export function judge(g: Game, correct: boolean, answeredBy: Contestant | null, now: number): Result {
  if (g.judging !== 'host') return { error: 'الحكم تلقائي في هذا الوضع' };
  const q = g.q;
  if (!q || (q.stage !== 'answer' && q.stage !== 'steal') || !q.answeringTeam) return { error: 'ما فيه إجابة تنتظر الحكم' };
  if (correct) {
    if (answeredBy && answeredBy.seat === q.answeringTeam) answeredBy.correct += 1;
    resolve(g, q.answeringTeam, q.answeringName ?? answeredBy?.name ?? null, 'correct', now);
  } else {
    miss(g, 'wrong', now);
  }
  return ok;
}

/** Owner ends the question without a winner (e.g. nobody knows it). */
export function skip(g: Game, now: number): Result {
  if (!g.q || g.q.stage === 'resolved') return { error: 'ما فيه سؤال مفتوح' };
  resolve(g, null, null, 'skipped', now);
  return ok;
}

/** Called by the room timer when the current deadline passes. */
export function tick(g: Game, now: number): boolean {
  const q = g.q;
  if (g.phase !== 'question' || !q || q.deadline === null || now < q.deadline) return false;
  if (q.stage === 'buzz') {
    resolve(g, null, null, 'timeout', now);
  } else if (q.stage === 'answer' || q.stage === 'steal') {
    miss(g, 'timeout', now);
  } else {
    // resolved: move on
    const winner = q.result?.winner ?? null;
    g.q = null;
    if (g.winner) {
      g.phase = 'over';
    } else {
      g.phase = 'pick';
      g.turn = winner ?? other(g.turn);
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
  // Auto mode shows the 4 choices to everyone from the start, so buzzing early gives no extra information.
  const showChoices = g.judging === 'auto' && !!q;
  return {
    size: g.size,
    cells: g.cells,
    phase: g.phase,
    turn: g.turn,
    round: g.round,
    scores: g.scores,
    winner: g.phase === 'over' || resolved ? g.winner : null,
    winningPath: g.phase === 'over' || resolved ? g.winningPath : null,
    question: q
      ? {
          cellId: q.cellId,
          letter: q.question.letter,
          text: q.question.question,
          categoryLabel: q.question.categoryLabel,
          stage: q.stage,
          choices: showChoices || (resolved && g.judging === 'auto') ? q.choices : null,
          eliminated: q.eliminated,
          answeringTeam: q.answeringTeam,
          answeringPlayerId: q.answeringPlayerId,
          answeringName: q.answeringName,
          deadline: q.deadline,
          buzzOpensAt: q.buzzOpensAt,
          lockedOut: q.lockedOut,
          answer: opts.seesAnswer || resolved ? q.question.answer : null,
          hint: opts.seesAnswer ? q.question.hint : null,
          result: q.result,
        }
      : null,
  };
}
