import { useState, type FormEvent, type ReactNode } from 'react'
import { utcToday } from '../businessTime'
import { formatDate, formatDateTime, monthName } from '../format'
import { statusText, type ToolMonthStatus, type ToolStatusRow } from '../toolQueries'
import { noDueStatus, sourceLabel, columnCell, columnsOf, notInList, rawValue, type ColumnDef, categoryLabel, azureLock, completionDated, dueFromText, cleanDays, daysLeftText, defaultValidityMonths, dueFromLabel, dueOf, editOf, editProblem, entryState, entryStateLabel, expiryRows, maxExpiryDays, mergeSummary, nameLocked, removeTool, saveTool, setTeam, statusLabel, openToolTab, toolTabDocuments, toolTabTools, toolTabExpiry, toolTabMaster, toolTabSetup, toolTabs, toolValidationsFile, customToolTabs, validityOf, bandFor, bandsOf, streamSourceId, type EntryState, type ExpiryRow, type ExpiryStatus, type ToolEdit, type ToolEntry } from '../toolValidations'
import { useToolValidationsEnv, type ToolValidationsEnv } from '../useToolValidations'
import { DataTable, type DataColumn } from './DataTable'
import { remembered, ResultTabs } from './ResultTabs'
import { Actions, stampNow, useSaving } from './toolSaving'
import { ColumnFields } from './ToolColumns'
import { EmptyState, Modal, Notice, Panel, Pill, RequiredLegend, RequiredMark, SettingsSummary, TablePanel, WriteBlocked } from './ui'
import { ToolSetup } from './ToolValidationsSetup'
import { BandLegend, BandPill, Missing, StoreNotices, ToolListNotice, ValidationDate, bandClass, periodCell, periodExport, pillTone, savedFile, sourceNames, stateTone, writeTabOwners } from './ToolValidationsShared'
import { SourceDetails, SourceTab, TableOrSource } from './ToolValidationsSources'
import { CustomTabView, tabsReason } from './ToolValidationsTabs'

// TVL-08…TVL-12, TVL-14: the Tool Validations Release page's tabs — Expiry list (what is overdue or due soon in the
// viewer's own window of N days: the tiles, then the expiry table; the owners set the team default there too), Master
// list (every tool kept in Git, with its Current Month Status, TVL-35), Tool List [TFS] and Validation Documents [TFS]
// (the two queries' rows, TVL-31, each with Table | Source), one tab per other source named after it (each with
// Table | Source, TVL-52, TVL-53, TVL-58) and Setup last (the sources and the team settings). Everyone reads them; the Tool Owner and the list's
// co-owners change them (TVL-11), each change saved to Git (GIT-17) with its result under Background jobs (UI-STANDARDS §8).

// ---- TVL-14, TVL-15: the tabs — Expiry list first, Master list, Tool List [TFS], Validation Documents [TFS] (only with
// the two queries: `documents` given), one per other source in the order added (TVL-58), the owners' tabs in their order, Setup
// last ----
// TVL-23: `masterTop` (the month's Validations, Completed and Supported counts) shows on the Master list tab only.
// TVL-35: `status` — the Current Month Status of the master list's tools in `month` (toolMonthStatus).
export interface MonthStatus { month: string; status: ToolMonthStatus }
// TVL-53: `toolListInfo` / `documentsInfo` — what the Source sub tab of Tool List [TFS] / Validation Documents [TFS] says
// about the query it reads (its name, rows, when fetched), given by the page that fetches them.
export function ToolValidationsTabs({ id, toolList, toolListInfo, documents, documentsInfo, masterTop, status }: { id: string; toolList: ReactNode; toolListInfo?: string; documents?: ReactNode; documentsInfo?: string; masterTop?: ReactNode; status?: MonthStatus }) {
  const env = useToolValidationsEnv()
  const file = env?.store.shown ?? { sources: [], tabs: [] }
  const all = toolTabs(file, customToolTabs(file), documents !== undefined)
  const extra = all.filter((tab) => tab.key !== toolTabExpiry)
    .map((tab) => ({ key: tab.key, label: tab.label, node: tab.key === toolTabMaster ? <>{masterTop}<ToolMasterList status={status} /></> : tab.key === toolTabTools ? <TfsTabs id={`${id}:tfs`} table={toolList} info={toolListInfo} category="tools" /> : tab.key === toolTabDocuments ? <TfsTabs id={`${id}:documents`} table={documents} info={documentsInfo} category="documents" /> : tab.key === toolTabSetup ? <ToolSetup /> : env && tab.source ? <SourceTab key={tab.source.id} id={`${id}:source:${tab.source.id}`} env={env} source={tab.source} page={tab.custom} /> : env && tab.custom ? <CustomTabView env={env} tab={tab.custom} /> : <Missing /> }))
  // TVL-58: "Tool List [Other Source]" remembered from before opens the source its sub tab row remembered (`${id}:sources`).
  return <ResultTabs id={id} mainKey={toolTabExpiry} mainLabel="Expiry list" main={<ToolExpiryTab status={status} />} extra={extra} open={(chosen, keys) => openToolTab(chosen, keys, remembered(`${id}:sources`), all)} />
}
// TVL-53: Tool List [TFS] and Validation Documents [TFS] — Table (opens first) | Source.
function TfsTabs({ id, table, info, category }: { id: string; table: ReactNode; info?: string; category: 'tools' | 'documents' }) {
  const env = useToolValidationsEnv()
  return <TableOrSource id={id} table={table} source={env ? <TfsSource env={env} info={info} category={category} /> : <Missing />} />
}
// The Source sub tab of the two TFS queries: what the query reads and, for the Tool Validations query, what Setup →
// Sources offers for it — its mapping and merge state and Edit mapping… (it cannot be removed or merged by hand, TVL-04).
function TfsSource({ env, info, category }: { env: ToolValidationsEnv; info?: string; category: 'tools' | 'documents' }) {
  const stream = env.store.shown.sources.find((entry) => entry.id === streamSourceId)
  if (category === 'tools' && stream) return <SourceDetails env={env} source={stream} />
  return <Panel title="Source" info="The Signed documents query of Tool Validations, read only: fetch it with ↻. Its rows are the Validation Documents [TFS] table; it never adds to or changes the master list (TVL-31).">
    <SettingsSummary rows={[['Reads from', info || 'The Signed documents query'], ['Category', categoryLabel('documents')], ['Master list', 'Never adds to or changes it']]} />
  </Panel>
}
// ---- TVL-35: the Current Month Status column — "Completed", "Supported" or both as pills; blank otherwise ----
const statusTitle = (status: MonthStatus) => `Current Month Status in ${monthName(status.month)} (the header month, UTC): Completed — the tool's completion date is in the month; Supported — one of its documents has a Quality signature in the month. Only the tools of the Tool List [TFS] query.`
function statusColumn<R>(status: MonthStatus | undefined, entryOf: (row: R) => ToolEntry): DataColumn<R>[] {
  if (!status) return []
  const of = (row: R): ToolStatusRow | undefined => status.status.byKey.get(entryOf(row).key)
  return [{ id: 'month-status', label: 'Current Month Status', value: (row) => statusText(of(row)), title: () => statusTitle(status),
    render: (row) => { const found = of(row); return found && (found.completed || found.supported) ? <span className="nowrap">{found.completed && <Pill tone="open">Completed</Pill>}{found.completed && found.supported && ' '}{found.supported && <Pill tone="info">Supported</Pill>}</span> : '' } }]
}
// ---- TVL-08, TVL-09, TVL-14, TVL-64: the Expiry list tab — the Validation expiry table, its window and filters on one line ----
export function ToolExpiryTab({ status }: { status?: MonthStatus }) {
  const env = useToolValidationsEnv()
  if (!env) return <Missing />
  return <ToolExpiry env={env} status={status} />
}
type StatusFilter = 'all' | 'overdue' | 'due' | 'none'
function ToolExpiry({ env, status: monthStatus }: { env: ToolValidationsEnv; status?: MonthStatus }) {
  // TVL-65: the list opens on the overdue tools; Reset filters comes back to them.
  const [status, setStatus] = useState<StatusFilter>('overdue')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const file = env.store.shown, why = env.store.reason
  const teamDays = file.defaultDays, days = env.personalDays ?? teamDays
  const today = utcToday()
  const all = expiryRows(file.tools, today, days)
  const count = (key: ExpiryStatus) => all.filter((row) => row.status === key).length
  const needle = search.trim().toLowerCase()
  const rows = all.filter((row) => (status === 'all' || row.status === status) && (!needle || `${row.entry.name} ${row.entry.version} ${row.entry.notes ?? ''}`.toLowerCase().includes(needle)))
  const typed = draft ?? String(days)
  const typedDays = cleanDays(typed)
  const bands = bandsOf(file)
  const columns: DataColumn<ExpiryRow>[] = [
    { id: 'status', label: 'Status', value: (row) => statusLabel[row.status], render: (row) => <><Pill tone={pillTone[row.status]}>{statusLabel[row.status]}</Pill>{row.status === 'none' && <small> {noDueStatus(row.entry)}</small>}</>, title: (row) => row.status === 'none' ? `No due date: ${noDueStatus(row.entry)} (TVL-60)` : undefined },
    { id: 'name', label: 'Tool', value: (row) => row.entry.name },
    { id: 'version', label: 'Version', value: (row) => row.entry.version },
    { id: 'due', label: 'Due date', value: (row) => row.due ?? '', render: (row) => row.due ? <>{formatDate(row.due)} <BandPill band={bandFor(bands, row.due, today)} /></> : 'No due date', title: (row) => `Due date: ${dueFromText(row.from, completionDated(file, row.entry))}`, firstSortDesc: false },
    { id: 'days', label: 'Days left', align: 'right', value: (row) => row.days ?? '', render: (row) => daysLeftText(row) || '—', exportValue: (row) => row.days ?? '' },
    { id: 'from', label: 'Due date from', value: (row) => row.from === 'none' ? '' : dueFromText(row.from, completionDated(file, row.entry)) },
    { id: 'validated', label: 'Validation date', value: (row) => row.entry.validationDate ?? '', render: (row) => <ValidationDate file={file} entry={row.entry} /> },
    { id: 'period', label: 'Validity (months)', align: 'right', value: (row) => validityOf(row.entry).months ?? '', render: (row) => periodCell(row.entry), exportValue: (row) => periodExport(row.entry) },
    ...statusColumn<ExpiryRow>(monthStatus, (row) => row.entry),
    { id: 'sources', label: 'Sources', value: (row) => sourceNames(file, row.entry) || 'Added by hand', defaultHidden: true },
    { id: 'notes', label: 'Notes', value: (row) => row.entry.notes ?? '', defaultHidden: true },
  ]
  const reset = () => { setStatus('overdue'); setSearch('') }
  // TVL-09: the owners make the window shown the team default here, saved as Setup → Team settings saves it.
  const setDefault = async () => {
    const base = env.store.file
    setSaving(true); setSaveError('')
    try {
      const saved = await env.store.save(setTeam(base, days, base.owners), `Tool Validations: team default ${days} days, ${base.owners.length} co-owner${base.owners.length === 1 ? '' : 's'}`, 'Tool Validations · team settings')
      setDraft(null); env.setPersonalDays(undefined)
      // TVL-25: the save writes the co-owners (unchanged): the tab pages are brought in line with them when they are not.
      if (env.pages && !tabsReason(env)) await writeTabOwners(env.pages, savedFile(saved, base))
    } catch (failure) { setSaveError(failure instanceof Error ? failure.message : String(failure)) } finally { setSaving(false) }
  }
  const sameAsTeam = days === teamDays
  const windowField = <div className="tool-expiry-window">
    <label className="inline-field">Expiring in the next<input type="number" aria-label="Days ahead" min={1} max={maxExpiryDays} step={1} value={typed} onChange={(event) => { setDraft(event.target.value); const next = cleanDays(event.target.value); if (next !== undefined) env.setPersonalDays(next === teamDays ? undefined : next) }} onBlur={() => setDraft(null)} />days</label>
    <button type="button" className="ghost" disabled={env.personalDays === undefined} title={env.personalDays === undefined ? `You use the team default (${teamDays} days)` : `Back to the team default (${teamDays} days)`} onClick={() => { setDraft(null); env.setPersonalDays(undefined) }}>Use the team default ({teamDays})</button>
    <button type="button" className="ghost" disabled={Boolean(why) || saving || sameAsTeam || typedDays === undefined} title={why || (sameAsTeam ? `${days} days is the team default` : `Make ${days} days the team default for everyone (saved to Git)`)} onClick={() => void setDefault()}>{saving ? 'Saving to Git…' : `Set ${days} days as team default`}</button>
    {/* TVL-64: only a typing error or your own window is said here; the team default is on Use the team default (N). */}
    <small className="muted" role="status">{typedDays === undefined ? `Enter a whole number of days from 1 to ${maxExpiryDays}.` : env.personalDays !== undefined ? `Your own window (${env.personalDays} days), kept for you; the team default is ${teamDays} days.` : ''}</small>
    <WriteBlocked reason={why} />
    {saveError && <Notice tone="error">{saveError}</Notice>}
  </div>
  // TVL-64: no tiles above the table — the counts are on the Status filter and, with what each means, in the ⓘ.
  const dueBy = formatDate(new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10))
  return <>
    <TablePanel title="Validation expiry" count={`${rows.length} of ${all.length} tools`}
      info={<ul><li><strong>Overdue</strong>: {count('overdue')} — the due date has passed. <strong>Due in the next {days} days</strong>: {count('due')} — due by {dueBy}. <strong>No due date</strong>: {count('none')} — no due date and no validation date. The same counts are on the Status filter (Overdue, Due soon, No due date).</li><li>Every tool of the master list that is <strong>overdue</strong> (its due date has passed), <strong>due</strong> within the next {days} days, or has <strong>no due date</strong> — never hidden. Tools due later are on the Master list tab.</li><li>The due date is the source's own due date (or one entered by hand) when there is one; else the validation date plus the validity period (months) — {defaultValidityMonths} months when the tool has none (shown as “{defaultValidityMonths} (default)”). A tool from Azure DevOps is validated on its <strong>completion date</strong> (Stream mapping → Tool Validations queries → Completion date; Changed Date by default, which moves on any edit of the work item) unless its source maps another validation date. Days are counted in UTC.</li><li>The window is yours: change it here and it is kept for you on every computer (your views); <strong>Use the team default</strong> goes back to the {teamDays} days the list's owners set. The Tool Owner and the list's co-owners make the window shown the team default with <strong>Set … days as team default</strong> (saved to Git, as Setup → Team settings).</li><li>Rows are <strong>highlighted</strong> by how soon they are due, in the colours of the team's bands (Setup → Due date highlights), with the band named in the Due date cell.</li><li>Export writes the rows shown (Excel or CSV; a value that could be read as a formula is written as text).</li>{bands.length > 0 && <li><BandLegend bands={bands} /></li>}</ul>}>
      <DataTable id="tool-validations:expiry" className="tool-one-line" rows={rows} rowKey={(row) => row.entry.key} columns={columns} exportName="Tool validation expiry" defaultSort={{ id: 'days' }} rowClassName={(row) => bandClass(bandFor(bands, row.due, today))}
        oneLine toolbar={<>{windowField}
          <div className="segmented" role="group" aria-label="Status">{([['all', 'All'], ['overdue', `Overdue (${count('overdue')})`], ['due', `Due soon (${count('due')})`], ['none', `No due date (${count('none')})`]] as [StatusFilter, string][]).map(([key, label]) => <button key={key} type="button" aria-pressed={status === key} onClick={() => setStatus(key)}>{label}</button>)}</div>
          <input className="search" type="search" aria-label="Search tools" placeholder="Search tool, version or notes" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button type="button" className="ghost" disabled={status === 'overdue' && !search} onClick={reset}>Reset filters</button>
        </>}
        empty={<EmptyState title={all.length ? (status === 'overdue' && !search ? 'No tool is overdue.' : 'No tools match the filters.') : file.tools.length ? `No tool is overdue, due within ${days} days or without a due date.` : 'The master list has no tools yet.'} detail={all.length ? (status === 'overdue' && !search ? 'Choose All, Due soon or No due date to see the others.' : 'Reset filters to see the overdue tools; choose All to see every tool listed here.') : file.tools.length ? 'Widen the window, or see every tool on the Master list tab.' : 'Fetch the sources of the tools (↻).'} />} />
    </TablePanel>
  </>
}
// ---- TVL-10, TVL-12: the Master list ----
type StateFilter = 'all' | EntryState
type ToolDialogState = { kind: 'tool'; editing: ToolEntry } | { kind: 'notes'; entry: ToolEntry } | { kind: 'remove'; entry: ToolEntry }
export function ToolMasterList({ status }: { status?: MonthStatus }) {
  const env = useToolValidationsEnv()
  const [dialog, setDialog] = useState<ToolDialogState | null>(null)
  const [filter, setFilter] = useState<StateFilter>('all')
  const [search, setSearch] = useState('')
  if (!env) return <Missing />
  const { store } = env, file = store.shown, why = store.reason
  const needle = search.trim().toLowerCase()
  const countOf = (key: EntryState) => file.tools.filter((entry) => entryState(entry) === key).length
  // TVL-39, TVL-40: "Not in source now" and "Added by hand" are offered only while such (legacy) entries remain.
  const handCount = countOf('manual'), shownFilter: StateFilter = filter !== 'all' && filter !== 'in-source' && !countOf(filter) ? 'all' : filter
  const bands = bandsOf(file), today = utcToday(), set = columnsOf(file)
  const cellOf = (entry: ToolEntry, column: ColumnDef) => columnCell(file, entry, column, today)
  const versionShown = set.some((column) => column.field === 'version' && !column.hidden)
  const rows = file.tools.filter((entry) => (shownFilter === 'all' || entryState(entry) === shownFilter) && (!needle || `${entry.name} ${entry.version} ${entry.notes ?? ''} ${set.map((column) => cellOf(entry, column).text).join(' ')}`.toLowerCase().includes(needle)))
  // TVL-44, TVL-50: the columns of the team's set, in its order (a hidden one is hidden to start with).
  const statusPill: Record<string, 'danger' | 'warning' | 'info' | 'neutral'> = { Overdue: 'danger', 'Due soon': 'warning', Later: 'info', 'Validation In-Progress': 'neutral', 'Need Info': 'warning', 'New validation': 'neutral' }
  const columns: DataColumn<ToolEntry>[] = set.flatMap((column): DataColumn<ToolEntry>[] => {
    const common = { id: column.id, label: column.name, ...(column.hidden ? { defaultHidden: true } : {}) }
    // TVL-59: a column with the id of a calculated one that is now plain shows what is typed or read, as any plain column.
    const calc = column.type === 'calculated' ? column.calculated : undefined
    if (calc === 'monthStatus') return statusColumn<ToolEntry>(status, (entry) => entry).map((found) => ({ ...found, ...common }))
    const cell = (entry: ToolEntry) => cellOf(entry, column)
    const value = (entry: ToolEntry) => cell(entry).sort
    const choice = column.type === 'list' || calc === 'validationStatus' || calc === 'state' ? { shown: (entry: ToolEntry) => cell(entry).unknown ? notInList : cell(entry).text, ...(column.type === 'list' ? { filterOptions: [...(column.values ?? []), notInList] } : {}) } : {}
    const unknown = (entry: ToolEntry) => cell(entry).unknown ? <> <Pill tone="warning">Not in list</Pill></> : null
    if (column.field === 'name') return [{ ...common, value, render: (entry) => <>{entry.name}{!versionShown && entry.version && <small> {entry.version}</small>}</> }]
    if (column.field === 'version') return [{ ...common, value, export: 'always' }]
    if (column.field === 'validationDate') return [{ ...common, value: (entry) => entry.validationDate ?? '', render: (entry) => <ValidationDate file={file} entry={entry} /> }]
    if (column.field === 'validityMonths') return [{ ...common, align: 'right', value: (entry) => validityOf(entry).months ?? '', render: (entry) => <>{periodCell(entry)}{entry.manual.includes('validityMonths') && <small> (entered)</small>}</>, exportValue: (entry) => periodExport(entry) }]
    if (calc === 'upcomingPrr') return [
      { ...common, value, render: (entry) => { const due = dueOf(entry); return due.due ? <>{formatDate(due.due)} <BandPill band={bandFor(bands, due.due, today)} /> <small>({dueFromText(due.from, completionDated(file, entry))})</small></> : '—' } },
      { id: `${column.id}-origin`, label: `${column.name} from`, value: (entry) => cell(entry).origin ?? '', export: 'always', defaultHidden: true, groupable: false },
    ]
    if (calc === 'validationStatus') return [
      { ...common, ...choice, value, render: (entry) => { const found = cell(entry); return <><Pill tone={statusPill[found.text] ?? 'warning'}>{found.text}</Pill>{unknown(entry)}{found.origin && found.origin !== 'calculated' && <small> ({found.origin})</small>}</> } },
      { id: `${column.id}-origin`, label: `${column.name} from`, value: (entry) => cell(entry).origin ?? '', export: 'always', defaultHidden: true, groupable: false },
    ]
    if (calc === 'state') return [{ ...common, ...choice, value, render: (entry) => <Pill tone={stateTone[entryState(entry)]}>{entryStateLabel[entryState(entry)]}</Pill> }]
    if (calc === 'added') return [{ ...common, value, render: (entry) => <>{formatDateTime(entry.addedAt)}{entry.addedBy && <small> · {entry.addedBy}</small>}</> }]
    if (column.type === 'list') return [{ ...common, ...choice, value, render: (entry) => <>{cell(entry).text}{unknown(entry)}</>, title: (entry) => cell(entry).alias ? `Shown for the source value “${String(rawValue(entry, column))}” (alias)` : undefined }]
    if (column.type === 'date') return [{ ...common, value, render: (entry) => cell(entry).text ? formatDate(cell(entry).text) : '—' }]
    if (column.type === 'number') return [{ ...common, align: 'right', value }]
    return [{ ...common, value, ...(column.field === 'id' ? { align: 'right' as const } : {}) }]
  })
  columns.push({ id: 'actions', label: 'Actions', sortable: false, export: false, render: (entry) => { const lock = azureLock(file, entry), noEdit = why || lock.edit, noRemove = why || lock.remove; const name = `${entry.name}${entry.version ? ` ${entry.version}` : ''}`; return <div className="button-row nowrap"><button type="button" className="ghost" disabled={Boolean(noEdit)} title={noEdit || `Edit ${name}`} onClick={() => setDialog({ kind: 'tool', editing: entry })}>Edit</button>{lock.edit && <button type="button" className="ghost" disabled={Boolean(why)} title={why || `Edit the notes and the values typed here of ${name} (the rest comes from Azure DevOps)`} onClick={() => setDialog({ kind: 'notes', entry })}>Edit notes…</button>}<button type="button" className="text-button danger-text" disabled={Boolean(noRemove)} title={noRemove || `Remove ${name}`} onClick={() => setDialog({ kind: 'remove', entry })}>Remove</button></div> } })
  const fromAzure = file.tools.some((entry) => azureLock(file, entry).edit)
  const close = () => setDialog(null)
  return <>
    <StoreNotices env={env} />
    <ToolListNotice env={env} />
    {store.pending && why && <Notice tone="info">{mergeSummary(store.pending)} in the latest fetch of the Tool Validations query — shown here, saved to Git by the next Tool Owner or co-owner who opens the app.</Notice>}
    {/* TVL-40: legacy entries added by hand go at the next fetch or merge. */}
    {handCount > 0 && <Notice tone="warning">{handCount} tool{handCount === 1 ? ' was' : 's were'} added by hand and {handCount === 1 ? 'is' : 'are'} in no source: {handCount === 1 ? 'it is' : 'they are'} removed from the master list, with dates and notes, at the next fetch or merge. Tools come from the sources only — to keep {handCount === 1 ? 'it' : 'them'}, add {handCount === 1 ? 'it' : 'them'} to a source, e.g. a manual list (Setup → Sources).</Notice>}
    <TablePanel title="Master list" count={`${rows.length} of ${file.tools.length} tools`}
      info={<ul><li>Every tool the team has validated, kept in Git ({toolValidationsFile}). A tool that is <strong>in no source any more</strong> — gone from every source it came from — is <strong>removed</strong> from the list at the next fetch or merge, with its dates and notes (TVL-39); a tool another source still holds stays.</li><li>Tools come <strong>from the sources only</strong> — nothing is added by hand: to list a tool, add it to a source, e.g. a manual list (a table page, Setup → Sources). A tool added by hand before (no source) is removed at the next fetch or merge.</li><li>The tools of the <strong>Tool Validations</strong> query are added whenever its data is fetched; the other Tool List sources are merged <strong>by themselves</strong> when their data changes (new tools added, known ones updated); <strong>Merge into master list…</strong> (on the source's own tab, or Setup → Sources) does it on demand and also marks the tools gone from the source.</li><li>The same tool from two sources is one entry: the same name (letter case, spaces and punctuation ignored) and version. A date or period changed by hand is kept when the sources are read again.</li><li>A tool from <strong>Azure DevOps</strong> (the Tool Validations query or another query) is changed there: <strong>Edit</strong> is disabled for it, and <strong>Remove</strong> until Azure DevOps no longer returns it (Not in source now). Its validation date is the <strong>completion date</strong> unless its source maps another, and its due date that date + {defaultValidityMonths} months unless the source gives a period or a due date.</li><li>Rows are <strong>highlighted</strong> by how soon they are due, in the colours of the team's bands (Setup → Due date highlights), with the band named in the Due date cell.</li><li>The Tool Owner and the list's co-owners change it; everyone else reads it.</li>{fromAzure && <li><strong>Tools from Azure DevOps are changed there</strong>: Edit is disabled for them (Edit notes… changes their notes here), and Remove until Azure DevOps no longer returns them.</li>}{bands.length > 0 && <li><BandLegend bands={bands} /></li>}</ul>}>
      {/* TVL-64: the Azure DevOps sentence and the highlight legend are in the ⓘ (above); only a missing right is shown here. */}
      <WriteBlocked reason={why} />
      <DataTable id="tool-validations:master-columns" className="tool-one-line" groupFilter rows={rows} rowKey={(entry) => entry.key} columns={columns} exportName="Tool validations master list" defaultSort={{ id: 'name' }} rowClassName={(entry) => bandClass(bandFor(bands, dueOf(entry).due, today))}
        oneLine toolbar={<>
          <div className="segmented" role="group" aria-label="Status">{([['all', 'All'], ['in-source', `In source (${countOf('in-source')})`], ...(countOf('gone') ? [['gone', `Not in source now (${countOf('gone')})`]] : []), ...(handCount ? [['manual', `Added by hand (${handCount})`]] : [])] as [StateFilter, string][]).map(([key, label]) => <button key={key} type="button" aria-pressed={shownFilter === key} onClick={() => setFilter(key)}>{label}</button>)}</div>
          <input className="search" type="search" aria-label="Search the master list" placeholder="Search every column" value={search} onChange={(event) => setSearch(event.target.value)} />
          <button type="button" className="ghost" disabled={shownFilter === 'all' && !search} onClick={() => { setFilter('all'); setSearch('') }}>Reset filters</button>
        </>}
        empty={<EmptyState title={file.tools.length ? 'No tools match the filters.' : 'The master list has no tools yet.'} detail={file.tools.length ? 'Reset filters to see every tool.' : 'Fetch the Tool Validations query (↻) or merge a source (its tab, or Setup → Sources): tools come from the sources only.'} />} />
    </TablePanel>
    {dialog?.kind === 'tool' && <ToolDialog env={env} editing={dialog.editing} onClose={close} />}
    {dialog?.kind === 'notes' && <NotesDialog env={env} entry={dialog.entry} onClose={close} />}
    {dialog?.kind === 'remove' && <RemoveDialog env={env} entry={dialog.entry} onClose={close} />}
  </>
}
// A save of the list from a pop-up: the error stays in the pop-up (UI-STANDARDS §3) and in Background jobs.
// TVL-10, TVL-40: Edit of a tool already listed — there is no adding by hand (tools come from the sources only).
function ToolDialog({ env, editing, onClose }: { env: ToolValidationsEnv; editing: ToolEntry; onClose: () => void }) {
  const [form, setForm] = useState<ToolEdit>(() => editOf(editing, columnsOf(env.store.file)))
  const { busy, error, setError, run } = useSaving(env, onClose)
  const locked = nameLocked(editing)
  const set = (patch: Partial<ToolEdit>) => setForm((current) => ({ ...current, ...patch }))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problem = editProblem(env.store.file, form, editing.key)
    if (problem) { setError(problem); return }
    const name = form.name.trim()
    void run(saveTool(env.store.file, form, stampNow(), env.who, editing.key), `Tool Validations: change ${name}${form.version.trim() ? ` ${form.version.trim()}` : ''}`, `Tool Validations · change ${name}`)
  }
  const preview = dueOf({ validationDate: form.validationDate || undefined, validityMonths: Number(form.validityMonths) || undefined, dueDate: form.dueDate || undefined, manual: form.dueDate ? ['dueDate'] : [] })
  return <Modal title={`Edit ${editing.name}`} eyebrow="TOOL VALIDATIONS · MASTER LIST" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <RequiredLegend />
      <label><span className="field-label">Tool name<RequiredMark /></span><input required maxLength={200} disabled={locked} value={form.name} onChange={(event) => set({ name: event.target.value })} /><small>{locked ? 'From its source: the name and version are how it is matched, so they are not changed here.' : 'Added by hand, in no source: it is removed at the next fetch or merge unless a source holds it — matched by name (letter case, spaces and punctuation ignored) and version.'}</small></label>
      <label>Version<input maxLength={60} disabled={locked} value={form.version} onChange={(event) => set({ version: event.target.value })} /><small>Different versions are separate entries.</small></label>
      <div className="form-row">
        <label>Validation date<input type="date" value={form.validationDate} onChange={(event) => set({ validationDate: event.target.value })} /><small>Changed here, it is kept when the sources are read again; emptied, the sources fill it.</small></label>
        <label>Validity period in months<input type="number" min={1} max={600} step={1} inputMode="numeric" value={form.validityMonths} onChange={(event) => set({ validityMonths: event.target.value })} /><small>E.g. 24 for two years. Leave empty for {defaultValidityMonths} months (default).</small></label>
      </div>
      <label>Due date<input type="date" value={form.dueDate} onChange={(event) => set({ dueDate: event.target.value })} /><small>Leave empty to use validation date + validity period ({defaultValidityMonths} months when none is given). An explicit due date wins. {preview.due ? `Due ${formatDate(preview.due)} (${dueFromLabel[preview.from === 'source' ? 'entered' : preview.from]}).` : 'No due date yet.'}</small></label>
      <ColumnFields file={env.store.file} entry={editing} values={form.columns ?? {}} onChange={(id, value) => set({ columns: { ...form.columns, [id]: value } })} />
      <label>Notes<textarea maxLength={2000} rows={3} value={form.notes} onChange={(event) => set({ notes: event.target.value })} /></label>
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Save to Git" why={env.store.reason} />
    </form>
  </Modal>
}
// TVL-30: the notes of a tool from Azure DevOps — the one field changed here; the rest is shown read only.
function NotesDialog({ env, entry, onClose }: { env: ToolValidationsEnv; entry: ToolEntry; onClose: () => void }) {
  const [notes, setNotes] = useState(entry.notes ?? '')
  const [typed, setTyped] = useState<Record<string, string>>(() => editOf(entry, columnsOf(env.store.file)).columns ?? {})
  const { busy, error, setError, run } = useSaving(env, onClose)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const form = { ...editOf(entry, columnsOf(env.store.file)), notes, columns: typed }
    const problem = editProblem(env.store.file, form, entry.key)
    if (problem) { setError(problem); return }
    void run(saveTool(env.store.file, form, stampNow(), env.who, entry.key), `Tool Validations: notes of ${entry.name}${entry.version ? ` ${entry.version}` : ''}`, `Tool Validations · notes of ${entry.name}`)
  }
  return <Modal title={`Edit notes of ${entry.name}`} eyebrow="TOOL VALIDATIONS · MASTER LIST" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <p className="muted">{entry.name}{entry.version ? ` ${entry.version}` : ''} comes from Azure DevOps ({sourceNames(env.store.file, entry)}): its dates are changed there. Only the notes and the columns no Azure DevOps field fills are kept here.</p>
      <ColumnFields file={env.store.file} entry={entry} values={typed} onChange={(id, value) => setTyped((current) => ({ ...current, [id]: value }))} onlyUnlocked />
      <label>Notes<textarea maxLength={2000} rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Save to Git" why={env.store.reason} />
    </form>
  </Modal>
}
function RemoveDialog({ env, entry, onClose }: { env: ToolValidationsEnv; entry: ToolEntry; onClose: () => void }) {
  const { busy, error, run } = useSaving(env, onClose)
  const holding = Object.entries(entry.sources).filter(([, link]) => link.inSource).map(([id]) => { const found = env.store.file.sources.find((source) => source.id === id); return found ? sourceLabel(found) : id })
  return <Modal title={`Remove ${entry.name}`} eyebrow="TOOL VALIDATIONS · MASTER LIST" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void run(removeTool(env.store.file, entry.key), `Tool Validations: remove ${entry.name}${entry.version ? ` ${entry.version}` : ''}`, `Tool Validations · remove ${entry.name}`) }}>
      <p>Remove <strong>{entry.name}{entry.version ? ` ${entry.version}` : ''}</strong> from the master list for everyone, with its dates and notes? {toolValidationsFile} keeps its history in Git.</p>
      {holding.length > 0 && <Notice tone="warning">It is still in {holding.join(', ')}: it comes back the next time {holding.length === 1 ? 'that source is' : 'those sources are'} read (fetched or merged).</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label={`Remove ${entry.name}`} why={env.store.reason || azureLock(env.store.file, entry).remove} danger />
    </form>
  </Modal>
}
