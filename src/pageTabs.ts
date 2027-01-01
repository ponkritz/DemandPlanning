import { canBuildDashboard, gitReasonOf, isHidden, kindOf, pageRights, type MenuLayout, type PageKind, type Viewer } from './menuLayout.ts'

// PGB-33…PGB-39 Tabs and insights of an existing added page. A page (Table, Table + Insights, Table (Query) or On-Demand
// Dashboard) may have tabs of its own after its main content: each tab is an added page of a type the page builder
// offers (PGB-22) — created hidden from the menu (PGB-19) in the host's group, with the host's co-owners — and is shown
// embedded in the host, as the Tool Validations tabs are (TVL-15). The host's page file keeps the list
// (`tabs: [{ id, name }]`, the tab page's id and the tab's name); the tab page's own file names its host (`tabOf`), so a
// list dropped by an older app version (which ignores the unknown field and leaves it out when it saves, LIM-398) is
// found again and put back (PGB-38). ＋ Add insights (PGB-36) adds a dashboard block to a page the viewer picks: to the
// dashboard itself, or to the page's first Dashboard tab (made, named "Insights", with the first block).
// Kept free of React so that every rule is tested on its own (tests/page-tabs.test.mjs).

export interface PageTab { id: string; name: string }
export const maxPageTabs = 8, maxPageTabName = 40
const pageIdPattern = /^[a-z0-9][a-z0-9-]{0,39}$/
const cleanTabName = (value: unknown) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, maxPageTabName) : ''
const key = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

// ---- the page file (PGB-37) ----
// tabs: entries without a valid page id or a name, a repeated id or name, and the page itself are dropped; at most 8.
export function parsePageTabs(raw: unknown, self: string): PageTab[] {
  if (!Array.isArray(raw)) return []
  const ids = new Set<string>([self]), names = new Set<string>()
  return raw.flatMap((entry): PageTab[] => {
    const tab = entry && typeof entry === 'object' ? entry as Record<string, unknown> : null
    const id = typeof tab?.id === 'string' && pageIdPattern.test(tab.id) ? tab.id : ''
    const name = cleanTabName(tab?.name)
    if (!id || !name || ids.has(id) || names.has(key(name))) return []
    ids.add(id); names.add(key(name))
    return [{ id, name }]
  }).slice(0, maxPageTabs)
}
// tabOf: the host page's id, valid and not the page itself; else none.
export const parseTabOf = (raw: unknown, self: string) => typeof raw === 'string' && pageIdPattern.test(raw) && raw !== self ? raw : ''
// Written only when set.
export const pageTabsPart = (tabs: PageTab[] | undefined): { tabs?: PageTab[] } => tabs?.length ? { tabs: tabs.map(({ id, name }) => ({ id, name })) } : {}
export const tabOfPart = (tabOf: string | undefined): { tabOf?: string } => tabOf ? { tabOf } : {}
// Two saves of a list merged by tab id (GIT-17): a tab one save added stays, one it removed goes, a name both changed is
// the later save's; the order follows the save that changed it. Without a base (never read here) both sides' tabs stay.
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function later<T>(base: T | undefined, mine: T | undefined, theirs: T | undefined, mineLater: boolean): T | undefined {
  if (same(mine, base)) return theirs
  if (same(theirs, base)) return mine
  return mineLater ? mine : theirs
}
export function mergePageTabs(base: PageTab[] | null, mine: PageTab[], theirs: PageTab[], mineLater: boolean): PageTab[] {
  const index = (list: PageTab[] | null) => new Map((list ?? []).map((entry) => [entry.id, entry]))
  const b = index(base), m = index(mine), t = index(theirs)
  const ids = [...new Set([...theirs.map((entry) => entry.id), ...mine.map((entry) => entry.id)])]
  const tabs = ids.flatMap((id) => { const value = base ? later(b.get(id), m.get(id), t.get(id), mineLater) : m.get(id) ?? t.get(id); return value ? [value] : [] })
  const order = later(base ? base.map((entry) => entry.id) : undefined, mine.map((entry) => entry.id), theirs.map((entry) => entry.id), mineLater) ?? []
  return [...order.flatMap((id) => tabs.filter((entry) => entry.id === id)), ...tabs.filter((entry) => !order.includes(entry.id))]
}

// ---- the host of a list of tabs (PGB-34, PGB-41) ----
// An added page keeps its list in its own page file; a built-in page (Team Capacity, PGB-41) in builtin-page-tabs.json.
// The tabs UI (usePageTabs, src/components/PageTabs.tsx) works on this alone, whichever the host is.
// group, owners: where a new tab's page is placed and who co-owns it (the host's). reason: why the viewer may not change
// the list ('' when they may); owns: the viewer holds the host's change right (Git aside), so they set up its tabs.
// where: the file that keeps the list, for the texts and Background jobs. loaded: the list is read (no orphan notice before).
export interface SavedTabs { merged: boolean; unchanged: boolean; keptNewer: boolean }
export interface TabsHost { id: string; name: string; tabs: PageTab[]; group: string; owners: string[]; reason: string; owns: boolean; where: string; loaded: boolean; saveTabs: (change: (tabs: PageTab[]) => PageTab[], message: string) => Promise<SavedTabs> }

// ---- changing the list (PGB-34, PGB-35) ----
// The main tab is named after the page; a tab's name is unique on the page (whatever the case or the spaces).
export function tabNameProblem(tabs: PageTab[], name: string, pageName: string, except = ''): string {
  const clean = cleanTabName(name)
  if (!clean) return 'Give the tab a name.'
  if (name.trim().replace(/\s+/g, ' ').length > maxPageTabName) return `A tab name has at most ${maxPageTabName} characters.`
  if (key(clean) === key(pageName) || tabs.some((tab) => tab.id !== except && key(tab.name) === key(clean))) return `There is already a tab named “${clean}” on ${pageName}. Choose another name.`
  return ''
}
export const addTabReason = (tabs: PageTab[]) => tabs.length >= maxPageTabs ? `A page has at most ${maxPageTabs} tabs of its own: remove one first.` : ''
export const addPageTab = (tabs: PageTab[], tab: PageTab): PageTab[] => [...tabs.filter((entry) => entry.id !== tab.id), { id: tab.id, name: cleanTabName(tab.name) }].slice(0, maxPageTabs)
export const renamePageTab = (tabs: PageTab[], id: string, name: string): PageTab[] => tabs.map((tab) => tab.id === id ? { ...tab, name: cleanTabName(name) } : tab)
export const removePageTab = (tabs: PageTab[], id: string): PageTab[] => tabs.filter((tab) => tab.id !== id)
export function movePageTab(tabs: PageTab[], id: string, by: -1 | 1): PageTab[] {
  const from = tabs.findIndex((tab) => tab.id === id), to = from + by
  if (from < 0 || to < 0 || to >= tabs.length) return tabs
  const next = [...tabs]; [next[from], next[to]] = [next[to], next[from]]
  return next
}
// The tab page's name (it is a page of its own: a data source of the dashboards, a row of Admin → Pages & menu).
export const tabPageName = (host: string, tab: string) => `${host} · ${cleanTabName(tab)}`.slice(0, 80)
// PGB-15: the name of a new tab page, free among the names in use: “… (2)” when another page (a removed tab's) has it.
export function freeTabPageName(host: string, tab: string, taken: string[]): string {
  const used = new Set(taken.map((name) => name.trim().replace(/\s+/g, ' ').toLowerCase()))
  const name = tabPageName(host, tab)
  if (!used.has(name.toLowerCase())) return name
  for (let n = 2; ; n++) { const next = `${name.slice(0, 80 - ` (${n})`.length).trimEnd()} (${n})`; if (!used.has(next.toLowerCase())) return next }
}
// A list as Tabs… saves it: the draft's names checked one by one against the others.
export function tabsListProblem(tabs: PageTab[], pageName: string): string {
  for (const tab of tabs) { const problem = tabNameProblem(tabs, tab.name, pageName, tab.id); if (problem) return problem }
  return ''
}

// ---- who may change a page's tabs and insights (PGB-33) ----
// The host page's own right: a dashboard — "Build On-Demand Dashboards" or a co-owner of the page or its group (DSH-09);
// a table page — its setup right (PGB-10). A tab page, a hidden page and a page shown with sample rows take no tabs.
export interface TabHost { id: string; name: string; tabOf?: string; sample?: true }
export function tabsReason(viewer: Viewer, layout: MenuLayout, git: { connected: boolean; readOnly: boolean; isSample: boolean }, page: TabHost): string {
  const reason = gitReasonOf(git)
  if (reason) return reason
  if (page.tabOf) return 'A tab cannot have tabs of its own: add the tab to the page it is on.'
  if (page.sample) return `Switch ${page.name} to Live to change its tabs: sample rows are never saved.`
  if (kindOf(layout, page.id) === 'dashboard') return canBuildDashboard(viewer, layout, page.id) ? '' : `Only the Tool Owner, a role allowed “Build On-Demand Dashboards” and the co-owners of ${page.name} (or of its group) add tabs and insights to it.`
  return pageRights(viewer, layout, page.id).setup ? '' : `Only the Tool Owner, a role allowed “Set up On-Demand pages” and the co-owners of ${page.name} (or of its group) add tabs and insights to it.`
}

// ---- ＋ Add insights (PGB-36) ----
// The pages offered: every added page in the menu (not hidden, not a tab) the viewer may change, by name.
export interface InsightTarget { id: string; name: string; kind: PageKind; dashboard: string; tab: string; newTab: boolean }
export function insightTargets(pages: (TabHost & { tabs?: PageTab[] })[], layout: MenuLayout, allowed: (page: TabHost) => boolean): InsightTarget[] {
  return pages.filter((page) => !page.tabOf && !isHidden(layout, page.id) && allowed(page))
    .map((page) => insightTarget(page, layout, pages))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }))
}
// Where the insights of a page go: a dashboard's own blocks; else its first tab that is a dashboard; else a new tab
// "Insights" (on a Table + Insights page, whose Insights tab is its own charts, "Insights 2").
export function insightTarget(page: TabHost & { tabs?: PageTab[] }, layout: MenuLayout, pages: { id: string }[]): InsightTarget {
  const kind = kindOf(layout, page.id)
  if (kind === 'dashboard') return { id: page.id, name: page.name, kind, dashboard: page.id, tab: '', newTab: false }
  const tabs = page.tabs ?? []
  const existing = tabs.find((tab) => pages.some((entry) => entry.id === tab.id) && kindOf(layout, tab.id) === 'dashboard')
  if (existing) return { id: page.id, name: page.name, kind, dashboard: existing.id, tab: existing.name, newTab: false }
  return { id: page.id, name: page.name, kind, dashboard: '', tab: insightsTabName(tabs, kind), newTab: true }
}
export function insightsTabName(tabs: PageTab[], kind: PageKind): string {
  const taken = new Set([...tabs.map((tab) => key(tab.name)), ...(kind === 'table-insights' ? ['insights'] : [])])
  if (!taken.has('insights')) return 'Insights'
  for (let n = 2; ; n++) if (!taken.has(`insights ${n}`)) return `Insights ${n}`
}

// ---- tabs dropped by an older app version (PGB-38) ----
// The pages whose file says they are a tab of `host` but that the host's list does not hold, by name.
export function orphanTabs(pages: { id: string; name: string; tabOf?: string }[], host: string, tabs: PageTab[], hostName: string): PageTab[] {
  return pages.filter((page) => page.tabOf === host && !tabs.some((tab) => tab.id === page.id))
    .map((page) => ({ id: page.id, name: page.name.startsWith(`${hostName} · `) ? page.name.slice(hostName.length + 3) : page.name }))
}
// The tabs put back after the list: each under a free name.
export function restoreTabs(tabs: PageTab[], orphans: PageTab[], pageName: string): PageTab[] {
  let next = [...tabs]
  for (const orphan of orphans) {
    let name = cleanTabName(orphan.name) || 'Tab'
    for (let n = 2; tabNameProblem(next, name, pageName); n++) name = `${cleanTabName(orphan.name).slice(0, maxPageTabName - 4)} ${n}`
    next = [...next, { id: orphan.id, name }]
  }
  return next.slice(0, maxPageTabs)
}
