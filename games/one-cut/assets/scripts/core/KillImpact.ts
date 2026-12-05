/**
 * Pure timing contract for the five-layer kill impact.
 *
 * This class deliberately has no cc / engine imports. It is the single
 * authority for hitstop, flash, split, shard/ink counts and slow-mo so the
 * visual controller and the Node test cannot drift apart.
 */
export interface KillPhase {
  /** Required hitstop duration in milliseconds. */
  hitstopMs: number;
  /** One-frame enemy flash; true only in [0, 16). */
  flash: boolean;
  /** 0..1 paper split progress, reaches 1 at 120ms. */
  split: number;
  /** 0..1 shard/ink particle progress, reaches 1 at 200ms. */
  shardT: number;
  /** 0..1 blade-arc reveal, reaches 1 at 300ms. */
  bladeT: number;
  /** Actual number of paper shards to activate from the pool. */
  shardCount: number;
  /** Actual number of ink drops to emit. */
  inkCount: number;
  /** Perfect-only screen crack, 120..450ms. */
  crack: boolean;
  /** Perfect-only slow-mo, after hitstop for 180ms. */
  slowMo: boolean;
  /** World-only camera shake in px; HUD must not follow. */
  shakePx: number;
  /** Perfect-only punch-in fraction (0.03-0.05). */
  zoom: number;
}

const HITSTOP_NORMAL = 50;
const HITSTOP_PERFECT = 60;
const FLASH_MS = 16;
const SPLIT_MS = 120;
const SHARD_MS = 200;
const BLADE_MS = 300;
const SLOWMO_MS = 180;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export class KillImpact {
  /** GameClock scale at a real-time offset after the hit. */
  gameScaleAt(tMs: number, perfect: boolean): number {
    const hitstop = perfect ? HITSTOP_PERFECT : HITSTOP_NORMAL;
    if (tMs < hitstop) return 0.03;
    if (perfect && tMs < hitstop + SLOWMO_MS) return 0.35;
    return 1;
  }

  /** Phase values for rendering at a real-time offset after the hit. */
  phaseAt(tMs: number, perfect: boolean): KillPhase {
    const hitstopMs = perfect ? HITSTOP_PERFECT : HITSTOP_NORMAL;
    const split = clamp01(tMs / SPLIT_MS);
    const shardT = clamp01(tMs / SHARD_MS);
    const bladeT = clamp01(tMs / BLADE_MS);
    return {
      hitstopMs,
      flash: tMs >= 0 && tMs < FLASH_MS,
      split,
      shardT,
      bladeT,
      shardCount: perfect ? 8 : 6,
      inkCount: perfect ? 12 : 10,
      crack: perfect && tMs >= SPLIT_MS && tMs <= 450,
      slowMo: perfect && tMs >= hitstopMs && tMs < hitstopMs + SLOWMO_MS,
      shakePx: perfect ? 6 : 3,
      zoom: perfect ? 0.04 : 0,
    };
  }
}
