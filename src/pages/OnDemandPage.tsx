import { PageRightsDialog } from '../components/PageRightsDialog'
import { useEffect, useMemo, useRef, useState } from 'react'
import { OlderCopies } from '../components/OlderCopies'
import { ViewActions } from '../components/ViewActions'
import { useUnsavedEdit } from '../pageEdits'
import { recordJob } from '../backgroundJobs'
import { DataTable, type DataColumn } from '../components/DataTable'
import { ResultTabs } from '../components/ResultTabs'
import { EmptyState, Notice, Page, Pill, SaveQueueStatus, TablePanel, WriteBlocked } from '../components/ui'
import { outcomeText, type QueuedOutcome } from '../gitSaveQueue'
import { formatDateTime, formatInteger, machineNumbers } from '../format'
import { formulaProblem, hasTable, isRowHidden, withoutHidden, cellProblem, cellSortValue, cellText, displayText, filterRows, hasOptions, lastUpdate, maxLog, newId, pageFileBytes, pageLookups, suggestRowFiles, renamePage, rowId, rowSave, valuesOf, type OnDemandPage as PageFile, type OnDemandRow, type OnDemandValue } from '../onDemand'
import { useCan, useWriteBlock } from '../useCan'
import type { GitStorage } from '../useGitStorage'
import type { OnDemandStore } from '../useOnDemand'
import { contributeOf, deleteReason, findGroup, hideReason, isHidden, ownRow, pageMenuReason, pageRights, placementOf, playgroundGroup, removePlacement, setHidden, type PageKind, type Viewer } from '../menuLayout'
import type { MenuLayoutStore } from '../useMenuLayout'
import { InsightsTab } from './OnDemandInsights'
import { usePageTabs } from '../usePageTabs'
import type { PersonalViewsStore } from '../usePersonalViews'
import { heldBy } from '../rowLocks'
import { useRowLocks } from '../useRowLocks'
import { useNow } from '../useNow'
import type { DataModeStore } from '../useDataMode'
import { isSamplePage, sampleNotice, sampleReason, sampleRowCount } from '../sampleRows'
import { ExportNoteContext, sampleExportNote } from '../exportNote'
import { PublishDialog } from '../components/PublishDialog'
import { ReplaceDialog } from '../components/ReplaceDialog'
import { applyBulkEdit, bulkColumns, bulkCommit, bulkResult, maxBulkRows } from '../bulkEdit'
import { formulaContext, localToday } from '../onDemandFormula'
import { applyOnDemandReplace, distinctValues, onDemandReplaceCommit, onDemandReplacePlan, replaceError, replaceMessage, replaceableColumns } from '../replaceValues'
import { prepareTable, useSchedules, viewerChoice } from '../publishRun'
import { TemplateDialog, UploadDialog } from '../components/BulkUploadDialogs'
import { applyUpload, uploadCommit, uploadName, uploadResult, type UploadDone, type UploadPlan } from '../bulkUpload'
import { StartFromFileDialog, type StartFile } from '../components/StartFromFileDialog'
import { startCommit, withNewColumns, type StartDraft } from '../startFromFile'
import { askConfirm } from '../confirm'
import { ColumnsDialog } from './OnDemandColumnsDialog'
import { ConvertDialog, PageNameDialog, RemovePageDialog } from './OnDemandPageDialogs'
import { BulkEditDialog, LockBadge, RemoveRowDialog, RowDrawer, formulaColumn, lockedText } from './OnDemandRowDrawer'
import { eyebrowOf, inBackground, recordRemoved, rowLabel } from './OnDemandShared'



// OND-03…OND-07 One On-Demand page (CoNQ, or one added under On-Demand): a work table in the shared DataTable — one
// column per configured column, search, sort, the row count and Export. OND-27: a click on a row (or Enter / Space on it)
// opens the row in a drawer from the right — its ID, key, who added it and when, every value with its column's
// description, and its History; Edit there (and ＋ Add row, an empty drawer) turns the values into fields. OND-28: every
// change is saved to Git at once — the drawer's Save to Git, Remove row (after a pop-up), Set up columns…, Rename page…
// and each Insights change — through the queued, merged save of GIT-17, its progress and result in Background jobs (§8);
// no unsaved-changes bar. Add, rename and remove a page with the setup right. OND-11: two tabs, Data (the table)
// and Insights (charts and tables from its rows, src/pages/OnDemandInsights.tsx), the choice remembered per page.
// OND-19…25: each row's readable ID (given when the row is saved), who added it and when, its update log (History in
// the drawer, Last updated by / on as columns hidden at first); Long text and Currency columns; a description per column.
// me: who is editing — the viewer's work email, else their name (OND-20).
// PGB-01: kind — a Table page has the Data table only; a Table + Insights page (CoNQ and every page from before the
// page builder) has both tabs. PGB-09…PGB-11: the rights follow the role rights (CON-103) or a co-ownership of the page
// or its group (menu-layout.json); Add page… opens the shared Add page pop-up (PGB-05).
// OND-63…OND-67: dataMode — the viewer's Live | Sample toggle of the page (src/useDataMode.ts); in Sample the store gives
// the page with its sample rows, every change is disabled with the reason and exports are marked.
// OND-73…OND-79, OND-90: publisherName — the name a published interactive HTML file says it was published by.
// TVL-15: embedded — the page shown as an owners' tab of Tool Validations: no page frame, and nothing of the menu (＋ Add
// page…, Rename page…, Hide page, Delete page… and the hidden-page notice): the tab is renamed, moved and removed on
// Tool Validations → Setup → Tabs.
// OND-136: startFile — the file chosen in Add page → Start from a file, read there: the Start from a file pop-up opens
// with it when the new page opens (onStartFileUsed: it is handed over once).
export function OnDemandPage({ git, store, pageId, me, onOpen, kind = 'table-insights', menu, viewer, addPageReason = '', onAddPage, views, dataMode, publisherName = '', embedded = false, startFile, onStartFileUsed }: { git: GitStorage; store: OnDemandStore; pageId: string; me: string; onOpen: (id: string) => void; kind?: PageKind; menu: MenuLayoutStore; viewer: Viewer; addPageReason?: string; onAddPage: () => void; views?: PersonalViewsStore; dataMode?: DataModeStore; publisherName?: string; embedded?: boolean; startFile?: StartFile; onStartFileUsed?: () => void }) {
  // OND-39: the page with its hidden rows (listed only with Show hidden rows); the Insights get it without them.
  const listed = store.pages.find((entry) => entry.id === pageId) ?? store.pages[0]
  const page = (listed && store.full(listed.id)) || listed
  const [showHidden, setShowHidden] = useState(() => { try { return (JSON.parse(localStorage.getItem(showHiddenKey) ?? '[]') as string[]).includes(pageId) } catch { return false } })
  const toggleHiddenRows = (on: boolean) => { setShowHidden(on); try { const list = (JSON.parse(localStorage.getItem(showHiddenKey) ?? '[]') as string[]).filter((id) => id !== pageId); localStorage.setItem(showHiddenKey, JSON.stringify(on ? [...list, pageId] : list)) } catch { /* this visit only */ } }
  const [search, setSearch] = useState('')
  // UI-29: the rows the table shows (search, column filters, closed groups left out), for the Edit button's Previous / Next.
  const shownRef = useRef<OnDemandRow[]>([])
  // OND-27: the row open in the drawer (by id; a new row until it is saved), the rows in the order shown when it was
  // opened (‹ ›), and whether it opens for editing.
  const [drawer, setDrawer] = useState<{ id: string; order: string[]; draft?: OnDemandRow; edit: boolean } | null>(null)
  const [removing, setRemoving] = useState<OnDemandRow | null>(null)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [pageDialog, setPageDialog] = useState<'rename' | 'remove' | 'rights' | null>(null)
  // OND-73, OND-90: the Publish interactive HTML pop-up, and the page's schedule on this computer (its last failure shown, OND-79).
  const [publishing, setPublishing] = useState(false)
  // OND-100: the Replace… pop-up (a value of one column replaced in every row that holds it).
  const [replacing, setReplacing] = useState(false)
  // OND-160…OND-163: the rows ticked for Edit selected rows (their ids), and its pop-up.
  const [selected, setSelected] = useState<string[]>([])
  const [bulkEditing, setBulkEditing] = useState(false)
  useEffect(() => { setSelected([]); setBulkEditing(false) }, [pageId])
  // OND-103…OND-108: the Download Excel template and Upload Excel pop-ups (bulk upload).
  const [bulk, setBulk] = useState<'template' | 'upload' | null>(null)
  // OND-136: the Start from a file pop-up — with the file chosen in Add page, or to choose one here.
  const [starting, setStarting] = useState<{ file?: StartFile } | null>(() => startFile ? { file: startFile } : null)
  const handedOver = useRef(false)
  useEffect(() => { if (startFile && !handedOver.current) { handedOver.current = true; onStartFileUsed?.() } }, [startFile, onStartFileUsed])
  const schedule = useSchedules()[pageId]
  const block = useWriteBlock(), can = useCan()
  // OND-07: what may be changed — the rights of the viewer's roles, a Git token that can save, no synthetic sample.
  const gitReason = !git.connected ? 'Connect Git storage (My settings → Connections) to change the On-Demand pages; they are shared through Git.' : git.readOnly ? 'View only: your Git token can read but not save.' : git.isSample ? 'Synthetic sample data is loaded. Saving to Git is disabled.' : ''
  // OND-66: in Sample nothing of the page is saved — rows, columns, charts, its name, converting or deleting it.
  const sample = isSamplePage(page)
  const sampleBlock = sample && page ? sampleReason(page.name) : ''
  const rights = page ? pageRights(viewer, menu.layout, page.id) : { setup: false, rows: false, owner: false, editAll: false, anyRow: false }
  // PGR-02, PGR-03: who adds rows is the page's own setting (its owners decide, in the page's settings).
  const contributeMode = page ? contributeOf(placementOf(menu.layout, page.id)) : 'everyone'
  const rowsReason = gitReason || sampleBlock || (rights.rows ? '' : viewer.readOnly ? block.noteFor('on this page', 'ondemand.edit') : `Only the owners${contributeMode === 'named' ? ' and the contributors named' : ''} of ${page?.name ?? 'this page'} add rows here (its owners set who contributes in the page's settings).`)
  const setupReason = gitReason || sampleBlock || (rights.setup ? '' : block.noteFor('on this page', 'ondemand.setup'))
  const canRows = !rowsReason, canSetup = !setupReason
  // PGB-07: renaming and removing the page is a change of the menu: a Tool Owner, a co-owner of its group, or in
  // On-Demand a role allowed "Set up On-Demand pages".
  const menuReason = gitReason || sampleBlock || (page ? pageMenuReason(viewer, menu.layout, page.id) : '')
  // PGB-19, PGB-20: hide / show the page (Tool Owner, its or its group's co-owners, in On-Demand "Set up On-Demand
  // pages"); delete it with its files — the Tool Owner only.
  const hidingReason = gitReason || (page ? hideReason(viewer, menu.layout, page.id) : '')
  const removeReason = gitReason || sampleBlock || deleteReason(viewer)
  // OND-73, OND-75, OND-90: publishing the page as an interactive HTML file — the Tool Owner and the page's (or its
  // group's) co-owners; never from Sample.
  const publishReason = !page ? '' : sample ? `Switch ${page.name} to Live to publish: sample rows are never published.` : viewer.manager || rights.owner ? '' : `Only the Tool Owner and the co-owners of ${page.name} publish it as an interactive HTML file.`
  const hidden = page ? isHidden(menu.layout, page.id) : false
  // PGR-05: the page's owners (and the Tool Owner) set its owners and contributors here, without Admin.
  const rightsReason = gitReason || (viewer.readOnly ? 'Read only: the access roles are not loaded yet.' : viewer.viewingAs ? 'Read only while viewing as someone else.' : viewer.manager || rights.owner ? '' : `Only the owners of ${page?.name ?? 'this page'} (and the Tool Owner) change who owns it and who contributes.`)
  const toggleHidden = () => { if (!page) return; const next = !hidden; void inBackground(`${next ? 'Hide' : 'Show'} page · ${page.name}`, async () => { const saved = await menu.save(setHidden(menu.layout, page.id, next, store.pages.map((entry) => entry.id)), `Pages & menu: ${next ? 'hide' : 'show'} the page ${page.name}`); return { value: saved, text: `${next ? 'Hidden from the menu, Home and search for everyone; its data stays in Git.' : 'Shown in the menu again.'} ${menu.path}` } }).catch(() => undefined) }
  const blocked = [...(rights.rows ? [] : ['ondemand.edit' as const]), ...(rights.setup ? [] : ['ondemand.setup' as const])]
  const rows = useMemo(() => page ? filterRows(showHidden ? page : withoutHidden(page), search) : [], [page, search, showHidden])
  // OND-35: the row locks of a row-file page — listed when the page opens, when the drawer opens a row and on the
  // open-app check (GIT-18).
  const locking = useRowLocks(git, page, me, store.lockSettings.timeoutMinutes)
  const refreshLocks = locking.refresh
  const drawerRow = drawer?.id
  useEffect(() => { if (drawerRow) void refreshLocks() }, [drawerRow, refreshLocks])
  // OND-101: the row locks are read again when Replace… opens, so its preview skips the rows being edited now.
  useEffect(() => { if (replacing) void refreshLocks() }, [replacing, refreshLocks])
  // OND-106: and when Upload Excel… opens, so its preview skips the rows being edited now.
  useEffect(() => { if (bulk === 'upload') void refreshLocks() }, [bulk, refreshLocks])
  const [converting, setConverting] = useState(false)
  // OND-62: the suggestion to convert a large single-file page, dismissed per page and person in this browser.
  const hintKey = `${me}|${pageId}`
  const [hintDismissed, setHintDismissed] = useState(() => readList(convertHintKey).includes(hintKey))
  const dismissHint = () => { setHintDismissed(true); try { localStorage.setItem(convertHintKey, JSON.stringify([...readList(convertHintKey).filter((entry) => entry !== hintKey), hintKey].slice(-200))) } catch { /* this visit only */ } }
  const singleFile = Boolean(page && page.storage !== 'rows' && hasTable(kind))
  const fileBytes = useMemo(() => page && singleFile ? pageFileBytes(page) : 0, [page, singleFile])
  // A lock is shown until it expires (checked every 30 seconds).
  const clock = useNow()
  const now = clock.getTime()
  // GIT-18: what Load the newer data would drop: the columns or the name being set up (a change kept after a failed
  // save stays: it is applied on top of the page read again).
  useUnsavedEdit(!page ? false : columnsOpen ? `the columns you are setting up on ${page.name}` : starting ? `the columns you are starting from a file on ${page.name}` : pageDialog === 'rename' ? `the new name of ${page.name}` : false)
  // PGB-33…PGB-38: the page's own tabs, ＋ Add insights… and ＋ Add tab… (not on a page shown as a tab).
  const tabsUi = usePageTabs({ page, embedded, onOpen })
  // OND-150: the Formula columns computed for the rows shown — TODAY() is the viewer's date (checked every 30 seconds).
  const today = localToday(clock)
  const pageColumns = page?.columns, lookups = page?.[pageLookups]
  const formulas = useMemo(() => formulaContext(pageColumns ?? [], today, lookups), [pageColumns, today, lookups])
  if (!page) return <Page><EmptyState title="No On-Demand page yet." /></Page>
  const placement = placementOf(menu.layout, page.id)
  const groupName = findGroup(menu.layout, placement.group)?.name ?? 'On-Demand'
  const owners = [...placement.owners, ...(findGroup(menu.layout, placement.group)?.acceptsPages ? findGroup(menu.layout, placement.group)!.owners : [])]
  const queue = store.queue(page.id)
  const pending = store.pending(page.id)
  const rowFiles = page.storage === 'rows'
  // OND-120: where the page is kept in Git now (named after the page; looked up again after each save, OND-124).
  const path = store.filePath(page.id)
  // OND-35: on a row-file page a row another person is editing cannot be edited or removed here (viewing stays free);
  // the lock names the editor by their work email, so Edit needs one. OND-38: the Tool Owner and the page's co-owners
  // (also a co-owner of its group, who holds the page's rights, PGB-10) may release a stuck lock.
  const holderOf = (row: OnDemandRow) => locking.active && row.key ? heldBy(locking.locks[row.key]?.lock, me, now) : null
  const timeoutMinutes = store.lockSettings.timeoutMinutes
  const lockReason = (row: OnDemandRow) => { const lock = holderOf(row); return lock ? lockedText(lock, rowId(page, row) || row.key || 'this row', timeoutMinutes) : '' }
  const meReason = rowFiles && !me ? 'Read your work email from your token (My settings) to edit rows of this page: the row lock names who is editing.' : ''
  const editRowsReason = rowsReason || meReason
  // UI-83: the reason of a disabled ＋ Add row that no Notice or WriteBlocked line above the table says already.
  const addRowWhy = gitReason || sampleBlock || (!rights.rows && viewer.readOnly) ? '' : editRowsReason
  // PGR-04: a contributor changes, hides and shows the rows they added; the owners change anyone's.
  const rowReason = (row: OnDemandRow) => editRowsReason || (rights.anyRow || ownRow(row, me) ? '' : `You can change the rows you added; this row was added by ${row.addedBy || 'someone else'}. The owners of ${page.name} change anyone's rows.`)
  const isNewRow = (row: OnDemandRow) => !page.rows.some((entry) => entry.id === row.id)
  const ownersOnly = rights.editAll ? '' : `Only the owners of ${page?.name ?? 'this page'} change many rows at once; you can change the rows you added one by one.`
  const canRelease = !gitReason && !viewer.readOnly && (viewer.manager || rights.owner)
  // OND-32: Convert to row files — a Tool Owner, on a table page in Git that is still one file.
  const convertReason = gitReason || sampleBlock || (!store.inGit(page.id) ? `${page.name} is not in Git yet.` : viewer.manager ? '' : 'Only a Tool Owner (“Manage pages and menu groups”) converts a page to row files.')
  const showConvert = !rowFiles && hasTable(kind) && (viewer.manager || rights.setup)
  // OND-62: only the Tool Owner, who can convert, sees the suggestion; everyone else nothing.
  const suggestConvert = showConvert && viewer.manager && !convertReason && !hintDismissed && suggestRowFiles(page.rows.length, fileBytes)
  const resultText = (saved: QueuedOutcome, what = '') => `${outcomeText(saved)} ${store.filePath(page.id)}${what ? ` — ${what}` : ''}${saved.commitUrl ? ` — ${saved.commitUrl}` : ''}`

  // OND-28: one change of the page saved to Git at once, as a Background job (§8): "Saving to Git…", then its result.
  const saveChange = (what: string, change: (page: PageFile) => PageFile, message: string, keep = '') => inBackground(`Save to Git · ${page.name} · ${what}`, async () => {
    const saved = await store.update(page.id, change, message, { keep })
    return { value: saved, text: resultText(saved) }
  })
  // The drawer's Save to Git: the row added or changed, its log entry and (a new row) its ID given in this save.
  async function saveRow(row: OnDemandRow, isNew: boolean) {
    const action = isNew ? 'add' : 'update'
    const named = rowSave(store.stored(page.id) ?? page, row, action, { by: me })
    // A new row's key is made once, so the commit message names the key the row is saved with (OND-18).
    const keyed = { ...row, key: row.key ?? named.page.rows.find((entry) => entry.id === row.id)?.key }
    const known = page.rows.find((entry) => entry.id === row.id) ?? row
    return inBackground(`Save to Git · ${page.name} · ${isNew ? 'add row' : `row ${rowId(page, known) || known.key || ''}`}`, async () => {
      const saved = await store.update(page.id, (base) => rowSave(base, keyed, action, { by: me }).page, named.message)
      const after = saved.page.rows.find((entry) => entry.id === row.id)
      return { value: saved, text: resultText(saved, after ? `${isNew ? 'added' : 'updated'} ${rowId(saved.page, after) || after.key}` : '') }
    })
  }
  // OND-40: Delete row (the Tool Owner, a hidden row only): the row goes for good; its number is never given again.
  async function removeRowNow(row: OnDemandRow) {
    const { message } = rowSave(store.stored(page.id) ?? page, row, 'delete')
    await inBackground(`Delete row · ${page.name} · ${rowId(page, row) || row.key || rowLabel(page, row)}`, async () => {
      const saved = await store.update(page.id, (base) => rowSave(base, row, 'delete').page, message)
      return { value: saved, text: resultText(saved, `deleted ${rowId(page, row) || row.key || ''}`) }
    })
    if (drawer?.id === row.id) setDrawer(null)
  }
  // OND-39: Hide row / Show row — a change of the row, saved at once like an edit (its History says who and when).
  const hideRowNow = (row: OnDemandRow, hide: boolean) => {
    const action = hide ? 'hide' : 'show'
    const { message } = rowSave(store.stored(page.id) ?? page, row, action, { by: me })
    return inBackground(`${hide ? 'Hide' : 'Show'} row · ${page.name} · ${rowId(page, row) || row.key || rowLabel(page, row)}`, async () => {
      const saved = await store.update(page.id, (base) => rowSave(base, row, action, { by: me }).page, message)
      return { value: saved, text: resultText(saved, `${hide ? 'hidden' : 'shown'} ${rowId(page, row) || row.key || ''}`) }
    })
  }
  // OND-100…OND-102 Replace…: the right to edit the page's rows (OND-07, PGB-09, PGB-10); fails closed — without Git
  // that can save, in Sample, while viewing as someone else, before the roles are loaded, or without such a right.
  const replaceColumns = replaceableColumns(page)
  const replaceReason = editRowsReason || ownersOnly || (viewer.viewingAs ? 'Read only while viewing as someone else: nothing is saved. Exit View as to replace values.' : '') || (!page.columns.length ? 'The page has no columns yet.' : !replaceColumns.length ? 'The page has no Text, Long text, Dropdown or Multi-select column.' : !page.rows.some((row) => !row.hidden) ? 'The page has no rows.' : '')
  // OND-101: rows being edited by someone else (row locks, OND-35) are skipped and counted; hidden rows are left as they are.
  const lockedKeys = new Set(page.rows.flatMap((row) => row.key && holderOf(row) ? [row.key] : []))
  const replaceLabel = (row: OnDemandRow) => rowId(page, row) || row.key || rowLabel(page, row)
  async function replaceNow(columnId: string, find: string, to: string) {
    const column = page.columns.find((entry) => entry.id === columnId)
    if (!column) return
    const preview = onDemandReplacePlan(page, columnId, find, to, { locked: lockedKeys })
    let done = { changed: 0, locked: 0 }
    await inBackground(`Replace · ${page.name} · ${column.name}`, async () => {
      const saved = await store.update(page.id, (base) => { const next = applyOnDemandReplace(base, columnId, find, to, { by: me, locked: lockedKeys }); done = next; return next.page }, onDemandReplaceCommit(page, column.name, find, to, preview.changes.length))
      return { value: saved, text: resultText(saved, `${replaceMessage(find, to, column.name)}: ${done.changed} row${done.changed === 1 ? '' : 's'}${done.locked ? `; ${done.locked} row${done.locked === 1 ? '' : 's'} being edited by someone else skipped` : ''}`) }
    })
    setReplacing(false)
  }
  // OND-103: the template — any viewer of a page with columns; not in Sample (made-up rows with real-looking IDs must
  // never come back as updates). OND-107: Upload Excel… — the right to edit the page's rows, failing closed as Replace….
  const templateReason = sample ? `Switch ${page.name} to Live to download its template: sample rows are made up.` : !page.columns.length ? 'The page has no columns yet.' : ''
  const uploadReason = editRowsReason || ownersOnly || (viewer.viewingAs ? 'Read only while viewing as someone else: nothing is saved. Exit View as to upload.' : '') || (!page.columns.length ? 'The page has no columns yet: start it with Start from a file… or Set up columns….' : '')
  // OND-160: Edit selected rows — the right to edit the page's rows; the owners tick any row, a contributor the rows they
  // added (PGR-04); a row being edited by someone else cannot be ticked. Not in Sample, not while viewing as someone else.
  const selectReason = editRowsReason || (viewer.viewingAs ? 'Read only while viewing as someone else.' : '') || (!bulkColumns(page).length ? 'The page has no column to set.' : '')
  const selectable = !selectReason
  const tickBlock = (row: OnDemandRow) => rowReason(row) || lockReason(row) || (row.hidden ? 'This row is hidden: show it first.' : '')
  const chosen = selected.filter((id) => page.rows.some((row) => row.id === id))
  async function bulkNow(values: Record<string, OnDemandValue>) {
    const ids = [...chosen], fields = bulkColumns(page).filter((column) => column.id in values).map((column) => column.name)
    let done = { changed: [] as string[], same: 0, skipped: [] as ReturnType<typeof applyBulkEdit>['skipped'] }
    await inBackground(`Edit selected rows · ${page.name}`, async () => {
      const saved = await store.update(page.id, (base) => { const next = applyBulkEdit(base, ids, values, { by: me, locked: lockedKeys, mayChange: (row) => rights.anyRow || ownRow(row, me) }); done = next; return next.page }, bulkCommit(page, fields, ids.length))
      return { value: saved, text: resultText(saved, bulkResult(done, fields)) }
    })
    setBulkEditing(false); setSelected([])
  }
  // OND-140, OND-141, OND-142: columns of the file that the page does not have are added in the same save — ticked in the pop-up,
  // with the right of Set up columns (the page's setup right); the new columns go after the page's own, applied to the
  // page as it is in Git when the save runs.
  async function uploadNow(plan: UploadPlan, fileName: string, added: StartDraft[] = []) {
    let done: Omit<UploadDone, 'page'> = { added: 0, updated: 0, locked: 0, missing: 0 }
    await inBackground(`Bulk upload · ${page.name} · ${fileName}`, async () => {
      const saved = await store.update(page.id, (base) => { const next = applyUpload(withNewColumns(base, added), plan, { by: me, fileName, locked: lockedKeys }); done = next; return next.page }, uploadCommit(page, fileName, plan, added.length))
      return { value: saved, text: resultText(saved, `${uploadResult(done, plan.errors.length)}${added.length ? `; ${added.length} column${added.length === 1 ? '' : 's'} added: ${added.map((draft) => draft.name.trim()).join(', ')}` : ''}`) }
    })
    setBulk(null)
  }
  // OND-136, OND-139: Start from a file… — a page without columns, the right of Set up columns (OND-07), failing closed as
  // Upload Excel…: also while viewing as someone else and, on a page of row files, without a work email (the rows' log).
  const startReason = setupReason || meReason || (viewer.viewingAs ? 'Read only while viewing as someone else: nothing is saved. Exit View as to start from a file.' : '')
  async function startNow(drafts: StartDraft[], plan: UploadPlan, fileName: string) {
    let done: Omit<UploadDone, 'page'> = { added: 0, updated: 0, locked: 0, missing: 0 }
    await inBackground(`Start from a file · ${page.name} · ${uploadName(fileName)}`, async () => {
      const saved = await store.update(page.id, (base) => { const next = applyUpload(withNewColumns(base, drafts), plan, { by: me, fileName }); done = next; return next.page }, startCommit(page, uploadName(fileName), drafts.length, plan.added.length))
      return { value: saved, text: resultText(saved, `${drafts.length} column${drafts.length === 1 ? '' : 's'} added, ${uploadResult(done, plan.errors.length)}`) }
    })
    setStarting(null)
  }
  const canDelete = !gitReason && !sample && viewer.manager && !viewer.readOnly
  const hiddenCount = page.rows.filter(isRowHidden).length
  const visibleCount = page.rows.length - hiddenCount
  const retry = () => inBackground(`Retry · ${page.name}`, async () => { await store.retry(page.id); return { value: null, text: `Saved to Git. ${store.filePath(page.id)}` } }).catch(() => undefined)

  const onSave = <small className="muted" title="Given when the row is saved to Git">on save</small>
  const open = (row: OnDemandRow, shown: OnDemandRow[], edit = false) => setDrawer({ id: row.id, order: shown.map((entry) => entry.id), edit })
  const columns: DataColumn<OnDemandRow>[] = [
    // OND-19: the readable ID, given when the row is saved to Git (sorted by its number).
    // OND-132: Group by and Filter by column use each value as shown; the ID and the key are filtered, not grouped (one row each).
    { id: 'od-id', label: 'ID', groupable: false, shown: (row) => rowId(page, row), value: (row) => row.seq ?? Number.MAX_SAFE_INTEGER, exportValue: (row) => rowId(page, row), render: (row) => { const lock = holderOf(row); return <>{row.seq ? <code className="od-key">{rowId(page, row)}</code> : onSave}{row.hidden && <>{' '}<Pill tone="neutral">Hidden</Pill></>}{lock && <>{' '}<LockBadge lock={lock} /></>}</> } },
    // OND-18: the row's key, made when the row is added; rows from before keys get theirs on their next save.
    { id: 'od-key', label: 'Key', groupable: false, value: (row) => row.key ?? '', render: (row) => row.key ? <code className="od-key">{row.key}</code> : onSave },
    ...page.columns.map((column): DataColumn<OnDemandRow> => column.type === 'formula' ? formulaColumn(column, formulas) : ({
      id: column.id, label: column.name, hint: column.description, align: column.type === 'number' || column.type === 'currency' ? 'right' : undefined,
      value: (row) => cellSortValue(column, row.cells[column.id]),
      // OND-132: a Multi-select row is in the group of each of its values; a Date and a Currency as shown ("1,200.00 EUR").
      shown: (row) => column.type === 'multi' ? valuesOf(row.cells[column.id]) : displayText(column, row.cells[column.id]),
      filterOptions: hasOptions(column.type) ? column.options : undefined,
      exportValue: (row) => column.type === 'currency' ? displayText(column, row.cells[column.id], machineNumbers) : cellSortValue(column, row.cells[column.id]),
      title: (row) => { const text = cellText(row.cells[column.id]); return text.length > 40 ? text : undefined },
      render: (row) => { const value = row.cells[column.id], problem = cellProblem(column, value); return <>{column.type === 'longtext' ? <span className="od-long">{cellText(value)}</span> : displayText(column, value)}{problem && <>{' '}<small className="od-flag" title={`Kept as it was: ${problem} of “${column.name}”`}>{problem}</small></>}</> },
    })),
    // OND-20, OND-21: who added the row and when (in the viewer's time zone; exported in UTC); the last change, hidden at first.
    { id: 'od-added-by', label: 'Added by', value: (row) => row.addedBy ?? '', render: (row) => row.addedBy || <span className="muted">—</span> },
    { id: 'od-added-on', label: 'Added on', firstSortDesc: true, shown: (row) => row.addedAt ? formatDateTime(row.addedAt) : '', value: (row) => row.addedAt ?? '', render: (row) => row.addedAt ? formatDateTime(row.addedAt) : <span className="muted">—</span> },
    { id: 'od-updated-by', label: 'Last updated by', defaultHidden: true, export: 'always', value: (row) => lastUpdate(row)?.by ?? '', render: (row) => lastUpdate(row)?.by || <span className="muted">—</span> },
    { id: 'od-updated-on', label: 'Last updated on', defaultHidden: true, export: 'always', firstSortDesc: true, shown: (row) => { const last = lastUpdate(row); return last ? formatDateTime(last.at) : '' }, value: (row) => lastUpdate(row)?.at ?? '', render: (row) => { const last = lastUpdate(row); return last ? formatDateTime(last.at) : <span className="muted">—</span> } },
    // OND-27: Edit opens the row's drawer for editing; OND-39: Hide (Show for a hidden row) saves at once.
    { id: '@actions', label: 'Actions', sortable: false, export: false, render: (row) => <span className="button-row nowrap">
      <button type="button" className="ghost" disabled={Boolean(rowReason(row) || lockReason(row))} title={rowReason(row) || lockReason(row) || undefined} aria-label={`Edit row ${rowLabel(page, row)}`} onClick={() => open(row, shownRef.current.length ? shownRef.current : rows, true)}>Edit</button>
      <button type="button" className="text-button" disabled={Boolean(rowReason(row) || lockReason(row))} title={rowReason(row) || lockReason(row) || undefined} aria-label={`${row.hidden ? 'Show' : 'Hide'} row ${rowLabel(page, row)}`} onClick={() => void hideRowNow(row, !row.hidden).catch(() => undefined)}>{row.hidden ? 'Show' : 'Hide'}</button>
    </span> },
  ]

  // OND-28: no unsaved-changes bar — the save queue of the page (waiting saves, a save kept after the retries with Retry)
  // and, only when a save failed before it was queued, the change kept here with Retry and Discard. On both tabs.
  const saveBar = <>
    <SaveQueueStatus state={queue} onRetry={() => void retry()} />
    {pending.length > 0 && <Notice tone="warning" className="od-pending">Not saved to Git: {pending.length === 1 ? `the change to the ${pending[0].label}` : `${pending.length} changes`} of {page.name}, kept here — {pending[pending.length - 1].error}{' '}
      <span className="button-row"><button type="button" className="ghost" onClick={async () => { if (await askConfirm({ eyebrow: eyebrowOf(page), title: `Discard the changes to ${page.name}?`, body: `The changes to ${page.name} that are not saved to Git are discarded.`, action: 'Discard changes', danger: true })) store.discard(page.id) }}>Discard</button><button type="button" className="primary" onClick={() => void retry()}>Retry</button></span>
    </Notice>}
  </>
  const current = drawer ? page.rows.find((entry) => entry.id === drawer.id) ?? drawer.draft : undefined
  const step = (by: number) => { if (!drawer) return; const at = drawer.order.indexOf(drawer.id) + by; const id = drawer.order[at]; if (id && page.rows.some((entry) => entry.id === id)) setDrawer({ ...drawer, id, draft: undefined, edit: false }) }

  // OND-63: the Live | Sample toggle (UI-STANDARDS §7, a segmented control), first in the page actions.
  const mode = dataMode?.modeOf(page.id) ?? 'live'
  const modeToggle = dataMode && <div className="view-switch od-data-mode" role="group" aria-label={`Data shown on ${page.name}`} title="Live: the page’s rows from Git. Sample: 50 made-up rows from its columns, for you only — nothing is saved.">
    <span>Data</span>
    <div className="segmented">{(['live', 'sample'] as const).map((value) => <button key={value} type="button" aria-pressed={mode === value} onClick={() => { if (value !== mode) { setDrawer(null); dataMode.setMode(page.id, value) } }}>{value === 'live' ? 'Live' : 'Sample'}</button>)}</div>
  </div>

  return <ExportNoteContext.Provider value={sample ? sampleExportNote : null}><Page className="on-demand-page" embedded={embedded} intro={embedded ? undefined : placementOf(menu.layout, pageId).group === playgroundGroup ? 'A page of your own in My Playground: only you see it; it is kept in your own file in Git.' : 'A table the team sets up itself, shared with everyone through Git.'}
    // OND-61: one main action (＋ Add page… for those who may add pages), the others in the page's ⋯ menu — each
    // disabled item with its reason as its tooltip, Delete page… in the danger colour.
    actions={<>{modeToggle}<ViewActions label={`page ${page.name}`} primary={embedded || gitReason || addPageReason ? undefined : <button type="button" className="ghost" onClick={onAddPage}>＋ Add page…</button>} items={[
      ...(!embedded && (gitReason || addPageReason) ? [{ key: 'add', label: '＋ Add page…', disabled: true, title: gitReason || addPageReason }] : []),
      ...(embedded ? [] : [
        { key: 'rename', label: 'Rename page…', disabled: Boolean(menuReason), title: menuReason || undefined, onClick: () => setPageDialog('rename') },
        { key: 'rights', label: 'Page rights…', disabled: Boolean(rightsReason), title: rightsReason || 'Who owns the page and who contributes to it', onClick: () => setPageDialog('rights') },
        { key: 'hide', label: hidden ? 'Show page' : 'Hide page', disabled: Boolean(hidingReason), title: hidingReason || undefined, onClick: toggleHidden },
        { key: 'delete', label: 'Delete page…', danger: true, disabled: Boolean(removeReason), title: removeReason || undefined, onClick: () => setPageDialog('remove') },
      ]),
      ...tabsUi.items,
      { key: 'template', label: 'Download Excel template…', disabled: Boolean(templateReason), title: templateReason || 'An Excel file of the page’s columns with drop-down lists and checks, to fill and upload', onClick: () => setBulk('template') },
      { key: 'upload', label: 'Upload Excel…', disabled: Boolean(uploadReason), title: uploadReason || 'Add and update rows from the filled template, after a preview', onClick: () => setBulk('upload') },
      { key: 'replace', label: 'Replace…', disabled: Boolean(replaceReason), title: replaceReason || 'Replace a value of one column in every row that holds it', onClick: () => setReplacing(true) },
      { key: 'publish', label: 'Publish interactive HTML…', disabled: Boolean(publishReason), title: publishReason || undefined, onClick: () => setPublishing(true) },
      ...(showConvert ? [{ key: 'convert', label: 'Convert to row files…', disabled: Boolean(convertReason), title: convertReason || undefined, onClick: () => setConverting(true) }] : []),
      ...(git.connected ? [{ key: 'reload', label: '↻ Reload from Git', onClick: async () => { if (pending.length && !(await askConfirm({ eyebrow: eyebrowOf(page), title: `Discard the changes to ${page.name}?`, body: `The changes to ${page.name} that are not saved to Git are discarded.`, action: 'Discard changes', danger: true }))) return; store.discard(page.id); void store.reload() } }] : []),
    ]} /></>}>
    {/* OND-65: the banner of a page in Sample — on both tabs, above everything else. */}
    {sample && <Notice tone="warning" className="od-sample-banner"><strong>{sampleNotice}.</strong> You see {sampleRowCount} made-up rows generated from the columns of {page.name} — only you, here, in the Insights and in the On-Demand Dashboards that read {page.name}. Changes, charts and the page setup cannot be saved, and exports are marked “Sample”. Choose <strong>Live</strong> to see and change the real rows.</Notice>}
    {schedule && schedule.mode !== 'off' && schedule.lastOk === false && <Notice tone="warning" className="od-publish-failed">The scheduled publish of {page.name}{schedule.lastRun ? ` at ${formatDateTime(schedule.lastRun)}` : ''} failed: {schedule.lastText} {!publishReason && <button type="button" className="ghost" onClick={() => setPublishing(true)}>Publish interactive HTML…</button>}</Notice>}
    {suggestConvert && !sample && <Notice tone="info" className="od-convert-hint">This page has {formatInteger(page.rows.length)} rows; converting it to row files keeps it fast and lets several people edit at once.{' '}<button type="button" className="ghost" onClick={() => setConverting(true)}>Convert to row files…</button>{' '}<button type="button" className="text-button" onClick={dismissHint}>Dismiss</button></Notice>}
    {gitReason && <Notice tone={git.isSample ? 'warning' : 'info'}>{gitReason}{!git.connected && store.inGit(page.id) ? ' The page last loaded in this browser is shown.' : ''}</Notice>}
    {store.errors.map((error) => <Notice key={error} tone="error">On-Demand: {error}</Notice>)}
    {hidden && !embedded && <Notice tone="info" className="od-hidden-note">{page.name} is hidden: it is not in the menu, on Home or in search for anyone. Its rows stay in Git and dashboards keep reading them; it opens from Admin → Pages & reports → Menu groups & pages.{!hidingReason && <>{' '}<button type="button" className="ghost" onClick={toggleHidden}>Show page</button></>}</Notice>}
    {store.loaded && !store.inGit(page.id) && <Notice tone="info">{page.name} is not in Git yet: it is created with its first save to Git.</Notice>}
    {tabsUi.notice}
    <OlderCopies store={store} git={git} viewer={viewer} id={page.id} name={page.name} />
    {locking.active && git.lockFallback && <Notice tone="info">Row locks are kept in the folder locks/ of the data branch: the data repository did not allow a branch “locks”. They work the same.</Notice>}
    {locking.error && <Notice tone="warning">The row locks of {page.name} could not be read ({locking.error}). Who is editing a row is not shown; two edits of the same row are still merged field by field.</Notice>}
    {tabsUi.wrap((() => { const table = <TablePanel className="od-panel" eyebrow={groupName.toUpperCase()} title={page.name} detail={page.description || undefined}
      info={<>Click a row (or press Enter on it) to open it on the right: its ID, key, who added it and when, every value with its column’s description, and its History; Edit there changes it, and Save to Git saves it for everyone at once. Each column has a type — Text, Long text (a paragraph), Number, Currency (an amount and its currency), Date, Dropdown (one value) or Multi-select with the options of its list — and may have a description (ⓘ on its heading) saying how or what to fill. A value that no longer fits its column (an option removed, the type changed) is kept and marked, e.g. “not in the list”, until it is changed. Every row gets a readable ID such as {page.keyPrefix}-0001 when it is saved to Git, and records who added it and when; every saved change is logged in the row’s History (who, when, what changed — the last {maxLog}). Last updated by / on can be shown with Column options. The export holds the IDs, values, Added by / on and Last updated by / on (in UTC), not the History. Every change — a row, the columns, the name, a chart — is saved to Git {rowFiles ? <>in {path} the moment it is saved: each row is its own file, so two people adding or editing rows at the same time never get in each other’s way. Edit takes the row’s lock — others see who is editing it and cannot edit that row until it is saved, cancelled or {timeoutMinutes} minutes pass without activity (the unsaved values are then kept in that browser as a draft for one day)</> : <>as {path} the moment it is saved (no separate Save to Git); two saves at the same time are merged row by row and column by column, the later one winning where both changed the same</>}.{store.history(page.id) && <> <a href={store.history(page.id)} target="_blank" rel="noreferrer">History in GitHub</a></>}{owners.length > 0 && <> Co-owners (set up the page and edit its rows): {[...new Set(owners)].join(', ')}.</>}</>}
      action={<span className="button-row">{!page.columns.length && <button type="button" className="ghost" disabled={Boolean(startReason)} title={startReason || 'Make the columns from the header of an Excel or CSV file and add its rows, after a preview'} onClick={() => setStarting({})}>Start from a file…</button>}<button type="button" className="ghost" disabled={!canSetup} title={setupReason || undefined} onClick={() => setColumnsOpen(true)}>Set up columns…</button></span>}>
      {!gitReason && <WriteBlocked reason={block.noteFor('on this page', ...blocked)} />}
      {/* OND-151: a formula that cannot be computed (a column it uses removed, a file edited by hand) is named with why. */}
      {page.columns.filter((column) => formulaProblem(page, column)).map((column) => <Notice key={column.id} tone="warning" className="od-formula-problem">The formula of “{column.name}” is not valid: {formulaProblem(page, column)} Its cells show “—”{canSetup ? '; correct it with Set up columns….' : ' until someone allowed to set up the columns corrects it.'}</Notice>)}
      {page.columns.length ? <DataTable id={`on-demand:${page.id}`} columns={columns} rows={rows} rowKey={(row) => row.id} exportName={page.name} groupFilter shownRef={shownRef}
        selection={selectable ? { selected: chosen, onChange: (keys) => setSelected(keys.slice(0, maxBulkRows)), label: (row) => rowId(page, row) || row.key || rowLabel(page, row), blocked: tickBlock } : undefined}
        onRowOpen={(row, shown) => open(row, shown)} rowLabel={(row) => `Open row ${rowId(page, row) || row.key || rowLabel(page, row)}`}
        // UI-83: the filters (search, Show hidden rows) are the table's filter line; ＋ Add row and the bulk edit of the ticked
        // rows act on the table, so they are its actions on the right — never among the filters. A reason shown nowhere
        // else (only the owners add rows, no work email) is said in visible text next to the disabled ＋ Add row.
        toolbar={<><input className="search" type="search" aria-label={`Search ${page.name}`} placeholder="Search all columns" value={search} onChange={(event) => setSearch(event.target.value)} />
          {(hiddenCount > 0 || showHidden) && <label className="check od-show-hidden"><input type="checkbox" checked={showHidden} onChange={(event) => toggleHiddenRows(event.target.checked)} />Show hidden rows ({hiddenCount})</label>}</>}
        actions={<>{chosen.length > 0 && <><button type="button" className="ghost od-bulk-edit" onClick={() => setBulkEditing(true)}>Edit selected rows ({chosen.length})…</button><button type="button" className="text-button" onClick={() => setSelected([])}>Clear selection</button></>}
          <button type="button" className="ghost od-add-row" disabled={Boolean(editRowsReason)} title={editRowsReason || undefined} onClick={() => { const draft = { id: newId('r'), cells: {} }; setDrawer({ id: draft.id, order: [], draft, edit: true }) }}>＋ Add row</button>
          {addRowWhy && <small className="muted od-add-row-why" role="note">{addRowWhy}</small>}</>}
        rowClassName={(row) => row.hidden ? 'od-row-hidden' : undefined}
        status={(shown) => `${shown} of ${showHidden ? page.rows.length : visibleCount} row${(showHidden ? page.rows.length : visibleCount) === 1 ? '' : 's'}${hiddenCount ? ` (${hiddenCount} hidden${showHidden ? ', shown' : ''})` : ''}`}
        empty={<EmptyState title={visibleCount || (showHidden && page.rows.length) ? 'No row matches the search.' : 'No rows yet.'} detail={page.rows.length ? undefined : canRows ? 'Add the first one with ＋ Add row.' : undefined} />} />
        : <EmptyState title="No columns yet." detail={canSetup ? 'Start from a file… makes them from the header of an Excel or CSV file and adds its rows; or add them with Set up columns…: a name and a type for each, and the options of a Dropdown or Multi-select.' : 'Someone allowed to set up On-Demand pages adds the columns.'} />}
      {saveBar}
    </TablePanel>
      // PGB-01: a Table page is the Data table alone; Table + Insights adds the Insights tab (OND-11).
      return kind === 'table' ? table : <ResultTabs id={`on-demand:${page.id}`} mainLabel="Data" rawLabel="Insights" rawCount={page.insights.length}
        raw={<InsightsTab page={withoutHidden(page)} canSetup={canSetup} setupReason={setupReason} blockNote={gitReason || rights.setup ? '' : block.noteFor('on this tab', 'ondemand.setup')} saveBar={saveBar} views={views}
          onChange={(next, message) => { void saveChange('insights', (base) => { const out = { ...base, insights: next.insights }; if (next.colors) out.colors = next.colors; else delete out.colors; if (next.insightFilters !== page.insightFilters) { if (next.insightFilters) out.insightFilters = next.insightFilters; else delete out.insightFilters } return out }, message ?? `${page.name}: change the charts and tables`, 'charts and tables').catch(() => undefined) }} />}
        main={table} />
    })())}
    {tabsUi.dialogs}
    {drawer && current && <RowDrawer key={drawer.draft ? drawer.draft.id : 'row'} page={page} row={current} isNew={!page.rows.some((entry) => entry.id === current.id)} startEditing={drawer.edit}
      canEdit={!(isNewRow(current) ? editRowsReason : rowReason(current))} editReason={isNewRow(current) ? editRowsReason : rowReason(current)} queueFailed={queue.failed > 0}
      locking={locking.active && current.key && page.rows.some((entry) => entry.id === current.id) ? (() => { const key = current.key; const held = locking.locks[key]; return {
        holder: holderOf(current), canRelease, timeoutMs: locking.timeoutMs,
        // OND-35: Edit takes the lock, then reads the page again (only its changed rows), so the edit starts from the row as it is in Git.
        take: async () => { const result = await locking.take(key); if (!result.ok) return result; const fresh = await store.reloadPage(page.id).catch(() => null); return { ok: true as const, row: fresh?.rows.find((entry) => entry.key === key) } }, renew: () => locking.renew(key), release: () => locking.release(key),
        releaseOther: async () => { if (!held) return; const done = await locking.releaseOther(key, held); recordJob(`ondemand:lock:${page.id}:${key}`, `Release lock · ${page.name} · ${rowId(page, current) || key}`, { text: done ? `Released the lock of ${rowId(page, current) || key} held by ${held.lock.name} since ${formatDateTime(held.lock.at)}; the row can be edited again.` : `The lock of ${rowId(page, current) || key} was already released.` }) },
        findDraft: () => locking.draft.find(key), keepDraft: (cells, base) => locking.draft.keep(key, cells, base), dropDraft: () => locking.draft.drop(key),
      } })() : undefined}
      position={drawer.draft ? null : { at: drawer.order.indexOf(current.id), of: drawer.order.length }} onStep={step}
      onSave={(row, isNew) => saveRow(row, isNew)} onRetryQueue={() => store.retry(page.id)} onHide={(hide) => hideRowNow(current, hide)} onRemove={canDelete && current.hidden ? () => setRemoving(current) : undefined}
      onClose={() => setDrawer(null)} />}
    {bulkEditing && <BulkEditDialog eyebrow={eyebrowOf(page)} page={page} rows={chosen.length} rowFiles={rowFiles} onCancel={() => setBulkEditing(false)} onSave={bulkNow} />}
    {replacing && <ReplaceDialog eyebrow={eyebrowOf(page)} columns={replaceColumns}
      values={(id) => { const column = page.columns.find((entry) => entry.id === id); return distinctValues(page.rows.filter((row) => !row.hidden).map((row) => column?.type === 'multi' ? valuesOf(row.cells[id]) : [cellText(row.cells[id])])) }}
      suggestions={(id) => { const column = page.columns.find((entry) => entry.id === id); return column && hasOptions(column.type) ? column.options : distinctValues(page.rows.filter((row) => !row.hidden).map((row) => [cellText(row.cells[id])])).map((entry) => entry.value) }}
      plan={(id, find, to) => onDemandReplacePlan(page, id, find, to, { locked: lockedKeys, label: replaceLabel })}
      check={(id, find, to) => replaceError(page.columns.find((entry) => entry.id === id), find, to)}
      note={<p className="muted">Hidden rows are not changed. Each changed row gets an entry in its History; saved to Git at once{rowFiles ? ', every changed row file in one commit' : ''}.</p>}
      onReplace={replaceNow} onCancel={() => setReplacing(false)} />}
    {bulk === 'template' && <TemplateDialog eyebrow={eyebrowOf(page)} page={page} shown={rows} mayExport={can('data.export')} onCancel={() => setBulk(null)} />}
    {bulk === 'upload' && <UploadDialog eyebrow={eyebrowOf(page)} page={page} locked={lockedKeys} rowFiles={rowFiles} setupReason={setupReason} onSave={uploadNow} onCancel={() => setBulk(null)} />}
    {starting && <StartFromFileDialog eyebrow={eyebrowOf(page)} page={page} file={starting.file} reason={startReason || (page.columns.length ? `${page.name} has columns already: add rows with ⋯ → Upload Excel….` : '')} rowFiles={rowFiles} onSave={startNow} onCancel={() => setStarting(null)} />}
    {/* OND-91: Publish now cuts the rows with the publisher's Insights filter row as it is now. */}
    {publishing && (() => { const cut = { kind: 'table' as const, choice: viewerChoice(page.id, views) }; return <PublishDialog pageId={page.id} name={page.name} cut={cut} prepare={prepareTable(page, kind, cut, publisherName || me)} onClose={() => setPublishing(false)} /> })()}
    {converting && <ConvertDialog page={page} file={path} onCancel={() => setConverting(false)} onConvert={async () => {
      await inBackground(`Convert to row files · ${page.name}`, async () => { const from = store.filePath(page.id), done = await store.convert(page.id); return { value: done, text: `Converted ${from} to ${store.filePath(page.id)} — ${done.page.rows.length} row file${done.page.rows.length === 1 ? '' : 's'}, page.json and counter.json in one commit. — ${done.commitUrl}` } })
      setConverting(false)
    }} />}
    {removing && <RemoveRowDialog page={page} row={removing} path={path} onCancel={() => setRemoving(null)} onRemove={async () => { await removeRowNow(removing); setRemoving(null) }} />}
    {columnsOpen && <ColumnsDialog page={page} onCancel={() => setColumnsOpen(false)} onSave={async (change) => { await saveChange('columns', change, `${page.name}: set up the columns`); setColumnsOpen(false) }} />}
    {pageDialog === 'rights' && <PageRightsDialog layout={menu.layout} page={page} reason={rightsReason} onCancel={() => setPageDialog(null)} onSave={async (next, what) => {
      await inBackground(what, async () => { const saved = await menu.save(next, `Pages & menu: ${what}`); return { value: saved, text: `${outcomeText(saved)} ${menu.path}` } })
      setPageDialog(null)
    }} />}
    {pageDialog === 'rename' && <PageNameDialog title="Rename the page" action="Save to Git" name={page.name} description={page.description} except={`ondemand:${page.id}`} note="Saved to Git for everyone at once." onCancel={() => setPageDialog(null)} onSave={async (name, description) => { await saveChange('rename', (base) => renamePage(base, name, description), `On-Demand: rename ${page.name} to ${name.trim()}`); setPageDialog(null) }} />}
    {pageDialog === 'remove' && <RemovePageDialog page={page} inGit={store.inGit(page.id)} path={path} onCancel={() => setPageDialog(null)} onRemove={async () => {
      await store.remove(page.id, `On-Demand: delete the page ${page.name} (${page.rows.length} rows)`)
      // PGB-07: its place in the menu goes with it.
      if (menu.layout.pages[page.id]) await menu.save(removePlacement(menu.layout, page.id), `Pages & menu: remove the page ${page.name}`)
      recordRemoved(page, path)
      setPageDialog(null); const next = store.pages.find((entry) => entry.id !== page.id); if (next) onOpen(next.id)
    }} />}
  </Page></ExportNoteContext.Provider>
}
const showHiddenKey = 'demand-planning-od-show-hidden-v1'
// OND-62: the convert suggestions dismissed in this browser, as "{work email}|{page id}".
const convertHintKey = 'demand-planning-od-convert-hint-v1'
const readList = (key: string): string[] => { try { const value = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown; return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [] } catch { return [] } }
// NAV-62: Home's head button of a page with Show a button on Home (PGB-40) — ＋ Add row of that page, opened on Home: the
// page's own row form (RowDrawer, empty, for editing) with the same rights, checks and save (one Background job, Git);
// without the right it opens read only and says why. Loaded on demand with the click (NFR-08).
export function HomeAddRow({ git, store, pageId, me, menu, viewer, onClose }: { git: GitStorage; store: OnDemandStore; pageId: string; me: string; menu: MenuLayoutStore; viewer: Viewer; onClose: () => void }) {
  const listed = store.pages.find((entry) => entry.id === pageId)
  const page = (listed && store.full(listed.id)) || listed
  const block = useWriteBlock()
  const [draft] = useState<OnDemandRow>(() => ({ id: newId('r'), cells: {} }))
  if (!page) return null
  const gitReason = !git.connected ? 'Connect Git storage (My settings → Connections) to add rows; the pages are shared through Git.' : git.readOnly ? 'View only: your Git token can read but not save.' : git.isSample ? 'Synthetic sample data is loaded. Saving to Git is disabled.' : ''
  const rights = pageRights(viewer, menu.layout, page.id)
  const reason = gitReason || (isSamplePage(page) ? sampleReason(page.name) : '') || (rights.rows ? '' : block.noteFor('on this page', 'ondemand.edit')) || (page.storage === 'rows' && !me ? 'Read your work email from your token (My settings) to add rows to this page.' : '')
  async function save(row: OnDemandRow) {
    const named = rowSave(store.stored(page!.id) ?? page!, row, 'add', { by: me })
    const keyed = { ...row, key: row.key ?? named.page.rows.find((entry) => entry.id === row.id)?.key }
    return inBackground(`Save to Git · ${page!.name} · add row`, async () => {
      const saved = await store.update(page!.id, (base) => rowSave(base, keyed, 'add', { by: me }).page, named.message)
      const after = saved.page.rows.find((entry) => entry.id === row.id)
      return { value: saved, text: `${outcomeText(saved)} ${store.filePath(page!.id)}${after ? ` — added ${rowId(saved.page, after) || after.key}` : ''}${saved.commitUrl ? ` — ${saved.commitUrl}` : ''}` }
    })
  }
  return <RowDrawer page={page} row={draft} isNew startEditing canEdit={!reason} editReason={reason} queueFailed={store.queue(page.id).failed > 0}
    position={null} onStep={() => undefined} onSave={async (row) => { await save(row); onClose() }} onRetryQueue={() => store.retry(page.id)} onHide={async () => undefined} onClose={onClose} />
}
