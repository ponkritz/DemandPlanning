import type { OnDemandType, OnDemandValue } from './onDemand.ts'
import { formatInteger } from './format.ts'

// OND-145…OND-152 The Formula column of an On-Demand table: a value computed per row from other columns of the same
// row, typed Excel-style by those who set up the table's columns. This module is pure (no React, no DOM, nothing of the
// app imported at run time) so every rule is tested on its own (tests/on-demand-formula.test.mjs).
//   - Read by our own tokenizer and recursive-descent parser into a small tree, never by eval or new Function (SM-622).
//   - Operations: + − * / (also −, ×, ÷), unary minus, brackets on numbers (Number and Currency columns, number
//     literals); [Date A] - [Date B] = the days between, [Date] + n / - n = a date n days later / earlier, TODAY();
//     IF(condition, then, else), = <> < <= > >=, AND(…), OR(…), NOT(x); text joined with & and "text in quotes".
//   - Date functions (OND-152): EDATE, EOMONTH, YEAR, MONTH, DAY, DATE, DATEDIF — a fixed list in this parser, whole-month
//     arithmetic in UTC (the day is kept or cut to the month's last), decimals cut towards zero, as Excel does.
//   - XLOOKUP / VLOOKUP (QFC-19): a value from an On-Demand page, where the caller gives the pages (LookupPages): On-Demand
//     tables (OND-201), the Source data and Releases tables; the page and its columns are named as text in quotes.
//   - Column references: [Column name] while edited (any case), {column id} in the page file, so renaming a column keeps
//     the formula working (formulaToStored / formulaFromStored).
//   - Every formula is checked when it is saved (compileFormula: syntax, unknown column, wrong types, a cycle between
//     formula columns) and refused with a plain reason; a row whose inputs are empty or not valid gives "—" with why.

export const maxFormulaLength = 500, maxFormulaDepth = 30
export type FormulaType = 'number' | 'date' | 'text' | 'bool'
export type ResultType = Exclude<FormulaType, 'bool'>
// QFC-19: the On-Demand pages a formula can look in (src/formulaLookups.ts). A row gives a column's values as text, one per
// value of a Multi-select. ready: the pages are read (before that a page not found is said to be not loaded yet).
export interface LookupPage { name: string; columns: { id: string; name: string; type: OnDemandType }[]; rows: ((columnId: string) => string[])[] }
export interface LookupPages { ready: boolean; pages: LookupPage[] }
// The columns a formula sees: their id, name, type, and for a Formula column its formula as stored (ids).
export interface FormulaColumn { id: string; name: string; type: OnDemandType; formula?: string; currency?: string }
export interface FormulaRow { cells: Record<string, OnDemandValue | undefined> }

type Op = '+' | '-' | '*' | '/' | '&' | '=' | '<>' | '<' | '<=' | '>' | '>='
type Token =
  | { t: 'num'; v: number; at: number; end: number }
  | { t: 'str'; v: string; at: number; end: number }
  | { t: 'name'; v: string; at: number; end: number } // [Column name]
  | { t: 'id'; v: string; at: number; end: number } // {column id}
  | { t: 'word'; v: string; at: number; end: number } // a function's name
  | { t: 'op'; v: Op; at: number; end: number }
  | { t: '('; at: number; end: number } | { t: ')'; at: number; end: number } | { t: ','; at: number; end: number }
  | { t: 'eof'; at: number; end: number }

export type FormulaNode = { at: number; end: number } & (
  | { k: 'num'; v: number }
  | { k: 'str'; v: string }
  | { k: 'ref'; id: string }
  | { k: 'today' }
  | { k: 'neg'; a: FormulaNode }
  | { k: 'bin'; op: '+' | '-' | '*' | '/'; a: FormulaNode; b: FormulaNode }
  | { k: 'cat'; a: FormulaNode; b: FormulaNode }
  | { k: 'cmp'; op: '=' | '<>' | '<' | '<=' | '>' | '>='; a: FormulaNode; b: FormulaNode }
  | { k: 'if'; c: FormulaNode; t: FormulaNode; e: FormulaNode }
  | { k: 'and' | 'or'; args: FormulaNode[] }
  | { k: 'not'; a: FormulaNode }
  | { k: 'fn'; name: DateFunction; args: FormulaNode[] }
  | { k: 'flag'; v: boolean }
  | { k: 'look'; name: LookupFunction; args: FormulaNode[] })

type LookupFunction = 'XLOOKUP' | 'VLOOKUP'
const lookupSyntax: Record<LookupFunction, string> = {
  XLOOKUP: 'XLOOKUP(value, "Page", "Column to search", "Column to give", "text when not found") — the last part is optional',
  VLOOKUP: 'VLOOKUP(value, "Page", "Column to give" or its number, FALSE) — it searches the page’s first column; the last part is optional',
}
const isLookupFunction = (name: string): name is LookupFunction => Object.hasOwn(lookupSyntax, name)

type DateFunction = 'EDATE' | 'EOMONTH' | 'YEAR' | 'MONTH' | 'DAY' | 'DATE' | 'DATEDIF'
// The date functions: the parts each takes (the kinds, in order) and what it gives, for the syntax message.
const dateFunctions: Record<DateFunction, { parts: FormulaType[]; gives: FormulaType; syntax: string }> = {
  EDATE: { parts: ['date', 'number'], gives: 'date', syntax: 'EDATE(date, months)' },
  EOMONTH: { parts: ['date', 'number'], gives: 'date', syntax: 'EOMONTH(date, months)' },
  YEAR: { parts: ['date'], gives: 'number', syntax: 'YEAR(date)' },
  MONTH: { parts: ['date'], gives: 'number', syntax: 'MONTH(date)' },
  DAY: { parts: ['date'], gives: 'number', syntax: 'DAY(date)' },
  DATE: { parts: ['number', 'number', 'number'], gives: 'date', syntax: 'DATE(year, month, day)' },
  DATEDIF: { parts: ['date', 'date', 'text'], gives: 'number', syntax: 'DATEDIF(start, end, "M")' },
}
const isDateFunction = (name: string): name is DateFunction => Object.hasOwn(dateFunctions, name)
export class FormulaError extends Error {}
const fail = (message: string): never => { throw new FormulaError(message) }
const functions = ['IF', 'AND', 'OR', 'NOT', 'TODAY', ...Object.keys(dateFunctions), ...Object.keys(lookupSyntax)]

// ---- tokenizer ----
// Positions are of the text as typed (a leading "=" kept), so a part of the formula can be quoted in a message.
export function tokenize(text: string): Token[] {
  if (text.length > maxFormulaLength) fail(`The formula is longer than ${maxFormulaLength} characters.`)
  const tokens: Token[] = []
  let at = 0
  const lead = /^\s*=/.exec(text)
  if (lead) at = lead[0].length
  while (at < text.length) {
    const c = text[at]
    if (/\s/.test(c)) { at++; continue }
    const start = at
    if (c === '[') {
      // ]] inside the brackets is a ] of the name.
      let name = '', i = at + 1
      for (;;) {
        if (i >= text.length) fail('A [ has no closing ].')
        if (text[i] === ']') { if (text[i + 1] === ']') { name += ']'; i += 2; continue } break }
        name += text[i]; i++
      }
      tokens.push({ t: 'name', v: name.trim().replace(/\s+/g, ' '), at: start, end: i + 1 }); at = i + 1; continue
    }
    if (c === '{') {
      const end = text.indexOf('}', at)
      if (end < 0) fail('A { has no closing }.')
      tokens.push({ t: 'id', v: text.slice(at + 1, end).trim(), at: start, end: end + 1 }); at = end + 1; continue
    }
    if (c === '"') {
      // "" inside the quotes is one ", as in Excel.
      let value = '', i = at + 1
      for (;;) {
        if (i >= text.length) fail('A text in quotes has no closing ".')
        if (text[i] === '"') { if (text[i + 1] === '"') { value += '"'; i += 2; continue } break }
        value += text[i]; i++
      }
      tokens.push({ t: 'str', v: value, at: start, end: i + 1 }); at = i + 1; continue
    }
    const num = /^(\d+(\.\d+)?|\.\d+)/.exec(text.slice(at))
    if (num) { tokens.push({ t: 'num', v: Number(num[0]), at: start, end: at + num[0].length }); at += num[0].length; continue }
    const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(at))
    if (word) { tokens.push({ t: 'word', v: word[0].toUpperCase(), at: start, end: at + word[0].length }); at += word[0].length; continue }
    const two = text.slice(at, at + 2)
    if (two === '<>' || two === '<=' || two === '>=') { tokens.push({ t: 'op', v: two, at: start, end: at + 2 }); at += 2; continue }
    if (two === '!=') fail('Write <> for “is not equal to”.')
    if (two === '==') fail('Write a single = for “is equal to”.')
    const single: Record<string, Op> = { '+': '+', '-': '-', '−': '-', '–': '-', '*': '*', '×': '*', '/': '/', '÷': '/', '&': '&', '=': '=', '<': '<', '>': '>' }
    if (single[c]) { tokens.push({ t: 'op', v: single[c], at: start, end: at + 1 }); at++; continue }
    if (c === '(' || c === ')' || c === ',') { tokens.push({ t: c, at: start, end: at + 1 }); at++; continue }
    if (c === ';') { tokens.push({ t: ',', at: start, end: at + 1 }); at++; continue }
    fail(`“${c}” cannot be used in a formula (character ${at + 1}).`)
  }
  tokens.push({ t: 'eof', at: text.length, end: text.length })
  return tokens
}

// ---- parser (recursive descent) ----
// compare := concat [(= <> < <= > >=) concat]  — one comparison at a time
// concat  := sum (& sum)*
// sum     := product ((+ | -) product)*
// product := unary ((* | /) unary)*
// unary   := (- | +) unary | primary
// primary := number | "text" | [Column] | {id} | FUNCTION( args ) | ( compare )
export function parseFormula(text: string): FormulaNode {
  const tokens = tokenize(text)
  if (tokens.length === 1) fail('Type a formula, e.g. [Cost] * [Quantity].')
  let pos = 0, depth = 0
  const peek = () => tokens[pos]
  const next = () => tokens[pos++]
  const shown = (token: Token) => token.t === 'eof' ? 'the end' : `“${text.slice(token.at, token.end)}”`
  const deeper = () => { if (++depth > maxFormulaDepth) fail(`The formula nests more than ${maxFormulaDepth} levels deep.`) }
  const isOp = (token: Token, ...ops: Op[]): token is Extract<Token, { t: 'op' }> => token.t === 'op' && ops.includes(token.v)
  function compare(): FormulaNode {
    deeper()
    const a = concat()
    let node = a
    const token = peek()
    if (isOp(token, '=', '<>', '<', '<=', '>', '>=')) {
      next()
      const b = concat()
      node = { k: 'cmp', op: token.v as '=', a, b, at: a.at, end: b.end }
      if (isOp(peek(), '=', '<>', '<', '<=', '>', '>=')) fail('Compare two values at a time: combine comparisons with AND(…) or OR(…).')
    }
    depth--
    return node
  }
  function concat(): FormulaNode {
    let node = sum()
    while (isOp(peek(), '&')) { next(); const b = sum(); node = { k: 'cat', a: node, b, at: node.at, end: b.end } }
    return node
  }
  function sum(): FormulaNode {
    let node = product()
    for (let token = peek(); isOp(token, '+', '-'); token = peek()) { next(); const b = product(); node = { k: 'bin', op: token.v as '+', a: node, b, at: node.at, end: b.end } }
    return node
  }
  function product(): FormulaNode {
    let node = unary()
    for (let token = peek(); isOp(token, '*', '/'); token = peek()) { next(); const b = unary(); node = { k: 'bin', op: token.v as '*', a: node, b, at: node.at, end: b.end } }
    return node
  }
  function unary(): FormulaNode {
    const token = peek()
    if (isOp(token, '-', '+')) {
      next(); deeper()
      const a = unary()
      depth--
      return token.v === '-' ? { k: 'neg', a, at: token.at, end: a.end } : a
    }
    return primary()
  }
  function primary(): FormulaNode {
    const token = next()
    if (token.t === 'num') return { k: 'num', v: token.v, at: token.at, end: token.end }
    if (token.t === 'str') return { k: 'str', v: token.v, at: token.at, end: token.end }
    if (token.t === 'name') { if (!token.v) fail('[ ] holds no column name.'); return { k: 'ref', id: `name:${token.v}`, at: token.at, end: token.end } }
    if (token.t === 'id') return { k: 'ref', id: `id:${token.v}`, at: token.at, end: token.end }
    if (token.t === '(') {
      const inner = compare()
      const close = next()
      if (close.t !== ')') fail(close.t === 'eof' ? 'A ( has no closing ).' : `Expected ) before ${shown(close)}.`)
      return { ...inner, at: token.at, end: close.end }
    }
    if (token.t === 'word') {
      if ((token.v === 'TRUE' || token.v === 'FALSE') && peek().t !== '(') return { k: 'flag', v: token.v === 'TRUE', at: token.at, end: token.end }
      if (!functions.includes(token.v)) fail(`${token.v} is not a function a formula knows: use IF, AND, OR, NOT, TODAY, EDATE, EOMONTH, YEAR, MONTH, DAY, DATE or DATEDIF — and a column in [brackets].`)
      const open = next()
      if (open.t !== '(') fail(`${token.v} needs its parts in brackets, e.g. ${token.v === 'TODAY' ? 'TODAY()' : `${token.v}(…)`}.`)
      deeper()
      const args: FormulaNode[] = []
      if (peek().t !== ')') {
        for (;;) {
          args.push(compare())
          const sep = next()
          if (sep.t === ')') break
          if (sep.t !== ',') fail(sep.t === 'eof' ? `${token.v}( has no closing ).` : `Expected , or ) in ${token.v}(…) before ${shown(sep)}.`)
        }
      } else next()
      depth--
      const end = tokens[pos - 1].end, at = token.at
      if (token.v === 'TODAY') { if (args.length) fail('TODAY() takes nothing between its brackets.'); return { k: 'today', at, end } }
      if (token.v === 'IF') { if (args.length !== 3) fail('IF needs 3 parts: IF(condition, value if true, value if false).'); return { k: 'if', c: args[0], t: args[1], e: args[2], at, end } }
      if (token.v === 'NOT') { if (args.length !== 1) fail('NOT needs 1 condition: NOT(condition).'); return { k: 'not', a: args[0], at, end } }
      if (isLookupFunction(token.v)) {
        const most = token.v === 'XLOOKUP' ? 5 : 4
        if (args.length < most - 1 || args.length > most) fail(`${token.v} needs ${most - 1} or ${most} parts: ${lookupSyntax[token.v]}.`)
        return { k: 'look', name: token.v, args, at, end }
      }
      if (isDateFunction(token.v)) {
        const info = dateFunctions[token.v]
        if (args.length !== info.parts.length) fail(`${token.v} needs ${info.parts.length} ${info.parts.length === 1 ? 'part' : 'parts'}: ${info.syntax}.`)
        return { k: 'fn', name: token.v, args, at, end }
      }
      if (!args.length) fail(`${token.v} needs at least 1 condition, e.g. ${token.v}([Cost] > 100, [Status] = "Open").`)
      return { k: token.v === 'AND' ? 'and' : 'or', args, at, end }
    }
    if (token.t === ')') fail('A ) has no opening (.')
    if (token.t === 'eof') fail(`Something is missing at the end of the formula.`)
    return fail(`Something is missing before ${shown(token)}.`)
  }
  const tree = compare()
  const rest = peek()
  if (rest.t !== 'eof') fail(rest.t === ')' ? 'A ) has no opening (.' : `Expected an operator before ${shown(rest)}.`)
  return tree
}

// ---- column references ----
export const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()
// A column's name as written in a formula: [Name], a ] in it doubled.
export const columnRef = (name: string) => `[${name.replace(/]/g, ']]')}]`
const lookup = (ref: string, columns: FormulaColumn[]) => ref.startsWith('id:') ? columns.find((column) => column.id === ref.slice(3)) : columns.find((column) => sameName(column.name, ref.slice(5)))
const refText = (ref: string) => ref.startsWith('id:') ? '(a removed column)' : columnRef(ref.slice(5))
// The text with each reference rewritten (the rest kept as typed); unknown references are left as they are.
function rewrite(text: string, replace: (token: Extract<Token, { t: 'name' | 'id' }>) => string | null): string {
  let tokens: Token[]
  try { tokens = tokenize(text) } catch { return text }
  let out = '', from = 0
  for (const token of tokens) {
    if (token.t !== 'name' && token.t !== 'id') continue
    const value = replace(token)
    if (value == null) continue
    out += text.slice(from, token.at) + value; from = token.end
  }
  return (out + text.slice(from)).trim()
}
// The formula as kept in the page file: every [Column name] as {column id} (a name not found is kept as typed — the
// formula is refused before it is saved).
export const formulaToStored = (text: string, columns: FormulaColumn[]) => rewrite(text, (token) => { const column = lookup(token.t === 'name' ? `name:${token.v}` : `id:${token.v}`, columns); return column ? `{${column.id}}` : null })
// The formula as shown in the editor: every {column id} as [Column name] ([?id] for a column that is no longer there,
// which then reads as an unknown column).
export const formulaFromStored = (text: string, columns: FormulaColumn[]) => rewrite(text, (token) => { if (token.t !== 'id') return null; const column = columns.find((entry) => entry.id === token.v); return column ? columnRef(column.name) : columnRef(`?${token.v}`) })
// The ids of the columns a formula uses (stored or typed form), in order, each once.
export function formulaRefs(text: string, columns: FormulaColumn[]): string[] {
  let tokens: Token[]
  try { tokens = tokenize(text) } catch { return [] }
  return [...new Set(tokens.flatMap((token) => token.t === 'name' || token.t === 'id' ? [lookup(token.t === 'name' ? `name:${token.v}` : `id:${token.v}`, columns)?.id ?? ''] : []).filter(Boolean))]
}

// ---- types ----
const kindOfColumn = (type: OnDemandType): FormulaType => type === 'number' || type === 'currency' ? 'number' : type === 'date' ? 'date' : 'text'
const kindWord: Record<FormulaType, string> = { number: 'a number', date: 'a date', text: 'text', bool: 'a condition (true / false)' }
export const resultTypeLabel: Record<ResultType, string> = { number: 'Number', date: 'Date', text: 'Text' }
export type Compiled = { ok: true; ast: FormulaNode; refs: string[]; type: ResultType } | { ok: false; error: string }

// ---- lookups (QFC-19) ----
// The page and columns a lookup names, found by name (any case and spaces); a name that fits none or two is refused with
// what there is. A Formula column of the page is not looked up, so no page is computed for another one's table.
type LookupColumn = LookupPage['columns'][number]
const quoted = (names: string[]) => names.slice(0, 12).map((name) => `“${name}”`).join(', ') + (names.length > 12 ? ', …' : '')
function lookupTarget(node: Extract<FormulaNode, { k: 'look' }>, lookups: LookupPages | undefined): { page: LookupPage; search: LookupColumn; give: LookupColumn } {
  if (!lookups) return fail(`${node.name} cannot look in an On-Demand page here.`)
  const literal = (arg: FormulaNode, what: string) => arg.k === 'str' && arg.v.trim() ? arg.v : fail(`${what} of ${node.name} is written in double quotes: ${lookupSyntax[node.name]}.`)
  const pageName = literal(node.args[1], 'The page'), found = lookups.pages.filter((page) => sameName(page.name, pageName))
  if (!found.length) return fail(lookups.ready ? `“${pageName}” is not an On-Demand page. ${lookups.pages.length ? `The pages are ${quoted(lookups.pages.map((page) => page.name))}.` : 'There is no On-Demand page.'}` : `The On-Demand page “${pageName}” is not loaded yet.`)
  if (found.length > 1) return fail(`Two On-Demand pages are named “${pageName}”: rename one of them.`)
  const page = found[0]
  const checked = (column: LookupColumn | undefined) => !column ? fail(`“${page.name}” has no columns.`) : column.type === 'formula' ? fail(`“${column.name}” of “${page.name}” is a Formula column: a lookup reads typed columns only.`) : column
  const named = (name: string) => {
    const hits = page.columns.filter((column) => sameName(column.name, name))
    if (!hits.length) return fail(`“${name}” is not a column of “${page.name}”. Its columns are ${quoted(page.columns.map((column) => column.name))}.`)
    return hits.length > 1 ? fail(`“${page.name}” has two columns named “${name}”: rename one of them.`) : checked(hits[0])
  }
  if (node.name === 'XLOOKUP') return { page, search: named(literal(node.args[2], 'The column to search')), give: named(literal(node.args[3], 'The column to give')) }
  const give = node.args[2], last = node.args[3]
  if (last && !(last.k === 'flag' && !last.v) && !(last.k === 'num' && last.v === 0)) fail('VLOOKUP always looks for the exact value: end it with FALSE, or leave the last part out.')
  if (give.k !== 'num') return { page, search: checked(page.columns[0]), give: named(literal(give, 'The column to give')) }
  if (!Number.isInteger(give.v) || give.v < 1 || give.v > page.columns.length) fail(`“${page.name}” has ${page.columns.length} columns: column ${give.v} is not one of them.`)
  return { page, search: checked(page.columns[0]), give: checked(page.columns[give.v - 1]) }
}
// Values are compared as text, ignoring case and extra spaces.
const lookupKey = (text: string) => text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
// Each searched column is indexed once per page as read; the first row with a value wins, as in Excel.
const lookupIndexes = new WeakMap<LookupPage, Map<string, Map<string, LookupPage['rows'][number]>>>()
function lookupIndex(page: LookupPage, columnId: string) {
  let indexes = lookupIndexes.get(page)
  if (!indexes) { indexes = new Map(); lookupIndexes.set(page, indexes) }
  let index = indexes.get(columnId)
  if (!index) {
    index = new Map()
    for (const row of page.rows) { const values = row(columnId); for (const value of [...values, values.join(', ')]) { const key = lookupKey(value); if (key && !index.has(key)) index.set(key, row) } }
    indexes.set(columnId, index)
  }
  return index
}

// Checks a formula against the columns of the table: its syntax, that every column exists, the types of every part and
// that no formula column uses itself, directly or through other formula columns. self: the id of the formula's own
// column (its formula, in `columns`, is ignored in favour of `text`).
export function compileFormula(text: string, columns: FormulaColumn[], self?: string, lookups?: LookupPages): Compiled {
  try {
    const ast = parseFormula(text)
    const refs: string[] = []
    // The type of each formula column already checked: without it the time multiplies with every level of columns (PT-22).
    const known = new Map<string, FormulaType>()
    const nameOf = (id: string) => columns.find((entry) => entry.id === id)?.name ?? id
    // path: the formula columns being checked, the outermost first (this one's own column when known).
    const typeOfColumn = (column: FormulaColumn, path: string[]): FormulaType => {
      if (column.type !== 'formula') return kindOfColumn(column.type)
      const checked = known.get(column.id)
      if (checked) return checked
      if (path.includes(column.id)) {
        const loop = path.slice(path.indexOf(column.id))
        return fail(loop.length === 1 ? (path.length === 1 ? 'A formula cannot use its own column.' : `The formula of “${column.name}” uses its own column.`) : `The formula columns ${loop.map((id) => `“${nameOf(id)}”`).join(' and ')} use each other (a cycle): a formula cannot use itself, directly or through another formula column.`)
      }
      try { const type = check(parseFormula(column.formula ?? ''), [...path, column.id], column.formula ?? '', false); known.set(column.id, type); return type } catch (failure) {
        if (failure instanceof FormulaError && !/use each other|its own column|is not valid:/.test(failure.message)) fail(`The formula of “${column.name}” is not valid: ${failure.message}`)
        throw failure
      }
    }
    const check = (node: FormulaNode, path: string[], source: string, top: boolean): FormulaType => {
      const part = (n: FormulaNode) => `“${source.slice(n.at, n.end).trim()}”`
      const want = (n: FormulaNode, type: FormulaType, why: string) => { const got = check(n, path, source, top); if (got !== type) fail(`${why}: ${part(n)} is ${kindWord[got]}.`); return got }
      switch (node.k) {
        case 'num': return 'number'
        case 'str': return 'text'
        case 'today': return 'date'
        case 'ref': {
          const column = lookup(node.id, columns)
          if (!column) return fail(node.id.startsWith('id:') ? 'The formula uses a column that is no longer on the page (removed).' : `${refText(node.id)} is not a column of this table.`)
          if (top && !refs.includes(column.id)) refs.push(column.id)
          return typeOfColumn(column, path)
        }
        case 'neg': want(node.a, 'number', 'A minus sign goes before a number'); return 'number'
        case 'bin': {
          const a = check(node.a, path, source, top), b = check(node.b, path, source, top)
          if (node.op === '*' || node.op === '/') {
            if (a !== 'number') fail(`${node.op === '*' ? '× (multiply)' : '÷ (divide)'} works on numbers only: ${part(node.a)} is ${kindWord[a]}.`)
            if (b !== 'number') fail(`${node.op === '*' ? '× (multiply)' : '÷ (divide)'} works on numbers only: ${part(node.b)} is ${kindWord[b]}.`)
            return 'number'
          }
          if (node.op === '+') {
            if (a === 'number' && b === 'number') return 'number'
            if ((a === 'date' && b === 'number') || (a === 'number' && b === 'date')) return 'date'
            if (a === 'date' && b === 'date') fail('Two dates cannot be added: subtract them to get the days between, e.g. [End] - [Start].')
            if (a === 'text' || b === 'text') fail(`+ adds numbers, or days to a date: ${part(a === 'text' ? node.a : node.b)} is text. Join texts with &.`)
            return fail(`+ adds numbers, or days to a date: ${part(a === 'number' || a === 'date' ? node.b : node.a)} is ${kindWord[a === 'number' || a === 'date' ? b : a]}.`)
          }
          if (a === 'number' && b === 'number') return 'number'
          if (a === 'date' && b === 'number') return 'date'
          if (a === 'date' && b === 'date') return 'number'
          if (a === 'number' && b === 'date') fail(`A number minus a date gives nothing: write the date first, e.g. ${part(node.b)} - ${source.slice(node.a.at, node.a.end).trim()}.`)
          return fail(`− subtracts numbers, days from a date or two dates: ${part(a === 'number' || a === 'date' ? node.b : node.a)} is ${kindWord[a === 'number' || a === 'date' ? b : a]}.`)
        }
        case 'cat': {
          for (const side of [node.a, node.b]) { const type = check(side, path, source, top); if (type === 'bool') fail(`& joins texts, numbers and dates: ${part(side)} is ${kindWord.bool}; use IF(…, "Yes", "No").`) }
          return 'text'
        }
        case 'cmp': {
          const a = check(node.a, path, source, top), b = check(node.b, path, source, top)
          if (a === 'bool' || b === 'bool') fail(`Compare values, not conditions: ${part(a === 'bool' ? node.a : node.b)} is ${kindWord.bool}; combine conditions with AND(…) or OR(…).`)
          if (a !== b) fail(`${part(node.a)} (${kindWord[a]}) cannot be compared with ${part(node.b)} (${kindWord[b]}).`)
          return 'bool'
        }
        case 'if': {
          want(node.c, 'bool', 'The first part of IF must be a condition, such as [Cost] > 100')
          const t = check(node.t, path, source, top), e = check(node.e, path, source, top)
          if (t === 'bool' || e === 'bool') fail(`IF gives a value, not a condition: ${part(t === 'bool' ? node.t : node.e)} is ${kindWord.bool}.`)
          if (t !== e) fail(`IF gives ${kindWord[t]} in one case and ${kindWord[e]} in the other: both must be the same kind (${part(node.t)}, ${part(node.e)}).`)
          return t
        }
        case 'and': case 'or': for (const arg of node.args) want(arg, 'bool', `${node.k.toUpperCase()} takes conditions, such as [Cost] > 100`); return 'bool'
        case 'not': want(node.a, 'bool', 'NOT takes a condition, such as [Cost] > 100'); return 'bool'
        case 'flag': return fail('TRUE and FALSE are used only as the last part of VLOOKUP(…).')
        case 'look': {
          const { give } = lookupTarget(node, lookups), type = kindOfColumn(give.type)
          const value = check(node.args[0], path, source, top)
          if (value === 'bool') fail(`${node.name} looks for a value, not a condition: ${part(node.args[0])}.`)
          const other = node.name === 'XLOOKUP' ? node.args[4] : undefined
          if (other) { const got = check(other, path, source, top); if (got !== type) fail(`XLOOKUP gives ${kindWord[type]} (“${give.name}”), so the part for “not found” must be ${kindWord[type]} too: ${part(other)} is ${kindWord[got]}.`) }
          return type
        }
        case 'fn': {
          const info = dateFunctions[node.name], ordinal = ['first', 'second', 'third']
          node.args.forEach((arg, i) => {
            const got = check(arg, path, source, top)
            if (got !== info.parts[i]) fail(node.name === 'DATEDIF' && i === 2 ? `DATEDIF’s unit must be "M", "Y" or "D": ${part(arg)} is ${kindWord[got]}.` : `${node.name} needs ${kindWord[info.parts[i]]} ${info.parts.length > 1 ? ordinal[i] : 'inside its brackets'}: ${part(arg)} is ${kindWord[got]}.`)
          })
          const unit = node.name === 'DATEDIF' ? node.args[2] : null
          if (unit && unit.k === 'str' && !/^[MYD]$/i.test(unit.v)) fail('DATEDIF’s unit must be "M", "Y" or "D".')
          return info.gives
        }
      }
    }
    const type = check(ast, self ? [self] : [], text, true)
    if (type === 'bool') fail('The formula gives a condition (true / false), not a value: wrap it in IF(…, "Yes", "No").')
    return { ok: true, ast, refs, type: type as ResultType }
  } catch (failure) {
    if (failure instanceof FormulaError) return { ok: false, error: failure.message }
    throw failure
  }
}

// The formula columns that use each other (a cycle) — their names, empty when there is none.
export function formulaCycle(columns: FormulaColumn[]): string[] {
  const formulas = columns.filter((column) => column.type === 'formula')
  const uses = new Map(formulas.map((column) => [column.id, formulaRefs(column.formula ?? '', columns).filter((id) => formulas.some((entry) => entry.id === id))]))
  const state = new Map<string, 'open' | 'done'>()
  const stack: string[] = []
  const visit = (id: string): string[] => {
    if (state.get(id) === 'done') return []
    if (state.get(id) === 'open') return stack.slice(stack.indexOf(id))
    state.set(id, 'open'); stack.push(id)
    for (const next of uses.get(id) ?? []) { const found = visit(next); if (found.length) return found }
    stack.pop(); state.set(id, 'done'); return []
  }
  for (const column of formulas) { const found = visit(column.id); if (found.length) return found.map((id) => columns.find((entry) => entry.id === id)?.name ?? id) }
  return []
}

// ---- evaluation ----
export type FormulaValue = { type: 'number'; value: number } | { type: 'date'; value: string } | { type: 'text'; value: string }
export type Evaluated = { value: FormulaValue; error?: undefined } | { error: string; value?: undefined }
type Inner = number | string | boolean | { day: number }
const dayMs = 86_400_000
const isoDay = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10)
const validDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && Number.isFinite(Date.parse(`${text}T00:00:00Z`)) && new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text
const dayOf = (text: string) => Math.round(Date.parse(`${text}T00:00:00Z`) / dayMs)
const minDay = dayOf('0001-01-01'), maxDay = dayOf('9999-12-31')
const moneyPattern = /^(-?\d+(?:\.\d+)?)(?:\s+([A-Za-z]{3}))?$/
const cellText = (value: OnDemandValue | undefined) => value == null ? '' : Array.isArray(value) ? value.filter((entry) => entry !== '').join(', ') : value
// A number as shown and joined: up to 2 decimals, no thousands separator (as a Number column is typed).
export const numberText = (value: number) => { const rounded = Math.round(value * 100) / 100; return String(Object.is(rounded, -0) ? 0 : rounded) }
const asText = (value: Inner) => typeof value === 'number' ? numberText(value) : typeof value === 'object' ? isoDay(value.day) : String(value)
// A failure of one row (an empty or wrong input, a division by zero): shown as "—" with this reason.
class RowError extends Error {}
const rowFail = (message: string): never => { throw new RowError(message) }

// The context of one evaluation: the columns, today (YYYY-MM-DD, the viewer's date) and, per row, the results of the
// formula columns already computed (a formula using another one computes it once).
// maxText (QFC-14): set only by the tables of Source data and Releases — a text result longer than it is an error, instead of
// the 2,000 characters On-Demand cuts at; On-Demand leaves it unset, so nothing changes there.
export interface FormulaContext { columns: FormulaColumn[]; today: string; compiled: Map<string, Compiled>; memo: Map<string, Evaluated>; maxText?: number; lookups?: LookupPages }
export function formulaContext(columns: FormulaColumn[], today: string, lookups?: LookupPages): FormulaContext {
  const compiled = new Map<string, Compiled>()
  for (const column of columns) if (column.type === 'formula') compiled.set(column.id, compileFormula(column.formula ?? '', columns, column.id, lookups))
  return { columns, today, compiled, memo: new Map(), ...(lookups ? { lookups } : {}) }
}

// The value of a formula (its tree from compileFormula) for one row; { error } with the reason when an input is empty
// or not valid, on a division by zero, or a result that is not a number or not a date.
export function evaluateFormula(ast: FormulaNode, row: FormulaRow, columns: FormulaColumn[], today: string, context: FormulaContext = formulaContext(columns, today)): Evaluated {
  const todayDay = validDate(today) ? dayOf(today) : Math.floor(Date.now() / dayMs)
  const read = (ref: string): Inner => {
    const column = lookup(ref, columns)
    if (!column) return rowFail(`${refText(ref)} is not a column of this table`)
    if (column.type === 'formula') {
      const done = formulaCell(column, row, context)
      if (done.error) return rowFail(`“${column.name}”: ${done.error}`)
      return done.value!.type === 'date' ? { day: dayOf(done.value!.value as string) } : done.value!.value
    }
    return typed(column, cellText(row.cells[column.id]).trim())
  }
  // A cell's text as the value of its column's type; an empty number or date gives no value.
  const typed = (column: { name: string; type: OnDemandType }, text: string): Inner => {
    const type = kindOfColumn(column.type)
    if (type === 'text') return text
    if (!text) return rowFail(`“${column.name}” is empty`)
    if (type === 'date') return validDate(text) ? { day: dayOf(text) } : rowFail(`“${column.name}” is not a date`)
    if (column.type === 'currency') { const match = moneyPattern.exec(text); return match && Number.isFinite(Number(match[1])) ? Number(match[1]) : rowFail(`“${column.name}” is not an amount`) }
    return Number.isFinite(Number(text)) ? Number(text) : rowFail(`“${column.name}” is not a number`)
  }
  const num = (value: Inner) => typeof value === 'number' ? value : rowFail('a part is not a number')
  const date = (day: number) => { const whole = Math.round(day); return whole < minDay || whole > maxDay ? rowFail('the date is out of range') : { day: whole } }
  const bool = (value: Inner) => typeof value === 'boolean' ? value : rowFail('a condition is not true or false')
  const compare = (a: Inner, b: Inner): number => {
    if (typeof a === 'number' && typeof b === 'number') return a - b
    if (typeof a === 'object' && typeof b === 'object') return a.day - b.day
    if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b, undefined, { sensitivity: 'base' })
    return rowFail('two values of different kinds are compared')
  }
  // OND-152 Whole-month arithmetic on the calendar in UTC; no local time, so no day is ever shifted.
  const isLeap = (y: number) => y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
  const monthDays = (y: number, m: number) => m === 2 ? (isLeap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const parts = (day: number) => { const [y, m, d] = isoDay(day).split('-').map(Number); return { y, m, d } }
  const make = (y: number, m: number, d: number) => ({ day: dayOf(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`) })
  const whole = (value: Inner) => { const n = Math.trunc(num(value)); return Object.is(n, -0) ? 0 : n }
  // The date `months` whole months from `day`; the day of the month is kept, or the month's last when it is shorter
  // (or always the last one for EOMONTH). A month count beyond the calendar is refused before any arithmetic.
  const shift = (value: Inner, months: number, endOfMonth: boolean) => {
    if (typeof value !== 'object') return rowFail('a part is not a date')
    if (Math.abs(months) > 120_000) return rowFail('the date is out of range')
    const { y, m, d } = parts(value.day), total = y * 12 + (m - 1) + months, ny = Math.floor(total / 12), nm = total - ny * 12 + 1
    if (ny < 1 || ny > 9999) return rowFail('the date is out of range')
    return make(ny, nm, endOfMonth ? monthDays(ny, nm) : Math.min(d, monthDays(ny, nm)))
  }
  const dateFunction = (name: DateFunction, args: FormulaNode[]): Inner => {
    const values = args.map(run)
    const dateOf = (i: number) => { const v = values[i]; return typeof v === 'object' ? v.day : rowFail('a part is not a date') }
    switch (name) {
      case 'EDATE': return shift(values[0], whole(values[1]), false)
      case 'EOMONTH': return shift(values[0], whole(values[1]), true)
      case 'YEAR': return parts(dateOf(0)).y
      case 'MONTH': return parts(dateOf(0)).m
      case 'DAY': return parts(dateOf(0)).d
      case 'DATE': {
        const [y, m, d] = values.map(whole)
        if (y < 1 || y > 9999) return rowFail(`the year ${y} is not between 1 and 9999`)
        if (m < 1 || m > 12) return rowFail(`the month ${m} is not between 1 and 12`)
        if (d < 1 || d > monthDays(y, m)) return rowFail(`${d} ${monthNames[m - 1]} ${y} is not a date`)
        return make(y, m, d)
      }
      case 'DATEDIF': {
        const unit = typeof values[2] === 'string' ? values[2].trim().toUpperCase() : ''
        if (!['M', 'Y', 'D'].includes(unit)) return rowFail('the unit of DATEDIF must be "M", "Y" or "D"')
        const from = dateOf(0), to = dateOf(1)
        if (to < from) return rowFail('the end date is before the start date')
        if (unit === 'D') return to - from
        const a = parts(from), b = parts(to), months = (b.y - a.y) * 12 + (b.m - a.m) - (b.d < a.d ? 1 : 0)
        return unit === 'M' ? months : Math.floor(months / 12)
      }
    }
  }
  const lookUp = (node: Extract<FormulaNode, { k: 'look' }>): Inner => {
    const { page, search, give } = lookupTarget(node, context.lookups)
    const wanted = asText(run(node.args[0])).trim(), other = node.name === 'XLOOKUP' ? node.args[4] : undefined
    const found = lookupIndex(page, search.id).get(lookupKey(wanted))
    if (found) return typed(give, found(give.id).join(', ').trim())
    if (other) return run(other)
    return rowFail(wanted ? `“${wanted}” is not in “${search.name}” of “${page.name}”` : 'the value to look up is empty')
  }
  const run = (node: FormulaNode): Inner => {
    switch (node.k) {
      case 'num': return node.v
      case 'str': return node.v
      case 'today': return { day: todayDay }
      case 'ref': return read(node.id)
      case 'neg': return -num(run(node.a))
      case 'bin': {
        const a = run(node.a), b = run(node.b)
        if (node.op === '*') return num(a) * num(b)
        if (node.op === '/') { if (num(b) === 0) return rowFail('division by zero'); return num(a) / num(b) }
        if (node.op === '+') {
          if (typeof a === 'object') return date(a.day + num(b))
          if (typeof b === 'object') return date(b.day + num(a))
          return num(a) + num(b)
        }
        if (typeof a === 'object' && typeof b === 'object') return a.day - b.day
        if (typeof a === 'object') return date(a.day - num(b))
        return num(a) - num(b)
      }
      case 'cat': return asText(run(node.a)) + asText(run(node.b))
      case 'cmp': {
        const order = compare(run(node.a), run(node.b))
        return node.op === '=' ? order === 0 : node.op === '<>' ? order !== 0 : node.op === '<' ? order < 0 : node.op === '<=' ? order <= 0 : node.op === '>' ? order > 0 : order >= 0
      }
      // Only the part IF chooses is computed, so IF([Quantity] = 0, 0, [Cost] / [Quantity]) never divides by zero.
      case 'if': return bool(run(node.c)) ? run(node.t) : run(node.e)
      case 'and': return node.args.every((arg) => bool(run(arg)))
      case 'or': return node.args.some((arg) => bool(run(arg)))
      case 'not': return !bool(run(node.a))
      case 'fn': return dateFunction(node.name, node.args)
      case 'look': return lookUp(node)
      case 'flag': return node.v
    }
  }
  try {
    const value = run(ast)
    if (typeof value === 'number') return Number.isFinite(value) ? { value: { type: 'number', value } } : { error: 'the result is not a number' }
    if (typeof value === 'object') return { value: { type: 'date', value: isoDay(value.day) } }
    if (typeof value === 'boolean') return { error: 'the formula gives a condition, not a value' }
    if (context.maxText) return value.length > context.maxText ? { error: `the result is longer than ${formatInteger(context.maxText)} characters` } : { value: { type: 'text', value } }
    return { value: { type: 'text', value: value.slice(0, 2000) } }
  } catch (failure) {
    if (failure instanceof RowError || failure instanceof FormulaError) return { error: failure.message }
    if (failure instanceof RangeError) return { error: 'the formula is too deep to compute' }
    throw failure
  }
}

// The value of a formula column for one row (computed once per row and column in a context).
export function formulaCell(column: FormulaColumn, row: FormulaRow, context: FormulaContext): Evaluated {
  const key = `${column.id}\u0000${rowKeyOf(row)}`
  const known = context.memo.get(key)
  if (known) return known
  const compiled = context.compiled.get(column.id) ?? compileFormula(column.formula ?? '', context.columns, column.id, context.lookups)
  // A guard while computing: a column met again in its own chain (only possible in a file edited by hand) is an error.
  context.memo.set(key, { error: 'the formula uses itself' })
  const done: Evaluated = compiled.ok ? evaluateFormula(compiled.ast, row, context.columns, context.today, context) : { error: `the formula is not valid — ${compiled.error}` }
  context.memo.set(key, done)
  return done
}
const rowIds = new WeakMap<object, number>()
let nextRow = 0
const rowKeyOf = (row: FormulaRow) => { let id = rowIds.get(row); if (id == null) { id = ++nextRow; rowIds.set(row, id) } return id }

// ---- shown, sorted, exported ----
// The value as shown in the table, the row drawer, the export and the published page: a number with up to 2 decimals,
// a date as a Date column shows it (YYYY-MM-DD), a text as it is; '' for a row that gives no value.
export const formulaText = (done: Evaluated) => !done.value ? '' : done.value.type === 'number' ? numberText(done.value.value) : done.value.value
// The value sorted by and exported: a number for a number, the date or text otherwise ('' when none).
export const formulaSortValue = (done: Evaluated): string | number => !done.value ? '' : done.value.type === 'number' ? Math.round(done.value.value * 100) / 100 : done.value.value
// The result type of a formula column (for alignment and the published page), null when its formula is not valid.
export const formulaResultType = (column: FormulaColumn, context: FormulaContext): ResultType | null => { const compiled = context.compiled.get(column.id); return compiled?.ok ? compiled.type : null }
// Today's date in the viewer's time zone, YYYY-MM-DD (TODAY()).
export const localToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
