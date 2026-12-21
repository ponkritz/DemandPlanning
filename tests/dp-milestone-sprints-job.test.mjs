import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dpMilestoneSprintsBlocked, dpMilestoneSprintsJobKey, dueSteps, startDpMilestoneSprintsJob, stepKey, triedKeys } from '../src/dpMilestoneSprintsJob.ts'
import { dpMilestoneSprintsOf, dpMilestoneSprintsOff, normalizeDpMilestoneSprints } from '../src/dpMilestoneSprintSettings.ts'
import { defaultPolicy, parseAccess, rightsFor, serializeAccess } from '../src/access.ts'

// DMS-06, DMS-07, DMS-10…DMS-14, DMS-16, DMS-17, DMS-19 (TC-DMS-…): the background job of DP milestone Sprints and its
// guard. Azure DevOps is a fake handed in (read, write, the Sprints, the job runner); all data is synthetic.
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const item = (id, type, title, state, extra = {}) => ({ key: `o/p/${id}`, id, organization: 'o', project: 'p', title, workItemType: type, state, assignedTo: '', areaPath: 'p', iterationPath: 'p', fields: {}, ...extra })
const row = item(1, 'Release', 'Sample Service 3.1', 'Active', { fields: { 'Custom.PsName': 'Sample Service', 'Custom.Release': '3.1', 'Custom.SourceProgram': 'Art-X', 'Custom.DRPCDate': '2026-12-04T00:00:00Z', 'Custom.DRPCStatus': 'Done', 'Custom.DRfHDate': '2026-12-20', 'Custom.DRfHStatus': 'Planned', 'Custom.DDTDate': '2026-11-10', 'Custom.DDTStatus': 'Done' } })
const sprint = (name, start, finish) => ({ name, path: `p\\2026\\${name}`, attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${finish}T00:00:00Z` }, teamConfigured: true })
const iterations = [sprint('S23', '2026-11-02', '2026-11-15'), sprint('S24', '2026-11-30', '2026-12-13')]
const story = (id, title, state = 'Active', extra = {}) => item(id, 'User Story', title, state, { parentId: 100, ...extra })
const board = () => [item(100, 'Feature', 'Art-X | Sample Service | 3.1', 'Active'), story(101, 'PRD : Review'), story(102, 'SFV : Review'), story(103, 'DT : Review', 'New'), story(104, 'IQOQ : Review', 'New'), item(106, 'Task', 'task', 'Closed', { parentId: 103 })]
const config = { organization: 'o', project: 'p', team: 'T' }, pat = 'time-writing-pat'

// Azure DevOps as the job sees it: the items as they are now (changed by a write), every read and write recorded.
function fakeAzure(items = board(), { failWrite = () => null, failRead = false, sprints = iterations } = {}) {
  const now = new Map(items.map((entry) => [entry.id, entry])), calls = { reads: [], children: [], writes: [], iterations: 0, configs: new Set(), pats: new Set() }
  const seen = (usedConfig, usedPat) => { calls.configs.add(usedConfig); calls.pats.add(usedPat) }
  return {
    calls, now,
    readIterations: async (usedConfig, usedPat) => { seen(usedConfig, usedPat); calls.iterations += 1; return sprints },
    read: async (usedConfig, usedPat, ids) => { seen(usedConfig, usedPat); calls.reads.push(ids); if (failRead) throw new Error('503'); return ids.map((id) => now.get(id)).filter(Boolean) },
    readChildren: async (usedConfig, usedPat, parentId) => { seen(usedConfig, usedPat); calls.children.push(parentId); if (failRead) throw new Error('503'); return [...now.values()].filter((entry) => entry.parentId === parentId) },
    write: async (usedConfig, usedPat, id, change) => {
      seen(usedConfig, usedPat); calls.writes.push([id, change])
      const refused = failWrite(id, change); if (refused) throw new Error(refused)
      const next = { ...now.get(id), ...change }; now.set(id, next); return next
    },
  }
}
// The job runner: runs the work at once and keeps its result.
function runner() {
  const jobs = []
  const run = (key, label, work) => { const progress = []; jobs.push({ key, label, progress, result: work((text) => progress.push(text)) }); return true }
  return { run, jobs }
}
async function start({ azure = fakeAzure(), loaded = board(), extra = {} } = {}) {
  const { run, jobs } = runner(), done = [], planned = [], steps = []
  const started = startDpMilestoneSprintsJob({ config, pat, rows: [row], board: loaded, iterations, epicIds: [], threshold: 80, dpFetchedAt: '2026-12-07T06:00:00.000Z', today: '2026-12-07', onDone: (result) => done.push(result), onPlanned: (list) => planned.push(list), onStep: (audit) => steps.push(audit), readIterations: azure.readIterations, read: azure.read, readChildren: azure.readChildren, write: azure.write, run, ...extra })
  const result = jobs[0] ? await jobs[0].result.then((value) => ({ value }), (error) => ({ error })) : null
  return { started, jobs, done, planned, steps, result, azure }
}

test('DMS-06, DMS-07: the job moves, then closes by the staged states, the stories of done PRD and DT; an IQOQ story is only moved; only Iteration Path and State are written', async () => {
  const { started, jobs, result, azure, done } = await start()
  assert.equal(started, true)
  assert.deepEqual([jobs[0].key, jobs[0].label], [dpMilestoneSprintsJobKey, 'Digital Platform milestone Sprints'])
  assert.deepEqual(azure.calls.writes, [
    [101, { iterationPath: 'p\\2026\\S24' }], [101, { state: 'Closed' }],
    [103, { iterationPath: 'p\\2026\\S23' }], [103, { state: 'Active' }], [103, { state: 'Closed' }],
    [104, { iterationPath: 'p\\2026\\S24' }],
  ])
  for (const [, change] of azure.calls.writes) assert.ok(Object.keys(change).every((key) => ['iterationPath', 'state'].includes(key)))
  assert.deepEqual([101, 102, 103, 104].map((id) => [azure.now.get(id).state, azure.now.get(id).iterationPath.split('\\').pop()]), [['Closed', 'S24'], ['Active', 'p'], ['Closed', 'S23'], ['New', 'S24']])
  assert.equal(result.value.failed, false)
  assert.deepEqual(done[0].changed.map((entry) => entry.id).sort(), [101, 103, 104], 'only the stories written'); assert.equal(done[0].allConfirmed, true)
})

test('DMS-10: no job is started when nothing is due, and a step already tried in this page load is not planned again', async () => {
  const upToDate = [item(100, 'Feature', 'Art-X | Sample Service | 3.1', 'Active'), story(101, 'PRD : Review', 'Closed'), story(103, 'DT : Review', 'Closed'), story(104, 'IQOQ : Review', 'Active', { iterationPath: 'p\\2026\\S24' })]
  const none = await start({ loaded: upToDate, azure: fakeAzure(upToDate) })
  assert.deepEqual([none.started, none.jobs.length, none.azure.calls.reads.length, none.azure.calls.writes.length, none.planned.length], [false, 0, 0, 0, 0])
  // What was tried: the caller remembers the keys of the steps planned and filters them out next time.
  const first = await start()
  const tried = new Set(first.planned[0].map(stepKey))
  assert.deepEqual([...tried].sort(), ['o/p/101|p\\2026\\s24|close', 'o/p/103|p\\2026\\s23|close', 'o/p/104|p\\2026\\s24|'])
  const again = await start({ extra: { filter: (step) => !tried.has(stepKey(step)) } })
  assert.deepEqual([again.started, again.jobs.length, again.azure.calls.writes.length], [false, 0, 0])
  // A move and close tried also marks its close alone: after the move landed and the close was refused, the next fetch
  // plans "close" with no move, and that is not tried again in this page load.
  const marked = new Set(first.planned[0].flatMap(triedKeys))
  assert.ok(marked.has('o/p/101||close') && marked.has('o/p/103||close') && !marked.has('o/p/104||'))
  const movedOnly = board().map((entry) => entry.id === 101 ? { ...entry, iterationPath: 'p\\2026\\S24' } : entry)
  const retry = await start({ loaded: movedOnly, azure: fakeAzure(movedOnly), extra: { filter: (step) => !marked.has(stepKey(step)) } })
  assert.deepEqual([retry.started, retry.azure.calls.writes.length], [false, 0])
  const unfiltered = await start({ loaded: movedOnly, azure: fakeAzure(movedOnly), extra: { filter: (step) => !tried.has(stepKey(step)) } })
  assert.ok(unfiltered.planned[0].some((step) => stepKey(step) === 'o/p/101||close'), 'without the extra key the close alone would be tried again')
  // A job that could not be started (one is running) plans nothing as tried.
  const done = [], planned = []
  const busy = startDpMilestoneSprintsJob({ config, pat, rows: [row], board: board(), iterations, epicIds: [], threshold: 80, dpFetchedAt: '', today: '2026-12-07', onDone: (result) => done.push(result), onPlanned: (steps) => planned.push(steps), run: () => false })
  assert.deepEqual([busy, planned.length, done.length], [false, 0, 0])
  assert.equal(dueSteps([]).length, 0)
})

test('DMS-11: the Sprints and the planned stories are read again first; only what was due and still is due is written; run again, nothing is written', async () => {
  // Since the data was loaded, someone closed the PRD story and moved the IQOQ story on.
  const current = board().map((entry) => entry.id === 101 ? { ...entry, state: 'Closed' } : entry.id === 104 ? { ...entry, iterationPath: 'p\\2026\\S24' } : entry)
  const { azure, jobs, result, done } = await start({ azure: fakeAzure(current) })
  assert.equal(azure.calls.iterations, 1)
  assert.deepEqual(azure.calls.reads, [[101, 103, 104]], 'the planned stories, in one read')
  assert.deepEqual(azure.calls.children, [101, 103], 'the children of each story to be closed, queried afresh')
  assert.deepEqual(jobs[0].progress[0], 'Reading the Sprints and the current States…')
  assert.deepEqual(azure.calls.writes.map(([id]) => id), [103, 103, 103], 'only the DT story is still due')
  assert.match(result.value.text, /^1 moved and closed\. /)
  assert.deepEqual(done[0].changed.map((entry) => [entry.id, entry.state]), [[103, 'Closed']], 'only what was written is merged; nothing re-read only')
  // The same loaded copy again, Azure DevOps as the first run left it: nothing is written.
  const second = await start({ azure: fakeAzure([...azure.now.values()]) })
  assert.equal(second.azure.calls.writes.length, 0)
  assert.equal(second.result.value.text, 'The milestone User Stories are up to date: nothing to change.')
  assert.deepEqual([second.done[0].audits, second.done[0].allConfirmed], [[], true])
  // A Task reopened since, or one added since (not in the loaded data): the story is moved, not closed (DMS-09).
  const reopened = await start({ azure: fakeAzure(board().map((entry) => entry.id === 106 ? { ...entry, state: 'Active' } : entry)) })
  assert.deepEqual(reopened.azure.calls.writes.filter(([id]) => id === 103), [[103, { iterationPath: 'p\\2026\\S23' }]])
  assert.match(reopened.result.value.text, /#103: moved to S23, not closed: 1 open Task/)
  const added = await start({ azure: fakeAzure([...board(), item(107, 'Task', 'new task', 'New', { parentId: 101 })]) })
  assert.deepEqual(added.azure.calls.writes.filter(([id]) => id === 101), [[101, { iterationPath: 'p\\2026\\S24' }]], 'a Task the loaded data did not have keeps PRD open')
  assert.deepEqual(added.azure.calls.writes.filter(([id]) => id === 103).length, 3, 'the others go on')
  // A Task finished since does not turn a planned move into a close: only what was planned is written.
  const loadedOpen = board().map((entry) => entry.id === 106 ? { ...entry, state: 'Active' } : entry)
  const finished = await start({ loaded: loadedOpen, azure: fakeAzure(board()) })
  assert.deepEqual(finished.azure.calls.writes.filter(([id]) => id === 103), [[103, { iterationPath: 'p\\2026\\S23' }]])
  // A read that fails: nothing is written.
  const failed = await start({ azure: fakeAzure(board(), { failRead: true }) })
  assert.equal(failed.result.error.message, '503'); assert.equal(failed.azure.calls.writes.length, 0); assert.equal(failed.done.length, 0)
})

test('DMS-12: the job holds only the Time Writing connection’s config and PAT — every read and write uses them, and the DP rows are plain data', async () => {
  const { azure } = await start()
  assert.deepEqual([...azure.calls.configs], [config]); assert.deepEqual([...azure.calls.pats], [pat])
  const job = source('src/dpMilestoneSprintsJob.ts')
  assert.doesNotMatch(job, /azureCredentials|loadAzureConnectionProfile|localStorage|fetch\(/, 'no connection profile, storage or request of its own')
  assert.match(job, /import \{ mergeAzureWorkItems, readAzureWorkItems, readChildItems, updateAzureWorkItem, type AzureConfig \} from '\.\/azureDevOps\.ts'/)
  assert.equal(job.split('write(input.config, input.pat,').length - 1, 2, 'the two writes: the move and the states')
  // The plan itself reads and writes nothing.
  assert.doesNotMatch(source('src/dpMilestoneSprints.ts'), /azureDevOps|azureClient|fetch\(|updateAzureWorkItem|localStorage/)
})

test('DMS-13: the job runs only for a signed-in person with all three rights, a PAT and the Time Writing connection on dev.azure.com, once everything is loaded and the switch is On', () => {
  const ok = { on: true, isSample: false, viewingAs: false, readOnly: false, canState: true, canMove: true, canRun: true, hasConfig: true, pat: 'x', cloud: true, timeWritingFetched: '2026-12-07T06:00:00Z', dpLoaded: true, busy: false, settingsLoaded: true }
  assert.equal(dpMilestoneSprintsBlocked(ok), '')
  for (const [change, why] of [[{ isSample: true }, 'sample'], [{ viewingAs: true }, 'view-as'], [{ readOnly: true }, 'no-right'], [{ canState: false }, 'no-right'], [{ canMove: false }, 'no-right'], [{ canRun: false }, 'no-right'],
    [{ hasConfig: false }, 'not-connected'], [{ pat: '  ' }, 'not-connected'], [{ cloud: false }, 'on-premises'], [{ settingsLoaded: false }, 'not-ready'], [{ timeWritingFetched: '' }, 'not-ready'], [{ dpLoaded: false }, 'not-ready'], [{ busy: true }, 'not-ready'], [{ on: false }, 'off']]) assert.equal(dpMilestoneSprintsBlocked({ ...ok, ...change }), why, JSON.stringify(change))
  // The first that applies: the sample and View as before anything else; Off is said last.
  assert.equal(dpMilestoneSprintsBlocked({ ...ok, isSample: true, viewingAs: true, on: false }), 'sample')
  assert.equal(dpMilestoneSprintsBlocked({ ...ok, canRun: false, on: false }), 'no-right')
  // The right is its own action, new with roles-file version 13.
  const access = source('src/access.ts')
  assert.match(access, /'work\.milestoneSprints'/); assert.match(access, /Digital Platform milestone Sprints: move and close the milestone User Stories of Digital Platform releases automatically/)
  // By default Tool Owner and Admin only; an older roles file gives it to the roles it lists as the starting matrix
  // does; taken away in a file of this version, it stays away.
  const policy = defaultPolicy('lead@example.com')
  const people = { 'Tool Owner': 'to@example.com', Admin: 'admin@example.com', 'Product Owner': 'po@example.com', 'People Manager': 'pm@example.com', 'Scrum Master': 'sm@example.com', 'Team Member': 'tm@example.com' }
  for (const [role, email] of Object.entries(people)) policy.members[email] = [role]
  const may = (from) => Object.fromEntries(Object.entries(people).map(([role, email]) => [role, rightsFor(from, email).actions.has('work.milestoneSprints')]))
  assert.deepEqual(may(policy), { 'Tool Owner': true, Admin: true, 'Product Owner': false, 'People Manager': false, 'Scrum Master': false, 'Team Member': false })
  const older = JSON.parse(serializeAccess(policy))
  older.permissions = 12
  for (const rights of Object.values(older.roles)) rights.actions = rights.actions.filter((key) => key !== 'work.milestoneSprints')
  const read = parseAccess(JSON.stringify(older))
  assert.deepEqual([read.roles.Admin.actions.includes('work.milestoneSprints'), read.roles['Team Member'].actions.includes('work.milestoneSprints')], [true, false])
  const current = JSON.parse(serializeAccess(policy))
  current.roles.Admin.actions = current.roles.Admin.actions.filter((key) => key !== 'work.milestoneSprints')
  assert.equal(parseAccess(JSON.stringify(current)).roles.Admin.actions.includes('work.milestoneSprints'), false)
})

test('DMS-14, DMS-16: the shared setting is read strictly — On only when exactly true, the from-day only when a real YYYY-MM-DD day; anything else is Off, and the default stores nothing', () => {
  assert.deepEqual(dpMilestoneSprintsOff, { on: false })
  for (const value of [undefined, null, '', 'on', true, 1, [], [{ on: true }], {}, { on: false }, { on: 'true' }, { on: 1 }, { on: 'yes' }, { from: '' }, { from: '2026-02-30' }, { from: '07.12.2026' }, { from: '2026-12-7' }, { from: 20261207 }, { on: false, from: 'x' }]) assert.equal(normalizeDpMilestoneSprints(value), undefined, JSON.stringify(value))
  assert.deepEqual(normalizeDpMilestoneSprints({ on: true }), { on: true })
  assert.deepEqual(normalizeDpMilestoneSprints({ on: true, from: '2026-12-01', other: 'x' }), { on: true, from: '2026-12-01' })
  assert.deepEqual(normalizeDpMilestoneSprints({ on: false, from: '2026-12-01' }), { on: false, from: '2026-12-01' })
  assert.deepEqual(normalizeDpMilestoneSprints({ on: true, from: 'soon' }), { on: true })
  assert.deepEqual(dpMilestoneSprintsOf(undefined), { on: false }); assert.deepEqual(dpMilestoneSprintsOf({ on: true }), { on: true })
})

test('DMS-17: the result gives the totals and names every item, and each changed story gets an audit detail with the release, milestone, done day, Sprints, States and when the DP data was fetched', async () => {
  const { result, done } = await start()
  assert.equal(result.value.text, '2 moved and closed, 1 IQOQ moved. Sample Service 3.1 · PRD 4 Dec 2026 · #101: moved to S24 and closed · Sample Service 3.1 · DT 10 Nov 2026 · #103: moved to S23 and closed · Sample Service 3.1 · IQOQ 4 Dec 2026 · #104: moved to S24')
  assert.deepEqual(done[0].audits.map((audit) => [audit.item.id, audit.detail]), [
    [101, 'Sample Service 3.1, PRD done 4 Dec 2026: Sprint p → S24, State Active → Closed; DP data fetched 2026-12-07T06:00:00.000Z.'],
    [103, 'Sample Service 3.1, DT done 10 Nov 2026: Sprint p → S23, State New → Closed; DP data fetched 2026-12-07T06:00:00.000Z.'],
    [104, 'Sample Service 3.1, IQOQ done 4 Dec 2026: Sprint p → S24, State New → New; DP data fetched 2026-12-07T06:00:00.000Z.'],
  ])
  for (const audit of done[0].audits) assert.ok(audit.detail.length <= 300)
  // Each audit is handed over as soon as its story is done, not only at the end.
  const { steps } = await start()
  assert.deepEqual(steps.map((audit) => audit.item.id), [101, 103, 104])
  const unknown = await start({ extra: { dpFetchedAt: '' } })
  assert.match(unknown.done[0].audits[0].detail, /DP data fetched time not known\.$/)
})

test('DMS-19: one story failing does not stop the others — a failed move leaves it unclosed, a close that fails after the move is “moved, not closed”, and the job counts as failed', async () => {
  // The move of PRD #101 is refused; the close of DT #103 is refused after its move.
  const azure = fakeAzure(board(), { failWrite: (id, change) => id === 101 ? 'TF401347: Invalid tree name' : id === 103 && change.state === 'Closed' ? 'A rule requires a Reason' : null })
  const { result, done } = await start({ azure })
  assert.deepEqual(azure.calls.writes.map(([id, change]) => [id, Object.keys(change)[0]]), [[101, 'iterationPath'], [103, 'iterationPath'], [103, 'state'], [103, 'state'], [104, 'iterationPath']], 'no close is tried after a failed move; the others go on')
  assert.equal(result.value.failed, true)
  assert.equal(result.value.text, '1 IQOQ moved, 2 failed. Sample Service 3.1 · PRD 4 Dec 2026 · #101: not changed — TF401347: Invalid tree name · Sample Service 3.1 · DT 10 Nov 2026 · #103: moved to S23, not closed — A rule requires a Reason · Sample Service 3.1 · IQOQ 4 Dec 2026 · #104: moved to S24')
  assert.equal(done[0].allConfirmed, false, 'the Time Writing connection is fetched again')
  assert.deepEqual(done[0].audits.map((audit) => audit.item.id), [103, 104], 'what was changed is recorded, also when its close failed')
  assert.match(done[0].audits[0].detail, /Sprint p → S23, State New → Active/)
  assert.deepEqual([azure.now.get(101).state, azure.now.get(101).iterationPath], ['Active', 'p'])
  // A write Azure DevOps took but that could not be read back: "not confirmed", and still in the audit trail.
  const lost = fakeAzure()
  const landed = lost.write
  lost.write = async (usedConfig, usedPat, id, change) => { const item = await landed(usedConfig, usedPat, id, change); if (id === 104) throw new Error(`#${id} was updated but could not be read back. Check it in Azure DevOps.`); return item }
  const unconfirmed = await start({ azure: lost })
  assert.match(unconfirmed.result.value.text, /#104: not confirmed — #104 was updated but could not be read back/)
  const audit = unconfirmed.done[0].audits.find((entry) => entry.item.id === 104)
  assert.match(audit.detail, /IQOQ done .*: tried Sprint → S24; not confirmed: #104 was updated but could not be read back/)
  assert.deepEqual(unconfirmed.steps.map((entry) => entry.item.id), [101, 103, 104])
  assert.equal(unconfirmed.done[0].allConfirmed, false)
})

test('DMS-20: the plan is worked out only while the switch is On or a page that shows it is open; the job uses the plan it is given and plans again only the releases it planned', async () => {
  // The job takes the plan it is given: an empty plan starts nothing and reads nothing.
  const none = await start({ extra: { plans: [] } })
  assert.deepEqual([none.started, none.azure.calls.reads.length], [false, 0])
  // Given the app's plan, it writes what that plan has due, as when it plans itself.
  const own = await start(), given = await start({ extra: { plans: own.planned[0].map((step) => step.plan).filter((plan, index, all) => all.indexOf(plan) === index) } })
  assert.deepEqual(given.azure.calls.writes, own.azure.calls.writes)
  const hook = readFileSync(new URL('../src/useDpMilestoneSprints.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.match(hook, /const needed = settings\.on \|\| wanted > 0/)
  assert.match(hook, /loaded && needed \? m\.dpMilestonePlan\(/, 'nothing is matched unless needed')
  assert.match(hook, /today, plans, featureOf: matcher\.featureOf/, 'the job gets the plan already worked out')
  const job = readFileSync(new URL('../src/dpMilestoneSprintsJob.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.match(job, /planOf\(input\.rows\.filter\(\(row\) => dueRows\.has\(row\.id\)\)/, 'only the planned releases are planned again')
  // Only the DP table asks for it among the boards; the Admin panel always does while open.
  const board = readFileSync(new URL('../src/pages/BoardPage.tsx', import.meta.url), 'utf8')
  assert.match(board, /useDpMilestoneView\(isDp, dpName\)/)
})
