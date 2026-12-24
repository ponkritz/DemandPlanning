import { utcMonthKey } from '../businessTime'
import { lazy, Suspense, useMemo, useState, useSyncExternalStore } from 'react'
import { setupConnectionKey } from '../setupConnections'
import { EmptyState, Modal, Notice, Panel, Pill, type Tone, Info, RequiredLegend, RequiredMark, SettingsSummary, WriteBlocked } from './ui'
import { formatDateTime } from '../format'
import { allStreams, defaultStreams, readsLikeDp, labelOf, sameStream, type StreamDef, defaultMatchThreshold, namesStream, profileForStream, sitStream, streamLabel, streamOfProfile, toolCategoryGuess, toolDocumentsSettingFor, toolQueries, toolRoleLabel, type ToolQueryRole } from '../streams'
import { ToolQueriesPanel } from './ToolQueriesPanel'
import { roleQuestion, rolesChanged, streamRoleDiff, streamRoleLabel, streamRoles, streamRoleUse, type RoleQuestion, type StreamRoleKey } from '../streamRoles'
import { cpReportFor } from '../releaseOverview'
import { copiedViewName, customStreamsFile, ruleOf, takenConnections, type CustomStreamEntry } from '../customStreams'
import { useStreamEditor } from './CustomStreamsPanel'
import { useTableFormulasEnv } from '../useTableFormulas'
import { tableKey } from '../tableFormulas'
import { epicMatchStreams, modelFilterSummary, normalizeReleaseSourceSettings, withToolValidationsSettings } from '../releaseSource'
import { ModelReleaseSettingsDialog } from './ModelReleases'
import { sourceStatus, sourceStatusText, StreamSourcesDialog } from './StreamSources'
import { IenPulseSourceDialog } from './IenPulseSource'
import { ienSourceSummary, ienStreamDef } from '../ienEpics'
import { ienPulseSetting, streamSourceKinds, streamSourceRules, streamSourcesOf } from '../releaseSettings'
import { collectionUrlFrom, composeAzureUrl, forgetKnownServer, listKnownServers, loadServerPat, saveKnownServer, saveServerPat, serverKey, defaultShowInMenu, listAzureConnectionProfiles, loadAzureConnectionProfile, showsInMenu, splitAzureUrl, viewNameOf, splitCollectionUrl, tokenOnServer, type AzureConnectionProfileSummary, type AzureConnectionRole } from '../azureCredentials'
import { defaultReleaseQuery, projectQuery } from '../releaseQuery'
import type { AzureWorkspace, ConnectionInput } from '../useAzureWorkspace'
import { isCloudBase } from '../azureDevOps'
import { ConnectionPresetsPanel } from './ConnectionPresetsPanel'
import { connectionPresets, connectionPresetsFile, presetsSource, serializeConnectionPresets, setConnectionPresets, loadDismissedPresets, type PresetConnection, pendingPresets, presetsVersion, saveDismissedPresets, subscribePresets } from '../connectionPresets'
import { timeWritingView } from '../backlogViews'
import { viewSource } from '../viewSources'
import type { PageProps } from '../pages/types'
import type { GitStorage } from '../useGitStorage'
import { GitSyncBar } from './GitStorage'
import { NamingPatternsPanel } from './NamingPatternsPanel'
import { FeatureEpicsPanel } from './FeatureEpicsPanel'
import { BulkEpicsPanel } from './BulkEpicsPanel'
import { DpBulkDatesPanel } from './DpBulkDatesPanel'
import { dpCopyNames } from '../bulkEpics'
import { DpMilestoneSprintsPanel } from './DpMilestoneSprintsPanel'
import { markPendingShare, markViewsSynced, shareStreamMapping } from '../viewDefinitions'
import type { ServerPlace } from '../serverEdit'
import { EditServerDialog } from './EditServerDialog'
import { recordJob } from '../backgroundJobs'
import { RemovedConnections } from './RemovedConnections'
import { RemoveViewForEveryone } from './RemoveViewForEveryone'
import { CleanupConnections } from './CleanupConnections'
import { cleanupCandidates } from '../connectionCleanup'
import { ViewActions } from './ViewActions'
import { removalBlocked, type RemovalMode } from '../viewDefinitions'
import { isOtherView, isStreamMapping, otherViewsPath } from '../otherViews'
import { RemoveOwnOtherView, UnassignedOtherViews } from './OwnOtherViews'
import { askConfirm } from '../confirm'
import type { ServerInfo } from './ConnectionsPanel'
const ConnectionsPanel = lazy(() => import('./ConnectionsPanel').then((module) => ({ default: module.ConnectionsPanel })))

const roleLabel: Record<AzureConnectionRole, string> = { 'time-tracking': 'Time Writing (read & write)', 'release-source': 'Releases (read only)', documents: 'Documents · Vault (read only)', reference: 'Reference (read only)', 'backlog-view': 'Backlog view (read only)' }
const roleUse: Record<AzureConnectionRole, string> = {
  'time-tracking': 'Feeds the Overview and Time Writing. Without a query the team’s Epic backlog is read; with a query its results plus their parents are read. Refreshed data is saved automatically. One Time Writing connection is active at a time.',
  'release-source': 'Approved documents whose Area Path carries the release identifier; can be shown in the Azure DevOps menu as a read-only view.',
  documents: 'Document source such as Vault; fetched read-only and kept for document counts per release.',
  reference: 'Any other read-only data: fetched and listed with its count.',
  'backlog-view': 'Shown as its own view in the Azure DevOps menu (Epic → Feature → User Story → Task), read only. Without a query the team’s Epic backlog is read; with a query its results plus their parents. Not counted in Overview, Time Writing or My Tasks [Board].',
}
const queryPlaceholder: Record<AzureConnectionRole, string> = { 'time-tracking': 'Optional. Leave empty to read the team Epic backlog.', 'release-source': defaultReleaseQuery, documents: projectQuery, reference: projectQuery, 'backlog-view': 'Optional. Leave empty to read the team Epic backlog.' }
const empty = (role: AzureConnectionRole = 'time-tracking'): ConnectionInput => ({ name: '', viewName: '', showInMenu: defaultShowInMenu(role), role, serverUrl: '', organization: '', project: '', team: '', pat: '', query: '', creatorEmail: '', apiVersion: '' })

// Azure DevOps connection setup, shown as the first section of Settings.
// section: the one part to show (SET-14, SET-26: Connections, Stream mapping, Bulk creation, Other views, Synthetic sample); without it, every part. stream (SET-34, a Release Details page's ⚙
// settings): Stream mapping shows only that stream's rows (DP: with its data sets; Tool Validations: with its Signed
// documents query) and none of the panels below it.
export function AzureConnections({ azure, store, git, onOpenBoard, canManage = false, canManageStreams = false, canRemoveForEveryone = false, canAssignOtherViews = false, people = [], viewingAs = false, section, onResetDemo, stream }: { azure: AzureWorkspace; store: PageProps['store']; git?: GitStorage; onOpenBoard: () => void; canManage?: boolean; canManageStreams?: boolean; canRemoveForEveryone?: boolean; canAssignOtherViews?: boolean; people?: string[]; viewingAs?: boolean; section?: 'email' | 'servers' | 'mapping' | 'epics' | 'bulk' | 'views' | 'sample'; onResetDemo?: () => void; stream?: string }) {
  const show = (part: string) => !section || section === part
  const threshold = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).matchThreshold ?? defaultMatchThreshold
  const { connectionProfiles, connectionStatus, activeConnectionProfileId, busy } = azure
  const [form, setForm] = useState<ConnectionInput | null>(null)
  const [formError, setFormError] = useState('')
  // TVL-33: Add query on a Tool Validations row asks the category — Tool List or Validation Documents. `picked` is the
  // person's own choice; until they pick, the automatic identification (name, columns) pre-selects one.
  const [toolAdd, setToolAdd] = useState<{ picked?: ToolQueryRole } | null>(null)
  const [cleanup, setCleanup] = useState<{ tone: 'success' | 'warning' | 'error'; text: string } | null>(null)
  const [fetchingAll, setFetchingAll] = useState(false)
  // CON-109, CON-110: the Tool Owner's Remove / Delete for everyone of a shared view (fail closed: no right, no action).
  const [removing, setRemoving] = useState<{ view: AzureConnectionProfileSummary; mode: RemovalMode } | null>(null)
  // CON-124: Remove one of my own Other views (here, from my file in Git, and by a removal marker on my other computers).
  const [removingOwn, setRemovingOwn] = useState<AzureConnectionProfileSummary | null>(null)
  // SET-29: the Epics to match Features in, one cell per stream row: DP, CP, IOCC and Content from the shared settings
  // (Choose… opens them; View for everyone else), a custom stream's own Epics (set in its Edit), else the whole board.
  const [epicsFor, setEpicsFor] = useState<string | null>(null)
  // CMR-03: the Model releases from Windchill editor (Tool Owner).
  const [modelEdit, setModelEdit] = useState(false)
  // STR-42: the stream whose further sources are being edited (Stream mapping → ⋯ → Further sources…).
  const [sourcesFor, setSourcesFor] = useState<string | null>(null)
  // STR-32: the Pulse Check source of IEN (Capabilities) editor (Tool Owner).
  const [ienEdit, setIenEdit] = useState(false)
  // STR-16: the streams whose sources are folded in the Stream mapping (per visit; every stream starts open).
  const [folded, setFolded] = useState<string[]>([])
  // STR-17: ＋ Add stream…, Edit and Remove of the streams the Tool Owner adds, on the Stream mapping itself.
  // STR-21…STR-23: Duplicate stream… — the copy gets the stream's Epics and a copy of the connection it reads.
  const formulas = useTableFormulasEnv()
  const duplicateHooks = {
    epicsOf: (source: StreamDef) => normalizeReleaseSourceSettings(store.state.releaseSourceSettings).featureEpics?.[source.name] ?? [],
    sourceText: (source: StreamDef, name: string) => {
      if (source.source === 'windchill') return `import its Windchill export under the name “${name}” (Release Details → ＋ ${name}); an export cannot be copied.`
      const profile = profileForStream(source, connectionProfiles)
      return profile ? `a new connection “${copiedViewName(viewNameOf(profile), source, name)}” with the same server, project and query as “${viewNameOf(profile)}”, shared with everyone and fetched at once.` : `${labelOf(source)} has no connection yet: use Add query on the new stream's row.`
    },
    copySource: async (source: StreamDef, name: string) => {
      const profile = source.source === 'azure' ? profileForStream(source, connectionProfiles) : undefined
      if (!profile) return source.source === 'windchill' ? `Import its Windchill export under the name “${name}”.` : 'No connection to copy: use Add query on its row.'
      const viewName = copiedViewName(viewNameOf(profile), source, name)
      const id = azure.saveConnection({ ...formFrom(profile), id: undefined, cloneOf: profile.id, name: viewName, viewName, showInMenu: true })
      void azure.fetchConnection(id)
      await shareMapping(viewName, id)
      // The Formula columns of its Source data and Releases tables (shared, by connection) are copied to the new one.
      let copied = 0
      for (const table of ['source', 'releases'] as const) {
        const columns = formulas.setupsOf(tableKey(profile.id, table))
        if (columns.length && formulas.canChange) { await formulas.save(tableKey(id, table), columns, `${viewName} ${table === 'source' ? 'Source data' : 'Releases'} (copied from ${viewNameOf(profile)})`); copied += columns.length }
      }
      return `The connection “${viewName}” copies “${viewNameOf(profile)}” (same server, project and query)${copied ? `, with its ${copied} Formula column${copied === 1 ? '' : 's'}` : ''}.`
    },
  }
  const streamEditor = useStreamEditor({ git, canManageStreams, isSample: azure.isSample, taken: takenConnections(connectionProfiles), items: azure.items, hooks: duplicateHooks })
  const featureEpics = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).featureEpics ?? {}
  const epicsText = (ids: number[]) => ids.length ? `${ids.length} Epic${ids.length === 1 ? '' : 's'}` : 'Whole board'
  const epicsCell = (name: string, customEpics?: number[]) => customEpics ? <small className="plain" title="Set in the stream’s Edit">{epicsText(customEpics)}</small>
    : (epicMatchStreams as readonly string[]).includes(name) ? <><small className="plain">{epicsText(featureEpics[name] ?? [])}</small> <button type="button" className="ghost" aria-label={`Epics to match ${streamLabel(name)} Features in`} onClick={() => setEpicsFor(name)}>{canManage ? 'Choose…' : 'View'}</button></>
    : <span className="muted">—</span>
  const removeBlocked = removalBlocked({ allowed: canRemoveForEveryone, viewingAs, git, isSample: azure.isSample })
  // The connection presets are read from Git at start (connection-presets.json): shown again once they are in.
  useSyncExternalStore(subscribePresets, presetsVersion)
  const [dismissed, setDismissed] = useState(loadDismissedPresets)
  const presets = pendingPresets(connectionProfiles, dismissed)
  // Only the data of connections that exist here (data of a removed or duplicate connection is not listed).
  const sources = (store.state.azureSources ?? []).filter((source) => connectionProfiles.some((profile) => profile.id === source.connectionId))
  // SET-29, AR-141: the work items fetched for a read-only view by type, in its Other views row.
  const byTypeOf = (id: string) => { const source = sources.find((entry) => entry.connectionId === id); if (!source) return ''; const types = Object.entries(source.items.reduce<Record<string, number>>((counts, item) => { counts[item.workItemType] = (counts[item.workItemType] ?? 0) + 1; return counts }, {})).sort((a, b) => b[1] - a[1]); return `${source.items.length} work item${source.items.length === 1 ? '' : 's'}${types.length ? ` · ${types.slice(0, 4).map(([type, count]) => `${type} ${count}`).join(' · ')}` : ''}` }

  const [patNote, setPatNote] = useState<{ key: string; text: string; tone?: 'ok' | 'warning' | 'error' } | null>(null)
  const [newServer, setNewServer] = useState<{ serverUrl: string; organization: string; pat: string; error?: string } | null>(null)
  // Where a preset or form points: its project URL and, on-prem, the collection base (the server's key).
  const placeOf = (input: Pick<ConnectionInput, 'serverUrl' | 'organization' | 'project'>) => { const base = collectionUrlFrom(input.serverUrl, input.organization); return { url: composeAzureUrl(base, input.project), ...(isCloudBase(base) ? {} : { baseUrl: base }) } }
  const hostLabel = (base: string) => base.replace(/^https:\/\//, '').replace(/\/tfs\//i, ' · ').replace(/^dev\.azure\.com\//, 'Cloud · ')
  const profilePat = (profile: AzureConnectionProfileSummary) => Boolean(loadAzureConnectionProfile(profile.id)?.token)
  // CON-257: the server being edited. A server with a stream's connection is the Tool Owner's to change (CON-93): the
  // shared mapping would put the old address back at the next start.
  const [editServer, setEditServer] = useState<(typeof servers)[number] | null>(null)
  // CON-258: the name the team gave the server in My settings → Connections.
  const nameOfServer = (key: string) => store.state.setupLinks?.connections?.find((row) => row.type === 'ado' && setupConnectionKey(row).toLowerCase() === key.toLowerCase())?.name ?? ''
  const streamOn = (server: { ids: string[] }) => connectionProfiles.some((profile) => server.ids.includes(profile.id) && Boolean(streamOfProfile(profile)))
  const presetOn = (key: string) => connectionPresets.some((preset) => { try { return serverKey(placeOf(preset)).toLowerCase() === key.toLowerCase() } catch { return false } })
  function saveServer(server: (typeof servers)[number], to: ServerPlace, newPat: string) {
    const plan = azure.moveServer(server.key, to, newPat)
    // CON-258: its row of the shared connections list keeps its name, place and instructions with the new address.
    if (!plan.same && nameOfServer(server.key) && canManageStreams) store.update((draft) => { draft.setupLinks = { ...draft.setupLinks, connections: draft.setupLinks?.connections?.map((row) => row.type === 'ado' && setupConnectionKey(row).toLowerCase() === server.key.toLowerCase() ? { ...row, ...to } : row) }; return draft })
    if (newPat.trim() && plan.profiles.some((profile) => profile.role === 'time-tracking')) void azure.detectEmail()
    if (!plan.same) {
      forgetKnownServer(collectionUrlFrom(server.serverUrl, server.organization)); saveServerPat(server.key, '')
    }
    setEditServer(null); azure.reloadConnectionProfiles()
    const label = hostLabel(plan.base)
    setPatNote({ key: plan.key, text: `Address changed from ${server.label}: ${plan.profiles.length} connection${plan.profiles.length === 1 ? '' : 's'} use it.` })
    const mapped = plan.profiles.filter(isStreamMapping)
    // Kept here until Git has it, so the next sync does not put the old address back.
    let shared: Promise<unknown> = Promise.resolve()
    if (mapped.length && canManageStreams && !azure.isSample) { markPendingShare(mapped.map((profile) => profile.id), true); shared = shareMapping(`server ${label}`) }
    if (plan.profiles.some(isOtherView)) void saveOwn(`server ${label}`)
    // One write to Git after the other.
    if (!plan.same) void shared.catch(() => undefined).then(() => movePresets(server.key, to, label))
    void (async () => { for (const profile of plan.profiles) await azure.fetchConnection(profile.id) })()
  }
  // CON-261: the shared presets of the old address get the new one too, or the old server would stay in everyone's list.
  async function movePresets(oldKey: string, to: ServerPlace, label: string) {
    const from = presetsSource()
    if (!presetOn(oldKey) || !canManageStreams || !git?.connected || git.readOnly || azure.isSample || viewingAs || from.status !== 'loaded') return
    const list = connectionPresets.map((preset) => { try { return serverKey(placeOf(preset)).toLowerCase() === oldKey.toLowerCase() ? { ...preset, ...to } : preset } catch { return preset } })
    const job = `Save to Git · ${connectionPresetsFile}`
    try {
      const result = await git.writeConnectionPresets(serializeConnectionPresets(list), from.sha, `Connection presets: server ${label}`)
      setConnectionPresets(list, { status: 'loaded', fromGit: true, sha: result.sha })
      recordJob('connection-presets', job, { text: `The connection presets use ${label}.` })
    } catch (failure) { recordJob('connection-presets', job, { failed: true, text: `The connection presets still have the old address: ${failure instanceof Error ? failure.message : String(failure)} Use Save connections as presets… in the Stream mapping.` }) }
  }
  const presetHasPat = (preset: Pick<ConnectionInput, 'serverUrl' | 'organization' | 'project'>) => Boolean(loadServerPat(serverKey(placeOf(preset))) || connectionProfiles.some((profile) => serverKey(profile) === serverKey(placeOf(preset)) && profilePat(profile)))
  const formServerKey = form ? (() => { try { return serverKey(placeOf({ ...form, project: form.project || 'x' })) } catch { return '' } })() : ''
  const formServerPat = (() => { try { return form ? presetHasPat(form) : false } catch { return false } })()
  // AR-006 (CON-142): the edited or cloned connection's PAT counts only while the form stays on its server.
  const formSource = form ? (form.id ? loadAzureConnectionProfile(form.id) : form.cloneOf ? loadAzureConnectionProfile(form.cloneOf) : null) : null
  const formOwnPat = Boolean(tokenOnServer(formSource, formServerKey))
  const formServerChanged = Boolean(formSource?.token) && !formOwnPat
  // Servers: every server of a connection or a default, with its projects, what uses it and whether a PAT is saved.
  const servers = (() => {
    const map = new Map<string, Omit<ServerInfo, 'projects'> & { projects: Set<string> }>()
    const entry = (place: { url: string; baseUrl?: string }) => {
      const key = serverKey(place), parts = splitAzureUrl(place.url, place.baseUrl)
      const found = map.get(key) ?? { key, label: hostLabel(parts.baseUrl), onPrem: Boolean(place.baseUrl), cloud: !place.baseUrl, ...splitCollectionUrl(parts.baseUrl), projects: new Set<string>(), uses: [], ids: [], hasPat: false, savedPat: Boolean(loadServerPat(key)) }
      if (parts.project) found.projects.add(parts.project); map.set(key, found); return found
    }
    for (const profile of connectionProfiles) { const found = entry(profile); found.uses.push(viewNameOf(profile)); found.ids.push(profile.id); found.hasPat ||= found.savedPat || profilePat(profile) }
    for (const preset of connectionPresets) { const found = entry(placeOf(preset)); found.hasPat ||= found.savedPat }
    for (const known of listKnownServers()) { try { const base = collectionUrlFrom(known.serverUrl, known.organization); const found = entry({ url: base, ...(isCloudBase(base) ? {} : { baseUrl: base }) }); found.hasPat ||= found.savedPat; found.known = true } catch { /* skipped */ } }
    // CON-260: a server of the shared list that nothing uses yet, so its token can be entered.
    for (const row of store.state.setupLinks?.connections ?? []) if (row.type === 'ado') { try { const base = collectionUrlFrom(row.serverUrl ?? '', row.organization ?? ''); const found = entry({ url: base, ...(isCloudBase(base) ? {} : { baseUrl: base }) }); found.hasPat ||= found.savedPat } catch { /* skipped */ } }
    return [...map.values()].map((server) => ({ ...server, projects: [...server.projects] })).sort((a, b) => Number(a.onPrem) - Number(b.onPrem) || a.label.localeCompare(b.label))
  })()
  const presetFor = (name: string) => connectionPresets.find((preset) => preset.role !== 'time-tracking' && (namesStream(preset.viewName, name) || namesStream(preset.name, name)))
  const whereOf = (place: { url: string; baseUrl?: string }) => { const parts = splitAzureUrl(place.url, place.baseUrl); return `${hostLabel(parts.baseUrl)} · ${parts.project}${parts.team ? ` · team ${parts.team}` : ''}` }
  const timeWritingPreset = connectionPresets.find((preset) => preset.role === 'time-tracking')
  const activeTimeWriting = connectionProfiles.find((profile) => profile.id === activeConnectionProfileId && profile.role === 'time-tracking') ?? connectionProfiles.find((profile) => profile.role === 'time-tracking')
  const ruleLabel = { dp: 'Digital Platform: its Release query, counted by its milestone dates (DDT Date: Completed; a milestone Done: Supported); fuzzy match', iocc: 'Interoperability: Type of Release from Area Path, name from Title; fuzzy match', path: '“Release x.y.z” path segment; exact match', title: 'Content: one release per document, named by its Title', tool: 'Tool Validations: one entry per tool (its Area Path folder, else the Title); exact match. With a Signed documents query (row below) this is the Tools query: one row per tool, Completed by its completion date', cp: 'Clinical Platform: Release containers of the release-folder tree query; Supported / Completed from QA/QE signatures; names from another Clinical Platform connection (CP Releases)' } as const
  // CON-153…CON-155: the roles as the app reads them — the Validation Documents setting of the shared settings and the CP
  // connection the release names are read from now (known once its data is fetched).
  const documentsSetting = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).toolValidations?.documentsQuery
  const cpNames = useMemo(() => cpReportFor(store.state, connectionProfiles, utcMonthKey()!)?.enrichmentId, [store.state, connectionProfiles])
  const roleOptions = { setting: documentsSetting, cpNames }
  const roles = streamRoles(connectionProfiles, roleOptions)
  // CON-156: every connection of the stream mapping is Used or Not used (a copy of another one, or one its stream does not
  // read); the Not used ones are offered by Clean up duplicates… (CON-157).
  const candidates = cleanupCandidates(connectionProfiles, roles, Boolean(cpNames), Object.values(normalizeReleaseSourceSettings(store.state.releaseSourceSettings).streamSources ?? {}).flat().filter((ref) => ref.kind === 'azure').map((ref) => ref.name))
  const usage = (profile?: AzureConnectionProfileSummary): [Tone, string, string] | null => { if (!profile) return null; const found = candidates.find((entry) => entry.profile.id === profile.id); return found ? ['warning', 'Not used', found.reason === 'copy' ? `A copy of “${found.of}”: the same server, project and query` : 'No stream reads it: see Rule'] : ['open', 'Used', 'A stream reads this connection'] }
  const [cleaning, setCleaning] = useState(false)
  const mapping = [
    { name: 'Time Writing', group: 'Time Writing', timeWriting: true, windchill: false, profile: activeTimeWriting, preset: timeWritingPreset, rule: 'Team backlog (read & write)', where: activeTimeWriting ? whereOf(activeTimeWriting) : timeWritingPreset ? whereOf(placeOf(timeWritingPreset)) : '', query: activeTimeWriting?.query ?? '' },
    // STR-02: the built-in streams, then the custom ones (their rule by the built-in stream it is like).
    // CON-154: every connection of an Azure DevOps stream has its row, with its role (streamRoles: the role the app reads
    // it in) — the connection the stream reads first, then the others; a stream without a connection keeps its one row.
    ...allStreams().flatMap((stream) => { const profile = profileForStream(stream, connectionProfiles), preset = stream.source === 'azure' && !stream.custom ? presetFor(stream.name) : undefined; const own = roles.filter((entry) => entry.stream.name === stream.name); const row = { name: stream.name, group: stream.name, custom: Boolean(stream.custom), customEpics: stream.custom ? stream.epics ?? [] : undefined, timeWriting: false, windchill: stream.source === 'windchill', profile, preset, rule: stream.custom && !readsLikeDp(stream) ? ruleOf(stream)?.label ?? stream.rule : stream.source === 'windchill' ? 'Windchill export' : ruleLabel[stream.rule], where: profile ? whereOf(profile) : preset ? whereOf(placeOf(preset)) : '', query: profile?.query ?? preset?.query ?? '', streamRow: stream.source === 'azure', roleKey: own.find((entry) => entry.profile === profile)?.role as StreamRoleKey | undefined, extra: false }
      const tool = stream.rule === 'tool' && !stream.custom
      const further = own.filter((entry) => entry.profile !== profile && !(tool && entry.role === 'documents')).map((entry) => ({ ...row, extra: true, profile: entry.profile, preset: undefined, roleKey: entry.role, rule: streamRoleUse[entry.role] ?? row.rule, where: whereOf(entry.profile), query: entry.profile.query ?? '' }))
      // CMR-03: Content / Model Releases' second source, the S&S IT Windchill export by its folder filter (its own row).
      // STR-32: IEN (Capabilities)' Pulse Check source — its Windchill exports, Epics, or both (its own row).
      if (stream === ienStreamDef()) return [row, ...further, { ...row, name: `${stream.name} · Pulse Check source`, ienPulse: true, customEpics: undefined, windchill: false, profile: undefined, preset: undefined, rule: ienSourceSummary(store.state.releaseSourceSettings, azure.items), where: '', query: '', streamRow: false, roleKey: undefined }]
      if (stream.models && !stream.custom) return [row, ...further, { ...row, name: `${stream.name} · Model releases from Windchill`, modelReleases: true, customEpics: undefined, windchill: false, profile: undefined, preset: undefined, rule: modelFilterSummary(store.state.releaseSourceSettings), where: '', query: '', streamRow: false, roleKey: undefined }]
      // TVL-19: Tool Validations' second query, the Signed documents (its own row; Add query names it so it is found).
      // STR-16: CP reads its release names from a second connection (QV-44): a row for it while there is none.
      if (stream.rule === 'cp' && !stream.custom && !further.length) return [row, { ...row, name: `${stream.name} · ${streamRoleLabel.names}`, cpNames: true, addAs: 'CP Releases', profile: undefined, preset: undefined, roleKey: undefined, rule: streamRoleUse.names!, where: '', query: '', streamRow: false }]
      if (!tool) return [row, ...further]
      const documents = own.find((entry) => entry.role === 'documents')?.profile
      return [row, { name: `${stream.name} · ${toolRoleLabel.documents}`, group: stream.name, toolDocuments: true, timeWriting: false, windchill: false, profile: documents, preset: undefined, rule: streamRoleUse.documents!, where: documents ? whereOf(documents) : '', query: documents?.query ?? '', streamRow: true, roleKey: documents ? 'documents' as StreamRoleKey : undefined, extra: false }, ...further]
    }),
  ]
  const mapped = new Set(mapping.flatMap((row) => row.profile ? [row.profile.id] : []))
  // CON-162: the connections Save connections as presets… writes — Time Writing and the mapped connections of the
  // built-in streams, as the Stream mapping shows them (a further connection by its role, e.g. cp-names).
  const presetConnections: PresetConnection[] = mapping.flatMap((row) => row.profile && !row.windchill && !('custom' in row && row.custom) ? [{ profile: row.profile, stream: row.group, part: 'toolDocuments' in row && row.toolDocuments ? 'documents' : 'extra' in row && row.extra ? ('roleKey' in row && row.roleKey) || 'more' : undefined }] : [])
  // STR-16: the Stream mapping as a hierarchy — Time Writing, then every stream (built-in, then the ones the Tool Owner
  // added) as a parent row, its sources under it, each with its role: DP its Release query,
  // CP its release tree and names, Content / Model Releases its query and the model releases from Windchill, Tool
  // Validations its Tool List and Validation Documents, a Windchill stream its export.
  type Row = typeof mapping[number]
  const groups = [{ key: 'Time Writing', label: 'Time Writing', added: undefined as CustomStreamEntry | undefined, stream: undefined as StreamDef | undefined }, ...allStreams().map((entry) => ({ key: entry.name, label: labelOf(entry), added: entry.custom ? streamEditor.entries.find((item) => sameStream(item.name, entry.name)) : undefined, stream: entry as StreamDef | undefined }))]
    .map((group) => ({ ...group, rows: mapping.filter((row) => row.group === group.key) }))
  const roleText = (row: Row) => row.timeWriting ? 'Team backlog' : 'ienPulse' in row && row.ienPulse ? 'Pulse Check source' : 'modelReleases' in row && row.modelReleases ? 'Model releases (Windchill)'
    : 'cpNames' in row && row.cpNames ? streamRoleLabel.names : row.windchill ? 'Windchill export' : 'roleKey' in row && row.roleKey ? streamRoleLabel[row.roleKey]
      : 'toolDocuments' in row && row.toolDocuments ? streamRoleLabel.documents : allStreams().find((entry) => entry.name === row.group)?.rule === 'cp' ? streamRoleLabel.tree : row.group === toolStream?.name ? streamRoleLabel.tools : streamRoleLabel.query
  // The name a source not mapped yet is found by (the preset's view name, the name Add query gives it).
  const addAsOf = (row: Row) => 'addAs' in row && typeof row.addAs === 'string' ? row.addAs : undefined
  const expectedName = (row: Row) => row.preset ? row.preset.viewName || row.preset.name : addAsOf(row) ?? ('toolDocuments' in row && row.toolDocuments ? 'Tool Validations Signed documents' : row.windchill ? `Windchill export “${row.name}”` : row.name)
  const groupStatus = (rows: Row[]): [Tone, string] => { const counted = rows.filter((row) => !row.windchill && !('modelReleases' in row && row.modelReleases) && !('ienPulse' in row && row.ienPulse)); const done = counted.filter((row) => row.profile).length; return !counted.length ? ['neutral', 'Windchill export'] : done === counted.length ? ['open', 'Mapped'] : done ? ['warning', `${done} of ${counted.length} mapped`] : ['warning', 'Not mapped'] }
  // STR-42, STR-43: a row per further source of a stream, under its own rows — kind, name, rule and whether it is found
  // (a source that is gone counts nothing: Not found, DF-1686), with Edit… for the Tool Owner.
  const furtherRows = (stream: StreamDef, label: string) => stream.source !== 'azure' ? [] : streamSourcesOf(store.state.releaseSourceSettings, stream.name).map((ref, index) => {
    const status = sourceStatus(ref, stream, connectionProfiles, store.state.windchillSources)
    const kind = streamSourceKinds.find(([value]) => value === ref.kind)?.[1] ?? ref.kind
    return <tr key={`source:${stream.name}:${index}`} className="stream-source further-source-row" data-stream={stream.name} data-source={`further:${ref.kind}:${ref.name}`}>
      <td><small>{ref.name}</small></td>
      <td><small className="plain stream-role">Further source {index + 2} · {kind}</small></td>
      <td><span className="muted">—</span></td>
      <td><small className="plain">{ref.kind === 'azure' ? 'Azure DevOps connection' : ref.kind === 'upload' ? 'Manual upload (Import Windchill export, CSV)' : 'Windchill export'}</small></td>
      <td>—</td>
      <td><small className="plain">{ref.kind === 'azure' ? (streamSourceRules.find(([value]) => value === (ref.rule ?? 'path')) ?? streamSourceRules[0])[1] : 'As the export is set up'}</small></td>
      <td><span className="muted">—</span></td>
      <td><Pill tone={status.found ? status.also ? 'warning' : 'open' : 'warning'}>{status.found ? 'Found' : 'Not found'}</Pill><small>{sourceStatusText(status, ref)}</small></td>
      <td><div className="button-row nowrap">{canManageStreams ? <button type="button" className="ghost" aria-label={`Edit the sources of ${label}`} onClick={() => setSourcesFor(stream.name)}>Edit…</button> : <small className="muted">Set by the Tool Owner</small>}</div></td>
    </tr>
  })
  // My views (SET-17) are listed in My settings only.
  const others = connectionProfiles.filter((profile) => !mapped.has(profile.id) && !profile.mine)
  const otherPresets = presets.filter((preset) => preset.role !== 'time-tracking' && !streamOfProfile({ viewName: preset.viewName, reason: preset.name, role: preset.role }))
  // Set up a default: saved and fetched right away when its server already has a PAT, otherwise the form asks for one.
  function setUpStream(preset: Omit<ConnectionInput, 'pat'>) {
    setFormError('')
    if (!presetHasPat(preset) || preset.role === 'time-tracking') { setForm({ ...preset, pat: '' }); return }
    try { const id = azure.saveConnection({ ...preset, pat: '' }); void azure.fetchConnection(id); void shareMapping(preset.viewName || preset.name, id) } catch (failure) { setForm({ ...preset, pat: '' }); setFormError(failure instanceof Error ? failure.message : 'Unable to save the connection.') }
  }
  // Admins: every change to the stream mapping is written to the shared setup in Git right away (overwriting what Git
  // has), and Git's stream mapping is enforced on every other user at their next start. A change that cannot be saved
  // to Git is kept here until it is (Save stream mapping to Git), so the next sync does not undo it.
  // CON-143 (SE-11): the result goes to Background jobs, so it is seen wherever the change was made.
  async function shareMapping(name: string, id?: string) {
    if (!canManageStreams || azure.isSample) return
    recordJob(`stream-mapping:${id ?? 'all'}`, `Stream mapping · ${name}`, await shareStreamMapping(name, id, git))
  }

  // CON-120: an Other view added or changed here is saved to the person's own file in Git right away (other-views/<email>.json);
  // only they see it. Without Git, a token that can save or a work email it stays here and is saved at the next start that can.
  async function saveOwn(name: string, removed: string[] = []) {
    if (azure.isSample || viewingAs || !git) return
    const email = azure.creatorEmail
    if (!git.connected || git.readOnly || !otherViewsPath(email)) { setCleanup({ tone: 'warning', text: `“${name}” saved here only: ${!git.connected ? 'connect Git storage' : git.readOnly ? 'your Git token is read-only' : 'save your Azure DevOps token in My settings'} to keep your Other views in Git (it is saved there at the next start that can).` }); return }
    try { await git.saveOwnOtherViews(email, removed, `Other view of ${email}: ${name}`); setCleanup({ tone: 'success', text: `“${name}” saved to your Other views in Git (${otherViewsPath(email)}): only you see it.` }) }
    catch (failure) { setCleanup({ tone: 'warning', text: `“${name}” saved here, but not to your Other views in Git: ${failure instanceof Error ? failure.message : String(failure)}. It is saved at the next start.` }) }
  }

  const formFrom = (profile: AzureConnectionProfileSummary): ConnectionInput => {
    const parts = splitAzureUrl(profile.url, profile.baseUrl)
    const { serverUrl, organization } = splitCollectionUrl(parts.baseUrl)
    return { id: profile.id, name: profile.reason, viewName: profile.viewName ?? '', showInMenu: showsInMenu(profile), role: profile.role, serverUrl, organization, project: parts.project, team: parts.team, pat: '', query: profile.query ?? '', creatorEmail: profile.creatorEmail ?? '', apiVersion: profile.apiVersion ?? '' }
  }
  function edit(profile: AzureConnectionProfileSummary) { setFormError(''); setToolAdd(null); setForm(formFrom(profile)) }
  // Clone: a new connection with every setting of this one (server, project, team, query, role, menu) and its saved
  // PAT, so only what differs (query, project, …) needs changing. Saving creates it; the original is unchanged.
  function clone(profile: AzureConnectionProfileSummary) {
    const copy = formFrom(profile)
    setFormError(''); setToolAdd(null); setForm({ ...copy, id: undefined, cloneOf: profile.id, name: `${profile.reason} (copy)`, viewName: profile.viewName ? `${profile.viewName} (copy)` : '' })
  }
  const clonedFrom = form?.cloneOf ? connectionProfiles.find((profile) => profile.id === form.cloneOf)?.reason : undefined
  // TVL-33: the category of a new Tool Validations query — a role already held by a connection is not offered (change
  // the roles in Tool Validations queries); the pre-selection follows the name and columns until the person picks.
  const toolStream = allStreams().find((stream) => stream.rule === 'tool' && !stream.custom)
  const toolTaken = toolStream ? toolQueries(toolStream, connectionProfiles) : undefined
  const takenBy: Record<ToolQueryRole, string | undefined> = { tools: toolTaken?.tools ? viewNameOf(toolTaken.tools) : undefined, documents: toolTaken?.documents ? viewNameOf(toolTaken.documents) : undefined }
  const toolCategory = toolAdd && form && toolStream ? (() => {
    const guess = toolCategoryGuess(toolStream, { name: form.name, viewName: form.viewName, query: form.query })
    const free = (role: ToolQueryRole) => !takenBy[role]
    const role = toolAdd.picked && free(toolAdd.picked) ? toolAdd.picked : free(guess.role) ? guess.role : (['tools', 'documents'] as const).find(free)
    return { role, guess, picked: Boolean(toolAdd.picked && role === toolAdd.picked) }
  })() : undefined
  const [asking, setAsking] = useState<(RoleQuestion & { kept: boolean }) | null>(null)
  function submit(event?: React.FormEvent<HTMLFormElement>, confirmed = false) {
    event?.preventDefault()
    if (!form) return
    // Save also refreshes: the connection is fetched right away and its data saved locally.
    const category = toolAdd ? toolCategory?.role : undefined
    if (toolAdd && !category) { setFormError('Choose the category: Tool List or Validation Documents.'); return }
    // CON-153: an edit of an existing connection that takes it out of its stream, moves it to another one or changes a
    // role is not saved yet: the pop-up says what will happen; only its main action saves (confirmed).
    const existing = form.id && !confirmed ? connectionProfiles.find((profile) => profile.id === form.id) : undefined
    if (existing) {
      const { viewName: _old, ...rest } = existing
      const next: AzureConnectionProfileSummary = { ...rest, reason: form.name.trim(), role: form.role, ...(form.viewName.trim() ? { viewName: form.viewName.trim() } : {}), query: form.query.trim() || undefined }
      const diff = streamRoleDiff(connectionProfiles, connectionProfiles.map((profile) => profile.id === existing.id ? next : profile), roleOptions)
      if (rolesChanged(diff)) {
        const question = roleQuestion(diff, existing.id)
        // What the shared setup holds afterwards (traced: submit → saveOwn, shareViews / mergeViews, syncViewsFromGit).
        setAsking({ ...question, name: viewNameOf(existing), kept: Boolean(existing.shared && isStreamMapping(existing) && !isStreamMapping(next)) })
        return
      }
    }
    let id: string
    try { id = azure.saveConnection(form); if (form.role === 'time-tracking' && form.pat.trim()) void azure.detectEmail(); setForm(null); setFormError(''); setToolAdd(null) } catch (failure) { setFormError(failure instanceof Error ? failure.message : 'Unable to save the connection.'); return }
    void azure.fetchConnection(id)
    const all = listAzureConnectionProfiles()
    const saved = all.find((profile) => profile.id === id)
    // TVL-33: the confirmed category is saved in Tool Validations queries (the shared settings) so the new connection
    // keeps that role whatever its name or columns: Validation Documents names it; a Tool List never becomes it.
    if (category && toolStream && saved && streamOfProfile(saved)?.name === toolStream.name) {
      const current = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).toolValidations?.documentsQuery
      const next = toolDocumentsSettingFor(toolStream, all, current, id, category)
      if (next !== current) store.update((state) => withToolValidationsSettings(state, { documentsQuery: next }, `Tool Validations: ${viewNameOf(saved)} added as the ${toolRoleLabel[category]} query`))
    }
    if (saved && (saved.role === 'time-tracking' || streamOfProfile(saved))) void shareMapping(viewNameOf(saved), saved.id)
    else if (saved && isOtherView(saved)) void saveOwn(viewNameOf(saved))
  }
  // CON-155: what removing a stream's connection changes — its stream and role, what the stream reads afterwards.
  const removalConsequence = (view: AzureConnectionProfileSummary) => {
    const diff = streamRoleDiff(connectionProfiles, connectionProfiles.filter((profile) => profile.id !== view.id), roleOptions)
    if (!diff.changes.some((change) => change.id === view.id)) return undefined
    const question = roleQuestion(diff, view.id, true)
    return [`“${viewNameOf(view)}” is now: ${question.now}.`, ...question.consequences]
  }
  const lastFetch = (profile: AzureConnectionProfileSummary) => {
    if (profile.role === 'time-tracking') return profile.id === activeConnectionProfileId && azure.saved.length ? `${azure.saved.length} saved work items` : ''
    const source = viewSource(store.state, profile.id, profile.role, profile.query, azure.connectionProfiles.filter((entry) => entry.role === 'release-source').length)
    return source ? `${source.items.length} ${profile.role === 'release-source' ? 'documents' : 'work items'} · ${formatDateTime(source.fetchedAt)}` : ''
  }
  const statusTone = (profile: AzureConnectionProfileSummary): [Tone, string] => {
    const status = connectionStatus[profile.id]
    if (status?.state === 'busy') return ['info', 'Fetching…']
    if (status?.state === 'error') return ['danger', 'Failed']
    // FET-27: a fetch that failed and loaded the data saved to Git instead is Failed (its line says why and what was loaded).
    if (status?.state === 'ok' && status.message.startsWith('Fetch failed')) return ['danger', 'Failed']
    if (status?.state === 'ok') return ['open', status.message.startsWith('Connection works') ? 'Connected' : 'Fetched']
    return lastFetch(profile) ? ['open', 'Data saved'] : ['neutral', 'Not fetched']
  }

  // Only one Time Writing connection is used (the active one); extra ones are duplicates. Clean up keeps the active one
  // and removes the others here and, with a Git token that can save, from the shared connection setup in Git too
  // (otherwise the setup in Git would add them back at the next start).
  const timeWriting = connectionProfiles.filter((profile) => profile.role === 'time-tracking')
  const keep = timeWriting.find((profile) => profile.id === activeConnectionProfileId) ?? timeWriting[0]
  const extras = timeWriting.filter((profile) => profile.id !== keep?.id)
  // A backlog view of the same project and team as Time Writing reads the same work items: it can take over as the
  // Time Writing connection (e.g. when it loads and Time Writing does not). The replaced connection is removed here,
  // from the shared setup in Git and with its data in Git, so it does not come back for anyone.
  const sameBacklog = (profile: AzureConnectionProfileSummary) => {
    if (!keep || profile.role !== 'backlog-view' || profile.query) return false
    const a = splitAzureUrl(profile.url, profile.baseUrl), b = splitAzureUrl(keep.url, keep.baseUrl)
    return [a.baseUrl, a.project, a.team].join('|').toLowerCase() === [b.baseUrl, b.project, b.team].join('|').toLowerCase()
  }
  const twins = connectionProfiles.filter(sameBacklog)
  // CON-133 (AR-001): the Time Writing connection is part of the shared Stream mapping: only a Tool Owner changes it.
  const streamsBlocked = canManageStreams ? '' : 'Only a Tool Owner (“Change the stream mapping”) can change the Time Writing connection: it is part of the shared Stream mapping (CON-93).'
  async function switchTimeWriting(profile: AzureConnectionProfileSummary) {
    if (streamsBlocked) { setCleanup({ tone: 'error', text: streamsBlocked }); return }
    const toGit = Boolean(git?.connected && !git.readOnly && !azure.isSample)
    const replacing = timeWriting.filter((entry) => entry.id !== profile.id).map((entry) => `“${entry.reason}”`).join(', ')
    if (!(await askConfirm({ eyebrow: 'AZURE DEVOPS · TIME WRITING', title: 'Use this connection for Time Writing?', body: `“${profile.reason}” becomes the Time Writing connection${replacing ? ` in place of ${replacing}, which this removes` : ''}.${toGit ? ' The connection setup in Git is updated and data saved to Git for the removed connection is deleted, so it does not come back for anyone.' : ''} Its PAT is not revoked in Azure DevOps.`, action: 'Use as Time Writing' }))) return
    const wasOther = isOtherView(profile)
    const replaced = azure.makeTimeWriting(profile.id)
    // CON-120: it is no longer one of my Other views: it leaves my file (it is now in the shared Stream mapping).
    if (wasOther) void saveOwn(viewNameOf(profile), [profile.id])
    const names = replaced.map((entry) => entry.reason).join(', ')
    let text = `“${profile.reason}” is now the Time Writing connection${names ? `; removed ${names}` : ''}.`, tone: 'success' | 'warning' = 'success'
    if (toGit && git) {
      try {
        const list = listAzureConnectionProfiles()
        await git.shareViews(list, `Use ${profile.reason} as the Time Writing connection${names ? `; remove ${names}` : ''}`, replaced.map((entry) => entry.id))
        markViewsSynced(list)
        const deleted = await git.removeSnapshots([profile.id, ...replaced.map((entry) => entry.id)], `Remove data of replaced connection${names ? ` ${names}` : ''}`)
        text += ` The connection setup in Git is updated${deleted ? ` and ${deleted} data file${deleted === 1 ? '' : 's'} removed` : ''}.`
      } catch (failure) { tone = 'warning'; text += ` Git was not updated (${failure instanceof Error ? failure.message : String(failure)}); the old connection may come back at the next start.` }
    } else if (git?.connected) { tone = 'warning'; text += ' Your Git token cannot save, so the connection setup in Git still has the old connection; someone with write access needs to do this too.' }
    setCleanup({ tone, text })
    void azure.fetchConnection(profile.id)
  }
  async function removeDuplicates() {
    if (!keep || !extras.length) return
    if (streamsBlocked) { setCleanup({ tone: 'error', text: streamsBlocked }); return }
    const names = extras.map((profile) => profile.reason).join(', '), toGit = Boolean(git?.connected && !git.readOnly && !azure.isSample)
    if (!(await askConfirm({ eyebrow: 'AZURE DEVOPS · TIME WRITING', title: 'Remove the duplicate Time Writing connections?', body: `“${keep.reason}” stays the only Time Writing connection; ${extras.length === 1 ? 'this one is' : `these ${extras.length} are`} removed: ${names}.${toGit ? ' The connection setup in Git is updated too, so they do not come back for anyone.' : ''} Their PATs are not revoked in Azure DevOps.`, action: 'Remove duplicates', danger: true }))) return
    for (const profile of extras) azure.removeConnection(profile.id)
    if (!toGit || !git) { setCleanup({ tone: git?.connected ? 'warning' : 'success', text: `Removed ${names}.${git?.connected ? ' They are still in the connection setup in Git (your Git token cannot save), so they come back at the next start until someone with write access removes them there.' : ''}` }); return }
    try {
      await git.shareViews(listAzureConnectionProfiles(), `Remove duplicate Time Writing connection${extras.length === 1 ? '' : 's'}: ${names}`, extras.map((profile) => profile.id))
      markViewsSynced(listAzureConnectionProfiles())
      setCleanup({ tone: 'success', text: `Removed ${names} here and from the connection setup in Git.` })
    } catch (failure) { setCleanup({ tone: 'warning', text: `Removed ${names} here, but Git was not updated (${failure instanceof Error ? failure.message : String(failure)}); they may come back at the next start.` }) }
  }

  return <section id="settings-connections" className="settings-section">
    {section !== 'servers' && <div className="settings-section-heading"><div><p className="eyebrow">SETTINGS</p><h2>Azure DevOps <Info>Each connection is one set: base URL (Azure DevOps Services or an on-prem Azure DevOps Server collection), project, PAT and an optional query, plus what its data is used for. Add as many as you need; Fetch all reads every connection read-only, one after another. PATs stay in this browser and are excluded from backups and Git.</Info></h2></div><button className="primary" onClick={onOpenBoard}>Open {timeWritingView(connectionProfiles, activeConnectionProfileId).name} →</button></div>}
    {show('email') && <WorkEmailPanel email={azure.creatorEmail} onDetect={azure.detectEmail} />}
    {/* CON-258, CON-260: one table of the Git storage and every server, with the person's own tokens. */}
    {show('servers') && git && <Suspense fallback={<p className="muted" role="status">Loading the connections…</p>}><ConnectionsPanel store={store} git={git} profiles={connectionProfiles} viewingAs={viewingAs} servers={servers} note={patNote}
      saveToken={async (server, value) => {
        setPatNote(null)
        try { const saved = await azure.saveToken(server.key, value); setPatNote({ key: server.key, tone: saved.tone, text: saved.text }); return true } catch (failure) { setPatNote({ key: server.key, tone: 'error', text: failure instanceof Error ? failure.message : String(failure) }); return false }
      }}
      fetching={fetchingAll} fetch={(server) => { setFetchingAll(true); void (async () => { for (const id of server.ids) await azure.fetchConnection(id) })().finally(() => setFetchingAll(false)) }}
      addressWhy={(server) => (streamOn(server) || presetOn(server.key)) && !canManageStreams ? 'Address set by the Tool Owner' : ''} changeAddress={(server) => setEditServer(server)} moveAddress={saveServer}
      removeToken={async (server) => { if (!(await askConfirm({ eyebrow: 'MY SETTINGS · CONNECTIONS', title: 'Remove the token?', body: `The token for ${server.label} is removed from this browser. Connections on it cannot fetch until a token is entered again. It is not revoked in Azure DevOps.`, action: 'Remove token', danger: true }))) return; saveServerPat(server.key, ''); azure.reloadConnectionProfiles(); setPatNote({ key: server.key, text: 'Token removed.' }) }}
      forget={async (server) => { if (!(await askConfirm({ eyebrow: 'MY SETTINGS · CONNECTIONS', title: 'Remove this server?', body: `${server.label} and its token are removed from this browser.`, action: 'Remove server', danger: true }))) return; forgetKnownServer(collectionUrlFrom(server.serverUrl, server.organization)); saveServerPat(server.key, ''); azure.reloadConnectionProfiles(); setPatNote(null) }}
      addOwn={() => setNewServer({ serverUrl: '', organization: '', pat: '' })} /></Suspense>}
    {show('servers') && <>
      {editServer && <EditServerDialog label={editServer.label} place={editServer} uses={editServer.uses} shared={canManageStreams && !azure.isSample && Boolean(git?.connected) && connectionProfiles.some((profile) => editServer.ids.includes(profile.id) && isStreamMapping(profile))} onClose={() => setEditServer(null)} onSave={(to, newPat) => saveServer(editServer, to, newPat)} />}
      {newServer && <Modal title="Add connection" eyebrow="MY SETTINGS · CONNECTIONS" form onClose={() => setNewServer(null)}><form className="connection-editor" onSubmit={(event) => {
        event.preventDefault()
        try {
          if (!newServer.pat.trim()) throw new Error('Enter the PAT for this server.')
          const base = saveKnownServer({ serverUrl: newServer.serverUrl, organization: newServer.organization })
          saveServerPat(serverKey({ url: base, ...(isCloudBase(base) ? {} : { baseUrl: base }) }), newServer.pat)
          setNewServer(null); setPatNote({ key: serverKey({ url: base, ...(isCloudBase(base) ? {} : { baseUrl: base }) }), text: 'Server added with its PAT. New queries can now be created on it.' }); azure.reloadConnectionProfiles()
        } catch (failure) { setNewServer({ ...newServer, error: failure instanceof Error ? failure.message : String(failure) }) }
      }}>
        <RequiredLegend />
        <div className="connection-form">
          <label>Server URL (on-prem only)<input type="url" value={newServer.serverUrl} onChange={(event) => setNewServer({ ...newServer, serverUrl: event.target.value })} placeholder="Empty for dev.azure.com · e.g. https://tfs.company.com/tfs" /><small>Leave empty for Azure DevOps Services (cloud).</small></label>
          <label><span className="field-label">Organization / collection<RequiredMark /></span><input required value={newServer.organization} onChange={(event) => setNewServer({ ...newServer, organization: event.target.value })} placeholder={newServer.serverUrl.trim() ? 'e.g. DefaultCollection' : 'Azure DevOps organization'} /></label>
          <label><span className="field-label">PAT<RequiredMark /></span><input type="password" autoComplete="off" required value={newServer.pat} onChange={(event) => setNewServer({ ...newServer, pat: event.target.value })} placeholder="Work Items (Read), or Read & Write for Time Writing" /><small>Stays in this browser or desktop app; used by every connection on this server.</small></label>
        </div>
        {newServer.error && <Notice tone="error">{newServer.error}</Notice>}
        <div className="modal-actions"><button type="button" className="ghost" onClick={() => setNewServer(null)}>Cancel</button><button className="primary">Add connection</button></div>
      </form></Modal>}
    </>}
    {show('mapping') && <Panel className="connection-panel" eyebrow="STEP 2" title="Stream mapping" info={<ul><li>Which server, project and query feed each stream. Time Writing (QMS-0025) is the team's backlog; Digital Platform, Clinical Platform, Interoperability, Content and Tool Validations are queries on the on-prem DHP.Vault project; Service Platform and IEN (Capabilities) come from the Windchill exports named like their keys “S&amp;S IT” and “ECP”.</li><li>Release rules: Digital Platform — name from the Area Path, number from the Iteration Path. Interoperability — Type of Release from the Area Path segment after “IOCC”, name from the Title. Others — a “Release x.y.z” path segment. Digital Platform and Interoperability are matched to QMS-0025 Features fuzzily; the best Feature counts at the threshold.</li><li>Each stream is a row with its sources under it, each with its role (▾ / ▸ folds them). Digital Platform reads its Release query and counts by its milestone dates (Completed: the DDT Date; Supported: a milestone Done).</li><li><strong>＋ Add stream…</strong> (Tool Owner, “Change the stream mapping”) adds a stream without a new version of the app: a name, its source (an Azure DevOps query connection or a Windchill export named like the stream) and one of the app's release rules. It gets its Release page, its Pulse Check line, the Dashboard counts and the Monthly pack like every stream, and is kept in the shared setup in Git ({customStreamsFile}).</li><li>The mapping is shared with everyone through Git (azure-views.json); roles with “Manage shared settings” change it. Everyone else only enters their PAT per server.</li></ul>}
      action={<div className="button-row"><button type="button" className="ghost" disabled={Boolean(streamEditor.why)} title={streamEditor.why || 'Add a stream'} onClick={streamEditor.add}>＋ Add stream…</button>{canManageStreams && candidates.length > 0 && <button type="button" className="ghost" disabled={Boolean(removeBlocked)} title={removeBlocked || undefined} onClick={() => setCleaning(true)}>Clean up duplicates… ({candidates.length})</button>}{canManageStreams && git?.connected && !git.readOnly && !azure.isSample && <button type="button" className="ghost" title="Write this browser's stream mapping to the shared setup in Git now; every other user gets it at their next start" onClick={() => void shareMapping('stream mapping')}>Save stream mapping to Git</button>}{mapping.some((row) => !row.profile && row.preset && !row.timeWriting && presetHasPat(row.preset)) && <button type="button" className="primary" onClick={() => { for (const row of mapping) if (!row.profile && row.preset && !row.timeWriting && presetHasPat(row.preset)) setUpStream(row.preset) }}>Set up all with saved PATs</button>}<label className="inline-select">Fuzzy match threshold<input type="number" min={1} max={100} step={1} value={threshold} disabled={!canManage} aria-label="Fuzzy match threshold (%)" onChange={(event) => { const value = Math.round(Number(event.target.value)); if (value >= 1 && value <= 100) store.update((draft) => { draft.releaseSourceSettings = { ...normalizeReleaseSourceSettings(draft.releaseSourceSettings), matchThreshold: value }; return draft }) }} />%</label></div>}>
      {canManageStreams && git?.connected && git.dirty && <GitSyncBar git={git} />}
      <WriteBlocked reason={streamEditor.why ? `＋ Add stream…, Edit and Remove of an added stream: ${streamEditor.why}` : ''} />
      {streamEditor.notices}
      {!canManageStreams && <Notice tone="info">The stream mapping (servers, projects and queries of Digital Platform, Clinical Platform, Interoperability, Content / Model Releases, Tool Validations and Digital Platform's data sets, and the Windchill folder filter of Content / Model Releases) is set by the Tool Owner (CON-93) and comes from Git: changes made here are replaced by the shared mapping at the next start. Enter your PAT per server above.</Notice>}
      {canManageStreams && <Notice tone="info">Changes you make to the stream mapping are saved to the shared setup in Git right away and replace every other user's mapping at their next start.</Notice>}
      <div className="azure-table"><table><thead><tr><th>Stream</th><th>Role</th><th>In use</th><th>Server · project</th><th>Query</th><th>Rule</th><th>Epics to match</th><th>Status</th><th /></tr></thead><tbody>
        {groups.filter((group) => !stream || group.key === stream).flatMap((group) => {
          const open = !folded.includes(group.key), [groupTone, groupLabel] = groupStatus(group.rows), added = group.added
          // STR-26: a copy of a built-in stream (Duplicate stream…) is shown as the built-in stream is: no badge, no rule
          // line, Epics with Choose… (its Edit), and Edit / Remove in its ⋯.
          const copy = Boolean(added && group.stream?.copyOf && defaultStreams.some((entry) => entry.name === group.stream?.copyOf))
          const parent = <tr key={`stream:${group.key}`} className="stream-parent" data-stream={group.key}>
            <td><button type="button" className="text-button stream-toggle" aria-expanded={open} aria-label={`${open ? 'Fold' : 'Show'} the sources of ${group.label}`} onClick={() => setFolded(open ? [...folded, group.key] : folded.filter((key) => key !== group.key))}>{open ? '▾' : '▸'}</button><strong>{group.label}</strong>{group.stream?.custom && !copy && <Pill tone="info">Added by the Tool Owner</Pill>}{group.stream?.copyOf && !copy && <small className="muted">Duplicate of {streamLabel(group.stream.copyOf)}</small>}</td>
            <td colSpan={5}><small className="plain">{group.rows.length} source{group.rows.length === 1 ? '' : 's'}: {group.rows.map(roleText).join(' · ')}</small>{added && !copy && group.stream && <small className="muted">{ruleOf(group.stream)?.label ?? group.stream.rule} · Feature matching: {group.stream.source === 'azure' ? added.fuzzy ? 'Fuzzy (percentage)' : 'Exact' : 'Release name and number'}{added.aliases?.length ? ` · Earlier names: ${added.aliases.join(', ')}` : ''}</small>}</td>
            <td>{copy && added && group.stream ? <><small className="plain">{epicsText(group.stream.epics ?? [])}</small> <button type="button" className="ghost" aria-label={`Epics to match ${group.label} Features in`} disabled={Boolean(streamEditor.why)} title={streamEditor.why || undefined} onClick={() => streamEditor.edit(added)}>{canManageStreams ? 'Choose…' : 'View'}</button></> : group.stream ? epicsCell(group.key, group.stream.custom ? group.stream.epics ?? [] : undefined) : <span className="muted">—</span>}</td>
            <td><Pill tone={groupTone}>{groupLabel}</Pill></td>
            <td><div className="button-row nowrap">{added && !copy && <><button type="button" className="ghost" disabled={Boolean(streamEditor.why)} title={streamEditor.why || `Change or rename ${added.name}`} onClick={() => streamEditor.edit(added)}>Edit</button><button type="button" className="text-button danger-text" disabled={Boolean(streamEditor.why)} title={streamEditor.why || `Remove ${added.name}`} onClick={() => streamEditor.remove(added)}>Remove</button></>}
              {group.stream && (() => { const source = group.stream, blocked = streamEditor.duplicateWhy(source); return <ViewActions label={group.label} items={[...(copy && added ? [{ key: 'edit', label: 'Edit…', disabled: Boolean(streamEditor.why), title: streamEditor.why || `Change or rename ${added.name}`, onClick: () => streamEditor.edit(added) }, { key: 'remove', label: 'Remove…', danger: true, disabled: Boolean(streamEditor.why), title: streamEditor.why || `Remove ${added.name}`, onClick: () => streamEditor.remove(added) }] : []), ...(source.source === 'azure' ? [{ key: 'sources', label: 'Further sources…', disabled: !canManageStreams, title: canManageStreams ? `Add an Azure DevOps connection, a Windchill export or a manual upload to ${group.label}'s counts` : 'Only a Tool Owner (“Change the stream mapping”) changes the sources of a stream', onClick: () => setSourcesFor(source.name) }] : []), { key: 'duplicate', label: 'Duplicate stream…', disabled: Boolean(blocked), title: blocked || `A new stream with the rules and settings of ${group.label}`, onClick: () => streamEditor.duplicate(source) }]} /> })()}</div></td>
          </tr>
          return [parent, ...(open ? group.rows.map((row) => { const [tone, label] = row.profile ? statusTone(row.profile) : ['warning' as Tone, row.windchill ? 'Windchill export' : 'Not mapped']; const status = row.profile ? connectionStatus[row.profile.id] : undefined
          // CMR-03: the folder filter row — a summary and Edit… for the Tool Owner (streams.manage), read only for everyone else.
          // STR-32: IEN's Pulse Check source — a summary and Edit… for the Tool Owner (streams.manage), read only for everyone else.
          if ('ienPulse' in row) { const fromEpics = ienPulseSetting(store.state.releaseSourceSettings).source !== 'windchill'; return <tr key={row.name} className="stream-source ien-pulse-row" data-stream={group.key} data-source={row.name}>
            <td><small>Pulse Check source</small></td>
            <td><small className="plain stream-role">{roleText(row)}</small></td>
            <td><span className="muted">—</span></td>
            <td><small className="plain">{fromEpics ? 'QMS-0025 board (Time Writing connection)' : 'Windchill exports'}</small></td>
            <td>—</td>
            <td><small className="plain">{row.rule}</small></td>
            <td><span className="muted">—</span></td>
            <td><Pill tone={fromEpics ? 'open' : 'neutral'}>{fromEpics ? 'Epics' : 'Default'}</Pill></td>
            <td><div className="button-row nowrap">{canManageStreams ? <button type="button" className="ghost" aria-label={`Edit where Pulse Check counts ${group.label} from`} onClick={() => setIenEdit(true)}>Edit…</button> : <small className="muted">Set by the Tool Owner</small>}</div></td>
          </tr> }
          if ('modelReleases' in row) { const set = Boolean(normalizeReleaseSourceSettings(store.state.releaseSourceSettings).modelReleases?.folders?.length); return <tr key={row.name} className="stream-source model-releases-row" data-stream={group.key} data-source={row.name}>
            <td><small>Model releases from Windchill</small></td>
            <td><small className="plain stream-role">{roleText(row)}</small></td>
            <td><span className="muted">—</span></td>
            <td><small className="plain">Windchill export “{sitStream().name}”</small></td>
            <td>—</td>
            <td><small className="plain">{row.rule}</small></td>
            <td><span className="muted">—</span></td>
            <td><Pill tone={set ? 'open' : 'warning'}>{set ? 'Folder filter set' : 'Not set'}</Pill></td>
            <td><div className="button-row nowrap">{canManageStreams ? <button type="button" className="ghost" onClick={() => setModelEdit(true)}>Edit…</button> : <small className="muted">Set by the Tool Owner</small>}</div></td>
          </tr> }
          return <tr key={'extra' in row && row.extra ? `${row.name}:${row.profile!.id}` : row.name} className="stream-source" data-stream={group.key} data-source={'extra' in row && row.extra ? `${row.name}:${row.profile!.id}` : row.name}>
          <td>{row.profile ? <small>{viewNameOf(row.profile)}</small> : <small className="muted">{expectedName(row)}</small>}{row.timeWriting && row.profile && !azure.creatorEmail && <small className="warning-text">Work email missing: save your token under Connections</small>}</td>
          <td><small className="plain stream-role">{roleText(row)}</small></td>
          <td>{(() => { const used = row.windchill ? null : usage(row.profile); return used ? <><Pill tone={used[0]}>{used[1]}</Pill> <small className="muted">{used[2]}</small></> : <span className="muted">—</span> })()}</td>
          <td>{row.windchill ? <small className="plain">Windchill export “{row.name}”</small> : row.where ? <small className="plain">{row.where}</small> : <span className="muted">—</span>}</td>
          <td>{row.windchill ? '—' : row.query ? <span className="query-chip" title={row.query}>Query</span> : row.timeWriting ? <small>Team Epic backlog</small> : <span className="muted">—</span>}</td>
          <td><small className="plain">{row.rule}</small></td>
          <td><span className="muted">—</span></td>
          <td>{row.windchill ? <small className="muted">Import on the Windchill page</small> : <><Pill tone={tone}>{label}</Pill>{status?.message && <small>{status.message}</small>}</>}</td>
          <td><div className="button-row nowrap">
            {!row.windchill && !row.profile && row.preset && <button type="button" className="primary" onClick={() => setUpStream(row.preset!)}>Set up</button>}
            {!row.windchill && !row.profile && !row.preset && canManageStreams && <button type="button" className="primary" onClick={() => { setFormError(''); setToolAdd(toolStream && (row.name === toolStream.name || ('toolDocuments' in row && row.toolDocuments)) ? {} : null); setForm('toolDocuments' in row && row.toolDocuments ? { ...empty('release-source'), name: 'Tool Validations Signed documents', viewName: 'Tool Validations Signed documents', showInMenu: false } : addAsOf(row) ? { ...empty('release-source'), name: addAsOf(row)!, viewName: addAsOf(row)!, showInMenu: false } : { ...empty('release-source'), name: row.name, viewName: row.name, showInMenu: true }) }}>Add query</button>}
            {row.profile && <button type="button" className="ghost" disabled={status?.state === 'busy' || fetchingAll} onClick={() => void azure.fetchConnection(row.profile!.id)}>Fetch</button>}
            {row.profile && (canManageStreams || row.timeWriting) && <button type="button" className="ghost" onClick={() => edit(row.profile!)}>Edit</button>}
            {/* CON-155: a stream's connection is removed from its row here, for everyone (CON-109, CON-110), with the consequence. */}
            {row.profile && 'streamRow' in row && row.streamRow === true && <ViewActions label={`Shared view ${viewNameOf(row.profile)}`} items={[
              { key: 'remove', label: 'Remove for everyone…', disabled: Boolean(removeBlocked), title: removeBlocked || 'Remove this connection of the stream from the shared setup in Git for everyone (a backup is kept; Removed connections can restore it)', onClick: () => setRemoving({ view: row.profile!, mode: 'remove' }) },
              { key: 'delete', label: 'Delete for everyone…', danger: true, disabled: Boolean(removeBlocked), title: removeBlocked || 'Remove this connection of the stream for everyone and delete its data files in Git', onClick: () => setRemoving({ view: row.profile!, mode: 'delete' }) },
            ]} />}
          </div></td>
        </tr> }) : []), ...(open && group.stream ? furtherRows(group.stream, group.label) : [])]
        })}
      </tbody></table></div>
      {removeBlocked && roles.length > 0 && <WriteBlocked reason={`Remove / Delete for everyone (⋯ of a stream’s connection): ${removeBlocked}`} />}
    </Panel>}
    {show('mapping') && streamEditor.dialogs}
    {/* SET-29, AR-051: the Epics to match Features in of one stream, from its row. */}
    {modelEdit && <ModelReleaseSettingsDialog store={store} onClose={() => setModelEdit(false)} />}
    {sourcesFor && (() => { const def = allStreams().find((entry) => entry.name === sourcesFor); return def ? <StreamSourcesDialog store={store} stream={def} profiles={connectionProfiles} windchill={store.state.windchillSources} onClose={() => setSourcesFor(null)} /> : null })()}
    {ienEdit && <IenPulseSourceDialog store={store} items={azure.items} onClose={() => setIenEdit(false)} />}
    {epicsFor && <Modal title={`Epics to match ${streamLabel(epicsFor)} Features in`} eyebrow="STREAMS · STREAM MAPPING" form={false} onClose={() => setEpicsFor(null)}>
      <FeatureEpicsPanel store={store} items={azure.items} canManage={canManage} fixed={epicsFor} />
      <div className="modal-actions"><button type="button" className="primary" onClick={() => setEpicsFor(null)}>Done</button></div>
    </Modal>}
    {show('mapping') && !stream && <ConnectionPresetsPanel git={git} canManageStreams={canManageStreams} viewingAs={viewingAs} isSample={azure.isSample} connections={presetConnections} />}
    {show('mapping') && !stream && <ToolQueriesPanel store={store} profiles={connectionProfiles} canManage={canManageStreams} />}
    {show('mapping') && !stream && git && <RemovedConnections git={git} azure={azure} canShare={canManageStreams} />}
    {show('mapping') && !stream && <NamingPatternsPanel store={store} canManage={canManageStreams} />}
    {show('epics') && <FeatureEpicsPanel store={store} items={azure.items} canManage={canManage} />}
    {show('bulk') && <BulkEpicsPanel store={store} items={azure.items} canManage={canManage} git={git} />}
    {show('bulk') && canManage && ['DP', ...dpCopyNames()].map((name) => <DpBulkDatesPanel key={name} stream={name} store={store} profiles={connectionProfiles} canManage={canManage} git={git} />)}
    {show('bulk') && canManage && ['DP', ...dpCopyNames()].map((name) => <DpMilestoneSprintsPanel key={name} stream={name} store={store} canManage={canManage} git={git} />)}
    {show('views') && <Panel className="connection-panel" eyebrow="STEP 3" title="Other views" info="Any other Azure DevOps view: custom queries, backlog views and background sources. Each is saved as soon as it is fetched (an empty Time Writing result never replaces saved data without asking). Nothing is written to Azure DevOps when fetching. Connections on a server with a PAT need no PAT of their own."
      action={<div className="button-row"><button type="button" className="ghost" onClick={() => { setFormError(''); setForm(empty(connectionProfiles.some((profile) => profile.role === 'time-tracking') ? 'reference' : 'time-tracking')) }}>＋ Add connection</button><button type="button" className="primary" disabled={!connectionProfiles.length || fetchingAll || busy} onClick={() => { setFetchingAll(true); void azure.fetchAll().finally(() => setFetchingAll(false)) }}>{fetchingAll ? 'Fetching all…' : 'Fetch all'}</button></div>}>
      {otherPresets.length > 0 && <div className="preset-list">{otherPresets.map((preset) => <div className="preset-row" key={preset.key}>
        <div><strong>{preset.viewName || preset.name}</strong><small>{preset.serverUrl ? `${preset.serverUrl.replace('https://', '')}/${preset.organization}` : `dev.azure.com/${preset.organization}`} · {preset.project}{preset.team ? ` · team ${preset.team}` : ''}</small></div>
        <Pill tone={presetHasPat(preset) ? 'info' : 'warning'}>{presetHasPat(preset) ? 'PAT on server' : 'Needs PAT'}</Pill>
        <div className="button-row nowrap"><button type="button" className="primary" onClick={() => setUpStream(preset)}>Set up</button><button type="button" className="text-button" onClick={() => { const next = [...dismissed, preset.key]; setDismissed(next); saveDismissedPresets(next) }}>Dismiss</button></div>
      </div>)}</div>}
      {extras.length > 0 && keep && <Notice tone="warning">{timeWriting.length} Time Writing (QMS-0025) connections: only “{keep.reason}” is used; {extras.map((profile) => `“${profile.reason}”`).join(', ')} {extras.length === 1 ? 'is a duplicate' : 'are duplicates'}. <button type="button" className="text-button" disabled={Boolean(streamsBlocked)} title={streamsBlocked || undefined} onClick={() => void removeDuplicates()}>Keep “{keep.reason}”, remove the other{extras.length === 1 ? '' : 's'}</button></Notice>}
      {keep && twins.map((profile) => <Notice key={profile.id} tone="warning">“{profile.reason}” reads the same backlog as the Time Writing connection “{keep.reason}”. If “{profile.reason}” loads and “{keep.reason}” does not, <button type="button" className="text-button" disabled={Boolean(streamsBlocked)} title={streamsBlocked || undefined} onClick={() => void switchTimeWriting(profile)}>use “{profile.reason}” as Time Writing and remove “{keep.reason}”</button>.</Notice>)}
      {/* CON-155: true for every row — a row that is part of the shared Stream mapping file is not the person's alone. */}
      {others.some(isStreamMapping)
        ? <Notice tone="info" className="own-views-note">Rows marked <strong>Only you</strong> are your Other views: they are kept in Git in a file of your own ({otherViewsPath(azure.creatorEmail) || 'other-views/<your work email>.json — save your Azure DevOps token in My settings'}) and only you see them. Rows marked <strong>Shared with everyone</strong> are not yours alone: they are part of the shared Stream mapping file (azure-views.json) — a further Time Writing connection or a further connection of a data set — and everyone has them. The Stream mapping above is shared with everyone.</Notice>
        : <Notice tone="info" className="own-views-note">These are <strong>your</strong> Other views: they are kept in Git in a file of your own ({otherViewsPath(azure.creatorEmail) || 'other-views/<your work email>.json — save your Azure DevOps token in My settings'}) and only you see them. The Stream mapping above is shared with everyone.</Notice>}
      {cleanup && <Notice tone={cleanup.tone}>{cleanup.text}</Notice>}
      {streamsBlocked && (extras.length > 0 || twins.length > 0 || others.some((profile) => profile.role === 'backlog-view')) && <WriteBlocked reason={`Use as Time Writing, remove duplicates: ${streamsBlocked}`} />}
      {others.length > 0 && removeBlocked && <WriteBlocked reason={`Remove / Delete for everyone: ${removeBlocked}`} />}
      {others.length ? <div className="azure-table"><table className="connection-table"><thead><tr><th>Connection</th><th>Used for</th><th>Organization / project</th><th>Query</th><th>Status</th><th /></tr></thead><tbody>{others.map((profile) => {
        const parts = splitAzureUrl(profile.url, profile.baseUrl), [tone, label] = statusTone(profile), status = connectionStatus[profile.id]
        const active = profile.role === 'time-tracking' && profile.id === activeConnectionProfileId
        return <tr key={profile.id}>
          <td><strong>{profile.reason}</strong>{isStreamMapping(profile) ? <Pill tone="info">Shared with everyone</Pill> : <Pill tone="neutral">Only you</Pill>}{active && <small>Active Time Writing source</small>}<small>{showsInMenu(profile) ? `In menu as “${viewNameOf(profile)}”` : 'Hidden from menu (backend only)'}</small></td>
          <td>{roleLabel[profile.role]}{byTypeOf(profile.id) && <small className="by-type">By type: {byTypeOf(profile.id)}</small>}</td>
          <td>{parts.baseUrl.replace('https://', '')}{profile.baseUrl && <Pill tone="info">On-prem</Pill>}<small>{parts.project}{parts.team ? ` · team ${parts.team}` : ''}{profile.apiVersion ? ` · API ${profile.apiVersion}` : ''}</small></td>
          <td>{profile.query ? <span className="query-chip" title={profile.query}>Custom query</span> : <small>{profile.role === 'time-tracking' || profile.role === 'backlog-view' ? 'Team Epic backlog' : 'Default'}</small>}</td>
          <td><Pill tone={tone}>{label}</Pill><small>{status?.message ?? lastFetch(profile)}</small></td>
          <td><div className="button-row nowrap"><button type="button" className="ghost" disabled={status?.state === 'busy' || fetchingAll} onClick={() => void azure.fetchConnection(profile.id)}>Fetch</button><button type="button" className="ghost" disabled={status?.state === 'busy' || fetchingAll} onClick={() => void azure.testConnection(profile.id)}>Test</button>{profile.role === 'backlog-view' && <button type="button" className="ghost" disabled={status?.state === 'busy' || fetchingAll || busy || Boolean(streamsBlocked)} title={streamsBlocked || undefined} onClick={() => void switchTimeWriting(profile)}>Use as Time Writing</button>}<button type="button" className="ghost" onClick={() => edit(profile)}>Edit</button><button type="button" className="ghost" title="New connection with the same settings and PAT" onClick={() => clone(profile)}>Clone</button><button type="button" className="text-button" onClick={async () => { if (isOtherView(profile)) { setRemovingOwn(profile); return } if (await askConfirm({ eyebrow: 'SETTINGS · CONNECTIONS', title: 'Remove this connection?', body: `“${profile.reason}” is removed from this browser. Its PAT is not revoked in Azure DevOps.`, action: 'Remove connection', danger: true })) azure.removeConnection(profile.id) }}>Remove</button><ViewActions label={`Shared view ${viewNameOf(profile)}`} items={[
            { key: 'remove', label: 'Remove for everyone…', disabled: Boolean(removeBlocked), title: removeBlocked || 'Remove this view from the shared setup in Git for everyone (a backup is kept; Removed connections can restore it)', onClick: () => setRemoving({ view: profile, mode: 'remove' }) },
            { key: 'delete', label: 'Delete for everyone…', danger: true, disabled: Boolean(removeBlocked), title: removeBlocked || 'Remove this view for everyone and delete its data files in Git', onClick: () => setRemoving({ view: profile, mode: 'delete' }) },
          ]} /></div></td>
        </tr>
      })}</tbody></table></div>
        : otherPresets.length ? null : <EmptyState title="No other views." detail="Time Writing and the streams are in the Stream mapping above; add any other view here." />}
      {removingOwn && <RemoveOwnOtherView view={removingOwn} git={git} azure={azure} onClose={() => setRemovingOwn(null)} onDone={(result) => { setRemovingOwn(null); setCleanup(result) }} />}
    </Panel>}
    {show('views') && <UnassignedOtherViews git={git} azure={azure} admin={canAssignOtherViews} viewingAs={viewingAs} people={people} />}
    {/* SET-29, AR-055: Demo data — the synthetic sample and, for the holders of “Shared setup in Git”, Reset synthetic MVP data. */}
    {show('sample') && <Panel className="connection-panel" eyebrow="DEMO" title="Demo data" info="Load synthetic sample dataset replaces the cached Time Writing data and release source with a generated dataset, without reading from or writing to Azure DevOps. Reset synthetic MVP data replaces the planning data in this browser with the synthetic MVP data.">
      <div className="button-row"><button type="button" className="ghost" disabled={busy} onClick={async () => { if (azure.saved.length && !azure.isSample && !(await askConfirm({ eyebrow: 'SETTINGS · SAMPLE DATA', title: 'Replace the saved data with the sample?', body: 'The saved Azure cache is replaced with a synthetic sample dataset. Export a JSON backup first if you need the current data.', action: 'Load sample dataset', danger: true }))) return; void azure.loadSampleData() }}>Load synthetic sample dataset</button>
        {/* OI-09: confirmed first and recorded in History. */}
        {onResetDemo && <button className="danger-button" onClick={async () => { if (await askConfirm({ eyebrow: 'SETTINGS · SAMPLE DATA', title: 'Reset to the synthetic MVP data?', body: 'The planning data in this browser is reset to the synthetic MVP data: your periods, capacity, resources and History here are replaced, and the fetched Azure DevOps data is cleared until the next fetch (connections and PATs are kept). If Git storage is connected, the change is only shared when someone saves it to Git.', action: 'Reset synthetic MVP data', danger: true })) onResetDemo() }}>Reset synthetic MVP data</button>}</div>
    </Panel>}
    {/* CON-155: outside the sections too — opened from a Stream mapping row and from Other views; for a stream's connection it names the consequence. */}
    {cleaning && git && <CleanupConnections candidates={candidates} git={git} azure={azure} blocked={removeBlocked} whereOf={whereOf} lastFetch={lastFetch} onClose={() => setCleaning(false)} onDone={(result) => { recordJob(`cleanup:${Date.now()}`, 'Clean up duplicate connections', { text: result.text, failed: result.tone !== 'success' }); setCleaning(false) }} />}
    {removing && git && <RemoveViewForEveryone view={removing.view} mode={removing.mode} git={git} azure={azure} consequence={removalConsequence(removing.view)} onClose={() => setRemoving(null)} onDone={(result) => { recordJob(`view-removed:${removing.view.id}`, `${removing.mode === 'delete' ? 'Delete' : 'Remove'} for everyone · ${viewNameOf(removing.view)}`, { text: result.text, failed: result.tone !== 'success' }); setRemoving(null); setCleanup(result) }} />}
    {/* CON-153: the question before a save that takes a connection out of its stream or changes a role. Cancel keeps the editor and saves nothing. */}
    {asking && form && <Modal title={`Change the stream or role of “${asking.name}”?`} eyebrow="AZURE DEVOPS · STREAM MAPPING" form={false} onClose={() => setAsking(null)}>
      <SettingsSummary rows={[['Connection', asking.name], ['Stream and role now', asking.now], ['After the save', asking.after]]} />
      <p><strong>What will happen</strong></p>
      <ul className="role-consequences">{asking.consequences.map((line) => <li key={line}>{line}</li>)}
        {asking.kept && <li>The change is saved on this computer, where the connection becomes one of your Other views. The shared Stream mapping in Git (azure-views.json) keeps “{asking.name}” as it is now, so other people still have it in its stream, and the shared mapping is applied on this computer again at the next start. To take it out of the stream for everyone, use Remove for everyone… on its Stream mapping row.</li>}
      </ul>
      <div className="modal-actions"><button type="button" className="ghost" autoFocus onClick={() => setAsking(null)}>Cancel</button><button type="button" className="primary" onClick={() => { setAsking(null); submit(undefined, true) }}>{asking.action}</button></div>
    </Modal>}
    {/* The connection editor, outside the sections: Edit / Add query / Set up open it from Stream mapping and Other views alike (KI fix). */}
      {form && <Modal title={form.id ? `Edit “${connectionProfiles.find((profile) => profile.id === form.id)?.reason ?? form.name}”` : clonedFrom ? `Clone of “${clonedFrom}”` : 'New connection'} eyebrow={`AZURE DEVOPS · ${roleLabel[form.role].toUpperCase()}`} wide form onClose={() => { setForm(null); setFormError(''); setToolAdd(null) }}><form className="connection-editor" onSubmit={submit}>
        {clonedFrom ? <Notice>All settings and the PAT of “{clonedFrom}” are copied. Change the name and what differs (query, project, team, …), then Save and refresh data. “{clonedFrom}” itself is not changed.</Notice> : !form.id && form.organization && <Notice>Pre-filled settings: enter your PAT, change anything else if needed, then Save and Test.</Notice>}
        <RequiredLegend />
        <div className="connection-form">
          <label><span className="field-label">Name<RequiredMark /></span><input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. QMS-0025, Digital Platform, CP Releases" /></label>
          <label>View name<input value={form.viewName} maxLength={80} onChange={(event) => setForm({ ...form, viewName: event.target.value })} placeholder={form.name.trim() || 'Same as the connection name'} /><small>Name in the Azure DevOps menu and on its tab, e.g. QMS-0025.</small></label>
          <label className="checkbox-label menu-toggle"><input type="checkbox" checked={form.showInMenu} onChange={(event) => setForm({ ...form, showInMenu: event.target.checked })} />Show in menu<small>Off: used only in the background (data, releases, documents), not listed as a view.</small></label>
          <label>Used for<select value={form.role} onChange={(event) => { const role = event.target.value as AzureConnectionRole; setForm({ ...form, role, showInMenu: defaultShowInMenu(role) }) }}>{(Object.keys(roleLabel) as AzureConnectionRole[]).map((role) => <option key={role} value={role}>{roleLabel[role]}</option>)}</select></label>
          <label><span className="field-label">Server<RequiredMark /></span><select required value={formServerKey} onChange={(event) => { const server = servers.find((entry) => entry.key === event.target.value); if (server) setForm({ ...form, serverUrl: server.serverUrl, organization: server.organization }) }}><option value="" disabled>Choose a server…</option>{servers.map((server) => <option key={server.key} value={server.key}>{server.label}{server.hasPat ? '' : ' (no PAT yet)'}</option>)}</select><small>Only servers from Step 1, so the right PAT is used. A new server is added in Step 1 with its PAT.</small></label>
          <label><span className="field-label">Project<RequiredMark /></span><input required list="server-projects" value={form.project} onChange={(event) => setForm({ ...form, project: event.target.value })} placeholder="Project name" /><datalist id="server-projects">{(servers.find((server) => server.key === formServerKey)?.projects ?? []).map((project) => <option key={project} value={project} />)}</datalist></label>
          {(form.role === 'time-tracking' || form.role === 'backlog-view') && <label><span className="field-label">Team{!form.query.trim() && <RequiredMark />}</span><input value={form.team} aria-required={!form.query.trim()} onChange={(event) => setForm({ ...form, team: event.target.value })} placeholder="Team whose Epic backlog is read" /><small>Not needed when a query is set.</small></label>}
          <label>API version<input value={form.apiVersion} onChange={(event) => setForm({ ...form, apiVersion: event.target.value })} placeholder="Automatic" /><small>Leave empty to detect it: 7.1, then 6.0 and 5.0 for older Azure DevOps Server.</small></label>
          <label><span className="field-label">PAT for this server{!formServerPat && !formOwnPat && <RequiredMark />}</span><input type="password" autoComplete="off" required={!formServerPat && !formOwnPat} value={form.pat} onChange={(event) => setForm({ ...form, pat: event.target.value })} placeholder={form.role === 'time-tracking' ? 'Work Items (Read & Write)' : 'Work Items (Read)'} /><small>{formServerPat ? 'Leave empty: the saved server PAT is used. ' : formServerChanged ? 'The server changed: enter the PAT for this server (the PAT of the other server is never used here). ' : form.id ? 'Leave empty to keep the saved one. ' : clonedFrom ? `Leave empty to use the PAT of “${clonedFrom}”. ` : ''}One PAT per server: it is used by every connection on the same server.</small></label>
          {form.role === 'time-tracking' && <p className="muted">Your work email is read from the token{azure.creatorEmail ? <> (now {azure.creatorEmail})</> : ''}.</p>}
          <label className="query-field">Query (WIQL)<textarea rows={4} spellCheck={false} value={form.query} onChange={(event) => setForm({ ...form, query: event.target.value })} placeholder={queryPlaceholder[form.role]} /><small>A flat query: SELECT … FROM WorkItems WHERE …. Only the WHERE clause is used; results are read in pages. {form.role === 'time-tracking' || form.role === 'backlog-view' ? '' : 'Empty uses the default shown.'}</small></label>
        </div>
        {toolAdd && toolCategory && <fieldset className="pgb-kinds"><legend>Category<RequiredMark /></legend>
          {(['tools', 'documents'] as const).map((role) => { const taken = takenBy[role] ? `Tool Validations already has a ${toolRoleLabel[role]} query (“${takenBy[role]}”): change the roles in Tool Validations queries below.` : ''; return <div key={role} className="pgb-kind"><label className="check" title={taken || undefined}><input type="radio" name="tool-query-category" required disabled={Boolean(taken)} aria-describedby={`tool-query-category-${role}`} checked={toolCategory.role === role} onChange={() => { setToolAdd({ picked: role }); setFormError('') }} />{toolRoleLabel[role]}</label><small id={`tool-query-category-${role}`}>{taken || (role === 'tools' ? 'One row per tool: the master list and Completed. Only a Tool List query feeds the master list.' : 'One row per document, its Parent the tool’s work item ID, with the approver slots: Supported. Never added to the master list.')}</small></div> })}
          <small className="muted">{toolCategory.picked ? 'Chosen by you.' : `Pre-selected ${toolCategory.guess.how === 'name' ? 'by its name (documents, signed)' : toolCategory.guess.how === 'columns' ? 'by its columns (Parent and approver slots)' : 'as the Tool List (its name and columns do not say documents)'}: check it before saving.`}</small>
        </fieldset>}
        <Notice>{roleUse[form.role]}</Notice>
        {formError && <Notice tone="error">{formError}</Notice>}
        <div className="button-row"><button className="primary">Save and refresh data</button><button type="button" className="ghost" onClick={() => { setForm(null); setFormError(''); setToolAdd(null) }}>Cancel</button></div>
      </form></Modal>}
  </section>
}

// Your work email (CON-82, CON-259): read from your Azure DevOps token, kept on this computer; it is never typed.
function WorkEmailPanel({ email, onDetect }: { email: string; onDetect: () => Promise<{ tone: 'ok' | 'warning' | 'error'; text: string }> }) {
  const [note, setNote] = useState<{ tone: 'ok' | 'warning' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const detect = async () => { setBusy(true); setNote(null); try { setNote(await onDetect()) } finally { setBusy(false) } }
  return <Panel className="connection-panel" eyebrow="YOU" title="Your work email" action={<button type="button" className="ghost" disabled={busy} onClick={() => void detect()}>{busy ? 'Reading…' : 'Read again from my token'}</button>} info="The email Azure DevOps has for the owner of your token. It tells the app who you are: your access role, My Tasks [Board], the Time Writing prompts and who new Features are assigned to. It is read when you save the token of the Time Writing server and cannot be typed. It is kept on this computer only — never in a connection, the stream mapping or the shared setup in Git — so updates, Force Update and Git syncs do not change it.">
    {email ? <SettingsSummary rows={[['Work email', email]]} /> : <Notice tone="warning">Not known yet: save your Azure DevOps token under Connections, and the app reads your email from it.</Notice>}
    {note && <Notice tone={note.tone === 'ok' ? 'success' : note.tone}>{note.text}</Notice>}
  </Panel>
}
