/**
 * Server-side game rules for online rooms. Pure state transitions, no sockets or timers,
 * so they can be unit-tested directly. Every function returns { error } on an invalid move.
 */
import type { BoardSize, HexCell, RealCategory, Team, TriviaQuestion } from '../../src/types/game';
import { DEFAULT_CATEGORIES } from '../../src/types/game';
import { createBoard, findWinningPath, replaceCellLetter } from '../../src/utils/hexLogic';
import { isArabicAnswerMatch, pickBankQuestion } from '../../src/data/questionsBank';
import type {
  BuzzChance,
  GameView,
  Judging,
  OnlinePhase,
  OnlineTeamStats,
  QuestionResult,
  QuestionStage,
  WrongGuess,
} from '../../src/online/protocol';

export const BUZZ_WINDOW_MS = 25_000;
/** How long the second team has to decide to buzz (plus the re-read when the presenter reads aloud). */
export const SECOND_CHANCE_MS = 10_000;
/** Auto mode has nobody to end the question, so its open time is capped. */
export const OPEN_WINDOW_MS = 30_000;
/** Whoever just missed waits this long before buzzing again. */
export const RETRY_LOCK_MS = 3_000;
/** After an undo, a restored clock never has less than this left. */
export const UNDO_MIN_MS = 10_000;
const MAX_UNDO = 30;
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
  chance: BuzzChance;
  buzzTeam: Team | null;
  retry: { playerId: string; at: number } | null;
  /** Auto mode: when the open time ends for good. */
  openUntil: number | null;
  wrongGuesses: WrongGuess[];
  result: QuestionResult | null;
  cooldownPlayerIds: string[];
  swapVotes: { green: boolean; orange: boolean };
  swapped: boolean;
  nextTurn: Team;
  rosters: OnlineRosters;
}

/** Everything a presenter's step can change. Values are replaced or copied, never shared and mutated. */
type Undoable = Pick<
  Game,
  | 'cells'
  | 'phase'
  | 'turn'
  | 'q'
  | 'scores'
  | 'winner'
  | 'winningPath'
  | 'pickCounts'
  | 'lastBuzzerByTeam'
  | 'roundStats'
>;

interface UndoStep {
  id: number;
  label: string;
  at: number;
  before: Undoable;
  /** Player who was given a point by this step. */
  credited: Contestant | null;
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
  /** Presenter mode: steps that can be taken back, latest last. */
  undoSteps: UndoStep[];
  nextUndoId: number;
  undoCount: number;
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
    undoSteps: [],
    nextUndoId: 1,
    undoCount: 0,
  };
}

function snapshot(g: Game): Undoable {
  return {
    cells: g.cells,
    phase: g.phase,
    turn: g.turn,
    q: g.q && {
      ...g.q,
      wrongGuesses: [...g.q.wrongGuesses],
      swapVotes: { ...g.q.swapVotes },
    },
    scores: { ...g.scores },
    winner: g.winner,
    winningPath: g.winningPath,
    pickCounts: { ...g.pickCounts },
    lastBuzzerByTeam: { ...g.lastBuzzerByTeam },
    roundStats: { green: { ...g.roundStats.green }, orange: { ...g.roundStats.orange } },
  };
}

/** Remember the state before a step, so the presenter can take it back. Auto mode has no judge to err. */
function remember(g: Game, label: string, now: number, credited: Contestant | null = null) {
  if (g.judging !== 'host') return;
  g.undoSteps.push({ id: g.nextUndoId++, label, at: now, before: snapshot(g), credited });
  if (g.undoSteps.length > MAX_UNDO) g.undoSteps.shift();
}

/**
 * Presenter takes back the last step, even after the next letter was opened or the round was won.
 * `id` is the step they saw on screen, so a double tap cannot take back two.
 */
export function undo(g: Game, id: number, now: number): Result {
  const step = g.undoSteps[g.undoSteps.length - 1];
  if (!step) return { error: 'ما فيه شي تتراجع عنه' };
  if (step.id !== id) return { error: 'تغيّرت آخر حركة، شيّك وحاول مرة ثانية' };
  g.undoSteps.pop();
  Object.assign(g, step.before);
  if (step.credited) step.credited.correct = Math.max(0, step.credited.correct - 1);

  // Clocks continue from where they stood when the step was taken
  const q = g.q;
  const away = now - step.at;
  if (q) {
    if (q.deadline !== null) q.deadline = Math.max(q.deadline + away, now + UNDO_MIN_MS);
    if (q.buzzOpensAt > step.at) q.buzzOpensAt += away;
    q.retry = null;
  }
  g.undoCount += 1;
  return ok;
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
    chance: 'first',
    buzzTeam: null,
    retry: null,
    openUntil: null,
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

  remember(g, 'اختيار الحرف', now);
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

/** Presenter in host mode swaps the question immediately before anyone buzzes. */
export function swapQuestion(g: Game, now: number): Result {
  if (!g.q || (g.q.stage !== 'buzz' && g.q.stage !== 'ready'))
    return { error: 'ما تقدر تغيّر السؤال الحين' };
  const cell = g.cells.find((c) => c.id === g.q!.cellId)!;
  const question = drawQuestion(g, cell.letter);
  if (!question) return { error: 'ما فيه سؤال بديل' };
  remember(g, 'تبديل السؤال', now);
  setQuestion(g, cell.id, question, now, g.q.cooldownPlayerIds, g.q.rosters, true);
  return ok;
}

/**
 * Auto mode: fair two-team consent swap. Requires at least 1 vote from Green and 1 from Orange
 * (max once per cell turn) so no single player/owner can fish for easy questions.
 */
export function voteSwap(g: Game, player: Contestant, now: number): Result {
  if (!g.q || g.q.stage !== 'buzz' || g.q.chance !== 'first') {
    return { error: 'التصويت متاح قبل ضغط الجرس فقط' };
  }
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

  if (g.q.buzzTeam && g.q.buzzTeam !== player.seat) return { error: 'الفرصة الحين للفريق الثاني' };
  if (g.q.retry?.playerId === player.id && now < g.q.retry.at - BUZZ_OPEN_GRACE_MS) {
    return { error: 'توّك جاوبت، انتظر لحظة' };
  }

  const liveTeamCount = g.q.rosters[player.seat].length;
  // Enforce 1-question cooldown only on the first chance, and only if at least one other teammate is currently online
  if (g.q.chance === 'first' && g.q.cooldownPlayerIds.includes(player.id) && liveTeamCount >= 2) {
    return { error: 'أنت في استراحة هذا السؤال لإعطاء فرصة لزملائك!' };
  }
  if (now < g.q.buzzOpensAt - BUZZ_OPEN_GRACE_MS) return { error: 'انتظر يفتح الجرس' };

  g.q.stage = 'answer';
  g.q.answeringTeam = player.seat;
  g.q.answeringPlayerId = player.id;
  g.q.answeringName = player.name;
  g.q.deadline = now + g.answerSeconds * 1000;
  // Later chances are not a race, so only winning the first one costs a rest
  if (g.q.chance === 'first') g.lastBuzzerByTeam[player.seat] = player.id;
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
    // The team that lost the cell gets to pick the next letter (prevents double-cell swings)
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

/** Anyone may buzz, again and again, until a right answer (or, without a presenter, until time is up). */
function openToEveryone(g: Game, now: number, reason: 'wrong' | 'timeout' = 'timeout') {
  const q = g.q!;
  q.chance = 'open';
  q.buzzTeam = null;
  if (g.judging === 'auto') q.openUntil ??= now + OPEN_WINDOW_MS;
  q.deadline = q.openUntil;
  if (q.openUntil !== null && now >= q.openUntil) resolve(g, null, null, reason, now);
}

/** Presenter: the second team doesn't want it, so open the time to everyone now. */
export function openToAll(g: Game, now: number): Result {
  const q = g.q;
  if (!q || q.stage !== 'buzz' || q.chance !== 'second') return { error: 'الوقت مفتوح للكل من قبل' };
  remember(g, 'فتح الوقت للكل', now);
  openToEveryone(g, now);
  return ok;
}

/** A wrong answer or timeout: the other team may buzz next if they want; after that it is open to everyone. */
function miss(g: Game, reason: 'wrong' | 'timeout', now: number, rosters?: OnlineRosters) {
  const q = g.q!;
  if (rosters) q.rosters = rosters;
  const missed = q.answeringTeam!;
  g.roundStats[missed].wrong += 1;
  q.retry = q.answeringPlayerId ? { playerId: q.answeringPlayerId, at: now + RETRY_LOCK_MS } : null;
  q.stage = 'buzz';
  q.answeringTeam = null;
  q.answeringPlayerId = null;
  q.answeringName = null;

  if (q.chance === 'first') {
    q.chance = 'second';
    q.buzzTeam = other(missed);
    // The first team may have cut the presenter off, so leave time to read the question again in full
    const reread = g.presenterReads ? speakingTimeMs(q.question.question) : 0;
    q.deadline = now + reread + SECOND_CHANCE_MS;
    return;
  }
  openToEveryone(g, now, reason);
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
  if (!q || q.stage !== 'answer' || q.answeringPlayerId !== player.id) return { error: 'مو دورك تجاوب' };
  const typed = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER_LENGTH);
  if (!typed) return { error: 'اكتب الإجابة' };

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
 * after the clock ran out cannot burn the other team's chance.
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
    const credited = byAnswerer && answeredBy?.seat === winner ? answeredBy : null;
    remember(g, 'الحكم بصح', now, credited);
    if (credited) credited.correct += 1;
    resolve(g, winner, byAnswerer ? q.answeringName : null, 'correct', now);
    return ok;
  }
  if (q.stage !== 'answer') return { error: 'ما أحد يجاوب الحين' };
  if (team && team !== q.answeringTeam) return { error: 'انتهى وقتهم، الدور على الفريق الثاني' };
  remember(g, 'الحكم بخطأ', now);
  miss(g, 'wrong', now, rosters);
  return ok;
}

/** Presenter in host mode ends the question without a winner (letter will refresh automatically). */
export function skip(g: Game, now: number): Result {
  if (!g.q || g.q.stage === 'resolved') return { error: 'ما فيه سؤال مفتوح' };
  remember(g, 'التخطي', now);
  resolve(g, null, null, 'skipped', now);
  return ok;
}

/** Called by the room timer when the current deadline passes. */
export function tick(g: Game, now: number, rosters?: OnlineRosters): boolean {
  const q = g.q;
  if (g.phase !== 'question' || !q || q.deadline === null || now < q.deadline) return false;
  if (q.stage === 'buzz' && q.chance === 'second') {
    openToEveryone(g, now);
  } else if (q.stage === 'buzz') {
    remember(g, 'انتهاء الوقت', now);
    resolve(g, null, null, 'timeout', now);
  } else if (q.stage === 'answer') {
    remember(g, 'انتهاء الوقت', now);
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
  const lastStep = g.undoSteps[g.undoSteps.length - 1];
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
    undo: opts.seesAnswer && lastStep ? { id: lastStep.id, label: lastStep.label } : null,
    undoCount: g.undoCount,
    question: q
      ? {
          id: hideText && !resolved ? null : q.question.id,
          cellId: q.cellId,
          letter: q.question.letter,
          text: hideText ? null : q.question.question,
          categoryLabel: q.question.categoryLabel,
          stage: q.stage,
          // Hide wrong guesses until resolved (except presenter) so typos/near-misses never leak to the other team!
          wrongGuesses: opts.seesAnswer || resolved ? q.wrongGuesses : [],
          answeringTeam: q.answeringTeam,
          answeringPlayerId: q.answeringPlayerId,
          answeringName: q.answeringName,
          deadline: q.deadline,
          buzzOpensAt: q.buzzOpensAt,
          answer: opts.seesAnswer || resolved ? q.question.answer : null,
          hint: opts.seesAnswer ? q.question.hint : null,
          result: q.result,
          chance: q.chance,
          buzzTeam: q.buzzTeam,
          retry: q.retry,
          cooldownPlayerIds: q.cooldownPlayerIds,
          swapVotes: q.swapVotes,
          canSwap: g.judging === 'auto' && q.stage === 'buzz' && q.chance === 'first' && !q.swapped,
        }
      : null,
  };
}
