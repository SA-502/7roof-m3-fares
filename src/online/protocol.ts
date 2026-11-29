/**
 * Shared types for online rooms: what the server sends to each device.
 * The server is the single source of truth; every client just renders a RoomView.
 */
import type { BoardSize, HexCell, QuestionCategory, Team } from '../types/game';

/** host: the room owner is the presenter and judges answers. auto: duelists type their answers and the server checks them. */
export type Judging = 'host' | 'auto';
export type Seat = Team | 'spectator';

export const ANSWER_SECONDS = [10, 15, 20, 30] as const;
export type AnswerSeconds = (typeof ANSWER_SECONDS)[number];

export interface RoomSettings {
  judging: Judging;
  boardSize: BoardSize;
  answerSeconds: AnswerSeconds;
  category: QuestionCategory;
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
 * duel: the two duelists take turns answering questions of the picked letter.
 * resolved: someone missed (or the owner skipped); the result shows for a moment.
 */
export type QuestionStage = 'duel' | 'resolved';

export interface QuestionResult {
  /** Team whose duelist outlasted the other and won the letter. */
  winner: Team | null;
  /** Name of the winning duelist. */
  byName: string | null;
  /** Why the duel ended: the loser answered wrong / ran out of time, it was skipped, or hit the question cap. */
  reason: 'wrong' | 'timeout' | 'skipped' | 'tie';
}

export interface DuelPlayer {
  id: string;
  name: string;
}

/** One answered question in a duel, shown to everyone. */
export interface DuelTurn {
  team: Team;
  name: string | null;
  correct: boolean;
  /** What they typed (auto mode); null when judged by the presenter or timed out. */
  text: string | null;
  timeout: boolean;
  question: string;
  answer: string;
}

export interface QuestionView {
  cellId: string;
  letter: string;
  /** The current question. */
  text: string;
  categoryLabel: string;
  stage: QuestionStage;
  /** The two players facing off on this letter, one per team. */
  duelists: { green: DuelPlayer | null; orange: DuelPlayer | null };
  /** Team whose duelist is answering now. */
  turn: Team;
  /** Question number within this duel (1, 2, 3…). */
  number: number;
  /** Server clock (ms). */
  deadline: number | null;
  /** Current answer: the presenter always sees it, everyone once resolved. */
  answer: string | null;
  hint: string | null;
  history: DuelTurn[];
  result: QuestionResult | null;
}

export type GamePhase = 'pick' | 'question' | 'over';

export interface GameView {
  size: BoardSize;
  cells: HexCell[];
  phase: GamePhase;
  /** Team that picks the next letter. */
  turn: Team;
  /** The player of that team who picks the letter and then plays the duel (rotates). */
  picker: DuelPlayer | null;
  /** Who that player will face from the other team. */
  opponent: DuelPlayer | null;
  question: QuestionView | null;
  round: number;
  scores: { green: number; orange: number };
  winner: Team | null;
  winningPath: string[] | null;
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

export const TEAM_LABEL: Record<Team, string> = {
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
