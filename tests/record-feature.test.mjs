import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { improvementRecords as improvements } from '../src/improvements.ts'
import { initiativeRecords as initiatives } from '../src/aiInitiatives.ts'
import { riskRecords as risks } from '../src/risks.ts'
import { builtInFieldSetup } from '../src/recordFields.ts'
import { actionItemsText, assigneeOf, closeOffer, createBlocked, createButtonText, createFeatureEyebrow, featureBackReference, featurePlan, formProblem, maxFeatureStories, offersCreateFeature, storiesCountText, storyProgress, storyTitles } from '../src/recordFeature.ts'
import { appShellSource } from './app-shell-source.mjs'

// Create Feature from an improvement or an AI initiative (RFE-01…RFE-08): the create plan, the Epic and the created
// Feature in the kind's file (schema 4, read strictly, merged), the progress text and the close offer. Synthetic names
// and data only.
const tia = 'Tia Member', tom = 'Tom Owner'
const at = (day, time = '09:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`
const iid = (n) => `i-${String(n).padStart(12, '0')}`, aid = (n) => `a-${String(n).padStart(12, '0')}`
const improvement = (n, extra = {}) => ({ id: iid(n), title: `Improvement ${n}`, description: 'Checklists come too late.', features: [], by: tia, at: at(1), status: 'open', ...extra })
const initiative = (n, extra = {}) => ({ id: aid(n), title: `Initiative ${n}`, description: '', features: [], tool: 'Claude', status: 'trial', benefit: '', by: tia, at: at(1), ...extra })
const impFile = (list, extra = {}) => JSON.stringify({ schema: 1, kind: 'scope-for-improvements', ...extra, improvements: list })
const form = (extra = {}) => ({ title: 'Earlier checklists', dod: 'The checklist is used in week one.', assignedTo: 'Tia.Member@example.com', piPath: 'Project\\PI 1', sprintPath: 'Project\\PI 1\\Sprint 2', stories: 'Draft the checklist\n\n  Review   it with the team  \nRoll it out\n', ...extra })

test('RFE-03, RFE-04: the create plan — the Feature under the Epic with the title, the DoD, the description and the back-reference; one User Story per line, assigned like the Feature, in the Sprint (TC-RFE-01)', () => {
  const plan = featurePlan('improvements', improvement(1), 300, form())
  assert.deepEqual(plan.feature, { parentId: 300, title: 'Earlier checklists', description: `Feature DoD: The checklist is used in week one.\n\nChecklists come too late.\n\nCreated from Improvement ${iid(1)} in the Demand Planning app`, acceptanceCriteria: '', iterationPath: 'Project\\PI 1', assignedTo: 'tia.member@example.com' })
  assert.deepEqual(plan.stories.map((story) => story.title), ['Draft the checklist', 'Review it with the team', 'Roll it out'], 'empty lines left out, spaces folded')
  for (const story of plan.stories) assert.deepEqual({ ...story, title: '' }, { title: '', description: '', acceptanceCriteria: '', iterationPath: 'Project\\PI 1\\Sprint 2', assignedTo: 'tia.member@example.com' })
  assert.doesNotMatch(plan.feature.description, /@/, 'no e-mail address in the Description')
  // An AI initiative without a description: the DoD and the back-reference only.
  assert.equal(featurePlan('initiatives', initiative(2), 301, form({ dod: 'Feature DoD: In use by two teams.', stories: '' })).feature.description, `Feature DoD: In use by two teams.\n\nCreated from AI Initiative ${aid(2)} in the Demand Planning app`)
  assert.deepEqual(featurePlan('initiatives', initiative(2), 301, form({ stories: ' \n ' })).stories, [])
  assert.equal(featureBackReference('improvements', iid(3)), `Created from Improvement ${iid(3)} in the Demand Planning app`)
  assert.equal(createFeatureEyebrow('improvements'), 'IMPROVEMENTS · CREATE FEATURE')
  assert.equal(createFeatureEyebrow('initiatives'), 'AI INITIATIVES · CREATE FEATURE')
  // What the person types and counts are action items; the work items created are User Stories (the job's result).
  assert.deepEqual([0, 1, 3].map(createButtonText), ['Create Feature', 'Create Feature and 1 action item', 'Create Feature and 3 action items'])
  assert.deepEqual([0, 1, 5].map(actionItemsText), ['0 action items', '1 action item', '5 action items'])
  assert.deepEqual([0, 1, 5].map(storiesCountText), ['0 User Stories', '1 User Story', '5 User Stories'])
  assert.deepEqual(storyTitles('a\r\nb\n\n'), ['a', 'b'])
})

test('RFE-03, RFE-04: the limits — title, assignee, Feature DoD, PI / Sprint, at most 30 User Stories of 255 characters, no secret; nothing is planned without them (TC-RFE-01)', () => {
  assert.equal(formProblem(form()), '')
  assert.equal(formProblem(form({ title: '  ' })), 'Enter the Feature title.')
  assert.match(formProblem(form({ title: 'x'.repeat(256) })), /up to 255 characters \(it has 256\)/)
  assert.equal(formProblem(form({ assignedTo: '' })), 'Choose who the Feature and its User Stories are assigned to.')
  assert.equal(formProblem(form({ dod: ' ' })), 'Enter the Acceptance Criteria (Feature DoD): a Feature is not created without it.')
  assert.equal(formProblem(form({ dod: 'Feature DoD:  ' })), 'Enter the Acceptance Criteria (Feature DoD): a Feature is not created without it.', 'the label alone is no DoD')
  assert.equal(formProblem(form({ sprintPath: '' })), 'Choose the PI / Sprint.')
  assert.equal(formProblem(form({ stories: Array.from({ length: maxFeatureStories }, (_, n) => `Story ${n}`).join('\n') })), '')
  assert.match(formProblem(form({ stories: Array.from({ length: maxFeatureStories + 1 }, (_, n) => `Story ${n}`).join('\n') })), /^At most 30 action items \(there are 31\)/)
  assert.equal(formProblem(form({ stories: `ok\n${'y'.repeat(256)}` })), 'Action item 2 may be up to 255 characters (it has 256).')
  const problem = formProblem(form({ stories: 'token abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrst' }))
  assert.match(problem, /looks like/)
  assert.doesNotMatch(problem, /abcdefghij/, 'the secret is never shown')
  assert.throws(() => featurePlan('improvements', improvement(1), 300, form({ dod: '' })), /Feature DoD/)
  assert.throws(() => featurePlan('improvements', improvement(1), 0, form()), /No Epic/)
})

test('RFE-02, RFE-05, RFE-08: the Epic and the created Feature in the kind\'s file — schema 4, read strictly, written in one order; a file without them is written as before (TC-RFE-02)', () => {
  const plain = improvements.parse(impFile([improvement(1)]))
  assert.equal(JSON.parse(improvements.serialize(plain)).schema, 1, 'nothing set: schema 1 as released')
  const withEpic = improvements.setFeatureEpic(plain, 300, ` ${tom} `, at(2))
  assert.deepEqual(improvements.featureEpicOf(withEpic), { id: 300, changedAt: at(2), changedBy: tom })
  const linked = improvements.linkFeature(withEpic, iid(1), 1001, tom, at(3))
  const text = improvements.serialize(linked)
  const json = JSON.parse(text)
  assert.deepEqual(Object.keys(json), ['schema', 'kind', 'featureEpic', 'improvements'])
  assert.equal(json.schema, 4)
  assert.deepEqual(json.improvements[0].feature, { id: 1001, at: at(3), by: tom })
  assert.deepEqual(Object.keys(json.improvements[0]).at(-1), 'feature')
  assert.equal(improvements.serialize(improvements.parse(text)), text, 'read back and written the same')
  // The same Feature again changes nothing; another Feature is refused (one Feature per entry).
  assert.equal(improvements.linkFeature(linked, iid(1), 1001, tia, at(4)), linked)
  assert.throws(() => improvements.linkFeature(linked, iid(1), 1002, tia, at(4)), /already has Feature #1001/)
  assert.throws(() => improvements.linkFeature(linked, iid(9), 1003, tia, at(4)), /no longer in the list/)
  assert.throws(() => improvements.linkFeature(linked, iid(1), 0, tia, at(4)), /no usable ID/)
  assert.throws(() => improvements.setFeatureEpic(plain, 300, 'tom.owner@example.com', at(2)), /your name is not known/)
  // A link alone (no Epic) is schema 4 too; clearing the Epic of a file without links goes back to schema 1.
  assert.equal(JSON.parse(improvements.serialize(improvements.linkFeature(plain, iid(1), 1001, tom, at(3)))).schema, 4)
  assert.equal(JSON.parse(improvements.serialize(improvements.setFeatureEpic(withEpic, null, tom, at(4)))).schema, 1)
  // A change, Close and Reopen keep the link; Remove drops the entry with it.
  const changed = improvements.change(linked, iid(1), { title: 'Earlier', description: '', features: [] }, tom, at(5))
  assert.equal(improvements.live(changed)[0].feature.id, 1001)
  assert.equal(improvements.live(improvements.reopen(improvements.close(linked, iid(1), tom, at(5)), iid(1), tom, at(6)))[0].feature.id, 1001)
  assert.equal(JSON.parse(improvements.serialize(improvements.remove(improvements.setFeatureEpic(linked, null, tom, at(6)), iid(1), tom, at(7)))).schema, 1, 'a removed entry keeps no Feature')
  // Risks have no Create Feature: never schema 4.
  assert.throws(() => risks.setFeatureEpic(risks.empty(), 300, tom, at(2)), /no Create Feature/)
  assert.throws(() => risks.parse(JSON.stringify({ schema: 4, kind: 'project-risks', featureEpic: { id: 300, changedAt: at(2), changedBy: tom }, risks: [] })), /another schema/)
})

test('RFE-08, RCF-20: schema 4 with dropdown values that carry Examples — read strictly, written as read, merged with a link saved meanwhile (TC-RFE-02)', () => {
  // v18: Create Feature (schema 4) and Examples (an optional member of a value in the setup) in one file.
  const vk = (n) => `v-${String(n).padStart(12, '0')}`
  const titled = (values) => ({ fields: builtInFieldSetup(improvements.spec).fields.map((field) => field.key === 'title' ? { ...field, type: 'adaptive', values } : field) })
  const values = [{ key: vk(1), label: 'Earlier checklists', examples: 'Checklists in week one, a shared template' }, { key: vk(2), label: 'Fewer handovers' }]
  const base = improvements.serialize(improvements.setFields(improvements.parse(impFile([improvement(1), improvement(2)])), titled(values), tom, at(2)).file)
  assert.equal(JSON.parse(base).schema, 2, 'examples alone keep the schema of the setup')
  const linked = improvements.linkFeature(improvements.setFeatureEpic(improvements.parse(base), 300, tom, at(3)), iid(1), 1001, tom, at(3))
  const text = improvements.serialize(linked)
  const json = JSON.parse(text)
  assert.equal(json.schema, 4)
  assert.deepEqual(Object.keys(json), ['schema', 'kind', 'setup', 'featureEpic', 'improvements'])
  assert.deepEqual(json.setup.fields.find((field) => field.key === 'title').values, values, 'the examples kept, a value without them written { key, label }')
  assert.equal(improvements.serialize(improvements.parse(text)), text, 'read back and written the same')
  const planted = JSON.parse(text)
  planted.setup.fields.find((field) => field.key === 'title').values[0].examples = 'ask tia.member@example.com'
  assert.throws(() => improvements.parse(JSON.stringify(planted)), /examples of the value/)
  // Mine linked a Feature; theirs changed the examples meanwhile: both kept, whichever saved later.
  const mine = improvements.serialize(improvements.linkFeature(improvements.parse(base), iid(2), 1002, tom, at(4)))
  const theirs = improvements.serialize(improvements.setFields(improvements.parse(base), titled([{ ...values[0], examples: 'Checklists in week one' }, values[1]]), tia, at(5)).file)
  for (const [a, b, later] of [[mine, theirs, false], [theirs, mine, true]]) {
    const merged = improvements.parse(improvements.mergeText(base, a, b, later))
    assert.equal(improvements.live(merged).find((item) => item.id === iid(2)).feature?.id, 1002)
    assert.equal(improvements.setupOf(merged).fields.find((field) => field.key === 'title').values[0].examples, 'Checklists in week one')
    assert.equal(JSON.parse(improvements.serialize(merged)).schema, 4)
  }
})

test('RFE-05: the strict read of the Epic and the created Feature — anything else makes the file unusable with the reason (TC-RFE-02)', () => {
  const epic = { id: 300, changedAt: at(2), changedBy: tom }
  const bad = (extra, list = [improvement(1)]) => () => improvements.parse(impFile(list, { schema: 4, ...extra }))
  assert.doesNotThrow(bad({ featureEpic: epic }))
  assert.throws(bad({}), /schema 4 without an Epic or a created Feature/)
  assert.throws(bad({ featureEpic: { ...epic, id: '300' } }), /not \{ id, changedAt, changedBy \}/)
  assert.throws(bad({ featureEpic: { ...epic, id: 0 } }), /not \{ id, changedAt, changedBy \}/)
  assert.throws(bad({ featureEpic: { ...epic, extra: 1 } }), /not \{ id, changedAt, changedBy \}/)
  assert.throws(bad({ featureEpic: { ...epic, changedBy: 'tom.owner@example.com' } }), /who set it and when/)
  for (const feature of [{ id: 1.5, at: at(3), by: tom }, { id: 7, at: 'today', by: tom }, { id: 7, at: at(3), by: 'tom.owner@example.com' }, { id: 7, at: at(3), by: tom, pat: 'x' }, 7])
    assert.throws(bad({}, [improvement(1, { feature })]), /created Feature that is not usable/, JSON.stringify(feature))
  assert.throws(() => improvements.parse(impFile([improvement(1, { feature: { id: 7, at: at(3), by: tom } })])), /holds a field the file does not have/, 'a schema-1 file never holds a Feature')
  // The version before this change reads schema 1, 2 and 3 only: a file with an Epic is "another schema" there (RFE-08).
  assert.throws(() => improvements.parse(impFile([], { schema: 5 })), /this app reads schema 1, 2, 3 and 4/)
  // AI initiatives the same.
  assert.equal(JSON.parse(initiatives.serialize(initiatives.linkFeature(initiatives.parse(JSON.stringify({ schema: 1, kind: 'ai-initiatives', initiatives: [initiative(1)] })), aid(1), 55, tom, at(3)))).initiatives[0].feature.id, 55)
})

test('RFE-05: two saves meanwhile — a created Feature is never lost, the Epic merges as one entry (TC-RFE-03)', () => {
  const base = impFile([improvement(1), improvement(2)])
  // Mine linked a Feature to entry 1 (earlier); theirs changed the same entry's title later: the later save wins the entry, the link stays.
  const mine = improvements.serialize(improvements.linkFeature(improvements.parse(base), iid(1), 1001, tom, at(3)))
  const theirs = improvements.serialize(improvements.change(improvements.parse(base), iid(1), { title: 'Renamed', description: '', features: [] }, tia, at(4)))
  for (const [a, b, later] of [[mine, theirs, false], [theirs, mine, true]]) {
    const merged = improvements.parse(improvements.mergeText(base, a, b, later))
    const entry = improvements.live(merged).find((item) => item.id === iid(1))
    assert.equal(entry.title, 'Renamed')
    assert.equal(entry.feature?.id, 1001)
  }
  // A removal meanwhile still wins (the Feature stays in Azure DevOps).
  const removed = improvements.serialize(improvements.remove(improvements.parse(base), iid(1), tia, at(4)))
  assert.equal(improvements.live(improvements.parse(improvements.mergeText(base, mine, removed, false))).some((item) => item.id === iid(1)), false)
  // The Epic: the side that changed it; the later save's where both did.
  const epicA = improvements.serialize(improvements.setFeatureEpic(improvements.parse(base), 300, tom, at(3)))
  const epicB = improvements.serialize(improvements.setFeatureEpic(improvements.parse(base), 301, tia, at(4)))
  assert.equal(improvements.featureEpicOf(improvements.parse(improvements.mergeText(base, epicA, theirs, false))).id, 300)
  assert.equal(improvements.featureEpicOf(improvements.parse(improvements.mergeText(base, epicA, epicB, true))).id, 300)
  assert.equal(improvements.featureEpicOf(improvements.parse(improvements.mergeText(base, epicA, epicB, false))).id, 301)
})

test('RFE-06: the progress of the created Feature — its User Stories finished of those not Removed (TC-RFE-04)', () => {
  const story = (state, parentId = 1001, workItemType = 'User Story') => ({ workItemType, state, parentId })
  assert.deepEqual(storyProgress([story('Closed'), story('Done'), story('Active'), story('New'), story('Resolved'), story('Removed'), story('Closed', 2002), story('Closed', 1001, 'Task')], 1001), { closed: 3, total: 5, text: '3 of 5 closed' })
  assert.deepEqual(storyProgress([], 1001), { closed: 0, total: 0, text: 'No User Stories' })
})

test('RFE-07: the close offer — once the Feature is finished: Close for an improvement, Stopped (by its label) for an AI initiative; never while not finished or already ended (TC-RFE-05)', () => {
  const impSetup = builtInFieldSetup(improvements.spec), aiSetup = builtInFieldSetup(initiatives.spec)
  assert.equal(closeOffer(improvements.spec, improvement(1), 'Active', impSetup), null)
  assert.equal(closeOffer(improvements.spec, improvement(1), undefined, impSetup), null)
  assert.equal(closeOffer(improvements.spec, improvement(1), 'Removed', impSetup), null)
  assert.deepEqual(closeOffer(improvements.spec, improvement(1), 'Done', impSetup), { button: 'Close…', title: 'Close “Improvement 1”?', text: 'Close this improvement for everyone', action: 'Close improvement' })
  assert.equal(closeOffer(improvements.spec, improvement(1, { status: 'closed' }), 'Closed', impSetup), null)
  assert.deepEqual(closeOffer(initiatives.spec, initiative(1), 'Closed', aiSetup), { button: 'Set to Stopped…', title: 'Set “Initiative 1” to Stopped?', text: 'Set this AI initiative to Stopped for everyone', action: 'Set to Stopped' })
  assert.equal(closeOffer(initiatives.spec, initiative(1, { status: 'stopped' }), 'Closed', aiSetup), null)
  const renamed = { fields: aiSetup.fields.map((field) => field.key === 'status' ? { ...field, values: field.values.map((value) => value.key === 'stopped' ? { ...value, label: 'Retired' } : value) } : field) }
  assert.equal(closeOffer(initiatives.spec, initiative(1), 'Done', renamed).action, 'Set to Retired')
  // The confirmed offer: an improvement closed with who and when; an AI initiative set to Stopped with who changed it.
  const imp = improvements.parse(impFile([improvement(1)]))
  assert.deepEqual((({ status, closedAt, closedBy }) => ({ status, closedAt, closedBy }))(improvements.live(improvements.endFromFeature(imp, iid(1), tom, at(5)))[0]), { status: 'closed', closedAt: at(5), closedBy: tom })
  const ai = initiatives.parse(JSON.stringify({ schema: 1, kind: 'ai-initiatives', initiatives: [initiative(1)] }))
  assert.deepEqual((({ status, changedAt, changedBy }) => ({ status, changedAt, changedBy }))(initiatives.live(initiatives.endFromFeature(ai, aid(1), tom, at(5)))[0]), { status: 'stopped', changedAt: at(5), changedBy: tom })
})

test('RFE-01, RFE-02: why Create Feature is disabled — the right first, then the file, the sample, the connection, the Epic (with where to set it) (TC-RFE-06)', () => {
  const base = { rightReason: '', fileReason: '', isSample: false, connected: true, epicId: 300, kind: 'improvements' }
  assert.equal(createBlocked(base), '')
  assert.equal(createBlocked({ ...base, rightReason: 'No right', fileReason: 'x', epicId: null }), 'No right')
  assert.equal(createBlocked({ ...base, fileReason: 'File', epicId: null }), 'File')
  assert.match(createBlocked({ ...base, isSample: true }), /Synthetic sample data/)
  assert.match(createBlocked({ ...base, connected: false }), /Connect the Time Writing connection with a PAT/)
  assert.equal(createBlocked({ ...base, epicId: null }), 'No Epic for created Features is set for improvements: set it with ⚙ or in Admin → Pages & reports → Risks, improvements, AI initiatives → Improvements.')
  assert.match(createBlocked({ ...base, epicId: null, kind: 'initiatives' }), /for AI initiatives: .*→ AI initiatives\.$/)
  // RFE-04: Assigned To starts with the entry's person when the board knows them, else nobody.
  const setup = { fields: [...builtInFieldSetup(improvements.spec).fields, { key: 'f-owner', label: 'Owner', type: 'person', mode: 'optional' }] }
  const people = [{ name: 'Rita Gomez', email: 'rita.gomez@example.com' }]
  assert.equal(assigneeOf({ values: { 'f-owner': 'rita gomez' } }, setup, people), 'Rita Gomez')
  assert.equal(assigneeOf({ values: { 'f-owner': 'Nobody Known' } }, setup, people), '')
  assert.equal(assigneeOf({}, builtInFieldSetup(improvements.spec), people), '')
  // RFE-08: the write path is the app's own (validated, read back, dev.azure.com only); the code is in the lazy chunk.
  const dialogs = readFileSync(new URL('../src/components/RecordFeatureDialogs.tsx', import.meta.url), 'utf8')
  assert.match(dialogs, /createAzureFeature\(config, pat, plan\.feature\)/)
  assert.match(dialogs, /createUserStory\(config, pat, \{ \.\.\.story, parentId: feature\.id \}\)/)
  assert.ok(dialogs.indexOf('kind.linkFeature') < dialogs.indexOf('createUserStory(config'), 'the link is saved before the User Stories, so a retry never creates the Feature again')
  const app = appShellSource()
  assert.doesNotMatch(app, /RecordFeature/, 'nothing of it in the main script')
})

test('RFE-01: Create Feature… only on an open entry without a Feature — not on a closed improvement or a Stopped AI initiative (any label) until it is reopened (TC-RFE-06)', () => {
  const offered = (kind, entry, manage = true) => offersCreateFeature({ manage, hasFeature: Boolean(entry.feature), ended: kind.isEnded(entry) })
  assert.equal(offered(improvements, improvement(1)), true)
  assert.equal(offered(improvements, improvement(1), false), false, 'only for the holders of the manage permission')
  assert.equal(offered(improvements, improvement(1, { feature: { id: 1001, at: at(2), by: tom } })), false, 'one Feature per entry')
  assert.equal(offered(improvements, improvement(1, { status: 'closed', closedAt: at(3), closedBy: tom })), false, 'a closed improvement: reopen it first')
  assert.equal(offered(improvements, improvement(1, { status: 'open' })), true, 'reopened: offered again')
  assert.equal(offered(initiatives, initiative(2)), true)
  assert.equal(offered(initiatives, initiative(2, { status: 'stopped' })), false, 'a Stopped AI initiative (the key, whatever its label)')
  assert.equal(offered(initiatives, initiative(2, { status: 'in-use' })), true)
  const page = readFileSync(new URL('../src/components/RecordFeatures.tsx', import.meta.url), 'utf8')
  assert.match(page, /offersCreateFeature\(\{ manage, hasFeature: Boolean\(entry\.feature\), ended: kind\.isEnded\(entry\) \}\)/, 'the row action asks offersCreateFeature with the kind\'s end')
})
