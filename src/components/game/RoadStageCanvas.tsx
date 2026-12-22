'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  computeChordWorldZ,
  DESPAWN_Z,
  GOOD_WINDOW_SEC,
  JUDGE_Z,
  PERFECT_WINDOW_SEC,
  ROAD_SPEED,
  SPAWN_Z,
} from '@/lib/game/constants';
import { parseChordSymbol, type ChordCategory } from '@/lib/music/chords';
import type { ChordJudgmentRecord, JudgmentType } from '@/types/game';
import type { ChordEvent } from '@/types/song';

export interface HitBurstEvent {
  type: JudgmentType;
  chord: string;
  timestampMs: number;
}

export interface RoadStageStateRef {
  effectiveTime: number;
  isMoving: boolean;
  activeNotesCount: number;
  recordsById: Map<string, ChordJudgmentRecord>;
  pendingBursts: HitBurstEvent[];
}

interface RoadStageCanvasProps {
  chords: readonly ChordEvent[];
  bpm: number;
  stateRef: React.MutableRefObject<RoadStageStateRef>;
}

const CATEGORY_STYLE: Record<ChordCategory, { hex: number; css: string; dim: string }> = {
  major: { hex: 0x22d3ee, css: '#22d3ee', dim: '#0e4a5e' },
  minor: { hex: 0xf472b6, css: '#f472b6', dim: '#631d46' },
  seventh: { hex: 0x34d399, css: '#34d399', dim: '#114d3a' },
  suspended: { hex: 0xa78bfa, css: '#a78bfa', dim: '#3b2466' },
  other: { hex: 0xfb923c, css: '#fb923c', dim: '#662d11' },
};

interface ChordGateVisual {
  event: ChordEvent;
  group: THREE.Group;
  frameMat: THREE.MeshBasicMaterial;
  panelMat: THREE.MeshBasicMaterial;
  floorMat: THREE.MeshBasicMaterial;
  baseColor: number;
  hitAnimStartMs: number | null;
  lastKnownStatus: string;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface ShockwaveFrame {
  mesh: THREE.LineSegments;
  mat: THREE.LineBasicMaterial;
  age: number;
  life: number;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePixelTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pixel-art ultra-modern apocalyptic sky:
 * Bayer 2x2 dithered deep indigo -> twilight violet -> muted rose glow around a fractured eclipse,
 * blending smoothly into the exact horizon fog color (#18132b) at the lower horizon so distant
 * 3D megastructures dissolve organically with zero harsh horizon seam.
 */
function createUltraModernSkyTexture(): THREE.CanvasTexture {
  const w = 220;
  const h = 110;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Smooth dusk sky peaking in subtle luminous violet-rose near y ~ 62%, then settling into exact fog #18132b
  const stops: Array<{ t: number; hex: string }> = [
    { t: 0.0, hex: '#080912' },
    { t: 0.2, hex: '#0f1021' },
    { t: 0.4, hex: '#1c1736' },
    { t: 0.56, hex: '#342254' },
    { t: 0.67, hex: '#522c66' },
    { t: 0.76, hex: '#31204c' },
    { t: 0.84, hex: '#18132b' },
    { t: 1.0, hex: '#18132b' },
  ];

  for (let y = 0; y < h; y++) {
    const t = y / (h - 1);
    let segIdx = 0;
    while (segIdx < stops.length - 2 && t > stops[segIdx + 1].t) {
      segIdx++;
    }
    const a = stops[segIdx];
    const b = stops[segIdx + 1];
    const frac = Math.max(0, Math.min(1, (t - a.t) / Math.max(0.0001, b.t - a.t)));

    for (let x = 0; x < w; x++) {
      const threshold = (((x & 1) * 2 + (y & 1) * 3) % 4) / 4;
      ctx.fillStyle = frac > threshold ? b.hex : a.hex;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Quiet starfield pixels in upper sky
  const starRng = createRng(40193);
  for (let i = 0; i < 42; i++) {
    const sx = Math.floor(starRng() * w);
    const sy = Math.floor(starRng() * (h * 0.42));
    ctx.fillStyle = starRng() > 0.7 ? 'rgba(196, 181, 253, 0.55)' : 'rgba(226, 232, 240, 0.35)';
    ctx.fillRect(sx, sy, 1, 1);
  }

  // Subtle cyan-violet atmospheric cirrus bands high in the twilight sky
  ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
  ctx.fillRect(18, 22, 38, 1);
  ctx.fillRect(26, 24, 22, 1);
  ctx.fillRect(156, 25, 42, 1);
  ctx.fillRect(164, 27, 24, 1);
  ctx.fillStyle = 'rgba(167, 139, 250, 0.15)';
  ctx.fillRect(72, 30, 26, 1);
  ctx.fillRect(128, 34, 30, 1);

  // Fractured multi-hue pixel eclipse orb centered above the highway vanishing point
  const cx = Math.floor(w / 2);
  const cy = 62;
  const r = 16;
  for (let y = cy - r; y <= cy + r; y++) {
    if (y > cy + 5 && y % 3 === 0) continue;
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) {
        const eDx = x - (cx + 4);
        const eDy = y - (cy - 3);
        const inShadow = eDx * eDx + eDy * eDy < (r - 4) * (r - 4);
        if (inShadow) {
          ctx.fillStyle = '#21163b';
        } else {
          const shade = (y - (cy - r)) / (r * 2);
          ctx.fillStyle = shade < 0.28 ? '#cffafe' : shade < 0.64 ? '#c4b5fd' : '#f472b6';
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Wide panoramic distant horizon skyline silhouette blending softly into fog band (#18132b)
  const rng = createRng(62109);
  const neonDots = ['#22d3ee', '#a78bfa', '#f472b6', '#34d399'];
  const horizonBaseY = Math.floor(h * 0.84);
  ctx.fillStyle = '#151026';
  let bx = 0;
  while (bx < w) {
    const bw = 3 + Math.floor(rng() * 7);
    const distFromCenter = Math.abs(bx + bw / 2 - w / 2);
    const maxH = distFromCenter < 28 ? 9 : 25;
    const bh = 5 + Math.floor(rng() * maxH);
    ctx.fillRect(bx, horizonBaseY - bh, bw, bh + 4);

    if (bh > 15 && bw >= 4) {
      ctx.fillRect(bx + 1, horizonBaseY - bh - 4, Math.max(1, bw - 2), 4);
      ctx.fillRect(bx + Math.floor(bw / 2), horizonBaseY - bh - 9, 1, 5);
    }

    if (bh > 10 && rng() > 0.52) {
      ctx.fillStyle = neonDots[Math.floor(rng() * neonDots.length)];
      ctx.fillRect(bx + 1, horizonBaseY - bh + 3, 1, 1);
      ctx.fillStyle = '#151026';
    }
    bx += bw + (rng() > 0.55 ? 2 : 1);
  }

  return makePixelTexture(canvas);
}

/**
 * Recessed lower-megacity abyss deck texture (64x64) seen far below the elevated maglev expressway.
 * Kept deep and understated so it conveys elevation depth without adding visual clutter.
 */
function createLowerCityAbyssTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(55317);

  ctx.fillStyle = '#090813';
  ctx.fillRect(0, 0, size, size);

  // Subtle submerged city avenue grid
  ctx.fillStyle = '#110e20';
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, 32, size, 1);
  ctx.fillRect(0, 0, 1, size);
  ctx.fillRect(32, 0, 1, size);

  // Ultra-sparse faint distant streetlights far below
  const microLights = ['#228fa6', '#6d5bd0', '#9d4c7c'];
  for (let i = 0; i < 12; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.35 ? '#151226' : microLights[Math.floor(rng() * microLights.length)];
    ctx.fillRect(x, y, 1, 1);
  }

  return makePixelTexture(canvas, 10, 10);
}

/**
 * Cracked ultra-modern maglev expressway pixel texture (64x64).
 */
function createCrackedMaglevRoadTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(82411);

  ctx.fillStyle = '#13111f';
  ctx.fillRect(0, 0, size, size);

  // Sleek modular deck panel seams
  ctx.fillStyle = '#1b182e';
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, 32, size, 1);

  for (let i = 0; i < 180; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? '#1c1830' : '#0e0c17';
    ctx.fillRect(x, y, 1, 1);
  }

  // Twin recessed maglev guide grooves with faint cyan/magenta reflections
  ctx.fillStyle = '#1b2b3b';
  ctx.fillRect(14, 0, 2, size);
  ctx.fillStyle = '#2f1c3b';
  ctx.fillRect(48, 0, 2, size);

  // Subtle shoulder trims (left cyan tint, right magenta tint)
  ctx.fillStyle = '#255e73';
  ctx.fillRect(4, 0, 2, size);
  ctx.fillStyle = '#6b2858';
  ctx.fillRect(size - 6, 0, 2, size);

  // Dashed mystic-violet center telemetry line
  ctx.fillStyle = '#8b5cf6';
  ctx.fillRect(31, 4, 2, 18);
  ctx.fillRect(31, 36, 2, 16);
  ctx.fillStyle = '#c4b5fd';
  ctx.fillRect(31, 6, 2, 4);
  ctx.fillStyle = '#13111f';
  ctx.fillRect(31, 43, 2, 3);

  // Fractured pixel cracks
  ctx.fillStyle = '#08070e';
  const cracks: Array<Array<[number, number]>> = [
    [[9, 10], [12, 12], [15, 14], [18, 17], [17, 20]],
    [[51, 28], [48, 31], [45, 34], [41, 37], [43, 40]],
    [[23, 48], [25, 51], [27, 54], [26, 58]],
  ];
  for (const crack of cracks) {
    for (let i = 0; i < crack.length - 1; i++) {
      const [x0, y0] = crack[i];
      const [x1, y1] = crack[i + 1];
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 0; s <= steps; s++) {
        const px = Math.round(x0 + ((x1 - x0) * s) / Math.max(1, steps));
        const py = Math.round(y0 + ((y1 - y0) * s) / Math.max(1, steps));
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  return makePixelTexture(canvas, 1, 20);
}

/**
 * Refined 32x64 pixel-art minimalist glass curtain-wall facade:
 * - Monumental matte slate-indigo architecture with clean mullions & subtle twilight edge rim-light
 * - Strict visual restraint: mostly quiet dark glass & shattered voids with sparse, cohesive lit
 *   window clusters in ONE muted accent tone per building so the flanking skyline stays calm & high-craft.
 */
function createGlassMonolithTexture(
  seed: number,
  frameHex: string,
  glassHex: string,
  rimHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const w = 32;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(seed);

  ctx.fillStyle = frameHex;
  ctx.fillRect(0, 0, w, h);

  // Subtle twilight edge catchlight defining clean monolith silhouettes
  ctx.fillStyle = rimHex;
  ctx.fillRect(0, 0, 1, h);
  ctx.fillRect(0, 0, w, 1);

  // Sleek vertical glass curtain bays (4px bay + 1px dark mullion)
  for (let x = 3; x < w - 3; x += 5) {
    ctx.fillStyle = glassHex;
    ctx.fillRect(x, 2, 4, h - 4);
  }

  // Horizontal structural floor spandrels every 7px
  for (let y = 0; y < h; y += 7) {
    ctx.fillStyle = '#0c0b16';
    ctx.fillRect(1, y, w - 2, 2);
  }

  // Sparse, intentional window clusters + shattered dark apocalyptic voids
  for (let y = 2; y < h - 3; y += 7) {
    const floorRoll = rng();
    const isDarkFloor = floorRoll < 0.34;
    const isQuietAccentFloor = floorRoll > 0.89;

    for (let x = 3; x < w - 3; x += 5) {
      const roll = rng();
      if (isDarkFloor || roll < 0.42) {
        // Shattered / unpowered dark glass bay
        ctx.fillStyle = '#080710';
        ctx.fillRect(x, y, 4, 5);
      } else if (isQuietAccentFloor && roll > 0.55) {
        // Restrained single-hue horizontal architectural strip
        ctx.fillStyle = accentHex;
        ctx.fillRect(x, y + 2, 3, 1);
      } else if (roll < 0.49) {
        // Quiet muted interior light speck (low contrast so it never fights the road/HUD)
        ctx.fillStyle = roll < 0.45 ? '#8e96b8' : accentHex;
        ctx.fillRect(x + 1, y + 2, 2, 1);
      }
    }
  }

  return makePixelTexture(canvas);
}

/**
 * Distant colossal arcology silhouette texture (16x48):
 * Clean monumental vertical ribs fading smoothly into twilight mist with minimal window noise.
 */
function createArcologyTexture(seed: number, accentHex: string): THREE.CanvasTexture {
  const w = 16;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(seed);

  ctx.fillStyle = '#131024';
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical structural ribs
  ctx.fillStyle = '#18142e';
  for (let x = 2; x < w - 1; x += 4) {
    ctx.fillRect(x, 1, 2, h - 2);
  }

  // Faint twilight rim catchlight
  ctx.fillStyle = '#241d40';
  ctx.fillRect(0, 0, 1, h);
  ctx.fillRect(0, 0, w, 1);

  // Rare high-altitude slit light (1-2 max per arcology)
  for (let y = 6; y < h - 18; y += 14) {
    if (rng() > 0.65) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(4 + Math.floor(rng() * 6), y, 2, 1);
    }
  }

  return makePixelTexture(canvas);
}

/**
 * Tri-neon pixel scanline timing carpet (Cyan -> Violet -> Magenta chevrons).
 */
function createMultiNeonCarpetTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 16;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(13, 11, 24, 0.72)';
  ctx.fillRect(0, 0, w, h);

  const chevronColors = ['#22d3ee', '#a78bfa', '#f472b6'];
  for (let x = 0; x < w; x++) {
    const block = x >> 2;
    const color = chevronColors[block % chevronColors.length];
    ctx.fillStyle = block % 2 === 0 ? color : '#141022';
    ctx.fillRect(x, 0, 1, 2);
    ctx.fillStyle = (block + 1) % 2 === 0 ? color : '#141022';
    ctx.fillRect(x, h - 2, 1, 2);
  }

  // Subtle emerald-cyan inner PERFECT band
  ctx.fillStyle = 'rgba(34, 211, 238, 0.2)';
  ctx.fillRect(0, 5, w, 6);

  return makePixelTexture(canvas);
}

/**
 * Pixel-art ultra-modern holo-gantry LED chord signboard (256x128 NearestFilter).
 */
function createPixelChordSignTexture(chordSymbol: string): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const parsed = parseChordSymbol(chordSymbol);
  const style = CATEGORY_STYLE[parsed?.category ?? 'major'];

  ctx.fillStyle = '#0e0b18';
  ctx.fillRect(0, 0, w, h);

  // Stepped pixel inner neon frame
  ctx.fillStyle = style.css;
  ctx.fillRect(4, 4, w - 8, 4);
  ctx.fillRect(4, h - 8, w - 8, 4);
  ctx.fillRect(4, 4, 4, h - 8);
  ctx.fillRect(w - 8, 4, 4, h - 8);

  // Corner tech bracket pixels
  ctx.fillStyle = '#f5f3ff';
  ctx.fillRect(10, 10, 6, 3);
  ctx.fillRect(w - 16, 10, 6, 3);
  ctx.fillRect(10, h - 13, 6, 3);
  ctx.fillRect(w - 16, h - 13, 6, 3);

  // Subtle pixel-dot hologram matrix
  ctx.fillStyle = '#1b1530';
  for (let y = 14; y < h - 14; y += 6) {
    for (let x = 14; x < w - 14; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Top telemetry signal strip
  ctx.fillStyle = style.dim;
  ctx.fillRect(20, 12, w - 40, 5);
  ctx.fillStyle = style.css;
  for (let x = 20; x < w - 20; x += 14) {
    ctx.fillRect(x, 12, 7, 5);
  }

  // Bold chord symbol preserving exact musical case (Fm vs FM, Ab vs AB)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = chordSymbol.length >= 6 ? 44 : chordSymbol.length >= 4 ? 50 : 58;
  ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;

  ctx.fillStyle = '#07060b';
  ctx.fillText(chordSymbol, w / 2 + 3, 60 + 3);
  ctx.fillStyle = '#f5f3ff';
  ctx.fillText(chordSymbol, w / 2, 60);

  // Chord tone hint subtitle
  const notesText = parsed ? parsed.noteNames.join(' · ') : '';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = style.css;
  ctx.fillText(notesText, w / 2, 102);

  return makePixelTexture(canvas);
}

/**
 * Builds one seamless, composed architectural district chunk of an ultra-modern ruined megacity:
 * - Clean negative space & generous setback (inner walls >= ±19.5) so the road, MV, and chord gates
 *   remain the undisputed visual focal point
 * - 5 distinct monumental silhouettes (Stepped Arcology, Twin Skywalk Spires, Fractured Ruin,
 *   Cantilevered Overhang Deck, Low Minimalist Tech Podium) with restrained single-accent trim
 * - Zero cluttered floating billboards and zero heavy overhead bridges clashing with the top MV
 * - Elevated expressway support piers + panoramic far arcology silhouettes (x = ±40..64)
 */
function createSpaciousUltraModernCityChunk(
  chunkLength: number,
  seed: number,
  roadWidth: number,
  facadeMats: readonly THREE.MeshBasicMaterial[],
  roofMat: THREE.MeshBasicMaterial,
  trimRimMat: THREE.MeshBasicMaterial,
  spireMat: THREE.MeshBasicMaterial,
  accentStripMats: readonly THREE.MeshBasicMaterial[],
  bridgeMat: THREE.MeshBasicMaterial,
  arcologyMats: readonly THREE.MeshBasicMaterial[],
  pierMat: THREE.MeshBasicMaterial,
  unitBoxGeo: THREE.BoxGeometry,
): THREE.Group {
  const group = new THREE.Group();
  const rng = createRng(seed);

  const makeBox = (
    mat: THREE.Material | THREE.Material[],
    sx: number,
    sy: number,
    sz: number,
    px: number,
    py: number,
    pz: number,
  ) => {
    const m = new THREE.Mesh(unitBoxGeo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    group.add(m);
    return m;
  };

  // Elevated highway underside support piers dropping cleanly into the lower city abyss
  const pierCount = 4;
  const pierSpacing = chunkLength / pierCount;
  for (let p = 0; p < pierCount; p++) {
    const pz = -chunkLength / 2 + (p + 0.5) * pierSpacing;
    for (const side of [-1, 1] as const) {
      makeBox(pierMat, 0.68, 4.4, 0.8, side * (roadWidth / 2 - 0.5), -2.25, pz);
    }
    makeBox(pierMat, roadWidth - 0.4, 0.38, 0.6, 0, -0.32, pz);
  }

  for (const side of [-1, 1] as const) {
    // Composed midground ruined towers with generous setback (inner wall >= ±19.5) and breathing room
    let zCursor = -chunkLength / 2 + 6;
    let slotIdx = 0;
    while (zCursor < chunkLength / 2 - 10) {
      const archetype = (slotIdx + seed + (side === 1 ? 2 : 0)) % 5;
      const facadeMat = facadeMats[Math.floor(rng() * facadeMats.length)];
      const accentMat = accentStripMats[Math.floor(rng() * accentStripMats.length)];
      const wallMats: THREE.Material[] = [
        facadeMat,
        facadeMat,
        roofMat,
        roofMat,
        facadeMat,
        facadeMat,
      ];

      const bw = 5.6 + rng() * 3.0;
      const bd = 6.2 + rng() * 3.4;
      const xPos = side * (19.5 + bw / 2 + rng() * 4.8);
      const zPos = zCursor + bd / 2;
      const baseFloorY = -4.2;

      if (archetype === 0) {
        // Archetype A: Monumental Stepped Neo-Brutalist Arcology (single slim vertical light line)
        const podiumH = 6.0 + rng() * 2.4;
        const towerH = 12.5 + rng() * 10.5;
        makeBox(wallMats, bw, podiumH, bd, xPos, baseFloorY + podiumH / 2, zPos);
        makeBox(trimRimMat, bw + 0.2, 0.24, bd + 0.2, xPos, baseFloorY + podiumH, zPos);

        const uW = bw * 0.72;
        const uD = bd * 0.74;
        const tY = baseFloorY + podiumH;
        makeBox(wallMats, uW, towerH, uD, xPos + side * 0.45, tY + towerH / 2, zPos);

        // Single restrained vertical architectural accent edge
        makeBox(
          accentMat,
          0.14,
          towerH * 0.76,
          0.14,
          xPos + side * 0.45 - side * (uW / 2 + 0.06),
          tY + towerH * 0.5,
          zPos + uD / 2 + 0.05,
        );

        const topY = tY + towerH;
        const cH = 2.6 + rng() * 2.8;
        makeBox(roofMat, uW * 0.54, cH, uD * 0.56, xPos + side * 0.45, topY + cH / 2, zPos);
        const sH = 4.2 + rng() * 4.2;
        makeBox(spireMat, 0.14, sH, 0.14, xPos + side * 0.45, topY + cH + sH / 2, zPos);
        makeBox(accentMat, 0.3, 0.3, 0.3, xPos + side * 0.45, topY + cH + sH + 0.16, zPos);
      } else if (archetype === 1) {
        // Archetype B: Twin Slender Glass Spires linked by a quiet sky-corridor
        const h1 = 15.5 + rng() * 8.0;
        const h2 = 12.5 + rng() * 6.5;
        const sW = bw * 0.44;
        const sD = bd * 0.42;
        const gap = sD * 0.85;
        makeBox(wallMats, sW, h1, sD, xPos, baseFloorY + h1 / 2, zPos - gap);
        makeBox(wallMats, sW, h2, sD, xPos + side * 0.45, baseFloorY + h2 / 2, zPos + gap);

        const linkY = baseFloorY + Math.min(h1, h2) * 0.64;
        makeBox(bridgeMat, sW * 0.72, 1.15, gap * 2, xPos + side * 0.22, linkY, zPos);
        makeBox(accentMat, sW * 0.74, 0.14, gap * 2, xPos + side * 0.22, linkY - 0.6, zPos);

        makeBox(spireMat, 0.12, 3.8, 0.12, xPos, baseFloorY + h1 + 1.9, zPos - gap);
      } else if (archetype === 2) {
        // Archetype C: Fractured Apocalyptic Ruin Monolith (clean asymmetric broken silhouette)
        const mainH = 11.5 + rng() * 8.5;
        makeBox(wallMats, bw * 0.88, mainH, bd * 0.88, xPos, baseFloorY + mainH / 2, zPos);
        const topY = baseFloorY + mainH;

        const shardH = 3.4 + rng() * 3.8;
        makeBox(
          wallMats,
          bw * 0.44,
          shardH,
          bd * 0.46,
          xPos + side * (bw * 0.22),
          topY + shardH / 2,
          zPos - bd * 0.18,
        );
        // Exposed broken structural steel columns jutting cleanly out of ruined roof
        for (let r = 0; r < 3; r++) {
          const rH = 1.4 + rng() * 2.2;
          makeBox(
            spireMat,
            0.18,
            rH,
            0.18,
            xPos - side * (bw * 0.24) + (r - 1) * 0.85,
            topY + rH / 2,
            zPos + bd * 0.16,
          );
        }
      } else if (archetype === 3) {
        // Archetype D: Cantilevered Observation Overhang Tower with sleek under-lit rim
        const shaftH = 12.2 + rng() * 6.5;
        const shaftW = bw * 0.56;
        const shaftD = bd * 0.6;
        makeBox(wallMats, shaftW, shaftH, shaftD, xPos + side * 0.6, baseFloorY + shaftH / 2, zPos);

        const deckH = 4.0 + rng() * 2.4;
        const deckW = bw * 0.94;
        const deckD = bd * 0.86;
        const deckY = baseFloorY + shaftH + deckH / 2;
        makeBox(wallMats, deckW, deckH, deckD, xPos - side * 0.35, deckY, zPos);
        makeBox(
          accentMat,
          deckW + 0.1,
          0.18,
          deckD + 0.1,
          xPos - side * 0.35,
          baseFloorY + shaftH + 0.1,
          zPos,
        );
        makeBox(
          trimRimMat,
          deckW + 0.12,
          0.2,
          deckD + 0.12,
          xPos - side * 0.35,
          baseFloorY + shaftH + deckH,
          zPos,
        );
      } else {
        // Archetype E: Low Minimalist Tech Block (creates generous calm sky breathing space)
        const lowH = 6.2 + rng() * 3.4;
        makeBox(wallMats, bw * 0.92, lowH, bd * 0.88, xPos + side * 1.0, baseFloorY + lowH / 2, zPos);
        makeBox(trimRimMat, bw * 0.94, 0.22, bd * 0.9, xPos + side * 1.0, baseFloorY + lowH, zPos);
      }

      slotIdx++;
      // Generous composed spacing so skyline silhouettes read clearly without crowding
      zCursor += bd + 11.5 + rng() * 6.5;
    }

    // Colossal far background arcology monoliths (x = ±40..64) for atmospheric parallax depth
    for (let i = 0; i < 3; i++) {
      const bw = 11 + rng() * 8;
      const bd = 11 + rng() * 8;
      const bh = 30 + rng() * 28;
      const aMat = arcologyMats[Math.floor(rng() * arcologyMats.length)];
      const ax = side * (40 + rng() * 20);
      const az = -chunkLength / 2 + (i + 0.5) * (chunkLength / 3) + (rng() - 0.5) * 4;
      makeBox(aMat, bw, bh, bd, ax, bh / 2 - 4.2, az);

      const peakH = 8 + rng() * 10;
      makeBox(aMat, bw * 0.44, peakH, bd * 0.44, ax, bh - 4.2 + peakH / 2, az);
      makeBox(spireMat, 0.22, 6.0, 0.22, ax, bh - 4.2 + peakH + 3.0, az);
    }
  }

  return group;
}

export function RoadStageCanvas({ chords, bpm, stateRef }: RoadStageCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Scene & Smooth Twilight Horizon Fog (reaches 100% mist at distance 152 so wrapped chunks fade in seamlessly)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x18132b);
    scene.fog = new THREE.Fog(0x18132b, 50, 152);

    // Wide, open elevated-expressway perspective framing
    const baseCamY = 5.1;
    const baseCamZ = 12.4;
    const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 300);
    camera.position.set(0, baseCamY, baseCamZ);
    camera.lookAt(0, 0.9, -46);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setClearColor(0x18132b, 1);

    const PIXEL_RATIO_SCALE = 0.62;
    renderer.setPixelRatio(PIXEL_RATIO_SCALE);
    renderer.setSize(width, height, false);
    renderer.domElement.className = 'pixel-canvas';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.transform = 'translateZ(0)';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. Pixel-Art Multi-Hue Twilight Sky Backdrop & Fractured Eclipse Orb (placed behind fog far plane)
    const skyTex = createUltraModernSkyTexture();
    const skyGeo = new THREE.PlaneGeometry(380, 190);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      fog: false,
      depthWrite: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.position.set(0, 52, -196);
    skyMesh.renderOrder = -10;
    scene.add(skyMesh);
    disposables.push(skyTex, skyGeo, skyMat);

    // 2. Subtle Atmospheric Twilight Motes (restrained density so sky stays serene)
    const moteCount = 120;
    const motePositions = new Float32Array(moteCount * 3);
    const moteColors = new Float32Array(moteCount * 3);
    const moteRng = createRng(9917);
    const paletteCols = [
      new THREE.Color(0x7dd3fc),
      new THREE.Color(0xa78bfa),
      new THREE.Color(0xf472b6),
    ];
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (moteRng() - 0.5) * 120;
      motePositions[i * 3 + 1] = 3 + moteRng() * 36;
      motePositions[i * 3 + 2] = -8 - moteRng() * 130;
      const c = paletteCols[Math.floor(moteRng() * paletteCols.length)];
      moteColors[i * 3] = c.r;
      moteColors[i * 3 + 1] = c.g;
      moteColors[i * 3 + 2] = c.b;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
    const moteMat = new THREE.PointsMaterial({
      size: 0.36,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      fog: true,
    });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);
    disposables.push(moteGeo, moteMat);

    // 3. Recessed Lower-Megacity Abyss Deck (scrolling street grid far beneath the elevated highway)
    const lowerCityLength = 240;
    const lowerCityTex = createLowerCityAbyssTexture();
    const groundGeo = new THREE.PlaneGeometry(280, lowerCityLength);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshBasicMaterial({ map: lowerCityTex });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(0, -4.2, -88);
    scene.add(groundMesh);
    disposables.push(lowerCityTex, groundGeo, groundMat);

    // 4. Cracked Ultra-Modern Elevated Maglev Expressway Deck
    const roadWidth = 11.4;
    const roadLength = 216;
    const roadTex = createCrackedMaglevRoadTexture();
    const roadGeo = new THREE.PlaneGeometry(roadWidth, roadLength);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshBasicMaterial({ map: roadTex });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.position.set(0, 0, -82);
    scene.add(roadMesh);
    disposables.push(roadTex, roadGeo, roadMat);

    // Viaduct Under-Deck Side Beams + Dual-Neon Energy Conduits (Left: Cyber Cyan, Right: Neon Magenta)
    const barrierGeo = new THREE.BoxGeometry(0.52, 0.55, roadLength);
    const barrierMat = new THREE.MeshBasicMaterial({ color: 0x221c33 });
    const conduitGeo = new THREE.BoxGeometry(0.22, 0.14, roadLength);
    const leftTrimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const rightTrimMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });

    const leftBarrier = new THREE.Mesh(barrierGeo, barrierMat);
    leftBarrier.position.set(-roadWidth / 2 - 0.24, 0.24, -82);
    const rightBarrier = new THREE.Mesh(barrierGeo, barrierMat);
    rightBarrier.position.set(roadWidth / 2 + 0.24, 0.24, -82);

    const leftTrim = new THREE.Mesh(conduitGeo, leftTrimMat);
    leftTrim.position.set(-roadWidth / 2 - 0.24, 0.56, -82);
    const rightTrim = new THREE.Mesh(conduitGeo, rightTrimMat);
    rightTrim.position.set(roadWidth / 2 + 0.24, 0.56, -82);

    scene.add(leftBarrier, rightBarrier, leftTrim, rightTrim);
    disposables.push(barrierGeo, barrierMat, conduitGeo, leftTrimMat, rightTrimMat);

    // 5. Seamless 3-Chunk Composed Pixel Megacity (Monumental Restraint, Zero Visual Clutter)
    const facadeTexA = createGlassMonolithTexture(111, '#121220', '#1a1a30', '#2d2b4c', '#389cb5');
    const facadeTexB = createGlassMonolithTexture(222, '#141222', '#1e1a34', '#332b54', '#866ee0');
    const facadeTexC = createGlassMonolithTexture(333, '#131220', '#1c1930', '#30284d', '#ba588d');
    const facadeMats = [
      new THREE.MeshBasicMaterial({ map: facadeTexA }),
      new THREE.MeshBasicMaterial({ map: facadeTexB }),
      new THREE.MeshBasicMaterial({ map: facadeTexC }),
    ];
    const roofMat = new THREE.MeshBasicMaterial({ color: 0x0f0d1b });
    const trimRimMat = new THREE.MeshBasicMaterial({ color: 0x2c2647 });
    const spireMat = new THREE.MeshBasicMaterial({ color: 0x3f3660 });
    const pierMat = new THREE.MeshBasicMaterial({ color: 0x151224 });
    // Muted architectural accent strips so flanking towers stay calm behind bright gameplay neon
    const accentStripMats = [
      new THREE.MeshBasicMaterial({ color: 0x2ba4be }),
      new THREE.MeshBasicMaterial({ color: 0x8b6ee6 }),
      new THREE.MeshBasicMaterial({ color: 0xc45c93 }),
    ];
    const bridgeMat = new THREE.MeshBasicMaterial({ color: 0x181429 });

    const arcologyTexA = createArcologyTexture(701, '#6f5bc2');
    const arcologyTexB = createArcologyTexture(709, '#2b8299');
    const arcologyMats = [
      new THREE.MeshBasicMaterial({ map: arcologyTexA }),
      new THREE.MeshBasicMaterial({ map: arcologyTexB }),
    ];

    const sharedCityBoxGeo = new THREE.BoxGeometry(1, 1, 1);

    disposables.push(
      sharedCityBoxGeo,
      facadeTexA,
      facadeTexB,
      facadeTexC,
      ...facadeMats,
      roofMat,
      trimRimMat,
      spireMat,
      pierMat,
      ...accentStripMats,
      bridgeMat,
      arcologyTexA,
      arcologyTexB,
      ...arcologyMats,
    );

    // 3 unique seamless chunks (total loop 264u): each chunk only wraps when its trailing edge
    // is completely behind the camera (z >= +24) and re-enters completely hidden in horizon fog (z <= -152).
    const cityChunkLength = 88;
    const citySeeds = [502, 719, 907];
    const cityChunks = citySeeds.map((seed) =>
      createSpaciousUltraModernCityChunk(
        cityChunkLength,
        seed,
        roadWidth,
        facadeMats,
        roofMat,
        trimRimMat,
        spireMat,
        accentStripMats,
        bridgeMat,
        arcologyMats,
        pierMat,
        sharedCityBoxGeo,
      ),
    );
    const cityTotalLength = cityChunks.length * cityChunkLength; // 264
    const cityWrapFrontZ = 68; // trailing edge = +24 > camera.z (12.4)
    const cityWrapBackZ = cityWrapFrontZ - cityTotalLength; // -196 (leading edge = -152 < fog far)

    for (let i = 0; i < cityChunks.length; i++) {
      cityChunks[i].position.z = cityWrapBackZ + i * cityChunkLength;
      scene.add(cityChunks[i]);
    }

    // 6. BPM Pulse Telemetry Crossbars & Calm Slim Highway Light Pylons
    const safeBpm = bpm > 40 ? bpm : 100;
    const beatSpacing = (60 / safeBpm) * ROAD_SPEED;
    const beatBarCount = Math.ceil(174 / beatSpacing) + 2;
    const beatBarGeo = new THREE.PlaneGeometry(roadWidth - 0.8, 0.15);
    beatBarGeo.rotateX(-Math.PI / 2);
    const beatBarMat = new THREE.MeshBasicMaterial({
      color: 0xa78bfa,
      transparent: true,
      opacity: 0.28,
    });
    const beatBars: THREE.Mesh[] = [];
    for (let i = 0; i < beatBarCount; i++) {
      const bar = new THREE.Mesh(beatBarGeo, beatBarMat);
      bar.position.y = 0.02;
      scene.add(bar);
      beatBars.push(bar);
    }
    disposables.push(beatBarGeo, beatBarMat);

    // Calm Slim Highway Light Pylons (8 pairs spaced at 24u covering -168..+24 seamlessly)
    const pylonSpacing = 24;
    const pylonCount = 8;
    const pylonTotal = pylonCount * pylonSpacing; // 192
    const pylonWrapFrontZ = 24;
    const pylonWrapBackZ = pylonWrapFrontZ - pylonTotal; // -168
    const stanchionGeo = new THREE.BoxGeometry(0.12, 4.1, 0.16);
    const visorGeo = new THREE.BoxGeometry(1.05, 0.12, 0.16);
    const ledBarGeo = new THREE.BoxGeometry(0.8, 0.1, 0.14);
    const stanchionMat = new THREE.MeshBasicMaterial({ color: 0x221d36 });
    const ledCyanMat = new THREE.MeshBasicMaterial({ color: 0x22b8d4 });
    const ledMagentaMat = new THREE.MeshBasicMaterial({ color: 0xd9649e });
    const ledDeadMat = new THREE.MeshBasicMaterial({ color: 0x191529 });

    const pylonPairs: THREE.Group[] = [];
    for (let i = 0; i < pylonCount; i++) {
      const pair = new THREE.Group();
      for (const side of [-1, 1] as const) {
        const unit = new THREE.Group();
        const post = new THREE.Mesh(stanchionGeo, stanchionMat);
        post.position.y = 2.05;
        post.rotation.z = side * 0.08;

        const visor = new THREE.Mesh(visorGeo, stanchionMat);
        visor.position.set(-side * 0.6, 4.02, 0);

        const isWorking = (i + (side === 1 ? 1 : 0)) % 5 !== 0;
        const activeMat = side === -1 ? ledCyanMat : ledMagentaMat;
        const led = new THREE.Mesh(ledBarGeo, isWorking ? activeMat : ledDeadMat);
        led.position.set(-side * 0.64, 3.93, 0);

        unit.add(post, visor, led);
        unit.position.set(side * (roadWidth / 2 + 1.35), 0, 0);
        pair.add(unit);
      }
      scene.add(pair);
      pylonPairs.push(pair);
    }
    disposables.push(
      stanchionGeo,
      visorGeo,
      ledBarGeo,
      stanchionMat,
      ledCyanMat,
      ledMagentaMat,
      ledDeadMat,
    );

    // 7. Multi-Neon Anomaly Scanner Judgment Zone & Dual-Color Sensor Monoliths (z = JUDGE_Z = 0)
    const goodZoneDepth = GOOD_WINDOW_SEC * ROAD_SPEED * 2;
    const perfectZoneDepth = PERFECT_WINDOW_SEC * ROAD_SPEED * 2;

    const carpetTex = createMultiNeonCarpetTexture();
    const carpetGeo = new THREE.PlaneGeometry(roadWidth - 0.3, goodZoneDepth);
    carpetGeo.rotateX(-Math.PI / 2);
    const carpetMat = new THREE.MeshBasicMaterial({
      map: carpetTex,
      transparent: true,
      opacity: 0.82,
    });
    const anomalyCarpet = new THREE.Mesh(carpetGeo, carpetMat);
    anomalyCarpet.position.set(0, 0.03, JUDGE_Z);
    scene.add(anomalyCarpet);

    const perfectBandGeo = new THREE.PlaneGeometry(roadWidth - 0.5, perfectZoneDepth);
    perfectBandGeo.rotateX(-Math.PI / 2);
    const perfectBandMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.14,
    });
    const perfectBand = new THREE.Mesh(perfectBandGeo, perfectBandMat);
    perfectBand.position.set(0, 0.035, JUDGE_Z);
    scene.add(perfectBand);

    const judgeBarGeo = new THREE.BoxGeometry(roadWidth + 0.3, 0.18, 0.28);
    const judgeBarMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const judgeBar = new THREE.Mesh(judgeBarGeo, judgeBarMat);
    judgeBar.position.set(0, 0.12, JUDGE_Z);
    scene.add(judgeBar);

    // Twin Sensor Monoliths (Left Cyan Core, Right Magenta Core)
    const beaconBaseGeo = new THREE.BoxGeometry(0.6, 0.9, 0.6);
    const beaconBaseMat = new THREE.MeshBasicMaterial({ color: 0x1e1830 });
    const beaconCapGeo = new THREE.BoxGeometry(0.42, 0.4, 0.42);
    const leftBeaconMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const rightBeaconMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });

    const leftBase = new THREE.Mesh(beaconBaseGeo, beaconBaseMat);
    leftBase.position.set(-roadWidth / 2 - 0.25, 0.45, JUDGE_Z);
    const leftCap = new THREE.Mesh(beaconCapGeo, leftBeaconMat);
    leftCap.position.set(-roadWidth / 2 - 0.25, 1.1, JUDGE_Z);

    const rightBase = new THREE.Mesh(beaconBaseGeo, beaconBaseMat);
    rightBase.position.set(roadWidth / 2 + 0.25, 0.45, JUDGE_Z);
    const rightCap = new THREE.Mesh(beaconCapGeo, rightBeaconMat);
    rightCap.position.set(roadWidth / 2 + 0.25, 1.1, JUDGE_Z);

    scene.add(leftBase, leftCap, rightBase, rightCap);

    disposables.push(
      carpetTex,
      carpetGeo,
      carpetMat,
      perfectBandGeo,
      perfectBandMat,
      judgeBarGeo,
      judgeBarMat,
      beaconBaseGeo,
      beaconBaseMat,
      beaconCapGeo,
      leftBeaconMat,
      rightBeaconMat,
    );

    // 8. Approaching 3D Chord Gates (Multi-Neon Holo-Gantry Highway Signs)
    const textureCache = new Map<string, THREE.CanvasTexture>();
    const gatePanelGeo = new THREE.PlaneGeometry(6.7, 3.35);
    const gatePillarGeo = new THREE.BoxGeometry(0.24, 3.65, 0.24);
    const gateTopBeamGeo = new THREE.BoxGeometry(7.3, 0.22, 0.24);
    const gateFloorBarGeo = new THREE.BoxGeometry(7.0, 0.14, 0.4);
    const gantryMat = new THREE.MeshBasicMaterial({ color: 0x29213d });
    disposables.push(gatePanelGeo, gatePillarGeo, gateTopBeamGeo, gateFloorBarGeo, gantryMat);

    const gateVisuals: ChordGateVisual[] = chords.map((ev) => {
      let tex = textureCache.get(ev.chord);
      if (!tex) {
        tex = createPixelChordSignTexture(ev.chord);
        textureCache.set(ev.chord, tex);
        disposables.push(tex);
      }

      const parsed = parseChordSymbol(ev.chord);
      const baseColor = CATEGORY_STYLE[parsed?.category ?? 'major'].hex;

      const group = new THREE.Group();
      const frameMat = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 1,
      });
      const panelMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 1,
      });
      const floorMat = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.92,
      });
      disposables.push(frameMat, panelMat, floorMat);

      const panel = new THREE.Mesh(gatePanelGeo, panelMat);
      panel.position.set(0, 2.2, 0);

      const pillarL = new THREE.Mesh(gatePillarGeo, gantryMat);
      pillarL.position.set(-3.55, 1.82, 0);
      const pillarR = new THREE.Mesh(gatePillarGeo, gantryMat);
      pillarR.position.set(3.55, 1.82, 0);
      const topBeam = new THREE.Mesh(gateTopBeamGeo, frameMat);
      topBeam.position.set(0, 3.98, 0);
      const floorBar = new THREE.Mesh(gateFloorBarGeo, floorMat);
      floorBar.position.set(0, 0.09, 0);

      group.add(panel, pillarL, pillarR, topBeam, floorBar);
      group.visible = false;
      scene.add(group);

      return {
        event: ev,
        group,
        frameMat,
        panelMat,
        floorMat,
        baseColor,
        hitAnimStartMs: null,
        lastKnownStatus: 'PENDING',
      };
    });

    // 9. Multi-Neon Pixel Data-Shatter Sparks & Rectangular Shockwaves
    const sparkGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const shockRectGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(3.2, 0.08, 1.0));
    disposables.push(sparkGeo, shockRectGeo);

    const activeParticles: BurstParticle[] = [];
    const activeFrames: ShockwaveFrame[] = [];
    let cameraPunch = 0;
    let railFlashIntensity = 0;
    let railFlashColor = 0x34d399;

    const spawnHitBurst = (type: JudgmentType) => {
      if (type === 'MISS') {
        railFlashIntensity = 0.75;
        railFlashColor = 0xfb7185;
        return;
      }

      const sparkPalette =
        type === 'PERFECT'
          ? [0x34d399, 0x22d3ee, 0xc4b5fd]
          : [0xa78bfa, 0x22d3ee, 0xf472b6];
      const count = type === 'PERFECT' ? 24 : 14;

      cameraPunch = type === 'PERFECT' ? 0.22 : 0.12;
      railFlashIntensity = 1.0;
      railFlashColor = sparkPalette[0];

      const fMat = new THREE.LineBasicMaterial({
        color: sparkPalette[0],
        transparent: true,
        opacity: 0.95,
      });
      const frame = new THREE.LineSegments(shockRectGeo, fMat);
      frame.position.set(0, 0.16, JUDGE_Z);
      scene.add(frame);
      activeFrames.push({ mesh: frame, mat: fMat, age: 0, life: 0.42 });

      for (let i = 0; i < count; i++) {
        const pMat = new THREE.MeshBasicMaterial({
          color: sparkPalette[i % sparkPalette.length],
          transparent: true,
          opacity: 1,
        });
        const mesh = new THREE.Mesh(sparkGeo, pMat);
        mesh.position.set((Math.random() - 0.5) * 6.4, 0.35 + Math.random() * 2.2, JUDGE_Z);
        scene.add(mesh);
        activeParticles.push({
          mesh,
          mat: pMat,
          vx: (Math.random() - 0.5) * 10,
          vy: 4 + Math.random() * 8.5,
          vz: (Math.random() - 0.5) * 4,
          age: 0,
          life: 0.42 + Math.random() * 0.25,
        });
      }
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastFrameMs = performance.now();

    const renderFrame = (nowMs: number) => {
      rafId = window.requestAnimationFrame(renderFrame);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const state = stateRef.current;
      const t = state.effectiveTime;

      while (state.pendingBursts.length > 0) {
        const burst = state.pendingBursts.shift();
        if (burst) spawnHitBurst(burst.type);
      }

      const travelDist = t * ROAD_SPEED;

      roadTex.offset.y = (((travelDist / (roadLength / 20)) % 1) + 1) % 1;
      lowerCityTex.offset.y = (((travelDist / (lowerCityLength / 10)) % 1) + 1) % 1;

      // Seamless 3-chunk conveyor wrap (never teleports inside visible frustum or fog)
      for (let i = 0; i < cityChunks.length; i++) {
        const rawZ = cityWrapBackZ + i * cityChunkLength + travelDist;
        const wrappedZ =
          cityWrapBackZ +
          ((((rawZ - cityWrapBackZ) % cityTotalLength) + cityTotalLength) % cityTotalLength);
        cityChunks[i].position.z = wrappedZ;
      }

      const beatOffset = ((travelDist % beatSpacing) + beatSpacing) % beatSpacing;
      for (let i = 0; i < beatBars.length; i++) {
        beatBars[i].position.z = DESPAWN_Z + 6 - i * beatSpacing + beatOffset;
      }

      for (let i = 0; i < pylonPairs.length; i++) {
        const rawPz = pylonWrapBackZ + i * pylonSpacing + travelDist;
        const wrappedPz =
          pylonWrapBackZ +
          ((((rawPz - pylonWrapBackZ) % pylonTotal) + pylonTotal) % pylonTotal);
        pylonPairs[i].position.z = wrappedPz;
      }

      const posAttr = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        let mx = posAttr.getX(i) + dt * 0.9;
        let my = posAttr.getY(i) + dt * 0.45;
        if (mx > 55) mx = -55;
        if (my > 40) my = 2;
        posAttr.setXY(i, mx, my);
      }
      posAttr.needsUpdate = true;

      const beatPhase = (((t * (safeBpm / 60)) % 1) + 1) % 1;
      const beatPulse = Math.pow(1 - beatPhase, 3);
      beatBarMat.opacity = 0.18 + beatPulse * 0.24;

      // Dual-neon judgment scanner & conduits lighting state
      const inputGlow = state.activeNotesCount > 0 ? 1 : 0;
      if (railFlashIntensity > 0) {
        railFlashIntensity = Math.max(0, railFlashIntensity - dt * 2.8);
      }

      if (railFlashIntensity > 0.05) {
        judgeBarMat.color.setHex(railFlashColor);
        leftBeaconMat.color.setHex(railFlashColor);
        rightBeaconMat.color.setHex(railFlashColor);
        leftTrimMat.color.setHex(railFlashColor);
        rightTrimMat.color.setHex(railFlashColor);
      } else if (inputGlow > 0) {
        judgeBarMat.color.setHex(0x34d399);
        leftBeaconMat.color.setHex(0x34d399);
        rightBeaconMat.color.setHex(0x34d399);
        leftTrimMat.color.setHex(0x22d3ee);
        rightTrimMat.color.setHex(0xf472b6);
      } else {
        judgeBarMat.color.setHex(0xe2e8f0);
        leftBeaconMat.color.setHex(0x22d3ee);
        rightBeaconMat.color.setHex(0xf472b6);
        leftTrimMat.color.setHex(0x22d3ee);
        rightTrimMat.color.setHex(0xf472b6);
      }

      judgeBar.scale.y = 1 + inputGlow * 0.4 + railFlashIntensity * 0.85;
      perfectBandMat.opacity = 0.12 + inputGlow * 0.15 + beatPulse * 0.06;

      if (cameraPunch > 0.001) {
        cameraPunch = Math.max(0, cameraPunch - dt * 1.45);
      }
      camera.position.z = baseCamZ + cameraPunch;
      camera.position.y = baseCamY + Math.sin(t * 2.0) * (state.isMoving ? 0.04 : 0);

      for (let i = 0; i < gateVisuals.length; i++) {
        const gv = gateVisuals[i];
        const rec = state.recordsById.get(gv.event.id);
        const status = rec?.status ?? 'PENDING';

        if (status === 'PENDING' && gv.lastKnownStatus !== 'PENDING') {
          gv.hitAnimStartMs = null;
          gv.frameMat.color.setHex(gv.baseColor);
          gv.floorMat.color.setHex(gv.baseColor);
          gv.group.rotation.z = 0;
        }

        if ((status === 'PERFECT' || status === 'GOOD') && gv.lastKnownStatus === 'PENDING') {
          gv.hitAnimStartMs = nowMs;
          const hitHex = status === 'PERFECT' ? 0x34d399 : 0x22d3ee;
          gv.frameMat.color.setHex(hitHex);
          gv.floorMat.color.setHex(hitHex);
        } else if (status === 'MISS' && gv.lastKnownStatus === 'PENDING') {
          gv.frameMat.color.setHex(0xfb7185);
          gv.floorMat.color.setHex(0xfb7185);
        }
        gv.lastKnownStatus = status;

        if (status === 'SKIPPED') {
          gv.group.visible = false;
          continue;
        }

        const z = computeChordWorldZ(gv.event.time, t);

        if (gv.hitAnimStartMs !== null) {
          const elapsed = (nowMs - gv.hitAnimStartMs) / 1000;
          if (elapsed > 0.3) {
            gv.group.visible = false;
            continue;
          }
          const progress = elapsed / 0.3;
          gv.group.visible = true;
          gv.group.position.set(0, progress * 1.1, Math.max(JUDGE_Z - 1, z));
          const scale = 1 + progress * 0.32;
          gv.group.scale.set(scale, scale, 1);
          const alpha = Math.max(0, 1 - progress);
          gv.frameMat.opacity = alpha;
          gv.panelMat.opacity = alpha;
          gv.floorMat.opacity = alpha;
          continue;
        }

        if (z < SPAWN_Z - 6 || z > DESPAWN_Z) {
          gv.group.visible = false;
          continue;
        }

        gv.group.visible = true;
        gv.group.position.set(0, 0, z);

        const normApproach = Math.max(0, Math.min(1, (z - SPAWN_Z) / (JUDGE_Z - SPAWN_Z)));
        const appearScale = 0.8 + Math.min(1, normApproach * 3) * 0.2;
        gv.group.scale.set(appearScale, appearScale, 1);

        if (status === 'MISS') {
          gv.frameMat.opacity = 0.45;
          gv.panelMat.opacity = 0.38;
          gv.floorMat.opacity = 0.3;
          gv.group.rotation.z = 0.06;
        } else {
          const fadeIn = Math.min(1, normApproach * 4.5);
          gv.frameMat.opacity = fadeIn;
          gv.panelMat.opacity = fadeIn;
          gv.floorMat.opacity = 0.92 * fadeIn;
          gv.group.rotation.z = 0;
        }
      }

      for (let i = activeParticles.length - 1; i >= 0; i--) {
        const p = activeParticles[i];
        p.age += dt;
        if (p.age >= p.life) {
          scene.remove(p.mesh);
          p.mat.dispose();
          activeParticles.splice(i, 1);
          continue;
        }
        p.vy -= 16 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const alpha = 1 - p.age / p.life;
        p.mat.opacity = alpha;
        p.mesh.scale.setScalar(Math.max(0.25, alpha));
      }

      for (let i = activeFrames.length - 1; i >= 0; i--) {
        const f = activeFrames[i];
        f.age += dt;
        if (f.age >= f.life) {
          scene.remove(f.mesh);
          f.mat.dispose();
          activeFrames.splice(i, 1);
          continue;
        }
        const prog = f.age / f.life;
        f.mesh.scale.set(1 + prog * 3.2, 1, 1 + prog * 6.5);
        f.mat.opacity = (1 - prog) * 0.9;
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();

      for (const p of activeParticles) {
        scene.remove(p.mesh);
        p.mat.dispose();
      }
      for (const f of activeFrames) {
        scene.remove(f.mesh);
        f.mat.dispose();
      }
      for (const d of disposables) {
        d.dispose();
      }
      renderer.dispose();
    };
  }, [chords, bpm, stateRef]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="3D 초현대 아포칼립스 도시 전진형 도로 화면"
    />
  );
}
