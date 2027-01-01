/* eslint-disable react-hooks/exhaustive-deps -- the refs and functions passed in are useGitStorage's own (one hook
   split into parts), as in the other useGit*.ts parts. */
import { useRef } from 'react'
import { commitSaver, listEntries, readTextFile, type GitConfig } from './gitStorage'
import { blobSha } from './planningSplit'
import { commitPeopleChange, peoplePaths, type PeopleChange, type PeopleResult } from './peopleSave'
import { backfillFileName, logFileOf, logStamp, parseLog, parseProgress, saverOf, serializeProgress, type BackfillProgress, type LogEntry } from './peopleLog'
import type { BackfillPlan, BackfillResult } from './peopleBackfill'
import type { GitTracking } from './useGitTracking'
import type { GitSaveQueue } from './useGitSaveQueue'

type PeopleNeeds = Pick<GitTracking, 'rememberSaved' | 'seenText' | 'saving'> & Pick<GitSaveQueue, 'queue'> & {
  config: GitConfig | null
  token: string
  isSample: boolean
  adoptPeopleCommit: (result: PeopleResult, changedKeys?: string[]) => Promise<void>
}
// What a People and access save passes (the time and who saved are added here, PAL-03).
export type PeopleSave = Omit<PeopleChange, 'at' | 'by' | 'byName'>
export interface PeopleLogRead { entries: LogEntry[]; problems: string[] }

// Part of useGitStorage: the People and access saves (PAL-04) — each one commit of its change and its log entries,
// queued in this browser in the order they were made (GIT-17) — the reading of the log (PAL-05; only for the managers,
// PAL-06, decided by the caller) and the fill from Git history (PAL-10…PAL-12).
export function useGitPeople({ config, token, isSample, rememberSaved, seenText, saving, queue, adoptPeopleCommit }: PeopleNeeds) {
  const listeners = useRef(new Set<(entries: LogEntry[]) => void>())
  const ready = () => {
    if (!config || !token) throw new Error('Connect Git storage first (My settings → Connections).')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return { config, token }
  }
  const logFolder = config ? peoplePaths(config).log : ''

  // PAL-04: one save = one commit, after the saves of this browser made before it. A failure is not kept in the queue:
  // the drawer or pop-up keeps the edit with the reason and Retry (nothing is kept for later in the browser).
  async function savePeople(change: PeopleSave, changedKeys: string[] = []): Promise<PeopleResult> {
    const { config: target, token: key } = ready()
    const at = logStamp()
    const who = saverOf(commitSaver())
    const run = () => saving(logFolder, async () => {
      const result = await commitPeopleChange(target, key, { ...change, at, by: who.by, ...(who.byName ? { byName: who.byName } : {}) })
      if (result.unchanged) return result
      for (const [path, text] of Object.entries(result.written)) {
        if (path === result.people?.path || path === result.capacity?.path) continue
        rememberSaved(path, await blobSha(text), null); seenText.current[path] = text
      }
      await adoptPeopleCommit(result, changedKeys)
      if (result.entries.length) for (const listener of listeners.current) listener(result.entries)
      return result
    })
    try { return await queue.current.enqueue(logFolder, at, run) } catch (failure) { queue.current.handOver(failure); throw failure }
  }

  // PAL-05: the log files of the folder (only `<YYYY>.json` and `<YYYY>-<n>.json`); a file that is not a log is named.
  async function readPeopleLog(): Promise<PeopleLogRead> {
    if (!config || !token) return { entries: [], problems: [] }
    const listing = (await listEntries({ ...config, path: logFolder }, token)).filter((entry) => entry.type === 'file' && logFileOf(entry.name))
    const problems: string[] = []
    const lists = await Promise.all(listing.map(async (entry) => {
      try { const file = await readTextFile({ ...config, path: entry.path }, token); const read = parseLog(file.text ?? ''); if (read.dropped) problems.push(`${entry.path}: ${read.dropped} entries without a valid id, time or kind are not shown.`); return read.entries } catch (failure) { problems.push(`${entry.path} ${failure instanceof Error ? failure.message : String(failure)}: it is left out and never written over.`); return [] }
    }))
    return { entries: lists.flat(), problems }
  }
  const onLogEntries = (listener: (entries: LogEntry[]) => void) => { listeners.current.add(listener); return () => { listeners.current.delete(listener) } }

  // PAL-10…PAL-12: the fill from Git history — the plan (what will be read), then the run, batch by batch.
  async function readBackfillProgress(): Promise<BackfillProgress> {
    const { config: target, token: key } = ready()
    return parseProgress((await readTextFile({ ...target, path: `${peoplePaths(target).log}/${backfillFileName}` }, key)).text)
  }
  async function planPeopleBackfill(firstLiveAt?: string): Promise<{ plan: BackfillPlan; progress: BackfillProgress }> {
    const { config: target, token: key } = ready()
    const progress = await readBackfillProgress()
    // NFR-08: the fill of older history is loaded when an Admin starts it.
    const { planBackfill } = await import('./peopleBackfill')
    return { plan: await planBackfill(target, key, { progress, firstLiveAt }), progress }
  }
  async function runPeopleBackfill(plan: BackfillPlan, progress: BackfillProgress, options: { signal?: AbortSignal; onProgress?: (text: string) => void }): Promise<BackfillResult> {
    const { config: target, token: key } = ready()
    const { runBackfill } = await import('./peopleBackfill')
    return runBackfill(target, key, plan, progress, {
      ...options,
      write: async (entries, next) => { await savePeople({ message: `People & access log: ${entries.length} entries filled from Git history`, entries, files: { [`${logFolder}/${backfillFileName}`]: serializeProgress(next) } }) },
    })
  }

  return { savePeople, readPeopleLog, onLogEntries, planPeopleBackfill, runPeopleBackfill, peopleLogFolder: logFolder }
}
