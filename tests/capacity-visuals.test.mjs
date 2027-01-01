import test from 'node:test'
import assert from 'node:assert/strict'
import { capacityDatasets, capacityVisuals, isChanged, moveVisual, monthsSource, orderVisuals, readVisualChange, streamsSource, unplannedSource, visualKey, visualOrderKey } from '../src/capacityVisuals.ts'
import { blankBlock, narrowRows } from '../src/dashboardPages.ts'

const row = (person, month, plan, actual, streams = []) => ({ month, status: 'elapsed', person, region: 'Europe', role: 'Developer', plan, actual, capacity: 160, absence: 8, holiday: 0, reserved: 0, tasks: 1, contractual: 168, work: actual, training: 0, npraOther: 0, activities: 0, planLines: 1, blankActuals: 0, streams })

test('a visual keeps only the settings that can be read, and never a figure', () => {
  assert.deepEqual(readVisualChange(null), {})
  assert.deepEqual(readVisualChange([1]), {})
  assert.deepEqual(readVisualChange({ title: '  Load  ', width: 6, height: 'small', off: true, rows: 15, hidden: { Cards: ['Change', 3, 'Change'], Empty: [] }, hours: 120 }), { title: 'Load', width: 6, height: 'small', off: true, rows: 15, hidden: { Cards: ['Change'] } })
  assert.deepEqual(readVisualChange({ title: ' ', width: 5, height: 'huge', off: 'yes', rows: 7, chart: { type: 'bar' } }), {}, 'a damaged entry shows the original')
  assert.equal(isChanged({}), false)
  for (const id of Object.keys(capacityVisuals)) assert.match(visualKey(id), /^[\w:.-]{1,80}$/)
  assert.match(visualOrderKey('capacity'), /^[\w:.-]{1,80}$/)
})

test('a chart in place of a visual is checked as a dashboard block and reads the hours of these tabs only', () => {
  const [months] = capacityDatasets([row('Ann Example', '2026-01', 100, 90)], null)
  const block = { ...blankBlock(months, 'demand', 'bar'), title: 'Plan per role', category: 'role', measure: 'sum', value: 'planned' }
  assert.equal(readVisualChange({ chart: block }).chart.title, 'Plan per role')
  assert.equal(readVisualChange({ chart: { ...block, source: 'azure:work' } }).chart, undefined)
})

test('the saved order holds, a new visual keeps its place, and a move steps past a hidden one', () => {
  assert.deepEqual(orderVisuals(['a', 'b', 'c'], undefined), ['a', 'b', 'c'])
  assert.deepEqual(orderVisuals(['a', 'new', 'b', 'c'], ['c', 'a', 'b', 'gone']), ['c', 'a', 'new', 'b'])
  assert.deepEqual(moveVisual(['a', 'b', 'c'], 'c', -1, (id) => id === 'b'), ['c', 'a', 'b'])
  assert.deepEqual(moveVisual(['a', 'b', 'c'], 'a', 1, (id) => id === 'b'), ['b', 'c', 'a'])
  assert.deepEqual(moveVisual(['a', 'b'], 'a', -1, () => false), ['a', 'b'])
})

test('the hours behind a changed chart are the hours of the tabs', () => {
  const rows = [row('Ann Example', '2026-01', 100, 90, [{ key: 'e1', title: 'Alpha', plan: 60, actual: 50 }, { key: 'e2', title: 'Beta', plan: 40, actual: 40 }]), row('Bo Example', '2026-01', 80, 120, [{ key: 'e1', title: 'Alpha', plan: 80, actual: 120 }])]
  const problems = { overrun: { feature: [{ key: 'f', title: 'Feature one', work: 12.345, colorKey: 'e1', group: 'Alpha', tasks: 2 }], epic: [], total: 12.345, tasks: 2 }, adhoc: { feature: [], epic: [], total: 0, tasks: 0 } }
  const sets = capacityDatasets(rows, problems)
  assert.deepEqual(sets.map((set) => set.key), [monthsSource, streamsSource, unplannedSource])
  const total = (set, column) => set.page.rows.reduce((sum, entry) => sum + Number(entry.cells[column]), 0)
  assert.deepEqual([total(sets[0], 'planned'), total(sets[0], 'actual'), total(sets[1], 'planned'), total(sets[1], 'actual')], [180, 210, 180, 210])
  assert.deepEqual(sets[2].page.rows[0].cells, { feature: 'Feature one', stream: 'Alpha', type: 'Overrun', hours: '12.35', tasks: '2' })
  // Every visual that can be another chart starts with columns its data has.
  for (const [id, def] of Object.entries(capacityVisuals)) if (def.chart) {
    const set = sets.find((entry) => entry.key === def.chart.source), has = (column) => set.page.columns.some((entry) => entry.id === column)
    assert.ok(has(def.chart.category) && has(def.chart.value) && (!def.chart.second || has(def.chart.second)), id)
    const block = { ...blankBlock(set, id, def.chart.type), title: def.title, ...def.chart }
    assert.ok(narrowRows(set, block, null))
    assert.equal(readVisualChange({ chart: block }).chart?.category, def.chart.category, id)
  }
})
