# Phase 0 — Technical audit (2026-12-23)

Baseline for "Mochi's Little World — The World Beyond", on branch
`arena/c2dae8e4-mochi-lil-world` (branched from `main@c85df78`).
Note: the design document asks for a `dev` branch; this session is pinned to
the Arena branch above, so all work lands there.

## What already exists (verified by reading the code)

- **Stack**: Three.js 0.188 (WebGL 2), React Three Fiber 9.8, React 19,
  TypeScript strict (`tsc -b`), Vite 8, Tailwind 4, Zustand.
  `@react-three/rapier` is installed but **unused** — movement is the
  prototype's height-field `footing()` + capsule `pushOut()` solids, which is
  deterministic and cheap on phones. Keep it; do not add Rapier without a
  measured reason.
- **Playable game**: one procedural island (radius ~44–57 units, 8 zones:
  Welcome Garden, Cottage Hill, Flower Meadow, Strawberry Garden, Mushroom
  Grove, Pond & Bridge, Beach & Lighthouse, floating Starry Island).
  Walk/run/hop, follow + postcard cameras, drag/pinch/scroll orbit, touch
  stick + Hop button, berries/feeding/wardrobe, 6 keepsake stars + Star Book,
  kickable hamster ball, pet/pickup, synthesized audio, persisted save.
- **Pure-logic layer** in `src/game/` (rng, movement tuning, mochi state
  machine, progression, save, berries, stars) with 94 passing unit tests.
- **Performance**: instanced flora chunks, merged furniture per zone, one
  painted ground texture, static shadow map, pool of effects. Binary
  phone/desktop split (`isPhone`) drove DPR/shadows/bloom/planting density,
  with drei `PerformanceMonitor` nudging DPR only.
- **Known over-budget** (recorded in DECISIONS.md): ~146 draw calls /
  ~1.0M triangles on the whole-island view — above the 100 / 200k targets.
  Owner previously approved exceeding the triangle budget for the look;
  draw-call reduction remains tracked, now visible in the quality panel.

## Gaps found

| Area | Gap |
| --- | --- |
| Quality | No centralized profiles; phone boolean scattered (`world.ts`, `IslandScene.tsx`); no manual selection; DPR-only adaptation |
| Pause/resume | No explicit pause; relied on dt clamping. No visibility handling, stuck-input risk on return |
| Context loss | `webglcontextlost` showed a fallback, but `restored` was unhandled |
| Regions | Zones existed, but no shared region vocabulary, no load/unload contract for future biomes |
| Creatures | Butterflies/pollen are GPU-animated in `Life.tsx`; no reusable creature behaviour system yet (Phase 3) |
| Water | Pond/sea are walking blockers; no swimming movement profile (Phase 5) |
| Atmosphere | `Climate` warms by star count only; no day/night cycle or weather (Phase 6) |
| Tests | Playwright configured but **zero e2e specs**; no mobile-viewport coverage |
| Bundle | `dist` ≈ 6.6 MB — above the 5 MB initial-download target (models in `public/models`, fonts, three.js) |

## Risks

- `Explorer.tsx` (~870 lines) owns movement, camera, ball, feeding, stars and
  particles in one `useFrame`. Any biome/swim work must extract, not accrete.
- The world is grown once and cached (`getWorld()`); quality-driven density
  changes need a regrow or page reload to take visual effect.
- No real-device testing in this sandbox (see IMPLEMENTATION_LOG).

## Proposed sequence (unchanged from the design doc)

0. Audit + foundations ✅ this change
1. Mobile-ready playable foundation (pause, quality, touch hardening) ✅ this change
2. Region architecture (`src/world/regions.ts`) ✅ contract + tests; streaming of built content follows per-biome
3. Little Garden ecosystem — the island zones already provide garden/meadow/grove/pond; reusable creature FSM is the remaining work
4. Biomes in order: Whispering Meadow → Mushroom Forest → Crystal Creek → Hidden Blue → Ancient Hollow (data stubs in `regions.ts`, geometry not yet built — not presented as done)
5. Swimming/underwater · 6. Day/night + weather · 7. Journal expansion · 8. Polish/profiling on real devices
