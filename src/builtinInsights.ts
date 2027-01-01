import type { Viewer } from './menuLayout.ts'
import { completedSource, countedSource, fieldsDataset, releasesSource, sourceKinds, toolDatasets, toolExpirySource, toolMasterSource, type SourceField, type SourceInput, type ToolSourceInput } from './dashboardSources.ts'
import { missingDataset, piReviewSourcePattern, type Dataset, type DashboardBlock } from './dashboardPages.ts'
import type { Area } from './access.ts'
import { defaultInsightTopic, cleanTopic, cleanPage, insightTopicSuggestions, slideTitleOf } from './piMeetingInsights.ts'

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
  if (!git.connected) return `Connect Git storage (My settings → Connections) to add charts to ${builtinPages[page]}; they are shared through Git.`
  if (git.readOnly) return 'View only: your Git token can read but not save.'
  if (git.isSample) return 'Synthetic sample data is loaded. Saving to Git is disabled.'
  if (viewer.readOnly) return 'Read only: the access roles are not loaded yet.'
  if (viewer.viewingAs) return 'View as is on: nothing is saved.'
  return viewer.manager || viewer.can('dashboards.build') ? '' : `Only the Tool Owner and roles allowed “Build On-Demand Dashboards” add and arrange the charts of ${builtinPages[page]}. An Admin can change this in Admin → People & access → Role rights.`
}

// ---- Team Capacity (CAP-65…CAP-72): one row per team member of the top bar's month ----
export interface TeamCapacityChartRow {
  name: string; role?: string; region?: string; planStatus: string; actualStatus: string
  grossHours: number; ptoHours: number; leaveHours: number; holidayHours: number; sharedHours: number; capacityHours: number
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
  { id: 'leave', name: 'Other leave (h)', type: 'number' },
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
    gross: num(row.grossHours), pto: num(row.ptoHours), leave: num(row.leaveHours), holiday: num(row.holidayHours), deductions: num(row.sharedHours), available: num(row.capacityHours),
    planned: num(row.plannedHours), gap: num(row.remainingHours), actual: num(row.actualHours),
    planUtil: util(row.plannedHours, row.capacityHours), actualUtil: util(row.actualHours, row.capacityHours),
  } })))
}

// ---- PI Review summary (PIR-223…PIR-225): one row per person of the chosen PI ----
// Only the row figures of the Summary table; the chart file holds the blocks' settings, never these rows.
export interface PiReviewSummaryChartRow { person: string; features: number; reviewed: number; pending: number; notRead: number; percent: number | null; moves: number; lastReview: string; closed?: number | null }
export const piReviewSummaryFields: SourceField[] = [
  { id: 'person', name: 'Person', type: 'category' },
  { id: 'features', name: 'Features', type: 'number' },
  { id: 'reviewed', name: 'Reviewed', type: 'number' },
  { id: 'pending', name: 'Pending', type: 'number' },
  { id: 'notRead', name: 'Not read', type: 'number' },
  { id: 'percent', name: 'Complete (%)', type: 'number' },
  { id: 'moves', name: 'Moves to next PI (Yes)', type: 'number' },
  { id: 'lastReview', name: 'Last review', type: 'date' },
  // PIS-19: the person's Features closed in the PI ('' while the PI's dates are not known).
  { id: 'closed', name: 'Features closed in the PI', type: 'number' },
]
export function piReviewSummaryDataset(rows: readonly PiReviewSummaryChartRow[], piText: string): Dataset {
  return fieldsDataset(builtinSource('pireviewsummary'), 'PI Review summary', 'this page', `The people of ${piText || 'the chosen PI'} as the Summary table shows them`, piReviewSummaryFields, rows.map((row) => ({ key: row.person, cells: {
    person: row.person, features: String(row.features), reviewed: String(row.reviewed), pending: String(row.pending), notRead: String(row.notRead),
    percent: row.percent == null ? '' : String(row.percent), moves: String(row.moves), lastReview: row.lastReview.slice(0, 10), closed: row.closed == null ? '' : String(row.closed),
  } })))
}

// ---- PIS-01…PIS-11: the PI Review Insights over six data sources (QV-77 added the sixth), and Insights as slides of the meeting ----
export { piReviewSourcePattern }
// PIS-01: the data sources of the PI Review Insights — the people rows of the Summary, the Tool Validations master and expiry
// lists and the releases per stream and completed releases, and (QV-77) Pulse Check's Counted releases; one Insight reads
// one source (no join).
export const piReviewSources = [builtinSource('pireviewsummary'), toolMasterSource, toolExpirySource, releasesSource, completedSource, countedSource] as const
export const releasesNotLoaded = 'Release data is not loaded in this visit: fetch the releases (Release Details), then open this page again.'
// What the six sources are worked out from: the viewer's areas (fail closed), the UTC day, the people rows (the Summary's
// dataset), the master list as the app holds it, and the release data already loaded (loaded: false — none yet).
export interface PiSourcesInput {
  sees: (area: Area) => boolean; today: string; summary: Dataset; months: string[]
  tools?: ToolSourceInput
  releases?: { loaded: boolean; input: SourceInput['releases'] }
}
// The six datasets in the registry's rules (MYD-15: fields, area, fail closed). Release rows only for a viewer who sees
// Release Details or Team insights; data not loaded: the dataset says so and holds no rows.
export function piReviewDatasets(input: PiSourcesInput, wanted: (key: string) => boolean = () => true): Dataset[] {
  const tools = toolDatasets(input.tools, input.sees('release'), input.today, wanted)
  const loaded = Boolean(input.releases?.loaded)
  const dummy = { state: {}, profiles: [], streamsOf: () => [] } as unknown as SourceInput['releases']
  const shape = { sees: input.sees, months: input.months, today: input.today, releases: loaded ? input.releases!.input : dummy } as unknown as SourceInput
  const releases = sourceKinds.filter((kind) => kind.id === 'releases' || kind.id === 'completed' || kind.id === 'counted').flatMap((kind) => kind.entries(shape, loaded ? wanted : () => false).map((entry) => entry.dataset))
    .map((dataset) => dataset.problem || loaded ? dataset : { ...missingDataset(dataset.key, releasesNotLoaded), name: dataset.name, ...(dataset.kind ? { kind: dataset.kind } : {}) })
  const order = new Map<string, number>(piReviewSources.map((key, at) => [key, at]))
  return [input.summary, ...tools, ...releases].filter((dataset) => order.has(dataset.key)).sort((a, b) => order.get(a.key)! - order.get(b.key)!)
}
// PIS-02: the slide mark of a block as the panel shows it ("Slide: Tool Validation – Pg 1"); '' when not ticked.
export const slideMarkOf = (block: Pick<DashboardBlock, 'slide' | 'slideTopic' | 'slidePage'>) => block.slide ? `Slide: ${slideTitleOf(block.slideTopic ?? '', block.slidePage ?? 1)}` : ''
export const slideTopicsUsed = (blocks: readonly Pick<DashboardBlock, 'slide' | 'slideTopic'>[]) => [...new Set(blocks.filter((block) => block.slide).map((block) => cleanTopic(block.slideTopic) || defaultInsightTopic))]
export { cleanTopic, cleanPage, insightTopicSuggestions }
