import { azureFieldOptions, azureInputs, inputsFromRows, type ToolInput, type ToolMapping, type ToolSource } from './toolValidations'
import { windchillCell } from './windchillViews'
import type { SourceData } from './useToolValidations'

// ---- reading a source (TVL-07) ----
// TVL-32: `table` — every column of the source and its rows as text, for a Validation Documents source's tab.
export interface SourceTable { columns: [string, string][]; rows: Record<string, string>[] }
export interface SourceRead { options: [string, string][]; rows: number; read: (mapping: ToolMapping) => ToolInput[]; table: () => SourceTable; missing: string; target: string }
export const cellText = (value: unknown) => value == null ? '' : Array.isArray(value) ? value.join(', ') : String(value)
export function readSource(source: Pick<ToolSource, 'kind' | 'ref'>, data: SourceData): SourceRead {
  const none = (missing: string, target: string): SourceRead => ({ options: [], rows: 0, read: () => [], table: () => ({ columns: [], rows: [] }), missing, target })
  if (source.kind === 'stream' || source.kind === 'azure') {
    const found = source.kind === 'stream' ? { name: 'Tool Validations', items: data.streamItems } : data.azure.find((entry) => entry.id === source.ref)
    if (!found) return none('That connection is not set up in this browser.', source.ref ?? '')
    const items = found.items ?? []
    if (!items.length) return none(`“${found.name}” has not been fetched in this browser yet (or has no items): fetch it first.`, found.name)
    const table = (): SourceTable => {
      const refs = [...new Set(items.flatMap((item) => Object.keys(item.fields ?? {})))].filter((ref) => ref !== 'System.Id' && ref !== 'System.Title')
      return { columns: [['System.Id', 'ID'], ['System.Title', 'Title'], ...refs.map((ref): [string, string] => [ref, ref])], rows: items.map((item) => ({ ...Object.fromEntries(refs.map((ref) => [ref, cellText(item.fields?.[ref])])), 'System.Id': String(item.id), 'System.Title': item.title })) }
    }
    return { options: azureFieldOptions(items), rows: items.length, read: (mapping) => azureInputs(items, mapping, data.patterns, data.completionField), table, missing: '', target: found.name }
  }
  if (source.kind === 'windchill') {
    const found = data.windchill.find((entry) => entry.id === source.ref)
    if (!found) return none('That Windchill export is not in this browser.', source.ref ?? '')
    if (!found.rows?.length) return none(`“${found.name}” has no rows here yet: import it (or load it from Git) first.`, found.name)
    const rows = found.rows
    return { options: found.columns.map((column): [string, string] => [column, column]), rows: rows.length, read: (mapping) => inputsFromRows(rows, mapping, (row, field) => field ? windchillCell(row, field) || undefined : undefined), table: () => ({ columns: found.columns.map((column): [string, string] => [column, column]), rows: rows.map((row) => Object.fromEntries(found.columns.map((column) => [column, windchillCell(row, column)]))) }), missing: '', target: found.name }
  }
  const page = data.pages.find((entry) => entry.id === source.ref)
  if (!page) return none('That table page is not in the menu (removed, or not read from Git yet).', source.ref ?? '')
  const rows = page.rows.filter((row) => !row.hidden)
  return { options: page.columns.map((column): [string, string] => [column.id, column.name]), rows: rows.length, table: () => ({ columns: page.columns.map((column): [string, string] => [column.id, column.name]), rows: rows.map((row) => Object.fromEntries(page.columns.map((column) => [column.id, cellText(row.cells[column.id])]))) }), read: (mapping) => inputsFromRows(rows, mapping, (row, field) => { const value = field ? row.cells[field] : undefined; return Array.isArray(value) ? value.join(', ') || undefined : value || undefined }), missing: rows.length ? '' : `“${page.name}” has no rows yet.`, target: page.name }
}
