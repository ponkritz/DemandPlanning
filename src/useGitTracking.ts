import { useEffect, useRef, useState } from 'react'
import { readTextFile, writeTextFile, type GitConfig } from './gitStorage'
import { beginSave, emptyWatch, endSave, rememberOwn, type RemoteChange, type WatchState } from './gitWatch'

// Part of useGitStorage: what this window knows of the shared files in Git — the versions read or saved here, the
// newer ones in Git, the text each save is merged from, the saves on their way and the other windows' saves.
export function useGitTracking(config: GitConfig | null) {
  // GIT-15: the version of every shared file read or written here, to notice what others save while the app is open;
  // GIT-18 (KB-82): with the versions this window saved (and the ones they replaced) and the saves on their way.
  const watch = useRef<WatchState>(emptyWatch())
  // Newer versions in Git not loaded here yet (path → who and when), shown on the pages that use them (GIT-18);
  // reading or saving a file drops it.
  const [remote, setRemote] = useState<Record<string, RemoteChange>>({})
  // GIT-17: the text last read or written here per file: the base a queued save is merged from.
  const seenText = useRef<Record<string, string | null>>({})
  const forget = (path: string) => setRemote((current) => path in current ? Object.fromEntries(Object.entries(current).filter(([key]) => key !== path)) : current)
  const remember = (path: string, version: string | null) => { watch.current.seen[path] = version; forget(path) }
  // A version saved here: this window's own (GIT-18), also announced to the other windows of this browser.
  const rememberSaved = (path: string, version: string | null, replaced?: string | null) => { rememberOwn(watch.current, path, version, replaced); forget(path); announce(path, version) }
  async function trackRead(target: GitConfig, key: string) { const read = await readTextFile(target, key); remember(target.path, read.sha); seenText.current[target.path] = read.text; noteStreams(target.path, read.sha); return read }
  // GIT-29: the version of the shared Streams file (azure-views.json) as last read or saved here.
  const [streamsSha, setStreamsSha] = useState<string | null>(null)
  const streamsShaRef = useRef<string | null>(null)
  const noteStreams = (path: string, version: string | null) => { if (/(^|\/)azure-views\.json$/.test(path)) { streamsShaRef.current = version; setStreamsSha(version) } }
  // GIT-18: a file with a save of this window on its way is left to the next check.
  async function saving<T>(path: string, run: () => Promise<T>): Promise<T> { beginSave(watch.current, path); try { return await run() } finally { endSave(watch.current, path) } }
  // GIT-18: the versions saved in the other windows of this browser (same repository), so their notice says so.
  const scopeKey = config ? `${config.owner}/${config.repo}@${config.branch}` : ''
  const otherWindows = useRef<Record<string, (string | null)[]>>({})
  const channel = useRef<BroadcastChannel | null>(null)
  // Another repository or branch: nothing known of the one before counts for it.
  const knownScope = useRef(scopeKey)
  useEffect(() => {
    if (knownScope.current === scopeKey) return
    knownScope.current = scopeKey
    watch.current = { ...emptyWatch(), busy: watch.current.busy }
    seenText.current = {}; otherWindows.current = {}; streamsShaRef.current = null
    setRemote({}); setStreamsSha(null)
  }, [scopeKey])
  useEffect(() => {
    if (!scopeKey || typeof BroadcastChannel === 'undefined') return
    const opened = new BroadcastChannel('demand-planning-git-saves-v1')
    opened.onmessage = (event: MessageEvent<{ scope?: unknown; path?: unknown; sha?: unknown }>) => {
      const { scope, path, sha } = event.data ?? {}
      if (scope !== scopeKey || typeof path !== 'string' || !(typeof sha === 'string' || sha === null)) return
      otherWindows.current[path] = [...(otherWindows.current[path] ?? []), sha].slice(-20)
    }
    channel.current = opened
    return () => { opened.close(); channel.current = null }
  }, [scopeKey])
  function announce(path: string, version: string | null) { try { channel.current?.postMessage({ scope: scopeKey, path, sha: version }) } catch { /* another window says "someone else" */ } }
  async function trackWrite(target: GitConfig, key: string, text: string, version: string | null, commitMessage: string) { return saving(target.path, async () => { const written = await writeTextFile(target, key, text, version, commitMessage); rememberSaved(target.path, written.sha, version); seenText.current[target.path] = text; noteStreams(target.path, written.sha); return written }) }
  return { watch, remote, setRemote, seenText, forget, remember, rememberSaved, trackRead, trackWrite, streamsSha, streamsShaRef, saving, scopeKey, otherWindows }
}
export type GitTracking = ReturnType<typeof useGitTracking>
