import type { DayRange } from './businessTime.ts'
import { formatShortDate, formatInteger } from './format.ts'
import { piMonths, spanDays, type PiSpan } from './piSpan.ts'
import { periodContaining, previousPeriod, type PeriodChange, type PulsePeriod } from './pulsePeriods.ts'
import { maxRangeDays, monthRange, previousRange, rangeSlices, type CompareWith, type RangeSlice } from './pulseRange.ts'
export type { CompareWith } from './pulseRange.ts'

// QV-101, QV-102 Pulse Check's period-over-period chart: the period shown and the period it is compared with — the
// Previous period (the one the period table compares with: previousPeriod, previousRange, the PI before) or the Same
// period last year — and the change of each count. Pure (tests/pulse-compare.test.mjs); the counts themselves are the
// period table's (periodComparison over periodStreams), never worked out a second time here.

export const compareOptions: { key: CompareWith; label: string }[] = [{ key: 'previous', label: 'Previous period' }, { key: 'year', label: 'Same period last year' }]

// The period shown: a Month, Quarter, Half-year or Year (its months), a Date range (its days) or a PI (its months by
// the 15th-day rule, with its dates); pis — the PIs as the Period drop-down lists them.
export interface ComparePi { pi: string; label: string; span?: PiSpan }
export type CompareTarget = { kind: 'calendar'; period: PulsePeriod } | { kind: 'range'; range: DayRange } | { kind: 'pi'; pi: ComparePi & { span: PiSpan }; pis: ComparePi[] }
export interface ComparedPeriod { label: string; slices: RangeSlice[]; dates?: DayRange; why?: string }

const whole = (months: string[]): RangeSlice[] => months.map((month) => ({ month }))
const monthsDates = (months: string[]): DayRange => ({ from: monthRange(months[0]).from, to: monthRange(months[months.length - 1]).to })
const rangeLabel = (range: DayRange) => `${formatShortDate(range.from)} – ${formatShortDate(range.to)}`
const countable = (span: PiSpan | undefined): span is PiSpan => Boolean(span && spanDays(span) <= maxRangeDays)
const calendar = (period: PulsePeriod): ComparedPeriod => ({ label: period.label, slices: whole(period.months), dates: monthsDates(period.months) })
const piPeriod = (entry: ComparePi & { span: PiSpan }): ComparedPeriod => ({ label: entry.label, slices: whole(piMonths(entry.span)), dates: { from: entry.span.start, to: entry.span.end } })

// The same month a year earlier ("2026-11" → "2025-11").
export const yearEarlierMonth = (month: string) => `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`
// The same day a year earlier; 29 February becomes 28 February ("2028-02-29" → "2027-02-28").
export function yearEarlierDay(day: string): string {
  const year = Number(day.slice(0, 4)) - 1, rest = day.slice(5)
  return rest === '02-29' ? `${year}-02-28` : `${year}-${rest}`
}
// The same days a year earlier: From and To each a year back (so a range over 29 February is a day shorter).
export const yearEarlierRange = (range: DayRange): DayRange => ({ from: yearEarlierDay(range.from), to: yearEarlierDay(range.to) })
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000
const dayAt = (number: number) => new Date(number * 86_400_000).toISOString().slice(0, 10)
// The middle day of a PI's dates (the earlier one of two).
export const middleDay = (span: Pick<PiSpan, 'start' | 'end'>) => dayAt(Math.floor((dayNumber(span.start) + dayNumber(span.end)) / 2))

// The period shown.
export function shownPeriod(target: CompareTarget): ComparedPeriod {
  if (target.kind === 'calendar') return calendar(target.period)
  if (target.kind === 'range') return { label: rangeLabel(target.range), slices: rangeSlices(target.range), dates: target.range }
  return piPeriod(target.pi)
}

// The period compared with. Previous period: exactly what the period table compares with — the calendar period just
// before (Q1 2027 → Q4 2026), the range of the same number of days just before, the PI with known (countable) dates that
// starts last before this one. Same period last year: the same months a year earlier (Q4 2026 → Q4 2025; a Year: the
// year before, the same as Previous period), the same days a year earlier (29 February → 28 February), for a PI the PI
// with known dates that holds the day one year before this PI's middle day. why: there is none to compare with.
export function comparedPeriod(mode: CompareWith, target: CompareTarget): ComparedPeriod {
  return comparedPeriods(mode, target, 1)[0]
}

// QV-130: the periods compared with, one step at a time — count 1: the period compared with; count 2: also the one
// before that (Previous period: two periods back; Same period last year: two years back). A step with none to compare
// with is empty and says why, and so is every step after it.
export function comparedPeriods(mode: CompareWith, target: CompareTarget, count: number): ComparedPeriod[] {
  const found: ComparedPeriod[] = []
  if (target.kind === 'calendar') {
    let period = target.period
    for (let step = 0; step < count; step += 1) { period = mode === 'previous' ? previousPeriod(period) : periodContaining(period.kind, yearEarlierMonth(period.months[0])); found.push(calendar(period)) }
    return found
  }
  if (target.kind === 'range') {
    let range = target.range
    for (let step = 0; step < count; step += 1) { range = mode === 'previous' ? previousRange(range) : yearEarlierRange(range); found.push({ label: rangeLabel(range), slices: rangeSlices(range), dates: range }) }
    return found
  }
  const { pis } = target
  let pi: ComparePi & { span: PiSpan } | undefined = target.pi
  for (let step = 0; step < count; step += 1) {
    const from: ComparePi & { span: PiSpan } | undefined = pi
    if (!from) { found.push({ label: mode === 'previous' ? 'the PI before' : 'the PI a year earlier', slices: [], why: found[found.length - 1]?.why ?? 'No PI to compare with.' }); continue }
    if (mode === 'previous') {
      const earlier = pis.filter((entry) => countable(entry.span) && entry.span!.start < from.span.start).sort((a, b) => b.span!.start.localeCompare(a.span!.start))[0] as (ComparePi & { span: PiSpan }) | undefined
      pi = earlier
      found.push(earlier ? piPeriod(earlier) : { label: 'the PI before', slices: [], why: step === 0 ? 'No earlier PI with known dates.' : `No PI with known dates before ${from.label}.` })
    } else {
      const day = yearEarlierDay(middleDay(from.span))
      const year = pis.find((entry) => countable(entry.span) && entry.span.start <= day && day <= entry.span.end && entry.pi !== from.pi) as (ComparePi & { span: PiSpan }) | undefined
      pi = year
      found.push(year ? piPeriod(year) : { label: 'the PI a year earlier', slices: [], why: `No PI with known dates holds ${formatShortDate(day)}, one year before the middle of ${from.label}.` })
    }
  }
  return found
}

// The change of a count: the difference and the percentage of the base ('—' when the base is 0).
export interface CountChange { delta: number; percent: number | null }
export const countChange = (now: number, before: number): CountChange => ({ delta: now - before, percent: before === 0 ? null : Math.round((now - before) / before * 1000) / 10 })
export const deltaText = (change: CountChange) => change.delta === 0 ? '±0' : `${change.delta > 0 ? '+' : '−'}${Math.abs(change.delta)}`
export const percentText = (change: CountChange) => change.percent == null ? '—' : change.percent === 0 ? '0%' : `${change.percent > 0 ? '+' : '−'}${formatInteger(Math.abs(change.percent))}%`

// The chart's groups: each stream of the period table (its Completed — the releases — and its Supported, where the stream
// counts Supported releases), then "All streams", the sum over the streams counted. A stream the Streams filter leaves out
// (QV-66) keeps its group, marked, and stays out of All streams, as the table's Total.
export interface CompareGroup { name: string; all: boolean; counted: boolean; completed: [number, number]; supported?: [number, number] }
export function compareGroups(rows: PeriodChange[], counted: (name: string) => boolean): CompareGroup[] {
  const groups: CompareGroup[] = rows.map((row) => ({ name: row.name, all: false, counted: counted(row.name), completed: [row.releases, row.previousReleases], ...(row.supported != null ? { supported: [row.supported, row.previousSupported ?? 0] as [number, number] } : {}) }))
  const kept = groups.filter((group) => group.counted)
  const sum = (pick: (group: CompareGroup) => [number, number] | undefined, at: 0 | 1) => kept.reduce((total, group) => total + (pick(group)?.[at] ?? 0), 0)
  const anySupported = kept.some((group) => group.supported)
  return [...groups, { name: 'All streams', all: true, counted: true, completed: [sum((group) => group.completed, 0), sum((group) => group.completed, 1)], ...(anySupported ? { supported: [sum((group) => group.supported, 0), sum((group) => group.supported, 1)] as [number, number] } : {}) }]
}
