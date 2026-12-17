import { clampSize, type GridSize } from './chartSize.ts'
import { blankBlock, parseDashboard, type BlockType, type DashboardBlock, type Dataset } from './dashboardPages.ts'
import { capacitySource, completedSource, countedSource, historySource, kpiSource, mySourcePattern, personFieldOf, releasesSource, type SourceEntry } from './dashboardSources.ts'
import type { Me } from './myWork.ts'
import { maxPageTabs, movePageTab, parsePageTabs, removePageTab, renamePageTab, tabNameProblem, type PageTab } from './pageTabs.ts'
import { arrangeSections, type SectionLayout } from './personalViews.ts'
import type { ColorPins } from './onDemand.ts'

// MYD-14, MYD-23 My dashboard as the person's own dashboard: its built-in sections (My hours, My open work, My streams
// and releases) are its default blocks, and the person adds, removes, moves and resizes
// blocks of the On-Demand Dashboard types over any data source of the registry (src/dashboardSources.ts). The layout is
// personal: the order and the hidden ones in the personal views' sections of the page (`mydash`, MYD-06), the blocks and
// the sections' sizes as the personal views entry `my-dashboard` (only the person's own entry is read — never the
// shared defaults, which hold no blocks), the period as `my-dashboard-view`. Nobody else reads it; View as shows the
// default My dashboard of the viewed role. Kept free of React so that every rule is tested (tests/my-dashboard.test.mjs).

export const myDashboardPage = 'mydash'
export const myDashboardKey = 'my-dashboard'
export const myDashboardViewKey = 'my-dashboard-view'
export const mySections = [
  { id: 'hours', label: 'My hours' },
  { id: 'work', label: 'My open work' },
  { id: 'streams', label: 'My streams and releases' },
] as const
// MYD-31: Release counts (`releasecounts`) and Signed by me (`signed`) were removed for everyone. A saved layout or size
// that still names them is still read: arrangeSections drops ids that are no longer offered, and sizes are kept for
// the sections above only — silently, without a warning.
export type MySectionId = typeof mySections[number]['id']
export const isSection = (id: string): id is MySectionId => mySections.some((section) => section.id === id)
// A personal views entry is kept up to 20,000 characters (MYD-09): 20 blocks fit.
export const maxMyBlocks = 20
export const maxMyChars = 19_000
export const sectionKindSize: GridSize = { w: 12, h: 4 }

export interface MyDashboard { blocks: DashboardBlock[]; sizes: Record<string, GridSize>; colors?: ColorPins }
export const emptyMyDashboard = (): MyDashboard => ({ blocks: [], sizes: {} })

// Read back from the personal views entry: blocks validated as an On-Demand Dashboard's (DSH-08) with the registry's
// source keys; sizes only for the built-in sections, clamped to the grid.
export function parseMyDashboard(value: unknown): { dashboard: MyDashboard; dropped: string[] } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { dashboard: emptyMyDashboard(), dropped: [] }
  const raw = value as { blocks?: unknown; sizes?: unknown; colors?: unknown }
  let parsed: ReturnType<typeof parseDashboard>
  try { parsed = parseDashboard(JSON.stringify({ schema: 1, kind: 'dashboard', id: 'my-dashboard', tabs: [], filters: [], blocks: Array.isArray(raw.blocks) ? raw.blocks : [], ...(raw.colors ? { colors: raw.colors } : {}) }), 'my-dashboard', mySourcePattern) } catch { return { dashboard: emptyMyDashboard(), dropped: ['Your dashboard’s blocks could not be read; the default My dashboard is shown.'] } }
  const sizes: Record<string, GridSize> = {}
  if (raw.sizes && typeof raw.sizes === 'object') for (const [id, size] of Object.entries(raw.sizes as Record<string, { w?: unknown; h?: unknown }>)) {
    if (isSection(id) && size && typeof size.w === 'number' && typeof size.h === 'number') sizes[id] = clampSize({ w: size.w, h: size.h }, 'table')
  }
  const blocks = parsed.dashboard.blocks.filter((block) => !isSection(block.id)).slice(0, maxMyBlocks)
  return { dashboard: { blocks, sizes, ...(parsed.dashboard.colors ? { colors: parsed.dashboard.colors } : {}) }, dropped: parsed.dropped.map((text) => text.replace('dashboards/my-dashboard.json', 'Your dashboard')) }
}
// The entry written to the personal views (refused when it would not fit: remove a block first).
export function myDashboardOut(dashboard: MyDashboard): { blocks: unknown[]; sizes: Record<string, GridSize>; colors?: ColorPins } {
  const out = { blocks: dashboard.blocks.map((block) => JSON.parse(JSON.stringify(block)) as unknown), sizes: dashboard.sizes, ...(dashboard.colors && Object.keys(dashboard.colors).length ? { colors: dashboard.colors } : {}) }
  if (dashboard.blocks.length > maxMyBlocks) throw new Error(`My dashboard holds at most ${maxMyBlocks} blocks of your own: remove one first.`)
  if (JSON.stringify(out).length > maxMyChars) throw new Error('Your dashboard is too large to keep with your views: remove a block or shorten a narrative.')
  return out
}

// Every item in the person's order (the sections and the blocks), shown and hidden, as MYD-06 arranges sections: a block
// added goes last; the sections keep their default order until moved.
export function arrangeMyItems(dashboard: MyDashboard, layout: SectionLayout | undefined) {
  return arrangeSections([...mySections.map((section) => section.id), ...dashboard.blocks.map((block) => block.id)], layout)
}
export const withBlock = (dashboard: MyDashboard, block: DashboardBlock): MyDashboard => {
  const exists = dashboard.blocks.some((entry) => entry.id === block.id)
  if (!exists && dashboard.blocks.length >= maxMyBlocks) throw new Error(`My dashboard holds at most ${maxMyBlocks} blocks of your own: remove one first.`)
  return { ...dashboard, blocks: exists ? dashboard.blocks.map((entry) => entry.id === block.id ? block : entry) : [...dashboard.blocks, block] }
}
// A removed block leaves the blocks and the order; a section is only hidden (it comes back with its tick or Reset).
export function withoutBlock(dashboard: MyDashboard, layout: SectionLayout | undefined, id: string): { dashboard: MyDashboard; layout: SectionLayout } {
  const arranged = arrangeMyItems(dashboard, layout)
  return { dashboard: { ...dashboard, blocks: dashboard.blocks.filter((block) => block.id !== id) }, layout: { order: arranged.order.filter((entry) => entry !== id), hidden: arranged.hidden.filter((entry) => entry !== id) } }
}
// A new block over a source, with the source's natural measure and period: hours and capacity as the Sum of their first
// hours, the releases, KPI values and history by their Month; the Azure work not filtered by the period.
export function myBlankBlock(dataset: Dataset, id: string, type: BlockType = 'kpi'): DashboardBlock {
  const block = blankBlock(dataset, id, type)
  const period = (column: string) => dataset.page.columns.some((entry) => entry.id === column) ? column : ''
  if (dataset.key === capacitySource) return { ...block, measure: 'sum', value: 'cp-available', period: period('cp-month') }
  if (dataset.key === releasesSource) return { ...block, period: period('rl-month') }
  // MYD-25: the Sum of Completed releases by Month (a line chart by Month with Running total is Pulse Check's Year chart).
  if (dataset.key === completedSource) return { ...block, measure: 'sum', value: 'cr-completed', period: period('cr-month'), ...(type === 'line' ? { category: 'cr-month' } : {}) }
  // QV-77: by Month (the month a row was counted in) — an entered row and some Windchill rows carry no Date.
  if (dataset.key === countedSource) return { ...block, period: period('cc-month') }
  if (dataset.key === historySource) return { ...block, measure: 'sum', value: 'hs-actual', period: period('hs-month') }
  if (dataset.key === kpiSource) return { ...block, measure: 'sum', value: 'kp-value', period: '' }
  if (dataset.key === 'azure:work') return { ...block, period: '', ...(type !== 'kpi' && type !== 'line' && dataset.page.columns.some((column) => column.id === 'aw-state') ? { category: 'aw-state' } : {}) }
  return block
}

// ---- MYD-37…MYD-40 Everything on My dashboard is the viewer's own ("Assigned to = Me") ----
// "Me" is the person using the app, resolved when the page is drawn (MYD-01: their work email, else the name they chose)
// — never stored in a block: the same saved block shows each person their own rows. names: every name the person goes
// by (myNames: the display name and the Assigned To names their work email carries in the fetched data).
const emailOf = (text: string) => /<\s*([^<>\s@]+@[^<>\s@]+)\s*>/.exec(text)?.[1] ?? (/^[^\s@<>]+@[^\s@<>]+$/.test(text) ? text : '')
// A cell value names the person: its email (alone or as "Name <email>") is theirs, else its name is one of their names
// (any case), the part of their email before @ (as written or read as a name), or the same person
// by the source's own rule (samePerson, the Time Writing hours). An empty cell is nobody's.
export function isMeValue(value: string, me: Me, names: readonly string[], same?: (name: string) => string): boolean {
  const text = value.trim().toLowerCase()
  if (!text) return false
  const email = me.email?.trim().toLowerCase() ?? ''
  const found = emailOf(text)
  if (found) return Boolean(email) && found === email
  const wanted = new Set(names.map((name) => name.trim().toLowerCase()).filter(Boolean))
  if (me.name?.trim()) wanted.add(me.name.trim().toLowerCase())
  // The part before @ as written ("ana.costa", an identity shown without its email) and read as a name ("ana costa", as
  // the Time Writing hours read an email, DSH-16) — for data that carries no email (cached or sample items).
  if (email) { const local = email.slice(0, email.indexOf('@')); wanted.add(local); wanted.add(local.replace(/[._-]+/g, ' ').trim()) }
  if (wanted.has(text)) return true
  if (!same) return false
  const key = same(value)
  return Boolean(key) && [...wanted].some((name) => same(name) === key)
}
export const unknownMe = 'Who you are is not known, so your own rows cannot be picked: set your work email in Admin → Streams → Your work email, or choose your name on My Tasks [Board].'
// The one place the rule is applied (MYD-39): every source of My dashboard's blocks — so the blocks, the block editor's
// preview, Rows behind, exports and the KPI tiles — keeps only the rows whose person field names the viewer; a source
// without such a field (MYD-38) keeps all its rows and says so (scope 'team'). A source with a problem is left as it is.
// Without an identity a person-limited source shows why instead of the team's rows.
export function limitToMe(entries: readonly SourceEntry[], me: Me, names: readonly string[]): SourceEntry[] {
  const known = Boolean(me.email?.trim() || me.name?.trim() || names.length)
  return entries.map((entry) => {
    const dataset = entry.dataset
    if (dataset.problem) return entry
    const field = personFieldOf(dataset)
    if (!field) return { ...entry, dataset: { ...dataset, scope: { kind: 'team' } } }
    if (!known) return { ...entry, dataset: { ...dataset, problem: unknownMe } }
    const fieldName = dataset.page.columns.find((column) => column.id === field)?.name ?? 'Assigned To'
    const mine = (cell: string | string[] | undefined) => (Array.isArray(cell) ? cell : [cell ?? '']).some((value) => isMeValue(String(value), me, names, dataset.samePerson))
    const rows = dataset.page.rows.filter((row) => mine(row.cells[field] as string | string[] | undefined))
    // The person field offers only the viewer's own values (other people's names are not listed in its filter).
    const columns = dataset.page.columns.map((column) => column.id === field && column.options.length ? { ...column, options: column.options.filter((option) => isMeValue(option, me, names, dataset.samePerson)) } : column)
    return { ...entry, dataset: { ...dataset, page: { ...dataset.page, rows, columns }, scope: { kind: 'mine', field: fieldName, total: dataset.page.rows.length } } }
  })
}

// ---- MYD-41…MYD-44 Tabs of the person's own on My dashboard ----
// The person's My dashboard content is its first tab, Overview (not removable); after it up to 8 tabs of their own (the
// cap of a page's tabs, PGB-34), each with up to 20 blocks (MYD-14) over the same sources and the same Assigned to = Me
// rule (MYD-37). Each is kept with the person's own personal views (MYD-09), apart from the `my-dashboard` entry so that
// an older app version — which knows only that entry — keeps them as they are: the list as `my-dashboard-tabs`, each
// tab's blocks as `my-dashboard-tab:<id>` (the shape and limits of `my-dashboard`, MYD-23), the tab last opened as
// `my-dashboard-open`. Only the person's own entries are read (never the shared defaults, and none in View as); Use as
// default for everyone writes sections and menu only, so tabs are never shared.
export const overviewTab = 'overview', overviewLabel = 'Overview'
export const myTabsKey = 'my-dashboard-tabs', myOpenTabKey = 'my-dashboard-open'
export const myTabKey = (id: string) => `my-dashboard-tab:${id}`
export const maxMyTabs = maxPageTabs
export type MyTab = PageTab
// The list as written: valid ids (letters and digits, as dashId gives them), a name of 1–40 characters, no repeated id
// or name, not Overview, at most 8.
export const parseMyTabs = (value: unknown): MyTab[] => parsePageTabs(value && typeof value === 'object' && !Array.isArray(value) ? (value as { tabs?: unknown }).tabs : undefined, overviewTab)
  .filter((tab) => tab.name.trim().toLowerCase() !== overviewLabel.toLowerCase())
export const myTabsOut = (tabs: MyTab[]) => ({ tabs: tabs.map(({ id, name }) => ({ id, name })) })
export const myTabNameProblem = (tabs: MyTab[], name: string, except = '') => tabNameProblem(tabs, name, overviewLabel, except).replace(' on Overview.', ' on My dashboard.')
export const addMyTabReason = (tabs: MyTab[]) => tabs.length >= maxMyTabs ? `My dashboard has at most ${maxMyTabs} tabs of your own: remove one first.` : ''
export function withMyTab(tabs: MyTab[], tab: MyTab): MyTab[] {
  const problem = addMyTabReason(tabs) || myTabNameProblem(tabs, tab.name)
  if (problem) throw new Error(problem)
  return [...tabs, { id: tab.id, name: tab.name.trim().replace(/\s+/g, ' ') }]
}
export const renameMyTab = renamePageTab, moveMyTab = movePageTab, removeMyTab = removePageTab
// The tab that opens: the one last opened when it is still there, else Overview.
export const openTabOf = (value: unknown, tabs: MyTab[]) => typeof value === 'string' && tabs.some((tab) => tab.id === value) ? value : overviewTab
// A tab's blocks as kept (`my-dashboard-tab:<id>`): read and written like My dashboard's own (no section sizes).
export const parseMyTab = (value: unknown) => { const parsed = parseMyDashboard(value); return { dashboard: { ...parsed.dashboard, sizes: {} }, dropped: parsed.dropped } }
export const myTabOut = (dashboard: MyDashboard) => { const out = myDashboardOut({ ...dashboard, sizes: {} }); return { blocks: out.blocks, ...(out.colors ? { colors: out.colors } : {}) } }
// Blocks of a tab moved up or down (a tab has no sections: its blocks' order is the order shown).
export function moveBlock(dashboard: MyDashboard, id: string, by: -1 | 1): MyDashboard {
  const blocks = [...dashboard.blocks], from = blocks.findIndex((block) => block.id === id), to = from + by
  if (from < 0 || to < 0 || to >= blocks.length) return dashboard
  ;[blocks[from], blocks[to]] = [blocks[to], blocks[from]]
  return { ...dashboard, blocks }
}
