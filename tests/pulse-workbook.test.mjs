import test from 'node:test'
import assert from 'node:assert/strict'
import { notCountedSection, periodSheetName, pulseWorkbookData, pulseWorkbookName, pulseWorkbookSheets, periodBounds, releaseDataHeadings, workDataHeadings } from '../src/pulseWorkbook.ts'
import { defaultStreamReleases } from '../src/releaseOverview.ts'
import { setCustomStreams, setModelReleaseFilter, streamLabel } from '../src/streams.ts'
import { setToolMasterList } from '../src/toolQueries.ts'
import { isCounted } from '../src/pulseStreams.ts'
import { readXlsx, unzip, writeXlsx } from '../src/xlsx.ts'

// QV-105, QV-108 (TC-QV-95, TC-QV-98): Pulse Check → Download (Excel) — one sheet per period with exactly the rows behind
// its counts, Work items data, and a Summary built from them with Excel formulas (COUNTIFS), the app's own numbers cached
// and beside them (In the app, Matches), and a line chart of the Completed releases per month. The formulas are checked
// by evaluating them here over the sheets written, not only by their cached values. Synthetic data only —
// the data set of tests/pulse-release-rows.test.mjs (every release rule, the S&S IT and ECP exports) and a few
// Features and User Stories under two Epics.
const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://example.invalid/${id}`, ...extra })
const source = (connectionId, items, extra = {}) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T08:00:00Z', items, ...extra })
const slotColumns = [1, 2].flatMap((n) => [{ ref: `Custom.ApproverName${n}`, name: `ApproverName${n}` }, { ref: `Custom.ApproverFunction${n}`, name: `ApproverFunction${n}` }, { ref: `Custom.ApproverApprovalDate${n}`, name: `ApproverApprovalDate${n}` }])
const qa = (date, n = 1) => ({ [`Custom.ApproverName${n}`]: 'Ana Costa', [`Custom.ApproverFunction${n}`]: 'QAQE for Software', [`Custom.ApproverApprovalDate${n}`]: date })

// DP: DoseNav 2.1 — SFV and DT Done in October (Completed and Supported); Vista 1.0 — DT Done in November; Cora 3.0 —
// listed in October by its planned DT, PRD Done in October (Supported only), State Closed.
const dp = (id, name, release, fields, state = 'Active') => item(id, 'Release', `${name} ${release}`, { state, areaPath: `DHP\\${name}`, fields: { PsName: name, Release: release, ...fields } })
const dpItems = [
  dp(1, 'DoseNav', '2.1', { 'Custom.DDTDate': '2026-10-05T00:00:00Z', 'Custom.DDTStatus': 'Done', DRfHDate: '2026-10-02T00:00:00Z', DRfHStatus: 'Done' }),
  dp(2, 'Vista', '1.0', { 'Custom.DDTDate': '2026-11-10T00:00:00Z', 'Custom.DDTStatus': 'Done' }),
  dp(3, 'Cora', '3.0', { 'Custom.DDTDate': '2026-10-20T00:00:00Z', 'Custom.DDTStatus': 'Planned', DRPCDate: '2026-10-12T00:00:00Z', DRPCStatus: 'Done' }, 'Closed'),
]
// CP: Release 26.5 — main Release Notes signed in October (Completed); Release 26.7 — another document signed in October
// (Supported only) and its main Release Notes in November.
const cpItems = [
  item(200, 'Release', 'Release 26.5 ClinicalPlatform'), item(201, 'Folder', 'Reports', { parentId: 200 }), item(202, 'Document', 'Release Notes 26.5', { parentId: 201, fields: { 'Custom.DocType': 'Release Notes', ...qa('2026-10-16T16:34:23Z') } }),
  item(400, 'Release', 'Release 26.7 ClinicalPlatform'), item(401, 'Folder', 'Plans', { parentId: 400 }), item(402, 'Document', 'Test Plan', { parentId: 401, fields: { 'Custom.DocType': 'Test Plan', ...qa('2026-10-11T08:00:00Z') } }),
  item(403, 'Folder', 'Reports', { parentId: 400 }), item(404, 'Document', 'Release Notes 26.7', { parentId: 403, fields: { 'Custom.DocType': 'Release Notes', ...qa('2026-11-04T08:00:00Z') } }),
]
const cpColumns = [{ ref: 'Custom.DocType', name: 'Type' }, ...slotColumns]
// IOCC: Patient Monitor 1.4 — Release Plan and Release Notes signed in October (Completed and Supported), a Verification
// Report in November; Gateway 2.0 — a Release Plan in October (Supported only).
const iocc = (id, title, approvalDate, group = 'Core') => item(id, 'Document', title, { areaPath: `DHP\\IOCC\\${group}`, approvalDate })
const ioccItems = [iocc(30, 'Patient Monitor v1.4 Release Plan', '2026-10-03T10:00:00Z'), iocc(31, 'Patient Monitor v1.4 Release Notes', '2026-10-21T10:00:00Z'), iocc(32, 'Patient Monitor v1.4 Verification Report', '2026-11-05T10:00:00Z'), iocc(33, 'Gateway v2.0 Release Plan', '2026-10-09T10:00:00Z', 'Mobile')]
// Content: one Azure DevOps release, and the model folders of the S&S IT export (group folder GRP-A at level 2).
const contentItems = [item(40, 'Document', 'Label Set ABC v4', { areaPath: 'DHP\\Content', approvalDate: '2026-10-08T10:00:00Z' })]
// Tool Validations, two queries: Minitab 21 — changed and signed in October; LabVIEW 2020 — changed in October, signed in November.
const tool = (id, title, changedDate) => item(id, 'Tool', title, { changedDate, fields: {} })
const toolItems = [tool(10, 'Minitab 21', '2026-10-05T10:00:00Z'), tool(11, 'LabVIEW 2020', '2026-10-30T10:00:00Z')]
const toolDocuments = [item(100, 'Document', 'Minitab 21 Validation Report', { parentId: 10, fields: qa('2026-10-20T09:00:00Z') }), item(101, 'Document', 'LabVIEW 2020 Report', { parentId: 11, fields: qa('2026-11-02T09:00:00Z') })]
// A custom stream by path: Gateway 2.1, a document in October and one in November.
const platformItems = [item(50, 'Document', 'Gateway Release Notes', { areaPath: 'DHP\\Gateway', iterationPath: 'DHP\\Release 2.1', approvalDate: '2026-10-05T10:00:00Z' }), item(51, 'Document', 'Gateway Plan', { areaPath: 'DHP\\Gateway', iterationPath: 'DHP\\Release 2.1', approvalDate: '2026-11-03T10:00:00Z' })]

const columns = ['Name', 'Location', 'Last Modified']
const row = (Name, Location, date) => ({ Name, Location, 'Last Modified': date })
// S&S IT: Remote Diagnostics 1.6 has documents dated in October (two) and November, 1.7 in November; a release whose
// name starts like a formula; the model folders counted for Content (not for S&S IT, CMR-11).
const snsRows = [
  row('Report', '/Products/Remote Diagnostics/1.6/DHF', '2026-10-02'), row('Plan', '/Products/Remote Diagnostics/1.6/DHF', '2026-10-14'), row('Summary', '/Products/Remote Diagnostics/1.6/DHF', '2026-11-01'),
  row('SRS', '/Products/Remote Diagnostics/1.7/DHF', '2026-11-03'),
  row('Sheet', '/Products/=cmd Tool/2.0/DHF', '2026-10-09'),
  row('Model plan', '/Models/GRP-A/Model X/1.0', '2026-10-06'), row('Model report', '/Models/GRP-A/Model X/1.0', '2026-10-12'), row('Model old', '/Models/GRP-A/Model X/1.0', '2026-12-01'),
]
const ecpRows = [row('Charter', 'Projects/123456 Patient Monitor Upgrade/Design Phase', '2026-10-07'), row('Plan', 'Projects/PJ-77 Lab Automation/DHF', '2026-11-12')]
const windchill = {
  views: [{ id: 'w1', name: 'S&S IT', exportFile: 'sns.csv', columns }, { id: 'w2', name: 'ECP', exportFile: 'ecp.csv', columns }],
  sources: [{ viewId: 'w1', name: 'S&S IT', fetchedAt: '2026-11-18T09:00:00Z', query: 'file:sns.csv', columns, rows: snsRows }, { viewId: 'w2', name: 'ECP', fetchedAt: '2026-11-19T09:00:00Z', query: 'file:ecp.csv', columns, rows: ecpRows }],
}
const full = {
  profiles: [{ id: 'dp', reason: 'DP', viewName: 'DP [Releases]', role: 'reference' }, { id: 'cp', reason: 'CP', role: 'reference' }, { id: 'io', reason: 'IOCC', role: 'reference' }, { id: 'ct', reason: 'Content', role: 'reference' }, { id: 'tv', reason: 'Tool Validations', role: 'reference' }, { id: 'tvd', reason: 'Tool Validations Documents', role: 'reference' }, { id: 'pl', reason: 'Platform', role: 'reference' }],
  state: {
    azureSources: [source('dp', dpItems), source('cp', cpItems, { columns: cpColumns }), source('io', ioccItems), source('ct', contentItems), source('tv', toolItems, { columns: [{ ref: 'System.Title', name: 'Title' }] }), source('tvd', toolDocuments, { columns: slotColumns }), source('pl', platformItems)],
    releaseSourceSettings: { modelReleases: { folders: ['GRP-A'] } },
    windchillSources: windchill.sources,
  },
  windchill,
}
// The second data set: Tool Validations from one query; CP and DP not set up with entered counts; IOCC set up but not
// fetched, with an entered Supported count only; Content not set up; no Windchill export imported.
const sparse = {
  profiles: [{ id: 'tv', reason: 'Tool Validations', role: 'reference' }, { id: 'io', reason: 'IOCC', role: 'reference' }],
  state: {
    azureSources: [source('tv', [item(60, 'Document', 'Minitab 21 Validation Report', { areaPath: 'DHP\\Tool Validations\\Minitab', approvalDate: '2026-10-05T10:00:00Z' }), item(61, 'Document', 'Polarion Validation Plan', { areaPath: 'DHP\\Tool Validations\\Polarion', approvalDate: '2026-10-06T10:00:00Z' })])],
    releaseSourceSettings: { countOverrides: { CP: { '2026-10': { completed: 3, supported: 5 } }, DP: { '2026-10': { completed: 2 } }, IOCC: { '2026-10': { supported: 4 } } } },
  },
  windchill: { views: [{ id: 'w1', name: 'S&S IT', exportFile: 'sns.csv', columns }], sources: [] },
}
const custom = [{ name: 'Platform', source: 'azure', rule: 'path', fuzzy: false, epics: [] }]
// The app sets the model folder filter from the shared settings (CMR-11: S&S IT leaves the model documents to Content).
const withSetup = (run) => { setCustomStreams(custom); setToolMasterList(undefined); setModelReleaseFilter({ level: 2, folders: ['GRP-A'] }); try { return run() } finally { setCustomStreams([]); setModelReleaseFilter(undefined) } }
const streamsOf = (data, month) => defaultStreamReleases(data.state, data.profiles, month, 'UTC')
const count = (rows, stream, kind) => rows.filter((entry) => entry.stream === stream && entry.kind === kind).length
// What the page shows for a month: the quadrant's numbers, and the Supported summary's line of a stream ([n]).

// Work items: Epic 900 with a Feature opened in October and closed in November, a User Story opened in November and
// finished without a Closed Date (counted by its last change, in December), a removed Feature (not counted); Epic 910
// with a Feature whose title starts like a formula; the absence Epic 999 with a Feature (left out); a Feature of
// September (another quarter).
const work = (id, workItemType, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title: `Item ${id}`, areaPath: 'DHP', url: `https://example.invalid/${id}`, state: 'Active', ...extra })
const items = [
  work(900, 'Epic', { title: 'Platform work' }), work(910, 'Epic', { title: 'Mobile work' }), work(999, 'Epic', { title: 'Absence' }),
  work(901, 'Feature', { parentId: 900, createdDate: '2026-10-03T10:00:00Z', closedDate: '2026-11-12T10:00:00Z', state: 'Closed' }),
  work(902, 'User Story', { parentId: 901, createdDate: '2026-11-04T10:00:00Z', changedDate: '2026-12-02T10:00:00Z', state: 'Closed' }),
  work(903, 'Feature', { parentId: 900, createdDate: '2026-10-05T10:00:00Z', state: 'Removed' }),
  work(911, 'Feature', { parentId: 910, title: '=HYPERLINK("https://example.invalid","x")', createdDate: '2026-12-01T10:00:00Z' }),
  work(990, 'Feature', { parentId: 999, createdDate: '2026-10-10T10:00:00Z' }),
  work(920, 'Feature', { parentId: 910, createdDate: '2026-09-10T10:00:00Z' }),
]
const q4 = ['2026-10', '2026-11', '2026-12'], q3 = ['2026-07', '2026-08', '2026-09']
const slices = (data, label, months, days = months.map(() => undefined)) => ({ label, months, days, perMonth: months.map((month, index) => defaultStreamReleases(data.state, data.profiles, month, 'UTC', days[index])) })
const excluded = ['ECP']
const inputOf = (data, extra = {}) => ({ current: slices(data, 'Q4 2026', q4), previous: slices(data, 'Q3 2026', q3), windchill: data.windchill, profiles: data.profiles, items, absenceEpicId: 999, counted: (name) => isCounted(excluded, name), notCounted: excluded.map(streamLabel), made: new Date(2026, 11, 21, 9, 30), ...extra })
const sheetOf = (sheets, name) => sheets.find((sheet) => sheet.name === name).rows
// A cell's value as Excel shows it before recalculating: a formula's cached value, else the cell.
const v = (cell) => cell && typeof cell === 'object' && 'formula' in cell ? cell.cached : cell
// The rows of a Summary table: from its heading row to its Total row.
const tableOf = (rows, first) => { const start = rows.findIndex((row) => v(row[0]) === first), end = rows.findIndex((row, index) => index > start && v(row[0]) === 'Total'); return { start, head: rows[start], body: rows.slice(start + 1, end), total: rows[end], totalAt: end } }
const tile = (rows, label) => rows.find((row) => v(row[0]) === label)
const letters = (column) => [...column].reduce((n, char) => n * 26 + char.charCodeAt(0) - 64, 0) - 1

// A small evaluator of the Summary's formula templates over the sheets written (COUNTIFS with exact, case-insensitive
// criteria; references; B-C; SUM; IF(AND(..)); & with texts), so the formulas are proven, not only their cached values.
function evaluator(sheets) {
  const byName = new Map(sheets.map((sheet) => [sheet.name, sheet.rows]))
  const cellOf = (rows, ref) => { const [, c, r] = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref); return v(rows[Number(r) - 1]?.[letters(c)]) }
  const plain = (value) => value && typeof value === 'object' && 'date' in value ? value.date.getTime() : value
  const evaluate = (formula, rows = byName.get('Summary')) => {
    let m
    if ((m = /^COUNTIFS\((.*)\)$/.exec(formula))) {
      const parts = m[1].split(/,(?='(?:[^']|'')+'!\$[A-Z]+:\$[A-Z]+,)/)
      const conditions = parts.map((part) => { const [, sheet, column, criterion] = /^'((?:[^']|'')+)'!\$([A-Z]+):\$[A-Z]+,(.*)$/.exec(part); return { rows: byName.get(sheet.replaceAll("''", "'")), column: letters(column), criterion } })
      const wanted = conditions.map(({ criterion }) => { let c; if ((c = /^"([^"]*)"$/.exec(criterion))) return c[1]; if ((c = /^"="&SUBSTITUTE\(SUBSTITUTE\(SUBSTITUTE\((\$[A-Z]+\d+),"~","~~"\),"\*","~\*"\),"\?","~\?"\)$/.exec(criterion))) return cellOf(rows, c[1]); if (/^\$[A-Z]+\d+$/.test(criterion)) return cellOf(rows, criterion); throw new Error(`criterion ${criterion}`) })
      const data = conditions[0].rows
      return data.filter((row) => conditions.every(({ column }, at) => { const cell = plain(v(row[column])), want = plain(wanted[at]); return want === '' ? cell == null || cell === '' : typeof want === 'string' ? String(cell ?? '').toLowerCase() === want.toLowerCase() : cell === want })).length
    }
    if ((m = /^(.*)&" opened"$/.exec(formula))) return `${evaluate(m[1])} opened`
    if ((m = /^\$B\$(\d+)&": "&([A-Z]+\d+)$/.exec(formula))) return `${cellOf(rows, `B${m[1]}`)}: ${evaluate(m[2])}`
    if ((m = /^"against "&\$B\$(\d+)$/.exec(formula))) return `against ${cellOf(rows, `B${m[1]}`)}`
    if ((m = /^([A-Z]+\d+)-([A-Z]+\d+)$/.exec(formula))) return evaluate(m[1]) - evaluate(m[2])
    if ((m = /^SUM\(([A-Z]+)(\d+):[A-Z]+(\d+)\)$/.exec(formula))) { let total = 0; for (let r = Number(m[2]); r <= Number(m[3]); r++) total += evaluate(`${m[1]}${r}`); return total }
    if ((m = /^IF\(AND\((.*)\),"Yes","No"\)$/.exec(formula))) return m[1].split(',').every((pair) => { const [a, b] = pair.split('='); return evaluate(a) === evaluate(b) }) ? 'Yes' : 'No'
    if (/^[A-Z]+\d+$/.test(formula)) { const cell = rows[Number(formula.replace(/^[A-Z]+/, '')) - 1]?.[letters(formula.replace(/\d+$/, ''))]; return cell && typeof cell === 'object' && 'formula' in cell ? evaluate(cell.formula, rows) : v(cell) }
    throw new Error(`formula ${formula}`)
  }
  return evaluate
}
// The formula templates the app may write (CON-69): only these, their inputs cell references and fixed texts.
const sheetPart = "'(?:[^']|'')+'!\\$[A-Z]+:\\$[A-Z]+"
const criterion = '(?:"(?:Completed|Supported|Counted|Opened|Closed|Feature|User Story|)"|\\$[A-Z]+\\d+|"="&SUBSTITUTE\\(SUBSTITUTE\\(SUBSTITUTE\\(\\$A\\d+,"~","~~"\\),"\\*","~\\*"\\),"\\?","~\\?"\\))'
const countifs = `COUNTIFS\\(${sheetPart},${criterion}(?:,${sheetPart},${criterion})*\\)`
const allowed = [new RegExp(`^${countifs}$`), new RegExp(`^${countifs}&" opened"$`), /^[A-Z]+\d+$/, /^[A-Z]+\d+-[A-Z]+\d+$/, /^SUM\([A-Z]+\d+:[A-Z]+\d+\)$/, /^IF\(AND\([A-Z]+\d+=[A-Z]+\d+(?:,[A-Z]+\d+=[A-Z]+\d+)*\),"Yes","No"\)$/, /^\$B\$\d+&": "&[A-Z]+\d+$/, /^"against "&\$B\$\d+$/]

// Every formula of the Summary evaluates, over the sheets written, to the value cached for it.
function checkFormulas(sheets) {
  const evaluate = evaluator(sheets), summary = sheetOf(sheets, 'Summary')
  let formulas = 0
  summary.forEach((row, r) => row.forEach((cell, c) => { if (cell && typeof cell === 'object' && 'formula' in cell) { formulas++; assert.ok(allowed.some((pattern) => pattern.test(cell.formula)), `template: ${cell.formula}`); assert.deepEqual(evaluate(cell.formula), cell.cached, `Summary!${String.fromCharCode(65 + c)}${r + 1} ${cell.formula}`) } }))
  for (const sheet of sheets.filter((entry) => entry.name !== 'Summary')) assert.ok(!sheet.rows.flat().some((cell) => cell && typeof cell === 'object' && 'formula' in cell), `${sheet.name}: no formula on a data sheet`)
  return formulas
}

test('QV-105, QV-108: one sheet per period with exactly the rows behind its counts; the Summary’s formulas count them and match the app’s numbers — every stream, both periods, by month and by day (TC-QV-95)', () => withSetup(() => {
  // A Date range by day too (4 Oct – 3 Nov against the 31 days before), as the page counts it.
  const range = [[{ from: '2026-10-04', to: '2026-10-31' }, { from: '2026-11-01', to: '2026-11-03' }], [{ from: '2026-09-03', to: '2026-09-30' }, { from: '2026-10-01', to: '2026-10-03' }]]
  for (const [L, P, now, before, days = []] of [['Q4 2026', 'Q3 2026', q4, q3], ['Nov–Dec 2026', 'Sep–Oct 2026', ['2026-11', '2026-12'], ['2026-09', '2026-10']], ['4 Oct – 3 Nov', '3 Sep – 3 Oct', ['2026-10', '2026-11'], ['2026-09', '2026-10'], range]]) for (const data of [full, sparse]) {
    const input = inputOf(data, { current: slices(data, L, now, days[0]), previous: slices(data, P, before, days[1]) })
    const sheets = pulseWorkbookSheets(input), model = pulseWorkbookData(input)
    assert.deepEqual(sheets.map((sheet) => sheet.name), ['Summary', `Releases ${L}`, `Releases ${P}`, 'Work items data'], 'one sheet per period, named after it')
    const summary = sheetOf(sheets, 'Summary'), workRows = sheetOf(sheets, 'Work items data')
    assert.deepEqual(sheetOf(sheets, `Releases ${L}`)[0], releaseDataHeadings)
    assert.ok(!releaseDataHeadings.includes('Period'), 'the sheet names the period')
    const col = (name) => releaseDataHeadings.indexOf(name), wcol = (name) => workDataHeadings.indexOf(name)
    // The streams counted first; the streams not counted after their marker row, marked Not counted.
    for (const period of [L, P]) {
      const body = sheetOf(sheets, `Releases ${period}`).slice(1), marker = body.findIndex((row) => row[0] === notCountedSection)
      const counted = marker < 0 ? body : body.slice(0, marker), left = marker < 0 ? [] : body.slice(marker + 1)
      assert.ok(counted.every((row) => row[col('Counted')] === 'Counted') && left.every((row) => row[col('Counted')] === 'Not counted'), `${period}: sections`)
      assert.ok(left.every((row) => row[col('Stream')] === streamLabel('ECP')))
    }
    const rowsIn = (period, stream, kind, countedOnly = false) => sheetOf(sheets, `Releases ${period}`).slice(1).filter((row) => (stream == null || row[col('Stream')] === stream) && row[col('Counted as')] === kind && (!countedOnly || row[col('Counted')] === 'Counted')).length
    const table = tableOf(summary, 'Stream')
    assert.deepEqual(table.head.map(v), ['Stream', `Releases ${L}`, `Releases ${P}`, 'Change', `Documents / supported ${L}`, 'Documents or supported', 'Counted', `In the app: Releases ${L}`, `In the app: Releases ${P}`, `In the app: supported ${L}`, 'Matches'])
    assert.equal(table.body.length, model.rows.length)
    table.body.forEach((row, index) => {
      const app = model.rows[index], name = v(row[0])
      assert.equal(name, streamLabel(app.name))
      // The rows of each period sheet = the app's numbers = the formulas' values; Matches Yes.
      assert.deepEqual([v(row[1]), v(row[2]), v(row[7]), v(row[8])], [rowsIn(L, name, 'Completed'), rowsIn(P, name, 'Completed'), app.releases, app.previousReleases], `${name} ${L}: Completed rows`)
      assert.equal(v(row[1]), app.releases, `${name} ${L}: rows = the count`)
      assert.equal(v(row[2]), app.previousReleases, `${name} ${P}: rows = the count`)
      if (app.supported != null) assert.deepEqual([v(row[4]), v(row[9])], [rowsIn(L, name, 'Supported'), app.supported], `${name}: Supported rows`)
      assert.equal(v(row[10]), 'Yes')
      assert.equal(v(row[6]), name === streamLabel('ECP') ? 'Not counted' : 'Counted')
    })
    // The Total and the tile: only the streams counted, by the data sheet's Counted column.
    assert.deepEqual([v(table.total[1]), v(table.total[2]), v(table.total[7]), v(table.total[8]), v(table.total[10])], [rowsIn(L, null, 'Completed', true), rowsIn(P, null, 'Completed', true), model.total, model.totalBefore, 'Yes'])
    assert.equal(v(tile(summary, `Releases · ${L}`)[1]), model.total)
    assert.equal(v(tile(summary, 'Change')[1]), model.total - model.totalBefore)
    // Features and User Stories: the tiles and the per-Epic table are the Work items data rows.
    const workCount = (type, change, epic) => workRows.slice(1).filter((row) => row[wcol('Type')] === type && row[wcol('Counted as')] === change && (epic === undefined || (row[wcol('Epic ID')] === '' ? '' : row[wcol('Epic ID')]) === epic)).length
    assert.equal(v(tile(summary, 'Features closed')[1]), workCount('Feature', 'Closed'))
    assert.equal(v(tile(summary, 'Features closed')[2]), `${workCount('Feature', 'Opened')} opened`)
    assert.equal(v(tile(summary, 'User Stories closed')[1]), workCount('User Story', 'Closed'))
    const flow = tableOf(summary, 'Stream (Epic)')
    for (const row of flow.body) assert.deepEqual(row.slice(2).map(v), [workCount('Feature', 'Opened', row[1]), workCount('Feature', 'Closed', row[1]), workCount('User Story', 'Opened', row[1]), workCount('User Story', 'Closed', row[1])], v(row[0]))
    // Per month: the months add up to the period's Releases (each release by the latest month it was counted in).
    const months = tableOf(summary, 'Month')
    assert.equal(months.body.length, now.length)
    assert.equal(months.body.reduce((sum, row) => sum + v(row[1]), 0), model.total)
    assert.equal(months.body.reduce((sum, row) => sum + v(row[3]), 0), model.totalBefore)
    assert.deepEqual([v(months.total[1]), v(months.total[3])], [model.total, model.totalBefore])
    // Every formula evaluates over the written rows to its cached value, and is one of the allowed templates.
    assert.ok(checkFormulas(sheets) > 20)
  }
  // Not 0 = 0: the full data set counts releases in both periods of Nov–Dec vs Sep–Oct, and in Q4 2 Features opened, 1 closed.
  const summary = sheetOf(pulseWorkbookSheets(inputOf(full)), 'Summary')
  assert.ok(v(tile(summary, 'Releases · Q4 2026')[1]) > 3)
  const later = sheetOf(pulseWorkbookSheets(inputOf(full, { current: slices(full, 'Nov–Dec 2026', ['2026-11', '2026-12']), previous: slices(full, 'Sep–Oct 2026', ['2026-09', '2026-10']) })), 'Summary')
  assert.ok(v(tile(later, 'Releases · Nov–Dec 2026')[1]) > 0 && v(tableOf(later, 'Stream').total[2]) > 0, 'both periods count releases')
  assert.ok(tableOf(summary, 'Stream').body.some((row) => v(row[0]) === streamLabel('ECP') && v(row[1]) > 0), 'ECP counts releases, left out of the Total')
  assert.deepEqual([tile(summary, 'Features closed').slice(1).map(v), tile(summary, 'User Stories closed').slice(1).map(v)], [[1, '2 opened'], [1, '1 opened']])
}))

test('QV-108: the Summary follows the data — a row deleted from a period sheet changes the formulas’ value and Matches says No; a label with ? or * is matched exactly (TC-QV-98)', () => withSetup(() => {
  const sheets = pulseWorkbookSheets(inputOf(full)), evaluate = evaluator(sheets), summary = sheetOf(sheets, 'Summary')
  const table = tableOf(summary, 'Stream'), at = table.body.findIndex((row) => v(row[0]) === 'Digital Platform'), row = table.body[at]
  assert.ok(v(row[1]) > 0)
  const data = sheetOf(sheets, 'Releases Q4 2026'), gone = data.findIndex((entry) => entry[0] === 'Digital Platform' && entry[1] === 'Completed')
  data.splice(gone, 1)
  assert.equal(evaluate(row[1].formula), v(row[1]) - 1, 'one row less, one release less')
  assert.equal(evaluate(row[10].formula), 'No', 'Matches shows the difference to the app')
  // Exact match: a stream label with ? and * counts only its own rows (COUNTIFS would read them as wildcards).
  const r = table.start + 1 + at + 1
  summary[r - 1][0] = 'Digital?Platform*'
  assert.equal(evaluate(row[1].formula), 0, 'no wildcard match')
  data.push(['Digital?Platform*', 'Completed'])
  assert.equal(evaluate(row[1].formula), 1)
}))

test('QV-105, QV-108: the Summary names the period, its dates and when it was made; dates are real dates; data never as a formula; no period compared with — "—" and no sheet of it (TC-QV-95)', async () => withSetup(async () => {
  const sheets = pulseWorkbookSheets(inputOf(full)), summary = sheetOf(sheets, 'Summary')
  assert.deepEqual(tile(summary, 'From')[1], { date: new Date(2026, 9, 1), time: false })
  assert.deepEqual(tile(summary, 'To')[1], { date: new Date(2026, 11, 31), time: false })
  assert.deepEqual(tile(summary, 'Compared from')[1], { date: new Date(2026, 6, 1), time: false })
  assert.deepEqual(tile(summary, 'Made on')[1], { date: new Date(2026, 11, 21, 9, 30), time: true })
  assert.equal(tile(summary, 'Streams not counted')[1], streamLabel('ECP'))
  assert.deepEqual(periodBounds({ months: ['2026-11', '2026-12'], days: [{ from: '2026-11-20', to: '2026-11-30' }, { from: '2026-12-01', to: '2026-12-05' }] }), { from: '2026-11-20', to: '2026-12-05' })
  const releases = sheetOf(sheets, 'Releases Q4 2026'), col = (name) => releaseDataHeadings.indexOf(name)
  const remote = releases.find((row) => row[col('Release')] === 'Remote Diagnostics 1.6')
  assert.equal(typeof remote[col('Counted on')], 'object', 'the date as a date')
  assert.deepEqual(remote[col('Month')], { date: new Date(2026, 10, 1), time: false }, 'the latest month it was counted in')
  assert.equal(typeof remote[col('Data from')], 'object', 'the fetched time as a date-time')
  assert.equal(remote[col('Documents')], 3)
  const workRows = sheetOf(sheets, 'Work items data'), wcol = (name) => workDataHeadings.indexOf(name)
  const story = workRows.find((row) => row[wcol('ID')] === 902 && row[wcol('Counted as')] === 'Closed')
  assert.deepEqual([story[wcol('Closed Date')], story[wcol('Closed date from')], typeof story[wcol('Counted on')]], ['', 'Changed Date', 'object'])
  assert.deepEqual([story[wcol('Stream (Epic)')], story[wcol('Epic ID')]], ['Platform work', 900], 'the Epic of its stream, by the stream\'s key')
  // Written and read back: four sheets; the cached numbers and the dates as Excel reads them.
  const bytes = writeXlsx(sheets), back = await readXlsx(bytes)
  assert.deepEqual(back.map((sheet) => sheet.name), ['Summary', 'Releases Q4 2026', 'Releases Q3 2026', 'Work items data'])
  // CON-69: a release or a title that starts like a formula comes back unchanged; no data sheet holds a formula.
  assert.ok(back[1].rows.some((row) => /^=cmd Tool/.test(row[col('Release')] ?? '')), 'the =cmd release as written')
  assert.ok(back[3].rows.some((row) => row[wcol('Title')] === '=HYPERLINK("https://example.invalid","x")'), 'the =HYPERLINK title as written')
  const files = await unzip(bytes), xml = (name) => new TextDecoder().decode(files.get(name))
  for (const n of [2, 3, 4]) assert.doesNotMatch(xml(`xl/worksheets/sheet${n}.xml`), /<f[\s>]/, `sheet${n}: no formula`)
  assert.match(xml('xl/worksheets/sheet1.xml'), /<f>COUNTIFS\(/)
  assert.match(xml('xl/workbook.xml'), /<calcPr [^>]*fullCalcOnLoad="1"/)
  // The sheet names the formulas refer to are the names of the workbook.
  const names = [...xml('xl/workbook.xml').matchAll(/<sheet name="([^"]+)"/g)].map((match) => match[1])
  for (const match of xml('xl/worksheets/sheet1.xml').matchAll(/'((?:[^']|'')+)'!/g)) assert.ok(names.includes(match[1].replaceAll("''", "'")), match[1])
  const backRemote = back[1].rows.find((row) => row[col('Release')] === 'Remote Diagnostics 1.6')
  assert.match(backRemote[col('Counted on')], /^2026-11-01/)
  assert.equal(back[0].rows.find((row) => row[0] === 'From')[1], '2026-10-01')
  assert.equal(back[0].rows.find((row) => row[0] === 'Releases · Q4 2026')[1], String(v(tile(summary, 'Releases · Q4 2026')[1])), 'the cached count is read back')
  // No period compared with (a PI without an earlier one): "—" in its place and no sheet of it.
  const alone = pulseWorkbookSheets(inputOf(full, { previous: { label: 'the PI before', months: [], days: [], perMonth: [] }, previousWhy: 'No earlier PI with known dates.' }))
  const aloneSummary = sheetOf(alone, 'Summary')
  assert.deepEqual(tile(aloneSummary, 'Change').slice(1).map(v), ['—', 'No earlier PI with known dates.'])
  assert.ok(tableOf(aloneSummary, 'Stream').body.every((row) => row[2] === '—' && row[3] === '—' && v(row[10]) === 'Yes'))
  assert.deepEqual(alone.map((sheet) => sheet.name), ['Summary', 'Releases Q4 2026', 'Work items data'])
  checkFormulas(alone)
  // Sheet names stay valid Excel names: at most 31 characters, none of [ ] : * ? / \, each once.
  const used = new Set(['summary', 'work items data'])
  assert.equal(periodSheetName('1 Oct 2026 – 31 Oct 2026', used), 'Rel. 1 Oct 2026 – 31 Oct 2026')
  assert.equal(periodSheetName('Q4/2026: [draft]?', used), 'Releases Q4 2026 draft')
  const long = periodSheetName('A very long period label that goes on and on', used)
  assert.ok(long.length <= 31 && long.startsWith('Rel. A very long'))
  assert.equal(periodSheetName('A very long period label that goes on and on', used), `${long.slice(0, 27)} (2)`)
  assert.equal(pulseWorkbookName('Q4 2026'), 'Pulse-Check-Q4-2026.xlsx')
  assert.equal(pulseWorkbookName('2026-11-20 to 2026-12-05'), 'Pulse-Check-2026-11-20-to-2026-12-05.xlsx')
}))

test('QV-108: the line chart — its parts, relationships and content types are all there, its XML in the schema’s order, its series this period and the period compared with in the app’s colours (TC-QV-98)', async () => withSetup(async () => {
  const sheets = pulseWorkbookSheets(inputOf(full)), files = await unzip(writeXlsx(sheets)), xml = (name) => { assert.ok(files.has(name), `${name} is in the file`); return new TextDecoder().decode(files.get(name)) }
  const types = xml('[Content_Types].xml')
  assert.match(types, /PartName="\/xl\/drawings\/drawing1\.xml" ContentType="application\/vnd\.openxmlformats-officedocument\.drawing\+xml"/)
  assert.match(types, /PartName="\/xl\/charts\/chart1\.xml" ContentType="application\/vnd\.openxmlformats-officedocument\.drawingml\.chart\+xml"/)
  // Every part named in the content types and every relationship's target exists.
  for (const [, part] of types.matchAll(/PartName="\/([^"]+)"/g)) assert.ok(files.has(part), part)
  for (const [name] of files) if (name.endsWith('.rels')) {
    const base = name.replace(/_rels\/[^/]*\.rels$/, '')
    for (const [, target] of xml(name).matchAll(/Target="([^"]+)"/g)) { const parts = `${base}${target}`.split('/'), path = []; for (const part of parts) if (part === '..') path.pop(); else if (part) path.push(part); assert.ok(files.has(path.join('/')), `${name} → ${target}`) }
  }
  const sheet = xml('xl/worksheets/sheet1.xml')
  assert.match(sheet, /^<\?xml[^>]*>\n<worksheet [^>]*xmlns:r="http:\/\/schemas\.openxmlformats\.org\/officeDocument\/2006\/relationships"/)
  assert.match(sheet, /<\/sheetData><drawing r:id="rId1"\/><\/worksheet>$/)
  assert.match(xml('xl/worksheets/_rels/sheet1.xml.rels'), /Id="rId1" Type="[^"]+\/drawing" Target="\.\.\/drawings\/drawing1\.xml"/)
  assert.match(xml('xl/drawings/_rels/drawing1.xml.rels'), /Id="rId1" Type="[^"]+\/chart" Target="\.\.\/charts\/chart1\.xml"/)
  assert.match(xml('xl/drawings/drawing1.xml'), /<xdr:twoCellAnchor><xdr:from>.*<\/xdr:from><xdr:to>.*<\/xdr:to><xdr:graphicFrame macro="">.*<c:chart [^>]*r:id="rId1"\/>.*<xdr:clientData\/><\/xdr:twoCellAnchor>/)
  for (const n of [2, 3, 4]) assert.ok(!files.has(`xl/worksheets/_rels/sheet${n}.xml.rels`), 'no drawing on a data sheet')
  const chart = xml('xl/charts/chart1.xml')
  // The schema's order (Excel repairs a file otherwise; LibreOffice does not say so).
  assert.match(chart, /<c:chart><c:title>.*<\/c:title><c:autoTitleDeleted val="0"\/><c:plotArea><c:layout\/><c:lineChart><c:grouping val="standard"\/><c:varyColors val="0"\/>(<c:ser>.*?<\/c:ser>){2}<c:marker val="1"\/><c:axId val="10"\/><c:axId val="20"\/><\/c:lineChart><c:catAx>.*<\/c:catAx><c:valAx>.*<\/c:valAx><\/c:plotArea><c:legend>/)
  const series = [...chart.matchAll(/<c:ser>(.*?)<\/c:ser>/g)].map((match) => match[1])
  for (const ser of series) assert.match(ser, /^<c:idx val="\d"\/><c:order val="\d"\/><c:tx>.*<\/c:tx><c:spPr>.*<\/c:spPr><c:marker>.*<\/c:marker><c:cat>.*<\/c:cat><c:val>.*<\/c:val><c:smooth val="0"\/>$/)
  assert.match(chart, /<c:catAx><c:axId val="10"\/><c:scaling><c:orientation val="minMax"\/><\/c:scaling><c:delete val="0"\/><c:axPos val="b"\/>/)
  assert.match(chart, /<c:valAx><c:axId val="20"\/><c:scaling><c:orientation val="minMax"\/><\/c:scaling><c:delete val="0"\/><c:axPos val="l"\/>/)
  assert.match(series[0], /srgbClr val="2A78D6"/)
  assert.match(series[1], /srgbClr val="EB6834"/)
  // The series are the per-month table: its headings, its months, its cached counts.
  const summary = sheetOf(sheets, 'Summary'), months = tableOf(summary, 'Month'), first = months.start + 2, last = months.totalAt
  assert.match(series[0], new RegExp(`<c:f>'Summary'!\\$B\\$${months.start + 1}</c:f><c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>Releases Q4 2026</c:v>`))
  assert.match(series[1], /<c:v>Releases Q3 2026<\/c:v>/)
  assert.match(series[0], new RegExp(`<c:cat><c:numRef><c:f>'Summary'!\\$A\\$${first}:\\$A\\$${last}</c:f><c:numCache><c:formatCode>mmm yyyy</c:formatCode><c:ptCount val="3"/>`))
  assert.match(series[0], new RegExp(`<c:val><c:numRef><c:f>'Summary'!\\$B\\$${first}:\\$B\\$${last}</c:f>`))
  const cached = [...series[0].split('<c:val>')[1].matchAll(/<c:v>([^<]*)<\/c:v>/g)].map((match) => Number(match[1]))
  assert.deepEqual(cached, months.body.map((row) => v(row[1])))
  // No period compared with: one line.
  const alone = await unzip(writeXlsx(pulseWorkbookSheets(inputOf(full, { previous: { label: 'the PI before', months: [], days: [], perMonth: [] }, previousWhy: 'No earlier PI.' }))))
  assert.equal([...new TextDecoder().decode(alone.get('xl/charts/chart1.xml')).matchAll(/<c:ser>/g)].length, 1)
  // readXlsx still reads the file.
  assert.equal((await readXlsx(writeXlsx(sheets))).length, 4)
}))

test('QV-108: the counts and the rows never differ — names that differ only in case or spacing, a release in several months, a Supported release also Completed, by month and by day (TC-QV-98)', () => withSetup(() => {
  // The full data set with Gateway 2.1 again in December written in capitals with extra spaces (Platform), and Patient
  // Monitor 1.4's Release Notes once more in December in lower case (IOCC): each is one release in both the table and the rows.
  const extra = [source('pl2', [item(52, 'Document', 'Gateway Summary', { areaPath: 'DHP\\Gateway', iterationPath: 'DHP\\RELEASE  2.1', approvalDate: '2026-12-02T10:00:00Z' })]), source('io2', [item(34, 'Document', 'patient monitor v1.4 release notes', { areaPath: 'DHP\\IOCC\\Core', approvalDate: '2026-12-03T10:00:00Z' })])]
  const edge = { ...full, state: { ...full.state, azureSources: full.state.azureSources.map((entry) => entry.connectionId === 'pl' ? { ...entry, items: [...entry.items, ...extra[0].items] } : entry.connectionId === 'io' ? { ...entry, items: [...entry.items, ...extra[1].items] } : entry) } }
  const days = [{ from: '2026-10-02', to: '2026-10-31' }, undefined, { from: '2026-12-01', to: '2026-12-02' }]
  for (const input of [inputOf(edge), inputOf(edge, { current: slices(edge, '2 Oct – 2 Dec', q4, days) })]) {
    const sheets = pulseWorkbookSheets(input), model = pulseWorkbookData(input)
    for (const row of tableOf(sheetOf(sheets, 'Summary'), 'Stream').body) assert.equal(v(row[10]), 'Yes', `${v(row[0])}: rows = counts`)
    for (const stream of model.rows) {
      assert.equal(model.current.filter((row) => row.stream === stream.name && row.kind === 'Completed').length, stream.releases, `${stream.name}: Completed`)
      assert.equal(model.current.filter((row) => row.stream === stream.name && row.kind === 'Supported').length, stream.supported ?? model.current.filter((row) => row.stream === stream.name && row.kind === 'Supported').length, `${stream.name}: Supported`)
    }
    checkFormulas(sheets)
  }
  const platform = pulseWorkbookData(inputOf(edge)).current.filter((row) => row.stream === 'Platform' && row.kind === 'Completed')
  assert.ok(platform.length >= 1 && platform.every((row) => row.months.length >= 1))
}))
