// PIR-189, PIR-260 (M10-036; KB-294; SM-642): the one sanitiser for the slide HTML shown in the app. The PI Review Meeting
// deck (src/components/PiMeetingDeck.tsx, with the team's action slides of src/piMeetingActions.ts) shows each
// slide of the meeting's HTML file in a shadow root of the app's own page, so markup there runs with the app's rights
// (localStorage holds the PATs and the Git token). The slide HTML mixes Azure DevOps data, the shared notes file and
// the team's actions file, the records' titles and the team's .pptx template; every text is escaped where the slide is written (piMeeting.ts text()), and this sanitiser
// is the second line behind that escaping: before a slide is shown it is parsed by the browser's own parser (DOMParser,
// an inert document: nothing loads or runs there) and only the elements and attributes the slide writers produce are
// kept (an allow-list); the style sheet keeps only data:image pictures. The nodes are then moved into the shadow root as
// they are (never serialised and parsed again), so what was checked is exactly what is shown.
//
// The allow-list is the markup of piMeeting.ts, piMeetingLayout.ts, piMeetingExec.ts, piMeetingTools.ts,
// piMeetingHtmlTemplate.ts and piMeetingActions.ts (checked against every slide the unit tests build: no element or
// attribute outside it, so a slide looks exactly as before). There is no link, picture, frame or form on a slide and no
// URL attribute at all (pictures are data: URIs in the style sheet), so no href, src, xlink:href or action is kept.

const htmlSpace = 'http://www.w3.org/1999/xhtml', svgSpace = 'http://www.w3.org/2000/svg'
// The attributes every kept element may have; the ARIA of the writers.
const common = ['class', 'title', 'role', 'aria-label', 'aria-hidden']
const tags = (names: string, extra: string[] = []) => names.split(' ').map((name) => [name, new Set([...common, ...extra])] as const)
// HTML elements (in the HTML namespace) and their attributes.
export const slideHtmlTags: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ...tags('header footer span p h1 h2 h3 strong small br dl dt dd ul li table colgroup col thead tbody tfoot tr figure'),
  ...tags('section', ['id', 'aria-roledescription']),
  ...tags('div', ['aria-level']),
  ...tags('button', ['type', 'data-col', 'data-goto']),
  ...tags('th', ['scope', 'colspan', 'aria-sort']),
  ...tags('td', ['colspan', 'rowspan', 'data-value']),
])
// SVG elements (in the SVG namespace: the charts of the executive slides) and their attributes, names in lower case.
export const slideSvgTags: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ...tags('svg', ['viewbox', 'width', 'height']),
  ...tags('title'),
  ...tags('text', ['x', 'y', 'text-anchor']),
  ...tags('rect', ['x', 'y', 'width', 'height', 'rx', 'fill']),
  ...tags('line', ['x1', 'y1', 'x2', 'y2', 'stroke', 'stroke-width', 'stroke-dasharray']),
  ...tags('circle', ['cx', 'cy', 'r', 'fill', 'stroke', 'stroke-width']),
  ...tags('polyline', ['points', 'fill', 'stroke', 'stroke-width']),
])
// Text-level HTML elements that are not on a slide but are harmless as text: removed, their (checked) content kept, so a
// text stays readable. Every other element that is not kept — script, style, iframe, object, embed, link, meta, base,
// form, img, template, math, an SVG element not listed … — is removed with everything in it.
const unwrapped = new Set('a abbr b bdi bdo cite code data del dfn em font i ins kbd mark q s samp sub sup time u var'.split(' '))

// The parts of the DOM the sanitiser uses (a browser's Node; the unit tests give it a small tree of their own).
interface SlideNode { nodeType: number; childNodes: ArrayLike<SlideNode> & Iterable<SlideNode>; remove(): void }
interface SlideElement extends SlideNode { localName: string; namespaceURI: string | null; attributes: ArrayLike<{ name: string }> & Iterable<{ name: string }>; removeAttribute(name: string): void; replaceWith(...nodes: SlideNode[]): void }

// Sanitise the children of a parsed tree in place: comments and other non-element nodes but text removed, each element
// kept (allow-list, by namespace), unwrapped or removed, each kept element's attributes outside its list removed — every
// on* attribute and every style or URL attribute among them (the on* test also stands on its own).
export function sanitizeSlideTree(parent: SlideNode): void {
  for (const node of [...parent.childNodes]) {
    if (node.nodeType === 3) continue
    if (node.nodeType !== 1) { node.remove(); continue }
    const element = node as SlideElement, name = element.localName.toLowerCase()
    const allowed = element.namespaceURI === htmlSpace ? slideHtmlTags.get(name) : element.namespaceURI === svgSpace ? slideSvgTags.get(name) : undefined
    if (!allowed) {
      if (element.namespaceURI === htmlSpace && unwrapped.has(name)) { sanitizeSlideTree(element); element.replaceWith(...element.childNodes) }
      else element.remove()
      continue
    }
    for (const { name: attribute } of [...element.attributes]) {
      const lower = attribute.toLowerCase()
      if (!allowed.has(lower) || lower.startsWith('on')) element.removeAttribute(attribute)
    }
    sanitizeSlideTree(element)
  }
}

// The slide's style sheet (the meeting file's own, the template's and the frame's): a url() keeps only a data:image
// picture (the template's backgrounds and pictures) — any other URL (javascript:, vbscript:, data: of another type, a
// web address) becomes none; expression(), image-set(), src(), @import, behavior and -moz-binding are made inert.
const urlPattern = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi
export function sanitizeSlideStyle(css: string): string {
  return css
    .replace(urlPattern, (whole, double?: string, single?: string, bare?: string) => /^data:image\/[a-z0-9.+-]+[;,]/i.test((double ?? single ?? bare ?? '').trim()) ? whole : 'none')
    .replace(/(?<![\w-])(?:-webkit-)?(?:expression|image-set|src)\s*\(/gi, 'invalid(')
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(/(?<![\w-])(?:behavior|-moz-binding)\s*:/gi, 'x-removed:')
}

// Show one slide in a shadow root: its style sheet (as text, which cannot become markup) and the stage with the slide's
// sanitised nodes: the same tree as the markup `<style>…</style><div class="stage">…</div>` set as HTML gave before.
export function showSlide(root: ShadowRoot, style: string, html: string): void {
  const parsed = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html')
  sanitizeSlideTree(parsed.body)
  const page = root.ownerDocument, sheet = page.createElement('style'), stage = page.createElement('div')
  sheet.textContent = sanitizeSlideStyle(style)
  stage.className = 'stage'
  stage.append(...parsed.body.childNodes)
  root.replaceChildren(sheet, stage)
}
