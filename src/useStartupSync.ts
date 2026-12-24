import { useEffect, useRef, useState } from 'react'
import { runInBackground } from './backgroundJobs'
import { fetchAllResult } from './fetchOrder'
import { connectionPresets, parseConnectionPresets, presetsSource, setConnectionPresets } from './connectionPresets'
import { gitSyncedIds, markViewsSynced, removeDuplicateConnections } from './viewDefinitions'
import { listAzureConnectionProfiles } from './azureCredentials'
import { teamPeopleOnce, type KnownPerson } from './ownerPeople'
import { fetchTeamMembers } from './azureRead'
import type { PageProps } from './pages/types'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { WindchillWorkspace } from './useWindchill'

// GIT-55: resolves when the browser is idle (at most 5 seconds later; at once where idle callbacks are missing).
const whenIdle = () => new Promise<void>((resolve) => { if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 5000 }); else setTimeout(resolve, 0) })

// The app shell's start-up reads (split from App.tsx): the shared setup from Git, duplicate connections removed, the
// start-up fetch, the Time Writing team and the on-prem views' data from Git — each once per page load.
export function useStartupSync(store: PageProps['store'], git: GitStorage, azure: AzureWorkspace, windchill: WindchillWorkspace) {
  // At start with Git storage: the shared connection setup in Git is the default for every user (connections
  // changed here are kept); the Windchill exports saved to Git are loaded too, and in the web app the on-prem view data.
  const pulled = useRef(false)
  const [setupSynced, setSetupSynced] = useState(false)
  useEffect(() => {
    if (pulled.current || !store.ready || !git.connected || azure.isSample || git.status === 'loading') return
    pulled.current = true
    // The start-up fetch waits only for the connection setup (KB-38); the on-prem views' data is read from Git after
    // the start-up fetch (GIT-55, below).
    // The connection presets from Git (connection-presets.json) are read alongside, and the setup counts as in place only
    // when both have ended, so the duplicate check below keeps the preset IDs. A missing file: no presets, silently;
    // any other failure is ignored (trial).
    // CON-162: its version is kept, so a save from the app is refused when the file was changed meanwhile.
    const presets = git.readConnectionPresets().then((file) => { if (presetsSource().status !== 'loaded') setConnectionPresets(file.text ? parseConnectionPresets(file.text) : [], { status: 'loaded', fromGit: Boolean(file.text), sha: file.sha }) })
      .catch((failure) => { if (presetsSource().status !== 'loaded') setConnectionPresets(connectionPresets, { status: 'failed', error: failure instanceof Error ? failure.message : String(failure) }) })
    const setup = Promise.allSettled([git.syncViews(azure.creatorEmail).catch(() => null), presets])
      .finally(() => { azure.reloadConnectionProfiles(); setSetupSynced(true) })
    const exports = git.pullWindchill().then(() => windchill.reload()).catch(() => { /* shown when loading from Git on the import page */ })
    // SPD-33: the read of Git storage at start ends when both chains have ended — loaded or failed.
    void Promise.allSettled([setup, exports]).then(() => git.startReadEnded())
  }, [store.ready, git, azure, windchill])
  // Duplicate connections (same server, project, role and query — e.g. one from the shared setup and one set up again)
  // are removed once the setup is in place: the copy with the shared ID stays, the other goes with its data here and,
  // with a Git token that can save, in Git too, so nothing is listed, fetched or matched twice.
  const deduped = useRef(false)
  useEffect(() => {
    if (deduped.current || !store.ready || (git.connected && !setupSynced)) return
    deduped.current = true
    // The copy kept: the one from the shared setup in Git, else from a preset, else the first saved.
    const removed = removeDuplicateConnections([...gitSyncedIds(), ...connectionPresets.flatMap((preset) => preset.id ? [preset.id] : [])])
    if (!removed.length) return
    const ids = removed.map((profile) => profile.id)
    store.update((draft) => { draft.azureSources = (draft.azureSources ?? []).filter((source) => !ids.includes(source.connectionId)); return draft })
    azure.reloadConnectionProfiles()
    if (git.connected && !git.readOnly && !azure.isSample) {
      const names = removed.map((profile) => profile.viewName || profile.reason).join(', ')
      void git.removeSnapshots(ids, `Remove duplicate connections: ${names}`).catch(() => undefined)
      void git.shareViews(listAzureConnectionProfiles(), `Remove duplicate connections: ${names}`, ids).then(() => markViewsSynced(listAzureConnectionProfiles())).catch(() => undefined)
    }
  }, [store, git, azure, setupSynced])
  // Every start (opening the app, Force Update, reload) fetches the cloud connections once, after the shared
  // connection setup from Git is in place — or after 10 seconds when Git is slow or does not answer (KB-38). The fetch
  // runs as a background job, so the top bar shows it, its result, or why the Time Writing connection was not fetched.
  const [gitWaitOver, setGitWaitOver] = useState(false)
  useEffect(() => { const timer = window.setTimeout(() => setGitWaitOver(true), 10000); return () => window.clearTimeout(timer) }, [])
  const autoFetched = useRef(false)
  // GIT-55: the start-up fetch has ended (fetched, failed or nothing to fetch) — the on-prem views' data from Git waits for it.
  const [startFetchOver, setStartFetchOver] = useState(false)
  // PGB-21: the members of the Time Writing connection's team (CAP-30), read once after the start fetch and kept for the
  // session; offered as page and group co-owners with everyone Assigned To fetched work. Refused: nobody, silently.
  const [teamPeople, setTeamPeople] = useState<KnownPerson[]>([])
  const readTeam = useRef(() => {})
  useEffect(() => { readTeam.current = () => {
    const config = azure.config, pat = azure.pat.trim()
    if (!config || !pat || azure.isSample || !config.organization || !config.project || !config.team) return
    void teamPeopleOnce(`${config.organization}/${config.project}/${config.team}`, () => fetchTeamMembers(config, pat)).then(setTeamPeople)
  } })
  useEffect(() => {
    if (autoFetched.current || !store.ready || azure.isSample || (git.connected && !setupSynced && !gitWaitOver)) return
    autoFetched.current = true
    // Nothing is shown when no connection is set up here (first start, sample data only).
    if (!azure.connectionProfiles.length) return
    runInBackground('startup:fetch', 'Fetch Azure DevOps at start', async (progress) => {
      try {
        progress('Fetching the Time Writing connection…')
        const result = await azure.fetchCloud()
        // PGB-21: then the Time Writing team's members, once per session, for the co-owner list (quietly; no job text).
        readTeam.current()
        const text = result.skipped || (result.targets ? fetchAllResult(result.ok, result.targets, result.notFetched).text : 'Nothing to fetch.')
        return { text, failed: Boolean(result.skipped) || result.ok < result.targets }
      } finally { setStartFetchOver(true) }
    })
  }, [store.ready, azure, git.connected, setupSynced, gitWaitOver])
  // GIT-55: in the web app the on-prem views' data saved to Git is read after start — once the shared connection setup
  // is in place and the start-up fetch has ended (or 60 seconds after the setup, if that fetch takes longer), when the
  // browser is idle; then file by file, each applied as soon as it is read, so the app stays usable meanwhile.
  const [snapshotWaitOver, setSnapshotWaitOver] = useState(false)
  useEffect(() => { if (!setupSynced) return; const timer = window.setTimeout(() => setSnapshotWaitOver(true), 60000); return () => window.clearTimeout(timer) }, [setupSynced])
  const snapshotsPulled = useRef(false)
  const [snapshotsOver, setSnapshotsOver] = useState(false)
  useEffect(() => {
    if (snapshotsPulled.current || window.azureDevOps || !git.connected || azure.isSample || !setupSynced || !(startFetchOver || snapshotWaitOver || (autoFetched.current && !azure.connectionProfiles.length))) return
    snapshotsPulled.current = true
    void whenIdle().then(() => git.pullSnapshots()).catch(() => { /* shown when loading from Settings */ }).finally(() => setSnapshotsOver(true))
  }, [git, azure.isSample, azure.connectionProfiles.length, setupSynced, startFetchOver, snapshotWaitOver])
  // FET-29: then the on-premises streams, once — after the start-up fetch and, in the web app with Git storage, after the
  // data saved in Git, so data someone fetched in the last hour is not read again. Nothing is shown when none is due.
  const onPremFetched = useRef(false)
  useEffect(() => {
    if (onPremFetched.current || !store.ready || azure.isSample || !startFetchOver || (git.connected && !window.azureDevOps && !snapshotsOver)) return
    onPremFetched.current = true
    if (!azure.onPremStreamsDue()) return
    runInBackground('startup:on-prem', 'Fetch on-premises streams at start', async (progress) => azure.fetchOnPremStreams(progress))
  }, [store.ready, azure, git.connected, startFetchOver, snapshotsOver])
  return { setupSynced, teamPeople }
}
