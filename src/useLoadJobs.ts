import { useState, useSyncExternalStore } from 'react'
import { subscribeJobs } from './backgroundJobs'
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
    await step('Planning data', async () => { if (!confirmReplace(git.dirty, git.status === 'conflict')) return 'planning data skipped: your unsaved changes were kept'; await git.load(); return 'planning data (baselines, release scope, region / role mapping)' })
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
  async function loadCustomStreams() { await reloadCustomStreams(); return 'custom streams' }
  // GIT-36: Load latest Release Details — the Stream mapping only (the forced pop-up's job); the Release Details pages
  // then fetch their data as they always do.
  async function loadReleaseDetails(progress: (text: string) => void = () => undefined) {
    const loaded: string[] = [], failed: string[] = []
    const step = async (label: string, run: () => Promise<string>) => { progress(`Loading ${label.toLowerCase()}…`); try { loaded.push(await run()) } catch (failure) { failed.push(`${label}: ${failure instanceof Error ? failure.message : String(failure)}`) } }
    await step('Custom streams', loadCustomStreams)
    await step('Stream mapping', loadConnectionSetup)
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
  return { startJob, streamsRun, setStreamsRun, loadRunning, streamsSkipped, setStreamsSkipped, streamsDue }
}
