import { expect, test, type Page } from '@playwright/test'

/**
 * Navigates via real UI buttons to the Beach postcard and starts walking Mochi
 * facing the water so tests work identically on production builds (`pnpm preview`)
 * without relying on DEV-only window hooks.
 */
async function travelToBeachWalk(page: Page) {
  await page.getByRole('button', { name: 'See the whole island' }).click()
  await page.getByRole('button', { name: /Beach/i }).click()
  await page.getByRole('button', { name: 'Walk as Mochi' }).click()
  await page.waitForTimeout(450)
}

test.describe('Phase 5: The Living Waters (Desktop & Mobile)', () => {
  test('desktop: walks into water, dives & surfaces with Space, pauses/resumes, checks Low quality & Journal', async ({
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

    // Verify existing land movement still works cleanly.
    await page.keyboard.down('KeyW')
    await page.waitForTimeout(500)
    await page.keyboard.up('KeyW')

    // Travel to Beach via real UI and walk down the beach into the Lagoon / Sea Edge.
    await travelToBeachWalk(page)

    const swimHint = page.getByText(/Hold to dive/i)
    await page.keyboard.down('KeyW')
    await expect(swimHint).toBeVisible({ timeout: 12_000 })
    await page.keyboard.up('KeyW')
    await page.screenshot({ path: 'e2e/shots/desktop-surface-swim.png' })

    // Hold Space to dive underwater -> hint flips to "Release Space to surface".
    await page.keyboard.down('Space')
    await expect(page.getByText(/to surface/i)).toBeVisible({ timeout: 5_000 })
    await page.waitForTimeout(700)
    await page.screenshot({ path: 'e2e/shots/desktop-underwater.png' })

    // Release Space to surface -> hint flips back to "Hold to dive".
    await page.keyboard.up('Space')
    await expect(swimHint).toBeVisible({ timeout: 5_000 })

    // Pause and resume while swimming clears dive input cleanly.
    await page.getByRole('button', { name: /pause the game/i }).click()
    await expect(page.getByText('Paused')).toBeVisible()
    await page.getByRole('button', { name: 'Keep exploring' }).click()
    await expect(page.getByText('Paused')).toBeHidden()

    // Switch quality to Low while in water and verify Journal opens cleanly.
    await page.getByRole('button', { name: /graphics quality/i }).click()
    await page.getByRole('radio', { name: /Low/ }).click()
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: /journal entries discovered/i }).click()
    await expect(page.getByRole('dialog', { name: "Mochi’s journal" })).toBeVisible()
    await page.keyboard.press('Escape')

    expect(failedNet.filter((u) => !/favicon/i.test(u))).toEqual([])
    expect(errors.filter((e) => !/favicon|WebGL|swiftshader/i.test(e))).toEqual([])
  })

  test('mobile: touch controls show Hop on land and contextual Dive/Surface button in water', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', (err) => errors.push(err.message))

    await page.goto('/')
    await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Growing the island…')).toBeHidden({ timeout: 30_000 })

    // On land, Hop is visible and comfortable.
    const hop = page.getByRole('button', { name: 'Hop' })
    await expect(hop).toBeVisible()

    // Travel to Beach and drag the virtual thumb stick forward into water.
    await travelToBeachWalk(page)
    const stick = page.getByLabel(/Walk: drag to move Mochi/)
    const box = await stick.boundingBox()
    expect(box).not.toBeNull()

    const cx = box!.x + box!.width / 2
    const cy = box!.y + box!.height / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx, cy - 46, { steps: 6 })

    const diveBtn = page.getByRole('button', { name: /Dive underwater/i })
    await expect(diveBtn).toBeVisible({ timeout: 14_000 })
    await page.mouse.up()

    const diveBox = await diveBtn.boundingBox()
    expect(diveBox?.width).toBeGreaterThanOrEqual(64)
    expect(diveBox?.height).toBeGreaterThanOrEqual(64)
    await page.screenshot({ path: 'e2e/shots/mobile-surface-swim.png' })

    // Tap Dive -> toggles to Surface; tap Surface -> returns to Dive.
    await diveBtn.tap()
    const surfaceBtn = page.getByRole('button', { name: /Surface to top of water/i })
    await expect(surfaceBtn).toBeVisible({ timeout: 5_000 })
    await page.screenshot({ path: 'e2e/shots/mobile-underwater.png' })

    await surfaceBtn.tap()
    await expect(diveBtn).toBeVisible({ timeout: 5_000 })

    expect(errors.filter((e) => !/favicon|WebGL|swiftshader/i.test(e))).toEqual([])
  })
})
