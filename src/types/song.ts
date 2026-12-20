export type DifficultyLevel = 'EASY' | 'NORMAL' | 'HARD';

export interface ChordEvent {
  id: string;
  /** Target playback timestamp in seconds from the start of the YouTube MV */
  time: number;
  /** Canonical chord symbol, e.g. "C", "G", "Am", "F", "Dm7", "G7", "Csus4" */
  chord: string;
  /** Optional structural section label, e.g. "Intro", "Verse", "Chorus" */
  section?: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  genre: string;
  youtubeVideoId: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  difficulty: DifficultyLevel;
  playable: boolean;
  /** Song-specific sync calibration offset in milliseconds */
  offsetMs: number;
  description?: string;
  chords: ChordEvent[];
  /** True when created or edited locally via /editor */
  isLocalCustom?: boolean;
}

export interface SongBestRecord {
  songId: string;
  bestScore: number;
  bestChordAccuracy: number;
  bestTimingAccuracy: number;
  maxCombo: number;
  rank: 'S' | 'A' | 'B' | 'C' | 'D';
  playedAt: string;
}
