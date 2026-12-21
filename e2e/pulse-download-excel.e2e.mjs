import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fixture, navigate, openPage, startApp } from './helpers.mjs'
import { seedState } from '../src/seed.ts'
import { readXlsx, unzip } from '../src/xlsx.ts'

// Pulse Check → Download (Excel) (QV-105, QV-108; TC-QV-95): the person who reports the counts picks Quarter, presses
// Download (Excel) and gets one .xlsx named after the quarter: the Summary (the tiles and the period table as the page
// shows them, built with formulas over the data, Matches Yes, and a line chart), one release sheet per period whose rows
// add up to the Summary's numbers, and Work items data. Synthetic
// data only (DP, IOCC and Tool Validations views as fetched, the S&S IT export from e2e/fixtures), as
// pulse-period-range.e2e.mjs; nothing leaves the machine. Every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://tfs.example.invalid/DHP/_workitems/edit/${id}`, ...extra })
const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T08:00:00Z', items })
const dp = (id, name, release, fields, state = 'Active') => item(id, 'Release', `${name} ${release}`, { state, areaPath: `DHP\\${name}`, fields: { PsName: name, Release: release, ...fields } })
const done = (milestone, date) => ({ [`Custom.${milestone}Date`]: `${date}T00:00:00Z`, [`Custom.${milestone}Status`]: 'Done' })
const iocc = (id, title, approvalDate) => item(id, 'Document', title, { areaPath: 'DHP\\IOCC\\Core', approvalDate })
const tool = (id, name, title, approvalDate) => item(id, 'Document', title, { areaPath: `DHP\\Tool Validations\\${name}`, approvalDate })
const state = {
  ...seedState,
  azureSources: [
    // DP: DoseNav 2.1 — SFV and DT Done in October; Cora 3.0 — DT in October (its PRD of November is not counted: a release counts in the month of its DT date, QV-56); Vista 1.0 — DT in November.
    source('dp', [dp(1, 'DoseNav', '2.1', { ...done('DDT', '2026-10-05'), ...done('DRfH', '2026-10-02') }), dp(2, 'Cora', '3.0', { ...done('DDT', '2026-10-20'), ...done('DRPC', '2026-11-04') }, 'Closed'), dp(3, 'Vista', '1.0', done('DDT', '2026-11-10'))]),
    // IOCC: Patient Monitor 1.4 — Release Plan and Release Notes in October, Verification Report in November; Gateway 2.0 — a Release Plan in November.
    source('io', [iocc(30, 'Patient Monitor v1.4 Release Plan', '2026-10-03T10:00:00Z'), iocc(31, 'Patient Monitor v1.4 Release Notes', '2026-10-21T10:00:00Z'), iocc(32, 'Patient Monitor v1.4 Verification Report', '2026-11-05T10:00:00Z'), iocc(33, 'Gateway v2.0 Release Plan', '2026-11-09T10:00:00Z')]),
    // Tool Validations from one query: its tools count as Completed and are listed as Supported (QV-34).
    source('tv', [tool(60, 'Minitab', 'Minitab Validation Report', '2026-10-05T10:00:00Z'), tool(61, 'Polarion', 'Polarion Validation Plan', '2026-10-06T10:00:00Z'), tool(62, 'Minitab', 'Minitab Validation Summary', '2026-11-06T10:00:00Z')]),
  ],
  // QV-58: CP has no connection; an Admin entered its counts for October.
  releaseSourceSettings: { countOverrides: { CP: { '2026-10': { completed: 3, supported: 2 } } } },
}
const connection = (id, reason) => ({ id, url: `https://tfs.example.invalid/tfs/DHP/Project/_queries/query/${id}`, reason, token: 'x'.repeat(52), role: 'reference', baseUrl: 'https://tfs.example.invalid/tfs/DHP' })
const profiles = [connection('dp', 'DP'), connection('io', 'IOCC'), connection('tv', 'Tool Validations')]

async function open() {
  const opened = await openPage(app, { roles: true, initArg: { state, profiles }, init: (data) => {
    if (sessionStorage.getItem('pulse-excel')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    sessionStorage.setItem('pulse-excel', 'seeded')
  } })
  const { page } = opened
  await navigate(page, 'Import Windchill export')
  await page.getByLabel(/name/i).first().fill('S&S IT').catch(() => {})
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  return opened
}

const panelOf = (page, title) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: title }) }).first()

test('TC-QV-95: Pulse Check → Quarter → Download (Excel) saves Pulse-Check-Q4-2026.xlsx with the Summary as shown and the rows behind the counts', async () => {
  const { page, context, errors } = await open()
  await page.locator('.pulse-period select').first().selectOption('quarter')
  const releases = panelOf(page, /^Releases · Q4 2026 vs Q3 2026/)
  await releases.waitFor()
  // The page's figures: the Releases tile and the period table's rows.
  const shown = await releases.locator('tbody tr:not(.matrix-total)').evaluateAll((rows) => rows.map((row) => [row.children[0].querySelector('strong').textContent.trim(), Number(row.children[1].textContent)]))
  const tile = Number((await page.locator('.metric-grid article', { has: page.locator('span', { hasText: /^Releases · Q4 2026$/ }) }).locator('strong').first().innerText()).trim())
  // A page action before ⚙, a ghost button.
  const button = page.locator('.page-actions').getByRole('button', { name: 'Download (Excel)', exact: true })
  assert.match(await button.getAttribute('class'), /\bghost\b/)
  const download = page.waitForEvent('download')
  await button.click()
  const file = await download
  assert.equal(file.suggestedFilename(), 'Pulse-Check-Q4-2026.xlsx')
  const bytes = new Uint8Array(readFileSync(await file.path())), sheets = await readXlsx(bytes)
  assert.deepEqual(sheets.map((sheet) => sheet.name), ['Summary', 'Releases Q4 2026', 'Releases Q3 2026', 'Work items data'])
  const parts = await unzip(bytes)
  assert.match(new TextDecoder().decode(parts.get('xl/worksheets/sheet1.xml')), /<f>COUNTIFS\(/, 'the Summary is built with formulas')
  assert.ok(parts.has('xl/charts/chart1.xml') && parts.has('xl/drawings/drawing1.xml'), 'the line chart')
  const [summary, data] = [sheets[0].rows, sheets[1].rows]
  assert.equal(Number(summary.find((row) => row[0] === 'Releases · Q4 2026')[1]), tile, 'the tile as shown')
  const start = summary.findIndex((row) => row[0] === 'Stream'), end = summary.findIndex((row, at) => at > start && row[0] === 'Total')
  assert.deepEqual(summary.slice(start + 1, end).map((row) => [row[0], Number(row[1])]), shown, 'the period table as shown')
  assert.ok(summary.slice(start + 1, end + 1).every((row) => row[10] === 'Yes'), 'Matches: the rows = the app\'s numbers')
  assert.ok(shown.some(([, count]) => count > 0), 'something is counted')
  // The rows of the period's sheet add up to the table, per stream; the dates are dates.
  const col = (name) => data[0].indexOf(name)
  for (const [stream, count] of shown) assert.equal(data.slice(1).filter((row) => row[col('Stream')] === stream && row[col('Counted as')] === 'Completed').length, count, stream)
  assert.ok(data.slice(1).some((row) => /^2026-1[0-2]-\d{2}/.test(row[col('Counted on')] ?? '')), 'a counted-on date')
  assert.match(summary.find((row) => row[0] === 'From')[1], /^2026-10-01/)
  assert.deepEqual(errors, [])
  await context.close()
})
