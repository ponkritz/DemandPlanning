import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, navigate, openPage, openTopbarMore, peopleRepo, startApp, text } from './helpers.mjs'

// The gaps of the UI review of 26 Dec 2026, each on the pages where it was seen (UI-91…UI-98, QV-133, SMP-08, REC-36).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const entries = '.sidebar nav .nav-items button'
const sample = async (options) => { const opened = await openPage(app, { allFilters: false, ...options }); await loadSample(opened.page); return opened }
const focusName = (page) => page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '')
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test('TC-UI-76: no page scrolls sideways at 320, 768 and 1024 px; the tab row scrolls by itself', async () => {
  const { page, context, errors } = await sample({ width: 320, height: 800 })
  const count = await page.locator(entries).count()
  assert.ok(count > 20, `${count} menu entries`)
  const wide = []
  for (let at = 0; at < count; at++) {
    const label = await page.evaluate(([entries, at]) => { const button = document.querySelectorAll(entries)[at]; button.click(); return button.textContent }, [entries, at])
    await page.locator('.page-loading').waitFor({ state: 'detached' })
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await page.waitForFunction(() => !document.querySelector('.page-loading') && document.querySelector('main')?.innerText.length > 60)
    for (const width of [320, 768, 1024]) {
      await page.setViewportSize({ width, height: 800 })
      const extra = await sideways(page)
      if (extra > 0) wide.push(`${label} at ${width}: ${extra} px`)
    }
    const dialog = page.getByRole('dialog')
    if (await dialog.count()) await page.keyboard.press('Escape')
  }
  assert.deepEqual(wide, [])
  await page.setViewportSize({ width: 768, height: 800 })
  await navigate(page, 'Pulse Check')
  const last = page.getByRole('tab', { name: /^Monthly pack/ })
  await last.click()
  assert.ok(await page.locator('.overview-tabs').first().evaluate((row) => row.scrollWidth > row.clientWidth && row.scrollLeft > 0), 'the row itself scrolled to the last tab')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-77: a closed pop-up gives the keyboard back to what opened it, or to its menu’s button', async () => {
  const { page, context } = await sample({ width: 1280, height: 800 })
  await page.getByRole('button', { name: 'Add a page to On-Demand' }).click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Add a page to On-Demand')
  // The menu entry that opened this one is gone when it closes: the profile button is the nearest place.
  await page.getByRole('button', { name: /^Profile/ }).click()
  await page.getByRole('menuitem', { name: 'Customize menu' }).click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  await page.waitForFunction(() => document.activeElement?.closest('.topbar'))
  assert.match(await focusName(page), /^Profile/)
  await context.close()
})

test('TC-UI-78: at tablet width every menu entry shows its name', async () => {
  const { page, context } = await sample({ width: 820, height: 1000 })
  const hidden = await page.locator(entries).evaluateAll((buttons) => buttons.filter((button) => parseFloat(getComputedStyle(button).fontSize) < 11 || button.scrollWidth > button.clientWidth + 1).map((button) => button.textContent))
  assert.deepEqual(hidden, [])
  // UI-94: on a wide screen a group's name is as large as the pages' names and clearly lighter than the background.
  await page.setViewportSize({ width: 1280, height: 1000 })
  const sizes = await page.evaluate((entries) => ['.sidebar nav button.nav-group', entries].map((selector) => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize)), entries)
  assert.ok(sizes[0] >= 14 && sizes[0] >= sizes[1], `group ${sizes[0]} px, page ${sizes[1]} px`)
  await context.close()
})

test('TC-UI-79: on a phone the whole top bar is on the screen; ⋯ opens the data status, the theme and the profile; backlog targets are 24 px', async () => {
  const { page, context } = await sample({ width: 390, height: 844 })
  const outside = () => page.locator('header.topbar').getByRole('button').evaluateAll((buttons) => buttons.filter((button) => { const box = button.getBoundingClientRect(); return box.width && (box.left < 0 || box.right > innerWidth) }).map((button) => button.textContent))
  assert.deepEqual(await outside(), [])
  assert.equal(await page.getByRole('button', { name: /^Profile/ }).isVisible(), false)
  await openTopbarMore(page)
  assert.deepEqual(await outside(), [])
  assert.ok(await page.getByRole('button', { name: /^Theme:/ }).isVisible())
  assert.ok(await page.locator('.data-status').isVisible())
  await page.getByRole('button', { name: /^Profile/ }).click()
  await page.getByRole('menuitem', { name: 'My settings' }).click()
  assert.equal(await page.getByRole('button', { name: /^Profile/ }).isVisible(), false, 'a choice closes ⋯')
  await page.evaluate((entries) => [...document.querySelectorAll(entries)].find((button) => button.textContent.includes('QMS-0025')).click(), entries)
  await page.locator('.backlog-table tbody tr').first().waitFor()
  const small = await page.locator('.backlog-table').locator('button, a, input').evaluateAll((all) => all.map((item) => [item.getAttribute('aria-label') || item.textContent, item.getBoundingClientRect()]).filter(([, box]) => box.width && (box.width < 23.5 || box.height < 23.5)).map(([name, box]) => `${name} ${Math.round(box.width)}x${Math.round(box.height)}`))
  assert.deepEqual(small, [])
  await context.close()
})

test('TC-UI-80: Cancel and Add page stay in view while the form scrolls', async () => {
  const { page, context } = await sample({ width: 1280, height: 640 })
  await page.getByRole('button', { name: 'Add a page to On-Demand' }).click()
  const dialog = page.getByRole('dialog'), add = dialog.getByRole('button', { name: 'Add page', exact: true })
  await add.waitFor()
  const inside = () => add.evaluate((button) => { const box = button.getBoundingClientRect(), pop = button.closest('.modal').getBoundingClientRect(); return document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === button && box.bottom <= pop.bottom })
  assert.ok(await dialog.evaluate((pop) => pop.scrollHeight > pop.clientHeight), 'the form is longer than the pop-up')
  assert.ok(await inside(), 'before scrolling')
  await dialog.evaluate((pop) => { pop.scrollTop = pop.scrollHeight })
  assert.ok(await inside(), 'at the end')
  await context.close()
})

test('TC-UI-81: the backlog table is dark in dark mode', async () => {
  const { page, context } = await sample({ width: 1280, height: 800, init: () => localStorage.setItem('demand-planning-theme', 'dark') })
  await page.emulateMedia({ colorScheme: 'dark' })
  await navigate(page, 'QMS-0025')
  const color = await page.locator('.backlog-table-scroll').evaluate((box) => getComputedStyle(box).backgroundColor)
  assert.ok(color.match(/\d+/g).slice(0, 3).every((part) => Number(part) < 80), color)
  await context.close()
})

test('TC-QV-119: streams that are not set up show — and are named beside the total', async () => {
  const { page, context } = await sample({ width: 1280, height: 900 })
  await navigate(page, 'Pulse Check')
  const summary = page.locator('.release-summary').first()
  await summary.waitFor()
  assert.match(await text(summary), /no stream has data yet/)
  assert.match(await text(summary), /Not in the total: Digital Platform, Clinical Platform, .*\(not set up\)\./)
  assert.match(await text(summary), /Digital Platform \[—\] : not set up/)
  assert.match(await text(page.locator('.supported-summary')), /Service Platform, .*\(not imported\)/)
  assert.deepEqual(await page.locator('.release-quadrant:not(.release-quadrant-total) .quadrant-counts strong').allInnerTexts().then((all) => [...new Set(all)]), ['—'])
  await context.close()
})

test('TC-SMP-04: the sample’s Tool Owner adds and removes a stream; nothing is written to Git and it is gone after a reload', async () => {
  const { page, context, errors } = await openPage(app, { allFilters: false })
  const calls = []
  await context.route('https://api.github.com/**', (route) => { calls.push(route.request().method()); return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }) })
  await loadSample(page)
  await navigate(page, 'Streams')
  const addDemo = async () => {
    await page.getByRole('button', { name: '＋ Add stream…' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox').first().fill('Demo stream')
    await dialog.getByRole('button', { name: 'Add stream', exact: true }).click()
    await dialog.waitFor({ state: 'detached' })
  }
  const inMenu = page.locator(entries, { hasText: 'Demo stream' })
  await addDemo()
  await inMenu.waitFor()
  await page.locator('tr', { hasText: 'Demo stream' }).getByRole('button', { name: /^Remove/ }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /^Remove/ }).click()
  await inMenu.waitFor({ state: 'detached' })
  await addDemo()
  await inMenu.waitFor()
  assert.equal(await page.evaluate(() => Object.values(localStorage).some((value) => value.includes('Demo stream'))), false, 'not kept in the browser')
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  assert.equal(await inMenu.count(), 0)
  assert.deepEqual(calls.filter((method) => method !== 'GET'), [])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SMP-05: another connection selected does not make the sample real — nothing is saved to Git', async () => {
  const repo = peopleRepo()
  const { page, context, errors } = await openPage(app, { allFilters: false, git: { repo } })
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await loadSample(page)
  // The app keeps its data in the browser's database (browserState.ts).
  const stored = () => page.evaluate(() => new Promise((resolve) => { const open = indexedDB.open('demand-planning-data-v1'); open.onsuccess = () => { const get = open.result.transaction('snapshots').objectStore('snapshots').get('current'); get.onsuccess = () => { open.result.close(); resolve(get.result?.state ?? get.result ?? {}) } } }))
  for (let tries = 0; (await stored()).azureBacklogScope?.sample !== true; tries += 1) { assert.ok(tries < 200, 'the sample saved in the browser'); await new Promise((resolve) => setTimeout(resolve, 50)) }
  await page.evaluate(() => localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([{ id: 'other', url: 'https://dev.azure.com/other-org/Other%20Project/_backlogs/backlog/Other%20Team/Epics', token: 'e2e-token-0123456789', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }])))
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  // A fetch of the other connection fails (its PAT is refused): the sample is still what the app holds.
  const refused = page.waitForResponse((response) => response.url().includes('dev.azure.com/other-org') && response.status() === 401)
  await page.getByRole('button', { name: 'Refresh from Azure' }).first().click()
  await refused
  assert.equal((await stored()).azureBacklogScope?.sample, true)
  await page.locator('.notice', { hasText: 'Showing a synthetic sample dataset' }).first().waitFor()
  await navigate(page, 'Pages & reports')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Reminders' }).click()
  await page.getByText('Synthetic sample data is loaded: reminders are not saved to Git.').first().waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-REC-31: without a known name the record buttons ask for it first and open My settings', async () => {
  const { page, context, errors } = await openPage(app, { git: { repo: peopleRepo() } })
  for (const name of ['Record Risk', 'Record Improvement', 'Record AI Initiative']) {
    await page.getByRole('button', { name }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Your name is needed first' })
    await dialog.waitFor()
    assert.equal(await dialog.getByRole('textbox').count(), 0, 'no form that cannot be used')
    if (name === 'Record AI Initiative') await dialog.getByRole('button', { name: 'Open My settings' }).click()
    else await dialog.getByRole('button', { name: 'Cancel' }).click()
    await dialog.waitFor({ state: 'detached' })
  }
  await page.getByText('Your work email').first().waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
