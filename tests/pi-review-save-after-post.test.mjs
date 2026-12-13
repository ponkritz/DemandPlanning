import test from 'node:test'
import assert from 'node:assert/strict'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { listEntries, readTextAt, readTextFile } from '../src/gitStorage.ts'
import { commitFiles, readBlobs } from '../src/gitTrees.ts'
import { saveStamp, writeQueuedText } from '../src/gitSaveQueue.ts'
import { clearDiscussions, discussionOf } from '../src/piReview.ts'
import { buildReviewComment, readDiscussionInto } from '../src/piReviewPost.ts'
import { folderState, mergeStoreText, parsePersonFile, resetStore, saveAfterPost, serializePersonFile } from '../src/piReviewStore.ts'

// DSC-03, DSC-05, DSC-06 (TC-DSC-39…TC-DSC-42): the save after a post (saveAfterPost) against a fake GitHub
// (e2e/fakeGitHub.mjs) — the PI's folder that cannot be listed or holds more than 1,000 files, the comment read back from
// Azure DevOps through the real readDiscussionInto (as src/piReviewWriter.ts passes it) with a fake transport, and a text
// without the review heading. Synthetic names and data only.
const ana = 'Ana Silva', ben = 'Ben Okafor'
const anaPath = 'pi-review/discussions/PI-26.4/ana-silva.json', benPath = 'pi-review/discussions/PI-26.4/ben-okafor.json'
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
const envOf = (git, extra = {}) => ({ email: '', name: ana, viewingAs: '', isSample: false, config: null, pat: '', items: [], addAudit: () => undefined, reviewGit: git, ...extra })
const item = { id: 501, key: 'k501', title: 'Rig upgrade' }
// The queued saves made (the save's own write; nothing must be queued when the folder was not read).
const counting = (git) => { const queued = []; return { queued, git: { ...git, queue: (path, text, message) => { queued.push(path); return git.queue(path, text, message) } } } }

test('DSC-06, DSC-05: when the PI\'s folder cannot be listed nothing is written — the save fails without throwing and says the review is in Azure DevOps (TC-DSC-39)', async () => {
  resetStore(); clearDiscussions()
  const gh = fakeGitHub()
  const { git, queued } = counting(storeGit(gh, { list: async () => { throw new Error('GitHub could not be reached.') } }))
  const saved = await saveAfterPost(envOf(git), [{ item, commentId: 77, text: reviewText() }])
  assert.deepEqual(saved, { failed: true, text: ` Not stored in Git (${anaPath}: the PI review store of PI 26.4 could not be read (GitHub could not be reached)): the review is in Azure DevOps and the next check stores it.` })
  assert.deepEqual(queued, [], 'nothing queued')
  assert.equal(gh.writes.length, 0, 'nothing written')
  assert.equal(folderState('PI-26.4').status, 'error')
})

test('DSC-03, DSC-06: a PI folder of more than 1,000 files is not used — the save after a post writes nothing and says why; at 1,000 files it is saved (TC-DSC-40)', async () => {
  const folderOf = (count) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`pi-review/discussions/PI-26.4/person-${String(index).padStart(4, '0')}.json`, serializePersonFile(fileOf([], { person: `Person ${index}` }))]))
  // 1,001 files: the store of the PI is not used.
  resetStore(); clearDiscussions()
  let gh = fakeGitHub({ files: folderOf(1001) })
  const many = counting(storeGit(gh))
  const refused = await saveAfterPost(envOf(many.git), [{ item, commentId: 77, text: reviewText() }])
  assert.deepEqual(refused, { failed: true, text: ` Not stored in Git (${anaPath}: pi-review/discussions/PI-26.4 holds more than 1,000 files: the PI review store of PI 26.4 is not used): the review is in Azure DevOps and the next check stores it.` })
  assert.deepEqual(many.queued, [], 'nothing queued')
  assert.equal(gh.writes.length, 0, 'nothing written')
  assert.equal(gh.read(anaPath), null)
  assert.equal(folderState('PI-26.4').tooMany, true)
  // 1,000 files: still used — the review is saved.
  resetStore(); clearDiscussions()
  gh = fakeGitHub({ files: folderOf(1000) })
  const saved = await saveAfterPost(envOf(storeGit(gh)), [{ item, commentId: 77, text: reviewText() }])
  assert.deepEqual(saved, { failed: false, text: ` Stored in Git (${anaPath}).` })
  assert.equal(parsePersonFile(gh.read(anaPath), 'PI-26.4').reviews[0].commentId, 77)
})

test('DSC-05: the review read back from Azure DevOps after the post (readDiscussionInto, as piReviewWriter passes it) is stored with its author\'s display name and dates; a read back that fails or misses the comment stores it from the text with the known name (TC-DSC-41)', async () => {
  const azure = { organization: 'org', project: 'Project', team: 'Team A' }
  const transportOf = (comments, sent) => async (request) => { sent.push(request.workItemId); if (comments instanceof Error) throw comments; return { comments } }
  // Read back: the author as Azure DevOps names her (not the app's known name), the dates as Azure DevOps gives them.
  resetStore(); clearDiscussions()
  let gh = fakeGitHub()
  let sent = [], items = []
  const comment = { id: 77, text: reviewText('PI 26.4', 'Book the rig early'), createdBy: { displayName: ana, uniqueName: 'ana.silva@example.com' }, createdDate: '2026-12-08T09:00:00Z', modifiedDate: '2026-12-08T09:30:00Z' }
  let readBack = (posted) => { items.push(posted); return readDiscussionInto(azure, 'p', posted, { fresh: true, transport: transportOf([comment], sent) }) }
  let saved = await saveAfterPost(envOf(storeGit(gh), { name: ben }), [{ item, commentId: 77, text: '<p>as posted</p>' }], { readBack })
  assert.deepEqual(saved, { failed: false, text: ` Stored in Git (${anaPath}).` })
  assert.deepEqual(sent, [501], 'the Discussion read back once')
  assert.deepEqual(items, [item], 'read back for the posted Feature')
  assert.equal(discussionOf('k501')?.state, 'done', 'the pages get the Discussion read back too')
  let entry = parsePersonFile(gh.read(anaPath), 'PI-26.4').reviews[0]
  assert.deepEqual([entry.by, entry.written, entry.updated, entry.learnings], [ana, '2026-12-08T09:00:00Z', '2026-12-08T09:30:00Z', 'Book the rig early'])
  assert.equal(gh.read(benPath), null, 'not the known name\'s file')
  assert.doesNotMatch(gh.read(anaPath), /@/, 'no e-mail address from the identity')
  assert.match(gh.writes.at(-1).message, /^PI review: #501 by Ana Silva/)
  // Read back already in memory: not read again.
  sent = []
  saved = await saveAfterPost(envOf(storeGit(gh), { name: ben }), [{ item, commentId: 77, text: '' }], { readBack })
  assert.deepEqual(sent, [], 'the Discussion in memory holds the comment')
  // The read back fails, or does not hold the comment: built from the text posted, with the app's known display name.
  for (const answer of [new Error('Azure DevOps could not be reached'), [{ ...comment, id: 78 }]]) {
    resetStore(); clearDiscussions()
    gh = fakeGitHub()
    sent = []; items = []
    readBack = (posted) => { items.push(posted); return readDiscussionInto(azure, 'p', posted, { fresh: true, transport: transportOf(answer, sent) }) }
    saved = await saveAfterPost(envOf(storeGit(gh), { name: ben }), [{ item, commentId: 77, text: reviewText('PI 26.4', 'From the text') }], { readBack })
    assert.deepEqual(saved, { failed: false, text: ` Stored in Git (${benPath}).` }, String(answer))
    assert.deepEqual(sent, [501])
    entry = parsePersonFile(gh.read(benPath), 'PI-26.4').reviews[0]
    assert.deepEqual([entry.by, entry.commentId, entry.learnings], [ben, 77, 'From the text'])
    assert.ok(Math.abs(Date.parse(entry.written) - Date.now()) < 60_000, 'written: the time of the save')
  }
  clearDiscussions()
})

test('DSC-05: a posted text without the review heading is not stored — nothing written, the job names the Feature; the other reviews of the same post are stored (TC-DSC-42)', async () => {
  resetStore(); clearDiscussions()
  const gh = fakeGitHub()
  const { git, queued } = counting(storeGit(gh))
  const alone = await saveAfterPost(envOf(git), [{ item, commentId: 77, text: '<p>Learnings: calibrate first</p>' }])
  assert.deepEqual(alone, { failed: false, text: ' Not stored in Git (#501: the review has no heading).' })
  assert.deepEqual(queued, [], 'nothing queued')
  assert.equal(gh.writes.length, 0, 'nothing written')
  // Read back without the heading too: still nothing.
  const readBack = async () => undefined
  assert.equal((await saveAfterPost(envOf(git), [{ item, commentId: 77, text: 'Review of PI 26.4' }], { readBack })).text, ' Not stored in Git (#501: the review has no heading).')
  // In a bulk post the headed review is stored and the other named.
  const both = await saveAfterPost(envOf(git), [{ item, commentId: 77, text: 'Learnings only' }, { item: { id: 502, key: 'k502', title: 'Audit' }, commentId: 78, text: reviewText() }])
  assert.deepEqual(both, { failed: false, text: ` Stored in Git (${anaPath}). Not stored in Git (#501: the review has no heading).` })
  assert.deepEqual(parsePersonFile(gh.read(anaPath), 'PI-26.4').reviews.map((entry) => entry.featureId), [502])
  assert.equal(gh.writes.length, 1)
})
