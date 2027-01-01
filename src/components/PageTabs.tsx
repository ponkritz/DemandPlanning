import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BlockDialog } from './DashboardBlocks'
import { EmptyState, Modal, Notice, Panel, RequiredLegend, RequiredMark, WriteBlocked } from './ui'
import { recordJob } from '../backgroundJobs'
import { blankBlock, blockTypeLabel, dashId, dataSources, emptyDashboard, narrowRows, pageSource, parseDashboard, upsertBlock, type Dashboard, type DashboardBlock, type Dataset } from '../dashboardPages'
import { hoursFor, hoursLinesCached } from '../dashboardHours'
import { periodMonths } from '../dashboard'
import { utcToday } from '../businessTime'
import { outcomeText } from '../gitSaveQueue'
import { defaultIcon, isDashboard, kindLabel, kindOf, placementOf, type PageKind } from '../menuLayout'
import { chartPage, type OnDemandPage as PageFile } from '../onDemand'
import { ownedMenu } from '../ownedMenu'
import { addPageTab, addTabReason, maxPageTabName, movePageTab, removePageTab, renamePageTab, freeTabPageName, tabNameProblem, tabPageName, tabsListProblem, tabsReason, type InsightTarget, type PageTab, type TabsHost } from '../pageTabs'
import { changeOtherDashboard } from '../useDashboardPage'
import { createPage } from '../useMenuLayout'
import { usePageTypeChoice } from '../usePageTypeChoice'
import type { CustomTabsEnv } from '../useToolValidations'

// PGB-33…PGB-38: the tabs and insights of an existing added page, for the page components (OnDemandPage, QueryTablePage,
// CustomDashboardPage). usePageTabs gives the page its ⋯ items (＋ Add insights…, ＋ Add tab…, Tabs…), wraps its main
// content in SectionTabs when it has tabs (UI-STANDARDS §7: the main tab named after the page, then its own tabs, the
// choice remembered per page in this browser), the notice of tabs an older app version dropped (PGB-38) and the pop-ups.
// Each tab is its page shown embedded (as Tool Validations' tabs, TVL-15), with the host's rights (ownedMenu): whoever may
// change the host page sets up and builds its tabs. A tab page itself, and an embedded page, have none of this.
// PGB-41: the host is a TabsHost — an added page (pageHost, its list in its page file) or a built-in page such as Team
// Capacity (useBuiltinPageTabs, its list in builtin-page-tabs.json); the pop-ups and the tabs are the same for both.

const OnDemandPage = lazy(() => import('../pages/OnDemandPage').then((module) => ({ default: module.OnDemandPage })))
const CustomDashboardPage = lazy(() => import('../pages/CustomDashboardPage').then((module) => ({ default: module.CustomDashboardPage })))
const QueryTablePage = lazy(() => import('../pages/QueryTablePage').then((module) => ({ default: module.QueryTablePage })))
const noop = () => undefined
const mainKey = '@main'
const message = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)

// An added page as the host of its tabs: the list in its page file, its place and co-owners in the menu layout.
export function pageHost(env: CustomTabsEnv, page: PageFile): TabsHost {
  const placement = placementOf(env.menu.layout, page.id)
  return {
    id: page.id, name: page.name, tabs: page.tabs ?? [], group: placement.group, owners: placement.owners, loaded: true,
    reason: tabsReason(env.viewer, env.menu.layout, env.git, page), owns: !tabsReason(env.viewer, env.menu.layout, { connected: true, readOnly: false, isSample: false }, page),
    where: env.onDemand.filePath(page.id),
    saveTabs: (change, message) => env.onDemand.update(page.id, (base) => ({ ...base, tabs: change(base.tabs ?? []) }), message),
  }
}

// PGB-35: a tab — its page as its type shows it anywhere, embedded; the viewer who may change the host page counts as a
// co-owner of the tab's page (sets it up, edits its rows, builds its blocks).
export function TabView({ env, tools, host, tab }: { env: CustomTabsEnv; tools: Dataset[]; host: TabsHost; tab: PageTab }) {
  const page = env.onDemand.pages.find((entry) => entry.id === tab.id)
  if (!page) return <Panel><EmptyState title={env.onDemand.loaded ? `The page of the tab ${tab.name} is not in Git (it was deleted).` : `Reading ${tab.name} from Git…`} detail={env.onDemand.loaded ? `Remove the tab with ⋯ → Tabs… on ${host.name}.` : undefined} /></Panel>
  const layout = env.menu.layout
  const kind = kindOf(layout, tab.id)
  const menu = host.owns ? ownedMenu(env.menu, tab.id, env.viewer.email.trim().toLowerCase(), kind) : env.menu
  return <Suspense fallback={<Panel><EmptyState title={`Opening ${tab.name}…`} /></Panel>}>
    {kind === 'dashboard'
      ? <CustomDashboardPage key={tab.id} embedded git={env.git} store={env.onDemand} pageId={tab.id} menu={menu} viewer={env.viewer} views={env.views} onOpen={noop} onAddPage={noop} hours={env.hours} publisherName={env.publisherName} tools={tools} azure={env.azure} />
      : page.source ? <QueryTablePage key={tab.id} embedded git={env.git} store={env.onDemand} pageId={tab.id} onOpen={noop} onAddPage={noop} kind={kind} menu={menu} viewer={env.viewer} views={env.views} azure={env.azure} />
      : <OnDemandPage key={tab.id} embedded git={env.git} store={env.onDemand} pageId={tab.id} me={env.me} onOpen={noop} onAddPage={noop} kind={kind} menu={menu} viewer={env.viewer} views={env.views} dataMode={env.dataMode} publisherName={env.publisherName} />}
  </Suspense>
}

// A tab's page: created hidden in the host's group with the host's co-owners, naming its host (PGB-34).
async function createTabPage(env: CustomTabsEnv, host: TabsHost, name: string, kind: PageKind, source?: PageFile['source']) {
  const id = await createPage(env.onDemand, env.menu, { kind, name: freeTabPageName(host.name, name, env.onDemand.pages.map((page) => page.name)), description: '', icon: defaultIcon, group: host.group, newGroup: null, owners: host.owners, hidden: true, tabOf: host.id, ...(source ? { source } : {}) })
  const saved = await host.saveTabs((tabs) => addPageTab(tabs, { id, name }), `Pages & menu: add the tab ${name} (${kindLabel(kind)}, page ${id}) to ${host.name}`)
  recordJob(`pages:${host.id}`, `Add tab · ${host.name} · ${name}`, { text: `${outcomeText(saved)} ${host.where}; the tab's page ${env.onDemand.filePath(id)} (hidden from the menu).` })
  return id
}

// PGB-34: ＋ Add tab… — the tab's name and what it holds: the Page type tick boxes of ＋ Add page (PGB-22).
export function AddTabDialog({ env, host, onClose }: { env: CustomTabsEnv; host: TabsHost; onClose: (added?: string) => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const open = useRef(true)
  useEffect(() => () => { open.current = false }, [])
  const tabs = host.tabs
  const why = host.reason || addTabReason(tabs)
  const choice = usePageTypeChoice({ connections: env.azure?.queryConnections ?? [], servers: env.azure?.servers ?? [], profiles: env.azure?.profiles ?? [], viewingAs: env.azure?.viewingAs }, () => setError(''), true)
  const typeReason = typeof choice.result === 'string' ? choice.result : ''
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const chosen = choice.result
    if (typeof chosen === 'string') { setError(chosen); return }
    const problem = tabNameProblem(tabs, name, host.name)
    if (problem) { setError(problem); return }
    if (why || busy) return
    const clean = name.trim().replace(/\s+/g, ' ')
    setBusy(true); setError('')
    try { const id = await createTabPage(env, host, clean, choice.kind, chosen.source); if (open.current) onClose(id) }
    catch (failure) { if (open.current) setError(message(failure)) }
    finally { if (open.current) setBusy(false) }
  }
  return <Modal eyebrow={`PAGES & MENU · ${host.name.toUpperCase()}`} title="Add a tab" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form">
      <RequiredLegend />
      <label><span className="field-label">Tab name<RequiredMark /></span><input aria-label="Tab name" autoFocus required maxLength={maxPageTabName} value={name} onChange={(event) => { setName(event.target.value); setError('') }} /><small>Shown on the tab, after “{host.name}”; up to {maxPageTabName} characters, unique on this page.</small></label>
      {choice.field}
      <small className="muted">The tab is a page of its own, hidden from the menu, with the co-owners of {host.name}. Whoever may change {host.name} sets it up; everyone else reads it.</small>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{why ? <WriteBlocked reason={why} /> : typeReason && !error && <span className="muted">{typeReason}</span>}<button type="button" className="ghost" disabled={busy} onClick={() => onClose()}>Cancel</button><button className="primary" disabled={busy || Boolean(why) || Boolean(typeReason)}>{busy ? 'Saving to Git…' : 'Add tab'}</button></div>
    </form>
  </Modal>
}

// PGB-35: Tabs… — rename, reorder (↑ ↓) and remove the page's tabs, saved together. A removed tab's page is kept in Git,
// hidden (no longer naming the host); a Tool Owner deletes it in Admin → Pages & reports → Menu groups & pages.
export function TabsDialog({ env, host, onClose }: { env: CustomTabsEnv; host: TabsHost; onClose: () => void }) {
  const [draft, setDraft] = useState<PageTab[]>(host.tabs)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const why = host.reason
  const before = host.tabs
  const removed = before.filter((tab) => !draft.some((entry) => entry.id === tab.id))
  // The pages of removed tabs that still name this page as theirs (their save failed): the next save tries them again.
  const [left, setLeft] = useState<PageTab[]>([])
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const problem = tabsListProblem(draft, host.name)
    if (problem) { setError(problem); return }
    if (why || busy) return
    setBusy(true); setError('')
    try {
      const next = draft.map((tab) => ({ id: tab.id, name: tab.name.trim().replace(/\s+/g, ' ') }))
      const saved = await host.saveTabs((base) => {
        // Applied to the list as in Git: renames and order of the draft, removals; a tab someone else added stays, last.
        let tabs = base.filter((tab) => !removed.some((entry) => entry.id === tab.id))
        for (const tab of next) tabs = tabs.some((entry) => entry.id === tab.id) ? renamePageTab(tabs, tab.id, tab.name) : tabs
        const order = next.map((tab) => tab.id)
        return [...order.flatMap((id) => tabs.filter((tab) => tab.id === id)), ...tabs.filter((tab) => !order.includes(tab.id))]
      }, `Pages & menu: the tabs of ${host.name}${removed.length ? ` (remove ${removed.map((tab) => tab.name).join(', ')})` : ''}`)
      recordJob(`pages:${host.id}`, `Tabs · ${host.name}`, { text: `${outcomeText(saved)} ${host.where}${removed.length ? `; removed ${removed.map((tab) => tab.name).join(', ')} — ${removed.length === 1 ? 'its page is' : 'their pages are'} kept in Git, hidden` : ''}.` })
      const failed: PageTab[] = []
      let why = ''
      for (const tab of [...left, ...removed]) {
        if (!env.onDemand.pages.some((entry) => entry.id === tab.id)) continue
        try { await env.onDemand.update(tab.id, (base) => { const out = { ...base }; delete out.tabOf; return out }, `Pages & menu: ${tabPageName(host.name, tab.name)} is no longer a tab of ${host.name} (kept, hidden)`) }
        catch (failure) { failed.push(tab); why = message(failure) }
      }
      setLeft(failed)
      if (failed.length) { setError(`The tabs of ${host.name} are saved. Not saved: the page${failed.length === 1 ? '' : 's'} of ${failed.map((tab) => `“${tab.name}”`).join(', ')} still ${failed.length === 1 ? 'names' : 'name'} ${host.name} as ${failed.length === 1 ? 'its' : 'their'} page (${why}). Save again to finish.`); setBusy(false); return }
      onClose()
    } catch (failure) { setError(message(failure)); setBusy(false) }
  }
  const at = (id: string) => draft.findIndex((tab) => tab.id === id)
  return <Modal eyebrow={`PAGES & MENU · ${host.name.toUpperCase()}`} title={`Tabs of ${host.name}`} onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form" noValidate>
      {draft.length > 0 && <RequiredLegend />}
      <fieldset className="od-filters"><legend>Tabs{draft.length > 0 && <RequiredMark />}</legend>
        <small>The first tab is always {host.name} itself. A removed tab's page is kept, hidden from the menu.</small>
        {draft.map((tab, index) => <div key={tab.id} className="od-filter-head">
          <input aria-label={`Name of the tab ${index + 1}`} required maxLength={maxPageTabName} value={tab.name} onChange={(event) => { setDraft(draft.map((entry) => entry.id === tab.id ? { ...entry, name: event.target.value } : entry)); setError('') }} />
          <button type="button" className="text-button" aria-label={`Move ${tab.name || `tab ${index + 1}`} up`} disabled={index === 0} onClick={() => setDraft(movePageTab(draft, tab.id, -1))}>↑</button>
          <button type="button" className="text-button" aria-label={`Move ${tab.name || `tab ${index + 1}`} down`} disabled={at(tab.id) === draft.length - 1} onClick={() => setDraft(movePageTab(draft, tab.id, 1))}>↓</button>
          <button type="button" className="text-button danger-text" aria-label={`Remove the tab ${tab.name || index + 1}`} onClick={() => setDraft(removePageTab(draft, tab.id))}>✕</button>
        </div>)}
        {!draft.length && <small className="muted">No tabs left: the page shows its own content only.</small>}
      </fieldset>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{why && <WriteBlocked reason={why} />}<button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy || Boolean(why)}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}

// PGB-36: ＋ Add insights… — first the page the insights go to (the pages the viewer may change; the page shown first
// when it is one of them), then the dashboard block editor (DSH-05) over the data sources of the dashboards (the table
// pages, the Time Writing hours, Tool Validations' lists), the chosen page's own rows first. The block is saved to the
// page's dashboard: a Dashboard page's own, else the page's first Dashboard tab — made, named "Insights", with this first
// block (PGB-34). The page then opens on that tab.
export function AddInsightsDialog({ env, tools, targets, current, onClose }: { env: CustomTabsEnv; tools: Dataset[]; targets: InsightTarget[]; current: string; onClose: (target?: string, tab?: string) => void }) {
  // The tab page added for this block: a second try after a failed save uses it again.
  const made = useRef('')
  const [targetId, setTargetId] = useState(() => targets.some((entry) => entry.id === current) ? current : targets[0]?.id ?? '')
  const [step, setStep] = useState<{ dashboard: Dashboard } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const target = targets.find((entry) => entry.id === targetId)
  const store = env.onDemand, layout = env.menu.layout
  const visibleStored = (id: string) => { const found = store.stored(id); return found ? chartPage(found) : null }
  const year = Number(utcToday().slice(0, 4))
  const hours = env.hours
  const hoursDataset = hours?.settings ? hoursFor(hours.allowed, hours.allowed ? hoursLinesCached(hours.items, periodMonths({ years: [], quarters: [], months: [] }, year), utcToday(), hours.settings) : []) : null
  const datasets = [...dataSources(store.pages, visibleStored, (id) => isDashboard(layout, id), target?.dashboard ?? ''), ...(hoursDataset ? [hoursDataset] : []), ...tools]
  const next = async () => {
    if (!target) { setError('Choose a page.'); return }
    if (busy) return
    setBusy(true); setError('')
    try {
      const read = target.dashboard ? await env.git.readDashboard(target.dashboard) : { text: null }
      setStep({ dashboard: read.text == null ? emptyDashboard(target.dashboard || target.id) : parseDashboard(read.text, target.dashboard).dashboard })
    } catch (failure) { setError(message(failure)) }
    finally { setBusy(false) }
  }
  if (step && target) {
    const own = datasets.find((entry) => entry.key === pageSource(target.id) && !entry.problem)
    const first = own ?? datasets.find((entry) => !entry.problem)
    if (!first) return <Modal eyebrow="PAGES & MENU · INSIGHTS" title="Add insights" onClose={() => onClose()}><EmptyState title="There is no data source yet." detail="Add a table page with rows first." /><div className="modal-actions"><button type="button" className="ghost" onClick={() => onClose()}>Cancel</button></div></Modal>
    const where = target.kind === 'dashboard' ? `the dashboard ${target.name}` : `the tab “${target.tab}” of ${target.name}${target.newTab ? ' (added with this block)' : ''}`
    return <BlockDialog datasets={datasets} dashboard={step.dashboard} block={blankBlock(first, dashId('b'))} isNew preview={(dataset: Dataset, block: DashboardBlock) => dataset.problem ? null : narrowRows(dataset, block, null)}
      saveNote={`Added to ${where}, saved to Git for everyone at once.`} onCancel={() => onClose()}
      onSave={async (block, colors) => {
        let dashboardId = target.dashboard
        const host = store.pages.find((entry) => entry.id === target.id)
        if (target.newTab) { if (!host) throw new Error(`${target.name} is no longer there.`); dashboardId = made.current || await createTabPage(env, pageHost(env, host), target.tab, 'dashboard'); made.current = dashboardId }
        let saved: Awaited<ReturnType<typeof changeOtherDashboard>>
        try { saved = await changeOtherDashboard(env.git, dashboardId, (dashboard) => { const out = upsertBlock(dashboard, block); if (colors) out.colors = colors; else delete out.colors; return out }, `Dashboard ${target.kind === 'dashboard' ? target.name : tabPageName(target.name, target.tab)}: add the ${blockTypeLabel(block.type)} ${block.title}`) }
        catch (failure) { throw target.newTab ? new Error(`The tab “${target.tab}” is added to ${target.name}, but ${block.title} is not saved in it yet: ${message(failure)} Save again to add it.`) : failure }
        recordJob(`dashboard:${dashboardId}`, `Add insights · ${target.name}`, { text: `${block.title} added to ${where}. ${outcomeText(saved)} ${env.git.dashboardPathOf(dashboardId)}` })
        onClose(target.id, target.kind === 'dashboard' ? mainKey : dashboardId)
      }} />
  }
  const note = !target ? '' : target.kind === 'dashboard' ? `A block of the dashboard ${target.name}.` : target.newTab ? `${target.name} gets a tab “${target.tab}” (an On-Demand Dashboard) with this first block.` : `A block of the tab “${target.tab}” of ${target.name}.`
  return <Modal eyebrow="PAGES & MENU · INSIGHTS" title="Add insights" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void next() }} className="pgb-form">
      <RequiredLegend />
      <label><span className="field-label">Add to page<RequiredMark /></span><select aria-label="Add to page" required value={targetId} onChange={(event) => { setTargetId(event.target.value); setError('') }}>
        {targets.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} ({kindLabel(entry.kind)})</option>)}
      </select><small>The added pages you may change.</small></label>
      {note && <small className="muted" role="status">{note} Next you choose the KPI tile, chart, table or narrative and its data — any table page, the Time Writing hours or the Tool Validations lists.</small>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={() => onClose()}>Cancel</button><button className="primary" disabled={busy || !target}>{busy ? 'Reading the page…' : 'Add insights…'}</button></div>
    </form>
  </Modal>
}
