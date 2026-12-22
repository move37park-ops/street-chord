import type { ChordEvent } from '@/types/song';

export interface ChordColorStyle {
  hex: number;
  css: string;
  dim: string;
  panelBg: string;
}

/**
 * Curated 6-color high-contrast neon palette for 3D chord signboards and NEXT HUD.
 * Each unique chord symbol in a song receives a consistent, distinct color so
 * consecutive chord changes (including all-7th progressions like Am7 -> Bm7 -> Em7 -> E7)
 * read immediately at a glance.
 */
export const CHORD_COLOR_PALETTE: readonly ChordColorStyle[] = [
  { hex: 0x22d3ee, css: '#22d3ee', dim: '#0e4a5e', panelBg: '#0c151d' }, // Cyan
  { hex: 0xa78bfa, css: '#a78bfa', dim: '#3b2466', panelBg: '#151024' }, // Violet
  { hex: 0xf472b6, css: '#f472b6', dim: '#631d46', panelBg: '#1c0f19' }, // Pink
  { hex: 0x34d399, css: '#34d399', dim: '#114d3a', panelBg: '#0c1a16' }, // Emerald
  { hex: 0xfbbf24, css: '#fbbf24', dim: '#5c410d', panelBg: '#1a150c' }, // Amber
  { hex: 0xfb923c, css: '#fb923c', dim: '#662d11', panelBg: '#1c120d' }, // Coral
];

/**
 * Builds a deterministic symbol -> color style map for a song's chord list.
 * Same chord symbol always maps to the same color throughout the track.
 */
export function buildSongChordColorMap(
  chords: readonly ChordEvent[],
): Map<string, ChordColorStyle> {
  const map = new Map<string, ChordColorStyle>();
  let colorIdx = 0;

  for (const ev of chords) {
    if (!map.has(ev.chord)) {
      map.set(ev.chord, CHORD_COLOR_PALETTE[colorIdx % CHORD_COLOR_PALETTE.length]);
      colorIdx++;
    }
  }

  return map;
}
