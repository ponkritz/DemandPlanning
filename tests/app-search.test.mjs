import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { extraPlaces, faqOf, findQuestions, findWorkItems, maxWorkItems, ownItems } from '../src/appSearch.ts'

const item = (id, title, extra = {}) => ({ key: `o/p/${id}`, id, title, workItemType: 'Feature', state: 'Active', assignedTo: '', areaPath: '', iterationPath: '', tags: '', url: `https://example.invalid/${id}`, organization: 'o', project: 'p', syncedAt: '', ...extra })
const guide = readFileSync(new URL('../docs/USER-GUIDE.md', import.meta.url), 'utf8')

test('NAV-113: added pages, streams and Windchill exports of Home are found, each once; built-in and settings pages are left to their own lists (TC-NAV-76)', () => {
  const link = (key, label) => ({ key, label, icon: '', open: () => key })
  const tiles = [{ key: 'a', title: 'On-Demand', detail: '', open() {}, links: [link('ondemand:x', 'Suppliers'), link('pulse', 'Pulse Check')] }, { key: 'b', title: 'Release Details', detail: '', open() {}, links: [link('stream:DP', 'Digital Platform'), link('windchill:1', 'Service exports'), link('settings:pages', 'Pages'), link('ondemand:x', 'Suppliers')] }]
  assert.deepEqual(extraPlaces(tiles).map((entry) => [entry.label, entry.group, entry.open()]), [['Suppliers', 'On-Demand', 'ondemand:x'], ['Digital Platform', 'Release Details', 'stream:DP'], ['Service exports', 'Release Details', 'windchill:1']])
})

test('NAV-114: a work item by its number or by every word of its title; at most eight; no Removed item and none without an https link (TC-NAV-76)', () => {
  const items = [item(1234, 'Validate the gateway'), item(123, 'Gateway plan'), item(5, 'Label 123'), item(9, 'Gateway gone', { state: 'Removed' }), item(10, 'Gateway unsafe', { url: 'javascript:alert(1)' })]
  const ids = (query) => findWorkItems(items, query).map((entry) => entry.id)
  assert.deepEqual(ids('#123'), [123, 1234, 5], 'the item itself, then numbers starting with it, then titles')
  assert.deepEqual(ids('GATEWAY'), [123, 1234], 'titles starting with the word first')
  assert.deepEqual(ids('plan gateway'), [123])
  assert.deepEqual([ids(''), ids('ga'), ids('1'), ids('nothing')], [[], [], [], []], 'too short or no match')
  assert.equal(findWorkItems(Array.from({ length: 30 }, (_, at) => item(100 + at, 'Gateway')), 'gateway').length, maxWorkItems)
  const mine = [item(1, 'A', { assignedTo: 'Ana Silva' }), item(2, 'B', { assignedTo: 'Ken Ito' })]
  assert.deepEqual(ownItems(mine, { name: 'Ana Silva' }).map((entry) => entry.id), [1])
})

test('NAV-115: the Troubleshooting chapter — six groups, each question with its answer; a problem in own words finds its question (TC-NAV-77)', () => {
  const entries = faqOf(guide)
  assert.deepEqual([...new Set(entries.map((entry) => entry.group))], ['Connect and fetch data', 'Rights and saving', 'Time Writing', 'Numbers and reports', 'Pages and tables', 'Desktop app and your data'])
  assert.ok(entries.length >= 20)
  for (const entry of entries) assert.ok(entry.answer.length > 20 && !/\*\*|\]\(/.test(entry.answer), entry.question)
  assert.equal(new Set(entries.map((entry) => entry.question)).size, entries.length)
  const first = (query) => findQuestions(entries, query)[0]?.question
  assert.match(first('401'), /^"Could not fetch/)
  assert.match(first('save git'), /^I cannot save to Git/)
  assert.match(first('page missing'), /^A page is missing/)
  assert.match(first('greyed out'), /greyed out/)
  assert.deepEqual(findQuestions(entries, 'the'), [])
  assert.deepEqual(faqOf(guide.replace(/\n/g, '\r\n')), entries, 'Windows line ends')
})
