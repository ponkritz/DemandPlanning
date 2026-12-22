import { monthDays, type DayRange } from './businessTime.ts'
import { formatInteger } from './format.ts'

// QV-80…QV-83 Pulse Check by PI and Date range: the range's months and the days kept of each, its check, the range just
// before it, and the Period choice as it is saved. Pure (tests/pulse-range.test.mjs); the page and the stream functions
// count with these slices (releaseOverview.ts defaultStreamReleases, the days of a month).

// QV-80: at most 3 years, From and To included.
export const maxRangeDays = 1096
const plainDay = /^\d{4}-\d{2}-\d{2}$/
// A real calendar day written YYYY-MM-DD (not 2026-02-30).
export const isDay = (value: unknown): value is string => { if (typeof value !== 'string' || !plainDay.test(value)) return false; const at = new Date(`${value}T00:00:00Z`); return Number.isFinite(at.getTime()) && at.toISOString().slice(0, 10) === value }
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000
const dayAt = (number: number) => new Date(number * 86_400_000).toISOString().slice(0, 10)
// The number of days of a range, both ends included.
export const rangeDays = (range: DayRange) => dayNumber(range.to) - dayNumber(range.from) + 1
// Why a range cannot be counted ('' when it can).
export function rangeProblem(from: string, to: string): string {
  if (!from && !to) return 'Choose a From and a To date.'
  if (!isDay(from)) return from ? 'From is not a date.' : 'Choose a From date.'
  if (!isDay(to)) return to ? 'To is not a date.' : 'Choose a To date.'
  if (to < from) return 'To is before From: choose a To date on or after From.'
  if (rangeDays({ from, to }) > maxRangeDays) return `The range is longer than 3 years (${formatInteger(maxRangeDays)} days): choose a shorter range.`
  return ''
}
// A calendar month (YYYY-MM) as a range of days: the first to the last day.
export const monthRange = (month: string): DayRange => ({ from: `${month}-01`, to: new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10) })
// QV-81: the months a range touches, each with the days of it in the range (undefined: the whole month, counted and
// cached exactly as the month itself, so whole months count as the Quarter view counts them).
export interface RangeSlice { month: string; days?: DayRange }
export function rangeSlices(range: DayRange): RangeSlice[] {
  const slices: RangeSlice[] = []
  const at = new Date(`${range.from.slice(0, 7)}-01T00:00:00Z`)
  while (at.toISOString().slice(0, 7) <= range.to.slice(0, 7)) {
    const month = at.toISOString().slice(0, 7), days = monthDays(month, range)
    slices.push(days ? { month, days } : { month })
    at.setUTCMonth(at.getUTCMonth() + 1)
  }
  return slices
}
// QV-81: the range of the same number of days just before (1–15 Dec → 16–30 Nov).
export function previousRange(range: DayRange): DayRange {
  const from = dayNumber(range.from)
  return { from: dayAt(from - rangeDays(range)), to: dayAt(from - 1) }
}
// How many days of the range have passed by today (today included); the whole range when it is over.
export const daysElapsed = (range: DayRange, today: string) => today < range.from ? 0 : today >= range.to ? rangeDays(range) : rangeDays({ from: range.from, to: today })
// QV-83: the period in the Export's file name ("2026-12-01 to 2026-12-15"), from checked days only.
export const rangeFileLabel = (range: DayRange) => `${range.from} to ${range.to}`

// QV-80: the Period choice as saved (personal views 'pulse', else this browser). Month, Quarter, Half-year, Year with the
// period's key; PI with the PI's name; Date range with From and To. Anything that cannot be read falls back to Month.
export type PulsePeriodKind = 'month' | 'quarter' | 'half' | 'year' | 'pi' | 'range'
export interface PulsePeriodChoice { kind: PulsePeriodKind; key: string; from?: string; to?: string }
export const monthChoice: PulsePeriodChoice = { kind: 'month', key: '' }
export function readPulsePeriod(value: unknown): PulsePeriodChoice {
  if (!value || typeof value !== 'object') return monthChoice
  const saved = value as { kind?: unknown; key?: unknown; from?: unknown; to?: unknown }
  const key = typeof saved.key === 'string' && saved.key.length <= 200 ? saved.key : ''
  if (saved.kind === 'month' || saved.kind === 'quarter' || saved.kind === 'half' || saved.kind === 'year') return { kind: saved.kind, key }
  // A PI by its name ('' : the current PI); a PI no longer listed falls back to Month on the page, once the PIs are read.
  if (saved.kind === 'pi') return { kind: 'pi', key }
  if (saved.kind === 'range') return isDay(saved.from) && isDay(saved.to) && !rangeProblem(saved.from, saved.to) ? { kind: 'range', key: '', from: saved.from, to: saved.to } : monthChoice
  return monthChoice
}

// QV-102: Pulse Check's Compare with (the period-over-period chart, QV-101) — Previous period or Same period last year,
// remembered per person: the personal views entry `pulse-compare` ({ "with": "previous" | "year" }), in this browser
// without personal views. Anything else reads as the default, Previous period.
export type CompareWith = 'previous' | 'year'
export const compareViewKey = 'pulse-compare'
export const defaultCompare: CompareWith = 'previous'
export function readCompare(value: unknown): CompareWith | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const chosen = (value as { with?: unknown }).with
  return chosen === 'previous' || chosen === 'year' ? chosen : undefined
}

// QV-130: how many periods Pulse Check's line charts show — 2 (the period and the one it is compared with, the default)
// or 3 (and the one before that) — remembered per person: the personal views entry `pulse-periods` ({ "count": 2 | 3 }),
// in this browser without personal views. Anything else reads as the default, 2.
export type PeriodsCount = 2 | 3
export const periodsViewKey = 'pulse-periods'
export const defaultPeriodsCount: PeriodsCount = 2
export function readPeriodsCount(value: unknown): PeriodsCount | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const chosen = (value as { count?: unknown }).count
  return chosen === 2 || chosen === 3 ? chosen : undefined
}
