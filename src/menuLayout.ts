import { isEmail, normalEmail, type Action } from './access.ts'
import { cannotMerge, merge3 } from './gitSaveQueue.ts'
import { pageGroups, pages as registryPages, type PageMeta } from './pages/registry.ts'

// PGB-01…PGB-14 Page builder: pages a Tool Owner (or a group's co-owner) adds without a release of the tool, each of a
// page type, placed in any menu group that accepts added pages or in a group of their own. The menu layout is one shared
// file in the Git data repository, menu-layout.json next to the planning data (not in on-demand/, where every file is a
// page): the custom groups (name, order), each group's settings (accepts added pages, co-owners — built-in groups too)
// and each page's placement (group, order, icon, type, co-owners). The pages' tables stay in on-demand/<page-id>.json.

// PGB-01: the page types: Table, Table + Insights and (DSH-01) On-Demand Dashboard; a Release page for a new stream is a later kind
// (a new key here, its own page component), so a file naming a kind this build does not know keeps it as written and
// shows the page as Table + Insights.
export type PageKind = 'table' | 'table-insights' | 'dashboard'
export const pageKinds: { key: PageKind; label: string; detail: string }[] = [
  { key: 'table', label: 'Table', detail: 'A table the team sets up itself: columns, rows, search, export.' },
  { key: 'table-insights', label: 'Table + Insights', detail: 'The same table with an Insights tab of charts and summary tables from its rows.' },
  { key: 'dashboard', label: 'On-Demand Dashboard', detail: 'Read only: KPI tiles, charts and summary tables over the rows of table pages, with a period filter.' },
]
export const kindLabel = (kind: string) => pageKinds.find((entry) => entry.key === kind)?.label ?? 'Table + Insights'
export const defaultKind: PageKind = 'table-insights'

// PGB-05: a small fixed set of icons (one symbol each, as the built-in pages have).
export const pageIcons: { icon: string; label: string }[] = [
  { icon: '▦', label: 'Table' }, { icon: '▤', label: 'List' }, { icon: '◫', label: 'Board' }, { icon: '◉', label: 'Target' },
  { icon: '◇', label: 'Diamond' }, { icon: '◈', label: 'Gem' }, { icon: '◎', label: 'Ring' }, { icon: '◔', label: 'Gauge' },
  { icon: '⚑', label: 'Flag' }, { icon: '★', label: 'Star' }, { icon: '✎', label: 'Pencil' }, { icon: '☰', label: 'Lines' },
]
export const defaultIcon = '▦'

export const menuLayoutFile = 'menu-layout.json'
export const onDemandGroup = 'on-demand'
// PGB-98: where an added page goes when its group is no longer in the menu.
export const orphanGroup = 'data-insights'
// PGB-90: the built-in group of each person's own private pages (src/playground.ts): never a shared page's group.
export const playgroundGroup = 'my-playground'
export const maxGroups = 30, maxOwners = 50, maxGroupName = 40, maxLayoutPages = 300
const slug = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
// The built-in groups of the menu (Settings aside: the Admin pages are not configurable), by a fixed id.
export const builtInGroups = pageGroups.filter((name) => name !== 'Settings').map((name) => ({ id: slug(name), name: name as string }))
export const builtInGroupOf = (name: string) => builtInGroups.find((group) => group.name === name)?.id ?? ''
const customIdPattern = /^g-[a-z0-9][a-z0-9-]{0,37}$/
const pageIdPattern = /^[a-z0-9][a-z0-9-]{0,39}$/

// What the file keeps. A built-in group has no name (the menu fixes it); a custom one has a name and an order.
// PGB-44: a built-in group has an order too once the Tool Owner moved a group (every group then has one, 1…n, in one
// order with the custom groups); PGB-45: pageOrder — the order of the built-in group's own pages (their page ids).
// PGB-93: label — the name the Tool Owner gave My Playground (the only built-in group that is renamed; absent: My Playground).
export interface GroupSettings { name?: string; order?: number; acceptsPages: boolean; owners: string[]; pageOrder?: string[]; removed?: boolean; label?: string }
// PGB-19: hidden — the page is hidden from the menu, Home and search for everyone (its files stay in Git).
// TVL-25: ownersFromList — the co-owners of the page that were written there from the Tool Validations list's co-owners
// (the page is a tab of Tool Validations), a subset of owners; the others were added by hand. Only these are removed again
// when they leave the list.
// PGB-40: home — the page has a button on Home (NAV-60); homeLabel — its label when it is not the page's name.
// PGR-01…PGR-05: contribute — who adds rows to the page and changes the rows they added: everyone who sees the page
// (absent, the default), only the people named in contributors ('named', work e-mails) or only its owners ('owners').
export type ContributeMode = 'everyone' | 'named' | 'owners'
export interface Placement { type: string; group: string; order: number; icon: string; owners: string[]; hidden?: boolean; ownersFromList?: string[]; home?: boolean; homeLabel?: string; contribute?: 'named' | 'owners'; contributors?: string[]; sharedRows?: true }
// PGB-49…PGB-51: a built-in page's own menu entry as the Tool Owner changed it — its group (a plain built-in group or a group
// of your own), its name in the menu, hidden from the menu. Absent: as built.
export interface BuiltInPageEdit { group?: string; name?: string; hidden?: boolean }
export interface MenuLayout { schema: 1; kind: 'menu-layout'; groups: Record<string, GroupSettings>; pages: Record<string, Placement>; builtInPages?: Record<string, BuiltInPageEdit> }
export const emptyLayout = (): MenuLayout => ({ schema: 1, kind: 'menu-layout', groups: {}, pages: {} })

// A group as the menu shows it.
export interface MenuGroup { id: string; name: string; builtIn: boolean; order: number; acceptsPages: boolean; owners: string[] }

// NAV-117: the group Data & governance became Documentation; its place and its co-owners in a layout go there. A layout that
// has both keeps the new one. PGB-98: the pages that were in it are without a group.
const groupId = (value: unknown) => value === 'data-governance' ? 'documentation' : value
const cleanName = (name: string, max = maxGroupName) => name.trim().replace(/\s+/g, ' ').slice(0, max)
// PGB-08: co-owners are work emails, lower case, each once, at most 50.
export function ownersOf(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[\s,;]+/) : []
  return [...new Set(list.filter((entry): entry is string => typeof entry === 'string' && isEmail(entry)).map(normalEmail))].slice(0, maxOwners)
}
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100000, Math.round(value))) : undefined

// ---- the file (PGB-03) ----
// Read and validated: anything that is not a menu layout is refused (shown as an error, the last layout kept); unknown
// groups, bad ids and emails are dropped; a custom group without a name is dropped; a page's unknown icon becomes the
// default; its type is kept as written (a later kind) and shown as Table + Insights by this build.
export function parseMenuLayout(raw: string): MenuLayout {
  let data: unknown
  try { data = JSON.parse(raw) } catch { throw new Error(`${menuLayoutFile} is not valid JSON.`) }
  const file = data as Partial<Record<keyof MenuLayout, unknown>> | null
  if (!file || typeof file !== 'object' || Array.isArray(file) || file.kind !== 'menu-layout' || file.schema !== 1) throw new Error(`${menuLayoutFile} is not a menu layout (schema 1, kind menu-layout).`)
  const record = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, Record<string, unknown> | null> : {}
  const groups: Record<string, GroupSettings> = {}
  const savedGroups = record(file.groups)
  for (const [savedId, entry] of Object.entries(savedGroups)) {
    if (!entry || typeof entry !== 'object') continue
    const id = groupId(savedId) as string
    if (id !== savedId && savedGroups[id]) continue
    const builtIn = builtInGroups.some((group) => group.id === id)
    if (!builtIn && !customIdPattern.test(id)) continue
    const name = typeof entry.name === 'string' ? cleanName(entry.name) : ''
    if (!builtIn && !name) continue
    if (!builtIn && Object.values(groups).filter((group) => group.name != null).length >= maxGroups) continue
    const order = number(entry.order), pageOrder = pageOrderOf(entry.pageOrder)
    const label = id === playgroundGroup && typeof entry.label === 'string' ? cleanName(entry.label) : ''
    // PGB-90: My Playground always accepts each person's own pages and has no co-owners (its pages are private).
    groups[id] = { ...(builtIn ? (order != null ? { order } : {}) : { name, order: order ?? 0 }), ...(pageOrder.length ? { pageOrder } : {}), acceptsPages: id === playgroundGroup || (builtIn ? entry.acceptsPages === true || (entry.acceptsPages == null && id === onDemandGroup) : entry.acceptsPages !== false), owners: id === playgroundGroup ? [] : ownersOf(entry.owners), ...(entry.removed === true && removableBuiltIn(id) ? { removed: true } : {}), ...(label ? { label } : {}) }
  }
  const pages: Record<string, Placement> = {}
  for (const [id, entry] of Object.entries(record(file.pages))) {
    if (!entry || typeof entry !== 'object' || !pageIdPattern.test(id) || Object.keys(pages).length >= maxLayoutPages) continue
    const type = typeof entry.type === 'string' && /^[a-z][a-z-]{0,29}$/.test(entry.type) ? entry.type : defaultKind
    // PGB-97: a shared page is never placed in My Playground (only private pages are shown there).
    // PGB-98: a page without a group of this build goes to Data Insights.
    const asked = entry.group
    const group = typeof asked === 'string' && asked !== playgroundGroup && (customIdPattern.test(asked) || builtInGroups.some((item) => item.id === asked)) ? asked : orphanGroup
    const icon = pageIcons.some((item) => item.icon === entry.icon) ? entry.icon as string : defaultIcon
    const owners = ownersOf(entry.owners)
    pages[id] = { type, group, order: number(entry.order) ?? 0, icon, owners, ...optional({ hidden: entry.hidden === true, home: entry.home === true, homeLabel: entry.homeLabel }), ...fromList(owners, entry.ownersFromList), ...contributing(entry.contribute, entry.contributors), ...(entry.sharedRows === true ? { sharedRows: true as const } : {}) }
  }
  const builtInPages = parseBuiltInPages(file.builtInPages)
  // PGB-45, PGB-49: a group's page order keeps only the built-in pages that belong there (their own group, or moved there).
  for (const [id, group] of Object.entries(groups)) {
    if (!group.pageOrder) continue
    const keep = group.pageOrder.filter((pageId) => { const page = registryPages.find((entry) => entry.id === pageId); return page && (builtInPages[pageId]?.group ?? slug(page.group)) === id })
    if (keep.length) group.pageOrder = keep; else delete group.pageOrder
  }
  return { schema: 1, kind: 'menu-layout', groups, pages, ...(Object.keys(builtInPages).length ? { builtInPages } : {}) }
}
// PGB-49…PGB-51: the edits of the built-in pages — only pages that may be edited, a group id of the right shape (one that
// is not in the menu falls back to the page's own group when shown), a name of at most 40 characters, hidden.
function parseBuiltInPages(value: unknown): Record<string, BuiltInPageEdit> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const out: Record<string, BuiltInPageEdit> = {}
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!editableBuiltIn(id) || !raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const entry = raw as Record<string, unknown>
    const asked = entry.group
    const group = typeof asked === 'string' && (customIdPattern.test(asked) || moveTargetsBuiltIn.includes(asked)) ? asked : ''
    const name = typeof entry.name === 'string' ? cleanName(entry.name) : ''
    const edit: BuiltInPageEdit = { ...(group ? { group } : {}), ...(name ? { name } : {}), ...(entry.hidden === true ? { hidden: true } : {}) }
    if (Object.keys(edit).length) out[id] = edit
  }
  return out
}
// PGB-19, PGB-40: the optional fields of a placement, written only when set (a layout without them is written as before).
export const maxHomeLabel = 40
export const homeLabelOf = (value: unknown) => typeof value === 'string' ? cleanName(value, maxHomeLabel) : ''
// PGB-40: the label kept — none when it is empty or the page's name (the button then follows a rename).
export const homeLabelFor = (choice: { home: boolean; label: string }, name: string) => { const label = homeLabelOf(choice.label); return choice.home && label && label !== homeLabelOf(name) ? label : '' }
function optional(page: { hidden?: boolean; home?: boolean; homeLabel?: unknown }): { hidden?: true; home?: true; homeLabel?: string } {
  const label = page.home ? homeLabelOf(page.homeLabel) : ''
  return { ...(page.hidden ? { hidden: true } : {}), ...(page.home ? { home: true } : {}), ...(label ? { homeLabel: label } : {}) }
}
// PGR-02: who contributes — written only when it is not everyone; the people named only with 'named' (work e-mails).
export function contributing(mode: unknown, people: unknown): { contribute?: 'named' | 'owners'; contributors?: string[] } {
  if (mode === 'owners') return { contribute: 'owners' }
  if (mode === 'named') return { contribute: 'named', contributors: ownersOf(people) }
  return {}
}
// PGR-01: the person who adds a page is its owner (first among its owners), with the co-owners they name.
export const creatorFirst = (email: string, owners: string[]) => email ? [...new Set([email.trim().toLowerCase(), ...owners])] : owners
export const contributeOf = (placement: Pick<Placement, 'contribute'>): ContributeMode => placement.contribute ?? 'everyone'
// PGR-10, PGR-11: the Owner and the Co-owners of a page, as Add page, Edit the page and Page rights name them — kept as
// one list, the owner first (PGR-01), so nothing changes in menu-layout.json; on a records page the owner is the Tool
// Owner and the list holds the co-owners only.
export interface OwnersChoice { owner: string; coOwners: string[] }
export const ownersChoiceOf = (owners: string[]): OwnersChoice => ({ owner: owners[0] ?? '', coOwners: owners.slice(1) })
export const ownersFromChoice = (choice: OwnersChoice): string[] => ownersOf([choice.owner, ...choice.coOwners].filter(Boolean))
// The owners of a page being added: the Owner first; the person adding it stays among them (a co-owner when they picked
// someone else as the Owner); without an Owner, the person adding it is the owner (creatorFirst).
export const addedPageOwners = (creator: string, choice: OwnersChoice) => choice.owner ? ownersFromChoice({ owner: choice.owner, coOwners: [creator.trim().toLowerCase(), ...choice.coOwners] }) : creatorFirst(creator, choice.coOwners)
// The Owner typed that is not a work e-mail ('' when it is one, or empty).
export const ownerProblem = (choice: OwnersChoice) => choice.owner && !ownersOf([choice.owner]).length ? `The Owner “${choice.owner}” is not a work e-mail: pick a person from the list.` : ''
// TVL-25: the owners written from the Tool Validations list — only those still among the page's owners, written only when
// there are some.
function fromList(owners: string[], value: unknown): { ownersFromList?: string[] } {
  const listed = ownersOf(value).filter((email) => owners.includes(email))
  return listed.length ? { ownersFromList: listed } : {}
}
// Groups and pages in id order, so two saves of the same layout are the same text.
export function serializeMenuLayout(layout: MenuLayout) {
  const sortedKeys = <T>(entries: Record<string, T>) => Object.fromEntries(Object.keys(entries).sort().map((key) => [key, entries[key]]))
  const groups = sortedKeys(Object.fromEntries(Object.entries(layout.groups).map(([id, group]) => [id, { ...(group.name != null ? { name: group.name, order: group.order ?? 0 } : group.order != null ? { order: group.order } : {}), acceptsPages: group.acceptsPages, owners: group.owners, ...(group.pageOrder?.length ? { pageOrder: group.pageOrder } : {}), ...(group.removed ? { removed: true } : {}), ...(group.label ? { label: group.label } : {}) }])))
  const pages = sortedKeys(Object.fromEntries(Object.entries(layout.pages).map(([id, page]) => [id, { type: page.type, group: page.group, order: page.order, icon: page.icon, owners: page.owners, ...optional(page), ...fromList(page.owners, page.ownersFromList), ...contributing(page.contribute, page.contributors), ...(page.sharedRows ? { sharedRows: true as const } : {}) }])))
  const edits = Object.entries(layout.builtInPages ?? {}).filter(([, edit]) => edit.group || edit.name || edit.hidden).map(([id, edit]): [string, BuiltInPageEdit] => [id, { ...(edit.group ? { group: edit.group } : {}), ...(edit.name ? { name: edit.name } : {}), ...(edit.hidden ? { hidden: true } : {}) }])
  return `${JSON.stringify({ schema: 1, kind: 'menu-layout', groups, pages, ...(edits.length ? { builtInPages: sortedKeys(Object.fromEntries(edits)) } : {}) }, null, 2)}\n`
}

// ---- reading the layout (PGB-02, PGB-04) ----
const builtInSettings = (layout: MenuLayout, id: string): GroupSettings => layout.groups[id] ?? { acceptsPages: id === onDemandGroup || id === playgroundGroup, owners: [] }
// Every group of the menu in menu order. The default order (PGB-04): the built-in ones as the menu has them, the custom
// ones by their order after On-Demand. PGB-44: once every built-in group has an order (the Tool Owner moved a group),
// every group follows its order (equal orders: the default order decides). A layout where a built-in group has none (an
// older app version saved it, LIM-731) is shown in the default order.
export function menuGroups(layout: MenuLayout): MenuGroup[] {
  // PGB-93: a layout saved with an order of every group before My Playground existed keeps that order; My Playground,
  // without an order of its own, is then last (before Admin).
  const ordered0 = hasGroupOrder(layout)
  const builtIn = builtInGroups.map((group, index) => { const settings = builtInSettings(layout, group.id); return { id: group.id, name: group.id === playgroundGroup ? settings.label || group.name : group.name, builtIn: true, order: settings.order ?? (ordered0 ? Number.MAX_SAFE_INTEGER : index), acceptsPages: settings.acceptsPages, owners: settings.owners, removed: Boolean(settings.removed) } })
  const custom = Object.entries(layout.groups).filter(([id, group]) => customIdPattern.test(id) && group.name).map(([id, group]) => ({ id, name: group.name!, builtIn: false, order: group.order ?? 0, acceptsPages: group.acceptsPages, owners: group.owners }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))
  const at = builtIn.findIndex((group) => group.id === onDemandGroup)
  const standard = [...builtIn.slice(0, at + 1), ...custom, ...builtIn.slice(at + 1)]
  const ordered = !ordered0 ? standard : standard.map((group, index) => ({ group, index })).sort((a, b) => a.group.order - b.group.order || a.index - b.index).map(({ group }) => group)
  // PGB-52: a removed built-in group (On-Demand, Other views) is not in the menu; Menu groups & pages lists it to restore.
  return ordered.filter((group) => !('removed' in group && group.removed)).map(({ id, name, builtIn: isBuiltIn, order, acceptsPages, owners }) => ({ id, name, builtIn: isBuiltIn, order, acceptsPages, owners }))
}
// PGB-52: the built-in groups the Tool Owner may remove (each holds no page of its own: On-Demand only added pages, Other
// views the connections and exports not mapped to a stream, which stay reachable from Admin → Streams and their links).
export const removableGroups = ['on-demand', 'other-views']
export const removableBuiltIn = (id: string) => removableGroups.includes(id)
export const isGroupRemoved = (layout: MenuLayout, id: string) => removableBuiltIn(id) && layout.groups[id]?.removed === true
export const removedGroups = (layout: MenuLayout) => builtInGroups.filter((group) => isGroupRemoved(layout, group.id))
// PGB-44: whether the layout holds an order of every group (else the default order applies).
// PGB-93: My Playground is not needed for that (a layout saved before it existed has no order for it).
export const hasGroupOrder = (layout: MenuLayout) => builtInGroups.every((group) => group.id === playgroundGroup || typeof layout.groups[group.id]?.order === 'number')
// The menu's group ids in the default order (where the order of the groups is not saved; PGB-44's Home and defaults).
export function defaultGroupOrder(layout: MenuLayout): string[] {
  const unordered = { ...layout, groups: Object.fromEntries(Object.entries(layout.groups).map(([id, group]) => [id, group.name == null ? { ...group, order: undefined } : group])) }
  return menuGroups(unordered).map((group) => group.id)
}
// PGB-45: the built-in pages of a built-in group whose pages are listed one by one (Data Insights, My Work,
// Documentation — not Release Details, whose streams are A–Z, NAV-52, nor Other views), in the order kept in pageOrder,
// then the others in the order of the build. A page of another group or unknown to this build is never in pageOrder.
const orderable = (page: PageMeta) => !page.hidden && page.id !== 'board' && page.id !== 'ondemand' && page.id !== 'admin' && page.group !== 'Release Details' && page.group !== 'Home'
// PGB-49: the built-in pages whose menu entry the Tool Owner may edit (group, name, hidden): the ordered pages of Data
// Insights, My Work and Documentation — not Home, the Backlogs, Release Details' stream pages, On-Demand or Admin, whose
// places are fixed by the app (NAV-42, NAV-52, NAV-58, SET-14).
export const editableBuiltIn = (id: string) => registryPages.some((page) => page.id === id && orderable(page))
export const editBuiltInReason = (id: string) => editableBuiltIn(id) ? '' : id === 'home' ? 'Home is always first in the menu.' : id === 'admin' ? 'Admin is always last in the menu.' : id === 'board' ? 'The Backlogs are always under Home (NAV-58).' : id === 'ondemand' ? 'On-Demand lists the added pages themselves.' : 'A page of Release Details follows its stream (NAV-52).'
// PGB-49: the groups a built-in page may be moved to — the built-in groups that list pages one by one, and the groups of your own.
export const moveTargetsBuiltIn = ['data-insights', 'my-work', 'i-d-board', 'documentation']
export const builtInTargets = (layout: MenuLayout) => menuGroups(layout).filter((group) => !group.builtIn || moveTargetsBuiltIn.includes(group.id))
// PGB-49: the group a built-in page is shown in — its edit's group while that group is in the menu, else its own.
export function builtInGroupOfPage(layout: MenuLayout, page: PageMeta): string {
  const moved = layout.builtInPages?.[page.id]?.group
  return moved && builtInTargets(layout).some((group) => group.id === moved) ? moved : slug(page.group)
}
// PGB-50, PGB-51: its name in the menu (empty: as built) and whether it is hidden from the menu.
export const builtInName = (layout: MenuLayout, page: Pick<PageMeta, 'id' | 'label'>) => layout.builtInPages?.[page.id]?.name || page.label
export const builtInHidden = (layout: MenuLayout, id: string) => layout.builtInPages?.[id]?.hidden === true
export const hasBuiltInEdits = (layout: MenuLayout) => Object.keys(layout.builtInPages ?? {}).length > 0
function pageOrderOf(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string' && editableBuiltIn(id)))] : []
}
// PGB-45, PGB-49: the built-in pages shown in a group (also one of your own), in the order kept in pageOrder, then the
// others in the order of the build.
export function builtInPagesOf(layout: MenuLayout, groupId: string): PageMeta[] {
  const list = registryPages.filter((page) => orderable(page) && builtInGroupOfPage(layout, page) === groupId), kept = layout.groups[groupId]?.pageOrder ?? []
  const rank = (page: PageMeta) => { const at = kept.indexOf(page.id); return at < 0 ? kept.length + registryPages.indexOf(page) : at }
  return [...list].sort((a, b) => rank(a) - rank(b))
}
// PGB-49…PGB-51: a built-in page's edit changed (group, name, hidden); a name equal to the built name, or an edit back to
// the page as built, is not kept. Moved to another group, it is last there.
export function editBuiltInPage(layout: MenuLayout, id: string, change: BuiltInPageEdit): MenuLayout {
  const page = registryPages.find((entry) => entry.id === id)
  if (!page || !editableBuiltIn(id)) throw new Error(editBuiltInReason(id))
  const now = layout.builtInPages?.[id] ?? {}
  const next: BuiltInPageEdit = { ...now, ...change }
  const name = next.name ? cleanName(next.name) : ''
  const own = slug(page.group)
  const edit: BuiltInPageEdit = { ...(next.group && next.group !== own ? { group: next.group } : {}), ...(name && name !== page.label ? { name } : {}), ...(next.hidden ? { hidden: true } : {}) }
  const pagesEdits = { ...(layout.builtInPages ?? {}) }
  if (Object.keys(edit).length) pagesEdits[id] = edit; else delete pagesEdits[id]
  const moved = builtInGroupOfPage(layout, page) !== (edit.group ?? own)
  const groups = moved ? Object.fromEntries(Object.entries(layout.groups).map(([key, group]) => [key, group.pageOrder?.includes(id) ? { ...group, pageOrder: group.pageOrder.filter((entry) => entry !== id) } : group])) : layout.groups
  const result: MenuLayout = { ...layout, groups, builtInPages: pagesEdits }
  if (!Object.keys(pagesEdits).length) delete result.builtInPages
  return result
}
// PGB-50: the menu name is unique among the menu's names (letter case and spaces ignored), as group names are (PGB-15).
export function builtInNameError(layout: MenuLayout, id: string, name: string, otherNames: string[] = []) {
  const clean = cleanName(name).toLowerCase()
  if (!clean) return ''
  const taken = [...registryPages.filter((page) => page.id !== id && page.group !== 'Settings').map((page) => builtInName(layout, page).toLowerCase()), ...otherNames.map((entry) => entry.toLowerCase())]
  return taken.includes(clean) ? `“${cleanName(name)}” is already the name of another page in the menu: choose another name.` : ''
}
// PGB-49: Restore the default pages — every built-in page back in its own group with its own name, shown.
export function resetBuiltInPages(layout: MenuLayout): MenuLayout {
  const groups = Object.fromEntries(Object.entries(layout.groups).map(([key, group]) => { if (!group.pageOrder) return [key, group]; const keep = group.pageOrder.filter((id) => { const page = registryPages.find((entry) => entry.id === id); return page && slug(page.group) === key }); const next: GroupSettings = { ...group, pageOrder: keep }; if (!keep.length) delete next.pageOrder; return [key, next] }))
  const result: MenuLayout = { ...layout, groups }
  delete result.builtInPages
  return result
}
// PGB-52: a removable built-in group taken out of the menu, or put back.
export function setGroupRemoved(layout: MenuLayout, id: string, removed: boolean): MenuLayout {
  if (!removableBuiltIn(id)) throw new Error('Only On-Demand and Other views can be removed from the menu.')
  const group = { ...builtInSettings(layout, id) }
  if (removed) group.removed = true; else delete group.removed
  return { ...layout, groups: { ...layout.groups, [id]: group } }
}
// PGB-45: a built-in page moved one place up or down among its group's built-in pages (the whole order is written).
export function moveBuiltInPage(layout: MenuLayout, groupId: string, pageId: string, by: -1 | 1): MenuLayout {
  const ids = builtInPagesOf(layout, groupId).map((page) => page.id as string)
  const from = ids.indexOf(pageId), to = from + by
  if (from < 0 || to < 0 || to >= ids.length) return layout
  ids.splice(from, 1); ids.splice(to, 0, pageId)
  return { ...layout, groups: { ...layout.groups, [groupId]: { ...(layout.groups[groupId] ?? builtInSettings(layout, groupId)), pageOrder: ids } } }
}
export const findGroup = (layout: MenuLayout, id: string) => menuGroups(layout).find((group) => group.id === id)
// PGB-04: a page's placement; a page without one (CoNQ and the pages added before the page builder) is a Table + Insights
// page in On-Demand, in name order after the placed ones. PGB-98: a page whose group is not in the menu shows in Data Insights.
export function placementOf(layout: MenuLayout, pageId: string): Placement & { placed: boolean } {
  const placed = layout.pages[pageId]
  const base = placed ?? { type: defaultKind, group: onDemandGroup, order: Number.MAX_SAFE_INTEGER, icon: defaultIcon, owners: [] }
  return { ...base, group: findGroup(layout, base.group) ? base.group : orphanGroup, placed: Boolean(placed) }
}
export const kindOf = (layout: MenuLayout, pageId: string): PageKind => { const type = placementOf(layout, pageId).type; return type === 'table' || type === 'dashboard' ? type : 'table-insights' }
// DSH-01: an On-Demand Dashboard page holds no rows; it is never a data source of another dashboard.
export const isDashboard = (layout: MenuLayout, pageId: string) => layout.pages[pageId]?.type === 'dashboard'
// The pages of a group in menu order: by their order, then by name.
export function pagesOfGroup<T extends { id: string; name: string }>(layout: MenuLayout, pages: T[], groupId: string): T[] {
  return pages.filter((page) => placementOf(layout, page.id).group === groupId)
    .sort((a, b) => placementOf(layout, a.id).order - placementOf(layout, b.id).order || a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) || a.id.localeCompare(b.id))
}

// ---- changing the layout (PGB-05…PGB-07) ----
const names = (layout: MenuLayout) => menuGroups(layout).map((group) => group.name.toLowerCase())
export function groupNameError(layout: MenuLayout, name: string, except = '') {
  const value = cleanName(name)
  if (!value) return 'Give the group a name.'
  if (menuGroups(layout).some((group) => group.id !== except && group.name.toLowerCase() === value.toLowerCase())) return `There is already a group named “${value}”.`
  if (name.trim().length > maxGroupName) return `A group name has at most ${maxGroupName} characters.`
  return ''
}
export function addGroup(layout: MenuLayout, name: string, settings: Partial<GroupSettings> = {}): { layout: MenuLayout; id: string } {
  const problem = groupNameError(layout, name)
  if (problem) throw new Error(problem)
  if (menuGroups(layout).filter((group) => !group.builtIn).length >= maxGroups) throw new Error(`At most ${maxGroups} groups of your own.`)
  const base = `g-${slug(name).slice(0, 30) || 'group'}`
  let id = base
  for (let n = 2; layout.groups[id] || names(layout).includes(id); n++) id = `${base}-${n}`
  // PGB-44: last of the custom groups — with an order of every group, last in the menu (before Admin).
  const order = Math.max(0, ...menuGroups(layout).filter((group) => !group.builtIn || hasGroupOrder(layout)).map((group) => group.order)) + 1
  return { id, layout: { ...layout, groups: { ...layout.groups, [id]: { name: cleanName(name), order, acceptsPages: settings.acceptsPages ?? true, owners: ownersOf(settings.owners ?? []) } } } }
}
export function renameGroup(layout: MenuLayout, id: string, name: string): MenuLayout {
  // PGB-93: My Playground is the one built-in group the Tool Owner renames (its name in the menu; the empty name or
  // "My Playground" is the default again).
  if (id === playgroundGroup) {
    const clean = cleanName(name), problem = clean ? groupNameError(layout, name, id) : ''
    if (problem) throw new Error(problem)
    const next = { ...builtInSettings(layout, id) }
    if (clean && clean !== 'My Playground') next.label = clean; else delete next.label
    return { ...layout, groups: { ...layout.groups, [id]: next } }
  }
  const group = layout.groups[id]
  if (!group?.name) throw new Error('A built-in group cannot be renamed.')
  const problem = groupNameError(layout, name, id)
  if (problem) throw new Error(problem)
  return { ...layout, groups: { ...layout.groups, [id]: { ...group, name: cleanName(name) } } }
}
export function setGroupSettings(layout: MenuLayout, id: string, settings: { acceptsPages: boolean; owners: string[] }): MenuLayout {
  if (id === playgroundGroup) return layout
  const group = findGroup(layout, id)
  if (!group) throw new Error('That group is no longer in the menu.')
  const current = layout.groups[id] ?? { acceptsPages: group.acceptsPages, owners: group.owners }
  return { ...layout, groups: { ...layout.groups, [id]: { ...current, acceptsPages: settings.acceptsPages, owners: ownersOf(settings.owners) } } }
}
// PGB-44: every group moves (↑ ↓), built-in ones too; the orders of all groups are written 1…n (a built-in group gets
// an entry with its settings as they are).
export function moveGroup(layout: MenuLayout, id: string, by: -1 | 1): MenuLayout {
  const order = menuGroups(layout).map((group) => group.id)
  const from = order.indexOf(id), to = from + by
  if (from < 0 || to < 0 || to >= order.length) return layout
  order.splice(from, 1); order.splice(to, 0, id)
  return { ...layout, groups: { ...layout.groups, ...Object.fromEntries(order.map((key, index) => [key, { ...(layout.groups[key] ?? builtInSettings(layout, key)), order: index + 1 }])) } }
}
// PGB-44: the default order again — the built-in groups' orders taken out (the custom groups keep theirs, after On-Demand).
export function resetGroupOrder(layout: MenuLayout): MenuLayout {
  return { ...layout, groups: Object.fromEntries(Object.entries(layout.groups).map(([id, group]) => { if (group.name != null) return [id, group]; const next = { ...group }; delete next.order; return [id, next] })) }
}
// PGB-06: only an empty custom group can be removed (its pages moved or removed first).
export function removeGroupReason(layout: MenuLayout, id: string, pageIds: string[]) {
  const group = findGroup(layout, id)
  if (!group) return 'That group is no longer in the menu.'
  if (group.builtIn && !removableBuiltIn(id)) return 'A built-in group cannot be removed; it can only be configured.'
  // PGB-52: the added pages placed in it (also those without a placement, in On-Demand) and the built-in pages moved to it.
  const held = pageIds.filter((page) => placementOf(layout, page).group === id).length + (group.builtIn ? 0 : builtInPagesOf(layout, id).length)
  return held ? `Move or remove its ${held} page${held === 1 ? '' : 's'} first: only an empty group can be removed.` : ''
}
export function removeGroup(layout: MenuLayout, id: string, pageIds: string[]): MenuLayout {
  const problem = removeGroupReason(layout, id, pageIds)
  if (problem) throw new Error(problem)
  if (removableBuiltIn(id)) return setGroupRemoved(layout, id, true)
  const groups = { ...layout.groups }; delete groups[id]
  return { ...layout, groups }
}
// A page placed in a group: last in it unless an order is given.
export function placePage(layout: MenuLayout, pageId: string, placement: Partial<Placement>, pageIds: string[] = []): MenuLayout {
  const current = placementOf(layout, pageId)
  const group = placement.group ?? current.group
  if (!findGroup(layout, group)) throw new Error('That group is no longer in the menu.')
  const moved = group !== current.group || !current.placed
  const others = pageIds.filter((id) => id !== pageId && placementOf(layout, id).group === group).map((id) => placementOf(layout, id).order).filter((order) => order < Number.MAX_SAFE_INTEGER)
  const order = placement.order ?? (moved ? Math.max(0, ...others) + 1 : current.order)
  const owners = ownersOf(placement.owners ?? current.owners)
  return { ...layout, pages: { ...layout.pages, [pageId]: { type: placement.type ?? current.type, group, order, icon: placement.icon ?? current.icon, owners, ...optional({ hidden: placement.hidden ?? current.hidden, home: placement.home ?? current.home, homeLabel: 'homeLabel' in placement ? placement.homeLabel : current.homeLabel }), ...fromList(owners, placement.ownersFromList ?? current.ownersFromList), ...('contribute' in placement ? contributing(placement.contribute, placement.contributors) : contributing(current.contribute, current.contributors)), ...(('sharedRows' in placement ? placement.sharedRows : current.sharedRows) ? { sharedRows: true as const } : {}) } } }
}
// Reorder within a group (↑ ↓): the group's pages get orders 1…n, so pages never placed before are placed too.
// PGB-46: a tab page (PGB-34, TVL-15) has no place of its own in the group (it is listed under its host), and a shown page
// moves past the hidden pages next to it, so that every ↑ ↓ changes the menu.
export function movePage<T extends { id: string; name: string; tabOf?: string }>(layout: MenuLayout, pages: T[], pageId: string, by: -1 | 1, tabs: string[] = []): MenuLayout {
  const group = placementOf(layout, pageId).group
  const ids = pagesOfGroup(layout, pages.filter((page) => !page.tabOf && !tabs.includes(page.id)), group).map((page) => page.id)
  const from = ids.indexOf(pageId)
  let to = from + by
  if (from >= 0 && !isHidden(layout, pageId)) while (to >= 0 && to < ids.length && isHidden(layout, ids[to])) to += by
  if (from < 0 || to < 0 || to >= ids.length) return layout
  ids.splice(from, 1); ids.splice(to, 0, pageId)
  return { ...layout, pages: { ...layout.pages, ...Object.fromEntries(ids.map((id, index) => { const current = placementOf(layout, id); return [id, { type: current.type, group, order: index + 1, icon: current.icon, owners: current.owners, ...optional(current), ...fromList(current.owners, current.ownersFromList), ...contributing(current.contribute, current.contributors), ...(current.sharedRows ? { sharedRows: true as const } : {}) }] })) } }
}
// PGB-19: hide or show a page (a field of its placement, merged like the others, GIT-17).
export const setHidden = (layout: MenuLayout, pageId: string, hidden: boolean, pageIds: string[] = []): MenuLayout => placePage(layout, pageId, { hidden }, pageIds)
export const isHidden = (layout: MenuLayout, pageId: string) => layout.pages[pageId]?.hidden === true
// PGB-40, NAV-60: the Home buttons — the pages with a button on Home, in the menu's order (the built-in groups, the
// custom ones after On-Demand, each group's pages in their order), among the pages the viewer sees in the menu (shown:
// a group's pages as the menu lists them, so hidden pages and pages the viewer may not open have none); the label is
// the one chosen or the page's name.
export function homeButtons<T extends { id: string; name: string }>(layout: MenuLayout, shown: (groupId: string) => T[]): { page: T; label: string; icon: string }[] {
  const order = menuGroups(layout).map((group) => group.id)
  return order.flatMap((groupId) => shown(groupId).flatMap((page) => { const placed = layout.pages[page.id]; return placed?.home && !placed.hidden ? [{ page, label: placed.homeLabel || page.name, icon: placed.icon }] : [] }))
}
// TVL-25: the co-owners of the Tool Validations list written to a page that is one of its tabs. The owners added by hand
// (those not in ownersFromList) are never touched; the owners this sync wrote before and that left the list are removed;
// the list's co-owners not yet on the page are added and remembered in ownersFromList. An owner who was on the page by
// hand before the list named them stays an owner added by hand. listOwners [] takes back every owner the list wrote (the
// page is no longer a tab). A page without a placement is left as it is.
export function withListOwners(layout: MenuLayout, pageId: string, listOwners: string[]): MenuLayout {
  const current = layout.pages[pageId]
  if (!current) return layout
  const before = current.ownersFromList ?? []
  const byHand = current.owners.filter((email) => !before.includes(email))
  const wanted = ownersOf(listOwners).filter((email) => !byHand.includes(email))
  const owners = ownersOf([...current.owners.filter((email) => byHand.includes(email) || wanted.includes(email)), ...wanted])
  const next: Placement = { ...current, owners }
  delete next.ownersFromList
  Object.assign(next, fromList(owners, wanted))
  return { ...layout, pages: { ...layout.pages, [pageId]: next } }
}
export function removePlacement(layout: MenuLayout, pageId: string): MenuLayout {
  if (!layout.pages[pageId]) return layout
  const pages = { ...layout.pages }; delete pages[pageId]
  return { ...layout, pages }
}

// Where a Git change of the menu cannot be made (the same reasons as on the pages, OND-07), PGB-12.
export function gitReasonOf(git: { connected: boolean; readOnly: boolean; isSample: boolean }) {
  return !git.connected ? 'Connect Git storage (My settings → Connections) to change the pages and the menu; they are shared through Git.' : git.readOnly ? 'View only: your Git token can read but not save.' : git.isSample ? 'Synthetic sample data is loaded. Saving to Git is disabled.' : ''
}

// ---- rights (PGB-08…PGB-11) ----
// The viewer as the rights see them: their work email (the one on the Time Writing connection, CON-82), their role
// permissions, whether the roles file is loaded (CON-101) and whether they manage pages and menu groups (CON-106).
// viewingAs (OND-102): View as is on — read only, nothing is saved.
export interface Viewer { email: string; can: (action: Action) => boolean; readOnly: boolean; manager: boolean; viewingAs?: boolean }
export const readOnlyMenuReason = 'Read only: the access roles are not loaded yet, so nothing can be changed in the menu.'
export const managerOnlyReason = 'Only a Tool Owner (“Manage pages and menu groups”) can create, rename, reorder, configure or remove menu groups. An Admin can change this in Admin → People & access → Role rights.'
// A group co-owner holds their group only while it accepts added pages.
export function isGroupOwner(layout: MenuLayout, groupId: string, email: string) {
  const group = findGroup(layout, groupId)
  return Boolean(email && group?.acceptsPages && group.owners.includes(normalEmail(email)))
}
export const isPageOwner = (layout: MenuLayout, pageId: string, email: string) => Boolean(email && layout.pages[pageId]?.owners.includes(normalEmail(email)))
// Groups and their settings: Tool Owner only.
export const groupReason = (viewer: Viewer) => viewer.readOnly ? readOnlyMenuReason : viewer.manager ? '' : managerOnlyReason
// Adding a page to a group: the group accepts added pages, and the viewer is a Tool Owner or one of its co-owners.
// PGB-90: everyone adds pages of their own to My Playground — whatever their role, also before the roles file is read
// (a private page changes nothing for anyone else); never while viewing as someone else.
export const viewAsPlaygroundReason = 'Viewing as someone else: My Playground shows nobody’s private pages and nothing is added.'
export function addPageReason(viewer: Viewer, layout: MenuLayout, groupId: string) {
  if (groupId === playgroundGroup) return viewer.viewingAs ? viewAsPlaygroundReason : findGroup(layout, groupId) ? '' : 'That group is no longer in the menu.'
  if (viewer.readOnly) return readOnlyMenuReason
  const group = findGroup(layout, groupId)
  if (!group) return 'That group is no longer in the menu.'
  if (!group.acceptsPages) return `“${group.name}” does not accept added pages. A Tool Owner can turn this on in Admin → Pages & reports → Menu groups & pages.`
  return viewer.manager || isGroupOwner(layout, groupId, viewer.email) || setupInOnDemand(viewer, groupId) ? '' : `Only a Tool Owner or a co-owner of the group “${group.name}”${groupId === onDemandGroup ? ' (or a role allowed “Set up On-Demand pages”)' : ''} can add pages to it.`
}
// CON-103: a role allowed "Set up On-Demand pages" adds, renames, reorders and removes the pages of the On-Demand
// group (OND-10).
const setupInOnDemand = (viewer: Viewer, groupId: string) => groupId === onDemandGroup && viewer.can('ondemand.setup')
// The groups the viewer may add a page to.
export const groupsForAdding = (viewer: Viewer, layout: MenuLayout) => menuGroups(layout).filter((group) => !addPageReason(viewer, layout, group.id))
// A page in the menu — rename, reorder, its co-owners: a Tool Owner or a co-owner of the page's group (PGB-20: deleting
// is the Tool Owner's only, deleteReason).
export function pageMenuReason(viewer: Viewer, layout: MenuLayout, pageId: string) {
  if (viewer.readOnly) return readOnlyMenuReason
  const groupId = placementOf(layout, pageId).group, group = findGroup(layout, groupId)
  return viewer.manager || isGroupOwner(layout, groupId, viewer.email) || setupInOnDemand(viewer, groupId) ? '' : `Only a Tool Owner or a co-owner of the group “${group?.name ?? 'On-Demand'}”${groupId === onDemandGroup ? ' (or a role allowed “Set up On-Demand pages”)' : ''} can change this page in the menu.`
}
// PGB-19: hiding and showing a page — a Tool Owner, a co-owner of the page or of its group (while it accepts pages), or
// in On-Demand a role allowed "Set up On-Demand pages". Fail closed without the roles file.
export function hideReason(viewer: Viewer, layout: MenuLayout, pageId: string) {
  if (viewer.readOnly) return readOnlyMenuReason
  const groupId = placementOf(layout, pageId).group, group = findGroup(layout, groupId)
  return viewer.manager || isGroupOwner(layout, groupId, viewer.email) || isPageOwner(layout, pageId, viewer.email) || setupInOnDemand(viewer, groupId) ? '' : `Only a Tool Owner or a co-owner of this page or of the group “${group?.name ?? 'On-Demand'}”${groupId === onDemandGroup ? ' (or a role allowed “Set up On-Demand pages”)' : ''} can hide or show this page.`
}
// PGB-20: deleting a page (its files in Git) — the Tool Owner only; everyone else hides it.
export const deleteReason = (viewer: Viewer) => viewer.readOnly ? readOnlyMenuReason : viewer.manager ? '' : 'Only a Tool Owner (“Manage pages and menu groups”) can delete a page. Hide it instead: it leaves the menu for everyone and its data stays in Git.'
// Moving a page to another group: into a group that accepts added pages; a Tool Owner anywhere, a group co-owner only
// between groups they co-own.
export function moveReason(viewer: Viewer, layout: MenuLayout, pageId: string, toGroup: string) {
  const from = placementOf(layout, pageId).group
  if (from === toGroup) return pageMenuReason(viewer, layout, pageId)
  // PGB-97: private pages stay in My Playground, and no shared page goes there.
  if (from === playgroundGroup) return 'A page of your own stays in My Playground (only you see it).'
  if (toGroup === playgroundGroup) return 'My Playground holds each person’s own pages only: a shared page cannot be moved there.'
  if (viewer.readOnly) return readOnlyMenuReason
  const target = findGroup(layout, toGroup)
  if (!target) return 'That group is no longer in the menu.'
  if (!target.acceptsPages) return `“${target.name}” does not accept added pages.`
  if (viewer.manager) return ''
  const holds = (groupId: string) => isGroupOwner(layout, groupId, viewer.email) || setupInOnDemand(viewer, groupId)
  return holds(from) && holds(toGroup) ? '' : 'Only a Tool Owner can move a page to another group; a group co-owner moves pages within their own group.'
}
// Setting up a page (columns, options, prefix, insights) and editing its rows: the role-wide right (CON-103), or a
// co-owner of the page or of its group. Fail closed: nothing without the roles file.
// PGR-03: rows — adding rows (and changing one's own); editAll — changing anyone's rows (owners, the Tool Owner and, until
// PGR-06 retires it, the role right "Edit On-Demand data"). contribute: everyone who sees the page, the people named, or
// only the owners (PGR-02).
export function pageRights(viewer: Viewer, layout: MenuLayout, pageId: string) {
  if (viewer.readOnly) return { setup: false, rows: false, owner: false, editAll: false, anyRow: false }
  const owner = isPageOwner(layout, pageId, viewer.email) || isGroupOwner(layout, placementOf(layout, pageId).group, viewer.email)
  const editAll = viewer.manager || viewer.can('ondemand.edit') || owner
  const rows = editAll || contributes(layout, pageId, viewer.email)
  // PGR-07: anyRow — changing any row one by one or with Edit selected rows: the owners, or every contributor when the
  // page's owners chose "Contributors can change every row" (sharedRows). Replace… and Upload Excel stay with editAll.
  return { setup: viewer.manager || viewer.can('ondemand.setup') || owner, rows, owner, editAll, anyRow: editAll || (rows && layout.pages[pageId]?.sharedRows === true) }
}
// PGR-02: whether the viewer is a contributor of the page by its setting (not counting owners).
export function contributes(layout: MenuLayout, pageId: string, email: string) {
  const placement = layout.pages[pageId]
  const mode = placement ? contributeOf(placement) : 'everyone'
  return mode === 'everyone' || (mode === 'named' && Boolean(email) && (placement?.contributors ?? []).includes(normalEmail(email)))
}
// PGR-04: a row is the viewer's own when it was added under their work e-mail (or, without one, their name — the "by"
// every save writes, OND-20). A row without who added it (added before OND-19) is nobody's own: its owners change it.
export const ownRow = (row: { addedBy?: string }, me: string) => Boolean(me && row.addedBy) && row.addedBy!.trim().toLowerCase() === me.trim().toLowerCase()
// CON-107, DSH-09: building an On-Demand Dashboard (blocks, tabs, filters, copying blocks to it) — the role right "Build
// On-Demand Dashboards" (every dashboard), or a co-owner of the page or of its group. "Set up On-Demand pages" does not
// give it (it keeps the table pages). Fail closed: nothing without the roles file (CON-101).
export function canBuildDashboard(viewer: Viewer, layout: MenuLayout, pageId: string) {
  if (viewer.readOnly) return false
  return viewer.can('dashboards.build') || isPageOwner(layout, pageId, viewer.email) || isGroupOwner(layout, placementOf(layout, pageId).group, viewer.email)
}

// ---- merging two saves (PGB-03, GIT-17) ----
// Groups and pages are merged by id. Each field of an entry three ways: a field only one save changed takes that change;
// one both changed takes the later save's. The co-owners are merged as sets: an email either save added stays, an email
// either save removed (that the other left as it was) goes. An entry one save removed and the other changed: the later
// save wins, as for the On-Demand pages (OND-09); removed by one and untouched by the other: removed. Without a base (the
// file never read here) every entry of both stays.
export function mergeOwners(base: string[] | undefined, mine: string[], theirs: string[]) {
  if (!base) return [...new Set([...theirs, ...mine])]
  return [...new Set([...theirs, ...mine])].filter((email) => !base.includes(email) || (mine.includes(email) && theirs.includes(email)))
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
// TVL-25: the owners written from the Tool Validations list are merged as sets too (the parser keeps only those still
// among the merged owners).
type Listed = { ownersFromList?: string[] }
function listed(b: Listed | undefined, m: Listed, t: Listed): Listed {
  const merged = mergeOwners(b ? b.ownersFromList ?? [] : undefined, m.ownersFromList ?? [], t.ownersFromList ?? [])
  return merged.length ? { ownersFromList: merged } : {}
}
function mergeEntries<T extends { owners: string[] }>(base: Record<string, T> | null, mine: Record<string, T>, theirs: Record<string, T>, mineLater: boolean): Record<string, T> {
  const ids = [...new Set([...Object.keys(theirs), ...Object.keys(mine), ...Object.keys(base ?? {})])]
  return Object.fromEntries(ids.flatMap((id): [string, T][] => {
    const b = base?.[id], m = mine[id], t = theirs[id]
    if (!base) return m || t ? [[id, (m && t ? { ...(mineLater ? t : m), ...(mineLater ? m : t), owners: mergeOwners(undefined, m.owners, t.owners), ...listed(undefined, m as Listed, t as Listed) } : m ?? t) as T]] : []
    if (!m || !t) {
      const kept = m ?? t
      if (!kept) return []
      if (!b) return [[id, kept]]
      // One save removed it: removed, unless the other changed it and is the later one.
      const changed = !same(kept, b), keptIsMine = Boolean(m)
      return changed && keptIsMine === mineLater ? [[id, kept]] : []
    }
    const keys = [...new Set([...Object.keys(b ?? {}), ...Object.keys(m), ...Object.keys(t)])].filter((key) => key !== 'owners' && key !== 'ownersFromList')
    const merged = Object.fromEntries(keys.flatMap((key) => { const value = merge3((b as Record<string, unknown> | undefined)?.[key], (m as Record<string, unknown>)[key], (t as Record<string, unknown>)[key], mineLater); return value === undefined ? [] : [[key, value]] }))
    return [[id, { ...merged, owners: mergeOwners(b?.owners, m.owners, t.owners), ...listed(b as Listed | undefined, m as Listed, t as Listed) } as unknown as T]]
  }))
}
// PGB-49: the edits of the built-in pages merged field by field (group, name, hidden), as the groups and pages (GIT-17).
function mergeEdits(base: Record<string, BuiltInPageEdit> | null, mine: Record<string, BuiltInPageEdit>, theirs: Record<string, BuiltInPageEdit>, mineLater: boolean): Record<string, BuiltInPageEdit> {
  const ids = [...new Set([...Object.keys(base ?? {}), ...Object.keys(mine), ...Object.keys(theirs)])]
  return Object.fromEntries(ids.flatMap((id) => {
    const b = base?.[id] ?? {}, m = mine[id] ?? {}, t = theirs[id] ?? {}
    const edit = Object.fromEntries((['group', 'name', 'hidden'] as const).flatMap((key) => { const value = base ? merge3(b[key], m[key], t[key], mineLater) : (mineLater ? m[key] ?? t[key] : t[key] ?? m[key]); return value === undefined ? [] : [[key, value]] }))
    return Object.keys(edit).length ? [[id, edit as BuiltInPageEdit]] : []
  }))
}
export function mergeMenuLayoutText(baseText: string | null, mineText: string, theirsText: string, mineLater: boolean): string {
  const read = (raw: string | null) => { if (!raw) return null; try { return parseMenuLayout(raw) } catch { return null } }
  const mine = read(mineText), theirs = read(theirsText), base = read(baseText)
  if (!mine || !theirs) return cannotMerge(mineText, theirsText)
  const groups = mergeEntries(base?.groups ?? null, mine.groups, theirs.groups, mineLater)
  const pages = mergeEntries(base?.pages ?? null, mine.pages, theirs.pages, mineLater)
  const builtInPages = mergeEdits(base ? base.builtInPages ?? {} : null, mine.builtInPages ?? {}, theirs.builtInPages ?? {}, mineLater)
  // Read back through the parser: every rule of the file applies to the merged result.
  return serializeMenuLayout(parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout', groups, pages, builtInPages })))
}
