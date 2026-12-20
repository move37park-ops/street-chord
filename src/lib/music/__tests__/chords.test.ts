import { describe, expect, it } from 'vitest';
import { BUILTIN_SONGS } from '@/data/songs';
import {
  detectChordFromNotes,
  isExactPitchClassMatch,
  parseChordSymbol,
} from '../chords';

describe('parseChordSymbol', () => {
  it('parses major, minor, seventh, suspended, and slash chords accurately', () => {
    expect(parseChordSymbol('C')?.pitchClasses).toEqual([0, 4, 7]);
    expect(parseChordSymbol('Am')?.pitchClasses).toEqual([9, 0, 4]);
    expect(parseChordSymbol('G7')?.pitchClasses).toEqual([7, 11, 2, 5]);
    expect(parseChordSymbol('Cmaj7')?.pitchClasses).toEqual([0, 4, 7, 11]);
    expect(parseChordSymbol('Dm7')?.pitchClasses).toEqual([2, 5, 9, 0]);
    expect(parseChordSymbol('Csus4')?.pitchClasses).toEqual([0, 5, 7]);
    expect(parseChordSymbol('F#m7')?.pitchClasses).toEqual([6, 9, 1, 4]);
    expect(parseChordSymbol('Bb')?.noteNames).toEqual(['Bb', 'D', 'F']);
    expect(parseChordSymbol('C/E')?.pitchClasses).toEqual([0, 4, 7]);
    expect(parseChordSymbol('F/G')?.pitchClasses).toEqual([5, 9, 0, 7]);
  });

  it('returns null for invalid chord strings', () => {
    expect(parseChordSymbol('')).toBeNull();
    expect(parseChordSymbol('Hmaj7')).toBeNull();
    expect(parseChordSymbol('Cxyz')).toBeNull();
    expect(parseChordSymbol('C/E/G')).toBeNull();
  });
});

describe('isExactPitchClassMatch', () => {
  it('accepts root position, inversions, and wide multi-octave voicings', () => {
    const cMajor = parseChordSymbol('C')!.pitchClasses;
    expect(isExactPitchClassMatch([60, 64, 67], cMajor)).toBe(true); // C4 E4 G4
    expect(isExactPitchClassMatch([64, 67, 72], cMajor)).toBe(true); // 1st inversion
    expect(isExactPitchClassMatch([43, 60, 64, 79], cMajor)).toBe(true); // doubled notes across octaves
  });

  it('rejects incomplete chords and chords containing extra wrong notes', () => {
    const cMajor = parseChordSymbol('C')!.pitchClasses;
    expect(isExactPitchClassMatch([60, 64], cMajor)).toBe(false); // missing G
    expect(isExactPitchClassMatch([60, 64, 67, 66], cMajor)).toBe(false); // extra F#
    expect(isExactPitchClassMatch([60, 63, 67], cMajor)).toBe(false); // C minor instead of C major
  });
});

describe('detectChordFromNotes', () => {
  it('identifies triads, seventh chords, and inversions from MIDI notes', () => {
    expect(detectChordFromNotes([60, 64, 67])?.symbol).toBe('C');
    expect(detectChordFromNotes([64, 67, 72])?.symbol).toBe('C');
    expect(detectChordFromNotes([64, 67, 72])?.isInversion).toBe(true);
    expect(detectChordFromNotes([57, 60, 64])?.symbol).toBe('Am');
    expect(detectChordFromNotes([55, 59, 62, 65])?.symbol).toBe('G7');
    expect(detectChordFromNotes([60, 64, 67, 71])?.symbol).toBe('Cmaj7');
  });

  it('prefers root-position interpretation on ambiguous sets like Am7 vs C6', () => {
    expect(detectChordFromNotes([57, 60, 64, 67])?.symbol).toBe('Am7'); // A in bass
    expect(detectChordFromNotes([48, 52, 55, 57])?.symbol).toBe('C6'); // C in bass
  });

  it('returns null for fewer than 3 distinct pitch classes', () => {
    expect(detectChordFromNotes([60, 72])).toBeNull();
    expect(detectChordFromNotes([60, 64])).toBeNull();
  });
});

describe('BUILTIN_SONGS catalog integrity', () => {
  it('validates unique IDs, YouTube video IDs, ascending timestamps, and parseable chords across all built-in songs', () => {
    expect(BUILTIN_SONGS.length).toBeGreaterThanOrEqual(16);
    const seenIds = new Set<string>();
    for (const song of BUILTIN_SONGS) {
      expect(seenIds.has(song.id)).toBe(false);
      seenIds.add(song.id);
      expect(song.youtubeVideoId).toMatch(/^[a-zA-Z0-9_-]{11}$/);
      expect(song.chords.length).toBeGreaterThanOrEqual(16);

      let prevTime = -1;
      for (const ev of song.chords) {
        expect(ev.time).toBeGreaterThan(prevTime);
        prevTime = ev.time;
        expect(parseChordSymbol(ev.chord), `${song.id}: ${ev.chord}`).not.toBeNull();
      }
    }
  });
});
