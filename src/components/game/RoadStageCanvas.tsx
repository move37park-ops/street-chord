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
 */
function createLowerCityAbyssTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(55317);

  ctx.fillStyle = '#0b0915';
  ctx.fillRect(0, 0, size, size);

  // Subtle submerged city avenue grid
  ctx.fillStyle = '#131024';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, 32, size, 1);
  ctx.fillRect(0, 0, 2, size);
  ctx.fillRect(32, 0, 1, size);

  // Faint lower-tier city blocks & tiny distant streetlights
  const microLights = ['#22d3ee', '#a78bfa', '#f472b6', '#fde68a'];
  for (let i = 0; i < 34; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.25 ? '#161329' : microLights[Math.floor(rng() * microLights.length)];
    ctx.fillRect(x, y, rng() > 0.7 ? 2 : 1, 1);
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
 * Refined 32x64 pixel-art ultra-modern glass curtain-wall facade:
 * - Architectural mullion bays, twilight edge rim-light, floor spandrels
 * - Cohesive lit office/habitat clusters (warm ivory + restrained primary/secondary neon)
 * - Shattered dark glass bays for apocalyptic ruin character
 */
function createGlassMonolithTexture(
  seed: number,
  frameHex: string,
  glassHex: string,
  rimHex: string,
  primaryNeonHex: string,
  secondaryNeonHex: string,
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

  // Crisp twilight rim-light along architectural outer edges
  ctx.fillStyle = rimHex;
  ctx.fillRect(0, 0, 1, h);
  ctx.fillRect(w - 1, 0, 1, h);
  ctx.fillRect(0, 0, w, 1);

  // Sleek vertical glass curtain bays (4px bay + 1px dark mullion)
  for (let x = 3; x < w - 3; x += 5) {
    ctx.fillStyle = glassHex;
    ctx.fillRect(x, 2, 4, h - 4);
  }

  // Horizontal structural floor spandrels every 6px + subtle recessed dark band
  for (let y = 0; y < h; y += 6) {
    ctx.fillStyle = '#0d0b17';
    ctx.fillRect(1, y, w - 2, 2);
  }

  // Cohesive lit floor bands & shattered apocalyptic glass voids
  for (let y = 2; y < h - 2; y += 6) {
    const floorMood = rng();
    const isDarkDamageFloor = floorMood < 0.24;
    const isAccentFloor = floorMood > 0.86;

    for (let x = 3; x < w - 3; x += 5) {
      const roll = rng();
      if (isDarkDamageFloor || roll < 0.34) {
        // Shattered / unpowered black glass bay
        ctx.fillStyle = '#08070f';
        ctx.fillRect(x, y, 4, 4);
      } else if (isAccentFloor && roll > 0.45) {
        // Sleek horizontal neon office/penthouse strip
        ctx.fillStyle = primaryNeonHex;
        ctx.fillRect(x, y + 1, 4, 2);
      } else if (roll < 0.44) {
        // Warm soft twilight interior glow (keeps neon accents tasteful, not noisy)
        ctx.fillStyle = roll < 0.39 ? '#c7d2fe' : '#fde68a';
        ctx.fillRect(x + 1, y + 2, 2, 1);
      } else if (roll < 0.5) {
        ctx.fillStyle = secondaryNeonHex;
        ctx.fillRect(x, y + 2, 3, 1);
      }
    }
  }

  // Architectural vertical neon corner blade (clean segments with occasional damaged gaps)
  ctx.fillStyle = primaryNeonHex;
  for (let y = 4; y < h - 4; y += 2) {
    if (rng() > 0.26) {
      ctx.fillRect(1, y, 1, 2);
    }
  }

  // Top penthouse neon cornice bar
  ctx.fillStyle = primaryNeonHex;
  ctx.fillRect(3, 2, w - 6, 1);

  return makePixelTexture(canvas);
}

/**
 * Distant colossal arcology silhouette texture (16x48) with subtle vertical ribs & high beacons.
 */
function createArcologyTexture(seed: number, accentHex: string): THREE.CanvasTexture {
  const w = 16;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(seed);

  ctx.fillStyle = '#120f22';
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical structural ribs
  ctx.fillStyle = '#191430';
  for (let x = 2; x < w - 1; x += 4) {
    ctx.fillRect(x, 1, 2, h - 2);
  }

  // Faint twilight edge catchlight
  ctx.fillStyle = '#29214a';
  ctx.fillRect(0, 0, 1, h);
  ctx.fillRect(0, 0, w, 1);

  // Sparse high-altitude observation deck lights
  for (let y = 4; y < h - 10; y += 8) {
    if (rng() > 0.55) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(3 + Math.floor(rng() * 8), y, 3, 1);
    }
  }

  return makePixelTexture(canvas);
}

/**
 * Pixel-art broken floating multi-neon hologram billboard texture (32x16).
 */
function createHoloBillboardTexture(
  seed: number,
  primaryHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const w = 32;
  const h = 16;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(seed);

  ctx.fillStyle = 'rgba(14, 11, 26, 0.86)';
  ctx.fillRect(0, 0, w, h);

  // Broken neon frame
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, w, 1);
  ctx.fillRect(0, h - 1, w - 6, 1);
  ctx.fillRect(0, 0, 1, h);
  ctx.fillRect(w - 1, 0, 1, h - 5);

  // Pixel glyph bars
  for (let row = 3; row < h - 3; row += 3) {
    const segLen = 5 + Math.floor(rng() * 13);
    ctx.fillStyle = row === 3 ? '#f5f3ff' : primaryHex;
    ctx.fillRect(3, row, segLen, 2);
    if (rng() > 0.4) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(21, row, 6, 2);
    }
  }

  // Broken glitch corner
  ctx.clearRect(w - 7, h - 6, 7, 6);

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
 * Builds one seamless architectural district chunk of an ultra-modern ruined megacity:
 * - 5 distinct futuristic silhouettes (Stepped Arcology, Twin Skywalk Towers, Fractured Ruin,
 *   Cantilevered Overhang Deck, Low Tech Podium) creating rhythmic skyline variety
 * - Elevated expressway support piers dropping into the lower-city abyss
 * - Detailed high overhead skybridges / severed viaduct spans with support pylons & dangling cables
 * - Panoramic far arcology silhouettes (x = ±36..58) for layered parallax depth
 */
function createSpaciousUltraModernCityChunk(
  chunkLength: number,
  seed: number,
  roadWidth: number,
  facadeMats: readonly THREE.MeshBasicMaterial[],
  roofMat: THREE.MeshBasicMaterial,
  trimRimMat: THREE.MeshBasicMaterial,
  spireMat: THREE.MeshBasicMaterial,
  beaconMats: readonly THREE.MeshBasicMaterial[],
  bridgeMat: THREE.MeshBasicMaterial,
  bridgeGlowMats: readonly THREE.MeshBasicMaterial[],
  holoMats: readonly THREE.MeshBasicMaterial[],
  arcologyMats: readonly THREE.MeshBasicMaterial[],
  pierMat: THREE.MeshBasicMaterial,
  unitBoxGeo: THREE.BoxGeometry,
  holoGeo: THREE.PlaneGeometry,
): { group: THREE.Group; holoMeshes: THREE.Mesh[] } {
  const group = new THREE.Group();
  const holoMeshes: THREE.Mesh[] = [];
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
      makeBox(pierMat, 0.72, 4.4, 0.85, side * (roadWidth / 2 - 0.5), -2.25, pz);
    }
    // Cross-girder beneath elevated road deck
    makeBox(pierMat, roadWidth - 0.4, 0.42, 0.65, 0, -0.32, pz);
  }

  for (const side of [-1, 1] as const) {
    // Mid-distance ultra-modern ruined towers with generous setback (inner wall >= ±16.5)
    let zCursor = -chunkLength / 2 + 5;
    let slotIdx = 0;
    while (zCursor < chunkLength / 2 - 9) {
      const archetype = (slotIdx + seed + (side === 1 ? 2 : 0)) % 5;
      const facadeMat = facadeMats[Math.floor(rng() * facadeMats.length)];
      const accentMat = beaconMats[Math.floor(rng() * beaconMats.length)];
      const wallMats: THREE.Material[] = [
        facadeMat,
        facadeMat,
        roofMat,
        roofMat,
        facadeMat,
        facadeMat,
      ];

      const bw = 5.4 + rng() * 3.4;
      const bd = 5.8 + rng() * 3.8;
      // Generous setback so skyline frames the highway cleanly without crowding the road
      const xPos = side * (17.2 + bw / 2 + rng() * 4.5);
      const zPos = zCursor + bd / 2;
      const baseFloorY = -4.2;

      if (archetype === 0) {
        // Archetype A: Stepped Neo-Brutalist Arcology + Rooftop Spire & Rim Collar
        const podiumH = 6.2 + rng() * 2.5;
        const towerH = 12.0 + rng() * 11.0;
        makeBox(wallMats, bw, podiumH, bd, xPos, baseFloorY + podiumH / 2, zPos);
        makeBox(trimRimMat, bw + 0.25, 0.28, bd + 0.25, xPos, baseFloorY + podiumH, zPos);

        const uW = bw * 0.72;
        const uD = bd * 0.74;
        const tY = baseFloorY + podiumH;
        makeBox(wallMats, uW, towerH, uD, xPos + side * 0.45, tY + towerH / 2, zPos);

        // Glowing architectural vertical neon blade along highway-facing corner
        makeBox(
          accentMat,
          0.18,
          towerH * 0.82,
          0.18,
          xPos + side * 0.45 - side * (uW / 2 + 0.08),
          tY + towerH * 0.5,
          zPos + uD / 2 + 0.06,
        );

        const topY = tY + towerH;
        const cH = 2.6 + rng() * 3.0;
        makeBox(roofMat, uW * 0.56, cH, uD * 0.58, xPos + side * 0.45, topY + cH / 2, zPos);
        const sH = 4.0 + rng() * 4.5;
        makeBox(spireMat, 0.16, sH, 0.16, xPos + side * 0.45, topY + cH + sH / 2, zPos);
        makeBox(accentMat, 0.38, 0.38, 0.38, xPos + side * 0.45, topY + cH + sH + 0.2, zPos);
      } else if (archetype === 1) {
        // Archetype B: Twin Slender Glass Spires linked by an illuminated mid-air sky-corridor
        const h1 = 15.0 + rng() * 9.0;
        const h2 = 12.5 + rng() * 7.0;
        const sW = bw * 0.44;
        const sD = bd * 0.42;
        const gap = sD * 0.85;
        makeBox(wallMats, sW, h1, sD, xPos, baseFloorY + h1 / 2, zPos - gap);
        makeBox(wallMats, sW, h2, sD, xPos + side * 0.5, baseFloorY + h2 / 2, zPos + gap);

        // Linking sky-corridor between twin spires
        const linkY = baseFloorY + Math.min(h1, h2) * 0.64;
        makeBox(bridgeMat, sW * 0.72, 1.3, gap * 2, xPos + side * 0.25, linkY, zPos);
        makeBox(accentMat, sW * 0.76, 0.16, gap * 2, xPos + side * 0.25, linkY - 0.68, zPos);

        // Twin antennas
        makeBox(spireMat, 0.14, 4.2, 0.14, xPos, baseFloorY + h1 + 2.1, zPos - gap);
        makeBox(accentMat, 0.34, 0.34, 0.34, xPos, baseFloorY + h1 + 4.35, zPos - gap);
      } else if (archetype === 2) {
        // Archetype C: Fractured Apocalyptic Ruin Monolith (collapsed upper edge + exposed steel ribs)
        const mainH = 11.5 + rng() * 9.0;
        makeBox(wallMats, bw * 0.88, mainH, bd * 0.88, xPos, baseFloorY + mainH / 2, zPos);
        const topY = baseFloorY + mainH;

        // Asymmetric surviving wall slab on outer back half
        const shardH = 3.2 + rng() * 3.8;
        makeBox(
          wallMats,
          bw * 0.44,
          shardH,
          bd * 0.46,
          xPos + side * (bw * 0.22),
          topY + shardH / 2,
          zPos - bd * 0.18,
        );
        // Exposed broken structural steel columns jutting out of ruined top
        for (let r = 0; r < 3; r++) {
          const rH = 1.4 + rng() * 2.4;
          makeBox(
            spireMat,
            0.22,
            rH,
            0.22,
            xPos - side * (bw * 0.24) + (r - 1) * 0.9,
            topY + rH / 2,
            zPos + bd * 0.16,
          );
        }
        // Flickering broken holo-billboard hovering beside the ruined flank
        const hMat = holoMats[Math.floor(rng() * holoMats.length)];
        const holo = new THREE.Mesh(holoGeo, hMat);
        holo.position.set(xPos - side * (bw * 0.48 + 1.5), 6.2 + rng() * 4.5, zPos);
        holo.rotation.y = side * -0.38;
        group.add(holo);
        holoMeshes.push(holo);
      } else if (archetype === 3) {
        // Archetype D: Cantilevered Observation Overhang Tower with under-lit neon rim
        const shaftH = 12.0 + rng() * 7.0;
        const shaftW = bw * 0.58;
        const shaftD = bd * 0.62;
        makeBox(wallMats, shaftW, shaftH, shaftD, xPos + side * 0.6, baseFloorY + shaftH / 2, zPos);

        // Overhanging upper crown jutting gracefully toward the highway
        const deckH = 4.2 + rng() * 2.6;
        const deckW = bw * 0.96;
        const deckD = bd * 0.88;
        const deckY = baseFloorY + shaftH + deckH / 2;
        makeBox(wallMats, deckW, deckH, deckD, xPos - side * 0.35, deckY, zPos);
        makeBox(
          accentMat,
          deckW + 0.12,
          0.22,
          deckD + 0.12,
          xPos - side * 0.35,
          baseFloorY + shaftH + 0.12,
          zPos,
        );
        makeBox(trimRimMat, deckW + 0.15, 0.24, deckD + 0.15, xPos - side * 0.35, baseFloorY + shaftH + deckH, zPos);
      } else {
        // Archetype E: Low Recessed Tech Block (creates airy skyline rhythm & open dusk sky)
        const lowH = 6.8 + rng() * 3.8;
        makeBox(wallMats, bw * 0.95, lowH, bd * 0.9, xPos + side * 0.8, baseFloorY + lowH / 2, zPos);
        makeBox(trimRimMat, bw * 0.98, 0.24, bd * 0.92, xPos + side * 0.8, baseFloorY + lowH, zPos);
        // Compact rooftop relay dish / holo totem
        const hMat = holoMats[Math.floor(rng() * holoMats.length)];
        const holo = new THREE.Mesh(holoGeo, hMat);
        holo.scale.set(0.85, 0.85, 1);
        holo.position.set(xPos - side * (bw * 0.35), baseFloorY + lowH + 2.4, zPos);
        holo.rotation.y = side * -0.35;
        group.add(holo);
        holoMeshes.push(holo);
      }

      slotIdx++;
      // Airy spacing between structures so twilight sky & far arcologies stay clearly visible
      zCursor += bd + 8.5 + rng() * 6.5;
    }

    // Colossal far background arcology monoliths (x = ±36..58) for grand panoramic depth
    for (let i = 0; i < 4; i++) {
      const bw = 9.5 + rng() * 7.5;
      const bd = 10 + rng() * 7.5;
      const bh = 28 + rng() * 28;
      const aMat = arcologyMats[Math.floor(rng() * arcologyMats.length)];
      const ax = side * (36 + rng() * 19);
      const az = -chunkLength / 2 + (i + 0.5) * (chunkLength / 4) + (rng() - 0.5) * 4;
      makeBox(aMat, bw, bh, bd, ax, bh / 2 - 4.2, az);

      const peakH = 8 + rng() * 10;
      makeBox(aMat, bw * 0.44, peakH, bd * 0.44, ax, bh - 4.2 + peakH / 2, az);
      makeBox(spireMat, 0.24, 6.5, 0.24, ax, bh - 4.2 + peakH + 3.25, az);
    }
  }

  // Architectural Overhead Landmark (1 per chunk, cleanly high at y = 17.6):
  // Alternates between a detailed severed skybridge (with piers & cables) and a sleek transit arch
  const bz = 0;
  const by = 17.6;
  const variant = seed % 3;
  const glowMat = bridgeGlowMats[seed % bridgeGlowMats.length];

  // Tall flanking bridge pylons anchoring the overhead span down into the city chasm
  for (const side of [-1, 1] as const) {
    makeBox(bridgeMat, 1.8, 22.5, 2.2, side * 16.2, 6.8, bz);
    makeBox(trimRimMat, 2.0, 0.35, 2.4, side * 16.2, by - 0.9, bz);
  }

  if (variant !== 1) {
    // Detailed severed futuristic skybridge arms with structural under-truss & dangling cables
    const leftSpan = makeBox(bridgeMat, 10.8, 1.1, 2.6, -11.6, by, bz);
    leftSpan.rotation.z = -0.045;
    const leftTruss = makeBox(roofMat, 10.2, 0.55, 2.1, -11.6, by - 0.72, bz);
    leftTruss.rotation.z = -0.045;
    const leftStrip = makeBox(glowMat, 10.5, 0.16, 2.72, -11.6, by - 0.52, bz);
    leftStrip.rotation.z = -0.045;

    const rightSpan = makeBox(bridgeMat, 9.6, 1.1, 2.6, 12.2, by + 0.3, bz);
    rightSpan.rotation.z = 0.04;
    const rightTruss = makeBox(roofMat, 9.0, 0.55, 2.1, 12.2, by - 0.42, bz);
    rightTruss.rotation.z = 0.04;
    const rightStrip = makeBox(glowMat, 9.4, 0.16, 2.72, 12.2, by - 0.22, bz);
    rightStrip.rotation.z = 0.04;

    // Subtle dangling structural cables beneath the severed ends
    makeBox(spireMat, 0.1, 3.2, 0.1, -6.5, by - 2.1, bz + 0.6);
    makeBox(spireMat, 0.1, 2.2, 0.1, -7.2, by - 1.6, bz - 0.5);
    makeBox(spireMat, 0.1, 2.8, 0.1, 7.6, by - 1.6, bz - 0.4);
  } else {
    // Sleek intact elevated maglev transit overpass
    makeBox(bridgeMat, 33.4, 1.05, 2.6, 0, by, bz);
    makeBox(roofMat, 32.0, 0.5, 2.0, 0, by - 0.7, bz);
    makeBox(glowMat, 33.0, 0.18, 2.74, 0, by - 0.5, bz);
    makeBox(trimRimMat, 33.6, 0.22, 2.7, 0, by + 0.6, bz);
  }

  return { group, holoMeshes };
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

    // 2. Multi-Neon Floating Ash / Energy Motes (Cyan, Violet, Pink, Mint)
    const moteCount = 220;
    const motePositions = new Float32Array(moteCount * 3);
    const moteColors = new Float32Array(moteCount * 3);
    const moteRng = createRng(9917);
    const paletteCols = [
      new THREE.Color(0x22d3ee),
      new THREE.Color(0xa78bfa),
      new THREE.Color(0xf472b6),
      new THREE.Color(0x34d399),
    ];
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (moteRng() - 0.5) * 120;
      motePositions[i * 3 + 1] = 2 + moteRng() * 38;
      motePositions[i * 3 + 2] = -5 - moteRng() * 135;
      const c = paletteCols[Math.floor(moteRng() * paletteCols.length)];
      moteColors[i * 3] = c.r;
      moteColors[i * 3 + 1] = c.g;
      moteColors[i * 3 + 2] = c.b;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
    const moteMat = new THREE.PointsMaterial({
      size: 0.44,
      vertexColors: true,
      transparent: true,
      opacity: 0.68,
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

    // 5. Seamless 3-Chunk Ultra-Modern Ruined Megacity (Zero Popping, 5 Architectural Archetypes)
    const facadeTexA = createGlassMonolithTexture(
      111,
      '#151424',
      '#1f1d36',
      '#343159',
      '#22d3ee',
      '#a78bfa',
    );
    const facadeTexB = createGlassMonolithTexture(
      222,
      '#181427',
      '#251f3d',
      '#403363',
      '#a78bfa',
      '#f472b6',
    );
    const facadeTexC = createGlassMonolithTexture(
      333,
      '#131624',
      '#1b2236',
      '#2c3a57',
      '#34d399',
      '#22d3ee',
    );
    const facadeTexD = createGlassMonolithTexture(
      444,
      '#1a1426',
      '#271d38',
      '#45315c',
      '#f472b6',
      '#a78bfa',
    );
    const facadeMats = [
      new THREE.MeshBasicMaterial({ map: facadeTexA }),
      new THREE.MeshBasicMaterial({ map: facadeTexB }),
      new THREE.MeshBasicMaterial({ map: facadeTexC }),
      new THREE.MeshBasicMaterial({ map: facadeTexD }),
    ];
    const roofMat = new THREE.MeshBasicMaterial({ color: 0x100e1d });
    const trimRimMat = new THREE.MeshBasicMaterial({ color: 0x352e54 });
    const spireMat = new THREE.MeshBasicMaterial({ color: 0x4b4070 });
    const pierMat = new THREE.MeshBasicMaterial({ color: 0x171426 });
    const beaconMats = [
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      new THREE.MeshBasicMaterial({ color: 0xa78bfa }),
      new THREE.MeshBasicMaterial({ color: 0xf472b6 }),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    ];
    const bridgeMat = new THREE.MeshBasicMaterial({ color: 0x1a162c });
    const bridgeGlowMats = [
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      new THREE.MeshBasicMaterial({ color: 0xa78bfa }),
      new THREE.MeshBasicMaterial({ color: 0xf472b6 }),
    ];

    const arcologyTexA = createArcologyTexture(701, '#a78bfa');
    const arcologyTexB = createArcologyTexture(709, '#22d3ee');
    const arcologyMats = [
      new THREE.MeshBasicMaterial({ map: arcologyTexA }),
      new THREE.MeshBasicMaterial({ map: arcologyTexB }),
    ];

    const holoTexA = createHoloBillboardTexture(44, '#22d3ee', '#a78bfa');
    const holoTexB = createHoloBillboardTexture(88, '#f472b6', '#a78bfa');
    const holoTexC = createHoloBillboardTexture(132, '#34d399', '#22d3ee');
    const holoTexD = createHoloBillboardTexture(176, '#a78bfa', '#f472b6');
    const holoMats = [
      new THREE.MeshBasicMaterial({
        map: holoTexA,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshBasicMaterial({
        map: holoTexB,
        transparent: true,
        opacity: 0.76,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshBasicMaterial({
        map: holoTexC,
        transparent: true,
        opacity: 0.76,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshBasicMaterial({
        map: holoTexD,
        transparent: true,
        opacity: 0.74,
        side: THREE.DoubleSide,
      }),
    ];

    const sharedCityBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const sharedHoloGeo = new THREE.PlaneGeometry(4.2, 2.1);

    disposables.push(
      sharedCityBoxGeo,
      sharedHoloGeo,
      facadeTexA,
      facadeTexB,
      facadeTexC,
      facadeTexD,
      ...facadeMats,
      roofMat,
      trimRimMat,
      spireMat,
      pierMat,
      ...beaconMats,
      bridgeMat,
      ...bridgeGlowMats,
      arcologyTexA,
      arcologyTexB,
      ...arcologyMats,
      holoTexA,
      holoTexB,
      holoTexC,
      holoTexD,
      ...holoMats,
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
        beaconMats,
        bridgeMat,
        bridgeGlowMats,
        holoMats,
        arcologyMats,
        pierMat,
        sharedCityBoxGeo,
        sharedHoloGeo,
      ),
    );
    const cityTotalLength = cityChunks.length * cityChunkLength; // 264
    const cityWrapFrontZ = 68; // trailing edge = +24 > camera.z (12.4)
    const cityWrapBackZ = cityWrapFrontZ - cityTotalLength; // -196 (leading edge = -152 < fog far)

    for (let i = 0; i < cityChunks.length; i++) {
      cityChunks[i].group.position.z = cityWrapBackZ + i * cityChunkLength;
      scene.add(cityChunks[i].group);
    }

    const allHolos = cityChunks.flatMap((c) => c.holoMeshes);

    // 6. BPM Pulse Telemetry Crossbars & Sleek Dual-Neon Cantilevered Light Pylons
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

    // Sleek Slim Futuristic Light Pylons (10 pairs covering -158..+22 seamlessly beyond fog & camera)
    const pylonSpacing = 18;
    const pylonCount = 10;
    const pylonTotal = pylonCount * pylonSpacing; // 180
    const pylonWrapFrontZ = 22;
    const pylonWrapBackZ = pylonWrapFrontZ - pylonTotal; // -158
    const stanchionGeo = new THREE.BoxGeometry(0.14, 4.3, 0.18);
    const visorGeo = new THREE.BoxGeometry(1.2, 0.14, 0.18);
    const ledBarGeo = new THREE.BoxGeometry(0.95, 0.12, 0.16);
    const stanchionMat = new THREE.MeshBasicMaterial({ color: 0x29223d });
    const ledCyanMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const ledMagentaMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
    const ledDeadMat = new THREE.MeshBasicMaterial({ color: 0x1d182d });

    const pylonPairs: THREE.Group[] = [];
    for (let i = 0; i < pylonCount; i++) {
      const pair = new THREE.Group();
      for (const side of [-1, 1] as const) {
        const unit = new THREE.Group();
        const post = new THREE.Mesh(stanchionGeo, stanchionMat);
        post.position.y = 2.15;
        post.rotation.z = side * 0.1;

        const visor = new THREE.Mesh(visorGeo, stanchionMat);
        visor.position.set(-side * 0.68, 4.22, 0);

        const isWorking = (i + (side === 1 ? 1 : 0)) % 5 !== 0;
        const activeMat = side === -1 ? ledCyanMat : ledMagentaMat;
        const led = new THREE.Mesh(ledBarGeo, isWorking ? activeMat : ledDeadMat);
        led.position.set(-side * 0.72, 4.12, 0);

        unit.add(post, visor, led);
        unit.position.set(side * (roadWidth / 2 + 1.35), 0, 0);
        if (i % 5 === 2) {
          unit.rotation.z = side * 0.05;
        }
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
        cityChunks[i].group.position.z = wrappedZ;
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

      const holoTick = Math.floor(nowMs / 240);
      for (let i = 0; i < allHolos.length; i++) {
        allHolos[i].visible = (holoTick + i * 11) % 37 !== 0;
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
