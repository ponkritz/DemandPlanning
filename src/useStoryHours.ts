import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { emptyStoryHours, parseStoryHours, serializeStoryHours, setStoryHours, storyHoursBlock, storyHoursFile, type StoryHoursFile } from './storyHours'
import type { GitStorage } from './useGitStorage'

// BKL-55, BKL-57: the Features that track hours per User Story, from Git (story-hours.json), read when Git storage is
// connected; the file last read is kept in this browser so "＋ Time Writing Task" keeps the rule while Git is not
// connected. A missing file: no Feature tracks hours per story. A file that cannot be read is reported and the last kept.
// Every change is saved at once with the queued, merged save of GIT-17.
const cacheKey = 'demand-planning-story-hours-v1', cacheScopeKey = 'demand-planning-story-hours-repository-v1'
function cached(): StoryHoursFile | null { try { const text = localStorage.getItem(cacheKey); return text ? parseStoryHours(text) : null } catch { return null } }
const cachedScope = () => { try { return localStorage.getItem(cacheScopeKey) ?? '' } catch { return '' } }
function remember(file: StoryHoursFile, scope: string) { try { localStorage.setItem(cacheKey, serializeStoryHours(file)); localStorage.setItem(cacheScopeKey, scope) } catch { /* this visit only */ } }

interface State { scope: string; file: StoryHoursFile; error: string; loaded: boolean }

export function useStoryHours(git: GitStorage) {
  const scope = git.accessScope
  const { readStoryHours } = git
  const [state, setState] = useState<State>(() => ({ scope: '', file: cached() ?? emptyStoryHours(), error: '', loaded: false }))
  const load = useCallback(async () => {
    if (!scope) return
    try {
      const read = await readStoryHours()
      const file = read.text == null ? emptyStoryHours() : parseStoryHours(read.text)
      remember(file, scope)
      setState({ scope, file, error: '', loaded: true })
    } catch (failure) { setState((current) => ({ ...current, scope, loaded: true, error: failure instanceof Error ? failure.message : String(failure) })) }
  }, [scope, readStoryHours])
  const gitLoading = git.status === 'loading'
  useEffect(() => { if (scope && !gitLoading) void Promise.resolve().then(load) }, [scope, gitLoading, load])
  const fresh = state.scope === scope
  // BKL-56: why it is not known which Features track hours per User Story — the file of this repository was never read
  // here ('' when it was, or without Git storage: the copy kept from this repository counts).
  const unknown = !scope || (fresh && state.loaded && !state.error) || cachedScope() === scope ? ''
    : fresh && state.error ? `Which Features track hours per User Story could not be read from Git: ${state.error} A Time Writing Task cannot be added for this User Story now.` : 'Reading which Features track hours per User Story…'

  // BKL-57: switch Features on or off and save (queued, merged with what others saved meanwhile).
  // BKL-62: `kind` 'epics' switches Epics (every open Feature of an open Epic).
  async function change(ids: readonly number[], on: boolean, by: string, message: string, kind: 'features' | 'epics' = 'features') {
    const next = setStoryHours(state.file, ids, on, by, new Date().toISOString(), kind)
    const result = await git.writeStoryHours(serializeStoryHours(next), message)
    const merged = parseStoryHours(result.text)
    remember(merged, scope)
    setState((current) => ({ ...current, file: merged, error: '' }))
    return result
  }
  return {
    file: state.file, change, reload: load,
    // Why this person cannot change the setting here (empty: they can), with their right to it.
    blockFor: (canEdit: boolean) => storyHoursBlock({ connected: git.connected, readOnly: git.readOnly, isSample: git.isSample, canEdit }),
    unknown, loaded: fresh && state.loaded, error: fresh ? state.error : '',
    path: storyHoursFile, history: git.storyHoursHistory,
    queue: git.queueState(storyHoursFile),
  }
}
export type StoryHoursStore = ReturnType<typeof useStoryHours>
// The store for every page (the "＋ Time Writing Task" pop-up, the New Feature form, Admin); null outside the app.
export const StoryHoursContext = createContext<StoryHoursStore | null>(null)
export const useStoryHoursStore = () => useContext(StoryHoursContext)
