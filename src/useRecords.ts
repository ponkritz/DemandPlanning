import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnyRecords, RecordSave } from './records'
import type { GitStorage } from './useGitStorage'

// RSK-05…RSK-07, IMP-03, IMP-04, AII-04, AII-05: the shared records of one kind as the app holds them — the file read
// from Git storage (strictly: a file that cannot be used is not used, and nothing is saved over it), why nothing can be
// saved here, and the save itself (queued and merged, GIT-17). Each kind reads its own file: one that cannot be used
// does not stop the others. Loaded on demand with the pop-up (NFR-08): nothing of it is in the main script.
export interface RecordsWho { name: string; viewingAs: boolean; isSample: boolean }
interface State { scope: string; loaded: boolean; file: object; error: string }

export function useRecords(git: GitStorage, who: RecordsWho, kind: AnyRecords) {
  const { readRecords, connected, config } = git
  const key = kind.spec.key
  const scope = connected && config && !who.isSample ? `${config.owner}/${config.repo}@${config.branch}:${config.path}` : ''
  const [state, setState] = useState<State>(() => ({ scope: '', loaded: false, file: kind.empty(), error: '' }))
  const latest = useRef(state)
  const set = (next: State) => { latest.current = next; setState(next) }
  const run = useRef(0)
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
  const current = state.scope === scope && Boolean(scope)
  const env = { viewingAs: who.viewingAs, isSample: who.isSample, connected, readOnly: git.readOnly, loaded: current && state.loaded, fileError: current ? state.error : '', name: who.name }
  const blocked = kind.blocked(env)
  // One save: the change applied to the file as read here, written through the save queue — which reads the file again
  // and merges by id — and the merged file taken over. Throws with the reason when nothing was written.
  // message (RCF-07): the commit message of a save of the fields, made after the change.
  async function save(what: RecordSave, count: number, change: (file: object) => object, message?: () => string): Promise<object> {
    if (blocked) throw new Error(blocked)
    const text = kind.serialize(change(latest.current.file))
    const result = await git.writeRecords(key, text, message ? message() : kind.commitMessage(what, count, who.name))
    const file = kind.parse(result.text)
    set({ scope, loaded: true, file, error: '' })
    return file
  }
  return { file: current ? state.file : kind.empty(), reading: Boolean(scope) && !env.loaded, ready: current && state.loaded && !state.error, blocked, listNote: kind.listNote(env), reload, save }
}
export type RecordsStore = ReturnType<typeof useRecords>
