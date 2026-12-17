import test from 'node:test'
import assert from 'node:assert/strict'
import { piMonths, spanMonths } from '../src/piSpan.ts'
import { piReviewDatasets } from '../src/builtinInsights.ts'
import { blankBlock } from '../src/dashboardPages.ts'
import { completedSource, countedSource, fieldsDataset, releasesSource } from '../src/dashboardSources.ts'
import { insightOf } from '../src/piMeetingInsightsBuild.ts'
import { defaultStreamReleases } from '../src/releaseOverview.ts'
import { seedState } from '../src/seed.ts'

// PIS-13 (KB-341): PI Review's Insights build their release sources for every month the PI's dates touch, each month counted
// only on the PI's own days (UTC) — a PI ending on 9 Dec keeps the releases of 1–9 Dec and leaves out those of 10 Dec on.
// Synthetic data only: DP, IOCC and Tool Validations views as fetched, releases in September, October, November and December.
const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://example.invalid/${id}`, ...extra })
const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-12-15T08:00:00Z', items })
const dp = (id, name, release, date) => item(id, 'Release', `${name} ${release}`, { state: 'Active', areaPath: `DHP\\${name}`, fields: { PsName: name, Release: release, 'Custom.DDTDate': `${date}T00:00:00Z`, 'Custom.DDTStatus': 'Done' } })
const iocc = (id, title, date) => item(id, 'Document', title, { areaPath: 'DHP\\IOCC\\Core', approvalDate: `${date}T10:00:00Z` })
const tool = (id, name, date) => item(id, 'Document', `${name} Validation Report`, { areaPath: `DHP\\Tool Validations\\${name}`, approvalDate: `${date}T10:00:00Z` })
const state = { ...seedState, azureSources: [
  source('dp', [dp(1, 'Early', '1.0', '2026-09-20'), dp(2, 'Late', '1.0', '2026-09-28'), dp(3, 'Vista', '1.0', '2026-11-10'), dp(4, 'DoseNav', '2.1', '2026-12-05'), dp(5, 'Orca', '3.0', '2026-12-12')]),
  source('io', [iocc(30, 'Patient Monitor v1.4 Release Plan', '2026-12-03'), iocc(31, 'Gateway v2.0 Release Plan', '2026-12-14')]),
  source('tv', [tool(60, 'Minitab', '2026-12-09'), tool(61, 'Polarion', '2026-12-10'), tool(62, 'Jira', '2026-10-06')]),
] }
const connection = (id, reason) => ({ id, url: `https://example.invalid/q/${id}`, reason, role: 'reference', baseUrl: 'https://example.invalid' })
const profiles = [connection('dp', 'DP'), connection('io', 'IOCC'), connection('tv', 'Tool Validations')]
const summary = fieldsDataset('builtin:pireviewsummary', 'Summary', 'x', 'the people', [{ id: 's-person', name: 'Person', type: 'text' }], [])
// As BuiltinInsights.tsx and piMeetingInsightsRead.ts build them.
const datasetsOf = (span) => piReviewDatasets({ sees: () => true, today: '2026-12-17', summary, months: spanMonths(span), releases: { loaded: true, input: { state, profiles, streamsOf: (month, range) => defaultStreamReleases(state, profiles, month, undefined, range), windchill: { views: [], sources: [] }, excluded: [], days: { from: span.start, to: span.end } } } })
const rowsOf = (datasets, key) => datasets.find((entry) => entry.key === key).page.rows.map((row) => row.cells)

test('PIS-13: a PI ending on 9 Dec — the Insights’ release sources hold the releases of 1–9 Dec (and of 24–30 Sep), not those after the PI’s finish or before its start', () => {
  const span = { start: '2026-09-24', end: '2026-12-09' }
  assert.deepEqual(piMonths(span), ['2026-10', '2026-11'], 'PIR-55 unchanged: the months whose 15th is in the PI')
  assert.deepEqual(spanMonths(span), ['2026-09', '2026-10', '2026-11', '2026-12'])
  const datasets = datasetsOf(span)
  const counted = rowsOf(datasets, countedSource)
  const names = (month, kind) => counted.filter((row) => row['cc-month'] === `${month}-01` && (!kind || row['cc-kind'] === kind)).map((row) => row['cc-release']).sort()
  assert.deepEqual(names('2026-12', 'Completed'), ['DoseNav 2.1', 'Minitab'], 'DT on 5 Dec and the tool of 9 Dec count; Orca (12 Dec) and Polarion (10 Dec) do not')
  assert.deepEqual(names('2026-12', 'Supported'), ['Patient Monitor 1.4'], 'IOCC of 3 Dec counts, Gateway of 14 Dec does not; DoseNav and Minitab are Completed in the PI, so not also Supported (QV-97)')
  assert.deepEqual(names('2026-09'), ['Late 1.0'], 'September: only the PI’s days (28 Sep), not 20 Sep — Completed only, not also Supported (QV-97)')
  assert.deepEqual(names('2026-11', 'Completed'), ['Vista 1.0'])
  const streams = rowsOf(datasets, releasesSource)
  assert.deepEqual(streams.filter((row) => row['rl-month'] === '2026-12-01' && row['rl-status'] === 'Completed').map((row) => row['rl-release']).sort(), ['DoseNav 2.1', 'Minitab'])
  const completed = rowsOf(datasets, completedSource)
  assert.equal(completed.filter((row) => row['cr-month'] === '2026-12-01').reduce((sum, row) => sum + Number(row['cr-completed']), 0), 2)
  assert.equal(completed.filter((row) => row['cr-month'] === '2026-09-01').reduce((sum, row) => sum + Number(row['cr-completed']), 0), 1)
  // PIS-06 at the build: a block by Month keeps the rows of every month of the PI (its September and December too).
  const dataset = datasets.find((entry) => entry.key === countedSource)
  const kpi = { ...blankBlock(dataset, 'k', 'kpi'), category: '', period: 'cc-month', slide: true }
  const insight = insightOf(kpi, dataset, span, 'PI 26.4')
  assert.equal(insight.kpi, String(counted.length)); assert.match(insight.counted, new RegExp(`^${counted.length} of ${counted.length} rows counted$`))
  // By the release's own Date the PI's days still apply.
  const byDate = insightOf({ ...kpi, period: 'cc-date' }, dataset, span, 'PI 26.4')
  assert.equal(byDate.kpi, String(counted.filter((row) => row['cc-date'] && row['cc-date'] >= span.start && row['cc-date'] <= span.end).length))
})

test('PIS-13: a PI of whole months (1 Oct – 31 Dec) counts its months exactly as before', () => {
  const span = { start: '2026-10-01', end: '2026-12-31' }
  assert.deepEqual(spanMonths(span), piMonths(span))
  const whole = piReviewDatasets({ sees: () => true, today: '2026-12-17', summary, months: piMonths(span), releases: { loaded: true, input: { state, profiles, streamsOf: (month) => defaultStreamReleases(state, profiles, month), windchill: { views: [], sources: [] }, excluded: [] } } })
  for (const key of [countedSource, releasesSource, completedSource]) assert.deepEqual(rowsOf(datasetsOf(span), key), rowsOf(whole, key), key)
  assert.deepEqual(rowsOf(whole, countedSource).filter((row) => row['cc-month'] === '2026-12-01' && row['cc-kind'] === 'Completed').map((row) => row['cc-release']).sort(), ['DoseNav 2.1', 'Minitab', 'Orca 3.0', 'Polarion'])
})
