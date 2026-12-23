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

test.describe('Phase 5 Evolution: The Living Waters — Into the Depths (Desktop & Simulated Mobile)', () => {
  test('desktop: enters water, performs 3D buoyant diving/rising/hover, swims to ocean, returns to island, checks Low quality & Journal', async ({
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
    await page.waitForTimeout(450)
    await page.keyboard.up('KeyW')

    // Travel to Beach via real UI and walk down the beach into the Lagoon / Sea Edge.
    await travelToBeachWalk(page)

    const glideHint = page.getByText('Glide')
    await page.keyboard.down('KeyW')
    await expect(glideHint).toBeVisible({ timeout: 12_000 })
    await page.keyboard.up('KeyW')
    await page.screenshot({ path: 'e2e/shots/desktop-surface-swim.png' })

    // Hold C to descend underwater -> hint switches to Space Rise / C Dive deeper + depth badge.
    await page.keyboard.down('KeyC')
    await expect(page.getByText('Dive deeper')).toBeVisible({ timeout: 6_000 })
    await page.waitForTimeout(800)
    await page.keyboard.up('KeyC')

    // Neutral buoyancy hover: releasing C stays submerged instead of snapping back up.
    await page.waitForTimeout(350)
    await expect(page.getByText('Dive deeper')).toBeVisible()
    await expect(page.getByRole('status', { name: /metres deep/i })).toBeVisible()
    await page.screenshot({ path: 'e2e/shots/desktop-underwater.png' })

    // Hold Space to rise smoothly back to the surface.
    await page.keyboard.down('Space')
    await expect(page.getByText('Dive deeper')).toBeHidden({ timeout: 6_000 })
    await page.keyboard.up('Space')

    // Swim outward with Shift glide toward Sunlit Coral Reef until Return to Island appears.
    const returnBtn = page.getByRole('button', { name: /Return to Island/i })
    await page.keyboard.down('ShiftLeft')
    await page.keyboard.down('KeyW')
    await expect(returnBtn).toBeVisible({ timeout: 20_000 })
    await page.keyboard.up('KeyW')
    await page.keyboard.up('ShiftLeft')
    await page.screenshot({ path: 'e2e/shots/desktop-ocean-compass.png' })

    // Trigger smooth Return to Island via keyboard shortcut R.
    await page.keyboard.press('KeyR')
    await expect(returnBtn).toBeHidden({ timeout: 6_000 })
    await expect(glideHint).toBeHidden({ timeout: 6_000 })

    // Pause and resume cleans input cleanly.
    await page.getByRole('button', { name: /pause the game/i }).click()
    await expect(page.getByText('Paused')).toBeVisible()
    await page.getByRole('button', { name: 'Keep exploring' }).click()
    await expect(page.getByText('Paused')).toBeHidden()

    // Switch quality to Low and verify Journal opens cleanly with ocean entries.
    await page.getByRole('button', { name: /graphics quality/i }).click()
    await page.getByRole('radio', { name: /Low/ }).click()
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: /journal entries discovered/i }).click()
    await expect(page.getByRole('dialog', { name: "Mochi’s journal" })).toBeVisible()
    await page.keyboard.press('Escape')

    expect(failedNet.filter((u) => !/favicon/i.test(u))).toEqual([])
    expect(errors.filter((e) => !/favicon|WebGL|swiftshader/i.test(e))).toEqual([])
  })

  test('mobile (simulated): touch controls show Hop on land, Dive on surface, and stacked Rise/Dive underwater without clipping', async ({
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

    // No horizontal overflow on mobile viewport.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(1)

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
    await page.mouse.move(cx, cy - 48, { steps: 6 })

    const diveBtn = page.getByRole('button', { name: /Dive underwater/i })
    await expect(diveBtn).toBeVisible({ timeout: 14_000 })
    await page.mouse.up()

    const diveBox = await diveBtn.boundingBox()
    expect(diveBox?.width).toBeGreaterThanOrEqual(64)
    expect(diveBox?.height).toBeGreaterThanOrEqual(64)
    await page.screenshot({ path: 'e2e/shots/mobile-surface-swim.png' })

    // Hold Dive underwater -> switches to stacked Rise + Dive deeper buttons & depth badge.
    const dx = diveBox!.x + diveBox!.width / 2
    const dy = diveBox!.y + diveBox!.height / 2
    await page.mouse.move(dx, dy)
    await page.mouse.down()
    const riseBtn = page.getByRole('button', { name: /Rise toward surface/i })
    const deeperBtn = page.getByRole('button', { name: /Dive deeper/i })
    await expect(riseBtn).toBeVisible({ timeout: 5_000 })
    await expect(deeperBtn).toBeVisible({ timeout: 5_000 })
    await page.waitForTimeout(600)
    await page.mouse.up()
    await page.screenshot({ path: 'e2e/shots/mobile-underwater.png' })

    const riseBox = await riseBtn.boundingBox()
    expect(riseBox?.width).toBeGreaterThanOrEqual(64)
    expect(riseBox?.height).toBeGreaterThanOrEqual(64)

    // Hold Rise toward surface -> smoothly ascends back to surface controls.
    await page.mouse.move(riseBox!.x + riseBox!.width / 2, riseBox!.y + riseBox!.height / 2)
    await page.mouse.down()
    await expect(diveBtn).toBeVisible({ timeout: 6_000 })
    await page.mouse.up()

    expect(errors.filter((e) => !/favicon|WebGL|swiftshader/i.test(e))).toEqual([])
  })
})
