// CAP-127…CAP-130: what the Tool Owner changed on a visual of Team Capacity, for everyone — kept in the shared views defaults
// (personal-views-defaults.json), one entry per visual, so that two people changing different visuals never lose a change.
// Only settings are stored, never a figure. Free of React, so that every rule is tested on its own.
import { parseDashboard, type DashboardBlock, type Dataset } from './dashboardPages.ts'
import { fieldsDataset, type SourceField } from './dashboardSources.ts'
import type { PersonMonth } from './dashboard.ts'
import type { problemBreakdown } from './capacity.ts'

export type VisualTab = 'overview' | 'capacity' | 'streams' | 'quality' | 'utilization'
export type VisualWidth = 12 | 8 | 6 | 4
export type VisualHeight = 'small' | 'medium' | 'large'
// hidden: the keys of the columns and tiles left out, per table or tile row; chart: the chart drawn in place of the original.
export interface VisualChange { title?: string; width?: VisualWidth; height?: VisualHeight; off?: true; hidden?: Record<string, string[]>; rows?: number; chart?: DashboardBlock }
// rows: how many lines a list shows before "Show all"; chart: the hours the visual shows can be drawn as another chart, and
// what the editor starts with; sized: a chart with its own size on the grid (CHT-19).
export interface VisualDef { title: string; width?: VisualWidth; rows?: number; chart?: Partial<DashboardBlock>; sized?: true }

export const monthsSource = 'builtin:capacity-months', streamsSource = 'builtin:capacity-streams', unplannedSource = 'builtin:capacity-unplanned'
const sum = (source: string, type: DashboardBlock['type'], category: string, value: string, second = ''): Partial<DashboardBlock> => ({ source, type, category, second, measure: 'sum', value, sort: category === 'month' ? 'label' : 'value' })
export const capacityVisuals = {
  headline: { title: 'Figures of the period' },
  tiles: { title: 'Headline tiles' },
  demand: { title: 'Demand against available capacity', width: 8, chart: { ...sum(monthsSource, 'bar', 'month', 'planned'), title: 'Planned hours per month' } },
  findings: { title: 'What the numbers mean', width: 4 },
  rebalancing: { title: 'Rebalancing has a limit', rows: 8 },
  forecast: { title: 'Where the month is heading', rows: 8 },
  heatmap: { title: 'Utilization by month', chart: { ...sum(monthsSource, 'heatmap', 'member', 'actual', 'month'), title: 'Recorded hours per person and month' } },
  compare: { title: 'Recorded hours against the month before', chart: { ...sum(monthsSource, 'bar', 'month', 'actual'), title: 'Recorded hours per month' } },
  look: { title: 'People to look at', rows: 8 },
  streams: { title: 'Planned demand and effort per stream', chart: { ...sum(streamsSource, 'bar', 'stream', 'planned'), title: 'Planned hours per stream' } },
  who: { title: 'Who works on each stream', rows: 3, chart: { ...sum(streamsSource, 'bar', 'stream', 'actual', 'member'), title: 'Recorded hours per stream and person' } },
  epicMix: { title: 'Epic mix by month', sized: true, chart: sum(streamsSource, 'bar', 'month', 'actual', 'stream') },
  overrun: { title: 'Overrun and ad-hoc hours', sized: true, chart: { ...sum(unplannedSource, 'pareto', 'feature', 'hours'), title: 'Overrun and ad-hoc hours per Feature' } },
  health: { title: 'How healthy is the plan?' },
  accuracy: { title: 'How well do plans predict the hours?', rows: 8 },
  horizon: { title: 'Planning horizon & recording coverage', chart: { ...sum(monthsSource, 'bar', 'month', 'planned'), title: 'Planned hours per month' } },
  utilization: { title: 'Utilization per person', chart: { ...sum(monthsSource, 'bar', 'member', 'actual'), title: 'Recorded hours per person' } },
} as const satisfies Record<string, VisualDef>
export type VisualId = keyof typeof capacityVisuals
export const visualDef = (id: VisualId): VisualDef => capacityVisuals[id]

export const visualKey = (id: VisualId) => `visual:teamcapacity:${id}`
export const visualOrderKey = (group: string) => `visual-order:teamcapacity:${group}`
export const visualRows = [3, 5, 8, 10, 15, 25, 50]
export const visualWidths: readonly (readonly [VisualWidth, string])[] = [[12, 'Full width'], [8, 'Two thirds'], [6, 'Half'], [4, 'One third']]
export const visualHeights: readonly (readonly [VisualHeight, string])[] = [['small', 'Small (320 px, scrolls)'], ['medium', 'Medium (480 px, scrolls)'], ['large', 'Large (640 px, scrolls)']]
const strings = (value: unknown, max: number) => Array.isArray(value) ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0 && entry.length <= 120))].slice(0, max) : []

// The stored entry of a visual, checked: what cannot be read is left out, so a damaged entry shows the original.
export function readVisualChange(value: unknown): VisualChange {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const input = value as Record<string, unknown>, out: VisualChange = {}
  if (typeof input.title === 'string' && input.title.trim()) out.title = input.title.trim().slice(0, 120)
  if (visualWidths.some(([width]) => width === input.width)) out.width = input.width as VisualWidth
  if (visualHeights.some(([height]) => height === input.height)) out.height = input.height as VisualHeight
  if (input.off === true) out.off = true
  if (visualRows.includes(input.rows as number)) out.rows = input.rows as number
  if (input.hidden && typeof input.hidden === 'object' && !Array.isArray(input.hidden)) {
    const hidden = Object.entries(input.hidden as Record<string, unknown>).slice(0, 20).flatMap(([name, keys]) => { const list = strings(keys, 60); return name.length <= 120 && list.length ? [[name, list] as const] : [] })
    if (hidden.length) out.hidden = Object.fromEntries(hidden)
  }
  const chart = input.chart ? readBlock(input.chart) : undefined
  if (chart) out.chart = chart
  return out
}
// The chart goes through the dashboard's own check (DSH-05), and only over the hours of these tabs.
function readBlock(value: unknown): DashboardBlock | undefined {
  try {
    const block = parseDashboard(JSON.stringify({ schema: 1, kind: 'dashboard', id: 'visual', blocks: [value] })).dashboard.blocks[0]
    return block && [monthsSource, streamsSource, unplannedSource].includes(block.source) ? block : undefined
  } catch { return undefined }
}
export const isChanged = (change: VisualChange) => Object.keys(change).length > 0

// The visuals of a tab in the saved order; one the saved order does not know keeps its place after the one before it.
export function orderVisuals<T extends string>(ids: readonly T[], saved: unknown): T[] {
  const known = strings(saved, 60).filter((id): id is T => (ids as readonly string[]).includes(id))
  const out = [...known]
  ids.forEach((id, index) => { if (!out.includes(id)) out.splice(index === 0 ? 0 : out.indexOf(ids[index - 1]) + 1, 0, id) })
  return out
}
// One step up or down past the visuals that show; a hidden visual between them stays where it is.
export function moveVisual<T extends string>(order: readonly T[], id: T, step: -1 | 1, off: (id: T) => boolean): T[] {
  const at = order.indexOf(id)
  let to = at + step
  while (to >= 0 && to < order.length && off(order[to])) to += step
  if (at < 0 || to < 0 || to >= order.length) return [...order]
  const next = order.filter((entry) => entry !== id)
  next.splice(to, 0, id)
  return next
}

const person: SourceField[] = [{ id: 'member', name: 'Team member', type: 'category' }, { id: 'role', name: 'Role', type: 'category' }, { id: 'region', name: 'Region', type: 'category' }, { id: 'month', name: 'Month', type: 'date' }]
const num = (value: number) => String(Math.round(value * 100) / 100)
// The hours behind the charts a visual can be changed to: what the tabs count, with the page's period and filters.
export function capacityDatasets(rows: readonly PersonMonth[], problems: ReturnType<typeof problemBreakdown> | null): Dataset[] {
  const who = (row: PersonMonth) => ({ member: row.person, role: row.role ?? 'No role', region: row.region ?? 'No region', month: `${row.month}-01` })
  const unplanned = problems ? ([['Overrun', problems.overrun], ['Ad-hoc', problems.adhoc]] as const).flatMap(([type, set]) => set.feature.map((entry) => ({ cells: { feature: entry.title, stream: entry.group, type, hours: num(entry.work), tasks: String(entry.tasks) } }))) : []
  return [
    fieldsDataset(monthsSource, 'Hours per person and month', 'this page', 'The hours of these tabs, one row per person and month, with the period and filters above', [...person,
      { id: 'planned', name: 'Planned (h)', type: 'number' }, { id: 'actual', name: 'Recorded (h)', type: 'number' }, { id: 'capacity', name: 'Capacity (h)', type: 'number' }, { id: 'absence', name: 'Absence (h)', type: 'number' }],
    rows.map((row) => ({ cells: { ...who(row), planned: num(row.plan), actual: num(row.actual), capacity: num(row.capacity), absence: num(row.absence) } }))),
    fieldsDataset(streamsSource, 'Hours per person, month and stream', 'this page', 'The hours of these tabs, one row per person, month and stream, with the period and filters above', [{ id: 'stream', name: 'Stream', type: 'category' }, ...person,
      { id: 'planned', name: 'Planned (h)', type: 'number' }, { id: 'actual', name: 'Recorded (h)', type: 'number' }],
    rows.flatMap((row) => row.streams.map((entry) => ({ cells: { stream: entry.title, ...who(row), planned: num(entry.plan), actual: num(entry.actual) } })))),
    ...(problems ? [fieldsDataset(unplannedSource, 'Overrun and ad-hoc hours', 'this page', 'Hours above the estimate and hours on ad-hoc Tasks per Feature, for the selected people', [{ id: 'feature', name: 'Feature', type: 'category' }, { id: 'stream', name: 'Stream', type: 'category' }, { id: 'type', name: 'Type', type: 'category' },
      { id: 'hours', name: 'Hours (h)', type: 'number' }, { id: 'tasks', name: 'Tasks', type: 'number' }], unplanned)] : []),
  ]
}
