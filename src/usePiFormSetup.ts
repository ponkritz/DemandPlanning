import { useCallback, useEffect, useState } from 'react'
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
function cachedText(): string | null { try { return localStorage.getItem(cacheKey) } catch { return null } }
function remember(text: string | null) { try { if (text) localStorage.setItem(cacheKey, text); else localStorage.removeItem(cacheKey) } catch { /* this visit only */ } }

export function usePiFormSetup(git: GitStorage) {
  const scope = git.accessScope
  const { readPiForm } = git
  // file: the setup in Git (null: none, the built-in form applies); builtIn: the built-in form, once loaded.
  const [state, setState] = useState<{ scope: string; file: PiFormSetup | null; error: string; loaded: boolean }>({ scope: '', file: null, error: '', loaded: false })
  const [builtIn, setBuiltIn] = useState<PiFormSetup>()
  // The copy kept in this browser applies until the file is read (unless it was read meanwhile).
  useEffect(() => {
    let active = true
    void core().then(({ builtInSetup, readPiFormSetup }) => {
      if (!active) return
      setBuiltIn(builtInSetup)
      const text = cachedText()
      let file: PiFormSetup | null = null
      try { file = text ? readPiFormSetup(text) : null } catch { file = null }
      if (file) setState((current) => current.loaded || current.file ? current : { ...current, file })
    })
    return () => { active = false }
  }, [])
  const load = useCallback(async () => {
    if (!scope) return
    try {
      const [read, { readPiFormSetup }] = await Promise.all([readPiForm(), core()])
      const file = read.text == null ? null : readPiFormSetup(read.text)
      remember(read.text)
      setState({ scope, file, error: '', loaded: true })
    } catch (failure) { setState((current) => ({ ...current, scope, loaded: true, error: failure instanceof Error ? failure.message : String(failure) })) }
  }, [scope, readPiForm])
  const gitLoading = git.status === 'loading'
  useEffect(() => { if (scope && !gitLoading) void Promise.resolve().then(load) }, [scope, gitLoading, load])
  const fresh = state.scope === scope && Boolean(scope)

  // PIR-22: a change saved to Git — the version written (merged with a save by someone else meanwhile) is the one in use.
  const save = useCallback(async (next: PiFormSetup, message: string) => {
    const label = 'PI Review form · Save to Git'
    try {
      const { readPiFormSetup, serializePiFormSetup } = await core()
      const result = await git.writePiForm(serializePiFormSetup(next), message)
      const file = readPiFormSetup(result.text)
      remember(result.text)
      setState((current) => ({ ...current, file, error: '' }))
      recordJob('pi-review-form', label, { text: `${outcomeText(result)} ${message}.` })
      return result
    } catch (failure) {
      recordJob('pi-review-form', label, { text: failure instanceof Error ? failure.message : String(failure), failed: true })
      throw failure
    }
  }, [git])

  // PIR-33: the Discussions are read with the setup's "PI Review starts from" (a change reads them again).
  const setup = state.file ?? builtIn
  useEffect(() => { if (setup) void core().then(({ reviewStartOf, setDiscussionsFrom }) => setDiscussionsFrom(reviewStartOf(setup))) }, [setup])

  return {
    // The form in use: the file in Git, else the built-in form (undefined until loaded: use setupOf / formSetupOf).
    setup, file: state.file, error: fresh ? state.error : '', loaded: fresh && state.loaded, connected: Boolean(scope),
    save, reload: load, history: git.piFormHistory, queue: git.queueState(piFormFile), retry: () => git.retryQueued(piFormFile),
  }
}
export type PiFormStore = ReturnType<typeof usePiFormSetup>
