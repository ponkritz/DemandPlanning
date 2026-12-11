import test from 'node:test'
import assert from 'node:assert/strict'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { piCutoff } from '../src/piReviewStart.ts'
import { piOptions } from '../src/piReview.ts'
import { freeStartSlot, meetingPassed, moveButton, moveCandidatesOf, movePiOf, moveResultText, moveReviewedFeatures, moveTargetPath, moveTitle, openStoriesOf, startSlotHolder, takeStartSlot } from '../src/piReviewMove.ts'

// PIR-220…PIR-222: the move after the PI Review meeting — which PI, which Features (only my own latest review for the PI
// saying Yes, with a known Moves to PI), where they go (the PI node), their open User Stories and the write. Synthetic
// data only.
const it = (path, start, finish) => ({ name: path.split('\\').at(-1), path, ...(start ? { attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${finish}T00:00:00Z` } } : {}) })
const tree = [it('Q'), it('Q\\PI 26.4'), it('Q\\PI 26.4\\Sprint 6', '2026-12-07', '2026-12-20'), it('Q\\PI 27.1', '2026-12-21', '2027-03-28'), it('Q\\PI 27.1\\Sprint 1', '2026-12-21', '2027-01-03')]
const item = (id, type, assignedTo, iterationPath, { state = 'Active', email, parentId } = {}) => ({ id, key: `org/q/${id}`, title: `${type} ${id}`, workItemType: type, state, assignedTo, ...(email ? { assignedToEmail: email } : {}), iterationPath, areaPath: 'Q', organization: 'org', project: 'q', ...(parentId ? { parentId } : {}) })
const rita = { email: 'rita.gomez@example.com', name: 'Rita Gomez' }
const items = [
  item(201, 'Feature', 'Rita Gomez', 'Q\\PI 26.4\\Sprint 6', { email: rita.email }),
  item(202, 'Feature', 'Rita Gomez', 'Q\\PI 26.4', { email: rita.email }),
  item(203, 'Feature', 'Rita Gomez', 'Q\\PI 26.4', { email: rita.email }),
  item(204, 'Feature', 'Rita Gomez', 'Q\\PI 26.4', { email: rita.email }),
  item(205, 'Feature', 'Ben Okafor', 'Q\\PI 26.4', { email: 'ben.okafor@example.com' }),
  item(206, 'Feature', 'Rita Gomez', 'Q\\PI 26.4', { email: rita.email }),
  item(207, 'Feature', 'Rita Gomez', 'Q\\PI 26.4', { email: rita.email }),
  item(301, 'User Story', 'Rita Gomez', 'Q\\PI 26.4\\Sprint 6', { parentId: 201 }),
  item(302, 'User Story', 'Ben Okafor', 'Q\\PI 26.4', { parentId: 201, state: 'New' }),
  item(303, 'User Story', 'Rita Gomez', 'Q\\PI 26.4', { parentId: 201, state: 'Closed' }),
  item(304, 'User Story', 'Rita Gomez', 'Q\\PI 26.4', { parentId: 201, state: 'Removed' }),
  item(305, 'User Story', 'Rita Gomez', 'Q\\PI 27.1\\Sprint 1', { parentId: 201 }),
]
const comment = (id, move, { movePi = 'PI 27.1', author = 'Rita Gomez', date = '2026-12-10T10:00:00Z', reviewedPi = 'PI 26.4' } = {}) => ({ id, author, date, text: buildReviewComment({ learnings: 'Calibrate first', struggles: 'None', move, moveReason: '', movePi, mode: 'Review Offline', remarks: '', reviewedPi }) })
const done = (comments) => ({ state: 'done', comments, capped: false, readAt: '2026-12-10T08:00:00Z' })
const partly = (id) => ({ id, author: 'Rita Gomez', date: '2026-12-10T10:00:00Z', text: 'Feature Review for PI 26.4\nLearnings of PI 26.4:\n- a\nStruggles of PI 26.4:\n- b\nWhether the feature needs to be shifted to PI 27.1 : Partly, the tests remain' })
const discussions = {
  201: done([comment(11, 'Yes')]), // Yes → moves
  202: done([comment(12, 'No')]), // No
  203: done([partly(13)]), // Partly
  204: done([comment(14, 'Yes', { author: 'Ben Okafor' })]), // Yes, but not my review
  205: done([comment(15, 'Yes', { author: 'Ben Okafor' })]), // Ben's Feature
  206: done([comment(16, 'Yes', { date: '2026-12-01T10:00:00Z' }), comment(17, 'No', { date: '2026-12-09T10:00:00Z' })]), // my latest says No
  207: done([comment(18, 'Yes', { movePi: 'PI 29.4' })]), // Moves to a PI not known
}
const options = piOptions(tree, items)
const setup = builtInFormSetup()
const candidates = (overrides = {}) => moveCandidatesOf({ items, pi: 'Q\\PI 26.4', me: rita, name: 'Rita Gomez', setup, options, entryOf: (feature) => ({ ...discussions, ...overrides })[feature.id], ...overrides.$ })

test('PIR-220: which PI — the latest meeting that has passed (from the day after it, local day), holding my Features (TC-PIR-302)', () => {
  const cutoff = piCutoff('2026-09-21', tree, options)
  const set = { meetingDates: { 'PI 26.4': '2026-12-15' } }
  assert.equal(meetingPassed('2026-12-15', '2026-12-15'), false, 'the meeting day: not yet')
  assert.equal(meetingPassed('2026-12-16', '2026-12-15'), true, 'the day after')
  assert.equal(meetingPassed('2026-12-14', '2026-12-15'), false)
  assert.equal(movePiOf(options, cutoff, set, '2026-12-15', () => true), undefined)
  assert.deepEqual(movePiOf(options, cutoff, set, '2026-12-16', () => true), { pi: 'Q\\PI 26.4', meeting: '2026-12-15' })
  assert.equal(movePiOf(options, cutoff, set, '2026-12-16', () => false), undefined, 'none of my Features in it')
  assert.equal(movePiOf(options, cutoff, {}, '2027-06-01', () => true), undefined, 'no meeting date: nothing')
  // Two meetings held: the later one first.
  assert.equal(movePiOf(options, cutoff, { meetingDates: { 'PI 26.4': '2026-12-15', 'PI 2027.1': '2027-03-31' } }, '2027-04-01', () => true)?.pi, 'Q\\PI 27.1')
})

test('PIR-220: which Features — only mine, only my own latest review for the PI saying Yes, Moves to known, not already moved (TC-PIR-303)', () => {
  const found = candidates()
  assert.equal(found.known, true)
  assert.deepEqual(found.rows.map((row) => row.feature.id), [201])
  const [row] = found.rows
  assert.equal(row.fromPi, 'PI 26.4')
  assert.equal(row.toPi, 'PI 27.1')
  assert.equal(row.target, 'Q\\PI 27.1', 'the PI node, not a Sprint')
  // The open User Stories (not Closed, not Removed, not in the PI already), whoever they are assigned to.
  assert.deepEqual(row.stories.map((story) => story.id), [301, 302])
  // Already in the PI: not offered.
  const moved = items.map((entry) => entry.id === 201 ? { ...entry, iterationPath: 'Q\\PI 27.1' } : entry)
  assert.deepEqual(moveCandidatesOf({ items: moved, pi: 'Q\\PI 26.4', me: rita, name: 'Rita Gomez', setup, options, entryOf: (feature) => discussions[feature.id] }).rows, [])
  // Moves to in the review is PI 2027.1 (another spelling): the same PI.
  assert.deepEqual(candidates({ 201: done([comment(21, 'Yes', { movePi: 'PI 2027.1' })]) }).rows.map((entry) => entry.target), ['Q\\PI 27.1'])
  // A review for another PI does not count.
  assert.deepEqual(candidates({ 201: done([comment(22, 'Yes', { reviewedPi: 'PI 26.3' })]) }).rows, [])
  // Ben's own Features for Ben.
  assert.deepEqual(moveCandidatesOf({ items, pi: 'Q\\PI 26.4', me: { email: 'ben.okafor@example.com', name: 'Ben Okafor' }, name: 'Ben Okafor', setup, options, entryOf: (feature) => discussions[feature.id] }).rows.map((entry) => entry.feature.id), [205])
  // A Discussion still being read: not known yet; a failed read: that Feature left out.
  assert.equal(candidates({ 202: { state: 'loading', since: 1 } }).known, false)
  assert.equal(candidates({ 202: undefined }).known, false)
  assert.deepEqual(candidates({ 201: { state: 'error', error: 'busy' } }), { known: true, rows: [] })
  // The stored review (DSC-08) counts until the Discussion is read.
  assert.deepEqual(candidates({ 201: undefined, $: { storedOf: (feature) => feature.id === 201 ? [comment(31, 'Yes')] : undefined } }).rows.map((entry) => entry.feature.id), [201])
  // Without my name: nothing is known.
  assert.equal(moveCandidatesOf({ items, pi: 'Q\\PI 26.4', me: rita, name: '', setup, options, entryOf: (feature) => discussions[feature.id] }).known, false)
})

test('PIR-220: where to — the PI node by its number; with several, the one beside the Feature’s own PI; unknown or ambiguous: none (TC-PIR-303)', () => {
  assert.equal(moveTargetPath('PI 27.1', { iterationPath: 'Q\\PI 26.4\\Sprint 6' }, options), 'Q\\PI 27.1')
  assert.equal(moveTargetPath('PI 29.4', { iterationPath: 'Q\\PI 26.4' }, options), undefined)
  assert.equal(moveTargetPath('', { iterationPath: 'Q\\PI 26.4' }, options), undefined)
  const two = ['A\\PI 27.1', 'B\\PI 27.1', 'B\\PI 26.4']
  assert.equal(moveTargetPath('PI 27.1', { iterationPath: 'B\\PI 26.4\\Sprint 2' }, two), 'B\\PI 27.1')
  assert.equal(moveTargetPath('PI 27.1', { iterationPath: 'C\\PI 26.4' }, two), undefined)
  // A Sprint named like a PI ("PI 27.1.1") is never the PI.
  assert.equal(moveTargetPath('PI 27.1', { iterationPath: 'Q\\PI 26.4' }, ['Q\\PI 27.1.1']), undefined)
  assert.deepEqual(openStoriesOf(items, { id: 201 }, 'PI 27.1').map((story) => story.id), [301, 302])
})

test('PIR-221: the words and the start slot shared with the reminder (TC-PIR-304)', () => {
  const rows = candidates().rows
  assert.equal(moveTitle(rows), 'Move 1 Feature to PI 27.1')
  assert.equal(moveButton(rows), 'Move 1 Feature')
  assert.equal(moveTitle([...rows, { ...rows[0], toPi: 'PI 27.2' }]), 'Move 2 Features to their next PI')
  // One start pop-up at a time.
  assert.equal(takeStartSlot('reminder'), true)
  assert.equal(takeStartSlot('move'), false)
  assert.equal(startSlotHolder(), 'reminder')
  freeStartSlot('move')
  assert.equal(startSlotHolder(), 'reminder')
  freeStartSlot('reminder')
  assert.equal(takeStartSlot('move'), true)
  freeStartSlot('move')
  assert.equal(startSlotHolder(), '')
})

test('PIR-222: the write — each Feature then its open User Stories, Iteration Path only, read again first; a failed Feature keeps its stories; the result (TC-PIR-305)', async () => {
  const rows = candidates({ 206: done([comment(41, 'Yes')]) }).rows
  assert.deepEqual(rows.map((row) => row.feature.id), [201, 206])
  const writes = []
  const config = { organization: 'org', project: 'q', team: 'T' }
  const read = async (_config, _pat, ids) => items.filter((entry) => ids.includes(entry.id))
  const write = async (_config, _pat, id, update) => { writes.push([id, update]); if (id === 206) throw new Error('TF401320: rule'); return { ...items.find((entry) => entry.id === id), iterationPath: update.iterationPath } }
  const result = await moveReviewedFeatures(config, 'pat', rows, 'Q\\PI 26.4', { write, read })
  assert.deepEqual(writes, [[201, { iterationPath: 'Q\\PI 27.1' }], [301, { iterationPath: 'Q\\PI 27.1' }], [302, { iterationPath: 'Q\\PI 27.1' }], [206, { iterationPath: 'Q\\PI 27.1' }]])
  assert.equal(result.features, 1)
  assert.equal(result.stories, 2)
  assert.deepEqual(result.moved.map((entry) => entry.id), [201, 301, 302])
  assert.equal(result.failed.length, 1)
  const text = moveResultText(result, rows)
  assert.match(text, /^Moved 1 Feature and 2 User Stories to PI 27\.1 \(#201, #301, #302\)\. 1 failed — #206: TF401320: rule Its User Stories were not moved\.$/)
  // Moved, closed or removed meanwhile (read again): left alone, nothing written.
  writes.length = 0
  const meanwhile = async (_config, _pat, ids) => items.filter((entry) => ids.includes(entry.id)).map((entry) => entry.id === 201 ? { ...entry, iterationPath: 'Q\\PI 27.1' } : entry.id === 302 ? { ...entry, state: 'Closed' } : entry)
  const again = await moveReviewedFeatures(config, 'pat', rows.slice(0, 1), 'Q\\PI 26.4', { write, read: meanwhile })
  assert.deepEqual(writes, [])
  assert.deepEqual(again.skipped, ['#201'])
  assert.match(moveResultText(again, rows), /^No Feature was moved\. Left alone, moved, closed or removed meanwhile: #201\.$/)
})
