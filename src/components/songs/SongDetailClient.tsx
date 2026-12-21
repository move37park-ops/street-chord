'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Gauge,
  Keyboard,
  Music,
  Piano,
  Play,
  SlidersHorizontal,
  Trophy,
  Wrench,
} from 'lucide-react';
import { useInputContext } from '@/components/midi/InputProvider';
import { VirtualPianoBar } from '@/components/midi/VirtualPianoBar';
import { formatDuration, formatTimestampMs } from '@/data/songs';
import {
  isExactPitchClassMatch,
  parseChordSymbol,
  type ParsedChord,
} from '@/lib/music/chords';
import {
  getBestRecordsClientSnapshot,
  getBestRecordsServerSnapshot,
  getSongsClientSnapshot,
  getSongsServerSnapshot,
  subscribeSongStore,
} from '@/lib/storage/songStore';

const DIFFICULTY_STYLES = {
  EASY: 'bg-[#110e1a]/90 text-emerald-300 border-emerald-400/80',
  NORMAL: 'bg-[#110e1a]/90 text-cyan-300 border-cyan-400/80',
  HARD: 'bg-[#110e1a]/90 text-pink-300 border-pink-400/80',
} as const;

export function SongDetailClient({ songId }: { songId: string }) {
  const allSongs = useSyncExternalStore(
    subscribeSongStore,
    getSongsClientSnapshot,
    getSongsServerSnapshot,
  );
  const allBestRecords = useSyncExternalStore(
    subscribeSongStore,
    getBestRecordsClientSnapshot,
    getBestRecordsServerSnapshot,
  );

  const song = useMemo(() => allSongs.find((s) => s.id === songId), [allSongs, songId]);
  const bestRecord = song ? allBestRecords[song.id] ?? null : null;
  const [previewChordSymbol, setPreviewChordSymbol] = useState<string | null>(null);

  const {
    inputMode,
    setInputMode,
    midiStatus,
    connectMidi,
    devices,
    selectedDeviceId,
    activeNotes,
    detectedChord,
    keyboardBaseMidi,
    triggerManualNoteOn,
    triggerManualNoteOff,
  } = useInputContext();

  const uniqueParsedChords = useMemo<ParsedChord[]>(() => {
    if (!song) return [];
    const seen = new Set<string>();
    const list: ParsedChord[] = [];
    for (const ev of song.chords) {
      if (seen.has(ev.chord)) continue;
      seen.add(ev.chord);
      const parsed = parseChordSymbol(ev.chord);
      if (parsed) list.push(parsed);
    }
    return list;
  }, [song]);

  const activePreviewChord = useMemo(() => {
    if (previewChordSymbol) {
      return (
        uniqueParsedChords.find((c) => c.symbol === previewChordSymbol) ??
        uniqueParsedChords[0] ??
        null
      );
    }
    return uniqueParsedChords[0] ?? null;
  }, [previewChordSymbol, uniqueParsedChords]);

  const previewMatched = useMemo(() => {
    if (!activePreviewChord) return false;
    return isExactPitchClassMatch(activeNotes, activePreviewChord.pitchClasses);
  }, [activeNotes, activePreviewChord]);

  if (!song) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6">
        <h1 className="font-display text-2xl font-bold text-[#ebe7f5]">곡을 찾을 수 없습니다</h1>
        <p className="mt-2 text-sm text-[#9990ad]">
          요청하신 곡 ID({songId})가 라이브러리 또는 로컬 저장소에 존재하지 않습니다.
        </p>
        <Link
          href="/songs"
          className="pixel-btn mt-6 inline-flex items-center gap-2 bg-violet-400 px-5 py-2.5 text-sm font-bold text-[#0d0b14]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>곡 라이브러리로 돌아가기</span>
        </Link>
      </div>
    );
  }

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        href="/songs"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9990ad] transition-colors hover:text-violet-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>곡 라이브러리로</span>
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        {/* Left: MV Preview & Song Info */}
        <div className="lg:col-span-7">
          <div className="pixel-panel overflow-hidden">
            <div className="anomaly-stripe h-1.5 w-full" aria-hidden="true" />
            <div className="aspect-video w-full border-b-2 border-[#332b47] bg-black">
              <iframe
                title={`${song.title} - ${song.artist} YouTube 뮤직비디오 미리보기`}
                src={`https://www.youtube.com/embed/${song.youtubeVideoId}?rel=0&modestbranding=1`}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>

            <div className="p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`font-display border-2 px-2 py-0.5 text-[11px] font-bold ${DIFFICULTY_STYLES[song.difficulty]}`}
                >
                  {song.difficulty}
                </span>
                <span className="border-2 border-[#3f3657] bg-[#110e1a] px-2 py-0.5 text-xs font-bold text-[#c5bdd6]">
                  {song.genre}
                </span>
                {song.isLocalCustom ? (
                  <span className="font-display border-2 border-purple-400 bg-purple-500/15 px-2 py-0.5 text-[11px] font-bold text-purple-200">
                    LOCAL CHART
                  </span>
                ) : null}
              </div>

              <h1 className="font-display mt-3 text-2xl font-bold text-[#ebe7f5] sm:text-3xl">
                {song.title}
              </h1>
              <p className="text-sm font-medium text-[#a59cb8]">{song.artist}</p>

              {song.description ? (
                <p className="mt-3 text-sm leading-relaxed text-[#9990ad]">{song.description}</p>
              ) : null}

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="pixel-panel-dark p-3">
                  <p className="flex items-center gap-1 text-[11px] text-[#9990ad]">
                    <Gauge className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                    BPM
                  </p>
                  <p className="font-mono-code mt-1 text-base font-bold text-[#ebe7f5]">
                    {song.bpm}
                  </p>
                </div>
                <div className="pixel-panel-dark p-3">
                  <p className="flex items-center gap-1 text-[11px] text-[#9990ad]">
                    <Music className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
                    Key
                  </p>
                  <p className="font-mono-code mt-1 text-base font-bold text-[#ebe7f5]">
                    {song.musicalKey}
                  </p>
                </div>
                <div className="pixel-panel-dark p-3">
                  <p className="flex items-center gap-1 text-[11px] text-[#9990ad]">
                    <Clock className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    영상 길이
                  </p>
                  <p className="font-mono-code mt-1 text-base font-bold text-[#ebe7f5]">
                    {formatDuration(song.durationSec)}
                  </p>
                </div>
                <div className="pixel-panel-dark p-3">
                  <p className="text-[11px] text-[#9990ad]">매핑된 코드</p>
                  <p className="font-mono-code mt-1 text-base font-bold text-[#ebe7f5]">
                    {song.chords.length}개
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Launch Panel + Best Score + MIDI Quick Check */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <div className="pixel-panel-violet overflow-hidden">
            <div className="anomaly-stripe h-1.5 w-full" aria-hidden="true" />
            <div className="p-5">
              <h2 className="font-display text-lg font-bold text-[#ebe7f5]">플레이 준비</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#a59cb8]">
                MIDI 키보드를 연결한 뒤, 다가오는 코드가 판정선에 도달하면 구성음을 연주하세요.
              </p>
              <p className="font-mono-code mt-1 text-[11px] text-[#9990ad]">
                PERFECT ±120ms · GOOD ±260ms · 옥타브·전위 무관
              </p>

              <div className="mt-4 flex flex-col gap-2.5">
                <Link
                  href={`/play/${song.id}`}
                  className="pixel-btn inline-flex w-full items-center justify-center gap-2 bg-cyan-400 px-5 py-3.5 text-sm font-bold text-[#0d0b14] hover:bg-cyan-300"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>플레이 시작</span>
                </Link>

                <Link
                  href={`/editor?songId=${encodeURIComponent(song.id)}`}
                  className="inline-flex w-full items-center justify-center gap-2 border-2 border-[#3f3657] bg-[#110e1a] px-4 py-2.5 text-xs font-bold text-[#c5bdd6] transition-colors hover:border-pink-400 hover:text-white"
                >
                  <Wrench className="h-3.5 w-3.5 text-pink-400" aria-hidden="true" />
                  <span>코드 타임라인 편집</span>
                </Link>
              </div>

              {bestRecord ? (
                <div className="mt-4 flex items-center justify-between border-2 border-violet-400/50 bg-violet-500/15 p-3">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="h-5 w-5 text-violet-300" aria-hidden="true" />
                    <div>
                      <p className="font-display text-xs font-bold text-violet-200">
                        최고 기록 · RANK {bestRecord.rank}
                      </p>
                      <p className="font-mono-code text-xs text-[#c5bdd6]">
                        코드 정확도 {bestRecord.bestChordAccuracy}% · 최대 콤보 {bestRecord.maxCombo}
                      </p>
                    </div>
                  </div>
                  <span className="font-display text-lg font-bold text-[#ebe7f5]">
                    {bestRecord.bestScore.toLocaleString()}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="pixel-panel p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#ebe7f5]">MIDI 연결 상태</h2>
              <Link
                href="/midi-setup"
                className="inline-flex items-center gap-1 text-xs font-bold text-violet-300 hover:text-violet-200"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>MIDI 연결 및 설정</span>
              </Link>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void connectMidi()}
                className="inline-flex items-center gap-1.5 border-2 border-teal-400/60 bg-teal-400/15 px-3 py-1.5 text-xs font-bold text-teal-200 hover:bg-teal-400/25"
              >
                <Piano className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {midiStatus === 'connected' && selectedDevice
                    ? `MIDI 연결됨: ${selectedDevice.name}`
                    : 'MIDI 키보드 연결하기'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={inputMode === 'keyboard'}
                onClick={() => setInputMode(inputMode === 'keyboard' ? 'midi' : 'keyboard')}
                className={`inline-flex items-center gap-1.5 border-2 px-3 py-1.5 text-xs font-bold transition-colors ${
                  inputMode === 'keyboard'
                    ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                    : 'border-[#3f3657] bg-[#110e1a] text-[#a59cb8] hover:text-white'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>PC 키보드 {inputMode === 'keyboard' ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9990ad]">코드 미리 연습하기 (클릭해서 구성음 확인)</span>
                <span className="font-mono-code font-bold text-teal-300">
                  인식됨: {detectedChord ? detectedChord.symbol : '—'}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {uniqueParsedChords.map((parsed) => {
                  const selected = activePreviewChord?.symbol === parsed.symbol;
                  return (
                    <button
                      key={parsed.symbol}
                      type="button"
                      onClick={() => setPreviewChordSymbol(parsed.symbol)}
                      className={`font-mono-code border-2 px-2.5 py-1 text-xs font-bold transition-colors ${
                        selected
                          ? 'border-violet-400 bg-violet-500/25 text-violet-100'
                          : 'border-[#3a3152] bg-[#110e1a] text-[#c5bdd6] hover:border-[#5b4d7d]'
                      }`}
                    >
                      {parsed.symbol}
                    </button>
                  );
                })}
              </div>

              {activePreviewChord ? (
                <div className="mt-3 flex items-center justify-between border-2 border-[#352c4b] bg-[#110e1a] px-3 py-2 text-xs">
                  <div>
                    <span className="font-mono-code font-bold text-violet-300">
                      {activePreviewChord.symbol}
                    </span>
                    <span className="font-mono-code ml-2 text-[#9990ad]">
                      구성음: {activePreviewChord.noteNames.join(' · ')}
                    </span>
                  </div>
                  {previewMatched ? (
                    <span className="inline-flex items-center gap-1 font-bold text-teal-300">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      정확 일치
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-3">
                <VirtualPianoBar
                  baseMidi={keyboardBaseMidi}
                  activeNotes={activeNotes}
                  targetPitchClasses={activePreviewChord?.pitchClasses ?? []}
                  showKeyboardHints={inputMode === 'keyboard'}
                  compact
                  onNoteOn={triggerManualNoteOn}
                  onNoteOff={triggerManualNoteOff}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Chord Timeline Preview Table */}
      <section className="pixel-panel mt-8 p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#ebe7f5]">
            코드 타임라인 ({song.chords.length})
          </h2>
          <span className="font-mono-code text-xs text-[#9990ad]">
            오프셋: {song.offsetMs >= 0 ? `+${song.offsetMs}` : song.offsetMs}ms
          </span>
        </div>

        <div className="mt-4 max-h-64 overflow-y-auto border-2 border-[#332b47] [scrollbar-gutter:stable]">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="visually-hidden">{song.title} 코드 타임라인</caption>
            <thead className="sticky top-0 bg-[#1e1930] text-[#b3aac7]">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">#</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">재생 시간</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">입력 코드</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">구성음</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">구간</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#29223b]">
              {song.chords.map((ev, index) => {
                const parsed = parseChordSymbol(ev.chord);
                return (
                  <tr key={ev.id} className="bg-[#120f1c] hover:bg-[#1a1529]">
                    <td className="font-mono-code px-4 py-2 text-[#6f6685]">{index + 1}</td>
                    <td className="font-mono-code px-4 py-2 text-violet-300">
                      {formatTimestampMs(ev.time)}
                    </td>
                    <td className="font-mono-code px-4 py-2 font-bold text-[#ebe7f5]">{ev.chord}</td>
                    <td className="font-mono-code px-4 py-2 text-[#9990ad]">
                      {parsed ? parsed.noteNames.join(' · ') : '-'}
                    </td>
                    <td className="px-4 py-2 text-[#9990ad]">{ev.section ?? '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
