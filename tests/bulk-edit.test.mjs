import test from 'node:test'
import assert from 'node:assert/strict'
import { applyBulkEdit, bulkColumns, bulkComment, bulkCommit, bulkError, bulkResult, maxBulkRows } from '../src/bulkEdit.ts'

// OND-160…OND-163 Edit selected rows: the values set in the ticked rows, cleared fields, the History entry, rows that
// are skipped (hidden, locked, added by someone else) and the checks of the pop-up. Synthetic data only.
const random = (() => { let seed = 7; return () => (seed = (seed * 16807) % 2147483647) / 2147483647 })()
const now = () => Date.UTC(2026, 11, 18, 9)
const page = () => ({
  schema: 1, kind: 'on-demand-page', id: 'map', name: 'Resource Mapping', description: '', keyPrefix: 'RM', insights: [],
  columns: [
    { id: 'rel', name: 'Release', type: 'text', options: [], required: true },
    { id: 'rm', name: 'Release Manager', type: 'dropdown', options: ['Alex Example', 'Sam Sample'], required: false },
    { id: 'qe', name: 'QE Name', type: 'text', options: [], required: false },
    { id: 'n', name: 'Weeks', type: 'number', options: [], required: false },
    { id: 'f', name: 'Double', type: 'formula', options: [], required: false, formula: '[Weeks] * 2' },
  ],
  rows: [
    { id: 'r1', key: 'RM-261218-AAAA', seq: 1, addedBy: 'a@example.com', cells: { rel: 'R1', rm: 'Alex Example', qe: 'Q One' } },
    { id: 'r2', key: 'RM-261218-BBBB', seq: 2, addedBy: 'b@example.com', cells: { rel: 'R2', qe: 'Q Two' } },
    { id: 'r3', key: 'RM-261218-CCCC', seq: 3, addedBy: 'a@example.com', cells: { rel: 'R3', rm: 'Sam Sample' }, hidden: { by: 'x', at: '2026-12-01T00:00:00.000Z' } },
    { id: 'r4', key: 'RM-261218-DDDD', seq: 4, addedBy: 'b@example.com', cells: { rel: 'R4', rm: 'Sam Sample', qe: 'Q Four' } },
  ],
})

test('Edit selected rows: the chosen fields get one value in every ticked row, nothing else changes (TC-OND-160)', () => {
  const done = applyBulkEdit(page(), ['r1', 'r2'], { rm: 'Sam Sample', qe: 'New QE' }, { by: 'owner@example.com', random, now })
  assert.deepEqual(done.changed, ['r1', 'r2'])
  const [r1, r2, r3, r4] = done.page.rows
  assert.deepEqual(r1.cells, { rel: 'R1', rm: 'Sam Sample', qe: 'New QE' })
  assert.deepEqual(r2.cells, { rel: 'R2', rm: 'Sam Sample', qe: 'New QE' })
  assert.deepEqual(r3, page().rows[2], 'a row not ticked is left as it is')
  assert.deepEqual(r4, page().rows[3])
  const entry = r1.log.at(-1)
  assert.equal(entry.by, 'owner@example.com')
  assert.equal(entry.comment, bulkComment)
  assert.deepEqual(entry.changes, [{ column: 'rm', from: 'Alex Example', to: 'Sam Sample' }, { column: 'qe', from: 'Q One', to: 'New QE' }])
})

test('Edit selected rows: an empty value clears the field; a row that already holds the values gets no entry (TC-OND-160)', () => {
  const cleared = applyBulkEdit(page(), ['r1'], { qe: '' }, { by: 'o', random, now })
  assert.equal('qe' in cleared.page.rows[0].cells, false)
  assert.deepEqual(cleared.page.rows[0].log.at(-1).changes, [{ column: 'qe', from: 'Q One', to: '' }])
  const same = applyBulkEdit(page(), ['r4'], { rm: 'Sam Sample' }, { by: 'o', random, now })
  assert.equal(same.changed.length, 0)
  assert.equal(same.same, 1)
  assert.equal(same.page.rows[3].log, undefined)
})

test('Edit selected rows: hidden, locked and not-own rows are skipped and named (TC-OND-161)', () => {
  const mine = (row) => row.addedBy === 'a@example.com'
  const done = applyBulkEdit(page(), ['r1', 'r2', 'r3', 'r4', 'gone'], { qe: 'X' }, { by: 'a@example.com', locked: new Set(['RM-261218-DDDD']), mayChange: mine, random, now })
  assert.deepEqual(done.changed, ['r1'])
  assert.deepEqual(done.skipped.map((skip) => [skip.label, skip.why]), [['RM-0002', 'not yours'], ['RM-0003', 'hidden'], ['RM-0004', 'locked'], ['gone', 'gone']])
  assert.equal(done.page.rows[1].cells.qe, 'Q Two', 'another person\'s row is not changed')
  assert.match(bulkResult(done, ['QE Name']), /^QE Name: 1 row changed; 4 skipped — RM-0002 \(added by someone else\), RM-0003 \(hidden\), RM-0004 \(being edited by someone else\), gone \(no longer on the page\)$/)
})

test('Edit selected rows: the pop-up\'s checks — rows, fields, required, options, numbers, formulas (TC-OND-162)', () => {
  const p = page()
  assert.deepEqual(bulkColumns(p).map((column) => column.id), ['rel', 'rm', 'qe', 'n'], 'a Formula column is never set')
  assert.equal(bulkError(p, { qe: 'X' }, 0), 'Tick at least one row.')
  assert.equal(bulkError(p, { qe: 'X' }, maxBulkRows + 1), `Tick at most ${maxBulkRows} rows at a time.`)
  assert.equal(bulkError(p, {}, 2), 'Choose at least one field to change.')
  assert.equal(bulkError(p, { rel: '' }, 2), '“Release” is required: it cannot be cleared.')
  assert.equal(bulkError(p, { rm: 'Someone Else' }, 2), '“Release Manager”: the value is not in the list.')
  assert.equal(bulkError(p, { n: 'many' }, 2), '“Weeks”: the value is not a number.')
  assert.equal(bulkError(p, { f: '3' }, 2), 'A field chosen is no longer a column of the page.')
  assert.equal(bulkError(p, { rm: 'Alex Example', n: '3' }, 2), '')
  assert.equal(bulkCommit(p, ['Release Manager', 'QE Name'], 2), 'Resource Mapping: edit selected rows — Release Manager, QE Name (2 rows)')
})
