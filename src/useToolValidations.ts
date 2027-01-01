import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { recordJob } from './backgroundJobs'
import { outcomeText } from './gitSaveQueue'
import { columnsReason, emptyFile, listReason, streamSourceId, toolValidationsFile } from './toolValidationsBasics'
import type { Refused, ToolListConnection, ToolValidationsFile } from './toolValidations'
import { loadModule, useModule } from './useModule'
import type { AzureWorkItem } from './domain'
import type { NamingPattern } from './namingPatterns'
import type { GitStorage } from './useGitStorage'
import type { Viewer } from './menuLayout'
import type { Dataset } from './dashboardPages'
import type { DataModeStore } from './useDataMode'
import type { MenuLayoutStore } from './useMenuLayout'
import type { OnDemandStore } from './useOnDemand'
import type { PersonalViewsStore } from './usePersonalViews'
import type { DashboardAzure, DashboardHours } from './pages/CustomDashboardPage'

// TVL-02: the Tool Validations master list from Git (tool-validations.json), read when Git storage is connected; the last
// good file read is kept in this browser so the list is shown while Git cannot be reached. A file that cannot be read
// as a whole keeps the list in use, with the reason. Saved queued and merged (GIT-17) by the Tool Owner and the list's
// co-owners (TVL-11); the results go to Background jobs (UI-STANDARDS §8).
// TVL-04: the tools of the Tool Validations query are appended whenever its data is fetched — shown at once to everyone
// (worked out here from the data fetched), and saved to Git by the app of someone who may edit the list.
// NFR-08: the reader, the writer and the merge load with toolValidations.ts at the first use (an empty list until then).
// NFR-08: toolSources.ts (readSource) imports toolValidations.ts' readers, so it loads with it, never with the first script.
const core = () => Promise.all([import('./toolValidations'), import('./toolSources')]).then(([tv, sources]) => ({ ...tv, readSource: sources.readSource }))
const cacheKey = 'demand-planning-tool-validations-v1'
type Core = Awaited<ReturnType<typeof core>>
// One copy per Git repository, branch and folder, so the list of another one is never shown.
function cached(tv: Core, scope: string): { file: ToolValidationsFile; refused: Refused[] } { try { return tv.parseToolValidations(localStorage.getItem(`${cacheKey}:${scope}`)) } catch { return { file: emptyFile(), refused: [] } } }
function remember(scope: string, text: string | null) { try { localStorage.removeItem(cacheKey); if (text) localStorage.setItem(`${cacheKey}:${scope}`, text); else localStorage.removeItem(`${cacheKey}:${scope}`) } catch { /* this visit only */ } }

// completionField: the completion date of the Tools query (TVL-20, releaseSourceSettings.toolValidations), the
// validation date of its tools unless the mapping names another (TVL-29).
// TVL-55: connection — the Tool List connection the items were read from; profiles — the connections set up here (the
// name of the remembered one).
export interface StreamData { items?: AzureWorkItem[]; fetchedAt?: string; patterns: NamingPattern[]; completionField?: string; connection?: ToolListConnection; profiles?: readonly { id: string; viewName?: string; reason: string }[] }
// blocked: why nothing can be saved here at all (Git not connected or read-only, the sample, View as); '' otherwise.
export interface ToolWriter { viewer: Pick<Viewer, 'email' | 'readOnly' | 'manager'>; blocked: string; by: string }
export function useToolValidations(git: GitStorage, stream: StreamData, writer: ToolWriter, sources: SourceData) {
  const scope = git.accessScope
  const { readToolValidations } = git
  const tv = useModule(core)
  const [state, setState] = useState<{ scope: string; file: ToolValidationsFile; refused: Refused[]; error: string; loaded: boolean; cache: boolean }>(() => ({ scope: '', file: emptyFile(), refused: [], error: '', loaded: false, cache: false }))
  // The copy kept in this browser applies once the reader is loaded, until the file is read.
  useEffect(() => { if (tv && scope) void Promise.resolve().then(() => setState((current) => current.scope === scope && (current.cache || current.loaded) ? current : { scope, error: '', loaded: false, ...cached(tv, scope), cache: true })) }, [tv, scope])
  const reads = useRef(0)
  const load = useCallback(async () => {
    if (!scope) return
    // Only the read started last counts: an older one that ends later is not shown.
    const turn = ++reads.current
    try {
      const [read, tvCore] = await Promise.all([readToolValidations(), loadModule(core)])
      const parsed = tvCore.parseToolValidations(read.text)
      if (turn !== reads.current) return
      remember(scope, read.text)
      setState({ scope, file: parsed.file, refused: parsed.refused, error: '', loaded: true, cache: true })
    } catch (failure) { if (turn === reads.current) setState((current) => ({ ...current, scope, loaded: true, error: failure instanceof Error ? failure.message : String(failure) })) }
  }, [scope, readToolValidations])
  const gitLoading = git.status === 'loading'
  useEffect(() => { if (scope && !gitLoading) void Promise.resolve().then(load) }, [scope, gitLoading, load])
  const fresh = state.scope === scope && Boolean(scope)
  const loaded = fresh && state.loaded && !state.error

  // A change saved to Git: shown at once, then the version written (merged with a save by someone else meanwhile).
  const save = useCallback(async (next: ToolValidationsFile, message: string, label: string) => {
    const { parseToolValidations, serializeToolValidations } = await loadModule(core)
    const text = serializeToolValidations(next)
    reads.current += 1
    setState((current) => ({ ...current, file: next }))
    try {
      const result = await git.writeToolValidations(text, message)
      const parsed = parseToolValidations(result.text)
      remember(scope, result.text)
      setState((current) => ({ ...current, file: parsed.file, refused: parsed.refused }))
      recordJob('tool-validations', label, { text: outcomeText(result) })
      return result
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : String(failure)
      recordJob('tool-validations', label, { text: reason, failed: true })
      throw failure
    }
  }, [git, scope])

  // TVL-04: the Tool Validations query's tools merged in memory, so everyone sees the latest fetch.
  const { items, fetchedAt, patterns, completionField } = stream
  // The time a tool is added when the fetch carries none (older saved data): when this app was opened.
  const [openedAt] = useState(() => new Date().toISOString().slice(0, 19) + 'Z')
  const streamSource = state.file.sources.find((source) => source.id === streamSourceId)
  const options = useMemo(() => tv ? tv.azureFieldOptions(items ?? []) : [], [tv, items])
  const auto = useMemo(() => {
    if (!tv || !items?.length || !streamSource) return null
    const mapping = tv.mappingFor(streamSource, options, tv.columnsOf(state.file))
    if (!mapping.name) return null
    return tv.mergeSource(state.file, streamSourceId, tv.azureInputs(items, mapping, patterns, completionField), fetchedAt ?? openedAt, writer.by || undefined)
  }, [tv, items, streamSource, options, patterns, completionField, state.file, fetchedAt, openedAt, writer.by])
  // TVL-55, TVL-56: merged — shown and saved — only when the data comes from the remembered Tool List connection (or, with
  // none remembered, marks and removes nothing); otherwise skipped as a whole: the list read from Git is shown.
  const { connection, profiles } = stream
  const nowId = connection?.id, nowName = connection?.name, nowShared = connection?.shared
  const guard = useMemo(() => {
    if (!tv || (!nowId && !auto)) return null
    const nameOf = (id: string) => { const found = profiles?.find((profile) => profile.id === id); return found ? found.viewName || found.reason : undefined }
    return { ...tv.toolListGuard(streamSource?.ref, nowId ? { id: nowId, name: nowName ?? '', shared: nowShared } : undefined, nameOf, auto), nameOf }
  }, [tv, streamSource?.ref, nowId, nowName, nowShared, profiles, auto])
  const adopt = guard?.state === 'merge' ? guard.remember : undefined
  const pending = guard?.state === 'merge' && auto && auto.file !== state.file ? auto : null
  const blocked = useMemo(() => guard?.state === 'skip' ? { ...guard, result: auto, connection: nowId ? { id: nowId, name: nowName ?? '', shared: nowShared } : undefined, ref: streamSource?.ref } : null, [guard, auto, nowId, nowName, nowShared, streamSource?.ref])
  // Saved by the app of someone who may edit the list, once per fetch and version of the list.
  const tried = useRef('')
  const { by } = writer
  // TVL-11: why the viewer cannot change the list ('' when they can) — fail closed while it is not read.
  const reason = writer.blocked || (!scope ? 'Connect Git storage (My settings → Connections) to change the master list; it is shared through Git.' : state.error && fresh ? `${toolValidationsFile} could not be read from Git, so it cannot be changed here: ${state.error}` : !loaded ? 'The master list is still being read from Git.' : listReason(writer.viewer, state.file) || columnsReason(state.refused))
  const allowed = !reason
  useEffect(() => {
    if (!tv || !pending || !allowed || !loaded) return
    const signature = `${fetchedAt}|${tv.serializeToolValidations(state.file)}|${pending.added.length}/${pending.updated.length}/${pending.gone.length}/${pending.removed.length}`
    if (tried.current === signature) return
    tried.current = signature
    const at = new Date().toISOString().slice(0, 19) + 'Z'
    const merged = tv.markMerged(pending.file, streamSourceId, at, by || undefined)
    void save(adopt ? tv.rememberToolList(merged, adopt) : merged, `Tool Validations: ${tv.mergeSummary(pending)} from the Tool Validations query`, 'Tool Validations · add tools from Azure DevOps').catch(() => undefined)
  }, [tv, pending, adopt, allowed, loaded, fetchedAt, state.file, save, by])

  // TVL-41…TVL-43: every other confirmed Tool List source is merged by itself (new tools added, known ones updated, nothing
  // marked or removed) whenever its data, its mapping or the list changes — saved by whoever may edit the list, one source
  // and one save at a time; a failed save is not tried again for the same data (Retry, GIT-17).
  const nextMerge = useMemo(() => tv && loaded ? tv.pendingMerges(state.file, (source) => tv.readSource(source, sources), new Date().toISOString().slice(0, 19) + 'Z', by || undefined) : null, [tv, loaded, state.file, sources, by])
  const queued = git.queueState(toolValidationsFile)
  const merging = useRef(false), mergeTried = useRef('')
  const reasonNow = useRef(reason)
  reasonNow.current = reason
  useEffect(() => {
    if (!tv || !nextMerge || !allowed || merging.current || pending || queued.waiting || queued.failed) return
    const signature = `${nextMerge.source.id}|${tv.serializeToolValidations(state.file)}|${nextMerge.result.added.length}/${nextMerge.result.updated.length}`
    if (mergeTried.current === signature) return
    mergeTried.current = signature
    if (reasonNow.current) return
    merging.current = true
    const { source, result } = nextMerge
    const at = new Date().toISOString().slice(0, 19) + 'Z'
    void save(tv.markMerged(result.file, source.id, at, by || undefined), `Tool Validations: merge ${source.name.replace(/\s+/g, ' ').slice(0, 80)} automatically — ${result.added.length} new, ${result.updated.length} updated`, `Tool Validations · merge ${source.name}`).catch(() => undefined).finally(() => { merging.current = false })
  }, [tv, nextMerge, allowed, pending, queued.waiting, queued.failed, state.file, save, by])

  return {
    file: state.file, shown: pending?.file ?? state.file, pending, blocked, reason, refused: state.refused, error: fresh ? state.error : '', loaded, reading: Boolean(scope) && !(fresh && state.loaded), connected: Boolean(scope),
    save, reload: load, history: git.toolValidationsHistory, queue: git.queueState(toolValidationsFile), retry: () => git.retryQueued(toolValidationsFile),
  }
}
export type ToolValidationsStore = ReturnType<typeof useToolValidations>

// What the Tool Validations page needs from the app, provided once (App): the store, who may change the list and why
// not, the viewer's own expiry window (personal views) and the other sources' data.
export interface ToolValidationsEnv {
  store: ToolValidationsStore
  ownersReason: string // why the viewer cannot name co-owners
  who: string
  personalDays?: number
  setPersonalDays: (days: number | undefined) => void
  sources: SourceData
  // TVL-15…TVL-17: what the owners' tabs need — the On-Demand pages and the menu layout (each tab is an On-Demand page,
  // hidden from the menu), the viewer and their views, and the Time Writing hours of the dashboards.
  pages?: CustomTabsEnv
  // TVL-18: the master list and the expiry list as data sources of the dashboards (blocked with the reason for a role
  // that may not see Release Details).
  datasets: Dataset[]
}
export interface CustomTabsEnv { git: GitStorage; onDemand: OnDemandStore; menu: MenuLayoutStore; viewer: Viewer; me: string; views?: PersonalViewsStore; dataMode?: DataModeStore; publisherName: string; hours?: DashboardHours; azure?: DashboardAzure }
// The data of the sources other than the stream's query: Azure DevOps connections fetched here, imported Windchill
// exports and the table pages of the app.
export interface SourceData {
  azure: { id: string; name: string; items?: AzureWorkItem[]; fetchedAt?: string }[]
  windchill: { id: string; name: string; columns: string[]; rows?: Record<string, unknown>[] }[]
  pages: { id: string; name: string; columns: { id: string; name: string }[]; rows: { cells: Record<string, string | string[]>; hidden?: unknown }[] }[]
  streamItems?: AzureWorkItem[]
  patterns: NamingPattern[]
  // TVL-29: the completion date field of the Tools query (TVL-20), the validation date of the Azure DevOps sources' tools.
  completionField?: string
}
export const ToolValidationsContext = createContext<ToolValidationsEnv | null>(null)
export const useToolValidationsEnv = () => useContext(ToolValidationsContext)
