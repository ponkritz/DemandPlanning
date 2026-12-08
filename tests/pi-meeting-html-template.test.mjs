import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml, isMeetingHtml } from '../src/piMeeting.ts'
import { colourOf, contrast, css, maxPictureBytes, maxPicturesBytes, meetingLook, pictureKind, readableOn, safeFont, themeOf, topElements } from '../src/piMeetingHtmlTemplate.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { unzip, zipBytes } from '../src/xlsx.ts'
import { syntheticDeckTemplate, tinyPng } from '../e2e/deckTemplate.mjs'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: [] })

// PIR-167…PIR-173 (TC-PIR-169…TC-PIR-174): the team's PowerPoint template drawn into the HTML deck — the Title, the person
// dividers, the Feature slides and the closing slide in the template's format, the footer where the template puts it on
// every other slide. Synthetic data and generated templates only.
const review = (move, mode = '') => ({ author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first\nKeep spares', struggles: 'Vendor late', move, moveValue: move, movePi: '', mode, reviewMode: mode, remarks: '', fields: [], text: '' })
const features = [
  { id: 201, title: 'Lab rig upgrade', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review: review('No', 'Discuss during Meeting') },
  { id: 202, title: 'Fixture <script>alert(1)</script> library', epic: 'Tools', epicId: 100, assignedTo: 'Ken Ito <ken.ito@example.com>', state: 'Active', status: 'reviewed', review: review('Yes') },
  { id: 211, title: 'Audit pack', epic: 'Audits', epicId: 110, assignedTo: 'Ken Ito', state: 'Active', status: 'none' },
]
const page = { orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', author: 'Rita Gomez' }
const groups = { teams: [{ name: 'Tools team', short: 'TT', epics: [100] }] }
const meetingOf = (settings = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features, settings: { ...shownSettings(), ...page, ...groups, ...settings } })
const sectionsOf = (html) => [...html.matchAll(/<section class="slide slide-([\w-]+)( tpl tpl-(\w+))?"[^>]*aria-label="\d+ of \d+: ([^"]*)">([\s\S]*?)<\/section>/g)].map((found) => ({ kind: found[1], template: found[3] ?? '', label: found[4], html: found[5] }))
const styleOf = (html) => /<style>([\s\S]*?)<\/style>/.exec(html)[1]
// The CSS declarations of the classes of an element (the HTML deck has only classes, no style attribute).
const rules = (style, classes) => classes.split(/\s+/).map((name) => new RegExp(`\\.slide \\.${name}\\{([^}]*)\\}`).exec(style)?.[1] ?? '').join(';')
const backgroundOf = (html, section) => rules(styleOf(html), /<div class="tbg ([^"]+)"><\/div>/.exec(section.html)[1])
// A template changed part by part (path → new text), as a team would edit it.
async function changed(bytes, edit) {
  const files = await unzip(bytes), decoder = new TextDecoder(), encoder = new TextEncoder()
  for (const [path, change] of Object.entries(edit)) files.set(path, typeof change === 'function' ? encoder.encode(change(decoder.decode(files.get(path)))) : change)
  return zipBytes([...files])
}
const build = async (meeting, template) => { const drawn = await meetingLook(meeting, template); return { ...drawn, html: await buildMeetingHtml(meeting, drawn.look) } }

test('PIR-167: the background of each template slide — the slide’s own picture, gradient or colour, else its layout’s, else its master’s (TC-PIR-169)', async () => {
  const { html, notes } = await build(meetingOf(), syntheticDeckTemplate({ look: true }))
  assert.deepEqual(notes, [])
  const sections = sectionsOf(html)
  const title = sections[0], divider = sections.find((entry) => entry.template === 'divider'), feature = sections.find((entry) => entry.template === 'feature'), closing = sections.at(-1)
  assert.equal(title.template, 'title')
  assert.match(backgroundOf(html, title), /background-image:url\(data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+\);background-size:100% 100%/, 'slide 1: its own picture, as a data: URI')
  assert.equal(backgroundOf(html, divider), 'background:linear-gradient(180deg,#1f3864 0%,#8b1e3f 100%)', 'slide 2: its own gradient (theme colours tx2 → accent1)')
  assert.equal(backgroundOf(html, feature), 'background:#f4f1ea', 'slide 3 has none: its master’s colour')
  assert.equal(closing.template, 'closing')
  assert.equal(backgroundOf(html, closing), 'background:#1f3864', 'the closing slide: its own fill')
  // The layout's background wins over the master's for a slide without one.
  const layoutBg = await changed(syntheticDeckTemplate({ look: true }), { 'ppt/slideLayouts/slideLayout1.xml': (xml) => xml.replace('<p:cSld>', '<p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="accent2"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>') })
  const fromLayout = await build(meetingOf(), layoutBg)
  assert.equal(backgroundOf(fromLayout.html, sectionsOf(fromLayout.html).find((entry) => entry.template === 'feature')), 'background:#ed7d31')
  // A reference to the theme's background fills, with its colour.
  const bgRef = await changed(syntheticDeckTemplate({ look: true }), { 'ppt/slideMasters/slideMaster1.xml': (xml) => xml.replace(/<p:bg>[\s\S]*?<\/p:bg>/, '<p:bg><p:bgRef idx="1001"><a:schemeClr val="accent6"/></p:bgRef></p:bg>') })
  const fromRef = await build(meetingOf(), bgRef)
  assert.equal(backgroundOf(fromRef.html, sectionsOf(fromRef.html).find((entry) => entry.template === 'feature')), 'background:#70ad47')
  // The master's own shapes (an accent bar) on every template slide; its placeholders are not drawn.
  for (const section of [title, divider, feature, closing]) assert.match(rules(styleOf(html), /<div class="sh ([^"]+)"><\/div>/.exec(section.html)[1]), /^left:0px;top:0px;width:20px;height:720px;background:#8b1e3f$/)
})

test('PIR-168: theme colours and fonts, the colour map and modifiers, positions scaled to the canvas, text readable on its background (TC-PIR-170)', async () => {
  const theme = themeOf(new TextDecoder().decode((await unzip(syntheticDeckTemplate({ look: true }))).get('ppt/theme/theme1.xml')))
  assert.equal(theme.major, 'Georgia')
  assert.equal(theme.minor, 'Verdana')
  assert.equal(theme.colours.accent1, '8B1E3F')
  assert.equal(theme.colours.dk1, '000000', 'a system colour by its last colour')
  const map = { tx1: 'dk1', bg1: 'lt1' }
  assert.equal(css(colourOf('<a:schemeClr val="tx1"/>', theme, map)), '#000000')
  assert.equal(css(colourOf('<a:schemeClr val="bg1"/>', theme, { ...map, bg1: 'dk2' })), '#1f3864', 'through the colour map')
  assert.equal(css(colourOf('<a:schemeClr val="accent1"><a:lumMod val="50000"/></a:schemeClr>', theme, map)), '#460f1f')
  assert.equal(css(colourOf('<a:srgbClr val="ffffff"><a:alpha val="50000"/></a:srgbClr>', theme, map)), 'rgba(255,255,255,0.5)')
  assert.equal(colourOf('<a:srgbClr val="ZZZ"/>', theme, map), undefined, 'not #rrggbb: no colour')
  assert.equal(css(readableOn({ r: 31, g: 56, b: 100, a: 1 }, theme)), '#ffffff')
  assert.ok(contrast({ r: 0, g: 0, b: 0, a: 1 }, { r: 255, g: 255, b: 255, a: 1 }) > 20)
  const { html } = await build(meetingOf(), syntheticDeckTemplate({ look: true }))
  const style = styleOf(html), sections = sectionsOf(html)
  // The Feature slide's title placeholder: its place from the master (12192000 × 6858000 EMU → 1280 × 720 px), the
  // master's title style (bold, accent1, the theme's major font, the HTML deck's fonts after it).
  const feature = sections.find((entry) => entry.template === 'feature' && entry.label.startsWith('#201'))
  // KB-229: the title placeholder is the slide's heading (role="heading", level 2).
  const titleBox = /<div class="sh ([^"]+)" role="heading" aria-level="2"><div class="tb [^"]+"><p class="[^"]+"><span class="([^"]+)">#201 Lab rig upgrade<\/span>/.exec(feature.html)
  assert.equal(rules(style, titleBox[1]), 'left:48px;top:31.5px;width:1184px;height:94.5px')
  assert.match(rules(style, titleBox[2]), /^font-family:"Georgia",system-ui,[^;]+;font-size:18\.7px;color:#8b1e3f;font-weight:700$/)
  // A text box: the minor font; the Learnings as one paragraph per line on the Learnings colour (PIR-117).
  assert.match(feature.html, /<div class="sh ([^"]+)"><div class="tb [^"]+"><p class="[^"]+"><span class="[^"]+">Calibrate first<\/span><\/p><p class="[^"]+"><span class="[^"]+">Keep spares<\/span><\/p><\/div><\/div>/)
  const learnings = /<div class="sh ([^"]+)"><div class="tb [^"]+"><p class="[^"]+"><span class="([^"]+)">Calibrate first/.exec(feature.html)
  assert.match(rules(style, learnings[1]), /background:#e8f5e9/)
  assert.match(rules(style, learnings[2]), /font-family:"Verdana",system-ui/)
  assert.match(rules(style, /<div class="sh ([^"]+)"><div class="tb [^"]+"><p class="[^"]+"><span class="[^"]+">Vendor late/.exec(feature.html)[1]), /background:#ffee00/, 'a fill set in the template is kept')
  assert.match(feature.html, /<table class="tt [^"]+"><colgroup>/, 'the table of the template')
  // The divider's text inherits a dark colour that does not read on the dark gradient: the theme's light text instead.
  const divider = sections.find((entry) => entry.template === 'divider')
  assert.match(rules(style, /<span class="([^"]+)">Group Ken Ito \(\)<\/span>/.exec(divider.html)[1]), /color:#ffffff/)
  // A colour written on the text itself is kept (KB-174: unless it cannot be read at all there — below 1.5:1).
  const ownColour = (hex) => changed(syntheticDeckTemplate({ look: true }), { 'ppt/slides/slide2.xml': (xml) => xml.replace('<a:rPr lang="en-US" sz="1400"/><a:t>Group', `<a:rPr lang="en-US" sz="1400"><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill></a:rPr><a:t>Group`) })
  const kept = await build(meetingOf(), await ownColour('F0E0C0'))
  assert.match(rules(styleOf(kept.html), /<span class="([^"]+)">Group Ken Ito \(\)<\/span>/.exec(kept.html)[1]), /color:#f0e0c0/)
  const lost = await build(meetingOf(), await ownColour('102030'))
  assert.match(rules(styleOf(lost.html), /<span class="([^"]+)">Group Ken Ito \(\)<\/span>/.exec(lost.html)[1]), /color:#ffffff/, 'a dark colour on the dark gradient: the theme’s light text')
  // Groups, picture placement and connectors parse as top-level elements.
  assert.equal(topElements('<p:sp>a</p:sp><p:grpSp><p:sp>b</p:sp><p:pic>c</p:pic></p:grpSp><p:cxnSp/>').length, 3)
})

test('PIR-171: the Title and the closing slide keep the template’s fixed text in its order, with the placeholders filled as in the .pptx; dividers and Feature slides in the deck’s plan (TC-PIR-171)', async () => {
  const { html } = await build(meetingOf(), syntheticDeckTemplate({ look: true }))
  const sections = sectionsOf(html)
  const textOf = (section) => [...section.html.matchAll(/<span class="[^"]+">([^<]*)<\/span>/g)].map((found) => found[1])
  assert.deepEqual(textOf(sections[0]), ['PI 26.4 Review', 'Example Quality Org · QMS  · {Mystery}', 'Author: Rita Gomez · Dept:  · 29 Nov 2026', 'Scrum Master Rita Gomez', 'Quality &amp; Compliance · Fixed subtitle'])
  assert.equal(sections[0].label, 'PI 26.4 Review')
  assert.doesNotMatch(sections[0].html, /<footer/, 'no footer on the Title')
  assert.deepEqual(textOf(sections.at(-1)), ['Thank you · Example Quality Org · PI 26.4'])
  assert.doesNotMatch(sections.at(-1).html, /<footer/, 'no footer on the closing slide')
  assert.ok(!html.includes('Ignored extra slide'), 'slide 4 of five is ignored')
  // The sections per person (PIR-158): a divider from slide 2, then the person's Feature slides from slide 3.
  const plan = sections.filter((entry) => entry.template === 'divider' || entry.template === 'feature').map((entry) => `${entry.template}: ${entry.label}`)
  assert.deepEqual(plan, ['divider: Ken Ito', 'feature: #202 Fixture <script>alert(1)</script> library'.replace(/</g, '&lt;').replace(/>/g, '&gt;'), 'divider: Rita Gomez', 'feature: #201 Lab rig upgrade'])
  // PIR-166: without groups the same sections per person — a divider per person, then their Feature slides.
  const plain = sectionsOf((await build(meetingOf({ teams: [] }), syntheticDeckTemplate({ look: true }))).html)
  assert.deepEqual(plain.filter((entry) => entry.template === 'divider' || entry.template === 'feature').map((entry) => `${entry.template}: ${entry.label}`), plan)
  assert.ok(plain.filter((entry) => entry.template === 'feature').every((entry) => entry.kind === 'team'))
  // PIR-106: a hidden kind stays hidden; the closing slide stays last.
  const hidden = sectionsOf((await build(meetingOf({ hiddenSlides: ['team', 'agenda'] }), syntheticDeckTemplate({ look: true }))).html)
  assert.ok(!hidden.some((entry) => entry.template === 'divider' || entry.kind === 'agenda'))
  assert.equal(hidden.at(-1).template, 'closing')
  // A template of three slides: no closing slide.
  assert.notEqual(sectionsOf((await build(meetingOf(), syntheticDeckTemplate({ look: true, slides: 3 }))).html).at(-1).template, 'closing')
})

test('PIR-169: the footer where the template puts it, on every slide but the Title and the closing slide; a template slide with its own {SlideNo} keeps its own (TC-PIR-172)', async () => {
  const { html } = await build(meetingOf({ footer: 'Internal' }), syntheticDeckTemplate({ look: true }))
  const style = styleOf(html), sections = sectionsOf(html), total = sections.length
  const summary = sections.find((entry) => entry.kind === 'summary')
  assert.equal(summary.template, '', 'the other slides keep the HTML deck’s own look')
  assert.match(summary.html, /<header class="t\d"/)
  const footer = /<footer class="tf"><span class="slide-number ([^"]+)">(\d+) \/ (\d+)<\/span><span class="footer-text ([^"]+)">Internal<\/span><span class="footer-org ([^"]+)">Example Quality Org<\/span><\/footer>/.exec(summary.html)
  assert.ok(footer, 'n / N, the footer text and the Org name')
  assert.equal(Number(footer[3]), total)
  assert.match(rules(style, footer[1]), /^left:1049\.9px;top:671\.9px;width:178\.5px;height:31\.5px;display:flex;[^]*text-align:right;font-family:"Verdana"[^;]*;font-size:18\.7px;color:#1f3864$/, 'at the master’s slide-number placeholder, in its style')
  assert.match(rules(style, footer[5]), /^left:48px;top:671\.9px;width:524\.9px;height:31\.5px;/, 'the Org name at the footer placeholder')
  assert.match(sections.find((entry) => entry.template === 'feature').html, /<footer class="tf">/, 'a Feature slide without its own footer gets it')
  assert.doesNotMatch(sections.find((entry) => entry.template === 'divider').html, /<footer/, 'slide 2 has its own {SlideNo} of {SlideCount}')
  assert.match(sections.find((entry) => entry.template === 'divider').html, />\d+ of \d+<\/span>/)
  // A layout and master without footer placeholders: the corners of the HTML deck.
  const corners = await changed(syntheticDeckTemplate({ look: true }), { 'ppt/slideMasters/slideMaster1.xml': (xml) => xml.replace(/<p:sp><p:nvSpPr><p:cNvPr id="\d+" name="(?:sldNum|ftr) \d+"\/>[\s\S]*?<\/p:sp>/g, ''), 'ppt/slideLayouts/slideLayout1.xml': (xml) => xml.replace(/<p:sp><p:nvSpPr><p:cNvPr id="\d+" name="(?:sldNum|ftr) \d+"\/>[\s\S]*?<\/p:sp>/g, '') })
  const plain = await build(meetingOf(), corners)
  const cornerFooter = /<footer class="tf"><span class="slide-number ([^"]+)">/.exec(sectionsOf(plain.html).find((entry) => entry.kind === 'summary').html)
  assert.match(rules(styleOf(plain.html), cornerFooter[1]), /^left:48px;top:676px;width:200px;height:28px;/)
})

test('PIR-170, PIR-172: the template as untrusted input — text escaped and scrubbed, no template markup, only PNG / JPEG / GIF pictures within the caps, safe font names, the policy unchanged; without a template or with one that cannot be used, the deck’s own look (TC-PIR-173)', async () => {
  const hostile = await changed(syntheticDeckTemplate({ look: true }), {
    'ppt/slides/slide1.xml': (xml) => xml.replace('Fixed subtitle', 'Fixed &lt;img src=x onerror=alert(1)&gt; contact quality.lead@example.com').replace('<a:rPr lang="en-US" sz="1400" b="1"/>', '<a:rPr lang="en-US" sz="1400" b="1"><a:latin typeface="Evil&quot;;}body{display:none"/></a:rPr>'),
    'ppt/theme/theme1.xml': (xml) => xml.replace('typeface="Georgia"', 'typeface="Georgia}*{x:url(https://example.com/x)"'),
  })
  const { html, notes } = await build(meetingOf(), hostile)
  assert.deepEqual(notes, [])
  assert.ok(html.includes('Fixed &lt;img src=x onerror=alert(1)&gt; contact [email]'), 'template text escaped, the e-mail address taken out')
  assert.doesNotMatch(html, /<img|<a:|<p:|onerror=alert\(1\)>|<script>alert/, 'no template markup and no injected element')
  assert.ok(html.includes('#202 Fixture &lt;script&gt;alert(1)&lt;/script&gt; library'))
  assert.doesNotMatch(styleOf(html), /Evil|https:|example\.com/, 'unsafe font names are left out (the HTML deck’s fonts instead)')
  assert.doesNotMatch(html, /ken\.ito@example\.com/)
  assert.equal(safeFont('Segoe UI'), 'Segoe UI')
  assert.equal(safeFont('A"B'), undefined)
  assert.ok(await isMeetingHtml(html), 'the file’s policy unchanged: a meeting file of this version')
  assert.doesNotMatch(html, / style="/, 'no style attribute: positions are classes of the hashed style sheet')
  // Pictures: by their first bytes, within the caps.
  assert.equal(pictureKind(tinyPng), 'image/png')
  assert.equal(pictureKind(new TextEncoder().encode('<svg onload=alert(1)>')), undefined)
  assert.equal(maxPictureBytes, 512 * 1024)
  assert.equal(maxPicturesBytes, 2 * 1024 * 1024)
  const svg = await changed(syntheticDeckTemplate({ look: true }), { 'ppt/media/image2.png': new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>') })
  const left = await build(meetingOf(), svg)
  assert.deepEqual(left.notes, ['A picture of the template is not a PNG, JPEG or GIF (e.g. EMF or SVG): it is left out of the HTML deck.'])
  assert.doesNotMatch(left.html, /svg\+xml|<svg xmlns/)
  const big = new Uint8Array(maxPictureBytes + 1); big.set(tinyPng)
  const large = await build(meetingOf(), await changed(syntheticDeckTemplate({ look: true }), { 'ppt/media/image2.png': big }))
  assert.match(large.notes[0], /larger than 512 KB: it is left out of the HTML deck/)
  const web = await build(meetingOf(), await changed(syntheticDeckTemplate({ look: true }), { 'ppt/slides/slide1.xml': (xml) => xml.replace('<a:blip r:embed="rId3"/>', '<a:blip r:link="rId7"/>') }))
  assert.match(web.notes.join(' '), /linked on the web: it is left out/)
  assert.doesNotMatch(web.html, /https?:\/\//)
  // Without a template: nothing changes.
  const before = await buildMeetingHtml(meetingOf())
  assert.doesNotMatch(before, /class="slide [^"]*tpl|class="tf"/)
  // A template that fails the checks: the deck's own look and a note (the .pptx refuses it, PIR-112).
  const refused = await meetingLook(meetingOf(), syntheticDeckTemplate({ look: true, doctype: true }))
  assert.equal(refused.look, undefined)
  assert.match(refused.notes[0], /^The PowerPoint template cannot be used for the HTML deck \(.*DOCTYPE.*\): it has its own look\.$/)
  const broken = await meetingLook(meetingOf(), new TextEncoder().encode('not a zip'))
  assert.equal(broken.look, undefined)
  assert.match(broken.notes[0], /not a PowerPoint/)
})

test('PIR-173: the HTML deck stays within its size — one copy of each picture however many slides use it (TC-PIR-174)', async () => {
  const many = Array.from({ length: 30 }, (_, at) => ({ ...features[0], id: 300 + at, title: `Feature ${at}`, assignedTo: at % 2 ? 'Ken Ito' : 'Rita Gomez' }))
  const meeting = { ...meetingOf(), features: many }
  const { html } = await build(meeting, syntheticDeckTemplate({ look: true }))
  assert.equal([...html.matchAll(/data:image\/png;base64/g)].length, 1, 'the picture is one class of the style sheet')
  assert.equal(sectionsOf(html).filter((entry) => entry.template === 'feature').length, 30)
})

// PIR-170 (PM-58; TC-PIR-246): each part of a template the HTML deck leaves out gives its own note — a picture missing
// from the file, pictures over 2 MB in all, a shape it cannot draw, ink, a chart (or SmartArt or object), a picture on the
// web — and the rest of the template is still drawn. The parts are added to the closing slide (slide 5) — the template
// checks refuse them on the layout slides (1–3) — and the web picture to the master.
test('PIR-170 (PM-58): what the HTML deck leaves out of a template is named, one note each — a missing picture, the 2 MB of pictures in all, an undrawable shape, ink, a chart, a web picture (TC-PIR-246)', async () => {
  const pic = (id, rel) => `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip ${rel}/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${id * 10000}" y="100000"/><a:ext cx="500000" cy="500000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  // part: the closing slide, or the master (drawn under every template slide) for a web picture — a closing slide that
  // links a picture on the web is left out as a whole (PIR-160), as the upload says.
  const closing = (shapes, rels = [], part = 'ppt/slides/slide5.xml') => changed(syntheticDeckTemplate({ look: true }), {
    [part]: (xml) => xml.replace('</p:spTree>', `${shapes}</p:spTree>`),
    [part.replace(/([^/]+)$/, '_rels/$1.rels')]: (xml) => xml.replace('</Relationships>', `${rels.map(([id, to, external]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${to}"${external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`),
  })
  const pictures = (html) => [...html.matchAll(/data:image\/png;base64,/g)].length
  const plain = await build(meetingOf(), syntheticDeckTemplate({ look: true }))
  assert.deepEqual(plain.notes, [])
  const cases = [
    ['a picture missing from the file', pic(81, 'r:embed="rIdM"'), [['rIdM', '../media/missing.png']], 'A picture of the template is missing: it is left out of the HTML deck.'],
    ['a shape without a fallback', '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="p14"><p:sp/></mc:Choice></mc:AlternateContent>', [], 'A shape of the template that the HTML deck cannot draw is left out.'],
    ['ink', '<p:contentPart r:id="rIdInk"/>', [], 'Ink of the template is left out of the HTML deck.'],
    ['a chart', '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="82" name="Chart"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="0" y="0"/><a:ext cx="100000" cy="100000"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rIdC"/></a:graphicData></a:graphic></p:graphicFrame>', [], 'A chart, SmartArt or object of the template is left out of the HTML deck.'],
    ['a picture on the web', pic(83, 'r:link="rIdW"'), [['rIdW', 'https://pictures.example.invalid/logo.png', true]], 'A picture of the template is linked on the web or missing: it is left out of the HTML deck.', 'ppt/slideMasters/slideMaster1.xml'],
  ]
  for (const [name, shapes, rels, note, part] of cases) {
    const drawn = await build(meetingOf(), await closing(shapes, rels, part))
    assert.deepEqual(drawn.notes, [note], name)
    assert.ok(drawn.look, `${name}: the template is still used`)
    assert.equal(sectionsOf(drawn.html).at(-1).template, 'closing', `${name}: the closing slide is still drawn`)
    assert.equal(pictures(drawn.html), pictures(plain.html), `${name}: the other pictures kept`)
    assert.doesNotMatch(drawn.html, /example\.invalid|<mc:|<p:|<c:/, `${name}: nothing of the part in the file`)
  }
  // Five different 500 KB pictures (each under the 512 KB of one picture): the first four fit in the 2 MB of all
  // pictures, the fifth is left out with the note — once.
  const big = (at) => { const bytes = new Uint8Array(500 * 1024); bytes.set(tinyPng); bytes[bytes.length - 1] = at + 1; return bytes }
  const five = await changed(await closing([1, 2, 3, 4, 5].map((at) => pic(90 + at, `r:embed="rIdB${at}"`)).join(''), [1, 2, 3, 4, 5].map((at) => [`rIdB${at}`, `../media/big${at}.png`])), Object.fromEntries([1, 2, 3, 4, 5].map((at) => [`ppt/media/big${at}.png`, big(at)])))
  const capped = await build(meetingOf(), five)
  assert.deepEqual(capped.notes, ['The template\'s pictures are more than 2 MB in all: the rest are left out of the HTML deck.'])
  assert.equal(pictures(capped.html), pictures(plain.html) + 4, 'four of the five pictures')
  assert.equal(4 * 500 * 1024 + tinyPng.length * 2 <= maxPicturesBytes, true, 'the four and the template’s own pictures are within the cap')
})

test('PIR-169, PIR-173: a template picture is named by its alternative text (escaped), else hidden as decoration; title placeholders are headings (TC-PIR-235)', async () => {
  const pic = (id, descr) => `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}"${descr === undefined ? '' : ` descr="${descr}"`}/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId3"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="100000" y="100000"/><a:ext cx="1000000" cy="500000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  const template = await changed(syntheticDeckTemplate({ look: true }), { 'ppt/slides/slide1.xml': (xml) => xml.replace('</p:spTree>', `${pic(91, 'Team logo &lt;b&gt; &quot;Q&quot; rita.gomez@example.com')}${pic(92)}</p:spTree>`) })
  const { html } = await build(meetingOf(), template)
  const title = sectionsOf(html).find((entry) => entry.template === 'title')
  const named = [...title.html.matchAll(/<div class="pic [^"]+" role="img" aria-label="([^"]*)"><\/div>/g)].map((found) => found[1])
  assert.equal(named.length, 1, 'the picture with alternative text is an image')
  assert.match(named[0], /^Team logo &lt;b&gt; &quot;Q&quot; /, 'escaped like every text')
  assert.doesNotMatch(named[0], /@example\.com/, 'e-mail addresses taken out (PIR-43)')
  assert.equal([...title.html.matchAll(/<div class="pic [^"]+" aria-hidden="true"><\/div>/g)].length, 1, 'the picture without one is decoration')
  assert.ok(await isMeetingHtml(html), 'still a file of this version (the policy and the head unchanged)')
})

test('PM-28: the footer text without a template placeholder reads on the slide’s background — the theme’s light text on a dark divider, the grey only where it reads (TC-PIR-226)', async () => {
  // No footer placeholders, and the divider (a dark gradient) without its own {SlideNo}: it gets the deck's footer.
  const strip = (xml) => xml.replace(/<p:sp><p:nvSpPr><p:cNvPr id="\d+" name="(?:sldNum|ftr) \d+"\/>[\s\S]*?<\/p:sp>/g, '')
  const template = await changed(syntheticDeckTemplate({ look: true }), { 'ppt/slideMasters/slideMaster1.xml': strip, 'ppt/slideLayouts/slideLayout1.xml': strip, 'ppt/slides/slide2.xml': (xml) => xml.replace('{SlideNo} of {SlideCount}', 'Divider') })
  const { html } = await build(meetingOf({ footer: 'Internal' }), template)
  const style = styleOf(html), sections = sectionsOf(html)
  const colourOf = (section) => { const found = /<span class="footer-text ([^"]+)">Internal<\/span>/.exec(section.html); return /color:(#[0-9a-f]{6})/.exec(rules(style, found[1]))[1] }
  const divider = sections.find((entry) => entry.template === 'divider'), feature = sections.find((entry) => entry.template === 'feature'), summary = sections.find((entry) => entry.kind === 'summary')
  assert.match(divider.html, /<footer class="tf">/, 'the divider gets the deck’s footer')
  const hex = (value) => ({ r: parseInt(value.slice(1, 3), 16), g: parseInt(value.slice(3, 5), 16), b: parseInt(value.slice(5, 7), 16), a: 1 })
  assert.notEqual(colourOf(divider), '#6b778a', 'not the fixed grey on the dark divider')
  assert.equal(colourOf(divider), '#ffffff', 'the theme’s light text on the dark gradient')
  assert.equal(colourOf(feature), '#000000', 'the grey reads only 4.0:1 on the cream Feature slide (#f4f1ea): the theme’s dark text')
  assert.ok(contrast(hex(colourOf(feature)), hex('#f4f1ea')) >= 4.5)
  assert.equal(colourOf(summary), '#6b778a', 'the grey on the deck’s own white slides')
  const number = /<span class="slide-number ([^"]+)">/.exec(divider.html)[1]
  assert.match(rules(style, number), /color:#ffffff/, 'the slide number in the corner too')
})
