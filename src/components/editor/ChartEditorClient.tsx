'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Check,
  Copy,
  Download,
  FastForward,
  Keyboard,
  Pause,
  Piano,
  Play,
  Plus,
  Radio,
  Rewind,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useInputContext } from '@/components/midi/InputProvider';
import { VirtualPianoBar } from '@/components/midi/VirtualPianoBar';
import {
  YouTubeStagePlayer,
  type YouTubePlayerHandle,
} from '@/components/game/YouTubeStagePlayer';
import { extractYouTubeVideoId, formatTimestampMs } from '@/data/songs';
import {
  COMMON_EDITOR_CHORDS,
  detectChordFromNotes,
  parseChordSymbol,
} from '@/lib/music/chords';
import {
  getSongsClientSnapshot,
  getSongsServerSnapshot,
  saveCustomSong,
  subscribeSongStore,
} from '@/lib/storage/songStore';
import type { ChordEvent, DifficultyLevel, Song } from '@/types/song';

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `custom-song-${Date.now()}`;
}

function roundTime(sec: number): number {
  return Math.max(0, Math.round(sec * 100) / 100);
}

const DEFAULT_DRAFT: Song = {
  id: 'my-kpop-chart',
  title: '새 K-Pop 코드 차트',
  artist: 'NewJeans',
  genre: 'K-Pop',
  youtubeVideoId: '11cta61wi0g',
  durationSec: 180,
  bpm: 100,
  musicalKey: 'G Major',
  difficulty: 'NORMAL',
  playable: true,
  offsetMs: 0,
  description: '',
  chords: [
    { id: 'ed-1', time: 4.8, chord: 'Am7', section: 'Intro' },
    { id: 'ed-2', time: 7.2, chord: 'Bm7', section: 'Intro' },
    { id: 'ed-3', time: 9.6, chord: 'Em7', section: 'Intro' },
    { id: 'ed-4', time: 12.0, chord: 'E7', section: 'Intro' },
  ],
  isLocalCustom: true,
};

export function ChartEditorClient() {
  const searchParams = useSearchParams();
  const initialSongId = searchParams.get('songId');
  const availableSongs = useSyncExternalStore(
    subscribeSongStore,
    getSongsClientSnapshot,
    getSongsServerSnapshot,
  );

  const initialSong = useMemo(() => {
    if (!initialSongId) return DEFAULT_DRAFT;
    const found = availableSongs.find((s) => s.id === initialSongId);
    if (!found) return DEFAULT_DRAFT;
    return {
      ...found,
      chords: found.chords.map((c) => ({ ...c })),
    };
  }, [availableSongs, initialSongId]);

  return (
    <ChartEditorWorkspace
      key={initialSongId ?? 'new-draft'}
      initialSong={initialSong}
      availableSongs={availableSongs}
    />
  );
}

function ChartEditorWorkspace({
  initialSong,
  availableSongs,
}: {
  initialSong: Song;
  availableSongs: readonly Song[];
}) {
  const router = useRouter();

  const [draft, setDraft] = useState<Song>(initialSong);
  const [ytUrlInput, setYtUrlInput] = useState<string>(initialSong.youtubeVideoId);
  const [ytError, setYtError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [liveRecordEnabled, setLiveRecordEnabled] = useState(false);
  const [manualChordInput, setManualChordInput] = useState('C');
  const [manualSectionInput, setManualSectionInput] = useState('Verse');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');

  const ytRef = useRef<YouTubePlayerHandle | null>(null);
  const activeNotesRef = useRef<Set<number>>(new Set());
  const liveRecordRef = useRef<boolean>(liveRecordEnabled);
  const lastAutoStampRef = useRef<{ chord: string; atPerfMs: number }>({
    chord: '',
    atPerfMs: 0,
  });

  useEffect(() => {
    liveRecordRef.current = liveRecordEnabled;
  }, [liveRecordEnabled]);

  const {
    inputMode,
    setInputMode,
    activeNotes,
    detectedChord,
    keyboardBaseMidi,
    triggerManualNoteOn,
    triggerManualNoteOff,
    subscribeNoteEvents,
  } = useInputContext();

  const showToast = useCallback((msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const addChordEvent = useCallback(
    (chordSymbol: string, timeSec?: number, section?: string) => {
      const parsed = parseChordSymbol(chordSymbol);
      if (!parsed) {
        showToast(`인식할 수 없는 코드 형식입니다: ${chordSymbol}`);
        return;
      }

      const rawT = timeSec !== undefined ? timeSec : ytRef.current?.getCurrentTime() ?? currentTime;
      const stampedTime = roundTime(rawT);

      const newEvent: ChordEvent = {
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        time: stampedTime,
        chord: parsed.symbol,
        section: section || undefined,
      };

      setDraft((prev) => ({
        ...prev,
        chords: [...prev.chords, newEvent].sort((a, b) => a.time - b.time),
      }));
    },
    [currentTime, showToast],
  );

  useEffect(() => {
    return subscribeNoteEvents((ev) => {
      if (ev.type === 'noteon') {
        activeNotesRef.current.add(ev.note);
        if (!liveRecordRef.current) return;

        const detected = detectChordFromNotes(activeNotesRef.current);
        if (!detected) return;

        const nowMs = performance.now();
        const prev = lastAutoStampRef.current;
        if (prev.chord === detected.symbol && nowMs - prev.atPerfMs < 350) {
          return;
        }
        lastAutoStampRef.current = { chord: detected.symbol, atPerfMs: nowMs };
        const t = ytRef.current?.getCurrentTime() ?? 0;
        addChordEvent(detected.symbol, t, manualSectionInput);
      } else {
        activeNotesRef.current.delete(ev.note);
      }
    });
  }, [subscribeNoteEvents, addChordEvent, manualSectionInput]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!ytRef.current) return;
      setCurrentTime(ytRef.current.getCurrentTime());
    }, 80);
    return () => window.clearInterval(timer);
  }, []);

  const handleApplyVideoUrl = () => {
    const parsedId = extractYouTubeVideoId(ytUrlInput);
    if (!parsedId) {
      setYtError('유효한 YouTube URL 또는 11자리 영상 ID를 입력해 주세요.');
      return;
    }
    setYtError(null);
    setDraft((prev) => ({ ...prev, youtubeVideoId: parsedId }));
    showToast(`YouTube 영상(${parsedId})을 불러왔습니다.`);
  };

  const handleLoadExistingSong = (songId: string) => {
    if (!songId) return;
    const found = availableSongs.find((s) => s.id === songId);
    if (!found) return;
    setDraft({
      ...found,
      chords: found.chords.map((c) => ({ ...c })),
    });
    setYtUrlInput(found.youtubeVideoId);
    setYtError(null);
    showToast(`"${found.title}" 차트를 불러왔습니다.`);
  };

  const handleSave = (andPlay = false) => {
    const cleanId = slugify(draft.id || draft.title);
    const sanitized: Song = {
      ...draft,
      id: cleanId,
      chords: [...draft.chords].sort((a, b) => a.time - b.time),
      isLocalCustom: true,
    };
    saveCustomSong(sanitized);
    setDraft(sanitized);

    if (andPlay) {
      router.push(`/play/${sanitized.id}`);
    } else {
      showToast(`"${sanitized.title}" 차트가 로컬 라이브러리에 저장되었습니다.`);
    }
  };

  const exportJsonString = useMemo(() => {
    const { isLocalCustom: _omit, ...cleanSong } = draft;
    void _omit;
    return JSON.stringify(
      {
        ...cleanSong,
        chords: [...cleanSong.chords].sort((a, b) => a.time - b.time),
      },
      null,
      2,
    );
  }, [draft]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportJsonString);
      setCopied(true);
      showToast('곡 JSON 데이터가 클립보드에 복사되었습니다.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('클립보드 복사에 실패했습니다.');
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportJsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(draft.id || draft.title)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(importJsonText) as Partial<Song>;
      if (!parsed.youtubeVideoId || !Array.isArray(parsed.chords)) {
        showToast('필수 필드(youtubeVideoId, chords)가 누락된 JSON입니다.');
        return;
      }
      const next: Song = {
        ...DEFAULT_DRAFT,
        ...parsed,
        id: parsed.id ? slugify(parsed.id) : slugify(parsed.title ?? 'imported-song'),
        chords: parsed.chords.map((c, idx) => ({
          id: c.id || `imp-${idx + 1}`,
          time: roundTime(Number(c.time) || 0),
          chord: String(c.chord || 'C'),
          section: c.section,
        })),
        isLocalCustom: true,
      };
      setDraft(next);
      setYtUrlInput(next.youtubeVideoId);
      setImportModalOpen(false);
      setImportJsonText('');
      showToast('JSON 차트를 성공적으로 불러왔습니다.');
    } catch {
      showToast('올바른 JSON 형식이 아닙니다.');
    }
  };

  const nudgeChordTime = (eventId: string, deltaSec: number) => {
    setDraft((prev) => ({
      ...prev,
      chords: prev.chords
        .map((ev) => (ev.id === eventId ? { ...ev, time: roundTime(ev.time + deltaSec) } : ev))
        .sort((a, b) => a.time - b.time),
    }));
  };

  const updateChordSymbol = (eventId: string, nextSymbol: string) => {
    setDraft((prev) => ({
      ...prev,
      chords: prev.chords.map((ev) => (ev.id === eventId ? { ...ev, chord: nextSymbol } : ev)),
    }));
  };

  const removeChord = (eventId: string) => {
    setDraft((prev) => ({
      ...prev,
      chords: prev.chords.filter((ev) => ev.id !== eventId),
    }));
  };

  const jumpToChordPreview = (targetSec: number) => {
    const startSec = Math.max(0, targetSec - 2.0);
    ytRef.current?.seekTo(startSec);
    ytRef.current?.play();
  };

  const manualChordParsed = useMemo(() => parseChordSymbol(manualChordInput), [manualChordInput]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-wider text-pink-300">
            DEV WORKBENCH // CHART AUTHORING
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[#ebe7f5] sm:text-3xl">
            코드 타임라인 매핑 에디터
          </h1>
          <p className="mt-1 text-xs text-[#9990ad] sm:text-sm">
            YouTube MV를 재생하며 MIDI 키보드나 팔레트로 코드를 찍고, 즉시 테스트 플레이하거나
            JSON 파일로 내보낼 수 있습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 border-2 border-[#3f3657] bg-[#161321] px-3 py-2 text-xs font-bold text-[#ebe7f5] hover:border-violet-400"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>JSON 가져오기</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyJson()}
            className="inline-flex items-center gap-1.5 border-2 border-[#3f3657] bg-[#161321] px-3 py-2 text-xs font-bold text-[#ebe7f5] hover:border-violet-400"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>JSON 복사</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 border-2 border-[#3f3657] bg-[#161321] px-3 py-2 text-xs font-bold text-[#ebe7f5] hover:border-violet-400"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>JSON 다운로드</span>
          </button>
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-1.5 border-2 border-teal-400/60 bg-teal-400/15 px-3.5 py-2 text-xs font-bold text-teal-200 hover:bg-teal-400/25"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>로컬 저장</span>
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="pixel-btn inline-flex items-center gap-1.5 bg-cyan-400 px-4 py-2 text-xs font-bold text-[#0d0b14] hover:bg-cyan-300"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>저장 후 바로 플레이</span>
          </button>
        </div>
      </div>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 border-2 border-teal-300 bg-teal-400/15 px-4 py-2.5 text-xs font-bold text-teal-200"
        >
          {statusMessage}
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-5 lg:col-span-7">
          <div className="pixel-panel p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="load-existing-song"
                  className="block text-xs font-bold text-[#9990ad]"
                >
                  기존 곡 불러와 편집
                </label>
                <select
                  id="load-existing-song"
                  defaultValue=""
                  onChange={(e) => handleLoadExistingSong(e.target.value)}
                  className="mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-2 text-xs text-[#ebe7f5]"
                >
                  <option value="">곡 선택...</option>
                  {availableSongs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} - {s.artist} {s.isLocalCustom ? '(LOCAL)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="yt-url-input" className="block text-xs font-bold text-[#9990ad]">
                  YouTube URL 또는 Video ID
                </label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    id="yt-url-input"
                    type="text"
                    value={ytUrlInput}
                    onChange={(e) => setYtUrlInput(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="min-w-0 flex-1 border-2 border-[#3f3657] bg-[#110e1a] px-3 py-2 text-xs text-[#ebe7f5]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyVideoUrl}
                    className="shrink-0 border-2 border-violet-400/60 bg-violet-500/20 px-3 py-2 text-xs font-bold text-violet-200 hover:bg-violet-500/30"
                  >
                    적용
                  </button>
                </div>
              </div>
            </div>
            {ytError ? <p className="mt-2 text-xs text-rose-400">{ytError}</p> : null}

            <div className="mt-4 aspect-video w-full overflow-hidden border-2 border-[#352c4b] bg-black">
              <YouTubeStagePlayer
                ref={ytRef}
                videoId={draft.youtubeVideoId}
                title="에디터 미리보기 YouTube MV"
                showControls
                onReady={(dur) => {
                  if (dur > 0) {
                    setDraft((prev) => ({ ...prev, durationSec: Math.round(dur) }));
                  }
                }}
                onStateChange={(st) => {
                  setIsPlaying(st === 1);
                }}
                onError={(msg) => setYtError(msg)}
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-2 border-[#312945] bg-[#110e1a] px-3 py-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => (isPlaying ? ytRef.current?.pause() : ytRef.current?.play())}
                  className="pixel-btn inline-flex items-center gap-1 bg-violet-400 px-3 py-1.5 text-xs font-bold text-[#0d0b14] hover:bg-violet-300"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>일시정지</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>재생</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => ytRef.current?.seekTo(Math.max(0, currentTime - 5))}
                  className="inline-flex items-center gap-0.5 border-2 border-[#3f3657] bg-[#161321] px-2 py-1.5 text-xs font-bold text-[#ebe7f5] hover:border-violet-400"
                >
                  <Rewind className="h-3 w-3" aria-hidden="true" />
                  -5s
                </button>
                <button
                  type="button"
                  onClick={() => ytRef.current?.seekTo(Math.max(0, currentTime - 1))}
                  className="border-2 border-[#3f3657] bg-[#161321] px-2 py-1.5 text-xs font-bold text-[#ebe7f5] hover:border-violet-400"
                >
                  -1s
                </button>
                <button
                  type="button"
                  onClick={() => ytRef.current?.seekTo(currentTime + 1)}
                  className="border-2 border-[#3f3657] bg-[#161321] px-2 py-1.5 text-xs font-bold text-[#ebe7f5] hover:border-violet-400"
                >
                  +1s
                </button>
                <button
                  type="button"
                  onClick={() => ytRef.current?.seekTo(currentTime + 5)}
                  className="inline-flex items-center gap-0.5 border-2 border-[#3f3657] bg-[#161321] px-2 py-1.5 text-xs font-bold text-[#ebe7f5] hover:border-violet-400"
                >
                  +5s
                  <FastForward className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 text-[11px]">
                  {[0.5, 0.75, 1].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => {
                        setPlaybackRate(rate);
                        ytRef.current?.setPlaybackRate(rate);
                      }}
                      className={`font-mono-code border px-2 py-1 font-bold ${
                        playbackRate === rate
                          ? 'border-violet-400 bg-violet-500/25 text-violet-200'
                          : 'border-[#352c4b] bg-[#161321] text-[#9990ad] hover:text-white'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
                <span className="font-mono-code border-2 border-[#3f3657] bg-[#0b0912] px-2.5 py-1 text-sm font-bold text-violet-300">
                  {formatTimestampMs(currentTime)}
                </span>
              </div>
            </div>
          </div>

          <div className="pixel-panel space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#ebe7f5]">코드 타임라인 찍기</h2>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInputMode(inputMode === 'keyboard' ? 'midi' : 'keyboard')}
                  className="inline-flex items-center gap-1 border-2 border-[#3f3657] bg-[#110e1a] px-2.5 py-1.5 text-xs font-bold text-[#ebe7f5]"
                >
                  {inputMode === 'keyboard' ? (
                    <Keyboard className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                  ) : (
                    <Piano className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
                  )}
                  <span>{inputMode === 'keyboard' ? 'PC 키보드' : 'MIDI'}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={liveRecordEnabled}
                  onClick={() => setLiveRecordEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 border-2 px-3 py-1.5 text-xs font-bold transition-colors ${
                    liveRecordEnabled
                      ? 'border-rose-400 bg-rose-500/25 text-rose-200'
                      : 'border-[#3f3657] bg-[#110e1a] text-[#a59cb8] hover:text-white'
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>실시간 건반 자동 기록 {liveRecordEnabled ? 'REC' : 'OFF'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <div className="w-32">
                <label htmlFor="manual-chord-symbol" className="block text-[11px] text-[#9990ad]">
                  코드 심볼
                </label>
                <input
                  id="manual-chord-symbol"
                  type="text"
                  value={manualChordInput}
                  onChange={(e) => setManualChordInput(e.target.value)}
                  className="font-mono-code mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-2.5 py-1.5 text-xs font-bold text-[#ebe7f5]"
                />
              </div>

              <div className="w-32">
                <label htmlFor="manual-section" className="block text-[11px] text-[#9990ad]">
                  구간 라벨
                </label>
                <input
                  id="manual-section"
                  type="text"
                  value={manualSectionInput}
                  onChange={(e) => setManualSectionInput(e.target.value)}
                  className="mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-2.5 py-1.5 text-xs text-[#ebe7f5]"
                />
              </div>

              <button
                type="button"
                disabled={!manualChordParsed}
                onClick={() => addChordEvent(manualChordInput, undefined, manualSectionInput)}
                className="pixel-btn inline-flex items-center gap-1 bg-pink-400 px-3.5 py-1.5 text-xs font-bold text-[#0d0b14] hover:bg-pink-300 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>현재 시점({formatTimestampMs(currentTime)}) 추가</span>
              </button>

              <span className="font-mono-code text-[11px] text-[#9990ad]">
                {manualChordParsed
                  ? `구성음: ${manualChordParsed.noteNames.join(' · ')}`
                  : '잘못된 코드 형식'}
              </span>
            </div>

            <div>
              <p className="mb-1.5 text-[11px] text-[#9990ad]">
                빠른 코드 팔레트 (클릭 시 현재 재생 시점에 즉시 삽입)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_EDITOR_CHORDS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => addChordEvent(ch, undefined, manualSectionInput)}
                    className="font-mono-code border-2 border-[#3a3152] bg-[#110e1a] px-2.5 py-1 text-xs font-bold text-[#c5bdd6] transition-colors hover:border-violet-400 hover:bg-[#1f1a2e] hover:text-violet-200"
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-[#9990ad]">
                  실시간 인식 코드:{' '}
                  <strong className="font-mono-code text-teal-300">
                    {detectedChord ? detectedChord.symbol : '—'}
                  </strong>
                </span>
                <span className="text-[#6f6685]">
                  {liveRecordEnabled
                    ? '건반으로 코드를 누르면 현재 시점에 자동 추가됩니다.'
                    : '자동 기록을 켜고 연주하면 타임라인이 자동으로 생성됩니다.'}
                </span>
              </div>
              <VirtualPianoBar
                baseMidi={keyboardBaseMidi}
                activeNotes={activeNotes}
                showKeyboardHints={inputMode === 'keyboard'}
                compact
                onNoteOn={triggerManualNoteOn}
                onNoteOff={triggerManualNoteOff}
              />
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-5 lg:col-span-5">
          <div className="pixel-panel p-4">
            <h2 className="font-display text-sm font-bold text-[#ebe7f5]">곡 기본 정보</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label htmlFor="meta-title" className="block text-[11px] text-[#9990ad]">
                  곡 제목
                </label>
                <input
                  id="meta-title"
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                  className="mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-[#ebe7f5]"
                />
              </div>

              <div>
                <label htmlFor="meta-artist" className="block text-[11px] text-[#9990ad]">
                  아티스트
                </label>
                <input
                  id="meta-artist"
                  type="text"
                  value={draft.artist}
                  onChange={(e) => setDraft((p) => ({ ...p, artist: e.target.value }))}
                  className="mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-[#ebe7f5]"
                />
              </div>

              <div>
                <label htmlFor="meta-slug" className="block text-[11px] text-[#9990ad]">
                  곡 ID (Slug)
                </label>
                <input
                  id="meta-slug"
                  type="text"
                  value={draft.id}
                  onChange={(e) => setDraft((p) => ({ ...p, id: e.target.value }))}
                  className="font-mono-code mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-violet-300"
                />
              </div>

              <div>
                <label htmlFor="meta-genre" className="block text-[11px] text-[#9990ad]">
                  장르
                </label>
                <input
                  id="meta-genre"
                  type="text"
                  value={draft.genre}
                  onChange={(e) => setDraft((p) => ({ ...p, genre: e.target.value }))}
                  className="mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-[#ebe7f5]"
                />
              </div>

              <div>
                <label htmlFor="meta-difficulty" className="block text-[11px] text-[#9990ad]">
                  난이도 표기
                </label>
                <select
                  id="meta-difficulty"
                  value={draft.difficulty}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, difficulty: e.target.value as DifficultyLevel }))
                  }
                  className="mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-[#ebe7f5]"
                >
                  <option value="EASY">EASY</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="HARD">HARD</option>
                </select>
              </div>

              <div>
                <label htmlFor="meta-bpm" className="block text-[11px] text-[#9990ad]">
                  BPM
                </label>
                <input
                  id="meta-bpm"
                  type="number"
                  min={40}
                  max={240}
                  value={draft.bpm}
                  onChange={(e) => setDraft((p) => ({ ...p, bpm: Number(e.target.value) || 100 }))}
                  className="font-mono-code mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-[#ebe7f5]"
                />
              </div>

              <div>
                <label htmlFor="meta-key" className="block text-[11px] text-[#9990ad]">
                  조성 (Key)
                </label>
                <input
                  id="meta-key"
                  type="text"
                  value={draft.musicalKey}
                  onChange={(e) => setDraft((p) => ({ ...p, musicalKey: e.target.value }))}
                  className="mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-[#ebe7f5]"
                />
              </div>

              <div className="col-span-2">
                <label htmlFor="meta-offset" className="block text-[11px] text-[#9990ad]">
                  곡별 싱크 오프셋 (ms)
                </label>
                <input
                  id="meta-offset"
                  type="number"
                  step={10}
                  value={draft.offsetMs}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, offsetMs: Math.round(Number(e.target.value) || 0) }))
                  }
                  className="font-mono-code mt-1 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-[#ebe7f5]"
                />
              </div>
            </div>
          </div>

          <div className="pixel-panel p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#ebe7f5]">
                코드 타임라인 ({draft.chords.length})
              </h2>
              <button
                type="button"
                onClick={() => setDraft((p) => ({ ...p, chords: [] }))}
                className="text-xs font-bold text-rose-400 hover:text-rose-300"
              >
                전체 비우기
              </button>
            </div>

            <div className="mt-3 max-h-[460px] overflow-y-auto border-2 border-[#332b47] [scrollbar-gutter:stable]">
              {draft.chords.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#6f6685]">
                  등록된 코드가 없습니다. 영상을 재생하며 팔레트나 MIDI 건반으로 코드를 추가하세요.
                </p>
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <caption className="visually-hidden">편집 중인 코드 타임라인</caption>
                  <thead className="sticky top-0 bg-[#1e1930] text-[#b3aac7]">
                    <tr>
                      <th scope="col" className="px-2.5 py-2 font-semibold">시점</th>
                      <th scope="col" className="px-2.5 py-2 font-semibold">코드</th>
                      <th scope="col" className="px-2.5 py-2 font-semibold">미세 조정</th>
                      <th scope="col" className="px-2.5 py-2 text-right font-semibold">작업</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#29223b]">
                    {draft.chords.map((ev) => {
                      const valid = parseChordSymbol(ev.chord) !== null;
                      return (
                        <tr key={ev.id} className="bg-[#120f1c] hover:bg-[#1a1529]">
                          <td className="px-2.5 py-1.5">
                            <button
                              type="button"
                              onClick={() => jumpToChordPreview(ev.time)}
                              title="2초 전으로 이동해 싱크 확인"
                              className="font-mono-code font-bold text-violet-300 hover:underline"
                            >
                              {formatTimestampMs(ev.time)}
                            </button>
                          </td>
                          <td className="px-2.5 py-1.5">
                            <input
                              type="text"
                              aria-label={`${formatTimestampMs(ev.time)} 시점 코드`}
                              value={ev.chord}
                              onChange={(e) => updateChordSymbol(ev.id, e.target.value)}
                              className={`font-mono-code w-20 border-2 bg-[#110e1a] px-1.5 py-0.5 text-xs font-bold ${
                                valid
                                  ? 'border-[#3f3657] text-[#ebe7f5]'
                                  : 'border-rose-500 text-rose-300'
                              }`}
                            />
                          </td>
                          <td className="px-2.5 py-1.5">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => nudgeChordTime(ev.id, -0.05)}
                                className="border border-[#3f3657] bg-[#1a1529] px-1.5 py-0.5 text-[10px] font-bold text-[#c5bdd6] hover:text-white"
                              >
                                -50ms
                              </button>
                              <button
                                type="button"
                                onClick={() => nudgeChordTime(ev.id, 0.05)}
                                className="border border-[#3f3657] bg-[#1a1529] px-1.5 py-0.5 text-[10px] font-bold text-[#c5bdd6] hover:text-white"
                              >
                                +50ms
                              </button>
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right">
                            <button
                              type="button"
                              aria-label={`${ev.chord} 삭제`}
                              onClick={() => removeChord(ev.id)}
                              className="p-1 text-[#9990ad] hover:bg-rose-500/20 hover:text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* JSON Import Dialog */}
      {importModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-json-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07060b]/85 p-4"
        >
          <div className="pixel-panel w-full max-w-xl p-5">
            <h2 id="import-json-title" className="font-display text-lg font-bold text-[#ebe7f5]">
              곡 JSON 데이터 가져오기
            </h2>
            <p className="mt-1 text-xs text-[#9990ad]">
              StreetChord 스키마 형식의 JSON 텍스트를 붙여넣으세요.
            </p>
            <textarea
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              rows={10}
              placeholder='{"id":"...", "title":"...", "youtubeVideoId":"...", "chords":[...]}'
              className="font-mono-code mt-3 w-full border-2 border-[#3f3657] bg-[#110e1a] p-3 text-xs text-[#ebe7f5]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="border-2 border-[#3f3657] bg-[#110e1a] px-4 py-2 text-xs font-bold text-[#c5bdd6]"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleImportJson}
                className="pixel-btn bg-violet-400 px-4 py-2 text-xs font-bold text-[#0d0b14] hover:bg-violet-300"
              >
                불러오기
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
