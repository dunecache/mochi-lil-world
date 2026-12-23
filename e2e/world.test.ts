import { expect, test } from '@playwright/test'

test('boots into the grown world with the broader-world HUD', async ({ page }) => {
  await page.goto('/')
  // The island grows once; wait past the "Growing the island…" loader.
  await expect(page.getByText("Mochi's Little World")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Growing the island')).toHaveCount(0)

  // Beyond HUD: region name, a clock, weather and journal controls.
  await expect(page.getByText('The Little Garden')).toBeVisible()
  await expect(page.getByRole('button', { name: /Journal/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /Rain/i })).toBeVisible()
})

test('opens the discovery journal', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText("Mochi's Little World")).toBeVisible()
  await page.getByRole('button', { name: /Journal/i }).click()
  const dialog = page.getByRole('dialog', { name: /discovery journal/i })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText("Mochi’s Discoveries")).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toHaveCount(0)
})

test('rain briefly rearranges the world above', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText("Mochi's Little World")).toBeVisible()

  const rain = page.getByRole('button', { name: /Rain/i })
  await rain.click()
  await expect(page.locator('.rain')).toBeVisible()
  await expect(page.getByRole('button', { name: /Clear/i })).toBeVisible()
})
