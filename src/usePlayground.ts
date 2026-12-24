import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { recordJob } from './backgroundJobs'
import { GitConflictError, historyUrl, siblingConfig } from './gitStorage'
import { kindLabel, playgroundGroup, viewAsPlaygroundReason, type MenuLayout, type Placement } from './menuLayout'
import { emptyPage, serializeOnDemandPage, withoutHidden, type OnDemandPage } from './onDemand'
import { defaultLockSettings } from './rowLocks'
import { withLookups } from './formulaLookups'
import type { LookupPages } from './onDemandFormula'
import { emptyPlayground, migrateMyViews, parsePlayground, playgroundPath, privateDashboardReason, privateKinds, privatePageId, privatePagesInOrder, serializePlayground, withPage, withoutPage, type PlaygroundFile } from './playground'
import type { AzureConnectionProfileSummary } from './azureCredentials'
import type { GitStorage } from './useGitStorage'
import type { MenuLayoutStore, NewPage } from './useMenuLayout'
import type { OnDemandStore } from './useOnDemand'

// PGB-90…PGB-97 My Playground: the signed-in person's own private pages (src/playground.ts). Read from Git
// (my-playground/<email>.json) when Git is connected and kept in this browser, so the menu shows them while Git is not
// connected; every change is written at once to the person's own file (the version read is required: a change made on
// another computer meanwhile is read and the change applied to it again). In View as nothing is read (no one else's
// pages); with the synthetic sample the pages added are kept in this tab only (SMP-07, LIM-787).
// PGB-94: on the first load after the update (and whenever a My view is still here) the person's My views move into the file.
const cacheKey = (email: string) => `demand-planning-playground-v1:${email}`
function cached(email: string): PlaygroundFile | null { try { const text = email ? localStorage.getItem(cacheKey(email)) : null; return text ? parsePlayground(text).file : null } catch { return null } }
function remember(email: string, file: PlaygroundFile) { try { if (email) localStorage.setItem(cacheKey(email), serializePlayground(file)) } catch { /* too large or blocked: Git keeps it */ } }
const messageOf = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)
type Saved = { sha: string; commitUrl: string; merged: boolean; unchanged: boolean; keptNewer: boolean; text: string; page: OnDemandPage; local?: boolean }

export interface PlaygroundNeeds {
  git: GitStorage; email: string; viewingAs: boolean; layout: MenuLayout; sharedIds: string[]
  // PGB-94: the person's own views in this browser (SET-17) and their deletion once moved.
  views: AzureConnectionProfileSummary[]; removeView: (id: string) => void
  // OND-201: the shared pages the formulas of the person's own pages look in.
  lookups: LookupPages
}
export function usePlayground({ git, email: rawEmail, viewingAs, layout, sharedIds, views, removeView, lookups }: PlaygroundNeeds) {
  const email = playgroundPath(rawEmail) && !viewingAs ? rawEmail.trim().toLowerCase() : ''
  const sample = git.isSample
  const [state, setState] = useState<{ key: string; file: PlaygroundFile; loaded: boolean; error: string; problems: string[] }>(() => ({ key: '', file: cached(email) ?? emptyPlayground(), loaded: false, error: '', problems: [] }))
  const key = viewingAs ? 'view-as' : sample ? 'sample' : email
  const sha = useRef<string | null>(null)
  const latest = useRef(state.file)
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  const { connected, readOnly, readPlayground } = git
  // A new person, View as, the sample: start again from what is known for it.
  useEffect(() => {
    const file = viewingAs || sample ? emptyPlayground() : cached(email) ?? emptyPlayground()
    latest.current = file; sha.current = null
    setState({ key, file, loaded: viewingAs || sample || !email, error: '', problems: [] })
  }, [key, email, viewingAs, sample])
  const load = useCallback(async () => {
    if (viewingAs || sample || !email || !connected) return
    try {
      const read = await readPlayground(email)
      const parsed = parsePlayground(read.text)
      sha.current = read.sha; latest.current = parsed.file; remember(email, parsed.file)
      setState({ key: email, file: parsed.file, loaded: true, error: '', problems: parsed.problems })
    } catch (failure) { setState((current) => ({ ...current, loaded: true, error: `Your pages in My Playground were not read from Git: ${messageOf(failure)}` })) }
  }, [viewingAs, sample, email, connected, readPlayground])
  const gitLoading = git.status === 'loading'
  useEffect(() => { if (!gitLoading) void Promise.resolve().then(load) }, [gitLoading, load])

  // Why nothing can be added or changed here now ('' when it can).
  const reason = viewingAs ? viewAsPlaygroundReason : sample ? '' : !email ? 'Read your work email from your token (My settings) to keep pages of your own in My Playground.'
    : !connected ? 'Connect Git storage (My settings → Connections): your pages in My Playground are kept in your own file in Git.'
    : readOnly ? 'View only: your Git token can read but not save, so pages of your own cannot be saved.' : !state.loaded ? 'Your pages in My Playground are still being read from Git.' : ''
  const path = email ? playgroundPath(email) : ''

  // One change at a time, each applied to the file as last read or saved (a conflict: read again, apply again, once).
  function change(edit: (file: PlaygroundFile) => PlaygroundFile, message: string): Promise<{ sha: string; commitUrl: string; local: boolean }> {
    const run = async () => {
      if (reason) throw new Error(reason)
      const next = edit(latest.current)
      if (sample) { latest.current = next; setState((current) => ({ ...current, file: next })); return { sha: '', commitUrl: '', local: true } }
      const write = async (file: PlaygroundFile) => git.writePlayground(email, serializePlayground(file), sha.current, message)
      let file = next, written
      try { written = await write(file) }
      catch (failure) {
        if (!(failure instanceof GitConflictError)) throw failure
        const fresh = await readPlayground(email)
        sha.current = fresh.sha
        file = edit(parsePlayground(fresh.text).file)
        written = await write(file)
      }
      sha.current = written.sha; latest.current = file; remember(email, file)
      setState((current) => ({ ...current, file, error: '' }))
      return { sha: written.sha, commitUrl: (written as { commitUrl?: string }).commitUrl ?? '', local: false }
    }
    const result = chain.current.then(run, run)
    chain.current = result.catch(() => undefined)
    return result
  }

  // PGB-94: My views → My Playground. The file is read fresh first (another computer may have moved views already),
  // the views not moved yet are added in one write; only after that write are the views deleted here.
  const mine = views.filter((view) => view.mine)
  const mineIds = mine.map((view) => view.id).join()
  const migrating = useRef(false)
  const canMigrate = !reason && !sample && Boolean(email) && state.loaded && !state.error
  useEffect(() => {
    if (!canMigrate || !mineIds || migrating.current) return
    migrating.current = true
    // In the queue of changes, so a page saved meanwhile is written on top of the moved views (never under them).
    const run = async () => {
      try {
        const plan = await migrateMyViews({ read: () => readPlayground(email), write: (text, version, message) => git.writePlayground(email, text, version, message), remove: removeView }, mine, sharedIds, email)
        sha.current = plan.sha
        latest.current = plan.file; remember(email, plan.file)
        setState((current) => ({ ...current, file: plan.file }))
        if (plan.added.length) {
          recordJob('playground:migrate', 'My views moved to My Playground', { text: `${plan.added.length} of your views ${plan.added.length === 1 ? 'is' : 'are'} now ${plan.added.length === 1 ? 'a page' : 'pages'} in My Playground (${playgroundPath(email)}), with the same names and queries. Only you see them.` })
        }
      } catch (failure) {
        recordJob('playground:migrate', 'My views not moved yet', { text: `Your My views stay as they are (under Other views, in this browser) and are moved to My Playground at the next start: ${messageOf(failure)}`, failed: true })
      } finally { migrating.current = false }
    }
    chain.current = chain.current.then(run, run)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canMigrate, mineIds, email])

  const file = state.file
  const pages = useMemo(() => privatePagesInOrder(file).map((page) => withLookups(page, lookups)), [file, lookups])
  const owners = email ? [email] : []
  // The layout the page components read: the shared groups (My Playground's name and place) and the private placements.
  const privateLayout = useMemo<MenuLayout>(() => ({ ...layout, pages: Object.fromEntries(pages.map((page): [string, Placement] => { const placed = file.placements[page.id]; return [page.id, { type: placed?.type ?? 'table-insights', group: playgroundGroup, order: placed?.order ?? 0, icon: placed?.icon ?? '▦', owners }] })) }), [layout, pages, file, owners.join()])  // eslint-disable-line react-hooks/exhaustive-deps

  const savedOf = (page: OnDemandPage, done: { sha: string; commitUrl: string; local: boolean }): Saved => ({ sha: done.sha, commitUrl: done.commitUrl, merged: false, unchanged: false, keptNewer: false, text: serializeOnDemandPage(page), page, ...(done.local ? { local: true } : {}) })
  const find = (id: string) => latest.current.pages.find((page) => page.id === id)
  async function save(page: OnDemandPage, message: string): Promise<Saved> {
    const done = await change((current) => withPage(current, page), `My Playground (${email || 'sample'}): ${message || `update ${page.name}`}`)
    return savedOf(page, done)
  }
  async function update(id: string, edit: (page: OnDemandPage) => OnDemandPage, message: string): Promise<Saved> {
    let made: OnDemandPage | null = null
    const done = await change((current) => { const base = current.pages.find((page) => page.id === id); if (!base) throw new Error('That page of yours is no longer in My Playground.'); made = edit(base); return withPage(current, made) }, `My Playground (${email || 'sample'}): ${message || 'update'}`)
    return savedOf(made ?? find(id)!, done)
  }
  async function remove(id: string, message: string) { await change((current) => withoutPage(current, id), `My Playground (${email || 'sample'}): ${message || `delete ${id}`}`) }
  const none = { state: 'idle' as const }
  const history = git.config && path ? historyUrl(siblingConfig(git.config, path)) : ''
  // The store the page components use (the shape of useOnDemand; row files, copies and row locks do not apply).
  const store = {
    pages: pages.map(withoutHidden), save, update, remove,
    retry: async () => { await load() }, reload: load, reloadPage: async (id: string) => { await load(); return find(id) ?? null },
    loadNew: async () => ({ added: [] as string[], removed: [] as string[] }),
    filePath: () => path || 'this tab only (sample)', copies: () => [], fileWarnings: [] as string[],
    deleteCopies: async () => { throw new Error('A page of your own has no older copies.') },
    convert: async () => { throw new Error('A page of your own stays in your My Playground file.') },
    lockSettings: defaultLockSettings, saveLockSettings: async () => { throw new Error('Row locks do not apply to a page of your own.') }, reloadLockSettings: async () => undefined,
    full: (id: string) => pages.find((page) => page.id === id) ?? null,
    stored: (id: string) => pages.find((page) => page.id === id) ?? null,
    isSample: () => false, pending: () => [] as { label: string; error: string }[], discard: () => undefined,
    inGit: (id: string) => !sample && pages.some((page) => page.id === id),
    loaded: state.loaded, errors: [state.error, ...state.problems].filter(Boolean),
    history: () => history, queue: () => none,
  } as unknown as OnDemandStore
  // The menu store of the page components: only the private placements are written (to the person's file); a group
  // other than My Playground is refused (PGB-97).
  const menu = {
    layout: privateLayout, loaded: state.loaded, error: state.error, inGit: !sample, path: path || 'this tab only (sample)', history,
    queue: none, retry: async () => [], reload: load,
    save: async (next: MenuLayout, message: string) => {
      for (const placed of Object.values(next.pages)) if (placed.group !== playgroundGroup) throw new Error('A page of your own stays in My Playground (only you see it).')
      const done = await change((current) => {
        let result = current
        for (const [id, placed] of Object.entries(next.pages)) {
          const page = current.pages.find((entry) => entry.id === id)
          if (!page) continue
          const type = privateKinds.includes(placed.type as never) ? placed.type as 'table' | 'table-insights' : (() => { throw new Error(privateDashboardReason) })()
          result = withPage(result, page, { type, icon: placed.icon, order: placed.order })
        }
        return result
      }, `My Playground (${email || 'sample'}): ${message}`)
      return { sha: done.sha, commitUrl: done.commitUrl, merged: false, unchanged: false, keptNewer: false, text: '', layout: next, ...(done.local ? { local: true } : {}) }
    },
  } as unknown as MenuLayoutStore

  // PGB-90: ＋ Add page in My Playground — the page and its place in one write to the person's own file.
  async function create(input: NewPage): Promise<string> {
    if (input.kind === 'dashboard') throw new Error(privateDashboardReason)
    const id = privatePageId(input.name, [...latest.current.pages.map((page) => page.id), ...sharedIds])
    const page = { ...emptyPage(id, input.name, input.description, input.source), ...(input.columns?.length && !input.source ? { columns: input.columns } : {}) }
    const done = await change((current) => withPage(current, page, { type: input.kind as 'table' | 'table-insights', icon: input.icon }), `My Playground (${email || 'sample'}): add the ${kindLabel(input.kind)}${input.source ? ' (Query)' : ''} page ${page.name}`)
    recordJob(`playground:${id}`, `Add page · ${page.name}`, { text: done.local ? 'Synthetic sample data is loaded: the page is kept in this browser tab only, not saved to Git.' : `Saved to your own file ${path}; only you see it.` })
    return id
  }
  return { pages, store, menu, create, reason, path, has: (id: string) => pages.some((page) => page.id === id), waiting: mine.length, error: state.error, loaded: state.loaded }
}
export type PlaygroundStore = ReturnType<typeof usePlayground>
