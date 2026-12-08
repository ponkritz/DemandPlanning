import test from 'node:test'
import assert from 'node:assert/strict'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { listEntries, readTextAt, readTextFile } from '../src/gitStorage.ts'
import { commitFiles, readBlobs } from '../src/gitTrees.ts'
import { saveStamp, writeQueuedText } from '../src/gitSaveQueue.ts'
import { setDiscussion, clearDiscussions } from '../src/piReview.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { formatDate } from '../src/format.ts'
import {
  asComment, batchesOf, changeHint, checkBlock, checkedPath, checkFeatures, checkPlan, checkResultText, combineFiles, combinedComments, emailMask, entryFromComment, folderState, isMarker, lastCheckedText,
  maskEmails, maxEntries, maxFileBytes, maxText, mergeChecked, mergeCheckedText, mergeEntries, mergeStoreText, parseChecked, parsePersonFile, personFileName, personPath, piFolderOf, planStep, resetStore,
  runCheck, saveAfterPost, serializeChecked, serializePersonFile, storedFor, storeOffReason, storeStatusLine, weeklyDue, weeklyFeatures, loadFolder, loadChecked, backfillText,
} from '../src/piReviewStore.ts'

// DSC-01…DSC-14 (TC-DSC-01…TC-DSC-14): the PI review store's pure rules and its check against a fake GitHub (e2e/fakeGitHub.mjs)
// and a fake Discussion reader. Synthetic names and data only.
const ana = 'Ana Silva', ben = 'Ben Okafor'
const review = (featureId, commentId, extra = {}) => ({ featureId, commentId, featureTitle: `Feature ${featureId}`, pi: 'PI 26.4', by: ana, written: '2026-11-02T10:00:00Z', text: 'Feature Review for PI 26.4\nLearnings: book the rig early', ...extra })
const fileOf = (reviews, extra = {}) => ({ schema: 1, kind: 'pi-review-discussions', person: ana, pi: 'PI 26.4', reviews, ...extra })
const textOf = (reviews, extra) => JSON.stringify(fileOf(reviews, extra))
const reviewText = (pi = 'PI 26.4', learnings = 'Calibrate first') => buildReviewComment({ learnings, struggles: 'None', move: 'No', moveReason: '', movePi: 'PI 27.1', mode: 'Review Offline', remarks: '', reviewedPi: pi })
const comment = (id, extra = {}) => ({ id, text: 'Feature Review for PI 26.4\nLearnings: calibrate first\nStruggles: None', author: ana, date: '2026-11-02T10:00:00Z', ...extra })
const pat = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrst'

test('DSC-01: the file name — NFC, lower case, runs of other characters as one "-", trimmed, at most 80 characters, Windows device names with "-person", nothing for an empty name (TC-DSC-01)', () => {
  assert.equal(personFileName('Ana Silva'), 'ana-silva')
  assert.equal(personFileName('  José   Müller-Ortiz '), 'josé-müller-ortiz')
  assert.equal(personFileName('Ångstrom, Eva'), 'ångstrom-eva', 'NFC: a letter and its combining ring become one letter')
  assert.equal(personFileName('李 小龍'), '李-小龍')
  assert.equal(personFileName('Анна Смирнова'), 'анна-смирнова')
  assert.equal(personFileName('Anna-Lena Ko'), personFileName('Anna Lena Ko'), 'two names with the same file name (LIM-461)')
  for (const device of ['CON', 'prn', 'Aux', 'NUL', 'com1', 'COM9', 'lpt1', 'LPT9']) assert.equal(personFileName(device), `${device.toLowerCase()}-person`)
  assert.equal(personFileName('com10'), 'com10')
  assert.equal(personFileName('Con Air'), 'con-air')
  assert.equal(personFileName(''), '')
  assert.equal(personFileName(' *** — '), '')
  const long = personFileName(`${'a'.repeat(79)} b`)
  assert.equal(long, 'a'.repeat(79), 'cut to 80 characters, a "-" left at the end of the cut removed')
  assert.equal(Array.from(personFileName('é'.repeat(120))).length, 80)
  assert.equal(personPath('PI-26.4', ana), 'pi-review/discussions/PI-26.4/ana-silva.json')
  assert.equal(personPath('PI-26.4', '***'), '')
  assert.equal(piFolderOf('PI 2026.4'), 'PI-26.4')
  assert.equal(piFolderOf('PI 26.4'), 'PI-26.4')
  assert.equal(piFolderOf('Project\\PI 2027.1'), 'PI-27.1')
  assert.equal(piFolderOf('Sprint 4'), '')
})

test('DSC-02, DSC-03: a person\'s file is read strictly — schema, kind, person, PI, every entry and every limit; a file that breaks a rule throws with the reason (TC-DSC-02, TC-DSC-03)', () => {
  const ok = parsePersonFile(textOf([review(201, 11), { featureId: 202, commentId: 12, removedAt: '2026-11-05T08:00:00Z' }]), 'PI-26.4')
  assert.equal(ok.reviews.length, 2)
  assert.ok(isMarker(ok.reviews[1]))
  const refused = (text, pattern) => assert.throws(() => parsePersonFile(text, 'PI-26.4'), pattern)
  refused('{', /not valid JSON/)
  refused(textOf([], { kind: 'other' }), /not a PI review file/)
  refused(textOf([], { schema: 2 }), /not a PI review file/)
  refused(textOf([], { person: 'ana@example.com' }), /display name/)
  refused(textOf([], { pi: 'PI 26.3' }), /another PI/)
  refused(textOf([], { extra: 1 }), /field the file does not have/)
  refused(textOf([review(201, 11, { pi: 'PI 26.3' })]), /headed for another PI/)
  refused(textOf([review(201, 11), review(201, 11)]), /twice/)
  refused(textOf([review(0, 11)]), /Feature ID or comment ID/)
  refused(textOf([review(201, 1.5)]), /Feature ID or comment ID/)
  refused(textOf([review(201, 11, { featureTitle: 'x'.repeat(301) })]), /300 characters/)
  refused(textOf([review(201, 11, { by: 'ana@example.com' })]), /display name/)
  refused(textOf([review(201, 11, { by: 'x'.repeat(257) })]), /display name/)
  refused(textOf([review(201, 11, { by: '' })]), /display name/)
  refused(textOf([review(201, 11, { written: 'yesterday' })]), /date/)
  refused(textOf([review(201, 11, { text: 'x'.repeat(maxText + 1) })]), /20,000 characters/)
  refused(textOf([review(201, 11, { text: 'Write to ana@example.com' })]), /e-mail address/)
  refused(textOf([review(201, 11, { learnings: `token ${pat}` })]), /secret/)
  refused(textOf([review(201, 11, { unknown: 1 })]), /field the file does not have/)
  refused(textOf([review(201, 11, { moveValue: 'Maybe' })]), /Move value/)
  refused(textOf([review(201, 11, { cut: false })]), /cut mark/)
  refused(textOf(Array.from({ length: maxEntries + 1 }, (_, index) => review(1000 + index, 1))), /more than 500 entries/)
  refused(textOf([review(201, 11, { text: 'x'.repeat(maxText) })], { pad: 'y'.repeat(maxFileBytes) }), /larger than 900,000 bytes/)
  assert.doesNotThrow(() => parsePersonFile(textOf(Array.from({ length: maxEntries }, (_, index) => review(1000 + index, 1))), 'PI-26.4'))
  assert.doesNotThrow(() => parsePersonFile(textOf([review(201, 11, { text: 'x'.repeat(maxText), cut: true })]), 'PI-26.4'))
  // Written as read back.
  assert.deepEqual(parsePersonFile(serializePersonFile(ok), 'PI-26.4'), { ...ok, reviews: ok.reviews })
})

test('DSC-04, DSC-02: an entry from a headed comment — e-mail addresses in the text masked, a secret never stored, no name / "You" / an e-mail as name not stored, a long text cut with cut: true; not a review: null (TC-DSC-04)', () => {
  const made = entryFromComment(comment(11, { text: `${reviewText()}\nAsk ana.silva@example.com or <b>Ben</b>`, updated: '2026-11-03T10:00:00Z' }), { id: 201, title: 'Rig upgrade (owner ben@example.com)' })
  assert.ok(made && 'entry' in made)
  assert.ok(!made.entry.text.includes('@example.com'))
  assert.ok(made.entry.text.includes(emailMask))
  assert.equal(made.entry.featureTitle, `Rig upgrade (owner ${emailMask})`)
  assert.equal(made.entry.updated, '2026-11-03T10:00:00Z')
  assert.equal(made.entry.pi, 'PI 26.4')
  assert.equal(made.entry.learnings, 'Calibrate first')
  assert.equal(made.entry.moveValue, 'No')
  assert.equal(maskEmails('a.b@c.de, x@y.org'), `${emailMask}, ${emailMask}`)
  assert.deepEqual(entryFromComment(comment(11, { text: `${reviewText()}\nmy PAT is ${pat}` }), { id: 201, title: 't' }), { notStored: 'secret' })
  assert.deepEqual(entryFromComment(comment(11, { text: `${reviewText()}\nBearer abcdefghijklmnopqrstuvwxyz0123` }), { id: 201, title: 't' }), { notStored: 'secret' })
  assert.deepEqual(entryFromComment(comment(11, { author: '' }), { id: 201, title: 't' }), { notStored: 'no-name' })
  assert.deepEqual(entryFromComment(comment(11, { author: 'You' }), { id: 201, title: 't' }), { notStored: 'no-name' })
  assert.deepEqual(entryFromComment(comment(11, { author: 'Unknown' }), { id: 201, title: 't' }), { notStored: 'no-name' })
  assert.deepEqual(entryFromComment(comment(11, { author: 'ana@example.com' }), { id: 201, title: 't' }), { notStored: 'email-name' })
  assert.equal(entryFromComment(comment(11, { text: 'Learnings: no heading' }), { id: 201, title: 't' }), null)
  const long = entryFromComment(comment(12, { text: `Feature Review for PI 2026.4\nLearnings: ${'x'.repeat(maxText + 50)}` }), { id: 201, title: 't' })
  assert.equal(long.entry.text.length, maxText)
  assert.equal(long.entry.cut, true)
  assert.equal(long.entry.pi, 'PI 26.4', 'PI 2026.4 is filed as PI 26.4')
  // The entry is accepted by the strict read.
  assert.doesNotThrow(() => parsePersonFile(textOf([made.entry, long.entry]), 'PI-26.4'))
})

test('DSC-05: the 3-way merge by Feature ID + comment ID — the other side\'s entry kept, the later "updated" wins, a marker wins, at the same date the entry being saved; an unusable file is never written over; a merge past the limits is refused (TC-DSC-05)', () => {
  const theirs = [review(201, 11), review(202, 12, { by: ben, updated: '2026-11-09T10:00:00Z', text: 'Feature Review for PI 26.4\ntheirs' }), review(203, 13)]
  const mine = [review(202, 12, { updated: '2026-11-04T10:00:00Z', text: 'Feature Review for PI 26.4\nmine (older)' }), review(204, 14), { featureId: 203, commentId: 13, removedAt: '2026-11-01T00:00:00Z' }]
  const merged = mergeEntries(theirs, mine)
  assert.deepEqual(merged.map((entry) => `${entry.featureId}:${entry.commentId}`), ['201:11', '202:12', '203:13', '204:14'])
  assert.match(merged[1].text, /theirs/, 'the later updated date wins')
  assert.ok(isMarker(merged[2]), 'a marker wins over an entry')
  assert.deepEqual(mergeEntries([{ featureId: 1, commentId: 2, removedAt: '2026-11-01T00:00:00Z' }], [review(1, 2, { updated: '2026-12-01T00:00:00Z' })])[0].removedAt, '2026-11-01T00:00:00Z', 'a marker is never brought back')
  assert.match(mergeEntries([review(1, 2, { text: 'Feature Review for PI 26.4\na' })], [review(1, 2, { text: 'Feature Review for PI 26.4\nb' })])[0].text, /b$/, 'the same date: the entry being saved')
  const text = mergeStoreText(null, textOf(mine), textOf(theirs, { person: 'Ana  Silva' }), true)
  const file = parsePersonFile(text, 'PI-26.4')
  assert.equal(file.person, 'Ana  Silva', 'the person as written at the first save')
  assert.equal(file.reviews.length, 4)
  assert.throws(() => mergeStoreText(null, textOf(mine), '{"schema":1}', true), /not used .*nothing was written/)
  const many = Array.from({ length: 300 }, (_, index) => review(2000 + index, 1))
  assert.throws(() => mergeStoreText(null, textOf(many), textOf(Array.from({ length: 300 }, (_, index) => review(5000 + index, 1))), true), /limits/)
})

test('DSC-08: two files with the same pair count once (the later "updated" wins), a marker in any file removes it; the Discussion read in this page load comes first (TC-DSC-08)', () => {
  const old = fileOf([review(201, 11, { text: 'Feature Review for PI 26.4\nold name' }), review(202, 12)], { person: 'Ana Silva' })
  const renamed = fileOf([review(201, 11, { by: 'Ana Silva-Ortiz', updated: '2026-11-10T00:00:00Z', text: 'Feature Review for PI 26.4\nnew name' })], { person: 'Ana Silva-Ortiz' })
  const markers = fileOf([{ featureId: 202, commentId: 12, removedAt: '2026-11-11T00:00:00Z' }], { person: ben })
  const combined = combineFiles([old, renamed, markers])
  assert.equal(combined.get(201).length, 1)
  assert.match(combined.get(201)[0].text, /new name/)
  assert.equal(combined.get(202), undefined)
  const stored = combined.get(201).map(asComment)
  assert.equal(stored[0].author, 'Ana Silva-Ortiz')
  assert.equal(stored[0].updated, '2026-11-10T00:00:00Z')
  const read = { state: 'done', comments: [comment(11), comment(15)], capped: false, readAt: '', from: '' }
  assert.equal(combinedComments(read, stored), read.comments, 'a Discussion read in full is newer than the store')
  assert.equal(combinedComments(undefined, stored), stored)
  assert.equal(combinedComments({ state: 'loading' }, undefined), undefined)
  const capped = combinedComments({ ...read, capped: true, comments: [comment(15)] }, stored)
  assert.deepEqual(capped.map((entry) => entry.id).sort(), [11, 15], 'a Discussion cut at 1,000 comments gets the stored reviews it does not hold')
})

test('DSC-09, DSC-12: the check plan — no record or a changed count / date is read, a count of 0 is recorded without a request, no count compares the changed date; the record read strictly and merged per Feature (TC-DSC-09, TC-DSC-07)', () => {
  const record = { count: 3, changed: '2026-11-01T00:00:00Z', at: '2026-11-02T00:00:00Z' }
  assert.equal(planStep({ id: 1, commentCount: 3, changedDate: '2026-11-01T00:00:00Z' }, undefined), 'read', 'never checked')
  assert.equal(planStep({ id: 1, commentCount: 3, changedDate: '2026-11-01T00:00:00Z' }, record), 'same')
  assert.equal(planStep({ id: 1, commentCount: 4, changedDate: '2026-11-01T00:00:00Z' }, record), 'read', 'count changed')
  assert.equal(planStep({ id: 1, commentCount: 3, changedDate: '2026-11-05T00:00:00Z' }, record), 'read', 'changed date changed')
  assert.equal(planStep({ id: 1, changedDate: '2026-11-01T00:00:00Z' }, { changed: '2026-11-01T00:00:00Z', at: '2026-11-02T00:00:00Z' }), 'same', 'no count: by the changed date')
  assert.equal(planStep({ id: 1, changedDate: '2026-11-03T00:00:00Z' }, { changed: '2026-11-01T00:00:00Z', at: '2026-11-02T00:00:00Z' }), 'read')
  assert.equal(planStep({ id: 1, commentCount: 0, changedDate: 'x' }, undefined), 'empty')
  assert.equal(planStep({ id: 1, commentCount: 0, changedDate: 'x' }, { count: 0, changed: 'x', at: '2026-11-02T00:00:00Z' }), 'same')
  const plan = checkPlan([{ id: 1, commentCount: 2 }, { id: 2, commentCount: 0 }, { id: 3, commentCount: 1, changedDate: 'd' }], { schema: 1, kind: 'pi-review-checked', features: { 3: { count: 1, changed: 'd', at: '2026-11-02T00:00:00Z' } } })
  assert.deepEqual([plan.read.map((item) => item.id), plan.empty.map((item) => item.id), plan.same.map((item) => item.id)], [[1], [2], [3]])
  assert.deepEqual(batchesOf(Array.from({ length: 120 }, (_, index) => index)).map((batch) => batch.length), [50, 50, 20])
  // The record.
  const file = { schema: 1, kind: 'pi-review-checked', lastCheck: { at: '2026-11-02T00:00:00Z', by: ana }, features: { 201: record } }
  assert.deepEqual(parseChecked(serializeChecked(file)), file)
  assert.throws(() => parseChecked('{"schema":1,"kind":"pi-review-checked","features":{"x":{}}}'), /not usable/)
  assert.throws(() => parseChecked(JSON.stringify({ ...file, lastCheck: { at: '2026-11-02T00:00:00Z', by: 'ana@example.com' } })), /last check/)
  assert.throws(() => parseChecked(JSON.stringify({ schema: 1, kind: 'pi-review-checked', features: Object.fromEntries(Array.from({ length: 10_001 }, (_, index) => [index + 1, record])) })), /10,000 Features/)
  const merged = mergeChecked(file, { schema: 1, kind: 'pi-review-checked', features: { 201: { ...record, at: '2026-11-01T00:00:00Z', count: 9 }, 202: record } })
  assert.equal(merged.features[201].count, 3, 'the later at wins')
  assert.ok(merged.features[202])
  assert.equal(merged.lastCheck.by, ana)
  assert.throws(() => mergeCheckedText(null, serializeChecked(file), '{', true), /not used/)
})

test('DSC-10: the weekly check is due at 7 days or more, or without a last check; its Features are those of the PIs PI Review offers (TC-DSC-10)', () => {
  const now = new Date('2026-12-08T09:00:00Z')
  assert.equal(weeklyDue(null, now), true)
  assert.equal(weeklyDue({ schema: 1, kind: 'pi-review-checked', features: {} }, now), true)
  assert.equal(weeklyDue({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: '2026-12-01T09:00:00Z' }, features: {} }, now), true, 'exactly 7 days')
  assert.equal(weeklyDue({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: '2026-12-01T09:00:01Z' }, features: {} }, now), false)
  const item = (id, type, iterationPath, extra = {}) => ({ id, key: `k${id}`, workItemType: type, state: 'Active', iterationPath, title: `#${id}`, assignedTo: '', ...extra })
  const items = [item(1, 'Feature', 'P\\PI 2026.4'), item(2, 'Feature', 'P\\PI 2026.2'), item(3, 'Feature', 'P\\PI 2027.1'), item(4, 'User Story', 'P\\PI 2026.4'), item(5, 'Feature', 'P\\PI 2026.4', { state: 'Removed' })]
  assert.deepEqual(weeklyFeatures(items, null, '2026-09-21').map((entry) => entry.id), [1, 3], 'PI 26.2 ended before "PI Review starts from"; Stories and Removed Features are left out')
})

// A Git storage on the fake GitHub, as useGitStorage's thin wrappers give it.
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

test('DSC-09: the check reads only the changed Discussions, files each review under its author and PI, writes batches of 50 Features as one commit each, records count 0 without a request and never writes Azure DevOps (TC-DSC-09)', async () => {
  resetStore()
  const gh = fakeGitHub()
  const git = storeGit(gh)
  const features = Array.from({ length: 120 }, (_, index) => feature(1000 + index, index === 5 ? 0 : 2))
  const reads = []
  const read = async (id) => { reads.push(id); return { capped: false, comments: [
    { id: id * 10 + 1, text: reviewText('PI 26.4', `Learned ${id}`), author: id % 2 ? ana : ben, date: '2026-11-10T10:00:00Z' },
    { id: id * 10 + 2, text: 'A plain comment', author: ben, date: '2026-11-11T10:00:00Z' },
    ...(id === 1001 ? [{ id: id * 10 + 3, text: reviewText('PI 26.3'), author: ana, date: '2026-11-11T10:00:00Z' }, { id: id * 10 + 4, text: `${reviewText()} ${pat}`, author: ben, date: '2026-11-11T10:00:00Z' }] : []),
  ] } }
  const lines = []
  const result = await runCheck({ git, features, by: ana, start: '2026-09-21', read, rateWait: noWait, weekly: true, progress: (text) => lines.push(text), now: () => new Date('2026-12-08T09:00:00Z') })
  assert.equal(reads.length, 119, 'the Feature fetched with 0 comments is not read')
  assert.ok(!reads.includes(1005))
  assert.equal(result.commits, 3)
  assert.equal(gh.writes.length, 3)
  assert.match(gh.writes[0].message, /^PI reviews: 50 Features checked against Azure DevOps by Ana Silva/)
  assert.equal(result.stored, 120, '119 reviews of PI 26.4 and one of PI 26.3')
  assert.equal(result.lastCheck, true)
  assert.ok(lines.some((line) => /^Checking PI reviews · \d+ of 120$/.test(line)))
  const anaFile = parsePersonFile(gh.read('pi-review/discussions/PI-26.4/ana-silva.json'), 'PI-26.4')
  const benFile = parsePersonFile(gh.read('pi-review/discussions/PI-26.4/ben-okafor.json'), 'PI-26.4')
  assert.equal(anaFile.reviews.length + benFile.reviews.length, 119)
  assert.ok(anaFile.reviews.every((entry) => entry.by === ana))
  assert.equal(parsePersonFile(gh.read('pi-review/discussions/PI-26.3/ana-silva.json'), 'PI-26.3').reviews.length, 1, 'filed by the PI the heading names')
  const record = parseChecked(gh.read(checkedPath))
  assert.equal(Object.keys(record.features).length, 120)
  assert.equal(record.features[1005].count, 0)
  assert.equal(record.features[1001].notStored, 1, 'the review that looks like a secret is not stored')
  assert.equal(record.lastCheck.by, ana)
  assert.match(result.text, /Not stored: #1001 \(its text looks like a secret\)/)
  assert.ok(!result.text.includes(pat))
  for (const path of Object.keys(gh.files())) assert.ok(!/@|abcdefghijklmnopqrstuvwxyz234567/.test(gh.read(path)), `${path} holds no e-mail address or token`)
  // The pages' copy took the written files.
  assert.equal(storedFor('PI-26.4', 1001, '2026-09-21')?.length, 1)
  // A second check reads nothing (nothing changed).
  reads.length = 0
  const again = await runCheck({ git, features, by: ana, start: '2026-09-21', read, rateWait: noWait, now: () => new Date('2026-12-09T09:00:00Z') })
  assert.equal(reads.length, 0)
  assert.equal(again.commits, 0)
  assert.equal(again.lastCheck, false)
})

test('DSC-09: a stopped check keeps the batches written and the next one goes on from there; a deleted comment becomes a marker; a later Azure DevOps "updated" wins (TC-DSC-09, TC-DSC-12)', async () => {
  resetStore()
  const gh = fakeGitHub()
  const git = storeGit(gh)
  const features = Array.from({ length: 80 }, (_, index) => feature(2000 + index))
  const limited = Object.assign(new Error('429'), { limited: true })
  let refuse = true
  const read = async (id) => { if (refuse && id >= 2060) throw limited; return { capped: false, comments: [{ id: id * 10, text: reviewText(), author: ana, date: '2026-11-10T10:00:00Z' }] } }
  const rateWait = (failure) => failure?.limited ? 1 : null
  const first = await runCheck({ git, features, by: ana, start: '2026-09-21', read, rateWait, weekly: true, sleep: async () => undefined, concurrency: 1 })
  assert.equal(first.stopped, 'rate-limit')
  assert.equal(first.lastCheck, false, 'a stopped weekly check does not set the last check')
  const record = parseChecked(gh.read(checkedPath))
  assert.equal(record.lastCheck, undefined)
  assert.ok(Object.keys(record.features).length >= 50, 'the first batch is kept')
  assert.ok(!record.features[2079])
  refuse = false
  const reads = []
  const second = await runCheck({ git, features, by: ana, start: '2026-09-21', read: async (id) => { reads.push(id); return read(id) }, rateWait, weekly: true })
  assert.ok(reads.every((id) => !record.features[id]), 'only the Features not checked before')
  assert.equal(second.lastCheck, true)
  // An edit in Azure DevOps (count and date changed) and a deletion.
  const changed = features.map((item) => item.id === 2000 || item.id === 2001 ? { ...item, commentCount: 2, changedDate: '2026-12-01T00:00:00Z' } : item)
  const third = await runCheck({ git, features: changed, by: ben, start: '2026-09-21', read: async (id) => ({ capped: false, comments: id === 2000 ? [{ id: 20000, text: reviewText('PI 26.4', 'Edited in Azure DevOps'), author: ana, date: '2026-11-10T10:00:00Z', updated: '2026-12-01T00:00:00Z' }] : [] }), rateWait })
  assert.equal(third.markers, 1)
  const file = parsePersonFile(gh.read('pi-review/discussions/PI-26.4/ana-silva.json'), 'PI-26.4')
  assert.match(file.reviews.find((entry) => entry.featureId === 2000).learnings, /Edited in Azure DevOps/)
  assert.ok(isMarker(file.reviews.find((entry) => entry.featureId === 2001)))
  assert.match(gh.writes.at(-1).message, /by Ben Okafor/, 'the check writes other people\'s files with the runner\'s name')
})

test('DSC-09, DSC-03: the check never writes over a file that cannot be used, and a write made meanwhile is merged at the commit (TC-DSC-09)', async () => {
  resetStore()
  const gh = fakeGitHub({ files: { 'pi-review/discussions/PI-26.4/ana-silva.json': '{"not":"a review file"}' } })
  const git = storeGit(gh)
  const read = async (id) => ({ capped: false, comments: [{ id: id * 10, text: reviewText(), author: id === 3000 ? ana : ben, date: '2026-11-10T10:00:00Z' }] })
  // Someone saves Ben's file between the read and the commit (the build reads at the commit).
  let once = true
  const racing = { ...git, readAt: async (path, commit) => { if (once && path.endsWith('ben-okafor.json')) { once = false; gh.put('pi-review/discussions/PI-26.4/ben-okafor.json', textOf([review(9999, 1, { by: ben })], { person: ben })) } return git.readAt(path, commit) } }
  const result = await runCheck({ git: racing, features: [feature(3000), feature(3001)], by: ana, start: '2026-09-21', read, rateWait: noWait })
  assert.equal(gh.read('pi-review/discussions/PI-26.4/ana-silva.json'), '{"not":"a review file"}', 'not written over')
  assert.match(result.text, /#3000 \(pi-review\/discussions\/PI-26.4\/ana-silva.json is not used/)
  const ben2 = parsePersonFile(gh.read('pi-review/discussions/PI-26.4/ben-okafor.json'), 'PI-26.4')
  assert.deepEqual(ben2.reviews.map((entry) => entry.featureId).sort(), [3001, 9999], 'the concurrent save is kept')
  // The pages name the file and its reason, and do not use it.
  const state = await loadFolder(git, 'PI-26.4', { fresh: true })
  assert.equal(state.unusable, 1)
  assert.match(state.problems[0], /^pi-review\/discussions\/PI-26.4\/ana-silva.json is not used: it is not a PI review file/)
})

test('DSC-11: Check now checks only the Features given and never changes lastCheck.at; it cannot run with sample data, in View as, without the PAT, without Git or with a read-only token (TC-DSC-11)', async () => {
  resetStore()
  const lastCheck = { at: '2026-12-01T00:00:00Z', by: ben }
  const gh = fakeGitHub({ files: { [checkedPath]: serializeChecked({ schema: 1, kind: 'pi-review-checked', lastCheck, features: {} }) } })
  const git = storeGit(gh)
  const env = { email: '', name: ana, viewingAs: '', isSample: false, config: { organization: 'o', project: 'p', team: 't' }, pat: 'x', items: [], addAudit: () => undefined, reviewGit: git }
  const reads = []
  await checkFeatures(env, [feature(4000), feature(4001)], { read: async (id) => { reads.push(id); return { capped: false, comments: [] } }, rateWait: noWait })
  assert.deepEqual(reads.sort(), [4000, 4001])
  assert.deepEqual(parseChecked(gh.read(checkedPath)).lastCheck, lastCheck)
  assert.equal(lastCheckedText(parseChecked(gh.read(checkedPath))), `Last checked against Azure DevOps on ${formatDate('2026-12-01T00:00:00Z')} by Ben Okafor`)
  assert.match(checkBlock({ ...env, isSample: true }), /sample/)
  assert.match(checkBlock({ ...env, viewingAs: 'Tia' }), /Viewing as Tia/)
  assert.match(checkBlock({ ...env, pat: '' }), /PAT/)
  assert.match(checkBlock({ ...env, reviewGit: undefined }), /Git storage/)
  assert.match(checkBlock({ ...env, reviewGit: { ...git, writeBlock: 'View only: your Git token can read but not save.' } }), /read but not save/)
  assert.equal(checkBlock(env), '')
  await assert.rejects(checkFeatures({ ...env, isSample: true }, [feature(1)], { read: async () => ({ comments: [], capped: false }), rateWait: noWait }), /sample/)
  assert.match(storeOffReason({ isSample: true }), /sample/)
  assert.match(storeOffReason({ isSample: false }), /not connected/)
})

test('DSC-05, DSC-06: after a post the poster\'s own file gets the review (as read back), never "You"; a failed Git save does not throw and says the review is in Azure DevOps; nothing with a read-only token (TC-DSC-05, TC-DSC-06)', async () => {
  resetStore(); clearDiscussions()
  const gh = fakeGitHub()
  const git = storeGit(gh)
  const env = { email: '', name: ana, viewingAs: '', isSample: false, config: null, pat: '', items: [], addAudit: () => undefined, reviewGit: git }
  const item = { id: 501, key: 'k501', title: 'Rig' }
  setDiscussion('k501', { state: 'done', comments: [{ id: 77, text: reviewText(), author: 'Ana Silva', date: '2026-12-08T09:00:00Z' }], capped: false, readAt: '' })
  const saved = await saveAfterPost(env, [{ item, commentId: 77, text: '<p>ignored</p>' }])
  assert.equal(saved.failed, false)
  assert.match(saved.text, /Stored in Git \(pi-review\/discussions\/PI-26.4\/ana-silva.json\)/)
  assert.equal(gh.writes.at(-1).message.replace(/ \[saved .*$/, ''), 'PI review: #501 by Ana Silva')
  // Not read back: built from the text posted, with the known display name — never "You".
  const posted = await saveAfterPost({ ...env, name: 'Ben Okafor' }, [{ item: { id: 502, key: 'k502', title: 'X' }, commentId: 78, text: reviewText() }, { item: { id: 503, key: 'k503', title: 'Y' }, commentId: 79, text: reviewText() }])
  assert.match(posted.text, /ben-okafor\.json/)
  assert.match(gh.writes.at(-1).message, /^PI reviews: 2 by Ben Okafor/)
  const noName = await saveAfterPost({ ...env, name: '' }, [{ item: { id: 504, key: 'k504', title: 'Z' }, commentId: 80, text: reviewText() }])
  assert.match(noName.text, /no display name/)
  assert.ok(!Object.keys(gh.files()).some((path) => /you\.json|unknown\.json/.test(path)))
  // A failed save: the post stays; the job says so.
  const failing = await saveAfterPost({ ...env, reviewGit: { ...git, scope: 'other', queue: async () => { throw new Error('GitHub could not be reached') } } }, [{ item, commentId: 77, text: '' }])
  assert.equal(failing.failed, true)
  assert.match(failing.text, /Not stored in Git .*GitHub could not be reached.*the review is in Azure DevOps and the next check stores it/)
  const readOnly = await saveAfterPost({ ...env, reviewGit: { ...git, writeBlock: 'View only: your Git token can read but not save.' } }, [{ item, commentId: 77, text: '' }])
  assert.match(readOnly.text, /Not stored in Git \(View only/)
  assert.deepEqual(await saveAfterPost({ ...env, isSample: true }, [{ item, commentId: 77, text: '' }]), { text: '', failed: false })
  assert.deepEqual(await saveAfterPost({ ...env, viewingAs: 'Tia' }, [{ item, commentId: 77, text: '' }]), { text: '', failed: false })
  clearDiscussions()
})

test('DSC-08, DSC-12: the pages\' hints and lines — changed since the check, not checked yet, the status line, the backfill line; a Feature without a record or stored review is read as before (TC-DSC-08, TC-DSC-12)', async () => {
  resetStore()
  const record = { schema: 1, kind: 'pi-review-checked', lastCheck: { at: '2026-12-01T00:00:00Z' }, features: { 1: { count: 2, changed: 'a', at: '2026-12-01T00:00:00Z' }, 3: { count: 0, changed: 'c', at: '2026-12-01T00:00:00Z' } } }
  assert.equal(changeHint({ id: 1, commentCount: 2, changedDate: 'a' }, record), '')
  assert.equal(changeHint({ id: 1, commentCount: 3, changedDate: 'a' }, record), `Changed in Azure DevOps since the check on ${formatDate('2026-12-01T00:00:00Z')}: a review written there shows after the next check.`)
  assert.match(changeHint({ id: 2 }, record), /^Not checked yet: /)
  assert.equal(storeStatusLine([{ id: 1, commentCount: 3, changedDate: 'a' }, { id: 2 }, { id: 3, commentCount: 0, changedDate: 'c' }], record), `Reviews from Git storage · checked against Azure DevOps on ${formatDate('2026-12-01T00:00:00Z')} · 1 Feature changed since · 1 not checked yet`)
  assert.equal(backfillText({ done: 50, total: 579, firstTime: true }), 'PI reviews are being stored in Git for the first time: 50 of 579 Features checked.')
  const gh = fakeGitHub({ files: { [checkedPath]: serializeChecked(record), 'pi-review/discussions/PI-26.4/ana-silva.json': textOf([review(1, 11)]) } })
  const git = storeGit(gh)
  await loadChecked(git); await loadFolder(git, 'PI-26.4')
  assert.equal(folderState('PI-26.4').status, 'ready')
  assert.equal(storedFor('PI-26.4', 1, '2026-09-21').length, 1)
  assert.deepEqual(storedFor('PI-26.4', 3, '2026-09-21'), [], 'checked, no review: Not reviewed at once')
  assert.equal(storedFor('PI-26.4', 2, '2026-09-21'), undefined, 'never checked and nothing stored: read as before')
  assert.deepEqual(storedFor('PI-26.4', 1, '2026-11-03'), [], 'only the reviews on or after "PI Review starts from"')
  assert.match(checkResultText({ planned: 2, read: 1, empty: 1, stored: 1, markers: 0, failed: 0, notStored: [], stopped: '', error: '', commits: 1, lastCheck: true }), /^2 Features changed since the last check · 1 Discussion read · 1 review stored · 0 removals marked · 1 Feature without comments recorded\.$/)
})

test('DSC-14: the store is loaded on demand — the modules of the main script import it only with import() or as a type; the pages that use it are lazy (TC-DSC-14)', async () => {
  const { readFileSync } = await import('node:fs')
  const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
  for (const path of ['App.tsx', 'useGitStorage.ts', 'piReviewWriter.ts', 'usePiMeeting.ts', 'piMeetingPrepare.ts', 'reviewEnv.ts', 'components/CloseItemsDialog.tsx']) {
    const text = source(path)
    assert.doesNotMatch(text, /^\s*import\s+(?!type\b)[^;]*from\s+'\.{1,2}\/(?:\.\.\/)?piReviewStore'/m, `${path} imports the store statically`)
  }
  const app = source('App.tsx')
  for (const page of ['PiReviewPage', 'MyPiReviewPage']) assert.match(app, new RegExp(`lazy\\(\\(\\) => import\\('\\./pages/${page}'\\)`), `${page} is a lazy page`)
})

test('DSC-08: a change to a file of the PI review store in Git never raises a "newer file" notice — the pages read the store again when they show the PI (TC-DSC-08)', async () => {
  const { pagesOfFile } = await import('../src/gitWatch.ts')
  const plan = 'data/planning-data.json'
  assert.deepEqual(pagesOfFile('data/pi-review/discussions/PI-26.4/rita-gomez.json', plan), { pages: [], loader: 'none' })
  assert.deepEqual(pagesOfFile('data/pi-review/discussions/checked.json', plan), { pages: [], loader: 'none' })
})
