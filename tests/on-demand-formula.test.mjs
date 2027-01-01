import test from 'node:test'
import assert from 'node:assert/strict'
import { compileFormula, evaluateFormula, formulaCell, formulaContext, formulaCycle, formulaFromStored, formulaRefs, formulaSortValue, formulaText, formulaToStored, localToday, maxFormulaDepth, maxFormulaLength, parseFormula, tokenize } from '../src/onDemandFormula.ts'
import { chartPage, applyColumns, columnDrafts, columnEffects, columnsError, conqPage, mergeOnDemandText, onDemandTypes, parseOnDemandPage, serializeOnDemandPage, tableCsv, tableRows, typedColumns, typedTypes, withFormulaValues, formulaProblem } from '../src/onDemand.ts'
import { matchHeader, templateWorkbook } from '../src/bulkUpload.ts'
import { aggregate, blankInsight, insightProblems, categoryColumns, measureColumns, secondColumns, valueColumns, filterColumns } from '../src/onDemandInsights.ts'
import { pivotData } from '../src/pivotTable.ts'
import { listChoices } from '../src/simpleTable.ts'
import { cutTablePage, cutDashboard } from '../src/publishData.ts'
import { sampleRows } from '../src/sampleRows.ts'
import { filterTableRows } from '../src/tableGroups.ts'
import { compareCells } from '../src/tableDefaults.ts'

// Synthetic data only.
const columns = [
  { id: 'c1', name: 'Topic', type: 'text', options: [], required: false },
  { id: 'c2', name: 'Cost', type: 'currency', options: [], required: false, currency: 'EUR' },
  { id: 'c3', name: 'Quantity', type: 'number', options: [], required: false },
  { id: 'c4', name: 'Opened on', type: 'date', options: [], required: false },
  { id: 'c5', name: 'Closed on', type: 'date', options: [], required: false },
  { id: 'c6', name: 'Category', type: 'dropdown', options: ['Scrap', 'Rework'], required: false },
  { id: 'c7', name: 'Sites', type: 'multi', options: ['Berlin', 'Leeds', 'Lyon'], required: false },
  { id: 'c8', name: 'Notes', type: 'longtext', options: [], required: false },
]
const row = { id: 'r1', cells: { c1: 'Label misprint', c2: '12.5 EUR', c3: '4', c4: '2026-11-02', c5: '2026-11-12', c6: 'Rework', c7: ['Berlin', 'Lyon'] } }
const today = '2026-12-12'
const value = (text, cells = row.cells, list = columns) => {
  const compiled = compileFormula(text, list)
  assert.ok(compiled.ok, `${text}: ${compiled.error}`)
  const done = evaluateFormula(compiled.ast, { cells }, list, today)
  return done.error ? { error: done.error } : done.value.value
}
const error = (text, list = columns, self) => { const compiled = compileFormula(text, list, self); assert.equal(compiled.ok, false, `${text} should be refused`); return compiled.error }

test('OND-145, OND-146: the parser reads every operator with Excel precedence — + − * / (also − × ÷), unary minus, brackets, & and comparisons (TC-OND-146)', () => {
  assert.equal(value('[Cost] * [Quantity]'), 50)
  assert.equal(value('=[Cost] × [Quantity] ÷ 2'), 25, 'a leading = and the signs × ÷ are read')
  assert.equal(value('[Quantity] − 1'), 3, 'the minus sign −')
  assert.equal(value('1 + 2 * 3'), 7, '* before +')
  assert.equal(value('(1 + 2) * 3'), 9, 'brackets first')
  assert.equal(value('10 - 4 - 3'), 3, 'left to right')
  assert.equal(value('-[Quantity] * 2'), -8, 'unary minus')
  assert.equal(value('--2 + .5'), 2.5)
  assert.equal(value('2 / 3'), 2 / 3)
  assert.equal(value('[Topic] & " (" & [Quantity] & ")"'), 'Label misprint (4)', '& joins text, a number as shown')
  assert.equal(value('"a ""quoted"" word"'), 'a "quoted" word', '"" is one " inside the quotes')
  assert.equal(value('1 + 2 & "x"'), '3x', '+ before &')
  assert.equal(value('IF([Cost] > 10, "High", "Low")'), 'High')
  assert.equal(value('IF([Cost] >= 12.5, 1, 0) + IF([Cost] <= 12.5, 1, 0) + IF([Cost] < 12.5, 1, 0) + IF([Cost] <> 12.5, 1, 0) + IF([Cost] = 12.5, 1, 0)'), 3)
  assert.equal(value('IF(AND([Quantity] > 1, OR([Category] = "Scrap", [Category] = "rework")), "yes", "no")'), 'yes', 'AND / OR, text compared in any case')
  assert.equal(value('IF(NOT([Quantity] > 10), [Quantity], 0)'), 4)
})

test('OND-146: dates — [Date] - [Date] is the days between, [Date] ± n a date, TODAY(); a Dropdown compares as its text, a Multi-select as its values joined (TC-OND-147)', () => {
  assert.equal(value('[Closed on] - [Opened on]'), 10)
  assert.equal(value('[Opened on] + 30'), '2026-12-02')
  assert.equal(value('30 + [Opened on]'), '2026-12-02')
  assert.equal(value('[Closed on] - 12'), '2026-10-31')
  assert.equal(value('TODAY()'), today)
  assert.equal(value('TODAY() - [Opened on]'), 40)
  assert.equal(value('IF([Closed on] > [Opened on], "late", "on time")'), 'late')
  assert.equal(value('[Opened on] & " to " & [Closed on]'), '2026-11-02 to 2026-11-12')
  assert.equal(value('IF([Sites] = "Berlin, Lyon", 1, 0)'), 1)
  assert.equal(value('[Category] & "/" & [Sites]'), 'Rework/Berlin, Lyon')
  assert.equal(compileFormula('[Opened on] + 1', columns).type, 'date')
  assert.equal(compileFormula('[Closed on] - [Opened on]', columns).type, 'number')
  assert.equal(compileFormula('[Topic] & 1', columns).type, 'text')
})

test('OND-148: a formula that is not valid is refused with a plain reason — syntax, unknown column or function, wrong types, limits (TC-OND-148)', () => {
  assert.match(error(''), /Type a formula/)
  assert.match(error('[Cost] *'), /missing at the end/)
  assert.match(error('([Cost] * 2'), /\( has no closing \)/)
  assert.match(error('[Cost] * 2)'), /\) has no opening \(/)
  assert.match(error('[Cost'), /\[ has no closing \]/)
  assert.match(error('"open'), /no closing "/)
  assert.match(error('[Cost] @ 2'), /“@” cannot be used/)
  assert.match(error('[Cost] != 2'), /Write <>/)
  assert.match(error('[Cots] * 2'), /\[Cots\] is not a column of this table/)
  assert.match(error('SUMX([Cost])'), /SUMX is not a function/)
  assert.match(error('IF([Cost] > 1, 2)'), /IF needs 3 parts/)
  assert.match(error('TODAY(1)'), /TODAY\(\) takes nothing/)
  assert.match(error('[Topic] * [Quantity]'), /works on numbers only: “\[Topic\]” is text/)
  assert.match(error('[Topic] + 1'), /Join texts with &/)
  assert.match(error('[Opened on] + [Closed on]'), /Two dates cannot be added/)
  assert.match(error('1 - [Opened on]'), /write the date first/)
  assert.match(error('[Cost] > "a"'), /cannot be compared with/)
  assert.match(error('1 < 2 < 3'), /two values at a time/)
  assert.match(error('IF([Cost], 1, 2)'), /first part of IF must be a condition/)
  assert.match(error('IF([Cost] > 1, 1, "x")'), /IF gives a number in one case and text in the other/)
  assert.match(error('AND([Cost], 1 = 1) & ""'), /AND takes conditions/)
  assert.match(error('NOT(1)'), /NOT takes a condition/)
  assert.match(error('[Cost] > 1'), /gives a condition \(true \/ false\), not a value/)
  assert.match(error('2 3'), /Expected an operator before “3”/)
  assert.match(error(`1${' + 1'.repeat(300)}`), new RegExp(`longer than ${maxFormulaLength} characters`))
  assert.match(error(`${'('.repeat(maxFormulaDepth + 1)}1${')'.repeat(maxFormulaDepth + 1)}`), /nests more than 30 levels/)
  assert.equal(compileFormula(`${'('.repeat(10)}1${')'.repeat(10)}`, columns).ok, true)
  assert.throws(() => parseFormula('1 +'), /missing/)
  assert.deepEqual(tokenize('[a]]b] & {c1}').slice(0, 1).map((token) => token.v), ['a]b'], ']] inside a name is a ]')
})

test('OND-149: a row gives “—” with the reason when an input is empty or not valid, or on a division by zero (TC-OND-149)', () => {
  assert.deepEqual(value('[Cost] * [Quantity]', { c2: '12.5 EUR' }), { error: '“Quantity” is empty' })
  assert.deepEqual(value('[Cost] * [Quantity]', { c2: 'a lot', c3: '2' }), { error: '“Cost” is not an amount' })
  assert.deepEqual(value('[Quantity] * 2', { c3: 'four' }), { error: '“Quantity” is not a number' })
  assert.deepEqual(value('[Closed on] - [Opened on]', { c4: '2026-11-31', c5: '2026-11-12' }), { error: '“Opened on” is not a date' })
  assert.deepEqual(value('[Cost] / ([Quantity] - 4)'), { error: 'division by zero' })
  assert.equal(value('IF([Quantity] = 4, 0, [Cost] / ([Quantity] - 4))'), 0, 'IF computes only the part it chooses')
  assert.equal(value('[Topic] & "!"', {}), '!', 'an empty text is no error')
  assert.deepEqual(value('[Opened on] + 10000000'), { error: 'the date is out of range' })
  assert.equal(formulaText({ value: { type: 'number', value: 2 / 3 } }), '0.67', 'up to 2 decimals')
  assert.equal(formulaText({ value: { type: 'number', value: -0.001 } }), '0')
  assert.equal(formulaText({ error: 'division by zero' }), '')
})

test('OND-146: a formula is kept with column ids — [Name] ↔ {id}; a renamed column keeps the formula working (TC-OND-150)', () => {
  const stored = formulaToStored('IF([cost] > 10, [Cost] * [Quantity], 0) & " " & [Topic]', columns)
  assert.equal(stored, 'IF({c2} > 10, {c2} * {c3}, 0) & " " & {c1}', 'names in any case become ids; text in quotes kept')
  assert.equal(formulaToStored('"[Cost]" & [Cost]', columns), '"[Cost]" & {c2}', 'a name inside quotes is text, not a column')
  const renamed = columns.map((column) => column.id === 'c2' ? { ...column, name: 'Unit cost' } : column)
  assert.equal(formulaFromStored(stored, renamed), 'IF([Unit cost] > 10, [Unit cost] * [Quantity], 0) & " " & [Topic]')
  assert.equal(formulaFromStored('{gone} + 1', columns), '[?gone] + 1')
  assert.deepEqual(formulaRefs(stored, columns), ['c2', 'c3', 'c1'])
  assert.equal(formulaFromStored(formulaToStored('[A]]B] + 1', [{ id: 'x', name: 'A]B', type: 'number' }]), [{ id: 'x', name: 'A]B', type: 'number' }]), '[A]]B] + 1')
  // Through the columns pop-up: the drafts show names, saving keeps ids, a rename in the pop-up is followed.
  const page = { ...conqPage(), columns: [...columns, { id: 'f1', name: 'Total', type: 'formula', options: [], required: false, formula: '{c2} * {c3}' }], rows: [row] }
  const drafts = columnDrafts(page.columns)
  assert.equal(drafts.at(-1).formula, '[Cost] * [Quantity]')
  const next = drafts.map((draft) => draft.id === 'c2' ? { ...draft, name: 'Unit cost' } : draft.id === 'f1' ? { ...draft, formula: '[Unit cost] * [Quantity]' } : draft)
  assert.equal(columnsError(next), '')
  const saved = applyColumns(page, next)
  assert.equal(saved.columns.at(-1).formula, '{c2} * {c3}')
  assert.equal(formulaText(formulaCell(saved.columns.at(-1), saved.rows[0], formulaContext(saved.columns, today))), '50')
  // A new column added in the same save is found by its name and stored by its new id.
  const added = applyColumns(page, [...drafts, { id: 'tmp', name: 'Extra', type: 'number', required: false, options: [], isNew: true }, { id: 'tmp2', name: 'Plus', type: 'formula', required: true, options: [], isNew: true, formula: '[Extra] + [Total]' }], () => 'cnew')
  assert.equal(added.columns.at(-1).formula, '{cnew} + {f1}')
  assert.equal(added.columns.at(-1).required, false, 'a Formula column is never required')
})

test('OND-148: a formula may use another formula column, never in a cycle; the cycle is refused with the columns named (TC-OND-151)', () => {
  const list = [...columns,
    { id: 'f1', name: 'Total', type: 'formula', options: [], required: false, formula: '{c2} * {c3}' },
    { id: 'f2', name: 'Total with VAT', type: 'formula', options: [], required: false, formula: '{f1} * 1.2' }]
  assert.equal(value('[Total with VAT] + 0', row.cells, list), 60)
  const context = formulaContext(list, today)
  assert.equal(formulaText(formulaCell(list[9], row, context)), '60')
  assert.deepEqual(formulaCycle(list), [])
  const loop = [...columns,
    { id: 'f1', name: 'A', type: 'formula', options: [], required: false, formula: '{f2} + 1' },
    { id: 'f2', name: 'B', type: 'formula', options: [], required: false, formula: '{f1} + 1' }]
  assert.deepEqual(formulaCycle(loop), ['A', 'B'])
  assert.match(error('{f2} + 1', loop, 'f1'), /“A” and “B” use each other \(a cycle\)/)
  assert.match(error('[A] * 2', [...columns, { id: 'f1', name: 'A', type: 'formula', options: [], required: false, formula: '' }], 'f1'), /cannot use its own column/)
  const drafts = columnDrafts(loop)
  assert.match(columnsError(drafts), /The formula of “A” is not valid: The formula columns “A” and “B” use each other/)
  // A row computed from a file edited by hand into a cycle gives "—" (never runs forever).
  const done = formulaCell(loop[8], row, formulaContext(loop, today))
  assert.ok(done.error)
})

test('OND-146, OND-151: strict reading of a page file — the Formula type and its formula kept, values of it dropped, a malformed formula refused with the reason; merges keep it (TC-OND-152)', () => {
  const file = { ...conqPage(), columns: [...columns, { id: 'f1', name: 'Total', type: 'formula', options: [], required: false, formula: '{c2} * {c3}' }], rows: [{ ...row, key: 'CONQ-261102-AAA2', seq: 1 }] }
  const text = serializeOnDemandPage(file)
  const json = JSON.parse(text)
  assert.deepEqual(json.columns.at(-1), { id: 'f1', name: 'Total', type: 'formula', formula: '{c2} * {c3}' }, 'only the formula with ids is saved')
  assert.ok(!('f1' in json.rows[0].cells), 'no computed value is saved')
  assert.deepEqual(parseOnDemandPage(text, 'conq'), file, 'round trip')
  const raw = JSON.stringify({ kind: 'on-demand-page', columns: [...columns,
    { id: 'f1', name: 'Total', type: 'formula', formula: '{c2} * {c3}', required: true, options: ['x'] },
    { id: 'f2', name: 'Odd', type: 'formula', formula: 42 },
    { id: 'f3', name: 'Broken', type: 'formula', formula: '{c2} *\u0007' },
    { id: 'f4', name: 'Long', type: 'formula', formula: '1+'.repeat(700) + '1' },
    { id: 'f5', name: 'Gone', type: 'formula', formula: '{c99} + 1' }],
  rows: [{ id: 'r1', cells: { ...row.cells, f1: '999', f2: 'typed' } }] })
  const read = parseOnDemandPage(raw, 'waste')
  const byId = (id) => read.columns.find((column) => column.id === id)
  assert.deepEqual(byId('f1'), { id: 'f1', name: 'Total', type: 'formula', options: [], required: false, formula: '{c2} * {c3}' })
  assert.equal(byId('f2').formula, '')
  assert.equal(byId('f3').formula, '{c2} *', 'control characters read as spaces')
  assert.deepEqual(Object.keys(read.rows[0].cells).filter((id) => id.startsWith('f')), [], 'values of a Formula column are dropped')
  assert.equal(formulaProblem(read, byId('f1')), '')
  assert.match(formulaProblem(read, byId('f2')), /Type a formula/)
  assert.match(formulaProblem(read, byId('f3')), /missing at the end/)
  assert.match(formulaProblem(read, byId('f4')), /longer than 1000 characters/)
  assert.match(formulaProblem(read, byId('f5')), /no longer on the page/)
  assert.equal(formulaProblem(read, byId('c2')), '')
  // Two people saving: one adds the formula column, the other a row — both kept, the formula with its ids.
  const base = serializeOnDemandPage({ ...conqPage(), columns, rows: [] })
  const mine = serializeOnDemandPage({ ...conqPage(), columns: file.columns, rows: [] })
  const theirs = serializeOnDemandPage({ ...conqPage(), columns, rows: [{ ...row, key: 'CONQ-261102-AAA2', seq: 1 }] })
  const merged = parseOnDemandPage(mergeOnDemandText(base, mine, theirs, true), 'conq')
  assert.equal(merged.columns.at(-1).formula, '{c2} * {c3}')
  assert.equal(merged.rows.length, 1)
  assert.equal(onDemandTypes.at(-1).label, 'Formula')
})

test('OND-147: setting up a Formula column — refused while not valid, values of a column made Formula said and dropped (TC-OND-153)', () => {
  const page = { ...conqPage(), columns, rows: [row] }
  const drafts = columnDrafts(columns)
  assert.match(columnsError([...drafts, { id: 'n', name: 'Margin', type: 'formula', required: false, options: [], isNew: true, formula: '[Topic] * 2' }]), /The formula of “Margin” is not valid: × \(multiply\) works on numbers only: “\[Topic\]” is text\./)
  assert.match(columnsError([...drafts, { id: 'n', name: 'Margin', type: 'formula', required: false, options: [], isNew: true }]), /Type a formula/)
  const made = drafts.map((draft) => draft.id === 'c3' ? { ...draft, type: 'formula', formula: '[Cost] * 2' } : draft)
  assert.deepEqual(columnEffects(page, made), ['“Quantity” becomes a Formula column: its 1 typed value is removed (a Formula column computes its values).'])
  const after = applyColumns(page, made)
  assert.ok(!('c3' in after.rows[0].cells))
  assert.equal(after.columns[2].formula, '{c2} * 2')
  // Removing a column a formula uses is refused (the formula would no longer read).
  const withTotal = [...drafts, { id: 'n', name: 'Total', type: 'formula', required: false, options: [], isNew: true, formula: '[Cost] * [Quantity]' }]
  assert.match(columnsError(withTotal.filter((draft) => draft.id !== 'c3')), /\[Quantity\] is not a column of this table/)
})

test('OND-150: the computed values sort, filter and export by their result type; the formula itself never offered to charts, uploads or as a typed type (TC-OND-154)', () => {
  const total = { id: 'f1', name: 'Total', type: 'formula', options: [], required: false, formula: '{c2} * {c3}' }
  const due = { id: 'f2', name: 'Due', type: 'formula', options: [], required: false, formula: '{c4} + 30' }
  const page = { ...conqPage(), columns: [...columns, total, due], rows: [
    { id: 'r1', cells: { c1: 'A', c2: '10 EUR', c3: '3', c4: '2026-11-02' } },
    { id: 'r2', cells: { c1: 'B', c2: '2.5 EUR', c3: '4', c4: '2026-10-01' } },
    { id: 'r3', cells: { c1: 'C', c2: '100 EUR' } },
  ] }
  const context = formulaContext(page.columns, today)
  const sortValue = (entry) => formulaSortValue(formulaCell(total, entry, context))
  assert.deepEqual(page.rows.map(sortValue), [30, 10, ''])
  const sorted = [...page.rows].sort((a, b) => compareCells(sortValue(a), sortValue(b)))
  assert.deepEqual(sorted.slice(0, 2).map((entry) => entry.id), ['r2', 'r1'], 'sorted as numbers (10 before 30)')
  assert.deepEqual(page.rows.map((entry) => formulaSortValue(formulaCell(due, entry, context))), ['2026-12-02', '2026-10-31', ''])
  const filtered = filterTableRows(page.rows, { f1: '30' }, (entry, id) => formulaText(formulaCell(page.columns.find((column) => column.id === id), entry, context)))
  assert.deepEqual(filtered.map((entry) => entry.id), ['r1'])
  // Export (CSV): the computed values, an empty cell for a row that gives none.
  assert.deepEqual(tableRows(page, page.rows, today)[0].slice(10, 12), ['Total', 'Due'])
  assert.deepEqual(tableRows(page, page.rows, today).slice(1).map((line) => line.slice(10, 12)), [['30', '2026-12-02'], ['10', '2026-10-31'], ['', '']])
  const csv = tableCsv({ ...page, columns: [{ id: 'c1', name: 'Topic', type: 'text', options: [], required: false }, { id: 'f3', name: 'Label', type: 'formula', options: [], required: false, formula: '"=" & {c1}' }] }, page.rows, today)
  assert.match(csv, /,'=A,/, 'a computed text that starts with = goes through csvCell (formula injection neutralised)')
  // The published page holds the values as a column of the result type; the formula stays out.
  const baked = withFormulaValues(page, today)
  assert.deepEqual(baked.columns.slice(-2).map((column) => [column.type, column.formula]), [['number', undefined], ['date', undefined]])
  assert.deepEqual(baked.rows.map((entry) => entry.cells.f1 ?? ''), ['30', '10', ''])
  const published = cutTablePage(page, { kind: 'table', choice: { fields: {} }, publishedBy: 'Ana', now: new Date('2026-12-12T10:00:00Z'), at: '12 Dec 2026' })
  assert.equal(published.sources[0].columns.at(-2).type, 'number')
  assert.equal(published.sources[0].rows[0].cells.f1, '30')
  // The charts read the values (chartPage, OND-207), never the formula column itself; not in the template or upload, not a type of a new column from a file.
  for (const list of [categoryColumns(page, 'bar'), categoryColumns(page, 'table'), secondColumns(page, 'table'), valueColumns(page), measureColumns(page, 'distinct'), filterColumns(page)]) assert.ok(!list.some((column) => column.type === 'formula'))
  assert.ok(!typedTypes.some((entry) => entry.key === 'formula'))
  assert.ok(!typedColumns(page).columns.some((column) => column.type === 'formula'))
  assert.ok(!templateWorkbook(page)[0].rows[0].includes('Total'))
  assert.ok(matchHeader(page, ['Topic', 'Total']).ignored.includes('Total'))
  // Sample rows never fill a Formula column (it is computed from the sample values).
  assert.ok(sampleRows(page).every((entry) => !('f1' in entry.cells)))
  assert.match(localToday(new Date(2026, 0, 5)), /^2026-01-05$/)
})

const chartable = () => ({ ...conqPage(), id: 'plan', columns: [...columns,
  { id: 'f1', name: 'Total', type: 'formula', options: [], required: false, formula: '{c2} * {c3}' },
  { id: 'f2', name: 'Size', type: 'formula', options: [], required: false, formula: '=IF({c3} > 2, "Large", "Small")' },
  { id: 'f3', name: 'Due', type: 'formula', options: [], required: false, formula: '{c4} + 30' }], rows: [
  { id: 'r1', cells: { c1: 'A', c2: '10 EUR', c3: '3', c4: '2026-11-02' } },
  { id: 'r2', cells: { c1: 'B', c2: '2 EUR', c3: '4', c4: '2026-10-01' } },
  { id: 'r3', cells: { c1: 'C', c2: '100 EUR', c3: '1' } },
  { id: 'r4', cells: { c1: 'D' } },
  { id: 'r5', hidden: true, cells: { c1: 'E', c2: '500 EUR', c3: '9' } },
] })

test('OND-207: charts, KPI cards, filters and dashboards use a Formula column by its result type (TC-OND-209)', () => {
  const stored = chartable(), page = chartPage(stored, today)
  assert.deepEqual(page.columns.slice(-3).map((column) => column.type), ['number', 'text', 'date'])
  assert.equal(page.rows.length, 4, 'the hidden row is left out')
  assert.ok(valueColumns(page).some((column) => column.id === 'f1'))
  assert.ok(categoryColumns(page, 'bar').some((column) => column.id === 'f2'))
  assert.ok(categoryColumns(page, 'line').some((column) => column.id === 'f3'))
  assert.ok(filterColumns(page).some((column) => column.id === 'f3'))
  assert.ok(listChoices(page).some((column) => column.id === 'f1'))
  // A bar chart: the Sum of one formula by another; the row without a value is left out and said.
  const bar = { ...blankInsight(page, 'i1'), title: 'Total by size', type: 'bar', category: 'f2', measure: 'sum', value: 'f1', sort: 'label' }
  assert.deepEqual(insightProblems(page, bar), [])
  const data = aggregate(page, bar)
  assert.deepEqual(data.categories.map((entry) => entry.label), ['Large', 'Small'])
  assert.deepEqual([data.categoryTotals, data.total, data.rows.noNumber], [[38, 100], 138, 1])
  // The values are computed once for the same rows, columns and day, again on the next day and after a change.
  assert.equal(chartPage(stored, today).rows, page.rows)
  assert.notEqual(chartPage(stored, '2026-12-31').rows, page.rows)
  assert.notEqual(chartPage({ ...stored, columns: [...stored.columns] }, today).rows, page.rows)
  assert.ok(!('f1' in stored.rows[0].cells), 'the page to save keeps no value')
  // A formula that now gives a text cannot be summed: the chart says why.
  const changed = chartPage({ ...stored, columns: stored.columns.map((column) => column.id === 'f1' ? { ...column, formula: '{c1} & "x"' } : column) }, today)
  assert.match(insightProblems(changed, bar)[0], /“Total” for the sum is now a Text column/)
  // A published dashboard counts and holds the same values.
  const block = { ...bar, id: 'b1', tab: '', source: 'page:plan', period: 'f3' }
  const file = cutDashboard({ name: 'Board', description: '', dashboard: { schema: 1, kind: 'dashboard', id: 'board', tabs: [], filters: [], blocks: [block] }, pageOf: () => stored, period: { years: [2026], quarters: [], months: [] }, choices: {}, publishedBy: 'Ana', now: new Date('2026-12-12T10:00:00Z'), at: '12 Dec 2026' })
  assert.deepEqual(file.sources[0].rows.map((entry) => entry.cells.f1), ['30', '8'], 'the period uses the computed date')
  assert.ok(!JSON.stringify(file).includes('{c2} * {c3}'), 'the formula stays out')
})

test('OND-208: Median is the middle value, or the mean of the two middle ones — chart, total and Pivot table (TC-OND-210)', () => {
  const page = { ...conqPage(), columns, rows: [['Scrap', 9, 'a'], ['Scrap', 1, 'a'], ['Scrap', 2, 'b'], ['Rework', 4, 'a'], ['Rework', 10, 'b'], ['Rework', '', 'b']].map(([c6, c3, c1], i) => ({ id: `r${i}`, cells: { c6, c3: String(c3), c1 } })) }
  const insight = { ...blankInsight(page, 'i1'), title: 'M', type: 'bar', category: 'c6', measure: 'median', value: 'c3', sort: 'label' }
  const data = aggregate(page, insight)
  assert.deepEqual([data.categories.map((entry) => entry.label), data.categoryTotals, data.total], [['Scrap', 'Rework'], [2, 7], 4])
  const pivot = pivotData(page, { ...insight, type: 'table', category: 'c6', rows2: 'c1' })
  assert.deepEqual([pivot.rows.map((entry) => entry.values.at(-1)), pivot.total.at(-1)], [[2, 7], 4], 'a subtotal is the median of its rows')
  assert.equal(aggregate({ ...page, rows: [] }, insight).total, null)
  assert.match(insightProblems(page, { ...insight, type: 'pie' })[0], /choose Count of rows or Sum/)
  assert.equal(parseOnDemandPage(serializeOnDemandPage({ ...page, insights: [insight] })).insights[0].measure, 'median')
})

// OND-152 Date functions. Synthetic dates only.
const dated = [...columns,
  { id: 'd1', name: 'Validation date', type: 'date', options: [], required: false },
  { id: 'd2', name: 'Frequency (months)', type: 'number', options: [], required: false },
  { id: 'f1', name: 'Next validation date', type: 'formula', options: [], required: false, formula: '=EDATE({d1}, {d2})' }]
const at = (date, months) => ({ ...row.cells, d1: date, d2: months })
const dv = (text, date = '2026-01-31', months = '1') => value(text, at(date, months), dated)

test('TC-OND-156: EDATE, EOMONTH, YEAR, MONTH, DAY, DATE and DATEDIF give the Excel values — month-end clamping, leap years, decimals cut, nesting, days unchanged, export and published value', () => {
  assert.equal(dv('EDATE([Validation date], [Frequency (months)])'), '2026-02-28', '31 Jan + 1 month')
  assert.equal(dv('EDATE([Validation date], 1)', '2028-01-31'), '2028-02-29', 'a leap year')
  assert.equal(dv('EDATE([Validation date], -2)', '2026-03-31'), '2026-01-31', 'negative months')
  assert.equal(dv('EDATE([Validation date], -1)', '2026-03-31'), '2026-02-28')
  assert.equal(dv('edate([Validation date], 12 * 2)', '2026-12-15'), '2028-12-15', 'any letter case; years as 12 * n')
  assert.equal(dv('EDATE([Validation date], 1)', '2026-12-31'), '2027-01-31', 'year-end roll')
  assert.equal(dv('EDATE([Validation date], 1.9)'), '2026-02-28', 'decimals are cut')
  assert.equal(dv('EDATE([Validation date], -1.9)', '2026-03-15'), '2026-02-15', 'cut towards zero')
  assert.equal(dv('EDATE([Validation date], 0.5)', '2026-03-15'), '2026-03-15')
  assert.equal(dv('EOMONTH([Validation date], 0)', '2026-02-10'), '2026-02-28')
  assert.equal(dv('EOMONTH([Validation date], 1)', '2026-01-31'), '2026-02-28')
  assert.equal(dv('EOMONTH([Validation date], -1)', '2028-03-15'), '2028-02-29')
  assert.equal(dv('EOMONTH([Validation date], 1.9)', '2026-01-05'), '2026-02-28')
  assert.equal(dv('YEAR([Validation date])', '2026-04-09'), 2026)
  assert.equal(dv('MONTH([Validation date])', '2026-04-09'), 4)
  assert.equal(dv('DAY([Validation date])', '2026-04-09'), 9)
  assert.equal(dv('DATE(2026, 2, 28)'), '2026-02-28')
  assert.equal(dv('DATE(2028, 2, 29)'), '2028-02-29')
  assert.equal(dv('DATE(1, 1, 1)'), '0001-01-01')
  assert.equal(dv('DATE(2026.9, 3.9, 1.9)'), '2026-03-01', 'decimals are cut')
  assert.equal(dv('DATEDIF([Validation date], DATE(2026, 2, 28), "M")'), 0, '31 Jan to 28 Feb is 0 months')
  assert.equal(dv('DATEDIF([Validation date], DATE(2026, 3, 31), "m")'), 2)
  assert.equal(dv('DATEDIF([Validation date], DATE(2028, 1, 30), "Y")'), 1)
  assert.equal(dv('DATEDIF([Validation date], DATE(2028, 1, 31), "Y")'), 2)
  assert.equal(dv('DATEDIF([Validation date], DATE(2026, 2, 10), "D")'), 10)
  assert.equal(dv('DATEDIF([Validation date], [Validation date], "D")'), 0)
  assert.equal(dv('DATEDIF(TODAY(), TODAY() + 40, "D")'), 40)
  // Nested in the other functions and operations.
  assert.equal(dv('EDATE(EDATE([Validation date], 1), 1)'), '2026-03-28', 'EDATE inside EDATE (clamped once, then kept)')
  assert.equal(dv('IF(AND(EDATE([Validation date], [Frequency (months)]) > [Validation date], YEAR([Validation date]) = 2026), EDATE([Validation date], 2), [Validation date])'), '2026-03-31')
  assert.equal(dv('EDATE([Validation date], 1) + 2'), '2026-03-02', 'a date function result is a date: + n is days')
  assert.equal(dv('EDATE([Validation date], 1) & " / " & DAY([Validation date])'), '2026-02-28 / 31')
  assert.equal(dv('[Validation date] + [Frequency (months)]', '2026-01-31', '1'), '2026-02-01', '[Date] + [Months] stays days (OND-146)')
  assert.equal(dv('EDATE([Validation date], [Cost])', '2026-01-31'), '2027-01-31', 'a Currency column gives its amount (12.5 cut to 12)')
  assert.equal(compileFormula('EDATE([Validation date], 1)', dated).type, 'date')
  assert.equal(compileFormula('DAY([Validation date])', dated).type, 'number')
  // Other Formula columns as arguments.
  assert.equal(dv('EDATE([Next validation date], 1)', '2026-01-31', '1'), '2026-03-28')
  assert.equal(dv('MONTH([Next validation date])', '2026-01-31', '1'), 2)
  assert.deepEqual(formulaRefs(dated[10].formula, dated), ['d1', 'd2'])
  // Stored with ids, restored with names.
  assert.equal(formulaToStored('EDATE([Validation date], [Frequency (months)])', dated), 'EDATE({d1}, {d2})')
  assert.equal(formulaFromStored('EDATE({d1}, {d2})', dated), 'EDATE([Validation date], [Frequency (months)])')
  // Cycle through EDATE.
  const loop = [...columns, { id: 'a', name: 'A', type: 'formula', options: [], required: false, formula: 'EDATE({b}, 1)' }, { id: 'b', name: 'B', type: 'formula', options: [], required: false, formula: 'EDATE({a}, 1)' }]
  assert.deepEqual(formulaCycle(loop), ['A', 'B'])
  // Export and published HTML: a date result is a date text; a text result starting with = is still neutralised.
  const page = { ...conqPage(), columns: dated, rows: [{ id: 'r1', cells: at('2028-01-31', '1') }, { id: 'r2', cells: at('2026-03-15', '12') }, { id: 'r3', cells: { c1: 'x' } }] }
  const context = formulaContext(dated, today)
  assert.deepEqual(page.rows.map((entry) => formulaSortValue(formulaCell(dated[10], entry, context))), ['2028-02-29', '2027-03-15', ''])
  const exported = tableRows(page, page.rows, today), column = exported[0].indexOf('Next validation date')
  assert.ok(column > 0)
  assert.deepEqual(exported.slice(1).map((line) => line[column]), ['2028-02-29', '2027-03-15', ''], 'export value')
  const baked = withFormulaValues(page, today)
  assert.equal(baked.columns.at(-1).type, 'date')
  assert.deepEqual(baked.rows.map((entry) => entry.cells.f1 ?? ''), ['2028-02-29', '2027-03-15', ''], 'published value')
  const csv = tableCsv({ ...page, columns: [dated[0], dated[8], { id: 'f2', name: 'Label', type: 'formula', options: [], required: false, formula: 'IF(DAY({d1}) = 31, "=" & {c1}, "ok")' }] }, page.rows, today)
  assert.match(csv, /'=Label misprint/, 'a computed text starting with = is neutralised')
})

test('TC-OND-157: wrong kinds, wrong argument count, unknown unit and impossible dates are refused; empty or out-of-range inputs give “—” with the reason; huge month counts are bounded', () => {
  assert.match(error('EDATE([Cost], 1)', dated), /EDATE needs a date first: “\[Cost\]” is a number\./)
  assert.match(error('EDATE([Validation date], [Topic])', dated), /EDATE needs a number second: “\[Topic\]” is text\./)
  assert.match(error('EDATE([Validation date], [Closed on])', dated), /is a date/)
  assert.match(error('EOMONTH("2026-01-31", 1)', dated), /EOMONTH needs a date first/)
  assert.match(error('YEAR([Cost])', dated), /YEAR needs a date/)
  assert.match(error('DATE([Validation date], 1, 1)', dated), /DATE needs a number first/)
  assert.match(error('DATEDIF([Validation date], [Cost], "M")', dated), /DATEDIF needs a date second/)
  assert.match(error('DATEDIF([Validation date], [Closed on], 1)', dated), /DATEDIF’s unit must be "M", "Y" or "D"/)
  assert.match(error('DATEDIF([Validation date], [Closed on], "q")', dated), /unit must be "M", "Y" or "D"/)
  assert.match(error('DATEDIF([Validation date], [Closed on], "YM")', dated), /unit must be "M", "Y" or "D"/)
  assert.match(error('DATEDIF([Validation date], [Closed on], "MD")', dated), /unit must be/)
  assert.match(error('EDATE([Validation date])', dated), /EDATE needs 2 parts: EDATE\(date, months\)\./)
  assert.match(error('EDATE([Validation date], 1, 2)', dated), /EDATE needs 2 parts/)
  assert.match(error('YEAR()', dated), /YEAR needs 1 part: YEAR\(date\)\./)
  assert.match(error('DATE(2026, 1)', dated), /DATE needs 3 parts: DATE\(year, month, day\)\./)
  assert.match(error('DATEDIF([Validation date], [Closed on])', dated), /DATEDIF needs 3 parts/)
  assert.match(error('EDATE', dated), /needs its parts in brackets/)
  assert.match(error('MONTHS([Validation date])', dated), /MONTHS is not a function a formula knows: did you mean MONTH\?/)
  assert.match(error('YEAR([Validation date]) & EDATE(1, 1)', dated), /EDATE needs a date first/)
  // Impossible dates are refused with a reason, never rolled over.
  assert.deepEqual(dv('DATE(2026, 4, 31)'), { error: '31 April 2026 is not a date' })
  assert.deepEqual(dv('DATE(2026, 2, 29)'), { error: '29 February 2026 is not a date' })
  assert.match(dv('DATE(2026, 13, 1)').error, /month 13 is not between 1 and 12/)
  assert.match(dv('DATE(2026, 0, 1)').error, /month 0/)
  assert.match(dv('DATE(0, 1, 1)').error, /year 0 is not between 1 and 9999/)
  assert.match(dv('DATE(10000, 1, 1)').error, /year 10000/)
  assert.match(dv('DATE(2026, 1, 0)').error, /0 January 2026 is not a date/)
  // DATEDIF: end before start; a unit computed per row is checked per row.
  assert.deepEqual(dv('DATEDIF([Validation date], DATE(2026, 1, 1), "D")'), { error: 'the end date is before the start date' })
  assert.match(dv('DATEDIF([Validation date], [Validation date], [Topic])').error, /unit of DATEDIF must be/)
  // Empty or invalid inputs.
  assert.deepEqual(dv('EDATE([Validation date], [Frequency (months)])', '2026-01-31', ''), { error: '“Frequency (months)” is empty' })
  assert.deepEqual(dv('EDATE([Validation date], 1)', '', '1'), { error: '“Validation date” is empty' })
  assert.deepEqual(dv('YEAR([Validation date])', '2026-02-30'), { error: '“Validation date” is not a date' })
  assert.deepEqual(dv('EDATE([Validation date], [Frequency (months)])', '2026-01-31', 'six'), { error: '“Frequency (months)” is not a number' })
  // Out of range, and a huge month count answers at once.
  assert.deepEqual(dv('EDATE([Validation date], 1)', '9999-12-31'), { error: 'the date is out of range' })
  assert.deepEqual(dv('EDATE([Validation date], -1)', '0001-01-31', '1').error, 'the date is out of range')
  assert.equal(dv('EDATE([Validation date], 1)', '9999-11-30'), '9999-12-30')
  assert.equal(dv('EOMONTH([Validation date], 0)', '9999-12-01'), '9999-12-31')
  const started = Date.now()
  for (const months of ['1000000000000000', '-1000000000000000', '99999999999999999999999', '120001', '-120001']) {
    assert.deepEqual(dv('EDATE([Validation date], [Frequency (months)])', '2026-01-31', months), { error: 'the date is out of range' }, months)
    assert.deepEqual(dv(`EOMONTH([Validation date], ${months})`), { error: 'the date is out of range' }, months)
  }
  assert.deepEqual(dv('DATE(1000000000000000, 1, 1)').error, 'the year 1000000000000000 is not between 1 and 9999')
  assert.ok(Date.now() - started < 1000, 'bounded in time')
  // The 1,000 characters and 30 levels still apply.
  assert.match(error(`EDATE(${'1 + '.repeat(340)}1, 1)`, dated), /longer than 1000/)
  assert.match(error(`${'YEAR('.repeat(31)}[Validation date]${')'.repeat(31)}`, dated), /nests more than 30 levels/)
})
