import { lazy, Suspense, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { recordJob } from '../backgroundJobs'
import { outcomeText } from '../gitSaveQueue'
import { defaultIcon, deleteReason, gitReasonOf, isHidden, kindLabel as pageKindLabel, kindOf, onDemandGroup, removePlacement, serializeMenuLayout, setHidden, withListOwners, type PageKind } from '../menuLayout'
import { renamePage } from '../onDemand'
import { createPage } from '../useMenuLayout'
import { usePageNameClash } from '../usePageNames'
import { utcToday } from '../businessTime'
import { formatDate, formatDateTime, monthName } from '../format'
import { statusText, type ToolMonthStatus, type ToolStatusRow } from '../toolQueries'
import { readSource, type SourceRead } from '../toolSources'
import { noDueStatus, sourceLabel, toolListTabLabel, columnCell, columnsOf, mappableColumns, notInList, rawValue, type ColumnDef, mergeStateOf, addSource, emptyMapping, toolListColumns, categoryLabel, categoryOf, categoryProblem, feedsMasterList, setCategory, sourceCategories, type SourceCategory, azureLock, completionDated, completionNote, dueFromText, isAzureKind, readsCompletion, cleanDays, daysLeftText, defaultValidityMonths, dueFromLabel, dueOf, editOf, editProblem, entryState, entryStateLabel, expiryRows, guessMapping, kindLabel, mappingFields, mappingFor, markMerged, maxExpiryDays, mergeSource, mergeSummary, nameLocked, removeSource, toolsOnlyIn, removeTool, saveTool, setMapping, setTeam, sourceKinds, sourceProblem, statusLabel, openToolTab, toolKey, toolTabDocuments, toolTabTools, toolTabExpiry, mapped, noField, isAzureField, toolTabMaster, toolTabSetup, toolTabs, toolValidationsFile, addTab, addTabReason, customToolTabs, hiddenPageChoices, listReason, parseToolValidations, tabOwnerCounts, tabOwnersBehind, tabOwnersLayout, maxCustomTabs, maxTabName, moveTab, removeTab, renameTab, tabNameProblem, validityOf, bandCounts, bandFor, bandLabel, bandShort, bandsOf, colourLabel, defaultHighlights, highlightColours, highlightsProblem, maxHighlightDays, maxHighlights, setHighlights, sortBands, streamSourceId, type CustomTab, type EntryState, type ExpiryRow, type ExpiryStatus, type ToolEdit, type ToolEntry, type ToolInput, type ToolMapping, type ToolSource, type ToolSourceKind, type ToolValidationsFile, type HighlightBand, type HighlightColour, confirmedToolList, rememberToolList } from '../toolValidations'
import { ownedMenu } from '../ownedMenu'
import { streamLabel } from '../streams'
import { useToolValidationsEnv, type CustomTabsEnv, type SourceData, type ToolValidationsEnv } from '../useToolValidations'
import { DataTable, type DataColumn } from './DataTable'
import { OwnersField, PageNameField } from './PageDialogs'
import { usePageTypeChoice } from '../usePageTypeChoice'
import { remember, remembered, ResultTabs } from './ResultTabs'
import { Actions, stampNow, useSaving } from './toolSaving'
import { ColumnDialog, ColumnFields, ColumnsPanel, RemoveValueListsDialog, RemoveColumnDialog, type ColumnDialogState } from './ToolColumns'
import { EmptyState, Modal, Notice, Panel, Pill, RequiredLegend, RequiredMark, SaveQueueStatus, Segmented, SettingsSummary, TablePanel, WriteBlocked } from './ui'

// TVL-08…TVL-12, TVL-14: the Tool Validations Release page's tabs — Expiry list (what is overdue or due soon in the
// viewer's own window of N days: the tiles, then the expiry table; the owners set the team default there too), Master
// list (every tool kept in Git, with its Current Month Status, TVL-35), Tool List [TFS] and Validation Documents [TFS]
// (the two queries' rows, TVL-31, each with Table | Source), one tab per other source named after it (each with
// Table | Source, TVL-52, TVL-53, TVL-58) and Setup last (the sources and the team settings). Everyone reads them; the Tool Owner and the list's
// co-owners change them (TVL-11), each change saved to Git (GIT-17) with its result under Background jobs (UI-STANDARDS §8).


const pillTone: Record<ExpiryStatus, 'danger' | 'warning' | 'neutral' | 'info'> = { overdue: 'danger', due: 'warning', none: 'neutral', later: 'info' }
const stateTone: Record<EntryState, 'open' | 'warning' | 'neutral'> = { 'in-source': 'open', gone: 'warning', manual: 'neutral' }
const sourceNames = (file: ToolValidationsFile, entry: ToolEntry) => Object.entries(entry.sources).map(([id, link]) => `${((source) => source ? sourceLabel(source) : id)(file.sources.find((source) => source.id === id))}${link.inSource ? '' : ' (not in it now)'}`).join(', ')
// TVL-06: the validity period shown — the entry's own; "24 (default)" when the default gives its due date; else —.
type PeriodOf = Parameters<typeof validityOf>[0]
const periodCell = (entry: PeriodOf) => { const period = validityOf(entry); return period.defaulted ? <>{period.months} <small>(default)</small></> : period.months ? `${period.months}` : '—' }
const periodExport = (entry: PeriodOf) => { const period = validityOf(entry); return period.defaulted ? `${period.months} (default)` : period.months ?? '' }

// ---- TVL-28: the due date highlights on the Expiry list and the Master list — the row tinted in its band's colour, a
// marker with the band's text in the Due date cell (not colour alone) and a legend of the bands above the table ----
const bandClass = (band?: HighlightBand) => band ? `tvl-hl tvl-hl-${band.colour}` : undefined
const BandPill = ({ band }: { band?: HighlightBand }) => band ? <span className={`pill tvl-band tvl-band-${band.colour}`} title={bandLabel(band)}>{bandShort(band)}</span> : null
const Swatch = ({ colour }: { colour: HighlightColour }) => <span className={`tvl-swatch tvl-band-${colour}`} aria-hidden="true" />
// TVL-64: shown in the ⓘ of the Master list and the Validation expiry table (until TVL-64 a line above the table).
function BandLegend({ bands }: { bands: HighlightBand[] }) {
  if (!bands.length) return null
  return <p className="tvl-legend" aria-label="Due date highlights"><span className="muted">Highlighted:</span>{bands.map((band) => <span key={band.days} className="tvl-legend-item"><Swatch colour={band.colour} />{bandLabel(band)}</span>)}<span className="muted">(an overdue tool is in the first band; set on Setup)</span></p>
}

// TVL-06, TVL-29: the validation date with where it comes from — "(entered)" by hand, "(completion date)" when it is the
// completion date of Azure DevOps (Stream mapping → Tool Validations queries → Completion date).
function ValidationDate({ file, entry }: { file: ToolValidationsFile; entry: ToolEntry }) {
  return <>{formatDate(entry.validationDate, '—')}{entry.manual.includes('validationDate') ? <small> (entered)</small> : completionDated(file, entry) ? <small> {completionNote}</small> : null}</>
}

// Without the app's provider (never in the app itself) the tabs say so instead of failing.
function Missing() { return <Panel><EmptyState title="The Tool Validations master list is not available here." /></Panel> }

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
  // TVL-87: the name of the Working Page tab of a manual list, as the tab row shows it.
  const workingLabelOf = (source: ToolSource) => all.find((tab) => tab.working?.id === source.id)?.label ?? 'Working Page'
  const extra = all.filter((tab) => tab.key !== toolTabExpiry)
    .map((tab) => ({ key: tab.key, label: tab.label, node: tab.key === toolTabMaster ? <>{masterTop}<ToolMasterList status={status} /></> : tab.key === toolTabTools ? <TfsTabs id={`${id}:tfs`} table={toolList} info={toolListInfo} category="tools" /> : tab.key === toolTabDocuments ? <TfsTabs id={`${id}:documents`} table={documents} info={documentsInfo} category="documents" /> : tab.key === toolTabSetup ? <ToolSetup /> : env && tab.source ? <SourceTab key={tab.source.id} id={`${id}:source:${tab.source.id}`} env={env} source={tab.source} working={tab.custom ? workingLabelOf(tab.source) : undefined} /> : env && tab.custom ? <CustomTabView env={env} tab={tab.custom} /> : <Missing /> }))
  // TVL-87: a manual list's Working Page tab (`tab.working`) shows its table page as an owners' tab does (CustomTabView).
  // TVL-58: "Tool List [Other Source]" remembered from before opens the source its sub tab row remembered (`${id}:sources`).
  return <ResultTabs id={id} mainKey={toolTabExpiry} mainLabel="Expiry list" main={<ToolExpiryTab status={status} />} extra={extra} open={(chosen, keys) => openToolTab(chosen, keys, remembered(`${id}:sources`))} />
}
// TVL-76 (UI-STANDARDS §7 view switch): the two views of a source's tab — Table (opens first) and Source — are a Segmented
// switch above the content, not a second tab row under the tab; the choice is kept per tab in this browser tab.
// TVL-88: a Tool List source of its own tab names its first view "Preview before merge" (`first`); the stored choice
// stays 'table', so a view remembered before opens the same view.
type TableView = 'table' | 'source'
const previewLabel = 'Preview before merge'
function TableOrSource({ id, table, source, first = 'Table' }: { id: string; table: ReactNode; source: ReactNode; first?: string }) {
  const [view, setView] = useState<TableView>(() => remembered(id) === 'raw' || remembered(id) === 'source' ? 'source' : 'table')
  const choose = (next: TableView) => { setView(next); remember(id, next) }
  return <>
    <div className="tool-view-switch"><Segmented label={`${first} or source`} value={view} onChange={choose} options={[{ key: 'table', label: first }, { key: 'source', label: 'Source' }]} /></div>
    {view === 'table' ? table : source}
  </>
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
        empty={<EmptyState title={all.length ? (status === 'overdue' && !search ? 'No tool is overdue.' : 'No tools match the filters.') : file.tools.length ? `No tool is overdue, due within ${days} days or without a due date.` : 'The master list has no tools yet.'} detail={all.length ? (status === 'overdue' && !search ? 'Choose All, Due soon or No due date to see the others.' : 'Reset filters to see the overdue tools; choose All to see every tool listed here.') : file.tools.length ? 'Widen the window, or see every tool on the Master list tab.' : 'Fetch the Tool Validations query (↻), or add a tool on the Master list tab.'} />} />
    </TablePanel>
  </>
}

const choicesFor = (kind: Exclude<ToolSourceKind, 'stream'>, data: SourceData): [string, string][] => kind === 'azure' ? data.azure.map((entry) => [entry.id, entry.name]) : kind === 'windchill' ? data.windchill.map((entry) => [entry.id, entry.name]) : data.pages.map((entry) => [entry.id, entry.name])

// ---- TVL-10, TVL-12: the Master list ----
type StateFilter = 'all' | EntryState
type ToolDialogState = { kind: 'tool'; editing: ToolEntry } | { kind: 'notes'; entry: ToolEntry } | { kind: 'remove'; entry: ToolEntry }
// The notices about the list's file in Git, on the Master list and on Setup: not connected, not readable, its save queue.
function StoreNotices({ env }: { env: ToolValidationsEnv }) {
  const { store } = env
  return <>
    {!store.connected && <Notice tone="info">Connect Git storage (My settings → Servers and PATs) to keep the master list for the team. Until then the tools of the Tool Validations query fetched here are shown, not kept.</Notice>}
    {store.error && <Notice tone="warning">{toolValidationsFile} could not be read from Git: {store.error} The master list last read here is shown and cannot be changed.</Notice>}
    {store.refused.length > 0 && <Notice tone="warning">Not used — {toolValidationsFile} in Git: {store.refused.map((entry) => `${entry.name}: ${entry.reason}`).join(' · ')}</Notice>}
    <SaveQueueStatus state={store.queue} onRetry={() => void store.retry()} />
  </>
}
// TVL-55, TVL-56: the automatic append was skipped as a whole — the Tool Validations query is read from another
// connection than the one the master list remembers (or none is remembered and tools would be marked or removed). Says
// why and how to resolve it; a Tool Owner or co-owner confirms the connection after the preview of its merge.
function ToolListNotice({ env }: { env: ToolValidationsEnv }) {
  const [open, setOpen] = useState(false)
  const blocked = env.store.blocked
  // KB-362: the save shows the confirmed list at once (blocked is null from then on), so the pop-up stays open by
  // itself until the write to Git has finished — with Saving to Git… and, when it fails, the error (UI-STANDARDS §3).
  const dialog = open ? <ToolListDialog env={env} onClose={() => setOpen(false)} /> : null
  if (!blocked) return dialog
  const stream = streamLabel('Tool Validations'), now = blocked.now || 'no connection'
  const tools = `${blocked.count} of its tools`
  const why = env.store.reason || (!blocked.connection ? `No ${stream} connection is set up here.` : !blocked.result ? `Fetch “${now}” first: the preview needs its data.` : '')
  return <>
    <Notice tone="warning" className="tool-list-guard">
      {blocked.why === 'unconfirmed' ? <>The master list does not say yet which connection its Tool List is, and “{now}” no longer holds {tools}. Nothing was merged. A Tool Owner or co-owner checks it with <strong>Use this connection as the Tool List…</strong></>
        : blocked.why === 'unknown' ? <>The connection the {stream} query is read from cannot be told, so nothing was merged and no tool is marked or removed. Check the {stream} connections in Admin → Streams → Stream mapping.</>
        : <>The {stream} query is now read from “{now}”{blocked.why === 'local' ? ' (a connection set up on this computer only)' : ''}; the master list was last merged from {blocked.remembered}{blocked.why === 'local' ? `, and “${now}” no longer holds ${tools}` : ''}. Nothing was merged, so no tool is marked or removed. If the name of the Tool List connection was changed, give it a name that starts with {stream} again (Admin → Streams → Stream mapping), or check the roles in {stream} queries. If “{now}” is the new Tool List, a Tool Owner or co-owner confirms it with <strong>Use this connection as the Tool List…</strong></>}
      {blocked.why !== 'unknown' && <> <button type="button" className="ghost" disabled={Boolean(why)} onClick={() => setOpen(true)}>Use this connection as the Tool List…</button></>}
    </Notice>
    {blocked.why !== 'unknown' && <WriteBlocked reason={why && `Use this connection as the Tool List…: ${why}`} />}
    {dialog}
  </>
}
// The preview of that merge (as Merge into master list…, TVL-05) and, on its main action only, one save: the merge and
// the remembered connection.
function ToolListDialog({ env, onClose }: { env: ToolValidationsEnv; onClose: () => void }) {
  const { busy, error, run } = useSaving(env, onClose)
  // The preview shown is the one saved: kept as it was when the pop-up opened.
  const [blocked] = useState(env.store.blocked)
  const result = blocked?.result, connection = blocked?.connection
  if (!blocked || !result || !connection) return null
  const list = (names: string[]) => names.length > 8 ? `${names.slice(0, 8).join(', ')} and ${names.length - 8} more` : names.join(', ')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (env.store.reason) return
    const id = confirmedToolList(blocked.ref, connection, blocked.nameOf)
    const name = connection.name.replace(/\s+/g, ' ').trim().slice(0, 80)
    void run(rememberToolList(markMerged(result.file, streamSourceId, stampNow(), env.who || undefined), id), `Tool Validations: ${name} confirmed as the Tool List — ${mergeSummary(result)}`, `Tool Validations · use ${name} as the Tool List`)
  }
  const nothing = !result.added.length && !result.updated.length && !result.gone.length && !result.removed.length
  return <Modal title={`Use “${connection.name}” as the Tool List?`} eyebrow="TOOL VALIDATIONS · MASTER LIST" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <p>The master list is merged with the rows of <strong>{connection.name}</strong> and remembers it as its Tool List connection, in one save to Git: <strong>{mergeSummary(result)}</strong>.{blocked.remembered && <> It was last merged from {blocked.remembered}.</>}</p>
      {nothing ? <p className="muted">No tool is added, updated, marked or removed.</p> : <ul>
        {result.added.length > 0 && <li>New: {list(result.added)}</li>}
        {result.updated.length > 0 && <li>Linked or updated (a date changed by hand stays): {list(result.updated)}</li>}
        {result.removed.length > 0 && <li>Removed from the master list — in no source any more, with their dates and notes: {list(result.removed)}</li>}
        {result.gone.length > result.removed.length && <li>Marked Not in source now, kept — another source still holds them: {list(result.gone.filter((name) => !result.removed.includes(name)))}</li>}
      </ul>}
      {(result.gone.length > 0 || result.removed.length > 0) && <Notice tone="warning">Check that “{connection.name}” is the query with one row per tool. If it is the Validation Documents query, choose Cancel and give the Tool List connection its name back.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Use as the Tool List" why={env.store.reason} />
    </form>
  </Modal>
}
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

// ---- TVL-01, TVL-07, TVL-09, TVL-11, TVL-14: the Setup tab — the sources and the team settings ----
type Dialog = ColumnDialogState | { kind: 'team' } | { kind: 'highlights' } | { kind: 'add-source' } | { kind: 'mapping'; source: ToolSource } | { kind: 'merge'; source: ToolSource } | { kind: 'remove-source'; source: ToolSource } | { kind: 'add-tab' } | { kind: 'add-existing-tab' } | { kind: 'rename-tab'; tab: CustomTab } | { kind: 'remove-tab'; tab: CustomTab }
export function ToolSetup() {
  const env = useToolValidationsEnv()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  if (!env) return <Missing />
  const file = env.store.shown, why = env.store.reason
  const close = () => setDialog(null)
  return <>
    <StoreNotices env={env} />
    <ColumnsPanel env={env} why={why} open={setDialog} />
    <SourcesPanel env={env} why={why} open={setDialog} />
    <TabsPanel env={env} why={why} open={setDialog} />
    <Panel title="Team settings" info="The team default of the expiry window and the co-owners of the list, kept in the master list's file in Git. Each person may look at their own window on the Expiry list tab, where the owners may also set the team default."
      action={<button type="button" className="ghost" disabled={Boolean(why)} title={why || 'Change the team default and the co-owners'} onClick={() => setDialog({ kind: 'team' })}>Edit…</button>}>
      <SettingsSummary rows={[['Expiry window (team default)', `${file.defaultDays} days`], ['Co-owners', file.owners.length ? file.owners.join(', ') : 'Nobody yet — only Tool Owners change the list']]} />
      <WriteBlocked reason={why} />
    </Panel>
    <HighlightsPanel env={env} why={why} open={setDialog} />
    {dialog?.kind === 'column' && <ColumnDialog env={env} column={dialog.column} onClose={close} />}
    {dialog?.kind === 'remove-column' && <RemoveColumnDialog env={env} column={dialog.column} onClose={close} />}
    {dialog?.kind === 'remove-value-lists' && <RemoveValueListsDialog env={env} onClose={close} />}
    {dialog?.kind === 'team' && <TeamDialog env={env} onClose={close} />}
    {dialog?.kind === 'highlights' && <HighlightsDialog env={env} onClose={close} />}
    {dialog?.kind === 'add-source' && <AddSourceDialog env={env} onClose={close} />}
    {dialog?.kind === 'mapping' && <MappingDialog env={env} source={dialog.source} onClose={close} />}
    {dialog?.kind === 'merge' && <MergeDialog env={env} source={dialog.source} onClose={close} />}
    {dialog?.kind === 'remove-source' && <RemoveSourceDialog env={env} source={dialog.source} onClose={close} />}
    {dialog?.kind === 'add-tab' && env.pages && <AddTabDialog env={env} pages={env.pages} onClose={close} />}
    {dialog?.kind === 'add-existing-tab' && env.pages && <AddExistingTabDialog env={env} pages={env.pages} onClose={close} />}
    {dialog?.kind === 'rename-tab' && env.pages && <RenameTabDialog env={env} pages={env.pages} tab={dialog.tab} onClose={close} />}
    {dialog?.kind === 'remove-tab' && env.pages && <RemoveTabDialog env={env} pages={env.pages} tab={dialog.tab} onClose={close} />}
  </>
}

function SourcesPanel({ env, why, open }: { env: ToolValidationsEnv; why: string; open: (dialog: Dialog) => void }) {
  const file = env.store.shown
  return <Panel title="Sources" info={<ul><li><strong>{toolListTabLabel}</strong>: the connection named “Tool Validations”; its tools are added to the master list whenever its data is fetched.</li><li><strong>Another Azure DevOps query</strong>, a <strong>Windchill export</strong> or a <strong>manual list</strong> (a Table page of the app, e.g. one added under On-Demand): read on its own page, shown on a tab of its own named after the source (Preview before merge: its rows as mapped, Merged or Not merged yet, and Merge into master list…; Source: its details — a Validation Documents source: Table · Source), a manual list's table page on the tab <strong>Working Page</strong> right after it (“Working Page · &lt;source&gt;” with more than one) and merged into the master list <strong>by themselves</strong> once the field mapping is saved and whenever the data changes (new tools added, known ones updated; a tool gone from the source stays); <strong>Merge into master list…</strong> merges on demand, shows what changes before it saves, and also marks tools gone from the source.</li><li>Each source is read with its <strong>field mapping</strong> — which field or column gives the tool name, version, validation date, validity period and due date. Until the mapping is saved, the app's guesses are used (marked “Guessed”).</li><li><strong>Category</strong>, asked when a source is added and changed in its Edit mapping…: only a <strong>Tool List</strong> feeds the master list. A <strong>Validation Documents</strong> source keeps its own tab with every column of its rows and never adds to or changes the master list; changed to Validation Documents, the tools it fed stay, marked “Not in source now” for it.</li></ul>}
    action={<button type="button" className="ghost" disabled={Boolean(why)} title={why || 'Add another source'} onClick={() => open({ kind: 'add-source' })}>＋ Add source…</button>}>
    <WriteBlocked reason={why} />
    <ToolListNotice env={env} />
    <div className="azure-table tool-sources"><table><thead><tr><th>Source</th><th>Category</th><th>Reads</th><th>Field mapping</th><th className="num">Tools</th><th>Last merged</th><th>Actions</th></tr></thead><tbody>
      {file.sources.map((source) => {
        const read = readSource(source, env.sources)
        const mapping = mappingFor(source, read.options, columnsOf(file))
        const tools = file.tools.filter((entry) => entry.sources[source.id]?.inSource).length
        const feeds = feedsMasterList(source)
        return <tr key={source.id}>
          <td><strong>{sourceLabel(source)}</strong><small>{kindLabel(source.kind)}</small></td>
          <td><Pill tone={feeds ? 'info' : 'neutral'}>{categoryLabel(categoryOf(source))}</Pill></td>
          <td><small className="plain">{read.target || '—'}{read.missing ? ` — ${read.missing}` : ` · ${read.rows} row${read.rows === 1 ? '' : 's'}`}</small></td>
          <td><small className="plain">{!feeds ? 'Not needed — every column is listed on its tab' : <>{source.mapping.confirmed ? 'Saved' : <Pill tone="warning">Guessed</Pill>} {fieldsOf(source).filter((field) => mapped(mapping, field.key)).map((field) => `${field.label}: ${optionLabel(read.options, mapping[field.key]!)}`).join(' · ') || 'Nothing mapped'}</>}</small></td>
          <td className="num">{feeds ? tools : '—'}</td>
          <td><small className="plain">{!feeds ? 'Never (Validation Documents)' : source.kind !== 'stream' ? (mergeState(env, source, read).text || 'Not yet') : source.mergedAt ? `${formatDateTime(source.mergedAt)}${source.mergedBy ? ` · ${source.mergedBy}` : ''}` : 'At each fetch'}</small></td>
          <td><div className="button-row nowrap">
            <button type="button" className="ghost" disabled={Boolean(why)} title={why || `Set which fields of ${sourceLabel(source)} are read`} onClick={() => open({ kind: 'mapping', source })}>Edit mapping…</button>
            {source.kind !== 'stream' && feeds && <button type="button" className="ghost" disabled={Boolean(why || read.missing)} title={why || read.missing || `Merge the tools of ${sourceLabel(source)} into the master list`} onClick={() => open({ kind: 'merge', source })}>Merge into master list…</button>}
            {source.kind !== 'stream' && <button type="button" className="text-button danger-text" disabled={Boolean(why)} title={why || `Remove the source ${sourceLabel(source)}`} onClick={() => open({ kind: 'remove-source', source })}>Remove</button>}
          </div></td>
        </tr>
      })}
    </tbody></table></div>
  </Panel>
}
// TVL-34: ID, Used by, Validated and Type are mapped for an Azure DevOps source only.
const fieldsOf = (source: Pick<ToolSource, 'kind'>) => mappingFields.filter((field) => !field.azureOnly || isAzureKind(source.kind))
const optionLabel = (options: [string, string][], key: string) => options.find(([value]) => value === key)?.[1].replace(/ \(.*\)$/, '') ?? key

// ---- TVL-52, TVL-58: the tab of one other source — Table (its rows as read with its field mapping) | Source (what it
// reads from, category, mapping and merge state, Edit mapping…, Merge into master list…, Remove…) ----
interface SourceRow { index: number; input: ToolInput; listed: boolean }
const howToLoad = (source: ToolSource) => source.kind === 'azure' ? 'Open its page (Release Details or the menu group it is in) and fetch it there with ↻ — read only, nothing is written to Azure DevOps — then come back to this tab.'
  : source.kind === 'windchill' ? 'Import the Windchill export (Import Windchill export), or load it from Git on its page, then come back to this tab.'
  : 'Open its table page and add its rows (or wait until it is read from Git), then come back to this tab.'
// TVL-37, TVL-87: `working` — the source's table page is also one of the owners' tabs: it is the tab named `working`
// (Working Page) right after this one, where its rows are entered; this tab shows only the source's rows and details.
// TVL-88: a Tool List source's views are Preview before merge · Source; a Validation Documents source's Table · Source.
function SourceTab({ id, env, source, working }: { id: string; env: ToolValidationsEnv; source: ToolSource; working?: string }) {
  const detail = working ? `Add its rows on the ${working} tab; they show here as soon as they are in its table.` : undefined
  const feeds = feedsMasterList(source)
  const table = feeds ? <ToolListSourceTab env={env} source={source} detail={detail} /> : <DocumentsSourceTab env={env} source={source} detail={detail} />
  return <TableOrSource id={id} first={feeds ? previewLabel : 'Table'} table={table} source={<SourceDetails env={env} source={source} />} />
}
// TVL-52: the Source sub tab — one panel with the source's details and its actions, each with the pop-up and the rights it
// has on Setup → Sources (TVL-01, TVL-05, TVL-07, TVL-11). The Tool Validations query (TVL-53) has Edit mapping… only.
function SourceDetails({ env, source }: { env: ToolValidationsEnv; source: ToolSource }) {
  const [dialog, setDialog] = useState<'mapping' | 'merge' | 'remove' | null>(null)
  const why = env.store.reason, file = env.store.shown
  const read = useMemo(() => readSource(source, env.sources), [source, env.sources])
  const feeds = feedsMasterList(source), stream = source.kind === 'stream'
  const mapping = mappingFor(source, read.options, columnsOf(file)), state = mergeState(env, source, read)
  const tools = file.tools.filter((entry) => entry.sources[source.id]?.inSource).length
  const mappedText = fieldsOf(source).filter((field) => mapped(mapping, field.key)).map((field) => `${field.label}: ${optionLabel(read.options, mapping[field.key]!)}`).join(' · ')
  const close = () => setDialog(null)
  return <>
    <Panel title="Source" info={<ul><li>What <strong>{sourceLabel(source)}</strong> reads from, its category and how it is merged into the master list; the same pop-ups and rights as <strong>Setup → Sources</strong>.</li><li>Its rows are on the <strong>{feeds ? previewLabel : 'Table'}</strong> view of this tab.</li></ul>}
      action={<div className="button-row">
        <button type="button" className="ghost" disabled={Boolean(why)} title={why || `Set which fields of ${sourceLabel(source)} are read`} onClick={() => setDialog('mapping')}>Edit mapping…</button>
        {!stream && feeds && <button type="button" className="primary" disabled={Boolean(why || read.missing)} title={why || read.missing || `Merge the tools of ${sourceLabel(source)} into the master list`} onClick={() => setDialog('merge')}>Merge into master list…</button>}
        {!stream && <button type="button" className="text-button danger-text" disabled={Boolean(why)} title={why || `Remove the source ${sourceLabel(source)}`} onClick={() => setDialog('remove')}>Remove…</button>}
      </div>}>
      <SettingsSummary rows={[
        ['Reads from', `${kindLabel(source.kind)} · ${read.target || '—'}${read.missing ? ` — ${read.missing}` : ` · ${read.rows} row${read.rows === 1 ? '' : 's'}`}`],
        ['Category', categoryLabel(categoryOf(source))],
        ['Field mapping', !feeds ? 'Not needed — every column is listed on the Table sub tab' : <>{source.mapping.confirmed ? <Pill tone="open">Confirmed</Pill> : <Pill tone="warning">Guessed</Pill>} {mappedText || 'Nothing mapped'}</>],
        ['Master list', !feeds ? 'Never adds to or changes it' : stream ? (source.mergedAt ? `${formatDateTime(source.mergedAt)}${source.mergedBy ? ` · ${source.mergedBy}` : ''}` : 'Merged at each fetch') : state.text || 'Not yet'],
        ...(feeds ? [['Tools from it', String(tools)] as [string, ReactNode]] : []),
      ]} />
      <WriteBlocked reason={why} />
    </Panel>
    {dialog === 'mapping' && <MappingDialog env={env} source={source} onClose={close} />}
    {dialog === 'merge' && <MergeDialog env={env} source={source} onClose={close} />}
    {dialog === 'remove' && <RemoveSourceDialog env={env} source={source} onClose={close} />}
  </>
}
// TVL-32: a Validation Documents source's Table sub tab — its rows with every column of the source, in its order; nothing is merged.
interface DocumentRow { index: number; cells: Record<string, string> }
function DocumentsSourceTab({ env, source, detail }: { env: ToolValidationsEnv; source: ToolSource; detail?: string }) {
  const read = useMemo(() => readSource(source, env.sources), [source, env.sources])
  const table = useMemo(() => read.missing ? { columns: [], rows: [] } : read.table(), [read])
  const rows: DocumentRow[] = table.rows.map((cells, index) => ({ index, cells }))
  const columns: DataColumn<DocumentRow>[] = table.columns.map(([key, label]) => ({ id: `c:${key}`, label, value: (row) => row.cells[key] ?? '' }))
  return <>
    <TablePanel title={sourceLabel(source)} detail={`${kindLabel(source.kind)} · ${categoryLabel('documents')} · reads ${read.target || '—'}`} count={read.missing ? undefined : `${rows.length} row${rows.length === 1 ? '' : 's'} · not in the master list`}
      info={<ul><li>A <strong>Validation Documents</strong> source: its rows as they are read in this browser, with <strong>every column</strong> of the source in its order — no field mapping is needed.</li><li>It <strong>never adds to or changes the master list</strong>; only a Tool List source does. Change its category with <strong>Edit mapping…</strong> on the Source sub tab.</li><li>The source is set up under Setup → Sources; removing it (there or on the Source sub tab) removes its tab.</li></ul>}>
      {read.missing ? <EmptyState title={read.missing} detail={detail ?? howToLoad(source)} />
        : <DataTable id={`tool-validations:documents:${source.id}`} rows={rows} rowKey={(row) => String(row.index)} columns={columns} exportName={`${sourceLabel(source)} (validation documents)`}
          empty={<EmptyState title={`${read.target} has no rows here yet.`} />} />}
    </TablePanel>
  </>
}
const mergeState = (env: ToolValidationsEnv, source: ToolSource, read: SourceRead) => {
  const file = env.store.file
  return mergeStateOf(source, !read.missing && source.mapping.confirmed && mergeSource(file, source.id, read.read(mappingFor(source, read.options, columnsOf(file))), stampNow(), undefined, true).file !== file, env.store.reason, !read.missing, formatDateTime)
}
function ToolListSourceTab({ env, source, detail }: { env: ToolValidationsEnv; source: ToolSource; detail?: string }) {
  const [merging, setMerging] = useState(false)
  const why = env.store.reason
  const file = env.store.shown
  const read = useMemo(() => readSource(source, env.sources), [source, env.sources])
  const mapping = mappingFor(source, read.options, columnsOf(env.store.shown)), state = mergeState(env, source, read)
  const listed = new Set(file.tools.filter((entry) => entry.sources[source.id]?.inSource).map((entry) => entry.key))
  const rows: SourceRow[] = read.missing ? [] : read.read(mapping).map((input, index) => ({ index, input, listed: listed.has(toolKey(input.name, input.version)) }))
  const tools = new Set(rows.map((row) => toolKey(row.input.name, row.input.version))).size
  const completion = readsCompletion({ kind: source.kind, mapping: { ...mapping, confirmed: true } })
  const columns: DataColumn<SourceRow>[] = [
    { id: 'name', label: 'Tool', value: (row) => row.input.name },
    { id: 'version', label: 'Version', value: (row) => row.input.version },
    { id: 'validated', label: 'Validation date', value: (row) => row.input.validationDate ?? '', render: (row) => <>{formatDate(row.input.validationDate, '—')}{completion && row.input.validationDate && <small> {completionNote}</small>}</> },
    { id: 'period', label: 'Validity (months)', align: 'right', value: (row) => validityOf(row.input).months ?? '', render: (row) => periodCell(row.input), exportValue: (row) => periodExport(row.input) },
    { id: 'due', label: 'Due date', value: (row) => dueOf({ ...row.input, manual: [] }).due ?? '', render: (row) => { const due = dueOf({ ...row.input, manual: [] }); return due.due ? <>{formatDate(due.due)} <small>({dueFromText(due.from, completion)})</small></> : '—' } },
    { id: 'listed', label: 'Master list', value: (row) => row.listed ? 'Merged' : 'Not merged yet', render: (row) => <Pill tone={row.listed ? 'open' : 'neutral'}>{row.listed ? 'Merged' : 'Not merged yet'}</Pill> },
  ]
  return <>
    {!source.mapping.confirmed && <Notice tone="warning">Not merged yet: confirm the mapping. The field mapping of {sourceLabel(source)} is still the app's guess: check it with Edit mapping… (Source view) and save it — the tools are then merged into the master list by themselves.</Notice>}
    {source.mapping.confirmed && state.waiting && env.store.reason && <Notice tone="info">{state.text}.</Notice>}
    <TablePanel title={sourceLabel(source)} action={source.kind !== 'stream' && <button type="button" className="ghost" disabled={Boolean(why || read.missing)} title={why || read.missing || `Merge the tools of ${sourceLabel(source)} into the master list`} onClick={() => setMerging(true)}>Merge into master list…</button>} detail={`${kindLabel(source.kind)} · ${categoryLabel('tools')} · reads ${read.target || '—'}${state.text && source.mapping.confirmed && !state.waiting ? ` · ${state.text}` : ''}`} count={read.missing ? undefined : `${rows.length} row${rows.length === 1 ? '' : 's'} · ${tools} tool${tools === 1 ? '' : 's'}`}
      info={<ul><li>The rows of this source as they are read in this browser with its <strong>field mapping</strong> (tool, version, validation date, validity period, due date) — the same rows that are merged into the master list by themselves (new tools added, known ones updated; <strong>Merge into master list…</strong> does it on demand and shows what changes).</li><li><strong>Master list</strong> says whether the tool is in the master list from this source (merged before). A row without a tool name is not read.</li><li><strong>Preview before merge</strong>: these rows are what a merge reads; <strong>Merge into master list…</strong> shows what changes before it saves. A manual list's rows are entered on its <strong>Working Page</strong> tab.</li><li>The source is set up under Setup → Sources; removing it there (or on the Source view) removes its tab, its tools stay in the list.</li><li><strong>Edit mapping…</strong> and <strong>Remove…</strong> are on the Source view, with Merge into master list… again.</li></ul>}>
      {read.missing ? <EmptyState title={read.missing} detail={detail ?? howToLoad(source)} />
        : <DataTable id="tool-validations:source" rows={rows} rowKey={(row) => String(row.index)} columns={columns} exportName={`${sourceLabel(source)} (tool validations source)`} defaultSort={{ id: 'name' }}
          empty={<EmptyState title={`No row of ${read.target} gives a tool name with this mapping.`} detail="Check the field mapping (Edit mapping…)." />} />}
    </TablePanel>
    {merging && <MergeDialog env={env} source={source} onClose={() => setMerging(false)} />}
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

// TVL-25: the list as saved (merged with saves by others meanwhile, GIT-17), else the list sent.
function savedFile(result: { text?: string } | undefined, sent: ToolValidationsFile): ToolValidationsFile {
  try { return result?.text ? parseToolValidations(result.text).file : sent } catch { return sent }
}
function TeamDialog({ env, onClose }: { env: ToolValidationsEnv; onClose: () => void }) {
  const file = env.store.file
  const [days, setDays] = useState(String(file.defaultDays))
  const [owners, setOwners] = useState(file.owners)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // TVL-25: the co-owners are also written to the pages of the tabs — fail closed: a change of the co-owners is not saved
  // while those pages cannot be changed (the list and its pages would disagree on who may edit them).
  const chosen = env.ownersReason ? file.owners : owners
  const ownersChanged = JSON.stringify([...chosen].sort()) !== JSON.stringify([...file.owners].sort())
  const pagesWhy = ownersChanged && file.tabs.length ? tabsReason(env) : ''
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const value = cleanDays(days)
    if (!value) { setError(`The team default is a whole number of days from 1 to ${maxExpiryDays}.`); return }
    if (pagesWhy) { setError(`The co-owners are also written to the pages of the ${file.tabs.length} tab${file.tabs.length === 1 ? '' : 's'}, which cannot be changed now: ${pagesWhy}`); return }
    setBusy(true); setError('')
    let saved = false
    try {
      const next = setTeam(file, value, chosen)
      const result = await env.store.save(next, `Tool Validations: team default ${value} days, ${chosen.length} co-owner${chosen.length === 1 ? '' : 's'}`, 'Tool Validations · team settings')
      saved = true
      if (env.pages && file.tabs.length && !tabsReason(env)) await writeTabOwners(env.pages, savedFile(result, next))
      onClose()
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : String(failure)
      setError(saved ? `The team settings are saved, but the co-owners could not be written to the tab pages: ${reason} Write them again with “Write the co-owners to the tab pages” on Setup → Tabs.` : reason)
      setBusy(false)
    }
  }
  return <Modal title="Team settings" eyebrow="TOOL VALIDATIONS · SETTINGS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <RequiredLegend />
      <label><span className="field-label">Expiry window, team default (days)<RequiredMark /></span><input type="number" required min={1} max={maxExpiryDays} step={1} value={days} onChange={(event) => setDays(event.target.value)} /><small>What everyone sees on the Expiry list until they choose their own window. 60 days unless changed.</small></label>
      <OwnersField label="Co-owners of the list" value={owners} onChange={setOwners} disabled={env.ownersReason} help={`They may merge sources into the list, correct and remove tools, set the team default and the sources and their mapping — as the Tool Owner does.${file.tabs.length ? ` They are also written as co-owners of the pages of the ${file.tabs.length} tab${file.tabs.length === 1 ? '' : 's'} (menu-layout.json), so they hold the page rights wherever a page is opened; co-owners added to a page by hand stay.` : ''}`} />
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Save to Git" why={env.store.reason || pagesWhy} />
    </form>
  </Modal>
}

// ---- TVL-27: Setup → Due date highlights — the team's bands (days and colour), shown to everyone, changed by those who
// may change the list (TVL-11) in a pop-up and saved to Git ----
const bandsText = (bands: HighlightBand[]) => bands.length ? bands.map((band) => `${band.days} days ${band.colour}`).join(', ') : 'none'
function HighlightsPanel({ env, why, open }: { env: ToolValidationsEnv; why: string; open: (dialog: Dialog) => void }) {
  const file = env.store.shown
  const counts = bandCounts(bandsOf(file), file.tools, utcToday())
  return <Panel title="Due date highlights" info={<ul><li>The <strong>Master list</strong> and the <strong>Expiry list</strong> tint each tool's row in the colour of its band and name the band in the Due date cell: a tool is in a band when it is due within that many days from today (0: overdue or due today). An <strong>overdue</strong> tool is in the first band (the fewest days); when a tool fits several bands, the one with the fewest days wins. A tool without a due date is not highlighted.</li><li>The bands are the same for everyone, kept in {toolValidationsFile} in Git; the Tool Owner and the list's co-owners change them with <strong>Edit…</strong>.</li><li>Until they are saved the default bands are used: overdue or due today red, within 30 days amber, within 90 days yellow. Removing every band turns the highlighting off.</li></ul>}
    action={<button type="button" className="ghost" disabled={Boolean(why)} title={why || 'Change the due date highlights'} onClick={() => open({ kind: 'highlights' })}>Edit…</button>}>
    <WriteBlocked reason={why} />
    {counts.length ? <div className="azure-table tool-highlights"><table><thead><tr><th>Band</th><th>Colour</th><th className="num">Tools now</th></tr></thead><tbody>
      {counts.map(({ band, count }) => <tr key={band.days} className={bandClass(band)}><td>{bandLabel(band)}</td><td><span className="tvl-colour"><Swatch colour={band.colour} />{colourLabel(band.colour)}</span></td><td className="num">{count}</td></tr>)}
    </tbody></table></div> : <EmptyState title="No highlighting: every band was removed." detail={why ? undefined : 'Edit… adds bands again.'} />}
    <p className="muted tvl-highlights-note">{file.highlights ? `The team's bands, saved in ${toolValidationsFile}.` : 'The default bands — not saved in Git yet; Edit… saves the team’s own.'}</p>
  </Panel>
}
interface BandDraft { id: number; days: string; colour: HighlightColour }
let nextBandId = 1
const draftOf = (band: HighlightBand): BandDraft => ({ id: nextBandId++, days: String(band.days), colour: band.colour })
function HighlightsDialog({ env, onClose }: { env: ToolValidationsEnv; onClose: () => void }) {
  const file = env.store.file
  const [bands, setBands] = useState<BandDraft[]>(() => bandsOf(file).map(draftOf))
  const { busy, error, setError, run } = useSaving(env, onClose)
  const problem = highlightsProblem(bands)
  const clean: HighlightBand[] = problem ? [] : bands.map((band) => ({ days: Number(band.days), colour: band.colour }))
  const counts = problem ? [] : bandCounts(clean, file.tools, utcToday())
  const change = (id: number, patch: Partial<BandDraft>) => { setError(''); setBands((current) => current.map((band) => band.id === id ? { ...band, ...patch } : band)) }
  const add = () => {
    setError('')
    setBands((current) => {
      const used = current.map((band) => Number(band.days)).filter((days) => Number.isInteger(days))
      const days = Math.min(maxHighlightDays, used.length ? Math.max(...used) + 30 : 0)
      const colour = highlightColours.find((entry) => !current.some((band) => band.colour === entry.key))?.key ?? 'grey'
      return [...current, { id: nextBandId++, days: String(days), colour }]
    })
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (problem) { setError(problem); return }
    void run(setHighlights(file, clean), `Tool Validations: due date highlights — ${bandsText(sortBands(clean))}`, 'Tool Validations · due date highlights')
  }
  return <Modal title="Due date highlights" eyebrow="TOOL VALIDATIONS · SETTINGS" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <p className="muted">A tool due within a band's days from today (0: overdue or due today) is tinted in its colour on the Master list and the Expiry list, with the band named in its Due date cell. An overdue tool is in the band with the fewest days, and when a tool fits several bands the one with the fewest days wins. Up to {maxHighlights} bands; with none, nothing is highlighted.</p>
      {bands.length > 0 && <RequiredLegend />}
      {bands.length ? <div className="azure-table tool-highlights-edit"><table><thead><tr><th>Due within (days)<RequiredMark /></th><th>Colour</th><th>Actions</th></tr></thead><tbody>
        {bands.map((band, index) => <tr key={band.id}>
          <td><input type="number" required min={0} max={maxHighlightDays} step={1} inputMode="numeric" aria-label={`Days of band ${index + 1}`} value={band.days} onChange={(event) => change(band.id, { days: event.target.value })} /></td>
          <td><span className="tvl-colour"><Swatch colour={band.colour} /><select aria-label={`Colour of band ${index + 1}`} value={band.colour} onChange={(event) => change(band.id, { colour: event.target.value as HighlightColour })}>{highlightColours.map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select></span></td>
          <td><button type="button" className="text-button danger-text" aria-label={`Remove band ${index + 1}`} onClick={() => { setError(''); setBands((current) => current.filter((entry) => entry.id !== band.id)) }}>Remove</button></td>
        </tr>)}
      </tbody></table></div> : <EmptyState title="No bands: nothing is highlighted." detail="＋ Add band adds one." />}
      <div className="button-row">
        <button type="button" className="ghost" disabled={bands.length >= maxHighlights} title={bands.length >= maxHighlights ? `At most ${maxHighlights} bands` : 'Add a band'} onClick={add}>＋ Add band</button>
        <button type="button" className="text-button" onClick={() => { setError(''); setBands(defaultHighlights.map(draftOf)) }}>Use the default bands</button>
      </div>
      <p className="muted" role="status">{problem || (counts.length ? `Now: ${counts.map(({ band, count }) => `${bandLabel(band)} — ${count} tool${count === 1 ? '' : 's'}`).join(' · ')}.` : 'No highlighting.')}</p>
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Save to Git" why={env.store.reason} />
    </form>
  </Modal>
}

// TVL-32: the Category question — Tool List or Validation Documents, required; nothing chosen until the person picks.
function CategoryField({ value, onChange }: { value: SourceCategory | ''; onChange: (category: SourceCategory) => void }) {
  return <fieldset className="pgb-kinds"><legend>Category<RequiredMark /></legend>
    {sourceCategories.map((entry) => <div key={entry.key} className="pgb-kind"><label className="check"><input type="radio" name="source-category" required aria-describedby={`source-category-${entry.key}`} checked={value === entry.key} onChange={() => onChange(entry.key)} />{entry.label}</label><small id={`source-category-${entry.key}`}>{entry.detail}</small></div>)}
  </fieldset>
}
// TVL-38: a manual list either reads an existing table page or creates its page here — a Table page, created in Git at
// once, hidden from the menu and made a tab of this page, so the source's one tab (TVL-37) shows it to enter rows; as a
// Tool List it starts with Tool, Version, Validation date and Validity (months), mapped from the start.
type PageChoice = 'new' | 'existing'
function AddSourceDialog({ env, onClose }: { env: ToolValidationsEnv; onClose: () => void }) {
  const [category, setCategoryChoice] = useState<SourceCategory | ''>('')
  const [kind, setKind] = useState<Exclude<ToolSourceKind, 'stream'>>('windchill')
  const choices = choicesFor(kind, env.sources)
  const [ref, setRef] = useState('')
  const [name, setName] = useState('')
  const [pageChoice, setPageChoice] = useState<PageChoice>('new')
  const { busy, error, setError, run } = useSaving(env, onClose)
  const [creating, setCreating] = useState(false)
  const creatingPage = kind === 'ondemand' && pageChoice === 'new'
  const newWhy = creatingPage ? tabsReason(env) || addTabReason(env.store.file) : ''
  const clash = usePageNameClash(creatingPage ? name : '')
  const chosen = choices.find(([key]) => key === ref)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const label = name.trim() || chosen?.[1] || ''
    if (creatingPage) {
      const pages = env.pages
      const problem = newWhy || categoryProblem(category) || tabNameProblem(env.store.file, label) || sourceProblem(env.store.file, kind, 'new-page', label)
      if (problem || !category || !pages) { setError(problem || 'The pages are not available here.'); return }
      if (clash) return
      const clean = label.replace(/\s+/g, ' ').trim()
      setCreating(true); setError('')
      try {
        const columns = category === 'tools' ? toolListColumns() : []
        const listOwners = env.store.file.owners
        const id = await createPage(pages.onDemand, pages.menu, { kind: 'table', name: clean, description: '', icon: defaultIcon, group: onDemandGroup, newGroup: null, owners: listOwners, ownersFromList: listOwners, hidden: true, columns })
        const mapping = category === 'tools' ? guessMapping('ondemand', columns.map((column): [string, string] => [column.id, column.name])) : emptyMapping()
        const next = addSource(addTab(env.store.file, { pageId: id, name: clean, kind: 'table' }), { kind, name: clean, ref: id, mapping, category })
        await env.store.save(next, `Tool Validations: add source ${clean} (${kindLabel(kind)}, ${categoryLabel(category)}) on a new table page ${id}`, `Tool Validations · add source ${clean}`)
        onClose()
      } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setCreating(false) }
      return
    }
    const problem = categoryProblem(category) || sourceProblem(env.store.file, kind, ref, label)
    if (problem || !category) { setError(problem); return }
    const read = readSource({ kind, ref }, env.sources)
    const mapping = category === 'tools' ? guessMapping(kind, read.options) : emptyMapping()
    void run(addSource(env.store.file, { kind, name: label, ref, mapping, category }), `Tool Validations: add source ${label} (${kindLabel(kind)}, ${categoryLabel(category)})`, `Tool Validations · add source ${label}`)
  }
  const pageField = <fieldset className="pgb-kinds"><legend>Table page</legend>
    {([['new', 'New table page', 'Created now in Git, hidden from the menu, with its rows entered on this source\u2019s tab.'], ['existing', 'An existing table page', 'A table page already in the app.']] as [PageChoice, string, string][]).map(([key, label, detail]) =>
      <div key={key} className="pgb-kind"><label className="check"><input type="radio" name="source-page" checked={pageChoice === key} onChange={() => { setPageChoice(key); setRef(''); setError('') }} /> {label}</label><small>{detail}</small></div>)}
  </fieldset>
  return <Modal title="Add a source" eyebrow="TOOL VALIDATIONS · SOURCES" onClose={() => { if (!busy && !creating) onClose() }}>
    <form onSubmit={(event) => void submit(event)}>
      <RequiredLegend />
      <label>Kind<select value={kind} onChange={(event) => { setKind(event.target.value as Exclude<ToolSourceKind, 'stream'>); setRef(''); setName('') }}>{sourceKinds.filter((entry) => entry.key !== 'stream').map((entry) => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select></label>
      {kind === 'ondemand' && pageField}
      {!creatingPage && <label><span className="field-label">{kind === 'azure' ? 'Connection' : kind === 'windchill' ? 'Windchill export' : 'Table page'}<RequiredMark /></span><select required value={ref} onChange={(event) => { setRef(event.target.value); setName(choices.find(([key]) => key === event.target.value)?.[1] ?? '') }}><option value="">Choose…</option>{choices.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
      {creatingPage
        ? <><PageNameField value={name} clash={clash} onChange={(value) => { setName(value); setError('') }} /><small className="muted">The name of the source, of its tab and of its new page, up to {maxTabName} characters.</small></>
        : <label><span className="field-label">Name<RequiredMark /></span><input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /><small>How the source is listed in the master list.</small></label>}
      <CategoryField value={category} onChange={(next) => { setCategoryChoice(next); setError('') }} />
      {creatingPage && category === 'tools' && <Notice tone="info">The page starts with the columns Tool, Version, Validation date and Validity (months), mapped to the master list; Set up columns… on its tab changes them.</Notice>}
      {category === 'documents' && <Notice tone="info">No field mapping is needed: its tab lists every column of its rows. It never adds to or changes the master list.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy || creating} onCancel={onClose} label="Add source" why={env.store.reason || newWhy} />
    </form>
  </Modal>
}

function MappingDialog({ env, source, onClose }: { env: ToolValidationsEnv; source: ToolSource; onClose: () => void }) {
  const read = useMemo(() => readSource(source, env.sources), [source, env.sources])
  const [mapping, setMappingDraft] = useState<ToolMapping>(() => mappingFor(source, read.options, columnsOf(env.store.file)))
  // TVL-32: the category, changed here (the Tool Validations query stays a Tool List).
  const [category, setCategoryChoice] = useState<SourceCategory>(categoryOf(source))
  const { busy, error, setError, run } = useSaving(env, onClose)
  const inputs = read.missing || category === 'documents' ? [] : read.read(mapping)
  const tools = new Set(inputs.map((input) => `${input.name}@${input.version}`)).size
  const fed = env.store.file.tools.filter((entry) => entry.sources[source.id]?.inSource).length
  const options = (current?: string): [string, string][] => current && !read.options.some(([key]) => key === current) ? [...read.options, [current, `${current} (not in the data here)`]] : read.options
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (category === 'documents') {
      if (categoryOf(source) === 'documents') { onClose(); return }
      const result = setCategory(env.store.file, source.id, 'documents', stampNow(), env.who || undefined)
      void run(result.file, `Tool Validations: ${sourceLabel(source)} is Validation Documents${result.gone.length ? ` — ${result.gone.length} no longer in the source` : ''}${result.removed.length ? `, ${result.removed.length} removed from the master list` : ''}`, `Tool Validations · category of ${sourceLabel(source)}`)
      return
    }
    if (!mapping.name) { setError('Choose the field that gives the tool name.'); return }
    const changed = category !== categoryOf(source)
    void run(setMapping(setCategory(env.store.file, source.id, 'tools', stampNow(), env.who || undefined).file, source.id, mapping), `Tool Validations: field mapping of ${sourceLabel(source)}${changed ? ' (Tool List)' : ''}`, `Tool Validations · field mapping of ${sourceLabel(source)}`)
  }
  return <Modal title={`Field mapping of ${sourceLabel(source)}`} eyebrow="TOOL VALIDATIONS · SOURCES" wide onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      <RequiredLegend />
      {source.kind === 'stream' ? <p className="muted">Category: <strong>{categoryLabel('tools')}</strong> — the Tool Validations query is always the Tool List; its Validation Documents query is set in Admin → Streams → Stream mapping → Tool Validations queries.</p>
        : <CategoryField value={category} onChange={(next) => { setCategoryChoice(next); setError('') }} />}
      {category === 'documents' ? <>
        <Notice tone="info">A Validation Documents source needs no field mapping: its tab lists every column of its rows. It never adds to or changes the master list.</Notice>
        {categoryOf(source) === 'tools' && fed > 0 && <Notice tone="warning">{fed} tool{fed === 1 ? '' : 's'} of the master list came from {sourceLabel(source)}: {fed === 1 ? 'it is' : 'they are'} removed from the list, with dates and notes, unless another source holds {fed === 1 ? 'it' : 'them'} (TVL-39).</Notice>}
      </> : <>
      {!source.mapping.confirmed && <Notice tone="warning">These are the app's guesses — check each field against the data, then save the mapping.</Notice>}
      {read.missing && <Notice tone="info">{read.missing} The fields offered are the saved ones only.</Notice>}
      {fieldsOf(source).map((field) => <label key={field.key}><span className="field-label">{field.label}{field.required && <RequiredMark />}</span><select required={field.required} value={mapped(mapping, field.key) ?? ''} onChange={(event) => setMappingDraft((current) => ({ ...current, [field.key]: event.target.value || (isAzureField(field.key) ? noField : undefined) }))}><option value="">{field.required ? 'Choose…' : field.key === 'validationDate' && isAzureKind(source.kind) ? 'None — the completion date' : 'None'}</option>{options(mapping[field.key]).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><small>{field.help}{field.key === 'validationDate' && isAzureKind(source.kind) ? ' From Azure DevOps: the completion date (Stream mapping → Tool Validations queries) unless another field is chosen.' : ''}</small></label>)}
      {mappableColumns(columnsOf(env.store.file), source.kind).map((column) => <label key={column.id}><span className="field-label">{column.name}</span><select value={mapping.columns?.[column.id] && mapping.columns[column.id] !== noField ? mapping.columns[column.id] : ''} onChange={(event) => setMappingDraft((current) => ({ ...current, columns: { ...current.columns, [column.id]: event.target.value || noField } }))}><option value="">None</option>{options(mapping.columns?.[column.id]).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><small>{column.type === 'list' ? 'A value that is not in the column’s list is shown as it is, marked Not in list (or through an alias).' : `Fills the column ${column.name}; a value an owner typed is kept.`}</small></label>)}
      <label>Validity period numbers are in<select value={mapping.periodUnit} onChange={(event) => setMappingDraft((current) => ({ ...current, periodUnit: event.target.value === 'years' ? 'years' : 'months' }))}><option value="months">Months</option><option value="years">Years</option></select><small>For a plain number; a text with its unit (“2 years”, “24 months”) is read as written.</small></label>
      <p className="muted" role="status">{read.missing ? '' : `${read.rows} row${read.rows === 1 ? '' : 's'} read here give ${tools} tool${tools === 1 ? '' : 's'} with this mapping.`}</p>
      </>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Save to Git" why={env.store.reason} />
    </form>
  </Modal>
}

function MergeDialog({ env, source, onClose }: { env: ToolValidationsEnv; source: ToolSource; onClose: () => void }) {
  const read = useMemo(() => readSource(source, env.sources), [source, env.sources])
  const mapping = mappingFor(source, read.options, columnsOf(env.store.file))
  const { busy, error, run } = useSaving(env, onClose)
  const result = useMemo(() => mergeSource(env.store.file, source.id, read.read(mapping), stampNow(), env.who || undefined), [env.store.file, source.id, read, mapping, env.who])
  const list = (names: string[]) => names.length > 8 ? `${names.slice(0, 8).join(', ')} and ${names.length - 8} more` : names.join(', ')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const at = stampNow()
    void run(markMerged(result.file, source.id, at, env.who || undefined), `Tool Validations: merge ${sourceLabel(source)} — ${mergeSummary(result)}`, `Tool Validations · merge ${sourceLabel(source)}`)
  }
  return <Modal title={`Merge ${sourceLabel(source)} into the master list`} eyebrow="TOOL VALIDATIONS · SOURCES" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit}>
      {!source.mapping.confirmed && <Notice tone="warning">The field mapping of this source is still the app's guess. Check it (Edit mapping…) before merging.</Notice>}
      <p>{read.rows} row{read.rows === 1 ? '' : 's'} of <strong>{read.target}</strong> read with its field mapping: <strong>{mergeSummary(result)}</strong>.</p>
      <ul>
        {result.added.length > 0 && <li>New: {list(result.added)}</li>}
        {result.updated.length > 0 && <li>Linked or updated (a date changed by hand stays): {list(result.updated)}</li>}
        {/* TVL-39: a tool in no source any more is removed; one another source still holds stays. */}
        {result.removed.length > 0 && <li>Removed from the master list — in no source any more, with their dates and notes: {list(result.removed)}</li>}
        {result.gone.length > result.removed.length && <li>No longer in this source, kept — another source still holds them: {list(result.gone.filter((name) => !result.removed.includes(name)))}</li>}
      </ul>
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label="Merge into master list" why={env.store.reason} />
    </form>
  </Modal>
}

// TVL-40: the tools only this source holds are removed with it, in the same save; those another source holds stay.
function RemoveSourceDialog({ env, source, onClose }: { env: ToolValidationsEnv; source: ToolSource; onClose: () => void }) {
  const { busy, error, run } = useSaving(env, onClose)
  const linked = env.store.file.tools.filter((entry) => entry.sources[source.id]).length
  const only = toolsOnlyIn(env.store.file, source.id), kept = linked - only.length
  const list = only.length > 8 ? `${only.slice(0, 8).join(', ')} and ${only.length - 8} more` : only.join(', ')
  return <Modal title={`Remove the source ${sourceLabel(source)}`} eyebrow="TOOL VALIDATIONS · SOURCES" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void run(removeSource(env.store.file, source.id), `Tool Validations: remove source ${sourceLabel(source)}${only.length ? ` — ${only.length} removed from the master list: in no source any more` : ''}`, `Tool Validations · remove source ${sourceLabel(source)}`) }}>
      <p>Remove <strong>{sourceLabel(source)}</strong> and its field mapping from the master list's sources? Its own page and data are not changed.</p>
      {only.length > 0 && <Notice tone="warning">{only.length} tool{only.length === 1 ? '' : 's'} of the master list {only.length === 1 ? 'is' : 'are'} in no other source: {only.length === 1 ? 'it is' : 'they are'} <strong>removed</strong> from the list with this source, with dates and notes — {list}.</Notice>}
      {kept > 0 && <p className="muted">{kept} tool{kept === 1 ? '' : 's'} another source holds stay{kept === 1 ? 's' : ''}.</p>}
      {error && <Notice tone="error">{error}</Notice>}
      <Actions busy={busy} onCancel={onClose} label={`Remove ${sourceLabel(source)}`} why={env.store.reason} danger />
    </form>
  </Modal>
}

// ---- TVL-15…TVL-17: the owners' tabs — each an On-Demand page (Table, Table + Insights or On-Demand Dashboard) that
// lives only as a tab of this page: saved in Git as every On-Demand page (on-demand/<page-id>.json, a dashboard's blocks
// in dashboards/<page-id>.json), placed hidden in the menu layout (not in the menu, on Home or in search), and listed with
// its name and order in tool-validations.json (`tabs`). Set up on Setup → Tabs by the Tool Owner and the list's
// co-owners (TVL-11); everyone else reads them. ----
// Why the viewer cannot add, rename, reorder or remove a tab ('' when they can): the list's rights (TVL-11), and the
// pages and the menu layout read from Git (a tab is a page and its hidden place in the menu).
function tabsReason(env: ToolValidationsEnv) {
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
function TabsPanel({ env, why: listWhy, open }: { env: ToolValidationsEnv; why: string; open: (dialog: Dialog) => void }) {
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
function AddTabDialog({ env, pages, onClose }: { env: ToolValidationsEnv; pages: CustomTabsEnv; onClose: () => void }) {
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
function AddExistingTabDialog({ env, pages, onClose }: { env: ToolValidationsEnv; pages: CustomTabsEnv; onClose: () => void }) {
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

// TVL-25: the list's co-owners written as co-owners of the tab pages (all, or `only` these page ids) in menu-layout.json —
// one queued, merged save (GIT-17) when anything changes, its result under Background jobs; an error is thrown.
async function writeTabOwners(pages: CustomTabsEnv, file: ToolValidationsFile, only?: string[]) {
  const layout = pages.menu.layout
  const next = tabOwnersLayout(layout, file, only)
  if (serializeMenuLayout(next) === serializeMenuLayout(layout)) return
  const changed = tabOwnersBehind(layout, file).filter((tab) => !only || only.includes(tab.pageId))
  const label = 'Tool Validations · co-owners of the tab pages'
  try {
    const result = await pages.menu.save(next, `Pages & menu: the co-owners of the Tool Validations list written to the page${changed.length === 1 ? '' : 's'} of ${changed.map((tab) => tab.name).join(', ') || 'its tabs'}`)
    recordJob('tool-validations', label, { text: `${outcomeText(result)} ${pages.menu.path}` })
  } catch (failure) {
    recordJob('tool-validations', label, { text: failure instanceof Error ? failure.message : String(failure), failed: true })
    throw failure
  }
}

function RenameTabDialog({ env, pages, tab, onClose }: { env: ToolValidationsEnv; pages: CustomTabsEnv; tab: CustomTab; onClose: () => void }) {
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
function RemoveTabDialog({ env, pages, tab, onClose }: { env: ToolValidationsEnv; pages: CustomTabsEnv; tab: CustomTab; onClose: () => void }) {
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
function CustomTabView({ env, tab }: { env: ToolValidationsEnv; tab: CustomTab }) {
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
