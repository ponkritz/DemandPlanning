import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dailyFeatureMatcher, dpMilestoneJobDayKey, dpMilestoneMatchesKey, jobRanToday, markJobDay } from '../src/dpMilestoneMatches.ts'
import { dpMilestonePlan } from '../src/dpMilestoneSprints.ts'
import { startDpMilestoneSprintsJob } from '../src/dpMilestoneSprintsJob.ts'
import { dpMilestoneLastRunKey, dpMilestoneSprintsJobKey, milestoneJobKeyOf, readLastRun, saveLastRun } from '../src/dpMilestoneLastRun.ts'
import { listJobs, runInBackground } from '../src/backgroundJobs.ts'

// DMS-21 (TC-DMS-15): each DP release's Feature is matched once a day per person and kept in this browser; the job runs
// once a day. All data is synthetic.
const item = (id, type, title, state = 'Active', extra = {}) => ({ key: `o/p/${id}`, id, organization: 'o', project: 'p', title, workItemType: type, state, assignedTo: '', areaPath: 'p', iterationPath: 'p', fields: {}, ...extra })
const done = { 'Custom.DRPCDate': '2026-12-04', 'Custom.DRPCStatus': 'Done' }
const release = (id, name = 'Sample Service', version = '3.1') => item(id, 'Release', `${name} ${version}`, 'Active', { fields: { 'Custom.PsName': name, 'Custom.Release': version, 'Custom.SourceProgram': 'Art-X', ...done } })
const feature = (id = 100, name = 'Sample Service') => item(id, 'Feature', `Art-X | ${name} | 3.1`)
const prd = (id = 101, parentId = 100) => item(id, 'User Story', 'PRD : Review', 'Active', { parentId })
const sprint = { name: 'S24', path: 'p\\2026\\S24', attributes: { startDate: '2026-11-30T00:00:00Z', finishDate: '2026-12-13T00:00:00Z' }, teamConfigured: true }
const memory = (text = null) => { const map = new Map(text == null ? [] : [[dpMilestoneMatchesKey, text]]); return { map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) } }
const plan = ({ rows = [release(1)], board = [feature(), prd()], storage, today = '2026-12-07', threshold = 80, epicIds = [] }) => {
  const matcher = dailyFeatureMatcher({ board, epicIds, threshold, today, storage })
  const plans = dpMilestonePlan({ rows, board, featureOf: matcher.featureOf, iterations: [sprint], settings: {}, today, threshold })
  matcher.save()
  return { plans, matchedNow: matcher.matchedNow() }
}

test('DMS-21: a release’s Feature is matched once a day and kept; later plans that day use it, with the same result', () => {
  const storage = memory()
  const first = plan({ storage })
  assert.equal(first.matchedNow, 1)
  assert.deepEqual([first.plans[0].feature.id, first.plans[0].entries[0].text], [100, 'PRD #101 to move to S24 and close'])
  const kept = JSON.parse(storage.map.get(dpMilestoneMatchesKey))
  assert.deepEqual(Object.values(kept.matches), [{ f: 100 }])
  assert.deepEqual([kept.day, kept.threshold, kept.epics, kept.features], ['2026-12-07', 80, '', 1])
  // Same day, a fresh copy of the board (a later fetch): nothing matched again, the same plan.
  const again = plan({ board: [feature(), prd()], storage })
  assert.deepEqual([again.matchedNow, again.plans[0].feature.id, again.plans[0].entries[0].text], [0, 100, 'PRD #101 to move to S24 and close'])
  // The kept match decides, even when the titles would no longer match: it is a match of the day.
  assert.equal(plan({ board: [item(100, 'Feature', 'Renamed'), prd()], storage }).plans[0].feature.id, 100)
})

test('DMS-21: the matches are made again on a new day, with another threshold or Epics, for a new release, or when the kept Feature is gone', () => {
  const storage = memory()
  plan({ storage })
  assert.equal(plan({ storage, today: '2026-12-08' }).matchedNow, 1, 'a new day')
  assert.equal(plan({ storage, today: '2026-12-08', threshold: 90 }).matchedNow, 1, 'another threshold')
  assert.equal(plan({ storage, today: '2026-12-08', threshold: 90, epicIds: [7] }).matchedNow, 1, 'other Epics')
  const day = memory(); plan({ storage: day })
  assert.equal(plan({ storage: day, rows: [release(1), release(2, 'Other Service', '1.0')] }).matchedNow, 1, 'only the new release')
  const gone = plan({ storage: day, board: [item(100, 'Feature', 'Art-X | Sample Service | 3.1', 'Removed'), feature(200), prd(201, 200)] })
  assert.deepEqual([gone.matchedNow > 0, gone.plans[0].feature.id], [true, 200], 'its Feature Removed: matched again')
})

test('DMS-21: "no Feature matched" is kept while the board has as many Features; a Feature added makes it match again', () => {
  const storage = memory()
  const none = plan({ storage, board: [item(300, 'Feature', 'Unrelated')] })
  assert.deepEqual([none.plans[0].skipped, none.matchedNow], ['no Feature matched', 1])
  assert.equal(plan({ storage, board: [item(300, 'Feature', 'Unrelated')] }).matchedNow, 0)
  const added = plan({ storage, board: [item(300, 'Feature', 'Unrelated'), feature(), prd()] })
  assert.deepEqual([added.matchedNow, added.plans[0].feature.id], [1, 100])
})

test('DMS-21: a malformed kept record is ignored; only release keys, IDs and numbers are kept', () => {
  for (const text of ['{', '[]', '{"day":"2026-12-07"}', JSON.stringify({ day: '2026-12-07', threshold: 80, epics: '', features: 1, matches: { x: { f: 'a', t: [-1] } } })]) {
    const storage = memory(text)
    assert.equal(plan({ storage }).plans[0].feature.id, 100, text)
  }
  const storage = memory(); plan({ storage })
  assert.doesNotMatch(storage.map.get(dpMilestoneMatchesKey), /Review|Art-X|token|pat/i, 'no titles, no secrets')
  // A storage that refuses writes: the plan is still made, matched again next time.
  assert.equal(plan({ storage: { getItem: () => null, setItem: () => { throw new Error('full') } } }).plans[0].feature.id, 100)
})

test('DMS-21: the job runs once a day per person — the day is kept after its check, whether something was due or not', async () => {
  const storage = memory()
  assert.equal(jobRanToday('2026-12-07', storage), false)
  markJobDay('2026-12-07', storage)
  assert.deepEqual([jobRanToday('2026-12-07', storage), jobRanToday('2026-12-08', storage), storage.map.get(dpMilestoneJobDayKey)], [true, false, '2026-12-07'])
  const base = { config: { organization: 'o', project: 'p', baseUrl: 'https://dev.azure.com/o' }, pat: 'x', rows: [release(1)], board: [feature(), prd()], iterations: [sprint], epicIds: [], threshold: 80, dpFetchedAt: '', today: '2026-12-07', onDone: () => undefined }
  let checked = 0
  assert.equal(startDpMilestoneSprintsJob({ ...base, plans: [], onChecked: () => checked++ }), false)
  assert.equal(checked, 1, 'nothing due: checked')
  // Started: the day counts as done once the job read what it needed, not while it runs or when a read failed.
  let work, stopped = 0
  const started = { ...base, onChecked: () => checked++, onStopped: (steps) => { stopped += steps.length }, run: (_key, _label, job) => { work = job; return true } }
  startDpMilestoneSprintsJob({ ...started, readIterations: async () => { throw new Error('offline') } })
  assert.equal(checked, 1, 'started: not checked yet')
  await assert.rejects(work(() => undefined), /offline/)
  assert.deepEqual([checked, stopped], [1, 1], 'a failed read: the day stays open and the step is due again')
  startDpMilestoneSprintsJob({ ...started, readIterations: async () => [sprint], read: async () => [{ ...prd(), state: 'Closed' }], readChildren: async () => [] })
  await work(() => undefined)
  assert.equal(checked, 2, 'read: checked')
  startDpMilestoneSprintsJob({ ...base, onChecked: () => checked++, run: () => false })
  assert.equal(checked, 2, 'not started (another job runs): not checked, tried again at the next fetch')
  const hook = readFileSync(new URL('../src/useDpMilestoneSprints.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.match(hook, /!settings\.on \|\| m\.jobRanToday\(today, undefined, stream\)\) return/)
  assert.match(hook, /onChecked: \(\) => m\.markJobDay\(today, undefined, stream\)/)
  assert.match(hook, /featureOf: matcher\.featureOf, iterations: loaded/)
})

test('STR-28: a copy of Digital Platform keeps its own milestone Sprints day, last run and job key; DP keeps its keys (TC-STR-28)', async () => {
  const copy = 'DP-EU', day = '2026-12-07', storage = memory()
  // Digital Platform keeps its keys and its job key, unchanged.
  assert.deepEqual([dpMilestoneMatchesKey, dpMilestoneJobDayKey, dpMilestoneLastRunKey, dpMilestoneSprintsJobKey], ['demand-planning-dp-milestone-matches-v1', 'demand-planning-dp-milestone-job-day-v1', 'demand-planning-dp-milestone-last-run-v1', 'dp:milestone-sprints'])
  assert.equal(milestoneJobKeyOf(), 'dp:milestone-sprints')
  assert.equal(milestoneJobKeyOf('DP'), 'dp:milestone-sprints')
  assert.equal(milestoneJobKeyOf(copy), `dp:milestone-sprints:${copy}`)
  // The day: marking the copy does not mark DP, and marking DP does not mark the copy.
  markJobDay(day, storage, copy)
  assert.deepEqual([jobRanToday(day, storage, copy), jobRanToday(day, storage), jobRanToday(day, storage, 'DP')], [true, false, false])
  assert.equal(storage.map.get(`${dpMilestoneJobDayKey}:${copy}`), day)
  assert.equal(storage.map.has(dpMilestoneJobDayKey), false)
  const other = memory()
  markJobDay(day, other)
  assert.deepEqual([jobRanToday(day, other), jobRanToday(day, other, copy)], [true, false])
  assert.equal(other.map.get(dpMilestoneJobDayKey), day, 'DP: the key it always had')
  // The daily match: kept under the copy's own key.
  const matcher = dailyFeatureMatcher({ board: [feature(), prd()], epicIds: [], threshold: 80, today: day, storage, stream: copy })
  matcher.featureOf('k', [release(1)]); matcher.save()
  assert.equal(storage.map.has(`${dpMilestoneMatchesKey}:${copy}`), true)
  assert.equal(storage.map.has(dpMilestoneMatchesKey), false, 'DP’s matches untouched')
  // The last run: separate records; a copy's running record never names DP's Background jobs entry.
  const now = new Date('2026-12-08T09:14:03.120Z')
  saveLastRun({ state: 'checked', result: 'Nothing due' }, 'Lena Example', { storage, now, stream: copy })
  assert.equal(readLastRun(storage, copy).result, 'Nothing due')
  assert.equal(readLastRun(storage), null, 'DP has no record')
  assert.equal(storage.map.has(dpMilestoneLastRunKey), false)
  saveLastRun({ state: 'done', result: '1 moved and closed' }, 'Lena Example', { storage, now })
  assert.deepEqual([readLastRun(storage).result, readLastRun(storage, copy).result], ['1 moved and closed', 'Nothing due'])
  let finish
  runInBackground(dpMilestoneSprintsJobKey, 'Digital Platform milestone Sprints', () => new Promise((resolve) => { finish = resolve }))
  const dpJob = listJobs().find((entry) => entry.key === dpMilestoneSprintsJobKey).id
  saveLastRun({ state: 'running', result: '' }, 'Lena Example', { storage, now, stream: copy })
  assert.equal(readLastRun(storage, copy).job, undefined, 'not DP’s entry')
  saveLastRun({ state: 'running', result: '' }, 'Lena Example', { storage, now })
  assert.equal(readLastRun(storage).job, dpJob)
  finish({ text: 'ok' })
  // The job: its own Background jobs entry (key and label); DP's unchanged.
  const base = { config: { organization: 'o', project: 'p', baseUrl: 'https://dev.azure.com/o' }, pat: 'x', rows: [release(1)], board: [feature(), prd()], iterations: [sprint], epicIds: [], threshold: 80, dpFetchedAt: '', today: day, onDone: () => undefined }
  const seen = []
  const run = (key, label) => { seen.push([key, label]); return true }
  startDpMilestoneSprintsJob({ ...base, run })
  startDpMilestoneSprintsJob({ ...base, run, stream: 'DP' })
  startDpMilestoneSprintsJob({ ...base, run, stream: copy })
  assert.deepEqual(seen, [['dp:milestone-sprints', 'Digital Platform milestone Sprints'], ['dp:milestone-sprints', 'Digital Platform milestone Sprints'], [`dp:milestone-sprints:${copy}`, `${copy} milestone Sprints`]])
})
