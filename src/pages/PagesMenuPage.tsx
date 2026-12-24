import { useEffect, useRef, useState } from 'react'
import { recordJob } from '../backgroundJobs'
import { DataTable, type DataColumn } from '../components/DataTable'
import { EditPageDialog, GroupDialog, type GroupEdit, type PageEdit } from '../components/PageDialogs'
import { Modal, Notice, Page, Pill, RequiredLegend, RequiredMark, SaveQueueStatus, SettingsSummary, Panel, TablePanel, WriteBlocked } from '../components/ui'
import { outcomeText } from '../gitSaveQueue'
import { inOtherOrder, sortRows, type TableSort } from '../menuTableSort'
import { addGroup, addPageReason, builtInHidden, builtInName, builtInNameError, builtInPagesOf, builtInTargets, editBuiltInPage, hasBuiltInEdits, removableBuiltIn, removedGroups, resetBuiltInPages, setGroupRemoved, deleteReason, hasGroupOrder, moveBuiltInPage, resetGroupOrder, findGroup, hideReason, isHidden, setHidden, gitReasonOf, groupReason, groupsForAdding, isDashboard, isGroupOwner, isPageOwner, kindLabel, kindOf, menuGroups, moveGroup, movePage, pageMenuReason, pagesOfGroup, placePage, placementOf, removeGroup, removeGroupReason, removePlacement, renameGroup, setGroupSettings, playgroundGroup, type MenuGroup, type MenuLayout, type Viewer } from '../menuLayout'
import { hasTable, renamePage, type OnDemandPage } from '../onDemand'
import { maxTimeoutMinutes, minTimeoutMinutes, timeoutError } from '../rowLocks'
import type { GitStorage } from '../useGitStorage'
import type { MenuLayoutStore } from '../useMenuLayout'
import type { OnDemandStore } from '../useOnDemand'
import type { MenuPageName } from '../pageNames'
import { useToolValidationsEnv } from '../useToolValidations'
import { ConvertDialog, RemovePageDialog } from './OnDemandPageDialogs'
import { OlderCopies } from '../components/OlderCopies'
import type { PageMeta } from './registry'

// PGB-12, SET-26: Admin → Pages & reports → Menu groups & pages (shown inside the page's
// SectionTabs, embedded) — the menu groups (built-in and custom) and the added pages, each a list in the shared
// table (UI-STANDARDS §5) with its row actions; add and edit in pop-ups (§3/§4). Who may change what is shown: every
// button the viewer may not use is disabled with the reason (CON-102), one line above each table and as the tooltip.
// PGB-17: duplicates — page names two or more pages share (saved at the same time, or older files in Git): both pages
// are kept and listed here, each with its group, with the suggestion to rename one.
export function PagesMenuPage({ git, store, menu, viewer, onOpen, onAddPage, duplicates = [] }: { git: GitStorage; store: OnDemandStore; menu: MenuLayoutStore; viewer: Viewer; onOpen: (id: string) => void; onAddPage: (group?: string) => void; duplicates?: MenuPageName[][] }) {
  // TVL-15: the pages that live as an owners' tab of Tool Validations are marked so (hidden from the menu).
  const toolTabs = useToolValidationsEnv()?.store.shown.tabs ?? []
  const layout = menu.layout
  const groups = menuGroups(layout)
  const pageIds = store.pages.map((page) => page.id)
  const [groupDialog, setGroupDialog] = useState<MenuGroup | 'new' | null>(null)
  const [pageDialog, setPageDialog] = useState<OnDemandPage | null>(null)
  const [removing, setRemoving] = useState<OnDemandPage | null>(null)
  const [removingGroup, setRemovingGroup] = useState<MenuGroup | null>(null)
  // PGB-49…PGB-51: the Edit… pop-up of a page of the tool.
  const [builtInDialog, setBuiltInDialog] = useState<PageMeta | null>(null)
  // PGB-52: the built-in groups taken out of the menu, listed after the others to restore.
  const removedRows: MenuGroup[] = removedGroups(layout).map((group) => ({ id: group.id, name: group.name, builtIn: true, order: Number.MAX_SAFE_INTEGER, acceptsPages: layout.groups[group.id]?.acceptsPages ?? false, owners: layout.groups[group.id]?.owners ?? [] }))
  const isRemovedRow = (group: MenuGroup) => removedRows.includes(group)
  const [converting, setConverting] = useState<OnDemandPage | null>(null)
  const [timeoutOpen, setTimeoutOpen] = useState(false)
  const [error, setError] = useState('')
  // KB-348: nothing is changed while the menu layout is still being read from Git — a change built on the copy kept in
  // this browser would write that older copy back.
  // SMP-07: with the synthetic sample the pages and the menu are changed in this browser only (useOnDemand, useMenuLayout).
  const gitReason = git.isSample ? '' : gitReasonOf(git) || (git.connected && !menu.loaded ? 'The menu layout is still being read from Git.' : '')
  const groupsReason = gitReason || groupReason(viewer)
  // PGB-48 (KB fix): both tables always open in menu order and their sort is not remembered (controlled here, this
  // visit only): a remembered sort, or a sort by Order itself, used to disable every ↑ ↓; Group by stays (UI-61). Sorted by Order ascending
  // is the menu order, so ↑ ↓ work; sorted by another column (or grouped), the panel shows a visible "Sort by Order"
  // button with the reason (UI-STANDARDS §5, §6: a disabled button says why in visible text).
  const [groupSort, setGroupSort] = useState<TableSort | null>(null)
  const [pageSort, setPageSort] = useState<TableSort | null>(null)
  // Group by (UI-61) is kept as chosen: ↑ ↓ move by the menu order whatever the grouping, so only a sort by another column stops them.
  const groupsSorted = inOtherOrder(groupSort, 'pg-order')
  const pagesSorted = inOtherOrder(pageSort, 'pp-order')
  const sortedReason = 'The table is sorted by another column: choose Sort by Order to move rows.'
  const addable = groupsForAdding(viewer, layout)
  // OND-32: converting a table page to row files — Tool Owner only. OND-36: the row lock timeout — the Admin role and
  // the Tool Owner (“Shared setup in Git …” or “Manage pages and menu groups”); nobody without the roles file (CON-101).
  // PGB-20: deleting a page — the Tool Owner only (others hide it, PGB-19).
  const deleteBlock = gitReason || deleteReason(viewer)
  const convertReason = gitReason || (viewer.manager && !viewer.readOnly ? '' : 'Only a Tool Owner (“Manage pages and menu groups”) converts a page to row files.')
  const timeoutReason = gitReason || (viewer.readOnly ? 'Read only: the access roles are not loaded yet, so nothing can be changed here.' : viewer.manager || viewer.can('storage.shared') ? '' : 'Only an Admin (“Shared setup in Git, master data, audit”) or a Tool Owner changes the row lock timeout.')
  const addReason = gitReason || (addable.length || (viewer.manager && !viewer.readOnly) ? '' : viewer.readOnly ? addPageReason(viewer, layout, 'on-demand') : 'You co-own no group that accepts added pages. A Tool Owner adds pages anywhere and names the co-owners of each group.')

  async function saveLayout(next: MenuLayout, label: string, message: string) {
    setError('')
    try {
      const saved = await menu.save(next, message)
      recordJob('pages-menu', label, { text: `${outcomeText(saved)} ${menu.path}` })
      shown.current = saved.layout
      return saved.layout
    } catch (failure) {
      const text = failure instanceof Error ? failure.message : String(failure)
      setError(text); recordJob('pages-menu', label, { text, failed: true })
      throw failure
    }
  }
  // KB-390: a click while the save of the click before is still under way (↑ ↑) changes the layout that save gives, not
  // the one still shown, so no move is lost; after a failed save, the layout shown.
  const shown = useRef(layout), last = useRef<Promise<MenuLayout> | null>(null)
  useEffect(() => { shown.current = layout }, [layout])
  const changeLayout = (step: (current: MenuLayout) => MenuLayout, label: string, message: string) => {
    const next = (last.current ?? Promise.resolve(shown.current)).catch(() => shown.current).then((current) => { const to = step(current); return to === current ? current : saveLayout(to, label, message) })
    last.current = next
    void next.catch(() => undefined).finally(() => { if (last.current === next) last.current = null })
  }

  const privateText = 'Private pages: only each person sees theirs'
  const pagesIn = (group: MenuGroup) => pagesOfGroup(layout, store.pages, group.id)
  const groupColumns: DataColumn<MenuGroup>[] = [
    { id: 'pg-order', label: 'Order', align: 'right', value: (group) => isRemovedRow(group) ? groups.length + 1 : groups.indexOf(group) + 1, render: (group) => isRemovedRow(group) ? <span className="muted">—</span> : groups.indexOf(group) + 1 },
    { id: 'pg-group', label: 'Group', value: (group) => group.name, render: (group) => <><strong>{group.name}</strong>{isRemovedRow(group) && <> <Pill tone="neutral">Removed from the menu</Pill></>}</> },
    { id: 'pg-kind', label: 'Kind', value: (group) => group.builtIn ? 'Built-in' : 'Custom', render: (group) => <Pill tone={group.builtIn ? 'neutral' : 'info'}>{group.builtIn ? 'Built-in' : 'Custom'}</Pill> },
    { id: 'pg-accepts', label: 'Accepts added pages', value: (group) => group.id === playgroundGroup ? 'Everyone’s own' : group.acceptsPages ? 'Yes' : 'No' },
    { id: 'pg-owners', label: 'Co-owners', value: (group) => group.owners.join(', '), render: (group) => group.owners.length ? group.owners.join(', ') : <span className="muted">—</span> },
    // PGB-93: My Playground's pages are private — not counted or listed here.
    { id: 'pg-pages', label: 'Added pages', align: 'right', value: (group) => group.id === playgroundGroup ? privateText : rows.filter((row) => row.page && row.group.id === group.id).length, render: (group) => group.id === playgroundGroup ? <span className="muted pgb-private">{privateText}</span> : rows.filter((row) => row.page && row.group.id === group.id).length },
    { id: '@actions', label: 'Actions', sortable: false, export: false, render: (group) => {
      // PGB-52: a removed built-in group is only restored.
      if (isRemovedRow(group)) return <span className="button-row nowrap"><button type="button" className="ghost" disabled={Boolean(groupsReason)} title={groupsReason || undefined} aria-label={`Restore group ${group.name}`} onClick={() => changeLayout((current) => setGroupRemoved(current, group.id, false), `Restore group · ${group.name}`, `Pages & menu: put the group ${group.name} back in the menu`)}>Restore</button></span>
      const at = groups.indexOf(group), move = groupsReason || (groupsSorted ? sortedReason : '')
      const removeReason = groupsReason || removeGroupReason(layout, group.id, pageIds)
      const add = gitReason || addPageReason(viewer, layout, group.id)
      return <span className="button-row nowrap">
        <button type="button" className="ghost" disabled={Boolean(add)} title={add || undefined} aria-label={`Add a page to ${group.name}`} onClick={() => onAddPage(group.id)}>＋ Page</button>
        <button type="button" className="ghost" disabled={Boolean(groupsReason)} title={groupsReason || undefined} aria-label={`Edit group ${group.name}`} onClick={() => setGroupDialog(group)}>Edit</button>
        {/* PGB-44: every group moves, built-in ones too (Admin stays last). */}
        <button type="button" className="text-button" disabled={Boolean(move) || at === 0} title={move || undefined} aria-label={`Move group ${group.name} up`} onClick={() => changeLayout((current) => moveGroup(current, group.id, -1), `Move group · ${group.name}`, `Pages & menu: move the group ${group.name} up`)}>↑</button>
        <button type="button" className="text-button" disabled={Boolean(move) || at === groups.length - 1} title={move || undefined} aria-label={`Move group ${group.name} down`} onClick={() => changeLayout((current) => moveGroup(current, group.id, 1), `Move group · ${group.name}`, `Pages & menu: move the group ${group.name} down`)}>↓</button>
        {(!group.builtIn || removableBuiltIn(group.id)) && <>
          <button type="button" className="text-button danger-text" disabled={Boolean(removeReason)} title={removeReason || undefined} aria-label={`Remove group ${group.name}`} onClick={() => setRemovingGroup(group)}>Remove</button>
        </>}
      </span>
    } },
  ]

  // PGB-45, PGB-46: each group's own pages of the tool first (built-in groups), then its added pages; a tab page (of an
  // added page, PGB-34, or of Tool Validations, TVL-15) is listed right under its host, not as a page of the group.
  interface Row { key: string; group: MenuGroup; position: number; count: number; first: number; page?: OnDemandPage; builtIn?: PageMeta; tab?: { host: string; index: number } }
  const toolTabIds = toolTabs.map((tab) => tab.pageId)
  const hostOf = (page: OnDemandPage) => page.tabOf && store.pages.some((entry) => entry.id === page.tabOf) ? page.tabOf : ''
  const tabRows = (host: OnDemandPage, group: MenuGroup): Row[] => store.pages.filter((page) => hostOf(page) === host.id && !toolTabIds.includes(page.id))
    .map((page) => ({ page, at: (host.tabs ?? []).findIndex((tab) => tab.id === page.id) })).sort((a, b) => (a.at < 0 ? 99 : a.at) - (b.at < 0 ? 99 : b.at) || a.page.name.localeCompare(b.page.name))
    .map(({ page }, index) => ({ key: page.id, page, group, position: -1, count: 0, first: 0, tab: { host: host.name, index } }))
  const rows: Row[] = groups.flatMap((group) => {
    const own = builtInPagesOf(layout, group.id)
    const added = pagesIn(group).filter((page) => !hostOf(page) && !toolTabIds.includes(page.id))
    const count = own.length + added.length
    const toolRows: Row[] = group.id === 'release-details' ? toolTabs.flatMap((tab, index) => { const page = store.pages.find((entry) => entry.id === tab.pageId); return page ? [{ key: page.id, page, group, position: -1, count: 0, first: 0, tab: { host: 'Tool Validations', index } }] : [] }) : []
    return [
      ...own.map((item, index): Row => ({ key: `builtin:${item.id}`, builtIn: item, group, position: index, count: own.length, first: 0 })),
      ...toolRows,
      ...added.flatMap((page, index): Row[] => [{ key: page.id, page, group, position: own.length + index, count, first: own.length }, ...tabRows(page, group)]),
    ]
  })
  const addedRows = rows.filter((row) => row.page)
  const pageColumns: DataColumn<Row>[] = [
    { id: 'pp-group', label: 'Group', value: (row) => `${String(groups.indexOf(row.group)).padStart(3, '0')} ${row.group.name}`, exportValue: (row) => row.group.name, render: (row) => row.group.name },
    { id: 'pp-order', label: 'Order', align: 'right', value: (row) => rows.indexOf(row), render: (row) => row.tab ? <span className="muted">Tab {row.tab.index + 1}</span> : row.position + 1 },
    { id: 'pp-page', label: 'Page', value: (row) => row.page?.name ?? row.builtIn?.label ?? '', render: (row) => {
      if (row.builtIn) { const name = builtInName(layout, row.builtIn); return <><span aria-hidden="true">{row.builtIn.icon}</span> <strong>{name}</strong> <Pill tone="neutral">Page of the tool</Pill>{builtInHidden(layout, row.builtIn.id) && <> <Pill tone="neutral">Hidden</Pill></>}{name !== row.builtIn.label && <><br /><small className="muted">Built as {row.builtIn.label}</small></>}</> }
      const page = row.page!
      return <><span aria-hidden="true">{placementOf(layout, page.id).icon}</span> <strong>{page.name}</strong>{isHidden(layout, page.id) && !row.tab && <> <Pill tone="neutral">Hidden</Pill></>}{row.tab && <> <Pill tone="info">Tab of {row.tab.host}</Pill></>}{page.description && <><br /><small className="muted">{page.description}</small></>}</>
    } },
    // PGB-23: a table page's source with its type — Table (Query) for a page over a saved Azure DevOps query.
    { id: 'pp-type', label: 'Type', value: (row) => !row.page ? 'Built-in' : `${kindLabel(placementOf(layout, row.page.id).type)}${row.page.source && !isDashboard(layout, row.page.id) ? ' · Query' : ''}` },
    { id: 'pp-owners', label: 'Co-owners', value: (row) => row.page ? placementOf(layout, row.page.id).owners.join(', ') : '', render: (row) => { if (!row.page) return <span className="muted">—</span>; const placed = placementOf(layout, row.page.id), listed = placed.ownersFromList?.length ?? 0
      // TVL-25: the co-owners written from the Tool Validations list (a tab's page) are said so.
      return placed.owners.length ? <>{placed.owners.join(', ')}{listed > 0 && <><br /><small className="muted">{listed} from the Tool Validations list</small></>}</> : <span className="muted">—</span> } },
    { id: 'pp-columns', label: 'Columns', align: 'right', value: (row) => row.page?.columns.length ?? '', render: (row) => row.page ? row.page.columns.length : <span className="muted">—</span> },
    { id: 'pp-rows', label: 'Rows', align: 'right', value: (row) => row.page ? store.full(row.page.id)?.rows.length ?? row.page.rows.length : '', render: (row) => row.page ? store.full(row.page.id)?.rows.length ?? row.page.rows.length : <span className="muted">—</span> },
    // OND-31: how the page is kept in Git — one file, or one file per row.
    { id: 'pp-storage', label: 'Storage', value: (row) => !row.page ? '' : row.page.storage === 'rows' ? 'Row files' : isDashboard(layout, row.page.id) ? 'Dashboard' : row.page.source ? 'Query reference' : 'One file', render: (row) => !row.page ? <span className="muted">—</span> : row.page.storage === 'rows' ? <Pill tone="open">Row files</Pill> : isDashboard(layout, row.page.id) ? <span className="muted">—</span> : row.page.source ? 'Query reference' : 'One file' },
    { id: '@actions', label: 'Actions', sortable: false, export: false, render: (row) => {
      // PGB-45: a page of the tool moves among its group's pages of the tool — the Tool Owner's (as the groups).
      if (row.builtIn) {
        const item = row.builtIn, move = groupsReason || (pagesSorted ? sortedReason : '')
        const step = (by: -1 | 1) => changeLayout((current) => moveBuiltInPage(current, row.group.id, item.id, by), `Move page · ${item.label}`, `Pages & menu: move ${item.label} ${by < 0 ? 'up' : 'down'} in ${row.group.name}`)
        // PGB-49: Edit… — its group, its name in the menu, hidden — the Tool Owner's.
        return <span className="button-row nowrap">
          <button type="button" className="ghost" disabled={Boolean(groupsReason)} title={groupsReason || undefined} aria-label={`Edit page ${builtInName(layout, item)}`} onClick={() => setBuiltInDialog(item)}>Edit…</button>
          <button type="button" className="text-button" disabled={Boolean(move) || row.position === 0} title={move || undefined} aria-label={`Move page ${item.label} up`} onClick={() => step(-1)}>↑</button>
          <button type="button" className="text-button" disabled={Boolean(move) || row.position === row.count - 1} title={move || undefined} aria-label={`Move page ${item.label} down`} onClick={() => step(1)}>↓</button>
        </span>
      }
      const page = row.page!
      const reason = gitReason || pageMenuReason(viewer, layout, page.id), move = reason || (pagesSorted ? sortedReason : '')
      // PGB-46: ↑ ↓ only where the move changes the menu (a shown page moves past hidden ones); a tab moves on its host.
      const moved = (by: -1 | 1, from = layout) => movePage(from, store.pages, page.id, by, toolTabIds)
      const firstAdded = row.position === row.first && row.first > 0 ? `The pages of the tool come first in ${row.group.name}; move them with their own ↑ ↓.` : ''
      return <span className="button-row nowrap">
        <button type="button" className="text-button" aria-label={`Open ${page.name}`} onClick={() => onOpen(page.id)}>Open →</button>
        <button type="button" className="ghost" disabled={Boolean(reason)} title={reason || undefined} aria-label={`Edit page ${page.name}`} onClick={() => setPageDialog(page)}>Edit</button>
        {!row.tab && <>
          <button type="button" className="text-button" disabled={Boolean(move) || moved(-1) === layout} title={move || firstAdded || undefined} aria-label={`Move page ${page.name} up`} onClick={() => changeLayout((current) => moved(-1, current), `Move page · ${page.name}`, `Pages & menu: move ${page.name} up in ${row.group.name}`)}>↑</button>
          <button type="button" className="text-button" disabled={Boolean(move) || moved(1) === layout} title={move || undefined} aria-label={`Move page ${page.name} down`} onClick={() => changeLayout((current) => moved(1, current), `Move page · ${page.name}`, `Pages & menu: move ${page.name} down in ${row.group.name}`)}>↓</button>
        </>}
        {page.storage !== 'rows' && !page.source && hasTable(kindOf(layout, page.id)) && store.inGit(page.id) && <button type="button" className="ghost" disabled={Boolean(convertReason)} title={convertReason || undefined} aria-label={`Convert ${page.name} to row files`} onClick={() => setConverting(page)}>Convert…</button>}
        {(() => { const hide = gitReason || hideReason(viewer, layout, page.id), hidden = isHidden(layout, page.id); return <button type="button" className="ghost" disabled={Boolean(hide)} title={hide || undefined} aria-label={`${hidden ? 'Show' : 'Hide'} page ${page.name}`} onClick={() => changeLayout((current) => setHidden(current, page.id, !hidden, pageIds), `${hidden ? 'Show' : 'Hide'} page · ${page.name}`, `Pages & menu: ${hidden ? 'show' : 'hide'} the page ${page.name}`)}>{hidden ? 'Show' : 'Hide'}</button> })()}
        <button type="button" className="text-button danger-text" disabled={Boolean(deleteBlock)} title={deleteBlock || undefined} aria-label={`Delete page ${page.name}`} onClick={() => setRemoving(page)}>Delete</button>
      </span>
    } },
  ]

  // What the viewer may do, said once at the top.
  const ownGroups = groups.filter((group) => isGroupOwner(layout, group.id, viewer.email)).map((group) => group.name)
  const ownPages = store.pages.filter((page) => isPageOwner(layout, page.id, viewer.email)).map((page) => page.name)
  const pageRowsReason = gitReason || (addedRows.some((row) => !pageMenuReason(viewer, layout, row.page!.id)) ? '' : addedRows.length ? pageMenuReason(viewer, layout, addedRows[0].page!.id) : '')

  return <Page embedded className="pages-menu-page" intro="The menu groups and the pages added to them without a release of the tool — shared with everyone through Git."
    actions={<>
      <button type="button" className="ghost" disabled={Boolean(addReason)} title={addReason || undefined} onClick={() => onAddPage()}>＋ Add page…</button>
      <button type="button" className="ghost" disabled={Boolean(groupsReason)} title={groupsReason || undefined} onClick={() => setGroupDialog('new')}>＋ New group…</button>
      {git.connected && <button type="button" className="ghost" onClick={() => { void menu.reload(); void store.reload() }}>↻ Reload from Git</button>}
    </>}>
    {gitReason && <Notice tone={git.isSample ? 'warning' : 'info'}>{gitReason}</Notice>}
    {menu.error && <Notice tone="error">Pages & menu: {menu.error} The menu last read is kept.</Notice>}
    {store.errors.map((entry) => <Notice key={entry} tone="error">On-Demand: {entry}</Notice>)}
    {store.fileWarnings.map((entry) => <Notice key={entry} tone="warning" className="pgb-file-warning">On-Demand: {entry}</Notice>)}
    {store.pages.filter((page) => store.copies(page.id).length).map((page) => <OlderCopies key={page.id} store={store} git={git} viewer={viewer} id={page.id} name={page.name} />)}
    {error && <Notice tone="error">{error}</Notice>}
    {duplicates.length > 0 && <Notice tone="warning" className="pgb-duplicates"><p><strong>Pages with the same name:</strong> {duplicates.map((set) => `“${set[0].name}” (${set.map((entry) => entry.group).join(', ')})`).join('; ')}. Both pages are kept and the menu shows each with its group; rename one with Edit so everyone can tell them apart.</p></Notice>}
    <SaveQueueStatus state={menu.queue} onRetry={() => void menu.retry()} />
    <Panel eyebrow="PAGES & MENU" title="Your rights here" info={<>A <strong>Tool Owner</strong> (the role right “Manage pages and menu groups”) creates, renames, reorders, configures and removes groups — built-in groups only configured — and adds, moves, hides, shows and deletes any page. A <strong>group co-owner</strong>, while the group accepts added pages, adds, renames, reorders, hides and shows the group’s pages (only a Tool Owner deletes a page), names their co-owners, sets them up and edits their rows. A <strong>page co-owner</strong> sets up that page, edits its rows and hides or shows it. A hidden page leaves the menu, Home and search for everyone; its data stays in Git and dashboards keep reading it. The role rights “Set up On-Demand pages” and “Edit On-Demand data (rows)” apply to every such page. Saved in Git as {menu.path} (a page added from this version on as on-demand/&lt;page name&gt;--&lt;page id&gt;.json, moved with its name; a page from before keeps on-demand/&lt;page id&gt;.json for good); two saves at the same time are merged group by group and page by page.{menu.history && <> <a href={menu.history} target="_blank" rel="noreferrer">History in GitHub</a></>}</>}>
      <SettingsSummary rows={[
        ['Groups', viewer.readOnly ? 'Read only (the access roles are not loaded).' : viewer.manager ? 'You manage every group and page (Tool Owner).' : 'View only: a Tool Owner changes the groups.'],
        ['Groups you co-own', ownGroups.join(', ')],
        ['Pages you co-own', ownPages.join(', ')],
        ['Your work email', viewer.email || 'Not set: ownership is matched by the work email in My settings.'],
      ]} />
    </Panel>
    <TablePanel className="pgb-groups" eyebrow="PAGES & MENU" title="Menu groups" detail="The groups in menu order: ↑ ↓ move any group, built-in ones too; Admin is always last. Built-in groups keep their name (My Playground can be renamed)."
      info="Order: the group's place in the menu, on Home and in search, for everyone. Until a group is moved, groups of your own follow On-Demand. Accepts added pages: whether pages can be added to (or moved into) the group. Co-owners: people who manage the group’s pages. A group of your own can be removed only when it holds no page."
      action={<button type="button" className="ghost" disabled={Boolean(groupsReason) || !hasGroupOrder(layout)} title={groupsReason || (!hasGroupOrder(layout) ? 'The groups are in the default order.' : undefined)} onClick={() => changeLayout((current) => resetGroupOrder(current), 'Default group order', 'Pages & menu: put the groups back in the default order')}>Restore the default order</button>}>
      <WriteBlocked reason={groupsReason && !gitReason ? groupsReason : ''} />
      <DataTable id="pages-menu:groups" columns={groupColumns} rows={[...sortRows(groups, groupColumns, groupSort), ...removedRows]} rowKey={(group) => group.id} exportName="Menu groups" status={`${groups.length} of ${groups.length} groups`} sort={groupSort} onSort={setGroupSort}
        toolbar={groupsSorted && <SortByOrder onClick={() => setGroupSort(null)} />} />
    </TablePanel>
    <TablePanel className="pgb-pages" eyebrow="PAGES & MENU" title="Pages" detail="Each group's pages in menu order: the pages of the tool first, then the added pages; a tab is listed under its page."
      info="↑ ↓ move a page within its group: the pages of the tool among themselves (Tool Owner), the added pages among themselves (Tool Owner and the group's co-owners). A tab page is not in the menu: it is shown on its page (Tool Validations, or the added page), whose tabs set its order. Edit… on a page of the tool changes its group, its name in the menu or hides it (Tool Owner); Restore the default pages puts every page of the tool back."
      action={<button type="button" className="ghost" disabled={Boolean(groupsReason) || !hasBuiltInEdits(layout)} title={groupsReason || (!hasBuiltInEdits(layout) ? 'Every page of the tool is in its own group, with its own name, shown.' : undefined)} onClick={() => changeLayout((current) => resetBuiltInPages(current), 'Default pages of the tool', 'Pages & menu: put the pages of the tool back in their own groups')}>Restore the default pages</button>}>
      <WriteBlocked reason={pageRowsReason && !gitReason ? pageRowsReason : ''} />
      <DataTable id="pages-menu:pages" columns={pageColumns} rows={sortRows(rows, pageColumns, pageSort)} rowKey={(row) => row.key} exportName="Pages" status={`${addedRows.length} of ${addedRows.length} added page${addedRows.length === 1 ? '' : 's'}; ${rows.length - addedRows.length} of the tool`} sort={pageSort} onSort={setPageSort}
        toolbar={pagesSorted && <SortByOrder onClick={() => setPageSort(null)} />} />
    </TablePanel>
    <Panel className="pgb-row-locks" eyebrow="PAGES & MENU" title="Row locks" action={<button type="button" className="ghost" disabled={Boolean(timeoutReason)} title={timeoutReason || undefined} onClick={() => setTimeoutOpen(true)}>Change…</button>}
      info={<>On a table page converted to row files, Edit takes the row’s lock: others see who is editing and cannot edit that row; viewing, other rows, adding rows, Insights and dashboards never wait. After this many minutes without activity the edit is closed (a warning comes 2 minutes before), its unsaved values are kept as a draft in that browser for one day, and the lock is released. A Tool Owner or the page’s co-owners can release a stuck lock in the row’s drawer. Saved in Git as row-locks.json for everyone.{git.rowLocksHistory && <> <a href={git.rowLocksHistory} target="_blank" rel="noreferrer">History in GitHub</a></>}</>}>
      <WriteBlocked reason={timeoutReason && !gitReason ? timeoutReason : ''} />
      <SettingsSummary rows={[
        ['Inactivity timeout', `${store.lockSettings.timeoutMinutes} minute${store.lockSettings.timeoutMinutes === 1 ? '' : 's'}`],
        ['Pages with row files', store.pages.filter((page) => page.storage === 'rows').map((page) => page.name).join(', ')],
      ]} />
    </Panel>
    {timeoutOpen && <TimeoutDialog minutes={store.lockSettings.timeoutMinutes} onCancel={() => setTimeoutOpen(false)} onSave={async (minutes) => {
      try {
        const saved = await store.saveLockSettings({ timeoutMinutes: minutes }, `Row locks: inactivity timeout ${minutes} minutes`)
        recordJob('pages-menu', 'Row lock timeout', { text: `${outcomeText(saved)} row-locks.json — ${minutes} minute${minutes === 1 ? '' : 's'}` })
      } catch (failure) { recordJob('pages-menu', 'Row lock timeout', { text: failure instanceof Error ? failure.message : String(failure), failed: true }); throw failure }
      setTimeoutOpen(false)
    }} />}
    {converting && <ConvertDialog page={store.full(converting.id) ?? converting} file={store.filePath(converting.id)} onCancel={() => setConverting(null)} onConvert={async () => {
      try {
        const path = store.filePath(converting.id)
        const done = await store.convert(converting.id)
        recordJob(`pages:${converting.id}`, `Convert to row files · ${converting.name}`, { text: `Converted ${path} to ${store.filePath(converting.id)} — ${done.page.rows.length} row file${done.page.rows.length === 1 ? '' : 's'}, page.json and counter.json in one commit. — ${done.commitUrl}` })
      } catch (failure) { recordJob(`pages:${converting.id}`, `Convert to row files · ${converting.name}`, { text: failure instanceof Error ? failure.message : String(failure), failed: true }); throw failure }
      setConverting(null)
    }} />}
    {groupDialog && <GroupDialog layout={layout} group={groupDialog === 'new' ? null : groupDialog} onCancel={() => setGroupDialog(null)} onSave={async (edit: GroupEdit) => {
      if (groupDialog === 'new') { const added = addGroup(layout, edit.name, { acceptsPages: edit.acceptsPages, owners: edit.owners }); await saveLayout(added.layout, `Add group · ${edit.name.trim()}`, `Pages & menu: add the group ${edit.name.trim()}`) }
      else {
        let next = setGroupSettings(layout, groupDialog.id, { acceptsPages: edit.acceptsPages, owners: edit.owners })
        if ((!groupDialog.builtIn || groupDialog.id === playgroundGroup) && edit.name.trim() !== groupDialog.name) next = renameGroup(next, groupDialog.id, edit.name)
        await saveLayout(next, `Edit group · ${groupDialog.name}`, `Pages & menu: change the group ${groupDialog.name}`)
      }
      setGroupDialog(null)
    }} />}
    {pageDialog && <EditPageDialog viewer={viewer} layout={layout} page={pageDialog} pending={store.pending(pageDialog.id).length > 0} onCancel={() => setPageDialog(null)} onSave={async (edit: PageEdit) => {
      const stored = store.pages.find((entry) => entry.id === pageDialog.id) ?? pageDialog
      if (edit.name.trim() !== stored.name || edit.description.trim() !== stored.description) {
        const saved = await store.save(renamePage(stored, edit.name, edit.description), `Pages & menu: rename ${stored.name} to ${edit.name.trim()}`)
        recordJob(`pages:${stored.id}`, `Rename page · ${stored.name}`, { text: `${outcomeText(saved)} ${store.filePath(stored.id)}` })
      }
      const before = placementOf(layout, stored.id)
      if (!before.placed || before.type !== edit.kind || before.icon !== edit.icon || before.group !== edit.group || before.owners.join() !== edit.owners.join() || Boolean(before.hidden) !== edit.hidden || Boolean(before.home) !== edit.home || (before.homeLabel ?? '') !== edit.homeLabel || (before.contribute ?? '') !== (edit.contribute ?? '') || (before.contributors ?? []).join() !== (edit.contributors ?? []).join()) {
        const target = findGroup(layout, edit.group)?.name ?? edit.group
        await saveLayout(placePage(layout, stored.id, { type: edit.kind, icon: edit.icon, group: edit.group, owners: edit.owners, contribute: edit.contribute, contributors: edit.contribute === 'named' ? edit.contributors : undefined, hidden: edit.hidden, home: edit.home, homeLabel: edit.homeLabel }, pageIds), `Edit page · ${edit.name.trim()}`, `Pages & menu: ${before.group !== edit.group ? `move ${edit.name.trim()} to ${target}` : `change ${edit.name.trim()}`}`)
      }
      setPageDialog(null)
    }} />}
    {removing && <RemovePageDialog page={store.full(removing.id) ?? removing} inGit={store.inGit(removing.id)} path={store.filePath(removing.id)} onCancel={() => setRemoving(null)} onRemove={async () => {
      const path = store.filePath(removing.id), blocks = git.dashboardPathOf(removing.id)
      await store.remove(removing.id, `Pages & menu: delete the page ${removing.name} (${removing.rows.length} rows)`)
      // DSH-01: a Dashboard page's blocks (dashboards/<page-id>.json) go with it.
      const dashboard = isDashboard(layout, removing.id) && await git.removeDashboard(removing.id, `Pages & menu: remove the dashboard ${removing.name}`)
      recordJob(`pages:${removing.id}`, `Delete page · ${removing.name}`, { text: `Deleted ${path}${dashboard ? ` and ${blocks}` : ` with its ${removing.rows.length} row${removing.rows.length === 1 ? '' : 's'}`}; its history stays in GitHub.` })
      if (layout.pages[removing.id]) await saveLayout(removePlacement(layout, removing.id), `Remove page · ${removing.name}`, `Pages & menu: remove the page ${removing.name}`)
      setRemoving(null)
    }} />}
    {builtInDialog && <BuiltInPageDialog page={builtInDialog} layout={layout} otherNames={store.pages.map((page) => page.name)} onCancel={() => setBuiltInDialog(null)} onSave={async (change) => {
      await saveLayout(editBuiltInPage(layout, builtInDialog.id, change), `Edit page · ${builtInDialog.label}`, `Pages & menu: change the menu entry of ${builtInDialog.label}`)
      setBuiltInDialog(null)
    }} />}
    {removingGroup && <RemoveGroupDialog group={removingGroup} onCancel={() => setRemovingGroup(null)} onRemove={async () => {
      await saveLayout(removeGroup(layout, removingGroup.id, pageIds), `Remove group · ${removingGroup.name}`, `Pages & menu: remove the group ${removingGroup.name}`)
      setRemovingGroup(null)
    }} />}
  </Page>
}

// PGB-49…PGB-51: a page of the tool's menu entry — its group, its name in the menu, hidden — in a pop-up (UI-STANDARDS §3, §4).
// Its content, tabs and who may open it do not change.
function BuiltInPageDialog({ page, layout, otherNames, onCancel, onSave }: { page: PageMeta; layout: MenuLayout; otherNames: string[]; onCancel: () => void; onSave: (change: { group: string; name: string; hidden: boolean }) => Promise<void> }) {
  const edit = layout.builtInPages?.[page.id] ?? {}
  const targets = builtInTargets(layout)
  const [group, setGroup] = useState(() => { const now = builtInPagesOf(layout, edit.group ?? '').some((item) => item.id === page.id) ? edit.group! : targets.find((entry) => builtInPagesOf(layout, entry.id).some((item) => item.id === page.id))?.id ?? ''; return now })
  const [name, setName] = useState(edit.name ?? '')
  const [hidden, setHiddenState] = useState(edit.hidden === true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const clash = builtInNameError(layout, page.id, name, otherNames)
  const save = async () => { setBusy(true); setError(''); try { await onSave({ group, name: name.trim(), hidden }) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) } }
  return <Modal eyebrow="PAGES & MENU · PAGE OF THE TOOL" title={`Edit ${page.label}`} onClose={() => { if (!busy) onCancel() }}>
    <form className="pgb-form" onSubmit={(event) => { event.preventDefault(); if (!clash) void save() }}>
      <label>Group<select value={group} onChange={(event) => setGroup(event.target.value)}>{targets.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select>
        <small className="muted">Where the page is in the menu and on Home. Who may open it does not change.</small></label>
      <label>Menu name<input value={name} maxLength={40} placeholder={page.label} onChange={(event) => setName(event.target.value)} />
        <small className="muted">Shown in the menu, on Home and in the top bar. Empty: {page.label}.</small></label>
      {clash && <Notice tone="error">{clash}</Notice>}
      <label className="checkbox-label"><input type="checkbox" checked={hidden} onChange={(event) => setHiddenState(event.target.checked)} />Hide from the menu
        <small className="muted">Hidden, it is not in the menu or on Home; its links and pins still open it for those with its right.</small></label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={busy || Boolean(clash)}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}

// PGB-06: removing a group asks first (only an empty group of your own can be removed).
function RemoveGroupDialog({ group, onCancel, onRemove }: { group: MenuGroup; onCancel: () => void; onRemove: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const remove = async () => { setBusy(true); setError(''); try { await onRemove() } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) } }
  return <Modal eyebrow="PAGES & MENU · GROUPS" title="Remove the group" onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => { event.preventDefault(); void remove() }}>
      {group.builtIn
        ? <><p>Remove the built-in group <strong>{group.name}</strong> from the menu, for everyone? It holds no added page; it is no longer offered on Home, in the menu, in Customize menu or in ＋ Add page.{group.owners.length ? ` Its ${group.owners.length} co-owner${group.owners.length === 1 ? ' is' : 's are'} kept and count again once it is restored.` : ''}</p>
          {group.id === 'other-views' && <p className="muted">The connections and exports listed there stay set up: open them from Admin → Streams (their views) and from their links; pinned entries keep working.</p>}
          <p className="muted">Restore puts it back (Menu groups lists it as Removed).</p></>
        : <p>Remove the group <strong>{group.name}</strong> from the menu, for everyone? It holds no page{group.owners.length ? `; its ${group.owners.length} co-owner${group.owners.length === 1 ? '' : 's'} lose${group.owners.length === 1 ? 's' : ''} it` : ''}.</p>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="danger-button" disabled={busy}>{busy ? 'Removing…' : 'Remove group'}</button></div>
    </form>
  </Modal>
}

// OND-36: the row lock timeout in a pop-up (UI-STANDARDS §4): whole minutes, 1 to 240; saved to Git for everyone.
function TimeoutDialog({ minutes, onCancel, onSave }: { minutes: number; onCancel: () => void; onSave: (minutes: number) => Promise<void> }) {
  const [value, setValue] = useState(String(minutes))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async () => {
    const problem = timeoutError(value)
    if (problem) { setError(problem); return }
    setBusy(true); setError('')
    try { await onSave(Number(value)) } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setBusy(false) }
  }
  return <Modal eyebrow="PAGES & MENU · ROW LOCKS" title="Row lock timeout" onClose={() => { if (!busy) onCancel() }}>
    <form onSubmit={(event) => { event.preventDefault(); void submit() }}>
      <RequiredLegend />
      <label><span className="field-label">Inactivity timeout (minutes)<RequiredMark /></span><input type="number" min={minTimeoutMinutes} max={maxTimeoutMinutes} step={1} required value={value} onChange={(event) => { setValue(event.target.value); setError('') }} /><small>An edit holding a row’s lock is closed after this many minutes without activity; its unsaved values are kept as a draft in that browser for one day. {minTimeoutMinutes} to {maxTimeoutMinutes}; 15 by default.</small></label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}

// PGB-48: the visible way back to the menu order when a table of this page is sorted by another column.
function SortByOrder({ onClick }: { onClick: () => void }) {
  return <span className="pgb-sort-note"><span className="muted">Sorted by another column: ↑ ↓ move rows in menu order only.</span> <button type="button" className="text-button" onClick={onClick}>Sort by Order</button></span>
}
