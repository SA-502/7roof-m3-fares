/**
 * Server-side game rules for online rooms. Pure state transitions, no sockets or timers,
 * so they can be unit-tested directly. Every function returns { error } on an invalid move.
 */
import type { BoardSize, HexCell, RealCategory, Team, TriviaQuestion } from '../../src/types/game';
import { DEFAULT_CATEGORIES } from '../../src/types/game';
import { createBoard, findWinningPath, replaceCellLetter } from '../../src/utils/hexLogic';
import { isArabicAnswerMatch, pickBankQuestion } from '../../src/data/questionsBank';
import type {
  GameView,
  Judging,
  OnlinePhase,
  OnlineTeamStats,
  QuestionResult,
  QuestionStage,
  WrongGuess,
} from '../../src/online/protocol';

export const BUZZ_WINDOW_MS = 25_000;
export const RESULT_PAUSE_MS = 3_200;
export const MAX_ANSWER_LENGTH = 60;
/**
 * Small tolerance (80ms) for network jitter after client RTT clock sync,
 * without allowing early-buzz exploits before the button renders.
 */
export const BUZZ_OPEN_GRACE_MS = 80;

export function readingTimeMs(text: string): number {
  return Math.min(4_000, Math.max(2_000, 1_000 + text.length * 25));
}

/** How long a presenter may take to read a question aloud (unhurried Arabic speech plus a margin). */
export function speakingTimeMs(text: string): number {
  return Math.min(20_000, 3_000 + text.length * 110);
}

export function stealSeconds(answerSeconds: number): number {
  return Math.max(7, Math.ceil(answerSeconds / 2));
}

export interface Contestant {
  id: string;
  name: string;
  seat: Team | 'spectator';
  correct: number;
}

export type OnlineRosters = Record<Team, Contestant[]>;
const EMPTY_ROSTERS: OnlineRosters = { green: [], orange: [] };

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
  cooldownPlayerIds: string[];
  swapVotes: { green: boolean; orange: boolean };
  swapped: boolean;
  nextTurn: Team;
  rosters: OnlineRosters;
}

export interface Game {
  judging: Judging;
  /** Only the presenter receives the question text; see RoomSettings.presenterReads. */
  presenterReads: boolean;
  answerSeconds: number;
  categories: RealCategory[];
  size: BoardSize;
  cells: HexCell[];
  phase: OnlinePhase;
  turn: Team;
  q: ActiveQuestion | null;
  round: number;
  scores: { green: number; orange: number };
  winner: Team | null;
  winningPath: string[] | null;
  /** Carried across rounds in the same room (and seeded from players' recent history) so questions don't repeat. */
  usedIds: Set<string>;
  /** How many letters each team has picked; rotates the picker through the team's players. */
  pickCounts: { green: number; orange: number };
  /** Tracks who buzzed on the immediately preceding question for each team (1-question cooldown). */
  lastBuzzerByTeam: Record<Team, string | null>;
  roundStats: { green: OnlineTeamStats; orange: OnlineTeamStats };
}

type Result = { ok: true } | { error: string };
const ok: Result = { ok: true };
const other = (t: Team): Team => (t === 'green' ? 'orange' : 'green');

export interface GameOptions {
  judging: Judging;
  presenterReads?: boolean;
  answerSeconds: number;
  categories: RealCategory[];
  size: BoardSize;
  seedUsedIds?: Iterable<string>;
}

export function newGame(opts: GameOptions, previous?: Game | null): Game {
  const usedIds = previous ? previous.usedIds : new Set<string>(opts.seedUsedIds ?? []);
  if (opts.seedUsedIds && previous) {
    for (const id of opts.seedUsedIds) usedIds.add(id);
  }
  const categories = opts.categories.length > 0 ? [...opts.categories] : [...DEFAULT_CATEGORIES];
  return {
    judging: opts.judging,
    presenterReads: opts.judging === 'host' && opts.presenterReads === true,
    answerSeconds: opts.answerSeconds,
    categories,
    size: opts.size,
    cells: createBoard(opts.size),
    phase: 'pick',
    turn: previous ? other(previous.winner ?? previous.turn) : 'green',
    q: null,
    round: previous ? previous.round + 1 : 1,
    scores: previous ? { ...previous.scores } : { green: 0, orange: 0 },
    winner: null,
    winningPath: null,
    usedIds,
    pickCounts: previous ? { ...previous.pickCounts } : { green: 0, orange: 0 },
    lastBuzzerByTeam: { green: null, orange: null },
    roundStats: {
      green: { correct: 0, wrong: 0 },
      orange: { correct: 0, wrong: 0 },
    },
  };
}

function drawQuestion(g: Game, letter: string): TriviaQuestion | null {
  const q = pickBankQuestion(letter, g.categories, g.usedIds);
  if (q) g.usedIds.add(q.id);
  return q;
}

function computeCooldownIds(g: Game, rosters: OnlineRosters): string[] {
  const ids: string[] = [];
  for (const team of ['green', 'orange'] as const) {
    const lastId = g.lastBuzzerByTeam[team];
    const teamPlayers = rosters[team];
    if (lastId && teamPlayers.length >= 2 && teamPlayers.some((p) => p.id === lastId)) {
      ids.push(lastId);
    }
  }
  return ids;
}

function setQuestion(
  g: Game,
  cellId: string,
  question: TriviaQuestion,
  now: number,
  cooldownPlayerIds: string[],
  rosters: OnlineRosters,
  swapped = false
) {
  // When the presenter reads aloud, nothing runs until they say they are starting (startReading).
  const oral = g.presenterReads;
  const buzzOpensAt = oral ? now : now + readingTimeMs(question.question);
  g.q = {
    cellId,
    question,
    stage: oral ? 'ready' : 'buzz',
    answeringTeam: null,
    answeringPlayerId: null,
    answeringName: null,
    deadline: oral ? null : buzzOpensAt + BUZZ_WINDOW_MS,
    buzzOpensAt,
    wrongGuesses: [],
    result: null,
    cooldownPlayerIds,
    swapVotes: { green: false, orange: false },
    swapped,
    nextTurn: other(g.turn),
    rosters,
  };
  g.phase = 'question';
}

/**
 * Opens a letter. Everyone on both teams may buzz once reading time finishes,
 * except a player on 1-question cooldown when their team has 2+ online players.
 */
export function pickCell(
  g: Game,
  cellId: string,
  now: number,
  rosters: OnlineRosters = EMPTY_ROSTERS
): Result {
  if (g.phase !== 'pick') return { error: 'انتظر انتهاء السؤال الحالي' };
  const cell = g.cells.find((c) => c.id === cellId);
  if (!cell) return { error: 'خلية غير موجودة' };
  if (cell.owner !== 'neutral') return { error: 'هذا الحرف محسوم' };
  const question = drawQuestion(g, cell.letter);
  if (!question) return { error: 'ما فيه أسئلة لهذا الحرف' };

  const cooldownIds = computeCooldownIds(g, rosters);
  // Consume cooldowns now so nobody stays locked out for more than 1 question
  g.lastBuzzerByTeam = { green: null, orange: null };
  g.pickCounts[g.turn] += 1;
  setQuestion(g, cellId, question, now, cooldownIds, rosters, false);
  return ok;
}

/** The presenter starts reading aloud: the buzzer opens for everyone at once, from the first word. */
export function startReading(g: Game, now: number): Result {
  const q = g.q;
  if (!q || q.stage !== 'ready') return { error: 'القراءة بدأت من قبل' };
  q.stage = 'buzz';
  q.buzzOpensAt = now;
  q.deadline = now + speakingTimeMs(q.question.question) + BUZZ_WINDOW_MS;
  return ok;
}

/** The presenter finished re-reading the question to the stealing team: their clock starts now. */
export function startStealClock(g: Game, now: number): Result {
  const q = g.q;
  if (!q || q.stage !== 'steal' || q.deadline !== null) return { error: 'الوقت شغّال من قبل' };
  q.deadline = now + stealSeconds(g.answerSeconds) * 1000;
  return ok;
}

/** Presenter in host mode swaps the question immediately before anyone buzzes. */
export function swapQuestion(g: Game, now: number): Result {
  if (!g.q || (g.q.stage !== 'buzz' && g.q.stage !== 'ready')) return { error: 'ما تقدر تغيّر السؤال الحين' };
  const cell = g.cells.find((c) => c.id === g.q!.cellId)!;
  const question = drawQuestion(g, cell.letter);
  if (!question) return { error: 'ما فيه سؤال بديل' };
  setQuestion(g, cell.id, question, now, g.q.cooldownPlayerIds, g.q.rosters, true);
  return ok;
}

/**
 * Auto mode: fair two-team consent swap. Requires at least 1 vote from Green and 1 from Orange
 * (max once per cell turn) so no single player/owner can fish for easy questions.
 */
export function voteSwap(g: Game, player: Contestant, now: number): Result {
  if (!g.q || g.q.stage !== 'buzz') return { error: 'التصويت متاح قبل ضغط الجرس فقط' };
  if (g.q.swapped) return { error: 'تم تبديل السؤال مرة لهذا الحرف' };
  if (player.seat !== 'green' && player.seat !== 'orange') {
    return { error: 'التصويت لأعضاء الفريقين فقط' };
  }
  g.q.swapVotes[player.seat] = true;
  if (g.q.swapVotes.green && g.q.swapVotes.orange) {
    return swapQuestion(g, now);
  }
  return ok;
}

export function buzz(g: Game, player: Contestant, now: number, rosters?: OnlineRosters): Result {
  if (g.q?.stage === 'ready') return { error: 'انتظر المقدم يبدأ القراءة' };
  if (!g.q || g.q.stage !== 'buzz') return { error: 'الجرس مقفل' };
  if (player.seat === 'spectator') return { error: 'انضم لفريق عشان تضغط الجرس' };
  if (rosters) g.q.rosters = rosters;

  const liveTeamCount = g.q.rosters[player.seat].length;
  // Enforce 1-question cooldown only if at least one other teammate is currently online
  if (g.q.cooldownPlayerIds.includes(player.id) && liveTeamCount >= 2) {
    return { error: 'أنت في استراحة هذا السؤال لإعطاء فرصة لزملائك!' };
  }
  if (now < g.q.buzzOpensAt - BUZZ_OPEN_GRACE_MS) return { error: 'انتظر يفتح الجرس' };

  g.q.stage = 'answer';
  g.q.answeringTeam = player.seat;
  g.q.answeringPlayerId = player.id;
  g.q.answeringName = player.name;
  g.q.deadline = now + g.answerSeconds * 1000;
  g.lastBuzzerByTeam[player.seat] = player.id;
  return ok;
}

function resolve(
  g: Game,
  winner: Team | null,
  byName: string | null,
  reason: QuestionResult['reason'],
  now: number
) {
  const q = g.q!;
  q.stage = 'resolved';
  q.result = { winner, byName, reason };
  q.deadline = now + RESULT_PAUSE_MS;

  if (winner) {
    g.roundStats[winner].correct += 1;
    // The team that lost the cell gets to pick the next letter (prevents steal + pick double-cell swings)
    q.nextTurn = other(winner);
    g.cells = g.cells.map((c) => (c.id === q.cellId ? { ...c, owner: winner } : c));
    const path = findWinningPath(g.cells, g.size, winner);
    if (path) {
      g.winner = winner;
      g.winningPath = path;
      g.scores[winner] += 1;
    }
  } else {
    q.nextTurn = other(g.turn);
  }
}

/** A wrong answer or timeout: give the other team one shorter steal window; otherwise nobody gets the letter. */
function miss(g: Game, reason: 'wrong' | 'timeout', now: number, rosters?: OnlineRosters) {
  const q = g.q!;
  if (rosters) q.rosters = rosters;
  if (q.answeringTeam) {
    g.roundStats[q.answeringTeam].wrong += 1;
  }

  if (q.stage === 'answer' && q.answeringTeam) {
    const stealTeam = other(q.answeringTeam);
    const stealMembers = q.rosters[stealTeam];
    q.stage = 'steal';
    q.answeringTeam = stealTeam;
    if (g.judging === 'auto' && stealMembers.length === 1) {
      q.answeringPlayerId = stealMembers[0].id;
      q.answeringName = stealMembers[0].name;
    } else {
      q.answeringPlayerId = null;
      q.answeringName = null;
    }
    // The first team may have cut the presenter off, so the stealing team hears the question in full first.
    q.deadline = g.presenterReads ? null : now + stealSeconds(g.answerSeconds) * 1000;
    return;
  }
  resolve(g, null, null, reason, now);
}

/** During steal in auto mode, a teammate claims the keyboard so two teammates don't collide. */
export function claimSteal(g: Game, player: Contestant): Result {
  if (g.judging !== 'auto') return { error: 'المقدم يحكم شفهياً في هذا الوضع' };
  const q = g.q;
  if (!q || q.stage !== 'steal') return { error: 'ما فيه فرصة سرقة حالياً' };
  if (player.seat !== q.answeringTeam) return { error: 'فرصة السرقة للفريق الآخر' };
  if (q.answeringPlayerId && q.answeringPlayerId !== player.id) {
    return { error: `${q.answeringName ?? 'زميلك'} استلم الإجابة بالفعل` };
  }
  q.answeringPlayerId = player.id;
  q.answeringName = player.name;
  return ok;
}

function canAnswer(g: Game, player: Contestant): boolean {
  const q = g.q;
  if (!q || player.seat === 'spectator') return false;
  if (q.stage === 'answer') return q.answeringPlayerId === player.id;
  if (q.stage === 'steal') {
    if (q.answeringTeam !== player.seat) return false;
    return q.answeringPlayerId === null || q.answeringPlayerId === player.id;
  }
  return false;
}

/** Auto mode: the answering player types the answer and the server checks it with smart Arabic matching. */
export function answer(
  g: Game,
  player: Contestant,
  text: string,
  now: number,
  rosters?: OnlineRosters
): Result {
  if (g.judging !== 'auto') return { error: 'المقدم هو اللي يحكم في هذا الوضع' };
  const q = g.q;
  if (!q || !canAnswer(g, player)) return { error: 'مو دورك تجاوب' };
  const typed = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER_LENGTH);
  if (!typed) return { error: 'اكتب الإجابة' };

  q.answeringPlayerId = player.id;
  q.answeringName = player.name;

  if (isArabicAnswerMatch(typed, q.question.answer, q.question.acceptedAnswers)) {
    player.correct += 1;
    resolve(g, player.seat as Team, player.name, 'correct', now);
  } else {
    q.wrongGuesses.push({ name: player.name, text: typed, team: player.seat as Team });
    miss(g, 'wrong', now, rosters);
  }
  return ok;
}

/**
 * Host mode: the presenter judges. `team` lets them award the letter to either team at any point
 * of an open question; without it, the verdict applies to the team currently answering.
 * A "wrong" verdict naming a team that is no longer answering is refused, so a tap that lands just
 * after the clock ran out cannot burn the other team's steal.
 */
export function judge(
  g: Game,
  correct: boolean,
  answeredBy: Contestant | null,
  now: number,
  team?: Team | null,
  rosters?: OnlineRosters
): Result {
  if (g.judging !== 'host') return { error: 'الحكم تلقائي في هذا الوضع' };
  const q = g.q;
  if (!q || q.stage === 'resolved') return { error: 'ما فيه سؤال مفتوح' };
  if (q.stage === 'ready') return { error: 'ابدأ قراءة السؤال أول' };
  if (correct) {
    const winner = team ?? q.answeringTeam;
    if (!winner) return { error: 'اختر الفريق اللي جاوب صح' };
    const byAnswerer = q.answeringTeam === winner;
    if (byAnswerer && answeredBy && answeredBy.seat === winner) answeredBy.correct += 1;
    resolve(g, winner, byAnswerer ? q.answeringName : null, 'correct', now);
    return ok;
  }
  if (q.stage !== 'answer' && q.stage !== 'steal') return { error: 'ما أحد يجاوب الحين' };
  if (team && team !== q.answeringTeam) return { error: 'انتهى وقتهم، الدور على الفريق الثاني' };
  miss(g, 'wrong', now, rosters);
  return ok;
}

/** Presenter in host mode ends the question without a winner (letter will refresh automatically). */
export function skip(g: Game, now: number): Result {
  if (!g.q || g.q.stage === 'resolved') return { error: 'ما فيه سؤال مفتوح' };
  resolve(g, null, null, 'skipped', now);
  return ok;
}

/** Called by the room timer when the current deadline passes. */
export function tick(g: Game, now: number, rosters?: OnlineRosters): boolean {
  const q = g.q;
  if (g.phase !== 'question' || !q || q.deadline === null || now < q.deadline) return false;
  if (q.stage === 'buzz') {
    resolve(g, null, null, 'timeout', now);
  } else if (q.stage === 'answer' || q.stage === 'steal') {
    miss(g, 'timeout', now, rosters);
  } else {
    // resolved: if nobody won the cell, replace its letter so the board never stalls on one letter
    if (!q.result?.winner) {
      g.cells = replaceCellLetter(g.cells, q.cellId);
    }
    const nextTurn = q.nextTurn;
    g.q = null;
    if (g.winner) {
      g.phase = 'over';
    } else {
      g.phase = 'pick';
      g.turn = nextTurn;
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
  const hideText = g.presenterReads && !opts.seesAnswer;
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
    roundStats: g.roundStats,
    question: q
      ? {
          id: hideText && !resolved ? null : q.question.id,
          cellId: q.cellId,
          letter: q.question.letter,
          text: hideText ? null : q.question.question,
          categoryLabel: q.question.categoryLabel,
          stage: q.stage,
          // Hide wrong guesses until resolved (except presenter) so typos/near-misses never leak to stealing team!
          wrongGuesses: opts.seesAnswer || resolved ? q.wrongGuesses : [],
          answeringTeam: q.answeringTeam,
          answeringPlayerId: q.answeringPlayerId,
          answeringName: q.answeringName,
          deadline: q.deadline,
          buzzOpensAt: q.buzzOpensAt,
          answer: opts.seesAnswer || resolved ? q.question.answer : null,
          hint: opts.seesAnswer ? q.question.hint : null,
          result: q.result,
          cooldownPlayerIds: q.cooldownPlayerIds,
          swapVotes: q.swapVotes,
          canSwap: g.judging === 'auto' && q.stage === 'buzz' && !q.swapped,
        }
      : null,
  };
}
