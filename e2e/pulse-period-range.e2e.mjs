import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fixture, infoText, navigate, openPage, startApp, text } from './helpers.mjs'
import { seedState } from '../src/seed.ts'

// Pulse Check by PI and Date range (QV-80…QV-83; TC-QV-69 UAT): the person who reports the counts picks a Date range —
// it starts as the month before the header month and counts as that month's Quarter-style period view — narrows it by
// day (a DP milestone on 2 Oct leaves the range from 4 Oct), sees a wrong range explained while the last valid one stays,
// exports the Counted releases named after the range, finds the range again after a reload, and picks PI: without the
// PI's dates (no Time Writing PAT here) the view gives the reason and no counts, Use the PI's dates is disabled, and no
// iteration read is made. Synthetic data only (DP, IOCC and Tool Validations views as fetched, the S&S IT export from
// e2e/fixtures); nothing leaves the machine. Every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://tfs.example.invalid/DHP/_workitems/edit/${id}`, ...extra })
const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: '', project: '', query: '', fetchedAt: '2026-11-20T08:00:00Z', items })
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
  // QV-58: CP has no connection; the counts an Admin typed in before are not used.
  releaseSourceSettings: { countOverrides: { CP: { '2026-10': { completed: 3, supported: 2 } } } },
}
const connection = (id, reason) => ({ id, url: `https://tfs.example.invalid/tfs/DHP/Project/_queries/query/${id}`, reason, token: 'x'.repeat(52), role: 'reference', baseUrl: 'https://tfs.example.invalid/tfs/DHP' })
const profiles = [connection('dp', 'DP'), connection('io', 'IOCC'), connection('tv', 'Tool Validations')]

async function open() {
  const opened = await openPage(app, { roles: true, initArg: { state, profiles }, init: (data) => {
    if (sessionStorage.getItem('pulse-period-range')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    sessionStorage.setItem('pulse-period-range', 'seeded')
  } })
  const { page } = opened
  await navigate(page, 'Import Windchill export')
  await page.getByLabel(/name/i).first().fill('S&S IT').catch(() => {})
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()
  await navigate(page, 'Pulse Check')
  await page.getByLabel('Month', { exact: true }).fill('2026-11')
  return opened
}

const panelOf = (page, title) => page.locator('.panel').filter({ has: page.locator('h2', { hasText: title }) }).first()
// The period table: per stream its Releases and, where it says so, its supported releases.
async function periodTable(panel) {
  return Object.fromEntries(await panel.locator('tbody tr:not(.matrix-total)').evaluateAll((rows) => rows.map((row) => {
    const cells = [...row.children], last = cells[4].textContent.replace(/\s+/g, ' ').trim(), found = /^(\d+)\s*supported$/.exec(last)
    return [cells[0].querySelector('strong').textContent.trim(), { Completed: Number(cells[1].textContent), Supported: found ? Number(found[1]) : 0, Before: cells[2].textContent.trim() }]
  })))
}
// The Counted releases table's rows per stream and kind.
async function countedRows(panel) {
  const headers = (await panel.locator('thead th').allInnerTexts()).map((entry) => entry.replace(/ⓘ/g, '').replace(/\s+/g, ' ').trim().toLowerCase())
  const stream = headers.indexOf('stream'), kind = headers.indexOf('counted as'), months = headers.indexOf('months')
  assert.ok(stream >= 0 && kind >= 0 && months >= 0, headers.join(' / '))
  return await panel.locator('tbody tr').evaluateAll((rows, [s, k, m]) => rows.map((row) => { const cells = [...row.children].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()); return { stream: cells[s], kind: cells[k], months: cells[m] } }), [stream, kind, months])
}
const perStream = (rows) => { const counts = {}; for (const row of rows) { counts[row.stream] ??= { Completed: 0, Supported: 0 }; counts[row.stream][row.kind]++ } return counts }
const shape = (table) => Object.fromEntries(Object.entries(table).filter(([, value]) => value.Completed + value.Supported > 0).map(([name, value]) => [name, { Completed: value.Completed, Supported: value.Supported }]))

// QV-129: the line charts of a period view — the monthly chart's header totals are the period table's Total row
// (this period, the period compared with), and the cumulative chart ends at the same totals.
async function linesMatchTable(page, table, label) {
  const monthly = page.locator('.panel.pulse-yoy').filter({ has: page.locator('h2', { hasText: `Completed releases per month · ${label}` }) })
  await monthly.locator('svg.viz-fixed').waitFor()
  const totals = (await table.locator('tbody tr.matrix-total td').allInnerTexts()).map((cell) => cell.trim())
  const header = (await monthly.locator('.record-count').innerText()).trim()
  assert.deepEqual([...header.matchAll(/: (\d+|—)/g)].map((match) => match[1]).slice(0, 2), [totals[1], totals[2]], `${label}: the table’s Total`)
  const cumulative = page.locator('.panel.pulse-yoy-cumulative')
  assert.equal((await cumulative.locator('.record-count').innerText()).trim().replace(/ by \w+ \d{4}/, ''), header)
  assert.equal(await page.locator('.pulse-compare').count(), 0, 'no Completed and Supported chart')
}

test('TC-QV-69: Pulse Check → Date range — starts as the month before the header month, counts by day, explains a wrong range and keeps the last valid one, exports the Counted releases named after the range, and is remembered', async () => {
  const { page, context, errors } = await open()
  const period = page.getByLabel('Period', { exact: true })
  assert.deepEqual(await period.locator('option').allInnerTexts(), ['Month', 'Quarter', 'Half-year', 'Year', 'PI', 'Date range'])
  await period.selectOption('range')
  const from = page.getByLabel('From', { exact: true }), to = page.getByLabel('To', { exact: true })
  await from.waitFor()
  assert.deepEqual([await from.inputValue(), await to.inputValue()], ['2026-10-01', '2026-10-31'], 'the month before the header month')
  // UI-43: the date fields are as tall as the other controls of the period bar.
  assert.equal(Math.round((await from.boundingBox()).height), Math.round((await period.boundingBox()).height))
  // The whole of October as a range counts as the October of the Quarter view counts it: the table against the
  // Counted releases rows, per stream and kind.
  const releases = panelOf(page, /^Releases · 1 Oct 2026 – 31 Oct 2026 vs 31 Aug 2026 – 30 Sept? 2026/)
  await releases.waitFor()
  const october = await periodTable(releases)
  const counted = panelOf(page, /^Counted releases · 1 Oct 2026 – 31 Oct 2026/)
  await counted.waitFor()
  assert.deepEqual(perStream(await countedRows(counted)), shape(october))
  assert.deepEqual([october['Digital Platform'].Completed, october['Digital Platform'].Supported, october.Interoperability.Completed], [2, 2, 1])
  assert.match(await infoText(page, releases), /both included, UTC\), each release once/)
  await linesMatchTable(page, releases, '1 Oct 2026 – 31 Oct 2026')
  // By day: from 4 Oct DoseNav's SFV (2 Oct) is left out but its DT (5 Oct) keeps it; IOCC's Release Plan of 3 Oct goes.
  await from.fill('2026-10-04')
  const narrowed = panelOf(page, /^Releases · 4 Oct 2026 – 31 Oct 2026 vs 6 Sept? 2026 – 3 Oct 2026/)
  await narrowed.waitFor()
  const fourth = await periodTable(narrowed)
  assert.deepEqual([fourth['Digital Platform'].Completed, fourth['Digital Platform'].Supported], [2, 2])
  assert.equal(fourth.Interoperability.Completed, 1)
  const countedFourth = panelOf(page, /^Counted releases · 4 Oct 2026 – 31 Oct 2026/)
  await countedFourth.waitFor()
  assert.deepEqual(perStream(await countedRows(countedFourth)), shape(fourth))
  await linesMatchTable(page, narrowed, '4 Oct 2026 – 31 Oct 2026')
  // Under 28 days: the tiles and the table count it, the chart says why it is not drawn and there is no cumulative chart.
  await from.fill('2026-10-20')
  await panelOf(page, /^Releases · 20 Oct 2026 – 31 Oct 2026/).waitFor()
  await page.locator('.panel.pulse-yoy').getByText('No month-by-month chart.').waitFor()
  assert.match(await page.locator('.panel.pulse-yoy').innerText(), /shorter than 28 days/)
  assert.equal(await page.locator('.panel.pulse-yoy-cumulative').count(), 0)
  await from.fill('2026-10-04')
  await panelOf(page, /^Releases · 4 Oct 2026 – 31 Oct 2026/).waitFor()
  // A wrong range: the reason under the fields, the last valid range still shown.
  await to.fill('2026-10-02')
  await page.locator('.notice.error', { hasText: 'To is before From' }).waitFor()
  assert.match(await text(page.locator('.notice.error')), /Still showing the last valid range/)
  assert.equal(await narrowed.count(), 1)
  await to.fill('2026-10-31')
  await page.locator('.notice.error').waitFor({ state: 'detached' })
  // Export: one file named after the range.
  const exportButton = countedFourth.getByRole('button', { name: /^Export/ }).first()
  const download = page.waitForEvent('download')
  const menu = /▾/.test(await exportButton.innerText())
  await exportButton.click()
  if (menu) await page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()
  const file = await download
  assert.match(file.suggestedFilename(), /^Counted[- ]releases[- ]2026-10-04[- ]to[- ]2026-10-31\.csv$/)
  const csv = readFileSync(await file.path(), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim().split('\n')
  assert.equal(csv.length - 1, (await countedRows(countedFourth)).length, 'every row of the table')
  // Remembered: after a reload the same range.
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Pulse Check')
  await panelOf(page, /^Releases · 4 Oct 2026 – 31 Oct 2026/).waitFor()
  assert.deepEqual([await page.getByLabel('From', { exact: true }).inputValue(), await page.getByLabel('To', { exact: true }).inputValue()], ['2026-10-04', '2026-10-31'])
  await page.getByLabel('Period', { exact: true }).selectOption('month')
  await page.getByRole('tab', { name: /^Releases ·/ }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-69: Pulse Check → PI — without the PI’s dates (no Time Writing PAT) the view gives the reason and no counts, and Use the PI’s dates is disabled', async () => {
  const { page, context, errors } = await open()
  const iterationReads = []
  page.on('request', (request) => { if (/iterations/i.test(request.url())) iterationReads.push(request.url()) })
  await page.getByLabel('Period', { exact: true }).selectOption('pi')
  const empty = page.locator('.empty-state', { hasText: 'cannot be counted' })
  await empty.waitFor()
  assert.match(await text(empty), /dates are not known|No PI is known/)
  assert.match(await text(empty), /Date range still counts by day/)
  const use = page.getByRole('button', { name: 'Use the PI’s dates' })
  assert.equal(await use.isDisabled(), true)
  assert.equal(await page.locator('.panel h2', { hasText: /^Counted releases/ }).count(), 0, 'no counts without the PI’s dates')
  await page.getByLabel('Period', { exact: true }).selectOption('month')
  await page.getByRole('tab', { name: /^Releases ·/ }).waitFor()
  assert.deepEqual(iterationReads, [])
  assert.deepEqual(errors, [])
  await context.close()
})

// The Time Writing connection on dev.azure.com, faked: the iteration tree with two dated PIs; every other read answers
// empty. The iteration reads are recorded, so the scenario sees when Pulse Check reads them.
const node = (path, children = [], attributes) => ({ name: path.split('\\').at(-1) || 'Quality', path: `\\Quality\\Iteration${path ? `\\${path}` : ''}`, ...(attributes ? { attributes } : {}), children })
const dated = (start, finish) => ({ startDate: `${start}T00:00:00Z`, finishDate: `${finish}T00:00:00Z` })
function fakeTimeWriting() {
  const reads = []
  const route = (route) => {
    const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (/iterations$/.test(path)) reads.push(path)
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: [] })
    if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json(node('', [node('PI 2026.3', [], dated('2026-06-11', '2026-09-09')), node('PI 2026.4', [], dated('2026-09-10', '2026-11-11'))]))
    return json({ value: [] })
  }
  return { route, reads }
}

test('TC-QV-69: Pulse Check → PI — the iterations are read only once Period is PI; a PI with dates counts its months against the previous PI, and Use the PI’s dates switches to a Date range over its days', async () => {
  const timeWriting = fakeTimeWriting()
  const tw = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'y'.repeat(52), reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }
  const opened = await openPage(app, { roles: true, initArg: { state, profiles: [...profiles, tw] }, routes: (context) => context.route('https://dev.azure.com/**', timeWriting.route), init: (data) => {
    if (sessionStorage.getItem('pulse-period-pi')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    sessionStorage.setItem('pulse-period-pi', 'seeded')
  } })
  const { page, context, errors } = opened
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  // Home reads the iterations once for its PI Review card (NAV-111); from here on only the reads of Pulse Check count.
  for (let i = 0; i < 400 && timeWriting.reads.length < 2; i++) await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(timeWriting.reads.length, 2, 'the read of Home')
  timeWriting.reads.length = 0
  await navigate(page, 'Pulse Check')
  await page.getByLabel('Month', { exact: true }).fill('2026-11')
  const period = page.getByLabel('Period', { exact: true })
  // Month and Date range read no iterations.
  await page.getByRole('tab', { name: /^Releases ·/ }).waitFor()
  await period.selectOption('range')
  await panelOf(page, /^Releases · 1 Oct 2026 – 31 Oct 2026/).waitFor()
  assert.deepEqual(timeWriting.reads, [], 'no iteration read for Month or Date range')
  // PI: the iterations are read; the PIs are listed with their dates.
  await period.selectOption('pi')
  const releases = panelOf(page, /^Releases · PI 2026\.4 vs PI 2026\.3/)
  await releases.waitFor()
  assert.ok(timeWriting.reads.length > 0, 'the iterations were read for PI')
  const pis = await page.locator('.dash-filters select[aria-label="PI"] option').allInnerTexts()
  assert.equal(pis.length, 2)
  assert.match(pis[0], /^PI 2026\.4 · 10 Sept? 2026 – 11 Nov 2026$/)
  assert.match(pis[1], /^PI 2026\.3 · 11 Jun 2026 – 9 Sept? 2026$/)
  // Its months: September and October (November's 15th is after the PI), as the PI deck counts it.
  assert.match(await infoText(page, releases), /September 2026, October 2026/)
  await panelOf(page, /^Counted releases · PI 2026\.4/).waitFor()
  const table = await periodTable(releases)
  assert.deepEqual([table['Digital Platform'].Completed, table.Interoperability.Completed], [2, 1], 'DoseNav and Cora (October), not Vista (November)')
  await linesMatchTable(page, releases, 'PI 2026.4 vs PI 2026.3')
  // Use the PI's dates: a Date range over the PI's exact days, where Vista's DT of 10 Nov counts.
  await page.getByRole('button', { name: 'Use the PI’s dates' }).click()
  const byDay = panelOf(page, /^Releases · 10 Sept? 2026 – 11 Nov 2026/)
  await byDay.waitFor()
  assert.deepEqual([await page.getByLabel('From', { exact: true }).inputValue(), await page.getByLabel('To', { exact: true }).inputValue()], ['2026-09-10', '2026-11-11'])
  assert.equal((await periodTable(byDay))['Digital Platform'].Completed, 3)
  await period.selectOption('month')
  await page.getByRole('tab', { name: /^Releases ·/ }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
