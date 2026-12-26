# Kiss Animation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the kiss action into a 1.4 s two-character smooch with near, carried, far-blown-kiss, and dormant-revival variants, using the existing character GLB, morphs, hearts, and audio.

**Architecture:** A pure timeline in `src/game/kiss.ts` defines modes, timings, and pose values. Runtime modules (`kissLive.ts`, `kissAction.ts`) hold one active cue started by either kiss call site. A `KissDirector` fires beat-timed audio/particles and renders the far-kiss heart; `Explorer`, `Her`, and `HamsterModel` sample the cue in `useFrame` so nothing re-renders React per frame.

**Tech Stack:** TypeScript, React 19, React Three Fiber 9 / three 0.188, Zustand 5, Vitest 5, Vite 8.

**Spec:** `docs/superpowers/specs/2026-12-26-kiss-animation-design.md`

## Global Constraints

- Work on branch `arena/bf587e08-mochi-lil-world` only; never commit to `main` or open a new PR.
- Do not add store/save fields or change kiss rules: +35 Softness, 20 s cooldown, `smooches`, `revives`, `kissedAt`, `met`.
- No camera cutscene or camera lock; movement pauses during the cue, camera stays free, held movement input is not cleared.
- No new art or audio assets: reuse the character GLB, morph targets (`Blink`, `Happy`, `Squash`), `heartShape`/`puffy` from `src/world/kit.ts`, and existing sounds (`mwah`, `revive`, `chirp`).
- No per-frame React state updates and no per-frame geometry/material allocation.
- `prefers-reduced-motion` shortens the cue to 600 ms with no slide, hop, lean, twirl, or flying heart.
- The character sheet (`inspect` mode) must not receive kiss animation.
- Numeric timings and threshold live only in `src/game/kiss.ts`.

## Review Focus

- Dormant kiss: revival ring and gold/pink burst must show even though `kiss()` immediately changes Softness so `stateOf(softness)` is no longer `dormant`.
- Cooled/repeated kiss: K or the Kiss button during cooldown must not start, restart, or duplicate cues, audio, or particles.
- Far kiss during movement: Mochiko must hold position while the heart flies so the captured target and catch point stay aligned.
- Reduced motion: far mode must skip the arcing projectile and hop/twirl while still reaching the contact/catch beat at 300 ms.
- Scene unmount mid-cue: a stale cue must clear so a remounted island does not keep Mochi locked or replay a stale beat.

---

### Task 1: Pure kiss timeline

**Files:**
- Create: `src/game/kiss.ts`
- Create: `tests/game/kiss.test.ts`
- Include: `docs/superpowers/specs/2026-12-26-kiss-animation-design.md`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type KissMode = 'near' | 'carry' | 'far'`
  - `const KISS_REACH = 1.85`
  - `const KISS_DURATION_MS = 1400`
  - `const KISS_CALM_DURATION_MS = 600`
  - `const KISS_CONTACT_MS = 550`
  - `const KISS_CALM_CONTACT_MS = 300`
  - `const KISS_FAR_LAUNCH_MS = 300`
  - `const KISS_FAR_ARRIVAL_MS = 1150`
  - `interface KissFrame { mode: KissMode; elapsedMs: number; done: boolean; contact: boolean; faceTurn: number; anticipation: number; lean: number; hop: number; tiptoe: number; squash: number; recoil: number; eyesClosed: number; happy: number; blush: number; twirl: number; ring: number; blow: number; flight: number }` (all numbers 0..1; `twirl` is turns, `flight` 0..1)
  - `classifyKiss(carry: boolean, distance: number): KissMode`
  - `kissTimeline(mode: KissMode, elapsedMs: number, options?: { calm?: boolean; revived?: boolean }): KissFrame`

- [ ] **Step 1: Write the failing tests**

Create `tests/game/kiss.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  KISS_CALM_CONTACT_MS,
  KISS_CALM_DURATION_MS,
  KISS_CONTACT_MS,
  KISS_DURATION_MS,
  KISS_FAR_ARRIVAL_MS,
  KISS_FAR_LAUNCH_MS,
  KISS_REACH,
  classifyKiss,
  kissTimeline,
} from '../../src/game/kiss'

describe('classifyKiss', () => {
  it('prefers carry, then near within reach, then far', () => {
    expect(classifyKiss(true, 50)).toBe('carry')
    expect(classifyKiss(false, 0.5)).toBe('near')
    expect(classifyKiss(false, KISS_REACH)).toBe('near')
    expect(classifyKiss(false, KISS_REACH + 0.01)).toBe('far')
  })
})

describe('kissTimeline', () => {
  it('starts settled, clamps elapsed, and ends done', () => {
    const start = kissTimeline('near', 0)
    expect(start).toMatchObject({
      done: false,
      contact: false,
      faceTurn: 0,
      lean: 0,
      hop: 0,
      eyesClosed: 0,
      blush: 0,
      twirl: 0,
      ring: 0,
    })
    expect(kissTimeline('near', -50).done).toBe(false)
    expect(kissTimeline('near', KISS_DURATION_MS)).toMatchObject({ done: true, contact: true })
    expect(kissTimeline('near', KISS_DURATION_MS + 500).done).toBe(true)
  })

  it('holds the near contact beat at 550ms and twirls after', () => {
    expect(kissTimeline('near', KISS_CONTACT_MS - 1).contact).toBe(false)
    const at = kissTimeline('near', KISS_CONTACT_MS)
    expect(at.contact).toBe(true)
    expect(at.eyesClosed).toBeGreaterThan(0.6)
    expect(at.blush).toBeGreaterThan(0.6)
    expect(at.squash).toBeGreaterThan(0.5)
    expect(at.lean).toBeGreaterThan(0.5)
    expect(kissTimeline('near', KISS_CONTACT_MS + 220).twirl).toBeGreaterThan(0.05)
  })

  it('only shows the revival ring for revived kisses after contact', () => {
    expect(kissTimeline('near', KISS_CONTACT_MS + 150, { revived: false }).ring).toBe(0)
    expect(kissTimeline('near', KISS_CONTACT_MS + 150, { revived: true }).ring).toBeGreaterThan(0.05)
  })

  it('flies a far-kiss heart and catches it at arrival', () => {
    const before = kissTimeline('far', KISS_FAR_LAUNCH_MS - 1)
    expect(before.flight).toBe(0)
    expect(before.contact).toBe(false)
    const flying = kissTimeline('far', (KISS_FAR_LAUNCH_MS + KISS_FAR_ARRIVAL_MS) / 2)
    expect(flying.flight).toBeGreaterThan(0.2)
    expect(flying.flight).toBeLessThan(0.8)
    expect(flying.contact).toBe(false)
    expect(kissTimeline('far', KISS_FAR_ARRIVAL_MS - 1).contact).toBe(false)
    const caught = kissTimeline('far', KISS_FAR_ARRIVAL_MS)
    expect(caught.contact).toBe(true)
    expect(caught.flight).toBe(1)
    expect(caught.hop).toBeGreaterThan(0.3)
  })

  it('makes calm kisses short and motionless except the face beat', () => {
    expect(kissTimeline('near', KISS_CALM_DURATION_MS, { calm: true }).done).toBe(true)
    expect(kissTimeline('near', KISS_CALM_CONTACT_MS - 1, { calm: true }).contact).toBe(false)
    const at = kissTimeline('far', KISS_CALM_CONTACT_MS, { calm: true })
    expect(at.contact).toBe(true)
    expect(at.eyesClosed).toBeGreaterThan(0.5)
    expect(at.blush).toBeGreaterThan(0.5)
    expect(at.hop).toBe(0)
    expect(at.lean).toBe(0)
    expect(at.twirl).toBe(0)
    expect(at.flight).toBe(0)
    expect(at.ring).toBe(0)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run tests/game/kiss.test.ts --testTimeout=20000`
Expected: FAIL because `src/game/kiss.ts` does not exist.

- [ ] **Step 3: Implement `src/game/kiss.ts`**

Use small smoothstep ramp/bump helpers in the file. Pin these beats:

- `classifyKiss`: `carry` wins regardless of distance; otherwise `distance <= KISS_REACH ? 'near' : 'far'`.
- Normal duration 1400 ms, contact at 550 ms for `near`/`carry`, arrival/contact at 1150 ms for `far`; all values clamp outside 0..duration.
- Common beats: face turn 0→250 ms; anticipation 150→450 ms and back down by 550; eyes close 350→500 ms, open 850→1100 ms; blush rises 250→550 ms, fades 1050→1400; happy 550→1200; squash peaks at contact and decays by 1000; lean rises to contact, falls with a recoil bump after contact; twirl runs 600→1000 ms for `near`/`far` (0 for `carry`); ring runs from contact to contact+650 ms and is 0 unless `options.revived`.
- `far` extras: blow gesture 0→350 ms, `flight` ramps 0→1 over `KISS_FAR_LAUNCH_MS..KISS_FAR_ARRIVAL_MS` (and stays 1 after arrival), hop peaks at arrival then settles.
- `calm`: duration 600 ms, contact at 300 ms for every mode, face turn + eyes close + blush + happy only; `anticipation`, `lean`, `hop`, `tiptoe`, `squash`, `recoil`, `twirl`, `blow`, `flight`, `ring` are all 0.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run tests/game/kiss.test.ts --testTimeout=20000`
Expected: PASS (all tests in `tests/game/kiss.test.ts`).

- [ ] **Step 5: Commit**

```bash
git add src/game/kiss.ts tests/game/kiss.test.ts docs/superpowers/specs/2026-12-26-kiss-animation-design.md
git commit -m "feat(kiss): add pure kiss choreography timeline"
```

---

### Task 2: Runtime cue, trigger helper, and cue tests

**Files:**
- Create: `src/world/kissLive.ts`
- Create: `src/world/kissAction.ts`
- Create: `tests/world/kissLive.test.ts`
- Create: `tests/world/kissAction.test.ts`

**Interfaces:**
- Consumes: `KissMode`, `classifyKiss`, `KISS_REACH`, `kissTimeline` from `../game/kiss`; `useGameStore` from `../store`; `live` from `./useIslandStore`.
- Produces:
  - `interface Vec3 { x: number; y: number; z: number }`, `interface Vec2 { x: number; z: number }`
  - `interface KissCue { id: number; startedAt: number; mode: KissMode; revived: boolean; calm: boolean; faceHeading: number; from: Vec3; to: Vec3 | null; spot: Vec2 | null }`
  - `const kissLive: { cue: KissCue | null; nextId: number }`
  - `beginKissCue(input: { now: number; mode: KissMode; revived: boolean; calm: boolean; faceHeading: number; from: Vec3; to: Vec3 | null; spot: Vec2 | null }): KissCue`
  - `sampleKiss(now?: number): { cue: KissCue; frame: KissFrame } | null`
  - `clearKissCue(id?: number): void` (with `id`, only clears that cue; without, clears any cue)
  - `triggerKiss(): { started: boolean; revived: boolean; cooled: boolean }`

- [ ] **Step 1: Write the failing cue lifecycle test**

Create `tests/world/kissLive.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest'
import { KISS_DURATION_MS } from '../../src/game/kiss'
import { beginKissCue, clearKissCue, kissLive, sampleKiss } from '../../src/world/kissLive'

afterEach(() => clearKissCue())

describe('kissLive', () => {
  it('samples the cue against its start time', () => {
    const cue = beginKissCue({
      now: 1000,
      mode: 'near',
      revived: false,
      calm: false,
      faceHeading: 2,
      from: { x: 0, y: 1, z: 0 },
      to: null,
      spot: { x: 0.5, z: 0.2 },
    })
    expect(sampleKiss(1000)).toMatchObject({
      cue: { id: cue.id, mode: 'near', faceHeading: 2 },
      frame: { mode: 'near', done: false, contact: false },
    })
    expect(sampleKiss(1000 + KISS_DURATION_MS)?.frame.done).toBe(true)
    expect(sampleKiss()).not.toBeNull()
  })

  it('clears only the matching cue id', () => {
    const first = beginKissCue({
      now: 0,
      mode: 'far',
      revived: true,
      calm: false,
      faceHeading: 0,
      from: { x: 0, y: 0, z: 0 },
      to: { x: 10, y: 0.5, z: 0 },
      spot: null,
    })
    const second = beginKissCue({
      now: 10,
      mode: 'carry',
      revived: false,
      calm: false,
      faceHeading: 0,
      from: { x: 0, y: 0, z: 0 },
      to: null,
      spot: null,
    })
    expect(second.id).toBeGreaterThan(first.id)
    clearKissCue(first.id)
    expect(kissLive.cue?.id).toBe(second.id)
    clearKissCue(second.id)
    expect(sampleKiss(20)).toBeNull()
  })
})
```

- [ ] **Step 2: Write the failing trigger test**

Create `tests/world/kissAction.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../../src/store'
import { live } from '../../src/world/useIslandStore'
import { clearKissCue, kissLive } from '../../src/world/kissLive'
import { triggerKiss } from '../../src/world/kissAction'

beforeEach(() => {
  useGameStore.getState().reset()
  clearKissCue()
  live.x = 0
  live.y = 0
  live.z = 0
  live.heading = 0
  live.hx = 0.8
  live.hy = 0.1
  live.hz = 0.2
  live.hHeading = 0
})

afterEach(() => clearKissCue())

describe('triggerKiss', () => {
  it('starts one near cue, updates the store, then ignores cooldown presses', () => {
    const first = triggerKiss()
    expect(first).toEqual({ started: true, revived: false, cooled: false })
    expect(useGameStore.getState().smooches).toBe(1)
    expect(useGameStore.getState().met).toBe(true)
    expect(kissLive.cue?.mode).toBe('near')
    expect(kissLive.cue?.spot).not.toBeNull()
    expect(kissLive.cue?.to).toBeNull()
    const id = kissLive.cue?.id

    const second = triggerKiss()
    expect(second).toEqual({ started: false, revived: false, cooled: true })
    expect(kissLive.cue?.id).toBe(id)
    expect(useGameStore.getState().smooches).toBe(1)
  })

  it('classifies carried and far kisses from live state', () => {
    useGameStore.setState({ carry: true })
    live.hx = 20
    expect(triggerKiss()).toMatchObject({ started: true })
    expect(kissLive.cue?.mode).toBe('carry')

    clearKissCue()
    useGameStore.setState({ carry: false, kissedAt: 0, softness: 10, smooches: 0 })
    live.hx = 20
    live.hy = 0.2
    live.hz = 0
    const far = triggerKiss()
    expect(far).toEqual({ started: true, revived: true, cooled: false })
    expect(kissLive.cue?.mode).toBe('far')
    expect(kissLive.cue?.spot).toBeNull()
    expect(kissLive.cue?.to).not.toBeNull()
    const target = kissLive.cue?.to
    live.hx += 5
    expect(kissLive.cue?.to).toEqual(target)
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm exec vitest run tests/world/kissLive.test.ts tests/world/kissAction.test.ts --testTimeout=20000`
Expected: FAIL because `src/world/kissLive.ts` and `src/world/kissAction.ts` do not exist.

- [ ] **Step 4: Implement `src/world/kissLive.ts`**

Implement `beginKissCue` to assign `id = kissLive.nextId++`, set `kissLive.cue` and return it. `sampleKiss(now = performance.now())` returns `null` when no cue or `{ cue, frame: kissTimeline(cue.mode, now - cue.startedAt, { calm: cue.calm, revived: cue.revived }) }`. `clearKissCue(id?)` clears only when `id === undefined || kissLive.cue?.id === id`.

- [ ] **Step 5: Implement `src/world/kissAction.ts`**

`triggerKiss()`:
- Call `useGameStore.getState().kiss()` once. If `cooled`, return `{ started: false, revived: false, cooled: true }` without touching `kissLive`.
- Read `carry` from the store, `dx = live.hx - live.x`, `dz = live.hz - live.z`, `distance = Math.hypot(dx, dz)`, and `mode = classifyKiss(carry, distance)`.
- `calm` is `typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches`.
- Direction `ux, uz` = normalized `dx, dz`, falling back to `Math.sin(live.heading), Math.cos(live.heading)` if distance is ~0.
- `faceHeading = Math.atan2(dx, dz)`.
- `from` = Mochi's mouth point: `{ x: live.x + ux * 0.28, y: live.y + 0.55, z: live.z + uz * 0.28 }`.
- `near` mode: `spot = { x: live.x + ux * 0.58, z: live.z + uz * 0.58 }`, `to = null`.
- `far` mode: `to = { x: live.hx, y: live.hy + 0.35, z: live.hz }`, `spot = null`.
- `carry` mode: both `to` and `spot` are `null`.
- Call `beginKissCue({ now: performance.now(), mode, revived: result.revived, calm, faceHeading, from, to, spot })` and return `{ started: true, revived: result.revived, cooled: false }`.

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm exec vitest run tests/world/kissLive.test.ts tests/world/kissAction.test.ts --testTimeout=20000`
Expected: PASS (all tests in both files).

- [ ] **Step 7: Commit**

```bash
git add src/world/kissLive.ts src/world/kissAction.ts tests/world/kissLive.test.ts tests/world/kissAction.test.ts
git commit -m "feat(kiss): add kiss cue runtime and shared trigger"
```

---

### Task 3: Kiss director and trigger wiring

**Files:**
- Create: `src/world/KissDirector.tsx`
- Modify: `src/world/Explorer.tsx` (K handler, mount `<KissDirector />` beside `<Her />`)
- Modify: `src/world/IslandUI.tsx` (Kiss button `onClick`)
- Modify: `tests/world/kissLive.test.ts` only if needed for a stale-cue case (add a test there if `clearKissCue` behavior changes; current lifecycle test already covers id mismatch)

**Interfaces:**
- Consumes: `KISS_FAR_ARRIVAL_MS`, `KISS_FAR_LAUNCH_MS`, `KissFrame` from `../game/kiss`; `sampleKiss`, `clearKissCue` from `./kissLive`; `triggerKiss` from `./kissAction`; `fx` from `./fx`; `mochiAudio` from `../audio/mochi`; `live` from `./useIslandStore`; `heartShape`, `puffy` from `./kit`.
- Produces: default-exported `KissDirector` React component, mounted once inside the island scene.

- [ ] **Step 1: Verify the call sites currently duplicate the action**

Run: `rg -n "getState\\(\\)\\.kiss|mochiAudio.play\\(result|kind: 'heart'" src/world/IslandUI.tsx src/world/Explorer.tsx`
Expected: two `.kiss()` call sites (K handler and Kiss button), each with its own audio + heart emit.

- [ ] **Step 2: Implement `src/world/KissDirector.tsx`**

Requirements:
- Default-export `KissDirector()` rendering one small heart mesh using `useMemo(() => puffy(heartShape(1), 0.34, 0.12), [])`, a memoized `MeshBasicMaterial({ toneMapped: false, transparent: true })`, and `visible={false}` initially; set `frustumCulled={false}` and `raycast={() => {}}`.
- In `useFrame`, call `sampleKiss(performance.now())`. Keep refs for `lastCueId`, `contactFired`, and `trailAt`.
- When cue id changes, reset `contactFired = false`, `trailAt = 0`, set material color `cue.revived ? '#FFD978' : '#F598A5'`.
- When `frame.contact && !contactFired`:
  - Mark fired immediately.
  - `near`/`carry`: center of the two faces using `x = (live.x + live.hx) / 2`, `y = (live.y + live.hy) / 2 + 0.45`, `z = (live.z + live.hz) / 2`; play `cue.revived ? 'revive' : 'mwah'`; emit hearts (`cue.revived ? 12 : 8`, or 4 when `frame.calm`, power `cue.revived ? 1.1 : 1`; for revived emit one normal pink burst and one gold `#FFD978` burst of half the count).
  - `far`: use `cue.to ?? cue.from`; play `cue.revived ? 'revive' : 'chirp'`; emit hearts and a sparkle burst (`count: 8`, power `1`) at the catch point, scaled down when `frame.calm`.
- Far projectile: visible only when `cue.mode === 'far' && !cue.calm && cue.to && elapsed >= KISS_FAR_LAUNCH_MS && elapsed < KISS_FAR_ARRIVAL_MS`. Compute `t = (elapsed - KISS_FAR_LAUNCH_MS) / (KISS_FAR_ARRIVAL_MS - KISS_FAR_LAUNCH_MS)`; position = lerp `cue.from`→`cue.to` plus `y += Math.sin(t * Math.PI) * Math.min(2.2, Math.max(0.6, dist * 0.18))`; add gentle rotation (`t * Math.PI * 4`) and a scale pulse (`0.14 + 0.03 * Math.sin(t * Math.PI * 8)`). While flying, emit one trailing `sparkle` every ~90 ms at the heart position (`count: 1, power: 0.5, color: cue.revived ? '#FFD978' : '#FFD7E0'`).
- Hide the heart whenever no far projectile is active. When `frame.done`, call `clearKissCue(cue.id)`.
- In `useEffect` unmount cleanup, call `clearKissCue()` so leaving the scene mid-cue cannot leave a stale lock. Ensure the cleanup does not clear a newer cue mounted after remount (the component's own effect cleanup runs only when that instance unmounts; clearing all on true island unmount is intended).

- [ ] **Step 3: Wire the call sites and mount**

- In `src/world/Explorer.tsx`, replace the K handler's `useGameStore.getState().kiss()` + audio + `fx.emit` block with `triggerKiss()` (keep `ev.preventDefault()`). Import `triggerKiss` from `./kissAction` and `KissDirector` from `./KissDirector`. Mount `<KissDirector />` once next to `<Her />` in the scene return (inside the same fragment as `<Her />`).
- In `src/world/IslandUI.tsx`, replace the Kiss button's `.kiss()` + audio + `fx.emit` body with `triggerKiss()` and import it from `./kissAction`. Remove any imports that become unused (`pnpm exec tsc -b` will identify them).
- Do not change the K handler condition, button label, aria-label, or cooldown behavior.

- [ ] **Step 4: Verify compile, tests, and build**

Run:
```bash
pnpm exec tsc -b
pnpm exec vitest run tests/game/kiss.test.ts tests/world/kissLive.test.ts tests/world/kissAction.test.ts --testTimeout=20000
pnpm build
```
Expected: tsc exits 0; all three test files pass; build reports success.

- [ ] **Step 5: Commit**

```bash
git add src/world/KissDirector.tsx src/world/Explorer.tsx src/world/IslandUI.tsx
git commit -m "feat(kiss): play beat-timed sound, hearts, and flying kiss"
```

---

### Task 4: Character animation and final verification

**Files:**
- Modify: `src/components/HamsterModel.tsx` (add `kissRole` prop and frame-loop face/blush/ear overrides)
- Modify: `src/world/Her.tsx` (near glide/tiptoe/recoil, carry nuzzle, far hold/catch, twirl, revival ring)
- Modify: `src/world/Explorer.tsx` (Mochi movement pause, turn-to-Mochiko, lean/hop/squash/blow overlay, pass `kissRole="mochi"`)
- Modify: `src/world/KissDirector.tsx` only if type issues require it

**Interfaces:**
- Consumes: `sampleKiss`, `KissCue`, `KissFrame` from `./kissLive`/`../game/kiss`; existing refs `group`/`model` in `Her`, `body`/`lean` in `Explorer`, and `weights`/`act`/`rig` in `HamsterModel`.
- Produces: `HamsterModelProps.kissRole?: 'mochi' | 'mochiko'`.

- [ ] **Step 1: Run the current checks as a baseline**

Run: `pnpm exec tsc -b && pnpm exec vitest run --testTimeout=20000`
Expected: clean compile and existing suite passes (29+ files).

- [ ] **Step 2: Update `HamsterModel`**

- Add `kissRole?: 'mochi' | 'mochiko'` to `HamsterModelProps` and destructure it.
- Import `sampleKiss` from `../world/kissLive` (guard with `!inspect`).
- In `useFrame`:
  - Sample the cue once: `const kiss = !inspect && kissRole ? sampleKiss(performance.now()) : null`, `const kf = kiss?.frame ?? null`, `const kcue = kiss?.cue ?? null`.
  - For `kissRole === 'mochiko'` in `far` mode before `kf.contact`, treat the kiss face override as inactive (she waits for the heart); for all other cases, `kissFace = Boolean(kf)`.
  - When the face override is active, fold into morph targets: `Happy` target at least `kf.happy`, `Blink` target at least `kf.eyesClosed` (before auto-blink mixing; make sure contact reads closed by the contact beat rather than lagging far behind). Keep existing expressions working when no cue is active.
  - Fold `kf.anticipation` and `kf.squash` into the `Squash` morph target, clamped to 0..1 (`Math.min(1, squash + kf.anticipation * 0.35 + kf.squash * 0.55)`).
  - Add `kf.blush` to the `a.blush` target (max with existing), and subtract a small ear-perk amount (e.g. `0.16 * kf.faceTurn`) from `earTiltTarget` while the face override is active. Do not alter `inspect` behavior.
- Pass `kissRole="mochi"` in `Explorer` and `kissRole="mochiko"` in `Her`.

- [ ] **Step 3: Animate `Her`**

- Add a `model` ref on the inner `<group scale={HER_SCALE}>` and replace the old conditional revival ring mesh with a permanently mounted ring mesh ref (hidden when not active, `meshBasicMaterial` transparent, `toneMapped={false}`). Ring scale/opacity follow `frame.ring` only when `cue.revived`; expand to ~2× radius and fade out as `ring` goes 0→1.
- In `useFrame`, call `const kiss = sampleKiss(performance.now())` once, then derive `cue`, `frame`, `mode`, `calm`.
- Target logic:
  - `near` and not `calm`: target `cue.spot` with very high damping (~16), face toward Mochi's live position. If `calm`, keep current x/z (no slide) and still face Mochi. After contact, offset target away from Mochi by `0.22 * frame.recoil` while keeping ground height from `footing(...).y + GROUND_OFFSET`.
  - `carry`: keep the existing carry target, but add the nuzzle/lean to the inner model and a small `frame.hop` lift; face Mochi.
  - `far`: freeze x/z at the current position for the whole cue (so the captured `cue.to` stays aligned), still apply terrain height + `bob + frame.hop * 0.14`, face Mochi. Before contact no hop/twirl; at/after contact she catches with hop/twirl.
  - No cue: preserve existing follow/rest/carry logic exactly.
- Apply animation overlays on the outer group y (`frame.hop * 0.14 + frame.tiptoe * 0.08`) and inner model transform:
  - `model.rotation.y = frame ? frame.twirl * Math.PI * 2 : 0` (reset to 0 when no cue; full turn ends visually aligned)
  - `model.rotation.x = frame ? frame.lean * 0.28 : 0`
  - squash scale from `anticipation`/`squash` around `HER_SCALE` (keep x/z reciprocal so volume roughly holds).
  - For `calm`, these overlays are zero by the timeline.
- Keep publishing `live.hx/hy/hz/hHeading` each frame after moving her (using outer group position and heading). Do not update `live.hHeading` with the twirl.
- Only show the revival ring when `cue?.revived && frame && frame.ring > 0`; hide it otherwise.

- [ ] **Step 4: Animate Mochi in `Explorer`**

- Import `sampleKiss` from `./kissLive`. At the top of the `useFrame` body, sample once: `const kiss = sampleKiss(performance.now())`, `const kissFrame = kiss?.frame ?? null`.
- Movement pause: when `kiss` is active, force walking/swimming speed to 0 and pass `canMove: false` to `stepAquatic`; do not clear `input.keys`/`input.stick` so held input resumes after the cue. Keep camera handling untouched.
- Turn: after locomotion updates and before the gait/body transform block, when `kiss && kiss.cue.mode !== 'carry'`, damp `m.heading` and `aq.heading` toward `kiss.cue.faceHeading` using the existing `turn` helper. For `carry`, leave heading alone.
- After the existing `body`/`lean` transform block (the ground/swim block), apply additive kiss overlays when `kissFrame` is present:
  - `body.current.position.y += kissFrame.hop * (kiss.cue.mode === 'carry' ? 0.05 : 0.16)`
  - `lean.current.rotation.x += kissFrame.lean * (carry ? 0.18 : 0.34) - kissFrame.recoil * 0.2`
  - `lean.current.rotation.z += Math.sin(kissFrame.blow * Math.PI) * 0.16` (blow gesture only matters in far mode; lean is 0 elsewhere)
  - multiply lean scale by a volume-preserving squash factor from `anticipation` and `squash` (e.g. y `*= 1 - 0.07 * anticipation - 0.10 * squash`, x/z `*= 1 + 0.035 * anticipation + 0.06 * squash`), without allocating vectors.
- Ensure no overlay remains when the cue is cleared; the existing per-frame transform assignment resets base pose each frame.
- Verify `HamsterModel` in `Explorer` gets `kissRole="mochi"`.

- [ ] **Step 5: Run full verification**

Run:
```bash
pnpm exec tsc -b
pnpm exec vitest run --testTimeout=20000
pnpm build
```
Expected: tsc exits 0; full Vitest suite passes (29+ files, 188+ tests plus new kiss tests); Vite build succeeds.

- [ ] **Step 6: Browser smoke check**

Using the available browser tooling (or `pnpm dev` plus the device browser), verify:
- Near kiss via K and via the Kiss button: both turn, close eyes, squash, blush, hearts sound at contact, bounce/twirl, movement resumes and held input continues working.
- Carry kiss: nuzzle while carried, no character slide, movement locked only for the cue.
- Far kiss: heart arcs from Mochi to Mochiko, sparkles trail, she catches with hop/blush/hearts; she stays at the target while it flies.
- Dormant kiss: revival ring and gold/pink burst appear.
- `prefers-reduced-motion` (emulate in devtools): short beat, no slide/hop/twirl/flying heart, hearts/ring still appear.
- Cooldown press does nothing and does not duplicate audio/particles.

If the browser check is not possible in the current environment, state that explicitly and rely on the timeline/cue unit tests plus tsc/build.

- [ ] **Step 7: Commit**

```bash
git add src/components/HamsterModel.tsx src/world/Her.tsx src/world/Explorer.tsx src/world/KissDirector.tsx
git commit -m "feat(kiss): animate Mochi and Mochiko smooch, carry, and far kiss"
```
