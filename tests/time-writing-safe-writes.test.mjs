import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { HierarchyCreationError, completeFeatureFromSetup, ensureMonthTask, timeWritingPlace } from '../src/azureDevOps.ts'
import { bulkCreateResult } from '../src/bulkCreateResult.ts'
import { closeChosen } from '../src/closeList.ts'
import { setupHours } from '../src/featureSetup.ts'
import { absenceRowLabel, absenceStoryType, isAbsenceTraining, leaveTaskCandidates, myPendingWork } from '../src/myWork.ts'
import { defaultBucketRules } from '../src/bucketRules.ts'
import { appLockRules, sharedSettingsWait } from '../src/planningLock.ts'
// Synthetic data only. Not about the month locks: every month is open here.
Object.assign(appLockRules, { planningLocked: () => false, actualsLocked: () => false })

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const config = { organization: 'example-org', project: 'Quality', team: 'Team A' }, pat = 'synthetic-test-token'
const item = (id, type, title, parentId, extra = {}) => ({ key: `example-org/Quality/${id}`, id, title, workItemType: type, state: 'Active', assignedTo: 'Ana Costa', assignedToEmail: 'ana@example.com', areaPath: '', iterationPath: '', tags: '', url: '', organization: 'example-org', project: 'Quality', syncedAt: '', ...(parentId ? { parentId } : {}), ...extra })
const me = { email: 'ana@example.com', name: 'Ana Costa' }

// A fake dev.azure.com: the Feature 7 under the Epic 10; what is created is kept. fail(request): an error to throw.
function fakeProject(fail = () => undefined) {
  const raw = (id, fields) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.State': 'New', 'System.AreaPath': 'Quality\\A', 'System.IterationPath': 'Quality', ...fields } })
  const world = new Map([
    [10, raw(10, { 'System.WorkItemType': 'Epic', 'System.Title': 'E' })],
    [7, raw(7, { 'System.WorkItemType': 'Feature', 'System.Title': 'F', 'System.Parent': 10, 'System.AssignedTo': { uniqueName: 'ana@example.com' } })],
  ])
  let next = 100
  const transport = async (request) => {
    const failure = fail(request)
    if (failure) throw new Error(failure)
    if (request.operation === 'items') return { value: request.ids.map((id) => world.get(id)).filter(Boolean) }
    if (request.operation === 'query') { const parent = Number(/\[System\.Parent\] = (\d+)/.exec(request.query)[1]); return { workItems: [...world.values()].filter((entry) => entry.fields['System.Parent'] === parent).map((entry) => ({ id: entry.id })) } }
    if (request.operation === 'create-child') {
      if (request.validateOnly) return {}
      const made = raw(next++, { 'System.WorkItemType': request.workItemType, 'System.Title': request.feature.title, 'System.Parent': request.feature.parentId, 'System.Tags': '', 'System.IterationPath': request.feature.iterationPath, 'System.AssignedTo': { uniqueName: request.feature.assignedTo } })
      world.set(made.id, made)
      return made
    }
    if (request.operation === 'update-time-writing-effort') {
      const entry = world.get(request.workItemId), task = { ...entry, rev: entry.rev + 1, fields: { ...entry.fields, 'Microsoft.VSTS.Scheduling.OriginalEstimate': request.planHours } }
      world.set(entry.id, task)
      return task
    }
    throw new Error(`No answer for ${request.operation}`)
  }
  return { world, transport }
}

test('BKL-28: a month Task that fails after its story was made names the story and the Task (TC-BKL-57)', async () => {
  const noTask = fakeProject((request) => request.operation === 'create-child' && request.workItemType === 'Task' ? 'refused' : undefined)
  await assert.rejects(ensureMonthTask(config, pat, 7, 'ana@example.com', 'January 2026', noTask.transport, false, 4), (failure) => {
    assert.ok(failure instanceof HierarchyCreationError)
    assert.deepEqual(failure.createdItems.map((entry) => entry.workItemType), ['User Story'])
    return failure.message === 'refused'
  })
  const noHours = fakeProject((request) => request.operation === 'update-time-writing-effort' ? 'refused' : undefined)
  await assert.rejects(ensureMonthTask(config, pat, 7, 'ana@example.com', 'January 2026', noHours.transport, false, 4), (failure) => {
    assert.deepEqual(failure.createdItems.map((entry) => entry.workItemType), ['User Story', 'Task'])
    return true
  })
})

test('BKL-28: Complete children gives the month Task left without hours its default hours (TC-BKL-57)', async () => {
  const setup = { dod: '', stories: [], timeWritingStory: { title: '{feature} - Time Writing', description: '', assignedTo: '', areaPath: '', iterationPath: '' }, task: { title: '{month} | {feature}', description: '', assignedTo: '', originalEstimate: 4 } }
  let refuse = true
  const fake = fakeProject((request) => refuse && request.operation === 'update-time-writing-effort' ? 'refused' : undefined)
  let first
  try { await completeFeatureFromSetup(config, pat, 7, setup, 'January 2026', fake.transport) } catch (failure) { first = failure }
  assert.ok(first instanceof HierarchyCreationError, String(first))
  assert.ok(first.createdItems.some((entry) => entry.workItemType === 'Task'), 'the Task made is named')
  refuse = false
  const result = await completeFeatureFromSetup(config, pat, 7, setup, 'January 2026', fake.transport)
  const tasks = result.items.filter((entry) => entry.workItemType === 'Task')
  assert.deepEqual(tasks.map((entry) => entry.originalEstimate), [4], 'one Task, now with its hours')
})

test('DPF-21: bulk Create Features counts a Feature whose children failed as created and lists it apart (TC-DPF-21)', () => {
  const outcome = bulkCreateResult(3)
  outcome.created('#1 A')
  const made = outcome.failure('B', new HierarchyCreationError('Feature #2 exists; use Complete children.', [item(2, 'Feature', 'B'), item(3, 'User Story', 'S', 2)]))
  assert.deepEqual(made.map((entry) => entry.id), [2, 3], 'the page shows them')
  assert.deepEqual(outcome.failure('C', new Error('refused')), [])
  const { text, failed } = outcome.result()
  assert.equal(failed, true)
  assert.equal(text, '2 of 3 Features created: #1 A. Created, but not complete: B: Feature #2 exists; use Complete children. Made: #2, #3. Not created: C: refused')
  assert.equal(bulkCreateResult(0, 'Content').result().text, '0 of 0 Content Features created.')
  for (const name of ['Dp', 'Iocc', 'Content']) {
    const text = source(`src/components/${name}BulkCreate.tsx`)
    assert.match(text, /bulkCreateResult\(ready\.length/)
    assert.match(text, /if \(made\.length\) azure\.featureCreated\(\[epic, \.\.\.made\]\)/)
  }
})

test('BKL-43: a later month whose estimate was set to 0 but that was not Removed says so (TC-BKL-32)', async () => {
  const task = item(20, 'Task', 'December 2026 | F', 8, { originalEstimate: 12 })
  const result = await closeChosen({}, 'pat', { items: [], removals: [task], parentOf: new Map() }, async () => { throw new Error('refused') }, undefined, async () => ({ ...task, originalEstimate: 0 }))
  assert.deepEqual(result.failed, ['#20: its Original Estimate is now 0 h (12 h before), but it is still open and not Removed: refused'])
})

test('ACT-03: no default hours for leave and training (TC-ACT-48)', () => {
  const setups = { schema: 1, epics: {}, default: { dod: '', stories: [], task: { originalEstimate: 16 } } }
  const other = setupHours(setups, 5, 900)
  assert.equal(setupHours(setups, 900, 900), undefined, 'under the leave Epic nothing is planned that nobody typed')
  assert.equal(other, setupHours(setups, 5), 'another Epic keeps its default')
  const page = source('src/pages/MyActivitiesPage.tsx')
  assert.match(page, /candidate\.leave \|\| edits\[row\.key\]\?\.planned !== undefined \? undefined : setupHours\(/)
  assert.doesNotMatch(page, /setupHours\(featureSetup, epicOf\(\w+(\.feature)?\)\?\.id\)/, 'every use names the leave Epic')
  for (const path of ['src/monthTaskAction.ts', 'src/components/MonthTasksDialog.tsx']) assert.match(source(path), /setupHours\(\w+, epic\?\.id, absenceEpicNow\(\)\)/)
})

test('ACT-54: nothing is saved while the shared month locks and leave Epic are unknown (TC-ACT-48)', () => {
  assert.equal(sharedSettingsWait({ connected: false, status: 'off' }, undefined), '', 'without Git storage the built-in settings are the settings')
  assert.match(sharedSettingsWait({ connected: true, status: 'loading' }, undefined), /still being read/)
  assert.match(sharedSettingsWait({ connected: true, status: 'error' }, undefined), /could not be read/)
  assert.equal(sharedSettingsWait({ connected: true, status: 'error' }, { absenceEpicId: 900 }), '', 'the last copy of this browser counts')
  for (const status of ['synced', 'saving', 'empty']) assert.equal(sharedSettingsWait({ connected: true, status }, undefined), '')
  assert.match(source('src/pages/MyActivitiesPage.tsx'), /const blocked = [^\n]*? : azure\.isSample \? '[^']*' : settingsWait \? settingsWait :/)
  assert.match(source('src/AppPages.tsx'), /settingsWait=\{sharedSettingsWait\(git, store\.state\.capacitySettings\)\}/)
})

test('CAP-46: Time Writing and My Tasks read leave and training by the Bucket rules (TC-CAP-20)', () => {
  const rules = { ...defaultBucketRules, ptoWords: ['urlaub'], trainingWords: ['kurs'] }
  const story = (title) => item(1, 'User Story', title)
  assert.equal(absenceStoryType(story('Ana Costa | Urlaub | Time Writing'), rules), 'PTO')
  assert.equal(absenceStoryType(story('Ana Costa | PTO | Time Writing'), rules), undefined, 'a word taken out no longer counts')
  assert.equal(absenceStoryType(story('Ana Costa | Kurs | Time Writing'), rules), 'Training')
  assert.equal(absenceStoryType(story('Ana Costa | Something | Time Writing')), undefined, 'never "Other absence"')
  assert.equal(absenceRowLabel(story('Ana Costa | Urlaub | Time Writing'), undefined, false, rules).label, 'PTO')
  assert.equal(isAbsenceTraining(story('Kurs'), [], rules), true)
  const items = [item(900, 'Epic', 'Team Holidays and Training'), item(40, 'Feature', 'Ana Costa - Time off', 900), item(41, 'User Story', 'Ana Costa | Urlaub | Time Writing', 40), item(42, 'User Story', 'Ana Costa | Kurs | Time Writing', 40)]
  const kinds = leaveTaskCandidates(items, me, 'October 2026', 900, { bucketRules: rules }).map((row) => [row.kind, row.story?.id])
  assert.deepEqual(kinds.filter(([, id]) => id).sort(), [['PTO', 41], ['Training', 42]])
  assert.deepEqual(kinds.filter(([, id]) => !id).map(([kind]) => kind).sort(), ['Sick Leave', 'Unplanned Leave'], 'no second PTO or Training story is offered')
  assert.ok(myPendingWork(items, me, 900, { training: true, rules }).some((row) => row.item.id === 42))
})

test('BKL-60: each team and server keeps its own current Sprint (TC-BKL-49)', async () => {
  const sprint = (team) => ({ name: `Sprint ${team}`, path: `Quality\\PI ${team}\\Sprint ${team}`, attributes: { startDate: '2026-10-01T00:00:00Z', finishDate: '2026-10-31T00:00:00Z' } })
  const asked = []
  const transport = async (request) => { asked.push(`${request.baseUrl ?? ''}${request.team}`); const own = sprint(request.team); return request.operation.includes('project') || request.operation.includes('classification') ? { children: [] } : { value: [{ name: `PI ${request.team}`, path: `Quality\\PI ${request.team}` }, own] } }
  const date = new Date('2026-10-15T10:00:00Z')
  const first = await timeWritingPlace(config, pat, transport, date), second = await timeWritingPlace({ ...config, team: 'Team B' }, pat, transport, date)
  assert.notEqual(first.path, second.path)
  assert.match(second.path, /Team B/)
  const before = asked.length
  await timeWritingPlace(config, pat, transport, date)
  assert.equal(asked.length, before, 'the same team is read once')
})

test('BKL-56: the pop-up waits until it is known which Features track hours per User Story (TC-BKL-45)', () => {
  const dialog = source('src/components/MonthTasksDialog.tsx'), hook = source('src/useStoryHours.ts')
  assert.match(dialog, /item\.workItemType === 'User Story' && !isTimeWritingStory\(item\) \? storyHoursStore\?\.unknown/)
  assert.match(dialog, /disabled=\{Boolean\(duplicate\) \|\| !assignee \|\| Boolean\(waiting\)\}/)
  assert.match(hook, /cachedScope\(\) === scope \? ''/, 'a copy of another repository does not count')
})

test('ATM-35: another person’s stories are not ticked and the question names the person (TC-ATM-28)', () => {
  const page = source('src/pages/SprintCheckPage.tsx')
  assert.match(page, /const ticked = \(id: number\) => self \? !skipMove\.has\(id\) : pickMove\.has\(id\)/)
  assert.match(page, /self \? '' : ` of \$\{my\.me\.name\}`/)
})
