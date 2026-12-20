import type {
  ChordJudgmentRecord,
  GameResultSummary,
  JudgmentType,
  LiveJudgmentFeedback,
} from '@/types/game';
import type { Song } from '@/types/song';
import {
  COMBO_BONUS_GOOD,
  COMBO_BONUS_PERFECT,
  COMBO_CAP_FOR_BONUS,
  GOOD_WINDOW_MS,
  GOOD_WINDOW_SEC,
  PERFECT_WINDOW_MS,
  SCORE_GOOD,
  SCORE_PERFECT,
} from './constants';
import { isExactPitchClassMatch, parseChordSymbol, type ParsedChord } from '@/lib/music/chords';

interface InternalEventEntry {
  record: ChordJudgmentRecord;
  parsed: ParsedChord | null;
}

export interface EngineSnapshot {
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  goodCount: number;
  missCount: number;
  judgedCount: number;
  totalChords: number;
  chordAccuracy: number;
}

export class JudgmentEngine {
  private readonly songId: string;
  private readonly entries: InternalEventEntry[];
  private activeNotes = new Set<number>();
  private freshAttackEventIds = new Set<string>();
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private feedbackCounter = 0;

  constructor(song: Song) {
    this.songId = song.id;
    const sorted = [...song.chords].sort((a, b) => a.time - b.time);
    this.entries = sorted.map((ev) => ({
      record: {
        eventId: ev.id,
        chord: ev.chord,
        targetTime: ev.time,
        status: 'PENDING',
        deltaMs: null,
        pointsAwarded: 0,
        comboAfter: 0,
        judgedAtTime: null,
      },
      parsed: parseChordSymbol(ev.chord),
    }));
  }

  public reset(): void {
    this.activeNotes.clear();
    this.freshAttackEventIds.clear();
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.feedbackCounter = 0;
    for (const entry of this.entries) {
      entry.record.status = 'PENDING';
      entry.record.deltaMs = null;
      entry.record.pointsAwarded = 0;
      entry.record.comboAfter = 0;
      entry.record.judgedAtTime = null;
    }
  }

  public handleNoteOn(note: number, effectiveTime: number): LiveJudgmentFeedback | null {
    this.activeNotes.add(note);
    const target = this.findActiveCandidate(effectiveTime);
    if (!target) return null;

    this.freshAttackEventIds.add(target.record.eventId);
    return this.tryEvaluateCandidate(target, effectiveTime);
  }

  public handleNoteOff(note: number, effectiveTime: number): LiveJudgmentFeedback | null {
    this.activeNotes.delete(note);
    const target = this.findActiveCandidate(effectiveTime);
    if (!target) return null;

    // Allow recovery if the player released an accidentally brushed extra key inside the window,
    // while strictly preventing hold-camping by requiring a fresh Note On for this target.
    if (!this.freshAttackEventIds.has(target.record.eventId)) {
      return null;
    }
    return this.tryEvaluateCandidate(target, effectiveTime);
  }

  public clearActiveNotes(): void {
    this.activeNotes.clear();
  }

  public tick(effectiveTime: number): LiveJudgmentFeedback[] {
    const misses: LiveJudgmentFeedback[] = [];

    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (entry.record.status !== 'PENDING') continue;

      if (effectiveTime > entry.record.targetTime + GOOD_WINDOW_SEC) {
        entry.record.status = 'MISS';
        entry.record.deltaMs = null;
        entry.record.pointsAwarded = 0;
        entry.record.judgedAtTime = effectiveTime;
        this.combo = 0;
        entry.record.comboAfter = 0;
        this.freshAttackEventIds.delete(entry.record.eventId);

        misses.push({
          id: ++this.feedbackCounter,
          type: 'MISS',
          chord: entry.record.chord,
          deltaMs: null,
          combo: 0,
          points: 0,
          timestampMs: effectiveTime * 1000,
        });
      } else {
        // Entries are sorted ascending by targetTime, so we can break early
        break;
      }
    }

    return misses;
  }

  /**
   * Keeps timeline deterministic across arbitrary forward or backward seeks.
   */
  public handleSeek(newEffectiveTime: number): void {
    this.freshAttackEventIds.clear();

    for (const entry of this.entries) {
      if (entry.record.targetTime < newEffectiveTime - GOOD_WINDOW_SEC) {
        if (entry.record.status === 'PENDING') {
          entry.record.status = 'SKIPPED';
          entry.record.deltaMs = null;
          entry.record.pointsAwarded = 0;
          entry.record.judgedAtTime = null;
        }
      } else {
        // Re-open future or currently-active events if the user sought backward
        entry.record.status = 'PENDING';
        entry.record.deltaMs = null;
        entry.record.pointsAwarded = 0;
        entry.record.comboAfter = 0;
        entry.record.judgedAtTime = null;
      }
    }

    this.recomputeStats();
  }

  public getRecords(): readonly ChordJudgmentRecord[] {
    return this.entries.map((e) => e.record);
  }

  public getRecordById(eventId: string): ChordJudgmentRecord | undefined {
    return this.entries.find((e) => e.record.eventId === eventId)?.record;
  }

  /** Returns the earliest PENDING chord (for next-chord guide highlights on the piano HUD) */
  public getNextPendingChord(): { eventId: string; chord: string; targetTime: number; parsed: ParsedChord | null } | null {
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (entry.record.status === 'PENDING') {
        return {
          eventId: entry.record.eventId,
          chord: entry.record.chord,
          targetTime: entry.record.targetTime,
          parsed: entry.parsed,
        };
      }
    }
    return null;
  }

  public getSnapshot(): EngineSnapshot {
    let perfectCount = 0;
    let goodCount = 0;
    let missCount = 0;

    for (const entry of this.entries) {
      if (entry.record.status === 'PERFECT') perfectCount++;
      else if (entry.record.status === 'GOOD') goodCount++;
      else if (entry.record.status === 'MISS') missCount++;
    }

    const judgedCount = perfectCount + goodCount + missCount;
    const chordAccuracy =
      judgedCount > 0 ? ((perfectCount + goodCount) / judgedCount) * 100 : 100;

    return {
      score: this.score,
      combo: this.combo,
      maxCombo: this.maxCombo,
      perfectCount,
      goodCount,
      missCount,
      judgedCount,
      totalChords: this.entries.length,
      chordAccuracy,
    };
  }

  public getSummary(): GameResultSummary {
    let perfectCount = 0;
    let goodCount = 0;
    let missCount = 0;
    let skippedChords = 0;
    let signedSum = 0;
    let absSum = 0;
    let hitCount = 0;

    for (const entry of this.entries) {
      const st = entry.record.status;
      if (st === 'PERFECT') {
        perfectCount++;
      } else if (st === 'GOOD') {
        goodCount++;
      } else if (st === 'MISS') {
        missCount++;
      } else if (st === 'SKIPPED') {
        skippedChords++;
      }

      if ((st === 'PERFECT' || st === 'GOOD') && entry.record.deltaMs !== null) {
        signedSum += entry.record.deltaMs;
        absSum += Math.abs(entry.record.deltaMs);
        hitCount++;
      }
    }

    const judgedChords = perfectCount + goodCount + missCount;
    const chordAccuracy =
      judgedChords > 0 ? ((perfectCount + goodCount) / judgedChords) * 100 : 0;
    const timingAccuracy =
      judgedChords > 0 ? ((perfectCount + goodCount * 0.6) / judgedChords) * 100 : 0;
    const avgSignedDeltaMs = hitCount > 0 ? signedSum / hitCount : 0;
    const avgAbsDeltaMs = hitCount > 0 ? absSum / hitCount : 0;

    const rank = computeRank(chordAccuracy, timingAccuracy, missCount, judgedChords);

    return {
      songId: this.songId,
      score: this.score,
      maxCombo: this.maxCombo,
      totalChords: this.entries.length,
      judgedChords,
      skippedChords,
      perfectCount,
      goodCount,
      missCount,
      chordAccuracy,
      timingAccuracy,
      avgSignedDeltaMs,
      avgAbsDeltaMs,
      rank,
      records: this.entries.map((e) => ({ ...e.record })),
    };
  }

  private findActiveCandidate(effectiveTime: number): InternalEventEntry | null {
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (entry.record.status !== 'PENDING') continue;

      const deltaSec = effectiveTime - entry.record.targetTime;
      if (deltaSec < -GOOD_WINDOW_SEC) {
        // Earliest pending event is still too early; later ones are even further away
        return null;
      }
      if (deltaSec <= GOOD_WINDOW_SEC) {
        return entry;
      }
    }
    return null;
  }

  private tryEvaluateCandidate(
    entry: InternalEventEntry,
    effectiveTime: number,
  ): LiveJudgmentFeedback | null {
    if (!entry.parsed) return null;
    if (!isExactPitchClassMatch(this.activeNotes, entry.parsed.pitchClasses)) {
      return null;
    }

    const deltaMs = (effectiveTime - entry.record.targetTime) * 1000;
    const absDelta = Math.abs(deltaMs);
    if (absDelta > GOOD_WINDOW_MS) return null;

    const type: JudgmentType = absDelta <= PERFECT_WINDOW_MS ? 'PERFECT' : 'GOOD';
    this.combo += 1;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }

    const cappedCombo = Math.min(this.combo, COMBO_CAP_FOR_BONUS);
    const points =
      type === 'PERFECT'
        ? SCORE_PERFECT + cappedCombo * COMBO_BONUS_PERFECT
        : SCORE_GOOD + cappedCombo * COMBO_BONUS_GOOD;

    this.score += points;
    entry.record.status = type;
    entry.record.deltaMs = Math.round(deltaMs);
    entry.record.pointsAwarded = points;
    entry.record.comboAfter = this.combo;
    entry.record.judgedAtTime = effectiveTime;
    this.freshAttackEventIds.delete(entry.record.eventId);

    return {
      id: ++this.feedbackCounter,
      type,
      chord: entry.record.chord,
      deltaMs: Math.round(deltaMs),
      combo: this.combo,
      points,
      timestampMs: effectiveTime * 1000,
    };
  }

  private recomputeStats(): void {
    let score = 0;
    let combo = 0;
    let maxCombo = 0;

    for (const entry of this.entries) {
      const st = entry.record.status;
      if (st === 'PERFECT' || st === 'GOOD') {
        combo += 1;
        if (combo > maxCombo) maxCombo = combo;
        const capped = Math.min(combo, COMBO_CAP_FOR_BONUS);
        const pts =
          st === 'PERFECT'
            ? SCORE_PERFECT + capped * COMBO_BONUS_PERFECT
            : SCORE_GOOD + capped * COMBO_BONUS_GOOD;
        score += pts;
        entry.record.pointsAwarded = pts;
        entry.record.comboAfter = combo;
      } else if (st === 'MISS') {
        combo = 0;
        entry.record.comboAfter = 0;
      }
    }

    this.score = score;
    this.combo = combo;
    this.maxCombo = maxCombo;
  }
}

function computeRank(
  chordAccuracy: number,
  timingAccuracy: number,
  missCount: number,
  judgedChords: number,
): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (judgedChords === 0) return 'D';
  if (timingAccuracy >= 92 && missCount === 0) return 'S';
  if (chordAccuracy >= 85 && timingAccuracy >= 78) return 'A';
  if (chordAccuracy >= 70) return 'B';
  if (chordAccuracy >= 55) return 'C';
  return 'D';
}
