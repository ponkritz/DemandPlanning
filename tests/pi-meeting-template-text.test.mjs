import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml } from '../src/piMeeting.ts'
import { meetingLook, templateStyle } from '../src/piMeetingHtmlTemplate.ts'
import { buildMeetingPptx, checkDeckTemplate, fillSlideXml } from '../src/piMeetingPptx.ts'
import { alternateOf, normalizeXml, resolveAlternateContent } from '../src/ooxmlNormalize.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { unzip } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: [] })

// PIR-110, PIR-111, PIR-168, PIR-171, PIR-172 (changed 30 Nov 2026) and PIR-190 (TC-PIR-249…TC-PIR-256; KB-232, KB-233):
// the text of the team's template read whatever program saved it — other prefixes, the default namespace, Strict Open XML,
// attributes and spaces in the tags, placeholders split over runs, groups, mc:AlternateContent, placeholders placed by the
// layout, slide files named out of order — by the upload check, the HTML deck and the .pptx alike; runs of different
// sizes in one paragraph; the Template check report. Synthetic templates only (e2e/deckTemplate.mjs, option variant).
const review = { author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveValue: 'No', movePi: '', mode: 'Discuss during Meeting', reviewMode: 'Discuss during Meeting', remarks: '', fields: [], text: '' }
const meeting = { pi: 'PI 26.4', builtAt: '30 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: [{ id: 201, title: 'Lab rig upgrade', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review }], settings: { ...shownSettings(), orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', author: 'Rita Gomez' } }
const sectionsOf = (html) => [...html.matchAll(/<section class="slide slide-([\w-]+)( tpl tpl-(\w+))?"[^>]*aria-label="\d+ of \d+: ([^"]*)">([\s\S]*?)<\/section>/g)].map((found) => ({ template: found[3] ?? '', html: found[5] }))
const visible = (html) => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'")
const styleOf = (html) => /<style>([\s\S]*?)<\/style>/.exec(html)[1]
const rules = (style, classes) => classes.split(/\s+/).map((name) => new RegExp(`\\.slide \\.${name}\\{([^}]*)\\}`).exec(style)?.[1] ?? '').join(';')
// The box (the classes of its div class="sh …") of the template shape whose text holds `text`.
const boxOf = (html, section, text) => { const found = [...section.html.matchAll(/<div class="sh ([^"]+)"[^>]*>((?:(?!<div class="sh )[\s\S])*)/g)].find((entry) => visible(entry[2]).includes(text)); assert.ok(found, `a shape with ${text}`); return rules(styleOf(html), found[1]) }
async function deckOf(variant) {
  const bytes = syntheticDeckTemplate({ variant })
  const check = await checkDeckTemplate(bytes, 'team-template.pptx')
  const drawn = await meetingLook(meeting, bytes)
  const html = await buildMeetingHtml(meeting, drawn.look)
  const files = await unzip((await buildMeetingPptx(meeting, bytes)).bytes)
  const slides = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort(([a], [b]) => Number(/\d+/.exec(a)[0]) - Number(/\d+/.exec(b)[0])).map(([, data]) => new TextDecoder().decode(data))
  const sections = sectionsOf(html)
  return { check, drawn, html, slides, sections, feature: sections.find((entry) => entry.template === 'feature'), title: sections.find((entry) => entry.template === 'title') }
}
const pptxText = (xml) => [...xml.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map((match) => match[1]).join('|')
// The three readers agree: the upload check finds the placeholders, the HTML deck and the .pptx show the text filled.
function assertRead(deck, label) {
  assert.deepEqual(deck.check.problems, [], label)
  assert.ok(!deck.check.warnings.some((warning) => /has no placeholder/.test(warning)), `${label}: ${deck.check.warnings.join(' ')}`)
  assert.deepEqual(deck.check.unknown, ['Mystery'], `${label}: the unknown placeholder of the Title found`)
  assert.ok(deck.feature, `${label}: the Feature slide drawn from the template`)
  for (const text of ['#201 Lab rig upgrade', 'Tools · Rita Gomez · Active', 'Calibrate first', 'Vendor late']) assert.ok(visible(deck.feature.html).includes(text), `${label}: ${text} in the HTML deck — ${visible(deck.feature.html)}`)
  assert.ok(visible(deck.title.html).includes('PI 26.4 Review'), `${label}: the Title in the HTML deck`)
  const all = deck.slides.map(pptxText).join('\n')
  for (const text of ['#201 Lab rig upgrade', 'Tools · Rita Gomez · Active', 'PI 26.4 Review', 'Thank you · Example Quality Org · PI 26.4']) assert.ok(all.includes(text), `${label}: ${text} in the .pptx`)
  assert.doesNotMatch(all, /\{(?:FeatureTitle|Epic|PITitle|Learnings|OrgName)\}/, `${label}: no known placeholder left in the .pptx`)
}

test('PIR-111: text saved with other prefixes, in the default namespace or with attributes and spaces in its tags is read by the upload check, the HTML deck and the .pptx (TC-PIR-249)', async () => {
  for (const variant of ['prefix', 'default', 'attributes']) assertRead(await deckOf(variant), variant)
  // The .pptx is written in the canonical spelling: a: / p: / r:, the other namespace that used "a" renamed.
  const prefixed = await deckOf('prefix')
  assert.match(prefixed.slides[0], /^<\?xml[^>]*\?>\s*<p:sld xmlns:ns0="urn:example:other" xmlns:a="http:\/\/schemas\.openxmlformats\.org\/drawingml\/2006\/main" xmlns:r="[^"]+" xmlns:p="http:\/\/schemas\.openxmlformats\.org\/presentationml\/2006\/main">/)
  assert.doesNotMatch(prefixed.slides.join(''), /<\/?(?:d|pr):/)
  assert.doesNotMatch(prefixed.slides.join(''), /xmlns:a="urn:example:other"/, 'the other namespace bound to "a" is renamed')
})

test('PIR-111: a Strict Open XML template — its namespaces, relationship types and a position in inches — is read and drawn like a Transitional one (TC-PIR-250)', async () => {
  const deck = await deckOf('strict')
  assertRead(deck, 'strict')
  assert.match(boxOf(deck.html, deck.feature, 'Tools · Rita Gomez'), /^left:48px;top:136\.5px;width:1184px;height:52\.5px/, 'x="0.5in" is 457200 EMU: 48 px on the canvas')
  assert.doesNotMatch(deck.slides.join(''), /purl\.oclc\.org|conformance=/, 'the .pptx is Transitional')
  assert.match(deck.slides.join(''), /<a:off x="457200" y="1300000"\/>/)
})

test('PIR-111: a placeholder split over runs marked by the spell check is filled in the run where it starts — the bold label before it keeps its own look (TC-PIR-251)', async () => {
  const deck = await deckOf('split')
  assertRead(deck, 'split')
  assert.ok(visible(deck.feature.html).includes('Feature title: Lab rig upgrade'))
  const feature = deck.slides.find((xml) => xml.includes('Feature title: '))
  assert.match(feature, /<a:r><a:rPr lang="en-US" sz="1400" b="1"\/><a:t>Feature title: <\/a:t><\/a:r><a:r><a:rPr lang="en-US" sz="1400"\/><a:t>Lab rig upgrade<\/a:t><\/a:r><\/a:p>/, 'the label bold, the value in the look of the run where {FeatureTitle} starts (the spell-check mark gone)')
  assert.doesNotMatch(feature, /err="1"/)
})

test('PIR-168: text in groups (with their transforms), in mc:AlternateContent and in placeholders placed by the layout is drawn where PowerPoint draws it and filled in the .pptx (TC-PIR-252)', async () => {
  const groups = await deckOf('groups')
  assertRead(groups, 'groups')
  assert.match(boxOf(groups.html, groups.feature, 'Tools · Rita Gomez'), /^left:48px;top:136\.5px;width:1184px;height:52\.5px/, 'the inner group scaled by the outer one')
  const alternate = await deckOf('alternate')
  assertRead(alternate, 'alternate')
  assert.equal(visible(alternate.feature.html).split('Tools · Rita Gomez').length, 2, 'one branch drawn (the Fallback: the Choice needs p14)')
  const altSlide = alternate.slides.find((xml) => xml.includes('mc:AlternateContent'))
  assert.equal(pptxText(altSlide).split('Tools · Rita Gomez').length, 3, 'both branches filled in the .pptx (PowerPoint shows one)')
  const inherited = await deckOf('inherited')
  assertRead(inherited, 'inherited')
  assert.match(boxOf(inherited.html, inherited.feature, 'Placed by the layout: Discuss during Meeting'), /^left:48px;top:482\.9px;width:1184px;height:52\.5px/, 'the layout’s position')
  const body = /<p:sp>(?:(?!<p:sp>)[\s\S])*?Placed by the layout[\s\S]*?<\/p:sp>/.exec(inherited.slides.join(''))[0]
  assert.match(body, /<a:bodyPr><a:normAutofit(?: fontScale="\d+" lnSpcReduction="\d+")?\/><\/a:bodyPr>/, 'shrink on overflow from the layout’s box')
})

test('PIR-111: the layout slides are taken in the order of presentation.xml, not by their file names (TC-PIR-253)', async () => {
  const deck = await deckOf('shuffled')
  assertRead(deck, 'shuffled')
  assert.deepEqual(deck.check.report.map((entry) => [entry.role, entry.slide]), [['Title', 1], ['Person divider', 2], ['Feature', 3], ['Closing', 5]])
  assert.ok(pptxText(deck.slides[0]).startsWith('PI 26.4 Review'), 'the Title first')
  assert.equal(deck.sections.at(-1).template, 'closing')
})

test('PIR-168 (KB-233): runs of different sizes in one paragraph — each run its own size, the line as high as its largest run, no first line hidden; the .pptx keeps the sizes and shrinks the text for its largest run (TC-PIR-254)', async () => {
  const deck = await deckOf('titleSizes')
  const style = styleOf(deck.html)
  const shape = /<div class="sh ([^"]+)"><div class="tb ([^"]+)"><p class="([^"]+)"><span class="([^"]+)">Program Increment PI 26\.4 Review<\/span><br><span class="([^"]+)">Synthetic Review Line<\/span><\/p><\/div><\/div>/.exec(deck.title.html)
  assert.ok(shape, deck.title.html)
  const size = (classes) => Number(/font-size:([\d.]+)px/.exec(rules(style, classes))[1])
  const [small, large, paragraph] = [size(shape[4]), size(shape[5]), size(shape[3])]
  assert.ok(small < large / 2, `the 20 pt run (${small}px) and the run of 48 pt from the layout (${large}px)`)
  assert.equal(paragraph, small, 'the paragraph’s own size is its smallest run: each line is as high as its largest run')
  assert.match(rules(style, shape[2]), /justify-content:safe flex-end/, 'bottom-anchored as the layout says, the first line never pushed out of view')
  const box = Number(/height:([\d.]+)px/.exec(rules(style, shape[1]))[1])
  assert.ok((small + large) * 1.2 < box, 'the two lines fit the layout’s box once shrunk')
  assert.match(templateStyle, /\.tpl \.sh\{[^}]*overflow:visible/)
  assert.match(templateStyle, /\.tpl \.tb\{[^}]*overflow:visible/)
  const xml = /<p:sp>(?:(?!<p:sp>)[\s\S])*?Program Increment[\s\S]*?<\/p:sp>/.exec(deck.slides[0])[0]
  assert.match(xml, /<a:normAutofit fontScale="(\d+)"/, 'shrunk for the 48 pt line')
  assert.match(xml, /<a:r><a:rPr lang="en-US" sz="2000"\/><a:t>Program Increment PI 26\.4 Review<\/a:t><\/a:r><a:br><a:rPr lang="en-US" sz="2000" dirty="0"\/><\/a:br><a:r><a:rPr lang="en-US" dirty="0"\/><a:t>Synthetic Review Line<\/a:t><\/a:r>/, 'each run keeps its size')
  // fillSlideXml on its own: a run without a size takes its placeholder's inherited size for the shrink.
  const layout = '<p:sldLayout><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="10"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="6000000" cy="700000"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/><a:lstStyle><a:lvl1pPr><a:defRPr sz="4800"/></a:lvl1pPr></a:lstStyle></p:txBody></p:sp></p:spTree></p:cSld></p:sldLayout>'
  const slide = '<p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="body" idx="10"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en-US" sz="2000"/><a:t>{PI}</a:t></a:r><a:br/><a:r><a:rPr lang="en-US"/><a:t>Line two</a:t></a:r></a:p></p:txBody></p:sp></p:spTree>'
  const scale = (inherit) => Number(/fontScale="(\d+)"/.exec(fillSlideXml(slide, { PI: 'PI 26.4' }, undefined, inherit))?.[1] ?? 100000)
  assert.ok(scale({ layout }) < 100000, 'shrunk: the second line is 48 pt')
  assert.equal(scale(undefined), 100000, 'without the layout the box is not known: no shrink')
})

test('PIR-190: the Template check — per template slide used the shapes, text boxes, table cells, paragraphs with text, the placeholders recognised and unknown, and structure notes, never the slide’s own text (TC-PIR-255)', async () => {
  const report = (await checkDeckTemplate(syntheticDeckTemplate({ variant: 'prefix' }), 'x.pptx')).report
  assert.deepEqual(report.map(({ role, slide, shapes, textBoxes, tableCells, paragraphs }) => ({ role, slide, shapes, textBoxes, tableCells, paragraphs })), [
    { role: 'Title', slide: 1, shapes: 4, textBoxes: 4, tableCells: 0, paragraphs: 4 },
    { role: 'Person divider', slide: 2, shapes: 4, textBoxes: 3, tableCells: 0, paragraphs: 3 },
    { role: 'Feature', slide: 3, shapes: 6, textBoxes: 5, tableCells: 2, paragraphs: 7 },
    { role: 'Closing', slide: 5, shapes: 1, textBoxes: 1, tableCells: 0, paragraphs: 1 },
  ])
  assert.deepEqual(report[0].known, ['PITitle', 'OrgName', 'QMS', 'Author', 'Dept', 'Date', 'ScrumMaster'])
  assert.deepEqual(report[0].unknown, ['Mystery'])
  assert.deepEqual(report[0].notes, ['Prefixes: d: (DrawingML), pr: (PresentationML)', 'Strict Open XML: no'])
  assert.deepEqual(report[2].notes, ['Prefixes: d: (DrawingML), pr: (PresentationML)', 'Strict Open XML: no', '1 placeholder placed by the layout or master', '1 placeholder split over several runs'])
  const notesOf = async (variant, role = 'Feature') => (await checkDeckTemplate(syntheticDeckTemplate({ variant }), 'x.pptx')).report.find((entry) => entry.role === role).notes
  assert.ok((await notesOf('strict')).includes('Strict Open XML: yes'))
  assert.ok((await notesOf('default'))[0].includes('the default namespace'))
  assert.ok((await notesOf('groups')).includes('2 groups'))
  assert.ok((await notesOf('alternate')).includes('1 AlternateContent (1 Fallback used)'))
  assert.ok((await notesOf('inherited')).includes('2 placeholders placed by the layout or master'))
  assert.ok((await notesOf('split')).includes('3 runs marked by the spell check'))
  assert.ok((await notesOf('attributes')).some((note) => /^\d+ text tags with attributes or spaces$/.test(note)))
  // Never the slide's text: only counts, placeholder names and the file's prefixes.
  const all = JSON.stringify(await Promise.all(['prefix', 'strict', 'attributes', 'titleSizes'].map(async (variant) => (await checkDeckTemplate(syntheticDeckTemplate({ variant, look: true }), 'x.pptx')).report)))
  for (const text of ['Thank you', 'Scrum Master', 'Author:', 'Fixed subtitle', 'Group ', 'In the PI', 'Program Increment', 'Synthetic Review Line', 'Move:']) assert.ok(!all.includes(text), text)
  // A refused file is not read further: no report.
  assert.deepEqual((await checkDeckTemplate(syntheticDeckTemplate({ doctype: true }), 'x.pptx')).report, [])
  // No text found: zero paragraphs (the panel's notice).
  const empty = (await checkDeckTemplate(syntheticDeckTemplate({ variant: 'emptyFeature' }), 'x.pptx')).report.find((entry) => entry.role === 'Feature')
  assert.equal(empty.paragraphs, 0)
})

test('PIR-111: the spelling of a part is normalised by one linear scan of untrusted text — renamed prefixes, quotes, CDATA, character references, mc: prefix lists; a part that is not well formed is kept as it is (TC-PIR-256)', () => {
  const DML = 'http://schemas.openxmlformats.org/drawingml/2006/main'
  const done = normalizeXml(`<x:sp xmlns:x="http://purl.oclc.org/ooxml/presentationml/main" xmlns:t="${DML}" xmlns:a="urn:example:other" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:o="urn:example:ext" mc:Ignorable="o a"><x:txBody>\n  <t:p >\n <t:r><t:rPr lang='en-US' b="true"/><t:t xml:space="preserve"> <![CDATA[{Feat<ure]]>&#x7D;&#0;</t:t></t:r></t:p><a:x a:y="1"/></x:txBody></x:sp>`)
  assert.equal(done.xml, `<p:sp xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="${DML}" xmlns:ns0="urn:example:other" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:o="urn:example:ext" mc:Ignorable="o ns0"><p:txBody><a:p><a:r><a:rPr lang="en-US" b="1"/><a:t xml:space="preserve"> {Feat&lt;ure}&#0;</a:t></a:r></a:p><ns0:x ns0:y="1"/></p:txBody></p:sp>`)
  assert.deepEqual({ ...done.info }, { dml: ['t'], pml: ['x'], strict: true, tagExtras: 2, cdata: 2, scanned: true })
  for (const broken of ['<a:p><a:r></a:p>', '<a:p attr=1/>', '<a:p a="1', '<!DOCTYPE x><a:p/>', '<a:p></a:q>']) assert.deepEqual(normalizeXml(broken), { xml: broken, info: { dml: [], pml: [], strict: false, tagExtras: 0, cdata: 0, scanned: false } }, broken)
  // Large input stays linear (no catastrophic backtracking): 200,000 tags with attributes and spaces.
  const big = `<a:txBody xmlns:a="${DML}">${'<a:p ><a:r  b = "1" ><a:t>x</a:t></a:r></a:p>'.repeat(200_000)}</a:txBody>`
  // Measured as the growth from 50,000 to 200,000 tags, not against a wall-clock limit (a busy CI runner or parallel
  // tests made a fixed 5 s limit fail at random): a linear scan takes about 4 times as long, catastrophic backtracking
  // many times more. CPU time of this process, so other processes do not count.
  const quarter = `<a:txBody xmlns:a="${DML}">${'<a:p ><a:r  b = "1" ><a:t>x</a:t></a:r></a:p>'.repeat(50_000)}</a:txBody>`
  const cpu = (run) => { const before = process.cpuUsage(); run(); const used = process.cpuUsage(before); return (used.user + used.system) / 1000 }
  normalizeXml(quarter)
  const small = Math.max(cpu(() => normalizeXml(quarter)), 20)
  let large = 0
  assert.ok((() => { let scanned = false; large = cpu(() => { scanned = normalizeXml(big).info.scanned }); return scanned })())
  assert.ok(large < small * 12, `200,000 tags took ${Math.round(large)} ms of CPU, 50,000 took ${Math.round(small)} ms: not linear`)
  // mc:AlternateContent: the first understood Choice, else the Fallback, else nothing.
  assert.deepEqual(alternateOf('<mc:AlternateContent><mc:Choice Requires="p14"><p:sp>C</p:sp></mc:Choice><mc:Fallback><p:sp>F</p:sp></mc:Fallback></mc:AlternateContent>'), { xml: '<p:sp>F</p:sp>', use: 'fallback' })
  assert.deepEqual(alternateOf('<mc:AlternateContent><mc:Choice Requires="a"><p:sp>C</p:sp></mc:Choice><mc:Fallback/></mc:AlternateContent>'), { xml: '<p:sp>C</p:sp>', use: 'choice' })
  assert.deepEqual(resolveAlternateContent('<x><mc:AlternateContent><mc:Choice Requires="a14"><p:sp>C</p:sp></mc:Choice></mc:AlternateContent></x>'), { xml: '<x></x>', uses: ['none'] })
})
