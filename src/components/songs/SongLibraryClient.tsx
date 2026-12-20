'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Plus, Play, Search, Trash2, Trophy } from 'lucide-react';
import { formatDuration, getYouTubeThumbnailUrl } from '@/data/songs';
import {
  deleteCustomSong,
  getBestRecordsClientSnapshot,
  getBestRecordsServerSnapshot,
  getSongsClientSnapshot,
  getSongsServerSnapshot,
  subscribeSongStore,
} from '@/lib/storage/songStore';
import type { DifficultyLevel } from '@/types/song';

const DIFFICULTIES: ReadonlyArray<'ALL' | DifficultyLevel> = ['ALL', 'EASY', 'NORMAL', 'HARD'];

const DIFFICULTY_STYLES: Record<DifficultyLevel, string> = {
  EASY: 'bg-[#110e1a]/90 text-emerald-300 border-emerald-400/80',
  NORMAL: 'bg-[#110e1a]/90 text-cyan-300 border-cyan-400/80',
  HARD: 'bg-[#110e1a]/90 text-pink-300 border-pink-400/80',
};

export function SongLibraryClient() {
  const songs = useSyncExternalStore(
    subscribeSongStore,
    getSongsClientSnapshot,
    getSongsServerSnapshot,
  );
  const bestRecords = useSyncExternalStore(
    subscribeSongStore,
    getBestRecordsClientSnapshot,
    getBestRecordsServerSnapshot,
  );
  const [query, setQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | DifficultyLevel>('ALL');
  const [genreFilter, setGenreFilter] = useState<string>('ALL');

  const genres = useMemo(() => {
    const set = new Set<string>();
    songs.forEach((s) => set.add(s.genre));
    return ['ALL', ...Array.from(set)];
  }, [songs]);

  const filteredSongs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songs.filter((song) => {
      if (difficultyFilter !== 'ALL' && song.difficulty !== difficultyFilter) return false;
      if (genreFilter !== 'ALL' && song.genre !== genreFilter) return false;
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.genre.toLowerCase().includes(q) ||
        song.musicalKey.toLowerCase().includes(q)
      );
    });
  }, [songs, query, difficultyFilter, genreFilter]);

  const handleDeleteLocalSong = (songId: string) => {
    deleteCustomSong(songId);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-wider text-violet-300">
            TRACK ARCHIVE // LIBRARY
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-[#ebe7f5]">곡 라이브러리</h1>
          <p className="mt-1.5 text-sm text-[#9990ad]">
            코드 진행과 타이밍이 매핑된 StreetChord 지원 곡 목록입니다. 원하는 곡을 선택해 연주하세요.
          </p>
        </div>

        <Link
          href="/editor"
          className="pixel-btn inline-flex items-center gap-2 bg-pink-500/20 px-4 py-2.5 text-sm font-bold text-pink-200 hover:bg-pink-500/30"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>새 곡 코드 매핑하기</span>
        </Link>
      </div>

      {/* Filter Toolbar */}
      <div className="pixel-panel mt-6 flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-md">
          <label htmlFor="song-search" className="visually-hidden">
            곡 제목 또는 아티스트 검색
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9990ad]"
            aria-hidden="true"
          />
          <input
            id="song-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="곡 제목, 아티스트, 키(Key) 검색..."
            className="w-full border-2 border-[#3f3657] bg-[#110e1a] py-2 pl-9 pr-3 text-sm text-[#ebe7f5] placeholder:text-[#6f6685] focus:border-violet-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 border-2 border-[#352c4b] bg-[#110e1a] p-1">
            {DIFFICULTIES.map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={difficultyFilter === level}
                onClick={() => setDifficultyFilter(level)}
                className={`font-display px-3 py-1.5 text-xs font-bold transition-colors ${
                  difficultyFilter === level
                    ? 'bg-violet-400 text-[#0d0b14]'
                    : 'text-[#a59cb8] hover:text-white'
                }`}
              >
                {level === 'ALL' ? '전체 난이도' : level}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="genre-filter" className="visually-hidden">
              장르 필터
            </label>
            <select
              id="genre-filter"
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="border-2 border-[#3f3657] bg-[#110e1a] px-3 py-2 text-xs font-bold text-[#ebe7f5]"
            >
              {genres.map((g) => (
                <option key={g} value={g}>
                  {g === 'ALL' ? '모든 장르' : g}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <p className="mt-4 text-xs text-[#9990ad]" aria-live="polite">
        총 {filteredSongs.length}곡 표시 중
      </p>

      {filteredSongs.length === 0 ? (
        <div className="pixel-panel-dark mt-6 p-12 text-center">
          <p className="text-sm text-[#c5bdd6]">조건에 맞는 곡이 없습니다.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setDifficultyFilter('ALL');
              setGenreFilter('ALL');
            }}
            className="pixel-btn mt-4 bg-[#1f1a2e] px-4 py-2 text-xs font-bold text-violet-300"
          >
            필터 초기화
          </button>
        </div>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSongs.map((song) => {
            const best = bestRecords[song.id];
            const uniqueChords = Array.from(new Set(song.chords.map((c) => c.chord))).slice(0, 6);

            return (
              <article
                key={song.id}
                className="pixel-panel group flex flex-col overflow-hidden transition-transform hover:-translate-y-0.5"
              >
                <div className="relative aspect-video w-full overflow-hidden border-b-2 border-[#332b47] bg-[#0b0912]">
                  <Image
                    src={getYouTubeThumbnailUrl(song.youtubeVideoId)}
                    alt={`${song.title} - ${song.artist} 뮤직비디오 썸네일`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover saturate-80 transition-transform duration-300 group-hover:scale-105 group-hover:saturate-100"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0d0b14] via-transparent to-transparent" />

                  <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                    <span
                      className={`font-display border-2 px-2 py-0.5 text-[10px] font-bold ${DIFFICULTY_STYLES[song.difficulty]}`}
                    >
                      {song.difficulty}
                    </span>
                    {song.isLocalCustom ? (
                      <span className="font-display border-2 border-purple-400 bg-[#110e1a]/90 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                        LOCAL
                      </span>
                    ) : null}
                  </div>

                  <span className="font-mono-code absolute bottom-2 right-2 border border-[#42385c] bg-[#0d0b14]/90 px-2 py-0.5 text-xs text-[#ebe7f5]">
                    {formatDuration(song.durationSec)}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-violet-300">
                        {song.genre}
                      </p>
                      <h2 className="font-display mt-0.5 text-lg font-bold text-[#ebe7f5]">
                        {song.title}
                      </h2>
                      <p className="text-sm text-[#9990ad]">{song.artist}</p>
                    </div>

                    {best ? (
                      <div className="flex flex-col items-end border-2 border-violet-400/50 bg-violet-500/15 px-2.5 py-1">
                        <span className="font-display flex items-center gap-1 text-[10px] font-bold text-violet-200">
                          <Trophy className="h-3 w-3" aria-hidden="true" />
                          RANK {best.rank}
                        </span>
                        <span className="font-mono-code text-xs font-bold text-[#ebe7f5]">
                          {best.bestScore.toLocaleString()}
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="font-mono-code mt-3 flex flex-wrap items-center gap-2 text-xs text-[#9990ad]">
                    <span>{song.bpm} BPM</span>
                    <span>·</span>
                    <span>{song.musicalKey}</span>
                    <span>·</span>
                    <span>총 {song.chords.length}코드</span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {uniqueChords.map((ch) => (
                      <span
                        key={ch}
                        className="font-mono-code border border-[#3a3152] bg-[#110e1a] px-2 py-0.5 text-[11px] font-bold text-[#c5bdd6]"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>

                  <div className="mt-5 flex items-center gap-2 pt-2">
                    <Link
                      href={`/songs/${song.id}`}
                      className="flex-1 border-2 border-[#3f3657] bg-[#110e1a] px-3 py-2 text-center text-xs font-bold text-[#c5bdd6] transition-colors hover:border-violet-400 hover:text-white"
                    >
                      곡 상세 정보
                    </Link>
                    <Link
                      href={`/play/${song.id}`}
                      className="pixel-btn inline-flex flex-1 items-center justify-center gap-1.5 bg-cyan-400 px-3 py-2 text-xs font-bold text-[#0d0b14] hover:bg-cyan-300"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>연주 시작</span>
                    </Link>
                    {song.isLocalCustom ? (
                      <button
                        type="button"
                        aria-label={`${song.title} 로컬 곡 삭제`}
                        onClick={() => handleDeleteLocalSong(song.id)}
                        className="border-2 border-rose-500/50 bg-rose-500/15 p-2 text-rose-300 hover:bg-rose-500/25"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
