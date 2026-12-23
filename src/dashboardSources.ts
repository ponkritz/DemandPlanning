import { allStreams, labelForView, streamLabel } from './streams.ts'
import type { Area } from './access.ts'
import type { AppState, AzureWorkItem } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import type { CapacitySettings } from './capacity.ts'
import { personMonths } from './dashboard.ts'
import { datasetPage, hoursSource, missingDataset, pageOfSource, type Dataset } from './dashboardPages.ts'
import { hoursFor, notAvailable, type HoursLine } from './dashboardHours.ts'
import type { HistoryFile } from './history.ts'
import { sheetTable, type KpiTracker } from './kpiTracker.ts'
import { isMine, myNames, piPathOf, type Me } from './myWork.ts'
import type { OnDemandColumn, OnDemandRow, OnDemandType } from './onDemand.ts'
import { completedCount, supportedCount, type ReleaseStream } from './releaseOverview.ts'
import { completedRows, monthCounts, windchillLinesOf, type StreamMonthCount, type WindchillInput } from './cumulativeReleases.ts'
import { connectionDatasets, fieldIdOf, isConnectionSource, missingConnection, type ConnectionInput } from './azureQuerySources.ts'
import { streamSourceName, toolListTabLabel } from './toolValidationsBasics.ts'
import { monthReleaseRows } from './pulseReleaseRows.ts'
import { monthDays, type DayRange } from './businessTime.ts'
import { isCounted } from './pulseStreams.ts'
import { columnCell, columnsOf, completionDated, daysBetween, dueFromText, dueOf, entryState, entryStateLabel, noDueStatus, validityOf, type ToolValidationsFile } from './toolValidations.ts'
import { formatCell } from './queryView.ts'

// MYD-15…MYD-22 The data sources of My dashboard's blocks, as one registry so that more can be added: each kind of
// source declares its fields (text, category, date, number, currency), the menu area a role needs to see it
// (access.sees, CON-94 — fail closed: without it the source says "Not available for your role." and no rows are built),
// and builds its rows from data the app has already loaded (no network call of its own; when the data is not loaded
// yet the source says what to load, with the app's own action). The rows are in the shape of an On-Demand table page,
// so the On-Demand Dashboard blocks (DSH-05: KPI, bar, line, pie, Pareto, summary table, narrative), the period, the
// filters and the drill-down apply to every source unchanged. Kept free of React so that every rule is tested on its
// own (tests/dashboard-sources.test.mjs).

export type FieldType = 'text' | 'category' | 'multi' | 'date' | 'number' | 'currency'
// shown (STR-11): the text a value is shown under (a stream's key → its name); the cell keeps the value (STR-12).
export interface SourceField { id: string; name: string; type: FieldType; shown?: (value: string) => string }
// A built row: its cells by field id, an optional key shown as the row's ID in a drill-down and its link (https only).
export interface SourceRow { key?: string; link?: string; cells: Record<string, string | string[]> }
// load: what the person loads for a source whose data is not there yet (the page offers the app's own action).
export type LoadAction = 'azure' | 'kpi' | 'history' | 'windchill'
export interface SourceEntry { dataset: Dataset; kind: string; load?: LoadAction }

// What the sources read — everything already loaded by the app (App.tsx); months: the dashboard period's months.
export interface SourceInput {
  sees: (area: Area) => boolean
  months: string[]
  today: string
  me: Me
  // The report items: Azure DevOps with the historical hours merged in (HIS-05), as Team overview reads them.
  items: AzureWorkItem[]
  settings: CapacitySettings
  // MYD-25: windchill — the exports with their views (each a stream of Completed releases); excluded — the person's own
  // Pulse Check Streams filter (QV-66), for the Counted in Pulse Check column.
  // PIS-13: days — only these UTC days count (PI Review's Insights: the PI's start and finish day); streamsOf(month, days)
  // gives the month's streams counted on those days (defaultStreamReleases' range). Without days: whole months.
  releases: { state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>; profiles: AzureConnectionProfileSummary[]; streamsOf: (month: string, days?: DayRange) => ReleaseStream[]; windchill?: WindchillInput; excluded?: string[]; days?: DayRange }
  kpi: KpiTracker | null | undefined // undefined: not loaded in this visit yet
  history: { file: HistoryFile | null; loaded: boolean; connected: boolean }
  windchill: { viewId: string; name: string; fetchedAt: string; columns: string[]; rows: Record<string, unknown>[] }[]
  pages: Dataset[] // the table pages as saved in Git (DSH-03), built by the page
  hours: (allowed: boolean) => HoursLine[] // DSH-16: the Time Writing lines over the months (worked out only when allowed)
  // TVL-18: the Tool Validations master list as last read from Git (connected: Git storage is set up); absent: not offered.
  tools?: ToolSourceInput
  // MYD-26 (DSH-17): the Azure DevOps queries the app reads — the streams' and Tool Validations' queries, the viewer's My views.
  connections?: Omit<ConnectionInput, 'sees'>
}
export interface ToolSourceInput { file: ToolValidationsFile; connected: boolean; loaded: boolean }

export interface SourceKind {
  id: string; label: string; areas: Area[]; describe: string
  // The datasets of this kind; wanted(key) false: the fields only, no rows worked out (a source no block uses).
  entries: (input: SourceInput, wanted: (key: string) => boolean) => SourceEntry[]
  // MYD-37: the field whose value names the person a row belongs to (Assigned To, Team member, Owner), so that My
  // dashboard keeps only the viewer's rows; none (or undefined for a dataset): the source stays team-wide (MYD-38).
  person?: (dataset: Dataset) => string | undefined
}
// MYD-37: a column of a table page, a Tool Validations column or an Azure DevOps query column that names the person —
// by its name (Assigned To, Assignee, Owner; any case), the first one found in that order.
const personNames = ['assigned to', 'assignee', 'owner']
export function personColumnOf(dataset: Pick<Dataset, 'page'>): string | undefined {
  const named = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()
  for (const wanted of personNames) { const found = dataset.page.columns.find((column) => named(column.name) === wanted && column.type !== 'number' && column.type !== 'date' && column.type !== 'currency'); if (found) return found.id }
  return undefined
}
const fixed = (id: string) => (dataset: Dataset) => dataset.page.columns.some((column) => column.id === id) ? id : undefined

// ---- building a dataset from declared fields ----
const typeOf: Record<FieldType, OnDemandType> = { text: 'text', category: 'dropdown', multi: 'multi', date: 'date', number: 'number', currency: 'currency' }
const byText = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
const round = (value: number) => Math.round(value * 100) / 100
const dateOf = (value: string | undefined) => value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : ''
const numberText = (value: number | null | undefined) => typeof value === 'number' && Number.isFinite(value) ? String(round(value)) : ''
export function fieldsDataset(key: string, name: string, kind: string, note: string, fields: SourceField[], rows: SourceRow[]): Dataset {
  const columns: OnDemandColumn[] = fields.map((field) => {
    const type = typeOf[field.type]
    const options = type === 'dropdown' || type === 'multi' ? [...new Set(rows.flatMap((row) => { const value = row.cells[field.id]; return (Array.isArray(value) ? value : [value ?? '']).map((entry) => entry.trim()).filter(Boolean) }))].sort(byText) : []
    const shown = field.shown ? Object.fromEntries(options.flatMap((option) => { const text = field.shown!(option); return text === option ? [] : [[option, text]] })) : {}
    return { id: field.id, name: field.name, type, options, required: false, ...(Object.keys(shown).length ? { shown } : {}) }
  })
  const pageRows: OnDemandRow[] = rows.map((row, index) => ({ id: `r${index + 1}`, ...(row.key ? { key: row.key } : {}), ...(row.link && /^https:\/\//.test(row.link) ? { link: row.link } : {}), cells: row.cells }))
  return { key, name, kind, note: `${note} (${rows.length} row${rows.length === 1 ? '' : 's'}).`, page: datasetPage(key.replace(/[^a-z0-9-]/gi, '-').toLowerCase().slice(0, 40), name, columns, pageRows) }
}
const blocked = (key: string, name: string, kind: string, problem: string): Dataset => ({ ...missingDataset(key, problem), name, kind })
const entry = (dataset: Dataset, kind: string, load?: LoadAction): SourceEntry => ({ dataset, kind, ...(load ? { load } : {}) })
// A column of a sheet or an export: a date when every value is a date, a number when every value is one, a category
// when its values repeat (at most 40 of them), else text.
function inferType(values: string[]): FieldType {
  const filled = values.map((value) => value.trim()).filter(Boolean)
  if (!filled.length) return 'text'
  if (filled.every((value) => /^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/.test(value))) return 'date'
  if (filled.every((value) => /^-?\d+(\.\d+)?$/.test(value.replace(/,/g, '')))) return 'number'
  const distinct = new Set(filled).size
  return distinct <= 40 && distinct < filled.length ? 'category' : 'text'
}
const safeId = (id: string, max: number) => id.replace(/[^\w.-]/g, '_').slice(0, max) || '_'
const fieldId = (prefix: string, index: number) => `${prefix}${index}`
function tableDataset(key: string, name: string, kind: string, note: string, headers: string[], rows: string[][], prefix: string): Dataset {
  const types = headers.map((_, at) => inferType(rows.map((row) => row[at] ?? '')))
  const fields = headers.map((header, at): SourceField => ({ id: fieldId(prefix, at), name: header.trim().slice(0, 80) || `Column ${at + 1}`, type: types[at] }))
  return fieldsDataset(key, name, kind, note, fields, rows.map((row) => ({ cells: Object.fromEntries(headers.map((_, at) => { const value = (row[at] ?? '').trim(); return [fieldId(prefix, at), types[at] === 'date' ? value.slice(0, 10) : types[at] === 'number' ? value.replace(/,/g, '') : value] })) })))
}

// ---- MYD-16 Azure DevOps work ----
export const azureWorkSource = 'azure:work'
export const azureWorkFields: SourceField[] = [
  { id: 'aw-id', name: 'ID', type: 'text' }, { id: 'aw-title', name: 'Title', type: 'text' },
  { id: 'aw-description', name: 'Description', type: 'text' },
  { id: 'aw-type', name: 'Type', type: 'category' }, { id: 'aw-state', name: 'State', type: 'category' },
  { id: 'aw-assigned', name: 'Assigned to', type: 'category' }, { id: 'aw-area', name: 'Area', type: 'category' },
  { id: 'aw-epic', name: 'Epic (stream)', type: 'category' }, { id: 'aw-feature', name: 'Feature', type: 'text' },
  { id: 'aw-pi', name: 'PI', type: 'category' }, { id: 'aw-sprint', name: 'Sprint', type: 'category' },
  { id: 'aw-created', name: 'Created', type: 'date' }, { id: 'aw-changed', name: 'Changed', type: 'date' }, { id: 'aw-closed', name: 'Closed', type: 'date' },
  { id: 'aw-target', name: 'Target date', type: 'date' },
  { id: 'aw-estimate', name: 'Original estimate', type: 'number' }, { id: 'aw-completed', name: 'Completed work', type: 'number' },
  { id: 'aw-tags', name: 'Tags', type: 'multi' },
]
export const workTypesShown = ['Feature', 'User Story', 'Task']
const isHistory = (item: Pick<AzureWorkItem, 'id' | 'organization'>) => item.id < 0 && item.organization === 'history'
export function azureWorkRows(items: AzureWorkItem[], mineOnly?: Me): SourceRow[] {
  const live = items.filter((item) => !isHistory(item))
  const byId = new Map(live.map((item) => [item.id, item]))
  const above = (item: AzureWorkItem, type: string) => { const seen = new Set([item.id]); let current = item.parentId == null ? undefined : byId.get(item.parentId); while (current && !seen.has(current.id)) { if (current.workItemType === type) return current; seen.add(current.id); current = current.parentId == null ? undefined : byId.get(current.parentId) } return undefined }
  const names = mineOnly ? new Set(myNames(live, mineOnly).map((name) => name.toLowerCase())) : null
  return live.filter((item) => workTypesShown.includes(item.workItemType) && (!names || isMine(item, mineOnly!) || names.has(item.assignedTo.trim().toLowerCase())))
    .sort((a, b) => a.id - b.id)
    .map((item) => {
      const pi = piPathOf(item.iterationPath), piName = pi ? pi.slice(pi.lastIndexOf('\\') + 1) : ''
      const rest = pi ? item.iterationPath.slice(pi.length + 1) : ''
      const feature = item.workItemType === 'Feature' ? item : above(item, 'Feature')
      return { key: `#${item.id}`, link: item.url, cells: {
        'aw-id': `#${item.id}`, 'aw-title': item.title, 'aw-description': formatCell(item.description), 'aw-type': item.workItemType, 'aw-state': item.state, 'aw-assigned': item.assignedTo || 'Unassigned',
        'aw-area': item.areaPath, 'aw-epic': above(item, 'Epic')?.title ?? '', 'aw-feature': feature?.title ?? '', 'aw-pi': piName, 'aw-sprint': rest ? rest.slice(rest.lastIndexOf('\\') + 1) : '',
        'aw-created': dateOf(item.createdDate), 'aw-changed': dateOf(item.changedDate), 'aw-closed': dateOf(item.closedDate), 'aw-target': dateOf(item.targetDate),
        'aw-estimate': numberText(item.originalEstimate), 'aw-completed': numberText(item.completedWork),
        'aw-tags': item.tags.split(';').map((tag) => tag.trim()).filter(Boolean),
      } }
    })
}

// ---- MYD-17 Releases per stream ----
export const releasesSource = 'releases:streams'
export const releaseFields: SourceField[] = [
  { id: 'rl-stream', name: 'Stream', type: 'category', shown: streamLabel }, { id: 'rl-release', name: 'Release', type: 'text' }, { id: 'rl-type', name: 'Release type', type: 'category' },
  { id: 'rl-month', name: 'Month', type: 'date' }, { id: 'rl-approved', name: 'Approved', type: 'date' }, { id: 'rl-status', name: 'Completed / Supported', type: 'category' },
  { id: 'rl-docs', name: 'Documents', type: 'number' }, { id: 'rl-source', name: 'Counted from', type: 'category' },
]
export const enteredRelease = '(entered by an Admin)'
// QV-97 (product owner, 17 Dec 2026: "If something is considered as Completed, it should not be counted as Supported" —
// for the dashboard tables): the stream of a month as the release data sources read it — its Supported Releases without
// those Completed in the period (the dashboard's months), so that a table's Completed + Supported counts a release
// Completed in the period once, as Completed. Only the sources Releases per stream and Pulse Check · Counted releases
// read it; the pages keep their own counts (QV-36, QV-43, TVL-21). A copy: the streams are cached and shared with the
// pages; the entries stay the same objects (their details).
// The Completed releases by key: counted (DP, CP, IOCC, "Like IOCC", the IOCC tree) or completedKeys (Tool Validations
// with two queries) — keys that do not depend on the month; a Tool Validations stream read from one query lists its tools
// as both, so it has no Supported-only tool. A stream without data keeps the counts an Admin entered (LIM-682).
const completedKeysOf = (stream: ReleaseStream) => stream.noData ? [] : stream.completedKeys ?? (stream.counted ?? []).filter((entry) => entry.completed).map((entry) => entry.key)
// The keys of the releases Completed in any month of the period, per stream.
export function periodCompleted(months: string[], streamsOf: (month: string) => ReleaseStream[]) {
  const done = new Map<string, Set<string>>()
  for (const month of months) for (const stream of streamsOf(month)) for (const key of completedKeysOf(stream)) { const set = done.get(stream.name) ?? new Set<string>(); set.add(key); done.set(stream.name, set) }
  return done
}
// done: the keys Completed in the period (periodCompleted); without it, those Completed in the stream's own month.
export function supportedOnly(stream: ReleaseStream, done: ReadonlySet<string> = new Set(completedKeysOf(stream))): ReleaseStream {
  if (stream.noData) return stream
  if (!stream.supportedEntries) return allStreams().find((entry) => entry.name === stream.name)?.rule === 'tool' ? { ...stream, supportedEntries: [], supported: 0 } : stream
  if (!done.size) return stream
  const supportedEntries = stream.supportedEntries.filter((entry) => !done.has(entry.key))
  return { ...stream, supportedEntries, supported: supportedEntries.length, ...(stream.supportedReleases ? { supportedReleases: stream.supportedReleases.filter((entry) => !done.has(entry.key)) } : {}) }
}
// The streams of each month of the period as the release data sources read them.
const periodStreams = (months: string[], streamsOf: (month: string) => ReleaseStream[]) => { const done = periodCompleted(months, streamsOf); return (month: string) => streamsOf(month).map((stream) => supportedOnly(stream, done.get(stream.name))) }
// One row per release Pulse Check counts in each month (Completed: the stream's releases; Supported: its Supported
// Releases, DP and IOCC) — the counts an Admin entered for a stream without data (QV-58) as that many rows — so a Count
// per stream and month is Pulse Check's Completed count and its Supported count without the releases Completed in the
// period (QV-97, supportedOnly); days: the PI's days (PIS-13).
export function releaseRows(months: string[], streamsOf: (month: string, days?: DayRange) => ReleaseStream[], days?: DayRange): SourceRow[] {
  const rows: SourceRow[] = [], read = periodStreams(months, (month) => days ? streamsOf(month, days) : streamsOf(month))
  for (const month of months) {
    for (const stream of read(month)) {
      const base = { 'rl-stream': stream.name, 'rl-month': `${month}-01` }
      const entered = Boolean(stream.noData && stream.entered)
      if (entered && stream.entered?.completed != null) for (let at = 0; at < stream.entered.completed; at++) rows.push({ cells: { ...base, 'rl-release': enteredRelease, 'rl-type': '', 'rl-approved': '', 'rl-status': 'Completed', 'rl-docs': '', 'rl-source': 'Entered by an Admin' } })
      else for (const release of stream.releases) rows.push({ cells: { ...base, 'rl-release': [release.name, release.release].filter(Boolean).join(' '), 'rl-type': release.type ?? '', 'rl-approved': dateOf(release.approvalDate), 'rl-status': 'Completed', 'rl-docs': String(release.documents), 'rl-source': 'Data' } })
      if (entered && stream.entered?.supported != null) for (let at = 0; at < stream.entered.supported; at++) rows.push({ cells: { ...base, 'rl-release': enteredRelease, 'rl-type': '', 'rl-approved': '', 'rl-status': 'Supported', 'rl-docs': '', 'rl-source': 'Entered by an Admin' } })
      else for (const supported of stream.supportedEntries ?? []) rows.push({ cells: { ...base, 'rl-release': supported.label, 'rl-type': '', 'rl-approved': '', 'rl-status': 'Supported', 'rl-docs': '', 'rl-source': 'Data' } })
    }
  }
  return rows
}
// The counts the rows of a one-month period give per stream — Pulse Check's completedCount, and its supportedCount
// without the releases Completed in the month (QV-97; tests).
export const releaseCountsOf = (stream: ReleaseStream) => ({ completed: completedCount(stream), supported: supportedCount(supportedOnly(stream)) })

// ---- MYD-25 Completed releases per stream per month ----
export const completedSource = 'releases:completed'
export const completedFields: SourceField[] = [
  { id: 'cr-stream', name: 'Stream', type: 'category', shown: streamLabel }, { id: 'cr-month', name: 'Month', type: 'date' },
  { id: 'cr-completed', name: 'Completed releases', type: 'number' }, { id: 'cr-counted', name: 'Counted in Pulse Check', type: 'category' },
]
// One row per stream and month up to the current one, with the month's Completed releases as Pulse Check's Month tabs
// count them (cumulativeReleases.ts: Azure streams by their rule and entered counts, Windchill exports by their dated
// releases) — a Sum per stream and month is Pulse Check's count, a line with Running total its Year chart (QV-68).
export function completedSourceRows(months: string[], today: string, countsOf: (month: string) => StreamMonthCount[], excluded: string[] = []): SourceRow[] {
  return completedRows(months, countsOf, today, excluded).map((row) => ({ cells: { 'cr-stream': row.stream, 'cr-month': `${row.month}-01`, 'cr-completed': String(row.completed), 'cr-counted': row.counted ? 'Yes' : 'No' } }))
}

// ---- QV-77 Pulse Check · Counted releases ----
export const countedSource = 'releases:counted'
export const countedFields: SourceField[] = [
  { id: 'cc-stream', name: 'Stream', type: 'category', shown: streamLabel }, { id: 'cc-kind', name: 'Counted as', type: 'category' },
  { id: 'cc-release', name: 'Release', type: 'text' }, { id: 'cc-type', name: 'Release type', type: 'category' },
  // Month before Date: the first date field is a new block's period, and an entered row (and some Windchill rows) has no Date.
  { id: 'cc-month', name: 'Month', type: 'date' }, { id: 'cc-date', name: 'Date', type: 'date' },
  { id: 'cc-source', name: 'Source', type: 'category' }, { id: 'cc-from', name: 'Data from', type: 'date' },
  { id: 'cc-state', name: 'State', type: 'category' }, { id: 'cc-id', name: 'ID', type: 'number' }, { id: 'cc-docs', name: 'Documents', type: 'number' },
  { id: 'cc-details', name: 'Details', type: 'text' }, { id: 'cc-counted', name: 'Counted', type: 'category' },
  { id: 'cc-entered', name: 'Entered by an Admin', type: 'category' }, { id: 'cc-key', name: 'Release key', type: 'text' },
]
// One row per row of Pulse Check's "Counted releases" table of each month of the period (QV-75, QV-76): the rows of
// monthReleaseRows for the month's streams — the same function the Month tabs' table calls, nothing counted again
// here — except that a release Completed in the period has no Supported row in it (QV-97, supportedOnly), so Completed +
// Supported counts it once. The Streams not counted filter (QV-66) is the Counted field only: the rows stay. Release key (stream · kind ·
// release, an entered row also its month and number) lets a Distinct count count a release once over several months.
export function countedSourceRows(months: string[], streamsOf: (month: string, days?: DayRange) => ReleaseStream[], windchill: WindchillInput | undefined, profiles: readonly { id: string; viewName?: string; reason?: string }[], excluded: string[] = [], days?: DayRange): SourceRow[] {
  const data = windchill ?? { views: [], sources: [] }, read = periodStreams(months, (month) => days ? streamsOf(month, days) : streamsOf(month))
  return months.flatMap((month) => monthReleaseRows(read(month), data, month, profiles, monthDays(month, days)).map((row, at) => ({
    ...(row.id != null ? { key: `#${row.id}` } : {}), ...(row.url ? { link: row.url } : {}),
    cells: {
      'cc-stream': row.stream, 'cc-kind': row.kind, 'cc-release': row.release, 'cc-type': row.type, 'cc-date': dateOf(row.date), 'cc-month': `${month}-01`,
      'cc-source': row.source, 'cc-from': dateOf(row.fetchedAt), 'cc-state': row.state, 'cc-id': row.id != null ? String(row.id) : '', 'cc-docs': row.documents != null ? String(row.documents) : '',
      'cc-details': row.details, 'cc-counted': isCounted(excluded, row.stream) ? 'Counted' : 'Not counted', 'cc-entered': row.entered ? 'Yes' : 'No',
      'cc-key': `${streamLabel(row.stream)} · ${row.kind} · ${row.entered ? `${row.release} ${month} ${at + 1}` : row.release.toLowerCase()}`,
    },
  })))
}

// ---- MYD-18 Capacity and utilization ----
export const capacitySource = 'capacity:people'
export const capacityFields: SourceField[] = [
  { id: 'cp-person', name: 'Team member', type: 'category' }, { id: 'cp-region', name: 'Region', type: 'category' }, { id: 'cp-role', name: 'Role', type: 'category' },
  { id: 'cp-month', name: 'Month', type: 'date' }, { id: 'cp-status', name: 'Month status', type: 'category' },
  { id: 'cp-available', name: 'Available (capacity) hours', type: 'number' }, { id: 'cp-contractual', name: 'Contractual hours', type: 'number' }, { id: 'cp-absence', name: 'Absence hours', type: 'number' },
  { id: 'cp-planned', name: 'Planned hours', type: 'number' }, { id: 'cp-actual', name: 'Recorded hours', type: 'number' },
  { id: 'cp-planutil', name: 'Planned utilization %', type: 'number' }, { id: 'cp-util', name: 'Utilization %', type: 'number' },
]
const percent = (part: number, whole: number) => whole > 0 ? String(Math.round(part / whole * 1000) / 10) : ''
// Team overview's person-month rows (dashboard.ts personMonths: the same capacity model, people, regions and roles).
export function capacityRows(items: AzureWorkItem[], months: string[], today: string, settings: CapacitySettings): SourceRow[] {
  return personMonths(items, months, today, settings).map((row) => ({ cells: {
    'cp-person': row.person, 'cp-region': row.region ?? '', 'cp-role': row.role ?? '', 'cp-month': `${row.month}-01`, 'cp-status': row.status,
    'cp-available': numberText(row.capacity), 'cp-contractual': numberText(row.contractual), 'cp-absence': numberText(row.absence),
    'cp-planned': numberText(row.plan), 'cp-actual': numberText(row.actual), 'cp-planutil': percent(row.plan, row.capacity), 'cp-util': percent(row.actual, row.capacity),
  } }))
}

// ---- MYD-20 KPI tracker ----
export const kpiSource = 'kpi:tracker'
export const kpiFields: SourceField[] = [
  { id: 'kp-sheet', name: 'Sheet', type: 'category' }, { id: 'kp-kpi', name: 'KPI', type: 'category' }, { id: 'kp-column', name: 'Column', type: 'category' },
  { id: 'kp-month', name: 'Month', type: 'date' }, { id: 'kp-value', name: 'Value', type: 'number' },
]
const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
// A column heading that names a month: "2026-03", "Mar 2026", "March-26", "03/2026".
export function headingMonth(text: string): string {
  const value = text.trim().toLowerCase()
  let found = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(value)
  if (found && Number(found[2]) >= 1 && Number(found[2]) <= 12) return `${found[1]}-${found[2]}`
  found = /^(\d{1,2})[/.](\d{4})$/.exec(value)
  if (found && Number(found[1]) >= 1 && Number(found[1]) <= 12) return `${found[2]}-${found[1].padStart(2, '0')}`
  found = /^([a-z]{3})[a-z]*[\s'-]*(\d{2}|\d{4})$/.exec(value)
  if (found && monthNames.includes(found[1])) return `${found[2].length === 2 ? `20${found[2]}` : found[2]}-${String(monthNames.indexOf(found[1]) + 1).padStart(2, '0')}`
  return ''
}
// Every number of every sheet as a row: the sheet, the KPI (the row's first cell), the column heading, the month the
// heading names (else none) and the value. Cells that are not numbers ("n/a", text) are left out.
export function kpiRows(tracker: KpiTracker): SourceRow[] {
  const rows: SourceRow[] = []
  for (const sheet of tracker.sheets) {
    const table = sheetTable(sheet)
    for (const row of table.rows) {
      const kpi = (row[0] ?? '').trim()
      if (!kpi) continue
      table.headers.forEach((header, at) => {
        if (at === 0) return
        const raw = (row[at] ?? '').trim().replace(/,/g, '')
        const value = /^-?\d+(\.\d+)?%?$/.test(raw) ? Number(raw.replace('%', '')) : NaN
        if (!Number.isFinite(value)) return
        const month = headingMonth(header)
        rows.push({ cells: { 'kp-sheet': sheet.name, 'kp-kpi': kpi, 'kp-column': header, 'kp-month': month ? `${month}-01` : '', 'kp-value': String(value) } })
      })
    }
  }
  return rows
}

// ---- MYD-21 Historical hours ----
export const historySource = 'history:hours'
export const historyFields: SourceField[] = [
  { id: 'hs-person', name: 'Team member', type: 'category' }, { id: 'hs-month', name: 'Month', type: 'date' }, { id: 'hs-stream', name: 'Stream', type: 'category' },
  { id: 'hs-activity', name: 'Activity', type: 'text' }, { id: 'hs-type', name: 'Type', type: 'category' }, { id: 'hs-tag', name: 'Tag', type: 'category' },
  { id: 'hs-feature', name: 'Feature No', type: 'text' }, { id: 'hs-epic', name: 'Epic No', type: 'text' },
  { id: 'hs-planned', name: 'Planned hours', type: 'number' }, { id: 'hs-actual', name: 'Recorded hours', type: 'number' },
]
// The imported rows as written (before the cut-off month), the person under their report name (HIS-04).
export function historyRows(file: HistoryFile): SourceRow[] {
  return file.rows.map((row) => ({ cells: {
    'hs-person': file.people[row.person] ?? row.person, 'hs-month': `${row.month}-01`, 'hs-stream': row.stream, 'hs-activity': row.activity, 'hs-type': row.type ?? '', 'hs-tag': row.tag ?? '',
    'hs-feature': row.featureId ? String(row.featureId) : '', 'hs-epic': row.epicId ? String(row.epicId) : '', 'hs-planned': numberText(row.planned), 'hs-actual': numberText(row.actual),
  } }))
}

// ---- TVL-18 Tool Validations: the master list and the expiry list ----
// Every tool of the master list (tool-validations.json) with its dates and its status on the UTC day `today`: Overdue
// (due date passed), Due soon (due within the team default window of N days), OK (due later) or, with no due date, the
// TVL-60 status (Validation In-Progress for a tool of the Tool List [TFS] source, else Need Info) — the
// Expiry list's rules (TVL-08) with the team default window, the same for every viewer (a dashboard is the same for
// everyone). The expiry list is the same rows without OK. Validity (months) is the period the due date is worked out with:
// the entry's own, else 24 when the default gives the due date (TVL-06), else empty — as the page's column shows it.
export const toolMasterSource = 'tools:master', toolExpirySource = 'tools:expiry'
export const toolMasterName = 'Tool Validations master list', toolExpiryName = 'Tool Validations expiry list'
export const toolFields: SourceField[] = [
  { id: 'tv-tool', name: 'Tool', type: 'category' }, { id: 'tv-version', name: 'Version', type: 'category' },
  { id: 'tv-validated', name: 'Validation date', type: 'date' }, { id: 'tv-months', name: 'Validity (months)', type: 'number' },
  { id: 'tv-due', name: 'Due date', type: 'date' }, { id: 'tv-from', name: 'Due date from', type: 'category' },
  { id: 'tv-status', name: 'Status', type: 'category' }, { id: 'tv-days', name: 'Days left', type: 'number' },
  // TVL-57: the cell keeps the stored source name; the built-in source's untouched default name is shown as Tool List [TFS].
  { id: 'tv-sources', name: 'Sources', type: 'multi', shown: (value) => value === streamSourceName ? toolListTabLabel : value }, { id: 'tv-state', name: 'In source now', type: 'category' },
]
// TVL-50: besides the fields above (unchanged, so blocks built on them keep working), the master list offers one field per column
// of the team's set — hidden ones too — keyed `tv-col-<column id>` and named by the column, so a rename renames the label only.
export const toolColumnFields = (file: ToolValidationsFile): SourceField[] => columnsOf(file).map((column) => ({ id: `tv-col-${column.id}`, name: column.name, type: column.type === 'date' ? 'date' : column.type === 'number' ? 'number' : column.type === 'text' ? 'text' : 'category' }))
export function toolRows(file: ToolValidationsFile, today: string, expiryOnly = false, withColumns = false): SourceRow[] {
  const sourceName = (id: string) => { const source = file.sources.find((entry) => entry.id === id); return source ? source.name : id }
  return file.tools.flatMap((entry) => {
    const { due, from } = dueOf(entry)
    const days = due ? daysBetween(today, due) : undefined
    const status = days === undefined ? noDueStatus(entry) : days < 0 ? 'Overdue' : days <= file.defaultDays ? 'Due soon' : 'OK'
    if (expiryOnly && status === 'OK') return []
    return [{ key: `${entry.name}${entry.version ? ` ${entry.version}` : ''}`, cells: {
      'tv-tool': entry.name, 'tv-version': entry.version, 'tv-validated': entry.validationDate ?? '', 'tv-months': String(validityOf(entry).months ?? ''),
      'tv-due': due ?? '', 'tv-from': from === 'none' ? '' : dueFromText(from, completionDated(file, entry)), 'tv-status': status, 'tv-days': days === undefined ? '' : String(days),
      'tv-sources': Object.keys(entry.sources).map(sourceName), 'tv-state': entryStateLabel[entryState(entry)],
      ...(withColumns ? Object.fromEntries(columnsOf(file).map((column) => [`tv-col-${column.id}`, column.type === 'calculated' && column.calculated === 'monthStatus' ? '' : columnCell(file, entry, column, today).text])) : {}),
    } }]
  })
}
const toolKind = 'Tool Validations'
// The two datasets as a viewer gets them: "Not available for your role." without the menu area Release Details (where
// the Tool Validations page is); what to do while Git storage is not connected; else the rows (worked out only when wanted).
export function toolDatasets(tools: ToolSourceInput | undefined, allowed: boolean, today: string, wanted: (key: string) => boolean = () => true): Dataset[] {
  const pairs: [string, string, boolean, string][] = [
    [toolMasterSource, toolMasterName, false, 'Every tool of the Tool Validations master list (tool-validations.json in Git) with its dates; Status is Overdue, Due soon (within the team default window) or OK, as on the Expiry list, and for a tool with no due date Validation In-Progress (Tool List [TFS]) or Need Info (TVL-60)'],
    [toolExpirySource, toolExpiryName, true, 'The tools of the Tool Validations master list that are overdue, due within the team default window or without a due date, as the Expiry list shows them'],
  ]
  return pairs.map(([key, name, expiryOnly, note]) => {
    if (!allowed) return blocked(key, name, toolKind, notAvailable)
    if (!tools?.connected) return blocked(key, name, toolKind, 'Connect Git storage (My settings → Servers and PATs) to see the Tool Validations master list.')
    const file = tools.file
    // TVL-26: the window Status is worked out with, for the block pop-up's "Show expiry status" ⓘ.
    return { ...fieldsDataset(key, name, toolKind, `${note}; the team default window is ${file.defaultDays} days`, expiryOnly ? toolFields : [...toolFields, ...toolColumnFields(file)], wanted(key) ? toolRows(file, today, expiryOnly, !expiryOnly) : []), statusDays: file.defaultDays }
  })
}

// ---- the registry ----
const cellText = (value: unknown) => value == null ? '' : typeof value === 'object' ? JSON.stringify(value).slice(0, 200) : String(value).slice(0, 500)
export const sourceKinds: SourceKind[] = [
  { id: 'page', label: 'On-Demand table pages', areas: ['ondemand'], describe: 'The rows of every table page as saved in Git (DSH-03).', person: personColumnOf,
    entries: (input) => input.sees('ondemand') ? input.pages.map((dataset) => entry(dataset, 'On-Demand table pages')) : [] },
  { id: 'hours', label: 'Time Writing hours', areas: ['insights'], describe: 'Planned and booked hours as Team overview counts them (DSH-16).', person: fixed('tw-person'),
    entries: (input, wanted) => { const allowed = input.sees('insights'); return [entry(hoursFor(allowed, allowed && wanted(hoursSource) ? input.hours(true) : []), 'Time Writing hours')] } },
  { id: 'azure', label: 'Azure DevOps work', areas: ['board', 'mywork'], describe: 'Features, User Stories and Tasks of the fetched Azure DevOps data.', person: fixed('aw-assigned'),
    entries: (input, wanted) => {
      const name = 'Azure DevOps work', kind = 'Features, User Stories, Tasks'
      const all = input.sees('board'), mine = !all && input.sees('mywork')
      if (!all && !mine) return [entry(blocked(azureWorkSource, name, kind, notAvailable), name)]
      if (!input.items.some((item) => !isHistory(item))) return [entry(blocked(azureWorkSource, name, kind, 'Load Azure DevOps data to see this: fetch from Azure DevOps.'), name, 'azure')]
      const rows = wanted(azureWorkSource) ? azureWorkRows(input.items, mine ? input.me : undefined) : []
      return [entry(fieldsDataset(azureWorkSource, name, kind, mine ? 'Your own Features, User Stories and Tasks from the fetched data (your role sees My Tasks [Board], not the team’s backlogs)' : 'The Features, User Stories and Tasks of the fetched Azure DevOps data; drill down to open an item', azureWorkFields, rows), name)]
    } },
  { id: 'releases', label: 'Releases per stream', areas: ['release', 'insights'], describe: 'The releases of every stream as Pulse Check counts them.',
    entries: (input, wanted) => {
      const name = 'Releases per stream', kind = 'as in Pulse Check'
      if (!input.sees('release') && !input.sees('insights')) return [entry(blocked(releasesSource, name, kind, notAvailable), name)]
      return [entry(fieldsDataset(releasesSource, name, kind, 'Completed and Supported releases of every stream in each month of the period, counted as Pulse Check counts them, except that a release Completed in the period is not also Supported in it — Completed + Supported counts it once (also when it was Supported in an earlier month of the period; a count an Admin entered stays as entered)', releaseFields, wanted(releasesSource) ? releaseRows(input.months, input.releases.streamsOf, input.releases.days) : []), name)]
    } },
  { id: 'completed', label: 'Completed releases per stream per month', areas: ['release', 'insights'], describe: 'Each stream’s Completed releases per month as Pulse Check’s Month tabs count them.',
    entries: (input, wanted) => {
      const name = 'Completed releases per stream per month', kind = 'as in Pulse Check'
      if (!input.sees('release') && !input.sees('insights')) return [entry(blocked(completedSource, name, kind, notAvailable), name)]
      const days = input.releases.days
      const countsOf = (month: string) => monthCounts(days ? input.releases.streamsOf(month, days) : input.releases.streamsOf(month), input.releases.windchill ? windchillLinesOf(input.releases.windchill, month, monthDays(month, days)) : [])
      return [entry(fieldsDataset(completedSource, name, kind, 'Every stream’s Completed releases in each month of the period up to the current month, counted as Pulse Check’s Month tabs count them (a month without any is 0); Counted in Pulse Check follows your own Streams not counted filter — a line chart by Month with Running total gives Pulse Check’s Year chart', completedFields, wanted(completedSource) ? completedSourceRows(input.months, input.today, countsOf, input.releases.excluded) : []), name)]
    } },
  { id: 'counted', label: 'Pulse Check · Counted releases', areas: ['release', 'insights'], describe: 'The rows of Pulse Check’s Counted releases table in each month of the period.',
    entries: (input, wanted) => {
      const name = 'Pulse Check · Counted releases', kind = 'as in Pulse Check'
      if (!input.sees('release') && !input.sees('insights')) return [entry(blocked(countedSource, name, kind, notAvailable), name)]
      return [entry(fieldsDataset(countedSource, name, kind, 'One row per release and kind of Pulse Check’s Counted releases table in each month of the period, except that a release Completed in the period has no Supported row in it — Completed + Supported counts it once, also when it was Supported in an earlier month of the period (a Count per stream, kind and month is the Month tab’s Completed count and its Supported count without the releases Completed in the period; a count an Admin entered and a Windchill export’s releases stay as they are); Counted follows your own Streams not counted filter, and the rows of a stream not counted stay. A quarter or year here is the sum of its months: a release counted in two months has a row in each — use a Distinct count of Release key to count it once', countedFields, wanted(countedSource) ? countedSourceRows(input.months, input.releases.streamsOf, input.releases.windchill, input.releases.profiles, input.releases.excluded, input.releases.days) : []), name)]
    } },
  { id: 'capacity', label: 'Capacity and utilization', areas: ['insights'], describe: 'Team overview’s figures per team member and month.', person: fixed('cp-person'),
    entries: (input, wanted) => {
      const name = 'Capacity and utilization', kind = 'as in Team overview'
      if (!input.sees('insights')) return [entry(blocked(capacitySource, name, kind, notAvailable), name)]
      return [entry(fieldsDataset(capacitySource, name, kind, 'Team overview’s available, contractual, absence, planned and recorded hours per team member and month; a group’s utilization is the Sum of Recorded hours ÷ the Sum of Available hours (an Average of Utilization % is the average of the people’s)', capacityFields, wanted(capacitySource) ? capacityRows(input.items, input.months, input.today, input.settings) : []), name)]
    } },
  { id: 'kpi', label: 'KPI tracker', areas: ['insights'], describe: 'Every number of the KPI tracker’s Git copy, by sheet, KPI and column.',
    entries: (input, wanted) => {
      const name = 'KPI tracker values', kind = 'KPI tracker'
      if (!input.sees('insights')) return [entry(blocked(kpiSource, name, kind, notAvailable), name)]
      if (input.kpi === undefined) return [entry(blocked(kpiSource, name, kind, 'Load the KPI tracker to see this.'), name, 'kpi')]
      if (input.kpi === null) return [entry(blocked(kpiSource, name, kind, 'There is no KPI tracker copy in Git yet.'), name)]
      return [entry(fieldsDataset(kpiSource, name, kind, 'The numbers of the KPI tracker’s Git copy by sheet, KPI (a row’s first cell) and column; Month when the column heading names one', kpiFields, wanted(kpiSource) ? kpiRows(input.kpi) : []), name)]
    } },
  { id: 'history', label: 'Historical hours', areas: ['insights'], describe: 'The imported historical hours (history-hours.json) as written.', person: fixed('hs-person'),
    entries: (input, wanted) => {
      const name = 'Historical hours', kind = 'imported'
      if (!input.sees('insights')) return [entry(blocked(historySource, name, kind, notAvailable), name)]
      if (!input.history.connected) return [entry(blocked(historySource, name, kind, 'Connect Git storage to see the historical hours.'), name)]
      if (!input.history.file) return [entry(blocked(historySource, name, kind, input.history.loaded ? 'No historical hours are imported.' : 'Load the historical hours to see this.'), name, input.history.loaded ? undefined : 'history')]
      return [entry(fieldsDataset(historySource, name, kind, `The imported planned and recorded hours before ${input.history.file.cutoff}, as written in the import`, historyFields, wanted(historySource) ? historyRows(input.history.file) : []), name)]
    } },
  { id: 'tools', label: 'Tool Validations', areas: ['release'], describe: 'The Tool Validations master list and its expiry list (tool-validations.json, TVL-18).', person: personColumnOf,
    entries: (input, wanted) => input.tools ? toolDatasets(input.tools, input.sees('release'), input.today, wanted).map((dataset) => entry(dataset, toolKind)) : [] },
  // MYD-26: each query of the app's own connections (azureQuerySources.ts), its area right checked per query (the
  // streams and Tool Validations: Release Details; a My view: its owner only), so the kind itself needs no area.
  { id: 'azv', label: 'Azure DevOps queries', areas: [], describe: 'Each Release Details stream query, the Tool Validations Tool List and Validation Documents queries and your own My views, with all their columns, as last fetched.',
    person: (dataset) => dataset.page.columns.find((column) => column.id === fieldIdOf('System.AssignedTo'))?.id ?? personColumnOf(dataset),
    entries: (input, wanted) => input.connections ? connectionDatasets({ ...input.connections, sees: input.sees }, wanted).map((found) => entry(found.dataset, found.dataset.kind ?? 'Azure DevOps query', found.load)) : [] },
  { id: 'windchill', label: 'Windchill exports', areas: ['release'], describe: 'The rows of each Windchill export.',
    entries: (input) => {
      const name = 'Windchill export', kind = 'Windchill export'
      if (!input.sees('release')) return [entry(blocked('windchill:exports', name, kind, notAvailable), name)]
      if (!input.windchill.length) return [entry(blocked('windchill:exports', name, kind, 'Import or fetch a Windchill export to see this.'), name, 'windchill')]
      return input.windchill.map((source) => entry(tableDataset(`windchill:${safeId(source.viewId, 54)}`, `Windchill · ${labelForView(source.name, 'windchill')}`, kind, `The rows of the Windchill export ${labelForView(source.name, 'windchill')}`, source.columns, source.rows.map((row) => source.columns.map((column) => cellText(row[column]))), 'wc'), name))
    } },
]
// The Monthly pack is not a source of its own: its figures are the release counts (Releases per stream, the Pulse Check
// rules) and the utilization (Capacity and utilization) — see MYD-22; Pulse Check's Counted releases table is one since QV-77.

// The source keys a stored block may name (MYD-23; qe:… stays so that a block of the removed QE Mapping is kept, MYD-30): the table pages and the Time Writing hours (DSH-04) and each kind above.
export const mySourcePattern = /^(page:[a-z0-9][a-z0-9-]{0,39}|hours:time-writing|azure:work|releases:streams|releases:completed|releases:counted|capacity:people|kpi:tracker|history:hours|tools:master|tools:expiry|qe:[\w.-]{1,60}|windchill:[\w.-]{1,54}|azv:[A-Za-z0-9_-]{1,80}|azm:[A-Za-z0-9_-]{1,80})$/
export const kindOfKey = (key: string) => isConnectionSource(key) ? 'azv' : key === hoursSource ? 'hours' : key === completedSource ? 'completed' : key === countedSource ? 'counted' : key.split(':')[0] === 'page' ? 'page' : key.split(':')[0] === 'releases' ? 'releases' : key.split(':')[0] === 'capacity' ? 'capacity' : key.split(':')[0]

// MYD-37, MYD-38: the field of a dataset that names the person (undefined: the source has none and stays team-wide).
export const personFieldOf = (dataset: Dataset) => sourceKinds.find((kind) => kind.id === kindOfKey(dataset.key))?.person?.(dataset)

// Every source entry in the registry's order; wanted: the keys whose rows are worked out.
export const sourceEntries = (input: SourceInput, wanted: (key: string) => boolean = () => true) => sourceKinds.flatMap((kind) => kind.entries(input, wanted))
// A block's source as the viewer gets it — fail closed: a kind the viewer's role cannot see is "Not available for your
// role." whatever the key; a source no longer there says so.
// MYD-30: a source kind removed from the app (QE Mapping, qe:…): a stored block that reads it is kept as written and
// says so — whatever the role — so that its owner can remove it.
export const removedSources: Record<string, string> = { qe: 'QE Mapping' }
export const removedSourceProblem = (label: string) => `This block’s data source (${label}) was removed.`
export const removedSourceOf = (key: string): string | undefined => { const kind = key.split(':')[0]; return Object.hasOwn(removedSources, kind) ? removedSources[kind] : undefined }
export function entryOf(entries: SourceEntry[], key: string, sees: (area: Area) => boolean): SourceEntry {
  const removed = removedSourceOf(key)
  if (removed) return { dataset: { ...missingDataset(key, removedSourceProblem(removed)), name: removed }, kind: removed }
  const kind = sourceKinds.find((entry) => entry.id === kindOfKey(key))
  if (kind && kind.areas.length && !kind.areas.some((area) => sees(area))) return { dataset: { ...missingDataset(key, notAvailable), name: kind.label }, kind: kind.label }
  const found = entries.find((candidate) => candidate.dataset.key === key)
  if (found) return found
  // MYD-26: a query that is not among the viewer's (someone else's My view, a removed connection) says why.
  if (isConnectionSource(key)) return { dataset: missingConnection(key), kind: kind?.label ?? '' }
  // A sheet or export of a kind that is not loaded yet takes that kind's load entry.
  const pending = entries.find((candidate) => kindOfKey(candidate.dataset.key) === kindOfKey(key) && candidate.load)
  if (pending) return pending
  return { dataset: missingDataset(key, key.startsWith('page:') ? `The table page “${pageOfSource(key)}” is no longer there (removed), or you cannot see it.` : 'This data source is no longer there (a sheet or export removed).'), kind: kind?.label ?? '' }
}
