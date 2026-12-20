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
 * Bayer 2x2 dithered twilight indigo-violet-rose horizon, fractured moon/orb, and wide distant skyline.
 */
function createUltraModernSkyTexture(): THREE.CanvasTexture {
  const w = 180;
  const h = 90;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bands = ['#0a0b16', '#13132b', '#221942', '#3a225c', '#592b6e', '#76366d'];
  for (let y = 0; y < h; y++) {
    const t = y / (h - 1);
    const scaled = t * (bands.length - 1);
    const idx = Math.min(bands.length - 2, Math.floor(scaled));
    const frac = scaled - idx;

    for (let x = 0; x < w; x++) {
      const threshold = (((x & 1) * 2 + (y & 1) * 3) % 4) / 4;
      ctx.fillStyle = frac > threshold ? bands[idx + 1] : bands[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Subtle cyan atmospheric aurora streaks high in the upper sky
  ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
  ctx.fillRect(14, 14, 34, 1);
  ctx.fillRect(22, 16, 20, 1);
  ctx.fillRect(126, 18, 36, 1);
  ctx.fillRect(132, 20, 22, 1);

  // Fractured multi-hue pixel eclipse orb behind horizon megacity
  const cx = 90;
  const cy = 56;
  const r = 15;
  for (let y = cy - r; y <= cy + r; y++) {
    if (y > cy + 4 && y % 3 === 0) continue;
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) {
        const eDx = x - (cx + 4);
        const eDy = y - (cy - 3);
        const inShadow = eDx * eDx + eDy * eDy < (r - 4) * (r - 4);
        if (inShadow) {
          ctx.fillStyle = '#251742';
        } else {
          const shade = (y - (cy - r)) / (r * 2);
          ctx.fillStyle = shade < 0.3 ? '#cffafe' : shade < 0.65 ? '#c4b5fd' : '#f472b6';
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Wide panoramic distant ultra-modern skyline with diverse tiny neon beacon dots
  const rng = createRng(62109);
  const neonDots = ['#22d3ee', '#a78bfa', '#f472b6', '#34d399', '#fb923c'];
  ctx.fillStyle = '#100d1c';
  let bx = 0;
  while (bx < w) {
    const bw = 3 + Math.floor(rng() * 7);
    const distFromCenter = Math.abs(bx + bw / 2 - w / 2);
    const maxH = distFromCenter < 24 ? 10 : 28;
    const bh = 6 + Math.floor(rng() * maxH);
    ctx.fillRect(bx, h - bh, bw, bh);

    if (bh > 16 && bw >= 4) {
      ctx.fillRect(bx + 1, h - bh - 5, Math.max(1, bw - 2), 5);
      ctx.fillRect(bx + Math.floor(bw / 2), h - bh - 10, 1, 5);
    }

    if (bh > 11 && rng() > 0.45) {
      ctx.fillStyle = neonDots[Math.floor(rng() * neonDots.length)];
      ctx.fillRect(bx + 1, h - bh + 3, 1, 2);
      ctx.fillStyle = '#100d1c';
    }
    bx += bw + (rng() > 0.55 ? 2 : 1);
  }

  return makePixelTexture(canvas);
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

  return makePixelTexture(canvas, 1, 14);
}

/**
 * Procedural pixel-art ultra-modern glass-curtain-wall facade with multi-neon accents (16x32).
 */
function createGlassMonolithTexture(
  seed: number,
  frameHex: string,
  glassHex: string,
  primaryNeonHex: string,
  secondaryNeonHex: string,
): THREE.CanvasTexture {
  const w = 16;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(seed);

  ctx.fillStyle = frameHex;
  ctx.fillRect(0, 0, w, h);

  // Vertical glass curtain bays
  for (let x = 2; x < w - 2; x += 3) {
    ctx.fillStyle = glassHex;
    ctx.fillRect(x, 1, 2, h - 2);
  }

  // Floor spandrels
  for (let y = 0; y < h; y += 5) {
    ctx.fillStyle = '#110e1c';
    ctx.fillRect(0, y, w, 1);
  }

  // Shattered black glass voids + occasional surviving colored neon interior bars
  for (let y = 1; y < h - 1; y += 5) {
    for (let x = 2; x < w - 2; x += 3) {
      const roll = rng();
      if (roll < 0.36) {
        ctx.fillStyle = '#090710';
        ctx.fillRect(x, y, 2, 4);
      } else if (roll < 0.46) {
        ctx.fillStyle = roll < 0.41 ? primaryNeonHex : secondaryNeonHex;
        ctx.fillRect(x, y + 2, 2, 1);
      }
    }
  }

  // Architectural vertical neon edge strip (partially broken)
  ctx.fillStyle = primaryNeonHex;
  for (let y = 2; y < h - 2; y++) {
    if (rng() > 0.38) {
      ctx.fillRect(1, y, 1, 1);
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
 * Builds one spacious, open-horizon scrolling chunk of an ultra-modern ruined megacity:
 * - Buildings set well back from the elevated expressway (x = ±16..26) with wide spacing so the sky breathes
 * - Multi-neon accent strips & holo-billboards (Cyan, Violet, Magenta, Mint, Coral)
 * - Sparse high overhead skybridges / severed futuristic viaduct spans
 * - Panoramic far arcology silhouettes (x = ±36..56)
 */
function createSpaciousUltraModernCityChunk(
  chunkLength: number,
  seed: number,
  facadeMats: readonly THREE.MeshBasicMaterial[],
  roofMat: THREE.MeshBasicMaterial,
  spireMat: THREE.MeshBasicMaterial,
  beaconMats: readonly THREE.MeshBasicMaterial[],
  bridgeMat: THREE.MeshBasicMaterial,
  bridgeGlowMats: readonly THREE.MeshBasicMaterial[],
  holoMats: readonly THREE.MeshBasicMaterial[],
  arcologyMat: THREE.MeshBasicMaterial,
): { group: THREE.Group; geometries: THREE.BufferGeometry[]; holoMeshes: THREE.Mesh[] } {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const holoMeshes: THREE.Mesh[] = [];
  const rng = createRng(seed);

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const holoGeo = new THREE.PlaneGeometry(4.4, 2.2);
  geometries.push(unitBoxGeo, holoGeo);

  for (const side of [-1, 1] as const) {
    // Mid-distance ruined towers set comfortably back from the expressway for wide open framing
    let zCursor = -chunkLength / 2 + 5;
    while (zCursor < chunkLength / 2 - 6) {
      const bw = 5.0 + rng() * 4.2;
      const bd = 5.6 + rng() * 5.0;
      const podiumH = 4.0 + rng() * 3.5;
      const towerH = 7.5 + rng() * 14.5;

      const facadeMat = facadeMats[Math.floor(rng() * facadeMats.length)];
      // Generous setback: inner wall sits at x = ±15.5..±20.5 (never crowding the road edges!)
      const xPos = side * (16.0 + bw / 2 + rng() * 5.0);
      const zPos = zCursor + bd / 2;

      // Tier 1: Podium base
      const podium = new THREE.Mesh(unitBoxGeo, [
        facadeMat,
        facadeMat,
        roofMat,
        roofMat,
        facadeMat,
        facadeMat,
      ]);
      podium.scale.set(bw, podiumH, bd);
      podium.position.set(xPos, podiumH / 2 - 1.5, zPos);
      group.add(podium);

      // Tier 2: Slender glass curtain-wall spire
      const upperW = bw * (0.68 + rng() * 0.2);
      const upperD = bd * (0.7 + rng() * 0.2);
      const tower = new THREE.Mesh(unitBoxGeo, [
        facadeMat,
        facadeMat,
        roofMat,
        roofMat,
        facadeMat,
        facadeMat,
      ]);
      tower.scale.set(upperW, towerH, upperD);
      tower.position.set(xPos + side * 0.4, podiumH - 1.5 + towerH / 2, zPos);
      group.add(tower);

      const topY = podiumH - 1.5 + towerH;

      // Tier 3: Fractured upper setback + needle spire with colored rooftop warning beacon
      if (rng() > 0.3) {
        const crownW = upperW * 0.52;
        const crownH = 2.0 + rng() * 3.8;
        const crownD = upperD * 0.56;
        const crown = new THREE.Mesh(unitBoxGeo, roofMat);
        crown.scale.set(crownW, crownH, crownD);
        crown.position.set(xPos + side * 0.4, topY + crownH / 2, zPos);
        group.add(crown);

        if (rng() > 0.35) {
          const spire = new THREE.Mesh(unitBoxGeo, spireMat);
          const sH = 3.2 + rng() * 5.5;
          spire.scale.set(0.18, sH, 0.18);
          spire.position.set(crown.position.x, topY + crownH + sH / 2, zPos);
          group.add(spire);

          // Tiny glowing neon rooftop aviation beacon
          const beacon = new THREE.Mesh(
            unitBoxGeo,
            beaconMats[Math.floor(rng() * beaconMats.length)],
          );
          beacon.scale.set(0.42, 0.42, 0.42);
          beacon.position.set(crown.position.x, topY + crownH + sH + 0.2, zPos);
          group.add(beacon);
        }
      }

      // Floating multi-neon glitching holo-billboards hovering beside towers (well clear of road)
      if (rng() > 0.52) {
        const hMat = holoMats[Math.floor(rng() * holoMats.length)];
        const holo = new THREE.Mesh(holoGeo, hMat);
        holo.position.set(xPos - side * (bw / 2 + 1.4), 5.5 + rng() * 6.0, zPos);
        holo.rotation.y = side * -0.45;
        group.add(holo);
        holoMeshes.push(holo);
      }

      // Wide airy gaps between buildings so distant skyline & neon dusk sky stay visible
      zCursor += bd + 6.5 + rng() * 7.5;
    }

    // Colossal far background arcology monoliths (pushed wide to x = ±34..54 for panoramic depth)
    for (let i = 0; i < 5; i++) {
      const bw = 8 + rng() * 8;
      const bd = 9 + rng() * 8;
      const bh = 24 + rng() * 30;
      const arcology = new THREE.Mesh(unitBoxGeo, arcologyMat);
      arcology.scale.set(bw, bh, bd);
      const ax = side * (34 + rng() * 18);
      const az = -chunkLength / 2 + (i + 0.5) * (chunkLength / 5) + (rng() - 0.5) * 5;
      arcology.position.set(ax, bh / 2 - 2, az);
      group.add(arcology);

      const peak = new THREE.Mesh(unitBoxGeo, arcologyMat);
      peak.scale.set(bw * 0.42, 8 + rng() * 9, bd * 0.42);
      peak.position.set(ax, bh - 2 + peak.scale.y / 2, az);
      group.add(peak);
    }
  }

  // Sparse high overhead skybridge / severed viaduct span (1 per chunk, high up at y = 16.5 for openness)
  const bz = 0;
  const by = 16.5;
  const isBroken = seed % 2 === 0;
  const glowMat = bridgeGlowMats[seed % bridgeGlowMats.length];

  if (isBroken) {
    // Wide severed futuristic skywalk arms extending from the distant flanking towers
    const leftSpan = new THREE.Mesh(unitBoxGeo, bridgeMat);
    leftSpan.scale.set(12.5, 1.35, 2.8);
    leftSpan.position.set(-12.2, by, bz);
    leftSpan.rotation.z = -0.055;

    const leftStrip = new THREE.Mesh(unitBoxGeo, glowMat);
    leftStrip.scale.set(12.5, 0.18, 2.9);
    leftStrip.position.set(-12.2, by - 0.62, bz);
    leftStrip.rotation.z = -0.055;

    const rightSpan = new THREE.Mesh(unitBoxGeo, bridgeMat);
    rightSpan.scale.set(11.0, 1.35, 2.8);
    rightSpan.position.set(13.0, by + 0.35, bz);
    rightSpan.rotation.z = 0.045;

    const rightStrip = new THREE.Mesh(unitBoxGeo, glowMat);
    rightStrip.scale.set(11.0, 0.18, 2.9);
    rightStrip.position.set(13.0, by - 0.25, bz);
    rightStrip.rotation.z = 0.045;

    group.add(leftSpan, leftStrip, rightSpan, rightStrip);
  } else {
    const span = new THREE.Mesh(unitBoxGeo, bridgeMat);
    span.scale.set(36, 1.4, 2.8);
    span.position.set(0, by, bz);

    const glowRail = new THREE.Mesh(unitBoxGeo, glowMat);
    glowRail.scale.set(36, 0.18, 2.9);
    glowRail.position.set(0, by - 0.65, bz);

    group.add(span, glowRail);
  }

  return { group, geometries, holoMeshes };
}

export function RoadStageCanvas({ chords, bpm, stateRef }: RoadStageCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Scene & Deep Twilight Violet-Indigo Mist
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0b18);
    scene.fog = new THREE.FogExp2(0x1c1433, 0.0095);

    // Wide, open elevated-expressway perspective framing
    const baseCamY = 5.1;
    const baseCamZ = 12.4;
    const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 240);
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

    renderer.setClearColor(0x0d0b18, 1);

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

    // 1. Pixel-Art Multi-Hue Twilight Sky Backdrop & Fractured Eclipse Orb
    const skyTex = createUltraModernSkyTexture();
    const skyGeo = new THREE.PlaneGeometry(230, 115);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      fog: false,
      depthWrite: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.position.set(0, 34, -122);
    scene.add(skyMesh);
    disposables.push(skyTex, skyGeo, skyMat);

    // 2. Multi-Neon Floating Ash / Energy Motes (Cyan, Violet, Pink, Mint)
    const moteCount = 240;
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
      motePositions[i * 3] = (moteRng() - 0.5) * 110;
      motePositions[i * 3 + 1] = 2 + moteRng() * 38;
      motePositions[i * 3 + 2] = -5 - moteRng() * 110;
      const c = paletteCols[Math.floor(moteRng() * paletteCols.length)];
      moteColors[i * 3] = c.r;
      moteColors[i * 3 + 1] = c.g;
      moteColors[i * 3 + 2] = c.b;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
    const moteMat = new THREE.PointsMaterial({
      size: 0.46,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      fog: true,
    });
    const motePoints = new THREE.Points(moteGeo, moteMat);
    scene.add(motePoints);
    disposables.push(moteGeo, moteMat);

    // 3. Recessed Lower Megacity Deck (below the elevated expressway for open viaduct depth)
    const groundGeo = new THREE.PlaneGeometry(200, 190);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshBasicMaterial({ color: 0x0d0a17 });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(0, -1.6, -55);
    scene.add(groundMesh);
    disposables.push(groundGeo, groundMat);

    // 4. Cracked Ultra-Modern Elevated Maglev Expressway Deck
    const roadWidth = 11.4;
    const roadLength = 154;
    const roadTex = createCrackedMaglevRoadTexture();
    const roadGeo = new THREE.PlaneGeometry(roadWidth, roadLength);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshBasicMaterial({ map: roadTex });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.position.set(0, 0, -52);
    scene.add(roadMesh);
    disposables.push(roadTex, roadGeo, roadMat);

    // Viaduct Under-Deck Side Beams + Dual-Neon Energy Conduits (Left: Cyber Cyan, Right: Neon Magenta)
    const barrierGeo = new THREE.BoxGeometry(0.52, 0.55, roadLength);
    const barrierMat = new THREE.MeshBasicMaterial({ color: 0x221c33 });
    const conduitGeo = new THREE.BoxGeometry(0.22, 0.14, roadLength);
    const leftTrimMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const rightTrimMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });

    const leftBarrier = new THREE.Mesh(barrierGeo, barrierMat);
    leftBarrier.position.set(-roadWidth / 2 - 0.24, 0.24, -52);
    const rightBarrier = new THREE.Mesh(barrierGeo, barrierMat);
    rightBarrier.position.set(roadWidth / 2 + 0.24, 0.24, -52);

    const leftTrim = new THREE.Mesh(conduitGeo, leftTrimMat);
    leftTrim.position.set(-roadWidth / 2 - 0.24, 0.56, -52);
    const rightTrim = new THREE.Mesh(conduitGeo, rightTrimMat);
    rightTrim.position.set(roadWidth / 2 + 0.24, 0.56, -52);

    scene.add(leftBarrier, rightBarrier, leftTrim, rightTrim);
    disposables.push(barrierGeo, barrierMat, conduitGeo, leftTrimMat, rightTrimMat);

    // 5. Spacious Scrolling Ultra-Modern Ruined Megacity Chunks (Multi-Neon Facades & Billboards)
    const facadeTexA = createGlassMonolithTexture(111, '#181426', '#211c36', '#22d3ee', '#a78bfa');
    const facadeTexB = createGlassMonolithTexture(222, '#1b152a', '#281e3d', '#f472b6', '#c4b5fd');
    const facadeTexC = createGlassMonolithTexture(333, '#151624', '#1d2236', '#34d399', '#22d3ee');
    const facadeTexD = createGlassMonolithTexture(444, '#1b1624', '#261f33', '#fb923c', '#f472b6');
    const facadeMats = [
      new THREE.MeshBasicMaterial({ map: facadeTexA }),
      new THREE.MeshBasicMaterial({ map: facadeTexB }),
      new THREE.MeshBasicMaterial({ map: facadeTexC }),
      new THREE.MeshBasicMaterial({ map: facadeTexD }),
    ];
    const roofMat = new THREE.MeshBasicMaterial({ color: 0x120f1e });
    const spireMat = new THREE.MeshBasicMaterial({ color: 0x453a66 });
    const beaconMats = [
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      new THREE.MeshBasicMaterial({ color: 0xf472b6 }),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      new THREE.MeshBasicMaterial({ color: 0xfb923c }),
    ];
    const bridgeMat = new THREE.MeshBasicMaterial({ color: 0x1c172e });
    const bridgeGlowMats = [
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      new THREE.MeshBasicMaterial({ color: 0xa78bfa }),
    ];
    const arcologyMat = new THREE.MeshBasicMaterial({ color: 0x130f24 });

    const holoTexA = createHoloBillboardTexture(44, '#22d3ee', '#a78bfa');
    const holoTexB = createHoloBillboardTexture(88, '#f472b6', '#fb923c');
    const holoTexC = createHoloBillboardTexture(132, '#34d399', '#22d3ee');
    const holoTexD = createHoloBillboardTexture(176, '#a78bfa', '#f472b6');
    const holoMats = [
      new THREE.MeshBasicMaterial({
        map: holoTexA,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshBasicMaterial({
        map: holoTexB,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshBasicMaterial({
        map: holoTexC,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
      }),
      new THREE.MeshBasicMaterial({
        map: holoTexD,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }),
    ];

    disposables.push(
      facadeTexA,
      facadeTexB,
      facadeTexC,
      facadeTexD,
      ...facadeMats,
      roofMat,
      spireMat,
      ...beaconMats,
      bridgeMat,
      ...bridgeGlowMats,
      arcologyMat,
      holoTexA,
      holoTexB,
      holoTexC,
      holoTexD,
      ...holoMats,
    );

    const cityChunkLength = 104;
    const cityA = createSpaciousUltraModernCityChunk(
      cityChunkLength,
      502,
      facadeMats,
      roofMat,
      spireMat,
      beaconMats,
      bridgeMat,
      bridgeGlowMats,
      holoMats,
      arcologyMat,
    );
    const cityB = createSpaciousUltraModernCityChunk(
      cityChunkLength,
      907,
      facadeMats,
      roofMat,
      spireMat,
      beaconMats,
      bridgeMat,
      bridgeGlowMats,
      holoMats,
      arcologyMat,
    );
    cityA.group.position.z = -36;
    cityB.group.position.z = -36 - cityChunkLength;
    scene.add(cityA.group, cityB.group);
    disposables.push(...cityA.geometries, ...cityB.geometries);

    const allHolos = [...cityA.holoMeshes, ...cityB.holoMeshes];

    // 6. BPM Pulse Telemetry Crossbars & Sleek Dual-Neon Cantilevered Light Pylons
    const safeBpm = bpm > 40 ? bpm : 100;
    const beatSpacing = (60 / safeBpm) * ROAD_SPEED;
    const beatBarCount = Math.ceil(125 / beatSpacing) + 2;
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

    // Sleek Slim Futuristic Light Pylons (spaced cleanly with Left Cyan & Right Magenta LEDs)
    const pylonSpacing = 18;
    const pylonCount = 7;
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

        const isWorking = (i + (side === 1 ? 1 : 0)) % 4 !== 0;
        const activeMat = side === -1 ? ledCyanMat : ledMagentaMat;
        const led = new THREE.Mesh(ledBarGeo, isWorking ? activeMat : ledDeadMat);
        led.position.set(-side * 0.72, 4.12, 0);

        unit.add(post, visor, led);
        unit.position.set(side * (roadWidth / 2 + 1.35), 0, 0);
        if (i % 4 === 2) {
          unit.rotation.z = side * 0.06;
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

      roadTex.offset.y = (travelDist / (roadLength / 14)) % 1;

      const cOffset = ((travelDist % cityChunkLength) + cityChunkLength) % cityChunkLength;
      cityA.group.position.z = -36 + cOffset;
      cityB.group.position.z = -36 - cityChunkLength + cOffset;

      const beatOffset = ((travelDist % beatSpacing) + beatSpacing) % beatSpacing;
      for (let i = 0; i < beatBars.length; i++) {
        beatBars[i].position.z = DESPAWN_Z - i * beatSpacing + beatOffset;
      }

      const pylonTotal = pylonCount * pylonSpacing;
      const pylonOffset = ((travelDist % pylonTotal) + pylonTotal) % pylonTotal;
      for (let i = 0; i < pylonPairs.length; i++) {
        let pz = DESPAWN_Z - i * pylonSpacing + pylonOffset;
        if (pz > DESPAWN_Z + 5) pz -= pylonTotal;
        pylonPairs[i].position.z = pz;
      }

      const holoTick = Math.floor(nowMs / 180);
      for (let i = 0; i < allHolos.length; i++) {
        allHolos[i].visible = (holoTick + i * 7) % 19 !== 0;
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
