import test from 'node:test'
import assert from 'node:assert/strict'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import {
  checkedPath, checkResultText, entryFromComment, folderState, checkedState, loadChecked, loadFolder, maxCheckedFeatures, maxFileBytes, mergeChecked, mergeCheckedText, mergeStoreText, parseChecked,
  parsePersonFile, resetStore, serializeChecked,
} from '../src/piReviewStore.ts'

// The low-severity test gaps of the M10 review in the PI review store (M10-043…M10-046; TC-DSC-46…TC-DSC-49): the
// branches of entryFromComment, the strict reads and the merge limits, the check's result text, and the request
// de-duplication and scope guards of the reads. Synthetic names and data only.
const ana = 'Ana Silva'
const pat = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrst'
const comment = (extra = {}) => ({ id: 11, text: 'Feature Review for PI 26.4\nLearnings: calibrate first\nStruggles: None', author: ana, date: '2026-11-02T10:00:00Z', ...extra })
const feature = { id: 201, title: 'Lab rig upgrade' }

test('DSC-02, DSC-04: entryFromComment — a heading without a PI number, a comment without a valid date, a secret in the Feature title, and the fields of the form setup in use (TC-DSC-46)', () => {
  // no-pi: a heading "Feature Review for PI 26" names no PI number with a part after the dot.
  assert.deepEqual(entryFromComment(comment({ text: 'Feature Review for PI 26\nLearnings: calibrate first' }), feature), { notStored: 'no-pi' })
  // no-date: the written date, or an edited date, that is not a valid time.
  assert.deepEqual(entryFromComment(comment({ date: 'yesterday' }), feature), { notStored: 'no-date' })
  assert.deepEqual(entryFromComment(comment({ date: '' }), feature), { notStored: 'no-date' })
  assert.deepEqual(entryFromComment(comment({ updated: '2026-13-45T99:00:00Z' }), feature), { notStored: 'no-date' })
  assert.ok('entry' in entryFromComment(comment({ updated: '2026-11-03T10:00:00Z' }), feature), 'a valid edited date is stored')
  // secret: the comment's text is clean, the Feature's title holds a token.
  assert.deepEqual(entryFromComment(comment(), { id: 201, title: `Rig ${pat}` }), { notStored: 'secret' })
  // The form setup: a field added to the form is stored under extra (by its id), the built-in ones by name.
  const setup = builtInFormSetup()
  setup.fields = [...setup.fields, { id: 'f-1', label: 'Customer impact', heading: 'Customer impact', type: 'longtext', options: [], required: false, defaultValue: '', help: '' }]
  const text = 'Feature Review for PI 26.4\nLearnings: calibrate first\nStruggles: None\nCustomer impact: two labs waited a week'
  const made = entryFromComment(comment({ text }), feature, setup)
  assert.deepEqual(made.entry.extra, { 'f-1': 'two labs waited a week' })
  assert.equal(made.entry.learnings, 'calibrate first')
  assert.equal(entryFromComment(comment({ text }), feature).entry.extra, undefined, 'without the setup the heading is not a field of the form')
})

test('DSC-03, DSC-07: the strict reads refuse what they must — parsePersonFile, parseChecked and the limits of mergeChecked; mergeStoreText hands checked.json to the record merge (TC-DSC-47)', () => {
  // parsePersonFile: not an object, and no list of reviews.
  for (const text of ['[]', 'null', '"text"', '7']) assert.throws(() => parsePersonFile(text, 'PI-26.4'), /^Error: it is not a PI review file$/, text)
  assert.throws(() => parsePersonFile(JSON.stringify({ schema: 1, kind: 'pi-review-discussions', person: ana, pi: 'PI 26.4', reviews: {} }), 'PI-26.4'), /it has no list of reviews/)
  assert.throws(() => parsePersonFile(JSON.stringify({ schema: 1, kind: 'pi-review-discussions', person: ana, pi: 'PI 26.4' }), 'PI-26.4'), /it has no list of reviews/)
  // parseChecked, table-driven: each refusal with its reason.
  const record = { count: 1, changed: '2026-11-01T00:00:00Z', at: '2026-11-02T00:00:00Z' }
  const good = { schema: 1, kind: 'pi-review-checked', lastCheck: { at: '2026-11-02T00:00:00Z', by: ana }, features: { 201: record } }
  assert.deepEqual(parseChecked(JSON.stringify(good)), good)
  const refusals = [
    [`{"pad":"${'x'.repeat(maxFileBytes)}"}`, /larger than 900,000 bytes/],
    ['{', /not valid JSON/],
    ['[]', /^Error: it is not a check record$/],
    ['null', /^Error: it is not a check record$/],
    [JSON.stringify({ ...good, schema: 2 }), /not a check record \(schema 1, kind pi-review-checked\)/],
    [JSON.stringify({ ...good, kind: 'pi-review-discussions' }), /not a check record \(schema 1/],
    [JSON.stringify({ ...good, extra: 1 }), /not a check record \(schema 1/],
    [JSON.stringify({ ...good, lastCheck: null }), /last check is not usable/],
    [JSON.stringify({ ...good, lastCheck: [] }), /last check is not usable/],
    [JSON.stringify({ ...good, lastCheck: { at: 'Monday' } }), /last check is not usable/],
    [JSON.stringify({ ...good, lastCheck: { at: '2026-11-02T00:00:00Z', where: 'x' } }), /last check is not usable/],
    [JSON.stringify({ ...good, lastCheck: { at: '2026-11-02T00:00:00Z', by: ' Ana' } }), /last check is not usable/],
    [JSON.stringify({ schema: 1, kind: 'pi-review-checked' }), /it has no Features/],
    [JSON.stringify({ ...good, features: [] }), /it has no Features/],
    [JSON.stringify({ ...good, features: { '0': record } }), /record of Feature 0 is not usable/],
    [JSON.stringify({ ...good, features: { 201: null } }), /record of Feature 201 is not usable/],
    [JSON.stringify({ ...good, features: { 201: [] } }), /record of Feature 201 is not usable/],
    [JSON.stringify({ ...good, features: { 201: { ...record, extra: 1 } } }), /record of Feature 201 is not usable/],
    [JSON.stringify({ ...good, features: { 201: { ...record, count: -1 } } }), /record of Feature 201 is not usable/],
    [JSON.stringify({ ...good, features: { 201: { ...record, count: 1.5 } } }), /record of Feature 201 is not usable/],
    [JSON.stringify({ ...good, features: { 201: { ...record, changed: 5 } } }), /record of Feature 201 is not usable/],
    [JSON.stringify({ ...good, features: { 201: { ...record, changed: 'x'.repeat(41) } } }), /record of Feature 201 is not usable/],
    [JSON.stringify({ ...good, features: { 201: { ...record, at: 'later' } } }), /record of Feature 201 is not usable/],
    [JSON.stringify({ ...good, features: { 201: { ...record, notStored: -2 } } }), /record of Feature 201 is not usable/],
  ]
  for (const [text, reason] of refusals) assert.throws(() => parseChecked(text), reason, text.slice(0, 120))
  // mergeChecked's limits: more than 10,000 Features together, or more than 900,000 bytes, refuse the save.
  const many = (from, count, extra = {}) => ({ schema: 1, kind: 'pi-review-checked', features: Object.fromEntries(Array.from({ length: count }, (_, index) => [from + index, { ...record, ...extra }])) })
  assert.equal(Object.keys(mergeChecked(many(1, 6000), many(6001, 4000)).features).length, maxCheckedFeatures, 'exactly 10,000 Features together')
  assert.throws(() => mergeChecked(many(1, 6000), many(6001, 4001)), /^Error: The check record would pass its limits \(10,000 Features, 900,000 bytes\): nothing was written to it\.$/)
  const long = { changed: 'c'.repeat(40) }
  assert.throws(() => mergeChecked(many(100_000_000, 5000, long), many(200_000_000, 4000, long)), /would pass its limits/, 'under 10,000 Features but over 900,000 bytes')
  // mergeStoreText: a checked.json (kind pi-review-checked) is merged as the check record, not as a person's file.
  const theirs = { schema: 1, kind: 'pi-review-checked', lastCheck: { at: '2026-11-01T00:00:00Z', by: 'Ben Okafor' }, features: { 202: record } }
  const mine = { schema: 1, kind: 'pi-review-checked', lastCheck: { at: '2026-11-03T00:00:00Z', by: ana }, features: { 201: record } }
  const merged = mergeStoreText(null, serializeChecked(mine), serializeChecked(theirs), true)
  assert.equal(merged, mergeCheckedText(null, serializeChecked(mine), serializeChecked(theirs), true))
  assert.deepEqual(parseChecked(merged), { schema: 1, kind: 'pi-review-checked', lastCheck: mine.lastCheck, features: { 201: record, 202: record } })
  assert.throws(() => mergeStoreText(null, serializeChecked(mine), '{', true), /^Error: The check record in Git is not used \(it is not valid JSON\): nothing was written to it\.$/)
})

test('DSC-09: the check\'s result text — more than 10 not stored, Discussions not read, the stops for access and Git, and a record that could not be written (TC-DSC-48)', () => {
  const result = (extra = {}) => ({ planned: 12, read: 11, empty: 0, stored: 3, markers: 1, failed: 0, notStored: [], stopped: '', error: '', commits: 1, lastCheck: false, ...extra })
  const head = '12 Features changed since the last check · 11 Discussions read · 3 reviews stored · 1 removal marked.'
  assert.equal(checkResultText(result()), head)
  // Not stored: the first 10 named, the rest counted; the same Feature and reason once.
  const notStored = [...Array.from({ length: 12 }, (_, index) => ({ id: 300 + index, why: 'its text looks like a secret' })), { id: 300, why: 'its text looks like a secret' }]
  assert.equal(checkResultText(result({ notStored })), `${head} Not stored: ${Array.from({ length: 10 }, (_, index) => `#${300 + index} (its text looks like a secret)`).join(', ')} and 2 more.`)
  assert.equal(checkResultText(result({ notStored: notStored.slice(0, 10) })), `${head} Not stored: ${Array.from({ length: 10 }, (_, index) => `#${300 + index} (its text looks like a secret)`).join(', ')}.`, 'exactly 10: no "more"')
  assert.equal(checkResultText(result({ failed: 1 })), `${head} 1 Discussion could not be read: checked again next time.`)
  assert.equal(checkResultText(result({ failed: 2 })), `${head} 2 Discussions could not be read: checked again next time.`)
  assert.equal(checkResultText(result({ stopped: 'access' })), `${head} Stopped: Azure DevOps refused the read. Check the PAT (Work Items, Read).`)
  assert.equal(checkResultText(result({ stopped: 'git', error: 'GitHub refused the write (409).' })), `${head} Stopped: the PI reviews could not be saved to Git (GitHub refused the write (409)). The batches saved before are kept; the next check goes on from there.`)
  assert.equal(checkResultText(result(), `${checkedPath} is not used: it is not valid JSON.`), `${head} ${checkedPath} is not used: it is not valid JSON. The check record was not written.`)
  // Together, in this order.
  assert.equal(checkResultText(result({ failed: 1, stopped: 'git', error: 'offline' }), 'The record is not usable.'), `${head} 1 Discussion could not be read: checked again next time. Stopped: the PI reviews could not be saved to Git (offline). The batches saved before are kept; the next check goes on from there. The record is not usable. The check record was not written.`)
})

// A PI review Git whose reads are held until released, counting the requests.
function heldGit(scope, files = {}) {
  const calls = { list: 0, read: 0, readBlobs: 0 }, gates = []
  const hold = () => new Promise((resolve) => gates.push(resolve))
  const git = {
    scope, writeBlock: '',
    list: async () => { calls.list += 1; await hold(); return Object.keys(files).map((name) => ({ name, sha: `sha-${name}`, type: 'file' })) },
    readBlobs: async (shas) => { calls.readBlobs += 1; return new Map(shas.map((sha) => [sha, files[sha.slice(4)]])) },
    read: async () => { calls.read += 1; await hold(); return { text: files['checked.json'] ?? null } },
    readAt: async () => null, queue: async () => undefined, commit: async () => undefined,
  }
  return { git, calls, release: () => { for (const gate of gates.splice(0)) gate() }, waiting: () => gates.length }
}
const settle = async () => { for (let turn = 0; turn < 20; turn += 1) await new Promise((resolve) => setImmediate(resolve)) }
const until = async (check) => { for (let tries = 0; tries < 1000 && !check(); tries += 1) await new Promise((resolve) => setImmediate(resolve)); assert.ok(check(), 'reached') }
const personText = (person, featureId) => JSON.stringify({ schema: 1, kind: 'pi-review-discussions', person, pi: 'PI 26.4', reviews: [{ featureId, commentId: 1, featureTitle: `Feature ${featureId}`, pi: 'PI 26.4', by: person, written: '2026-11-02T10:00:00Z', text: 'Feature Review for PI 26.4' }] })
const checkedText = (by) => serializeChecked({ schema: 1, kind: 'pi-review-checked', lastCheck: { at: '2026-11-02T00:00:00Z', by }, features: {} })

test('DSC-08: the reads are not repeated — two loads of a folder or of the check record while one runs make one request, a ready copy none; a read that ends after a switch to another Git storage is not kept (TC-DSC-49)', async () => {
  resetStore()
  // Two loads of the same folder while the first runs: one listing, the same promise.
  const a = heldGit('repo-a', { 'ana-silva.json': personText(ana, 201) })
  const first = loadFolder(a.git, 'PI-26.4'), second = loadFolder(a.git, 'PI-26.4')
  assert.equal(second, first, 'the running read is shared')
  await until(() => a.waiting() === 1)
  a.release()
  const state = await first
  assert.equal(a.calls.list, 1)
  assert.equal(state.status, 'ready')
  const again = loadFolder(a.git, 'PI-26.4')
  await settle()
  assert.equal(a.calls.list, 1, 'a ready folder is not read again')
  a.release()
  assert.equal(await again, state)
  // The check record the same way.
  const record = heldGit('repo-a', { 'checked.json': checkedText(ana) })
  const r1 = loadChecked(record.git), r2 = loadChecked(record.git)
  assert.equal(r2, r1)
  await until(() => record.waiting() === 1)
  record.release()
  const checked = await r1
  assert.equal(record.calls.read, 1)
  assert.equal(checked.record.lastCheck.by, ana)
  const reread = loadChecked(record.git)
  await settle()
  assert.equal(record.calls.read, 1, 'a ready record is not read again')
  record.release()
  assert.equal(await reread, checked)
  // A switch of Git storage while a read runs: the old read's result is not kept for the new storage.
  resetStore()
  const old = heldGit('repo-old', { 'ana-silva.json': personText(ana, 201), 'checked.json': checkedText(ana) })
  const oldFolder = loadFolder(old.git, 'PI-26.4'), oldRecord = loadChecked(old.git)
  await until(() => old.waiting() === 2)
  const next = heldGit('repo-new', { 'ben-okafor.json': personText('Ben Okafor', 202), 'checked.json': checkedText('Ben Okafor') })
  const newFolder = loadFolder(next.git, 'PI-26.4'), newRecord = loadChecked(next.git)
  await until(() => next.waiting() === 2)
  next.release()
  await Promise.all([newFolder, newRecord])
  old.release()
  const [oldState, oldChecked] = await Promise.all([oldFolder, oldRecord])
  assert.equal(oldState.status, 'ready', 'the old read finished')
  assert.ok(oldState.byFeature.has(201) && oldChecked.record.lastCheck.by === ana)
  assert.deepEqual([...folderState('PI-26.4').byFeature.keys()], [202], 'the new storage’s folder is kept')
  assert.equal(checkedState().record.lastCheck.by, 'Ben Okafor', 'the new storage’s record is kept')
  assert.equal(next.calls.list, 1)
  assert.equal(next.calls.read, 1)
  resetStore()
})
