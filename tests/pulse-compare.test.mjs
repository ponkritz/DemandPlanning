import test from 'node:test'
import assert from 'node:assert/strict'
import { compareGroups, compareOptions, comparedPeriod, comparedPeriods, countChange, deltaText, middleDay, percentText, shownPeriod, yearEarlierDay, yearEarlierMonth, yearEarlierRange } from '../src/pulseCompare.ts'
import { compareViewKey, defaultCompare, defaultPeriodsCount, periodsViewKey, previousRange, rangeDays, rangeSlices, readCompare, readPeriodsCount } from '../src/pulseRange.ts'
import { periodComparison, periodContaining, previousPeriod } from '../src/pulsePeriods.ts'

// QV-101, QV-102: Pulse Check's period-over-period chart — the period compared with for every period kind (Previous
// period exactly as the period table compares; Same period last year), the change (Δ and %), the groups of the chart and
// the remembered Compare with. Synthetic data.
const months = (period) => period.slices.map((slice) => slice.month)
const span = (start, end) => ({ start, end, sprints: [] })

test('QV-101: Previous period is the period the table compares with — Month, Quarter, Half-year, Year, Date range and PI (TC-QV-91)', () => {
  for (const [kind, month, label, expected] of [['month', '2026-11', 'Oct 2026', ['2026-10']], ['quarter', '2027-02', 'Q4 2026', ['2026-10', '2026-11', '2026-12']], ['half', '2026-08', 'H1 2026', ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']], ['year', '2026-05', '2025', Array.from({ length: 12 }, (_, index) => `2025-${String(index + 1).padStart(2, '0')}`)]]) {
    const period = periodContaining(kind, month)
    const found = comparedPeriod('previous', { kind: 'calendar', period })
    assert.equal(found.label, label)
    assert.equal(found.label, previousPeriod(period).label, 'the table’s previous period')
    assert.deepEqual(months(found), expected)
    assert.equal(found.why, undefined)
  }
  // The shown period names its dates: the first to the last day of its months.
  assert.deepEqual(shownPeriod({ kind: 'calendar', period: periodContaining('quarter', '2026-11') }).dates, { from: '2026-10-01', to: '2026-12-31' })
  // A Date range of 45 days: the 45 days just before, as previousRange.
  const range = { from: '2026-10-01', to: '2026-11-14' }
  assert.equal(rangeDays(range), 45)
  const before = comparedPeriod('previous', { kind: 'range', range })
  assert.deepEqual(before.dates, previousRange(range))
  assert.deepEqual(before.dates, { from: '2026-08-17', to: '2026-09-30' })
  assert.equal(rangeDays(before.dates), 45)
  assert.deepEqual(before.slices, rangeSlices(before.dates))
  assert.equal(before.label, '17 Aug 2026 – 30 Sept 2026'.replace('Sept', new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(new Date('2026-09-15T00:00:00Z'))))
  // A PI: the PI with known dates that starts last before it; none — the reason.
  const pis = [
    { pi: 'PI 26.4', label: 'PI 26.4', span: span('2026-09-10', '2026-11-11') },
    { pi: 'PI 26.3', label: 'PI 26.3', span: span('2026-06-25', '2026-09-09') },
    { pi: 'PI 26.2', label: 'PI 26.2' },
    { pi: 'PI 25.4', label: 'PI 25.4', span: span('2025-09-11', '2025-11-12') },
  ]
  const target = { kind: 'pi', pi: pis[0], pis }
  assert.equal(comparedPeriod('previous', target).label, 'PI 26.3')
  assert.deepEqual(comparedPeriod('previous', target).dates, { from: '2026-06-25', to: '2026-09-09' })
  const first = comparedPeriod('previous', { kind: 'pi', pi: pis[3], pis })
  assert.equal(first.slices.length, 0)
  assert.match(first.why, /No earlier PI with known dates/)
})

test('QV-101: Same period last year — the same months, the same days (29 February → 28 February) and the PI a year earlier by its dates (TC-QV-91)', () => {
  assert.equal(yearEarlierMonth('2026-11'), '2025-11')
  assert.equal(yearEarlierMonth('2026-01'), '2025-01')
  assert.deepEqual(months(comparedPeriod('year', { kind: 'calendar', period: periodContaining('month', '2026-11') })), ['2025-11'])
  const quarter = comparedPeriod('year', { kind: 'calendar', period: periodContaining('quarter', '2026-11') })
  assert.equal(quarter.label, 'Q4 2025')
  assert.deepEqual(months(quarter), ['2025-10', '2025-11', '2025-12'])
  assert.equal(comparedPeriod('year', { kind: 'calendar', period: periodContaining('half', '2026-03') }).label, 'H1 2025')
  // A Year: the year before, the same as Previous period.
  const year = periodContaining('year', '2026-05')
  assert.deepEqual(comparedPeriod('year', { kind: 'calendar', period: year }), comparedPeriod('previous', { kind: 'calendar', period: year }))
  // Across a leap year: 29 February 2028 → 28 February 2027; a range over it is a day shorter a year earlier.
  assert.equal(yearEarlierDay('2028-02-29'), '2027-02-28')
  assert.equal(yearEarlierDay('2025-03-01'), '2024-03-01')
  const leap = { from: '2028-02-01', to: '2028-02-29' }
  assert.deepEqual(yearEarlierRange(leap), { from: '2027-02-01', to: '2027-02-28' })
  assert.equal(rangeDays(yearEarlierRange(leap)), rangeDays(leap) - 1)
  // Into a leap year the days stay the same days: 1 Feb – 1 Mar 2025 → 1 Feb – 1 Mar 2024 (one day longer, the 29th).
  assert.deepEqual(yearEarlierRange({ from: '2025-02-01', to: '2025-03-01' }), { from: '2024-02-01', to: '2024-03-01' })
  // A range of 45 days: the same 45 days a year earlier, sliced by month as the range itself.
  const range = comparedPeriod('year', { kind: 'range', range: { from: '2026-10-01', to: '2026-11-14' } })
  assert.deepEqual(range.dates, { from: '2025-10-01', to: '2025-11-14' })
  assert.deepEqual(range.slices, [{ month: '2025-10' }, { month: '2025-11', days: { from: '2025-11-01', to: '2025-11-14' } }])
  // A PI: the PI whose dates hold the day one year before its middle day; none known — the reason, nothing counted.
  assert.equal(middleDay({ start: '2026-09-10', end: '2026-11-11' }), '2026-10-11')
  const pis = [
    { pi: 'PI 26.4', label: 'PI 26.4', span: span('2026-09-10', '2026-11-11') },
    { pi: 'PI 26.3', label: 'PI 26.3', span: span('2026-06-25', '2026-09-09') },
    { pi: 'PI 25.4', label: 'PI 25.4', span: span('2025-09-11', '2025-11-12') },
  ]
  const found = comparedPeriod('year', { kind: 'pi', pi: pis[0], pis })
  assert.equal(found.label, 'PI 25.4')
  assert.deepEqual(found.dates, { from: '2025-09-11', to: '2025-11-12' })
  assert.deepEqual(months(found), ['2025-09', '2025-10'], 'its months by the 15th-day rule')
  const missing = comparedPeriod('year', { kind: 'pi', pi: pis[1], pis })
  assert.equal(missing.slices.length, 0)
  assert.match(missing.why, /No PI with known dates holds .*2025, one year before the middle of PI 26\.3\./)
})

test('QV-101: the change — Δ and % of the period compared with, "—" when its count is 0 (TC-QV-91)', () => {
  assert.deepEqual(countChange(6, 4), { delta: 2, percent: 50 })
  assert.deepEqual(countChange(3, 4), { delta: -1, percent: -25 })
  assert.deepEqual(countChange(5, 0), { delta: 5, percent: null })
  assert.deepEqual(countChange(1, 3), { delta: -2, percent: -66.7 })
  assert.equal(deltaText(countChange(6, 4)), '+2')
  assert.equal(deltaText(countChange(3, 4)), '−1')
  assert.equal(deltaText(countChange(4, 4)), '±0')
  assert.equal(percentText(countChange(6, 4)), '+50%')
  assert.equal(percentText(countChange(1, 3)), '−66.7%')
  assert.equal(percentText(countChange(4, 4)), '0%')
  assert.equal(percentText(countChange(5, 0)), '—')
  assert.equal(percentText(countChange(0, 0)), '—')
})

test('QV-101: the groups are the period table’s rows — Completed and Supported per stream, All streams over the streams counted (TC-QV-91)', () => {
  const now = [{ name: 'DP', releases: ['A 1', 'B 2'], documents: 0, supported: ['A 1', 'B 2', 'C 3'] }, { name: 'Content', releases: ['M 1'], documents: 4 }, { name: 'S&S IT', releases: ['R 1', 'R 2'], documents: 0 }]
  const before = [{ name: 'DP', releases: ['A 0'], documents: 0, supported: ['A 0'] }, { name: 'S&S IT', releases: ['R 0'], documents: 0 }, { name: 'IOCC', releases: ['X 1'], documents: 2 }]
  const rows = periodComparison(now, before)
  const groups = compareGroups(rows, (name) => name !== 'S&S IT')
  assert.deepEqual(groups.map((group) => group.name), ['DP', 'Content', 'S&S IT', 'IOCC', 'All streams'])
  assert.deepEqual(groups[0], { name: 'DP', all: false, counted: true, completed: [2, 1], supported: [3, 1] })
  assert.deepEqual(groups[1], { name: 'Content', all: false, counted: true, completed: [1, 0] }, 'no Supported for a stream without one — never its documents')
  assert.equal(groups[2].counted, false)
  // All streams: the counted streams only, as the table's Total.
  const total = rows.filter((row) => row.name !== 'S&S IT')
  assert.deepEqual(groups[4], { name: 'All streams', all: true, counted: true, completed: [total.reduce((sum, row) => sum + row.releases, 0), total.reduce((sum, row) => sum + row.previousReleases, 0)], supported: [3, 1] })
  assert.deepEqual(groups[4].completed, [3, 2])
})

test('QV-102: Compare with is remembered as { with } — only previous or year are read, the default is Previous period (TC-QV-91)', () => {
  assert.equal(compareViewKey, 'pulse-compare')
  assert.equal(defaultCompare, 'previous')
  assert.deepEqual(compareOptions.map((option) => option.label), ['Previous period', 'Same period last year'])
  assert.equal(readCompare({ with: 'year' }), 'year')
  assert.equal(readCompare({ with: 'previous' }), 'previous')
  for (const value of [null, undefined, 'year', ['year'], {}, { with: 'YEAR' }, { with: 1 }]) assert.equal(readCompare(value), undefined)
})

test('QV-130: Periods 3 — two steps back with Previous period, two years back with Same period last year; a PI with none says why; the remembered count (TC-QV-116)', () => {
  const quarter = { kind: 'calendar', period: periodContaining('quarter', '2027-01') }
  assert.deepEqual(comparedPeriods('previous', quarter, 2).map((period) => period.label), ['Q4 2026', 'Q3 2026'])
  assert.deepEqual(comparedPeriods('year', quarter, 2).map((period) => period.label), ['Q1 2026', 'Q1 2025'])
  assert.deepEqual(comparedPeriods('previous', quarter, 1), [comparedPeriod('previous', quarter)])
  const range = { kind: 'range', range: { from: '2026-10-01', to: '2026-11-14' } }
  const [one, two] = comparedPeriods('previous', range, 2)
  assert.deepEqual(one.dates, previousRange(range.range))
  assert.deepEqual(two.dates, previousRange(one.dates))
  assert.deepEqual(comparedPeriods('year', range, 2)[1].dates, { from: '2024-10-01', to: '2024-11-14' })
  const pis = [
    { pi: 'PI 26.4', label: 'PI 26.4', span: span('2026-09-10', '2026-11-11') },
    { pi: 'PI 26.3', label: 'PI 26.3', span: span('2026-06-25', '2026-09-09') },
    { pi: 'PI 26.2', label: 'PI 26.2', span: span('2026-04-09', '2026-06-24') },
  ]
  const pi = { kind: 'pi', pi: pis[0], pis }
  assert.deepEqual(comparedPeriods('previous', pi, 2).map((period) => period.label), ['PI 26.3', 'PI 26.2'])
  const short = comparedPeriods('previous', { kind: 'pi', pi: pis[1], pis }, 2)
  assert.equal(short[0].label, 'PI 26.2')
  assert.equal(short[1].slices.length, 0)
  assert.match(short[1].why, /No PI with known dates before PI 26\.2/)
  assert.equal(periodsViewKey, 'pulse-periods')
  assert.equal(defaultPeriodsCount, 2)
  assert.equal(readPeriodsCount({ count: 3 }), 3)
  assert.equal(readPeriodsCount({ count: 2 }), 2)
  for (const bad of [{ count: 4 }, { count: '3' }, [3], null, 'x', { count: 1 }]) assert.equal(readPeriodsCount(bad), undefined)
})
