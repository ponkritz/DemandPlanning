import { cannotMerge } from './gitSaveQueue.ts'
import { gitReasonOf, mergeOwners, ownersOf, readOnlyMenuReason, type Viewer } from './menuLayout.ts'
import { mergePageTabs, parsePageTabs, type PageTab } from './pageTabs.ts'

// PGB-41…PGB-43 Tabs on a built-in page. A built-in page has no page file, so its list of tabs and its co-owners are kept
// in one small shared file next to the planning data, builtin-page-tabs.json — not in menu-layout.json, whose older app
// versions rebuild every placement field by field and would drop the list (and the co-owners) on their next menu save; an
// older version never reads or writes this file. Each tab is an added page as on an added page (PGB-34): created hidden in
// the built-in page's menu group with its co-owners, its own file naming the host (`tabOf`), so a list that is lost is
// found again (PGB-38). Only the pages in `builtinTabHosts` take tabs (Team Capacity for now); another built-in page gets
// them by an entry here and the hook on its page. Kept free of React (tests/builtin-page-tabs.test.mjs).

export const builtinTabsFile = 'builtin-page-tabs.json'
// The built-in pages that take tabs: their name and their menu group (the group of src/pages/registry.ts).
export const builtinTabHosts: Record<string, { name: string; group: string }> = { teamcapacity: { name: 'Team Capacity', group: 'data-insights' } }
export const isBuiltinTabHost = (id: string) => Object.hasOwn(builtinTabHosts, id)
// REC-29: the built-in pages with co-owners of their own in this file — the tab hosts and the pages of the shared records
// (Risks, Improvements, AI Initiatives: their co-owners change, close, reopen, remove and order anyone's entries, set
// their charts and their Epic, as the kind's manage right does). A record page takes no tabs here.
export const builtinOwnerHosts: Record<string, { name: string; group: string }> = { ...builtinTabHosts, risks: { name: 'Risks', group: 'data-insights' }, improvements: { name: 'Improvements', group: 'data-insights' }, initiatives: { name: 'AI Initiatives', group: 'data-insights' } }
export const isBuiltinOwnerHost = (id: string) => Object.hasOwn(builtinOwnerHosts, id)
// The ids an added page may not take (PGB-05): a tab page names its host by id, so an added page "teamcapacity" would be
// mistaken for Team Capacity.
export const reservedPageIds = Object.keys(builtinTabHosts)

export interface BuiltinTabsEntry { owners: string[]; tabs: PageTab[] }
export interface BuiltinTabsFile { schema: 1; kind: 'builtin-page-tabs'; pages: Record<string, BuiltinTabsEntry> }
export const emptyBuiltinTabs = (): BuiltinTabsFile => ({ schema: 1, kind: 'builtin-page-tabs', pages: {} })
export const builtinEntry = (file: BuiltinTabsFile, id: string): BuiltinTabsEntry => file.pages[id] ?? { owners: [], tabs: [] }

// ---- the file (PGB-42) ----
// Anything that is not this file is refused (the page shows the error; nothing is saved over it); a page that takes no
// tabs (nor co-owners, REC-29) is dropped; co-owners are work emails (PGB-08); the tabs follow the rules of a page file's
// tabs (PGB-37) — a record page keeps its co-owners only.
export function parseBuiltinTabs(raw: string): BuiltinTabsFile {
  let data: unknown
  try { data = JSON.parse(raw) } catch { throw new Error(`${builtinTabsFile} is not valid JSON.`) }
  const file = data as { schema?: unknown; kind?: unknown; pages?: unknown } | null
  if (!file || typeof file !== 'object' || Array.isArray(file) || file.kind !== 'builtin-page-tabs' || file.schema !== 1) throw new Error(`${builtinTabsFile} is not a list of built-in page tabs (schema 1, kind builtin-page-tabs).`)
  const pages: Record<string, BuiltinTabsEntry> = {}
  const record = file.pages && typeof file.pages === 'object' && !Array.isArray(file.pages) ? file.pages as Record<string, unknown> : {}
  for (const [id, value] of Object.entries(record)) {
    if (!isBuiltinOwnerHost(id) || !value || typeof value !== 'object') continue
    const entry = value as { owners?: unknown; tabs?: unknown }
    pages[id] = { owners: ownersOf(entry.owners), tabs: isBuiltinTabHost(id) ? parsePageTabs(entry.tabs, id) : [] }
  }
  return { schema: 1, kind: 'builtin-page-tabs', pages }
}
// Pages in id order, an entry with neither co-owners nor tabs left out: two saves of the same list are the same text.
export function serializeBuiltinTabs(file: BuiltinTabsFile): string {
  const pages = Object.fromEntries(Object.keys(file.pages).sort().flatMap((id) => {
    const entry = file.pages[id]
    return entry.owners.length || entry.tabs.length ? [[id, { owners: entry.owners, tabs: entry.tabs.map(({ id: tab, name }) => ({ id: tab, name })) }]] : []
  }))
  return `${JSON.stringify({ schema: 1, kind: 'builtin-page-tabs', pages }, null, 2)}\n`
}
// Two saves merged page by page (GIT-17): the co-owners as sets (PGB-08), the tabs by id (PGB-37).
export function mergeBuiltinTabsText(baseText: string | null, mineText: string, theirsText: string, mineLater: boolean): string {
  const read = (raw: string | null) => { if (!raw) return null; try { return parseBuiltinTabs(raw) } catch { return null } }
  const mine = read(mineText), theirs = read(theirsText), base = read(baseText)
  if (!mine || !theirs) return cannotMerge(mineText, theirsText)
  const ids = [...new Set([...Object.keys(theirs.pages), ...Object.keys(mine.pages)])]
  const pages = Object.fromEntries(ids.map((id) => {
    const b = base ? builtinEntry(base, id) : null, m = builtinEntry(mine, id), t = builtinEntry(theirs, id)
    return [id, { owners: mergeOwners(b?.owners, m.owners, t.owners), tabs: mergePageTabs(b ? b.tabs : null, m.tabs, t.tabs, mineLater) }]
  }))
  return serializeBuiltinTabs(parseBuiltinTabs(JSON.stringify({ schema: 1, kind: 'builtin-page-tabs', pages })))
}
export const withBuiltinTabs = (file: BuiltinTabsFile, id: string, tabs: PageTab[]): BuiltinTabsFile => ({ ...file, pages: { ...file.pages, [id]: { ...builtinEntry(file, id), tabs } } })
export const withBuiltinOwners = (file: BuiltinTabsFile, id: string, owners: string[]): BuiltinTabsFile => ({ ...file, pages: { ...file.pages, [id]: { ...builtinEntry(file, id), owners: ownersOf(owners) } } })

// ---- rights (PGB-41, PGB-43) ----
type Git = { connected: boolean; readOnly: boolean; isSample: boolean }
// The tabs of a built-in page: the Tool Owner and the page's co-owners. Fail closed: nothing without the roles file, in
// View as, without Git storage that can save or with the sample.
export function builtinOwns(viewer: Viewer, file: BuiltinTabsFile, id: string): boolean {
  if (viewer.readOnly || viewer.viewingAs) return false
  const email = viewer.email.trim().toLowerCase()
  return viewer.manager || Boolean(email && builtinEntry(file, id).owners.includes(email))
}
export function builtinTabsReason(viewer: Viewer, git: Git, file: BuiltinTabsFile, id: string): string {
  const name = builtinTabHosts[id]?.name ?? id
  return gitReasonOf(git) || (viewer.readOnly ? readOnlyMenuReason : viewer.viewingAs ? 'View as is on: nothing is saved.' : '')
    || (builtinOwns(viewer, file, id) ? '' : `Only the Tool Owner and the co-owners of ${name} add and change its tabs. The Tool Owner names the co-owners with ⋯ → Co-owners… on ${name}.`)
}
// The co-owners of a built-in page: the Tool Owner only; on a page of the shared records also its co-owners (PGR-11,
// coOwner: the viewer is one, as read from this file).
export function builtinOwnersReason(viewer: Viewer, git: Git, id: string, coOwner = false): string {
  const name = builtinOwnerHosts[id]?.name ?? id
  const records = !isBuiltinTabHost(id)
  return gitReasonOf(git) || (viewer.readOnly ? readOnlyMenuReason : viewer.viewingAs ? 'View as is on: nothing is saved.' : '')
    || (viewer.manager || (records && coOwner) ? '' : records ? `Only the Tool Owner and the co-owners of ${name} set who changes it.` : `Only the Tool Owner (“Manage pages and menu groups”) names the co-owners of ${name}.`)
}
