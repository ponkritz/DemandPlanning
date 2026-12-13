import test from 'node:test'
import assert from 'node:assert/strict'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { listEntries, readTextAt, readTextFile } from '../src/gitStorage.ts'
import { commitFiles, readBlobs } from '../src/gitTrees.ts'
import { saveStamp, writeQueuedText } from '../src/gitSaveQueue.ts'
import { setDiscussion, clearDiscussions } from '../src/piReview.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { checkedPath, checkProgress, loadChecked, loadFolder, meetingStore, mergeStoreText, parseChecked, parsePersonFile, resetStore, serializeChecked, serializePersonFile } from '../src/piReviewStore.ts'

// DSC-13, DSC-08 (TC-DSC-29…TC-DSC-33): the PI Review Meeting's hooks into the PI review store (meetingStore) against a
// fake GitHub (e2e/fakeGitHub.mjs) and a fake Discussion reader — the check that cannot run, stops or fails, the
// Discussion taken from the store and which Features the store covers. Synthetic names and data only.
const ana = 'Ana Silva', ben = 'Ben Okafor'
const anaPath = 'pi-review/discussions/PI-26.4/ana-silva.json'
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
const start = '2026-09-21', pi = 'P\\PI 2026.4'
const envOf = (git, items, extra = {}) => ({ email: '', name: ana, viewingAs: '', isSample: false, config: { organization: 'o', project: 'p', team: 't' }, pat: 'x', items, addAudit: () => undefined, reviewGit: git, ...extra })
// The meeting's three Features: #6000 checked and unchanged, #6001 changed since its check (count 2, recorded 1), #6002
// never checked. Ana's file holds a review of #6000.
const items = [feature(6000), feature(6001, 2), feature(6002)]
const lastCheck = { at: '2026-12-05T08:00:00Z', by: ben }
const record = () => serializeChecked({ schema: 1, kind: 'pi-review-checked', lastCheck, features: { 6000: { count: 1, changed: '2026-11-20T00:00:00Z', at: '2026-12-05T08:00:00Z' }, 6001: { count: 1, changed: '2026-11-20T00:00:00Z', at: '2026-12-05T08:00:00Z' } } })
const seeded = () => fakeGitHub({ files: { [checkedPath]: record(), [anaPath]: serializePersonFile(fileOf([review(6000, 60001)])) } })
const reader = (reads) => async (id) => { reads.push(id); return { capped: false, comments: [{ id: id * 10 + 1, text: reviewText(), author: ana, date: '2026-11-10T10:00:00Z' }] } }

test('DSC-13, DSC-09: when the check cannot run the Meeting is built from the store — nothing read or written, the Features changed since their check named with the reason; no hooks with sample data or without Git (TC-DSC-29)', async () => {
  for (const [extra, reason] of [
    [{ viewingAs: 'Tia Moreau' }, 'Viewing as Tia Moreau: the PI reviews are not checked'],
    [{ pat: '' }, 'Connect the Time Writing connection (with its PAT) to check the PI reviews'],
    [{ writeBlock: 'View only: your Git token can read but not save.' }, 'View only: your Git token can read but not save'],
  ]) {
    resetStore(); clearDiscussions()
    const gh = seeded()
    const git = storeGit(gh, extra.writeBlock ? { writeBlock: extra.writeBlock } : {})
    const env = envOf(git, items, extra.writeBlock ? {} : extra)
    const reads = []
    const hooked = meetingStore(env, pi, start, { read: reader(reads), rateWait: noWait })
    assert.ok(hooked, `hooks offered: the store is read (${reason})`)
    assert.equal(await hooked.check(items, () => undefined), ` 2 Features changed since their check (${reason}): their reviews are from the store.`)
    assert.deepEqual(reads, [], 'no Discussion read')
    assert.equal(gh.writes.length, 0, 'nothing written')
    assert.equal(hooked.discussionOf('k6000')?.comments?.[0]?.id, 60001, 'built from the store, read before the result')
    assert.equal(await hooked.check([items[0]], () => undefined), '', 'nothing changed: nothing to say')
  }
  const gh = seeded()
  assert.equal(meetingStore(envOf(storeGit(gh), items, { isSample: true }), pi, start, { read: reader([]), rateWait: noWait }), undefined, 'sample data: no hooks')
  assert.equal(meetingStore(envOf(undefined, items), pi, start, { read: reader([]), rateWait: noWait }), undefined, 'no Git storage: no hooks')
  assert.equal(meetingStore(envOf(storeGit(gh, { scope: '' }), items), pi, start, { read: reader([]), rateWait: noWait }), undefined, 'Git storage not connected: no hooks')
})

test('DSC-13: a check that stops leaves the Meeting built from the store, and its result names the stop and the Features changed since their check; a check that ends names what it checked (TC-DSC-30)', async () => {
  resetStore(); clearDiscussions()
  let gh = seeded()
  let reads = []
  const refused = async (id) => { reads.push(id); throw new Error('Access denied: the PAT cannot read work items.') }
  let store = meetingStore(envOf(storeGit(gh), items), pi, start, { read: refused, rateWait: noWait })
  const lines = []
  const text = await store.check(items, (line) => lines.push(line))
  assert.match(text, /^ The check stopped \(2 Features changed since the last check · 0 Discussions read · 0 reviews stored · 0 removals marked\. (?:\d Discussions? could not be read: checked again next time\. )?Stopped: Azure DevOps refused the read\. Check the PAT \(Work Items, Read\)\.\) 2 Features changed since their check\.$/)
  assert.ok(reads.length >= 1 && reads.every((id) => id === 6001 || id === 6002), 'only the Features changed since their check are read')
  assert.ok(lines.some((line) => /^Checking PI reviews · 0 of 2/.test(line)), 'the progress goes to the meeting\'s job')
  assert.equal(gh.writes.length, 0, 'nothing written')
  assert.equal(checkProgress(), null)
  assert.equal(store.discussionOf('k6000')?.comments?.[0]?.id, 60001, 'the stored review is still used')
  // The same meeting with the reads allowed: both Features checked, their reviews stored and taken.
  resetStore(); clearDiscussions()
  gh = seeded()
  reads = []
  store = meetingStore(envOf(storeGit(gh), items), pi, start, { read: reader(reads), rateWait: noWait })
  assert.equal(await store.check(items, () => undefined), ' Checked 2 Features changed since their check (2 reviews stored).')
  assert.deepEqual(reads.sort(), [6001, 6002])
  assert.equal(gh.writes.length, 1, 'one commit')
  const checked = parseChecked(gh.read(checkedPath))
  assert.deepEqual(checked.lastCheck, lastCheck, 'the Meeting\'s check never changes lastCheck')
  assert.equal(parsePersonFile(gh.read(anaPath), 'PI-26.4').reviews.length, 3)
  assert.equal(store.discussionOf('k6002')?.comments?.[0]?.id, 60021, 'the review just stored is taken')
  assert.equal(await store.check(items, () => undefined), '', 'nothing changed since: nothing read, nothing to say')
})

test('DSC-13: a check that cannot run at all (the check record cannot be read) is caught — the result names the reason and the Features changed since their check, and nothing is written (TC-DSC-31)', async () => {
  resetStore(); clearDiscussions()
  const gh = seeded()
  const reads = []
  const git = storeGit(gh, { read: async () => { throw new Error('GitHub could not be reached.') } })
  const store = meetingStore(envOf(git, items), pi, start, { read: reader(reads), rateWait: noWait })
  const text = await store.check(items, () => undefined)
  assert.equal(text, ' The check could not run (pi-review/discussions/checked.json could not be read: GitHub could not be reached.): 3 Features changed since their check.')
  assert.deepEqual(reads, [], 'no Discussion read')
  assert.equal(gh.writes.length, 0, 'nothing written')
  assert.equal(checkProgress(), null)
})

test('DSC-13, DSC-08: the Meeting\'s Discussion of a Feature — the one read in this page load when read in full, else its stored reviews as a Discussion read at the last check; a capped Discussion gets the stored reviews it does not hold (TC-DSC-32)', async () => {
  resetStore(); clearDiscussions()
  const gh = seeded()
  const git = storeGit(gh)
  const store = meetingStore(envOf(git, [...items, feature(6003)]), pi, start, { read: reader([]), rateWait: noWait })
  // Before the PI's folder is read nothing comes from the store.
  assert.equal(store.discussionOf('k6000'), undefined, 'the folder not read yet')
  await loadChecked(git); await loadFolder(git, 'PI-26.4')
  // Only the store: a synthetic Discussion, read at the last check, from the start date.
  const made = store.discussionOf('k6000')
  assert.deepEqual({ ...made, comments: made.comments.map((comment) => comment.id) }, { state: 'done', comments: [60001], capped: false, readAt: lastCheck.at, from: start, ignored: 0 })
  assert.equal(made.comments[0].author, ana)
  assert.equal(made.comments[0].stored, true)
  // A Discussion read in full in this page load is used as it is.
  const read = { state: 'done', comments: [{ id: 60009, text: reviewText(), author: ben, date: '2026-12-01T10:00:00Z' }], capped: false, readAt: '2026-12-11T00:00:00Z' }
  setDiscussion('k6000', read)
  assert.equal(store.discussionOf('k6000'), read)
  // Cut at 1,000 comments: the stored reviews it does not hold are added.
  setDiscussion('k6000', { ...read, capped: true })
  const capped = store.discussionOf('k6000')
  assert.notEqual(capped, read)
  assert.deepEqual(capped.comments.map((comment) => comment.id).sort(), [60001, 60009])
  assert.equal(capped.capped, false)
  // Checked, no review stored: an empty Discussion at once (#6003 has a record and no review).
  setDiscussion('k6000', undefined)
  gh.put(checkedPath, serializeChecked({ ...parseChecked(record()), features: { ...parseChecked(record()).features, 6003: { count: 0, changed: '2026-11-20T00:00:00Z', at: '2026-12-05T08:00:00Z' } } }))
  await loadChecked(git, { fresh: true })
  assert.deepEqual(store.discussionOf('k6003')?.comments, [])
  // Neither read nor checked: what the page load has (nothing, or a read still loading).
  assert.equal(store.discussionOf('k6002'), undefined)
  setDiscussion('k6002', { state: 'loading', since: 1 })
  assert.deepEqual(store.discussionOf('k6002'), { state: 'loading', since: 1 })
  // Not one of the fetched items: never from the store.
  assert.equal(store.discussionOf('k9999'), undefined)
  // Without a last check the synthetic Discussion is dated now.
  resetStore(); clearDiscussions()
  const noLast = fakeGitHub({ files: { [checkedPath]: serializeChecked({ schema: 1, kind: 'pi-review-checked', features: {} }), [anaPath]: serializePersonFile(fileOf([review(6000, 60001)])) } })
  const git2 = storeGit(noLast)
  const store2 = meetingStore(envOf(git2, items), pi, start, { read: reader([]), rateWait: noWait })
  await loadChecked(git2); await loadFolder(git2, 'PI-26.4')
  const before = Date.now()
  const dated = Date.parse(store2.discussionOf('k6000').readAt)
  assert.ok(dated >= before - 1000 && dated <= Date.now() + 1000, 'readAt is now')
  clearDiscussions()
})

test('DSC-13, DSC-08: the store covers a Feature with a Discussion read in full in this page load or with stored reviews; not one never checked, not read, or while the PI\'s folder is not read (TC-DSC-33)', async () => {
  resetStore(); clearDiscussions()
  const gh = seeded()
  const git = storeGit(gh)
  const store = meetingStore(envOf(git, items), pi, start, { read: reader([]), rateWait: noWait })
  assert.equal(store.covers(items[0]), false, 'the folder not read yet')
  await loadChecked(git); await loadFolder(git, 'PI-26.4')
  assert.equal(store.covers(items[0]), true, 'stored reviews')
  assert.equal(store.covers(items[1]), true, 'checked before (stored as checked, even though changed since)')
  assert.equal(store.covers(items[2]), false, 'never checked, nothing stored, not read: read from Azure DevOps')
  setDiscussion('k6002', { state: 'loading', since: 1 })
  assert.equal(store.covers(items[2]), false, 'a read still loading')
  setDiscussion('k6002', { state: 'error', error: 'x' })
  assert.equal(store.covers(items[2]), false, 'a read that failed')
  setDiscussion('k6002', { state: 'done', comments: [], capped: false, readAt: '2026-12-11T00:00:00Z' })
  assert.equal(store.covers(items[2]), true, 'read in full in this page load')
  // A Feature not among the fetched items is covered only by its read Discussion.
  const other = feature(7000)
  assert.equal(store.covers(other), false)
  setDiscussion('k7000', { state: 'done', comments: [], capped: false, readAt: '2026-12-11T00:00:00Z' })
  assert.equal(store.covers(other), true)
  // A file of the PI that cannot be used: the store covers none of its Features (KB-279).
  gh.put('pi-review/discussions/PI-26.4/ben-okafor.json', '{"not":"a review file"}')
  await loadFolder(git, 'PI-26.4', { fresh: true })
  assert.equal(store.covers(items[0]), false)
  assert.equal(store.covers(items[1]), false)
  clearDiscussions()
})
