export type JudgmentType = 'PERFECT' | 'GOOD' | 'MISS';

export type ChordEventStatus = 'PENDING' | JudgmentType | 'SKIPPED';

export type GamePhase =
  | 'LOADING'
  | 'READY'
  | 'PLAYING'
  | 'PAUSED'
  | 'BUFFERING'
  | 'ENDED'
  | 'ERROR';

export interface ChordJudgmentRecord {
  eventId: string;
  chord: string;
  targetTime: number;
  status: ChordEventStatus;
  /** Signed timing error in ms (negative = early, positive = late). Null for MISS/SKIPPED/PENDING. */
  deltaMs: number | null;
  pointsAwarded: number;
  comboAfter: number;
  judgedAtTime: number | null;
}

export interface LiveJudgmentFeedback {
  id: number;
  type: JudgmentType;
  chord: string;
  deltaMs: number | null;
  combo: number;
  points: number;
  timestampMs: number;
}

export interface GameResultSummary {
  songId: string;
  score: number;
  maxCombo: number;
  totalChords: number;
  judgedChords: number;
  skippedChords: number;
  perfectCount: number;
  goodCount: number;
  missCount: number;
  /** (PERFECT + GOOD) / judgedChords * 100 */
  chordAccuracy: number;
  /** Weighted timing score: (PERFECT * 1.0 + GOOD * 0.6) / judgedChords * 100 */
  timingAccuracy: number;
  /** Mean signed timing offset in ms across hit chords (negative = early, positive = late) */
  avgSignedDeltaMs: number;
  /** Mean absolute timing error in ms across hit chords */
  avgAbsDeltaMs: number;
  rank: 'S' | 'A' | 'B' | 'C' | 'D';
  records: ChordJudgmentRecord[];
}
