import { useMemo, useState, type ReactNode } from 'react'
import type { AzureWorkItem } from '../domain'
import { cellValue, columnName, columnOrderKey, defaultViewColumns, extraColumnRef, formatCell, hiddenColumnsKey, sortItems, viewSummary, withReleaseColumns, type QueryColumn, type QueryOrder } from '../queryView'
import { utcToday } from '../businessTime'
import { EmptyState, Notice } from './ui'
import { MultiSelect } from './MultiSelect'

// A field's value for sorting and export: dates as they are (exported as date-times), numbers as numbers, the rest as shown.
const exportValue = (value: ReturnType<typeof cellValue>) => typeof value === 'number' || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) ? value : formatCell(value)
import { DataTable, type DataColumn } from './DataTable'
import { compareCells } from '../tableDefaults'
import { readOwnView, writeOwnView } from '../tableViews'
import { useFormulaColumns } from './FormulaColumns'
import type { RawColumn } from '../tableFormulas'
import { useTableDefaults } from './tableDesign'

// Read-only view of a connection's query results: the query's own columns, with State, Type and People as filters on the
// table's filter row (QV-132; no rows of their own above it), search and export; overdue and changed this week are in the
// count line. summary: false leaves out these filters and facts (Tool Validations, QV-35).
// unresolved: SELECT entries of the query that are not fields of the project (named in a notice instead of dropped silently).
// queryOnly: exactly the query's columns (no Name / Release read from the paths); choose: a column chooser whose
// choice is remembered per view in this browser, and the columns can be rearranged (drag a heading onto another, or
// ← → in the chooser; the order is remembered per view too). extra: one more column after the query's (DP: the board match),
// searched and exported with its text. actions: the table's own actions, on the right with Columns / Export — never on the search's
// filter line (UI-83; DP: the bulk selection "n selected · Select all shown · Clear · Create Features (n)", UI-STANDARDS §10).
export interface ExtraColumn { name: string; text: (item: AzureWorkItem) => string; cell: (item: AzureWorkItem) => ReactNode; className?: string; cellClassName?: (item: AzureWorkItem) => string | undefined; hint?: string }
const noMore: DataColumn<AzureWorkItem>[] = []
// UI-86: these tables have the most columns; more rows than this block the page for seconds (TC-PERF-04).
const wideRows = 500
export function QueryView({ name, items, columns, orderBy = [], unresolved = [], queryOnly = false, extra, lead = noMore, more = noMore, summary: withSummary = true, actions, formulaView }: { formulaView?: string; actions?: ReactNode; name: string; items: AzureWorkItem[]; columns?: QueryColumn[]; orderBy?: QueryOrder[]; unresolved?: string[]; queryOnly?: boolean; choose?: boolean; extra?: ExtraColumn; lead?: DataColumn<AzureWorkItem>[]; more?: DataColumn<AzureWorkItem>[]; summary?: boolean }) {
  const { rowLimit } = useTableDefaults()
  const base = columns?.length ? columns : defaultViewColumns.map((ref): QueryColumn => ({ ref, name: columnName(ref) }))
  const all: QueryColumn[] = queryOnly ? base : withReleaseColumns(base, items, (ref) => ({ ref, name: columnName(ref) }))
  // The column choice and order kept before the table default (per view) carry over once to the table's own layout.
  useState(() => { const id = `query:${name}`, current = readOwnView(id); if (current?.order || current?.hidden) return; try { const list = (key: string) => { const saved = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(saved) ? saved.filter((ref): ref is string => typeof ref === 'string') : [] }; const hidden = list(hiddenColumnsKey(name)), order = list(columnOrderKey(name)); if (hidden.length || order.length) writeOwnView(id, { ...current, ...(hidden.length ? { hidden } : {}), ...(order.length ? { order } : {}) }); localStorage.removeItem(hiddenColumnsKey(name)); localStorage.removeItem(columnOrderKey(name)) } catch { /* nothing to carry over */ } })
  const [search, setSearch] = useState('')
  const [states, setStates] = useState<string[]>([])
  const [types, setTypes] = useState<string[]>([])
  const [people, setPeople] = useState<string[]>([])
  const [sort, setSort] = useState<QueryOrder[]>(orderBy)
  const [today] = useState(utcToday)
  const summary = useMemo(() => viewSummary(items, today), [items, today])
  // QFC-01, QFC-07: the Formula columns of this view's Source data table. They see every column of the table as the view
  // defines it (hidden ones too), never the computed lead / more / extra columns; the types come from all the rows.
  const allKey = all.map((column) => `${column.ref}\u0000${column.name}\u0000${column.type ?? ''}`).join('\n')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const raw = useMemo((): RawColumn<AzureWorkItem>[] => all.map((column) => ({ id: column.ref, name: column.name, ...(column.type === 'number' || column.type === 'date' ? { declared: column.type } : {}), value: (item) => cellValue(item, column.ref), text: (value) => formatCell(value as ReturnType<typeof cellValue>) })), [allKey])
  const formulas = useFormulaColumns({ viewId: formulaView, table: 'source', tableName: name, raw, rows: items })
  const shown = useMemo(() => {
    const text = search.trim().toLowerCase()
    const filtered = items.filter((item) => (!states.length || states.includes(item.state)) && (!types.length || types.includes(item.workItemType)) && (!people.length || people.includes(item.assignedTo || 'Unassigned')) && (!text || all.some((column) => formatCell(cellValue(item, column.ref)).toLowerCase().includes(text)) || Boolean(extra?.text(item).toLowerCase().includes(text)) || [...lead, ...more].some((column) => String(column.value?.(item) ?? '').toLowerCase().includes(text)) || formulas.columns.some((column) => String(column.shown?.(item) ?? '').toLowerCase().includes(text))))
    // A computed column (lead / more, e.g. Tool Validations' Tool, TVL-31) sorts by its own value.
    // QFC-11: a Formula column sorts by the kind of its result (a number as a number), "—" last in either direction.
    const formula = sort[0] ? formulas.columns.find((column) => column.id === sort[0].ref && column.value) : undefined
    if (formula) { const value = formula.value!; return [...filtered].sort((a, b) => { const left = value(a), right = value(b), empty = left === '' || right === '', result = compareCells(left, right); return sort[0].desc && !empty ? -result : result }) }
    const computed = sort[0] ? [...lead, ...more].find((column) => column.id === sort[0].ref && column.value) : undefined
    if (computed) { const value = (item: AzureWorkItem) => String(computed.value!(item) ?? ''); return [...filtered].sort((a, b) => { const result = value(a).localeCompare(value(b), undefined, { numeric: true, sensitivity: 'base' }); return sort[0].desc ? -result : result }) }
    return sortItems(filtered, sort)
  }, [items, states, types, people, search, sort, all, extra, lead, more, formulas.columns])
  // QV-132: each value with its number of rows, most first. A chosen value no longer in the data stays listed (0), so it
  // can be unticked.
  const options = (counts: [string, number][], chosen: string[]): [string, string][] => [...counts, ...chosen.filter((value) => !counts.some(([entry]) => entry === value)).map((value): [string, number] => [value, 0])].map(([value, count]) => [value, `${value || '—'} (${count})`])
  const filtered = states.length + types.length + people.length > 0
  // The query's columns (and the extra one) as table columns: shown formatted; sorted and exported with their values
  // (dates as date-times, numbers as numbers).
  // DPF-12: computed columns before the query's (DP: Release name, Version, Release Classification).
  const tableColumns: DataColumn<AzureWorkItem>[] = [...lead, ...all.map((column) => ({
    id: column.ref, label: column.name,
    value: (item: AzureWorkItem) => exportValue(cellValue(item, column.ref)),
    title: (item: AzureWorkItem) => column.ref === 'System.Id' ? undefined : formatCell(cellValue(item, column.ref)) || undefined,
    render: (item: AzureWorkItem) => column.ref === 'System.Id' ? <a href={item.url} target="_blank" rel="noreferrer">{item.id}</a> : column.ref === 'System.Title' ? <a href={item.url} target="_blank" rel="noreferrer">{formatCell(cellValue(item, column.ref))}</a> : formatCell(cellValue(item, column.ref)),
  }))]
  // QV-53: computed columns after the query's (DP: Month & Year, Milestones), searched and exported like the others.
  tableColumns.push(...more)
  if (extra) tableColumns.push({ id: extraColumnRef, label: extra.name, value: extra.text, render: extra.cell, sortable: false, className: ['extra-cell', extra.className].filter(Boolean).join(' '), cellClassName: extra.cellClassName, hint: extra.hint, title: extra.text })
  // QFC-11: the Formula columns come after the table's own columns.
  tableColumns.push(...formulas.columns)
  if (!items.length) return <EmptyState title={`“${name}” returned no work items.`} detail="Check the connection's query in Admin → Streams." />
  return <div className="query-view">
    {unresolved.length > 0 && <Notice tone="warning">{columns?.length ? "Not shown" : "Showing the default columns"}: {unresolved.map((entry) => `“${entry}”`).join(", ")} {unresolved.length === 1 ? "is" : "are"} not a field of this project. Check the spelling in the query (reference name such as System.Title, or the field name such as Assigned To), then refresh.</Notice>}
    {formulas.notices}
    {/* UI-07…12: the table follows the shared design default (resize, move, choose columns, wrap, density, Export). */}
    <DataTable id={`query:${name}`} columns={tableColumns} rows={shown} rowKey={(item) => item.key} exportName={name} limit={Math.min(wideRows, rowLimit)} oneLine columnsExtra={formulas.columnsExtra}
      sort={sort[0] ? { id: sort[0].ref, desc: Boolean(sort[0].desc) } : null} onSort={(next) => setSort([{ ref: next.id, desc: next.desc }])}
      toolbar={<div className="button-row" role="group" aria-label={`${name} filters`}>
        {withSummary && <>
          <MultiSelect inlineLabel label="State" options={options(summary.byState, states)} value={states} onChange={setStates} />
          <MultiSelect inlineLabel label="Type" options={options(summary.byType, types)} value={types} onChange={setTypes} />
          <MultiSelect inlineLabel label="People" people search options={options(summary.byPerson, people)} value={people} onChange={setPeople} />
        </>}
        <input type="search" className="search" aria-label={`Search ${name}`} placeholder="Search all columns" value={search} onChange={(event) => setSearch(event.target.value)} />
        {withSummary && <button type="button" className="ghost" disabled={!filtered && !search} onClick={() => { setStates([]); setTypes([]); setPeople([]); setSearch('') }}>Reset filters</button>}
      </div>} actions={actions}
      status={`${shown.length} of ${items.length} items${filtered ? ' · filtered' : ''}${withSummary ? ` · ${summary.overdue} overdue · ${summary.changedThisWeek} changed in 7 days` : ''}`} />
  </div>
}

