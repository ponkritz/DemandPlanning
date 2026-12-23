import type { AppState, AzureWorkItem } from './domain'
import { closedOn } from './pulseCheck.ts'
import { approvalMonthOf } from './releaseQuery.ts'
import { inDays, type DayRange } from './businessTime.ts'
import { defaultStreamReleases, withDetail, type ReleaseStream, type StreamDocument, type StreamRelease } from './releaseOverview.ts'
import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import { defaultStreams, labelOf, windchillOptionsForView, windchillStreamExports } from './streams.ts'
import { cachedWindchillReleases } from './windchillReleases.ts'
import { ienPulseSetting, type IenSource } from './releaseSettings.ts'
import type { WindchillInput } from './cumulativeReleases.ts'

// STR-32…STR-35: Pulse Check's IEN (Capabilities) — the built-in stream ECP — counted from its Windchill exports (the
// default, as before), from the Features under QMS-0025 Epics the Tool Owner chose, or from both. Everything Pulse Check
// counts takes the result through two inputs only, so it is one count everywhere (STR-34):
// - withIenStream: the streams of a month (defaultStreamReleases) with one more stream "ECP" whose releases are the
//   Features closed in the month (the Month tabs, the period table, the Counted releases rows, the cumulative and YoY
//   charts, the period chart and the workbook all read the streams of each month);
// - pulseWindchill: the Windchill data with IEN's own exports left out (skip) when IEN counts from Epics only.
// Pure and cached by input (the Counted releases table compares each month's list by identity); no request, no write
// (tests/ien-epics.test.mjs).

export const ienStreamDef = () => defaultStreams.find((stream) => stream.source === 'windchill' && stream.project)!
export const ienSourceLabel: Record<IenSource, string> = { windchill: 'Windchill exports', epics: 'Epics', both: 'Epics and Windchill' }
export const ienSources: IenSource[] = ['windchill', 'epics', 'both']
export const ienStreamId = 'ien-epics'
export const ienRowSource = 'QMS-0025 board · Features under the chosen Epics'

// What Pulse Check needs: the setting, the board's work items, the Windchill data (for the match of 'both') and when the
// board was fetched. Made once per change of these (useMemo), so that the caches below hold.
export interface IenInput { source: IenSource; epics: number[]; items: AzureWorkItem[]; windchill?: WindchillInput; fetchedAt?: string }

// STR-35: the project number a text starts with — "PJ-1234", "pj_1234" and "PJ 1234" are PJ-1234; else its first word
// when that holds a digit ("123456"), in capitals — as the IEN Windchill export names its projects (CON-83: the
// folder "<project number> <project name>"). No number: undefined (never matched).
export function projectNumber(text: string | undefined): string | undefined {
  const clean = (text ?? '').trim()
  const pj = /^PJ[-_ ]?(\d+)(?!\d)/i.exec(clean)
  if (pj) return `PJ-${pj[1]}`
  const first = (clean.split(/\s+/)[0] ?? '').replace(/[\s_:.-]+$/, '')
  return /\d/.test(first) ? first.toUpperCase() : undefined
}

// STR-33: the Features under the chosen Epics — product owner, 21 Dec 2026: "All features under the mapped epics should be
// counted": a Feature counts when any Epic above it, at any depth (through child Epics), is a chosen Epic; `epic` is the
// nearest chosen one (shown on its row). Removed Features are left out; a loop in the parents ends the walk. By ID.
export interface IenFeature { feature: AzureWorkItem; epic: AzureWorkItem; number?: string }
const featureCache = new WeakMap<readonly AzureWorkItem[], Map<string, IenFeature[]>>()
export function ienFeatures(items: readonly AzureWorkItem[], epics: readonly number[]): IenFeature[] {
  let byKey = featureCache.get(items)
  if (!byKey) { byKey = new Map(); featureCache.set(items, byKey) }
  const key = epics.join(',')
  const known = byKey.get(key)
  if (known) return known
  const chosen = new Set(epics), byId = new Map(items.map((item) => [item.id, item]))
  const epicOf = (item: AzureWorkItem) => { const seen = new Set([item.id]); let current = item.parentId == null ? undefined : byId.get(item.parentId); while (current && !seen.has(current.id)) { if (current.workItemType === 'Epic' && chosen.has(current.id)) return current; seen.add(current.id); current = current.parentId == null ? undefined : byId.get(current.parentId) } return undefined }
  const found: IenFeature[] = []
  for (const item of items) {
    if (item.workItemType !== 'Feature' || item.state.trim().toLowerCase() === 'removed') continue
    const epic = epicOf(item)
    if (epic) found.push({ feature: item, epic, number: projectNumber(item.title) })
  }
  found.sort((a, b) => a.feature.id - b.feature.id)
  byKey.set(key, found)
  return found
}

// STR-35: the project numbers of every release of IEN's own Windchill exports (the built-in stream's, never a custom
// stream "Like ECP"), whatever month their documents are dated in.
export function ienWindchillNumbers(windchill: WindchillInput | undefined): Set<string> {
  const numbers = new Set<string>()
  if (!windchill) return numbers
  const own = ienStreamDef()
  for (const { stream, view } of windchillStreamExports(windchill.views)) {
    if (stream !== own || !view) continue
    const source = windchill.sources.find((entry) => entry.viewId === view.id)
    if (!source) continue
    for (const release of cachedWindchillReleases(source.rows, source.columns.length ? source.columns : view.columns, windchillOptionsForView(view)).releases) { const number = projectNumber(release.release); if (number) numbers.add(number) }
  }
  return numbers
}

// STR-33, STR-35: the Features of a month — Closed Date in the month (closedOn: a finished Feature without one by its State
// Change Date, Resolved Date or history; the month in the same time zone as Work closed and opened), and in a Date
// range on one of its days (the UTC day). With 'both', a Feature whose project number is that of a release of IEN's
// Windchill exports is that release: it is listed as matched and not counted from the Epics (the Windchill release
// counts, by its own documents' dates).
export interface IenMonthFeature extends IenFeature { closed: string }
export function ienMonth(input: IenInput, month: string, days?: DayRange): { counted: IenMonthFeature[]; matched: IenMonthFeature[] } {
  const counted: IenMonthFeature[] = [], matched: IenMonthFeature[] = []
  if (input.source === 'windchill') return { counted, matched }
  const numbers = input.source === 'both' ? ienWindchillNumbers(input.windchill) : new Set<string>()
  for (const entry of ienFeatures(input.items, input.epics)) {
    const closed = closedOn(entry.feature)
    if (!closed || approvalMonthOf(closed) !== month || !inDays(closed, days)) continue
    ;(entry.number && numbers.has(entry.number) ? matched : counted).push({ ...entry, closed })
  }
  return { counted, matched }
}

const httpsOnly = (url: string | undefined) => url && /^https:\/\//i.test(url) ? url : ''
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

// STR-33: IEN's stream of a month from the Epics — each Feature one Completed release ("#id title", so two Features with
// the same title stay two), carrying its ID, link, State, Closed Date and Epic for the Counted releases rows; no
// documents and no Supported releases.
export function ienEpicStream(input: IenInput, month: string, days?: DayRange): ReleaseStream {
  const { counted, matched } = ienMonth(input, month, days)
  const releases = counted.map(({ feature, epic, closed }) => withDetail<StreamRelease>({ name: `#${feature.id} ${feature.title}`.trim(), release: '', documents: 0, approvalDate: closed }, { id: feature.id, url: feature.url, state: feature.state, date: closed, noDocuments: true, details: [{ text: `Epic #${epic.id} ${epic.title}` }], source: ienRowSource, fetchedAt: feature.syncedAt || input.fetchedAt || '' }))
  const titles: StreamDocument[] = counted.map(({ feature, epic, closed }) => ({ id: feature.id, title: `#${feature.id} ${feature.title}`, url: httpsOnly(feature.url), release: `Epic #${epic.id}`, approvalDate: closed }))
  const about = `Counted from Epics: ${plural(counted.length, 'Feature')} closed in the month${matched.length ? `; ${plural(matched.length, 'Feature')} with the project number of a Windchill release counted there (${matched.map(({ feature }) => `#${feature.id}`).join(', ')})` : ''}. Supported: —`
  return { id: ienStreamId, name: ienStreamDef().name, fetchedAt: input.fetchedAt ?? '', releases, documents: 0, titles, about }
}

// STR-34: the streams of a month with IEN's stream from the Epics after them (unchanged with the Windchill exports). The
// same list for the same input, streams, month and days.
const streamCache = new WeakMap<IenInput, WeakMap<ReleaseStream[], Map<string, ReleaseStream[]>>>()
export function withIenStream(streams: ReleaseStream[], input: IenInput | undefined, month: string, days?: DayRange): ReleaseStream[] {
  if (!input || input.source === 'windchill') return streams
  let byStreams = streamCache.get(input)
  if (!byStreams) { byStreams = new WeakMap(); streamCache.set(input, byStreams) }
  let byMonth = byStreams.get(streams)
  if (!byMonth) { byMonth = new Map(); byStreams.set(streams, byMonth) }
  const key = `${month}|${days?.from ?? ''}|${days?.to ?? ''}`
  let found = byMonth.get(key)
  if (!found) { found = [...streams.filter((stream) => stream.id !== ienStreamId), ienEpicStream(input, month, days)]; byMonth.set(key, found) }
  return found
}

// STR-34: the Windchill data Pulse Check reads — without IEN's exports when IEN counts from Epics only.
const skipIen: readonly string[] = [ienStreamDef().name]
export function pulseWindchill<T extends WindchillInput>(windchill: T, source: IenSource): T {
  return source === 'epics' ? { ...windchill, skip: skipIen } : windchill
}

// STR-37: the one IEN count of every page that counts releases as Pulse Check does — Pulse Check, My dashboard's release
// sources, the Monthly pack and PI Review (its Releases slides and its Summary / Insights release sources). From the Tool
// Owner's setting, the fetched board's work items and the Windchill exports: the IEN input (ien) and the Windchill data
// those pages read (windchill: IEN's exports left out with Epics only). Cached by the items, the Windchill views and
// sources and the setting, so a page that calls it on every render gets the same objects (the caches below key on them).
type IenState = Partial<Pick<AppState, 'releaseSourceSettings' | 'azureBacklogScope'>>
const noWindchill: WindchillInput = { views: [], sources: [] }
const noItems: AzureWorkItem[] = []
const countingCache = new WeakMap<readonly AzureWorkItem[], WeakMap<object, WeakMap<object, Map<string, { ien: IenInput; windchill: WindchillInput }>>>>()
export function ienCounting<W extends WindchillInput>(state: IenState, items: readonly AzureWorkItem[] | undefined, windchill: W | undefined): { ien: IenInput; windchill: W } {
  const { source, epics } = ienPulseSetting(state.releaseSourceSettings)
  const list = items ?? noItems, wc = (windchill ?? noWindchill) as W, fetchedAt = state.azureBacklogScope?.fetchedAt
  let byViews = countingCache.get(list)
  if (!byViews) { byViews = new WeakMap(); countingCache.set(list, byViews) }
  let bySources = byViews.get(wc.views)
  if (!bySources) { bySources = new WeakMap(); byViews.set(wc.views, bySources) }
  let byKey = bySources.get(wc.sources)
  if (!byKey) { byKey = new Map(); bySources.set(wc.sources, byKey) }
  const key = `${source}|${epics.join(',')}|${fetchedAt ?? ''}|${wc.skip?.join(',') ?? ''}`
  let found = byKey.get(key)
  if (!found) { found = { ien: { source, epics, items: list as AzureWorkItem[], windchill: wc, fetchedAt }, windchill: pulseWindchill(wc, source) }; byKey.set(key, found) }
  return found as { ien: IenInput; windchill: W }
}
// STR-37: a month's streams (or a Date range's days of it) with IEN from its source — every page's streamsOf.
export function ienStreamsOf(state: Pick<AppState, 'azureSources' | 'releaseSource'> & IenState, profiles: AzureConnectionProfileSummary[], ien: IenInput): (month: string, days?: DayRange) => ReleaseStream[] {
  return (month, days) => withIenStream(defaultStreamReleases(state, profiles, month, undefined, days), ien, month, days)
}
// STR-37: the release input of My dashboard's and PI Review's sources (dashboardSources SourceInput.releases) with IEN
// from its source: streamsOf and windchill from the same count.
export function countingReleases<R extends { state: Pick<AppState, 'azureSources' | 'releaseSource'> & IenState; profiles: AzureConnectionProfileSummary[]; windchill?: WindchillInput }>(releases: R, items: readonly AzureWorkItem[] | undefined): R & { streamsOf: (month: string, days?: DayRange) => ReleaseStream[] } {
  const { ien, windchill } = ienCounting(releases.state, items, releases.windchill)
  return { ...releases, ...(releases.windchill ? { windchill } : {}), streamsOf: ienStreamsOf(releases.state, releases.profiles, ien) }
}

// STR-36: the sentence of Pulse Check's ⓘ and of Stream mapping that says where IEN counts from.
export function epicsText(epics: readonly number[], items: readonly AzureWorkItem[] = []) {
  return epics.map((id) => { const epic = items.find((item) => item.id === id && item.workItemType === 'Epic'); return epic ? `#${id} ${epic.title}` : `#${id}` }).join(', ')
}
export function ienSourceNote(input: Pick<IenInput, 'source' | 'epics'> & { items?: readonly AzureWorkItem[] }): string {
  const label = labelOf(ienStreamDef())
  if (input.source === 'windchill') return `${label} counts from its Windchill exports: one release per project folder with a document dated in the month (Admin → Streams → Stream mapping → ${label} · Pulse Check source).`
  const features = `each Feature under ${epicsText(input.epics, input.items)} is one release, Completed in the month of its Closed Date (a finished Feature without one: its State Change Date, Resolved Date or history); a Feature is never a Supported release (Supported: —)`
  return input.source === 'epics'
    ? `${label} counts from Epics: ${features}. Its Windchill exports are not counted on Pulse Check (nor on My dashboard, in the Monthly pack or in PI Review).`
    : `${label} counts from Epics and its Windchill exports: ${features}; the Windchill releases count as before. A Feature whose title starts with the project number of a release of the ${label} Windchill exports (“PJ-1234 …”) is that release: it counts once, as the Windchill release. Without a project number in the title both count.`
}

// STR-32: the help of each choice in the editor, and the summary of the Stream mapping row.
export const ienSourceHelp: Record<IenSource, string> = {
  windchill: 'Its Windchill exports, as before: one release per project folder with a document dated in the month.',
  epics: 'The Features under the chosen Epics: each Feature is one release, Completed in the month of its Closed Date. Its Windchill exports are not counted on Pulse Check, My dashboard, the Monthly pack or PI Review.',
  both: 'The Features under the chosen Epics and the Windchill exports. A Feature whose title starts with the project number of a Windchill release (“PJ-1234 …”) counts once, as the Windchill release.',
}

export function ienSourceSummary(settings: unknown, items: readonly AzureWorkItem[] = []) {
  const { source, epics } = ienPulseSetting(settings)
  return source === 'windchill' ? `${ienSourceLabel.windchill} (default)` : `${ienSourceLabel[source]} · ${epics.length} Epic${epics.length === 1 ? '' : 's'}: ${epicsText(epics, items)}`
}

