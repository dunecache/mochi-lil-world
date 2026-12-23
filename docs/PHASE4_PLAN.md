# Phase 4 plan — Additional biomes (with leftovers integrated)

Status: planning only. No biome geometry exists yet; `src/world/regions.ts`
holds the five biomes as data stubs (`built: false`).

## Spatial strategy

Each biome is a separate sculpted disc beyond the island's rim (the Starry
Island precedent: its own ground function, footing special-case, and a
built disc mesh in its furniture lot — see `layout.ts: STARS/starsGround`
and `builds.ts: starryIsland()`), reached on foot by a causeway:

| Biome | Centre (stub) | Gateway from | Identity sketch |
| --- | --- | --- | --- |
| Whispering Meadow | [-90, 10] | Stone causeway west from Flower Meadow coast | Tall swaying grass, wind, birds & rabbits |
| Mushroom Forest | [-95, -40] | Stepping stones north from the Meadow | Oversized mushrooms, cool shade, frogs |
| Crystal Creek | [95, -20] | Stone causeway east from Pond side | Creek channel, crystal clusters, ducks |
| Hidden Blue | [80, 60] | Stepping stones south-east from Beach | Lagoon islet, lilies, deep blue |
| Ancient Hollow | [-70, -85] | Cloud steps from Mushroom Forest (STAIR pattern) | Ring of elder trees, standing stones |

Discs sit over the sea; the island's painted terrain mesh
(`ground.ts: islandTop`, rim-bounded) is untouched. Each biome disc is its
own vertex-coloured mesh placed in that zone's furniture lot, so the
existing streaming culling/disposal applies unchanged.

## Common pipeline (built once in 4a, reused per biome)

1. **Data** — flip `built: true` in `regions.ts`; add a `Zone` per biome in
   `layout.ts` (`ZoneId` union, spawn/heading/postcard view). This auto-wires
   arrival detection, the place rail, map-of-finds counting, and walking
   spawns. `IslandUI` needs a `COLOURS` entry and a `ZoneIcon` per new zone.
2. **Terrain/footing** — `biomeGround(id, x, z)` disc height profiles in
   `layout.ts`; `terrain()` takes the max of island and disc heights (gated
   by a cheap bounding-radius reject so the per-frame cost stays flat);
   `footing()` gains a disc branch before the island branch (Starry Island
   pattern); `clearance()` gains disc-edge terms for scatter.
3. **Gateways** — causeway/cloud-step splines via the existing `spline()`
   helper, with a `causewayY(t)` ramp and a `footing` branch like `STAIR`.
4. **Content** — disc mesh builder in `builds.ts` (displaced circle +
   underside skirt, vertex-coloured); scatter in `scatter.ts` reusing
   `Spot`/`Solid` and existing flora/builders; 1–2 signs per biome (the
   sign atlas is row-based — adding rows is safe); biome props from the
   existing builder catalogue first (bench, stump, fence, crate, pots).
5. **Life** — creature defs added to `CREATURE_DEFS` (existing rabbit /
   bird / duck / frog kinds first; a new kind only if a biome truly needs
   one); `REGION_TINTS` entry in `environment.ts`.
6. **Journal** — places arrive free via `found`; add one POI per biome in
   `journal.ts` (probe already handles proximity discovery).
7. **Map** — `MAP_SPAN` is 58, so biome pins would fall off the chart.
   Decision: keep the map island-only and hide pins outside 0–100%
   (biomes are tracked in the journal, not the island chart).

## Per-biome content passes

- **4b Whispering Meadow** — tall-grass species chunks (reuse `grassTuft`
  tints), flower drifts, a wooden windmill silhouette from existing
  builders if it composes well, birds + rabbits, POI “the gusty ridge”.
  Breeze weather reads strongest here (wind already global).
- **4c Mushroom Forest** — scaled-up mushroom species, fern density,
  deep-green tint, frogs + rabbits, POI “the eldest cap”.
- **4d Crystal Creek** — creek channel carved into the disc profile with a
  water strip reusing the pond material, new `crystal` flora builder
  (tapered hex cones via Kit), ducks + frogs, POI “singing crystals”.
  This biome is the on-ramp to Phase 5 water.
- **4e Hidden Blue** — lagoon disc: sandy islet centre, lily pads, deep
  blue tint, birds. Walking stays on the islet/stones; swimming itself is
  Phase 5 (do not fake it here).
- **4f Ancient Hollow** — elder scaled trees in a ring, standing stones,
  cloud-step arrival, POI “the first tree”. Quiet finale; densest tint.

## Leftovers folded in

| Leftover | Where it lands |
| --- | --- |
| #2 true GPU disposal per region | Already landed for island lots; biome lots inherit it. Per-biome *build/unbuild* (geometry never created until first visit) only if memory profiling on a real device demands it — decide after 4b |
| #3 per-biome species | Step 5 of the pipeline; kinds reused from the island roster |
| #6 biome atmospheres | `REGION_TINTS` entries per biome (step 5) |
| #7 biome journal entries | One POI per biome + places via `found` (step 6) |
| #8 overview draw calls | Biome chunks are sector-split and far-culled while walking; overview will grow — track via the in-game stats panel when a browser is available. No new tech needed before 4b |
| Verification debt | Add footing-reachability unit tests per gateway (sweep the spline, assert `footing().ok` — the existing `terrain.test.ts` pattern), plus e2e teleport-to-biome checks in `e2e/smoke.spec.ts` for whenever Playwright can run |

## Sequence & commits (one biome per commit, verified each time)

1. `docs:` this plan
2. `feat(world): biome discs, gateways and zone wiring (Phase 4a)` —
   empty but walkable biomes, zones in UI/journal counts, footing tests
3. `feat(world): whispering meadow`
4. `feat(world): mushroom forest`
5. `feat(world): crystal creek`
6. `feat(world): hidden blue`
7. `feat(world): ancient hollow and Phase 4 polish`

Verification per step: `tsc -b`, `pnpm test`, `pnpm build`, oxlint.
Browser/e2e verification when an environment with a browser is available.

## Acceptance criteria (per biome)

- Reachable on foot from its gateway; `footing()` true along the whole
  causeway and disc interior (unit-tested sweep), false off the disc edge
- Arrival fires (zone found), journal POI records, tint applies
- Creatures present and behaving; no console errors; builds green
- Far biome lots/chunks cull and dispose like island zones

## Risks / decisions

- `terrain()` is called per frame (camera, footing); disc checks must
  early-out by bounding radius or mobile frame time regresses.
- Overview (`look` mode) shows everything: five more discs raise the
  whole-island draw calls. Accepted for now; revisit with real profiling.
- Hidden Blue must not promise swimming before Phase 5 — islet/stones only.
- Sign texts are place names only (no personal content involved).
