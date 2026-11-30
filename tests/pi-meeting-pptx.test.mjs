import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingPptx, builtInDeckTemplate, checkDeckTemplate, chartNote, deckPlaceholders, deckPlan, featureValues, fillSlideXml, maxDeckTemplateBytes, meetingTemplateFile, parseHtml, textOf } from '../src/piMeetingPptx.ts'
import { mapAzureWorkItem } from '../src/azureRead.ts'
import { meetingFeatures } from '../src/piMeeting.ts'
import { scrumMastersForMeeting } from '../src/piMeetingData.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { maxTemplateBytes } from '../src/pptxTemplate.ts'
import { unzip, zip } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'

// PIR-110…PIR-118 (TC-PIR-115…TC-PIR-120): the PI Review Meeting as a PowerPoint deck in the team's template. Synthetic
// data only: a quality organisation "Example Quality Org", Features of two synthetic Epics, generated templates.
const decoder = new TextDecoder()
const review = (move, mode = 'Offline Review', extra = {}) => ({ author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first\nKeep spares', struggles: 'Vendor late', move, moveValue: move, movePi: '', mode, reviewMode: mode, remarks: '', fields: [], text: '', ...extra })
const features = [
  { id: 201, title: 'Lab rig upgrade', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review: review('No', 'Discuss during Meeting'), team: [{ name: 'Rita Gomez', hours: 40, owner: true }, { name: 'Ken Ito', hours: 12 }], storyReviews: [{ storyId: 301, storyTitle: 'Rig drivers', author: 'Ken Ito', date: '21 Nov 2026', from: 'Headings', learnings: 'Driver docs help', struggles: 'Firmware late', remarks: '' }] },
  { id: 202, title: 'Fixture library', epic: 'Tools', epicId: 100, assignedTo: 'Ken Ito', state: 'Active', status: 'reviewed', review: review('Yes') },
  { id: 203, title: 'Audit plan', epic: 'Audits', epicId: 110, assignedTo: 'Ana Silva', state: 'Active', status: 'reviewed', review: review('No') },
  { id: 211, title: 'Audit pack', epic: 'Audits', epicId: 110, assignedTo: 'Ken Ito', state: 'Active', status: 'none' },
]
const page = { orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', qms: 'QMS-0042', author: '{builtBy}', dept: 'Quality Engineering' }
const groups = { teams: [{ name: 'Tools team', short: 'TT', epics: [100] }] }
const meetingOf = (settings = {}, extra = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features, settings: { ...defaultMeetingSettings(), ...page, ...settings }, ...extra })
const filesOf = async (bytes) => { const files = await unzip(bytes); return { files, text: (path) => decoder.decode(files.get(path)) } }
const texts = (xml) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((match) => match[1])
const slideCount = (presentation) => [...presentation.matchAll(/<p:sldId /g)].length

test('PIR-110: an uploaded template is checked as untrusted input — .pptx only, size cap, zip bomb, unsafe names, DOCTYPE, macros, three slides, no unrepeatable parts (TC-PIR-115)', async () => {
  assert.equal(meetingTemplateFile, 'pi-meeting-template.pptx')
  assert.equal(maxDeckTemplateBytes, maxTemplateBytes, 'the size cap of the Monthly pack template')
  const good = await checkDeckTemplate(syntheticDeckTemplate(), 'Team template.pptx')
  assert.deepEqual(good.problems, [])
  assert.deepEqual(good.unknown, ['Mystery'])
  assert.match(good.warnings[0], /^Unknown placeholders, left as written: \{Mystery\}\.$/)
  assert.deepEqual((await checkDeckTemplate(syntheticDeckTemplate({ unknown: false }), 'x.pptx')).warnings, [], 'no warning without unknown placeholders')
  assert.match((await checkDeckTemplate(syntheticDeckTemplate(), 'Team template.pptm')).problems[0], /macro-enabled file \(\.pptm\) is refused/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate(), 'notes.docx')).problems[0], /Choose a PowerPoint Presentation \(\.pptx\)/)
  assert.match((await checkDeckTemplate(new TextEncoder().encode('not a zip'), 'x.pptx')).problems[0], /not a PowerPoint/)
  assert.match((await checkDeckTemplate(new Uint8Array(maxDeckTemplateBytes + 1), 'x.pptx')).problems[0], /larger than 10 MB/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ macro: true }), 'x.pptx')).problems.join(' '), /macros or ActiveX/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ unsafe: true }), 'x.pptx')).problems.join(' '), /unsafe name/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ doctype: true }), 'x.pptx')).problems.join(' '), /DOCTYPE or ENTITY/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ slides: 2 }), 'x.pptx')).problems.join(' '), /has 2 slides: it needs three — slide 1 the Title, slide 2 the Group divider, slide 3 the Feature slide/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ chart: true }), 'x.pptx')).problems.join(' '), /The Feature slide \(slide 3\) holds a chart/)
  // A zip bomb: one entry that unpacks beyond 100 MB is refused by the zip reader's cap.
  const bomb = await (async () => { const big = new Uint8Array(101 * 1024 * 1024); const stream = new Blob([big]).stream().pipeThrough(new CompressionStream('deflate-raw')); const packed = new Uint8Array(await new Response(stream).arrayBuffer()); const plain = zip([['ppt/presentation.xml', '<p/>']]); return { packed, plain } })()
  const name = new TextEncoder().encode('ppt/big.bin'), local = new Uint8Array(30 + name.length), view = new DataView(local.buffer)
  view.setUint32(0, 0x04034b50, true); view.setUint16(8, 8, true); view.setUint32(18, bomb.packed.length, true); view.setUint32(22, 101 * 1024 * 1024, true); view.setUint16(26, name.length, true); local.set(name, 30)
  const central = new Uint8Array(46 + name.length), cview = new DataView(central.buffer)
  cview.setUint32(0, 0x02014b50, true); cview.setUint16(10, 8, true); cview.setUint32(20, bomb.packed.length, true); cview.setUint32(24, 101 * 1024 * 1024, true); cview.setUint16(28, name.length, true); cview.setUint32(42, 0, true); central.set(name, 46)
  const end = new Uint8Array(22), eview = new DataView(end.buffer)
  eview.setUint32(0, 0x06054b50, true); eview.setUint16(8, 1, true); eview.setUint16(10, 1, true); eview.setUint32(12, central.length, true); eview.setUint32(16, local.length + bomb.packed.length, true)
  const file = new Uint8Array([...local, ...bomb.packed, ...central, ...end])
  assert.ok(file.length < maxDeckTemplateBytes, 'small on disk')
  assert.match((await checkDeckTemplate(file, 'bomb.pptx')).problems[0], /unpacks to more than 100 MB/)
  // The built-in template passes its own checks.
  assert.deepEqual(await checkDeckTemplate(builtInDeckTemplate(), 'built-in.pptx'), { problems: [], warnings: [], unknown: [] })
})

test('PIR-111: the placeholders are one list, each named once, shown in the setup; a value is written as escaped XML text, a split placeholder is found, an unknown one stays (TC-PIR-116)', async () => {
  const names = deckPlaceholders.map((entry) => entry.name)
  assert.equal(new Set(names).size, names.length, 'each once')
  for (const name of ['OrgName', 'ScrumMaster', 'PI', 'PITitle', 'QMS', 'Author', 'Dept', 'Date', 'SlideNo', 'SlideCount', 'GroupName', 'GroupShort', 'InThePI', 'Created', 'Closed', 'CarriedForward', 'FeatureId', 'FeatureTitle', 'Epic', 'AssignedTo', 'State', 'MoveToNextPI', 'Learnings', 'Struggles', 'Remarks', 'Team']) assert.ok(names.includes(name), name)
  for (const entry of deckPlaceholders) assert.ok(['Title', 'Group', 'Feature', 'Every slide'].includes(entry.layout) && entry.filled, entry.name)
  const shape = (paragraphs, fill = '') => `<p:sp><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="3000000" cy="400000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`
  const hostile = '<script>alert("x")</script> & rita@example.com'
  const xml = fillSlideXml(`<p:spTree>${shape('<a:p><a:r><a:rPr lang="en-US" sz="1800" b="1"/><a:t>{Feature</a:t></a:r><a:r><a:rPr lang="en-US"/><a:t>Title}</a:t></a:r><a:r><a:rPr lang="en-US"/><a:t> · {Nope}</a:t></a:r></a:p>')}</p:spTree>`, { FeatureTitle: hostile })
  assert.match(xml, /<a:t>&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; rita@example\.com · \{Nope\}<\/a:t>/, 'escaped as XML text, the unknown placeholder as written, the first run’s look (bold)')
  assert.match(xml, /<a:rPr lang="en-US" sz="1800" b="1"\/><a:t>&lt;script/)
  assert.doesNotMatch(xml, /<script>/)
  // A paragraph that is one placeholder becomes one paragraph per line; long text shrinks to fit its box.
  const many = fillSlideXml(shape('<a:p><a:pPr marL="171450" indent="-171450"><a:buChar char="•"/></a:pPr><a:r><a:rPr lang="en-US"/><a:t>{Learnings}</a:t></a:r></a:p>'), { Learnings: Array.from({ length: 30 }, (_, at) => `Point ${at + 1} with some words to fill the line`).join('\n') }, { learnings: '#e8f5e9', struggles: '#fdecea' })
  assert.equal([...many.matchAll(/<a:buChar char="•"\/>/g)].length, 30, 'each line keeps the bullet')
  assert.match(many, /<a:normAutofit fontScale="\d+"/, 'shrink on overflow')
  assert.match(many, /<a:solidFill><a:srgbClr val="E8F5E9"\/><\/a:solidFill>/, 'PIR-117: the Learnings colour where the shape has no fill')
  const own = fillSlideXml(shape('<a:p><a:r><a:rPr lang="en-US"/><a:t>{Struggles}</a:t></a:r></a:p>', '<a:solidFill><a:srgbClr val="FFEE00"/></a:solidFill>'), { Struggles: 'Late' }, { learnings: '#e8f5e9', struggles: '#fdecea' })
  assert.doesNotMatch(own, /FDECEA/, 'a fill of the template is kept')
  // Feature values: e-mails and identity ids taken out; the members' Story reviews under their names.
  const values = featureValues(meetingOf(), { ...features[0], review: review('No', 'Offline Review', { remarks: 'Ask ken@example.com', fields: [{ label: 'Risk', text: 'Low' }] }) }, 'Tools team')
  assert.equal(values.Learnings, 'Calibrate first\nKeep spares\nStory review · Ken Ito · #301 Rig drivers\nDriver docs help')
  assert.equal(values.Struggles, 'Vendor late\nStory review · Ken Ito · #301 Rig drivers\nFirmware late')
  assert.equal(values.Remarks, 'Ask [email]\nRisk: Low')
  assert.equal(values.Team, 'Rita Gomez (owner) 40 h · Ken Ito 12 h')
  assert.equal(values.GroupName, 'Tools team')
  assert.equal(values.ReviewedBy, 'Rita Gomez, 20 Nov 2026, 10:00 CET')
})

test('PIR-112, PIR-113: Download .pptx — Title, each group divider and its Feature slides by Assigned To, in the Slides order with the hidden kinds left out; placeholders filled; footer n / N and Org name (TC-PIR-117)', async () => {
  const meeting = meetingOf(groups)
  const plan = deckPlan(meeting)
  assert.equal(plan[0].from, 'title')
  const sections = plan.flatMap((entry, at) => entry.from === 'group' || entry.from === 'feature' ? [[at, entry.from, entry.values.GroupName, entry.values.FeatureId ?? '']] : [])
  assert.deepEqual(sections.map(([, from, group, id]) => [from, group, id]), [['group', 'Tools team', ''], ['feature', 'Tools team', '202'], ['feature', 'Tools team', '201'], ['group', 'General / Misc', ''], ['feature', 'General / Misc', '203']], 'groups in order, Features by Assigned To (Ken Ito, Rita Gomez); the not-reviewed Feature has no Feature slide')
  assert.ok(sections.every(([at], index) => index === 0 || at === sections[index - 1][0] + 1), 'the group sections are one block')
  // Without groups: the Discuss during Meeting Features, then the other reviewed ones, by Epic.
  assert.deepEqual(deckPlan(meetingOf()).filter((entry) => entry.from === 'feature').map((entry) => entry.values.FeatureId), ['201', '202', '203'])
  // PIR-106: the Slides order and the hidden kinds.
  const ordered = deckPlan(meetingOf({ slideOrder: ['title', 'learnings', 'summary'], hiddenSlides: ['agenda', 'groups', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'topics', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'not-reviewed', 'struggles'] }))
  assert.deepEqual(ordered.map((entry) => entry.from === 'native' ? entry.slide.kind : entry.from), ['title', 'learnings', 'summary', 'feature', 'feature', 'feature'])

  const deck = await buildMeetingPptx(meeting, syntheticDeckTemplate(), new Date('2026-11-29T10:00:00Z'))
  assert.equal(deck.builtIn, false)
  assert.equal(deck.slides, plan.length)
  const { files, text } = await filesOf(deck.bytes)
  assert.equal(slideCount(text('ppt/presentation.xml')), plan.length)
  const title = texts(text('ppt/slides/slide1.xml')).join('|')
  assert.match(title, /PI 26\.4 Review\|Example Quality Org · QMS QMS-0042 · \{Mystery\}\|Author: Rita Gomez · Dept: Quality Engineering · 29 Nov 2026/)
  const groupAt = plan.findIndex((entry) => entry.from === 'group') + 1
  const group = texts(text(`ppt/slides/slide${groupAt}.xml`)).join('|')
  assert.match(group, new RegExp(`Group Tools team \\(TT\\)\\|In the PI 2 · Created — · Closed — · Carried forward 1\\|${groupAt} of ${plan.length}`))
  assert.match(text(`ppt/slides/_rels/slide${groupAt}.xml.rels`), /media\/image1\.png/, 'the template’s picture kept')
  assert.doesNotMatch(text(`ppt/slides/slide${groupAt}.xml`), /type="sldNum"/, 'its own {SlideNo}: no second footer')
  const feature = text(`ppt/slides/slide${groupAt + 2}.xml`)
  assert.match(texts(feature).join('|'), /#201 Lab rig upgrade\|Tools · Rita Gomez · Active · PO \|Calibrate first\|Keep spares\|Story review · Ken Ito · #301 Rig drivers\|Driver docs help\|Vendor late/)
  assert.match(feature, /<p:ph type="sldNum" idx="12"\/>[\s\S]*<a:fld [^>]*type="slidenum"><a:rPr lang="en-US"\/><a:t>\d+<\/a:t><\/a:fld><a:r><a:rPr lang="en-US"\/><a:t> \/ \d+<\/a:t>/, 'the layout’s slide number placeholder: n / N')
  assert.match(feature, /<p:ph type="ftr" idx="11"\/>[\s\S]*<a:t>Example Quality Org<\/a:t>/, 'the layout’s footer placeholder: the Org name')
  assert.match(feature, /<a:srgbClr val="E8F5E9"\/>/, 'the Learnings box filled')
  assert.match(feature, /<a:srgbClr val="FFEE00"\/>/, 'the Struggles box keeps the template’s fill')
  assert.match(feature, /<a:tc><a:txBody>[\s\S]*?Calibrate first[\s\S]*?<a:tcPr><a:solidFill><a:srgbClr val="E8F5E9"\/>/, 'a table cell of {Learnings} filled too')
  assert.doesNotMatch(text('ppt/slides/slide1.xml'), /type="sldNum"|Slide number/, 'no footer on the title slide')
  // The package: only the deck's slides, every one in the content types and the presentation, no notes, no sections.
  assert.ok(![...files.keys()].some((name) => /notesSlides|^ppt\/slides\/slide0/.test(name)))
  assert.equal([...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length, plan.length)
  assert.equal([...text('[Content_Types].xml').matchAll(/PartName="\/ppt\/slides\/slide\d+\.xml"/g)].length, plan.length)
  assert.doesNotMatch(text('[Content_Types].xml'), /notesSlide/)
  assert.doesNotMatch(text('ppt/presentation.xml'), /sectionLst/)
  assert.doesNotMatch(text(`ppt/slides/_rels/slide1.xml.rels`), /notesSlide/)
  assert.doesNotMatch(texts(text(`ppt/slides/slide${plan.length}.xml`)).join('|'), /Ignored extra slide/)
  assert.match(text('docProps/core.xml'), /<dc:creator><\/dc:creator>/, 'the file properties name nobody')
})

test('PIR-114, PIR-116: every other slide in the template’s look — its layout and title placeholder, native text and tables, the chart as its table with a note (TC-PIR-118)', async () => {
  const meeting = meetingOf(groups)
  const plan = deckPlan(meeting)
  const { text } = await filesOf((await buildMeetingPptx(meeting, syntheticDeckTemplate())).bytes)
  const at = (kind) => plan.findIndex((entry) => entry.from === 'native' && entry.slide.kind === kind) + 1
  const summaryEpics = text(`ppt/slides/slide${at('summary-epics')}.xml`)
  assert.match(text(`ppt/slides/_rels/slide${at('summary-epics')}.xml.rels`), /Target="\.\.\/slideLayouts\/slideLayout1\.xml"/, 'on the Feature slide’s layout')
  assert.match(summaryEpics, /<p:ph type="title"\/>[\s\S]*<a:t>Summary by Epic<\/a:t>/, 'the title in the layout’s title placeholder')
  assert.match(summaryEpics, /<a:tbl>/, 'a native table')
  assert.deepEqual(texts(summaryEpics).slice(0, 2), ['Summary by Epic', 'SUMMARY'])
  assert.match(texts(summaryEpics).join('|'), /Epic\|Features\|Reviewed\|Not reviewed\|Move: Yes\|Move: No\|Discuss\|Offline\|Tools\|2\|2\|0\|1\|1\|1\|1\|Audits\|2\|1\|1\|0\|1\|0\|1/)
  const groupsSlide = text(`ppt/slides/slide${at('groups')}.xml`)
  assert.match(groupsSlide, /<a:tbl>/, 'Features per group: its table')
  assert.ok(texts(groupsSlide).includes(chartNote), 'PIR-116: the chart is not drawn; the note says its figures are in the table')
  assert.doesNotMatch(groupsSlide, /<svg|<c:chart/)
  const learnings = text(`ppt/slides/slide${at('learnings')}.xml`)
  assert.match(learnings, /<a:srgbClr val="E8F5E9"\/>/, 'PIR-117: the Learnings on their colour')
  // Without a template: the built-in layout, the same slides.
  const builtIn = await buildMeetingPptx(meeting, null)
  assert.equal(builtIn.builtIn, true)
  assert.equal(builtIn.slides, plan.length)
  const own = await filesOf(builtIn.bytes)
  assert.match(texts(own.text('ppt/slides/slide1.xml')).join('|'), /Example Quality Org\|PI 26\.4 Review\|QMS-0042\|Author  \|Rita Gomez\|Dept  \|Quality Engineering\|Date  \|29 Nov 2026/)
  const ownSummary = own.text(`ppt/slides/slide${at('summary-epics')}.xml`)
  assert.match(texts(ownSummary).join('|'), /^SUMMARY\|Summary by Epic\|/, 'the eyebrow and the title as in the HTML deck')
  assert.match(texts(ownSummary).join('|'), new RegExp(`\\|${at('summary-epics')} / ${plan.length}\\|Example Quality Org$`), 'footer: n / N left, the Org name right')
  assert.equal(own.text('ppt/tableStyles.xml').includes('{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}'), true)
})

test('PIR-114: the slide HTML reader takes the app’s own blocks — text with entities, the SVG left out (TC-PIR-118)', () => {
  const node = parseHtml('<table class="t"><thead><tr><th>A &amp; B</th></tr></thead><tbody><tr class="tone-learnings"><td><div class="c l1">x&lt;y</div></td></tr></tbody></table><figure class="chart"><svg><text>1</text></svg></figure>')
  assert.equal(node.children.length, 2)
  assert.equal(textOf(node.children[0]), 'A & Bx<y')
  assert.equal(textOf(node.children[1]), '')
})

test('PIR-158: each Feature slide uses its own Description, Definition of Done and expected closure status (TC-PIR-116)', () => {
  const config = { organization: 'example', project: 'Project', team: 'Quality' }
  const azureFeature = (id, state, description, extra = {}) => mapAzureWorkItem({ id, fields: {
    'System.WorkItemType': 'Feature', 'System.Title': `Fixture ${id}`, 'System.State': state,
    ...(description === undefined ? {} : { 'System.Description': description }), ...extra,
  } }, config)
  const rows = [
    { item: azureFeature(1, 'Ready for review', '<p>Feature DoD: Sign &amp; seal.</p><p>Verify &lt;tool&gt; with user@example.com.</p>'), movedTo: 'Project\\PI 26.5' },
    { item: azureFeature(2, 'Active', 'Scope only.\r\n\r\nFeature DoD: mentioned later.') },
    { item: azureFeature(3, 'New', 'Feature DoD: Checklist signed.', { 'System.Tags': 'work; ON HOLD ;priority' }) },
    { item: azureFeature(4, '', undefined) },
    { item: azureFeature(5, 'Closed', '', { 'System.Tags': 'On Hold' }), movedTo: 'PI 26.5' },
    { item: azureFeature(6, 'Active', '', { 'System.Title': 'Frozen [On-Hold] until review' }), movedTo: 'PI 26.5' },
    { item: azureFeature(7, 'Active', '', { 'System.Title': 'On-Hold discussion', 'System.Tags': 'Previously On Hold;On Hold candidate' }) },
    { item: azureFeature(8, 'Active', '') },
  ]
  const discussion = (key) => ({ state: 'done', comments: [
    { id: 10, author: 'Rita', date: '2026-11-19T09:00:00Z', text: `Feature Review for PI 26.4\nLearnings of PI 26.4:\nKeep samples.\nWhether the feature needs to be shifted to PI 26.5 : ${key.endsWith('/8') ? 'Yes — Approval & handover pending' : 'No'}` },
    { id: 11, author: 'Ken', date: '2026-11-21T09:00:00Z', text: 'Feature Review for PI 26.5\nWhether the feature needs to be shifted to PI 26.6 : Yes — Wrong PI reason' },
  ] })
  const meeting = meetingOf({}, { features: meetingFeatures(rows, discussion, builtInFormSetup(), '2026-09-01', 'PI 26.4') })
  const values = meeting.features.map((feature) => featureValues(meeting, feature))
  assert.deepEqual(values.map((row) => [row.FeatureDescription, row.DefinitionOfDone, row.ExpectedStatusAtPIClosure]), [
    ['Verify <tool> with [email].', 'Sign & seal.', 'Not completed'],
    ['Scope only.\n\nFeature DoD: mentioned later.', '', ''],
    ['', 'Checklist signed.', 'On Hold'],
    ['', '', ''],
    ['', '', 'Done'],
    ['', '', 'On Hold'],
    ['', '', ''],
    ['', '', 'Not completed'],
  ])
  assert.deepEqual(values.map((row) => row.ReasonForNotCompletingFeature), ['', '', '', '', '', '', '', 'Approval & handover pending'])
  assert.match(values[0].State, /26\.5/, 'the existing State token still annotates a moved Feature')
  for (const name of ['FeatureDescription', 'DefinitionOfDone', 'ExpectedStatusAtPIClosure', 'ReasonForNotCompletingFeature']) {
    assert.equal(deckPlaceholders.find((entry) => entry.name === name)?.layout, 'Feature')
  }
})

test('PIR-159: a cover without a resolved Scrum Master leaves the placeholder blank (TC-PIR-116)', async () => {
  const meeting = meetingOf()
  assert.equal(deckPlaceholders.find((entry) => entry.name === 'ScrumMaster')?.layout, 'Title')
  const { text } = await filesOf((await buildMeetingPptx(meeting, syntheticDeckTemplate())).bytes)
  const title = texts(text('ppt/slides/slide1.xml'))
  assert.ok(title.includes('Scrum Master: '), 'no fallback to the exporter, address or role label')
  assert.ok(title.some((line) => line.startsWith('Author: Rita Gomez')), 'the author is still filled separately')
})

test('PIR-159: the cover resolves explicit Scrum Master assignments to active display names (TC-PIR-116)', async () => {
  const today = '2026-11-30'
  const roles = Object.fromEntries(['zed', 'alias', 'amy', 'no-name', 'unknown', 'id', 'removed', 'left', 'future'].map((key) => [`${key}@example.com`, ['Scrum Master']]))
  roles['rita@example.com'] = ['Tool Owner']
  const people = [
    { name: 'Zed West <zed@example.com>', email: 'ZED@example.com' }, { name: 'zed west', email: 'alias@example.com' },
    { name: 'no-name@example.com', email: 'no-name@example.com' },
    { name: '12345678-1234-1234-1234-123456789012', email: 'id@example.com' },
    { name: 'Rita Gomez', email: 'rita@example.com' },
  ]
  const profiles = {
    'Amy & Lee': { email: 'amy@example.com' }, 'Removed Person': { email: 'removed@example.com', removed: true },
    'Past Member': { email: 'left@example.com', leftOn: '2026-06-04' },
    'Future Member': { email: 'future@example.com', joinedOn: '2027-01-01' },
  }
  const names = scrumMastersForMeeting(roles, people, profiles, today)
  assert.deepEqual(names, ['Amy & Lee', 'Zed West'])
  assert.deepEqual(scrumMastersForMeeting(undefined, people, profiles, today), [])
  assert.deepEqual(scrumMastersForMeeting({ 'id@example.com': ['Scrum Master'] }, people, profiles, today), [])
  const meeting = meetingOf({}, { scrumMasters: names, builtBy: 'Rita Gomez' })
  for (const template of [syntheticDeckTemplate(), undefined]) {
    const { text } = await filesOf((await buildMeetingPptx(meeting, template)).bytes)
    const title = texts(text('ppt/slides/slide1.xml')).join('|')
    assert.match(title, /Amy &amp; Lee, Zed West/)
    assert.doesNotMatch(title, /@|12345678-1234|Removed Person|Future Member|Past Member/)
  }
})
