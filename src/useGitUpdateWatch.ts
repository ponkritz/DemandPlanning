import { useEffect, useRef, useState } from 'react'
import { lastCommit, listEntries, type GitConfig } from './gitStorage'
import { isPlanningPath } from './planningSplit'
import { formatDateTime } from './format'
import { fileLabel, newerFiles, watchedFolders, watchFocusGapMs, watchIntervalMs, type FolderEntry, type RemoteChange } from './gitWatch'
import type { GitStatus } from './useGitPlanning'
import type { GitTracking } from './useGitTracking'

type WatchNeeds = Pick<GitTracking, 'watch' | 'remote' | 'setRemote' | 'otherWindows'> & {
  config: GitConfig | null
  token: string
  isSample: boolean
  dirty: boolean
  status: GitStatus
  load: (target?: GitConfig | null, key?: string, quiet?: boolean) => Promise<boolean | undefined>
  setMessage: (message: string) => void
}

// Part of useGitStorage: the check for newer files in Git while the app is open.
export function useGitUpdateWatch({ config, token, isSample, dirty, status, load, setMessage, watch, remote, setRemote, otherWindows }: WatchNeeds) {
  // GIT-15: every 5 minutes, and when the window comes back (at most once a minute), the folders of the shared files
  // are listed (no contents). Newer planning data is loaded at once unless this browser has unsaved changes to it;
  // GIT-18: every other newer file (and planning data with unsaved changes) is remembered with who saved it and when,
  // and shown on the pages that use it (App, PageGitNotice) — never a version this window saved itself (KB-82).
  const lastCheck = useRef(0)
  // OND-35: each check counted, so the row locks of the page in use are listed again on the same tick (no polling of their own).
  const [watchTick, setWatchTick] = useState(0)
  const latest = useRef({ dirty: false, status: 'off' as GitStatus })
  const checkForUpdates = useRef<() => Promise<void>>(async () => {})
  useEffect(() => { latest.current = { dirty, status } })
  useEffect(() => { checkForUpdates.current = async () => {
    if (!config || !token || isSample || document.visibilityState === 'hidden' || ['loading', 'saving'].includes(latest.current.status)) return
    lastCheck.current = Date.now()
    const tracked = { ...watch.current.seen }
    if (!Object.keys(tracked).length) return
    const listings: Record<string, FolderEntry[]> = {}
    for (const folder of watchedFolders(tracked)) {
      // OND-31: with the folders inside (a row-file page's rows folder is remembered by its version).
      try { listings[folder] = (await listEntries({ ...config, path: folder }, token)).map(({ path, sha: version }) => ({ path, sha: version })) } catch { /* tried again at the next check */ }
    }
    setWatchTick((count) => count + 1)
    // A file read or saved here during the check is left to the next one.
    const unchangedHere = (path: string) => watch.current.seen[path] === tracked[path]
    const changed = newerFiles(watch.current, listings).filter((entry) => unchangedHere(entry.path))
    if (!changed.length) return
    let others = changed
    if (changed.some((entry) => isPlanningPath(entry.path, config.path)) && !latest.current.dirty) {
      const loaded = await load(config, token, true)
      if (loaded) others = changed.filter((entry) => !isPlanningPath(entry.path, config.path))
      if (loaded) setMessage(`Updated from Git at ${formatDateTime(new Date().toISOString())}: newer planning data saved by someone else was loaded.`)
    }
    const found: RemoteChange[] = []
    for (const entry of others) {
      const otherWindow = (otherWindows.current[entry.path] ?? []).includes(entry.sha)
      const commit = otherWindow ? null : await lastCommit({ ...config, path: entry.path }, token)
      found.push({ ...entry, ...(commit?.by ? { by: commit.by } : {}), ...(commit?.at ? { at: commit.at } : {}), ...(otherWindow ? { otherWindow } : {}) })
    }
    // Set only for files still not read or saved here (a save that ended meanwhile has cleared them).
    setRemote((current) => ({ ...current, ...Object.fromEntries(found.filter((entry) => unchangedHere(entry.path) && !watch.current.busy[entry.path]).map((entry) => [entry.path, entry])) }))
  } })
  useEffect(() => {
    if (!config || !token || isSample) return
    lastCheck.current = Date.now()
    const run = () => { void checkForUpdates.current() }
    const timer = window.setInterval(run, watchIntervalMs)
    const back = () => { if (document.visibilityState !== 'hidden' && Date.now() - lastCheck.current >= watchFocusGapMs) run() }
    window.addEventListener('focus', back); document.addEventListener('visibilitychange', back)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back) }
  }, [config, token, isSample])
  // GIT-62: a page that shows streams asks for a check at once — at most once a minute, as when the window comes back.
  const lastAsked = useRef(0)
  const checkSoon = () => { if (!config || !token || isSample || Date.now() - lastAsked.current < watchFocusGapMs) return; lastAsked.current = Date.now(); void checkForUpdates.current() }
  const remoteChanges = config ? Object.keys(remote).sort().map((path) => ({ ...remote[path], label: fileLabel(path, config.path), planning: isPlanningPath(path, config.path) })) : []
  return { watchTick, remoteChanges, checkSoon }
}
