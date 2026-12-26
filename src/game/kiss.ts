/** Kiss choreography — pure timeline shared by the island characters and director.
 *
 * All timings and thresholds live here so components only sample values.
 * Every numeric pose value is normalized to 0..1; `twirl` is full turns and
 * `flight` is the far-kiss heart's progress from launch to catch.
 */

export type KissMode = 'near' | 'carry' | 'far';

export const KISS_REACH = 1.85;
export const KISS_DURATION_MS = 1400;
export const KISS_CALM_DURATION_MS = 600;
export const KISS_CONTACT_MS = 550;
export const KISS_CALM_CONTACT_MS = 300;
export const KISS_FAR_LAUNCH_MS = 300;
export const KISS_FAR_ARRIVAL_MS = 1150;

export interface KissFrame {
  mode: KissMode;
  elapsedMs: number;
  done: boolean;
  contact: boolean;
  faceTurn: number;
  anticipation: number;
  lean: number;
  hop: number;
  tiptoe: number;
  squash: number;
  recoil: number;
  eyesClosed: number;
  happy: number;
  blush: number;
  twirl: number;
  ring: number;
  blow: number;
  flight: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const ramp = (t: number, from: number, to: number) => (to <= from ? (t >= to ? 1 : 0) : smooth((t - from) / (to - from)));
const bump = (t: number, from: number, peak: number, to: number) => {
  if (t <= from || t >= to) return 0;
  return t <= peak ? ramp(t, from, peak) : 1 - ramp(t, peak, to);
};

export function classifyKiss(carry: boolean, distance: number): KissMode {
  if (carry) return 'carry';
  return distance <= KISS_REACH ? 'near' : 'far';
}

export function kissTimeline(
  mode: KissMode,
  elapsedMs: number,
  options: { calm?: boolean; revived?: boolean } = {},
): KissFrame {
  const calm = Boolean(options.calm);
  const revived = Boolean(options.revived);
  const duration = calm ? KISS_CALM_DURATION_MS : KISS_DURATION_MS;
  const contactAt = calm ? KISS_CALM_CONTACT_MS : mode === 'far' ? KISS_FAR_ARRIVAL_MS : KISS_CONTACT_MS;
  const t = Math.max(0, Math.min(elapsedMs, duration));
  const contact = t >= contactAt;
  const done = elapsedMs >= duration;

  if (calm) {
    const eyesClosed = ramp(t, contactAt - 130, contactAt - 50) * (1 - ramp(t, contactAt + 90, contactAt + 220));
    const blush = ramp(t, contactAt - 150, contactAt) * (1 - ramp(t, duration - 150, duration));
    const happy = ramp(t, contactAt, contactAt + 100) * (1 - ramp(t, contactAt + 150, duration));
    const ring = revived ? ramp(t, contactAt + 20, duration) : 0;
    return {
      mode,
      elapsedMs: t,
      done,
      contact,
      faceTurn: ramp(t, 0, Math.min(200, contactAt - 100)),
      anticipation: 0,
      lean: 0,
      hop: 0,
      tiptoe: 0,
      squash: 0,
      recoil: 0,
      eyesClosed,
      happy,
      blush,
      twirl: 0,
      ring,
      blow: 0,
      flight: 0,
    };
  }

  const faceTurn = ramp(t, 0, 250);
  let anticipation: number;
  let lean: number;
  let hop: number;
  let tiptoe: number;
  let squash: number;
  let recoil: number;
  let eyesClosed: number;
  let happy: number;
  let blush: number;
  let twirl: number;
  let ring: number;
  let blow: number;
  let flight: number;

  if (mode === 'far') {
    anticipation = 0;
    lean = bump(t, 80, 220, 520);
    hop = bump(t, 1090, contactAt, contactAt + 160);
    tiptoe = 0;
    squash = bump(t, contactAt - 50, contactAt, duration);
    recoil = bump(t, contactAt, contactAt + 80, contactAt + 250);
    eyesClosed = Math.max(
      bump(t, 100, 220, 360),
      ramp(t, contactAt - 90, contactAt - 20) * (1 - ramp(t, contactAt + 100, duration)),
    );
    happy = ramp(t, contactAt, Math.min(duration, contactAt + 150)) * (1 - ramp(t, contactAt + 150, duration));
    blush = ramp(t, contactAt - 300, contactAt) * (1 - ramp(t, Math.max(contactAt + 150, duration - 100), duration));
    twirl = ramp(t, contactAt, duration);
    ring = revived ? ramp(t, contactAt, Math.min(duration, contactAt + 650)) : 0;
    blow = bump(t, 0, 180, 380);
    flight = ramp(t, KISS_FAR_LAUNCH_MS, KISS_FAR_ARRIVAL_MS);
  } else {
    anticipation = bump(t, 150, 450, contactAt);
    lean = t <= contactAt ? ramp(t, 250, contactAt) : 1 - ramp(t, contactAt, contactAt + 350);
    hop = mode === 'carry' ? bump(t, 280, 540, 720) * 0.5 : bump(t, 280, 540, 760);
    tiptoe = mode === 'near' ? bump(t, 300, contactAt, 820) : 0;
    squash = bump(t, contactAt - 50, contactAt, contactAt + 450);
    recoil = bump(t, contactAt, contactAt + 100, contactAt + 350);
    eyesClosed = ramp(t, contactAt - 200, contactAt - 50) * (1 - ramp(t, contactAt + 300, contactAt + 550));
    happy = ramp(t, contactAt, contactAt + 150) * (1 - ramp(t, duration - 350, duration));
    blush = ramp(t, contactAt - 300, contactAt) * (1 - ramp(t, Math.max(contactAt + 500, duration - 350), duration));
    twirl = mode === 'near' ? ramp(t, 600, 1000) : 0;
    ring = revived ? ramp(t, contactAt, Math.min(duration, contactAt + 650)) : 0;
    blow = 0;
    flight = 0;
  }

  return {
    mode,
    elapsedMs: t,
    done,
    contact,
    faceTurn,
    anticipation: clamp01(anticipation),
    lean: clamp01(lean),
    hop: clamp01(hop),
    tiptoe: clamp01(tiptoe),
    squash: clamp01(squash),
    recoil: clamp01(recoil),
    eyesClosed: clamp01(eyesClosed),
    happy: clamp01(happy),
    blush: clamp01(blush),
    twirl: clamp01(twirl),
    ring: clamp01(ring),
    blow: clamp01(blow),
    flight: clamp01(flight),
  };
}
