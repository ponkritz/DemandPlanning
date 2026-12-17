import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { defaultStreamReleases, releaseDetailOf } from '../src/releaseOverview.ts'
import { windchillLinesOf } from '../src/cumulativeReleases.ts'
import { periodComparison, periodContaining, periodStreams, periodWorkFlow, pulsePeriodKinds } from '../src/pulsePeriods.ts'
import { periodReleaseRows } from '../src/pulseReleaseRows.ts'
import { workFlow } from '../src/pulseCheck.ts'
import { inDays, monthDays } from '../src/businessTime.ts'
import { daysElapsed, isDay, maxRangeDays, monthRange, previousRange, rangeDays, rangeFileLabel, rangeProblem, rangeSlices, readPulsePeriod } from '../src/pulseRange.ts'
import { inSpan, piMonths, piSpanOf, spanDays } from '../src/piSpan.ts'
import * as meeting from '../src/piMeetingData.ts'
import { meetingReleaseInputs } from '../src/piMeetingSources.ts'
import { setCustomStreams, setModelReleaseFilter } from '../src/streams.ts'
import { setToolMasterList } from '../src/toolQueries.ts'
import { emptyViews, parseViews, serializeViews } from '../src/personalViews.ts'

// QV-80…QV-83 Pulse Check by PI and Date range: the range's check and slices, each stream's day clip at a range edge
// (every piece of evidence by its own UTC day, before the releases are made unique), whole months = the Quarter view, the
// range just before, Work closed and opened by day, a PI = its months = the PI deck, and the Counted releases rows of a
// range. Synthetic data only (the fixture of tests/pulse-release-rows.test.mjs: every rule counts something in October).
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
const custom = [{ name: 'Platform', source: 'azure', rule: 'path', fuzzy: false, epics: [] }]
const withSetup = (run) => { setCustomStreams(custom); setToolMasterList(undefined); setModelReleaseFilter({ level: 2, folders: ['GRP-A'] }); try { return run() } finally { setCustomStreams([]); setModelReleaseFilter(undefined) } }
const streamsOfRange = (range) => rangeSlices(range).map((slice) => defaultStreamReleases(full.state, full.profiles, slice.month, 'UTC', slice.days))
const linesOfRange = (range) => rangeSlices(range).map((slice) => windchillLinesOf(full.windchill, slice.month, slice.days))
const tableOf = (range) => periodStreams(streamsOfRange(range), linesOfRange(range))
const months = (list) => list.map((month) => ({ month }))
const tableOfMonths = (list) => periodStreams(list.map((month) => defaultStreamReleases(full.state, full.profiles, month, 'UTC')), list.map((month) => windchillLinesOf(full.windchill, month)))
const named = (table, name) => table.find((stream) => stream.name === name) ?? { releases: [], documents: 0 }
const oneMonth = (from, to, name) => defaultStreamReleases(full.state, full.profiles, from.slice(0, 7), 'UTC', { from, to }).find((stream) => stream.name === name)

test('QV-80: Period offers Month, Quarter, Half-year, Year, PI and Date range; a range is checked (both days included, at most 3 years) and a saved choice that cannot be read opens Month (TC-QV-65)', () => {
  assert.deepEqual(pulsePeriodKinds.map(([, label]) => label), ['Month', 'Quarter', 'Half-year', 'Year', 'PI', 'Date range'])
  assert.equal(maxRangeDays, 1096)
  assert.equal(rangeProblem('2026-12-01', '2026-12-15'), '')
  assert.equal(rangeProblem('2026-12-01', '2026-12-01'), '', 'one day')
  assert.match(rangeProblem('', ''), /Choose a From and a To date/)
  assert.match(rangeProblem('', '2026-12-15'), /Choose a From date/)
  assert.match(rangeProblem('2026-12-01', ''), /Choose a To date/)
  assert.match(rangeProblem('2026-02-30', '2026-12-15'), /From is not a date/)
  assert.match(rangeProblem('2026-12-15', '2026-12-01'), /To is before From/)
  assert.equal(rangeProblem('2024-01-01', '2026-12-31'), '', '1,096 days')
  assert.equal(rangeDays({ from: '2024-01-01', to: '2026-12-31' }), 1096)
  assert.match(rangeProblem('2024-01-01', '2027-01-01'), /longer than 3 years/)
  assert.equal(isDay('2026-12-01'), true); assert.equal(isDay('2026-13-01'), false); assert.equal(isDay('2026-12-1'), false)
  // A new range starts as the month before the header month: the whole month.
  assert.deepEqual(monthRange('2026-11'), { from: '2026-11-01', to: '2026-11-30' })
  assert.deepEqual(monthRange('2028-02'), { from: '2028-02-01', to: '2028-02-29' })
  // The saved choice (personal views 'pulse', else this browser).
  assert.deepEqual(readPulsePeriod({ kind: 'range', from: '2026-12-01', to: '2026-12-15' }), { kind: 'range', key: '', from: '2026-12-01', to: '2026-12-15' })
  assert.deepEqual(readPulsePeriod({ kind: 'pi', key: 'PI 26.4' }), { kind: 'pi', key: 'PI 26.4' })
  assert.deepEqual(readPulsePeriod({ kind: 'quarter', key: '2026-Q4' }), { kind: 'quarter', key: '2026-Q4' })
  for (const bad of [null, undefined, 'range', 7, [], {}, { kind: 'week' }, { kind: 'range', from: '2026-12-15', to: '2026-12-01' }, { kind: 'range', from: '2026-12-01' }, { kind: 'range', from: '2026/12/01', to: '2026-12-15' }, { kind: 'range', from: '2020-01-01', to: '2026-12-31' }, { kind: 'range', from: { toString: () => '2026-12-01' }, to: '2026-12-15' }])
    assert.deepEqual(readPulsePeriod(bad), { kind: 'month', key: '' }, JSON.stringify(bad))
  // The page reads the saved value through readPulsePeriod and offers the periods of pulsePeriodKinds.
  const page = readFileSync(new URL('../src/pages/PulseCheckPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /readPulsePeriod\(views\?\.filter\('pulse'/)
  assert.match(page, /pulsePeriodKinds\.map/)
  // QV-84: the From / To fields are the shared RangeFields (PeriodPickers.tsx), also on the Release pages.
  const pickers = readFileSync(new URL('../src/components/PeriodPickers.tsx', import.meta.url), 'utf8')
  assert.match(page, /<RangeFields /)
  assert.match(pickers, /type="date" aria-label="From"/)
  assert.match(pickers, /type="date" aria-label="To"/)
})

test('QV-81: a range of whole calendar months counts exactly as those months today and as the Quarter view; the days are part of the cache key (TC-QV-66)', () => withSetup(() => {
  const quarter = periodContaining('quarter', '2026-11')
  const range = { from: '2026-10-01', to: '2026-12-31' }
  assert.deepEqual(rangeSlices(range), months(['2026-10', '2026-11', '2026-12']), 'whole months carry no days')
  for (const slice of rangeSlices(range)) assert.equal(defaultStreamReleases(full.state, full.profiles, slice.month, 'UTC', slice.days), defaultStreamReleases(full.state, full.profiles, slice.month, 'UTC'), `${slice.month}: the same cached streams as the month`)
  assert.deepEqual(tableOf(range), tableOfMonths(quarter.months))
  assert.ok(tableOf(range).some((stream) => stream.releases.length), 'not 0 = 0')
  // A whole month given as days is the month itself; part of a month is another entry of the cache.
  assert.equal(monthDays('2026-10', { from: '2026-09-20', to: '2026-11-03' }), undefined)
  assert.deepEqual(monthDays('2026-10', { from: '2026-10-05', to: '2026-11-03' }), { from: '2026-10-05', to: '2026-10-31' })
  const october = defaultStreamReleases(full.state, full.profiles, '2026-10', 'UTC'), part = defaultStreamReleases(full.state, full.profiles, '2026-10', 'UTC', { from: '2026-10-01', to: '2026-10-15' })
  assert.notEqual(part, october)
  assert.equal(defaultStreamReleases(full.state, full.profiles, '2026-10', 'UTC', { from: '2026-10-01', to: '2026-10-15' }), part, 'cached per days')
  assert.equal(defaultStreamReleases(full.state, full.profiles, '2026-10', 'UTC', { from: '2026-10-01', to: '2026-10-31' }), october)
  // Edge months are clipped by UTC day: 1–15 Oct + 16 Oct–31 Dec covers what the quarter covers.
  assert.deepEqual(rangeSlices({ from: '2026-10-16', to: '2026-12-05' }), [{ month: '2026-10', days: { from: '2026-10-16', to: '2026-10-31' } }, { month: '2026-11' }, { month: '2026-12', days: { from: '2026-12-01', to: '2026-12-05' } }])
  assert.equal(inDays('2026-10-15T23:59:59Z', { from: '2026-10-16', to: '2026-10-31' }), false, 'the UTC day, not the local one')
  assert.equal(inDays('2026-10-16T00:00:00Z', { from: '2026-10-16', to: '2026-10-31' }), true)
  assert.equal(inDays('2026-10-31', { from: '2026-10-16', to: '2026-10-31' }), true, 'To included; a plain date keeps its day')
}))

test('QV-81: each stream checks each piece of evidence by its own UTC day, before its releases are made unique (TC-QV-66)', () => withSetup(() => {
  // DP: DoseNav 2.1 — SFV Done 2 Oct, DT Done 5 Oct. From 3 Oct the SFV milestone is left out, the release stays.
  const dpAll = oneMonth('2026-10-01', '2026-10-05', 'DP'), dpLate = oneMonth('2026-10-03', '2026-10-31', 'DP')
  assert.deepEqual(dpAll.releases.map((release) => release.name), ['DoseNav'])
  assert.deepEqual(dpAll.supportedReleases.find((entry) => entry.name === 'DoseNav').milestones.map((entry) => entry.milestone), ['DRfH', 'DDT'])
  assert.deepEqual(dpLate.supportedReleases.find((entry) => entry.name === 'DoseNav').milestones.map((entry) => entry.milestone), ['DDT'], 'the SFV of 2 Oct is outside 3–31 Oct')
  // The QV-56 listing rule by day: DoseNav's DT Date (5 Oct) must be on a day of the range.
  assert.equal(oneMonth('2026-10-01', '2026-10-04', 'DP').supported, 0, 'SFV Done on 2 Oct, but DT Date 5 Oct is outside 1–4 Oct')
  // Cora 3.0: PRD Done 12 Oct, listed by its planned DT of 20 Oct.
  assert.equal(oneMonth('2026-10-10', '2026-10-15', 'DP').supportedReleases.some((entry) => entry.name === 'Cora'), false)
  assert.equal(oneMonth('2026-10-10', '2026-10-20', 'DP').supportedReleases.some((entry) => entry.name === 'Cora'), true)
  // IOCC: Patient Monitor 1.4 — Release Plan 3 Oct, Release Notes 21 Oct; Gateway 2.0 — Release Plan 9 Oct.
  const ioccEarly = oneMonth('2026-10-01', '2026-10-10', 'IOCC'), ioccLate = oneMonth('2026-10-15', '2026-10-31', 'IOCC')
  assert.deepEqual(ioccEarly.releases, [])
  assert.equal(ioccEarly.supported, 2)
  assert.deepEqual(ioccLate.releases.map((release) => [release.name, release.documents, release.approvalDate]), [['Patient Monitor', 1, '2026-10-21T10:00:00Z']], 'only the Release Notes of 21 Oct')
  assert.deepEqual(releaseDetailOf(ioccLate.supportedEntries[0]).details.map((entry) => entry.text), ['Release Notes signed'])
  // CP: Release 26.5 — main Release Notes signed 16 Oct; Release 26.7 — a Test Plan signed 11 Oct.
  const cpEarly = oneMonth('2026-10-01', '2026-10-12', 'CP'), cpLate = oneMonth('2026-10-13', '2026-10-31', 'CP')
  assert.deepEqual([cpEarly.releases.length, cpEarly.supported], [0, 1])
  assert.deepEqual([cpLate.releases.length, cpLate.supported, cpLate.documents], [1, 1, 1])
  assert.equal(cpLate.releases[0].approvalDate, '2026-10-16T16:34:23Z')
  // Tool Validations: Minitab 21 completed (changed) 5 Oct, signed 20 Oct; LabVIEW 2020 completed 30 Oct, signed 2 Nov.
  const toolEarly = oneMonth('2026-10-01', '2026-10-10', 'Tool Validations'), toolLate = oneMonth('2026-10-15', '2026-10-31', 'Tool Validations')
  assert.deepEqual(toolEarly.releases.map((release) => release.name), ['Minitab 21'])
  assert.equal(toolEarly.supported, 0)
  assert.deepEqual(toolLate.releases.map((release) => release.name), ['LabVIEW 2020'])
  assert.deepEqual(toolLate.supportedEntries.map((entry) => entry.label), ['Minitab 21'], 'completed before the range, signed in it: Supported')
  // Content: Label Set ABC v4 approved 8 Oct; Model X 1.0 (S&S IT export) documents dated 6 and 12 Oct.
  const contentEarly = oneMonth('2026-10-01', '2026-10-07', 'Content'), contentLate = oneMonth('2026-10-09', '2026-10-31', 'Content')
  assert.deepEqual(contentEarly.releases.map((release) => [release.name, release.documents]), [['Model X', 1]])
  assert.deepEqual(contentLate.releases.map((release) => [release.name, release.documents]), [['Model X', 1]])
  assert.equal(releaseDetailOf(contentLate.releases[0]).date, '2026-10-12')
  assert.deepEqual(oneMonth('2026-10-08', '2026-10-08', 'Content').releases.map((release) => release.name), ['Label Set ABC v4'])
  // A custom stream by path: Gateway 2.1 approved 5 Oct.
  assert.equal(oneMonth('2026-10-06', '2026-10-31', 'Platform').releases.length, 0)
  assert.equal(oneMonth('2026-10-05', '2026-10-05', 'Platform').releases.length, 1)
  // Windchill exports: Remote Diagnostics 1.6 — documents 2 and 14 Oct; =cmd Tool 2.0 — 9 Oct; ECP 7 Oct.
  const lines = (from, to) => windchillLinesOf(full.windchill, from.slice(0, 7), { from, to })
  assert.deepEqual(lines('2026-10-10', '2026-10-31').map((line) => line.releases.length), [1, 0])
  assert.deepEqual(lines('2026-10-01', '2026-10-09').map((line) => line.releases.length), [2, 1])
  assert.deepEqual(windchillLinesOf(full.windchill, '2026-10').map((line) => line.releases.length), [2, 1], 'without days: the month as before')
}))

test('QV-81: each release once over a range; the comparison is the range of the same number of days just before; a running range counts its days (TC-QV-66)', () => withSetup(() => {
  // Patient Monitor 1.4: Release Notes 21 Oct and Verification Report 5 Nov — two months of the range, one release.
  const range = { from: '2026-10-20', to: '2026-11-05' }
  const iocc = named(tableOf(range), 'IOCC')
  assert.deepEqual(iocc.releases, ['Core Patient Monitor 1.4'])
  assert.equal(iocc.documents, 2)
  assert.deepEqual(previousRange(range), { from: '2026-10-03', to: '2026-10-19' })
  assert.equal(rangeDays(previousRange(range)), rangeDays(range))
  assert.deepEqual(previousRange({ from: '2026-12-01', to: '2026-12-15' }), { from: '2026-11-16', to: '2026-11-30' })
  assert.deepEqual(previousRange({ from: '2026-03-01', to: '2026-03-01' }), { from: '2026-02-28', to: '2026-02-28' })
  const rows = periodComparison(tableOf(range), tableOf(previousRange(range)))
  assert.deepEqual(['IOCC', 'CP', 'Tool Validations'].map((name) => { const row = rows.find((entry) => entry.name === name); return [name, row.releases, row.previousReleases] }), [['IOCC', 1, 0], ['CP', 1, 1], ['Tool Validations', 1, 1]], 'CP: 26.7 on 4 Nov against 26.5 on 16 Oct; Tool Validations: LabVIEW completed 30 Oct against Minitab on 5 Oct')
  assert.equal(daysElapsed({ from: '2026-12-01', to: '2026-12-31' }, '2026-12-17'), 17)
  assert.equal(daysElapsed({ from: '2026-12-01', to: '2026-12-31' }, '2027-01-02'), 31)
  assert.equal(daysElapsed({ from: '2026-12-20', to: '2026-12-31' }, '2026-12-17'), 0)
}))

test('QV-81: Work closed and opened counts Features and User Stories created and closed on the days of the range (TC-QV-66)', () => {
  const work = (id, workItemType, createdDate, closedDate, state = closedDate ? 'Closed' : 'Active') => ({ ...base, key: `o/p/${id}`, id, workItemType, title: `#${id}`, state, areaPath: 'DHP', url: '', createdDate, changedDate: closedDate ?? createdDate, ...(closedDate ? { closedDate } : {}) })
  const items = [work(1, 'Feature', '2026-10-02T09:00:00Z', '2026-10-20T09:00:00Z'), work(2, 'User Story', '2026-10-14T23:30:00Z'), work(3, 'User Story', '2026-10-15T00:30:00Z', '2026-11-02T08:00:00Z')]
  const days = { from: '2026-10-15', to: '2026-10-31' }
  const flow = workFlow(items, '2026-10', undefined, undefined, undefined, days)
  assert.deepEqual(flow.totals, { 'Feature': { created: 0, closed: 1 }, 'User Story': { created: 1, closed: 0 } })
  const period = periodWorkFlow(items, ['2026-10', '2026-11'], undefined, undefined, [days, { from: '2026-11-01', to: '2026-11-01' }])
  assert.deepEqual(period.totals, { 'Feature': { created: 0, closed: 1 }, 'User Story': { created: 1, closed: 0 } }, 'closed on 2 Nov: outside 1 Nov')
  assert.deepEqual(periodWorkFlow(items, ['2026-10', '2026-11']).totals, { 'Feature': { created: 1, closed: 1 }, 'User Story': { created: 2, closed: 1 } }, 'whole months as before')
})

test('QV-82: a PI counts its months (the 15th-day rule) and shows the PI deck’s Releases in the PI; without dates it gives the reason (TC-QV-67)', () => withSetup(() => {
  // The helpers moved to piSpan.ts and are the PI Review Meeting's own.
  assert.equal(meeting.piMonths, piMonths); assert.equal(meeting.piSpanOf, piSpanOf); assert.equal(meeting.inSpan, inSpan); assert.equal(meeting.spanDays, spanDays)
  const iterations = [{ id: 1, name: 'PI 26.4', path: 'DHP\\PI 26.4', attributes: { startDate: '2026-09-10T00:00:00Z', finishDate: '2026-11-11T00:00:00Z' } }, { id: 2, name: 'PI 26.5', path: 'DHP\\PI 26.5' }]
  const { span } = piSpanOf(iterations, 'DHP\\PI 26.4')
  assert.deepEqual(span && [span.start, span.end], ['2026-09-10', '2026-11-11'])
  const pi = piMonths(span)
  assert.deepEqual(pi, ['2026-09', '2026-10'], 'November’s 15th is after the PI')
  assert.match(piSpanOf(iterations, 'DHP\\PI 26.5').why, /have no start and finish dates/)
  assert.match(piSpanOf(null, 'DHP\\PI 26.4').why, /iterations were not read/)
  // Pulse Check's PI view = the period view of the PI's months; the deck counts the same releases, each once.
  const streams = ['DP', 'CP', 'IOCC', 'Content', 'Tool Validations', 'Platform', 'S&S IT', 'ECP']
  const had = 'localStorage' in globalThis
  if (!had) globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  let deck
  try { deck = meeting.piReleases(meetingReleaseInputs(streams, pi, full.state, full.profiles, null, full.windchill), span, pi, '') } finally { if (!had) delete globalThis.localStorage }
  // The fixture has no entered counts: the deck adds those (PIR-244), Pulse Check's PI does not (LIM-671).
  const pulse = tableOfMonths(pi)
  for (const name of streams) {
    const row = deck.find((entry) => entry.stream === name), mine = named(pulse, name)
    assert.equal(row.why, '', `${name} is counted by the deck`)
    assert.equal(mine.releases.length, row.releases, `${name}: Completed = the deck's`)
    if (row.supported != null && !['S&S IT', 'ECP'].includes(name)) assert.equal(mine.supported?.length ?? 0, row.supported, `${name}: Supported = the deck's`)
  }
  assert.ok(deck.some((row) => row.releases > 0), 'not 0 = 0')
  // Use the PI's dates: the same PI by day is a Date range over its exact days (10 Sep – 11 Nov), here with Vista's DT of 10 Nov.
  assert.deepEqual(rangeSlices({ from: span.start, to: span.end }).map((slice) => slice.month), ['2026-09', '2026-10', '2026-11'])
  assert.equal(named(tableOf({ from: span.start, to: span.end }), 'DP').releases.includes('Vista 1.0'), true)
  assert.equal(named(pulse, 'DP').releases.includes('Vista 1.0'), false, 'by the PI’s months November is not the PI’s')
}))

test('QV-83: the Counted releases rows of a Date range equal the period table per stream, name the months touched and keep their details; the Export names the period (TC-QV-68)', () => withSetup(() => {
  const range = { from: '2026-10-10', to: '2026-11-05' }, slices = rangeSlices(range)
  const perMonth = streamsOfRange(range)
  const rows = periodReleaseRows(slices.map((slice) => slice.month), perMonth, full.windchill, full.profiles, slices.map((slice) => slice.days))
  const table = tableOf(range)
  for (const stream of table) {
    assert.equal(rows.filter((row) => row.stream === stream.name && row.kind === 'Completed').length, stream.releases.length, `${stream.name}: Completed rows`)
    assert.equal(rows.filter((row) => row.stream === stream.name && row.kind === 'Supported').length, stream.supported?.length ?? 0, `${stream.name}: Supported rows`)
  }
  assert.ok(rows.length > 4, 'rows to compare')
  const monitor = rows.find((row) => row.stream === 'IOCC' && row.kind === 'Completed')
  assert.deepEqual(monitor.months, ['2026-10', '2026-11'])
  assert.equal(monitor.documents, 2)
  // The details are kept beside the counted release (never copied away): DP's link and ID.
  const dp = rows.find((row) => row.stream === 'DP' && row.kind === 'Supported' && row.release === 'Cora 3.0')
  assert.equal(dp.id, 3); assert.match(dp.url, /^https:/)
  // Windchill: S&S IT's Remote Diagnostics 1.6 on 14 Oct and 1 Nov, its date the newest inside the range.
  const sns = rows.filter((row) => row.stream === 'S&S IT')
  assert.ok(sns.length > 0 && sns.every((row) => row.kind === 'Completed' && (!row.date || (row.date >= range.from && row.date <= range.to))))
  // Without days: the rows of the whole months, as before.
  assert.deepEqual(periodReleaseRows(['2026-10'], [defaultStreamReleases(full.state, full.profiles, '2026-10', 'UTC')], full.windchill, full.profiles).length, periodReleaseRows(['2026-10'], [defaultStreamReleases(full.state, full.profiles, '2026-10', 'UTC')], full.windchill, full.profiles, [undefined]).length)
  assert.equal(rangeFileLabel(range), '2026-10-10 to 2026-11-05')
  const table2 = readFileSync(new URL('../src/components/CountedReleasesTable.tsx', import.meta.url), 'utf8')
  assert.match(table2, /exportName=\{`Counted releases \$\{exportLabel\}`\}/)
}))

test('QV-80: the saved Date range and PI survive the personal views file in Git; the page reads the iterations only while Period is PI (TC-QV-65)', () => {
  for (const choice of [{ kind: 'range', key: '', from: '2026-12-01', to: '2026-12-15' }, { kind: 'pi', key: 'PI 26.4' }]) {
    const text = serializeViews({ ...emptyViews(), filters: { pulse: choice } })
    assert.deepEqual(readPulsePeriod(parseViews(text).filters.pulse), choice)
  }
  const page = readFileSync(new URL('../src/pages/PulseCheckPage.tsx', import.meta.url), 'utf8')
  // QV-84: through the PI picker's state shared with the Release pages (usePiSpans), read only while enabled.
  const pickers = readFileSync(new URL('../src/components/PeriodPickers.tsx', import.meta.url), 'utf8')
  assert.match(page, /usePiSpans\(azure, period\.kind === 'pi', period\.key\)/)
  assert.match(pickers, /usePiIterations\(\{ config, pat, isSample \}, enabled\)/)
  assert.equal((pickers.match(/usePiIterations\(/g) ?? []).length, 1)
  assert.doesNotMatch(page, /usePiIterations\(/)
  assert.doesNotMatch(page, /usePiChoice\(/)
})

test('QV-82: a PI whose dates span more than a Date range may is not counted (SM-742), nor used as the previous PI (TC-QV-67)', () => {
  const page = readFileSync(new URL('../src/pages/PulseCheckPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /const countable = \(span: PiSpan \| undefined\) => Boolean\(span && spanDays\(span\) <= maxRangeDays\)/)
  assert.match(page, /if \(!piChosen\?\.span \|\| tooLong\) return/)
  assert.match(page, /entry\.span && countable\(entry\.span\) && entry\.span\.start < span\.start/)
})
