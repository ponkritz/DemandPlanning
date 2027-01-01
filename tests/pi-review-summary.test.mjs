import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { closedInPi, daysToMeeting, featureClassOf, filterSummaryRows, meetingText, percentOf, piReviewSummaryOf, summaryClassOf, summaryTotalsOf } from '../src/piReviewSummary.ts'
import { pendingReviewsOf, reviewStatusOf } from '../src/piReviewReminder.ts'
import { reviewPeriodOf } from '../src/piReviewPost.ts'
import { builtinDashboardId, builtinInsightsReason, builtinPages, builtinSource, piReviewSummaryDataset } from '../src/builtinInsights.ts'
import { parseDashboard, serializeDashboard } from '../src/dashboardPages.ts'

// PIR-223…PIR-226: PI Review → Summary — one row per person of the chosen PI, the classes of the shared rule
// (reviewStatusOf: the assignee's own review headed "Feature Review for <PI>"), the totals, the meeting days, the chart
// rows and the chart file. Synthetic data only.
const pi = 'Q\\PI 26.4'
const feature = (id, assignedTo, email) => ({ id, key: `org/q/${id}`, title: `Feature ${id}`, workItemType: 'Feature', state: 'Active', assignedTo, ...(email ? { assignedToEmail: email } : {}), iterationPath: pi, areaPath: 'Q', organization: 'org', project: 'q' })
const review = (id, forPi, author, { date = '2026-12-01T10:00:00Z', move = 'No', updated } = {}) => ({ id, date, author, ...(updated ? { updated } : {}), text: `Feature Review for ${forPi}\nLearnings:\n- calibrate first\nStruggles:\n- None\nMove to next PI: ${move}` })
const done = (comments) => ({ state: 'done', comments, capped: false, readAt: '2026-12-09T08:00:00Z' })
const now = Date.parse('2026-12-09T09:00:00Z')
const summary = (features, entries, stored = {}) => piReviewSummaryOf({ features, pi, setup: builtInFormSetup(), now, entryOf: (item) => entries[item.id], storedOf: (item) => stored[item.id] })
const pick = (row) => ({ person: row.person, features: row.features, reviewed: row.reviewed, pending: row.pending, notRead: row.notRead, percent: row.percent, moves: row.moves, lastReview: row.lastReview })

test('PIR-223, PIR-224: one row per person by the shared rule — Reviewed, Pending (none or another PI), Not read; the totals (TC-PIR-310)', () => {
  const features = [
    feature(201, 'Rita Gomez', 'rita.gomez@example.com'), feature(202, 'rita gomez '), feature(203, 'Rita Gomez'), feature(204, 'Rita Gomez'),
    feature(301, 'Ben Okafor'), feature(302, 'Ben Okafor'),
    feature(401, 'Ana Costa'),
  ]
  const entries = {
    201: done([review(11, 'PI 26.4', 'Rita Gomez', { move: 'Yes - waiting for vendor' })]),
    // A review by someone else is no review of Rita's (PIR-216's rule), even headed for the PI.
    202: done([review(12, 'PI 26.4', 'Ben Okafor')]),
    // Only a review for another PI: Pending (PIR-49).
    203: done([review(13, 'PI 26.3', 'Rita Gomez')]),
    204: undefined,
    301: done([review(21, 'PI 26.4', 'Ben Okafor', { date: '2026-12-03T08:00:00Z', move: 'Partly' })]),
    302: done([review(22, 'PI 26.4', 'Ben Okafor', { date: '2026-11-20T08:00:00Z', updated: '2026-12-05T12:00:00Z', move: 'Yes' })]),
    401: { state: 'error', error: 'The service is busy.' },
  }
  const { rows, totals } = summary(features, entries)
  assert.deepEqual(rows.map(pick), [
    { person: 'Ana Costa', features: 1, reviewed: 0, pending: 0, notRead: 1, percent: null, moves: 0, lastReview: '' },
    { person: 'Ben Okafor', features: 2, reviewed: 2, pending: 0, notRead: 0, percent: 100, moves: 1, lastReview: '2026-12-05T12:00:00Z' },
    { person: 'Rita Gomez', features: 4, reviewed: 1, pending: 2, notRead: 1, percent: null, moves: 1, lastReview: '2026-12-01T10:00:00Z' },
  ], 'sorted by name; "rita gomez " is Rita Gomez; Partly is not Yes; the updated date is shown (PIR-38)')
  assert.deepEqual(totals, { features: 7, reviewed: 3, pending: 2, notRead: 2, percent: null, people: 3, peoplePending: 1 })
  // The same classes as the reminder's count (pendingReviewsOf) for Rita once all is read.
  const period = reviewPeriodOf(pi)
  const states = [201, 202, 203].map((id) => reviewStatusOf(entries[id], 'Rita Gomez', period, builtInFormSetup(), now).state)
  const read = summary(features.slice(0, 3), entries)
  assert.deepEqual(pendingReviewsOf(states), { known: true, pending: read.rows[0].pending, total: read.rows[0].features })
  assert.equal(read.rows[0].percent, 33)
  // The PI review store fills a status until the Discussion is read (DSC-08), as on the page.
  assert.equal(summary([feature(204, 'Rita Gomez')], {}, { 204: [review(14, 'PI 26.4', 'Rita Gomez')] }).rows[0].reviewed, 1)
  // The classes.
  assert.deepEqual(['reviewed', 'none', 'other', 'unread', 'loading', 'error'].map(summaryClassOf), ['reviewed', 'pending', 'pending', 'notRead', 'notRead', 'notRead'])
})

test('PIR-223: edge cases — no Features, nobody assigned, all reviewed, a read still running (TC-PIR-311)', () => {
  // No Features: no rows, nothing worked out.
  assert.deepEqual(summary([], {}), { rows: [], totals: { features: 0, reviewed: 0, pending: 0, notRead: 0, percent: null, people: 0, peoplePending: 0 } })
  // Nobody assigned: one Unassigned row, last; its Features are no one's own review, so Pending; not counted as a person.
  const loose = summary([feature(501, ''), feature(502, '  '), feature(503, 'Zoe Example')], { 501: done([review(31, 'PI 26.4', 'Ben Okafor')]), 502: done([]), 503: done([review(32, 'PI 26.4', 'Zoe Example')]) })
  assert.deepEqual(loose.rows.map((row) => [row.key, row.person, row.features, row.reviewed, row.pending]), [['zoe example', 'Zoe Example', 1, 1, 0], ['', 'Unassigned', 2, 0, 2]])
  assert.deepEqual([loose.totals.people, loose.totals.peoplePending, loose.totals.percent], [1, 0, 33])
  // All reviewed: 100 %, nobody pending.
  const all = summary([feature(601, 'Ana Costa'), feature(602, 'Ben Okafor')], { 601: done([review(41, 'PI 26.4', 'Ana Costa')]), 602: done([review(42, 'PI 26.4', 'Ben Okafor')]) })
  assert.deepEqual([all.totals.reviewed, all.totals.pending, all.totals.percent, all.totals.peoplePending], [2, 0, 100, 0])
  assert.ok(all.rows.every((row) => row.percent === 100))
  // A read still running: Not read, no share.
  const reading = summary([feature(701, 'Ana Costa')], { 701: { state: 'loading', since: now - 1000 } })
  assert.deepEqual([reading.rows[0].notRead, reading.rows[0].percent], [1, null])
  // The share: whole per cent, none without Features or while one is not read.
  assert.deepEqual([percentOf(1, 3, 0), percentOf(2, 3, 0), percentOf(0, 0, 0), percentOf(1, 2, 1)], [33, 67, null, null])
})

test('PIR-224: the days to the PI Review meeting (TC-PIR-312)', () => {
  assert.equal(daysToMeeting('2026-12-10', '2026-12-23'), 13)
  assert.equal(daysToMeeting('2026-12-23', '2026-12-23'), 0)
  assert.equal(daysToMeeting('2026-12-24', '2026-12-23'), -1)
  assert.equal(daysToMeeting('2026-12-10', undefined), null)
  assert.deepEqual([13, 0, -1, null].map(meetingText), ['13', 'Today', 'Held', 'Not set'])
})

test('PIR-225: the Summary rows as a chart source, its builders and its file — the chart settings only (TC-PIR-313)', () => {
  const dataset = piReviewSummaryDataset([
    { person: 'Ana Costa', features: 2, reviewed: 1, pending: 1, notRead: 0, percent: 50, moves: 1, lastReview: '2026-12-05T12:00:00Z' },
    { person: 'Unassigned', features: 1, reviewed: 0, pending: 0, notRead: 1, percent: null, moves: 0, lastReview: '' },
  ], 'PI 26.4')
  assert.equal(dataset.key, 'builtin:pireviewsummary')
  assert.deepEqual(dataset.page.columns.map((column) => column.name), ['Person', 'Features', 'Reviewed', 'Pending', 'Not read', 'Complete (%)', 'Moves to next PI (Yes)', 'Last review', 'Features closed in the PI'])
  assert.deepEqual(dataset.page.rows[0].cells, { person: 'Ana Costa', features: '2', reviewed: '1', pending: '1', notRead: '0', percent: '50', moves: '1', lastReview: '2026-12-05', closed: '' })
  assert.equal(dataset.page.rows[1].cells.percent, '', 'no share while not read')
  assert.equal(builtinPages.pireviewsummary, 'PI Review summary')
  assert.equal(builtinDashboardId('pireviewsummary'), 'builtin-pireviewsummary')
  // The builders: as every built-in page's (PGB-39) — the Tool Owner and "Build On-Demand Dashboards", fail closed.
  const viewer = (extra = {}) => ({ readOnly: false, viewingAs: '', manager: false, can: () => false, ...extra })
  const git = { connected: true, readOnly: false, isSample: false }
  assert.equal(builtinInsightsReason(viewer({ manager: true }), git, 'pireviewsummary'), '')
  assert.equal(builtinInsightsReason(viewer({ can: (action) => action === 'dashboards.build' }), git, 'pireviewsummary'), '')
  assert.match(builtinInsightsReason(viewer(), git, 'pireviewsummary'), /Only the Tool Owner .* PI Review summary/)
  assert.match(builtinInsightsReason(viewer({ manager: true, viewingAs: 'x' }), git, 'pireviewsummary'), /View as/)
  // The file keeps a block over the source; it holds the settings only, never a name or a figure.
  const file = { schema: 1, kind: 'dashboard', id: 'builtin-pireviewsummary', tabs: [], filters: [], blocks: [{ id: 'b1', title: 'Pending by person', type: 'bar', source: builtinSource('pireviewsummary'), category: 'person', measure: 'sum', value: 'pending', sort: 'value', filters: [], period: '', tab: '', options: { grid: { x: 0, y: 0, w: 6, h: 8 } } }] }
  const parsed = parseDashboard(JSON.stringify(file), 'builtin-pireviewsummary')
  assert.deepEqual(parsed.dropped, [])
  const text = serializeDashboard(parsed.dashboard)
  assert.doesNotMatch(text, /Ana Costa|Unassigned/)
})

test('PIR-223, PIR-226: the Summary is a tab of PI Review, its counts from the shared rule, read only (TC-PIR-314)', () => {
  const page = readFileSync(new URL('../src/pages/PiReviewPage.tsx', import.meta.url), 'utf8')
  const tab = readFileSync(new URL('../src/pages/PiReviewSummary.tsx', import.meta.url), 'utf8')
  const pure = readFileSync(new URL('../src/piReviewSummary.ts', import.meta.url), 'utf8')
  // SectionTabs (UI-STANDARDS §7), Features first, the Summary loaded when opened.
  assert.match(page, /<SectionTabs [^>]*label="PI Review sections"[^]*key: 'features', label: 'Features'[^]*key: 'summary', label: 'Summary'/)
  assert.match(page, /lazy\(\(\) => import\('\.\/PiReviewSummary'\)/)
  // One rule: reviewStatusOf; no review logic of its own, no write.
  assert.match(pure, /reviewStatusOf\(/)
  assert.doesNotMatch(pure + tab, /latestReviewFor|myReviewOf|reviewSplit\(|writeTextFile|updateAzureWorkItem|postReview|runInBackground/)
  // The building blocks: Metrics / Metric, DataTable in TablePanel, the Insights of PGB-39.
  for (const block of ['<Metrics>', '<Metric ', '<TablePanel', '<DataTable', '<BuiltinInsights page="pireviewsummary"']) assert.ok(tab.includes(block), block)
})

test('TC-PIR-344: the Features tab’s Review filter classes each Feature by the Summary’s rule (PIR-249)', () => {
  const features = [feature(501, 'Rita Gomez'), feature(502, 'Rita Gomez'), feature(503, 'Rita Gomez'), feature(504, ''), feature(505, 'Ben Okafor'), feature(506, 'Ben Okafor'), feature(507, 'Ben Okafor')]
  const entries = {
    501: done([review(31, 'PI 26.4', 'Rita Gomez')]),
    // Reviewed only by someone else, even headed for the PI: Not reviewed.
    502: done([review(32, 'PI 26.4', 'Ben Okafor')]),
    // Only a review for another PI: Not reviewed.
    503: done([review(33, 'PI 26.3', 'Rita Gomez')]),
    // Nobody assigned: no one's own review, Not reviewed.
    504: done([review(34, 'PI 26.4', 'Ben Okafor')]),
    505: undefined,
    506: { state: 'loading' },
    507: { state: 'error', error: 'The service is busy.' },
  }
  const context = { pi, setup: builtInFormSetup(), now, entryOf: (item) => entries[item.id] }
  assert.deepEqual(features.map((item) => featureClassOf(item, context)), ['reviewed', 'pending', 'pending', 'pending', 'notRead', 'notRead', 'notRead'])
  // The store fills a status until the Discussion is read (DSC-08), as on the page.
  assert.equal(featureClassOf(feature(505, 'Ben Okafor'), { ...context, storedOf: () => [review(35, 'PI 26.4', 'Ben Okafor')] }), 'reviewed')
  // The same class as the Summary counts for every Feature.
  const { totals } = summary(features, entries)
  const classes = features.map((item) => featureClassOf(item, context))
  assert.deepEqual({ reviewed: totals.reviewed, pending: totals.pending, notRead: totals.notRead }, { reviewed: classes.filter((c) => c === 'reviewed').length, pending: classes.filter((c) => c === 'pending').length, notRead: classes.filter((c) => c === 'notRead').length })
})

test('TC-PIR-345: the Summary filters by Person and Review; the totals are those of the people shown (PIR-250)', () => {
  const features = [feature(601, 'Ana Costa'), feature(602, 'Ben Okafor'), feature(603, 'Ben Okafor'), feature(604, 'Rita Gomez'), feature(605, 'Rita Gomez'), feature(606, '')]
  const entries = {
    601: undefined,
    602: done([review(41, 'PI 26.4', 'Ben Okafor', { move: 'Yes' })]), 603: done([review(42, 'PI 26.4', 'Ben Okafor')]),
    604: done([review(43, 'PI 26.4', 'Rita Gomez')]), 605: done([]),
    606: done([]),
  }
  const { rows, totals } = summary(features, entries)
  const keys = (list) => list.map((row) => row.key)
  assert.deepEqual(keys(rows), ['ana costa', 'ben okafor', 'rita gomez', ''])
  // Nothing chosen: All.
  assert.deepEqual(keys(filterSummaryRows(rows, { people: [], review: [] })), keys(rows))
  // Person by row key; Unassigned is ''.
  assert.deepEqual(keys(filterSummaryRows(rows, { people: ['rita gomez', ''], review: [] })), ['rita gomez', ''])
  // Reviewed: 100 % only.
  assert.deepEqual(keys(filterSummaryRows(rows, { people: [], review: ['reviewed'] })), ['ben okafor'])
  // Not reviewed: a Pending or a Not read Feature, and Unassigned (always Pending).
  assert.deepEqual(keys(filterSummaryRows(rows, { people: [], review: ['notReviewed'] })), ['ana costa', 'rita gomez', ''])
  // Both filters together.
  assert.deepEqual(keys(filterSummaryRows(rows, { people: ['ben okafor', 'rita gomez'], review: ['notReviewed'] })), ['rita gomez'])
  // Empty result.
  assert.deepEqual(filterSummaryRows(rows, { people: ['ben okafor'], review: ['notReviewed'] }), [])
  assert.deepEqual(summaryTotalsOf([]), { features: 0, reviewed: 0, pending: 0, notRead: 0, percent: null, people: 0, peoplePending: 0 })
  // The totals of all rows are the Summary's; those of the people shown follow the filter.
  assert.deepEqual(summaryTotalsOf(rows), totals)
  assert.deepEqual(summaryTotalsOf(filterSummaryRows(rows, { people: [], review: ['reviewed'] })), { features: 2, reviewed: 2, pending: 0, notRead: 0, percent: 100, people: 1, peoplePending: 0 })
  // A shown row with a Not read Feature: the percent is not worked out; peoplePending counts named people only.
  assert.deepEqual(summaryTotalsOf(filterSummaryRows(rows, { people: [], review: ['notReviewed'] })), { features: 4, reviewed: 1, pending: 2, notRead: 1, percent: null, people: 2, peoplePending: 1 })
  assert.deepEqual(summaryTotalsOf(filterSummaryRows(rows, { people: ['rita gomez', ''], review: [] })), { features: 3, reviewed: 1, pending: 2, notRead: 0, percent: 33, people: 1, peoplePending: 1 })
})

test('TC-PIS-27: Features closed in the PI per person — a Feature assigned to the person, its Closed Date on a day of the PI; none without the PI’s dates (PIS-19)', () => {
  const span = { start: '2026-09-21', end: '2026-12-20' }
  const closed = (id, assignedTo, closedDate, type = 'Feature') => ({ ...feature(id, assignedTo), state: 'Closed', workItemType: type, ...(closedDate ? { closedDate } : {}) })
  const features = [
    closed(801, 'Ana Costa', '2026-10-05T12:00:00Z'), // in the PI
    closed(802, 'Ana Costa', '2026-09-21T00:30:00Z'), // the PI's first day (UTC)
    closed(803, 'Ana Costa', '2026-12-20T23:00:00Z'), // the PI's last day (UTC)
    closed(804, 'Ana Costa', '2026-09-20T23:59:00Z'), // before the start
    closed(805, 'Ana Costa', '2026-12-21T00:00:00Z'), // after the finish
    closed(806, 'Ana Costa', undefined), // no Closed Date
    closed(807, 'Ana Costa', '2026-10-05T12:00:00Z', 'User Story'), // not a Feature
    { ...closed(808, 'Ana Costa', '2026-11-02T12:00:00Z'), closedDateFrom: 'state-change' }, // the fallback date counts
    { ...closed(809, 'Ana Costa', '2026-10-05T12:00:00Z'), state: 'Active' }, // reopened: not closed
    { ...closed(901, 'Ben Okafor', undefined), state: 'Resolved', changedDate: '2026-11-01T12:00:00Z' }, // another person: no Closed Date, its last change
    closed(902, '', '2026-11-01T12:00:00Z'), // nobody assigned
  ]
  const { rows } = piReviewSummaryOf({ features, pi, setup: builtInFormSetup(), now, entryOf: () => undefined, span })
  assert.deepEqual(rows.map((row) => [row.person, row.closed, row.closedItems.map((item) => item.id)]), [['Ana Costa', 4, [801, 802, 803, 808]], ['Ben Okafor', 1, [901]], ['Unassigned', 1, [902]]])
  assert.deepEqual([closedInPi(features[3], span), closedInPi(features[4], span), closedInPi(features[5], span), closedInPi(features[6], span)], [false, false, false, false])
  // Without the PI's dates nothing is guessed: null, shown as "—" and an empty cell of the people source.
  const unknown = piReviewSummaryOf({ features, pi, setup: builtInFormSetup(), now, entryOf: () => undefined })
  assert.ok(unknown.rows.every((row) => row.closed === null && row.closedItems.length === 0))
  assert.equal(piReviewSummaryDataset(unknown.rows, 'PI 26.4').page.rows[0].cells.closed, '')
  assert.equal(piReviewSummaryDataset(rows, 'PI 26.4').page.rows[0].cells.closed, '4')
  // The column on the Summary table (counted for Assigned To, not Closed By) with the Total row, and the list pop-up.
  const tab = readFileSync(new URL('../src/pages/PiReviewSummary.tsx', import.meta.url), 'utf8')
  assert.match(tab, /id: 'closed', label: 'Features closed in the PI'/)
  assert.match(tab, /not who closed it \(Closed By\)/)
  assert.match(tab, /moves, closed \}/)
  assert.match(tab, /<Modal eyebrow="PI REVIEW · SUMMARY" title=\{`Features \$\{closedOf\.person\} closed in/)
})
