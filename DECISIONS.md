# Decisions

## Package manager: pnpm
Owner requested pnpm. Lockfile is `pnpm-lock.yaml`; `packageManager` is pinned to `pnpm@12.16.1`. npm lockfile removed.

## No post-processing package
`@react-three/postprocessing` was removed: the spec forbids bloom/expensive post-processing, and its peer range conflicted with three 0.188. three stays at 0.188 as specified. **Superseded** by the owner world port below (bloom reinstated with the owner's prototype; quality presets in M9 must be able to turn it off).

## Sculta pinned exact
`sculta-3d` is pinned to `0.4.7` (no caret) as required. `pnpm assets` runs `tools/build-assets.mjs`, which builds `art/*.sculta` into `public/models/*.glb` + `art/previews/*.png`. Build fails if any WARN:/ERR: line appears.

## Starter art scripts copied verbatim
`art/*.sculta` for milestone 0 are the spec's tested starters. `art/house.sculta` roof reads flat in the studio preview; revisit shape in milestone 1/3.

## Mochi model: owner-supplied "Mochi showcase" workspace (Blender generator)
The owner supplied a workspace zip (`mochi-showcase`) built for the "Cozy Storybook Diorama 3D" art direction. Its source and generated assets are stored under `art/owner/mochi-showcase/` (`README.md`, `scripts/blender_hamster_generator.py`, `scripts/crop_reference.py`, `models/hamster_character.glb`, `models/hamster_accessories.glb`). `pnpm assets` copies the two GLBs to `public/models/mochi.glb` and `public/models/mochi_accessories.glb`; this replaces the earlier owner-export GLB + `tools/import-owner-mochi.mjs` (retired) and the Sculta rebuilds (removed; see git history). This is the approved exception to "all models from `art/*.sculta`": Mochi and the fitted wardrobe accessories are not built from Sculta and the `.glb` files are never hand-edited.

Character facts: Blender 5.2 export (Khronos glTF Blender I/O v5.2.42), 17 named meshes (`Mochi` root, `Body_MainFur`, `Belly_LightFur`, `Muzzle_LightFur`, `Cheek_Blush`, `Ear_L/R`, `Ears_Inner_L/R`, `Eyes`, `Eyes_Highlight`, `Mouth`, `Mouth_Cavity`, `Nose`, `Paws_Feet`, `Tail`, `Teeth`, `Tongue`), 42,592 triangles, 7 morph targets (`Blink`, `Happy`, `Excited`, `Sleepy`, `Surprised`, `Squash`, `Stretch`), 6 clips (`Idle` root/ear animation + 5 expression morph clips), Draco-compressed (`KHR_draco_mesh_compression`, 3.9 MB), exact palette (fur #F2B878, cream #FFF0D9, inner ears/blush #F598A5, nose #F58C9C, paws/feet #F3A5A8, eyes/mouth #392522, teeth #FFFDF8), cheek blush as an alpha overlay texture. The generator authors Mochi 2.365 units tall; `src/scene/Mochi.tsx` scales the rig to the game's 1.05-unit height (0.444x) so world and accessory anchors match. DRACO decoders from the workspace are vendored at `public/draco/` (no CDN dependency).

`src/scene/clay.ts` ports the workspace's soft-clay material (wrapped diffuse, albedo-capped shading, capped specular) and `src/scene/Mochi.tsx` ports its idle blink/breathing/ear-twitch, morph expression weights, squash/stretch/hop reactions and accessory pop-in. `Mochi` accepts `expression`, `reactionKey` and `accessory` props; `src/ui/MochiPreview.tsx` is a dev-only bar for checking all expressions and accessories. `public/models/mochi_accessories.glb` contains fitted `FlowerCrown`, `Glasses` and `WizardHat` nodes and supersedes the Sculta accessory GLBs for wardrobe (M5); the old Sculta accessory files are still built by `pnpm assets` until that wiring lands. The previous 202k-tri owner export, 19k-tri Sculta rebuild and 22-part reference script were removed.

## Reference art
Owner supplied `art/reference/concept.png` (world concept) and `art/reference/mochi-character.png` (Mochi character sheet). The character sheet is the visual target for Mochi's colors, proportions and parts.

## M1 island: height-field terrain, one water plane, clay-shaded Sculta props
**Superseded** by the owner world port below. Kept for history.

## Owner world + movement port (M2/M3 base)
Owner downloaded the full prototype workspace (`workspace-01a2a2fa…zip`, extracted references under `/data/data/com.termux/files/usr/tmp/opencode/ws2/`) and chose "Port world + movement, use same implementation". We copied `src/world/*`, `src/components/*`, `src/data/*`, `src/lib/*`, `src/store/useDemoStore.ts`, `App.tsx`, `SheetPage.tsx`, `main.tsx`, `index.css`, `public/reference/*.webp` verbatim, and added their dependencies (tailwindcss v4 + vite plugin, @fontsource/fredoka, @fontsource-variable/figtree, @react-spring/three, @react-three/postprocessing, postprocessing). The M1 `src/scene/*`, `src/world/{Terrain,terrain,palette}`, `src/ui/MochiPreview.tsx` and tests for the old layout were replaced/rewritten. `public/models/mochi*.glb` became `hamster_character.glb` and `hamster_accessories.glb` (same files, names matching the ported `HamsterModel.tsx`), and `tools/build-assets.mjs` copies them under those names.

What the port gives us:
- Island radius ~44–57 units with 8 zones matching the roadmap (Welcome Garden, Cottage Hill, Flower Meadow, Strawberry Garden, Mushroom Grove, Pond & Bridge, Beach & Lighthouse, floating Starry Island). `layout.ts` holds the height field `terrain()`, coastline `rim()`, `footing()` (pond/sea off limits, bridge deck, dock, cloud stairs, floating island) and `clearance()`.
- `Explorer.tsx`: WASD/arrows walk, Shift run, Space hop, touch stick, drag/pinch/scroll orbit, waddle/squash-stretch, kickable hamster ball, zone arrival detection + cheer, walk-follow and postcard zone cameras, whole-island view, reduced-motion.
- Procedural clay world (`builds.ts`, `flora.ts`, `kit.ts`, `scatter.ts`, `ground.ts`, `paint.ts`, `world.ts`) with deterministic planting (seed 2024), instanced species chunks, signs, paths, painted ground/map, custom clay/sea/water/sky shaders (`materials.ts`), ambient life (`Life.tsx`), and island UI/store (`IslandUI.tsx`, `useIslandStore.ts`).
- `/#sheet` character-sheet page (from the same workspace) alongside the island at `/`.

Overrides recorded:
- The island world is entirely procedural code (no `art/*.sculta` props and no `.glb` models): approved owner implementation for the world, replacing the M1 Sculta prop pipeline. The Sculta scripts in `art/` remain for M5/M6 props until superseded.
- Bloom/postprocessing and VSM shadows come with the owner's implementation; budget tuning (density, DPR, bloom/shadows toggles) is tracked for M9 quality presets. Frame budget must be re-measured on device before M2 closes.
- Movement uses the prototype's custom capsule push-out + height-field footing, not Rapier, and its tuning differs from spec 2 (walk 4.2 / run 7.4 vs 3 / 5.5; jump 5.4/17 vs apex 1.1/g=18; camera 7.6/~12° vs 6/~25°; no coyote/jump buffer yet). Reconcile in M2.
- `Fixture`/persistence (`src/store.ts`), personality state machine, strawberries/feeding/wardrobe, memory stars/book, audio, tutorial/ending are not in the prototype and remain for M4–M8; the prototype's star decorations and kickable ball are not the M6/M7 systems.

Spawn/overview capture retaken at `art/previews/island.png` (storybook island, cottage, lighthouse, paths, Starry Island visible; UI map and zone rail present). `pnpm build` and `pnpm test` (29 tests) pass.

## M2/M3: movement tuning, collision choice, boundary and budget
- Movement tuning lives in `src/game/movement.ts`: walk 3, run 5.5, jump apex 1.1 m (gravity 18), coyote + jump buffer 120 ms, camera distance 6, pitch 25°, recenter 3 s. `Explorer.tsx` reads these constants.
- Touch screens keep the prototype's gentler pace via `TOUCH_PACE`, initially 0.62 and then raised to 0.744 (x1.2) at the owner's request. Desktop stays on spec tuning.
- Character controller keeps the prototype's capsule push-out (`scatter.ts`) + height-field footing instead of Rapier: owner asked for the same implementation, and it is deterministic and cheap on phones. Rapier remains installed for a possible M7 ball body. Step rejection drops a move if the target has no footing or differs > 0.75 m in height, so Mochi cannot leave the terrain.
- Boundary: `footing()` now also requires `inland(x, z) > 0.65` even on the beach shelf (except dock, bridge, cloud stairs and Starry Island), because the beach shelf extends past the cliff in places. Tests sweep the coast ring, all paths, the dock end and the cloud stairs.
- Procedural island world is the permanent override for the island/landmarks (no Sculta props for v1). The Sculta scripts remain only for M5/M6 pickups if needed.
- Budget measured with the real renderer on the whole-island view: desktop 1440 wide = 146 draw calls / 1.02M triangles (1.08M geometry triangles total, 79 instanced batches, 137 visible mesh objects); phone tier at 500×759 = 148 draw calls / 748k triangles. Both exceed the spec's 100 calls / 200k visible-triangle target. Owner approved exceeding the older triangle budget; the phone tier cuts planting to 0.42, DPR to 0.75–1.15, shadows to 1024 PCF and disables MSAA/bloom. Reducing draw calls / quality presets is tracked in M9.
- `window.__three` and `window.__cam` are gated by `import.meta.env.DEV`. Screenshots: postcards in `art/previews/zones/`, overview `art/previews/island.png`, behind-Mochi `art/previews/m2-walk.png`.

## Skeleton rendering
`GameCanvas` uses the Mochi showcase's calibrated three-point studio rig (hemisphere + key/fill/rim directional lights, flat, percentage shadows, fog) with temporary `OrbitControls` over the M1 island so Mochi and the spawn view can be inspected. OrbitControls is a placeholder viewer; milestone 2 replaces it with the third-person camera.

## Personalization
Owner chose placeholder values for section 11. `src/content/gift.ts` keeps `TODO_` strings and language `en`. Never invent personal text.

## Strict TypeScript
`strict: true` added to `tsconfig.app.json`. TypeScript is 7.1.2 (native build). Build is `tsc -b && vite build`.

## Lint on Termux
`oxlint` exits with SIGILL on this Android/Termux device (its native binding crashes on startup). Not a code error; type safety is enforced via tsc. Re-test if the environment changes.

## Playwright
Config exists with desktop 1280x720 and Pixel 7 projects, SwiftShader args, webServer on `pnpm preview`. Browsers are not installed on this device yet; e2e tests land in milestone 9.

## Tests
`pnpm test` runs Vitest (node environment) over `tests/**/*.test.ts`. Tests import from `src/` with relative paths; `src/game/*` imports nothing from React or Three.

## M5: strawberries, feeding and wardrobe
- Berry patch logic is pure TS in `src/game/berries.ts` (`createBerryField`, `pickBerry`, `advanceBerryField`): ten spots start ripe; each picked spot records its pick time; every full 60 s the three oldest picked spots regrow. The clock uses real frame delta (not the movement clamp) so low frame rates do not slow regrowth; huge deltas are capped by only regrowing three per 60 s batch and skipping when none are picked. `Berries.tsx` advances one shared field and emits a small sparkle on regrowth; in-world state resets on reload (only lifetime totals live in the save).
- The ten pickable spots sit on the four raised strawberry beds (`src/world/berries.ts`), placed near the bed edges so a walkable row is always within `BERRY_PICK_RADIUS = 1.45` (max tested distance 0.81); `tests/game/berrySpots.test.ts` verifies each spot is in the zone and reachable against the real scatter/fence collisions. Pickups trigger by proximity while walking; each emits 10 clay bits, bumps the HUD counter and persists inventory/lifetime immediately.
- Unlock thresholds stay on the existing `progression.ts` contract: 3 / 6 / 10 **lifetime berries picked** (the pre-existing tested `unlocksFor(lifetimeBerries)` and `migrateSave` repair path). Feeding decrements `inventory` and increments `fedCount`, so both counters persist and show in the wardrobe. Threshold crossing returns newly unlocked IDs from `collectBerry`, emits unlock sparkles, shows an in-world toast and opens the wardrobe on request.
- Store actions in `src/store.ts` (`collectBerry`, `feedBerry`, `toggleEquipped`) write through the existing zustand persist `mochi-save` v1 schema with safe storage; `migrateSave` drops invalid/locked equipped items and fills in outfits earned by lifetime berries. `window.__game` stays dev-only; `__mochi` and `__berries` dev hooks were added under `import.meta.env.DEV` for e2e/verification.
- Feeding is an in-world scene on the controlled Mochi: pressing E while walking with berries in the bag (or the coral Feed Mochi context button) spends one berry, shows a held strawberry that moves to the mouth while Mochi does a little trot-in-place, plays munch-squash pulses, crumb bursts, then a heart burst and `Happy` → `Excited` reaction via the existing expression store. No M4 state-machine dependency.
- Wardrobe UI lives in the island HUD as a cream-card / cocoa-text / coral-button dialog (`IslandUI.tsx`): three outfit cards with SVG icons, lock progress (`n / threshold picked to unlock`), wear/take-off (multiple outfits can be worn), and pick/fed/bag stats. `HamsterModel` now accepts an optional `worn` prop list so the island drives fitted `FlowerCrown`/`Glasses`/`WizardHat` nodes from saved `useGameStore.equipped` while the character sheet keeps its demo-store single accessory; the pop-in animation is shared.
- Outfits are toys: `Outfits.tsx` has two butterflies orbiting and periodically landing on Mochi's crown when `flower_crown` is worn, additive sparkle points at secret spots around the island when `glasses` are worn, and `wizard_hat` emits sparkles around Mochi's head and the hamster ball. All are gated by equipped state and hidden with `visible=false` when off (cheap on phones).
- `Effects.tsx` uses two instanced pools (144 clay bits + 24 extruded hearts) shared by berry pops, crumbs, hearts, sparkles and unlock bursts; the pool keeps draw calls flat and skips its per-frame matrix updates while both pools are empty (phone-friendly). Tests: 52 unit tests across progression, berries, store persistence round trip and reachable spots; `pnpm build` passes. Mobile HUD preview: `art/previews/m5-hud.png`; wardrobe/equip screenshots remain pending.

## M6: secrets, keepsake stars and Star Book
- Star logic is pure TS in `src/game/stars.ts`: six keepsake moments (`garden`, `meadow`, `grove`, `pond`, `beach`, `stars`) with neutral titles, places, captions, hints and sign hints. Deeds are place-specific: water the garden flowers (1 action), stand still in the meadow (2.6 s, resets on leaving), bounce three times in the grove, skip three stones from the pond bridge, pat the beach sand three times, light three lanterns on Starry Island. `sanitizeStars`, `starCount`, `createStarRun`, `performStarAction`, `advanceStarStand`, `resetStarDeed`, `warmthFor`, `nextStarDef` and `idleHintDue` (`HINT_IDLE_SECONDS = 90`) are unit-tested.
- Spots, skip targets, sandcastle, puddles and hint signposts live in `src/world/starSpots.ts`. `STAR_SIGNS` are injected into the world's signposts and scatter solids; `tests/world/starSpots.test.ts` checks every spot and sign is on walkable ground against the real scatter/fence collisions, skip targets land on open pond water, and the sandcastle sits on the beach.
- Live state is split into `src/world/starLive.ts` (deed run, 0.9 s pickup flight, prop pulses, skipped-stone animations) and `src/world/tactileLive.ts` (ripples, footprints, puddle cooldowns, petal cadence). `Explorer.tsx` detects deeds while walking, maps E / the touch "Do it" button to `input.act`, and emits petal/splash/sparkle bursts through the existing `Effects` pools. Earning a star plays the existing `star` chime, emits an unlock burst, flies the star to Mochi, then opens the star card.
- UI in `IslandUI.tsx`: HUD stars chip (`n/6`, opens Star Book), Star Book dialog (unlocked illustrations + neutral captions, locked silhouettes, door-open note), star card modal (`role="dialog"`, Enter/Escape/Space dismissal, Open Star Book), a 90 s idle hint that points at the next uncollected star, a "Cottage door open" chip at 6/6, and a context action panel near each deed spot (Do it / Hop / stand note). Escape priority is star card → Star Book → wardrobe → leave walk.
- World warming: `src/world/lighting.ts` defines 0/3/6-star atmosphere keyframes (sky, sea, pond, clouds, fog, glow, lamps, sun, hemisphere) and `atmosphereFor` blends them. `Climate` in `IslandScene.tsx` damps the current star count and updates the shared materials/lights/fog without touching fog near/far or the cached sun shadow map. `Life.Lights` warms lamp sprites and point lights; `StarWorld.tsx` adds bonus blooms, deed lanterns, fireflies at 6/6, a door glow and a guide butterfly that drifts toward the nearest uncollected spot; star markers carry distant halo sparkles. Phone tier still has no bloom/EffectComposer and no new point lights.
- Tactile path life: puddles splash with ripples under Mochi, running through flowers emits petals, sand leaves fading footprints, and the existing `uMochi` grass shader keeps grass swaying near Mochi.
- Save schema is v3 (`SAVE_VERSION = 3`): `stars` is sanitized on load; `store.collectStar(id)` is idempotent and validates ids. Stars persist through reload and restore the warmth, door state and Star Book.
- Verification: `pnpm build` passes; `pnpm test` passes 90 tests across 15 files (including all six stars obtainable from a fresh save, save round trip, warmth thresholds, 90 s hint, `collectStar` idempotence and spot reachability). Browser run on the isolated tbp daemon (phone tier 500×760) collected all six stars, dismissed cards by keyboard, opened the full Star Book, confirmed the 6/6 door chip and reload persistence, and showed the idle hint after 90 s. Whole-island phone view is now 171 draw calls / 783k triangles (was 148 / 748k before M6); the ~23 extra calls are tracked with the existing budget overage for M9. Previews: `art/previews/m6-card-*.png`, `m6-star-book.png`, `m6-warm-6.png`, `m6-hint.png`.

## Onboarding: instant-play default (Dec 2026)
Owner goal: make it easy to start and play. Chosen approach (option 1) plus the wake-up cold open queued for M8.
- `/` opens directly in walk mode at the Welcome Garden spawn; look mode is kept only as the secondary "See the whole island" / postcard view. Mochi wakes on the first walking frame and the camera settles behind him from the aerial view.
- The full keyboard legend is replaced by single staged first-run tips in `IslandUI.tsx`: move (`WASD` / drag the stick) until Mochi has walked, hop (`Space` / tap Hop) until he hops or 7 s pass, then a berries nudge ("try the Strawberry Garden") until a berry is picked, the Strawberry Garden is reached, or 30 s pass. The Feed button keeps its keycap (`E`) and still only appears once a berry is in the bag.
- Save v3 adds `started: boolean` (`src/game/save.ts`). `setMoved()` persists it via `useGameStore.markStarted()`, and `useIslandStore` seeds `moved`/`hopped` from it so return visits land in walk mode with no tips. Old saves with pets or lifetime berries are inferred as started.
- Wake-up cold open (Mochi asleep + one "Wake Mochi" button that unlocks audio, yawns and settles the camera behind into walk mode) is recorded in M8 and layers on top of this default.
