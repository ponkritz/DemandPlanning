/* eslint-disable react-hooks/exhaustive-deps, react/immutability -- the refs and functions passed in are
   useGitStorage's own (one hook split into parts): the linter cannot see that and reports what it did not in one hook. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { gitFetch, historyUrl, readTextFile, siblingConfig, type GitConfig } from './gitStorage'
import { mergeOnDemandText, onDemandPath, pageIdPattern } from './onDemand'
import { copySets, dashboardFilePath, dashboardsFolder, gitBlobSha, markerVersion, olderThan, parseStem, pageStem, stemFilePath, stemFolderPath, updateMarker, updateMarkerPath, type CopySet, type PageLocation } from './pageFiles'
import { isMovedMarker, rowPageQueue } from './rowFiles'
import { dashboardPath } from './fileNames'
import { appBuild } from './buildInfo'
import { retryTransient, saveStamp, writeQueuedText } from './gitSaveQueue'
import type { GitTracking } from './useGitTracking'
import type { GitSaveQueue } from './useGitSaveQueue'

// NFR-08: the page files in Git (list, locate, write, remove) load at the first use.
export const pageFilesGit = () => import('./pageFilesGit')

type PageFilesNeeds = Pick<GitTracking, 'watch' | 'forget' | 'seenText' | 'saving' | 'rememberSaved' | 'trackRead'> & Pick<GitSaveQueue, 'queue' | 'queued'> & {
  isSample: boolean
  config: GitConfig | null
  token: string
}

// Part of useGitStorage: the On-Demand pages' own files (one file each, where each page is) and their Dashboard
// blocks files.
export function useGitPageFiles({ isSample, config, token, watch, forget, seenText, saving, rememberSaved, trackRead, queue, queued }: PageFilesNeeds) {
  // OND-08, OND-09: the On-Demand pages, one file each in on-demand/ (the menu lists the folder). Read by everyone with
  // Git storage; saved with a token that can write, queued and merged with what others saved meanwhile (GIT-17);
  // a removed page's file is deleted (its history stays in GitHub). Never with the synthetic sample.
  // OND-31: a page is either its file or, converted to row files, its folder (the old-form file then holds only the
  // marker and is not read). OND-120…OND-131: the file or folder is named "<page name>--<id>" (or the id alone, the
  // form before): where each page is comes from the folder listing (stems, by page id) and is found again when someone
  // renamed it meanwhile; the queue of a page's saves is keyed by its id, so a rename never splits or loses it.
  const stems = useRef<Record<string, PageLocation>>({})
  // OND-134: the Dashboard blocks files (dashboards/), by page id, as listed.
  const dashStems = useRef<Record<string, PageLocation>>({})
  // GIT-71: the pages seen in Git here (listed, read or written), per repository and branch: a save of one that is gone
  // now is refused instead of creating the page again.
  const inGit = useRef(new Set<string>())
  const seenKey = (target: GitConfig, id: string) => `${target.owner}/${target.repo}/${target.branch}/${id}`
  const updateMarkerSeen = useRef(false)
  const [pageFilesNote, setPageFilesNote] = useState('')
  const full = (path: string) => config ? siblingConfig(config, path).path : path
  // The files a page was read from or saved to here, no longer watched once it is elsewhere (GIT-18).
  function dropSeen(location: PageLocation | undefined) {
    if (!location) return
    const file = full(stemFilePath(location.stem)), folder = `${full(stemFolderPath(location.stem))}/`
    for (const path of Object.keys(watch.current.seen)) if (path === file || path.startsWith(folder)) { delete watch.current.seen[path]; forget(path) }
  }
  const dropSeenRef = useRef(dropSeen)
  useEffect(() => { dropSeenRef.current = dropSeen })
  const placeRef = useRef((location: PageLocation) => { const before = stems.current[location.id]; if (before && before.stem !== location.stem) dropSeenRef.current(before); stems.current[location.id] = location })
  const place = (id: string, stem: string, rows: boolean) => placeRef.current({ id, stem, rows, path: rows ? `${stemFolderPath(stem)}/` : stemFilePath(stem), others: stems.current[id]?.stem === stem ? stems.current[id].others : [] })
  const stemOf = (id: string) => stems.current[id]?.stem ?? null
  const trackReadRef = useRef(trackRead)
  useEffect(() => { trackReadRef.current = trackRead })
  const listOnDemand = useCallback(async () => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const listing = await (await pageFilesGit()).listPages(config, token)
    const next: Record<string, PageLocation> = {}
    // PGB-47 (KB-348): a page whose file moved (renamed by someone else) is said so, to be read again by the caller.
    const moved = new Set<string>()
    for (const location of listing.locations) { const before = stems.current[location.id]; if (before && before.stem !== location.stem) { dropSeenRef.current(before); moved.add(location.id) } next[location.id] = location }
    stems.current = next
    for (const id of Object.keys(next)) inGit.current.add(`${config.owner}/${config.repo}/${config.branch}/${id}`)
    updateMarkerSeen.current = Boolean(listing.update)
    // OND-128: the update marker names the oldest app version that knows named page files; an older one says so.
    let note = ''
    if (listing.update && listing.update.sha !== await gitBlobSha(updateMarker(appBuild.version))) {
      try { const required = markerVersion((await readTextFile(siblingConfig(config, updateMarkerPath), token)).text); if (required && olderThan(appBuild.version, required)) note = `This data repository needs app version ${required} or later for its On-Demand pages (this is ${appBuild.version}): update the app before editing pages.` } catch { /* checked again at the next listing */ }
    }
    setPageFilesNote(note)
    try { dashStems.current = Object.fromEntries((await (await pageFilesGit()).listDashboards(config, token)).map((location) => [location.id, location])) } catch { /* read again at the next listing */ }
    return listing.locations.map(({ id, rows, stem, path, others }) => ({ id, rows, stem, path, others, moved: moved.has(id) }))
  }, [config, token])
  const readOnDemand = useCallback(async (id: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const known = stems.current[id]
    const read = await trackReadRef.current(siblingConfig(config, stemFilePath(known?.stem ?? id)), token)
    // A marker where the page was (OND-121): the page moved.
    if ((read.text != null && !isMovedMarker(read.text)) || !known) return read
    // Renamed by someone else since the folder was listed here: found again.
    const found = await (await pageFilesGit()).locate(config, token, id)
    if (!found || found.rows || found.stem === known.stem) return read
    placeRef.current(found)
    return trackReadRef.current(siblingConfig(config, stemFilePath(found.stem)), token)
  }, [config, token])
  // OND-121: the first named file written (a page created from this version on) makes sure the update marker is there
  // (once; older apps then say "update").
  async function markNamed(stem: string) {
    if (!config || !token || updateMarkerSeen.current || !parseStem(stem)?.named) return
    try { await (await pageFilesGit()).ensureUpdateMarker(config, token, appBuild.version); updateMarkerSeen.current = true } catch { /* tried again with the next named file */ }
  }
  // GIT-17 with OND-124: the queue of a page is its id's (on-demand/<id>.json, whatever the file is called now); the
  // base is the text last read or written here for the page, taken when the save is queued (KB-80); where the page is
  // is looked up when the save runs.
  async function writeOnDemand(id: string, text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const target = config, key = full(onDemandPath(id)), at = saveStamp()
    queued.current.add(key)
    const busy = full(stemFilePath(stemOf(id) ?? id))
    const base = seenText.current[busy] ?? null
    return saving(busy, () => queue.current.enqueue(key, at, () => saving(busy, async () => {
      // GIT-27: one automatic retry on a network or server failure, then the failure in plain words (kept with Retry).
      const result = await retryTransient(async () => (await pageFilesGit()).writePageFile(target, token, id, { text, base, at, message: commitMessage, merge: mergeOnDemandText, existed: () => inGit.current.has(seenKey(target, id)) }, stemOf(id)), stemFilePath(stemOf(id) ?? id), new TextEncoder().encode(text).length)
      const path = full(stemFilePath(result.stem))
      if (result.fromStem && result.fromStem !== result.stem) dropSeen(stems.current[id] ?? { id, stem: result.fromStem, rows: false, path: '', others: [] })
      place(id, result.stem, false); inGit.current.add(seenKey(target, id))
      // OND-134: the blocks file moved with the page in the same commit.
      if (result.dashboard) { const before = full(result.dashboard.from); delete watch.current.seen[before]; forget(before); dashStems.current[id] = { id, stem: result.stem, rows: false, path: result.dashboard.to, others: [] } }
      rememberSaved(path, result.sha, result.fromStem === result.stem ? result.replaced : undefined); seenText.current[path] = result.text
      await markNamed(result.stem)
      return { sha: result.sha ?? '', commitUrl: result.commitUrl || historyUrl(siblingConfig(target, stemFilePath(result.stem))), merged: result.merged, unchanged: result.unchanged, keptNewer: false, text: result.text }
    })))
  }
  // OND-10, PGB-20: a page deleted — every file and folder of its id (both forms, older copies, the marker), one commit.
  async function removeOnDemand(id: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const target = config, key = full(onDemandPath(id))
    queued.current.add(key)
    const removed = await saving(full(stemFilePath(stemOf(id) ?? id)), () => queue.current.enqueue(key, saveStamp(), async () => (await pageFilesGit()).removePage(target, token, id, commitMessage)))
    dropSeen(stems.current[id]); delete stems.current[id]; inGit.current.delete(seenKey(target, id))
    return removed
  }
  // The path of a page in Git as shown to people: where it is, else where a page of this name is created.
  const pagePath = (id: string, name?: string) => { const known = stems.current[id]; return known ? known.path : name != null && pageIdPattern.test(id) ? stemFilePath(pageStem(name, id)) : onDemandPath(id) }
  const pageOthers = (id: string) => stems.current[id]?.others ?? []
  // OND-134: where a page's Dashboard blocks file is (listed), else where it is created: named as the page's own file.
  const dashboardPathOf = (id: string) => dashStems.current[id]?.path ?? dashboardFilePath(stems.current[id]?.stem ?? id)
  // OND-135: the older copies of a page (its file or folder, its blocks file) and Delete older copy — refused while a
  // save of the page is on its way here; one commit; the page is then where the reader finds it.
  const copySetsOf = (id: string) => copySets(stems.current[id], dashStems.current[id])
  async function removeCopies(id: string, sets: CopySet[], commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const busy = [full(onDemandPath(id)), full(rowPageQueue(id)), full(dashboardPath(id))].some((key) => { const state = queue.current.state(key); return state.waiting > 0 || state.failed > 0 })
    if (busy) throw new Error('A save of this page is still on its way (or waiting for Retry): delete the older copy once it is saved.')
    const done = await (await pageFilesGit()).removeOlderCopies(config, token, id, sets, commitMessage)
    for (const path of done.deleted) { const key = full(path); for (const seen of Object.keys(watch.current.seen)) if (seen === key || seen.startsWith(key.endsWith('/') ? key : `${key}/`)) { delete watch.current.seen[seen]; forget(seen) } }
    return done
  }
  // DSH-08: a Dashboard page's definition (dashboards/<page-id>.json, next to the page's own file): read by everyone with
  // Git storage; saved queued and merged by block, tab and filter (GIT-17); deleted with the page.
  const readDashboard = useCallback(async (id: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    // OND-134: where the blocks file is (named as the page, or by id for a page from before); moved by someone else
    // since it was listed here: found again.
    const known = dashStems.current[id]
    const path = known?.path ?? dashboardFilePath(stems.current[id]?.stem ?? id)
    const read = await trackReadRef.current(siblingConfig(config, path), token)
    if (read.text != null) return read
    // Not where it was listed (or not listed yet here): the folder listed to find it.
    const found = (await (await pageFilesGit()).listDashboards(config, token)).find((location) => location.id === id)
    if (!found || found.path === path) return read
    dashStems.current[id] = found
    if (known) { const before = siblingConfig(config, path).path; delete watch.current.seen[before]; forget(before) }
    return trackReadRef.current(siblingConfig(config, found.path), token)
  }, [config, token])
  // The queue is the page id's (dashboards/<id>.json, whatever the file is called); where the file is, is looked up
  // when the save runs (OND-134).
  async function writeDashboard(id: string, text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const target = config, key = full(dashboardPath(id)), at = saveStamp()
    queued.current.add(key)
    const busy = full(dashboardPathOf(id))
    const base = seenText.current[busy] ?? null
    return saving(busy, () => queue.current.enqueue(key, at, () => saving(busy, async () => {
      const path = await retryTransient(async () => (await pageFilesGit()).dashboardTarget(target, token, id, stemOf(id)), dashboardPathOf(id))
      const file = siblingConfig(target, path)
      const { mergeDashboardText } = await import('./dashboardPages')
      const result = await writeQueuedText(file, token, { text, base, at, message: commitMessage, merge: mergeDashboardText })
      dashStems.current[id] = { id, stem: path.slice('dashboards/'.length, -'.json'.length), rows: false, path, others: dashStems.current[id]?.path === path ? dashStems.current[id].others : [] }
      rememberSaved(file.path, result.sha, result.replaced); seenText.current[file.path] = result.text
      return { sha: result.sha ?? '', commitUrl: result.commitUrl || historyUrl(file), merged: result.merged, unchanged: result.unchanged, keptNewer: false, text: result.text }
    })))
  }
  // DSH-01, OND-130: the blocks file deleted with its page — every blocks file of the page id (both forms), one commit.
  async function removeDashboard(id: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const target = config, key = full(dashboardPath(id)), path = full(dashboardPathOf(id))
    queued.current.add(key)
    const removed = await saving(path, () => queue.current.enqueue(key, saveStamp(), async () => (await pageFilesGit()).removePage(target, token, id, commitMessage, gitFetch, dashboardsFolder)))
    delete watch.current.seen[path]; forget(path); delete seenText.current[path]; delete dashStems.current[id]
    return removed
  }
  return { stems, full, dropSeen, place, placeRef, stemOf, trackReadRef, markNamed, listOnDemand, readOnDemand, writeOnDemand, removeOnDemand, pagePath, pageOthers, dashboardPathOf, copySetsOf, removeCopies, pageFilesNote, readDashboard, writeDashboard, removeDashboard }
}
export type GitPageFiles = ReturnType<typeof useGitPageFiles>
