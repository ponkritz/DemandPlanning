import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { countedTotals, enteredRelease, enteredSource, monthReleaseRows, periodReleaseRows, releaseLink, supportedLinesOf } from '../src/pulseReleaseRows.ts'
import { completedCount, defaultStreamReleases, releaseDetailOf, supportedCount } from '../src/releaseOverview.ts'
import { windchillLinesOf, windchillReleasesOf } from '../src/cumulativeReleases.ts'
import { periodComparison, periodEntries, periodStreams } from '../src/pulsePeriods.ts'
import { windchillSupported } from '../src/windchillReleases.ts'
import { setCustomStreams, setModelReleaseFilter, windchillOptionsForView, windchillStreamExports } from '../src/streams.ts'
import { setToolMasterList } from '../src/toolQueries.ts'
import { isCounted } from '../src/pulseStreams.ts'
import { packStreamsOf } from '../src/packInputs.ts'
import { meetingReleaseInputs } from '../src/piMeetingSources.ts'
import { formatDate } from '../src/format.ts'
import { csvSafe } from '../src/csv.ts'

// QV-75, QV-76: Pulse Check's Counted releases table — the rows are the releases the page's own counting functions
// count, per stream and kind, on a Month tab and in a period view. Synthetic data only: one data set with every rule
// (DP, CP, IOCC, Content with its Windchill part, Tool Validations from two queries, a custom stream by path, the S&S IT
// and ECP Windchill exports) and one with Tool Validations from one query, entered counts and streams not set up.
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
const summaryLine = (data, month, name) => supportedLinesOf(streamsOf(data, month), data.windchill, month, data.profiles).find((line) => line.name === name)

test('QV-75: Month tab — per stream the Completed rows equal completedCount and the Supported rows supportedCount and the Supported summary’s line, for every rule (TC-QV-58)', () => withSetup(() => {
  for (const data of [full, sparse]) for (const month of ['2026-09', '2026-10', '2026-11']) {
    const streams = streamsOf(data, month)
    const rows = monthReleaseRows(streams, data.windchill, month, data.profiles)
    const lines = supportedLinesOf(streams, data.windchill, month, data.profiles)
    for (const stream of streams) {
      assert.equal(count(rows, stream.name, 'Completed'), completedCount(stream), `${stream.name} ${month}: Completed rows = the Releases count`)
      const line = lines.find((entry) => entry.name === stream.name)
      // The quadrant's Supported number (an entered one included, OI-51); a stream that shows documents instead has
      // the rows of its Supported summary line, if it has one (Tool Validations from one query).
      assert.equal(count(rows, stream.name, 'Supported'), supportedCount(stream) ?? line?.releases.length ?? 0, `${stream.name} ${month}: Supported rows = the Supported count`)
      if (line && !(stream.noData && stream.entered?.supported != null)) assert.equal(count(rows, stream.name, 'Supported'), line.releases.length, `${stream.name} ${month}: = the Supported summary line`)
    }
    // Each Windchill export: its Supported summary line, which is windchillSupported of the export — and no Completed row.
    for (const line of windchillLinesOf(data.windchill, month)) {
      assert.equal(count(rows, line.name, 'Supported'), line.releases.length, `${line.name} ${month}`)
      assert.equal(count(rows, line.name, 'Completed'), 0)
      assert.deepEqual(rows.filter((entry) => entry.stream === line.name).map((entry) => entry.release), line.releases, 'named as the summary names them')
    }
    // Nothing else is listed, and every key is unique.
    const known = new Set([...streams.map((stream) => stream.name), ...windchillLinesOf(data.windchill, month).map((line) => line.name)])
    assert.ok(rows.every((entry) => known.has(entry.stream)))
    assert.equal(new Set(rows.map((entry) => entry.key)).size, rows.length)
    assert.ok(rows.every((entry) => entry.months.length === 1 && entry.months[0] === month))
  }
  // The fixture really has every rule counting something in October (so the equalities above are not 0 = 0).
  const october = monthReleaseRows(streamsOf(full, '2026-10'), full.windchill, '2026-10', full.profiles)
  assert.deepEqual(['DP', 'CP', 'IOCC', 'Content', 'Tool Validations', 'Platform', 'S&S IT', 'ECP'].map((name) => [name, count(october, name, 'Completed'), count(october, name, 'Supported')]),
    [['DP', 1, 2], ['CP', 1, 2], ['IOCC', 1, 2], ['Content', 2, 0], ['Tool Validations', 2, 1], ['Platform', 1, 0], ['S&S IT', 0, 2], ['ECP', 0, 1]])
  // DF-1400 / DF-1401: a stream with data never gets "(entered by an Admin)" rows, so a drift between a count and its
  // release list cannot hide as marked rows.
  for (const month of ['2026-09', '2026-10', '2026-11']) {
    const streams = streamsOf(full, month), withData = new Set(streams.filter((stream) => !stream.noData).map((stream) => stream.name))
    assert.deepEqual(monthReleaseRows(streams, full.windchill, month, full.profiles).filter((entry) => entry.entered && withData.has(entry.stream)), [], `${month}: no entered rows for a stream with data`)
  }
  // The page's Supported summary is drawn from the same lines: the Windchill line is windchillSupported of the export.
  const sns = windchillStreamExports(windchill.views)[0].view
  assert.deepEqual(summaryLine(full, '2026-10', 'S&S IT').releases, windchillSupported(snsRows, columns, '2026-10', windchillOptionsForView(sns)))
  assert.deepEqual(windchillReleasesOf(windchill, '2026-10')[0].releases.map((release) => `${release.name} ${release.release}`), summaryLine(full, '2026-10', 'S&S IT').releases, 'the releases behind the labels, in the same order')
}))

test('QV-75: an entered count is that many rows “(entered by an Admin)” with nothing else filled; Tool Validations from one query lists its tools as Completed and as Supported (TC-QV-58)', () => withSetup(() => {
  const streams = streamsOf(sparse, '2026-10')
  const rows = monthReleaseRows(streams, sparse.windchill, '2026-10', sparse.profiles)
  assert.deepEqual(['CP', 'DP', 'IOCC', 'Content', 'Tool Validations', 'S&S IT'].map((name) => [name, count(rows, name, 'Completed'), count(rows, name, 'Supported')]), [['CP', 3, 5], ['DP', 2, 0], ['IOCC', 0, 4], ['Content', 0, 0], ['Tool Validations', 2, 2], ['S&S IT', 0, 0]])
  const entered = rows.filter((entry) => entry.entered)
  assert.equal(entered.length, 3 + 5 + 2 + 4)
  for (const entry of entered) assert.deepEqual([entry.release, entry.source, entry.type, entry.date, entry.fetchedAt, entry.id, entry.url, entry.state, entry.documents, entry.details], [enteredRelease, enteredSource, '', '', '', undefined, '', '', undefined, ''])
  assert.ok(rows.filter((entry) => !entry.entered).every((entry) => entry.stream === 'Tool Validations'))
  // OI-51: the Supported summary lists only releases read from data, so CP has no line and IOCC's reads [0].
  assert.equal(summaryLine(sparse, '2026-10', 'CP'), undefined)
  assert.equal(summaryLine(sparse, '2026-10', 'IOCC').releases.length, 0)
  // One query: the same tools under both kinds, as the Supported summary lists them (QV-34).
  const tools = rows.filter((entry) => entry.stream === 'Tool Validations')
  assert.deepEqual(tools.filter((entry) => entry.kind === 'Supported').map((entry) => entry.release), summaryLine(sparse, '2026-10', 'Tool Validations').releases)
  assert.deepEqual(tools.filter((entry) => entry.kind === 'Completed').map((entry) => entry.release), tools.filter((entry) => entry.kind === 'Supported').map((entry) => entry.release))
  // September: nothing entered, nothing counted.
  assert.deepEqual(monthReleaseRows(streamsOf(sparse, '2026-09'), sparse.windchill, '2026-09', sparse.profiles), [])
}))

test('QV-75: period view — the rows per stream equal the period table’s Releases and supported numbers; each release once with every month; Windchill among the Completed; no entered rows (TC-QV-58)', () => withSetup(() => {
  for (const data of [full, sparse]) for (const months of [['2026-10', '2026-11', '2026-12'], ['2026-07', '2026-08', '2026-09'], ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']]) {
    const perMonth = months.map((month) => streamsOf(data, month))
    const table = periodComparison(periodStreams(perMonth, months.map((month) => windchillLinesOf(data.windchill, month))), [])
    const rows = periodReleaseRows(months, perMonth, data.windchill, data.profiles)
    for (const line of table) {
      assert.equal(count(rows, line.name, 'Completed'), line.releases, `${line.name} ${months[0]}…: Completed rows = Releases`)
      assert.equal(count(rows, line.name, 'Supported'), line.supported ?? 0, `${line.name} ${months[0]}…: Supported rows = supported`)
    }
    assert.equal(rows.length, table.reduce((sum, line) => sum + line.releases + (line.supported ?? 0), 0), 'no row of another stream')
    assert.ok(rows.every((entry) => !entry.entered), 'the period table counts no entered numbers')
    assert.ok(rows.every((entry) => entry.months.length >= 1 && entry.months.every((month) => months.includes(month))))
    assert.equal(new Set(rows.map((entry) => entry.key)).size, rows.length)
  }
  const months = ['2026-10', '2026-11', '2026-12'], perMonth = months.map((month) => streamsOf(full, month))
  const rows = periodReleaseRows(months, perMonth, full.windchill, full.profiles)
  const of = (stream, kind, release) => rows.find((entry) => entry.stream === stream && entry.kind === kind && entry.release === release)
  // S&S IT's Remote Diagnostics 1.6: Supported in the October and the November tab, one Completed row in Q4 with both months.
  const remote = of('S&S IT', 'Completed', 'Remote Diagnostics 1.6')
  assert.deepEqual([remote.months, remote.documents, remote.date], [['2026-10', '2026-11'], 3, '2026-11-01'], 'every month named; documents add up; the date of the latest month')
  assert.equal(count(rows, 'S&S IT', 'Supported'), 0)
  // Platform's Gateway 2.1 (October and November) and IOCC's Patient Monitor 1.4 (Supported in both months): once.
  assert.deepEqual(of('Platform', 'Completed', 'Gateway 2.1').months, ['2026-10', '2026-11'])
  assert.deepEqual(of('IOCC', 'Supported', 'Patient Monitor 1.4').months, ['2026-10', '2026-11'])
  // periodStreams is periodEntries by label: the lists the table shows are the rows' entries.
  const entries = periodEntries(perMonth, months.map((month) => windchillLinesOf(full.windchill, month)))
  assert.deepEqual(periodStreams(perMonth, months.map((month) => windchillLinesOf(full.windchill, month))).map((stream) => [stream.name, stream.releases, stream.supported]), entries.map((stream) => [stream.name, stream.releases.map((entry) => entry.label), stream.supported?.map((entry) => entry.label)]))
}))

test('QV-75: the panel’s count leaves the streams not counted out; their rows stay (TC-QV-58)', () => withSetup(() => {
  const rows = monthReleaseRows(streamsOf(full, '2026-10'), full.windchill, '2026-10', full.profiles)
  assert.deepEqual(countedTotals(rows), { completed: 8, supported: 10 })
  const excluded = ['s&s it', 'CP']
  assert.deepEqual(countedTotals(rows, (name) => isCounted(excluded, name)), { completed: 7, supported: 6 })
  assert.equal(count(rows, 'CP', 'Supported') + count(rows, 'S&S IT', 'Supported'), 4, 'still listed')
}))

test('QV-76: the detail fields are what the counted rows carry — link, ID, State, Date, Source, Data from, Documents, Details; a field not carried stays empty (TC-QV-59)', () => withSetup(() => {
  const rows = monthReleaseRows(streamsOf(full, '2026-10'), full.windchill, '2026-10', full.profiles)
  const of = (stream, kind, release) => rows.find((entry) => entry.stream === stream && entry.kind === kind && entry.release === release)
  const pick = (entry) => [entry.type, entry.date, entry.source, entry.fetchedAt, entry.id, entry.url, entry.state, entry.documents, entry.details]
  const fetched = '2026-11-20T08:00:00Z'
  // DP: the work item of the release; the DT date for Completed, the latest milestone Done in the month for Supported.
  const milestones = `SFV Done ${formatDate('2026-10-02T00:00:00Z')} · DT Done ${formatDate('2026-10-05T00:00:00Z')}`
  assert.deepEqual(pick(of('DP', 'Completed', 'DoseNav 2.1')), ['', '2026-10-05T00:00:00Z', 'DP [Releases]', fetched, 1, 'https://example.invalid/1', 'Active', undefined, milestones])
  assert.deepEqual(pick(of('DP', 'Supported', 'DoseNav 2.1')), ['', '2026-10-05T00:00:00Z', 'DP [Releases]', fetched, 1, 'https://example.invalid/1', 'Active', undefined, milestones])
  assert.deepEqual(pick(of('DP', 'Supported', 'Cora 3.0')), ['', '2026-10-12T00:00:00Z', 'DP [Releases]', fetched, 3, 'https://example.invalid/3', 'Closed', undefined, `PRD Done ${formatDate('2026-10-12T00:00:00Z')}`])
  // CP: the Release container by link and ID (it carries no State); the main Release Notes signature for Completed, no date for Supported.
  assert.deepEqual(pick(of('CP', 'Completed', 'Release 26.5 ClinicalPlatform')).slice(1), ['2026-10-16T16:34:23Z', 'CP', fetched, 200, 'https://example.invalid/200', '', 1, ''])
  const cpSupported = rows.filter((entry) => entry.stream === 'CP' && entry.kind === 'Supported')
  assert.deepEqual(cpSupported.map((entry) => [entry.id, entry.date, entry.documents]).sort(), [[200, '', 1], [400, '', 1]])
  // IOCC: Type of Release, the latest counted document signed in the month, the documents signed; no work item.
  assert.deepEqual(pick(of('IOCC', 'Completed', 'Patient Monitor 1.4')), ['Core', '2026-10-21T10:00:00Z', 'IOCC', fetched, undefined, '', '', 1, `Release Notes signed ${formatDate('2026-10-21T10:00:00Z')}`])
  assert.deepEqual(pick(of('IOCC', 'Supported', 'Patient Monitor 1.4')), ['Core', '2026-10-21T10:00:00Z', 'IOCC', fetched, undefined, '', '', 2, `Release Plan signed ${formatDate('2026-10-03T10:00:00Z')} · Release Notes signed ${formatDate('2026-10-21T10:00:00Z')}`])
  assert.equal(of('IOCC', 'Supported', 'Gateway 2.0').type, 'Mobile')
  // Tool Validations (two queries): the tool by link and ID, its status.
  assert.deepEqual(pick(of('Tool Validations', 'Completed', 'Minitab 21')), ['', '2026-10-20T09:00:00Z', 'Tool Validations', fetched, 10, 'https://example.invalid/10', '', 1, 'Completed, Supported'])
  assert.deepEqual(pick(of('Tool Validations', 'Supported', 'Minitab 21')), ['', '2026-10-20T09:00:00Z', 'Tool Validations', fetched, 10, 'https://example.invalid/10', '', 1, 'Completed, Supported'])
  assert.deepEqual(pick(of('Tool Validations', 'Completed', 'LabVIEW 2020')).slice(1), ['2026-10-30T10:00:00Z', 'Tool Validations', fetched, 11, 'https://example.invalid/11', '', 0, 'Completed'])
  // A stream by path: the approval date and the documents; Content's Azure DevOps release likewise.
  assert.deepEqual(pick(of('Platform', 'Completed', 'Gateway 2.1')), ['', '2026-10-05T10:00:00Z', 'Platform', fetched, undefined, '', '', 1, ''])
  assert.deepEqual(pick(of('Content', 'Completed', 'Label Set ABC v4')).slice(1, 8), ['2026-10-08T10:00:00Z', 'Content', fetched, undefined, '', '', 1])
  // Content's Windchill part: the S&S IT export as its Source, and the newest document dated IN the month (the release's
  // newest document is of December).
  const model = of('Content', 'Completed', 'Model X 1.0')
  assert.deepEqual([model.date, model.source, model.fetchedAt, model.documents, model.url, model.id], ['2026-10-12', 'S&S IT', '2026-11-18T09:00:00Z', 2, '', undefined])
  // A Windchill export: its name, when it was imported, the documents dated in the month and the newest of their dates.
  assert.deepEqual(pick(of('S&S IT', 'Supported', 'Remote Diagnostics 1.6')), ['', '2026-10-14', 'S&S IT', '2026-11-18T09:00:00Z', undefined, '', '', 2, ''])
  assert.deepEqual(pick(of('ECP', 'Supported', '123456 Patient Monitor Upgrade')).slice(2, 8), ['ECP', '2026-11-19T09:00:00Z', undefined, '', '', 1])
  // Links: https only (SM-721): http, javascript and data urls give no link.
  assert.deepEqual(['https://dev.azure.com/org/_workitems/edit/1', 'http://example.test/1', 'javascript:alert(1)', 'data:text/html,x', ' https://x'].map(releaseLink), ['https://dev.azure.com/org/_workitems/edit/1', '', '', '', ''])
  const odd = [{ id: 'x', name: 'Platform', fetchedAt: fetched, releases: [], documents: 0, titles: [], supported: 1, supportedEntries: [{ key: 'k', label: 'Odd 1' }] }]
  assert.equal(monthReleaseRows(odd, { views: [], sources: [] }, '2026-10')[0].url, '')
}))

test('QV-76: the detail is kept beside the release — a release and a Supported entry keep their fields, so the Monthly pack and the PI Review Meeting inputs are unchanged (TC-QV-59)', () => withSetup(() => {
  const streams = streamsOf(full, '2026-10')
  const dpStream = streams.find((stream) => stream.name === 'DP'), cp = streams.find((stream) => stream.name === 'CP')
  assert.deepEqual(Object.keys(dpStream.releases[0]).sort(), ['approvalDate', 'documents', 'name', 'release'])
  assert.deepEqual(Object.keys(dpStream.supportedEntries[0]).sort(), ['key', 'label', 'name', 'release'])
  assert.deepEqual(Object.keys(cp.supportedEntries[0]).sort(), ['key', 'label'])
  assert.equal(releaseDetailOf(dpStream.releases[0]).id, 1)
  assert.equal(releaseDetailOf(JSON.parse(JSON.stringify(dpStream.releases[0]))), undefined, 'a copy carries no detail')
  // The meeting inputs read a personal choice from the browser's storage: none here.
  const had = 'localStorage' in globalThis
  if (!had) globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  let saved
  try { saved = JSON.stringify([packStreamsOf(full.state, full.profiles, full.windchill, '2026-10'), meetingReleaseInputs(['DP', 'CP', 'IOCC'], ['2026-10'], full.state, full.profiles, { schema: 1, kind: 'epic-setup', lists: [], epics: [] })]) } finally { if (!had) delete globalThis.localStorage }
  assert.match(saved, /DoseNav/)
  for (const text of ['example.invalid', '"state"', '"url"', 'Done ']) assert.equal(saved.includes(text), false, `${text} is not in what is saved`)
}))

test('QV-76: a release named like a formula is neutralised in the CSV export; the table module asks no server and writes nothing (TC-QV-59)', () => withSetup(() => {
  const rows = monthReleaseRows(streamsOf(full, '2026-10'), full.windchill, '2026-10', full.profiles)
  const hostile = rows.find((entry) => entry.release.startsWith('=cmd'))
  assert.ok(hostile, 'the Windchill release whose name starts with "="')
  assert.equal(csvSafe(hostile.release).startsWith('='), false, 'the shared export’s cell rule (csvSafe) neutralises it')
  // No request and no write: the pure module and the panel import no fetch, storage or Git code; the table is the shared one.
  const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8')
  for (const file of ['../src/pulseReleaseRows.ts', '../src/components/CountedReleasesTable.tsx']) {
    const text = read(file)
    assert.equal(/\bfetch\(|localStorage|sessionStorage|XMLHttpRequest|gitStorage|useGitStorage|azureClient|dangerouslySetInnerHTML/.test(text), false, file)
  }
  const panel = read('../src/components/CountedReleasesTable.tsx')
  assert.match(panel, /<DataTable id="pulse:counted-releases"/)
  // QV-83: the period in the file name (exportLabel: the panel's label, or a Date range's "From to To").
  assert.match(panel, /exportName=\{`Counted releases \$\{exportLabel\}`\}/)
  assert.match(panel, /exportLabel = label/)
  assert.match(panel, /target="_blank" rel="noreferrer"/)
  for (const label of ['Stream', 'Counted as', 'Release', 'Release type', 'Date', 'Source', 'Data from', 'State', 'ID', 'Documents', 'Details', 'Counted']) assert.ok(panel.includes(`label: '${label}'`), label)
  assert.match(panel, /label: period \? 'Months' : 'Month'/, 'the Month column (Months in a period view)')
  // The page draws its Supported summary from the same lines, and shows the table on the Month tabs and in the period view.
  const page = read('../src/pages/PulseCheckPage.tsx')
  assert.match(page, /supportedLinesOf\(shown, counting, at, azure\.connectionProfiles\)/, 'STR-34: the Windchill data Pulse Check counts with (IEN left out with Epics only)')
  assert.match(page, /<MonthCountedReleases /)
  assert.match(page, /<PeriodCountedReleases /)
  assert.equal(/windchillSupported/.test(page), false, 'no second derivation of the Windchill lines on the page')
}))
