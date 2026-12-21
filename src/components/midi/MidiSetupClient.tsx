'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Keyboard,
  Piano,
  Play,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useInputContext } from '@/components/midi/InputProvider';
import { VirtualPianoBar } from '@/components/midi/VirtualPianoBar';
import {
  isExactPitchClassMatch,
  midiNoteToName,
  normalizePitchClass,
  parseChordSymbol,
  pitchClassToName,
} from '@/lib/music/chords';

const PRACTICE_SEQUENCE = ['C', 'G', 'Am', 'F'] as const;

export function MidiSetupClient() {
  const {
    inputMode,
    setInputMode,
    midiSupported,
    midiStatus,
    midiError,
    devices,
    selectedDeviceId,
    connectMidi,
    refreshMidi,
    selectMidiDevice,
    activeNotes,
    detectedChord,
    sustainPressed,
    keyboardBaseMidi,
    setKeyboardBaseMidi,
    synthEnabled,
    setSynthEnabled,
    globalOffsetMs,
    setGlobalOffsetMs,
    triggerManualNoteOn,
    triggerManualNoteOff,
    subscribeNoteEvents,
  } = useInputContext();

  const [practiceIndex, setPracticeIndex] = useState(0);
  const [practiceCompleted, setPracticeCompleted] = useState(false);

  const practiceActiveNotesRef = useRef<Set<number>>(new Set());
  const practiceIndexRef = useRef(practiceIndex);
  const practiceCompletedRef = useRef(practiceCompleted);

  useEffect(() => {
    practiceIndexRef.current = practiceIndex;
    practiceCompletedRef.current = practiceCompleted;
  }, [practiceIndex, practiceCompleted]);

  const currentPracticeChord = useMemo(() => {
    if (practiceCompleted) return null;
    return parseChordSymbol(PRACTICE_SEQUENCE[practiceIndex]);
  }, [practiceIndex, practiceCompleted]);

  useEffect(() => {
    return subscribeNoteEvents((ev) => {
      if (ev.type === 'noteon') {
        practiceActiveNotesRef.current.add(ev.note);
      } else {
        practiceActiveNotesRef.current.delete(ev.note);
      }

      if (practiceCompletedRef.current) return;
      const target = parseChordSymbol(PRACTICE_SEQUENCE[practiceIndexRef.current]);
      if (!target) return;

      if (isExactPitchClassMatch(practiceActiveNotesRef.current, target.pitchClasses)) {
        if (practiceIndexRef.current + 1 >= PRACTICE_SEQUENCE.length) {
          practiceCompletedRef.current = true;
          setPracticeCompleted(true);
        } else {
          const nextIdx = practiceIndexRef.current + 1;
          practiceIndexRef.current = nextIdx;
          setPracticeIndex(nextIdx);
        }
      }
    });
  }, [subscribeNoteEvents]);

  const activePitchClasses = useMemo(() => {
    const set = new Set<number>();
    activeNotes.forEach((n) => set.add(normalizePitchClass(n)));
    return Array.from(set).sort((a, b) => a - b);
  }, [activeNotes]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#ebe7f5]">MIDI 연결 및 테스트</h1>
          <p className="mt-1.5 text-sm text-[#9990ad]">
            USB MIDI 키보드를 연결하고 건반 입력이 정상적으로 인식되는지 확인하세요.
          </p>
        </div>

        <Link
          href="/songs"
          className="pixel-btn inline-flex items-center gap-2 bg-cyan-400 px-5 py-2.5 text-sm font-bold text-[#0d0b14] hover:bg-cyan-300"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          <span>곡 라이브러리</span>
        </Link>
      </div>

      {!midiSupported ? (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 border-2 border-violet-400 bg-violet-500/15 p-4 text-sm text-violet-200 shadow-[4px_4px_0_#07060b]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-violet-300" aria-hidden="true" />
          <div>
            <p className="font-bold">현재 브라우저에서는 Web MIDI를 지원하지 않습니다.</p>
            <p className="mt-1 text-xs text-violet-200/80">
              MIDI 키보드 연결을 위해 PC용 Chrome 또는 Edge 브라우저를 이용해 주세요. 현재는 아래
              PC 가상 키보드로 임시 테스트할 수 있습니다.
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: Connection & Input Settings */}
        <section className="space-y-5 lg:col-span-5">
          <div className="pixel-panel p-5">
            <h2 className="font-display text-sm font-bold text-[#ebe7f5]">입력 방식 선택</h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                aria-pressed={inputMode === 'midi'}
                onClick={() => setInputMode('midi')}
                className={`flex flex-col items-start gap-1.5 border-2 p-3.5 text-left transition-colors ${
                  inputMode === 'midi'
                    ? 'border-teal-300 bg-teal-400/15 text-[#ebe7f5] shadow-[3px_3px_0_#07060b]'
                    : 'border-[#3a3152] bg-[#110e1a] text-[#9990ad] hover:border-[#5b4d7d] hover:text-[#ebe7f5]'
                }`}
              >
                <Piano className="h-5 w-5 text-teal-300" aria-hidden="true" />
                <span className="text-sm font-bold">Web MIDI 키보드</span>
                <span className="text-[11px] opacity-80">실제 USB MIDI 악기 연주</span>
              </button>

              <button
                type="button"
                aria-pressed={inputMode === 'keyboard'}
                onClick={() => setInputMode('keyboard')}
                className={`flex flex-col items-start gap-1.5 border-2 p-3.5 text-left transition-colors ${
                  inputMode === 'keyboard'
                    ? 'border-cyan-400 bg-cyan-400/15 text-[#ebe7f5] shadow-[3px_3px_0_#07060b]'
                    : 'border-[#3a3152] bg-[#110e1a] text-[#9990ad] hover:border-[#5b4d7d] hover:text-[#ebe7f5]'
                }`}
              >
                <Keyboard className="h-5 w-5 text-cyan-300" aria-hidden="true" />
                <span className="text-sm font-bold">PC 가상 키보드</span>
                <span className="text-[11px] opacity-80">QWERTY 건반 + 마우스 클릭</span>
              </button>
            </div>
          </div>

          <div className="pixel-panel p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#ebe7f5]">MIDI 장치 연결</h2>
              <span className="font-mono-code border border-[#3f3657] bg-[#110e1a] px-2 py-0.5 text-[11px] text-[#c5bdd6]">
                {midiStatus}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#9990ad]">
              USB 케이블로 MIDI 키보드를 연결한 뒤 아래 버튼을 눌러주세요.
            </p>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={!midiSupported}
                onClick={() => void connectMidi()}
                className="pixel-btn flex-1 bg-teal-300 px-4 py-2.5 text-xs font-bold text-[#0d0b14] hover:bg-teal-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                MIDI 장치 연결하기
              </button>
              <button
                type="button"
                aria-label="MIDI 장치 목록 새로고침"
                disabled={!midiSupported}
                onClick={refreshMidi}
                className="border-2 border-[#3f3657] bg-[#110e1a] px-3 py-2.5 text-[#ebe7f5] hover:border-violet-400 disabled:opacity-40"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {midiError ? <p className="mt-3 text-xs text-rose-400">{midiError}</p> : null}

            <div className="mt-4">
              <label
                htmlFor="midi-device-select"
                className="block text-xs font-bold text-[#9990ad]"
              >
                감지된 MIDI 입력 장치 ({devices.length}개)
              </label>
              <select
                id="midi-device-select"
                value={selectedDeviceId ?? ''}
                onChange={(e) => selectMidiDevice(e.target.value)}
                disabled={devices.length === 0}
                className="mt-1.5 w-full border-2 border-[#3f3657] bg-[#110e1a] px-3 py-2.5 text-xs text-[#ebe7f5] disabled:opacity-50"
              >
                {devices.length === 0 ? (
                  <option value="">연결된 MIDI 장치가 없습니다.</option>
                ) : (
                  devices.map((device) => (
                    <option key={device.id} value={device.id}>
                      {device.name} ({device.manufacturer})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="pixel-panel space-y-4 p-5">
            <h2 className="font-display text-sm font-bold text-[#ebe7f5]">오디오 및 싱크 설정</h2>

            <div className="flex items-center justify-between gap-3 border-2 border-[#312945] bg-[#110e1a] p-3">
              <div>
                <p className="text-xs font-bold text-[#ebe7f5]">내장 피아노 사운드</p>
                <p className="text-[11px] text-[#9990ad]">
                  입력한 음을 내장 피아노 소리로 재생합니다. 자체 음원이 있는 디지털 피아노 사용 시
                  OFF를 권장합니다.
                </p>
              </div>
              <button
                type="button"
                aria-pressed={synthEnabled}
                onClick={() => setSynthEnabled(!synthEnabled)}
                className={`inline-flex items-center gap-1.5 border-2 px-3 py-1.5 text-xs font-bold ${
                  synthEnabled
                    ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                    : 'border-[#3f3657] bg-[#1a1628] text-[#9990ad]'
                }`}
              >
                {synthEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{synthEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="global-offset-range" className="font-bold text-[#ebe7f5]">
                  글로벌 싱크 오프셋
                </label>
                <span className="font-mono-code font-bold text-violet-300">
                  {globalOffsetMs >= 0 ? `+${globalOffsetMs}` : globalOffsetMs} ms
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#9990ad]">
                블루투스 스피커나 오디오 지연에 맞춰 판정 타이밍을 보정합니다. 양수는 판정을 늦추고,
                음수는 앞당깁니다.
              </p>
              <input
                id="global-offset-range"
                type="range"
                min={-250}
                max={250}
                step={5}
                value={globalOffsetMs}
                onChange={(e) => setGlobalOffsetMs(Number(e.target.value))}
                className="mt-2 w-full"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setGlobalOffsetMs(globalOffsetMs - 10)}
                  className="border-2 border-[#3f3657] bg-[#110e1a] px-2.5 py-1 font-bold text-[#c5bdd6] hover:text-white"
                >
                  -10ms
                </button>
                <button
                  type="button"
                  onClick={() => setGlobalOffsetMs(0)}
                  className="border-2 border-[#3f3657] bg-[#110e1a] px-2.5 py-1 font-bold text-[#c5bdd6] hover:text-white"
                >
                  0ms로 초기화
                </button>
                <button
                  type="button"
                  onClick={() => setGlobalOffsetMs(globalOffsetMs + 10)}
                  className="border-2 border-[#3f3657] bg-[#110e1a] px-2.5 py-1 font-bold text-[#c5bdd6] hover:text-white"
                >
                  +10ms
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Live Monitor, Piano Bar, and 4-Chord Recognition Test */}
        <section className="space-y-5 lg:col-span-7">
          <div className="pixel-panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#ebe7f5]">실시간 입력 모니터</h2>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#9990ad]">기준 옥타브:</span>
                <button
                  type="button"
                  onClick={() => setKeyboardBaseMidi(keyboardBaseMidi - 12)}
                  className="border-2 border-[#3f3657] bg-[#110e1a] px-2 py-0.5 font-bold text-[#ebe7f5] hover:border-violet-400"
                >
                  -1 Oct (Z)
                </button>
                <span className="font-display font-bold text-violet-300">
                  {midiNoteToName(keyboardBaseMidi)}
                </span>
                <button
                  type="button"
                  onClick={() => setKeyboardBaseMidi(keyboardBaseMidi + 12)}
                  className="border-2 border-[#3f3657] bg-[#110e1a] px-2 py-0.5 font-bold text-[#ebe7f5] hover:border-violet-400"
                >
                  +1 Oct (X)
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="border-2 border-teal-400/50 bg-[#11191d] p-4 text-center">
                <p className="text-[11px] font-bold text-[#9990ad]">인식된 코드</p>
                <p
                  className="font-mono-code mt-1 text-3xl font-bold text-teal-300"
                  aria-live="polite"
                >
                  {detectedChord ? detectedChord.symbol : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#9990ad]">
                  {detectedChord
                    ? detectedChord.isInversion
                      ? '전위(Inversion) 인식됨'
                      : '기본 위치(Root Position)'
                    : '코드 구성음 3개 이상을 동시에 눌러주세요.'}
                </p>
              </div>

              <div className="pixel-panel-dark p-4">
                <p className="text-[11px] font-bold text-[#9990ad]">입력 중인 음 (MIDI)</p>
                <p className="font-mono-code mt-2 text-sm font-bold text-[#ebe7f5]">
                  {activeNotes.length > 0
                    ? activeNotes.map((n) => `${midiNoteToName(n)}(${n})`).join(', ')
                    : '입력 대기 중...'}
                </p>
              </div>

              <div className="pixel-panel-dark p-4">
                <p className="text-[11px] font-bold text-[#9990ad]">활성 Pitch Class</p>
                <p className="font-mono-code mt-2 text-sm font-bold text-violet-300">
                  {activePitchClasses.length > 0
                    ? activePitchClasses.map((pc) => pitchClassToName(pc)).join(' · ')
                    : '—'}
                </p>
                <p className="mt-1 text-[11px] text-[#6f6685]">
                  Sustain 페달: {sustainPressed ? '눌림' : '해제'}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <VirtualPianoBar
                baseMidi={keyboardBaseMidi}
                activeNotes={activeNotes}
                targetPitchClasses={currentPracticeChord?.pitchClasses ?? []}
                showKeyboardHints={inputMode === 'keyboard'}
                onNoteOn={triggerManualNoteOn}
                onNoteOff={triggerManualNoteOff}
              />
            </div>

            {inputMode === 'keyboard' ? (
              <p className="mt-3 text-xs text-[#9990ad]">
                PC 키보드 안내: 흰 건반 <span className="font-mono-code text-[#ebe7f5]">A S D F G H J K L ;</span> ·
                검은 건반 <span className="font-mono-code text-[#ebe7f5]">W E T Y U O P</span> ·
                옥타브 이동 <span className="font-mono-code text-[#ebe7f5]">Z / X</span> (예: C 코드는{' '}
                <span className="font-mono-code font-bold text-violet-300">A + D + G</span> 동시 입력)
              </p>
            ) : null}
          </div>

          <div className="pixel-panel p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-bold text-[#ebe7f5]">
                  코드 인식 테스트 (C → G → Am → F)
                </h2>
                <p className="mt-0.5 text-xs text-[#9990ad]">
                  화면에 표시되는 코드를 순서대로 연주해 정상 인식되는지 확인합니다.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setPracticeIndex(0);
                  setPracticeCompleted(false);
                }}
                className="inline-flex items-center gap-1 border-2 border-[#3f3657] bg-[#110e1a] px-3 py-1.5 text-xs font-bold text-[#c5bdd6] hover:border-violet-400 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>다시 테스트하기</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-3">
              {PRACTICE_SEQUENCE.map((sym, idx) => {
                const parsed = parseChordSymbol(sym);
                const done = practiceCompleted || idx < practiceIndex;
                const active = !practiceCompleted && idx === practiceIndex;

                return (
                  <div
                    key={sym}
                    className={`border-2 p-3 text-center transition-colors ${
                      done
                        ? 'border-teal-300 bg-teal-400/15'
                        : active
                          ? 'border-violet-400 bg-violet-500/20 shadow-[3px_3px_0_#07060b]'
                          : 'border-[#312945] bg-[#110e1a] opacity-60'
                    }`}
                  >
                    <p className="font-mono-code text-xl font-bold text-[#ebe7f5]">{sym}</p>
                    <p className="font-mono-code mt-1 text-[11px] text-[#c5bdd6]">
                      {parsed?.noteNames.join(' · ')}
                    </p>
                    {done ? (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-teal-300">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        완료
                      </p>
                    ) : active ? (
                      <p className="mt-1.5 text-[11px] font-bold text-violet-300">지금 입력하세요</p>
                    ) : (
                      <p className="mt-1.5 text-[11px] text-[#6f6685]">다음 코드 대기 중</p>
                    )}
                  </div>
                );
              })}
            </div>

            {practiceCompleted ? (
              <div className="mt-4 flex items-center justify-between border-2 border-teal-300 bg-teal-400/15 px-4 py-3 text-xs text-teal-200">
                <span className="font-bold">
                  모든 코드 인식 테스트를 통과했습니다. 이제 곡을 선택해 연주를 시작해 보세요.
                </span>
                <Link
                  href="/songs"
                  className="pixel-btn bg-teal-300 px-3 py-1.5 font-bold text-[#0d0b14] hover:bg-teal-200"
                >
                  곡 라이브러리 보기 →
                </Link>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
