/** Fixed MVP rhythm & 3D highway gameplay constants */

/** Fixed lookahead window (seconds) from horizon spawn to judgment line */
export const LOOKAHEAD_SEC = 3.5;

/** Fixed 3D highway world units per second */
export const ROAD_SPEED = 26;

/** Z coordinate of the judgment line in 3D space */
export const JUDGE_Z = 0;

/** Z coordinate where chord objects emerge at the horizon */
export const SPAWN_Z = JUDGE_Z - LOOKAHEAD_SEC * ROAD_SPEED; // -91

/** Z coordinate behind camera where passed objects disappear */
export const DESPAWN_Z = 10;

/** Fixed timing windows tuned for physical multi-key MIDI chord performance */
export const PERFECT_WINDOW_MS = 120;
export const GOOD_WINDOW_MS = 260;

export const PERFECT_WINDOW_SEC = PERFECT_WINDOW_MS / 1000;
export const GOOD_WINDOW_SEC = GOOD_WINDOW_MS / 1000;

/** Scoring weights */
export const SCORE_PERFECT = 1000;
export const SCORE_GOOD = 600;
export const COMBO_CAP_FOR_BONUS = 50;
export const COMBO_BONUS_PERFECT = 10;
export const COMBO_BONUS_GOOD = 5;

/** Deterministic world Z calculation from effective song time */
export function computeChordWorldZ(targetTime: number, effectiveTime: number): number {
  return JUDGE_Z - (targetTime - effectiveTime) * ROAD_SPEED;
}
