import type { Viewer } from './menuLayout.ts'
import { fieldsDataset, type SourceField } from './dashboardSources.ts'
import type { Dataset } from './dashboardPages.ts'

// PGB-39 Insights of a built-in page: charts the team adds to a page of the app itself (Team Capacity first), over that
// page's own rows, kept in one shared file in the Git data repository — dashboards/builtin-<page>.json, a dashboard file
// (DSH-08: blocks with their size and place on the 12-column grid, CHT-47) whose blocks read the data source
// 'builtin:<page>'. The rows are the page's rows as the viewer sees them (its period and filters), worked out by the page
// from its own model — nothing but the blocks' settings is saved. A new built-in page adds its id and its rows here.
// Kept free of React so that every rule is tested on its own (tests/page-tabs.test.mjs).

export type BuiltinPage = 'teamcapacity'
export const builtinPages: Record<BuiltinPage, string> = { teamcapacity: 'Team Capacity' }
export const builtinSource = (page: BuiltinPage) => `builtin:${page}`
export const builtinDashboardId = (page: BuiltinPage) => `builtin-${page}`

// Who builds them: the Tool Owner (“Manage pages and menu groups”) and the roles allowed “Build On-Demand Dashboards”
// (CON-107) — the right that builds every dashboard; fail closed without the roles file (CON-101).
export function builtinInsightsReason(viewer: Viewer, git: { connected: boolean; readOnly: boolean; isSample: boolean }, page: BuiltinPage): string {
  if (!git.connected) return `Connect Git storage (My settings → Servers and PATs) to add charts to ${builtinPages[page]}; they are shared through Git.`
  if (git.readOnly) return 'View only: your Git token can read but not save.'
  if (git.isSample) return 'Synthetic sample data is loaded. Saving to Git is disabled.'
  if (viewer.readOnly) return 'Read only: the access roles are not loaded yet.'
  if (viewer.viewingAs) return 'View as is on: nothing is saved.'
  return viewer.manager || viewer.can('dashboards.build') ? '' : `Only the Tool Owner and roles allowed “Build On-Demand Dashboards” add and arrange the charts of ${builtinPages[page]}. An Admin can change this in Admin → People & access → Role rights.`
}

// ---- Team Capacity (CAP-65…CAP-72): one row per team member of the top bar's month ----
export interface TeamCapacityChartRow {
  name: string; role?: string; region?: string; planStatus: string; actualStatus: string
  grossHours: number; ptoHours: number; holidayHours: number; sharedHours: number; capacityHours: number
  plannedHours: number; actualHours: number; remainingHours: number
}
export const teamCapacityFields: SourceField[] = [
  { id: 'member', name: 'Team member', type: 'category' },
  { id: 'role', name: 'Role', type: 'category' },
  { id: 'region', name: 'Region', type: 'category' },
  // CAP-84: 'status' is the Plan status (the id kept, so a saved insight on Status keeps working), beside the Actual status.
  { id: 'status', name: 'Plan status', type: 'category' },
  { id: 'actualStatus', name: 'Actual status', type: 'category' },
  { id: 'gross', name: 'Full capacity (h)', type: 'number' },
  { id: 'pto', name: 'PTO (h)', type: 'number' },
  { id: 'holiday', name: 'Holiday (h)', type: 'number' },
  { id: 'deductions', name: 'Standard deductions (h)', type: 'number' },
  { id: 'available', name: 'Available (h)', type: 'number' },
  { id: 'planned', name: 'Planned work (h)', type: 'number' },
  { id: 'gap', name: 'Free / gap (h)', type: 'number' },
  { id: 'actual', name: 'Actual work (h)', type: 'number' },
  { id: 'planUtil', name: 'Plan utilization (%)', type: 'number' },
  { id: 'actualUtil', name: 'Actual utilization (%)', type: 'number' },
]
const num = (value: number) => Number.isFinite(value) ? String(Math.round(value * 100) / 100) : ''
const util = (hours: number, capacity: number) => capacity > 0 ? num(hours / capacity * 100) : ''
// The rows the page shows (after its filters): the chart data is the table's.
export function teamCapacityDataset(rows: readonly TeamCapacityChartRow[], monthLabel: string): Dataset {
  return fieldsDataset(builtinSource('teamcapacity'), 'Team Capacity', 'this page', `The team members of ${monthLabel} as the table shows them, with its filters`, teamCapacityFields, rows.map((row) => ({ key: row.name, cells: {
    member: row.name, role: row.role ?? '', region: row.region ?? '', status: row.planStatus, actualStatus: row.actualStatus,
    gross: num(row.grossHours), pto: num(row.ptoHours), holiday: num(row.holidayHours), deductions: num(row.sharedHours), available: num(row.capacityHours),
    planned: num(row.plannedHours), gap: num(row.remainingHours), actual: num(row.actualHours),
    planUtil: util(row.plannedHours, row.capacityHours), actualUtil: util(row.actualHours, row.capacityHours),
  } })))
}
