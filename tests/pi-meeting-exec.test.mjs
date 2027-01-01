import test from 'node:test'
import assert from 'node:assert/strict'
import { completeOrder, defaultHiddenSlides, legacySlideOrder } from '../src/piMeetingSlides.ts'
import { buildMeetingHtml, isMeetingHtml, meetingFeatures, meetingSlides, slideOrder, topicSlides } from '../src/piMeeting.ts'
import { allocation, carriedForward, carryStreak, closedInPi, epicGroups, hoursAndUtilization, longRunning, longRunningInPi, meetingExec, repeatRows, piBuckets, piMonths, piReleases, piSpanOf, spikeFactor, trendOf } from '../src/piMeetingData.ts'
import { addMonths, defaultRepeatCarryPis, maxRepeatCarryPis, minRepeatCarryPis, repeatCarryPisOf, colourProblem, contrastRatio, deckText, defaultLearningsColour, defaultMeetingSettings, defaultStrugglesColour, fieldNotesNote, fillPlaceholders, isLongRunning, meetingSettingsChanges, meetingSettingsProblems, mergeMeetingSettings, oldPiLimitsNote, parseMeetingSettings, sameMeetingSettings, serializeMeetingSettings, tickStream } from '../src/piMeetingSettings.ts'
import { builtInFormSetup, mergePiFormText, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { executiveLines } from '../src/piMeetingExec.ts'
import { personMonths, totals } from '../src/dashboard.ts'
import { adhocTag } from '../src/workItemEdit.ts'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
// PIR-275: General / Misc is not included by default; these tests are about it, so they include it.
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: [], general: { name: 'General / Misc', epics: [], include: true } })

// PIR-64: the slide markup without its clamp wrappers ("c lN" boxes that hold each text to its counted lines), so the
// content can be read as before.
const plain = (html) => html.replace(/<(div|span) class="c l\d+"(?: title="[^"]*")?>([\s\S]*?)<\/\1>(?=<\/t[dh]>|<\/li>|<span class="arrow")/g, '$2').replace(/ class="c l\d+"(?: title="[^"]*")?/g, '').replace(/ class="([^"]*?) c l\d+"(?: title="[^"]*")?/g, ' class="$1"')
const slidesOf = (meeting) => meetingSlides(meeting).map((slide) => ({ ...slide, body: plain(slide.body) }))
// PIR-51…PIR-62: the executive slides of the PI Review Meeting on one fixed, synthetic dataset — PI 26.4 runs 7 Sep to
// 29 Nov 2026 in three Sprints; PI 26.3 before it is dated by its Sprints only.
const setup = builtInFormSetup(), start = '2026-09-01', today = '2026-11-26'
const node = (path, start, end) => ({ name: path.split('\\').at(-1), path: `\\Project\\Iteration\\${path}`, ...(start ? { attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${end}T00:00:00Z` } } : {}) })
const iterations = [
  node('PI 26.3'), node('PI 26.3\\Sprint 1', '2026-06-08', '2026-07-05'), node('PI 26.3\\Sprint 2', '2026-07-06', '2026-08-02'), node('PI 26.3\\Sprint 3', '2026-08-03', '2026-09-06'),
  node('PI 26.4', '2026-09-07', '2026-11-29'), node('PI 26.4\\Sprint 1', '2026-09-07', '2026-10-04'), node('PI 26.4\\Sprint 2', '2026-10-05', '2026-11-01'), node('PI 26.4\\Sprint 3', '2026-11-02', '2026-11-29'),
]
const base = { organization: 'o', project: 'p', assignedTo: 'Rita Gomez', areaPath: 'p', tags: '', url: '', syncedAt: '' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, state: 'Active', iterationPath: 'p', ...extra })
const tools = wi(100, 'Epic', 'Tools'), audits = wi(110, 'Epic', 'Audits')
const feature = (id, epic, extra = {}) => wi(id, 'Feature', `Feature ${id}`, { parentId: epic.id, iterationPath: 'p\\PI 26.4', createdDate: '2026-08-01T00:00:00Z', ...extra })
const pi = [
  feature(201, tools, { state: 'Closed', closedDate: '2026-10-10T08:00:00Z', tags: `${adhocTag}; x` }),
  feature(202, audits, { state: 'Closed', closedDate: '2026-09-06T23:00:00Z' }), // the day before the PI
  feature(203, audits, { state: 'Done', closedDate: '2026-11-29T22:00:00Z' }), // the PI's last day
  feature(204, tools), feature(205, tools),
  feature(206, audits, { state: 'Closed', closedDate: '2026-11-30T01:00:00Z' }), // the day after
  feature(207, tools, { tags: 'Ad-Hoc', createdDate: '2026-10-20T00:00:00Z' }),
  feature(208, audits), feature(209, audits),
]
const rows = pi.map((item) => ({ item, epic: item.parentId === 100 ? tools : audits }))
const headed = (forPi, move, extra = '') => `Feature Review for ${forPi}\nLearnings of ${forPi}:\n- calibrate first\nStruggles of ${forPi}:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1 : ${move}\nAdvise to discuss the Feature during the Review meeting: ${extra}`
const comment = (id, date, text, author = 'Rita Gomez <rita.gomez@example.com>') => ({ id, date, text, author })
const done = (comments) => ({ state: 'done', comments, capped: false, readAt: '2026-11-26T10:00:00Z' })
const discussions = {
  'o/p/201': done([comment(1, '2026-11-01T09:00:00Z', headed('PI 26.4', 'No', 'Discuss during Meeting'), 'Ken Ito <ken.ito@example.com>')]),
  'o/p/203': done([comment(2, '2026-11-02T09:00:00Z', headed('PI 26.4', 'No'))]),
  'o/p/204': done([comment(3, '2026-09-02T09:00:00Z', headed('PI 26.3', 'Yes')), comment(4, '2026-11-03T09:00:00Z', headed('PI 26.4', 'Yes'))]),
  'o/p/205': done([comment(5, '2026-11-04T09:00:00Z', headed('PI 26.4', 'Yes'))]),
  // Only a comment without the heading: no review, so not carried forward (PIR-49).
  'o/p/207': done([comment(6, '2026-11-05T09:00:00Z', headed('PI 26.4', 'Yes').replace('Feature Review for PI 26.4\n', ''))]),
}
const features = meetingFeatures(rows, (key) => discussions[key], setup, start, 'PI 26.4')
const { span } = piSpanOf(iterations, 'PI 26.4')

// Time Writing: Tools 40 / 40 / 160 h, Audits 20 h a month, in Sep, Oct, Nov 2026.
const capacity = { absenceEpicId: 999, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, npraHoursPerMonth: 0, defaultJoinedOn: '2026-01-01' }
let next = 1000
const task = (month, parent, hours, who = 'Rita Gomez') => wi(next++, 'Task', `${month} | Time Writing`, { parentId: parent.id, assignedTo: who, originalEstimate: hours, completedWork: hours })
const items = [tools, audits, ...pi,
  task('September 2026', pi[3], 40), task('October 2026', pi[3], 40), task('November 2026', pi[3], 160, 'Ken Ito'),
  task('September 2026', pi[7], 20), task('October 2026', pi[7], 20), task('November 2026', pi[7], 20),
  // PIR-57, PIR-85: long-running candidates — 300 (Tools, a year old), 301 (Audits, 4.4 months; Audits' own limit is 3
  // months), 303 (Tools, 4.4 months, below the default 6), 302 (Tools, closed).
  feature(300, tools, { createdDate: '2025-12-01T00:00:00Z', iterationPath: 'p' }), feature(301, audits, { createdDate: '2026-07-15T00:00:00Z', iterationPath: 'p' }),
  feature(302, tools, { createdDate: '2025-01-01T00:00:00Z', state: 'Closed', iterationPath: 'p' }), feature(303, tools, { createdDate: '2026-07-15T00:00:00Z', iterationPath: 'p' }),
]
const settings = { ...shownSettings(), streams: ['DP', 'IOCC'], longRunningMonths: { 110: 3 } }
const execOf = (extra = {}) => meetingExec({
  pi: 'PI 26.4', features, iterations, items, capacity, today, start, setup, settings, pis: ['p\\PI 26.4', 'p\\PI 26.3'],
  previousFeatures: [{ id: 150, title: 'Old', epic: 'Tools', epicId: 100, state: 'Closed', closedDate: '2026-07-01', status: 'reviewed', review: { moveValue: 'Yes', movePi: 'PI 26.4' } }, { id: 151, title: 'Older', epic: 'Tools', epicId: 100, state: 'Active', adhoc: true, status: 'unread' }],
  discussionOf: (entry) => discussions[`o/p/${entry.id}`], streamEpics: { DP: [100], IOCC: [110] }, moveOf: () => 'No',
  releases: [{ stream: 'DP', releases: [{ key: 'a', release: '1.0', month: '2026-09' }, { key: 'b', release: '1.1', month: '2026-08' }, { key: 'c', release: '2.0.1', month: '2026-10' }, { key: 'a', release: '1.0', month: '2026-10' }], classify: (release) => release.endsWith('.0') ? 'Major' : release.split('.').length === 3 ? 'MLD' : '' }, { stream: 'IOCC', why: 'No Release Details data: not fetched yet.', releases: [] }],
  ...extra,
})
const meetingOf = (extra = {}) => ({ pi: 'PI 26.4', builtAt: '26 Nov 2026, 14:30 CET', builtBy: 'Rita Gomez <rita.gomez@example.com>', start, features, settings, exec: execOf(), team: 'Quality', ...extra })

test('PIR-51: Closed in the PI is Closed / Done with the Closed Date inside the PI’s dates (both ends); carried forward from the headed review only; the ad-hoc tag counted (TC-PIR-52)', () => {
  assert.deepEqual(span, { start: '2026-09-07', end: '2026-11-29', sprints: [{ name: 'Sprint 1', start: '2026-09-07', end: '2026-10-04' }, { name: 'Sprint 2', start: '2026-10-05', end: '2026-11-01' }, { name: 'Sprint 3', start: '2026-11-02', end: '2026-11-29' }] })
  assert.deepEqual(features.filter((entry) => closedInPi(entry, span)).map((entry) => entry.id), [201, 203])
  assert.equal(closedInPi({ state: 'Active', closedDate: '2026-10-01' }, span), false, 'not finished')
  for (const state of ['Closed', 'Resolved', 'Completed', 'Done']) assert.equal(closedInPi({ state, closedDate: '2026-10-01' }, span), true, `${state} is finished (M06-026)`)
  assert.equal(closedInPi({ state: 'Closed' }, span), false, 'no Closed Date')
  assert.equal(closedInPi({ state: 'Closed', closedDate: '2026-10-01' }, undefined), false, 'no PI dates')
  assert.deepEqual(features.filter(carriedForward).map((entry) => entry.id), [204, 205], '207 has Move = Yes without the heading: no review')
  assert.deepEqual(features.filter((entry) => entry.adhoc).map((entry) => entry.id), [201, 207], 'the app’s ad-hoc tag, any letter case')
  const lines = executiveLines(meetingOf())
  assert.deepEqual(lines.map((line) => [line.group.name, line.features, line.closed, line.carried, line.adhoc]), [['Tools', 4, 1, 2, 2], ['Audits', 5, 1, 0, 0]], 'Epic ID order: Tools #100 before Audits #110')
  // PI dates: from the Sprints when the PI has none; the reason when there are none.
  assert.deepEqual(piSpanOf(iterations, 'PI 26.3').span, { start: '2026-06-08', end: '2026-09-06', sprints: piSpanOf(iterations, 'PI 26.3').span.sprints })
  assert.match(piSpanOf(null, 'PI 26.4').why, /iterations were not read/)
  assert.match(piSpanOf([node('PI 26.4')], 'PI 26.4').why, /no start and finish dates/)
  // A month belongs to the PI that holds its 15th day.
  assert.deepEqual(piMonths(span), ['2026-09', '2026-10', '2026-11'])
  assert.deepEqual(piMonths(piSpanOf(iterations, 'PI 26.3').span), ['2026-06', '2026-07', '2026-08'])
})

test('PIR-62: the Epics in the chosen order — Epic ID ascending by default, or most Features first; No Epic last (TC-PIR-53)', () => {
  const list = [...features, { id: 1, title: 'Loose', epic: '', state: 'Active', status: 'none' }]
  assert.deepEqual(epicGroups(list, 'id').map((group) => group.name), ['Tools', 'Audits', 'No Epic'])
  assert.deepEqual(epicGroups(list, 'features').map((group) => `${group.name} ${group.features.length}`), ['Audits 5', 'Tools 4', 'No Epic 1'])
  const byFeatures = slidesOf(meetingOf({ settings: { ...settings, epicOrder: 'features' } }))
  assert.match(byFeatures.find((slide) => slide.kind === 'executive').body, /Audits[\s\S]*Tools/)
  assert.match(slidesOf(meetingOf()).find((slide) => slide.kind === 'executive').body, /<td>Tools<\/td>[\s\S]*<td>Audits<\/td>/)
})

test('PIR-55: hours per Epic are the Dashboard’s actuals; Allocation % adds up to 100; Utilization is the Dashboard’s actual ÷ capacity (TC-PIR-54)', () => {
  const { hours, utilization } = hoursAndUtilization(items, piMonths(span), today, capacity)
  assert.deepEqual(hours.byEpic.map((entry) => [entry.title, entry.epicId, entry.hours, entry.share]), [['Tools', 100, 240, 80], ['Audits', 110, 60, 20]])
  assert.equal(hours.total, 300)
  assert.deepEqual(hours.byMonth.map((entry) => entry.total), [60, 60, 180])
  const dashboard = totals(personMonths(items, piMonths(span), today, capacity))
  assert.equal(utilization.percent, dashboard.actualUtil, 'the Dashboard’s figure')
  assert.equal(utilization.capacity, dashboard.capacity)
  assert.equal(utilization.actual, dashboard.actual)
  for (const shares of [allocation([1, 1, 1]), allocation([2, 3, 5.5, 0.1]), allocation([7])]) assert.equal(Math.round(shares.reduce((sum, value) => sum + value, 0) * 10), 1000, String(shares))
  assert.deepEqual(allocation([1, 1, 1]), [33.4, 33.3, 33.3])
  assert.deepEqual(allocation([0, 0]), [0, 0])
  // No Time Writing data, no PI dates: the reason, no figure.
  assert.match(hoursAndUtilization(items, ['2027-03'], today, capacity).hours.why, /No Time Writing data for Mar 2027/)
  assert.match(hoursAndUtilization(items, [], today, capacity).utilization.why, /PI’s months are not known/)
})

// PIR-55, PIR-56 (PM-36; TC-PIR-244): the executive figures at their boundaries — no available capacity, and a dated PI
// without Sprints, whose trends go by month (a part month at each end, over a year end).
test('PIR-55, PIR-56 (PM-36): no available capacity gives no utilization and says why; a PI without Sprints counts its trends by month over a year end (TC-PIR-244)', () => {
  // Capacity 0 (no working hours): the hours are kept, no percentage anywhere, the reason on the slide.
  const none = { ...capacity, hoursPerDay: 0 }
  const { utilization } = hoursAndUtilization(items, piMonths(span), today, none)
  assert.deepEqual([utilization.actual, utilization.capacity, utilization.percent], [300, 0, null])
  assert.deepEqual(utilization.byMonth.map((entry) => [entry.month, entry.actual, entry.capacity, entry.percent]), [['2026-09', 60, 0, null], ['2026-10', 60, 0, null], ['2026-11', 180, 0, null]])
  assert.equal(utilization.why, 'No available capacity for the PI’s months (no working days or everyone absent).')
  assert.equal(hoursAndUtilization(items, piMonths(span), today, capacity).utilization.why, '', 'with capacity: no reason')
  const slide = slidesOf(meetingOf({ exec: execOf({ capacity: none }) })).find((entry) => entry.kind === 'utilization')
  assert.match(slide.body, /No available capacity for the PI’s months \(no working days or everyone absent\)\./)
  assert.doesNotMatch(slide.body, /NaN|Infinity|\d %/, 'no percentage from a capacity of 0')
  // PI 27.1 runs 14 Dec 2026 to 5 Feb 2027 with no Sprint: by month — Dec 2026 from the 14th, Jan 2027, Feb 2027 to the 5th.
  const winter = [node('PI 27.1', '2026-12-14', '2027-02-05')]
  assert.deepEqual(piBuckets(piSpanOf(winter, 'PI 27.1').span), { by: 'month', buckets: [{ label: 'Dec 2026', start: '2026-12-14', end: '2026-12-31' }, { label: 'Jan 2027', start: '2027-01-01', end: '2027-01-31' }, { label: 'Feb 2027', start: '2027-02-01', end: '2027-02-05' }] })
  // Closed on the PI's first and last day and either side of the year end count in their month; the day before and
  // after the PI not at all.
  const closed = ['2026-12-13T12:00:00Z', '2026-12-14T08:00:00Z', '2026-12-31T22:00:00Z', '2027-01-01T00:30:00Z', '2027-02-05T23:00:00Z', '2027-02-06T00:00:00Z'].map((closedDate, at) => ({ id: 600 + at, title: `Feature ${600 + at}`, epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Closed', closedDate, status: 'reviewed' }))
  const exec = execOf({ pi: 'PI 27.1', iterations: winter, features: closed, pis: ['p\\PI 27.1'] })
  assert.equal(exec.trendsBy, 'month')
  assert.equal(exec.trends[1].measure, 'Features closed (by month)')
  assert.deepEqual(exec.trends[1].points.map((point) => [point.label, point.value]), [['Dec 2026', 2], ['Jan 2027', 1], ['Feb 2027', 1]])
  assert.deepEqual(exec.utilization.months, ['2026-12', '2027-01'], 'the hours go by the PI’s months — each month to the PI holding its 15th (PIR-55)')
  const titles = slidesOf(meetingOf({ pi: 'PI 27.1', exec })).filter((entry) => entry.kind === 'trends').map((entry) => entry.title)
  assert.deepEqual(titles, ['Actual hours (team, by month)', 'Features closed (by month)', 'Ad-hoc Features added (by month)'])
})

test('PIR-56: a spike is a point above 1.5 × the PI’s average — one constant; the peak is the highest point (TC-PIR-55)', () => {
  assert.equal(spikeFactor, 1.5)
  const trend = trendOf('Hours', 'h', [10, 10, 10, 40].map((value, at) => ({ label: `M${at}`, value, detail: '' })))
  assert.deepEqual([trend.average, trend.peak, trend.spikes], [17.5, 3, [3]])
  assert.deepEqual(trendOf('x', '', [10, 15].map((value) => ({ label: '', value, detail: '' }))).spikes, [], '15 is not above 1.5 × 12.5')
  assert.deepEqual(trendOf('x', '', [15, 10, 5].map((value) => ({ label: '', value, detail: '' }))).spikes, [], 'exactly 1.5 × the average is no spike')
  assert.equal(trendOf('x', '', [0, 0].map((value) => ({ label: '', value, detail: '' }))).peak, undefined, 'no peak at zero')
  const exec = execOf()
  assert.equal(exec.trendsBy, 'sprint')
  const [hours, closed, adhoc] = exec.trends
  assert.deepEqual(hours.points.map((point) => point.value), [60, 60, 180])
  assert.deepEqual([hours.peak, hours.spikes], [2, [2]])
  assert.equal(hours.points[2].detail, 'Tools 160 h, Audits 20 h', 'the top contributors of the spike')
  assert.deepEqual(closed.points.map((point) => point.value), [0, 1, 1], '201 in Sprint 2, 203 in Sprint 3')
  assert.deepEqual(adhoc.points.map((point) => point.value), [0, 1, 0], '207 created in Sprint 2; 201 before the PI')
  const slides = slidesOf(meetingOf()).filter((slide) => slide.kind === 'trends')
  assert.deepEqual(slides.map((slide) => slide.title), ['Actual hours (team, by month)', 'Features closed (by sprint)', 'Ad-hoc Features added (by sprint)'])
  assert.match(slides[0].body, /Rule: a spike is a point above 1\.5 × the PI’s average \(average 100 h; spike above 150 h\)\. Peak: Nov 2026, 180 h\./)
  assert.match(slides[0].body, /<text x="[\d.]+" y="[\d.]+" text-anchor="middle" class="label">Sep 2026<\/text>/)
  assert.match(slides[0].body, /<svg class="chart"[^>]*role="img"/)
  assert.match(slides[0].body, /Peak 180 h/)
})

test('PIR-52, PIR-53: PI-over-PI from the same data; repeat carry-overs from headed reviews in a row (TC-PIR-56)', () => {
  const exec = execOf()
  assert.equal(exec.previous.pi, 'PI 26.3')
  assert.deepEqual([exec.previous.closed, exec.previous.carried, exec.previous.adhoc], [1, 1, 1])
  assert.match(exec.previous.why.carried, /1 Discussion was not read/)
  assert.deepEqual(exec.streaks.map((entry) => [entry.id, entry.pis]), [[204, ['PI 26.4', 'PI 26.3']]])
  assert.deepEqual(carryStreak(discussions['o/p/205'], setup, start, ['PI 26.4', 'PI 26.3']), ['PI 26.4'])
  assert.deepEqual(carryStreak(undefined, setup, start, ['PI 26.4']), [], 'not read')
  // Before PI Review starts there are no headed reviews: carried forward says why.
  assert.match(execOf({ start: '2026-09-10' }).previous.why.carried, /ended before PI Review starts/)
  assert.match(execOf({ pis: ['p\\PI 26.4'] }).previousWhy, /No earlier PI/)
  const body = slidesOf(meetingOf()).find((slide) => slide.kind === 'pi-trend').body
  assert.match(body, /Features closed in the PI<\/th><td class="num">1<\/td><td class="num">2<\/td><td><span class="up">▲ 1<\/span>/)
  assert.match(body, /Carried forward<\/th><td class="num">1<\/td><td class="num">2<\/td><td><span class="up">▲ 1<\/span> <span class="spike-tag">spike<\/span>/)
  assert.match(slidesOf(meetingOf()).find((slide) => slide.kind === 'repeat').body, /PI 26\.3 → PI 26\.4/)
})

test('PIR-54, PIR-242, PIR-243: releases of the ticked streams in the months of the PI (the month of the 15th), each once, Completed with the breakdown counts (TC-PIR-57)', () => {
  const [dp, iocc] = execOf().releases
  // PIR-242, PIR-243 (changed 13 Dec 2026): by the month it is counted in (1.1 is in August, not a month of the PI); a
  // release once, in its first month of the PI.
  assert.deepEqual(dp, { stream: 'DP', releases: 2, why: '', supported: 0, months: [{ month: '2026-09', completed: 1, supported: 0 }, { month: '2026-10', completed: 1, supported: 0 }, { month: '2026-11', completed: 0, supported: 0 }], breakdown: { label: 'Release Classification', counts: [['Major', 1], ['MLD', 1]], unclassified: 0, why: '' } })
  assert.equal(iocc.releases, null)
  assert.match(iocc.why, /not fetched yet/)
  assert.match(piReleases([{ stream: 'X', releases: [{ key: 'a', release: '1', month: '2026-09' }] }], span, piMonths(span), '')[0].breakdown.why, /No Release Classification/)
  assert.match(piReleases([{ stream: 'X', releases: [] }], undefined, [], 'No PI dates.')[0].why, /No PI dates/)
  const none = slidesOf(meetingOf({ exec: execOf({ settings: { ...settings, streams: [] } }) })).find((slide) => slide.kind === 'releases').body
  assert.match(none, /No release-based streams chosen/)
  const body = slidesOf(meetingOf()).find((slide) => slide.kind === 'releases').body
  assert.match(body, /<td>Digital Platform<\/td><td class="num" data-value="2">2<\/td><td class="num" data-value="0">0<\/td><td class="num" data-value="1">1 \/ 0<\/td><td class="num" data-value="1">1 \/ 0<\/td><td class="num" data-value="0">0 \/ 0<\/td><td>Release Classification: Major 1 · MLD 1<\/td>/)
  assert.match(body, /<td>Interoperability<\/td><td class="num" data-value="-1">—<\/td>[\s\S]*?<td>— \(No Release Details data: not fetched yet\.\)<\/td><\/tr>/)
})

test('PIR-57, PIR-85: long-running Features of the ticked streams — N months per Epic (default 6), age in months, years and PIs, oldest first (TC-PIR-58, TC-PIR-85)', () => {
  const long = execOf().long
  assert.equal(long.piDays, 84)
  assert.deepEqual(long.rows.map((row) => [row.id, row.epic, row.threshold, row.months, row.years, row.pis, row.streams]), [[300, 'Tools', 6, 11.8, 1, 4.3, ['DP']], [301, 'Audits', 3, 4.4, 0.4, 1.6, ['IOCC']], [208, 'Audits', 3, 3.8, 0.3, 1.4, ['IOCC']], [209, 'Audits', 3, 3.8, 0.3, 1.4, ['IOCC']]])
  assert.ok(!long.rows.some((row) => row.id === 303), '4.4 months is not more than the default 6')
  assert.deepEqual(long.byStream, [{ stream: 'DP', count: 1, why: '' }, { stream: 'IOCC', count: 3, why: '' }])
  const without = longRunning({ items, streamEpics: { DP: [] }, streams: ['DP'], settings, span, spanWhy: '', today, moveOf: () => '' })
  assert.match(without.byStream[0].why, /No Epics are mapped to Digital Platform/)
  // PIR-85: which Features run long does not depend on the PI's dates; only the age in PIs is then "—".
  const undated = longRunning({ items, streamEpics: { DP: [100] }, streams: ['DP'], settings, spanWhy: 'The PI’s dates are not known.', today, moveOf: () => '' })
  assert.equal(undated.why, '')
  assert.deepEqual(undated.rows.map((row) => [row.id, row.pis]), [[300, null]])
  assert.match(longRunning({ items, streamEpics: {}, streams: [], settings, today, spanWhy: '', moveOf: () => '' }).why, /No release-based streams chosen/)
  const body = slidesOf(meetingOf()).find((slide) => slide.kind === 'long-running').body
  assert.match(body, /Not finished and created more than N months ago \(N per Epic, set in PI setup\)\. Age from the Created Date to the build, in months · years · PIs \(one PI = 84 days, the length of PI 26\.4\)\./)
  assert.match(body, /<th[^>]*>.*Limit/)
  assert.match(body, /<td class="num" data-value="300">300<\/td><td>Feature 300<\/td><td>Tools<\/td><td>Rita Gomez<\/td><td>Active<\/td><td>2025-12-01<\/td><td class="num" data-value="360">11\.8 · 1 · 4\.3<\/td><td class="num" data-value="6">6 months<\/td><td>No<\/td>/)
  assert.match(body, /<td class="num" data-value="3">3 months<\/td>/)
  const undatedBody = slidesOf(meetingOf({ exec: { ...execOf(), long: undated } })).find((slide) => slide.kind === 'long-running').body
  assert.match(undatedBody, /11\.8 · 1 · —/)
  assert.match(undatedBody, /PIs —: the dates of PI 26\.4 are not known/)
})

test('PIR-85: the month boundary — created + N calendar months before the build day; exactly N months is not long-running, one day more is (TC-PIR-85)', () => {
  assert.equal(addMonths('2026-05-20', 6), '2026-11-20')
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28', 'the month’s last day when it is shorter')
  assert.equal(addMonths('2027-08-31', 6), '2028-02-29', 'a leap year')
  assert.equal(addMonths('2026-11-15', 14), '2028-01-15')
  assert.equal(isLongRunning('2026-05-20', 6, '2026-11-20'), false, 'exactly 6 months')
  assert.equal(isLongRunning('2026-05-20', 6, '2026-11-21'), true, 'one day more')
  // Through longRunning: Tools (default 6) and Audits (own 3 and 12), today 2026-11-26.
  const at = (id, epic, created) => feature(id, epic, { createdDate: `${created}T23:30:00Z`, iterationPath: 'p' })
  const world = [tools, audits, at(401, tools, '2026-05-26'), at(402, tools, '2026-05-25'), at(403, audits, '2026-08-26'), at(404, audits, '2026-08-25')]
  const run = (own) => longRunning({ items: world, streamEpics: { DP: [100, 110] }, streams: ['DP'], settings: { ...defaultMeetingSettings(), longRunningMonths: own }, span, spanWhy: '', today, moveOf: () => '' }).rows.map((row) => [row.id, row.threshold])
  assert.deepEqual(run({}), [[402, 6]], 'the default 6: 401 is exactly 6 months old, 402 one day more; Audits’ Features are 3 months old')
  assert.deepEqual(run({ 110: 3 }), [[402, 6], [404, 3]], 'Audits’ own 3 months: 403 exactly, 404 one day more')
  assert.deepEqual(run({ 110: 12, 100: 1 }), [[402, 1], [401, 1]], 'per Epic: Tools 1, Audits 12')
})

test('PIR-85: settings — default 6 months, months written under their own keys, an older file with PI values loads with the defaults and the note (TC-PIR-86)', () => {
  const defaults = defaultMeetingSettings()
  assert.equal(defaults.longRunningMonthsDefault, 6)
  assert.deepEqual(defaults.longRunningMonths, {})
  // Written under the new keys only; the file stays schema 2.
  const saved = serializePiFormSetup({ ...builtInFormSetup(), meeting: { ...defaults, longRunningMonthsDefault: 9, longRunningMonths: { 110: 12 } } })
  assert.match(saved, /"schema": 2/)
  assert.deepEqual([JSON.parse(saved).meeting.longRunningMonthsDefault, JSON.parse(saved).meeting.longRunningMonths], [9, { 110: 12 }])
  assert.doesNotMatch(saved, /"longRunning"|"longRunningDefault"/)
  assert.deepEqual(parsePiFormSetup(saved).meeting, { ...defaults, longRunningMonthsDefault: 9, longRunningMonths: { 110: 12 } })
  // PM-59: an Epic's months that cannot be used are left out with a note (the default applies), the file is read.
  const tooMany = parsePiFormSetup(saved.replace('"110": 12', '"110": 121')).meeting
  assert.deepEqual([tooMany.longRunningMonths, tooMany.longRunningMonthsDefault], [{}, 9])
  assert.match(tooMany.fieldNotes.join(' '), /Long-running after \(months\): 1 Epic without a valid Epic ID or a whole number from 1 to 120/)
  // An older file (PIR-57: PIs) loads: the PI values are not converted — the defaults apply and the note is set.
  const older = JSON.stringify({ schema: 2, kind: builtInFormSetup().kind, fields: builtInFormSetup().fields, meeting: { streams: ['DP'], longRunningDefault: 3, longRunning: { 110: 1 }, accent: '#1b5e20' } })
  const loaded = parsePiFormSetup(older).meeting
  // PIR-203: a saved file that names no hidden kinds hides none (not the new default).
  // PIR-281: and, naming no slide order, keeps the default order of the version before this one (the new kinds placed by PIR-107).
  assert.deepEqual(loaded, { ...defaults, slideOrder: completeOrder(legacySlideOrder), hiddenSlides: [], streams: ['DP'], accent: '#1b5e20', oldPiLimits: true })
  assert.match(oldPiLimitsNote, /now in months \(default 6\).*set them again/)
  // Even an old value the new rules would refuse still loads (it is not read).
  assert.equal(parseMeetingSettings({ longRunningDefault: 400 }).oldPiLimits, true)
  // Saving drops the old keys and writes the new ones only; the note is gone after the save.
  const resaved = serializePiFormSetup({ ...builtInFormSetup(), meeting: { ...loaded, oldPiLimits: undefined, longRunningMonths: { 110: 4 } } })
  { const meeting = JSON.parse(resaved).meeting; assert.deepEqual([meeting.streams, meeting.longRunningMonths, meeting.accent, meeting.oldPiLimits], [['DP'], { 110: 4 }, '#1b5e20', undefined]) }
  assert.equal(parsePiFormSetup(resaved).meeting.oldPiLimits, undefined)
  // Clearing the old values is a change on its own (Save to Git is offered), and two files differ by it.
  assert.deepEqual(meetingSettingsChanges(loaded, { ...loaded, oldPiLimits: undefined }), ['long-running after (months)'])
  assert.equal(sameMeetingSettings(loaded, { ...loaded, oldPiLimits: undefined }), false)
})

test('PIR-51, PIR-247: topics for discussion — the points of a Discuss during Meeting review grouped per person, without who raised them or when (TC-PIR-52)', () => {
  // PIR-246, PIR-247 (changed 13 Dec 2026): one table per Assigned To, the points grouped; no Raised by, no date.
  const [slide, ...more] = topicSlides(meetingOf())
  assert.equal(more.length, 0)
  assert.deepEqual([...slide.body.matchAll(/<tr class="tone-(\w+)"><td><div class="c l\d">([^<]*)</g)].map((found) => `${found[1]}: ${found[2]}`), ['learnings: calibrate first', 'struggles: vendor late'])
  assert.doesNotMatch(slide.body, /Raised by|When/)
})

test('PIR-58, PIR-59: the settings — defaults, tolerant reading (PM-59), old files load, placeholders filled, contrast refused (TC-PIR-59)', () => {
  const defaults = defaultMeetingSettings()
  assert.deepEqual(parseMeetingSettings(undefined), defaults)
  assert.equal(defaults.longRunningMonthsDefault, 6)
  assert.deepEqual(defaults.streams, [])
  assert.equal(defaults.epicOrder, 'id')
  // PIR-200 (D7): every value with a default is written, so a default changed later does not change a saved deck.
  const written = serializeMeetingSettings(defaults)
  for (const key of ['longRunningMonthsDefault', 'epicOrder', 'title', 'subtitle', 'footer', 'team', 'accent', 'titleTheme', 'orgName', 'piTitle', 'qms', 'author', 'dept', 'titleDate', 'agenda', 'learningsColour', 'strugglesColour', 'slideOrder', 'hiddenSlides']) assert.deepEqual(written[key], defaults[key], `${key} is written`)
  assert.deepEqual(written.general, { name: defaults.general.name })
  for (const key of ['streams', 'longRunningMonths', 'teams']) assert.equal(written[key], undefined, `${key} is written only when it holds something`)
  assert.deepEqual(parseMeetingSettings(written), defaults, 'what is written reads back as the same settings')
  assert.deepEqual(parseMeetingSettings({ ...written, footer: 'Kept footer' }).footer, 'Kept footer')
  // An older file (schema 1, no meeting settings) still loads, with the defaults; it is written back as schema 1.
  const old = serializePiFormSetup(builtInFormSetup())
  assert.match(old, /"schema": 1/)
  assert.equal(parsePiFormSetup(old).meeting, undefined)
  // Settings make it schema 2, and they read back the same.
  const saved = serializePiFormSetup({ ...builtInFormSetup(), meeting: { ...defaults, streams: ['DP'], longRunningMonths: { 110: 3 }, accent: '#1b5e20', titleTheme: 'dark', footer: 'Confidential · {team} · PI {PI}' } })
  assert.match(saved, /"schema": 2/)
  assert.deepEqual(parsePiFormSetup(saved).meeting, { ...defaults, streams: ['DP'], longRunningMonths: { 110: 3 }, accent: '#1b5e20', titleTheme: 'dark', footer: 'Confidential · {team} · PI {PI}' })
  assert.throws(() => parsePiFormSetup(old.replace('"fields"', '"meeting": {}, "fields"')), /schema 1 file has no meeting settings/)
  assert.throws(() => parsePiFormSetup(old.replace('"schema": 1', '"schema": 3')), /schema 1 or 2/)
  // PM-59 (changed 30 Nov 2026): one bad value never refuses the file (the review form stays usable): the default is
  // used for it, with a note; the other values are kept.
  const red = parsePiFormSetup(saved.replace('#1b5e20', 'red'))
  assert.deepEqual([red.meeting.accent, red.meeting.titleTheme, red.meeting.footer, red.fields.length], [defaults.accent, 'dark', 'Confidential · {team} · PI {PI}', builtInFormSetup().fields.length])
  assert.match(red.meeting.fieldNotes.join(' '), /not a colour written #rrggbb.* — the default is used/)
  assert.deepEqual(parsePiFormSetup(saved.replace('"110": 3', '"110": 0')).meeting.longRunningMonths, {})
  // A merge keeps the side that changed the meeting settings.
  const merged = parsePiFormSetup(mergePiFormText(old, saved, old, false))
  assert.equal(merged.meeting.accent, '#1b5e20')
  // Placeholders: {PI} is the PI's number; unknown ones refused.
  assert.equal(fillPlaceholders('PI Review Meeting — PI {PI} · {team} · {date} {time} by {builtBy}', { pi: 'PI 26.4', date: '26 Nov 2026', time: '14:30 CET', builtBy: 'Rita Gomez', team: 'Quality' }), 'PI Review Meeting — PI 26.4 · Quality · 26 Nov 2026 14:30 CET by Rita Gomez')
  assert.match(meetingSettingsProblems({ ...defaults, footer: 'PI {pi} {owner}' }).join(' '), /\{pi\}, \{owner\} is not a placeholder/)
  // WCAG AA: 4.5:1 against white, the light and the dark title slide alike.
  assert.ok(contrastRatio('#0b5394', '#ffffff') >= 4.5)
  assert.equal(colourProblem('#0b5394', 'dark'), '')
  assert.match(colourProblem('#f2a600', 'light'), /contrast with white is 2\.\d\d:1, below the 4\.5:1 of WCAG AA/)
  assert.match(colourProblem('#f2a600', 'dark'), /the white title on the dark title slide/)
})

test('PIR-58, PIR-60, PIR-62: the file — the executive slides in order, the template escaped, the footer with n / N, sortable tables, no request (TC-PIR-60)', async () => {
  assert.deepEqual(slideOrder.slice(7, 16), ['executive', 'completion', 'pi-trend', 'repeat', 'releases', 'hours', 'utilization', 'trends', 'long-running'])
  const hostile = { ...settings, title: '<script>alert(1)</script> {PI}', subtitle: '"</p><img src=x onerror=alert(2)> {builtBy}', footer: 'Confidential · {team} · PI {PI}', team: '<b>Q&A</b>', accent: '#1b5e20', titleTheme: 'dark' }
  const meeting = meetingOf({ settings: hostile })
  const html = await buildMeetingHtml(meeting)
  assert.ok(html.includes('<h1>&lt;script&gt;alert(1)&lt;/script&gt; 26.4</h1>'))
  assert.ok(html.includes('&quot;&lt;/p&gt;&lt;img src=x onerror=alert(2)&gt; Rita Gomez'))
  assert.equal(html.match(/<script/gi).length, 1)
  assert.doesNotMatch(html, /https?:|url\(|@import|@example\.com/i)
  const tags = html.match(/<[a-z][^<>]*>/gi).map((tag) => tag.replace(/"[^"]*"/g, '""'))
  assert.deepEqual(tags.filter((tag) => /^<(?:img|iframe|object|embed|link|form|base|a)\b|\son[a-z]+=|\s(?:src|href|action|style)=/i.test(tag)), [], 'no markup from the data, no inline style or event attribute')
  const slides = slidesOf(meeting), total = slides.length
  // PIR-105: the footer on every slide but the title slide — the number at the left, the centre text, the Org name right.
  const footers = [...html.matchAll(/<footer><span class="slide-number">(\d+) \/ (\d+)<\/span><span class="footer-text">([^<]*)<\/span><span class="footer-org">([^<]*)<\/span><\/footer>/g)]
  assert.equal(footers.length, total - 1)
  assert.deepEqual(footers.map((found) => found[3])[0], 'Confidential · &lt;b&gt;Q&amp;A&lt;/b&gt; · PI 26.4')
  assert.deepEqual(footers.map((found) => `${found[1]}/${found[2]}`), slides.slice(1).map((_, at) => `${at + 2}/${total}`))
  assert.match(html, /<section class="slide slide-title dark"/)
  assert.match(html, /\.slide-title\.dark\{background:#1b5e20;color:#fff\}/)
  assert.doesNotMatch(html, /#0b5394/, 'the accent colour replaces the built-in blue')
  // The executive slides come after the Summary and before Discuss during Meeting.
  const kinds = [...new Set(slides.map((slide) => slide.kind))]
  assert.deepEqual(kinds, ['title', 'closure', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'discuss', 'reviewed', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'topics', 'tools', 'risks'])
  // Sortable headers: buttons with aria-sort on the header; the script sorts by data-value, else the text.
  assert.match(plain(html), /<th scope="col" aria-sort="none"><button type="button" class="sort" data-col="0">Epic<span class="arrow" aria-hidden="true"><\/span><\/button><\/th>/)
  const script = /<script>([\s\S]*)<\/script>/.exec(html)[1]
  for (const part of ["'aria-sort'", "'ascending'", "'descending'", 'data-value', 'data-goto']) assert.ok(script.includes(part), part)
  // Review completion links its Not reviewed number to the list.
  assert.match(slides.find((slide) => slide.kind === 'completion').body, /<button type="button" class="goto" data-goto="not-reviewed">4<\/button>/)
  assert.equal(await isMeetingHtml(html), true, 'a file of this version, whatever the colours')
  // Without the executive figures every new slide says why, never a number.
  const bare = slidesOf({ ...meetingOf(), exec: undefined })
  for (const kind of ['pi-trend', 'repeat', 'releases', 'hours', 'utilization', 'trends', 'long-running']) assert.match(bare.find((slide) => slide.kind === kind).body, /class="missing"><strong>—<\/strong> <span>Not worked out/, kind)
})

// PIR-108, PIR-109 (TC-PIR-112): the analytics slides got KPI cards and their chart beside their table — a layout change
// only. The figures of every table (body and totals rows, all "(n of N)" parts in order) and of the KPI cards that were
// there before are exactly those of the build before the change (recorded from it on this dataset).
const figuresOf = (slides, kind) => {
  const bodies = slides.filter((slide) => slide.kind === kind).map((slide) => plain(slide.body))
  const strip = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  const rows = bodies.flatMap((body) => [...body.matchAll(/<tr(?: class="[^"]*")?>([\s\S]*?)<\/tr>/g)].filter((row) => !/<th scope="col"/.test(row[1])).map((row) => [...row[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((cell) => strip(cell[1])).join(' | ')))
  const cards = bodies.flatMap((body) => [...body.matchAll(/<div class="tile"><dt>([\s\S]*?)<\/dt><dd><strong>([\s\S]*?)<\/strong>/g)].map((found) => `${found[1]}: ${found[2]}`))
  const values = bodies.flatMap((body) => [...body.matchAll(/<text[^>]*class="value(?: small)?">([^<]*)</g)].map((found) => found[1]))
  return { rows, cards, values }
}
const analytics = ['executive', 'completion', 'pi-trend', 'releases', 'hours', 'utilization', 'trends']
const before = {
  executive: {
    rows: ["Tools | #100 | 4 | 1 | 2 | 2", "Audits | #110 | 5 | 1 | 0 | 0", "All Epics |  | 9 | 2 | 2 | 2"],
    cards: ["Features in the PI: 9", "Closed in the PI: 2", "Carried forward: 2", "Ad-hoc Features covered: 2"],
    values: ["4", "5"],
  },
  completion: {
    rows: ["Tools | 4 | 3 | 75 % | 1", "Audits | 5 | 1 | 20 % | 4"],
    cards: ["Reviewed: 44.4 %", "Not reviewed: 5"],
    values: ["75 %", "20 %"],
  },
  "pi-trend": {
    rows: ["Features closed in the PI | 1 | 2 | ▲ 1 spike", "Carried forward | 1 | 2 | ▲ 1 spike 1 Discussion was not read: counted as not carried forward.", "Ad-hoc Features | 1 | 2 | ▲ 1 spike", "Actual hours | — | 300 h | No Time Writing data for Jun 2026, Jul 2026, Aug 2026."],
    cards: [],
    values: [],
  },
  releases: {
    // PIR-242…PIR-245 (changed 13 Dec 2026): Completed, Supported, the months and the breakdown; the total row.
    // STR-11 (changed 16 Dec 2026): the Stream cells show the names Digital Platform and Interoperability; the figures are unchanged.
    rows: ["Digital Platform | 2 | 0 | 1 / 0 | 1 / 0 | 0 / 0 | Release Classification: Major 1 · MLD 1", "Interoperability | — | — | — | — | — | — (No Release Details data: not fetched yet.)", "All streams | 2 | 0 | 1 / 0 | 1 / 0 | 0 / 0 | "],
    cards: ["Completed in the PI: 2", "Supported in the PI: 0", "Streams: 2"],
    values: ["2"],
  },
  hours: {
    rows: ["Tools | #100 | 240 h | 80 %", "Audits | #110 | 60 h | 20 %", "All Epics |  | 300 h | 100 %"],
    cards: ["Actual hours: 300 h", "Epics: 2"],
    values: ["240 h · 80 %", "60 h · 20 %"],
  },
  utilization: {
    rows: ["Sep 2026 | 60 h | 176 h | 34.1 %", "Oct 2026 | 60 h | 176 h | 34.1 %", "Nov 2026 | 180 h | 336 h | 53.6 %"],
    cards: ["Team utilization: 43.6 %", "People: 2"],
    values: ["34.1 %", "34.1 %", "53.6 %"],
  },
  trends: {
    rows: ["Nov 2026 | 180 h | Tools 160 h, Audits 20 h", "Sprint 2 | 1 | Tools 1"],
    cards: [],
    values: ["Peak 180 h", "Peak 1", "Peak 1"],
  },
}
test('PIR-108, PIR-109: the analytics figures are those of before — every table row and every earlier KPI card unchanged; the new KPI cards are the slide’s own numbers (TC-PIR-112)', async () => {
  const slides = meetingSlides(meetingOf())
  const now = Object.fromEntries(analytics.map((kind) => [kind, figuresOf(slides, kind)]))
  for (const kind of analytics) {
    assert.deepEqual(now[kind].rows, before[kind].rows, `${kind}: the table figures`)
    for (const card of before[kind].cards) assert.ok(now[kind].cards.includes(card), `${kind}: ${card}`)
    // The values at the bars' ends; Releases now also draws the stream without data ("—", no bar) beside its table row.
    assert.deepEqual(kind === 'releases' ? now[kind].values.filter((value) => value !== '—') : now[kind].values, before[kind].values, `${kind}: the chart values`)
  }
  // The new KPI cards are the slide's own numbers: PI-over-PI the current PI's column, Trends the rule's average and peak.
  assert.deepEqual(now['pi-trend'].cards, ['Features closed in the PI: 2', 'Carried forward: 2', 'Ad-hoc Features: 2', 'Actual hours: 300 h'])
  assert.deepEqual(now['pi-trend'].rows.map((row) => row.split(' | ')[2]), now['pi-trend'].cards.map((card) => card.split(': ')[1]))
  const trend = slides.find((slide) => slide.kind === 'trends')
  assert.match(plain(trend.body), /average 100 h; spike above 150 h\)\. Peak: Nov 2026, 180 h\./)
  assert.deepEqual(now.trends.cards.slice(0, 3), ['Average: 100 h', 'Peak: 180 h', 'Spikes: 1'])
  // Every analytics slide: KPI cards first, then the chart left of the table (side by side); no chart frame.
  for (const kind of ['executive', 'completion', 'hours', 'utilization', 'trends']) {
    const body = plain(slides.find((slide) => slide.kind === kind).body)
    assert.match(body, /^<dl class="tiles n\d">/, kind)
    assert.match(body, /<div class="side-by-side"><div class="side-chart"><figure class="chart"><svg[^>]*width="580"[\s\S]*<\/figure><\/div><div class="side-table">(?:<table class="t|<p class="muted)/, kind)
  }
  // PIR-245 layout exception: the releases table (up to 9 columns) does not fit at half width — the chart above it.
  assert.match(plain(slides.find((slide) => slide.kind === 'releases').body), /^<dl class="tiles n3">[\s\S]*<\/dl>\n<figure class="chart"><svg[^>]*width="1184"[\s\S]*<\/figure>\n<table class="t sortable"/)
  assert.match(plain(slides.find((slide) => slide.kind === 'pi-trend').body), /^<dl class="tiles n4">[\s\S]*<\/dl>\n<table class="t"/)
  for (const [kind, axis] of [['executive', 'Number of Features'], ['completion', 'Features reviewed (%)'], ['releases', 'Completed releases'], ['hours', 'Actual hours'], ['utilization', 'Utilization (%)']]) assert.ok(slides.find((slide) => slide.kind === kind).body.includes(`class="label">${axis}</text>`), `${kind}: the axis name`)
  assert.doesNotMatch(slides.map((slide) => slide.body).join(''), /chart-frame/)
})

test('PIR-58 (changed 30 Nov 2026, PM-53): Edit groups… and Edit meeting presentation… saved meanwhile both survive — the meeting settings merge key by key, the later save where both changed one key (TC-PIR-210)', () => {
  const defaults = defaultMeetingSettings(), pls = { name: 'Platform Services', short: 'PLS', epics: [100] }
  const setup = (meeting) => serializePiFormSetup({ ...builtInFormSetup(), meeting: { ...defaults, ...meeting } })
  const base = setup({ footer: 'Old footer' })
  const groups = setup({ footer: 'Old footer', teams: [pls] })                       // Edit teams…
  const presentation = setup({ footer: 'New footer', accent: '#1b5e20' })           // Edit meeting presentation…
  for (const mineLater of [true, false]) {
    const merged = parsePiFormSetup(mergePiFormText(base, groups, presentation, mineLater)).meeting
    assert.deepEqual([merged.teams, merged.footer, merged.accent], [[pls], 'New footer', '#1b5e20'], `both changes kept (mine later: ${mineLater})`)
  }
  // Both changed the same key: the later save's value; a key back to its default on one side is taken from that side.
  const other = setup({ footer: 'Their footer' })
  assert.equal(parsePiFormSetup(mergePiFormText(base, presentation, other, true)).meeting.footer, 'New footer')
  assert.equal(parsePiFormSetup(mergePiFormText(base, presentation, other, false)).meeting.footer, 'Their footer')
  assert.equal(parsePiFormSetup(mergePiFormText(base, base, setup({}), true)).meeting?.footer ?? '', '')
  // The helper itself: nothing on both sides stays nothing.
  assert.equal(mergeMeetingSettings(undefined, undefined, undefined, true), undefined)
  assert.deepEqual(mergeMeetingSettings(undefined, { ...defaults, teams: [pls] }, { ...defaults, agenda: 'Teams of PI {PI}' }, true), { ...defaults, teams: [pls], agenda: 'Teams of PI {PI}' })
})

test('PIR-58 (changed 30 Nov 2026, PM-59): one value of the meeting settings that cannot be used takes its default with a note — the file and its review form are never refused (TC-PIR-211)', () => {
  const defaults = defaultMeetingSettings()
  const text = serializePiFormSetup({ ...builtInFormSetup(), reviewStart: '2026-09-21', meeting: { ...defaults, footer: 'Confidential · PI {PI}' } })
  const hand = JSON.parse(text)
  Object.assign(hand.meeting, { accent: '#ffff00', title: 7, epicOrder: 'size', titleTheme: 'grey', streams: 'DP', longRunningMonthsDefault: 'six', team: 'A{B}', orgName: 'x'.repeat(81) })
  const read = parsePiFormSetup(JSON.stringify(hand))
  assert.equal(read.fields.length, builtInFormSetup().fields.length, 'the review form is kept')
  assert.equal(read.reviewStart, '2026-09-21')
  const meeting = read.meeting
  assert.equal(meeting.footer, 'Confidential · PI {PI}', 'a good value is kept')
  for (const key of ['accent', 'title', 'epicOrder', 'titleTheme', 'streams', 'longRunningMonthsDefault', 'team', 'orgName']) assert.deepEqual(meeting[key], defaults[key], key)
  assert.equal(meeting.fieldNotes.length, 8)
  assert.ok(meeting.fieldNotes.every((note) => /— (the default is used|none is used)\.$/.test(note)), meeting.fieldNotes.join(' | '))
  assert.match(fieldNotesNote(meeting.fieldNotes), /^Not all of the Meeting presentation settings saved in Git can be used: .* Save the meeting presentation to write the values shown\.$/)
  // Not an object: the defaults, with a note. The notes are never written and a save writes the values shown.
  assert.match(parseMeetingSettings('dark').fieldNotes[0], /meeting is not an object — the defaults are used/)
  assert.doesNotMatch(serializePiFormSetup(read), /fieldNotes/)
  const { fieldNotes: _notes, ...shown } = meeting
  assert.ok(meetingSettingsChanges(meeting, shown).includes('values that could not be used'))
  assert.equal(sameMeetingSettings(meeting, shown), false)
  // PIR-100 (PM-25): the default discussion colours' contrast with the slide text, as the requirement states.
  assert.deepEqual([contrastRatio(defaultLearningsColour, deckText), contrastRatio(defaultStrugglesColour, deckText)], [13.91, 13.69])
})

test('PIR-85 (changed 30 Nov 2026, PM-18): ticking a release-based stream keeps the saved ones — also one no longer in the list or written in another case; unticking removes only that one (TC-PIR-212)', () => {
  const saved = ['Retired stream', 'dp']
  assert.deepEqual(tickStream(saved, 'CP', true), ['Retired stream', 'dp', 'CP'])
  assert.deepEqual(tickStream(saved, 'DP', true), ['Retired stream', 'dp'], 'already ticked (letter case ignored): not added twice')
  assert.deepEqual(tickStream(saved, 'DP', false), ['Retired stream'])
  assert.deepEqual(tickStream([], 'IOCC', true), ['IOCC'])
})

test('PIR-200: saved Meeting presentation settings are written in full, so a default changed later does not change the deck; two saves meanwhile still merge key by key (TC-PIR-275)', () => {
  const defaults = defaultMeetingSettings()
  // A team that changed only the accent: every other value is in the file too.
  const file = JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), meeting: { ...defaults, accent: '#1b5e20' } }))
  assert.equal(file.schema, 2)
  assert.deepEqual([file.meeting.accent, file.meeting.footer, file.meeting.title, file.meeting.titleTheme, file.meeting.epicOrder, file.meeting.longRunningMonthsDefault], ['#1b5e20', defaults.footer, defaults.title, defaults.titleTheme, defaults.epicOrder, defaults.longRunningMonthsDefault])
  // A later version with another default footer reads the stored one, not its own default.
  assert.equal(parseMeetingSettings({ ...file.meeting }).footer, defaults.footer)
  assert.equal(parseMeetingSettings({ ...file.meeting, footer: 'Stored footer' }).footer, 'Stored footer')
  // A file of an older version (only what differed) still loads, and is written in full at its next save.
  const older = parseMeetingSettings({ accent: '#1b5e20' })
  // PIR-203: such a file names no hidden kinds, so it hides none — not the new default (Sections per person).
  assert.deepEqual(serializeMeetingSettings(older), { ...file.meeting, slideOrder: completeOrder(legacySlideOrder), hiddenSlides: [] })
  assert.deepEqual(file.meeting.hiddenSlides, [...defaultHiddenSlides])
  // A setup whose Meeting presentation was never saved has no meeting settings and stays schema 1.
  assert.equal(JSON.parse(serializePiFormSetup(builtInFormSetup())).meeting, undefined)
  // Merge: the base has no meeting settings; one side changes the footer, the other the accent — both survive.
  const setup = (meeting) => serializePiFormSetup({ ...builtInFormSetup(), ...(meeting ? { meeting: { ...defaults, ...meeting } } : {}) })
  for (const mineLater of [true, false]) {
    const merged = parsePiFormSetup(mergePiFormText(setup(), setup({ footer: 'Team footer' }), setup({ accent: '#1b5e20' }), mineLater)).meeting
    assert.deepEqual([merged.footer, merged.accent], ['Team footer', '#1b5e20'], `mine later: ${mineLater}`)
  }
})

// PIR-206 (TC-PIR-283): Repeat carry-overs lists a Feature of the PI carried forward in at least N PIs in a row (N: the
// Meeting presentation setting, 2…8, default 2) OR long-running by PIR-85's rule (every Feature of the PI), each once.
test('PIR-206: Repeat carry-overs — at least N PIs in a row OR long-running, each Feature once; N 2…8, default 2 (TC-PIR-283)', () => {
  // The setting: default 2, bounds 2 and 8, read tolerantly, written (PIR-200), a change named.
  assert.deepEqual([defaultRepeatCarryPis, minRepeatCarryPis, maxRepeatCarryPis], [2, 2, 8])
  assert.equal(defaultMeetingSettings().repeatCarryPis, 2)
  assert.equal(parseMeetingSettings({}).repeatCarryPis, 2, 'a file without it: the default')
  assert.equal(parseMeetingSettings({ repeatCarryPis: 8 }).repeatCarryPis, 8)
  for (const bad of [1, 9, 2.5, '3']) {
    const read = parseMeetingSettings({ repeatCarryPis: bad })
    assert.equal(read.repeatCarryPis, 2, String(bad))
    assert.match(read.fieldNotes.join(' '), /Repeat carry-overs, at least \(PIs in a row\): a whole number from 2 to 8/)
  }
  assert.equal(serializeMeetingSettings(defaultMeetingSettings()).repeatCarryPis, 2)
  assert.deepEqual(meetingSettingsChanges(defaultMeetingSettings(), { ...defaultMeetingSettings(), repeatCarryPis: 3 }), ['repeat carry-overs'])
  assert.equal(repeatCarryPisOf(undefined), 2, 'a meeting built before PIR-206')
  assert.equal(repeatCarryPisOf({}), 2)
  // The long-running rule of PIR-85 on the PI's Features: today 2026-11-26, Tools default 6 months, Audits its own 3.
  const f = (id, epicId, createdDate, extra = {}) => ({ id, title: `Feature ${id}`, epic: epicId === 100 ? 'Tools' : 'Audits', epicId, state: 'Active', createdDate, status: 'none', ...extra })
  const inPi = [f(501, 100, '2026-05-26T08:00:00Z'), f(502, 100, '2026-05-25T08:00:00Z'), f(503, 110, '2026-08-25T08:00:00Z'), f(504, 110, '2026-08-26T08:00:00Z'),
    f(505, 100, '2025-01-01', { state: 'Closed' }), f(506, 100, '2025-01-01', { state: 'Removed' }), f(507, 100, '2025-01-01', { state: 'done' }), f(508, 100, undefined), f(509, undefined, '2026-05-01', { epic: '' })]
  const long = longRunningInPi(inPi, settings, today)
  assert.deepEqual(long.map((row) => [row.id, row.threshold]), [[509, 6], [502, 6], [503, 3]], 'exactly N months is not long-running, one day more is; Closed / Done / Removed and no Created Date are not; no Epic: the default')
  assert.equal(long[0].epic, 'No Epic')
  // The selection: N = 2 (default) and N = 3, listed once, why listed.
  const exec = { streaks: [{ id: 601, title: 'Two', epic: 'Tools', pis: ['PI 26.4', 'PI 26.3'] }, { id: 602, title: 'Three', epic: 'Tools', pis: ['PI 26.4', 'PI 26.3', 'PI 26.2'] }, { id: 503, title: 'Both', epic: 'Audits', epicId: 110, pis: ['PI 26.4', 'PI 26.3'] }], longInPi: long }
  const ids = (n) => repeatRows(exec, { repeatCarryPis: n }).map((row) => [row.id, row.carried, Boolean(row.long)])
  assert.deepEqual(ids(2), [[602, true, false], [503, true, true], [601, true, false], [509, false, true], [502, false, true]], 'most PIs in a row first, then the oldest; 503 once')
  assert.deepEqual(ids(3), [[602, true, false], [509, false, true], [502, false, true], [503, false, true]], 'N = 3: two PIs in a row is not enough; 503 stays for long-running')
  assert.deepEqual(ids(undefined), ids(2))
  // A meeting built before PIR-206 (no longInPi): only the carry-overs, as before.
  assert.deepEqual(repeatRows({ streaks: exec.streaks }, undefined).map((row) => row.id), [602, 503, 601])
  // The slide: the warning and the None sentences follow N; why listed in its columns; sortable.
  const built = execOf()
  const at3 = slidesOf(meetingOf({ settings: { ...settings, repeatCarryPis: 3 }, exec: built })).find((slide) => slide.kind === 'repeat').body
  assert.match(at3, /Risk: these Features were carried forward \(Move to next PI = Yes, or moved to a later PI in Azure DevOps\) in 3 or more PIs in a row, or long-running \(not finished and created more than N months ago, N per Epic, set in PI setup\)\./)
  assert.doesNotMatch(at3, /data-value="204">204</, '204: two PIs in a row, below 3')
  assert.match(at3, /<td class="num" data-value="208">208<\/td><td>Feature 208<\/td><td>Audits<\/td><td>Rita Gomez<\/td><td>Long-running<\/td><td class="num" data-value="0">—<\/td><td>—<\/td><td>2026-08-01<\/td><td class="num" data-value="117">3\.8 · 3 months<\/td>/)
  assert.match(at3, /<table class="t sortable" aria-label="Repeat carry-overs">/)
  const at2 = slidesOf(meetingOf({ exec: built })).find((slide) => slide.kind === 'repeat').body
  assert.match(at2, /<td class="num" data-value="204">204<\/td><td>Feature 204<\/td><td>Tools<\/td><td>Rita Gomez<\/td><td>Carry-overs<\/td><td class="num" data-value="2">2<\/td><td>PI 26\.3 → PI 26\.4<\/td><td>—<\/td><td class="num" data-value="-1">—<\/td>/)
  assert.match(at2, /in 2 or more PIs in a row, or long-running/)
  const none = slidesOf(meetingOf({ exec: { ...built, streaks: [], longInPi: [] } })).find((slide) => slide.kind === 'repeat').body
  assert.match(none, /None: no Feature of the PI was carried forward in 2 or more PIs in a row, and none is long-running\./)
  const first = slidesOf(meetingOf({ exec: { ...built, streaks: [], longInPi: [], streakWhy: 'No earlier PI is known, so a carry-over cannot repeat yet.' } })).find((slide) => slide.kind === 'repeat').body
  assert.match(first, /None: no Feature of the PI was carried forward in 2 or more PIs in a row, and none is long-running\. No earlier PI is known/)
  // A meeting built before PIR-206 with no earlier PI: "—" with the reason, as before.
  const older = slidesOf(meetingOf({ exec: { ...built, streaks: [], longInPi: undefined, streakWhy: 'No earlier PI is known, so a carry-over cannot repeat yet.' } })).find((slide) => slide.kind === 'repeat').body
  assert.match(older, /No earlier PI is known, so a carry-over cannot repeat yet\./)
  assert.doesNotMatch(older, /None:/)
})

// PIR-207 (TC-PIR-284): Repeat carry-overs and Long-running Features show the Feature's Assigned To (display name only,
// never the e-mail) instead of the Product Owner — always; the other per-Epic slides keep the Product Owner column.
test('PIR-207: the risk slides show Assigned To (display name only; an e-mail or none "—"; an older meeting without it "—") instead of the Product Owner (TC-PIR-284)', () => {
  const people = { 204: 'Ken Ito <ken.ito@example.com>', 300: 'ken.ito@example.com' }
  const own = features.map((entry) => entry.id in people ? { ...entry, assignedTo: people[entry.id] } : entry.id === 208 ? { ...entry, assignedTo: '' } : entry)
  const world = items.map((item) => item.id in people ? { ...item, assignedTo: people[item.id] } : item)
  const exec = execOf({ features: own, items: world })
  assert.deepEqual(exec.streaks.map((entry) => [entry.id, entry.assignedTo]), [[204, 'Ken Ito']], 'the display name only is kept')
  assert.equal(exec.long.rows.find((row) => row.id === 300).assignedTo, undefined, 'only an e-mail: nothing kept')
  assert.equal(exec.longInPi.find((row) => row.id === 208).assignedTo, undefined, 'none')
  const owners = { 100: 'Pat Lee', 110: 'Sam Roe' }
  const slides = slidesOf(meetingOf({ features: own, exec, owners }))
  const repeat = slides.find((slide) => slide.kind === 'repeat').body, longBody = slides.find((slide) => slide.kind === 'long-running').body
  for (const body of [repeat, longBody]) {
    assert.match(body, />Assigned To</)
    assert.doesNotMatch(body, /Product Owner|Pat Lee|Sam Roe/, 'no Product Owner column on the risk slides')
    assert.doesNotMatch(body, /example\.com|\[email\]/, 'never an e-mail')
  }
  assert.match(repeat, /<td>Feature 204<\/td><td>Tools<\/td><td>Ken Ito<\/td>/)
  assert.match(repeat, /<td>Feature 208<\/td><td>Audits<\/td><td>—<\/td>/)
  assert.match(longBody, /<td>Feature 300<\/td><td>Tools<\/td><td>—<\/td><td>Active<\/td>/)
  assert.match(slides.find((slide) => slide.kind === 'executive').body, /Product Owner/, 'the other slides keep the Product Owner column')
  // Without Product Owners the column is still shown.
  assert.match(slidesOf(meetingOf({ exec })).find((slide) => slide.kind === 'long-running').body, />Assigned To</)
  // A meeting built before PIR-207 (no assignedTo stored): "—".
  const without = (entry) => { const copy = { ...entry }; delete copy.assignedTo; return copy }
  const before = { ...exec, streaks: exec.streaks.map(without), longInPi: undefined, long: { ...exec.long, rows: exec.long.rows.map(without) } }
  const old = slidesOf(meetingOf({ exec: before }))
  assert.match(old.find((slide) => slide.kind === 'repeat').body, /<td>Feature 204<\/td><td>Tools<\/td><td>—<\/td><td>Carry-overs<\/td>/)
  assert.match(old.find((slide) => slide.kind === 'long-running').body, /<td>Feature 301<\/td><td>Audits<\/td><td>—<\/td>/)
})
