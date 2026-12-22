import { formatInteger } from './format.ts'
// TVL-44…TVL-50 the Tool Validations master list's columns: the column set kept in tool-validations.json (schema 2), its
// strict reading, the values of the columns that have no field of the entry, list values with aliases, and the pure edits of
// Setup → Columns (add, change, reorder, remove — a list value renamed or removed rewrites the tools in the same save).
// Nothing here reads the master list itself; toolValidations.ts and the Tool Validations page use it (NFR-08: it is not in
// the main script).

/** A value stored under an owner-defined column id; never an inherited property such as `constructor`. */
export function ownValue<V>(values: Record<string, V> | undefined, id: string): V | undefined { return values && Object.hasOwn(values, id) ? values[id] : undefined }

export type ColumnType = 'text' | 'list' | 'date' | 'number' | 'calculated'
export const columnTypes: { key: ColumnType; label: string }[] = [
  { key: 'text', label: 'Text' }, { key: 'list', label: 'List of values' }, { key: 'date', label: 'Date' }, { key: 'number', label: 'Number' }, { key: 'calculated', label: 'Calculated' },
]
export const typeLabel = (type: ColumnType) => columnTypes.find((entry) => entry.key === type)?.label ?? type
// The formulas of the app (owners do not write formulas): Upcoming PRR, Validation Status, Source, Status (In source / Not in
// source now), Current Month Status and Added in. TVL-61: the starting set has them again (TVL-59 had none); the owners may
// add or choose one.
export type Calc = 'upcomingPrr' | 'validationStatus' | 'source' | 'state' | 'monthStatus' | 'added'
export const calcLabel: Record<Calc, string> = { upcomingPrr: 'Upcoming PRR', validationStatus: 'Validation Status', source: 'Source', state: 'Status', monthStatus: 'Current Month Status', added: 'Added in' }
export const addableCalcs: Calc[] = ['upcomingPrr', 'validationStatus', 'source', 'state', 'monthStatus', 'added']
// The entry's own fields a built-in column shows.
export type ColumnField = 'id' | 'name' | 'version' | 'usedBy' | 'type' | 'validated' | 'validationDate' | 'validityMonths' | 'notes'
const fieldType: Record<ColumnField, ColumnType> = { id: 'text', name: 'text', version: 'text', usedBy: 'text', type: 'text', notes: 'text', validated: 'text', validationDate: 'date', validityMonths: 'number' }
export interface ColumnDef { id: string; name: string; type: ColumnType; hidden?: boolean; values?: string[]; aliases?: Record<string, string>; calculated?: Calc; field?: ColumnField }
export type CellValue = string | number
export interface ColumnValues { values?: Record<string, CellValue>; entered?: string[] }

export const maxColumns = 30, maxColumnName = 40, maxListValues = 50, maxListValue = 60, maxText = 200, maxNumber = 1_000_000_000, maxAliases = 50
// TVL-60 (the product owner, 17 Dec 2026): the statuses an owner can choose; a tool with no due date is Validation In-Progress
// (from the Tool List [TFS] source) or Need Info. "New validation" (the rule before TVL-60) stays a known legacy value, so a
// stored override or a saved filter keeps working (not marked Not in list), but it is no longer offered or produced.
export const validationStatuses = ['Overdue', 'Due soon', 'Later', 'Validation In-Progress', 'Need Info']
export const legacyValidationStatuses = ['New validation']
export const knownValidationStatuses = [...validationStatuses, ...legacyValidationStatuses]
export const requiredColumnIds = ['tool-name', 'version', 'last-validation-date', 'frequency', 'upcoming-prr']
export const columnIdPattern = /^[a-z0-9][a-z0-9-]{0,39}$/
export const toolIdColumn = 'tool-id', statusColumnId = 'validation-status', versionColumn = 'version'
const lower = (value: string) => value.trim().toLowerCase()

// TVL-44, TVL-61: the starting set, in order; Version and the old columns hidden. No list of values (the product owner,
// 17 Dec 2026: "I don't want the Master list of Tools to have any Dropdowns are list"): Is Tool Validated and AI Tool? are text.
// The calculated columns are kept (the product owner, 17 Dec 2026: "those calculated fields should be retained" — the set of
// before TVL-59, same ids, so saved mappings and values match).
export const startingColumns = (): ColumnDef[] => [
  { id: 'tool-id', name: 'Tool ID', type: 'text', field: 'id' },
  { id: 'tool-name', name: 'Tool Name', type: 'text', field: 'name' },
  { id: 'intended-use', name: 'Intended Use', type: 'text' },
  { id: 'is-tool-validated', name: 'Is Tool Validated', type: 'text', field: 'validated' },
  { id: 'validation-status', name: 'Validation Status', type: 'calculated', calculated: 'validationStatus' },
  { id: 'ai-tool', name: 'AI Tool?', type: 'text' },
  { id: 'last-validation-date', name: 'Last Validation Date', type: 'date', field: 'validationDate' },
  { id: 'frequency', name: 'Frequency of Validation', type: 'number', field: 'validityMonths' },
  { id: 'upcoming-prr', name: 'Upcoming PRR', type: 'calculated', calculated: 'upcomingPrr' },
  { id: 'source', name: 'Source', type: 'calculated', calculated: 'source' },
  { id: 'version', name: 'Version', type: 'text', field: 'version', hidden: true },
  { id: 'used-by', name: 'Used by', type: 'text', field: 'usedBy', hidden: true },
  { id: 'type', name: 'Type', type: 'text', field: 'type', hidden: true },
  { id: 'status', name: 'Status', type: 'calculated', calculated: 'state', hidden: true },
  { id: 'month-status', name: 'Current Month Status', type: 'calculated', calculated: 'monthStatus', hidden: true },
  { id: 'notes', name: 'Notes', type: 'text', field: 'notes', hidden: true },
  { id: 'added', name: 'Added in', type: 'calculated', calculated: 'added', hidden: true },
]
export const isStartingSet = (columns: ColumnDef[]) => JSON.stringify(columns) === JSON.stringify(startingColumns())

// One key order for the file (a small diff in Git).
export const normalColumn = (c: ColumnDef): ColumnDef => ({ id: c.id, name: c.name, type: c.type, ...(c.calculated ? { calculated: c.calculated } : {}), ...(c.field ? { field: c.field } : {}), ...(c.values ? { values: c.values } : {}), ...(c.aliases ? { aliases: c.aliases } : {}), ...(c.hidden ? { hidden: true } : {}) })
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null

// ---- values ----
// Why a typed value cannot be kept ('' when it can) — text up to 200 characters, a date, a finite number up to 1e9, a list
// value of the list (an entered value must be in the list; one read from a source need not be).
export function valueProblem(column: Pick<ColumnDef, 'type' | 'name' | 'values' | 'calculated'>, value: string): string {
  const text = value.trim()
  if (!text) return ''
  if (column.type === 'list') return column.values?.some((entry) => lower(entry) === lower(text)) ? '' : `${column.name}: “${text}” is not in the list.`
  if (column.type === 'calculated') return column.calculated === 'validationStatus' && !knownValidationStatuses.some((entry) => lower(entry) === lower(text)) ? `${column.name}: choose ${validationStatuses.join(', ')}.` : ''
  if (column.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) ? '' : `${column.name}: not a date.`
  if (column.type === 'number') { const number = Number(text.replace(',', '.')); return Number.isFinite(number) && Math.abs(number) <= maxNumber ? '' : `${column.name}: a number with an absolute value up to ${formatInteger(maxNumber)}.` }
  return text.length > maxText ? `${column.name}: at most ${maxText} characters.` : ''
}
// The value to keep for a typed or read text ('' / invalid: undefined). A list value is written as the list has it.
export function keepValue(column: Pick<ColumnDef, 'type' | 'name' | 'values' | 'calculated'>, value: unknown): CellValue | undefined {
  if (value == null) return undefined
  const text = (typeof value === 'number' ? String(value) : typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim()
  if (!text) return undefined
  if (column.type === 'number') { if (valueProblem(column, text)) return undefined; return Number(text.replace(',', '.')) }
  if (column.type === 'date') return valueProblem(column, text) ? undefined : text
  if (column.type === 'calculated') { const found = knownValidationStatuses.find((entry) => lower(entry) === lower(text)); return column.calculated === 'validationStatus' ? found ?? text.slice(0, maxText) : undefined }
  if (column.type === 'list') return column.values?.find((entry) => lower(entry) === lower(text)) ?? text.slice(0, maxText)
  return text.slice(0, maxText)
}
// TVL-49: a list column's value as shown — the list's own value, else through an alias, else as read and unknown.
export function listValue(column: Pick<ColumnDef, 'values' | 'aliases'>, raw: string): { value: string; known: boolean; alias: boolean } {
  const direct = column.values?.find((entry) => lower(entry) === lower(raw))
  if (direct) return { value: direct, known: true, alias: false }
  const key = Object.keys(column.aliases ?? {}).find((from) => lower(from) === lower(raw))
  const target = key ? column.aliases![key] : undefined
  if (target && column.values?.includes(target)) return { value: target, known: true, alias: true }
  return { value: raw, known: false, alias: false }
}
// The entry's value of a column: its own field, or what is kept in `values`. (Tool ID: the Azure DevOps work item ID, else the typed text.)
export interface EntryFields extends ColumnValues { name: string; version: string; validationDate?: string; validityMonths?: number; dueDate?: string; id?: number; usedBy?: string; validated?: string; type?: string; notes?: string }
export function rawValue(entry: EntryFields, column: ColumnDef): CellValue | undefined {
  if (column.field === 'id') return entry.id ?? ownValue(entry.values, column.id)
  if (column.field) return entry[column.field]
  return ownValue(entry.values, column.id)
}

// ---- reading and checking the set (TVL-46) ----
function cleanColumn(value: unknown): ColumnDef | string {
  const raw = record(value)
  if (!raw) return 'not an object'
  const id = typeof raw.id === 'string' && columnIdPattern.test(raw.id) ? raw.id : ''
  if (!id) return 'its id is missing or not lower-case letters, digits and hyphens'
  const name = typeof raw.name === 'string' ? raw.name.replace(/\s+/g, ' ').trim() : ''
  if (!name || name.length > maxColumnName) return `its name is missing or longer than ${maxColumnName} characters`
  const type = columnTypes.find((entry) => entry.key === raw.type)?.key
  if (!type) return `unknown type “${String(raw.type)}”`
  const column: ColumnDef = { id, name, type }
  if (raw.hidden === true) column.hidden = true
  if (type === 'list') {
    const values: string[] = []
    if (raw.values !== undefined && !Array.isArray(raw.values)) return 'its values are not a list'
    for (const entry of (raw.values as unknown[] | undefined) ?? []) {
      if (typeof entry !== 'string' || !entry.trim() || entry.length > maxListValue) return `a value is empty or longer than ${maxListValue} characters`
      if (values.some((found) => lower(found) === lower(entry))) return `the value “${entry.trim()}” is in the list twice`
      values.push(entry.trim())
    }
    if (values.length > maxListValues) return `more than ${maxListValues} values`
    column.values = values
    const aliases = record(raw.aliases)
    if (raw.aliases !== undefined && !aliases) return 'its aliases are not an object'
    const found: Record<string, string> = {}
    for (const [from, to] of Object.entries(aliases ?? {})) {
      if (!from.trim() || from.length > maxText) return `an alias is empty or longer than ${maxText} characters`
      if (typeof to !== 'string' || !values.includes(to)) return `the alias “${from}” points to a value that is not in the list`
      if (Object.keys(found).some((key) => lower(key) === lower(from))) return `the alias “${from}” is there twice`
      found[from.trim()] = to
    }
    if (Object.keys(found).length > maxAliases) return `more than ${maxAliases} aliases`
    if (Object.keys(found).length) column.aliases = found
  }
  if (type === 'calculated') {
    const calculated = (Object.keys(calcLabel) as Calc[]).find((entry) => entry === raw.calculated)
    if (!calculated) return `unknown formula “${String(raw.calculated)}”`
    column.calculated = calculated
  }
  if (raw.field !== undefined) {
    const field = (Object.keys(fieldType) as ColumnField[]).find((entry) => entry === raw.field)
    if (!field) return `unknown field “${String(raw.field)}”`
    // Is Tool Validated: text (the starting set since TVL-61) or a list of values (a set saved before; TVL-49).
    if (!(fieldType[field] === type || (field === 'validated' && type === 'list'))) return `the field “${field}” does not fit the type ${type}`
    column.field = field
  }
  return normalColumn(column)
}
// Strictly: each column on its own (a bad one is refused with why); a set that holds none of the required columns, has a column
// twice or has more than 30 is not used and the starting set stays (TVL-44).
export function cleanColumns(value: unknown): { columns: ColumnDef[]; refused: { name: string; reason: string }[] } {
  const starting = { columns: startingColumns(), refused: [] as { name: string; reason: string }[] }
  if (value === undefined) return starting
  if (!Array.isArray(value)) return { ...starting, refused: [{ name: 'Columns', reason: 'not a list: the starting columns are used' }] }
  const columns: ColumnDef[] = [], refused: { name: string; reason: string }[] = []
  for (const entry of value) {
    const column = cleanColumn(entry)
    const label = `Column “${String(record(entry)?.name ?? record(entry)?.id ?? '?')}”`
    if (typeof column === 'string') { refused.push({ name: label, reason: column }); continue }
    if (columns.some((found) => found.id === column.id)) { refused.push({ name: label, reason: `the id “${column.id}” is used twice` }); continue }
    if (columns.some((found) => lower(found.name) === lower(column.name))) { refused.push({ name: label, reason: 'another column has this name' }); continue }
    if (column.field && columns.some((found) => found.field === column.field)) { refused.push({ name: label, reason: `another column shows the field “${column.field}”` }); continue }
    if (columns.length >= maxColumns) { refused.push({ name: label, reason: `more than ${maxColumns} columns` }); continue }
    columns.push(column)
  }
  const missing = requiredColumnIds.filter((id) => !columns.some((column) => column.id === id))
  if (missing.length) return { columns: startingColumns(), refused: [...refused, { name: 'Columns', reason: `the column${missing.length === 1 ? '' : 's'} ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} missing: the starting columns are used` }] }
  return { columns, refused }
}
// A tool's `values` read strictly against the set: a value of a column that is not there is dropped; a bad one is refused with why.
export function cleanValues(raw: unknown, columns: ColumnDef[]): { values: Record<string, CellValue>; problems: string[] } {
  const values: Record<string, CellValue> = {}, problems: string[] = []
  const given = record(raw)
  if (raw !== undefined && raw !== null && !given) problems.push('its values are not an object')
  for (const [id, value] of Object.entries(given ?? {})) {
    const column = columns.find((entry) => entry.id === id)
    if (!column) continue
    const kept = typeof value === 'string' || typeof value === 'number' ? keepValue(column, value) : undefined
    if (kept === undefined || (typeof value === 'string' && value.length > maxText)) { problems.push(`${column.name}: “${String(value).slice(0, 30)}” is not kept`); continue }
    values[id] = kept
  }
  return { values, problems }
}

// ---- Setup → Columns: the edits ----
export interface ColumnFile<E extends EntryFields = EntryFields> { columns: ColumnDef[]; tools: E[] }

// How many tools have a value in the column (own fields count only for the columns that keep `values`; Tool ID: the typed ones).
export function valuesCount(file: ColumnFile, id: string): number {
  const column = file.columns.find((entry) => entry.id === id)
  return column ? file.tools.filter((entry) => (column.field && column.field !== 'id' ? rawValue(entry, column) : ownValue(entry.values, column.id)) !== undefined).length : 0
}
// TVL-59: Upcoming PRR stays (an older app refuses a set without it), whatever its type; the due dates are worked out from the
// tool's own dates, never from the column.
export const columnRemoveReason = (column: ColumnDef) => requiredColumnIds.includes(column.id) ? `${column.name} cannot be removed (${column.id === 'upcoming-prr' ? 'an older app version needs it in the column set' : 'the counts and due dates depend on it'}); it can be renamed, hidden and moved.` : ''
export function removeColumn<E extends EntryFields, F extends ColumnFile<E>>(file: F, id: string): F {
  const column = file.columns.find((entry) => entry.id === id)
  if (!column || columnRemoveReason(column)) return file
  const tools = file.tools.map((entry) => { if (!ownValue(entry.values, id) && !entry.entered?.includes(id)) return entry; const { [id]: _gone, ...values } = entry.values ?? {}; const entered = (entry.entered ?? []).filter((found) => found !== id); const next: E = { ...entry }; if (Object.keys(values).length) next.values = values; else delete next.values; if (entered.length) next.entered = entered; else delete next.entered; return next })
  return { ...file, columns: file.columns.filter((entry) => entry.id !== id), tools }
}
export function moveColumn<F extends { columns: ColumnDef[] }>(file: F, id: string, by: -1 | 1): F {
  const from = file.columns.findIndex((column) => column.id === id), to = from + by
  if (from < 0 || to < 0 || to >= file.columns.length) return file
  const columns = [...file.columns]; const [moved] = columns.splice(from, 1); columns.splice(to, 0, moved)
  return { ...file, columns }
}
export interface ColumnDraft { id?: string; name: string; type: ColumnType; hidden: boolean; calculated?: Calc; values: { was?: string; text: string }[]; aliases: { from: string; to: string }[] }
export const draftOf = (column?: ColumnDef): ColumnDraft => column
  ? { id: column.id, name: column.name, type: column.type, hidden: Boolean(column.hidden), ...(column.calculated ? { calculated: column.calculated } : {}), values: (column.values ?? []).map((text) => ({ was: text, text })), aliases: Object.entries(column.aliases ?? {}).map(([from, to]) => ({ from, to })) }
  : { name: '', type: 'text', hidden: false, values: [], aliases: [] }
// An alias points to a value of the list: when that value is renamed the alias follows it, when it is removed the alias goes.
export function settleAliases(columns: ColumnDef[], draft: ColumnDraft): ColumnDraft {
  const old = draft.id ? columns.find((column) => column.id === draft.id) : undefined
  if (!old?.values) return draft
  const now = new Map(draft.values.filter((value) => value.was !== undefined).map((value) => [value.was!, value.text.replace(/\s+/g, ' ').trim()]))
  return { ...draft, aliases: draft.aliases.flatMap((alias) => { const to = alias.to.trim(); return now.has(to) ? [{ ...alias, to: now.get(to)! }] : old.values!.includes(to) ? [] : [alias] }) }
}
// Why a draft cannot be saved ('' when it can).
export function draftProblem(columns: ColumnDef[], given: ColumnDraft): string {
  const draft = settleAliases(columns, given)
  const name = draft.name.replace(/\s+/g, ' ').trim()
  if (!name || name.length > maxColumnName) return `Enter a name of 1 to ${maxColumnName} characters.`
  if (columns.some((column) => column.id !== draft.id && lower(column.name) === lower(name))) return `The list already has a column named “${name}”.`
  if (!draft.id && columns.length >= maxColumns) return `At most ${maxColumns} columns: remove one first.`
  if (draft.type === 'calculated' && !draft.calculated) return 'Choose what is calculated.'
  const old = draft.id ? columns.find((column) => column.id === draft.id) : undefined
  if (old && typeLocked(old) && draft.type !== old.type) return typeLocked(old)
  if (draft.type === 'list') {
    const texts = draft.values.map((value) => value.text.replace(/\s+/g, ' ').trim())
    if (texts.length > maxListValues) return `At most ${maxListValues} values.`
    if (texts.some((text) => !text || text.length > maxListValue)) return `Each value is 1 to ${maxListValue} characters.`
    if (new Set(texts.map(lower)).size !== texts.length) return 'A value is in the list twice (letter case ignored).'
    if (draft.aliases.length > maxAliases) return `At most ${maxAliases} aliases.`
    for (const alias of draft.aliases) {
      if (!alias.from.trim() || alias.from.trim().length > maxText) return `Each alias has a source value of 1 to ${maxText} characters.`
      if (!texts.includes(alias.to.trim())) return `The alias “${alias.from.trim()}” needs a value of the list.`
    }
    if (new Set(draft.aliases.map((alias) => lower(alias.from))).size !== draft.aliases.length) return 'A source value has two aliases.'
  }
  return ''
}
// TVL-49: what saving a draft does to the tools — the values renamed (old → new) and removed, and how many tools change.
export function draftRewrite(file: ColumnFile, draft: ColumnDraft): { renamed: [string, string][]; removed: string[]; tools: number } {
  const column = draft.id ? file.columns.find((entry) => entry.id === draft.id) : undefined
  if (!column || column.type !== 'list' || draft.type !== 'list') return { renamed: [], removed: [], tools: 0 }
  const kept = new Map(draft.values.filter((value) => value.was !== undefined).map((value) => [value.was!, value.text.replace(/\s+/g, ' ').trim()]))
  const renamed = [...kept].filter(([was, now]) => was !== now)
  const removed = (column.values ?? []).filter((value) => !kept.has(value))
  const hit = new Set([...renamed.map(([was]) => was), ...removed].map(lower))
  const tools = file.tools.filter((entry) => { const raw = rawValue(entry, column); return typeof raw === 'string' && hit.has(lower(raw)) }).length
  return { renamed, removed, tools }
}
// TVL-59: why the type of a column cannot be changed ('' when it can) — a column that shows the tool's own field keeps its type.
export const typeLocked = (column: ColumnDef) => column.field ? `${column.name} shows the tool's own ${column.field === 'id' ? 'ID' : 'field'}, so its type stays ${typeLabel(column.type)}.` : ''
// The column a draft saves as (the type, the calculated value, a list's values and aliases).
function columnOf(columns: ColumnDef[], draft: ColumnDraft): ColumnDef {
  const name = draft.name.replace(/\s+/g, ' ').trim()
  const old = draft.id ? columns.find((entry) => entry.id === draft.id) : undefined
  const type = old && typeLocked(old) ? old.type : draft.type
  const values = type === 'list' ? draft.values.map((value) => value.text.replace(/\s+/g, ' ').trim()) : undefined
  const aliases = Object.fromEntries(draft.aliases.map((alias) => [alias.from.trim(), alias.to.trim()]))
  const calculated = type === 'calculated' ? draft.calculated ?? old?.calculated : undefined
  const column: ColumnDef = { ...(old ?? {}), id: old?.id ?? newId(columns, name), name, type, ...(draft.hidden ? { hidden: true } : {}), ...(calculated ? { calculated } : {}), ...(values ? { values } : {}), ...(Object.keys(aliases).length ? { aliases } : {}) }
  if (!draft.hidden) delete column.hidden
  if (!calculated) delete column.calculated
  if (!values) { delete column.values; delete column.aliases }
  else if (!Object.keys(aliases).length) delete column.aliases
  return column
}
// TVL-59: what a change of type does to the values typed or read into the column — each value the new type can hold is kept
// (converted: a list value written as the list has it), the others are cleared in the same save. A calculated column keeps
// none but the Validation Status override an owner typed (TVL-63). The pop-up asks first when `cleared` is above 0.
export function typeChange(file: ColumnFile, draft: ColumnDraft): { from: ColumnType; to: ColumnType; kept: number; cleared: number } | null {
  const old = draft.id ? file.columns.find((entry) => entry.id === draft.id) : undefined
  if (!old || draftProblem(file.columns, draft)) return null
  const next = columnOf(file.columns, settleAliases(file.columns, draft))
  if (next.type === old.type && next.calculated === old.calculated) return null
  let kept = 0, cleared = 0
  for (const entry of file.tools) { const raw = ownValue(entry.values, old.id); if (raw === undefined) continue; if (!keptInCalculated(next, entry.entered, old.id) || keepValue(next, raw) === undefined) cleared++; else kept++ }
  return { from: old.type, to: next.type, kept, cleared }
}
const newId = (columns: ColumnDef[], name: string) => {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'column'
  let id = base, n = 2
  while (columns.some((column) => column.id === id)) id = `${base}-${n++}`
  return id
}
// Adds or changes a column: the tools that had a renamed list value get the new one, those that had a removed one lose it (the
// raw value of an Azure DevOps tool is read again at the next fetch).
export function saveColumn<E extends EntryFields, F extends ColumnFile<E>>(file: F, given: ColumnDraft): F {
  if (draftProblem(file.columns, given)) return file
  const draft = settleAliases(file.columns, given)
  const old = draft.id ? file.columns.find((entry) => entry.id === draft.id) : undefined
  if (draft.id && !old) return file
  const column = columnOf(file.columns, draft)
  const rename = new Map<string, string>(), gone = new Set<string>()
  if (old?.type === 'list' && column.type === 'list') {
    const rewrite = draftRewrite(file, draft)
    for (const [was, now] of rewrite.renamed) rename.set(lower(was), now)
    for (const was of rewrite.removed) gone.add(lower(was))
  }
  const retyped = old && (old.type !== column.type || old.calculated !== column.calculated)
  // TVL-59: a new type keeps the values it can hold (converted) and clears the others with their "entered" mark.
  const converted = !retyped ? file.tools : file.tools.map((entry) => {
    const raw = ownValue(entry.values, column.id)
    if (raw === undefined) return entry
    const kept = keptInCalculated(column, entry.entered, column.id) ? keepValue(column, raw) : undefined
    if (kept === raw) return entry
    const next: E = { ...entry }, values = { ...(entry.values ?? {}) }
    if (kept === undefined) { delete values[column.id]; const entered = (entry.entered ?? []).filter((id) => id !== column.id); if (entered.length) next.entered = entered; else delete next.entered }
    else values[column.id] = kept
    if (Object.keys(values).length) next.values = values; else delete next.values
    return next
  })
  const tools = !rename.size && !gone.size ? converted : converted.map((entry) => {
    const raw = rawValue(entry, column)
    if (typeof raw !== 'string') return entry
    const key = lower(raw)
    if (!rename.has(key) && !gone.has(key)) return entry
    const next: E = { ...entry }
    if (column.field) { const target = next as unknown as Record<string, unknown>; if (rename.has(key)) target[column.field] = rename.get(key); else delete target[column.field] }
    else { const kept = { ...(next.values ?? {}) }; if (rename.has(key)) kept[column.id] = rename.get(key)!; else delete kept[column.id]; if (Object.keys(kept).length) next.values = kept; else delete next.values }
    return next
  })
  const columns = old ? file.columns.map((entry) => entry.id === old.id ? column : entry) : [...file.columns, column]
  return { ...file, columns, tools }
}

// TVL-62: Setup → Columns → "Remove the value lists" — every list column becomes a text column (its values and aliases go;
// each tool keeps the text it holds, also in Is Tool Validated, whose type is otherwise locked). Calculated columns are not
// touched. The tools are not changed.
export const listColumns = (columns: ColumnDef[]): ColumnDef[] => columns.filter((column) => column.type === 'list')
export function removeValueLists<F extends { columns: ColumnDef[] }>(file: F): F {
  if (!listColumns(file.columns).length) return file
  return { ...file, columns: file.columns.map((column) => column.type !== 'list' ? column : normalColumn({ id: column.id, name: column.name, type: 'text', ...(column.field ? { field: column.field } : {}), ...(column.hidden ? { hidden: true } : {}) })) }
}
// TVL-63: a calculated column holds only a value an owner typed (the Validation Status override, marked `entered`); a value a
// source wrote into it before is not kept (it is no longer mapped, TVL-47).
export const keptInCalculated = (column: Pick<ColumnDef, 'type'>, entered: readonly string[] | undefined, id: string) => column.type !== 'calculated' || Boolean(entered?.includes(id))
