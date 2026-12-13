import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyStoryHours, mergeStoryHoursText, parseStoryHours, serializeStoryHours, setStoryHours, storyHoursBlock, storyHoursFeatureIds, storyHoursOn, storyHoursRows, tracksStoryHours } from '../src/storyHours.ts'
import { existingMonthTasks, storyTargetOf } from '../src/monthTaskAction.ts'
import { addMonthTasks, guardAzureWrites } from '../src/azureDevOps.ts'
import { appLockRules } from '../src/planningLock.ts'
// These tests are not about the month locks (MON-25): every month is open for them, whatever today's date; the locks
// of the hour and Task writers are tested in month-lock-writers.test.mjs with rules of their own.
Object.assign(appLockRules, { planningLocked: () => false, actualsLocked: () => false })
// CON-101: the write guard starts closed; these tests check the requests, so allow them.
guardAzureWrites(() => true)

const base = { organization: 'org', project: 'Quality', state: 'Active', assignedTo: '', areaPath: 'Quality\\A', iterationPath: 'Quality\\PI 2026.4\\Sprint 1', tags: '', url: '', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `org/quality/${id}`, id, workItemType, title, ...extra })
const ana = { assignedTo: 'Ana Costa', assignedToEmail: 'ana@x.com' }
const at = '2026-12-02T09:00:00.000Z'

test('BKL-55, BKL-57: story-hours.json — read strictly, written sorted, no e-mail kept, merged by Feature (TC-BKL-44)', () => {
  const file = setStoryHours(emptyStoryHours(), [12, 3], true, 'Ana Costa', at)
  const text = serializeStoryHours(file)
  assert.deepEqual(Object.keys(JSON.parse(text).features), ['3', '12'], 'sorted by Feature ID')
  assert.deepEqual(parseStoryHours(text), file)
  assert.equal(setStoryHours(file, [3], false, 'ana@x.com', at).features['3'].by, 'someone', 'an e-mail address is never written')
  assert.ok(tracksStoryHours(file, 12) && !tracksStoryHours(file, 4) && !tracksStoryHours(null, 12))
  assert.ok(!tracksStoryHours(setStoryHours(file, [12], false, 'Ana', at), 12), 'switched off')
  assert.deepEqual(storyHoursFeatureIds(setStoryHours(file, [12], false, 'Ana', at)), [3])
  // Unknown keys and entries without on/off are left out; anything that is not the file is refused.
  assert.deepEqual(Object.keys(parseStoryHours(JSON.stringify({ schema: 1, kind: 'story-hours', features: { abc: { on: true }, 7: { on: 'yes' }, 8: { on: true } } })).features), ['8'])
  assert.throws(() => parseStoryHours('{'), /not valid JSON/)
  assert.throws(() => parseStoryHours(JSON.stringify({ schema: 2, kind: 'story-hours', features: {} })), /not an hours-per-story file/)
  // GIT-17: two people switched different Features meanwhile — both kept; the same Feature — the later save wins.
  const start = serializeStoryHours(emptyStoryHours())
  const mine = serializeStoryHours(setStoryHours(emptyStoryHours(), [5], true, 'Ana', at))
  const theirs = serializeStoryHours(setStoryHours(emptyStoryHours(), [6], true, 'Ben', at))
  assert.deepEqual(storyHoursFeatureIds(parseStoryHours(mergeStoryHoursText(start, mine, theirs, true))), [5, 6])
  const off = serializeStoryHours(setStoryHours(emptyStoryHours(), [5], false, 'Ben', at))
  assert.equal(parseStoryHours(mergeStoryHoursText(start, mine, off, false)).features['5'].on, false)
})

test('BKL-57: the Admin table and who may change it (TC-BKL-46)', () => {
  const items = [item(1, 'Feature', 'Alpha'), item(2, 'Feature', 'Beta'), item(3, 'Feature', 'Gone', { state: 'Removed' }), item(4, 'User Story', 'Story')]
  const file = setStoryHours(emptyStoryHours(), [2, 9], true, 'Ana Costa', at)
  assert.deepEqual(storyHoursRows(items, file).map((row) => `${row.id} ${row.on ? 'on' : 'off'} ${row.fetched ? 'fetched' : 'not fetched'}`), ['2 on fetched', '9 on not fetched', '1 off fetched'], 'switched on first; removed Features and stories left out')
  const ok = { connected: true, readOnly: false, isSample: false, canEdit: true }
  assert.equal(storyHoursBlock(ok), '')
  assert.match(storyHoursBlock({ ...ok, canEdit: false }), /Edit the shared Feature setup.*Tool Owner, Admin and Scrum Master/)
  assert.match(storyHoursBlock({ ...ok, connected: false }), /Connect Git storage/)
  assert.match(storyHoursBlock({ ...ok, readOnly: true }), /can only read/)
  assert.match(storyHoursBlock({ ...ok, isSample: true }), /sample/)
})

test('BKL-56: on a Feature switched on, a User Story row holds its own month Tasks; the Time Writing story and other Features keep the Feature rule (TC-BKL-45)', async () => {
  const items = [item(1, 'Epic', 'E'), item(2, 'Feature', 'F', { parentId: 1 }), item(3, 'User Story', 'Design review', { parentId: 2 }), item(4, 'User Story', 'F - Time Writing', { parentId: 2 }),
    item(5, 'Task', 'October 2026 | F', { parentId: 4, ...ana }), item(6, 'Task', 'November 2026 | Design review', { parentId: 3, ...ana }), item(7, 'Feature', 'G', { parentId: 1 }), item(8, 'User Story', 'Other', { parentId: 7 })]
  const file = setStoryHours(emptyStoryHours(), [2], true, 'Ana', at)
  assert.equal(storyTargetOf(items, items[2], file)?.id, 3)
  assert.equal(storyTargetOf(items, items[3], file), undefined, 'the Time Writing story keeps the Feature rule')
  assert.equal(storyTargetOf(items, items[1], file), undefined, 'the Feature row keeps the Feature rule')
  assert.equal(storyTargetOf(items, items[7], file), undefined, 'a Feature not switched on')
  assert.equal(storyTargetOf(items, items[2], emptyStoryHours()), undefined)
  // The existing Tasks warned about: only the story's on a story row; all under the Feature otherwise.
  assert.deepEqual([...existingMonthTasks(items, items[1], 'ana@x.com', items[2]).keys()], ['2026-11'])
  assert.deepEqual([...existingMonthTasks(items, items[1], 'ana@x.com').keys()].sort(), ['2026-10', '2026-11'])

  // The write: "<Month> | <Story>" under the story, assigned to the person, reused when it exists.
  const raw = (id, fields) => ({ id, fields: { 'System.TeamProject': 'Quality', 'System.State': 'Active', 'System.AreaPath': 'Quality\\A', 'System.IterationPath': 'Quality', ...fields } })
  const world = new Map([[2, raw(2, { 'System.WorkItemType': 'Feature', 'System.Title': 'F' })], [3, raw(3, { 'System.WorkItemType': 'User Story', 'System.Title': 'Design review', 'System.Parent': 2 })]])
  let next = 100
  const calls = []
  const transport = async (request) => {
    calls.push(request)
    if (request.operation === 'items') return { value: request.ids.map((id) => world.get(id)).filter(Boolean) }
    if (request.operation === 'query') { const parent = Number(/\[System\.Parent\] = (\d+)/.exec(request.query)[1]); return { workItems: [...world.values()].filter((entry) => entry.fields['System.Parent'] === parent).map((entry) => ({ id: entry.id })) } }
    if (request.operation === 'create-child') { if (request.validateOnly) return {}; const id = ++next, f = request.feature; world.set(id, raw(id, { 'System.WorkItemType': request.workItemType, 'System.Title': f.title, 'System.Parent': f.parentId, 'System.AssignedTo': { displayName: 'Ana Costa', uniqueName: f.assignedTo } })); return { id } }
    throw new Error(`unexpected ${request.operation}`)
  }
  const config = { organization: 'org', project: 'Quality', team: 'T' }
  const made = await addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'December 2026' }], undefined, transport, undefined, 3)
  assert.deepEqual(made.map((task) => [task.title, task.parentId, task.assignedToEmail]), [['December 2026 | Design review', 3, 'ana@x.com']])
  const again = await addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'December 2026' }], undefined, transport, undefined, 3)
  assert.equal(again[0].id, made[0].id, 'reused, never a second Task')
  assert.equal(calls.filter((call) => call.operation === 'create-child' && !call.validateOnly).length, 1, 'no Time Writing story is created')
})

test('BKL-62: an Epic switched on covers its open Features, a Feature’s own entry wins, closed Features and Epics never track; the file keeps Epics apart (TC-BKL-51)', () => {
  const items = [item(1, 'Epic', 'E'), item(2, 'Feature', 'F', { parentId: 1 }), item(3, 'User Story', 'Design review', { parentId: 2 }), item(4, 'Feature', 'G', { parentId: 1 }), item(5, 'User Story', 'Audit', { parentId: 4 }),
    item(6, 'Feature', 'Old', { parentId: 1, state: 'Closed' }), item(7, 'User Story', 'Late', { parentId: 6 }), item(8, 'Epic', 'Done epic', { state: 'Done' }), item(9, 'Feature', 'H', { parentId: 8 }), item(10, 'User Story', 'Wrap-up', { parentId: 9 })]
  let file = setStoryHours(emptyStoryHours(), [1, 8], true, 'Ana Costa', at, 'epics')
  file = setStoryHours(file, [4], false, 'Ana Costa', at)
  assert.equal(storyTargetOf(items, items[2], file)?.id, 3, 'on through its Epic')
  assert.equal(storyTargetOf(items, items[4], file), undefined, 'a Feature switched off on its own stays off')
  assert.equal(storyTargetOf(items, items[6], file), undefined, 'a closed Feature never')
  assert.equal(storyTargetOf(items, items[9], file), undefined, 'a Feature of a closed Epic never')
  assert.equal(storyHoursOn(setStoryHours(emptyStoryHours(), [6], true, 'Ana', at), items[5], items[0]), false, 'a closed Feature switched on still does not track')
  // Admin: open Epics and open Features only; "On (Epic)" is the Epic's.
  assert.deepEqual(storyHoursRows(items, file, 'epics').map((row) => `${row.id} ${row.on ? 'on' : 'off'}`), ['1 on'], 'the done Epic is not listed')
  assert.deepEqual(storyHoursRows(items, file).map((row) => `${row.id} ${row.on ? 'on' : 'off'} ${row.from}`), ['2 on epic', '4 off ', '9 off '], 'the closed Feature is not listed; a Feature of a done Epic is off')
  // The file: Epics apart, sorted, read back; a file without Epics is written as before.
  const text = serializeStoryHours(file)
  assert.deepEqual(Object.keys(JSON.parse(text).epics), ['1', '8'])
  assert.deepEqual(parseStoryHours(text), file)
  assert.equal('epics' in JSON.parse(serializeStoryHours(setStoryHours(emptyStoryHours(), [2], true, 'Ana', at))), false)
  // GIT-17: an Epic one person switched and a Feature another switched meanwhile — both kept.
  const start = serializeStoryHours(emptyStoryHours())
  const mine = serializeStoryHours(setStoryHours(emptyStoryHours(), [1], true, 'Ana', at, 'epics'))
  const theirs = serializeStoryHours(setStoryHours(emptyStoryHours(), [2], true, 'Ben', at))
  const merged = parseStoryHours(mergeStoryHoursText(start, mine, theirs, true))
  assert.deepEqual([Object.keys(merged.epics ?? {}), Object.keys(merged.features)], [['1'], ['2']])
})
