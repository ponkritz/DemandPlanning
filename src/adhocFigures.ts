import { formatInteger } from './format.ts'
// CAP-86, MYD-32, ACT-53 (product owner, 12 Dec 2026: "highlight the ad-hoc plan and Actual separately and also show a %
// of Ad-Hoc plan and Actual.. we would like to monitor it."): the ad-hoc share of a scope's planned and actual hours.
// Ad-hoc planned (h) = the Original Estimate and ad-hoc actual (h) = the Completed Work of the month Time Writing Tasks
// tagged ad-hoc (MON-20, MON-26) among the hours the page already counts; they stay inside the totals. Pure — the pages,
// the CSV export and the tests share one rule.

// The ad-hoc tag the app writes on a Task created after its month's planning has locked (MON-20), in any letter case.
export const isAdhocTagged = (tags: string | undefined) => (tags ?? '').split(';').some((tag) => tag.trim().toLowerCase() === 'ad-hoc')
// CAP-79, HIS-05: a row of the imported Historical hours (not in Azure DevOps; it carries no ad-hoc mark).
export const isImportedRow = (item: { id: number; organization?: string }) => item.id < 0 && item.organization === 'history'

export interface AdhocInput {
  // All planned / actual hours of the scope (ad-hoc included) and the ad-hoc part of them.
  planned: number; actual: number; adhocPlanned: number; adhocActual: number
  // The month's hours come from imported history (CAP-79): no ad-hoc figures can be told (all "—").
  history?: boolean
}
// null = shown as "—": a share whose total is 0 h, or any figure of a month of imported history.
export interface AdhocFigures { plannedHours: number | null; actualHours: number | null; planShare: number | null; actualShare: number | null }

const share = (part: number, whole: number) => whole > 0 ? Math.round(part / whole * 1000) / 10 : null
const hours = (value: number) => Math.round(value * 100) / 100

export function adhocFigures({ planned, actual, adhocPlanned, adhocActual, history = false }: AdhocInput): AdhocFigures {
  if (history) return { plannedHours: null, actualHours: null, planShare: null, actualShare: null }
  return { plannedHours: hours(adhocPlanned), actualHours: hours(adhocActual), planShare: share(adhocPlanned, planned), actualShare: share(adhocActual, actual) }
}

// The ad-hoc part of some month Tasks' hours: Original Estimate and Completed Work of those tagged ad-hoc.
export function adhocHoursOf(tasks: readonly { tags?: string; originalEstimate?: number; completedWork?: number }[]) {
  let planned = 0, actual = 0
  for (const task of tasks) {
    if (!isAdhocTagged(task.tags)) continue
    planned += task.originalEstimate != null && Number.isFinite(task.originalEstimate) && task.originalEstimate > 0 ? task.originalEstimate : 0
    actual += task.completedWork != null && Number.isFinite(task.completedWork) && task.completedWork > 0 ? task.completedWork : 0
  }
  return { planned, actual }
}

// The texts of the figures: hours without a unit (the unit is in the label or header) and a share with one decimal.
export const adhocHoursText = (value: number | null) => value == null ? '—' : formatInteger(Number(value.toFixed(2)))
export const adhocShareText = (value: number | null) => value == null ? '—' : `${value.toFixed(1)}%`
// The hint of a tile: "12.5% of planned work" ("—" when the share cannot be told).
export const adhocShareHint = (value: number | null, of: string) => value == null ? `— of ${of}` : `${adhocShareText(value)} of ${of}`
