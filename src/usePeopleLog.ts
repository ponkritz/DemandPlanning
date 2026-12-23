import { useEffect, useState } from 'react'
import { mergeEntries, type LogEntry } from './peopleLog'
import type { GitStorage } from './useGitStorage'

// PAL-05, PAL-06: the People and access change log as People & access shows it — read from Git only when enabled (a
// manager of people or access, the roles loaded); the entries of this browser's own saves are added as they are written.
const failureText = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)
export interface PeopleLogState { entries: LogEntry[]; problems: string[]; loading: boolean; error: string; enabled: boolean; reload: () => void }

export function usePeopleLog(git: Pick<GitStorage, 'readPeopleLog' | 'onLogEntries' | 'accessScope'>, enabled: boolean): PeopleLogState {
  const [state, setState] = useState<{ key: string; entries: LogEntry[]; problems: string[]; loading: boolean; error: string }>({ key: '', entries: [], problems: [], loading: false, error: '' })
  const [tick, setTick] = useState(0)
  const key = enabled && git.accessScope ? `${git.accessScope}#${tick}` : ''
  const { readPeopleLog, onLogEntries } = git
  useEffect(() => {
    if (!key) return
    let live = true
    void Promise.resolve().then(() => { if (live) setState((current) => ({ ...current, key, loading: true, error: '' })) })
    readPeopleLog().then((read) => { if (live) setState((current) => ({ key, entries: mergeEntries(read.entries, current.key === key ? current.entries : []), problems: read.problems, loading: false, error: '' })) },
      (failure: unknown) => { if (live) setState((current) => ({ ...current, key, loading: false, error: failureText(failure) })) })
    return () => { live = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => enabled ? onLogEntries((entries) => setState((current) => ({ ...current, entries: mergeEntries(current.entries, entries) }))) : undefined, [enabled]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = key && state.key === key
  return { entries: enabled ? state.entries : [], problems: shown ? state.problems : [], loading: Boolean(key) && (!shown || state.loading), error: shown ? state.error : '', enabled, reload: () => setTick((count) => count + 1) }
}

