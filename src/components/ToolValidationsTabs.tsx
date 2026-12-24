import { lazy, Suspense, useState, type FormEvent } from 'react'
import { recordJob } from '../backgroundJobs'
import { outcomeText } from '../gitSaveQueue'
import { defaultIcon, deleteReason, gitReasonOf, isHidden, kindLabel as pageKindLabel, kindOf, onDemandGroup, removePlacement, serializeMenuLayout, setHidden, withListOwners, type PageKind } from '../menuLayout'
import { renamePage } from '../onDemand'
import { createPage } from '../useMenuLayout'
import { usePageNameClash } from '../usePageNames'
import { toolValidationsFile, addTab, addTabReason, hiddenPageChoices, listReason, tabOwnerCounts, tabOwnersBehind, maxCustomTabs, maxTabName, moveTab, removeTab, renameTab, tabNameProblem, type CustomTab } from '../toolValidations'
import { ownedMenu } from '../ownedMenu'
import type { CustomTabsEnv, ToolValidationsEnv } from '../useToolValidations'
import { PageNameField } from './PageDialogs'
import { usePageTypeChoice } from '../usePageTypeChoice'
import { EmptyState, Modal, Notice, Panel, RequiredLegend, WriteBlocked } from './ui'
import type { Dialog } from './ToolValidationsSetup'
import { Missing, savedFile, writeTabOwners } from './ToolValidationsShared'

// TVL-15…TVL-17: the owners' own tabs on Tool Validations — add, rename, remove, and the page shown in one.

// ---- TVL-15…TVL-17: the owners' tabs — each an On-Demand page (Table, Table + Insights or On-Demand Dashboard) that
// lives only as a tab of this page: saved in Git as every On-Demand page (on-demand/<page-id>.json, a dashboard's blocks
// in dashboards/<page-id>.json), placed hidden in the menu layout (not in the menu, on Home or in search), and listed with
// its name and order in tool-validations.json (`tabs`). Set up on Setup → Tabs by the Tool Owner and the list's
// co-owners (TVL-11); everyone else reads them. ----
// Why the viewer cannot add, rename, reorder or remove a tab ('' when they can): the list's rights (TVL-11), and the
// pages and the menu layout read from Git (a tab is a page and its hidden place in the menu).
export function tabsReason(env: ToolValidationsEnv) {
  const pages = env.pages
  if (env.store.reason) return env.store.reason
  if (!pages) return 'The pages are not available here.'
  const git = gitReasonOf(pages.git)
  if (git) return git
  if (pages.menu.error) return `menu-layout.json could not be read from Git, so no tab can be added or removed: ${pages.menu.error}`
  if (!pages.menu.loaded || !pages.onDemand.loaded) return 'The pages are still being read from Git.'
  return ''
}
const ownerCountText = ({ fromList, byHand }: { fromList: number; byHand: number }) => `${fromList} from the list · ${byHand} added by hand`
export function TabsPanel({ env, why: listWhy, open }: { env: ToolValidationsEnv; why: string; open: (dialog: Dialog) => void }) {
  const file = env.store.shown
  const why = listWhy || tabsReason(env)
  const full = addTabReason(file)
  const [moving, setMoving] = useState(false)
  const move = (tab: CustomTab, by: -1 | 1) => {
    setMoving(true)
    void env.store.save(moveTab(env.store.file, tab.pageId, by), `Tool Validations: move the tab ${tab.name} ${by < 0 ? 'left' : 'right'}`, `Tool Validations · move the tab ${tab.name}`).catch(() => undefined).finally(() => setMoving(false))
  }
  const pageOf = (tab: CustomTab) => env.pages?.onDemand.pages.find((page) => page.id === tab.pageId)
  const layout = env.pages?.menu.layout
  // TVL-24: the hidden pages that can be made a tab again.
  const choices = env.pages && layout ? hiddenPageChoices(env.pages.onDemand.pages, layout, file) : []
  const noChoice = choices.length ? '' : 'No hidden On-Demand page that is not a tab yet: a page becomes one when its tab is removed with “Kept in Git, hidden”, or when it is hidden in Admin → Pages & reports → Menu groups & pages.'
  // TVL-25: the tab pages whose co-owners are not in line with the list's (a save that failed, or an older app version).
  const behind = layout && env.pages?.menu.loaded && env.store.loaded ? tabOwnersBehind(layout, file) : []
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState('')
  const sync = () => {
    if (!env.pages) return
    setSyncing(true); setSyncError('')
    void writeTabOwners(env.pages, env.store.file).catch((failure) => setSyncError(failure instanceof Error ? failure.message : String(failure))).finally(() => setSyncing(false))
  }
  return <Panel title="Tabs" info={<ul><li>The tabs the Tool Owner and the list's co-owners add to this page, between the source tabs and Setup: a <strong>Table</strong>, a <strong>Table + Insights</strong> or an <strong>On-Demand Dashboard</strong> — each an On-Demand page kept in Git like every other, set up and edited as that page type is, but shown only here (not in the menu, on Home or in search).</li><li>A dashboard tab can read the <strong>Tool Validations master list</strong> and <strong>expiry list</strong> as data sources, besides the table pages.</li><li><strong>＋ Add existing page as tab…</strong> makes a hidden On-Demand page a tab again — a page kept hidden when its tab was removed, or left behind when an older app version dropped the tabs.</li><li>The list's <strong>co-owners</strong> (Team settings) are written as <strong>co-owners of each tab's page</strong> in menu-layout.json, so they hold the page's rights also when it is opened from Admin → Pages & reports → Menu groups & pages; co-owners added to a page by hand stay, and only the co-owners the list wrote are taken off again when they leave the list or the tab is removed.</li><li><strong>←</strong> <strong>→</strong> move a tab; <strong>Rename…</strong> renames the tab and its page; <strong>Remove…</strong> asks first: the page is kept in Git, hidden — or, by a Tool Owner, deleted with its data.</li></ul>}
    action={<div className="button-row nowrap">
      <button type="button" className="ghost" disabled={Boolean(why || full)} title={why || full || 'Add a tab of your own: a Table, Table + Insights or On-Demand Dashboard page'} onClick={() => open({ kind: 'add-tab' })}>＋ Add tab…</button>
      <button type="button" className="ghost" disabled={Boolean(why || full || noChoice)} title={why || full || noChoice || 'Make a hidden On-Demand page a tab of this page again'} onClick={() => open({ kind: 'add-existing-tab' })}>＋ Add existing page as tab…</button>
    </div>}>
    <WriteBlocked reason={why} />
    {behind.length > 0 && <Notice tone="warning">The co-owners of the list are not yet written to the page{behind.length === 1 ? '' : 's'} of {behind.map((tab) => tab.name).join(', ')}: {behind.length === 1 ? 'its' : 'their'} co-owners in Admin → Pages & reports → Menu groups & pages differ from the list's.{' '}<button type="button" className="ghost" disabled={Boolean(why) || syncing} title={why || 'Write the co-owners of the list to the tab pages (menu-layout.json)'} onClick={sync}>{syncing ? 'Saving to Git…' : 'Write the co-owners to the tab pages'}</button></Notice>}
    {syncError && <Notice tone="error">{syncError}</Notice>}
    {file.tabs.length ? <div className="azure-table tool-tabs"><table><thead><tr><th>Tab</th><th>Page type</th><th>Page in Git</th><th>Page co-owners</th><th>Actions</th></tr></thead><tbody>
      {file.tabs.map((tab, index) => { const page = pageOf(tab); return <tr key={tab.pageId}>
        <td><strong>{tab.name}</strong></td>
        <td><small className="plain">{pageKindLabel(layout?.pages[tab.pageId] ? kindOf(layout, tab.pageId) : tab.kind)}</small></td>
        <td><small className="plain">{page ? `${env.pages?.onDemand.filePath(tab.pageId) ?? ''}${page.rows.length ? ` · ${page.rows.length} row${page.rows.length === 1 ? '' : 's'}` : ''}` : env.pages?.onDemand.loaded ? 'Not in Git (deleted)' : '—'}</small></td>
        <td><small className="plain">{layout?.pages[tab.pageId] ? ownerCountText(tabOwnerCounts(layout, tab.pageId)) : '—'}</small></td>
        <td><div className="button-row nowrap">
          <button type="button" className="ghost" aria-label={`Move ${tab.name} left`} disabled={Boolean(why) || moving || index === 0} title={why || (index === 0 ? 'Already the first of the added tabs' : `Move ${tab.name} one tab to the left`)} onClick={() => move(tab, -1)}>←</button>
          <button type="button" className="ghost" aria-label={`Move ${tab.name} right`} disabled={Boolean(why) || moving || index === file.tabs.length - 1} title={why || (index === file.tabs.length - 1 ? 'Already the last of the added tabs' : `Move ${tab.name} one tab to the right`)} onClick={() => move(tab, 1)}>→</button>
          <button type="button" className="ghost" disabled={Boolean(why)} title={why || `Rename the tab ${tab.name}`} onClick={() => open({ kind: 'rename-tab', tab })}>Rename…</button>
          <button type="button" className="text-button danger-text" disabled={Boolean(why)} title={why || `Remove the tab ${tab.name}`} onClick={() => open({ kind: 'remove-tab', tab })}>Remove…</button>
        </div></td>
      </tr> })}
    </tbody></table></div> : <EmptyState title="No tabs added yet." detail={why ? undefined : `＋ Add tab… adds a Table, a Table + Insights or an On-Demand Dashboard as a tab of this page (at most ${maxCustomTabs}).`} />}
  </Panel>
}
// PGB-22: the same Page type tick boxes as Add page (and, with Table (Query), its query picker, PGB-23).
export function AddTabDialog({ env, pages, onClose }: { env: ToolValidationsEnv; pages: CustomTabsEnv; onClose: () => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const clash = usePageNameClash(name)
  const why = tabsReason(env) || addTabReason(env.store.file)
  const choice = usePageTypeChoice({ connections: pages.azure?.queryConnections ?? [], servers: pages.azure?.servers ?? [], profiles: pages.azure?.profiles ?? [], viewingAs: pages.azure?.viewingAs }, () => setError(''), true)
  const kind: PageKind = choice.kind
  const typeReason = typeof choice.result === 'string' ? choice.result : ''
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const chosen = choice.result
    if (typeof chosen === 'string') { setError(chosen); return }
    const problem = tabNameProblem(env.store.file, name)
    if (problem) { setError(problem); return }
    if (clash) return
    const clean = name.replace(/\s+/g, ' ').trim()
    setBusy(true); setError('')
    try {
      // The page file, then its hidden place in the menu (createPage, PGB-05), then the tab in tool-validations.json.
      // TVL-25: the list's co-owners are the page's co-owners from the start (remembered as written from the list).
      const listOwners = env.store.file.owners
      const id = await createPage(pages.onDemand, pages.menu, { kind, name: clean, description, icon: defaultIcon, group: onDemandGroup, newGroup: null, owners: listOwners, ownersFromList: listOwners, hidden: true, ...(chosen.source ? { source: chosen.source } : {}) })
      await env.store.save(addTab(env.store.file, { pageId: id, name: clean, kind }), `Tool Validations: add the tab ${clean} (${pageKindLabel(kind)}, page ${id})`, `Tool Validations · add the tab ${clean}`)
      onClose()
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal title="Add a tab" eyebrow="TOOL VALIDATIONS · TABS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form">
      <RequiredLegend />
      {choice.field}
      <PageNameField value={name} clash={clash} onChange={(value) => { setName(value); setError('') }} />
      <small className="muted">The name of the tab and of its page, up to {maxTabName} characters.</small>
      <label>Description<input maxLength={300} value={description} onChange={(event) => setDescription(event.target.value)} /><small>Shown at the top of the tab.</small></label>
      <small className="muted">The page is created in Git at once (on-demand/page-id.json{kind === 'dashboard' ? '; its blocks in dashboards/page-id.json when the first one is added' : ''}), placed hidden in menu-layout.json — not in the menu, on Home or in search — and added to {toolValidationsFile} as the last of the added tabs, before Setup. The Tool Owner and the list's co-owners set it up and edit it — the co-owners are written as the page's co-owners; everyone else reads it.</small>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{why && <WriteBlocked reason={why} />}{!why && typeReason && !error && <span className="muted">{typeReason}</span>}<button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy || Boolean(clash) || Boolean(why) || Boolean(typeReason)}>{busy ? 'Saving to Git…' : 'Add tab'}</button></div>
    </form>
  </Modal>
}
// TVL-24: a hidden On-Demand page made a tab again — chosen from the hidden pages that are not a tab yet, named as the
// tab (the page renamed with it when the name is changed), added as the last of the owners' tabs; the page stays hidden
// and gets the list's co-owners (TVL-25). The same rights as ＋ Add tab… (TVL-17).
export function AddExistingTabDialog({ env, pages, onClose }: { env: ToolValidationsEnv; pages: CustomTabsEnv; onClose: () => void }) {
  const choices = hiddenPageChoices(pages.onDemand.pages, pages.menu.layout, env.store.file)
  const [pageId, setPageId] = useState(choices[0]?.id ?? '')
  const chosen = choices.find((choice) => choice.id === pageId)
  const [name, setName] = useState(chosen?.name.slice(0, maxTabName) ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const clash = usePageNameClash(name, chosen ? `ondemand:${chosen.id}` : undefined)
  const why = tabsReason(env) || addTabReason(env.store.file) || (choices.length ? '' : 'No hidden On-Demand page that is not a tab yet.')
  const pick = (id: string) => { setPageId(id); setName(choices.find((choice) => choice.id === id)?.name.slice(0, maxTabName) ?? ''); setError('') }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!chosen) { setError('Choose a page.'); return }
    const problem = tabNameProblem(env.store.file, name)
    if (problem) { setError(problem); return }
    if (clash) return
    const clean = name.replace(/\s+/g, ' ').trim()
    setBusy(true); setError('')
    try {
      const next = addTab(env.store.file, { pageId: chosen.id, name: clean, kind: chosen.kind })
      const saved = await env.store.save(next, `Tool Validations: add the existing page ${chosen.name} as the tab ${clean} (${pageKindLabel(chosen.kind)}, page ${chosen.id})`, `Tool Validations · add the tab ${clean}`)
      const stored = pages.onDemand.stored(chosen.id)
      if (stored && stored.name !== clean) { const renamed = await pages.onDemand.save(renamePage(stored, clean, stored.description), `Pages & menu: rename ${stored.name} to ${clean} (a tab of Tool Validations)`); recordJob(`pages:${chosen.id}`, `Rename page · ${stored.name}`, { text: `${outcomeText(renamed)} ${pages.onDemand.filePath(chosen.id)}` }) }
      await writeTabOwners(pages, savedFile(saved, next), [chosen.id])
      onClose()
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal title="Add an existing page as a tab" eyebrow="TOOL VALIDATIONS · TABS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form">
      <RequiredLegend />
      <label>Page<select aria-label="Page" value={pageId} onChange={(event) => pick(event.target.value)} disabled={!choices.length}>
        {!choices.length && <option value="">— No hidden page —</option>}
        {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.name} ({pageKindLabel(choice.kind)}{choice.kind === 'dashboard' ? '' : `, ${choice.rows} row${choice.rows === 1 ? '' : 's'}`})</option>)}
      </select><small>The On-Demand pages that are hidden from the menu and not a tab of this page — for example one kept hidden when its tab was removed, or left behind when an older app version dropped the tabs.</small></label>
      <PageNameField value={name} clash={clash} onChange={(value) => { setName(value); setError('') }} />
      <small className="muted">The name of the tab and of its page, up to {maxTabName} characters; a changed name renames the page too.</small>
      <small className="muted">The page keeps its data and stays hidden from the menu; it is added to {toolValidationsFile} as the last of the added tabs, before Setup, and the list's co-owners are written as its co-owners (those added by hand stay).</small>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{why && <WriteBlocked reason={why} />}<button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy || Boolean(clash) || Boolean(why)}>{busy ? 'Saving to Git…' : 'Add tab'}</button></div>
    </form>
  </Modal>
}
export function RenameTabDialog({ env, pages, tab, onClose }: { env: ToolValidationsEnv; pages: CustomTabsEnv; tab: CustomTab; onClose: () => void }) {
  const [name, setName] = useState(tab.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const clash = usePageNameClash(name, `ondemand:${tab.pageId}`)
  const why = tabsReason(env)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const problem = tabNameProblem(env.store.file, name, tab.pageId)
    if (problem) { setError(problem); return }
    if (clash) return
    const clean = name.replace(/\s+/g, ' ').trim()
    setBusy(true); setError('')
    try {
      await env.store.save(renameTab(env.store.file, tab.pageId, clean), `Tool Validations: rename the tab ${tab.name} to ${clean}`, `Tool Validations · rename the tab ${tab.name}`)
      // The page keeps the tab's name (its title on the tab, its name as a data source of the dashboards).
      const stored = pages.onDemand.stored(tab.pageId)
      if (stored && stored.name !== clean) { const saved = await pages.onDemand.save(renamePage(stored, clean, stored.description), `Pages & menu: rename ${stored.name} to ${clean} (a tab of Tool Validations)`); recordJob(`pages:${tab.pageId}`, `Rename page · ${stored.name}`, { text: `${outcomeText(saved)} ${pages.onDemand.filePath(tab.pageId)}` }) }
      onClose()
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal title={`Rename the tab ${tab.name}`} eyebrow="TOOL VALIDATIONS · TABS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => void submit(event)} className="pgb-form">
      <RequiredLegend />
      <PageNameField value={name} clash={clash} onChange={(value) => { setName(value); setError('') }} />
      <small className="muted">The tab and its page are renamed for everyone (saved to Git).</small>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{why && <WriteBlocked reason={why} />}<button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy || Boolean(clash) || Boolean(why)}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}
// Remove asks first and says what happens to the page: kept in Git, hidden (anyone who may change the list), or deleted
// with its data (the Tool Owner only, PGB-20).
export function RemoveTabDialog({ env, pages, tab, onClose }: { env: ToolValidationsEnv; pages: CustomTabsEnv; tab: CustomTab; onClose: () => void }) {
  const [remove, setRemove] = useState<'keep' | 'delete'>('keep')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const why = tabsReason(env)
  const deleting = deleteReason(pages.viewer)
  const page = pages.onDemand.stored(tab.pageId)
  const path = pages.onDemand.filePath(tab.pageId), blocks = pages.git.dashboardPathOf(tab.pageId)
  const layout = pages.menu.layout
  const dashboard = (layout.pages[tab.pageId] ? kindOf(layout, tab.pageId) : tab.kind) === 'dashboard'
  const rows = page?.rows.length ?? 0
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      await env.store.save(removeTab(env.store.file, tab.pageId), `Tool Validations: remove the tab ${tab.name}${remove === 'delete' ? ' and delete its page' : ' (its page kept, hidden)'}`, `Tool Validations · remove the tab ${tab.name}`)
      const ids = pages.onDemand.pages.map((entry) => entry.id)
      if (remove === 'delete' && !deleting) {
        if (page) await pages.onDemand.remove(tab.pageId, `Pages & menu: delete the page ${tab.name} (a tab of Tool Validations)`)
        const removed = dashboard ? await pages.git.removeDashboard(tab.pageId, `Pages & menu: remove the dashboard ${tab.name} (a tab of Tool Validations)`) : false
        if (pages.menu.layout.pages[tab.pageId]) await pages.menu.save(removePlacement(pages.menu.layout, tab.pageId), `Pages & menu: remove the page ${tab.name}`)
        recordJob(`pages:${tab.pageId}`, `Delete page · ${tab.name}`, { text: `Deleted ${path}${removed ? ` and ${blocks}` : ''}; its history stays in GitHub.` })
      } else if (page) {
        // Kept, hidden; TVL-25: the co-owners the list wrote to the page are taken off (those added by hand stay).
        const hidden = isHidden(pages.menu.layout, tab.pageId) ? pages.menu.layout : setHidden(pages.menu.layout, tab.pageId, true, ids)
        const next = withListOwners(hidden, tab.pageId, [])
        if (serializeMenuLayout(next) !== serializeMenuLayout(pages.menu.layout)) await pages.menu.save(next, `Pages & menu: hide the page ${tab.name} (its tab removed from Tool Validations; the list's co-owners taken off it)`)
      }
      onClose()
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal title={`Remove the tab ${tab.name}`} eyebrow="TOOL VALIDATIONS · TABS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => void submit(event)}>
      <p>Remove the tab <strong>{tab.name}</strong> from Tool Validations for everyone? Its page — {dashboard ? 'an On-Demand Dashboard' : `${rows} row${rows === 1 ? '' : 's'}`} — is:</p>
      <fieldset className="pgb-kinds"><legend>The page</legend>
        <div className="pgb-kind"><label className="check"><input type="radio" name="remove-tab" checked={remove === 'keep'} onChange={() => setRemove('keep')} />Kept in Git, hidden</label><small>Its data stays; it is not in the menu, on Home or in search, and the list's co-owners are taken off its co-owners (those added by hand stay). A Tool Owner can open, show or delete it in Admin → Pages & reports → Menu groups & pages, and it can be made a tab again with ＋ Add existing page as tab….</small></div>
        <div className="pgb-kind"><label className="check" title={deleting || undefined}><input type="radio" name="remove-tab" disabled={Boolean(deleting)} checked={remove === 'delete'} onChange={() => setRemove('delete')} />Deleted with its data</label><small>{deleting || `${path}${dashboard ? ` and dashboards/${tab.pageId}.json are` : ' is'} deleted from Git; the history stays in GitHub. A dashboard that reads the page says it is no longer there.`}</small></div>
      </fieldset>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{why && <WriteBlocked reason={why} />}<button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="danger-button" disabled={busy || Boolean(why)}>{busy ? 'Saving to Git…' : remove === 'delete' ? `Remove ${tab.name} and delete its page` : `Remove ${tab.name}`}</button></div>
    </form>
  </Modal>
}
// TVL-15, TVL-17: an owners' tab — the page as its page type shows it anywhere (rows, row files and locks, Hide row,
// Insights, dashboard blocks), framed as a tab. The Tool Owner and the list's co-owners count as the page's co-owners
// here (set up, edit rows, build the dashboard); everyone else has the page's usual rights (the role rights) — read only
// for most, every change disabled with its reason. Fail closed without the roles file (CON-101).
const OnDemandPage = lazy(() => import('../pages/OnDemandPage').then((module) => ({ default: module.OnDemandPage })))
const CustomDashboardPage = lazy(() => import('../pages/CustomDashboardPage').then((module) => ({ default: module.CustomDashboardPage })))
const QueryTablePage = lazy(() => import('../pages/QueryTablePage').then((module) => ({ default: module.QueryTablePage })))
const noop = () => undefined
export function CustomTabView({ env, tab }: { env: ToolValidationsEnv; tab: CustomTab }) {
  const pages = env.pages
  if (!pages) return <Missing />
  const page = pages.onDemand.pages.find((entry) => entry.id === tab.pageId)
  if (!page) return <Panel><EmptyState title={pages.onDemand.loaded ? `The page of the tab ${tab.name} is not in Git (it was deleted).` : `Reading ${tab.name} from Git…`} detail={pages.onDemand.loaded ? 'A Tool Owner or a co-owner of the list removes the tab on Setup → Tabs.' : undefined} /></Panel>
  const layout = pages.menu.layout
  const kind = layout.pages[tab.pageId] ? kindOf(layout, tab.pageId) : tab.kind
  const owns = !pages.viewer.readOnly && !listReason(pages.viewer, env.store.shown)
  const menu = owns ? ownedMenu(pages.menu, tab.pageId, pages.viewer.email.trim().toLowerCase(), tab.kind) : pages.menu
  return <Suspense fallback={<Panel><EmptyState title={`Opening ${tab.name}…`} /></Panel>}>
    {kind === 'dashboard'
      ? <CustomDashboardPage key={tab.pageId} embedded git={pages.git} store={pages.onDemand} pageId={tab.pageId} menu={menu} viewer={pages.viewer} views={pages.views} onOpen={noop} onAddPage={noop} hours={pages.hours} publisherName={pages.publisherName} tools={env.datasets} azure={pages.azure} />
      : page.source ? <QueryTablePage key={tab.pageId} embedded git={pages.git} store={pages.onDemand} pageId={tab.pageId} onOpen={noop} onAddPage={noop} kind={kind} menu={menu} viewer={pages.viewer} views={pages.views} azure={pages.azure} />
      : <OnDemandPage key={tab.pageId} embedded git={pages.git} store={pages.onDemand} pageId={tab.pageId} me={pages.me} onOpen={noop} onAddPage={noop} kind={kind} menu={menu} viewer={pages.viewer} views={pages.views} dataMode={pages.dataMode} publisherName={pages.publisherName} />}
  </Suspense>
}
