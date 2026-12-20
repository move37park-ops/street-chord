import type { Song } from '@/types/song';
import hypeBoy from './hype-boy.json';
import blueming from './blueming.json';
import loveDive from './love-dive.json';
import timeOfOurLife from './time-of-our-life.json';
import apt from './apt.json';
import supernova from './supernova.json';
import magnetic from './magnetic.json';
import tbh from './tbh.json';
import ditto from './ditto.json';
import youWereBeautiful from './you-were-beautiful.json';
import dynamite from './dynamite.json';
import toX from './to-x.json';
import loveWinsAll from './love-wins-all.json';
import whiplash from './whiplash.json';
import antifragile from './antifragile.json';
import springDay from './spring-day.json';
import dduDuDduDu from './ddu-du-ddu-du.json';
import idol from './idol.json';

export const BUILTIN_SONGS: readonly Song[] = [
  hypeBoy as Song,
  blueming as Song,
  loveDive as Song,
  timeOfOurLife as Song,
  apt as Song,
  supernova as Song,
  magnetic as Song,
  tbh as Song,
  ditto as Song,
  youWereBeautiful as Song,
  dynamite as Song,
  toX as Song,
  loveWinsAll as Song,
  whiplash as Song,
  antifragile as Song,
  springDay as Song,
  dduDuDduDu as Song,
  idol as Song,
];

export function getBuiltinSongById(id: string): Song | undefined {
  return BUILTIN_SONGS.find((song) => song.id === id);
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        (parts[0] === 'embed' || parts[0] === 'shorts') &&
        parts[1] &&
        /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatTimestampMs(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
}
