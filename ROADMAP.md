# Mochi's Little World — Implementation Roadmap

Source of truth: build specification v2 (the project brief). This roadmap turns it into ordered, verifiable work. Milestones are sequential; a milestone is done only when its checks pass.

## Status

| # | Milestone | Status |
|---|-----------|--------|
| 0 | Scaffold, asset script, low-poly character and asset pipeline | Done |
| 1 | Main island, sky, lighting and Mochi on screen | Done |
| 2 | Character movement and camera | In progress (owner prototype ported) |
| 3 | Full island and landmarks | In progress (owner world ported) |
| 4 | Mochi's personality and animations | Planned |
| 5 | Strawberries, feeding and wardrobe | Planned |
| 6 | Secrets, stars and memory book | Planned |
| 7 | Beach hamster-ball course | Planned |
| 8 | Menus, tutorial, personalized ending, audio | Planned |
| 9 | Mobile optimization, accessibility, e2e, deploy | Planned |

## Operating rules (from spec section 0)

- Build in milestone order; commit after each.
- Keep `pnpm dev` working at the end of every session.
- v1 scope only; section 15 is backlog.
- All 3D models come from `art/*.sculta` via `pnpm assets`. Never hand-edit `.glb`. (Exception: Mochi and the fitted wardrobe accessories come from the owner-supplied `art/owner/mochi-showcase/` workspace, copied by `pnpm assets`, see `DECISIONS.md`.)
- Look at what you make: take a screenshot after every visual change.
- Verify library APIs against installed types/docs, not memory.
- If something fails twice, simplify and record it in `DECISIONS.md`.
- Never invent personal text; `src/content/gift.ts` holds all of it.
- Release build must fail while any `TODO_` placeholder remains.

## Milestone 0 — Scaffold and asset pipeline (done)

Delivered:
- Vite 8 + React 19 + TypeScript (strict) with pnpm lockfile.
- three 0.188, @react-three/fiber 9.8, @react-three/drei 10.7, @react-three/rapier 2.2, zustand 5.1.
- `sculta-3d@0.4.7` pinned exact, `pnpm assets` builds every GLB + preview.
- Starter scripts in `art/`: strawberry, mushroom, tree, flower, house, props, hat_wizard, flower_crown, glasses. Mochi comes from the owner-supplied `art/owner/mochi-showcase/` Blender workspace.
- Skeleton modules: `src/content/gift.ts`, `src/game/{rng,progression,save,mochiMachine}.ts`, `src/input/types.ts`, `src/audio/synth.ts`, `src/world/{palette,layout}.ts`, `src/store.ts`, `src/scene/{GameCanvas,Mochi}.tsx`.
- Vitest unit tests for rng, progression, save migration, layout bounds, gift shape.
- Playwright config (desktop + Pixel 7 projects) ready for M9.
- Lighting rig from spec 4.3 renders Mochi on a grass disc at `/`.

Checks passed: `pnpm assets`, `pnpm build` (strict tsc), `pnpm test` (17 tests), screenshot of `/` shows Mochi facing camera with glints and shadow.

## Milestone 1 — Main island, sky, lighting, Mochi on screen

Goal: the opening screenshot already feels like the concept art's storybook island.

Tasks:
- [x] Put the supplied concept art at `art/reference/concept.png`; compare each screenshot against it.
- [x] Build terrain mesh code in `src/world/Terrain.tsx`: central hill, gentle slopes, beach rim, flat pads for cottage/pond/farm. Use palette colors, no textures. Height field in `src/world/terrain.ts` (shared with M2) + clay-shaded, vertex-colored polar mesh + merged winding path ribbons.
- [x] Surrounding water disc (flat animated later) in `src/scene/Water.tsx` (one plane at y=-0.18 also fills the pond basin).
- [x] Place cottage at `(0, -7)` on the hill from `art/house.sculta`; verify visible from spawn (scaled 1.15, faces spawn).
- [x] Scatter instanced trees (`art/tree.sculta`) as a boundary ring, flowers as a small test patch, mushroom, strawberry, props (all clay-shaded, deterministic placements in `src/scene/Island.tsx`).
- [x] Add simple sky dome/background + drifting cloud puffs (gradient dome + one instanced cloud-puff batch in `src/scene/Sky.tsx`).
- [x] Mochi model finalised from the owner-supplied `art/owner/mochi-showcase/` Blender workspace (Cozy Storybook Diorama look: soft sculpted clay body, oversized cream cheeks + blush, glossy dark eyes with upper-right glint, pink ears/nose/paws/feet, cream tail; exact palette; 17 named meshes, 42,592 tris, 7 morph targets, 6 clips, Draco 3.9 MB; fitted FlowerCrown/Glasses/WizardHat in `mochi_accessories.glb`). Soft-clay material in `src/scene/clay.ts`; idle blink/breath/ear-twitch and expression reactions in `src/scene/Mochi.tsx`; dev-only preview bar in `src/ui/MochiPreview.tsx`.
- [x] Screenshot spawn view, compare silhouette/proportion/color to concept art.

Checks passed: `pnpm build`, `pnpm test` (24 tests), spawn screenshot (`art/previews/island.png`) compared against `art/reference/concept.png` (pastel clay storybook island, cottage on hill, Mochi facing camera with visible glints and soft shadow, horizon clouds); rendered frame ~84 draw calls / ~193k triangles including shadow pass.

Done when: screenshot reads pastel and storybook; eyes and glints visible; Mochi faces camera; draw calls and triangles within M1 budget; `pnpm build` and `pnpm test` pass.

## Milestone 2 — Character movement and camera

Owner workspace port landed the prototype's world/movement wholesale (see `DECISIONS.md`): `src/world/Explorer.tsx` handles keyboard/touch input, walk/run/hop, procedural waddle/squash-stretch, capsule slide collisions (`scatter.ts` `pushOut`), `footing()` terrain following, orbit/follow/postcard/whole-island cameras, zone arrival and hamster ball; `src/world/IslandUI.tsx` renders hints, map and touch controls. Remaining to match spec v2:
- [x] Keyboard + touch input into one movement state.
- [x] Third-person follow camera with orbit/zoom, auto-recenter, zone postcards, whole-island view.
- [x] Procedural idle/walk/jump/land poses using Mochi root and morph targets.
- [ ] Reconcile tuning with spec: walk 3 / run 5.5, jump apex 1.1 m, gravity 18, coyote 120 ms, jump buffer 120 ms, camera distance 6 / pitch ~25°.
- [ ] Decide Rapier vs prototype capsule collisions for the character controller; keep nothing falling through terrain.
- [ ] Gate dev camera helper (`__cam`) behind a dev flag; re-measure frame budget on device (bloom, VSM, density).
- [ ] Extract input into `src/input/{keyboard,touch}.ts` feeding `InputState` if needed by M4/M7.

Done when: keyboard/touch walk/run/jump feel good and match spec tuning; nothing falls through terrain; M2 screenshot shows the island from behind Mochi; budgets measured.

## Milestone 3 — Full island and landmarks

Port delivered all eight zones procedurally (`src/world/{layout,scatter,builds,flora,kit,ground,paint,world}.ts`): Welcome Garden, Flower Meadow, Mushroom Grove, Strawberry Garden, Cottage Hill, Pond & Bridge with stream/waterfall, Beach & Lighthouse with dock/boat/palms, and the floating Starry Island reached by cloud stairs. Deterministic seed, instancing and compass chunking are in `scatter.ts`/`world.ts`.
Remaining:
- [ ] Verify every zone reachable and visually distinct; screenshot each zone and the floating island.
- [ ] Check budget/frame time (draw calls <100, visible tris <200k, 30+ FPS mid-range); thin density or add quality presets if over.
- [ ] Decide whether any spec 3.7 Sculta props stay or the procedural world is the permanent override (record in `DECISIONS.md`).
- [ ] Confirm invisible boundary / no way off the island except cloud stairs and ball course.

## Milestone 4 — Mochi's personality and animations

Tasks:
- [ ] Implement pure-TS `mochiMachine.ts` covering every row of spec 5.2 (idle, walk/run, jump/fall/land, eat, busy_eating, excited, distracted, look_camera, sleep, tumble).
- [ ] Unit tests for transitions, timers, cancellation rules (jump cancels distracted/sleep/busy_eating), 15% busy_eating once per minute.
- [x] Blink every 2–5 s, breathing ±2%, ear twitch, squash/stretch (ported from the showcase workspace into `Mochi.tsx`; morph targets + `Idle` clip available).
- [ ] New-visit spawn: asleep in one of 3 random spots/poses.
- [ ] Hook state machine to Mochi's named parts (`Mochi`, `Ear_L/R`, `Ears_Inner_L/R`, `Eyes`, `Eyes_Highlight`, `Mouth*`, `Nose`, `Paws_Feet`, `Tail`, `Teeth`, `Tongue`, `Belly_LightFur`, `Body_MainFur`, `Cheek_Blush`, `Muzzle_LightFur`).
- [ ] Screenshot/record representative states.

Done when: every state triggerable; unit tests pass; animations look charming in browser.

## Milestone 5 — Strawberries, feeding and wardrobe

Tasks:
- [ ] Implement collectible spawn logic (10 spots, 3 regrow every 60 s), pickup pop particles (8–12), counter HUD.
- [ ] Persist `inventory`, `lifetimeBerries`, `fedCount`, `unlocked` via `src/store.ts`.
- [ ] Feeding interaction (E/context button), eat animation, unlock thresholds 3/6/10.
- [ ] Wardrobe UI (cream cards, cocoa text, coral buttons) + accessories mounted as Mochi children (`Mochi` already accepts `accessory`; fitted `FlowerCrown`/`Glasses`/`WizardHat` live in `mochi_accessories.glb`).
- [ ] Unit tests for progression + persistence round trip.
- [ ] Screenshot wardrobe and equip states; verify survive reload.

Done when: unlocks work and survive reload; wardrobe looks on-brand; berry regrow works.

## Milestone 6 — Secrets, stars and memory book

Tasks:
- [ ] Six memory stars with their obtainable conditions and visual rewards (spec 7).
- [ ] Pickup animation + sound stub + particle burst + memory card UI (keyboard dismissable).
- [ ] Memory Book screen: unlocked illustrations/text, locked silhouettes.
- [ ] HUD: stars 0/6, berries, gentle hint after 90 s without progress.
- [ ] Door unlocked when 6/6 stars.
- [ ] Tests: all 6 obtainable from fresh save; save round trip.

Done when: fresh save can collect all 6; memory book matches gift.ts; screenshots of each card.

## Milestone 7 — Beach hamster-ball course

Tasks:
- [ ] Course geometry (~40 m downhill wooden track, rails, 3 puddles, 2 bumps, checkpoints, launch ramp, finish arch) with simple colliders.
- [ ] Entry via arch (E/interact), fade transition, glass sphere + three rings, Mochi visible inside.
- [ ] Dynamic Rapier ball controller: camera-relative torque, capped angular speed, jump impulse, simplified mobile physics.
- [ ] Butterfly racer on a spline; finish grants star 5 either way; falling restarts at checkpoint with "boing".
- [ ] Replay/exit; no fail screen.
- [ ] Test with keyboard and touch; screenshot course.

Done when: finishable with keyboard and touch; Mochi visible inside ball; no stuck states.

## Milestone 8 — Menus, tutorial, personalized ending, audio

Tasks:
- [ ] Loading screen (sleeping hamster + progress) → title "Wake up Mochi" (unlocks audio) → yawn/look → 3-step tutorial (move, jump, interact) → island.
- [ ] Main menu (Continue, Wardrobe, Memory Book, Settings), Settings (sound, music, quality, reset confirm).
- [ ] Bundle Fredoka or Nunito locally (OFL); Arabic font + RTL if `language === "ar"`.
- [ ] Synthesized Web Audio: footsteps, boing, munch, pickup chime, splash, pentatonic music-box loop; separate volumes.
- [ ] Ending sequence: door glow → Mochi with flower → sit → camera ease-in → typed letter card (skippable) → hearts/petals → "Keep exploring".
- [ ] Replace TODO_ in `src/content/gift.ts` with approved text; release build asserts no placeholders.
- [ ] Full fresh-save run to letter.

Done when: complete flow works; audio and UI match spec 9; screenshots of title, tutorial, ending.

## Milestone 9 — Mobile optimization, accessibility, e2e, deploy

Tasks:
- [ ] Quality presets (Low/Medium/High) per spec 10.1; auto-drop shadows/particles below 30 fps.
- [ ] Pause animations when tab hidden; DPR caps; view distance presets.
- [ ] Accessibility: prefers-reduced-motion, keyboard-dismissable cards, 48 px touch targets, safe-area insets.
- [ ] Playwright e2e (desktop 1280×720 + emulated phone): load without console errors, title starts game, `window.__game` dev hook teleports Mochi/grants stars, ending opens with 6 stars, progress survives reload; hook stripped from production.
- [ ] Visual screenshot pass on every zone, wardrobe, ball run, ending.
- [ ] README finalized; deploy to Vercel or Cloudflare Pages after owner approves personal text.
- [ ] Owner tests on real Android/iOS; record tested browsers.

Done when: section 14 definition of done passes; owner has URL.

## Asset backlog (spec 3.7)

| File | Contents | Planned milestone |
|------|----------|-------------------|
| butterfly.sculta | body, hinged wing_l/wing_r | 3 |
| fence.sculta | rounded posts and rails | 3 |
| bridge.sculta | arched planks | 3 |
| pond_deco.sculta | lily pads, reeds | 3 |
| signpost.sculta / wooden_sign.sculta | wooden signs | 3 |
| cloud.sculta | overlapping cream spheres | 1 |
| lighthouse.sculta | coral/cream tower, glowing lamp | 3 |
| palm_tree.sculta | trunk + flat fronds | 3 |
| strawberry_plant.sculta | leaves + berries | 3 |
| cottage_details.sculta | windows, chimney, trim | 3 |
| island_rock.sculta | underside rock + grassy rim | 3 |
| ball_rings.sculta / hamster_ball_details.sculta | three tori + connector details | 7 |
| bouquet_flower.sculta | flower Mochi holds in ending | 8 |

## Open items for the owner

- [x] Provide the concept art image at `art/reference/concept.png` (supplied).
- [ ] Fill `src/content/gift.ts` values (herName, fromName, language, 6 memories). Placeholders are in place.
- [ ] Approve personal text before deploy.
- [ ] Test on real phones at milestones 7 and 9.
