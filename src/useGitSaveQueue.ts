import { useEffect, useRef, useState } from 'react'
import { historyUrl, siblingConfig, type GitConfig } from './gitStorage'
import { saveStamp, SaveQueue, writeQueuedText, type Merge, type QueueState } from './gitSaveQueue'
import type { GitTracking } from './useGitTracking'

type LazyMerge = { load: () => Promise<Merge> }

// Part of useGitStorage: the queue of the saves to the shared files that are merged rather than refused (GIT-17).
export function useGitSaveQueue(config: GitConfig | null, { seenText, saving, rememberSaved }: Pick<GitTracking, 'seenText' | 'saving' | 'rememberSaved'>) {
  // GIT-17: saves to the shared files that are merged rather than refused, queued per file in the order of their time.
  const queue = useRef(new SaveQueue())
  const [queueStates, setQueueStates] = useState<Record<string, QueueState>>({})
  const queued = useRef(new Set<string>())
  useEffect(() => queue.current.subscribe(() => setQueueStates(Object.fromEntries([...queued.current].map((path) => [path, queue.current.state(path)])))), [])
  // NFR-08: a merge can be loaded when the save runs ({ load }), so its module is not part of the main script.
  function queueText(target: GitConfig, key: string, text: string, commitMessage: string, mergeOf: Merge | LazyMerge, at = saveStamp(), from?: string | null) {
    queued.current.add(target.path)
    // KB-80: the base is the version the change was made from — the one read or written here when it is queued — so
    // a save queued behind another save of this browser, or retried after later saves, is merged, never written over them.
    // from (PIR-187, KB-180): the version the caller made the change from when it knows it (the arrangement a deck was
    // opened with) — a later read of the file here does not make an older copy look current.
    const base = from !== undefined ? from : seenText.current[target.path] ?? null
    return saving(target.path, () => queue.current.enqueue(target.path, at, () => saving(target.path, async () => {
      const merge = typeof mergeOf === 'function' ? mergeOf : await mergeOf.load()
      const result = await writeQueuedText(target, key, { text, base, at, message: commitMessage, merge })
      rememberSaved(target.path, result.sha, result.replaced); seenText.current[target.path] = result.text
      return { sha: result.sha ?? '', commitUrl: result.commitUrl || historyUrl(target), merged: result.merged, unchanged: result.unchanged, keptNewer: false, text: result.text }
    })))
  }
  const queueState = (file: string): QueueState => (config ? queueStates[siblingConfig(config, file).path] : undefined) ?? { waiting: 0, failed: 0, error: '' }
  const retryQueued = (file: string) => config ? queue.current.retry(siblingConfig(config, file).path) : Promise.resolve([])
  // M02-003: a failed save the caller keeps itself (with Retry and Discard) taken out of the queue.
  const handOverQueued = (failure: unknown) => queue.current.handOver(failure)
  return { queue, queued, queueText, queueState, retryQueued, handOverQueued }
}
export type GitSaveQueue = ReturnType<typeof useGitSaveQueue>
