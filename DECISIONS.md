# Decisions

## Package manager: pnpm
Owner requested pnpm. Lockfile is `pnpm-lock.yaml`; `packageManager` is pinned to `pnpm@12.16.1`. npm lockfile removed.

## No post-processing package
`@react-three/postprocessing` was removed: the spec forbids bloom/expensive post-processing, and its peer range conflicted with three 0.188. three stays at 0.188 as specified.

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
The island is a polar-grid mesh built in `src/world/Terrain.tsx` from a pure height field in `src/world/terrain.ts` (shared with the M2 controller and tests): central hill, cottage knoll (+1.12), flat pads for spawn/cottage/farm/meadow/grove, a sunken pond basin (floor -0.55) and an irregular coastline. A single island-wide water plane at y=-0.18 (`src/scene/Water.tsx`) fills both the surrounding sea and the pond; the beach pad on the east side is lifted back above water after the shoreline falloff so it stays dry. Terrain uses per-vertex pastel colors (grass mottling + sand rim) and the same soft-clay material as Mochi, with no textures. Winding path ribbons are generated from Catmull-Rom curves and merged into one mesh.

Sculta props (house, tree, flower, mushroom, strawberry, props/rock) are loaded once and their materials converted to the Mochi clay look (`src/scene/Sculta.tsx`: cached via WeakMap, preserving emissive windows). Repeated props render as per-mesh `InstancedMesh` batches; placements are deterministic (`mulberry32`) in `src/scene/Island.tsx`. The cottage sits at (0, -7), rotated to face the spawn camera, scaled 1.15. `src/scene/Sky.tsx` adds a gradient sky dome (raw sRGB shader, no tone mapping) and one instanced cloud-puff batch drifting near the horizon. Lighting stays the showcase's three-point studio rig, with the key shadow frustum widened to ±8 and a 2048 map so the cottage and island props cast shadows; fog is #DDF3F7 30–95 to let the far clouds read. Flowers and terrain do not cast into the shadow map, which keeps the whole frame (main + shadow passes) at ~84 draw calls / ~193k triangles, under the <100 calls and <200k visible-triangle budget. Spawn comparison capture is `art/previews/island.png`.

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
