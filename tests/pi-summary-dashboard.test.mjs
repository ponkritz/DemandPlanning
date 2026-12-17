import test from 'node:test'
import assert from 'node:assert/strict'
import { isSummaryExtra, periodApplies, piPeriod, summaryEntries, summaryPeriod, summarySourceOf } from '../src/piSummarySources.ts'
import { piReviewSources } from '../src/builtinInsights.ts'
import { fieldsDataset } from '../src/dashboardSources.ts'
import { narrowToDays } from '../src/dashboardPages.ts'
import { notAvailable } from '../src/dashboardHours.ts'
import { capacityContext } from '../src/capacity.ts'
import { insightsReader } from '../src/piMeetingInsightsRead.ts'
import { insightNotAvailable } from '../src/piMeetingInsights.ts'

// PIS-14…PIS-18 (product owner, 17 Dec 2026): PI Review → Summary as a dashboard — blocks over every data source of the
// app, the PI as the default period, blocks marked as slides of the PI Review Meeting. Synthetic data only.
const issues = fieldsDataset('page:issues', 'Issues', 'On-Demand table pages', 'The rows of Issues', [{ id: 'cat', name: 'Category', type: 'category' }, { id: 'day', name: 'Raised', type: 'date' }], [
  { cells: { cat: 'Audit', day: '2026-09-01' } }, { cells: { cat: 'Audit', day: '2026-10-15' } }, { cells: { cat: 'CAPA', day: '2026-11-30' } }, { cells: { cat: 'CAPA', day: '2026-12-20' } }, { cells: { cat: 'CAPA', day: '' } }])
const site = (extra = {}) => ({ sees: () => true, me: { name: 'Rita Gomez' }, items: [], settings: capacityContext({}), kpi: undefined, releases: { state: {}, profiles: [] }, history: { file: null, loaded: true, connected: true }, windchill: [], pages: [issues], ...extra })
const block = (extra = {}) => ({ id: 'b1', title: 'Issues by category', type: 'bar', source: 'page:issues', category: 'cat', second: '', measure: 'count', value: '', filters: [], sort: 'value', period: 'day', tab: '', ...extra })

test('PIS-13, PIS-15: the period of the Summary’s blocks is the PI by default — its months (and years, also over a year end); a choice of the viewer gives its months and is not the PI (TC-PIS-22)', () => {
  const pi = ['2026-10', '2026-11', '2026-12']
  assert.deepEqual(summaryPeriod(null, pi, 2026), { period: { years: [2026], quarters: [], months: pi }, months: pi, atPi: true })
  assert.deepEqual(piPeriod(['2027-01', '2026-12']), { years: [2026, 2027], quarters: [], months: ['2026-12', '2027-01'] })
  const chosen = summaryPeriod({ years: [2026], quarters: ['2026-Q3'], months: [] }, pi, 2026)
  assert.deepEqual(chosen.months, ['2026-07', '2026-08', '2026-09'])
  assert.equal(chosen.atPi, false)
  assert.deepEqual(summaryPeriod(null, [], 2026).months, [], 'a PI without dates: no months')
  // At the PI's period a block with a Date column counts the PI's days only (as its slide, PIS-06); without one: every row.
  const span = { start: '2026-10-05', end: '2026-12-18' }
  const limited = narrowToDays(issues, block(), span)
  assert.equal(limited.applies, true)
  assert.deepEqual(limited.narrowed.page.rows.map((row) => row.cells.day), ['2026-10-15', '2026-11-30'])
  assert.equal(limited.narrowed.outside, 2); assert.equal(limited.narrowed.noDate, 1)
  assert.equal(periodApplies('builtin:pireviewsummary'), false, 'the people rows are the PI’s already: never limited on the panel')
  assert.equal(periodApplies('page:issues'), true)
  // PIS-13: a Month field stands for its month — a PI ending on 11 Dec keeps December's row (counted on the PI's days already).
  const months = fieldsDataset('releases:streams', 'Releases per stream', 'as in Pulse Check', 'n', [{ id: 'rl-stream', name: 'Stream', type: 'category' }, { id: 'rl-month', name: 'Month', type: 'date' }], [{ cells: { 'rl-stream': 'DP', 'rl-month': '2026-09-01' } }, { cells: { 'rl-stream': 'DP', 'rl-month': '2026-12-01' } }, { cells: { 'rl-stream': 'DP', 'rl-month': '2027-01-01' } }])
  const december = narrowToDays(months, block({ source: 'releases:streams', category: 'rl-stream', period: 'rl-month' }), { start: '2026-09-07', end: '2026-12-11' })
  assert.deepEqual(december.narrowed.page.rows.map((row) => row.cells['rl-month']), ['2026-09-01', '2026-12-01'])
  const whole = narrowToDays(issues, block({ period: '' }), span)
  assert.equal(whole.applies, false); assert.equal(whole.narrowed.page.rows.length, 5)
})

test('PIS-14: the Summary offers every source of My dashboard’s registry with its area rules — On-Demand table pages, hours, Azure DevOps work … — but not the six twice nor a personal My view; a source the role cannot see is “Not available for your role.”, never another source’s rows (TC-PIS-23)', () => {
  const all = summaryEntries(site(), ['2026-10'], '2026-12-17')
  const keys = all.map((entry) => entry.dataset.key)
  for (const key of ['page:issues', 'hours:time-writing', 'azure:work', 'capacity:people', 'kpi:tracker', 'history:hours']) assert.ok(keys.includes(key), key)
  for (const key of piReviewSources) assert.ok(!keys.includes(key), `${key} comes from the six (PIS-01)`)
  assert.ok(!keys.some((key) => key.startsWith('azm:')))
  assert.equal(isSummaryExtra('azm:c1'), false); assert.equal(isSummaryExtra('tools:master'), false); assert.equal(isSummaryExtra('page:issues'), true)
  assert.equal(all.find((entry) => entry.dataset.key === 'page:issues').dataset.page.rows.length, 5)
  // A Team Member without On-Demand pages and Team insights: the page is not offered and a block over it is blocked.
  const member = (area) => area === 'mywork'
  const theirs = summaryEntries(site({ sees: member }), ['2026-10'], '2026-12-17')
  assert.ok(!theirs.some((entry) => entry.dataset.key === 'page:issues'))
  assert.equal(theirs.find((entry) => entry.dataset.key === 'capacity:people').dataset.problem, notAvailable)
  const six = [fieldsDataset('builtin:pireviewsummary', 'PI Review summary', 'this page', 'n', [{ id: 'person', name: 'Person', type: 'category' }], [{ cells: { person: 'Rita Gomez' } }])]
  assert.equal(summarySourceOf(six, theirs, 'page:issues', member).problem, notAvailable)
  assert.equal(summarySourceOf(six, theirs, 'builtin:pireviewsummary', member), six[0])
  assert.match(summarySourceOf(six, all, 'page:gone', () => true).problem, /no longer there/)
  // Rows only for the sources a block reads.
  const lazy = summaryEntries(site(), ['2026-10'], '2026-12-17', (key) => key === 'hours:time-writing')
  assert.equal(lazy.find((entry) => entry.dataset.key === 'page:issues').dataset.page.rows.length, 5, 'a saved page is already rows')
})

test('PIS-16, PIS-17: a Summary block over an On-Demand table page marked as a slide becomes an Insight slide of the meeting, over the PI’s days, with the builder’s rights; the KPI tracker is read for it at the build (TC-PIS-24)', async () => {
  const file = JSON.stringify({ schema: 1, kind: 'dashboard', id: 'builtin-pireviewsummary', tabs: [], filters: [], blocks: [
    { ...block(), slide: true, slideTopic: 'Quality', slidePage: 1 },
    { id: 'b2', title: 'KPI values', type: 'kpi', source: 'kpi:tracker', measure: 'count', slide: true, slideTopic: 'Quality', slidePage: 2 }] })
  let kpiReads = 0
  const git = { connected: true, readDashboard: async () => ({ text: file }), readKpiTracker: async () => { kpiReads += 1; return { text: null } } }
  const input = { pi: 'PI 2026.4', piText: 'PI 2026.4', today: '2026-12-17', period: { start: '2026-10-05', end: '2026-12-18' }, months: ['2026-10', '2026-11', '2026-12'], summaryRows: [], site: site() }
  const read = await insightsReader(git, false, () => true)(input)
  const [issuesSlide, kpiSlide] = read.insights.items
  assert.equal(issuesSlide.topic, 'Quality'); assert.equal(issuesSlide.page, 1)
  assert.deepEqual(issuesSlide.chart.categories.sort(), ['Audit', 'CAPA'])
  assert.match(issuesSlide.counted, /^2 of 5 rows counted/)
  assert.equal(kpiReads, 1, 'the KPI tracker is read for the block marked as a slide')
  assert.ok(kpiSlide.note, 'no KPI tracker copy: the fixed sentence, no rows')
  // A builder who may not see On-Demand pages: the fixed sentence, no row worked out (PIS-07).
  const blind = await insightsReader(git, false, (area) => area === 'release')({ ...input, site: site({ sees: (area) => area === 'release' }) })
  assert.equal(blind.insights.items[0].note, insightNotAvailable)
  assert.equal(blind.insights.items[0].chart, undefined)
})
