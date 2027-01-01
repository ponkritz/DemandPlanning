import test from 'node:test'
import assert from 'node:assert/strict'
import { readCsv } from '../src/xlsx.ts'
import { csvSafe } from '../src/csv.ts'
import { utcDateOf, utcMonthKey } from '../src/businessTime.ts'
import { previousMonth } from '../src/monthMath.ts'
import { holidayHoursOf } from '../src/regionalHolidays.ts'
import { groupedSlots } from '../src/chartElements.ts'
import { compact } from '../src/chartGrid.ts'
import { labelStyle } from '../src/chartColors.ts'
import { freeTabPageName } from '../src/pageTabs.ts'
import { removeListBlock } from '../src/sharedLists.ts'
import { dropDraft, findDraft, keepDraft } from '../src/rowLocks.ts'

test('OND-105, OND-136: the separator of a CSV file is the one its lines agree on, not the one of a long heading', () => {
  assert.deepEqual(readCsv('Name, first, last;Hours\nA;1\nB;2\n'), [['Name, first, last', 'Hours'], ['A', '1'], ['B', '2']])
  assert.deepEqual(readCsv('Name,Hours\n"a;b;c",1\n'), [['Name', 'Hours'], ['a;b;c', '1']])
  assert.deepEqual(readCsv('Name\tHours\nA\t1\n'), [['Name', 'Hours'], ['A', '1']])
})

test('OND-108: a plain negative number stays a number; signs with a space or a second line are made safe', () => {
  assert.equal(csvSafe('-1,250.5'), '-1,250.5')
  assert.equal(csvSafe('- 5'), "'- 5")
  assert.equal(csvSafe('=1+1'), "'=1+1")
})

test('NAV-51: a day or month that does not exist is no date', () => {
  assert.equal(utcDateOf('2026-02-28'), '2026-02-28')
  assert.equal(utcDateOf('2026-02-31'), undefined)
  assert.equal(utcMonthKey('2026-13'), undefined)
  assert.equal(previousMonth('2026-01'), '2025-12')
  assert.equal(previousMonth('soon'), '')
})

test('CAP-76: the hours of a holiday are a plain number', () => {
  assert.equal(holidayHoursOf('7.5').hours, 7.5)
  for (const text of ['0x10', '1e2', '-1', '1001']) assert.ok(holidayHoursOf(text).problem, text)
})

test('CHT-40: many grouped bars in a narrow band never leave it', () => {
  const { size, offsets } = groupedSlots(20, 40)
  assert.ok(offsets[0] - size / 2 >= -10.001 && offsets.at(-1) + size / 2 <= 10.001)
})

test('CHT-51: cards move up within the columns of the grid shown', () => {
  const cards = [{ id: 'wide', x: 0, key: 0, w: 4, h: 2, card: true }, { id: 'next', x: 2, key: 0, w: 4, h: 2, card: true }]
  assert.deepEqual(compact(cards, [], 0, 8).next, { x: 4, y: 0, w: 4, h: 2, card: true }, 'beside it when there is room')
  assert.deepEqual(compact(cards, [], 0, 6).next, { x: 2, y: 2, w: 4, h: 2, card: true }, 'below it, never past the last column')
})

test('CHT-28: the label on a colour takes the text that can be read on it', () => {
  assert.equal(labelStyle('var(--viz-series-1)'), undefined)
  assert.equal(labelStyle('var(--viz-series-3)').fill, 'var(--viz-on)')
  assert.equal(labelStyle('var(--viz-other)').fill, 'var(--text)')
  assert.notEqual(labelStyle('#ffffff').fill, labelStyle('#000000')?.fill)
})

test('PGB-34: a new tab whose page name is in use gets the next free name', () => {
  const first = freeTabPageName('Plan', 'Hours', [])
  assert.equal(freeTabPageName('Plan', 'Hours', [first.toUpperCase()]), `${first} (2)`)
  assert.ok(freeTabPageName('P'.repeat(60), 'T'.repeat(40), [freeTabPageName('P'.repeat(60), 'T'.repeat(40), [])]).length <= 80)
})

test('LST-12: a list is not removed while a page that may use it is not read', () => {
  const args = [{ email: 'lead@example.com', viewingAs: '', readOnly: false, can: () => true }, { connected: true, readOnly: false, isSample: false }, { loaded: true, error: '' }, []]
  assert.match(removeListBlock(...args, { loaded: false, unread: 0 }), /still being read/)
  assert.match(removeListBlock(...args, { loaded: true, unread: 2 }), /2 On-Demand pages could not be read/)
})

test('OND-37: a draft that the browser cannot store is kept until the app closes', () => {
  const full = { getItem: () => null, setItem: () => { throw new Error('full') } }
  const now = Date.parse('2026-12-01T10:00:00Z')
  const draft = { scope: 'example/store', page: 'p-1', row: 'r-1', by: 'lead@example.com', at: new Date(now).toISOString(), cells: { a: 'typed' }, base: { a: 'old' } }
  keepDraft(full, draft, now)
  assert.equal(findDraft(full, draft, now)?.cells.a, 'typed')
  dropDraft(full, draft, now)
  assert.equal(findDraft(full, draft, now), null)
})
