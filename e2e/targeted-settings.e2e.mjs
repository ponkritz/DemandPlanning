import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadSample, menuOf, navigate, openPage, openSection, profileItem, rolesFile, startApp, text } from './helpers.mjs'

// SET-46…SET-54 (TC-SET-33…TC-SET-40): targeted settings in the browser, with the synthetic sample. The item ⚙
// "Change <setting>" right after a tile / panel whose value depends on a shared setting opens a pop-up with only that
// setting (the editor Admin uses, one store, one save); the page ⚙ "Settings for <page>" lists the page's settings with
// their current value and where they count; both are shown only with a right that changes the setting (View as: the
// viewed role, read only, nothing saved) and are drawn in orange (the settings-icon tokens) in both themes. No ⚙ in the Monthly pack
// .pptx, a published HTML file or the printed page. The signed-in person is a person of the sample who counts for the
// capacity (Chen Wei, QE), so the tiles of Time Writing, My Tasks [Board] and My dashboard are shown.
// Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const person = { email: 'chen.wei@example.com', name: 'Chen Wei' }
// The DP, CP, IOCC and Content queries (read-only, never answered: 401) beside the sample's Time Writing.
const query = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'"
const view = (name) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), url: `https://azure.example.com/tfs/Collection/${encodeURIComponent(name)}`, baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: name, viewName: name, role: 'release-source', query, showInMenu: true })
const profiles = [{ id: 'tw', url: 'https://dev.azure.com/example-org/Example%20Project/_backlogs/backlog/Team%20A/Epics', token: '', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }, ...['DP', 'CP', 'IOCC', 'Content'].map(view)]
async function open({ role = 'Tool Owner', streams = false } = {}) {
  const opened = await openPage(app, { roles: role, width: 1440, height: 1000, init: ({ list, who }) => {
    localStorage.setItem('demand-planning-work-email-v1', who.email)
    localStorage.setItem('demand-planning-my-name-v1', who.name)
    if (list) localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: streams ? profiles : null, who: person } })
  await opened.page.emulateMedia({ colorScheme: 'light' })
  if (streams) {
    await opened.context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
    for (const name of ['Get started', 'Could not fetch from Azure DevOps']) {
      const dialog = opened.page.getByRole('dialog').filter({ hasText: name })
      await opened.page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
    }
  }
  await loadSample(opened.page)
  return opened
}

// A tile of a .metric-grid by its label (the ⚙ adds nothing to the label's text), and a panel by the start of its title.
const tile = (page, name) => page.locator('.metric-grid article').filter({ has: page.locator('span', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) }).first()
const panel = (page, title) => page.locator('.panel').filter({ has: page.locator('.panel-heading h2', { hasText: title }) }).first()
const change = (scope, setting) => scope.getByRole('button', { name: `Change ${setting}`, exact: true })
const pageGear = (page, name) => page.getByRole('button', { name: `Settings for ${name}`, exact: true })
// The names of the ⚙s inside a part of the page, in order.
const gearNames = (scope, selector = '.setting-gear') => scope.locator(selector).evaluateAll((list) => list.map((button) => button.getAttribute('aria-label')))
// The month of the top bar ("2026-12") and its name as the pages write it ("December 2026").
const topMonth = (page) => page.locator('header.topbar input[aria-label="Month"]').inputValue()
const monthName = (key, offset = 0) => { const [year, month] = key.split('-').map(Number); return new Date(Date.UTC(year, month - 1 + offset, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) }
const monthKey = (key, offset) => { const [year, month] = key.split('-').map(Number); return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7) }

// An item ⚙ pressed: its pop-up, titled with the setting, with the eyebrow of the page and only that setting.
async function openSetting(page, gear, title, pageName) {
  await gear.click()
  const dialog = page.getByRole('dialog', { name: title, exact: true })
  await dialog.waitFor()
  // The editor is Admin's, loaded on demand: wait for it, not for the "Loading the setting…" placeholder.
  await dialog.locator('.page-settings-body > :not(.page-settings-loading)').first().waitFor()
  assert.equal(await text(dialog.locator('.eyebrow').first()), `SETTINGS · ${pageName.toUpperCase()}`, `${title}: the eyebrow names the page`)
  assert.equal(await text(dialog.locator('.setting-head .scope-chip')), 'Applies to: Everyone · Shared in Git', `${title}: the scope chip`)
  assert.equal(await dialog.getByRole('button', { name: 'Open in Admin →', exact: true }).count(), 1, `${title}: Open in Admin →`)
  assert.equal(await dialog.locator('table.settings-list').count(), 0, `${title}: one setting, not the page’s list`)
  assert.equal(await dialog.getByRole('button', { name: /^← All settings for / }).count(), 0, `${title}: no list to go back to`)
  assert.equal(await dialog.getByRole('tab').count(), 0, `${title}: no tabs`)
  return dialog
}
// Escape closes the pop-up and the focus is back on the ⚙ that opened it.
async function closeSetting(page, dialog, gearName) {
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  await page.waitForFunction((name) => document.activeElement?.getAttribute('aria-label') === name, gearName)
}
// The labels of the fields of a form editor (a capacity setting), without their hints.
const fieldLabels = async (dialog) => { await dialog.locator('.page-settings-body label').first().waitFor(); return dialog.locator('.page-settings-body label').evaluateAll((list) => list.map((label) => [...label.childNodes].filter((node) => node.nodeType === 3 || node.classList?.contains('field-label')).map((node) => node.textContent).join('').trim())) }
const alsoUsed = async (dialog) => (await text(dialog.locator('.setting-head p').first())).replace('Applies to: Everyone · Shared in Git', '').trim()
// Admin → Capacity & time → Capacity: the summary (setting → value) and the default Month lock days.
async function capacitySummary(page) {
  await openSection(page, 'Capacity & time', 'Capacity')
  await page.locator('dl.settings-summary').first().waitFor()
  return Object.fromEntries(await page.locator('dl.settings-summary').first().locator('> div').evaluateAll((rows) => rows.map((row) => [row.querySelector('dt').textContent.trim(), row.querySelector('dd span').textContent.trim()])))
}
async function lockDays(page) {
  await openSection(page, 'Capacity & time', 'Month locks')
  await page.getByLabel('Last day to update the plan').waitFor()
  return { plan: await page.getByLabel('Last day to update the plan').inputValue(), actuals: await page.getByLabel('Last day to update actuals').inputValue(), state: await text(page.locator('.control-card').first()) + ' / ' + await text(page.locator('.control-card').nth(1)) }
}
async function changes(page) {
  await openSection(page, 'Data & history', 'Changes')
  await page.locator('.audit-row').first().waitFor()
  return (await page.locator('.audit-row').evaluateAll((rows) => rows.map((row) => `${row.querySelector('span').textContent} · ${row.querySelector('small').textContent}`)))
}
const deductionsRow = 'Standard deductions per person per month (taken off by the v3 profile, pro-rated)'

test('TC-SET-33: a Tool Owner changes Standard deductions from the ⚙ of Time Writing’s Capacity tile — only that setting, an invalid value refused with the reason — and Admin and Team Capacity show it, every other capacity setting kept', async () => {
  const { page, context, errors } = await open()
  // Pre: the values to compare with afterwards.
  const before = await capacitySummary(page), locksBefore = await lockDays(page)
  assert.equal(before[deductionsRow], 'Travel 0 h · Breaks 0 h · Meetings 0 h', 'the sample starts without standard deductions')
  await navigate(page, 'Team Capacity')
  await tile(page, 'Standard deductions (h)').locator('strong').waitFor()
  const teamBefore = await text(tile(page, 'Standard deductions (h)').locator('strong'))
  await navigate(page, 'Time Writing')
  const capacity = tile(page, 'Capacity')
  await change(capacity, 'Standard deductions').waitFor()
  await capacity.locator('strong', { hasText: /^\d+(\.\d+)?h$/ }).waitFor()
  const capacityBefore = await text(capacity.locator('strong'))
  // Step 1: the ⚙ next to the label; the pop-up holds the Standard deductions only.
  assert.equal(await capacity.locator('span').first().innerText(), 'Capacity', 'the ⚙ adds nothing to the text of the tile’s label')
  const dialog = await openSetting(page, change(capacity, 'Standard deductions'), 'Standard deductions', 'Time Writing')
  assert.equal(await alsoUsed(dialog), 'Also used by My dashboard, Team overview and Team Capacity.')
  assert.deepEqual(await fieldLabels(dialog), ['Travel (h)', 'Breaks (h)', 'Meetings (h)'], 'only the fields of the Standard deductions')
  for (const other of ['Funded hours per day', 'Overloaded above (%)', 'Has capacity below (%)', 'Team Holidays and Training Epic ID']) assert.equal(await dialog.getByLabel(other).count(), 0, `no ${other}`)
  for (const name of ['Travel (h)', 'Breaks (h)', 'Meetings (h)']) assert.equal(await dialog.getByLabel(name).inputValue(), '0', `${name}: the saved value`)
  const save = dialog.getByRole('button', { name: 'Save Standard deductions', exact: true })
  assert.equal(await dialog.getByRole('button', { name: 'Cancel', exact: true }).count(), 1, 'the editor’s own Cancel')
  assert.equal(await save.count(), 1, 'and Save Standard deductions')
  assert.equal(await dialog.getByRole('button', { name: 'Close', exact: true }).count(), 1, 'the × only: no second Close under the form')
  // Step 2: an empty value is refused with the reason; nothing is saved.
  await dialog.getByLabel('Travel (h)').fill('')
  await dialog.getByText('Travel (h): enter a number of 0 or more.', { exact: true }).waitFor()
  assert.equal(await save.isDisabled(), true, 'Save is disabled while the value cannot be saved')
  // Step 3: a valid value is saved; the pop-up stays open with the result.
  await dialog.getByLabel('Travel (h)').fill('3')
  await dialog.getByText('Travel (h): enter a number of 0 or more.', { exact: true }).waitFor({ state: 'detached' })
  await save.click()
  await dialog.getByText('Standard deductions saved here. Save to Git (bar above) so everyone gets it.', { exact: true }).waitFor()
  assert.equal(await dialog.locator('.git-bar').count(), 1, 'the Git bar of Admin, in the pop-up')
  // Step 4: Escape closes it, the focus is on the tile's ⚙ and the tile shows the new capacity.
  await closeSetting(page, dialog, 'Change Standard deductions')
  await capacity.getByText('− 3h standard deductions', { exact: false }).waitFor()
  const capacityAfter = await text(capacity.locator('strong'))
  assert.equal(parseFloat(capacityAfter), parseFloat(capacityBefore) - 3, `the Capacity tile: ${capacityBefore} less 3 h`)
  assert.equal(await capacity.locator('span').first().innerText(), 'Capacity')
  // Step 5: Team Capacity, Admin and Changes show the same change; every other capacity setting is as before.
  await navigate(page, 'Team Capacity')
  const teamTile = tile(page, 'Standard deductions (h)')
  await teamTile.locator('strong').waitFor()
  const teamAfter = await text(teamTile.locator('strong'))
  assert.notEqual(teamAfter, teamBefore, 'Team Capacity’s Standard deductions (h) follows')
  assert.ok(parseFloat(teamAfter) > parseFloat(teamBefore), `${teamBefore} → ${teamAfter}`)
  const again = await openSetting(page, change(teamTile, 'Standard deductions'), 'Standard deductions', 'Team Capacity')
  assert.equal(await again.getByLabel('Travel (h)').inputValue(), '3', 'the same store: Travel 3 in Team Capacity’s ⚙')
  await closeSetting(page, again, 'Change Standard deductions')
  const after = await capacitySummary(page)
  assert.equal(after[deductionsRow], 'Travel 3 h · Breaks 0 h · Meetings 0 h', 'Admin’s summary')
  assert.deepEqual({ ...after, [deductionsRow]: '' }, { ...before, [deductionsRow]: '' }, 'Funded hours per day, Utilization bands, NPRA maximum and the Epic are kept (KB-41)')
  assert.deepEqual(Object.keys(after), ['Team Holidays and Training Epic', 'Funded hours per day', 'Utilization bands', 'NPRA maximum', deductionsRow])
  assert.deepEqual(await lockDays(page), locksBefore, 'the Month locks are kept')
  const entries = (await changes(page)).filter((entry) => /Standard deductions/.test(entry))
  assert.deepEqual(entries, ['Update · Standard deductions per person per month: travel 3h, breaks 0h, meetings 0h'], 'one Changes entry, naming the setting only')
  // Step 6: Open in Admin → closes the pop-up and opens Admin → Capacity & time on the tab Capacity.
  await navigate(page, 'Time Writing')
  const third = await openSetting(page, change(tile(page, 'Capacity'), 'Standard deductions'), 'Standard deductions', 'Time Writing')
  await third.getByRole('button', { name: 'Open in Admin →', exact: true }).click()
  await third.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Capacity & time' }).waitFor()
  await page.getByRole('tab', { name: 'Capacity', exact: true, selected: true }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

// An On-Demand page in a mocked Git repository, published as an interactive HTML file (the app's HTML export).
const conq = { schema: 1, kind: 'on-demand-page', id: 'conq', name: 'CoNQ', description: 'Cost of Non-Quality', keyPrefix: 'CONQ',
  columns: [{ id: 'c1', name: 'Category', type: 'dropdown', options: ['Scrap', 'Rework'] }, { id: 'c2', name: 'Cost', type: 'number' }],
  rows: [['Scrap', '100'], ['Rework', '250'], ['Scrap', '40']].map(([c1, c2], index) => ({ id: `r${index + 1}`, seq: index + 1, key: `CONQ-260101-AAA${index + 2}`, cells: { c1, c2 } })),
  insights: [{ id: 'i1', title: 'Cost by category', type: 'bar', category: 'c1', measure: 'sum', value: 'c2', sort: 'value' }] }
async function publishedHtml() {
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, init: () => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    // The File System Access API: a file handle whose writes are kept for the test.
    window.__written = []
    window.showSaveFilePicker = async (options) => ({ kind: 'file', name: options.suggestedName, queryPermission: async () => 'granted', requestPermission: async () => 'granted',
      createWritable: async () => { const parts = []; return { write: async (data) => { parts.push(typeof data === 'string' ? data : await data.text()) }, close: async () => { window.__written.push(parts.join('')) } } } })
  } })
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(url.pathname)) return json({ name: 'main' })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    if (request.method() !== 'GET') return json({ message: 'Invalid request' }, 422)
    if (url.pathname.endsWith('/contents/access.json')) return json(rolesFile('Tool Owner'))
    if (url.pathname.endsWith('/contents/on-demand')) return json([{ type: 'file', name: 'conq.json', path: 'on-demand/conq.json', sha: 's1' }])
    if (url.pathname.endsWith('/contents/on-demand/conq.json')) return json({ type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(conq)).toString('base64'), sha: 's1' })
    return json({ message: 'Not Found' }, 404)
  })
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, async () => { await guide.getByRole('button', { name: 'Close', exact: true }).last().click() })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'CoNQ')
  await page.locator('code.od-key').first().waitFor()
  await (await menuOf(page, 'page CoNQ')).getByRole('menuitem', { name: 'Publish interactive HTML…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Publish interactive HTML' })
  await dialog.getByRole('button', { name: 'Publish now' }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.waitForFunction(() => window.__written.length === 1)
  const html = await page.evaluate(() => window.__written[0])
  assert.deepEqual(errors, [])
  await context.close()
  return html
}

test('TC-SET-33: no ⚙ in the Monthly pack .pptx, in an HTML export or on the printed page', async () => {
  const { page, context, errors } = await open()
  // The Monthly pack: its panel has the ⚙ on the page; the downloaded slides have none.
  await navigate(page, 'Pulse Check')
  await page.getByRole('tab', { name: /^Monthly pack/ }).click()
  const pack = page.locator('.pack-panel')
  await change(pack, 'Monthly pack setup').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), pack.getByRole('button', { name: 'Download .pptx' }).click()])
  const slides = readFileSync(await download.path()).toString('utf8')
  assert.ok(slides.includes('<a:t>KPI Pulse</a:t>'), 'the text of the slides can be read')
  assert.ok(!slides.includes('⚙'), 'no ⚙ glyph in the .pptx')
  assert.ok(!/Change (Monthly pack setup|Release counts|NPRA maximum|Standard deductions)|Settings for Pulse Check|settings-gear|setting-gear/.test(slides), 'no “Change …” / “Settings for …” text in the .pptx')
  // An HTML export (Publish interactive HTML… of an On-Demand page): the file has no ⚙ button and no ⚙ text.
  const html = await publishedHtml()
  assert.ok(html.includes('CONQ-260101-AAA2') && html.includes('Cost by category'), 'the published file holds the page')
  // The file carries the app's style sheet (the rule that draws the glyph is in it), so it is opened and looked at:
  // nothing in it is a ⚙ — no button of that class or name, and no ⚙ in what it shows on any of its tabs.
  const dir = mkdtempSync(join(tmpdir(), 'dph-targeted-'))
  writeFileSync(join(dir, 'conq.html'), html)
  const offline = await app.browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await offline.route(/^(?!file:)/, (route) => route.abort())
  const file = await offline.newPage()
  await file.goto(pathToFileURL(join(dir, 'conq.html')).href)
  await file.locator('.pv-header').waitFor()
  const tabs = file.getByRole('tab')
  for (let index = 0; index < Math.max(1, await tabs.count()); index++) {
    if (await tabs.count()) { await tabs.nth(index).click(); await file.locator('[role="tab"][aria-selected="true"]').nth(0).waitFor() }
    assert.equal(await file.locator('.settings-gear, .setting-gear').count(), 0, 'no ⚙ button in the HTML file')
    assert.equal(await file.getByRole('button', { name: /^(Change |Settings for )/ }).count(), 0, 'no “Change …” / “Settings for …” button in the HTML file')
    assert.ok(!(await file.locator('body').innerText()).includes('⚙'), 'no ⚙ glyph in what the HTML file shows')
  }
  await offline.close()
  rmSync(dir, { recursive: true, force: true })
  // The printed page: Time Writing has its four ⚙s on the screen and none in print; the tile prints as before.
  await navigate(page, 'Time Writing')
  const capacity = tile(page, 'Capacity')
  await change(capacity, 'Standard deductions').waitFor()
  await page.locator('.act-absence-head').waitFor()
  const shown = (selector) => page.locator(selector).evaluateAll((list) => list.map((button) => `${button.getAttribute('aria-label')}: ${getComputedStyle(button).display === 'none' ? 'hidden' : 'shown'}`))
  assert.deepEqual(await shown('.settings-gear'), ['Settings for Time Writing: shown', 'Change Standard deductions: shown', 'Change Month locks: shown', 'Change Holidays and common activities: shown'])
  const onScreen = await text(capacity)
  await page.emulateMedia({ media: 'print' })
  assert.deepEqual(await shown('.settings-gear'), ['Settings for Time Writing: hidden', 'Change Standard deductions: hidden', 'Change Month locks: hidden', 'Change Holidays and common activities: hidden'], 'no ⚙ on the printed page')
  assert.equal(await page.locator('.settings-gear').evaluateAll((list) => list.filter((button) => button.getBoundingClientRect().width > 0).length), 0, 'a hidden ⚙ takes no room in print')
  assert.equal(await text(capacity), onScreen, 'the tile prints its label and value as before')
  await page.emulateMedia({ media: 'screen' })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SET-34: the item ⚙s of Time Writing and My Tasks [Board] open Month locks, Holidays and common activities and the Team Holidays and Training Epic', async () => {
  const { page, context, errors } = await open()
  await navigate(page, 'Time Writing')
  const month = await topMonth(page), label = monthName(month)
  const deadline = page.locator('.act-tile-deadline')
  await change(deadline, 'Month locks').waitFor()
  assert.match(await text(deadline.locator('.act-deadline-head')), /^(Plan|Actuals): last day$/, 'the ⚙ adds nothing to the tile’s label')
  // Step 1: the "last day" tile → Month locks of the month of the top bar; used on Time Writing only.
  const locks = await openSetting(page, change(deadline, 'Month locks'), 'Month locks', 'Time Writing')
  await locks.getByRole('heading', { name: new RegExp(`^Locks of ${label}`) }).waitFor()
  assert.equal(await alsoUsed(locks), '', 'no “Also used by” line: Month locks count on Time Writing only')
  assert.match(await locks.getByLabel('Last day to update the plan').inputValue(), /^\d+$/, 'the default last day to update the plan')
  assert.match(await locks.getByLabel('Last day to update actuals').inputValue(), /^\d+$/, 'the default last day to update actuals')
  assert.equal(await locks.getByLabel(`Planning last day to update of ${label}`).inputValue().then((value) => value.slice(0, 7)), month, 'the plan’s date of the month shown')
  assert.equal(await locks.getByLabel(`Actuals last day to update of ${label}`).inputValue().then((value) => value.slice(0, 7)), monthKey(month, 1), 'the actuals’ date: in the next month')
  assert.equal(await locks.getByRole('button', { name: 'Lock now', exact: true }).count(), 2)
  assert.equal(await locks.getByLabel('Travel (h)').count(), 0, 'no other setting')
  await closeSetting(page, locks, 'Change Month locks')
  // Step 2: the Leave and holidays block (ACT-38: the holidays are shown there only) → Holidays and common activities,
  // without the bucket rules of the same Admin section.
  const holidaysCard = page.locator('.act-absence-head')
  assert.equal(await text(holidaysCard.locator('.act-absence-title')), 'Leave and holidays', 'the ⚙ adds nothing to the block’s title')
  const holidays = await openSetting(page, change(holidaysCard, 'Holidays and common activities'), 'Holidays and common activities', 'Time Writing')
  await holidays.getByRole('button', { name: '＋ Map an Epic or Feature…', exact: true }).waitFor()
  assert.deepEqual(await holidays.locator('.page-settings-body .panel-heading h2').evaluateAll((list) => list.map((heading) => heading.childNodes[0].textContent.trim())), ['Holidays and common activities'], 'that list and nothing else')
  assert.equal(await holidays.getByText('Bucket rules', { exact: true }).count(), 0, 'not the Hour classification of the same Admin section')
  await closeSetting(page, holidays, 'Change Holidays and common activities')
  // Step 4: three item ⚙s and the page ⚙, last in the page actions — none named "Settings for …" inside a tile.
  assert.deepEqual(await gearNames(page.locator('.content')), ['Change Standard deductions', 'Change Month locks', 'Change Holidays and common activities'])
  assert.equal(await pageGear(page, 'Time Writing').count(), 1, 'one page ⚙')
  assert.deepEqual(await page.locator('.page-toolbar button').evaluateAll((list) => list.map((button) => button.getAttribute('aria-label') ?? button.textContent)).then((names) => names.at(-1)), 'Settings for Time Writing', 'last in the page actions')
  assert.equal(await deadline.getByRole('button', { name: /^Settings for / }).count(), 0, 'no page ⚙ inside the “last day” tile')
  // Step 3: My Tasks [Board] — the tile "<month> tasks missing" → the Team Holidays and Training Epic, one field.
  await navigate(page, 'My Tasks [Board]')
  const missing = tile(page, `${label} tasks missing`)
  await change(missing, 'Team Holidays and Training Epic').waitFor()
  const epic = await openSetting(page, change(missing, 'Team Holidays and Training Epic'), 'Team Holidays and Training Epic', 'My Tasks [Board]')
  assert.deepEqual(await fieldLabels(epic), ['Team Holidays and Training Epic ID'], 'the one field')
  assert.equal(await epic.locator('.page-settings-body input').count(), 1)
  assert.equal(await alsoUsed(epic), 'Also used by Time Writing, My dashboard and Team Capacity.')
  assert.equal(await epic.getByLabel('Funded hours per day').count(), 0, 'no Funded hours per day')
  await closeSetting(page, epic, 'Change Team Holidays and Training Epic')
  assert.deepEqual(await gearNames(page.locator('.content')), ['Change Team Holidays and Training Epic'], 'My Tasks [Board] has one item ⚙')
  assert.equal(await pageGear(page, 'My Tasks [Board]').count(), 1)
  assert.deepEqual(errors, [])
  await context.close()
})

// Team overview: a tab of the page, and the insights (insightThresholds.ts groups) a thresholds pop-up shows.
const overviewTab = async (page, name) => { const tab = page.locator('.content').getByRole('tab', { name, exact: true }); await tab.click(); await page.locator('.content [role="tab"][aria-selected="true"]', { hasText: name }).waitFor() }
const insightNames = ['Month-end forecast', 'Plan accuracy', 'Stream momentum', 'Resilience', 'Unusual months', 'Plan health', 'Persistent overload', 'Concentration']
const shownInsights = (dialog) => dialog.locator('.page-settings-body table tbody tr').evaluateAll((rows, names) => [...new Set(rows.map((row) => row.cells[0].textContent.trim()).filter((name) => names.includes(name)))], insightNames)

test('TC-SET-35: the item ⚙s of My dashboard and Team overview — the tiles, one insight’s thresholds only and the profile line', async () => {
  const { page, context, errors } = await open()
  // Step 1: My dashboard — Planned → Standard deductions, Utilization → Utilization bands, My open work → the Epic.
  await navigate(page, 'My dashboard')
  await page.locator('.content').getByRole('heading', { name: /^My hours · / }).waitFor()
  // MYD-35: the Planned and Utilization tiles are the table now; their item ⚙s sit on the My hours panel title.
  const planned = panel(page, /^My hours/)
  await change(planned, 'Standard deductions').waitFor()
  const deductions = await openSetting(page, change(planned, 'Standard deductions'), 'Standard deductions', 'My dashboard')
  assert.deepEqual(await fieldLabels(deductions), ['Travel (h)', 'Breaks (h)', 'Meetings (h)'])
  await closeSetting(page, deductions, 'Change Standard deductions')
  const bands = await openSetting(page, change(planned, 'Utilization bands'), 'Utilization bands', 'My dashboard')
  assert.deepEqual(await fieldLabels(bands), ['Overloaded above (%)', 'Has capacity below (%)', 'Planning not completed below (% of available)', 'Actuals not completed below (% of plan)'], 'the bands only (CAP-82, CAP-84: with Planning not completed and Actuals not completed below)')
  await closeSetting(page, bands, 'Change Utilization bands')
  const openWork = panel(page, /^My open work/)
  const epic = await openSetting(page, change(openWork.locator('.panel-heading h2'), 'Team Holidays and Training Epic'), 'Team Holidays and Training Epic', 'My dashboard')
  assert.deepEqual(await fieldLabels(epic), ['Team Holidays and Training Epic ID'])
  await closeSetting(page, epic, 'Change Team Holidays and Training Epic')
  assert.deepEqual(await gearNames(page.locator('.content')), ['Change Standard deductions', 'Change Utilization bands', 'Change Team Holidays and Training Epic'], 'My dashboard: these three, no other block has a ⚙')
  // Step 2: Team overview — Planned utilization → Utilization bands, Unplanned capacity → Standard deductions; the
  // other tiles of the row have none (once per setting in a row).
  await navigate(page, 'Team overview')
  const row = page.locator('.metric-grid').first()
  await change(tile(page, 'Planned utilization'), 'Utilization bands').waitFor()
  assert.deepEqual(await gearNames(row), ['Change Utilization bands', 'Change Standard deductions'])
  assert.ok(await row.locator('article').count() > 2, 'the row has more tiles than ⚙s')
  const overviewBands = await openSetting(page, change(tile(page, 'Planned utilization'), 'Utilization bands'), 'Utilization bands', 'Team overview')
  assert.deepEqual(await fieldLabels(overviewBands), ['Overloaded above (%)', 'Has capacity below (%)', 'Planning not completed below (% of available)', 'Actuals not completed below (% of plan)'])
  await closeSetting(page, overviewBands, 'Change Utilization bands')
  const overviewDeductions = await openSetting(page, change(tile(page, 'Unplanned capacity'), 'Standard deductions'), 'Standard deductions', 'Team overview')
  assert.deepEqual(await fieldLabels(overviewDeductions), ['Travel (h)', 'Breaks (h)', 'Meetings (h)'])
  await closeSetting(page, overviewDeductions, 'Change Standard deductions')
  // Step 3: the ⚙ after the title of each insight opens the thresholds of that insight only.
  const insights = [
    ['Plan quality', /^How healthy is the plan\?/, 'Plan health', ['Plan health']],
    ['Plan quality', /^How well do plans predict the hours\?/, 'Plan accuracy', ['Plan accuracy']],
    ['Capacity and workload', /^Where .+ is heading/, 'Month-end forecast', ['Month-end forecast']],
    ['Capacity and workload', /^Which months stand out for a person\?/, 'Unusual months', ['Unusual months']],
    ['Capacity and workload', /^Repeated overload & concentration/, 'Persistent overload and Concentration', ['Persistent overload', 'Concentration']],
    ['Streams', /^Which streams gain or lose effort\?/, 'Stream momentum', ['Stream momentum']],
    ['Streams', /^Where does the team depend on one person\?/, 'Resilience', ['Resilience']],
  ]
  for (const [tab, title, setting, groups] of insights) {
    await overviewTab(page, tab)
    const heading = panel(page, title).locator('.panel-heading h2')
    await change(heading, `Insight thresholds: ${setting}`).waitFor()
    const dialog = await openSetting(page, change(heading, `Insight thresholds: ${setting}`), `Insight thresholds: ${setting}`, 'Team overview')
    assert.deepEqual(await shownInsights(dialog), groups, `${setting}: the thresholds of that insight only`)
    if (setting === 'Plan health') {
      // Its two point values, no field of another insight; "Use built-in values" is its own.
      await dialog.getByRole('button', { name: 'Edit insight thresholds', exact: true }).click()
      await dialog.getByRole('button', { name: 'Use built-in values', exact: true }).waitFor()
      assert.deepEqual(await dialog.locator('.page-settings-body input').evaluateAll((list) => list.map((input) => input.getAttribute('aria-label'))), ['Plan health: Green from', 'Plan health: Amber from'])
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
      await dialog.getByRole('button', { name: 'Edit insight thresholds', exact: true }).waitFor()
    }
    await closeSetting(page, dialog, `Change Insight thresholds: ${setting}`)
  }
  // Step 4: Utilization — the profile line → Calculation profiles (the Admin panel).
  await overviewTab(page, 'Utilization')
  const line = page.locator('.content span', { hasText: /^Profile: .+ · live figures$/ }).last()
  await change(line, 'Calculation profiles').waitFor()
  const profilesDialog = await openSetting(page, change(line, 'Calculation profiles'), 'Calculation profiles', 'Team overview')
  await profilesDialog.getByRole('table', { name: 'Calculation profiles' }).waitFor()
  await closeSetting(page, profilesDialog, 'Change Calculation profiles')
  // Step 6: Old Calculation — no ⚙ in the tab (Standard Hours and groups are edited in place): only the two of the tiles.
  await overviewTab(page, 'Old Calculation')
  await page.locator('.content [role="tab"][aria-selected="true"]', { hasText: 'Old Calculation' }).waitFor()
  assert.deepEqual(await gearNames(page.locator('.content')), ['Change Utilization bands', 'Change Standard deductions'], 'Old Calculation adds no ⚙')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SET-36: the item ⚙s of Team Capacity open the setting behind each tile', async () => {
  // The Admin role holds the capacity rights.
  const { page, context, errors } = await open({ role: 'Admin' })
  // Step 1: Team Capacity — five tiles, five settings (CAP-82: the Actual work tile → Utilization bands with Actuals not completed below).
  await navigate(page, 'Team Capacity')
  await change(tile(page, 'Standard deductions (h)'), 'Standard deductions').waitFor()
  const deductions = await openSetting(page, change(tile(page, 'Standard deductions (h)'), 'Standard deductions'), 'Standard deductions', 'Team Capacity')
  assert.deepEqual(await fieldLabels(deductions), ['Travel (h)', 'Breaks (h)', 'Meetings (h)'])
  await closeSetting(page, deductions, 'Change Standard deductions')
  const hours = await openSetting(page, change(tile(page, 'Full capacity (h)'), 'Funded hours per day'), 'Funded hours per day', 'Team Capacity')
  assert.deepEqual(await fieldLabels(hours), ['Funded hours per day'], 'one field')
  assert.equal(await hours.locator('.page-settings-body input').count(), 1)
  await closeSetting(page, hours, 'Change Funded hours per day')
  const holidays = await openSetting(page, change(tile(page, 'Holidays (h)'), 'Holidays and common activities'), 'Holidays and common activities', 'Team Capacity')
  await holidays.getByRole('button', { name: '＋ Map an Epic or Feature…', exact: true }).waitFor()
  assert.equal(await holidays.getByText('Bucket rules', { exact: true }).count(), 0)
  await closeSetting(page, holidays, 'Change Holidays and common activities')
  const rules = await openSetting(page, change(tile(page, 'PTO (h)'), 'Hour classification'), 'Hour classification', 'Team Capacity')
  await rules.getByRole('button', { name: 'Edit bucket rules', exact: true }).waitFor()
  assert.deepEqual(await rules.locator('.page-settings-body .panel-heading h2').evaluateAll((list) => list.map((heading) => heading.childNodes[0].textContent.trim())), ['Bucket rules'], 'the bucket rules, without the holidays list')
  assert.equal(await rules.getByRole('button', { name: '＋ Map an Epic or Feature…', exact: true }).count(), 0)
  await closeSetting(page, rules, 'Change Hour classification')
  const actualBands = await openSetting(page, change(tile(page, 'Actual work (h)'), 'Utilization bands'), 'Utilization bands', 'Team Capacity')
  assert.deepEqual(await fieldLabels(actualBands), ['Overloaded above (%)', 'Has capacity below (%)', 'Planning not completed below (% of available)', 'Actuals not completed below (% of plan)'])
  await closeSetting(page, actualBands, 'Change Utilization bands')
  assert.deepEqual((await gearNames(page.locator('.content'))).sort(), ['Change Funded hours per day', 'Change Holidays and common activities', 'Change Hour classification', 'Change Standard deductions', 'Change Utilization bands'])
  // Step 2: the page has its page ⚙, last in the page actions.
  for (const name of ['Team Capacity']) {
    await pageGear(page, name).waitFor()
    assert.equal(await pageGear(page, name).count(), 1)
    assert.equal(await page.locator('.page-toolbar button').evaluateAll((list) => list.map((button) => button.getAttribute('aria-label') ?? button.textContent).at(-1)), `Settings for ${name}`, `${name}: last in the page actions`)
  }
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SET-37: on Pulse Check the ⚙ of a stream’s Release counts, of the NPRA table and of the Monthly pack open that setting only', async () => {
  const { page, context, errors } = await open({ streams: true })
  await navigate(page, 'Pulse Check')
  const month = await topMonth(page)
  // Step 1: Releases (the month before the top bar's) and Current month releases — CP, DP and IOCC, no other stream.
  for (const [tab, shown] of [[/^Releases · /, monthKey(month, -1)], [/^Current month releases · /, month]]) {
    await page.getByRole('tab', { name: tab }).click()
    const quadrant = (stream) => page.locator('.release-quadrant').filter({ has: page.locator('.panel-heading h2', { hasText: new RegExp(`^${stream}`) }) }).first()
    await change(quadrant('Digital Platform'), 'Release counts of Digital Platform').waitFor()
    assert.equal(await text(page.getByRole('tab', { selected: true }).first()), `${tab.source.slice(1, -3)} · ${monthName(shown)}`, 'the tab names its month')
    assert.deepEqual((await gearNames(page.locator('.content'))).sort(), ['Change Release counts of Clinical Platform', 'Change Release counts of Digital Platform', 'Change Release counts of Interoperability'], 'CP, DP and IOCC have their own ⚙; a stream without Release counts has none')
    assert.ok(await page.locator('.release-quadrant').count() > 3, 'more streams than ⚙s')
    assert.equal(await quadrant('Content').count(), 1, 'Content has its panel')
    assert.equal(await quadrant('Content').locator('.settings-gear').count(), 0, 'and no ⚙ (no Release counts)')
    const dialog = await openSetting(page, change(quadrant('Digital Platform'), 'Release counts of Digital Platform'), 'Release counts of Digital Platform', 'Pulse Check')
    const stream = dialog.getByLabel('Stream for entered counts'), counted = dialog.getByLabel('Month for entered counts')
    assert.equal(await stream.inputValue(), 'DP'); assert.equal(await stream.isDisabled(), true, 'the stream is fixed')
    assert.equal(await counted.inputValue(), shown, 'the month the tab shows'); assert.equal(await counted.isDisabled(), true, 'the month is fixed')
    assert.equal(await alsoUsed(dialog), 'Also used by Team overview, Team Capacity and the Release Details pages.', 'CAP-89: the Delivery tile of Team Capacity too')
    await closeSetting(page, dialog, 'Change Release counts of Digital Platform')
  }
  // Step 2: Last month — the NPRA table → the one field NPRA maximum.
  await page.getByRole('tab', { name: /^Last month · / }).click()
  const npraPanel = panel(page, new RegExp(`^NPRA · ${monthName(month, -1)}`))
  await change(npraPanel, 'NPRA maximum').waitFor()
  const npra = await openSetting(page, change(npraPanel, 'NPRA maximum'), 'NPRA maximum', 'Pulse Check')
  assert.deepEqual(await fieldLabels(npra), ['NPRA maximum per person per month (h)'])
  assert.equal(await npra.locator('.page-settings-body input').count(), 1, 'one field')
  await closeSetting(page, npra, 'Change NPRA maximum')
  assert.deepEqual(await gearNames(page.locator('.content')), ['Change NPRA maximum'], 'Last month: this ⚙ only')
  // Step 3: Monthly pack → the Monthly pack setup panel of Admin.
  await page.getByRole('tab', { name: /^Monthly pack · / }).click()
  const packPanel = page.locator('.pack-panel')
  await change(packPanel, 'Monthly pack setup').waitFor()
  const pack = await openSetting(page, change(packPanel, 'Monthly pack setup'), 'Monthly pack setup', 'Pulse Check')
  for (const heading of ['Slide lines', 'KPI Pulse rows']) await pack.getByRole('heading', { name: heading, exact: true }).waitFor()
  assert.equal(await pack.getByLabel('Capabilities bullet label').count(), 1)
  assert.equal(await pack.getByLabel('Stream for entered counts').count(), 0, 'no other setting')
  assert.equal(await alsoUsed(pack), '')
  await closeSetting(page, pack, 'Change Monthly pack setup')
  assert.deepEqual(await gearNames(page.locator('.content')), ['Change Monthly pack setup'])
  assert.deepEqual(errors, [])
  await context.close()
})

// The rows of a page ⚙'s list: [Setting, Now, Where it counts on this page].
async function settingsList(page, name) {
  await pageGear(page, name).click()
  const dialog = page.getByRole('dialog', { name: `Settings for ${name}`, exact: true })
  await dialog.locator('table.settings-list tbody tr').first().waitFor()
  assert.equal(await text(dialog.locator('.eyebrow').first()), `SETTINGS · ${name.toUpperCase()}`)
  assert.deepEqual(await dialog.locator('table.settings-list thead th').allInnerTexts().then((list) => list.map((cell) => cell.trim().toLowerCase())), ['setting', 'now', 'where it counts on this page'])
  assert.equal(await dialog.getByRole('tab').count(), 0, `${name}: a list, no tabs`)
  return { dialog, rows: await dialog.locator('table.settings-list tbody tr').evaluateAll((rows) => rows.map((row) => [...row.cells].map((cell) => cell.textContent.trim()))) }
}

test('TC-SET-38: Settings for My dashboard and Team Capacity list their settings with the current value and where it counts', async () => {
  // The Admin role: every capacity right.
  const { page, context, errors } = await open({ role: 'Admin' })
  const deductions = 'Travel 0 h · Breaks 0 h · Meetings 0 h', bands = 'Overloaded above 100% · has capacity below 80% · planning not completed below 50% of available · actuals not completed below 50% of plan'
  const expected = {
    'My dashboard': [
      ['Standard deductions', deductions, 'My hours: the Standard deductions (h) and Available (h) columns'], ['Funded hours per day', '8 h', 'My hours: the Full capacity (h) and Available (h) columns'], ['Utilization bands', bands, 'My hours: Plan status, Actual status and when the utilization turns red'],
      ['Calculation profiles', 'Default: v3 — Current with standard deductions', 'How the capacity is worked out'], ['Hour classification', 'Built-in words and tags', 'Which hours count as absence, training or NPRA'],
      ['Holidays and common activities', '0 entries', 'Holidays taken off the capacity'], ['Team Holidays and Training Epic', '#37778', 'My open work: work under it is left out'],
    ],
    'Team Capacity': [
      ['Standard deductions', deductions, 'The tile and column Standard deductions (h)'], ['Funded hours per day', '8 h', 'Full capacity (h)'], ['Holidays and common activities', '0 entries', 'Holidays (h)'],
      ['Hour classification', 'Built-in words and tags', 'PTO (h): which Tasks are PTO'], ['Capacity roles', 'Built-in', 'Who is left out of the capacity'], ['Team Holidays and Training Epic', '#37778', 'Leave under it counts as PTO'],
      ['Utilization bands', bands, 'Plan status, Actual status, the utilization colours, Planning not completed and Actuals not completed (the Actual work tile)'],
      // CAP-89: the settings of Team overview's tiles and tabs, now on Team Capacity too.
      ['Calculation profiles', 'Default: v3 — Current with standard deductions', 'How the utilization is worked out'],
      ['Insight thresholds: Month-end forecast', '10 %', 'Where the month is heading'], ['Insight thresholds: Plan accuracy', '15 % · 20 %', 'How well do plans predict the hours?'],
      ['Insight thresholds: Stream momentum', '3 months · 20 % · 8 h', 'Which streams gain or lose effort?'], ['Insight thresholds: Resilience', '80 % · 90 %', 'Where does the team depend on one person?'],
      ['Insight thresholds: Unusual months', '50 % · 8 h · 3 months', 'Which months stand out for a person?'], ['Insight thresholds: Plan health', '75 points · 50 points', 'How healthy is the plan?'],
      ['Insight thresholds: Persistent overload', '3 months', 'Repeated overload & concentration'], ['Insight thresholds: Concentration', '20 %', 'Repeated overload & concentration'],
      ['Release counts', '—', 'The Delivery tile'],
    ],
  }
  for (const [name, rows] of Object.entries(expected)) {
    await navigate(page, name)
    await pageGear(page, name).waitFor()
    const list = await settingsList(page, name)
    assert.deepEqual(list.rows, rows, `${name}: its settings in order, each with its value now and where it counts`)
    for (const personal of ['Design defaults', 'My templates', 'My bulk creation Epics']) assert.ok(!list.rows.some((entry) => entry[0] === personal), `${name}: no ${personal}`)
    if (name === 'My dashboard') {
      // One click: the editor in the same pop-up, ← back to the list with the focus on the row that was opened.
      await list.dialog.locator('table.settings-list').getByRole('button', { name: 'Utilization bands', exact: true }).click()
      await list.dialog.getByLabel('Overloaded above (%)').waitFor()
      assert.deepEqual(await fieldLabels(list.dialog), ['Overloaded above (%)', 'Has capacity below (%)', 'Planning not completed below (% of available)', 'Actuals not completed below (% of plan)'])
      assert.equal(await list.dialog.getByRole('button', { name: 'Open in Admin →', exact: true }).count(), 1)
      await list.dialog.getByRole('button', { name: '← All settings for My dashboard', exact: true }).click()
      await list.dialog.locator('table.settings-list').waitFor()
      await page.waitForFunction(() => document.activeElement?.getAttribute('data-setting') === 'bands')
    }
    await page.keyboard.press('Escape')
    await list.dialog.waitFor({ state: 'detached' })
    await page.waitForFunction((label) => document.activeElement?.getAttribute('aria-label') === label, `Settings for ${name}`)
  }
  assert.deepEqual(errors, [])
  await context.close()
})

// View as a role: from the profile menu, or with Change in the banner while View as is on.
async function viewAs(page, role) {
  const banner = page.locator('.view-as-banner')
  if (await banner.count()) await banner.getByRole('button', { name: 'Change', exact: true }).click()
  else await profileItem(page, 'View as…')
  const dialog = page.getByRole('dialog', { name: 'View as' })
  await dialog.getByRole('radio', { name: 'A role' }).check()
  await dialog.getByRole('combobox', { name: 'Role' }).selectOption(role)
  await dialog.getByRole('button', { name: 'View as', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await banner.getByText(`Viewing as the role ${role}`, { exact: false }).waitFor()
}

test('TC-SET-39: View as a Team Member shows no ⚙; View as a role with the right opens the pop-up read only and nothing is saved', async () => {
  const { page, context, errors } = await open({ streams: true })
  // Pre: the saved values and the Changes list.
  const before = await capacitySummary(page), locksBefore = await lockDays(page), changesBefore = await changes(page)
  await navigate(page, 'Time Writing')
  await change(tile(page, 'Capacity'), 'Standard deductions').waitFor()
  // Step 2: View as a Team Member — the viewed role decides: no ⚙ on its pages.
  await viewAs(page, 'Team Member')
  for (const name of ['Time Writing', 'My Tasks [Board]', 'Digital Platform']) {
    await navigate(page, name)
    await page.locator('header.topbar h1', { hasText: name }).waitFor()
    await page.locator('.content').first().waitFor()
    if (name === 'Time Writing') await tile(page, 'Capacity').locator('strong').waitFor()
    assert.equal(await page.getByRole('button', { name: /^Settings for / }).count(), 0, `${name}: no page ⚙ as a Team Member`)
    assert.equal(await page.locator('.settings-gear').count(), 0, `${name}: no item ⚙ either`)
  }
  await navigate(page, 'Time Writing')
  assert.equal(await tile(page, 'Capacity').locator('span').first().innerText(), 'Capacity', 'the tile shows its label and value as before')
  // Step 3: View as the Admin role (it may change the capacity settings): its ⚙s are shown, the pop-up is read only.
  await viewAs(page, 'Admin')
  await navigate(page, 'Time Writing')
  const capacity = tile(page, 'Capacity')
  await change(capacity, 'Standard deductions').waitFor()
  assert.deepEqual(await gearNames(page.locator('main'), '.settings-gear'), ['Settings for Time Writing', 'Change Standard deductions', 'Change Month locks', 'Change Holidays and common activities'])
  const deductions = await openSetting(page, change(capacity, 'Standard deductions'), 'Standard deductions', 'Time Writing')
  assert.equal(await text(deductions.locator('.setting-read-only')), 'Viewing as the role Admin: read only — nothing is saved to Git.')
  await deductions.getByText('Viewing as someone else: read only, nothing is saved.', { exact: true }).waitFor()
  for (const name of ['Travel (h)', 'Breaks (h)', 'Meetings (h)']) assert.equal(await deductions.getByLabel(name).isDisabled(), true, `${name} is disabled`)
  assert.equal(await deductions.getByRole('button', { name: 'Save Standard deductions', exact: true }).isDisabled(), true, 'Save is disabled')
  assert.equal(await deductions.getByLabel('Travel (h)').inputValue(), '0')
  await closeSetting(page, deductions, 'Change Standard deductions')
  // A setting that is not a form (Month locks: saved as it is changed) is read only too: every control disabled.
  const locks = await openSetting(page, change(page.locator('.act-tile-deadline'), 'Month locks'), 'Month locks', 'Time Writing')
  assert.equal(await text(locks.locator('.setting-read-only')), 'Viewing as the role Admin: read only — nothing is saved to Git.')
  assert.equal(await locks.locator('fieldset.plain-fieldset:disabled').count(), 1, 'the editor is in a disabled fieldset')
  const lockNow = locks.getByRole('button', { name: 'Lock now', exact: true })
  assert.equal(await lockNow.count(), 2)
  for (let index = 0; index < 2; index++) assert.equal(await lockNow.nth(index).isDisabled(), true, 'Lock now is disabled')
  const planDay = locks.getByLabel('Last day to update the plan'), actualsDay = locks.getByLabel('Last day to update actuals')
  assert.equal(await planDay.isDisabled(), true, 'the lock day of the plan is disabled')
  assert.equal(await actualsDay.isDisabled(), true, 'the lock day of the actuals is disabled')
  assert.equal(await locks.locator('.page-settings-body').locator('input, textarea, select, button').evaluateAll((list) => list.filter((control) => !control.matches(':disabled')).length), 0, 'no control of the editor can be used')
  const shownBefore = await text(locks.locator('.page-settings-body'))
  await lockNow.first().click({ force: true })
  await lockNow.first().dispatchEvent('click')
  assert.equal(await text(locks.locator('.page-settings-body')), shownBefore, 'a click on the disabled Lock now changes nothing')
  assert.equal(await planDay.inputValue(), locksBefore.plan); assert.equal(await actualsDay.inputValue(), locksBefore.actuals)
  await closeSetting(page, locks, 'Change Month locks')
  // Step 4: Exit View as — the saved values are those of Pre and Changes has no new entry.
  await page.locator('.view-as-banner').getByRole('button', { name: 'Exit View as' }).click()
  await page.locator('.view-as-banner').waitFor({ state: 'detached' })
  assert.deepEqual(await capacitySummary(page), before, 'the capacity settings are as before')
  assert.deepEqual(await lockDays(page), locksBefore, 'the Month locks are as before: no day changed, no month locked')
  assert.deepEqual(await changes(page), changesBefore, 'Changes has no new entry')
  assert.deepEqual(errors, [])
  await context.close()
})

// SET-54: colours. "rgb(217, 72, 15)" → [217, 72, 15]; the WCAG 2 contrast ratio of two colours.
const rgb = (value) => value.match(/[\d.]+/g).slice(0, 3).map(Number)
const luminance = (value) => { const [r, g, b] = rgb(value).map((channel) => { const part = channel / 255; return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (first, second) => { const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a); return (light + 0.05) / (dark + 0.05) }
// The colour tokens of the theme in use, resolved by the browser.
const tokens = (page) => page.evaluate(() => {
  const probe = document.createElement('span'); document.body.append(probe)
  const resolved = Object.fromEntries(['--settings-icon', '--settings-icon-hover', '--settings-icon-soft', '--accent', '--warning', '--surface'].map((name) => { probe.style.color = `var(${name})`; return [name, getComputedStyle(probe).color] }))
  probe.remove()
  return resolved
})
// What a button is drawn with: its colour, the colour of its CSS glyph, its border and the first background behind it.
const drawn = (button) => button.evaluate((element) => {
  const style = getComputedStyle(element)
  let behind = element, background = 'rgba(0, 0, 0, 0)'
  while (behind && /rgba\(.*, 0\)$|transparent/.test(background)) { background = getComputedStyle(behind).backgroundColor; behind = behind.parentElement }
  return { color: style.color, glyph: getComputedStyle(element, '::before').color, border: style.borderTopColor, borderWidth: parseFloat(style.borderTopWidth), own: style.backgroundColor, background, disabled: element.disabled }
})
// Wait until the button has that colour (a hover or theme change may be animated), then say how it is drawn.
async function settled(page, button, color, what, own) {
  const handle = await button.elementHandle()
  await page.waitForFunction(({ element, expected, back }) => getComputedStyle(element).color === expected && (!back || getComputedStyle(element).backgroundColor === back), { element: handle, expected: color, back: own ?? '' }).catch(() => {})
  const now = await drawn(button)
  assert.equal(now.color, color, what)
  if (own) assert.equal(now.own, own, `${what}, on its background`)
  return now
}
async function setTheme(page, theme) {
  const button = page.locator('header.topbar').getByRole('button', { name: /^Theme: / })
  for (let turn = 0; turn < 3 && await page.evaluate(() => document.documentElement.getAttribute('data-theme')) !== theme; turn++) {
    const next = (await button.getAttribute('aria-label')).match(/Switch to (\w+)\./)[1]
    await button.click()
    await page.locator('header.topbar').getByRole('button', { name: new RegExp(`^Theme: ${next}\\.`) }).waitFor()
  }
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), theme, `the ${theme} theme is on`)
}

test('TC-SET-40: every settings ⚙ is drawn in orange in the light and the dark theme — the page ⚙ solid orange (SET-57); a disabled one stays muted', async () => {
  const { page, context, errors } = await open()
  const oranges = {}
  for (const theme of ['light', 'dark']) {
    await setTheme(page, theme)
    const token = await tokens(page)
    oranges[theme] = token['--settings-icon']
    assert.notEqual(token['--settings-icon'], token['--accent'], `${theme}: not the accent colour`)
    assert.notEqual(token['--settings-icon'], token['--warning'], `${theme}: not the amber of warnings`)
    // The item ⚙ of the Capacity tile and the page ⚙ on Time Writing; the ⚙ PI Review Setup on My PI Review.
    for (const [name, gearOf, kind] of [
      ['Time Writing', () => change(tile(page, 'Capacity'), 'Standard deductions'), 'item'],
      ['Time Writing', () => pageGear(page, 'Time Writing'), 'solid'],
      ['My PI Review', () => page.getByRole('button', { name: 'PI Review Setup', exact: true }), 'page'],
    ]) {
      await navigate(page, name)
      const gear = gearOf()
      await gear.waitFor()
      const label = `${theme} · ${await gear.getAttribute('aria-label')}`
      assert.match(await gear.getAttribute('class'), /(^| )settings-gear( |$)/, `${label}: the shared class`)
      await page.mouse.move(0, 0)
      // SET-57: the page ⚙ "Settings for <page>" is filled with --settings-icon, its glyph in --surface.
      const solid = kind === 'solid'
      const rest = solid ? await settled(page, gear, token['--surface'], `${label}: the glyph in --surface on --settings-icon`, token['--settings-icon']) : await settled(page, gear, token['--settings-icon'], `${label}: the glyph in --settings-icon`)
      assert.equal(rest.disabled, false)
      if (kind === 'item') assert.equal(rest.glyph, token['--settings-icon'], `${label}: its CSS glyph too`)
      else { assert.ok(rest.borderWidth > 0, `${label}: it has a border`); assert.equal(rest.border, token['--settings-icon'], `${label}: the border in --settings-icon`) }
      assert.ok(contrast(rest.color, rest.background) >= 3, `${label}: contrast ${contrast(rest.color, rest.background).toFixed(2)}:1 of ${rest.color} on ${rest.background} is at least 3:1`)
      if (solid) { const pageBack = await gear.evaluate((element) => { let behind = element.parentElement, background = 'rgba(0, 0, 0, 0)'; while (behind && /rgba\(.*, 0\)$|transparent/.test(background)) { background = getComputedStyle(behind).backgroundColor; behind = behind.parentElement } return background }); assert.ok(contrast(rest.own, pageBack) >= 3, `${label}: the orange fill ${contrast(rest.own, pageBack).toFixed(2)}:1 against the page`) }
      // Another secondary (ghost) button of the page that can be used has another colour.
      const other = page.locator('main button.ghost:not(.settings-gear):not(:disabled)').first()
      await other.waitFor()
      assert.notEqual((await drawn(other)).color, rest.color, `${label}: not the colour of the other secondary buttons`)
      // Pointer over it, and reached with the keyboard: --settings-icon-hover on --settings-icon-soft.
      await gear.hover()
      const hover = solid ? await settled(page, gear, token['--surface'], `${label}: --surface on --settings-icon-hover on hover`, token['--settings-icon-hover']) : await settled(page, gear, token['--settings-icon-hover'], `${label}: --settings-icon-hover on --settings-icon-soft on hover`, token['--settings-icon-soft'])
      assert.ok(contrast(hover.color, hover.own) >= 3, `${label}: hover contrast ${contrast(hover.color, hover.own).toFixed(2)}:1`)
      await page.mouse.move(0, 0)
      if (solid) await settled(page, gear, token['--surface'], `${label}: back to the orange fill`, token['--settings-icon'])
      else await settled(page, gear, token['--settings-icon'], `${label}: back to --settings-icon`)
      await page.keyboard.press('Tab')
      await gear.focus()
      assert.equal(await gear.evaluate((element) => element.matches(':focus-visible')), true, `${label}: keyboard focus`)
      if (solid) await settled(page, gear, token['--surface'], `${label}: --surface on --settings-icon-hover on keyboard focus`, token['--settings-icon-hover'])
      else await settled(page, gear, token['--settings-icon-hover'], `${label}: --settings-icon-hover on --settings-icon-soft on keyboard focus`, token['--settings-icon-soft'])
      await gear.blur()
    }
    // Every settings ⚙ shown on Time Writing (the page ⚙ and the three item ⚙s) is orange.
    await navigate(page, 'Time Writing')
    await change(tile(page, 'Capacity'), 'Standard deductions').waitFor()
    await page.locator('.act-absence-head').waitFor()
    await page.mouse.move(0, 0)
    const all = page.locator('.settings-gear')
    assert.equal(await all.count(), 4)
    for (let index = 0; index < 4; index++) {
      const isPage = await all.nth(index).evaluate((element) => element.classList.contains('page-settings-gear'))
      if (isPage) await settled(page, all.nth(index), token['--surface'], `${theme}: the page ⚙ of Time Writing solid in --settings-icon`, token['--settings-icon'])
      else await settled(page, all.nth(index), token['--settings-icon'], `${theme}: ⚙ ${index + 1} of Time Writing in --settings-icon`)
    }
  }
  assert.notEqual(oranges.light, oranges.dark, 'each theme has its own orange')
  // No settings ⚙ is ever rendered disabled by the app (a person without the right gets no ⚙ at all, SET-53), so the
  // muted colour of a disabled ⚙ is covered by the L1 rule test (the colour rules apply only :not(:disabled)).
  assert.deepEqual(errors, [])
  await context.close()
})
