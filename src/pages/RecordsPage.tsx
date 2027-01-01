import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { initiativeRecords } from '../aiInitiatives'
import { runInBackground } from '../backgroundJobs'
import { DataTable, type DataColumn } from '../components/DataTable'
import { useFormulaColumns } from '../components/FormulaColumns'
import type { RawColumn } from '../tableFormulas'
import { MultiSelect } from '../components/MultiSelect'
import { ResultTabs } from '../components/ResultTabs'
import { FieldsInfo, RecordFields, type Lists } from '../components/RecordDialog'
import { ChangeHistory, type ChangeHistoryItem } from '../components/ChangeHistory'
import { ViewActions } from '../components/ViewActions'
import { Drawer, Modal, Notice, Page, RequiredLegend, TablePanel, WriteBlocked } from '../components/ui'
import type { AzureWorkItem } from '../domain'
import { formatDate, formatDateTime, formatShortDate } from '../format'
import { improvementRecords } from '../improvements'
import { entryValue, fieldOf, filterOptions, isBuiltIn, passesFilter, typedValue, valueText, type FieldDef, type FieldSetup } from '../recordFields'
import { featureChoices, featureTitles, movedIds, recordReason as reasonOf, recordStamp, type AnyRecords, type RecordDraft, type RecordFields as FieldsSetup, type RecordItem } from '../records'
import { riskRecords } from '../risks'
import { usePageSettingsGear } from '../usePageSettingsGear'
import { useWriteBlock } from '../useCan'
import type { PersonalViewsStore } from '../usePersonalViews'
import type { GitStorage } from '../useGitStorage'
import { useRecords, type RecordsStore } from '../useRecords'
import { useRecordOwners } from '../useRecordOwners'
import { maxLog } from '../recordHistory'
// RFE-01…RFE-08: Create Feature and the column Feature (improvements, AI initiatives).
import { useRecordFeatures, type RecordsAzure } from '../components/RecordFeatures'

// REC-01, REC-02: a page of the shared records under Data Insights — Risks, Improvements, AI Initiatives: every entry of
// the kind that is not removed, with who recorded it, the search, sort and export of the former All tab (RSK-08, IMP-05,
// AII-06) less the fields set up as hidden (REC-07); the page action Record …; per row Change…, Close / Reopen (not for
// AI initiatives) and Remove… for the recorder and the holders of the kind's manage permission (REC-05). The page reads
// its file when it is opened. Loaded on demand (REC-09).
// REC-11…REC-16: the features of an On-Demand Table + Insights page on the kind's own file — Group by / Filter by column
// and views for everyone (UI-20, UI-25…UI-28), the order the managers set (↑ ↓, for everyone) and the Insights tab (a
// lazy chunk: RecordsInsights.tsx).
const RecordsInsights = lazy(() => import('./RecordsInsights'))
export type RecordsPageKind = 'risks' | 'improvements' | 'initiatives'
const kinds: Record<RecordsPageKind, AnyRecords> = { risks: riskRecords.any, improvements: improvementRecords.any, initiatives: initiativeRecords.any }
const intro: Record<RecordsPageKind, string> = {
  risks: 'Every risk recorded by anyone in the team, with who recorded it — in the order the managers set (else open risks first, newest first) — and charts of them on Insights.',
  improvements: 'Every scope for improvement recorded by anyone in the team, with who recorded it — in the order the managers set (else open ones first, newest first) — and charts of them on Insights.',
  initiatives: 'Every AI initiative recorded by anyone in the team — its tool, how far it is and what it brings — in the order the managers set (else those not stopped first, newest first), and charts of them on Insights.',
}
const recordLabel: Record<RecordsPageKind, string> = { risks: 'Record risk…', improvements: 'Record improvement…', initiatives: 'Record AI initiative…' }

export interface RecordsPageProps {
  kind: RecordsPageKind
  git: GitStorage
  // The person (display name; '' = not known) and the e-mail that finds their Features first (never saved).
  name: string; email: string
  viewingAs: boolean; isSample: boolean
  // REC-05: the kind's manage permission (the viewed rights in View as).
  manage: boolean
  fields: FieldsSetup
  // RCF-04: the team's display names for an Assigned To field.
  people?: readonly string[]
  items: readonly AzureWorkItem[]
  // Opens the Record pop-up of the kind (by the rules of its Home button).
  onRecord: () => void
  // Bumped after a save from the Record pop-up: the page reads its file again.
  version: number
  // REC-13: the person's views (the Insights filter row's choice is remembered with them).
  views?: PersonalViewsStore
  // RFE-01: the Time Writing connection — Create Feature writes with it, the column Feature reads with it.
  azure?: RecordsAzure
}

// Each kind is a page of its own: another kind opens afresh (its own file, search and pop-ups).
export const RecordsPage = (props: RecordsPageProps) => <KindPage key={props.kind} {...props} />
const noPeople: readonly string[] = []
function KindPage({ kind: key, git, name, email, viewingAs, isSample, manage: manageRight, fields, people = noPeople, items, onRecord, version, views, azure }: RecordsPageProps) {
  const kind = kinds[key]
  // REC-29…REC-31: the page's co-owners (named by the Tool Owner and the co-owners, ⋯ → Page rights…, PGR-11) have the kind's manage rights here.
  const owners = useRecordOwners(key)
  const manage = manageRight || owners.owns
  const store = useRecords(git, { name, viewingAs, isSample }, kind)
  const { reload } = store
  // REC-01: read when the page opens, and again after a save from the Record pop-up.
  useEffect(() => { if (version) void reload() }, [version, reload])
  const settingsGear = usePageSettingsGear()
  const choices = useMemo(() => featureChoices(items, { email, name }), [items, email, name])
  // RCF-02: the fields as the kind's file sets them up (as released while it has none).
  const setup = useMemo(() => kind.setupOf(store.ready ? store.file : null, fields), [kind, store.ready, store.file, fields])
  const lists = useMemo(() => ({ titles: store.ready ? kind.titleSuggestions(store.file) : [], adaptive: Object.fromEntries(setup.fields.filter((field) => field.type === 'adaptive').map((field) => [field.key, kind.adaptiveOf(store.ready ? store.file : null, field.key, setup)])), choices, people }), [kind, store.ready, store.file, choices, setup, people])
  // REC-11, REC-13: what stops a manager's change of the order or the charts ('' = nothing).
  const block = useWriteBlock()
  const manageReason = store.blocked || (owners.owns ? '' : block.noteFor('on this page', `${key}.manage`))
  // RIN-01, RIN-02: the Insights tab needs the kind's own Insights right (a role, or the person named in People & access);
  // REC-30: or a co-owner of the page.
  const insightsReason = store.blocked || (owners.owns ? '' : block.noteFor('on this page', `${key}.insights`))
  const table = <AllRecords kind={kind} kindKey={key} azure={azure} store={store} name={name} manage={manage} manageReason={manageReason} fields={fields} setup={setup} lists={lists} />
  const charts = kind.chartsOf(store.file)?.charts.length ?? 0
  return <Page intro={intro[key]} actions={<><button type="button" className="ghost" onClick={onRecord}>{recordLabel[key]}</button><ViewActions label={`page ${kind.spec.Many}`} items={[owners.item]} />{settingsGear}</>}>
    {owners.dialog}
    <ResultTabs id={`records:${key}`} mainLabel="Data" rawLabel="Insights" rawCount={charts} main={table}
      raw={store.listNote ? table : <Suspense fallback={<p className="muted" role="status">Loading the Insights…</p>}><RecordsInsights kind={kind} store={store} git={git} name={name} setup={setup} setupReason={insightsReason} views={views} /></Suspense>} />
  </Page>
}

// RSK-08, RSK-09, IMP-05, AII-06, REC-02: every record that is not removed, with who recorded it; Change…, Close / Reopen
// and Remove… by the rights (a kind with statuses of its own has no Close / Reopen: Change… sets the status). RCF-11: one
// column per field shown, in the order set up (hideable with Column options; the export follows), then Recorded by and Recorded.
// RCF-12: a filter per dropdown field shown (Fixed, Adaptive, Assigned To; the Status too) before the search.
function AllRecords({ kind, kindKey, azure, store, name, manage, manageReason, fields, setup, lists }: { kind: AnyRecords; kindKey: RecordsPageKind; azure?: RecordsAzure; store: RecordsStore; name: string; manage: boolean; manageReason: string; fields: FieldsSetup; setup: FieldSetup; lists: Lists }) {
  const { spec } = kind, { one, many } = spec
  const features = useRecordFeatures({ kindKey, kind, store, name, manage, setup, azure })
  const area = spec.Many.toUpperCase()
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<Record<string, string[]>>({})
  const [changing, setChanging] = useState<RecordItem | null>(null)
  const [removing, setRemoving] = useState<RecordItem | null>(null)
  // REC-32: the entry open in the drawer (by id, in the table's order as shown when it was opened).
  const [open, setOpen] = useState<{ id: string; ids: string[] } | null>(null)
  // REC-11, REC-12: the entries in the order set for everyone (else as listed); a move shows at once and stays while its
  // save runs (a later move in the same visit wins, REC-15); a save that fails goes back to the order in Git.
  const [pendingOrder, setPendingOrder] = useState<{ ids: string[]; count: number } | null>(null)
  const all = useMemo(() => {
    const saved = kind.inOrder(store.file)
    if (!pendingOrder) return saved
    const at = new Map(pendingOrder.ids.map((id, index) => [id, index]))
    return [...saved].sort((x, y) => (at.get(x.id) ?? Infinity) - (at.get(y.id) ?? Infinity))
  }, [kind, store.file, pendingOrder])
  const [shown, setShown] = useState<{ ids: string[]; sorted: boolean; grouped: boolean }>({ ids: [], sorted: false, grouped: false })
  // UI-STANDARDS §6: after a move the focus stays on the moved row's button (the other arrow at the first or last row).
  const focus = useRef('')
  useEffect(() => { const id = focus.current; if (!id) return; focus.current = ''; const button = document.getElementById(id) as HTMLButtonElement | null; (button && !button.disabled ? button : document.getElementById(id.replace(/-(up|down)$/, (_match, way: string) => way === 'up' ? '-down' : '-up')))?.focus() }, [all, shown])
  const moves = useRef(0)
  const moveReason = manageReason || (shown.sorted || shown.grouped ? `Shown ${shown.sorted ? 'sorted by a column' : 'grouped'}: Reset layout${shown.grouped ? ' (or No grouping)' : ''} shows the order for everyone, where rows are moved.` : '')
  // REC-11: ↑ ↓ — the entry before (after) the row above (below) it as shown; the whole order saved for everyone.
  const move = (entry: RecordItem, by: -1 | 1) => {
    const neighbour = shown.ids[shown.ids.indexOf(entry.id) + by]
    if (moveReason || !neighbour) return
    const ids = movedIds(all.map((item) => item.id), entry.id, neighbour, by > 0)
    setPendingOrder((current) => ({ ids, count: (current?.count ?? 0) + 1 }))
    focus.current = `rec-move-${entry.id}-${by < 0 ? 'up' : 'down'}`
    moves.current += 1
    runInBackground(`${spec.key}:order:${moves.current}`, `Move ${one} ${by < 0 ? 'up' : 'down'} · ${short(entry)}`, async (progress) => {
      progress('Saving to Git…')
      try {
        // REC-11: the right is checked again before the write.
        if (manageReason) throw new Error(manageReason)
        await store.save('ordered', 1, (file) => kind.setOrder(file, ids, name, recordStamp()), () => `${spec.Many}: order changed by ${name.replace(/[[\]<>]/g, ' ').trim()}`)
        setPendingOrder((current) => !current || current.count <= 1 ? null : { ...current, count: current.count - 1 })
        return { text: `Moved and saved to Git storage: ${many} are in this order for everyone${spec.meeting ? ', also on the Risks slide' : ''}.` }
      } catch (failure) { setPendingOrder(null); return { text: reasonOf(failure), failed: true } }
    })
  }
  const shownFields = setup.fields.filter((field) => field.mode !== 'hidden')
  const filterFields = shownFields.filter((field) => field.type === 'fixed' || field.type === 'adaptive' || field.type === 'person')
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const closedText = (entry: RecordItem) => `${kind.statusLabel('closed', store.file, setup)} ${formatShortDate(entry.closedAt)} by ${entry.closedBy ?? ''}`
  // The text of a field on an entry, as the table shows it.
  const textOf = (field: FieldDef, entry: RecordItem): string => field.key === 'features' ? featureTitles(entry)
    : field.key === 'status' ? (!spec.statuses && entry.status === 'closed' ? closedText(entry) : kind.statusLabel(entry.status, store.file, setup))
    : valueText(field, entryValue(entry, field.key))
  const searchText = (entry: RecordItem) => [...shownFields.map((field) => textOf(field, entry)), entry.by].join(' ').toLowerCase()
  const rows = all.filter((entry) => filterFields.every((field) => passesFilter(field, entry, chosen[field.key] ?? [])) && (!words.length || words.every((word) => searchText(entry).includes(word))))
  const blocked = store.blocked
  const short = (entry: RecordItem) => entry.title.slice(0, 60)
  const act = (entry: RecordItem, what: 'closed' | 'reopened' | 'removed', label: string, done: string) => runInBackground(`${spec.key}:${entry.id}`, `${label} · ${short(entry)}`, async (progress) => {
    progress('Saving to Git…')
    try {
      // REC-05: the right is checked again before the write.
      if (!kind.rights(entry, { name, manage }).remove) throw new Error(`you may not change this ${one}.`)
      const at = recordStamp()
      await store.save(what, 1, (file) => what === 'closed' ? kind.close(file, entry.id, name, at) : what === 'reopened' ? kind.reopen(file, entry.id, name, at) : kind.remove(file, entry.id, name, at))
      return { text: done }
    } catch (failure) { return { text: reasonOf(failure), failed: true } }
  })
  const cell = (text: string, className = 'risk-cell') => text ? <span className={className}>{text}</span> : '—'
  const fieldColumn = (field: FieldDef): DataColumn<RecordItem> => {
    const id = isBuiltIn(field.key) ? field.key : `field:${field.key}`
    // UI-25…UI-28: Group by offers the dropdowns, Assigned To, the Status (and an Adaptive title); not the numbers, dates
    // and texts (one group per row). Filter by column offers a Fixed dropdown's and the Status' values as a pick list.
    if (field.key === 'title') return { id, label: field.label, value: (entry) => entry.title, render: (entry) => <span className="risk-cell">{entry.title}</span>, groupable: field.type === 'adaptive' }
    if (field.type === 'number') return { id, label: field.label, align: 'right', value: (entry) => { const value = entryValue(entry, field.key); return typeof value === 'number' ? value : '' }, render: (entry) => textOf(field, entry) || '—', shown: (entry) => textOf(field, entry), groupable: false }
    if (field.type === 'date') return { id, label: field.label, value: (entry) => String(entryValue(entry, field.key) ?? ''), render: (entry) => formatShortDate(String(entryValue(entry, field.key) ?? '') || undefined), firstSortDesc: true, shown: (entry) => formatShortDate(String(entryValue(entry, field.key) ?? '') || undefined, ''), groupable: false }
    const className = field.type === 'longtext' ? 'risk-description' : field.key === 'status' || field.key === 'tool' || field.type === 'fixed' || field.type === 'person' ? 'risk-cell risk-cell-short' : 'risk-cell'
    const list = field.key === 'status' ? (field.values ?? []).map((value) => kind.statusLabel(value.key, store.file, setup)) : field.type === 'fixed' ? (field.values ?? []).map((value) => value.label) : undefined
    return { id, label: field.label, value: (entry) => textOf(field, entry), render: (entry) => cell(textOf(field, entry), className), groupable: field.type === 'fixed' || field.type === 'adaptive' || field.type === 'person' || field.key === 'status' || field.key === 'features', ...(field.key === 'features' ? { shown: (entry: RecordItem) => entry.features.map((feature) => feature.title || `#${feature.id}`) } : {}), ...(list && !(field.key === 'status' && !spec.statuses) ? { filterOptions: list } : {}) }
  }
  const columns: DataColumn<RecordItem>[] = [
    ...shownFields.map(fieldColumn),
    ...(features?.column ? [features.column] : []),
    { id: 'by', label: 'Recorded by', value: (entry) => entry.by },
    { id: 'at', label: 'Recorded', value: (entry) => entry.at, render: (entry) => formatShortDate(entry.at), firstSortDesc: true, shown: (entry) => formatShortDate(entry.at, ''), groupable: false },
    { id: 'actions', label: 'Actions', sortable: false, export: false, render: (entry) => {
      const rights = kind.rights(entry, { name, manage })
      const at = shown.ids.indexOf(entry.id)
      // REC-11: ↑ ↓ for the holders of the manage permission (UI-STANDARDS §6: "Move {item} up / down").
      const arrows = manage && <span className="button-row nowrap rec-move" role="group" aria-label={`Order of ${entry.title}`}>
        <button type="button" id={`rec-move-${entry.id}-up`} className="text-button" aria-label={`Move ${entry.title} up`} disabled={Boolean(moveReason) || at <= 0} title={moveReason || undefined} onClick={() => move(entry, -1)}>↑</button>
        <button type="button" id={`rec-move-${entry.id}-down`} className="text-button" aria-label={`Move ${entry.title} down`} disabled={Boolean(moveReason) || at < 0 || at >= shown.ids.length - 1} title={moveReason || undefined} onClick={() => move(entry, 1)}>↓</button>
      </span>
      const create = features?.action(entry)
      if (!arrows && !create && !rights.change && !rights.close && !rights.remove) return null
      return <div className="button-row">
        {arrows}
        {rights.change && <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Change ${entry.title}…`} onClick={() => setChanging(entry)}>Change…</button>}
        {create}
        {rights.close && (entry.status !== 'closed'
          ? <button type="button" className="text-button" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Close ${entry.title}`} onClick={() => act(entry, 'closed', `Close ${one}`, `Closed and saved to Git storage. It stays in the list${spec.meeting ? ' and leaves the Risks slide' : ''}.`)}>Close</button>
          : <button type="button" className="text-button" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Reopen ${entry.title}`} onClick={() => act(entry, 'reopened', `Reopen ${one}`, 'Reopened and saved to Git storage.')}>Reopen</button>)}
        {rights.remove && <button type="button" className="text-button danger-text" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Remove ${entry.title}…`} onClick={() => setRemoving(entry)}>Remove…</button>}
      </div>
    } },
  ]
  // QFC-22: the team's own columns, worked out from the fields of each record (Column options → Formula columns…).
  const raw: RawColumn<RecordItem>[] = columns.filter((column) => column.id !== 'actions').map((column) => { const field = shownFields.find((entry) => column.id === (isBuiltIn(entry.key) ? entry.key : `field:${entry.key}`))
    return { id: column.id, name: column.label, type: field?.type === 'number' ? 'number' : field?.type === 'date' || column.id === 'at' ? 'date' : 'text', value: (row: RecordItem) => column.value?.(row) } })
  const formulas = useFormulaColumns({ viewId: spec.key, table: 'records', tableName: `${spec.Many} · All ${many}`, raw, rows })
  const title = `All ${many}`
  const info = `Every ${one} recorded by anyone, with who recorded it. ${spec.statuses ? 'Change… sets how far it is; removed' : `Closed ${many} stay in the list; removed`} ones leave it. The recorder changes their own; the holders of the right in Role rights change anyone’s. The columns are the fields set up for ${many}, in their order.${features?.info ? ` ${features.info}` : ''}`
  // RSK-08: with sample data, without Git storage or while the file cannot be used the panel says so instead of a list.
  if (store.listNote) return <TablePanel title={title} info={info}>{store.reading ? <p className="muted" role="status">{store.listNote}</p> : <Notice tone="warning">{store.listNote}</Notice>}</TablePanel>
  const anyActions = all.some((entry) => { const rights = kind.rights(entry, { name, manage }); return rights.change || rights.remove })
  // RCF-08: entries without a value in a field that is required now are reported, never silently invalid.
  const gaps = kind.gapsOf(store.file, setup)
  // RFE-06 with UI-40: the column Feature makes the table wide — narrower wrapping cells keep Actions in view at 1440 px.
  return <div className={`risk-list${kind.withTool || features?.column || shownFields.length > 5 ? ' risk-list-wide' : ''}`}>
    <TablePanel title={title} info={info} count={kind.countText(rows.length, store.file)}>
      <WriteBlocked reason={anyActions ? blocked : ''} />
      {features?.note}
      {manage && !blocked && moveReason && all.length > 1 && <p className="muted">{moveReason}</p>}
      {gaps.length > 0 && <Notice tone="warning">{gaps.map((gap) => `${gap.count} ${gap.count === 1 ? one : many} without ${gap.field}`).join('; ')}: {gaps.length === 1 ? 'the field is' : 'these fields are'} required now. Fill {gaps.length === 1 ? 'it' : 'them'} with Change… — a change is saved only with every required field filled.</Notice>}
      {formulas.notices}
      <DataTable id={`${spec.key}-page`} columns={[...columns.slice(0, -1), ...formulas.columns, columns[columns.length - 1]]} columnsExtra={formulas.columnsExtra} rows={rows} rowKey={(entry) => entry.id} exportName={spec.Many} groupFilter oneLine actions={features?.tableAction}
        onShown={(visible, view) => setShown({ ids: visible.map((entry) => entry.id), ...view })} onRowOpen={(entry, list) => setOpen({ id: entry.id, ids: list.map((item) => item.id) })} rowLabel={(entry) => `Open ${entry.title}`} empty={all.length ? `No ${one} matches the filters.` : `No ${many} are recorded yet.`}
        toolbar={<div className="button-row" role="group" aria-label={`${spec.One} filters`}>
          {filterFields.map((field) => <MultiSelect key={field.key} label={field.label} search inlineLabel options={filterOptions(field, all)} value={chosen[field.key] ?? []} onChange={(value) => setChosen((current) => ({ ...current, [field.key]: value }))} />)}
          <input type="search" placeholder="Search…" aria-label={`Search ${many}`} value={search} onChange={(event) => setSearch(event.target.value)} />
          <button type="button" className="ghost" onClick={() => { setSearch(''); setChosen({}) }}>Reset filters</button>
        </div>} />
    </TablePanel>
    {features?.dialogs}
    {open && (() => {
      const entry = all.find((item) => item.id === open.id)
      if (!entry) return null
      const at = open.ids.indexOf(entry.id)
      const rights = kind.rights(entry, { name, manage })
      return <RecordDrawer kind={kind} entry={entry} store={store} setup={setup} fields={shownFields} textOf={textOf} position={{ at, of: open.ids.length }} onStep={(by) => { const next = open.ids[at + by]; if (next) setOpen({ ...open, id: next }) }} onClose={() => setOpen(null)}
        canChange={rights.change} canRemove={rights.remove} blocked={blocked} onChange={() => setChanging(entry)} onRemove={() => setRemoving(entry)} />
    })()}
    {changing && <ChangeRecord kind={kind} entry={changing} store={store} name={name} manage={manage} fields={fields} setup={setup} lists={lists} onClose={() => setChanging(null)} />}
    {removing && <Modal eyebrow={`${area} · REMOVE`} title={`Remove “${short(removing)}”?`} form={false} onClose={() => setRemoving(null)}>
      <p>This removes the {one} “{removing.title}”, recorded by {removing.by} on {formatDate(removing.at)}, for everyone: it leaves the list{kind.withTool ? ' and the suggested titles and tools' : spec.meeting ? ', the suggested titles and the Risks slide of the PI Review Meeting' : ' and the suggested titles'}. It cannot be brought back.</p>
      <div className="modal-actions">
        <button type="button" className="ghost" onClick={() => setRemoving(null)}>Cancel</button>
        <button type="button" className="danger-button" onClick={() => { act(removing, 'removed', `Remove ${one}`, 'Removed for everyone and saved to Git storage.'); setRemoving(null) }}>Remove {one}</button>
      </div>
    </Modal>}
  </div>
}

// REC-32, REC-33 (UI-STANDARDS §4a): an entry in the drawer — opened from its row (click, Enter or Space), ‹ › in the
// table's order as shown; its facts (who recorded it and when, changed, closed), every field shown as the table has it,
// then its History (the shared ChangeHistory block, as an On-Demand row's: newest first, "Field: old → new"). Footer:
// Remove… and Edit (Edit opens the Change… pop-up of REC-02), by the same rights as the row's actions.
function RecordDrawer({ kind, entry, store, setup, fields, textOf, position, onStep, onClose, canChange, canRemove, blocked, onChange, onRemove }: { kind: AnyRecords; entry: RecordItem; store: RecordsStore; setup: FieldSetup; fields: FieldDef[]; textOf: (field: FieldDef, entry: RecordItem) => string; position: { at: number; of: number }; onStep: (by: -1 | 1) => void; onClose: () => void; canChange: boolean; canRemove: boolean; blocked: string; onChange: () => void; onRemove: () => void }) {
  const { spec } = kind
  const labelOf = (key: string) => fieldOf(setup, key)?.label ?? (key === 'status' ? 'Status' : '(removed field)')
  const shown = (text: string) => text === '' ? '(empty)' : text
  const items: ChangeHistoryItem[] = [...(store.history.entries[entry.id] ?? [])].reverse().map((log) => ({
    id: log.id, head: log.added ? 'Recorded' : 'Changed', at: log.at, by: log.by,
    lines: log.changes.map((change) => log.added ? { key: change.column, field: labelOf(change.column), text: shown(change.to) } : { key: change.column, field: labelOf(change.column), old: shown(change.from), new: shown(change.to) }),
  }))
  const reason = blocked || (!canChange && !canRemove ? `You can change the ${spec.many} you recorded; this one was recorded by ${entry.by}.` : '')
  const empty = store.historyError ? `The History cannot be shown: ${store.historyError}.` : !store.historyLoaded ? 'Reading the History from Git…' : `No changes recorded yet: the ${spec.one} was recorded before its History was kept. Its next saved change is the first entry.`
  return <Drawer eyebrow={`${spec.Many.toUpperCase()} · ENTRY`} title={entry.id} className="od-drawer rec-drawer" onClose={onClose}
    restoreFocus={() => document.querySelector<HTMLElement>(`tr[data-row-key="${CSS.escape(entry.id)}"]`)}
    headerActions={position.of > 1 && <span className="button-row drawer-steps">
      <button type="button" className="ghost" aria-label={`Previous ${spec.one}`} disabled={position.at <= 0} onClick={() => onStep(-1)}>‹</button>
      <small className="muted">{position.at + 1} of {position.of}</small>
      <button type="button" className="ghost" aria-label={`Next ${spec.one}`} disabled={position.at < 0 || position.at >= position.of - 1} onClick={() => onStep(1)}>›</button>
    </span>}
    footer={<>
      <WriteBlocked reason={reason} />
      <div className="drawer-actions">
        {canRemove && <button type="button" className="text-button danger-text drawer-remove" disabled={Boolean(blocked)} title={blocked || undefined} onClick={onRemove}>Remove {spec.one}…</button>}
        <button type="button" className="primary" disabled={!canChange || Boolean(blocked)} title={reason || undefined} onClick={onChange}>Edit</button>
      </div>
    </>}>
    <dl className="od-row-facts">
      <div><dt>Recorded</dt><dd>{formatDateTime(entry.at)} by {entry.by}</dd></div>
      {entry.changedAt && <div><dt>Last changed</dt><dd>{formatDateTime(entry.changedAt)} by {entry.changedBy}</dd></div>}
      {entry.closedAt && <div><dt>{kind.statusLabel('closed', store.file, setup)}</dt><dd>{formatDateTime(entry.closedAt)} by {entry.closedBy}</dd></div>}
    </dl>
    <dl className="od-row-values">{fields.map((field) => <div key={field.key}><dt>{field.label}</dt><dd>{textOf(field, entry) || <span className="muted">—</span>}</dd></div>)}</dl>
    <ChangeHistory items={items} empty={empty} footer={`Every saved change is logged on its own. The last ${maxLog} changes of each ${spec.one} are kept, each value up to 500 characters; saved in Git beside the ${spec.many}.`} />
  </Drawer>
}

// RSK-09, IMP-05, AII-06, REC-02, REC-07, RCF-04: Change… — the recorder's own record, or anyone's with the manage
// permission: every field shown by the setup, in its order, with its limits; a hidden field keeps the value the record
// has, a required one must be filled. Recorded by stays; who changed it and when is stored.
function ChangeRecord({ kind, entry, store, name, manage, fields, setup, lists, onClose }: { kind: AnyRecords; entry: RecordItem; store: RecordsStore; name: string; manage: boolean; fields: FieldsSetup; setup: FieldSetup; lists: Lists; onClose: () => void }) {
  const { spec } = kind
  const [draft, setDraft] = useState<RecordDraft>(() => ({ title: entry.title, description: entry.description, features: entry.features, status: entry.status, ...(kind.withTool ? { tool: entry.tool, benefit: entry.benefit } : {}), values: Object.fromEntries(Object.entries(entry.values ?? {}).map(([key, value]) => [key, typedValue(value)])) }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // The record's own Features stay choosable when they are not in the loaded data (with the title stored at the save).
  const all = useMemo(() => ({ ...lists, choices: [...lists.choices, ...entry.features.filter((feature) => !lists.choices.some((choice) => choice.id === feature.id))] }), [lists, entry.features])
  const why = store.blocked || (saving ? 'Saving to Git — see Background jobs.' : kind.featuresMissing(setup, all.choices.length) || kind.draftsProblem([draft], setup))
  function save() {
    if (why) return
    setSaving(true); setError('')
    const started = runInBackground(`${spec.key}:${entry.id}`, `Change ${spec.one} · ${draft.title.trim().slice(0, 60)}`, async (progress) => {
      progress('Saving to Git…')
      try {
        // REC-05: the right is checked again before the write.
        if (!kind.rights(entry, { name, manage }).change) throw new Error(`you may not change this ${spec.one}.`)
        await store.save('changed', 1, (file) => kind.change(file, entry.id, draft, name, recordStamp(), fields)); onClose(); return { text: 'Changed and saved to Git storage.' }
      } catch (failure) { setSaving(false); setError(reasonOf(failure)); return { text: reasonOf(failure), failed: true } }
    })
    if (!started) setSaving(false)
  }
  return <Modal eyebrow={`${spec.Many.toUpperCase()} · CHANGE`} title={`Change ${spec.one}`} onClose={onClose}>
    <form className="risk-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <RequiredLegend />
      {entry.by.trim().toLowerCase() !== name.trim().toLowerCase() && <p className="muted">Recorded by {entry.by} on {formatDate(entry.at)}; it stays recorded by them, and the change is stored with your name.</p>}
      <FieldsInfo kind={kind} setup={setup} />
      <fieldset className="risk-block plain-fieldset" disabled={saving}><RecordFields kind={kind} draft={draft} onChange={setDraft} lists={all} label={spec.One} setup={setup} /></fieldset>
      {error && <Notice tone="error">{error} Correct it and save again.</Notice>}
      <div className="modal-actions risk-actions">
        <WriteBlocked reason={why} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(why)}>{saving ? 'Saving…' : 'Save to Git'}</button>
      </div>
    </form>
  </Modal>
}
