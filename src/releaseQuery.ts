import { fillClosedDates } from './closedHistory.ts'
import { businessTimeZone } from './businessTime.ts'





import type { AzureWorkItem } from './domain'
import { mapAzureWorkItem } from './azureRead.ts'
import { requestAzure, type AzureConfig, type AzureRequest } from './azureClient.ts'
import { pickFields, queryLayout } from './queryView.ts'



import { defaultReleaseSourceSettings, type ReleaseSourceSettings, type ReleaseSourceSnapshot } from './releaseSettings.ts'
import { formatInteger } from './format.ts'

type Transport = (request: AzureRequest) => Promise<unknown>
// NFR-08: split from releaseSource.ts (which re-exports it) so that the first script does not carry the release register.
export const maxWiqlLength = 50000
const linkQuery = /^SELECT\s+.+?\s+FROM\s+WorkItemLinks\s+WHERE\s+(.+)$/i
export const isLinkQuery = (wiql: string) => linkQuery.test(wiql.replace(/\s+/g, ' ').trim())
export function linkQueryText(wiql: string) {
  const text = wiql.replace(/\s+/g, ' ').trim()
  const match = linkQuery.exec(text)
  if (!match) throw new Error('Paste a tree or links query: SELECT … FROM WorkItemLinks WHERE … MODE (…).')
  const rest = match[1].trim()
  if (/\bASOF\b/i.test(rest)) throw new Error('Historical (ASOF) queries are not supported.')
  const mode = /\bMODE\s*\(\s*([a-z, ]+)\)\s*$/i.exec(rest)?.[1]
  if (mode && !mode.split(',').every((part) => /^(?:MustContain|MayContain|DoesNotContain|Recursive|ReturnMatchingChildren)$/i.test(part.trim()))) throw new Error('Unsupported MODE in the tree or links query.')
  if (rest.length > maxWiqlLength) throw new Error('The query is too long.')
  return `SELECT [System.Id] FROM WorkItemLinks WHERE ${rest}`
}
// Checks a pasted query of either kind (on saving a connection).
export function checkWorkItemQuery(wiql: string) { if (isLinkQuery(wiql)) linkQueryText(wiql); else releaseQueryWhere(wiql) }
export function releaseQueryWhere(wiql: string) {
  const text = wiql.replace(/\s+/g, ' ').trim()
  const match = /^SELECT\s+.+?\s+FROM\s+WorkItems\s+WHERE\s+(.+?)(?:\s+ORDER\s+BY\s+.+)?$/i.exec(text)
  if (!match) throw new Error('Paste a work-item query: SELECT … FROM WorkItems WHERE … (flat list) or SELECT … FROM WorkItemLinks WHERE … MODE (…) (tree or direct links).')
  const where = match[1].trim()
  if (/\bASOF\b|\bMODE\s*\(/i.test(where)) throw new Error('Historical (ASOF) and link-mode queries are not supported.')
  if (where.length > maxWiqlLength) throw new Error('The query is too long.')
  return where
}

export function pagedReleaseQuery(where: string, afterId: number) {
  return `SELECT [System.Id] FROM WorkItems WHERE (${where}) AND [System.Id] > ${afterId} ORDER BY [System.Id] ASC`
}

// "Author Approval Date" is a custom field; read it by the configured reference name, else by the first field whose name mentions an approval date.
export function approvalDateFrom(fields: Record<string, unknown>, settings: ReleaseSourceSettings = defaultReleaseSourceSettings) {
  const candidates = settings.approvalDateField ? [settings.approvalDateField] : Object.keys(fields).filter((key) => /approv\w*\.?\s*_?date|date\w*approv/i.test(key.replace(/[._]/g, ' ')))
  for (const key of candidates) { const value = fields[key]; if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) && Number.isFinite(Date.parse(value))) return value }
  return undefined
}

// Runs a WIQL query read-only: a flat query's ids are paged by [System.Id]; a tree / links query's are taken from its
// links; the items are read in batches of 200.
export const linkQueryLimit = 20000
export const defaultReleaseQuery = "SELECT [System.Id], [System.Title], [System.AreaPath], [System.State]\nFROM WorkItems\nWHERE [System.TeamProject] = @project AND [System.State] = 'Approved'\nORDER BY [System.Id]"
export const projectQuery = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] <> 'Removed'"
export async function runWorkItemQuery(config: AzureConfig, pat: string, wiql: string, transport: Transport = requestAzure, map: (item: { id: number; fields: Record<string, unknown>; relations?: { rel: string; url: string }[] }) => AzureWorkItem = (item) => mapAzureWorkItem(item, config), limit = 20000): Promise<AzureWorkItem[]> {
  if (!config.organization || !config.project) throw new Error('The connection needs an organization and a project.')
  if (!pat.trim()) throw new Error('The connection needs a PAT with Work Items (Read).')
  // The proxy requires a team on every read request; query and batch endpoints are project-scoped and ignore it.
  const scoped = { ...config, team: config.team || config.project }
  const request = (operation: AzureRequest['operation'], extra: Partial<AzureRequest> = {}) => transport({ ...scoped, pat: pat.trim(), operation, ...extra })
  if (isLinkQuery(wiql)) {
    // Tree / direct links: one WIQL call (Azure DevOps returns at most 20,000 links); the work items on either end of
    // every link, each once in the order met (parents before their children), are then read in batches.
    const result = await request('query', { query: linkQueryText(wiql) }) as { workItemRelations?: { source?: { id: number } | null; target?: { id: number } | null }[] }
    if (!Array.isArray(result.workItemRelations)) throw new Error('The tree or links query returned no link list. Check the query in Azure DevOps.')
    if (result.workItemRelations.length >= linkQueryLimit) throw new Error(`The query returned ${formatInteger(linkQueryLimit)} links or more. Narrow the query.`)
    const ids = [...new Set(result.workItemRelations.flatMap((link) => [link.source?.id, link.target?.id]).filter((id): id is number => id != null))]
    if (ids.some((id) => !Number.isSafeInteger(id) || id < 1)) throw new Error('Unexpected tree or links query response. Nothing was saved.')
    if (ids.length > limit) throw new Error(`The query returned more than ${formatInteger(limit)} items. Narrow the query.`)
    return ids.length ? fillClosedDates(await readWorkItems(request, ids, map), request) : []
  }
  const where = releaseQueryWhere(wiql)
  const items: AzureWorkItem[] = []
  let afterId = 0
  while (true) {
    const page = await request('query', { query: pagedReleaseQuery(where, afterId) }) as { workItems?: { id: number }[] }
    if (!Array.isArray(page.workItems)) throw new Error('The query returned no work-item list. Check the query in Azure DevOps.')
    if (!page.workItems.length) break
    const ids = page.workItems.map((item) => item.id)
    if (ids.some((id) => !Number.isSafeInteger(id) || id <= afterId)) throw new Error('Unexpected query paging response. Nothing was saved.')
    items.push(...await readWorkItems(request, ids, map))
    afterId = Math.max(...ids)
    if (items.length > limit) throw new Error(`The query returned more than ${formatInteger(limit)} items. Narrow the query.`)
  }
  return fillClosedDates(items, request)
}

type ItemRequest = (operation: AzureRequest['operation'], extra?: Partial<AzureRequest>) => Promise<unknown>
async function readWorkItems(request: ItemRequest, ids: number[], map: Parameters<typeof runWorkItemQuery>[4] & object) {
  const result: AzureWorkItem[] = []
  for (let index = 0; index < ids.length; index += 200) {
    const batchIds = ids.slice(index, index + 200)
    const batch = await request('items', { ids: batchIds }) as { value?: { id: number; fields: Record<string, unknown>; relations?: { rel: string; url: string }[] }[] }
    if (!Array.isArray(batch.value) || batch.value.length !== batchIds.length) throw new Error('Some work items could not be read. Nothing was saved.')
    result.push(...batch.value.map(map))
  }
  return result
}

// Adds the parents of query results (Story → Feature → Epic) that the query itself did not return, so a query-based
// Time Writing fetch still resolves streams and absence. Stops at the top of the hierarchy or after 10 levels.
export async function withAncestors(config: AzureConfig, pat: string, items: AzureWorkItem[], transport: Transport = requestAzure) {
  const scoped = { ...config, team: config.team || config.project }
  const request: ItemRequest = (operation, extra = {}) => transport({ ...scoped, pat: pat.trim(), operation, ...extra })
  const all = [...items], known = new Set(items.map((item) => item.id))
  for (let depth = 0; depth < 10; depth++) {
    const missing = [...new Set(all.map((item) => item.parentId).filter((id): id is number => id != null && !known.has(id)))]
    if (!missing.length) break
    const parents = await readWorkItems(request, missing, (item) => mapAzureWorkItem(item, config))
    for (const parent of parents) { known.add(parent.id); all.push(parent) }
  }
  return all
}

// columns: the field reference names to keep per item (the query's resolved SELECT list); read from the query text when not given.
export async function fetchReleaseSource(config: AzureConfig, pat: string, wiql: string, transport: Transport = requestAzure, settings: ReleaseSourceSettings = defaultReleaseSourceSettings, columns: string[] = queryLayout(wiql).columns): Promise<ReleaseSourceSnapshot> {
  if (!config.organization || !config.project) throw new Error('Select a release-source configuration with an organization and project.')
  if (!pat.trim()) throw new Error('The release-source configuration needs a Work Items (Read) PAT.')
  const items = await runWorkItemQuery(config, pat, wiql, transport, (item) => { const mapped = { ...mapAzureWorkItem(item, config), fields: pickFields(item.fields, columns) }; const approvalDate = approvalDateFrom(item.fields, settings); return approvalDate ? { ...mapped, approvalDate } : mapped })
  return { organization: config.organization, project: config.project, query: wiql.trim(), fetchedAt: new Date().toISOString(), items }
}

// Month of an item in the read-only ADS views, in UTC (NAV-51): its approval date (Author Approval Date or any
// approval-date field), else its Changed Date. timeZone is for tests only.
export function viewMonthOf(item: Pick<AzureWorkItem, 'approvalDate' | 'changedDate' | 'fields'>, timeZone?: string) {
  return approvalMonthOf(viewDateOf(item), timeZone)
}
// QV-81: the date that month is read from (a Date range checks its day).
export const viewDateOf = (item: Pick<AzureWorkItem, 'approvalDate' | 'changedDate' | 'fields'>) => item.approvalDate ?? approvalDateFrom(item.fields ?? {}) ?? item.changedDate

// Month (YYYY-MM) of a date in the business time zone, UTC (NAV-51); a plain date (YYYY-MM-DD) keeps its own month.
// timeZone is for tests only. One formatter per time zone: creating one per date is costly on large views (KB-27).
const monthFormats = new Map<string, Intl.DateTimeFormat>()
const monthFormat = (timeZone?: string) => { let format = monthFormats.get(timeZone ?? ''); if (!format) { format = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', ...(timeZone ? { timeZone } : {}) }); monthFormats.set(timeZone ?? '', format) } return format }
const monthsOf = new Map<string, string | undefined>()
export function approvalMonthOf(date: string | undefined, timeZone: string = businessTimeZone) {
  if (!date) return undefined
  const key = `${timeZone ?? ''}\u0000${date}`
  if (monthsOf.has(key)) return monthsOf.get(key)
  let month: string | undefined
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) month = date.slice(0, 7)
  else if (Number.isFinite(Date.parse(date))) { const parts = monthFormat(timeZone).formatToParts(new Date(date)); month = `${parts.find((part) => part.type === 'year')!.value}-${parts.find((part) => part.type === 'month')!.value}` }
  if (monthsOf.size >= 200000) monthsOf.clear()
  monthsOf.set(key, month)
  return month
}
