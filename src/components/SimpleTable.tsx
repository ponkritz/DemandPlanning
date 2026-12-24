import { useState } from 'react'
import { DataTable, type DataColumn } from './DataTable'
import { Notice, RequiredMark } from './ui'
import { cellSortValue, cellText, displayText, hasOptions, valuesOf, type Insight, type ListSpec, type OnDemandPage, type OnDemandRow } from '../onDemand'
import { listData } from '../onDemandInsights'
import { emptyList, listCellText, listChoices, listColumns, listProblems, maxListLimit, movedListField, withListField, withListLimit, withListSort } from '../simpleTable'
import { formatInteger, machineNumbers } from '../format'

// CHT-84…CHT-86 The Simple table: the rows of its data source (after its own filters, the period and the filter row) with
// the columns its owners ticked, in the shared table (UI-STANDARDS §5) — a search box, Filter by column, Group by, sort,
// Columns and Export of the rows listed; numbers and amounts right-aligned, values as on the table page. The same
// component on the Insights tab, an On-Demand Dashboard, My dashboard, PI Review → Summary and a published HTML file.
// drill: false in an editor's preview (no Export there).
export function SimpleTableView({ page, insight, drill = true, narrowed = false }: { page: OnDemandPage; insight: Insight; drill?: boolean; narrowed?: boolean }) {
  const [search, setSearch] = useState('')
  const problems = listProblems(page, insight.list)
  if (problems.length) return <Notice tone="warning"><strong>This table cannot be shown:</strong> {problems.join(' ')}</Notice>
  const shown = listColumns(page, insight.list)
  const data = listData(page, insight)
  const needle = search.trim().toLowerCase()
  const rows = needle ? data.rows.filter((row) => shown.some((column) => listCellText(column, row).toLowerCase().includes(needle))) : data.rows
  const title = insight.title || 'Simple table'
  const limit = insight.list?.limit
  const cut = Boolean(limit && data.matched > data.rows.length)
  const columns: DataColumn<OnDemandRow>[] = shown.map((column) => ({
    id: column.id, label: column.name, hint: column.description, align: column.type === 'number' || column.type === 'currency' ? 'right' : undefined,
    value: (row) => cellSortValue(column, row.cells[column.id]),
    shown: (row) => column.type === 'multi' ? valuesOf(row.cells[column.id]) : listCellText(column, row),
    filterOptions: hasOptions(column.type) ? column.options : undefined,
    exportValue: (row) => column.type === 'currency' ? displayText(column, row.cells[column.id], machineNumbers) : cellSortValue(column, row.cells[column.id]),
    emptyLast: true,
    render: (row) => column.type === 'longtext' ? <span className="od-long">{cellText(row.cells[column.id])}</span> : listCellText(column, row),
  }))
  const sortBy = insight.list?.sortBy && shown.some((column) => column.id === insight.list?.sortBy) ? insight.list.sortBy : ''
  const empty = data.all ? needle ? 'No row matches the search.' : 'No row matches the filters.' : narrowed ? 'No row matches the filter row above: change it, or Reset filters.' : 'No rows in the data source yet.'
  return <DataTable limit={limit} id={`simple-table:${insight.id}`} columns={columns} rows={rows} rowKey={(row) => row.id} exportName={drill ? title : undefined} groupFilter
    toolbar={<div className="button-row" role="group" aria-label={`${title} filters`}><input type="search" aria-label={`Search ${title}`} placeholder="Search…" value={search} onChange={(event) => setSearch(event.target.value)} /></div>}
    status={(count) => `${formatInteger(count)} of ${formatInteger(data.matched)} row${data.matched === 1 ? '' : 's'}${cut ? ` (the first ${formatInteger(limit!)} listed)` : ''}`}
    {...(sortBy ? { defaultSort: { id: sortBy, desc: Boolean(insight.list?.desc) } } : {})} empty={empty} />
}

// CHT-84, CHT-85: the Simple table's own fields on the editor's Data tab — the columns to list (ticked in the order they
// are to appear, ↑ ↓ to reorder), the sort column and order, the row limit. Nothing is ticked at first (UI-STANDARDS §12).
export function SimpleTableFields({ page, spec, onChange }: { page: OnDemandPage; spec: ListSpec | undefined; onChange: (spec: ListSpec) => void }) {
  const list = spec ?? emptyList()
  const choices = listChoices(page)
  const [limitText, setLimitText] = useState(list.limit ? String(list.limit) : '')
  const name = (id: string) => page.columns.find((column) => column.id === id)?.name ?? '(removed column)'
  return <>
    <fieldset className="od-types simple-table-columns"><legend><span className="field-label">Columns<RequiredMark /></span></legend>
      {choices.map((column) => <label key={column.id} className="check"><input type="checkbox" checked={list.fields.includes(column.id)} onChange={(event) => onChange(withListField(list, column.id, event.target.checked))} />{column.name}</label>)}
      <small>{list.fields.length ? 'Tick the columns to list; they are shown in the order ticked (change it below).' : 'Choose at least one column.'}{page.columns.some((column) => column.type === 'formula') ? ' Formula columns are not offered: their values are worked out on the table page.' : ''}</small>
    </fieldset>
    {list.fields.length > 1 && <fieldset className="pivot-fields"><legend>Column order</legend>
      {list.fields.map((id, index) => <div key={id} className="pivot-field">
        <span>{name(id)}</span>
        <span className="column-move">
          <button type="button" className="text-button" aria-label={`Move ${name(id)} up`} disabled={index === 0} onClick={() => onChange(movedListField(list, id, -1))}>↑</button>
          <button type="button" className="text-button" aria-label={`Move ${name(id)} down`} disabled={index === list.fields.length - 1} onClick={() => onChange(movedListField(list, id, 1))}>↓</button>
        </span>
      </div>)}
    </fieldset>}
    <div className="form-row">
      <label>Sort by
        <select aria-label="Sort by" value={list.sortBy ?? ''} onChange={(event) => onChange(withListSort(list, event.target.value, Boolean(list.desc)))}>
          <option value="">— As in the data source —</option>
          {list.sortBy && !choices.some((column) => column.id === list.sortBy) && <option value={list.sortBy}>(not available)</option>}
          {choices.map((column) => <option key={column.id} value={column.id}>{column.name}</option>)}
        </select>
      </label>
      {list.sortBy && <label>Order
        <select aria-label="Sort order" value={list.desc ? 'desc' : 'asc'} onChange={(event) => onChange(withListSort(list, list.sortBy ?? '', event.target.value === 'desc'))}>
          <option value="asc">Ascending (A to Z, smallest, oldest first)</option>
          <option value="desc">Descending (Z to A, largest, newest first)</option>
        </select>
      </label>}
    </div>
    <label>Row limit
      <input aria-label="Row limit" type="number" inputMode="numeric" min={1} max={maxListLimit} step={1} value={limitText} placeholder="All rows" onChange={(event) => { setLimitText(event.target.value); onChange(withListLimit(list, event.target.value)) }} />
      <small>Empty: every row that passes the filters. At most {formatInteger(maxListLimit)}; the first rows after the sort.</small>
    </label>
  </>
}
