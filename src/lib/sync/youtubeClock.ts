export type YouTubeClockState = 'IDLE' | 'PLAYING' | 'PAUSED' | 'BUFFERING' | 'ENDED';

export interface ClockUpdateResult {
  /** Smoothed raw YouTube playback position (seconds) */
  songTime: number;
  /** Offset-calibrated rhythm time used identically by 3D renderer and JudgmentEngine */
  effectiveTime: number;
  /** True when a seek/discontinuity (>150ms jump) occurred on this update */
  didSeek: boolean;
  /** Previous effectiveTime before seek, when didSeek is true */
  previousEffectiveTime: number;
}

const HARD_SNAP_THRESHOLD_SEC = 0.15;
const SOFT_DRIFT_DEADZONE_SEC = 0.015;
const SOFT_CORRECTION_GAIN = 0.25;

/**
 * Hybrid High-Resolution YouTube Clock Interpolator.
 *
 * YouTube's getCurrentTime() updates internally at ~4-10 Hz.
 * This clock extrapolates smoothly at 60fps via performance.now() during PLAYING,
 * applies gentle PLL drift correction whenever YouTube's clock ticks,
 * hard-snaps on seeks/tab switches (>150ms), and freezes cleanly during PAUSED/BUFFERING.
 */
export class YouTubeClock {
  private state: YouTubeClockState = 'IDLE';
  private anchorVideoTime = 0;
  private anchorPerfMs = 0;
  private lastRawVideoTime = 0;
  private playbackRate = 1;
  private songOffsetMs = 0;
  private globalOffsetMs = 0;
  private lastEffectiveTime = 0;

  constructor(songOffsetMs = 0, globalOffsetMs = 0) {
    this.songOffsetMs = songOffsetMs;
    this.globalOffsetMs = globalOffsetMs;
  }

  public setOffsets(songOffsetMs: number, globalOffsetMs: number): void {
    this.songOffsetMs = songOffsetMs;
    this.globalOffsetMs = globalOffsetMs;
  }

  public getTotalOffsetSec(): number {
    return (this.songOffsetMs + this.globalOffsetMs) / 1000;
  }

  public getState(): YouTubeClockState {
    return this.state;
  }

  public reset(initialVideoTime = 0, nowPerfMs = 0): void {
    this.state = 'IDLE';
    this.anchorVideoTime = Math.max(0, initialVideoTime);
    this.anchorPerfMs = nowPerfMs;
    this.lastRawVideoTime = this.anchorVideoTime;
    this.lastEffectiveTime = this.anchorVideoTime + this.getTotalOffsetSec();
  }

  public setState(
    nextState: YouTubeClockState,
    rawVideoTime: number,
    nowPerfMs: number,
    playbackRate = 1,
  ): ClockUpdateResult {
    const prevEffective = this.lastEffectiveTime;
    const clampedRaw = Math.max(0, rawVideoTime);
    this.playbackRate = playbackRate > 0 ? playbackRate : 1;

    const currentEstimate = this.estimateSongTime(nowPerfMs);
    const jump = Math.abs(clampedRaw - currentEstimate);
    const didSeek = this.state !== 'IDLE' && jump > HARD_SNAP_THRESHOLD_SEC;

    this.state = nextState;
    this.anchorVideoTime = clampedRaw;
    this.anchorPerfMs = nowPerfMs;
    this.lastRawVideoTime = clampedRaw;

    const effectiveTime = clampedRaw + this.getTotalOffsetSec();
    this.lastEffectiveTime = effectiveTime;

    return {
      songTime: clampedRaw,
      effectiveTime,
      didSeek,
      previousEffectiveTime: prevEffective,
    };
  }

  public update(
    rawVideoTime: number,
    nowPerfMs: number,
    playbackRate = 1,
  ): ClockUpdateResult {
    const prevEffective = this.lastEffectiveTime;
    const clampedRaw = Math.max(0, rawVideoTime);
    this.playbackRate = playbackRate > 0 ? playbackRate : 1;

    if (this.state !== 'PLAYING') {
      const jump = Math.abs(clampedRaw - this.anchorVideoTime);
      const didSeek = jump > HARD_SNAP_THRESHOLD_SEC;
      this.anchorVideoTime = clampedRaw;
      this.anchorPerfMs = nowPerfMs;
      this.lastRawVideoTime = clampedRaw;
      const effectiveTime = clampedRaw + this.getTotalOffsetSec();
      this.lastEffectiveTime = effectiveTime;

      return {
        songTime: clampedRaw,
        effectiveTime,
        didSeek,
        previousEffectiveTime: prevEffective,
      };
    }

    let estimated = this.estimateSongTime(nowPerfMs);
    let didSeek = false;

    const rawChanged = Math.abs(clampedRaw - this.lastRawVideoTime) > 0.0005;
    if (rawChanged) {
      this.lastRawVideoTime = clampedRaw;
      const drift = clampedRaw - estimated;

      if (Math.abs(drift) > HARD_SNAP_THRESHOLD_SEC) {
        // Seek or buffer stall jump: snap immediately
        this.anchorVideoTime = clampedRaw;
        this.anchorPerfMs = nowPerfMs;
        estimated = clampedRaw;
        didSeek = true;
      } else if (Math.abs(drift) > SOFT_DRIFT_DEADZONE_SEC) {
        // Gentle PLL convergence without visual stutter
        const corrected = estimated + drift * SOFT_CORRECTION_GAIN;
        this.anchorVideoTime = corrected;
        this.anchorPerfMs = nowPerfMs;
        estimated = corrected;
      }
    } else if (estimated - clampedRaw > 0.45) {
      // Safety net: if YouTube stopped advancing without firing BUFFERING yet, clamp drift
      this.anchorVideoTime = clampedRaw;
      this.anchorPerfMs = nowPerfMs;
      estimated = clampedRaw;
    }

    const effectiveTime = estimated + this.getTotalOffsetSec();
    this.lastEffectiveTime = effectiveTime;

    return {
      songTime: estimated,
      effectiveTime,
      didSeek,
      previousEffectiveTime: prevEffective,
    };
  }

  public getCurrentEffectiveTime(nowPerfMs: number): number {
    return this.estimateSongTime(nowPerfMs) + this.getTotalOffsetSec();
  }

  private estimateSongTime(nowPerfMs: number): number {
    if (this.state !== 'PLAYING') {
      return this.anchorVideoTime;
    }
    const elapsedSec = Math.max(0, (nowPerfMs - this.anchorPerfMs) / 1000);
    return this.anchorVideoTime + elapsedSec * this.playbackRate;
  }
}
