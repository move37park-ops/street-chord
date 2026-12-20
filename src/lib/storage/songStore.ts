import { BUILTIN_SONGS } from '@/data/songs';
import type { GameResultSummary } from '@/types/game';
import type { Song, SongBestRecord } from '@/types/song';

const CUSTOM_SONGS_KEY = 'streetchord:custom-songs:v1';
const BEST_RECORDS_KEY = 'streetchord:best-records:v1';

const SERVER_SONGS_SNAPSHOT: readonly Song[] = BUILTIN_SONGS;
const SERVER_BEST_RECORDS_SNAPSHOT: Readonly<Record<string, SongBestRecord>> = Object.freeze({});

const storeListeners = new Set<() => void>();
let cachedAllSongs: readonly Song[] | null = null;
let cachedBestRecords: Readonly<Record<string, SongBestRecord>> | null = null;

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function emitStoreChange(): void {
  cachedAllSongs = null;
  cachedBestRecords = null;
  storeListeners.forEach((listener) => listener());
}

export function subscribeSongStore(listener: () => void): () => void {
  storeListeners.add(listener);
  if (typeof window !== 'undefined') {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CUSTOM_SONGS_KEY || e.key === BEST_RECORDS_KEY) {
        cachedAllSongs = null;
        cachedBestRecords = null;
        listener();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      storeListeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  }
  return () => {
    storeListeners.delete(listener);
  };
}

export function loadCustomSongs(): Song[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_SONGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((song: Song) => ({ ...song, isLocalCustom: true }));
  } catch {
    return [];
  }
}

export function saveCustomSong(song: Song): void {
  if (!isBrowser()) return;
  const existing = loadCustomSongs();
  const normalized: Song = {
    ...song,
    isLocalCustom: true,
    chords: [...song.chords].sort((a, b) => a.time - b.time),
  };
  const next = existing.filter((s) => s.id !== normalized.id);
  next.unshift(normalized);
  try {
    window.localStorage.setItem(CUSTOM_SONGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota failures
  }
  emitStoreChange();
}

export function deleteCustomSong(songId: string): void {
  if (!isBrowser()) return;
  const existing = loadCustomSongs();
  const next = existing.filter((s) => s.id !== songId);
  try {
    window.localStorage.setItem(CUSTOM_SONGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  emitStoreChange();
}

export function getAllSongsClient(): Song[] {
  const customs = loadCustomSongs();
  const customIds = new Set(customs.map((s) => s.id));
  const builtins = BUILTIN_SONGS.filter((s) => !customIds.has(s.id));
  return [...customs, ...builtins];
}

export function getSongsClientSnapshot(): readonly Song[] {
  if (!isBrowser()) return SERVER_SONGS_SNAPSHOT;
  if (!cachedAllSongs) {
    cachedAllSongs = getAllSongsClient();
  }
  return cachedAllSongs;
}

export function getSongsServerSnapshot(): readonly Song[] {
  return SERVER_SONGS_SNAPSHOT;
}

export function getSongByIdClient(songId: string): Song | undefined {
  return getSongsClientSnapshot().find((s) => s.id === songId);
}

export function loadAllBestRecords(): Record<string, SongBestRecord> {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(BEST_RECORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SongBestRecord>) : {};
  } catch {
    return {};
  }
}

export function getBestRecordsClientSnapshot(): Readonly<Record<string, SongBestRecord>> {
  if (!isBrowser()) return SERVER_BEST_RECORDS_SNAPSHOT;
  if (!cachedBestRecords) {
    cachedBestRecords = loadAllBestRecords();
  }
  return cachedBestRecords;
}

export function getBestRecordsServerSnapshot(): Readonly<Record<string, SongBestRecord>> {
  return SERVER_BEST_RECORDS_SNAPSHOT;
}

export function getBestRecord(songId: string): SongBestRecord | null {
  return getBestRecordsClientSnapshot()[songId] ?? null;
}

export function saveRunResultIfBest(summary: GameResultSummary): SongBestRecord {
  const records = loadAllBestRecords();
  const prev = records[summary.songId];
  const candidate: SongBestRecord = {
    songId: summary.songId,
    bestScore: summary.score,
    bestChordAccuracy: Math.round(summary.chordAccuracy * 10) / 10,
    bestTimingAccuracy: Math.round(summary.timingAccuracy * 10) / 10,
    maxCombo: summary.maxCombo,
    rank: summary.rank,
    playedAt: new Date().toISOString(),
  };

  if (!prev || candidate.bestScore >= prev.bestScore) {
    records[summary.songId] = candidate;
    if (isBrowser()) {
      try {
        window.localStorage.setItem(BEST_RECORDS_KEY, JSON.stringify(records));
      } catch {
        // Ignore storage errors
      }
    }
    emitStoreChange();
    return candidate;
  }
  return prev;
}
