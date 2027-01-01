import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { infoText, navigate, openPage, startApp, text } from './helpers.mjs'
import { seedState } from '../src/seed.ts'

// Pulse Check → the period-over-period comparison (QV-101, QV-102, QV-129; TC-QV-92 UAT): the Month view keeps the panel
// "Completed and Supported · Oct 2026 vs Sep 2026"; in the Quarter view the line chart "Completed releases per month ·
// Q4 2026 vs Q3 2026" compares with the Previous period by default — each line's Total equals the period table's Total —
// then Compare with → Same period last year compares with Q4 2025 and the Table view's numbers change; the choice is
// kept after a reload. Synthetic data only (DP and Tool Validations views as fetched); nothing
// leaves the machine. Every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://tfs.example.invalid/DHP/_workitems/edit/${id}`, ...extra })
const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: '', project: '', query: '', fetchedAt: '2026-11-20T08:00:00Z', items })
const done = (milestone, date) => ({ [`Custom.${milestone}Date`]: `${date}T00:00:00Z`, [`Custom.${milestone}Status`]: 'Done' })
const dp = (id, name, release, ddt) => item(id, 'Release', `${name} ${release}`, { state: 'Closed', areaPath: `DHP\\${name}`, fields: { PsName: name, Release: release, ...done('DDT', ddt) } })
const tool = (id, name, title, approvalDate) => item(id, 'Document', title, { areaPath: `DHP\\Tool Validations\\${name}`, approvalDate })
const state = {
  ...seedState,
  azureSources: [
    // DP: two releases in Q4 2026, one in Q3 2026, one in Q4 2025.
    source('dp', [dp(1, 'DoseNav', '2.1', '2026-10-05'), dp(2, 'Vista', '1.0', '2026-11-10'), dp(3, 'Cora', '3.0', '2026-07-20'), dp(4, 'Orbit', '0.9', '2025-11-12')]),
    // Tool Validations: one tool in Q4 2026, one in Q3 2026, two in Q4 2025.
    source('tv', [tool(60, 'Minitab', 'Minitab Validation Report', '2026-10-05T10:00:00Z'), tool(61, 'Jira', 'Jira Validation Report', '2026-08-06T10:00:00Z'), tool(62, 'Polarion', 'Polarion Validation Report', '2025-10-07T10:00:00Z'), tool(63, 'Excel', 'Excel Validation Report', '2025-11-08T10:00:00Z')]),
  ],
}
const connection = (id, reason) => ({ id, url: `https://tfs.example.invalid/tfs/DHP/Project/_queries/query/${id}`, reason, token: 'x'.repeat(52), role: 'reference', baseUrl: 'https://tfs.example.invalid/tfs/DHP' })
const profiles = [connection('dp', 'DP'), connection('tv', 'Tool Validations')]
const panelOf = (page, title) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: title }) }).first()
// The chart's Table view: the header names and each row's cells, by its first cell.
async function compareTable(panel) {
  const table = panel.locator('.viz-table')
  await table.waitFor()
  const headers = (await table.locator('thead th').allTextContents()).map((entry) => entry.replace(/\s+/g, ' ').trim())
  const rows = await table.locator('tbody tr').evaluateAll((list) => list.map((row) => [...row.children].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim())))
  return { headers, rows: Object.fromEntries(rows.map((cells) => [cells[0], Object.fromEntries(cells.map((cell, index) => [index, cell]))])) }
}

test('TC-QV-92: Pulse Check → Month keeps Completed and Supported; Quarter — the line charts against the Previous period (the table’s Total), Compare with → Same period last year changes the numbers, remembered after a reload', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, initArg: { state, profiles }, init: (data) => {
    if (sessionStorage.getItem('pulse-compare')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    sessionStorage.setItem('pulse-compare', 'seeded')
  } })
  await navigate(page, 'Pulse Check')
  await page.getByLabel('Month', { exact: true }).fill('2026-11')
  // The Month view (Releases tab) has the panel too: October against September.
  await page.getByRole('tab', { name: /^Releases ·/ }).click()
  const monthPanel = panelOf(page, /^Completed and Supported · Oct 2026 vs Sep 2026/)
  await monthPanel.waitFor()
  assert.match(await infoText(page, monthPanel), /The month can differ from this tab: Windchill releases are Completed here/)

  await page.getByLabel('Period', { exact: true }).selectOption('quarter')
  // QV-129: the Quarter view compares in the two line charts — Completed releases per month and their running total.
  const panel = panelOf(page, /^Completed releases per month · Q4 2026 vs Q3 2026/)
  await panel.locator('svg.viz-fixed').waitFor()
  assert.equal(await page.locator('.pulse-compare').count(), 0, 'no Completed and Supported chart in the Quarter view')
  const compareWith = panel.getByRole('radiogroup', { name: 'Compare with' })
  assert.equal(await compareWith.getByRole('radio', { name: 'Previous period' }).getAttribute('aria-checked'), 'true', 'Previous period by default')
  const legend = panel.locator('.viz-legend')
  for (const name of ['Q4 2026', 'Q3 2026']) await legend.getByText(name, { exact: true }).waitFor()
  const info = await infoText(page, panel)
  assert.match(info, /Q4 2026: 1 Oct 2026 – 31 Dec 2026\. Q3 2026: 1 Jul 2026 – 30 Sept? 2026\./)
  assert.match(info, /counted as it counts them/)
  assert.match(info, /Month by position/)

  // Previous period: the Total of each line equals the period table's Total, in both periods.
  const periodTable = panelOf(page, /^Releases · Q4 2026 vs Q3 2026/)
  const totals = (await periodTable.locator('tbody tr.matrix-total td').allInnerTexts()).map((cell) => cell.trim())
  await panel.getByRole('button', { name: 'Table', exact: true }).click()
  const previous = await compareTable(panel)
  assert.deepEqual(previous.headers, ['Month', 'Q4 2026', 'Q3 2026', 'Change'])
  assert.deepEqual(Object.keys(previous.rows), ['October / July', 'November / August', 'December / September', 'Total'])
  const all = previous.rows.Total
  assert.equal(all[1], totals[1], 'this quarter: the table’s Total')
  assert.equal(all[2], totals[2], 'the previous quarter: the table’s Total')
  assert.deepEqual([all[1], all[2], all[3]], ['3', '2', '+1 (+50%)'])
  // The cumulative chart ends at the same totals.
  const cumulative = panelOf(page, /^Completed releases · Q4 2026 and Q3 2026, cumulative/)
  assert.equal((await cumulative.locator('.record-count').first().innerText()).trim().replace(/ by \w+ \d{4}/, ''), 'Q4 2026: 3 · Q3 2026: 2')

  // Same period last year: Q4 2025 — the numbers change.
  await compareWith.getByRole('radio', { name: 'Same period last year' }).click()
  const yearPanel = panelOf(page, /^Completed releases per month · Q4 2026 vs Q4 2025/)
  await yearPanel.waitFor()
  await yearPanel.locator('.viz-table thead th', { hasText: 'Q4 2025' }).waitFor()
  const year = await compareTable(yearPanel)
  assert.deepEqual([year.rows.Total[1], year.rows.Total[2], year.rows.Total[3]], ['3', '3', '±0 (0%)'])
  assert.notEqual(year.rows.Total[2], all[2], 'the comparison column changed')
  assert.match(await infoText(page, yearPanel), /Q4 2025: 1 Oct 2025 – 31 Dec 2025\./)
  // The period table still compares with the period before.
  await periodTable.waitFor()

  // Remembered after a reload.
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Pulse Check')
  const again = panelOf(page, /^Completed releases per month · Q4 2026 vs Q4 2025/)
  await again.waitFor()
  assert.equal(await again.getByRole('radiogroup', { name: 'Compare with' }).getByRole('radio', { name: 'Same period last year' }).getAttribute('aria-checked'), 'true')
  await again.getByRole('radiogroup', { name: 'Compare with' }).getByRole('radio', { name: 'Previous period' }).click()
  await panelOf(page, /^Completed releases per month · Q4 2026 vs Q3 2026/).waitFor()
  assert.ok((await text(page.getByRole('group', { name: 'Pulse Check period and streams' }))).length > 0)
  await page.getByLabel('Period', { exact: true }).selectOption('month')
  assert.deepEqual(errors, [])
  await context.close()
})
