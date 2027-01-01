// CON-279: a file of one period (a year, a month) added to the documents a Windchill export already holds. A document is
// known by its Number and the revision of its Version ("C.2" → C): the rows of the new file replace the rows of the same
// document and revision, all other rows stay. Without a Number column nothing can be matched: null. Pure.
export interface ExportRows { columns: string[]; rows: Record<string, unknown>[] }
export interface MergedRows extends ExportRows { added: number; updated: number; kept: number }

const named = (columns: readonly string[], pattern: RegExp) => columns.find((column) => pattern.test(column.trim()))
export const numberColumn = (columns: readonly string[]) => named(columns, /^(document |doc\.? )?number$/i)
const versionColumn = (columns: readonly string[]) => named(columns, /^(version|revision)$/i)
const cell = (row: Record<string, unknown>, column: string | undefined) => { const value = column ? row[column] : ''; return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '' }
// The key of a row; a row without a number counts as the same only when every cell is.
function keyOf({ columns }: ExportRows) {
  const number = numberColumn(columns), version = versionColumn(columns), sorted = [...columns].sort()
  return (row: Record<string, unknown>) => { const id = cell(row, number); return id ? `${id.toLowerCase()}|${cell(row, version).split(/[.\s(]/)[0].toLowerCase()}` : JSON.stringify(sorted.map((column) => [column, cell(row, column)]).filter(([, value]) => value)) }
}
export function mergeExport(held: ExportRows, next: ExportRows): MergedRows | null {
  if (!numberColumn(held.columns) || !numberColumn(next.columns)) return null
  const before = new Set(held.rows.map(keyOf(held))), keys = next.rows.map(keyOf(next)), fresh = new Set(keys), heldKey = keyOf(held)
  const stay = held.rows.filter((row) => !fresh.has(heldKey(row))), updated = keys.filter((key) => before.has(key)).length
  return { columns: [...held.columns, ...next.columns.filter((column) => !held.columns.includes(column))], rows: [...stay, ...next.rows], added: next.rows.length - updated, updated, kept: stay.length }
}
