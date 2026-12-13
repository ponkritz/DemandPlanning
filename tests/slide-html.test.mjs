import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { sanitizeSlideStyle, sanitizeSlideTree, slideHtmlTags, slideSvgTags } from '../src/slideHtml.ts'
import { buildMeetingHtml, meetingFeatures, meetingStageStyle } from '../src/piMeeting.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { emptyNotes, testingSlides } from '../src/piReviewTesting.ts'
import { slideKindLabel } from '../src/piMeetingSlides.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { escapeHtml } from '../src/standaloneHtml.ts'
import { unzip, zipBytes } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'

// PIR-189, PRT-15 (M10-036; KB-294; TC-PIR-319, TC-PRT-17): the one slide sanitiser (src/slideHtml.ts) that both decks run
// every slide through before it is shown in the app (a shadow root of the app's page). Hostile markup in a Feature title,
// a typed note and a template text — as if its escaping had been missed — loses everything that could run or load;
// the slides the app writes keep every element, attribute and text (they look exactly the same); the style sheet keeps
// only data:image pictures. In the browser the tree comes from DOMParser (an inert document); Node has none, so these
// tests parse with the small HTML tree below (start and end tags, quoted and bare attributes, void and raw-text elements,
// the SVG and MathML namespaces, comments) — enough for the writers' markup and the hostile cases. The browser itself
// is checked end to end in e2e/pi-deck-hostile-text.e2e.mjs. Synthetic data only.

const htmlSpace = 'http://www.w3.org/1999/xhtml', svgSpace = 'http://www.w3.org/2000/svg', mathSpace = 'http://www.w3.org/1998/Math/MathML'
const voids = new Set('area base br col embed hr img input link meta source track wbr'.split(' '))
const rawText = new Set('script style textarea title xmp iframe noembed noframes noscript'.split(' '))
class TreeNode {
  constructor(nodeType) { this.nodeType = nodeType; this.parent = null; this.childNodes = [] }
  remove() { if (!this.parent) return; this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 1); this.parent = null }
  append(node) { node.remove(); node.parent = this; this.childNodes.push(node) }
  replaceWith(...nodes) {
    const parent = this.parent, at = parent.childNodes.indexOf(this)
    for (const node of nodes) node.remove()
    parent.childNodes.splice(at, 1, ...nodes)
    for (const node of nodes) node.parent = parent
    this.parent = null
  }
}
class TreeElement extends TreeNode {
  constructor(localName, namespaceURI, attributes) { super(1); this.localName = localName; this.namespaceURI = namespaceURI; this.attributes = attributes }
  removeAttribute(name) { this.attributes = this.attributes.filter((attribute) => attribute.name !== name) }
}
const textNode = (value) => Object.assign(new TreeNode(3), { value })
const commentNode = (value) => Object.assign(new TreeNode(8), { value })
function parse(html) {
  const root = new TreeElement('body', htmlSpace, []), open = [root]
  const token = /<!--[\s\S]*?(?:-->|$)|<[!?][^>]*>|<\/([A-Za-z][^\s/>]*)[^>]*>|<([A-Za-z][^\s/>]*)((?:\s+[^\s/>=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g
  let at = 0
  for (let found = token.exec(html); found; found = token.exec(html)) {
    const top = open.at(-1)
    if (found.index > at) top.append(textNode(html.slice(at, found.index)))
    at = token.lastIndex
    if (found[1]) { const name = found[1].toLowerCase(), depth = open.findLastIndex((element) => element.localName.toLowerCase() === name); if (depth > 0) open.length = depth; continue }
    if (!found[2]) { top.append(commentNode(found[0])); continue }
    const name = found[2], lower = name.toLowerCase(), space = lower === 'svg' ? svgSpace : lower === 'math' ? mathSpace : top.namespaceURI
    const attributes = [...found[3].matchAll(/([^\s/>=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((part) => ({ name: space === htmlSpace ? part[1].toLowerCase() : part[1], value: part[2] ?? part[3] ?? part[4] ?? '' }))
    const element = new TreeElement(space === htmlSpace ? lower : name, space, attributes)
    top.append(element)
    if (space === htmlSpace && rawText.has(lower)) {
      const end = new RegExp(`</${lower}\\b[^>]*>`, 'ig')
      end.lastIndex = at
      const close = end.exec(html)
      element.append(textNode(html.slice(at, close ? close.index : html.length)))
      at = close ? end.lastIndex : html.length
      token.lastIndex = at
      continue
    }
    if (found[4] && space !== htmlSpace) continue
    if (!(space === htmlSpace && voids.has(lower))) open.push(element)
  }
  if (at < html.length) open.at(-1).append(textNode(html.slice(at)))
  return root
}
const serialize = (node) => node.nodeType === 3 ? node.value : node.nodeType === 8 ? node.value
  : `<${node.localName}${node.attributes.map((attribute) => ` ${attribute.name}="${attribute.value}"`).join('')}>${node.childNodes.map(serialize).join('')}${node.namespaceURI === htmlSpace && voids.has(node.localName) ? '' : `</${node.localName}>`}`
const inner = (root) => root.childNodes.map(serialize).join('')
const sanitized = (html) => { const root = parse(html); sanitizeSlideTree(root); return root }
const elements = (node) => node.nodeType === 1 ? [node, ...node.childNodes.flatMap(elements)] : []
const textOf = (node) => node.nodeType === 3 ? node.value : node.nodeType === 1 ? node.childNodes.map(textOf).join('') : ''
// Nothing executable left: no element outside the allow-list (so no script, frame, object, link, form, picture …), no
// on* handler, no URL attribute, no style attribute, no comment.
function assertInert(root, where) {
  for (const element of elements(root).slice(1)) {
    const list = element.namespaceURI === htmlSpace ? slideHtmlTags : element.namespaceURI === svgSpace ? slideSvgTags : new Map()
    assert.ok(list.has(element.localName.toLowerCase()), `${where}: <${element.localName}> is not on the allow-list`)
    for (const { name } of element.attributes) {
      assert.ok(!/^on/i.test(name), `${where}: ${name} on <${element.localName}>`)
      assert.ok(!/^(?:href|src|srcset|srcdoc|xlink:href|action|formaction|style|data|poster|background)$/i.test(name), `${where}: ${name} on <${element.localName}>`)
    }
  }
  const comments = (node) => node.nodeType === 8 || (node.nodeType === 1 && node.childNodes.some(comments))
  assert.ok(!comments(root), `${where}: a comment is left`)
}

// The hostile parts, as the finding names them; each would run script if it were set as HTML in the app.
const hostile = '<img src=x onerror=alert(1)> <a href="javascript:alert(2)">link</a> <svg onload=alert(3)><rect onclick=alert(4) width="1" height="1"></rect></svg> <script>alert(5)</script>'
const hostileTitle = `Lab rig ${hostile} upgrade`, hostileNote = `Ask for testers ${hostile} now`, hostileTemplateText = `Fixed subtitle ${hostile} here`

test('M10-036: hostile markup loses every element and attribute that could run or load — img onerror, a javascript: link, svg onload, script (TC-PIR-319)', () => {
  const cases = {
    'img onerror': '<img src=x onerror=alert(1)>',
    'javascript: link': '<a href="javascript:alert(1)">Open</a>',
    'svg onload': '<svg onload=alert(1) viewBox="0 0 10 10"><rect onclick="alert(2)" x="1" fill="#000"></rect></svg>',
    script: '<p>a<script>alert(1)</script>b</p>',
    'the other dangerous elements': '<iframe src="javascript:alert(1)"></iframe><object data="x"></object><embed src="x"><link rel="stylesheet" href="x"><meta http-equiv="refresh" content="0;url=javascript:alert(1)"><base href="javascript:/"><form action="javascript:alert(1)"><button formaction="javascript:alert(2)">Go</button></form>',
    'URL attributes and data: URLs': '<a href="vbscript:msgbox(1)">v</a><svg><a xlink:href="javascript:alert(1)"><text x="1">t</text></a><image href="data:text/html,<script>alert(1)</script>"></image></svg><img src="data:image/svg+xml,<svg onload=alert(1)>">',
    'event handlers in any case, style and template': '<div class="x" ONMOUSEOVER="alert(1)" style="background:url(javascript:alert(2))" onfocus=alert(3) tabindex="1">t</div><template><img src=x onerror=alert(1)></template>',
    'foreign content and comments': '<svg><foreignObject><img src=x onerror=alert(1)></foreignObject><style>*{}</style><script>alert(2)</script></svg><math><mi xlink:href="javascript:alert(1)">x</mi></math><!-- <img src=x onerror=alert(1)> -->',
    'style element in a slide': '<p>t</p><style>@import url(javascript:alert(1));</style>',
  }
  for (const [name, html] of Object.entries(cases)) assertInert(sanitized(html), name)
  // What is kept: the text, and the allowed element with its allowed attributes only.
  assert.equal(inner(sanitized(cases['javascript: link'])), 'Open')
  assert.equal(inner(sanitized(cases.script)), '<p>ab</p>')
  assert.equal(inner(sanitized(cases['svg onload'])), '<svg viewBox="0 0 10 10"><rect x="1" fill="#000"></rect></svg>')
  assert.equal(inner(sanitized(cases['event handlers in any case, style and template'])), '<div class="x">t</div>')
  assert.equal(inner(sanitized(cases['the other dangerous elements'])), '')
  assert.equal(inner(sanitized('<p class="a" id="b" title="c">Rita <b>Gomez</b> <em>(owner)</em></p>')), '<p class="a" title="c">Rita Gomez (owner)</p>')
})

// The PI Review Meeting with the hostile title (a Feature from Azure DevOps), the hostile Action (typed into PI Review
// Testing's notes file) and the hostile text in the team template, built by the real slide writers.
const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/sh/${id}`, id, workItemType, title, state: 'Active', assignedTo: 'Rita Gomez', iterationPath: 'p\\PI 26.4', ...extra })
const epic = wi(100, 'Epic', 'Tools')
const rows = [wi(201, 'Feature', hostileTitle, { parentId: 100 }), wi(202, 'Feature', 'Audit plan', { parentId: 100, assignedTo: 'Ken Ito' })].map((item) => ({ item, epic }))
const review = { state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', text: 'Feature Review for PI 26.4\nLearnings of PI 26.4:\n- book the rig early\nStruggles of PI 26.4:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1:\nNo\nReview meeting:\nDiscuss during Meeting' }], capped: false, readAt: '2026-11-26T10:00:00Z' }
const start = '2026-09-01'
const notes = { ...emptyNotes('PI 26.4'), actions: { service: hostileNote }, focus: ['Shorter rig bookings'], items: [{ id: 't-aaaaaaaaaaaa', action: 'Book the rig', owner: 'Rita Gomez', due: '2027-01-15', feature: 201 }] }
const lists = { labels: slideKindLabel, improvements: { label: 'Improvements', one: 'Improvement', rows: [{ title: 'Faster rig booking', status: 'Open', feature: 900 }], total: 1 } }
const meeting = { pi: 'PI 26.4', builtAt: '13 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: meetingFeatures(rows, () => review, builtInFormSetup(), start, 'PI 26.4'), settings: { ...defaultMeetingSettings(), hiddenSlides: [] }, extra: testingSlides(notes, lists) }
async function hostileTemplate() {
  const files = await unzip(syntheticDeckTemplate({ look: true })), decoder = new TextDecoder()
  const slide = decoder.decode(files.get('ppt/slides/slide1.xml'))
  assert.ok(slide.includes('Fixed subtitle'))
  files.set('ppt/slides/slide1.xml', new TextEncoder().encode(slide.replace('Fixed subtitle', escapeHtml(hostileTemplateText))))
  return zipBytes([...files])
}
// The slides of the file: <main> split before each slide (a slide may hold a <section> of its own).
const sectionsOf = (html) => /<main>\n([\s\S]*)\n<\/main>/.exec(html)[1].split(/\n(?=<section class="slide )/)
// An escaping lapse: the escaped hostile text put back as markup wherever it stands as text (between tags).
const lapse = (html, value) => html.split(/(<[^>]*>)/).map((part) => part.startsWith('<') ? part : part.split(escapeHtml(value)).join(value)).join('')

for (const withTemplate of [false, true]) {
  test(`M10-036: the slides with a hostile Feature title, typed note and template text — inert after the sanitiser, the rest of each slide identical (${withTemplate ? 'team template' : 'the deck’s own look'}) (TC-PIR-319, TC-PRT-17)`, async () => {
    const look = withTemplate ? (await meetingLook(meeting, await hostileTemplate())).look : undefined
    const html = await buildMeetingHtml(meeting, look), sections = sectionsOf(html)
    assert.ok(sections.length > 10)
    // The writers escape every text: as built, each slide is already inert, and the sanitiser changes nothing in it.
    for (const section of sections) {
      const root = parse(section), before = inner(root)
      assertInert(sanitized(section), 'as built')
      assert.equal(inner(sanitized(section)), before, 'a slide as the app writes it stays exactly the same')
    }
    const shown = sections.map((section) => textOf(sanitized(section))).join(' ')
    for (const value of [hostileTitle, hostileNote, ...(withTemplate ? [hostileTemplateText] : [])]) assert.ok(shown.replace(/\s+/g, ' ').includes(escapeHtml(value).replace(/\s+/g, ' ')), `the text ${value.slice(0, 20)}… is shown as text`)
    // With the escaping missed for the three sources, the markup would run — and the sanitiser takes it out.
    let lapsed = html
    for (const value of [hostileTitle, hostileNote, hostileTemplateText]) lapsed = lapse(lapsed, value)
    const hostileSections = sectionsOf(lapsed)
    const raw = hostileSections.join('\n')
    assert.ok(raw.includes(hostileTitle) && raw.includes(hostileNote) && (!withTemplate || raw.includes(hostileTemplateText)), 'the hostile markup is in the slides')
    assert.ok(elements(parse(raw)).some((element) => element.attributes.some((attribute) => /^on/.test(attribute.name))), 'unsanitised, the slides hold event handlers')
    for (const [at, section] of hostileSections.entries()) {
      const root = sanitized(section)
      assertInert(root, `slide ${at + 1}`)
      // The words around the markup are still shown.
      if (section.includes(hostileTitle)) assert.match(textOf(root), /Lab rig\s+link\s+upgrade/)
      if (section.includes(hostileNote)) assert.match(textOf(root), /Ask for testers\s+link\s+now/)
      if (section.includes(hostileTemplateText)) assert.match(textOf(root), /Fixed subtitle\s+link\s+here/)
    }
  })
}

test('M10-036: the style sheet keeps data:image pictures and the meeting’s own rules, and loses expression(), javascript:/vbscript:/data: URLs, @import (TC-PIR-319)', async () => {
  // The meeting's style sheet with the template's pictures (data:image/png URIs) is unchanged.
  const look = (await meetingLook(meeting, syntheticDeckTemplate({ look: true }))).look
  const fileStyle = /<style>([\s\S]*?)<\/style>/.exec(await buildMeetingHtml(meeting, look))[1]
  assert.match(fileStyle, /url\(data:image\/png;base64,/)
  const style = meetingStageStyle(fileStyle)
  assert.equal(sanitizeSlideStyle(style), style)
  const plain = meetingStageStyle(/<style>([\s\S]*?)<\/style>/.exec(await buildMeetingHtml(meeting))[1])
  assert.equal(sanitizeSlideStyle(plain), plain)
  // Hostile rules are made inert.
  const bad = [
    '.a{width:expression(alert(1))}', '.b{background:url(javascript:alert(1))}', '.c{background:url("vbscript:msgbox(1)")}', ".d{background:url('data:text/html,<script>alert(1)</script>')}",
    '@import url(https://example.invalid/x.css);', '.e{background:URL( JavaScript:alert(1) )}', '.f{behavior:url(x.htc);-moz-binding:url(x.xml#b)}', '.g{background:image-set("https://example.invalid/x.png" 1x)}', '.h{background:url(https://example.invalid/track.png)}',
  ].join('\n')
  const out = sanitizeSlideStyle(bad)
  assert.ok(!/expression\s*\(|javascript:|vbscript:|data:text|@import|url\(\s*["']?https:|behavior\s*:|-moz-binding\s*:|image-set\(/i.test(out), out)
  assert.equal(sanitizeSlideStyle('.p{background-image:url(data:image/png;base64,iVBORw0KGgo=)}.q{background:url("data:image/jpeg;base64,/9j/")}'), '.p{background-image:url(data:image/png;base64,iVBORw0KGgo=)}.q{background:url("data:image/jpeg;base64,/9j/")}')
})

test('M10-036: every place that shows slide HTML uses the one sanitiser — no innerHTML, outerHTML set, insertAdjacentHTML, srcdoc or dangerouslySetInnerHTML elsewhere in src (TC-PIR-319, TC-PRT-17)', () => {
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).filter((name) => /\.(?:ts|tsx)$/.test(name))
  const setsHtml = /\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML\s*\(|\.srcdoc\s*=|srcDoc=|dangerouslySetInnerHTML|createContextualFragment\s*\(|document\.write\s*\(/
  const found = files.filter((name) => setsHtml.test(readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')))
  assert.deepEqual(found, [])
  for (const name of ['components/PiMeetingDeck.tsx', 'pages/PiReviewTestingPage.tsx']) {
    const source = readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')
    assert.match(source, /import \{ showSlide \} from '\.\.\/slideHtml'/, name)
    assert.match(source, /attachShadow\(\{ mode: 'open' \}\)\s*\n\s*\/\/[^\n]*\n\s*showSlide\(root, `\$\{style\}\$\{frameStyle\}`, html\)/, `${name}: the shadow root is filled by showSlide`)
  }
})
