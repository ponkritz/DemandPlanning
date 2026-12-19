import { capLog, cellProblem, isEmpty, isFormula, rowId, upsertRow, type OnDemandColumn, type OnDemandPage, type OnDemandRow, type OnDemandValue } from './onDemand.ts'

// OND-160…OND-163 Edit selected rows: the rows ticked in an On-Demand table get the same value in the fields chosen (e.g.
// one Release Manager or QE for a few releases), in one save. A field chosen and left empty is cleared. The owners of the
// page change any row; a contributor only the rows they added (PGR-04). Hidden rows, rows locked by someone else and rows
// the person may not change are skipped and named; nothing else of a row changes.
export const maxBulkRows = 500
export const bulkComment = 'Changed with Edit selected rows'
// The columns a value can be set in: every column but a Formula (computed, never typed).
export const bulkColumns = (page: Pick<OnDemandPage, 'columns'>) => page.columns.filter((column) => !isFormula(column))

// Why the values cannot be saved ('' when they can): at least one field, a required field is not cleared, each value
// fits its column (a Dropdown / Multi-select takes only its options, a Number a number, a Date a date).
export function bulkError(page: Pick<OnDemandPage, 'columns'>, values: Record<string, OnDemandValue>, rows: number): string {
  if (!rows) return 'Tick at least one row.'
  if (rows > maxBulkRows) return `Tick at most ${maxBulkRows} rows at a time.`
  const ids = Object.keys(values)
  if (!ids.length) return 'Choose at least one field to change.'
  for (const id of ids) {
    const column = page.columns.find((entry) => entry.id === id)
    if (!column || isFormula(column)) return 'A field chosen is no longer a column of the page.'
    if (column.required && isEmpty(values[id])) return `“${column.name}” is required: it cannot be cleared.`
    const problem = cellProblem(column, values[id])
    if (problem) return `“${column.name}”: the value is ${problem}.`
  }
  return ''
}

export interface BulkSkip { id: string; label: string; why: 'hidden' | 'locked' | 'not yours' | 'gone' }
export interface BulkEdit { by?: string; locked?: Set<string>; mayChange?: (row: OnDemandRow) => boolean; random?: () => number; now?: () => number }
export interface BulkDone { page: OnDemandPage; changed: string[]; same: number; skipped: BulkSkip[] }
const labelOf = (page: OnDemandPage, row: OnDemandRow) => rowId(page, row) || row.key || row.id

// OND-161: the page with the values set in each selected row — applied to the page as it is in Git when the save runs
// (GIT-17), so the rights and locks are judged on the rows then. Each changed row gets one History entry (OND-21) with
// the fields old → new and the comment "Changed with Edit selected rows"; a row that already holds every value is left as
// it is (no entry).
export function applyBulkEdit(page: OnDemandPage, rowIds: string[], values: Record<string, OnDemandValue>, edit: BulkEdit = {}): BulkDone {
  const { locked = new Set<string>(), mayChange = () => true } = edit
  const columns = new Map(bulkColumns(page).map((column): [string, OnDemandColumn] => [column.id, column]))
  const set = Object.entries(values).filter(([id]) => columns.has(id))
  let next = page
  const changed: string[] = [], skipped: BulkSkip[] = []
  let same = 0
  for (const id of [...new Set(rowIds)]) {
    const row = next.rows.find((entry) => entry.id === id)
    if (!row) { skipped.push({ id, label: id, why: 'gone' }); continue }
    const label = labelOf(page, row)
    if (row.hidden) { skipped.push({ id, label, why: 'hidden' }); continue }
    if (row.key && locked.has(row.key)) { skipped.push({ id, label, why: 'locked' }); continue }
    if (!mayChange(row)) { skipped.push({ id, label, why: 'not yours' }); continue }
    const cells = { ...row.cells }
    for (const [column, value] of set) { if (isEmpty(value)) delete cells[column]; else cells[column] = value }
    const after = upsertRow(next, { ...row, cells }, edit)
    if (after === next) { same++; continue }
    // The entry upsertRow just made gets the comment, so the History says how the change was made.
    next = { ...after, rows: after.rows.map((entry) => {
      if (entry.id !== id || !entry.log?.length) return entry
      const log = [...entry.log]
      const last = log.reduce((at, item, index) => item.at > log[at].at || (item.at === log[at].at && item.id > log[at].id) ? index : at, 0)
      log[last] = { ...log[last], comment: bulkComment }
      return { ...entry, log: capLog(log) }
    }) }
    changed.push(id)
  }
  return { page: next, changed, same, skipped }
}

export const bulkCommit = (page: Pick<OnDemandPage, 'name'>, fields: string[], rows: number) => `${page.name}: edit selected rows — ${fields.join(', ')} (${rows} row${rows === 1 ? '' : 's'})`
const whyText: Record<BulkSkip['why'], string> = { hidden: 'hidden', locked: 'being edited by someone else', 'not yours': 'added by someone else', gone: 'no longer on the page' }
// The result for Background jobs: how many rows changed, and each skipped row with why.
export function bulkResult(done: Omit<BulkDone, 'page'>, fields: string[]): string {
  const head = `${fields.join(', ')}: ${done.changed.length} row${done.changed.length === 1 ? '' : 's'} changed${done.same ? `; ${done.same} already held the value${done.same === 1 ? '' : 's'}` : ''}`
  if (!done.skipped.length) return head
  return `${head}; ${done.skipped.length} skipped — ${done.skipped.slice(0, 20).map((skip) => `${skip.label} (${whyText[skip.why]})`).join(', ')}${done.skipped.length > 20 ? ` and ${done.skipped.length - 20} more` : ''}`
}
