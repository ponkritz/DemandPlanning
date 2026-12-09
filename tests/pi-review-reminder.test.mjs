import test from 'node:test'
import assert from 'node:assert/strict'
import { builtInFormSetup, isReminderDays, mergePiFormText, parsePiFormSetup, reminderDaysDefault, reminderDaysOf, serializePiFormSetup, setupProblems } from '../src/piReviewSetup.ts'
import { closingPisOf, daysUntil, inReminderWindow, localDay, myReviewFeatures, pendingReviewsOf, reminderTitle, reminderWhen, reviewStatusOf } from '../src/piReviewReminder.ts'
import { piCutoff } from '../src/piReviewStart.ts'
import { piFeatures, piOptions } from '../src/piReview.ts'
import { reviewPeriodOf } from '../src/piReviewPost.ts'
import { isMine } from '../src/myWork.ts'

// PIR-214…PIR-217: the PI review reminder — the window, the closing PI, the count (the status My PI Review shows) and
// the shared setting. Synthetic data only.
const it = (path, start, finish) => ({ name: path.split('\\').at(-1), path, ...(start ? { attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${finish}T00:00:00Z` } } : {}) })
// PI 26.4 ends on 20 Dec 2026 (its Sprints' last finish), PI 27.1 has its own dates, PI 27.2 has none.
const tree = [it('Q'), it('Q\\PI 26.3', '2026-06-22', '2026-09-20'), it('Q\\PI 26.4'), it('Q\\PI 26.4\\Sprint 1', '2026-09-21', '2026-10-04'), it('Q\\PI 26.4\\Sprint 6', '2026-12-07', '2026-12-20'), it('Q\\PI 27.1', '2027-01-04', '2027-03-28'), it('Q\\PI 27.2')]
const feature = (id, assignedTo, iterationPath, state = 'Active', email) => ({ id, key: `org/q/${id}`, title: `Feature ${id}`, workItemType: 'Feature', state, assignedTo, ...(email ? { assignedToEmail: email } : {}), iterationPath, areaPath: 'Q', organization: 'org', project: 'q' })
const items = [
  feature(201, 'Rita Gomez', 'Q\\PI 26.4\\Sprint 6', 'Active', 'rita.gomez@example.com'),
  feature(202, 'Rita Gomez', 'Q\\PI 26.4', 'New', 'rita.gomez@example.com'),
  feature(203, 'Rita Gomez', 'Q\\PI 26.4', 'Active', 'rita.gomez@example.com'),
  feature(204, 'Rita Gomez', 'Q\\PI 26.4', 'Removed', 'rita.gomez@example.com'),
  feature(205, 'Ben Okafor', 'Q\\PI 26.4', 'Active', 'ben.okafor@example.com'),
  feature(301, 'Rita Gomez', 'Q\\PI 27.1', 'New', 'rita.gomez@example.com'),
]
const rita = { email: 'rita.gomez@example.com', name: 'Rita Gomez' }
const review = (id, pi, date = '2026-12-01T10:00:00Z', author = 'Rita Gomez') => ({ id, date, author, text: `Feature Review for ${pi}\nLearnings of ${pi}:\n- calibrate first\nStruggles of ${pi}:\n- None\nWhether the feature needs to be shifted to PI 27.1 : No` })
const done = (comments) => ({ state: 'done', comments, capped: false, readAt: '2026-12-09T08:00:00Z' })

test('PIR-216: the window — N+1 days before the end date no, N days before yes, the end date yes, after the end no; the local day (TC-PIR-292)', () => {
  const end = '2026-12-20'
  assert.equal(inReminderWindow('2026-12-09', end, 10), false, 'N + 1 = 11 days before: not yet')
  assert.equal(inReminderWindow('2026-12-10', end, 10), true, 'N = 10 days before: the first day')
  assert.equal(inReminderWindow('2026-12-15', end, 10), true)
  assert.equal(inReminderWindow('2026-12-20', end, 10), true, 'the end date itself')
  assert.equal(inReminderWindow('2026-12-21', end, 10), false, 'after the end: stopped')
  assert.equal(inReminderWindow('2027-01-05', end, 10), false)
  // Another N; across a month and a year.
  assert.equal(inReminderWindow('2026-12-19', end, 1), true)
  assert.equal(inReminderWindow('2026-12-18', end, 1), false)
  assert.equal(inReminderWindow('2026-12-28', '2027-01-03', 10), true)
  assert.equal(inReminderWindow('2026-12-23', '2027-01-03', 10), false)
  assert.equal(daysUntil('2026-12-10', end), 10)
  assert.equal(daysUntil('2026-12-20', end), 0)
  assert.equal(daysUntil('2026-12-21', end), -1)
  // Not a day: never in the window.
  assert.equal(inReminderWindow('', end, 10), false)
  // The viewer's own calendar day (local time), not UTC.
  assert.equal(localDay(new Date(2026, 11, 9, 23, 30)), '2026-12-09')
  assert.equal(localDay(new Date(2026, 0, 1, 0, 5)), '2026-01-01')
})

test('PIR-216: the closing PI — by the PI end date of the iteration tree, only dated PIs, not before "PI Review starts from", soonest end first (TC-PIR-292)', () => {
  const options = piOptions(tree, items)
  const cutoff = piCutoff('2026-09-21', tree, options)
  assert.deepEqual(closingPisOf(options, cutoff, '2026-12-09', 10), [])
  assert.deepEqual(closingPisOf(options, cutoff, '2026-12-10', 10), [{ pi: 'Q\\PI 26.4', end: '2026-12-20', daysLeft: 10 }])
  assert.deepEqual(closingPisOf(options, cutoff, '2026-12-20', 10), [{ pi: 'Q\\PI 26.4', end: '2026-12-20', daysLeft: 0 }])
  assert.deepEqual(closingPisOf(options, cutoff, '2026-12-21', 10), [])
  // A longer window takes PI 27.1 from its own end date as well; PI 26.4 (sooner) first.
  assert.deepEqual(closingPisOf(options, cutoff, '2027-03-20', 10).map((entry) => entry.pi), ['Q\\PI 27.1'])
  assert.deepEqual(closingPisOf(options, cutoff, '2026-12-20', 60).map((entry) => entry.pi), ['Q\\PI 26.4'])
  const overlap = [...tree, it('Q\\PI 26.5', '2026-10-01', '2026-12-31')]
  const both = piOptions(overlap, items)
  assert.deepEqual(closingPisOf(both, piCutoff('2026-09-21', overlap, both), '2026-12-18', 14).map((entry) => entry.pi), ['Q\\PI 26.4', 'Q\\PI 26.5'])
  // Without dates (the iterations not read, an undated tree) there is no end date: no closing PI.
  assert.deepEqual(closingPisOf(options, piCutoff('2026-09-21', null, options), '2026-12-15', 10), [])
  assert.deepEqual(closingPisOf(options, piCutoff('2026-09-21', [it('Q\\PI 26.4'), it('Q\\PI 27.2')], options), '2026-12-15', 10), [])
  // A PI that ended before "PI Review starts from" is never one (PIR-33).
  assert.deepEqual(closingPisOf(options, piCutoff('2026-09-21', tree, options), '2026-09-15', 10), [])
})

test('PIR-216: the count is My PI Review’s — the Features assigned to me in the PI, each with the status the page shows; unknown while read, none after a failed read (TC-PIR-293)', () => {
  // The Features: My PI Review's "Features assigned to me" — not Removed, not another person's, not another PI's.
  const mine = myReviewFeatures(items, 'Q\\PI 26.4', rita)
  assert.deepEqual(mine.map((item) => item.id), [201, 202, 203])
  assert.deepEqual(mine, piFeatures(items, 'Q\\PI 26.4').filter((item) => isMine(item, rita)))
  assert.deepEqual(myReviewFeatures(items, 'Q\\PI 26.4', undefined), [])
  // By name when no email is known (as isMine).
  assert.deepEqual(myReviewFeatures(items, 'Q\\PI 26.4', { name: 'Ben Okafor' }).map((item) => item.id), [205])
  const period = reviewPeriodOf('Q\\PI 26.4')
  const status = (entry, stored) => reviewStatusOf(entry, 'Rita Gomez', period, builtInFormSetup(), Date.parse('2026-12-09T09:00:00Z'), stored)
  // 201 reviewed for PI 26.4; 202 none; 203 only reviewed for PI 26.3 (Not reviewed, PIR-49); a review by Ben does not count.
  const states = [status(done([review(11, 'PI 26.4')])).state, status(done([review(12, 'PI 26.4', '2026-12-02T10:00:00Z', 'Ben Okafor')])).state, status(done([review(13, 'PI 26.3')])).state]
  assert.deepEqual(states, ['reviewed', 'none', 'other'])
  assert.deepEqual(pendingReviewsOf(states), { known: true, pending: 2, total: 3 })
  // The PI review store fills a status until the Discussion is read (DSC-08), as on the page.
  assert.equal(status(undefined, [review(14, 'PI 26.4')]).state, 'reviewed')
  // Not read yet or being read: the count is not known, no reminder yet.
  assert.deepEqual(pendingReviewsOf(['reviewed', status(undefined).state]), { known: false, why: 'reading' })
  assert.deepEqual(pendingReviewsOf(['none', status({ state: 'loading', since: Date.parse('2026-12-09T08:59:30Z') }).state]), { known: false, why: 'reading' })
  // A failed read, or one that did not answer within 90 s: no reminder (no wrong count).
  assert.deepEqual(pendingReviewsOf(['none', status({ state: 'error', error: 'The service is busy.' }).state]), { known: false, why: 'failed' })
  assert.deepEqual(pendingReviewsOf(['none', status({ state: 'loading', since: Date.parse('2026-12-09T08:57:00Z') }).state]), { known: false, why: 'failed' })
  // Everything reviewed: nothing pending.
  assert.deepEqual(pendingReviewsOf(['reviewed', 'reviewed']), { known: true, pending: 0, total: 2 })
  assert.deepEqual(pendingReviewsOf([]), { known: true, pending: 0, total: 0 })
})

test('PIR-214, PIR-215: the reminder’s words (TC-PIR-294)', () => {
  assert.equal(reminderTitle(3, 'Q\\PI 26.4'), '3 Features to review for PI 26.4')
  assert.equal(reminderTitle(1, 'Q\\PI 26.4'), '1 Feature to review for PI 26.4')
  assert.match(reminderWhen('Q\\PI 26.4', '2026-12-20', 5), /^PI 26\.4 closes on .*20.*2026 — in 5 days\.$/)
  assert.match(reminderWhen('Q\\PI 26.4', '2026-12-20', 1), /— in 1 day\.$/)
  assert.match(reminderWhen('Q\\PI 26.4', '2026-12-20', 0), /— today\.$/)
})

test('PIR-217: the reminder days — 10 by default, a whole number 1–60 read strictly, an older file unchanged, a bad value never refuses the file, saved and merged (TC-PIR-295)', () => {
  assert.equal(reminderDaysDefault, 10)
  assert.equal(reminderDaysOf(undefined), 10)
  assert.equal(reminderDaysOf(builtInFormSetup()), 10)
  for (const good of [1, 10, 14, 60]) assert.equal(isReminderDays(good), true, String(good))
  for (const bad of [0, 61, -3, 10.5, '14', null, undefined, Number.NaN, Infinity]) assert.equal(isReminderDays(bad), false, String(bad))
  // An older file has no reminderDays: still read, the default applies, written back without one.
  const older = serializePiFormSetup(builtInFormSetup())
  assert.doesNotMatch(older, /reminderDays/)
  assert.equal(parsePiFormSetup(older).reminderDays, undefined)
  // Set: kept, written, read back.
  const set = serializePiFormSetup({ ...builtInFormSetup(), reminderDays: 14 })
  assert.match(set, /"reminderDays": 14/)
  assert.equal(reminderDaysOf(parsePiFormSetup(set)), 14)
  // A value that cannot be used is left out — the default applies — and the form itself stays in use.
  for (const bad of ['"14"', '10.5', '0', '61', '-1', 'null', 'true', '"ten"']) {
    const text = set.replace('"reminderDays": 14', `"reminderDays": ${bad}`)
    const parsed = parsePiFormSetup(text)
    assert.equal(parsed.reminderDays, undefined, bad)
    assert.equal(reminderDaysOf(parsed), 10, bad)
    assert.equal(parsed.fields.length, builtInFormSetup().fields.length)
  }
  // The editor's check names the range.
  assert.deepEqual(setupProblems({ ...builtInFormSetup(), reminderDays: 0 }).filter((problem) => /reminder/i.test(problem)).length, 1)
  assert.deepEqual(setupProblems({ ...builtInFormSetup(), reminderDays: 30 }), [])
  // Two saves meanwhile: the side that changed the days keeps them, the other's change is kept too (GIT-17).
  const base = serializePiFormSetup(builtInFormSetup())
  const mine = serializePiFormSetup({ ...builtInFormSetup(), reminderDays: 21 })
  const theirs = serializePiFormSetup({ ...builtInFormSetup(), reviewStart: '2026-10-01' })
  const merged = parsePiFormSetup(mergePiFormText(base, mine, theirs, false))
  assert.equal(merged.reminderDays, 21)
  assert.equal(merged.reviewStart, '2026-10-01')
  // Both changed: the later save wins.
  const later = parsePiFormSetup(mergePiFormText(base, mine, serializePiFormSetup({ ...builtInFormSetup(), reminderDays: 5 }), true))
  assert.equal(later.reminderDays, 21)
})
