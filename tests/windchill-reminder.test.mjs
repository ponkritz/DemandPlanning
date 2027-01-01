import test from 'node:test'
import assert from 'node:assert/strict'
import { pictureName } from '../src/guideSteps.ts'
import { emptyReminder, isReminded, looksOld, mergeReminderText, newestDocument, parseReminder, picturesOf, remindsFor, serializeReminder, uploadState } from '../src/windchillReminder.ts'
import { pagesOfFile } from '../src/gitWatch.ts'

// CON-272…CON-277: the monthly Windchill reminder. Synthetic data only.
const name = `${'ab12'.repeat(8)}.jpg`, other = `${'cd34'.repeat(8)}.jpg`
const guide = (text, picture) => ({ filters: [{ field: 'State', condition: 'is', value: 'Released' }], steps: [{ text, ...(picture ? { picture } : {}) }] })
const file = (change = {}) => ({ ...emptyReminder(), ...change })

test('CON-273: an export counts as uploaded only by an upload in this month; due until the last day, then overdue (TC-CON-181)', () => {
  const state = (uploaded, today, on = true) => uploadState(on, uploaded, today, 7)
  assert.equal(state('2026-12-31T23:59:59.000Z', '2027-01-01'), 'due', 'last month does not count')
  assert.equal(state(undefined, '2027-01-07'), 'due', 'the last day itself')
  assert.equal(state('2026-12-05T08:00:00.000Z', '2027-01-08'), 'late')
  assert.equal(state('2027-01-01T00:00:00.000Z', '2027-01-08'), 'uploaded')
  assert.equal(state('2027-01-20T00:00:00.000Z', '2027-02-01'), 'due', 'a new month asks again')
  assert.equal(state(undefined, '2027-01-08', false), 'off')
  assert.equal(state('2027-01-02T00:00:00.000Z', '2027-01-08', false), 'uploaded')
})

test('CON-274: the export of a stream reminds by default, any other only when chosen; the people chosen, else everyone (TC-CON-182)', () => {
  assert.equal(remindsFor(undefined, true), true)
  assert.equal(remindsFor(undefined, false), false)
  assert.equal(remindsFor({ remind: false, filters: [], steps: [] }, true), false)
  assert.equal(remindsFor({ remind: true, filters: [], steps: [] }, false), true)
  assert.equal(isReminded([], ''), true)
  assert.equal(isReminded(['Tina Owner'], 'tina owner <tina@example.com>'), true)
  assert.equal(isReminded(['Tina Owner'], 'Max Member'), false)
  assert.equal(isReminded(['Tina Owner'], ''), false)
})

test('CON-272: windchill-reminder.json is read strictly, cleaned and merged by export (TC-CON-183)', () => {
  assert.throws(() => parseReminder('x'), /not valid JSON/)
  assert.throws(() => parseReminder('{"schema":2,"kind":"windchill-reminder","exports":{}}'), /not a Windchill reminder file/)
  const read = parseReminder(JSON.stringify({ schema: 1, kind: 'windchill-reminder', lastDay: 99, people: ['Tina Owner', 'x@example.com'], exports: { 'wc-1': { remind: 'yes', filters: [{ field: ' State ' }, {}], steps: [{ text: 'Open', picture: '../../access.json' }, { picture: name }, {}] }, '../x': {} } }))
  assert.deepEqual(read, { schema: 1, kind: 'windchill-reminder', lastDay: 7, people: ['Tina Owner'], exports: { 'wc-1': { filters: [{ field: 'State', condition: '', value: '' }], steps: [{ text: 'Open' }, { text: '', picture: name }] } } })
  const base = file({ exports: { a: guide('1'), b: guide('1') } })
  const merged = parseReminder(mergeReminderText(serializeReminder(base), serializeReminder({ ...base, lastDay: 5, exports: { a: guide('mine', name), b: guide('1') } }), serializeReminder({ ...base, people: ['Max Member'], exports: { a: guide('1'), b: guide('theirs', other) } }), true))
  assert.deepEqual([merged.lastDay, merged.people, merged.exports.a.steps[0].text, merged.exports.b.steps[0].text], [5, ['Max Member'], 'mine', 'theirs'], 'both saves are kept')
  assert.deepEqual([...picturesOf(merged)], [name, other])
  assert.deepEqual(pagesOfFile('data/windchill-reminder.json', 'data/planning-data.json').pages, ['admin:connections'])
})

test('CON-276: a picture is named after its content (TC-CON-184)', async () => {
  const one = await pictureName(new Uint8Array([1, 2, 3]))
  assert.match(one, /^[0-9a-f]{32}\.jpg$/)
  assert.equal(await pictureName(new Uint8Array([1, 2, 3])), one)
  assert.notEqual(await pictureName(new Uint8Array([1, 2, 4])), one)
})

test('CON-277: a file whose newest document is older than last month looks like an old export (TC-CON-185)', () => {
  const columns = ['Name', 'Last Modified'], rows = (...days) => days.map((day) => ({ Name: 'x', 'Last Modified': day }))
  assert.equal(newestDocument(rows('27-Oct-2026 09:15', '2026-12-03', 'n/a', '2099-01-01'), columns, '2027-01-04'), '2026-12-03', 'a date ahead is not counted')
  assert.equal(newestDocument(rows('2026-12-03'), ['Name'], '2027-01-04'), '', 'no date column')
  assert.equal(looksOld('2026-11-30', '2027-01-04'), true)
  assert.equal(looksOld('2026-12-01', '2027-01-04'), false)
  assert.equal(looksOld('', '2027-01-04'), false)
})
