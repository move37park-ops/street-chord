import type { MidiConnectionStatus, MidiDeviceInfo, NoteEvent } from '@/types/midi';

export interface MidiManagerCallbacks {
  onStatusChange?: (status: MidiConnectionStatus, errorMessage?: string) => void;
  onDevicesChange?: (devices: MidiDeviceInfo[], selectedId: string | null) => void;
  onNoteEvent?: (event: NoteEvent) => void;
  onSustainChange?: (pressed: boolean) => void;
}

export class WebMidiManager {
  private midiAccess: MIDIAccess | null = null;
  private selectedInputId: string | null = null;
  private activeInput: MIDIInput | null = null;
  private callbacks: MidiManagerCallbacks;
  private boundHandleMessage: (event: MIDIMessageEvent) => void;
  private boundHandleStateChange: () => void;

  constructor(callbacks: MidiManagerCallbacks = {}) {
    this.callbacks = callbacks;
    this.boundHandleMessage = this.handleMidiMessage.bind(this);
    this.boundHandleStateChange = this.handleStateChange.bind(this);
  }

  public static isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public async connect(): Promise<MidiConnectionStatus> {
    if (!WebMidiManager.isSupported()) {
      this.callbacks.onStatusChange?.(
        'unsupported',
        '이 브라우저는 Web MIDI API를 지원하지 않습니다. Chrome 또는 Edge 브라우저를 사용하거나 PC 키보드 가상 입력 모드를 이용해 주세요.',
      );
      return 'unsupported';
    }

    this.callbacks.onStatusChange?.('requesting');

    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      this.midiAccess = access;
      this.midiAccess.addEventListener('statechange', this.boundHandleStateChange);
      return this.syncDevices();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'MIDI 장치 접근 권한이 거부되었거나 연결에 실패했습니다.';
      this.callbacks.onStatusChange?.('denied', msg);
      return 'denied';
    }
  }

  public refresh(): MidiConnectionStatus {
    if (!this.midiAccess) {
      return 'idle';
    }
    return this.syncDevices();
  }

  public selectDevice(deviceId: string | null): void {
    this.detachActiveInput();
    this.selectedInputId = deviceId;

    if (!this.midiAccess || !deviceId) {
      this.emitDeviceList();
      return;
    }

    const input = this.midiAccess.inputs.get(deviceId) ?? null;
    if (input) {
      this.activeInput = input;
      this.activeInput.addEventListener('midimessage', this.boundHandleMessage);
      this.callbacks.onStatusChange?.('connected');
    } else {
      this.callbacks.onStatusChange?.('no-devices');
    }
    this.emitDeviceList();
  }

  public getDevices(): MidiDeviceInfo[] {
    if (!this.midiAccess) return [];
    const list: MidiDeviceInfo[] = [];
    this.midiAccess.inputs.forEach((input) => {
      list.push({
        id: input.id,
        name: input.name || 'Unnamed MIDI Device',
        manufacturer: input.manufacturer || 'Unknown',
        state: input.state,
      });
    });
    return list;
  }

  public dispose(): void {
    this.detachActiveInput();
    if (this.midiAccess) {
      this.midiAccess.removeEventListener('statechange', this.boundHandleStateChange);
      this.midiAccess = null;
    }
    this.selectedInputId = null;
  }

  private detachActiveInput(): void {
    if (this.activeInput) {
      this.activeInput.removeEventListener('midimessage', this.boundHandleMessage);
      this.activeInput = null;
    }
  }

  private handleStateChange(): void {
    this.syncDevices();
  }

  private syncDevices(): MidiConnectionStatus {
    const devices = this.getDevices();
    if (devices.length === 0) {
      this.detachActiveInput();
      this.selectedInputId = null;
      this.callbacks.onDevicesChange?.([], null);
      this.callbacks.onStatusChange?.('no-devices');
      return 'no-devices';
    }

    const stillPresent = devices.some((d) => d.id === this.selectedInputId);
    const nextId = stillPresent && this.selectedInputId ? this.selectedInputId : devices[0].id;
    this.selectDevice(nextId);
    return 'connected';
  }

  private emitDeviceList(): void {
    this.callbacks.onDevicesChange?.(this.getDevices(), this.selectedInputId);
  }

  private handleMidiMessage(event: MIDIMessageEvent): void {
    const data = event.data;
    if (!data || data.length < 2) return;

    const status = data[0];
    const command = status & 0xf0;
    const data1 = data[1];
    const data2 = data.length > 2 ? data[2] : 0;
    const timestampMs = performance.now();

    if (command === 0x90 && data2 > 0) {
      this.callbacks.onNoteEvent?.({
        type: 'noteon',
        note: data1,
        velocity: data2,
        timestampMs,
        source: 'midi',
      });
    } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
      this.callbacks.onNoteEvent?.({
        type: 'noteoff',
        note: data1,
        velocity: 0,
        timestampMs,
        source: 'midi',
      });
    } else if (command === 0xb0 && data1 === 64) {
      this.callbacks.onSustainChange?.(data2 >= 64);
    }
  }
}
