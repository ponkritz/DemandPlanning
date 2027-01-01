import test from 'node:test'
import assert from 'node:assert/strict'
import { datedMilestones, dayText, dpMilestonePlan, isDue, milestoneOfTitle, planText, planTotals, sprintHoldingDay, sprintsOf, totalsText } from '../src/dpMilestoneSprints.ts'
import { dpBoardCandidates } from '../src/dpBoardMatch.ts'

// DMS-01…DMS-09, DMS-16, DMS-18 (TC-DMS-…): the plan of DP milestone Sprints — pure, from data already loaded. All
// data is synthetic: one DP release row (read only), its Feature with the milestone User Stories on the Time Writing
// connection, and the Sprints of that connection.
const item = (id, type, title, state, extra = {}) => ({ key: `o/p/${id}`, id, organization: 'o', project: 'p', title, workItemType: type, state, assignedTo: '', areaPath: 'p', iterationPath: 'p', fields: {}, ...extra })
const done = { 'Custom.DRPCDate': '2026-12-04T00:00:00Z', 'Custom.DRPCStatus': 'Done', 'Custom.DRfHDate': '2026-12-20', 'Custom.DRfHStatus': 'Planned', 'Custom.DDTDate': '2026-11-10', 'Custom.DDTStatus': 'Done' }
const release = (id, fields = done, name = 'Sample Service', version = '3.1') => item(id, 'Release', `${name} ${version}`, 'Active', { fields: { 'Custom.PsName': name, 'Custom.Release': version, 'Custom.SourceProgram': 'Art-X', ...fields } })
const sprint = (name, start, finish, extra = {}) => ({ name, path: `p\\2026\\${name}`, attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${finish}T00:00:00Z` }, teamConfigured: true, ...extra })
const year = { name: '2026', path: 'p\\2026', attributes: { startDate: '2026-01-01T00:00:00Z', finishDate: '2026-12-31T00:00:00Z' } }
const s23 = sprint('S23', '2026-11-02', '2026-11-15'), s24 = sprint('S24', '2026-11-30', '2026-12-13')
const iterations = [year, s23, s24]
const feature = item(100, 'Feature', 'Art-X | Sample Service | 3.1', 'Active')
const story = (id, title, state = 'Active', extra = {}) => item(id, 'User Story', title, state, { parentId: 100, ...extra })
const stories = () => [story(101, 'PRD : Review of Deliverables  (S-3.1.0.0)'), story(102, 'SFV : Review of Deliverables  (S-3.1.0.0)'), story(103, 'DT : Review of Deliverables (S-3.1.0.0)', 'New'), story(104, 'IQOQ : Review of Deliverables (S-3.1.0.0)', 'New')]
const today = '2026-12-07'
const plan = ({ rows = [release(1)], board = [feature, ...stories()], sprints = iterations, settings = {}, day = today } = {}) => dpMilestonePlan({ rows, board, candidates: dpBoardCandidates(board), iterations: sprints, settings, today: day })
const entryOf = (plans, kind) => plans[0].entries.filter((entry) => entry.milestone === kind)
const texts = (plans) => plans[0].entries.map((entry) => entry.text)

test('DMS-01: PRD, SFV and DT come from DRPC, DRfH and DDT of the DP query; IQOQ has no date; a release is planned once, whatever its rows', () => {
  assert.deepEqual(datedMilestones.map((entry) => [...entry]), [['PRD', 'DRPCDate', 'DRPCStatus'], ['SFV', 'DRfHDate', 'DRfHStatus'], ['DT', 'DDTDate', 'DDTStatus']])
  const plans = plan({ rows: [release(1), release(2), release(3, done, 'Other Service', '1.0')] })
  assert.deepEqual(plans.map((entry) => [entry.name, entry.rowIds]), [['Sample Service 3.1', [1, 2]], ['Other Service 1.0', [3]]])
  assert.deepEqual(plans[0].entries.map((entry) => entry.milestone), ['PRD', 'SFV', 'DT', 'IQOQ'])
  assert.equal(plans[0].feature.id, 100)
  // DRPE (RPE) has no User Story looked after, even when done.
  assert.deepEqual(plan({ rows: [release(1, { ...done, 'Custom.DRPEDate': '2026-12-01', 'Custom.DRPEStatus': 'Done' })] })[0].entries.map((entry) => entry.milestone), ['PRD', 'SFV', 'DT', 'IQOQ'])
})

test('DMS-02: a milestone is done when its Status is Done; its Date, read as its UTC day, gives the Sprint — without a usable date the story is closed where it is; not Done, nothing is due and the reason is shown', () => {
  const prd = (fields, day = today) => entryOf(plan({ rows: [release(1, { ...done, ...fields })], day }), 'PRD')[0]
  assert.deepEqual([prd({}).day, prd({}).close], ['2026-12-04', true])
  assert.equal(prd({ 'Custom.DRPCStatus': ' d o n e ' }).day, '2026-12-04', 'case and spaces ignored')
  assert.equal(prd({ 'Custom.DRPCDate': '2026-12-04T23:30:00Z' }).day, '2026-12-04', 'the UTC day of a date and time')
  for (const [fields, why] of [[{ 'Custom.DRPCStatus': 'Planned' }, 'PRD: Planned'], [{ 'Custom.DRPCStatus': '' }, 'PRD: no status']]) {
    const entry = prd(fields)
    assert.deepEqual([entry.skipped, entry.close, entry.moveTo, isDue(entry)], [why, false, undefined, false], why)
    assert.equal(entry.text, `PRD #101 Active · p — ${why}`)
  }
  // Status Done is enough to close: with no date, an unreadable one or a day in the future the story is closed where it
  // is — not moved (nothing goes into a future Sprint) — and the text says why.
  for (const [fields, why] of [
    [{ 'Custom.DRPCDate': '' }, 'PRD: Done without a date'], [{ 'Custom.DRPCDate': 'TBD' }, 'PRD: Done without a date'],
    [{ 'Custom.DRPCDate': '2026-12-08' }, 'PRD: Done on 8 Dec 2026, a day in the future'],
  ]) {
    const entry = prd(fields)
    assert.deepEqual([entry.skipped, entry.close, entry.moveTo, entry.day, isDue(entry)], [undefined, true, undefined, undefined, true], why)
    assert.equal(entry.text, `PRD #101 to close (not moved — ${why})`)
  }
  // Done without a date but with an open Task: still not closed (DMS-09).
  const busy = entryOf(plan({ rows: [release(1, { ...done, 'Custom.DRPCDate': '' })], board: [feature, ...stories(), item(105, 'Task', 'task', 'Active', { parentId: 101 })] }), 'PRD')[0]
  assert.deepEqual([busy.close, busy.moveTo, busy.text], [false, undefined, 'PRD #101 Active · p — not closed: 1 open Task'])
  // A Done row without a date and one with a date: the dated one gives the Sprint.
  assert.equal(entryOf(plan({ rows: [release(1), release(2, { ...done, 'Custom.DRPCDate': '' })] }), 'PRD')[0].moveTo, 'p\\2026\\S24')
  // The from-day (DMS-16) still leaves a dated milestone done before it alone; an undated one cannot be compared and is closed.
  assert.equal(entryOf(plan({ settings: { from: '2026-12-05' } }), 'PRD')[0].skipped, 'PRD: done before 5 Dec 2026 — not handled')
  assert.equal(entryOf(plan({ rows: [release(1, { ...done, 'Custom.DRPCDate': '' })], settings: { from: '2026-12-05' } }), 'PRD')[0].close, true)
  assert.equal(prd({ 'Custom.DRPCDate': '2026-12-08' }, '2026-12-08').close, true, 'done today counts')
  // Two rows of one release that give different done days: nothing on a guess.
  const two = entryOf(plan({ rows: [release(1), release(2, { ...done, 'Custom.DRPCDate': '2026-12-01' })] }), 'PRD')[0]
  assert.equal(two.skipped, 'PRD: its rows give different done days (1 Dec 2026 and 4 Dec 2026)')
  assert.equal(dayText('2026-12-04'), '4 Dec 2026')
})

test('DMS-03: the stories are looked for under the release’s matched Feature; no Feature, or two that match equally, is skipped', () => {
  const none = plan({ board: [item(100, 'Feature', 'Something unrelated', 'Active'), ...stories()] })
  assert.deepEqual([none[0].skipped, none[0].entries, none[0].feature], ['no Feature matched', [], undefined])
  assert.equal(planText(none[0]), 'Milestone User Stories: no Feature matched')
  const tie = plan({ board: [feature, item(200, 'Feature', 'Art-X | Sample Service | 3.1', 'Active'), ...stories()] })
  assert.match(tie[0].skipped, /^2 Features match: #\d+ and #\d+$/); assert.deepEqual(tie[0].entries, [])
  assert.deepEqual(planTotals([...none, ...tie]), { close: 0, closeOnly: 0, moveOnly: 0, iqoq: 0, skipped: 2 })
})

test('DMS-04: the story of a milestone is the direct child User Story whose title starts with its name as a whole word; none or two are skipped; every IQOQ story counts', () => {
  for (const [title, kind] of [['PRD - Review of Deliverables', 'PRD'], ['PRD : Review of Deliverables (Service 5.2)', 'PRD'], ['prd review', 'PRD'], ['  SFV: Review', 'SFV'], ['DT : Review', 'DT'], ['IQOQ : Review', 'IQOQ'], ['IOQO review', 'IQOQ'], ['IQ/OQ review', 'IQOQ'], ['IQ-OQ review', 'IQOQ'], ['IQ OQ review', 'IQOQ'],
    ['DTX : Review', undefined], ['PRD2 review', undefined], ['Review of PRD', undefined], ['SFVs', undefined], ['', undefined]]) assert.equal(milestoneOfTitle(title), kind, title)
  // Not a direct child, not a User Story, Removed: not the milestone's story.
  const board = [feature, story(101, 'PRD : Review', 'Removed'), item(107, 'Task', 'PRD : Review', 'Active', { parentId: 100 }), story(108, 'PRD : Review', 'Active', { parentId: 999 }), story(102, 'SFV : a'), story(109, 'SFV : b'), story(103, 'DT : Review')]
  const plans = plan({ board })
  assert.equal(entryOf(plans, 'PRD')[0].skipped, 'no PRD User Story under Feature #100')
  assert.equal(entryOf(plans, 'SFV')[0].skipped, '2 SFV User Stories: #102 and #109')
  assert.equal(entryOf(plans, 'DT')[0].story.id, 103)
  assert.equal(entryOf(plans, 'IQOQ')[0].skipped, 'no IQOQ User Story under Feature #100')
  // One Feature with two IQOQ stories (one per region): both are looked after.
  const both = plan({ board: [feature, ...stories(), story(105, 'IQOQ : Review of Deliverables (S-3.1.0.0) - China', 'New')] })
  assert.deepEqual(entryOf(both, 'IQOQ').map((entry) => [entry.story.id, entry.moveTo, entry.close]), [[104, 'p\\2026\\S24', false], [105, 'p\\2026\\S24', false]])
})

test('DMS-05: the Sprint of a done day holds it (both ends); a finished Sprint counts; a day between Sprints stays in the last Sprint before it; several Sprints or none are not guessed', () => {
  assert.deepEqual(sprintsOf(iterations).map((entry) => entry.name), ['S23', 'S24'], 'a dated iteration with dated ones below it is no Sprint')
  const name = (day, list = iterations) => { const held = sprintHoldingDay(list, day); return held.sprint ? `${held.sprint.name}${held.gap ? ' (gap)' : ''}` : held.many ? `many: ${held.many.map((entry) => entry.name).join(', ')}` : 'none' }
  assert.equal(name('2026-11-02'), 'S23', 'its first day'); assert.equal(name('2026-11-15'), 'S23', 'its last day'); assert.equal(name('2026-11-10'), 'S23', 'a finished Sprint')
  assert.equal(name('2026-11-16'), 'S23 (gap)'); assert.equal(name('2026-11-29'), 'S23 (gap)'); assert.equal(name('2026-11-30'), 'S24')
  assert.equal(name('2026-12-20'), 'S24 (gap)', 'after the last Sprint: the last one')
  assert.equal(name('2026-11-01'), 'none', 'before the first Sprint')
  assert.equal(name('2026-11-10', []), 'none')
  // The team's own Sprint first; two that fit are reported.
  const other = sprint('Other team S23', '2026-11-02', '2026-11-15', { teamConfigured: false, path: 'p\\Other\\S23' })
  assert.equal(name('2026-11-10', [...iterations, other]), 'S23')
  assert.equal(name('2026-11-10', [...iterations, sprint('S23b', '2026-11-09', '2026-11-22')]), 'many: S23, S23b')
  // In the plan: the gap is said; several Sprints skip the story.
  const gap = entryOf(plan({ rows: [release(1, { ...done, 'Custom.DDTDate': '2026-11-20' })] }), 'DT')[0]
  assert.deepEqual([gap.moveTo, gap.close, gap.text], ['p\\2026\\S23', true, 'DT #103 to move to S23 (no Sprint on 20 Nov 2026: the last one before it) and close'])
  const many = entryOf(plan({ sprints: [...iterations, sprint('S23b', '2026-11-09', '2026-11-22')] }), 'DT')[0]
  // Several Sprints or none: no Sprint is guessed — the story is closed where it is (DMS-06), not moved.
  assert.deepEqual([many.skipped, many.moveTo, many.close, many.text], [undefined, undefined, true, 'DT #103 to close (not moved — DT 10 Nov 2026: 2 Sprints fit it (S23, S23b))'])
  const noSprint = entryOf(plan({ sprints: [] }), 'DT')[0]
  assert.deepEqual([noSprint.moveTo, noSprint.close, noSprint.text], [undefined, true, 'DT #103 to close (not moved — DT 10 Nov 2026: no Sprint on or before it)'])
})

test('DMS-06: the open story of a done PRD, SFV or DT is moved to the Sprint of the done day and closed; already there, it is only closed', () => {
  const plans = plan()
  assert.deepEqual(texts(plans), ['PRD #101 to move to S24 and close', 'SFV #102 Active · p — SFV: Planned', 'DT #103 to move to S23 and close', 'IQOQ #104 to move to S24 — then verify and close'])
  assert.deepEqual(plans[0].entries.map((entry) => [entry.milestone, entry.moveTo ?? null, entry.close, isDue(entry)]), [['PRD', 'p\\2026\\S24', true, true], ['SFV', null, false, false], ['DT', 'p\\2026\\S23', true, true], ['IQOQ', 'p\\2026\\S24', false, true]])
  assert.deepEqual(planTotals(plans), { close: 2, closeOnly: 0, moveOnly: 0, iqoq: 1, skipped: 1 })
  assert.equal(totalsText(planTotals(plans)), '2 User Stories to move and close, 1 IQOQ to move, 1 skipped')
  const there = plan({ board: [feature, story(101, 'PRD : Review', 'Active', { iterationPath: 'P\\2026\\s24' }), ...stories().slice(1)] })
  assert.deepEqual([entryOf(there, 'PRD')[0].moveTo, entryOf(there, 'PRD')[0].close, entryOf(there, 'PRD')[0].text], [undefined, true, 'PRD #101 to close (S24)'])
})

test('DMS-07: every open IQOQ story follows the latest Sprint of the done PRD, SFV and DT, forward only, and is never closed', () => {
  // PRD done in S24, DT in S23: the later Sprint.
  assert.deepEqual(entryOf(plan(), 'IQOQ').map((entry) => [entry.moveTo, entry.close, entry.sprint.name]), [['p\\2026\\S24', false, 'S24']])
  // Only DT done: S23. Already there or in a later Sprint: not moved; never closed.
  const onlyDt = { ...done, 'Custom.DRPCStatus': 'Planned' }
  assert.equal(entryOf(plan({ rows: [release(1, onlyDt)] }), 'IQOQ')[0].moveTo, 'p\\2026\\S23')
  for (const path of ['p\\2026\\S23', 'p\\2026\\S24']) {
    const entry = entryOf(plan({ rows: [release(1, onlyDt)], board: [feature, ...stories().slice(0, 3), story(104, 'IQOQ : Review', 'Active', { iterationPath: path })] }), 'IQOQ')[0]
    assert.deepEqual([entry.moveTo, entry.close, isDue(entry), entry.text], [undefined, false, false, `IQOQ #104 Active · ${path.slice(-3)} — verify and close`], path)
  }
  // Nothing done: left where it is, with the reason.
  const none = entryOf(plan({ rows: [release(1, { ...onlyDt, 'Custom.DDTStatus': 'Planned' })] }), 'IQOQ')[0]
  assert.deepEqual([none.moveTo, none.skipped], [undefined, 'none of PRD, SFV, DT done with a Sprint'])
})

test('DMS-08: a milestone story that is not New or Active is never changed, and an open one moved by hand is still moved to the Sprint of the done day', () => {
  for (const state of ['Closed', 'Resolved', 'In Review']) {
    const plans = plan({ board: [feature, story(101, 'PRD : Review', state, { iterationPath: 'p\\2026\\S23' }), story(104, 'IQOQ : Review', state)] })
    for (const kind of ['PRD', 'IQOQ']) { const entry = entryOf(plans, kind)[0]; assert.deepEqual([entry.moveTo, entry.close, entry.skipped, isDue(entry)], [undefined, false, undefined, false], `${kind} ${state}`) }
    assert.equal(entryOf(plans, 'PRD')[0].text, `PRD #101 ${state} · S23`)
  }
  const byHand = entryOf(plan({ board: [feature, story(101, 'PRD : Review', 'Active', { iterationPath: 'p\\2026\\S23' })] }), 'PRD')[0]
  assert.deepEqual([byHand.moveTo, byHand.close], ['p\\2026\\S24', true])
})

test('DMS-09: an unfinished child Task keeps the story open — moved, not closed; finished and Removed Tasks do not', () => {
  const task = (id, state) => item(id, 'Task', `task ${id}`, state, { parentId: 103 })
  const withTasks = (...tasks) => entryOf(plan({ board: [feature, ...stories(), ...tasks] }), 'DT')[0]
  const one = withTasks(task(106, 'Active'))
  assert.deepEqual([one.moveTo, one.close, one.skipped, isDue(one), one.text], ['p\\2026\\S23', false, 'not closed: 1 open Task', true, 'DT #103 to move to S23, not closed: 1 open Task'])
  assert.equal(withTasks(task(106, 'Active'), task(107, 'New')).skipped, 'not closed: 2 open Tasks')
  for (const state of ['Closed', 'Resolved', 'Completed', 'Done', 'Removed']) assert.equal(withTasks(task(106, state)).close, true, state)
  // Already in its Sprint with an open Task: nothing is due.
  const there = entryOf(plan({ board: [feature, story(103, 'DT : Review', 'Active', { iterationPath: 'p\\2026\\S23' }), task(106, 'Active')] }), 'DT')[0]
  assert.deepEqual([there.moveTo, there.close, isDue(there)], [undefined, false, false])
  assert.deepEqual(planTotals(plan({ board: [feature, ...stories(), task(106, 'Active')] })), { close: 1, closeOnly: 0, moveOnly: 1, iqoq: 1, skipped: 1 })
  assert.equal(totalsText({ close: 1, closeOnly: 0, moveOnly: 1, iqoq: 0, skipped: 0 }), '1 User Story to move and close, 1 to move, not close, 0 IQOQ to move, 0 skipped')
})

test('DMS-16: with “Only milestones done on or after”, a milestone done before that day is left alone with the reason', () => {
  const plans = plan({ settings: { from: '2026-12-01' } })
  assert.equal(entryOf(plans, 'DT')[0].skipped, 'DT: done before 1 Dec 2026 — not handled')
  assert.deepEqual([entryOf(plans, 'PRD')[0].close, entryOf(plans, 'DT')[0].close, isDue(entryOf(plans, 'DT')[0])], [true, false, false])
  assert.equal(entryOf(plan({ settings: { from: '2026-12-04' } }), 'PRD')[0].close, true, 'done on that day counts')
  assert.equal(entryOf(plan({ settings: {} }), 'DT')[0].close, true, 'empty: every done milestone')
})

test('DMS-18: the text of the DP table’s column is the plan — each milestone’s story, State and Sprint, what is due or why not', () => {
  assert.equal(planText(undefined), '')
  assert.equal(planText(plan()[0]), 'PRD #101 to move to S24 and close · SFV #102 Active · p — SFV: Planned · DT #103 to move to S23 and close · IQOQ #104 to move to S24 — then verify and close')
  const closed = plan({ board: [feature, story(101, 'PRD : Review', 'Closed', { iterationPath: 'p\\2026\\S24' }), story(104, 'IQOQ : Review', 'Active', { iterationPath: 'p\\2026\\S24' })] })
  assert.equal(planText(closed[0]), 'PRD #101 Closed · S24 · no SFV User Story under Feature #100 · no DT User Story under Feature #100 · IQOQ #104 Active · S24 — verify and close')
})
