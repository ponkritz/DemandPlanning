import { secretIn } from './myStoryTemplates.ts'

// RCF-01…RCF-17 The fields of a kind of shared record (risks, scopes for improvement, AI initiatives) as its managers set
// them up: the built-in fields and the fields they add — Text, Long text, Fixed dropdown, Adaptive dropdown, Date, Number,
// Assigned To — in the order they arrange, each Optional, Required or Hidden, with the values of its dropdown. The setup
// is kept IN the kind's own data file (risks/risks.json …, schema 2, `setup`), so a save of the fields and the removal of
// the values they held is ONE queued, merged commit of one file (GIT-17), and the strict read checks every entry against
// the setup of its own file. Every field and every dropdown value has a stable key; an entry stores a value by its
// field's key (custom fields under `values`, the built-in ones where they always were) and a Fixed dropdown value by its
// value's key, so a renamed field or value keeps its meaning. Pure, and loaded on demand with the records (NFR-08).
// RCF-18…RCF-20: a dropdown value may carry Examples — a short text shown under it in the open list and under the field
// once it is picked; written only when there is one, so a setup without examples is written as before.
export type FieldType = 'text' | 'longtext' | 'fixed' | 'adaptive' | 'date' | 'number' | 'person' | 'features'
export type FieldMode = 'optional' | 'required' | 'hidden'
export interface FieldValue { key: string; label: string; examples?: string }
export interface FieldDef { key: string; label: string; type: FieldType; mode: FieldMode; values?: FieldValue[] }
export interface FieldSetup { fields: FieldDef[]; changedAt?: string; changedBy?: string }
export type EntryValues = Record<string, string | number>
// What the fields need to know of a kind (RecordSpec has it): its key, the title's label, its statuses and tool starters.
export interface FieldKind { key: string; field: string; many: string; statuses?: readonly (readonly [string, string])[]; starters?: readonly string[] }

// RCF-09: the limits.
export const maxFields = 30
export const maxFieldLabel = 60
export const maxFieldValues = 200
export const maxValueLabel = 80
// RCF-18: the Examples of a dropdown value.
export const maxValueExamples = 300
export const maxFieldText = 2000
export const maxFieldLongText = 20000
export const maxFieldNumber = 1_000_000_000_000
export const maxAdaptiveSuggestions = 50

export const addableTypes: readonly FieldType[] = ['text', 'longtext', 'fixed', 'adaptive', 'date', 'number', 'person']
export const fieldModes: readonly FieldMode[] = ['optional', 'required', 'hidden']
export const typeLabel: Record<FieldType, string> = { text: 'Text (one line)', longtext: 'Long text', fixed: 'Fixed dropdown', adaptive: 'Adaptive dropdown', date: 'Date', number: 'Number', person: 'Assigned To', features: 'Features' }
export const fieldModeLabel: Record<FieldMode, string> = { optional: 'Optional', required: 'Required', hidden: 'Hidden' }
// The built-in fields: their keys, types and limits. title and status are the core fields (RCF-05).
export type BuiltInKey = 'title' | 'description' | 'features' | 'status' | 'tool' | 'benefit'
const builtInType: Record<BuiltInKey, FieldType> = { title: 'text', description: 'longtext', features: 'features', status: 'fixed', tool: 'adaptive', benefit: 'text' }
const builtInName: Record<BuiltInKey, string> = { title: '', description: 'Description', features: 'Features', status: 'Status', tool: 'Tool', benefit: 'Benefit' }
export const builtInLimit: Partial<Record<BuiltInKey, number>> = { title: 120, tool: 80, benefit: 200, description: 2000 }
export const isBuiltIn = (key: string): key is BuiltInKey => Object.hasOwn(builtInType, key)
export const isCore = (key: string) => key === 'title' || key === 'status'
export const isDropdown = (type: FieldType) => type === 'fixed' || type === 'adaptive'
// RCF-15: the core title is Text or an Adaptive dropdown (its starting values offered, the title stays the text typed).
export const typeChangeable = (key: string) => key === 'title'
const typeAllowed = (key: string, type: FieldType) => isBuiltIn(key) ? type === builtInType[key] || (typeChangeable(key) && type === 'adaptive') : (addableTypes as readonly string[]).includes(type)
const customKey = /^f-[a-z0-9]{12}$/
const valueKey = /^(?:v-[a-z0-9]{12}|[a-z][a-z0-9-]{0,23})$/
const emailPattern = /[^\s@]+@[^\s@]+\.[^\s@]+/
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const datePattern = /^\d{4}-\d{2}-\d{2}$/
const line = (text: unknown) => String(text ?? '').replace(/\s+/g, ' ').trim()
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const isName = (value: unknown): value is string => typeof value === 'string' && value.trim() === value && value.length >= 1 && value.length <= 256 && !emailPattern.test(value)
// Texts that differ only in letter case, spaces or a final full stop, colon, semicolon or exclamation mark are one
// (RSK-03, the adaptive values of AII-03).
export const foldKey = (text: string) => line(text).replace(/[.;:!]+$/, '').trim().toLowerCase()
export const isIsoDate = (value: unknown): value is string => typeof value === 'string' && datePattern.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value

// The fields of a kind as released, in the order of its form: the setup in force while its file has none. legacy: the
// modes records-setup.json (schema 1, REC-07) sets for description, Features and benefit — read and taken over (RCF-02).
export const builtInKeys = (kind: FieldKind): BuiltInKey[] => kind.starters ? ['title', 'tool', 'status', 'benefit', 'description', 'features'] : ['title', 'description', 'features', 'status']
export const statusValuesOf = (kind: FieldKind): FieldValue[] => kind.statuses ? kind.statuses.map(([key, label]) => ({ key, label })) : [{ key: 'open', label: 'Open' }, { key: 'closed', label: 'Closed' }]
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24)
export function builtInField(kind: FieldKind, key: BuiltInKey, legacy?: Partial<Record<string, FieldMode>>): FieldDef {
  const mode: FieldMode = key === 'title' || key === 'status' || key === 'tool' ? 'required' : legacy?.[key] ?? 'optional'
  const values = key === 'status' ? statusValuesOf(kind) : key === 'tool' ? (kind.starters ?? []).map((label) => ({ key: slug(label), label })) : undefined
  return { key, label: key === 'title' ? kind.field : builtInName[key], type: builtInType[key], mode, ...(values ? { values } : {}) }
}
export function builtInFieldSetup(kind: FieldKind, legacy?: Partial<Record<string, FieldMode>>): FieldSetup {
  return { fields: builtInKeys(kind).map((key) => builtInField(kind, key, legacy)) }
}
// RCF-05: the values the app's features depend on — renamed, never removed: a risk's and an improvement's Open (a new
// entry, Reopen) and Closed (Close, the counts, the Risks slide), an AI initiative's Stopped (the count "not stopped").
export const lockedValues = (kind: FieldKind): string[] => kind.statuses ? [kind.statuses.at(-1)?.[0] ?? ''] : ['open', 'closed']
export const endStatus = (kind: FieldKind) => kind.statuses?.at(-1)?.[0] ?? 'closed'
// The status a new entry starts at: Open; an AI initiative the first status of the order (Idea as released).
export const startStatus = (kind: FieldKind, setup: FieldSetup) => kind.statuses ? (setup.fields.find((field) => field.key === 'status')?.values?.[0]?.key ?? kind.statuses[0][0]) : 'open'
export const fieldOf = (setup: FieldSetup, key: string) => setup.fields.find((field) => field.key === key)
// A field missing from the setup (a built-in one removed) counts as hidden: not shown, never required.
export const modeIn = (setup: FieldSetup, key: string): FieldMode => fieldOf(setup, key)?.mode ?? 'hidden'
export const shownFields = (setup: FieldSetup) => setup.fields.filter((field) => field.mode !== 'hidden')
export const valueLabel = (field: FieldDef | undefined, key: string) => field?.values?.find((value) => value.key === key)?.label ?? ''
// RCF-19: the Examples of the value a field holds ('' = none): a Fixed dropdown's by its key, an Adaptive dropdown's (the
// title included) by its text, letter case, spaces and a final full stop ignored.
export function valueExamples(field: FieldDef | undefined, value: string): string {
  if (!field?.values || !value) return ''
  const found = field.type === 'fixed' ? field.values.find((entry) => entry.key === value) : field.values.find((entry) => foldKey(entry.label) === foldKey(value))
  return found?.examples ?? ''
}
// RCF-18: the Examples as typed, made ready to keep: one line, '' when empty.
export const examplesText = (typed: string | undefined) => line(typed)
// RCF-22: values pasted from a list or a table, one value per line: a Markdown pipe table ("| No. | Category | Examples |"
// — its header row (the row before the "| --- |" row) and that row skipped, a leading number column ("No.", "1", "2" …)
// ignored, the first other column the value and the next one its Examples), tab-separated lines (copied from an
// Excel or Word table, the same columns) or lines "Value — Examples"; empty lines skipped. A line without examples is
// a value without them. M10-038: "No.", "Nr." or "#" is a number heading only in the first row, when the row after it
// is numbered ("1", "2" …) — a "No" further down (a Yes/No list) is a value.
const separatorRow = (cells: string[]) => cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell))
const numberHeading = (cell: string) => /^(?:no\.?|nr\.?|#)$/i.test(cell)
const numberCell = (cell: string) => /^\d+\.?$/.test(cell)
export function pastedValues(text: string): { label: string; examples: string }[] {
  const rows = text.split(/\r?\n/).map((raw) => raw.trim()).filter(Boolean).map((raw) => {
    if (raw.startsWith('|')) return { table: true, cells: raw.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => line(cell)) }
    if (raw.includes('\t')) return { table: true, cells: raw.split('\t').map((cell) => line(cell)) }
    const match = /^(.*?)\s+[—–]\s+(.*)$/.exec(raw)
    return { table: false, cells: match ? [line(match[1]), line(match[2])] : [line(raw)] }
  })
  return rows.flatMap((row, at) => {
    // The header: the row before a "| --- |" row, or a first table row that starts with a number heading ("No.", "#")
    // above a numbered row.
    const numberedHeader = at === 0 && row.table && row.cells.length > 1 && numberHeading(row.cells[0]) && (!rows[1] || numberCell(rows[1].cells[0] ?? ''))
    if (separatorRow(row.cells) || (row.table && rows[at + 1] && separatorRow(rows[at + 1].cells)) || numberedHeader) return []
    const cells = row.table && row.cells.length > 1 && numberCell(row.cells[0]) ? row.cells.slice(1) : row.cells
    const label = cells[0] ?? ''
    return label ? [{ label, examples: cells[1] ?? '' }] : []
  })
}
// RCF-22: pasted values merged into a dropdown's values: a value of the same name (letter case and spaces ignored) gets
// the Examples pasted for it, a new one is appended with a new key; nothing is removed or renamed. Returns the values
// and the counts for the preview.
export function mergePasted(values: readonly FieldValue[], pasted: readonly { label: string; examples: string }[], newKey: () => string): { values: FieldValue[]; added: number; updated: number } {
  const list = values.map((value) => ({ ...value }))
  let added = 0, updated = 0
  for (const { label, examples } of pasted) {
    const found = list.find((value) => foldKey(value.label) === foldKey(label))
    if (found) {
      if (examples && (found.examples ?? '') !== examples) { found.examples = examples; updated += 1 }
    } else { list.push({ key: newKey(), label, ...(examples ? { examples } : {}) }); added += 1 }
  }
  return { values: list, added, updated }
}
// Why a text cannot be stored ('' = it can): an e-mail address or what looks like a secret (STT-06).
export function textProblem(text: string): string {
  if (emailPattern.test(text)) return 'holds an e-mail address'
  const found = secretIn(text)
  return found ? `holds what looks like ${found}` : ''
}
const textLimit = (field: FieldDef) => (isBuiltIn(field.key) ? builtInLimit[field.key] : undefined) ?? (field.type === 'longtext' ? maxFieldLongText : field.type === 'adaptive' ? maxValueLabel : maxFieldText)

// ---- the setup read strictly (RCF-09) ----
// The setup of a data file: anything that breaks a rule throws an Error saying why (the caller does not use the file).
export function parseFieldSetup(raw: unknown, kind: FieldKind): FieldSetup {
  const input = record(raw)
  if (!input || !Array.isArray(input.fields) || Object.keys(input).some((key) => !['fields', 'changedAt', 'changedBy'].includes(key))) throw new Error('its setup is not { fields, changedAt, changedBy }')
  if ((input.changedAt === undefined) !== (input.changedBy === undefined) || (input.changedAt !== undefined && (typeof input.changedAt !== 'string' || !timePattern.test(input.changedAt) || !isName(input.changedBy)))) throw new Error('its setup does not say who changed it and when (a display name, never an e-mail address)')
  const list = input.fields as unknown[]
  if (!list.length || list.length > maxFields) throw new Error(`its setup has ${list.length ? `more than ${maxFields}` : 'no'} fields`)
  const fields: FieldDef[] = [], keys = new Set<string>(), labels = new Set<string>()
  const allowed = new Set<string>(builtInKeys(kind))
  for (const item of list) {
    const field = record(item)
    if (!field || Object.keys(field).some((key) => !['key', 'label', 'type', 'mode', 'values'].includes(key))) throw new Error('a field of its setup is not { key, label, type, mode, values }')
    const key = field.key
    if (typeof key !== 'string' || !(allowed.has(key) || customKey.test(key)) || keys.has(key)) throw new Error(`its setup has a field key that is not usable or is there twice (${String(key).slice(0, 30)})`)
    const label = field.label
    if (typeof label !== 'string' || label !== line(label) || !label || label.length > maxFieldLabel || textProblem(label)) throw new Error(`the field ${key} needs a name of 1 to ${maxFieldLabel} characters (no e-mail address)`)
    if (labels.has(foldKey(label))) throw new Error(`two fields are named "${label}"`)
    const type = field.type as FieldType
    if (!typeAllowed(key, type)) throw new Error(`the field "${label}" has a type that is not usable`)
    const mode = field.mode as FieldMode
    if (!(fieldModes as readonly string[]).includes(mode) || (isCore(key) && mode !== 'required')) throw new Error(`the field "${label}" is not "optional", "required" or "hidden"${isCore(key) ? ' (it is always required)' : ''}`)
    const def: FieldDef = { key, label, type, mode }
    if (isDropdown(type)) {
      if (!Array.isArray(field.values) || field.values.length > maxFieldValues || (type === 'fixed' && !field.values.length)) throw new Error(`the field "${label}" needs ${type === 'fixed' ? '1' : '0'} to ${maxFieldValues} values`)
      const valueKeys = new Set<string>(), valueLabels = new Set<string>()
      def.values = (field.values as unknown[]).map((item) => {
        const value = record(item)
        if (!value || Object.keys(value).some((name) => name !== 'key' && name !== 'label' && name !== 'examples') || typeof value.key !== 'string' || !valueKey.test(value.key) || valueKeys.has(value.key)) throw new Error(`the field "${label}" has a value whose key is not usable or is there twice`)
        if (typeof value.label !== 'string' || value.label !== line(value.label) || !value.label || value.label.length > maxValueLabel || textProblem(value.label) || valueLabels.has(foldKey(value.label))) throw new Error(`the field "${label}" has a value that is not 1 to ${maxValueLabel} characters, holds an e-mail address or is there twice`)
        // RCF-20: Examples, when there are any — one line of 1 to 300 characters, no e-mail address and no secret.
        if (value.examples !== undefined && (typeof value.examples !== 'string' || value.examples !== line(value.examples) || !value.examples || value.examples.length > maxValueExamples || textProblem(value.examples))) throw new Error(`the field "${label}" has examples of the value "${value.label}" that are not 1 to ${maxValueExamples} characters or hold an e-mail address or a secret`)
        valueKeys.add(value.key); valueLabels.add(foldKey(value.label))
        return { key: value.key, label: value.label, ...(value.examples !== undefined ? { examples: value.examples } : {}) }
      })
      if (key === 'status') for (const locked of lockedValues(kind)) if (!valueKeys.has(locked)) throw new Error(`the field "${label}" misses its value "${locked}", which the app depends on`)
    } else if (field.values !== undefined) throw new Error(`the field "${label}" is not a dropdown and has values`)
    keys.add(key); labels.add(foldKey(label)); fields.push(def)
  }
  for (const core of ['title', 'status']) if (!keys.has(core)) throw new Error(`its setup misses the field "${core}", which cannot be removed`)
  return { fields, ...(input.changedAt !== undefined ? { changedAt: input.changedAt as string, changedBy: input.changedBy as string } : {}) }
}
// The setup as written: the fields in their order, then who and when.
export const setupForFile = (setup: FieldSetup): FieldSetup => ({ fields: setup.fields.map((field) => ({ key: field.key, label: field.label, type: field.type, mode: field.mode, ...(field.values ? { values: field.values.map((value) => ({ key: value.key, label: value.label, ...(value.examples ? { examples: value.examples } : {}) })) } : {}) })), ...(setup.changedAt ? { changedAt: setup.changedAt, changedBy: setup.changedBy } : {}) })

// ---- the values of an entry ----
// RCF-09: a stored value of a field, read strictly ('' = usable). Empty values are never stored.
export function storedValueProblem(field: FieldDef, value: unknown): string {
  switch (field.type) {
    case 'fixed': return typeof value === 'string' && field.values?.some((entry) => entry.key === value) ? '' : 'is not one of its values'
    case 'number': return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= maxFieldNumber ? '' : 'is not a number in range'
    case 'date': return isIsoDate(value) ? '' : 'is not a date (YYYY-MM-DD)'
    case 'person': return isName(value) ? '' : 'is not a display name'
    default: return typeof value === 'string' && value.trim() && value.length <= textLimit(field) && !emailPattern.test(value) ? '' : `is not a text of 1 to ${textLimit(field).toLocaleString('en-US')} characters without an e-mail address`
  }
}
// The custom values of an entry read strictly against the setup ('' = usable).
export function valuesProblem(values: unknown, setup: FieldSetup): string {
  const map = record(values)
  if (!map) return 'has values that are not { field key: value }'
  for (const [key, value] of Object.entries(map)) {
    const field = fieldOf(setup, key)
    if (!field || isBuiltIn(key)) return `has a value of a field that is not set up (${key.slice(0, 30)})`
    const problem = storedValueProblem(field, value)
    if (problem) return `has a value of "${field.label}" that ${problem}`
  }
  return ''
}
// A typed value made ready to store: '' when empty, else the stored value or an Error with what is wrong.
export function draftValue(field: FieldDef, typed: string): string | number {
  const text = field.type === 'longtext' ? typed.trim() : line(typed)
  if (!text) return ''
  if (field.type === 'number') {
    // RCF-04: a plain decimal only — an optional minus, digits (commas only as thousands separators: 1,500.25) and a dot
    // for decimals; "1,5", "0x1F", "1e3" or "0b11" are refused with the reason, never read as another number (KB-282).
    const plain = text.replace(/^−/, '-')
    if (!/^-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(plain)) throw new Error(/^-?\d+,\d{1,2}$/.test(plain) ? `${field.label}: use a dot for decimals (${plain.replace(',', '.')})` : `${field.label} is not a number: write it with digits, a dot for decimals and commas only between thousands (1,500.25)`)
    const number = Number(plain.replace(/,/g, ''))
    if (!Number.isFinite(number) || Math.abs(number) > maxFieldNumber) throw new Error(`${field.label} is not a number between −${maxFieldNumber.toLocaleString('en-US')} and ${maxFieldNumber.toLocaleString('en-US')}`)
    return number
  }
  if (field.type === 'date' && !isIsoDate(text)) throw new Error(`${field.label} is not a date`)
  if (field.type === 'fixed' && !field.values?.some((value) => value.key === text)) throw new Error(`${field.label} is not one of its values`)
  if (field.type === 'person' && !isName(text)) throw new Error(`${field.label} is not a person's display name`)
  const limit = textLimit(field)
  if (text.length > limit) throw new Error(`${field.label} may be up to ${limit.toLocaleString('en-US')} characters (it has ${text.length.toLocaleString('en-US')})`)
  return text
}
// A stored value as text (a Fixed dropdown value by its label, a number with thousands separators).
export function valueText(field: FieldDef | undefined, value: unknown): string {
  if (value === undefined || value === null || value === '') return ''
  if (field?.type === 'fixed') return valueLabel(field, String(value))
  if (typeof value === 'number') return value.toLocaleString('en-US', { maximumFractionDigits: 6 })
  return String(value)
}
// The typed form of a stored value (the draft of Change…).
export const typedValue = (value: unknown) => value === undefined || value === null ? '' : String(value)

// ---- adaptive suggestions (RCF-03, as AII-03) ----
export interface FieldSuggestion { title: string; count: number }
// The values the entries use (one per key, in the spelling used first, with how many use it; most used first, then by
// text), then the field's defined values no entry uses yet, 50 at most.
export function adaptiveSuggestions(entries: readonly { at: string; id: string }[], text: (entry: never) => string | undefined, defined: readonly FieldValue[] = [], limit = maxAdaptiveSuggestions): FieldSuggestion[] {
  const byKey = new Map<string, FieldSuggestion>()
  for (const entry of [...entries].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))) {
    const value = line(text(entry as never)), key = foldKey(value)
    if (!key) continue
    const found = byKey.get(key)
    if (found) found.count += 1; else byKey.set(key, { title: value, count: 1 })
  }
  const used = [...byKey.values()].sort((a, b) => b.count - a.count || a.title.toLowerCase().localeCompare(b.title.toLowerCase()) || a.title.localeCompare(b.title))
  return [...used, ...defined.filter((value) => !byKey.has(foldKey(value.label))).map((value) => ({ title: value.label, count: 0 }))].slice(0, limit)
}

// ---- changing the setup (RCF-05, RCF-07, RCF-08) ----
interface Entry { id: string; title: string; description: string; features: unknown[]; status: string; tool?: string; benefit?: string; values?: EntryValues }
// What a field holds on an entry, as a value of its own (built-in fields where they always were).
export function entryValue(entry: Entry, key: string): unknown {
  if (key === 'description' || key === 'title' || key === 'status' || key === 'tool' || key === 'benefit') return entry[key]
  if (key === 'features') return entry.features
  return entry.values?.[key]
}
const filled = (value: unknown) => Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && String(value).trim() !== ''
// RCF-05: why a new setup cannot replace the one in force ('' = it can): a core field or a locked value removed, the type
// of a field changed, a core field not required — and everything the strict read refuses.
export function setupProblem(kind: FieldKind, current: FieldSetup, next: FieldSetup): string {
  try { parseFieldSetup(setupForFile(next), kind) } catch (failure) { return failure instanceof Error ? `${failure.message.replace(/^its /, 'The ')}.`.replace(/^./, (first) => first.toUpperCase()) : String(failure) }
  for (const field of next.fields) {
    const before = fieldOf(current, field.key)
    if (before && before.type !== field.type && !typeChangeable(field.key)) return `The type of "${field.label}" cannot be changed: add a new field instead.`
  }
  return ''
}
export interface SetupReport {
  removedFields: { key: string; label: string; count: number }[]
  removedValues: { field: string; value: string; count: number; to?: string }[]
  renamedValues: { field: string; from: string; to: string; count: number }[]
  renamedFields: { from: string; to: string }[]
  // RCF-18: the values whose Examples changed.
  changedExamples: { field: string; value: string }[]
  addedFields: string[]
  modes: { field: string; mode: FieldMode }[]
  moved: boolean
  // RCF-08: the entries left without a value in a required field, per field.
  requiredEmpty: { field: string; count: number }[]
}
// The entries without a value in a field set up as required, per field (RCF-08).
export function requiredGaps(entries: readonly Entry[], setup: FieldSetup): { field: string; count: number }[] {
  return setup.fields.filter((field) => field.mode === 'required' && !isCore(field.key)).map((field) => ({ field: field.label, count: entries.filter((entry) => !filled(entryValue(entry, field.key))).length })).filter((gap) => gap.count > 0)
}
// An entry made to agree with a setup: a removed built-in field empty ("", []), the values of removed custom fields and
// removed Fixed dropdown values dropped, a status that is no longer a value back at the start status. Returns the same
// object when nothing changes.
export function cleanEntry<E extends Entry>(entry: E, setup: FieldSetup, kind: FieldKind, withTool: boolean): E {
  let next: E = entry
  const set = (patch: Partial<Entry>) => { next = { ...next, ...patch } }
  if (!fieldOf(setup, 'description') && entry.description) set({ description: '' })
  if (!fieldOf(setup, 'features') && entry.features.length) set({ features: [] })
  if (withTool && !fieldOf(setup, 'tool') && entry.tool) set({ tool: '' })
  if (withTool && !fieldOf(setup, 'benefit') && entry.benefit) set({ benefit: '' })
  const status = fieldOf(setup, 'status')
  if (status && !status.values?.some((value) => value.key === entry.status)) set({ status: startStatus(kind, setup) })
  if (entry.values) {
    const kept = Object.fromEntries(Object.entries(entry.values).filter(([key, value]) => { const field = fieldOf(setup, key); return field && !isBuiltIn(key) && !storedValueProblem(field, value) }))
    if (Object.keys(kept).length !== Object.keys(entry.values).length) {
      const { values: _dropped, ...rest } = next as E & { values?: EntryValues }
      next = (Object.keys(kept).length ? { ...rest, values: kept } : rest) as E
    }
  }
  return next
}
// RCF-07: a new setup applied to the entries (not the removed ones): what is removed from the setup is removed from the
// entries, an Adaptive dropdown value renamed is renamed where entries use it — with what changed, counted, for the
// confirmation, the commit and Changes. The entries come back in the same order; the setup itself is the caller's.
export function applySetup<E extends Entry>(entries: readonly E[], current: FieldSetup, next: FieldSetup, kind: FieldKind, withTool: boolean): { entries: E[]; report: SetupReport } {
  const report: SetupReport = { removedFields: [], removedValues: [], renamedValues: [], renamedFields: [], changedExamples: [], addedFields: [], modes: [], moved: false, requiredEmpty: [] }
  let list = [...entries]
  const count = (test: (entry: E) => boolean) => list.filter(test).length
  for (const before of current.fields) {
    const after = fieldOf(next, before.key)
    if (!after) { report.removedFields.push({ key: before.key, label: before.label, count: count((entry) => filled(entryValue(entry, before.key))) }); continue }
    if (after.label !== before.label) report.renamedFields.push({ from: before.label, to: after.label })
    if (after.mode !== before.mode) report.modes.push({ field: after.label, mode: after.mode })
    for (const value of after.values ?? []) {
      const was = before.values?.find((entry) => entry.key === value.key)
      if (was && (was.examples ?? '') !== (value.examples ?? '')) report.changedExamples.push({ field: after.label, value: value.label })
    }
    if (before.type === 'fixed') {
      for (const value of before.values ?? []) {
        if (after.values?.some((entry) => entry.key === value.key)) continue
        report.removedValues.push({ field: after.label, value: value.label, count: count((entry) => entryValue(entry, before.key) === value.key), ...(before.key === 'status' ? { to: valueLabel(after, startStatus(kind, next)) } : {}) })
      }
    }
    // RCF-16: the title's values are only offered — renaming or removing one never changes an entry's title.
    if (before.type === 'adaptive' && !typeChangeable(before.key)) {
      // Adaptive values: the text is the value — a renamed value is renamed in the entries, a removed one emptied.
      const textOf = (entry: E) => foldKey(String(entryValue(entry, before.key) ?? ''))
      const put = (entry: E, value: string): E => before.key === 'tool' ? { ...entry, tool: value } : (() => {
        const values = { ...entry.values }
        if (value) values[before.key] = value; else delete values[before.key]
        const { values: _old, ...rest } = entry as E & { values?: EntryValues }
        return (Object.keys(values).length ? { ...rest, values } : rest) as E
      })()
      // M10-039: one pass from the values before the save — A→B and B→C turn A into B and B into C, never A into C.
      const changes = new Map<string, string>()
      for (const value of before.values ?? []) {
        const renamed = after.values?.find((entry) => entry.key === value.key)
        const key = foldKey(value.label)
        if (renamed && renamed.label === value.label) continue
        const used = count((entry) => textOf(entry) === key)
        if (renamed) report.renamedValues.push({ field: after.label, from: value.label, to: renamed.label, count: used })
        else report.removedValues.push({ field: after.label, value: value.label, count: used })
        if (used && !changes.has(key)) changes.set(key, renamed ? renamed.label : '')
      }
      if (changes.size) list = list.map((entry) => { const to = changes.get(textOf(entry)); return to === undefined ? entry : put(entry, to) })
    }
  }
  for (const field of next.fields) if (!fieldOf(current, field.key)) report.addedFields.push(field.label)
  const order = (setup: FieldSetup) => setup.fields.map((field) => field.key).filter((key) => fieldOf(current, key) && fieldOf(next, key)).join(',')
  report.moved = order(current) !== order(next)
  list = list.map((entry) => cleanEntry(entry, next, kind, withTool))
  report.requiredEmpty = requiredGaps(list, next)
  return { entries: list, report }
}
// The report in words: the confirmation's list, the commit message and the Changes entry (RCF-07).
export function reportLines(report: SetupReport, many: string): string[] {
  const entries = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? many.replace(/s$/, '') : many}`
  return [
    ...report.removedFields.map((field) => `Field “${field.label}” removed${field.count ? ` — its value is deleted from ${entries(field.count)}` : ' (no entry has a value)'}`),
    ...report.removedValues.map((value) => `Value “${value.value}” of “${value.field}” removed${value.count ? ` — ${value.to ? `${entries(value.count)} move to “${value.to}”` : `it is deleted from ${entries(value.count)}`}` : ' (no entry uses it)'}`),
    ...report.renamedFields.map((field) => `Field “${field.from}” renamed “${field.to}”`),
    ...report.renamedValues.map((value) => `Value “${value.from}” of “${value.field}” renamed “${value.to}”${value.count ? ` in ${entries(value.count)}` : ''}`),
    ...report.changedExamples.map((value) => `Examples of “${value.value}” of “${value.field}” changed`),
    ...report.addedFields.map((label) => `Field “${label}” added`),
    ...report.modes.map((entry) => `“${entry.field}” ${fieldModeLabel[entry.mode].toLowerCase()}`),
    ...(report.moved ? ['Order of the fields changed'] : []),
  ]
}
// RCF-07: the removals that delete data — the ones the confirmation is asked for.
export const deletesData = (report: SetupReport) => report.removedFields.some((field) => field.count > 0) || report.removedValues.some((value) => value.count > 0)

// ---- two saves meanwhile (RCF-10, GIT-17) ----
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
// The setups of two saves made from the same base: the one only one side changed; where both changed, field by field —
// a field (or the order) both changed differently refuses the later save with the reason, so no change is lost silently.
export function mergeSetups(base: FieldSetup | null, mine: FieldSetup | null, theirs: FieldSetup | null, many: string): FieldSetup | null {
  const fields = (setup: FieldSetup | null) => setup?.fields ?? null
  if (same(fields(mine), fields(base))) return theirs
  if (same(fields(theirs), fields(base)) || same(fields(mine), fields(theirs))) return mine
  if (!mine || !theirs) return mine ?? theirs
  const byKey = (setup: FieldSetup | null) => new Map((setup?.fields ?? []).map((field) => [field.key, field]))
  const b = byKey(base), m = byKey(mine), t = byKey(theirs)
  const keys = [...new Set([...t.keys(), ...m.keys(), ...b.keys()])]
  const conflicts: string[] = []
  const merged = new Map<string, FieldDef>()
  for (const key of keys) {
    const was = b.get(key), my = m.get(key), their = t.get(key)
    const changedMine = !same(my, was), changedTheirs = !same(their, was)
    const pick = changedMine && changedTheirs && !same(my, their) ? (conflicts.push((my ?? their ?? was)?.label ?? key), my) : changedMine ? my : their
    if (pick) merged.set(key, pick)
  }
  const order = (setup: FieldSetup | null) => (setup?.fields ?? []).map((field) => field.key)
  const ob = order(base), om = order(mine), ot = order(theirs)
  const sameOrder = (a: string[], b: string[]) => same(a.filter((key) => merged.has(key) && b.includes(key)), b.filter((key) => merged.has(key) && a.includes(key)))
  if (!sameOrder(om, ob) && !sameOrder(ot, ob) && !sameOrder(om, ot)) conflicts.push('the order of the fields')
  if (conflicts.length) throw new Error(`Not saved: ${theirs.changedBy ?? 'someone'} changed the fields of ${many} meanwhile (${conflicts.join(', ')}). Open Edit fields… again — it shows their change — and make yours again.`)
  const base2 = sameOrder(om, ob) ? ot : om
  const keysInOrder = [...base2.filter((key) => merged.has(key)), ...[...merged.keys()].filter((key) => !base2.includes(key))]
  const later = (mine.changedAt ?? '') >= (theirs.changedAt ?? '') ? mine : theirs
  return { fields: keysInOrder.map((key) => merged.get(key)!), ...(later.changedAt ? { changedAt: later.changedAt, changedBy: later.changedBy } : {}) }
}

// ---- the page (RCF-11, RCF-12) ----
// A dropdown field's filter options: a Fixed dropdown's values in their order; an Adaptive dropdown's and an Assigned
// To's values the entries use, by text; then "No value".
export const noValueKey = '\u0000none'
export function filterOptions(field: FieldDef, entries: readonly Entry[]): [string, string][] {
  const used = field.type === 'fixed' ? (field.values ?? []).map((value): [string, string] => [value.key, value.label])
    : [...new Map(entries.map((entry) => line(entryValue(entry, field.key))).filter(Boolean).map((text) => [foldKey(text), text])).entries()].sort((a, b) => a[1].toLowerCase().localeCompare(b[1].toLowerCase())).map(([key, text]): [string, string] => [key, text])
  return [...used, [noValueKey, 'No value']]
}
// Whether an entry passes a field's filter (nothing chosen = every entry).
export function passesFilter(field: FieldDef, entry: Entry, chosen: readonly string[]): boolean {
  if (!chosen.length) return true
  const value = entryValue(entry, field.key)
  if (!filled(value)) return chosen.includes(noValueKey)
  return chosen.includes(field.type === 'fixed' ? String(value) : foldKey(String(value)))
}
