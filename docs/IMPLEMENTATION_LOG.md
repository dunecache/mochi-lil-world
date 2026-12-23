# Implementation log

## Phase 0 — Audit & technical foundation · 2026-12-23

- Full audit in `docs/AUDIT.md`. Baseline before changes: `pnpm test` 94/94,
  `pnpm build` OK, `dist` ≈ 6.6 MB. Existing island game was already playable
  on desktop and touch; no unrelated systems were rewritten.
- Branch: work is on `arena/c2dae8e4-mochi-lil-world` (session-pinned).
  The design doc's `dev` branch could not be used without abandoning the
  session's tracked branch.

## Phase 1 — Mobile-ready playable foundation · 2026-12-23

- **Adaptive quality** (`src/quality/`): pure `QualityGovernor` (EMA frame
  time, 2 s evaluation windows, 90-sample minimum, 6 s cooldown, 3-window
  upgrade streak — steps down fast, up slowly, never oscillates), capability
  detection from `deviceMemory`/`hardwareConcurrency`/pointer (no UA
  sniffing), Low/Medium/High profiles (DPR range, shadows on/max size,
  bloom, tuft distance, pollen, fog far). Manual selection persists in
  `localStorage`; Automatic is the default. Wired into the renderer:
  DPR, sun shadows + map size, bloom gate, tuft culling distance, pollen
  gate, fog far, planting density at world-grow time. Replaces the ad-hoc
  `phone`/`sharp` logic and drei `PerformanceMonitor`.
- **Pause/resume**: `paused`/`autoPaused` in the island store; tab hidden →
  auto-pause + all inputs cleared; tab shown → resume only if auto-paused.
  Manual Pause button + `P` key + overlay panel. Pausing sets the R3F
  frameloop to `never`, so backgrounded tabs cost no GPU.
- **Context loss**: `webglcontextrestored` now reloads cleanly (see code
  comment in `IslandScene.tsx`) instead of leaving a blank canvas.
- **Performance visibility**: in-canvas probe publishes fps, frame ms, draw
  calls, triangles and loaded-region count (throttled to 2 updates/s, never
  per-frame React state). Shown in the new Graphics panel (header chip).
- **Region contract** (`src/world/regions.ts`): zones as built regions with
  neighbours following `MAIN_PATH`, the five Phase-4 biomes as data-only
  planned regions, plus `regionAt` / `regionsToLoad` / `shouldUnload`.
  Used by the quality probe for the loaded-region count.
- **Tests**: +8 unit tests (governor hysteresis/cooldown/spike immunity,
  detection table, region load/unload rules) → 102/102. New Playwright
  smoke spec (`e2e/smoke.spec.ts`): desktop 1280×720 load + W-walk +
  pause/quality dialogs, Pixel 7 touch controls, console-error gate,
  screenshots to `e2e/shots/`.
- Verification in this sandbox: `tsc -b` clean, `pnpm vitest run` 102/102,
  `pnpm build` OK, `oxlint` 0 errors. **Playwright could not run here**:
  the sandbox has no browser binary and the Playwright CDN is outside the
  allowed egress hosts, so `pnpm e2e` must be run on a machine where
  `playwright install chromium` works. SwiftShader numbers would not be
  representative of a real phone anyway; no real-device testing was done.

## Fix — “Mochi’s island couldn’t start” · 2026-12-23

Reported on a real device via the preview: the generic fallback fired with no
diagnosis. Root-cause class: 3D start-up failure (GPU context loss / out of
memory / no WebGL 2 in the frame) was unrecoverable — every failure path led
straight to the error screen.

- WebGL 2 is probed with a throwaway context before the real canvas mounts;
  if unavailable the fallback now says so specifically.
- First start-up failure (boundary error or context loss) now auto-reloads
  once into **safe mode** (`?safe=1` + session flag): lowest quality profile,
  lightest planting (0.42), 1024px ground paint. The session flag prevents
  reload loops; the error screen (now showing the real error text, with
  “Try lightweight mode” / “Try again”) appears only if safe mode also fails.
- `getWorld()` retries a failed full-density grow once at light density.
- Context-restored reloads into safe mode instead of plain-reloading.
- Model/Draco URLs are now `BASE_URL`-relative instead of leading-slash
  absolute (a sub-path host would 404 them and kill the scene via Suspense).
- Verification: `tsc -b` clean, 105/105 unit tests (incl. safe-mode/probe
  tests), production build OK, preview server serves the new bundle.
  A real browser could not be run in the sandbox (no browser binary;
  Playwright/Electron downloads blocked by egress; system Chromium missing
  libnss/libnspr and no libc headers to build them) — the user retest in
  their browser is the confirming check. If it still fails there, the
  fallback now prints the actual error message.

## Phases 2, 3, 6, 7, 8 · 2026-12-23

- **Phase 2 (streaming)** — widespread species sector-chunked (6 chunks),
  furniture lots carry their zone; while walking, far flock chunks, lots
  and signs are skipped by camera distance. Postcard/overview shows all.
- **Phase 3 (creatures)** — pure fixed-timestep FSM (`src/game/creatures.ts`:
  idle/wander/eat/sleep/react, home ranges, startle-and-flee) rendered as
  one InstancedMesh per species (rabbits, birds, ducks — 3 draw calls for
  14 creatures). Tapping a creature startles it (hearts + chirp).
- **Phase 6 (environment)** — pure sim (`src/game/environment.ts`): 8-minute
  day, sun travel with night palette blending, clear/rain spells with
  ramped intensity, gusty wind feeding the shared foliage uniform
  (`air.uWind`). Rain is one Points draw around Mochi, off on Low quality
  and with reduced motion.
- **Phase 7 (journal)** — persisted discovery journal (separate storage
  key): 3 creature kinds + 6 points of interest, discovered by proximity
  (2 Hz probe) or tapping; places reuse the island store's found list.
  HUD chip shows known/total; panel groups creatures/places/quiet corners.
- **Phase 8 (polish/optimization)** — region-count computation in the
  quality probe throttled from per-frame to ~1 Hz (it allocates);
  long-press context menu suppressed on the canvas; e2e spec extended
  (Low quality selection, journal panel). Still open: real-device
  profiling, whole-island draw-call/triangle budget in overview mode,
  and bundle diet (hamster GLB dominates initial download).
- Verification: `tsc -b` clean, 114/114 unit tests, production build OK.
  Browser/e2e execution still impossible in this sandbox (no browser
  binary; downloads blocked) — `pnpm e2e` remains to be run where
  Chromium install works, and no real-device testing has been done.

## Remaining slices of Phases 2, 3, 6, 7, 8 · 2026-12-23 (follow-up)

- **#2** Streaming lifecycle with hysteresis (`nextStreamState`: load <90,
  unload >125) drives furniture culling — no boundary thrash. Geometries
  stay resident while far (instanced/shared island content); true GPU
  disposal belongs to per-biome streaming in Phase 4.
- **#3** Pond frogs added (same FSM + journal entry); creatures now tick
  at 30/10/4 Hz by distance to Mochi (30 Hz <25u, 10 Hz <60u, 4 Hz beyond).
- **#6** Breeze weather between clear spells (stronger sway, no rain;
  calmed under reduced motion) and per-region atmosphere tints damped
  into fog/haze by Climate (grove green, star lilac, beach warm…).
- **#7** Collected-object milestones: first strawberry, ten picked, all
  six stars — recorded from the main save by the probe; Collected section
  in the journal panel; totals updated.
- **#8** All sign faces merged into one draw call (shared atlas);
  bloom/post-processing split into a lazy chunk (`BloomEffect`, 118 KB)
  that phones never download (icons chunk 1.19 MB → 1.07 MB).
  Still open: real-device profiling, overview-mode draw-call budget,
  hamster-GLB-dominated bundle size.
- Verification: `tsc -b` clean, 117/117 unit tests, production build OK
  with the lazy bloom chunk confirmed in output. Browser/e2e execution
  remains impossible in this sandbox; no real-device testing done.

## Started phases completed · 2026-12-23 (follow-up 2)

- **#2 complete for the island**: hysteresis streaming lifecycle drives
  culling, and unload now also disposes the zone's furniture GPU buffers
  (Three re-uploads from CPU attributes on return). Remaining-by-design:
  per-biome asset disposal arrives with Phase 4's separate regions.
- **#3 complete for the island roster**: 4 species (rabbit/bird/duck/frog)
  on the shared FSM, distance-tiered tick rates, quality-scaled instance
  counts. Fish arrive with Phase 5.
- **#6 complete for the island**: day/night cycle, clear/breeze/rain
  weather, wind-driven foliage, per-region tints. New-biome atmospheres
  arrive with Phase 4.
- **#7 complete for the island**: creatures, places, collectibles, POIs
  and weather entries (25 total), persisted. Biome/underwater entries
  arrive with Phases 4/5.
- **#8 budgets, measured from the production build**: initial download
  ≈ 480 KB gzipped JS/CSS/fonts + 3.9 MB model GLBs ≈ **4.4 MB < 5 MB
  target** (unused Sculta GLBs in `public/models` are never fetched, so
  the 6.8 MB `dist` size is not the download size). Draw calls in walk
  mode are bounded by region culling; whole-island overview remains
  above the 100-call aspiration (owner-approved for triangle count in
  DECISIONS.md). Still unverifiable here: Playwright execution and
  real-device thermals — needs a machine with a browser.

## Phase 4a foundation — five biome discs (2026-12-23)

- Five new zones/discs beyond the rim: Whispering Meadow, Mushroom Forest,
  Crystal Creek, Hidden Blue, Ancient Hollow (`BIOMES` in `layout.ts`),
  each with its own `biomeGround` profile, reached by stone causeways
  (`GATEWAYS`; cloud steps for Ancient Hollow from Mushroom Forest).
- `terrain()` blends discs via `biomeGround` (single height source);
  `footing()` gains gateway + disc branches. Hidden Blue is a crater
  lagoon: dry lip shore + centre islet, moat between them is deep water
  (blocked on foot until Phase 5 swimming — not faked).
- Disc meshes, causeway stones, creek ribbon + lagoon water, crystal
  flora species, per-disc scatter planting, gateway signs/props,
  residents (creatures), region atmosphere tints, and journal POIs wired.
- Regions/UI: 13 regions, biome colours/icons, island map pins for biomes
  filtered off-chart. Tests updated to the 13-zone world (118 passing,
  incl. new gateway-landing test). tsc clean, lint 0 errors, build OK.
- Still pending in Phase 4: per-biome signature content passes (hero
  trees/shrines), Playwright + real-device verification (no browser in
  sandbox), and Phase 5 swimming for the lagoon moat.

## Phase 4 — Whispering Meadow signature pass (2026-12-23)

- Landmarks on the gusty ridge: a cream stone windmill (merged into the
  whispering-meadow lot, fantail vane, stone skirt) whose four sails are a
  single mesh spun in `IslandScene` at a speed following the live Phase 6
  wind (`envLive.state.wind`); reduced-motion slows it to a drift.
- The leaning hero tree (scaled shade tree) above a picnic spot, a stone
  path (`MEADOW_PATH`) from the causeway landing to the windmill, and five
  ribbon poles whose strips sway via per-vertex `aSway` in the shared clay
  shader — no per-frame CPU cost.
- Planting enriched (more wildflowers/tall swaying grass), scatter keeps
  clear of the landmarks, windmill/hero tree registered as movement solids.
  Journal POI blurb now names the windmill. Tests: 119 passing (new
  landmark-footing test); tsc/build/lint clean; dev server HTTP 200.
  Visual check still pending a browser environment (sandbox has none).

## Phase 4 — Mushroom Forest signature pass (2026-12-23)

- The Eldest Cap: a giant spotted coral mushroom with a fairy house in its
  stem (door, step, glowing windows, chimney puffs, rim lantern) ringed by
  a fairy ring of mini mushrooms and pebbles — merged into the
  mushroom-forest lot, registered as a movement solid.
- Glow-shroom grove: three clusters of pale-stemmed mushrooms whose teal
  caps render with an unlit glow material (world-space stems/caps exported
  from `grow()`, two draw calls), enchanting at dusk.
- Stone path from the causeway landing to the Eldest Cap door, a mossy
  fallen log (segment solid) with sprouting baby mushrooms, a bench
  facing the Cap, enriched fern/shroom planting with landmark exclusions,
  and a forest bird resident. Journal POI blurb updated. Tests: 120
  passing; tsc/build/lint clean; dev server HTTP 200. Visual check still
  pending a browser environment.

## Phase 4 — Crystal Creek signature pass (2026-12-23)

- Singing-crystal cluster on the north bank: three hero crystal groups
  (flora geometry at 1.1–2.6× scale) rising from a stone plinth, solid.
- Stepping-stone crossing over the channel at the path junction, a plank
  jetty with posts on the south bank, richer reeds/grass/flowers, landmark
  scatter exclusions and solids, parasol by the jetty. Journal POI blurb
  updated. Tests: 121 passing; tsc/build clean.

## Phase 4 — Hidden Blue signature pass (2026-12-23)

- The quiet islet gains its stone cairn topped with a crystal; a plank
  boardwalk hugs the crater lip on the home side and a mooring jetty
  reaches over the moat towards the islet (crossing still waits for
  Phase 5 swimming). Lip bench, richer palm/dune planting with
  boardwalk/jetty exclusions, journal POI update. Tests: 122 passing;
  tsc/build clean.

## Phase 4 — Ancient Hollow signature pass (2026-12-23)

- The First Tree: a 2.6× shade tree ringed by nine weathered standing
  stones with slab steps; a rope swing hangs from its SE branch and
  sways with the live wind (reduced-motion stills it). Two glowing stone
  lanterns light the path from the cloud-step landing; richer moss/fern
  planting with landmark exclusions and solids; journal POI updated.
  Tests: 123 passing; tsc/build/lint clean; dev server HTTP 200.

## Phase 4 complete (2026-12-23)

All five biomes now have signature passes: Whispering Meadow windmill,
Mushroom Forest Eldest Cap + glow grove, Crystal Creek singing crystals,
Hidden Blue cairn/boardwalk/jetty, Ancient Hollow First Tree + swing.
Remaining Phase-4-adjacent work rolls into Phase 5 (swimming opens the
Hidden Blue moat crossing; fish/underwater entries) and the long-pending
browser verification (Playwright + real device), which this sandbox
cannot run.

## Not yet done (honest status)

- Phase 5 swimming/underwater: not implemented. Phase 4 is complete
  (foundations in 4a, signature passes per biome); Hidden Blue's moat
  crossing and fish journal entries wait on swimming.
- Whole-island overview still exceeds the 100-call / 200k-triangle
  aspiration (pre-existing, owner-approved for triangles; see DECISIONS.md).
  Initial download meets the 5 MB budget (see Phase 8 note above).
- Playwright execution and real-device testing still pending an
  environment with a browser.
