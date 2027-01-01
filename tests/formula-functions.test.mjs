import test from 'node:test'
import assert from 'node:assert/strict'
import { compileFormula, evaluateFormula, formulaContext, formulaFromStored, formulaToStored, maxFormulaDepth } from '../src/onDemandFormula.ts'
import { formulaFunctions } from '../src/formulaFunctions.ts'
import { lookupPagesOf, usesLookup } from '../src/formulaLookups.ts'

// OND-202…OND-206, QFC-20 (unit level): the functions of a Formula column. Synthetic data only.
const columns = [['title', 'Title', 'text'], ['a', 'A', 'number'], ['b', 'B', 'number'], ['none', 'None', 'number'], ['cost', 'Cost', 'currency'], ['start', 'Start', 'date'], ['end', 'End', 'date'], ['noDate', 'No date', 'date'], ['tags', 'Tags', 'multi'], ['blank', 'Blank', 'text']].map(([id, name, type]) => ({ id, name, type }))
const row = { cells: { title: '  DP | Dose  Planning | v4.2 ', a: '7.25', b: '-3', cost: '1250.5 EUR', start: '2026-12-24', end: '2027-01-04', tags: ['X', 'Y'] } }
const risks = { id: 'risks', name: 'Risks', columns: [{ id: 's', name: 'Status', type: 'dropdown' }, { id: 'o', name: 'Owner', type: 'multi' }, { id: 'h', name: 'Hours', type: 'number' }, { id: 'c', name: 'Cost', type: 'currency' }, { id: 'd', name: 'Due', type: 'date' }, { id: 't', name: 'Topic', type: 'text' }, { id: 'f', name: 'Double', type: 'formula', formula: '{h} * 2' }],
  rows: [
    { id: '1', cells: { s: 'Open', o: ['Asha Rao', 'Ben Ito'], h: '4', c: '100 EUR', d: '2026-11-30', t: 'Late * parts' } },
    { id: '2', cells: { s: 'open', o: ['Ben Ito'], h: '6.5', c: '50 USD', d: '2026-12-10', t: 'Late tests' } },
    { id: '3', cells: { s: 'Closed', o: ['Asha Rao'], h: '', c: '25 EUR', d: '', t: '' } },
    { id: '4', hidden: { by: 'x', at: '2026-11-01' }, cells: { s: 'Open', o: ['Asha Rao'], h: '99', c: '9 EUR', d: '2026-12-10', t: 'hidden' } }] }
const lookups = lookupPagesOf([risks], true), today = '2026-12-26'
const value = (formula, pages = lookups) => { const done = compileFormula(formula, columns, undefined, pages); assert.ok(done.ok, `${formula}: ${done.error}`); const got = evaluateFormula(done.ast, row, columns, today, formulaContext(columns, today, pages)); return got.error ? `! ${got.error}` : got.value.value }
const refused = (formula) => { const done = compileFormula(formula, columns, undefined, lookups); assert.equal(done.ok, false, formula); return done.error }
const all = (cases) => { for (const [formula, wanted] of cases) assert.deepEqual(value(formula), wanted, formula) }

test('OND-202: the number functions give the Excel values; an empty column is left out of SUM, AVERAGE, MIN and MAX (TC-OND-203)', () => {
  all([['ROUND(2.5, 0)', 3], ['ROUND(-2.5, 0)', -3], ['ROUND(1.005, 2)', 1.01], ['ROUND(1234.5, -2)', 1200], ['ROUND([A], 1)', 7.3], ['ROUNDUP(3.2, 0)', 4], ['ROUNDUP(-3.2, 0)', -4], ['ROUNDUP(0.1 + 0.2, 1)', 0.3], ['ROUNDDOWN(-3.9, 0)', -3], ['ROUNDDOWN(1299, -2)', 1200],
    ['INT(-3.2)', -4], ['INT(4.35 * 100)', 435], ['ABS([B])', 3], ['MOD(10, 3)', 1], ['MOD(-10, 3)', 2], ['MOD(10, -3)', -2], ['MOD(1, 0.1)', 0], ['MOD(3, 0)', '! division by zero'],
    ['MIN([A], [B], [None])', -3], ['MAX([A], [B], [None])', 7.25], ['MAX([Start], [End], [No date])', '2027-01-04'], ['MIN([End], TODAY())', '2026-12-26'], ['SUM([A], [B], [None], 1)', 5.25], ['AVERAGE([A], [None], 0.75)', 4], ['SUM([Cost], 1)', 1251.5],
    ['SUM([None])', '! the column is empty'], ['MAX([None], [None])', '! every part is empty'], ['ROUND([None], 1)', '! “None” is empty'], ['ROUND(1, 99)', '! the number of decimals is not between -15 and 15']])
  assert.match(refused('SUM([Title])'), /SUM needs a number inside its brackets: “\[Title\]” is text/)
  assert.match(refused('MIN([A], [Start])'), /MIN needs a number second: “\[Start\]” is a date/)
  assert.match(refused('ROUND([A])'), /ROUND needs 2 parts: ROUND\(number, decimals\)/)
  assert.match(refused('MIN()'), /MIN needs at least 1 part/)
})

test('OND-202: the text functions give the Excel values, count characters and never make an endless text (TC-OND-204)', () => {
  all([['LEFT("Release", 3)', 'Rel'], ['LEFT("Release")', 'R'], ['RIGHT("Release", 99)', 'Release'], ['RIGHT("Release", 0)', ''], ['MID("DP v4.2", 4, 99)', 'v4.2'], ['MID("DP", 9, 2)', ''], ['LEN("😀ab")', 3], ['LEFT("😀ab", 2)', '😀a'], ['LEFT([A], 3)', '7.2'], ['LEFT([Start], 4)', '2026'],
    ['SEARCH("PLAN", "Dose planning")', 6], ['SEARCH("e", "Release", 3)', 4], ['SEARCH("?", "a?")', 2], ['SEARCH("z", "Dose")', '! “z” is not in the text'], ['SEARCH("a", "a", 0)', '! the start is below 1'],
    ['SUBSTITUTE("a-b-c", "-", "+")', 'a+b+c'], ['SUBSTITUTE("a-b-c", "-", "+", 2)', 'a-b+c'], ['SUBSTITUTE("a-b", "-", "+", 5)', 'a-b'], ['SUBSTITUTE("AbA", "a", "x")', 'AbA'], ['SUBSTITUTE("ab", "", "x")', 'ab'],
    ['TRIM([Title])', 'DP | Dose Planning | v4.2'], ['UPPER("dose")', 'DOSE'], ['LOWER("DoSe")', 'dose'], ['VALUE(" 1,234.5 ")', 1234.5], ['VALUE("12%")', 0.12], ['VALUE("4 EUR")', '! “4 EUR” is not a number'], ['VALUE("")', '! the text is empty'], ['VALUE("1e5")', '! “1e5” is not a number'],
    ['TEXTJOIN(", ", TRUE, [Tags], [Blank], [None], [A])', 'X, Y, 7.25'], ['TEXTJOIN("|", FALSE, "a", [No date], "b")', 'a||b'],
    ['TEXT(1234.565, "#,##0.00")', '1,234.57'], ['TEXT(-0.4, "0")', '0'], ['TEXT(7, "000")', '007'], ['TEXT(0.256, "0.0%")', '25.6%'], ['TEXT(-1234, "#,##0")', '-1,234'], ['TEXT([Start], "dd mmm yyyy")', '24 Dec 2026'], ['TEXT([Start], "dddd d/m/yy")', 'Thursday 24/12/26'], ['TEXT([Start], "mmmm yyyy")', 'December 2026']])
  assert.match(value(`SUBSTITUTE(SUBSTITUTE(SUBSTITUTE("${'a'.repeat(60)}", "a", "${'a'.repeat(60)}"), "a", "${'a'.repeat(60)}"), "a", "b")`), /the text is too long/)
  assert.match(refused('TEXT([A], "dd mmm")'), /TEXT does not know the format "dd mmm" for a number/)
  assert.match(refused('TEXT([Start], "0.00")'), /for a date: use yyyy/)
  assert.match(refused('TEXTJOIN(",", "x", "y")'), /TRUE \(leave out empty texts\) or FALSE/)
  assert.match(refused('LEN([A] > 1)'), /LEN works on text, numbers and dates/)
})

test('OND-203: IFS, SWITCH, IFERROR and ISBLANK choose a value; a formula that is not valid is never hidden by IFERROR (TC-OND-205)', () => {
  all([['IFS([A] > 10, "High", [A] > 5, "Medium", TRUE, "Low")', 'Medium'], ['IFS([A] > 10, 1)', '! no condition of IFS is true'], ['IFS(TRUE, 1, [None] > 1, 2)', 1],
    ['SWITCH("open", "Closed", 1, "Open", 2, 3)', 2], ['SWITCH([A], 1, "one", "other")', 'other'], ['SWITCH([A], 1, "one")', '! SWITCH has no match for “7.25”'],
    ['IFERROR([A] / 0, 0)', 0], ['IFERROR([None], 5)', 5], ['IFERROR([A], 5)', 7.25], ['IFERROR(SEARCH("z", [Title]), 0)', 0],
    ['IF(ISBLANK([None]), "empty", "filled")', 'empty'], ['IF(ISBLANK([Title]), "empty", "filled")', 'filled'], ['IF(ISBLANK([Blank]), 1, 2)', 1]])
  assert.match(refused('IFERROR([Gone], 0)'), /\[Gone\] is not a column/)
  assert.match(refused('IFERROR(COUNTIFS("Nope", "A", 1), 0)'), /“Nope” is not an On-Demand page/)
  assert.match(refused('IFERROR([A], "x")'), /IFERROR gives a number in one case and text in the other/)
  assert.match(refused('IFS([A] > 1, 1, [B])'), /IFS needs a value after each condition/)
  assert.match(refused('IFS([A], 1)'), /IFS needs a condition before each value/)
  assert.match(refused('SWITCH([A], "x", 1)'), /SWITCH compares “\[A\]” \(a number\) with “"x"” \(text\)/)
  assert.match(refused('ISBLANK([A])'), /gives a condition/)
})

test('OND-204: the working-day functions agree with a count day by day, in both directions (TC-OND-206)', () => {
  all([['WEEKDAY([Start])', 5], ['WEEKDAY([Start], 2)', 4], ['WEEKDAY([Start], 3)', 3], ['WEEKDAY([Start], 9)', '! the type of WEEKDAY must be 1, 2 or 3'], ['ISOWEEKNUM(DATE(2027, 1, 3))', 53], ['ISOWEEKNUM(DATE(2025, 12, 29))', 1], ['ISOWEEKNUM(DATE(1, 1, 1))', 1],
    ['NETWORKDAYS([Start], [End])', 8], ['NETWORKDAYS([End], [Start])', -8], ['NETWORKDAYS(DATE(2026, 12, 26), DATE(2026, 12, 27))', 0], ['WORKDAY([Start], 1.9)', '2026-12-25'], ['WORKDAY([Start], 2)', '2026-12-28'], ['WORKDAY(DATE(2026, 12, 26), 0)', '2026-12-26'], ['WORKDAY(DATE(2026, 12, 26), -1)', '2026-12-25'], ['WORKDAY([Start], 1000000000)', '! the date is out of range']])
  const iso = (n) => new Date(n * 86_400_000).toISOString().slice(0, 10), date = (n) => `DATE(${iso(n).split('-').map(Number).join(', ')})`, work = (n) => ![0, 6].includes(new Date(n * 86_400_000).getUTCDay())
  for (const from of [-9, -2, 0, 1, 2, 3, 20_811, 20_812, 20_813]) for (const span of [-15, -8, -7, -6, -1, 0, 1, 5, 6, 7, 13]) {
    let count = 0
    for (let n = Math.min(from, from + span); n <= Math.max(from, from + span); n++) if (work(n)) count++
    assert.equal(value(`NETWORKDAYS(${date(from)}, ${date(from + span)})`) + 0, (span < 0 ? -count : count) + 0, `${iso(from)} ${span}`)
    let at = from
    for (let left = Math.abs(span); left;) { at += Math.sign(span); if (work(at)) left-- }
    assert.equal(value(`WORKDAY(${date(from)}, ${span})`), iso(at), `${iso(from)} ${span}`)
  }
  assert.match(refused('NETWORKDAYS([Start], [End], [End])'), /NETWORKDAYS needs 2 parts.*Holidays cannot be given/)
})

test('OND-205: COUNTIFS, SUMIFS and AVERAGEIFS total the rows of another page that match; hidden rows left out, currencies never mixed (TC-OND-207)', () => {
  all([['COUNTIFS("risks", "status", "OPEN")', 2], ['COUNTIFS("Risks", "Status", "Open", "Owner", "Asha Rao")', 1], ['COUNTIFS("Risks", "Owner", "Ben Ito")', 2], ['COUNTIFS("Risks", "Owner", "<>Ben Ito")', 1], ['COUNTIFS("Risks", "Status", "Nothing")', 0],
    ['COUNTIFS("Risks", "Hours", ">=" & 4)', 2], ['COUNTIFS("Risks", "Hours", 6.5)', 1], ['COUNTIFS("Risks", "Hours", "")', 1], ['COUNTIFS("Risks", "Hours", "<>")', 2], ['COUNTIFS("Risks", "Due", "<" & TODAY(), "Due", ">2026-12-01")', 1], ['COUNTIFS("Risks", "Due", DATE(2026, 12, 10))', 1],
    ['COUNTIFS("Risks", "Topic", "late*")', 2], ['COUNTIFS("Risks", "Topic", "*~* p?rts")', 1], ['COUNTIFS("Risks", "Topic", "<>late*")', 1], ['COUNTIFS("Risks", "Hours", ">x")', '! “x” is not a number, as “Hours” of “Risks” is'], ['COUNTIFS("Risks", "Hours", ">")', '! there is nothing after >'],
    ['SUMIFS("Risks", "Hours", "Status", "Open")', 10.5], ['SUMIFS("Risks", "Hours", "Status", "Nothing")', 0], ['SUMIFS("Risks", "Cost", "Owner", "Asha Rao")', 125], ['SUMIFS("Risks", "Cost", "Status", "Open")', '! the rows of “Risks” have more than one currency (EUR, USD)'],
    ['AVERAGEIFS("Risks", "Hours", "Status", "<>Nothing")', 5.25], ['AVERAGEIFS("Risks", "Hours", "Status", "Closed")', '! no row of “Risks” matches']])
  assert.match(refused('COUNTIFS("Risks", "Nope", 1)'), /“Nope” is not a column of “Risks”/)
  assert.match(refused('COUNTIFS("Risks", "Double", 1)'), /is a Formula column/)
  assert.match(refused('COUNTIFS("Risks", "Status")'), /COUNTIFS needs a match after each column/)
  assert.match(refused('SUMIFS("Risks", "Status", "Status", "Open")'), /SUMIFS adds a Number or Currency column: “Status” of “Risks” is text/)
  assert.match(compileFormula('COUNTIFS("Risks", "Status", "Open")', columns).error, /cannot look in an On-Demand page here/)
  assert.ok(['countifs ("a"', 'SUMIFS(', 'AverageIfs('].every(usesLookup))
})

test('OND-205: totals stay fast — 5,000 rows over a page of 5,000 rows, and a match of many * (TC-OND-207)', () => {
  const page = { id: 'big', name: 'Big', columns: [{ id: 'n', name: 'Name', type: 'text' }, { id: 'd', name: 'Due', type: 'date' }], rows: Array.from({ length: 5000 }, (_, i) => ({ id: String(i), cells: { n: `Item ${i}`, d: `2026-${String(i % 12 + 1).padStart(2, '0')}-15` } })) }
  const pages = lookupPagesOf([page], true), done = compileFormula('COUNTIFS("Big", "Name", [Title]) + COUNTIFS("Big", "Due", ">=2026-06-01")', columns, undefined, pages), context = formulaContext(columns, today, pages), started = performance.now()
  for (let i = 0; i < 5000; i++) assert.equal(evaluateFormula(done.ast, { cells: { title: `item ${i}` } }, columns, today, context).value.value, 2916)
  assert.ok(performance.now() - started < 8000, `${Math.round(performance.now() - started)} ms`)
  const slow = lookupPagesOf([{ ...page, rows: [{ id: '1', cells: { n: 'a'.repeat(2000) } }] }], true), at = performance.now()
  assert.equal(value(`COUNTIFS("Big", "Name", "${'*a'.repeat(200)}*b")`, slow), 0)
  assert.ok(performance.now() - at < 1000)
})

test('OND-206: every function of the list is known, has an example that is valid, and nests without the work doubling (TC-OND-208)', () => {
  assert.equal(Object.keys(formulaFunctions).length, 47)
  const names = new Set(Object.values(formulaFunctions).flatMap(({ example }) => [...example.matchAll(/\[([^\]]+)\]/g)].map((found) => found[1])))
  const dates = new Set(['Due', 'Closed on', 'Validation date', 'Start', 'End']), texts = new Set(['Title', 'Number', 'Stream', 'State', 'Name', 'Product', 'Version'])
  const listed = [...names].map((name) => ({ id: name, name, type: dates.has(name) ? 'date' : texts.has(name) ? 'text' : 'number' }))
  const page = (name, cols) => ({ id: name, name, columns: cols.map(([title, type]) => ({ id: title, name: title, type })), rows: [] })
  const pages = lookupPagesOf([page('Resource Mapping', [['Platform', 'text'], ['QE', 'text']]), page('Risks', [['Status', 'text'], ['Owner', 'text']]), page('CoNQ', [['Hours', 'number'], ['Product', 'text'], ['Date', 'date']])], true)
  for (const [name, info] of Object.entries(formulaFunctions)) {
    assert.ok(info.syntax.startsWith(`${name}(`), name)
    const example = compileFormula(info.example, listed, undefined, pages)
    assert.ok(example.ok, `${name}: ${example.error}`)
    assert.equal(formulaFromStored(formulaToStored(info.example, listed), listed), info.example)
    assert.match(compileFormula(name, listed).error, /needs its parts in brackets/)
  }
  const started = performance.now()
  for (const name of ['MIN', 'VALUE', 'IFERROR']) { const deep = maxFormulaDepth - 2, open = `${name}(`, close = name === 'IFERROR' ? ', 0)' : ')'; assert.equal(compileFormula(open.repeat(deep / 2) + '1' + close.repeat(deep / 2), columns).ok, true, name) }
  assert.ok(performance.now() - started < 500)
})
