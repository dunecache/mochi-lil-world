import { expect, test } from '@playwright/test'

test('boots on the WebGL 1 fallback path (light pipeline)', async ({ page }) => {
  // Hide WebGL 2 so three r162 must fall back to WebGL 1, as on old hardware
  // and embedded webviews.
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype
    const orig = proto.getContext.bind(proto)
    proto.getContext = ((kind: string, attrs?: WebGLContextAttributes) =>
      kind === 'webgl2' ? null : orig(kind, attrs)) as typeof HTMLCanvasElement.prototype.getContext
  })

  await page.goto('/')
  await expect(page.getByText("Mochi's Little World")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Growing the island')).toHaveCount(0)
  // The scene mounted (no fallback screen) and a canvas is on screen.
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('canvas')).toBeVisible()
  await page.screenshot({ path: 'test-results/webgl1-fallback.png' })
})
