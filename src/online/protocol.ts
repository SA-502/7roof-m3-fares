/**
 * Shared types for online rooms: what the server sends to each device.
 * The server is the single source of truth; every client just renders a RoomView.
 */
import type { BoardSize, HexCell, QuestionCategory, Team } from '../types/game';

/** host: the room owner is the presenter and judges answers. auto: the buzzing player types the answer and the server checks it. */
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
 * buzz: question is up, first player to press the buzzer gets it.
 * answer: the buzzing player answers (auto: picks a choice; host: says it, presenter judges).
 * steal: the other team gets one chance.
 * resolved: result is shown for a moment, then the round continues.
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
  cellId: string;
  letter: string;
  text: string;
  categoryLabel: string;
  stage: QuestionStage;
  /** Auto mode: answers typed so far that were wrong, shown to everyone. */
  wrongGuesses: WrongGuess[];
  answeringTeam: Team | null;
  /** Set in the answer stage; null in steal (any player of the stealing team may answer). */
  answeringPlayerId: string | null;
  answeringName: string | null;
  /** Server clock (ms). */
  deadline: number | null;
  /** Server clock (ms) when the buzzer unlocks (reading time before it). */
  buzzOpensAt: number;
  /** Visible to the presenter at all times, to everyone once resolved. */
  answer: string | null;
  hint: string | null;
  result: QuestionResult | null;
  /** The one player per team who may buzz on this question (rotates every question). */
  faceoff: { green: { id: string; name: string } | null; orange: { id: string; name: string } | null };
}

export type GamePhase = 'pick' | 'question' | 'over';

export interface GameView {
  size: BoardSize;
  cells: HexCell[];
  phase: GamePhase;
  /** Team that picks the next letter. */
  turn: Team;
  /** The player of that team whose turn it is to pick (rotates so nobody picks twice in a row). */
  picker: { id: string; name: string } | null;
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
