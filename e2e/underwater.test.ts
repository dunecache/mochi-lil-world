import { expect, test } from '@playwright/test'

// These specs use the dev-only `window.__beyond` hooks so they run without having to
// physically walk Mochi to the pond. On a production preview build (no hooks) they skip
// gracefully — the broader-world UI itself is covered by world.test.ts.

const hasHooks = async (page: import('@playwright/test').Page) =>
  page.evaluate(() => typeof (window as any).__beyond?.dive === 'function')

test('diving turns the garden into the Hidden Blue', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText("Mochi's Little World")).toBeVisible()
  if (!(await hasHooks(page))) test.skip(true, 'dev hooks unavailable on this build')

  await page.evaluate(() => (window as any).__beyond.dive())
  await expect(page.getByText('The Hidden Blue')).toBeVisible()
  await expect(page.getByText(/m deep/i)).toBeVisible()

  await page.evaluate(() => (window as any).__beyond.surface())
  await expect(page.getByText('The Little Garden')).toBeVisible()
})

test('time of day advances and is shown on the HUD', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText("Mochi's Little World")).toBeVisible()
  if (!(await hasHooks(page))) test.skip(true, 'dev hooks unavailable on this build')

  const before = await page.evaluate(() => (window as any).__beyond.getState().time01)
  await page.evaluate(() => (window as any).__beyond.setTime01(0.75))
  const after = await page.evaluate(() => (window as any).__beyond.getState().time01)
  expect(after).not.toBeCloseTo(before, 5)
  await expect(page.getByText(/Evening|Night/i)).toBeVisible()
})

test('discovering a secret records it in the journal', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText("Mochi's Little World")).toBeVisible()
  if (!(await hasHooks(page))) test.skip(true, 'dev hooks unavailable on this build')

  await page.evaluate(() =>
    (window as any).__beyond.discover({
      kind: 'place',
      id: 'lilyGardens',
      name: 'The Lily Gardens',
      note: 'Vast underwater meadows.',
      at: [28, -6, -14],
    }),
  )
  await page.getByRole('button', { name: /Journal/i }).click()
  await expect(page.getByRole('dialog', { name: /discovery journal/i }).getByText('The Lily Gardens')).toBeVisible()
})
