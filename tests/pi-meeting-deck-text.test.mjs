import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml, meetingStageStyle, meetingStyle } from '../src/piMeeting.ts'
import { contrast, meetingLook, neededContrast, surfaceOf } from '../src/piMeetingHtmlTemplate.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { unzip, zipBytes } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: [] })

// KB-173, KB-174 (TC-PIR-188, TC-PIR-189): the text of the PI Review Meeting on screen and in the HTML file — the file's page
// rules reach the slide shown in the app's shadow root, and template text is readable on what it is drawn on (its own
// fill, a navy shape beneath it, a navy table cell). Synthetic data and a generated template only.
const review = { author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveValue: 'No', movePi: '', mode: '', reviewMode: '', remarks: '', fields: [], text: '' }
const meeting = { pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: [{ id: 201, title: 'Lab rig upgrade', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review }], settings: { ...shownSettings(), orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', author: 'Rita Gomez' } }
const build = async (template) => { const drawn = await meetingLook(meeting, template); assert.ok(drawn.look, drawn.notes.join(' ')); return buildMeetingHtml(meeting, drawn.look) }
const styleOf = (html) => /<style>([\s\S]*?)<\/style>/.exec(html)[1]
const rules = (style, classes) => classes.split(/\s+/).map((name) => new RegExp(`\\.slide \\.${name}\\{([^}]*)\\}`).exec(style)?.[1] ?? '').join(';')
// The colour of the span holding a text.
const colourOfText = (html, text) => { const found = new RegExp(`<span class="([^"]+)">${text}</span>`).exec(html); assert.ok(found, `${text} in the file`); return /color:(#[0-9a-f]{6})/.exec(rules(styleOf(html), found[1]))?.[1] }
const rgb = (hex) => ({ r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16), a: 1 })
const navy = rgb('#1f3864')
async function changed(bytes, path, edit) {
  const files = await unzip(bytes), decoder = new TextDecoder()
  files.set(path, new TextEncoder().encode(edit(decoder.decode(files.get(path)))))
  return zipBytes([...files])
}

test('PIR-189, KB-173: the slide shown in the app takes the file’s page rules (font, text colour, light colour scheme) on its stage, and nothing inherited from the app (TC-PIR-188)', () => {
  const style = meetingStageStyle(meetingStyle)
  assert.match(style, /^\.stage\{all:initial;display:block\}/, 'the stage drops what it would inherit from the app first')
  assert.match(style, /\n\.stage\{color-scheme:light\}/, 'html{…} after a line break')
  assert.match(style, /\n\.stage\{margin:0;font:15px\/21px [^}]*color:#1b2430/, 'body{…} after a line break: the file’s text colour')
  assert.doesNotMatch(style.replace(/@media print\{[^\n]*/g, ''), /(^|[{}\s])(html|body)\{/, 'no page rule left that matches nothing in the shadow root')
  assert.equal(meetingStageStyle('body{color:red}p{margin:0}html{x:y}'), '.stage{all:initial;display:block}\n.stage{color:red}p{margin:0}.stage{x:y}')
})

test('PIR-168, KB-174: template text is readable on what it is drawn on — a navy shape beneath a box without fill, a navy table cell, its own colour unless it vanishes there (TC-PIR-189)', async () => {
  assert.deepEqual(surfaceOf('background:#1f3864'), navy)
  assert.deepEqual(surfaceOf('background:linear-gradient(180deg,#000000 0%,#ffffff 100%)'), { r: 128, g: 128, b: 128, a: 1 }, 'a gradient: its average')
  assert.equal(surfaceOf('@k12'), undefined, 'a picture: unknown')
  const html = await build(syntheticDeckTemplate({ look: true, navy: true }))
  // On navy: the theme's light text (white), for text without a colour of its own too.
  assert.equal(colourOfText(html, 'Next steps'), '#ffffff', 'a box without fill on a navy rectangle')
  assert.equal(colourOfText(html, 'Due'), '#ffffff', 'a navy table cell, text without a colour of its own')
  assert.equal(colourOfText(html, 'Status board'), '#ffffff', 'the theme colour bg1 written on the text')
  assert.ok(contrast(rgb(colourOfText(html, 'Owner')), navy) >= 3)
  // A colour written on the text that cannot be read on its fill (white text on the light Learnings box): readable instead.
  const white = await changed(syntheticDeckTemplate({ look: true, navy: true }), 'ppt/slides/slide3.xml', (xml) => xml.replace('<a:r><a:rPr lang="en-US" sz="1400"/><a:t>{Learn</a:t>', '<a:r><a:rPr lang="en-US" sz="1400"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr><a:t>{Learn</a:t>'))
  const learnings = await build(white)
  assert.ok(contrast(rgb(colourOfText(learnings, 'Calibrate first')), rgb('#e8f5e9')) >= 3, 'white on the light Learnings colour: the theme’s dark text')
})

test('PIR-168, PM-45: inherited text needs WCAG AA — 4.5:1, 3:1 for large text (TC-PIR-189)', async () => {
  assert.equal(neededContrast(18.7, false), 4.5)
  assert.equal(neededContrast(18.7, true), 3, 'bold from 18.66 px')
  assert.equal(neededContrast(24, false), 3)
  // Mid-grey text (#808080, about 3.5:1 on the light Learnings colour: enough before, not for AA) at 14 pt (18.7 px): the theme’s dark text.
  const grey = await changed(syntheticDeckTemplate({ look: true }), 'ppt/slideMasters/slideMaster1.xml', (xml) => xml.replace('<p:otherStyle><a:lvl1pPr><a:defRPr sz="1100"><a:solidFill><a:schemeClr val="tx2"/>', '<p:otherStyle><a:lvl1pPr><a:defRPr sz="1100"><a:solidFill><a:srgbClr val="808080"/>'))
  const html = await build(grey)
  const colour = colourOfText(html, 'Calibrate first')
  assert.ok(contrast(rgb(colour), rgb('#e8f5e9')) >= 4.5, `${colour} on the Learnings colour`)
})

test('PIR-168, UX-01: inherited white title text on the layout’s navy band stays white — checked against the band beneath it, not the slide’s light background (TC-PIR-189)', async () => {
  const band = '<p:sp><p:nvSpPr><p:cNvPr id="70" name="Navy band"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="1400000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="tx2"/></a:solidFill></p:spPr></p:sp>'
  let bytes = await changed(syntheticDeckTemplate({ look: true }), 'ppt/slideLayouts/slideLayout1.xml', (xml) => xml.replace('<p:grpSpPr/>', `<p:grpSpPr/>${band}`))
  bytes = await changed(bytes, 'ppt/slideMasters/slideMaster1.xml', (xml) => xml.replace('<p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3200" b="1"><a:solidFill><a:schemeClr val="accent1"/>', '<p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="3200" b="1"><a:solidFill><a:schemeClr val="bg1"/>'))
  const html = await build(bytes)
  assert.equal(colourOfText(html, '#201 Lab rig upgrade'), '#ffffff', 'white on the navy band, as the template has it')
})

test('PIR-168, CR-02: a colour map that points the text at a theme slot the theme does not have is drawn with the usual mapping, not refused with an error (TC-PIR-189)', async () => {
  const odd = await changed(syntheticDeckTemplate({ look: true, navy: true }), 'ppt/slideMasters/slideMaster1.xml', (xml) => xml.replace('tx1="dk1"', 'tx1="dk9"').replace('bg1="lt1"', 'bg1="lt9"'))
  const html = await build(odd)
  assert.match(html, /Calibrate first/)
  assert.equal(colourOfText(html, 'Next steps'), '#ffffff', 'still readable on navy')
})

test('PIR-171: template slides with fixed text only (no placeholder) show that text in the HTML file — the slides shown in the app are those of the file (TC-PIR-189)', async () => {
  let bytes = syntheticDeckTemplate({ look: true, navy: true })
  for (const path of ['ppt/slides/slide1.xml', 'ppt/slides/slide2.xml', 'ppt/slides/slide3.xml']) bytes = await changed(bytes, path, (xml) => xml.replace(/\{Learn<\/a:t><\/a:r><a:r><a:rPr lang="en-US" sz="1400"\/><a:t>ings\}|\{[A-Za-z]+\}/g, 'Fixed words'))
  const html = await build(bytes)
  const sections = [...html.matchAll(/<section class="slide slide-[\w-]+ tpl tpl-(\w+)"[^>]*>([\s\S]*?)<\/section>/g)].map((found) => ({ template: found[1], text: found[2].replace(/<[^>]*>/g, ' ') }))
  for (const kind of ['title', 'divider', 'feature']) {
    const section = sections.find((entry) => entry.template === kind)
    assert.ok(section, kind)
    assert.match(section.text, /Fixed words/, `${kind}: its fixed text`)
    assert.doesNotMatch(section.text, /\{[A-Za-z]+\}/, `${kind}: no placeholder left`)
  }
  assert.match(sections.find((entry) => entry.template === 'feature').text, /Status board[\s\S]*Next steps/)
})
