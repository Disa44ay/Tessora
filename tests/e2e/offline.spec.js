import { expect, test } from '@playwright/test'

test('the app opens offline and never contacts another website', async ({ page, context, baseURL }) => {
  const origins = new Set()
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) origins.add(new URL(request.url()).origin)
  })

  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Tessora' })).toBeVisible()
  await page.evaluate(() => navigator.serviceWorker.ready)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tessora' })).toBeVisible()

  expect([...origins]).toEqual([new URL(baseURL).origin])
})

test('the manifest is scoped to /Tessora/ (D33, D37)', async ({ page }) => {
  await page.goto('./')
  const manifest = await page.evaluate(() => fetch('manifest.webmanifest').then((r) => r.json()))
  expect(manifest.start_url).toBe('/Tessora/')
  expect(manifest.scope).toBe('/Tessora/')
  expect(manifest.id).toBe('/Tessora/')
})
