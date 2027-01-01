import { useCallback, useEffect, useRef, useState } from 'react'
import { recordJob } from './backgroundJobs'
import { emptyHistory, historyEntries, parseRecordHistory, serializeRecordHistory, snapshotOf, withHistory, type RecordHistoryFile, type Snapshot } from './recordHistory'
import { recordStamp, type AnyRecords, type RecordItem, type RecordSave } from './records'
import type { GitStorage } from './useGitStorage'

// RSK-05…RSK-07, IMP-03, IMP-04, AII-04, AII-05: the shared records of one kind as the app holds them — the file read
// from Git storage (strictly: a file that cannot be used is not used, and nothing is saved over it), why nothing can be
// saved here, and the save itself (queued and merged, GIT-17). Each kind reads its own file: one that cannot be used
// does not stop the others. Loaded on demand with the pop-up (NFR-08): nothing of it is in the main script.
export interface RecordsWho { name: string; viewingAs: boolean; isSample: boolean }
interface State { scope: string; loaded: boolean; file: object; error: string }
// REC-33…REC-35: the kind's History as read (error: why it cannot be shown; nothing is saved over a History that cannot
// be read).
interface HistoryState { scope: string; file: RecordHistoryFile; error: string; loaded: boolean }

export function useRecords(git: GitStorage, who: RecordsWho, kind: AnyRecords) {
  const { readRecords, connected, config } = git
  const key = kind.spec.key
  const scope = connected && config && !who.isSample ? `${config.owner}/${config.repo}@${config.branch}:${config.path}` : ''
  const [state, setState] = useState<State>(() => ({ scope: '', loaded: false, file: kind.empty(), error: '' }))
  const latest = useRef(state)
  const set = (next: State) => { latest.current = next; setState(next) }
  const run = useRef(0)
  const [history, setHistoryState] = useState<HistoryState>(() => ({ scope: '', file: emptyHistory(key), error: '', loaded: false }))
  const historyNow = useRef(history)
  const setHistory = (next: HistoryState) => { historyNow.current = next; setHistoryState(next) }
  const readHistory = useCallback(async () => {
    if (!scope || !git.readRecordHistory) return
    try {
      const read = await git.readRecordHistory(key)
      try { setHistory({ scope, file: read.text == null ? emptyHistory(key) : parseRecordHistory(read.text, key), error: '', loaded: true }) }
      catch (failure) { setHistory({ scope, file: emptyHistory(key), error: failure instanceof Error ? failure.message : String(failure), loaded: true }) }
    } catch (failure) { setHistory({ scope, file: emptyHistory(key), error: `it could not be read: ${failure instanceof Error ? failure.message : String(failure)}`, loaded: true }) }
  }, [scope, git.readRecordHistory, key])
  // Reads the file again (when the pop-up opens; the risks also at the start, for the monthly question).
  const reload = useCallback(async () => {
    if (!scope) return
    const mine = ++run.current
    try {
      const read = await readRecords(key)
      if (mine !== run.current) return
      try { set({ scope, loaded: true, file: kind.parse(read.text), error: '' }) }
      catch (failure) { set({ scope, loaded: true, file: kind.empty(), error: failure instanceof Error ? failure.message : String(failure) }) }
    } catch (failure) {
      if (mine === run.current) set({ scope, loaded: true, file: kind.empty(), error: `it could not be read: ${failure instanceof Error ? failure.message : String(failure)}` })
    }
  }, [scope, readRecords, key, kind])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => { void readHistory() }, [readHistory])
  const current = state.scope === scope && Boolean(scope)
  const env = { viewingAs: who.viewingAs, isSample: who.isSample, connected, readOnly: git.readOnly, loaded: current && state.loaded, fileError: current ? state.error : '', name: who.name }
  const blocked = kind.blocked(env)
  // REC-36: the name is the only thing missing: with any name an entry could be saved.
  const nameMissing = Boolean(blocked) && !kind.blocked({ ...env, name: 'Known' })
  // One save: the change applied to the file as read here, written through the save queue — which reads the file again
  // and merges by id — and the merged file taken over. Throws with the reason when nothing was written.
  // message (RCF-07): the commit message of a save of the fields, made after the change.
  async function save(what: RecordSave, count: number, change: (file: object) => object, message?: () => string): Promise<object> {
    if (blocked) throw new Error(blocked)
    const before = latest.current.file, changed = change(before)
    const text = kind.serialize(changed)
    const result = await git.writeRecords(key, text, message ? message() : kind.commitMessage(what, count, who.name))
    const file = kind.parse(result.text)
    set({ scope, loaded: true, file, error: '' })
    logChange(before, changed)
    return file
  }
  // REC-33, REC-35: after the entries are saved, what this save changed in each entry is added to the kind's History
  // (its own file, read again and merged by the save queue). A History that cannot be read is never saved over, and a
  // History save that fails never undoes the entries' save: Background jobs says so, the entries stay saved.
  const snapshots = (file: object): Record<string, Snapshot> => {
    const setup = kind.setupOf(file)
    return Object.fromEntries(kind.live(file).map((entry: RecordItem) => [entry.id, snapshotOf(entry, setup, (status) => kind.statusLabel(status, file))]))
  }
  function logChange(before: object, after: object) {
    if (!git.writeRecordHistory) return
    const added = historyEntries(snapshots(before), snapshots(after), who.name, recordStamp())
    if (!Object.keys(added).length) return
    const state = historyNow.current
    if (state.scope !== scope || state.error) { recordJob(`${key}:history`, `History · ${kind.spec.Many}`, { text: `Not saved to the History: ${state.error ? `the History file cannot be used (${state.error})` : 'the History was not read yet'}. The ${kind.spec.many} themselves are saved.`, failed: true }); return }
    const next = withHistory(state.file, added)
    setHistory({ ...state, file: next })
    git.writeRecordHistory(key, serializeRecordHistory(next), `${kind.spec.Many}: History of ${Object.keys(added).length} by ${who.name.replace(/[[\]<>]/g, ' ').trim()}`)
      .then((saved) => { try { setHistory({ scope, file: parseRecordHistory(saved.text, key), error: '', loaded: true }) } catch { /* the merged text is ours */ } })
      .catch((failure: unknown) => recordJob(`${key}:history`, `History · ${kind.spec.Many}`, { text: `Not saved to the History: ${failure instanceof Error ? failure.message : String(failure)}. The ${kind.spec.many} themselves are saved.`, failed: true }))
  }
  const historyFile = history.scope === scope && Boolean(scope) ? history : null
  return { nameMissing, history: historyFile?.file ?? emptyHistory(key), historyError: historyFile?.error ?? '', historyLoaded: Boolean(historyFile?.loaded), file: current ? state.file : kind.empty(), reading: Boolean(scope) && !env.loaded, ready: current && state.loaded && !state.error, blocked, listNote: kind.listNote(env), reload, save }
}
export type RecordsStore = ReturnType<typeof useRecords>
