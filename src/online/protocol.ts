/**
 * Shared types for online rooms: what the server sends to each device.
 * The server is the single source of truth; every client renders a RoomView.
 */
import type { BoardSize, HexCell, RealCategory, Team } from '../types/game';

/** host: the room owner is the presenter and judges answers. auto: buzzing player types the answer and the server checks it. */
export type Judging = 'host' | 'auto';
export type Seat = Team | 'spectator';

export const ANSWER_SECONDS = [10, 15, 20, 30] as const;
/** 0 = no timer at all (presenter mode only): the presenter controls every step. */
export type AnswerSeconds = (typeof ANSWER_SECONDS)[number] | 0;

/**
 * When the buzzer unlocks (presenter mode; auto mode always uses `reading`).
 * reading: after a short on-screen reading time.
 * instant: right away, so whoever knows buzzes while the presenter is still reading (presenter stops).
 * presenter: the presenter opens it by hand after finishing the question.
 */
export type BuzzOpen = 'reading' | 'instant' | 'presenter';

export interface RoomSettings {
  judging: Judging;
  boardSize: BoardSize;
  answerSeconds: AnswerSeconds;
  categories: RealCategory[];
  greenName: string;
  orangeName: string;
  /** Presenter mode: the presenter reads the question aloud; it is hidden on players' phones and the TV. */
  spokenQuestion: boolean;
  buzzOpen: BuzzOpen;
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
 * buzz: question is up; after reading time, any active player not on 1-question cooldown may buzz.
 * answer: the buzzing player answers (auto: types answer; host: says it out loud, presenter judges).
 * steal: the other team gets one shorter chance to steal the cell.
 * resolved: result & wrong guesses are revealed briefly, then the round continues.
 */
export type QuestionStage = 'buzz' | 'answer' | 'steal' | 'resolved';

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
  id: string;
  cellId: string;
  letter: string;
  /** null while the presenter reads it aloud (spoken mode) and has not revealed it. */
  text: string | null;
  /** The question is being read aloud by the presenter (players don't see the text). */
  spoken: boolean;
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
  /** Server clock (ms) when the buzzer unlocks; null while waiting for the presenter to open it. */
  buzzOpensAt: number | null;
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
