import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingPptx, builtInDeckTemplate, checkDeckTemplate, chartNote, deckPlaceholders, deckPlan, featureValues, fillSlideXml, maxDeckTemplateBytes, meetingTemplateFile, parseHtml, textOf } from '../src/piMeetingPptx.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { checkTemplate as checkPackTemplate, fillTemplate as fillPackTemplate, maxTemplateBytes } from '../src/pptxTemplate.ts'
import { writePptx } from '../src/pptx.ts'
import { buildMeetingHtml, isMeetingHtml } from '../src/piMeeting.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { unzip, zip } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'
import { scrumMastersForMeeting } from '../src/piMeetingData.ts'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
// PIR-282: Team dividers and Releases per team is hidden here, so the Sections per person draw the team dividers (PIR-270) these tests are about.
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: ['group-flow'], general: { name: 'General / Misc', epics: [], include: true } })

// PIR-110…PIR-118 (TC-PIR-115…TC-PIR-120): the PI Review Meeting as a PowerPoint deck in the team's template. Synthetic
// data only: a quality organisation "Example Quality Org", Features of two synthetic Epics, generated templates.
const decoder = new TextDecoder()
const review = (move, mode = '', extra = {}) => ({ author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first\nKeep spares', struggles: 'Vendor late', move, moveValue: move, movePi: '', mode, reviewMode: mode, remarks: '', fields: [], text: '', ...extra })
const features = [
  { id: 201, title: 'Lab rig upgrade', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review: review('No', 'Discuss during Meeting'), team: [{ name: 'Rita Gomez', hours: 40, owner: true }, { name: 'Ken Ito', hours: 12 }], storyReviews: [{ storyId: 301, storyTitle: 'Rig drivers', author: 'Ken Ito', date: '21 Nov 2026', from: 'Headings', learnings: 'Driver docs help', struggles: 'Firmware late', remarks: '' }] },
  { id: 202, title: 'Fixture library', epic: 'Tools', epicId: 100, assignedTo: 'Ken Ito', state: 'Active', status: 'reviewed', review: review('Yes') },
  { id: 203, title: 'Audit plan', epic: 'Audits', epicId: 110, assignedTo: 'Ana Silva', state: 'Active', status: 'reviewed', review: review('No') },
  { id: 211, title: 'Audit pack', epic: 'Audits', epicId: 110, assignedTo: 'Ken Ito', state: 'Active', status: 'none' },
]
const page = { orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', qms: 'QMS-0042', author: '{builtBy}', dept: 'Quality Engineering' }
const groups = { teams: [{ name: 'Tools team', short: 'TT', epics: [100] }] }
const meetingOf = (settings = {}, extra = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features, settings: { ...shownSettings(), ...page, ...settings }, ...extra })
const filesOf = async (bytes) => { const files = await unzip(bytes); return { files, text: (path) => decoder.decode(files.get(path)) } }
const texts = (xml) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((match) => match[1])
const emptyPulse = { department: '', monthLine: '', summary: [], status: '', takeaways: [], nextSteps: [], decision: [], risks: [], mitigation: [], leadership: [], kpis: [], twoByTwo: { deliverables: [], observations: [], focus: [], support: [] } }
const slideCount = (presentation) => [...presentation.matchAll(/<p:sldId /g)].length

test('PIR-110: an uploaded template is checked as untrusted input — .pptx only, size cap, zip bomb, unsafe names, DOCTYPE, macros, three slides, no unrepeatable parts (TC-PIR-115)', async () => {
  assert.equal(meetingTemplateFile, 'pi-meeting-template.pptx')
  assert.equal(maxDeckTemplateBytes, maxTemplateBytes, 'the size cap of the Monthly pack template')
  const good = await checkDeckTemplate(syntheticDeckTemplate(), 'Team template.pptx')
  assert.deepEqual(good.problems, [])
  assert.deepEqual(good.unknown, ['Mystery'])
  assert.match(good.warnings[0], /^Unknown placeholders, left as written: \{Mystery\}\.$/)
  // PIR-160: slide 4 of five is ignored, slide 5 the closing slide (said after the upload); four slides: no such warning.
  assert.deepEqual((await checkDeckTemplate(syntheticDeckTemplate({ unknown: false }), 'x.pptx')).warnings, ['Slide 4 is ignored; slide 5 is the closing slide.'], 'no warning about placeholders without unknown ones')
  assert.deepEqual((await checkDeckTemplate(syntheticDeckTemplate({ unknown: false, slides: 4 }), 'x.pptx')).warnings, [])
  assert.match((await checkDeckTemplate(syntheticDeckTemplate(), 'Team template.pptm')).problems[0], /macro-enabled file \(\.pptm\) is refused/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate(), 'notes.docx')).problems[0], /Choose a PowerPoint Presentation \(\.pptx\)/)
  assert.match((await checkDeckTemplate(new TextEncoder().encode('not a zip'), 'x.pptx')).problems[0], /not a PowerPoint/)
  assert.match((await checkDeckTemplate(new Uint8Array(maxDeckTemplateBytes + 1), 'x.pptx')).problems[0], /larger than 10 MB/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ macro: true }), 'x.pptx')).problems.join(' '), /macros or ActiveX/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ unsafe: true }), 'x.pptx')).problems.join(' '), /unsafe name/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ doctype: true }), 'x.pptx')).problems.join(' '), /DOCTYPE or ENTITY/)
  assert.match((await checkDeckTemplate(syntheticDeckTemplate({ slides: 2 }), 'x.pptx')).problems.join(' '), /has 2 slides: it needs three — slide 1 the Title, slide 2 the person divider, slide 3 the Feature slide/)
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
  const builtIn = await checkDeckTemplate(builtInDeckTemplate(), 'built-in.pptx')
  assert.deepEqual({ ...builtIn, report: builtIn.report.map((entry) => entry.role) }, { problems: [], warnings: [], unknown: [], report: ['Title', 'Person divider', 'Feature'] })
})

test('PIR-111: the placeholders are one list, each named once, shown in the setup; a value is written as escaped XML text, a split placeholder is found, an unknown one stays (TC-PIR-116)', async () => {
  const names = deckPlaceholders.map((entry) => entry.name)
  assert.equal(new Set(names).size, names.length, 'each once')
  for (const name of ['OrgName', 'PI', 'PITitle', 'QMS', 'Author', 'ScrumMaster', 'Dept', 'Date', 'SlideNo', 'SlideCount', 'GroupName', 'GroupShort', 'InThePI', 'Created', 'Closed', 'CarriedForward', 'FeatureId', 'FeatureTitle', 'Epic', 'AssignedTo', 'State', 'MoveToNextPI', 'Learnings', 'Struggles', 'Remarks', 'Team']) assert.ok(names.includes(name), name)
  for (const entry of deckPlaceholders) assert.ok(['Title', 'Person divider', 'Feature', 'Every slide'].includes(entry.layout) && entry.filled, entry.name)
  const shape = (paragraphs, fill = '') => `<p:sp><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="3000000" cy="400000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill}</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`
  const hostile = '<script>alert("x")</script> & rita@example.com'
  const xml = fillSlideXml(`<p:spTree>${shape('<a:p><a:r><a:rPr lang="en-US" sz="1800" b="1"/><a:t>{Feature</a:t></a:r><a:r><a:rPr lang="en-US"/><a:t>Title}</a:t></a:r><a:r><a:rPr lang="en-US"/><a:t> · {Nope}</a:t></a:r></a:p>')}</p:spTree>`, { FeatureTitle: hostile })
  // PIR-190 (changed 30 Nov 2026): the split placeholder filled in the run where it starts (its look, bold), the run of the
  // unknown placeholder kept with its own look.
  assert.match(xml, /<a:t>&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; rita@example\.com<\/a:t><\/a:r><a:r><a:rPr lang="en-US"\/><a:t> · \{Nope\}<\/a:t>/, 'escaped as XML text, the unknown placeholder as written, the first run’s look (bold)')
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
  const values = featureValues(meetingOf(), { ...features[0], review: review('No', '', { remarks: 'Ask ken@example.com', fields: [{ label: 'Risk', text: 'Low' }] }) }, 'Tools team')
  assert.equal(values.Learnings, 'Calibrate first\nKeep spares\nStory review · Ken Ito · #301 Rig drivers\nDriver docs help')
  assert.equal(values.Struggles, 'Vendor late\nStory review · Ken Ito · #301 Rig drivers\nFirmware late')
  assert.equal(values.Remarks, 'Ask [email]\nRisk: Low')
  assert.equal(values.Team, 'Rita Gomez (owner) 40 h · Ken Ito 12 h')
  assert.equal(values.GroupName, 'Tools team')
  assert.equal(values.ReviewedBy, 'Rita Gomez, 20 Nov 2026, 10:00 CET')
})

test('PIR-112, PIR-113, PIR-158…PIR-160, PIR-165: Download .pptx — Title, a divider per person and their Feature slides, in the Slides order with the hidden kinds left out; placeholders filled ({ScrumMaster} too); footer n / N and Org name; the closing slide last (TC-PIR-117, TC-PIR-163)', async () => {
  const meeting = meetingOf(groups)
  const plan = deckPlan(meeting)
  assert.equal(plan[0].from, 'title')
  // PIR-158, PIR-159: one section per person (name order): the divider from slide 2 ({AssignedTo} and {GroupName} the
  // person), then their reviewed Features from slide 3 ({GroupName} the Feature's group).
  const sections = plan.flatMap((entry, at) => entry.from === 'group' || entry.from === 'feature' ? [[at, entry.from, entry.values.GroupName, entry.values.AssignedTo, entry.values.FeatureId ?? '']] : [])
  // PIR-270: with groups the people follow their first group (Tools team, then General / Misc), then name.
  assert.deepEqual(sections.map(([, from, group, person, id]) => [from, group, person, id]), [
    ['group', 'Ken Ito', 'Ken Ito', ''], ['feature', 'Tools team', 'Ken Ito', '202'],
    ['group', 'Rita Gomez', 'Rita Gomez', ''], ['feature', 'Tools team', 'Rita Gomez', '201'],
    ['group', 'Ana Silva', 'Ana Silva', ''], ['feature', 'General / Misc', 'Ana Silva', '203'],
  ], 'people by first group then name, each divider then their Features; the not-reviewed Feature (211) has no Feature slide')
  // PIR-273: the group dividers are the deck's own slides in front of each group's first person; with them the sections
  // per person are one block.
  const block = plan.flatMap((entry, at) => entry.from === 'group' || entry.from === 'feature' || (entry.from === 'native' && entry.slide.kind === 'team') ? [[at, entry.from === 'native' ? `◆ ${entry.slide.title}` : entry.values.AssignedTo]] : [])
  assert.deepEqual(block.map(([, label]) => label), ['◆ Tools team', 'Ken Ito', 'Ken Ito', 'Rita Gomez', 'Rita Gomez', '◆ General / Misc', 'Ana Silva', 'Ana Silva'])
  assert.ok(block.every(([at], index) => index === 0 || at === block[index - 1][0] + 1), 'the sections per person are one block')
  const ken = plan.find((entry) => entry.from === 'group' && entry.values.AssignedTo === 'Ken Ito').values
  assert.deepEqual([ken.GroupShort, ken.InThePI, ken.CarriedForward], ['', '2', '1'], 'Ken Ito: 202 (Move = Yes) and 211')
  // PIR-166: without groups the same sections per person (each divider from slide 2), {GroupName} of a Feature slide empty.
  assert.deepEqual(deckPlan(meetingOf()).filter((entry) => entry.from === 'group' || entry.from === 'feature').map((entry) => [entry.from, entry.values.GroupName, entry.values.AssignedTo, entry.values.FeatureId ?? '']), [
    ['group', 'Ana Silva', 'Ana Silva', ''], ['feature', '', 'Ana Silva', '203'],
    ['group', 'Ken Ito', 'Ken Ito', ''], ['feature', '', 'Ken Ito', '202'],
    ['group', 'Rita Gomez', 'Rita Gomez', ''], ['feature', '', 'Rita Gomez', '201'],
  ])
  // PIR-106: the Slides order and the hidden kinds.
  const ordered = deckPlan(meetingOf({ slideOrder: ['title', 'learnings', 'summary'], hiddenSlides: ['agenda', 'group-flow', 'closure', 'groups', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'topics', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'epic-releases', 'not-reviewed', 'struggles', 'person-themes', 'tools', 'risks'] }))
  assert.deepEqual(ordered.map((entry) => entry.from === 'native' ? entry.slide.kind : entry.from), ['title', 'learnings', 'summary', 'group', 'feature', 'group', 'feature', 'group', 'feature'])
  // PIR-166: hiding Sections per person leaves out every Feature slide, with or without groups.
  assert.equal(deckPlan(meetingOf({ hiddenSlides: ['team'] })).some((entry) => entry.from === 'feature' || entry.from === 'group'), false)

  const deck = await buildMeetingPptx(meeting, syntheticDeckTemplate(), new Date('2026-11-29T10:00:00Z'))
  assert.equal(deck.builtIn, false)
  const total = plan.length + 1
  assert.equal(deck.slides, total, 'PIR-160: the plan and the closing slide')
  const { files, text } = await filesOf(deck.bytes)
  assert.equal(slideCount(text('ppt/presentation.xml')), total)
  const title = texts(text('ppt/slides/slide1.xml')).join('|')
  assert.match(title, /PI 26\.4 Review\|Example Quality Org · QMS QMS-0042 · \{Mystery\}\|Author: Rita Gomez · Dept: Quality Engineering · 29 Nov 2026\|Scrum Master Rita Gomez/, 'PIR-165: {ScrumMaster} is the Author')
  const kenAt = plan.findIndex((entry) => entry.from === 'group' && entry.values.AssignedTo === 'Ken Ito') + 1
  const divider = texts(text(`ppt/slides/slide${kenAt}.xml`)).join('|')
  assert.match(divider, new RegExp(`Group Ken Ito \\(\\)\\|In the PI 2 · Created — · Closed — · Carried forward 1\\|${kenAt} of ${total}`), 'a template made for the Group divider: {GroupName} the person, {GroupShort} empty')
  assert.match(text(`ppt/slides/_rels/slide${kenAt}.xml.rels`), /media\/image1\.png/, 'the template’s picture kept')
  assert.doesNotMatch(text(`ppt/slides/slide${kenAt}.xml`), /type="sldNum"/, 'its own {SlideNo}: no second footer')
  const ritaAt = plan.findIndex((entry) => entry.from === 'group' && entry.values.AssignedTo === 'Rita Gomez') + 1
  const feature = text(`ppt/slides/slide${ritaAt + 1}.xml`)
  assert.match(texts(feature).join('|'), /#201 Lab rig upgrade\|#100 Tools · Rita Gomez · Active · PO \|Calibrate first\|Keep spares\|Story review · Ken Ito · #301 Rig drivers\|Driver docs help\|Vendor late/)
  assert.match(feature, /<p:ph type="sldNum" idx="12"\/>[\s\S]*<a:fld [^>]*type="slidenum"><a:rPr lang="en-US"\/><a:t>\d+<\/a:t><\/a:fld><a:r><a:rPr lang="en-US"\/><a:t> \/ \d+<\/a:t>/, 'the layout’s slide number placeholder: n / N')
  assert.match(feature, /<p:ph type="ftr" idx="11"\/>[\s\S]*<a:t>Example Quality Org<\/a:t>/, 'the layout’s footer placeholder: the Org name')
  assert.match(feature, /<a:srgbClr val="E8F5E9"\/>/, 'the Learnings box filled')
  assert.match(feature, /<a:srgbClr val="FFEE00"\/>/, 'the Struggles box keeps the template’s fill')
  assert.match(feature, /<a:tc><a:txBody>[\s\S]*?Calibrate first[\s\S]*?<a:tcPr><a:solidFill><a:srgbClr val="E8F5E9"\/>/, 'a table cell of {Learnings} filled too')
  assert.doesNotMatch(text('ppt/slides/slide1.xml'), /type="sldNum"|Slide number/, 'no footer on the title slide')
  // The package: only the deck's slides, every one in the content types and the presentation, no notes, no sections.
  assert.ok(![...files.keys()].some((name) => /notesSlides|^ppt\/slides\/slide0/.test(name)))
  assert.equal([...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length, total)
  assert.equal([...text('[Content_Types].xml').matchAll(/PartName="\/ppt\/slides\/slide\d+\.xml"/g)].length, total)
  assert.doesNotMatch(text('[Content_Types].xml'), /notesSlide/)
  assert.doesNotMatch(text('ppt/presentation.xml'), /sectionLst/)
  assert.doesNotMatch(text(`ppt/slides/_rels/slide1.xml.rels`), /notesSlide/)
  // PIR-160: the template's last slide is the deck's last, its placeholders filled, without a footer added; slide 4 of the
  // template is in no slide.
  const closing = text(`ppt/slides/slide${total}.xml`)
  assert.deepEqual(texts(closing), ['Thank you · Example Quality Org · PI 26.4'])
  assert.doesNotMatch(closing, /type="sldNum"|Slide number/)
  assert.ok(!Array.from({ length: total }, (_, at) => texts(text(`ppt/slides/slide${at + 1}.xml`)).join('|')).some((value) => value.includes('Ignored extra slide')))
  assert.match(text('docProps/core.xml'), /<dc:creator><\/dc:creator>/, 'the file properties name nobody')
  // Three slides only, or the built-in template: no closing slide.
  assert.equal((await buildMeetingPptx(meeting, syntheticDeckTemplate({ slides: 3 }))).slides, plan.length)
  assert.equal((await buildMeetingPptx(meeting, null)).slides, plan.length)
  // A closing slide holding a chart is left out with the warning after the upload; the deck has no closing slide.
  const charted = await (async () => { const files = await unzip(syntheticDeckTemplate()); files.set('ppt/slides/_rels/slide5.xml.rels', new TextEncoder().encode('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/></Relationships>')); return zip([...files].map(([name, bytes]) => [name, decoder.decode(bytes)])) })()
  const checked = await checkDeckTemplate(charted, 'x.pptx')
  assert.deepEqual(checked.problems, [])
  assert.ok(checked.warnings.includes('The closing slide (slide 5) holds a chart, SmartArt, an embedded object or a link to another slide: it is left out of the deck.'))
  assert.equal((await buildMeetingPptx(meeting, charted)).slides, plan.length)
})

test('PIR-279: Features per group in the .pptx is the table Group | In the PI | Share (%) with the chart note — no chart part, no footnote paragraph, no Created / Closed / Carried forward', async () => {
  const meeting = meetingOf(groups)
  const plan = deckPlan(meeting)
  const { files, text } = await filesOf((await buildMeetingPptx(meeting, syntheticDeckTemplate())).bytes)
  const slide = text(`ppt/slides/slide${plan.findIndex((entry) => entry.from === 'native' && entry.slide.kind === 'groups') + 1}.xml`)
  const words = texts(slide)
  assert.equal(words[0], 'Features per team')
  assert.match(words.join('|'), /Team\|In the PI\|Share \(%\)\|/)
  assert.ok(words.includes(chartNote), 'the existing chart note')
  assert.ok(!words.some((word) => /Created during the PI|Closed|Carried forward|every Feature of the group/.test(word)), 'the four counts and the footnote are not on the slide')
  assert.ok(![...files.keys()].some((name) => /(^|\/)charts?\//.test(name)), 'no chart part in the file')
  assert.doesNotMatch(slide, /<svg|<c:chart|<p:graphicFrame[^>]*chart/)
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
  assert.match(texts(summaryEpics).join('|'), /Epic\|Features\|Reviewed\|Not reviewed\|Move: Yes\|Move: No\|Discuss\|Offline\|Tools\|2\|2\|0\|1\|1\|1\|0\|Audits\|2\|1\|1\|0\|1\|0\|0/)
  const groupsSlide = text(`ppt/slides/slide${at('groups')}.xml`)
  assert.match(groupsSlide, /<a:tbl>/, 'Features per team: its table')
  assert.ok(texts(groupsSlide).includes(chartNote), 'PIR-116: the chart is not drawn; the note says its figures are in the table')
  assert.doesNotMatch(groupsSlide, /<svg|<c:chart/)
  assert.match(texts(groupsSlide).join('|'), /Team\|In the PI\|Share \(%\)\|[^]*All teams\|\d+\|100/, 'PIR-279: Features per team is the table Team | In the PI | Share (%) with its All teams row')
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

// ---- Independent review, 30 Nov 2026: write guards and template safety (TC-PIR-201…TC-PIR-207) ----
// A character XML 1.0 does not allow: a control character other than tab and line breaks, U+FFFE, U+FFFF, a lone surrogate.
const xmlProblem = (xml) => [...xml].some((char) => { const code = char.codePointAt(0); return (code < 32 && ![9, 10, 13].includes(code)) || code === 0xfffe || code === 0xffff || (code >= 0xd800 && code <= 0xdfff) })
const deckOf = async (template, meeting = meetingOf(groups)) => filesOf((await buildMeetingPptx(meeting, template)).bytes)
const allText = (files) => [...files.entries()].filter(([name]) => /\.(xml|rels)$/.test(name)).map(([, data]) => decoder.decode(data)).join('\n')

test('PIR-110, PIR-112, PIR-172: links to content outside the file — linked pictures, objects and media are removed from every part of the .pptx, hyperlinks kept, the upload names what is removed, the HTML deck links nothing (recommended default D6; TC-PIR-201)', async () => {
  const template = syntheticDeckTemplate({ extLinks: true, unknown: false })
  const check = await checkDeckTemplate(template, 'linked.pptx')
  assert.deepEqual(check.problems, [], 'not refused: stripped')
  const warning = check.warnings.find((entry) => /linked from outside the file/.test(entry))
  assert.equal(warning, 'Content linked from outside the file is removed from every deck, so opening it fetches nothing: 1 linked picture, 1 linked object, 1 linked video or audio (slide master, slide layout, slide 5). Insert pictures and objects into the file to keep them; hyperlinks in the text are kept.')
  const { files, text } = await deckOf(template)
  const everything = allText(files)
  // KB-191: before, the master's linked picture, the layout's linked object and the closing slide's linked video went into every deck.
  assert.doesNotMatch(everything, /pictures\.example\.invalid|media\.example\.invalid|linked\.xlsx/, 'no linked picture, object or media left')
  for (const [name, data] of files) if (/\.rels$/.test(name)) for (const tag of decoder.decode(data).match(/<Relationship\b[^>]*>/g) ?? []) if (/TargetMode="External"/.test(tag)) assert.match(tag, /\/hyperlink"/, `${name}: only hyperlinks stay external`)
  assert.match(everything, /team\.example\.invalid\/site/, 'the hyperlink in the text is kept')
  assert.doesNotMatch(text('ppt/slideMasters/slideMaster1.xml'), /Linked logo|r:link=/, 'the linked picture goes with its relationship')
  assert.doesNotMatch(text('ppt/slideLayouts/slideLayout1.xml'), /Linked sheet|oleObj/, 'the linked object goes with its relationship')
  const closing = [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(text).find((xml) => /Thank you/.test(xml))
  assert.ok(closing && !/videoFile|Linked video/.test(closing), 'the linked video of the closing slide goes')
  assert.ok(!xmlProblem(everything))
  // The HTML deck from the same template requests nothing outside the file.
  const drawn = await meetingLook(meetingOf(groups), template)
  const html = await buildMeetingHtml(meetingOf(groups), drawn.look)
  assert.doesNotMatch(html, /example\.invalid|linked\.xlsx/)
  assert.ok(await isMeetingHtml(html))
  // A template without external links gets no such warning.
  assert.ok(!(await checkDeckTemplate(syntheticDeckTemplate(), 'x.pptx')).warnings.some((entry) => /linked from outside/.test(entry)))
})

test('PIR-110, PCK-08: each untrusted-template check on its own, for the meeting and the Monthly pack alike, at upload and when the deck is built (TC-PIR-202)', async () => {
  const cases = [
    [{ macroType: true }, /macros or ActiveX/], [{ vba: true }, /macros or ActiveX/], [{ activeX: true }, /macros or ActiveX/],
    [{ potx: true }, /a template \(\.potx\) or show \(\.ppsx\)/], [{ manyParts: true }, /more than 2000 parts/],
    [{ ole: true }, /The Feature slide \(slide 3\) holds a chart, SmartArt, an embedded object/], [{ smartArt: true }, /The Feature slide \(slide 3\) holds a chart, SmartArt/],
    [{ webImage: true }, /The Feature slide \(slide 3\) links a picture on the web/], [{ unsafe: true }, /unsafe name/], [{ doctype: true }, /DOCTYPE or ENTITY/],
  ]
  for (const [options, reason] of cases) {
    const bytes = syntheticDeckTemplate(options)
    assert.match((await checkDeckTemplate(bytes, 'x.pptx')).problems.join(' '), reason, JSON.stringify(options))
    // Refused again when a deck is built from it (it may have been changed in Storage since the upload).
    await assert.rejects(buildMeetingPptx(meetingOf(groups), bytes), (failure) => /The PowerPoint template cannot be used/.test(failure.message) && reason.test(failure.message), `build ${JSON.stringify(options)}`)
  }
  // PM-71 (KB-194): the Monthly pack's template is opened with the same checks (before: only the size cap).
  for (const options of [{ macroType: true }, { vba: true }, { activeX: true }, { potx: true }, { manyParts: true }, { unsafe: true }, { doctype: true }]) {
    assert.ok((await checkPackTemplate(syntheticDeckTemplate(options))).problems.length, `pack ${JSON.stringify(options)}`)
    await assert.rejects(fillPackTemplate(syntheticDeckTemplate(options), emptyPulse), /cannot be used/, `pack fill ${JSON.stringify(options)}`)
  }
})

test('PIR-104, PIR-112, PIR-113: "$\'", "$&" and "$$" in the Org name and the Feature texts are written as typed — no replacement pattern expands into the slide (TC-PIR-203)', async () => {
  const meeting = meetingOf({ ...groups, orgName: "Budget $' Org $& $$ end" })
  const { files, text } = await deckOf(syntheticDeckTemplate(), meeting)
  const slides = [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(text)
  // KB-192: before, "$'" put the rest of the slide's XML into the footer's text and the .pptx needed repair.
  for (const xml of slides) { assert.equal((xml.match(/<\/p:sld>/g) ?? []).length, 1); assert.ok(!/<a:t>[^<]*<p:/.test(xml)) }
  assert.ok(slides.some((xml) => xml.includes("<a:t>Budget $' Org $&amp; $$ end</a:t>")), 'the footer of a Feature slide holds the Org name as typed')
})

test('PIR-112, PIR-113, PCK-08: characters XML 1.0 does not allow (control characters, U+FFFE, U+FFFF, a lone surrogate) never reach a slide (TC-PIR-204)', async () => {
  const odd = 'A\u0001B\u000BC\uFFFED\uFFFFE\uD800F😀'
  const meeting = meetingOf(groups, { features: features.map((feature, at) => at === 0 ? { ...feature, title: `Rig ${odd}` } : feature) })
  for (const template of [syntheticDeckTemplate(), null]) {
    const { files } = await deckOf(template, meeting)
    const everything = allText(files)
    // KB-193: before, U+FFFE, U+FFFF and a lone surrogate passed escapeXml.
    assert.ok(!xmlProblem(everything), template ? 'team template (fillSlideXml and nativeSlideXml)' : 'built-in template')
    assert.match(everything, /Rig ABCDEF😀/)
  }
  const plain = await unzip(writePptx([{ title: `Pack ${odd}`, columns: 1, rows: 1, boxes: [{ title: odd, lines: [odd], col: 0, row: 0 }] }]))
  assert.ok(!xmlProblem(allText(plain)), 'the Monthly pack’s own writer (pptx.ts)')
})

test('PIR-118: the built-in template takes only a #rrggbb accent (TC-PIR-205)', async () => {
  const theme = async (accent) => decoder.decode((await unzip(builtInDeckTemplate({ accent }))).get('ppt/theme/theme1.xml'))
  assert.match(await theme('#12ab34'), /<a:accent1><a:srgbClr val="12AB34"\/><\/a:accent1>/)
  // KB-195: before, any text was written into the theme's XML.
  for (const bad of ['"/><evil/><x a="', 'red', '#12ab3', undefined]) assert.match(await theme(bad), new RegExp(`<a:accent1><a:srgbClr val="${defaultMeetingSettings().accent.replace('#', '').toUpperCase()}"/></a:accent1>`), String(bad))
})

test('PIR-112, PIR-160, PIR-171: a layout or closing slide hidden in the template is shown in the deck, as in the HTML deck (TC-PIR-206)', async () => {
  const { files, text } = await deckOf(syntheticDeckTemplate({ hidden: true }))
  const slides = [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
  assert.ok(slides.length > 5)
  // KB-197: before, every Title, divider, Feature and closing slide of such a template was hidden in PowerPoint.
  for (const name of slides) assert.doesNotMatch(text(name), /<p:sld\b[^>]*\bshow="(?:0|false)"/, name)
})

test('PIR-112, LIM-173: the template’s comment authors are not copied into the deck (TC-PIR-207)', async () => {
  const template = syntheticDeckTemplate({ comments: true })
  assert.match(decoder.decode((await unzip(template)).get('ppt/commentAuthors.xml')), /Template Reviewer/)
  const { files, text } = await deckOf(template)
  // KB-196: before, ppt/commentAuthors.xml (with the names) went into every deck.
  assert.equal(files.has('ppt/commentAuthors.xml'), false)
  assert.doesNotMatch(text('ppt/_rels/presentation.xml.rels'), /commentAuthors/)
  assert.doesNotMatch(text('[Content_Types].xml'), /commentAuthors/)
  assert.doesNotMatch(allText(files), /Template Reviewer/)
})

// PIR-198 (TC-PIR-272, TC-PIR-273): {ScrumMaster} names the people with the Scrum Master role, resolved to active display
// names (DemandPlanning's cover presenter); without any, the Author of the title page as before (PIR-165).
test('PIR-198: the title slide resolves the Scrum Master assignments to active display names — no e-mail, no identity id, sorted, each once (TC-PIR-272)', () => {
  const today = '2026-12-01'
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
  assert.deepEqual(scrumMastersForMeeting(roles, people, profiles, today), ['Amy & Lee', 'Zed West'])
  assert.deepEqual(scrumMastersForMeeting(undefined, people, profiles, today), [])
  assert.deepEqual(scrumMastersForMeeting({ 'id@example.com': ['Scrum Master'] }, people, profiles, today), [], 'an identity id is never a name')
  assert.deepEqual(scrumMastersForMeeting({ 'rita@example.com': ['Tool Owner'] }, people, profiles, today), [], 'only the Scrum Master role')
})

test('PIR-198: {ScrumMaster} on the template’s and the built-in Title — the Scrum Masters, else the Author; the built-in Title names them only when resolved (TC-PIR-273)', async () => {
  assert.equal(deckPlaceholders.find((entry) => entry.name === 'ScrumMaster')?.layout, 'Title')
  const named = meetingOf({}, { scrumMasters: ['Amy & Lee', 'Zed West'] })
  for (const template of [syntheticDeckTemplate(), null]) {
    const { text } = await filesOf((await buildMeetingPptx(named, template, new Date('2026-12-01T10:00:00Z'))).bytes)
    const title = texts(text('ppt/slides/slide1.xml')).join('|')
    assert.match(title, /Amy &amp; Lee, Zed West/)
    assert.doesNotMatch(title, /@/)
  }
  // Without resolved Scrum Masters: the Author (PIR-165, unchanged); the built-in Title has no Scrum Master line then.
  const plain = meetingOf()
  const fromTemplate = texts((await filesOf((await buildMeetingPptx(plain, syntheticDeckTemplate(), new Date('2026-12-01T10:00:00Z'))).bytes)).text('ppt/slides/slide1.xml'))
  assert.ok(fromTemplate.includes('Scrum Master Rita Gomez'))
  const builtIn = texts((await filesOf((await buildMeetingPptx(plain, null, new Date('2026-12-01T10:00:00Z'))).bytes)).text('ppt/slides/slide1.xml'))
  assert.ok(!builtIn.some((line) => line.startsWith('Scrum Master')), 'no second line repeating the Author')
})
