import type { PeriodEntries } from './pulsePeriods.ts'
import { countChange, deltaText, percentText } from './pulseCompare.ts'

// QV-110, QV-128, QV-129, QV-130 Pulse Check's line charts of a period against the periods it is compared with (the Year
// view: this year against last year and, with Years 3, the year before; every other period but a Month: the period
// against the Previous period or the Same period last year and, with Periods 3, the one before that). Pure
// (tests/pulse-yoy.test.mjs); the counts are never worked out here a second time — each line takes its period's own
// entries (periodEntries over the period's slices, which periodStreams and so the table "Releases · {period} vs {previous}"
// are made of), and the cumulative lines are the running total of those monthly lines, nothing else.

// QV-110, QV-105 The month a release of a period counts in, per month: the LATEST month of the period it was counted in —
// one rule for the page's line charts and the Pulse Check workbook's Month column (a Counted releases row's months,
// periodReleaseRows), so both show the same numbers per month and the months add up to the period's Releases figure.
export const countedMonth = (months: readonly string[]) => [...months].sort().at(-1) ?? ''
// The same over a release's hits (periodEntries): the index of its latest month (slice).
export const countedMonthIndex = (hits: readonly { month: number }[]) => Math.max(-1, ...hits.map((hit) => hit.month))

// QV-110 Completed releases per month: each release of a stream counted (QV-66) once, in its counted month (the latest
// month of the period it is counted in) — so a release seen in two months counts once, as in the table, and the months
// add up to the table's Total of the period. A month from elapsed on (a month still to come) is empty (null).
export function monthlyOnce(entries: PeriodEntries[], counted: (name: string) => boolean, months: number, elapsed = months): (number | null)[] {
  const counts = Array.from({ length: months }, () => 0)
  for (const stream of entries) if (counted(stream.name)) for (const release of stream.releases) {
    const at = countedMonthIndex(release.hits)
    if (at >= 0 && at < months) counts[at] += 1
  }
  return counts.map((value, index) => index < elapsed ? value : null)
}

// One period of the chart: its label, its months (one per slice, in order) and its entries (periodEntries over the same
// slices); why: there is no such period to compare with (its line is empty and says why).
export interface PeriodInput { label: string; months: string[]; entries: PeriodEntries[]; why?: string }
// A line: per position (Month 1, 2, …) the count, null where the period has no such month or the month is still to come;
// total: the sum of the line (null: no period). The first line is the period shown.
export interface PeriodLine { label: string; months: string[]; values: (number | null)[]; total: number | null; why?: string }
// positions: the longest period's number of months (periods can differ: a PI of 3 months against one of 4, a Date range
// against the range before it); running: the period shown is still running (its line stops at the current month).
export interface PeriodLines { positions: number; running: boolean; lines: PeriodLine[] }

const sum = (values: (number | null)[]) => values.reduce<number>((total, value) => total + (value ?? 0), 0)

// QV-110, QV-129: the monthly lines — each period's releases once, in their latest month, by position. elapsed: the
// months of the period shown so far (the others are complete).
export function periodLines(periods: PeriodInput[], counted: (name: string) => boolean, elapsed = Number.POSITIVE_INFINITY): PeriodLines {
  const positions = Math.max(1, ...periods.map((period) => period.months.length))
  const lines = periods.map((period, index): PeriodLine => {
    if (period.why) return { label: period.label, months: period.months, values: Array.from({ length: positions }, () => null), total: null, why: period.why }
    const values = monthlyOnce(period.entries, counted, positions, Math.min(period.months.length, index === 0 ? elapsed : period.months.length))
    return { label: period.label, months: period.months, values, total: sum(values) }
  })
  return { positions, running: periods.length > 0 && elapsed < (periods[0]?.months.length ?? 0), lines }
}

// QV-128: the cumulative lines are the running total of the monthly lines — month by month the sum so far, so each line
// ends at its monthly line's total (the period table's Total); a month without a count (to come) stays empty.
export function cumulativeLines(data: PeriodLines): PeriodLines {
  return { ...data, lines: data.lines.map((line) => { let total = 0; return { ...line, values: line.values.map((value) => value == null ? null : (total += value)) } }) }
}


// The month's name ("2026-10" → "October").
export const monthName = (month: string) => new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))
// The months at a position, named once each: "January" (a Year against last year), "October / July" (Q4 against Q3).
export const positionName = (data: PeriodLines, index: number) => [...new Set(data.lines.map((line) => line.months[index]).filter((month): month is string => Boolean(month)).map(monthName))].join(' / ')
// Do the periods' months have other names at the same position (Q4 against Q3), so that the tooltip names each?
export const namesDiffer = (data: PeriodLines) => Array.from({ length: data.positions }, (_, index) => index).some((index) => positionName(data, index).includes(' / '))
export const changeText = (now: number, before: number) => { const found = countChange(now, before); return `${deltaText(found)} (${percentText(found)})` }

// QV-110, QV-128, QV-131 The Table view of a chart, and what its Export writes: one row per position (null: an empty
// month), the monthly chart with Change (the period shown against the first period compared with) and a Total row, the
// cumulative chart with each period's month and its running total.
export interface LinesTable { headers: string[]; rows: (string | number | null)[][]; total?: (string | number | null)[] }
export function linesTable(monthly: PeriodLines, cumulative?: PeriodLines): LinesTable {
  const [shown, compared] = monthly.lines
  const withChange = Boolean(compared && !compared.why)
  const change = (now: number | null | undefined, before: number | null | undefined) => now == null || before == null ? null : changeText(now, before)
  const positions = Array.from({ length: monthly.positions }, (_, index) => index)
  if (cumulative) return {
    headers: ['Month', ...monthly.lines.flatMap((line) => [`${line.label} month`, `${line.label} cumulative`])],
    rows: positions.map((index) => [positionName(monthly, index), ...monthly.lines.flatMap((line, at) => [line.values[index], cumulative.lines[at]?.values[index] ?? null])]),
  }
  return {
    headers: ['Month', ...monthly.lines.map((line) => line.label), ...(withChange ? ['Change'] : [])],
    rows: positions.map((index) => [positionName(monthly, index), ...monthly.lines.map((line) => line.values[index]), ...(withChange ? [change(shown?.values[index], compared?.values[index])] : [])]),
    total: ['Total', ...monthly.lines.map((line) => line.total), ...(withChange ? [change(shown?.total, compared?.total)] : [])],
  }
}
