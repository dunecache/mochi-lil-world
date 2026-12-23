# Diagnosing “Mochi’s island couldn’t start” with Obscura

[Obscura](https://github.com/h4ckf0r0day/obscura) is a headless browser engine
written in Rust (V8 for JS, a real layout/rendering tree, CDP endpoint for
Puppeteer/Playwright). It needs no Chromium download, which makes it a handy
second environment for reproducing startup failures of this app.

## The one limitation that matters here

| Obscura build | WebGL | Can it render the island? |
|---|---|---|
| Standard release (`obscura-x86_64-linux.tar.gz`, …) | none | No — `getContext('webgl2')` and `getContext('webgl')` both return `null` |
| Linux **WebGL preview** (`obscura-x86_64-linux-webgl-preview.tar.gz`) | WebGL **1** subset only (max 4 contexts, 5 CPU‑seconds per helper; WebGL 2 explicitly unsupported) | No — three.js r188 requests **only** `webgl2` and throws `THREE.WebGLRenderer: Error creating WebGL context.` without it |

So under Obscura the app is *expected* to show the fallback screen today.
That is precisely why it is useful: it reproduces the “couldn’t start” class
of failure deterministically, and since the error‑surfacing fix the fallback
screen prints the **real** reason in its detail line. The script below
captures that reason plus the console and the exact WebGL capabilities, so a
bug report becomes a single paste.

For a full render check you still need a WebGL‑2‑capable browser — e.g. the
Playwright‑bundled Chromium headless shell (SwiftShader), which is what
`e2e/*.test.ts` targets in an environment where that download works.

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
   `OBSCURA_SHOT=""` (skip screenshot).

   Exit codes: `0` scene mounted · `2` fallback shown / not mounted ·
   `3` Obscura server unreachable.

## Reading the results

| Observation | Meaning |
|---|---|
| `webgl2.ok: false`, `webgl1.ok: false` (standard build) | Expected. Fallback detail says “WebGL 2 is unavailable…”. Proves the app fails *cleanly and honestly* with no WebGL. |
| `webgl2.ok: false`, `webgl1.ok: true` (preview build) | Expected today. three r188 needs WebGL 2; Obscura preview is WebGL 1 only. Revisit when Obscura ships WebGL 2 or if the app ever targets WebGL 1. |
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
