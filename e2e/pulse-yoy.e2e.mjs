import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { infoText, navigate, openPage, startApp } from './helpers.mjs'
import { seedState } from '../src/seed.ts'

// Pulse Check → Year, this year against last year by default (QV-110, QV-111; TC-QV-102 UAT): with Period = Year the
// line chart "Completed releases per month · 2026 vs 2025" is shown at once — its Table view's Total equals the period
// table's Total of both years and its months are the releases counted once — and the line chart "Completed releases ·
// 2026 and 2025, cumulative" right after it, last year's line ending at its year's total; neither is in the Quarter
// view. TC-QV-103 (QV-112): the Year view shows only these two charts — no "Completed and Supported" period-over-period
// chart and no per-stream cumulative chart — and every other period the period-over-period chart. Synthetic data only (DP and Tool Validations views as fetched); nothing leaves the machine. Every step
// waits for what it needs, never for a time. SCREENSHOT=<file> saves the Year view with both charts.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://tfs.example.invalid/DHP/_workitems/edit/${id}`, ...extra })
const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T08:00:00Z', items })
const done = (milestone, date) => ({ [`Custom.${milestone}Date`]: `${date}T00:00:00Z`, [`Custom.${milestone}Status`]: 'Done' })
const dp = (id, name, release, ddt) => item(id, 'Release', `${name} ${release}`, { state: 'Closed', areaPath: `DHP\\${name}`, fields: { PsName: name, Release: release, ...done('DDT', ddt) } })
const tool = (id, name, title, approvalDate) => item(id, 'Document', title, { areaPath: `DHP\\Tool Validations\\${name}`, approvalDate })
const state = {
  ...seedState,
  azureSources: [
    // DP: July, October and November 2026; November 2025.
    source('dp', [dp(1, 'DoseNav', '2.1', '2026-10-05'), dp(2, 'Vista', '1.0', '2026-11-10'), dp(3, 'Cora', '3.0', '2026-07-20'), dp(4, 'Orbit', '0.9', '2025-11-12')]),
    // Tool Validations: August and October 2026; October and November 2025.
    source('tv', [tool(60, 'Minitab', 'Minitab Validation Report', '2026-10-05T10:00:00Z'), tool(61, 'Jira', 'Jira Validation Report', '2026-08-06T10:00:00Z'), tool(62, 'Polarion', 'Polarion Validation Report', '2025-10-07T10:00:00Z'), tool(63, 'Excel', 'Excel Validation Report', '2025-11-08T10:00:00Z')]),
  ],
}
const connection = (id, reason) => ({ id, url: `https://tfs.example.invalid/tfs/DHP/Project/_queries/query/${id}`, reason, token: 'x'.repeat(52), role: 'reference', baseUrl: 'https://tfs.example.invalid/tfs/DHP' })
const profiles = [connection('dp', 'DP'), connection('tv', 'Tool Validations')]
const panelOf = (page, title) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: title }) }).first()
// A chart's Table view: each row's cells, by its first cell.
async function chartTable(panel) {
  const table = panel.locator('.viz-table')
  await table.waitFor()
  const headers = (await table.locator('thead th').allTextContents()).map((entry) => entry.replace(/\s+/g, ' ').trim())
  const rows = await table.locator('tbody tr').evaluateAll((list) => list.map((row) => [...row.children].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim())))
  return { headers, rows: Object.fromEntries(rows.map((cells) => [cells[0], cells])) }
}

test('TC-QV-102: Pulse Check → Year — completed releases per month and cumulative, 2026 against 2025, shown by default; the months add up to the period table’s Total', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, scale: process.env.SCREENSHOT ? 2 : undefined, width: 1300, height: process.env.SCREENSHOT ? 4300 : 1000, initArg: { state, profiles }, init: (data) => {
    if (sessionStorage.getItem('pulse-yoy')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    sessionStorage.setItem('pulse-yoy', 'seeded')
  } })
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  const select = page.locator('.pulse-period select').first()
  await select.selectOption('quarter')
  await panelOf(page, /^Releases · Q4 2026 vs Q3 2026/).waitFor()
  await panelOf(page, /^Completed and Supported · Q4 2026/).waitFor()
  assert.equal(await page.locator('.pulse-yoy, .pulse-yoy-cumulative').count(), 0, 'not in the Quarter view')

  // Year: both charts at once, nothing to switch on.
  await select.selectOption('year')
  const periodTable = panelOf(page, /^Releases · 2026 vs 2025/)
  await periodTable.waitFor()
  const monthly = panelOf(page, /^Completed releases per month · 2026 vs 2025/)
  await monthly.locator('svg.viz-fixed').waitFor()
  for (const name of ['2026', '2025']) await monthly.locator('.viz-legend').getByText(name, { exact: true }).waitFor()
  assert.equal(await monthly.locator('svg.viz-fixed path[stroke]').count(), 2, 'a line for each year')
  assert.match(await infoText(page, monthly), /add up to the table's Total of each year/)
  // The months add up to the period table's Total: 2026 5, 2025 3.
  const totals = (await periodTable.locator('tbody tr.matrix-total td').allInnerTexts()).map((cell) => cell.trim())
  await monthly.getByRole('button', { name: 'Table', exact: true }).click()
  const months = await chartTable(monthly)
  assert.deepEqual(months.headers, ['Month', '2026', '2025', 'Change'])
  assert.equal(months.rows.Total[1], totals[1], '2026: the table’s Total')
  assert.equal(months.rows.Total[2], totals[2], '2025: the table’s Total')
  assert.deepEqual([months.rows.Total[1], months.rows.Total[2]], ['5', '3'])
  assert.deepEqual([months.rows.July[1], months.rows.August[1], months.rows.October[1], months.rows.November[1]], ['1', '1', '2', '1'])
  assert.deepEqual([months.rows.October[2], months.rows.November[2], months.rows.January[2]], ['1', '2', '0'])
  assert.equal(Object.keys(months.rows).length, 13, 'twelve months and the Total')
  await monthly.getByRole('button', { name: 'Chart', exact: true }).click()
  await monthly.locator('svg.viz-fixed').waitFor()

  // The cumulative two years: last year's line ends at its total (3), this year's at 5.
  const cumulative = panelOf(page, /^Completed releases · 2026 and 2025, cumulative/)
  await cumulative.locator('svg.viz-fixed').waitFor()
  for (const name of ['2026 (cumulative)', '2025 (cumulative)']) await cumulative.locator('.viz-legend').getByText(name, { exact: true }).waitFor()
  assert.equal(await cumulative.locator('svg.viz-fixed path[stroke]').count(), 2)
  assert.match(await infoText(page, cumulative), /counts the Completed releases of its Month tab/)
  if (process.env.SCREENSHOT) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: process.env.SCREENSHOT })
  }
  await cumulative.getByRole('button', { name: 'Table', exact: true }).click()
  const running = await chartTable(cumulative)
  assert.deepEqual(running.headers, ['Month', '2026 month', '2026 cumulative', '2025 month', '2025 cumulative'])
  assert.equal(running.rows.December[4], '3', '2025 ends at its total')
  const shown = Object.values(running.rows).map((cells) => cells[2]).filter((cell) => cell !== '—')
  assert.equal(shown[shown.length - 1], '5', '2026 ends at its total so far')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-103: Pulse Check — the Year view shows only the two year-over-year charts; Quarter and Half-year the period-over-period chart', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1300, height: 1000, initArg: { state, profiles }, init: (data) => {
    if (sessionStorage.getItem('pulse-yoy')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    sessionStorage.setItem('pulse-yoy', 'seeded')
  } })
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  const select = page.locator('.pulse-period select').first()
  await select.selectOption('quarter')
  await panelOf(page, /^Completed and Supported · Q4 2026 vs Q3 2026/).locator('svg').first().waitFor()

  // Year: the two year-over-year charts, in this order right after the period table, and no other chart.
  await select.selectOption('year')
  await panelOf(page, /^Completed releases per month · 2026 vs 2025/).locator('svg.viz-fixed').waitFor()
  await panelOf(page, /^Completed releases · 2026 and 2025, cumulative/).locator('svg.viz-fixed').waitFor()
  await panelOf(page, /^Counted releases · 2026/).waitFor()
  const titles = (await page.locator('.panel h2, .panel h3').allInnerTexts()).map((title) => title.trim())
  assert.equal(titles.filter((title) => /^Completed and Supported/.test(title)).length, 0, 'no period-over-period chart in the Year view')
  assert.equal(titles.filter((title) => /^Completed releases · 2026, cumulative/.test(title)).length, 0, 'no per-stream cumulative chart')
  assert.equal(await page.locator('.pulse-compare, .pulse-cumulative').count(), 0)
  assert.equal(await page.getByText('Loading the comparison chart…').count(), 0)
  const at = (pattern) => titles.findIndex((title) => pattern.test(title))
  assert.ok(at(/^Releases · 2026 vs 2025/) < at(/^Completed releases per month/) && at(/^Completed releases per month/) < at(/^Completed releases · 2026 and 2025, cumulative/), 'the period table, then both year-over-year charts')

  // Half-year: the period-over-period chart again, no year-over-year chart.
  await select.selectOption('half')
  await panelOf(page, /^Completed and Supported · H2 2026/).locator('svg').first().waitFor()
  assert.equal(await page.locator('.pulse-yoy, .pulse-yoy-cumulative').count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})
