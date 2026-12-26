/** Mochiko ("Her") pure Softness machine — mirrors berries.ts.
 *
 * Softness 0..100 life bar.
 * Decay baseline ~1/75 s (full drain ~2m30s); faster in rain, slower near hearth/lantern/sun.
 * Feed strawberry +25 (once per berry slot, respects gift neutrality).
 * Kiss verb +35 (20 s cooldown, also revives from Dormant).
 * States: Soft → Stiff → Cracked (naps) → Dormant (revive kiss required).
 * Tiers (smooches): 1 greet / 5 follow / 12 bring berries / 25 hamster ride + duet + photo.
 */

export type SoftState = 'soft' | 'stiff' | 'cracked' | 'dormant';
export interface SoftEnv {
  rain: number; // 0..1 smoothed
  night: number; // 0..1 (dusk→night)
  nearHearth: boolean;
  nearLantern: boolean;
  sun: boolean;
  zone: 'meadow' | 'hollow' | 'forest' | 'lagoon' | 'stars' | string;
}
export interface HerMachine {
  softness: number; // 0..100
  state: SoftState;
  smooches: number;
  kissedAt: number; // last kiss timestamp (ms); 0 = never
  fedAt: number; // last feed timestamp (ms)
  revivedAt: number; // last revive timestamp (ms)
  carry: boolean;
  dead: boolean; // Dormant and not revived → needs kiss
}

export const MAX_SOFTNESS = 100;
export const MIN_SOFTNESS = 0;

/** Baseline decay per second (~1/75 ≈ 1.33 / 100 per s = ~75 s per 1 pt, ~2m30 full). */
export const BASE_DECAY = 0.0133; // per second per % point → ~75s to lose 1 pt

export const SOFT_THRESH = 70; // Soft → Stiff passes below
export const STIFF_THRESH = 40; // Stiff → Cracked passes below
export const CRACKED_THRESH = 15; // Cracked → Dormant passes below

export const KISS_COOLDOWN = 20_000; // ms
export const KISS_GAIN = 35;
export const FEED_GAIN = 25;
export const FLOWER_GAIN = 15;

/** Tier thresholds for affection (smooches). */
export const TIER_GREET = 1;
export const TIER_FOLLOW = 5;
export const TIER_BERRY = 12;
export const TIER_RIDE = 25;

/** Env modifiers to decay rate (multiplier on BASE_DECAY per second). */
export function decayRate(env: SoftEnv): number {
  let r = BASE_DECAY;
  // Rain: faster decay
  r += env.rain * 0.02; // +up to 0.02 / s (near double at full rain)
  // Night / dusk: slightly faster
  r += env.night * 0.004;
  // Warmth sources slow decay
  if (env.nearHearth) r *= 0.35;
  else if (env.nearLantern) r *= 0.55;
  else if (env.sun) r *= 0.7;
  // Zone: stars island slower (magic warmth)
  if (env.zone === 'stars') r *= 0.85;
  return r;
}

/** Tick softness over dt (seconds). Returns new softness (clamped). */
export function tickSoftness(s: number, dt: number, env: SoftEnv): number {
  if (s <= MIN_SOFTNESS) return MIN_SOFTNESS;
  // decayRate returns fraction of bar lost per second; multiply by 100 for 0..100 scale
  const loss = decayRate(env) * dt * 100;
  return Math.max(MIN_SOFTNESS, s - loss);
}

/** Apply kiss (if off cooldown). Returns new softness + whether it triggered a revive from Dormant. */
export function kissMachine(m: HerMachine, now = Date.now()): { softness: number; revived: boolean; cooled: boolean } {
  if (now - m.kissedAt < KISS_COOLDOWN) return { softness: m.softness, revived: false, cooled: true };
  const wasDormant = m.state === 'dormant';
  const newSoft = Math.min(MAX_SOFTNESS, m.softness + KISS_GAIN);
  const revived = wasDormant && newSoft > CRACKED_THRESH;
  // newState derived implicitly from returned softness
  return {
    softness: newSoft,
    revived,
    cooled: false,
  };
}

/** Apply strawberry feed (once per bubble). */
export function feedMachine(m: HerMachine): { softness: number; fed: boolean } {
  // Feed is allowed any time; resets to full-soft rarely (only if below threshold)
  const newSoft = Math.min(MAX_SOFTNESS, m.softness + FEED_GAIN);
  return { softness: newSoft, fed: true };
}

/** Derive state from softness value. */
export function stateOf(s: number): SoftState {
  if (s <= CRACKED_THRESH) return 'dormant';
  if (s <= STIFF_THRESH) return 'cracked';
  if (s <= SOFT_THRESH) return 'stiff';
  return 'soft';
}

/** New machine (default full softness = 100, state soft). */
export function newHer(): HerMachine {
  return {
    softness: MAX_SOFTNESS,
    state: 'soft',
    smooches: 0,
    kissedAt: 0,
    fedAt: 0,
    revivedAt: 0,
    carry: false,
    dead: false,
  };
}

/** Rebuild state from softness (use after load / tick). */
export function rebuildHero(m: HerMachine): HerMachine {
  const s = Math.max(MIN_SOFTNESS, Math.min(MAX_SOFTNESS, m.softness));
  return { ...m, softness: s, state: stateOf(s), dead: m.state === 'dormant' && s <= CRACKED_THRESH };
}

/** Tier label for a given smooches count. */
export function tierOf(smooches: number): 'none' | 'greet' | 'follow' | 'berry' | 'ride' | 'duet' | 'photo' {
  if (smooches >= TIER_RIDE) return 'ride';
  if (smooches >= TIER_BERRY) return 'berry';
  if (smooches >= TIER_FOLLOW) return 'follow';
  if (smooches >= TIER_GREET) return 'greet';
  return 'none';
}
