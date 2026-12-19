import test from 'node:test'
import assert from 'node:assert/strict'
import { releaseQueryWhere, pagedReleaseQuery, fetchReleaseSource, releaseRegister, normalizeReleaseSourceSettings, similarity } from '../src/releaseSource.ts'
import { releaseFromPath, releaseOf } from '../src/releasePath.ts'

const config = { organization: 'org', project: 'DHFI', team: '' }
const doc = (id, areaPath, extra = {}) => ({ key: `org/dhfi/${id}`, id, title: `Doc ${id}`, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath, iterationPath: '', tags: '', url: '', organization: 'org', project: 'DHFI', syncedAt: '', ...extra })

test('a pasted saved query is reduced to its WHERE clause and paged by ID', () => {
  const where = releaseQueryWhere("SELECT [System.Id], [System.Title]\nFROM WorkItems\nWHERE [System.TeamProject] = @project AND [System.State] = 'Approved'\nORDER BY [System.ChangedDate] DESC")
  assert.equal(where, "[System.TeamProject] = @project AND [System.State] = 'Approved'")
  assert.match(pagedReleaseQuery(where, 0), /^SELECT \[System\.Id\] FROM WorkItems WHERE \(.*\) AND \[System\.Id\] > 0 ORDER BY \[System\.Id\] ASC$/)
  assert.throws(() => releaseQueryWhere('SELECT [System.Id] FROM WorkItemLinks WHERE 1=1'), /FROM WorkItems WHERE … \(flat list\)/, 'a tree / links query has its own path')
  assert.throws(() => releaseQueryWhere("SELECT [System.Id] FROM WorkItems WHERE [System.Id] > 0 ASOF '2026-01-01'"), /ASOF/)
})
test('fetchReleaseSource pages the query, reads items in batches and keeps the query text', async () => {
  const calls = []
  const transport = async (request) => {
    calls.push(request)
    assert.equal(request.team, 'DHFI', 'team falls back to the project for the proxy')
    if (request.operation === 'query') { const after = Number(/> (\d+) ORDER/.exec(request.query)[1]); return { workItems: after === 0 ? [{ id: 5 }, { id: 9 }] : [] } }
    if (request.operation === 'items') return { value: request.ids.map((id) => ({ id, fields: { 'System.Title': `Doc ${id}`, 'System.WorkItemType': 'Document', 'System.State': 'Approved', 'System.AreaPath': `DHFI\\Stream A\\Rel${id}` } })) }
    throw new Error(`unexpected ${request.operation}`)
  }
  const snapshot = await fetchReleaseSource(config, 'pat', "SELECT [System.Id] FROM WorkItems WHERE [System.State] = 'Approved'", transport)
  assert.equal(snapshot.items.length, 2); assert.equal(snapshot.project, 'DHFI'); assert.match(snapshot.query, /Approved/)
  assert.equal(snapshot.items[0].areaPath, 'DHFI\\Stream A\\Rel5'); assert.equal(snapshot.items[0].key, 'org/dhfi/5')
  assert.deepEqual(calls.map((call) => call.operation), ['query', 'items', 'query'])
  await assert.rejects(fetchReleaseSource(config, '', 'SELECT [System.Id] FROM WorkItems WHERE 1=1', transport), /PAT/)
})
test('name and release are read from a "Release x.y.z" path segment, release from the Iteration Path with the name from the Area Path, else the Area Path', () => {
  assert.deepEqual(releaseFromPath('DHP\\DoseNav\\Release 2.1.0'), { name: 'DoseNav', release: '2.1.0' })
  assert.deepEqual(releaseFromPath('DHP\\DoseNav\\Release 2.1.0\\Sprint 4'), { name: 'DoseNav', release: '2.1.0' })
  assert.deepEqual(releaseFromPath('DHP\\Clinical Library\\release v7.0'), { name: 'Clinical Library', release: '7.0' })
  assert.deepEqual(releaseFromPath('DHP\\Release 3'), { name: 'DHP', release: '3' })
  assert.equal(releaseFromPath('DHP\\DoseNav\\Sprint 4'), undefined)
  assert.equal(releaseFromPath('Release 1.0'), undefined, 'a release segment needs a name above it')
  assert.equal(releaseFromPath(''), undefined)
  // Release in the Iteration Path: release from it, name from the Area Path.
  assert.deepEqual(releaseOf({ areaPath: 'DHP\\Dose Planning', iterationPath: 'DHP\\Release 2.1.0\\Sprint 4' }), { name: 'Dose Planning', release: '2.1.0' })
  assert.deepEqual(releaseOf({ areaPath: 'DHP\\Team A', iterationPath: 'DHP\\DoseNav\\Release 2.2\\Sprint 1' }), { name: 'Team A', release: '2.2' })
  assert.deepEqual(releaseOf({ areaPath: 'DHP\\DoseNav\\Release 2.1.0', iterationPath: 'DHP\\Other\\Release 9.9' }), { name: 'DoseNav', release: '9.9' }, 'the Iteration Path gives the release')
  assert.deepEqual(releaseOf({ areaPath: 'DHP', iterationPath: 'DHP\\DoseNav\\Release 2.2' }), { name: 'DoseNav', release: '2.2' }, 'project-only Area Path: name from the Iteration Path')
  // No release in the Iteration Path: the Area Path alone, as before.
  assert.deepEqual(releaseOf({ areaPath: 'DHP\\DoseNav\\Release 2.1.0', iterationPath: 'DHP\\Sprint 4' }), { name: 'DoseNav', release: '2.1.0' })
  assert.equal(releaseOf({ areaPath: 'DHP\\DoseNav', iterationPath: 'DHP\\Sprint 4' }), undefined)
  assert.deepEqual(normalizeReleaseSourceSettings({ streamSegment: 2, releasePattern: 'x', approvalDateField: 'Custom.Approved' }), { approvalDateField: 'Custom.Approved' })
  assert.deepEqual(normalizeReleaseSourceSettings(undefined), {})
})
test('the register is one flat list of name + release, counts documents and cross-checks the time-writing backlog', () => {
  const source = [doc(1, 'DHFI\\DoseNav\\Release 2.1'), doc(2, 'DHFI\\DoseNav\\Release 2.1'), doc(3, 'DHFI\\DoseNav\\Release 2.10'), doc(4, 'DHFI\\Team', { iterationPath: 'DHFI\\Viewer\\Release 1.0\\Sprint 2' }), doc(5, 'DHFI\\Misc')]
  const backlog = [doc(100, 'X', { project: 'Quality', workItemType: 'Feature', title: 'DP | DoseNav | v2.1' }), doc(101, 'X', { project: 'Quality', workItemType: 'Task', title: 'October 2026 | DoseNav 2.10', state: 'Removed' })]
  const register = releaseRegister(source, backlog)
  assert.deepEqual(register.map((entry) => [entry.name, entry.release, entry.documents]), [['DoseNav', '2.10', 1], ['DoseNav', '2.1', 2], ['Team', '1.0', 1]])
  const r21 = register.find((entry) => entry.release === '2.1')
  assert.equal(r21.tracked, true); assert.equal(r21.trackedBy[0].id, 100)
  assert.equal(register.find((entry) => entry.release === '2.10').tracked, false, 'v2.1 does not track 2.10, and removed items do not count')
  assert.equal('stream' in register[0], false, 'no stream grouping')
  assert.deepEqual(releaseRegister(undefined, backlog), [])
})

import { saveAzureConnectionProfile, listAzureConnectionProfiles, loadAzureConnectionProfile } from '../src/azureCredentials.ts'
test('a release-source configuration keeps its role and needs no creator email', () => {
  const store = new Map(); const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }
  saveAzureConnectionProfile({ id: 'dhfi', url: 'https://dev.azure.com/org/DHFI', reason: 'DHFI releases', role: 'release-source', token: 'pat' }, storage)
  saveAzureConnectionProfile({ id: 'rw', url: 'https://dev.azure.com/org/Quality', reason: 'Time writing', creatorEmail: 'a@b.co', token: 'pat2' }, storage)
  assert.deepEqual(listAzureConnectionProfiles(storage).map((profile) => [profile.id, profile.role]), [['dhfi', 'release-source'], ['rw', 'time-tracking']])
  assert.equal(loadAzureConnectionProfile('dhfi', storage).role, 'release-source')
  assert.throws(() => saveAzureConnectionProfile({ id: 'x', url: 'https://dev.azure.com/org/P', reason: 'r', role: 'admin', token: 't' }, storage))
})

import { approvalDateFrom, completedReleases, approvalMonthOf } from '../src/releaseSource.ts'
test('Author Approval Date is read from the configured field or any approval-date field', () => {
  assert.equal(approvalDateFrom({ 'Custom.AuthorApprovalDate': '2026-10-09T10:00:00Z', 'System.CreatedDate': '2026-01-01T00:00:00Z' }), '2026-10-09T10:00:00Z')
  assert.equal(approvalDateFrom({ 'Custom.DateOfApproval': '2026-10-09T10:00:00Z' }), '2026-10-09T10:00:00Z')
  assert.equal(approvalDateFrom({ 'Custom.Other': '2026-10-09T10:00:00Z' }), undefined)
  assert.equal(approvalDateFrom({ 'Custom.Other': '2026-10-09T10:00:00Z' }, { approvalDateField: 'Custom.Other' }), '2026-10-09T10:00:00Z')
  assert.equal(approvalDateFrom({ 'Custom.AuthorApprovalDate': 'not a date' }), undefined)
  assert.equal(approvalMonthOf('2026-10-31T20:00:00Z'), '2026-10', 'approval month is bucketed in UTC for every viewer (NAV-51)')
  assert.equal(approvalMonthOf('2026-10-31T20:00:00Z', 'Asia/Kolkata'), '2026-11', 'the zone parameter is a test hook only')
  assert.equal(approvalMonthOf('2026-10-31T20:00:00Z', 'America/New_York'), '2026-10')
  assert.equal(approvalMonthOf('2026-11-01', 'America/New_York'), '2026-11', 'a plain date keeps its own month, never a day earlier')
})
test('completed releases are those approved in the selected month', () => {
  const source = [doc(1, 'DHFI\\Dose Planning\\Release 4.2', { title: 'Design Review Approval', approvalDate: '2026-10-12T09:00:00Z' }), doc(2, 'DHFI\\Dose Planning\\Release 4.2', { title: 'Verification Summary', approvalDate: '2026-10-20T09:00:00Z' }), doc(3, 'DHFI\\Care Pathways\\Release 3.1', { approvalDate: '2026-09-12T09:00:00Z' }), doc(4, 'DHFI\\Clinical Library\\Release 7.0', { title: 'No approval yet' })]
  const register = releaseRegister(source, [doc(100, 'X', { project: 'Quality', workItemType: 'Feature', title: 'DP | Dose Planning | v4.2' })])
  assert.deepEqual(completedReleases(register, '2026-10').map((release) => [release.name, release.release, release.approvalDate, release.tracked]), [['Dose Planning', '4.2', '2026-10-20T09:00:00Z', true]])
  assert.deepEqual(completedReleases(register, '2026-09').map((release) => release.release), ['3.1'])
  assert.equal(register.find((release) => release.name === 'Clinical Library').approvalMonth, undefined)
})

test('planned and booked hours per release come from the Time Writing Tasks under the tracking Features, each counted once', () => {
  const source = [doc(1, 'DHFI\\DoseNav\\Release 2.1'), doc(2, 'DHFI\\Viewer\\Release 1.0')]
  const backlog = [
    doc(100, 'X', { workItemType: 'Feature', title: 'DP | DoseNav | v2.1' }),
    doc(110, 'X', { workItemType: 'User Story', title: 'DP | DoseNav | v2.1 - Time Writing', parentId: 100 }),
    doc(111, 'X', { workItemType: 'Task', title: 'September 2026 | DoseNav 2.1', parentId: 110, originalEstimate: 10, completedWork: 8 }),
    doc(112, 'X', { workItemType: 'Task', title: 'October 2026 | DoseNav 2.1', parentId: 110, originalEstimate: 6, completedWork: 9 }),
    doc(113, 'X', { workItemType: 'Task', title: 'Review comments', parentId: 100, originalEstimate: 50, completedWork: 50 }),
    doc(114, 'X', { workItemType: 'Task', title: 'November 2026 | DoseNav 2.1', parentId: 110, originalEstimate: 4, completedWork: -1, state: 'Removed' }),
  ]
  const register = releaseRegister(source, backlog)
  const r21 = register.find((entry) => entry.release === '2.1')
  assert.deepEqual(r21.features.map((feature) => feature.id), [100], 'the tracking Feature, once, even though its tasks also name the release')
  assert.deepEqual([r21.planned, r21.booked, r21.hourTasks], [16, 17, 2], 'two month tasks; not the plain task, not the removed one; the tracking Task 111 is not counted twice')
  assert.deepEqual([register.find((entry) => entry.name === 'Viewer').hourTasks, register.find((entry) => entry.name === 'Viewer').planned], [0, 0])
})

import { viewMonthOf } from '../src/releaseSource.ts'
test('ADS month filter: approval date (UTC, NAV-51), else any approval-date field, else Changed Date', () => {
  assert.equal(viewMonthOf({ approvalDate: '2026-09-30T20:00:00Z', changedDate: '2026-10-05T00:00:00Z' }), '2026-09', 'late 30 Sep UTC is September for every viewer')
  assert.equal(viewMonthOf({ approvalDate: '2026-09-30T20:00:00Z', changedDate: '2026-10-05T00:00:00Z' }, 'Asia/Kolkata'), '2026-10', 'the zone parameter (tests only) still works')
  assert.equal(viewMonthOf({ approvalDate: '2026-09-30T20:00:00Z' }, 'America/New_York'), '2026-09')
  assert.equal(viewMonthOf({ fields: { 'Custom.AuthorApprovalDate': '2026-08-12T00:00:00Z' }, changedDate: '2026-10-05T00:00:00Z' }), '2026-08')
  assert.equal(viewMonthOf({ changedDate: '2026-10-05T00:00:00Z' }), '2026-10')
  assert.equal(viewMonthOf({}), undefined)
})

import { tracksRelease, releaseFeatureTitle } from '../src/releaseSource.ts'
test('tracking is an exact match of name and release segments in a Feature title', () => {
  assert.equal(tracksRelease('DP | Dose Planning | v1.1.0.1', 'Dose Planning', '1.1.0.1'), true)
  assert.equal(tracksRelease('DP | Dose Planning | v1.1.0.1', 'Dose Planning', '1.1.0.2'), false)
  assert.equal(tracksRelease('DP | Dose Planning | Release 1.1.0.2', 'Dose Planning', '1.1.0.2'), true)
  assert.equal(tracksRelease('DP | Dose Planning | v1.1.0', 'Dose Planning', '1.1.0.1'), false)
  assert.equal(tracksRelease('Art-A, Dose Planning, v.1.1.0.1', 'Dose Planning', '1.1.0.1'), true, 'any order and format, extra words allowed, "v." prefix')
  assert.equal(tracksRelease('v.1.1.0.1 - Art-A - Dose Planning', 'Dose Planning', '1.1.0.1'), true)
  assert.equal(tracksRelease('Dose Planning Release 1.1.0.1', 'Dose Planning', '1.1.0.1'), true)
  assert.equal(tracksRelease('Art-A Dose Planning 1.1.0.1', 'Dose Planning', '1.1.0.1'), true, 'the v is optional')
  assert.equal(tracksRelease('Art-A, Dose Planning, v.1.1.0.1', 'Dose Planning', '1.1.0.2'), false, 'the version must be exact')
  assert.equal(tracksRelease('Dose Planning v1.1.0.10', 'Dose Planning', '1.1.0.1'), false)
  assert.equal(tracksRelease('Dose Planning v11.1.0.1', 'Dose Planning', '1.1.0.1'), false)
  assert.equal(tracksRelease('DosePlanning v1.1.0.1', 'Dose Planning', '1.1.0.1'), false, 'the name as whole words')
  assert.equal(tracksRelease(releaseFeatureTitle('DP', 'Dose Planning', '1.1.0.2'), 'Dose Planning', '1.1.0.2'), true, 'a Feature the app creates maps back')
  const source = [doc(1, 'DHFI\\Dose Planning\\Release 1.1.0.1'), doc(2, 'DHFI\\Dose Planning\\Release 1.1.0.2')]
  const backlog = [
    doc(100, 'X', { workItemType: 'Feature', title: 'DP | Dose Planning | v1.1.0.1' }),
    doc(101, 'X', { workItemType: 'User Story', title: 'Dose Planning 1.1.0.2 - Time Writing', parentId: 100 }),
  ]
  const register = releaseRegister(source, backlog)
  assert.deepEqual(register.map((entry) => [entry.release, entry.features.map((feature) => feature.id)]), [['1.1.0.2', []], ['1.1.0.1', [100]]], 'a story naming 1.1.0.2 under the 1.1.0.1 Feature no longer maps 1.1.0.2 to it')
  const lite = releaseRegister([doc(3, 'DHFI\\Dose Planning\\Release 2.0'), doc(4, 'DHFI\\Dose Planning Lite\\Release 2.0')], [doc(200, 'X', { workItemType: 'Feature', title: 'Art-A, Dose Planning Lite, v.2.0' }), doc(201, 'X', { workItemType: 'Feature', title: 'Art-A, Dose Planning, v.2.0' })])
  assert.deepEqual(lite.map((entry) => [entry.name, entry.features.map((feature) => feature.id)]), [['Dose Planning', [201]], ['Dose Planning Lite', [200]]], 'a Feature goes to the release with the longest name it matches')
})

import { normalizeVersion } from '../src/releaseSource.ts'
test('versions equal up to trailing zero parts, for matching and for grouping', () => {
  assert.deepEqual(['3', '3.0.0.0', 'v3.0', '3.1.0.0', '3.1.1.0', '1.0-beta'].map(normalizeVersion), ['3', '3', '3', '3.1', '3.1.1', '1.0-beta'])
  assert.equal(tracksRelease('Art-A, Dose Planning, v.3', 'Dose Planning', '3.0.0.0'), true)
  assert.equal(tracksRelease('Dose Planning 3.1.0.0', 'Dose Planning', '3.1'), true)
  assert.equal(tracksRelease('Dose Planning v3.1.1', 'Dose Planning', '3.1.1.0'), true)
  assert.equal(tracksRelease('Dose Planning v3.1.1', 'Dose Planning', '3.1'), false, 'a different version is still different')
  assert.equal(tracksRelease('Dose Planning v3.10', 'Dose Planning', '3.1'), false)
  const register = releaseRegister([doc(1, 'DHFI\\Dose Planning\\Release 3.1'), doc(2, 'DHFI\\Dose Planning\\Release 3.1.0.0')], [doc(9, 'X', { workItemType: 'Feature', title: 'Art-A Dose Planning 3.1.0' })])
  assert.deepEqual(register.map((entry) => [entry.release, entry.documents, entry.features.map((feature) => feature.id)]), [['3.1', 2, [9]]], '3.1 and 3.1.0.0 are one release')
})

test('Create Feature title from a release: "Stream | Name | Release" without a "v", mapping back to the release (BKL-24)', async () => {
  const { releaseFeatureTitle, tracksRelease } = await import('../src/releaseSource.ts')
  assert.equal(releaseFeatureTitle('DP', 'RSGMS', '3.0.0.2'), 'DP | RSGMS | 3.0.0.2')
  assert.equal(tracksRelease('DP | RSGMS | v3.0.0.2', 'RSGMS', '3.0.0.2'), true, 'a Feature made earlier with "v" still maps back')
  assert.equal(tracksRelease(releaseFeatureTitle('DP', 'RSGMS', '3.0.0.2'), 'RSGMS', '3.0.0.2'), true, 'still maps back to the release')
  assert.equal(releaseFeatureTitle('DP', 'RSGMS', ''), 'DP | RSGMS', 'no version, no v')
})

test('tree and direct-links queries (FROM WorkItemLinks … MODE): every item on either end of a link, each once (TC-CON-46)', async () => {
  const { isLinkQuery, linkQueryText, checkWorkItemQuery, runWorkItemQuery } = await import('../src/releaseSource.ts')
  const { queryLayout } = await import('../src/queryView.ts')
  const tree = "SELECT [System.Id], [System.Title], [System.State]\nFROM WorkItemLinks\nWHERE ([Source].[System.TeamProject] = @project AND [Source].[System.WorkItemType] = 'Release')\n AND ([System.Links.LinkType] = 'System.LinkTypes.Hierarchy-Forward')\n AND ([Target].[System.WorkItemType] = 'Document')\nORDER BY [System.Id]\nMODE (Recursive)"
  assert.ok(isLinkQuery(tree)); assert.ok(!isLinkQuery("SELECT [System.Id] FROM WorkItems WHERE [System.State] = 'Approved'"))
  assert.match(linkQueryText(tree), /^SELECT \[System\.Id\] FROM WorkItemLinks WHERE \(\[Source\].*MODE \(Recursive\)$/, 'sent as written, with SELECT [System.Id]')
  assert.doesNotThrow(() => checkWorkItemQuery(tree))
  assert.doesNotThrow(() => checkWorkItemQuery("SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.Id] > 0 MODE (MustContain)"), 'a direct-links query')
  assert.throws(() => checkWorkItemQuery("SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.Id] > 0 ASOF '2026-01-01' MODE (Recursive)"), /ASOF/)
  assert.throws(() => checkWorkItemQuery("SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.Id] > 0 MODE (Drop)"), /MODE/)
  assert.throws(() => checkWorkItemQuery('SELECT [System.Id] FROM Teams WHERE 1=1'), /FROM WorkItemLinks/)
  assert.deepEqual(queryLayout(tree), { columns: ['System.Id', 'System.Title', 'System.State'], orderBy: [{ ref: 'System.Id', desc: false }], unresolved: [] }, 'columns and order read from a tree query; MODE is not part of the order')
  const calls = []
  const transport = async (request) => {
    calls.push(request)
    if (request.operation === 'query') return { workItemRelations: [{ rel: null, source: null, target: { id: 5 } }, { rel: 'System.LinkTypes.Hierarchy-Forward', source: { id: 5 }, target: { id: 7 } }, { rel: 'System.LinkTypes.Hierarchy-Forward', source: { id: 5 }, target: { id: 6 } }, { rel: null, source: null, target: { id: 9 } }] }
    return { value: request.ids.map((id) => ({ id, fields: { 'System.Title': `Item ${id}`, 'System.WorkItemType': id === 5 || id === 9 ? 'Release' : 'Document', 'System.State': 'Approved' } })) }
  }
  const items = await runWorkItemQuery({ organization: 'o', project: 'p' }, 'pat', tree, transport)
  assert.deepEqual(items.map((item) => [item.id, item.workItemType]), [[5, 'Release'], [7, 'Document'], [6, 'Document'], [9, 'Release']], 'parents before their children, each once')
  assert.equal(calls.filter((call) => call.operation === 'query').length, 1, 'one WIQL call: no ID paging for links')
  await assert.rejects(runWorkItemQuery({ organization: 'o', project: 'p' }, 'pat', tree, async () => ({ workItems: [] })), /no link list/)
  await assert.rejects(runWorkItemQuery({ organization: 'o', project: 'p' }, 'pat', tree, async () => ({ workItemRelations: Array.from({ length: 20000 }, (_, index) => ({ source: null, target: { id: index + 1 } })) })), /Narrow the query/)
})

test('QV-52: Content releases are named by the Title — one per unique Title, no name and number from the paths', async () => {
  const { releaseFor } = await import('../src/releasePath.ts')
  const { defaultStreams } = await import('../src/streams.ts')
  const { tracksRelease } = await import('../src/releaseSource.ts')
  assert.equal(defaultStreams.find((stream) => stream.name === 'Content').rule, 'title')
  const docs = [
    doc(1, 'DHFI\\Content\\Clinical Library\\Release 7.0', { title: 'Clinical Library  Oncology Update' }),
    doc(2, 'DHFI\\Content\\Clinical Library\\Release 7.0', { title: 'Clinical Library Oncology Update' }),
    doc(3, 'DHFI\\Content\\Clinical Library\\Release 7.0', { title: 'Cardiology Pathways 2026' }),
    doc(4, 'DHFI\\Content', { title: '  ' }),
  ]
  assert.deepEqual(releaseFor(docs[0], 'title'), { name: 'Clinical Library Oncology Update', release: '' }, 'the Title, spaces tidied; the path release is not used')
  assert.equal(releaseFor(docs[3], 'title'), undefined, 'no Title: no release')
  const register = releaseRegister(docs, [{ ...doc(50, 'QMS', { title: 'Content | Cardiology Pathways 2026', workItemType: 'Feature', state: 'Active' }) }], { rule: 'title' })
  assert.deepEqual(register.map((entry) => [entry.name, entry.release, entry.documents]), [['Cardiology Pathways 2026', '', 1], ['Clinical Library Oncology Update', '', 2]], 'one release per unique Title')
  assert.deepEqual(register[0].features.map((feature) => feature.id), [50], 'the Feature whose title holds the Title is attached')
  assert.equal(tracksRelease('Content | Cardiology Pathways 2026', 'Cardiology Pathways 2026', ''), true, 'a Feature whose title holds the Title tracks it')
  assert.equal(tracksRelease('Content | Cardiology', 'Cardiology Pathways 2026', ''), false)
})

import { timeWritingHours, monthReleaseCount, attachFeatures } from '../src/releaseSource.ts'
test('QV-65: the hours of a matched Feature are its Time Writing Tasks, all months, each once — as the releases matched by name (TC-QV-46)', () => {
  const backlog = [
    doc(100, 'X', { workItemType: 'Feature', title: 'DP | DoseNav | v2.1' }),
    doc(110, 'X', { workItemType: 'User Story', title: 'DP | DoseNav | v2.1 - Time Writing', parentId: 100 }),
    doc(111, 'X', { workItemType: 'Task', title: 'September 2026 | DoseNav 2.1', parentId: 110, originalEstimate: 10, completedWork: 8 }),
    doc(112, 'X', { workItemType: 'Task', title: 'October 2026 | DoseNav 2.1', parentId: 110, originalEstimate: 6, completedWork: 9 }),
    doc(113, 'X', { workItemType: 'Task', title: 'Review comments', parentId: 100, originalEstimate: 50, completedWork: 50 }),
    doc(114, 'X', { workItemType: 'Task', title: 'November 2026 | DoseNav 2.1', parentId: 110, originalEstimate: 4, completedWork: -1, state: 'Removed' }),
    doc(200, 'X', { workItemType: 'Feature', title: 'CP | Care Pathways | 3.2' }),
    doc(201, 'X', { workItemType: 'Task', title: 'October 2026 | Care Pathways', parentId: 200, originalEstimate: 3, completedWork: 4.5 }),
  ]
  const hoursOf = timeWritingHours(backlog)
  assert.deepEqual(hoursOf([100]), { planned: 16, booked: 17, hourTasks: 2 }, 'the month Tasks under its Time Writing story; not the plain Task, not the removed one')
  assert.deepEqual(hoursOf([100, 100]), { planned: 16, booked: 17, hourTasks: 2 }, 'a Feature named twice counts once')
  assert.deepEqual(hoursOf([200]), { planned: 3, booked: 4.5, hourTasks: 1 }, 'a month Task right under the Feature')
  assert.deepEqual(hoursOf([100, 200]), { planned: 19, booked: 21.5, hourTasks: 3 })
  assert.deepEqual(hoursOf([999]), { planned: 0, booked: 0, hourTasks: 0 }, 'no Feature, no hours')
  assert.deepEqual(hoursOf([]), { planned: 0, booked: 0, hourTasks: 0 })
  // The same rule as the releases matched by name (attachFeatures): the hours of IOCC, Content and Tool Validations.
  const [entry] = attachFeatures([{ key: 'DoseNav 2.1', name: 'DoseNav', release: '2.1', documents: 1, items: [], tracked: false, trackedBy: [], features: [], planned: 0, booked: 0, hourTasks: 0 }], backlog)
  assert.deepEqual([entry.planned, entry.booked, entry.hourTasks], [16, 17, 2])
})

test('QV-64: Content and Tool Validations count the releases of the month as their Releases table lists them — approved in the month, else changed in it (TC-QV-45)', () => {
  const items = [
    doc(1, 'Content', { title: 'Clinical Library 7.0', approvalDate: '2026-10-02T09:00:00Z' }),
    doc(2, 'Content', { title: 'Clinical  Library 7.0', approvalDate: '2026-10-20T09:00:00Z' }),
    doc(3, 'Content', { title: 'Order Sets 2026', changedDate: '2026-10-05T09:00:00Z' }),
    doc(4, 'Content', { title: 'Order Sets 2026', approvalDate: '2026-09-30T09:00:00Z' }),
    doc(5, 'Content', { title: 'Late approval', approvalDate: '2026-11-01T01:00:00Z', changedDate: '2026-10-30T09:00:00Z' }),
  ]
  assert.equal(monthReleaseCount(items, '2026-10', 'title'), 2, 'one per Title (spaces tidied); a changed date counts without an approval date; an approval in November does not')
  assert.equal(monthReleaseCount(items, '2026-09', 'title'), 1)
  assert.equal(monthReleaseCount(items, '2026-12', 'title'), 0)
  const tools = [
    doc(10, 'Tool Validations\\Minitab', { title: 'Minitab 21 Validation Report', approvalDate: '2026-10-03T09:00:00Z' }),
    doc(11, 'Tool Validations\\Minitab', { title: 'Minitab 21 Validation Plan', approvalDate: '2026-10-09T09:00:00Z' }),
    doc(12, 'Tool Validations\\JMP', { title: 'JMP 18 Validation Report', approvalDate: '2026-09-09T09:00:00Z' }),
  ]
  assert.equal(monthReleaseCount(tools, '2026-10', 'tool'), 1, 'one tool with two documents in the month')
  assert.equal(monthReleaseCount(tools, '2026-10', 'tool'), releaseRegister(tools.filter((item) => viewMonthOf(item) === '2026-10'), [], { rule: 'tool' }).length, 'the same list as the Releases table and Pulse Check')
})

test('PERF: similarity with counted bigrams gives the same scores', () => {
  // The Dice coefficient worked out pair by pair, as before (KB-253).
  const pairs = (text) => { const clean = text.toLowerCase().replace(/[^a-z0-9]+/g, ''); return [...clean].slice(0, -1).map((_, index) => clean.slice(index, index + 2)) }
  const dice = (a, b) => { const x = pairs(a), y = pairs(b), left = new Map(); for (const pair of y) left.set(pair, (left.get(pair) ?? 0) + 1); let both = 0; for (const pair of x) if (left.get(pair)) { both++; left.set(pair, left.get(pair) - 1) } return 2 * both / (x.length + y.length) }
  for (const [a, b] of [['Dose Planning', 'Dose Planning Lite'], ['aaaa', 'aa'], ['RS GMS Viewer', 'RSGMS'], ['abab', 'baba'], ['Sample Service', 'Art-X | Sample Service | 3.1']]) assert.equal(similarity(a, b), dice(a, b), `${a} / ${b}`)
  assert.equal(similarity('', ''), 0)
  assert.equal(similarity('A', 'a'), 1)
})

// Moved from dp-releases.test.mjs when the retired Pedestal / DHFI code was removed (STR-24): fieldOf and the fuzzy match.
const { fieldOf } = await import('../src/fieldOf.ts')
const { matchScore: fuzzyScore } = await import('../src/releaseSource.ts')
const dpRelease = (id, title, fields = {}) => ({ key: `org/dhp/${id}`, id, title, workItemType: 'Release', state: 'Active', assignedTo: '', areaPath: '', iterationPath: '', tags: '', url: '', organization: 'org', project: 'DHP', syncedAt: '', fields })

test('a field is read by name whatever the reference prefix (fieldOf)', () => {
  const item = dpRelease(1, 'x', { 'Custom.ReleaseIntent': 'Major', 'Philips.DRPEStatus': 'Done', 'PI': 3, 'Custom.Year': '' })
  assert.equal(fieldOf(item, 'ReleaseIntent'), 'Major')
  assert.equal(fieldOf(item, 'DRPEStatus'), 'Done')
  assert.equal(fieldOf(item, 'PI'), '3')
  assert.equal(fieldOf(item, 'Year'), undefined)
  assert.equal(fieldOf(item, 'Release'), undefined, 'ReleaseIntent is not Release')
})

test('the fuzzy match ignores spacing inside words and never takes another version as the same release', () => {
  assert.ok(fuzzyScore('DP | RS GMS Viewer | v3.0.0.2', 'RSGMS', '3.0.0.2') >= 95)
  assert.equal(fuzzyScore('RS-GMS 3.0.0.2 release', 'RS GMS', '3.0.0.2'), 100)
  assert.ok(fuzzyScore('DP | RSGMS | v3.0.0.1', 'RSGMS', '3.0.0.2') < 80, 'another patch version stays below the threshold')
  assert.ok(fuzzyScore('DP | Project Name | v3.0.0', 'RSGAMS', '3.0.0.2') < 50)
  assert.ok(fuzzyScore('DP | Dose Planning Lite | v2.0', 'Dose Planning', '2.0') < fuzzyScore('DP | Dose Planning | v2.0', 'Dose Planning', '2.0'), 'the plain Feature wins over the Lite one')
  assert.ok(fuzzyScore('Dose Planning | v2.1', 'Dose Planning Lite', '2.1') < 80, 'a Feature lacking a word of the name is not a match')
  assert.equal(fuzzyScore('DP | PM | v2.0', 'PM', '2.0'), 100, 'a two-letter name matches as a whole part')
})
