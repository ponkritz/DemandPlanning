import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeExport, numberColumn } from '../src/windchillMerge.ts'

const columns = ['Number', 'Version', 'Name', 'Last Modified']
const row = (number, version, name, day) => ({ Number: number, Version: version, Name: name, 'Last Modified': day })

test('CON-279: a file of one period is added by Number and revision (TC-CON-188)', () => {
  const held = { columns, rows: [row('DOC-1', 'A.3', 'Plan', '2025-03-01'), row('DOC-2', 'B.1', 'Spec', '2025-04-01'), row('DOC-3', 'A.1', 'Report', '2026-01-10')] }
  const next = { columns: [...columns, 'State'], rows: [{ ...row('doc-2', 'B.2', 'Spec, final', '2026-02-01'), State: 'Released' }, { ...row('DOC-1', 'B.1', 'Plan', '2026-03-01'), State: 'Released' }, { ...row('DOC-4', 'A.1', 'New', '2026-04-01'), State: 'Released' }] }
  const merged = mergeExport(held, next)
  assert.deepEqual([merged.added, merged.updated, merged.kept], [2, 1, 2])
  assert.deepEqual(merged.rows.map((entry) => `${entry.Number} ${entry.Version}`), ['DOC-1 A.3', 'DOC-3 A.1', 'doc-2 B.2', 'DOC-1 B.1', 'DOC-4 A.1'], 'an earlier revision stays, a later iteration replaces')
  assert.deepEqual(merged.columns, [...columns, 'State'])
  const again = mergeExport(merged, next)
  assert.deepEqual([again.added, again.updated, again.rows.length], [0, 3, 5], 'the same file twice adds nothing')
  assert.equal(held.rows.length, 3, 'the results so far are not changed')
})
test('CON-279: rows without a number match only when they are the same; without the column nothing is added (TC-CON-188)', () => {
  const held = { columns, rows: [row('', '', 'Loose', '2026-01-01')] }
  assert.equal(mergeExport(held, { columns, rows: [row('', '', 'Loose', '2026-01-01'), row('', '', 'Other', '2026-01-01')] }).rows.length, 2)
  assert.equal(mergeExport(held, { columns: ['Name'], rows: [{ Name: 'Loose' }] }), null)
  assert.equal(numberColumn(['Name', 'Document Number']), 'Document Number')
  assert.equal(numberColumn(['Number of pages', 'Name']), undefined)
})
