import test from 'node:test'
import assert from 'node:assert/strict'
import { formerTitlesFromUpdates, staleTimeWritingTitles, syncTimeWritingTitles, timeWritingStoryParts, timeWritingTitlePlan, renameAtCurrentRevision } from '../src/azureDevOps.ts'
import { checkOwnFeatureTitles, renameTimeWritingTitles, resetLoadChecks, scanTimeWritingTitles } from '../src/timeWritingTitleScan.ts'

// Synthetic data only.
const config = { organization: 'example-org', project: 'Quality', team: 'Team A' }
const pat = 'synthetic-test-token'
const task = (id, title, state = 'Active') => ({ id, title, state, workItemType: 'Task' })
const story = (id, title, tasks, state = 'Active') => ({ story: { id, title, state }, tasks })
const pairs = (list) => list.map((entry) => [entry.id, entry.title])

const raw = (id, fields, rev = 1) => ({ id, rev, fields: { 'System.TeamProject': 'Quality', 'System.State': 'Active', 'System.AreaPath': 'Quality\\A', 'System.IterationPath': 'Quality', ...fields } })
function fakeAzure(world, history = {}) {
  const calls = []
  const transport = async (request) => {
    calls.push(request.operation === 'updates' ? `updates:${request.workItemId}` : request.operation)
    if (request.operation === 'items') return { value: request.ids.map((id) => world.get(id)).filter(Boolean) }
    if (request.operation === 'query') { const parent = Number(/\[System\.Parent\] = (\d+)/.exec(request.query)[1]); return { workItems: [...world.values()].filter((entry) => entry.fields['System.Parent'] === parent).map((entry) => ({ id: entry.id })) } }
    if (request.operation === 'updates') return { value: (history[request.workItemId] ?? []).map(([oldValue, newValue]) => ({ fields: { 'System.Title': { oldValue, newValue } } })) }
    if (request.operation === 'edit-work-item') {
      const entry = world.get(request.workItemId)
      assert.equal(request.rev, entry.rev, 'each rename at the revision just read')
      assert.deepEqual(Object.keys(request.edit), ['title'], 'only the title is sent')
      entry.fields['System.Title'] = request.edit.title
      entry.rev += 1
      return {}
    }
    throw new Error(`unexpected ${request.operation}`)
  }
  return { transport, calls }
}

test('BKL-36: any separator between the old Feature title and “Time Writing” is recognised; the separator and the casing of “Time Writing” are kept (TC-BKL-25)', () => {
  const separators = [' - ', ' | ', ' _ ', '-', ' – ', ' — ', '_', ' : ', ' ']
  for (const separator of separators) {
    for (const suffix of ['Time Writing', 'time writing', 'TIME WRITING', 'Time_Writing', 'Time-Writing']) {
      const title = `Old Feature${separator}${suffix}`
      assert.deepEqual(timeWritingStoryParts(title), { name: 'Old Feature', separator, suffix }, title)
      assert.deepEqual(pairs(staleTimeWritingTitles('New Feature', [story(3, title, [task(4, 'November 2026 | Old Feature')])])),
        [[3, `New Feature${separator}${suffix}`], [4, 'November 2026 | New Feature']], `${title}: renamed with the person's separator and spelling`)
    }
  }
  // The product owner's case: a story made by hand from the template "[Title of Feature] | Time Writing".
  assert.deepEqual(pairs(staleTimeWritingTitles('DP | Core | 5.3', [story(3, 'DP | Core | 5.2 | Time Writing', [task(4, 'November 2026 | DP | Core | 5.2')])])), [[3, 'DP | Core | 5.3 | Time Writing'], [4, 'November 2026 | DP | Core | 5.3']])
  assert.equal(timeWritingStoryParts('Ana Costa | PTO'), null, 'not a Time Writing story')
  assert.equal(timeWritingStoryParts('Time Writing'), null, 'no name before it')
})

test('BKL-36: leave kinds, holidays and stories titled after something else are left alone, whatever the separator (TC-BKL-25)', () => {
  assert.deepEqual(staleTimeWritingTitles('New Feature', [story(3, 'Ana Costa | PTO', [task(4, 'November 2026 | Ana Costa | PTO')])]), [], 'a leave story')
  assert.deepEqual(staleTimeWritingTitles('New Feature', [story(3, 'Ana Costa | Time Writing', [task(4, 'November 2026 | Ana Costa - PTO'), task(5, 'November 2026 | Ana Costa - Sick Leave')])]), [], 'Tasks named after the leave kind')
  assert.deepEqual(staleTimeWritingTitles('Public Holidays - Pune', [story(3, 'Public Holidays - India_Time Writing', [task(4, 'November 2026 | Diwali')])]), [], 'holidays')
  assert.deepEqual(staleTimeWritingTitles('New Feature', [story(3, 'Ana’s own Time Writing', [])], ['Old Feature']), [], 'a person’s own title, not an earlier title of the Feature')
  assert.deepEqual(staleTimeWritingTitles('New Feature', [story(3, 'Old Feature | Time Writing', [task(4, 'November 2026 | Old Feature'), task(5, 'December 2026 | Something else')])], ['Old Feature']), [], 'mixed Task names: left alone')
})

test('BKL-36: a story without month Tasks is renamed only when its name is an earlier title of the Feature (title history) (TC-BKL-25)', () => {
  assert.deepEqual(staleTimeWritingTitles('New Feature', [story(3, 'Old Feature | Time Writing', [])]), [], 'no history: not proven')
  assert.deepEqual(staleTimeWritingTitles('New Feature', [story(3, 'Old Feature | Time Writing', [])], ['Something else']), [], 'not in the history')
  assert.deepEqual(pairs(staleTimeWritingTitles('New Feature', [story(3, 'old feature _ time writing', [])], ['Old Feature'])), [[3, 'New Feature _ time writing']], 'in the history (case and spaces do not matter)')
  const plan = timeWritingTitlePlan('New Feature', [story(3, 'Old Feature | Time Writing', [])])
  assert.deepEqual(plan.map((entry) => [entry.id, entry.proven]), [[3, false]], 'listed for the preview, unticked')
  assert.deepEqual(pairs(staleTimeWritingTitles('New Feature', [story(3, 'New Feature | Time Writing', [task(4, 'November 2026 | Old Feature'), task(5, 'December 2026 | Ana Costa - PTO')])], ['Old Feature'])), [[4, 'November 2026 | New Feature']], 'a story already renamed: its Tasks named after an earlier title follow')
  assert.deepEqual(formerTitlesFromUpdates([{ fields: { 'System.Title': { newValue: 'First' } } }, { fields: { 'System.State': { newValue: 'Active' } } }, { fields: { 'System.Title': { oldValue: 'First', newValue: 'Second' } } }, { fields: { 'System.Title': { oldValue: 'Second', newValue: 'Now' } } }], 'Now'), ['First', 'Second'])
})

test('BKL-36: titles over 255 characters and removed items are skipped (TC-BKL-25)', () => {
  assert.deepEqual(staleTimeWritingTitles('x'.repeat(250), [story(3, 'Old | Time Writing', [task(4, 'November 2026 | Old')])]), [], 'too long')
  assert.deepEqual(staleTimeWritingTitles('New', [story(3, 'Old | Time Writing', [task(4, 'November 2026 | Old')], 'Removed')]), [], 'a removed story')
  assert.deepEqual(pairs(staleTimeWritingTitles('New', [story(3, 'Old | Time Writing', [task(4, 'November 2026 | Old'), task(5, 'December 2026 | Old', 'Removed')])])), [[3, 'New | Time Writing'], [4, 'November 2026 | New']], 'a removed Task stays as it is')
})

test('BKL-36: the title history is read only when the Tasks do not prove the old name; a rename is sent only while the title is unchanged (TC-BKL-25)', async () => {
  const world = new Map([
    [2, raw(2, { 'System.WorkItemType': 'Feature', 'System.Title': 'New Feature' })],
    [3, raw(3, { 'System.WorkItemType': 'User Story', 'System.Title': 'Old Feature | Time Writing', 'System.Parent': 2 }, 4)],
    [5, raw(5, { 'System.WorkItemType': 'User Story', 'System.Title': 'Older Feature - time writing', 'System.Parent': 2 }, 2)],
    [6, raw(6, { 'System.WorkItemType': 'Task', 'System.Title': 'November 2026 | Older Feature', 'System.Parent': 5 }, 3)],
    [7, raw(7, { 'System.WorkItemType': 'User Story', 'System.Title': 'Ana Costa | Time Writing', 'System.Parent': 2 })],
  ])
  const { transport, calls } = fakeAzure(world, { 2: [[undefined, 'Old Feature'], ['Old Feature', 'New Feature']] })
  const renamed = await syncTimeWritingTitles(config, pat, 2, transport)
  assert.deepEqual(pairs(renamed), [[3, 'New Feature | Time Writing'], [5, 'New Feature - time writing'], [6, 'November 2026 | New Feature']])
  assert.ok(calls.includes('updates:2'), 'the history was read for the story without Tasks')
  assert.equal(world.get(7).fields['System.Title'], 'Ana Costa | Time Writing', 'a name not in the history is left alone')

  const proven = new Map([[2, raw(2, { 'System.WorkItemType': 'Feature', 'System.Title': 'B' })], [3, raw(3, { 'System.WorkItemType': 'User Story', 'System.Title': 'A | Time Writing', 'System.Parent': 2 })], [4, raw(4, { 'System.WorkItemType': 'Task', 'System.Title': 'November 2026 | A', 'System.Parent': 3 })]])
  const second = fakeAzure(proven)
  assert.equal((await syncTimeWritingTitles(config, pat, 2, second.transport)).length, 2)
  assert.ok(!second.calls.some((call) => call.startsWith('updates')), 'Tasks prove the name: no history read')

  const changed = fakeAzure(new Map([[9, raw(9, { 'System.WorkItemType': 'User Story', 'System.Title': 'Typed meanwhile' })]]))
  await assert.rejects(renameAtCurrentRevision(config, pat, 9, 'Old | Time Writing', 'New | Time Writing', changed.transport), /renamed meanwhile; not changed/)
  const removed = fakeAzure(new Map([[9, raw(9, { 'System.WorkItemType': 'User Story', 'System.Title': 'Old | Time Writing', 'System.State': 'Removed' })]]))
  await assert.rejects(renameAtCurrentRevision(config, pat, 9, 'Old | Time Writing', 'New | Time Writing', removed.transport), /removed; not changed/)
  assert.ok(!changed.calls.includes('edit-work-item') && !removed.calls.includes('edit-work-item'), 'nothing sent')
})

const item = (id, workItemType, title, parentId, extra = {}) => ({ id, key: `k${id}`, workItemType, title, parentId, state: 'Active', assignedTo: '', assignedToEmail: '', changedDate: '2026-11-0' + (id % 9), ...extra })
const backlog = [
  item(1, 'Epic', 'Stream', undefined), item(90, 'Epic', 'Absence', undefined),
  item(10, 'Feature', 'Renamed in Azure DevOps', 1), item(11, 'User Story', 'Before | Time Writing', 10), item(12, 'Task', 'November 2026 | Before', 11),
  item(20, 'Feature', 'Second', 1), item(21, 'User Story', 'First name - Time Writing', 20),
  item(30, 'Feature', 'In line', 1), item(31, 'User Story', 'In line - Time Writing', 30), item(32, 'Task', 'November 2026 | In line', 31),
  item(40, 'Feature', 'Third', 1), item(41, 'User Story', 'Something | Time Writing', 40),
  item(91, 'Feature', 'Leave', 90), item(92, 'User Story', 'Ana Costa | Time Writing', 91),
]

test('CON-144: Fix Time Writing titles scans the loaded backlog — proven renames ticked, unproven listed unticked, the absence Epic left out, the title history read for at most the limit (TC-CON-105)', async () => {
  const { transport, calls } = fakeAzure(new Map(), { 20: [['First name', 'Second']], 40: [['Other', 'Third']] })
  const scan = await scanTimeWritingTitles({ config, pat, items: backlog, absenceEpicId: 90, transport })
  assert.deepEqual(scan.rows.map((row) => [row.featureId, row.id, row.type, row.from, row.title, row.proven]).sort((a, b) => a[1] - b[1]), [
    [10, 11, 'User Story', 'Before | Time Writing', 'Renamed in Azure DevOps | Time Writing', true],
    [10, 12, 'Task', 'November 2026 | Before', 'November 2026 | Renamed in Azure DevOps', true],
    [20, 21, 'User Story', 'First name - Time Writing', 'Second - Time Writing', true],
    [40, 41, 'User Story', 'Something | Time Writing', 'Third | Time Writing', false],
  ])
  assert.equal(scan.checked, 3, 'only the Features that look out of line; never the absence Epic')
  assert.deepEqual(calls.filter((call) => call.startsWith('updates')).sort(), ['updates:20', 'updates:40'], 'history only where the Tasks prove nothing')
  const limited = await scanTimeWritingTitles({ config, pat, items: backlog, absenceEpicId: 90, transport, limit: 1 })
  assert.deepEqual([limited.historyRead, limited.notChecked], [1, 1], 'the limit is kept and the rest reported')

  const world = new Map([[11, raw(11, { 'System.WorkItemType': 'User Story', 'System.Title': 'Before | Time Writing' }, 3)], [12, raw(12, { 'System.WorkItemType': 'Task', 'System.Title': 'Changed by a person' }, 2)]])
  const write = fakeAzure(world)
  const result = await renameTimeWritingTitles(config, pat, scan.rows.filter((row) => row.featureId === 10), write.transport)
  assert.deepEqual(pairs(result.renamed), [[11, 'Renamed in Azure DevOps | Time Writing']])
  assert.match(result.failed.join(), /#12: #12 was renamed meanwhile; not changed/, 'a failure is reported and the next row goes on')
})

test('BKL-54: when Time Writing loads, only the person’s own Features that look out of line are checked — at most the limit, once while the app is open (TC-BKL-43)', async () => {
  resetLoadChecks()
  const world = new Map([
    [10, raw(10, { 'System.WorkItemType': 'Feature', 'System.Title': 'Renamed in Azure DevOps' })],
    [11, raw(11, { 'System.WorkItemType': 'User Story', 'System.Title': 'Before | Time Writing', 'System.Parent': 10 })],
    [12, raw(12, { 'System.WorkItemType': 'Task', 'System.Title': 'November 2026 | Before', 'System.Parent': 11 })],
    [20, raw(20, { 'System.WorkItemType': 'Feature', 'System.Title': 'Second' })],
  ])
  const { transport, calls } = fakeAzure(world, {})
  const renamed = await checkOwnFeatureTitles({ config, pat, items: backlog, featureIds: new Set([10, 30]), absenceEpicId: 90, transport })
  assert.deepEqual(pairs(renamed), [[11, 'Renamed in Azure DevOps | Time Writing'], [12, 'November 2026 | Renamed in Azure DevOps']])
  assert.ok(!calls.some((call) => call === 'updates:20'), 'Feature 20 is not the person’s: not read')
  const before = calls.length
  assert.deepEqual(await checkOwnFeatureTitles({ config, pat, items: backlog, featureIds: new Set([10]), absenceEpicId: 90, transport }), [], 'checked once while the app is open')
  assert.equal(calls.length, before, 'no second read')
  resetLoadChecks()
  const limited = fakeAzure(world, {})
  await checkOwnFeatureTitles({ config, pat, items: backlog, featureIds: new Set([10, 20, 40]), absenceEpicId: 90, transport: limited.transport, limit: 1 })
  assert.equal(limited.calls.filter((call) => call === 'items' || call === 'query').length > 0, true)
  assert.equal(new Set(limited.calls.filter((call) => call.startsWith('updates'))).size <= 1, true, 'at most the limit of Features per page load')
  resetLoadChecks()
  assert.deepEqual(await checkOwnFeatureTitles({ config, pat, items: backlog, featureIds: new Set([10]), absenceEpicId: 90, transport: async () => { throw new Error('offline') } }), [], 'a failure is silent')
})
