import type { NoteEvent } from '@/types/midi';

/**
 * Physical key code -> semitone offset from base C octave.
 * Using KeyboardEvent.code ensures layout/IME independence (works even when Korean IME is active).
 */
export const KEY_CODE_TO_SEMITONE: Readonly<Record<string, number>> = {
  KeyA: 0, // C
  KeyW: 1, // C#
  KeyS: 2, // D
  KeyE: 3, // D#
  KeyD: 4, // E
  KeyF: 5, // F
  KeyT: 6, // F#
  KeyG: 7, // G
  KeyY: 8, // G#
  KeyH: 9, // A
  KeyU: 10, // A#
  KeyJ: 11, // B
  KeyK: 12, // C (+1 oct)
  KeyO: 13, // C#
  KeyL: 14, // D
  KeyP: 15, // D#
  Semicolon: 16, // E
  Quote: 17, // F
};

export const SEMITONE_TO_KEY_LABEL: Readonly<Record<number, string>> = {
  0: 'A',
  1: 'W',
  2: 'S',
  3: 'E',
  4: 'D',
  5: 'F',
  6: 'T',
  7: 'G',
  8: 'Y',
  9: 'H',
  10: 'U',
  11: 'J',
  12: 'K',
  13: 'O',
  14: 'L',
  15: 'P',
  16: ';',
  17: "'",
};

export const MIN_BASE_MIDI = 36; // C2
export const MAX_BASE_MIDI = 72; // C5
export const DEFAULT_BASE_MIDI = 48; // C3 (comfortable piano chord voicing range)

export interface VirtualKeyboardOptions {
  baseMidiNote?: number;
  onNoteEvent: (event: NoteEvent) => void;
  onBaseMidiChange?: (baseMidiNote: number) => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export class VirtualKeyboardAdapter {
  private baseMidiNote: number;
  private enabled = false;
  private pressedCodeToNote = new Map<string, number>();
  private onNoteEvent: (event: NoteEvent) => void;
  private onBaseMidiChange?: (baseMidiNote: number) => void;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;

  constructor(options: VirtualKeyboardOptions) {
    this.baseMidiNote = options.baseMidiNote ?? DEFAULT_BASE_MIDI;
    this.onNoteEvent = options.onNoteEvent;
    this.onBaseMidiChange = options.onBaseMidiChange;

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = this.releaseAll.bind(this);
  }

  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;

    if (typeof window === 'undefined') return;

    if (enabled) {
      window.addEventListener('keydown', this.boundKeyDown);
      window.addEventListener('keyup', this.boundKeyUp);
      window.addEventListener('blur', this.boundBlur);
    } else {
      window.removeEventListener('keydown', this.boundKeyDown);
      window.removeEventListener('keyup', this.boundKeyUp);
      window.removeEventListener('blur', this.boundBlur);
      this.releaseAll();
    }
  }

  public setBaseMidiNote(note: number): void {
    const clamped = Math.max(MIN_BASE_MIDI, Math.min(MAX_BASE_MIDI, note));
    if (clamped === this.baseMidiNote) return;
    this.releaseAll();
    this.baseMidiNote = clamped;
    this.onBaseMidiChange?.(this.baseMidiNote);
  }

  public getBaseMidiNote(): number {
    return this.baseMidiNote;
  }

  public releaseAll(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.pressedCodeToNote.forEach((midiNote) => {
      this.onNoteEvent({
        type: 'noteoff',
        note: midiNote,
        velocity: 0,
        timestampMs: now,
        source: 'keyboard',
      });
    });
    this.pressedCodeToNote.clear();
  }

  public dispose(): void {
    this.setEnabled(false);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (!this.enabled) return;
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isEditableElement(event.target)) return;

    if (event.code === 'KeyZ') {
      this.setBaseMidiNote(this.baseMidiNote - 12);
      return;
    }
    if (event.code === 'KeyX') {
      this.setBaseMidiNote(this.baseMidiNote + 12);
      return;
    }

    const semitone = KEY_CODE_TO_SEMITONE[event.code];
    if (semitone === undefined) return;
    if (this.pressedCodeToNote.has(event.code)) return;

    const midiNote = this.baseMidiNote + semitone;
    this.pressedCodeToNote.set(event.code, midiNote);

    this.onNoteEvent({
      type: 'noteon',
      note: midiNote,
      velocity: 100,
      timestampMs: performance.now(),
      source: 'keyboard',
    });
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const midiNote = this.pressedCodeToNote.get(event.code);
    if (midiNote === undefined) return;
    this.pressedCodeToNote.delete(event.code);

    this.onNoteEvent({
      type: 'noteoff',
      note: midiNote,
      velocity: 0,
      timestampMs: performance.now(),
      source: 'keyboard',
    });
  }
}
