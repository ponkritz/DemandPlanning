import test from 'node:test'
import assert from 'node:assert/strict'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { listEntries, readTextAt, readTextFile } from '../src/gitStorage.ts'
import { commitFiles, readBlobs } from '../src/gitTrees.ts'
import { saveStamp, writeQueuedText } from '../src/gitSaveQueue.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { checkedPath, checkJobKey, checkJobLabel, checkProgress, mergeStoreText, parseChecked, parsePersonFile, resetStore, serializeChecked, startWeeklyCheck } from '../src/piReviewStore.ts'

// DSC-10, DSC-07, DSC-09 (TC-DSC-34…TC-DSC-36): the weekly check at app start (startWeeklyCheck) against a fake GitHub
// (e2e/fakeGitHub.mjs), a fake Discussion reader and a fake Background jobs runner that runs the work it is given.
// TC-DSC-19 (pi-review-store.test.mjs) covers the unusable check record. Synthetic names and data only.
const ana = 'Ana Silva', ben = 'Ben Okafor'
const reviewText = (pi = 'PI 26.4', learnings = 'Calibrate first') => buildReviewComment({ learnings, struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 27.1', mode: 'Review Offline', remarks: '', reviewedPi: pi })

// A Git storage on the fake GitHub, as useGitStorage's thin wrappers give it (as in pi-review-store.test.mjs).
const config = { owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }
function storeGit(gh, extra = {}) {
  const at = (path) => ({ ...config, path })
  return {
    scope: `scope-${Math.random()}`, writeBlock: '',
    list: async (folder) => (await listEntries(at(folder), 't', gh.fetch)).map(({ name, sha, type }) => ({ name, sha, type })),
    readBlobs: (shas) => readBlobs(config, 't', shas, gh.fetch),
    read: async (path) => ({ text: (await readTextFile(at(path), 't', gh.fetch)).text }),
    readAt: (path, commit) => readTextAt(at(path), 't', commit, gh.fetch),
    queue: async (path, text, message) => writeQueuedText(at(path), 't', { text, base: null, at: saveStamp(), message, merge: mergeStoreText }, gh.fetch),
    commit: (build) => commitFiles(config, 't', build, gh.fetch),
    ...extra,
  }
}
const item = (id, type, iterationPath, extra = {}) => ({ id, key: `k${id}`, workItemType: type, state: 'Active', iterationPath, title: `Feature ${id}`, assignedTo: ana, commentCount: 1, changedDate: '2026-11-20T00:00:00Z', ...extra })
// The fetched items: Features of PI 26.4 and PI 27.1 (offered), one of PI 26.2 (ended before "PI Review starts from",
// 21 Sep 2026) and a User Story — only the first three are the weekly check's.
const items = [item(8000, 'Feature', 'P\\PI 2026.4'), item(8001, 'Feature', 'P\\PI 2026.4'), item(8002, 'Feature', 'P\\PI 2027.1'), item(8003, 'Feature', 'P\\PI 2026.2'), item(8004, 'User Story', 'P\\PI 2026.4')]
const now = new Date('2026-12-12T09:00:00Z')
const daysAgo = (days) => new Date(now.getTime() - days * 86_400_000).toISOString()
const recordOf = (extra = {}) => serializeChecked({ schema: 1, kind: 'pi-review-checked', features: {}, ...extra })
const envOf = (git, extra = {}) => ({ email: '', name: ana, viewingAs: '', isSample: false, config: { organization: 'o', project: 'p', team: 't' }, pat: 'x', items, addAudit: () => undefined, reviewGit: git, ...extra })
// The Background jobs runner (runInBackground's shape): records the job and runs its work; `started` is what it answers.
function jobs(started = true) {
  const runs = []
  return { runs, run: (key, label, work) => { const lines = []; runs.push({ key, label, lines, done: started ? work((line) => lines.push(line)) : null }); return started } }
}
const depsOf = (runner, reads, extra = {}) => ({ iterations: async () => null, read: async (id) => { reads.push(id); return { capped: false, comments: [{ id: id * 10 + 1, text: reviewText(id === 8002 ? 'PI 27.1' : 'PI 26.4'), author: id % 2 ? ben : ana, date: '2026-11-10T10:00:00Z' }] } }, rateWait: () => null, run: runner.run, now: () => now, ...extra })

test('DSC-10, DSC-09: when the last check is 7 days old or more, or there is none, the app starts the weekly check as a background job — it checks the Features of the PIs PI Review offers and writes lastCheck with the date and the name (TC-DSC-34)', async () => {
  for (const [label, files] of [['no check record', {}], ['a last check 8 days ago', { [checkedPath]: recordOf({ lastCheck: { at: daysAgo(8), by: ben } }) }], ['a last check exactly 7 days ago', { [checkedPath]: recordOf({ lastCheck: { at: daysAgo(7), by: ben } }) }]]) {
    resetStore()
    const gh = fakeGitHub({ files })
    const runner = jobs(), reads = []
    // The PIs read failing is not a stop: the Features are then taken by the start date alone.
    const deps = depsOf(runner, reads, label === 'no check record' ? { iterations: async () => { throw new Error('Azure DevOps could not be reached') } } : {})
    assert.equal(await startWeeklyCheck(envOf(storeGit(gh)), deps), true, label)
    assert.equal(runner.runs.length, 1)
    assert.equal(runner.runs[0].key, checkJobKey)
    assert.equal(runner.runs[0].label, checkJobLabel)
    const result = await runner.runs[0].done
    assert.equal(result.failed, false)
    assert.equal(result.text, 'Weekly check: 3 Features changed since the last check · 3 Discussions read · 3 reviews stored · 0 removals marked.', label)
    assert.equal(runner.runs[0].lines[0], 'Checking PI reviews · reading the PIs…')
    assert.ok(runner.runs[0].lines.some((line) => /^Checking PI reviews · \d of 3$/.test(line)), 'the job shows the progress')
    assert.deepEqual(reads.sort(), [8000, 8001, 8002], 'the Features of the offered PIs only (not PI 26.2, not a User Story)')
    const record = parseChecked(gh.read(checkedPath))
    assert.deepEqual(record.lastCheck, { at: now.toISOString(), by: ana }, label)
    assert.deepEqual(Object.keys(record.features).sort(), ['8000', '8001', '8002'])
    assert.equal(parsePersonFile(gh.read('pi-review/discussions/PI-27.1/ana-silva.json'), 'PI-27.1').reviews[0].featureId, 8002)
    assert.equal(checkProgress(), null)
  }
})

test('DSC-10, DSC-06: the weekly check does not start — and reads nothing from Azure DevOps or writes Git — when it is not due, with sample data, in View as, without the PAT, without Git storage, with a read-only token, or while a check already runs (TC-DSC-35)', async () => {
  const fresh = { [checkedPath]: recordOf({ lastCheck: { at: daysAgo(6), by: ben } }) }, old = { [checkedPath]: recordOf({ lastCheck: { at: daysAgo(8), by: ben } }) }
  const readOnly = 'View only: your Git token can read but not save.'
  for (const [label, files, env, started, gitRead] of [
    ['not due (6 days)', fresh, {}, true, true],
    ['sample data', old, { isSample: true }, true, false],
    ['View as', old, { viewingAs: 'Tia Moreau' }, true, false],
    ['no PAT', old, { pat: ' ' }, true, false],
    ['no Time Writing connection', old, { config: null }, true, false],
    ['no Git storage', old, { reviewGit: undefined }, true, false],
    ['a read-only token', old, { writeBlock: readOnly }, true, false],
    ['a check already running', old, {}, false, true],
  ]) {
    resetStore()
    const gh = fakeGitHub({ files })
    const runner = jobs(started), reads = []
    const git = storeGit(gh, env.writeBlock ? { writeBlock: env.writeBlock } : {})
    const { writeBlock: _, ...rest } = env
    assert.equal(await startWeeklyCheck(envOf(git, rest), depsOf(runner, reads)), false, label)
    assert.equal(runner.runs.filter((run) => run.done).length, 0, `${label}: no work run`)
    assert.equal(runner.runs.length, label === 'a check already running' ? 1 : 0, `${label}: offered to the jobs only when due`)
    assert.deepEqual(reads, [], `${label}: no Discussion read`)
    assert.equal(gh.writes.length, 0, `${label}: nothing written`)
    assert.equal(gh.calls.length > 0, gitRead, `${label}: ${gitRead ? 'the record is read' : 'Git is not even read'}`)
  }
})

test('DSC-10, DSC-07: a weekly check with nothing changed since the last check reads no Discussion and writes one commit — the check record with the new lastCheck only (TC-DSC-36)', async () => {
  resetStore()
  const features = Object.fromEntries([8000, 8001, 8002].map((id) => [id, { count: 1, changed: '2026-11-20T00:00:00Z', at: daysAgo(9) }]))
  const gh = fakeGitHub({ files: { [checkedPath]: recordOf({ lastCheck: { at: daysAgo(9), by: ben }, features }) } })
  const runner = jobs(), reads = []
  assert.equal(await startWeeklyCheck(envOf(storeGit(gh)), depsOf(runner, reads)), true)
  const result = await runner.runs[0].done
  assert.equal(result.text, 'Weekly check: 0 Features changed since the last check · 0 Discussions read · 0 reviews stored · 0 removals marked.')
  assert.equal(result.failed, false)
  assert.deepEqual(reads, [], 'no Discussion read')
  assert.equal(gh.writes.length, 1, 'one commit')
  assert.deepEqual(gh.writes[0].paths, [checkedPath], 'the check record only')
  assert.match(gh.writes[0].message, /^PI reviews: 0 Features checked against Azure DevOps by Ana Silva/)
  const record = parseChecked(gh.read(checkedPath))
  assert.deepEqual(record.lastCheck, { at: now.toISOString(), by: ana })
  assert.deepEqual(record.features, features, 'the Features\' records unchanged')
  // Started again in the same week: not due any more.
  resetStore()
  const again = jobs()
  assert.equal(await startWeeklyCheck(envOf(storeGit(gh)), depsOf(again, reads)), false)
  assert.equal(again.runs.length, 0)
  assert.equal(checkProgress(), null)
})
