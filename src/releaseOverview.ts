import type { NamingPattern } from './namingPatterns.ts'
import { myPatternsVersion } from './myNamingPatterns.ts'
import type { AppState, AzureWorkItem } from './domain'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import { releaseFor, releaseOf } from './releasePath.ts'
import { allStreams, defaultStreams, isTreeQuery, profileForStream, profilesForStream, sitExportRead, streamArea, streamOfProfile, streamsVersion, toolQueries, type ReleaseRule } from './streams.ts'
import { statusLabelOf, statusText, toolMasterList, toolMasterVersion, toolMonthReport, toolMonthStatus, toolQueryIndex, type MasterTool } from './toolQueries.ts'
import { cpMonthReport, cpNameIndex, cpSignatures, fieldReader } from './cpReporting.ts'
import { countStreams, modelFolderFilter, normalizeReleaseSourceSettings, releaseRegister, streamPatterns, viewDateOf, viewMonthOf, type EnteredCounts, type ModelFolderFilter } from './releaseSource.ts'
import { cachedModelReleases, parseExportDate, releasesOnDays } from './windchillReleases.ts'
import { windchillCell } from './windchillViews.ts'
import { inDays, monthDays, utcMonthKey, type DayRange } from './businessTime.ts'
import { viewSource } from './viewSources.ts'
import { dpMilestoneLabel, dpMonthCounts, type SupportedRelease } from './dpMilestones.ts'
import { ioccDocumentNames, ioccMonthCounts } from './ioccMilestones.ts'
import { ioccTreeLabel, ioccTreeReport, ioccTreeSignatures, ioccTreeSignedText } from './ioccTree.ts'

// Overview "Releases this month": for each read-only view whose documents carry releases in their paths (DP, CP,
// IOCC, …), the releases with documents approved (else changed) in the month, in UTC (NAV-51) — the same
// month rule as the views — with the document count; plus the totals across streams.
export interface StreamRelease { type?: string; name: string; release: string; documents: number; approvalDate?: string }
// QV-76: what a counted release carries beyond its name, for Pulse Check's Counted releases table (pulseReleaseRows) —
// the work item that stands for it (id, url, state), the date that put it in the month where the release itself has
// none or another one (date), the documents counted for a Supported release, the milestones / documents / status
// behind it (details) and, for Content's Windchill part, the export it is read from (source, fetchedAt). Kept beside
// the release, never in it: whatever copies, compares or saves a release or a Supported entry stays as it was.
// label (QV-99): the text every row shows for the release where it is not its name and number (the IOCC tree's label
// with the Type of Release in front), so that its Completed and Supported rows read alike; name and release stay what
// the Feature matching (tracksRelease) and the PI Review Meeting read.
export interface ReleaseDetail { label?: string; id?: number; url?: string; state?: string; date?: string; type?: string; documents?: number; noDocuments?: boolean; details?: { text: string; date?: string }[]; source?: string; fetchedAt?: string }
const releaseDetails = new WeakMap<object, ReleaseDetail>()
const withDetail = <T extends object>(entry: T, detail: ReleaseDetail): T => { releaseDetails.set(entry, detail); return entry }
export const releaseDetailOf = (entry: object): ReleaseDetail | undefined => releaseDetails.get(entry)
export interface StreamDocument { id: number; title: string; url: string; release: string; approvalDate?: string }
// supported: DP only — its releases are the Completed Releases and supported the Supported Releases (dpMilestones);
// DP counts no documents.
// supported: DP's Supported Releases (unique releases with a milestone Done in the month), supportedReleases their list,
// milestones the milestones Done behind them.
// supportedEntries: the Supported Releases of a stream counted like DP (DP, IOCC), each once: key and label.
// PIR-161: name and release — the release's name and number where the stream reads them (DP, IOCC), for the PI Review
// Meeting's Releases per Epic (else the label is the name).
export interface SupportedEntry { key: string; label: string; name?: string; release?: string }
// QV-58: noData — CP, DP or IOCC has no data for the month (not set up, or its view not fetched); entered — the counts an
// Admin entered for that month, used instead (completedCount, supportedCount).
// models (CMR-07): Content / Model Releases' two parts in the month — its Azure DevOps releases and its Windchill
// releases (S&S IT export, the folder filter), each counted once, for ⓘ What was counted.
export interface ModelCount { azure: number; windchill: number; documents: number; filter: ModelFolderFilter; exportName: string }
// The releases behind the Completed and Supported tiles (DP, CP, IOCC and "Like IOCC"), from the same counting: each
// Supported release once, marked when it is also Completed, with the IDs of the work items that made it count — the
// Releases table's "Counted as" column joins its rows on these IDs (countedRows).
export interface CountedRelease { key: string; label: string; completed: boolean; ids: number[] }
export type CountedAs = 'completed' | 'supported'
// Each counted release on the first row holding one of its work items that no other counted release took yet (the
// Completed ones first); missing: the counted releases without a row of their own in the list.
export function countedRows<R>(counted: readonly CountedRelease[], rows: readonly R[], rowKey: (row: R) => string, rowIds: (row: R) => readonly number[]) {
  const rowOf = new Map<number, string>()
  for (const row of rows) for (const id of rowIds(row)) if (!rowOf.has(id)) rowOf.set(id, rowKey(row))
  const byRow = new Map<string, CountedAs>(), missing: CountedRelease[] = []
  for (const release of [...counted.filter((entry) => entry.completed), ...counted.filter((entry) => !entry.completed)]) {
    const at = release.ids.map((id) => rowOf.get(id)).find((key) => key !== undefined && !byRow.has(key))
    if (at === undefined) missing.push(release); else byRow.set(at, release.completed ? 'completed' : 'supported')
  }
  return { byRow, missing }
}
// completedKeys (QV-97): Tool Validations (two queries) — the supportedEntries keys of its tools Completed in the month, for
// the dashboard data sources' Supported-only rows (dashboardSources supportedOnly); the other streams read them from counted.
export interface ReleaseStream { completedKeys?: string[]; counted?: CountedRelease[]; models?: ModelCount; noData?: string; entered?: EnteredCounts; id: string; name: string; fetchedAt: string; releases: StreamRelease[]; documents: number; titles: StreamDocument[]; notSetUp?: boolean; supported?: number; supportedReleases?: SupportedRelease[]; supportedEntries?: SupportedEntry[]; milestones?: number }

// CMR-04, CMR-05: the Windchill part of Content / Model Releases — the S&S IT export as imported and the folder filter
// of the shared settings; undefined without a filter or without the export.
type ModelState = Partial<Pick<AppState, 'windchillSources' | 'releaseSourceSettings'>>
export function modelPartOf(state: ModelState) {
  const filter = modelFolderFilter(state.releaseSourceSettings)
  if (!filter) return undefined
  // CMR-18: the export, columns and Location column the S&S IT page reads.
  const read = sitExportRead(state.windchillSources)
  if (!read) return { filter, source: undefined, result: undefined, columns: [] as string[] }
  return { filter, source: read.source, columns: read.columns, result: cachedModelReleases(read.source.rows, read.columns, filter, { locationColumn: read.locationColumn }) }
}
// The month's Windchill releases (a document dated in the month, UTC, CON-73) and their documents dated in it.
// days (QV-81): only the documents dated on a day of the range, and the releases that have one.
export function modelMonth(part: NonNullable<ReturnType<typeof modelPartOf>>, month: string, days?: DayRange) {
  const date = part.result?.dateColumn
  const releases = part.result ? releasesOnDays(part.result.releases, month, date, days) : []
  const inMonth = (row: Record<string, unknown>) => { if (!date) return false; const at = parseExportDate(windchillCell(row, date)); return at !== undefined && utcMonthKey(at) === month && inDays(at, days) }
  return releases.map((release) => ({ release, documents: release.documents.filter((document) => inMonth(document.row)) }))
}
const isoOf = (at: number | undefined) => at === undefined ? undefined : new Date(at).toISOString()
// CMR-07: the stream's Azure DevOps releases of the month with its Windchill releases added, each once.
function withModels(stream: ReleaseStream, state: ModelState, month: string, days?: DayRange): ReleaseStream {
  const part = modelPartOf(state)
  if (!part) return stream
  const found = modelMonth(part, month, days)
  let next = -1
  const dateOf = (document: { row: Record<string, unknown> }) => part.result?.dateColumn ? parseExportDate(windchillCell(document.row, part.result.dateColumn)) : undefined
  // QV-76: the release's date in the month is its newest document dated in it, as its UTC day (approvalDate is its
  // newest of any month).
  const releases: StreamRelease[] = found.map(({ release, documents }) => withDetail({ name: release.name, release: release.release, documents: documents.length, ...(release.latestAt !== undefined ? { approvalDate: isoOf(release.latestAt) } : {}) }, { date: isoOf(documents.reduce<number | undefined>((latest, document) => { const at = dateOf(document); return at !== undefined && (latest === undefined || at > latest) ? at : latest }, undefined))?.slice(0, 10), source: part.source?.name ?? '', fetchedAt: part.source?.fetchedAt ?? '' }))
  // The Windchill documents in the quadrant without a link (the export has none).
  const titles: StreamDocument[] = found.flatMap(({ release, documents }) => documents.map((document) => ({ id: next--, title: document.name || release.name, url: '', release: [release.name, release.release].filter(Boolean).join(' '), ...(() => { const at = part.result?.dateColumn ? parseExportDate(windchillCell(document.row, part.result.dateColumn)) : undefined; return at !== undefined ? { approvalDate: isoOf(at) } : {} })() })))
  const windchillDocuments = titles.length
  return { ...stream, releases: [...stream.releases, ...releases], titles: [...stream.titles, ...titles], documents: stream.documents + windchillDocuments, models: { azure: stream.releases.length, windchill: releases.length, documents: windchillDocuments, filter: part.filter, exportName: part.source?.name ?? '' } }
}

// One view's releases in the month, read with its stream's rule (streams.ts; others use the general path rule).
// days (QV-81): only the documents approved (else changed) on a day of the range.
function streamOf(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profile: AzureConnectionProfileSummary, releaseConnections: number, month: string, timeZone?: string, rule: ReleaseRule = 'path', patterns: NamingPattern[] = [], area?: string[], days?: DayRange): ReleaseStream {
  const source = viewSource(state, profile.id, profile.role, profile.query, releaseConnections)
  const inMonth = (source?.items ?? []).filter((item) => viewMonthOf(item, timeZone) === month && inDays(viewDateOf(item), days))
  const label = (found: { group?: string; name: string; release: string }) => `${[found.name, found.release].filter(Boolean).join(' ')}${found.group ? ` (${found.group})` : ''}`
  const releases = releaseRegister(inMonth, [], { rule, patterns, area }).map(({ group, name, release, documents, approvalDate }) => ({ ...(group ? { type: group } : {}), name, release, documents, ...(approvalDate ? { approvalDate } : {}) }))
  // The month's documents of a release, by the query's Title, oldest approval first.
  const titles = inMonth.flatMap((item) => { const found = releaseFor(item, rule, patterns, area); return found ? [{ id: item.id, title: item.title, url: item.url, release: rule === 'title' && found.name === item.title.replace(/\s+/g, ' ').trim() ? '' : label(found), ...(item.approvalDate ? { approvalDate: item.approvalDate } : {}) }] : [] })
    .sort((a, b) => (a.approvalDate ?? '').localeCompare(b.approvalDate ?? '') || a.id - b.id)
  return { id: profile.id, name: profile.viewName || profile.reason, fetchedAt: source?.fetchedAt ?? '', releases, documents: releases.reduce((sum, entry) => sum + entry.documents, 0), titles }
}

// DP from its own query: Completed Releases = DT (DDT) Done in the month, Supported Releases = DT, SFV, PRD and RPE
// Done in the month (dpMilestones); the milestones counted are listed as its titles.
function dpStream(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profile: AzureConnectionProfileSummary, releaseConnections: number, month: string, timeZone?: string, days?: DayRange): ReleaseStream {
  const source = viewSource(state, profile.id, profile.role, profile.query, releaseConnections)
  const counts = dpMonthCounts(source?.items ?? [], month, timeZone, days)
  const supportedByKey = new Map(counts.supported.map((entry) => [entry.key, entry]))
  const dpDetail = (entry: SupportedRelease): ReleaseDetail => ({ id: entry.item.id, url: entry.item.url, state: entry.item.state, date: entry.date, noDocuments: true, details: (supportedByKey.get(entry.key) ?? entry).milestones.map((done) => ({ text: `${dpMilestoneLabel(done.milestone)} Done`, date: done.date })) })
  const releases = counts.completed.map((entry) => withDetail({ name: entry.name, release: entry.release, documents: 0, approvalDate: entry.date }, dpDetail(entry)))
  // One title per supported release, naming the milestones it passed in the month ("SFV · DT Done").
  const titles = counts.supported.map(({ item, name, release, milestones, date }) => ({ id: item.id, title: [name, release].filter(Boolean).join(' ') || item.title, url: item.url, release: `${milestones.map((entry) => dpMilestoneLabel(entry.milestone)).join(' · ')} Done`, approvalDate: date }))
  return { id: profile.id, name: 'DP', fetchedAt: source?.fetchedAt ?? '', releases, documents: 0, titles, supported: counts.supported.length, supportedReleases: counts.supported, supportedEntries: counts.supported.map((entry) => withDetail({ key: entry.key, label: [entry.name, entry.release].filter(Boolean).join(' '), name: entry.name, release: entry.release }, dpDetail(entry))), milestones: counts.milestones.length, counted: counts.supported.map((entry) => ({ key: entry.key, label: [entry.name, entry.release].filter(Boolean).join(' ') || entry.item.title, completed: counts.completed.some((done) => done.key === entry.key), ids: [...new Set([entry.item.id, ...entry.milestones.map((done) => done.item.id)])] })) }
}

// IOCC from its own query (ioccMilestones): Completed Releases = Release Notes or Verification Report signed in the
// month, Supported Releases = Release Plan, Release Notes or Verification Report signed in the month — each release
// once; the signed documents are its titles. With a release tree query, ioccTreeStream instead (QV-90).
// name, area: a custom stream "Like IOCC" (STR-03) — its own naming patterns and the Area Path segment after its name.
function ioccStream(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profile: AzureConnectionProfileSummary, releaseConnections: number, month: string, timeZone?: string, name = 'IOCC', area?: string[], days?: DayRange): ReleaseStream {
  const source = viewSource(state, profile.id, profile.role, profile.query, releaseConnections)
  const counts = ioccMonthCounts(source?.items ?? [], month, timeZone, streamPatterns(state.releaseSourceSettings, name), area, days)
  const label = (entry: { group: string; name: string; release: string }) => `${[entry.name, entry.release].filter(Boolean).join(' ')}${entry.group ? ` (${entry.group})` : ''}`
  const ioccDetail = (entry: (typeof counts.supported)[number]): ReleaseDetail => ({ type: entry.group, date: entry.date, documents: entry.documents.length, details: entry.documents.map((signed) => ({ text: `${ioccDocumentNames[signed.document]} signed`, date: signed.date })) })
  const releases = counts.completed.map((entry) => withDetail({ ...(entry.group ? { type: entry.group } : {}), name: entry.name, release: entry.release, documents: entry.documents.length, approvalDate: entry.date }, ioccDetail(entry)))
  const titles = counts.documents.map(({ item, document, date }) => ({ id: item.id, title: item.title, url: item.url, release: `${ioccDocumentNames[document]} signed`, approvalDate: date }))
  return { id: profile.id, name: 'IOCC', fetchedAt: source?.fetchedAt ?? '', releases, documents: counts.documents.length, titles, supported: counts.supported.length, supportedEntries: counts.supported.map((entry) => withDetail({ key: entry.key, label: label(entry), name: entry.name, release: entry.release }, ioccDetail(entry))), counted: counts.supported.map((entry) => ({ key: entry.key, label: label(entry), completed: counts.completed.some((done) => done.key === entry.key), ids: [...new Set(entry.documents.map((signed) => signed.item.id))] })) }
}

// QV-90…QV-93, QV-98: IOCC (and a custom stream "Like IOCC") from a release tree query (ioccTree): Completed Releases =
// the releases whose Release Notes or Verification Report got its first QA/QE signature in the month, Supported Releases
// = a QA/QE signature on a document under the release in the month — each Release container once, with its Type of
// Release from the Area Path. The tree is read once per data set.
const ioccTreeCache = new WeakMap<object, Map<string, ReturnType<typeof ioccTreeSignatures>>>()
// days (QV-96): Pulse Check's Date range or a PI's own dates, by day as CP (the tree itself stays cached per data set).
// patterns (QV-99): the stream's naming patterns for the release names — the shared ones for every count, my own on my
// Release page (QV-60); names never change the counts.
export function ioccTreeReportFor(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profile: AzureConnectionProfileSummary, releaseConnections: number, month: string, timeZone?: string, days?: DayRange, area?: string[], patterns: NamingPattern[] = []) {
  if (!isTreeQuery(profile.query)) return undefined
  const source = viewSource(state, profile.id, profile.role, profile.query, releaseConnections)
  const columns = source && 'columns' in source ? source.columns : undefined
  const tree = cached(ioccTreeCache, source?.items ?? noDocuments, JSON.stringify([columns ?? null, timeZone ?? '']), () => ioccTreeSignatures(source?.items ?? noDocuments, columns, undefined, timeZone))
  return { profile, source, report: ioccTreeReport(tree, month, days, area, patterns) }
}
function ioccTreeStream(found: NonNullable<ReturnType<typeof ioccTreeReportFor>>, name: string): ReleaseStream {
  const { report } = found
  // QV-99: one text per release on every row, Completed and Supported alike — the label with the Type of Release in front.
  const detail = (row: (typeof report.rows)[number]): ReleaseDetail => ({ label: ioccTreeLabel(row), id: row.container.id, url: row.container.url, ...(row.type ? { type: row.type } : {}), date: row.completed ? row.completedDate?.slice(0, 10) : row.firstDate?.slice(0, 10), documents: row.signedInMonth, details: [...(row.completed && row.completedBy ? [{ text: `${row.completedBy} QA/QE-signed`, date: row.completedDate }] : []), { text: ioccTreeSignedText(row) }] })
  return {
    id: found.profile.id, name, fetchedAt: found.source?.fetchedAt ?? '',
    releases: report.rows.filter((row) => row.completed).map((row) => withDetail({ ...(row.type ? { type: row.type } : {}), name: row.name, release: row.release, documents: row.signedInMonth, ...(row.completedDate ? { approvalDate: row.completedDate } : {}) }, detail(row))),
    documents: report.signedDocuments,
    titles: report.rows.map((row) => ({ id: row.container.id, title: ioccTreeLabel(row), url: row.container.url, release: `${row.completed ? 'Completed · ' : ''}${ioccTreeSignedText(row)}`, ...(row.firstDate ? { approvalDate: row.firstDate } : {}) })),
    supported: report.supported, supportedEntries: report.rows.map((row) => withDetail({ key: String(row.container.id), label: ioccTreeLabel(row), name: row.name, release: row.release }, detail(row))),
    // QV-95: the releases behind the tiles for the Releases table's "Counted as" column, as CP's (one per Release container).
    counted: report.rows.map((row) => ({ key: String(row.container.id), label: ioccTreeLabel(row), completed: Boolean(row.completed), ids: [row.container.id] })),
  }
}

// CP from its release-folder tree (cpReporting): Completed Releases = main Release Notes signed by QA/QE in the month,
// Supported Releases = any QA/QE-signed document under the release in the month — each Release container once,
// shared containers apart. Another CP connection (e.g. "CP Releases") gives the release names.
// The CP tree and the release names do not depend on the month: read once per fetched data set (KB-27).
type Columns = Parameters<typeof cpSignatures>[1]
const treeCache = new WeakMap<object, Map<string, ReturnType<typeof cpSignatures>>>()
const namesCache = new WeakMap<object, Map<string, ReturnType<typeof cpNameIndex>>>()
function cached<T>(cache: WeakMap<object, Map<string, T>>, items: object, key: string, make: () => T) {
  let byKey = cache.get(items)
  if (!byKey) { byKey = new Map(); cache.set(items, byKey) }
  if (!byKey.has(key)) byKey.set(key, make())
  return byKey.get(key)!
}
const cpTree = (items: AzureWorkItem[], columns: Columns, timeZone?: string) => cached(treeCache, items, JSON.stringify([columns ?? null, timeZone ?? '']), () => cpSignatures(items, columns, undefined, timeZone))
const cpNames = (items: AzureWorkItem[], columns: Columns) => cached(namesCache, items, JSON.stringify(columns ?? null), () => cpNameIndex(items, columns))
export function cpReportFor(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profiles: AzureConnectionProfileSummary[], month: string, timeZone?: string, days?: DayRange) {
  const stream = defaultStreams.find((entry) => entry.rule === 'cp')!
  const tree = profileForStream(stream, profiles)
  if (!tree) return undefined
  const others = profilesForStream(stream, profiles).filter((profile) => profile.id !== tree.id)
  const releaseConnections = profiles.filter((profile) => profile.role === 'release-source').length
  const source = viewSource(state, tree.id, tree.role, tree.query, releaseConnections)
  // Names: the other CP connection whose rows carry Content (the CP_Releases query), else one with a Release field.
  const candidates = others.flatMap((profile) => { const found = viewSource(state, profile.id, profile.role, profile.query, releaseConnections); return found && found !== source ? [{ profile, found, field: fieldReader('columns' in found ? found.columns : undefined) }] : [] })
  const withField = (name: string) => candidates.map((entry) => ({ ...entry, count: entry.found.items.filter((item) => entry.field(item, name)).length })).filter((entry) => entry.count > 0).sort((a, b) => b.count - a.count)[0]
  const chosen = withField('Content') ?? withField('Release')
  const enrichment = chosen?.found, enrichmentName = chosen ? chosen.profile.viewName || chosen.profile.reason : undefined
  const report = cpMonthReport(cpTree(source?.items ?? [], source && 'columns' in source ? source.columns : undefined, timeZone), month, enrichment ? cpNames(enrichment.items, 'columns' in enrichment ? enrichment.columns : undefined) : undefined, undefined, days)
  // enrichmentId (CON-154): the connection the names are read from, for its role in Stream mapping.
  return { profile: tree, source, enrichment, enrichmentName, enrichmentId: chosen?.profile.id, report }
}
function cpStream(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profiles: AzureConnectionProfileSummary[], month: string, timeZone?: string, days?: DayRange): ReleaseStream {
  const found = cpReportFor(state, profiles, month, timeZone, days)!
  const { report } = found
  const label = (row: (typeof report.rows)[number]) => row.name.displayLabel
  return {
    id: found.profile.id, name: 'CP', fetchedAt: found.source?.fetchedAt ?? '',
    releases: report.rows.filter((row) => row.completed).map((row) => withDetail({ name: label(row), release: '', documents: row.signedDocuments, ...(row.releaseNotesDate ? { approvalDate: row.releaseNotesDate } : {}) }, { id: row.container.id, url: row.container.url })),
    documents: report.signedDocuments,
    titles: report.rows.map((row) => ({ id: row.container.id, title: label(row), url: row.container.url, release: `${row.completed ? 'Completed · ' : ''}${row.signedDocuments} QA/QE-signed document${row.signedDocuments === 1 ? '' : 's'}`, ...(row.signatures[0] ? { approvalDate: row.signatures.map((entry) => entry.date).sort()[0] } : {}) })),
    supported: report.supported, supportedEntries: report.rows.map((row) => withDetail({ key: String(row.container.id), label: label(row) }, { id: row.container.id, url: row.container.url, documents: row.signedDocuments })),
    counted: report.rows.map((row) => ({ key: String(row.container.id), label: label(row), completed: Boolean(row.completed), ids: [row.container.id] })),
  }
}

// TVL-19…TVL-22: Tool Validations from its two queries (toolQueries): Completed = the tools whose completion date
// (the chosen field, default Changed Date) is in the month; Supported = the tools with a qualifying Quality signature
// in the month on a document whose Parent is the tool (CP's logic). Undefined with one query.
// The index is read once per fetched data set and settings (KB-27).
const toolIndexCache = new WeakMap<object, WeakMap<object, Map<string, ReturnType<typeof toolQueryIndex>>>>()
const noDocuments: AzureWorkItem[] = []
export function toolReportFor(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profiles: AzureConnectionProfileSummary[], month: string, timeZone?: string, days?: DayRange) {
  const stream = defaultStreams.find((entry) => entry.rule === 'tool')!
  const queries = toolQueries(stream, profiles)
  if (!queries.tools || !queries.documents) return undefined
  const releaseConnections = profiles.filter((profile) => profile.role === 'release-source').length
  const tools = viewSource(state, queries.tools.id, queries.tools.role, queries.tools.query, releaseConnections)
  const documents = viewSource(state, queries.documents.id, queries.documents.role, queries.documents.query, releaseConnections)
  const settings = normalizeReleaseSourceSettings(state.releaseSourceSettings).toolValidations
  const patterns = streamPatterns(state.releaseSourceSettings, stream.name)
  const toolItems = tools?.items ?? noDocuments, documentItems = documents?.items ?? noDocuments
  const toolColumns = tools && 'columns' in tools ? tools.columns : undefined, documentColumns = documents && 'columns' in documents ? documents.columns : undefined
  let byDocuments = toolIndexCache.get(toolItems)
  if (!byDocuments) { byDocuments = new WeakMap(); toolIndexCache.set(toolItems, byDocuments) }
  let byKey = byDocuments.get(documentItems)
  if (!byKey) { byKey = new Map(); byDocuments.set(documentItems, byKey) }
  const key = JSON.stringify([settings?.completionField ?? '', timeZone ?? '', patterns, toolColumns ?? null, documentColumns ?? null])
  let index = byKey.get(key)
  if (!index) { index = toolQueryIndex(toolItems, toolColumns, documentItems, documentColumns, { completionField: settings?.completionField, patterns, timeZone }); byKey.set(key, index) }
  return { tools: queries.tools, documents: queries.documents, how: queries.how, toolSource: tools, documentSource: documents, report: toolMonthReport(index, month, days) }
}
// TVL-36: Tool Validations in Pulse Check, the Monthly pack and the cumulative chart count the master list's tools by
// their Current Month Status (toolMonthStatus — the same rule as the Master list column and its count cards):
// Completed = the tools Completed, Supported = the tools Supported; the drill-down lists those tools (name and version,
// ID, status). `master`: the master list (default: this app's, toolMasterList()).
export function toolStream(found: Pick<NonNullable<ReturnType<typeof toolReportFor>>, 'tools' | 'toolSource' | 'report'>, name: string, master: readonly MasterTool[] | undefined = toolMasterList()): ReleaseStream {
  const { report } = found
  const status = toolMonthStatus(master, { report })
  const toolDetail = (row: (typeof status.listed)[number]): ReleaseDetail => ({ ...(row.id != null ? { id: row.id } : {}), ...(row.url ? { url: row.url } : {}), date: row.date, documents: row.documents, details: [{ text: statusText(row) }] })
  return {
    id: found.tools.id, name, fetchedAt: found.toolSource?.fetchedAt ?? '',
    releases: status.completed.map((row) => withDetail({ name: statusLabelOf(row), release: '', documents: row.documents, ...(row.date ? { approvalDate: row.date } : {}) }, toolDetail(row))),
    documents: report.signedDocuments,
    titles: status.listed.map((row) => ({ id: row.id ?? 0, title: statusLabelOf(row), url: row.url ?? '', release: [row.id != null ? `ID ${row.id}` : '', statusText(row)].filter(Boolean).join(' · '), ...(row.date ? { approvalDate: row.date } : {}) })),
    supported: status.supported.length, supportedEntries: status.supported.map((row) => withDetail({ key: `tool:${row.id ?? row.key}`, label: statusLabelOf(row) }, toolDetail(row))),
    completedKeys: status.completed.map((row) => `tool:${row.id ?? row.key}`),
  }
}

// Pulse Check: the default Azure streams in their order (DP, CP, IOCC, Content, Tool Validations), each from the
// connection named like it, also before it is fetched; a stream without a connection is listed as not set up.
// The streams of a month are worked out once per data set (KB-27): the store replaces its arrays on every change, so
// the same profiles, sources and month always give the same streams. Callers only read the result.
// days (QV-81, Pulse Check's Date range): only the days of the month in the range — every stream checks each piece of
// evidence by its own date before it makes its releases unique. A range that covers the whole month is the month
// itself (monthDays), the same cached streams. The days are part of the cache key.
const none = {}
const streamCache = new WeakMap<object, WeakMap<object, WeakMap<object, WeakMap<object, WeakMap<object, Map<string, ReleaseStream[]>>>>>>()
export function defaultStreamReleases(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profiles: AzureConnectionProfileSummary[], month: string, timeZone?: string, range?: DayRange): ReleaseStream[] {
  const days = monthDays(month, range)
  let bySources = streamCache.get(profiles)
  if (!bySources) { bySources = new WeakMap(); streamCache.set(profiles, bySources) }
  let byRelease = bySources.get(state.azureSources ?? none)
  if (!byRelease) { byRelease = new WeakMap(); bySources.set(state.azureSources ?? none, byRelease) }
  let bySettings = byRelease.get(state.releaseSource ?? none)
  if (!bySettings) { bySettings = new WeakMap(); byRelease.set(state.releaseSource ?? none, bySettings) }
  // QV-55: changed naming patterns (a new settings object) work the streams out again.
  let byExports = bySettings.get(state.releaseSourceSettings ?? none)
  if (!byExports) { byExports = new WeakMap(); bySettings.set(state.releaseSourceSettings ?? none, byExports) }
  // CMR-07: a newer S&S IT export works Content / Model Releases out again.
  const exports = (state as ModelState).windchillSources ?? none
  let byMonth = byExports.get(exports)
  if (!byMonth) { byMonth = new Map(); byExports.set(exports, byMonth) }
  // QV-60: my own naming patterns changing works the streams out again; STR-02: so does a custom stream added or changed.
  // TVL-36: so does the master list of Tool Validations.
  const key = `${month}\u0000${timeZone ?? ''}\u0000${myPatternsVersion()}\u0000${streamsVersion()}\u0000${toolMasterVersion()}${days ? `\u0000${days.from}\u0000${days.to}` : ''}`
  const cached = byMonth.get(key)
  if (cached) return cached
  const streams = computeStreams(state, profiles, month, timeZone, days)
  byMonth.set(key, streams)
  return streams
}
function computeStreams(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profiles: AzureConnectionProfileSummary[], month: string, timeZone?: string, days?: DayRange): ReleaseStream[] {
  const overrides = normalizeReleaseSourceSettings(state.releaseSourceSettings).countOverrides ?? {}
  return computeStreamsOnly(state, profiles, month, timeZone, days).map((stream) => {
    if (!(countStreams as readonly string[]).includes(stream.name)) return stream
    const noData = stream.notSetUp ? 'not set up' : !stream.fetchedAt ? 'not fetched yet' : ''
    if (!noData) return stream
    const entered = overrides[stream.name]?.[month]
    return { ...stream, noData, ...(entered ? { entered } : {}) }
  })
}
// QV-58: the Completed and Supported counts of a stream in a month — its data, else the counts an Admin entered.
// A Completed release as Pulse Check's quadrants and the Monthly pack list it: its label where it has one (QV-99, the IOCC
// tree: "Core Mobile 2.3.1"), else name and release with its type in brackets.
export const completedText = (entry: StreamRelease) => releaseDetailOf(entry)?.label ?? `${[entry.name, entry.release].filter(Boolean).join(' ')}${entry.type ? ` (${entry.type})` : ''}`
export const completedCount = (stream: Pick<ReleaseStream, 'releases' | 'entered' | 'noData'>) => stream.noData && stream.entered?.completed != null ? stream.entered.completed : stream.releases.length
export const supportedCount = (stream: Pick<ReleaseStream, 'supported' | 'entered' | 'noData'>) => stream.noData && stream.entered?.supported != null ? stream.entered.supported : stream.supported
function computeStreamsOnly(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profiles: AzureConnectionProfileSummary[], month: string, timeZone?: string, days?: DayRange): ReleaseStream[] {
  const releaseConnections = profiles.filter((profile) => profile.role === 'release-source').length
  // STR-02: the built-in streams, then the custom ones. A custom stream "Like DP" reads its releases with DP's path rule
  // only (DP's milestones and data sets are DP's own); "Like IOCC" counts Completed and Supported as IOCC does.
  return allStreams().filter((stream) => stream.source === 'azure').map((stream) => {
    const profile = profileForStream(stream, profiles)
    if (stream.rule === 'dp' && profile && !stream.custom) return { ...dpStream(state, profile, releaseConnections, month, timeZone, days), name: stream.name }
    if (stream.rule === 'iocc' && profile) { const tree = ioccTreeReportFor(state, profile, releaseConnections, month, timeZone, days, streamArea(stream), streamPatterns(state.releaseSourceSettings, stream.name)); if (tree) return ioccTreeStream(tree, stream.name) }
    if (stream.rule === 'iocc' && profile) return { ...ioccStream(state, profile, releaseConnections, month, timeZone, stream.name, streamArea(stream), days), name: stream.name }
    if (stream.rule === 'cp' && profile) return cpStream(state, profiles, month, timeZone, days)
    if (stream.rule === 'tool' && !stream.custom && profile) { const two = toolReportFor(state, profiles, month, timeZone, days); if (two) return toolStream(two, stream.name) }
    const found: ReleaseStream = profile ? { ...streamOf(state, profile, releaseConnections, month, timeZone, stream.rule, streamPatterns(state.releaseSourceSettings, stream.name), streamArea(stream), days), name: stream.name } : { id: `stream:${stream.name}`, name: stream.name, fetchedAt: '', releases: [], documents: 0, titles: [], notSetUp: true }
    // CMR-07: Content / Model Releases adds its Windchill releases (S&S IT export, folder filter) to every count.
    return stream.models && !stream.custom ? withModels(found, state, month, days) : found
  })
}

// only: the views to show, each even before it is fetched or when its paths carry no release; without it, every
// view whose documents carry releases.
export function releaseStreams(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profiles: AzureConnectionProfileSummary[], month: string, timeZone?: string, only?: string[]): ReleaseStream[] {
  const releaseConnections = profiles.filter((profile) => profile.role === 'release-source').length
  const streams: ReleaseStream[] = []
  for (const profile of profiles) {
    if (profile.role === 'time-tracking' || (only && !only.includes(profile.id))) continue
    const source = viewSource(state, profile.id, profile.role, profile.query, releaseConnections)
    if (!only && (!source || !source.items.some((item) => releaseOf(item)))) continue
    { const stream = streamOfProfile(profile); streams.push(streamOf(state, profile, releaseConnections, month, timeZone, stream?.rule, [], streamArea(stream))) }
  }
  return streams.sort((a, b) => a.name.localeCompare(b.name))
}

// Dashboard: releases and documents per stream and month over a period — the default streams in their order, each
// month counted as Pulse Check counts it (releases with documents approved, else changed, in the month; DP: Completed
// and Supported Releases from its query). Streams that are not set up are listed with no counts.
export interface StreamCounts { id: string; name: string; notSetUp: boolean; months: { month: string; releases: number; documents: number; supported?: number }[]; releases: number; documents: number; supported?: number }
export function streamCounts(state: Pick<AppState, 'azureSources' | 'releaseSource'> & Partial<Pick<AppState, 'releaseSourceSettings'>>, profiles: AzureConnectionProfileSummary[], months: string[], timeZone?: string): StreamCounts[] {
  const perMonth = months.map((month) => defaultStreamReleases(state, profiles, month, timeZone))
  return (perMonth[0] ?? defaultStreamReleases(state, profiles, months[0] ?? '', timeZone)).map((stream, index) => {
    const entries = months.map((month, at) => { const found = perMonth[at][index]; const supported = found ? supportedCount(found) : undefined; return { month, releases: found ? completedCount(found) : 0, documents: found?.documents ?? 0, ...(supported != null ? { supported } : {}) } })
    // DP: the period's Supported Releases are unique too — a release supported in two months counts once.
    // QV-58: months without data add the Supported count an Admin entered for them.
    const enteredSupported = perMonth.reduce((sum, streams) => { const found = streams[index]; return sum + (found?.noData && found.entered?.supported != null ? found.entered.supported : 0) }, 0)
    const hasSupported = stream.supported != null || perMonth.some((streams) => streams[index]?.entered?.supported != null)
    const supported = hasSupported ? { supported: new Set(perMonth.flatMap((streams) => streams[index]?.supportedEntries?.map((entry) => entry.key) ?? [])).size + enteredSupported } : {}
    return { id: stream.id, name: stream.name, notSetUp: Boolean(stream.notSetUp), months: entries, releases: entries.reduce((sum, entry) => sum + entry.releases, 0), documents: entries.reduce((sum, entry) => sum + entry.documents, 0), ...supported }
  })
}
