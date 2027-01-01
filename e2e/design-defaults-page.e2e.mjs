import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { openPage, profileItem, startApp, text, indexItems, openIndexItem } from './helpers.mjs'

// UI-52…UI-59 (TC-UI-55 UAT; TC-UI-47, TC-UI-48, TC-UI-53, TC-UI-54): Admin → Design defaults, a page of its own with a tab
// per kind of component of UI-STANDARDS. As a Tool Owner: the page in the Admin menu after Pages & reports; each settable
// tab a summary with Edit…, its preview and its fixed rules; Pop-ups → Edit… → a share of the window changes the preview
// before Save and the app's pop-ups after; the Page layout's team default applies to a person without their own layout,
// their own wins, and "Use the team default" brings it back; a fixed rule's link opens its section in Documentation;
// Reset asks first. A Pages & reports remembered on Design defaults opens the new page. Synthetic data only; every step
// waits for what it needs, never for a time. DESIGN_SHOTS=<folder> saves screenshots of the page.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.DESIGN_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }
const adminGroup = (page) => page.locator('.sidebar .nav-section', { has: page.locator('button.nav-group', { hasText: 'ADMIN' }) })
const openTab = async (page, name) => { await openIndexItem(page, 'Design defaults', name); await page.locator('.panel', { has: page.getByRole('heading', { name: 'Fixed rules' }) }).waitFor() }
const panel = (page, title) => page.locator('.panel', { has: page.getByRole('heading', { name: title }) })
const summary = async (page, title) => Object.fromEntries((await panel(page, title).locator('.settings-summary > div').evaluateAll((rows) => rows.map((row) => [row.querySelector('dt').textContent.trim(), row.querySelector('dd').textContent.trim()]))))
const margins = (page) => page.evaluate(() => { const main = document.querySelector('.app-shell > main').getBoundingClientRect(); const r = document.querySelector('.app-shell > main > .content').getBoundingClientRect(); return { left: Math.round(r.left - main.left), right: Math.round(main.right - r.right) } })

test('TC-UI-55: Design defaults — a tab per component, Pop-ups as a share of the window with limits, the team page layout and a person\'s own, fixed rules with their Tool Documentation, Reset asks first', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1440, height: 1000, scale: shots ? 2 : undefined })
  await page.emulateMedia({ colorScheme: 'light' })
  // The page in the Admin menu, after Pages & reports.
  const menu = (await adminGroup(page).locator('.nav-items button').allTextContents()).map((label) => label.replace(/^\W+/, '').trim())
  assert.equal(menu[menu.indexOf('Pages & reports') + 1], 'Design defaults')
  await adminGroup(page).locator('.nav-items button', { hasText: 'Design defaults' }).click()
  await page.locator('header.topbar h1', { hasText: 'Design defaults' }).waitFor()
  await indexItems(page, 'Design defaults').first().waitFor()
  assert.deepEqual((await indexItems(page, 'Design defaults').allInnerTexts()).map((label) => label.trim()), ['Page layout', 'Panels', 'Pop-ups', 'Drawers', 'Tables', 'Tabs & filters', 'Colours & type', 'Forms', 'Buttons', 'Messages', 'KPI cards', 'Charts', 'Dates & numbers', 'UI defaults'])
  // Each settable tab: its summary; each tab its fixed rules.
  await openTab(page, 'Tables')
  assert.equal((await summary(page, 'Tables'))['Alternating row colours'], 'Off')
  // UI-86 (TC-UI-71): Rows drawn at most, one limit for every table.
  assert.equal((await summary(page, 'Tables'))['Rows drawn at most'], '1,000')
  await panel(page, 'Tables').getByRole('button', { name: 'Edit…' }).click()
  await page.getByRole('dialog').getByLabel('Rows drawn at most').selectOption('200')
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal((await summary(page, 'Tables'))['Rows drawn at most'], '200')
  await openTab(page, 'Drawers')
  assert.equal((await summary(page, 'Drawers')).Drawer, '40% of the window, at least 400 px, at most 520 px')
  await openTab(page, 'KPI cards')
  assert.deepEqual(await summary(page, 'KPI cards'), { 'Tiles per row': 'Auto (by the number of tiles)', 'Room inside a tile': 'Compact' })
  assert.equal(await panel(page, 'How it looks').locator('.metric-grid article').count(), 6, 'sample tiles')
  assert.equal(await panel(page, 'How it looks').locator('.metric-grid').evaluate((grid) => getComputedStyle(grid).gridTemplateColumns.split(' ').length), 3, 'UI-55: six tiles in two rows of three')
  await openTab(page, 'Tabs & filters')
  assert.equal((await summary(page, 'Tabs & filters'))['Filter by column row'], 'Starts hidden')
  await openTab(page, 'Dates & numbers')
  assert.equal((await summary(page, 'Dates & numbers'))['Thousands separator'], 'On')
  assert.equal(await text(page.locator('.design-preview [data-sample="short"]')), '18 Dec 2026')
  await openTab(page, 'Buttons')
  assert.equal(await page.getByRole('button', { name: 'Edit…' }).count(), 0, 'Buttons: fixed rules only')
  assert.ok(await panel(page, 'Fixed rules').locator('li').count() >= 2)
  await shot(page, 'design-defaults-buttons')
  // Pop-ups: the built-in widths give 620 px on this 1440 px window; Edit… → 70% and at most 840 px: the preview first.
  await openTab(page, 'Pop-ups')
  const popupWidth = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--popup-width'))
  assert.equal(await popupWidth(), 'clamp(480px, 50vw, 620px)')
  await panel(page, 'How it looks').locator('.design-preview-popup[data-size="popupWidth"][data-width="620"]').waitFor()
  await shot(page, 'design-defaults-popups')
  await panel(page, 'Pop-ups').getByRole('button', { name: 'Edit…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the pop-up sizes' })
  assert.equal(await editor.getByRole('button', { name: 'Save' }).isDisabled(), true, 'Save waits for a change')
  await editor.getByRole('combobox', { name: 'Pop-up: Share of the window', exact: true }).selectOption('70')
  await editor.getByRole('combobox', { name: 'Pop-up: At most', exact: true }).selectOption('840')
  await editor.locator('.design-preview-popup[data-size="popupWidth"][data-width="840"]').waitFor()
  assert.equal(await popupWidth(), 'clamp(480px, 50vw, 620px)', 'nothing changes in the app before Save')
  // The screen of the preview: 70% of a 1024 px laptop is 717 px.
  await editor.getByRole('radio', { name: '1024 px' }).click()
  await editor.locator('.design-preview-popup[data-size="popupWidth"][data-width="717"]').waitFor()
  // “At least” above “At most” cannot be saved.
  await editor.getByRole('combobox', { name: 'Pop-up: At least', exact: true }).selectOption('800')
  await editor.getByRole('combobox', { name: 'Pop-up: At most', exact: true }).selectOption('560')
  await editor.getByText('Pop-up: “At least” is more than “At most”.').waitFor()
  assert.equal(await editor.getByRole('button', { name: 'Save' }).isDisabled(), true)
  await editor.getByRole('combobox', { name: 'Pop-up: At least', exact: true }).selectOption('480')
  await editor.getByRole('combobox', { name: 'Pop-up: At most', exact: true }).selectOption('840')
  await shot(page, 'design-defaults-popups-edit')
  await editor.getByRole('button', { name: 'Save' }).click()
  await editor.waitFor({ state: 'detached' })
  assert.equal(await popupWidth(), 'clamp(480px, 70vw, 840px)')
  assert.equal((await summary(page, 'Pop-ups'))['Pop-up'], '70% of the window, at least 480 px, at most 840 px')
  // A pop-up of the app is now 840 px on this window (the Reset question).
  await page.getByRole('button', { name: 'Reset to the built-in defaults…' }).click()
  const reset = page.getByRole('dialog', { name: 'Reset every design default?' })
  assert.equal(Math.round((await reset.boundingBox()).width), 840)
  await reset.getByRole('button', { name: 'Cancel' }).click()
  await reset.waitFor({ state: 'detached' })
  assert.equal(await popupWidth(), 'clamp(480px, 70vw, 840px)', 'Cancel keeps the values')
  // Page layout: the team default 0 / 40 / 0 / 40 applies to everyone without their own layout.
  await openTab(page, 'Page layout')
  await panel(page, 'Page layout').getByRole('button', { name: 'Edit…' }).click()
  const layout = page.getByRole('dialog', { name: 'Edit the team page layout' })
  await layout.getByLabel('Left (px)').fill('40')
  await layout.getByLabel('Right (px)').fill('40')
  await layout.locator('.design-preview [data-layout="10 40 10 40 border"]').waitFor()
  await shot(page, 'design-defaults-layout-edit')
  await layout.getByRole('button', { name: 'Save' }).click()
  await layout.waitFor({ state: 'detached' })
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--page-m-left') === '40px')
  assert.deepEqual(await margins(page), { left: 40, right: 40 }, 'the team default applies')
  // Look & feel names it; a person's own layout wins; Use the team default brings it back.
  await profileItem(page, 'Look & feel')
  await page.locator('.page-layout-source[data-source="team"]', { hasText: 'Team default' }).waitFor()
  assert.equal(await page.getByLabel('Left (px)').inputValue(), '40', 'the fields show the team default')
  await page.getByLabel('Left (px)').fill('12')
  await page.getByLabel('Left (px)').press('Enter')
  await page.locator('.page-layout-source[data-source="own"]').waitFor()
  assert.equal((await margins(page)).left, 12, 'their own wins')
  await page.getByRole('button', { name: 'Use the team default' }).click()
  await page.locator('.page-layout-source[data-source="team"]').waitFor()
  assert.equal((await margins(page)).left, 40)
  // A fixed rule's link opens its section of UI-STANDARDS in Documentation.
  await adminGroup(page).locator('.nav-items button', { hasText: 'Design defaults' }).click()
  await openTab(page, 'Drawers')
  await page.getByRole('button', { name: 'Read §4a in Tool Documentation →' }).click()
  await page.locator('header.topbar h1', { hasText: 'Tool Documentation' }).waitFor()
  const heading = page.locator('[id="4a-drawers"]')
  await heading.waitFor()
  assert.equal(await text(heading), '4a. Drawers')
  await page.waitForFunction(() => { const box = document.getElementById('4a-drawers').getBoundingClientRect(); return box.top >= 0 && box.top < window.innerHeight })
  // Reset for everyone: every value back to the built-in (the page remembered its tab).
  await adminGroup(page).locator('.nav-items button', { hasText: 'Design defaults' }).click()
  await panel(page, 'Fixed rules').waitFor()
  await page.getByRole('button', { name: 'Reset to the built-in defaults…' }).click()
  await reset.getByRole('button', { name: 'Reset for everyone' }).click()
  await reset.waitFor({ state: 'detached' })
  assert.equal(await popupWidth(), 'clamp(480px, 50vw, 620px)')
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--page-m-left') === '20px')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-47: a Pages & reports remembered on Design defaults opens the new page on its Tables tab', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, init: () => { localStorage.setItem('demand-planning-settings-tab-v1', 'pages'); localStorage.setItem('demand-planning-settings-section-v1', JSON.stringify({ pages: 'tables' })) } })
  await adminGroup(page).locator('.nav-items button', { hasText: 'Design defaults' }).click()
  await page.locator('.section-index-item[aria-current]', { hasText: 'Tables' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
