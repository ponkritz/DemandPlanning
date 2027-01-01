import { useCallback, useEffect, useRef, useState } from 'react'
import { recordJob } from './backgroundJobs'
import { outcomeText } from './gitSaveQueue'
import { piFormFile } from './fileNames'
import type { PiFormSetup } from './piReviewSetup'
import type { GitStorage } from './useGitStorage'

// PIR-19: the PI Review form setup from Git (pi-review-form.json), read when Git storage is connected; the last good file
// read is kept in this browser so the form is the same while Git cannot be reached. No file: the built-in form. A file
// that cannot be used as a whole — not a setup, or one whose comment would not be read back (formSetupProblems) — is
// refused with the reason and the form in use stays as it was (the strict reader). Saved queued and merged (GIT-17) by
// the roles with "PI Review: set up the review form" (CON-114); the result goes to Background jobs (UI-STANDARDS §8).
// NFR-08: the reader and the built-in form load with piFormCore.ts at the first use, not with the main script; until
// then setup is undefined and the pages use the built-in form (formSetupOf, setupOf).
const core = () => import('./piFormCore')
const cacheKey = 'demand-planning-pi-review-form-v1'
const scopeKey = `${cacheKey}:scope`
// The copy belongs to one repository (scope): a copy of another one is never used. Without Git storage the last copy stays in use.
function cachedText(scope: string): string | null { try { return !scope || localStorage.getItem(scopeKey) === scope ? localStorage.getItem(cacheKey) : null } catch { return null } }
function remember(scope: string, text: string | null) { try { if (text) { localStorage.setItem(cacheKey, text); localStorage.setItem(scopeKey, scope) } else { localStorage.removeItem(cacheKey); localStorage.removeItem(scopeKey) } } catch { /* this visit only */ } }

export function usePiFormSetup(git: GitStorage) {
  const scope = git.accessScope
  const { readPiForm } = git
  // file: the setup in Git (null: none, the built-in form applies); builtIn: the built-in form, once loaded.
  const [state, setState] = useState<{ scope: string; file: PiFormSetup | null; error: string; loaded: boolean }>({ scope: '', file: null, error: '', loaded: false })
  const [builtIn, setBuiltIn] = useState<PiFormSetup>()
  // The copy kept in this browser applies until the file is read (unless it was read meanwhile).
  const wanted = useRef(scope)
  useEffect(() => { wanted.current = scope }, [scope])
  useEffect(() => {
    let active = true
    void core().then(({ builtInSetup, readPiFormSetup }) => {
      if (!active) return
      setBuiltIn(builtInSetup)
      const text = cachedText(scope)
      let file: PiFormSetup | null = null
      try { file = text ? readPiFormSetup(text) : null } catch { file = null }
      if (file) setState((current) => current.scope === scope && (current.loaded || current.file) ? current : { scope, file, error: '', loaded: false })
    })
    return () => { active = false }
  }, [scope])
  const load = useCallback(async () => {
    if (!scope) return
    try {
      const [read, { readPiFormSetup }] = await Promise.all([readPiForm(), core()])
      const file = read.text == null ? null : readPiFormSetup(read.text)
      if (wanted.current !== scope) return // another repository was chosen meanwhile
      remember(scope, read.text)
      setState({ scope, file, error: '', loaded: true })
    } catch (failure) { if (wanted.current === scope) setState((current) => ({ file: current.scope === scope ? current.file : null, scope, loaded: true, error: failure instanceof Error ? failure.message : String(failure) })) }
  }, [scope, readPiForm])
  const gitLoading = git.status === 'loading'
  useEffect(() => { if (scope && !gitLoading) void Promise.resolve().then(load) }, [scope, gitLoading, load])
  const fresh = state.scope === scope && Boolean(scope), file = state.scope === scope ? state.file : null

  // PIR-22: a change saved to Git — the version written (merged with a save by someone else meanwhile) is the one in use.
  const save = useCallback(async (next: PiFormSetup, message: string) => {
    const label = 'PI Review form · Save to Git'
    try {
      const { readPiFormSetup, serializePiFormSetup, withFormerHeadings } = await core()
      const result = await git.writePiForm(serializePiFormSetup(withFormerHeadings(next, file ?? builtIn)), message)
      const saved = readPiFormSetup(result.text)
      if (wanted.current === scope) { remember(scope, result.text); setState((current) => ({ ...current, scope, file: saved, error: '' })) }
      recordJob('pi-review-form', label, { text: `${outcomeText(result)} ${message}.` })
      return result
    } catch (failure) {
      recordJob('pi-review-form', label, { text: failure instanceof Error ? failure.message : String(failure), failed: true })
      throw failure
    }
  }, [git, file, builtIn, scope])

  // PIR-33: the Discussions are read with the setup's "PI Review starts from" (a change reads them again).
  const setup = file ?? builtIn
  useEffect(() => { if (setup) void core().then(({ reviewStartOf, setDiscussionsFrom }) => setDiscussionsFrom(reviewStartOf(setup))) }, [setup])

  return {
    // The form in use: the file in Git, else the built-in form (undefined until loaded: use setupOf / formSetupOf).
    setup, file, error: fresh ? state.error : '', loaded: fresh && state.loaded, connected: Boolean(scope),
    save, reload: load, history: git.piFormHistory, queue: git.queueState(piFormFile), retry: () => git.retryQueued(piFormFile),
  }
}
export type PiFormStore = ReturnType<typeof usePiFormSetup>
// PIR-19: why the form in use is not known ('' when it is, and without Git storage: the built-in form).
export const formWaitOf = (store: { connected: boolean; loaded: boolean; file?: PiFormSetup | null; error: string }) => !store.connected || store.file ? '' : !store.loaded ? 'The PI Review form is still being read from Git: wait a moment.' : store.error ? `The PI Review form could not be read from Git: ${store.error} Reload the page to try again.` : ''
