/**
 * Server-side game rules for online rooms. Pure state transitions, no sockets or timers,
 * so they can be unit-tested directly. Every function returns { error } on an invalid move.
 */
import type { BoardSize, HexCell, QuestionCategory, Team, TriviaQuestion } from '../../src/types/game';
import { createBoard, findWinningPath } from '../../src/utils/hexLogic';
import { isArabicAnswerMatch, pickBankQuestion } from '../../src/data/questionsBank';
import type {
  GamePhase,
  GameView,
  Judging,
  QuestionResult,
  QuestionStage,
  WrongGuess,
} from '../../src/online/protocol';

export const BUZZ_WINDOW_MS = 30_000;
export const RESULT_PAUSE_MS = 3_500;
export const MAX_ANSWER_LENGTH = 60;
/**
 * The buzzer stays locked while everyone reads the question, so a letter isn't won by whoever
 * taps fastest. Presses just before it opens still count, to absorb network lag and clock drift.
 */
export const BUZZ_OPEN_GRACE_MS = 300;
export function readingTimeMs(text: string): number {
  return Math.min(4_000, Math.max(2_000, 1_000 + text.length * 25));
}

export interface FaceoffSeat {
  id: string;
  name: string;
}
/** One player per team faces off on each question (null = no restriction for that team). */
export type Faceoff = Record<Team, FaceoffSeat | null>;
const OPEN_FACEOFF: Faceoff = { green: null, orange: null };

export interface Contestant {
  id: string;
  name: string;
  seat: Team | 'spectator';
  correct: number;
}

interface ActiveQuestion {
  cellId: string;
  question: TriviaQuestion;
  stage: QuestionStage;
  answeringTeam: Team | null;
  answeringPlayerId: string | null;
  answeringName: string | null;
  deadline: number | null;
  /** Server time when the buzzer unlocks. */
  buzzOpensAt: number;
  wrongGuesses: WrongGuess[];
  result: QuestionResult | null;
  faceoff: Faceoff;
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
  /** How many letters each team has picked; rotates the picker through the team's players. */
  pickCounts: { green: number; orange: number };
  /** How many questions each team has played; rotates who faces off for that team. */
  faceoffCounts: { green: number; orange: number };
}

type Result = { ok: true } | { error: string };
const ok: Result = { ok: true };
const other = (t: Team): Team => (t === 'green' ? 'orange' : 'green');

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
    pickCounts: previous ? { ...previous.pickCounts } : { green: 0, orange: 0 },
    faceoffCounts: previous ? { ...previous.faceoffCounts } : { green: 0, orange: 0 },
  };
}

function drawQuestion(g: Game, letter: string): TriviaQuestion | null {
  const q = pickBankQuestion(letter, g.category, g.usedIds);
  if (q) g.usedIds.add(q.id);
  return q;
}

function setQuestion(g: Game, cellId: string, question: TriviaQuestion, now: number, faceoff: Faceoff) {
  const buzzOpensAt = now + readingTimeMs(question.question);
  g.q = {
    cellId,
    question,
    stage: 'buzz',
    answeringTeam: null,
    answeringPlayerId: null,
    answeringName: null,
    deadline: buzzOpensAt + BUZZ_WINDOW_MS,
    buzzOpensAt,
    wrongGuesses: [],
    result: null,
    faceoff,
  };
  g.phase = 'question';
}

/**
 * Opens a letter. `faceoff` names the one player per team allowed to buzz on this question
 * (the room rotates it so the fastest tapper can't take every question).
 */
export function pickCell(g: Game, cellId: string, now: number, faceoff: Faceoff = OPEN_FACEOFF): Result {
  if (g.phase !== 'pick') return { error: 'انتظر انتهاء السؤال الحالي' };
  const cell = g.cells.find((c) => c.id === cellId);
  if (!cell) return { error: 'خلية غير موجودة' };
  if (cell.owner !== 'neutral') return { error: 'هذا الحرف محسوم' };
  const question = drawQuestion(g, cell.letter);
  if (!question) return { error: 'ما فيه أسئلة لهذا الحرف' };
  g.pickCounts[g.turn] += 1;
  if (faceoff.green) g.faceoffCounts.green += 1;
  if (faceoff.orange) g.faceoffCounts.orange += 1;
  setQuestion(g, cellId, question, now, faceoff);
  return ok;
}

/** Owner swaps the question for another one of the same letter before anyone buzzes. */
export function swapQuestion(g: Game, now: number): Result {
  if (!g.q || g.q.stage !== 'buzz') return { error: 'ما تقدر تغيّر السؤال الحين' };
  const cell = g.cells.find((c) => c.id === g.q!.cellId)!;
  const question = drawQuestion(g, cell.letter);
  if (!question) return { error: 'ما فيه سؤال بديل' };
  setQuestion(g, cell.id, question, now, g.q!.faceoff);
  return ok;
}

export function buzz(g: Game, player: Contestant, now: number): Result {
  if (!g.q || g.q.stage !== 'buzz') return { error: 'الجرس مقفل' };
  if (player.seat === 'spectator') return { error: 'انضم لفريق عشان تضغط الجرس' };
  const mine = g.q.faceoff[player.seat];
  if (mine && mine.id !== player.id) return { error: `هالسؤال مواجهة بين ${namesOf(g.q.faceoff)}` };
  if (now < g.q.buzzOpensAt - BUZZ_OPEN_GRACE_MS) return { error: 'انتظر يفتح الجرس' };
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

function namesOf(f: Faceoff): string {
  return [f.green?.name, f.orange?.name].filter(Boolean).join(' و');
}

function canAnswer(g: Game, player: Contestant): boolean {
  const q = g.q;
  if (!q || player.seat === 'spectator') return false;
  if (q.stage === 'answer') return q.answeringPlayerId === player.id;
  if (q.stage === 'steal') {
    if (q.answeringTeam !== player.seat) return false;
    const stealer = q.faceoff[player.seat];
    return !stealer || stealer.id === player.id;
  }
  return false;
}

/** Auto mode: the answering player types the answer and the server checks it (forgiving spelling). */
export function answer(g: Game, player: Contestant, text: string, now: number): Result {
  if (g.judging !== 'auto') return { error: 'المقدم هو اللي يحكم في هذا الوضع' };
  const q = g.q;
  if (!q || !canAnswer(g, player)) return { error: 'مو دورك تجاوب' };
  const typed = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER_LENGTH);
  if (!typed) return { error: 'اكتب الإجابة' };
  if (isArabicAnswerMatch(typed, q.question.answer)) {
    player.correct += 1;
    resolve(g, player.seat as Team, player.name, 'correct', now);
  } else {
    q.wrongGuesses.push({ name: player.name, text: typed, team: player.seat as Team });
    miss(g, 'wrong', now);
  }
  return ok;
}

/**
 * Host mode: the presenter judges. `team` lets them award the letter to either team at any point
 * of an open question (players often just answer out loud without pressing the buzzer);
 * without it, the verdict applies to the team currently answering.
 */
export function judge(g: Game, correct: boolean, answeredBy: Contestant | null, now: number, team?: Team | null): Result {
  if (g.judging !== 'host') return { error: 'الحكم تلقائي في هذا الوضع' };
  const q = g.q;
  if (!q || q.stage === 'resolved') return { error: 'ما فيه سؤال مفتوح' };
  if (correct) {
    const winner = team ?? q.answeringTeam;
    if (!winner) return { error: 'اختر الفريق اللي جاوب صح' };
    const byAnswerer = q.answeringTeam === winner;
    if (byAnswerer && answeredBy && answeredBy.seat === winner) answeredBy.correct += 1;
    resolve(g, winner, byAnswerer ? q.answeringName : null, 'correct', now);
    return ok;
  }
  if (q.stage !== 'answer' && q.stage !== 'steal') return { error: 'ما أحد يجاوب الحين' };
  miss(g, 'wrong', now);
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
          wrongGuesses: q.wrongGuesses,
          answeringTeam: q.answeringTeam,
          answeringPlayerId: q.answeringPlayerId,
          answeringName: q.answeringName,
          deadline: q.deadline,
          buzzOpensAt: q.buzzOpensAt,
          answer: opts.seesAnswer || resolved ? q.question.answer : null,
          hint: opts.seesAnswer ? q.question.hint : null,
          result: q.result,
          faceoff: q.faceoff,
        }
      : null,
  };
}
