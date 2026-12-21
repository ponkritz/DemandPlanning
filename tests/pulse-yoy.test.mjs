import test from 'node:test'
import assert from 'node:assert/strict'
import { cumulativeYear, monthCounts, windchillLinesOf, yearMonthsOf } from '../src/cumulativeReleases.ts'
import { defaultStreamReleases } from '../src/releaseOverview.ts'
import { periodComparison, periodEntries, periodStreams } from '../src/pulsePeriods.ts'
import { isCounted } from '../src/pulseStreams.ts'
import { countedMonth, countedMonthIndex, monthlyOnce, yoyCumulative, yoyMonthly } from '../src/pulseYoy.ts'
import { periodReleaseRows } from '../src/pulseReleaseRows.ts'

// QV-110, QV-111: Pulse Check → Year, this year against last year — the monthly lines are the period table's releases
// (each once, in its latest month), the cumulative lines the All streams lines of the cumulative years (cumulativeYear). Synthetic data.
const doc = (id, areaPath, title, approvalDate, fields) => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath, iterationPath: 'DHP', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', approvalDate, ...(fields ? { fields } : {}) })
const dp = (id, name, release, ddt) => doc(id, `DHP\\${name}`, `${name} ${release}`, undefined, { PsName: name, Release: release, 'Custom.DDTDate': `${ddt}T00:00:00Z`, 'Custom.DDTStatus': 'Done' })
const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T00:00:00Z', items })
const state = {
  azureSources: [
    source('dp', [dp(1, 'DoseNav', '2.1', '2026-03-10'), dp(2, 'DoseNav', '2.2', '2026-07-02'), dp(3, 'Vista', '1.0', '2026-07-20'), dp(7, 'DoseNav', '1.9', '2025-04-11'), dp(8, 'Vista', '0.9', '2025-11-03')]),
    source('tv', [doc(4, 'DHP\\Tool Validations\\Minitab', 'Minitab Validation Report', '2026-02-05T10:00:00Z'), doc(5, 'DHP\\Tool Validations\\Polarion', 'Polarion Validation Report', '2026-05-06T10:00:00Z'), doc(9, 'DHP\\Tool Validations\\Jama', 'Jama Validation Report', '2025-06-09T10:00:00Z')]),
  ],
}
const profiles = [{ id: 'dp', reason: 'DP', role: 'reference' }, { id: 'tv', reason: 'Tool Validations', role: 'reference' }]
// S&S IT: Remote Diagnostics 1.6 has documents dated in September and October 2026 (two Month tabs, one release of the year).
const columns = ['Name', 'Location', 'Last Modified']
const windchill = { views: [{ id: 'w1', name: 'S&S IT', exportFile: 'sns.csv', columns }], sources: [{ viewId: 'w1', columns, rows: [
  { Name: 'Report', Location: '/Products/Remote Diagnostics/1.6/DHF', 'Last Modified': '2026-09-02' },
  { Name: 'Plan', Location: '/Products/Remote Diagnostics/1.6/DHF', 'Last Modified': '2026-10-01' },
  { Name: 'SRS', Location: '/Products/Remote Diagnostics/1.5/DHF', 'Last Modified': '2025-08-03' },
] }] }
const now = yearMonthsOf(2026), before = yearMonthsOf(2025)
// The page's inputs: the streams and Windchill lines of each month (streamsOf, linesOf).
const streamsOf = (months) => months.map((month) => defaultStreamReleases(state, profiles, month))
const linesOf = (months) => months.map((month) => windchillLinesOf(windchill, month))
const tableOf = (excluded) => {
  const rows = periodComparison(periodStreams(streamsOf(now), linesOf(now)), periodStreams(streamsOf(before), linesOf(before)))
  const counted = rows.filter((row) => isCounted(excluded, row.name))
  return { rows, total: counted.reduce((sum, row) => sum + row.releases, 0), totalBefore: counted.reduce((sum, row) => sum + row.previousReleases, 0) }
}

test('QV-110: the months of each year add up to the period table’s Total — each release once, in its latest month; streams not counted left out (TC-QV-100)', () => {
  for (const excluded of [[], ['Tool Validations'], ['S&S IT', 'DP']]) {
    const counted = (name) => isCounted(excluded, name)
    const table = tableOf(excluded)
    const data = yoyMonthly(now, periodEntries(streamsOf(now), linesOf(now)), periodEntries(streamsOf(before), linesOf(before)), counted)
    assert.equal(data.nowTotal, table.total, `2026 = the table’s Total (${excluded.join(', ') || 'every stream'})`)
    assert.equal(data.beforeTotal, table.totalBefore, `2025 = the table’s Total (${excluded.join(', ') || 'every stream'})`)
    assert.equal(data.now.reduce((sum, value) => sum + (value ?? 0), 0), table.total)
    assert.equal(data.before.length, 12)
  }
  const data = yoyMonthly(now, periodEntries(streamsOf(now), linesOf(now)), periodEntries(streamsOf(before), linesOf(before)), () => true)
  assert.ok(data.nowTotal > 0 && data.beforeTotal > 0, 'the sample has releases in both years')
  // Remote Diagnostics 1.6: September and October 2026 — counted once, in October (its latest month).
  const sns = periodEntries(streamsOf(now), linesOf(now)).filter((stream) => stream.name === 'S&S IT')
  const line = monthlyOnce(sns, () => true, 12)
  assert.equal(line[8], 0, 'not in September')
  assert.equal(line[9], 1, 'October')
  // The same month as the Counted releases rows' latest month (the workbook's Month column): month by month equal.
  const rows = periodReleaseRows(now, streamsOf(now), windchill, profiles).filter((row) => row.kind === 'Completed')
  assert.equal(rows.length, data.nowTotal)
  for (const [index, month] of now.entries()) assert.equal(rows.filter((row) => countedMonth(row.months) === month).length, data.now[index] ?? 0, month)
  assert.equal(countedMonth(['2026-10', '2026-09']), '2026-10')
  assert.equal(countedMonthIndex([{ month: 8 }, { month: 9 }]), 9)
  assert.equal(countedMonthIndex([]), -1)
  // March 2026: DoseNav 2.1; July 2026: DoseNav 2.2 and Vista 1.0 (DP).
  assert.equal(data.now[2] >= 1, true)
  assert.equal(data.now[6] >= 2, true)
})

test('QV-110: this year’s line stops at the current month; later months are empty (TC-QV-100)', () => {
  const data = yoyMonthly(now, periodEntries(streamsOf(now), linesOf(now)), periodEntries(streamsOf(before), linesOf(before)), () => true, 11)
  assert.equal(data.now[11], null)
  assert.equal(data.now[10], 0)
  assert.equal(data.before.every((value) => value != null), true, 'last year has every month')
})

test('QV-111: the two cumulative lines are the All streams lines of the cumulative years and end at each year’s total of the Month tabs (TC-QV-101)', () => {
  const yearOf = (months, today, excluded) => cumulativeYear(months, months.map((month) => monthCounts(defaultStreamReleases(state, profiles, month), windchillLinesOf(windchill, month))), today, excluded)
  for (const excluded of [[], ['DP']]) {
    const current = yearOf(now, '2026-12-21', excluded), previous = yearOf(before, '2026-12-21', excluded)
    const data = yoyCumulative(current, previous)
    assert.deepEqual(data.now, current.total.cumulative)
    assert.deepEqual(data.before, previous.total.cumulative)
    assert.equal(data.nowTotal, current.total.cumulative[11])
    assert.equal(data.beforeTotal, previous.total.cumulative[11])
    // Each year's total is the sum of its twelve Month tabs over the streams counted.
    const sum = (months) => months.reduce((total, month) => total + monthCounts(defaultStreamReleases(state, profiles, month), windchillLinesOf(windchill, month)).filter((entry) => isCounted(excluded, entry.name)).reduce((all, entry) => all + entry.completed, 0), 0)
    assert.equal(data.nowTotal, sum(now))
    assert.equal(data.beforeTotal, sum(before))
  }
  // Mid-year: this year's line stops at the current month, its total the running total there; last year's has every month.
  const data = yoyCumulative(yearOf(now, '2026-07-15', []), yearOf(before, '2026-07-15', []))
  assert.equal(data.elapsed, 7)
  assert.equal(data.now[7], null)
  assert.equal(data.nowTotal, data.now[6])
  assert.equal(data.before[11], data.beforeTotal)
})
