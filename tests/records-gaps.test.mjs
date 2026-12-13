import test from 'node:test'
import assert from 'node:assert/strict'
import { initiativeRecords as initiatives } from '../src/aiInitiatives.ts'
import { improvementRecords as improvements } from '../src/improvements.ts'
import { recordReason, recordStamp } from '../src/records.ts'
import { builtInFieldSetup, cleanEntry, mergeSetups, parseFieldSetup } from '../src/recordFields.ts'

// The low-severity test gaps of the M10 review in the shared records and their fields (M10-047, M10-048; TC-REC-18,
// TC-RCF-22). Synthetic names and data only.
const tia = 'Tia Member', tom = 'Tom Owner'
const at = (day, time = '09:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`
const iid = (n) => `i-${String(n).padStart(12, '0')}`, aid = (n) => `a-${String(n).padStart(12, '0')}`
const fk = (n) => `f-${String(n).padStart(12, '0')}`
const improvement = (n, extra = {}) => ({ id: iid(n), title: `Improvement ${n}`, description: '', features: [], by: tia, at: at(1), status: 'open', ...extra })
const impFile = (...list) => ({ schema: 1, kind: 'scope-for-improvements', improvements: list })
const draft = (title, extra = {}) => ({ title, description: '', features: [], ...extra })

test('REC-02, RSK-02, RSK-06, RSK-07, RFE-02: the records branches — a base that cannot be read in the merge, a new id drawn again on a collision, a Feature without a usable ID, an Epic without a usable ID, the list while it is read, the save\'s failure text and time stamp (TC-REC-18)', () => {
  // mergeText: a base that cannot be read counts as none — both sides' records are kept.
  const mine = improvements.serialize(impFile(improvement(1), improvement(2)))
  const theirs = improvements.serialize(impFile(improvement(1), improvement(3)))
  for (const base of ['{', '{"schema":9}']) {
    const merged = improvements.parse(improvements.mergeText(base, mine, theirs, true))
    assert.deepEqual(improvements.live(merged).map((entry) => entry.id).sort(), [iid(1), iid(2), iid(3)], base)
  }
  // add: an id already taken (in the file, or by an earlier draft of the same save) is drawn again.
  const added = improvements.add(impFile(improvement(1)), [draft('Shorter stand-ups'), draft('One rig calendar')], tia, at(2), [iid(1), iid(4)])
  const ids = improvements.live(added).map((entry) => entry.id)
  assert.equal(ids[0], iid(1))
  assert.notEqual(ids[1], iid(1), 'the taken id is drawn again')
  assert.match(ids[1], /^i-[a-z0-9]{12}$/)
  assert.equal(ids[2], iid(4))
  const twice = improvements.live(improvements.add(impFile(), [draft('A'), draft('B')], tia, at(2), [iid(5), iid(5)])).map((entry) => entry.id)
  assert.equal(twice[0], iid(5))
  assert.notEqual(twice[1], iid(5), 'the second draft does not take the first one’s id')
  // A Feature without a usable ID refuses the save.
  for (const id of [0, -3, 1.5, Number.MAX_SAFE_INTEGER + 2]) assert.throws(() => improvements.add(impFile(), [draft('Rig', { features: [{ id, title: 'Lab rig' }] })], tia, at(2), [iid(6)]), /^Error: Not saved: The improvement names a Feature without a usable ID\.$/, String(id))
  // setFeatureEpic: an Epic ID that is not a work item ID refuses the save; null clears it.
  const file = { schema: 1, kind: 'ai-initiatives', initiatives: [] }
  for (const id of [0, -1, 2.5, Number.NaN]) assert.throws(() => initiatives.setFeatureEpic(file, id, tom, at(3)), /^Error: Not saved: choose an Epic\.$/, String(id))
  const set = initiatives.setFeatureEpic(file, 300, tom, at(3))
  assert.deepEqual(initiatives.featureEpicOf(set), { id: 300, changedAt: at(3), changedBy: tom })
  assert.equal(initiatives.featureEpicOf(initiatives.setFeatureEpic(set, null, tom, at(4))), null)
  // listNote: while the file is read.
  assert.equal(improvements.listNote({ isSample: false, connected: true, loaded: false, fileError: '' }), 'Reading the improvements from Git storage…')
  assert.equal(initiatives.listNote({ isSample: false, connected: true, loaded: false, fileError: '' }), 'Reading the AI initiatives from Git storage…')
  // recordReason and recordStamp.
  assert.equal(recordReason(new Error('the file is full.')), 'Not saved: the file is full.')
  assert.equal(recordReason(new Error('Not saved: choose an Epic.')), 'Not saved: choose an Epic.', 'not said twice')
  assert.equal(recordReason('offline'), 'Not saved: offline')
  assert.equal(recordStamp(new Date('2026-12-05T09:08:07.654Z')), '2026-12-05T09:08:07Z')
  assert.match(recordStamp(), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
})

test('RCF-07, RCF-09, RCF-10: the fields branches — the built-in Features, Tool and Benefit removed empty an entry, a merge with one side without a setup, the order when a move meets an added field, a setup with changedAt but no changedBy (TC-RCF-22)', () => {
  // cleanEntry: a removed built-in field is emptied ("" or []); a kind without the Tool keeps its tool and benefit.
  const spec = initiatives.spec, full = builtInFieldSetup(spec)
  const without = (...keys) => ({ fields: full.fields.filter((field) => !keys.includes(field.key)) })
  const entry = { id: aid(1), title: 'Pair reviews', description: 'Weekly.', features: [{ id: 7, title: 'Lab rig' }], tool: 'Claude', benefit: 'Faster reviews', status: 'trial', by: tia, at: at(1) }
  assert.equal(cleanEntry(entry, full, spec, true), entry, 'nothing removed: the same object')
  assert.deepEqual(cleanEntry(entry, without('features'), spec, true), { ...entry, features: [] })
  assert.deepEqual(cleanEntry(entry, without('tool'), spec, true), { ...entry, tool: '' })
  assert.deepEqual(cleanEntry(entry, without('benefit'), spec, true), { ...entry, benefit: '' })
  assert.deepEqual(cleanEntry(entry, without('features', 'tool', 'benefit'), spec, true), { ...entry, features: [], tool: '', benefit: '' })
  assert.equal(cleanEntry(entry, without('tool', 'benefit'), spec, false), entry, 'a kind without the Tool: tool and benefit untouched')
  // mergeSetups: one side without a setup (its fields removed back to none) and the other changed — the one that has one.
  const base = { fields: full.fields }
  const added = { fields: [...full.fields, { key: fk(1), label: 'Area', type: 'text', mode: 'optional' }], changedAt: at(5), changedBy: tom }
  const renamed = { fields: full.fields.map((field) => field.key === 'description' ? { ...field, label: 'Details' } : field), changedAt: at(6), changedBy: tia }
  assert.equal(mergeSetups(base, null, added, 'AI initiatives'), added)
  assert.equal(mergeSetups(base, added, null, 'AI initiatives'), added)
  // A move meets an added field: the mover's order, the added field after it — whichever side moved.
  const moved = { fields: [...full.fields].reverse(), changedAt: at(6), changedBy: tia }
  const keys = (setup) => setup.fields.map((field) => field.key)
  assert.deepEqual(keys(mergeSetups(base, moved, added, 'AI initiatives')), [...keys(moved), fk(1)], 'mine moved, theirs added')
  assert.deepEqual(keys(mergeSetups(base, added, moved, 'AI initiatives')), [...keys(moved), fk(1)], 'mine added, theirs moved')
  const both = mergeSetups(base, added, renamed, 'AI initiatives')
  assert.deepEqual([both.changedAt, both.changedBy], [at(6), tia], 'the later change says who and when')
  // parseFieldSetup: changedAt without changedBy, or changedBy without changedAt, is refused.
  assert.throws(() => parseFieldSetup({ fields: full.fields, changedAt: at(5) }, spec), /its setup does not say who changed it and when/)
  assert.throws(() => parseFieldSetup({ fields: full.fields, changedBy: tom }, spec), /its setup does not say who changed it and when/)
  assert.deepEqual(parseFieldSetup({ fields: full.fields, changedAt: at(5), changedBy: tom }, spec).changedBy, tom)
})
