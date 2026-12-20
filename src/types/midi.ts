export type InputMode = 'midi' | 'keyboard';

export type MidiConnectionStatus =
  | 'unsupported'
  | 'idle'
  | 'requesting'
  | 'denied'
  | 'connected'
  | 'no-devices';

export interface MidiDeviceInfo {
  id: string;
  name: string;
  manufacturer: string;
  state: string;
}

export interface NoteEvent {
  type: 'noteon' | 'noteoff';
  /** Standard MIDI note number (0-127, Middle C = 60) */
  note: number;
  /** Velocity normalized 0-127 */
  velocity: number;
  /** High-resolution timestamp (performance.now() clock domain, ms) */
  timestampMs: number;
  source: InputMode;
}

export interface ActiveNoteState {
  note: number;
  velocity: number;
  timestampMs: number;
  source: InputMode;
}
