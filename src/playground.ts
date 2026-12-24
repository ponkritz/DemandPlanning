import { viewNameOf, type AzureConnectionProfileSummary } from './azureCredentials.ts'
import { defaultIcon, pageIcons, playgroundGroup, type PageKind } from './menuLayout.ts'
import { emptyPage, pageIdFor, pageIdPattern, parseOnDemandPage, serializeOnDemandPage, type OnDemandPage } from './onDemand.ts'
import { parsePageSource } from './pageType.ts'

// PGB-90…PGB-97 My Playground: a built-in menu group where every person adds pages of their own that only they see.
// Each private page is a page type of the page builder (Table, Table + Insights; of the person's own rows or of an Azure
// DevOps query), kept in ONE file per person in the Git data repository — my-playground/<work email>.json, next to
// personal-views/<work email>.json — never in the shared menu-layout.json or on-demand/. The app reads and writes only
// the signed-in person's own file (none in View as, none with the synthetic sample), so it follows the person to every
// computer. It is privacy inside the app, not a confidentiality control: everyone with read access to the repository can
// read the file, as every personal views file (SM-753). Kept free of React (tests/playground.test.mjs).

export { playgroundGroup }
export const playgroundFolder = 'my-playground'
export const maxPrivatePages = 100, maxMigrated = 500
// PGB-92: a private page is a table page; an On-Demand Dashboard keeps its blocks in dashboards/<page-id>.json, a shared file.
export const privateKinds: PageKind[] = ['table', 'table-insights']
export const privateDashboardReason = 'An On-Demand Dashboard is shared (its blocks are kept in dashboards/): add it to another group. A page in My Playground is a Table or Table + Insights.'

export interface PrivatePlacement { type: PageKind; icon: string; order: number }
// migrated: the ids of the My views (SET-17) already moved here (PGB-94): a view is moved once, never twice.
export interface PlaygroundFile { schema: 1; kind: 'my-playground'; pages: OnDemandPage[]; placements: Record<string, PrivatePlacement>; migrated: string[] }
export const emptyPlayground = (): PlaygroundFile => ({ schema: 1, kind: 'my-playground', pages: [], placements: {}, migrated: [] })

// The person's file, named from their work email as personal views are (MYD-09): '' without a work email.
export function playgroundPath(email: string) {
  const value = email.trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? `${playgroundFolder}/${value.replace(/[^a-z0-9._@+-]/g, '_').replace(/\.{2,}/g, '_')}.json` : ''
}

const migratedId = /^[\w-]{1,80}$/
const placementOf = (raw: unknown, order: number): PrivatePlacement => {
  const entry = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const type = privateKinds.includes(entry.type as PageKind) ? entry.type as PageKind : 'table-insights'
  const icon = pageIcons.some((item) => item.icon === entry.icon) ? entry.icon as string : defaultIcon
  const at = typeof entry.order === 'number' && Number.isFinite(entry.order) ? Math.max(0, Math.min(100000, Math.round(entry.order))) : order
  return { type, icon, order: at }
}

// PGB-91: read strictly — a file that is not a playground is refused (the last copy kept); each page through the On-Demand
// page parser (a page it refuses is left out and named), each placement from fixed values, the migrated ids by pattern.
export function parsePlayground(text: string | null | undefined): { file: PlaygroundFile; problems: string[] } {
  if (!text) return { file: emptyPlayground(), problems: [] }
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('Your My Playground file is not valid JSON.') }
  const input = raw as Partial<Record<keyof PlaygroundFile, unknown>> | null
  if (!input || typeof input !== 'object' || Array.isArray(input) || input.schema !== 1 || input.kind !== 'my-playground') throw new Error('Your My Playground file is not a playground (schema 1, kind my-playground).')
  const problems: string[] = [], pages: OnDemandPage[] = []
  const placementsIn = input.placements && typeof input.placements === 'object' && !Array.isArray(input.placements) ? input.placements as Record<string, unknown> : {}
  const placements: Record<string, PrivatePlacement> = {}
  for (const entry of Array.isArray(input.pages) ? input.pages.slice(0, maxPrivatePages) : []) {
    const id = entry && typeof entry === 'object' && typeof (entry as { id?: unknown }).id === 'string' ? (entry as { id: string }).id : ''
    if (!pageIdPattern.test(id) || pages.some((page) => page.id === id)) { problems.push('A page without a valid id was left out.'); continue }
    try { pages.push(parseOnDemandPage(JSON.stringify(entry), id)); placements[id] = placementOf(placementsIn[id], pages.length) }
    catch (failure) { problems.push(`${id}: ${failure instanceof Error ? failure.message : String(failure)}`) }
  }
  const migrated = Array.isArray(input.migrated) ? [...new Set(input.migrated.filter((id): id is string => typeof id === 'string' && migratedId.test(id)))].slice(0, maxMigrated) : []
  return { file: { schema: 1, kind: 'my-playground', pages, placements, migrated }, problems }
}
// Pages through the On-Demand page writer (its rules and caps), in id order: two saves of the same file are the same text.
export function serializePlayground(file: PlaygroundFile) {
  const pages = [...file.pages].sort((a, b) => a.id.localeCompare(b.id)).map((page) => JSON.parse(serializeOnDemandPage(page)) as unknown)
  const placements = Object.fromEntries(Object.keys(file.placements).filter((id) => file.pages.some((page) => page.id === id)).sort().map((id) => [id, file.placements[id]]))
  return `${JSON.stringify({ schema: 1, kind: 'my-playground', pages, placements, migrated: [...new Set(file.migrated)].sort() }, null, 1)}\n`
}

// The pages in menu order (their order, then name).
export const privatePagesInOrder = (file: PlaygroundFile) => [...file.pages].sort((a, b) => (file.placements[a.id]?.order ?? 0) - (file.placements[b.id]?.order ?? 0) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) || a.id.localeCompare(b.id))

// A page added or changed (its placement last in the group unless it has one).
export function withPage(file: PlaygroundFile, page: OnDemandPage, placement?: Partial<PrivatePlacement>): PlaygroundFile {
  if (!file.pages.some((entry) => entry.id === page.id) && file.pages.length >= maxPrivatePages) throw new Error(`My Playground holds at most ${maxPrivatePages} pages: delete one first.`)
  const order = Math.max(0, ...Object.values(file.placements).map((entry) => entry.order)) + 1
  const current = file.placements[page.id]
  if (placement?.type && !privateKinds.includes(placement.type)) throw new Error(privateDashboardReason)
  const next = { ...(current ?? { type: 'table-insights' as PageKind, icon: defaultIcon, order }), ...placement }
  return { ...file, pages: [...file.pages.filter((entry) => entry.id !== page.id), page], placements: { ...file.placements, [page.id]: next } }
}
export function withoutPage(file: PlaygroundFile, id: string): PlaygroundFile {
  const placements = { ...file.placements }; delete placements[id]
  return { ...file, pages: file.pages.filter((page) => page.id !== id), placements }
}
// A private page's id: from its name, unique among the person's pages and the shared ones (so a link never opens the wrong one).
export const privatePageId = (name: string, taken: string[]) => pageIdFor(`mine ${name}`, taken)

// ---- PGB-94 migration of My views (SET-17) ----
// Each of the person's own views (a server, a project and a WIQL query, kept in this browser) becomes a private Table
// (Query) page with the same name and query. Order of the steps, so nothing is lost if it stops half way:
//   1. the file is read fresh from Git;  2. the views not migrated before are added as pages and their ids recorded in
//   `migrated`;  3. the file is written;  4. only then the views are deleted from this browser.
// A view whose id is in `migrated` is never added again (a second computer, a reload, a failed delete), it is only
// deleted (step 4 again). Until step 3 succeeds the views stay where they were.
export interface MigrationPlan { file: PlaygroundFile; added: string[]; remove: string[]; changed: boolean }
const cloudBase = (url: string) => { try { const parsed = new URL(url); return `${parsed.origin}/${parsed.pathname.split('/').filter(Boolean)[0] ?? ''}` } catch { return '' } }
const projectOf = (url: string, base: string) => { try { return decodeURIComponent(url.slice(base.length).split(/[?#]/)[0].split('/').filter(Boolean)[0] ?? '') } catch { return '' } }
export function myViewPage(view: Pick<AzureConnectionProfileSummary, 'id' | 'url' | 'baseUrl' | 'reason' | 'viewName' | 'query'>, taken: string[]): OnDemandPage {
  const name = viewNameOf(view as AzureConnectionProfileSummary).slice(0, 80) || 'My view'
  const server = view.baseUrl ? view.baseUrl.replace(/\/+$/, '') : cloudBase(view.url)
  const project = projectOf(view.url, server)
  // The query is kept even when it is not a query a Table (Query) page runs: the page then says why (read only), and
  // the text stays in the file (PGB-29, SM-356).
  const source = parsePageSource({ kind: 'query', wiql: { name, server, project, text: view.query ?? '' } })
  return emptyPage(privatePageId(name, taken), name, 'Moved from My views.', source)
}
export function planMigration(current: PlaygroundFile, views: AzureConnectionProfileSummary[], shared: string[] = []): MigrationPlan {
  const mine = views.filter((view) => view.mine && migratedId.test(view.id))
  let file = current
  const added: string[] = []
  for (const view of mine) {
    if (file.migrated.includes(view.id)) continue
    const page = myViewPage(view, [...file.pages.map((entry) => entry.id), ...shared])
    file = withPage(file, page, { type: 'table' })
    file = { ...file, migrated: [...file.migrated, view.id] }
    added.push(view.id)
  }
  return { file, added, remove: mine.filter((view) => file.migrated.includes(view.id)).map((view) => view.id), changed: added.length > 0 }
}
// The four steps with the person's own file (read, write) and this browser's views (remove). A failed read or write
// throws before anything is deleted: the views stay and the move is tried again at the next start. A view that could not
// be deleted after the write is kept here and only deleted next time (its id is in `migrated`, so it is never added twice).
export interface MigrationIo { read: () => Promise<{ text: string | null; sha: string | null }>; write: (text: string, sha: string | null, message: string) => Promise<{ sha: string }>; remove: (id: string) => void }
export async function migrateMyViews(io: MigrationIo, views: AzureConnectionProfileSummary[], shared: string[], who: string) {
  const fresh = await io.read()
  let sha = fresh.sha
  const plan = planMigration(parsePlayground(fresh.text).file, views, shared)
  if (plan.changed) sha = (await io.write(serializePlayground(plan.file), sha, `My Playground (${who}): move ${plan.added.length} of My views`)).sha
  const removed: string[] = [], kept: string[] = []
  for (const id of plan.remove) { try { io.remove(id); removed.push(id) } catch { kept.push(id) } }
  return { file: plan.file, sha, added: plan.added, removed, kept }
}
