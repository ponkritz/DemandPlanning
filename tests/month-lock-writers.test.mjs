import test from 'node:test'
import assert from 'node:assert/strict'
import { addMonthTasks, editWorkItem, ensureMonthTask, ensureStoryMonthTask, guardAzureWrites, typedHoursProblem, updateAzureTimeWritingEffort } from '../src/azureDevOps.ts'
import { actualsLocked, planningLocked, setLockSettings } from '../src/planningLock.ts'
import { actualsLockedMessage, planLockedMessage } from '../src/workItemEdit.ts'
import { hoursProblem } from '../src/timeWritingSave.ts'

// MON-25 (TC-MON-11), review theme T3 (M01-002, M05-001, M05-003, M05-004, M06-006, M06-007): the month locks are
// enforced by the writers of a month Task's hours and by the Task creation paths, with the Edit form's own check
// (monthHoursLock) and its reason text. Synthetic data only; a fake dev.azure.com records every write.
guardAzureWrites(() => true)
const config = { organization: 'org', project: 'Quality', team: 'T' }
const now = new Date('2026-12-12T12:00:00Z')
// January 2026 locked early for planning and actuals in Settings (as in the review's run, DEV-S14-01); December 2026
// open: its plan lock date moved to the 20th and actuals lock on 4 January (the Settings "override" of a lock date).
const settings = { monthLocks: { '2026-01': { planLocked: true, actualsLocked: true }, '2026-12': { planOn: '2026-12-20' } } }
const rules = { planningLocked: (month) => planningLocked(settings, month, now), actualsLocked: (month) => actualsLocked(settings, month, now) }
const planOnly = { planningLocked: (month) => month === '2026-01', actualsLocked: () => false }

const raw = (id, fields) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.State': 'Active', 'System.AreaPath': 'Quality\\A', 'System.IterationPath': 'Quality', ...fields } })
function fakeAzure() {
  const world = new Map([
    [2, raw(2, { 'System.WorkItemType': 'Feature', 'System.Title': 'F' })],
    [3, raw(3, { 'System.WorkItemType': 'User Story', 'System.Title': 'F - Time Writing', 'System.Parent': 2, 'System.AssignedTo': { displayName: 'Ana Costa', uniqueName: 'ana@x.com' } })],
    [4, raw(4, { 'System.WorkItemType': 'User Story', 'System.Title': 'Design review', 'System.Parent': 2 })],
    [5, raw(5, { 'System.WorkItemType': 'Task', 'System.Title': 'January 2026 | F', 'System.Parent': 3, 'System.AssignedTo': { displayName: 'Ana Costa', uniqueName: 'ana@x.com' }, 'Microsoft.VSTS.Scheduling.OriginalEstimate': 8, 'Microsoft.VSTS.Scheduling.CompletedWork': 8 })],
    [6, raw(6, { 'System.WorkItemType': 'Task', 'System.Title': 'December 2026 | F', 'System.Parent': 3, 'System.AssignedTo': { displayName: 'Ana Costa', uniqueName: 'ana@x.com' } })],
  ])
  const writes = []
  let next = 100
  const transport = async (request) => {
    if (request.operation === 'iterations') return { value: [] }
    if (request.operation === 'iteration-tree') return { name: 'Quality', children: [] }
    if (request.operation === 'items') return { value: request.ids.map((id) => world.get(id)).filter(Boolean) }
    if (request.operation === 'query') { const parent = Number(/\[System\.Parent\] = (\d+)/.exec(request.query)[1]); return { workItems: [...world.values()].filter((entry) => entry.fields['System.Parent'] === parent).map((entry) => ({ id: entry.id })) } }
    if (request.operation === 'create-child') {
      if (request.validateOnly) return {}
      const id = ++next, f = request.feature
      // MON-26: a new Task's hours ride in the create request (as Azure DevOps stores them from the JSON patch).
      writes.push({ op: 'create', type: request.workItemType, title: f.title, adhoc: Boolean(f.adhoc), ...(f.taskOriginalEstimate != null ? { plan: f.taskOriginalEstimate } : {}), ...(f.taskCompletedWork != null ? { actual: f.taskCompletedWork } : {}) })
      world.set(id, raw(id, { 'System.WorkItemType': request.workItemType, 'System.Title': f.title, 'System.Parent': f.parentId, 'System.AssignedTo': { displayName: 'Ana Costa', uniqueName: f.assignedTo }, ...(f.adhoc ? { 'System.Tags': 'ad-hoc' } : {}), ...(f.taskOriginalEstimate != null ? { 'Microsoft.VSTS.Scheduling.OriginalEstimate': f.taskOriginalEstimate } : {}), ...(f.taskCompletedWork != null ? { 'Microsoft.VSTS.Scheduling.CompletedWork': f.taskCompletedWork } : {}) }))
      return { id }
    }
    if (request.operation === 'update-time-writing-effort') {
      writes.push({ op: 'hours', id: request.workItemId, plan: request.planHours, actual: request.actualHours, tags: request.tags })
      const item = world.get(request.workItemId)
      const fields = { ...item.fields, ...(request.planHours != null ? { 'Microsoft.VSTS.Scheduling.OriginalEstimate': request.planHours } : {}), ...(request.actualHours != null ? { 'Microsoft.VSTS.Scheduling.CompletedWork': request.actualHours } : {}), ...(request.tags ? { 'System.Tags': request.tags } : {}) }
      world.set(item.id, { ...item, fields })
      return world.get(item.id)
    }
    if (request.operation === 'edit-work-item') { writes.push({ op: 'edit', id: request.workItemId, edit: request.edit }); return {} }
    throw new Error(`unexpected ${request.operation}`)
  }
  return { world, writes, transport }
}

test('MON-25: updateAzureTimeWritingEffort refuses 40 h Original Estimate and 8 h Completed Work in a month locked for plan and actuals, with the Edit form\'s reason; nothing is written (TC-MON-11)', async () => {
  const fake = fakeAzure()
  await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 5, 40, undefined, false, fake.transport, rules), { message: planLockedMessage(false) })
  await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 5, undefined, 16, false, fake.transport, rules), { message: actualsLockedMessage })
  await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 5, 40, 16, false, fake.transport, rules), /Original Estimate of a month Task is locked/)
  assert.deepEqual(fake.writes, [], 'nothing reached Azure DevOps')
  // The same reason as the Edit form (editWorkItem) for the same change: one check, one text.
  await assert.rejects(editWorkItem(config, 'pat', 5, 1, { originalEstimate: 40 }, rules, fake.transport), { message: planLockedMessage(false) })
  await assert.rejects(editWorkItem(config, 'pat', 5, 1, { completedWork: 16 }, rules, fake.transport), { message: actualsLockedMessage })
  // Planning locked, actuals open: Completed Work is written, Original Estimate is not.
  const actual = await updateAzureTimeWritingEffort(config, 'pat', 5, undefined, 16, false, fake.transport, planOnly)
  assert.equal(actual.completedWork, 16)
  await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 5, 40, undefined, false, fake.transport, planOnly), { message: planLockedMessage(false) })
})

test('MON-25 (M05-004): an emptied hours field — 0 h — into a locked field is refused by the writer and before the Time Writing save starts (TC-MON-11)', async () => {
  const fake = fakeAzure()
  await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 5, 0, undefined, false, fake.transport, rules), { message: planLockedMessage(false) })
  await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 5, undefined, 0, false, fake.transport, rules), { message: actualsLockedMessage })
  assert.deepEqual(fake.writes, [])
  // The page's check: present means changed — an emptied field ('') is a change, an untouched one (undefined) is not.
  const locked = { planLocked: true, actualLocked: true, label: 'January 2026' }
  assert.equal(hoursProblem([{ actual: '' }], locked), 'Actuals for January 2026 are locked.')
  assert.equal(hoursProblem([{ planned: '' }], locked), 'Planning for January 2026 is locked: only actual hours can be entered.')
  assert.equal(hoursProblem([{ planned: undefined, actual: undefined }], locked), '', 'nothing changed: nothing refused')
  // MON-26 (TC-MON-13): a row to add (its Task not made yet) takes Planned hours after the planning lock; Actual still follows the actuals lock.
  assert.equal(hoursProblem([{ planned: '6', adding: true }], { planLocked: true, actualLocked: false, label: 'January 2026' }), '', 'a new Task: tagged ad-hoc and created with its estimate')
  assert.equal(hoursProblem([{ planned: '6', actual: '2', adding: true }], locked), 'Actuals for January 2026 are locked.')
  assert.equal(hoursProblem([{ planned: '6' }, { planned: '4', adding: true }], { planLocked: true, actualLocked: false, label: 'January 2026' }), 'Planning for January 2026 is locked: only actual hours can be entered.', 'the existing row of the same save is still refused')
  assert.equal(hoursProblem([{ planned: '', actual: '' }], { planLocked: false, actualLocked: false, label: 'December 2026' }), '', 'an open month: emptying is allowed')
  assert.equal(hoursProblem([{ actual: 'x' }], { planLocked: false, actualLocked: false, label: 'December 2026' }), 'Hours must be numbers from 0 to 1,000.')
})

test('MON-25: the writers use the app\'s lock settings at the moment of the write when no rules are given — no caller can skip the check (TC-MON-11)', async () => {
  const fake = fakeAzure()
  setLockSettings({ monthLocks: { '2026-01': { planLocked: true, actualsLocked: true } } })
  try {
    // As Time Writing, Close ("Close later months", 0 h), the holiday hours and useAzureWorkspace call it: no rules passed.
    await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 5, 40, undefined, false, fake.transport), { message: planLockedMessage(false) })
    await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 5, undefined, 8.5, false, fake.transport), { message: actualsLockedMessage })
    // MON-26: typed Completed Work for the actuals-locked month is refused before anything is made; an Original Estimate for
    // the existing (pre-lock) January Task is refused by the writer, with the Edit form's reason.
    await assert.rejects(addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'January 2026', completedWork: 8 }], undefined, fake.transport), /January 2026: Completed Work is locked/)
    await assert.rejects(addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'January 2026', originalEstimate: 40 }], undefined, fake.transport), /Original Estimate of a month Task is locked/)
    assert.deepEqual(fake.writes, [])
  } finally { setLockSettings({}) }
})

test('MON-25 (M06-007), MON-26: ＋ Time Writing Task / New Feature months — typed Completed Work for an actuals-locked month is refused before its Task is made; a typed Original Estimate makes the new ad-hoc Task with it (TC-MON-11, TC-MON-12)', async () => {
  const fake = fakeAzure()
  fake.world.delete(5)
  await assert.rejects(addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'January 2026', completedWork: 8 }], undefined, fake.transport, undefined, undefined, rules), (failure) => failure.message === `January 2026: ${actualsLockedMessage}` && failure.createdItems.length === 0)
  await assert.rejects(addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'January 2026', originalEstimate: 40, completedWork: 8 }], undefined, fake.transport, undefined, 4, rules), { message: `January 2026: ${actualsLockedMessage}` }, 'under a User Story too (BKL-56)')
  assert.deepEqual(fake.writes, [], 'no Task created, no hours written')
  // MON-26: the Original Estimate typed for the planning-locked month goes on its new Task, tagged ad-hoc, in the create request.
  const made = await addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'December 2026', originalEstimate: 6 }, { month: 'January 2026', originalEstimate: 40 }], undefined, fake.transport, undefined, undefined, { ...rules, actualsLocked: () => false })
  const january = made.find((item) => item.title === 'January 2026 | F')
  assert.equal(january.originalEstimate, 40)
  assert.ok(january.tags.includes('ad-hoc'))
  assert.deepEqual(fake.writes.filter((write) => write.title === 'January 2026 | F'), [{ op: 'create', type: 'Task', title: 'January 2026 | F', adhoc: true, plan: 40 }], 'one write: the estimate rides in the create request')
  assert.ok(!fake.writes.some((write) => write.op === 'hours' && write.id === january.id), 'no second request writes the estimate')
  // The same check for the New Feature form and createAzureReleaseHierarchy (typedHoursProblem: no Task yet).
  assert.equal(typedHoursProblem('January 2026', { originalEstimate: 40 }, rules), '', 'MON-26: an estimate for a new Task of a planning-locked month is not refused')
  assert.equal(typedHoursProblem('January 2026', { completedWork: 8 }, rules), actualsLockedMessage)
  assert.equal(typedHoursProblem('January 2026', {}, rules), '', 'no hours typed: the Task may still be made (ad-hoc)')
  assert.equal(typedHoursProblem('December 2026', { originalEstimate: 40, completedWork: 8 }, rules), '', 'an open month')
})

test('MON-26: a Task created in a planning-locked month is tagged ad-hoc and created with its Original Estimate — typed, else the setup default — in the create request; in an open month it gets the setup default as before (TC-MON-12)', async () => {
  const fake = fakeAzure()
  fake.world.delete(5)
  // DP / IOCC bulk and Complete children pass the setup's default hours (40) without knowing the lock.
  const late = await ensureMonthTask(config, 'pat', 2, 'ana@x.com', 'January 2026', fake.transport, false, 40, rules)
  assert.equal(late.status, 'created')
  assert.equal(late.task.originalEstimate, 40, 'the setup default is the new ad-hoc Task\'s Original Estimate')
  assert.ok(late.task.tags.includes('ad-hoc'), 'tagged ad-hoc by the writer\'s own lock check (MON-20)')
  assert.deepEqual(fake.writes.filter((write) => write.op === 'hours'), [], 'no second write: the estimate is in the create request')
  assert.deepEqual(fake.writes.filter((write) => write.op === 'create' && write.type === 'Task'), [{ op: 'create', type: 'Task', title: 'January 2026 | F', adhoc: true, plan: 40 }])
  const story = await ensureStoryMonthTask(config, 'pat', 4, 'ana@x.com', 'January 2026', fake.transport, false, 40, rules)
  assert.equal(story.task.originalEstimate, 40)
  assert.ok(story.task.tags.includes('ad-hoc'))
  // Completed Work typed with it follows the actuals lock: January's actuals are locked — refused, nothing more created.
  const before = fake.writes.length
  await assert.rejects(ensureStoryMonthTask(config, 'pat', 3, 'bo@x.com', 'January 2026', fake.transport, false, 6, rules, 2), { message: actualsLockedMessage })
  assert.equal(fake.writes.length, before)
  // After creation the estimate is locked like every Task's of the month: the writer refuses a change (ad-hoc tag).
  await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', late.task.id, 12, undefined, false, fake.transport, { planningLocked: () => false, actualsLocked: () => false }), { message: planLockedMessage(true) })
  await assert.rejects(editWorkItem(config, 'pat', late.task.id, 1, { originalEstimate: 12 }, rules, fake.transport), { message: planLockedMessage(true) })
  // Allowed: an open month (December 2026, its plan lock date moved to the 20th in Settings) gets the default hours.
  fake.world.delete(6)
  const open = await ensureMonthTask(config, 'pat', 2, 'ana@x.com', 'December 2026', fake.transport, false, 40, rules)
  assert.equal(open.task.originalEstimate, 40)
  assert.ok(!open.task.tags.includes('ad-hoc'))
  const typed = await addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'December 2026', originalEstimate: 12, completedWork: 3 }], undefined, fake.transport, undefined, undefined, rules)
  assert.deepEqual([typed.at(-1).originalEstimate, typed.at(-1).completedWork], [12, 3], 'the existing open-month Task takes the typed hours')
})

test('MON-26: a month Task that existed before the lock is reused, not tagged, and keeps its locked Original Estimate — a typed estimate for it is refused by the writer (TC-MON-12)', async () => {
  const fake = fakeAzure()
  // January 2026 | F (#5, 8 h) exists: + Time Writing Task with 40 h typed reuses it and the writer refuses the change.
  await assert.rejects(addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'January 2026', originalEstimate: 40 }], undefined, fake.transport, undefined, undefined, { ...rules, actualsLocked: () => false }), (failure) => failure.message === planLockedMessage(false) && failure.createdItems.length === 0)
  assert.ok(!fake.writes.some((write) => write.op === 'create'), 'no second Task')
  // The same estimate it holds is no change; Completed Work with open actuals is written; it is not tagged.
  const same = await addMonthTasks(config, 'pat', 2, 'ana@x.com', [{ month: 'January 2026', originalEstimate: 8, completedWork: 9 }], undefined, fake.transport, undefined, undefined, { ...rules, actualsLocked: () => false })
  assert.deepEqual([same[0].id, same[0].originalEstimate, same[0].completedWork], [5, 8, 9])
  assert.ok(!same[0].tags.includes('ad-hoc'))
})

test('MON-25: allowed — an open month is written; the same value is no change; Completed Work after the planning lock on a Task without an estimate is tagged ad-hoc (MON-15) (TC-MON-11)', async () => {
  const fake = fakeAzure()
  const open = await updateAzureTimeWritingEffort(config, 'pat', 6, 40, 8, false, fake.transport, rules)
  assert.deepEqual([open.originalEstimate, open.completedWork], [40, 8])
  // The value the locked field already holds is no change (as in the Edit form): not refused.
  const same = await updateAzureTimeWritingEffort(config, 'pat', 5, 8, 8, false, fakeAzure().transport, rules)
  assert.deepEqual([same.originalEstimate, same.completedWork], [8, 8])
  // A month locked in Settings and then reopened by moving its lock date: written again.
  const reopened = { planningLocked: (month) => planningLocked({ monthLocks: { '2026-01': { planOn: '2027-01-31', actualsOn: '2027-01-31' } } }, month, now), actualsLocked: (month) => actualsLocked({ monthLocks: { '2026-01': { planOn: '2027-01-31', actualsOn: '2027-01-31' } } }, month, now) }
  const moved = await updateAzureTimeWritingEffort(config, 'pat', 5, 40, 16, false, fake.transport, reopened)
  assert.deepEqual([moved.originalEstimate, moved.completedWork], [40, 16])
  // Planning locked, no estimate yet: Completed Work is written and the Task tagged ad-hoc, as the Edit form does.
  const fresh = fakeAzure()
  const tagged = await updateAzureTimeWritingEffort(config, 'pat', 6, undefined, 5, false, fresh.transport, { planningLocked: () => true, actualsLocked: () => false })
  assert.equal(fresh.writes[0].tags, 'ad-hoc')
  assert.ok(tagged.tags.includes('ad-hoc'))
  // A Task tagged ad-hoc keeps its Original Estimate locked, whatever the month (the Edit form's rule).
  await assert.rejects(updateAzureTimeWritingEffort(config, 'pat', 6, 4, undefined, false, fresh.transport, { planningLocked: () => false, actualsLocked: () => false }), { message: planLockedMessage(true) })
})
