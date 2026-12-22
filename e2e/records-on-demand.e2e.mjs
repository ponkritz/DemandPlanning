import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { navigate, text, clickMeeting } from './helpers.mjs'
import { startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openFor, openRecordsPage, policy, tia, tom, until } from './recordFixture.mjs'
import { riskRecords } from '../src/risks.ts'
import { defaultPolicy, serializeAccess, setCell } from '../src/access.ts'
import { builtInFieldSetup } from '../src/recordFields.ts'

// The On-Demand features on the records pages (REC-10…REC-17, UC-49), the UAT cases TC-REC-11 and TC-REC-13: against a
// mocked GitHub (access.json and a risks/risks.json with a Severity dropdown and three open risks) and a fake
// dev.azure.com. Tom Owner (Tool Owner: risks.manage) moves a risk up on the page Risks — the order is saved for
// everyone in risks/risks.json and the PI Review Meeting's Risks slide lists the risks in it —, groups the table by
// Severity (the moves then wait for Reset layout) and adds a chart on the Insights tab; Tia Member (Team Member, no
// manage right) sees the chart but cannot change it. Synthetic data only; every step waits for what it needs, never for
// a time. REC_SHOTS=<folder> saves screenshots (scale 2).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.REC_SHOTS
const shot = async (target, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await target.screenshot({ path: `${shots}/${name}.png` }) }
const rid = (n) => `r-${String(n).padStart(12, '0')}`
const severity = { key: 'f-000000000001', label: 'Severity', type: 'fixed', mode: 'optional', values: [{ key: 'v-000000000001', label: 'Low' }, { key: 'v-000000000002', label: 'High' }] }
// Three open risks of Tia Member, recorded on 1, 2 and 3 December: shown newest first until an order is set (count: the
// first ones only).
function risksFile(count = 3) {
  const setup = { fields: [...builtInFieldSetup(riskRecords.spec).fields, severity] }
  let file = riskRecords.setFields(riskRecords.empty(), setup, 'Ada Admin', '2026-11-30T09:00:00Z').file
  const add = (n, title, level) => { file = riskRecords.add(file, [{ title, description: `Synthetic risk ${n}.`, features: [], values: { [severity.key]: level } }], tia.displayName, `2026-12-0${n}T09:00:00Z`, [rid(n)]) }
  [['Supplier delay', 'v-000000000002'], ['Calibration gap', 'v-000000000001'], ['Label printer down', 'v-000000000002']].slice(0, count).forEach(([title, level], index) => add(index + 1, title, level))
  return riskRecords.serialize(file)
}
const fileOf = (gh) => JSON.parse(gh.files()['risks/risks.json'])
const titles = async (panel) => (await panel.locator('tbody tr:not(.data-table-group) td:first-child').allInnerTexts()).map((cell) => cell.trim())
async function openFile(html) {
  const dir = mkdtempSync(join(tmpdir(), 'dph-rec-'))
  const path = join(dir, 'meeting.html')
  writeFileSync(path, html)
  const context = await app.browser.newContext({ viewport: { width: 1280, height: 800 }, ...(shots ? { deviceScaleFactor: 2 } : {}) })
  await context.route(/^(?!file:)/, (route) => route.abort())
  const file = await context.newPage()
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) await (await context.newCDPSession(file)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  await file.goto(pathToFileURL(path).href)
  await file.locator('html.js').waitFor({ state: 'attached' })
  return { file, close: async () => { await context.close(); rmSync(dir, { recursive: true, force: true }) } }
}

test('TC-REC-11: a manager moves a risk up — the order is saved for everyone and the Risks slide follows it; grouped by Severity the moves wait for Reset layout', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'risks/risks.json': risksFile() } })
  const { page, context, errors } = await openFor(app, gh, tom.uniqueName, { scale: shots ? 2 : undefined })
  await context.route(/\/_apis\/wit\/workItems\/\d+\/comments/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ comments: [], count: 0 }) }))
  const panel = await openRecordsPage(page, 'Risks')
  await panel.locator('.record-count', { hasText: /^3 of 3 risks/ }).waitFor()
  // REC-12: without an order, newest first (as released).
  assert.deepEqual(await titles(panel), ['Label printer down', 'Calibration gap', 'Supplier delay'])
  const up = panel.getByRole('button', { name: 'Move Supplier delay up' })
  await up.and(page.locator(':enabled')).waitFor()
  assert.equal(await panel.getByRole('button', { name: 'Move Label printer down up' }).isDisabled(), true, 'the first row has no ↑')
  assert.equal(await panel.getByRole('button', { name: 'Move Supplier delay down' }).isDisabled(), true, 'the last row has no ↓')
  // REC-11: ↑ — shown at once, saved for everyone, the focus stays on the button.
  await up.click()
  await until(async () => (await titles(panel)).join('|') === 'Label printer down|Supplier delay|Calibration gap', 'the row moved')
  await until(() => fileOf(gh).order?.ids.join('|') === [rid(3), rid(1), rid(2)].join('|'), 'the order in Git')
  assert.equal(fileOf(gh).schema, 3)
  assert.equal(fileOf(gh).order.changedBy, tom.displayName)
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^Risks: order changed by Tom Owner/)
  await until(async () => await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Move Supplier delay up', 'the focus on the moved row')
  // UI-25: Group by a dropdown field — grouped, the moves wait (with the reason) until Reset layout.
  await panel.getByRole('combobox', { name: 'Group by' }).selectOption({ label: 'Severity' })
  await panel.locator('tbody tr', { hasText: /High/ }).first().waitFor()
  await until(async () => await panel.getByRole('button', { name: 'Move Supplier delay up' }).isDisabled(), 'the moves disabled while grouped')
  assert.match(await text(panel), /Shown grouped: Reset layout \(or No grouping\) shows the order for everyone/)
  await page.locator('.result-tabs').scrollIntoViewIfNeeded()
  await shot(page, 'risks-table')
  await panel.getByRole('button', { name: 'Reset layout' }).click()
  await panel.getByRole('button', { name: 'Move Supplier delay up' }).and(page.locator(':enabled')).waitFor()
  assert.deepEqual(await titles(panel), ['Label printer down', 'Supplier delay', 'Calibration gap'])

  // REC-16: the Risks slide of the PI Review Meeting lists the open risks in that order.
  await navigate(page, 'PI Review')
  await page.locator('.pir-table tr[data-row-key="example/project/205"]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), clickMeeting(page.getByRole('button', { name: 'Conduct PI Meeting', exact: true }))])
  const { file, close } = await openFile(readFileSync(await download.path(), 'utf8'))
  const total = await file.locator('.slide').count()
  await file.keyboard.press('End')
  await file.locator('#counter', { hasText: `${total} / ${total}` }).waitFor()
  // PIR-255: the team's action slides follow the Risks slide (its two questions, Focus areas, the Action list): step back to it.
  const slide = file.locator('.slide.current')
  for (let at = total; at > 1 && (await text(slide.locator('h2'))) !== 'Risks'; at -= 1) { await file.keyboard.press('ArrowLeft'); await file.locator('#counter', { hasText: `${at - 1} / ${total}` }).waitFor() }
  assert.equal(await text(slide.locator('h2')), 'Risks')
  assert.deepEqual((await slide.locator('tbody tr td:first-child').allInnerTexts()).map((cell) => cell.trim()), ['Label printer down', 'Supplier delay', 'Calibration gap'])
  await shot(file, 'risks-slide')
  await close()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-REC-13: a manager adds a chart on the Insights tab of Risks, saved in risks/risks.json; a viewer without the manage right sees it read only', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'risks/risks.json': risksFile() } })
  {
    const { page, context, errors } = await openFor(app, gh, tom.uniqueName, { scale: shots ? 2 : undefined })
    await context.route(/\/_apis\/wit\/workItems\/\d+\/comments/, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ comments: [], count: 0 }) }))
    await openRecordsPage(page, 'Risks')
    await page.getByRole('tab', { name: 'Insights (0)' }).click()
    const add = page.getByRole('button', { name: '＋ Add chart / table' })
    await add.and(page.locator(':enabled')).waitFor()
    await add.click()
    const dialog = page.getByRole('dialog', { name: 'Add a chart or table' })
    assert.match(await text(dialog.locator('.eyebrow').first()), /^RISKS · INSIGHTS$/)
    await dialog.getByLabel('Title').fill('Risks by severity')
    await dialog.getByRole('radio', { name: 'Bar / column' }).check()
    await dialog.getByLabel('Categories by').selectOption({ label: 'Severity (Dropdown)' })
    await dialog.getByRole('region', { name: 'Preview' }).locator('svg[role="img"] title', { hasText: 'High 2' }).waitFor({ state: 'attached' })
    await dialog.getByRole('button', { name: 'Add chart' }).click()
    await dialog.waitFor({ state: 'detached' })
    await until(() => fileOf(gh).insights?.charts.length === 1, 'the chart in Git')
    const saved = fileOf(gh)
    assert.deepEqual([saved.schema, saved.insights.charts[0].title, saved.insights.charts[0].category, saved.insights.changedBy], [3, 'Risks by severity', severity.key, tom.displayName])
    assert.equal(saved.risks.length, 3, 'the risks kept')
    await page.getByRole('tab', { name: 'Insights (1)' }).waitFor()
    await page.locator('.od-insight', { hasText: 'Risks by severity' }).locator('svg[role="img"]').waitFor()
    await shot(page, 'risks-insights')
    assert.deepEqual(errors, [])
    await context.close()
  }
  {
    const { page, context, errors } = await openFor(app, gh, tia.uniqueName)
    await openRecordsPage(page, 'Risks')
    await page.getByRole('tab', { name: 'Insights (1)' }).click()
    const chart = page.locator('.od-insight', { hasText: 'Risks by severity' })
    await chart.locator('svg[role="img"] title', { hasText: 'High 2' }).waitFor({ state: 'attached' })
    assert.equal(await page.getByRole('button', { name: '＋ Add chart / table' }).isDisabled(), true)
    assert.equal(await chart.getByRole('button', { name: /actions|⋯/ }).count(), 0, 'no ⋯ menu for a viewer')
    assert.match(await text(page.locator('.od-insights-head')), /Risks: add and change Insights/i)
    // No ↑ ↓ on the page for her.
    await page.getByRole('tab', { name: 'Data' }).click()
    await page.locator('.record-count', { hasText: /^3 of 3 risks/ }).waitFor()
    assert.equal(await page.getByRole('button', { name: /^Move .* up$/ }).count(), 0)
    assert.deepEqual(errors, [])
    await context.close()
  }
})

// CON-94 (changed 9 Dec 2026, the highest access applies): Tom Owner holds Tool Owner and Team Member, and the Team
// Member role denies "Risks: change, close, reopen and remove anyone's risk" (risks.manage). The Tool Owner allows it,
// so the Deny does not apply: the Risks page ⚙ lists Fields of risks. Tia Member (Team Member alone) has no page ⚙.
test('TC-CON-58: a person with Tool Owner and Team Member, the Team Member denying risks.manage, sees Fields of risks in the Risks page ⚙; the Team Member alone does not', async () => {
  const value = defaultPolicy(); value.defaultRole = 'Team Member'
  value.members = { [tom.uniqueName]: ['Tool Owner', 'Team Member'], [tia.uniqueName]: ['Team Member'] }
  setCell(value.roles['Team Member'], 'risks.manage', 'deny')
  const gh = fakeGitHub({ files: { 'access.json': serializeAccess(value), 'risks/risks.json': risksFile() } })
  {
    const { page, context, errors } = await openFor(app, gh, tom.uniqueName, { scale: shots ? 2 : undefined })
    await openRecordsPage(page, 'Risks')
    const gear = page.getByRole('button', { name: 'Settings for Risks', exact: true })
    await gear.click()
    const dialog = page.getByRole('dialog', { name: 'Settings for Risks' })
    const fields = dialog.locator('table.settings-list').getByRole('button', { name: 'Fields of risks', exact: true })
    await fields.waitFor()
    assert.equal(await fields.count(), 1, 'Fields of risks is listed')
    await shot(dialog, 'risks-settings-tool-owner-team-member')
    assert.deepEqual(errors, [])
    await context.close()
  }
  {
    const { page, context, errors } = await openFor(app, gh, tia.uniqueName)
    await openRecordsPage(page, 'Risks')
    await page.locator('.record-count', { hasText: /^3 of 3 risks/ }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Settings for Risks', exact: true }).count(), 0, 'no page ⚙ for the Team Member alone')
    assert.deepEqual(errors, [])
    await context.close()
  }
})

// UI-40: the controls of a records table on one line at 1440 px — the filters (Status, Severity), Search, Reset filters,
// Filter by column, Group by and the table's actions (Column options, Wrap text, density, Export) — at one height; wrapping at
// 800 px without a sideways scroll of the page; the groups keep their names and the keyboard follows the line.
test('TC-UI-36: the Risks table has its filters, Search, Reset filters, Filter by column, Group by and Export on one line of one control height at 1440 px, wrapping at 800 px', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'risks/risks.json': risksFile(1) } })
  // UI-49: the real filter row — what does not fit the one line waits behind ▾ More filters.
  const { page, context, errors } = await openFor(app, gh, tom.uniqueName, { scale: shots ? 2 : undefined, allFilters: false })
  const panel = await openRecordsPage(page, 'Risks')
  await panel.locator('.record-count', { hasText: /^1 of 1 risks/ }).waitFor()
  const filters = panel.getByRole('group', { name: 'Risk filters' })
  await filters.getByRole('button', { name: 'Reset filters' }).waitFor()
  // The controls in view on the table's line, in their order: the fold, the filters shown, Reset filters, More filters (when
  // something waits behind it) and the table's actions (Column options, Wrap text, density, Export).
  const boxes = () => panel.locator('.data-table-toolbar').evaluate((bar) => [...bar.querySelectorAll('button, select, input:not([type="checkbox"]), .multi-select')]
    .filter((control) => !control.closest('[data-filter-hidden], .multi-select .multi-list') && !(control.matches('button') && control.closest('.multi-select')) && control.getClientRects().length > 0)
    .map((control) => { const box = control.getBoundingClientRect(); return { name: (control.getAttribute('aria-label') ?? control.textContent).trim(), x: box.x, y: box.y, height: box.height } }))
  // 1440 × 900: one line (the same top within 3 px), one control height (36 px, --control-height), in this order.
  let shown = await boxes()
  assert.ok(shown.length >= 8, `the controls of the line (${shown.map((box) => box.name).join(', ')})`)
  for (const [index, box] of shown.entries()) {
    assert.ok(Math.abs(box.y - shown[0].y) <= 3, `${box.name} on the line of the filters (top ${box.y} vs ${shown[0].y})`)
    assert.ok(Math.abs(box.height - 36) <= 1, `${box.name} is 36 px tall (${box.height})`)
    if (index) assert.ok(box.x > shown[index - 1].x, `${box.name} after ${shown[index - 1].name}`)
  }
  const names = shown.map((box) => box.name)
  for (const name of ['Fold the filters', 'Search risks', 'Reset filters', 'Column options', 'Row density']) assert.ok(names.includes(name), `${name} in view`)
  assert.equal(names.some((name) => /^▾ More filters \(\d+\)$/.test(name)), await panel.locator('[data-filter-hidden]').count() > 0, 'More filters exactly when something is hidden')
  const label = filters.getByRole('button', { name: 'Status: All' })
  assert.equal(await text(label), 'Status: All ▾', 'the label beside the choice, inside the field')
  // The keyboard follows the line: Tab from the fold reaches the controls in their visual order.
  await panel.getByRole('button', { name: 'Fold the filters' }).focus()
  const order = ['Fold the filters']
  for (let step = 0; step < names.length + 2; step++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim())) }
  const at = (name) => order.findIndex((entry) => entry === name)
  const sequence = ['Fold the filters', 'Status: All', 'Search risks', 'Reset filters', 'Column options', 'Row density'].map(at)
  assert.ok(sequence.every((index, position) => index >= 0 && (!position || index > sequence[position - 1])), `Tab follows the line: ${order.join(' → ')}`)
  await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur())
  await panel.scrollIntoViewIfNeeded()
  await shot(page, 'risks-1440')
  // Grouped (Group by from More filters when it waits there): then by, Expand all / Collapse all follow it.
  const more = panel.getByRole('button', { name: /^▾ More filters/ })
  if (await more.count()) await more.click()
  const grouping = panel.getByRole('group', { name: 'Group and filter the table' })
  await grouping.getByRole('combobox', { name: 'Group by' }).selectOption({ label: 'Severity' })
  await panel.locator('tr.data-table-group').first().waitFor()
  await grouping.getByRole('button', { name: 'Collapse all' }).waitFor()
  await shot(page, 'risks-grouped-1440')
  // 800 px: the controls in view stay inside the window, the page not scrolling sideways.
  shown = await boxes()
  await page.setViewportSize({ width: 800, height: 900 })
  await until(async () => (await boxes()).some((box) => box.y > shown[0].y + 20), 'the controls wrapped')
  for (const box of await boxes()) assert.ok(box.x <= 800, `${box.name} inside the window (${box.x})`)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no sideways scroll at 800 px')
  assert.deepEqual(errors, [])
  await context.close()
})
