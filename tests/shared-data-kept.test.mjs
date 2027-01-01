import test from 'node:test'
import assert from 'node:assert/strict'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { labelProblems, parseEpicSetup, serializeEpicSetup } from '../src/epicSetup.ts'
import { maxStories, parseFeatureSetup, serializeFeatureSetup } from '../src/featureSetup.ts'
import { shortId } from '../src/gitSaveQueue.ts'
import { conqPage, limitProblem, maxColumns, maxOptions, maxRows, mergeOnDemandText, parseOnDemandPage, serializeOnDemandPage } from '../src/onDemand.ts'
import { writePageFile } from '../src/pageFilesGit.ts'
import { builtInFormSetup, customIdPattern, mergePiFormText, newFieldId, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { convertedFiles } from '../src/rowFiles.ts'
import { requireRowPage } from '../src/rowPageGit.ts'
import { createList, emptySharedLists, listIdPattern, mergeSharedListsText, newListId, parseSharedLists, serializeSharedLists, upsertSharedList } from '../src/sharedLists.ts'
import { mergeTableFormulasText } from '../src/tableFormulas.ts'

// GIT-71…GIT-73, EPS-13, EPS-14: two people's saves of one shared file never lose what one of them entered. Synthetic
// data only; Git is the fake one of the E2E suite.
const config = { owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }
const at = '2026-12-27T10:00:00Z'
const page = (rows = [], columns = [{ id: 'c1', name: 'Category', type: 'text', options: [], required: false }]) => ({ ...conqPage(), id: 'board', name: 'Board', columns, rows })
const rowsOf = (count, prefix = 'r') => Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index}`, cells: { c1: `v${index}` } }))
const text = (value) => serializeOnDemandPage(value, { fill: false })

test('GIT-71: a save of a page that someone deleted meanwhile is refused; a new page is still created (TC-GIT-66)', async () => {
  const gh = fakeGitHub({ files: {} })
  const base = text(page()), mine = text(page(rowsOf(1)))
  const change = (extra) => ({ text: mine, base: null, at, message: 'save', merge: mergeOnDemandText, ...extra })
  await assert.rejects(writePageFile(config, 'token', 'board', change({ base }), 'Board--board', gh.fetch), /“Board” was deleted in Git by someone else.*Your change is kept here/)
  await assert.rejects(writePageFile(config, 'token', 'board', change({ existed: () => true }), null, gh.fetch), /was deleted in Git/)
  assert.equal(gh.read('on-demand/Board--board.json'), null, 'nothing written')
  const made = await writePageFile(config, 'token', 'board', change({ existed: () => false }), null, gh.fetch)
  assert.equal(gh.read('on-demand/Board--board.json'), made.text)
  // Kept as row files by someone meanwhile: no single file next to the folder.
  const rows = fakeGitHub({ files: Object.fromEntries(Object.entries(convertedFiles(page(rowsOf(1)), 'Board--board').files).filter(([path, value]) => value != null && path.startsWith('on-demand/Board--board/'))) })
  await assert.rejects(writePageFile(config, 'token', 'board', change({ base }), 'Board--board', rows.fetch), /is now kept as row files/)
  assert.equal(rows.read('on-demand/Board--board.json'), null)
  // A row's file only in a folder that still has its page.json.
  await requireRowPage(config, 'token', 'Board', 'Board--board', rows.fetch)
  await assert.rejects(requireRowPage(config, 'token', 'Board', 'Gone--gone', rows.fetch), /was deleted in Git/)
})

test('GIT-72: a page over a limit is read whole and never written shorter (TC-GIT-67)', () => {
  // Read: every row, column and option of the file.
  const raw = JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'board', name: 'Board', columns: Array.from({ length: maxColumns + 1 }, (_, index) => ({ id: `c${index}`, name: `C${index}`, type: index ? 'text' : 'dropdown', options: Array.from({ length: index ? 0 : maxOptions + 1 }, (__, option) => `o${option}`) })), rows: rowsOf(maxRows + 1) })
  const read = parseOnDemandPage(raw)
  assert.deepEqual([read.rows.length, read.columns.length, read.columns[0].options.length], [maxRows + 1, maxColumns + 1, maxOptions + 1])
  // Written: refused, each limit named.
  assert.throws(() => text(page(rowsOf(maxRows + 1))), /“Board” would have 5,001 rows; one file holds at most 5,000\. Nothing was cut/)
  assert.match(limitProblem(page([], read.columns)), /61 columns; a page holds at most 60/)
  assert.match(limitProblem(page([], [read.columns[0]])), /“C0” would have 201 options; a column holds at most 200/)
  assert.equal(limitProblem({ ...page(rowsOf(maxRows + 1)), storage: 'rows' }), '', 'row files: no limit of rows')
  assert.equal(limitProblem(page(rowsOf(maxRows))), '')
  // The merge of two saves: each fits, together they do not.
  const base = text(page()), mine = text(page(rowsOf(3000, 'a'))), theirs = text(page(rowsOf(3000, 'b')))
  assert.throws(() => mergeOnDemandText(base, mine, theirs, true), /6,000 rows/)
  assert.equal(parseOnDemandPage(mergeOnDemandText(base, text(page(rowsOf(2, 'a'))), theirs, true)).rows.length, 3002)
  const formulas = (prefix) => JSON.stringify({ schema: 1, kind: 'table-formulas', tables: { 'v/source': { columns: Array.from({ length: 6 }, (_, index) => ({ id: `${prefix}${index}`, name: `${prefix} ${index}`, formula: '1' })) } } })
  assert.throws(() => mergeTableFormulasText(null, formulas('fa'), formulas('fb'), true), /at most 10 Formula columns; together there are 12/)
})

test('GIT-73: a list or a PI Review field added by two people at the same time stays for both (TC-GIT-68)', () => {
  assert.match(shortId(8), /^[a-z0-9]{8}$/)
  const source = { kind: 'azure-team', server: 'https://dev.azure.com/example', project: 'Project', team: 'QE Team' }
  const add = (name, member) => upsertSharedList(emptySharedLists(), createList(emptySharedLists(), { name, source, members: [{ name: member }] }, { by: 'Ana Costa' }))
  const [mine, theirs] = [add('QE team', 'Ana Costa'), add('QE-team', 'Ben Okafor')]
  assert.notEqual(mine.lists[0].id, theirs.lists[0].id)
  assert.ok(listIdPattern.test(newListId('x'.repeat(200), [])))
  const empty = serializeSharedLists(emptySharedLists())
  const both = parseSharedLists(mergeSharedListsText(empty, serializeSharedLists(mine), serializeSharedLists(theirs), true))
  assert.deepEqual(both.lists.map((list) => [list.name, list.items[0].name]).sort(), [['QE team', 'Ana Costa'], ['QE-team', 'Ben Okafor']])
  // The very same name: both stay, the one not in Git yet is renamed.
  const same = parseSharedLists(mergeSharedListsText(empty, serializeSharedLists(mine), serializeSharedLists(add('QE team', 'Ben Okafor')), true))
  assert.deepEqual(same.lists.map((list) => [list.name, list.items[0].name]), [['QE team', 'Ben Okafor'], ['QE team (2)', 'Ana Costa']])

  const taken = builtInFormSetup().fields.map((field) => field.id)
  const ids = new Set(Array.from({ length: 200 }, () => newFieldId(taken)))
  assert.equal(ids.size, 200); for (const id of ids) assert.match(id, customIdPattern)
  const base = serializePiFormSetup(builtInFormSetup())
  const field = (label) => { const setup = builtInFormSetup(); setup.fields.push({ id: newFieldId(taken), label, heading: label, type: 'longtext', options: [], required: false, defaultValue: '', help: '' }); return serializePiFormSetup(setup) }
  const merged = parsePiFormSetup(mergePiFormText(base, field('Customer impact'), field('Dependencies'), true))
  assert.deepEqual(merged.fields.slice(-2).map((entry) => entry.label).sort(), ['Customer impact', 'Dependencies'])
  // Two changes that do not fit together (one heading twice): refused, neither is dropped without a word.
  assert.throws(() => mergePiFormText(base, field('Owner'), field('Owner'), true), /two changes do not fit together.*Your change is kept here/)
})

test('EPS-13: a field with a blank, repeated or reserved label is named before a save would drop it (TC-EPS-13)', () => {
  const field = (label) => ({ label, type: 'text', ifEmpty: 'warn', into: 'description' })
  const fields = ['Program', 'program ', '', 'Feature', 'Site'].map(field)
  assert.deepEqual(labelProblems(fields), ['program', '(no label)', 'Feature'])
  assert.deepEqual(labelProblems([field('Program'), field('Site')]), [])
  // Exactly those are the ones the file would lose.
  const kept = parseEpicSetup(serializeEpicSetup({ schema: 1, kind: 'epic-setup', lists: [], epics: [{ epicId: 1, epicTitle: 'E', fields }] })).epics[0].fields
  assert.equal(kept.length, fields.length - labelProblems(fields).length)
})

test('EPS-14: a Release Classification value keeps as many User Stories as the Epic (TC-EPS-14)', () => {
  const stories = Array.from({ length: 25 }, (_, index) => ({ title: `Story ${index + 1}`, description: '' }))
  const file = { schema: 1, kind: 'feature-setup', epics: [{ epicId: 1, epicTitle: 'E', featureDoD: 'Done', stories, timeWritingStory: { title: 'TW', description: '' }, task: { title: 'T' }, classSets: { Major: { featureDoD: 'Done', stories } } }] }
  const [saved] = parseFeatureSetup(serializeFeatureSetup(file)).epics
  assert.deepEqual([saved.stories.length, saved.classSets.Major.stories.length, maxStories], [25, 25, 1000])
})
