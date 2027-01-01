import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createAzureFeature, hoursChangedSince, itemChangedSince, guardAzureWrites, requestAzure, updateAzureTimeWritingEffort, updateAzureWorkItem } from '../src/azureDevOps.ts'
import { bulkEpicOn, bulkJobKey, existingFeature, presetSprint, refuseExisting } from '../src/bulkCreate.ts'
import { bulkStreamNames, withBulkEpics } from '../src/bulkEpics.ts'
import { closeBlocks, closeSelection, closeTree, defaultTicks, toggleTick } from '../src/closeList.ts'
import { setCustomStreams } from '../src/streams.ts'
import { isGoneState, isOpenState } from '../src/workStates.ts'

const config = { organization: 'org', project: 'Quality', team: 'T' }
const raw = (id, fields = {}, rev = 5) => ({ id, rev, fields: { 'System.WorkItemType': 'Task', 'System.Title': `Item ${id}`, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\S1', 'System.Parent': 2, ...fields } })
function fake(items) {
  const world = new Map(items.map((item) => [item.id, item])), calls = []
  return { world, calls, writes: () => calls.filter((call) => call.operation.startsWith('update')), transport: async (request) => {
    calls.push(request)
    if (request.operation === 'items') return { value: request.ids.map((id) => world.get(id)).filter(Boolean) }
    if (request.operation === 'query') { const title = /\[System\.Title\] = '((?:[^']|'')*)'/.exec(request.query)[1].replaceAll("''", "'"), parent = Number(/\[System\.Parent\] = (\d+)/.exec(request.query)[1]); return { workItems: [...world.values()].filter((item) => item.fields['System.Parent'] === parent && item.fields['System.Title'] === title).map(({ id }) => ({ id })) } }
    const item = world.get(request.workItemId)
    if (request.state) item.fields['System.State'] = request.state
    if (request.iterationPath) item.fields['System.IterationPath'] = request.iterationPath
    if (request.planHours != null) item.fields['Microsoft.VSTS.Scheduling.OriginalEstimate'] = request.planHours
    if (request.actualHours != null) item.fields['Microsoft.VSTS.Scheduling.CompletedWork'] = request.actualHours
    item.rev += 1
    return item
  } }
}
const seen = { state: 'Active', iterationPath: 'Quality\\S1', parentId: 2 }

test('ATM-36: a State or Sprint write carries the revision read, and is refused when the item is no longer as seen (TC-ATM-29)', async () => {
  const same = fake([raw(7)])
  assert.equal((await updateAzureWorkItem(config, 'p', 7, { state: 'Closed' }, same.transport, seen)).state, 'Closed')
  assert.deepEqual(same.writes().map((call) => call.rev), [5])
  // Someone else changed the State: refused, and the message names the State now.
  const other = fake([raw(7, { 'System.State': 'Resolved' })])
  await assert.rejects(updateAzureWorkItem(config, 'p', 7, { state: 'Closed' }, other.transport, seen), /#7 was changed in Azure DevOps meanwhile \(now Resolved\)\. Nothing was saved/)
  assert.deepEqual(other.writes(), [])
  // Someone else already set the State wanted: nothing to write, the item is returned.
  const done = fake([raw(7, { 'System.State': 'Closed' })])
  assert.equal((await updateAzureWorkItem(config, 'p', 7, { state: 'Closed' }, done.transport, seen)).state, 'Closed')
  assert.deepEqual(done.writes(), [])
  // A move: closed meanwhile, moved meanwhile, another parent meanwhile.
  for (const [fields, text] of [[{ 'System.State': 'Closed' }, /now Closed/], [{ 'System.IterationPath': 'Quality\\S9' }, /now in Quality\\S9/], [{ 'System.Parent': 3 }, /now under #3/]]) {
    const moved = fake([raw(7, fields)])
    await assert.rejects(updateAzureWorkItem(config, 'p', 7, { iterationPath: 'Quality\\S2' }, moved.transport, seen), text)
    assert.deepEqual(moved.writes(), [])
  }
  assert.equal(itemChangedSince(seen, { ...seen, state: 'On Hold' }, { iterationPath: 'Quality\\S2' }), '', 'a move does not mind another open State')
  // The item cannot be read: nothing is written.
  const gone = fake([])
  await assert.rejects(updateAzureWorkItem(config, 'p', 7, { state: 'Closed' }, gone.transport), /could not be read\. Nothing was changed/)
})

test('ATM-36: hours are refused when the ones on the Task are no longer those seen, and on a closed or removed Task (TC-ATM-29)', async () => {
  const task = (fields, rev) => raw(14, { 'System.Title': 'November 2026 | DP | Core', 'Microsoft.VSTS.Scheduling.CompletedWork': 4, ...fields }, rev)
  const rules = undefined
  const other = fake([task({ 'Microsoft.VSTS.Scheduling.CompletedWork': 20 })])
  await assert.rejects(updateAzureTimeWritingEffort(config, 'p', 14, undefined, 6, false, other.transport, rules, { completedWork: 4 }), /now 20 h Completed Work/)
  assert.deepEqual(other.writes(), [])
  for (const state of ['Closed', 'Removed', 'Cut']) {
    const closed = fake([task({ 'System.State': state })])
    await assert.rejects(updateAzureTimeWritingEffort(config, 'p', 14, undefined, 6, false, closed.transport), new RegExp(`#14 is ${state}: its hours are read-only`))
    assert.deepEqual(closed.writes(), [])
  }
  assert.equal(hoursChangedSince({ completedWork: 4 }, { completedWork: 6 }, { actual: 6 }), '', 'already the new value')
  assert.equal(hoursChangedSince({ originalEstimate: 8 }, { originalEstimate: 9 }, { actual: 6 }), '', 'a field that is not changed does not matter')
  assert.equal(hoursChangedSince({}, { completedWork: 0 }, { actual: 6 }), '', 'empty is 0')
  assert.equal(hoursChangedSince({}, { originalEstimate: 9 }, { plan: 6 }), '9 h Original Estimate')
})

test('ATM-36: the web app and the desktop app test the revision first, refuse a write without one, and say so on 412 (TC-ATM-29)', async () => {
  const { azureTimeWritingEffortRequest, azureWorkItemUpdateRequest } = createRequire(import.meta.url)('../electron/azure-devops.cjs')
  const state = { ...config, pat: 'p', operation: 'update-work-item', workItemId: 7, state: 'Closed' }, hours = { ...config, pat: 'p', operation: 'update-time-writing-effort', workItemId: 7, actualHours: 3 }
  for (const [build, request] of [[azureWorkItemUpdateRequest, state], [azureTimeWritingEffortRequest, hours]]) {
    assert.deepEqual(JSON.parse(build({ ...request, rev: 5 }).options.body)[0], { op: 'test', path: '/rev', value: 5 })
    for (const rev of [undefined, 0, -1, 1.5, '5']) assert.throws(() => build({ ...request, rev }), /revision of the work item is not known/)
  }
  const sent = [], original = globalThis.fetch
  guardAzureWrites(() => true)
  globalThis.window = {}
  globalThis.fetch = async (_url, options) => { sent.push(JSON.parse(options.body)); return new Response('{}', { status: 412 }) }
  try {
    for (const request of [state, hours]) {
      await assert.rejects(requestAzure(request), /revision of the work item is not known/)
      await assert.rejects(requestAzure({ ...request, rev: 5 }), /#7 was changed in Azure DevOps meanwhile\. Nothing was saved/)
    }
  } finally { guardAzureWrites(() => false); delete globalThis.window; globalThis.fetch = original }
  assert.deepEqual(sent.map((patch) => patch[0]), [{ op: 'test', path: '/rev', value: 5 }, { op: 'test', path: '/rev', value: 5 }])
})

test('ATM-36: every page and job passes the item it showed to the write (TC-ATM-29)', () => {
  for (const file of ['closeChain.ts', 'closeList.ts', 'piReviewMove.ts', 'dpMilestoneSprintsJob.ts', 'components/MoveTimeWritingItems.tsx', 'components/WorkItemEditor.tsx', 'pages/SprintCheckPage.tsx', 'pages/MyWorkPage.tsx']) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
    const calls = [...source.matchAll(/await (?:write|updateAzureWorkItem|move)\((?:input\.)?config, [^\n]*?\{ (?:state|iterationPath)[^}]*\}([^)]*)\)/g)]
    assert.ok(calls.length, `${file} writes`)
    for (const call of calls) assert.match(call[1], /^, undefined, \w+/, `${file}: ${call[0]}`)
  }
})

test('ATM-36: Removed and Cut are never open, on every page (TC-ATM-29)', () => {
  for (const state of ['Closed', 'removed', ' Cut ', 'Done']) assert.equal(isOpenState(state), false, state)
  for (const state of ['New', 'Active', 'On Hold']) assert.equal(isOpenState(state), true, state)
  assert.deepEqual([isGoneState('Cut'), isGoneState('Removed'), isGoneState('Closed')], [true, true, false])
})

test('BKL-39: an item whose State cannot be closed from here cannot be ticked, nor anything above it (TC-BKL-28)', () => {
  const item = (id, workItemType, parentId, state = 'Active') => ({ key: `o/q/${id}`, id, workItemType, title: `T${id}`, state, parentId, areaPath: 'Q', iterationPath: 'Q', tags: '', url: '', assignedTo: 'Ana', assignedToEmail: 'ana@x.com' })
  const items = [item(10, 'Feature'), item(11, 'User Story', 10, 'On Hold'), item(12, 'User Story', 10)]
  const rows = closeTree(items, items[0], { email: 'ana@x.com', name: 'Ana' })
  const blocked = closeBlocks(rows)
  assert.deepEqual([...blocked.keys()].sort(), [10, 11])
  assert.match(blocked.get(11), /cannot be closed from here \(On Hold\)/)
  assert.match(blocked.get(10), /stays open: #11 below it/)
  assert.deepEqual([...defaultTicks(rows, 10)], [12])
  const all = toggleTick(rows, defaultTicks(rows), 10, true)
  assert.deepEqual([...all], [12], 'the Feature cannot be ticked')
  assert.deepEqual(closeSelection(rows, new Set([10, 11, 12])).items.map((entry) => entry.id), [12], 'and is never closed')
})

test('DPF-04: the bulk pop-ups share the Epic check, the Sprint preset and one job per Epic (TC-DPF-20)', () => {
  const epic = (id, state) => ({ id, workItemType: 'Epic', state })
  const board = [epic(1, 'Active'), epic(2, 'Removed'), epic(3, 'Cut')]
  assert.equal(bulkEpicOn(board, 1, 'DP').problem, '')
  assert.match(bulkEpicOn(board, 2, 'DP').problem, /Epic #2 is Removed/)
  assert.match(bulkEpicOn(board, 3, 'IOCC').problem, /Epic #3 is Cut/)
  assert.match(bulkEpicOn(board, 9, 'DP').problem, /not on the loaded QMS-0025 board/)
  assert.ok(bulkEpicOn(board, 0, 'Content').problem)
  const pair = (path, between) => ({ pi: { name: 'PI', path: 'PI' }, sprint: { name: path, path }, ...(between ? { between } : {}) })
  assert.equal(presetSprint([]), '')
  assert.equal(presetSprint([pair('A')]), 'A')
  assert.equal(presetSprint([pair('A', true), pair('B')]), 'A', 'between Sprints: the last ended one')
  assert.equal(presetSprint([pair('A'), pair('B')]), '', 'two open Sprints: the person chooses')
  assert.equal(bulkJobKey(5), bulkJobKey(5))
  for (const file of ['DpBulkCreate', 'IoccBulkCreate', 'ContentBulkCreate']) {
    const source = readFileSync(new URL(`../src/components/${file}.tsx`, import.meta.url), 'utf8')
    for (const part of ['bulkEpicOn(azure.items', 'runInBackground(bulkJobKey(epic.id)', 'await refuseExisting(config, token, epic.id, line.title)', "'Choose the PI / Sprint.'"]) assert.ok(source.includes(part), `${file}: ${part}`)
    assert.ok(source.indexOf('refuseExisting(config') < source.search(/await (?:createAzureFeature|createFeature\w*)\(/), `${file}: checked before it creates`)
  }
})

test('DPF-04: a Feature with the same title under the Epic is found in Azure DevOps and not made twice (TC-DPF-20)', async () => {
  const feature = (id, title, state = 'New', parent = 5) => raw(id, { 'System.WorkItemType': 'Feature', 'System.Title': title, 'System.State': state, 'System.Parent': parent })
  const { transport, calls } = fake([feature(20, "DP | O'Neil | 5.2", 'Removed'), feature(21, "DP | O'Neil | 5.2"), feature(22, 'DP | Core | 5.2', 'Cut'), feature(23, 'DP | Core | 6', 'New', 6)])
  assert.equal((await existingFeature(config, 'p', 5, " DP | O'Neil | 5.2 ", transport)).id, 21)
  assert.match(calls[0].query, /\[System\.Title\] = 'DP \| O''Neil \| 5\.2'/, 'a quote in the title is escaped')
  assert.equal(await existingFeature(config, 'p', 5, 'DP | Core | 5.2', transport), undefined, 'a Cut one does not count')
  assert.equal(await existingFeature(config, 'p', 5, 'DP | Core | 6', transport), undefined, 'one under another Epic does not count')
  await assert.rejects(refuseExisting(config, 'p', 5, "DP | O'Neil | 5.2", transport), /Feature #21 with this title is already under Epic #5\. Not created again/)
  await assert.rejects(existingFeature(config, 'p', 5, 'x', async () => ({})), /Could not check for an existing Feature\. Nothing was created/)
})

test('DPF-04: no Feature is created under a Removed or Cut Epic (TC-DPF-20)', async () => {
  for (const state of ['Removed', 'Cut']) {
    const { transport, calls } = fake([raw(5, { 'System.WorkItemType': 'Epic', 'System.State': state, 'System.TeamProject': 'Quality' })])
    await assert.rejects(createAzureFeature(config, 'p', { parentId: 5, title: 'F', description: 'Feature DoD: x', acceptanceCriteria: '', areaPath: 'Quality', iterationPath: 'Quality\\S1', assignedTo: 'ana@x.com' }, transport), new RegExp(`Epic #5 is ${state}`))
    assert.ok(calls.every((call) => !call.operation.startsWith('create')))
  }
})

test('STR-04, QV-57: a stream like Interoperability or Content has its own bulk Epic; bulk Epics are always searched for a match (TC-STR-25)', () => {
  setCustomStreams([{ name: 'Labs', rule: 'iocc', fuzzy: false }, { name: 'Papers', rule: 'title', fuzzy: false }])
  try { assert.deepEqual(bulkStreamNames(), ['DP', 'IOCC', 'Content', 'Labs', 'Papers']) } finally { setCustomStreams([]) }
  assert.deepEqual(withBulkEpics([1, 2], 'DP', { DP: 9 }, { DP: 2 }), [1, 2, 9])
  assert.deepEqual(withBulkEpics([], 'DP', { DP: 9 }, {}), [], 'no choice stays the whole board')
  assert.deepEqual(withBulkEpics([1], 'constructor', {}, {}), [1])
  const release = readFileSync(new URL('../src/components/ReleaseView.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(release, /useBulkEpic\('(?:IOCC|Content)'\)/)
})
