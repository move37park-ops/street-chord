import { describe, expect, it } from 'vitest';
import { JudgmentEngine } from '../judgmentEngine';
import type { Song } from '@/types/song';

const TEST_SONG: Song = {
  id: 'test-song',
  title: 'Test Progression',
  artist: 'StreetChord',
  genre: 'Pop',
  youtubeVideoId: 'dQw4w9WgXcQ',
  durationSec: 60,
  bpm: 120,
  musicalKey: 'C Major',
  difficulty: 'EASY',
  playable: true,
  offsetMs: 0,
  chords: [
    { id: 'c1', time: 10.0, chord: 'C' },
    { id: 'c2', time: 14.0, chord: 'C' }, // consecutive identical chord
    { id: 'c3', time: 18.0, chord: 'G' },
    { id: 'c4', time: 22.0, chord: 'Am' },
  ],
};

describe('JudgmentEngine', () => {
  it('awards PERFECT within +-120ms and GOOD within +-260ms', () => {
    const engine = new JudgmentEngine(TEST_SONG);

    // Hit c1 (C) at 9.92s (-80ms -> PERFECT) with natural human arpeggio spread
    expect(engine.handleNoteOn(60, 9.89)).toBeNull();
    expect(engine.handleNoteOn(64, 9.905)).toBeNull();
    const res1 = engine.handleNoteOn(67, 9.92);

    expect(res1).not.toBeNull();
    expect(res1!.type).toBe('PERFECT');
    expect(res1!.deltaMs).toBe(-80);
    expect(res1!.combo).toBe(1);

    // Release and re-press for c2 at 14.20s (+200ms -> GOOD)
    engine.handleNoteOff(60, 11.0);
    engine.handleNoteOff(64, 11.0);
    engine.handleNoteOff(67, 11.0);

    engine.handleNoteOn(64, 14.18); // 1st inversion E4-G4-C5
    engine.handleNoteOn(67, 14.19);
    const res2 = engine.handleNoteOn(72, 14.2);

    expect(res2).not.toBeNull();
    expect(res2!.type).toBe('GOOD');
    expect(res2!.deltaMs).toBe(200);
    expect(res2!.combo).toBe(2);
  });

  it('prevents hold-camping on consecutive identical chords without a fresh Note On', () => {
    const engine = new JudgmentEngine(TEST_SONG);

    // Hit c1 cleanly and keep holding C-E-G
    engine.handleNoteOn(60, 9.98);
    engine.handleNoteOn(64, 9.99);
    const hit1 = engine.handleNoteOn(67, 10.0);
    expect(hit1?.type).toBe('PERFECT');

    // Time passes through c2 (14.0) while player is still holding keys without re-striking
    const misses = engine.tick(14.3);
    expect(misses).toHaveLength(1);
    expect(misses[0].type).toBe('MISS');
    expect(misses[0].chord).toBe('C');
  });

  it('rejects extra wrong notes but allows recovery if released inside the timing window', () => {
    const engine = new JudgmentEngine(TEST_SONG);

    // Press C + E + G + accidental F# at 9.95s -> should NOT match
    engine.handleNoteOn(60, 9.93);
    engine.handleNoteOn(64, 9.94);
    engine.handleNoteOn(67, 9.95);
    expect(engine.handleNoteOn(66, 9.95)).toBeNull();

    // Actually, because 67 completed C at 9.95 BEFORE 66 arrived, let's test pressing wrong key first!
    const engine2 = new JudgmentEngine(TEST_SONG);
    engine2.handleNoteOn(66, 9.92); // accidental F#
    engine2.handleNoteOn(60, 9.93);
    engine2.handleNoteOn(64, 9.94);
    expect(engine2.handleNoteOn(67, 9.95)).toBeNull(); // still has extra F#

    // Lift accidental F# at 10.04s (+40ms) -> recovers cleanly as PERFECT!
    const recovered = engine2.handleNoteOff(66, 10.04);
    expect(recovered).not.toBeNull();
    expect(recovered!.type).toBe('PERFECT');
    expect(recovered!.deltaMs).toBe(40);
  });

  it('marks missed chords on tick and handles forward/backward seeks cleanly', () => {
    const engine = new JudgmentEngine(TEST_SONG);

    // Seek directly past c1 and c2 to 16.0s -> c1 and c2 become SKIPPED (not MISS)
    engine.handleSeek(16.0);
    const recordsAfterForward = engine.getRecords();
    expect(recordsAfterForward[0].status).toBe('SKIPPED');
    expect(recordsAfterForward[1].status).toBe('SKIPPED');
    expect(recordsAfterForward[2].status).toBe('PENDING');

    // Let c3 (G at 18.0) expire without playing -> MISS
    const misses = engine.tick(18.3);
    expect(misses).toHaveLength(1);
    expect(misses[0].type).toBe('MISS');

    // Hit c4 (Am at 22.0) accurately -> PERFECT
    engine.handleNoteOn(57, 21.99);
    engine.handleNoteOn(60, 22.0);
    const hit4 = engine.handleNoteOn(64, 22.02);
    expect(hit4?.type).toBe('PERFECT');

    const summary = engine.getSummary();
    expect(summary.skippedChords).toBe(2);
    expect(summary.judgedChords).toBe(2);
    expect(summary.perfectCount).toBe(1);
    expect(summary.missCount).toBe(1);
    expect(summary.chordAccuracy).toBeCloseTo(50, 1);
    expect(summary.timingAccuracy).toBeCloseTo(50, 1);

    // Seek backward to 17.0s -> c3 and c4 reopen as PENDING
    engine.handleSeek(17.0);
    expect(engine.getRecords()[2].status).toBe('PENDING');
    expect(engine.getRecords()[3].status).toBe('PENDING');
  });
});
