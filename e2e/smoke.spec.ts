import { expect, test } from '@playwright/test'

test('island loads, walks with the keyboard, and pauses without console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: "Mochi’s Little World" })).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('canvas')).toBeVisible()
  // The grown-island loading card must be gone.
  await expect(page.getByText('Growing the island…')).toBeHidden({ timeout: 30_000 })

  await page.screenshot({ path: 'e2e/shots/desktop-island.png' })

  // Keyboard walk: hold W briefly; Mochi should respond (no errors, page stays alive).
  await page.keyboard.down('KeyW')
  await page.waitForTimeout(900)
  await page.keyboard.up('KeyW')
  await page.screenshot({ path: 'e2e/shots/desktop-walk.png' })

  // Pause via button, then resume.
  await page.getByRole('button', { name: /pause the game/i }).click()
  await expect(page.getByText('Paused')).toBeVisible()
  await page.getByRole('button', { name: 'Keep exploring' }).click()
  await expect(page.getByText('Paused')).toBeHidden()

  // Graphics panel opens, reports a level, and Low can be selected.
  await page.getByRole('button', { name: /graphics quality/i }).click()
  await expect(page.getByRole('dialog', { name: 'Graphics quality' })).toBeVisible()
  await page.getByRole('radio', { name: /Low/ }).click()
  await page.keyboard.press('Escape')

  // Journal panel opens with creature entries.
  await page.getByRole('button', { name: /journal entries discovered/i }).click()
  await expect(page.getByRole('dialog', { name: "Mochi’s journal" })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.screenshot({ path: 'e2e/shots/desktop-low-quality.png' })

  expect(errors.filter((e) => !/favicon|WebGL|swiftshader/i.test(e))).toEqual([])
})

test('mobile viewport gets touch controls', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(err.message))

  await page.goto('/')
  await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Growing the island…')).toBeHidden({ timeout: 30_000 })

  // Walk mode is the default: thumb stick + Hop must be present on touch.
  await expect(page.getByLabel(/Walk: drag to move Mochi/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hop' })).toBeVisible()
  await page.screenshot({ path: 'e2e/shots/mobile-island.png' })

  expect(errors.filter((e) => !/favicon|WebGL|swiftshader/i.test(e))).toEqual([])
})
