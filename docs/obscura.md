# Diagnosing “Mochi’s island couldn’t start” with Obscura

[Obscura](https://github.com/h4ckf0r0day/obscura) is a headless browser engine
written in Rust (V8 for JS, a real layout/rendering tree, CDP endpoint for
Puppeteer/Playwright). It needs no Chromium download, which makes it a handy
second environment for reproducing startup failures of this app.

## The one limitation that matters here

The app pins **three.js r162** — the last release that falls back to WebGL 1
(`getContext('webgl2')` → `'webgl'` → `'experimental-webgl'`); r163+ requires
WebGL 2. On WebGL 1-only environments the app also forces its light pipeline
(PCFSoft shadows, no Bloom composer, capped DPR), since those are WebGL 2
features.

| Obscura build | WebGL | Can it render the island? |
|---|---|---|
| Standard release (`obscura-x86_64-linux.tar.gz`, …) | none | No — `getContext('webgl2')` and `getContext('webgl')` both return `null`; expect the fallback screen |
| Linux **WebGL preview** (`obscura-x86_64-linux-webgl-preview.tar.gz`) | WebGL **1** subset only (max 4 contexts, 5 CPU‑seconds per helper; WebGL 2 explicitly unsupported) | Maybe — the app now attempts the WebGL 1 path, but the preview is a partial subset with a small cumulative CPU budget, so a full three.js scene may still fail or stall inside it |

A WebGL 1-only *real* browser (older hardware/OS, some embedded webviews)
should run the island via the light pipeline. For a full-quality render check
you still want a WebGL‑2‑capable browser — e.g. the Playwright‑bundled
Chromium headless shell (SwiftShader), which is what `e2e/*.test.ts` targets
in an environment where that download works.

## Setup

1. **Get Obscura** — from the
   [v0.2.9 release](https://github.com/h4ckf0r0day/obscura/releases):
   - Standard build: `obscura-x86_64-linux.tar.gz` (quickest; no WebGL at all).
   - WebGL preview build (Linux x86‑64 only):
     `obscura-x86_64-linux-webgl-preview.tar.gz`; needs `bubblewrap` (`bwrap`)
     on PATH and unprivileged user namespaces.
2. **Start the app:** `npm run dev` (serves `http://127.0.0.1:5173/`).
3. **Start Obscura’s CDP server:**

   ```bash
   # standard build
   ./obscura serve --port 9222

   # WebGL preview build (run from the extracted archive directory)
   OBSCURA_WEBGL_ENABLE=1 \
   OBSCURA_WEBGL_HELPER="$PWD/obscura-webgl-helper" \
   OBSCURA_WEBGL_RUNTIME_DIR="$PWD/runtime" \
   ./obscura serve --port 9222
   ```

   You should see `obscura listening on ws://127.0.0.1:9222`.
4. **Run the diagnosis:**

   ```bash
   npm run diag:obscura
   ```

   It connects over CDP with Playwright’s `connectOverCDP` (Obscura does not
   implement Playwright’s own protocol), loads the app, waits for the scene,
   then prints: WebGL 2 / WebGL 1 availability with the unmasked renderer
   string, canvas count, island-ready state, the fallback text if shown, all
   console/page errors, and a screenshot (`obscura-diagnose.png`).

   Useful env overrides: `OBSCURA_CDP_URL`, `MOCHI_URL`, `OBSCURA_WAIT_MS`,
   `OBSCURA_SHOT=""` (skip screenshot). For the preview build’s small CPU
   budget, point `MOCHI_URL` at `http://127.0.0.1:5173/?static=1` (renders on
   demand instead of continuously) or add `&lite=1` to force the light pipeline.

   Exit codes: `0` scene mounted · `2` fallback shown / not mounted ·
   `3` Obscura server unreachable.

## Reading the results

| Observation | Meaning |
|---|---|
| `webgl2.ok: false`, `webgl1.ok: false` (standard build) | Expected. Fallback detail says “WebGL is unavailable…”. Proves the app fails *cleanly and honestly* with no WebGL. |
| `webgl2.ok: false`, `webgl1.ok: true` (preview build) | The app takes its WebGL 1 light-pipeline path. If it mounts — great. If the fallback shows a context/subset error, that's the preview's partial implementation (CPU budget, unsupported methods), not necessarily an app bug; confirm in a real WebGL 1 browser. |
| Fallback detail is some other message (a JS error, `…context lost…`) | A real app bug in whatever path ran — include it verbatim in the report. |
| No fallback, `canvases ≥ 1` | The scene actually mounted in this environment. |

## Quick one‑liners (no script)

```bash
# Does this Obscura build expose WebGL at all?
./obscura fetch 'data:text/html,<canvas></canvas>' \
  --eval "document.querySelector('canvas').getContext('webgl') !== null"

# Screenshot the app as Obscura sees it (render builds, 1280×720)
./obscura fetch http://127.0.0.1:5173/ --screenshot mochi-in-obscura.png
```
