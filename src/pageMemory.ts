// UI-87: the one place where the app remembers a page's tab, period and filters. On (the default): this browser keeps them
// (localStorage) and the person's views carry the filters to every computer (MYD-08). Off, set by the person in Look & feel →
// Tabs and filters: they are kept for this visit only (sessionStorage), every visit starts on the first tab with the
// filters of the team. The keys are the same in both, so what older versions stored is still read. ResultTabs keeps the views of one result per browser tab in any case (QV-47).
export const rememberKey = 'demand-planning-remember-tabs-v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>
export function remembersPages(local: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage) { try { return local?.getItem(rememberKey) !== 'off' } catch { return true } }
export function setRemembersPages(on: boolean, local: Store | undefined = globalThis.localStorage) { try { local?.setItem(rememberKey, on ? 'on' : 'off') } catch { /* this visit only */ } }
const store = (): Store => remembersPages() ? localStorage : sessionStorage
// Used like localStorage; the caller catches a browser that refuses storage.
export const pageMemory: Store = { getItem: (key) => store().getItem(key), setItem: (key, value) => store().setItem(key, value) }

// The entries of a person's views that are filters and periods of a page (the others — dashboards, chart sizes, the
// open data mode — are things the person made and are always kept).
const filterEntries = ['dashboard', 'pulse', 'pulse-streams', 'pulse-compare', 'pulse-periods', 'people-filters']
export const isPageFilter = (entry: string) => filterEntries.includes(entry) || entry.startsWith('dashboard-page:') || entry.startsWith('insights-page:')
const visitKey = 'demand-planning-visit-filters-v1'
export function visitFilters(session: Pick<Storage, 'getItem'> | undefined = globalThis.sessionStorage): Record<string, unknown> {
  try { const raw = JSON.parse(session?.getItem(visitKey) ?? '{}') as unknown; return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {} } catch { return {} }
}
export function saveVisitFilter(entry: string, value: unknown, session: Store | undefined = globalThis.sessionStorage) { try { session?.setItem(visitKey, JSON.stringify({ ...visitFilters(session), [entry]: value })) } catch { /* this page only */ } }
