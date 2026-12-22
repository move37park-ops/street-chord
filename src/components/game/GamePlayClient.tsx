'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Flag,
  Keyboard,
  Loader2,
  Pause,
  Piano,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useInputContext } from '@/components/midi/InputProvider';
import { VirtualPianoBar } from '@/components/midi/VirtualPianoBar';
import {
  YouTubeStagePlayer,
  type YouTubePlayerHandle,
} from '@/components/game/YouTubeStagePlayer';
import { ResultOverlay } from '@/components/game/ResultOverlay';
import type { RoadStageStateRef } from '@/components/game/RoadStageCanvas';
import { formatDuration } from '@/data/songs';
import { buildSongChordColorMap, CHORD_COLOR_PALETTE } from '@/lib/game/chordColors';
import { JudgmentEngine, type EngineSnapshot } from '@/lib/game/judgmentEngine';
import type { ParsedChord } from '@/lib/music/chords';
import {
  getBestRecord,
  getSongsClientSnapshot,
  getSongsServerSnapshot,
  saveRunResultIfBest,
  subscribeSongStore,
} from '@/lib/storage/songStore';
import { YouTubeClock } from '@/lib/sync/youtubeClock';
import type {
  ChordJudgmentRecord,
  GamePhase,
  GameResultSummary,
  LiveJudgmentFeedback,
} from '@/types/game';
import type { Song } from '@/types/song';

const RoadStageCanvas = dynamic(
  () => import('@/components/game/RoadStageCanvas').then((m) => m.RoadStageCanvas),
  { ssr: false },
);

export function GamePlayClient({ songId }: { songId: string }) {
  const allSongs = useSyncExternalStore(
    subscribeSongStore,
    getSongsClientSnapshot,
    getSongsServerSnapshot,
  );
  const song = useMemo(() => allSongs.find((s) => s.id === songId), [allSongs, songId]);

  if (!song) {
    return (
      <div className="apoc-stage-bg flex h-dvh flex-col items-center justify-center px-4 text-center">
        <h1 className="font-display text-2xl font-bold text-[#ebe7f5]">곡을 찾을 수 없습니다</h1>
        <p className="mt-2 text-sm text-[#9990ad]">유효하지 않은 곡 ID({songId})입니다.</p>
        <Link
          href="/songs"
          className="pixel-btn mt-5 bg-violet-400 px-5 py-2.5 text-sm font-bold text-[#0d0b14]"
        >
          곡 라이브러리로 돌아가기
        </Link>
      </div>
    );
  }

  return <GamePlayStage key={song.id} song={song} />;
}

function GamePlayStage({ song }: { song: Song }) {
  const engine = useMemo(() => new JudgmentEngine(song), [song]);
  const lastChordTime = useMemo(
    () => (song.chords.length > 0 ? Math.max(...song.chords.map((c) => c.time)) : song.durationSec),
    [song],
  );

  const [phase, setPhase] = useState<GamePhase>('LOADING');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [durationSec, setDurationSec] = useState<number>(song.durationSec);
  const [displayTimeSec, setDisplayTimeSec] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(false);
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(() => engine.getSnapshot());
  const [nextTarget, setNextTarget] = useState<{
    chord: string;
    targetTime: number;
    parsed: ParsedChord | null;
  } | null>(() => engine.getNextPendingChord());
  const [feedback, setFeedback] = useState<LiveJudgmentFeedback | null>(null);
  const [resultSummary, setResultSummary] = useState<GameResultSummary | null>(null);
  const [isNewBest, setIsNewBest] = useState<boolean>(false);

  const {
    inputMode,
    setInputMode,
    midiStatus,
    devices,
    selectedDeviceId,
    connectMidi,
    activeNotes,
    detectedChord,
    keyboardBaseMidi,
    globalOffsetMs,
    setGlobalOffsetMs,
    triggerManualNoteOn,
    triggerManualNoteOff,
    subscribeNoteEvents,
  } = useInputContext();

  const ytPlayerRef = useRef<YouTubePlayerHandle | null>(null);
  const clockRef = useRef<YouTubeClock>(new YouTubeClock(song.offsetMs, globalOffsetMs));
  const phaseRef = useRef<GamePhase>(phase);
  const lastUiSyncPerfRef = useRef<number>(0);

  const roadStateRef = useRef<RoadStageStateRef>({
    effectiveTime: 0,
    isMoving: false,
    activeNotesCount: 0,
    recordsById: new Map<string, ChordJudgmentRecord>(),
    pendingBursts: [],
  });

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    roadStateRef.current.activeNotesCount = activeNotes.length;
  }, [activeNotes.length]);

  const syncRecordsToRoadRef = useCallback((targetEngine: JudgmentEngine) => {
    const map = roadStateRef.current.recordsById;
    map.clear();
    for (const rec of targetEngine.getRecords()) {
      map.set(rec.eventId, rec);
    }
  }, []);

  useEffect(() => {
    syncRecordsToRoadRef(engine);
    clockRef.current.reset(0, performance.now());
  }, [engine, syncRecordsToRoadRef]);

  useEffect(() => {
    clockRef.current.setOffsets(song.offsetMs, globalOffsetMs);
  }, [song.offsetMs, globalOffsetMs]);

  const finishGame = useCallback(() => {
    ytPlayerRef.current?.pause();
    roadStateRef.current.isMoving = false;

    const summary = engine.getSummary();
    const prevBest = getBestRecord(song.id);
    const saved = saveRunResultIfBest(summary);
    setIsNewBest(summary.score > 0 && (!prevBest || saved.bestScore > prevBest.bestScore));
    setResultSummary(summary);
    setPhase('ENDED');
  }, [engine, song.id]);

  const handleFeedback = useCallback(
    (fb: LiveJudgmentFeedback) => {
      roadStateRef.current.pendingBursts.push({
        type: fb.type,
        chord: fb.chord,
        timestampMs: fb.timestampMs,
      });
      setFeedback(fb);
      setSnapshot(engine.getSnapshot());
      setNextTarget(engine.getNextPendingChord());
    },
    [engine],
  );

  useEffect(() => {
    return subscribeNoteEvents((ev) => {
      if (phaseRef.current !== 'PLAYING') return;

      const effectiveTime = clockRef.current.getCurrentEffectiveTime(performance.now());
      const res =
        ev.type === 'noteon'
          ? engine.handleNoteOn(ev.note, effectiveTime)
          : engine.handleNoteOff(ev.note, effectiveTime);

      if (res) {
        syncRecordsToRoadRef(engine);
        handleFeedback(res);
      }
    });
  }, [engine, subscribeNoteEvents, handleFeedback, syncRecordsToRoadRef]);

  useEffect(() => {
    let rafId = 0;

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);

      const currentPhase = phaseRef.current;
      const player = ytPlayerRef.current;
      if (!player) return;

      if (currentPhase === 'PLAYING' || currentPhase === 'BUFFERING' || currentPhase === 'PAUSED') {
        const rawTime = player.getCurrentTime();
        const rate = player.getPlaybackRate();
        const update = clockRef.current.update(rawTime, nowMs, rate);

        roadStateRef.current.effectiveTime = update.effectiveTime;
        roadStateRef.current.isMoving = currentPhase === 'PLAYING';

        if (update.didSeek) {
          engine.handleSeek(update.effectiveTime);
          syncRecordsToRoadRef(engine);
          setSnapshot(engine.getSnapshot());
          setNextTarget(engine.getNextPendingChord());
        }

        if (currentPhase === 'PLAYING') {
          const misses = engine.tick(update.effectiveTime);
          if (misses.length > 0) {
            syncRecordsToRoadRef(engine);
            handleFeedback(misses[misses.length - 1]);
          }

          const nextPending = engine.getNextPendingChord();
          if (!nextPending && lastChordTime > 0 && update.effectiveTime > lastChordTime + 2.6) {
            finishGame();
            return;
          }
        }

        if (nowMs - lastUiSyncPerfRef.current > 100) {
          lastUiSyncPerfRef.current = nowMs;
          setDisplayTimeSec(update.songTime);
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [engine, lastChordTime, finishGame, handleFeedback, syncRecordsToRoadRef]);

  const handlePlayerReady = useCallback((ytDuration: number) => {
    if (ytDuration > 0) {
      setDurationSec(ytDuration);
    }
    setPhase((curr) => (curr === 'LOADING' ? 'READY' : curr));
  }, []);

  const handlePlayerStateChange = useCallback(
    (ytState: number, currentTime: number, playbackRate: number) => {
      const nowMs = performance.now();
      if (ytState === 1) {
        const res = clockRef.current.setState('PLAYING', currentTime, nowMs, playbackRate);
        roadStateRef.current.effectiveTime = res.effectiveTime;
        roadStateRef.current.isMoving = true;
        if (res.didSeek) {
          engine.handleSeek(res.effectiveTime);
          syncRecordsToRoadRef(engine);
          setSnapshot(engine.getSnapshot());
          setNextTarget(engine.getNextPendingChord());
        }
        setPhase('PLAYING');
      } else if (ytState === 2) {
        const res = clockRef.current.setState('PAUSED', currentTime, nowMs, playbackRate);
        roadStateRef.current.effectiveTime = res.effectiveTime;
        roadStateRef.current.isMoving = false;
        setPhase((curr) => (curr === 'ENDED' || curr === 'READY' ? curr : 'PAUSED'));
      } else if (ytState === 3) {
        const res = clockRef.current.setState('BUFFERING', currentTime, nowMs, playbackRate);
        roadStateRef.current.effectiveTime = res.effectiveTime;
        roadStateRef.current.isMoving = false;
        setPhase((curr) => (curr === 'READY' || curr === 'LOADING' ? curr : 'BUFFERING'));
      } else if (ytState === 0) {
        clockRef.current.setState('ENDED', currentTime, nowMs, playbackRate);
        finishGame();
      }
    },
    [engine, finishGame, syncRecordsToRoadRef],
  );

  const handlePlayerError = useCallback((msg: string) => {
    setErrorMessage(msg);
    setPhase('ERROR');
  }, []);

  const startPlayback = useCallback(() => {
    ytPlayerRef.current?.play();
  }, []);

  const pausePlayback = useCallback(() => {
    ytPlayerRef.current?.pause();
  }, []);

  const restartSong = useCallback(() => {
    engine.reset();
    syncRecordsToRoadRef(engine);
    setSnapshot(engine.getSnapshot());
    setNextTarget(engine.getNextPendingChord());

    clockRef.current.reset(0, performance.now());
    roadStateRef.current.effectiveTime = 0;
    roadStateRef.current.pendingBursts.length = 0;
    setDisplayTimeSec(0);
    setFeedback(null);
    setResultSummary(null);
    setIsNewBest(false);

    ytPlayerRef.current?.seekTo(0);
    ytPlayerRef.current?.play();
  }, [engine, syncRecordsToRoadRef]);

  const handleSeekBarChange = useCallback(
    (nextSec: number) => {
      ytPlayerRef.current?.seekTo(nextSec);
      const res = clockRef.current.setState(
        phaseRef.current === 'PLAYING' ? 'PLAYING' : 'PAUSED',
        nextSec,
        performance.now(),
        1,
      );
      roadStateRef.current.effectiveTime = res.effectiveTime;
      setDisplayTimeSec(nextSec);
      engine.handleSeek(res.effectiveTime);
      syncRecordsToRoadRef(engine);
      setSnapshot(engine.getSnapshot());
      setNextTarget(engine.getNextPendingChord());
    },
    [engine, syncRecordsToRoadRef],
  );

  const toggleMute = useCallback(() => {
    const player = ytPlayerRef.current;
    if (!player) return;
    if (muted) {
      player.unMute();
      setMuted(false);
    } else {
      player.mute();
      setMuted(true);
    }
  }, [muted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (phaseRef.current === 'PLAYING') {
        pausePlayback();
      } else if (phaseRef.current === 'PAUSED') {
        startPlayback();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pausePlayback, startPlayback]);

  const previewChords = useMemo(
    () => Array.from(new Set(song.chords.map((c) => c.chord))).slice(0, 6),
    [song.chords],
  );
  const chordColorMap = useMemo(() => buildSongChordColorMap(song.chords), [song.chords]);
  const nextChordStyle = nextTarget
    ? (chordColorMap.get(nextTarget.chord) ?? CHORD_COLOR_PALETTE[0])
    : CHORD_COLOR_PALETTE[0];

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId);
  const progressMax = Math.max(durationSec, lastChordTime + 3, 1);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0d0b14] select-none">
      {/* Layer 0: Full-Viewport Ultra-Modern Apocalyptic 3D Megacity */}
      <div className="absolute inset-0 z-0 isolate [transform:translateZ(0)]">
        <RoadStageCanvas chords={song.chords} bpm={song.bpm} stateRef={roadStateRef} />
      </div>

      {/* Layer 1: Top Transport & Sync Control Bar */}
      <header className="relative z-30 flex h-13 items-center justify-between gap-3 border-b-2 border-[#393052] bg-[#100d1a]/95 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={`/songs/${song.id}`}
            aria-label="곡 상세로 나가기"
            className="inline-flex items-center gap-1 border-2 border-[#3f3657] bg-[#191528] px-2.5 py-1 text-xs font-bold text-[#ebe7f5] hover:border-violet-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">나가기</span>
          </Link>

          <div className="min-w-0">
            <h1 className="font-display truncate text-sm font-bold text-[#ebe7f5]">
              {song.title}{' '}
              <span className="font-sans font-normal text-[#9990ad]">· {song.artist}</span>
            </h1>
            <p className="font-mono-code text-[10px] text-violet-300">
              {song.bpm} BPM · {song.musicalKey} · {song.difficulty}
            </p>
          </div>
        </div>

        {/* Center Transport & Seek Slider */}
        <div className="hidden max-w-md flex-1 items-center gap-2.5 lg:flex">
          <button
            type="button"
            aria-label={phase === 'PLAYING' ? '일시정지' : '재생'}
            onClick={phase === 'PLAYING' ? pausePlayback : startPlayback}
            disabled={phase === 'LOADING' || phase === 'ERROR'}
            className="pixel-btn flex h-8 w-8 shrink-0 items-center justify-center bg-cyan-400 text-[#0d0b14] hover:bg-cyan-300 disabled:opacity-40"
          >
            {phase === 'PLAYING' ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            )}
          </button>

          <span className="font-mono-code w-10 text-right text-[11px] text-[#d3cce3]">
            {formatDuration(displayTimeSec)}
          </span>
          <label htmlFor="gameplay-seek" className="visually-hidden">
            영상 재생 위치 탐색
          </label>
          <input
            id="gameplay-seek"
            type="range"
            min={0}
            max={Math.floor(progressMax)}
            step={0.5}
            value={Math.min(displayTimeSec, progressMax)}
            onChange={(e) => handleSeekBarChange(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer"
          />
          <span className="font-mono-code w-10 text-[11px] text-[#9990ad]">
            {formatDuration(progressMax)}
          </span>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setInputMode(inputMode === 'keyboard' ? 'midi' : 'keyboard')}
            className="hidden items-center gap-1.5 border-2 border-[#3f3657] bg-[#191528] px-2.5 py-1 text-[11px] font-bold text-[#ebe7f5] hover:border-violet-400 md:inline-flex"
            title="입력 방식 전환"
          >
            {inputMode === 'keyboard' ? (
              <>
                <Keyboard className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                <span>PC 키보드</span>
              </>
            ) : (
              <>
                <Piano className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                <span className="max-w-[110px] truncate">
                  {midiStatus === 'connected' && selectedDevice ? selectedDevice.name : 'MIDI'}
                </span>
              </>
            )}
          </button>

          <div className="hidden items-center gap-1 border-2 border-[#352c4b] bg-[#151121] px-2 py-0.5 text-[11px] xl:flex">
            <span className="text-[#9990ad]">싱크</span>
            <button
              type="button"
              onClick={() => setGlobalOffsetMs(globalOffsetMs - 10)}
              className="px-1 font-bold text-[#d3cce3] hover:bg-[#261f3b] hover:text-white"
            >
              -
            </button>
            <span className="font-mono-code w-12 text-center font-bold text-violet-300">
              {globalOffsetMs >= 0 ? `+${globalOffsetMs}` : globalOffsetMs}ms
            </span>
            <button
              type="button"
              onClick={() => setGlobalOffsetMs(globalOffsetMs + 10)}
              className="px-1 font-bold text-[#d3cce3] hover:bg-[#261f3b] hover:text-white"
            >
              +
            </button>
          </div>

          <button
            type="button"
            aria-label={muted ? '음소거 해제' : '음소거'}
            onClick={toggleMute}
            className="border-2 border-[#3f3657] bg-[#191528] p-1.5 text-[#ebe7f5] hover:border-violet-400"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-rose-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-violet-300" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            aria-label="처음부터 다시 연주"
            onClick={restartSong}
            className="border-2 border-[#3f3657] bg-[#191528] p-1.5 text-[#ebe7f5] hover:border-violet-400"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={finishGame}
            disabled={phase === 'LOADING' || phase === 'READY'}
            className="inline-flex items-center gap-1 border-2 border-pink-400/70 bg-pink-500/20 px-2.5 py-1 text-[11px] font-bold text-pink-200 hover:bg-pink-500/30 disabled:opacity-40"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">결과 보기</span>
          </button>
        </div>
      </header>

      {/* Layer 2: Top Horizon Holo-Billboard MV Screen */}
      <div className="pointer-events-none relative z-10 flex w-full justify-center px-4 pt-2.5">
        {/*
          Keep opacity slightly below 1 and isolate this layer so Windows Chromium's
          DirectComposition overlay / Viz occlusion culler does not punch a Y-flipped
          cutout hole into the underlying WebGL canvas.
        */}
        <div
          className="pointer-events-auto relative flex flex-col border-2 border-[#59497d] bg-[#0b0912] shadow-[6px_6px_0_#06050a]"
          style={{
            opacity: 0.996,
            transform: 'translateZ(0)',
            isolation: 'isolate',
          }}
        >
          <div className="anomaly-stripe h-1.5 w-full" aria-hidden="true" />
          <div className="relative aspect-video h-[27dvh] max-h-[290px] min-h-[164px] overflow-hidden bg-black">
            <YouTubeStagePlayer
              ref={ytPlayerRef}
              videoId={song.youtubeVideoId}
              title={`${song.title} - ${song.artist} 뮤직비디오`}
              showControls={false}
              onReady={handlePlayerReady}
              onStateChange={handlePlayerStateChange}
              onError={handlePlayerError}
            />
          </div>
        </div>
      </div>

      {/* Layer 3: Left & Right Floating Pixel Telemetry HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-16 z-20 flex items-start justify-between px-4 sm:px-6">
        <div className="w-36 border-2 border-[#42385c] bg-[#120f1e]/90 p-3 shadow-[4px_4px_0_#06050a] sm:w-44">
          <p className="font-display text-[10px] font-bold uppercase tracking-wider text-[#9990ad]">
            SCORE
          </p>
          <p className="font-display text-xl font-bold text-[#ebe7f5] sm:text-2xl">
            {snapshot.score.toLocaleString()}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-[#9990ad]">코드 정확도</span>
            <span className="font-mono-code font-bold text-cyan-300">
              {snapshot.chordAccuracy.toFixed(1)}%
            </span>
          </div>
          <div className="font-mono-code mt-1.5 flex items-center justify-between text-[10px]">
            <span className="text-emerald-300">P {snapshot.perfectCount}</span>
            <span className="text-cyan-300">G {snapshot.goodCount}</span>
            <span className="text-rose-400">M {snapshot.missCount}</span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className="w-36 border-2 border-[#42385c] bg-[#120f1e]/90 p-3 text-right shadow-[4px_4px_0_#06050a] sm:w-44">
            <p className="font-display text-[10px] font-bold uppercase tracking-wider text-[#9990ad]">
              COMBO
            </p>
            <p className="font-display text-3xl font-bold leading-none text-amber-300">
              {snapshot.combo}
            </p>
            <p className="font-mono-code mt-1 text-[10px] text-[#9990ad]">
              MAX {snapshot.maxCombo} · {snapshot.judgedCount}/{snapshot.totalChords}
            </p>
          </div>

          {nextTarget ? (
            <div
              className="w-36 border-2 bg-[#141120]/92 px-3 py-2.5 text-right shadow-[4px_4px_0_#06050a] sm:w-44"
              style={{ borderColor: nextChordStyle.css }}
            >
              <p
                className="font-display text-[10px] font-bold uppercase tracking-wider"
                style={{ color: nextChordStyle.css }}
              >
                NEXT
              </p>
              <p className="font-mono-code mt-0.5 text-2xl font-bold text-[#ebe7f5]">
                {nextTarget.chord}
              </p>
              <p
                className="font-mono-code text-[11px] font-semibold"
                style={{ color: nextChordStyle.css }}
              >
                {nextTarget.parsed ? nextTarget.parsed.noteNames.join(' · ') : ''}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {/* Center Judgment Callout */}
      {feedback ? (
        <div
          key={feedback.id}
          className="animate-judgment-pop pointer-events-none fixed inset-x-0 bottom-[26dvh] z-20 flex flex-col items-center text-center"
        >
          <span
            className={`font-display text-3xl font-bold tracking-wider [text-shadow:3px_3px_0_#07060b] sm:text-4xl ${
              feedback.type === 'PERFECT'
                ? 'text-emerald-300'
                : feedback.type === 'GOOD'
                  ? 'text-cyan-300'
                  : 'text-rose-400'
            }`}
          >
            {feedback.type}
          </span>
          <span className="font-mono-code mt-1 border-2 border-[#3c3354] bg-[#110e1c]/95 px-2.5 py-0.5 text-xs font-bold text-[#ebe7f5]">
            {feedback.chord}
            {feedback.deltaMs !== null
              ? ` · ${feedback.deltaMs < 0 ? 'EARLY' : 'LATE'} ${feedback.deltaMs >= 0 ? '+' : ''}${feedback.deltaMs}ms`
              : ' · TIMING MISSED'}
          </span>
        </div>
      ) : null}

      {/* Buffering Indicator */}
      {phase === 'BUFFERING' ? (
        <div className="pixel-panel pointer-events-none fixed left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 px-5 py-3 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-violet-300" aria-hidden="true" />
          <p className="mt-1.5 text-xs font-bold text-[#ebe7f5]">영상 버퍼링 중 · 싱크 유지됨</p>
        </div>
      ) : null}

      {/* Layer 4: Bottom Interactive 2-Octave Pixel Piano Guide HUD */}
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-4xl px-3 pb-2.5">
        <div className="mb-1 flex items-center justify-between px-0.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="border-2 border-[#3f3657] bg-[#100d1a]/95 px-2 py-0.5 text-[#c5bdd6]">
              입력 중인 코드:{' '}
              <strong className="font-mono-code text-emerald-300">
                {detectedChord ? detectedChord.symbol : '—'}
              </strong>
            </span>
            {nextTarget?.parsed ? (
              <span className="hidden border-2 border-cyan-400/60 bg-[#111926]/95 px-2 py-0.5 font-semibold text-cyan-200 sm:inline">
                목표 코드 구성음: {nextTarget.parsed.noteNames.join(' · ')}
              </span>
            ) : null}
          </div>
          <span className="border-2 border-[#352c4b] bg-[#100d1a]/95 px-2 py-0.5 text-[#9990ad]">
            {inputMode === 'keyboard'
              ? 'PC 키보드(A~;) · ESC 일시정지'
              : 'MIDI 연주 중 · ESC 일시정지'}
          </span>
        </div>

        <VirtualPianoBar
          baseMidi={keyboardBaseMidi}
          activeNotes={activeNotes}
          targetPitchClasses={nextTarget?.parsed?.pitchClasses ?? []}
          showKeyboardHints={inputMode === 'keyboard'}
          compact
          onNoteOn={triggerManualNoteOn}
          onNoteOff={triggerManualNoteOff}
        />
      </div>

      {/* READY / LOADING Launch Overlay */}
      {phase === 'LOADING' || phase === 'READY' ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="stage-ready-title"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#07060b]/80 p-4"
        >
          <div className="pixel-panel w-full max-w-lg overflow-hidden text-center">
            <div className="anomaly-stripe h-2 w-full" aria-hidden="true" />
            <div className="p-6">
              <p className="font-display text-xs font-bold uppercase tracking-widest text-violet-300">
                READY
              </p>
              <h2
                id="stage-ready-title"
                className="font-display mt-2 text-2xl font-bold text-[#ebe7f5]"
              >
                {song.title}
              </h2>
              <p className="mt-1 text-sm text-[#9990ad]">
                {song.artist} · {song.bpm} BPM · {song.musicalKey}
              </p>

              <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                {previewChords.map((c) => (
                  <span
                    key={c}
                    className="font-mono-code border-2 border-[#42385c] bg-[#110e1a] px-2.5 py-1 text-xs font-bold text-violet-200"
                  >
                    {c}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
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
                  className={`inline-flex items-center gap-1.5 border-2 px-3 py-1.5 text-xs font-bold ${
                    inputMode === 'keyboard'
                      ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                      : 'border-[#3f3657] bg-[#110e1a] text-[#a59cb8]'
                  }`}
                >
                  <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PC 가상 키보드 {inputMode === 'keyboard' ? '활성' : '켜기'}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={phase === 'LOADING'}
                onClick={startPlayback}
                className="pixel-btn mt-6 inline-flex w-full items-center justify-center gap-2 bg-cyan-400 px-6 py-3.5 text-base font-bold text-[#0d0b14] hover:bg-cyan-300 disabled:cursor-wait disabled:opacity-60"
              >
                {phase === 'LOADING' ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    <span>YouTube MV 불러오는 중...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                    <span>연주 시작</span>
                  </>
                )}
              </button>

              <p className="mt-3 text-[11px] text-[#9990ad]">
                하단 건반의 파란 표시가 다음 목표 코드 구성음입니다. 옥타브와 전위는 자유롭게 연주할
                수 있습니다.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* PAUSED Overlay */}
      {phase === 'PAUSED' ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="paused-title"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#07060b]/80 p-4"
        >
          <div className="pixel-panel w-full max-w-sm overflow-hidden text-center">
            <div className="anomaly-stripe h-2 w-full" aria-hidden="true" />
            <div className="p-6">
              <h2 id="paused-title" className="font-display text-2xl font-bold text-[#ebe7f5]">
                PAUSED
              </h2>
              <p className="mt-1 text-xs text-[#9990ad]">
                현재 시점에 영상과 코드가 멈춰 있습니다.
              </p>

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={startPlayback}
                  className="pixel-btn inline-flex items-center justify-center gap-2 bg-violet-400 px-5 py-3 text-sm font-bold text-[#0d0b14] hover:bg-violet-300"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>계속 연주하기</span>
                </button>
                <button
                  type="button"
                  onClick={restartSong}
                  className="pixel-btn inline-flex items-center justify-center gap-2 bg-[#1f1a2e] px-5 py-2.5 text-xs font-bold text-[#ebe7f5] hover:bg-[#2b2440]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>처음부터 다시 시작</span>
                </button>
                <Link
                  href={`/songs/${song.id}`}
                  className="inline-flex items-center justify-center gap-2 border-2 border-[#352c4b] bg-[#110e1a] px-5 py-2.5 text-xs font-semibold text-[#9990ad] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>곡 상세로 나가기</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ERROR Overlay */}
      {phase === 'ERROR' ? (
        <div
          role="alertdialog"
          aria-modal="true"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#07060b]/90 p-4"
        >
          <div className="w-full max-w-md border-2 border-rose-500 bg-[#18101c] p-6 text-center shadow-[6px_6px_0_#06050a]">
            <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" aria-hidden="true" />
            <h2 className="font-display mt-3 text-xl font-bold text-[#ebe7f5]">
              재생 오류
            </h2>
            <p className="mt-2 text-sm text-rose-200">
              {errorMessage ?? '영상을 불러오는 중 문제가 발생했습니다.'}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Link
                href="/songs"
                className="pixel-btn bg-[#211b33] px-4 py-2 text-xs font-bold text-[#ebe7f5]"
              >
                곡 라이브러리로
              </Link>
              <Link
                href={`/editor?songId=${encodeURIComponent(song.id)}`}
                className="pixel-btn bg-violet-400 px-4 py-2 text-xs font-bold text-[#0d0b14]"
              >
                에디터에서 영상 변경
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* RESULT Overlay */}
      {phase === 'ENDED' && resultSummary ? (
        <ResultOverlay
          song={song}
          summary={resultSummary}
          isNewBest={isNewBest}
          onReplay={restartSong}
        />
      ) : null}
    </div>
  );
}
