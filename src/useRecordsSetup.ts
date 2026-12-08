import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { parseRecordsSetup, recordsSetupFile, serializeRecordsSetup, setupChangeText, setupOf, withKindSetup, type RecordKindKey, type RecordsSetup, type RecordsSetupFile, type SetupField, type SetupMode } from './recordsSetup'
import type { GitStorage } from './useGitStorage'

// REC-06…REC-08: the setup of risks, improvements and AI initiatives as the app holds it — read strictly at start with
// the other shared setup when Git storage is connected (not with the sample). The setup in force is the file's; a missing
// file, a file not read yet and a file that cannot be used are the built-in setup (every kind on, every field optional,
// as released), and an unusable file is named with its reason in Admin, where saving replaces it after asking.
interface State { scope: string; file: RecordsSetupFile | null; error: string; loaded: boolean }

export function useRecordsSetup(git: GitStorage, isSample: boolean) {
  const scope = git.connected && !isSample && !git.isSample ? git.accessScope : ''
  const { readRecordSetup } = git
  const [state, setState] = useState<State>({ scope: '', file: null, error: '', loaded: false })
  const load = useCallback(async () => {
    if (!scope) return
    try {
      const read = await readRecordSetup()
      try { setState({ scope, file: read.text == null || !read.text.trim() ? null : parseRecordsSetup(read.text), error: '', loaded: true }) }
      catch (failure) { setState({ scope, file: null, error: failure instanceof Error ? failure.message : String(failure), loaded: true }) }
    } catch (failure) { setState({ scope, file: null, error: `it could not be read: ${failure instanceof Error ? failure.message : String(failure)}`, loaded: true }) }
  }, [scope, readRecordSetup])
  const gitLoading = git.status === 'loading'
  useEffect(() => { if (scope && !gitLoading) void Promise.resolve().then(load) }, [scope, gitLoading, load])
  const fresh = state.scope === scope && Boolean(scope)
  const file = fresh ? state.file : null
  const setup: RecordsSetup = setupOf(file)
  // One kind's setup saved (queued, merged per kind); returns the Changes text. Throws with the reason when not saved.
  async function save(kind: RecordKindKey, next: { on: boolean; fields: Record<SetupField, SetupMode> }, by: string): Promise<string> {
    const text = serializeRecordsSetup(withKindSetup(file, kind, next, by, `${new Date().toISOString().slice(0, 19)}Z`))
    const detail = setupChangeText(kind, next)
    const result = await git.writeRecordsSetup(text, `Records setup: ${detail}`)
    setState({ scope, file: parseRecordsSetup(result.text), error: '', loaded: true })
    return detail
  }
  return { setup, file, loaded: fresh && state.loaded, error: fresh ? state.error : '', path: recordsSetupFile, history: git.recordsSetupHistory, queue: git.queueState(recordsSetupFile), retry: () => git.retryQueued(recordsSetupFile), reload: load, save }
}
export type RecordsSetupStore = ReturnType<typeof useRecordsSetup>
// What Admin and the page ⚙ need to change the setup (null outside the app).
export interface RecordsSetupEnv {
  store: RecordsSetupStore
  // The display name a save is stored with ('' = not known yet).
  by: string
  // Why nothing can be saved here ('' = it can): View as, the sample, no Git storage, a read-only token, no right.
  blocked: string
  addAudit: (detail: string) => void
  // RCF-06: what the field editor of a kind needs — Git storage, View as, the sample, the kind's manage permission
  // (manageBlocked: why it is missing, '' = held), the team's display names and the audit of a save.
  git: GitStorage; viewingAs: boolean; isSample: boolean; people: readonly string[]
  manage: Record<RecordKindKey, boolean>
  manageBlocked: (kind: RecordKindKey) => string
  addFieldsAudit: (kind: RecordKindKey, detail: string) => void
}
export const RecordsSetupContext = createContext<RecordsSetupEnv | null>(null)
export const useRecordsSetupEnv = () => useContext(RecordsSetupContext)
