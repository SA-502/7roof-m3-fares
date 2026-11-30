export const ARABIC_LETTERS = [
  'أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ',
  'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص',
  'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق',
  'ك', 'ل', 'م', 'ن', 'هـ', 'و', 'ي',
] as const;

export type Team = 'green' | 'orange';
export type CellOwner = 'neutral' | Team | 'burned';
export type GameMode = 'host';
export type BoardSize = 4 | 5 | 6;
export type GamePhase = 'TITLE' | 'PLAYING' | 'VICTORY';
export type WinReason = 'bridge' | 'points';

export type RealCategory =
  | 'general'
  | 'world'
  | 'geography'
  | 'science'
  | 'sports'
  | 'riddles'
  | 'religion'
  | 'saudi';

export type QuestionCategory = 'all' | RealCategory;

export const ALL_REAL_CATEGORIES: readonly RealCategory[] = [
  'general',
  'world',
  'geography',
  'science',
  'sports',
  'riddles',
  'religion',
  'saudi',
] as const;

/** Default category mix: balanced general, global, science, sports, riddles, history & Saudi/Gulf. */
export const DEFAULT_CATEGORIES: RealCategory[] = [...ALL_REAL_CATEGORIES];

/** Preset excluding local Saudi-specific questions for global/Arab sessions. */
export const GLOBAL_CATEGORIES: RealCategory[] = ALL_REAL_CATEGORIES.filter(
  (c) => c !== 'saudi'
);

export interface TriviaQuestion {
  id: string;
  letter: string;
  question: string;
  answer: string;
  acceptedAnswers?: string[];
  wrongChoices: [string, string, string];
  hint: string;
  category: RealCategory;
  categoryLabel: string;
  source: 'bank' | 'ai';
}

/** A bank question before it gets an id, label and source. */
export type RawQuestion = Omit<TriviaQuestion, 'id' | 'categoryLabel' | 'source'>;

export interface HexCell {
  id: string;
  row: number;
  col: number;
  letter: string;
  owner: CellOwner;
}

export interface GameConfig {
  showTitle: string;
  greenTeamName: string;
  orangeTeamName: string;
  mode: GameMode;
  boardSize: BoardSize;
  categories: RealCategory[];
  timerSeconds: number;
  timeChallenge: boolean;
}

export interface RoundScores {
  greenWins: number;
  orangeWins: number;
  roundNumber: number;
}

export interface TeamAccuracy {
  correct: number;
  wrong: number;
  timeouts: number;
}

export interface RoundAccuracyStats {
  green: TeamAccuracy;
  orange: TeamAccuracy;
}

export interface QuestionOutcomePayload {
  result: Team | 'none' | 'burned';
  attempts: Array<{ team: Team; outcome: 'correct' | 'wrong' | 'timeout' }>;
}

export interface HistorySnapshot {
  cells: HexCell[];
  currentTurn: Team;
  accuracy: RoundAccuracyStats;
}
