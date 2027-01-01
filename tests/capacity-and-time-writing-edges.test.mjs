import test from 'node:test'
import assert from 'node:assert/strict'
import { titleHas } from '../src/bucketRules.ts'
import { defaultCapacitySettings, holidayRegion, normalizeStandardHours, plainDecimal, replacedCapacityValues } from '../src/capacity.ts'
import { dpTitleScore } from '../src/dpBoardMatch.ts'
import { monthLabelOfKey } from '../src/featureMonths.ts'
import { buildHistoryFile, monthFirstOf, parseHistorySheet, withHistory } from '../src/history.ts'
import { monthTaskCandidates, ownsTask } from '../src/myWork.ts'
import { templateReplaces } from '../src/myStoryTemplates.ts'
import { matchPatterns } from '../src/namingPatterns.ts'
import { actualsWindow, teamCapacity } from '../src/teamCapacity.ts'
import { dayOf, isDay, maxTools, mergeSource, mergeSummary, parseToolValidations } from '../src/toolValidations.ts'
import { emptyFile, streamSourceId } from '../src/toolValidationsBasics.ts'

const item = (id, over = {}) => ({ key: `example/Sample/${id}`, organization: 'example', project: 'Sample', id, workItemType: 'Task', title: `Item ${id}`, description: '', acceptanceCriteria: '', state: 'Active', areaPath: 'Sample', iterationPath: 'Sample', assignedTo: '', tags: '', originalEstimate: null, completedWork: null, remainingWork: null, startDate: null, finishDate: null, targetDate: null, createdDate: '2026-10-01', changedDate: '2026-10-01', closedDate: null, parentId: null, url: `https://example.invalid/${id}`, ...over })

test('CAP-46: a space in a rule word also fits a hyphen or an underscore in the title', () => {
  for (const title of ['Annual Leave', 'Annual-Leave 2026', 'My_Annual_Leave']) assert.equal(titleHas(title, ['annual leave']), true, title)
  assert.equal(titleHas('Manual leaver', ['annual leave']), false)
})

test('SET-81: broken standard hours, deductions and locked figures are named; a list without a usable line gives the default', () => {
  assert.equal(plainDecimal('7.5'), 7.5)
  for (const value of ['0x10', '1e3', true, '', null]) assert.ok(Number.isNaN(plainDecimal(value)), String(value))
  assert.deepEqual(normalizeStandardHours([{ label: 'Meetings', hours: 'many' }]), normalizeStandardHours(undefined))
  assert.deepEqual(normalizeStandardHours([]), [], 'an emptied breakup stays empty')
  const named = replacedCapacityValues({ standardHours: [{ label: 'Meetings', hours: 'many' }], teamCapacityDeductions: { travel: 'x', breaks: 4 }, figureLocks: { '2026-09': [{ people: [{ name: 'Ana Costa', funded: 'broken' }] }] } }).map((entry) => entry.label)
  assert.equal(named.length, 3, named.join(' | '))
  assert.ok(named.includes('Locked figures of 2026-09'))
})

test('CAP-11: a country code counts only when it stands apart; two countries give no region', () => {
  assert.equal(holidayRegion('Public holidays - nl'), 'Netherlands')
  assert.equal(holidayRegion('NL Public Holidays'), 'Netherlands')
  assert.equal(holidayRegion('Holidays IN the summer'), null)
  assert.equal(holidayRegion('Holidays India and Netherlands'), null)
})

test('HIS-02: dates follow the order of the sheet; hours that are no number are named with their cell', () => {
  assert.deepEqual(monthFirstOf(['5/1/2026', '5/20/2026']), { monthFirst: true, unclear: false })
  assert.deepEqual(monthFirstOf(['5/1/2026', '20/5/2026']), { monthFirst: false, unclear: false })
  assert.deepEqual(monthFirstOf(['5/1/2026']), { monthFirst: false, unclear: true })
  const sheet = [['QA/QE', 'Month(Date)', 'Stream(Features)', 'Expected', 'Actual'], ['Ana Costa', '5/20/2026', 'Alpha', '8h', '4'], ['Ana Costa', '6/1/2026', 'Alpha', '-3', '']]
  const parsed = parseHistorySheet(sheet, '2026-10')
  assert.deepEqual(parsed.rows.map((row) => [row.month, row.planned, row.actual]), [['2026-05', undefined, 4]])
  assert.deepEqual(parsed.unreadable.map((entry) => [entry.row, entry.column, entry.value]), [[2, 'Expected', '8h'], [3, 'Expected', '-3']])
  assert.match(parsed.skipped[0].reason, /not a number/)
})

test('HIS-07: a row whose Epic No is not in the data goes to the Epic of its stream; removed Epics and Features place nothing', () => {
  const rows = [{ person: 'Ana Costa', month: '2026-05', epicId: 999, featureId: 21, stream: 'Alpha', activity: 'Alpha 1.0', type: '', actual: 4 }]
  const file = buildHistoryFile({ source: 'a.xlsx', sheet: 'S', cutoff: '2026-10', rows, people: {}, streamEpics: { Alpha: 10 }, importedBy: 'Ana Costa' })
  const result = withHistory([item(10, { workItemType: 'Epic', title: 'Alpha' }), item(21, { workItemType: 'Feature', title: 'Gone', parentId: 10, state: 'Removed' })], file)
  const byId = new Map(result.items.map((entry) => [entry.id, entry]))
  const task = result.items.find((entry) => entry.workItemType === 'Task')
  const chain = []; for (let next = task; next; next = byId.get(next.parentId)) chain.push(next)
  assert.equal(chain.at(-1).id, 10)
  assert.ok(!chain.some((entry) => entry.id === 21), 'not under the removed Feature')
})

test('HIS-03: a cut-off that is no month and too many rows before it are refused when the file is built', () => {
  const input = { source: 'a.xlsx', sheet: 'S', rows: [], people: {}, streamEpics: {}, importedBy: 'Ana Costa' }
  assert.throws(() => buildHistoryFile({ ...input, cutoff: '2026-13' }), /valid cut-off month/)
})

test('ACT-03: an unassigned month Task under my Feature is mine, as the capacity counts it', () => {
  const me = { name: 'Ana Costa' }, feature = item(20, { workItemType: 'Feature', title: 'Alpha 1.0', assignedTo: 'Ana Costa', parentId: 10 })
  const story = item(30, { workItemType: 'User Story', title: 'Alpha 1.0 - Time Writing', parentId: 20, assignedTo: 'Ana Costa' }), task = item(40, { title: 'October 2026 | Alpha 1.0', parentId: 30 })
  assert.equal(ownsTask(task, feature, me), true)
  assert.equal(ownsTask({ ...task, assignedTo: 'Ben Ode' }, feature, me), false)
  const rows = monthTaskCandidates([item(10, { workItemType: 'Epic', title: 'Alpha' }), feature, story, task], me, 'October 2026')
  assert.deepEqual(rows.map((row) => row.status), ['exists'], 'it is not suggested again')
})

test('STT-07: a template asks only when it would replace typed text', () => {
  const filled = { title: 'From template', description: 'Text' }
  assert.equal(templateReplaces({ title: '', description: '' }, null), '')
  assert.equal(templateReplaces(filled, filled), '')
  assert.equal(templateReplaces({ title: 'Mine', description: 'Text' }, filled), 'title')
  assert.equal(templateReplaces({ title: 'Mine', description: 'Mine too' }, null), 'title and the description')
})

test('QV-55: the document of a release is the Title without the text the pattern found', () => {
  assert.equal(matchPatterns('v2 Test Tools v2', [{ label: 'Tools', pattern: '*Test Tools {*}' }]).document, 'v2 Test Tools')
})

test('DPF-04: titles in another script are compared letter by letter', () => {
  assert.ok(dpTitleScore('DP | Überwachung | v1.0', 'Überwachung', 'DP', '1.0') > dpTitleScore('DP | Änderung | v1.0', 'Überwachung', 'DP', '1.0'))
})

test('CAP-82: a month that is no month has no label and no window', () => {
  assert.equal(monthLabelOfKey('2026-13'), '2026-13')
  assert.equal(actualsWindow('2026-13', defaultCapacitySettings, new Date('2026-10-05T00:00:00Z')).open, false)
})

test('TVL-02: a day before the year 1000 is no day, a time without a zone keeps its day, broken highlights give the defaults', () => {
  assert.equal(isDay('0050-03-01'), false)
  assert.equal(dayOf('2026-10-27T00:00:00'), '2026-10-27')
  const parsed = parseToolValidations(JSON.stringify({ schema: 1, kind: 'tool-validations', tools: [], highlights: 'red' }))
  assert.equal(parsed.file.highlights, undefined)
  assert.deepEqual(parsed.refused.map((entry) => entry.name), ['Due date highlights'])
})

test('TVL-02: a merge says how many tools did not fit in the list', () => {
  const inputs = Array.from({ length: maxTools + 2 }, (_, at) => ({ name: `Tool ${at}`, version: '1' }))
  const result = mergeSource(emptyFile(), streamSourceId, inputs, '2026-10-27T00:00:00Z')
  assert.deepEqual([result.added.length, result.left], [maxTools, 2])
  assert.match(mergeSummary(result), /2 not added: the list holds at most 5000 tools/)
})

test('CAP-81: the person panel counts the Tasks that the Stream filter leaves out', () => {
  const items = [item(1, { workItemType: 'Epic', title: 'Alpha' }), item(2, { workItemType: 'Epic', title: 'Beta' }), ...[1, 2].flatMap((epic) => [item(epic * 10, { workItemType: 'Feature', title: `F${epic}`, parentId: epic, assignedTo: 'Ana Costa' }), item(epic * 100, { workItemType: 'User Story', title: `F${epic} - Time Writing`, parentId: epic * 10 }), item(epic * 1000, { title: `October 2026 | F${epic}`, parentId: epic * 100, assignedTo: 'Ana Costa', originalEstimate: 8 })])]
  const row = (filter) => teamCapacity({ items, month: '2026-10', settings: defaultCapacitySettings }, filter).rows.find((entry) => entry.name === 'Ana Costa')
  assert.deepEqual([row({}).tasks.length, row({}).otherStreamTasks], [2, 0])
  const narrowed = row({ streams: ['example/Sample/1'] })
  assert.deepEqual([narrowed.tasks.length, narrowed.otherStreamTasks], [1, 1])
})
