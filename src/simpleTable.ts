import { cellSortValue, displayText, isHiddenFigure, hiddenFigure, type Insight, type ListSpec, type OnDemandColumn, type OnDemandPage, type OnDemandRow } from './onDemand.ts'
import { formatInteger } from './format.ts'

// CHT-84…CHT-90 The Simple table (chart type 'list', product owner, 17 Dec 2026: "In charts, I need a simple table with
// filter, where I choose the columns while doing so"): the source's rows themselves — after the block's own filters, the
// period and the filter row — with the columns its owners ticked, in their order, optionally sorted by one column and cut
// to a number of rows. Kept free of React and of the aggregation so that every rule is tested on its own
// (tests/simple-table.test.mjs); the filters are applied by onDemandInsights.ts (listData), as for every other type.

export const maxListFields = 30, maxListLimit = 10000
// A slide of the PI Review Meeting shows at most this many rows of a Simple table (as a Pivot table's 50 categories).
export const maxListSlideRows = 50, maxListSlideCell = 120
export const emptyList = (): ListSpec => ({ fields: [] })
// The columns that can be listed: every column of the source but a Formula column (its values are worked out on the
// table page, not kept with the rows).
export const listChoices = (page: OnDemandPage) => page.columns.filter((column) => column.type !== 'formula')
// The columns shown: the ticked ones still on the source, in their order — an id no longer there is left out (CHT-88).
export function listColumns(page: OnDemandPage, spec: ListSpec | undefined): OnDemandColumn[] {
  return (spec?.fields ?? []).flatMap((id) => { const column = listChoices(page).find((entry) => entry.id === id); return column ? [column] : [] })
}
// CHT-88: why a Simple table cannot be drawn — no column ticked, or none of them on the source any more.
export function listProblems(page: OnDemandPage, spec: ListSpec | undefined): string[] {
  if (!spec?.fields.length) return ['Choose at least one column.']
  return listColumns(page, spec).length ? [] : ['The chosen columns are no longer in the data source (removed): choose the columns again.']
}
// Ticking and unticking a column (a ticked one goes last), and moving a ticked one up or down.
export function withListField(spec: ListSpec | undefined, id: string, on: boolean): ListSpec {
  const base = spec ?? emptyList()
  const fields = on ? [...base.fields.filter((entry) => entry !== id), id].slice(0, maxListFields) : base.fields.filter((entry) => entry !== id)
  return { ...base, fields }
}
export function movedListField(spec: ListSpec, id: string, by: -1 | 1): ListSpec {
  const from = spec.fields.indexOf(id), to = from + by
  if (from < 0 || to < 0 || to >= spec.fields.length) return spec
  const fields = [...spec.fields];[fields[from], fields[to]] = [fields[to], fields[from]]
  return { ...spec, fields }
}
// The sort and limit as chosen in the editor: no column → no sort (Descending dropped); a limit outside 1…10,000 → none.
export function withListSort(spec: ListSpec, sortBy: string, desc: boolean): ListSpec {
  const out: ListSpec = { fields: spec.fields, ...(spec.limit ? { limit: spec.limit } : {}) }
  return sortBy ? { ...out, sortBy, ...(desc ? { desc: true as const } : {}) } : out
}
export function withListLimit(spec: ListSpec, text: string): ListSpec {
  const value = Number(text), out: ListSpec = { ...spec }
  delete out.limit
  return text.trim() && Number.isInteger(value) && value >= 1 ? { ...out, limit: Math.min(value, maxListLimit) } : out
}

// CHT-85: the rows (already filtered) sorted by the owners' column — numbers and amounts by value, dates and text by their
// text (ISO dates sort by date), rows without a value last either way, ties kept in the source's order — and cut to the
// limit. Without a sort column the source's order is kept.
export function sortedListRows(page: OnDemandPage, spec: ListSpec | undefined, rows: OnDemandRow[]): { rows: OnDemandRow[]; matched: number } {
  const column = spec?.sortBy ? listChoices(page).find((entry) => entry.id === spec.sortBy) : undefined
  let out = rows
  if (column) {
    const keyed = rows.map((row, at) => ({ row, at, key: cellSortValue(column, row.cells[column.id]) }))
    const blank = (key: string | number) => key === '' || (typeof key === 'number' && Number.isNaN(key))
    keyed.sort((a, b) => {
      if (blank(a.key) !== blank(b.key)) return blank(a.key) ? 1 : -1
      const order = typeof a.key === 'number' && typeof b.key === 'number' ? a.key - b.key : String(a.key).localeCompare(String(b.key), undefined, { numeric: true, sensitivity: 'base' })
      return (spec?.desc ? -order : order) || a.at - b.at
    })
    out = keyed.map((entry) => entry.row)
  }
  return { rows: spec?.limit ? out.slice(0, spec.limit) : out, matched: rows.length }
}
// A cell as shown (and on a slide): a Currency amount as "1,200.00 EUR", a list's values joined, a withheld figure as its text.
export const listCellText = (column: OnDemandColumn, row: OnDemandRow) => isHiddenFigure(row.cells[column.id]) ? hiddenFigure : displayText(column, row.cells[column.id])

// CHT-86: the words of the ⓘ and the subject line.
export function listSubject(page: OnDemandPage, insight: Pick<Insight, 'list'>) {
  const columns = listColumns(page, insight.list)
  const sort = insight.list?.sortBy ? page.columns.find((column) => column.id === insight.list?.sortBy) : undefined
  return `The rows with ${columns.length ? columns.map((column) => column.name).join(', ') : 'no column chosen'}${sort ? `, sorted by ${sort.name}${insight.list?.desc ? ' (descending)' : ''}` : ''}${insight.list?.limit ? `, the first ${formatInteger(insight.list.limit)}` : ''}`
}
export function listRules(page: OnDemandPage, insight: Pick<Insight, 'list'>): string[] {
  const missing = (insight.list?.fields ?? []).length - listColumns(page, insight.list).length
  return [
    'Each row of the data source that passes the filters is one line of the table; nothing is added up.',
    insight.list?.sortBy ? 'Sorted as its owners chose (rows without a value last); a click on a heading sorts the table for you.' : 'In the order of the data source; a click on a heading sorts the table for you.',
    ...(insight.list?.limit ? [`At most ${formatInteger(insight.list.limit)} rows (the first after the sort); Export writes the rows shown.`] : []),
    ...(missing > 0 ? [`${missing} chosen column${missing === 1 ? ' is' : 's are'} no longer in the data source and left out.`] : []),
    'Search, Filter by column and Export work on the rows listed.',
  ]
}
// CHT-89: a Simple table on a slide of the PI Review Meeting — the headings and the first 50 rows as shown, each cell cut to
// 120 characters with “…” (a Long text would not fit a slide nor the meeting's snapshot).
export function listSlideTable(page: OnDemandPage, insight: Pick<Insight, 'list'>, rows: OnDemandRow[]): { head: string[]; rows: string[][] } {
  const columns = listColumns(page, insight.list)
  return { head: columns.map((column) => column.name), rows: rows.slice(0, maxListSlideRows).map((row) => columns.map((column) => { const value = [...listCellText(column, row)]; return value.length > maxListSlideCell ? `${value.slice(0, maxListSlideCell - 1).join('')}…` : value.join('') })) }
}
