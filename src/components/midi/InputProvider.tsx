'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { WebMidiManager } from '@/lib/midi/midiManager';
import { PreviewSynth } from '@/lib/midi/previewSynth';
import {
  DEFAULT_BASE_MIDI,
  VirtualKeyboardAdapter,
} from '@/lib/midi/virtualKeyboard';
import { detectChordFromNotes, type DetectedChord } from '@/lib/music/chords';
import {
  getUserSettingsClientSnapshot,
  getUserSettingsServerSnapshot,
  saveUserSettings,
  subscribeUserSettings,
} from '@/lib/storage/settingsStore';
import type {
  InputMode,
  MidiConnectionStatus,
  MidiDeviceInfo,
  NoteEvent,
} from '@/types/midi';

export type NoteEventListener = (event: NoteEvent) => void;

const subscribeNoop = () => () => {};
const getMidiSupportedClient = () => WebMidiManager.isSupported();
const getMidiSupportedServer = () => true;

interface InputContextValue {
  inputMode: InputMode;
  setInputMode: (mode: InputMode) => void;
  midiSupported: boolean;
  midiStatus: MidiConnectionStatus;
  midiError: string | null;
  devices: MidiDeviceInfo[];
  selectedDeviceId: string | null;
  connectMidi: () => Promise<MidiConnectionStatus>;
  refreshMidi: () => void;
  selectMidiDevice: (deviceId: string) => void;
  activeNotes: number[];
  detectedChord: DetectedChord | null;
  sustainPressed: boolean;
  keyboardBaseMidi: number;
  setKeyboardBaseMidi: (note: number) => void;
  synthEnabled: boolean;
  setSynthEnabled: (enabled: boolean) => void;
  globalOffsetMs: number;
  setGlobalOffsetMs: (offsetMs: number) => void;
  triggerManualNoteOn: (note: number) => void;
  triggerManualNoteOff: (note: number) => void;
  subscribeNoteEvents: (listener: NoteEventListener) => () => void;
}

const InputContext = createContext<InputContextValue | null>(null);

export function InputProvider({ children }: { children: React.ReactNode }) {
  const settings = useSyncExternalStore(
    subscribeUserSettings,
    getUserSettingsClientSnapshot,
    getUserSettingsServerSnapshot,
  );
  const midiSupported = useSyncExternalStore(
    subscribeNoop,
    getMidiSupportedClient,
    getMidiSupportedServer,
  );

  // If browser lacks Web MIDI support, transparently operate in keyboard mode
  const effectiveInputMode: InputMode = midiSupported ? settings.inputMode : 'keyboard';

  const [rawMidiStatus, setRawMidiStatus] = useState<MidiConnectionStatus>('idle');
  const [rawMidiError, setRawMidiError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MidiDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [activeNotes, setActiveNotes] = useState<number[]>([]);
  const [sustainPressed, setSustainPressed] = useState<boolean>(false);
  const [keyboardBaseMidi, setKeyboardBaseMidiState] = useState<number>(DEFAULT_BASE_MIDI);

  const midiStatus: MidiConnectionStatus = midiSupported ? rawMidiStatus : 'unsupported';
  const midiError: string | null = midiSupported
    ? rawMidiError
    : '현재 브라우저는 Web MIDI API를 지원하지 않습니다. PC 키보드 가상 입력 모드로 자동 전환되었습니다.';

  const activeNoteSetRef = useRef<Set<number>>(new Set());
  const listenersRef = useRef<Set<NoteEventListener>>(new Set());
  const midiManagerRef = useRef<WebMidiManager | null>(null);
  const virtualKbdRef = useRef<VirtualKeyboardAdapter | null>(null);
  const synthRef = useRef<PreviewSynth | null>(null);
  const effectiveInputModeRef = useRef<InputMode>(effectiveInputMode);

  useEffect(() => {
    effectiveInputModeRef.current = effectiveInputMode;
    virtualKbdRef.current?.setEnabled(effectiveInputMode === 'keyboard');
  }, [effectiveInputMode]);

  useEffect(() => {
    synthRef.current?.setEnabled(settings.synthEnabled);
  }, [settings.synthEnabled]);

  const dispatchNoteEvent = useCallback((event: NoteEvent) => {
    const active = activeNoteSetRef.current;

    if (event.type === 'noteon') {
      active.add(event.note);
      synthRef.current?.noteOn(event.note, event.velocity);
    } else {
      active.delete(event.note);
      synthRef.current?.noteOff(event.note);
    }

    // Synchronous dispatch to real-time consumers (JudgmentEngine / ChartEditor) with zero React lag
    listenersRef.current.forEach((listener) => {
      listener(event);
    });

    setActiveNotes(Array.from(active).sort((a, b) => a - b));
  }, []);

  // Initialize hardware MIDI manager, virtual PC keyboard adapter, and preview synth once
  useEffect(() => {
    const synth = new PreviewSynth();
    synth.setEnabled(getUserSettingsClientSnapshot().synthEnabled);
    synthRef.current = synth;

    const virtualKbd = new VirtualKeyboardAdapter({
      baseMidiNote: DEFAULT_BASE_MIDI,
      onNoteEvent: dispatchNoteEvent,
      onBaseMidiChange: (nextBase) => setKeyboardBaseMidiState(nextBase),
    });
    virtualKbd.setEnabled(effectiveInputModeRef.current === 'keyboard');
    virtualKbdRef.current = virtualKbd;

    const midiManager = new WebMidiManager({
      onStatusChange: (status, errMsg) => {
        setRawMidiStatus(status);
        setRawMidiError(errMsg ?? null);
      },
      onDevicesChange: (list, selectedId) => {
        setDevices(list);
        setSelectedDeviceId(selectedId);
      },
      onNoteEvent: (ev) => {
        dispatchNoteEvent(ev);
      },
      onSustainChange: (pressed) => {
        setSustainPressed(pressed);
      },
    });
    midiManagerRef.current = midiManager;

    return () => {
      virtualKbd.dispose();
      midiManager.dispose();
      synth.dispose();
    };
  }, [dispatchNoteEvent]);

  const setInputMode = useCallback((mode: InputMode) => {
    const curr = getUserSettingsClientSnapshot();
    saveUserSettings({ ...curr, inputMode: mode });
  }, []);

  const setSynthEnabled = useCallback((enabled: boolean) => {
    const curr = getUserSettingsClientSnapshot();
    saveUserSettings({ ...curr, synthEnabled: enabled });
  }, []);

  const setGlobalOffsetMs = useCallback((offsetMs: number) => {
    const clamped = Math.max(-250, Math.min(250, Math.round(offsetMs)));
    const curr = getUserSettingsClientSnapshot();
    saveUserSettings({ ...curr, globalOffsetMs: clamped });
  }, []);

  const connectMidi = useCallback(async () => {
    if (!midiManagerRef.current) return 'idle' as MidiConnectionStatus;
    const status = await midiManagerRef.current.connect();
    if (status === 'connected') {
      setInputMode('midi');
    }
    return status;
  }, [setInputMode]);

  const refreshMidi = useCallback(() => {
    midiManagerRef.current?.refresh();
  }, []);

  const selectMidiDevice = useCallback((deviceId: string) => {
    midiManagerRef.current?.selectDevice(deviceId);
  }, []);

  const setKeyboardBaseMidi = useCallback((note: number) => {
    virtualKbdRef.current?.setBaseMidiNote(note);
  }, []);

  const triggerManualNoteOn = useCallback(
    (note: number) => {
      dispatchNoteEvent({
        type: 'noteon',
        note,
        velocity: 100,
        timestampMs: performance.now(),
        source: effectiveInputModeRef.current,
      });
    },
    [dispatchNoteEvent],
  );

  const triggerManualNoteOff = useCallback(
    (note: number) => {
      dispatchNoteEvent({
        type: 'noteoff',
        note,
        velocity: 0,
        timestampMs: performance.now(),
        source: effectiveInputModeRef.current,
      });
    },
    [dispatchNoteEvent],
  );

  const subscribeNoteEvents = useCallback((listener: NoteEventListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const detectedChord = useMemo(() => detectChordFromNotes(activeNotes), [activeNotes]);

  const value = useMemo<InputContextValue>(
    () => ({
      inputMode: effectiveInputMode,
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
      synthEnabled: settings.synthEnabled,
      setSynthEnabled,
      globalOffsetMs: settings.globalOffsetMs,
      setGlobalOffsetMs,
      triggerManualNoteOn,
      triggerManualNoteOff,
      subscribeNoteEvents,
    }),
    [
      effectiveInputMode,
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
      settings.synthEnabled,
      setSynthEnabled,
      settings.globalOffsetMs,
      setGlobalOffsetMs,
      triggerManualNoteOn,
      triggerManualNoteOff,
      subscribeNoteEvents,
    ],
  );

  return <InputContext.Provider value={value}>{children}</InputContext.Provider>;
}

export function useInputContext(): InputContextValue {
  const ctx = useContext(InputContext);
  if (!ctx) {
    throw new Error('useInputContext must be used inside <InputProvider>');
  }
  return ctx;
}
