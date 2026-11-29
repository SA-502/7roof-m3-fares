export type Team = 'green' | 'orange';
export type CellOwner = 'neutral' | Team | 'burned';
export type GameMode = 'host' | 'versus' | 'solo';
export type BoardSize = 4 | 5 | 6;
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type GamePhase = 'TITLE' | 'PLAYING' | 'VICTORY';
export type WinReason = 'bridge' | 'points';

export type QuestionCategory =
  | 'all'
  | 'saudi'
  | 'general'
  | 'geography'
  | 'religion'
  | 'sports'
  | 'science'
  | 'riddles';

export interface TriviaQuestion {
  id: string;
  letter: string;
  question: string;
  answer: string;
  wrongChoices: [string, string, string];
  hint: string;
  category: Exclude<QuestionCategory, 'all'>;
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
  category: QuestionCategory;
  timerSeconds: number;
  timeChallenge: boolean;
  botDifficulty: BotDifficulty;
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
