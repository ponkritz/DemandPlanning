import { useMemo, useState, type ReactNode } from 'react'
import { formatDate, formatDateTime } from '../format'
import { readSource } from '../toolSources'
import { sourceLabel, columnsOf, categoryLabel, categoryOf, feedsMasterList, completionNote, dueFromText, readsCompletion, dueOf, kindLabel, mappingFor, toolKey, mapped, validityOf, type CustomTab, type ToolInput, type ToolSource } from '../toolValidations'
import type { ToolValidationsEnv } from '../useToolValidations'
import { DataTable, type DataColumn } from './DataTable'
import { remember, remembered } from './ResultTabs'
import { EmptyState, Notice, Panel, Pill, Segmented, SettingsSummary, TablePanel, WriteBlocked } from './ui'
import { fieldsOf, howToLoad, mergeState, optionLabel, periodCell, periodExport } from './ToolValidationsShared'
import { MappingDialog, MergeDialog, RemoveSourceDialog } from './ToolValidationsSourceDialogs'
import { CustomTabView } from './ToolValidationsTabs'

// TVL-52, TVL-53, TVL-58: the tab of one source of Tool Validations — its rows as a table of documents or of tools.

// TVL-76 (UI-STANDARDS §7 view switch): the two views of a source's tab — Table (opens first) and Source — are a Segmented
// switch above the content, not a second tab row under the tab; the choice is kept per tab in this browser tab.
// TVL-87, TVL-88: a Tool List source of its own tab reads Preview before merge · Source Mapping, and a manual list whose
// table page is given (`working`) has Working Page before them. The stored choices stay 'table' and 'source', so a view
// remembered before opens the same view; nothing remembered opens the first view.
type TableView = 'working' | 'table' | 'source'
const workingLabel = 'Working Page', previewLabel = 'Preview before merge', mappingLabel = 'Source Mapping'
export function TableOrSource({ id, table, source, working, first = 'Table', last = 'Source' }: { id: string; table: ReactNode; source: ReactNode; working?: ReactNode; first?: string; last?: string }) {
  const [chosen, setChosen] = useState<TableView | ''>(() => { const kept = remembered(id); return kept === 'raw' ? 'source' : kept === 'working' || kept === 'table' || kept === 'source' ? kept : '' })
  const view: TableView = chosen === 'working' && !working ? 'table' : chosen || (working ? 'working' : 'table')
  const choose = (next: TableView) => { setChosen(next); remember(id, next) }
  return <>
    <div className="tool-view-switch"><Segmented label="Views of this source" value={view} onChange={choose} options={[...(working ? [{ key: 'working' as const, label: workingLabel }] : []), { key: 'table', label: first }, { key: 'source', label: last }]} /></div>
    {view === 'working' ? working : view === 'table' ? table : source}
  </>
}
// ---- TVL-52, TVL-58: the tab of one other source — Table (its rows as read with its field mapping) | Source (what it
// reads from, category, mapping and merge state, Edit mapping…, Merge into master list…, Remove…) ----
interface SourceRow { index: number; input: ToolInput; listed: boolean }
// TVL-37, TVL-87: `page` — the source's table page is also one of the owners' tabs: it is the Working Page view of this tab,
// where its rows are entered (CustomTabView, as an owners' tab shows it).
// TVL-88: a Tool List source's views are Preview before merge · Source Mapping; a Validation Documents source's Table · Source.
export function SourceTab({ id, env, source, page }: { id: string; env: ToolValidationsEnv; source: ToolSource; page?: CustomTab }) {
  const detail = page ? `Add its rows on ${workingLabel}; they show here as soon as they are in its table.` : undefined
  const feeds = feedsMasterList(source)
  const table = feeds ? <ToolListSourceTab env={env} source={source} detail={detail} /> : <DocumentsSourceTab env={env} source={source} detail={detail} />
  return <TableOrSource id={id} first={feeds ? previewLabel : 'Table'} last={feeds ? mappingLabel : 'Source'} table={table} source={<SourceDetails env={env} source={source} />} working={page ? <CustomTabView env={env} tab={page} /> : undefined} />
}
// TVL-52: the Source sub tab — one panel with the source's details and its actions, each with the pop-up and the rights it
// has on Setup → Sources (TVL-01, TVL-05, TVL-07, TVL-11). The Tool Validations query (TVL-53) has Edit mapping… only.
export function SourceDetails({ env, source }: { env: ToolValidationsEnv; source: ToolSource }) {
  const [dialog, setDialog] = useState<'mapping' | 'merge' | 'remove' | null>(null)
  const why = env.store.reason, file = env.store.shown
  const read = useMemo(() => readSource(source, env.sources), [source, env.sources])
  const feeds = feedsMasterList(source), stream = source.kind === 'stream'
  const mapping = mappingFor(source, read.options, columnsOf(file)), state = mergeState(env, source, read)
  const tools = file.tools.filter((entry) => entry.sources[source.id]?.inSource).length
  const mappedText = fieldsOf(source).filter((field) => mapped(mapping, field.key)).map((field) => `${field.label}: ${optionLabel(read.options, mapping[field.key]!)}`).join(' · ')
  const close = () => setDialog(null)
  return <>
    <Panel title={feeds && !stream ? mappingLabel : 'Source'} info={<ul><li>What <strong>{sourceLabel(source)}</strong> reads from, its category and how it is merged into the master list; the same pop-ups and rights as <strong>Setup → Sources</strong>.</li><li>Its rows are on the <strong>{feeds ? previewLabel : 'Table'}</strong> view of this tab.</li></ul>}
      action={<div className="button-row">
        <button type="button" className="ghost" disabled={Boolean(why)} title={why || `Set which fields of ${sourceLabel(source)} are read`} onClick={() => setDialog('mapping')}>Edit mapping…</button>
        {!stream && feeds && <button type="button" className="primary" disabled={Boolean(why || read.missing)} title={why || read.missing || `Merge the tools of ${sourceLabel(source)} into the master list`} onClick={() => setDialog('merge')}>Merge into master list…</button>}
        {!stream && <button type="button" className="text-button danger-text" disabled={Boolean(why)} title={why || `Remove the source ${sourceLabel(source)}`} onClick={() => setDialog('remove')}>Remove…</button>}
      </div>}>
      <SettingsSummary rows={[
        ['Reads from', `${kindLabel(source.kind)} · ${read.target || '—'}${read.missing ? ` — ${read.missing}` : ` · ${read.rows} row${read.rows === 1 ? '' : 's'}`}`],
        ['Category', categoryLabel(categoryOf(source))],
        ['Field mapping', !feeds ? 'Not needed — every column is listed on the Table view' : <>{source.mapping.confirmed ? <Pill tone="open">Confirmed</Pill> : <Pill tone="warning">Guessed</Pill>} {mappedText || 'Nothing mapped'}</>],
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
    {!source.mapping.confirmed && <Notice tone="warning">Not merged yet: confirm the mapping. The field mapping of {sourceLabel(source)} is still the app's guess: check it with Edit mapping… (Source Mapping) and save it — the tools are then merged into the master list by themselves.</Notice>}
    {source.mapping.confirmed && state.waiting && env.store.reason && <Notice tone="info">{state.text}.</Notice>}
    <TablePanel title={sourceLabel(source)} action={source.kind !== 'stream' && <button type="button" className="ghost" disabled={Boolean(why || read.missing)} title={why || read.missing || `Merge the tools of ${sourceLabel(source)} into the master list`} onClick={() => setMerging(true)}>Merge into master list…</button>} detail={`${kindLabel(source.kind)} · ${categoryLabel('tools')} · reads ${read.target || '—'}${state.text && source.mapping.confirmed && !state.waiting ? ` · ${state.text}` : ''}`} count={read.missing ? undefined : `${rows.length} row${rows.length === 1 ? '' : 's'} · ${tools} tool${tools === 1 ? '' : 's'}`}
      info={<ul><li>The rows of this source as they are read in this browser with its <strong>field mapping</strong> (tool, version, validation date, validity period, due date) — the same rows that are merged into the master list by themselves (new tools added, known ones updated; <strong>Merge into master list…</strong> does it on demand and shows what changes).</li><li><strong>Master list</strong> says whether the tool is in the master list from this source (merged before). A row without a tool name is not read.</li><li><strong>Preview before merge</strong>: these rows are what a merge reads; <strong>Merge into master list…</strong> shows what changes before it saves. A manual list's rows are entered on its <strong>Working Page</strong> view.</li><li>The source is set up under Setup → Sources; removing it there (or on the Source Mapping view) removes its tab, its tools stay in the list.</li><li><strong>Edit mapping…</strong> and <strong>Remove…</strong> are on the Source Mapping view, with Merge into master list… again.</li></ul>}>
      {read.missing ? <EmptyState title={read.missing} detail={detail ?? howToLoad(source)} />
        : <DataTable id="tool-validations:source" rows={rows} rowKey={(row) => String(row.index)} columns={columns} exportName={`${sourceLabel(source)} (tool validations source)`} defaultSort={{ id: 'name' }}
          empty={<EmptyState title={`No row of ${read.target} gives a tool name with this mapping.`} detail="Check the field mapping (Edit mapping…)." />} />}
    </TablePanel>
    {merging && <MergeDialog env={env} source={source} onClose={() => setMerging(false)} />}
  </>
}
