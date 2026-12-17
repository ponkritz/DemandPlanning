import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { defaultStreamReleases, cpReportFor } from '../src/releaseOverview.ts'
import { periodStreams } from '../src/pulsePeriods.ts'
import { rangeSlices } from '../src/pulseRange.ts'
import { piMonths } from '../src/piSpan.ts'
import { dpListedOn, dpMilestones, dpMonthCounts } from '../src/dpMilestones.ts'
import { ioccListedReason } from '../src/ioccMilestones.ts'
import { ioccTreeReport, ioccTreeSignatures } from '../src/ioccTree.ts'
import { releasesOnDays } from '../src/windchillReleases.ts'
import { dpPeriodCounts, periodStream, readReleasePeriod, releasePeriodKey, releasePeriodOf, releasesInRange, selectedMonth } from '../src/releasePeriod.ts'

// QV-84…QV-86 Release pages by PI and Date range: the saved choice, the period → months and days per page type, the
// tiles = Pulse Check's period table for the same period, the rows of CP and an IOCC release tree for a period = the
// releases counted slice by slice, DP's listing and milestones by day, Windchill releases by day, IOCC's "not counted"
// reason, and the pages that use it (Tool Validations keeps its header month, LIM-693). Synthetic data only.
const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://example.invalid/${id}`, ...extra })
const source = (connectionId, items, extra = {}) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T08:00:00Z', items, ...extra })
const slotColumns = [1, 2].flatMap((n) => [{ ref: `Custom.ApproverName${n}`, name: `ApproverName${n}` }, { ref: `Custom.ApproverFunction${n}`, name: `ApproverFunction${n}` }, { ref: `Custom.ApproverApprovalDate${n}`, name: `ApproverApprovalDate${n}` }])
const qa = (date, n = 1) => ({ [`Custom.ApproverName${n}`]: 'Ana Costa', [`Custom.ApproverFunction${n}`]: 'QAQE for Software', [`Custom.ApproverApprovalDate${n}`]: date })
const done = (milestone, date) => ({ [`Custom.${milestone}Date`]: `${date}T00:00:00Z`, [`Custom.${milestone}Status`]: 'Done' })
const dp = (id, name, release, fields) => item(id, 'Release', `${name} ${release}`, { state: 'Active', areaPath: `DHP\\${name}`, fields: { PsName: name, Release: release, ...fields } })
// DP: DoseNav 2.1 — SFV 2 Oct and DT 5 Oct; Cora 3.0 — DT 20 Oct, PRD 4 Nov (not counted: listed in October); Vista 1.0 — DT 10 Nov.
const dpItems = [dp(1, 'DoseNav', '2.1', { ...done('DDT', '2026-10-05'), ...done('DRfH', '2026-10-02') }), dp(2, 'Cora', '3.0', { ...done('DDT', '2026-10-20'), ...done('DRPC', '2026-11-04') }), dp(3, 'Vista', '1.0', done('DDT', '2026-11-10'))]
// CP: 26.5 — Release Notes 16 Oct; 26.7 — a Test Plan 11 Oct, its Release Notes 4 Nov; 26.9 — a Test Plan 2 Dec.
const cpDoc = (id, parentId, type, date) => item(id, 'Document', type, { parentId, fields: { 'Custom.DocType': type, ...qa(date) } })
const cpItems = [
  item(200, 'Release', 'Release 26.5 ClinicalPlatform'), item(201, 'Folder', 'Reports', { parentId: 200 }), cpDoc(202, 201, 'Release Notes', '2026-10-16T16:34:23Z'),
  item(400, 'Release', 'Release 26.7 ClinicalPlatform'), item(401, 'Folder', 'Plans', { parentId: 400 }), cpDoc(402, 401, 'Test Plan', '2026-10-11T08:00:00Z'), item(403, 'Folder', 'Reports', { parentId: 400 }), cpDoc(404, 403, 'Release Notes', '2026-11-04T08:00:00Z'),
  item(600, 'Release', 'Release 26.9 ClinicalPlatform'), item(601, 'Folder', 'Plans', { parentId: 600 }), cpDoc(602, 601, 'Test Plan', '2026-12-02T08:00:00Z'),
]
const cpColumns = [{ ref: 'Custom.DocType', name: 'Type' }, ...slotColumns]
// IOCC (flat): Patient Monitor 1.4 — plan 3 Oct, notes 21 Oct, verification 5 Nov; Gateway 2.0 — plan 9 Nov.
const iocc = (id, title, approvalDate) => item(id, 'Document', title, { areaPath: 'DHP\\IOCC\\Core', approvalDate })
const ioccItems = [iocc(30, 'Patient Monitor v1.4 Release Plan', '2026-10-03T10:00:00Z'), iocc(31, 'Patient Monitor v1.4 Release Notes', '2026-10-21T10:00:00Z'), iocc(32, 'Patient Monitor v1.4 Verification Report', '2026-11-05T10:00:00Z'), iocc(33, 'Gateway v2.0 Release Plan', '2026-11-09T10:00:00Z')]
const profiles = [{ id: 'dp', reason: 'DP', role: 'reference' }, { id: 'cp', reason: 'CP', role: 'reference' }, { id: 'io', reason: 'IOCC', role: 'reference' }]
const state = { azureSources: [source('dp', dpItems), source('cp', cpItems, { columns: cpColumns }), source('io', ioccItems)] }
const slicesOf = (period) => period.slices.map((slice) => defaultStreamReleases(state, profiles, slice.month, 'UTC', slice.days))
const span = { start: '2026-09-29', end: '2026-12-08', sprints: [] }

test('QV-84: Show offers Selected month, PI, Date range and All months; the choice is saved per page and a value that cannot be read opens Selected month (TC-QV-86)', () => {
  assert.equal(releasePeriodKey('azure:dp'), 'release-period:azure:dp')
  assert.notEqual(releasePeriodKey('azure:dp'), releasePeriodKey('wc:w1'), 'one choice per page')
  assert.deepEqual(readReleasePeriod({ kind: 'range', from: '2026-10-04', to: '2026-10-31' }), { kind: 'range', key: '', from: '2026-10-04', to: '2026-10-31' })
  assert.deepEqual(readReleasePeriod({ kind: 'pi', key: 'PI 2026.4' }), { kind: 'pi', key: 'PI 2026.4' })
  assert.deepEqual(readReleasePeriod({ kind: 'pi', key: 'x'.repeat(201) }), { kind: 'pi', key: '' })
  assert.deepEqual(readReleasePeriod({ kind: 'all' }), { kind: 'all', key: '' })
  for (const bad of [null, 'range', 42, {}, { kind: 'quarter', key: '2026-Q4' }, { kind: 'range', from: '2026-10-31', to: '2026-10-01' }, { kind: 'range', from: '2026-02-30', to: '2026-03-01' }, { kind: 'range', from: '2020-01-01', to: '2026-12-31' }, { kind: '<script>' }]) assert.deepEqual(readReleasePeriod(bad), selectedMonth, JSON.stringify(bad))
})

test('QV-84, QV-85: the period → months and days — Selected month and All months keep the header month for the tiles; a Date range by day; a PI = its months by the 15th-day rule, as one run of days; a PI without dates, too long or without a month says why and shows the month (TC-QV-87)', () => {
  assert.deepEqual(releasePeriodOf(selectedMonth, '2026-11'), { kind: 'month', label: 'November 2026', slices: [{ month: '2026-11' }] })
  assert.deepEqual(releasePeriodOf({ kind: 'all', key: '' }, '2026-11'), { kind: 'all', label: 'All months', slices: [{ month: '2026-11' }] })
  const range = releasePeriodOf({ kind: 'range', key: '', from: '2026-10-04', to: '2026-11-05' }, '2026-11')
  assert.equal(range.kind, 'range')
  assert.deepEqual(range.range, { from: '2026-10-04', to: '2026-11-05' })
  assert.deepEqual(range.slices, [{ month: '2026-10', days: { from: '2026-10-04', to: '2026-10-31' } }, { month: '2026-11', days: { from: '2026-11-01', to: '2026-11-05' } }])
  assert.match(range.label, /^4 Oct 2026 – 5 Nov 2026$/)
  // A PI from 29 Sep to 8 Dec counts October and November (15 Sep and 15 Dec are outside its dates), as the PI deck.
  const pi = releasePeriodOf({ kind: 'pi', key: 'PI 2026.4' }, '2026-12', { label: 'PI 2026.4', span, why: '' })
  assert.equal(pi.kind, 'pi'); assert.equal(pi.label, 'PI 2026.4')
  assert.deepEqual(pi.months, piMonths(span))
  assert.deepEqual(pi.slices, [{ month: '2026-10' }, { month: '2026-11' }], 'whole months: counted and cached as the months themselves')
  assert.deepEqual(pi.range, { from: '2026-10-01', to: '2026-11-30' })
  assert.deepEqual(releasePeriodOf({ kind: 'pi', key: '' }, '2026-12', 'loading'), { kind: 'month', label: 'December 2026', slices: [{ month: '2026-12' }] }, 'while the PIs are read')
  const none = releasePeriodOf({ kind: 'pi', key: 'PI 2026.4' }, '2026-12', { label: 'PI 2026.4', why: 'The PI’s dates are not known: the iterations were not read from Azure DevOps.' })
  assert.equal(none.kind, 'month'); assert.match(none.problem, /PI 2026\.4 cannot be counted\. The PI’s dates are not known/)
  assert.match(releasePeriodOf({ kind: 'pi', key: '' }, '2026-12').problem, /No PI is known/)
  assert.match(releasePeriodOf({ kind: 'pi', key: 'X' }, '2026-12', { label: 'X', span: { start: '2020-01-01', end: '2026-12-31', sprints: [] }, why: '' }).problem, /more than 1,096 days/)
  assert.match(releasePeriodOf({ kind: 'pi', key: 'X' }, '2026-12', { label: 'X', span: { start: '2026-10-16', end: '2026-11-10', sprints: [] }, why: '' }).problem, /no month has its 15th day/)
})

test('QV-84: the tiles of a counting stream over a period are Pulse Check’s period table for the same period — Date range and PI, Completed, Supported and the “Counted as” list (TC-QV-88)', () => {
  for (const period of [releasePeriodOf({ kind: 'range', key: '', from: '2026-10-04', to: '2026-11-05' }, '2026-11'), releasePeriodOf({ kind: 'pi', key: 'PI' }, '2026-12', { label: 'PI', span, why: '' })]) {
    const perSlice = slicesOf(period), table = periodStreams(perSlice)
    for (const name of ['DP', 'CP', 'IOCC']) {
      const stream = periodStream(perSlice, name), row = table.find((entry) => entry.name === name)
      assert.equal(stream.releases.length, row.releases.length, `${name} Completed · ${period.label}`)
      assert.equal(stream.supported, row.supported.length, `${name} Supported · ${period.label}`)
      assert.deepEqual(stream.counted.map((entry) => entry.key).sort(), [...new Set(perSlice.flatMap((slice) => slice.find((entry) => entry.name === name).counted.map((entry) => entry.key)))].sort(), `${name} Counted as`)
      assert.equal(stream.counted.filter((entry) => entry.completed).length, stream.releases.length, `${name}: one Completed row per Completed release`)
    }
  }
  // 4 Oct – 5 Nov: DoseNav's SFV (2 Oct) is left out but its DT (5 Oct) keeps it; Cora by its DT; Vista (10 Nov) is outside.
  const range = slicesOf(releasePeriodOf({ kind: 'range', key: '', from: '2026-10-04', to: '2026-11-05' }, '2026-11'))
  assert.deepEqual(periodStream(range, 'DP').releases.map((entry) => entry.name).sort(), ['Cora', 'DoseNav'])
  // CP 26.7: a Test Plan in October (Supported) and its Release Notes in November (Completed) — one row, Completed.
  assert.deepEqual(periodStream(range, 'CP').counted.map((entry) => [entry.key, entry.completed]).sort(), [['200', true], ['400', true]])
  // An Admin's entered counts are not used for a period: a stream without data has no counts.
  const empty = periodStream([[{ id: 'x', name: 'CP', fetchedAt: '', releases: [], documents: 0, titles: [], noData: 'not fetched yet', entered: { completed: 3 } }]], 'CP')
  assert.equal(empty.noData, 'not fetched yet'); assert.equal(empty.entered, undefined)
})

test('QV-85: the Releases table of CP and of an IOCC release tree for a period lists the releases counted slice by slice, Completed alike — also at a month edge (TC-QV-88)', () => {
  const range = { from: '2026-10-12', to: '2026-11-03' }
  const shown = cpReportFor(state, profiles, 'all', 'UTC', range).report
  const perSlice = rangeSlices(range).map((slice) => cpReportFor(state, profiles, slice.month, 'UTC', slice.days).report)
  const merged = new Map(); for (const report of perSlice) for (const row of report.rows) merged.set(row.container.id, (merged.get(row.container.id) ?? false) || row.completed)
  assert.deepEqual(shown.rows.map((row) => [row.container.id, row.completed]).sort(), [...merged].sort())
  assert.deepEqual(shown.rows.map((row) => [row.container.id, row.completed]).sort(), [[200, true]], '26.7: the Test Plan (11 Oct) and Release Notes (4 Nov) are outside; 26.5 by its Release Notes of 16 Oct')
  // An IOCC release tree: Mobile 2.3.1 — plan 5 Oct, Release Notes 3 Nov; Hub 3.0 — Release Notes 28 Sep, report 8 Oct.
  const tree = [
    item(100, 'Release', 'Mobile Release 2.3.1'), item(101, 'Folder', 'Plans', { parentId: 100 }), item(102, 'Document', 'Release Plan', { parentId: 101, fields: qa('2026-10-05T09:00:00Z') }), item(104, 'Document', 'Release Notes', { parentId: 100, fields: qa('2026-11-03T09:00:00Z') }),
    item(500, 'Release', 'Hub 3.0'), item(501, 'Document', 'Hub Release Notes', { parentId: 500, fields: qa('2026-09-28T09:00:00Z') }), item(502, 'Document', 'Hub Verification Report', { parentId: 500, fields: qa('2026-10-08T09:00:00Z') }),
  ]
  const signatures = ioccTreeSignatures(tree, slotColumns)
  for (const period of [{ from: '2026-10-01', to: '2026-11-30' }, { from: '2026-10-06', to: '2026-11-03' }, { from: '2026-10-06', to: '2026-11-02' }, { from: '2026-09-28', to: '2026-10-05' }]) {
    const all = ioccTreeReport(signatures, 'all', period).rows.map((row) => [row.container.id, row.completed]).sort()
    const byMonth = new Map(); for (const slice of rangeSlices(period)) for (const row of ioccTreeReport(signatures, slice.month, slice.days).rows) byMonth.set(row.container.id, (byMonth.get(row.container.id) ?? false) || row.completed)
    assert.deepEqual(all, [...byMonth].sort(), `${period.from} – ${period.to}`)
  }
  assert.deepEqual(ioccTreeReport(signatures, 'all', { from: '2026-10-06', to: '2026-11-02' }).rows.map((row) => [row.container.id, row.completed]).sort(), [[500, false]], 'Mobile’s notes (3 Nov) are outside; Hub is Completed in September')
  // “n of m documents QA/QE-signed” is by the period's last day, as in a Date range of one month (QV-96).
  const mobile = ioccTreeReport(signatures, 'all', { from: '2026-10-01', to: '2026-11-02' }).rows.find((row) => row.container.id === 100)
  assert.deepEqual([mobile.signedByMonth, mobile.documents, mobile.unsigned.map((document) => document.id)], [1, 2, [104]])
})

test('QV-84: DP lists a release by its DDT Date on a day of the period, its milestones each by their own date; Windchill releases by a document dated on a day; IOCC says why a listed release is not counted (TC-QV-87)', () => {
  const range = { from: '2026-10-04', to: '2026-11-05' }
  assert.deepEqual(dpItems.filter((entry) => dpListedOn(entry, range)).map((entry) => entry.id), [1, 2])
  const counts = dpPeriodCounts(dpItems, rangeSlices(range))
  assert.deepEqual(counts.milestones.map((entry) => `${entry.item.id}:${entry.milestone}`).sort(), ['1:DDT', '2:DDT'], 'SFV of 2 Oct outside; Cora’s PRD of 4 Nov is in November while Cora is listed in October')
  assert.deepEqual(counts.supported.map((entry) => entry.name).sort(), ['Cora', 'DoseNav'])
  // The tile's hint names every milestone with a number, also those not Done in the period.
  assert.deepEqual(counts.byMilestone, Object.fromEntries(dpMilestones.map(([milestone]) => [milestone, milestone === 'DDT' ? 2 : 0])))
  const month = dpPeriodCounts(dpItems, [{ month: '2026-10' }]), october = dpMonthCounts(dpItems, '2026-10')
  assert.deepEqual([month.milestones.length, month.supported.length, month.completed.length], [october.milestones.length, october.supported.length, october.completed.length], 'a whole month = the month')
  const doc = (date) => ({ row: { 'Last Modified': date } })
  const releases = [{ key: 'a', latestAt: Date.parse('2026-11-01'), months: ['2026-10', '2026-11'], documents: [doc('2026-10-02'), doc('2026-11-01')] }, { key: 'b', latestAt: Date.parse('2026-11-20'), months: ['2026-11'], documents: [doc('2026-11-20')] }, { key: 'c', latestAt: Date.parse('2026-10-14'), months: ['2026-10'], documents: [doc('2026-10-14')] }]
  assert.deepEqual(releasesInRange(releases, 'Last Modified', { from: '2026-10-10', to: '2026-11-05' }).map((entry) => entry.key), ['a', 'c'])
  assert.deepEqual(releasesInRange(releases, 'Last Modified', { from: '2026-10-01', to: '2026-10-31' }), releasesOnDays(releases, '2026-10', 'Last Modified'))
  assert.equal(ioccListedReason([ioccItems[3]], '2026-11', 'UTC', { from: '2026-10-01', to: '2026-10-31' }), 'its documents were approved outside the period')
  assert.equal(ioccListedReason([ioccItems[3]], '2026-11', 'UTC', { from: '2026-11-01', to: '2026-11-30' }), '')
  assert.equal(ioccListedReason([ioccItems[3]], '2026-10', 'UTC'), 'its documents were approved in another month')
})

test('QV-84…QV-86: every Release page has the period in its source bar, remembered per page, with ⓘ naming it; Pulse Check and the Release pages share the PI and Date range controls; Tool Validations keeps its header month (LIM-693) (TC-QV-89)', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
  const board = read('pages/BoardPage.tsx'), windchill = read('components/WindchillViews.tsx'), pulse = read('pages/PulseCheckPage.tsx'), pickers = read('components/PeriodPickers.tsx')
  assert.match(board, /useReleasePeriod\(`azure:\$\{id\}`, month, azure\)/)
  assert.match(windchill, /useReleasePeriod\(`wc:\$\{view\.id\}`, month \?\? '', board\?\.azure\)/)
  assert.match(board, /!toolPage && !isToolDocuments \? <>\{period\.bar\}/, 'the Tool Validations page has no period control')
  assert.match(pickers, /usePiIterations\(\{ config, pat, isSample \}, enabled\)/, 'SM-740: the iterations are read only while PI is chosen')
  assert.match(pickers, /usePiSpans\(azure, choice\.kind === 'pi', choice\.key\)/)
  assert.match(pickers, /\['month', 'Selected month'\]|key: 'month', label: 'Selected month'/)
  assert.match(pickers, /localStorage\.setItem\(key, JSON\.stringify\(next\)\)/)
  assert.match(pickers, /counted by the UTC day of each date/)
  assert.match(pickers, /each month whose 15th day is inside its dates/)
  for (const name of ['PiPicker', 'RangeFields', 'usePiSpans', 'useRangeDraft']) assert.match(pulse, new RegExp(`\\b${name}\\b`), `Pulse Check uses ${name}`)
  assert.doesNotMatch(pulse, /<input type="date"/, 'the date fields are the shared RangeFields')
})
