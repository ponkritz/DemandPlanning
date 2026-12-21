import type { CumulativeYear } from './cumulativeReleases.ts'
import type { PeriodEntries } from './pulsePeriods.ts'

// QV-110, QV-111 Pulse Check → Year: this year against last year, shown by default. Pure (tests/pulse-yoy.test.mjs); the
// counts are never worked out here a second time — the monthly lines take the period table's own entries (periodEntries,
// which periodStreams and so the table "Releases · {year} vs {last year}" are made of) and the cumulative lines take the
// cumulative years (cumulativeYear over the Month tabs' counts, monthCounts), one for each year.

// QV-110, QV-105 The month a release of a period counts in, per month: the LATEST month of the period it was counted in —
// one rule for the page's line chart and the Pulse Check workbook's Month column (a Counted releases row's months,
// periodReleaseRows), so both show the same numbers per month and the months add up to the period's Releases figure.
export const countedMonth = (months: readonly string[]) => [...months].sort().at(-1) ?? ''
// The same over a release's hits (periodEntries): the index of its latest month.
export const countedMonthIndex = (hits: readonly { month: number }[]) => Math.max(-1, ...hits.map((hit) => hit.month))

// QV-110 Completed releases per month: each release of a stream counted (QV-66) once, in its counted month (the latest
// month of the year it is counted in) — so a release seen in two months counts once, as in the table, and the twelve
// months add up to the table's Total of the year. A month from elapsed on (a month still to come) is empty (null).
export function monthlyOnce(entries: PeriodEntries[], counted: (name: string) => boolean, months: number, elapsed = months): (number | null)[] {
  const counts = Array.from({ length: months }, () => 0)
  for (const stream of entries) if (counted(stream.name)) for (const release of stream.releases) {
    const at = countedMonthIndex(release.hits)
    if (at >= 0 && at < months) counts[at] += 1
  }
  return counts.map((value, index) => index < elapsed ? value : null)
}
export interface YoyMonthly { months: string[]; now: (number | null)[]; before: (number | null)[]; elapsed: number; nowTotal: number; beforeTotal: number }
export function yoyMonthly(months: string[], now: PeriodEntries[], before: PeriodEntries[], counted: (name: string) => boolean, elapsed = months.length): YoyMonthly {
  const sum = (values: (number | null)[]) => values.reduce<number>((total, value) => total + (value ?? 0), 0)
  const nowLine = monthlyOnce(now, counted, months.length, elapsed), beforeLine = monthlyOnce(before, counted, months.length)
  return { months, now: nowLine, before: beforeLine, elapsed, nowTotal: sum(nowLine), beforeTotal: sum(beforeLine) }
}

// QV-111 Cumulative, two years: month by month (January to December) the All streams running total of this year and of
// last year — each the total line of its cumulative year (cumulativeYear) — with each year's total so far: this year's at the
// current month, last year's at December. A month still to come is empty (null) on this year's line.
export interface YoyCumulative { months: string[]; now: (number | null)[]; before: (number | null)[]; nowMonthly: (number | null)[]; beforeMonthly: (number | null)[]; elapsed: number; nowTotal: number; beforeTotal: number }
export function yoyCumulative(current: CumulativeYear, previous: CumulativeYear): YoyCumulative {
  const end = (year: CumulativeYear) => year.elapsed > 0 ? year.total.cumulative[year.elapsed - 1] ?? 0 : 0
  return { months: current.months, now: current.total.cumulative, before: previous.total.cumulative, nowMonthly: current.total.monthly, beforeMonthly: previous.total.monthly, elapsed: current.elapsed, nowTotal: end(current), beforeTotal: end(previous) }
}
