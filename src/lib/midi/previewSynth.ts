interface Voice {
  oscMain: OscillatorNode;
  oscSub: OscillatorNode;
  gain: GainNode;
}

function midiToFrequency(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/**
 * Lightweight polyphonic Web Audio electric-piano synth for local chord monitoring.
 */
export class PreviewSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voices = new Map<number, Voice>();
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
    }
  }

  public noteOn(note: number, velocity = 100): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    // Retrigger existing voice cleanly
    this.noteOff(note);

    const now = ctx.currentTime;
    const freq = midiToFrequency(note);
    const normalizedVel = Math.max(0.15, Math.min(1, velocity / 127));

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18 * normalizedVel, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.11 * normalizedVel, now + 0.22);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4200, freq * 6), now);
    filter.Q.setValueAtTime(0.8, now);

    const oscMain = ctx.createOscillator();
    oscMain.type = 'triangle';
    oscMain.frequency.setValueAtTime(freq, now);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(freq * 2, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.22, now);

    oscMain.connect(filter);
    oscSub.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    oscMain.start(now);
    oscSub.start(now);

    this.voices.set(note, { oscMain, oscSub, gain });
  }

  public noteOff(note: number): void {
    const voice = this.voices.get(note);
    if (!voice || !this.ctx) return;
    this.voices.delete(note);

    const now = this.ctx.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
    voice.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    try {
      voice.oscMain.stop(now + 0.18);
      voice.oscSub.stop(now + 0.18);
    } catch {
      // Oscillator already stopped
    }
  }

  public stopAll(): void {
    const keys = Array.from(this.voices.keys());
    for (const key of keys) {
      this.noteOff(key);
    }
  }

  public dispose(): void {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(6, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.75, this.ctx.currentTime);
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }
    return this.ctx;
  }
}
