import { useCallback, useEffect, useRef, useState } from 'react'
import { setSampleGitGuard } from './viewAs'
import type { useAppStore } from './store'
import { canWrite, historyUrl, loadGitConfig, loadGitToken, siblingConfig, type GitConfig } from './gitStorage'
import { setupFolderOf } from './planningSplit'
import { historyPath } from './history'
import { listValidationDocuments as listPackage, readValidationDocument as readPackage } from './toolValidation'
import { packTemplateFile, piFormFile } from './fileNames'
import { meetingTemplateFile } from './piMeetingFile'
import { snapshotFolder } from './gitSnapshots'
import { kpiTrackerFile } from './kpiTracker'
import { customStreamsFile } from './customStreams'
import { toolValidationsFile } from './toolValidationsBasics'
import { sharedListsFile } from './sharedLists'
import { onDemandPath } from './onDemand'
import { lockSettingsFile } from './rowLocks'
import { menuLayoutFile } from './menuLayout'
import { storyHoursFile } from './storyHours'
import { recordsSetupFile } from './recordsSetup'
import { useGitTracking } from './useGitTracking'
import { useGitSaveQueue } from './useGitSaveQueue'
import { useGitPlanning } from './useGitPlanning'
import { useGitUpdateWatch } from './useGitUpdateWatch'
import { useGitSharedFiles } from './useGitSharedFiles'
import { useGitViews } from './useGitViews'
import { useGitRecords } from './useGitRecords'
import { useGitMeetings } from './useGitMeetings'
import { useGitPageFiles } from './useGitPageFiles'
import { useGitRowPages } from './useGitRowPages'
import { useGitSnapshots } from './useGitSnapshots'
import { useGitPeople } from './useGitPeople'

export type { GitStatus } from './useGitPlanning'
export type { RecordFileKind } from './useGitRecords'

// Keeps the resource mapping, the capacity settings (and the baseline rules and release scopes of the removed
// Baselines page, NAV-65, carried as read) in a GitHub data file. Loads it on start when a
// repository and token are configured in this browser; saving is an explicit commit with a message.
// The hook is split by concern into the useGit*.ts modules it calls below; they are called in this order so that their
// effects run in the order they had in one hook.
export function useGitStorage(store: ReturnType<typeof useAppStore>, isSample: boolean) {
  const [config, setConfig] = useState<GitConfig | null>(() => loadGitConfig())
  const [token, setToken] = useState(() => loadGitToken())
  // What this window knows of the shared files (GIT-15, GIT-17, GIT-18, GIT-29) and the queue of merged saves (GIT-17).
  const tracking = useGitTracking(config)
  const { watch, remote, remember, trackRead } = tracking
  const saveQueue = useGitSaveQueue(config, tracking)
  const { queueState, retryQueued, handOverQueued } = saveQueue
  const connected = Boolean(config && token)
  // A read-only token (e.g. the viewers' shared token): the planning data is shown but not edited here.
  const accessKey = config && token ? `${config.owner}/${config.repo}|${token}` : ''
  const [writable, setWritable] = useState<{ key: string; value: boolean | null }>({ key: '', value: null })
  // The pending write check, for saves queued before it has answered (null: the check itself failed).
  const writeCheck = useRef<Promise<boolean | null>>(Promise.resolve(null))
  useEffect(() => {
    if (!config || !token) return
    let active = true
    const key = `${config.owner}/${config.repo}|${token}`
    const check = canWrite(config, token).then((value) => value, () => null)
    writeCheck.current = check
    void check.then((value) => { if (active) setWritable({ key, value }) })
    return () => { active = false }
  }, [config, token])
  const readOnly = connected && writable.key === accessKey && writable.value === false
  // SMP-07: every Git write is refused while the synthetic sample is loaded (viewAs.ts assertNotViewingAs).
  useEffect(() => { setSampleGitGuard(isSample); return () => setSampleGitGuard(false) }, [isSample])
  const planning = useGitPlanning({ store, isSample, config, token, setConfig, setToken, connected, watch, forget: tracking.forget, remember, rememberSaved: tracking.rememberSaved })
  const { status, message, commitUrl, planningMode, dirty, load, startReadEnded, connect, save, disconnect } = planning
  const { watchTick, remoteChanges, checkSoon } = useGitUpdateWatch({ config, token, isSample, dirty, status, load, setMessage: planning.setMessage, watch, remote, setRemote: tracking.setRemote, otherWindows: tracking.otherWindows })

  // DOC-17: only browse and download; a Contents: Read PAT is sufficient.
  async function listValidationDocuments() {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return listPackage(config, token)
  }
  async function readValidationDocument(path: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return readPackage(config, token, path)
  }

  // Access roles (access.json): read by everyone with Git storage; saved only with a token that can write. The version
  // read is required to save, so a concurrent change is refused rather than overwritten.
  const accessConfig = config ? siblingConfig(config, 'access.json') : null
  const readAccess = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return trackRead(siblingConfig(config, 'access.json'), token)
  // trackRead comes from useGitTracking: as in one hook, not a dependency.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, token])
  const shared = { isSample, config, token, readOnly, ...tracking, ...saveQueue }
  const sharedFiles = useGitSharedFiles(shared)
  const views = useGitViews({ ...shared, store, writeCheck, readCustomStreams: sharedFiles.readCustomStreams })
  const records = useGitRecords(shared)
  const meetings = useGitMeetings(shared)
  const pageFiles = useGitPageFiles(shared)
  const { stems, listOnDemand, readOnDemand, writeOnDemand, removeOnDemand, pagePath, pageOthers, dashboardPathOf, copySetsOf, removeCopies, pageFilesNote, readDashboard, writeDashboard, removeDashboard } = pageFiles
  const rowPages = useGitRowPages({ ...shared, ...pageFiles })
  // PAL-04, PAL-05, PAL-10: the People and access saves (one commit with their log entries), the log and its fill.
  const people = useGitPeople({ config, token, isSample, rememberSaved: tracking.rememberSaved, seenText: tracking.seenText, saving: tracking.saving, queue: saveQueue.queue, adoptPeopleCommit: planning.adoptPeopleCommit })
  const snapshots = useGitSnapshots({ store, isSample, config, token, writeCheck, readViewRemovals: views.readViewRemovals })


  // The one object the app uses (GitStorage): the parts' own keys, then those made here.
  return { listValidationDocuments, readValidationDocument, ...people, planningMode, ...records, ...sharedFiles, ...meetings, ...rowPages, ...snapshots, ...views, recordsSetupHistory: config ? historyUrl(siblingConfig(config, recordsSetupFile)) : '', queueState, retryQueued, handOverQueued, packTemplateHistory: config ? historyUrl(siblingConfig(config, packTemplateFile)) : '', meetingTemplateHistory: config ? historyUrl(siblingConfig(config, meetingTemplateFile)) : '', config, connected, readOnly, status, message, dirty, commitUrl, history: config ? historyUrl(planningMode === 'split' || planningMode === 'none' ? { ...config, path: setupFolderOf(config.path) } : config) : '', isSample, load: () => load(), startReadEnded, connect, remoteChanges, save, disconnect, accessScope: accessConfig && token ? `${accessConfig.owner}/${accessConfig.repo}@${accessConfig.branch}:${accessConfig.path}` : '', accessPath: accessConfig?.path ?? '', accessHistory: accessConfig ? historyUrl(accessConfig) : '', readAccess, epicSetupHistory: config ? historyUrl(siblingConfig(config, 'epic-setup.json')) : '', featureSetupHistory: config ? historyUrl(siblingConfig(config, 'feature-setup.json')) : '', customStreamsHistory: config ? historyUrl(siblingConfig(config, customStreamsFile)) : '', kpiTrackerHistory: config ? historyUrl(siblingConfig(config, kpiTrackerFile)) : '', toolValidationsHistory: config ? historyUrl(siblingConfig(config, toolValidationsFile)) : '', piFormHistory: config ? historyUrl(siblingConfig(config, piFormFile)) : '', sharedListsHistory: config ? historyUrl(siblingConfig(config, sharedListsFile)) : '', historyFileHistory: config ? historyUrl(siblingConfig(config, historyPath)) : '', meetingsHistory: (folder: string) => config ? historyUrl(siblingConfig(config, folder)) : '', monthlyPackHistory: (name: string) => config ? historyUrl(siblingConfig(config, name)) : '', listOnDemand, readOnDemand, writeOnDemand, removeOnDemand, watchTick, checkSoon, broadcastsHistory: config ? historyUrl(siblingConfig(config, 'broadcasts.json')) : '', rowLocksHistory: config ? historyUrl(siblingConfig(config, lockSettingsFile)) : '', storyHoursHistory: config ? historyUrl(siblingConfig(config, storyHoursFile)) : '', readDashboard, writeDashboard, removeDashboard, dashboardHistory: (id: string) => config ? historyUrl(siblingConfig(config, dashboardPathOf(id))) : '', dashboardPathOf, copySetsOf, removeCopies, menuLayoutHistory: config ? historyUrl(siblingConfig(config, menuLayoutFile)) : '', onDemandHistory: (id: string) => config ? historyUrl(siblingConfig(config, (stems.current[id]?.path ?? onDemandPath(id)).replace(/\/$/, ''))) : '', pagePath, pageOthers, pageFilesNote, snapshotsHistory: config ? historyUrl(siblingConfig(config, snapshotFolder)) : '' }
}
export type GitStorage = ReturnType<typeof useGitStorage>
