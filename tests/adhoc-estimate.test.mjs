import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createAzureReleaseHierarchy, ensureAbsenceStoryMonthTask, ensureMonthTask, featurePatch, guardAzureWrites, requestAzure, updateAzureTimeWritingEffort } from '../src/azureDevOps.ts'
import { appLockRules } from '../src/planningLock.ts'
import { actualsLockedMessage, planLockedMessage } from '../src/workItemEdit.ts'

// MON-26 (TC-MON-12), product owner 12 Dec 2026: "It can have original estimate at the time of creation, but no edits
// allowed". A month Task created after its month's planning lock is tagged ad-hoc and gets its Original Estimate (and
// typed Completed Work) in the create-child request itself — web transport and desktop proxy — read back and verified;
// afterwards the estimate is locked. Synthetic data only; a fake dev.azure.com records every request.
const require = createRequire(import.meta.url)
const { azureFeatureRequest } = require('../electron/azure-devops.cjs')
const config = { organization: 'example-org', project: 'Quality', team: 'Team A' }
const pat = 'synthetic-test-token'
const planLocked = { planningLocked: () => true, actualsLocked: () => false }
const bothLocked = { planningLocked: () => true, actualsLocked: () => true }
const task = { parentId: 7, title: 'January 2026 | F', description: '', acceptanceCriteria: '', areaPath: 'Quality\\A', iterationPath: 'Quality', assignedTo: 'ana@example.com' }

test('MON-26: the create-child patch of a new Task carries Original Estimate and Completed Work — web transport and desktop proxy alike; no other type writes them (TC-MON-12, SM-06)', () => {
  const hours = { ...task, adhoc: true, taskOriginalEstimate: 6, taskCompletedWork: 2 }
  const web = featurePatch(config, hours, 'Task')
  assert.deepEqual(web.filter((entry) => /OriginalEstimate|CompletedWork|Tags/.test(entry.path)), [
    { op: 'add', path: '/fields/System.Tags', value: 'ad-hoc' },
    { op: 'add', path: '/fields/Microsoft.VSTS.Scheduling.OriginalEstimate', value: 6 },
    { op: 'add', path: '/fields/Microsoft.VSTS.Scheduling.CompletedWork', value: 2 },
  ])
  const proxy = JSON.parse(azureFeatureRequest({ ...config, pat, operation: 'create-child', workItemType: 'Task', validateOnly: true, feature: hours }).options.body)
  assert.deepEqual(proxy, web, 'the desktop proxy sends the same patch')
  // A new Feature's form values (the New Feature form's Task hours) are never written on the Feature.
  assert.ok(!featurePatch(config, hours).some((entry) => /OriginalEstimate|CompletedWork/.test(entry.path)), 'no type given (create-feature): not written')
  assert.ok(!featurePatch(config, hours, 'User Story').some((entry) => /OriginalEstimate|CompletedWork/.test(entry.path)))
  const feature = JSON.parse(azureFeatureRequest({ ...config, pat, operation: 'create-feature', validateOnly: true, feature: { ...task, description: 'Feature DoD: done', taskOriginalEstimate: 6 } }).options.body)
  assert.ok(!feature.some((entry) => /OriginalEstimate|CompletedWork/.test(entry.path)), 'create-feature: the proxy does not write them either')
  // Refused in the proxy: hours on a new User Story, and hours that are not numbers from 0 to 1,000,000.
  assert.throws(() => azureFeatureRequest({ ...config, pat, operation: 'create-child', workItemType: 'User Story', validateOnly: true, feature: { ...task, taskOriginalEstimate: 6 } }), /Only a new Task can carry Original Estimate and Completed Work/)
  for (const bad of [-1, 1000001, Number.NaN, '6']) assert.throws(() => azureFeatureRequest({ ...config, pat, operation: 'create-child', workItemType: 'Task', validateOnly: true, feature: { ...task, taskOriginalEstimate: bad } }), /Invalid Task effort/)
})

test('MON-26: the web transport refuses hours on a new User Story and hours out of range before anything is sent (TC-MON-12, SM-06)', async () => {
  guardAzureWrites(() => true)
  const sent = []
  const fetch = globalThis.fetch
  globalThis.fetch = async (...args) => { sent.push(args); throw new Error('not sent in this test') }
  try {
    await assert.rejects(requestAzure({ ...config, pat, operation: 'create-child', workItemType: 'User Story', validateOnly: true, feature: { ...task, taskOriginalEstimate: 6 } }), /Only a new Task can carry Original Estimate and Completed Work/)
    await assert.rejects(requestAzure({ ...config, pat, operation: 'create-child', workItemType: 'Task', validateOnly: true, feature: { ...task, taskCompletedWork: -2 } }), /Only a new Task can carry Original Estimate and Completed Work/)
    assert.equal(sent.length, 0, 'nothing reached Azure DevOps')
  } finally { globalThis.fetch = fetch }
})

// A fake project: the Epic 10, the Feature 7 and its Time Writing story 8; whatever is created is kept with the fields
// of its JSON patch (as Azure DevOps keeps them). keepHours false: a server that drops them (verification must fail).
function fakeProject({ keepHours = true } = {}) {
  const raw = (id, fields) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.State': 'New', 'System.AreaPath': 'Quality\\A', 'System.IterationPath': 'Quality', ...fields } })
  const world = new Map([
    [10, raw(10, { 'System.WorkItemType': 'Epic', 'System.Title': 'E' })],
    [7, raw(7, { 'System.WorkItemType': 'Feature', 'System.Title': 'F', 'System.Parent': 10, 'System.AssignedTo': { uniqueName: 'ana@example.com' } })],
    [8, raw(8, { 'System.WorkItemType': 'User Story', 'System.Title': 'F - Time Writing', 'System.Parent': 7, 'System.AssignedTo': { uniqueName: 'ana@example.com' } })],
    [9, raw(9, { 'System.WorkItemType': 'Feature', 'System.Title': 'Ana - Leave', 'System.Parent': 10, 'System.AssignedTo': { uniqueName: 'ana@example.com' } })],
  ])
  const requests = []
  let next = 100
  const transport = async (request) => {
    if (request.operation === 'iterations') return { value: [{ name: 'Current PI', path: 'Quality\\Current PI' }] }
    if (request.operation === 'iteration-tree') return { name: 'Quality', children: [] }
    if (request.operation === 'items') return { value: request.ids.map((id) => world.get(id)).filter(Boolean) }
    if (request.operation === 'query') { const parent = Number(/\[System\.Parent\] = (\d+)/.exec(request.query)[1]); return { workItems: [...world.values()].filter((entry) => entry.fields['System.Parent'] === parent).map((entry) => ({ id: entry.id })) } }
    if (request.operation === 'create-feature' || request.operation === 'create-child') {
      if (request.validateOnly) return {}
      const f = request.feature, id = ++next, type = request.operation === 'create-feature' ? 'Feature' : request.workItemType
      requests.push({ op: request.operation, type, title: f.title, adhoc: f.adhoc === true, plan: f.taskOriginalEstimate, actual: f.taskCompletedWork })
      const patch = featurePatch(config, f, request.operation === 'create-child' ? request.workItemType : undefined)
      const value = (path) => patch.find((entry) => entry.path === path)?.value
      world.set(id, raw(id, { 'System.WorkItemType': type, 'System.Title': f.title, 'System.Parent': f.parentId, 'System.AreaPath': f.areaPath, 'System.IterationPath': f.iterationPath || 'Quality', 'System.AssignedTo': { uniqueName: f.assignedTo }, ...(value('/fields/System.Tags') ? { 'System.Tags': value('/fields/System.Tags') } : {}),
        ...(keepHours && value('/fields/Microsoft.VSTS.Scheduling.OriginalEstimate') != null ? { 'Microsoft.VSTS.Scheduling.OriginalEstimate': value('/fields/Microsoft.VSTS.Scheduling.OriginalEstimate') } : {}),
        ...(keepHours && value('/fields/Microsoft.VSTS.Scheduling.CompletedWork') != null ? { 'Microsoft.VSTS.Scheduling.CompletedWork': value('/fields/Microsoft.VSTS.Scheduling.CompletedWork') } : {}) }))
      return world.get(id)
    }
    if (request.operation === 'update-time-writing-effort') {
      requests.push({ op: 'hours', id: request.workItemId, plan: request.planHours, actual: request.actualHours })
      const entry = world.get(request.workItemId)
      world.set(entry.id, { ...entry, fields: { ...entry.fields, ...(request.planHours != null ? { 'Microsoft.VSTS.Scheduling.OriginalEstimate': request.planHours } : {}), ...(request.actualHours != null ? { 'Microsoft.VSTS.Scheduling.CompletedWork': request.actualHours } : {}) } })
      return world.get(entry.id)
    }
    throw new Error(`unexpected ${request.operation}`)
  }
  return { world, requests, transport }
}

test('MON-26: every create path makes the ad-hoc Task with its typed estimate, else the setup default, in one create request read back and verified (TC-MON-12)', async () => {
  // Time Writing / ＋ Time Writing Task / Complete children: ensureMonthTask with the typed (or default) hours.
  const one = fakeProject()
  const made = await ensureMonthTask(config, pat, 7, 'ana@example.com', 'January 2026', one.transport, false, 6, planLocked, 2)
  assert.deepEqual([made.status, made.task.originalEstimate, made.task.completedWork, made.task.tags], ['created', 6, 2, 'ad-hoc'])
  assert.deepEqual(one.requests, [{ op: 'create-child', type: 'Task', title: 'January 2026 | F', adhoc: true, plan: 6, actual: 2 }], 'one write: no second request for the hours')
  // A leave row added after the lock (ensureAbsenceStoryMonthTask): its story, then its Task with the typed hours.
  const leave = fakeProject()
  const pto = await ensureAbsenceStoryMonthTask(config, pat, 9, 'PTO', 'Ana | PTO | Time Writing', () => 'Other', 'ana@example.com', 'January 2026', leave.transport, false, planLocked, { originalEstimate: 8 })
  assert.deepEqual([pto.task.originalEstimate, pto.task.tags], [8, 'ad-hoc'])
  assert.deepEqual(leave.requests.map((entry) => [entry.type, entry.plan]), [['User Story', undefined], ['Task', 8]])
  // Completed Work for an actuals-locked month: refused before the story is made (nothing created).
  const refused = fakeProject()
  await assert.rejects(ensureAbsenceStoryMonthTask(config, pat, 9, 'PTO', 'Ana | PTO | Time Writing', () => 'Other', 'ana@example.com', 'January 2026', refused.transport, false, bothLocked, { originalEstimate: 8, completedWork: 8 }), { message: actualsLockedMessage })
  assert.deepEqual(refused.requests, [])
  // New Feature (release hierarchy): the Feature, its stories, then the month Task with the form's hours in its create request.
  const saved = { ...appLockRules }
  Object.assign(appLockRules, { planningLocked: () => true, actualsLocked: () => false })
  try {
    const release = fakeProject()
    const bundle = await createAzureReleaseHierarchy(config, pat, { parentId: 10, title: 'Late | Service | v1.0', description: 'Feature DoD: done', acceptanceCriteria: '', iterationPath: 'Current PI', assignedTo: 'ana@example.com', taskOriginalEstimate: 12, taskCompletedWork: 3 }, 'PU', [], 'January 2026', release.transport, false, true)
    const created = bundle.items.find((item) => item.workItemType === 'Task')
    assert.deepEqual([created.originalEstimate, created.completedWork, created.tags], [12, 3, 'ad-hoc'])
    assert.ok(!release.requests.some((entry) => entry.op === 'hours'), 'no update request after the creation')
    assert.deepEqual(release.requests.filter((entry) => entry.type === 'Task').map((entry) => [entry.plan, entry.actual, entry.adhoc]), [[12, 3, true]])
  } finally { Object.assign(appLockRules, saved) }
})

test('MON-26: a create request whose hours are not read back is reported (verification), and the estimate is locked once the Task exists (TC-MON-12)', async () => {
  const dropped = fakeProject({ keepHours: false })
  await assert.rejects(ensureMonthTask(config, pat, 7, 'ana@example.com', 'January 2026', dropped.transport, false, 6, planLocked), /was created but does not match what was requested \(title, parent, ad-hoc tag or hours\)/)
  const fake = fakeProject()
  const made = await ensureMonthTask(config, pat, 7, 'ana@example.com', 'January 2026', fake.transport, false, 6, planLocked)
  // No edit afterwards: the writer refuses a changed estimate on the ad-hoc Task, also in an open month; the same value is no change.
  await assert.rejects(updateAzureTimeWritingEffort(config, pat, made.task.id, 7, undefined, false, fake.transport, { planningLocked: () => false, actualsLocked: () => false }), { message: planLockedMessage(true) })
  const same = await updateAzureTimeWritingEffort(config, pat, made.task.id, 6, 1, false, fake.transport, planLocked)
  assert.deepEqual([same.originalEstimate, same.completedWork], [6, 1], 'Completed Work with open actuals is still written')
  // Asked again for the month: the Task is reused as it is — no second Task, nothing re-sent.
  const again = await ensureMonthTask(config, pat, 7, 'ana@example.com', 'January 2026', fake.transport, false, 9, planLocked)
  assert.deepEqual([again.status, again.task.id, again.task.originalEstimate], ['exists', made.task.id, 6])
})

test('MON-26, ACT-43: before the planning lock a new Task is created and its hours written after it; when they fail, the error carries the new Task (TC-MON-12)', async () => {
  const fake = fakeProject()
  const failing = async (request) => { if (request.operation === 'update-time-writing-effort') throw new Error('TF401320: refused'); return fake.transport(request) }
  const open = { planningLocked: () => false, actualsLocked: () => false }
  await assert.rejects(ensureMonthTask(config, pat, 7, 'ana@example.com', 'January 2026', failing, false, 6, open, 2), (failure) => failure.message === 'TF401320: refused' && failure.createdItems.length === 1 && failure.createdItems[0].workItemType === 'Task' && !failure.createdItems[0].tags.includes('ad-hoc'))
  assert.deepEqual(fake.requests.map((entry) => [entry.op, entry.plan]), [['create-child', undefined]], 'planned months: no hours in the create request')
})

test('MON-26: the refusal for an ad-hoc Task says its estimate is set when it is created — never "unlock the period" (TC-MON-12)', async () => {
  const { planLockedMessage } = await import('../src/workItemEdit.ts')
  assert.equal(planLockedMessage(true), 'Original Estimate of a Task tagged ad-hoc is set when the Task is created and cannot be changed afterwards.')
  assert.doesNotMatch(planLockedMessage(true), /Unlock the period/)
  assert.match(planLockedMessage(false), /Unlock the period in Settings/)
})
