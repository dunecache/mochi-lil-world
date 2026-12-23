import { STAR_COUNT } from "./progression";

export type StarId = "garden" | "meadow" | "grove" | "pond" | "beach" | "stars";

export const STAR_ORDER: readonly StarId[] = [
  "garden",
  "meadow",
  "grove",
  "pond",
  "beach",
  "stars",
];

export type DeedKind = "water" | "stand" | "bounce" | "skip" | "pat" | "light";

export interface DeedSpec {
  kind: DeedKind;
  /** Actions to perform, or seconds to stand still for `stand`. */
  need: number;
  /** Short label for the on-screen action button on touch screens. */
  action: string;
  verb: string;
  /** Location hint shown in the spot panel; never names a keyboard key. */
  note: string;
}

export interface StarDef {
  id: StarId;
  title: string;
  place: string;
  caption: string;
  hint: string;
  signHint: string;
  deed: DeedSpec;
}

export const STAR_DEFS: readonly StarDef[] = [
  {
    id: "garden",
    title: "The Garden Blooms",
    place: "Welcome Garden",
    caption:
      "The watering can tipped, and a circle of flowers opened in the morning light.",
    hint: "The garden flowers look thirsty. Bring them a little water.",
    signHint: "Water the blooms",
    deed: {
      kind: "water",
      need: 1,
      action: "Water",
      verb: "Water the flowers",
      note: "Near the garden blooms",
    },
  },
  {
    id: "meadow",
    title: "Quiet Meadow",
    place: "Flower Meadow",
    caption:
      "Standing still, the meadow grew quiet enough for butterflies to settle.",
    hint: "In the flower meadow, butterflies come to those who wait still.",
    signHint: "Wait quietly",
    deed: {
      kind: "stand",
      need: 2.6,
      action: "Wait",
      verb: "Wait quietly",
      note: "Stand still among the meadow flowers",
    },
  },
  {
    id: "grove",
    title: "Bouncing Grove",
    place: "Mushroom Grove",
    caption:
      "Three bounces on the mossy floor woke the warm glow in the mushroom caps.",
    hint: "The mushroom grove likes a good bounce.",
    signHint: "Bounce on the moss",
    deed: {
      kind: "bounce",
      need: 3,
      action: "Hop",
      verb: "Bounce",
      note: "Hop three times in the grove",
    },
  },
  {
    id: "pond",
    title: "Skipping Stone",
    place: "Pond and Bridge",
    caption:
      "A flat stone hopped across the pond, leaving bright rings on the water.",
    hint: "Flat stones skip across the pond from the old bridge.",
    signHint: "Skip a stone",
    deed: {
      kind: "skip",
      need: 3,
      action: "Skip",
      verb: "Skip a stone",
      note: "On the bridge over the pond",
    },
  },
  {
    id: "beach",
    title: "A Little Sandcastle",
    place: "Beach and Lighthouse",
    caption:
      "Three pats of warm sand, and a small castle stood beside the sea.",
    hint: "The beach sand is warm. Pat it into a castle.",
    signHint: "Pat the sand",
    deed: {
      kind: "pat",
      need: 3,
      action: "Pat",
      verb: "Pat the sand",
      note: "On the warm beach sand",
    },
  },
  {
    id: "stars",
    title: "Lantern Night",
    place: "Starry Island",
    caption:
      "A touch lit the lanterns on Starry Island, one after another, like a constellation.",
    hint: "Lanterns on Starry Island wake at a touch.",
    signHint: "Climb to the lanterns",
    deed: {
      kind: "light",
      need: 3,
      action: "Light",
      verb: "Light the lanterns",
      note: "Beside the star tree",
    },
  },
];

if (STAR_DEFS.length !== STAR_COUNT) {
  throw new Error("star definitions out of sync");
}

export const STAR_BY_ID = Object.fromEntries(
  STAR_DEFS.map((def) => [def.id, def]),
) as Record<StarId, StarDef>;

export const STAR_BOOK_ENTRIES = STAR_ORDER.map((id) => STAR_BY_ID[id]);

export interface StarRunState {
  stars: StarId[];
  progress: Partial<Record<StarId, number>>;
}

export function isStarId(value: unknown): value is StarId {
  return typeof value === "string" && STAR_ORDER.includes(value as StarId);
}

/** Valid, unique star ids in their saved order. */
export function sanitizeStars(value: unknown): StarId[] {
  if (!Array.isArray(value)) return [];
  const out: StarId[] = [];
  for (const entry of value) {
    if (isStarId(entry) && !out.includes(entry)) out.push(entry);
  }
  return out;
}

export function starCount(stars: readonly string[]): number {
  return STAR_ORDER.filter((id) => stars.includes(id)).length;
}

export function createStarRun(collected: readonly string[] = []): StarRunState {
  const stars = sanitizeStars(collected);
  const progress: Partial<Record<StarId, number>> = {};
  for (const id of stars) progress[id] = STAR_BY_ID[id].deed.need;
  return { stars, progress };
}

export interface DeedResult {
  state: StarRunState;
  progressed: boolean;
  earned: StarId | null;
  progress: number;
}

function applyProgress(
  state: StarRunState,
  id: StarId,
  next: number,
): DeedResult {
  const need = STAR_BY_ID[id].deed.need;
  const progress = Math.max(0, Math.min(need, next));
  const done = progress >= need;
  const stars = done && !state.stars.includes(id)
    ? [...state.stars, id]
    : state.stars;
  return {
    state: {
      stars,
      progress: { ...state.progress, [id]: progress },
    },
    progressed: progress > (state.progress[id] ?? 0),
    earned: done && !state.stars.includes(id) ? id : null,
    progress,
  };
}

/** One tap/action for an action deed. Standing deeds ignore this. */
export function performStarAction(
  state: StarRunState,
  id: StarId,
): DeedResult {
  const def = STAR_BY_ID[id];
  if (def.deed.kind === "stand") {
    return {
      state,
      progressed: false,
      earned: null,
      progress: state.progress[id] ?? 0,
    };
  }
  if (state.stars.includes(id)) {
    return { state, progressed: false, earned: null, progress: def.deed.need };
  }
  return applyProgress(state, id, (state.progress[id] ?? 0) + 1);
}

/** Advance a stand-still deed by real seconds. Other deeds ignore this. */
export function advanceStarStand(
  state: StarRunState,
  id: StarId,
  seconds: number,
): DeedResult {
  const def = STAR_BY_ID[id];
  if (def.deed.kind !== "stand" || seconds <= 0) {
    return {
      state,
      progressed: false,
      earned: null,
      progress: state.progress[id] ?? 0,
    };
  }
  if (state.stars.includes(id)) {
    return { state, progressed: false, earned: null, progress: def.deed.need };
  }
  return applyProgress(state, id, (state.progress[id] ?? 0) + seconds);
}

/** Forget partial progress when Mochi walks away from a stand spot. */
export function resetStarDeed(
  state: StarRunState,
  id: StarId,
): StarRunState {
  if (state.stars.includes(id) || !state.progress[id]) return state;
  const progress = { ...state.progress };
  delete progress[id];
  return { stars: state.stars, progress };
}

export interface Warmth {
  count: number;
  fraction: number;
  lantern: number;
  blooms: number;
  fireflies: boolean;
  doorUnlocked: boolean;
}

export function warmthFor(stars: readonly string[]): Warmth {
  const count = starCount(stars);
  const fraction = count / STAR_COUNT;
  return {
    count,
    fraction,
    lantern: 0.18 + 0.82 * fraction,
    blooms: fraction,
    fireflies: count >= STAR_COUNT,
    doorUnlocked: count >= STAR_COUNT,
  };
}

export const HINT_IDLE_SECONDS = 90;

export function idleHintDue(secondsSinceProgress: number): boolean {
  return secondsSinceProgress >= HINT_IDLE_SECONDS;
}

export function nextStarDef(stars: readonly string[]): StarDef | null {
  const have = new Set(sanitizeStars(stars));
  return STAR_DEFS.find((def) => !have.has(def.id)) ?? null;
}
