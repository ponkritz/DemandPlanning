import type { Viewer } from './menuLayout.ts'
import { fieldsDataset, type SourceField } from './dashboardSources.ts'
import type { Dataset } from './dashboardPages.ts'

// PGB-39 Insights of a built-in page: charts the team adds to a page of the app itself (Team Capacity first), over that
// page's own rows, kept in one shared file in the Git data repository — dashboards/builtin-<page>.json, a dashboard file
// (DSH-08: blocks with their size and place on the 12-column grid, CHT-47) whose blocks read the data source
// 'builtin:<page>'. The rows are the page's rows as the viewer sees them (its period and filters), worked out by the page
// from its own model — nothing but the blocks' settings is saved. A new built-in page adds its id and its rows here.
// Kept free of React so that every rule is tested on its own (tests/page-tabs.test.mjs).

// PIR-225: PI Review's Summary tab ('pireviewsummary') — its charts over the per-person rows of the chosen PI.
export type BuiltinPage = 'teamcapacity' | 'pireviewsummary'
export const builtinPages: Record<BuiltinPage, string> = { teamcapacity: 'Team Capacity', pireviewsummary: 'PI Review summary' }
// What the rows of each page are, for the Insights panel's ⓘ.
export const builtinRowsText: Record<BuiltinPage, string> = {
  teamcapacity: 'the team members of the month as the table above shows them (its filters apply)',
  pireviewsummary: 'the people of the chosen PI as the Summary table above shows them (one row per Assigned To)',
}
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

// ---- PI Review summary (PIR-223…PIR-225): one row per person of the chosen PI ----
// Only the row figures of the Summary table; the chart file holds the blocks' settings, never these rows.
export interface PiReviewSummaryChartRow { person: string; features: number; reviewed: number; pending: number; notRead: number; percent: number | null; moves: number; lastReview: string }
export const piReviewSummaryFields: SourceField[] = [
  { id: 'person', name: 'Person', type: 'category' },
  { id: 'features', name: 'Features', type: 'number' },
  { id: 'reviewed', name: 'Reviewed', type: 'number' },
  { id: 'pending', name: 'Pending', type: 'number' },
  { id: 'notRead', name: 'Not read', type: 'number' },
  { id: 'percent', name: 'Complete (%)', type: 'number' },
  { id: 'moves', name: 'Moves to next PI (Yes)', type: 'number' },
  { id: 'lastReview', name: 'Last review', type: 'date' },
]
export function piReviewSummaryDataset(rows: readonly PiReviewSummaryChartRow[], piText: string): Dataset {
  return fieldsDataset(builtinSource('pireviewsummary'), 'PI Review summary', 'this page', `The people of ${piText || 'the chosen PI'} as the Summary table shows them`, piReviewSummaryFields, rows.map((row) => ({ key: row.person, cells: {
    person: row.person, features: String(row.features), reviewed: String(row.reviewed), pending: String(row.pending), notRead: String(row.notRead),
    percent: row.percent == null ? '' : String(row.percent), moves: String(row.moves), lastReview: row.lastReview.slice(0, 10),
  } })))
}
