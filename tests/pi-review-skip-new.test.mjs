import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultPi, isNew, piFeatures, reviewableFeature, setDiscussion } from '../src/piReview.ts'
import { piReviewSummaryOf } from '../src/piReviewSummary.ts'
import { readFileSync } from 'node:fs'
import { moveCandidatesOf } from '../src/piReviewMove.ts'
import { myReviewFeatures } from '../src/piReviewReminder.ts'
import { completionOf } from '../src/piReviewCompletion.ts'
import { clearHistories, movedCandidates, readHistories } from '../src/piMeetingMoved.ts'
import { longRunning } from '../src/piMeetingData.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { prepareMeeting } from '../src/piMeetingPrepare.ts'
import { buildMeetingHtml, isMeetingHtml, meetingSlides } from '../src/piMeeting.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { adhocTag } from '../src/workItemEdit.ts'

// PIR-253, PIR-254: PI Review leaves out the Features in the State New — one rule (reviewableFeature, PIR-03) for every
// list and count of PI Review and the meeting. Synthetic data only: the Epic Tools #100, the absence Epic #999; PI 26.3
// (previous), PI 26.4 (the one reviewed), PI 27.1 and PI 27.2 later.
const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '', assignedTo: 'Rita Gomez', assignedToEmail: 'rita.gomez@example.com', createdDate: '2026-08-01T00:00:00Z' }
const wi = (id, workItemType, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title: `${workItemType} ${id}`, state: 'Active', iterationPath: 'p', ...extra })
const tools = wi(100, 'Epic', { title: 'Tools' })
const feature = (id, state, iterationPath = 'p\\PI 26.4', extra = {}) => wi(id, 'Feature', { parentId: 100, state, iterationPath, ...extra })
const pi = 'p\\PI 26.4'
// PI 26.4: New in three spellings (out); every other State kept — also a custom one and one that only contains "new".
const kept = [feature(201, 'Active'), feature(205, 'Resolved'), feature(206, 'Closed', pi, { closedDate: '2026-10-10T08:00:00Z' }), feature(207, 'Done', pi, { closedDate: '2026-10-12T08:00:00Z' }), feature(208, 'Ready for review'), feature(209, 'Renewed')]
const newOnes = [feature(202, 'New'), feature(203, 'new'), feature(204, ' NEW ')]
const items = [
  tools, ...kept, ...newOnes,
  // The toggle "Also Features with User Stories in this PI": a New Feature of PI 26.3 with a story in PI 26.4 stays out.
  feature(210, 'New', 'p\\PI 26.3'), wi(30, 'User Story', { parentId: 210, iterationPath: 'p\\PI 26.4\\Sprint 1' }),
  feature(211, 'Active', 'p\\PI 26.3'), wi(31, 'User Story', { parentId: 211, iterationPath: 'p\\PI 26.4\\Sprint 1' }),
  // PI 26.3 (the previous PI): one Closed in it, one New ad-hoc.
  feature(150, 'Closed', 'p\\PI 26.3', { closedDate: '2026-07-01T08:00:00Z' }), feature(151, 'New', 'p\\PI 26.3', { tags: adhocTag }),
  // PI 27.1: moved out of PI 26.4 (their history says so) — one Active, one New.
  feature(260, 'Active', 'p\\PI 27.1'), feature(261, 'New', 'p\\PI 27.1'),
  // PI 27.2: only a New Feature.
  feature(270, 'New', 'p\\PI 27.2'),
  // Long-running candidates outside any PI: open for almost two years, one Active, one New.
  feature(280, 'Active', 'p', { createdDate: '2025-01-01T00:00:00Z' }), feature(281, 'New', 'p', { createdDate: '2025-01-01T00:00:00Z' }),
]
const keptIds = kept.map((item) => item.id)
const setup = builtInFormSetup(), now = Date.parse('2026-11-26T10:00:00Z')
const review = (forPi) => ({ state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', text: `Feature Review for ${forPi}\nLearnings of ${forPi}:\n- book the rig early\nStruggles of ${forPi}:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1:\nNo\nReview meeting:\nOffline Review` }], capped: false, readAt: '2026-11-26T10:00:00Z' })
const none = { state: 'done', comments: [], capped: false, readAt: '2026-11-26T10:00:00Z' }

test('TC-PIR-355: PIR-253, PIR-254 — a Feature in the State New (trimmed, letter case ignored) is left out everywhere it is used: PI Review rows and toggle, the PI picker fallback, Summary, reminder, completion pop-up, moved Features and the meeting\'s Long-running slide; every other State is kept', () => {
  // The rule itself.
  assert.deepEqual(['New', 'new', ' NEW ', 'New\t'].map((state) => isNew({ state })), [true, true, true, true])
  assert.deepEqual(['Active', 'Resolved', 'Closed', 'Done', 'Removed', 'Ready for review', 'Renewed', 'New Feature', ''].map((state) => isNew({ state })), [false, false, false, false, false, false, false, false, false])
  const counted = reviewableFeature(items, 999)
  assert.deepEqual(items.filter(counted).map((item) => item.id).filter((id) => id >= 200 && id < 210), keptIds)
  // PI Review rows (Features tab, My PI Review, PI Review Testing, the store's check): only the kept States.
  assert.deepEqual(piFeatures(items, pi, { absenceEpicId: 999 }).map((item) => item.id), keptIds)
  assert.deepEqual(piFeatures(items, pi, { absenceEpicId: 999, withStories: true }).map((item) => item.id), [...keptIds, 211], 'a story in the PI does not bring a New Feature')
  // The PI picker's fallback (no iterations): PI 27.2 has only a New Feature — the latest PI with Features is PI 27.1.
  const fallback = defaultPi(null, items, new Date(now))
  assert.deepEqual([fallback.pi, fallback.why], ['p\\PI 27.1', 'fallback'])
  assert.equal(defaultPi(null, [feature(270, 'New', 'p\\PI 27.2')], new Date(now)).why, 'none', 'only New Features: no PI with Features')
  // Summary and the completion pop-up count the PI's Features — six, none reviewed yet.
  const features = piFeatures(items, pi, { absenceEpicId: 999 })
  const input = { features, pi, setup, now, entryOf: () => none, storedOf: () => undefined }
  const { totals } = piReviewSummaryOf(input)
  assert.deepEqual([totals.features, totals.pending, totals.reviewed], [6, 6, 0])
  const completion = completionOf(input)
  assert.deepEqual([completion.features, completion.pending, completion.percent], [6, 6, 0])
  // The reminder counts my Features of the PI — not the New ones.
  assert.deepEqual(myReviewFeatures(items, pi, { email: 'rita.gomez@example.com', name: 'Rita Gomez' }).map((item) => item.id), keptIds)
  // PIR-91: a Feature now in a later PI is a candidate for "moved" only when it is not New.
  assert.deepEqual(movedCandidates(items, pi, { absenceEpicId: 999 }).map((item) => item.id), [260])
  // PIR-57 (changed by PIR-254): the Long-running Features slide leaves a New Feature out too — nothing New in the deck.
  const long = longRunning({ items, streamEpics: { DP: [100] }, streams: ['DP'], settings: defaultMeetingSettings(), spanWhy: '', today: '2026-11-26', moveOf: () => '' })
  assert.deepEqual(long.rows.map((row) => row.id), [280])
  assert.deepEqual(long.byStream, [{ stream: 'DP', count: 1, why: '' }])
})

test('TC-PIR-356: PIR-254 — the meeting\'s figures follow (Features in the PI, moved, previous PI), a saved meeting keeps its snapshot', async () => {
  for (const item of items) if (item.workItemType === 'Feature') setDiscussion(item.key, review(item.iterationPath.includes('26.3') ? 'PI 26.3' : 'PI 26.4'))
  clearHistories()
  const history = { value: [{ fields: { 'System.IterationPath': { oldValue: 'p\\PI 26.4', newValue: 'p\\PI 27.1' } } }] }
  await readHistories(items.filter((item) => item.workItemType === 'Feature'), async (operation, { workItemId }) => workItemId === 260 || workItemId === 261 ? history : { value: [] }, { rateWait: () => null })
  const node = (path, start, end) => ({ name: path.split('\\').at(-1), path: `p\\${path}`, attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${end}T00:00:00Z` } })
  const iterations = [node('PI 26.3', '2026-06-08', '2026-09-06'), node('PI 26.4', '2026-09-07', '2026-11-29'), node('PI 27.1', '2026-11-30', '2027-02-28'), node('PI 27.2', '2027-03-01', '2027-05-30')]
  const capacity = { absenceEpicId: 999, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, npraHoursPerMonth: 0, defaultJoinedOn: '2026-01-01' }
  const context = { items, iterations, capacity, absenceEpicId: 999, withStories: false, history: null, releaseState: { azureSources: [], releaseSource: { kind: 'none' } }, profiles: [], epicFile: null, team: 'Quality' }
  const build = async (rows) => { const prepared = prepareMeeting({ pi, rows, setup, start: '2026-06-01', config: null, pat: '', readBlocked: '', viewer: { env: { name: 'Rita Gomez' } }, context, scope: { full: true } }, false, new Date(now)); return (await prepared.prepare(() => {})).meeting }
  // The rows as PI Review gives them (piFeatures): the deck's Features are the kept ones and the moved Active 260.
  const meeting = await build(piFeatures(items, pi, { absenceEpicId: 999 }).map((item) => ({ item, epic: tools })))
  assert.deepEqual(meeting.features.map((entry) => entry.id), [...keptIds, 260])
  assert.ok(!meeting.features.some((entry) => isNew(entry)), 'no New Feature in the deck')
  // The previous PI (PIR-52) by the same rule: the New ad-hoc 151 is not counted.
  assert.deepEqual([meeting.exec.previous.pi, meeting.exec.previous.closed, meeting.exec.previous.adhoc], ['PI 26.3', 1, 0])
  // (Every kind shown: the default flow of PIR-281 hides the slides that list the Features.)
  const everyKind = { ...defaultMeetingSettings(), hiddenSlides: [] }
  const text = meetingSlides({ ...meeting, settings: everyKind }).map((slide) => slide.title + slide.body).join('\n')
  for (const id of [202, 203, 204, 151, 261]) assert.ok(!text.includes(`Feature ${id}<`), `Feature ${id} is on no slide`)
  // A meeting saved before this version (its rows still held the New Features) keeps its snapshot: opening it shows
  // what was built, nothing is filtered again.
  const saved = await build([...kept, ...newOnes].sort((a, b) => a.id - b.id).map((item) => ({ item, epic: tools })))
  assert.ok(saved.features.some((entry) => entry.id === 202))
  const html = await buildMeetingHtml({ ...saved, settings: everyKind })
  assert.equal(await isMeetingHtml(html), true)
  assert.ok(html.includes('Feature 202'), 'the saved snapshot still lists its New Feature')
  assert.ok(meeting.features.length < saved.features.length, 'a deck built again can count fewer')
})

test('TC-PIR-411: KB-296 — a Feature under the absence Epic is not on My PI Review, not in the reminder and not offered to move', () => {
  const rita = { email: 'rita.gomez@example.com', name: 'Rita Gomez' }
  const withAbsence = [...items, wi(999, 'Epic', { title: 'Absence' }), feature(299, 'Active', pi, { parentId: 999 })]
  const ids = (list) => list.map((item) => item.id)
  assert.deepEqual(ids(myReviewFeatures(withAbsence, pi, rita, 999)), keptIds, 'left out with the absence Epic set')
  assert.ok(ids(myReviewFeatures(withAbsence, pi, rita, undefined)).includes(299), 'without an absence Epic set nothing is left out')
  const asked = []
  moveCandidatesOf({ items: withAbsence, pi, me: rita, absenceEpicId: 999, name: 'Rita Gomez', setup, options: [pi, 'p\\PI 27.1'], entryOf: (item) => { asked.push(item.id); return none } })
  assert.deepEqual(asked, keptIds, 'the move after the meeting looks at the same Features')
  // The page passes the absence Epic to its list, also to the Features of My Epics.
  const page = readFileSync(new URL('../src/pages/MyPiReviewPage.tsx', import.meta.url), 'utf8')
  assert.equal([...page.matchAll(/piFeatures\(items, pi, \{ absenceEpicId \}\)/g)].length, 2)
  assert.doesNotMatch(page, /piFeatures\(items, pi\)/)
})
