import { entryOf, sourceEntries, type SourceEntry, type SourceInput } from './dashboardSources.ts'
import { hoursLinesCached } from './dashboardHours.ts'
import { defaultStreamReleases } from './releaseOverview.ts'
import { periodMonths, type Period } from './dashboard.ts'
import type { DayRange } from './businessTime.ts'
import { piReviewSources } from './builtinInsights.ts'
import type { Dataset } from './dashboardPages.ts'
import type { Area } from './access.ts'

// PIS-14…PIS-18: PI Review → Summary as a dashboard — its blocks read, besides the six sources of PIS-01 (the people rows,
// Tool Validations, releases), every other source of My dashboard's registry (dashboardSources.ts: On-Demand table pages,
// Time Writing hours, Azure DevOps work, capacity, KPI tracker, historical hours, Windchill exports, the app's Azure DevOps
// queries), with the registry's own area rules (fail closed). A personal My view (azm:…) is left out: the Summary is shared.
// The same input serves the panel (the viewer's rights) and the meeting build (the builder's rights, PIS-07).
// Kept free of React so that every rule is tested on its own (tests/pi-summary-dashboard.test.mjs).

// What the app has loaded, as My dashboard reads it (MYD-15) — everything but the months, the day and the six sources.
export type SiteInput = Omit<SourceInput, 'months' | 'today' | 'hours' | 'releases' | 'tools'> & {
  releases: Omit<SourceInput['releases'], 'streamsOf' | 'excluded' | 'days'>
}
const six = new Set<string>(piReviewSources)
// PIS-14: the keys the Summary offers from the registry: not the six (they are built by piReviewDatasets), not a personal My view.
export const isSummaryExtra = (key: string) => !six.has(key) && !key.startsWith('azm:')

// PIS-14: the registry's sources over the months (the period of PIS-15); wanted(key): the rows worked out (a used source);
// days (PIS-13): at the PI's period the release sources count only the PI's days (the sources counted per month: whole months).
export function summaryEntries(site: SiteInput, months: string[], today: string, wanted: (key: string) => boolean = () => true, days?: DayRange): SourceEntry[] {
  const { state, profiles } = site.releases
  const input: SourceInput = {
    ...site, months, today,
    hours: (allowed) => allowed ? hoursLinesCached(site.items, months, today, site.settings) : [],
    releases: { ...site.releases, streamsOf: (month, range) => defaultStreamReleases(state, profiles, month, undefined, range), excluded: [], ...(days ? { days } : {}) },
  }
  return sourceEntries(input, (key) => isSummaryExtra(key) && wanted(key)).filter((entry) => isSummaryExtra(entry.dataset.key))
}

// PIS-14: a block's dataset — one of the six (fail closed there), else the registry's entry (entryOf: "Not available for your
// role." for a kind the role cannot see, a removed page says so), never another source's rows.
export function summarySourceOf(datasets: readonly Dataset[], entries: readonly SourceEntry[], key: string, sees: (area: Area) => boolean): Dataset {
  return datasets.find((dataset) => dataset.key === key) ?? entryOf([...entries], key, sees).dataset
}

// PIS-15: the period of the Summary's blocks — by default the PI's months (Year / Quarter / Month as on My dashboard, MYD-24);
// a choice of the viewer is kept for that PI only, in this visit, and is never saved. At the PI's period a block with a Date
// column is limited to the PI's start and finish day, as on its slide (PIS-06).
// PIS-15: the people rows of the Summary are already the chosen PI's — never limited by the period (PIS-06), on the panel.
export const periodApplies = (key: string) => key !== 'builtin:pireviewsummary'
export function piPeriod(months: readonly string[]): Period {
  return { years: [...new Set(months.map((month) => Number(month.slice(0, 4))))].sort((a, b) => a - b), quarters: [], months: [...months].sort() }
}
// piMonths: every month the PI's dates touch (spanMonths, PIS-13).
export function summaryPeriod(chosen: Period | null, piMonths: readonly string[], currentYear: number): { period: Period; months: string[]; atPi: boolean } {
  if (!chosen) return { period: piPeriod(piMonths), months: [...piMonths].sort(), atPi: true }
  return { period: chosen, months: periodMonths(chosen, currentYear), atPi: false }
}
