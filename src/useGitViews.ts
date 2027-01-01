import { assertCanManageStreams } from './accessSave'
import { useCallback, useState } from 'react'
import type { useAppStore } from './store'
import { deleteFile, fileCommits, fileSha, historyUrl, listFolder, readTextAt, readTextFile, siblingConfig, writeTextFile, type GitConfig } from './gitStorage'
import { recordJob } from './backgroundJobs'
import { clearRemovalInGit, removeViewInGit, viewDataFiles as viewDataFilesInGit } from './viewRemoval'
import { snapshotFolder } from './gitSnapshots'
import { moveOwnViewData, ownDataFolder } from './ownViewData'
import { listAzureConnectionProfiles, viewsBaselineKey, type AzureConnectionProfileSummary } from './azureCredentials'
import { applyViewsReset, compareViewsWithGit, markResetApplied, markViewsRepository, repositoryChanged, repositoryChangeNote, resetPending, parseViews, parseViewsReset, serializeViews, serializeViewsReset, sharedEmails, syncViewsFromGit, viewsBackupFolder, viewsFile, viewsResetPath, mergeViews, removedFromGit, type GitVersion, applyViewRemovals, markRemovalsApplied, notRemoved, parseViewRemovals, removalNotice, viewsRemovedPath, type RemovalMode, type ViewRemoval } from './viewDefinitions'
import { forgetOtherViewsInBaseline, isOtherView, markOwnSynced, ownSyncNote, splitSetup, syncOwnOtherViews, unassignedOtherViewsPath, type OtherView, type OwnSyncResult } from './otherViews'
import { assignOtherViewInGit, migrateOtherViewsInGit, readOwnOtherViews, readUnassigned, saveOwnOtherViewsInGit } from './otherViewsGit'
import { markOwnStreamsWrite } from './streamsUpdate'
import { customStreamDefs, readCustomStreamsInto } from './customStreams'
import { setCustomStreams } from './streams'
import { mergeViewsBackupText } from './gitSaveQueue'
import { digestKey } from './useGitSnapshots'
import type { GitTracking } from './useGitTracking'
import type { GitSaveQueue } from './useGitSaveQueue'

type ViewsNeeds = Pick<GitTracking, 'trackRead' | 'trackWrite' | 'remember' | 'rememberSaved' | 'saving' | 'streamsShaRef' | 'streamsSha' | 'remote' | 'watch'> & Pick<GitSaveQueue, 'queueText'> & {
  store: ReturnType<typeof useAppStore>
  isSample: boolean
  config: GitConfig | null
  token: string
  writeCheck: { current: Promise<boolean | null> }
  readCustomStreams: () => Promise<{ text: string | null; sha: string | null }>
}

// Part of useGitStorage: the shared connection setup (azure-views.json) — sync at start, share, the Other views, the
// removals for everyone, back up and clean up.
export function useGitViews({ store, isSample, config, token, writeCheck, readCustomStreams, trackRead, trackWrite, remember, rememberSaved, saving, streamsShaRef, streamsSha, remote, watch, queueText }: ViewsNeeds) {
  // The Azure DevOps views file (next to the data file): read the current version, then commit the new text.
  const viewsConfig = config ? siblingConfig(config, 'azure-views.json') : null
  // The repository the connection setup is synced with (GIT-26), also the key of the removal markers applied here (CON-111).
  const viewsRepositoryKey = config && viewsConfig ? `${config.owner.toLowerCase()}/${config.repo.toLowerCase()}@${config.branch}:${viewsConfig.path}` : ''
  async function readViews() {
    if (!viewsConfig || !token) throw new Error('Connect Git storage first.')
    return trackRead(viewsConfig, token)
  }
  // At start: the shared connection setup in Git becomes this browser's default (connections changed here are kept).
  const [viewsSync, setViewsSync] = useState('')
  // GIT-25, GIT-26: a failed sync or the first one from another repository, also shown in the Git storage panel for everyone.
  const [viewsAlert, setViewsAlert] = useState('')
  // CON-111: the one-time notice after the Tool Owner's removals were applied here.
  const [viewsRemoved, setViewsRemoved] = useState('')
  // CON-109: the views the Tool Owner removed for everyone (azure-views-removed.json); none when the file is missing.
  async function readViewRemovals() {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const file = await trackRead(siblingConfig(config, viewsRemovedPath), token)
    return { removals: parseViewRemovals(file.text), sha: file.sha }
  }
  // email: the work email of the person here (CON-120: their Other views follow other-views/<email>.json).
  async function syncViews(email = '') {
    try { return await syncViewsNow(email) } catch (error) {
      // GIT-25: a repository that cannot be read (or any other failure) changes nothing here; the reason is shown.
      const note = `The connections were not synced from Git: ${error instanceof Error ? error.message : String(error)} The connections and PATs here are kept. `
      setViewsSync(note); setViewsAlert(note)
      throw error
    }
  }
  // CON-121: with a token that can write, the Other views still in the shared setup are moved to the unassigned list
  // first (once; again only when an older app wrote some back). The custom streams are read fresh before, so a custom
  // stream's connection is never taken for an Other view; when they cannot be read nothing is moved this time.
  async function moveOtherViews(removedIds: string[]) {
    if (!config || !token || !viewsConfig || isSample || (await writeCheck.current) !== true) return [] as string[]
    try { const parsed = await readCustomStreamsInto(readCustomStreams); setCustomStreams(customStreamDefs(parsed.streams)) } catch { return [] as string[] }
    const setupPath = viewsConfig.path
    try {
      const result = await saving(setupPath, () => migrateOtherViewsInGit(config, token, removedIds))
      if (result.after) { rememberSaved(setupPath, result.after, result.before); markOwnStreamsWrite(viewsRepositoryKey, result.before, result.after) }
      if (result.moved.length) recordJob('views:moved', 'Other views moved to the unassigned list', { text: `${result.moved.length} Other view${result.moved.length === 1 ? '' : 's'} moved from the shared setup to the unassigned list (an admin assigns each one to a person): ${result.moved.join(', ')}.` })
      return result.moved
    } catch { return [] as string[] }
  }
  // CON-120: this person's Other views from their file; null when they cannot be read (nothing is then removed here).
  // adopt: views here that are nobody else's go into the person's file and the others' views leave (false on the first
  // sync from another repository, GIT-26: only added then).
  async function ownOtherViews(email: string, removedIds: Set<string>, setupOthers: string[], adopt: boolean): Promise<OwnSyncResult | null> {
    if (!config || !token || !viewsRepositoryKey) return null
    let own: OtherView[] = []
    let notMine: Set<string>
    try {
      const list = await readUnassigned(config, token)
      notMine = new Set([...setupOthers, ...list.views.map((view) => view.id), ...list.assigned.map((entry) => entry.id), ...removedIds])
      if (email) { const file = await readOwnOtherViews(config, token, email); remember(siblingConfig(config, file.path).path, file.sha); own = file.views.filter((view) => !removedIds.has(view.id)) }
    } catch { return null }
    for (const view of own) notMine.delete(view.id)
    const result = syncOwnOtherViews(own, adopt ? notMine : new Set(), viewsRepositoryKey)
    markOwnSynced(viewsRepositoryKey, own)
    if (!adopt) { result.save = []; return result }
    if (result.removedIds.length) store.update((draft) => { if (draft.azureSources?.some((source) => result.removedIds.includes(source.connectionId))) draft.azureSources = draft.azureSources.filter((source) => !result.removedIds.includes(source.connectionId)); return draft })
    // Views added here (or changed here since the last sync) go into the person's file, with a token that can write.
    if (result.save.length && email && !isSample && (await writeCheck.current) === true) {
      try { await saveOwnOtherViews(email, [], `Other views of ${email}: ${result.save.map((view) => view.viewName || view.reason).join(', ')}`) } catch { /* saved at the next start or change */ }
    }
    // CON-263: the data of the person's own views leaves the shared folder (in the background; tried again at the next start).
    if (email && !isSample && (await writeCheck.current) === true) {
      void moveOwnViewData(config, token, email, own).then((moved) => {
        if (moved.length) recordJob('views:data-moved', 'Data of your own views moved to your folder', { text: `The data of ${moved.join(', ')} is now in your own folder in Git (${ownDataFolder(email)}/), no longer in the shared one.` })
      }).catch(() => undefined)
    }
    return result
  }
  async function syncViewsNow(email = '') {
    if (!config || !token || !viewsConfig) throw new Error('Connect Git storage first.')
    // GIT-26: the first sync from another repository than the last one (Change connection, Switch) changes nothing here:
    // it adds the connections that are new, applies no clean-up marker and says what differs.
    const repository = viewsRepositoryKey
    const resetAt = parseViewsReset((await readTextFile(siblingConfig(config, viewsResetPath), token)).text)
    // CON-109: Git's shared setup wins for a view the Tool Owner removed for everyone.
    const { removals } = await readViewRemovals()
    const removedIds = new Set(removals.map((entry) => entry.id))
    await moveOtherViews([...removedIds])
    if (repositoryChanged(repository)) {
      const file = await readViews()
      // GIT-26: a removal marker there is not applied either (marked as seen); a removed view is not added.
      const views = file.text == null ? [] : splitSetup(notRemoved(parseViews(file.text), removals)).mapping
      const resetSkipped = resetPending(resetAt)
      const result = compareViewsWithGit(views)
      // CON-120: the person's own Other views of that repository are added; nothing here is removed or saved there.
      const own = await ownOtherViews(email, removedIds, [], false)
      if (resetAt) markResetApplied(resetAt)
      markRemovalsApplied(removals, repository)
      markViewsRepository(repository)
      const note = repositoryChangeNote(`${config.owner}/${config.repo}`, file.text == null ? null : result, resetSkipped) + ownSyncNote(own)
      setViewsSync(note); setViewsAlert(note)
      return file.text == null ? null : { ...result, own }
    }
    // A clean-up by an admin (CON-88) not applied here yet: every connection here goes first, with its data.
    const reset = applyViewsReset(resetAt)
    if (reset?.length) { const ids = reset.map((profile) => profile.id); store.update((draft) => { draft.azureSources = (draft.azureSources ?? []).filter((source) => !ids.includes(source.connectionId)); return draft }) }
    const resetNote = reset?.length ? `Your admin cleaned up the connections: ${reset.length} removed here (${reset.map((profile) => profile.viewName || profile.reason).join(', ')}); your PATs are kept per server. ` : ''
    if (resetNote) setViewsSync(resetNote)
    // CON-111: each removal marker not applied here yet removes that shared view here once, with its data; My views and
    // PATs stay. The notice is shown once.
    const gone = applyViewRemovals(removals, repository)
    if (gone.length) {
      const ids = gone.map((profile) => profile.id)
      store.update((draft) => { if (draft.azureSources?.some((source) => ids.includes(source.connectionId))) draft.azureSources = draft.azureSources.filter((source) => !ids.includes(source.connectionId)); return draft })
      setViewsRemoved(removalNotice(gone))
      recordJob('views:removed', 'Shared views removed by the Tool Owner', { text: removalNotice(gone) })
    }
    const file = await readViews()
    markViewsRepository(repository); setViewsAlert('')
    // CON-119: the shared setup holds the Stream mapping; Other views still in it (an older app wrote them, or no one
    // with write rights has started this version yet) are nobody's here until an admin assigns them.
    const split = file.text == null ? { mapping: [], other: [] } : splitSetup(notRemoved(parseViews(file.text), removals))
    forgetOtherViewsInBaseline(viewsBaselineKey)
    const result = file.text == null ? null : syncViewsFromGit(split.mapping, localStorage, sharedEmails(file.text))
    const own = await ownOtherViews(email, removedIds, split.other.map((view) => view.id), true)
    if (!result) { setViewsSync(ownSyncNote(own) || resetNote); return null }
    // A connection removed in Git goes with its data here, as a connection removed in Settings does.
    if (result.removedIds.length) store.update((draft) => { if (draft.azureSources?.some((source) => result.removedIds.includes(source.connectionId))) draft.azureSources = draft.azureSources.filter((source) => !result.removedIds.includes(source.connectionId)); return draft })
    const parts = [result.added.length && `${result.added.length} added (${result.added.join(', ')})`, result.updated.length && `${result.updated.length} updated (${result.updated.join(', ')})`, result.enforced.length && `stream mapping set by your admin applied: ${result.enforced.join(', ')}`, result.kept.length && `kept as changed here: ${result.kept.join(', ')}`, result.removed.length && `${result.removed.length} removed as in Git (${result.removed.join(', ')})`].filter(Boolean)
    setViewsSync(resetNote + (result.emailCleared ? 'Your Time Writing connection had another person\'s email from the shared setup; it was removed — enter your own work email in My settings → Connections. ' : '') + (parts.length ? `Connections from Git: ${parts.join('; ')}.${result.noPat.length ? ` No PAT here yet for ${result.noPat.join(', ')}: they show the data saved to Git; add a PAT in Settings to fetch.` : ''} ` : 'Connections are the same as in Git. ') + ownSyncNote(own))
    return { ...result, own }
  }
  // CON-98: shares this computer's connections by merging them into the setup in Git (never dropping one only because
  // it is not here); `removed` names the ones to take out. Returns the views now in Git. CON-119: only the Stream
  // mapping of this computer is written; its Other views go to the person's own file (saveOwnOtherViews), and an Other
  // view still in Git is left for the move to the unassigned list (never dropped here).
  async function shareViews(here: AzureConnectionProfileSummary[], commitMessage: string, removed: string[] = []) {
    if (!viewsConfig || !token) throw new Error('Connect Git storage first.')
    // CON-133: CON-93 here too, not only in the page (every caller, also one that forgot the check).
    assertCanManageStreams()
    const current = await trackRead(viewsConfig, token)
    const inGit = current.text ? parseViews(current.text) : []
    // CON-110: a view the Tool Owner removed for everyone never goes back into the setup from a computer that still has it.
    const { removals } = await readViewRemovals()
    const merged = mergeViews(inGit, here.filter((view) => !isOtherView(view)), [...removed, ...removals.map((entry) => entry.id)])
    const result = await writeViews(serializeViews(viewsFile(merged)), commitMessage)
    return { ...result, views: merged }
  }
  // CON-120: this person's Other views (those here) saved to their own file in Git, merged with what is there; removed:
  // the ids taken out. Never with the synthetic sample, never while viewing as someone else (writeTextFile refuses).
  async function saveOwnOtherViews(email: string, removed: string[], commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const here = listAzureConnectionProfiles().filter(isOtherView)
    const result = await saveOwnOtherViewsInGit(config, token, email, here, removed, commitMessage)
    rememberSaved(result.path, result.sha)
    if (viewsRepositoryKey) markOwnSynced(viewsRepositoryKey, result.views)
    return result
  }
  // CON-122, CON-123: the unassigned Other views (admins), and an admin's Assign to a person.
  const readUnassignedViews = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const list = await readUnassigned(config, token)
    remember(siblingConfig(config, unassignedOtherViewsPath).path, list.sha)
    return list
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, token])
  async function assignOtherView(id: string, email: string, by: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const result = await assignOtherViewInGit(config, token, id, email, by)
    await Promise.all(result.paths.map((path) => readTextFile({ ...config, path }, token).then((read) => remember(path, read.sha)))).catch(() => undefined)
    return result
  }
  // CON-99: connections in older versions of the shared setup that are neither in it now nor here (read only).
  async function removedViews(here: AzureConnectionProfileSummary[], count = 30) {
    if (!viewsConfig || !token) throw new Error('Connect Git storage first.')
    const current = await trackRead(viewsConfig, token)
    const inGit = current.text ? parseViews(current.text) : []
    const versions: GitVersion[] = []
    for (const commit of await fileCommits(viewsConfig, token, count)) {
      const text = await readTextAt(viewsConfig, token, commit.sha)
      if (!text) continue
      try { versions.push({ ...commit, views: parseViews(text) }) } catch { /* an unreadable version is skipped */ }
    }
    return removedFromGit(versions, inGit, here, (await readViewRemovals()).removals)
  }
  // CON-110: the data files in Git of a shared view (its on-prem data, azure-data/<id>.json), those that exist.
  async function viewDataFiles(id: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return viewDataFilesInGit(config, token, id)
  }
  // CON-109, CON-110: the Tool Owner removes (or deletes) a shared view for everyone (viewRemoval.ts). The files written
  // are read again here, so the check for changes by others does not take this computer's own commits for theirs.
  async function removeViewForEveryone(view: AzureConnectionProfileSummary, mode: RemovalMode, by: string) {
    if (!config || !token || !viewsConfig) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const before = streamsShaRef.current
    const result = await saving(viewsConfig.path, () => removeViewInGit(config, token, view, mode, by))
    await Promise.all([trackRead(viewsConfig, token).then((read) => { if (read.sha !== before) { rememberSaved(viewsConfig.path, read.sha, before); markOwnStreamsWrite(viewsRepositoryKey, before, read.sha) } }), trackRead(siblingConfig(config, viewsRemovedPath), token)]).catch(() => undefined)
    try { const digests = JSON.parse(localStorage.getItem(digestKey) ?? '{}') as Record<string, string>; delete digests[view.id]; localStorage.setItem(digestKey, JSON.stringify(digests)) } catch { /* only used for commit messages */ }
    return result
  }
  // CON-112: Restore from Removed connections takes the view's removal marker away, so the view comes back for everyone.
  async function clearViewRemoval(id: string, name: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const cleared = await clearRemovalInGit(config, token, id, name)
    await trackRead(siblingConfig(config, viewsRemovedPath), token).catch(() => undefined)
    return cleared
  }
  async function writeViews(text: string, commitMessage: string) {
    if (!viewsConfig || !token) throw new Error('Connect Git storage first.')
    assertCanManageStreams()
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const current = await trackRead(viewsConfig, token)
    if (current.text === text) return { changed: false, commitUrl: historyUrl(viewsConfig) }
    const written = await trackWrite(viewsConfig, token, text, current.sha, commitMessage)
    // GIT-29: this computer's own write over the version loaded here does not ask to load everything again.
    markOwnStreamsWrite(viewsRepositoryKey, current.sha, written.sha)
    return { changed: true, ...written }
  }

  // Back up and clean up (CON-88). backupViews: the connection setup as it is now, as a new dated file in
  // azure-views-backups/ (never a PAT). resetViews: announces the clean-up to every computer (azure-views-reset.json),
  // empties the shared setup (azure-views.json) and removes every on-prem view's data (azure-data/).
  async function backupViews(text: string, name: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const target = siblingConfig(config, `${viewsBackupFolder}/${name}`)
    return { path: target.path, ...(await queueText(target, token, text, commitMessage, mergeViewsBackupText)) }
  }
  async function resetViews(resetAt: string, commitMessage: string) {
    if (!config || !token || !viewsConfig) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    // CON-266 (M02-005): CON-93 before the first write — the marker alone already removes the connections everywhere.
    assertCanManageStreams()
    // CON-88: the marker is written last — a step that fails leaves no computer waiting for a clean-up that did not
    // finish, and the clean-up can be started again.
    let removed = 0, step = 'empty the shared connections'
    try {
      await writeViews(serializeViews(viewsFile([])), commitMessage)
      step = 'remove the saved data'
      for (const entry of (await listFolder(siblingConfig(config, snapshotFolder), token)).filter((item) => item.name.endsWith('.json'))) {
        if (await deleteFile({ ...config, path: entry.path }, token, commitMessage)) removed += 1
      }
      step = 'tell the other computers'
      const marker = siblingConfig(config, viewsResetPath)
      await writeTextFile(marker, token, serializeViewsReset(resetAt), await fileSha(marker, token), commitMessage)
    } catch (failure) { throw new Error(`The clean-up stopped at “${step}” (${removed} data files removed). Start it again to finish it. ${failure instanceof Error ? failure.message : String(failure)}`, { cause: failure }) }
    try { localStorage.removeItem(digestKey) } catch { /* only used for commit messages */ }
    return { dataFiles: removed }
  }
  // The views' part of the one object of useGitStorage.
  return { readViews, viewsSync, viewsAlert, viewsRemoved, readViewRemovals, syncViews, shareViews, saveOwnOtherViews, readUnassignedViews, assignOtherView, removedViews, viewDataFiles, removeViewForEveryone, clearViewRemoval, writeViews, backupViews, resetViews, viewsPath: viewsConfig?.path ?? '', streamsRepository: viewsRepositoryKey, streamsVersionNow: () => streamsShaRef.current, streamsVersion: (viewsConfig && remote[viewsConfig.path]?.sha) || streamsSha, streamsSaving: Boolean(viewsConfig && watch.current.busy[viewsConfig.path]), otherViewsHistory: config ? historyUrl(siblingConfig(config, 'other-views')) : '', viewsHistory: viewsConfig ? historyUrl(viewsConfig) : '', dismissViewsRemoved: () => setViewsRemoved(''), keepRemovedHere: (removal: ViewRemoval) => { if (viewsRepositoryKey) markRemovalsApplied([removal], viewsRepositoryKey) } }
}
export type GitViews = ReturnType<typeof useGitViews>
