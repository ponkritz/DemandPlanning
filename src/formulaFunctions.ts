import type { FormulaNode, FormulaType } from './onDemandFormula.ts'

// OND-152, OND-202…OND-206: the functions of a Formula column — the list the editor shows (names, how each is written, an
// example) and the rules of the number, text, choice and working-day functions. Written for this app from what the
// functions of the same name are known to do in Excel; pure (no React, no DOM). The operators, the date functions and the
// reading of a formula are in onDemandFormula.ts, the lookups and totals of another page in formulaPages.ts.

// A formula that is refused, and a row that gives no value ("—" with this reason).
export class FormulaError extends Error {}
export class RowError extends Error {}
export const fail = (message: string): never => { throw new FormulaError(message) }
export const rowFail = (message: string): never => { throw new RowError(message) }
export const kindWord: Record<FormulaType, string> = { number: 'a number', date: 'a date', text: 'text', bool: 'a condition (true / false)' }

export type FunctionGroup = 'Numbers' | 'Text' | 'Choices' | 'Dates' | 'From another page'
export interface FunctionInfo { group: FunctionGroup; syntax: string; about: string; example: string }
// Every function a formula knows, in the order of the editor's list.
export const formulaFunctions = {
  ROUND: { group: 'Numbers', syntax: 'ROUND(number, decimals)', about: 'Rounds to a number of decimals; a half goes away from zero.', example: 'ROUND([Cost] / 3, 1)' },
  ROUNDUP: { group: 'Numbers', syntax: 'ROUNDUP(number, decimals)', about: 'Rounds away from zero.', example: 'ROUNDUP([Hours] / 8, 0)' },
  ROUNDDOWN: { group: 'Numbers', syntax: 'ROUNDDOWN(number, decimals)', about: 'Rounds towards zero.', example: 'ROUNDDOWN([Hours] / 8, 0)' },
  INT: { group: 'Numbers', syntax: 'INT(number)', about: 'The whole number at or below it.', example: 'INT([Hours])' },
  ABS: { group: 'Numbers', syntax: 'ABS(number)', about: 'The number without its minus sign.', example: 'ABS([Planned] - [Actual])' },
  MOD: { group: 'Numbers', syntax: 'MOD(number, divisor)', about: 'What is left after dividing.', example: 'MOD([Hours], 8)' },
  MIN: { group: 'Numbers', syntax: 'MIN(value, value, …)', about: 'The smallest number or first date; empty columns are left out.', example: 'MIN([Planned], [Actual])' },
  MAX: { group: 'Numbers', syntax: 'MAX(value, value, …)', about: 'The largest number or last date; empty columns are left out.', example: 'MAX([Due], [Closed on])' },
  SUM: { group: 'Numbers', syntax: 'SUM(number, number, …)', about: 'Adds numbers; empty columns are left out.', example: 'SUM([Design], [Test], [Review])' },
  AVERAGE: { group: 'Numbers', syntax: 'AVERAGE(number, number, …)', about: 'The average; empty columns are left out.', example: 'AVERAGE([Q1], [Q2])' },
  LEFT: { group: 'Text', syntax: 'LEFT(text, characters)', about: 'The first characters (1 when left out).', example: 'LEFT([Title], 3)' },
  RIGHT: { group: 'Text', syntax: 'RIGHT(text, characters)', about: 'The last characters (1 when left out).', example: 'RIGHT([Number], 4)' },
  MID: { group: 'Text', syntax: 'MID(text, start, characters)', about: 'Characters from a position; the first is 1.', example: 'MID([Title], 4, 10)' },
  LEN: { group: 'Text', syntax: 'LEN(text)', about: 'How many characters it has.', example: 'LEN([Title])' },
  SEARCH: { group: 'Text', syntax: 'SEARCH(find, text, start)', about: 'The position of a text in another, any case; start is optional. “—” when it is not there.', example: 'SEARCH("|", [Title])' },
  SUBSTITUTE: { group: 'Text', syntax: 'SUBSTITUTE(text, old, new, which)', about: 'Replaces a text, same case; which (optional) replaces only that one.', example: 'SUBSTITUTE([Title], " | ", " - ")' },
  TRIM: { group: 'Text', syntax: 'TRIM(text)', about: 'Removes extra spaces.', example: 'TRIM([Title])' },
  UPPER: { group: 'Text', syntax: 'UPPER(text)', about: 'In capitals.', example: 'UPPER([Stream])' },
  LOWER: { group: 'Text', syntax: 'LOWER(text)', about: 'In small letters.', example: 'LOWER([Stream])' },
  TEXT: { group: 'Text', syntax: 'TEXT(value, "format")', about: 'A number or date written in a format, such as "0.00", "#,##0", "0%" or "dd mmm yyyy".', example: 'TEXT([Due], "mmm yyyy")' },
  TEXTJOIN: { group: 'Text', syntax: 'TEXTJOIN(separator, TRUE, text, text, …)', about: 'Joins texts with a separator; TRUE leaves out empty ones, FALSE keeps them.', example: 'TEXTJOIN(" | ", TRUE, [Product], [Version])' },
  VALUE: { group: 'Text', syntax: 'VALUE(text)', about: 'A number written as text, as a number.', example: 'VALUE(RIGHT([Title], 2))' },
  IF: { group: 'Choices', syntax: 'IF(condition, if true, if false)', about: 'One of two values.', example: 'IF([Cost] > 100, "High", "Low")' },
  IFS: { group: 'Choices', syntax: 'IFS(condition, value, condition, value, …)', about: 'The value of the first condition that is true; end with TRUE, value for all others.', example: 'IFS([Cost] > 100, "High", [Cost] > 50, "Medium", TRUE, "Low")' },
  SWITCH: { group: 'Choices', syntax: 'SWITCH(value, match, result, match, result, …, other)', about: 'The result of the first match; other (optional) for no match.', example: 'SWITCH([State], "Closed", "Done", "New", "To do", "Busy")' },
  IFERROR: { group: 'Choices', syntax: 'IFERROR(value, instead)', about: 'Another value where the first gives “—”, such as an empty number.', example: 'IFERROR([Cost] / [Quantity], 0)' },
  ISBLANK: { group: 'Choices', syntax: 'ISBLANK([Column])', about: 'True when the column is empty; use it in IF.', example: 'IF(ISBLANK([Due]), "No date", "Planned")' },
  AND: { group: 'Choices', syntax: 'AND(condition, condition, …)', about: 'True when all are true.', example: 'IF(AND([Cost] > 100, [State] = "New"), "Check", "")' },
  OR: { group: 'Choices', syntax: 'OR(condition, condition, …)', about: 'True when one is true.', example: 'IF(OR([State] = "New", [State] = "Active"), "Open", "Done")' },
  NOT: { group: 'Choices', syntax: 'NOT(condition)', about: 'The opposite.', example: 'IF(NOT([State] = "Closed"), "Open", "Done")' },
  TODAY: { group: 'Dates', syntax: 'TODAY()', about: 'The date of today.', example: '[Due] - TODAY()' },
  DATE: { group: 'Dates', syntax: 'DATE(year, month, day)', about: 'A date from its parts.', example: 'DATE(2026, 12, 31)' },
  YEAR: { group: 'Dates', syntax: 'YEAR(date)', about: 'The year.', example: 'YEAR([Due])' },
  MONTH: { group: 'Dates', syntax: 'MONTH(date)', about: 'The month, 1 to 12.', example: 'MONTH([Due])' },
  DAY: { group: 'Dates', syntax: 'DAY(date)', about: 'The day of the month.', example: 'DAY([Due])' },
  WEEKDAY: { group: 'Dates', syntax: 'WEEKDAY(date, type)', about: 'The day of the week; type 1 (or left out): Sunday is 1, 2: Monday is 1, 3: Monday is 0.', example: 'WEEKDAY([Due], 2)' },
  ISOWEEKNUM: { group: 'Dates', syntax: 'ISOWEEKNUM(date)', about: 'The ISO week number.', example: '"W" & ISOWEEKNUM([Due])' },
  EDATE: { group: 'Dates', syntax: 'EDATE(date, months)', about: 'The date some months later, or earlier with a minus.', example: 'EDATE([Validation date], 12)' },
  EOMONTH: { group: 'Dates', syntax: 'EOMONTH(date, months)', about: 'The last day of a month; 0 is the same month.', example: 'EOMONTH([Due], 0)' },
  DATEDIF: { group: 'Dates', syntax: 'DATEDIF(start, end, "M")', about: 'Whole months "M", years "Y" or days "D" between.', example: 'DATEDIF([Start], [End], "M")' },
  NETWORKDAYS: { group: 'Dates', syntax: 'NETWORKDAYS(start, end)', about: 'Monday to Friday days, both dates counted; holidays are not left out.', example: 'NETWORKDAYS([Start], [End])' },
  WORKDAY: { group: 'Dates', syntax: 'WORKDAY(start, days)', about: 'The date some working days later, or earlier with a minus; holidays are not left out.', example: 'WORKDAY([Start], 10)' },
  XLOOKUP: { group: 'From another page', syntax: 'XLOOKUP(value, "Page", "Column to search", "Column to give", "text when not found")', about: 'A value of the first row that matches; the last part is optional.', example: 'XLOOKUP([Name], "Resource Mapping", "Platform", "QE", "")' },
  VLOOKUP: { group: 'From another page', syntax: 'VLOOKUP(value, "Page", "Column to give" or its number, FALSE)', about: 'Searches the page’s first column; the last part is optional.', example: 'VLOOKUP([Name], "Resource Mapping", 2, FALSE)' },
  COUNTIFS: { group: 'From another page', syntax: 'COUNTIFS("Page", "Column", match, …)', about: 'How many rows match; more columns and matches may follow.', example: 'COUNTIFS("Risks", "Status", "Open", "Owner", [Name])' },
  SUMIFS: { group: 'From another page', syntax: 'SUMIFS("Page", "Column to add", "Column", match, …)', about: 'Adds a column of the rows that match.', example: 'SUMIFS("CoNQ", "Hours", "Product", [Name])' },
  AVERAGEIFS: { group: 'From another page', syntax: 'AVERAGEIFS("Page", "Column to average", "Column", match, …)', about: 'The average of a column of the rows that match.', example: 'AVERAGEIFS("CoNQ", "Hours", "Date", ">=2026-01-01")' },
} satisfies Record<string, FunctionInfo>
export type FunctionName = keyof typeof formulaFunctions
export const isFunctionName = (name: string): name is FunctionName => Object.hasOwn(formulaFunctions, name)
// A word that is no function: with the names that look like it.
export function unknownFunction(name: string): string {
  const near = Object.keys(formulaFunctions).filter((entry) => name.length > 1 && (entry.startsWith(name) || (entry.length > 1 && name.startsWith(entry)))).sort((a, b) => Math.abs(a.length - name.length) - Math.abs(b.length - name.length)).slice(0, 3)
  return `${name} is not a function a formula knows${near.length ? `: did you mean ${near.join(' or ')}?` : '.'} The list of functions shows them all; a column goes in [brackets].`
}

// ---- the functions of this file ----
export type CallName = 'ROUND' | 'ROUNDUP' | 'ROUNDDOWN' | 'INT' | 'ABS' | 'MOD' | 'MIN' | 'MAX' | 'SUM' | 'AVERAGE' | 'LEFT' | 'RIGHT' | 'MID' | 'LEN' | 'SEARCH' | 'SUBSTITUTE' | 'TRIM' | 'UPPER' | 'LOWER'
  | 'TEXT' | 'TEXTJOIN' | 'VALUE' | 'IFS' | 'SWITCH' | 'IFERROR' | 'ISBLANK' | 'WEEKDAY' | 'ISOWEEKNUM' | 'NETWORKDAYS' | 'WORKDAY'
// How many parts each takes: [least, most].
const counts: Record<CallName, [number, number]> = {
  ROUND: [2, 2], ROUNDUP: [2, 2], ROUNDDOWN: [2, 2], INT: [1, 1], ABS: [1, 1], MOD: [2, 2], MIN: [1, 99], MAX: [1, 99], SUM: [1, 99], AVERAGE: [1, 99],
  LEFT: [1, 2], RIGHT: [1, 2], MID: [3, 3], LEN: [1, 1], SEARCH: [2, 3], SUBSTITUTE: [3, 4], TRIM: [1, 1], UPPER: [1, 1], LOWER: [1, 1], TEXT: [2, 2], TEXTJOIN: [3, 99], VALUE: [1, 1],
  IFS: [2, 99], SWITCH: [3, 99], IFERROR: [2, 2], ISBLANK: [1, 1], WEEKDAY: [1, 2], ISOWEEKNUM: [1, 1], NETWORKDAYS: [2, 2], WORKDAY: [2, 2],
}
export const isCall = (name: string): name is CallName => Object.hasOwn(counts, name)
export function checkCount(name: CallName, args: number) {
  const [least, most] = counts[name]
  if (args >= least && args <= most && !(name === 'IFS' && args % 2)) return
  const word = name === 'IFS' ? 'a value after each condition' : most === 99 ? `at least ${least} ${least === 1 ? 'part' : 'parts'}` : least === most ? `${least} ${least === 1 ? 'part' : 'parts'}` : `${least} or ${most} parts`
  fail(`${name} needs ${word}: ${formulaFunctions[name].syntax}.${name === 'NETWORKDAYS' || name === 'WORKDAY' ? ' Holidays cannot be given.' : ''}`)
}
export type CallNode = Extract<FormulaNode, { k: 'call' }>

// The kind a call gives; type: the kind of a part (checked itself), part: a part as typed, in quotes.
const ordinals = ['first', 'second', 'third', 'fourth']
export function callType(node: CallNode, kindOf: (arg: FormulaNode) => FormulaType, part: (arg: FormulaNode) => string): FormulaType {
  const { name, args } = node
  // Each part is checked once: twice would double the work with every nested function.
  const known = new Map<FormulaNode, FormulaType>()
  const type = (arg: FormulaNode) => { const got = known.get(arg) ?? kindOf(arg); known.set(arg, got); return got }
  const want = (i: number, kind: FormulaType) => { if (i >= args.length) return; const got = type(args[i]); if (got !== kind) fail(`${name} needs ${kindWord[kind]} ${args.length > 1 ? ordinals[i] ?? `as part ${i + 1}` : 'inside its brackets'}: ${part(args[i])} is ${kindWord[got]}.`) }
  // Text, a number or a date, as & joins them.
  const wording = (i: number) => { if (i < args.length && type(args[i]) === 'bool') fail(`${name} works on text, numbers and dates: ${part(args[i])} is ${kindWord.bool}.`) }
  const same = (values: FormulaNode[]): FormulaType => {
    const first = type(values[0])
    for (const value of values) {
      const got = type(value)
      if (got === 'bool') fail(`${name} gives a value, not a condition: ${part(value)} is ${kindWord.bool}.`)
      if (got !== first) fail(`${name} gives ${kindWord[first]} in one case and ${kindWord[got]} in the other: all must be the same kind (${part(values[0])}, ${part(value)}).`)
    }
    return first
  }
  switch (name) {
    case 'ROUND': case 'ROUNDUP': case 'ROUNDDOWN': case 'MOD': want(0, 'number'); want(1, 'number'); return 'number'
    case 'INT': case 'ABS': want(0, 'number'); return 'number'
    case 'SUM': case 'AVERAGE': args.forEach((_, i) => want(i, 'number')); return 'number'
    case 'MIN': case 'MAX': {
      const first = type(args[0])
      if (first !== 'number' && first !== 'date') fail(`${name} compares numbers or dates: ${part(args[0])} is ${kindWord[first]}.`)
      args.forEach((_, i) => want(i, first))
      return first
    }
    case 'LEFT': case 'RIGHT': wording(0); want(1, 'number'); return 'text'
    case 'MID': wording(0); want(1, 'number'); want(2, 'number'); return 'text'
    case 'LEN': wording(0); return 'number'
    case 'SEARCH': wording(0); wording(1); want(2, 'number'); return 'number'
    case 'SUBSTITUTE': wording(0); wording(1); wording(2); want(3, 'number'); return 'text'
    case 'TRIM': case 'UPPER': case 'LOWER': wording(0); return 'text'
    case 'TEXT': {
      const kind = type(args[0])
      if (kind !== 'number' && kind !== 'date') fail(`TEXT writes a number or a date in a format: ${part(args[0])} is ${kindWord[kind]}.`)
      want(1, 'text')
      const format = args[1]
      if (format.k === 'str') { const wrong = kind === 'number' ? !numberFormat(format.v) : !dateFormat(format.v); if (wrong) fail(formatHelp(format.v, kind)) }
      return 'text'
    }
    case 'TEXTJOIN': wording(0); if (args[1].k !== 'flag') fail('The second part of TEXTJOIN is TRUE (leave out empty texts) or FALSE (keep them).'); args.forEach((_, i) => { if (i > 1) wording(i) }); return 'text'
    case 'VALUE': wording(0); if (type(args[0]) === 'date') fail(`VALUE reads a number written as text: ${part(args[0])} is ${kindWord.date}.`); return 'number'
    case 'IFS': args.forEach((arg, i) => { if (i % 2 === 0 && arg.k !== 'flag' && type(arg) !== 'bool') fail(`IFS needs a condition before each value, such as [Cost] > 100: ${part(arg)} is ${kindWord[type(arg)]}.`) }); return same(args.filter((_, i) => i % 2))
    case 'SWITCH': {
      const kind = type(args[0]), rest = args.slice(1), pairs = Math.floor(rest.length / 2)
      if (kind === 'bool') fail(`SWITCH compares a value, not a condition: ${part(args[0])}. Use IF or IFS.`)
      for (let i = 0; i < pairs; i++) { const got = type(rest[i * 2]); if (got !== kind) fail(`SWITCH compares ${part(args[0])} (${kindWord[kind]}) with ${part(rest[i * 2])} (${kindWord[got]}).`) }
      return same(rest.filter((_, i) => i % 2 === 1 || i === pairs * 2))
    }
    case 'IFERROR': return same(args)
    case 'ISBLANK': wording(0); return 'bool'
    case 'WEEKDAY': want(0, 'date'); want(1, 'number'); return 'number'
    case 'ISOWEEKNUM': want(0, 'date'); return 'number'
    case 'NETWORKDAYS': want(0, 'date'); want(1, 'date'); return 'number'
    case 'WORKDAY': want(0, 'date'); want(1, 'number'); return 'date'
  }
}

export type Inner = number | string | boolean | { day: number }
export interface CallContext {
  run: (node: FormulaNode) => Inner
  asText: (value: Inner) => string
  empty: (node: FormulaNode) => boolean // a column of the row that holds nothing
  compare: (a: Inner, b: Inner) => number
  date: (day: number) => { day: number } // refuses a day beyond the calendar
}
// The longest text a function makes (Excel's limit for a cell), so nested functions cannot make an endless one.
export const maxFunctionText = 32_767
// Fifteen digits, as Excel calculates with: 4.35 * 100 is 435, not 434.99999999999994.
const digits15 = (value: number) => Number(value.toPrecision(15))
function roundAt(value: number, places: number, how: (scaled: number) => number): number {
  if (Math.abs(places) > 15) return rowFail('the number of decimals is not between -15 and 15')
  const factor = 10 ** Math.abs(places), size = Math.abs(value)
  const scaled = digits15(places < 0 ? size / factor : size * factor), whole = how(scaled)
  return (Math.sign(value) * (places < 0 ? whole * factor : whole / factor)) || 0
}
// Days from Monday 29 December 1969; weekdays before a day, and the day of the nth weekday.
const monday = 3, mod = (a: number, b: number) => ((a % b) + b) % b
const weekdaysBefore = (day: number) => Math.floor((day + monday) / 7) * 5 + Math.min(mod(day + monday, 7), 5)
const weekdayAt = (nth: number) => Math.floor(nth / 5) * 7 + mod(nth, 5) - monday
function isoWeek(day: number): number {
  const thursday = day - mod(day + monday, 7) + 3, year = new Date(thursday * 86_400_000).getUTCFullYear(), start = new Date(0)
  start.setUTCFullYear(year, 0, 1)
  return Math.floor((thursday - start.getTime() / 86_400_000) / 7) + 1
}
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const formatHelp = (format: string, kind: FormulaType) => `TEXT does not know the format "${format}" for ${kindWord[kind]}: use ${kind === 'number' ? '"0", "0.00", "#,##0", "#,##0.00", "0%" or "000"' : 'yyyy, yy, mmmm, mmm, mm, m, dddd, ddd, dd and d, such as "dd mmm yyyy"'}.`
const numberFormat = (format: string) => /^(#,##0|0{1,15})(?:\.(0{1,10}))?(%?)$/.exec(format)
const dateFormat = (format: string) => /^(?:yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d|[ ./,-])+$/i.test(format) && /[ymd]/i.test(format) ? format : null
function written(value: Inner, format: string): string {
  if (typeof value === 'number') {
    const found = numberFormat(format)
    if (!found) return rowFail(formatHelp(format, 'number'))
    const [, whole, decimals = '', percent] = found, size = roundAt(percent ? digits15(value * 100) : value, decimals.length, (scaled) => Math.floor(scaled + 0.5))
    if (Math.abs(size) >= 1e21) return rowFail('the number is too large to write')
    const [before, after] = Math.abs(size).toFixed(decimals.length).split('.')
    return `${size < 0 ? '-' : ''}${whole === '#,##0' ? before.replace(/\B(?=(\d{3})+$)/g, ',') : before.padStart(whole.length, '0')}${after ? `.${after}` : ''}${percent}`
  }
  if (typeof value !== 'object') return rowFail('TEXT writes a number or a date')
  if (!dateFormat(format)) return rowFail(formatHelp(format, 'date'))
  const at = new Date(value.day * 86_400_000), y = at.getUTCFullYear(), m = at.getUTCMonth(), d = at.getUTCDate(), two = (n: number) => String(n).padStart(2, '0')
  const parts: Record<string, string> = { yyyy: String(y).padStart(4, '0'), yy: two(y % 100), mmmm: months[m], mmm: months[m].slice(0, 3), mm: two(m + 1), m: String(m + 1), dddd: weekdays[at.getUTCDay()], ddd: weekdays[at.getUTCDay()].slice(0, 3), dd: two(d), d: String(d) }
  return format.replace(/yyyy|yy|mmmm|mmm|mm|m|dddd|ddd|dd|d/gi, (piece) => parts[piece.toLowerCase()])
}
function numberOf(text: string): number {
  const found = /^([+-]?)(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*(%?)$/.exec(text.trim())
  if (!found || (!found[2] && !found[3])) return rowFail(text.trim() ? `“${text.trim().slice(0, 60)}” is not a number` : 'the text is empty')
  return Number(`${found[1]}${(found[2] ?? '0').replace(/,/g, '')}${found[3] ?? ''}`) / (found[4] ? 100 : 1)
}

export function runCall(node: CallNode, context: CallContext): Inner {
  const { name, args } = node, { run, asText, empty, compare } = context
  const num = (i: number) => { const value = run(args[i]); return typeof value === 'number' ? value : rowFail('a part is not a number') }
  const day = (i: number) => { const value = run(args[i]); return typeof value === 'object' ? value.day : rowFail('a part is not a date') }
  const text = (i: number) => asText(run(args[i]))
  const kept = (value: string) => value.length > maxFunctionText ? rowFail('the text is too long') : value
  // The parts of SUM, AVERAGE, MIN and MAX that hold something.
  const filled = () => { const found = args.filter((arg) => !empty(arg)); return found.length ? found.map(run) : rowFail(args.length === 1 ? 'the column is empty' : 'every part is empty') }
  const numbers = () => filled().map((value) => typeof value === 'number' ? value : rowFail('a part is not a number'))
  const characters = (i: number, least = 0) => { const n = i < args.length ? Math.trunc(num(i)) : 1; return n < least ? rowFail(least ? 'the start is below 1' : 'the number of characters is below 0') : n }
  switch (name) {
    case 'ROUND': return roundAt(num(0), Math.trunc(num(1)), (scaled) => Math.floor(scaled + 0.5))
    case 'ROUNDUP': return roundAt(num(0), Math.trunc(num(1)), Math.ceil)
    case 'ROUNDDOWN': return roundAt(num(0), Math.trunc(num(1)), Math.floor)
    case 'INT': return Math.floor(digits15(num(0)))
    case 'ABS': return Math.abs(num(0))
    case 'MOD': { const a = num(0), b = num(1); return b === 0 ? rowFail('division by zero') : digits15(a - b * Math.floor(digits15(a / b))) || 0 }
    case 'SUM': return numbers().reduce((sum, value) => sum + value, 0)
    case 'AVERAGE': { const values = numbers(); return values.reduce((sum, value) => sum + value, 0) / values.length }
    case 'MIN': return filled().reduce((best, value) => compare(value, best) < 0 ? value : best)
    case 'MAX': return filled().reduce((best, value) => compare(value, best) > 0 ? value : best)
    // Characters, not halves of an emoji.
    case 'LEFT': return Array.from(text(0)).slice(0, characters(1)).join('')
    case 'RIGHT': { const all = Array.from(text(0)); return all.slice(Math.max(0, all.length - characters(1))).join('') }
    case 'MID': { const start = characters(1, 1) - 1; return Array.from(text(0)).slice(start, start + characters(2)).join('') }
    case 'LEN': return Array.from(text(0)).length
    case 'SEARCH': {
      const find = Array.from(text(0).toLowerCase()).join(''), within = Array.from(text(1)), start = characters(2, 1) - 1
      const at = within.slice(start).join('').toLowerCase().indexOf(find)
      return at < 0 || start > within.length ? rowFail(`“${text(0).slice(0, 60)}” is not in the text`) : start + Array.from(within.slice(start).join('').toLowerCase().slice(0, at)).length + 1
    }
    case 'SUBSTITUTE': {
      const all = text(0), old = text(1), fresh = text(2), pieces = old ? all.split(old) : [all]
      if (args.length > 3) {
        const which = Math.trunc(num(3))
        if (which < 1) return rowFail('the one to replace is below 1')
        return which >= pieces.length ? all : kept(`${pieces.slice(0, which).join(old)}${fresh}${pieces.slice(which).join(old)}`)
      }
      if (all.length + (pieces.length - 1) * (fresh.length - old.length) > maxFunctionText) return rowFail('the text is too long')
      return pieces.join(fresh)
    }
    case 'TRIM': return text(0).trim().replace(/\s+/g, ' ')
    case 'UPPER': return kept(text(0).toUpperCase())
    case 'LOWER': return kept(text(0).toLowerCase())
    case 'TEXT': return written(run(args[0]), text(1))
    case 'TEXTJOIN': {
      const skip = args[1].k === 'flag' && args[1].v, texts = args.slice(2).map((arg) => empty(arg) ? '' : asText(run(arg)))
      return kept((skip ? texts.filter(Boolean) : texts).join(text(0)))
    }
    case 'VALUE': { const value = run(args[0]); return typeof value === 'number' ? value : numberOf(asText(value)) }
    case 'IFS': {
      for (let i = 0; i < args.length; i += 2) if (run(args[i]) === true) return run(args[i + 1])
      return rowFail('no condition of IFS is true')
    }
    case 'SWITCH': {
      const value = run(args[0]), rest = args.slice(1)
      for (let i = 0; i + 1 < rest.length; i += 2) if (compare(value, run(rest[i])) === 0) return run(rest[i + 1])
      return rest.length % 2 ? run(rest[rest.length - 1]) : rowFail(`SWITCH has no match for “${asText(value).slice(0, 60)}”`)
    }
    // Only a row without a value: a formula that is not valid stays refused.
    case 'IFERROR': {
      try { const value = run(args[0]); if (typeof value !== 'number' || Number.isFinite(value)) return value } catch (failure) { if (!(failure instanceof RowError)) throw failure }
      return run(args[1])
    }
    case 'ISBLANK': return empty(args[0]) || asText(run(args[0])).trim() === ''
    case 'WEEKDAY': {
      const at = mod(day(0) + monday, 7), type = args.length > 1 ? Math.trunc(num(1)) : 1
      return type === 1 ? (at + 1) % 7 + 1 : type === 2 ? at + 1 : type === 3 ? at : rowFail('the type of WEEKDAY must be 1, 2 or 3')
    }
    case 'ISOWEEKNUM': return isoWeek(day(0))
    case 'NETWORKDAYS': { const a = day(0), b = day(1); return a <= b ? weekdaysBefore(b + 1) - weekdaysBefore(a) : weekdaysBefore(b) - weekdaysBefore(a + 1) }
    case 'WORKDAY': {
      const start = day(0), days = Math.trunc(num(1))
      if (Math.abs(days) > 4_000_000) return rowFail('the date is out of range')
      return context.date(!days ? start : weekdayAt(days > 0 ? weekdaysBefore(start + 1) + days - 1 : weekdaysBefore(start) + days))
    }
  }
}
