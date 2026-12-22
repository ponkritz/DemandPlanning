import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { runInBackground, subscribeJobs } from './backgroundJobs'
import { streamsUpdateDue } from './streamsUpdate'
import { loadJobRunning, startLoadJob, type LoadKind } from './loadEverythingJob'
import { confirmReplace } from './gitStorage'
import type { GitStorage } from './useGitStorage'
import type { AzureWorkspace } from './useAzureWorkspace'
import type { WindchillWorkspace } from './useWindchill'
import type { Access } from './useAccess'

// Load everything and Load latest Release Details (split from App.tsx). The Feature setup and the custom streams are
// read in the shell after this hook, so they are reached through these two functions, called only when a load runs.
export interface LoadJobsInput {
  git: GitStorage; azure: AzureWorkspace; windchill: WindchillWorkspace; access: Access; setupSynced: boolean
  startersRef: { current: () => Promise<string> }
  reloadFeatureSetup: () => Promise<unknown>; reloadCustomStreams: () => Promise<unknown>
}

export function useLoadJobs({ git, azure, windchill, access, setupSynced, startersRef, reloadFeatureSetup, reloadCustomStreams }: LoadJobsInput) {
  // Admin → Data & history: everything shared through Git, loaded now (as at start, plus the planning data, roles and
  // Feature setup); each part reports separately so one failure does not hide the rest.
  // GIT-33: the work of the background job (loadEverythingJob.ts); progress names the part being loaded.
  async function loadEverything(progress: (text: string) => void = () => undefined) {
    const loaded: string[] = [], failed: string[] = []
    const step = async (label: string, run: () => Promise<string>) => { progress(`Loading ${label.toLowerCase()}…`); try { loaded.push(await run()) } catch (failure) { failed.push(`${label}: ${failure instanceof Error ? failure.message : String(failure)}`) } }
    await step('Planning data', async () => { if (!(await confirmReplace(git.dirty, git.status === 'conflict'))) return 'planning data skipped: your unsaved changes were kept'; await git.load(); return 'planning data (region / role mapping, capacity settings)' })
    await step('Starter views', () => startersRef.current())
    await step('Connection setup', loadConnectionSetup)
    await step('Custom streams', loadCustomStreams)
    await step('On-prem view data', async () => { const result = await git.pullSnapshots(); return `${result.files} on-prem view data file${result.files === 1 ? '' : 's'} (${result.applied.length} newer than here)` })
    await step('Windchill exports', async () => { const result = await git.pullWindchill(); await windchill.reload(); return `${result.files} Windchill export${result.files === 1 ? '' : 's'} (${result.applied.length} newer)` })
    await step('Access roles', async () => { await access.reload(); return 'access roles' })
    await step('Feature setup', async () => { await reloadFeatureSetup(); return 'Feature setup' })
    return { loaded, failed }
  }
  // The Stream mapping part of a load: the connection setup (azure-views.json with its markers, the person's Other views,
  // CON-120) merged as at start (syncViews), and the custom streams (custom-streams.json).
  async function loadConnectionSetup() { const result = await git.syncViews(azure.creatorEmail); azure.reloadConnectionProfiles(); return result ? `connection setup (${result.added.length} added, ${result.updated.length} updated, ${result.removed.length} removed, ${result.kept.length} kept as changed here)` : 'no connection setup in Git' }
  async function loadChangedExports() { const result = await git.pullWindchillChanged(); if (result.changed.length) await windchill.reload(); if (result.failed.length) throw new Error(result.failed.join('; ')); return result.changed.length ? `Windchill exports (${result.changed.join(', ')})` : 'Windchill exports (no newer one)' }
  async function loadCustomStreams() { await reloadCustomStreams(); return 'custom streams' }
  // GIT-36: Load latest Release Details — the Stream mapping only (the forced pop-up's job); the Release Details pages
  // then fetch their data as they always do.
  async function loadReleaseDetails(progress: (text: string) => void = () => undefined) {
    const loaded: string[] = [], failed: string[] = []
    const step = async (label: string, run: () => Promise<string>) => { progress(`Loading ${label.toLowerCase()}…`); try { loaded.push(await run()) } catch (failure) { failed.push(`${label}: ${failure instanceof Error ? failure.message : String(failure)}`) } }
    await step('Custom streams', loadCustomStreams)
    await step('Stream mapping', loadConnectionSetup)
    // GIT-61: the Windchill exports the streams read (S&S IT, ECP, the Model part of Content / Model Releases) too.
    await step('Windchill exports', loadChangedExports)
    return { loaded, failed }
  }
  // GIT-29…GIT-31: the forced load, once per change of the shared Streams file (azure-views.json)
  // and once for everyone after this release; never in View as, with the sample, without Git or for this computer's own
  // save. It can never be skipped: after a failed load it shows the Git storage connection setup with Retry (GIT-31).
  // GIT-33…GIT-35: Load everything runs as a background job (Jobs done): the pop-up closes at once and stays closed while
  // the job runs — whatever the load does meanwhile (the planning data reloading, this computer's own save of the
  // Streams file) —; one job at a time; a failed job brings the pop-up back in its failed state.
  const [streamsRun, setStreamsRun] = useState<{ failed?: string[] }>({})
  const loadRunning = useSyncExternalStore(subscribeJobs, loadJobRunning)
  // GIT-36…GIT-38: the pop-up starts Load latest Release Details; My settings → Servers and PATs starts Load
  // everything. One at a time: while either runs, neither starts. A failure of either brings the pop-up back failed
  // while the Streams file is not loaded here.
  const startJob = (kind: LoadKind) => {
    const done = startLoadJob(kind, kind === 'mapping' ? loadReleaseDetails : loadEverything, git.streamsRepository, git.streamsVersionNow)
    if (!done) return null
    setStreamsRun({})
    return done.then((result) => { setStreamsRun(result.failed.length ? { failed: result.failed } : {}); return result })
  }
  // GIT-32: Continue without loading after a GitHub outage — for this session; the pop-up comes back at the next start.
  const [streamsSkipped, setStreamsSkipped] = useState(false)
  const streamsDue = streamsUpdateDue({ connected: git.connected, isSample: azure.isSample || git.isSample, viewingAs: Boolean(access.viewingAs), ready: setupSynced && git.status !== 'loading', repository: git.streamsRepository, version: git.streamsVersion, saving: git.streamsSaving })
  // GIT-60: no click — a newer Streams file in Git (at start or found by the check while the app is open, GIT-18) is
  // loaded at once as the background job Load latest Release Details, once per version; the pop-up shows only when that
  // load failed (GIT-31). Never in View as, with the sample or without Git (streamsUpdateDue).
  const autoVersion = useRef<string | null>(null)
  useEffect(() => {
    if (!streamsDue || loadRunning || streamsRun.failed || streamsSkipped || autoVersion.current === git.streamsVersion) return
    autoVersion.current = git.streamsVersion
    void startJob('mapping')
  })
  // GIT-61, GIT-62: the Windchill exports and the custom streams newer in Git are loaded quietly — after each check while
  // the app is open (every 5 minutes, when the window comes back, when a stream page is opened) and once after start
  // (a retry of the read at start). A background job is listed only when something was loaded or failed.
  const customFile = git.remoteChanges.some((entry) => /(^|\/)custom-streams\.json$/.test(entry.path))
  const exportsBusy = useRef(false)
  useEffect(() => {
    if (!setupSynced || !git.connected || git.isSample || azure.isSample || access.viewingAs || exportsBusy.current || loadRunning) return
    exportsBusy.current = true
    void (async () => {
      try {
        const result = await git.pullWindchillChanged()
        if (result.changed.length) await windchill.reload()
        if (result.changed.length || result.failed.length) runInBackground('streams-auto-exports', 'Windchill exports from Git', async () => ({ text: [result.changed.length ? `Loaded: ${result.changed.join(', ')}.` : '', result.failed.length ? `Not loaded: ${result.failed.join('; ')}.` : ''].filter(Boolean).join(' '), ...(result.failed.length ? { failed: true } : {}) }))
      } catch (failure) {
        runInBackground('streams-auto-exports', 'Windchill exports from Git', async () => ({ text: `Not loaded: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true }))
      } finally { exportsBusy.current = false }
    })()
    // Runs after start and after every check of the watch (watchTick).
  }, [setupSynced, git.watchTick, git.connected, git.isSample, azure.isSample, access.viewingAs])
  useEffect(() => {
    if (!customFile || loadRunning) return
    void reloadCustomStreams().catch(() => undefined)
  }, [customFile])
  return { startJob, streamsRun, setStreamsRun, loadRunning, streamsSkipped, setStreamsSkipped, streamsDue }
}
