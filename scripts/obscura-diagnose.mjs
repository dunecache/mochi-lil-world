#!/usr/bin/env node
/**
 * Diagnose "Mochi's island couldn't start" with Obscura (https://github.com/h4ckf0r0day/obscura),
 * the Rust headless browser. Obscura speaks CDP, so Playwright connects to it
 * with `connectOverCDP` (the same way its docs recommend).
 *
 * Why Obscura is useful here:
 *   - Standard Obscura builds have NO WebGL at all.
 *   - The Linux WebGL *preview* build has a WebGL 1 subset only.
 *   - This app pins three.js r162 (the last release that falls back to
 *     WebGL 1) and forces its light pipeline on WebGL 1-only environments,
 *     so the preview build now gets a real attempt — though its partial
 *     subset and small CPU budget may still not carry a full scene.
 * Either way the fallback screen shows the REAL reason in its detail line,
 * and this script captures that reason, the console, and the WebGL
 * capabilities, so a failure report becomes one paste instead of
 * "it doesn't work".
 *
 * Usage:
 *   # terminal 1: Obscura CDP server (see docs/obscura.md for downloads)
 *   obscura serve --port 9222
 *   # terminal 2: this app
 *   npm run dev
 *   # terminal 3:
 *   npm run diag:obscura
 *
 * Env:
 *   OBSCURA_CDP_URL  default ws://127.0.0.1:9222
 *   MOCHI_URL        default http://127.0.0.1:5173/
 *   OBSCURA_WAIT_MS  settle time after load, default 12000
 *   OBSCURA_SHOT     screenshot path, default ./obscura-diagnose.png ("" to skip)
 *
 * Exit codes: 0 = scene mounted, 2 = fallback screen shown, 3 = could not connect.
 */
import { chromium } from 'playwright-core'

const CDP_URL = process.env.OBSCURA_CDP_URL || 'ws://127.0.0.1:9222'
const APP_URL = process.env.MOCHI_URL || 'http://127.0.0.1:5173/'
const WAIT_MS = Number(process.env.OBSCURA_WAIT_MS || 12000)
const SHOT = process.env.OBSCURA_SHOT === undefined ? 'obscura-diagnose.png' : process.env.OBSCURA_SHOT

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let browser
try {
  browser = await chromium.connectOverCDP(CDP_URL)
} catch (error) {
  console.error(`\nCould not connect to Obscura at ${CDP_URL}`)
  console.error(`  (${error instanceof Error ? error.message.split('\n')[0] : error})`)
  console.error('\nStart it first (see docs/obscura.md):')
  console.error('  obscura serve --port 9222')
  console.error('For the WebGL 1 preview build, set OBSCURA_WEBGL_ENABLE=1,')
  console.error('OBSCURA_WEBGL_HELPER and OBSCURA_WEBGL_RUNTIME_DIR before serving.')
  process.exit(3)
}

const context = browser.contexts()[0] || (await browser.newContext())
const page = await context.newPage()
await page.setViewportSize({ width: 1280, height: 800 }).catch(() => {})

const logs = []
page.on('console', (msg) => logs.push(`[console.${msg.type()}] ${msg.text().slice(0, 500)}`))
page.on('pageerror', (err) => logs.push(`[pageerror] ${String(err).slice(0, 500)}`))
page.on('requestfailed', (req) => logs.push(`[requestfailed] ${req.url().slice(0, 160)} ${req.failure()?.errorText ?? ''}`))

console.log(`Loading ${APP_URL} in Obscura…`)
await page.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((e) => {
  logs.push(`[goto] ${String(e).slice(0, 300)}`)
})
await sleep(WAIT_MS)

const info = await page
  .evaluate(() => {
    const probe = (kind) => {
      try {
        const c = document.createElement('canvas')
        const gl = c.getContext(kind)
        if (!gl) return { ok: false, renderer: null }
        const ext = gl.getExtension?.('WEBGL_debug_renderer_info')
        const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
        // Don't burn one of the preview's max-4 contexts for the whole session.
        gl.getExtension('WEBGL_lose_context')?.loseContext()
        return { ok: true, renderer }
      } catch (e) {
        return { ok: false, renderer: `probe threw: ${e}` }
      }
    }
    const alertEl = document.querySelector('[role="alert"]')
    let islandReady = 'unknown (prod build or not mounted)'
    try {
      const ready = window.__island?.getState?.().ready
      if (typeof ready === 'boolean') islandReady = ready
    } catch {
      /* leave unknown */
    }
    return {
      title: document.title,
      userAgent: navigator.userAgent,
      webgl2: probe('webgl2'),
      webgl1: probe('webgl'),
      canvases: document.querySelectorAll('canvas').length,
      islandReady,
      fallback: alertEl ? alertEl.textContent.replace(/\s+/g, ' ').trim().slice(0, 1500) : null,
    }
  })
  .catch((e) => ({ evaluateError: String(e).slice(0, 400) }))

if (SHOT) {
  await page.screenshot({ path: SHOT }).then(
    () => console.log(`Screenshot: ${SHOT}`),
    (e) => console.log(`Screenshot unavailable (${String(e).slice(0, 160)})`),
  )
}
await browser.close().catch(() => {})

console.log('\n--- Obscura diagnosis ----------------------------------------')
console.log(JSON.stringify(info, null, 2))
console.log('\n--- Console / page errors ------------------------------------')
console.log(logs.length ? logs.join('\n') : '(none captured)')
console.log('--------------------------------------------------------------')

if (info.fallback) {
  console.log('\nVerdict: the fallback screen is showing.')
  console.log('Copy the detail line in it (and the console above) into the bug report.')
  console.log('Under Obscura: standard builds have no WebGL at all; the preview')
  console.log('build is a WebGL 1 subset (the app pins three r162 and tries the')
  console.log('WebGL 1 light pipeline, but the subset may not carry a full scene).')
  console.log('See docs/obscura.md for the interpretation table.')
  process.exit(2)
}
if (info.canvases > 0) {
  console.log('\nVerdict: a canvas mounted and no fallback is showing — the scene started.')
  process.exit(0)
}
console.log('\nVerdict: no canvas and no fallback yet (still loading, or a different failure).')
console.log('Re-run with a larger OBSCURA_WAIT_MS, and include the console output above.')
process.exit(2)
