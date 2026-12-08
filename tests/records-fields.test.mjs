import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initiativeRecords } from '../src/aiInitiatives.ts'
import { csvSafe } from '../src/csv.ts'
import { improvementRecords } from '../src/improvements.ts'
import { slideMakers } from '../src/piMeeting.ts'
import { adaptiveSuggestions, applySetup, builtInFieldSetup, deletesData, filterOptions, foldKey, maxFields, mergeSetups, noValueKey, parseFieldSetup, passesFilter, reportLines, setupProblem, valueText } from '../src/recordFields.ts'
import { riskRecords, risksForMeeting } from '../src/risks.ts'

// RCF-01…RCF-14 Fields of risks, improvements and AI initiatives set up by their managers. Synthetic names and data only.
const tia = 'Tia Member', tom = 'Tom Owner', ada = 'Ada Admin'
const at = (day, time = '09:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`
const rid = (n) => `r-${String(n).padStart(12, '0')}`
const aid = (n) => `a-${String(n).padStart(12, '0')}`
const fk = (n) => `f-${String(n).padStart(12, '0')}`
const vk = (n) => `v-${String(n).padStart(12, '0')}`
const draft = (title, extra = {}) => ({ title, description: '', features: [], ...extra })
const risks = riskRecords
const builtIn = builtInFieldSetup(risks.spec)
const severity = { key: fk(1), label: 'Severity', type: 'fixed', mode: 'optional', values: [{ key: vk(1), label: 'Low' }, { key: vk(2), label: 'High' }] }
const area = { key: fk(2), label: 'Area', type: 'adaptive', mode: 'optional', values: [{ key: vk(3), label: 'Supplier' }] }
const due = { key: fk(3), label: 'Due', type: 'date', mode: 'optional' }
const cost = { key: fk(4), label: 'Cost', type: 'number', mode: 'optional' }
const owner = { key: fk(5), label: 'Owner', type: 'person', mode: 'optional' }
const notes = { key: fk(6), label: 'Notes', type: 'longtext', mode: 'optional' }
const withFields = (...extra) => ({ fields: [...builtIn.fields, ...extra] })
// A risks file with the custom fields set up and two risks using them.
function filed() {
  let file = risks.setFields(risks.empty(), withFields(severity, area, due, cost, owner), ada, at(1)).file
  file = risks.add(file, [draft('Supplier late', { values: { [fk(1)]: vk(2), [fk(2)]: 'supplier', [fk(3)]: '2027-01-15', [fk(4)]: '1,200.5', [fk(5)]: 'Ken Ito' } }), draft('Lab booked', { values: { [fk(1)]: vk(1), [fk(2)]: 'Lab' } })], tia, at(2), [rid(1), rid(2)])
  return file
}

test('RCF-01, RCF-02: a file without a setup reads and is written exactly as before (schema 1); the built-in fields take over the modes of records-setup.json; a setup makes it schema 2 (TC-RCF-01)', () => {
  const old = risks.add(risks.empty(), [draft('Supplier late', { description: 'Week one.' })], tia, at(1), [rid(1)])
  const text = risks.serialize(old)
  assert.equal(JSON.parse(text).schema, 1)
  assert.equal(risks.serialize(risks.parse(text)), text, 'byte for byte')
  const legacy = risks.setupOf(risks.parse(text), { description: 'required', features: 'hidden' })
  assert.deepEqual(legacy.fields.map((field) => [field.key, field.label, field.type, field.mode]), [['title', 'Risk', 'text', 'required'], ['description', 'Description', 'longtext', 'required'], ['features', 'Features', 'features', 'hidden'], ['status', 'Status', 'fixed', 'required']])
  assert.deepEqual(initiativeRecords.setupOf(null).fields.map((field) => field.key), ['title', 'tool', 'status', 'benefit', 'description', 'features'])
  assert.deepEqual(initiativeRecords.setupOf(null).fields.find((field) => field.key === 'tool').values.map((value) => value.label), ['ChatGPT', 'Claude', 'In-house tool'])
  // The migration in memory becomes the file's own setup at the first save of the fields.
  const saved = risks.setFields(risks.parse(text), legacy, ada, at(2), { description: 'required', features: 'hidden' }).file
  const written = JSON.parse(risks.serialize(saved))
  assert.equal(written.schema, 2)
  assert.deepEqual(Object.keys(written), ['schema', 'kind', 'setup', 'risks'])
  assert.deepEqual([written.setup.changedBy, written.setup.changedAt, written.setup.fields[1].mode], [ada, at(2), 'required'])
  assert.equal(risks.serialize(risks.parse(risks.serialize(saved))), risks.serialize(saved))
  // An older app version (it reads schema 1 only) refuses the file and saves nothing over it.
  assert.throws(() => risks.parse(JSON.stringify({ ...written, setup: undefined })), /another schema/)
  assert.throws(() => risks.parse(JSON.stringify({ schema: 3, kind: 'project-risks', risks: [] })), /another schema/)
})

test('RCF-09: the setup and the values are read strictly — limits, keys, types, e-mail addresses (TC-RCF-02)', () => {
  const ok = (setup) => parseFieldSetup(setup, risks.spec)
  const bad = (setup, pattern) => assert.throws(() => ok(setup), pattern)
  assert.equal(ok(withFields(severity)).fields.length, 5)
  bad({ fields: [...builtIn.fields, ...Array.from({ length: maxFields - 3 }, (_, n) => ({ key: fk(100 + n), label: `F${n}`, type: 'text', mode: 'optional' }))] }, /more than 30 fields/)
  bad(withFields({ ...due, label: 'x'.repeat(61) }), /name of 1 to 60/)
  bad(withFields({ ...due, label: 'ana@example.com' }), /no e-mail address/)
  bad(withFields(due, { ...cost, key: fk(3) }), /twice/)
  bad(withFields({ ...due, label: 'description' }), /two fields are named/)
  bad(withFields({ ...severity, values: [] }), /needs 1 to 200 values/)
  bad(withFields({ ...severity, values: Array.from({ length: 201 }, (_, n) => ({ key: vk(n), label: `V${n}` })) }), /1 to 200 values/)
  bad(withFields({ ...severity, values: [{ key: vk(1), label: 'y'.repeat(81) }] }), /1 to 80 characters/)
  bad(withFields({ ...severity, values: [{ key: vk(1), label: 'Low' }, { key: vk(2), label: 'low.' }] }), /there twice/)
  bad(withFields({ ...due, type: 'features' }), /type that is not usable/)
  bad(withFields({ ...due, values: [] }), /not a dropdown/)
  bad({ fields: builtIn.fields.filter((field) => field.key !== 'status') }, /misses the field "status"/)
  bad({ fields: builtIn.fields.map((field) => field.key === 'status' ? { ...field, values: [{ key: 'open', label: 'Open' }] } : field) }, /misses its value "closed"/)
  bad({ fields: builtIn.fields.map((field) => field.key === 'title' ? { ...field, mode: 'optional' } : field) }, /always required/)
  bad({ ...withFields(), extra: 1 }, /not \{ fields, changedAt, changedBy \}/)
  // Entries are checked against their file's setup.
  const text = risks.serialize(filed())
  const file = JSON.parse(text)
  const broken = (patch) => JSON.stringify({ ...file, risks: file.risks.map((entry, index) => index === 0 ? { ...entry, values: { ...entry.values, ...patch } } : entry) })
  assert.throws(() => risks.parse(broken({ [fk(1)]: vk(9) })), /Severity" that is not one of its values/)
  assert.throws(() => risks.parse(broken({ [fk(4)]: 1e13 })), /Cost" that is not a number in range/)
  assert.throws(() => risks.parse(broken({ [fk(3)]: '2027-02-30' })), /Due" that is not a date/)
  assert.throws(() => risks.parse(broken({ [fk(5)]: 'ken@example.com' })), /Owner" that is not a display name/)
  assert.throws(() => risks.parse(broken({ [fk(2)]: 'see ana@example.com' })), /Area" that is not a text/)
  assert.throws(() => risks.parse(broken({ [fk(9)]: 'x' })), /a field that is not set up/)
  assert.throws(() => risks.parse(broken({ title: 'x' })), /a field that is not set up/, 'a built-in field is never a custom value')
})

test('RCF-04: each field type is checked at the save — number, date, Fixed value, person, text limits, e-mail and secrets (TC-RCF-03)', () => {
  const setup = withFields({ ...severity, mode: 'required' }, area, due, cost, owner, notes)
  const problem = (values) => risks.draftsProblem([draft('One', { values: { [fk(1)]: vk(1), ...values } })], setup)
  assert.equal(problem({}), '')
  assert.equal(risks.draftsProblem([draft('One')], setup), 'The risk has no Severity.')
  assert.equal(problem({ [fk(4)]: 'twelve' }), 'The risk: Cost is not a number between −1,000,000,000,000 and 1,000,000,000,000.')
  assert.equal(problem({ [fk(3)]: '15/01/2027' }), 'The risk: Due is not a date.')
  assert.equal(problem({ [fk(1)]: 'v-unknown00000' }), 'The risk: Severity is not one of its values.')
  assert.equal(problem({ [fk(2)]: 'x'.repeat(81) }), 'The risk: Area may be up to 80 characters (it has 81).')
  assert.equal(problem({ [fk(6)]: 'y'.repeat(20001) }), 'The risk: Notes may be up to 20,000 characters (it has 20,001).')
  const file = risks.setFields(risks.empty(), setup, ada, at(1)).file
  assert.throws(() => risks.add(file, [draft('One', { values: { [fk(1)]: vk(1), [fk(6)]: 'Ask ana@example.com' } })], tia, at(2), [rid(1)]), /holds an e-mail address/)
  assert.throws(() => risks.add(file, [draft('One', { values: { [fk(1)]: vk(1), [fk(2)]: `ghp_${'a'.repeat(36)}` } })], tia, at(2), [rid(1)]), /looks like a GitHub token/)
  assert.throws(() => risks.add(file, [draft('One', { values: { [fk(1)]: vk(1), [fk(5)]: 'ken@example.com' } })], tia, at(2), [rid(1)]), /Not saved/)
  const added = risks.add(file, [draft('One', { values: { [fk(1)]: vk(2), [fk(4)]: '1,200.5', [fk(3)]: '2027-01-15', [fk(2)]: '  Supplier ', [fk(5)]: 'Ken Ito', [fk(6)]: '' } })], tia, at(2), [rid(1)])
  assert.deepEqual(risks.live(added)[0].values, { [fk(1)]: vk(2), [fk(4)]: 1200.5, [fk(3)]: '2027-01-15', [fk(2)]: 'Supplier', [fk(5)]: 'Ken Ito' }, 'stored by key, typed, empty left out')
  // A hidden field keeps the value an entry has; Change… keeps Recorded by.
  const hidden = risks.setFields(added, withFields({ ...severity, mode: 'hidden' }, area, due, cost, owner, notes), ada, at(3)).file
  const changed = risks.change(hidden, rid(1), draft('One again', { values: {} }), tom, at(4))
  assert.equal(risks.live(changed)[0].values[fk(1)], vk(2))
  assert.equal(risks.live(changed)[0].values[fk(4)], undefined, 'a shown field emptied in Change… is emptied')
  assert.deepEqual([risks.live(changed)[0].by, risks.live(changed)[0].changedBy], [tia, tom])
})

test('RCF-03: an Adaptive dropdown suggests the values used, then its defined values; a typed value is suggested to everyone after the save (TC-RCF-04)', () => {
  const file = filed()
  assert.deepEqual(risks.adaptiveOf(file, fk(2)).map((entry) => [entry.title, entry.count]), [['Lab', 1], ['supplier', 1]], 'the defined "Supplier" is the used "supplier" (letter case ignored)')
  const more = risks.add(file, [draft('Third', { values: { [fk(2)]: 'Lab.' } })], tom, at(3), [rid(3)])
  assert.deepEqual(risks.adaptiveOf(more, fk(2)).map((entry) => [entry.title, entry.count]), [['Lab', 2], ['supplier', 1]])
  assert.deepEqual(risks.adaptiveOf(null, fk(2), withFields(severity, area)).map((entry) => entry.title), ['Supplier'], 'not read: the defined values')
  assert.deepEqual(adaptiveSuggestions([], () => '', [{ key: 'a', label: 'One' }]), [{ title: 'One', count: 0 }])
  // The AI initiative's Tool is the same: the starters are its defined values (AII-03).
  assert.deepEqual(initiativeRecords.toolSuggestions(null).map((entry) => entry.title), ['ChatGPT', 'Claude', 'In-house tool'])
})

test('RCF-05: core fields and locked values — renamed, moved and given more values, never removed; a type never changes (TC-RCF-05)', () => {
  const file = filed()
  const current = risks.setupOf(file)
  const without = (key) => ({ fields: current.fields.filter((field) => field.key !== key) })
  assert.match(setupProblem(risks.spec, current, without('title')), /misses the field "title"/)
  assert.match(setupProblem(risks.spec, current, without('status')), /misses the field "status"/)
  const statusWithout = (keep) => ({ fields: current.fields.map((field) => field.key === 'status' ? { ...field, values: field.values.filter((value) => keep.includes(value.key)) } : field) })
  assert.match(setupProblem(risks.spec, current, statusWithout(['open'])), /misses its value "closed"/)
  assert.match(setupProblem(risks.spec, current, { fields: current.fields.map((field) => field.key === fk(1) ? { ...field, type: 'adaptive' } : field) }), /type of "Severity" cannot be changed/)
  assert.throws(() => risks.setFields(file, without('title'), ada, at(5)), /^Error: Not saved/)
  const ai = initiativeRecords.setupOf(null)
  assert.match(setupProblem(initiativeRecords.spec, ai, { fields: ai.fields.map((field) => field.key === 'status' ? { ...field, values: field.values.filter((value) => value.key !== 'stopped') } : field) }), /misses its value "stopped"/)
  assert.equal(setupProblem(initiativeRecords.spec, ai, { fields: ai.fields.filter((field) => field.key !== 'tool') }), '', 'the Tool is not a core field')
  // Renamed: Closed → Done, Stopped → Ended; Close, the counts and "not stopped" keep working by the key.
  const renamed = risks.setFields(file, { fields: current.fields.map((field) => field.key === 'status' ? { ...field, label: 'State', values: [...field.values.map((value) => value.key === 'closed' ? { ...value, label: 'Done' } : value), { key: vk(7), label: 'Mitigating' }] } : field) }, ada, at(5)).file
  const closed = risks.close(renamed, rid(1), tom, at(6))
  assert.equal(risks.countText(2, closed), '2 of 2 risks · 1 open')
  assert.equal(risks.statusLabel('closed', closed), 'Done')
  const mitigating = risks.change(closed, rid(2), draft('Lab booked', { status: vk(7) }), tom, at(7))
  assert.equal(risks.live(mitigating).find((entry) => entry.id === rid(2)).status, vk(7))
  assert.equal(risks.live(risks.change(closed, rid(1), draft('Supplier late', { status: vk(7) }), tom, at(7))).find((entry) => entry.id === rid(1)).status, 'closed', 'Change… never reopens: Reopen does')
  assert.equal(risks.openCount(mitigating), 1, 'a value besides Open and Closed counts as open')
  const reopened = risks.reopen(mitigating, rid(1), tom, at(8))
  assert.equal(risks.live(reopened).find((entry) => entry.id === rid(1)).values[fk(1)], vk(2), 'Reopen keeps the custom values')
  // The meeting's open risks: every status but Closed.
  assert.deepEqual(risksForMeeting(risks.close(mitigating, rid(2), tom, at(9)), []).map((risk) => risk.id), [])
  const ais = initiativeRecords.setFields(initiativeRecords.empty(), { fields: ai.fields.map((field) => field.key === 'status' ? { ...field, values: field.values.map((value) => value.key === 'stopped' ? { ...value, label: 'Ended' } : value) } : field) }, ada, at(1)).file
  const one = initiativeRecords.add(ais, [draft('Drafts', { tool: 'Claude', status: 'stopped', benefit: '' })], tia, at(2), [aid(1)])
  assert.equal(initiativeRecords.countText(1, one), '1 of 1 AI initiatives · 0 not ended')
})

test('RCF-02, RCF-11: the order set up is the order of the form, the page and the export; renaming a field or a Fixed value keeps its meaning (TC-RCF-06)', () => {
  const file = filed()
  const current = risks.setupOf(file)
  const order = [fk(1), 'title', fk(4), 'description', 'features', 'status', fk(2), fk(3), fk(5)]
  const moved = { fields: order.map((key) => current.fields.find((field) => field.key === key)) }
  const { file: next, report } = risks.setFields(file, { fields: moved.fields.map((field) => field.key === fk(1) ? { ...field, label: 'Impact', values: field.values.map((value) => value.key === vk(2) ? { ...value, label: 'Severe' } : value) } : field) }, ada, at(5))
  assert.equal(report.moved, true)
  assert.deepEqual(report.renamedFields, [{ from: 'Severity', to: 'Impact' }])
  assert.deepEqual(risks.setupOf(next).fields.map((field) => field.key), order)
  assert.equal(risks.live(next).find((entry) => entry.id === rid(1)).values[fk(1)], vk(2), 'the stored key stays')
  assert.equal(valueText(risks.setupOf(next).fields[0], vk(2)), 'Severe')
  const page = readFileSync(new URL('../src/pages/RecordsPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /\.\.\.shownFields\.map\(fieldColumn\)/, 'one column per shown field, in the order set up')
  const dialog = readFileSync(new URL('../src/components/RecordDialog.tsx', import.meta.url), 'utf8')
  assert.match(dialog, /setup\.fields\.filter\(\(field\) => field\.mode !== 'hidden'\)\.map/, 'the form follows the order')
  // An Adaptive value renamed is renamed where entries use it.
  const adaptive = risks.setFields(file, { fields: current.fields.map((field) => field.key === fk(2) ? { ...field, values: [{ key: vk(3), label: 'Vendor' }] } : field) }, ada, at(6))
  assert.deepEqual(adaptive.report.renamedValues, [{ field: 'Area', from: 'Supplier', to: 'Vendor', count: 1 }])
  assert.equal(risks.live(adaptive.file).find((entry) => entry.id === rid(1)).values[fk(2)], 'Vendor')
})

test('RCF-07, RCF-08: removing a field or a value deletes exactly those values, counted, in one save; a required field left empty is reported (TC-RCF-07)', () => {
  let file = filed()
  file = risks.remove(file, rid(2), tom, at(3))
  file = risks.add(file, [draft('Third', { description: 'Kept', values: { [fk(1)]: vk(1), [fk(2)]: 'Supplier' } })], tia, at(4), [rid(3)])
  const current = risks.setupOf(file)
  const next = { fields: current.fields.filter((field) => field.key !== fk(3) && field.key !== 'description').map((field) => field.key === fk(1) ? { ...field, mode: 'required', values: field.values.filter((value) => value.key !== vk(2)) } : field.key === fk(2) ? { ...field, values: [] } : field) }
  const { file: done, report } = risks.setFields(file, next, ada, at(5))
  assert.deepEqual(report.removedFields, [{ key: 'description', label: 'Description', count: 1 }, { key: fk(3), label: 'Due', count: 1 }])
  assert.deepEqual(report.removedValues, [{ field: 'Severity', value: 'High', count: 1 }, { field: 'Area', value: 'Supplier', count: 2 }])
  assert.deepEqual(report.requiredEmpty, [{ field: 'Severity', count: 1 }])
  assert.equal(deletesData(report), true)
  const byId = Object.fromEntries(risks.live(done).map((entry) => [entry.id, entry]))
  assert.deepEqual(byId[rid(1)].values, { [fk(4)]: 1200.5, [fk(5)]: 'Ken Ito' }, 'High, Due and the used Area removed; Cost and Owner kept')
  assert.deepEqual(byId[rid(3)].values, { [fk(1)]: vk(1) })
  assert.equal(byId[rid(3)].description, '', 'a removed built-in field is emptied')
  assert.ok(JSON.parse(risks.serialize(done)).risks.some((entry) => entry.id === rid(2) && entry.removedAt), 'a removed risk stays as it is')
  assert.deepEqual(risks.gapsOf(done), [{ field: 'Severity', count: 1 }])
  assert.match(risks.fieldsMessage(report, ada), /^Risks: fields changed, removed field “Description” \(1\), field “Due” \(1\), value “High” of “Severity” \(1\), value “Supplier” of “Area” \(2\) by Ada Admin$/)
  assert.ok(reportLines(report, 'risks').includes('Value “High” of “Severity” removed — it is deleted from 1 risk'))
  // A status value removed: its entries move to the start status.
  const ai = initiativeRecords.add(initiativeRecords.empty(), [draft('Drafts', { tool: 'Claude', status: 'trial', benefit: '' })], tia, at(1), [aid(1)])
  const setup = initiativeRecords.setupOf(ai)
  const moved = initiativeRecords.setFields(ai, { fields: setup.fields.map((field) => field.key === 'status' ? { ...field, values: field.values.filter((value) => value.key !== 'trial') } : field) }, ada, at(2))
  assert.deepEqual(moved.report.removedValues, [{ field: 'Status', value: 'Trial', count: 1, to: 'Idea' }])
  assert.equal(initiativeRecords.live(moved.file)[0].status, 'idea')
  // Nothing removed that is used: no confirmation needed.
  assert.equal(deletesData(applySetup([], current, { fields: [...current.fields, { ...due, key: fk(8), label: 'Due 2' }] }, risks.spec, false).report), false)
  // The confirmation is a Modal naming each value and the count; Git history keeps the old values.
  const panel = readFileSync(new URL('../src/components/RecordFieldsPanel.tsx', import.meta.url), 'utf8')
  assert.match(panel, /title=\{`Delete values of \$\{kindMany\[kindKey\]\}\?`\}/)
  assert.match(panel, /The Git history of \{spec\.file\} keeps them/)
  assert.doesNotMatch(panel, /window\.confirm/)
})

test('RCF-11, RCF-12: CSV cells of the fields are formula-neutralised; the page filters by each dropdown field, Assigned To by display names (TC-RCF-08)', () => {
  const file = filed()
  const setup = risks.setupOf(file)
  assert.equal(csvSafe(valueText(area, '=HYPERLINK("x")')), `'=HYPERLINK("x")`)
  const entries = risks.live(file)
  const field = (key) => setup.fields.find((entry) => entry.key === key)
  assert.deepEqual(filterOptions(field(fk(1)), entries), [[vk(1), 'Low'], [vk(2), 'High'], [noValueKey, 'No value']])
  assert.deepEqual(filterOptions(field(fk(2)), entries), [['lab', 'Lab'], ['supplier', 'supplier'], [noValueKey, 'No value']])
  assert.deepEqual(filterOptions(field(fk(5)), entries), [['ken ito', 'Ken Ito'], [noValueKey, 'No value']])
  const pass = (key, chosen) => entries.filter((entry) => passesFilter(field(key), entry, chosen)).map((entry) => entry.title)
  assert.deepEqual(pass(fk(1), [vk(2)]), ['Supplier late'])
  assert.deepEqual(pass(fk(5), [noValueKey]), ['Lab booked'])
  assert.deepEqual(pass(fk(2), []), ['Supplier late', 'Lab booked'], 'nothing chosen: every entry')
  assert.equal(foldKey(' Lab. '), 'lab')
  const page = readFileSync(new URL('../src/pages/RecordsPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /field\.type === 'fixed' \|\| field\.type === 'adaptive' \|\| field\.type === 'person'/)
  assert.match(page, /<MultiSelect key=\{field\.key\} label=\{field\.label\} search/)
  assert.match(page, /setSearch\(''\); setChosen\(\{\}\)/, 'Reset filters resets them all')
  const dialog = readFileSync(new URL('../src/components/RecordDialog.tsx', import.meta.url), 'utf8')
  assert.match(dialog, /<PersonPicker label=\{aria\} value=\{value\} people=/, 'Assigned To: the shared person picker of display names')
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /people=\{my\.people\}/, 'the team people (display names) as the person lists get them')
})

test('RCF-10: two saves meanwhile — setups merge field by field, a field both changed refuses the later save with the reason, a removed value does not come back (TC-RCF-09)', () => {
  const base = filed()
  const baseText = risks.serialize(base)
  const current = risks.setupOf(base)
  const edit = (change, by, day) => risks.serialize(risks.setFields(base, { fields: change(current.fields) }, by, at(day)).file)
  const mine = edit((fields) => [...fields, { ...notes, key: fk(7) }], ada, 5)
  const theirs = edit((fields) => fields.map((field) => field.key === fk(3) ? { ...field, label: 'Due date' } : field), tom, 6)
  const merged = risks.setupOf(risks.parse(risks.mergeText(baseText, mine, theirs, false)))
  assert.ok(merged.fields.some((field) => field.key === fk(7)), 'mine: the new field')
  assert.ok(merged.fields.some((field) => field.label === 'Due date'), 'theirs: the rename')
  const clash = edit((fields) => fields.map((field) => field.key === fk(3) ? { ...field, label: 'Deadline' } : field), ada, 5)
  assert.throws(() => risks.mergeText(baseText, clash, theirs, false), /Not saved: Tom Owner changed the fields of risks meanwhile \(Deadline\)/)
  const order1 = edit((fields) => [...fields].reverse(), ada, 5), order2 = edit((fields) => [fields[1], fields[0], ...fields.slice(2)], tom, 6)
  assert.throws(() => risks.mergeText(baseText, order1, order2, false), /the order of the fields/)
  // A risk changed meanwhile with a value that the other save removed: the value does not come back.
  const removed = risks.serialize(risks.setFields(base, { fields: current.fields.map((field) => field.key === fk(1) ? { ...field, values: [field.values[0]] } : field) }, ada, at(5)).file)
  const changed = risks.serialize(risks.change(base, rid(1), draft('Supplier late again', { values: { [fk(1)]: vk(2) } }), tia, at(6)))
  const result = risks.parse(risks.mergeText(baseText, changed, removed, true))
  const entry = risks.live(result).find((item) => item.id === rid(1))
  assert.equal(entry.title, 'Supplier late again')
  assert.equal(entry.values?.[fk(1)], undefined)
  assert.equal(mergeSetups(null, null, null, 'risks'), null)
})

test('RCF-13: the Risks slide shows the fields set up for risks in their order — at most five after the title — and names the others (TC-RCF-10)', () => {
  const fields = [{ key: 'description', label: 'Description', type: 'longtext' }, { key: fk(1), label: 'Severity', type: 'fixed' }, { key: 'features', label: 'Features', type: 'features' }, { key: fk(2), label: 'Area', type: 'adaptive' }, { key: fk(3), label: 'Due', type: 'date' }]
  const meeting = (extra = {}) => ({ pi: 'PI 26.4', builtAt: '7 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: [{ id: 7, title: 'Lab rig' }], risks: [{ id: rid(1), title: 'Supplier late', description: 'Week one.', features: [{ id: 7, title: 'Lab rig' }], by: tia, at: at(1), values: { [fk(1)]: 'High', [fk(2)]: 'Supplier' } }], risksFields: fields, ...extra })
  const heads = (slides) => [...slides[0].body.matchAll(/<th[^>]*><span[^>]*>([^<]*)</g)].map((match) => match[1])
  assert.deepEqual(heads(slideMakers.risks(meeting())), ['Risk', 'Description', 'Severity', 'Features', 'Area', 'Due', 'Recorded by', 'Recorded'])
  const body = slideMakers.risks(meeting({ risksTitle: 'Threat', risksMore: ['Cost', 'Owner'] }))[0].body
  assert.match(body, /High/)
  assert.match(body, /Not on the slide \(at most 5 fields fit\): Cost, Owner — see the page Risks\./)
  assert.deepEqual(heads(slideMakers.risks(meeting({ risksTitle: 'Threat' })))[0], 'Threat')
  const widths = [...body.matchAll(/<col class="w(\d+)">/g)].reduce((sum, match) => sum + Number(match[1]), 0)
  assert.ok(widths >= 98 && widths <= 102, String(widths))
  // A meeting built before (no risksFields) shows its columns as before.
  assert.deepEqual(heads(slideMakers.risks(meeting({ risksFields: undefined }))), ['Risk', 'Description', 'Features', 'Recorded by', 'Recorded'])
  const usePi = readFileSync(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.match(usePi, /risk\.status !== 'closed'/)
})

test('RCF-06, RCF-14: the fields are changed by the kind\'s manage permission, in the lazy Records chunks; View as, the sample and a read-only token write nothing (TC-RCF-11)', async () => {
  const { settingsCatalogue, pageSettingRows } = await import('../src/pageSettings.ts')
  assert.deepEqual(['risks', 'improvements', 'initiatives'].map((kind) => settingsCatalogue[`fields:${kind}`].change), [['risks.manage'], ['improvements.manage'], ['initiatives.manage']])
  assert.deepEqual(pageSettingRows.risks.map((row) => row.id), ['records:risks', 'fields:risks'])
  const admin = readFileSync(new URL('../src/pages/AdminPage.tsx', import.meta.url), 'utf8')
  assert.match(admin, /const RecordFieldsPanel = lazy\(\(\) => import\('\.\.\/components\/RecordFieldsPanel'\)/)
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(app, /recordFields|RecordFieldsPanel/, 'NFR-08: nothing of the fields in the main script')
  const panel = readFileSync(new URL('../src/components/RecordFieldsPanel.tsx', import.meta.url), 'utf8')
  assert.match(panel, /const why = viewBlocked \|\| store\.blocked \|\| env\.manageBlocked\(key\)/)
  assert.match(panel, /const reason = env\.manageBlocked\(kindKey\)\s+if \(reason\) throw new Error\(reason\)/, 'checked again before the write')
  const env = { viewingAs: false, isSample: false, connected: true, readOnly: false, loaded: true, fileError: '', name: ada }
  assert.match(risks.blocked({ ...env, viewingAs: true }), /Viewing as someone else/)
  assert.match(risks.blocked({ ...env, isSample: true }), /Synthetic sample data/)
  assert.match(risks.blocked({ ...env, readOnly: true }), /View only/)
  assert.throws(() => improvementRecords.setFields(improvementRecords.empty(), improvementRecords.setupOf(null), 'ana@example.com', at(1)), /your name is not known/)
})
