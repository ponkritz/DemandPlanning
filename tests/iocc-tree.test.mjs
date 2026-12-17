import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSignatures } from '../src/cpReporting.ts'
import { ioccTreeDocumentTypes, ioccTreeLabel, ioccTreeName, ioccTreeReport, ioccTreeSignatures, ioccTreeSignedText } from '../src/ioccTree.ts'
import { completedCount, countedRows, defaultStreamReleases, releaseDetailOf, supportedCount } from '../src/releaseOverview.ts'
import { monthReleaseRows } from '../src/pulseReleaseRows.ts'
import { packStreamsOf } from '../src/packInputs.ts'
import { meetingReleaseInputs } from '../src/piMeetingSources.ts'
import { profileForStream, defaultStreams, setCustomStreams } from '../src/streams.ts'

// QV-90…QV-94, QV-98: Interoperability counted from a release tree query — CP's tree walk and QA/QE signature rule,
// documents = Document, Artifact and Artifact Review only, Completed when the Release Notes or Verification Report is
// QA/QE-signed (the first of those signatures decides the month), Type of Release from the Area Path. Synthetic data only.
const columns = [1, 2].flatMap((slot) => [{ ref: `Custom.ApproverName${slot}`, name: `ApproverName${slot}` }, { ref: `Custom.ApproverFunction${slot}`, name: `ApproverFunction${slot}` }, { ref: `Custom.ApproverApprovalDate${slot}`, name: `ApproverApprovalDate${slot}` }])
const base = { assignedTo: '', areaPath: 'DHP\\IOCC', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, parentId, workItemType, title, fields = {}, areaPath = base.areaPath) => ({ ...base, areaPath, key: `o/p/${id}`, id, parentId, workItemType, title, state: 'Approved', url: `https://example.invalid/${id}`, fields })
const qa = (date, slot = 1, role = 'QAQE for Software') => ({ [`Custom.ApproverName${slot}`]: 'Ana Costa', [`Custom.ApproverFunction${slot}`]: role, [`Custom.ApproverApprovalDate${slot}`]: date })
const tree = () => [
  // Mobile 2.3.1 (Area Path …\IOCC\Core): Release Notes QA/QE-signed on 3 November — Completed in November although a
  // Task, a Bug and another Document stay unsigned (and a Task's signature in December is ignored). Supported in Oct and Nov.
  item(100, undefined, 'Release', 'Mobile Release 2.3.1', {}, 'DHP\\IOCC\\Core'), item(101, 100, 'Folder', 'Plans'),
  item(102, 101, 'Document', 'Release Plan', qa('2026-10-05T09:00:00Z')),
  item(103, 101, 'Artifact', 'Test Report', { ...qa('2026-10-20T09:00:00Z'), ...qa('2026-11-10T09:00:00Z', 2) }),
  item(104, 100, 'Document', 'Release Notes', qa('2026-11-03T09:00:00Z')),
  item(105, 100, 'Task', 'Write the notes', qa('2026-12-01T09:00:00Z')), item(106, 100, 'Bug', 'Crash on start'),
  item(107, 100, 'Document', 'Risk Analysis'), item(108, 100, 'Artifact Review', 'Review record', qa('2026-11-15T09:00:00Z')),
  // Gateway 1.0: its Release Notes approved by a non-QA/QE role only: Supported (the plan), never Completed.
  item(200, undefined, 'Release', 'Gateway Release 1.0', {}, 'DHP\\IOCC\\Gateway'), item(201, 200, 'Document', 'Gateway Release Plan', qa('2026-10-12T09:00:00Z')),
  item(202, 200, 'Document', 'Release Notes', qa('2026-10-13T09:00:00Z', 1, 'Product Owner')),
  // Bridge 4.2: the container has no Area Path (the type comes from its documents); its Verification Report closes it in
  // October. Bridge Patch 4.2.1 is a release of its own beside it (QV-100: a Release under Bridge would make Bridge a
  // container, not a release — see the QV-100 test).
  item(300, undefined, 'Release', 'Bridge 4.2', {}, ''), item(301, 300, 'Folder', 'Reports', {}, 'DHP\\IOCC\\Conformance'),
  item(302, 301, 'Artifact', 'Verification Report', qa('2026-10-25T09:00:00Z'), 'DHP\\IOCC\\Conformance'),
  item(310, undefined, 'Release', 'Bridge Patch 4.2.1'), item(311, 310, 'Document', 'Patch Notes'),
  // Hub 3.0: Release Notes signed in September, the Verification Report in October — Completed in September only.
  item(500, undefined, 'Release', 'Hub 3.0', {}, 'DHP\\IOCC\\Core'), item(501, 500, 'Document', 'Hub Release Notes', qa('2026-09-28T09:00:00Z')),
  item(502, 500, 'Document', 'Hub Verification Report', qa('2026-10-08T09:00:00Z')),
  // Empty 9.9: only folders (one with a QA/QE approval): no documents, never Completed and never Supported.
  item(400, undefined, 'Release', 'Empty 9.9'), item(401, 400, 'Folder', 'Odd folder', qa('2026-10-02T09:00:00Z')),
]

test('QV-90, QV-91, QV-98: a release tree — each Release container once, Supported with a QA/QE signature on a Document, Artifact or Artifact Review in the month (TC-QV-75)', () => {
  const read = ioccTreeSignatures(tree(), columns)
  assert.deepEqual([...read.documents].map(([id, documents]) => [id, documents.map((document) => document.id)]), [[100, [102, 103, 104, 107, 108]], [200, [201, 202]], [300, [302]], [310, [311]], [500, [501, 502]], [400, []]], 'Document, Artifact and Artifact Review only, under their nearest Release; Tasks, Bugs and folders ignored')
  assert.deepEqual(ioccTreeDocumentTypes, ['Document', 'Artifact', 'Artifact Review'])
  const october = ioccTreeReport(read, '2026-10')
  assert.deepEqual(october.rows.map((row) => row.container.id).sort(), [100, 200, 300, 500], 'Supported in October: a QA/QE signature under the release; a folder approval does not count')
  assert.equal(october.supported, 4)
  assert.deepEqual(ioccTreeReport(read, '2026-11').rows.map((row) => row.container.id), [100])
  assert.deepEqual(ioccTreeReport(read, '2026-12').rows, [], 'a Task’s QA/QE signature is ignored')
})

test('QV-98: Completed when the Release Notes or Verification Report is QA/QE-signed in the month — unsigned Tasks or other documents do not block it (TC-QV-83)', () => {
  const read = ioccTreeSignatures(tree(), columns)
  const october = ioccTreeReport(read, '2026-10'), november = ioccTreeReport(read, '2026-11')
  const row = (report, id) => report.rows.find((entry) => entry.container.id === id)
  assert.equal(row(october, 100).completed, false, 'Mobile: the Release Notes is signed only in November')
  assert.equal(ioccTreeSignedText(row(october, 100)), '2 of 5 documents QA/QE-signed')
  assert.deepEqual([row(november, 100).completed, row(november, 100).completedBy, row(november, 100).completedDate, ioccTreeSignedText(row(november, 100))], [true, 'Release Notes', '2026-11-03T09:00:00Z', '4 of 5 documents QA/QE-signed'], 'Release Notes signed; an unsigned Task, Bug and Risk Analysis do not block it')
  assert.deepEqual(row(november, 100).unsigned.map((document) => document.id), [107], 'only counted types are listed unsigned')
  assert.equal(row(october, 200).completed, false, 'Gateway: its Release Notes has no QA/QE signature')
  assert.deepEqual([row(october, 300).completed, row(october, 300).completedBy], [true, 'Verification Report'], 'Bridge: its Verification Report; the patch release is its own')
  assert.equal(row(october, 500).completed, false, 'Hub: the Release Notes (September) is the first closing signature, the October Verification Report does not complete it again')
  assert.deepEqual(ioccTreeReport(read, '2026-09').rows.map((entry) => [entry.container.id, entry.completed]), [[500, true]])
  assert.deepEqual([october.completed, november.completed], [1, 1])
  assert.equal(ioccTreeReport(read, 'all').rows.filter((entry) => entry.completed).length, 3, 'All months: the releases with a signed Release Notes or Verification Report')
  assert.deepEqual(ioccTreeName('Mobile Release 2.3.1'), { name: 'Mobile', release: '2.3.1', label: 'Mobile 2.3.1' })
  assert.deepEqual(ioccTreeName('Empty'), { name: 'Empty', release: '', label: 'Empty' })
})

test('QV-98: the Type of Release from the Area Path after IOCC — the container’s, else its documents’; in front of the label (TC-QV-83)', () => {
  const october = ioccTreeReport(ioccTreeSignatures(tree(), columns), '2026-10')
  assert.deepEqual(october.rows.map((row) => [row.container.id, row.type, ioccTreeLabel(row)]).sort((a, b) => a[0] - b[0]), [[100, 'Core', 'Core Mobile 2.3.1'], [200, 'Gateway', 'Gateway 1.0'], [300, 'Conformance', 'Conformance Bridge 4.2'], [500, 'Core', 'Core Hub 3.0']])
  // A custom stream "Like IOCC" reads the segment after its own name, else the Area Path's last segment.
  assert.deepEqual(ioccTreeReport(ioccTreeSignatures(tree(), columns), '2026-10', undefined, ['Gateways']).rows.map((row) => row.type).sort(), ['Conformance', 'Core', 'Core', 'Gateway'])
})

const source = (connectionId, items, extra = {}) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T08:00:00Z', items, ...extra })
const treeQuery = 'SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.WorkItemType] = \'Release\' MODE (Recursive)'

test('QV-90, QV-93: Pulse Check and every count follow the tree; a flat IOCC query keeps the title rule (TC-QV-77)', () => {
  const profiles = [{ id: 'flat', reason: 'IOCC', role: 'reference', query: 'SELECT [System.Id] FROM WorkItems' }, { id: 'tree', reason: 'IOCC Tree', viewName: 'IOCC', role: 'reference', query: treeQuery }]
  const flatItems = [{ ...item(900, undefined, 'Document', 'Patient Monitor Release Notes 1.4'), areaPath: 'DHP\\IOCC\\Core', approvalDate: '2026-11-05T10:00:00Z' }]
  const state = { azureSources: [source('flat', flatItems), source('tree', tree(), { columns })] }
  assert.equal(profileForStream(defaultStreams.find((stream) => stream.name === 'IOCC'), profiles).id, 'tree', 'the tree connection is IOCC’s, as for CP')
  const november = defaultStreamReleases(state, profiles, '2026-11', 'UTC').find((stream) => stream.name === 'IOCC')
  assert.deepEqual([completedCount(november), supportedCount(november)], [1, 1])
  assert.deepEqual(november.releases.map((entry) => [entry.name, entry.release]), [['Mobile', '2.3.1']], 'QV-99: name and number as the Feature matching reads them')
  assert.equal(releaseDetailOf(november.releases[0]).label, 'Core Mobile 2.3.1', 'QV-99: the text its rows show, as the Supported rows')
  assert.deepEqual(releaseDetailOf(november.releases[0]).details, [{ text: 'Release Notes QA/QE-signed', date: '2026-11-03T09:00:00Z' }, { text: '4 of 5 documents QA/QE-signed' }])
  assert.deepEqual([november.releases[0].type, releaseDetailOf(november.releases[0]).type], ['Core', 'Core'], 'QV-98: the Type of Release from the Area Path')
  const rows = monthReleaseRows(defaultStreamReleases(state, profiles, '2026-10', 'UTC'), { views: [], sources: [] }, '2026-10', profiles).filter((entry) => entry.stream === 'IOCC')
  assert.ok(rows.length >= 3, 'Counted releases rows from the tree')
  // The Monthly pack and the PI Review Meeting's release inputs (Insights read the same streams) count the tree.
  const pack = packStreamsOf(state, profiles, { views: [], sources: [] }, '2026-11').find((entry) => entry.name === 'IOCC')
  assert.deepEqual([pack.releases, pack.supported], [['Core Mobile 2.3.1'], 1], 'QV-99: the Type of Release in front, not again in brackets')
  const had = 'localStorage' in globalThis
  if (!had) globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  let meeting
  try { meeting = meetingReleaseInputs(['IOCC'], ['2026-10', '2026-11'], state, profiles, { schema: 1, kind: 'epic-setup', lists: [], epics: [] }).find((entry) => entry.stream === 'IOCC') } finally { if (!had) delete globalThis.localStorage }
  assert.deepEqual(meeting.releases.map((entry) => [entry.type, entry.name, entry.release, entry.month]), [['Conformance', 'Bridge', '4.2', '2026-10'], ['Core', 'Mobile', '2.3.1', '2026-11']], 'QV-98: with the Type of Release')
  // Only the flat connection: the title rule, unchanged.
  const flat = defaultStreamReleases({ azureSources: [source('flat', flatItems)] }, profiles.slice(0, 1), '2026-11', 'UTC').find((stream) => stream.name === 'IOCC')
  assert.deepEqual([completedCount(flat), supportedCount(flat), flat.titles[0].release], [1, 1, 'Release Notes signed'])
})

test('QV-94: a custom stream “Like IOCC” with a tree query is counted by the tree too (TC-QV-78)', () => {
  setCustomStreams([{ name: 'Gateways', rule: 'iocc', source: 'azure' }])
  try {
    const profiles = [{ id: 'gw', reason: 'Gateways', role: 'reference', query: treeQuery }]
    const october = defaultStreamReleases({ azureSources: [source('gw', tree(), { columns })] }, profiles, '2026-10', 'UTC').find((stream) => stream.name === 'Gateways')
    assert.deepEqual([completedCount(october), supportedCount(october)], [1, 4])
    assert.deepEqual(october.releases.map((entry) => entry.name), ['Bridge'])
  } finally { setCustomStreams([]) }
})

test('QV-95: the Release page\'s "Counted as" column and the Counted releases rows for IOCC from the tree, as CP (TC-QV-80)', () => {
  const profiles = [{ id: 'tree', reason: 'IOCC Tree', viewName: 'IOCC', role: 'reference', query: treeQuery }]
  const state = { azureSources: [source('tree', tree(), { columns })] }
  const october = defaultStreamReleases(state, profiles, '2026-10', 'UTC').find((stream) => stream.name === 'IOCC')
  // One counted release per Release container, keyed and joined by the container's ID, Completed as the tile counts it.
  assert.deepEqual(october.counted.map((entry) => [entry.key, entry.label, entry.completed, entry.ids]).sort((a, b) => a[0].localeCompare(b[0])), [['100', 'Core Mobile 2.3.1', false, [100]], ['200', 'Gateway 1.0', false, [200]], ['300', 'Conformance Bridge 4.2', true, [300]], ['500', 'Core Hub 3.0', false, [500]]])
  assert.equal(october.counted.length, supportedCount(october), 'every counted release is Supported')
  assert.equal(october.counted.filter((entry) => entry.completed).length, completedCount(october), 'the Completed ones = the Completed tile')
  // The Releases table's rows (the tree report) join one to one; nothing is missing.
  const report = ioccTreeReport(ioccTreeSignatures(tree(), columns), '2026-10')
  const { byRow, missing } = countedRows(october.counted, report.rows, (row) => String(row.container.id), (row) => [row.container.id])
  assert.deepEqual(report.rows.map((row) => [row.container.id, byRow.get(String(row.container.id))]).sort(), [[100, 'supported'], [200, 'supported'], [300, 'completed'], [500, 'supported']])
  assert.deepEqual(missing, [])
  // A counted release without a row of its own is reported, not dropped.
  assert.deepEqual(countedRows(october.counted, report.rows.filter((row) => row.container.id !== 300), (row) => String(row.container.id), (row) => [row.container.id]).missing.map((entry) => entry.label), ['Conformance Bridge 4.2'])
  // Pulse Check's Counted releases rows carry the container's ID and its https link, as CP's Release-container rows.
  const rows = monthReleaseRows(defaultStreamReleases(state, profiles, '2026-10', 'UTC'), { views: [], sources: [] }, '2026-10', profiles).filter((entry) => entry.stream === 'IOCC')
  assert.deepEqual(rows.map((entry) => [entry.kind, entry.release, entry.type, entry.id, entry.url]).sort((a, b) => `${a[0]}${a[3]}`.localeCompare(`${b[0]}${b[3]}`)), [['Completed', 'Conformance Bridge 4.2', 'Conformance', 300, 'https://example.invalid/300'], ['Supported', 'Core Mobile 2.3.1', 'Core', 100, 'https://example.invalid/100'], ['Supported', 'Gateway 1.0', 'Gateway', 200, 'https://example.invalid/200'], ['Supported', 'Conformance Bridge 4.2', 'Conformance', 300, 'https://example.invalid/300'], ['Supported', 'Core Hub 3.0', 'Core', 500, 'https://example.invalid/500']], 'QV-98: the Release type column (cc-type) from the Area Path')
})

test('QV-96, QV-98: a Date range (or a PI’s own dates) counts the tree by UTC day, as CP — Supported by a signature on a day of the range, Completed when the first Release Notes / Verification Report signature is (TC-QV-81)', () => {
  const read = ioccTreeSignatures(tree(), columns)
  const ids = (report) => report.rows.map((row) => [row.container.id, row.completed]).sort((a, b) => a[0] - b[0])
  // 1–15 Oct: Mobile (Release Plan 5 Oct), Gateway (plan 12 Oct) and Hub (Verification Report 8 Oct, closed in September).
  const early = ioccTreeReport(read, '2026-10', { from: '2026-10-01', to: '2026-10-15' })
  assert.deepEqual(ids(early), [[100, false], [200, false], [500, false]])
  assert.deepEqual([early.supported, early.completed], [3, 0])
  assert.equal(ioccTreeSignedText(early.rows.find((row) => row.container.id === 100)), '1 of 5 documents QA/QE-signed', 'n of m by the range’s last day')
  // 16–31 Oct: Mobile (Test Report 20 Oct) and Bridge, Completed on 25 Oct by its Verification Report.
  const late = ioccTreeReport(read, '2026-10', { from: '2026-10-16', to: '2026-10-31' })
  assert.deepEqual(ids(late), [[100, false], [300, true]])
  // 1–2 Nov: nothing signed; 3 Nov: Mobile's Release Notes — Completed that day; 10–30 Nov: Supported only.
  assert.deepEqual(ioccTreeReport(read, '2026-11', { from: '2026-11-01', to: '2026-11-02' }).rows, [])
  assert.deepEqual(ids(ioccTreeReport(read, '2026-11', { from: '2026-11-03', to: '2026-11-03' })), [[100, true]])
  assert.deepEqual(ids(ioccTreeReport(read, '2026-11', { from: '2026-11-10', to: '2026-11-30' })), [[100, false]], 'Supported by later signatures, Completed earlier')
  // Pulse Check's streams take the range the same way (defaultStreamReleases(…, range)); the whole month equals no range.
  const profiles = [{ id: 'tree', reason: 'IOCC Tree', viewName: 'IOCC', role: 'reference', query: treeQuery }]
  const state = { azureSources: [source('tree', tree(), { columns })] }
  const stream = (month, range) => defaultStreamReleases(state, profiles, month, 'UTC', range).find((entry) => entry.name === 'IOCC')
  const firstHalf = stream('2026-10', { from: '2026-09-20', to: '2026-10-15' })
  assert.deepEqual([completedCount(firstHalf), supportedCount(firstHalf), firstHalf.counted.map((entry) => entry.key).sort()], [0, 3, ['100', '200', '500']], 'Hub: its Release Notes (28 Sep) is outside the month')
  const secondHalf = stream('2026-10', { from: '2026-10-16', to: '2026-11-15' })
  assert.deepEqual([completedCount(secondHalf), supportedCount(secondHalf), secondHalf.releases.map((entry) => entry.name)], [1, 2, ['Bridge']])
  const whole = stream('2026-10', { from: '2026-10-01', to: '2026-10-31' }), none = stream('2026-10')
  assert.deepEqual([completedCount(whole), supportedCount(whole)], [completedCount(none), supportedCount(none)])
})

test('QV-97: the dashboard data sources — IOCC (tree and title rule) and “Like IOCC”: a release Completed in the month is not also Supported in it; Supported in an earlier month of the period is not Supported either; in a period without its Completed month it is (TC-QV-82)', async () => {
  const { releaseCountsOf, releaseRows, supportedOnly } = await import('../src/dashboardSources.ts')
  const none = { views: [], sources: [] }
  const supportedOf = (stream) => releaseRows(['m'], () => [stream]).filter((row) => row.cells['rl-status'] === 'Supported').map((row) => row.cells['rl-release'])
  const counted = (stream, month) => monthReleaseRows([supportedOnly(stream)], none, month).map((row) => `${row.kind} ${row.release}`)
  // The tree: October — Bridge 4.2 Completed (and signed); Mobile, Gateway and Hub (Completed in September) only Supported; November — Mobile Completed.
  const profiles = [{ id: 'tree', reason: 'IOCC', role: 'reference', query: treeQuery }]
  const state = { azureSources: [source('tree', tree(), { columns })] }
  const october = defaultStreamReleases(state, profiles, '2026-10', 'UTC').find((stream) => stream.name === 'IOCC')
  assert.deepEqual([completedCount(october), supportedCount(october)], [1, 4], 'the Release page and Pulse Check keep QV-91 (Supported includes Completed)')
  assert.deepEqual(releaseCountsOf(october), { completed: 1, supported: 3 })
  assert.deepEqual(supportedOf(october).sort(), ['Core Hub 3.0', 'Core Mobile 2.3.1', 'Gateway 1.0'])
  assert.deepEqual(counted(october, '2026-10').filter((entry) => entry.includes('Bridge')), ['Completed Conformance Bridge 4.2'])
  const november = defaultStreamReleases(state, profiles, '2026-11', 'UTC').find((stream) => stream.name === 'IOCC')
  assert.deepEqual(releaseCountsOf(november), { completed: 1, supported: 0 }, 'Mobile: Completed in November, Supported in October and November — Completed only in November')
  assert.deepEqual(counted(november, '2026-11'), ['Completed Core Mobile 2.3.1'])
  assert.ok(supportedOf(october).includes('Core Mobile 2.3.1'), 'a period of October alone: Supported (not Completed in it)')
  // A period of October and November: Mobile is Completed in it — no Supported row in October either.
  const period = (months) => releaseRows(months, (month) => [month === '2026-10' ? october : november]).map((row) => `${row.cells['rl-month'].slice(0, 7)} ${row.cells['rl-status']} ${row.cells['rl-release']}`).sort()
  assert.deepEqual(period(['2026-10', '2026-11']), ['2026-10 Completed Conformance Bridge 4.2', '2026-10 Supported Core Hub 3.0', '2026-10 Supported Gateway 1.0', '2026-11 Completed Core Mobile 2.3.1'])
  assert.equal(october.supported, 4, 'the cached stream is not changed')
  // The title rule (a flat query): Release Notes signed — Completed and Supported on the page, Completed only here.
  const flatItems = [{ ...item(900, undefined, 'Document', 'Patient Monitor Release Notes 1.4'), areaPath: 'DHP\\IOCC\\Core', approvalDate: '2026-11-05T10:00:00Z' }, { ...item(901, undefined, 'Document', 'Infusion Hub Release Plan 2.0'), areaPath: 'DHP\\IOCC\\Core', approvalDate: '2026-11-06T10:00:00Z' }]
  const flatProfiles = [{ id: 'flat', reason: 'IOCC', role: 'reference', query: 'SELECT [System.Id] FROM WorkItems' }]
  const flat = defaultStreamReleases({ azureSources: [source('flat', flatItems)] }, flatProfiles, '2026-11', 'UTC').find((stream) => stream.name === 'IOCC')
  assert.deepEqual([completedCount(flat), supportedCount(flat)], [1, 2])
  assert.deepEqual(releaseCountsOf(flat), { completed: 1, supported: 1 })
  assert.deepEqual(counted(flat, '2026-11').map((entry) => entry.split(' ')[0]), ['Completed', 'Supported'])
  // A custom stream “Like IOCC” follows the same rule.
  setCustomStreams([{ name: 'Gateways', rule: 'iocc', source: 'azure' }])
  try {
    const gateways = defaultStreamReleases({ azureSources: [source('gw', tree(), { columns })] }, [{ id: 'gw', reason: 'Gateways', role: 'reference', query: treeQuery }], '2026-10', 'UTC').find((stream) => stream.name === 'Gateways')
    assert.deepEqual(releaseCountsOf(gateways), { completed: 1, supported: 3 })
  } finally { setCustomStreams([]) }
})

// QV-99: the stream's naming patterns (QV-55) on the Release container's title; the version stays the container's.
const patterned = () => [
  // Area Path …\IOCC\Core: the type from the Area Path, the name from the pattern.
  item(600, undefined, 'Release', 'Conformance Verification Bridge 4.2', {}, 'DHP\\IOCC\\Core'), item(601, 600, 'Document', 'Verification Report', qa('2026-10-06T09:00:00Z')),
  // The same pattern, another version and no Type of Release in the Area Path: a release of its own, typed by the pattern's group.
  item(610, undefined, 'Release', 'Conformance Verification Bridge 4.3'), item(611, 610, 'Document', 'Release Plan', qa('2026-10-07T09:00:00Z')),
  item(620, undefined, 'Release', 'Test Tools DoseSim v1.0'), item(621, 620, 'Document', 'Release Plan', qa('2026-10-08T09:00:00Z')),
  // No pattern fits: today's tree rule.
  item(630, undefined, 'Release', 'Mobile Release 2.3.1', {}, 'DHP\\IOCC\\Core'), item(631, 630, 'Document', 'Release Plan', qa('2026-10-09T09:00:00Z')),
]
const ioccPatterns = [{ label: 'Conformance Verification', pattern: '*Conformance Verification {*}' }, { label: 'Test Tools', pattern: '*Test Tools {*}' }]

test('QV-99: the IOCC naming patterns name the releases of a tree by the Release container’s title — the version kept, the Type of Release from the Area Path, else the pattern’s group; a title no pattern fits keeps the tree rule (TC-QV-84)', async () => {
  const { ioccTreeNaming } = await import('../src/ioccTree.ts')
  const report = ioccTreeReport(ioccTreeSignatures(patterned(), columns), '2026-10', undefined, undefined, ioccPatterns)
  const rows = report.rows.map((row) => [row.container.id, row.name, row.release, row.group, row.type, ioccTreeLabel(row)]).sort((a, b) => a[0] - b[0])
  assert.deepEqual(rows, [
    [600, 'Bridge', '4.2', 'Conformance Verification', 'Core', 'Core Bridge 4.2'],
    [610, 'Bridge', '4.3', 'Conformance Verification', 'Conformance Verification', 'Conformance Verification Bridge 4.3'],
    [620, 'DoseSim', '1.0', 'Test Tools', 'Test Tools', 'Test Tools DoseSim 1.0'],
    [630, 'Mobile', '2.3.1', '', 'Core', 'Core Mobile 2.3.1'],
  ])
  assert.equal(report.supported, 4, 'two containers of one pattern with different versions stay two releases')
  // Without patterns: the tree rule as before.
  assert.deepEqual(ioccTreeReport(ioccTreeSignatures(patterned(), columns), '2026-10').rows.find((row) => row.container.id === 600).label, 'Conformance Verification Bridge 4.2')
  assert.deepEqual(ioccTreeNaming('Conformance Verification 4.2', ioccPatterns), { name: 'Conformance Verification', release: '4.2', label: 'Conformance Verification 4.2', group: '' }, 'a pattern name with only the version keeps the tree rule')
  assert.deepEqual(ioccTreeNaming('Test Tools Simulator', ioccPatterns), { name: 'Simulator', release: '', label: 'Simulator', group: 'Test Tools' })
  assert.deepEqual(ioccTreeNaming('Report - Conformance Verification Spectral CT Release 2.1', ioccPatterns), { name: 'Spectral CT', release: '2.1', label: 'Spectral CT 2.1', group: 'Conformance Verification' })
  // Every count and source reads the stream's shared patterns (the built-in IOCC ones here); a custom stream "Like IOCC" its own.
  const profiles = [{ id: 'tree', reason: 'IOCC', role: 'reference', query: treeQuery }]
  const october = defaultStreamReleases({ azureSources: [source('tree', patterned(), { columns })] }, profiles, '2026-10', 'UTC').find((stream) => stream.name === 'IOCC')
  assert.deepEqual([completedCount(october), supportedCount(october)], [1, 4])
  assert.deepEqual(october.supportedEntries.map((entry) => entry.label).sort(), ['Conformance Verification Bridge 4.3', 'Core Bridge 4.2', 'Core Mobile 2.3.1', 'Test Tools DoseSim 1.0'])
  setCustomStreams([{ name: 'Gateways', rule: 'iocc', source: 'azure' }])
  try {
    const settings = { namingPatterns: { Gateways: [{ label: 'Gate', pattern: 'Conformance Verification {*}' }] } }
    const gateways = defaultStreamReleases({ azureSources: [source('gw', patterned(), { columns })], releaseSourceSettings: settings }, [{ id: 'gw', reason: 'Gateways', role: 'reference', query: treeQuery }], '2026-10', 'UTC').find((stream) => stream.name === 'Gateways')
    assert.deepEqual(gateways.supportedEntries.map((entry) => entry.label).sort(), ['Core Bridge 4.2', 'Core Mobile 2.3.1', 'IOCC Bridge 4.3', 'IOCC Test Tools DoseSim 1.0'], 'its own pattern (Bridge), no built-in one (Test Tools DoseSim); its Type of Release from the Area Path’s last segment wins over the group')
  } finally { setCustomStreams([]) }
})

test('QV-99: a release of the tree carries the same label on its Completed and Supported rows — Pulse Check’s Counted releases, the dashboard data sources and the counted entries (TC-QV-84)', async () => {
  const { releaseRows } = await import('../src/dashboardSources.ts')
  const profiles = [{ id: 'tree', reason: 'IOCC', role: 'reference', query: treeQuery }]
  const state = { azureSources: [source('tree', tree(), { columns })] }
  for (const month of ['2026-10', '2026-11']) {
    const stream = defaultStreamReleases(state, profiles, month, 'UTC').find((entry) => entry.name === 'IOCC')
    const done = stream.counted.find((entry) => entry.completed)
    const supported = stream.supportedEntries.find((entry) => entry.key === done.key)
    const rows = monthReleaseRows([stream], { views: [], sources: [] }, month).filter((row) => row.id === Number(done.key))
    const completedRelease = releaseRows([month], () => [stream]).find((row) => row.cells['rl-status'] === 'Completed').cells['rl-release']
    assert.deepEqual([...new Set([done.label, supported.label, ...rows.map((row) => row.release), completedRelease, releaseDetailOf(stream.releases[0]).label])], [month === '2026-10' ? 'Conformance Bridge 4.2' : 'Core Mobile 2.3.1'], `${month}: one label everywhere`)
  }
})

// QV-100: "Take the lowest Release item as the release" — a Release item with another Release below it is a container.
test('QV-100: only a Release item with no Release below it is a release; documents directly under a Release that holds Releases are not counted and raise a data issue (TC-QV-85)', () => {
  const big = [
    item(900, undefined, 'Release', 'IOCC Products', {}, 'DHP\\IOCC\\Core'), item(901, 900, 'Folder', 'Shared'),
    item(902, 901, 'Document', 'Shared Plan', qa('2026-10-03T09:00:00Z')), item(903, 900, 'Document', 'Release Notes', qa('2026-10-04T09:00:00Z')),
    item(910, 901, 'Release', 'Mobile Release 2.3.1', {}, 'DHP\\IOCC\\Core'), item(911, 910, 'Folder', 'Reports'), item(912, 911, 'Document', 'Release Notes', qa('2026-10-05T09:00:00Z')),
    item(920, 900, 'Release', 'Gateway Release 1.0', {}, 'DHP\\IOCC\\Gateway'), item(921, 920, 'Document', 'Release Plan', qa('2026-10-06T09:00:00Z')),
    item(930, undefined, 'Release', 'Hub 3.0', {}, 'DHP\\IOCC\\Core'), item(931, 930, 'Document', 'Hub Release Plan', qa('2026-10-07T09:00:00Z')),
  ]
  const read = ioccTreeSignatures(big, columns)
  assert.deepEqual([...read.containers.keys()], [910, 920, 930], 'the top Release holding two Releases is not a release; a lone Release stays one')
  assert.deepEqual([...read.documents].map(([id, documents]) => [id, documents.map((document) => document.id)]), [[910, [912]], [920, [921]], [930, [931]]], 'documents under a lower Release (through folders) belong to it')
  assert.deepEqual(read.issues.map((issue) => [issue.kind, issue.ids, issue.text]), [['release-holder', [902, 903], '2 documents under a Release that holds other Releases; not counted: 902, 903.']])
  const october = ioccTreeReport(read, '2026-10')
  assert.deepEqual(october.rows.map((row) => [row.container.id, row.completed, ioccTreeSignedText(row)]).sort(), [[910, true, '1 of 1 document QA/QE-signed'], [920, false, '1 of 1 document QA/QE-signed'], [930, false, '1 of 1 document QA/QE-signed']])
  assert.deepEqual([october.supported, october.completed, october.signedDocuments], [3, 1, 3], 'the container’s signed Release Notes completes nothing')
  // The streams read the tree report: the counted releases and Pulse Check's rows follow.
  const profiles = [{ id: 'tree', reason: 'IOCC Tree', viewName: 'IOCC', role: 'reference', query: treeQuery }]
  const stream = defaultStreamReleases({ azureSources: [source('tree', big, { columns })] }, profiles, '2026-10', 'UTC').find((entry) => entry.name === 'IOCC')
  assert.deepEqual([completedCount(stream), supportedCount(stream), stream.counted.map((entry) => entry.key).sort()], [1, 3, ['910', '920', '930']])
  // CP is unchanged: every document still belongs to its nearest Release container, the top one included.
  const cp = cpSignatures(big, columns)
  assert.deepEqual([...cp.containers.keys()], [900, 910, 920, 930])
  assert.deepEqual(cp.signatures.map((entry) => [entry.documentId, entry.releaseId]).sort((a, b) => a[0] - b[0]), [[902, 900], [903, 900], [912, 910], [921, 920], [931, 930]])
})

test('QV-98: in the tree only the words Release Notes (Title, else Type field) make a Release Notes — a signed “Gateway Meeting Notes” does not complete (TC-QV-83)', () => {
  const typed = (type) => ({ 'Custom.Type': type })
  const items = [
    item(600, undefined, 'Release', 'Gateway Release 2.0', {}, 'DHP\\IOCC\\Gateway'), item(601, 600, 'Document', 'Gateway Meeting Notes', qa('2026-10-05T09:00:00Z')),
    item(602, 600, 'Document', 'Patch Notes', { ...qa('2026-10-06T09:00:00Z'), ...typed('Notes') }),
    item(610, undefined, 'Release', 'Bridge 5.0', {}, 'DHP\\IOCC\\Core'), item(611, 610, 'Document', 'Bridge 5.0 Release-Notes', qa('2026-10-07T09:00:00Z')),
    item(620, undefined, 'Release', 'Hub 6.1', {}, 'DHP\\IOCC\\Core'), item(621, 620, 'Document', 'ReleaseNotes 2.1', qa('2026-10-08T09:00:00Z')),
    item(630, undefined, 'Release', 'Link 7.0', {}, 'DHP\\IOCC\\Core'), item(631, 630, 'Document', 'Summary', { ...qa('2026-10-09T09:00:00Z'), ...typed('Release Notes') }),
  ]
  const october = ioccTreeReport(ioccTreeSignatures(items, [...columns, { ref: 'Custom.Type', name: 'Type' }]), '2026-10')
  assert.deepEqual(october.rows.map((row) => [row.container.id, row.completed, row.completedBy ?? '']).sort((a, b) => a[0] - b[0]), [[600, false, ''], [610, true, 'Release Notes'], [620, true, 'Release Notes'], [630, true, 'Release Notes']], 'meeting or patch notes leave the release Supported only')
  assert.deepEqual([october.completed, october.supported], [3, 4])
})
