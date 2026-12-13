import test from 'node:test'
import assert from 'node:assert/strict'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { listEntries, readTextAt, readTextFile } from '../src/gitStorage.ts'
import { commitFiles, readBlobs } from '../src/gitTrees.ts'
import { saveStamp, writeQueuedText } from '../src/gitSaveQueue.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { formatDate } from '../src/format.ts'
import { checkedPath, checkProgress, lastCheckedText, mergeStoreText, parseChecked, parsePersonFile, resetStore, runCheck, serializeChecked, serializePersonFile } from '../src/piReviewStore.ts'

// DSC-03, DSC-07, DSC-09, DSC-10 (TC-DSC-23…TC-DSC-28): the check's failure paths against a fake GitHub
// (e2e/fakeGitHub.mjs) and a fake Discussion reader — the commit refused, the record that cannot be read or used (at the
// start or at the commit), a merge past the limits and a last check without a display name. Synthetic names and data only.
const ana = 'Ana Silva', ben = 'Ben Okafor'
const anaPath = 'pi-review/discussions/PI-26.4/ana-silva.json', benPath = 'pi-review/discussions/PI-26.4/ben-okafor.json'
const review = (featureId, commentId, extra = {}) => ({ featureId, commentId, featureTitle: `Feature ${featureId}`, pi: 'PI 26.4', by: ana, written: '2026-11-02T10:00:00Z', text: 'Feature Review for PI 26.4\nLearnings: book the rig early', ...extra })
const fileOf = (reviews, extra = {}) => ({ schema: 1, kind: 'pi-review-discussions', person: ana, pi: 'PI 26.4', reviews, ...extra })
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
const feature = (id, count = 1, changed = '2026-11-20T00:00:00Z') => ({ id, key: `k${id}`, workItemType: 'Feature', state: 'Active', iterationPath: 'P\\PI 2026.4', title: `Feature ${id}`, assignedTo: ana, commentCount: count, changedDate: changed })
const noWait = () => null
const now = () => new Date('2026-12-12T09:00:00Z')
// A Discussion of one review by `author` (Ana for even Feature IDs, Ben for odd ones by default).
const oneReview = (author) => async (id) => ({ capped: false, comments: [{ id: id * 10, text: reviewText(), author: author ?? (id % 2 ? ben : ana), date: '2026-11-10T10:00:00Z' }] })

test('DSC-09: a commit Git refuses stops the check — the batches written before are kept, the result says it stopped and why, and the progress is cleared (TC-DSC-23)', async () => {
  resetStore()
  const gh = fakeGitHub()
  let commits = 0, seen = null
  const base = storeGit(gh)
  const git = { ...base, commit: (build) => { commits += 1; return commits === 1 ? base.commit(build) : Promise.reject(new Error('GitHub could not be reached.')) } }
  const read = async (id) => { seen ??= checkProgress(); return oneReview()(id) }
  const result = await runCheck({ git, features: Array.from({ length: 70 }, (_, index) => feature(5000 + index)), by: ana, start: '2026-09-21', read, rateWait: noWait, weekly: true, now })
  assert.deepEqual(seen, { done: 0, total: 70, firstTime: true }, 'the progress was shown while the check ran')
  assert.equal(result.stopped, 'git')
  assert.equal(result.error, 'GitHub could not be reached.')
  assert.equal(result.isFailed, true)
  assert.equal(result.commits, 1)
  assert.equal(result.lastCheck, false, 'a stopped weekly check does not set the last check')
  assert.match(result.text, / Stopped: the PI reviews could not be saved to Git \(GitHub could not be reached\)\. The batches saved before are kept; the next check goes on from there\.$/)
  assert.equal(gh.writes.length, 1, 'only the first batch was written')
  const record = parseChecked(gh.read(checkedPath))
  assert.equal(Object.keys(record.features).length, 50, 'the first batch is kept')
  assert.equal(record.features[5050], undefined, 'the second batch is not recorded: the next check reads it again')
  assert.equal(record.lastCheck, undefined)
  assert.equal(checkProgress(), null)
})

test('DSC-07, DSC-09: a check record that cannot be read stops the check before anything is read or written; the reason names the file (TC-DSC-24)', async () => {
  resetStore()
  const gh = fakeGitHub()
  const git = storeGit(gh, { read: async () => { throw new Error('GitHub could not be reached.') } })
  const reads = []
  await assert.rejects(runCheck({ git, features: [feature(5000)], by: ana, start: '2026-09-21', read: async (id) => { reads.push(id); return oneReview()(id) }, rateWait: noWait, weekly: true, now }),
    { message: 'pi-review/discussions/checked.json could not be read: GitHub could not be reached.' })
  assert.deepEqual(reads, [], 'no Discussion read')
  assert.equal(gh.writes.length, 0, 'nothing written')
  assert.equal(checkProgress(), null)
})

test('DSC-07: a check record that cannot be used at the start is not written over — the reviews are stored, the record is left as it is and the result says so (TC-DSC-25)', async () => {
  resetStore()
  const broken = '{"kind":"something else"}'
  const gh = fakeGitHub({ files: { [checkedPath]: broken } })
  const result = await runCheck({ git: storeGit(gh), features: [feature(5000), feature(5001)], by: ana, start: '2026-09-21', read: oneReview(), rateWait: noWait, now })
  assert.equal(result.stopped, '')
  assert.equal(result.stored, 2)
  assert.equal(result.commits, 1)
  assert.equal(gh.read(checkedPath), broken, 'the record is not written over')
  assert.deepEqual(gh.writes[0].paths.sort(), [anaPath, benPath], 'the commit holds the reviews only')
  assert.equal(parsePersonFile(gh.read(anaPath), 'PI-26.4').reviews.length, 1)
  assert.match(result.text, / pi-review\/discussions\/checked\.json is not used: it is not a check record \(schema 1, kind pi-review-checked\)\. The weekly check does not start until it is repaired; Check now still works\. The check record was not written\.$/)
  assert.equal(result.isFailed, false)
  assert.equal(checkProgress(), null)
})

test('DSC-07, DSC-09: a check record that became unusable before the commit stops the check — nothing of the batch is written and the record is not written over (TC-DSC-26)', async () => {
  resetStore()
  const gh = fakeGitHub({ files: { [checkedPath]: serializeChecked({ schema: 1, kind: 'pi-review-checked', features: {} }) } })
  const broken = '{"schema":1,"kind":"pi-review-checked","features":{"x":{}}}'
  // Someone writes a broken record while the Discussions are read (after the record was read at the start).
  let once = true
  const read = async (id) => { if (once) { once = false; gh.put(checkedPath, broken) } return oneReview()(id) }
  const result = await runCheck({ git: storeGit(gh), features: [feature(5000), feature(5001)], by: ana, start: '2026-09-21', read, rateWait: noWait, weekly: true, now })
  assert.equal(result.stopped, 'git')
  assert.equal(result.commits, 0)
  assert.equal(result.stored, 0)
  assert.equal(result.isFailed, true)
  assert.equal(result.error, 'pi-review/discussions/checked.json is not used (the record of Feature x is not usable): nothing was written to it.')
  assert.match(result.text, / Stopped: the PI reviews could not be saved to Git \(pi-review\/discussions\/checked\.json is not used \(the record of Feature x is not usable\): nothing was written to it\)\. The batches saved before are kept; the next check goes on from there\.$/)
  assert.equal(gh.writes.length, 1, 'only the broken record written meanwhile')
  assert.equal(gh.read(checkedPath), broken, 'the record is not written over')
  assert.equal(gh.read(anaPath), null, 'no review file written')
  assert.equal(gh.read(benPath), null)
  assert.equal(checkProgress(), null)
})

test('DSC-03, DSC-09: a merge past the limits is not written — a person\'s file past 500 entries leaves its Feature unrecorded and named; a record past 10,000 Features stops the check with nothing written (TC-DSC-27)', async () => {
  // A person's file: Ana's file holds 500 entries, the check would add a 501st.
  resetStore()
  const full = serializePersonFile(fileOf(Array.from({ length: 500 }, (_, index) => review(1000 + index, 1))))
  let gh = fakeGitHub({ files: { [anaPath]: full } })
  let result = await runCheck({ git: storeGit(gh), features: [feature(5000), feature(5001)], by: ana, start: '2026-09-21', read: oneReview(), rateWait: noWait, now })
  assert.equal(result.stopped, '')
  assert.equal(result.stored, 1, 'Ben\'s review is stored')
  assert.equal(gh.read(anaPath), full, 'Ana\'s file is not written')
  assert.equal(parsePersonFile(gh.read(benPath), 'PI-26.4').reviews.length, 1)
  let record = parseChecked(gh.read(checkedPath))
  assert.equal(record.features[5000], undefined, 'not recorded: its review was not written, the next check reads it again')
  assert.ok(record.features[5001])
  assert.match(result.text, / Not stored: #5000 \(pi-review\/discussions\/PI-26\.4\/ana-silva\.json would pass its limits \(500 entries, 900,000 bytes\): nothing was written to it\.\)\.$/)
  assert.equal(checkProgress(), null)

  // The record: 10,000 Features recorded, the check would add one more.
  resetStore()
  const many = serializeChecked({ schema: 1, kind: 'pi-review-checked', features: Object.fromEntries(Array.from({ length: 10_000 }, (_, index) => [index + 1, { count: 1, changed: '2026-11-20T00:00:00Z', at: '2026-11-21T00:00:00Z' }])) })
  gh = fakeGitHub({ files: { [checkedPath]: many } })
  result = await runCheck({ git: storeGit(gh), features: [feature(20000)], by: ana, start: '2026-09-21', read: oneReview(), rateWait: noWait, now })
  assert.equal(result.stopped, 'git')
  assert.equal(result.error, 'The check record would pass its limits (10,000 Features, 900,000 bytes): nothing was written to it.')
  assert.match(result.text, /Stopped: the PI reviews could not be saved to Git \(The check record would pass its limits \(10,000 Features, 900,000 bytes\): nothing was written to it\)\./)
  assert.equal(result.commits, 0)
  assert.equal(gh.writes.length, 0, 'nothing written')
  record = parseChecked(gh.read(checkedPath))
  assert.equal(Object.keys(record.features).length, 10_000)
  assert.equal(checkProgress(), null)
})

test('DSC-07, DSC-10: a weekly check run without a usable display name writes lastCheck with its date only and its commit "by someone" (TC-DSC-28)', async () => {
  for (const by of ['', 'ana@example.com', ' Ana Silva']) {
    resetStore()
    const gh = fakeGitHub()
    const result = await runCheck({ git: storeGit(gh), features: [feature(5000)], by, start: '2026-09-21', read: oneReview(), rateWait: noWait, weekly: true, now })
    assert.equal(result.stopped, '', JSON.stringify(by))
    assert.equal(result.lastCheck, true)
    const record = parseChecked(gh.read(checkedPath))
    assert.deepEqual(record.lastCheck, { at: '2026-12-12T09:00:00.000Z' }, `no "by" for ${JSON.stringify(by)}`)
    assert.ok(!gh.read(checkedPath).includes('"by"'))
    assert.equal(lastCheckedText(record), `Last checked against Azure DevOps on ${formatDate('2026-12-12T09:00:00.000Z')}`)
    if (!by) assert.match(gh.writes[0].message, /^PI reviews: 1 Feature checked against Azure DevOps by someone/)
    assert.equal(checkProgress(), null)
  }
})
