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

test('first run: New user reaches the app and the backup reminder asks for a first export (D36)', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'New user' }).click()
  await expect(page.getByText('Last exported: never')).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'No backup yet. Export now.' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'New user' })).toHaveCount(0) // asked once
})

test('export downloads a Tessora backup and importing it again works offline', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.getByRole('button', { name: 'New user' }).click()
  await page.getByRole('button', { name: 'Backup' }).click()
  await context.setOffline(true)

  const download = page.waitForEvent('download')
  await page.locator('section').getByRole('button', { name: 'Export', exact: true }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^tessora-export-\d{4}-\d{2}-\d{2}-\d{6}\.json$/)
  await expect(page.getByRole('status')).toHaveText('Backup file downloaded.')
  await expect(page.getByText(/^Last exported: \d{4}-\d{2}-\d{2}$/)).toBeVisible()

  await page.locator('input[type=file]').setInputFiles(await file.path())
  await expect(page.getByRole('status')).toHaveText('Imported: 0 added, 0 updated, 0 removed, 0 unchanged.')
})
