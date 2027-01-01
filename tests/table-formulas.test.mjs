import test from 'node:test'
import assert from 'node:assert/strict'
import { readFields } from '../src/azureRead.ts'
import { assertCanChangeTableFormulas, setTableFormulasGuard, tableFormulasBlockedText } from '../src/accessSave.ts'
import { tableCsv, tableSheet } from '../src/tableDefaults.ts'
import { readXlsx, unzip, writeXlsx } from '../src/xlsx.ts'
import { readFileSync } from 'node:fs'
import { compileFormula, formulaCell, formulaContext, formulaFromStored, formulaText, localToday } from '../src/onDemandFormula.ts'
import { calendarDate, emptyTableFormulas, engineColumns, engineId, formulaTable, inferType, keyPattern, maxColumns, mergeTableFormulasText, parseTableFormulas, removalProblem, secretProblem, serializeTableFormulas, setupError, tableKey, withTable } from '../src/tableFormulas.ts'

// QFC-01…QFC-18 (unit level). Synthetic data only.
const today = '2026-12-12'
const setup = (id, name, formula, description) => ({ id, name, formula, ...(description ? { description } : {}) })
const raw = [
  { id: 'System.Id', name: 'ID', value: (row) => row.id },
  { id: 'System.Title', name: 'Title', value: (row) => row.title },
  { id: 'System.State', name: 'State', value: (row) => row.state },
  { id: 'Custom.Qty', name: 'Quantity', value: (row) => row.qty },
  { id: 'Custom.Price', name: 'Price', value: (row) => row.price },
  { id: 'Custom.Due', name: 'Due', value: (row) => row.due },
  { id: 'Custom.Done', name: 'Done', value: (row) => row.done },
]
const rows = [
  { id: 1, title: 'Label misprint', state: 'Closed', qty: 4, price: 12.5, due: '2026-11-02T00:00:00Z', done: '2026-11-12' },
  { id: 2, title: '=cmd|calc', state: 'Active', qty: 3, price: 2, due: '2026-12-01T12:00:00Z', done: '' },
  { id: 3, title: 'Third', state: 'Active', qty: '', price: 1, due: '', done: '' },
]

test('QFC-07 a column has one type from the values the table holds: Number, Date or Text', () => {
  assert.equal(inferType([1, 2.5, null, '']), 'number')
  assert.equal(inferType(['2026-11-02T00:00:00Z', '2026-11-03', '']), 'date')
  assert.equal(inferType([1, '2026-11-02']), 'text')
  assert.equal(inferType(['Closed', 'Active']), 'text')
  assert.equal(inferType([]), 'text')
  assert.equal(inferType(['', null, undefined]), 'text')
  assert.equal(inferType(['2026-13-45T00:00:00Z']), 'text')
  const model = formulaTable(raw, rows, [], today)
  assert.deepEqual(model.base.map((column) => column.type), ['number', 'text', 'text', 'number', 'number', 'date', 'date'])
})

test('QFC-07 a column without values has the type Azure DevOps declares; its values decide once there are some', () => {
  assert.equal(inferType([], 'date'), 'date')
  assert.equal(inferType(['', null], 'number'), 'number')
  assert.equal(inferType(['none'], 'number'), 'text')
  assert.equal(inferType([3], 'date'), 'number')
  const columns = [{ id: 'Custom.Cost', name: 'Cost', value: (row) => row.cost, declared: 'number' }, { id: 'Custom.Note', name: 'Note', value: (row) => row.note }]
  const model = formulaTable(columns, [{ id: 1 }, { id: 2 }], [{ id: 'f1', name: 'Double', formula: '{Custom.Cost} * 2' }, { id: 'f2', name: 'Wrong', formula: '{Custom.Note} * 2' }], today)
  assert.equal(model.problems.get('f1'), undefined)
  assert.ok(model.problems.get('f2'))
})

test('QFC-07 the field list gives the names and which fields hold numbers or dates, in one request', async () => {
  const calls = []
  const list = [['Custom.Cost', 'Cost', 'double'], ['Custom.Count', 'Count', 'integer'], ['Custom.Level', 'Level', 'picklistInteger'], ['System.DueDate', 'Due Date', 'dateTime'], ['System.Title', 'Title', 'string'], ['Custom.Done', 'Done', 'boolean']]
  const read = await readFields({ organization: 'example', project: 'Labels', team: '' }, 'pat', async (request) => { calls.push(request.operation); return { value: list.map(([referenceName, name, type]) => ({ referenceName, name, type })) } })
  assert.deepEqual(calls, ['fields'])
  assert.equal(read.names['System.Title'], 'Title')
  assert.deepEqual(read.types, { 'Custom.Cost': 'number', 'Custom.Count': 'number', 'Custom.Level': 'number', 'System.DueDate': 'date' })
  assert.deepEqual(await readFields({ organization: 'example', project: 'Labels', team: '' }, 'pat', async () => { throw new Error('refused') }), { names: {}, types: {} })
})

test('QFC-07 a date-time is the calendar date the viewer sees; a plain date stays as it is', () => {
  assert.equal(calendarDate('2026-11-12'), '2026-11-12')
  assert.equal(calendarDate('2026-11-02T12:00:00Z'), localToday(new Date('2026-11-02T12:00:00Z')))
})

test('QFC-02 the same formula gives the same result as an On-Demand Formula column (parity)', () => {
  const formulas = ['[Quantity] * [Price]', '[Price] / ([Quantity] - 3)', 'IF([State] = "Closed", "Done", "Open")', '[Done] - [Due]', 'EDATE([Due], 2)', 'YEAR([Due]) & "-" & MONTH([Due])', 'DATEDIF([Due], [Done], "D")', 'IF(AND([Quantity] > 3, [Price] > 10), "big", "small")', '[Title] & "!"', 'EOMONTH([Done], 0) + 1', '[Quantity] * [Title]', '[Nope] + 1', '[Quantity] +']
  const odColumns = raw.map((column, index) => ({ id: `c${index}`, name: column.name, type: model0types[index], options: [], required: false }))
  for (const text of formulas) {
    const own = formulaTable(raw, rows, [setup('a', 'Result', text)], today)
    const odList = [...odColumns, { id: 'f', name: 'Result', type: 'formula', options: [], required: false, formula: text }]
    const context = formulaContext(odList, today)
    rows.forEach((row) => {
      const cells = Object.fromEntries(raw.flatMap((column, index) => { const v = column.value(row); return v === '' || v == null ? [] : [[`c${index}`, model0types[index] === 'date' ? calendarDate(String(v)) : String(v)]] }))
      const expected = formulaCell(odList.at(-1), { cells }, context), got = own.valueOf(row, 'a')
      assert.deepEqual(got, expected, `${text} on row ${row.id}`)
    })
  }
})
const model0types = formulaTable(raw, rows, [], today).base.map((column) => column.type)

test('QFC-02 / QFC-10 a row that cannot be computed gives "—" with the reason; the table never stops', () => {
  const model = formulaTable(raw, rows, [setup('a', 'Total', '[Quantity] * [Price]'), setup('b', 'Late', '[Done] - [Due]')], today)
  assert.equal(formulaText(model.valueOf(rows[0], 'a')), '50')
  assert.match(model.valueOf(rows[2], 'a').error, /empty/)
  assert.ok(model.valueOf(rows[1], 'b').error)
  assert.equal(formulaText(model.valueOf(rows[0], 'b')), '10')
  assert.equal(model.resultType('a'), 'number')
  assert.equal(model.resultType('b'), 'number')
  const division = formulaTable(raw, rows, [setup('a', 'Ratio', '[Price] / ([Quantity] - 3)')], today)
  assert.match(division.valueOf(rows[1], 'a').error, /zero|divi/i)
  assert.equal(formulaText(division.valueOf(rows[0], 'a')), '12.5')
})

test('QFC-07 a Text column used as a number is refused with the reason of OND-148, never converted', () => {
  const model = formulaTable(raw, rows, [setup('a', 'Bad', '[Title] * 2')], today)
  assert.match(model.problems.get('a'), /works on numbers only: “\[Title\]” is text/)
  assert.match(model.valueOf(rows[0], 'a').error, /numbers only/)
  assert.equal(model.resultType('a'), null)
})

test('QFC-07 a formula can use other Formula columns, hidden or not; the stored form uses ids', () => {
  const model = formulaTable(raw, rows, [setup('a', 'Total', '{Custom.Qty} * {Custom.Price}'), setup('b', 'Double', `{${engineId('a')}} * 2`)], today)
  assert.equal(formulaText(model.valueOf(rows[0], 'b')), '100')
  assert.equal(formulaFromStored('{Custom.Qty} * 2', model.columns), '[Quantity] * 2')
  // a renamed query column keeps the stored formula working (the id is the reference name)
  const renamed = formulaTable(raw.map((column) => column.id === 'Custom.Qty' ? { ...column, name: 'Amount' } : column), rows, [setup('a', 'Total', '{Custom.Qty} * {Custom.Price}')], today)
  assert.equal(formulaText(renamed.valueOf(rows[0], 'a')), '50')
})

test('QFC-09 cycles, self reference, name clash, limits and removal are refused with a reason', () => {
  const base = formulaTable(raw, rows, [], today).base
  assert.match(setupError(base, [setup('a', 'A', `{${engineId('a')}} + 1`)]), /own column/)
  assert.match(setupError(base, [setup('a', 'A', `{${engineId('b')}} + 1`), setup('b', 'B', `{${engineId('a')}} + 1`)]), /cycle|each other/)
  assert.match(setupError(base, [setup('a', 'quantity ', '1')]), /also a column of the table/)
  assert.match(setupError(base, [setup('a', 'Same', '1'), setup('b', ' same', '2')]), /another Formula column/)
  assert.match(setupError(base, [setup('a', '', '1')]), /needs a name/)
  assert.match(setupError(base, [setup('a', 'x'.repeat(61), '1')]), /60 characters/)
  assert.match(setupError(base, [setup('a', 'A', '1', 'd'.repeat(201))]), /200 characters/)
  assert.match(setupError(base, [setup('a', 'A', '1'.repeat(1001))]), /longer than 1000/)
  assert.match(setupError(base, [setup('a', 'A', '')]), /no formula/)
  assert.match(setupError(base, Array.from({ length: maxColumns + 1 }, (_, index) => setup(`f${index}`, `C${index}`, '1'))), /at most 10/)
  assert.equal(setupError(base, Array.from({ length: maxColumns }, (_, index) => setup(`f${index}`, `C${index}`, '[Quantity] + 1'))), '')
  assert.match(setupError(base, [setup('a', 'A', '[Quantity] +')]), /“A”/)
  const two = [setup('a', 'Total', '{Custom.Qty} * 2'), setup('b', 'Double', `{${engineId('a')}} * 2`)]
  assert.match(removalProblem(base, two, 'a'), /used by “Double”/)
  assert.equal(removalProblem(base, two, 'b'), '')
})

test('QFC-09 a column added to the query later whose name a Formula column already has: the formula shows its warning, cells "—"', () => {
  const later = [...raw, { id: 'Custom.Total', name: 'Total', value: () => 1 }]
  const model = formulaTable(later, rows, [setup('a', 'Total', '{Custom.Qty} * 2')], today)
  assert.match(model.problems.get('a'), /now also a column of the query/)
  assert.ok(model.valueOf(rows[0], 'a').error)
})

test('QFC-06 the file is read strictly: other shapes are refused whole', () => {
  for (const text of ['not json', '[]', '{}', JSON.stringify({ schema: 2, kind: 'table-formulas', tables: {} }), JSON.stringify({ schema: 1, kind: 'shared-lists', tables: {} }), JSON.stringify({ schema: 1, kind: 'table-formulas' }), JSON.stringify({ schema: 1, kind: 'table-formulas', tables: [] })]) assert.throws(() => parseTableFormulas(text), /table-formulas|JSON/, text)
})

test('QFC-06 keys, ids and texts are checked; limits cut and are named; an invalid formula is kept', () => {
  const column = (n) => ({ id: `f${n}`, name: `Col ${n}`, formula: '1' })
  const text = JSON.stringify({ schema: 1, kind: 'table-formulas', tables: {
    'view-1/source': { columns: [{ id: 'a', name: 'Fine', formula: '[Nope] +' }, { id: 'a', name: 'Dup', formula: '1' }, { id: 'bad id!', name: 'Bad', formula: '1' }, { id: 'b', name: '  ', formula: '1' }, { id: 'c', name: 'N'.repeat(100), formula: 5, description: 'D'.repeat(300) }, { id: 'd', name: 'Ctl', formula: '1\u0000+\u00012' }] },
    'bad key!/source': { columns: [column(1)] },
    'many/source': { columns: Array.from({ length: 14 }, (_, index) => column(index)) },
    'empty/releases': { columns: [] },
  } })
  const file = parseTableFormulas(text)
  assert.deepEqual(Object.keys(file.tables).sort(), ['many/source', 'view-1/source'])
  const kept = file.tables['view-1/source']
  assert.deepEqual(kept.map((entry) => entry.id), ['a', 'c', 'd'])
  assert.equal(kept[0].formula, '[Nope] +')
  assert.equal(kept[1].name.length, 60)
  assert.equal(kept[1].formula, '')
  assert.equal(kept[1].description.length, 200)
  assert.equal(kept[2].formula, '1 + 2')
  assert.equal(file.tables['many/source'].length, 10)
  assert.ok(file.cut.some((note) => /many\/source/.test(note)))
  const tooMany = JSON.stringify({ schema: 1, kind: 'table-formulas', tables: Object.fromEntries(Array.from({ length: 105 }, (_, index) => [`v${String(index).padStart(3, '0')}/source`, { columns: [column(1)] }])) })
  const cut = parseTableFormulas(tooMany)
  assert.equal(Object.keys(cut.tables).length, 100)
  assert.ok(cut.cut.some((note) => /100 tables/.test(note)))
  const long = parseTableFormulas(JSON.stringify({ schema: 1, kind: 'table-formulas', tables: { 'v/source': { columns: [{ id: 'a', name: 'Long', formula: `1${'+1'.repeat(600)}` }] } } }))
  assert.ok(long.tables['v/source'][0].formula.length > 1000)
  const base = formulaTable(raw, rows, [], today).base
  assert.match(setupError(base, long.tables['v/source']), /longer than 1000/)
})

test('QFC-05 the file keeps only formulas, in one stable order; unchanged text is the same text; no PAT, email, value or row', () => {
  const file = withTable(withTable(emptyTableFormulas(), 'b/releases', [setup('x', 'Gap', '{booked} - {planned}', 'Hours over plan')]), 'a/source', [setup('y', 'Open', 'IF({System.State} = "Closed", "Done", "Open")')])
  const text = serializeTableFormulas(file)
  assert.equal(serializeTableFormulas(parseTableFormulas(text)), text)
  assert.deepEqual(Object.keys(JSON.parse(text).tables), ['a/source', 'b/releases'])
  assert.deepEqual(Object.keys(JSON.parse(text)), ['schema', 'kind', 'tables'])
  assert.deepEqual(Object.keys(JSON.parse(text).tables['b/releases'].columns[0]), ['id', 'name', 'formula', 'description'])
  const hostile = JSON.stringify({ schema: 1, kind: 'table-formulas', pat: 'secret-token', by: 'someone@example.com', tables: { 'v/source': { by: 'x@y.z', rows: [{ id: 1 }], columns: [{ id: 'a', name: 'A', formula: '1', token: 'abc', email: 'x@y.z', value: 42 }] } } })
  const out = serializeTableFormulas(parseTableFormulas(hostile))
  assert.ok(!/secret|@|token|rows|value|by/.test(out.replace('"formula"', '')), out)
  // a computed value is never part of the setup: the model's results are not serialised
  assert.ok(!/50/.test(serializeTableFormulas(withTable(emptyTableFormulas(), 'v/source', [setup('a', 'Total', '{Custom.Qty} * {Custom.Price}')]))))
})

test('QFC-01 the key is the view id and the table, never a display name; an id outside the pattern gives no key', () => {
  assert.equal(tableKey('azure-1', 'source'), 'azure-1/source')
  assert.equal(tableKey('azure-1', 'releases'), 'azure-1/releases')
  assert.equal(tableKey('teamcapacity', 'team'), 'teamcapacity/team') // QFC-21
  assert.equal(tableKey('risks', 'records'), 'risks/records') // QFC-22
  assert.ok(keyPattern.test('teamcapacity/team'))
  assert.equal(tableKey('', 'source'), '')
  assert.equal(tableKey('bad id', 'source'), '')
  assert.ok(keyPattern.test('a/b:c.d-e_f/source'))
})

test('QFC-05 two people\'s saves are merged by column id; the later wins on the same column; changes of other tables stay', () => {
  const base = serializeTableFormulas(withTable(emptyTableFormulas(), 'v/source', [setup('a', 'A', '1')]))
  const mine = serializeTableFormulas(withTable(parseTableFormulas(base), 'v/source', [setup('a', 'A', '1'), setup('m', 'Mine', '2')]))
  const theirs = serializeTableFormulas(withTable(withTable(parseTableFormulas(base), 'v/source', [setup('a', 'A', '1'), setup('t', 'Theirs', '3')]), 'w/releases', [setup('r', 'R', '4')]))
  const merged = parseTableFormulas(mergeTableFormulasText(base, mine, theirs, true))
  assert.deepEqual(merged.tables['v/source'].map((column) => column.id), ['a', 'm', 't'])
  assert.deepEqual(merged.tables['w/releases'].map((column) => column.id), ['r'])
  // the same column changed by both: the later save wins
  const mineEdit = serializeTableFormulas(withTable(parseTableFormulas(base), 'v/source', [setup('a', 'A', 'mine')]))
  const theirsEdit = serializeTableFormulas(withTable(parseTableFormulas(base), 'v/source', [setup('a', 'A', 'theirs')]))
  assert.equal(parseTableFormulas(mergeTableFormulasText(base, mineEdit, theirsEdit, true)).tables['v/source'][0].formula, 'mine')
  assert.equal(parseTableFormulas(mergeTableFormulasText(base, mineEdit, theirsEdit, false)).tables['v/source'][0].formula, 'theirs')
  // a removal by one side and no change by the other: removed; no base: both sides' columns stay
  const removed = serializeTableFormulas(withTable(parseTableFormulas(base), 'v/source', []))
  assert.deepEqual(parseTableFormulas(mergeTableFormulasText(base, removed, base, true)).tables, {})
  assert.deepEqual(parseTableFormulas(mergeTableFormulasText(null, mine, theirs, true)).tables['v/source'].map((column) => column.id).sort(), ['a', 'm', 't'])
  // a merge that is not a valid file keeps the later save's text
  assert.throws(() => mergeTableFormulasText(base, mine, 'garbage', true), /cannot be read by this version of the app, so it was not written over/)
})

test('QFC-14 a table of 5,000 rows x 10 columns: each cell is worked out once (memo), nothing for a table without Formula columns', () => {
  const big = Array.from({ length: 5000 }, (_, index) => ({ id: index + 1, title: `T${index}`, state: index % 2 ? 'Closed' : 'Active', qty: index % 7, price: index % 13 + 0.5, due: '2026-11-02T00:00:00Z', done: index % 3 ? '2026-11-12' : '' }))
  const setups = Array.from({ length: 10 }, (_, index) => setup(`f${index}`, `Calc ${index}`, index === 0 ? '[Quantity] * [Price]' : `{${engineId(`f${index - 1}`)}} + 1`))
  const started = Date.now()
  const model = formulaTable(raw, big, setups, today)
  for (const row of big) for (const column of setups) model.valueOf(row, column.id)
  assert.ok(Date.now() - started < 8000, `took ${Date.now() - started} ms`)
  // chained formulas are reused, not worked out again: one memo entry per row and column
  assert.equal(model.context.memo.size, 5000 * 10)
  for (const row of big) model.valueOf(row, 'f9')
  assert.equal(model.context.memo.size, 5000 * 10)
  assert.equal(formulaText(model.valueOf(big[4], 'f9')), String(4 * 4.5 + 9))
  const none = formulaTable(raw, big, [], today)
  assert.equal(none.context.memo.size, 0)
  assert.deepEqual(none.columns, none.base)
})

test('QFC-15 the formula is read by the parser, never run as code', () => {
  const evil = ['constructor.constructor("return 1")()', '[Title].length', 'process.exit()', '${1+1}', '"a" & alert(1)']
  for (const text of evil) assert.ok(!compileFormula(text, engineColumns(formulaTable(raw, rows, [], today).base, [])).ok, text)
  assert.ok(Object.keys(JSON.parse(serializeTableFormulas(emptyTableFormulas()))).length === 3)
})

test('QFC-05 / QFC-16 the watch knows table-formulas.json (a newer file is offered as Load from Git, never a full reload); an unread file is never watched', async () => {
  const { pagesOfFile, fileLabel, changedFiles } = await import('../src/gitWatch.ts')
  const target = pagesOfFile('data/table-formulas.json', 'data/planning-data.json')
  assert.deepEqual(target, { pages: ['board'], loader: 'tableFormulas' })
  assert.equal(fileLabel('data/table-formulas.json', 'data/planning-data.json'), 'Formula columns of the tables')
  // an older app never reads the file, so it is not among the versions it remembers and a listing of the folder says nothing of it
  assert.deepEqual(changedFiles({ 'data/access.json': 'a' }, { data: [{ path: 'data/access.json', sha: 'a' }, { path: 'data/table-formulas.json', sha: 'z' }] }), [])
})

test('QFC-06 a table key without a "/" (__proto__, constructor) is never a key; the tables are read as own entries', () => {
  const column = { columns: [{ id: 'a', name: 'Total', formula: '1' }] }
  const text = `{"schema":1,"kind":"table-formulas","tables":{"__proto__":${JSON.stringify(column)},"constructor":${JSON.stringify(column)},"view-1/source":${JSON.stringify(column)}}}`
  const file = parseTableFormulas(text)
  assert.deepEqual(Object.keys(file.tables), ['view-1/source'])
  assert.equal(Object.getPrototypeOf(file.tables), Object.prototype)
  assert.equal({}.columns, undefined, 'Object.prototype is not polluted')
  assert.deepEqual(Object.keys(JSON.parse(serializeTableFormulas(file)).tables), ['view-1/source'])
  assert.equal(tableKey('__proto__', 'source'), '__proto__/source')
})

test('QFC-14 a text result longer than 32,767 characters is "—" with the reason, so chained [prev]&[prev] columns cannot grow without end; On-Demand still cuts at 2,000', () => {
  const long = [{ id: 'T', name: 'Text', value: (row) => row.text }]
  const data = [{ text: 'x'.repeat(1000) }]
  const chain = Array.from({ length: maxColumns }, (_, index) => setup(`c${index}`, `C${index}`, index ? `{${engineId(`c${index - 1}`)}} & {${engineId(`c${index - 1}`)}}` : '{T} & {T}'))
  const model = formulaTable(long, data, chain, today)
  assert.equal(formulaText(model.valueOf(data[0], 'c4')).length, 32000, 'under the cap the value is whole (1000 x 2^5)')
  for (const id of ['c5', 'c6', 'c9']) assert.match(model.valueOf(data[0], id).error, /longer than 32,767 characters/, id)
  assert.equal(model.valueOf(data[0], 'c5').value, undefined, 'shown as "—"')
  assert.ok(model.context.memo.size <= maxColumns, 'each column worked out once')
  // exactly at the limit is kept, one more is refused
  const one = [setup('e', 'Same', '[Text]')], at = { text: 'y'.repeat(32767) }, over = { text: 'y'.repeat(32768) }
  assert.equal(formulaText(formulaTable(long, [at], one, today).valueOf(at, 'e')).length, 32767)
  assert.match(formulaTable(long, [over], one, today).valueOf(over, 'e').error, /longer than 32,767/)
  // On-Demand has no cap in its context: its text is cut at 2,000 as before
  const od = engineColumns(model.base, [setup('a', 'Twice', '[Text] & [Text]')])
  const context = formulaContext(od, today)
  assert.equal(context.maxText, undefined)
  assert.equal(formulaText(formulaCell(od[1], { cells: { T: 'z'.repeat(20000) } }, context)).length, 2000)
})

test('QFC-04 / DF-1332 the Formula columns are written only with "Table, chart and page defaults" and only once the policy is loaded', () => {
  assert.throws(() => assertCanChangeTableFormulas(), (failure) => failure.message === tableFormulasBlockedText, 'closed until useAccess opens it (no policy loaded yet)')
  setTableFormulasGuard(false)
  assert.throws(() => assertCanChangeTableFormulas(), (failure) => failure.message === tableFormulasBlockedText)
  setTableFormulasGuard(true)
  assert.doesNotThrow(() => assertCanChangeTableFormulas())
  setTableFormulasGuard(false)
  assert.throws(() => assertCanChangeTableFormulas(), (failure) => failure.message === tableFormulasBlockedText)
  // useAccess opens the guard only with a loaded policy, outside View as, with layout.defaults (fails closed otherwise)
  const access = readFileSync(new URL('../src/useAccess.ts', import.meta.url), 'utf8')
  assert.match(access, /const formulasAllowed = Boolean\(current\.policy\) && !active && rights\.actions\.has\('layout\.defaults'\)\r?\n\s*useEffect\(\(\) => \{ setTableFormulasGuard\(formulasAllowed\) \}, \[formulasAllowed\]\)/)
  // the writer checks it before anything is written
  const writer = readFileSync(new URL('../src/useGitSharedFiles.ts', import.meta.url), 'utf8')
  assert.match(writer, /assertCanChangeTableFormulas\(\)/)
})

test('QFC-12 / DF-1330 computed text that starts like a spreadsheet formula is exported as text (CSV neutralised, Excel a string cell, never a formula)', async () => {
  const model = formulaTable(raw, rows, [setup('t', 'Echo', '[Title]'), setup('h', '=Head', '[Title]')], today)
  const values = rows.map((row) => formulaText(model.valueOf(row, 't')))
  assert.equal(values[1], '=cmd|calc')
  const csv = tableCsv(['ID', '=Head'], rows.map((row, index) => [row.id, values[index]]))
  assert.match(csv, /'=cmd\|calc/)
  assert.match(csv, /'=Head/)
  assert.ok(!csv.split('\r\n').some((line) => line.includes(',=') || line.startsWith('=')), 'no cell begins with =')
  const sheet = tableSheet(['ID', '=Head'], rows.map((row, index) => [row.id, values[index]]))
  const bytes = writeXlsx([{ name: 'Table', rows: sheet }])
  const xml = new TextDecoder().decode((await unzip(bytes)).get('xl/worksheets/sheet1.xml'))
  assert.ok(!/<f[ >]/.test(xml), 'no formula element in the sheet')
  const back = await readXlsx(bytes)
  assert.equal(back[0].rows[2][1], '=cmd|calc')
})

test('QFC-18 / DF-1336 a name, description or formula that is an e-mail address or looks like a PAT or token is refused at save, without showing it', () => {
  const pat = 'a'.repeat(52), token = 'ghp_' + 'A1'.repeat(20)
  const cases = [
    [setup('a', 'me@example.com', '[Price]'), /name/],
    [setup('a', 'Total', '[Price]', `token ${pat}`), /description/],
    [setup('a', 'Total', `"Bearer ${'x'.repeat(24)}" & [Title]`), /formula/],
    [setup('a', 'Total', `[Title] & "${token}"`), /formula/],
    [setup('a', 'Total', '[Price]', '-----BEGIN RSA PRIVATE KEY-----'), /description/],
  ]
  const model = formulaTable(raw, rows, [], today)
  for (const [bad, part] of cases) {
    const message = setupError(model.base, [bad])
    assert.match(message, part)
    assert.match(message, /Never put an e-mail address, a PAT or a token/)
    assert.ok(!message.includes(pat) && !message.includes(token) && !message.includes('example.com'), 'the text is never in the message')
    assert.equal(secretProblem(bad), message)
  }
  assert.equal(setupError(model.base, [setup('a', 'Total', '[Price] * 2', 'plain words')]), '')
  assert.equal(secretProblem(setup('a', 'Total', '[Price]')), '')
})

test('QFC-18 a file that already holds such text is read with that column dropped and named (as STT-06 drops it); the rest is kept', () => {
  const pat = 'b'.repeat(52)
  const file = JSON.stringify({ schema: 1, kind: 'table-formulas', tables: { 'v1/source': { columns: [
    { id: 'ok', name: 'Fine', formula: '1+1' },
    { id: 'n', name: 'who@example.com', formula: '1+1' },
    { id: 'd', name: 'Desc', formula: '1+1', description: pat },
    { id: 'f', name: 'Form', formula: `"${pat}"` },
  ] } } })
  const read = parseTableFormulas(file)
  assert.deepEqual(read.tables['v1/source'].map((column) => column.id), ['ok'])
  assert.equal(read.cut.length, 3)
  assert.ok(read.cut.every((line) => line.includes('v1/source') && !line.includes(pat) && !line.includes('example.com')))
  assert.ok(!serializeTableFormulas(read).includes(pat))
})
