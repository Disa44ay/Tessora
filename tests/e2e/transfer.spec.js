import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

// Two separate browsers stand for a phone and a PC. A backup exported on one is imported on the other, in both directions (D34, D39).
const SIZES = { phone: { width: 390, height: 844 }, PC: { width: 1280, height: 720 } }
test.beforeEach(({}, info) => test.skip(info.project.name !== 'wide', 'the test sets both sizes itself'))

async function device(browser, baseURL, size) {
  const page = await (await browser.newContext({ baseURL, viewport: SIZES[size], acceptDownloads: true })).newPage()
  await page.goto('./')
  const status = page.getByRole('status')
  const tab = (name) => page.getByRole('navigation').getByRole('button', { name }).click()
  const settings = () => page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  const d = {
    page,
    tab,
    async start() {
      await page.getByLabel('Region & Currency').selectOption({ label: 'Bangladesh (BDT)' })
      await page.getByRole('button', { name: 'Get Started', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Habits', level: 2, exact: true })).toBeVisible()
    },
    async fill(tag) {
      for (const name of [`${tag} habit`, 'Read']) {
        await page.getByLabel('Habit', { exact: true }).fill(name)
        await page.getByRole('button', { name: 'Add Habit' }).click()
        await expect(page.getByLabel('Habit', { exact: true })).toHaveValue('')
      }
      await tab('Money')
      await page.getByLabel(/^Amount/).fill('1500.50')
      await page.getByLabel('Description').fill(`${tag} lunch`)
      await page.getByRole('button', { name: 'Expense', exact: true }).click()
      await expect(status).toHaveText('Expense saved.')
      await tab('To-dos')
      await page.getByLabel('Task', { exact: true }).fill(`${tag} rent`)
      await page.getByLabel('Due Date').fill('2027-01-05')
      await page.getByLabel('Due Time').fill('10:00')
      await page.getByRole('button', { name: 'Add To-Do' }).click()
      await expect(status).toHaveText('To-do saved.')
      await tab('Notes')
      await page.getByLabel('Body (required)').fill(`${tag} line\n  বাংলা 😀 "quotes" <b>x</b>`)
      await page.getByRole('button', { name: 'Save Note' }).click()
      await expect(status).toHaveText('Note saved.')
    },
    async exportFile() {
      await settings()
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export JSON Backup' }).click()])
      return { name: 'backup.json', mimeType: 'application/json', buffer: await readFile(await file.path()) }
    },
    async importFile(file) {
      await settings()
      await page.getByLabel('Import JSON Backup').setInputFiles(file)
      await expect(status).not.toHaveText('')
      return status.textContent()
    },
    // Everything the app stores, deleted rows included, in one order.
    async data() {
      const { data } = JSON.parse((await d.exportFile()).buffer)
      return Object.fromEntries(Object.entries(data).map(([table, rows]) => [table, rows.sort((a, b) => (a.id < b.id ? -1 : 1))]))
    },
  }
  return d
}

for (const [from, to] of [['phone', 'PC'], ['PC', 'phone']]) {
  test(`${from} to ${to}: a backup fills an empty app exactly, from Settings and from Welcome`, async ({ browser, baseURL }) => {
    const a = await device(browser, baseURL, from)
    await a.start()
    await a.fill(from)
    const file = await a.exportFile()
    const empty = await device(browser, baseURL, to)
    await empty.start()
    expect(await empty.importFile(file)).toMatch(/^Imported: 5 added, 0 updated, 0 removed, 0 unchanged\./)
    expect(await empty.data()).toEqual(await a.data())
    const fresh = await device(browser, baseURL, to)
    await fresh.page.locator('input[type=file]').setInputFiles(file)
    await expect(fresh.page.getByRole('navigation')).toBeVisible()
    expect(await fresh.data()).toEqual(await a.data())
  })

  test(`${from} to ${to}: two used apps end up the same with nothing lost, and a delete and a tick carry over`, async ({ browser, baseURL }) => {
    const a = await device(browser, baseURL, from)
    const b = await device(browser, baseURL, to)
    for (const [d, tag] of [[a, from], [b, to]]) {
      await d.start()
      await d.fill(tag)
    }
    const file = await a.exportFile()
    await b.importFile(file)
    const merged = await b.data()
    const live = (rows, field) => rows.filter((r) => r.deleted_at === null).map((r) => r[field]).sort()
    expect(live(merged.habits, 'name')).toEqual(['PC habit', 'Read', 'phone habit'])
    expect(live(merged.tasks, 'title')).toEqual(['PC rent', 'phone rent'])
    expect(live(merged.money, 'description')).toEqual(['PC lunch', 'phone lunch'])
    expect(live(merged.notes, 'body')).toHaveLength(2)
    await b.tab('Notes') // clears the last message
    expect(await b.importFile(file)).toMatch(/^Imported: 0 added/)
    expect(await b.data()).toEqual(merged) // the same file again changes nothing
    await a.importFile(await b.exportFile())
    expect(await a.data()).toEqual(merged)

    a.page.on('dialog', (d) => d.accept())
    await a.tab('Notes')
    await a.page.getByRole('button', { name: 'Delete' }).first().click()
    await expect(a.page.getByRole('status')).toHaveText('Note deleted.')
    await a.tab('To-dos')
    await a.page.getByLabel(`Done: ${from} rent`).click()
    await expect(a.page.getByRole('status')).toHaveText('To-do ticked.')
    await b.tab('Notes')
    await b.importFile(await a.exportFile())
    const after = await b.data()
    expect(after).toEqual(await a.data())
    expect(live(after.notes, 'body')).toHaveLength(1)
    expect(after.tasks.find((t) => t.title === `${from} rent`).done).toBe(true)
    await b.tab('Notes')
    await b.importFile(file) // an older file does not bring the deleted note back
    expect(await b.data()).toEqual(after)
  })
}
