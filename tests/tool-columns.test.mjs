import test from 'node:test'
import assert from 'node:assert/strict'
import { listColumns, removeValueLists, columnCell, columnsOf, dueSoonDays, editOf, editProblem, emptyFile, guessMapping, mappingFor, mergeSource, mergeToolValidationsText, parseToolValidations, saveTool, serializeToolValidations, startingColumns, validationStatus, noDueStatus, validationStatuses, knownValidationStatuses, valueProblem, keepValue, withColumns, azureColumnLocked, draftOf, draftProblem, draftRewrite, listValue, moveColumn, removeColumn, saveColumn, valuesCount, mappableColumns, setHighlights, typeChange, columnRemoveReason } from '../src/toolValidations.ts'
import { toolDatasets, toolColumnFields, toolRows } from '../src/dashboardSources.ts'
import { tableCsv } from '../src/tableDefaults.ts'
import { fitTableView } from '../src/tableViews.ts'
import { columnsReason, listReason } from '../src/toolValidationsBasics.ts'

// TVL-44…TVL-50: the Tool Validations master list's columns (schema 2) — TC-TVL-41…TC-TVL-47.
const at = '2026-12-01T10:00:00Z', today = '2026-12-15'
const entry = (name, version, extra = {}) => ({ name, version, manual: [], sources: { stream: { inSource: true } }, addedAt: at, ...extra })
const text = (tools = [], extra = {}) => JSON.stringify({ schema: 1, kind: 'tool-validations', defaultDays: 60, owners: [], sources: [{ id: 'stream', kind: 'stream', name: 'Tool Validations', mapping: { periodUnit: 'months', confirmed: false } }], tools, tabs: [], ...extra })
const ids = (columns) => columns.map((column) => column.id)
// The starting set of v21.4 (before TVL-59) — a team's file that stores it keeps it exactly, calculated columns included.
const v21Set = [
  { id: 'tool-id', name: 'Tool ID', type: 'text', field: 'id' }, { id: 'tool-name', name: 'Tool Name', type: 'text', field: 'name' }, { id: 'intended-use', name: 'Intended Use', type: 'text' },
  { id: 'is-tool-validated', name: 'Is Tool Validated', type: 'list', field: 'validated', values: ['Validated', 'Not Validated', 'Validation In-Progress'] },
  { id: 'validation-status', name: 'Validation Status', type: 'calculated', calculated: 'validationStatus' }, { id: 'ai-tool', name: 'AI Tool?', type: 'list', values: ['Yes', 'No'] },
  { id: 'last-validation-date', name: 'Last Validation Date', type: 'date', field: 'validationDate' }, { id: 'frequency', name: 'Frequency of Validation', type: 'number', field: 'validityMonths' },
  { id: 'upcoming-prr', name: 'Upcoming PRR', type: 'calculated', calculated: 'upcomingPrr' }, { id: 'source', name: 'Source', type: 'calculated', calculated: 'source' },
  { id: 'version', name: 'Version', type: 'text', field: 'version', hidden: true }, { id: 'used-by', name: 'Used by', type: 'text', field: 'usedBy', hidden: true }, { id: 'type', name: 'Type', type: 'text', field: 'type', hidden: true },
  { id: 'status', name: 'Status', type: 'calculated', calculated: 'state', hidden: true }, { id: 'month-status', name: 'Current Month Status', type: 'calculated', calculated: 'monthStatus', hidden: true },
  { id: 'notes', name: 'Notes', type: 'text', field: 'notes', hidden: true }, { id: 'added', name: 'Added in', type: 'calculated', calculated: 'added', hidden: true },
]
const textV21 = (tools = [], extra = {}) => text(tools, { schema: 2, columns: v21Set, ...extra })
// The starting set of TVL-59 (v21.5, 17 Dec 2026): no calculated column, Validation Status a list — a file that stores it keeps it.
const plainSet = [...v21Set.slice(0, 4), { id: 'validation-status', name: 'Validation Status', type: 'list', values: ['Overdue', 'Due soon', 'Later', 'Validation In-Progress', 'Need Info'] }, v21Set[5], v21Set[6], v21Set[7],
  { id: 'upcoming-prr', name: 'Upcoming PRR', type: 'date' }, { id: 'source', name: 'Source', type: 'text' }, ...v21Set.slice(10, 13), v21Set[15]]
const textPlain = (tools = [], extra = {}) => text(tools, { schema: 2, columns: plainSet, ...extra })

test('TVL-44: the starting set — the ten columns in order, Version and the old columns hidden; a schema 1 file is the starting set (TC-TVL-41)', () => {
  const set = startingColumns()
  assert.deepEqual(set.slice(0, 10).map((column) => column.name), ['Tool ID', 'Tool Name', 'Intended Use', 'Is Tool Validated', 'Validation Status', 'AI Tool?', 'Last Validation Date', 'Frequency of Validation', 'Upcoming PRR', 'Source'])
  assert.ok(set.slice(0, 10).every((column) => !column.hidden), 'the ten are shown')
  assert.deepEqual(set.filter((column) => column.hidden).map((column) => column.name), ['Version', 'Used by', 'Type', 'Status', 'Current Month Status', 'Notes', 'Added in'])
  assert.ok(set.every((column) => column.type !== 'list'), 'TVL-61: no list of values in the starting set')
  assert.deepEqual(['is-tool-validated', 'ai-tool'].map((id) => set.find((column) => column.id === id).type), ['text', 'text'])
  assert.equal(columnsOf(emptyFile()).length, set.length, 'a list without columns reads as the starting set')
  const parsed = parseToolValidations(text([entry('Minitab', '21', { validationDate: '2025-01-15', validated: 'Closed' })]))
  assert.equal(parsed.file.schema, 2, 'read as schema 2 in memory')
  assert.deepEqual(parsed.file.columns, set)
  assert.equal(parsed.file.tools[0].validated, 'Closed', 'the entry fields stay as they were')
  // Same name, other version: still two rows (Version is the key although it is hidden).
  assert.equal(parseToolValidations(text([entry('Minitab', '21'), entry('Minitab', '22')])).file.tools.length, 2)
})

test('TVL-45: columns added, renamed, hidden, moved and removed — limits, the five that cannot be removed (TC-TVL-42)', () => {
  let file = withColumns(parseToolValidations(text([entry('Minitab', '21')])).file)
  const add = (draft) => { const next = saveColumn(file, draft); assert.notEqual(next, file, draftProblem(file.columns, draft)); file = next }
  add({ name: 'Lab', type: 'text', hidden: false, values: [], aliases: [] })
  assert.equal(file.columns.at(-1).id, 'lab')
  add({ name: 'Risk', type: 'list', hidden: true, values: [{ text: 'High' }, { text: 'Low' }], aliases: [] })
  assert.deepEqual(file.columns.at(-1), { id: 'risk', name: 'Risk', type: 'list', hidden: true, values: ['High', 'Low'] })
  assert.match(draftProblem(file.columns, { name: 'lab', type: 'text', hidden: false, values: [], aliases: [] }), /already has a column/)
  assert.match(draftProblem(file.columns, { name: 'x'.repeat(41), type: 'text', hidden: false, values: [], aliases: [] }), /1 to 40/)
  assert.match(draftProblem(file.columns, { name: 'L', type: 'list', hidden: false, values: [{ text: 'a' }, { text: 'A' }], aliases: [] }), /twice/)
  assert.match(draftProblem(file.columns, { name: 'L', type: 'list', hidden: false, values: [{ text: 'a'.repeat(61) }], aliases: [] }), /1 to 60/)
  assert.match(draftProblem(file.columns, { name: 'L', type: 'list', hidden: false, values: Array.from({ length: 51 }, (_, n) => ({ text: `v${n}` })), aliases: [] }), /At most 50 values/)
  const full = { ...file, columns: Array.from({ length: 30 }, (_, n) => ({ id: `c${n}`, name: `C${n}`, type: 'text' })) }
  assert.match(draftProblem(full.columns, { name: 'One more', type: 'text', hidden: false, values: [], aliases: [] }), /At most 30 columns/)
  // rename, hide, move
  file = saveColumn(file, { ...draftOf(file.columns.find((column) => column.id === 'tool-name')), name: 'Tool', hidden: true })
  assert.equal(file.columns.find((column) => column.id === 'tool-name').name, 'Tool')
  assert.equal(file.columns.find((column) => column.id === 'tool-name').hidden, true)
  assert.equal(ids(moveColumn(file, 'lab', -1).columns).indexOf('lab'), ids(file.columns).indexOf('lab') - 1, 'moved one place left')
  assert.equal(moveColumn(file, 'tool-id', -1), file, 'the first cannot move left')
  // the five required cannot be removed
  for (const id of ['tool-name', 'version', 'last-validation-date', 'frequency', 'upcoming-prr']) assert.equal(removeColumn(file, id), file, id)
  // removal deletes the values
  file = { ...file, tools: [{ ...file.tools[0], values: { lab: 'A', 'intended-use': 'QC' }, entered: ['lab'] }] }
  assert.equal(valuesCount(file, 'lab'), 1)
  const removed = removeColumn(file, 'lab')
  assert.ok(!ids(removed.columns).includes('lab'))
  assert.deepEqual(removed.tools[0].values, { 'intended-use': 'QC' })
  assert.equal(removed.tools[0].entered, undefined)
})

test('TVL-46: schema 2 written, schema 1 read and upgraded, a later schema refused, bad columns and values refused with why, saves merged (TC-TVL-43)', () => {
  const file = parseToolValidations(text([entry('Minitab', '21')])).file
  const written = JSON.parse(serializeToolValidations(file))
  assert.equal(written.schema, 2, 'upgraded at the save')
  assert.ok(Array.isArray(written.columns) && written.columns.length === 17)
  // an older app reads schema 1 only: it refuses the schema-2 file whole (so never overwrites it)
  const olderApp = (input) => { const top = JSON.parse(input); if (top.schema !== 1) throw new Error('not a Tool Validations master list'); return top }
  assert.throws(() => olderApp(serializeToolValidations(file)), /not a Tool Validations/)
  assert.throws(() => parseToolValidations(JSON.stringify({ ...written, schema: 3 })), /not a Tool Validations/)
  // strict reading
  const bad = parseToolValidations(JSON.stringify({ ...written, columns: [...written.columns, { id: 'x', name: 'X', type: 'weird' }, { id: 'y', name: 'tool name', type: 'text' }, { id: 'l', name: 'L', type: 'list', values: ['a', 'a'] }] }))
  assert.equal(bad.file.columns.length, 17, 'the bad ones are not used')
  assert.deepEqual(bad.refused.map((entry) => entry.reason), ['unknown type “weird”', 'another column has this name', 'the value “a” is in the list twice'])
  const unusable = parseToolValidations(JSON.stringify({ ...written, columns: written.columns.filter((column) => column.id !== 'upcoming-prr') }))
  assert.deepEqual(unusable.file.columns, startingColumns(), 'a set without a required column leaves the starting set')
  assert.ok(unusable.refused.some((entry) => /upcoming-prr is missing/.test(entry.reason)))
  // values of a tool: kept by column type, bad ones listed
  const withValues = parseToolValidations(JSON.stringify({ ...written, tools: [entry('Minitab', '21', { values: { 'intended-use': 'QC', 'ai-tool': 'yes', 'tool-id': 'T-1042', gone: 'x' }, entered: ['intended-use', 'nope'] }), entry('JMP', '17', { values: { 'ai-tool': { a: 1 } } })] }))
  assert.deepEqual(withValues.file.tools.find((tool) => tool.name === 'Minitab').values, { 'intended-use': 'QC', 'ai-tool': 'yes', 'tool-id': 'T-1042' }, 'TVL-61: AI Tool? is a text, kept as written')
  assert.deepEqual(withValues.file.tools.find((tool) => tool.name === 'Minitab').entered, ['intended-use'])
  assert.ok(withValues.refused.some((entry) => /JMP: AI Tool\?/.test(entry.reason)))
  assert.equal(serializeToolValidations(parseToolValidations(serializeToolValidations(withValues.file)).file), serializeToolValidations(withValues.file), 'round trip')
  // merged (GIT-17): columns by id, the order of the later save, values per column
  const base = serializeToolValidations(withColumns(parseToolValidations(text([entry('Minitab', '21', { values: { 'intended-use': 'QC' } })])).file))
  const mineFile = saveColumn(withColumns(parseToolValidations(base).file), { name: 'Lab', type: 'text', hidden: false, values: [], aliases: [] })
  const mine = serializeToolValidations({ ...mineFile, tools: mineFile.tools.map((tool) => ({ ...tool, values: { ...tool.values, 'intended-use': 'QC', lab: 'A' } })) })
  const theirsFile = withColumns(parseToolValidations(base).file)
  const theirs = serializeToolValidations(saveColumn(theirsFile, { name: 'Owner', type: 'text', hidden: false, values: [], aliases: [] }))
  const theirs2 = JSON.parse(theirs); theirs2.tools[0].values = { 'intended-use': 'QC', owner: 'Ana' }
  const merged = parseToolValidations(mergeToolValidationsText(base, mine, JSON.stringify(theirs2), true)).file
  assert.ok(ids(merged.columns).includes('lab') && ids(merged.columns).includes('owner'), 'both added columns kept')
  assert.deepEqual(merged.tools[0].values, { 'intended-use': 'QC', lab: 'A', owner: 'Ana' }, 'values merged per column')
})

test('TVL-47: columns without a field of their own mapped — guessed by name, merged, an owner value kept, Azure DevOps locked, a blank never clears (TC-TVL-44)', () => {
  const options = [['System.Id', 'System.Id'], ['Custom.IntendedUse', 'Intended Use'], ['Custom.AI', 'AI Tool?'], ['System.State', 'System.State']]
  const azure = guessMapping('azure', options)
  assert.equal(azure.columns['intended-use'], 'Custom.IntendedUse', 'Intended Use can come from Azure DevOps')
  assert.equal(azure.columns['ai-tool'], undefined, 'AI Tool? is not offered for Azure DevOps')
  assert.equal(guessMapping('windchill', [['AI Tool?', 'AI Tool?']]).columns['ai-tool'], 'AI Tool?')
  assert.ok(mappableColumns(startingColumns(), 'azure').every((column) => column.id !== 'ai-tool'))
  assert.deepEqual(mappableColumns(startingColumns(), 'windchill').map((column) => column.id), ['intended-use', 'ai-tool'], 'TVL-63: no calculated column is offered')
  assert.deepEqual(mappableColumns(v21Set, 'windchill').map((column) => column.id), ['intended-use', 'ai-tool'], 'TVL-63: not even the Validation Status override')
  assert.deepEqual(mappingFor({ id: 's', kind: 'azure', name: 'S', mapping: { periodUnit: 'months', confirmed: false } }, options).columns, azure.columns, 'guessed while not saved')
  let file = withColumns(parseToolValidations(text([entry('Minitab', '21')])).file)
  file = { ...file, sources: [...file.sources, { id: 'wc', kind: 'windchill', name: 'WC', ref: 'x', mapping: { periodUnit: 'months', confirmed: true, columns: { 'intended-use': 'Use' } } }] }
  const first = mergeSource(file, 'wc', [{ name: 'Minitab', version: '21', columns: { 'intended-use': 'Statistics' } }], at).file
  assert.equal(first.tools[0].values['intended-use'], 'Statistics')
  // an owner types a value: kept at the next read of a non-Azure source; a blank never clears
  const edit = { ...editOf(first.tools[0], first.columns), columns: { ...editOf(first.tools[0], first.columns).columns, 'intended-use': 'Lab use', 'ai-tool': 'Yes' } }
  assert.equal(editProblem(first, edit, first.tools[0].key), '')
  const typed = saveTool(first, edit, at, 'Ana', first.tools[0].key)
  assert.deepEqual(typed.tools[0].values, { 'intended-use': 'Lab use', 'ai-tool': 'Yes' })
  assert.deepEqual(typed.tools[0].entered.sort(), ['ai-tool', 'intended-use'])
  const again = mergeSource(typed, 'wc', [{ name: 'Minitab', version: '21', columns: { 'intended-use': 'Statistics' } }], at).file
  assert.equal(again.tools[0].values['intended-use'], 'Lab use', 'the owner value is kept')
  assert.equal(mergeSource(typed, 'wc', [{ name: 'Minitab', version: '21', columns: { 'intended-use': '' } }], at).file.tools[0].values['intended-use'], 'Lab use', 'a blank never clears')
  assert.equal(editProblem(first, { ...edit, columns: { ...edit.columns, 'ai-tool': 'maybe' } }, first.tools[0].key), '', 'TVL-61: AI Tool? is a text')
  // Azure DevOps: its mapped column is locked and wins; an unmapped column and the notes stay typable
  const az = { ...typed, sources: [...typed.sources.filter((source) => source.id !== 'stream'), { id: 'stream', kind: 'stream', name: 'Tool Validations', mapping: { periodUnit: 'months', confirmed: true, columns: { 'intended-use': 'Custom.IntendedUse' } } }] }
  const viaAzure = mergeSource(az, 'stream', [{ name: 'Minitab', version: '21', columns: { 'intended-use': 'From Azure' } }], at).file
  assert.equal(viaAzure.tools[0].values['intended-use'], 'From Azure', 'Azure DevOps wins')
  assert.equal(viaAzure.tools[0].entered.includes('intended-use'), false)
  const tool = { ...viaAzure.tools[0], sources: { stream: { inSource: true } } }
  const use = viaAzure.columns.find((column) => column.id === 'intended-use'), ai = viaAzure.columns.find((column) => column.id === 'ai-tool')
  assert.match(azureColumnLocked(viaAzure, tool, use), /Azure DevOps/)
  assert.equal(azureColumnLocked(viaAzure, tool, ai), '')
  const azEdit = { ...editOf(tool, viaAzure.columns), columns: { ...editOf(tool, viaAzure.columns).columns, 'ai-tool': 'No', 'intended-use': 'Hand' }, notes: 'n' }
  const saved = saveTool(viaAzure, azEdit, at, 'Ana', tool.key).tools[0]
  assert.equal(saved.values['ai-tool'], 'No'); assert.equal(saved.values['intended-use'], 'From Azure', 'the locked value is not changed'); assert.equal(saved.notes, 'n')
})

test('TVL-48: Upcoming PRR and Validation Status — calculated, overridden, no due date (TVL-60), the bands or the window (TC-TVL-45)', () => {
  const file = withColumns(parseToolValidations(textV21([])).file)
  const status = (tool, f = file) => validationStatus(f, tool, today)
  const prr = file.columns.find((column) => column.id === 'upcoming-prr')
  assert.equal(status(entry('A', '')).value, 'Validation In-Progress', 'no Last Validation Date and no due date, from the Tool List [TFS] (TVL-60)')
  assert.equal(columnCell(file, entry('A', ''), prr, today).text, '', 'Upcoming PRR empty')
  assert.equal(status(entry('B', '', { validationDate: '2024-01-01', validityMonths: 12 })).value, 'Overdue')
  assert.equal(status(entry('C', '', { validationDate: '2025-12-20', validityMonths: 13 })).value, 'Due soon', '2027-01-20 is 36 days away, the default largest band is 90')
  assert.equal(status(entry('D', '', { validationDate: '2026-06-01', validityMonths: 24 })).value, 'Later')
  const cell = columnCell(file, entry('E', '', { validationDate: '2026-01-31', validityMonths: 1 }), prr, today)
  assert.deepEqual([cell.text, cell.origin], ['2026-02-28', 'calculated'], 'Last Validation Date + Frequency')
  assert.equal(columnCell(file, entry('F', '', { validationDate: '2026-06-01' }), prr, today).origin, 'default', '24 months by default')
  assert.deepEqual([columnCell(file, entry('G', '', { dueDate: '2027-06-01' }), prr, today).text, status(entry('G', '', { dueDate: '2027-06-01' })).value], ['2027-06-01', 'Later'], 'a due date of a source wins, with no Last Validation Date')
  // bands: the largest band, or the team window when there are none
  assert.equal(dueSoonDays(file), 90)
  assert.equal(dueSoonDays(setHighlights(file, [{ days: 0, colour: 'red' }, { days: 10, colour: 'amber' }])), 10)
  const none = setHighlights(file, [])
  assert.equal(dueSoonDays(none), 60, 'no bands: the team window (default 60)')
  const h = entry('H', '', { validationDate: '2025-12-01', validityMonths: 15 })
  assert.deepEqual([status(h).value, status(h, none).value], ['Due soon', 'Later'], 'due in 76 days: within the bands, beyond the 60-day window')
  assert.equal(status(entry('I', '', { validationDate: '2026-12-01', validityMonths: 1 }), none).value, 'Due soon', 'due in 16 days')
})

test('TVL-48: a status from the source or typed by an owner replaces the calculated one; an unknown status is shown as read (TC-TVL-45)', () => {
  const file = withColumns(parseToolValidations(textV21([])).file)
  const tool = parseToolValidations(text([entry('A', '', { validationDate: '2024-01-01', validityMonths: 12 })])).file.tools[0]
  assert.deepEqual(validationStatus(file, { ...tool, values: { 'validation-status': 'Later' } }, today), { value: 'Overdue', origin: 'calculated', known: true }, 'TVL-63: a value a source wrote is ignored')
  assert.deepEqual(validationStatus(file, { ...tool, values: { 'validation-status': 'Later' }, entered: ['validation-status'] }, today), { value: 'Later', origin: 'entered by hand', known: true })
  assert.deepEqual(validationStatus(file, { ...tool, values: { 'validation-status': 'Closed' }, entered: ['validation-status'] }, today).known, false)
  // typed in Edit; emptied: back to calculated
  const base = { ...file, tools: [tool] }
  const edit = editOf(tool, file.columns)
  const typed = saveTool(base, { ...edit, columns: { ...edit.columns, 'validation-status': 'due soon' } }, at, 'Ana', tool.key).tools[0]
  assert.deepEqual([typed.values['validation-status'], typed.entered], ['Due soon', ['validation-status']])
  const cleared = saveTool({ ...base, tools: [typed] }, { ...editOf(typed, file.columns), columns: { ...editOf(typed, file.columns).columns, 'validation-status': '' } }, at, 'Ana', tool.key).tools[0]
  assert.equal(cleared.values, undefined)
  assert.equal(validationStatus(file, cleared, today).value, 'Overdue')
})

test('TVL-49: a list column — its own values, an unknown source value shown as given, aliases, a rename or removal rewrites the tools (TC-TVL-46)', () => {
  let file = withColumns(parseToolValidations(textV21([entry('A', '', { validated: 'Closed' }), entry('B', '', { validated: 'Validated' }), entry('C', '', { validated: 'Not Validated', sources: {} }), entry('D', '', { values: { 'ai-tool': 'No' } })])).file)
  const col = (id) => file.columns.find((column) => column.id === id)
  assert.deepEqual(listValue(col('is-tool-validated'), 'Closed'), { value: 'Closed', known: false, alias: false }, 'no alias is shipped: shown as given, unknown')
  assert.equal(col('is-tool-validated').aliases, undefined)
  assert.deepEqual(columnCell(file, file.tools[0], col('is-tool-validated'), today), { text: 'Closed', sort: 'Closed', unknown: true })
  assert.deepEqual(listValue(col('is-tool-validated'), 'validated'), { value: 'Validated', known: true, alias: false })
  // an alias: Closed stands for Validated; the raw value stays in the file
  const draft = draftOf(col('is-tool-validated'))
  file = saveColumn(file, { ...draft, aliases: [{ from: 'Closed', to: 'Validated' }] })
  assert.equal(file.tools.find((tool) => tool.name === 'A').validated, 'Closed')
  assert.equal(columnCell(file, file.tools.find((tool) => tool.name === 'A'), col('is-tool-validated'), today).text, 'Validated')
  assert.match(draftProblem(file.columns, { ...draft, aliases: [{ from: 'x', to: 'Nope' }] }), /needs a value of the list/)
  assert.equal(parseToolValidations(serializeToolValidations(file)).file.columns.find((column) => column.id === 'is-tool-validated').aliases.Closed, 'Validated')
  // rename "Validated" -> "Valid", remove "Not Validated": the tools using them change in the same save
  const next = draftOf(col('is-tool-validated'))
  next.values = [{ was: 'Validated', text: 'Valid' }, { was: 'Validation In-Progress', text: 'Validation In-Progress' }, { text: 'Retired' }]
  const rewrite = draftRewrite(file, next)
  assert.deepEqual([rewrite.renamed, rewrite.removed, rewrite.tools], [[['Validated', 'Valid']], ['Not Validated'], 2])
  const saved = saveColumn(file, next)
  assert.equal(saved.tools.find((tool) => tool.name === 'B').validated, 'Valid')
  assert.equal(saved.tools.find((tool) => tool.name === 'C').validated, undefined, 'a removed value is cleared')
  assert.equal(saved.columns.find((column) => column.id === 'is-tool-validated').aliases.Closed, 'Valid', 'an alias follows the renamed value')
})

test('TVL-50: Export, Edit and the tools:master data source follow the columns — old fields unchanged, one field per column, a removed column gone (TC-TVL-47)', () => {
  let file = withColumns(parseToolValidations(textV21([entry('Minitab', '21', { validationDate: '2026-01-31', validityMonths: 1, validated: 'Validated', id: 501 }), entry('Minitab', '22', { values: { 'tool-id': 'T-1042' }, sources: {} })])).file)
  const cell = (tool, id) => columnCell(file, tool, file.columns.find((column) => column.id === id), today)
  assert.equal(cell(file.tools[0], 'tool-id').text, '501', 'the Azure DevOps work item ID')
  assert.equal(cell(file.tools[1], 'tool-id').text, 'T-1042', 'a typed Tool ID')
  assert.equal(file.tools[1].id, undefined, 'never stored as the Azure DevOps ID')
  assert.deepEqual([cell(file.tools[0], 'is-tool-validated').text, cell(file.tools[0], 'upcoming-prr').text, cell(file.tools[0], 'source').text], ['Validated', '2026-02-28', 'Tool List [TFS]'], 'the built-in source by its shown name (TVL-57)')
  const edit = editOf(file.tools[1], file.columns)
  assert.equal(edit.columns['tool-id'], 'T-1042')
  const dataset = (f) => toolDatasets({ file: f, connected: true, loaded: true }, true, today).find((entry) => entry.key === 'tools:master')
  const master = dataset(file)
  const names = master.page.columns.map((field) => field.name)
  for (const old of ['Tool', 'Version', 'Validation date', 'Validity (months)', 'Due date', 'Due date from', 'Status', 'Days left', 'Sources', 'In source now']) assert.ok(names.includes(old), old)
  assert.deepEqual(master.page.columns.filter((field) => field.id.startsWith('tv-col-')).map((field) => field.id), file.columns.map((column) => `tv-col-${column.id}`), 'one field per column, hidden ones too, keyed by id')
  assert.equal(toolColumnFields(file).find((field) => field.id === 'tv-col-frequency').type, 'number')
  assert.equal(master.page.rows[0].cells['tv-col-upcoming-prr'], '2026-02-28')
  assert.equal(master.page.rows[0].cells['tv-tool'], 'Minitab', 'the old cells are unchanged')
  // renamed: the label changes, the id does not; removed: the field is gone
  file = saveColumn(file, { ...draftOf(file.columns.find((column) => column.id === 'intended-use')), name: 'Use' })
  assert.equal(dataset(file).page.columns.find((field) => field.id === 'tv-col-intended-use').name, 'Use')
  file = removeColumn(file, 'intended-use')
  assert.ok(!dataset(file).page.columns.some((field) => field.id === 'tv-col-intended-use'))
  // the expiry list is unchanged
  assert.ok(!toolDatasets({ file, connected: true, loaded: true }, true, today).find((entry) => entry.key === 'tools:expiry').page.columns.some((field) => field.id.startsWith('tv-col-')))
})

test('TVL-50: a value typed or read into a custom column that looks like a formula is neutralised in the Export, with the column name and the origin too (TC-TVL-47, DF-1279)', () => {
  let file = withColumns(parseToolValidations(text([entry('Minitab', '21')])).file)
  file = saveColumn(file, { name: '=Risk', type: 'text', hidden: false, values: [], aliases: [] })
  file = saveColumn(file, { name: 'Level', type: 'list', hidden: false, values: [{ text: '@HIGH' }, { text: '-2+3' }, { text: 'a,b' }], aliases: [] })
  const risk = file.columns.find((column) => column.name === '=Risk'), level = file.columns.find((column) => column.id === 'level')
  const tool = { ...file.tools[0], values: { [risk.id]: '=HYPERLINK("http://example.test","x")', [level.id]: '@HIGH', 'intended-use': '+cmd|calc' } }
  const cells = [risk, level, file.columns.find((column) => column.id === 'intended-use')].map((column) => columnCell(file, tool, column, today).text)
  assert.deepEqual(cells, ['=HYPERLINK("http://example.test","x")', '@HIGH', '+cmd|calc'], 'the value is kept as typed in the file and the table')
  const csv = tableCsv([risk.name, level.name, 'Intended Use'], [cells]).split('\r\n')
  assert.equal(csv[0], "'=Risk,Level,Intended Use", 'the column name is neutralised too')
  assert.equal(csv[1], `"'=HYPERLINK(""http://example.test"",""x"")",'@HIGH,'+cmd|calc`, 'each cell starts with an apostrophe; a quote and a comma stay in one cell')
  assert.equal(tableCsv(['List'], [[columnCell(file, { ...tool, values: { [level.id]: 'a,b' } }, level, today).text]]), 'List\r\n"a,b"', 'a comma does not split the row')
  assert.equal(tableCsv(['N'], [['-12']]).split('\r\n')[1], '-12', 'a plain negative number is a number')
})

test('TVL-44: a column named Constructor (id constructor) shows its own value, an empty one nothing, and is counted right — object keys are never read from the prototype (TC-TVL-41, TC-TVL-42)', () => {
  let file = withColumns(parseToolValidations(text([entry('Minitab', '21'), entry('JMP', '17')])).file)
  file = saveColumn(file, { name: 'Constructor', type: 'text', hidden: false, values: [], aliases: [] })
  const column = file.columns.find((found) => found.name === 'Constructor')
  assert.equal(column.id, 'constructor')
  const [jmp, minitab] = file.tools
  const typed = saveTool(file, { ...editOf(minitab, file.columns), columns: { ...editOf(minitab, file.columns).columns, constructor: 'Bob' } }, at, 'owner@example.test', minitab.key)
  const after = (name) => typed.tools.find((tool) => tool.name === name)
  assert.equal(columnCell(typed, after('Minitab'), column, today).text, 'Bob', 'its own value')
  assert.equal(columnCell(typed, after('JMP'), column, today).text, '', 'a tool without one shows nothing, never “function Object() { [native code] }”')
  assert.equal(valuesCount(typed, 'constructor'), 1, 'one tool has a value, not both')
  assert.equal(valuesCount(file, 'constructor'), 0)
  assert.equal(valuesCount(typed, 'toString'), 0)
  assert.equal(editOf(after('JMP'), typed.columns).columns.constructor, '', 'the Edit pop-up starts empty for the tool without a value')
  const back = parseToolValidations(serializeToolValidations(typed)).file
  assert.deepEqual(back.tools.find((tool) => tool.name === 'Minitab').values, { constructor: 'Bob' }, 'written and read back')
  assert.equal(back.tools.find((tool) => tool.name === 'JMP').values, undefined)
  const removed = removeColumn(typed, 'constructor')
  assert.equal(valuesCount(removed, 'constructor'), 0)
  assert.ok(removed.tools.every((tool) => !tool.values || !Object.hasOwn(tool.values, 'constructor')), 'the value goes with the column')
  assert.equal(parseToolValidations(JSON.stringify({ ...JSON.parse(serializeToolValidations(file)), columns: [{ id: '__proto__', name: 'P', type: 'text' }, ...file.columns] })).refused.length, 1, 'an id that could be an object-key trick is refused')
})

test('TVL-46: while the column set was not used as a whole the list cannot be changed, so the starting set never replaces the team’s columns; one bad column does not block (TC-TVL-43, DF-1272)', () => {
  const written = JSON.parse(serializeToolValidations(withColumns(parseToolValidations(text([entry('Minitab', '21')])).file)))
  const owner = { email: 'owner@example.test', readOnly: false, manager: true }
  const damaged = parseToolValidations(JSON.stringify({ ...written, columns: written.columns.filter((column) => column.id !== 'upcoming-prr') }))
  assert.deepEqual(damaged.file.columns, startingColumns(), 'shown as the starting set')
  assert.match(columnsReason(damaged.refused), /cannot be changed here.*replace the team's columns with the starting set/)
  assert.equal(listReason(owner, damaged.file), '', 'the Tool Owner would be allowed: the columns reason is what stops the save')
  const notList = parseToolValidations(JSON.stringify({ ...written, columns: 'x' }))
  assert.match(columnsReason(notList.refused), /not usable/)
  const oneBad = parseToolValidations(JSON.stringify({ ...written, columns: [...written.columns, { id: 'x', name: 'X', type: 'weird' }] }))
  assert.equal(oneBad.refused.length, 1)
  assert.equal(columnsReason(oneBad.refused), '', 'one refused column is left out, the others are kept')
  assert.equal(columnsReason(parseToolValidations(JSON.stringify(written)).refused), '')
  assert.equal(columnsReason(parseToolValidations(text()).refused), '', 'schema 1: the starting set is the file’s own')
})

test('TVL-50: a saved view of the Master list that names a removed column is fitted — nothing hidden, no filter or sort on a column that is gone (TC-TVL-47, DF-1282)', () => {
  let file = withColumns(parseToolValidations(text([entry('Minitab', '21', { values: { 'ai-tool': 'Yes' } })])).file)
  file = saveColumn(file, { name: 'Risk', type: 'text', hidden: false, values: [], aliases: [] })
  const view = { order: ['name', 'risk', 'ai-tool'], hidden: ['risk', 'intended-use'], widths: { risk: 200, 'ai-tool': 120 }, sort: { id: 'risk', desc: true }, groupBy: ['risk'], filters: { risk: 'High', 'ai-tool': 'Yes' } }
  file = removeColumn(file, 'risk')
  const fitted = fitTableView(view, file.columns.map((column) => column.id))
  assert.deepEqual([fitted.order, fitted.hidden, fitted.widths, fitted.sort, fitted.groupBy, fitted.filters], [['ai-tool'], ['intended-use'], { 'ai-tool': 120 }, undefined, [], { 'ai-tool': 'Yes' }])
  assert.equal(valuesCount(file, 'ai-tool'), 1)
})

test('TVL-59: a set saved with a plain Validation Status (list), Upcoming PRR (date) and Source (text) is kept exactly; the due dates, the no-due-date status and the Expiry list still come from the tool data (TC-TVL-69)', () => {
  const set = startingColumns()
  const col = (id) => set.find((column) => column.id === id)
  assert.deepEqual([col('validation-status').type, col('upcoming-prr').type, col('source').type], ['calculated', 'calculated', 'calculated'], 'TVL-61: the calculated columns are back in the starting set')
  assert.ok(['status', 'month-status', 'added'].every((id) => col(id)?.hidden), 'the hidden calculated ones too')
  // a file that stores its columns keeps them exactly (no migration)
  const stored = parseToolValidations(textV21([entry('Minitab', '21', { validationDate: '2024-01-01', validityMonths: 12 })])).file
  assert.deepEqual(stored.columns, v21Set)
  assert.deepEqual(JSON.parse(serializeToolValidations(stored)).columns, v21Set, 'written back unchanged')
  // the set of TVL-59 saved: a plain column shows what is typed or read; the status and due date are still worked out
  const file = withColumns(parseToolValidations(textPlain([entry('Old', '', { validationDate: '2024-01-01', validityMonths: 12 }), entry('New', ''), entry('Typed', '', { values: { 'validation-status': 'Later', 'upcoming-prr': '2027-03-01' }, entered: ['validation-status', 'upcoming-prr'] })])).file)
  const tool = (name) => file.tools.find((found) => found.name === name)
  const cell = (name, id) => columnCell(file, tool(name), file.columns.find((column) => column.id === id), today)
  assert.deepEqual([cell('Old', 'validation-status').text, cell('Old', 'upcoming-prr').text, cell('Old', 'source').text], ['', '', ''], 'nothing typed or read: empty')
  assert.deepEqual([cell('Typed', 'validation-status').text, cell('Typed', 'upcoming-prr').text], ['Later', '2027-03-01'])
  assert.equal(validationStatus(file, tool('Old'), today).value, 'Overdue', 'the status is still worked out from the due date')
  assert.equal(validationStatus(file, tool('New'), today).value, 'Validation In-Progress', 'no Last Validation Date and no due date, from the Tool List [TFS]: Validation In-Progress (TVL-60)')
  const datasets = toolDatasets({ file, connected: true, loaded: true }, true, today)
  const master = datasets.find((entry) => entry.key === 'tools:master').page.rows.find((row) => row.cells['tv-tool'] === 'Old')
  assert.deepEqual([master.cells['tv-due'], master.cells['tv-status']], ['2025-01-01', 'Overdue'], 'the Insights fields compute from the tool data')
  assert.ok(datasets.find((entry) => entry.key === 'tools:expiry').page.rows.some((row) => row.cells['tv-tool'] === 'Old'), 'the Expiry list still lists the overdue tool')
  // a plain Source column is never guessed from the query's Source field (that fills Used by)
  assert.equal(guessMapping('stream', [['System.Id', 'System.Id'], ['Custom.Source', 'Source']]).columns?.source, undefined)
})

test('TVL-59: Edit changes the type of a column — values it can hold kept, the others cleared and counted, a field column keeps its type, Remove like any other but Upcoming PRR (TC-TVL-69)', () => {
  let file = withColumns(parseToolValidations(textV21([entry('A', '', { values: { 'validation-status': 'Later', 'intended-use': '12' }, entered: ['validation-status'] }), entry('B', '', { values: { 'intended-use': 'QC' } })])).file)
  const draft = (id, extra) => ({ ...draftOf(file.columns.find((column) => column.id === id)), ...extra })
  // calculated → list: the override is kept as the typed value
  const toList = draft('validation-status', { type: 'list', values: ['Overdue', 'Due soon', 'Later', 'New validation'].map((text) => ({ text })) })
  assert.deepEqual(typeChange(file, toList), { from: 'calculated', to: 'list', kept: 1, cleared: 0 })
  file = saveColumn(file, toList)
  const status = file.columns.find((column) => column.id === 'validation-status')
  assert.deepEqual([status.type, status.calculated], ['list', undefined])
  assert.equal(columnCell(file, file.tools.find((tool) => tool.name === 'A'), status, today).text, 'Later')
  assert.equal(columnCell(file, file.tools.find((tool) => tool.name === 'B'), status, today).text, '', 'no typed value: empty, not calculated')
  // text → number: "12" kept as a number, "QC" cleared (asked first in the pop-up)
  const toNumber = draft('intended-use', { type: 'number' })
  assert.deepEqual(typeChange(file, toNumber), { from: 'text', to: 'number', kept: 1, cleared: 1 })
  file = saveColumn(file, toNumber)
  assert.deepEqual(file.tools.map((tool) => tool.values?.['intended-use']), [12, undefined])
  assert.equal(parseToolValidations(serializeToolValidations(file)).refused.length, 0, 'nothing left that the next read refuses')
  // plain → calculated and one calculated value to another
  const toCalc = draft('source', { type: 'calculated', calculated: 'state' })
  file = saveColumn(file, toCalc)
  assert.deepEqual(file.columns.find((column) => column.id === 'source'), { id: 'source', name: 'Source', type: 'calculated', calculated: 'state' })
  file = saveColumn(file, draft('source', { calculated: 'source' }))
  assert.equal(file.columns.find((column) => column.id === 'source').calculated, 'source')
  assert.equal(typeChange(file, draft('ai-tool', { name: 'AI?' })), null, 'a rename is no type change')
  // a column that shows a field of the tool keeps its type
  assert.match(draftProblem(file.columns, draft('frequency', { type: 'text' })), /type stays Number/)
  assert.equal(saveColumn(file, draft('frequency', { type: 'text' })), file)
  // Remove: Validation Status and Source like any other; Upcoming PRR stays (an older app needs it)
  for (const id of ['validation-status', 'source']) assert.notEqual(removeColumn(file, id), file, id)
  assert.equal(removeColumn(file, 'upcoming-prr'), file)
  assert.match(columnRemoveReason(file.columns.find((column) => column.id === 'upcoming-prr')), /older app version/)
})

// ---- TVL-60: the status of a tool with no due date (the product owner, 17 Dec 2026; closes OI-28) ----
test('TVL-60: a tool with no due date is Validation In-Progress from the Tool List [TFS], Need Info from other sources; a tool in both is Validation In-Progress (TC-TVL-70)', () => {
  const file = withColumns(parseToolValidations(textV21([])).file)
  const status = (sources, extra = {}) => validationStatus(file, entry('A', '', { sources, ...extra }), today)
  assert.deepEqual([status({ stream: { inSource: true } }).value, status({ stream: { inSource: true } }).origin], ['Validation In-Progress', 'calculated'], 'from the Tool List [TFS]')
  assert.equal(status({ stream: { inSource: false } }).value, 'Validation In-Progress', 'linked to the Tool List [TFS], not in it now: still from it')
  assert.equal(status({ wc: { inSource: true } }).value, 'Need Info', 'another source only')
  assert.equal(status({}).value, 'Need Info', 'linked to no source (added by hand)')
  assert.equal(status({ wc: { inSource: true }, stream: { inSource: true } }).value, 'Validation In-Progress', 'in both: the Tool List [TFS] wins')
  assert.equal(noDueStatus({ sources: { wc: { inSource: true } } }), 'Need Info')
  assert.equal(status({ wc: { inSource: true } }, { validationDate: '2024-01-01', validityMonths: 12 }).value, 'Overdue', 'a tool with a due date keeps Overdue / Due soon / Later')
  assert.ok(!validationStatuses.includes('New validation'), 'New validation is no longer offered')
})

test('TVL-60: an override still wins, and a stored legacy New validation stays a known value (not Not in list), accepted but not offered (TC-TVL-70)', () => {
  const file = withColumns(parseToolValidations(textV21([])).file)
  const typed = validationStatus(file, entry('A', '', { sources: { wc: { inSource: true } }, values: { 'validation-status': 'Later' }, entered: ['validation-status'] }), today)
  assert.deepEqual([typed.value, typed.origin, typed.known], ['Later', 'entered by hand', true], 'an owner\'s value wins over Need Info')
  const legacy = validationStatus(file, entry('B', '', { values: { 'validation-status': 'New validation' }, entered: ['validation-status'] }), today)
  assert.deepEqual([legacy.value, legacy.origin, legacy.known], ['New validation', 'entered by hand', true], 'the legacy value is shown as stored and known')
  const column = file.columns.find((found) => found.id === 'validation-status')
  assert.equal(columnCell(file, entry('B', '', { values: { 'validation-status': 'New validation' }, entered: ['validation-status'] }), column, today).unknown, undefined, 'no Not in list mark')
  assert.ok(knownValidationStatuses.includes('New validation'))
  assert.equal(valueProblem(column, 'new validation'), '', 'a stored legacy value can be saved again')
  assert.equal(keepValue(column, 'need info'), 'Need Info', 'written as the app writes it')
  assert.match(valueProblem(column, 'Pending'), /choose Overdue, Due soon, Later, Validation In-Progress, Need Info\.$/)
})

test('TVL-60: the Insights field Status gives the no-due-date status, the Expiry list keeps its No due date grouping (TC-TVL-70)', () => {
  const file = withColumns(parseToolValidations(text([entry('Tfs', ''), entry('Other', '', { sources: {} }), entry('Due', '', { validationDate: '2024-01-01', validityMonths: 12 })])).file)
  const rows = Object.fromEntries(toolRows(file, today).map((row) => [row.cells['tv-tool'], row.cells['tv-status']]))
  assert.deepEqual([rows.Tfs, rows.Other, rows.Due], ['Validation In-Progress', 'Need Info', 'Overdue'])
  assert.deepEqual(toolRows(file, today, true).map((row) => row.cells['tv-tool']).sort(), ['Due', 'Other', 'Tfs'], 'the expiry list still lists the tools with no due date')
})

// ---- TVL-61…TVL-63: no value lists by default, Remove the value lists, calculated columns never mapped (17 Dec 2026) ----
test('TVL-61: the starting set has no list of values — Is Tool Validated and AI Tool? are text and never marked Not in list; the calculated columns stay (TC-TVL-71)', () => {
  const set = startingColumns()
  assert.deepEqual(set.filter((column) => column.type === 'list'), [], 'no list column')
  assert.deepEqual(set.filter((column) => column.type === 'calculated').map((column) => column.id), ['validation-status', 'upcoming-prr', 'source', 'status', 'month-status', 'added'])
  const file = withColumns(parseToolValidations(text([entry('A', '', { validated: 'Validated Not in list', values: { 'ai-tool': 'Maybe' }, entered: ['ai-tool'] }), entry('B', '', { validated: 'validation in process' })])).file)
  const col = (id) => file.columns.find((column) => column.id === id)
  assert.deepEqual(columnCell(file, file.tools[0], col('is-tool-validated'), today), { text: 'Validated Not in list', sort: 'Validated Not in list' }, 'any text, no unknown mark')
  assert.deepEqual(columnCell(file, file.tools[0], col('ai-tool'), today), { text: 'Maybe', sort: 'Maybe' })
  assert.equal(columnCell(file, file.tools[1], col('is-tool-validated'), today).unknown, undefined)
  assert.equal(valueProblem(col('is-tool-validated'), 'Validation in process'), '', 'any text up to 200 characters can be typed')
  assert.equal(keepValue(col('ai-tool'), ' yes '), 'yes', 'kept as typed')
  // a stored set with Is Tool Validated as a list is still read (a team keeps its columns until it acts)
  const stored = parseToolValidations(textV21([entry('A', '', { validated: 'Closed' })]))
  assert.equal(stored.refused.length, 0)
  assert.equal(stored.file.columns.find((column) => column.id === 'is-tool-validated').type, 'list')
  // the type of Is Tool Validated stays locked in Edit… (a field column)
  assert.match(draftProblem(file.columns, { ...draftOf(col('is-tool-validated')), type: 'list', values: [{ text: 'Validated' }] }), /type stays Text/)
})

test('TVL-62: Remove the value lists — every list column becomes text, aliases go, every tool keeps its value; calculated columns untouched (TC-TVL-72)', () => {
  const file = withColumns(parseToolValidations(textV21([entry('A', '', { validated: 'Closed', values: { 'ai-tool': 'Yes', 'validation-status': 'Later' }, entered: ['ai-tool', 'validation-status'] }), entry('B', '', { validated: 'Not Validated', values: { 'ai-tool': 'Unknown' } })])).file)
  const aliased = saveColumn(file, { ...draftOf(file.columns.find((column) => column.id === 'is-tool-validated')), aliases: [{ from: 'Closed', to: 'Validated' }] })
  assert.deepEqual(listColumns(aliased.columns).map((column) => column.id), ['is-tool-validated', 'ai-tool'])
  const plain = removeValueLists(aliased)
  assert.deepEqual(plain.tools, aliased.tools, 'the tools are not changed')
  assert.deepEqual(plain.columns.find((column) => column.id === 'is-tool-validated'), { id: 'is-tool-validated', name: 'Is Tool Validated', type: 'text', field: 'validated' })
  assert.deepEqual(plain.columns.find((column) => column.id === 'ai-tool'), { id: 'ai-tool', name: 'AI Tool?', type: 'text' })
  assert.deepEqual(plain.columns.filter((column) => column.type === 'calculated'), aliased.columns.filter((column) => column.type === 'calculated'), 'calculated columns untouched')
  assert.deepEqual(ids(plain.columns), ids(aliased.columns), 'same columns, same order')
  assert.deepEqual(plain.columns.find((column) => column.id === 'status'), { id: 'status', name: 'Status', type: 'calculated', calculated: 'state', hidden: true }, 'hidden stays hidden')
  const cell = (name, id) => columnCell(plain, plain.tools.find((tool) => tool.name === name), plain.columns.find((column) => column.id === id), today)
  assert.deepEqual([cell('A', 'is-tool-validated'), cell('B', 'ai-tool')], [{ text: 'Closed', sort: 'Closed' }, { text: 'Unknown', sort: 'Unknown' }], 'the raw values shown, no Not in list, no alias')
  assert.equal(cell('A', 'validation-status').text, 'Later', 'the override stays')
  assert.equal(listColumns(plain.columns).length, 0)
  assert.equal(removeValueLists(plain), plain, 'nothing to change: the same file')
  const again = parseToolValidations(serializeToolValidations(plain))
  assert.equal(again.refused.length, 0, 'read back without refusals')
  assert.deepEqual(again.file.tools.map((tool) => [tool.validated, tool.values?.['ai-tool']]), [['Closed', 'Yes'], ['Not Validated', 'Unknown']])
})

test('TVL-63: a calculated column is never mapped — not offered, a stored mapping ignored and dropped at the save, a source value ignored and dropped; an owner override still wins (TC-TVL-73)', () => {
  const stream = { id: 'stream', kind: 'stream', name: 'Tool Validations', mapping: { periodUnit: 'months', confirmed: true, columns: { 'validation-status': 'Custom.Status', 'intended-use': 'Custom.Use' } } }
  const wc = { id: 'wc', kind: 'windchill', name: 'WC', ref: 'x', mapping: { periodUnit: 'months', confirmed: true, columns: { 'validation-status': 'Status' } } }
  const raw = text([entry('A', '', { validationDate: '2024-01-01', validityMonths: 12, values: { 'validation-status': 'Validation in process' } }), entry('B', '', { validationDate: '2024-01-01', validityMonths: 12, values: { 'validation-status': 'Later' }, entered: ['validation-status'] })], { sources: [stream, wc] })
  const parsed = parseToolValidations(raw)
  assert.equal(parsed.refused.length, 0)
  const file = withColumns(parsed.file)
  const status = file.columns.find((column) => column.id === 'validation-status')
  assert.equal(file.tools.find((tool) => tool.name === 'A').values, undefined, 'a value a source wrote before is dropped')
  assert.deepEqual(columnCell(file, file.tools.find((tool) => tool.name === 'A'), status, today), { text: 'Overdue', sort: 'Overdue', origin: 'calculated' }, 'the worked-out status, no Not in list')
  assert.deepEqual(columnCell(file, file.tools.find((tool) => tool.name === 'B'), status, today), { text: 'Later', sort: 'Later', origin: 'entered by hand' }, 'an owner override still wins')
  // not offered, not guessed
  for (const kind of ['stream', 'azure', 'windchill', 'page']) assert.ok(mappableColumns(file.columns, kind).every((column) => column.type !== 'calculated'), kind)
  assert.equal(guessMapping('windchill', [['Validation Status', 'Validation Status'], ['Upcoming PRR', 'Upcoming PRR']]).columns, undefined, 'never guessed')
  // a merge ignores the stored mapping of a calculated column
  const merged = mergeSource(file, 'wc', [{ name: 'A', version: '', columns: { 'validation-status': 'Later' } }], at).file
  assert.equal(merged.tools.find((tool) => tool.name === 'A').values, undefined, 'nothing written')
  assert.equal(columnCell(merged, merged.tools.find((tool) => tool.name === 'A'), status, today).text, 'Overdue')
  // the stored mapping is dropped at the save; the other columns' mapping stays
  const written = JSON.parse(serializeToolValidations(file))
  assert.deepEqual(written.sources.map((source) => source.mapping.columns), [{ 'intended-use': 'Custom.Use' }, undefined])
  // a plain column with the same id is still mapped (a set without the calculated column)
  const plainFile = withColumns(parseToolValidations(textPlain([], { sources: [stream] })).file)
  assert.deepEqual(JSON.parse(serializeToolValidations(plainFile)).sources[0].mapping.columns, { 'validation-status': 'Custom.Status', 'intended-use': 'Custom.Use' })
  // Edit… to calculated: a value a source wrote is cleared and counted, an owner override kept
  const plainWithValues = withColumns(parseToolValidations(textPlain([entry('A', '', { values: { 'validation-status': 'Later' } }), entry('B', '', { values: { 'validation-status': 'Overdue' }, entered: ['validation-status'] })])).file)
  const toCalc = { ...draftOf(plainWithValues.columns.find((column) => column.id === 'validation-status')), type: 'calculated', calculated: 'validationStatus' }
  assert.deepEqual(typeChange(plainWithValues, toCalc), { from: 'list', to: 'calculated', kept: 1, cleared: 1 })
  assert.deepEqual(saveColumn(plainWithValues, toCalc).tools.map((tool) => tool.values?.['validation-status']), [undefined, 'Overdue'])
})
