import type { Tone } from './components/ui'
import type { Bands } from './dashboard.ts'
import type { CapacitySettings } from './capacity.ts'
import { adhocFigures, adhocHoursText, adhocShareText, type AdhocFigures } from './adhocFigures.ts'
import { formatDate } from './format.ts'
import type { teamCapacity, TeamCapacityStatus } from './teamCapacity.ts'

// MYD-33, MYD-34: the columns of Team Capacity's table (CAP-65…CAP-86) except Team member, defined once — Team Capacity and
// the My hours table of My dashboard both draw them (teamCapacityColumns.tsx), so their names, order, units, colours,
// tooltips and figures cannot differ. This file holds the figures and texts (no JSX, so a test can run them).
export type TeamCapacityRow = ReturnType<typeof teamCapacity>['rows'][number]

// What a status column's Pill shows (KB-241): Overloaded red, Balanced green, Capacity blue, No capacity grey; CAP-85:
// Planning not completed and Actuals not completed amber.
export const statusTone: Record<TeamCapacityStatus, Tone> = { 'Planning not completed': 'warning', 'Actuals not completed': 'warning', 'Overloaded': 'danger', 'Balanced': 'open', 'Capacity': 'info', 'No capacity': 'neutral' }
// A utilization in % (CAP-65): null without capacity.
export const utilOf = (hours: number, capacity: number) => capacity > 0 ? hours / capacity * 100 : null
// A table cell: the unit is in the header (UI-STANDARDS §5) — the share with one decimal, '—' without capacity.
export const share = (hours: number, capacity: number) => capacity > 0 ? Math.round(hours / capacity * 1000) / 10 : '—'
// CAP-69: the day the capacity is counted from and where it comes from.
export const countedFromText = (row: Pick<TeamCapacityRow, 'countedFrom' | 'countedFromSource' | 'profileName'>) => row.countedFromSource === 'none' ? 'Not set (no default)'
  : `${formatDate(row.countedFrom)} (${row.countedFromSource === 'default' ? 'default' : row.profileName ? `saved as ${row.profileName}` : 'own'})`
// CAP-86: the ad-hoc figures of a row (a month of imported Historical hours, CAP-79, carries no ad-hoc mark: "—").
export const rowAdhoc = (row: Pick<TeamCapacityRow, 'plannedHours' | 'actualHours' | 'adhocPlannedHours' | 'adhocActualHours' | 'history'>): AdhocFigures =>
  adhocFigures({ planned: row.plannedHours, actual: row.actualHours, adhocPlanned: row.adhocPlannedHours, adhocActual: row.adhocActualHours, history: row.history })

// What the hints of the two status columns need: the month's window and thresholds (the model of teamCapacity()).
export interface ColumnContext {
  settings: CapacitySettings
  planBelow: number
  actualsBelow: number
  actualsWindow: { from: string; until: string }
}
export const bandsOf = (settings: Pick<CapacitySettings, 'overloadedAt' | 'availableBelow'>): Bands => ({ overloadedAt: settings.overloadedAt, availableBelow: settings.availableBelow })

// CAP-84: beside the Actual status of a month that still runs (its band is not final).
export const monthOpenText = 'month not finished'
export const showsMonthOpen = (row: Pick<TeamCapacityRow, 'monthOpen' | 'actualStatus'>) => row.monthOpen && ['Overloaded', 'Balanced', 'Capacity'].includes(row.actualStatus)

export type ColumnKind = 'plain' | 'util' | 'status' | 'counted' | 'adhoc'
export interface ColumnSpec {
  id: string
  label: string
  hint?: string
  kind: ColumnKind
  align?: 'right'
  // CAP-80: false = not offered in Group by (Role, Region and the two statuses are).
  groupable?: false
  value: (row: TeamCapacityRow) => string | number | null
  // Group by's values for a text column ((blank) when '').
  shown?: (row: TeamCapacityRow) => string
  // The cell as text, also what a CSV / Excel export holds (neutralised as every cell).
  text: (row: TeamCapacityRow) => string | number
  // util: the hours and the capacity the Util cell is made of.
  util?: (row: TeamCapacityRow) => [number, number]
  // CAP-83: the cell is tinted with the band of the actual utilization (amber while the actuals are not completed).
  actualBlock?: boolean
}
const hoursColumn = (id: string, label: string, get: (row: TeamCapacityRow) => number, actualBlock?: boolean): ColumnSpec => ({ id, label, kind: 'plain', align: 'right', groupable: false, value: get, text: get, ...(actualBlock ? { actualBlock } : {}) })

// The columns in Team Capacity's order, without Team member.
export function teamCapacityColumnSpecs({ settings, planBelow, actualsBelow, actualsWindow }: ColumnContext): ColumnSpec[] {
  // CAP-84: the ⓘ of the Plan status and Actual status columns, with the month's window and thresholds.
  const bandsText = `the Utilization bands (Admin → Capacity & time): Overloaded above ${settings.overloadedAt}%, Capacity below ${settings.availableBelow}%, Balanced between`
  const planStatusHint = `Planning not completed: planned work below ${planBelow}% of the available hours, no planned work included (set in Utilization bands). Otherwise the plan utilization against ${bandsText}; No capacity without available hours.`
  const actualStatusHint = `Actuals not completed: actual work below ${actualsBelow}% of the month's planned work — checked only from ${formatDate(actualsWindow.from)} (the last seven days of the month) until the actuals closure on ${formatDate(actualsWindow.until)} (Month locks); set in Utilization bands. Otherwise the actual utilization against ${bandsText}; No capacity without available hours. “${monthOpenText}”: the month still runs, so the hours booked so far are compared with the whole month.`
  return [
    // CAP-80: Group by Role, Region, Plan status or Actual status (CAP-84) (no role / region: "(blank)", last).
    { id: 'role', label: 'Role', kind: 'plain', value: row => row.role ?? '—', shown: row => row.role ?? '', text: row => row.role ?? '—' },
    { id: 'region', label: 'Region', kind: 'plain', value: row => row.region ?? '—', shown: row => row.region ?? '', text: row => row.region ?? '—' },
    { id: 'countedFrom', label: 'Counted from', kind: 'counted', groupable: false, value: row => row.countedFrom ?? '', text: countedFromText },
    hoursColumn('gross', 'Full capacity (h)', row => row.grossHours),
    hoursColumn('pto', 'PTO (h)', row => row.ptoHours),
    hoursColumn('leave', 'Other leave (h)', row => row.leaveHours),
    hoursColumn('holiday', 'Holiday (h)', row => row.holidayHours),
    hoursColumn('deductions', 'Standard deductions (h)', row => row.sharedHours),
    hoursColumn('available', 'Available (h)', row => row.capacityHours),
    hoursColumn('planned', 'Planned work (h)', row => row.plannedHours),
    { id: 'planUtil', label: 'Plan utilization (%)', kind: 'util', align: 'right', groupable: false, value: row => share(row.plannedHours, row.capacityHours), text: row => share(row.plannedHours, row.capacityHours), util: row => [row.plannedHours, row.capacityHours] },
    hoursColumn('gap', 'Free / gap (h)', row => row.remainingHours),
    // CAP-84: Plan status after the plan figures (the id 'status' kept, so a saved view grouped by Status keeps working).
    { id: 'status', label: 'Plan status', hint: planStatusHint, kind: 'status', value: row => row.planStatus, text: row => row.planStatus },
    // CAP-86: the ad-hoc planned work and its share, after Plan status, in the ad-hoc colour.
    { id: 'adhocPlanned', label: 'Ad-hoc plan (h)', hint: 'Original Estimate of the month Tasks tagged ad-hoc (created after the planning lock), inside Planned work', kind: 'adhoc', align: 'right', groupable: false, value: row => rowAdhoc(row).plannedHours, text: row => adhocHoursText(rowAdhoc(row).plannedHours) },
    { id: 'adhocPlanShare', label: 'Ad-hoc plan (%)', hint: 'Ad-hoc plan ÷ Planned work; — when no work is planned', kind: 'adhoc', align: 'right', groupable: false, value: row => rowAdhoc(row).planShare, text: row => adhocShareText(rowAdhoc(row).planShare) },
    { ...hoursColumn('actual', 'Actual work (h)', row => row.actualHours, true) },
    { id: 'actualUtil', label: 'Actual utilization (%)', kind: 'util', align: 'right', groupable: false, actualBlock: true, value: row => share(row.actualHours, row.capacityHours), text: row => share(row.actualHours, row.capacityHours), util: row => [row.actualHours, row.capacityHours] },
    hoursColumn('actualFree', 'Actual free (h)', row => row.capacityHours - row.actualHours, true),
    // CAP-84: Actual status after the actual figures. KB-241: every status in its Pill tone.
    { id: 'actualStatus', label: 'Actual status', hint: actualStatusHint, kind: 'status', actualBlock: true, value: row => row.actualStatus, text: row => row.actualStatus },
    // CAP-86: the ad-hoc actual work and its share of the actual work.
    { id: 'adhocActual', label: 'Ad-hoc actual (h)', hint: 'Completed Work of the month Tasks tagged ad-hoc, inside Actual work', kind: 'adhoc', align: 'right', groupable: false, value: row => rowAdhoc(row).actualHours, text: row => adhocHoursText(rowAdhoc(row).actualHours) },
    { id: 'adhocActualShare', label: 'Ad-hoc actual (%)', hint: 'Ad-hoc actual ÷ Actual work; — when no work is recorded', kind: 'adhoc', align: 'right', groupable: false, value: row => rowAdhoc(row).actualShare, text: row => adhocShareText(rowAdhoc(row).actualShare) },
  ]
}
