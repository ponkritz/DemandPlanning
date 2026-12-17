import { fillClosedDates } from './closedHistory.ts'
import { businessTimeZone } from './businessTime.ts'
import { normalizeBulkEpics, type BulkStream } from './bulkEpics.ts'
import { normalizeDpBulkDates, type DpBulkDates } from './dpBulkDateSettings.ts'
import { normalizeDpMilestoneSprints, type DpMilestoneSprintSettings } from './dpMilestoneSprintSettings.ts'
import { myPatternsFor } from './myNamingPatterns.ts'
import { normalizeNamingPatterns, patternsFor, type NamingPattern, type NamingPatterns } from './namingPatterns.ts'
import type { AppState, AzureWorkItem } from './domain'
import { mapAzureWorkItem } from './azureRead.ts'
import { requestAzure, type AzureConfig, type AzureRequest } from './azureClient.ts'
import { pickFields, queryLayout } from './queryView.ts'
import { releaseFor } from './releasePath.ts'
import { labelOf, modelStream, sitStream, type ReleaseRule } from './streams.ts'
import { isMonthTask, timeWritingStoryIds } from './azureInsights.ts'

// Read-only release source: a second Azure project (e.g. DHFI) queried with a saved WIQL query.
// Approved documents carry their release in the Area or Iteration Path ("…\Name\Release x.y.z", see releasePath).
// matchThreshold: the % a fuzzy Feature match (DP, IOCC) needs to count as the release's Feature (default 80).
// featureEpics (QV-57): per stream, the QMS-0025 Epics whose Features (and User Stories) a release may be matched to;
// a stream without an entry (or with an empty list) is matched across the whole board.
// countOverrides (QV-58): Completed / Supported release counts entered by an Admin for CP, DP and IOCC per month, used
// only while the stream has no data for the month (not set up or not fetched).
export interface EnteredCounts { completed?: number; supported?: number }
// toolValidations (TVL-19, TVL-20): Tool Validations' two queries — which connection is the Signed documents query
// (its view name or name; "@none": none) and the field whose date makes a tool Completed (default System.ChangedDate).
export interface ToolValidationsSettings { documentsQuery?: string; completionField?: string }
export interface ReleaseSourceSettings { approvalDateField?: string; matchThreshold?: number; namingPatterns?: NamingPatterns; featureEpics?: Record<string, number[]>; countOverrides?: Record<string, Record<string, EnteredCounts>>; bulkEpics?: Partial<Record<BulkStream, number>>; dpBulkDates?: Partial<DpBulkDates>; dpMilestoneSprints?: DpMilestoneSprintSettings; toolValidations?: ToolValidationsSettings; modelReleases?: ModelReleaseSettings }
export const defaultReleaseSourceSettings: ReleaseSourceSettings = {}
export interface ReleaseSourceSnapshot { organization: string; project: string; query: string; fetchedAt: string; items: AzureWorkItem[]; columns?: { ref: string; name: string }[]; orderBy?: { ref: string; desc: boolean }[] }
// origin, folder, windchillDocuments (CMR-05, CMR-06): a Windchill release of Content / Model Releases — its group
// folder (the Group column) and its documents (name and date as the export writes them); no Azure DevOps items.
export interface ReleaseEntry { key: string; group?: string; match?: { feature: AzureWorkItem; score: number }; name: string; release: string; documents: number; items: AzureWorkItem[]; tracked: boolean; trackedBy: AzureWorkItem[]; features: AzureWorkItem[]; planned: number; booked: number; hourTasks: number; approvalDate?: string; approvalMonth?: string; origin?: 'windchill'; folder?: string; windchillDocuments?: { name: string; date: string }[] }

type Transport = (request: AzureRequest) => Promise<unknown>

// QV-55: a stream's naming patterns from the shared settings, the same list for the same settings object (so a table
// is not worked out again on every render). QV-60 (SE-06): every shared figure — Pulse Check, the Year chart, My
// dashboard, the Release counts, the PI Meeting, the Monthly pack, the Tool Validations master list — uses these, never
// a person's own patterns, so that everyone sees the same numbers.
const patternCache = new WeakMap<object, Map<string, NamingPattern[]>>()
// QV-60: on the person's own Release page (its Releases table), my own patterns of the stream (IOCC, Content, Tool
// Validations), where I set them, win for me.
export const myStreamPatterns = (settings: unknown, stream: string): NamingPattern[] => myPatternsFor(stream) ?? streamPatterns(settings, stream)
export function streamPatterns(settings: unknown, stream: string): NamingPattern[] {
  if (!settings || typeof settings !== 'object') return patternsFor(undefined, stream)
  let byStream = patternCache.get(settings)
  if (!byStream) { byStream = new Map(); patternCache.set(settings, byStream) }
  if (!byStream.has(stream)) byStream.set(stream, patternsFor(normalizeReleaseSourceSettings(settings).namingPatterns, stream))
  return byStream.get(stream)!
}
// Earlier settings (stream segment, release pattern) are no longer used and are dropped.
export function normalizeReleaseSourceSettings(value: unknown): ReleaseSourceSettings {
  const input = (value && typeof value === 'object' ? value : {}) as Partial<Record<keyof ReleaseSourceSettings, unknown>>
  const approvalDateField = typeof input.approvalDateField === 'string' && /^[\w.]{1,120}$/.test(input.approvalDateField.trim()) ? input.approvalDateField.trim() : undefined
  const threshold = Number(input.matchThreshold)
  const namingPatterns = normalizeNamingPatterns((input as Record<string, unknown>).namingPatterns)
  const featureEpics = normalizeFeatureEpics((input as Record<string, unknown>).featureEpics)
  const countOverrides = normalizeCountOverrides((input as Record<string, unknown>).countOverrides)
  const bulkEpics = normalizeBulkEpics((input as Record<string, unknown>).bulkEpics)
  // DPF-13: the DP query's date columns that give a bulk-created Feature its Start and Target dates (defaults not stored).
  const dpBulkDates = normalizeDpBulkDates((input as Record<string, unknown>).dpBulkDates)
  const dpMilestoneSprints = normalizeDpMilestoneSprints((input as Record<string, unknown>).dpMilestoneSprints)
  const toolValidations = normalizeToolValidationsSettings((input as Record<string, unknown>).toolValidations)
  const modelReleases = normalizeModelReleaseSettings((input as Record<string, unknown>).modelReleases)
  return { ...(approvalDateField ? { approvalDateField } : {}), ...(Number.isInteger(threshold) && threshold >= 1 && threshold <= 100 ? { matchThreshold: threshold } : {}), ...(namingPatterns ? { namingPatterns } : {}), ...(featureEpics ? { featureEpics } : {}), ...(countOverrides ? { countOverrides } : {}), ...(bulkEpics ? { bulkEpics } : {}), ...(dpBulkDates ? { dpBulkDates } : {}), ...(dpMilestoneSprints ? { dpMilestoneSprints } : {}), ...(toolValidations ? { toolValidations } : {}), ...(modelReleases ? { modelReleases } : {}) }
}
// TVL-20: read from the shared settings — a field reference name (letters, digits, _ and ., up to 120) and a connection
// name of up to 120 characters (control characters dropped); anything else is left out (the defaults apply).
export const defaultCompletionField = 'System.ChangedDate'
export function normalizeToolValidationsSettings(value: unknown): ToolValidationsSettings | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  const field = typeof raw.completionField === 'string' ? raw.completionField.trim() : ''
  // eslint-disable-next-line no-control-regex
  const documents = typeof raw.documentsQuery === 'string' ? raw.documentsQuery.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim() : ''
  const result: ToolValidationsSettings = { ...(documents && documents.length <= 120 ? { documentsQuery: documents } : {}), ...(/^[A-Za-z][\w.]{0,119}$/.test(field) ? { completionField: field } : {}) }
  return Object.keys(result).length ? result : undefined
}
// CMR-03: Content / Model Releases' Windchill part — the Location folder level (1st–6th, 2nd by default) and the group
// folder names, set by the Tool Owner (Stream mapping) in the shared settings and saved to Git with them. Read strictly
// (the setting comes from Git, SM-530): a level outside 1–6 or not a whole number, a name that is not text, empty
// (after removing the outer spaces) or over 200 characters, and unknown keys are dropped; a name repeated (ignoring
// case) is kept once; at most 20 names. Nothing valid → undefined (the stream reads Azure DevOps only).
// CMR-19: depth — the release folder is this many folders below the group folder (1 = directly below it, the default and
// the behaviour before; 2 = a grouping folder such as a product line or year between them). Read as strictly: a whole
// number 1–6, else dropped (1); 1 is not stored, so that setups saved before stay the same.
export interface ModelReleaseSettings { level?: number; folders?: string[]; depth?: number }
export interface ModelFolderFilter { level: number; folders: string[]; depth?: number }
export const modelFolderLevels = [1, 2, 3, 4, 5, 6] as const
export const defaultModelFolderLevel = 2
export const modelReleaseDepths = [1, 2, 3, 4, 5, 6] as const
export const defaultModelReleaseDepth = 1
export const modelReleaseDepth = (value: unknown) => typeof value === 'number' && (modelReleaseDepths as readonly number[]).includes(value) ? value : defaultModelReleaseDepth
// CMR-19: the folder of the Location the releases are read from (the group folder's level plus the depth).
export const releaseFolderPosition = (level: number, depth: number | undefined) => level + modelReleaseDepth(depth)
export const modelFolderLimits = { names: 20, length: 200 } as const
export function normalizeModelReleaseSettings(value: unknown): ModelReleaseSettings | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  const level = typeof raw.level === 'number' && (modelFolderLevels as readonly number[]).includes(raw.level) ? raw.level : undefined
  const folders: string[] = []
  if (Array.isArray(raw.folders)) for (const entry of raw.folders) {
    if (typeof entry !== 'string') continue
    // eslint-disable-next-line no-control-regex
    const name = entry.replace(/[\u0000-\u001f\u007f]/g, '').trim()
    if (!name || name.length > modelFolderLimits.length || folders.some((known) => known.toLowerCase() === name.toLowerCase())) continue
    folders.push(name)
    if (folders.length === modelFolderLimits.names) break
  }
  const depth = modelReleaseDepth(raw.depth)
  const result: ModelReleaseSettings = { ...(level !== undefined ? { level } : {}), ...(folders.length ? { folders } : {}), ...(depth !== defaultModelReleaseDepth ? { depth } : {}) }
  return Object.keys(result).length ? result : undefined
}
// The filter in force: the names with the level (2nd without one) and the release folder's depth (only when not 1);
// undefined without a name.
export function modelFolderFilter(settings: unknown): ModelFolderFilter | undefined {
  const found = normalizeReleaseSourceSettings(settings).modelReleases
  return found?.folders?.length ? { level: found.level ?? defaultModelFolderLevel, folders: found.folders, ...(found.depth ? { depth: found.depth } : {}) } : undefined
}
// CMR-19: how the release folder is named in the summary and the dialog.
export const depthLabel = (depth: number) => `${depth} folder${depth === 1 ? '' : 's'} below the group folder`
const ordinal = (level: number) => `${level}${level === 1 ? 'st' : level === 2 ? 'nd' : level === 3 ? 'rd' : 'th'}`
export const levelLabel = (level: number) => `${ordinal(level)} folder`
// CMR-03: the summary of the setting, as the Stream mapping row shows it.
export function modelFilterSummary(settings: unknown) {
  const found = normalizeReleaseSourceSettings(settings).modelReleases
  const level = found?.level ?? defaultModelFolderLevel
  const depth = modelReleaseDepth(found?.depth)
  return found?.folders?.length ? `${labelOf(sitStream())} export · ${levelLabel(level)} of the Location: ${found.folders.join(', ')} · release folder: ${depthLabel(depth)} (folder ${level + depth} of the Location)` : `Not set: ${labelOf(modelStream())} reads Azure DevOps only (folder level ${levelLabel(level)})`
}

// CMR-03: a change by the Tool Owner, audited like the other release source settings (and saved to Git with them).
export function withModelReleaseSettings(state: AppState, next: ModelReleaseSettings, detail: string): AppState {
  const current = normalizeReleaseSourceSettings(state.releaseSourceSettings)
  const clean = normalizeModelReleaseSettings(next)
  const { modelReleases: _dropped, ...rest } = current
  state.releaseSourceSettings = clean ? { ...rest, modelReleases: clean } : rest
  state.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings', entityId: 'model-releases', detail })
  return state
}
// QV-58: the streams whose release counts can be entered, and the entered counts read from the shared settings:
// those streams only, months YYYY-MM, whole numbers 0–10,000; a month with neither count is dropped.
export const countStreams = ['CP', 'DP', 'IOCC'] as const
export function normalizeCountOverrides(value: unknown): Record<string, Record<string, EnteredCounts>> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const count = (raw: unknown) => { const number = typeof raw === 'string' && raw.trim() === '' ? NaN : Number(raw); return Number.isInteger(number) && number >= 0 && number <= 10000 ? number : undefined }
  const result: Record<string, Record<string, EnteredCounts>> = {}
  for (const [stream, months] of Object.entries(value as Record<string, unknown>)) {
    const name = countStreams.find((entry) => entry.toLowerCase() === stream.trim().toLowerCase())
    if (!name || !months || typeof months !== 'object' || Array.isArray(months)) continue
    const byMonth: Record<string, EnteredCounts> = {}
    for (const [month, raw] of Object.entries(months as Record<string, unknown>).slice(0, 240)) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !raw || typeof raw !== 'object') continue
      const entry = raw as Record<string, unknown>, completed = count(entry.completed), supported = count(entry.supported)
      if (completed != null || supported != null) byMonth[month] = { ...(completed != null ? { completed } : {}), ...(supported != null ? { supported } : {}) }
    }
    if (Object.keys(byMonth).length) result[name] = byMonth
  }
  return Object.keys(result).length ? result : undefined
}
// QV-57: the streams whose releases are matched only in chosen Epics; others always search the whole board.
export const epicMatchStreams = ['DP', 'CP', 'IOCC', 'Content'] as const
// QV-57: read from the shared settings: those streams only, each up to 100 Epic IDs.
export function normalizeFeatureEpics(value: unknown): Record<string, number[]> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const result: Record<string, number[]> = {}
  for (const [stream, list] of Object.entries(value as Record<string, unknown>).slice(0, 30)) {
    const name = epicMatchStreams.find((entry) => entry.toLowerCase() === stream.trim().toLowerCase())
    if (!name || !Array.isArray(list)) continue
    const ids = [...new Set(list.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 100)
    if (ids.length) result[name] = ids
  }
  return Object.keys(result).length ? result : undefined
}
// QV-57: the Epics a stream's releases are matched in ([] = the whole board), the same list for the same settings.
const epicCache = new WeakMap<object, Map<string, number[]>>()
const noEpics: number[] = []
export function streamEpics(settings: unknown, stream: string): number[] {
  if (!settings || typeof settings !== 'object' || !stream) return noEpics
  let byStream = epicCache.get(settings)
  if (!byStream) { byStream = new Map(); epicCache.set(settings, byStream) }
  if (!byStream.has(stream)) { const saved = normalizeReleaseSourceSettings(settings).featureEpics ?? {}; const key = Object.keys(saved).find((entry) => entry.toLowerCase() === stream.toLowerCase()); byStream.set(stream, key ? saved[key] : noEpics) }
  return byStream.get(stream)!
}

// Accept a work-item query as pasted from Azure DevOps (Edit query → WIQL): a flat list (FROM WorkItems), or a tree or
// direct-links query (FROM WorkItemLinks … MODE (…)). A flat query keeps only its WHERE clause so paging and the
// read-only guard in the Electron proxy ("SELECT [System.Id] FROM WorkItems|WorkItemLinks WHERE …") stay in force; a
// tree / link query is sent as written, with SELECT [System.Id], and every work item on either end of its links is read.
// The longest query text accepted (the WHERE clause of a flat query, the rest of a tree / links query; PGB-29 caps a
// Table (Query) page's whole WIQL text with the same number).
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
    if (result.workItemRelations.length >= linkQueryLimit) throw new Error(`The query returned ${linkQueryLimit.toLocaleString()} links or more. Narrow the query.`)
    const ids = [...new Set(result.workItemRelations.flatMap((link) => [link.source?.id, link.target?.id]).filter((id): id is number => id != null))]
    if (ids.some((id) => !Number.isSafeInteger(id) || id < 1)) throw new Error('Unexpected tree or links query response. Nothing was saved.')
    if (ids.length > limit) throw new Error(`The query returned more than ${limit.toLocaleString()} items. Narrow the query.`)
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
    if (items.length > limit) throw new Error(`The query returned more than ${limit.toLocaleString()} items. Narrow the query.`)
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

// QV-64: the releases of a month as a stream's Releases table lists them and Pulse Check counts them (Content: one per
// Title or naming pattern; Tool Validations: one per tool) — its documents approved in the month, else changed in it.
export function monthReleaseCount(items: AzureWorkItem[], month: string, rule?: ReleaseRule, patterns?: NamingPattern[], timeZone?: string, area?: string[]) {
  return releaseRegister(items.filter((item) => viewMonthOf(item, timeZone) === month), [], { rule, patterns, area }).length
}

// Releases completed in a month: those whose approval date falls in it.
export function completedReleases(register: ReleaseEntry[], month: string) {
  return register.filter((release) => release.approvalMonth === month).sort((a, b) => (a.approvalDate ?? '').localeCompare(b.approvalDate ?? '') || a.key.localeCompare(b.key, undefined, { numeric: true }))
}

// One row per release (name + release from the documents' paths), no grouping by stream: document count, the latest
// approval date, and whether the Time Writing backlog tracks it: a Feature whose title names it (see tracksRelease).
// A Feature whose title matches several releases goes to the one with the longest name ("Dose Planning Lite 1.0"
// tracks Dose Planning Lite, not Dose Planning); stories and tasks do not attach releases to Features.
// Planned and booked hours: Original Estimate and Completed Work, all months, on the Time Writing Tasks (month Tasks
// or Tasks under a Time Writing story) under the Features that track the release; each Task is counted once.
// A Feature tracks a release when its title, in any order and format, names the release's name as whole words and its
// exact version: "Art-A, Dose Planning, v.1.1.0.1", "DP | Dose Planning | v1.1.0.1" or "Dose Planning Release 1.1.0.1".
// The version may carry "v", "v." or "Rel"/"Release" in front but no other digits around it, so 1.1.0.1 never matches
// 1.1.0.2, 1.1.0.10 or 11.1.0.1; trailing zero parts do not count (3.1 = 3.1.0.0). Extra words (an Art, a program)
// are allowed.
const words = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Versions are equal when they differ only by trailing zero parts: 3 = 3.0.0.0, 3.1 = 3.1.0.0, 3.1.1 = 3.1.1.0.
// A version with other characters (e.g. 1.0-beta) is compared as written.
export function normalizeVersion(version: string) {
  const text = version.trim().toLowerCase().replace(/^v\.?\s*/, '')
  if (!/^\d+(\.\d+)*$/.test(text)) return text
  const parts = text.split('.').map((part) => String(Number(part)))
  while (parts.length > 1 && parts.at(-1) === '0') parts.pop()
  return parts.join('.')
}
const versionToken = /(^|[^\d.])(?:v\.?\s*|rel(?:ease)?\s*[-_:.]?\s*)?(\d+(?:\.\d+)*)(?![\d.]*\d)/gi
export function tracksRelease(title: string, name: string, release: string) {
  // QV-52: a release named by a Title alone (Content) is tracked by a Feature whose title holds that Title.
  if (name.trim() && !release.trim()) return words(title).includes(words(name))
  if (!name.trim() || !release.trim() || !words(title).includes(words(name))) return false
  const wanted = normalizeVersion(release)
  if (!/^\d+(\.\d+)*$/.test(wanted)) return new RegExp(`(^|[^\\d.])(?:v\\.?\\s*|rel(?:ease)?\\s*[-_:.]?\\s*)?${escapeRegExp(release.trim())}(?![\\d.]*\\d)`, 'i').test(title)
  return [...title.matchAll(versionToken)].some((match) => normalizeVersion(match[2]) === wanted)
}
// The Feature title the app creates for a release, in the exact form tracksRelease maps back.
// CP's Create Feature title holds only the release name and number: "Care Pathways | 3.2" (QV-40). The number is
// written as it is, without a "v" in front (BKL-24); Features titled with "v" still match (tracksRelease).
export const releaseOnlyTitle = (name: string, release: string) => release.trim() ? `${name.trim()} | ${release.trim()}` : name.trim()
export const releaseFeatureTitle = (stream: string, name: string, release: string) => release.trim() ? `${stream.trim()} | ${name.trim()} | ${release.trim()}` : `${stream.trim()} | ${name.trim()}`
// QV-46: the Create Feature title of a release of a release table — stream: the stream's name (SE-13), e.g. "Content".
export const releaseEntryTitle = (stream: string, release: { group?: string; name: string; release: string }) => releaseFeatureTitle(stream, [release.group, release.name].filter(Boolean).join(' '), release.release)
// CMR-08: the Create Feature title of a release of Content / Model Releases — the release name only, then its number
// when it has one ("<release name>", "<model folder> <number>"), no stream prefix (the Feature sits under its Epic).
export const plainReleaseTitle = (release: { name: string; release: string }) => [release.name.trim(), release.release.trim()].filter(Boolean).join(' ')

// Fuzzy match of a QMS-0025 Feature title to a release, 0–100. Name score: 1 when the name is found whole in the title
// or one of its "|" parts ignoring spaces and punctuation ("RSGMS" in "RS GMS Viewer", "RS-GMS" in "RSGMS"), else the
// best bigram similarity to the title or a part; then scaled by the share of the name's telling words found in the
// title, so a name with words the title lacks ("Dose Planning Lite" vs "Dose Planning") cannot score as a full match.
// Weighed 60/40 with the version: the exact version 1, the same major.minor 0.25, the same major 0.1 — a Feature of
// the right name but another version stays below the threshold. The version only counts when the name scores at
// least 50%; without a release number only the name counts.
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '')
const bigrams = (text: string) => { const clean = squash(text); const list: string[] = []; for (let index = 0; index < clean.length - 1; index += 1) list.push(clean.slice(index, index + 2)); return list }
// The bigrams of a text counted once (PERF: a title or name is compared with many others).
interface Pairs { counts: Map<string, number>; total: number }
const pairsOf = (list: string[]): Pairs => { const counts = new Map<string, number>(); for (const pair of list) counts.set(pair, (counts.get(pair) ?? 0) + 1); return { counts, total: list.length } }
// Dice coefficient of two counted bigram lists: the pairs both have (each as often as the one with fewer has it).
function pairSimilarity(x: Pairs, y: Pairs) {
  const [small, large] = x.counts.size <= y.counts.size ? [x.counts, y.counts] : [y.counts, x.counts]
  let both = 0; for (const [pair, count] of small) { const other = large.get(pair); if (other) both += Math.min(count, other) }
  return 2 * both / (x.total + y.total)
}
export function similarity(a: string | string[], b: string) {
  const x = Array.isArray(a) ? a : bigrams(a), y = bigrams(b)
  if (!x.length || !y.length) return typeof a === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase() && a.trim() ? 1 : 0
  return pairSimilarity(pairsOf(x), pairsOf(y))
}
const commonWords = new Set(['release', 'releases', 'notes', 'note', 'project', 'name', 'version', 'the', 'and', 'for', 'of', 'verification', 'specification', 'report', 'document', 'design', 'history', 'file', 'index', 'dhfi', 'time', 'writing', 'feature'])
// Words that tell releases apart: not numbers, not one or two letters, not common words of document and Feature titles.
const tellingWords = (text: string) => words(text).trim().split(' ').filter((word) => word.length > 2 && !/^\d+$/.test(word) && !commonWords.has(word))
const versionPattern = /\bv?\d+(\.\d+)+\b/gi
// A Feature title prepared once for matching against many releases: its "|" parts without versions (squashed and as
// telling words), the squashed title and its versions.
export interface PreparedTitle { title: string; parts: { text: string; flat: string; words: string[]; pairs: Pairs }[]; flat: string; versions: string[][] }
export function prepareTitle(title: string): PreparedTitle {
  const parts = [title, ...title.split('|')].map((part) => part.replace(versionPattern, ' ').trim()).filter(Boolean).map((text) => ({ text, flat: squash(text), words: tellingWords(text), pairs: pairsOf(bigrams(text)) }))
  return { title, parts, flat: squash(title), versions: [...title.matchAll(versionToken)].map((match) => normalizeVersion(match[2]).split('.')) }
}
const prepared = (title: string | PreparedTitle) => typeof title === 'string' ? prepareTitle(title) : title
// A release name (with its group) prepared once: its telling words, squashed form and bigrams.
export interface PreparedName { label: string; words: string[]; wanted: string; bigrams: string[]; pairs: Pairs }
export function prepareName(name: string, group?: string): PreparedName {
  const label = [group, name].filter(Boolean).join(' ')
  const list = bigrams(label)
  return { label, words: tellingWords(label), wanted: squash(label.replace(versionPattern, ' ')), bigrams: list, pairs: pairsOf(list) }
}
const preparedName = (name: string | PreparedName) => typeof name === 'string' ? prepareName(name) : name
export function nameScore(title: string | PreparedTitle, name: string | PreparedName) {
  const ready = prepared(title), readyName = preparedName(name), { words: nameWords, wanted } = readyName
  // A name of numbers, common words or one or two letters ("PM") identifies a Feature only as a whole "|" part.
  if (!nameWords.length) return wanted.length >= 2 && ready.parts.some((part) => part.flat === wanted) ? 1 : 0
  const coverage = nameWords.filter((word) => ready.flat.includes(word)).length / nameWords.length
  if (!coverage) return 0
  const whole = wanted.length >= 3 && ready.parts.some((part) => part.flat.includes(wanted))
  // As similarity(name bigrams, part text): an empty side scores 0 (a name with bigrams never equals an empty part).
  const base = whole ? 1 : Math.max(...ready.parts.map((part) => readyName.pairs.total && part.pairs.total ? pairSimilarity(readyName.pairs, part.pairs) : 0))
  // Extra telling words in the title's closest part count a little against it: "Dose Planning Lite" is not the first
  // choice for Dose Planning when a plain "Dose Planning" Feature exists.
  const holding = whole ? ready.parts.filter((part) => part.flat.includes(wanted)) : ready.parts
  const extra = Math.min(...holding.map((part) => part.words.filter((word) => !wanted.includes(word)).length))
  return base * coverage * Math.max(0.8, 1 - 0.05 * extra)
}
export function matchScore(title: string | PreparedTitle, name: string | PreparedName, release: string, group?: string) {
  const ready = prepared(title)
  return versionedScore(ready, nameScore(ready, typeof name === 'string' ? prepareName(name, group) : name), release)
}
// matchScore from a name score already worked out (the same name is tried with several versions).
export function versionedScore(ready: PreparedTitle, score: number, release: string) {
  if (!release.trim()) return Math.round(score * 100)
  // The version only counts once the name matches: a shared version number alone never makes a match.
  if (score < 0.5) return Math.round(score * 60)
  const wanted = normalizeVersion(release).split('.')
  const versionScore = Math.max(0, ...ready.versions.map((found) => found.join('.') === wanted.join('.') ? 1 : found[0] === wanted[0] && (found[1] ?? '0') === (wanted[1] ?? '0') ? 0.25 : found[0] === wanted[0] ? 0.1 : 0))
  return Math.round((score * 0.6 + versionScore * 0.4) * 100)
}

// rule: how the stream reads its releases (streams.ts); fuzzy: match Features by matchScore, the best one tracking the
// release when it reaches the threshold (%), instead of the exact rule.
// area: a custom stream “Like IOCC” groups by the Area Path segment after its own name (STR-03).
export interface RegisterOptions { rule?: ReleaseRule; fuzzy?: boolean; threshold?: number; patterns?: NamingPattern[]; area?: string[] }
export function releaseRegister(source: AzureWorkItem[] | undefined, backlog: AzureWorkItem[], options: RegisterOptions = {}): ReleaseEntry[] {
  const entries = new Map<string, ReleaseEntry>()
  for (const item of source ?? []) {
    const found = releaseFor(item, options.rule, options.patterns, options.area)
    if (!found) continue
    const key = `${found.group ?? ''}\u0000${found.name}\u0000${normalizeVersion(found.release)}`.toLowerCase()
    const entry = entries.get(key) ?? { key: [found.group, found.name, found.release].filter(Boolean).join(' '), ...(found.group ? { group: found.group } : {}), name: found.name, release: found.release, documents: 0, items: [], tracked: false, trackedBy: [], features: [], planned: 0, booked: 0, hourTasks: 0 }
    entry.documents += 1; entry.items.push(item)
    if (item.approvalDate && (!entry.approvalDate || item.approvalDate > entry.approvalDate)) { entry.approvalDate = item.approvalDate; entry.approvalMonth = approvalMonthOf(item.approvalDate) }
    entries.set(key, entry)
  }
  return attachFeatures([...entries.values()], backlog, options)
}

// Planned and booked hours of Features (QV-65): Original Estimate and Completed Work, all months, on the Time Writing
// Tasks (month Tasks, or Tasks under a Time Writing story) whose nearest Feature above them is one of the Features;
// each Task once; removed items do not count. The board is read once: the result answers for any list of Feature IDs.
// Used for the releases matched by name (attachFeatures) and for the releases matched on QMS-0025 (DP, CP, Windchill).
export interface FeatureHours { planned: number; booked: number; hourTasks: number }
export function timeWritingHours(backlog: AzureWorkItem[]): (featureIds: readonly number[]) => FeatureHours {
  const live = backlog.filter((item) => item.state.trim().toLowerCase() !== 'removed')
  const byId = new Map(live.map((item) => [item.id, item]))
  const featureOf = (item: AzureWorkItem) => { let current: AzureWorkItem | undefined = item; for (let depth = 0; current && depth < 8; depth += 1) { if (current.workItemType === 'Feature') return current; current = current.parentId == null ? undefined : byId.get(current.parentId) } return undefined }
  const storyIds = timeWritingStoryIds(live)
  const hours = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
  const byFeature = new Map<number, Map<number, AzureWorkItem>>()
  for (const task of live) {
    if (task.workItemType !== 'Task' || !(isMonthTask(task) || (task.parentId != null && storyIds.has(task.parentId)))) continue
    const feature = featureOf(task)
    if (!feature) continue
    const tasks = byFeature.get(feature.id) ?? new Map<number, AzureWorkItem>()
    tasks.set(task.id, task); byFeature.set(feature.id, tasks)
  }
  return (featureIds: readonly number[]): FeatureHours => {
    const tasks = new Map<number, AzureWorkItem>()
    for (const id of new Set(featureIds)) for (const [key, task] of byFeature.get(id) ?? []) tasks.set(key, task)
    let planned = 0, booked = 0
    for (const task of tasks.values()) { planned += hours(task.originalEstimate); booked += hours(task.completedWork) }
    return { planned, booked, hourTasks: tasks.size }
  }
}

// The Features tracking each release (exact rule, or the best fuzzy match at the threshold) and their Time Writing
// hours, for release entries read from any source (document paths, or the Pedestal register — see dpReleases).
export function attachFeatures(entries: ReleaseEntry[], backlog: AzureWorkItem[], options: RegisterOptions = {}): ReleaseEntry[] {
  // Exact match: a Feature title in segments split by "|" with one segment equal to the name and one equal to the
  // release ("v", "Release" or "Rel" in front allowed), e.g. "DP | Dose Planning | v1.1.0.1". No partial or nearby
  // numbers, and stories or tasks naming a release do not attach it to whatever Feature they sit under.
  const names = (text: string, entry: ReleaseEntry) => tracksRelease(text, entry.name, entry.release)
  const live = backlog.filter((item) => item.state.trim().toLowerCase() !== 'removed')
  const hoursOf = timeWritingHours(backlog)
  // Each Feature counts for the release(s) with the longest name its title matches.
  const features = live.filter((item) => item.workItemType === 'Feature')
  const bestNameLength = new Map<number, number>()
  if (!options.fuzzy) for (const feature of features) for (const entry of entries) if (names(feature.title, entry)) bestNameLength.set(feature.id, Math.max(bestNameLength.get(feature.id) ?? 0, entry.name.trim().length))
  const threshold = options.threshold ?? 80
  // Fuzzy: each Feature title is prepared once; only Features sharing a word (or the squashed name) with a release are scored.
  const readyFeatures = options.fuzzy ? features.map((feature) => ({ feature, ready: prepareTitle(feature.title) })) : []
  const candidates = (name: PreparedName) => { const whole = name.wanted.length >= 3 ? readyFeatures.filter(({ ready }) => ready.flat.includes(name.wanted)) : []; return whole.length ? whole : readyFeatures.filter(({ ready }) => name.words.length ? name.words.some((word) => ready.flat.includes(word)) : ready.parts.some((part) => part.flat === name.wanted)) }
  return entries.map((entry) => {
    const name = options.fuzzy ? prepareName(entry.name, entry.group) : undefined
    const best = name ? candidates(name).map(({ feature, ready }) => ({ feature, score: matchScore(ready, name, entry.release) })).sort((a, b) => b.score - a.score || a.feature.id - b.feature.id)[0] : undefined
    const tracking = options.fuzzy ? best && best.score >= threshold ? [best.feature] : [] : features.filter((feature) => names(feature.title, entry) && bestNameLength.get(feature.id) === entry.name.trim().length).sort((a, b) => a.id - b.id)
    const trackedBy = tracking
    const { planned, booked, hourTasks } = hoursOf(tracking.map((feature) => feature.id))
    return { ...entry, ...(best ? { match: best } : {}), tracked: trackedBy.length > 0, trackedBy, features: tracking, planned, booked, hourTasks }
  }).sort((a, b) => a.name.localeCompare(b.name) || b.release.localeCompare(a.release, undefined, { numeric: true }))
}

// TVL-20, TVL-33: the Tool Validations queries settings changed (Stream mapping → Tool Validations queries, or Add query
// with its category confirmed), with an audit entry; an empty value removes the setting (Automatic / the default).
export function withToolValidationsSettings(state: AppState, next: ToolValidationsSettings, detail: string): AppState {
  const current = normalizeReleaseSourceSettings(state.releaseSourceSettings)
  const merged = { ...(current.toolValidations ?? {}), ...next }
  const clean = Object.fromEntries(Object.entries(merged).filter(([, value]) => value)) as ToolValidationsSettings
  state.releaseSourceSettings = { ...current, toolValidations: Object.keys(clean).length ? clean : undefined }
  state.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings', entityId: 'tool-validations', detail })
  return state
}
