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

## Not yet done (honest status)

- Phase 3 reusable creature FSM, Phase 4 biome geometry, Phase 5 swimming,
  Phase 6 day/night + weather, Phase 7 journal expansion beyond the Star
  Book: not implemented. Planned biomes exist only as region data.
- Whole-island view still exceeds the 100-call / 200k-triangle budget
  (pre-existing, owner-approved for triangles; see DECISIONS.md).
- Bundle is ~6.6 MB vs the 5 MB target; needs model/font diet in Phase 8.
