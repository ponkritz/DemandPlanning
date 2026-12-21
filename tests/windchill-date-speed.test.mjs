// NFR-11 (TC-PERF-03): reading the releases of a large Windchill export stays fast — the date patterns are compiled
// once and each date text is read once — and the dates read are unchanged. Synthetic rows only.
import assert from 'node:assert/strict'
import test from 'node:test'
import { parseExportDate, windchillReleases } from '../src/windchillReleases.ts'

test('NFR-11: 40,000 export rows are read in under 2 seconds (TC-PERF-03)', () => {
  const rows = Array.from({ length: 40000 }, (_, i) => ({ Number: `DOC-${i}`, Name: `Report ${i % 900} v${i % 7}`, State: 'Released', 'Last Modified': `${1 + i % 28}-Nov-2026 09:15`, Location: `/Site/Products/Line ${i % 12}/Models/Group ${i % 40}/Release ${i % 600}/Docs` }))
  const started = performance.now()
  const result = windchillReleases(rows, Object.keys(rows[0]), { source: 'auto' })
  const took = performance.now() - started
  assert.ok(result.releases.length > 0)
  assert.ok(took < 2000, `took ${Math.round(took)} ms`)
})

test('NFR-11: the dates read are the same on the first and the second read (TC-PERF-03)', () => {
  const texts = ['2026-10-01', '27-Oct-2026 09:15', 'Oct 27, 2026', '27.10.2026', '10/27/2026', 'Thu Oct 01 09:15:23 UTC 2026', '27-Oct-2026 09:15 CET', 'not a date', '31/02/2026']
  const first = texts.map((text) => parseExportDate(text))
  assert.deepEqual(texts.map((text) => parseExportDate(text)), first)
  assert.equal(first[0], Date.UTC(2026, 9, 1))
  assert.equal(first[1], Date.UTC(2026, 9, 27, 9, 15))
  assert.equal(first[7], undefined)
  assert.equal(first[8], undefined)
})
