import test from 'node:test'
import assert from 'node:assert/strict'
import { windchillLinesOf, yearMonthsOf } from '../src/cumulativeReleases.ts'
import { defaultStreamReleases } from '../src/releaseOverview.ts'
import { periodComparison, periodEntries, periodStreams } from '../src/pulsePeriods.ts'
import { isCounted } from '../src/pulseStreams.ts'
import { countedMonth, countedMonthIndex, cumulativeLines, linesTable, monthlyOnce, periodLines, positionName } from '../src/pulseYoy.ts'
import { comparedPeriods, shownPeriod } from '../src/pulseCompare.ts'
import { periodContaining } from '../src/pulsePeriods.ts'
import { tableCsv } from '../src/tableDefaults.ts'
import { periodReleaseRows } from '../src/pulseReleaseRows.ts'

// QV-110, QV-128, QV-129, QV-130, QV-131: Pulse Check's line charts — the monthly lines are the period table's releases
// (each once, in its latest month), the cumulative lines their running total. Synthetic data.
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
// The page's lines: each period from its own slices' entries (periodEntries), as lineCharts builds them.
const entriesOf = (months) => periodEntries(streamsOf(months), linesOf(months))
const yearsOf = (counted, elapsed, years = [now, before]) => periodLines(years.map((months) => ({ label: months[0].slice(0, 4), months, entries: entriesOf(months) })), counted, elapsed)
const tableOf = (excluded) => {
  const rows = periodComparison(periodStreams(streamsOf(now), linesOf(now)), periodStreams(streamsOf(before), linesOf(before)))
  const counted = rows.filter((row) => isCounted(excluded, row.name))
  return { rows, total: counted.reduce((sum, row) => sum + row.releases, 0), totalBefore: counted.reduce((sum, row) => sum + row.previousReleases, 0) }
}

test('QV-110: the months of each year add up to the period table’s Total — each release once, in its latest month; streams not counted left out (TC-QV-100)', () => {
  for (const excluded of [[], ['Tool Validations'], ['S&S IT', 'DP']]) {
    const counted = (name) => isCounted(excluded, name)
    const table = tableOf(excluded)
    const data = yearsOf(counted)
    assert.equal(data.lines[0].total, table.total, `2026 = the table’s Total (${excluded.join(', ') || 'every stream'})`)
    assert.equal(data.lines[1].total, table.totalBefore, `2025 = the table’s Total (${excluded.join(', ') || 'every stream'})`)
    assert.equal(data.lines[0].values.reduce((sum, value) => sum + (value ?? 0), 0), table.total)
    assert.equal(data.lines[1].values.length, 12)
  }
  const data = yearsOf(() => true)
  const nowLine = data.lines[0].values
  assert.ok(data.lines[0].total > 0 && data.lines[1].total > 0, 'the sample has releases in both years')
  // Remote Diagnostics 1.6: September and October 2026 — counted once, in October (its latest month).
  const sns = periodEntries(streamsOf(now), linesOf(now)).filter((stream) => stream.name === 'S&S IT')
  const line = monthlyOnce(sns, () => true, 12)
  assert.equal(line[8], 0, 'not in September')
  assert.equal(line[9], 1, 'October')
  // The same month as the Counted releases rows' latest month (the workbook's Month column): month by month equal.
  const rows = periodReleaseRows(now, streamsOf(now), windchill, profiles).filter((row) => row.kind === 'Completed')
  assert.equal(rows.length, data.lines[0].total)
  for (const [index, month] of now.entries()) assert.equal(rows.filter((row) => countedMonth(row.months) === month).length, nowLine[index] ?? 0, month)
  assert.equal(countedMonth(['2026-10', '2026-09']), '2026-10')
  assert.equal(countedMonthIndex([{ month: 8 }, { month: 9 }]), 9)
  assert.equal(countedMonthIndex([]), -1)
  // March 2026: DoseNav 2.1; July 2026: DoseNav 2.2 and Vista 1.0 (DP).
  assert.equal(nowLine[2] >= 1, true)
  assert.equal(nowLine[6] >= 2, true)
})

test('QV-110: this year’s line stops at the current month; later months are empty (TC-QV-100)', () => {
  const data = yearsOf(() => true, 11)
  assert.equal(data.lines[0].values[11], null)
  assert.equal(data.lines[0].values[10], 0)
  assert.equal(data.running, true)
  assert.equal(data.lines[1].values.every((value) => value != null), true, 'last year has every month')
})

test('QV-128: each cumulative line is the running total of its monthly line and ends at the period table’s Total — exactly (TC-QV-114)', () => {
  for (const excluded of [[], ['DP'], ['S&S IT', 'Tool Validations']]) {
    const counted = (name) => isCounted(excluded, name)
    const table = tableOf(excluded)
    const monthly = yearsOf(counted), cumulative = cumulativeLines(monthly)
    for (const [at, line] of cumulative.lines.entries()) {
      let running = 0
      for (const [index, value] of line.values.entries()) { running += monthly.lines[at].values[index] ?? 0; assert.equal(value, running, `${line.label} month ${index + 1} is the running sum`) }
      assert.equal(line.values[11], monthly.lines[at].total, `${line.label} ends at the monthly line’s total`)
      assert.equal(line.total, monthly.lines[at].total)
    }
    assert.equal(cumulative.lines[0].values[11], table.total, '2026 ends at the table’s Total')
    assert.equal(cumulative.lines[1].values[11], table.totalBefore, '2025 ends at the table’s Total')
  }
  // Remote Diagnostics 1.6 has documents in September and October 2026: it adds 1 to the cumulative line once (October), not twice.
  const sns = periodLines([{ label: 'S&S IT', months: now, entries: entriesOf(now).filter((stream) => stream.name === 'S&S IT') }], () => true)
  assert.deepEqual(cumulativeLines(sns).lines[0].values.slice(7, 12), [0, 0, 1, 1, 1])
  // Mid-year: this year's line stops at the current month (empty after it), its last value the total so far.
  const mid = cumulativeLines(yearsOf(() => true, 7))
  assert.equal(mid.lines[0].values[7], null)
  assert.equal(mid.lines[0].values[6], mid.lines[0].total)
  assert.equal(mid.lines[1].values[11], mid.lines[1].total)
})

test('QV-129: a Quarter against the Previous period and the Same period last year — by position, each line the table’s Total of its quarter (TC-QV-115)', () => {
  const target = { kind: 'calendar', period: periodContaining('quarter', '2026-07') }
  const shown = shownPeriod(target)
  for (const mode of ['previous', 'year']) {
    const periods = [shown, ...comparedPeriods(mode, target, 2)]
    assert.deepEqual(periods.map((period) => period.label), mode === 'previous' ? ['Q3 2026', 'Q2 2026', 'Q1 2026'] : ['Q3 2026', 'Q3 2025', 'Q3 2024'])
    const months = periods.map((period) => period.slices.map((slice) => slice.month))
    const data = periodLines(periods.map((period, at) => ({ label: period.label, months: months[at], entries: entriesOf(months[at]) })), () => true)
    assert.equal(data.positions, 3)
    for (const [at, line] of data.lines.entries()) {
      const total = periodStreams(streamsOf(months[at]), linesOf(months[at])).reduce((sum, row) => sum + row.releases.length, 0)
      assert.equal(line.total, total, `${line.label}: the table’s Total`)
      assert.equal(cumulativeLines(data).lines[at].values[2], total, `${line.label}: the cumulative line ends at it`)
    }
    // Q3 2026 against Q2 2026: July / April; against Q3 2025: July.
    assert.equal(positionName(data, 0), mode === 'previous' ? 'July / April / January' : 'July')
  }
  // A period with nothing to compare with (a PI without an earlier PI) is an empty line with its reason.
  const alone = periodLines([{ label: 'PI 1', months: ['2026-01'], entries: [] }, { label: 'the PI before', months: [], entries: [], why: 'No earlier PI with known dates.' }], () => true)
  assert.equal(alone.lines[1].total, null)
  assert.deepEqual(linesTable(alone).headers, ['Month', 'PI 1', 'the PI before'], 'no Change without a period to compare with')
})

test('QV-130, QV-131: Years 3 adds the year before last; the Table view and its CSV hold every line, the Total and Change, formulas neutralised (TC-QV-116, TC-QV-117)', () => {
  const years = [now, before, yearMonthsOf(2024)]
  const data = yearsOf(() => true, 12, years)
  assert.equal(data.lines.length, 3)
  assert.equal(data.lines[2].label, '2024')
  assert.equal(data.lines[2].total, 0, 'no release in 2024 in the sample')
  const table = linesTable(data)
  assert.deepEqual(table.headers, ['Month', '2026', '2025', '2024', 'Change'])
  assert.equal(table.rows.length, 12)
  assert.deepEqual(table.total.slice(0, 4), ['Total', data.lines[0].total, data.lines[1].total, 0])
  const running = linesTable(data, cumulativeLines(data))
  assert.deepEqual(running.headers, ['Month', '2026 month', '2026 cumulative', '2025 month', '2025 cumulative', '2024 month', '2024 cumulative'])
  assert.equal(running.rows[11][2], data.lines[0].total)
  // The CSV goes through csvSafe: a label that starts like a formula is written with an apostrophe first.
  const csv = tableCsv(['Month', '=HYPERLINK("x")'], [['January', 1]])
  assert.match(csv, /"?'=HYPERLINK/)
})
