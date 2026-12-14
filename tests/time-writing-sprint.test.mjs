import test from 'node:test'
import assert from 'node:assert/strict'
import { guardAzureWrites, ensureMonthTask, ensureStoryMonthTask, ensureAbsenceStoryMonthTask, timeWritingPlace, timeWritingPlaceOf } from '../src/azureDevOps.ts'
import { isTimeWritingItem, notCountedLabel, notCountedNote, splitCounted } from '../src/azureInsights.ts'
import { canActivateHere, moveCandidates, stateCheckChildren, stateChecks, timeWritingMoveCandidates } from '../src/myWork.ts'
import { columnsCsv, healthCsv, healthType, olderSprintItems, unassignedItems } from '../src/backlogHealth.ts'
import { appLockRules } from '../src/planningLock.ts'
// These tests are not about the month locks (MON-25): every month is open for them, whatever today's date; the locks
// of the hour and Task writers are tested in month-lock-writers.test.mjs with rules of their own.
Object.assign(appLockRules, { planningLocked: () => false, actualsLocked: () => false })
// CON-101: the write guard starts closed (as before the app loads the roles); these tests check the requests, so allow them.
guardAzureWrites(() => true)

// BKL-60, BKL-61, ATM-33, CON-152 (TC-BKL-49, TC-BKL-50, TC-ATM-26, TC-CON-112). Synthetic data only.
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10) + 'T00:00:00Z'
const pi = { name: 'PI 26.4', path: 'Quality\\PI 26.4', attributes: { startDate: day(-30), finishDate: day(40) } }
const sprint = { name: 'Sprint 3', path: 'Quality\\PI 26.4\\Sprint 3', attributes: { startDate: day(-4), finishDate: day(9) } }
const past = { name: 'Sprint 2', path: 'Quality\\PI 26.4\\Sprint 2', attributes: { startDate: day(-18), finishDate: day(-5) } }
const next = { name: 'Sprint 4', path: 'Quality\\PI 26.4\\Sprint 4', attributes: { startDate: day(10), finishDate: day(23) } }
const config = { organization: 'org', project: 'Quality', team: 'T' }

const raw = (id, fields) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.State': 'New', 'System.AreaPath': 'Quality\\A', 'System.IterationPath': 'Quality\\PI 26.4', ...fields } })
// A fake dev.azure.com: iterations as given (a function may throw), work items in a map, every create recorded.
function fakeAzure(world, iterations) {
  const created = []
  let next = 100, iterationReads = 0
  const transport = async (request) => {
    if (request.operation === 'iterations') { iterationReads += 1; if (typeof iterations === 'function') return iterations(); return { value: iterations } }
    if (request.operation === 'iteration-tree') { if (typeof iterations === 'function') return iterations(); return { name: 'Quality', children: [] } }
    if (request.operation === 'items') return { value: request.ids.map((id) => world.get(id)).filter(Boolean) }
    if (request.operation === 'query') { const parent = Number(/\[System\.Parent\] = (\d+)/.exec(request.query)[1]); return { workItems: [...world.values()].filter((entry) => entry.fields['System.Parent'] === parent).map((entry) => ({ id: entry.id })) } }
    if (request.operation === 'create-child') {
      if (request.validateOnly) return {}
      const id = ++next, f = request.feature
      created.push({ type: request.workItemType, title: f.title, iterationPath: f.iterationPath })
      world.set(id, raw(id, { 'System.WorkItemType': request.workItemType, 'System.Title': f.title, 'System.Parent': f.parentId, 'System.AreaPath': f.areaPath, 'System.IterationPath': f.iterationPath, 'System.AssignedTo': { displayName: 'Ana Costa', uniqueName: f.assignedTo } }))
      return { id }
    }
    throw new Error(`unexpected ${request.operation}`)
  }
  return { transport, created, get iterationReads() { return iterationReads } }
}
const feature = () => new Map([[2, raw(2, { 'System.WorkItemType': 'Feature', 'System.Title': 'CP | Care Pathways | v3.1' })]])

test('BKL-60: the place of a new Time Writing item is the Sprint of today under its PI; without one the project root, with a note (TC-BKL-49)', () => {
  assert.deepEqual(timeWritingPlaceOf([pi, past, sprint, next], 'Quality'), { path: sprint.path }, 'the Sprint whose dates hold today — not the past or the next one')
  // NAV-59: an ended Sprint is taken between Sprints (sprint-gap.test.mjs); only future Sprints keep the project root.
  const none = timeWritingPlaceOf([pi, next], 'Quality')
  assert.equal(none.path, 'Quality', 'no Sprint around today and none ended: the project root as before')
  assert.match(none.note, /No current Sprint was found.*project root/)
  assert.equal(timeWritingPlaceOf([], 'Quality').path, 'Quality')
})

test('BKL-60: ensureMonthTask creates the Time Writing story and the month Task in the current PI + Sprint; the iterations are read once per connection (TC-BKL-49)', async () => {
  const fake = fakeAzure(feature(), [pi, past, sprint, next])
  const result = await ensureMonthTask(config, 'pat', 2, 'ana@x.com', 'December 2026', fake.transport)
  assert.deepEqual(fake.created, [
    { type: 'User Story', title: 'CP | Care Pathways | v3.1 - Time Writing', iterationPath: sprint.path },
    { type: 'Task', title: 'December 2026 | CP | Care Pathways | v3.1', iterationPath: sprint.path },
  ], 'both in the current Sprint, under its PI')
  assert.equal(result.iterationNote, undefined, 'no note when the Sprint was found')
  assert.equal(result.task.iterationPath, sprint.path)
  // The next month's Task (another create) uses the Sprint already found: no second read of the iterations.
  const reads = fake.iterationReads
  const later = await ensureMonthTask(config, 'pat', 2, 'ana@x.com', 'January 2027', fake.transport)
  assert.equal(later.task.iterationPath, sprint.path, 'a later month’s Task too gets the Sprint of the day it is created')
  assert.equal(fake.iterationReads, reads)
  // Reused, nothing created and nothing moved.
  const again = await ensureMonthTask(config, 'pat', 2, 'ana@x.com', 'December 2026', fake.transport)
  assert.equal(again.status, 'exists')
  assert.equal(fake.created.length, 3)
})

test('BKL-60: without a current Sprint, or with the iterations unreadable, the items go to the project root and the result says so — the creation never fails for it (TC-BKL-49)', async () => {
  const noSprint = fakeAzure(feature(), [pi, next]) // only a future Sprint (NAV-59: an ended one would be taken)
  const first = await ensureMonthTask(config, 'pat', 2, 'ana@x.com', 'December 2026', noSprint.transport)
  assert.deepEqual(noSprint.created.map((entry) => entry.iterationPath), ['Quality', 'Quality'])
  assert.match(first.iterationNote, /No current Sprint was found/)
  const unreadable = fakeAzure(feature(), () => { throw new Error('TF400813: not authorized.') })
  const second = await ensureMonthTask(config, 'pat', 2, 'ana@x.com', 'December 2026', unreadable.transport)
  assert.equal(second.status, 'created')
  assert.deepEqual(unreadable.created.map((entry) => entry.iterationPath), ['Quality', 'Quality'])
  assert.match(second.iterationNote, /iterations could not be read/)
  const place = await timeWritingPlace(config, 'pat', unreadable.transport)
  assert.equal(place.path, 'Quality')
})

test('BKL-60 (BKL-28: one rule): a month Task under a chosen story, and a leave story with its Task, go to the current Sprint as well (TC-BKL-49)', async () => {
  const world = feature()
  world.set(3, raw(3, { 'System.WorkItemType': 'User Story', 'System.Title': 'SFV review', 'System.Parent': 2 }))
  const fake = fakeAzure(world, [pi, sprint])
  const story = await ensureStoryMonthTask(config, 'pat', 3, 'ana@x.com', 'December 2026', fake.transport)
  assert.equal(story.task.iterationPath, sprint.path)
  const leaveWorld = new Map([[9, raw(9, { 'System.WorkItemType': 'Feature', 'System.Title': 'Ana Costa - Absence' })]])
  const leave = fakeAzure(leaveWorld, [pi, sprint])
  const result = await ensureAbsenceStoryMonthTask(config, 'pat', 9, 'pto', 'Ana Costa | PTO | Time Writing', () => undefined, 'ana@x.com', 'December 2026', leave.transport)
  assert.deepEqual(leave.created.map((entry) => [entry.type, entry.iterationPath]), [['User Story', sprint.path], ['Task', sprint.path]])
  assert.equal(result.storyCreated, true)
})

// The person's loaded items for the move and the exclusions.
const base = { organization: 'org', project: 'Quality', state: 'Active', assignedTo: 'Ana Costa', assignedToEmail: 'ana@x.com', areaPath: 'Quality\\A', iterationPath: 'Quality', tags: '', url: '', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `org/quality/${id}`, id, workItemType, title, ...extra })
const me = { email: 'ana@x.com', name: 'Ana Costa' }
const ben = { assignedTo: 'Ben Okafor', assignedToEmail: 'ben@x.com' }
const today = new Date('2026-12-02T10:00:00Z')

test('BKL-61: the one-off move takes my open Time Writing stories and month Tasks of this month and later still at the project root (TC-BKL-50)', () => {
  const items = [
    item(1, 'Feature', 'CP | Care Pathways | v3.1', { iterationPath: 'Quality\\PI 26.4' }),
    item(2, 'User Story', 'CP | Care Pathways | v3.1 - Time Writing', { parentId: 1 }),
    item(3, 'Task', 'December 2026 | CP | Care Pathways | v3.1', { parentId: 2, state: 'New' }),
    item(4, 'Task', 'January 2027 | CP | Care Pathways | v3.1', { parentId: 2 }),
    item(5, 'Task', 'November 2026 | CP | Care Pathways | v3.1', { parentId: 2 }),
    item(6, 'Task', 'December 2026 | CP | Care Pathways | v3.1', { parentId: 2, state: 'Closed' }),
    item(7, 'Task', 'February 2027 | CP | Care Pathways | v3.1', { parentId: 2, state: 'Removed' }),
    item(8, 'Task', 'December 2026 | CP | Care Pathways | v3.1', { parentId: 2, iterationPath: 'Quality\\PI 26.4\\Sprint 3' }),
    item(9, 'Task', 'December 2026 | CP | Care Pathways | v3.1', { parentId: 2, ...ben }),
    item(10, 'User Story', 'DP | Dose | v4 - Time Writing', { parentId: 1 }),
    item(11, 'Task', 'October 2026 | DP | Dose | v4', { parentId: 10 }),
    item(12, 'User Story', 'Lab - Time Writing', { parentId: 1 }),
    item(13, 'User Story', 'SFV review', { parentId: 1 }),
    item(14, 'Task', 'Write the plan', { parentId: 13 }),
    item(15, 'User Story', 'Old - Time Writing', { parentId: 1, state: 'Closed' }),
    item(16, 'User Story', 'Ben - Time Writing', { parentId: 1, ...ben }),
  ]
  assert.deepEqual(timeWritingMoveCandidates(items, me, today).map((entry) => entry.id), [2, 3, 4, 12], [
    '#2 holds a month Task of December or later; #3 (New) and #4 (a later month) move;',
    '#5 (an earlier month), #6 (Closed), #7 (Removed), #8 (already in a Sprint), #9 and #16 (Ben\'s) stay;',
    '#10 holds only an earlier month and stays; #12 has no month Task yet and moves; #13, #14 are work; #15 is Closed',
  ].join(' '))
  assert.deepEqual(timeWritingMoveCandidates(items, { email: 'ben@x.com' }, today).map((entry) => entry.id), [9, 16], 'another person sees only their own')
})

test('ATM-33, CON-152: a Time Writing item is a Time Writing story or a month Task — the one predicate (TC-ATM-26, TC-CON-112)', () => {
  assert.equal(isTimeWritingItem({ workItemType: 'User Story', title: 'CP - Time Writing' }), true)
  assert.equal(isTimeWritingItem({ workItemType: 'User Story', title: 'Ana Costa | PTO | Time Writing' }), true)
  assert.equal(isTimeWritingItem({ workItemType: 'Task', title: 'December 2026 | CP' }), true, 'a month Task wherever it sits')
  assert.equal(isTimeWritingItem({ workItemType: 'Task', title: 'Write the plan' }), false)
  assert.equal(isTimeWritingItem({ workItemType: 'User Story', title: 'SFV review' }), false)
  assert.equal(isTimeWritingItem({ workItemType: 'Feature', title: 'Time Writing tool' }), false, 'a Feature is never one')
})

test('ATM-33: Sprint check counts no Time Writing item — not moved, no state rule triggered or satisfied — but lists them in the State checks tree (TC-ATM-26)', () => {
  const iterations = [past, sprint]
  const items = [
    item(1, 'Feature', 'CP | Care Pathways | v3.1', { iterationPath: 'Quality\\PI 26.3' }),
    item(2, 'User Story', 'CP | Care Pathways | v3.1 - Time Writing', { parentId: 1, iterationPath: past.path }),
    item(3, 'Task', 'December 2026 | CP | Care Pathways | v3.1', { parentId: 2, iterationPath: past.path, state: 'Closed' }),
    item(4, 'User Story', 'SFV review', { parentId: 1, iterationPath: past.path, state: 'Closed' }),
    item(5, 'Feature', 'DP | Dose | v4', { iterationPath: 'Quality\\PI 26.4', state: 'Active' }),
    item(6, 'User Story', 'DP | Dose | v4 - Time Writing', { parentId: 5, iterationPath: sprint.path }),
    item(7, 'User Story', 'DT review', { parentId: 5, iterationPath: past.path, state: 'New' }),
    item(8, 'Task', 'Write the plan', { parentId: 7, state: 'Closed' }),
    item(9, 'Task', 'November 2026 | DT review', { parentId: 7, state: 'Active' }),
    item(10, 'Feature', 'IOCC | Ops | v2', { iterationPath: 'Quality\\PI 26.3', state: 'Active' }),
    item(11, 'User Story', 'IOCC | Ops | v2 - Time Writing', { parentId: 10, iterationPath: sprint.path, state: 'Active' }),
    item(12, 'User Story', 'Review', { parentId: 10, iterationPath: 'Quality\\PI 26.3\\Sprint 6', state: 'Active' }),
  ]
  assert.deepEqual(moveCandidates(items, me, sprint.path, iterations, undefined, new Date()).map(({ item: entry }) => entry.id), [7], 'the Time Writing story #2 in a past Sprint is not listed')
  const checks = stateChecks(items, me).map((check) => [check.kind, check.item.id, check.children.map((child) => child.id)])
  assert.deepEqual(checks, [
    ['close-feature', 1, [4]],
    ['feature-needs-active-story', 5, [7]],
    ['close-story', 7, [8]],
  ], [
    '#1: its only work story is Closed — the open Time Writing story #2 does not count;',
    '#2 (a Time Writing story whose month Task is Closed) is not checked;',
    '#5: the Time Writing story #6 is not an Active User Story;',
    '#7: its work Task is Closed, the month Task #9 is not counted;',
    '#10: its Time Writing story #11 in the current PI is no reason to move the Feature (no PI mismatch)',
  ].join(' '))
  assert.deepEqual(stateCheckChildren(items, items[0]).map((entry) => entry.id), [2, 4], 'the tree lists the Time Writing story #2 too (traceable)')
  assert.deepEqual(stateCheckChildren(items, items[6]).map((entry) => entry.id), [8, 9], 'and the month Task #9')
  assert.deepEqual(stateCheckChildren(items, items[4]).filter(isTimeWritingItem).map((entry) => entry.id), [6], 'the page marks #6 "Time Writing · not counted"')
  assert.equal(canActivateHere(items[5], me), false, 'a New Time Writing story is never offered Active there: it satisfies no state rule')
  assert.equal(canActivateHere(items[6], me), true, 'a New work User Story (even one holding a month Task) is')
})

test('ATM-33: an Active Feature whose only Active User Story is its Time Writing story is flagged; the tree lists that story (TC-ATM-26)', () => {
  const items = [
    item(1, 'Feature', 'CP | Care Pathways | v3.1', { state: 'Active' }),
    item(2, 'User Story', 'CP | Care Pathways | v3.1 - Time Writing', { parentId: 1, state: 'Active' }),
    item(3, 'User Story', 'SFV review', { parentId: 1, state: 'New' }),
    item(4, 'Feature', 'DP | Dose | v4', { state: 'Active' }),
    item(5, 'User Story', 'DP | Dose | v4 - Time Writing', { parentId: 4, state: 'Active' }),
  ]
  assert.deepEqual(stateChecks(items, me).map((check) => [check.kind, check.item.id, check.children.map((child) => child.id)]), [
    ['feature-needs-active-story', 1, [3]],
    ['feature-needs-active-story', 4, []],
  ], 'the Active Time Writing stories #2 and #5 satisfy nothing')
  assert.deepEqual(stateCheckChildren(items, items[3]).map((entry) => entry.id), [5], '#4 lists its Time Writing story below the check')
})

test('ATM-33, CON-152: splitCounted keeps the order and parts the listed rows into counted and Time Writing (not counted); the note and the marker', () => {
  const rows = [item(1, 'User Story', 'SFV review'), item(2, 'User Story', 'CP - Time Writing'), item(3, 'Task', 'December 2026 | CP'), item(4, 'Task', 'Write the plan'), item(5, 'User Story', 'DT review')]
  const { counted, notCounted } = splitCounted(rows)
  assert.deepEqual([counted.map((entry) => entry.id), notCounted.map((entry) => entry.id)], [[1, 4, 5], [2, 3]])
  assert.deepEqual(splitCounted([]), { counted: [], notCounted: [] })
  assert.equal(notCountedNote(2), '+ 2 Time Writing, not counted')
  assert.equal(notCountedNote(0), '', 'no note when none is listed')
  assert.equal(notCountedLabel, 'Time Writing · not counted')
})

test('CON-152: Backlog Health lists Time Writing items in In older Sprints and Unassigned after the counted rows, marked in the export, and leaves them out of the counts (TC-CON-112)', () => {
  const iterations = [{ path: past.path, attributes: past.attributes }, { path: sprint.path, attributes: sprint.attributes }]
  const items = [
    item(1, 'Feature', 'CP | Care Pathways | v3.1', { iterationPath: past.path }),
    item(2, 'User Story', 'CP | Care Pathways | v3.1 - Time Writing', { parentId: 1, iterationPath: past.path }),
    item(3, 'Task', 'November 2026 | CP | Care Pathways | v3.1', { parentId: 2, iterationPath: past.path }),
    item(4, 'User Story', 'SFV review', { parentId: 1, iterationPath: past.path }),
    item(5, 'Task', 'Write the plan', { parentId: 4, iterationPath: past.path, assignedTo: '', assignedToEmail: undefined }),
    item(6, 'User Story', 'DP - Time Writing', { parentId: 1, assignedTo: '', assignedToEmail: undefined }),
    item(7, 'Task', 'December 2026 | DP', { parentId: 6, assignedTo: '', assignedToEmail: undefined }),
  ]
  const older = olderSprintItems(items, iterations), unassigned = unassignedItems(items)
  assert.deepEqual(older.map((entry) => entry.id), [1, 4, 5, 2, 3], 'the Time Writing story #2 and month Task #3 in the ended Sprint are listed, after the counted rows')
  assert.deepEqual(unassigned.map((entry) => entry.id), [5, 6, 7], 'the unassigned Time Writing story #6 and month Task #7 are listed after #5')
  assert.deepEqual([splitCounted(older).counted.length, splitCounted(older).notCounted.length], [3, 2], 'tile In older Sprints: 3 (+ 2 Time Writing, not counted)')
  assert.deepEqual([splitCounted(unassigned).counted.length, splitCounted(unassigned).notCounted.length], [1, 2], 'tile Unassigned: 1 (+ 2 Time Writing, not counted)')
  assert.equal(healthType(items[1]), 'User Story · Time Writing · not counted')
  assert.equal(healthType(items[3]), 'User Story', 'a work story keeps its plain type')
  const csv = healthCsv(unassigned, items, iterations, 'Unassigned').split('\r\n')
  assert.match(csv[2], /^"?Unassigned"?,"?6"?,"?User Story · Time Writing · not counted"?,/, 'the combined CSV carries the marker in the type')
  assert.match(columnsCsv(unassigned, ['id', 'type', 'title'], items, iterations).split('\r\n')[3], /^"?7"?,"?Task · Time Writing · not counted"?,"?December 2026 \| DP"?/, 'and the table Export (Work Item Type)')
})
