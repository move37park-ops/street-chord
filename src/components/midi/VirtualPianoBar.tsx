'use client';

import React, { useMemo } from 'react';
import { SEMITONE_TO_KEY_LABEL } from '@/lib/midi/virtualKeyboard';
import { midiNoteToName, normalizePitchClass } from '@/lib/music/chords';

interface VirtualPianoBarProps {
  baseMidi?: number;
  activeNotes: readonly number[];
  targetPitchClasses?: readonly number[];
  showKeyboardHints?: boolean;
  compact?: boolean;
  onNoteOn?: (midiNote: number) => void;
  onNoteOff?: (midiNote: number) => void;
}

const WHITE_OFFSETS = [0, 2, 4, 5, 7, 9, 11] as const;
const BLACK_KEY_POSITIONS: ReadonlyArray<{ semitone: number; leftPercent: number }> = [
  { semitone: 1, leftPercent: (0.68 / 14) * 100 },
  { semitone: 3, leftPercent: (1.72 / 14) * 100 },
  { semitone: 6, leftPercent: (3.66 / 14) * 100 },
  { semitone: 8, leftPercent: (4.7 / 14) * 100 },
  { semitone: 10, leftPercent: (5.74 / 14) * 100 },
  { semitone: 13, leftPercent: (7.68 / 14) * 100 },
  { semitone: 15, leftPercent: (8.72 / 14) * 100 },
  { semitone: 18, leftPercent: (10.66 / 14) * 100 },
  { semitone: 20, leftPercent: (11.7 / 14) * 100 },
  { semitone: 22, leftPercent: (12.74 / 14) * 100 },
];

export function VirtualPianoBar({
  baseMidi = 48,
  activeNotes,
  targetPitchClasses = [],
  showKeyboardHints = true,
  compact = false,
  onNoteOn,
  onNoteOff,
}: VirtualPianoBarProps) {
  const activeNoteSet = useMemo(() => new Set(activeNotes), [activeNotes]);
  const activePitchClasses = useMemo(
    () => new Set(activeNotes.map((n) => normalizePitchClass(n))),
    [activeNotes],
  );
  const targetPcSet = useMemo(() => new Set(targetPitchClasses), [targetPitchClasses]);

  const whiteKeys = useMemo(() => {
    const keys: Array<{ semitone: number; midi: number; pc: number }> = [];
    for (let oct = 0; oct < 2; oct++) {
      for (const offset of WHITE_OFFSETS) {
        const semitone = oct * 12 + offset;
        const midi = baseMidi + semitone;
        keys.push({ semitone, midi, pc: offset });
      }
    }
    return keys;
  }, [baseMidi]);

  const heightClass = compact ? 'h-20 sm:h-24' : 'h-32 sm:h-36';

  return (
    <div
      className={`relative w-full select-none overflow-hidden border-2 border-[#473c61] bg-[#0b0912] p-1.5 shadow-[4px_4px_0_#06050a] ${heightClass}`}
      aria-label="2옥타브 인터랙티브 건반"
    >
      <div className="relative flex h-full w-full gap-[2px]">
        {whiteKeys.map((key) => {
          const isExactActive = activeNoteSet.has(key.midi);
          const isPcActive = activePitchClasses.has(key.pc);
          const isTarget = targetPcSet.has(key.pc);
          const keyHint = showKeyboardHints ? SEMITONE_TO_KEY_LABEL[key.semitone] : undefined;
          const noteLabel = midiNoteToName(key.midi);

          let bgClass = 'bg-[#ddd9e8] hover:bg-[#efecf7] text-[#352f45] border-b-4 border-[#9d95b3]';
          if (isExactActive || isPcActive) {
            bgClass = isTarget
              ? 'bg-emerald-400 text-[#0d0b14] border-b-2 border-emerald-700 translate-y-[1px]'
              : 'bg-pink-400 text-[#0d0b14] border-b-2 border-pink-700 translate-y-[1px]';
          } else if (isTarget) {
            bgClass =
              'bg-[#ccf7fe] text-[#0c222e] border-2 border-cyan-400 border-b-4 border-b-cyan-600';
          }

          return (
            <button
              key={key.midi}
              type="button"
              aria-label={`건반 ${noteLabel}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                onNoteOn?.(key.midi);
              }}
              onPointerUp={() => onNoteOff?.(key.midi)}
              onPointerCancel={() => onNoteOff?.(key.midi)}
              className={`relative flex flex-1 flex-col items-center justify-end pb-1.5 transition-colors duration-75 ${bgClass}`}
            >
              {isTarget && !isExactActive && !isPcActive ? (
                <span aria-hidden="true" className="mb-1 h-2 w-2 bg-cyan-500" />
              ) : null}
              {keyHint ? (
                <span className="font-mono-code bg-[#0d0b14]/15 px-1 text-[10px] font-bold leading-tight">
                  {keyHint}
                </span>
              ) : null}
              {!compact ? (
                <span className="mt-0.5 text-[10px] font-semibold opacity-75">{noteLabel}</span>
              ) : null}
            </button>
          );
        })}

        {BLACK_KEY_POSITIONS.map((bKey) => {
          const midi = baseMidi + bKey.semitone;
          const pc = normalizePitchClass(midi);
          const isExactActive = activeNoteSet.has(midi);
          const isPcActive = activePitchClasses.has(pc);
          const isTarget = targetPcSet.has(pc);
          const keyHint = showKeyboardHints ? SEMITONE_TO_KEY_LABEL[bKey.semitone] : undefined;
          const noteLabel = midiNoteToName(midi);

          let bgClass =
            'bg-[#1e1a2b] text-[#a59cb8] border-2 border-[#07060b] border-b-4 border-b-[#07060b] hover:bg-[#2c2540]';
          if (isExactActive || isPcActive) {
            bgClass = isTarget
              ? 'bg-emerald-400 text-[#0d0b14] border-2 border-[#07060b] translate-y-[1px]'
              : 'bg-pink-400 text-[#0d0b14] border-2 border-[#07060b] translate-y-[1px]';
          } else if (isTarget) {
            bgClass =
              'bg-cyan-400 text-[#0d0b14] border-2 border-cyan-100 border-b-4 border-b-cyan-800';
          }

          return (
            <button
              key={midi}
              type="button"
              aria-label={`검은 건반 ${noteLabel}`}
              style={{ left: `${bKey.leftPercent}%`, width: `${(0.62 / 14) * 100}%` }}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onNoteOn?.(midi);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onNoteOff?.(midi);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                onNoteOff?.(midi);
              }}
              className={`absolute top-0 z-10 flex h-[60%] flex-col items-center justify-end pb-1 transition-colors duration-75 ${bgClass}`}
            >
              {keyHint ? (
                <span className="font-mono-code text-[9px] font-bold leading-none">{keyHint}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
