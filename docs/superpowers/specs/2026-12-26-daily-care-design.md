# Mochiko's daily care — design

## Intent

The game's main goal is gentle cozy caretaking: Mochi looks after Mochiko. Today her Softness bar only moves when the player acts, and the actions (kiss, berry, flower, carry) have no daily shape.

This feature gives each in-game day a few small care moments — "share something tasty", "give her a flower", "take a walk together" — that Mochi notices through soft cues and resolves with actions that already exist. Finishing them makes Mochiko visibly happy. Nothing expires, nothing punishes, and closing the game pauses everything.

## Goals

- Each care day contains **3 small care moments** drawn from a pool, using existing actions, animations, and sounds.
- Needs are readable without a status-bar feel: a compact "Mochiko's day" HUD panel plus a gentle in-world cue on Mochiko.
- Completing a moment gives a small happy reaction from Mochiko (hearts/sparkle, warm chirp, optional hop/blush). Finishing all 3 gives a quiet "her day feels full and warm" moment.
- Needs move **only while playing**. Coming back mid-day continues the same moments; no real-time decay, no streak, no failure, no timers counting down, no reminder guilt.
- Reuse existing art, models, audio, and particle effects. No new assets.
- No camera lock and no change to Softness gains, costs, cooldowns, or existing action rules.
- Respect `prefers-reduced-motion` and keep per-frame work out of React state.

## Non-goals / anti-goals

- No hunger/loneliness/sleepiness meters, bars, or simulation that drifts Softness. Softness stays the overall sign of her wellbeing, driven by existing actions exactly as today.
- No quest board, reward currency, punishment, streak, or missed-day state. An unfinished day simply waits patiently.
- No new UI modal that interrupts play; the panel stays optional to open.
- No Save schema churn beyond the minimal care fields below, and no changes to unrelated save/economy values.
- No new character rig or GLB animations.

## Constraints

- Work stays on `arena/bf587e08-mochi-lil-world`.
- Existing systems to build on: `src/store.ts` actions (`kiss`, `feedHer`, `giveFlower`, `carryHer`), `src/game/save.ts`, `src/game/herMachine.ts`, `src/game/environment.ts` (8-minute day, `dayT`), `src/world/envLive.ts`, `src/world/Her.tsx`, `src/world/IslandUI.tsx`, `src/world/fx.ts`, `src/audio/mochi.ts`, and the kiss/gift cue patterns (`kissLive`/`giftLive`, `KissDirector`/`GiftDirector`).
- The in-game clock resets to `dayT = 0.34` on every load, so the care day cannot rely on `dayT` alone across sessions.

## Approaches considered

- **A — Gentle need cues only:** Mochiko occasionally shows a hunger/lonely/sleepy icon; Mochi fixes it with an existing action. Natural and minimal, but gives no daily shape or sense of "what shall we do together today?".
- **B — Soft daily care rhythm (chosen):** each day deals 3 care moments from a small pool, surfaced by both a compact HUD panel and in-world cues, completed with existing actions. Gives the day a cozy rhythm and visible purpose without pressure.
- **C — Need meters simulation:** hunger/loneliness/comfort/play meters drift during play and drive Softness. Deepest simulation, but risks feeling like watched bars and turns a cozy game into maintenance.

## Design

### Care day model

A **care day** is a saved set of 3 moments. Persisted fields (bump `SAVE_VERSION` to 6, migration-safe, defaults empty):

- `careDay: number` — counter, also the deterministic deal seed.
- `careMoments: CareMomentId[]` — the 3 moments dealt for the current day (sanitized on load: valid ids, unique, max 3).
- `careDone: CareMomentId[]` — subset of `careMoments` already completed.

Transitions:

1. **Fresh save / empty moments:** deal day 1 on first island open.
2. **Opening the island (fresh visit):** if today's moments exist and are **not** all done, keep them and their progress — she is still waiting for the same little things. If all 3 are done, deal the next day (`careDay + 1`, clear `careDone`).
3. **Dawn during play:** when `envLive.state.dayT` crosses 0.25 (sunrise), deal the next day regardless of progress, clearing `careDone`. Completed moments do not carry over; incomplete ones are quietly replaced (no penalty message). Under `prefers-reduced-motion`, `dayT` is frozen by `stepEnvironment`; instead roll the care day after `DAY_LENGTH_SECONDS` (480 s) of unpaused walk-mode play so the daily rhythm still exists in that mode.
4. Nothing changes while the game is closed. No real-time timestamps, streaks, or missed days.

### Moment pool and dealing

Six moment ids. Each has a definition in `src/game/care.ts`: id, short title, gentle blurb, action hint, and icon. Two groups:

- **Care actions (pick 1 per day):** `berry` ("Share a berry" — feed a strawberry) and `flower` ("Give her a wildflower" — give a flower).
- **Together moments (pick 2 per day):** `kiss` ("Give her a kiss"), `carry` ("Carry her for a little while"), `stroll` ("Take a gentle walk together"), `cozy` ("Sit with her by the cottage").

Dealing is deterministic from `careDay` using the existing `mulberry32` in `src/game/rng.ts`: pick 1 from the care-action group and 2 distinct from the together group, then order them gently (e.g., care action last) for stable display. Guaranteeing 2 no-resource moments per day keeps every day completable even with an empty bag (a berry/flower is still easy to find).

### Completion rules

Pure helpers in `src/game/care.ts` take the current care state plus an event and return the new state and which moments completed. Completions only count for moments currently in `careMoments` and never double-complete.

- **Instant events (`berry`, `flower`, `kiss`):** recorded when the matching existing store action succeeds (`feedHer`, `giveFlower`, `kiss` off cooldown). A cooled kiss or failed give/feed does nothing. To make `berry` reachable on touch as well as keyboard, add a compact **Share berry** HUD button beside Kiss/Give flower that calls the existing `feedHer` action and plays the same existing munch/heart feedback as the `F` key (requires `inventory > 0`). The `F` key stays unchanged.
- **Carry (`carry`):** accumulate 8 s while `carry` is true and the game is not paused.
- **Stroll (`stroll`):** accumulate 20 m of Mochi's horizontal land travel while `mode === 'walk'`, Mochiko is following (not carried, not resting), and `mochiLive.aquatic === 'Grounded'`. Sprinting and hopping count; swimming/diving do not. Ignore any single-frame step over 1 m so zone spawns/teleports never count.
- **Cozy (`cozy`):** accumulate 4 s while Mochiko is resting at her cottage spot, Mochi is within 3 m of her, and `mode === 'walk'`.
- **Active play gate:** timed accumulators (carry/stroll/cozy) only advance when `mode === 'walk'` and not paused. Panels/dialogs do not need to be tracked: Mochi cannot move while a dialog is open, and passive carry/cozy time spent beside her still counts as together time.

Timed progress is session-only (in-memory accumulators in `careLive`), not saved: a reload restarts the clock on an unfinished timed moment while keeping already-completed moments done.

### Reaction cue arbitration

Completing a moment always marks it done immediately and updates the HUD. The visible happy beat (care cue: short hop, blush/happy face, hearts/sparkle, `chirp`) is queued:

- **Instant actions** already run their own kiss/gift/feed reaction. If a kiss or gift cue is active when the care moment completes, CareDirector waits until that cue finishes, then starts the care beat. This avoids stacking face overrides, hops, or sounds.
- **Timed moments** (carry/stroll/cozy) have no competing action cue, so the care beat starts right away.
- The care reaction is cosmetic and does **not** hold Mochiko in place or pause follow/movement; `stroll` continues counting through it.
- When all 3 moments become complete, the extra all-done heart/sparkle flourish fires together with the last care beat (calm: fewer hearts).

### Where it hooks in

- **Pure logic:** new `src/game/care.ts` with types, definitions, `dealCareDay(day)`, `applyCareEvent(state, event)`, progress helpers, `allDone(state)`, `shouldDealOnOpen(state)`, `shouldRollAtDawn(prevDayT, nextDayT)`, `sanitizeCare(...)`.
- **Store:** care state fields live in `SaveData` and the existing game store. Add `openCareDay()`, `rollCareDay()`, and `noteCareEvent(event)`; call the instant care events inside the existing `kiss`, `feedHer`, `giveFlower` store actions *after* they succeed. Completing a moment also raises a short-lived care cue (below) so the reaction fires from the in-world loop, matching the gift pattern.
- **Save:** `defaultSave()` gets empty care fields; `migrateSave` sanitizes `careDay` (non-negative int), `careMoments` (valid unique ids, max 3), and `careDone` (valid ids within moments). `sanitizeCare` keeps a valid partial list as-is; `openCareDay` then redeals whenever `careMoments.length !== 3` (or all 3 are done), so partial/corrupt lists are replaced by a fresh complete day on open. `allDone` is only true for exactly 3 dealt moments all in `careDone`. Old saves simply open to day 1.
- **In-world runtime (`CareDirector`):** mounted once with the island alongside `GiftDirector`. In `useFrame` it watches `envLive.state.dayT` for the 0.25 crossing, tracks carry/stroll/cozy progress using `live` and store state via refs (no per-frame React renders, no per-frame store writes), and only dispatches store events when a threshold is reached. It also owns the care-completion cue timing: when a moment completes, spawn hearts/sparkles from `fx` at Mochiko, play the existing `chirp` sound, briefly set her happy/blush expression, and optionally drive a small hop. Reduced motion uses fewer particles and no hop/twirl.
- **Mochiko (`Her.tsx`) / bubble:** add a small, non-interactive billboard cue above her (drei `Html`/billboarded panel; decorative, `aria-hidden`, `pointer-events: none`) showing the icon for an unfinished moment. It appears briefly at a gentle interval (e.g., ~4 s every ~25 s) only when Mochiko and Mochi are within ~7 m and no kiss/gift is playing, so it reads as her having something on her mind rather than a nagging marker. Under reduced motion the bubble stays static (no bob), still fades.
- **HUD (`IslandUI.tsx`):** add a compact chip beside the existing Mochiko Softness chip — heart icon + `Mochiko's day 1/3` — that opens a small panel styled like existing dialogs/popovers (`role="dialog"`, close on overlay/Escape, included in the P-key guard). Also add the **Share berry** button next to Kiss/Give flower (disabled or hidden at 0 berries) so the berry moment is reachable on touch. Text sketch:

```
🐾 Mochiko's day                     1/3
  ♥ Give her a kiss            done ✓
  🫶 Carry her for a little while
  🍓 Share a berry
  Finish all three to make her day feel
  full and warm.
```

  Each row uses the existing icon vocabulary (inline SVG, like other HUD icons) and short gentle copy; a done row is softly checked/toned down. All complete shows a warm line ("Her day feels full and warm.") with a heart; the chip reflects the full state. No countdowns or "expires" text.
- **Effects/audio:** reuse existing `fx.emit` kinds (`heart`, `sparkle`, maybe `petal`), existing `mochiAudio.play('chirp')` (or the gift chime if chirp feels too slight), existing archive/sound gating. No new sound recipes or assets. Completing all 3 gives one extra small heart/sparkle flourish and a warm panel state, not a currency reward.

### Softness and balance

Softness is untouched: `kiss` +35, `feedHer` +25, `giveFlower` +15 and their cooldowns/requirements remain exactly as today. Care moments add no Softness, currency, or unlocks — they give daily shape, cues, and a happy reaction. No live Softness decay is added.

## Reduced motion

- No hop/twirl on care completion; keep blush/expression and a small heart burst (fewer particles), matching the calm gift/kiss paths.
- Bubble is static, no bobbing or scale pulse.
- Panel transitions stay instant/subtle.

## Verification

- Unit tests in `tests/game/care.test.ts`: deal determinism and variety across days, exactly 3 unique moments with 1 care-action + 2 together moments, instant event completions (and no-op for cooled/irrelevant events), timed progress thresholds for carry/stroll/cozy, idempotent completion, all-done detection, open/dawn rollover rules, and sanitize behavior.
- Save tests: v5 → v6 migration yields empty care fields; corrupt care data is sanitized; round-trip preserves a valid day.
- Store tests: successful kiss/feed/give advance the matching moment, cooled/failed actions do not, completing all 3 leaves no duplicate completions, `openCareDay` keeps incomplete days and rerolls complete ones.
- `pnpm exec tsc -b`, `pnpm exec vitest run`, `pnpm build` (lint is unavailable on this Android environment due to `oxlint` SIGILL, unrelated to code).
- In-browser sanity check: day panel shows 3 moments, each can be completed by its action, bubble appears gently, reduced-motion path is calm, reload mid-day keeps progress, finishing all and reloading deals a new day, dawn rollover works.

## Builder notes / left to the builder

- Exact wording of titles/blurbs and the panel microcopy; keep it cozy and non-directive (no "you must" or countdowns).
- Exact selection order and which icon glyphs map to each moment (reuse existing icon style).
- Tuning accumulators (8 s carry / 20 m stroll / 4 s cozy) and the bubble interval, kept as named constants in `src/game/care.ts` or `careLive.ts`.
- Whether the bubble uses drei `Html` or a billboarded mesh; keep it light, pointer-passive, and readable on mobile.
- How the care face override layers onto `HamsterModel` alongside kiss/gift overrides (follow the existing `giftFace`/`kissFace` blend pattern).
- The extra all-done flourish amount; keep it small and reuse existing effects.
