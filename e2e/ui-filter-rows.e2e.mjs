import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, openSampleOnGit, rolesFile, startApp } from './helpers.mjs'

// UI-43 (TC-UI-39): every filter bar, controls row and toolbar of the main pages has one control height. The sweep visits
// the pages of the synthetic sample (every page of the menu, every tab of a page, light and dark mode) and the Tool
// Validations page (Expiry list, Master list, Tool List and a manual list's own tab, Setup) with mocked GitHub and Azure
// DevOps, finds every row by the one list of row classes the shared CSS rule uses, and measures its controls (text, number,
// search and date fields, selects, MultiSelect buttons, segmented controls, buttons): all --control-height (36 px) tall and,
// on each line of the row, the same bottom (labels above) and so the same vertical centre (labels beside) within 1 px.
// Pop-ups, drawers and table cells are not rows. Synthetic data only; every step waits for what it needs, never for a time.
const seen = new Map() // location → { actions, infos }: the row buttons and heading ⓘ measured there
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const rowSelector = '.filter-bar,.pir-filters,.people-filters,.tool-expiry-window,.dash-filters,.compact-filters,.page-bar,.page-actions,.view-source-bar,.release-controls,.data-table-toolbar,.data-table-filter-line,.data-table-group-bar,.panel-heading .button-row,.button-row,.backlog-toolbar,.backlog-toolbar-actions,.query-toolbar,.tree-controls,.team-filter,.home-actions,.inline-form,.naming-row,.form-row,.connection-form,.connection-actions,.standard-hours'
// Optional screenshots (E2E_SHOTS=<folder>); the assertions never depend on them.
const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name.replace(/\W+/g, '_')}.png` }) }
const wait = async (check, what, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end;) { const value = await check(); if (value) return value; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

// The rows on the page now: [{ row, controls: [{ name, height, top, bottom }] }], for the rows with two or more controls.
const measure = (page) => page.evaluate((selector) => {
  const skip = '.modal,.drawer,[role="dialog"],table,.multi-list,.view-actions-menu,[role="menu"],[role="listbox"],[role="tooltip"]'
  const controlSelector = 'select,input:not([type="checkbox"],[type="radio"],[type="range"],[type="color"],[type="file"],[type="hidden"]),.multi-button,.segmented,button'
  const name = (element) => (element.getAttribute('aria-label') || element.textContent || element.getAttribute('placeholder') || element.type || element.tagName).replace(/\s+/g, ' ').trim().slice(0, 28)
  const found = []
  for (const row of document.querySelectorAll(selector)) {
    if (row.closest(skip) || !row.getClientRects().length) continue
    const controls = [...row.querySelectorAll(controlSelector)].filter((element) => element.getClientRects().length && !element.closest(skip) && !element.parentElement.closest('.segmented') && !element.matches('.info-button,[role="menuitem"]') && !element.closest('.data-table-filter-note'))
      .map((element) => { const box = element.getBoundingClientRect(); const style = getComputedStyle(element), field = element.matches('select,input')
        // UI-88: the room a field has for its text, and the height the text takes (1.35 × the size: the tallest system font).
        return { name: name(element), height: box.height, top: box.top, bottom: box.bottom, ...(field ? { room: element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom), text: parseFloat(style.fontSize) * 1.35 } : {}) } })
    // Plain text beside the controls of the row ("The team default: 60 days.", a count, a Wrap text box): direct children without a field or button.
    const texts = [...row.children].filter((element) => element.getClientRects().length && element.textContent.trim() && !element.matches(controlSelector) && !element.querySelector(controlSelector.replace(',button', ',button:not(.info-button)')) && element.getBoundingClientRect().height <= 44)
      .map((element) => { const box = element.getBoundingClientRect(); return { name: name(element), top: box.top, bottom: box.bottom } })
    if (controls.length >= 2) found.push({ texts, row: `${row.tagName.toLowerCase()}.${String(row.className).trim().replace(/\s+/g, '.')}`, controls })
  }
  return found
}, rowSelector)

// The tables on the page now: in the first heading row the labels share a bottom and each ⓘ stands inside its label's box (not on a
// line of its own); in the first body row every button of the Actions column is --row-action-height tall and, with the row's
// other cells, has the vertical centre of the row (the cells' content for the text cells), within 1.5 px. Returns what is off.
const measureTables = (page) => page.evaluate(() => {
  const skip = '.modal,.drawer,[role="dialog"]', off = []
  off.actions = 0; off.infos = 0
  const action = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--row-action-height'))
  const centre = (box) => box.top + box.height / 2
  for (const [index, table] of [...document.querySelectorAll('.data-table table')].entries()) {
    if (table.closest(skip) || !table.getClientRects().length) continue
    const where = `table ${index + 1} (${(table.closest('.panel')?.querySelector('h2')?.textContent ?? '').trim().slice(0, 30)})`
    const heads = [...table.querySelectorAll('thead tr:first-child .data-table-head')].filter((element) => element.getClientRects().length && element.getBoundingClientRect().height > 4)
    const bottoms = heads.map((element) => element.getBoundingClientRect().bottom)
    if (bottoms.length && Math.max(...bottoms) - Math.min(...bottoms) > 1) off.push(`${where}: heading labels' bottoms differ by ${(Math.max(...bottoms) - Math.min(...bottoms)).toFixed(1)} px`)
    for (const head of heads) for (const info of head.querySelectorAll('.info-button')) { off.infos++; const box = head.getBoundingClientRect(), mark = info.getBoundingClientRect(); if (mark.top < box.top - 1 || mark.bottom > box.bottom + 1 || head.querySelector('.sort-button')?.getBoundingClientRect().bottom < mark.top) off.push(`${where}: the ⓘ of "${head.textContent.trim().slice(0, 24)}" is not beside its label`) }
    const row = [...table.querySelectorAll('tbody tr')].find((entry) => !entry.matches('.data-table-group,.data-table-detail') && entry.getClientRects().length)
    if (!row) continue
    const middle = centre(row.getBoundingClientRect())
    for (const cell of row.cells) {
      const buttons = [...cell.querySelectorAll(':scope .button-row>button, :scope>button.ghost')].filter((element) => element.getClientRects().length)
      if (buttons.length) {
        off.actions += buttons.length
        for (const button of buttons) { const box = button.getBoundingClientRect(); if (Math.abs(box.height - action) > 0.6) off.push(`${where}: "${button.textContent.trim()}" is ${box.height.toFixed(1)} px high, not ${action}`); if (Math.abs(centre(box) - middle) > 1.5) off.push(`${where}: "${button.textContent.trim()}" is ${(centre(box) - middle).toFixed(1)} px off the row's centre`) }
        const tops = buttons.map((button) => button.getBoundingClientRect().top)
        if (Math.max(...tops) - Math.min(...tops) > 1) off.push(`${where}: the buttons of a row are not side by side (tops differ by ${(Math.max(...tops) - Math.min(...tops)).toFixed(1)} px)`)
      } else if (cell.textContent.trim() && !cell.querySelector('input,select,textarea,button')) {
        const range = document.createRange(); range.selectNodeContents(cell)
        const box = range.getBoundingClientRect()
        if (box.height && Math.abs(centre(box) - middle) > 1.5) off.push(`${where}: the cell "${cell.textContent.trim().slice(0, 20)}" is ${(centre(box) - middle).toFixed(1)} px off the row's centre`)
      }
    }
  }
  return { off: [...off], actions: off.actions, infos: off.infos }
})

// UI-44: the tab rows on the page now look like tabs — a rule under the row, boxed tabs with rounded top corners, and the chosen
// tab different from the others (its own background and an accent bar). Returns what is off.
const measureTabs = (page) => page.evaluate(() => {
  const off = []
  for (const list of document.querySelectorAll('[role="tablist"]')) {
    if (list.closest('.modal,.drawer,[role="dialog"]') || !list.getClientRects().length || !list.classList.contains('overview-tabs')) continue
    const tabs = [...list.querySelectorAll('[role="tab"]')].filter((tab) => tab.getClientRects().length)
    const name = list.getAttribute('aria-label') ?? 'tabs', row = getComputedStyle(list)
    if (!parseFloat(row.borderBottomWidth) || row.borderBottomStyle !== 'solid') off.push(`${name}: no rule under the row`)
    for (const tab of tabs) { const look = getComputedStyle(tab); if (!parseFloat(look.borderTopWidth) || !parseFloat(look.borderTopLeftRadius) || look.backgroundColor === 'rgba(0, 0, 0, 0)') off.push(`${name}: "${tab.textContent.trim()}" is not a boxed tab`) }
    const chosen = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true'), others = tabs.filter((tab) => tab !== chosen)
    if (chosen && others.length) { const on = getComputedStyle(chosen), off1 = getComputedStyle(others[0]); if (on.backgroundColor === off1.backgroundColor || on.boxShadow === 'none') off.push(`${name}: the chosen tab "${chosen.textContent.trim()}" does not stand out`) }
  }
  return off
})

// What is off in the rows: a control not 36 px high, or on one line of a row (controls whose tops are above the line's lowest
// bottom) two bottoms more than 1 px apart. Empty when every row is uniform.
const problems = (rows) => rows.flatMap(({ row, controls, texts }) => {
  const lines = []
  for (const control of [...controls].sort((a, b) => a.top - b.top || a.bottom - b.bottom)) {
    const line = lines.find((entry) => control.top < entry.floor - 2)
    if (line) { line.items.push(control); line.floor = Math.min(line.floor, control.bottom) } else lines.push({ items: [control], floor: control.bottom })
  }
  const off = controls.filter((control) => Math.abs(control.height - 36) > 0.6).map((control) => `${control.name} is ${control.height.toFixed(1)} px high`)
  off.push(...controls.filter((control) => control.room !== undefined && control.room < control.text).map((control) => `${control.name} cuts its text: ${control.room} px for ${control.text} px (UI-88)`))
  for (const { items } of lines) { const bottoms = items.map((control) => control.bottom); if (Math.max(...bottoms) - Math.min(...bottoms) > 1) off.push(`bottoms differ by ${(Math.max(...bottoms) - Math.min(...bottoms)).toFixed(1)} px: ${items.map((control) => `${control.name}@${control.bottom.toFixed(1)}`).join(', ')}`) }
  for (const text of texts) { // text beside controls shares their vertical centre (labels beside a field, §7)
    const beside = controls.filter((control) => control.top < text.bottom && control.bottom > text.top)
    if (beside.length && beside.every((control) => Math.abs((control.top + control.bottom) / 2 - (text.top + text.bottom) / 2) > 1.5)) off.push(`"${text.name}" is ${(((text.top + text.bottom) - (beside[0].top + beside[0].bottom)) / 2).toFixed(1)} px off the centre of the controls beside it`)
  }
  return off.length ? [`${row}: ${off.join('; ')}`] : []
})

// Waits until the rows on the page are uniform (a page settles for a moment after it opens) and returns how many were measured.
// UI_ROWS_WIDTH=390 measures the same pages on a phone (the window is narrowed for the measurement only, the menu needs 1440).
async function uniform(page, where) {
  const narrow = Number(process.env.UI_ROWS_WIDTH ?? 0)
  if (narrow) await page.setViewportSize({ width: narrow, height: 900 })
  try { return await settled(page, where) } finally { if (narrow) await page.setViewportSize({ width: 1440, height: 900 }) }
}
async function settled(page, where) {
  let last = [], tables = { off: [], actions: 0, infos: 0 }, before = -1
  // Uniform on two polls in a row with the same number of rows, so a page that has not drawn its rows yet is not taken for one without.
  await wait(async () => { last = await measure(page); tables = await measureTables(page); const same = last.length === before; before = last.length; const tabs = await measureTabs(page); tables.off.push(...tabs); return same && problems(last).length + tables.off.length === 0 }, `${where}: uniform filter rows and tables`).catch(() => assert.fail(`${where}\n${[...problems(last), ...tables.off].join('\n')}`))
  seen.set(where, { actions: tables.actions, infos: tables.infos })
  return last.length
}
// Every tab of the page's tab rows (sections, results), each measured once chosen.
async function everyTab(page, where, counted) {
  const tabs = page.locator('main [role="tablist"] [role="tab"], .content [role="tablist"] [role="tab"]')
  const labels = (await tabs.allInnerTexts()).map((label) => label.replace(/\s+/g, ' ').trim())
  for (const [index, label] of labels.entries()) {
    const tab = tabs.nth(index)
    if (await tab.getAttribute('aria-selected') !== 'true') { await tab.click(); await wait(async () => (await tabs.nth(index).getAttribute('aria-selected')) === 'true', `${where} → ${label} chosen`); await page.locator('.page-loading').waitFor({ state: 'detached' }) }
    await shot(page, `${where}_${label}`)
    counted.push([`${where} → ${label}`, await uniform(page, `${where} → ${label}`)])
  }
}

for (const scheme of ['light', 'dark']) {
  test(`TC-UI-39: every filter bar, controls row and toolbar of the pages of the sample has one control height (36 px) and one line (${scheme})`, { timeout: 900_000 }, async () => {
    const { page, errors } = await openSampleOnGit(app, { width: 1440, height: 900, allFilters: false })
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), scheme)
    // The menu is complete only once the access roles (access.json) are read from Git: until then the app is read-only
    // (CON-101) and the entries that need a right are not there yet (the ⋯ "Add a page to …" of a group, Import Windchill
    // export, Admin pages). The walk goes by position, so it waits for them first: taken earlier, the list is shorter, and
    // when the roles arrive mid-walk a position lands on ⋯ and its Add a page pop-up blocks the next click (KB-373).
    await page.locator('.sidebar nav button.nav-group-more').first().waitFor()
    for (const group of await page.locator('.sidebar nav button.nav-group').all()) if ((await group.getAttribute('aria-expanded')) === 'false') await group.click()
    const labels = (await page.locator('.sidebar nav button:not(.nav-group)').allInnerTexts()).map((label) => label.replace(/\s+/g, ' ').trim())
    const counted = []
    const items = page.locator('.sidebar nav button:not(.nav-group)')
    const labelAt = async (index) => (await items.nth(index).innerText()).replace(/\s+/g, ' ').trim()
    for (const [index, label] of labels.entries()) {
      if (/^⋯/.test(label) || /\bnav-playground-add\b/.test((await items.nth(index).getAttribute('class')) ?? '')) continue // ＋ Add page of My Playground opens a pop-up, not a page
      assert.equal(await labelAt(index), label, `the menu changed during the walk: position ${index + 1} is no longer ${label}`)
      await items.nth(index).click(); await page.locator('header.topbar h1').waitFor(); await page.locator('.page-loading').waitFor({ state: 'detached' })
      counted.push([label, await uniform(page, label)])
      await everyTab(page, label, counted)
    }
    const total = counted.reduce((sum, [, rows]) => sum + rows, 0)
    // The pages known to have a filter row or a table toolbar in the sample: the sweep must have found them.
    for (const wanted of [/Team Capacity/, /Team Capacity/, /Pulse Check/, /PI Review → Summary/, /Risks → Data/, /Risks → Insights/, /Time Writing/, /My PI Review/, /Backlog Health/, /Content \/ Model Releases/, /QMS-0025/, /Admin|⚙ Streams/, /⚙ Pages & reports/, /⚙ Data & history/]) assert.ok(counted.some(([where, rows]) => wanted.test(where) && rows > 0), `rows found on ${wanted}`)
    assert.ok([...seen].some(([, found]) => found.actions >= 2), 'the buttons of a table row’s Actions column were measured')
    assert.ok([...seen.values()].some((found) => found.infos >= 1), 'a heading ⓘ was measured')
    assert.ok(total >= 12, `${total} filter rows measured`)
    assert.deepEqual(errors, [])
  })
}

test('TC-UI-40: a tab has a hover tint and a focus ring, and the chosen tab is marked (light and dark)', { timeout: 120_000 }, async () => {
  for (const scheme of ['light', 'dark']) {
    const { page } = await openSampleOnGit(app, { width: 1440, height: 900, allFilters: false })
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), scheme)
    await navigate(page, 'PI Review')
    const tabs = page.getByRole('tablist', { name: 'PI Review sections' })
    await tabs.waitFor()
    const [chosen, other] = [tabs.locator('[role="tab"][aria-selected="true"]'), tabs.locator('[role="tab"][aria-selected="false"]').first()]
    const look = (tab) => tab.evaluate((element) => { const style = getComputedStyle(element); return { background: style.backgroundColor, shadow: style.boxShadow, outline: style.outlineStyle, outlineWidth: style.outlineWidth, weight: style.fontWeight } })
    const [on, off] = [await look(chosen), await look(other)]
    assert.notEqual(on.background, off.background, `${scheme}: the chosen tab has its own background`)
    assert.notEqual(on.shadow, 'none', `${scheme}: the chosen tab has an accent bar`)
    assert.equal(off.shadow, 'none')
    assert.ok(Number(on.weight) > Number(off.weight), `${scheme}: the chosen tab is bolder`)
    await other.hover()
    await wait(async () => (await look(other)).background !== off.background, `${scheme}: the hovered tab is tinted`)
    await page.mouse.move(0, 0)
    await other.focus()
    await page.keyboard.press('Shift')
    await wait(async () => (await look(other)).outline === 'solid', `${scheme}: the focused tab has a ring`)
    assert.equal((await look(other)).outlineWidth, '2px')
    await shot(page, `tabs-${scheme}`)
    await page.context().close()
  }
})

// The Tool Validations page against a mocked GitHub and Azure DevOps: the master list from the query, a manual list as a source.
const day = (offset) => { const at = new Date(); at.setUTCHours(0, 0, 0, 0); at.setUTCDate(at.getUTCDate() + offset); return at.toISOString().slice(0, 10) }
const documents = () => [
  { id: 201, title: 'Minitab 21 Validation Plan', area: 'DHP\\Tool Validations\\Minitab', iteration: 'DHP\\Release 21', due: `${day(30)}T00:00:00Z` },
  { id: 203, title: 'LabVIEW 2020 Validation Report', area: 'DHP\\Tool Validations\\LabVIEW', iteration: 'DHP\\Release 2020', due: `${day(-10)}T00:00:00Z` },
  { id: 204, title: 'Python 3.11 Validation Report', area: 'DHP\\Tool Validations', iteration: 'DHP' },
].map((entry) => ({ id: entry.id, rev: 1, fields: { 'System.Id': entry.id, 'System.Title': entry.title, 'System.WorkItemType': 'Document', 'System.State': 'Approved', 'System.AreaPath': entry.area, 'System.IterationPath': entry.iteration, 'System.TeamProject': 'DHP', ...(entry.due ? { 'Microsoft.VSTS.Scheduling.DueDate': entry.due } : {}) } }))
const register = () => JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'tool-register', name: 'Tool register', description: '', keyPrefix: 'TR', insights: [],
  columns: [{ id: 'c-tool', name: 'Tool', type: 'text', options: [], required: true }, { id: 'c-version', name: 'Version', type: 'text', options: [], required: false }, { id: 'c-due', name: 'Due date', type: 'date', options: [], required: false }],
  rows: [{ id: 'r-1', cells: { 'c-tool': 'LabVIEW', 'c-version': '2020' } }, { id: 'r-2', cells: { 'c-tool': 'Polyspace', 'c-version': 'R2024a', 'c-due': day(20) } }] })
async function mock(context, files) {
  await context.route('https://dev.azure.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const all = documents()
    if (url.pathname.endsWith('/_apis/wit/wiql')) { const query = JSON.parse(request.postData() ?? '{}').query ?? ''; return json({ workItems: /\[System\.Id\] > 0\b/.test(query) ? all.map(({ id }) => ({ id })) : [] }) }
    if (url.pathname.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: all.filter((entry) => ids.includes(entry.id)) }) }
    if (url.pathname.endsWith('/_apis/wit/fields')) return json({ value: [{ referenceName: 'Microsoft.VSTS.Scheduling.DueDate', name: 'Due Date' }] })
    return json({ value: [] })
  })
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    if (url.pathname === '/repos/example/storage/branches/main') return json({ name: 'main' })
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      files[path] = Buffer.from(JSON.parse(request.postData()).content, 'base64').toString()
      return json({ content: { sha: `v${files[path].length}` }, commit: { html_url: 'https://github.com/example/storage/commit/v1' } })
    }
    if (path === 'access.json') return json(rolesFile('Tool Owner'))
    const folder = Object.keys(files).filter((name) => name.startsWith(`${path}/`))
    if (files[path] == null && folder.length) return json(folder.map((name) => ({ type: 'file', name: name.slice(path.length + 1), path: name, sha: `s${files[name].length}` })))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
}

test('TC-UI-39: the Tool Validations Expiry list, Master list, Tool List, a manual list and Setup, and the manual list’s table page with its Edit and Hide, have one control height (36 px) and one line', { timeout: 300_000 }, async () => {
  const files = { 'on-demand/tool-register.json': register() }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: () => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-servers-v1', JSON.stringify([{ serverUrl: '', organization: 'example' }]))
    localStorage.setItem('demand-planning-server-pats-v1', JSON.stringify({ 'https://dev.azure.com/example': 'test-pat' }))
  } })
  page.addLocatorHandler(page.getByRole('dialog', { name: /Could not fetch from Azure DevOps/ }), async (dialog) => { await dialog.getByRole('button', { name: /Close|Not now|Dismiss/ }).first().click() })
  await mock(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, /Streams$/)
  const row = page.locator('.connection-panel', { hasText: 'STEP 2' }).locator('tbody tr.stream-source[data-source="Tool Validations"]')
  await row.getByRole('button', { name: 'Add query' }).click()
  const form = page.getByRole('dialog', { name: 'New connection' })
  await form.locator('label', { hasText: /^Server/ }).locator('select').selectOption('https://dev.azure.com/example')
  await form.locator('label', { hasText: /^Project/ }).locator('input').fill('DHP')
  await form.getByRole('radio', { name: 'Tool List' }).check()
  await form.locator('label.query-field textarea').fill("SELECT [System.Id], [System.Title], [System.AreaPath], [System.IterationPath], [Microsoft.VSTS.Scheduling.DueDate] FROM WorkItems WHERE [System.WorkItemType] = 'Document'")
  await form.getByRole('button', { name: 'Save and refresh data' }).click()
  await form.waitFor({ state: 'detached' })
  await wait(() => files['tool-validations.json'], 'the master list saved to Git')
  await page.locator('.sidebar nav .nav-section', { hasText: 'RELEASE DETAILS' }).locator('button:not(.nav-missing)', { hasText: 'Tool Validations' }).click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  const tabs = page.getByRole('tablist', { name: 'Result' })
  await tabs.waitFor()
  await page.locator('.panel', { has: page.locator('h2', { hasText: /^Validation expiry/ }) }).locator('tbody tr').first().waitFor()
  assert.ok(await uniform(page, 'Tool Validations → Expiry list') >= 2, 'the Expiry list has its filter rows')
  // The manual list as a source (Setup → Sources), then every tab.
  await tabs.getByRole('tab', { name: 'Setup' }).click()
  const sources = page.locator('.panel', { has: page.locator('h2', { hasText: /^Sources/ }) })
  await sources.getByRole('button', { name: '＋ Add source…' }).click()
  const add = page.getByRole('dialog', { name: 'Add a source' })
  await add.locator('label', { hasText: /^Kind/ }).locator('select').selectOption('ondemand')
  await add.getByRole('radio', { name: 'An existing table page' }).check()
  await add.locator('label', { hasText: /^Table page/ }).locator('select').selectOption('tool-register')
  await add.getByRole('radio', { name: 'Tool List' }).check()
  await add.getByRole('button', { name: 'Add source' }).click()
  await add.waitFor({ state: 'detached' })
  await tabs.getByRole('tab', { name: 'Tool register', exact: true }).waitFor()
  const counted = []
  await everyTab(page, 'Tool Validations', counted)
  assert.ok(counted.length >= 5, `the tabs Expiry list, Master list, Tool List, the source's tab and Setup measured: ${counted.map(([where]) => where).join(' | ')}`)
  // The manual list's own On-Demand table page (the product owner's photo): its rows have Edit and Hide in the Actions column.
  await page.locator('.sidebar nav button', { hasText: 'Tool register' }).first().click()
  await page.locator('header.topbar h1', { hasText: 'Tool register' }).waitFor()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.locator('.data-table tbody tr').first().waitFor()
  await uniform(page, 'Tool register page')
  assert.ok(seen.get('Tool register page').actions >= 2, 'Edit and Hide of the first row were measured')
  await shot(page, 'Tool register page')
  assert.deepEqual(errors, [])
})
