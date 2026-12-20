export type ChordCategory = 'major' | 'minor' | 'seventh' | 'suspended' | 'other';

export interface ParsedChord {
  symbol: string;
  rootName: string;
  rootPc: number;
  quality: string;
  category: ChordCategory;
  pitchClasses: number[];
  noteNames: string[];
  bassPc?: number;
}

export interface DetectedChord {
  symbol: string;
  rootPc: number;
  quality: string;
  pitchClasses: number[];
  noteNames: string[];
  isInversion: boolean;
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

const NOTE_TO_PC: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

interface QualitySpec {
  canonical: string;
  intervals: readonly number[];
  category: ChordCategory;
  /** Lower priority number wins when reverse-detecting ambiguous note sets */
  detectPriority: number;
}

const QUALITY_SPECS: Record<string, QualitySpec> = {
  '': { canonical: '', intervals: [0, 4, 7], category: 'major', detectPriority: 1 },
  maj: { canonical: '', intervals: [0, 4, 7], category: 'major', detectPriority: 1 },
  M: { canonical: '', intervals: [0, 4, 7], category: 'major', detectPriority: 1 },
  m: { canonical: 'm', intervals: [0, 3, 7], category: 'minor', detectPriority: 2 },
  min: { canonical: 'm', intervals: [0, 3, 7], category: 'minor', detectPriority: 2 },
  '-': { canonical: 'm', intervals: [0, 3, 7], category: 'minor', detectPriority: 2 },
  '7': { canonical: '7', intervals: [0, 4, 7, 10], category: 'seventh', detectPriority: 3 },
  maj7: { canonical: 'maj7', intervals: [0, 4, 7, 11], category: 'seventh', detectPriority: 4 },
  M7: { canonical: 'maj7', intervals: [0, 4, 7, 11], category: 'seventh', detectPriority: 4 },
  m7: { canonical: 'm7', intervals: [0, 3, 7, 10], category: 'seventh', detectPriority: 5 },
  min7: { canonical: 'm7', intervals: [0, 3, 7, 10], category: 'seventh', detectPriority: 5 },
  '-7': { canonical: 'm7', intervals: [0, 3, 7, 10], category: 'seventh', detectPriority: 5 },
  sus4: { canonical: 'sus4', intervals: [0, 5, 7], category: 'suspended', detectPriority: 6 },
  sus: { canonical: 'sus4', intervals: [0, 5, 7], category: 'suspended', detectPriority: 6 },
  sus2: { canonical: 'sus2', intervals: [0, 2, 7], category: 'suspended', detectPriority: 7 },
  dim: { canonical: 'dim', intervals: [0, 3, 6], category: 'other', detectPriority: 8 },
  '°': { canonical: 'dim', intervals: [0, 3, 6], category: 'other', detectPriority: 8 },
  aug: { canonical: 'aug', intervals: [0, 4, 8], category: 'other', detectPriority: 9 },
  '+': { canonical: 'aug', intervals: [0, 4, 8], category: 'other', detectPriority: 9 },
  add9: { canonical: 'add9', intervals: [0, 4, 7, 2], category: 'major', detectPriority: 10 },
  madd9: { canonical: 'madd9', intervals: [0, 3, 7, 2], category: 'minor', detectPriority: 11 },
  '7sus4': { canonical: '7sus4', intervals: [0, 5, 7, 10], category: 'suspended', detectPriority: 12 },
  '6': { canonical: '6', intervals: [0, 4, 7, 9], category: 'major', detectPriority: 13 },
  m6: { canonical: 'm6', intervals: [0, 3, 7, 9], category: 'minor', detectPriority: 14 },
  min6: { canonical: 'm6', intervals: [0, 3, 7, 9], category: 'minor', detectPriority: 14 },
  m7b5: { canonical: 'm7b5', intervals: [0, 3, 6, 10], category: 'other', detectPriority: 15 },
  'ø7': { canonical: 'm7b5', intervals: [0, 3, 6, 10], category: 'other', detectPriority: 15 },
  'ø': { canonical: 'm7b5', intervals: [0, 3, 6, 10], category: 'other', detectPriority: 15 },
  dim7: { canonical: 'dim7', intervals: [0, 3, 6, 9], category: 'other', detectPriority: 16 },
  '°7': { canonical: 'dim7', intervals: [0, 3, 6, 9], category: 'other', detectPriority: 16 },
  mMaj7: { canonical: 'mMaj7', intervals: [0, 3, 7, 11], category: 'seventh', detectPriority: 17 },
  '9': { canonical: '9', intervals: [0, 4, 7, 10, 2], category: 'seventh', detectPriority: 18 },
  maj9: { canonical: 'maj9', intervals: [0, 4, 7, 11, 2], category: 'seventh', detectPriority: 19 },
  m9: { canonical: 'm9', intervals: [0, 3, 7, 10, 2], category: 'seventh', detectPriority: 20 },
  '5': { canonical: '5', intervals: [0, 7], category: 'other', detectPriority: 25 },
};

const DETECT_TEMPLATES: readonly QualitySpec[] = [
  QUALITY_SPECS[''],
  QUALITY_SPECS['m'],
  QUALITY_SPECS['7'],
  QUALITY_SPECS['maj7'],
  QUALITY_SPECS['m7'],
  QUALITY_SPECS['sus4'],
  QUALITY_SPECS['sus2'],
  QUALITY_SPECS['dim'],
  QUALITY_SPECS['aug'],
  QUALITY_SPECS['add9'],
  QUALITY_SPECS['madd9'],
  QUALITY_SPECS['7sus4'],
  QUALITY_SPECS['6'],
  QUALITY_SPECS['m6'],
  QUALITY_SPECS['m7b5'],
  QUALITY_SPECS['dim7'],
  QUALITY_SPECS['mMaj7'],
  QUALITY_SPECS['9'],
  QUALITY_SPECS['maj9'],
  QUALITY_SPECS['m9'],
];

const FLAT_PREFERRED_ROOTS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb']);
const FLAT_PREFERRED_MINOR_ROOTS = new Set(['D', 'G', 'C', 'F', 'Bb', 'Eb', 'Ab']);

const CHORD_PARSE_CACHE = new Map<string, ParsedChord | null>();

export function normalizePitchClass(midiNote: number): number {
  return ((Math.round(midiNote) % 12) + 12) % 12;
}

export function midiNoteToName(midiNote: number, preferFlat = false): string {
  const pc = normalizePitchClass(midiNote);
  const octave = Math.floor(midiNote / 12) - 1;
  const name = preferFlat ? FLAT_NAMES[pc] : SHARP_NAMES[pc];
  return `${name}${octave}`;
}

export function pitchClassToName(pc: number, preferFlat = false): string {
  const normalized = normalizePitchClass(pc);
  return preferFlat ? FLAT_NAMES[normalized] : SHARP_NAMES[normalized];
}

function shouldPreferFlatSpelling(rootName: string, quality: string): boolean {
  if (rootName.includes('b')) return true;
  if (rootName.includes('#')) return false;
  if (quality.startsWith('m') && !quality.startsWith('maj')) {
    return FLAT_PREFERRED_MINOR_ROOTS.has(rootName);
  }
  return FLAT_PREFERRED_ROOTS.has(rootName);
}

export function parseChordSymbol(rawSymbol: string): ParsedChord | null {
  const normalized = rawSymbol
    .trim()
    .replaceAll('♯', '#')
    .replaceAll('♭', 'b')
    .replace(/\s+/g, '');

  if (!normalized) return null;

  const cached = CHORD_PARSE_CACHE.get(normalized);
  if (cached !== undefined) return cached;

  const slashParts = normalized.split('/');
  if (slashParts.length > 2) {
    CHORD_PARSE_CACHE.set(normalized, null);
    return null;
  }

  const mainPart = slashParts[0];
  const bassPart = slashParts[1];

  const match = /^([A-G])([#b]?)(.*)$/.exec(mainPart);
  if (!match) {
    CHORD_PARSE_CACHE.set(normalized, null);
    return null;
  }

  const rootName = `${match[1]}${match[2]}`;
  const rootPc = NOTE_TO_PC[rootName];
  if (rootPc === undefined) {
    CHORD_PARSE_CACHE.set(normalized, null);
    return null;
  }

  const qualityRaw = match[3];
  const spec = QUALITY_SPECS[qualityRaw];
  if (!spec) {
    CHORD_PARSE_CACHE.set(normalized, null);
    return null;
  }

  let bassPc: number | undefined;
  if (bassPart !== undefined) {
    const bassMatch = /^([A-G])([#b]?)$/.exec(bassPart);
    if (!bassMatch) {
      CHORD_PARSE_CACHE.set(normalized, null);
      return null;
    }
    const bassKey = `${bassMatch[1]}${bassMatch[2]}`;
    bassPc = NOTE_TO_PC[bassKey];
    if (bassPc === undefined) {
      CHORD_PARSE_CACHE.set(normalized, null);
      return null;
    }
  }

  const pcSet = new Set<number>();
  const pitchClasses: number[] = [];
  for (const interval of spec.intervals) {
    const pc = (rootPc + interval) % 12;
    if (!pcSet.has(pc)) {
      pcSet.add(pc);
      pitchClasses.push(pc);
    }
  }
  if (bassPc !== undefined && !pcSet.has(bassPc)) {
    pcSet.add(bassPc);
    pitchClasses.push(bassPc);
  }

  const preferFlat = shouldPreferFlatSpelling(rootName, spec.canonical);
  const noteNames = pitchClasses.map((pc) => pitchClassToName(pc, preferFlat));
  const canonicalSymbol =
    bassPart !== undefined
      ? `${rootName}${spec.canonical}/${bassPart}`
      : `${rootName}${spec.canonical}`;

  const parsed: ParsedChord = {
    symbol: canonicalSymbol,
    rootName,
    rootPc,
    quality: spec.canonical,
    category: spec.category,
    pitchClasses,
    noteNames,
    bassPc,
  };

  CHORD_PARSE_CACHE.set(normalized, parsed);
  return parsed;
}

export function extractPitchClassSet(midiNotes: Iterable<number>): Set<number> {
  const pcs = new Set<number>();
  for (const note of midiNotes) {
    pcs.add(normalizePitchClass(note));
  }
  return pcs;
}

/**
 * Exact Pitch-Class Set match:
 * - Octave-agnostic and inversion-agnostic
 * - Rejects missing chord tones AND rejects extraneous wrong notes
 */
export function isExactPitchClassMatch(
  activeMidiNotes: Iterable<number>,
  targetPitchClasses: readonly number[],
): boolean {
  if (targetPitchClasses.length === 0) return false;
  const activePcs = extractPitchClassSet(activeMidiNotes);
  if (activePcs.size !== targetPitchClasses.length) return false;

  for (let i = 0; i < targetPitchClasses.length; i++) {
    if (!activePcs.has(targetPitchClasses[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Reverse-detects the best matching chord symbol from currently pressed MIDI notes.
 * Used for live HUD readout, /midi-setup verification, and /editor real-time chord stamping.
 */
export function detectChordFromNotes(activeMidiNotes: Iterable<number>): DetectedChord | null {
  const notesArray = Array.from(activeMidiNotes);
  if (notesArray.length === 0) return null;

  let lowestNote = notesArray[0];
  for (let i = 1; i < notesArray.length; i++) {
    if (notesArray[i] < lowestNote) lowestNote = notesArray[i];
  }
  const lowestPc = normalizePitchClass(lowestNote);

  const activePcs = extractPitchClassSet(notesArray);
  if (activePcs.size < 3) return null;

  interface Candidate {
    rootPc: number;
    spec: QualitySpec;
    isRootInBass: boolean;
    pitchClasses: number[];
  }

  let best: Candidate | null = null;

  for (const rootPc of activePcs) {
    for (const spec of DETECT_TEMPLATES) {
      if (spec.intervals.length !== activePcs.size) continue;

      let allMatch = true;
      const candidatePcs: number[] = [];
      for (let i = 0; i < spec.intervals.length; i++) {
        const expectedPc = (rootPc + spec.intervals[i]) % 12;
        if (!activePcs.has(expectedPc)) {
          allMatch = false;
          break;
        }
        candidatePcs.push(expectedPc);
      }

      if (!allMatch) continue;

      const isRootInBass = rootPc === lowestPc;
      if (!best) {
        best = { rootPc, spec, isRootInBass, pitchClasses: candidatePcs };
      } else {
        // Strongly prefer root position, then simpler/more standard quality
        const bestScore = (best.isRootInBass ? 0 : 100) + best.spec.detectPriority;
        const currScore = (isRootInBass ? 0 : 100) + spec.detectPriority;
        if (currScore < bestScore) {
          best = { rootPc, spec, isRootInBass, pitchClasses: candidatePcs };
        }
      }
    }
  }

  if (!best) return null;

  // Prefer conventional note names (Bb, Eb, Ab for flat keys; C#, F# for sharp keys)
  const preferFlatRoot = best.rootPc === 10 || best.rootPc === 3 || best.rootPc === 8;
  const rootName = pitchClassToName(best.rootPc, preferFlatRoot);
  const preferFlatNotes = shouldPreferFlatSpelling(rootName, best.spec.canonical);

  return {
    symbol: `${rootName}${best.spec.canonical}`,
    rootPc: best.rootPc,
    quality: best.spec.canonical,
    pitchClasses: best.pitchClasses,
    noteNames: best.pitchClasses.map((pc) => pitchClassToName(pc, preferFlatNotes)),
    isInversion: !best.isRootInBass,
  };
}

export const COMMON_EDITOR_CHORDS = [
  'C',
  'Dm',
  'Em',
  'F',
  'G',
  'Am',
  'Bdim',
  'D',
  'E',
  'A',
  'Bm',
  'F#m',
  'Bb',
  'Eb',
  'Ab',
  'Cm',
  'Gm',
  'Fm',
  'Cmaj7',
  'Dm7',
  'Em7',
  'Fmaj7',
  'G7',
  'Am7',
  'Csus4',
  'Gsus4',
] as const;
