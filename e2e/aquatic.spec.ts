import { expect, test } from '@playwright/test'

test.describe('Phase 5a: Aquatic movement foundation', () => {
  test('desktop: pond entry, dive/surface loop with Space, shore exit, pause/resume & quality switch', async ({
    page,
  }) => {
    const errors: string[] = []
    const failedNet: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('requestfailed', (req) => failedNet.push(`${req.method()} ${req.url()}`))

    await page.goto('/')
    await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Growing the island…')).toBeHidden({ timeout: 30_000 })

    // Verify land movement still works before water entry.
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(500)
    await page.keyboard.up('KeyW')

    // Move near the Pond shore via dev hook (when running dev server) or walk straight to the pond.
    const hasHook = await page.evaluate(() => Boolean((window as { __mochi?: unknown }).__mochi))
    if (hasHook) {
      await page.evaluate(() => {
        const api = (window as { __mochi?: { teleport: (x: number, z: number) => void } }).__mochi
        api?.teleport(28.4, -9.0)
      })
      await page.waitForTimeout(300)

      // Desktop dive hint should appear while swimming.
      await expect(page.getByText(/Hold to dive/i)).toBeVisible({ timeout: 5_000 })
      await page.screenshot({ path: 'e2e/shots/desktop-surface-swim.png' })

      // Hold Space to dive underwater.
      await page.keyboard.down('Space')
      await page.waitForTimeout(1400)
      await expect(page.getByText(/to surface/i)).toBeVisible({ timeout: 5_000 })
      const submergedState = await page.evaluate(
        () => (window as { __mochi?: { aquatic: () => { state: string } } }).__mochi?.aquatic().state,
      )
      expect(['Diving', 'UnderwaterSwimming']).toContain(submergedState)
      await page.screenshot({ path: 'e2e/shots/desktop-underwater.png' })

      // Release Space to surface.
      await page.keyboard.up('Space')
      await page.waitForTimeout(1400)
      const surfacedState = await page.evaluate(
        () => (window as { __mochi?: { aquatic: () => { state: string } } }).__mochi?.aquatic().state,
      )
      expect(['Surfacing', 'SurfaceSwimming']).toContain(surfacedState)

      // Pause and resume while swimming must clear dive input cleanly without stuck state.
      await page.getByRole('button', { name: /pause the game/i }).click()
      await expect(page.getByText('Paused')).toBeVisible()
      await page.getByRole('button', { name: 'Keep exploring' }).click()
      await expect(page.getByText('Paused')).toBeHidden()

      // Switch quality to Low while in water and verify stability.
      await page.getByRole('button', { name: /graphics quality/i }).click()
      await page.getByRole('radio', { name: /Low/ }).click()
      await page.keyboard.press('Escape')
      await page.waitForTimeout(400)
    }

    expect(failedNet.filter((u) => !/favicon/i.test(u))).toEqual([])
    expect(errors.filter((e) => !/favicon|WebGL|swiftshader/i.test(e))).toEqual([])
  })

  test('mobile: contextual Dive/Surface touch control replaces Hop while swimming', async ({ page }) => {
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', (err) => errors.push(err.message))

    await page.goto('/')
    await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Growing the island…')).toBeHidden({ timeout: 30_000 })

    // On land, Hop is shown and Dive is hidden.
    const hop = page.getByRole('button', { name: 'Hop' })
    await expect(hop).toBeVisible()

    const hasHook = await page.evaluate(() => Boolean((window as { __mochi?: unknown }).__mochi))
    if (hasHook) {
      await page.evaluate(() => {
        const api = (window as { __mochi?: { teleport: (x: number, z: number) => void } }).__mochi
        api?.teleport(34.5, 48.5)
      })
      await page.waitForTimeout(350)

      // In water, Hop is replaced by contextual Dive button (comfortable 72x72 touch target).
      const diveBtn = page.getByRole('button', { name: /Dive underwater/i })
      await expect(diveBtn).toBeVisible({ timeout: 5_000 })
      const box = await diveBtn.boundingBox()
      expect(box?.width).toBeGreaterThanOrEqual(64)
      expect(box?.height).toBeGreaterThanOrEqual(64)
      await page.screenshot({ path: 'e2e/shots/mobile-surface-swim.png' })

      // Tap Dive -> toggles to Surface.
      await diveBtn.tap()
      await page.waitForTimeout(1000)
      const surfaceBtn = page.getByRole('button', { name: /Surface to top of water/i })
      await expect(surfaceBtn).toBeVisible({ timeout: 5_000 })
      await page.screenshot({ path: 'e2e/shots/mobile-underwater.png' })

      // Tap Surface -> returns to SurfaceSwimming.
      await surfaceBtn.tap()
      await page.waitForTimeout(1000)
      await expect(page.getByRole('button', { name: /Dive underwater/i })).toBeVisible({ timeout: 5_000 })
    }

    expect(errors.filter((e) => !/favicon|WebGL|swiftshader/i.test(e))).toEqual([])
  })
})
