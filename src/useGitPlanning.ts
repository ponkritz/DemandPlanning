/* eslint-disable react-hooks/exhaustive-deps, react/immutability -- the refs and functions passed in are
   useGitStorage's own (one hook split into parts): the linter cannot see that and reports what it did not in one hook. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { useAppStore } from './store'
import { applyPlanningData, forgetGitStorage, GitConflictError, gitRequestCount, historyUrl, loadGitConfig, loadGitToken, parsePlanning, planningData, saveGitConfig, removeGitToken, saveGitToken, serializePlanning, validateGitConfig, withoutTags, type GitConfig } from './gitStorage'
import { maySavePart } from './accessSave'
import { replacedText, type ReplacedValue } from './capacity'
import { blobSha, changedParts, emptyBase, keepAllowed, partLabels, readPlanning, setupFolderName, setupFolderOf, unsavedParts, writePlanning, type PlanningBase } from './planningSplit'
import { adoptCommitted, type PeopleResult } from './peopleSave'
import { changesSince, withDetails } from './gitHistory'
import { recordJob } from './backgroundJobs'
import { startGitMeasurement } from './connectionSpeed'
import { saveGitRead } from './pageSpeed'
import { beginSave, endSave } from './gitWatch'
import type { GitTracking } from './useGitTracking'

export type GitStatus = 'off' | 'loading' | 'synced' | 'empty' | 'saving' | 'error' | 'conflict'

type PlanningNeeds = Pick<GitTracking, 'watch' | 'forget' | 'remember' | 'rememberSaved'> & {
  store: ReturnType<typeof useAppStore>
  isSample: boolean
  config: GitConfig | null
  token: string
  setConfig: (config: GitConfig | null) => void
  setToken: (token: string) => void
  connected: boolean
}

// Part of useGitStorage: the planning data in Git — load (also at start, measured), connect, save and disconnect.
export function useGitPlanning({ store, isSample, config, token, setConfig, setToken, connected, watch, forget, remember, rememberSaved }: PlanningNeeds) {
  const [status, setStatus] = useState<GitStatus>(() => loadGitConfig() && loadGitToken() ? 'loading' : 'off')
  const [message, setMessage] = useState('')
  const [commitUrl, setCommitUrl] = useState('')
  const [synced, setSynced] = useState<string | null>(null)
  // GIT-41…GIT-44: where the planning data was read from (the part files in setup/, the single file, or neither) and the
  // version and text of each part file: the base of the next Save to Git (only the parts that changed are written).
  const base = useRef<PlanningBase>(emptyBase())
  const [planningMode, setPlanningMode] = useState<PlanningBase['mode']>('none')
  // SET-81: the capacity values of the last load from Git that were not valid (another value is used instead).
  const [replacedValues, setReplacedValues] = useState<ReplacedValue[]>([])
  // GIT-68: from when the recorded changes are not yet in Git: the last load or the start of the last save.
  const since = useRef(new Date().toISOString())
  const started = useRef(false)
  const current = serializePlanning(planningData(store.state))
  // GIT-69: the planning data as last loaded from or saved to Git (null: none there), which the parts left out keep.
  const loadedData = () => synced ? parsePlanning(synced) : null
  const dirty = connected && synced != null && current !== synced

  const dirtyNow = useRef(dirty)
  useEffect(() => { dirtyNow.current = dirty })

  // quiet (GIT-15): a refresh while the app is open, without the loading state that makes other areas read again.
  const load = useCallback(async (target = config, key = token, quiet = false) => {
    if (!target || !key) return
    if (!quiet) { setStatus('loading'); setMessage(`Loading ${target.path} from ${target.owner}/${target.repo}…`) }
    try {
      const file = await readPlanning(target, key)
      // GIT-15: a change made here while the quiet read ran is never replaced; the newer data is offered instead.
      if (quiet && dirtyNow.current) return false
      base.current = file; setPlanningMode(file.mode)
      // GIT-15: the part files are watched (a missing one too, to notice it created); the single file only while it is
      // the one read — once the parts exist an older app's save of it is not newer data.
      for (const [path, version] of Object.entries(file.versions)) remember(path, version)
      if (file.mode === 'split') { delete watch.current.seen[target.path]; forget(target.path) } else remember(target.path, file.singleSha)
      setReplacedValues(file.replaced)
      if (file.replaced.length) recordJob('git:capacity-replaced', 'Capacity settings in Git with values that are not valid', { text: `${replacedText(file.replaced)}. Correct them in Admin → Capacity & time.`, failed: true })
      if (!file.data) { setSynced(''); setStatus('empty'); setMessage(`${target.path} does not exist yet in ${target.owner}/${target.repo}. Save to create the planning data in ${setupFolderOf(target.path)}/ from the data in this app.`); return true }
      const data = file.data
      since.current = new Date().toISOString()
      store.update((draft) => applyPlanningData(draft, data), true)
      const where = file.mode === 'split' ? `${setupFolderOf(target.path)}/` : target.path
      // GIT-42: a part file missing in Git loads as that part's default, and the notice names it.
      const missing = file.missing.length ? ` Not in Git: ${partLabels(file.missing).join(', ')} — loaded as empty (or this browser's own, for capacity settings and Table defaults); Save to Git writes ${file.missing.length === 1 ? 'it' : 'them'}.` : ''
      if (missing) recordJob('git:planning-missing', 'Planning data loaded with parts missing', { text: `Loaded from ${target.owner}/${target.repo} · ${where}.${missing}` })
      setSynced(serializePlanning(data)); setCommitUrl(historyUrl(file.mode === 'split' ? { ...target, path: setupFolderOf(target.path) } : target)); setStatus('synced'); setMessage(`Loaded from ${target.owner}/${target.repo} · ${where}${missing}`)
      return true
    } catch (error) { setStatus('error'); setMessage(error instanceof Error ? error.message : String(error)); return false }
  }, [config, token, store])

  // SPD-33: the read of Git storage at start is measured — from the start of loading the planning data (here) until the
  // reads that follow it at start have ended (startReadEnded, called by the app): its duration, the requests sent to
  // Git in that time and the longest freeze. Nothing is recorded when the planning data could not be loaded, or with
  // the sample data (nothing else is read then).
  const startRead = useRef<{ speed: ReturnType<typeof startGitMeasurement>; loaded: Promise<boolean> } | null>(null)
  useEffect(() => {
    if (started.current || !store.ready || !config || !token) return
    started.current = true
    const speed = isSample ? null : startGitMeasurement(gitRequestCount)
    const loaded = load().then((ok) => ok === true, () => false)
    if (speed) startRead.current = { speed, loaded }
  }, [store.ready, config, token, load, isSample])
  function startReadEnded() {
    const mark = startRead.current
    if (!mark) return
    startRead.current = null
    // The numbers are taken now; they are saved once it is known that the planning data was loaded.
    const read = mark.speed.read(0)
    void Promise.all([mark.loaded, read]).then(([loaded, { at, durationMs, requests, longestFreezeMs }]) => { if (loaded) saveGitRead({ at, durationMs, requests, longestFreezeMs }) })
  }

  // GIT-02, GIT-75: true once the planning data was read with it. remember: true keeps the token in this browser, false
  // also removes one kept before; left out, the kept one stays as it is.
  async function connect(input: Partial<Record<keyof GitConfig, unknown>>, nextToken: string, remember?: boolean): Promise<boolean> {
    let target: GitConfig
    try { target = validateGitConfig(input) } catch (error) { setStatus('error'); setMessage(error instanceof Error ? error.message : String(error)); return false }
    const key = nextToken.trim() || token
    if (!key) { setStatus('error'); setMessage('Enter a GitHub token with Contents: Read and write on the data repository.'); return false }
    try { saveGitConfig(target); if (remember) saveGitToken(key); else if (remember === false) removeGitToken() } catch { /* storage unavailable: keep for this session only */ }
    setConfig(target); setToken(key)
    return (await load(target, key)) === true
  }

  // GIT-76: true once saved, so the description typed is kept when it was not.
  async function save(typed: string): Promise<boolean> {
    const commitMessage = withoutTags(typed)
    if (!config || !token) return false
    if (isSample) { setStatus('error'); setMessage('Synthetic sample data is loaded. Saving to Git is disabled so sample mappings never reach the shared file.'); return false }
    setStatus('saving'); setMessage('Saving to Git…')
    try {
      // GIT-69: the parts the person has no right to change are left out, and named.
      const all = planningData(store.state), loaded = loadedData()
      const { leftOut } = changedParts(all, loaded, maySavePart)
      const data = keepAllowed(all, loaded, maySavePart)
      const left = leftOut.length ? ` Left out, because you do not have the right to change them: ${partLabels(leftOut).join(', ')}.` : ''
      const from = base.current, startedAt = new Date().toISOString()
      // GIT-43, GIT-44: one commit of the part files — all of them the first time, then only those that changed; the
      // single file is never written (it stays as it is, the copy older apps read).
      const paths = Object.keys(from.versions)
      paths.forEach((path) => beginSave(watch.current, path))
      let result: Awaited<ReturnType<typeof writePlanning>>
      try { result = await writePlanning(config, token, data, from, (written) => withDetails(commitMessage.trim() || 'Update planning data', changesSince(store.state.audits, since.current, written.filter(maySavePart))), undefined, { loaded, may: maySavePart }) } finally { paths.forEach((path) => endSave(watch.current, path)) }
      since.current = startedAt
      const folder = setupFolderOf(config.path)
      if (result) {
        for (const [path, version] of Object.entries(result.base.versions)) if (version !== from.versions[path]) rememberSaved(path, version, from.versions[path] ?? null)
        base.current = result.base; setPlanningMode('split')
        delete watch.current.seen[config.path]; forget(config.path)
        // GIT-43: the move, once — said in Background jobs too.
        if (from.mode !== 'split') recordJob('git:planning-split', 'Planning data moved to one file per part', { text: `Saved as ${result.written.length} files in ${config.owner}/${config.repo} · ${folder}/ in one commit${from.mode === 'single' ? `; ${config.path} is left unchanged as a backup for older apps (they read it, without the changes saved from now on)` : ''}.` })
      }
      setSynced(serializePlanning(data)); setCommitUrl(result?.commitUrl ?? historyUrl({ ...config, path: folder })); setStatus('synced')
      setMessage(result ? `Saved to ${config.owner}/${config.repo} · ${result.written.length === 1 ? `${folder}/${result.written[0]}.json` : `${result.written.length} files in ${folder}/`}.${left}` : left ? `Nothing was saved to Git.${left}` : `Nothing to save: ${setupFolderName}/ in Git already has these changes.`)
      if (left) recordJob('git:parts-left-out', 'Save to Git', { text: `${result ? 'Saved.' : 'Nothing was saved.'}${left}` })
      return true
    } catch (error) {
      setStatus(error instanceof GitConflictError ? 'conflict' : 'error'); setMessage(error instanceof Error ? error.message : String(error))
      return false
    }
  }

  // PAL-04, GIT-44: a People and access save went to Git at once (its own commit of people.json / capacity.json): the
  // app's copy takes that commit — the store, the synced text Save to Git compares with, and each part's version and
  // text (the base of the next Save to Git) — so the change is not shown as unsaved and is not written again.
  async function adoptPeopleCommit(result: Pick<PeopleResult, 'people' | 'capacity' | 'written'>, changedKeys: string[] = []) {
    const parts = [result.people, result.capacity].filter((part): part is NonNullable<typeof part> => Boolean(part))
    if (!parts.length) return
    const next = adoptCommitted(synced, store.state, result, changedKeys)
    const from = base.current
    const versions = { ...from.versions }, texts = { ...from.texts }
    for (const [part, file] of [['people', result.people], ['capacity', result.capacity]] as const) {
      if (!file) continue
      const version = await blobSha(file.text)
      if (Object.hasOwn(result.written, file.path) && version !== from.versions[file.path]) rememberSaved(file.path, version, from.versions[file.path] ?? null)
      versions[file.path] = version; texts[part] = file.text
    }
    base.current = { ...from, versions, texts }
    store.update((draft) => {
      if (next.resourceProfiles) draft.resourceProfiles = next.resourceProfiles
      if (next.capacitySettings) draft.capacitySettings = next.capacitySettings
      return draft
    }, true)
    setSynced(next.synced)
  }

  // GIT-68: the changes made here that the next Save to Git will write, for the top of the Git history.
  const unsavedChanges = () => dirty && config ? changesSince(store.state.audits, since.current, unsavedParts(config.path, planningData(store.state), base.current)) : []

  // GIT-69: the changed parts Save to Git leaves out (their labels), and whether a changed part is left to save.
  const saveParts = () => { if (!dirty) return { canSave: true, leftOut: [] as string[] }; const { allowed, leftOut } = changedParts(planningData(store.state), loadedData(), maySavePart); return { canSave: allowed.length > 0 || base.current.mode !== 'split', leftOut: partLabels(leftOut) } }

  function disconnect() {
    try { forgetGitStorage() } catch { /* nothing stored */ }
    setConfig(null); setToken(''); setSynced(null); setStatus('off'); setMessage('Git storage disconnected in this browser. The data stays in the app and in the repository.'); base.current = emptyBase(); setPlanningMode('none')
  }

  return { status, message, setMessage, commitUrl, planningMode, dirty, load, startReadEnded, connect, save, disconnect, adoptPeopleCommit, unsavedChanges, saveParts, loadedCalendar: () => loadedData()?.capacitySettings?.holidayCalendar ?? [], replacedValues }
}
