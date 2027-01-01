import assert from 'node:assert/strict'
import test from 'node:test'
import { featuresWithoutDoD } from '../src/backlogHealth.ts'
import { pickSheet } from '../src/bulkUpload.ts'
import { personEmail } from '../src/contentBulk.ts'
import { anomalies, monthForecast } from '../src/insights.ts'
import { columnsError, rowSave } from '../src/onDemand.ts'
import { numberOf } from '../src/onDemandInsights.ts'
import { blankBlock, blockDataset, narrowRows } from '../src/dashboardPages.ts'
import { readXlsx, writeXlsx } from '../src/xlsx.ts'

const person = (name, month, actual, extra = {}) => ({ month, status: 'elapsed', person: name, plan: 100, actual, capacity: 160, absence: 0, tasks: 1, planLines: 1, blankActuals: 0, streams: [], ...extra })
const table = (rows, columns = [{ id: 'c1', name: 'Topic', type: 'text', required: false, options: [] }, { id: 'c2', name: 'Tags', type: 'multi', required: false, options: ['a, b', 'a', 'b'] }]) => ({ schema: 1, kind: 'on-demand-page', id: 'p', name: 'P', description: '', keyPrefix: 'P', columns, rows, insights: [] })

test('CON-40: a removed Feature is never listed as without a DoD, also with the open ones only switched off', () => {
  const feature = (id, state) => ({ id, key: `k${id}`, workItemType: 'Feature', state, title: `F${id}`, description: '' })
  assert.deepEqual(featuresWithoutDoD([feature(1, 'New'), feature(2, 'Removed'), feature(3, 'Closed'), feature(4, 'Cut')], false).map((item) => item.id).sort(), [1, 3])
})

test('OND-105: a hidden sheet of a workbook is read as hidden and not chosen for the upload while a visible one is there', async () => {
  const sheets = await readXlsx(writeXlsx([{ name: 'Lists', rows: [['Topic', 'Tags']], hidden: true }, { name: 'Data', rows: [['Topic'], ['x']] }]))
  assert.deepEqual(sheets.map((sheet) => Boolean(sheet.hidden)), [true, false])
  assert.equal(pickSheet(table([]), sheets).name, 'Data')
  assert.equal(pickSheet(table([]), [sheets[0]]).name, 'Lists', 'a workbook with hidden sheets only')
})

test('DPF-06: a name that two people have gives no email; one person’s name gives theirs', () => {
  const people = [{ name: 'Ana Costa', email: 'ana@example.com' }, { name: 'Ana Costa', email: 'ana2@example.com' }, { name: 'Ben Li', email: 'ben@example.com' }]
  assert.equal(personEmail('ana costa', people), '')
  assert.equal(personEmail('Ben Li', people), 'ben@example.com')
})

test('CAP-125: before the first weekday of the month nothing is projected and nobody is behind the plan', () => {
  const forecast = monthForecast([person('Ana', '2026-11', 0)], '2026-11', '2026-11-01')
  assert.deepEqual([forecast.share, forecast.vsPlan, forecast.people[0].status, forecast.counts['not-started']], [0, 0, 'not-started', 1])
})

test('CAP-125: an unusual month needs enough months with hours, and has no percentage without a typical figure', () => {
  const months = ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09']
  assert.deepEqual(anomalies(months.map((month, at) => person('Ana', month, at === 5 ? 160 : 0))), [], 'one month with hours says nothing about the others')
  const half = anomalies(months.map((month, at) => person('Ben', month, at < 2 ? 0 : 100 + at)))
  assert.ok(half.every((entry) => entry.change == null || Number.isFinite(entry.change)))
  assert.ok(half.every((entry) => entry.kind === (entry.actual > entry.typical ? 'spike' : 'drop')))
})

test('OND-28: an edit, hide or delete of a row deleted in Git meanwhile is refused; the row is not made again', () => {
  const row = { id: 'r1', key: 'P-1', cells: { c1: 'x' } }
  for (const action of ['update', 'hide', 'show', 'delete']) assert.throws(() => rowSave(table([]), row, action, { by: 'Ana' }), /deleted in Git by someone else/)
  assert.equal(rowSave(table([]), row, 'add', { by: 'Ana' }).page.rows.length, 1)
})

test('OND-21: one option with a comma changed into two options is a change in the row’s log', () => {
  const saved = rowSave(table([]), { id: 'r1', cells: { c1: 'x', c2: ['a, b'] } }, 'add', { by: 'Ana' }).page
  const next = rowSave(saved, { ...saved.rows[0], cells: { c1: 'x', c2: ['a', 'b'] } }, 'update', { by: 'Ben' }).page
  assert.equal(next.rows[0].log.length, saved.rows[0].log.length + 1)
})

test('OND-26: two columns of one name that the saved page already has do not stop another change; a third one does', () => {
  const draft = (id, name) => ({ id, name, type: 'text', required: false, options: [] })
  const saved = [{ name: 'Topic' }, { name: 'Topic' }]
  assert.equal(columnsError([draft('a', 'Topic'), draft('b', 'Topic'), draft('c', 'New')], 'column', undefined, saved), '')
  assert.match(columnsError([draft('a', 'Topic'), draft('b', 'Topic'), draft('c', 'topic')], 'column', undefined, saved), /two columns named/)
  assert.match(columnsError([draft('a', 'Topic'), draft('b', 'Topic')]), /two columns named/)
})

test('OND-14: only a plain decimal number is a number in a chart', () => {
  assert.deepEqual(['12', '-3.5', '.5', '+4'].map((text) => numberOf(text)), [12, -3.5, 0.5, 4])
  assert.deepEqual(['0x10', '1e3', 'Infinity', '12a', ''].map((text) => numberOf(text)), [null, null, null, null, null])
})

test('TVL-26: a filter on Status narrows a Tool Validations block that hides Status', () => {
  const status = { id: 'tv-status', name: 'Status', type: 'dropdown', required: false, options: ['OK', 'Overdue'] }
  const page = table([{ id: 'r1', cells: { c1: 'x', 'tv-status': 'OK' } }, { id: 'r2', cells: { c1: 'y', 'tv-status': 'Overdue' } }], [{ id: 'c1', name: 'Tool', type: 'text', required: false, options: [] }, status])
  const dataset = { key: 'tools:master', name: 'Tools', page }, block = { ...blankBlock(dataset, 'b1', 'kpi'), source: 'tools:master', hideStatus: true, period: '' }
  const shown = blockDataset(dataset, block)
  assert.equal(shown.page.columns.length, 1, 'the block does not offer Status')
  assert.deepEqual(narrowRows(shown, block, null, [{ id: 'f', source: 'tools:master', column: 'tv-status' }], { f: ['Overdue'] }).page.rows.map((row) => row.id), ['r2'])
})
