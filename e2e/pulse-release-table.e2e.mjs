import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { fixture, infoText, navigate, openPage, startApp, text, toggleFilter } from './helpers.mjs'
import { seedState } from '../src/seed.ts'

// Pulse Check's Counted releases table (QV-75, QV-76; TC-QV-57 UAT): one table of the releases behind the page's
// Completed and Supported counts. For every stream the number of its Completed rows and of its Supported rows is read
// from the table and compared with the numbers the page itself shows — the quadrants and the Supported summary on the
// Month tabs (Releases, Current month releases), the period table in the Quarter view; an entered count is that many
// rows "(entered by an Admin)"; a stream left out by Streams not counted stays, greyed, and leaves the panel's count;
// Export downloads one file with every row. Synthetic data only (DP, IOCC and Tool Validations views as fetched, a CP
// count entered by an Admin, the S&S IT Windchill export from e2e/fixtures); nothing leaves the machine. Every step
// waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// Optional screenshots (E2E_SHOTS=<folder>); the assertions never depend on them.
const shots = process.env.E2E_SHOTS
const shot = async (locator, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await locator.screenshot({ path: `${shots}/${name}.png` }) }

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
    if (sessionStorage.getItem('pulse-release-table')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    sessionStorage.setItem('pulse-release-table', 'seeded')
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
const countedPanel = (page, label) => panelOf(page, new RegExp(`^Counted releases · ${label}`))
// The table's rows as [Stream, Counted as, Release] and their number per stream and kind.
async function tableRows(panel) {
  // The headings as written (the style sheet shows them in capitals), without the ⓘ of a hint.
  const headers = (await panel.locator('thead th').allInnerTexts()).map((entry) => entry.replace(/ⓘ/g, '').replace(/\s+/g, ' ').trim().toLowerCase())
  const at = (name) => { const index = headers.indexOf(name.toLowerCase()); assert.ok(index >= 0, `column ${name} in ${headers.join(' | ')}`); return index }
  const stream = at('Stream'), kind = at('Counted as'), release = at('Release')
  return await panel.locator('tbody tr').evaluateAll((rows, [s, k, r]) => rows.map((row) => { const cells = [...row.children].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()); return { stream: cells[s], kind: cells[k], release: cells[r], greyed: row.classList.contains('not-counted') } }), [stream, kind, release])
}
const perStream = (rows) => { const counts = {}; for (const row of rows) { counts[row.stream] ??= { Completed: 0, Supported: 0 }; counts[row.stream][row.kind]++ } return counts }
// The numbers the Month tab shows: each quadrant's two counts (its second one is the Supported count only when it says
// "supported") and the Supported summary's lines "Stream [n]".
async function monthCounts(page) {
  const quadrants = await page.locator('.release-quadrant:not(.release-quadrant-total)').evaluateAll((panels) => panels.map((panel) => {
    const counts = [...panel.querySelectorAll('.quadrant-counts > div')].map((entry) => ({ value: Number(entry.querySelector('strong').textContent), label: entry.querySelector('span').textContent.trim() }))
    return { name: panel.querySelector('h2').textContent.trim(), completed: counts[0].value, supported: counts[1].label === 'supported' ? counts[1].value : undefined }
  }))
  const lines = await page.locator('.supported-summary li').evaluateAll((items) => items.map((entry) => { const found = /^(.*) \[(\d+)\]$/.exec(entry.querySelector('strong').textContent.trim()); return { name: found[1], count: Number(found[2]) } }))
  const expected = {}
  for (const quadrant of quadrants) expected[quadrant.name] = { Completed: quadrant.completed, Supported: quadrant.supported ?? lines.find((line) => line.name === quadrant.name)?.count ?? 0 }
  // The Windchill exports have no quadrant: their Supported summary line is their count.
  for (const line of lines) expected[line.name] ??= { Completed: 0, Supported: line.count }
  return { expected, quadrants, lines }
}
const withRows = (counts) => Object.fromEntries(Object.entries(counts).filter(([, value]) => value.Completed + value.Supported > 0))
const totalOf = (counts, names = Object.keys(counts)) => names.reduce((sum, name) => ({ completed: sum.completed + counts[name].Completed, supported: sum.supported + counts[name].Supported }), { completed: 0, supported: 0 })

async function monthEquals(page, label) {
  const panel = countedPanel(page, label)
  await panel.waitFor()
  await page.locator('.release-quadrant').first().waitFor()
  const { expected } = await monthCounts(page)
  const rows = await tableRows(panel)
  assert.deepEqual(perStream(rows), withRows(expected), `${label}: the table's rows per stream and kind are the counts the page shows`)
  const total = totalOf(expected)
  assert.match(await text(panel.locator('.record-count')), new RegExp(`^${total.completed} completed · ${total.supported} supported$`))
  return { panel, rows, expected }
}

test('TC-QV-57: Pulse Check — the Counted releases table’s rows per stream and kind equal the counts of the Releases tab and of the Current month releases tab; an entered count is listed as marked rows; a stream not counted stays, greyed; Export is offered and downloads one file', async () => {
  const { page, context, errors } = await open()
  await page.getByRole('tab', { name: /^Releases ·/ }).click()
  const october = await monthEquals(page, 'October 2026')
  // The data set really counts something for every kind of stream (so the comparison is not 0 = 0).
  assert.deepEqual(['Digital Platform', 'Clinical Platform', 'Interoperability', 'Tool Validations', 'Service Platform'].map((name) => [name, october.expected[name].Completed, october.expected[name].Supported]), [['Digital Platform', 2, 2], ['Clinical Platform', 3, 2], ['Interoperability', 1, 1], ['Tool Validations', 2, 2], ['Service Platform', 0, 4]])
  // QV-58: CP's counts were entered by an Admin — that many rows, marked.
  const entered = october.rows.filter((row) => row.stream === 'Clinical Platform')
  assert.equal(entered.length, 5)
  assert.ok(entered.every((row) => row.release === '(entered by an Admin)'))
  assert.match(await text(october.panel.locator('tbody tr', { hasText: '(entered by an Admin)' }).first()), /Entered by an Admin \(no release rows\)/)
  // DP's release links to its work item; ⓘ says what a row is.
  const link = october.panel.locator('tbody tr', { hasText: 'DoseNav 2.1' }).first().getByRole('link', { name: 'DoseNav 2.1' })
  assert.equal(await link.getAttribute('href'), 'https://tfs.example.invalid/DHP/_workitems/edit/1')
  assert.equal(await link.getAttribute('rel'), 'noreferrer')
  assert.match(await infoText(page, october.panel), /One row per release and kind behind the counts of this view/)
  await shot(october.panel, 'pulse-counted-releases-month')

  // Streams not counted: S&S IT's rows stay, greyed, with Counted = Not counted; the panel's count leaves them out.
  await toggleFilter(page, 'Streams not counted', 'Service Platform')
  await october.panel.locator('tbody tr.not-counted').first().waitFor()
  const greyed = (await tableRows(october.panel)).filter((row) => row.greyed)
  assert.deepEqual([greyed.length, [...new Set(greyed.map((row) => row.stream))]], [4, ['Service Platform']])
  assert.match(await text(october.panel.locator('tbody tr.not-counted').first()), /Not counted/)
  const counted = totalOf(october.expected, Object.keys(october.expected).filter((name) => name !== 'Service Platform'))
  await october.panel.locator('.record-count', { hasText: `${counted.completed} completed · ${counted.supported} supported` }).waitFor()
  assert.match(await infoText(page, october.panel), /Not counted \(Streams filter\): Service Platform\. Their rows stay in the table, greyed, with Counted = Not counted\./)

  // Export: one file, named after the panel, with every row of the table (the stream not counted included).
  const exportButton = october.panel.getByRole('button', { name: /^Export/ }).first()
  await exportButton.waitFor()
  const download = page.waitForEvent('download')
  const menu = /▾/.test(await exportButton.innerText())
  await exportButton.click()
  if (menu) await page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()
  const file = await download
  assert.match(file.suggestedFilename(), /^Counted[- ]releases[- ]October[- ]2026\.csv$/, 'named after the panel (the shared export writes the spaces as hyphens)')
  const csv = readFileSync(await file.path(), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim().split('\n')
  assert.match(csv[0], /Stream.*Counted as.*Release.*Date.*Month.*Source.*Data from.*Documents.*Details.*Counted/)
  assert.equal(csv.length - 1, october.rows.length, 'every row of the table')
  assert.equal(csv.filter((line) => /Service Platform/.test(line) && /Not counted/.test(line)).length, 4)
  assert.equal(csv.filter((line) => line.includes('(entered by an Admin)')).length, 5)
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await october.panel.locator('tbody tr.not-counted').first().waitFor({ state: 'detached' })

  // The Current month releases tab: the header month, counted the same way.
  await page.getByRole('tab', { name: /^Current month releases ·/ }).click()
  const november = await monthEquals(page, 'November 2026')
  assert.deepEqual([november.expected['Digital Platform'], november.expected.Interoperability, november.expected['Clinical Platform']], [{ Completed: 1, Supported: 1 }, { Completed: 1, Supported: 2 }, { Completed: 0, Supported: 0 }])
  assert.equal(await countedPanel(page, 'October 2026').count(), 0, 'one table per view')
  // No table on the Last month comparison and on the Monthly pack.
  await page.getByRole('tab', { name: /^Last month ·/ }).click()
  await panelOf(page, /^Releases · October 2026 vs November 2026/).waitFor()
  assert.equal(await page.locator('.panel h2', { hasText: /^Counted releases/ }).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-57: Pulse Check — in the Quarter view the Counted releases table’s rows per stream and kind equal the period table’s Releases and supported numbers; each release once with its months; no entered rows; Export is offered', async () => {
  const { page, context, errors } = await open()
  await page.locator('.pulse-period select').first().selectOption('quarter')
  const releases = panelOf(page, /^Releases · Q4 2026 vs Q3 2026/)
  await releases.waitFor()
  const panel = countedPanel(page, 'Q4 2026')
  await panel.waitFor()
  // The period table: per stream its Releases of the quarter and, where it says so, its supported releases.
  const expected = Object.fromEntries(await releases.locator('tbody tr:not(.matrix-total)').evaluateAll((rows) => rows.map((row) => {
    const cells = [...row.children], last = cells[4].textContent.replace(/\s+/g, ' ').trim(), found = /^(\d+)\s*supported$/.exec(last)
    return [cells[0].querySelector('strong').textContent.trim(), { Completed: Number(cells[1].textContent), Supported: found ? Number(found[1]) : 0 }]
  })))
  const rows = await tableRows(panel)
  assert.deepEqual(perStream(rows), withRows(expected), 'Q4 2026: the table’s rows per stream and kind are the period table’s numbers')
  // The Windchill export's releases are among the Completed here; CP's entered count is not part of the period table.
  assert.deepEqual([expected['Digital Platform'], expected['Clinical Platform'], expected['Service Platform'].Supported], [{ Completed: 3, Supported: 3 }, { Completed: 0, Supported: 0 }, 0])
  assert.ok(expected['Service Platform'].Completed > 0)
  assert.equal(rows.some((row) => row.release === '(entered by an Admin)'), false)
  const total = totalOf(expected)
  assert.match(await text(panel.locator('.record-count')), new RegExp(`^${total.completed} completed · ${total.supported} supported$`))
  // Each release once, with every month of the quarter it was counted in (IOCC's Patient Monitor 1.4: Supported in
  // October and in November).
  const monitor = panel.locator('tbody tr', { hasText: 'Patient Monitor 1.4' }).filter({ hasText: 'Supported' })
  assert.equal(await monitor.count(), 1)
  assert.match(await text(monitor), /October 2026, November 2026/)
  assert.match(await infoText(page, panel), /each release once, with every month of the period it was counted in/)
  await shot(panel, 'pulse-counted-releases-quarter')
  await panel.getByRole('button', { name: /^Export/ }).first().waitFor()
  // The Year view keeps the table before its cumulative chart.
  await page.locator('.pulse-period select').first().selectOption('year')
  await countedPanel(page, '2026').waitFor()
  await page.locator('.pulse-period select').first().selectOption('month')
  await page.getByRole('tab', { name: /^Releases ·/ }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
