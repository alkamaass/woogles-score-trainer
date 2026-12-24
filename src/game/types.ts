export type Lexicon = 'NWL' | 'CSW';

export type PlacedTile = {
  row: number; // 0-based
  col: number; // 0-based
  letter: string; // uppercase A-Z, or '' for blank (but we use letter assigned)
  isBlank?: boolean;
  value: number;
};

export type BoardTile = {
  letter: string;
  value: number;
  isBlank?: boolean;
};

export type Position = {
  id: string;
  lexicon: Lexicon;
  // Existing tiles already on board (before the play). Key: "r,c"
  existing: Record<string, BoardTile>;
  // Tiles placed by the play being scored (the answer is their total score)
  placed: PlacedTile[];
  answer: number;
  // Optional metadata / breakdown
  words?: string[];
  gameId?: string;
  ply?: number;
};
