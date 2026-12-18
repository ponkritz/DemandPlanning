import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultStreams, profileForStream, streamOfProfile, exportForStream, sameStream } from '../src/streams.ts'
import { dpRelease, ioccRelease, releaseFor, toolRelease } from '../src/releasePath.ts'
import { ioccDocumentOf, ioccMonthCounts, ioccReleaseOf } from '../src/ioccMilestones.ts'
import { matchScore, releaseRegister, normalizeReleaseSourceSettings, releaseFeatureTitle } from '../src/releaseSource.ts'
import { defaultStreamReleases, streamCounts } from '../src/releaseOverview.ts'

const doc = (id, areaPath, iterationPath, title = `Doc ${id}`, approvalDate = '2026-10-05T10:00:00Z') => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath, iterationPath, tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', approvalDate })
const feature = (id, title) => ({ key: `o/q/${id}`, id, title, workItemType: 'Feature', state: 'Active', assignedTo: '', areaPath: 'Q', iterationPath: 'Q', tags: '', url: '', organization: 'o', project: 'q', syncedAt: '' })

test('default streams in order; connections and exports found by name', () => {
  assert.deepEqual(defaultStreams.map((stream) => `${stream.name}:${stream.source}`), ['DP:azure', 'CP:azure', 'IOCC:azure', 'Content:azure', 'Tool Validations:azure', 'S&S IT:windchill', 'ECP:windchill'])
  const profiles = [{ id: 'tw', reason: 'QMS-0025', role: 'time-tracking' }, { id: 'a', reason: 'Dose planning (DP)', viewName: 'DP', role: 'reference' }, { id: 'b', reason: 'tool validations', role: 'release-source' }]
  assert.equal(profileForStream(defaultStreams[0], profiles).id, 'a')
  assert.equal(profileForStream(defaultStreams[4], profiles).id, 'b', 'name match ignores case and spaces')
  assert.equal(profileForStream(defaultStreams[1], profiles), undefined)
  assert.equal(streamOfProfile(profiles[0]), undefined, 'the Time Writing connection is never a stream')
  assert.equal(exportForStream(defaultStreams[5], [{ name: 'S & S IT', exportFile: 'x.csv' }]).name, 'S & S IT')
  assert.ok(sameStream('S&S IT', 'ss it'))
  assert.equal(profileForStream(defaultStreams[2], [{ id: 'i', reason: 'IOCC_Completed', viewName: 'IOCC [Completed Releases]', role: 'release-source' }]).id, 'i', 'a name starting with the stream as whole words')
  assert.equal(profileForStream(defaultStreams[1], [{ id: 'c', reason: 'CPx', viewName: 'CPx view', role: 'release-source' }]), undefined, 'not a different word')
})

test('DP: name from the Area Path, number from the Iteration Path; IOCC: group after IOCC, name from the Title', () => {
  assert.deepEqual(dpRelease(doc(1, 'DHP\\DoseNav', 'DHP\\2.1.0\\Sprint 3')), { name: 'DoseNav', release: '2.1.0' })
  assert.deepEqual(dpRelease(doc(1, 'DHP\\DoseNav', 'DHP\\Release 2.1\\Sprint 3')), { name: 'DoseNav', release: '2.1' })
  assert.deepEqual(ioccRelease(doc(2, 'DHP\\IOCC\\Mobile\\Docs', '', 'IOCC Mobile Release 2.3.1 - Notes')), { group: 'Mobile', name: 'IOCC Mobile', release: '2.3.1' })
  assert.deepEqual(ioccRelease(doc(2, 'DHP\\IOCC\\Core', '', 'Patient Monitor v1.4')), { group: 'Core', name: 'Patient Monitor', release: '1.4' })
  assert.deepEqual(ioccRelease(doc(2, 'DHP\\IOCC\\Core', '', 'Patient Monitor Spring')), { group: 'Core', name: 'Patient Monitor Spring', release: '' })
  assert.equal(ioccRelease(doc(2, 'DHP\\Other', '', 'x 1.0')), undefined, 'outside IOCC')
  assert.deepEqual(releaseFor(doc(3, 'DHP\\Care\\Release 3.1', ''), 'path'), { name: 'Care', release: '3.1' })
  assert.equal(releaseFeatureTitle('IOCC', 'Core Patient Monitor', ''), 'IOCC | Core Patient Monitor')
})

test('fuzzy Feature match: a percentage; the best Feature counts at the threshold', () => {
  assert.equal(matchScore('DP | DoseNav | v2.1.0', 'DoseNav', '2.1.0'), 100)
  assert.equal(matchScore('DP | Dose Nav | v2.1', 'DoseNav', '2.1.0'), 100, 'spacing and trailing zeros do not matter')
  assert.ok(matchScore('DP | DoseNav | v2.0', 'DoseNav', '2.1.0') < 80, 'another version stays below the threshold')
  assert.equal(matchScore('CP | Care Pathways | v3.1', 'DoseNav', '2.1.0'), 0)
  assert.ok(matchScore('Project_Name_3.0.0', 'RSGAMS', '3.0.0.2') < 10, 'a shared version alone is no match')
  assert.ok(matchScore('DP | RSGAMS | v3.0.0.2', 'RSGAMS', '3.0.0.2') === 100)
  assert.ok(matchScore('Project_Name_3.0.0', 'Project', '3.0.0.2') < 50, 'common words such as Project or Release do not make a match')
  assert.ok(matchScore('Project_Name_3.0.0', '3.0', '3.0.0.2') < 50, 'numbers in the name do not make a match')
  const backlog = [feature(10, 'DP | Dose Nav | v2.1'), feature(11, 'DP | DoseNav | v2.0')]
  const [entry] = releaseRegister([doc(1, 'DHP\\DoseNav', 'DHP\\2.1.0\\Sprint 3')], backlog, { rule: 'dp', fuzzy: true, threshold: 80 })
  assert.deepEqual([entry.match.feature.id, entry.match.score, entry.tracked, entry.features.map((item) => item.id)], [10, 100, true, [10]])
  const [low] = releaseRegister([doc(1, 'DHP\\DoseNav', 'DHP\\3.0\\Sprint 3')], backlog, { rule: 'dp', fuzzy: true, threshold: 80 })
  assert.equal(low.tracked, false); assert.ok(low.match.score < 80)
  assert.deepEqual(normalizeReleaseSourceSettings({ matchThreshold: 70 }), { matchThreshold: 70 })
  assert.deepEqual(normalizeReleaseSourceSettings({ matchThreshold: 0 }), {})
})

test('Pulse Check streams: the five Azure streams in order, not-set-up ones listed, each read with its rule', () => {
  const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-10-20T00:00:00Z', items })
  // DP counts from its own query's milestone fields (dpMilestones), not from the paths.
  const dpRelease = { ...doc(1, 'DHP\\DoseNav', 'DHP\\2.1.0\\S1'), fields: { PsName: 'DoseNav', Release: '2.1.0', 'Custom.DDTDate': '2026-10-05T00:00:00Z', 'Custom.DDTStatus': 'Done', DRfHDate: '2026-10-02T00:00:00Z', DRfHStatus: 'Done', DRPEDate: '2026-09-01T00:00:00Z', DRPEStatus: 'Done' } }
  const state = { azureSources: [source('dp', [dpRelease]), source('io', [doc(2, 'DHP\\IOCC\\Core', '', 'Patient Monitor v1.4 Release Notes')])] }
  const profiles = [{ id: 'dp', reason: 'DP', role: 'reference' }, { id: 'io', reason: 'IOCC', role: 'reference' }, { id: 'ped', reason: 'Releases (Pedestal)', role: 'release-source' }]
  const streams = defaultStreamReleases(state, profiles, '2026-10', 'UTC')
  assert.deepEqual(streams.map((stream) => [stream.name, Boolean(stream.notSetUp), stream.releases.map((entry) => `${entry.type ? `[${entry.type}] ` : ''}${entry.name} ${entry.release}`)]), [['DP', false, ['DoseNav 2.1.0']], ['CP', true, []], ['IOCC', false, ['[Core] Patient Monitor 1.4']], ['Content', true, []], ['Tool Validations', true, []]])
  assert.deepEqual([streams[0].supported, streams[0].documents, streams[0].titles.map((entry) => entry.release)], [1, 0, ['SFV · DT Done']], 'DP: one release passed SFV and DT in October — one Supported Release')
  assert.equal(streams[2].supported, 1, 'IOCC counts like DP (QV-36)')
  assert.equal(streams[3].supported, undefined, 'other streams keep documents')
  // The Dashboard's delivery table: DP per month and over the period.
  const counts = streamCounts(state, profiles, ['2026-09', '2026-10'], 'UTC')
  assert.deepEqual([counts[0].name, counts[0].months.map((entry) => [entry.month, entry.releases, entry.supported]), counts[0].releases, counts[0].supported], ['DP', [['2026-09', 0, 0], ['2026-10', 1, 1]], 1, 1], 'QV-56: RPE Done in September does not count there (the release is listed in October, its DDT month); over the period the release counts once')
  assert.equal(counts[3].supported, undefined)
})

test('Tool Validations: one entry per tool, whatever the number of its documents (QV-34)', () => {
  const tool = (areaPath, iterationPath, title) => { const found = toolRelease(doc(9, areaPath, iterationPath, title)); return found ? `${found.name}|${found.release}` : undefined }
  // The tool's folder below the project (the stream's own folder and release segments skipped), version from the paths.
  assert.equal(tool('DHP\\Tool Validations\\Minitab', 'DHP\\Release 21.1\\S1', 'Minitab Validation Plan'), 'Minitab|21.1')
  assert.equal(tool('DHP\\Tool Validations\\Minitab', 'DHP', 'Minitab Validation Report'), 'Minitab|')
  assert.equal(tool('DHP\\Tool Validations', 'DHP', 'JIRA Cloud v9.4 Validation Protocol'), 'JIRA Cloud|9.4', 'no tool folder: the Title before its version')
  assert.equal(tool('DHP', 'DHP', 'Polarion Validation Summary Report'), 'Polarion|', 'no version: the Title before its document word')
  // The real query: Iteration Path "DHP.Vault\\Validation" holds no release; a "Validation" folder is not a tool.
  assert.equal(tool('DHP.Vault\\Validation\\Minitab', 'DHP.Vault\\Validation', 'Minitab Validation Report'), 'Minitab|')
  assert.equal(tool('DHP.Vault\\Validation', 'DHP.Vault\\Validation', 'Minitab 21.1 Validation Report'), 'Minitab|21.1')
  assert.equal(tool('DHP', 'DHP', 'Polarion - IQ OQ Checklist'), 'Polarion|')
  assert.equal(tool('DHP', 'DHP', ''), undefined)
  const items = [doc(1, 'DHP\\Tool Validations\\Minitab', 'DHP', 'Minitab Validation Plan'), doc(2, 'DHP\\Tool Validations\\Minitab', 'DHP', 'Minitab Validation Protocol'), doc(3, 'DHP\\Tool Validations\\Minitab', 'DHP', 'Minitab Validation Report'), doc(4, 'DHP\\Tool Validations', 'DHP', 'JIRA Cloud v9.4 Validation Protocol'), doc(5, 'DHP\\Tool Validations', 'DHP', 'JIRA Cloud v9.4 Validation Report')]
  const state = { azureSources: [{ connectionId: 'tv', name: 'tv', role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-10-20T00:00:00Z', items }] }
  const streams = defaultStreamReleases(state, [{ id: 'tv', reason: 'Tool Validations', role: 'reference' }], '2026-10', 'UTC')
  const tools = streams.find((stream) => stream.name === 'Tool Validations')
  assert.deepEqual(tools.releases.map((entry) => [`${entry.name} ${entry.release}`.trim(), entry.documents]), [['JIRA Cloud 9.4', 2], ['Minitab', 3]], 'five documents, two tools')
})

test('IOCC: Completed = Release Notes or Verification Report signed, Supported = also Release Plan; each release once (QV-36)', () => {
  assert.deepEqual(['IOCC Mobile 2.3.1 Release Notes', 'IOCC Mobile Release 2.3.1 - Notes', 'IOCC Mobile 2.3.1 Verification Report', 'IOCC Mobile 2.3.1 Verification Summary Report', 'IOCC Mobile 2.3.1 Release Plan', 'IOCC Mobile Release 2.3.1 - Plan', 'IOCC Mobile 2.3.1 Test Plan', 'IOCC Mobile 2.3.1 Design Spec'].map(ioccDocumentOf),
    ['release-notes', 'release-notes', 'verification-report', 'verification-report', 'release-plan', 'release-plan', undefined, undefined])
  const release = (title) => { const found = ioccReleaseOf(doc(1, 'DHP\\IOCC\\Mobile\\Docs', '', title)); return `${found.group}|${found.name}|${found.release}` }
  assert.deepEqual(['IOCC Mobile 2.3.1 Release Notes', 'IOCC Mobile Release 2.3.1 - Notes', 'IOCC Mobile 2.3.1 Verification Report', 'IOCC Mobile Release 2.3.1 - Release Plan'].map(release), Array(4).fill('Mobile|IOCC Mobile|2.3.1'), 'notes, report and plan of a release are one release')
  const items = [
    doc(1, 'DHP\\IOCC\\Mobile', '', 'IOCC Mobile 2.3.1 Release Notes', '2026-10-03T10:00:00Z'),
    doc(2, 'DHP\\IOCC\\Mobile', '', 'IOCC Mobile 2.3.1 Verification Report', '2026-10-02T10:00:00Z'),
    doc(3, 'DHP\\IOCC\\Mobile', '', 'IOCC Mobile 2.4 Release Plan', '2026-10-08T10:00:00Z'),
    doc(4, 'DHP\\IOCC\\Core', '', 'Core Gateway 5.0 Verification Report', '2026-10-09T10:00:00Z'),
    doc(5, 'DHP\\IOCC\\Core', '', 'Core Gateway 5.1 Release Plan', '2026-09-20T10:00:00Z'),
    doc(6, 'DHP\\IOCC\\Core', '', 'Core Gateway 5.0 Test Plan', '2026-10-10T10:00:00Z'),
    { ...doc(7, 'DHP\\IOCC\\Core', '', 'Core Gateway 6.0 Release Notes'), approvalDate: undefined },
  ]
  const october = ioccMonthCounts(items, '2026-10', 'UTC')
  const names = (list) => list.map((entry) => `${entry.name} ${entry.release} (${entry.group}) ${entry.documents.length}`)
  assert.deepEqual(names(october.completed), ['IOCC Mobile 2.3.1 (Mobile) 2', 'Core Gateway 5.0 (Core) 1'], 'notes and report of one release count once; a plan, a test plan or an unsigned document never completes')
  assert.deepEqual(names(october.supported), ['IOCC Mobile 2.3.1 (Mobile) 2', 'IOCC Mobile 2.4 (Mobile) 1', 'Core Gateway 5.0 (Core) 1'], 'supported: the completed releases and the release plans signed in the month')
  assert.equal(october.documents.length, 4)
  assert.deepEqual(names(ioccMonthCounts(items, '2026-09', 'UTC').supported), ['Core Gateway 5.1 (Core) 1'])
})

test('Pulse Check is worked out once per data set: the same sources and month give the same streams; new data recalculates (QV-51, KB-27)', async () => {
  const { fieldReader, cpSignatures } = await import('../src/cpReporting.ts')
  const { approvalMonthOf } = await import('../src/releaseSource.ts')
  const { windchillReleases, cachedWindchillReleases, windchillSupported } = await import('../src/windchillReleases.ts')
  const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-10-20T00:00:00Z', items })
  const profiles = [{ id: 'io', reason: 'IOCC', role: 'reference' }]
  const state = { azureSources: [source('io', [doc(2, 'DHP\\IOCC\\Core', '', 'Patient Monitor v1.4 Release Notes')])] }
  const first = defaultStreamReleases(state, profiles, '2026-10', 'UTC')
  assert.equal(defaultStreamReleases(state, profiles, '2026-10', 'UTC'), first, 'reopening reuses the streams')
  assert.notEqual(defaultStreamReleases(state, profiles, '2026-09', 'UTC'), first, 'another month is its own')
  const fetched = { azureSources: [source('io', [doc(2, 'DHP\\IOCC\\Core', '', 'Patient Monitor v1.4 Release Notes'), doc(3, 'DHP\\IOCC\\Core', '', 'Patient Monitor v1.5 Release Notes')])] }
  const again = defaultStreamReleases(fetched, profiles, '2026-10', 'UTC')
  assert.notEqual(again, first, 'a new fetch (new arrays) recalculates')
  assert.deepEqual(again.find((stream) => stream.name === 'IOCC').releases.map((entry) => entry.release).sort(), ['1.4', '1.5'])
  // The field lookup gives the same field as scanning the names in order: exact name, else the part after a dot.
  const read = fieldReader(undefined)
  const item = { fields: { 'Custom.Approver_Name1': 'Ana', 'Other.ApproverName1': 'Bo', 'A.B.Type': 'Release Notes', Title: 'x' } }
  assert.equal(read(item, 'ApproverName1'), 'Ana', 'the first matching name wins')
  assert.equal(read(item, 'Type'), 'Release Notes', 'after any dot')
  assert.equal(read(item, 'B.Type'), 'Release Notes')
  assert.equal(read(item, 'title'), 'x')
  assert.equal(read(item, 'Missing'), undefined)
  // DP fields by name, with any prefix, the first matching field winning; DP months read once and picked per month.
  const { fieldOf } = await import('../src/dpReleases.ts')
  const { dpMonthCounts } = await import('../src/dpMilestones.ts')
  const dpItem = { id: 7, workItemType: 'Release', title: 'x', state: 'Active', fields: { 'Custom.DDTDate': '2026-10-05T00:00:00Z', 'Other.DDTDate': 'later', 'Custom.DDTStatus': 'Done', PsName: 'DoseNav', Release: '2.1.0' } }
  assert.equal(fieldOf(dpItem, 'ddtdate'), '2026-10-05T00:00:00Z')
  assert.equal(fieldOf(dpItem, 'Custom.DDTStatus'), 'Done')
  assert.equal(fieldOf(dpItem, 'Missing'), undefined)
  const dpItems = [dpItem]
  assert.equal(dpMonthCounts(dpItems, '2026-10', 'UTC').completed.length, 1)
  assert.equal(dpMonthCounts(dpItems, '2026-09', 'UTC').completed.length, 0)
  // Approval months in the viewer's time zone (one formatter per zone).
  assert.equal(approvalMonthOf('2026-10-31T23:30:00Z', 'Asia/Kolkata'), '2026-11')
  assert.equal(approvalMonthOf('2026-10-31T23:30:00Z', 'UTC'), '2026-10')
  assert.equal(approvalMonthOf('not a date', 'UTC'), undefined)
  // A release tree of 4,000 documents with many fields is read in well under a second (it took seconds before).
  const items = []; let id = 1
  for (let r = 0; r < 40; r++) { const release = id++; items.push({ id: release, workItemType: 'Release', title: `Release ${r}.0`, url: '', state: 'Active', fields: {} }); const folder = id++; items.push({ id: folder, parentId: release, workItemType: 'Folder', title: 'Reports', url: '', state: '', fields: {} })
    for (let d = 0; d < 100; d++) { const fields = { 'Custom.Type': 'Release Notes', 'Custom.ApproverName1': 'Ana', 'Custom.ApproverFunction1': 'QAQE for Software', 'Custom.ApproverApprovalDate1': `2026-${String(1 + (d % 12)).padStart(2, '0')}-0${1 + (d % 9)}T10:00:00Z` }; for (let k = 0; k < 40; k++) fields[`Custom.Field${k}`] = 'x'; items.push({ id: id++, parentId: folder, workItemType: 'Document', title: `Doc ${d}`, url: '', state: 'Approved', fields }) } }
  const started = performance.now()
  assert.equal(cpSignatures(items, undefined).signatures.length, 4000)
  assert.ok(performance.now() - started < 1500, `read in ${Math.round(performance.now() - started)} ms`)
  // A Windchill export's releases are read once and reused for every month; a document counts once per release.
  const rows = [{ Name: 'A', Location: '/Products/Monitor/Release 2.1.0', Date: '2026-10-03' }, { Name: 'B', Location: '/Products/Monitor/Release 2.1.0', Date: '2026-09-03' }]
  assert.equal(cachedWindchillReleases(rows, ['Name', 'Location', 'Date']), cachedWindchillReleases(rows, ['Name', 'Location', 'Date']))
  assert.deepEqual(cachedWindchillReleases(rows, ['Name', 'Location', 'Date']).releases.map((entry) => entry.documents.length), windchillReleases(rows, ['Name', 'Location', 'Date']).releases.map((entry) => entry.documents.length))
  assert.deepEqual(windchillSupported(rows, ['Name', 'Location', 'Date'], '2026-10'), windchillSupported([...rows], ['Name', 'Location', 'Date'], '2026-10'))
})

test('QV-104: IOCC with a tree query (FROM WorkItemLinks) is counted by the title rule as before — no Release containers, Compliance Certification and a bare “Notes” counted as before (TC-QV-94)', () => {
  const base = { assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '', state: 'Approved' }
  const doc = (id, workItemType, title, areaPath, approvalDate, parentId) => ({ ...base, key: `o/p/${id}`, id, parentId, workItemType, title, areaPath, approvalDate, url: `https://example.invalid/${id}` })
  const tree = 'SELECT [System.Id] FROM WorkItemLinks WHERE [System.Links.LinkType] = \'System.LinkTypes.Hierarchy-Forward\' MODE (Recursive)'
  const items = [
    doc(1, 'Release', 'Image Guided Systems', 'DHP\\IOCC\\ComplianceCertification'),
    doc(2, 'Document', 'Mobile Release 2.3.1 - Notes', 'DHP\\IOCC\\Core', '2026-11-03T09:00:00Z', 1),
    doc(3, 'Document', 'Gateway 1.0 Release Plan', 'DHP\\IOCC\\Gateway', '2026-11-04T09:00:00Z', 1),
    doc(4, 'Document', 'Hub 3.0 Verification Report', 'DHP\\IOCC\\ComplianceCertification', '2026-11-05T09:00:00Z', 1),
  ]
  const profiles = [{ id: 'flat', reason: 'IOCC', role: 'reference', query: 'SELECT [System.Id] FROM WorkItems' }, { id: 'tree', reason: 'IOCC', role: 'reference', query: tree }]
  assert.equal(profileForStream(defaultStreams.find((stream) => stream.rule === 'iocc'), profiles).id, 'flat', 'the first IOCC connection, a tree is not preferred')
  const source = { connectionId: 'tree', name: 'tree', role: 'reference', organization: 'o', project: 'p', query: tree, fetchedAt: '2026-11-20T08:00:00Z', items }
  const iocc = defaultStreamReleases({ azureSources: [source] }, [profiles[1]], '2026-11', 'UTC').find((stream) => stream.name === 'IOCC')
  assert.deepEqual(iocc.releases.map((entry) => `${entry.name} ${entry.release}`).sort(), ['Hub 3.0', 'Mobile 2.3.1'])
  assert.equal(iocc.supported, 3, 'Mobile, Gateway and Hub — each release once; the Release container is no release')
  assert.equal(ioccDocumentOf('Gateway Meeting Notes'), 'release-notes', 'a bare Notes is a Release Notes again')
})
