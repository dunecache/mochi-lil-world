# Mochi's Little World — Implementation Roadmap

Source of truth: build specification v2 (the project brief). This roadmap turns it into ordered, verifiable work. Milestones are sequential; a milestone is done only when its checks pass.

## Status

| # | Milestone | Status |
|---|-----------|--------|
| 0 | Scaffold, asset script, low-poly character and asset pipeline | Done |
| 1 | Main island, sky, lighting and Mochi on screen | Done |
| 2 | Character movement and camera | Done |
| 3 | Full island and landmarks | Done |
| 4 | Mochi's personality and animations | In progress |
| 5 | Strawberries, feeding and wardrobe | Review |
| 6 | Secrets, stars and star book | Review |
| 7 | Beach hamster-ball course | Planned |
| 8 | Menus, tutorial, ending, audio | Planned |
| 9 | Mobile optimization, accessibility, e2e, deploy | Planned |
| 10 | Adventure campaign, missions and save/resume | Backlog |
| 11 | Two Mochis — real-time co-op (post-v1) | Backlog |

## Fun direction (added Dec 2026)

Make the island playful, not just pretty: Mochi acts like a living pet, each zone has one tactile toy, outfits behave like toys, the hamster ball is a toy everywhere before it becomes the beach coaster, the world visibly warms with each star, and a second act (dusk free play + photo mode) follows the ending. After v1, the single-player game becomes a proper cozy adventure campaign with missions and save/resume for both progress and Mochi's position (M10), and a friend can join the same island in real time as a second, pink Mochi alongside the brown one (M11). All game copy is neutral and in-world: no gift personalization, names, memories or letter are authored anywhere. Tasks are folded into M4–M11 below.

## Operating rules (from spec section 0)

- Build in milestone order; commit after each.
- Keep `pnpm dev` working at the end of every session.
- v1 scope only; section 15 is backlog.
- All 3D models come from `art/*.sculta` via `pnpm assets`. Never hand-edit `.glb`. (Exception: Mochi and the fitted wardrobe accessories come from the owner-supplied `art/owner/mochi-showcase/` workspace, copied by `pnpm assets`, see `DECISIONS.md`.)
- Look at what you make: take a screenshot after every visual change.
- Verify library APIs against installed types/docs, not memory.
- If something fails twice, simplify and record it in `DECISIONS.md`.
- All copy is neutral and in-world. No gift personalization: no names, personal memories or letter are written by anyone, and no `TODO_` placeholder requirement applies.

## Milestone 0 — Scaffold and asset pipeline (done)

Delivered:
- Vite 8 + React 19 + TypeScript (strict) with pnpm lockfile.
- three 0.188, @react-three/fiber 9.8, @react-three/drei 10.7, @react-three/rapier 2.2, zustand 5.1.
- `sculta-3d@0.4.7` pinned exact, `pnpm assets` builds every GLB + preview.
- Starter scripts in `art/`: strawberry, mushroom, tree, flower, house, props, hat_wizard, flower_crown, glasses. Mochi comes from the owner-supplied `art/owner/mochi-showcase/` Blender workspace.
- Skeleton modules: `src/game/{rng,progression,save,mochiMachine}.ts`, `src/input/types.ts`, `src/audio/synth.ts`, `src/world/{palette,layout}.ts`, `src/store.ts`, `src/scene/{GameCanvas,Mochi}.tsx`.
- Vitest unit tests for rng, progression, save migration, layout bounds.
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
- [x] Reconcile tuning with spec: walk 3 / run 5.5, jump apex 1.1 m, gravity 18, coyote 120 ms, jump buffer 120 ms, camera distance 6 / pitch ~25°. Shared in `src/game/movement.ts` with tests (`tests/game/movement.test.ts`); touch screens keep a gentler `TOUCH_PACE` (0.744, raised x1.2 from 0.62 at owner request) so mobile movement is 1.2× faster.
- [x] Decide Rapier vs prototype capsule collisions for the character controller: kept the prototype capsule push-out + height-field footing (same implementation, deterministic, cheapest on phones); Rapier stays optional for the M7 ball. Nothing falls through terrain: steps reject missing footing or drops > 0.75 m.
- [x] Gate dev camera helper (`__cam`) and `window.__three` behind `import.meta.env.DEV`; frame budget re-measured (desktop whole island 146 calls / 1.02M tris; phone tier 148 calls / 748k tris at 500×759). Owner approved exceeding the older triangle budget; phone tier cuts density to 0.42, DPR 0.75–1.15, PCF 1024 shadows, no MSAA/bloom. Draw-call reduction and presets stay in M9.
- [x] Input extraction not needed yet: keyboard/touch state is already one central `input` object plus store actions; revisit only if M4/M7 need it.
- [x] Screenshot from behind Mochi on the island at `art/previews/m2-walk.png`.

Done when: keyboard/touch walk/run/jump feel good and match spec tuning; nothing falls through terrain; M2 screenshot shows the island from behind Mochi; budgets measured.

## Milestone 3 — Full island and landmarks

Port delivered all eight zones procedurally (`src/world/{layout,scatter,builds,flora,kit,ground,paint,world}.ts`): Welcome Garden, Flower Meadow, Mushroom Grove, Strawberry Garden, Cottage Hill, Pond & Bridge with stream/waterfall, Beach & Lighthouse with dock/boat/palms, and the floating Starry Island reached by cloud stairs. Deterministic seed, instancing and compass chunking are in `scatter.ts`/`world.ts`.
Remaining:
- [x] Verify every zone reachable and visually distinct; postcard screenshots of all eight at `art/previews/zones/{garden,cottage,meadow,strawberry,grove,pond,beach,stars}.png` plus overview at `art/previews/island.png`.
- [x] Check budget/frame time (draw calls <100, visible tris <200k, 30+ FPS mid-range); thin density or add quality presets if over. Measured over the old caps (numbers in `DECISIONS.md`); phone tier thinned and owner approved the triangle overage; draw calls/presets tracked for M9.
- [x] Decide whether spec 3.7 Sculta props stay or the procedural world is the permanent override: procedural world is the permanent owner-approved override (`DECISIONS.md`).
- [x] Confirm boundary / no way off the island except cloud stairs, bridge and dock: `footing()` now refuses the cliff edge even on the beach shelf; tests sweep the coast ring, all paths, dock and cloud stairs (`tests/game/layout.test.ts`). Walking steps validate footing and reject bad ground.
- [x] `pnpm test` 37 tests pass, `pnpm build` passes, `pnpm dev` serves the island.

## Milestone 4 — Mochi's personality and animations

Tasks:
- [ ] Implement pure-TS `mochiMachine.ts` covering every row of spec 5.2 (idle, walk/run, jump/fall/land, eat, busy_eating, excited, distracted, look_camera, sleep, tumble).
- [ ] Unit tests for transitions, timers, cancellation rules (jump cancels distracted/sleep/busy_eating), 15% busy_eating once per minute.
- [x] Blink every 2–5 s, breathing ±2%, ear twitch, squash/stretch (ported from the showcase workspace into `Mochi.tsx`; morph targets + `Idle` clip available).
- [ ] New-visit spawn: asleep in one of 3 random spots/poses.
- [ ] Hook state machine to Mochi's named parts (`Mochi`, `Ear_L/R`, `Ears_Inner_L/R`, `Eyes`, `Eyes_Highlight`, `Mouth*`, `Nose`, `Paws_Feet`, `Tail`, `Teeth`, `Tongue`, `Belly_LightFur`, `Body_MainFur`, `Cheek_Blush`, `Muzzle_LightFur`).
- [ ] Reactive character acting (fun pass): head/eyes/ears track the camera when idle, startle when approached fast, sniff flowers, sit on benches/dock, follow butterflies; gaze and ear flicks drift toward the nearest undiscovered wonder as diegetic wayfinding.
- [ ] Petting and picking up: tap/click Mochi gives blush, `Happy` morph, heart burst and chirp; hold to pick up. Track affection/pets in the save so Mochi follows, greets on return and brings small trinkets as it grows.
- [ ] Early audio stubs for character feedback: footsteps, chirp, boing, land thump (expanded in M8).
- [ ] Screenshot/record representative states.

Done when: every state triggerable; unit tests pass; animations look charming in browser.

## Milestone 5 — Strawberries, feeding and wardrobe

Delivered:
- `src/game/berries.ts`: pure serialisable patch with ten spots, ripe/pick rules and a 60 s clock that regrows up to three oldest picks each tick. Ten spots sit on the strawberry beds in `src/world/berries.ts` and are unit-tested as reachable from walkable ground.
- `src/store.ts`: `collectBerry`, `feedBerry`, `toggleEquipped` backed by the persisted v1 save (`inventory`, `lifetimeBerries`, `fedCount`, `unlocked`, `equipped`); `migrateSave` repairs earned outfits. `src/game/progression.ts` thresholds 3 / 6 / 10 apply to lifetime berries picked.
- World: `Berries.tsx` renders the ten pickable berries (one instanced mesh), `Effects.tsx` pools clay bits and heart sprites for pickups, crumbs, unlock sparkles and magic, `Explorer.tsx` picks on proximity and runs the feeding scene (held berry, little trot, munch-squash, crumbs, `Happy` then `Excited`), and `Outfits.tsx` adds crown butterflies, glasses-only secret sparkles and wizard twinkles on Mochi and the ball.
- UI: `IslandUI.tsx` adds a berry counter, an in-world unlock toast, a Feed Mochi context button plus E key, and the cream/cocoa/coral wardrobe dialog with locked progress, wear/take-off and reload persistence. Mobile HUD preview: `art/previews/m5-hud.png`.

Tasks:
- [x] Implement collectible spawn logic (10 spots, 3 regrow every 60 s), pickup pop particles (8–12), counter HUD.
- [x] Persist `inventory`, `lifetimeBerries`, `fedCount`, `unlocked` via `src/store.ts`.
- [x] Feeding interaction (E/context button), eat animation, unlock thresholds 3/6/10.
- [x] Wardrobe UI (cream cards, cocoa text, coral buttons) + accessories mounted as Mochi children (`Mochi` already accepts `accessory`; fitted `FlowerCrown`/`Glasses`/`WizardHat` live in `mochi_accessories.glb`).
- [x] Feeding as a scene: hold a berry, Mochi trots over, munch-squash with crumbs and a big `Happy`/`Excited` reaction.
- [x] Outfits behave like toys, not skins: flower crown makes butterflies land on Mochi, glasses reveal hidden sparkles/secrets, wizard hat adds a magic twinkle (and a small effect on the hamster ball).
- [x] Unit tests for progression + persistence round trip.
- [ ] Screenshot wardrobe and equip states; verify survive reload.

Reload persistence was checked in the browser (`inventory` and `lifetimeBerries` survive reload, 52 unit tests pass, build passes). The wardrobe/equip screenshots are still pending; the browser/dev-server instances were stopped after verifying the HUD.

Done when: unlocks work and survive reload; wardrobe looks on-brand; berry regrow works.

## Milestone 6 — Secrets, stars and star book

Tasks:
- [x] Six keepsake stars with their obtainable conditions and visual rewards (spec 7).
- [x] Pickup animation + sound stub + particle burst + star card UI (keyboard dismissable).
- [x] Star Book screen: unlocked illustrations with neutral in-world captions, locked silhouettes.
- [x] Rework the six stars into place-specific "keepsake moments" earned by a small deed, not just arrival: garden water flowers → bloom; meadow stand still → butterflies land; grove bounce on mushrooms; pond skip stones / bridge bounce; beach sandcastle or puddle; stars light lanterns / trace a constellation. Cards use neutral in-world captions only; no personal text.
- [x] World visibly warms with each star and persists in the save: lanterns light, more blooms appear, lighting drifts morning → golden hour → dusk, fireflies at 6/6.
- [x] Diegetic guidance: a guide butterfly drifts toward the nearest undiscovered wonder; a distant sparkle marks each star; signposts hint without a quest marker.
- [x] Small tactile path life: splashable puddles, petals bursting when running through flowers, footprints in sand, grass swaying near Mochi.
- [x] HUD: stars 0/6, berries, gentle hint after 90 s without progress.
- [x] Door unlocked when 6/6 stars.
- [x] Tests: all 6 obtainable from fresh save; save round trip.

Done when: fresh save can collect all 6; star book matches the in-game star list; screenshots of each card.

Verified in the browser (phone tier, 500×760): all six deeds earn their star and card, cards dismiss with Enter/Escape/Space, Star Book shows unlocked entries and locked silhouettes, 6/6 shows the door-open chip and survives reload, the 90 s idle hint appears, and the spot action button works on touch. Card screenshots: `art/previews/m6-card-{garden,meadow,grove,pond,beach,stars}.png`; extras: `m6-star-book.png`, `m6-warm-6.png`, `m6-hint.png`.

Mobile pass (Dec 2026): deed notes name only the place (no "Press E"); the spot button is labelled by action (Water / Skip / Pat / Light) with a larger touch target and an `E` badge only on desktop; the star card footer uses touch wording; a test guards deed notes against keyboard-only phrasing. `pnpm build` and `pnpm test` (92 tests / 15 files) pass.

## Milestone 7 — Beach hamster-ball course

Tasks:
- [ ] Course geometry (~40 m downhill wooden track, rails, 3 puddles, 2 bumps, checkpoints, launch ramp, finish arch) with simple colliders.
- [ ] Entry via arch (E/interact), fade transition, glass sphere + three rings, Mochi visible inside.
- [ ] Dynamic Rapier ball controller: camera-relative torque, capped angular speed, jump impulse, simplified mobile physics.
- [ ] Butterfly racer on a spline; finish grants star 5 either way; falling restarts at checkpoint with "boing".
- [ ] Replay/exit; no fail screen; keep a local best time for replay fun.
- [ ] Ball as an everywhere toy before/after the course: splash in pond and stream, boing off fences, a free roll-down-Cottage-Hill thrill, camera commits when pushed far.
- [ ] Test with keyboard and touch; screenshot course.

Done when: finishable with keyboard and touch; Mochi visible inside ball; no stuck states.

## Milestone 8 — Menus, tutorial, ending, audio

Tasks:
- [x] Instant-play default (landed early, Dec 2026): the island opens straight into walk mode in the Welcome Garden; staged single prompts replace the key legend (move → hop → berries, each only when relevant); the save's `started` flag (v3) makes return visits land in walk mode with no prompts.
- [ ] Loading screen (sleeping hamster + progress) → wake-up cold open: Mochi asleep in the Welcome Garden with one large "Wake Mochi" button — the click unlocks audio, plays a yawn/look, and settles the camera behind him into walk mode; "Skip" and returning saves go straight to the island (layers on the instant-play default and its prompts).
- [ ] Main menu (Continue, Wardrobe, Star Book, Settings), Settings (sound, music, quality, reset confirm).
- [ ] Bundle Fredoka or Nunito locally (OFL); Arabic font + RTL if `language === "ar"`.
- [ ] Synthesized Web Audio: footsteps, boing, munch, pickup chime, splash, pet chirp, lantern chime, pentatonic music-box loop; separate volumes.
- [ ] Ending sequence: door glow → Mochi with flower → sit → camera ease-in → keepsake card sequence (skippable, neutral in-world captions) → hearts/petals → "Keep exploring". Stage it at a lookout under the six stars: each star twinkles in turn as its beat plays, Mochi sits beside the viewer.
- [ ] Second act after the ending: dusk/firefly island state persists, all toys and outfits remain available, return-visit greeting, free play continues.
- [ ] Photo mode: hide UI, pose Mochi, pick expression/outfit, snapshot/share.
- [ ] Full fresh-save run to ending.

Done when: complete flow works; audio and UI match spec 9; screenshots of title, tutorial, ending.

## Milestone 9 — Mobile optimization, accessibility, e2e, deploy

Tasks:
- [ ] Quality presets (Low/Medium/High) per spec 10.1; auto-drop shadows/particles below 30 fps.
- [ ] Pause animations when tab hidden; DPR caps; view distance presets.
- [ ] Accessibility: prefers-reduced-motion, keyboard-dismissable cards, 48 px touch targets, safe-area insets.
- [ ] Playwright e2e (desktop 1280×720 + emulated phone): load without console errors, title starts game, `window.__game` dev hook teleports Mochi/grants stars, ending opens with 6 stars, progress survives reload; hook stripped from production.
- [ ] Visual screenshot pass on every zone, every zone toy, wardrobe effects, ball run, ending, dusk state and photo mode.
- [ ] Verify the fun pass on device: touch pace still fun across the island, toys don't hurt frame budget, reduced motion covers petting/hearts/photo poses.
- [ ] README finalized; deploy to Vercel or Cloudflare Pages.
- [ ] Owner tests on real Android/iOS; record tested browsers.

Done when: section 14 definition of done passes; owner has URL.

## Milestone 10 — Adventure campaign, missions and save/resume

Goal: turn the sandbox into an actually playable cozy story. A neutral, non-personal adventure built from the existing island and M4–M8 systems: the island's six keepsake lanterns have gone dark, Mochi wakes in the Welcome Garden, and each zone holds one small deed to relight a lantern and earn a star. Roughly 10–15 minutes, no fail states, no personal text; the campaign is the main single-player path and reuses the M6 keepsake moments and M8 ending.

Story arc (mission table; names/objectives are neutral and localization-ready, stored in a new `src/content/story.ts`; `gift.ts` is retired from runtime):

| # | Zone | Mission | Objective | Reward |
|---|------|---------|-----------|--------|
| 0 | Welcome Garden | Wake Up | Tutorial: move, hop, interact; wake Mochi and light the garden lantern | Walking + objective HUD |
| 1 | Welcome Garden | First Bloom | Water 3 flowers until they bloom | Star 1, flowers stay bloomed |
| 2 | Cottage Hill | The Sleepy Cottage | Knock on the cottage and light the porch lantern | Guide butterfly + journal hint |
| 3 | Flower Meadow | Butterfly Choir | Stand still in the flower ring until butterflies land | Star 2 |
| 4 | Strawberry Garden | Breakfast Picnic | Pick 3 strawberries and feed Mochi on the picnic blanket | Flower crown + wardrobe |
| 5 | Mushroom Grove | Bounce Trail | Bounce on 3 mushrooms in a row | Star 3 |
| 6 | Pond & Bridge | Stone Skipping | Skip 3 stones across the pond and bounce the bridge | Star 4 |
| 7 | Beach & Lighthouse | Lighthouse Light | Climb the lighthouse and light the beacon; beach ball course becomes an optional side mission | Star 5, ball course replayable |
| 8 | Starry Island | Six Stars | Climb the cloud stairs and trace the six-star constellation | Star 6, sky reaches dusk |
| 9 | Cottage Hill | The Warm Window | Return to the glowing cottage door | Ending sequence → post-ending free play |

Tasks:
- [ ] Pure-TS mission engine `src/game/adventure.ts`: serializable mission/step state, prerequisites, objective counters, event triggers (zone enter, interact, water, berry pick, feed, bounce, stone skip, course finish, star pickup), rewards; no React/Three imports; soft-lock guards so no step can become impossible.
- [ ] World event wiring: existing/future toys emit typed events (`water`, `feed`, `bounce`, `skip`, `lantern`, `star`, `end`) that the engine consumes; mission props show a contextual interact prompt (E / touch button) when relevant.
- [ ] Objective UI: small neutral HUD line (`First Bloom 2/3`), star 0/6, gentle hint/pulse on the next objective after inactivity, mission complete card with stamp/chime, skippable; no quest markers — guide butterfly + Mochi gaze + signposts do the pointing.
- [ ] Persistence in `src/store.ts` (version bump + migration from v1): save mission id + step counters + completed missions + lit lanterns + stars + inventory/lifetimeBerries/fedCount/unlocked/equipped + settings + endingSeen, plus Mochi position `{ x, z, heading }` and last safe footing/zone. Validate on save and load; corrupt or out-of-bounds position falls back to the nearest zone spawn; never save mid-air, in water, mid-cutscene or mid-ball-run (save the course entrance/checkpoint instead).
- [ ] Autosave policy: on every mission step, pickup, star, lantern, feed, zone arrival and exit; throttled position save (~every 2 s when moved > 0.5 units) plus `pagehide`/`visibilitychange`; restore directly into the world at the saved position on reload with camera settling behind Mochi.
- [ ] Title/menu integration: "Continue" resumes saved mission + position; "New Game" resets campaign with confirm; Reset Progress in settings; post-ending free play persists with all toys/outfits and the dusk state.
- [ ] Single-player first: M10 is the single-player campaign and can ship before M11; M11 co-op reuses the same mission engine with room-owned shared mission state and guest-temporary progress.
- [ ] Tests: unit tests for every mission transition and for all 10 missions completable from fresh save; resume mid-step/mid-mission; corrupt/old save migration; out-of-bounds position fallback; save reload round trip; Playwright fresh save → mission 0–1 → reload → same mission/step/position restored.
- [ ] No personalization: all story/objective copy neutral and in-world, no names/memories/letter; screenshots of HUD, mission card, lantern/star states and ending.

Done when: a fresh player can go from wake-up to ending without getting stuck, reloading tab/phone resumes exactly where they were (mission, counters, lit lanterns, position), solo save works offline, every mission has a test, and no personal text is required.

## Milestone 11 — Two Mochis, real-time co-op (post-v1)


Goal: two people share one island in real time — the brown Mochi and a pink Mochi — with the solo game unchanged, no accounts and no personal text.

Tasks:
- [ ] Choose and record the real-time stack (e.g. PartyKit/Cloudflare Durable Objects or Colyseus) in `DECISIONS.md`; deploy the room service beside the static site; keep local dev working offline/solo.
- [ ] Pink Mochi variant: same rig, morphs, animations and accessories with a pink clay palette (fur/cream/ears/ears-inner/nose/paws/blush); swap palette per player instance, not a separate model. Host is brown, guest is pink (or pick in lobby), with a small color-blind-safe arrow/tag so players can tell who is who without relying on color alone.
- [ ] Room lifecycle: "Play together" on the title → create room → short code + invite link (and QR for phones) → two seats → ready; join by code/link; simple reconnect within a grace window; room closes cleanly when empty. No accounts, no search, no free-text chat; neutral labels and an emote wheel (wave, cheer, heart, spin).
- [ ] Network model: a small authoritative room state at a fixed tick (~10–20 Hz) for both Mochi transforms/heading/hop/pose/emotes and the hamster ball; clients send input/state, interpolate remote Mochi, extrapolate briefly and reconcile; ball authority follows last toucher. Cap corrections so nobody rubber-bands badly on phone data.
- [ ] Shared world rules: both players see the same stars, berries, toys, lanterns, door, mission state and dusk state. Collectibles resolve once in the room; host's solo save advances from the room, guest's solo save is untouched. Solo remains the default and never requires the room service.
- [ ] Co-op play: two Mochis can push the ball together, ride the beach course in the same run, cheer a shared star pickup, hug/high-five emote, and appear together in photo mode and the ending lookout; no gameplay is blocked if the other player drops (Mochi sits/waves and play continues solo).
- [ ] Cost and safety guardrails: 2 seats per room, short room codes, join rate limits, code expiry, no personal data stored, documented free-tier cost and bandwidth budget (target low tens of KB/s per player).
- [ ] Tests: pure room-state unit tests (join/leave/reconnect, single-collect, ball authority); Playwright with two browser contexts in one room seeing each other move, push the ball, collect a shared star and finish the course; simulated latency/loss; screenshots of brown + pink Mochi together on the beach, in the ball course, and in the post-ending photo.
- [ ] Mobile check: touch controls for both players, bandwidth/battery measurement, and a real two-phone test.

Done when: two devices join one room from a link/code and see each other move, hop, push the ball and share mission pickups within ~150 ms on LAN and playable on mobile data; drops degrade to solo without stuck states; solo build, tests and M9/M10 checks still pass; no personalization needed.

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
- [x] Personalization removed from scope: no `gift.ts` values, memories or letter are needed.
- [ ] Test on real phones at milestones 7, 9 and 10.
