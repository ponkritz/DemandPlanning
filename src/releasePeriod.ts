import { isDay, maxRangeDays, rangeProblem, rangeSlices, type RangeSlice } from './pulseRange.ts'
import { piMonths, spanDays, type PiSpan } from './piSpan.ts'
import { periodEntries } from './pulsePeriods.ts'
import { releasesOnDays } from './windchillReleases.ts'
import { dpMilestones, dpMonthCounts, uniqueReleases, type CountedMilestone } from './dpMilestones.ts'
import { formatShortDate, monthName, formatInteger } from './format.ts'
import type { DayRange } from './businessTime.ts'
import type { AzureWorkItem } from './domain'
import type { CountedRelease, ReleaseStream } from './releaseOverview.ts'

// QV-84…QV-86 Release pages by PI and Date range: the period chosen in a Release page's source bar — Selected month, PI,
// Date range or All months — as saved per person and page, and what it counts. Pure (tests/release-pages-range.test.mjs);
// the counting itself is Pulse Check's (QV-80…QV-82: the slices of pulseRange.ts, each stream's day clip and
// periodEntries), so a Release page and Pulse Check give the same numbers for the same period.

// 'months' (CAP-123): Year / Quarter / Month, offered on Team Capacity only (useReleasePeriod's months).
export type ReleasePeriodKind = 'month' | 'months' | 'pi' | 'range' | 'all'
export interface ReleasePeriodChoice { kind: ReleasePeriodKind; key: string; from?: string; to?: string }
// The default (UI-STANDARDS §12): the month in the top bar.
export const selectedMonth: ReleasePeriodChoice = { kind: 'month', key: '' }
// Remembered in this browser, per page (QV-84; a per-viewer convenience like the chosen tab).
export const releasePeriodKey = (page: string) => `release-period:${page}`
// The saved choice, checked on read: anything that cannot be read (another shape, a Pulse Check Quarter, a wrong range)
// opens Selected month.
export function readReleasePeriod(value: unknown): ReleasePeriodChoice {
  if (!value || typeof value !== 'object') return selectedMonth
  const saved = value as { kind?: unknown; key?: unknown; from?: unknown; to?: unknown }
  if (saved.kind === 'all' || saved.kind === 'months') return { kind: saved.kind, key: '' }
  // A PI by its name ('' : the current PI); a PI no longer listed is explained on the page, once the PIs are read.
  if (saved.kind === 'pi') return { kind: 'pi', key: typeof saved.key === 'string' && saved.key.length <= 200 ? saved.key : '' }
  if (saved.kind === 'range') return isDay(saved.from) && isDay(saved.to) && !rangeProblem(saved.from, saved.to) ? { kind: 'range', key: '', from: saved.from, to: saved.to } : selectedMonth
  return selectedMonth
}

// The period a Release page counts. kind: what is shown — a PI that cannot be counted shows the selected month (problem
// says why). slices: the months of the tiles (the header month for Selected month and All months, QV-72). range: the
// days of a PI or Date range (one run of days: a PI's months follow each other), undefined for the other two.
export interface ReleasePeriod { kind: ReleasePeriodKind; label: string; slices: RangeSlice[]; range?: DayRange; months?: string[]; problem?: string }
export interface PiChoice { label: string; span?: PiSpan; why: string }
const lastDay = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10)
export function releasePeriodOf(choice: ReleasePeriodChoice, month: string, pi?: PiChoice | 'loading'): ReleasePeriod {
  const header: ReleasePeriod = { kind: 'month', label: monthName(month), slices: [{ month }] }
  if (choice.kind === 'all') return { ...header, kind: 'all', label: 'All months' }
  if (choice.kind === 'range' && choice.from && choice.to) { const range = { from: choice.from, to: choice.to }; return { kind: 'range', label: `${formatShortDate(range.from)} – ${formatShortDate(range.to)}`, slices: rangeSlices(range), range } }
  if (choice.kind !== 'pi' || pi === 'loading') return header
  if (!pi) return { ...header, problem: 'No PI is known: the PIs come from the Time Writing connection’s iterations and the fetched items.' }
  if (!pi.span) return { ...header, problem: `${pi.label} cannot be counted. ${pi.why}` }
  // QV-82, SM-742: a PI longer than a Date range may be (absurd iteration dates) is not counted, so the page cannot hang.
  if (spanDays(pi.span) > maxRangeDays) return { ...header, problem: `${pi.label} cannot be counted: its dates span more than ${formatInteger(maxRangeDays)} days.` }
  // A PI counts its months — each month whose 15th day is inside its dates (PIR-55, PIR-243), as the PI deck does.
  const months = piMonths(pi.span)
  if (!months.length) return { ...header, problem: `${pi.label} cannot be counted: no month has its 15th day inside the PI’s dates.` }
  return { kind: 'pi', label: pi.label, slices: months.map((at) => ({ month: at })), range: { from: `${months[0]}-01`, to: lastDay(months[months.length - 1]) }, months }
}

// QV-84: a counting stream over the period's slices, as Pulse Check's period table counts it (periodEntries): each release
// once however many months it shows in, the supported releases by their key; the "Counted as" list merged by key
// (Completed when it is Completed in any slice). The release objects are the slices' own, so their details stay
// (releaseDetailOf).
export function periodStream(perSlice: ReleaseStream[][], name: string): ReleaseStream | undefined {
  const streams = perSlice.flatMap((slice) => slice.filter((stream) => stream.name === name))
  if (!streams.length) return undefined
  const entry = periodEntries(streams.map((stream) => [stream])).find((found) => found.name === name)
  const counted = new Map<string, CountedRelease>()
  for (const stream of streams) for (const release of stream.counted ?? []) {
    const known = counted.get(release.key)
    counted.set(release.key, known ? { ...known, completed: known.completed || release.completed, ids: [...new Set([...known.ids, ...release.ids])] } : { ...release, ids: [...release.ids] })
  }
  const first = streams[0], noData = streams.every((stream) => stream.noData) ? first.noData : undefined
  const supportedEntries = entry?.supported?.map((found) => found.hits[0].entry)
  return {
    id: first.id, name, fetchedAt: first.fetchedAt,
    releases: (entry?.releases ?? []).flatMap((found) => found.hits[0].release ? [found.hits[0].release] : []),
    documents: entry?.documents ?? 0, titles: streams.flatMap((stream) => stream.titles),
    ...(supportedEntries ? { supported: supportedEntries.length, supportedEntries } : first.supported !== undefined ? { supported: 0 } : {}),
    ...(first.counted ? { counted: [...counted.values()] } : {}),
    ...(noData ? { noData } : {}),
  }
}

// DP's milestones over the slices (the "Supported releases counted" list and the tile's hint): each slice's milestones by
// its own rule (dpMonthCounts with its days), the releases once.
export function dpPeriodCounts(items: AzureWorkItem[], slices: RangeSlice[]) {
  const milestones: CountedMilestone[] = slices.flatMap((slice) => dpMonthCounts(items, slice.month, undefined, slice.days).milestones)
  const byMilestone: Record<string, number> = Object.fromEntries(dpMilestones.map(([milestone]) => [milestone, 0]))
  for (const entry of milestones) byMilestone[entry.milestone] = (byMilestone[entry.milestone] ?? 0) + 1
  return { completed: uniqueReleases(milestones.filter((entry) => entry.milestone === 'DDT')), supported: uniqueReleases(milestones), milestones, byMilestone }
}

// A Windchill export's releases (and Content / Model Releases' Windchill part) with a document dated on a day of the
// range — each slice as Pulse Check reads it (releasesOnDays), each release once, in the export's order.
export function releasesInRange<T extends Parameters<typeof releasesOnDays>[0][number]>(releases: T[], dateColumn: string | undefined, range: DayRange): T[] {
  const found = new Set(rangeSlices(range).flatMap((slice) => releasesOnDays(releases, slice.month, dateColumn, slice.days)))
  return releases.filter((entry) => found.has(entry))
}
