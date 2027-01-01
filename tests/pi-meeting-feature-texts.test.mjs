import test from 'node:test'
import assert from 'node:assert/strict'
import { mapAzureWorkItem } from '../src/azureRead.ts'
import { builtInFields, builtInFormSetup } from '../src/piReviewSetup.ts'
import { featureTexts, meetingFeatures, maxFeatureText } from '../src/piMeeting.ts'
import { buildMeetingPptx, builtInDeckTemplate, checkDeckTemplate, deckPlaceholders, expectedStatusAtPiClosure, featureValues, fieldKey, fillSlideXml } from '../src/piMeetingPptx.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { buildMeetingHtml } from '../src/piMeeting.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { unzip, zipBytes } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: [] })

// PIR-196, PIR-197 (TC-PIR-265…TC-PIR-268, TC-PIR-270, TC-PIR-271): more placeholders for the team template's Feature slide — the Feature's
// Description and Definition of Done from Azure DevOps (plain text, never HTML), and any field of the PI Review form by
// its label or id. Synthetic data only.
const decoder = new TextDecoder(), encoder = new TextEncoder()
const config = { organization: 'example-org', project: 'Quality Project', team: 'Team A' }
const richDescription = '<div>Feature DoD: <b>IQ</b> and OQ signed</div><div>Upgrade the <i>lab</i> rig &amp; its drivers</div><div>Second line<br>third line</div><script>alert(1)</script><div>&lt;img src=x onerror=alert(2)&gt;</div>'
const start = '2026-09-01'
const item = (id, fields = {}) => ({ key: `example/project/${id}`, id, organization: 'example', project: 'project', title: `Feature ${id}`, workItemType: 'Feature', state: 'Active', assignedTo: 'Rita Gomez', areaPath: 'Quality', iterationPath: 'Quality\\PI 26.4', parentId: 100, ...fields })
const tools = { ...item(100), title: 'Tools', workItemType: 'Epic' }
const review = (extra = '') => `Feature Review for PI 26.4\nLearnings of PI 26.4:\n- calibrate first\nStruggles of PI 26.4:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1 : Yes\nAdvise to discuss the Feature during the Review meeting : Discuss during Meeting${extra}`
const done = (text) => ({ state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', text }], capped: false, readAt: '2026-11-26T10:00:00Z' })
// A form with fields of the team's own (PIR-197 changed 1 Dec 2026: the two labels below are ordinary fields now —
// {ReasonForNotCompletingFeature} and {ExpectedStatusAtPIClosure} are worked out from the data, not from them).
const reasonFieldLabel = 'Reason for not completing the Feature', expectedFieldLabel = 'Expected status at PI closure'
const added = { ...builtInFormSetup(), fields: [...builtInFields(), { id: 'f-1', label: reasonFieldLabel, heading: reasonFieldLabel, type: 'longtext', options: [], required: false, defaultValue: '', help: '' }, { id: 'f-2', label: expectedFieldLabel, heading: expectedFieldLabel, type: 'dropdown', options: ['Done', 'Partly done', 'Not started'], required: false, defaultValue: '', help: '' }, { id: 'f-3', label: 'Customer impact', heading: 'Customer impact', type: 'longtext', options: [], required: false, defaultValue: '', help: '' }] }
const extra = `\n${reasonFieldLabel}:\n- supplier parts late\n${expectedFieldLabel} : Partly done\nCustomer impact:\n- two sites wait`
function meetingOf(setup, text, fields = { description: richDescription }) {
  const features = meetingFeatures([{ item: item(301, fields), epic: tools }], () => done(text), setup, start, 'PI 26.4')
  return { pi: 'PI 26.4', builtAt: '30 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features, settings: shownSettings() }
}
// The synthetic template with the new placeholders on its Feature slide (slide 3), each a paragraph of its own.
async function templateWith(...names) {
  const files = await unzip(syntheticDeckTemplate({ unknown: false }))
  const path = 'ppt/slides/slide3.xml'
  const paragraphs = names.map((name) => `<a:p><a:r><a:rPr lang="en-US" sz="1400"/><a:t>{${name}}</a:t></a:r></a:p>`).join('')
  files.set(path, encoder.encode(decoder.decode(files.get(path)).replace(/(\{ReviewedBy\}[^<]*<\/a:t><\/a:r><\/a:p>)/, `$1${paragraphs}`)))
  return zipBytes([...files])
}

test('PIR-196: the Description and the Definition of Done as plain text — HTML removed, entities decoded, line breaks kept; the DoD from Acceptance Criteria, else from “Feature DoD:” (TC-PIR-265)', () => {
  // The Acceptance Criteria field comes with every work item (the batch read returns every field), kept on a Feature when filled.
  assert.equal(mapAzureWorkItem({ id: 1, fields: { 'System.WorkItemType': 'Feature', 'System.Description': '<p>x</p>', 'Microsoft.VSTS.Common.AcceptanceCriteria': '<ul><li>Signed</li></ul>' } }, config).acceptanceCriteria, '<ul><li>Signed</li></ul>')
  assert.ok(!('acceptanceCriteria' in mapAzureWorkItem({ id: 2, fields: { 'System.WorkItemType': 'User Story', 'Microsoft.VSTS.Common.AcceptanceCriteria': '<p>Story criteria</p>' } }, config)), 'a Feature only: User Stories keep theirs in Azure DevOps')
  assert.ok(!('acceptanceCriteria' in mapAzureWorkItem({ id: 1, fields: { 'System.WorkItemType': 'Feature', 'Microsoft.VSTS.Common.AcceptanceCriteria': '  ' } }, config)))
  // The DoD where this app writes it: the first paragraph of the Description (BKL-51), left out of the Description.
  assert.deepEqual(featureTexts({ description: richDescription }), { description: 'Upgrade the lab rig & its drivers\nSecond line\nthird line\n<img src=x onerror=alert(2)>', dod: 'IQ and OQ signed' })
  // The Acceptance Criteria field when filled: the whole Description stays the Description.
  assert.deepEqual(featureTexts({ description: '<p>Feature DoD: old</p><p>Rest</p>', acceptanceCriteria: '<ol><li>Signed</li><li>Filed</li></ol>' }), { description: 'Feature DoD: old\nRest', dod: 'Signed\nFiled' })
  assert.deepEqual(featureTexts({}), { description: '', dod: '' })
  const long = featureTexts({ description: `<p>${'a'.repeat(maxFeatureText + 50)}</p>` }).description
  assert.equal(long.length, maxFeatureText)
  assert.ok(long.endsWith('…'))
})

test('PIR-196: {FeatureDescription} and {DefinitionOfDone} are filled as escaped text — no markup of the Description reaches the .pptx or the HTML deck (TC-PIR-266)', async () => {
  const meeting = meetingOf(builtInFormSetup(), review())
  const values = featureValues(meeting, meeting.features[0])
  assert.equal(values.FeatureDescription, 'Upgrade the lab rig & its drivers\nSecond line\nthird line\n<img src=x onerror=alert(2)>')
  assert.equal(values.DefinitionOfDone, 'IQ and OQ signed')
  // In a slide's XML: one paragraph per line, every character escaped.
  const slide = '<p:sld><p:cSld><p:spTree><p:sp><p:spPr/><p:txBody><a:p><a:r><a:rPr/><a:t>{FeatureDescription}</a:t></a:r></a:p><a:p><a:r><a:rPr/><a:t>DoD: {DefinitionOfDone}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>'
  const filled = fillSlideXml(slide, values)
  assert.deepEqual([...filled.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((match) => match[1]), ['Upgrade the lab rig &amp; its drivers', 'Second line', 'third line', '&lt;img src=x onerror=alert(2)&gt;', 'DoD: IQ and OQ signed'])
  assert.doesNotMatch(filled, /<img|<script/)
  // The .pptx and the HTML deck drawn from the template: the text is there, escaped, and no tag of the Description.
  const template = await templateWith('FeatureDescription', 'DefinitionOfDone')
  const deck = await buildMeetingPptx(meeting, template, new Date('2026-11-30T10:00:00Z'))
  const files = await unzip(deck.bytes)
  const xml = [...files].filter(([path]) => /^ppt\/slides\/slide\d+\.xml$/.test(path)).map(([, bytes]) => decoder.decode(bytes)).join('')
  assert.match(xml, /<a:t>Upgrade the lab rig &amp; its drivers<\/a:t>/)
  assert.match(xml, /<a:t>IQ and OQ signed<\/a:t>/)
  assert.doesNotMatch(xml, /\{FeatureDescription\}|\{DefinitionOfDone\}|<script|<img/)
  const drawn = await meetingLook(meeting, template)
  const html = await buildMeetingHtml(meeting, drawn.look)
  assert.match(html, /Upgrade the lab rig &amp; its drivers/)
  assert.match(html, /&lt;img src=x onerror=alert\(2\)&gt;/)
  assert.doesNotMatch(html, /<img src=x|alert\(1\)/)
})

test('PIR-197: {Field:Name} — any field of the review form by its label or id, letter case ignored; {ReasonForNotCompletingFeature} and {ExpectedStatusAtPIClosure} never come from a form field (TC-PIR-267)', () => {
  const plain = meetingOf(builtInFormSetup(), review())
  const none = featureValues(plain, plain.features[0])
  // Changed 1 Dec 2026: worked out from the data — Move to next PI = Yes without a reason, the Feature open: Not completed.
  assert.deepEqual([none.ReasonForNotCompletingFeature, none.ExpectedStatusAtPIClosure], ['', 'Not completed'])
  // Every built-in field by its label and id: the answers as the slide shows them.
  assert.equal(none[`Field:${fieldKey('Learnings')}`], 'calibrate first')
  assert.equal(none[`Field:${fieldKey('move')}`], 'Yes · to PI 27.1')
  assert.equal(none[`Field:${fieldKey('Advise to discuss the Feature during the Review meeting?')}`], 'Discuss during Meeting')
  // A form with fields of these labels: they are {Field:…} only — the two placeholders do not read them.
  const meeting = meetingOf(added, review(extra))
  const values = featureValues(meeting, meeting.features[0])
  assert.deepEqual([values.ReasonForNotCompletingFeature, values.ExpectedStatusAtPIClosure], ['', 'Not completed'])
  // In a slide: {Field:…} by label (any letter case, a final "?" ignored) or by id; an unknown name is empty.
  const slide = (text) => `<p:sld><p:cSld><p:spTree><p:sp><p:spPr/><p:txBody><a:p><a:r><a:rPr/><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`
  const texts = (xml) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((match) => match[1])
  assert.deepEqual(texts(fillSlideXml(slide('Impact: {Field:customer IMPACT} · {field:f-3} · {FIELD:Expected status at PI closure?} · [{Field:Nope}]'), values)), ['Impact: two sites wait · two sites wait · Partly done · []'])
  assert.deepEqual(texts(fillSlideXml(slide('{Field:Reason for not completing the Feature}'), values)), ['supplier parts late'])
  // PIR-195: a hidden part stays hidden by {Field:…} too.
  const learningsOnly = meetingOf(builtInFormSetup(), review().replace('Discuss during Meeting', 'Discuss Learnings in Review Meeting'))
  const shown = featureValues(learningsOnly, learningsOnly.features[0])
  assert.deepEqual([shown['Field:learnings'], shown['Field:struggles']], ['calibrate first', ''])
})

test('PIR-197 (changed 1 Dec 2026): {ExpectedStatusAtPIClosure} — Done, On Hold, Not completed or empty — and {ReasonForNotCompletingFeature} the move reason of this PI’s review, each from the slide’s own Feature (TC-PIR-270)', () => {
  const rows = [
    { item: item(1, { state: 'Ready for review', description: '<p>Feature DoD: Sign &amp; seal.</p><p>Verify &lt;tool&gt; with user@example.com.</p>' }), movedTo: 'Quality\\PI 27.1' },
    { item: item(2, { state: 'Active', description: 'Scope only.' }) },
    { item: item(3, { state: 'New', tags: 'work; ON HOLD ;priority' }) },
    { item: item(4, { state: '' }) },
    { item: item(5, { state: 'Closed', tags: 'On Hold' }), movedTo: 'PI 27.1' },
    { item: item(6, { state: 'Active', title: 'Frozen [On-Hold] until review' }), movedTo: 'PI 27.1' },
    { item: item(7, { state: 'Active', title: 'On-Hold discussion', tags: 'Previously On Hold;On Hold candidate' }) },
    { item: item(8, { state: 'Active' }) },
    { item: item(9, { state: 'Removed' }), movedTo: 'PI 27.1' },
  ]
  const move = (id) => id === 8 ? 'Yes — Approval & handover pending' : id === 2 ? 'Yes' : 'No'
  // Each Feature: a review for PI 26.4, and a later one for PI 27.1 whose reason must never be used.
  const discussion = (key) => { const id = Number(key.split('/').pop()); return { state: 'done', capped: false, readAt: '2026-11-26T10:00:00Z', comments: [
    { id: 10, author: 'Rita Gomez', date: '2026-11-19T09:00:00Z', text: `Feature Review for PI 26.4\nLearnings of PI 26.4:\n- keep samples\nWhether the feature needs to be shifted to PI 27.1 : ${move(id)}` },
    { id: 11, author: 'Ken Ito', date: '2026-11-21T09:00:00Z', text: 'Feature Review for PI 27.1\nWhether the feature needs to be shifted to PI 27.2 : Yes — Wrong PI reason' },
  ] } }
  const features = meetingFeatures(rows.map((row) => ({ ...row, epic: tools })), (key) => discussion(key), builtInFormSetup(), start, 'PI 26.4')
  const meeting = { pi: 'PI 26.4', builtAt: '1 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features, settings: shownSettings() }
  const values = features.map((feature) => featureValues(meeting, feature))
  assert.deepEqual(values.map((row) => row.ExpectedStatusAtPIClosure), ['Not completed', 'Not completed', 'On Hold', '', 'Done', 'On Hold', '', 'Not completed', ''])
  assert.deepEqual(values.map((row) => row.ReasonForNotCompletingFeature), ['', '', '', '', '', '', '', 'Approval & handover pending', ''])
  // The Feature's own Description and DoD (PIR-196 unchanged), the e-mail address taken out.
  assert.deepEqual([values[0].FeatureDescription, values[0].DefinitionOfDone], ['Verify <tool> with [email].', 'Sign & seal.'])
  assert.deepEqual([values[1].FeatureDescription, values[1].DefinitionOfDone], ['Scope only.', ''])
  assert.match(values[0].State, /27\.1/, '{State} still names the move')
  // Without a review: empty reason; an open Feature moved in Azure DevOps is still Not completed.
  assert.equal(expectedStatusAtPiClosure({ state: 'Active', title: 'x', movedTo: 'PI 27.1' }), 'Not completed')
  assert.equal(expectedStatusAtPiClosure({ state: 'Done', title: 'x', movedTo: 'PI 27.1' }), 'Done')
  assert.equal(expectedStatusAtPiClosure({ state: 'Resolved', title: 'x' }), 'Done', 'every finished state (M06-026)')
  for (const name of ['FeatureDescription', 'DefinitionOfDone', 'ExpectedStatusAtPIClosure', 'ReasonForNotCompletingFeature']) assert.equal(deckPlaceholders.find((entry) => entry.name === name)?.layout, 'Feature')
})

test('PIR-196: the built-in Feature slide draws the Feature description and Definition of Done boxes only when a Feature has them (TC-PIR-271)', async () => {
  const slideText = async (bytes) => decoder.decode((await unzip(bytes)).get('ppt/slides/slide3.xml'))
  const both = await slideText(builtInDeckTemplate({ present: new Set(['FeatureDescription', 'DefinitionOfDone']) }))
  assert.match(both, /Feature description[\s\S]*\{FeatureDescription\}[\s\S]*Definition of Done[\s\S]*\{DefinitionOfDone\}/)
  const neither = await slideText(builtInDeckTemplate({ present: new Set() }))
  assert.doesNotMatch(neither, /FeatureDescription|DefinitionOfDone/)
  // The deck from the built-in layout: the boxes filled for a Feature with a Description, none left as written.
  const meeting = meetingOf(builtInFormSetup(), review())
  const deck = await buildMeetingPptx(meeting, null, new Date('2026-12-01T10:00:00Z'))
  const xml = [...(await unzip(deck.bytes))].filter(([path]) => /^ppt\/slides\/slide\d+\.xml$/.test(path)).map(([, bytes]) => decoder.decode(bytes)).join('')
  assert.match(xml, /<a:t>Definition of Done<\/a:t>[\s\S]*<a:t>IQ and OQ signed<\/a:t>/)
  assert.doesNotMatch(xml, /\{FeatureDescription\}|\{DefinitionOfDone\}/)
  const without = meetingOf(builtInFormSetup(), review(), {})
  const plainXml = [...(await unzip((await buildMeetingPptx(without, null, new Date('2026-12-01T10:00:00Z'))).bytes))].filter(([path]) => /^ppt\/slides\/slide\d+\.xml$/.test(path)).map(([, bytes]) => decoder.decode(bytes)).join('')
  assert.doesNotMatch(plainXml, /Feature description|Definition of Done/)
})

test('PIR-196, PIR-197: the placeholders are in the one list (the setup’s table, the upload check); a {Field:Name} the form does not have is named in the upload warning (TC-PIR-268)', async () => {
  const names = deckPlaceholders.map((entry) => entry.name)
  for (const name of ['ReviewedOffline', 'FeatureDescription', 'DefinitionOfDone', 'ReasonForNotCompletingFeature', 'ExpectedStatusAtPIClosure', 'Field:Name']) assert.ok(names.includes(name), name)
  assert.equal(new Set(names).size, names.length, 'each named once')
  const template = await templateWith('FeatureDescription', 'DefinitionOfDone', 'ReasonForNotCompletingFeature', 'Field:Customer impact', 'Field:Nope')
  const known = await checkDeckTemplate(template, 'team.pptx', added.fields)
  assert.deepEqual(known.unknown, ['Field:Nope'])
  assert.match(known.warnings[0], /^Unknown placeholders, left as written: \{Field:Nope\}\.$/)
  // PIR-190: the Template check of the Feature slide names them as recognised, the unknown field as unknown.
  const feature = known.report.find((row) => row.role === 'Feature')
  for (const name of ['FeatureDescription', 'DefinitionOfDone', 'ReasonForNotCompletingFeature', 'Field:Customer impact']) assert.ok(feature.known.includes(name), name)
  assert.deepEqual(feature.unknown, ['Field:Nope'])
  // Without the form's fields every {Field:…} is accepted (the names are checked where the form is known).
  assert.deepEqual((await checkDeckTemplate(template, 'team.pptx')).unknown, [])
})
