import { expect, test } from '@playwright/test'

// D77: the Start Fresh card on Welcome takes the country and Get Started in one step.
async function startAsNewUser(page, country = 'Bangladesh') {
  await page.getByLabel('Region & Currency').selectOption({ label: `${country} (${{ Bangladesh: 'BDT' }[country]})` })
  await page.getByRole('button', { name: 'Get Started', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Habits', level: 2, exact: true })).toBeVisible()
}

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

// User, 2026-12-26 (design reference): Welcome has a Restore Data card with Choose Backup File and, where the browser can
// pick a folder, Choose Folder; every page ends with the licence footer.
test('welcome: the Restore Data card offers a backup file and a folder, and the footer shows on every page', async ({ page }) => {
  await page.addInitScript(() => { window.showDirectoryPicker = async () => { throw new DOMException('closed', 'AbortError') } })
  await page.goto('./')
  const card = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Restore Data' }) })
  await expect(card.getByLabel('Choose Backup File')).toBeVisible()
  await expect(card.getByRole('button', { name: 'Choose Folder' })).toBeVisible()
  const footer = page.getByRole('contentinfo')
  await expect(footer).toHaveText('MIT Licensed · github.com/Disa44ay/Tessora')
  await startAsNewUser(page)
  await expect(footer).toBeVisible()
  await footer.scrollIntoViewIfNeeded()
  // Whatever is on top at the middle of the footer's text must be the footer: on a phone the fixed tab bar must not cover it.
  const onTop = await footer.evaluate((el) => {
    const r = document.createRange()
    r.selectNodeContents(el)
    const t = r.getBoundingClientRect()
    return document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2) === el
  })
  expect(onTop).toBe(true)
})

// User, 2026-12-26: Inter and Newsreader ship inside the app (OFL), so the fonts also load with no network.
test('the Inter and Newsreader fonts load from the app with the network off', async ({ page, context }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Tessora' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'New Habit' })).toBeVisible() // the tabs and buttons come after the heading, and a font loads only once text uses it
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replaceAll('"', '')} ${f.weight}`).sort()
  })
  expect(loaded).toEqual(['Inter 400', 'Inter 500', 'Inter 600', 'Newsreader 500'])
})

test('the manifest is scoped to /Tessora/ (D33, D37)', async ({ page }) => {
  await page.goto('./')
  const manifest = await page.evaluate(() => fetch('manifest.webmanifest').then((r) => r.json()))
  expect(manifest.start_url).toBe('/Tessora/')
  expect(manifest.scope).toBe('/Tessora/')
  expect(manifest.id).toBe('/Tessora/')
})

test('first run: Get Started reaches the app and the backup reminder asks for a first export (D36)', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await expect(page.getByText('Not exported yet')).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'No backup yet. Export now.' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Get Started', exact: true })).toHaveCount(0) // asked once
})

test('export downloads a Tessora backup and importing it again works offline', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await startAsNewUser(page)
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  await context.setOffline(true)
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Backup' })).toHaveCount(0) // backup lives in Settings now
  await expect(page.getByText(/^Storage: /)).toBeVisible()
  await expect(page.getByText('Used on 0 of the last 14 days. Goal: 12.')).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export JSON Backup' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^tessora-export-\d{4}-\d{2}-\d{2}-\d{6}\.json$/)
  await expect(page.getByRole('status')).toHaveText('Backup file downloaded.')
  await expect(page.getByText(/^Exported: [A-Z][a-z]{2} \d{1,2}$/)).toBeVisible()

  await page.locator('input[type=file]').setInputFiles(await file.path())
  await expect(page.getByRole('status')).toHaveText('Imported: 0 added, 0 updated, 0 removed, 0 unchanged.')
})

test('habits: add, tick today offline, it survives a reload, then delete asks first (F9, core rule 4)', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await startAsNewUser(page)
  await context.setOffline(true)

  await page.getByLabel('Habit').fill('Gym')
  await page.getByRole('button', { name: 'Add Habit', exact: true }).click() // a habit has a start date and no end date (user, 2026-12-26)
  await expect(page.getByRole('status')).toHaveText('Habit saved.')
  await page.getByRole('button', { name: 'Add Habit', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Enter a name for the habit.')

  const today = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  // click(), not check(): the box follows the saved state a moment after the tap, and check() reads it at once. The status message that follows is the wait.
  await page.getByLabel(`Gym ${today}`).click()
  await expect(page.getByRole('status')).toHaveText(`Ticked ${today}.`)
  await expect(page.getByLabel(`Gym ${today}`)).toBeChecked()
  await page.reload()
  await expect(page.getByLabel(`Gym ${today}`)).toBeChecked()

  page.once('dialog', (dialog) => {
    expect(dialog.message()).toBe('Confirm delete?')
    dialog.dismiss()
  })
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('row', { name: /Gym/ })).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('status')).toHaveText('Habit deleted.')
  await expect(page.getByRole('row', { name: /Gym/ })).toHaveCount(0)
})

test('money: save an expense and an income offline, a bad amount gets its own message, totals add up (F8, D32, D38)', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await startAsNewUser(page)
  await context.setOffline(true)
  await page.getByRole('navigation').getByRole('button', { name: 'Money' }).click()

  await page.getByLabel('Amount (BDT)').fill('1,000')
  await page.getByRole('button', { name: 'Expense', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Type digits only, with no commas.')

  await page.getByLabel('Amount (BDT)').fill('100.50')
  await page.getByLabel('Description').fill('lunch')
  await page.getByLabel('Category', { exact: true }).selectOption('food')
  await page.getByRole('button', { name: 'Expense', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Expense saved.')

  await page.getByLabel('Amount (BDT)').fill('300')
  await page.getByRole('button', { name: 'Income', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Income saved.')
  const figure = (kind) => page.locator('.money-totals .card').filter({ hasText: kind }).locator('.figure')
  await expect(figure('Income')).toHaveText('BDT 300')
  await expect(figure('Expense')).toHaveText('BDT 100.50')

  await page.reload()
  await page.getByRole('navigation').getByRole('button', { name: 'Money' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: /food · lunch.*Expense.*BDT 100\.50/ })).toBeVisible()

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('listitem').filter({ hasText: 'lunch' }).getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('status')).toHaveText('Entry deleted.')
  await expect(figure('Income')).toHaveText('BDT 300')
  await expect(figure('Expense')).toHaveText('BDT 0')
})

test('to-dos: each missing field gets its own message, a due to-do is reminded on open, ticking and delete work offline (F6, D22)', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00')) // at midnight the 00:00 to-do turns 24 hours old and is rightly not reminded
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await startAsNewUser(page)
  await context.setOffline(true)
  const nav = () => page.getByRole('navigation').getByRole('button', { name: 'To-dos' }).click()
  await nav()

  await page.getByRole('button', { name: 'Add To-Do', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Enter text for the to-do.')
  await page.getByLabel('Task', { exact: true }).fill('Pay rent')
  await page.getByRole('button', { name: 'Add To-Do', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Choose a date.')
  const today = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  await page.getByLabel('Date').fill(today)
  await page.getByRole('button', { name: 'Add To-Do', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Choose a time.')
  await page.getByLabel('Time').fill('00:00')
  await page.getByRole('button', { name: 'Add To-Do', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('To-do saved.')

  await page.reload()
  await expect(page.getByRole('status')).toHaveText('1 to-do is due.')
  await nav()
  await page.getByLabel('Done: Pay rent').click()
  await expect(page.getByRole('status')).toHaveText('To-do ticked.')
  await expect(page.getByLabel('Done: Pay rent')).toBeChecked()
  await page.reload()
  await expect(page.getByRole('status')).toHaveText('') // ticked, so no reminder
  await nav()
  await expect(page.getByLabel('Done: Pay rent')).toBeChecked()

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('status')).toHaveText('To-do deleted.')
  await expect(page.getByLabel('Done: Pay rent')).toHaveCount(0)
})

test('notes: a blank body is refused, search finds the title or the body, delete asks first, all offline (F7)', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await startAsNewUser(page)
  await context.setOffline(true)
  const nav = () => page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
  await nav()
  await expect(page.getByRole('heading', { name: 'Saved Notes · 0' })).toBeVisible()

  await page.getByRole('button', { name: 'Save Note', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Enter text for the note.')
  await page.getByLabel('Title').fill('Shopping')
  await page.getByLabel('Body (required)').fill('milk and eggs')
  await page.getByRole('button', { name: 'Save Note', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Note saved.')
  await page.getByLabel('Body (required)').fill('call the bank')
  await page.getByRole('button', { name: 'Save Note', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(2) // the second add has finished before the search starts

  // Wait for the expected note first, then check nothing else is listed: an old list is still on screen until the search result arrives.
  const items = page.getByRole('listitem')
  await page.getByLabel('Search').fill('SHOPPING')
  await expect(items.filter({ hasText: 'Shopping' })).toHaveCount(1)
  await expect(items).toHaveCount(1)
  await page.getByLabel('Search').fill('bank')
  await expect(items.filter({ hasText: 'call the bank' })).toHaveCount(1)
  await expect(items).toHaveCount(1)
  await page.getByLabel('Search').fill('zzz')
  await expect(page.getByText('No notes match your search.')).toBeVisible()
  await page.getByLabel('Search').fill('')

  await page.reload()
  await nav()
  await expect(page.getByRole('listitem')).toHaveCount(2)

  page.once('dialog', (dialog) => {
    expect(dialog.message()).toBe('Confirm delete?')
    dialog.dismiss()
  })
  await page.getByRole('listitem').filter({ hasText: 'bank' }).getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(2)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('listitem').filter({ hasText: 'bank' }).getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('status')).toHaveText('Note deleted.')
  await expect(page.getByRole('listitem')).toHaveCount(1)
})

test('dashboard: empty lists say so, then percentages, month totals, categories and a day list show, all offline (ROADMAP Task 8)', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await startAsNewUser(page)
  await context.setOffline(true)
  const nav = (name) => page.getByRole('navigation').getByRole('button', { name }).click()
  const today = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })

  await nav('Today')
  await expect(page.getByText('No habits yet.')).toBeVisible()
  await expect(page.getByText('No money entries this month.')).toBeVisible()

  await nav('Habits')
  await page.getByLabel('Habit').fill('Gym')
  await page.getByRole('button', { name: 'Add Habit', exact: true }).click()
  await page.getByLabel(`Gym ${today}`).click()
  await expect(page.getByRole('status')).toHaveText(`Ticked ${today}.`)
  await expect(page.getByLabel(`Gym ${today}`)).toBeChecked()

  await nav('Money')
  await page.getByLabel('Amount (BDT)').fill('100.50')
  await page.getByLabel('Description').fill('lunch')
  await page.getByLabel('Category', { exact: true }).selectOption('food')
  await page.getByRole('button', { name: 'Expense', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Expense saved.')

  await nav('Today')
  await expect(page.getByText('Overall: 100%')).toBeVisible()
  await expect(page.getByText('Daily average: 100%')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Gym: 100%' })).toBeVisible()
  await expect(page.getByText('Month: Income: BDT 0. Expense: BDT 100.50.')).toBeVisible()
  // The four cards (user, 2026-12-26): habits ticked today, this month's income and expense, pending to-dos, notes.
  const cards = page.locator('.cards')
  await expect(cards.getByText('1 / 1')).toBeVisible()
  await expect(cards.getByText('Income BDT 0')).toBeVisible()
  await expect(cards.getByText('Expense BDT 100.50')).toBeVisible()
  await page.getByRole('button', { name: `Show Entries ${today}`, exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'expense BDT 100.50 food lunch' })).toBeVisible()

  // Charts (user, 2026-12-13; spending is a row of bars since 2026-12-26): a tap on a bar says its amount, the view buttons switch, an empty range says so.
  const pie = page.getByRole('img', { name: 'Spending by category in BDT' })
  await expect(pie).toBeVisible()
  await expect(page.getByRole('img', { name: 'Habit percentage per bar' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Income and expense in BDT per bar' })).toBeVisible()
  await pie.click({ position: { x: 120, y: 128 } }) // inside the one bar, which starts at the left axis
  await expect(page.locator('p').filter({ hasText: /^food: BDT 100\.50$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Yearly', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Yearly', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Daily', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await expect(pie).toBeVisible()
  await page.getByRole('button', { name: 'Monthly', exact: true }).click()
  await page.getByRole('button', { name: 'Previous', exact: true }).click() // last year: nothing saved
  await expect(page.getByText('No data to chart yet.')).toBeVisible()
  await expect(page.getByText('No money entries to chart in this range.')).toBeVisible()
  await expect(page.getByText('No spending in this range.')).toBeVisible()
})

const HINT = 'Android asks twice. Tap Allow both times.'

test('desktop: the Android folder hint is not shown (user, 2026-12-13: Android only)', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('button', { name: 'Get Started', exact: true })).toBeVisible()
  await expect(page.getByText(HINT)).toHaveCount(0)
  await startAsNewUser(page)
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.getByText(HINT)).toHaveCount(0)
})

test.describe('on Android', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 12; Infinix X663) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36' })

  test('the hint shows on the Welcome step and in Settings', async ({ page }) => {
    await page.goto('./')
    await expect(page.getByText(HINT)).toBeVisible()
    await startAsNewUser(page)
    await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByText(HINT)).toBeVisible()
  })
})

// D67: duplicates already on the device (for example from an older backup) are joined when the app opens.
test('two habits that differ only in capitals are joined when the app opens, with a message (D67)', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('tessora')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const idb = open.result
          const tx = idb.transaction('habits', 'readwrite')
          const row = (id, name, day, start) => ({ id, name, start_date: start, created_at: `${day}T10:00:00.000Z`, updated_at: `${day}T10:00:00.000Z`, deleted_at: null })
          tx.objectStore('habits').put(row('a-first', 'Walk', '2026-12-01', '2026-01-01'))
          tx.objectStore('habits').put(row('b-second', 'walk', '2026-12-02', '2025-06-01'))
          tx.oncomplete = () => { idb.close(); resolve() }
          tx.onerror = () => reject(tx.error)
        }
      }),
  )
  await page.reload()
  // D70 as changed (user, 2026-12-26): the kept habit takes the earlier start date, and the message says so (one message, joined text first).
  await expect(page.getByText('Joined 1 item with the same name. Walk now starts on 2025-06-01. You can edit its start date.')).toBeVisible()
  // One habit row is left: its first-day box exists once, under the older spelling "Walk".
  await expect(page.getByLabel(/^Walk \d{4}-\d{2}-01$/)).toHaveCount(1)
  await expect(page.getByLabel(/^walk \d{4}-\d{2}-01$/)).toHaveCount(0)
})

// User, 2026-12-26: Edit opens a floating box (a modal dialog), not a form further down the page. Closing it with unsaved
// changes asks "Discard changes?"; closing it with none does not.
test('notes: Edit opens a floating box, an untouched close is silent, a changed close asks Discard changes?', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
  await page.getByLabel('Body (required)').fill('milk and eggs')
  await page.getByRole('button', { name: 'Save Note', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Note saved.')

  const asked = []
  page.on('dialog', (d) => { asked.push(d.message()); d.dismiss() })
  const box = page.getByRole('dialog')

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(box).toBeVisible()
  await expect(box.getByRole('button', { name: 'Save Changes' })).toBeVisible()
  await box.click({ position: { x: 4, y: 4 } }) // the edge of the box is part of the box, not the backdrop
  await expect(box).toBeVisible()
  expect(asked).toEqual([])
  await page.keyboard.press('Escape')
  await expect(box).toHaveCount(0)
  expect(asked).toEqual([]) // nothing was changed, so nothing was asked

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await box.getByLabel('Body (required)').fill('milk, eggs and bread')
  await page.keyboard.press('Escape')
  await expect.poll(() => asked).toEqual(['Discard changes?'])
  await expect(box).toBeVisible() // the question was dismissed, so the box stays and keeps the typed text
  await expect(box.getByLabel('Body (required)')).toHaveValue('milk, eggs and bread')

  page.removeAllListeners('dialog')
  page.once('dialog', (d) => d.accept())
  await box.getByRole('button', { name: 'Cancel' }).click()
  await expect(box).toHaveCount(0)
  await expect(page.getByText('milk and eggs')).toBeVisible() // the discarded text was not saved

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await box.getByLabel('Body (required)').fill('milk, eggs and bread')
  await box.getByRole('button', { name: 'Save Changes' }).click()
  await expect(box).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('Note updated.')
  await expect(page.getByText('milk, eggs and bread')).toBeVisible()
})

// User, 2026-12-26: the grid starts at the habit's start date. Earlier days in its first month have no box, and earlier months do not list it.
test('habits: the grid starts at the start date, and an earlier month says no habit is listed', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByLabel('Habit').fill('Gym')
  await page.getByRole('button', { name: 'Add Habit', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Habit saved.')
  const today = await page.evaluate(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const firstOfMonth = `${today.slice(0, 8)}01`
  await expect(page.getByLabel(`Gym ${today}`)).toHaveCount(1)
  await expect(page.getByLabel(`Gym ${firstOfMonth}`)).toHaveCount(today === firstOfMonth ? 1 : 0)
  await page.getByRole('button', { name: 'Previous Month' }).click()
  await expect(page.getByText('No habits in this month.')).toBeVisible()
  await expect(page.getByRole('rowheader', { name: 'Gym' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Next Month' }).click()
  await expect(page.getByLabel(`Gym ${today}`)).toHaveCount(1)
})

// User, 2026-12-13 (changed 2026-12-26: no end date): an edit that clears the start date is not saved, shows a message, and the date stays as it was.
// Written after the behaviour existed (the controller already refused it), so it was not red first.
test('habits: clearing the start date in Edit is refused with a message and the date stays as it was', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByLabel('Habit').fill('Gym')
  await page.getByRole('button', { name: 'Add Habit', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Habit saved.')

  const editForm = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save Changes' }) })
  for (const [label, message] of [['Start', 'Choose a start date for the habit.']]) {
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    const field = editForm.getByLabel(label, { exact: true })
    const before = await field.inputValue()
    expect(before).not.toBe('')
    await field.fill('')
    await editForm.getByRole('button', { name: 'Save Changes' }).click()
    await expect(page.getByRole('status')).toHaveText(message)
    await expect(page.getByRole('dialog')).toContainText(message) // the box repeats it, because the box covers the status bar
    page.once('dialog', (d) => d.accept()) // the cleared field is an unsaved change, so closing asks Discard changes?
    await editForm.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    await expect(editForm.getByLabel(label, { exact: true })).toHaveValue(before) // unchanged
    await editForm.getByRole('button', { name: 'Cancel' }).click()
  }
})

// D72 (user, 2026-12-23): a backup with some bad rows can be restored, only when the user asks.
const RECOVER_CONFIRM = 'Some of this file is damaged. Tessora can restore the entries that are fine and will skip the rest. Continue?'
const damagedBackup = () => {
  const note = (n, extra = {}) => ({ id: `n${n}`, created_at: `2026-12-0${n}T08:00:00.000Z`, updated_at: `2026-12-0${n}T08:00:00.000Z`, deleted_at: null, title: `Note ${n}`, body: `body ${n}`, ...extra })
  return JSON.stringify({
    app: 'tessora', schema_version: 1, exported_at: '2026-12-10T08:00:00.000Z', settings: { country: null, currency: null },
    data: { tasks: [], notes: [note(1), note(2, { body: 7 })], money: [], categories: [], habits: [], habit_logs: [] },
  })
}

test('Import File: a file with a bad row can be restored after a confirm, or refused on Cancel (D72)', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  const file = { name: 'damaged.json', mimeType: 'application/json', buffer: Buffer.from(damagedBackup()) }

  const cancelled = new Promise((resolve) => page.once('dialog', (d) => { resolve(d.message()); d.dismiss() }))
  await page.locator('input[type=file]').setInputFiles(file)
  expect(await cancelled).toBe(RECOVER_CONFIRM)
  await expect(page.getByRole('status')).toHaveText('This file has an invalid entry, so nothing was imported.')

  page.once('dialog', (d) => d.accept())
  await page.locator('input[type=file]').setInputFiles({ ...file, name: 'damaged2.json' })
  await expect(page.getByRole('status')).toHaveText('Restored 1 entry. Skipped 1 damaged entry.')
  await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
  await expect(page.getByText('body 1')).toBeVisible()
})

test('Import File: a file that is not JSON is refused and recovery is not offered (D72)', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  page.on('dialog', () => { throw new Error('no confirm expected') })
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{half a file') })
  await expect(page.getByRole('status')).toHaveText('This file could not be read.')
})

// A real folder handle can be stored, so the browser's private file system stands in for a folder the user picked.
async function pickPrivateFolder(page, files) {
  await page.evaluate(async (files) => {
    const root = await navigator.storage.getDirectory()
    for await (const name of root.keys()) await root.removeEntry(name, { recursive: true })
    for (const [name, text] of Object.entries(files)) {
      const out = await (await root.getFileHandle(name, { create: true })).createWritable()
      await out.write(text)
      await out.close()
    }
    window.showDirectoryPicker = async () => root
  }, files)
}

test('Existing User with a damaged folder file: cancel keeps the damaged message, Settings offers the restore later (D52, D69, D72)', async ({ page }) => {
  await page.goto('./')
  await pickPrivateFolder(page, { 'tessora-backup.json': damagedBackup() })
  const asked = new Promise((resolve) => page.once('dialog', (d) => { resolve(d.message()); d.dismiss() }))
  await page.getByRole('button', { name: 'Choose Folder' }).click()
  expect(await asked).toBe(RECOVER_CONFIRM)
  await expect(page.getByRole('status')).toContainText('The backup file is damaged.')
  await page.getByLabel('Where are you from?').selectOption({ label: 'Bangladesh (BDT)' }) // an empty app asks for the country once (F21)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Habits', level: 2, exact: true })).toBeVisible()

  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Restore Readable Entries' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'Restored 1 entry. Skipped 1 damaged entry. The damaged file was kept as tessora-backup-damaged.json.',
  )
  await expect(page.getByRole('button', { name: 'Restore Readable Entries' })).toHaveCount(0)
  await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
  await expect(page.getByText('body 1')).toBeVisible()
})

test('Existing User with a damaged folder file: accepting the confirm restores at once (D72)', async ({ page }) => {
  await page.goto('./')
  await pickPrivateFolder(page, { 'tessora-backup.json': damagedBackup() })
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Choose Folder' }).click()
  await expect(page.getByRole('status')).toHaveText(
    'Restored 1 entry. Skipped 1 damaged entry. The damaged file was kept as tessora-backup-damaged.json.',
  )
})

test('Choose Folder in Settings: a damaged file there gets the same confirm (D72)', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await pickPrivateFolder(page, { 'tessora-backup.json': damagedBackup() })
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Choose Folder' }).click()
  await expect(page.getByRole('status')).toContainText('Restored 1 entry. Skipped 1 damaged entry.')
})

// Phone finding, 2026-12-23: after the folder permission lapses (D57) Restore showed only a message with no way to act on it.
test('Settings: restoring when the folder permission has lapsed shows Reconnect Folder (D57, D72)', async ({ page }) => {
  await page.goto('./')
  await pickPrivateFolder(page, { 'tessora-backup.json': damagedBackup() })
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: 'Choose Folder' }).click()
  await page.getByLabel('Where are you from?').selectOption({ label: 'Bangladesh (BDT)' })
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('button', { name: 'Restore Readable Entries' })).toBeVisible()
  // Let the automatic backup finish first (it runs 2 seconds after a change), or it would notice the lapse by itself.
  await expect.poll(() => page.evaluate(() => new Promise((resolve) => {
    const o = indexedDB.open('tessora'); o.onsuccess = () => { const q = o.result.transaction('meta').objectStore('meta').get('backup_pending'); q.onsuccess = () => resolve(q.result?.value ?? null) }
  })), { timeout: 10000 }).toBeNull()
  await page.evaluate(() => { FileSystemDirectoryHandle.prototype.queryPermission = async () => 'prompt' })
  await expect(page.getByRole('button', { name: 'Reconnect Folder' })).toHaveCount(0) // nothing has noticed the lapse yet
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Restore Readable Entries' }).click()
  await expect(page.getByRole('status')).toHaveText('Reconnect the folder to keep saving backups.')
  await expect(page.getByRole('button', { name: 'Reconnect Folder' })).toBeVisible()
})

// D74 (user, 2026-12-24): a real browser answers an ifAvailable lock request with null when another tab holds the lock.
test('Restore a Copy says another tab is saving while another tab holds the backup lock (D74)', async ({ context, page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  const other = await context.newPage()
  await other.goto('./')
  // Held until this tab closes; resolves once the lock is granted. The app's own automatic save may still be queued behind it, which must not matter.
  await other.evaluate(() => new Promise((granted) => navigator.locks.request('tessora-backup', () => (granted(), new Promise(() => {})))))
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('button', { name: /^Restore [A-Z]/ }).first().click()
  await expect(page.getByRole('status')).toHaveText('Another Tessora tab is saving. Try again in a moment.')
})

// D74 (user, 2026-12-24): the own-id check rests on a real browser listing every lock of one tab under one id, and another tab under a different one.
test('a real browser lists the locks of one tab under one client id and another tab under another (D74)', async ({ context, page }) => {
  await page.goto('./')
  const idOf = (tab, name) =>
    tab.evaluate(
      (lockName) => navigator.locks.request(lockName, async () => (await navigator.locks.query()).held.find((lock) => lock.name === lockName)?.clientId ?? null),
      name
    )
  const first = await idOf(page, 'probe-one')
  const second = await idOf(page, 'tessora-backup')
  expect(first).toBeTruthy()
  expect(second).toBe(first)
  const other = await context.newPage()
  await other.goto('./')
  const theirs = await idOf(other, 'probe-one')
  expect(theirs).toBeTruthy()
  expect(theirs).not.toBe(first)
})

// User, 2026-12-27 (D77): a cancelled delete says so on every screen that has Delete.
test('a cancelled delete says "Delete cancelled." on Habits, Money, To-dos and Notes, and nothing is deleted', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  const nav = page.getByRole('navigation')
  page.on('dialog', (d) => d.dismiss())

  await page.getByLabel('Habit', { exact: true }).fill('Walk')
  await page.getByRole('button', { name: 'Add Habit' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Delete cancelled.')
  await expect(page.getByText('Walk', { exact: true })).toBeVisible()

  await nav.getByRole('button', { name: 'Money' }).click()
  await page.getByLabel('Amount (BDT)').fill('50')
  await page.getByRole('button', { name: 'Expense', exact: true }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Delete cancelled.')
  await expect(page.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(1)

  await nav.getByRole('button', { name: 'To-dos' }).click()
  await page.getByLabel('Task', { exact: true }).fill('Pay rent')
  await page.getByLabel('Date').fill('2026-12-30')
  await page.getByLabel('Time').fill('09:00')
  await page.getByRole('button', { name: 'Add To-Do' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Delete cancelled.')
  await expect(page.getByText('Pay rent')).toBeVisible()

  await nav.getByRole('button', { name: 'Notes' }).click()
  await page.getByLabel('Body (required)').fill('milk')
  await page.getByRole('button', { name: 'Save Note', exact: true }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Delete cancelled.')
  await expect(page.getByText('milk')).toBeVisible()
})

// User, 2026-12-27 (D77): a message clears only when the user taps a tab or the gear.
test('a message stays through saves and clears on a tab tap or the gear', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await expect(page.getByRole('status')).toHaveText('Country set to Bangladesh. New entries use BDT.') // the Welcome message survives the step to Habits
  await page.getByLabel('Habit', { exact: true }).fill('Walk')
  await page.getByRole('button', { name: 'Add Habit' }).click()
  await expect(page.getByRole('status')).toHaveText('Habit saved.')
  await page.getByRole('navigation').getByRole('button', { name: 'Money' }).click()
  await expect(page.getByRole('status')).toHaveText('')
  await page.getByLabel('Amount (BDT)').fill('50')
  await page.getByRole('button', { name: 'Expense', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Expense saved.')
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('status')).toHaveText('')
})

// User, 2026-12-27 (D77): the edit box focuses itself, so a phone does not raise the keyboard over Save.
test('the edit box focuses the box itself, not its first field, and its Save button can be reached', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
  await page.getByLabel('Body (required)').fill('milk')
  await page.getByRole('button', { name: 'Save Note', exact: true }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const box = page.getByRole('dialog')
  await expect(box).toBeVisible()
  expect(await page.evaluate(() => document.activeElement.tagName)).toBe('DIALOG')
  await expect(box.getByRole('button', { name: 'Save Changes' })).toBeInViewport()
})

// User, 2026-12-27 (D79 Q1): a phone keyboard shrinks the visible area, so the open edit box fits inside it and scrolls, and Save stays reachable.
// The test stubs window.visualViewport, which is what Chrome on Android changes when the keyboard opens (headless Chromium has no keyboard).
const stubKeyboard = (page) =>
  page.addInitScript(() => {
    const vv = new EventTarget()
    Object.assign(vv, { height: window.innerHeight, width: window.innerWidth, offsetTop: 0, offsetLeft: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    window.__keyboard = (height, offsetTop) => {
      vv.height = height
      vv.offsetTop = offsetTop
      vv.dispatchEvent(new Event('resize'))
    }
  })
test('the edit box fits the visible area when a keyboard shrinks it, and Save Changes can be scrolled into that area', async ({ page }) => {
  await stubKeyboard(page)
  await page.setViewportSize({ width: 390, height: 707 })
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
  await page.getByLabel('Body (required)').fill('milk')
  await page.getByRole('button', { name: 'Save Note', exact: true }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const box = page.getByRole('dialog')
  await expect(box).toBeVisible()
  const normalHeight = (await box.boundingBox()).height
  for (const offsetTop of [0, 120]) {
    await page.evaluate(([h, top]) => window.__keyboard(h, top), [340, offsetTop])
    await expect.poll(async () => (await box.boundingBox()).height, `box shrinks with the visible area (offset ${offsetTop})`).toBeLessThanOrEqual(340)
    const rect = await box.boundingBox()
    expect(rect.y, `box starts inside the visible area (offset ${offsetTop})`).toBeGreaterThanOrEqual(offsetTop - 0.5)
    expect(rect.y + rect.height, `box ends inside the visible area (offset ${offsetTop})`).toBeLessThanOrEqual(offsetTop + 340 + 0.5)
    const save = box.getByRole('button', { name: 'Save Changes' })
    await save.scrollIntoViewIfNeeded()
    const at = await save.boundingBox()
    expect(at.y, `Save Changes is above the keyboard (offset ${offsetTop})`).toBeGreaterThanOrEqual(offsetTop - 0.5)
    expect(at.y + at.height, `Save Changes is above the keyboard (offset ${offsetTop})`).toBeLessThanOrEqual(offsetTop + 340 + 0.5)
  }
  await page.evaluate(() => window.__keyboard(window.innerHeight, 0)) // the keyboard closes: the box returns to its normal size
  await expect.poll(async () => (await box.boundingBox()).height, 'box returns to its normal height').toBeCloseTo(normalHeight, 0)
})

// D79, D95: Chrome on Android ends the keyboard's unfinished word when a button takes the focus, and scrolls the box back to the text field.
// Save then moved from under the finger and the tap did nothing. The test does that scroll itself, because headless Chromium has no phone keyboard.
test('after typing and scrolling the edit box, one tap on Save Changes saves', async ({ page }) => {
  await stubKeyboard(page)
  await page.setViewportSize({ width: 360, height: 707 })
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'To-dos' }).click()
  await page.getByLabel('Task', { exact: true }).fill('Pay the bill')
  await page.getByLabel('Due Date').fill('2027-01-05')
  await page.getByLabel('Due Time').fill('10:00')
  await page.getByRole('button', { name: 'Add To-Do' }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const box = page.getByRole('dialog')
  await expect(box).toBeVisible()
  await page.evaluate(() => window.__keyboard(340, 0))
  await expect.poll(async () => (await box.boundingBox()).height).toBeLessThanOrEqual(340)
  await box.getByLabel('Task', { exact: true }).fill('Pay the bill now')
  await box.evaluate((el) => {
    el.querySelector('input').addEventListener('blur', () => { el.scrollTop = 0 })
    el.scrollTop = el.scrollHeight
  })
  const save = await box.getByRole('button', { name: 'Save Changes' }).boundingBox()
  await page.mouse.click(save.x + save.width / 2, save.y + save.height / 2)
  await expect(page.getByRole('status')).toHaveText('To-do updated.')
  await expect(box).toHaveCount(0)
})

// D79, D95: the to-do edit box is taller than the space above a phone keyboard, so Save Changes stays at the bottom of the box without scrolling.
test('Save Changes stays in view in the to-do edit box while a keyboard is open, and hides no focused field', async ({ page }) => {
  await stubKeyboard(page)
  await page.setViewportSize({ width: 360, height: 707 })
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'To-dos' }).click()
  await page.getByLabel('Task', { exact: true }).fill('Pay the bill')
  await page.getByLabel('Due Date').fill('2027-01-05')
  await page.getByLabel('Due Time').fill('10:00')
  await page.getByRole('button', { name: 'Add To-Do' }).click()
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const box = page.getByRole('dialog')
  await expect(box).toBeVisible() // the box listens for the keyboard only once it is open
  await page.evaluate(() => window.__keyboard(340, 0))
  await expect.poll(async () => (await box.boundingBox()).height).toBeLessThanOrEqual(340)
  const save = box.getByRole('button', { name: 'Save Changes' })
  await expect(save).toBeInViewport({ ratio: 1 })
  for (const label of ['Task', 'Due Date', 'Due Time']) {
    const field = box.getByLabel(label, { exact: true })
    await field.focus()
    const [f, s] = [await field.boundingBox(), await save.boundingBox()]
    expect(s.y + s.height, `Save Changes above the keyboard with ${label} focused`).toBeLessThanOrEqual(340)
    expect(f.y + f.height, `${label} is not behind Save Changes`).toBeLessThanOrEqual(s.y)
  }
})

// User, 2026-12-27 (D77): the 7-day strip on Today was cut off at the edge of its card on a 360 px phone. Each day must sit inside the card.
// User, 2026-12-27 (D79, mockup 02): below 900 px the Habits stat card shows the count and today's dot only; the 7 days live on the Daily Habits card. From 900 px the strip fits its card.
test('the Habits stat card shows only the count and today\'s dot below 900 px, and the 7-day strip fits its card from 900 px', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  await expect(page.locator('.cards .card').first()).toBeVisible()
  for (const width of [320, 360, 390, 412, 600, 899, 900, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const r = await page.evaluate(() => {
      const card = document.querySelector('.cards .card')
      const box = card.getBoundingClientRect()
      const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'
      const strip = card.querySelector('.dots')
      const dot = card.querySelector('.today-dot')
      const days = [...strip.querySelectorAll('.dot-day')].filter(visible).map((d) => d.getBoundingClientRect())
      return {
        stripShown: visible(strip),
        dotShown: visible(dot),
        dayCount: days.length,
        overCard: days.filter((d) => d.right > box.right - 0.5 || d.left < box.left).length,
        scrolls: strip.scrollWidth - strip.clientWidth,
        page: document.documentElement.scrollWidth - innerWidth,
      }
    })
    const phone = width < 900
    expect(r.stripShown, `strip shown at ${width}`).toBe(!phone)
    expect(r.dotShown, `today's dot shown at ${width}`).toBe(phone)
    expect(r.dayCount, `visible day cells at ${width}`).toBe(phone ? 0 : 7)
    expect(r.overCard, `every day sits inside its card at ${width}`).toBe(0)
    expect(r.scrolls, `the strip does not overflow itself at ${width}`).toBeLessThanOrEqual(0)
    expect(r.page, `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
  }
})

// User, 2026-12-27 (D78, D79, mockup 02): the Daily Habits card has the four starter chips, then one row per started habit with the last 7 days, and a day can be ticked there.
test('Today Daily Habits: a starter chip adds the habit, today can be ticked and unticked there, days before the start cannot', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  const card = page.locator('.daily-card')
  await expect(card.getByRole('heading', { name: 'Daily Habits' })).toBeVisible()
  for (const name of ['Morning Hydration', 'Read 20 Pages', '15m Walk', 'No Late Screens']) await expect(card.getByRole('button', { name })).toBeVisible()
  // Mockup 02, user 2026-12-27: with no habits the card draws the 7 days over 7 empty boxes (decorative, not ticks) and the line below. D79: the days are the last 7 ending today, not a fixed week.
  const emptyDays = await card.locator('.daily-head .daily-cell').allTextContents()
  expect(emptyDays).toHaveLength(7)
  await expect(card.locator('.daily-empty-box')).toHaveCount(7)
  await expect(card.getByRole('checkbox')).toHaveCount(0)
  await expect(card.getByText('Start with one gentle daily ritual', { exact: true })).toBeVisible()
  await card.getByRole('button', { name: 'Morning Hydration' }).click()
  await expect(page.getByRole('status')).toHaveText('Habit saved.')
  await expect(card.locator('.daily-empty-box')).toHaveCount(0)
  await expect(card.getByText('Start with one gentle daily ritual')).toHaveCount(0)
  expect(await card.locator('.daily-head .daily-cell').allTextContents()).toEqual(emptyDays) // the same header with or without rows
  await expect(card.getByRole('button', { name: 'Morning Hydration' })).toHaveCount(0) // D78: the chip hides once the habit exists
  await expect(card.getByRole('button', { name: 'Read 20 Pages' })).toBeVisible()
  await expect(card.locator('.daily-row')).toHaveCount(1)
  await expect(card.locator('.daily-row .daily-cell')).toHaveCount(7)
  await expect(card.getByRole('checkbox')).toHaveCount(1) // started today: the 6 days before the start have no box, as on the Habits grid
  await expect(page.locator('.cards .card').first().locator('.figure')).toHaveText('0 / 1')
  await card.getByRole('checkbox').click()
  await expect(page.getByRole('status')).toHaveText(/^Ticked \d{4}-\d{2}-\d{2}\.$/)
  await expect(card.getByRole('checkbox')).toBeChecked()
  await expect(page.locator('.cards .card').first().locator('.figure')).toHaveText('1 / 1')
  await card.getByRole('checkbox').click()
  await expect(page.getByRole('status')).toHaveText(/^Unticked \d{4}-\d{2}-\d{2}\.$/)
  await expect(card.getByRole('checkbox')).not.toBeChecked()
  await expect(page.locator('.cards .card').first().locator('.figure')).toHaveText('0 / 1')
})

test('Today Daily Habits: nothing sticks out at phone and desktop widths, even with a long habit name', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  const card = page.locator('.daily-card')
  const fits = async (state) => {
    for (const width of [320, 360, 390, 412, 900, 1024, 1100, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      const r = await page.evaluate(() => {
        const c = document.querySelector('.daily-card').getBoundingClientRect()
        const out = [...document.querySelectorAll('.daily-card *')].filter((e) => e.getClientRects().length > 0 && (e.getBoundingClientRect().right > c.right + 0.5 || e.getBoundingClientRect().left < c.left - 0.5)).length
        return { out, page: document.documentElement.scrollWidth - innerWidth }
      })
      expect(r.out, `nothing leaves the card at ${width}, ${state}`).toBe(0)
      expect(r.page, `no sideways scroll at ${width}, ${state}`).toBeLessThanOrEqual(0)
    }
  }
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  await expect(card.locator('.daily-empty-box')).toHaveCount(7)
  await fits('empty card')
  await page.getByRole('navigation').getByRole('button', { name: 'Habits' }).click()
  await page.getByLabel('Habit', { exact: true }).fill('A very long habit name that keeps going and going past the edge')
  await page.getByRole('button', { name: 'Add Habit' }).click()
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  await expect(card.locator('.daily-row')).toHaveCount(1)
  await fits('long habit name')
})

// User, 2026-12-27 (D80, mockup 02): Money Snapshot shows this month's Income and Expense per currency as text and two bars, and a button while no money entry exists at all.
test('Today Money Snapshot: the button while empty, then the month totals with two bars, and the month with no entries still shows zero', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  const nav = page.getByRole('navigation')
  await nav.getByRole('button', { name: 'Today' }).click()
  const card = page.locator('.money-card')
  await expect(card.getByRole('heading', { name: 'Money Snapshot' })).toBeVisible()
  await expect(card.getByRole('button', { name: 'Log First Transaction' })).toBeVisible()
  await card.getByRole('button', { name: 'Log First Transaction' }).click()
  await expect(page.getByLabel('Amount (BDT)')).toBeVisible() // the Money form
  // An entry in an earlier month only: the button is gone (an entry exists) and this month shows zero over empty bars.
  const d = new Date()
  const last = new Date(d.getFullYear(), d.getMonth() - 1, 15)
  const lastDay = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-15`
  await page.getByLabel('Amount (BDT)').fill('50')
  await page.getByLabel('Date').fill(lastDay)
  await page.getByRole('button', { name: 'Income', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Income saved.')
  await nav.getByRole('button', { name: 'Today' }).click()
  await expect(card.getByText('Income BDT 0', { exact: true })).toBeVisible() // first, so the card is loaded before the button's absence means anything
  await expect(card.getByRole('button', { name: 'Log First Transaction' })).toHaveCount(0)
  await expect(card.getByText('Expense BDT 0', { exact: true })).toBeVisible()
  expect(await card.locator('.bar-fill').evaluateAll((els) => els.map((e) => e.style.width))).toEqual(['0%', '0%'])
  // An entry this month: the text and the bars follow it, the larger side is the full bar.
  await nav.getByRole('button', { name: 'Money' }).click()
  await page.getByLabel('Amount (BDT)').fill('200')
  await page.getByLabel('Date').fill(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
  await page.getByRole('button', { name: 'Income', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Income saved.')
  await page.getByLabel('Amount (BDT)').fill('50')
  await page.getByRole('button', { name: 'Expense', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Expense saved.')
  await nav.getByRole('button', { name: 'Today' }).click()
  await expect(card.getByText('Income BDT 200', { exact: true })).toBeVisible()
  await expect(card.getByText('Expense BDT 50', { exact: true })).toBeVisible()
  expect(await card.locator('.bar-fill').evaluateAll((els) => els.map((e) => e.style.width))).toEqual(['100%', '25%'])
  await expect(card.locator('.bar').first()).toHaveAttribute('aria-hidden', 'true')
  await expect(card.getByText('this month')).toHaveCount(0) // user, 2026-12-27: no period label on the card
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.locator('main').innerText(), `no balance, net, savings or ৳ with figures showing at ${width}`).not.toMatch(/Balance|\bNet\b|Savings|৳/)
  }
})

// User, 2026-12-27 (D80, D38): two currencies get two separate Income and Expense pairs, never added together, each bar scaled within its own currency.
test('Today Money Snapshot: two currencies show two separate pairs', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  const nav = page.getByRole('navigation')
  await nav.getByRole('button', { name: 'Money' }).click()
  await page.getByLabel('Amount (BDT)').fill('200')
  await page.getByRole('button', { name: 'Income', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Income saved.')
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  await page.getByLabel('Country / Default Currency').selectOption({ label: 'United States (USD)' })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await nav.getByRole('button', { name: 'Money' }).click()
  await page.getByLabel('Amount (USD)').fill('10')
  await page.getByRole('button', { name: 'Expense', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Expense saved.')
  await nav.getByRole('button', { name: 'Today' }).click()
  const card = page.locator('.money-card')
  await expect(card.locator('.money-rows')).toHaveCount(2)
  for (const text of ['Income BDT 200', 'Expense BDT 0', 'Income USD 0', 'Expense USD 10']) await expect(card.getByText(text, { exact: true })).toBeVisible()
  expect(await card.locator('.bar-fill').evaluateAll((els) => els.map((e) => e.style.width))).toEqual(['100%', '0%', '0%', '100%'])
})

// D60 and D13: the mockup's Net Balance, Savings and the taka symbol are not built. This guards the spec; it passes before the card exists.
test('Today never shows a balance, net or savings figure or the taka symbol', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
    await expect(page.locator('.money-card')).toBeVisible() // read the page only after the card is there, or the check would read nothing
    const text = await page.locator('main').innerText()
    expect(text, `no balance, net, savings or ৳ at ${width}`).not.toMatch(/Balance|\bNet\b|Savings|৳/)
  }
})

// User, 2026-12-27 (D80): the Daily Habits and Money Snapshot cards sit side by side from 1100 px and stack below it.
test('Today: Daily Habits and Money Snapshot sit side by side from 1100 px and stack below, without overflow', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  await expect(page.locator('.money-card')).toBeVisible() // the cards load after the tap; measure only once both are there
  await expect(page.locator('.daily-card')).toBeVisible()
  const tops = () => page.evaluate(() => ['.daily-card', '.money-card'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top)))
  for (const [width, side] of [[390, false], [900, false], [1024, false], [1099, false], [1100, true], [1280, true]]) {
    await page.setViewportSize({ width, height: 800 })
    const [a, b] = await tops()
    expect(a === b, `side by side at ${width}`).toBe(side)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
    const out = await page.evaluate(() => {
      const c = document.querySelector('.money-card').getBoundingClientRect()
      return [...document.querySelectorAll('.money-card *')].filter((e) => e.getClientRects().length > 0 && (e.getBoundingClientRect().right > c.right + 0.5 || e.getBoundingClientRect().left < c.left - 0.5)).length
    })
    expect(out, `nothing leaves the Money Snapshot card at ${width}`).toBe(0)
  }
})

// User, 2026-12-27 (D77, mockup 01): Welcome is a Start Fresh card (country and Get Started) beside a Restore Data card.
test('welcome: Start Fresh asks for the country and Get Started needs one, with the offline pill and no overflow', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('.welcome-art')).toHaveCSS('stroke-width', '2px') // D77: the mockup's line weight; Preact ignores the camelCase spelling
  await expect(page.locator('.welcome-art > path').first()).toHaveCSS('stroke-dasharray', '3px, 5px')
  await expect(page.getByRole('heading', { name: 'Start Fresh' })).toBeVisible()
  const wide = page.viewportSize().width >= 900 // mockup 01: the phone view has the picture and the cards, no tagline lines
  for (const line of ['A quiet, local-first companion for your habits, money, to-dos, and notes.', 'No accounts. No cloud. No tracking. Everything stays privately on your device.']) {
    await expect(page.getByText(line)).toBeVisible({ visible: wide })
  }
  await expect(page.getByRole('banner').locator('.status-pill')).toBeVisible()
  await expect(page.getByRole('banner').locator('.status-pill')).toContainText('Offline')
  await expect(page.getByRole('button', { name: 'New User' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Get Started', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Choose a country from the list.')
  await expect(page.getByRole('heading', { name: 'Start Fresh' })).toBeVisible() // still on Welcome
  for (const width of [320, 360, 390, 412, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
    const outside = await page.evaluate(() => [...document.querySelectorAll('.welcome *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).length)
    expect(outside, `nothing sticks out at ${width}`).toBe(0)
  }
})

// User, 2026-12-28 (D79, D80, mockup 02): Today's Focus shows the first three of today's pending to-dos in numbered slots, adds a to-do for today, and a tick takes the item out.
test("Today's Focus: empty slots, a to-do added for today, each rejected case with its message, and a tick that moves the next one up", async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  const card = page.locator('.focus-card')
  await expect(card.getByRole('heading', { name: "Today's Focus" })).toBeVisible()
  const slots = card.locator('.focus-slot')
  await expect(slots).toHaveText(['Primary Focus', 'Secondary Task', 'Quick Errand'])
  await expect(card.getByRole('checkbox')).toHaveCount(0) // the empty slots are decorative, not controls
  const todo = card.getByLabel('To-do')
  const time = card.getByLabel('Time')
  await expect(todo).toHaveAttribute('placeholder', 'Add a task for today...')
  await card.getByRole('button', { name: 'Add To-Do' }).click() // nothing entered: the text is checked first
  await expect(page.getByRole('status')).toHaveText('Enter text for the to-do.')
  await todo.fill('Pay rent')
  await card.getByRole('button', { name: 'Add To-Do' }).click()
  await expect(page.getByRole('status')).toHaveText('Choose a time.')
  await expect(todo).toHaveValue('Pay rent') // a rejected add keeps what was typed
  for (const [name, at] of [['Pay rent', '09:00'], ['Call bank', '10:00'], ['Buy milk', '11:00'], ['Fourth job', '12:00']]) {
    await todo.fill(name)
    await time.fill(at)
    await card.getByRole('button', { name: 'Add To-Do' }).click()
    await expect(page.getByRole('status')).toHaveText('To-do saved.')
    await expect(todo).toHaveValue('')
  }
  await expect(slots).toHaveText(['Pay rent', 'Call bank', 'Buy milk']) // the 4th is saved but is not in Focus
  await expect(page.locator('.cards .card').filter({ hasText: 'To-dos' }).locator('.figure')).toHaveText('4') // the stat card counts all four
  await card.getByLabel('Done: Pay rent').click()
  await expect(page.getByRole('status')).toHaveText('To-do ticked.')
  await expect(slots).toHaveText(['Call bank', 'Buy milk', 'Fourth job']) // the 4th moves up
  await expect(card.getByLabel('Done: Pay rent')).toHaveCount(0)
  await expect(page.locator('.cards .card').filter({ hasText: 'To-dos' }).locator('.figure')).toHaveText('3')
  await page.getByRole('navigation').getByRole('button', { name: 'To-dos' }).click()
  await expect(page.getByText('Fourth job')).toBeVisible() // it was never lost: it is on To-dos
})

test("Today's Focus: nothing sticks out at phone and desktop widths", async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  const card = page.locator('.focus-card')
  await expect(card).toBeVisible()
  await card.getByLabel('To-do').fill('A very long to-do name that keeps going and going well past the edge of the card')
  await card.getByLabel('Time').fill('09:00')
  await card.getByRole('button', { name: 'Add To-Do' }).click()
  await expect(page.getByRole('status')).toHaveText('To-do saved.')
  for (const width of [320, 360, 390, 412, 900, 1024, 1100, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const r = await page.evaluate(() => {
      const c = document.querySelector('.focus-card').getBoundingClientRect()
      const out = [...document.querySelectorAll('.focus-card *')].filter((e) => e.getClientRects().length > 0 && (e.getBoundingClientRect().right > c.right + 0.5 || e.getBoundingClientRect().left < c.left - 0.5)).length
      return { out, page: document.documentElement.scrollWidth - innerWidth }
    })
    expect(r.out, `nothing leaves the card at ${width}`).toBe(0)
    expect(r.page, `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
  }
})

// User, 2026-12-29 (D78, D80, D82, mockup 02): the Quick Scratchpad saves what is typed as a note with no title, says why when it is empty, and asks before dropping its draft when Today is left (D101).
test('Quick Scratchpad: an empty save says why, a save makes a note with no title, and a draft is dropped when Today is left', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  const card = page.locator('.scratchpad-card')
  await expect(card.getByRole('heading', { name: 'Quick Scratchpad' })).toBeVisible()
  const box = card.getByLabel('Quick Scratchpad')
  await expect(box).toHaveAttribute('placeholder', 'What would make today feel complete?')
  const notesCard = page.locator('.cards .card').filter({ hasText: 'Notes' }).locator('.figure')
  await expect(notesCard).toHaveText('0')
  await card.getByRole('button', { name: 'Save to Notes' }).click()
  await expect(page.getByRole('status')).toHaveText('Enter text for the note.')
  await box.fill('   ')
  await card.getByRole('button', { name: 'Save to Notes' }).click()
  await expect(page.getByRole('status')).toHaveText('Enter text for the note.')
  await expect(box).toHaveValue('   ') // a rejected save keeps what was typed
  await box.fill('Call mum about Sunday')
  await card.getByRole('button', { name: 'Save to Notes' }).click()
  await expect(page.getByRole('status')).toHaveText('Note saved.')
  await expect(box).toHaveValue('')
  await expect(notesCard).toHaveText('1') // the stat card counts it at once
  await box.fill('A draft I never save')
  page.once('dialog', (d) => d.accept()) // D101: it asks "Discard changes?" first
  await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
  await expect(page.getByText('Call mum about Sunday')).toBeVisible()
  await expect(page.locator('li').filter({ hasText: 'Call mum about Sunday' }).locator('strong')).toHaveCount(0) // no title
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  await expect(page.locator('.scratchpad-card').getByLabel('Quick Scratchpad')).toHaveValue('') // the draft was dropped
})

test('Quick Scratchpad: nothing sticks out at phone and desktop widths, and it sits beside Today\'s Focus from 1100 px', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  const card = page.locator('.scratchpad-card')
  await expect(card).toBeVisible()
  await card.getByLabel('Quick Scratchpad').fill('A very long unbroken line ' + 'x'.repeat(200))
  for (const width of [320, 360, 390, 412, 900, 1024, 1100, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const r = await page.evaluate(() => {
      const c = document.querySelector('.scratchpad-card').getBoundingClientRect()
      const f = document.querySelector('.focus-card').getBoundingClientRect()
      const out = [...document.querySelectorAll('.scratchpad-card *')].filter((e) => e.getClientRects().length > 0 && (e.getBoundingClientRect().right > c.right + 0.5 || e.getBoundingClientRect().left < c.left - 0.5)).length
      return { out, page: document.documentElement.scrollWidth - innerWidth, sideBySide: Math.abs(c.top - f.top) < 2 && c.left > f.left }
    })
    expect(r.out, `nothing leaves the card at ${width}`).toBe(0)
    expect(r.page, `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
    expect(r.sideBySide, `beside Focus at ${width}`).toBe(width >= 1100)
  }
})

test('Today card headings are bold and dark (D84) in light and dark, and the stat-card labels stay small and grey', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme })
    await expect(page.locator('.today-grid .card h3')).toHaveCount(4) // the cards load a moment after the screen opens
    const r = await page.evaluate(() => {
      const probe = (token) => {
        const el = document.createElement('span')
        el.style.color = `var(${token})`
        document.body.append(el)
        const c = getComputedStyle(el).color
        el.remove()
        return c
      }
      const read = (selector) => [...document.querySelectorAll(selector)].map((h) => {
        const s = getComputedStyle(h)
        return { text: h.textContent.trim(), weight: s.fontWeight, size: s.fontSize, color: s.color }
      })
      return { content: read('.today-grid .card h3'), stat: read('.cards .card h3'), ink: probe('--ink'), ink2: probe('--ink-2') }
    })
    expect(r.content.map((h) => h.text), `the four Today cards in ${scheme}`).toEqual(['Daily Habits', 'Money Snapshot', "Today's Focus", 'Quick Scratchpad'])
    for (const h of r.content) {
      expect(h.weight, `${h.text} weight in ${scheme}`).toBe('600')
      expect(h.size, `${h.text} size in ${scheme}`).toBe('16px')
      expect(h.color, `${h.text} colour in ${scheme}`).toBe(r.ink)
    }
    for (const h of r.stat) {
      expect(h.weight, `${h.text} label weight in ${scheme}`).toBe('500')
      expect(h.size, `${h.text} label size in ${scheme}`).toBe('14px')
      expect(h.color, `${h.text} label colour in ${scheme}`).toBe(r.ink2)
    }
  }
})

test.describe('Today date line (D84, user 2026-12-29)', () => {
  test.use({ locale: 'en-GB', timezoneId: 'UTC' })
  test('shows the weekday, day, month name and year in the browser language, with no extra text, and fits narrow screens', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-29T12:00:00Z'))
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
    await expect(page.locator('.subtitle')).toHaveText('Tuesday, 29 December 2026')
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      const r = await page.evaluate(() => {
        const s = document.querySelector('.subtitle').getBoundingClientRect()
        return { right: s.right, view: innerWidth, page: document.documentElement.scrollWidth - innerWidth }
      })
      expect(r.right, `the date line stays inside the screen at ${width}`).toBeLessThanOrEqual(r.view)
      expect(r.page, `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
    }
  })
})

// User, 2026-12-30: a habit with no start date (older data) opens Edit with the day of its earliest tick, so saving as is keeps every tick counted.
// Seeded straight into the database, because the app no longer lets anyone create such a habit.
test('habits: Edit suggests the earliest tick day for a habit with no start date, and saving keeps the tick counted', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  const earliest = await page.evaluate(async () => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 5)
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-05`
    const db = await new Promise((res) => { const q = indexedDB.open('tessora'); q.onsuccess = () => res(q.result) })
    await new Promise((res) => {
      const now = new Date().toISOString()
      const tx = db.transaction(['habits', 'habit_logs'], 'readwrite')
      tx.objectStore('habits').put({ id: 'legacy', name: 'Legacy', start_date: null, created_at: now, updated_at: now, deleted_at: null })
      tx.objectStore('habit_logs').put({ id: 'legacy-log', habit_id: 'legacy', date: day, done: true, created_at: now, updated_at: now, deleted_at: null })
      tx.oncomplete = () => { db.close(); res() }
    })
    return day
  })
  await page.reload()
  await page.getByRole('row', { name: /Legacy/ }).getByRole('button', { name: 'Edit' }).click()
  const box = page.getByRole('dialog')
  await expect(box.getByLabel('Start')).toHaveValue(earliest) // the earliest tick, in an earlier month than the one on screen
  await box.getByRole('button', { name: 'Save Changes' }).click()
  await expect(page.getByRole('status')).toHaveText('Habit updated.')
  await page.getByRole('button', { name: 'Previous Month' }).click()
  await expect(page.getByLabel(`Legacy ${earliest}`)).toBeChecked() // saved as is, the old tick still counts
})

test.describe('Quick Add on Today (D79, D82, D84, D85)', () => {
  const openToday = async (page) => {
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
  }

  test('lists Habit, Expense, Income, To-do, Note and Cancel, and each pick opens that screen with its form in view, no field focused and no message', async ({ page }) => {
    await openToday(page)
    const box = page.getByRole('dialog', { name: 'Quick Add' })
    const picks = { Habit: ['Habits', 'Habit'], Expense: ['Money', /Amount/], Income: ['Money', /Amount/], 'To-do': ['To-dos', 'Task'], Note: ['Notes', 'Body (required)'] }
    for (const [pick, [screen, field]] of Object.entries(picks)) {
      await page.getByRole('button', { name: 'Quick Add', exact: true }).click()
      await expect(box.getByRole('button')).toHaveText(['Habit', 'Expense', 'Income', 'To-do', 'Note', 'Cancel'])
      await box.getByRole('button', { name: pick, exact: true }).click()
      await expect(page.getByRole('heading', { name: screen, level: 2, exact: true })).toBeVisible()
      await expect(box).toHaveCount(0)
      await expect(page.getByLabel(field, { exact: true }).first()).toBeInViewport()
      await expect(page.locator('input:focus, textarea:focus, select:focus')).toHaveCount(0) // the phone keyboard stays closed (D84)
      await expect(page.getByRole('status')).toHaveText('') // approved exception to D42 (D84)
      await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
    }
  })

  test('Cancel and Escape close the list silently and stay on Today', async ({ page }) => {
    await openToday(page)
    const box = page.getByRole('dialog', { name: 'Quick Add' })
    const closers = [() => box.getByRole('button', { name: 'Cancel', exact: true }).click(), () => page.keyboard.press('Escape')]
    for (const close of closers) {
      await page.getByRole('button', { name: 'Quick Add', exact: true }).click()
      await expect(box).toBeVisible()
      await close()
      await expect(box).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Today', level: 2, exact: true })).toBeVisible()
      await expect(page.getByRole('status')).toHaveText('')
    }
  })

  test('the button sits in the title row beside the heading, and nothing sticks out at phone and desktop widths', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-30T12:00:00Z')) // a long date line: Wednesday, December 30, 2026
    await openToday(page)
    for (const width of [320, 360, 390, 899, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      const lines = await page.locator('.subtitle').evaluate((el) => {
        const r = document.createRange()
        r.selectNodeContents(el)
        return r.getClientRects().length
      })
      expect(lines, `the date stays on one line at ${width}`).toBe(1)
      const button = await page.getByRole('button', { name: 'Quick Add', exact: true }).boundingBox()
      const heading = await page.getByRole('heading', { name: 'Today', level: 2, exact: true }).boundingBox()
      expect(button.x, `right of the heading at ${width}`).toBeGreaterThan(heading.x)
      expect(button.y, `level with the title row at ${width}`).toBeLessThan(heading.y + heading.height)
      expect(button.x + button.width, `inside the screen at ${width}`).toBeLessThanOrEqual(width)
      expect(button.height, `tap height at ${width}`).toBeGreaterThanOrEqual(44)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
    }
  })
})

// Task 10, mockup 03 with the user's answers of 2026-12-30. The clock is fixed near the month's end, where today is far to the right in the grid.
test.describe('Habits screen (D78, D79, answers of 2026-12-30)', () => {
  const TODAY = '2026-12-30'
  const open = async (page) => {
    await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00`))
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('navigation').getByRole('button', { name: 'Habits' }).click() // clears the first-run message
  }
  const wide = (page) => page.viewportSize().width >= 900
  const card = (page, label) => page.locator('.habit-stats .card').filter({ hasText: label })

  test('the status line counts the habits of the month on screen, gives way to a message, and is not drawn on a phone', async ({ page }) => {
    await open(page)
    const line = page.locator('.status-line')
    if (!wide(page)) {
      await expect(line).toBeHidden()
      return
    }
    await expect(line).toHaveText('Status: Ready — 0 habits tracked for December 2026.')
    await page.getByRole('button', { name: '+ 15m Walk' }).click()
    await expect(page.getByRole('status')).toHaveText('Habit saved.')
    await expect(line).toHaveCount(0)
    await page.getByRole('navigation').getByRole('button', { name: 'Habits' }).click()
    await expect(line).toHaveText('Status: Ready — 1 habit tracked for December 2026.')
    await page.getByRole('button', { name: 'Previous Month' }).click()
    await expect(line).toHaveText('Status: Ready — 0 habits tracked for November 2026.')
    await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
    await expect(line).toHaveCount(0)
  })

  test('the figures follow the month and the ticks, with no data before anything counts', async ({ page }) => {
    await open(page)
    const completion = card(page, 'Completion')
    await expect(page.locator('.month-title')).toHaveText('December 2026')
    await expect(completion.locator('.figure')).toHaveText('no data')
    await page.getByRole('button', { name: '+ 15m Walk' }).click()
    await expect(completion.locator('.figure')).toHaveText('0%')
    await page.getByLabel(`15m Walk ${TODAY}`).click()
    await expect(page.getByRole('status')).toHaveText(`Ticked ${TODAY}.`)
    await expect(completion.locator('.figure')).toHaveText('100%')
    await page.getByRole('button', { name: 'Previous Month' }).click()
    await expect(page.locator('.month-title')).toHaveText('November 2026')
    await expect(completion.locator('.figure')).toHaveText('no data')
    if (wide(page)) {
      await expect(completion.getByRole('heading')).toHaveText('Monthly Completion')
      await expect(completion.getByText('0 of 0 check-ins logged')).toBeVisible()
      await expect(card(page, 'Active Habits').locator('.figure')).toHaveText('1 Active') // today's count, whatever month shows
      await expect(card(page, "Today's Window")).toContainText('Wed, Dec 30')
      await expect(card(page, "Today's Window")).toContainText('Tap any day cell')
      await page.getByRole('button', { name: 'Next Month' }).click()
      await expect(completion.getByText('1 of 1 check-ins logged')).toBeVisible()
    } else {
      await expect(page.locator('.habit-stats .card:visible')).toHaveCount(2)
      await expect(page.locator('.habit-stats h3 span:visible')).toHaveText(['Completion', 'Active'])
      await expect(card(page, 'Active').locator('.figure span:visible')).toHaveCount(0)
      await expect(card(page, 'Active').locator('.figure')).toHaveText(/^1/)
    }
  })

  test('New Habit focuses the add form in view, and says nothing', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: 'New Habit', exact: true }).click()
    await expect(page.getByLabel('Habit', { exact: true })).toBeFocused()
    await expect(page.getByLabel('Habit', { exact: true })).toBeInViewport()
    await expect(page.getByRole('status')).toHaveText('')
  })

  test('a starter chip adds its habit from today, then hides in every month', async ({ page }) => {
    await open(page)
    const box = page.locator('.habit-matrix')
    await expect(box.getByRole('heading')).toHaveText('Habit Matrix & Starter Rituals')
    await expect(box.getByText('Build a gentle rhythm')).toBeVisible()
    await expect(box.locator('.habits-art > circle')).toHaveCSS('stroke-width', '5px') // Preact needs the SVG spelling, stroke-width, or the art draws as hairlines
    await expect(box.locator('.chip')).toHaveText(['+ Morning Hydration', '+ Read 20 Pages', '+ 15m Walk', '+ No Late Screens'])
    await expect(box.getByText('No habits in this month.')).toBeVisible()
    await page.getByRole('button', { name: 'Previous Month' }).click()
    await box.getByRole('button', { name: '+ Read 20 Pages' }).click()
    await expect(page.getByRole('status')).toHaveText('Habit saved.')
    await expect(box.locator('.chip')).toHaveCount(3) // it starts today, so November does not list it, but the chip still hides
    await expect(box.getByText('No habits in this month.')).toBeVisible()
    await page.getByRole('button', { name: 'Next Month' }).click()
    await expect(page.getByLabel(`Read 20 Pages ${TODAY}`)).toHaveCount(1)
  })

  test('the grid keeps every day, opens on today, and the page never scrolls sideways', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: '+ Morning Hydration' }).click()
    await expect(page.locator('.habit-matrix thead th')).toHaveCount(33) // the name, 31 days and the buttons
    await expect(page.locator('.habit-matrix thead th').filter({ hasText: 'Today' })).toHaveText('30Today')
    for (const width of [320, 360, 390, 899, 900, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      await page.getByRole('navigation').getByRole('button', { name: 'Money' }).click()
      await page.evaluate(() => scrollTo(0, 0)) // the chip tap above scrolled the page; start at the top so only the grid's own move is measured
      await page.getByRole('navigation').getByRole('button', { name: 'Habits' }).click()
      const today = page.getByLabel(`Morning Hydration ${TODAY}`)
      await expect(today).toHaveCount(1)
      await expect
        .poll(() => today.evaluate((el) => {
          const cell = el.getBoundingClientRect()
          const grid = el.closest('.grid').getBoundingClientRect()
          return cell.left >= grid.left + 120 && cell.right <= grid.right // clear of the pinned name column
        }), { message: `today's box is in view at ${width}` })
        .toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `no sideways scroll at ${width}`).toBeLessThanOrEqual(0)
      expect(await page.evaluate(() => scrollY), `the page itself did not move at ${width}`).toBe(0)
    }
  })
})

// User, 2026-12-30: the Habits grid opens with today as the first day beside the habit names, earlier days are off to the left (scroll left for them),
// and the days after today follow on the right. Near month end the grid gets blank space after the last day so today can still reach the names.
test.describe('Habits grid opens with today beside the habit names', () => {
  test.use({ locale: 'en-GB', timezoneId: 'UTC' })

  const position = (page, todayDay, otherDay) => page.evaluate(([t, o]) => {
    const grid = document.querySelector('.habit-days .grid')
    const heads = [...document.querySelectorAll('.habit-days thead th')]
    const cell = (d) => heads.find((th) => th.textContent.startsWith(d))?.getBoundingClientRect()
    return { gridRight: grid.getBoundingClientRect().right, namesRight: heads[0].getBoundingClientRect().right, today: cell(t), other: cell(o), scrollLeft: grid.scrollLeft }
  }, [todayDay, otherDay])

  test('today sits next to the names, earlier days are on the left, and a tick does not move the grid', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'))
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByLabel('Habit', { exact: true }).fill('Gym')
    await page.getByRole('button', { name: 'Add Habit', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Habit saved.')
    await page.getByRole('row', { name: /Gym/ }).getByRole('button', { name: 'Edit' }).click()
    await page.getByRole('dialog').getByLabel('Start').fill('2026-12-01') // so the days before today have boxes
    await page.getByRole('dialog').getByRole('button', { name: 'Save Changes' }).click()
    await expect(page.getByRole('status')).toHaveText('Habit updated.')
    await page.reload()
    await page.getByRole('navigation').getByRole('button', { name: 'Habits' }).click()
    const grid = page.locator('.habit-days .grid')
    await expect(grid.locator('th[data-today]')).toBeVisible()
    const a = await position(page, '15', '14')
    expect(Math.abs(a.today.left - a.namesRight), 'today starts right beside the habit names').toBeLessThanOrEqual(1)
    expect(a.other.right, 'the day before today is hidden on the left').toBeLessThanOrEqual(a.namesRight + 1)
    const tomorrow = await position(page, '15', '16')
    expect(tomorrow.other.left, 'tomorrow is in view, right of today').toBeGreaterThan(a.today.left)
    await grid.evaluate((g) => { g.scrollLeft -= 300 }) // far enough that the box for day 10 is clear of the pinned names
    const before = (await position(page, '15', '14')).scrollLeft
    await page.getByLabel('Gym 2026-12-10').click()
    await expect(page.getByRole('status')).toHaveText('Ticked 2026-12-10.')
    await expect(page.getByLabel('Gym 2026-12-10')).toBeChecked()
    expect((await position(page, '15', '14')).scrollLeft, 'a tick does not move the grid').toBe(before)
  })

  test('on the last day of the month the grid still puts today beside the names, with no reload needed', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'))
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByLabel('Habit', { exact: true }).fill('Gym')
    await page.getByRole('button', { name: 'Add Habit', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Habit saved.')
    const first = await position(page, '31', '30')
    expect(Math.abs(first.today.left - first.namesRight), 'right after adding the first habit').toBeLessThanOrEqual(1)
    await page.reload()
    await page.getByRole('navigation').getByRole('button', { name: 'Habits' }).click()
    await expect(page.locator('.habit-days .grid th[data-today]')).toBeVisible()
    const again = await position(page, '31', '30')
    expect(Math.abs(again.today.left - again.namesRight), 'after a reload').toBeLessThanOrEqual(1)
    const room = () => page.locator('.habit-days .grid').evaluate((g) => g.scrollWidth - g.clientWidth)
    const here = await room()
    await page.getByRole('button', { name: 'Previous Month' }).click()
    await expect(page.locator('.month-title')).toHaveText('November 2026')
    expect(await room(), 'another month gets no blank space after its last day').toBeLessThan(here)
  })
})

// User, 2026-12-30 (yes to each of 14 questions), mockup 04. D13: code then number. D38: currencies are never added. D60: no balance or net.
test.describe('Money screen (D78, answers of 2026-12-30)', () => {
  test.use({ locale: 'en-GB', timezoneId: 'UTC' })

  const open = async (page) => {
    await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'))
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('navigation').getByRole('button', { name: 'Money' }).click()
    await expect(page.getByRole('heading', { name: 'December Ledger' })).toBeVisible()
  }
  const isWide = (page) => page.viewportSize().width >= 900
  const save = async (page, kind, amount, { category, description, day } = {}) => {
    await page.getByLabel(/^Amount/).fill(amount)
    if (description) await page.getByLabel('Description').fill(description)
    if (category) await page.getByLabel('Category', { exact: true }).selectOption(category)
    if (day) await page.getByLabel('Date').fill(day)
    await page.getByRole('button', { name: kind, exact: true }).click()
    await expect(page.getByRole('status')).toHaveText(`${kind} saved.`)
    await expect(page.getByLabel(/^Amount/)).toHaveValue('')
  }
  const cards = (page) => page.locator('.money-totals .card')
  const rows = (page) => page.locator('.baseline-row')

  test('an empty month: Quick Entry with its hints, zero cards, three zero bars, and the picture with its line', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('heading', { name: 'Quick Entry' })).toBeVisible()
    await expect(page.getByLabel('Amount (BDT)')).toHaveAttribute('placeholder', '0.00')
    await expect(page.getByLabel('Description')).toHaveAttribute('placeholder', 'Optional note')
    await expect(page.getByLabel('Description')).toBeVisible()
    await expect(page.getByLabel('Date')).toBeVisible()
    await expect(page.locator('.entry-buttons button')).toHaveText(['Expense', 'Income'])
    const [expense, income] = await page.locator('.entry-buttons button').evaluateAll((bs) => bs.map((b) => getComputedStyle(b).backgroundColor))
    expect(expense, 'Expense is the filled button').not.toBe(income)
    await expect(cards(page)).toHaveText(isWide(page) ? ['Income (BDT)BDT 00 entries this month', 'Expense (BDT)BDT 00 entries this month'] : [/^Income/, /^Expense/])
    await expect(cards(page).first().getByText('0 entries this month')).toBeVisible({ visible: isWide(page) })
    await expect(cards(page).first().getByText('(BDT)')).toBeVisible({ visible: isWide(page) })
    await expect(page.getByRole('heading', { name: 'Category Baseline · BDT' })).toBeVisible()
    await expect(rows(page)).toHaveText(['food · BDT 0', 'transport · BDT 0', 'bill · BDT 0'])
    await expect(page.getByText('No transactions logged yet', { exact: true })).toBeVisible()
    await expect(page.locator('.money-art')).toHaveCSS('stroke-width', '2px')
    await expect(page.locator('.money-art')).not.toContainText('$')
  })

  test('the cards, bars, ledger and title follow the month, and counts use the singular for one', async ({ page }) => {
    await open(page)
    await save(page, 'Expense', '100', { category: 'food', description: 'lunch' })
    await save(page, 'Expense', '400', { category: 'rent' })
    await save(page, 'Income', '900', { category: 'salary' })
    await save(page, 'Expense', '50', { category: 'meds', day: '2026-11-20' })
    await expect(cards(page).locator('.figure')).toHaveText(['BDT 900', 'BDT 500'])
    await expect(cards(page).locator('.meta')).toHaveText(['1 entry this month', '2 entries this month'])
    await expect(rows(page)).toHaveText(['rent · BDT 400', 'food · BDT 100'])
    await expect(page.getByRole('listitem')).toHaveCount(3)
    await expect(page.getByRole('listitem').filter({ hasText: 'lunch' })).toContainText(/2026-12-14 · food · lunch\s*Expense\s*BDT 100/)
    await expect(page.getByRole('listitem').filter({ hasText: 'rent' })).toContainText(/2026-12-14 · rent\s*Expense/) // no description, no dangling dot
    await expect(page.locator('.money-art')).toHaveCount(0)
    await page.getByRole('button', { name: 'Previous Month' }).click()
    await expect(page.getByRole('heading', { name: 'November Ledger' })).toBeVisible()
    await expect(page.locator('.month-title')).toHaveText('November 2026')
    await expect(cards(page).locator('.figure')).toHaveText(['BDT 0', 'BDT 50'])
    await expect(rows(page)).toHaveText(['meds · BDT 50'])
    await page.getByRole('button', { name: 'Previous Month' }).click()
    await expect(page.getByText('No transactions logged yet')).toBeVisible()
    await page.getByRole('button', { name: 'Next Month' }).click()
    await page.getByRole('button', { name: 'Next Month' }).click()
    await expect(page.getByRole('listitem')).toHaveCount(3)
  })

  test('two currencies get their own cards and their own bars (D38)', async ({ page }) => {
    await open(page)
    await save(page, 'Expense', '200', { category: 'food' })
    await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('Country / Default Currency').selectOption({ label: 'United States (USD)' })
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.getByRole('navigation').getByRole('button', { name: 'Money' }).click()
    await save(page, 'Income', '10', { category: 'gift' })
    await expect(cards(page).locator('.figure')).toHaveText(['BDT 0', 'BDT 200', 'USD 10', 'USD 0'])
    await expect(page.getByRole('heading', { name: /^Category Baseline/ })).toHaveText(['Category Baseline · BDT', 'Category Baseline · USD'])
    await expect(rows(page)).toHaveText(['food · BDT 200', 'food · USD 0', 'transport · USD 0', 'bill · USD 0'])
  })

  test('Custom opens the new-category box: every message shows, Cancel asks before losing text, and a saved category can be picked', async ({ page }) => {
    await open(page)
    await page.getByLabel(/^Amount/).fill('5')
    const custom = page.getByRole('button', { name: 'Custom', exact: true })
    const box = page.getByRole('dialog')
    await custom.click()
    await box.getByRole('button', { name: 'Cancel' }).click()
    await expect(box).toHaveCount(0)
    await custom.click()
    await box.getByRole('button', { name: 'Add Category' }).click()
    await expect(box.getByText('Enter a name for the category.')).toBeVisible()
    await box.getByRole('textbox', { name: 'New category' }).fill('Food')
    await box.getByRole('button', { name: 'Add Category' }).click()
    await expect(box.getByText('You already have a category with that name.')).toBeVisible()
    page.once('dialog', (d) => d.dismiss())
    await box.getByRole('button', { name: 'Cancel' }).click()
    await expect(box).toBeVisible()
    await box.getByRole('textbox', { name: 'New category' }).fill('pets')
    await box.getByRole('button', { name: 'Add Category' }).click()
    await expect(box).toHaveCount(0)
    await expect(page.getByRole('status')).toHaveText('Category saved.')
    await expect(page.getByLabel(/^Amount/), 'the typed amount is still there').toHaveValue('5')
    await save(page, 'Expense', '5', { category: 'pets' })
    await expect(rows(page)).toHaveText(['pets · BDT 5'])
  })

  test('the status line names the currency on a wide screen and stays hidden on a phone', async ({ page }) => {
    await open(page)
    const line = page.locator('.status-line')
    if (!isWide(page)) return expect(line).toBeHidden()
    await expect(line).toHaveText('Status: Default currency set to BDT. Amounts format as CODE NUMBER.')
    await save(page, 'Expense', '5')
    await expect(line).toHaveCount(0)
  })

  test('an amount never breaks over two lines and the page never scrolls sideways, on Money and Today', async ({ page }) => {
    await open(page)
    await save(page, 'Expense', '10000000.50', { category: 'food', description: 'averyveryverylongdescriptionwithnospacesatallinsideitforwrapping' })
    await save(page, 'Income', '250')
    const check = async (name) => {
      for (const width of [320, 360, 390, 899, 900, 1024, 1099, 1100, 1280]) {
        await page.setViewportSize({ width, height: 800 })
        const r = await page.evaluate(() => {
          const shown = [...document.querySelectorAll('.amount')].filter((e) => e.getClientRects().length > 0)
          return { count: shown.length, broken: shown.filter((e) => e.getClientRects().length > 1).map((e) => e.textContent), out: shown.filter((e) => e.closest('.card') && e.getBoundingClientRect().right > e.closest('.card').getBoundingClientRect().right).map((e) => e.textContent), over: document.documentElement.scrollWidth - innerWidth,
            cards: [...document.querySelectorAll('.cards .card')].filter((e) => e.getBoundingClientRect().right > innerWidth || e.scrollWidth > e.clientWidth).length,
            rows: [...document.querySelectorAll('.ledger li')].filter((li) => li.querySelector('.row-actions').getBoundingClientRect().right > li.getBoundingClientRect().right + 0.5 || li.querySelector('.ledger-what').clientWidth < 100).length }
        })
        expect(r.cards, `${name} at ${width}: every Today card fits`).toBe(0)
        expect(r.rows, `${name} at ${width}: every ledger row keeps its buttons inside and room for its text`).toBe(0)
        expect(r.count, `${name} has amounts at ${width}`).toBeGreaterThan(3)
        expect(r.broken, `${name} at ${width}: one line each`).toEqual([])
        expect(r.out, `${name} at ${width}: inside the card`).toEqual([])
        expect(r.over, `${name} at ${width}: no sideways scroll`).toBeLessThanOrEqual(0)
      }
    }
    await check('Money')
    await page.getByRole('navigation').getByRole('button', { name: 'Today' }).click()
    await expect(page.locator('.money-card .amount').first()).toBeVisible()
    await check('Today')
  })
})

// D42: every message is one the user can see. User, 2026-12-30: the message bar stays under the header, and a pop-up shows its message under the title.
test.describe('messages stay in view (D42)', () => {
  test.use({ locale: 'en-GB', timezoneId: 'UTC' })

  // What a person sees: the message is the top thing at its own first and last line, not only inside the window.
  const expectSeen = async (locator, text) => {
    await expect(locator).toHaveText(text)
    await expect.poll(() => locator.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return [r.top + 3, r.bottom - 3].every((y) => el.contains(document.elementFromPoint(r.left + r.width / 2, y)))
    }), { message: `"${text}" is on screen` }).toBe(true)
  }
  // Puts the button just above the bottom tab bar, as a person who scrolled down to it would.
  const tapLow = async (button) => {
    await button.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 90))
    await button.click()
  }

  test('a refused entry on every screen shows its message where the user is', async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize().width, height: 480 })
    await page.goto('./')
    await startAsNewUser(page)
    const go = (name) => page.getByRole('navigation').getByRole('button', { name }).click()
    for (const [screen, button, text] of [
      ['Habits', 'Add Habit', 'Enter a name for the habit.'],
      ['Money', 'Expense', 'Type an amount.'],
      ['Money', 'Income', 'Type an amount.'],
      ['To-dos', 'Add To-Do', 'Enter text for the to-do.'],
      ['Notes', 'Save Note', 'Enter text for the note.'],
      ['Today', 'Save to Notes', 'Enter text for the note.'],
    ]) {
      await go(screen)
      await tapLow(page.getByRole('button', { name: button, exact: true }))
      await expectSeen(page.getByRole('status'), text)
    }
  })

  test('deleting the last row of a long ledger shows the message, and the bar covers no field on the way back up', async ({ page }) => {
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('navigation').getByRole('button', { name: 'Money' }).click()
    for (let i = 1; i <= 8; i++) {
      await page.getByLabel(/^Amount/).fill(String(i))
      await page.getByRole('button', { name: 'Expense', exact: true }).click()
      await expect(page.getByRole('listitem')).toHaveCount(i)
    }
    page.once('dialog', (d) => d.accept())
    await tapLow(page.getByRole('button', { name: 'Delete', exact: true }).last())
    await expectSeen(page.getByRole('status'), 'Entry deleted.')
    await page.getByRole('button', { name: 'Income', exact: true }).focus()
    for (const label of ['Expense', 'Date', 'Category', 'Custom', 'Description', 'Amount']) {
      for (let i = 0; i < 4; i++) { // a date field holds more than one stop
        await page.keyboard.press('Shift+Tab')
        const r = await page.evaluate(() => {
          const el = document.activeElement
          return { top: el.getBoundingClientRect().top, bar: document.querySelector('[role="status"]').getBoundingClientRect().bottom, date: el.type === 'date' }
        })
        expect(r.top, `the field near ${label} is below the bar`).toBeGreaterThanOrEqual(r.bar)
        if (!r.date) break
      }
    }
  })

  test('in a pop-up the message sits under the title and stays in view while the box is scrolled', async ({ page }) => {
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('navigation').getByRole('button', { name: 'Money' }).click()
    await page.getByLabel(/^Amount/).fill('5')
    await page.getByRole('button', { name: 'Expense', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Expense saved.')
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    await page.setViewportSize({ width: 390, height: 330 }) // the room a phone keyboard leaves
    const box = page.getByRole('dialog')
    await box.getByLabel(/^Amount/).fill('')
    const saveButton = box.getByRole('button', { name: 'Save Changes' })
    await saveButton.scrollIntoViewIfNeeded()
    await saveButton.click()
    await expectSeen(box.locator('.dialog-message'), 'Type an amount.')
    await box.evaluate((el) => { el.scrollTop = 0 })
    const y = await box.evaluate((el) => ['h3', '.dialog-message', 'form'].map((q) => el.querySelector(q).getBoundingClientRect().top))
    expect(y, 'title, then message, then form').toEqual([...y].sort((a, b) => a - b))
  })

  test('the longest message leaves most of a small phone page free', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('status').evaluate((el) => { el.textContent = 'Restored 12 entries. Skipped 3 damaged entries. A whole list could not be read and was skipped. Some settings in the file were ignored. The damaged file was kept as tessora-backup-damaged.json. Joined 2 items with the same name. Start dates changed for 3 habits. You can edit them on the Habits screen.' })
    expect(await page.getByRole('status').evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(568 * 0.4)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
})

// Mockup 05 (user, 2026-12-30: yes to each question).
test.describe('To-dos screen', () => {
  const NOW = '2026-12-30T12:00:00'
  const card = (page, name) => page.locator('.card').filter({ has: page.getByRole('heading', { name, level: 3 }) })
  const open = async (page) => {
    await page.clock.setFixedTime(new Date(NOW)) // only the date is fixed; timers keep running
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('navigation').getByRole('button', { name: 'To-dos' }).click()
  }
  const add = async (page, title, day, time) => {
    await page.getByLabel('Task', { exact: true }).fill(title)
    await page.getByLabel('Due Date').fill(day)
    await page.getByLabel('Due Time').fill(time)
    await page.getByRole('button', { name: 'Add To-Do', exact: true }).click()
    await expect(page.getByLabel(`Done: ${title}`)).toBeVisible()
  }
  const wide = (page) => page.viewportSize().width >= 900

  test('an empty screen has the form and three cards that say what goes in them', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('heading', { name: 'New To-do' })).toBeVisible()
    await expect(page.getByPlaceholder('Enter task title...')).toBeVisible()
    await expect(card(page, /^Pending \(0\)/)).toContainText('No pending tasks')
    await expect(card(page, /^Not Done \(0\)/)).toContainText('Tasks overdue by more than 24 hours move here and remain tickable.')
    await expect(card(page, /^Done \(0\)/)).toContainText('Completed tasks stay here.')
    await expect(page.locator('.todo-art')).toBeVisible({ visible: wide(page) })
    await expect(page.getByText('Every task includes a due date and time')).toBeVisible({ visible: wide(page) })
    await expect(page.getByText('0 Pending · 0 Not Done · 0 Done')).toBeVisible({ visible: wide(page) })
    await expect(page.getByText('0 due now', { exact: true })).toBeVisible({ visible: !wide(page) })
    await expect(page.locator('.status-line')).toBeVisible({ visible: wide(page) })
    await expect(page.locator('.status-line')).toHaveText('Status: 0 tasks due now. All three fields are required to add a task.')
  })

  test('each to-do sits in its own card, a tick moves it, and coming back to the app moves an overdue one (D22)', async ({ page }) => {
    await open(page)
    await add(page, 'Later', '2026-12-31', '09:00')
    await add(page, 'Due', '2026-12-30', '11:00')
    await add(page, 'Missed', '2026-12-28', '09:00')
    await expect(card(page, /^Pending \(2\)/).getByRole('listitem')).toHaveText([/^Due2026-12-30 11:00/, /^Later2026-12-31 09:00/]) // earliest first
    await expect(card(page, /^Not Done \(1\)/).getByRole('listitem')).toHaveText([/^Missed/])
    await expect(card(page, /^Not Done \(1\)/)).not.toContainText('move here')
    await expect(page.getByText('(not done)')).toHaveCount(0)
    await expect(page.locator('.due-now')).toHaveText('1 due now')

    await page.getByLabel('Done: Missed').click() // still tickable
    await expect(card(page, /^Done \(1\)/).getByLabel('Done: Missed')).toBeChecked()

    await page.clock.setFixedTime(new Date('2026-12-31T11:00:00')) // exactly 24 hours after "Due"
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(card(page, /^Not Done \(1\)/).getByLabel('Done: Due')).toBeVisible()
    await expect(card(page, /^Pending \(1\)/).getByLabel('Done: Later')).toBeVisible()
  })

  test('long text wraps, nothing scrolls sideways, and the date and time are not cut off', async ({ page }) => {
    await open(page)
    await add(page, 'Averyveryverylongtaskname'.repeat(8), '2026-12-31', '22:45')
    await page.getByLabel('Due Date').fill('2026-12-31')
    await page.getByLabel('Due Time').fill('22:45')
    for (const width of wide(page) ? [900, 1100, 1280] : [320, 360, 390, 412]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      const row = await page.getByLabel(/^Done: Avery/).boundingBox()
      const text = await page.locator('.row-text').boundingBox()
      expect(text.x).toBeGreaterThan(row.x) // the text stays beside its box
      const banner = await page.getByRole('alert').getByRole('button', { name: 'Export' }).evaluate((el) => {
        const text = document.createRange()
        text.selectNodeContents(el)
        const s = getComputedStyle(el)
        return text.getBoundingClientRect().width - (el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight))
      })
      expect(banner, `the Export label keeps its side padding at ${width}`).toBeLessThanOrEqual(0.5)
      // A tap 20 px from the middle of the box, on any side, still belongs to it (44 px target).
      await page.getByLabel(/^Done: Avery/).scrollIntoViewIfNeeded()
      expect(await page.getByLabel(/^Done: Avery/).evaluate((el) => {
        const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2
        return [[-20, 0], [20, 0], [0, -20], [0, 20]].every(([dx, dy]) => { const hit = document.elementFromPoint(x + dx, y + dy); return hit === el || hit?.control === el })
      }), `tap area at ${width}`).toBe(true)
      const [date, time, button] = await Promise.all([page.getByLabel('Due Date'), page.getByLabel('Due Time'), page.getByRole('button', { name: 'Add To-Do' })].map((el) => el.boundingBox()))
      expect(date.x + date.width <= time.x || date.y + date.height <= time.y, `no overlap at ${width}`).toBe(true)
      expect(time.x + time.width).toBeLessThanOrEqual(button.x + button.width + 0.5)
      for (const label of ['Due Date', 'Due Time']) expect(await page.getByLabel(label).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    }
  })
})

// Mockup 06 and D78.
test.describe('Notes screen', () => {
  const open = async (page) => {
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
  }
  const wide = (page) => page.viewportSize().width >= 900
  const body = (page) => page.getByLabel('Body (required)')
  const save = (page) => page.getByRole('button', { name: 'Save Note', exact: true }).click()

  test('an empty screen says what to do, and the figures count all notes and the notes found', async ({ page }) => {
    await open(page)
    await expect(page.getByText('Your local notebook is ready')).toBeVisible({ visible: wide(page) })
    await expect(page.getByText('No notes yet.')).toBeVisible({ visible: !wide(page) })
    await expect(page.getByText('0 notes', { exact: true })).toBeVisible({ visible: wide(page) })
    await expect(page.locator('.status-line')).toHaveText('Status: Local notes ready. Search matches titles and full body text.')
    await body(page).fill('milk\n  and eggs')
    await save(page)
    await expect(page.getByRole('heading', { name: 'Saved Notes · 1' })).toBeVisible()
    await expect(page.getByText('Your local notebook is ready')).toHaveCount(0)
    await body(page).fill('call the bank')
    await save(page)
    await page.getByLabel('Search notes').fill('milk')
    await expect(page.getByRole('heading', { name: 'Saved Notes · 1' })).toBeVisible()
    await expect(page.locator('.page-title .status-pill')).toHaveText('2 notes')
    expect(await page.getByRole('listitem').locator('.note-body').innerText()).toBe('milk\n  and eggs') // line breaks and spaces kept
    await page.getByLabel('Search notes').fill('zzz')
    await expect(page.getByText('No notes match your search.')).toBeVisible()
    await expect(page.getByText('Your local notebook is ready')).toHaveCount(0)
  })

  // D95: the results used to sit below the form, behind a phone keyboard, so a search looked as if it did nothing.
  test('while a search is typed on a phone, the results show between the search box and the form', async ({ page }) => {
    if (!wide(page)) await page.setViewportSize({ width: 360, height: 707 })
    await open(page)
    await body(page).fill('milk')
    await save(page)
    await expect(page.getByRole('listitem')).toHaveCount(1)
    const search = page.getByLabel('Search notes')
    const y = async (locator) => (await locator.boundingBox()).y
    const form = page.getByRole('heading', { name: 'New Note' })
    const results = page.getByRole('heading', { name: /^Saved Notes/ })
    if (!wide(page)) expect(await y(form)).toBeLessThan(await y(results))
    await search.fill('zzz')
    const none = page.getByText('No notes match your search.')
    await expect(none).toBeVisible()
    if (wide(page)) return expect(Math.abs((await y(form)) - (await y(results)))).toBeLessThan(60) // side by side, unchanged
    expect(await y(results)).toBeLessThan(await y(form))
    await expect.poll(async () => (await none.boundingBox()).y + 20, 'the answer is above a 404 px keyboard line').toBeLessThan(404)
    await search.fill('milk')
    await expect.poll(async () => { const r = await page.getByRole('listitem').boundingBox(); return r.y + r.height }, 'the found note is above it too').toBeLessThan(404)
    await expect(search).toBeFocused()
    await expect(search).toBeInViewport({ ratio: 1 })
    await search.fill('')
    expect(await y(form)).toBeLessThan(await y(results))
  })

  test('a template fills the body, saves nothing until Save Note, and asks before it replaces typed text (D78)', async ({ page }) => {
    await open(page)
    const use = (name) => page.getByRole('button', { name: `Use Template: ${name}` }).click()
    await page.getByLabel('Title (optional)').fill('Monday')
    await use('Daily Reflection')
    await expect(body(page)).toHaveValue('Three things that went well today:\n\n1.\n2.\n3.')
    await expect(body(page)).toBeFocused()
    await expect(body(page)).toBeInViewport()
    await expect(page.getByLabel('Title (optional)')).toHaveValue('Monday')
    await expect(page.getByRole('status')).toHaveText('Template added. Tap Save Note to save it.')
    await expect(page.getByRole('listitem')).toHaveCount(0)

    page.once('dialog', (d) => { expect(d.message()).toBe('Discard changes?'); d.dismiss() })
    await use('Project Scratchpad')
    await expect(body(page)).toHaveValue(/^Three things/) // refused: the typed text stays
    page.once('dialog', (d) => d.accept())
    await use('Project Scratchpad')
    await expect(body(page)).toHaveValue('Ideas:\n\nLinks:\n\nRough outline:')
    await save(page)
    await expect(page.getByRole('listitem')).toHaveCount(1)
    await expect(body(page)).toHaveValue('')
  })

  test('long text wraps and nothing scrolls sideways', async ({ page }) => {
    await open(page)
    await page.getByLabel('Title (optional)').fill('Averyverylongtitle'.repeat(8))
    await body(page).fill('Averyverylongword'.repeat(12))
    await save(page)
    await expect(page.getByRole('listitem')).toHaveCount(1)
    for (const width of wide(page) ? [900, 1100, 1280] : [320, 360, 412]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      const hint = await page.getByLabel('Search notes').evaluate((el) => {
        const c = document.createElement('canvas').getContext('2d'), s = getComputedStyle(el)
        c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
        return c.measureText(el.placeholder).width <= el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
      })
      expect(hint, `the search hint fits at ${width}`).toBe(true)
      const button = await page.getByRole('button', { name: /^Use Template: Daily/ }).boundingBox()
      expect(Math.min(button.width, button.height)).toBeGreaterThanOrEqual(44)
    }
  })
})

// Mockup 07 and D78.
test.describe('Settings screen', () => {
  const open = async (page) => {
    await page.clock.setFixedTime(new Date('2026-12-30T12:00:00'))
    await page.goto('./')
    await startAsNewUser(page)
    await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  }
  const wide = (page) => page.viewportSize().width >= 900

  test('the four cards say what they hold, and the dots match the usage line', async ({ page }) => {
    await open(page)
    const backup = page.viewportSize().width >= 900 ? 'Backup & Restore' : 'Backup & Export' // D96: the app does not sync devices
    for (const name of ['Region & Currency', backup, /Daily Snapshots$/, 'Device Diagnostics']) {
      await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible()
    }
    await expect(page.locator('.status-line')).toHaveText('Status: Local-first storage active on this browser.')
    await expect(page.getByText('Not exported yet', { exact: true })).toHaveCount(2) // the header pill and the Backup card
    await expect(page.getByRole('listitem')).toContainText('Dec 30, 2026 · Today')
    const asked = new Promise((resolve) => page.once('dialog', (d) => { resolve(d.message()); d.dismiss() }))
    await page.getByRole('button', { name: 'Restore Dec 30, 2026' }).click()
    expect(await asked).toBe('Replace everything with the copy from Dec 30, 2026? Your current data is saved first.')
    await expect(page.locator('.usage-dots .dot')).toHaveCount(14)
    await expect(page.locator('.usage-dots [data-used="true"]')).toHaveCount(0)
    await expect(page.locator('.shield-art')).toBeVisible({ visible: wide(page) })

    await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
    await page.getByLabel('Body (required)').fill('milk')
    await page.getByRole('button', { name: 'Save Note' }).click()
    await expect(page.getByRole('status')).toHaveText('Note saved.')
    await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByText(/^Used on 1 of the last 14 days/)).toBeVisible()
    await expect(page.locator('.usage-dots [data-used="true"]')).toHaveCount(1)

    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export JSON Backup' }).click()
    await download
    await expect(page.getByText('Last exported: Dec 30, 2026')).toBeVisible()
  })

  test('the country is changed with Save, and the import button works from the keyboard', async ({ page }) => {
    await open(page)
    await page.getByLabel('Country / Default Currency').selectOption({ label: 'United States (USD)' })
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByRole('status')).toHaveText('Country set to United States. New entries use USD.')
    await page.getByRole('button', { name: 'Export JSON Backup' }).focus()
    await page.keyboard.press('Tab')
    await expect(page.getByLabel('Import JSON Backup')).toBeFocused()
  })

  test('nothing scrolls sideways and every button is easy to tap', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('listitem')).toHaveCount(1)
    for (const width of wide(page) ? [900, 1100, 1280] : [320, 360, 412]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      expect(await page.evaluate(() => [...document.querySelectorAll('main button, .file-button')].filter((b) => b.getBoundingClientRect().height < 44).length)).toBe(0)
    }
  })
})

// D98: typed text on an add form is not lost by a tap on another tab or by a reload. Today asks too (D101).
test('leaving a screen with an unsaved draft asks first, and a saved or empty form does not', async ({ page }) => {
  await page.goto('./')
  await startAsNewUser(page)
  const tab = (name) => page.getByRole('navigation').getByRole('button', { name }).click()
  const heading = (name) => page.getByRole('heading', { name, level: 2, exact: true })
  const asked = []
  let answer = 'dismiss'
  page.on('dialog', (d) => { asked.push(d.type() === 'beforeunload' ? 'reload' : d.message()); d[answer]() })
  await tab('Notes')
  await page.getByLabel('Body (required)').fill('long thought')
  await tab('Money')
  await expect.poll(() => asked).toEqual(['Discard changes?'])
  await expect(page.getByLabel('Body (required)')).toHaveValue('long thought')
  answer = 'accept'
  await page.reload()
  expect(asked).toEqual(['Discard changes?', 'reload'])
  await tab('Notes')
  await page.getByLabel('Body (required)').fill('long thought')
  await tab('Money')
  await expect(heading('Money')).toBeVisible()
  expect(asked).toHaveLength(3)
  await tab('Notes')
  await expect(page.getByLabel('Body (required)')).toHaveValue('')
  await page.getByLabel('Body (required)').fill('kept')
  await page.getByRole('button', { name: 'Save Note' }).click()
  await expect(page.getByRole('status')).toHaveText('Note saved.')
  await tab('Today')
  await page.getByLabel('Quick Scratchpad').fill('almost lost')
  answer = 'dismiss'
  await tab('Money')
  await expect.poll(() => asked.length).toBe(4)
  await expect(page.getByLabel('Quick Scratchpad')).toHaveValue('almost lost')
})

// D46: the app may stay open for days, so a new day's copy is also taken when the user comes back to it.
test('coming back to the open app on a new day takes that day\'s copy, and a restore copy is listed with its time (D46, D97)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-29T12:00:00'))
  await page.goto('./')
  await startAsNewUser(page)
  const settings = () => page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  const rows = page.locator('.card', { hasText: 'Daily Snapshots' }).getByRole('listitem')
  for (const [day, event] of [['2026-12-30', 'visibilitychange'], ['2026-12-31', 'focus']]) {
    await page.clock.setFixedTime(new Date(`${day}T14:05:00`))
    await page.evaluate((name) => (name === 'focus' ? window : document).dispatchEvent(new Event(name)), event)
    await expect(async () => {
      await page.getByRole('navigation').getByRole('button', { name: 'Notes' }).click()
      await settings()
      await expect(rows.first()).toContainText(`Dec ${day.slice(-2)}, 2026 · Today`, { timeout: 500 })
    }).toPass()
  }
  await expect(rows).toHaveCount(3)
  page.on('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Restore Dec 29, 2026' }).click()
  await expect(page.getByRole('status')).toHaveText('Restored the copy from Dec 29, 2026.')
  await expect(rows.first()).toContainText(/Dec 31, 2026, 2:05:00\sPM · Before restore/)
  await expect(rows).toHaveCount(4)
})
