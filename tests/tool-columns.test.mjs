import test from 'node:test'
import assert from 'node:assert/strict'
import { columnCell, columnsOf, dueSoonDays, editOf, editProblem, emptyFile, guessMapping, mappingFor, mergeSource, mergeToolValidationsText, parseToolValidations, saveTool, serializeToolValidations, startingColumns, validationStatus, withColumns, azureColumnLocked, draftOf, draftProblem, draftRewrite, listValue, moveColumn, removeColumn, saveColumn, valuesCount, mappableColumns, setHighlights } from '../src/toolValidations.ts'
import { toolDatasets, toolColumnFields } from '../src/dashboardSources.ts'
import { tableCsv } from '../src/tableDefaults.ts'
import { fitTableView } from '../src/tableViews.ts'
import { columnsReason, listReason } from '../src/toolValidationsBasics.ts'

// TVL-44…TVL-50: the Tool Validations master list's columns (schema 2) — TC-TVL-41…TC-TVL-47.
const at = '2026-12-01T10:00:00Z', today = '2026-12-15'
const entry = (name, version, extra = {}) => ({ name, version, manual: [], sources: { stream: { inSource: true } }, addedAt: at, ...extra })
const text = (tools = [], extra = {}) => JSON.stringify({ schema: 1, kind: 'tool-validations', defaultDays: 60, owners: [], sources: [{ id: 'stream', kind: 'stream', name: 'Tool Validations', mapping: { periodUnit: 'months', confirmed: false } }], tools, tabs: [], ...extra })
const ids = (columns) => columns.map((column) => column.id)

test('TVL-44: the starting set — the ten columns in order, Version and the old columns hidden; a schema 1 file is the starting set (TC-TVL-41)', () => {
  const set = startingColumns()
  assert.deepEqual(set.slice(0, 10).map((column) => column.name), ['Tool ID', 'Tool Name', 'Intended Use', 'Is Tool Validated', 'Validation Status', 'AI Tool?', 'Last Validation Date', 'Frequency of Validation', 'Upcoming PRR', 'Source'])
  assert.ok(set.slice(0, 10).every((column) => !column.hidden), 'the ten are shown')
  assert.deepEqual(set.filter((column) => column.hidden).map((column) => column.name), ['Version', 'Used by', 'Type', 'Status', 'Current Month Status', 'Notes', 'Added in'])
  assert.deepEqual(set.find((column) => column.id === 'is-tool-validated').values, ['Validated', 'Not Validated', 'Validation In-Progress'])
  assert.deepEqual(set.find((column) => column.id === 'ai-tool').values, ['Yes', 'No'])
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
  assert.deepEqual(withValues.file.tools.find((tool) => tool.name === 'Minitab').values, { 'intended-use': 'QC', 'ai-tool': 'Yes', 'tool-id': 'T-1042' })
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
  assert.deepEqual(mappableColumns(startingColumns(), 'windchill').map((column) => column.id), ['intended-use', 'validation-status', 'ai-tool'])
  assert.deepEqual(mappingFor({ id: 's', kind: 'azure', name: 'S', mapping: { periodUnit: 'months', confirmed: false } }, options).columns, azure.columns, 'guessed while not saved')
  let file = withColumns(parseToolValidations(text([entry('Minitab', '21')])).file)
  file = { ...file, sources: [...file.sources, { id: 'wc', kind: 'windchill', name: 'WC', ref: 'x', mapping: { periodUnit: 'months', confirmed: true, columns: { 'intended-use': 'Use' } } }] }
  const first = mergeSource(file, 'wc', [{ name: 'Minitab', version: '21', columns: { 'intended-use': 'Statistics' } }], at).file
  assert.equal(first.tools[0].values['intended-use'], 'Statistics')
  // an owner types a value: kept at the next read of a non-Azure source; a blank never clears
  const edit = { ...editOf(first.tools[0], first.columns), columns: { ...editOf(first.tools[0], first.columns).columns, 'intended-use': 'Lab use', 'ai-tool': 'yes' } }
  assert.equal(editProblem(first, edit, first.tools[0].key), '')
  const typed = saveTool(first, edit, at, 'Ana', first.tools[0].key)
  assert.deepEqual(typed.tools[0].values, { 'intended-use': 'Lab use', 'ai-tool': 'Yes' })
  assert.deepEqual(typed.tools[0].entered.sort(), ['ai-tool', 'intended-use'])
  const again = mergeSource(typed, 'wc', [{ name: 'Minitab', version: '21', columns: { 'intended-use': 'Statistics' } }], at).file
  assert.equal(again.tools[0].values['intended-use'], 'Lab use', 'the owner value is kept')
  assert.equal(mergeSource(typed, 'wc', [{ name: 'Minitab', version: '21', columns: { 'intended-use': '' } }], at).file.tools[0].values['intended-use'], 'Lab use', 'a blank never clears')
  assert.match(editProblem(first, { ...edit, columns: { ...edit.columns, 'ai-tool': 'maybe' } }, first.tools[0].key), /not in the list/)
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

test('TVL-48: Upcoming PRR and Validation Status — calculated, overridden, New validation, the bands or the window (TC-TVL-45)', () => {
  const file = withColumns(parseToolValidations(text([])).file)
  const status = (tool, f = file) => validationStatus(f, tool, today)
  const prr = file.columns.find((column) => column.id === 'upcoming-prr')
  assert.equal(status(entry('A', '')).value, 'New validation', 'no Last Validation Date and no due date')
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
  const file = withColumns(parseToolValidations(text([])).file)
  const tool = parseToolValidations(text([entry('A', '', { validationDate: '2024-01-01', validityMonths: 12 })])).file.tools[0]
  assert.deepEqual(validationStatus(file, { ...tool, values: { 'validation-status': 'Later' } }, today), { value: 'Later', origin: 'from the source', known: true })
  assert.equal(validationStatus(file, { ...tool, values: { 'validation-status': 'Later' }, entered: ['validation-status'] }, today).origin, 'entered by hand')
  assert.deepEqual(validationStatus(file, { ...tool, values: { 'validation-status': 'Closed' } }, today).known, false)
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
  let file = withColumns(parseToolValidations(text([entry('A', '', { validated: 'Closed' }), entry('B', '', { validated: 'Validated' }), entry('C', '', { validated: 'Not Validated', sources: {} }), entry('D', '', { values: { 'ai-tool': 'No' } })])).file)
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
  let file = withColumns(parseToolValidations(text([entry('Minitab', '21', { validationDate: '2026-01-31', validityMonths: 1, validated: 'Validated', id: 501 }), entry('Minitab', '22', { values: { 'tool-id': 'T-1042' }, sources: {} })])).file)
  const cell = (tool, id) => columnCell(file, tool, file.columns.find((column) => column.id === id), today)
  assert.equal(cell(file.tools[0], 'tool-id').text, '501', 'the Azure DevOps work item ID')
  assert.equal(cell(file.tools[1], 'tool-id').text, 'T-1042', 'a typed Tool ID')
  assert.equal(file.tools[1].id, undefined, 'never stored as the Azure DevOps ID')
  assert.deepEqual([cell(file.tools[0], 'is-tool-validated').text, cell(file.tools[0], 'upcoming-prr').text, cell(file.tools[0], 'source').text], ['Validated', '2026-02-28', 'Tool Validations'])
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
