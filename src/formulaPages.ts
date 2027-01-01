import type { OnDemandType } from './onDemand.ts'
import type { FormulaNode, FormulaType, LookupPage, LookupPages } from './onDemandFormula.ts'
import { fail, formulaFunctions, kindWord, rowFail, type Inner } from './formulaFunctions.ts'

// QFC-19, OND-201, OND-205: the functions that read another On-Demand page — XLOOKUP and VLOOKUP (one value) and COUNTIFS,
// SUMIFS and AVERAGEIFS (over the rows that match). The page and its columns are named as text in quotes; the pages come
// from the caller (src/formulaLookups.ts). Pure: nothing is fetched or written.

export type LookupFunction = 'XLOOKUP' | 'VLOOKUP'
export type TotalFunction = 'COUNTIFS' | 'SUMIFS' | 'AVERAGEIFS'
export const isLookupFunction = (name: string): name is LookupFunction => name === 'XLOOKUP' || name === 'VLOOKUP'
export const isTotalFunction = (name: string): name is TotalFunction => name === 'COUNTIFS' || name === 'SUMIFS' || name === 'AVERAGEIFS'
export const kindOfColumn = (type: OnDemandType): FormulaType => type === 'number' || type === 'currency' ? 'number' : type === 'date' ? 'date' : 'text'
export const moneyPattern = /^(-?\d+(?:\.\d+)?)(?:\s+([A-Za-z]{3}))?$/
const dayMs = 86_400_000
export const validDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && Number.isFinite(Date.parse(`${text}T00:00:00Z`)) && new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text
export const dayOf = (text: string) => Math.round(Date.parse(`${text}T00:00:00Z`) / dayMs)
export const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase()

// The page and columns a function names, found by name (any case and spaces); a name that fits none or two is refused with
// what there is. A Formula column of the page is not read, so no page is computed for another one's table.
type LookNode = Extract<FormulaNode, { k: 'look' }>
export type TotalNode = Extract<FormulaNode, { k: 'total' }>
type LookupColumn = LookupPage['columns'][number]
const quoted = (names: string[]) => names.slice(0, 12).map((name) => `“${name}”`).join(', ') + (names.length > 12 ? ', …' : '')
const literal = (node: LookNode | TotalNode, arg: FormulaNode, what: string) => arg.k === 'str' && arg.v.trim() ? arg.v : fail(`${what} of ${node.name} is written in double quotes: ${formulaFunctions[node.name].syntax}.`)
function pageNamed(node: LookNode | TotalNode, arg: FormulaNode, lookups: LookupPages | undefined): LookupPage {
  if (!lookups) return fail(`${node.name} cannot look in an On-Demand page here.`)
  const pageName = literal(node, arg, 'The page'), found = lookups.pages.filter((page) => sameName(page.name, pageName))
  if (!found.length) return fail(lookups.ready ? `“${pageName}” is not an On-Demand page. ${lookups.pages.length ? `The pages are ${quoted(lookups.pages.map((page) => page.name))}.` : 'There is no On-Demand page.'}` : `The On-Demand page “${pageName}” is not loaded yet.`)
  return found.length > 1 ? fail(`Two On-Demand pages are named “${pageName}”: rename one of them.`) : found[0]
}
const readable = (page: LookupPage, column: LookupColumn | undefined) => !column ? fail(`“${page.name}” has no columns.`) : column.type === 'formula' ? fail(`“${column.name}” of “${page.name}” is a Formula column: a lookup reads typed columns only.`) : column
function columnNamed(page: LookupPage, name: string): LookupColumn {
  const hits = page.columns.filter((column) => sameName(column.name, name))
  if (!hits.length) return fail(`“${name}” is not a column of “${page.name}”. Its columns are ${quoted(page.columns.map((column) => column.name))}.`)
  return hits.length > 1 ? fail(`“${page.name}” has two columns named “${name}”: rename one of them.`) : readable(page, hits[0])
}
export function lookupTarget(node: LookNode, lookups: LookupPages | undefined): { page: LookupPage; search: LookupColumn; give: LookupColumn } {
  const page = pageNamed(node, node.args[1], lookups)
  if (node.name === 'XLOOKUP') return { page, search: columnNamed(page, literal(node, node.args[2], 'The column to search')), give: columnNamed(page, literal(node, node.args[3], 'The column to give')) }
  const give = node.args[2], last = node.args[3]
  if (last && !(last.k === 'flag' && !last.v) && !(last.k === 'num' && last.v === 0)) fail('VLOOKUP always looks for the exact value: end it with FALSE, or leave the last part out.')
  if (give.k !== 'num') return { page, search: readable(page, page.columns[0]), give: columnNamed(page, literal(node, give, 'The column to give')) }
  if (!Number.isInteger(give.v) || give.v < 1 || give.v > page.columns.length) fail(`“${page.name}” has ${page.columns.length} columns: column ${give.v} is not one of them.`)
  return { page, search: readable(page, page.columns[0]), give: readable(page, page.columns[give.v - 1]) }
}

// Values are compared as text, ignoring case and extra spaces.
export const lookupKey = (text: string) => text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
// Each column a function searches or adds is read once per page as loaded: its rows by value, and per row its values, its
// number or day, and its currency.
interface ReadColumn { keys: string[][]; text: string[]; rows: Map<string, number[]>; amounts: (number | null)[]; currencies: string[] }
const readColumns = new WeakMap<LookupPage, Map<string, ReadColumn>>()
export function readColumn(page: LookupPage, column: LookupColumn): ReadColumn {
  let known = readColumns.get(page)
  if (!known) { known = new Map(); readColumns.set(page, known) }
  let read = known.get(column.id)
  if (!read) {
    const kind = kindOfColumn(column.type)
    read = { keys: [], text: [], rows: new Map(), amounts: [], currencies: [] }
    for (const [at, row] of page.rows.entries()) {
      const values = row(column.id), text = values.join(', ').trim(), money = column.type === 'currency' ? moneyPattern.exec(text) : null
      const keys = [...new Set([...values, text].map(lookupKey).filter(Boolean))], amount = kind === 'date' ? (validDate(text) ? dayOf(text) : NaN) : kind === 'number' ? Number(column.type === 'currency' ? money?.[1] ?? NaN : text) : NaN
      read.keys.push(keys); read.text.push(text); read.amounts.push(text && Number.isFinite(amount) ? amount : null); read.currencies.push(money?.[2]?.toUpperCase() ?? '')
      for (const key of keys) { const rows = read.rows.get(key); if (rows) rows.push(at); else read.rows.set(key, [at]) }
    }
    known.set(column.id, read)
  }
  return read
}
// The first row with a value wins, as in Excel.
export const firstRow = (page: LookupPage, column: LookupColumn, wanted: string) => { const at = readColumn(page, column).rows.get(lookupKey(wanted))?.[0]; return at == null ? undefined : page.rows[at] }

// ---- totals over the rows that match ----
export function totalTarget(node: TotalNode, lookups: LookupPages | undefined): { page: LookupPage; add: LookupColumn | null; matches: { column: LookupColumn; match: FormulaNode }[] } {
  const page = pageNamed(node, node.args[0], lookups), rest = node.args.slice(node.name === 'COUNTIFS' ? 1 : 2)
  const add = node.name === 'COUNTIFS' ? null : columnNamed(page, literal(node, node.args[1], 'The column to add'))
  if (add && kindOfColumn(add.type) !== 'number') fail(`${node.name} adds a Number or Currency column: “${add.name}” of “${page.name}” is ${kindWord[kindOfColumn(add.type)]}.`)
  return { page, add, matches: rest.flatMap((arg, i) => i % 2 ? [] : [{ column: columnNamed(page, literal(node, arg, 'A column')), match: rest[i + 1] }]) }
}
export function checkTotalCount(name: TotalFunction, args: number) {
  const before = name === 'COUNTIFS' ? 1 : 2
  if (args < before + 2 || (args - before) % 2) fail(`${name} needs a match after each column: ${formulaFunctions[name].syntax}.`)
}
// * is any characters and ? is one, ~* and ~? the signs themselves. Reads each text once with one step back, so no pattern
// can make it slow.
type Sign = { any?: true; one?: true; c?: string }
const signsOf = (pattern: string): Sign[] => { const signs: Sign[] = [], all = Array.from(pattern); for (let i = 0; i < all.length; i++) { if (all[i] === '~' && /[*?~]/.test(all[i + 1] ?? '')) signs.push({ c: all[++i] }); else signs.push(all[i] === '*' ? { any: true } : all[i] === '?' ? { one: true } : { c: all[i] }) } return signs }
function fits(signs: Sign[], value: string): boolean {
  const text = Array.from(value)
  let s = 0, t = 0, star = -1, back = 0
  while (t < text.length) {
    if (s < signs.length && !signs[s].any && (signs[s].one || signs[s].c === text[t])) { s++; t++ } else if (s < signs.length && signs[s].any) { star = s++; back = t } else if (star >= 0) { s = star + 1; t = ++back } else return false
  }
  while (s < signs.length && signs[s].any) s++
  return s === signs.length
}
// What a match asks of a column: the rows known at once (equal to a value), or a question per row.
function matcher(page: LookupPage, column: LookupColumn, value: Inner, asText: (value: Inner) => string): { rows?: number[]; test?: (at: number) => boolean } {
  const read = readColumn(page, column), kind = kindOfColumn(column.type)
  const [, sign = '=', typed] = /^(<>|<=|>=|=|<|>)?([^]*)$/.exec(typeof value === 'string' ? value : asText(value)) as RegExpExecArray, wanted = typed.trim()
  if (!wanted) return sign === '<>' ? { test: (at) => read.text[at] !== '' } : sign === '=' ? { test: (at) => read.text[at] === '' } : rowFail(`there is nothing after ${sign}`)
  if (kind !== 'text' || (sign !== '=' && sign !== '<>')) {
    const number = typeof value === 'number' ? value : typeof value === 'object' ? value.day : kind === 'date' ? (validDate(wanted) ? dayOf(wanted) : NaN) : Number(wanted)
    if (kind !== 'text' && !Number.isFinite(number)) return rowFail(`“${wanted.slice(0, 60)}” is not ${kindWord[kind]}, as “${column.name}” of “${page.name}” is`)
    const key = lookupKey(wanted)
    // Text is compared as numbers when both are numbers.
    const order = (at: number) => { if (kind !== 'text') { const own = read.amounts[at]; return own == null ? null : own - number } const own = read.text[at]; return !own ? null : Number.isFinite(number) && Number.isFinite(Number(own)) ? Number(own) - number : lookupKey(own).localeCompare(key, undefined, { sensitivity: 'base' }) }
    return { test: (at) => { const got = order(at); return got == null ? sign === '<>' : sign === '=' ? got === 0 : sign === '<>' ? got !== 0 : sign === '<' ? got < 0 : sign === '<=' ? got <= 0 : sign === '>' ? got > 0 : got >= 0 } }
  }
  if (!/[*?~]/.test(wanted)) {
    const rows = read.rows.get(lookupKey(wanted)) ?? []
    if (sign === '=') return { rows }
    const not = new Set(rows)
    return { test: (at) => !not.has(at) }
  }
  const signs = signsOf(lookupKey(wanted)), hit = (at: number) => read.keys[at].some((key) => fits(signs, key))
  return { test: sign === '=' ? hit : (at) => !hit(at) }
}
export function runTotal(node: TotalNode, lookups: LookupPages | undefined, run: (node: FormulaNode) => Inner, asText: (value: Inner) => string): number {
  const { page, add, matches } = totalTarget(node, lookups)
  const found = matches.map(({ column, match }) => matcher(page, column, run(match), asText))
  const least = found.flatMap(({ rows }) => rows ? [rows] : []).sort((a, b) => a.length - b.length)[0]
  const sets = found.flatMap(({ rows }) => rows && rows !== least ? [new Set(rows)] : []), tests = found.flatMap(({ test }) => test ? [test] : [])
  const read = add ? readColumn(page, add) : null
  let count = 0, sum = 0
  const currencies = new Set<string>()
  const take = (at: number) => {
    if (sets.some((set) => !set.has(at)) || tests.some((test) => !test(at))) return
    if (!read) { count++; return }
    if (!read.text[at]) return
    const amount = read.amounts[at]
    if (amount == null) return rowFail(`a value of “${add!.name}” of “${page.name}” is not a number`)
    count++; sum += amount; currencies.add(read.currencies[at])
  }
  if (least) for (const at of least) take(at); else for (let at = 0; at < page.rows.length; at++) take(at)
  if (!read) return count
  if (currencies.size > 1) return rowFail(`the rows of “${page.name}” have more than one currency (${[...currencies].map((code) => code || 'none').sort().join(', ')})`)
  return node.name === 'SUMIFS' ? sum : count ? sum / count : rowFail(`no row of “${page.name}” matches`)
}
