import { describe, expect, it } from 'vitest';
import { YouTubeClock } from '../youtubeClock';

describe('YouTubeClock', () => {
  it('interpolates smoothly at 60fps between discrete YouTube getCurrentTime ticks', () => {
    const clock = new YouTubeClock(0, 0);
    clock.setState('PLAYING', 10.0, 1000, 1);

    // YouTube raw time stays stuck at 10.0 for ~100ms, yet interpolated time advances smoothly
    const frame1 = clock.update(10.0, 1016, 1);
    const frame2 = clock.update(10.0, 1050, 1);
    const frame3 = clock.update(10.0, 1100, 1);

    expect(frame1.songTime).toBeCloseTo(10.016, 3);
    expect(frame2.songTime).toBeCloseTo(10.05, 3);
    expect(frame3.songTime).toBeCloseTo(10.1, 3);
    expect(frame3.didSeek).toBe(false);
  });

  it('gently corrects minor drift without triggering a seek jump', () => {
    const clock = new YouTubeClock(0, 0);
    clock.setState('PLAYING', 10.0, 1000, 1);

    // At +100ms, estimate is 10.100, YouTube reports 10.140 (+40ms drift)
    const tick = clock.update(10.14, 1100, 1);
    expect(tick.didSeek).toBe(false);
    expect(tick.songTime).toBeGreaterThan(10.1);
    expect(tick.songTime).toBeLessThan(10.14);
  });

  it('hard-snaps and signals didSeek on forward or backward seeks (>150ms)', () => {
    const clock = new YouTubeClock(0, 0);
    clock.setState('PLAYING', 10.0, 1000, 1);
    clock.update(10.0, 1050, 1);

    const forwardSeek = clock.update(25.0, 1066, 1);
    expect(forwardSeek.didSeek).toBe(true);
    expect(forwardSeek.songTime).toBeCloseTo(25.0, 3);

    const backwardSeek = clock.update(5.0, 1100, 1);
    expect(backwardSeek.didSeek).toBe(true);
    expect(backwardSeek.songTime).toBeCloseTo(5.0, 3);
  });

  it('freezes clock completely during PAUSED and BUFFERING states', () => {
    const clock = new YouTubeClock(0, 0);
    clock.setState('PLAYING', 12.0, 1000, 1);
    clock.setState('PAUSED', 12.5, 1500, 1);

    const pausedLater = clock.update(12.5, 3500, 1);
    expect(pausedLater.songTime).toBeCloseTo(12.5, 3);

    clock.setState('BUFFERING', 12.5, 3600, 1);
    const bufferingLater = clock.update(12.5, 5600, 1);
    expect(bufferingLater.songTime).toBeCloseTo(12.5, 3);
  });

  it('combines songOffsetMs and globalOffsetMs into effectiveTime', () => {
    const clock = new YouTubeClock(50, -20); // net +30ms = +0.03s
    const res = clock.setState('PLAYING', 10.0, 1000, 1);
    expect(res.songTime).toBeCloseTo(10.0, 3);
    expect(res.effectiveTime).toBeCloseTo(10.03, 3);
  });
});
