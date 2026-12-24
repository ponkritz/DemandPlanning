

import { normalizeBulkEpics, type BulkStream } from './bulkEpics.ts'
import { normalizeDpBulkDates, type DpBulkDates } from './dpBulkDateSettings.ts'
import { normalizeDpMilestoneSprints, type DpMilestoneSprintSettings } from './dpMilestoneSprintSettings.ts'
import { myPatternsFor } from './myNamingPatterns.ts'
import { normalizeNamingPatterns, patternsFor, type NamingPattern, type NamingPatterns } from './namingPatterns.ts'
import type { AppState, AzureWorkItem } from './domain'




import { labelOf, modelStream, sitStream } from './streams.ts'


// NFR-08: split from releaseSource.ts (which re-exports it) so that the first script does not carry the release register.

// Read-only release source: a second Azure project (e.g. DHP.Vault) queried with a saved WIQL query.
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
export interface ReleaseSourceSettings { approvalDateField?: string; matchThreshold?: number; namingPatterns?: NamingPatterns; featureEpics?: Record<string, number[]>; countOverrides?: Record<string, Record<string, EnteredCounts>>; bulkEpics?: Partial<Record<BulkStream, number>>; dpBulkDates?: Partial<DpBulkDates>; dpBulkDatesByStream?: Record<string, Partial<DpBulkDates>>; dpMilestoneSprintsByStream?: Record<string, DpMilestoneSprintSettings>; dpMilestoneSprints?: DpMilestoneSprintSettings; toolValidations?: ToolValidationsSettings; modelReleases?: ModelReleaseSettings; ienPulse?: IenPulseSettings; streamSources?: Record<string, StreamSourceRef[]> }
export const defaultReleaseSourceSettings: ReleaseSourceSettings = {}
export interface ReleaseSourceSnapshot { organization: string; project: string; query: string; fetchedAt: string; items: AzureWorkItem[]; columns?: { ref: string; name: string }[]; orderBy?: { ref: string; desc: boolean }[] }
// origin, folder, windchillDocuments (CMR-05, CMR-06): a Windchill release of Content / Model Releases — its group
// folder (the Group column) and its documents (name and date as the export writes them); no Azure DevOps items.
export interface ReleaseEntry { key: string; group?: string; match?: { feature: AzureWorkItem; score: number }; name: string; release: string; documents: number; items: AzureWorkItem[]; tracked: boolean; trackedBy: AzureWorkItem[]; features: AzureWorkItem[]; planned: number; booked: number; hourTasks: number; approvalDate?: string; approvalMonth?: string; origin?: 'windchill'; folder?: string; windchillDocuments?: { name: string; date: string }[] }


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
  // STR-28: the same two settings of each copy of Digital Platform, by the copy's name (Digital Platform's own stay above).
  const dpBulkDatesByStream = byStream((input as Record<string, unknown>).dpBulkDatesByStream, normalizeDpBulkDates)
  const dpMilestoneSprintsByStream = byStream((input as Record<string, unknown>).dpMilestoneSprintsByStream, normalizeDpMilestoneSprints)
  const toolValidations = normalizeToolValidationsSettings((input as Record<string, unknown>).toolValidations)
  const modelReleases = normalizeModelReleaseSettings((input as Record<string, unknown>).modelReleases)
  const ienPulse = normalizeIenPulseSettings((input as Record<string, unknown>).ienPulse)
  const streamSources = normalizeStreamSources((input as Record<string, unknown>).streamSources)
  return { ...(approvalDateField ? { approvalDateField } : {}), ...(Number.isInteger(threshold) && threshold >= 1 && threshold <= 100 ? { matchThreshold: threshold } : {}), ...(namingPatterns ? { namingPatterns } : {}), ...(featureEpics ? { featureEpics } : {}), ...(countOverrides ? { countOverrides } : {}), ...(bulkEpics ? { bulkEpics } : {}), ...(dpBulkDates ? { dpBulkDates } : {}), ...(dpMilestoneSprints ? { dpMilestoneSprints } : {}), ...(toolValidations ? { toolValidations } : {}), ...(modelReleases ? { modelReleases } : {}), ...(dpBulkDatesByStream ? { dpBulkDatesByStream } : {}), ...(dpMilestoneSprintsByStream ? { dpMilestoneSprintsByStream } : {}), ...(ienPulse ? { ienPulse } : {}), ...(streamSources ? { streamSources } : {}) }
}
// STR-28: a map of a stream's name (2 to 40 characters, never a prototype key) to its normalized setting.
const notStreamKeys = new Set(['__proto__', 'constructor', 'prototype'])
function byStream<T>(value: unknown, normalize: (entry: unknown) => T | undefined): Record<string, T> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const result: Record<string, T> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const name = key.trim()
    if (name.length < 2 || name.length > 40 || notStreamKeys.has(name) || name.toUpperCase() === 'DP') continue
    const normalized = normalize(entry)
    if (normalized !== undefined) result[name] = normalized
  }
  return Object.keys(result).length ? result : undefined
}
// STR-28: Digital Platform's bulk creation dates and milestone Sprints, or a copy's own ('DP' = Digital Platform's).
export function dpBulkDatesSaved(settings: ReleaseSourceSettings, stream = 'DP') { return stream === 'DP' ? settings.dpBulkDates : settings.dpBulkDatesByStream?.[stream] }
export function dpMilestoneSprintsSaved(settings: ReleaseSourceSettings, stream = 'DP') { return stream === 'DP' ? settings.dpMilestoneSprints : settings.dpMilestoneSprintsByStream?.[stream] }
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
// STR-32: where Pulse Check counts IEN (Capabilities, the built-in stream ECP) from — its Windchill exports (the default,
// nothing stored), the Features under chosen QMS-0025 Epics ('epics'), or both ('both'). Set by the Tool Owner in Stream
// mapping and saved to Git with the other release source settings. Read strictly (the setting comes from Git, SM-832):
// another source, an ID that is not a whole number above 0, more than 100 Epics and unknown keys are dropped; 'epics' or
// 'both' without an Epic is not kept (IEN counts from its Windchill exports).
export type IenSource = 'windchill' | 'epics' | 'both'
export interface IenPulseSettings { source: 'epics' | 'both'; epics: number[] }
export const ienEpicLimit = 100
export function normalizeIenPulseSettings(value: unknown): IenPulseSettings | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  const source = raw.source === 'epics' || raw.source === 'both' ? raw.source : undefined
  const epics = Array.isArray(raw.epics) ? [...new Set(raw.epics.filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0))].slice(0, ienEpicLimit) : []
  return source && epics.length ? { source, epics } : undefined
}
// The setting in force: the source and its Epics ([] with the Windchill exports).
export function ienPulseSetting(settings: unknown): { source: IenSource; epics: number[] } {
  const found = normalizeReleaseSourceSettings(settings).ienPulse
  return found ? { source: found.source, epics: found.epics } : { source: 'windchill', epics: [] }
}
// STR-32: a change by the Tool Owner, audited like the other release source settings (and saved to Git with them).
export function withIenPulseSettings(state: AppState, next: { source: IenSource; epics: number[] }, detail: string): AppState {
  const current = normalizeReleaseSourceSettings(state.releaseSourceSettings)
  const clean = next.source === 'windchill' ? undefined : normalizeIenPulseSettings(next)
  const { ienPulse: _dropped, ...rest } = current
  state.releaseSourceSettings = clean ? { ...rest, ienPulse: clean } : rest
  state.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings', entityId: 'ien-pulse', detail })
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

// STR-42…STR-44: the further sources of a stream (Admin → Streams → Stream mapping → ⋯ → Further sources…), set by the
// Tool Owner and saved to Git with the other release source settings. The stream's own mapping (the connection or export
// named like it, CMR-03's model releases for Content / Model Releases) stays its first source and is never stored here,
// so a setup without an entry counts exactly as before. Each further source is an Azure DevOps connection (by its view
// name or name, read with the release rule chosen for it) or a Windchill export (by its name, read as its own setup
// reads it). Read strictly (the setting comes from Git, SM-845): a stream key of 1 to 40 characters that is not a
// prototype key; at most streamSourceLimits.perStream sources per stream and streamSourceLimits.streams streams; a kind
// other than azure / windchill / upload, a rule other than streamSourceRules, a name that is not text, empty or over 120
// characters (control characters dropped), a source named twice (kind and name, letter case ignored) and unknown keys
// are dropped; a stream left without a source is not kept.
export type StreamSourceRule = 'path' | 'title' | 'dp' | 'iocc'
export const streamSourceRules: [StreamSourceRule, string][] = [
  ['path', '“Release x.y.z” path segment'],
  ['title', 'One release per document, named by its Title (like Content)'],
  ['dp', 'Name from the Area Path, number from the Iteration Path (Digital Platform’s path rule)'],
  ['iocc', 'Name from the Title, grouped by the Area Path (Interoperability’s path rule)'],
]
// upload (STR-45): a file uploaded by hand through the existing Release Details → Import Windchill export (a CSV file,
// kept with the query "file:<file name>"), by its export name — only that imported file counts, never data fetched from
// Windchill under the same name.
export interface StreamSourceRef { kind: 'azure' | 'windchill' | 'upload'; name: string; rule?: StreamSourceRule }
export const streamSourceKinds: [StreamSourceRef['kind'], string][] = [['azure', 'Azure DevOps'], ['windchill', 'Windchill'], ['upload', 'Manual upload']]
export const streamSourceLimits = { perStream: 10, streams: 60, name: 120 }
const sourceKeyBlocked = new Set(['__proto__', 'constructor', 'prototype'])
export function normalizeStreamSourceRef(value: unknown): StreamSourceRef | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  if (raw.kind !== 'azure' && raw.kind !== 'windchill' && raw.kind !== 'upload') return undefined
  // eslint-disable-next-line no-control-regex
  const name = typeof raw.name === 'string' ? raw.name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim() : ''
  if (!name || name.length > streamSourceLimits.name) return undefined
  const rule = raw.kind === 'azure' && streamSourceRules.some(([value]) => value === raw.rule) ? raw.rule as StreamSourceRule : undefined
  return { kind: raw.kind, name, ...(rule && rule !== 'path' ? { rule } : {}) }
}
export function normalizeStreamSourceList(value: unknown): StreamSourceRef[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>(), list: StreamSourceRef[] = []
  for (const entry of value) {
    const ref = normalizeStreamSourceRef(entry)
    if (!ref) continue
    const key = `${ref.kind}\u0000${ref.name.toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key); list.push(ref)
    if (list.length >= streamSourceLimits.perStream) break
  }
  return list
}
export function normalizeStreamSources(value: unknown): Record<string, StreamSourceRef[]> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const result: Record<string, StreamSourceRef[]> = {}
  let count = 0
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const name = key.trim()
    if (!name || name.length > 40 || sourceKeyBlocked.has(name)) continue
    const list = normalizeStreamSourceList(entry)
    if (!list.length) continue
    result[name] = list
    if (++count >= streamSourceLimits.streams) break
  }
  return count ? result : undefined
}
// The further sources of one stream by its stored key (letter case ignored), [] without any.
export function streamSourcesOf(settings: unknown, stream: string): StreamSourceRef[] {
  const all = normalizeReleaseSourceSettings(settings).streamSources ?? {}
  const key = Object.keys(all).find((entry) => entry.toLowerCase() === stream.toLowerCase())
  return key ? all[key] : []
}
// STR-42: a change by the Tool Owner, audited like the other release source settings (and saved to Git with them).
export function withStreamSourceSettings(state: AppState, stream: string, next: StreamSourceRef[], detail: string): AppState {
  const current = normalizeReleaseSourceSettings(state.releaseSourceSettings)
  const others = Object.fromEntries(Object.entries(current.streamSources ?? {}).filter(([key]) => key.toLowerCase() !== stream.toLowerCase()))
  const list = normalizeStreamSourceList(next)
  const all = normalizeStreamSources(list.length ? { ...others, [stream]: list } : others)
  const { streamSources: _dropped, ...rest } = current
  state.releaseSourceSettings = all ? { ...rest, streamSources: all } : rest
  state.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings', entityId: `stream-sources:${stream}`, detail })
  return state
}
export const streamSourceText = (ref: StreamSourceRef) => ref.kind === 'azure' ? `Azure DevOps connection “${ref.name}” · ${(streamSourceRules.find(([value]) => value === (ref.rule ?? 'path')) ?? streamSourceRules[0])[1]}` : ref.kind === 'upload' ? `Manual upload “${ref.name}” (Import Windchill export, CSV)` : `Windchill export “${ref.name}”`
