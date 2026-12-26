# Mochiko's Daily Care Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give each in-game day three gentle care moments for Mochiko — shown by a compact HUD panel and a soft in-world bubble — that Mochi completes with existing actions (kiss, berry, flower, carry, walking together, sitting by the cottage) and that end in a small happy reaction.

**Architecture:** Pure daily-care logic and numeric tuning live in `src/game/care.ts` (deal, completion, rollover, timed accumulators, reaction timeline, cue gating). Save v6 persists the current day's three moments and completed ids; the existing Zustand store hooks successful kiss/feed/give actions into care completion. `src/world/CareDirector.tsx` runs the per-frame accumulators, dawn rollover, and queued reaction cue, reusing `fx` and existing `chirp` audio. `Her.tsx` and `HamsterModel.tsx` sample the reaction cue and show the bubble; `IslandUI.tsx` adds the day chip/panel and a touch-friendly Share berry button.

**Tech Stack:** TypeScript, React 19, React Three Fiber 9 / three 0.188, `@react-three/drei` (HTML bubble), Zustand 5, Vitest 5, Vite 8.

**Spec:** `docs/superpowers/specs/2026-12-26-daily-care-design.md`

## Global Constraints

- Work on branch `arena/bf587e08-mochi-lil-world` only; never commit to `main` or open a new PR.
- Do not change Softness rules or balance: kiss +35 / 20 s cooldown, feedHer +25, giveFlower +15, flower/berry counts, existing cooldown/revive/met rules all stay as-is.
- No new art or audio assets: reuse existing models, morph targets, `fx` particle kinds, `mochiAudio` recipes (`chirp`, `munch`), and existing SVG icon style.
- No camera lock; no live Softness decay; no streaks, timers, or punishment; needs change only while playing.
- No new store/save fields beyond `careDay`, `careMoments`, `careDone`; bump `SAVE_VERSION` to 6 with migration-safe sanitization.
- All numeric timings/thresholds live only in `src/game/care.ts`.
- No per-frame React state updates and no per-frame store writes; per-frame reads via `getState()` and live refs are fine.
- `prefers-reduced-motion`: care reaction skips hop, uses fewer particles, bubble is static; day rollover falls back to 480 s of unpaused walk play because `dayT` is frozen.
- `lint` is unavailable on this Android environment (`oxlint` SIGILL); verify with `tsc -b`, `vitest run`, and `pnpm build`.

## Review Focus

- **Touch-only player on a `berry` day:** the player has no `F` key; the Share berry HUD button (and its action) must complete the berry moment while hidden at 0 berries. Tested in Task 3; manually checked in Task 6.
- **Paused / non-walk play:** holding carry or standing near Mochiko while paused or viewing a postcard must not advance timed moments, and the reduced-motion 480 s day fallback must not tick while paused. Tested in Task 1.
- **Teleports and swimming:** postcard/return teleports (single-frame travel > 1 m) and swimming/diving must never count toward the 20 m stroll. Tested in Task 1.
- **Corrupt or partial care save:** invalid ids, duplicate ids, >3 ids, or a 1–2 item `careMoments` list must never crash or leave an uncompletable day; opening the island redeals a complete three-moment day. Tested in Tasks 1 and 2.
- **Returning to a finished day:** opening the island with all 3 moments done deals exactly one next day and clears `careDone`; opening an incomplete day keeps the same moments and progress. Tested in Task 2.

---

### Task 1: Pure daily-care model and timeline

**Files:**
- Create: `src/game/care.ts`
- Create: `tests/game/care.test.ts`
- Include: `docs/superpowers/specs/2026-12-26-daily-care-design.md`
- Include: `docs/superpowers/plans/2026-12-26-daily-care.md`

**Interfaces:**
- Consumes: `mulberry32` from `src/game/rng.ts`.
- Produces, all exported from `src/game/care.ts`:
  - `type CareMomentId = 'berry' | 'flower' | 'kiss' | 'carry' | 'stroll' | 'cozy'`
  - `type CareActionId = 'berry' | 'flower'`
  - `type CareTogetherId = 'kiss' | 'carry' | 'stroll' | 'cozy'`
  - `type CareTimedId = 'carry' | 'stroll' | 'cozy'`
  - `interface CareState { careDay: number; careMoments: CareMomentId[]; careDone: CareMomentId[] }`
  - `interface CareMomentDef { id: CareMomentId; title: string; blurb: string; hint: string }`
  - `const CARE_MOMENT_IDS: readonly CareMomentId[]` (order `berry, flower, kiss, carry, stroll, cozy`)
  - `const CARE_ACTIONS: readonly CareActionId[]` (`berry, flower`)
  - `const CARE_TOGETHER: readonly CareTogetherId[]` (`kiss, carry, stroll, cozy`)
  - `const CARE_DAY_SIZE = 3`
  - `const CARE_MOMENTS: Record<CareMomentId, CareMomentDef>` with titles:
    - `berry`: "Share a berry", "A little snack from the bag", hint "Share berry"
    - `flower`: "Give her a wildflower", "Something pretty from the meadow", hint "Give flower"
    - `kiss`: "Give her a kiss", "A soft smooch", hint "Kiss"
    - `carry`: "Carry her a little while", "Ride along with Mochi", hint "Carry"
    - `stroll`: "Take a gentle walk together", "Wander side by side", hint "Walk together"
    - `cozy`: "Sit with her by the cottage", "Rest a moment together", hint "Rest near her"
  - `const CARE_CARRY_SECONDS = 8`, `CARE_STROLL_METERS = 20`, `CARE_COZY_SECONDS = 4`, `CARE_COZY_RADIUS = 3`, `CARE_ROLL_DAY_T = 0.25`, `CARE_REDUCED_DAY_SECONDS = 480`
  - `const CARE_REACTION_MS = 900`, `CARE_CALM_REACTION_MS = 550`, `CARE_CONTACT_MS = 220`, `CARE_CALM_CONTACT_MS = 150`
  - `const CARE_BUBBLE_FIRST_MS = 12_000`, `CARE_BUBBLE_SHOW_MS = 4_000`, `CARE_BUBBLE_GAP_MS = 25_000`, `CARE_BUBBLE_RADIUS = 7`
  - `isCareMomentId(value: unknown): value is CareMomentId`
  - `sanitizeCare(input: { careDay?: unknown; careMoments?: unknown; careDone?: unknown }): CareState`
  - `dealCareDay(day: number): CareMomentId[]`
  - `completeCareMoment(care: CareState, id: CareMomentId): { care: CareState; completed: boolean }`
  - `allDone(care: CareState): boolean` — true only when `careMoments.length === CARE_DAY_SIZE` and every moment is in `careDone`
  - `shouldDealOnOpen(care: CareState): boolean` — `careMoments.length !== CARE_DAY_SIZE || allDone(care)`
  - `nextCareDay(care: CareState): number` — `care.careMoments.length === 0 && care.careDay === 0 ? 1 : care.careDay + 1`
  - `shouldRollAtDawn(prevDayT: number, nextDayT: number): boolean`
  - `interface CareCounters { carry: number; stroll: number; cozy: number }`
  - `interface CareTickInput { dt: number; paused: boolean; carry: boolean; following: boolean; distance: number; herResting: boolean; distanceToHer: number; active: readonly CareTimedId[] }`
  - `stepCareCounters(counters: CareCounters, input: CareTickInput): { counters: CareCounters; completed: CareTimedId[] }`
  - `interface CareFrame { elapsedMs: number; done: boolean; contact: boolean; happy: number; blush: number; eyesClosed: number; hop: number }`
  - `careTimeline(elapsedMs: number, options?: { calm?: boolean }): CareFrame`
  - `canShowCareCue(input: { unfinished: boolean; nearby: boolean; paused: boolean; busy: boolean }): boolean`

- [ ] **Step 1: Write the failing tests**

Create `tests/game/care.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  CARE_ACTIONS,
  CARE_CALM_CONTACT_MS,
  CARE_CALM_REACTION_MS,
  CARE_CARRY_SECONDS,
  CARE_CONTACT_MS,
  CARE_COZY_RADIUS,
  CARE_COZY_SECONDS,
  CARE_DAY_SIZE,
  CARE_MOMENT_IDS,
  CARE_MOMENTS,
  CARE_REACTION_MS,
  CARE_STROLL_METERS,
  CARE_TOGETHER,
  allDone,
  canShowCareCue,
  careTimeline,
  completeCareMoment,
  dealCareDay,
  nextCareDay,
  sanitizeCare,
  shouldDealOnOpen,
  shouldRollAtDawn,
  stepCareCounters,
  type CareState,
  type CareTimedId,
} from '../../src/game/care'

const care = (careMoments: CareState['careMoments'], careDone: CareState['careDone'] = []): CareState => ({
  careDay: 1,
  careMoments,
  careDone,
})

describe('care definitions and dealing', () => {
  it('defines every moment with title, blurb and hint', () => {
    expect(CARE_MOMENT_IDS).toHaveLength(6)
    for (const id of CARE_MOMENT_IDS) {
      expect(CARE_MOMENTS[id].id).toBe(id)
      expect(CARE_MOMENTS[id].title.length).toBeGreaterThan(0)
      expect(CARE_MOMENTS[id].blurb.length).toBeGreaterThan(0)
      expect(CARE_MOMENTS[id].hint.length).toBeGreaterThan(0)
    }
  })

  it('deals three unique moments: one care action and two together moments', () => {
    for (let day = 0; day < 30; day++) {
      const moments = dealCareDay(day)
      expect(moments).toHaveLength(CARE_DAY_SIZE)
      expect(new Set(moments).size).toBe(3)
      expect(moments.filter((id) => (CARE_ACTIONS as readonly string[]).includes(id))).toHaveLength(1)
      expect(moments.filter((id) => (CARE_TOGETHER as readonly string[]).includes(id))).toHaveLength(2)
    }
  })

  it('is deterministic for a day and varies across days', () => {
    expect(dealCareDay(4)).toEqual(dealCareDay(4))
    const sets = new Set(Array.from({ length: 10 }, (_, i) => [...dealCareDay(i + 1)].sort().join(',')))
    expect(sets.size).toBeGreaterThan(1)
    expect(dealCareDay(-3)).toEqual(dealCareDay(0))
  })
})

describe('care completion', () => {
  it('completes a pending moment once and ignores unrelated ids', () => {
    const start = care(['kiss', 'carry', 'berry'])
    const first = completeCareMoment(start, 'kiss')
    expect(first.completed).toBe(true)
    expect(first.care.careDone).toEqual(['kiss'])
    expect(start.careDone).toEqual([])
    expect(completeCareMoment(first.care, 'kiss')).toEqual({ care: first.care, completed: false })
    expect(completeCareMoment(start, 'flower').completed).toBe(false)
  })

  it('detects an all-done day only for three dealt moments', () => {
    expect(allDone(care([]))).toBe(false)
    expect(allDone(care(['kiss', 'carry']))).toBe(false)
    expect(allDone(care(['kiss', 'carry', 'berry'], ['kiss', 'carry']))).toBe(false)
    expect(allDone(care(['kiss', 'carry', 'berry'], ['kiss', 'carry', 'berry']))).toBe(true)
  })

  it('keeps incomplete complete-length days on open and redeals missing/complete days', () => {
    expect(shouldDealOnOpen(care([]))).toBe(true)
    expect(shouldDealOnOpen(care(['kiss', 'carry']))).toBe(true)
    expect(shouldDealOnOpen(care(['kiss', 'carry', 'berry'], ['kiss', 'carry', 'berry']))).toBe(true)
    expect(shouldDealOnOpen(care(['kiss', 'carry', 'berry'], ['kiss']))).toBe(false)
    expect(nextCareDay(care([]))).toBe(2)
    expect(nextCareDay({ careDay: 0, careMoments: [], careDone: [] })).toBe(1)
  })

  it('detects sunrise crossing without firing on wrap or staying past 0.25', () => {
    expect(shouldRollAtDawn(0.249, 0.251)).toBe(true)
    expect(shouldRollAtDawn(0.9, 0.01)).toBe(false)
    expect(shouldRollAtDawn(0.25, 0.26)).toBe(false)
    expect(shouldRollAtDawn(0.1, 0.2)).toBe(false)
  })
})

describe('care sanitize', () => {
  it('defaults garbage input to an empty day', () => {
    expect(sanitizeCare({})).toEqual({ careDay: 0, careMoments: [], careDone: [] })
    expect(sanitizeCare({ careDay: -4, careMoments: 'nope', careDone: null })).toEqual({
      careDay: 0,
      careMoments: [],
      careDone: [],
    })
  })

  it('filters invalid and duplicate ids and keeps done within moments', () => {
    expect(
      sanitizeCare({
        careDay: 2.9,
        careMoments: ['kiss', 'bogus', 'kiss', 'berry', 'flower', 'cozy'],
        careDone: ['bogus', 'kiss', 'kiss', 'stroll'],
      }),
    ).toEqual({ careDay: 2, careMoments: ['kiss', 'berry', 'flower'], careDone: ['kiss'] })
  })
})

describe('timed care counters', () => {
  const active: CareTimedId[] = ['carry', 'stroll', 'cozy']
  const base = {
    dt: 1,
    paused: false,
    carry: false,
    following: false,
    distance: 0,
    herResting: false,
    distanceToHer: 99,
    active,
  }

  it('accumulates carry time and completes once at the threshold', () => {
    let counters = { carry: 0, stroll: 0, cozy: 0 }
    let completed: CareTimedId[] = []
    for (let i = 0; i < CARE_CARRY_SECONDS; i++) {
      const step = stepCareCounters(counters, { ...base, carry: true })
      counters = step.counters
      completed = step.completed
    }
    expect(completed).toEqual(['carry'])
    expect(counters.carry).toBe(CARE_CARRY_SECONDS)
    expect(stepCareCounters(counters, { ...base, carry: true }).completed).toEqual([])
  })

  it('accumulates land stroll distance only while following and not carried', () => {
    const step = stepCareCounters(
      { carry: 0, stroll: CARE_STROLL_METERS - 1, cozy: 0 },
      { ...base, following: true, distance: 1 },
    )
    expect(step.completed).toEqual(['stroll'])
    expect(step.counters.stroll).toBe(CARE_STROLL_METERS)
    expect(stepCareCounters({ carry: 0, stroll: 0, cozy: 0 }, { ...base, following: true, carry: true, distance: 10 }).counters.stroll).toBe(0)
    expect(stepCareCounters({ carry: 0, stroll: 0, cozy: 0 }, { ...base, following: false, distance: 10 }).counters.stroll).toBe(0)
    expect(stepCareCounters({ carry: 0, stroll: 0, cozy: 0 }, { ...base, following: true, distance: 10 }).counters.stroll).toBe(0)
  })

  it('accumulates cozy time only while she rests nearby', () => {
    let counters = { carry: 0, stroll: 0, cozy: CARE_COZY_SECONDS - 1 }
    const near = stepCareCounters(counters, { ...base, herResting: true, distanceToHer: CARE_COZY_RADIUS })
    expect(near.completed).toEqual(['cozy'])
    counters = { carry: 0, stroll: 0, cozy: 0 }
    expect(stepCareCounters(counters, { ...base, herResting: false, distanceToHer: 1 }).counters.cozy).toBe(0)
    expect(stepCareCounters(counters, { ...base, herResting: true, distanceToHer: CARE_COZY_RADIUS + 0.1 }).counters.cozy).toBe(0)
  })

  it('freezes progress while paused and resets counters for inactive moments', () => {
    const counters = { carry: 3, stroll: 5, cozy: 2 }
    const paused = stepCareCounters(counters, { ...base, paused: true, carry: true, distance: 5, herResting: true, distanceToHer: 0 })
    expect(paused.counters).toEqual(counters)
    expect(paused.completed).toEqual([])
    const dropped = stepCareCounters(counters, { ...base, active: ['cozy'], herResting: true, distanceToHer: 0 })
    expect(dropped.counters).toEqual({ carry: 0, stroll: 0, cozy: 3 })
  })
})

describe('care reaction timeline', () => {
  it('is settled at start, contacts at the beat, and ends done', () => {
    expect(careTimeline(0)).toMatchObject({ done: false, contact: false, happy: 0, blush: 0, eyesClosed: 0, hop: 0 })
    expect(careTimeline(CARE_CONTACT_MS - 1).contact).toBe(false)
    const at = careTimeline(CARE_CONTACT_MS)
    expect(at.contact).toBe(true)
    expect(at.blush).toBeGreaterThan(0.5)
    expect(careTimeline(CARE_CONTACT_MS + 130).happy).toBeGreaterThan(0.9)
    expect(careTimeline(CARE_REACTION_MS).done).toBe(true)
    expect(careTimeline(CARE_REACTION_MS + 300).done).toBe(true)
    expect(careTimeline(400).hop).toBeGreaterThan(0.1)
  })

  it('keeps calm reactions short and motionless', () => {
    expect(careTimeline(CARE_CALM_CONTACT_MS - 1, { calm: true }).contact).toBe(false)
    const at = careTimeline(CARE_CALM_CONTACT_MS, { calm: true })
    expect(at.contact).toBe(true)
    expect(at.blush).toBeGreaterThan(0.4)
    expect(careTimeline(CARE_CALM_CONTACT_MS + 130, { calm: true }).happy).toBeGreaterThan(0.9)
    expect(careTimeline(300, { calm: true }).hop).toBe(0)
    expect(careTimeline(CARE_CALM_REACTION_MS, { calm: true }).done).toBe(true)
  })
})

describe('care bubble gating', () => {
  it('shows only when unfinished, nearby, unpaused and not busy', () => {
    expect(canShowCareCue({ unfinished: true, nearby: true, paused: false, busy: false })).toBe(true)
    expect(canShowCareCue({ unfinished: false, nearby: true, paused: false, busy: false })).toBe(false)
    expect(canShowCareCue({ unfinished: true, nearby: false, paused: false, busy: false })).toBe(false)
    expect(canShowCareCue({ unfinished: true, nearby: true, paused: true, busy: false })).toBe(false)
    expect(canShowCareCue({ unfinished: true, nearby: true, paused: false, busy: true })).toBe(false)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm exec vitest run tests/game/care.test.ts`
Expected: FAIL because `src/game/care.ts` does not exist.

- [ ] **Step 3: Implement `src/game/care.ts`**

Implement the exported interfaces and constants above. Required behavior:

- `dealCareDay`: `const rand = mulberry32(Math.max(0, Math.floor(day)))`; pick one `CARE_ACTIONS[Math.floor(rand() * CARE_ACTIONS.length)]`; make a copy of `CARE_TOGETHER`, Fisher–Yates shuffle it with `rand`, take the first two; return `[together[0], together[1], action]`.
- `shouldRollAtDawn(prev, next)`: `prev < CARE_ROLL_DAY_T && next >= CARE_ROLL_DAY_T && next >= prev`.
- `stepCareCounters`: build a fresh `{ carry: 0, stroll: 0, cozy: 0 }`. For each timed id present in `input.active`: when `input.paused`, keep the previous counter unchanged; otherwise add `dt` for carry (when `input.carry`), `input.distance` for stroll (when `input.following && !input.carry && input.distance <= 1`, so larger single-frame teleport steps contribute 0), or `dt` for cozy (when `input.herResting && input.distanceToHer <= CARE_COZY_RADIUS`); clamp to the threshold; report `completed` only when the value crosses from `< threshold` to `>= threshold`. Inactive ids stay 0. Clamp negative additions to no change.
- `careTimeline`: same smooth ramp/bump helpers as `src/game/gift.ts`; `duration` and `contactAt` pick calm values; `happy = ramp(t, contactAt - 30, contactAt + 120) * (1 - ramp(t, duration - 300, duration))`; `blush = ramp(t, contactAt - 120, contactAt) * (1 - ramp(t, duration - 260, duration))`; `eyesClosed = bump(t, contactAt - 30, contactAt + 100, contactAt + 320)`; `hop = calm ? 0 : bump(t, contactAt, contactAt + 160, contactAt + 420)`; `contact = elapsedMs >= contactAt`; `done = elapsedMs >= duration`; `elapsedMs` clamped to `[0, duration]`.
- `sanitizeCare`: `careDay` is a finite non-negative number floored, else 0; `careMoments` is an array filtered by `isCareMomentId`, deduped, sliced to 3; `careDone` is filtered to valid ids that are also in the sanitized moments, deduped. Non-object input fields fall back to empty.
- `completeCareMoment`: only completes when `care.careMoments.includes(id)` and `!care.careDone.includes(id)`; otherwise return `{ care, completed: false }`.

- [ ] **Step 4: Run tests and typecheck**

Run: `pnpm exec vitest run tests/game/care.test.ts && pnpm exec tsc -b`
Expected: all care tests PASS and no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/specs/2026-12-26-daily-care-design.md docs/superpowers/plans/2026-12-26-daily-care.md src/game/care.ts tests/game/care.test.ts
git commit -m "feat(care): add pure daily care model and timeline"
```

---

### Task 2: Save v6 and store care state

**Files:**
- Modify: `src/game/save.ts`
- Modify: `src/store.ts`
- Modify: `tests/game/save.test.ts`
- Modify: `tests/game/store.test.ts`

**Interfaces:**
- Consumes from Task 1: `CareMomentId`, `CareState`, `allDone`, `completeCareMoment`, `dealCareDay`, `nextCareDay`, `sanitizeCare`, `shouldDealOnOpen`.
- Produces:
  - `SaveData` adds `careDay: number`, `careMoments: CareMomentId[]`, `careDone: CareMomentId[]`; `defaultSave()` adds `careDay: 0, careMoments: [], careDone: []`; `SAVE_VERSION = 6`.
  - `GameStore` adds:
    - `openCareDay: () => void` — if `shouldDealOnOpen(careOf(get()))`, call `rollCareDay()`.
    - `rollCareDay: () => void` — set `careDay: nextCareDay(careOf(get()))`, `careMoments: dealCareDay(day)`, `careDone: []`.
    - `noteCareMoment: (id: CareMomentId) => boolean` — run `completeCareMoment`; if newly completed write the three flat fields and return `true`, else `false`.
  - Existing `kiss()` / `feedHer()` / `giveFlower()` call `get().noteCareMoment('kiss' | 'berry' | 'flower')` only after the action succeeds (off cooldown, fed, flower given) and still return their existing result unchanged.

- [ ] **Step 1: Write the failing tests**

In `tests/game/save.test.ts`:
- Change `expect(SAVE_VERSION).toBe(5)` to `expect(SAVE_VERSION).toBe(6)`.
- Add a test that v5 saves migrate with empty care defaults:

```ts
it("migrates v5 saves with an empty care day", () => {
  const migrated = migrateSave({ version: 5, softness: 80 }, 5);
  expect(migrated.careDay).toBe(0);
  expect(migrated.careMoments).toEqual([]);
  expect(migrated.careDone).toEqual([]);
});
```

- Add a test that valid care round-trips and corrupt care is sanitized:

```ts
it("round-trips a valid care day and sanitizes bad care data", () => {
  const valid = migrateSave(
    {
      version: 6,
      careDay: 3,
      careMoments: ["kiss", "carry", "berry"],
      careDone: ["kiss"],
    },
    6,
  );
  expect(valid.careDay).toBe(3);
  expect(valid.careMoments).toEqual(["kiss", "carry", "berry"]);
  expect(valid.careDone).toEqual(["kiss"]);

  const bad = migrateSave(
    {
      version: 6,
      careDay: -2,
      careMoments: ["kiss", "nope", "kiss", "berry", "flower", "cozy"],
      careDone: ["nope", "kiss", "stroll"],
    },
    6,
  );
  expect(bad.careDay).toBe(0);
  expect(bad.careMoments).toEqual(["kiss", "berry", "flower"]);
  expect(bad.careDone).toEqual(["kiss"]);
});
```

In `tests/game/store.test.ts`:
- Add `careDay`, `careMoments`, `careDone` to `snapshot()`.
- Add a `describe("Mochiko daily care")` block:

```ts
describe("Mochiko daily care", () => {
  it("deals three moments on open and keeps an unfinished day", () => {
    state().openCareDay();
    expect(state().careDay).toBe(1);
    expect(state().careMoments).toEqual(dealCareDay(1));
    const moments = state().careMoments;
    state().openCareDay();
    expect(state().careDay).toBe(1);
    expect(state().careMoments).toEqual(moments);
  });

  it("completes instant moments only on successful matching actions", () => {
    useGameStore.setState({
      careDay: 1,
      careMoments: ["kiss", "carry", "berry"],
      careDone: [],
      kissedAt: 0,
      inventory: 0,
      softness: 60,
    });
    const first = state().kiss();
    expect(first.cooled).toBe(false);
    expect(state().careDone).toEqual(["kiss"]);
    state().kiss();
    expect(state().careDone).toEqual(["kiss"]);
    expect(state().feedHer()).toBe(false);
    expect(state().careDone).toEqual(["kiss"]);
    state().collectBerry();
    expect(state().feedHer()).toBe(true);
    expect(state().careDone).toEqual(["kiss", "berry"]);
  });

  it("ignores moments that are not part of today and never duplicates", () => {
    useGameStore.setState({
      careDay: 1,
      careMoments: ["carry", "stroll", "kiss"],
      careDone: [],
      flowers: 2,
      softness: 60,
    });
    expect(state().noteCareMoment("berry")).toBe(false);
    expect(state().careDone).toEqual([]);
    expect(state().noteCareMoment("carry")).toBe(true);
    expect(state().noteCareMoment("carry")).toBe(false);
    expect(state().giveFlower()).toBe(true);
    expect(state().careDone).toEqual(["carry", "kiss"]);
  });

  it("rolls a fresh day after a complete day and clears done", () => {
    useGameStore.setState({
      careDay: 1,
      careMoments: ["carry", "stroll", "kiss"],
      careDone: [],
    });
    for (const id of ["carry", "stroll", "kiss"] as const) state().noteCareMoment(id);
    expect(state().careDone).toEqual(["carry", "stroll", "kiss"]);
    state().openCareDay();
    expect(state().careDay).toBe(2);
    expect(state().careMoments).toEqual(dealCareDay(2));
    expect(state().careDone).toEqual([]);
    state().rollCareDay();
    expect(state().careDay).toBe(3);
    expect(state().careMoments).toEqual(dealCareDay(3));
    expect(state().careDone).toEqual([]);
  });
});
```

Add `import { dealCareDay } from "../../src/game/care";` to the store test imports.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run tests/game/save.test.ts tests/game/store.test.ts`
Expected: FAIL because `SAVE_VERSION` is still 5 and care fields/actions do not exist.

- [ ] **Step 3: Implement save v6 and store care actions**

In `src/game/save.ts`:
- Bump `SAVE_VERSION` to 6; add the three care fields to `SaveData`/`defaultSave` (types via `import type { CareMomentId } from "./care"`).
- In `migrateSave`, run `const care = sanitizeCare(persisted);` and return `careDay: care.careDay`, `careMoments: care.careMoments`, `careDone: care.careDone`. Import `sanitizeCare` from `./care`.

In `src/store.ts`:
- Add the three fields to `GameStore` actions (`openCareDay`, `rollCareDay`, `noteCareMoment`) with the signatures above. Implement `careOf(s)` as a local helper returning `{ careDay: s.careDay, careMoments: s.careMoments, careDone: s.careDone }`.
- Hook the instant actions after their existing successful `set(...)` calls:
  - `kiss`: after `set`, before `return`, `get().noteCareMoment("kiss")`.
  - `feedHer`: after `set`, before `return true`, `get().noteCareMoment("berry")`.
  - `giveFlower`: after `set`, before `return true`, `get().noteCareMoment("flower")`.
- Do not hook `feedBerry` (Mochi eating) or flower picking.

- [ ] **Step 4: Run tests and typecheck**

Run: `pnpm exec vitest run tests/game/save.test.ts tests/game/store.test.ts tests/game/care.test.ts && pnpm exec tsc -b`
Expected: all PASS, no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/game/save.ts src/store.ts tests/game/save.test.ts tests/game/store.test.ts
git commit -m "feat(care): persist daily care and hook care actions"
```

---

### Task 3: Care cue runtime and Share berry action

**Files:**
- Create: `src/world/careLive.ts`
- Create: `src/world/careAction.ts`
- Create: `tests/world/careLive.test.ts`
- Create: `tests/world/careAction.test.ts`

**Interfaces:**
- Consumes: `careTimeline`, `CareFrame`, `CareMomentId`, `CARE_*` timings from Task 1; `feedHer` from Task 2; `mochiAudio`, `fx`, `live`.
- Produces:
  - `src/world/careLive.ts`:
    - `interface CareCue { id: number; startedAt: number; calm: boolean; moment: CareMomentId }`
    - `const careLive: { cue: CareCue | null; nextId: number }`
    - `beginCareCue(input: { now: number; calm: boolean; moment: CareMomentId }): CareCue`
    - `sampleCare(now?: number): { cue: CareCue; frame: CareFrame } | null`
    - `clearCareCue(id?: number): void`
  - `src/world/careAction.ts`:
    - `shareBerryWithHer(): boolean` — calls `useGameStore.getState().feedHer()`; on success plays `mochiAudio.play('munch')` and emits `fx.emit({ kind: 'berry', x: live.hx, y: live.hy + 0.7, z: live.hz, count: 6, power: 0.9 })`; returns whether she was fed. (Mirrors the existing `KeyF` feedback in `Explorer.tsx`, giving touch parity.)

- [ ] **Step 1: Write the failing tests**

Create `tests/world/careLive.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import {
  beginCareCue,
  careLive,
  clearCareCue,
  sampleCare,
} from '../../src/world/careLive'
import {
  CARE_CONTACT_MS,
  CARE_REACTION_MS,
} from '../../src/game/care'

beforeEach(() => {
  careLive.cue = null
  careLive.nextId = 1
})

describe('careLive cue', () => {
  it('runs one cue through contact to done and clears it', () => {
    const cue = beginCareCue({ now: 1000, calm: false, moment: 'kiss' })
    expect(cue.id).toBe(1)
    expect(sampleCare(1000)?.frame.contact).toBe(false)
    expect(sampleCare(1000 + CARE_CONTACT_MS)?.frame.contact).toBe(true)
    expect(sampleCare(1000 + CARE_REACTION_MS)?.frame.done).toBe(true)
    clearCareCue(cue.id)
    expect(sampleCare(1000)).toBeNull()
  })

  it('ignores stale clear ids', () => {
    const cue = beginCareCue({ now: 0, calm: true, moment: 'carry' })
    clearCareCue(cue.id + 1)
    expect(sampleCare(0)?.cue.id).toBe(cue.id)
    clearCareCue()
    expect(sampleCare(0)).toBeNull()
  })
})
```

Create `tests/world/careAction.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../../src/store'
import { shareBerryWithHer } from '../../src/world/careAction'

beforeEach(() => {
  useGameStore.getState().reset()
  useGameStore.setState({
    careDay: 1,
    careMoments: ['berry', 'carry', 'kiss'],
    careDone: [],
  })
})

describe('shareBerryWithHer', () => {
  it('refuses with an empty bag and leaves care untouched', () => {
    expect(shareBerryWithHer()).toBe(false)
    expect(useGameStore.getState().careDone).toEqual([])
    expect(useGameStore.getState().inventory).toBe(0)
  })

  it('feeds Mochiko and completes the berry moment', () => {
    useGameStore.setState({ inventory: 1, softness: 60, met: false })
    expect(shareBerryWithHer()).toBe(true)
    const s = useGameStore.getState()
    expect(s.inventory).toBe(0)
    expect(s.fedCount).toBe(1)
    expect(s.softness).toBe(85)
    expect(s.met).toBe(true)
    expect(s.careDone).toEqual(['berry'])
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run tests/world/careLive.test.ts tests/world/careAction.test.ts`
Expected: FAIL because both world modules do not exist.

- [ ] **Step 3: Implement `careLive.ts` and `careAction.ts`**

`careLive.ts` mirrors `src/world/giftLive.ts` with `careTimeline(now - cue.startedAt, { calm: cue.calm })`; `clearCareCue()` with no id clears any cue, with id clears only a matching id. `careAction.ts` is the short helper described above.

- [ ] **Step 4: Run tests and typecheck**

Run: `pnpm exec vitest run tests/world/careLive.test.ts tests/world/careAction.test.ts && pnpm exec tsc -b`
Expected: all PASS, no TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add src/world/careLive.ts src/world/careAction.ts tests/world/careLive.test.ts tests/world/careAction.test.ts
git commit -m "feat(care): add care cue runtime and share-berry action"
```

---

### Task 4: CareDirector runtime (timers, dawn rollover, queued happy beat)

**Files:**
- Create: `src/world/herRest.ts`
- Create: `src/world/CareDirector.tsx`
- Modify: `src/world/Her.tsx` (use shared rest constants for default `restPos`)
- Modify: `src/world/Explorer.tsx` (mount `<CareDirector />` beside `<GiftDirector />`)

**Interfaces:**
- Consumes from Tasks 1–3: `stepCareCounters`, `shouldRollAtDawn`, `CARE_REDUCED_DAY_SECONDS`, `CareCounters`, `CareMomentId`, `CareTimedId`, `allDone`; `beginCareCue`, `clearCareCue`, `sampleCare`; `sampleKiss`, `sampleGift`; `envLive`, `reducedMotion`; `mochiLive`; `live`, `useIslandStore`; `useGameStore`; `fx`; `mochiAudio`.
- Produces:
  - `src/world/herRest.ts`: `export const HER_REST: [number, number, number] = [0.9, 10.35, -2.7]` and `export const HER_REST_RADIUS = 1.8`. `Her.tsx` defaults `restPos = HER_REST` and uses `HER_REST_RADIUS` for its rest check instead of the local literals.
  - `src/world/CareDirector.tsx`: default export `CareDirector`.

- [ ] **Step 1: Create `herRest.ts` and point `Her.tsx` at it**

Move the rest-position/radius literals out of `Her.tsx` into `src/world/herRest.ts` (same values), import them in `Her.tsx`, and keep behavior identical. Verify: `pnpm exec tsc -b`.

- [ ] **Step 2: Write the failing test for the Director's pure inputs**

No new component rendering test is needed; the arithmetic and rollover are already covered by Task 1. Add one store-level test in `tests/game/store.test.ts` that a fresh `reset()` followed by `openCareDay()` after a complete day deals once, not twice:

```ts
it("deals only one new day per open after a complete day", () => {
  useGameStore.setState({
    careDay: 4,
    careMoments: ["carry", "stroll", "kiss"],
    careDone: ["carry", "stroll", "kiss"],
  });
  state().openCareDay();
  expect(state().careDay).toBe(5);
  const moments = state().careMoments;
  state().openCareDay();
  expect(state().careDay).toBe(5);
  expect(state().careMoments).toEqual(moments);
  expect(state().careDone).toEqual([]);
});
```

Run: `pnpm exec vitest run tests/game/store.test.ts`
Expected: currently PASSES because Task 2 already added `openCareDay`; this step pins Director's contract. If it fails, fix `openCareDay` before continuing.

- [ ] **Step 3: Implement `src/world/CareDirector.tsx`**

Required behavior (all frame work in `useFrame`, no React state):

- On mount (`useEffect`): call `useGameStore.getState().openCareDay()`, capture the current `careDone` into a `seenDone` ref so previously completed moments do not replay, capture `envLive.state.dayT`, `live.x`, `live.z`; cleanup calls `clearCareCue()`.
- Per frame (`useFrame((_, rawDelta))`): clamp `dt = Math.min(Math.max(rawDelta, 0), 0.1)`; `walking = useIslandStore.getState().mode === 'walk'`; `paused = useIslandStore.getState().paused || !walking`.
- **Rollover:** read `envLive.state.dayT`. If `reducedMotion()` is true, add `dt` to a ref counter only when `!paused`; when it reaches `CARE_REDUCED_DAY_SECONDS`, reset it and roll. Otherwise, if `shouldRollAtDawn(prevDayT, dayT)`, roll. On roll: `useGameStore.getState().rollCareDay()`, reset counters to zeros, clear `seenDone`. Always store `prevDayT = dayT`.
- **Timed accumulators:** read store via `useGameStore.getState()`; `active` = `careMoments` filtered to `'carry' | 'stroll' | 'cozy'` and not in `careDone`. Compute `nearRest = hypot(live.hx - HER_REST[0], live.hz - HER_REST[2]) < HER_REST_RADIUS`; `nearCottage = Math.abs(live.x) < 3 && Math.abs(live.z + 5) < 3`; `herResting = !carry && nearRest && nearCottage`; `following = !carry && !herResting && mochiLive.aquatic === 'Grounded'`; `distance = hypot(live.x - prevX, live.z - prevZ)` (pass raw; `stepCareCounters` ignores > 1 m teleport steps). Call `stepCareCounters(counters, { dt, paused, carry, following, distance, herResting, distanceToHer: hypot(live.x - live.hx, live.z - live.hz), active })`. Store counters back; collect `newly: CareMomentId[]` from `completed` ids where `noteCareMoment(id)` returns true. Remember `prevX/prevZ = live.x/live.z`.
- **Also detect instant completions:** after the timed pass, read `done = useGameStore.getState().careDone`. For each id in `done` not in `seenDone` and not already in `newly`, push it to `seenDone` and `newly` (so each completion is handled exactly once). Clear `seenDone` when `done.length === 0` after a roll.
- **Rollover during active kiss/gift:** queued care beats must not fire during a kiss/gift/care cue. `busy(now)` = active kiss (`sampleKiss(now)?.frame` not done) or active gift (`sampleGift(now)?.frame` not done) or active care cue (`sampleCare(now)?.frame` not done).
- **Queued happy beat:** for each newly completed id, compute `full = allDone({ careDay, careMoments, careDone: union of current done } )`; if not busy, fire immediately, otherwise hold it in a ref (single pending entry is enough; upgrade `pending.full` to true if the day becomes all done) and flush as soon as `busy(now)` is false. Firing does: `beginCareCue({ now, calm: reducedMotion(), moment: id })`; `mochiAudio.play('chirp')`; `fx.emit` a heart (`count: calm ? 2 : 4, power: 0.9`) and sparkle (`count: calm ? 1 : 4, power: 0.8`) at `{ x: live.hx, y: live.hy + 0.62, z: live.hz }`; if `full`, also emit an extra heart (`count: calm ? 3 : 7, power: 1`) and sparkle (`count: calm ? 2 : 6, power: 0.85`) at the same point (y + 0.1 for the flourish).
- **Reset seenDone when a new day starts:** after roll, clear it. When `careDone.length === 0` following a non-empty seen list, clear it too.

- [ ] **Step 4: Mount Director in `Explorer.tsx`**

Import `CareDirector` from `./CareDirector` and render `<CareDirector />` next to `<KissDirector />` / `<GiftDirector />` inside the returned fragment (near line 1334, before `<Her />`).

- [ ] **Step 5: Run tests, typecheck, and build**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm build`
Expected: all tests PASS; no TypeScript or build errors.

- [ ] **Step 6: Commit**

```bash
git add src/world/herRest.ts src/world/CareDirector.tsx src/world/Her.tsx src/world/Explorer.tsx tests/game/store.test.ts
git commit -m "feat(care): run daily care timers, dawn rollover, and happy beat"
```

---

### Task 5: Mochiko's reaction, face blend, and in-world bubble

**Files:**
- Create: `src/components/CareIcon.tsx`
- Modify: `src/world/Her.tsx`
- Modify: `src/components/HamsterModel.tsx`

**Interfaces:**
- Consumes from Tasks 1, 3, 4: `sampleCare`; `CareMomentId`; `canShowCareCue`; `CARE_BUBBLE_FIRST_MS`, `CARE_BUBBLE_SHOW_MS`, `CARE_BUBBLE_GAP_MS`, `CARE_BUBBLE_RADIUS`; `HER_REST`, `HER_REST_RADIUS`; existing `sampleKiss`, `sampleGift`, `useIslandStore`, `live`.
- Produces:
  - `src/components/CareIcon.tsx`: `export function CareIcon({ id, className }: { id: CareMomentId; className?: string })` — a single inline `<svg viewBox="0 0 24 24" className={className} aria-hidden="true">` that draws a distinct simple icon per id (berry, flower, heart/kiss, carry hands, footsteps/stroll, cottage-heart/cozy). Keep it lightweight and consistent with `src/components/icons.tsx`; no external assets.
  - `Her.tsx` samples care cue and shows the bubble; `HamsterModel` blends care face for `kissRole === "mochiko"`.

- [ ] **Step 1: Create `CareIcon`**

Add the component above; no test required beyond typecheck (it is a pure SVG switch).

- [ ] **Step 2: Wire the care cue into `Her.tsx`**

- In `useFrame`, `const care = sampleCare(nowMs); const careFrame = care && !care.frame.done ? care.frame : null;`
- Apply `careFrame.hop` as a small lift alongside the existing `giftFrame`/kiss hop math: add `careFrame.hop * 0.08` to the riding `ty`, `careFrame.hop * 0.22` to the gifting/grounded lift, and `careFrame.hop * 0.12` to the resting `ty`. Do not twirl, tilt, or pause follow during the care beat.
- Add a `useState<CareMomentId | null>(null)` bubble and a `useEffect` interval (500 ms) that reads store/live via refs and shows the bubble:
  - Track `shownUntil`, `nextAt` (initial `performance.now() + CARE_BUBBLE_FIRST_MS`), and an index cycling unfinished moments.
  - On each tick, compute `unfinished = careMoments.filter(id => !careDone.includes(id))`, `nearby = hypot(live.x - live.hx, live.z - live.hz) < CARE_BUBBLE_RADIUS`, `paused = useIslandStore.getState().paused || useIslandStore.getState().mode !== 'walk'`, and `busy` = active kiss/gift/care cue (`sampleKiss/sampleGift/sampleCare` frames not done).
  - When `now >= nextAt`: if `canShowCareCue({ unfinished: unfinished.length > 0, nearby, paused, busy })`, set bubble to `unfinished[index % unfinished.length]`, increment index, set `shownUntil = now + CARE_BUBBLE_SHOW_MS`, and `nextAt = now + CARE_BUBBLE_GAP_MS`; otherwise retry after 2 s. Clear the bubble when `now >= shownUntil`.
  - Clear the interval on unmount.
- Render the bubble inside the `<group name="her">` when non-null, using `Html` from `@react-three/drei`: `<Html center position={[0, 1.6, 0]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>` containing an inner `aria-hidden="true"` small rounded panel with `<CareIcon id={bubble} className="size-5" />` (e.g. classes `flex items-center justify-center rounded-full border-[1.5px] border-line bg-card px-2 py-1.5 text-cocoa shadow-sm`). No animation/bounce, so reduced motion is automatically static. Import `useEffect`/`useState` from React and `Html` from `@react-three/drei`.

- [ ] **Step 3: Blend the care face in `HamsterModel.tsx`**

- Import `sampleCare` from `../world/careLive`.
- Near the existing `giftFace` calculation:
  ```ts
  const careFrame = !inspect && kissRole === 'mochiko' ? (sampleCare(nowMs)?.frame ?? null) : null
  const careFace = careFrame && !careFrame.done ? careFrame : null
  ```
- In the morph target loop, when `careFace`, set `Happy` target to `Math.max(target, careFace.happy)` and `Blink` target to `Math.max(target, careFace.eyesClosed)`; after the loop apply the same exact-weight overrides as `giftFace`.
- Include `careFace?.blush ?? 0` in the `blushTarget` max.
- Add `!careFace` to the tracking guard alongside `!kissFace && !giftFace`.
- Mochi's model (`kissRole` undefined/'mochi' or `inspect`) ignores care cues.

- [ ] **Step 4: Run tests, typecheck, and build**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm build`
Expected: all PASS; no errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/CareIcon.tsx src/components/HamsterModel.tsx src/world/Her.tsx
git commit -m "feat(care): add Mochiko care reaction, face blend, and need bubble"
```

---

### Task 6: HUD day chip, care panel, and Share berry button

**Files:**
- Create: `src/world/CarePanel.tsx`
- Modify: `src/world/IslandUI.tsx`

**Interfaces:**
- Consumes from Tasks 1, 3: `CARE_MOMENTS`, `CareMomentId`; `CareIcon`; `shareBerryWithHer`; existing store fields `careMoments`, `careDone`.
- Produces:
  - `src/world/CarePanel.tsx`: `export function CarePanel({ onClose }: { onClose: () => void })`.
  - `IslandUI`: state `careOpen`, chip button, render `{careOpen && <CarePanel onClose={() => setCareOpen(false)} />}`, Escape closes it, P-key guard includes `!careOpen`, Share berry button calling `shareBerryWithHer()`.

- [ ] **Step 1: Create `src/world/CarePanel.tsx`**

Match existing dialog styling (`JournalPanel`/`StarBook`): overlay `pointer-events-auto fixed inset-0 z-30 grid place-items-center bg-[#4a2a2533] p-3 backdrop-blur-[2px] sm:place-items-center sm:p-5` with `onClick={onClose}`, inner `role="dialog" aria-modal="true" aria-labelledby="care-panel-title"` panel `max-h-[calc(100dvh-24px)] w-full max-w-[440px] overflow-y-auto p-4 sm:p-5` stopping click propagation. Header: eyebrow "A little at a time", `h2#care-panel-title` "Mochiko's day", close button (`aria-label="Close Mochiko's day"`, same 10×10 `key` style as StarBook), auto-focusing the close button on mount. Read `careMoments`/`careDone` with `useGameStore` selectors. Render each moment as a row: `CareIcon`, title + hint from `CARE_MOMENTS[id]`, and a done mark when `careDone.includes(id)`; done rows are softly toned down (`opacity-60`) with a visible "done" label/check (not color-only). Footer text: when all dealt moments are done, "Her day feels full and warm."; otherwise "Little things, whenever you like." Add `aria-live="polite"` on the footer. No timers, countdowns, or "expires" copy.

- [ ] **Step 2: Wire the chip, dialog state, and Share berry button in `IslandUI.tsx`**

- Near the existing `inventory`/`flowers`/`softness` selectors, add `const careMoments = useGameStore((s) => s.careMoments)` and `const careDone = useGameStore((s) => s.careDone)`; compute `careTotal = careMoments.length` and `careDoneCount = careMoments.filter((id) => careDone.includes(id)).length`.
- Add `const [careOpen, setCareOpen] = useState(false)` beside `journalOpen`; include `!careOpen` in the `KeyP` pause guard, add `careOpen` to the Escape effect dependency array, and add `else if (careOpen) setCareOpen(false)` in the Escape chain; render `{careOpen && <CarePanel onClose={() => setCareOpen(false)} />}` with the other panels.
- Add the HUD chip beside the Mochiko Softness chip, rendered only when `careTotal > 0`:
  ```tsx
  {careTotal > 0 && (
    <button
      type="button"
      onClick={() => setCareOpen(true)}
      aria-label={`Mochiko's day: ${careDoneCount} of ${careTotal} little things done`}
      className="key flex items-center gap-1.5 px-3 py-2 font-display text-[14px] font-semibold"
    >
      <CareIcon id="kiss" className="size-5" />
      <span>Mochiko’s day {careDoneCount}/{careTotal}</span>
    </button>
  )}
  ```
- Add the Share berry button in the right-side action stack (next to Give flower / Feed Mochi) when `inventory > 0`:
  ```tsx
  {inventory > 0 && (
    <button
      type="button"
      onClick={() => shareBerryWithHer()}
      aria-label="Share a berry with Mochiko"
      className="key flex items-center gap-2 px-4 py-2.5 font-display text-[15px] font-semibold [--edge:#C76B8E] [--face:#FFE4F0] [--rim:#E79AB8]"
    >
      <BerryIcon className="size-5" />
      Share berry
    </button>
  )}
  ```
  Keep the existing "Feed Mochi" button (`input.feed`) and `F` key behavior unchanged.
- Import `CarePanel` from `./CarePanel`, `CareIcon` from `../components/CareIcon`, and `shareBerryWithHer` from `./careAction`.

- [ ] **Step 3: Verify**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm build`
Expected: all tests PASS; typecheck and build succeed.

Manual browser check at `http://localhost:5173/`:
- The chip shows `Mochiko's day 0/3`, opens the panel, closes on overlay click/Escape, and P pauses only when no panel is open.
- Each of the 3 dealt moments can be completed by its action (including Share berry on a touch-sized viewport); the row and chip count update and Mochiko does a small happy beat with hearts/sparkle + chirp.
- The bubble appears gently above her when a moment is unfinished and Mochi is nearby, and disappears when paused/far/away from walk mode.
- Reload mid-day keeps the same moments and done progress; reload after finishing all 3 deals a fresh day; dawn rollover deals a fresh day; reduced-motion keeps reactions calm and hop-free.

- [ ] **Step 4: Commit**

```bash
git add src/world/CarePanel.tsx src/world/IslandUI.tsx
git commit -m "feat(care): add Mochiko's day HUD, panel, and share-berry button"
```

---

## Final verification

Run:

```bash
pnpm exec tsc -b
pnpm exec vitest run
pnpm build
```

All tests (previous 216 plus new care tests) must pass, with no TypeScript or build errors. Then confirm `git status` is clean and all commits are on `arena/bf587e08-mochi-lil-world` only.
