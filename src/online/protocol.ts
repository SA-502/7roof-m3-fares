/**
 * Shared types for online rooms: what the server sends to each device.
 * The server is the single source of truth; every client renders a RoomView.
 */
import type { BoardSize, HexCell, RealCategory, Team } from '../types/game';

/** host: the room owner is the presenter and judges answers. auto: buzzing player types the answer and the server checks it. */
export type Judging = 'host' | 'auto';
export type Seat = Team | 'spectator';

export const ANSWER_SECONDS = [10, 15, 20, 30] as const;
export type AnswerSeconds = (typeof ANSWER_SECONDS)[number];

export interface RoomSettings {
  judging: Judging;
  /**
   * Host judging only: the question text is sent to the presenter alone, who reads it aloud.
   * Players and display screens never receive it.
   */
  presenterReads: boolean;
  boardSize: BoardSize;
  answerSeconds: AnswerSeconds;
  categories: RealCategory[];
  greenName: string;
  orangeName: string;
}

export interface PlayerView {
  id: string;
  name: string;
  seat: Seat;
  online: boolean;
  isOwner: boolean;
  correct: number;
}

/**
 * ready: (presenter reads) only the presenter has the question; the buzzer is locked until they start reading.
 * buzz: question is up; after reading time, any active player not on 1-question cooldown may buzz.
 * answer: the buzzing player answers (auto: types answer; host: says it out loud, presenter judges).
 *   When the presenter reads aloud, the buzzer is open from the first word, so a buzz can interrupt them.
 * steal: the other team gets one shorter chance to steal the cell. When the presenter reads aloud,
 *   the clock waits (deadline is null) until they have re-read the question in full to that team.
 * resolved: result & wrong guesses are revealed briefly, then the round continues.
 */
export type QuestionStage = 'ready' | 'buzz' | 'answer' | 'steal' | 'resolved';

export interface QuestionResult {
  winner: Team | null;
  byName: string | null;
  reason: 'correct' | 'wrong' | 'timeout' | 'skipped';
}

export interface WrongGuess {
  name: string;
  team: Team;
  text: string;
}

export interface QuestionView {
  /** null while the question is hidden from this device, since ids can be looked up in the bundled bank. */
  id: string | null;
  cellId: string;
  letter: string;
  /** null on every device except the presenter's when the presenter reads aloud. */
  text: string | null;
  categoryLabel: string;
  stage: QuestionStage;
  /** Shown only to presenter while live, and to everyone once resolved (never leaks to stealing team!). */
  wrongGuesses: WrongGuess[];
  answeringTeam: Team | null;
  /** Set in `answer` stage, and in `steal` once a teammate claims the steal (or auto-set if 1 player). */
  answeringPlayerId: string | null;
  answeringName: string | null;
  /** Server clock (ms). */
  deadline: number | null;
  /** Server clock (ms) when the buzzer unlocks after reading time. */
  buzzOpensAt: number;
  /** Visible to the presenter at all times, to everyone once resolved. */
  answer: string | null;
  hint: string | null;
  result: QuestionResult | null;
  /** Players resting on initial buzz for this question because they buzzed last question (when team has 2+ online). */
  cooldownPlayerIds: string[];
  /** Two-team consent votes to swap the current question in auto mode. */
  swapVotes: { green: boolean; orange: boolean };
  canSwap: boolean;
}

export type OnlinePhase = 'pick' | 'question' | 'over';

export interface OnlineTeamStats {
  correct: number;
  wrong: number;
}

export interface GameView {
  size: BoardSize;
  cells: HexCell[];
  phase: OnlinePhase;
  /** Team that picks the next letter. */
  turn: Team;
  /** The player of that team whose turn it is to pick (rotates fairly). */
  picker: { id: string; name: string } | null;
  question: QuestionView | null;
  round: number;
  scores: { green: number; orange: number };
  winner: Team | null;
  winningPath: string[] | null;
  roundStats: { green: OnlineTeamStats; orange: OnlineTeamStats };
}

export interface MeView {
  id: string;
  name: string;
  seat: Seat;
  isOwner: boolean;
  /** Owner in host-judging mode: sees answers and judges, does not buzz. */
  isPresenter: boolean;
}

export interface RoomView {
  code: string;
  /** null on a display screen (TV), which only watches. */
  me: MeView | null;
  players: PlayerView[];
  settings: RoomSettings;
  game: GameView | null;
  serverNow: number;
}

export const DEFAULT_TEAM_NAMES: Record<Team, string> = {
  green: 'الفريق الأخضر',
  orange: 'الفريق البرتقالي',
};

/** Room codes avoid look-alike characters (O/0, I/1). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

export function normalizeRoomCode(input: string): string {
  return String(input ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}
