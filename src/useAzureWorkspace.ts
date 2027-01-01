import { auditActor } from './auditActor'
import { fetchProblemKind, type FetchProblem } from './setupGuide'
import { useEffect, useMemo, useRef, useState } from 'react'
import { initialWorkEmail, saveWorkEmail } from './workEmail'
import { countedTransport, guardSampleWrites, isCloudBase, type AzureConfig, type AzureTransport } from './azureClient'
import { withoutSample } from './capacity'
import { dependencyFields, fetchAzureWorkItems, mapAzureWorkItem, mergeAzureWorkItems, parseAzureProjectUrl, readFields, savedBoard, sameAzureScope, type AzureFetchResult } from './azureRead'
import type { PageProps } from './pages/types'
import type { AppState, AzureWorkItem } from './domain'
import { loadAzurePat, saveAzurePat, forgetAzurePat, listAzureConnectionProfiles, loadAzureConnectionProfile, saveAzureConnectionProfile, forgetAzureConnectionProfile, composeAzureUrl, collectionUrlFrom, type AzureConnectionProfile, type AzureConnectionProfileSummary, type AzureConnectionRole, loadServerPat, saveKnownServer, saveServerPat, serverKey, tokenOnServer } from './azureCredentials'
import { normalizeReleaseSourceSettings } from './releaseSettings'
import { approvalDateFrom, checkWorkItemQuery, defaultReleaseQuery, fetchReleaseSource, projectQuery, runWorkItemQuery, withAncestors } from './releaseQuery'
import { utcMonthKey } from './businessTime'
import { fetchAllOrder, fetchAllResult, notReached, onPremAtStart, onPremResult } from './fetchOrder'
import { planServerMove, type ServerPlace } from './serverEdit'
import { streamOfProfile } from './streams'
import { columnName, pickFields, queryLayout } from './queryView'
import { duplicateOf, markResetApplied, promoteToTimeWriting, removeAllConnections } from './viewDefinitions'
import { recordJob } from './backgroundJobs'
import { connectionPresets, presetProjectUrl } from './connectionPresets'
import { forgetSpeedOf, keepSpeedOf, saveFailure, saveMeasurement, speedThresholdsOf, startGitMeasurement, startMeasurement } from './connectionSpeed'
import { gitRequestCount } from './gitStorage'

// A made-up project, so the synthetic sample can be loaded before any connection is set up; the team's own connections
// come from the presets in Git storage (connection-presets.json), never from the source code.
const defaultUrl = 'https://dev.azure.com/example-org/Example/_backlogs/backlog/Example%20Team/Epics'
// A saved connection as an Azure config: its project URL read against its own base URL (cloud or on-prem collection).
export function connectionConfig(profile: Pick<AzureConnectionProfile, 'url' | 'baseUrl' | 'apiVersion'>): AzureConfig {
  return { ...parseAzureProjectUrl(profile.url, profile.baseUrl), ...(profile.apiVersion ? { apiVersion: profile.apiVersion } : {}) }
}

// Query views keep the query's selected columns (named as Azure DevOps names them) and its sort order.
// Columns of a query view: the query's SELECT list resolved against the project's field list (display names for
// headings), its ORDER BY, and any SELECT entries that are not fields of this project.
async function viewLayout(config: AzureConfig, pat: string, query: string, transport?: AzureTransport) {
  const { names, types } = await readFields(config, pat, transport)
  const { columns, orderBy, unresolved } = queryLayout(query, names)
  return { columns: columns.map((ref) => ({ ref, name: columnName(ref, names), ...(types[ref] ? { type: types[ref] } : {}) })), orderBy, ...(unresolved.length ? { unresolved } : {}) }
}
const withQueryFields = (config: AzureConfig, refs: string[]) =>
  (item: { id: number; fields: Record<string, unknown>; relations?: { rel: string; url: string }[] }) => { const mapped = { ...mapAzureWorkItem(item, config), fields: { ...pickFields(item.fields, refs), ...dependencyFields(item) } }; const approvalDate = approvalDateFrom(item.fields); return approvalDate ? { ...mapped, approvalDate } : mapped }
const refsOf = (layout: { columns: { ref: string }[] }) => layout.columns.map((column) => column.ref)
// TVL-31: a new fetch keeps the Parent names read for the connection (Tool Validations' Signed documents query) until
// its next ↻ on the Tool Validations page reads them again; a Parent not read yet shows as #ID.
type SavedSource = NonNullable<AppState['azureSources']>[number]
const keepParentTitles = <T extends object>(sources: SavedSource[] | undefined, id: string, entry: T): T => { const previous = sources?.find((source) => source.connectionId === id)?.parentTitles; return previous ? { ...entry, parentTitles: previous } : entry }

export interface ConnectionStatus { state: 'busy' | 'ok' | 'error'; message: string; at?: string }
// cloneOf: the connection this one was cloned from; its saved PAT is used when no new PAT is entered.
export interface ConnectionInput { id?: string; cloneOf?: string; name: string; viewName: string; showInMenu: boolean; role: AzureConnectionRole; serverUrl: string; organization: string; project: string; team: string; pat: string; query: string; creatorEmail: string; apiVersion: string }

// Kept at the app level so navigation between connection settings and Board preserves a fetched preview.
// onFetched: told about every saved read-only fetch (the app saves on-prem ones to Git from the desktop app).
export type FetchListener = (profile: AzureConnectionProfileSummary, source: NonNullable<PageProps['store']['state']['azureSources']>[number]) => void
// gitData: a view's data saved to Git (on-prem views, Git storage connected): Load from Git, and the fallback when a
// fetch fails or this browser has no PAT. load returns what it did and the work items in the view's file (SPD-30), or
// null when Git has nothing for the view.
export interface GitDataSource { available: (id: string) => boolean; load: (id: string) => Promise<{ text: string; items: number } | null> }
export function useAzureWorkspace(store: PageProps['store'], onFetched?: { current: FetchListener | undefined }, gitData?: { current: GitDataSource | undefined }) {
  // FET-30 (M01-027): the app starts on the Time Writing connection with its own address and PAT; without one, on the
  // made-up project without any PAT — never on the PAT of a view with an address that is not its own.
  const [first] = useState(() => { const found = listAzureConnectionProfiles().find((profile) => profile.role === 'time-tracking'); return found ? loadAzureConnectionProfile(found.id) : null })
  const [projectUrl, setProjectUrl] = useState(first?.url ?? defaultUrl)
  const [team, setTeam] = useState('Example Team')
  const [connectionProfiles, setConnectionProfiles] = useState<AzureConnectionProfileSummary[]>(() => listAzureConnectionProfiles())
  const [activeConnectionProfileId, setActiveConnectionProfileId] = useState(first?.id ?? '')
  const [pat, setPat] = useState(first?.token ?? '')
  // Your work email is a setting of its own (CON-82), never taken from whichever connection happens to be first.
  const [creatorEmail, setWorkEmailState] = useState(() => initialWorkEmail())
  const setCreatorEmail = (email: string) => { const value = saveWorkEmail(email); setWorkEmailState(value); return value }
  const [role, setRole] = useState<AzureConnectionRole>('time-tracking')
  const [connectionStatus, setConnectionStatus] = useState<Record<string, ConnectionStatus>>({})
  // The last status of each connection, readable at once after a fetch (QV-63: the Release page's ↻ and Load from Git
  // turn it into their Background jobs entry).
  const lastStatus = useRef<Record<string, ConnectionStatus>>({})
  const forgetStatus = (id: string) => { const rest = { ...lastStatus.current }; delete rest[id]; lastStatus.current = rest }
  const statusFor = (id: string, status: ConnectionStatus) => { lastStatus.current = { ...lastStatus.current, [id]: status }; setConnectionStatus((current) => ({ ...current, [id]: status })) }
  const [server, setServer] = useState<Pick<AzureConfig, 'baseUrl' | 'apiVersion'>>(first ? { baseUrl: first.baseUrl, apiVersion: first.apiVersion } : {})
  const [busy, setBusy] = useState(false)
  const fetching = useRef(false)
  const [lastRefreshed, setLastRefreshed] = useState('')
  // NAV-41: why the last Time Writing fetch failed (cleared by the next successful one); App opens Get started on it.
  const [fetchProblem, setFetchProblemState] = useState<FetchProblem | null>(null)
  const setFetchProblem = (message: string | null) => setFetchProblemState(message ? { kind: fetchProblemKind(message), message, at: new Date().toISOString() } : null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  // SPD-32: why the last fetch of a connection failed in this visit — in memory only, for the Connection speed table
  // (only the time of the failure is kept on this computer); gone at its next fetch that succeeds.
  const [fetchFailures, setFetchFailures] = useState<Record<string, string>>({})
  const fetchFailed = (id: string, reason: string | null) => setFetchFailures((current) => { if (reason == null) { if (!Object.hasOwn(current, id)) return current; const next = { ...current }; delete next[id]; return next } return { ...current, [id]: reason } })
  // FET-25 (UI-STANDARDS §8): the result of a fetch or of saving the fetched data is a Background jobs entry, not a
  // notice above every page; the warnings about the data shown (preview not saved, unscoped cache, sample, a failed
  // fetch with the data kept) stay notices (DataNotices).
  const fetchResult = (key: string, label: string, text: string, failed = false) => { recordJob(`azure:${key}`, label, { text, failed }) }
  const [preview, setPreview] = useState<AzureFetchResult | null>(null)
  // NFR-12: the same config object while the connection is unchanged (it was a new object at every render, so every
  // effect keyed on it — the Sprints read for the PI pickers — ran again at every render of the app).
  const config = useMemo<AzureConfig | null>(() => { try { const parsed = connectionConfig({ url: projectUrl, ...server }); return { ...parsed, team: parsed.team || team.trim() } } catch { return null } }, [projectUrl, server, team])
  // NFR-12: the same array while the saved work items, their scope and the connection's place are unchanged, so nothing
  // that is worked out from azure.items is worked out again at every render.
  const saved = savedBoard(store.state.azureWorkItems, store.state.azureBacklogScope, config)
  const items = preview && sameAzureScope(preview.scope, config) ? preview.items : saved
  const needsScopedRefresh = Boolean((store.state.azureWorkItems?.length ?? 0) && !sameAzureScope(store.state.azureBacklogScope, config))
  // SMP-09: decided by the stored data alone — another connection selected, or a fetch waiting as a preview, does not
  // make the sample real.
  const isSample = store.state.azureBacklogScope?.sample === true
  // OI-10: every write to Azure DevOps is refused while the sample is loaded (checked in requestAzure).
  useEffect(() => { guardSampleWrites(() => isSample) })

  // Synthetic dataset for demonstrations: replaces the Azure cache and the release source; never touches Azure DevOps.
  // NFR-08: the sample (sampleData.ts) loads when asked for.
  async function loadSampleData() {
    if (!config) { setError('Enter a valid Azure DevOps project URL first.'); return }
    let loaded: typeof import('./sampleData')
    try { loaded = await import('./sampleData') } catch (failure) { setError(`The sample dataset could not be loaded: ${failure instanceof Error ? failure.message : String(failure)}`); return }
    const { sampleDataset, sampleProfiles } = loaded
    const sampleMonth = utcMonthKey()!
    const sample = sampleDataset(config, sampleMonth)
    setPreview(null); setLastRefreshed('')
    store.update((draft) => {
      draft.azureWorkItems = sample.items; draft.azureBacklogScope = { ...sample.scope, sample: true }; draft.releaseSource = { ...sample.releaseSource, sample: true }
      // Sample team structure fills only people who have no profile yet, so real mappings are never overwritten.
      // SMP-10: each is marked, so it is never written to Git (planningData) and goes with the sample (withoutSample).
      draft.resourceProfiles = { ...Object.fromEntries(Object.entries(sampleProfiles).map(([name, profile]) => [name, { ...profile, sample: true }])), ...(draft.resourceProfiles ?? {}) }
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: sample.scope.fetchedAt, actor: auditActor(), action: 'Load sample', entity: 'AzureDevOps', entityId: 'sample', detail: `${sample.items.length} synthetic work items and ${sample.releaseSource.items.length} sample release documents loaded. Nothing was read from or written to Azure DevOps.` })
      return draft
    }, true)
    setMessage(`Synthetic sample dataset loaded: ${sample.items.length} work items and ${sample.releaseSource.items.length} release documents. Refresh from Azure replaces it with real data.`); setError('')
  }

  function changeProjectUrl(next: string) {
    setProjectUrl(next); setPreview(null); setServer({})
    try { const parsed = parseAzureProjectUrl(next); if (parsed.team) setTeam(parsed.team); setActiveConnectionProfileId(''); setPat(loadAzurePat(parsed)) } catch { setPat(''); setActiveConnectionProfileId('') }
  }

  async function fetchPreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await refresh()
  }

  async function refresh() {
    if (activeConnectionProfileId && connectionProfiles.some((profile) => profile.id === activeConnectionProfileId && profile.role === 'time-tracking')) { await fetchConnection(activeConnectionProfileId); return }
    await oneAtATime('', refreshNow)
  }
  async function refreshNow(): Promise<boolean> {
    fetching.current = true; setError(''); setMessage(''); setBusy(true)
    try {
      const parsed = connectionConfig({ url: projectUrl, ...server })
      let tokenWarning = ''
      try {
        const reason = connectionProfiles.find((profile) => profile.id === activeConnectionProfileId)?.reason
        if (activeConnectionProfileId && reason) saveAzureConnectionProfile({ ...loadAzureConnectionProfile(activeConnectionProfileId), id: activeConnectionProfileId, url: projectUrl, reason, role, token: pat, ...server })
        else saveAzurePat(parsed, pat)
      } catch { tokenWarning = ' PAT could not be saved in this browser; the current-session token was used for fetching.' }
      const result = await fetchAzureWorkItems({ ...parsed, team: parsed.team || team.trim() }, pat)
      const kept = autoSave(result)
      setLastRefreshed(new Date().toISOString()); setFetchProblem(null)
      fetchResult('refresh', `Refresh from Azure · ${result.scope.team || result.scope.project}`, `${kept || `${result.items.length} work items fetched from ${result.scope.team}'s Epic backlog and saved.`}${tokenWarning}`, Boolean(kept || tokenWarning))
      return true
    } catch (failure) { const text = failure instanceof Error ? failure.message : 'Unable to fetch Azure DevOps data.'; setError(text); setFetchProblem(text); return false }
    finally { fetching.current = false; setBusy(false) }
  }

  // CON-259: the one way a PAT is saved for a server. On the Time Writing server its owner's email is read and saved in the
  // same step; the email of another person's earlier token is replaced. Throws when Azure DevOps refuses the token.
  const timeWritingNow = () => { const saved = listAzureConnectionProfiles().filter((profile) => profile.role === 'time-tracking'); return saved.find((profile) => profile.id === activeConnectionProfileId) ?? saved[0] }
  async function saveToken(key: string, token: string): Promise<{ tone: 'ok' | 'warning'; text: string }> {
    const clean = token.trim()
    if (!clean) throw new Error('Paste the token first.')
    // With only the preset of the Time Writing connection so far, the connection is set up from it with this token.
    const saved = timeWritingNow(), preset = saved ? undefined : connectionPresets.find((entry) => entry.role === 'time-tracking')
    const place = saved ?? (preset ? { url: presetProjectUrl(preset) } : undefined)
    if (!place || serverKey(place).toLowerCase() !== key.toLowerCase()) { saveServerPat(key, clean); reloadConnectionProfiles(); return { tone: 'ok', text: 'Token saved in this browser.' } }
    const owner = await (await import('./tokenEmail')).readTokenOwner(connectionConfig(place), clean)
    if (!owner.save) throw new Error(`Not saved. ${owner.text}`)
    saveServerPat(key, clean)
    if (preset) saveConnection({ ...preset, pat: '' })
    reloadConnectionProfiles()
    if (owner.email) setCreatorEmail(owner.email)
    return { tone: owner.tone === 'ok' ? 'ok' : 'warning', text: `Token saved. ${owner.text}` }
  }
  // Try again: reads the email with the token already saved for the Time Writing server.
  async function detectEmail(): Promise<{ tone: 'ok' | 'warning' | 'error'; text: string }> {
    const timeWriting = timeWritingNow(), token = timeWriting ? loadAzureConnectionProfile(timeWriting.id)?.token ?? '' : ''
    if (!timeWriting || !token) return { tone: 'error', text: 'Save your Azure DevOps token first: your email is read with it.' }
    const owner = await (await import('./tokenEmail')).readTokenOwner(connectionConfig(timeWriting), token)
    if (owner.email) setCreatorEmail(owner.email)
    return { tone: owner.tone, text: owner.text }
  }

  function rememberPat(value = pat) {
    if (!config) { setError('Enter a valid Azure DevOps project URL first.'); return }
    setPat(value.trim()); setError('')
    // The PAT already saved for this connection: nothing to save and nothing to say (each save of a work item passes here).
    if (value.trim() && activeConnectionProfileId && loadAzureConnectionProfile(activeConnectionProfileId)?.token === value.trim()) return
    try {
      const reason = connectionProfiles.find((profile) => profile.id === activeConnectionProfileId)?.reason
      if (activeConnectionProfileId && reason) saveAzureConnectionProfile({ ...loadAzureConnectionProfile(activeConnectionProfileId), id: activeConnectionProfileId, url: projectUrl, reason, role, token: value, ...server })
      else saveAzurePat(config, value)
      setMessage(activeConnectionProfileId ? `Azure DevOps configuration “${reason}” updated on this browser.` : 'PAT saved on this browser for this organization and project.')
    }
    catch { setMessage('PAT is available for this session but could not be saved in browser settings. Fetching is still available; do not clear browser data.') }
  }

  function forgetPat() {
    if (config) forgetAzurePat(config)
    setPat(''); setMessage('Saved PAT removed from this browser. The token itself has not been revoked in Azure DevOps.'); setError('')
  }

  function selectConnectionProfile(id: string) {
    const profile = id ? loadAzureConnectionProfile(id) : null
    if (!profile) { setActiveConnectionProfileId(''); setError(''); return }
    setProjectUrl(profile.url); setPreview(null); setActiveConnectionProfileId(id); setPat(profile.token); setRole(profile.role); setError('')
    setServer({ baseUrl: profile.baseUrl, apiVersion: profile.apiVersion })
    try { setTeam(connectionConfig(profile).team) } catch { /* saved profile validation already prevents this */ }
  }

  function forgetConnectionProfile() {
    if (activeConnectionProfileId) removeConnection(activeConnectionProfileId)
  }

  function featureCreated(incoming: AzureWorkItem[]) {
    setPreview((current) => {
      if (!current) return current
      const items = mergeAzureWorkItems(current.items, incoming)
      return { ...current, items, scope: { ...current.scope, itemKeys: items.map((item) => item.key) } }
    })
    store.update((draft) => {
      draft.azureWorkItems = mergeAzureWorkItems(draft.azureWorkItems ?? [], incoming)
      if (draft.azureBacklogScope && sameAzureScope(draft.azureBacklogScope, config)) draft.azureBacklogScope.itemKeys = [...new Set([...draft.azureBacklogScope.itemKeys, ...incoming.map((item) => item.key)])]
      // The entry names what was saved: the Feature, else the first item (a User Story or Task under an existing one).
      const main = incoming.find((item) => item.workItemType === 'Feature') ?? incoming[0]
      if (main) draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action: 'Save verified hierarchy', entity: `AzureDevOps ${main.workItemType}`, entityId: String(main.id), detail: `${incoming.length} verified source records saved for ${main.workItemType} #${main.id}. Check the operation result for completion status.` })
      return draft
    })
  }

  // Merges work items that were changed or created in Azure (and verified) into the preview and the saved cache.
  function applyWorkItems(incoming: AzureWorkItem[], action: string, detail: string) {
    if (!incoming.length) return
    setPreview((current) => current ? { ...current, items: mergeAzureWorkItems(current.items, incoming), scope: { ...current.scope, itemKeys: [...new Set([...current.scope.itemKeys, ...incoming.map((item) => item.key)])] } } : current)
    store.update((draft) => {
      draft.azureWorkItems = mergeAzureWorkItems(draft.azureWorkItems ?? [], incoming)
      if (draft.azureBacklogScope && sameAzureScope(draft.azureBacklogScope, config)) draft.azureBacklogScope.itemKeys = [...new Set([...draft.azureBacklogScope.itemKeys, ...incoming.map((item) => item.key)])]
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action, entity: 'AzureDevOps work item', entityId: incoming.map((item) => `#${item.id}`).join(', ').slice(0, 200), detail })
      return draft
    })
  }

  async function saveTimeWritingEffort(workItemId: number, planHours: number | undefined, actualHours: number | undefined, markAdhoc = false) {
    if (!config) throw new Error('Configure a valid Azure DevOps project first.')
    const updated = await (await import('./azureDevOps')).updateAzureTimeWritingEffort(config, pat, workItemId, planHours, actualHours, markAdhoc, undefined, undefined, items.find((item) => item.id === workItemId))
    // BKL-36: a month Task saved: its Feature's Time Writing titles follow the Feature name (silently).
    const titles = await (await import('./monthTaskAction')).syncTitlesAfterSave(config, pat, items, updated)
    // ACT-24, ACT-25: hours make the Task, its Time Writing story and a New Feature Active (only from New; never reopened).
    const hours = await (await import('./closeChain')).activateAfterHours(config, pat, items, updated)
    const saved = hours.activated.find((entry) => entry.id === updated.id) ?? updated
    const changed = [saved, ...hours.activated.filter((entry) => entry.id !== updated.id), ...titles.renamed]
    setPreview((current) => current ? { ...current, items: mergeAzureWorkItems(current.items, changed), scope: { ...current.scope, itemKeys: [...new Set([...current.scope.itemKeys, ...changed.map((entry) => entry.key)])] } } : current)
    store.update((draft) => {
      draft.azureWorkItems = mergeAzureWorkItems(draft.azureWorkItems ?? [], changed)
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action: 'Update Azure effort', entity: 'AzureDevOps Time Writing Task', entityId: String(updated.id), detail: `Updated Original Estimate to ${planHours ?? 'unchanged'}h and Completed Work to ${actualHours ?? 'unchanged'}h on Azure DevOps Task #${updated.id}${markAdhoc ? '; tagged ad-hoc' : ''}.${titles.note}` })
      return draft
    })
    setMessage(`Azure DevOps Task #${updated.id} saved and verified.${titles.note}${[...hours.notes, ...hours.failed].map((note) => ` ${note}`).join('')}`); setError('')
    // SPD-09, SPD-10: others — the other items this save changed (set to Active, renamed); failed — writes not confirmed.
    return { updated: saved, notes: [...hours.notes, ...hours.failed], others: changed.length - 1, failed: hours.failed.length + (titles.failed ? 1 : 0) }
  }

  // Connection sets: base URL + project (+ team), PAT, optional query and what the data is used for.
  function saveConnection(input: ConnectionInput) {
    const name = input.name.trim()
    if (!name) throw new Error('Give the connection a name, e.g. "Time Writing" or "CP [Completed Releases]".')
    const base = collectionUrlFrom(input.serverUrl, input.organization), apiVersion = input.apiVersion.trim()
    const url = composeAzureUrl(base, input.project, input.team)
    if (apiVersion && !/^\d{1,2}\.\d(-preview(\.\d)?)?$/.test(apiVersion)) throw new Error('API version looks like 7.1, 6.0 or 5.0.')
    const existing = input.id ? loadAzureConnectionProfile(input.id) : input.cloneOf ? loadAzureConnectionProfile(input.cloneOf) : null
    // One PAT per server: a new PAT here becomes the server's PAT; without one, the server's saved PAT is used.
    const key = serverKey({ url, ...(isCloudBase(base) ? {} : { baseUrl: base }) })
    const serverPat = loadServerPat(key)
    // Stored on the connection only when typed here (it then also becomes the server's PAT) or when the server has none.
    // AR-006: the edited or cloned connection's PAT only while the server stays the same; another server asks for its own.
    const token = input.pat.trim() || (serverPat ? '' : tokenOnServer(existing, key))
    if (!token && !serverPat) throw new Error(existing?.token && !tokenOnServer(existing, key) ? 'The server changed: enter the PAT for this server. The PAT of the other server is never used here.' : 'Enter the PAT for this server (it is then used by every connection on it).')
    const query = input.query.trim()
    if (query) checkWorkItemQuery(query)
    if (input.role === 'time-tracking' && !input.team.trim() && !query) throw new Error('A Time Writing connection needs a team (its Epic backlog is read) or a query.')
    if (input.role === 'time-tracking' && !isCloudBase(base)) throw new Error('Time Writing (read & write) works on Azure DevOps Services (dev.azure.com) only; on-premises servers are read-only. Choose another role for this server.')
    if (input.role === 'backlog-view' && !input.team.trim() && !query) throw new Error('A backlog view needs a team (its Epic backlog is shown) or a query.')
    // The work email is its own setting (CON-82); a connection keeps whatever it had.
    const email = existing?.creatorEmail?.trim().toLowerCase() ?? ''
    const id = input.id || crypto.randomUUID().replaceAll('-', '')
    // The same server, project, role and query as a saved connection: nothing is fetched, listed or matched twice.
    const twin = duplicateOf({ id, url, role: input.role, viewName: input.viewName?.trim() || name, reason: name, ...(query ? { query } : {}), ...(isCloudBase(base) ? {} : { baseUrl: base }) }, listAzureConnectionProfiles())
    if (twin) throw new Error(`“${twin.viewName || twin.reason}” already reads this project with this query. Edit it or choose another query, so nothing is fetched twice.`)
    saveAzureConnectionProfile({ id, url, reason: name, role: input.role, ...(input.viewName.trim() ? { viewName: input.viewName.trim() } : {}), showInMenu: input.showInMenu, token, ...(email ? { creatorEmail: email } : {}), ...(query ? { query } : {}), ...(isCloudBase(base) ? {} : { baseUrl: base }), ...(apiVersion ? { apiVersion } : {}) })
    const profiles = listAzureConnectionProfiles()
    setConnectionProfiles(profiles)
    if (input.role === 'time-tracking' && (id === activeConnectionProfileId || !profiles.some((profile) => profile.id === activeConnectionProfileId && profile.role === 'time-tracking'))) selectConnectionProfile(id)
    setMessage(`Connection “${name}” saved in this browser.`); setError('')
    return id
  }

  // Clean-up (CON-88): every connection here goes, with its saved data; PATs stay per server. resetAt: the clean-up
  // announced in Git, so this computer does not apply it again at its next start.
  function removeAllConnectionsHere(resetAt?: string) {
    const removed = removeAllConnections()
    lastStatus.current = {}
    if (resetAt) markResetApplied(resetAt)
    const ids = removed.map((profile) => profile.id)
    forgetSpeedOf(ids)
    setFetchFailures({})
    setConnectionProfiles(listAzureConnectionProfiles()); setActiveConnectionProfileId(''); setPat(''); setPreview(null)
    store.update((draft) => { draft.azureSources = (draft.azureSources ?? []).filter((source) => !ids.includes(source.connectionId)); return draft })
    setConnectionStatus({})
    return removed
  }
  function removeConnection(id: string) {
    const name = connectionProfiles.find((profile) => profile.id === id)?.reason ?? 'Connection'
    forgetAzureConnectionProfile(id)
    // SPD-03: its measurements, class and override on this computer go with it.
    forgetSpeedOf([id]); fetchFailed(id, null); forgetStatus(id)
    const profiles = listAzureConnectionProfiles()
    setConnectionProfiles(profiles)
    if (id === activeConnectionProfileId) { const next = profiles.find((profile) => profile.role === 'time-tracking'); if (next) selectConnectionProfile(next.id); else { setActiveConnectionProfileId(''); setPat('') } }
    store.update((draft) => { if (draft.azureSources?.some((source) => source.connectionId === id)) draft.azureSources = draft.azureSources.filter((source) => source.connectionId !== id); return draft })
    setMessage(`${name} removed from this browser. Its PAT was not revoked in Azure DevOps.`); setError('')
  }

  // Fetches one connection read-only. Time Writing goes to the preview (review, then save); the release source,
  // document and reference connections are stored with the app data straight away. Nothing is written to Azure.
  // Only one Time Writing fetch runs at a time: a second request (↻, Fetch, Fetch all, the fetch at start, Use as Time
  // Writing) joins the one already running and gets its result, instead of failing.
  // A request for another connection waits for the running one: two fetches never store their result at the same time.
  const timeWritingRun = useRef<{ id: string; run: Promise<boolean> } | null>(null)
  function oneAtATime(id: string, work: () => Promise<boolean>): Promise<boolean> {
    const now = timeWritingRun.current
    if (now?.id === id) return now.run
    const run = (now ? now.run.catch(() => false).then(work) : work()).finally(() => { if (timeWritingRun.current?.run === run) timeWritingRun.current = null })
    timeWritingRun.current = { id, run }
    return run
  }
  function fetchConnection(id: string): Promise<boolean> {
    if ((loadAzureConnectionProfile(id)?.role ?? 'reference') !== 'time-tracking') return fetchConnectionNow(id)
    return oneAtATime(id, () => fetchConnectionNow(id))
  }
  async function fetchConnectionNow(id: string): Promise<boolean> {
    const profile = loadAzureConnectionProfile(id)
    const summary = connectionProfiles.find((entry) => entry.id === id)
    if (!profile) { statusFor(id, { state: 'error', message: 'Saved connection not found in this browser.' }); return false }
    const role = profile.role ?? 'time-tracking'
    if (!profile.token.trim()) {
      if (role === 'time-tracking') setFetchProblem('No PAT in this browser for the Time Writing connection.')
      if (await fallBackToGit(id, 'No PAT in this browser')) return false
      statusFor(id, { state: 'error', message: 'No PAT in this browser: this view shows the data saved to Git. Add the PAT in Settings to fetch here.' }); return false
    }
    statusFor(id, { state: 'busy', message: 'Fetching…' })
    // SPD-01, SPD-02: this fetch is measured — its own request counter (in its transport) and the long tasks from here
    // until its result is saved; measured() is called right after the save. A fetch that fails, or whose connection was
    // removed from this computer meanwhile (SPD-03), records nothing.
    const speed = startMeasurement(), transport = countedTransport(speed.counter)
    const measured = (count: number) => { void speed.saved(count).then((measurement) => { if (loadAzureConnectionProfile(id)) saveMeasurement(id, measurement, speedThresholdsOf(store.state.capacitySettings)) }) }
    try {
      const parsed = connectionConfig(profile)
      const query = profile.query?.trim() ?? ''
      let done = ''
      const notify = (source: Parameters<FetchListener>[1]) => { const listed = listAzureConnectionProfiles().find((entry) => entry.id === id); if (listed) onFetched?.current?.(listed, source) }
      if (role === 'time-tracking') {
        fetching.current = true; setBusy(true)
        try {
          selectConnectionProfile(id)
          let result: AzureFetchResult
          if (query) {
            const items = (await withAncestors(parsed, profile.token, await runWorkItemQuery(parsed, profile.token, query, transport), transport)).filter((item) => item.state.trim().toLowerCase() !== 'removed')
            const asOf = new Date().toISOString(), areaPaths = [...new Set(items.map((item) => item.areaPath))].sort()
            result = { items, areaPaths, asOf, scope: { organization: parsed.organization, project: parsed.project, team: parsed.team, itemKeys: items.map((item) => item.key), areaPaths, fetchedAt: asOf } }
          } else result = await fetchAzureWorkItems(parsed, profile.token, transport)
          // SPD-01: an empty result held as a preview (FET-05) counts 0 items.
          const kept = autoSave(result); measured(kept ? 0 : result.items.length); setLastRefreshed(new Date().toISOString()); setFetchProblem(null)
          done = kept || `${result.items.length} work items fetched and saved`
        } finally { fetching.current = false; setBusy(false) }
      } else if (role === 'release-source') {
        const layout = await viewLayout(parsed, profile.token, query || defaultReleaseQuery, transport)
        const fetched = await fetchReleaseSource(parsed, profile.token, query || defaultReleaseQuery, transport, normalizeReleaseSourceSettings(store.state.releaseSourceSettings), refsOf(layout))
        const snapshot = { ...fetched, ...layout }
        // Each release source keeps its own snapshot; the old shared one is dropped so it is never shown for another view.
        const entry = { connectionId: id, name: profile.reason, role: 'release-source' as const, ...snapshot }
        store.update((draft) => {
          draft.azureSources = [...(draft.azureSources ?? []).filter((source) => source.connectionId !== id), keepParentTitles(draft.azureSources, id, entry)]
          delete draft.releaseSource
          draft.audits.unshift({ id: crypto.randomUUID(), timestamp: snapshot.fetchedAt, actor: auditActor(), action: 'Sync', entity: 'ReleaseSource', entityId: `${parsed.organization}/${parsed.project}`, detail: `${snapshot.items.length} release documents fetched read-only from “${profile.reason}”` })
          return draft
        })
        measured(snapshot.items.length)
        done = `${snapshot.items.length} release documents saved`
        notify(entry)
      } else if (role === 'backlog-view') {
        // Read-only backlog view: the query's results with its selected columns, or the team's Epic backlog.
        const layout = await viewLayout(parsed, profile.token, query, transport)
        const items = query ? await runWorkItemQuery(parsed, profile.token, query, transport, withQueryFields(parsed, refsOf(layout))) : (await fetchAzureWorkItems(parsed, profile.token, transport)).items
        const fetchedAt = new Date().toISOString()
        const entry = { connectionId: id, name: profile.reason, role, organization: parsed.organization, project: parsed.project, query: query || `Team backlog: ${parsed.team}`, fetchedAt, items, ...layout }
        store.update((draft) => {
          draft.azureSources = [...(draft.azureSources ?? []).filter((source) => source.connectionId !== id), keepParentTitles(draft.azureSources, id, entry)]
          draft.audits.unshift({ id: crypto.randomUUID(), timestamp: fetchedAt, actor: auditActor(), action: 'Sync', entity: 'AzureSource', entityId: `${parsed.organization}/${parsed.project}`, detail: `${items.length} work items fetched read-only for backlog view “${profile.reason}”` })
          return draft
        })
        measured(items.length)
        done = `${items.length} work items saved`
        notify(entry)
      } else {
        const layout = await viewLayout(parsed, profile.token, query || projectQuery, transport)
        const items = await runWorkItemQuery(parsed, profile.token, query || projectQuery, transport, withQueryFields(parsed, refsOf(layout)))
        const fetchedAt = new Date().toISOString()
        const entry = { connectionId: id, name: profile.reason, role: role === 'documents' ? 'documents' as const : 'reference' as const, organization: parsed.organization, project: parsed.project, query: query || projectQuery, fetchedAt, items, ...layout }
        store.update((draft) => {
          draft.azureSources = [...(draft.azureSources ?? []).filter((source) => source.connectionId !== id), keepParentTitles(draft.azureSources, id, entry)]
          draft.audits.unshift({ id: crypto.randomUUID(), timestamp: fetchedAt, actor: auditActor(), action: 'Sync', entity: 'AzureSource', entityId: `${parsed.organization}/${parsed.project}`, detail: `${items.length} work items fetched read-only from “${profile.reason}”` })
          return draft
        })
        measured(items.length)
        done = `${items.length} work items saved`
        notify(entry)
      }
      statusFor(id, { state: 'ok', message: done, at: new Date().toISOString() })
      fetchFailed(id, null)
      return true
    } catch (failure) {
      speed.cancel()
      const text = failure instanceof Error ? failure.message : 'Unable to fetch this connection.'
      // SPD-32: a failed fetch records no measurement; only its time is kept on this computer (never the error text),
      // until the next fetch that succeeds. Not for a connection removed from this computer meanwhile (SPD-03).
      if (loadAzureConnectionProfile(id)) { saveFailure(id); fetchFailed(id, text) }
      if (role === 'time-tracking') setFetchProblem(text)
      if (await fallBackToGit(id, `Fetch failed (${text})`)) return false
      statusFor(id, { state: 'error', message: text })
      setError(`${summary?.reason ?? profile.reason}: ${text}`)
      return false
    }
  }

  // Load from Git: the view's data saved to Git by the desktop app. Also the fallback when a fetch cannot run.
  async function loadFromGit(id: string, reason = '') {
    const source = gitData?.current
    if (!source?.available(id)) { statusFor(id, { state: 'error', message: 'Load from Git needs Git storage connected (My settings → Connections) and an on-prem view.' }); return false }
    statusFor(id, { state: 'busy', message: 'Loading from Git…' })
    // SPD-29, SPD-30: the load of the connection's copy from Git is measured like a fetch, with the source Git copy —
    // from here until its file is read, checked and put into the app's data; the requests are those sent to Git in
    // that time. Nothing is recorded when Git has no file, the file was fetched with another query (load throws), the
    // read failed or the connection is not on this computer.
    const speed = startGitMeasurement(gitRequestCount)
    try {
      const done = await source.load(id)
      if (!done) { speed.cancel(); statusFor(id, { state: 'error', message: `${reason ? `${reason}; ` : ''}Git has no saved data for this view yet (the desktop app saves it at each fetch).` }); return false }
      void speed.read(done.items).then((measurement) => { if (loadAzureConnectionProfile(id)) saveMeasurement(id, measurement, speedThresholdsOf(store.state.capacitySettings)) })
      statusFor(id, { state: 'ok', message: `${reason ? `${reason}; ` : ''}${done.text}`, at: new Date().toISOString() })
      return true
    } catch (failure) {
      speed.cancel()
      statusFor(id, { state: 'error', message: `${reason ? `${reason}; ` : ''}Load from Git failed: ${failure instanceof Error ? failure.message : String(failure)}` })
      return false
    }
  }
  const fallBackToGit = (id: string, reason: string) => gitData?.current?.available(id) ? loadFromGit(id, reason) : Promise.resolve(false)
  const canLoadFromGit = (id: string) => Boolean(gitData?.current?.available(id))

  // Checks address, collection, project, PAT and API version with an empty query; reads nothing, writes nothing.
  async function testConnection(id: string) {
    const profile = loadAzureConnectionProfile(id)
    if (!profile) return
    if (!profile.token.trim()) { statusFor(id, { state: 'error', message: 'No PAT in this browser for this server: add it in My settings → Connections.' }); return }
    statusFor(id, { state: 'busy', message: 'Testing…' })
    try {
      const config = connectionConfig(profile)
      await runWorkItemQuery(config, profile.token, 'SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.Id] < 1')
      statusFor(id, { state: 'ok', message: `Connection works: ${config.project} is reachable with this PAT.`, at: new Date().toISOString() })
    } catch (failure) {
      statusFor(id, { state: 'error', message: failure instanceof Error ? failure.message : 'Connection test failed.' })
    }
  }

  // The Time Writing connection in use: the active one while it exists, else the first.
  const activeTimeWriting = () => connectionProfiles.find((entry) => entry.id === activeConnectionProfileId && entry.role === 'time-tracking')?.id ?? connectionProfiles.find((entry) => entry.role === 'time-tracking')?.id

  // Fetches the active Time Writing connection and every read-only connection, one after another.
  async function fetchAll() {
    setError(''); setMessage('')
    // FET-22: the Time Writing connection first, so a slow or failing read-only view (an on-prem server without VPN)
    // never holds it up.
    const timeWriting = activeTimeWriting()
    const targets = fetchAllOrder(connectionProfiles, timeWriting)
    let ok = 0
    const notFetched: string[] = []
    for (const profile of targets) if (await fetchConnection(profile.id)) ok += 1; else notFetched.push(profile.viewName || profile.reason)
    const result = fetchAllResult(ok, targets.length, notFetched)
    fetchResult('fetch-all', 'Fetch all connections', result.text, result.failed)
  }

  // FET-22: Fetch Time Writing — only the Time Writing connection, now, from the top bar (the same fetch as its Fetch in
  // Admin → Streams). A fetch already running is waited for, then fetched again so the result is fresh.
  async function fetchTimeWriting() {
    setError(''); setMessage('')
    const id = activeTimeWriting()
    if (!id) { setError('No Time Writing connection is set up here (My settings → Connections).'); return false }
    if (timeWritingRun.current) await timeWritingRun.current.run.catch(() => false)
    const ok = await fetchConnection(id)
    // The entry names the connection; a failure keeps its reason (also shown as the error notice above the page).
    const name = connectionProfiles.find((entry) => entry.id === id)?.reason ?? 'Time Writing'
    fetchResult('fetch-time-writing', `Fetch Time Writing · ${name}`, ok ? 'Time Writing fetched from Azure DevOps and saved.' : lastStatus.current[id]?.state === 'ok' ? `Not fetched from Azure DevOps. The data saved to Git is shown: ${lastStatus.current[id].message}` : `Not fetched: ${lastStatus.current[id]?.message ?? 'the fetch failed.'} Previously loaded data has been retained.`, !ok)
    return ok
  }

  // At start: the cloud (Azure DevOps Services) connections of fetchAll that have a PAT here are fetched again, so the
  // app opens on current data. On-prem connections are left to their own Fetch (VPN) or the data in Git.
  async function fetchCloud() {
    const timeWriting = activeTimeWriting()
    const cloud = (baseUrl?: string) => { try { return !baseUrl || isCloudBase(baseUrl) } catch { return false } }
    const targets = connectionProfiles.filter((profile) => (profile.role !== 'time-tracking' || profile.id === timeWriting) && cloud(profile.baseUrl) && loadAzureConnectionProfile(profile.id)?.token?.trim())
    let ok = 0
    const notFetched: string[] = []
    for (const profile of targets) if (await fetchConnection(profile.id)) ok += 1; else notFetched.push(profile.viewName || profile.reason)
    // Why the Time Writing connection was not fetched, if it was not (shown with the start-up fetch in the top bar).
    const main = connectionProfiles.find((profile) => profile.id === timeWriting)
    const skipped = !main ? 'No Time Writing connection is set up here (My settings → Connections).' : !cloud(main.baseUrl) ? 'The Time Writing connection is on-premises: use Fetch in My settings → Connections (VPN).' : !loadAzureConnectionProfile(main.id)?.token?.trim() ? 'No PAT in this browser for the Time Writing connection: add it in My settings → Connections.' : ''
    if (skipped.startsWith('No PAT')) setFetchProblem(skipped)
    return { targets: targets.length, ok, skipped, notFetched }
  }

  // FET-29: at start, after the cloud fetch and the data saved in Git, the on-premises stream connections with a PAT here
  // are fetched too. Each server is asked first with one small read: a server that does not answer (no VPN) is left
  // out quietly and the data already here stays.
  function onPremPlan() {
    const onPrem = listAzureConnectionProfiles().filter((profile) => profile.baseUrl && !isCloudBase(profile.baseUrl) && profile.role !== 'time-tracking')
    const groups = onPremAtStart(onPrem.map((profile) => ({ id: profile.id, server: serverKey(profile), stream: Boolean(streamOfProfile(profile)), hasPat: Boolean(loadAzureConnectionProfile(profile.id)?.token.trim()), fetchedAt: store.state.azureSources?.find((source) => source.connectionId === profile.id)?.fetchedAt })), Date.now())
    return { onPrem, groups }
  }
  const onPremStreamsDue = () => onPremPlan().groups.length > 0
  async function fetchOnPremStreams(progress?: (text: string) => void) {
    const { onPrem, groups } = onPremPlan()
    let ok = 0, total = 0
    const notFetched: string[] = [], unreached: string[] = []
    for (const { server, ids } of groups) {
      const first = loadAzureConnectionProfile(ids[0])!
      try { await runWorkItemQuery(connectionConfig(first), first.token, 'SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.Id] < 1') }
      catch (failure) { if (notReached(failure instanceof Error ? failure.message : String(failure))) { unreached.push(new URL(server).hostname); continue } }
      for (const id of ids) {
        const profile = onPrem.find((entry) => entry.id === id)!
        total += 1; progress?.(`Fetching ${profile.viewName || profile.reason}…`)
        if (await fetchConnection(id)) ok += 1; else notFetched.push(profile.viewName || profile.reason)
      }
    }
    return onPremResult(ok, total, notFetched, unreached)
  }

  // CON-257: Edit server — every connection on the server gets the new address; the PAT typed for it is saved for the new
  // server and never taken from the old one. All or nothing: the plan throws before anything is saved.
  function moveServer(oldKey: string, to: ServerPlace, newPat: string) {
    const plan = planServerMove(oldKey, to, listAzureConnectionProfiles())
    if (!plan.same && !newPat.trim()) throw new Error('Enter the PAT for the new address. The PAT of the old address is never sent there.')
    for (const profile of plan.profiles) saveAzureConnectionProfile({ ...profile, token: tokenOnServer(loadAzureConnectionProfile(profile.id), plan.key) })
    saveKnownServer(to)
    if (newPat.trim()) saveServerPat(plan.key, newPat)
    const active = plan.profiles.find((profile) => profile.id === activeConnectionProfileId)
    setConnectionProfiles(listAzureConnectionProfiles())
    if (active) selectConnectionProfile(active.id)
    return plan
  }

  // Writes a fetched Time Writing result to the app cache, replacing the previous Azure cache for that scope.
  function storeFetched(result: AzureFetchResult, how: string) {
    store.update((draft) => {
      withoutSample(draft)
      draft.azureWorkItems = mergeAzureWorkItems([], result.items)
      draft.azureBacklogScope = structuredClone(result.scope)
      draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action: 'Sync', entity: 'AzureDevOps', entityId: 'work-items', detail: `${how}: replaced Azure cache with ${result.items.length} records from ${result.scope.team || result.scope.project}. Other app data and Azure source records were not changed.` })
      return draft
    })
    setPreview(null)
  }

  // Refreshed data is saved straight away. Only an empty result never replaces saved work items silently: it is
  // shown as a preview to save or discard, so a wrong team or query cannot wipe the cache.
  function autoSave(result: AzureFetchResult) {
    if (!result.items.length && (store.state.azureWorkItems?.length ?? 0)) {
      setPreview(result)
      return 'Azure returned no work items, so the saved data was kept. Check the team or query; save the empty preview only if that is expected.'
    }
    storeFetched(result, 'Refresh (saved automatically)')
    return ''
  }

  function savePreview() {
    if (!preview) return
    if (!sameAzureScope(preview.scope, config)) { setError('The source changed after fetching. Refresh the selected backlog before saving.'); return }
    storeFetched(preview, 'Saved preview')
    fetchResult('save-preview', `Save preview · ${preview.scope.team || preview.scope.project}`, `${preview.items.length} team-backlog records saved. Old out-of-scope cached records were replaced; Azure DevOps and demand-planning data were not modified.`)
  }
  function discardPreview() {
    setPreview(null)
    fetchResult('discard-preview', 'Discard preview', 'Preview discarded. Previously saved work items are unchanged.')
  }

  // After the connections changed outside this hook (Git sync): the active Time Writing connection is kept if it still
  // exists, else the first Time Writing connection becomes active.
  // The active one is re-read so a PAT saved, replaced or removed for its server takes effect for writes at once.
  function reloadConnectionProfiles() {
    const profiles = listAzureConnectionProfiles()
    setConnectionProfiles(profiles)
    // SPD-03: measurements of connections that are not on this computer any more are deleted.
    keepSpeedOf(profiles.map((profile) => profile.id))
    if (profiles.some((profile) => profile.id === activeConnectionProfileId && profile.role === 'time-tracking')) selectConnectionProfile(activeConnectionProfileId)
    else { const next = profiles.find((profile) => profile.role === 'time-tracking'); if (next) selectConnectionProfile(next.id); else { setActiveConnectionProfileId(''); setPat('') } }
  }

  // Makes a connection (e.g. a backlog view of the same project that loads) the only Time Writing connection; the
  // replaced ones are removed here. Its separate view data is dropped: it is fetched as Time Writing from now on.
  function makeTimeWriting(id: string) {
    // CON-82: Time Writing writes, and an on-premises server is read-only.
    const place = loadAzureConnectionProfile(id)?.baseUrl
    if (place && !isCloudBase(place)) throw new Error('Time Writing works on dev.azure.com only: on-premises servers are read-only.')
    const replaced = promoteToTimeWriting(id)
    forgetSpeedOf(replaced.map((entry) => entry.id))
    store.update((draft) => { draft.azureSources = (draft.azureSources ?? []).filter((source) => source.connectionId !== id && !replaced.some((entry) => entry.id === source.connectionId)); return draft })
    setConnectionProfiles(listAzureConnectionProfiles()); selectConnectionProfile(id)
    return replaced
  }

  return { fetchProblem, clearFetchProblem: () => setFetchProblem(null), removeAllConnectionsHere, reloadConnectionProfiles, makeTimeWriting, projectUrl, changeProjectUrl, team, setTeam, pat, setPat, creatorEmail, saveToken, detectEmail, role, setRole, connectionStatus, saveConnection, removeConnection, fetchConnection, loadFromGit: (id: string) => loadFromGit(id), canLoadFromGit, fetchFailures, connectionResult: (id: string): ConnectionStatus | undefined => lastStatus.current[id], fetchAll, fetchTimeWriting, fetchCloud, onPremStreamsDue, fetchOnPremStreams, moveServer, testConnection, applyWorkItems, isSample, loadSampleData, connectionProfiles, activeConnectionProfileId, selectConnectionProfile, forgetConnectionProfile, busy, error, setError, message, setMessage, preview, setPreview, discardPreview, saved, items, config, needsScopedRefresh, fetchPreview, refresh, lastRefreshed, rememberPat, forgetPat, featureCreated, savePreview, saveTimeWritingEffort }
}

export type AzureWorkspace = ReturnType<typeof useAzureWorkspace>
