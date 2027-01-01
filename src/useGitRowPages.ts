/* eslint-disable react-hooks/exhaustive-deps, react/immutability -- the refs and functions passed in are
   useGitStorage's own (one hook split into parts): the linter cannot see that and reports what it did not in one hook. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { gitFetch, historyUrl, siblingConfig, type GitConfig } from './gitStorage'
import { mergeOnDemandText, type OnDemandPage } from './onDemand'
import { stemFilePath, stemFolderPath } from './pageFiles'
import { branchExists, ensureBranch } from './gitTrees'
import type { HeldLock, RowPageRead } from './rowPageGit'
import { diffPages, mergeRowText, pageJsonPath, rowFilePath, rowMessage, rowPageQueue, rowsFolder, serializeHead, serializeRow } from './rowFiles'
import { lockBranch, lockSettingsFile, mergeLockSettingsText, type RowLock } from './rowLocks'
import { retryTransient, saveStamp, stampMessage, type QueuedOutcome, writeQueuedText } from './gitSaveQueue'
import type { GitTracking } from './useGitTracking'
import type { GitSaveQueue } from './useGitSaveQueue'
import { pageFilesGit, type GitPageFiles } from './useGitPageFiles'

// NFR-08: one file per row (read, row number, commit, convert) and the row locks load at the first use.
const rowPageGit = () => import('./rowPageGit')

type RowPagesNeeds = Pick<GitTracking, 'watch' | 'forget' | 'remember' | 'seenText' | 'saving' | 'scopeKey'> & Pick<GitSaveQueue, 'queue' | 'queued' | 'queueText'> & Pick<GitPageFiles, 'stems' | 'full' | 'dropSeen' | 'placeRef' | 'stemOf' | 'trackReadRef' | 'markNamed'> & {
  isSample: boolean
  config: GitConfig | null
  token: string
}

// Part of useGitStorage: the On-Demand pages kept as one file per row (OND-31…OND-35) and their row locks.
export function useGitRowPages({ isSample, config, token, watch, forget, remember, seenText, saving, scopeKey, queue, queued, queueText, stems, full, dropSeen, placeRef, stemOf, trackReadRef, markNamed }: RowPagesNeeds) {
  // ---- OND-31…OND-35: row-file pages ----
  // Row texts by their version (blob sha), kept for this visit: a page read again fetches only the rows that changed.
  const rowTexts = useRef(new Map<string, string>())
  // A row-file page as read: page.json and the rows folder are watched by their versions (GIT-18), each row's text is the
  // base its next save is merged from (GIT-17). The row files themselves are not listed by the watcher.
  function noteRowPage(stem: string, read: RowPageRead) {
    remember(full(pageJsonPath(stem)), read.headSha); seenText.current[full(pageJsonPath(stem))] = read.headText
    remember(full(rowsFolder(stem)), read.rowsSha)
    for (const [name, row] of Object.entries(read.rows)) seenText.current[full(`${rowsFolder(stem)}/${name}`)] = row.text
  }
  const notePage = useRef(noteRowPage)
  useEffect(() => { notePage.current = noteRowPage })
  const readRowPage = useCallback(async (id: string) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const known = stems.current[id]
    let stem = known?.stem ?? id
    let read = await (await rowPageGit()).loadRowPage(config, token, { id, stem }, rowTexts.current)
    // OND-129: the folder renamed by someone else since it was listed here: found again.
    if (!read && known?.rows) {
      const found = await (await pageFilesGit()).locate(config, token, id)
      if (found?.rows && found.stem !== stem) { placeRef.current(found); stem = found.stem; read = await (await rowPageGit()).loadRowPage(config, token, { id, stem }, rowTexts.current) }
    }
    if (read) { notePage.current(stem, read); placeRef.current({ id, stem, rows: true, path: `${stemFolderPath(stem)}/`, others: stems.current[id]?.stem === stem ? stems.current[id].others : [] }) }
    return read?.page ?? null
  }, [config, token])
  // OND-33: one change of a row-file page, queued in the page's own queue (GIT-17, keyed by its id) and written as what
  // it is: a new row's file (its ID taken from counter.json), a changed row's file (merged field by field with a save
  // made meanwhile), a removed row's file deleted, page.json (name, columns, charts; merged as OND-09 — with the folder
  // moved in the same commit when the name changes, OND-124), or — for a change that touches many rows at once — one
  // commit of all its files. Where the folder is, is looked up when the save runs (OND-129); row files a save wrote to a
  // folder renamed meanwhile are brought into the page's folder. The page is then read again (only the changed rows).
  async function saveRowPage(id: string, base: OnDemandPage, change: (page: OnDemandPage) => OnDemandPage, message: string): Promise<QueuedOutcome & { page: OnDemandPage }> {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const target = config, key = full(rowPageQueue(id))
    queued.current.add(key)
    const at = saveStamp()
    const next = change(base)
    const diff = diffPages(base, next)
    const rowsChanged = diff.added.length + diff.updated.length + diff.removed.length
    const queuedStem = stemOf(id) ?? id
    // The base each file's change was made from (KB-80), taken now.
    const single = !diff.head && rowsChanged === 1 ? diff.updated[0] ?? diff.removed[0] ?? null : null
    const singleBase = single?.key ? seenText.current[full(rowFilePath(queuedStem, single.key))] ?? null : null
    const headBase = seenText.current[full(pageJsonPath(queuedStem))] ?? null
    return saving(full(pageJsonPath(queuedStem)), () => saving(full(rowsFolder(queuedStem)), () => queue.current.enqueue(key, at, async () => {
      const where = await retryTransient(async () => (await pageFilesGit()).locate(target, token, id), pageJsonPath(queuedStem))
      if (!where?.rows) throw new Error((await pageFilesGit()).pageGoneText(base.name))
      let stem = where.stem
      if (diff.head || rowsChanged) await retryTransient(async () => (await rowPageGit()).requireRowPage(target, token, base.name, stem), pageJsonPath(stem))
      if (stem !== queuedStem) placeRef.current(where)
      const rowTarget = (row: { key?: string }) => siblingConfig(target, rowFilePath(stem, row.key ?? ''))
      let outcome: QueuedOutcome = { sha: '', commitUrl: '', merged: false, unchanged: false, keptNewer: false }
      if (!diff.head && !rowsChanged) outcome = { ...outcome, unchanged: true }
      else if (!diff.head && rowsChanged === 1 && diff.added.length === 1) {
        const atLeast = base.rows.reduce((max, row) => Math.max(max, row.seq ?? 0), 0) + 1
        const seq = await (await rowPageGit()).takeRowNumber(target, token, base, atLeast, gitFetch, 6, stem)
        const created = await (await rowPageGit()).createRowFile(target, token, base, { ...diff.added[0], seq }, (row) => rowMessage(base, row, 'add'), at, gitFetch, Math.random, stem)
        seenText.current[rowTarget(created.row).path] = created.text
        outcome = { ...outcome, sha: created.sha, commitUrl: created.commitUrl }
      } else if (single && diff.updated.length === 1) {
        const result = await writeQueuedText(rowTarget(single), token, { text: serializeRow(single), base: singleBase, at, message, merge: mergeRowText })
        seenText.current[rowTarget(single).path] = result.text
        outcome = { sha: result.sha ?? '', commitUrl: result.commitUrl || historyUrl(rowTarget(single)), merged: result.merged, unchanged: result.unchanged, keptNewer: false }
      } else if (single && diff.removed.length === 1) {
        // OND-33: only the version read here is removed; a row someone else changed since stays (a change wins over a removal).
        await (await rowPageGit()).removeRow(rowTarget(single), token, single, singleBase, stampMessage(message, at))
        delete seenText.current[rowTarget(single).path]
      } else if (diff.head && !rowsChanged && next.name !== base.name) {
        const done = await retryTransient(async () => (await pageFilesGit()).saveRowHead(target, token, id, { text: serializeHead(next), base: headBase, at, message, merge: mergeOnDemandText }), pageJsonPath(stem))
        if (done.stem !== done.fromStem) { placeRef.current({ id, stem: done.stem, rows: true, path: `${stemFolderPath(done.stem)}/`, others: [] }); await markNamed(done.stem) }
        stem = done.stem
        outcome = { sha: done.commit, commitUrl: done.commitUrl, merged: done.merged, unchanged: false, keptNewer: false }
      } else if (diff.head && !rowsChanged) {
        const head = siblingConfig(target, pageJsonPath(stem))
        const result = await writeQueuedText(head, token, { text: serializeHead(next), base: headBase, at, message, merge: mergeOnDemandText })
        outcome = { sha: result.sha ?? '', commitUrl: result.commitUrl || historyUrl(head), merged: result.merged, unchanged: result.unchanged, keptNewer: false }
      } else {
        const done = await (await rowPageGit()).commitPageChange(target, token, { id, stem }, change, stampMessage(message, at), rowTexts.current)
        outcome = { ...outcome, sha: done.commit, commitUrl: done.commitUrl }
      }
      let read = await (await rowPageGit()).loadRowPage(target, token, { id, stem }, rowTexts.current)
      if (!read) {
        // OND-129: renamed by someone else while this save ran: what it wrote under the old name is brought over.
        const found = await (await pageFilesGit()).locate(target, token, id)
        if (!found?.rows) throw new Error(`${pageJsonPath(stem)} is no longer in Git.`)
        await (await pageFilesGit()).bringStrays(target, token, stem, found.stem, stampMessage(`${base.name}: bring a row saved during a rename into ${stemFolderPath(found.stem)}/`, at))
        placeRef.current(found); stem = found.stem
        read = await (await rowPageGit()).loadRowPage(target, token, { id, stem }, rowTexts.current)
        if (!read) throw new Error(`${pageJsonPath(stem)} is no longer in Git.`)
      }
      noteRowPage(stem, read)
      return { ...outcome, page: read.page }
    })))
  }
  // OND-32: Convert to row files (Tool Owner): one commit; the page is then read from its folder (OND-125: of the same
  // name as its file).
  async function convertOnDemand(id: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const target = config, stem = stemOf(id) ?? id, file = full(stemFilePath(stem))
    const done = await saving(file, () => saving(full(pageJsonPath(stem)), () => saving(full(rowsFolder(stem)), async () => {
      const result = await (await rowPageGit()).convertPage(target, token, { id, stem }, (page) => `${page.name}: convert to one file per row (${page.rows.length} row${page.rows.length === 1 ? '' : 's'})`)
      const read = await (await rowPageGit()).loadRowPage(target, token, { id, stem }, rowTexts.current)
      if (read) noteRowPage(stem, read)
      return { ...result, page: read?.page ?? result.page }
    })))
    // The single file is gone (or holds the marker): no longer watched.
    delete watch.current.seen[file]; forget(file); delete seenText.current[file]
    stems.current[id] = { id, stem, rows: true, path: `${stemFolderPath(stem)}/`, others: [] }
    return done
  }
  async function removeRowPageGit(id: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    const target = config, stem = stemOf(id) ?? id
    await saving(full(pageJsonPath(stem)), () => saving(full(rowsFolder(stem)), async () => (await pageFilesGit()).removePage(target, token, id, commitMessage)))
    dropSeen(stems.current[id]); delete stems.current[id]
  }
  // OND-35: the locks — on the branch `locks` (made from the data branch on the first Edit), else in the folder locks/ of
  // the data branch when the repository refuses the branch (lockFallback: the page says so).
  const lockMode = useRef<{ scope: string; mode: 'branch' | 'folder' } | null>(null)
  const [lockFallback, setLockFallback] = useState(false)
  const lockCache = useRef(new Map<string, RowLock | null>())
  async function lockConfig(create: boolean): Promise<GitConfig> {
    if (!config || !token) throw new Error('Connect Git storage first.')
    const known = lockMode.current?.scope === scopeKey ? lockMode.current.mode : null
    if (known) return known === 'branch' ? { ...config, branch: lockBranch } : config
    if (!create) {
      if (!await branchExists(config, token, lockBranch)) return config
      lockMode.current = { scope: scopeKey, mode: 'branch' }
      return { ...config, branch: lockBranch }
    }
    const made = await ensureBranch(config, token, lockBranch)
    lockMode.current = { scope: scopeKey, mode: made === 'refused' ? 'folder' : 'branch' }
    setLockFallback(made === 'refused')
    return made === 'refused' ? config : { ...config, branch: lockBranch }
  }
  const listLocks = async (pageId: string, timeoutMs?: number) => { if (!config || !token || isSample) return {}; return (await rowPageGit()).readLocks(await lockConfig(false), token, pageId, lockCache.current, gitFetch, timeoutMs) }
  const acquireLock = async (pageId: string, rowKey: string, who: { by: string; name: string; session: string }, timeoutMs: number) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return (await rowPageGit()).takeLock(await lockConfig(true), token, pageId, rowKey, who, Date.now(), timeoutMs)
  }
  const renewRowLock = async (pageId: string, rowKey: string, held: HeldLock, timeoutMs: number) => {
    if (!config || !token) throw new Error('Connect Git storage first.')
    return (await rowPageGit()).keepLock(await lockConfig(true), token, pageId, rowKey, held, Date.now(), timeoutMs)
  }
  const releaseRowLock = async (pageId: string, rowKey: string, sha: string, message: string, keepalive = false) => {
    if (!config || !token) return false
    return (await rowPageGit()).dropLock(await lockConfig(false), token, pageId, rowKey, sha, message, gitFetch, keepalive)
  }
  // OND-36: the inactivity timeout, a shared setting next to the planning data (Admin and Tool Owner change it).
  const readLockSettings = useCallback(async () => {
    if (!config || !token) return { text: null, sha: null }
    return trackReadRef.current(siblingConfig(config, lockSettingsFile), token)
  }, [config, token])
  async function writeLockSettings(text: string, commitMessage: string) {
    if (!config || !token) throw new Error('Connect Git storage first.')
    if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.')
    return queueText(siblingConfig(config, lockSettingsFile), token, text, commitMessage, mergeLockSettingsText)
  }
  return { readRowPage, saveRowPage, convertOnDemand, removeRowPageGit, listLocks, acquireLock, renewRowLock, releaseRowLock, lockFallback, readLockSettings, writeLockSettings }
}
