import { compileFormula, formulaCell, formulaContext, formulaResultType, formulaToStored, localToday, maxFormulaLength, sameName, type Evaluated, type FormulaColumn, type FormulaContext, type FormulaRow, type LookupPages, type ResultType } from './onDemandFormula.ts'
import { cannotJoin, cannotMerge, mergeKeyed, type Merge } from './gitSaveQueue.ts'
import { textProblem } from './secretText.ts'

// QFC-01…QFC-18 Formula columns in the tables of the Azure DevOps views (Source data) and of the Release pages
// (Releases): one shared file, table-formulas.json, kept in the Git data repository, and the adapter that gives a
// table's columns and rows to the On-Demand formula engine (src/onDemandFormula.ts — ONE parser, one evaluation, QFC-02).
// This module is pure (no React, no DOM) so every rule is tested on its own (tests/table-formulas.test.mjs).
//   - The file keeps only formulas: { id, name, formula, description? } per table, a formula with its columns by id
//     ({System.DueDate}, {documents}, {formula:<id>}), never a computed value, a PAT, an email or a row (QFC-05, QFC-15).
//   - Read strictly (QFC-06), saved merged by column id (GIT-17, QFC-05); the formula is parsed, never run as code.

export const tableFormulasFile = 'table-formulas.json'
export const tableFormulasKind = 'table-formulas'
// QFC-14: a text result longer than Excel's cell limit is "—" with the reason, so chained [prev]&[prev] columns cannot grow without end.
export const maxResultText = 32767
export const maxTables = 100, maxColumns = 10, maxKey = 80, maxName = 60, maxDescription = 200
// QFC-21: 'team' — Team workload of Team Capacity (teamcapacity/team).
// QFC-22: 'records' — the table of Risks, Improvements and AI Initiatives (risks/records …).
export type FormulaTable = 'source' | 'releases' | 'team' | 'records'
export const formulaTableName: Record<FormulaTable, string> = { source: 'Source data', releases: 'Releases', team: 'Team workload', records: 'Records' }
export interface FormulaSetup { id: string; name: string; formula: string; description?: string }
export interface TableFormulasFile { schema: 1; kind: typeof tableFormulasKind; tables: Record<string, FormulaSetup[]> }
export type ReadTableFormulas = TableFormulasFile & { cut: string[] }
export const emptyTableFormulas = (): TableFormulasFile => ({ schema: 1, kind: tableFormulasKind, tables: {} })

// QFC-01: the key of a table — the view's id (never its display name) and the table.
export const keyPattern = /^[A-Za-z0-9_./:-]{1,80}$/
export const tableKey = (viewId: string, table: FormulaTable) => { const key = `${viewId}/${table}`; return viewId && keyPattern.test(key) ? key : '' }
// The Formula column's id in the engine and in the table (as the column "formula:<id>" of the layout, QFC-11).
export const engineId = (id: string) => `formula:${id}`
export const newFormulaId = () => `f${Math.random().toString(36).slice(2, 8)}`
const idPattern = /^[A-Za-z0-9_./:-]{1,80}$/

// ---- the file: strict reader, writer, merge (QFC-05, QFC-06) ----
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
// A formula as kept: text only (anything else is none), control characters read as spaces; longer than 1,000 characters is
// kept (cut at four times the limit) and refused when compiled (OND-151).
const formulaOfFile = (value: unknown) => typeof value === 'string' ? Array.from(value.slice(0, 4 * maxFormulaLength), (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? ' ' : char).join('').trim() : ''
function cleanColumns(list: unknown, cut: string[], key: string): FormulaSetup[] {
  const out: FormulaSetup[] = [], seen = new Set<string>()
  for (const raw of Array.isArray(list) ? list : []) {
    const entry = record(raw), id = typeof entry?.id === 'string' ? entry.id.trim() : '', name = clean(entry?.name, maxName)
    if (!entry || !idPattern.test(id) || seen.has(id) || !name) continue
    if (out.length >= maxColumns) { cut.push(`${key}: only the first ${maxColumns} Formula columns are kept`); break }
    const description = clean(entry.description, maxDescription), formula = formulaOfFile(entry.formula)
    // QFC-18: a column whose name, description or formula looks like a secret or is an e-mail address is dropped (as STT-06
    // drops it) and named without its text; the rest of the file is kept.
    if ([name, description, formula].some((text) => textProblem(text))) { cut.push(`${key}: a Formula column (${id}) was dropped — its name, description or formula holds an e-mail address or what looks like a PAT or token`); continue }
    seen.add(id)
    out.push({ id, name, formula, ...(description ? { description } : {}) })
  }
  return out
}
// The strict reader: anything that is not the file is refused as a whole with the reason (the Formula columns stay as they
// were); keys and ids are checked, tables and columns beyond the limits are cut and named in `cut`.
export function parseTableFormulas(source: string): ReadTableFormulas {
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw new Error(`${tableFormulasFile} is not valid JSON.`) }
  const input = record(raw)
  if (!input || input.schema !== 1 || input.kind !== tableFormulasKind || !record(input.tables)) throw new Error(`${tableFormulasFile} is not a table formulas file (schema 1, kind “${tableFormulasKind}”, tables).`)
  const cut: string[] = [], tables: Record<string, FormulaSetup[]> = {}
  for (const key of Object.keys(input.tables as object).sort()) {
    // a key is a view id and a table ("view/table"): a bare name such as __proto__ is never one (QFC-06)
    if (!keyPattern.test(key) || !key.includes('/')) continue
    if (Object.keys(tables).length >= maxTables) { cut.push(`only the first ${maxTables} tables are kept`); break }
    const columns = cleanColumns(record((input.tables as Record<string, unknown>)[key])?.columns, cut, key)
    if (columns.length) tables[key] = columns
  }
  return { schema: 1, kind: tableFormulasKind, tables, cut }
}
// One stable field order, the tables by key: an unchanged setup gives the same text, so it is not written again (QFC-05).
export function serializeTableFormulas(file: TableFormulasFile): string {
  const tables = Object.fromEntries(Object.keys(file.tables).sort().filter((key) => file.tables[key].length).map((key) => [key, { columns: file.tables[key].slice(0, maxColumns).map((column) => ({ id: column.id, name: column.name, formula: column.formula, ...(column.description ? { description: column.description } : {}) })) }]))
  return `${JSON.stringify({ schema: 1, kind: tableFormulasKind, tables }, null, 2)}\n`
}
export const withTable = (file: TableFormulasFile, key: string, columns: FormulaSetup[]): TableFormulasFile => ({ ...file, tables: { ...file.tables, [key]: columns } })

// GIT-17, QFC-05: two people's saves are merged by column id inside each table — both are kept; a column of the same id
// changed by both: the later save wins; the order is the later save's, the other's new columns after it. A merge that is
// not a valid file is refused (GIT-73).
const safeParse = (text: string | null): TableFormulasFile | null => { if (!text) return null; try { return parseTableFormulas(text) } catch { return null } }
export const mergeTableFormulasText: Merge = (baseText, mineText, theirsText, mineLater) => {
  const base = safeParse(baseText), mine = safeParse(mineText), theirs = safeParse(theirsText)
  if (!mine || !theirs) return cannotMerge(mineText, theirsText)
  const flat = (file: TableFormulasFile | null) => file ? Object.fromEntries(Object.entries(file.tables).flatMap(([key, columns]) => columns.map((column) => [`${key}\u0000${column.id}`, column] as const))) : null
  const merged = mergeKeyed(flat(base), flat(mine)!, flat(theirs)!, mineLater)
  const order = (file: TableFormulasFile, key: string) => (file.tables[key] ?? []).map((column) => column.id)
  const tables: Record<string, FormulaSetup[]> = {}
  for (const key of new Set([...Object.keys(mine.tables), ...Object.keys(theirs.tables)])) {
    const ids = [...new Set(mineLater ? [...order(mine, key), ...order(theirs, key)] : [...order(theirs, key), ...order(mine, key)])]
    const columns = ids.flatMap((id) => merged[`${key}\u0000${id}`] ?? [])
    // GIT-72: over the limit together: refused, never one of the columns dropped.
    if (columns.length > maxColumns) cannotJoin(new Error(`A table has at most ${maxColumns} Formula columns; together there are ${columns.length}.`))
    if (columns.length) tables[key] = columns
  }
  try { return serializeTableFormulas({ schema: 1, kind: tableFormulasKind, tables }) } catch (failure) { return cannotJoin(failure) }
}

// ---- the table's columns for the engine (QFC-07, QFC-08) ----
// A column of a table as the engine sees it: the cell's raw value per row (the type is inferred from the values the table holds).
// type: a fixed type (the Releases table, QFC-08) instead of the one inferred from the values. declared: what Azure DevOps
// says the field holds, used while the column has no value (QFC-07).
export interface RawColumn<T> { id: string; name: string; value: (row: T) => unknown; text?: (value: unknown) => string; type?: 'number' | 'date' | 'text'; declared?: 'number' | 'date' }
const isoDate = /^\d{4}-\d{2}-\d{2}(?:T.*)?$/
const filled = (value: unknown) => value != null && value !== ''
// QFC-07: Number when every filled value is a number; Date when every filled value is an ISO date or date-time; Text
// for everything else. A column that is empty in every row has the type Azure DevOps declares, else Text.
export function inferType(values: Iterable<unknown>, declared?: 'number' | 'date'): 'number' | 'date' | 'text' {
  let kind: 'number' | 'date' | 'text' | '' = ''
  for (const value of values) {
    if (!filled(value)) continue
    const now = typeof value === 'number' && Number.isFinite(value) ? 'number' : typeof value === 'string' && isoDate.test(value) && Number.isFinite(Date.parse(value.slice(0, 10))) ? 'date' : 'text'
    if (now === 'text' || (kind && kind !== now)) return 'text'
    kind = now
  }
  return kind || declared || 'text'
}
// The calendar date as the table shows it: a plain date as it is, a date-time as the viewer's local date.
export const calendarDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : Number.isFinite(Date.parse(value)) ? localToday(new Date(value)) : value.slice(0, 10)

export interface FormulaTableModel<T> {
  columns: FormulaColumn[]
  base: FormulaColumn[]
  context: FormulaContext
  // Why a Formula column cannot be computed ('' when it can), by its setup id.
  problems: Map<string, string>
  valueOf: (row: T, id: string) => Evaluated
  resultType: (id: string) => ResultType | null
  // The first rows' values as the formula editor previews them.
  rowOf: (row: T) => FormulaRow
}
const noSetups: FormulaSetup[] = []
// QFC-14: one FormulaRow per row (built once), the formulas compiled once, each cell evaluated once (memo of the context).
export function formulaTable<T extends object>(raw: RawColumn<T>[], rows: T[], setups: FormulaSetup[] = noSetups, today = localToday(), lookups?: LookupPages): FormulaTableModel<T> {
  const types = raw.map((column) => column.type ?? inferType((function* () { for (const row of rows) yield column.value(row) })(), column.declared))
  const base: FormulaColumn[] = raw.map((column, index) => ({ id: column.id, name: column.name, type: types[index] }))
  const cache = new WeakMap<T, FormulaRow>()
  const rowOf = (row: T): FormulaRow => {
    let made = cache.get(row)
    if (!made) {
      const cells: FormulaRow['cells'] = {}
      raw.forEach((column, index) => {
        const value = column.value(row)
        if (!filled(value)) return
        cells[column.id] = types[index] === 'number' ? String(value) : types[index] === 'date' ? calendarDate(String(value)) : column.text ? column.text(value) : String(value)
      })
      made = { cells }; cache.set(row, made)
    }
    return made
  }
  const columns = engineColumns(base, setups)
  const context = { ...formulaContext(columns, today, lookups), maxText: maxResultText }
  const problems = setupProblems(base, setups, columns, true, lookups)
  const clashes = new Set(setups.filter((_, index) => nameClash(base, setups, index)).map((setup) => setup.id))
  const byId = new Map(setups.map((setup) => [setup.id, columns.find((column) => column.id === engineId(setup.id))!]))
  return {
    columns, base, context, problems, rowOf,
    // A name clash is answered here; every other problem by the engine itself (the same message as On-Demand).
    valueOf: (row, id) => { const column = byId.get(id); return !column || clashes.has(id) ? { error: problems.get(id) || 'the column is not on this table' } : formulaCell(column, rowOf(row), context) },
    resultType: (id) => { const column = byId.get(id); return column && !problems.has(id) ? formulaResultType(column, context) : null },
  }
}
// The engine's columns: the table's own, then the Formula columns by "formula:<id>" (their formula as kept: columns by id).
export const engineColumns = (base: FormulaColumn[], setups: FormulaSetup[]): FormulaColumn[] => [...base, ...setups.map((setup): FormulaColumn => ({ id: engineId(setup.id), name: setup.name.trim().replace(/\s+/g, ' '), type: 'formula', formula: setup.formula }))]

// ---- checks (QFC-09, QFC-06) ----
// Why a Formula column cannot be computed — a name that is also a column of the table (or another Formula column's), a
// formula that is not valid (syntax, unknown column, wrong types, a cycle); '' when it can. Name clashes are checked
// here because the engine would silently take the first column of that name.
// later: the table is already shown with the setup (the query gained the name afterwards, QFC-09's wording); not later: a save.
function nameClash(base: FormulaColumn[], setups: FormulaSetup[], index: number, later = false): string {
  const setup = setups[index]
  if (base.some((column) => sameName(column.name, setup.name))) return later ? `“${setup.name}” is now also a column of the query — rename the formula column.` : `“${setup.name}” is also a column of the table — rename the formula column.`
  if (setups.slice(0, index).some((other) => sameName(other.name, setup.name))) return `“${setup.name}” is also the name of another Formula column — rename one of them.`
  return ''
}
function setupProblems(base: FormulaColumn[], setups: FormulaSetup[], columns: FormulaColumn[], later = false, lookups?: LookupPages): Map<string, string> {
  const problems = new Map<string, string>()
  setups.forEach((setup, index) => {
    const clash = nameClash(base, setups, index, later)
    if (clash) { problems.set(setup.id, clash); return }
    const compiled = compileFormula(setup.formula, columns, columns[base.length + index].id, lookups)
    if (!compiled.ok) problems.set(setup.id, compiled.error)
  })
  return problems
}
// QFC-18: why a column's name, description or formula cannot be kept ('' when it can) — an e-mail address or what looks like a
// PAT or token (the check of STT-06); the text itself is never in the message, the name only when it is not the offender.
export function secretProblem(setup: FormulaSetup): string {
  const parts: [string, string][] = [['name', setup.name], ['description', setup.description ?? ''], ['formula', setup.formula]]
  const found = parts.find(([, text]) => textProblem(text))
  return found ? `${found[0] === 'name' ? 'A Formula column' : `“${setup.name.trim().replace(/\s+/g, ' ')}”`}: its ${found[0]} ${textProblem(found[1])}. Never put an e-mail address, a PAT or a token in a Formula column.` : ''
}
// QFC-09: the first reason a set of Formula columns cannot be saved, '' when it can: a name that is empty, longer than 60
// characters or a clash; a description longer than 200; more than 10 columns; a formula that is not valid.
export function setupError(base: FormulaColumn[], setups: FormulaSetup[], lookups?: LookupPages): string {
  if (setups.length > maxColumns) return `A table has at most ${maxColumns} Formula columns.`
  const columns = engineColumns(base, setups), problems = setupProblems(base, setups, columns, false, lookups)
  for (const setup of setups) {
    const name = setup.name.trim().replace(/\s+/g, ' ')
    if (!name) return 'Every Formula column needs a name.'
    if (name.length > maxName) return `“${name.slice(0, 20)}…”: a name is at most ${maxName} characters.`
    if ((setup.description ?? '').length > maxDescription) return `“${name}”: a description is at most ${maxDescription} characters.`
    const secret = secretProblem(setup)
    if (secret) return secret
    if (!setup.formula.trim()) return `“${name}” has no formula.`
    if (setup.formula.length > maxFormulaLength) return `“${name}”: the formula is longer than ${maxFormulaLength} characters.`
    const problem = problems.get(setup.id)
    if (problem) return `“${name}”: ${problem}`
  }
  return ''
}
// QFC-09: removing a Formula column that another one uses is refused naming it ('' when it can go).
export function removalProblem(base: FormulaColumn[], setups: FormulaSetup[], id: string): string {
  const gone = setups.find((setup) => setup.id === id)
  if (!gone) return ''
  const columns = engineColumns(base, setups)
  const users = setups.filter((setup) => setup.id !== id && formulaToStored(setup.formula, columns).includes(`{${engineId(id)}}`))
  return users.length ? `“${gone.name}” is used by ${users.map((setup) => `“${setup.name}”`).join(', ')}: change that formula first.` : ''
}
