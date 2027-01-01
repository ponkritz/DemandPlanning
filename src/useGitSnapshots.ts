import { assertCanImportWindchill, assertCanManageStreams, mayImportWindchill } from './accessSave'
import { useRef, useState } from 'react'
import type { useAppStore } from './store'
import { deleteFile, fileSha, GitConflictError, gitRequestCount, listFolder, readRawFile, readTextFile, siblingConfig, writeTextFile, type GitConfig } from './gitStorage'
import { applySnapshots, parseSnapshot, serializeSnapshot, snapshotDigest, snapshotFile, snapshotFileName, snapshotFolder, type SnapshotFile, type ViewSnapshot } from './gitSnapshots'
import { latestStamp, saveStamp } from './gitSaveQueue'
import { formatDateTime } from './format'
import { applyWindchillSnapshots, parseWindchillSnapshot, windchillDigest, windchillFolder, windchillSnapshotFile, type WindchillSnapshotFile, type WindchillSource } from './windchillSnapshots'
import { loadRemovedWindchill, loadWindchillViews, notRemovedHere, saveWindchillViews, type WindchillView } from './windchillViews'
import { windchillAnalysisFolder } from './fileNames'
import { loadAzureConnectionProfile, saveAzureConnectionProfile, type AzureConnectionProfileSummary, listAzureConnectionProfiles } from './azureCredentials'
import { connectionKey, parseViewsReset, resetPending, viewsResetPath } from './viewDefinitions'
import { isOtherView } from './otherViews'
import { ownDataFolder, viewDataPath } from './ownViewData'
import { readWorkEmail } from './workEmail'
import { saveMeasurement, speedThresholdsOf, startGitMeasurement } from './connectionSpeed'
import type { GitViews } from './useGitViews'

// The last saved digest of each on-prem view and Windchill export (only used for commit messages and to skip unchanged
// saves); also cleared by the views' clean-up and removal (useGitViews).
export const digestKey = 'demand-planning-git-snapshot-digests-v1'

type SnapshotsNeeds = Pick<GitViews, 'readViewRemovals'> & {
  store: ReturnType<typeof useAppStore>
  isSample: boolean
  config: GitConfig | null
  token: string
  writeCheck: { current: Promise<boolean | null> }
}

// Part of useGitStorage: the on-prem views' data (azure-data/) and the Windchill exports
// (windchill-data/, windchill-analysis/) in Git.
// GIT-61: the version (blob sha) of each Windchill export file read from Git in this page load, by file name.
const exportVersions = new Map<string, string>()
export function useGitSnapshots({ store, isSample, config, token, writeCheck, readViewRemovals }: SnapshotsNeeds) {
  // Removes the data saved to Git for connections that no longer exist (azure-data/<connection>.json); returns how many.
  async function removeSnapshots(ids: string[], commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    // CON-133: the data of the stream mapping's connections goes only with a change of the stream mapping (CON-93).
    assertCanManageStreams()
    let removed = 0
    // CON-262: an own view's data is in the person's own folder.
    const folders = [snapshotFolder, ownDataFolder(readWorkEmail())].filter(Boolean)
    for (const id of ids) for (const folder of folders) if (await deleteFile(siblingConfig(config, `${folder}/${snapshotFileName(id)}`), token, commitMessage)) removed += 1
    return removed
  }

  // On-prem view snapshots (azure-data/<connection>.json): the desktop app commits each fetch whose data changed;
  // the web app loads them. Per view, the last result is kept so the next fetch can say what happened.
  const [snapshotNotes, setSnapshotNotes] = useState<Record<string, { tone: 'success' | 'error' | 'info'; text: string }>>({})
  const note = (id: string, tone: 'success' | 'error' | 'info', text: string) => setSnapshotNotes((current) => ({ ...current, [id]: { tone, text } }))
  // Every fresh fetch of an on-prem view is saved to Git, also when the data is unchanged (its fetch time is new); the
  // commit message says when only the fetch time changed. Saves run one after another, wait for the token's write check
  // (a read-only token saves nothing, with one note instead of a failed commit), and a save that loses a race with
  // another commit re-reads the file and tries once more; any other failure is reported at once.
  const pushQueue = useRef<Promise<void>>(Promise.resolve())
  function pushSnapshot(profile: AzureConnectionProfileSummary, source: ViewSnapshot) {
    const run = pushQueue.current.then(() => pushSnapshotNow(profile, source))
    pushQueue.current = run.catch(() => undefined)
    return run
  }
  async function pushSnapshotNow(profile: AzureConnectionProfileSummary, source: ViewSnapshot) {
    // SET-17: My views stay on this computer: their data is never saved to Git.
    if (!config || !token || isSample || profile.mine) return
    // CON-262: a stream's data is shared (azure-data/); an own view's data goes to the person's own folder, never to the shared one.
    const path = viewDataPath(profile, readWorkEmail())
    if (!path) { note(profile.id, 'info', 'Not saved to Git: your work email is not known. Read it from your token in My settings.'); return }
    const target = siblingConfig(config, path)
    try {
      if ((await writeCheck.current) === false) { note(profile.id, 'info', 'Not saved to Git: the Git token here is read-only.'); return }
      // An admin cleaned up the connections after this computer started (CON-88): its old views are not saved back.
      if (resetPending(parseViewsReset((await readTextFile(siblingConfig(config, viewsResetPath), token)).text))) { note(profile.id, 'info', 'Not saved to Git: your admin cleaned up the connections. Restart the app to take the new setup.'); return }
      // CON-110: a view the Tool Owner removed for everyone is never saved back to Git.
      if ((await readViewRemovals()).removals.some((entry) => entry.id === profile.id)) { note(profile.id, 'info', 'Not saved to Git: the Tool Owner removed this view for everyone. Restart the app to take the new setup.'); return }
      const digest = await snapshotDigest(source)
      let digests: Record<string, string> = {}
      try { digests = JSON.parse(localStorage.getItem(digestKey) ?? '{}') as Record<string, string> } catch { digests = {} }
      const unchanged = digests[profile.id] === digest
      note(profile.id, 'info', 'Saving to Git…')
      // The data fetched last stays: a slower computer's older fetch never replaces a newer one.
      const fetchedAt = saveStamp(new Date(source.fetchedAt)), inGit = await latestStamp(target, token)
      if (inGit && inGit > fetchedAt) { note(profile.id, 'info', 'Not saved to Git: newer data is already there.'); return }
      const message = `${profile.viewName || profile.reason}: ${source.items.length} items fetched ${formatDateTime(source.fetchedAt)}${unchanged ? ' (data unchanged)' : ''} [saved ${fetchedAt}]`
      const text = serializeSnapshot(snapshotFile(profile, source))
      try { await writeTextFile(target, token, text, await fileSha(target, token), message) }
      catch (error) { if (!(error instanceof GitConflictError)) throw error; await writeTextFile(target, token, text, await fileSha(target, token), message) }
      try { localStorage.setItem(digestKey, JSON.stringify({ ...digests, [profile.id]: digest })) } catch { /* only used for the commit message */ }
      note(profile.id, 'success', `Saved to Git (${target.path})${unchanged ? ' — data unchanged, fetch time updated' : ''}.`)
    } catch (error) { note(profile.id, 'error', `Not saved to Git: ${error instanceof Error ? error.message : String(error)}`) }
  }
  async function pullSnapshots() {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const folder = siblingConfig(config, snapshotFolder)
    // CON-110: the data of a view removed for everyone is not loaded, and does not add the view back.
    const removedIds = new Set((await readViewRemovals()).removals.map((entry) => entry.id))
    // CON-262: then the data of this person's own views, from their own folder.
    const ownFolder = listAzureConnectionProfiles().some((profile) => profile.baseUrl && isOtherView(profile)) ? ownDataFolder(readWorkEmail()) : ''
    const entries = [...await listFolder(folder, token), ...(ownFolder ? await listFolder(siblingConfig(config, ownFolder), token) : [])].filter((entry) => entry.name.endsWith('.json') && !removedIds.has(entry.name.replace(/\.json$/, '')))
    const failed: string[] = [], applied: string[] = [], otherQuery: string[] = []
    let files = 0, added = 0
    const queryOf = (id: string) => loadAzureConnectionProfile(id)?.query
    const thresholds = speedThresholdsOf(store.state.capacitySettings)
    // GIT-55: file by file — each is applied as soon as it is read, and the browser gets a turn between files, so
    // the app stays usable while the data comes in. `sources` follows what was applied, to name the views replaced.
    let sources = store.state.azureSources
    for (const [index, entry] of entries.entries()) {
      if (index) await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
      // SPD-29, SPD-30: each file's read is measured — from the start of reading it until it is read and checked, the
      // requests sent to Git in that time and the longest freeze; its work items are those in the file.
      const speed = startGitMeasurement(gitRequestCount)
      let file: SnapshotFile
      try {
        const text = await readRawFile({ ...config, path: entry.path }, token)
        if (!text) { speed.cancel(); continue }
        file = parseSnapshot(text)
      } catch { speed.cancel(); failed.push(entry.name); continue }
      files++
      const read = speed.read(file.source.items.length)
      // Connections not set up in this browser are added without a PAT, to show the data (fetching needs a PAT).
      // A file whose connection duplicates one already here (same server, project, role and query) is skipped.
      // CON-120: an Other view's data never adds that view here: each person's Other views come from their own file.
      if (!isOtherView(file.connection) && !loadAzureConnectionProfile(file.connection.id) && !listAzureConnectionProfiles().some((profile) => connectionKey(profile) === connectionKey(file.connection))) { try { saveAzureConnectionProfile({ ...file.connection, token: '' }); added += 1 } catch { failed.push(snapshotFileName(file.connection.id)) } }
      const id = file.connection.id
      if (!loadAzureConnectionProfile(id)) continue
      const result = applySnapshots(sources, [file], queryOf)
      sources = result.sources; applied.push(...result.applied); otherQuery.push(...result.otherQuery)
      if (result.applied.length) store.setState((state) => ({ ...state, azureSources: applySnapshots(state.azureSources, [file], queryOf).sources }))
      // SPD-29: recorded for the files whose connection is on this computer and that hold its data with the query it
      // has here — whether they replaced the data here or not; nothing for a file fetched with another query.
      if (file.source.connectionId === id && !result.otherQuery.length) void read.then((measurement) => { if (loadAzureConnectionProfile(id)) saveMeasurement(id, measurement, thresholds) })
    }
    return { files, applied, added, failed, otherQuery }
  }

  // One on-prem view's data from Git (Load from Git, or the fallback when a fetch cannot run): null when Git has
  // none; the data here is replaced only by a newer fetch.
  async function pullSnapshot(connectionId: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if ((await readViewRemovals()).removals.some((entry) => entry.id === connectionId)) return null
    // CON-262: an own view's data is in the person's own folder; in the shared one until it is moved (CON-263).
    const profile = loadAzureConnectionProfile(connectionId), sharedPath = `${snapshotFolder}/${snapshotFileName(connectionId)}`
    const path = (profile && viewDataPath(profile, readWorkEmail())) || sharedPath
    const text = await readRawFile(siblingConfig(config, path), token) || (path === sharedPath ? null : await readRawFile(siblingConfig(config, sharedPath), token))
    if (!text) return null
    const file = parseSnapshot(text)
    if (file.connection.id !== connectionId) throw new Error(`${snapshotFileName(connectionId)} in Git belongs to another view.`)
    const queryOf = (id: string) => loadAzureConnectionProfile(id)?.query
    const result = applySnapshots(store.state.azureSources, [file], queryOf)
    const applied = result.applied.length > 0
    if (applied) store.update((draft) => { draft.azureSources = applySnapshots(draft.azureSources, [file], queryOf).sources; return draft })
    // items (SPD-30): the work items in the file, for the measurement of this load.
    return { applied, fetchedAt: file.source.fetchedAt, otherQuery: result.otherQuery.length > 0, items: file.source.items.length }
  }

  // Windchill views: the same, in windchill-data/<view>.json.
  async function pushWindchill(view: WindchillView, source: WindchillSource) {
    const id = `wc:${view.id}`
    if (!config || !token || isSample) return
    // CON-267: results fetched without the right stay in this browser; the shared file is left as it is.
    if (!mayImportWindchill()) { note(id, 'info', 'Not saved to Git: this needs “Import Windchill exports” (Role rights). The results are only in this browser.'); return }
    const target = siblingConfig(config, `${windchillFolder}/${view.id}.json`)
    try {
      const digest = await windchillDigest(source)
      let digests: Record<string, string> = {}
      try { digests = JSON.parse(localStorage.getItem(digestKey) ?? '{}') as Record<string, string> } catch { digests = {} }
      // The digest is of one repository, branch and folder: another one gets its own copy.
      const scoped = `${target.owner}/${target.repo}@${target.branch}:${target.path}`
      if (digests[id] === `${scoped}#${digest}`) { note(id, 'info', 'Unchanged since the last save to Git.'); return }
      note(id, 'info', 'Saving to Git…')
      const sha = await fileSha(target, token)
      await writeTextFile(target, token, `${JSON.stringify(windchillSnapshotFile(view, source))}\n`, sha, `Windchill ${view.name}: ${source.rows.length} results fetched ${formatDateTime(source.fetchedAt)}`)
      try { localStorage.setItem(digestKey, JSON.stringify({ ...digests, [id]: `${scoped}#${digest}` })) } catch { /* next fetch commits again */ }
      note(id, 'success', `Saved to Git (${target.path}).`)
    } catch (error) { note(id, 'error', `Not saved to Git: ${error instanceof Error ? error.message : String(error)}`) }
  }
  // CON-118: Delete this export… — the export's files in Git (what the pop-up lists), then deleted as one commit.
  async function windchillExportFiles(viewId: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return (await import('./windchillRemoval')).windchillExportFiles(config, token, viewId)
  }
  async function deleteWindchillExport(viewId: string, name: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    assertCanImportWindchill()
    const result = await (await import('./windchillRemoval')).deleteWindchillExportInGit(config, token, viewId, name)
    try { const digests = JSON.parse(localStorage.getItem(digestKey) ?? '{}') as Record<string, string>; delete digests[`wc:${viewId}`]; localStorage.setItem(digestKey, JSON.stringify(digests)) } catch { /* only used to skip unchanged saves */ }
    return result
  }
  // One Windchill export (or view) from Git: Load from Git on its page. Null when Git has none; the results here are
  // replaced only by newer ones, and an export not set up here is added.
  // The Location analysis of an export (windchillLocationsFile) to windchill-analysis/<export>-locations.json.
  async function pushWindchillAnalysis(viewId: string, text: string, message: string): Promise<string> {
    if (!config || !token) throw new Error('Connect Git storage (My settings → Connections) first.')
    if (isSample) throw new Error('Not saved while the sample data is shown.')
    assertCanImportWindchill()
    const target = siblingConfig(config, `${windchillAnalysisFolder}/${viewId}-locations.json`)
    const sha = await fileSha(target, token)
    await writeTextFile(target, token, text, sha, message)
    return target.path
  }
  async function pullWindchillOne(viewId: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (loadRemovedWindchill().has(viewId)) return null
    const text = await readRawFile(siblingConfig(config, `${windchillFolder}/${viewId}.json`), token)
    if (!text) return null
    const file = parseWindchillSnapshot(text)
    if (file.view.id !== viewId) throw new Error(`${viewId}.json in Git belongs to another export.`)
    const views = loadWindchillViews()
    if (!views.some((view) => view.id === viewId)) { try { saveWindchillViews([...views, file.view]) } catch { /* shown for this session only */ } }
    const applied = applyWindchillSnapshots(store.state.windchillSources, [file]).applied.length > 0
    if (applied) store.update((draft) => { draft.windchillSources = applyWindchillSnapshots(draft.windchillSources, [file]).sources; return draft })
    return { applied, fetchedAt: file.source.fetchedAt, source: file.source }
  }
  // GIT-61: the Windchill exports in Git whose version (blob sha) differs from the one loaded here — read, applied and
  // remembered; with none loaded yet (the read at start failed or has not run) every export is read (pullWindchill).
  // Only a folder listing when nothing changed.
  async function pullWindchillChanged(): Promise<{ changed: string[]; failed: string[] }> {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (!exportVersions.size) { const result = await pullWindchill(); return { changed: result.files ? [`${result.files} export${result.files === 1 ? '' : 's'}`] : [], failed: result.failed } }
    const entries = notRemovedHere((await listFolder(siblingConfig(config, windchillFolder), token)).filter((entry) => entry.name.endsWith('.json')), loadRemovedWindchill())
    const changed: string[] = [], failed: string[] = []
    for (const entry of entries.filter((item) => exportVersions.get(item.name) !== item.sha)) {
      try { const result = await pullWindchillOne(entry.name.replace(/\.json$/, '')); exportVersions.set(entry.name, entry.sha); if (result) changed.push(entry.name.replace(/\.json$/, '')) } catch (failure) { failed.push(`${entry.name}: ${failure instanceof Error ? failure.message : String(failure)}`) }
    }
    return { changed, failed }
  }
  async function pullWindchill() {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const entries = notRemovedHere((await listFolder(siblingConfig(config, windchillFolder), token)).filter((entry) => entry.name.endsWith('.json')), loadRemovedWindchill())
    const files: WindchillSnapshotFile[] = [], failed: string[] = []
    for (const entry of entries) { try { const text = await readRawFile({ ...config, path: entry.path }, token); if (text) { files.push(parseWindchillSnapshot(text)); exportVersions.set(entry.name, entry.sha) } } catch { failed.push(entry.name) } }
    // Views not set up in this browser are added, to show their results.
    const views = loadWindchillViews(), known = new Set(views.map((view) => view.id))
    const added = files.filter((file) => !known.has(file.view.id)).map((file) => file.view)
    if (added.length) { try { saveWindchillViews([...views, ...added]) } catch { /* shown for this session only */ } }
    const { applied } = applyWindchillSnapshots(store.state.windchillSources, files)
    store.update((draft) => { draft.windchillSources = applyWindchillSnapshots(draft.windchillSources, files).sources; return draft })
    return { files: files.length, applied, added: added.length, failed }
  }
  return { removeSnapshots, snapshotNotes, pushSnapshot, pullSnapshots, pullSnapshot, pushWindchill, windchillExportFiles, deleteWindchillExport, pushWindchillAnalysis, pullWindchillOne, pullWindchill, pullWindchillChanged }
}
