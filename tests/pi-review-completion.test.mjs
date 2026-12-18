import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { piReviewSummaryOf } from '../src/piReviewSummary.ts'
import { defaultPolicy, rightsFor } from '../src/access.ts'
import { freeStartSlot, startSlotHolder, takeStartSlot } from '../src/piReviewMove.ts'
import {
  completionAllReviewed, completionAudience, completionDaysOf, completionLine, completionMeeting, completionOf, completionPersonLine, completionPiOf,
  completionShownKey, completionSlotId, completionTitle, inCompletionWindow, isWorkingDay, notReviewedHeading, parseShownDays, readShownDays,
  rememberShownDay, shownEntryOf, shownOn, uncoveredFeatures, withShownDay,
} from '../src/piReviewCompletion.ts'
import * as completionModule from '../src/piReviewCompletion.ts'

// PIR-230…PIR-233: the Scrum Master's review completion pop-up — the window (last 3 working days before the meeting),
// who, once a day per person and PI, the figures (PI Review → Summary's rule), the words and the start slot. Synthetic
// data only.
const pi = 'Q\\PI 26.4'
const feature = (id, assignedTo, iterationPath = pi) => ({ id, key: `org/q/${id}`, title: `Feature ${id}`, workItemType: 'Feature', state: 'Active', assignedTo, iterationPath, areaPath: 'Q', organization: 'org', project: 'q' })
const review = (id, forPi, author) => ({ id, date: '2026-12-01T10:00:00Z', author, text: `Feature Review for ${forPi}\nLearnings:\n- calibrate first\nStruggles:\n- None\nMove to next PI: No` })
const done = (comments) => ({ state: 'done', comments, capped: false, readAt: '2026-12-09T08:00:00Z' })
const now = Date.parse('2026-12-14T09:00:00Z')
const setup = { ...builtInFormSetup(), meetingDates: { 'PI 26.4': '2026-12-15' } }
const input = (features, entries, stored = {}) => ({ features, pi, setup, now, entryOf: (item) => entries[item.id], storedOf: (item) => stored[item.id] })
// A local storage stand-in.
const memory = (initial = {}) => { const data = { ...initial }; return { data, getItem: (key) => key in data ? data[key] : null, setItem: (key, value) => { data[key] = String(value) } } }

test('PIR-230: the window — the last 3 working days before the meeting, Mon–Fri, the meeting day excluded, weekends skipped, no meeting date (TC-PIR-320)', () => {
  // Meeting on Tuesday 15 Dec 2026: Thursday 10, Friday 11 and Monday 14 Dec.
  assert.deepEqual(completionDaysOf('2026-12-15'), ['2026-12-10', '2026-12-11', '2026-12-14'])
  for (const day of ['2026-12-10', '2026-12-11', '2026-12-14']) assert.equal(inCompletionWindow(day, '2026-12-15'), true, day)
  assert.equal(inCompletionWindow('2026-12-09', '2026-12-15'), false, '4 working days before: not yet')
  assert.equal(inCompletionWindow('2026-12-15', '2026-12-15'), false, 'the meeting day itself does not count')
  assert.equal(inCompletionWindow('2026-12-16', '2026-12-15'), false, 'after the meeting: nothing')
  assert.equal(inCompletionWindow('2026-12-12', '2026-12-15'), false, 'Saturday inside the span')
  assert.equal(inCompletionWindow('2026-12-13', '2026-12-15'), false, 'Sunday inside the span')
  // Meeting on a Monday: the Wednesday, Thursday and Friday before.
  assert.deepEqual(completionDaysOf('2026-12-14'), ['2026-12-09', '2026-12-10', '2026-12-11'])
  // Meeting on a Wednesday: Friday, Monday, Tuesday; across a year.
  assert.deepEqual(completionDaysOf('2026-12-16'), ['2026-12-11', '2026-12-14', '2026-12-15'])
  assert.deepEqual(completionDaysOf('2027-01-05'), ['2026-12-31', '2027-01-01', '2027-01-04'])
  // Meeting on a Sunday: Wednesday, Thursday, Friday.
  assert.deepEqual(completionDaysOf('2026-12-20'), ['2026-12-16', '2026-12-17', '2026-12-18'])
  // No meeting date, or one that is not a day: never.
  assert.deepEqual(completionDaysOf(undefined), [])
  assert.deepEqual(completionDaysOf(''), [])
  assert.deepEqual(completionDaysOf('15 Dec 2026'), [])
  assert.equal(inCompletionWindow('2026-12-14', undefined), false)
  assert.equal(isWorkingDay('2026-12-14'), true)
  assert.equal(isWorkingDay('2026-12-12'), false)
  assert.equal(isWorkingDay('nope'), false)
})

test('PIR-230: which PI — the meeting date found by its number; with two, the sooner meeting; none without a date (TC-PIR-320)', () => {
  const options = ['Q\\PI 2027.1', 'Q\\PI 2026.4', 'Q\\PI 2026.3']
  // PI 2026.4 found by "PI 26.4" (PIR-218); in the window on Monday 14 Dec, the meeting tomorrow.
  assert.deepEqual(completionPiOf(options, setup, '2026-12-14'), { pi: 'Q\\PI 2026.4', meeting: '2026-12-15', daysToMeeting: 1 })
  assert.equal(completionPiOf(options, setup, '2026-12-15'), undefined, 'the meeting day')
  assert.equal(completionPiOf(options, setup, '2026-12-12'), undefined, 'a Saturday')
  assert.equal(completionPiOf(options, { meetingDates: {} }, '2026-12-14'), undefined, 'no meeting date')
  assert.equal(completionPiOf(options, null, '2026-12-14'), undefined)
  // Two PIs in their windows: the sooner meeting.
  const two = { meetingDates: { 'PI 27.1': '2026-12-16', 'PI 26.4': '2026-12-15' } }
  assert.equal(completionPiOf(options, two, '2026-12-14').pi, 'Q\\PI 2026.4')
  assert.equal(completionPiOf(options, two, '2026-12-15').pi, 'Q\\PI 2027.1', 'on PI 26.4\'s meeting day, PI 27.1 (meeting the next day)')
})

test('PIR-230: which PI — only a PI that PI Review offers: a PI before "PI Review starts from" (PIR-33) is never picked, even with its meeting date in the window (TC-PIR-320)', () => {
  const options = ['Q\\PI 2026.4', 'Q\\PI 2027.1']
  // PI Review starts from 4 Jan 2027: PI 26.4 is before it (by its number, as PI Review judges a PI without dates).
  const later = { ...builtInFormSetup(), reviewStart: '2027-01-04', meetingDates: { 'PI 26.4': '2026-12-15' } }
  assert.equal(completionPiOf(options, later, '2026-12-14'), undefined, 'PI 26.4 before the cutoff: no pop-up although Monday 14 Dec is in its window')
  assert.equal(completionPiOf(options, later, '2026-12-10'), undefined)
  // The cutoff left out first, then the sooner meeting: PI 27.1 (meeting Wednesday 16 Dec) is picked instead of PI 26.4.
  const both = { ...later, meetingDates: { 'PI 26.4': '2026-12-15', 'PI 27.1': '2026-12-16' } }
  assert.equal(completionPiOf(options, both, '2026-12-14')?.pi, 'Q\\PI 2027.1')
  // The default (21 Sep 2026) keeps PI 26.4; a start on the PI's own quarter keeps it too.
  assert.equal(completionPiOf(options, { ...later, reviewStart: '' }, '2026-12-14')?.pi, 'Q\\PI 2026.4', 'the default start')
  assert.equal(completionPiOf(options, { ...later, reviewStart: '2026-12-01' }, '2026-12-14')?.pi, 'Q\\PI 2026.4', 'PI 26.4 is the start date\'s PI')
  // No second iteration-tree read: the cutoff is judged on the PI names and the start date only.
  const component = readFileSync(new URL('../src/components/PiReviewCompletion.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(component, /usePiIterations|readAzureIterations/)
})

test('PIR-230: who — the Scrum Master, Admin or Tool Owner role (listed, by the default role, with other roles) and the right to open PI Review; nobody else (TC-PIR-321)', () => {
  const policy = defaultPolicy()
  policy.members = { 'sam.rivera@example.com': ['Scrum Master'], 'both@example.com': ['Team Member', 'Scrum Master'], 'alex.morgan@example.com': ['Team Member'] }
  const who = (rights, extra = {}) => completionAudience({ roles: rights.roles, seesPiReview: rights.areas.has('insights'), connected: true, ...extra })
  assert.equal(who(rightsFor(policy, 'sam.rivera@example.com')), true, 'listed as Scrum Master')
  assert.equal(who(rightsFor(policy, 'both@example.com')), true, 'Scrum Master among several roles')
  assert.equal(who(rightsFor(policy, 'alex.morgan@example.com')), false, 'Team Member')
  assert.equal(who(rightsFor(policy, 'someone@example.com')), false, 'not listed, default role Team Member')
  // Changed 14 Dec 2026 (product owner): Admin and Tool Owner too; Product Owner and People Manager not.
  policy.members = { ...policy.members, 'admin@example.com': ['Admin'], 'owner@example.com': ['Tool Owner'], 'po@example.com': ['Product Owner'], 'pm@example.com': ['People Manager'] }
  assert.equal(who(rightsFor(policy, 'admin@example.com')), true, 'Admin')
  assert.equal(who(rightsFor(policy, 'owner@example.com')), true, 'Tool Owner')
  assert.equal(who(rightsFor(policy, 'po@example.com')), false, 'Product Owner')
  assert.equal(who(rightsFor(policy, 'pm@example.com')), false, 'People Manager')
  // The default role is Scrum Master: everyone not listed gets it.
  const smDefault = { ...policy, defaultRole: 'Scrum Master' }
  assert.equal(who(rightsFor(smDefault, 'someone@example.com')), true, 'a Scrum Master by the default role')
  assert.equal(who(rightsFor(smDefault, '')), true, 'no email known: the default role')
  // No roles file loaded: nobody has the role (CON-101), although every area is shown.
  assert.equal(who(rightsFor(null, 'sam.rivera@example.com')), false, 'no roles file')
  // A Scrum Master without the right to open PI Review (Insights denied): never.
  const noInsights = { ...policy, roles: { ...policy.roles, 'Scrum Master': { ...policy.roles['Scrum Master'], deny: ['insights'] } } }
  const samRights = rightsFor(noInsights, 'sam.rivera@example.com')
  assert.deepEqual(samRights.roles, ['Scrum Master'])
  assert.equal(samRights.areas.has('insights'), false)
  assert.equal(who(samRights), false, 'Scrum Master without PI Review rights')
  // View as, the sample, no connection or PAT: never.
  const sam = rightsFor(policy, 'sam.rivera@example.com')
  assert.equal(who(sam, { viewingAs: true }), false)
  assert.equal(who(sam, { isSample: true }), false)
  assert.equal(who(sam, { connected: false }), false)
})

test('PIR-230: once a day per person and PI on this computer — kept when shown, not again that day, again the next window day; bad stored values ignored (TC-PIR-322)', () => {
  const storage = memory()
  assert.deepEqual(readShownDays(storage), {}, 'nothing kept yet')
  assert.equal(shownOn(readShownDays(storage), 'sam.rivera@example.com', 'Q\\PI 2026.4', '2026-12-10'), false)
  assert.equal(rememberShownDay('Sam.Rivera@example.com', 'Q\\PI 2026.4', '2026-12-10', storage), true)
  assert.deepEqual(JSON.parse(storage.data[completionShownKey]), { 'sam.rivera@example.com|PI 2026.4': '2026-12-10' }, 'the work email (lower case) and the PI → the day; no names, no figures')
  const kept = readShownDays(storage)
  assert.equal(shownOn(kept, 'sam.rivera@example.com', 'Q\\PI 2026.4', '2026-12-10'), true, 'not again that day (a reload, a page change)')
  assert.equal(shownOn(kept, 'sam.rivera@example.com', 'Other\\PI 26.4', '2026-12-10'), true, 'the same PI by its number')
  assert.equal(shownOn(kept, 'sam.rivera@example.com', 'Q\\PI 2026.4', '2026-12-11'), false, 'the next window day: again')
  assert.equal(shownOn(kept, 'sam.rivera@example.com', 'Q\\PI 2027.1', '2026-12-10'), false, 'another PI')
  assert.equal(shownOn(kept, 'casey.kim@example.com', 'Q\\PI 2026.4', '2026-12-10'), false, 'another person on the same computer')
  assert.equal(shownOn(kept, '', 'Q\\PI 2026.4', '2026-12-10'), false, 'nobody')
  assert.equal(shownEntryOf('', 'Q\\PI 2026.4'), '')
  // The next day replaces the day of that person and PI.
  rememberShownDay('sam.rivera@example.com', 'Q\\PI 2026.4', '2026-12-11', storage)
  assert.deepEqual(readShownDays(storage), { 'sam.rivera@example.com|PI 2026.4': '2026-12-11' })
  // Bad stored values are ignored (and a day is kept over them).
  for (const bad of ['not json', '[1,2]', 'null', '"2026-12-10"', '{"a|PI 26.4":12}', '{"a|PI 26.4":"tomorrow"}']) assert.deepEqual(parseShownDays(bad), {}, bad)
  assert.deepEqual(parseShownDays('{"a|PI 26.4":"2026-12-10","b":5}'), { 'a|PI 26.4': '2026-12-10' })
  const broken = memory({ [completionShownKey]: '{oops' })
  assert.equal(rememberShownDay('sam.rivera@example.com', 'Q\\PI 2026.4', '2026-12-14', broken), true)
  assert.deepEqual(readShownDays(broken), { 'sam.rivera@example.com|PI 2026.4': '2026-12-14' })
  // At most the latest 20 entries.
  let many = {}
  for (let index = 0; index < 25; index += 1) many = withShownDay(many, `p${index}@example.com`, 'Q\\PI 2026.4', `2026-11-${String(index + 1).padStart(2, '0')}`)
  assert.equal(Object.keys(many).length, 20)
  assert.equal(many['p24@example.com|PI 2026.4'], '2026-11-25')
  assert.equal(many['p0@example.com|PI 2026.4'], undefined, 'the oldest dropped')
  // A browser that refuses local storage: false, never a throw.
  assert.equal(rememberShownDay('sam.rivera@example.com', 'Q\\PI 2026.4', '2026-12-14', { getItem: () => null, setItem: () => { throw new Error('quota') } }), false)
  assert.equal(rememberShownDay('sam.rivera@example.com', 'Q\\PI 2026.4', '2026-12-14', null), false)
  assert.deepEqual(readShownDays({ getItem: () => { throw new Error('blocked') } }), {})
})

// PIR-230 (changed 13 Dec 2026): at 100% once per person and PI — an opening of the tool on a window day as the
// component decides it: not shown today (the daily key) and due by the figures and the done marks; when it opens, the
// day and the mark (set at 100%, cleared below) are kept.
const { completionDoneKey, completionDue, readDoneMarks, rememberDone, parseDoneMarks, withDoneMark } = completionModule
const sam = 'sam.rivera@example.com', pi26 = 'Q\\PI 2026.4'
const allReviewed = { known: true, features: 6, reviewed: 6, pending: 0, percent: 100, people: [] }
const halfReviewed = { known: true, features: 6, reviewed: 3, pending: 3, percent: 50, people: [{ person: 'Alex Morgan', pending: 3, unassigned: false }] }
const opening = (storage, completion, today) => {
  if (shownOn(readShownDays(storage), sam, pi26, today)) return false
  if (!completionDue(completion, readDoneMarks(storage), sam, pi26)) return false
  rememberShownDay(sam, pi26, today, storage)
  rememberDone(sam, pi26, today, completion.pending === 0, storage)
  return true
}

test('PIR-230: at 100% the pop-up shows once per person and PI — not again on a later window day (TC-PIR-322)', () => {
  assert.equal(typeof completionDue, 'function', 'completionDue exists')
  const storage = memory()
  assert.equal(opening(storage, allReviewed, '2026-12-10'), true, 'the first window day at 100%: shown')
  assert.deepEqual(JSON.parse(storage.data[completionDoneKey]), { 'sam.rivera@example.com|PI 2026.4': '2026-12-10' }, 'work email and PI → the day it showed at 100%; no names, no figures')
  assert.equal(opening(storage, allReviewed, '2026-12-10'), false, 'not again that day')
  assert.equal(opening(storage, allReviewed, '2026-12-11'), false, 'not on the next window day')
  assert.equal(opening(storage, allReviewed, '2026-12-14'), false, 'nor on the last one')
  assert.equal(completionDue(allReviewed, readDoneMarks(storage), sam, 'Other\\PI 26.4'), false, 'the same PI by its number')
  assert.equal(completionDue(allReviewed, readDoneMarks(storage), 'casey.kim@example.com', pi26), true, 'another person on the same computer: once for them too')
  assert.equal(completionDue(allReviewed, readDoneMarks(storage), sam, 'Q\\PI 2027.1'), true, 'another PI')
  // Nothing while the figures are unknown, whatever the marks.
  assert.equal(completionDue({ known: false, why: 'reading' }, {}, sam, pi26), false)
  assert.equal(completionDue(null, {}, sam, pi26), false)
  // The component reads the marks beside the days, decides with completionDue and keeps the mark when it opens.
  const component = readFileSync(new URL('../src/components/PiReviewCompletion.tsx', import.meta.url), 'utf8')
  assert.match(component, /useState\(readDoneMarks\)/)
  assert.match(component, /completionDue\(completion, done, person, /)
  assert.match(component, /rememberDone\(person, target\.pi, today, /)
})

test('PIR-230: below 100% the pop-up still shows once a day — again on the next window day, no done mark (TC-PIR-322)', () => {
  assert.equal(typeof completionDue, 'function', 'completionDue exists')
  const storage = memory()
  assert.equal(opening(storage, halfReviewed, '2026-12-10'), true)
  assert.equal(opening(storage, halfReviewed, '2026-12-10'), false, 'not again that day')
  assert.equal(opening(storage, halfReviewed, '2026-12-11'), true, 'the next window day: again')
  // 100% by rounding with a Feature still pending is not "every Feature reviewed": still daily.
  const almost = { known: true, features: 200, reviewed: 199, pending: 1, percent: 100, people: [{ person: 'Alex Morgan', pending: 1, unassigned: false }] }
  assert.equal(opening(storage, almost, '2026-12-14'), true)
  assert.deepEqual(readDoneMarks(storage), {}, 'no mark below 100%')
})

test('PIR-230: dropping below 100% after the 100% pop-up — shown again once a day and the done mark cleared, so a return to 100% shows once more (TC-PIR-322)', () => {
  assert.equal(typeof completionDue, 'function', 'completionDue exists')
  const storage = memory()
  assert.equal(opening(storage, allReviewed, '2026-12-10'), true)
  assert.equal(opening(storage, allReviewed, '2026-12-11'), false, 'still 100%: not again')
  // A review deleted, the weekly check takes it out: below 100% on Monday.
  assert.equal(opening(storage, halfReviewed, '2026-12-14'), true, 'dropped below 100%: shown again')
  assert.deepEqual(readDoneMarks(storage), {}, 'the done mark cleared when it showed below 100%')
  assert.equal(opening(storage, halfReviewed, '2026-12-14'), false, 'once a day still')
  // Reviewed again the same week (a later window day of the next meeting, say): 100% shows once more.
  assert.equal(opening(storage, allReviewed, '2026-12-15'), true, 'back at 100%: shown once more')
  assert.equal(opening(storage, allReviewed, '2026-12-16'), false)
})

test('PIR-230: the done mark follows the daily key\'s storage rules — its own key, bad values ignored, at most 20, a refusing browser gives false (TC-PIR-322)', () => {
  assert.equal(completionDoneKey, 'demand-planning-pir-completion-done-v1')
  assert.notEqual(completionDoneKey, completionShownKey, 'a separate mark next to the daily key')
  for (const bad of ['not json', '[1,2]', 'null', '"2026-12-10"', '{"a|PI 26.4":true}', '{"a|PI 26.4":"tomorrow"}']) assert.deepEqual(parseDoneMarks(bad), {}, bad)
  const broken = memory({ [completionDoneKey]: '{oops' })
  assert.equal(completionDue(allReviewed, readDoneMarks(broken), sam, pi26), true, 'a bad stored value is ignored')
  assert.equal(rememberDone(sam, pi26, '2026-12-14', true, broken), true)
  assert.deepEqual(readDoneMarks(broken), { 'sam.rivera@example.com|PI 2026.4': '2026-12-14' })
  let many = {}
  for (let index = 0; index < 25; index += 1) many = withDoneMark(many, `p${index}@example.com`, pi26, `2026-11-${String(index + 1).padStart(2, '0')}`)
  assert.equal(Object.keys(many).length, 20)
  assert.equal(many['p24@example.com|PI 2026.4'], '2026-11-25')
  assert.equal(many['p0@example.com|PI 2026.4'], undefined, 'the oldest dropped')
  assert.equal(rememberDone(sam, pi26, '2026-12-14', true, { getItem: () => null, setItem: () => { throw new Error('quota') } }), false)
  assert.equal(rememberDone(sam, pi26, '2026-12-14', true, null), false)
  assert.deepEqual(readDoneMarks({ getItem: () => { throw new Error('blocked') } }), {})
})

test('PIR-231, PIR-232: the figures equal PI Review → Summary; Not reviewed yet most first, then by name, Unassigned last (TC-PIR-323)', () => {
  const features = [
    feature(301, 'Alex Morgan'), feature(302, 'Alex Morgan'), feature(303, 'alex morgan '), feature(304, 'Jordan Lee'), feature(305, 'Jordan Lee'),
    feature(306, 'Casey Kim'), feature(307, ''), feature(308, ''), feature(309, ''), feature(310, 'Bea Hart'),
  ]
  const entries = {
    301: done([review(1, 'PI 26.4', 'Alex Morgan')]),
    // A review for another PI: Pending (PIR-49); someone else's review: no review of Jordan's.
    302: done([review(2, 'PI 26.3', 'Alex Morgan')]),
    303: done([]),
    304: done([review(4, 'PI 26.4', 'Alex Morgan')]),
    305: done([review(5, 'PI 26.4', 'Jordan Lee')]),
    306: done([review(6, 'PI 26.4', 'Casey Kim')]),
    307: done([]), 308: done([]), 309: done([]),
    310: done([]),
  }
  const result = completionOf(input(features, entries))
  const summary = piReviewSummaryOf(input(features, entries))
  assert.equal(result.known, true)
  assert.equal(result.features, summary.totals.features)
  assert.equal(result.reviewed, summary.totals.reviewed)
  assert.equal(result.pending, summary.totals.pending)
  assert.equal(result.percent, summary.totals.percent)
  assert.deepEqual([result.features, result.reviewed, result.pending, result.percent], [10, 3, 7, 30])
  // Alex 2, then Bea 1 and Jordan 1 by name; Unassigned (3, the most) last.
  assert.deepEqual(result.people, [
    { person: 'Alex Morgan', pending: 2, unassigned: false },
    { person: 'Bea Hart', pending: 1, unassigned: false },
    { person: 'Jordan Lee', pending: 1, unassigned: false },
    { person: 'Unassigned', pending: 3, unassigned: true },
  ])
  // Each person's count equals the Summary's Pending column.
  for (const entry of result.people) assert.equal(entry.pending, summary.rows.find((row) => row.person === entry.person).pending)
  // From the store: a Feature never read from Azure DevOps counts as the store says.
  const stored = { 302: [], 303: [{ ...review(9, 'PI 26.4', 'Alex Morgan'), stored: true }] }
  const fromStore = completionOf(input(features, { ...entries, 302: undefined, 303: undefined }, stored))
  assert.equal(fromStore.known, true)
  assert.deepEqual([fromStore.reviewed, fromStore.pending], [4, 6])
  // Every Feature reviewed: no one listed.
  const all = completionOf(input([feature(401, 'Alex Morgan')], { 401: done([review(41, 'PI 26.4', 'Alex Morgan')]) }))
  assert.deepEqual([all.known, all.percent, all.people], [true, 100, []])
})

test('PIR-232: nothing while a status is unknown, after a failed read, without Features; only the Features the store does not cover are read (TC-PIR-323)', () => {
  const features = [feature(301, 'Alex Morgan'), feature(302, 'Jordan Lee'), feature(303, 'Casey Kim')]
  const base = { 301: done([]), 302: done([]) }
  assert.deepEqual(completionOf(input(features, base)), { known: false, why: 'reading' }, 'not read yet')
  assert.deepEqual(completionOf(input(features, { ...base, 303: { state: 'loading', since: now } })), { known: false, why: 'reading' }, 'being read')
  assert.deepEqual(completionOf(input(features, { ...base, 303: { state: 'error', error: 'The service is busy.' } })), { known: false, why: 'failed' }, 'a failed read')
  assert.deepEqual(completionOf(input(features, { ...base, 303: { state: 'loading', since: now - 120_000 } })), { known: false, why: 'failed' }, 'a read that did not answer (KB-140)')
  assert.deepEqual(completionOf(input([], {})), { known: false, why: 'empty' }, 'no Features')
  // Store first: 301 is covered by the store, 302 already read in this page load; only 303 is read.
  const stored = { 301: [] }
  const entries = { 302: done([]) }
  assert.deepEqual(uncoveredFeatures(features, (item) => stored[item.id], (item) => entries[item.id]).map((item) => item.id), [303])
  // A failed read is not retried by the pop-up's list (it stays Not read: no pop-up).
  assert.deepEqual(uncoveredFeatures(features, () => undefined, (item) => ({ 301: done([]), 302: { state: 'error', error: 'x' } })[item.id]).map((item) => item.id), [302, 303])
})

test('PIR-231: the pop-up\'s words (TC-PIR-325)', () => {
  assert.equal(completionTitle('Q\\PI 26.4', 68), 'Review completion for PI 26.4: 68%')
  assert.equal(completionLine(34, 50, 68), '34 of 50 Features reviewed (68%).')
  assert.equal(completionLine(0, 1, 0), '0 of 1 Feature reviewed (0%).')
  assert.equal(completionPersonLine({ person: 'Alex Morgan', pending: 2, unassigned: false }), 'Alex Morgan — 2 Features')
  assert.equal(completionPersonLine({ person: 'Jordan Lee', pending: 1, unassigned: false }), 'Jordan Lee — 1 Feature')
  assert.equal(completionPersonLine({ person: 'Unassigned', pending: 3, unassigned: true }), 'Unassigned — 3 Features')
  assert.equal(completionAllReviewed('Q\\PI 26.4'), 'Every Feature of PI 26.4 has its review.')
  assert.equal(completionMeeting('2026-12-15', 1), 'PI Review meeting on December 15, 2026 — in 1 day.')
  assert.equal(completionMeeting('2026-12-15', 5), 'PI Review meeting on December 15, 2026 — in 5 days.')
  assert.equal(notReviewedHeading, 'Not reviewed yet')
})

test('PIR-233, PIR-219, PIR-221: one start pop-up at a time — the completion pop-up shares the start slot with the reminder and the move pop-up; the risk question waits for it (TC-PIR-326)', () => {
  assert.ok(!['reminder', 'move'].includes(completionSlotId))
  // The completion pop-up due first: the reminder and the move pop-up wait until it is closed.
  assert.equal(takeStartSlot(completionSlotId), true)
  assert.equal(takeStartSlot('reminder'), false)
  assert.equal(takeStartSlot('move'), false)
  assert.equal(startSlotHolder(), completionSlotId)
  freeStartSlot('reminder')
  assert.equal(startSlotHolder(), completionSlotId, 'only the holder frees the slot')
  freeStartSlot(completionSlotId)
  // Then the reminder, on the same opening; the completion pop-up waits while the reminder is open.
  assert.equal(takeStartSlot('reminder'), true)
  assert.equal(takeStartSlot(completionSlotId), false)
  freeStartSlot('reminder')
  assert.equal(startSlotHolder(), '')
  // The app: the completion pop-up is mounted with the gate of the other start pop-ups (not in View as, not with the
  // sample, with the connection and its PAT), waits for the other start pop-ups, and the risk question waits for it.
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /waiting=\{startPopupsWait \|\| reminderShown \|\| moveShown \|\| completionShown \|\| broadcastShown\} onAsking=\{setRiskAsking\}/, 'BRD-16: and for the broadcast task pop-up')
  assert.match(app, /\{store\.ready && !access\.viewingAs && !azure\.isSample && azure\.config && azure\.pat\.trim\(\) && azure\.items\.length > 0 && my\.self\.known && <Suspense fallback=\{null\}><PiReviewCompletion [^\n]*waiting=\{startPopupsWait \|\| riskAsking \|\| riskOpen\}[^\n]*onShown=\{setCompletionShown\}/)
  // NFR-08: loaded on demand, never imported by the main script directly.
  const modules = readFileSync(new URL('../src/appModules.ts', import.meta.url), 'utf8')
  assert.match(modules, /export const PiReviewCompletion = lazy\(\(\) => import\('\.\/components\/PiReviewCompletion'\)/)
  assert.doesNotMatch(app, /from '\.\/components\/PiReviewCompletion'|from '\.\/piReviewCompletion'/)
  // PIR-232: the pop-up writes nothing but the day: no Git, store, Azure DevOps write or check from its module.
  const component = readFileSync(new URL('../src/components/PiReviewCompletion.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(component, /runCheck|postAndAudit|updateAzureWorkItem|writeFile|saveFile|\.write\(/)
})

test('TC-PIR-348: PIR-252 the completion reminder described on PI Review setup — a read-only last panel whose Who / When / How often / One at a time come from the pop-up\'s own values', async () => {
  const { completionRoles, completionRuleRows, completionWorkingDays } = await import('../src/piReviewCompletion.ts')
  const rows = completionRuleRows()
  assert.deepEqual(rows.map(([term]) => term), ['Who', 'When', 'How often', 'One at a time'])
  const text = Object.fromEntries(rows)
  assert.equal(text.Who, 'The Scrum Master, Admin and Tool Owner who may open PI Review — not in View as, with the synthetic sample, or without the Azure DevOps connection and its PAT.')
  assert.match(text.When, /^The last 3 working days before the PI Review meeting \(Monday to Friday; the meeting day not counted; holidays not taken off\) — only for a PI with a meeting date that PI Review offers \(not before the PI Review start date\)\.$/)
  assert.equal(text['How often'], 'Once a day per person and PI on this computer, and once only at 100% (every Feature reviewed).')
  assert.equal(text['One at a time'], 'Never together with the Team reminder or the move pop-up.')
  // Built from the pop-up's values: the roles the audience checks and the days of the window.
  assert.equal(completionWorkingDays, 3)
  assert.equal(completionDaysOf('2026-12-15').length, completionWorkingDays, 'the window has as many days as the panel says')
  for (const role of completionRoles) { assert.ok(text.Who.includes(role), role); assert.equal(completionAudience({ roles: [role], seesPiReview: true, connected: true }), true, role) }
  const source = readFileSync(new URL('../src/piReviewCompletion.ts', import.meta.url), 'utf8')
  assert.match(source, /\['Who', `The \$\{andList\(completionRoles\)\}/)
  assert.match(source, /\['When', `The last \$\{completionWorkingDays\} working days/)
  // The panel: last on Dates and reminders, read-only (no button, no pop-up), titled with the roles, its rows the rules.
  const panels = readFileSync(new URL('../src/components/PiFormSetupPanel.tsx', import.meta.url), 'utf8')
  const panel = panels.slice(panels.indexOf('export function CompletionReminderPanel'))
  assert.match(panel, /title=\{`Completion reminder — \$\{completionRoles\.join\(', '\)\}`\}/)
  assert.equal(`Completion reminder — ${completionRoles.join(', ')}`, 'Completion reminder — Scrum Master, Admin, Tool Owner')
  assert.match(panel, /<SettingsSummary rows=\{completionRuleRows\(\)\} \/>/)
  assert.match(panel, /fixed in the app and changed only by a new version/)
  for (const gone of [/<button/, /<Modal/, /store/]) assert.doesNotMatch(panel, gone)
})
