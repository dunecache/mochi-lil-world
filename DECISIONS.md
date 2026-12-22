# Decisions

## Package manager: pnpm
Owner requested pnpm. Lockfile is `pnpm-lock.yaml`; `packageManager` is pinned to `pnpm@12.16.1`. npm lockfile removed.

## No post-processing package
`@react-three/postprocessing` was removed: the spec forbids bloom/expensive post-processing, and its peer range conflicted with three 0.188. three stays at 0.188 as specified.

## Sculta pinned exact
`sculta-3d` is pinned to `0.4.7` (no caret) as required. `pnpm assets` runs `tools/build-assets.mjs`, which builds `art/*.sculta` into `public/models/*.glb` + `art/previews/*.png`. Build fails if any WARN:/ERR: line appears.

## Starter art scripts copied verbatim
`art/*.sculta` for milestone 0 are the spec's tested starters. `art/mochi.sculta` is now the owner-downloaded full character script (body, belly, cheeks, muzzle, ears, eyes + glints, nose, mouth, teeth, blush, hands, feet, tail), rescaled 0.5x to the project's ~1.05-unit character height so it matches the world and accessory assets, and ended with `pivot("center")` for per-part animation. Tessellation is 19,020 triangles across 24 parts: the owner explicitly approved exceeding the 2,500-5,000 budget after the 4,556-triangle build showed straight/polygonal borders on ears, feet, eyes and the body outline at normal zoom. `art/house.sculta` roof reads flat in the studio preview; revisit shape in milestone 1/3.

## Reference art
Owner supplied `art/reference/concept.png` (world concept) and `art/reference/mochi-character.png` (Mochi character sheet). The character sheet is the visual target for Mochi's colors, proportions and parts.

## Skeleton rendering
`GameCanvas` currently uses the spec's lighting rig (flat, percentage shadows, fog, hemisphere + one directional) with temporary `OrbitControls` and a grass disc so Mochi can be inspected. OrbitControls is a placeholder viewer; milestone 2 replaces it with the third-person camera.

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
