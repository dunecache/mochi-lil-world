/**
 * Flower-gift choreography — pure timeline shared by Mochi, Mochiko and the
 * gift director. Mochi lifts a picked flower forward (`offer`, `lean`); at
 * contact Mochiko accepts it and warms with a happy hop and twirl. Reduced
 * motion keeps the hand-over and smile but skips the hop, twirl and bow.
 */

export const GIFT_DURATION_MS = 1300;
export const GIFT_CALM_DURATION_MS = 800;
export const GIFT_CONTACT_MS = 420;
export const GIFT_CALM_CONTACT_MS = 300;

export interface GiftFrame {
  elapsedMs: number;
  done: boolean;
  contact: boolean;
  /** 0..1 how far Mochi holds the flower out. */
  offer: number;
  /** 0..1 small bow as Mochi offers the flower. */
  lean: number;
  /** 0..1 Mochiko's happy face. */
  happy: number;
  /** 0..1 blush on both. */
  blush: number;
  /** 0..1 Mochiko's blissful closed eyes. */
  eyesClosed: number;
  /** 0..1 Mochiko's joy hop. */
  hop: number;
  /** Full turns of Mochiko's happy twirl (0..1). */
  twirl: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const ramp = (t: number, from: number, to: number) =>
  to <= from ? (t >= to ? 1 : 0) : smooth((t - from) / (to - from));
const bump = (t: number, from: number, peak: number, to: number) => {
  if (t <= from || t >= to) return 0;
  return t <= peak ? ramp(t, from, peak) : 1 - ramp(t, peak, to);
};

export function giftTimeline(
  elapsedMs: number,
  options: { calm?: boolean } = {},
): GiftFrame {
  const calm = Boolean(options.calm);
  const duration = calm ? GIFT_CALM_DURATION_MS : GIFT_DURATION_MS;
  const contactAt = calm ? GIFT_CALM_CONTACT_MS : GIFT_CONTACT_MS;
  const t = Math.max(0, Math.min(elapsedMs, duration));
  const contact = elapsedMs >= contactAt;
  const done = elapsedMs >= duration;

  const offer =
    ramp(t, 0, calm ? 200 : 240) *
    (1 - ramp(t, contactAt, contactAt + (calm ? 140 : 180)));
  const lean = calm ? 0 : bump(t, 60, 260, contactAt + 240);
  const happy =
    ramp(t, contactAt - 40, contactAt + 140) *
    (1 - ramp(t, duration - 360, duration));
  const blush =
    ramp(t, contactAt - 220, contactAt) *
    (1 - ramp(t, duration - 320, duration));
  const eyesClosed = bump(t, contactAt - 40, contactAt + 140, contactAt + 420);
  const hop = calm ? 0 : bump(t, contactAt, contactAt + 200, contactAt + 560);
  const twirl = calm ? 0 : ramp(t, contactAt, contactAt + 620);

  return {
    elapsedMs: t,
    done,
    contact,
    offer: clamp01(offer),
    lean: clamp01(lean),
    happy: clamp01(happy),
    blush: clamp01(blush),
    eyesClosed: clamp01(eyesClosed),
    hop: clamp01(hop),
    twirl: clamp01(twirl),
  };
}
