// PIR-167…PIR-173 The team's PowerPoint template in the HTML deck (product owner, 30 Nov 2026: "The template is applicable
// for the HTML PI Review slide as well." … "group the slides that are being built in HTML: 1. Front Page 2. Last Page
// 3. Divider 4. Feature Slide. For these match with the template format. Rest it can use the format that is there at
// present. Footer to be picked from the template and apply it to all slide in HTML.").
//
// When Storage holds the template (pi-meeting-template.pptx, PIR-110), the HTML deck (Conduct PI Meeting, the copy in
// Git) takes the SAME plan as Download .pptx (deckPlan: the Title, a divider per person, a Feature slide per reviewed
// Feature, the closing slide last — PIR-112, PIR-158…PIR-160) and draws those four kinds from the template slides with
// the placeholders filled exactly as the .pptx fills them (fillSlideXml): the slide's background (its own, else its
// layout's, else its master's — PIR-167), the master's and layout's own shapes and pictures, then the slide's text boxes,
// shapes, pictures and tables at their positions and sizes scaled to the 1280 × 720 canvas, with their fonts (the theme's
// major / minor fonts), sizes, colours (the theme's colour scheme through the colour map), bold, italic, underline,
// alignment, bullets, fills and borders (PIR-168). Every other slide keeps the HTML deck's own look; the footer of every
// slide but the Title and the closing slide is placed where the template's layout puts its slide-number and footer
// placeholders, in their font size and colour (PIR-169).
//
// Untrusted input (SM-415…SM-418): the template is opened with the same checks as for the .pptx (openTemplate: size cap,
// part count, unsafe names, no DOCTYPE / ENTITY, no macros; layoutSlides: no chart, SmartArt, object or web picture on
// the layout slides). Its XML is never put in the DOM and never parsed by a DOM: values are read with fixed patterns and
// the HTML is BUILT here from them — every text through text() (HTML-escaped, e-mail addresses and identity ids taken
// out), every colour a validated #rrggbb (or rgba of numbers), every font name from a fixed character set, every length a
// number this code formats; pictures only PNG, JPEG or GIF recognised by their first bytes, as data: URIs in the style
// sheet, at most 512 KB each and 2 MB in all (PIR-170) — never a link to the web. Positions and pictures are classes of the
// one inline style sheet (allowed by its hash: no style attribute), so the file's Content-Security-Policy is unchanged.
// PIR-190 (KB-232): the template's XML arrives in one spelling (openTemplate → ooxmlNormalize.ts), so a file whose text
// was saved with other prefixes, Strict namespaces or attributes on its tags is drawn with its text; mc:AlternateContent
// shows its first understood mc:Choice, else its mc:Fallback.
// Pure: no DOM, Git or network.
import { text } from './piMeetingText.ts'
import { unescapeXml } from './pptxTemplate.ts'
import { pptxParts } from './pptx.ts'
import { commonValues, deckPlan, elementsRe, fillSlideXml, inheritOf, layoutSlides, openTemplate, relations, relsOf, resolve, typeIs, type Tones, type Values } from './piMeetingPptx.ts'
import { alternateOf } from './ooxmlNormalize.ts'
import { meetingFooter, meetingFooterOrg, meetingSlideTitle, type Meeting, type MeetingLook, type Slide, type TemplatePage } from './piMeeting.ts'
import { defaultMeetingSettings } from './piMeetingSettings.ts'
import { padBottom, padX, slideHeight, slideWidth } from './piMeetingLayout.ts'

// PIR-170: the caps of the pictures put into the HTML deck (it is kept in Git, at most 5 MB, PIR-47).
export const maxPictureBytes = 512 * 1024
export const maxPicturesBytes = 2 * 1024 * 1024
// The fonts used when the template's font is not installed in the browser (the HTML deck's own).
export const fallbackFonts = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif'

const decoder = new TextDecoder()
type Files = Map<string, Uint8Array>
const read = (files: Files, path: string) => { const bytes = files.get(path); return bytes ? decoder.decode(bytes) : '' }
const attr = (tag: string, name: string) => { const found = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return found ? unescapeXml(found[1]) : undefined }
const num = (value: string | undefined, fallback: number) => { const parsed = Number(value); return value != null && value !== '' && Number.isFinite(parsed) ? parsed : fallback }
const px = (value: number) => `${Math.round(value * 10) / 10}px`
const openTag = (xml: string, name: string) => new RegExp(`<${name}\\b[^>]*>`).exec(xml)?.[0]
// The first element <name …/> or <name …>…</name> (not nested in another of the same name).
function element(xml: string, name: string): string | undefined {
  const start = new RegExp(`<${name}(?=[\\s/>])[^>]*?(/?)>`).exec(xml)
  if (!start) return undefined
  if (start[1] === '/') return start[0]
  let depth = 1
  const pattern = new RegExp(`<(/?)${name}(?=[\\s/>])[^>]*?(/?)>`, 'g')
  pattern.lastIndex = start.index + start[0].length
  for (let found = pattern.exec(xml); found; found = pattern.exec(xml)) {
    if (found[2] === '/') continue
    depth += found[1] ? -1 : 1
    if (!depth) return xml.slice(start.index, found.index + found[0].length)
  }
  return undefined
}
const inner = (xml: string | undefined) => xml ? xml.replace(/^<[^>]*>/, '').replace(/<\/[^>]*>$/, '') : ''
// The top-level drawing elements of a shape tree (a group's own elements nest).
const drawingTags = ['p:sp', 'p:pic', 'p:grpSp', 'p:graphicFrame', 'p:cxnSp', 'mc:AlternateContent', 'p:contentPart']
export function topElements(xml: string): string[] {
  const pattern = new RegExp(`<(/?)(${drawingTags.join('|')})(?=[\\s/>])[^>]*?(/?)>`, 'g'), out: string[] = []
  let depth = 0, start = 0, name = ''
  for (let found = pattern.exec(xml); found; found = pattern.exec(xml)) {
    if (found[3] === '/') { if (!depth) out.push(found[0]); continue }
    if (!found[1]) { if (!depth) { start = found.index; name = found[2] } if (found[2] === name || !depth) depth += 1; continue }
    if (found[2] === name) { depth -= 1; if (!depth) out.push(xml.slice(start, found.index + found[0].length)) }
  }
  return out
}
const treeOf = (xml: string) => inner(element(xml, 'p:spTree'))

// ---- colours (PIR-168): the theme's scheme through the colour map, with the usual modifiers ----
export interface Theme { colours: Record<string, string>; major?: string; minor?: string; bgFills: string[] }
const hex6 = (value: string | undefined) => value && /^[0-9A-Fa-f]{6}$/.test(value) ? value.toUpperCase() : undefined
const preset: Record<string, string> = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080' }
export interface Rgba { r: number; g: number; b: number; a: number }
const rgbOf = (hex: string): Rgba => ({ r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16), a: 1 })
function toHsl({ r, g, b }: Rgba) { const R = r / 255, G = g / 255, B = b / 255, max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2; if (max === min) return { h: 0, s: 0, l }; const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min); const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4; return { h: h / 6, s, l } }
function fromHsl(h: number, s: number, l: number, a: number): Rgba {
  if (!s) { const v = Math.round(l * 255); return { r: v, g: v, b: v, a } }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
  const f = (t: number) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p }
  return { r: Math.round(f(h + 1 / 3) * 255), g: Math.round(f(h) * 255), b: Math.round(f(h - 1 / 3) * 255), a }
}
export type ColourMap = Record<string, string>
const defaultMap: ColourMap = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }
// The first colour element of a fragment (srgbClr, schemeClr, sysClr, prstClr), its modifiers applied; phClr: the
// colour of a style reference.
export function colourOf(xml: string | undefined, theme: Theme, map: ColourMap, phClr?: Rgba): Rgba | undefined {
  if (!xml) return undefined
  const found = /<a:(srgbClr|schemeClr|sysClr|prstClr|scrgbClr|hslClr)\b([^>]*?)(\/>|>([\s\S]*?)<\/a:\1>)/.exec(xml)
  if (!found) return undefined
  const [, kind, attrs, , mods = ''] = found, tag = `<x ${attrs}>`
  let base: Rgba | undefined
  if (kind === 'srgbClr') { const value = hex6(attr(tag, 'val')); base = value ? rgbOf(value) : undefined }
  else if (kind === 'sysClr') { const value = hex6(attr(tag, 'lastClr')) ?? (attr(tag, 'val') === 'window' ? 'FFFFFF' : '000000'); base = rgbOf(value) }
  else if (kind === 'prstClr') { const value = preset[attr(tag, 'val') ?? ''] ; base = value ? rgbOf(value) : undefined }
  else if (kind === 'schemeClr') {
    const name = attr(tag, 'val') ?? ''
    if (name === 'phClr') base = phClr
    else { const mapped = map[name] ?? defaultMap[name] ?? name, value = hex6(theme.colours[mapped]); base = value ? rgbOf(value) : undefined }
  }
  if (!base) return undefined
  let colour = { ...base }
  for (const mod of mods.matchAll(/<a:(lumMod|lumOff|tint|shade|alpha)\b[^>]*\bval="(-?\d+)"/g)) {
    const value = Number(mod[2]) / 100000
    if (mod[1] === 'alpha') { colour.a = Math.max(0, Math.min(1, value)); continue }
    if (mod[1] === 'tint') { colour = { r: Math.round(255 - (255 - colour.r) * value), g: Math.round(255 - (255 - colour.g) * value), b: Math.round(255 - (255 - colour.b) * value), a: colour.a }; continue }
    if (mod[1] === 'shade') { colour = { r: Math.round(colour.r * value), g: Math.round(colour.g * value), b: Math.round(colour.b * value), a: colour.a }; continue }
    const hsl = toHsl(colour)
    const l = mod[1] === 'lumMod' ? hsl.l * value : hsl.l + value
    colour = fromHsl(hsl.h, hsl.s, Math.max(0, Math.min(1, l)), colour.a)
  }
  return colour
}
// CR-02: a colour of the theme by its scheme name, never missing — through the colour map, else the usual mapping
// (tx1 → dk1, bg1 → lt1 …), else black or white: a template whose colour map points at a slot its theme does not have
// is drawn, not refused with an error.
export function themeColour(name: string, theme: Theme, map: ColourMap): Rgba {
  const tag = `<a:schemeClr val="${name}"/>`
  return colourOf(tag, theme, map) ?? colourOf(tag, theme, defaultMap) ?? rgbOf(/^(bg|lt)/.test(name) ? 'FFFFFF' : '000000')
}
const clamp255 = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
// A colour as CSS: #rrggbb, or rgba() when it is see-through — only numbers.
export const css = (colour: Rgba) => colour.a < 1 ? `rgba(${clamp255(colour.r)},${clamp255(colour.g)},${clamp255(colour.b)},${Math.round(colour.a * 100) / 100})` : `#${[colour.r, colour.g, colour.b].map((part) => clamp255(part).toString(16).padStart(2, '0')).join('')}`
// WCAG relative luminance and contrast (for the text colour on a filled box without a colour of its own).
const channel = (value: number) => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
export const luminance = (colour: Rgba) => 0.2126 * channel(colour.r) + 0.7152 * channel(colour.g) + 0.0722 * channel(colour.b)
export const contrast = (a: Rgba, b: Rgba) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }

// ---- fonts (PIR-168): only a name from a fixed character set, then the HTML deck's fonts ----
export const safeFont = (value: string | undefined) => value && /^[A-Za-z0-9 ._-]{1,64}$/.test(value.trim()) ? value.trim() : undefined
const fontStack = (name: string | undefined) => name ? `"${name}",${fallbackFonts}` : fallbackFonts

export function themeOf(xml: string): Theme {
  const scheme = element(xml, 'a:clrScheme') ?? ''
  const colours: Record<string, string> = {}
  for (const name of ['dk1', 'lt1', 'dk2', 'lt2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink']) {
    const part = element(scheme, `a:${name}`)
    const value = part && (hex6(/<a:srgbClr\b[^>]*\bval="([^"]+)"/.exec(part)?.[1]) ?? hex6(/<a:sysClr\b[^>]*\blastClr="([^"]+)"/.exec(part)?.[1]) ?? (/<a:sysClr\b[^>]*\bval="window"/.test(part) ? 'FFFFFF' : /<a:sysClr\b/.test(part) ? '000000' : undefined))
    if (value) colours[name] = value
  }
  colours.dk1 ??= '000000'; colours.lt1 ??= 'FFFFFF'; colours.dk2 ??= '1F2937'; colours.lt2 ??= 'E5E7EB'; colours.accent1 ??= '0B5394'
  const fontOf = (name: string) => safeFont(/<a:latin\b[^>]*\btypeface="([^"]*)"/.exec(element(xml, name) ?? '')?.[1])
  const bgList = element(xml, 'a:bgFillStyleLst')
  const bgFills = bgList ? topFills(inner(bgList)) : []
  return { colours, ...(fontOf('a:majorFont') ? { major: fontOf('a:majorFont') } : {}), ...(fontOf('a:minorFont') ? { minor: fontOf('a:minorFont') } : {}), bgFills }
}
const fillNames = ['a:noFill', 'a:solidFill', 'a:gradFill', 'a:blipFill', 'a:pattFill', 'a:grpFill']
function topFills(xml: string): string[] {
  const out: string[] = []
  let rest = xml
  for (;;) {
    const at = fillNames.map((name) => ({ name, index: rest.search(new RegExp(`<${name}(?=[\\s/>])`)) })).filter((entry) => entry.index >= 0).sort((a, b) => a.index - b.index)[0]
    if (!at) return out
    const part = element(rest.slice(at.index), at.name)
    if (!part) return out
    out.push(part)
    rest = rest.slice(at.index + part.length)
  }
}
const colourMapOf = (master: string, ...overrides: string[]): ColourMap => {
  const map: ColourMap = { ...defaultMap }
  const tag = openTag(master, 'p:clrMap')
  if (tag) for (const key of ['bg1', 'tx1', 'bg2', 'tx2']) { const value = attr(tag, key); if (value) map[key] = value }
  for (const xml of overrides) { const over = openTag(xml, 'a:overrideClrMapping'); if (over) for (const key of ['bg1', 'tx1', 'bg2', 'tx2']) { const value = attr(over, key); if (value) map[key] = value } }
  return map
}

// ---- the style sheet: each rule once, as a class (the file's policy allows only its own hashed style sheet) ----
class Sheet {
  private rules = new Map<string, string>()
  readonly pictures = new Map<string, string | null>()
  picturesBytes = 0
  readonly notes = new Set<string>()
  cls(declarations: string): string {
    let name = this.rules.get(declarations)
    if (!name) { name = `k${this.rules.size + 1}`; this.rules.set(declarations, name) }
    return name
  }
  style() { return [...this.rules].map(([declarations, name]) => `.slide .${name}{${declarations}}`).join('\n') }
}

// PIR-170: a picture of the template as a class holding it as a data: URI — PNG, JPEG or GIF by their first bytes only,
// at most 512 KB each and 2 MB in all; anything else is left out with a note.
export function pictureKind(bytes: Uint8Array): string | undefined {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length > 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif'
  return undefined
}
function base64(bytes: Uint8Array) {
  let out = ''
  for (let at = 0; at < bytes.length; at += 0x8000) out += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(out)
}
function pictureClass(sheet: Sheet, files: Files, path: string, size: 'stretch' | 'cover'): string | undefined {
  let name = sheet.pictures.get(path)
  if (name === undefined) {
    const bytes = files.get(path), kind = bytes && pictureKind(bytes)
    if (!bytes) { sheet.notes.add('A picture of the template is missing: it is left out of the HTML deck.'); name = null }
    else if (!kind) { sheet.notes.add('A picture of the template is not a PNG, JPEG or GIF (e.g. EMF or SVG): it is left out of the HTML deck.'); name = null }
    else if (bytes.length > maxPictureBytes) { sheet.notes.add(`A picture of the template is larger than ${maxPictureBytes / 1024} KB: it is left out of the HTML deck.`); name = null }
    else if (sheet.picturesBytes + bytes.length > maxPicturesBytes) { sheet.notes.add(`The template's pictures are more than ${maxPicturesBytes / 1024 / 1024} MB in all: the rest are left out of the HTML deck.`); name = null }
    else { sheet.picturesBytes += bytes.length; name = sheet.cls(`background-image:url(data:${kind};base64,${base64(bytes)})`) }
    sheet.pictures.set(path, name)
  }
  return name ? `${name} ${sheet.cls(size === 'cover' ? 'background-size:cover;background-position:center' : 'background-size:100% 100%')}` : undefined
}

// ---- one part of the template (master, layout or slide) and where its pictures are ----
interface Part { path: string; xml: string; rels: ReturnType<typeof relations> }
const partOf = (files: Files, path: string): Part => ({ path, xml: read(files, path), rels: relations(read(files, relsOf(path))) })
const target = (part: Part, id: string | undefined) => { const rel = part.rels.find((entry) => entry.id === id); return rel && !rel.external ? resolve(part.path, rel.target) : undefined }
// surface: the slide's background colour (a fill or the average of a gradient; none for a picture), for the contrast rule.
// painted (KB-174): the boxes drawn so far on this slide (master, layout, then the slide's own) with the colour each paints
// (undefined: a picture or a fill of unknown colour), so the text of a box without a fill is checked against what is
// drawn beneath it.
interface Painted { left: number; top: number; width: number; height: number; colour?: Rgba }
interface Context { files: Files; sheet: Sheet; theme: Theme; map: ColourMap; sx: number; sy: number; pt: number; layout?: Part; master?: Part; defaults: string; slideNo: number; surface?: Rgba; painted: Painted[] }
// The colour a fill declaration paints: a colour, or the average of a gradient's colours; undefined for a picture or none.
export function surfaceOf(declaration: string | undefined): Rgba | undefined {
  if (!declaration || declaration.startsWith('@')) return undefined
  const colours = [...declaration.matchAll(/#([0-9a-f]{6})\b|rgba\((\d+),(\d+),(\d+),[\d.]+\)/gi)].map((found) => found[1] ? rgbOf(found[1]) : { r: Number(found[2]), g: Number(found[3]), b: Number(found[4]), a: 1 })
  if (!colours.length) return undefined
  const mean = (key: 'r' | 'g' | 'b') => Math.round(colours.reduce((sum, colour) => sum + colour[key], 0) / colours.length)
  return { r: mean('r'), g: mean('g'), b: mean('b'), a: 1 }
}
// What is painted beneath the middle of a box: the last box drawn that holds it ('unknown' for a picture), else nothing.
function beneath(ctx: Context, box: Omit<Painted, 'colour'>): Rgba | 'unknown' | undefined {
  const x = box.left + box.width / 2, y = box.top + box.height / 2
  const found = [...ctx.painted].reverse().find((entry) => x >= entry.left && x <= entry.left + entry.width && y >= entry.top && y <= entry.top + entry.height)
  return found ? found.colour ?? 'unknown' : undefined
}

// A fill as CSS (background), or '' (none) — undefined when the fragment has no fill.
function fillCss(fill: string | undefined, ctx: Context, part: Part, phClr?: Rgba): string | undefined {
  if (!fill) return undefined
  if (/^<a:noFill/.test(fill)) return ''
  if (/^<a:solidFill/.test(fill)) { const colour = colourOf(fill, ctx.theme, ctx.map, phClr); return colour ? `background:${css(colour)}` : '' }
  if (/^<a:pattFill/.test(fill)) { const colour = colourOf(element(fill, 'a:fgClr'), ctx.theme, ctx.map, phClr); return colour ? `background:${css(colour)}` : '' }
  if (/^<a:gradFill/.test(fill)) {
    const stops = [...(element(fill, 'a:gsLst') ?? '').matchAll(/<a:gs\b[^>]*\bpos="(\d+)"[^>]*>([\s\S]*?)<\/a:gs>/g)].map((stop) => ({ at: Math.max(0, Math.min(100, Number(stop[1]) / 1000)), colour: colourOf(stop[2], ctx.theme, ctx.map, phClr) })).filter((stop): stop is { at: number; colour: Rgba } => Boolean(stop.colour)).sort((a, b) => a.at - b.at)
    if (!stops.length) return ''
    if (stops.length === 1) return `background:${css(stops[0].colour)}`
    const list = stops.map((stop) => `${css(stop.colour)} ${Math.round(stop.at)}%`).join(',')
    if (/<a:path\b/.test(fill)) return `background:radial-gradient(circle,${list})`
    const angle = num(attr(openTag(fill, 'a:lin') ?? '', 'ang'), 0) / 60000
    return `background:linear-gradient(${Math.round(angle + 90)}deg,${list})`
  }
  if (/^<a:blipFill/.test(fill)) {
    const path = target(part, attr(openTag(fill, 'a:blip') ?? '', 'r:embed'))
    if (!path) { if (/r:link=/.test(fill)) ctx.sheet.notes.add('A picture of the template is linked on the web: it is left out of the HTML deck.'); return '' }
    const name = pictureClass(ctx.sheet, ctx.files, path, 'stretch')
    return name ? `@${name}` : ''
  }
  return ''
}
// A fill as a class list ('' for none); a picture fill is its picture class.
function fillClass(declaration: string | undefined, ctx: Context) {
  if (!declaration) return ''
  return declaration.startsWith('@') ? declaration.slice(1) : ctx.sheet.cls(declaration)
}

// PIR-167: the background of a part — its own <p:bg> (a fill, or a reference to the theme's background fills).
function backgroundOf(part: Part, ctx: Context): string | undefined {
  const bg = element(part.xml, 'p:bg')
  if (!bg) return undefined
  const bgPr = element(bg, 'p:bgPr')
  if (bgPr) return fillCss(topFills(inner(bgPr))[0], ctx, part) ?? ''
  const ref = openTag(bg, 'p:bgRef')
  if (ref) {
    const idx = num(attr(ref, 'idx'), 0), phClr = colourOf(element(bg, 'p:bgRef'), ctx.theme, ctx.map)
    if (idx >= 1001 && ctx.theme.bgFills[idx - 1001]) {
      const fill = ctx.theme.bgFills[idx - 1001]
      // A picture of the theme's background list is in the theme part: shown as its colour.
      return /^<a:blipFill/.test(fill) ? (phClr ? `background:${css(phClr)}` : '') : fillCss(fill, ctx, part, phClr) ?? ''
    }
    return phClr ? `background:${css(phClr)}` : ''
  }
  return undefined
}

// ---- text (PIR-168) ----
interface Level { algn?: string; rPr?: string; bullet?: string; lnPct?: number; before?: number; marL?: number; indent?: number }
// The level properties lvl{n}pPr of a list style (lstStyle, titleStyle …).
function levelOf(style: string | undefined, lvl: number): Level | undefined {
  if (!style) return undefined
  const pPr = element(style, `a:lvl${lvl}pPr`)
  return pPr ? paragraphProps(pPr) : undefined
}
function paragraphProps(pPr: string): Level {
  const tag = openTag(pPr, '[a-z]+:[A-Za-z0-9]+') ?? ''
  const bullet = /<a:buNone\b/.test(pPr) ? '' : /<a:buChar\b/.test(pPr) ? `char:${attr(openTag(pPr, 'a:buChar') ?? '', 'char') ?? '•'}` : /<a:buAutoNum\b/.test(pPr) ? 'num' : undefined
  const ln = element(pPr, 'a:lnSpc'), before = element(pPr, 'a:spcBef')
  return {
    ...(attr(tag, 'algn') ? { algn: attr(tag, 'algn') } : {}),
    ...(element(pPr, 'a:defRPr') ? { rPr: element(pPr, 'a:defRPr') } : {}),
    ...(bullet !== undefined ? { bullet } : {}),
    ...(ln && /<a:spcPct\b/.test(ln) ? { lnPct: num(attr(openTag(ln, 'a:spcPct') ?? '', 'val'), 100000) / 100000 } : {}),
    ...(before && /<a:spcPts\b/.test(before) ? { before: num(attr(openTag(before, 'a:spcPts') ?? '', 'val'), 0) / 100 } : {}),
    ...(attr(tag, 'marL') != null ? { marL: num(attr(tag, 'marL'), 0) } : {}),
    ...(attr(tag, 'indent') != null ? { indent: num(attr(tag, 'indent'), 0) } : {}),
  }
}
interface RunLook { sz?: number; b?: boolean; i?: boolean; u?: boolean; colour?: Rgba; font?: string }
function runProps(rPr: string | undefined, ctx: Context): RunLook {
  if (!rPr) return {}
  const tag = openTag(rPr, 'a:(?:rPr|defRPr|endParaRPr)') ?? ''
  const fill = topFills(inner(rPr).replace(/<a:ln\b[\s\S]*?<\/a:ln>|<a:ln\b[^>]*\/>/g, ''))[0]
  const colour = fill && /^<a:solidFill/.test(fill) ? colourOf(fill, ctx.theme, ctx.map) : undefined
  const face = attr(openTag(rPr, 'a:latin') ?? '', 'typeface')
  const font = face === '+mj-lt' ? ctx.theme.major ?? '' : face === '+mn-lt' ? ctx.theme.minor ?? '' : face ? safeFont(face) ?? '' : undefined
  const flag = (name: string) => { const value = attr(tag, name); return value == null ? undefined : value === '1' || value === 'true' }
  const u = attr(tag, 'u')
  return { ...(attr(tag, 'sz') ? { sz: num(attr(tag, 'sz'), 1800) / 100 } : {}), ...(flag('b') != null ? { b: flag('b') } : {}), ...(flag('i') != null ? { i: flag('i') } : {}), ...(u != null ? { u: u !== 'none' } : {}), ...(colour ? { colour } : {}), ...(font !== undefined ? { font } : {}) }
}
const merge = (...looks: RunLook[]): RunLook => { const out: RunLook = {}; for (const look of looks) for (const [key, value] of Object.entries(look)) if ((out as Record<string, unknown>)[key] === undefined && value !== undefined) (out as Record<string, unknown>)[key] = value; return out }

// A placeholder: its type and index, and the shapes of the layout and master it takes its place and style from.
interface Placeholder { type: string; idx: string }
const placeholderOf = (shape: string): Placeholder | undefined => { const tag = /<p:ph\b[^>]*\/?>/.exec(element(shape, 'p:nvSpPr') ?? element(shape, 'p:nvPicPr') ?? element(shape, 'p:nvGraphicFramePr') ?? '')?.[0]; return tag ? { type: attr(tag, 'type') ?? 'obj', idx: attr(tag, 'idx') ?? '0' } : undefined }
const masterType = (type: string) => type === 'ctrTitle' ? 'title' : type === 'subTitle' || type === 'obj' ? 'body' : type
function findPlaceholder(xml: string | undefined, ph: Placeholder, byIndex: boolean): string | undefined {
  if (!xml) return undefined
  const shapes = topElements(treeOf(xml)).filter((shape) => /^<p:sp\b/.test(shape))
  const of = shapes.map((shape) => ({ shape, ph: placeholderOf(shape) })).filter((entry): entry is { shape: string; ph: Placeholder } => Boolean(entry.ph))
  if (byIndex && ph.idx !== '0') { const found = of.find((entry) => entry.ph.idx === ph.idx); if (found) return found.shape }
  const type = byIndex ? ph.type : masterType(ph.type)
  return of.find((entry) => (byIndex ? entry.ph.type : masterType(entry.ph.type)) === type)?.shape
}
interface Inherited { layout?: string; master?: string; txStyle?: string }
function inheritedOf(shape: string, ctx: Context): Inherited {
  const ph = placeholderOf(shape)
  const txStyles = element(ctx.master?.xml ?? '', 'p:txStyles') ?? ''
  if (!ph) return { txStyle: element(ctx.defaults, 'p:defaultTextStyle') ?? element(txStyles, 'p:otherStyle') }
  const layout = findPlaceholder(ctx.layout?.xml, ph, true), master = findPlaceholder(ctx.master?.xml, ph, false)
  const type = masterType(ph.type)
  return { ...(layout ? { layout } : {}), ...(master ? { master } : {}), txStyle: element(txStyles, type === 'title' ? 'p:titleStyle' : ['body'].includes(type) ? 'p:bodyStyle' : 'p:otherStyle') }
}
const xfrmOf = (xml: string | undefined) => {
  const spPr = xml && (element(xml, 'p:spPr') ?? element(xml, 'p:grpSpPr'))
  const xfrm = spPr && element(spPr, 'a:xfrm')
  const off = xfrm && openTag(xfrm, 'a:off'), ext = xfrm && openTag(xfrm, 'a:ext')
  if (!xfrm || !off || !ext) return undefined
  const head = openTag(xfrm, 'a:xfrm') ?? ''
  return { x: num(attr(off, 'x'), 0), y: num(attr(off, 'y'), 0), cx: num(attr(ext, 'cx'), 0), cy: num(attr(ext, 'cy'), 0), rot: num(attr(head, 'rot'), 0) / 60000, flipH: attr(head, 'flipH') === '1', flipV: attr(head, 'flipV') === '1' }
}
// A box on the canvas: px from the template's EMU through the group transforms.
interface Transform { ox: number; oy: number; kx: number; ky: number }
const rectOf = (t: Transform, box: { x: number; y: number; cx: number; cy: number }) => ({ left: t.ox + box.x * t.kx, top: t.oy + box.y * t.ky, width: Math.max(0, box.cx * t.kx), height: Math.max(0, box.cy * t.ky) })
const boxClass = (ctx: Context, t: Transform, box: { x: number; y: number; cx: number; cy: number; rot?: number; flipH?: boolean; flipV?: boolean }, flips = false) => {
  const left = t.ox + box.x * t.kx, top = t.oy + box.y * t.ky, width = box.cx * t.kx, height = box.cy * t.ky
  const turns = [box.rot ? `rotate(${Math.round(box.rot * 10) / 10}deg)` : '', flips && box.flipH ? 'scaleX(-1)' : '', flips && box.flipV ? 'scaleY(-1)' : ''].filter(Boolean).join(' ')
  return ctx.sheet.cls(`left:${px(left)};top:${px(top)};width:${px(Math.max(0, width))};height:${px(Math.max(0, height))}${turns ? `;transform:${turns}` : ''}`)
}

// The text of a shape (txBody) as paragraphs of spans — every text through text(); the look from the run, then the
// paragraph's default, the shape's list style, the layout's and master's placeholder, the master's text styles.
// PIR-168: text without a colour of its own (inherited from the layout, master or theme) that reads badly on what is behind
// it (below WCAG AA — 4.5:1, or 3:1 for large text: 24 px, or 18.66 px bold, on the 1280 × 720 slide, PM-45 — against the
// surface it is drawn on, KB-174) takes the theme's dark or light text colour,
// whichever reads better; a colour set on the text itself is kept as written — unless it cannot be read at all there
// (contrast below 1.5:1, e.g. white text on a light Learnings box or the colour of its own fill, KB-174).
export const unreadable = 1.5
// PM-45: the contrast text with an inherited colour needs — WCAG AA, 3:1 for large text.
export const neededContrast = (px: number, bold: boolean) => px >= 24 || (bold && px >= 18.66) ? 3 : 4.5
export function readableOn(surface: Rgba, theme: Theme): Rgba { return [theme.colours.dk1 ?? '000000', theme.colours.lt1 ?? 'FFFFFF'].map((value) => rgbOf(hex6(value) ?? '000000')).sort((a, b) => contrast(b, surface) - contrast(a, surface))[0] }
function textHtml(body: string, inherited: Inherited, ctx: Context, base: { title: boolean; colour?: Rgba; surface?: Rgba }): string {
  const bodyPr = openTag(body, 'a:bodyPr') ?? ''
  const chainBodyPr = [bodyPr, openTag(element(inherited.layout ?? '', 'p:txBody') ?? '', 'a:bodyPr') ?? '', openTag(element(inherited.master ?? '', 'p:txBody') ?? '', 'a:bodyPr') ?? '']
  const pick = (name: string) => chainBodyPr.map((tag) => attr(tag, name)).find((value) => value != null)
  const autofit = openTag(element(body, 'a:bodyPr') ?? '', 'a:normAutofit')
  const scale = autofit ? num(attr(autofit, 'fontScale'), 100000) / 100000 : 1, lineCut = autofit ? num(attr(autofit, 'lnSpcReduction'), 0) / 100000 : 0
  const anchor = pick('anchor') ?? 't'
  const ins = (name: string, fallback: number) => num(pick(name), fallback)
  const boxCls = ctx.sheet.cls(`justify-content:${anchor === 'ctr' ? 'safe center' : anchor === 'b' ? 'safe flex-end' : 'flex-start'};padding:${px(ins('tIns', 45720) * ctx.sy)} ${px(ins('rIns', 91440) * ctx.sx)} ${px(ins('bIns', 45720) * ctx.sy)} ${px(ins('lIns', 91440) * ctx.sx)}${pick('wrap') === 'none' ? ';white-space:nowrap' : ''}`)
  const styles = [element(body, 'a:lstStyle'), element(element(inherited.layout ?? '', 'p:txBody') ?? '', 'a:lstStyle'), element(element(inherited.master ?? '', 'p:txBody') ?? '', 'a:lstStyle'), inherited.txStyle]
  let number = 0
  const paragraphs = [...body.matchAll(elementsRe('a:p'))].map((match) => {
    const paragraph = match[0]
    const own = element(paragraph, 'a:pPr'), ownProps = own ? paragraphProps(own) : {}
    const lvl = Math.min(9, num(attr(own ?? '', 'lvl'), 0) + 1)
    const levels = [ownProps, ...styles.map((style) => levelOf(style, lvl) ?? {})]
    const first = <K extends keyof Level>(key: K) => levels.map((level) => level[key]).find((value) => value !== undefined) as Level[K]
    const defaults = merge(...levels.map((level) => runProps(level.rPr, ctx)))
    const look = (rPr: string | undefined) => {
      const ownColour = runProps(rPr, ctx).colour, value = merge(runProps(rPr, ctx), defaults)
      const size = (value.sz ?? 18) * ctx.pt * scale
      const font = value.font === '' || value.font === undefined ? (base.title ? ctx.theme.major : ctx.theme.minor) : value.font
      let colour = value.colour ?? base.colour ?? themeColour('tx1', ctx.theme, ctx.map)
      if (base.surface && contrast(colour, base.surface) < (ownColour ? unreadable : neededContrast(size, Boolean(value.b)))) colour = readableOn(base.surface, ctx.theme)
      return ctx.sheet.cls(`font-family:${fontStack(font)};font-size:${px(size)};color:${css(colour)}${value.b ? ';font-weight:700' : ''}${value.i ? ';font-style:italic' : ''}${value.u ? ';text-decoration:underline' : ''}`)
    }
    const parts: string[] = []
    // KB-233: each run in its own size (its own, else the paragraph's, the list styles', the layout's and master's); the
    // paragraph's own font size (the strut every line has) is its smallest run, so each line is as high as its largest run.
    let sized = 0, smallest = Infinity
    for (const piece of paragraph.matchAll(new RegExp(`${elementsRe('a:r').source}|<a:br\\b[^>]*?(?:/>|>[\\s\\S]*?</a:br>)|<a:fld\\b[^>]*?/>|<a:fld\\b[\\s\\S]*?</a:fld>`, 'g'))) {
      const value = piece[0]
      if (value.startsWith('<a:br')) { parts.push('<br>'); continue }
      const rPr = element(value, 'a:rPr')
      const content = value.startsWith('<a:fld') && /type="slidenum"/.test(value) ? String(ctx.slideNo) : [...value.matchAll(/<a:t(?:\s[^>]*)?(?<!\/)>([^<]*)<\/a:t>/g)].map((entry) => unescapeXml(entry[1])).join('')
      const runSize = merge(runProps(rPr, ctx), defaults).sz ?? 18
      sized = Math.max(sized, runSize)
      if (content) smallest = Math.min(smallest, runSize)
      parts.push(`<span class="${look(rPr)}">${text(content)}</span>`)
    }
    if (!sized) sized = merge(runProps(element(paragraph, 'a:endParaRPr'), ctx), defaults).sz ?? 18
    const bullet = first('bullet')
    const hasText = parts.some((part) => part !== '<br>' && !/>\s*<\/span>$/.test(part))
    if (bullet === 'num' && hasText) number += 1
    const mark = hasText && bullet ? bullet === 'num' ? `${number}. ` : `${[...bullet.slice(5)][0] ?? '•'} ` : ''
    const algn = first('algn') ?? (base.title ? 'l' : 'l')
    const line = (first('lnPct') ?? 1) * (1 - lineCut) * 1.2
    const marL = first('marL') ?? 0, indent = first('indent') ?? 0
    const pCls = ctx.sheet.cls(`text-align:${algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'just' ? 'justify' : 'left'};line-height:${Math.round(line * 100) / 100};font-size:${px((Number.isFinite(smallest) ? smallest : sized) * ctx.pt * scale)}${first('before') ? `;margin-top:${px(first('before')! * ctx.pt * scale)}` : ''}${marL ? `;padding-left:${px(marL * ctx.sx)}` : ''}${indent ? `;text-indent:${px(indent * ctx.sx)}` : ''}`)
    return `<p class="${pCls}">${mark ? `<span class="${look(element(paragraph, 'a:r') ? element(element(paragraph, 'a:r')!, 'a:rPr') : undefined)}">${text(mark)}</span>` : ''}${parts.join('') || '<br>'}</p>`
  })
  return `<div class="tb ${boxCls}">${paragraphs.join('')}</div>`
}

// A shape's line (border) and fill, from its own properties, else its style references (p:style).
function lineCss(spPr: string, style: string | undefined, ctx: Context): string {
  const ln = element(spPr, 'a:ln')
  if (ln) {
    if (/<a:noFill\b/.test(ln)) return ''
    const colour = colourOf(element(ln, 'a:solidFill'), ctx.theme, ctx.map)
    const width = Math.max(1, num(attr(openTag(ln, 'a:ln') ?? '', 'w'), 12700) * ctx.sx)
    if (colour) return `border:${px(width)} solid ${css(colour)}`
  }
  const ref = style && openTag(style, 'a:lnRef')
  if (ref && num(attr(ref, 'idx'), 0) > 0) { const colour = colourOf(element(style!, 'a:lnRef'), ctx.theme, ctx.map); if (colour) return `border:1px solid ${css(colour)}` }
  return ''
}
function shapeFill(spPr: string, style: string | undefined, ctx: Context, part: Part): string | undefined {
  const own = fillCss(topFills(inner(spPr).replace(/<a:ln\b[\s\S]*?<\/a:ln>|<a:ln\b[^>]*\/>/g, '').replace(/<a:effectLst\b[\s\S]*?<\/a:effectLst>/g, ''))[0], ctx, part)
  if (own !== undefined) return own
  const ref = style && openTag(style, 'a:fillRef')
  if (ref && num(attr(ref, 'idx'), 0) > 0) { const colour = colourOf(element(style!, 'a:fillRef'), ctx.theme, ctx.map); return colour ? `background:${css(colour)}` : undefined }
  return undefined
}
const radiusOf = (spPr: string, width: number, height: number) => { const geom = attr(openTag(spPr, 'a:prstGeom') ?? '', 'prst'); return geom === 'ellipse' ? ';border-radius:50%' : geom === 'roundRect' ? `;border-radius:${px(Math.min(width, height) * 0.1667)}` : '' }

// One drawing element as HTML. placeholders: false for the master and layout (their placeholders are prompts, not shown).
function drawingHtml(xml: string, ctx: Context, part: Part, t: Transform, placeholders: boolean): string {
  // PIR-190: the first mc:Choice this app understands, else the mc:Fallback; without either the shape is left out.
  if (/^<mc:AlternateContent/.test(xml)) { const chosen = alternateOf(xml); if (chosen.use !== 'none') return topElements(chosen.xml).map((child) => drawingHtml(child, ctx, part, t, placeholders)).join(''); ctx.sheet.notes.add('A shape of the template that the HTML deck cannot draw is left out.'); return '' }
  if (/^<p:contentPart/.test(xml)) { ctx.sheet.notes.add('Ink of the template is left out of the HTML deck.'); return '' }
  if (/^<p:grpSp/.test(xml)) {
    const own = element(xml, 'p:grpSpPr') ?? '', xfrm = element(own, 'a:xfrm')
    const off = openTag(xfrm ?? '', 'a:off'), ext = openTag(xfrm ?? '', 'a:ext'), chOff = openTag(xfrm ?? '', 'a:chOff'), chExt = openTag(xfrm ?? '', 'a:chExt')
    let next = t
    if (off && ext && chOff && chExt) {
      const sx = num(attr(chExt, 'cx'), 0) ? num(attr(ext, 'cx'), 0) / num(attr(chExt, 'cx'), 1) : 1, sy = num(attr(chExt, 'cy'), 0) ? num(attr(ext, 'cy'), 0) / num(attr(chExt, 'cy'), 1) : 1
      next = { ox: t.ox + (num(attr(off, 'x'), 0) - num(attr(chOff, 'x'), 0) * sx) * t.kx, oy: t.oy + (num(attr(off, 'y'), 0) - num(attr(chOff, 'y'), 0) * sy) * t.ky, kx: t.kx * sx, ky: t.ky * sy }
    }
    const body = xml.replace(/^<p:grpSp\b[^>]*>/, '').replace(/<\/p:grpSp>$/, '').replace(/^[\s\S]*?<\/p:grpSpPr>|^[\s\S]*?<p:grpSpPr\/>/, '')
    return topElements(body).map((child) => drawingHtml(child, ctx, part, next, placeholders)).join('')
  }
  const ph = placeholderOf(xml)
  if (ph && !placeholders) return ''
  const inherited = inheritedOf(xml, ctx)
  const box = xfrmOf(xml) ?? xfrmOf(inherited.layout) ?? xfrmOf(inherited.master)
  if (/^<p:graphicFrame/.test(xml)) {
    const frame = element(xml, 'p:xfrm'), off = openTag(frame ?? '', 'a:off'), ext = openTag(frame ?? '', 'a:ext')
    const tbl = element(xml, 'a:tbl')
    if (!tbl || !off || !ext) { ctx.sheet.notes.add('A chart, SmartArt or object of the template is left out of the HTML deck.'); return '' }
    return tableHtml(tbl, ctx, part, t, { x: num(attr(off, 'x'), 0), y: num(attr(off, 'y'), 0), cx: num(attr(ext, 'cx'), 0), cy: num(attr(ext, 'cy'), 0) })
  }
  if (!box) return ''
  const spPr = element(xml, 'p:spPr') ?? ''
  if (/^<p:pic/.test(xml)) {
    const blip = openTag(element(xml, 'p:blipFill') ?? '', 'a:blip')
    const path = target(part, attr(blip ?? '', 'r:embed'))
    if (!path) { ctx.sheet.notes.add('A picture of the template is linked on the web or missing: it is left out of the HTML deck.'); return '' }
    const picture = pictureClass(ctx.sheet, ctx.files, path, 'stretch')
    if (picture) ctx.painted.push(rectOf(t, box))
    // KB-229 (PM-81): the picture's alternative text (descr, escaped like every text, PIR-173) names it; without one it is decoration.
    const descr = attr(openTag(element(xml, 'p:nvPicPr') ?? '', 'p:cNvPr') ?? '', 'descr')?.replace(/\s+/g, ' ').trim().slice(0, 300)
    return picture ? `<div class="pic ${boxClass(ctx, t, box, true)} ${picture}"${descr ? ` role="img" aria-label="${text(descr)}"` : ' aria-hidden="true"'}></div>` : ''
  }
  const style = element(xml, 'p:style')
  if (/^<p:cxnSp/.test(xml)) {
    const line = lineCss(spPr, style, ctx)
    if (!line) return ''
    const width = box.cx * t.kx, height = box.cy * t.ky, length = Math.hypot(width, height), angle = Math.atan2(box.flipV ? -height : height, box.flipH ? -width : width) * 180 / Math.PI
    const left = t.ox + box.x * t.kx + width / 2 - length / 2, top = t.oy + box.y * t.ky + height / 2
    return `<div class="ln ${ctx.sheet.cls(`left:${px(left)};top:${px(top)};width:${px(length)};height:0;${line.replace(/^border:/, 'border-top:')};transform:rotate(${Math.round(angle * 10) / 10}deg)`)}"></div>`
  }
  const width = box.cx * t.kx, height = box.cy * t.ky
  const fill = shapeFill(spPr, style, ctx, part) ?? (ph ? shapeFill(element(inherited.layout ?? '', 'p:spPr') ?? '', undefined, ctx, ctx.layout!) : undefined)
  const line = lineCss(spPr, style, ctx)
  const shapeCls = [boxClass(ctx, t, box), fillClass(fill, ctx), line || radiusOf(spPr, width, height) ? ctx.sheet.cls(`${line}${radiusOf(spPr, width, height)}`.replace(/^;/, '')) : ''].filter(Boolean).join(' ')
  const body = element(xml, 'p:txBody')
  const hasText = body && /<a:t(?:\s[^>]*)?>[^<]+<\/a:t>|<a:fld\b/.test(body)
  if (!hasText && !fill && !line) return ''
  // Text on a fill without a colour of its own: the theme's dark or light text, whichever reads better on it. KB-174: the
  // surface is the shape's own fill (a colour, or a gradient's average), else what is drawn beneath the box (a navy
  // rectangle of the layout, say), else the slide's background; none on a picture.
  const rect = rectOf(t, box), below = fill ? undefined : beneath(ctx, rect)
  const fontRef = style && element(style, 'a:fontRef')
  const baseColour = colourOf(fontRef, ctx.theme, ctx.map)
  const surface = fill ? surfaceOf(fill) : below === 'unknown' ? undefined : below ?? ctx.surface
  if (fill) ctx.painted.push({ ...rect, ...(surface ? { colour: surface } : {}) })
  const isTitle = Boolean(ph && masterType(ph.type) === 'title')
  // KB-229 (PM-81): a title placeholder is the slide's heading for assistive technology.
  return `<div class="sh ${shapeCls}"${isTitle && hasText ? ' role="heading" aria-level="2"' : ''}>${hasText ? textHtml(body!, inherited, ctx, { title: isTitle, ...(baseColour ? { colour: baseColour } : {}), ...(surface ? { surface } : {}) }) : ''}</div>`
}
function tableHtml(tbl: string, ctx: Context, part: Part, t: Transform, box: { x: number; y: number; cx: number; cy: number }): string {
  const tblPr = openTag(tbl, 'a:tblPr') ?? '', styled = /<a:tableStyleId>/.test(tbl), firstRow = attr(tblPr, 'firstRow') === '1', banded = attr(tblPr, 'bandRow') === '1'
  const accent = themeColour('accent1', ctx.theme, ctx.map), light = themeColour('lt1', ctx.theme, ctx.map), dark = themeColour('dk1', ctx.theme, ctx.map)
  const cols = [...(element(tbl, 'a:tblGrid') ?? '').matchAll(/<a:gridCol\b[^>]*\bw="(\d+)"/g)].map((match) => Number(match[1]) * t.kx)
  const rows = [...tbl.matchAll(/<a:tr\b[^>]*>[\s\S]*?<\/a:tr>/g)].map((match) => match[0])
  const below = beneath(ctx, rectOf(t, box)), under = below === 'unknown' ? undefined : below ?? ctx.surface
  const tint = (colour: Rgba, share: number): Rgba => ({ r: colour.r + (255 - colour.r) * share, g: colour.g + (255 - colour.g) * share, b: colour.b + (255 - colour.b) * share, a: 1 })
  const html = rows.map((row, at) => {
    const head = styled && firstRow && at === 0
    const height = num(attr(openTag(row, 'a:tr') ?? '', 'h'), 0) * t.ky
    const cells = [...row.matchAll(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>|<a:tc\b[^>]*\/>/g)].map((match) => match[0]).map((cell) => {
      const tag = openTag(cell, 'a:tc') ?? ''
      if (attr(tag, 'hMerge') === '1' || attr(tag, 'vMerge') === '1') return ''
      const tcPr = element(cell, 'a:tcPr') ?? ''
      const own = fillCss(topFills(inner(tcPr).replace(/<a:ln[A-Za-z]*\b[\s\S]*?<\/a:ln[A-Za-z]*>|<a:ln[A-Za-z]*\b[^>]*\/>/g, ''))[0], ctx, part)
      const back = own !== undefined ? own : styled ? `background:${css(head ? accent : tint(accent, banded && at % 2 === 0 ? 0.6 : 0.8))}` : ''
      const span = num(attr(tag, 'gridSpan'), 1), rowSpan = num(attr(tag, 'rowSpan'), 1)
      const colour = head ? light : dark
      // KB-174: the cell's text against the cell's own fill (or the slide beneath it) — the table style's text colour is
      // not read, so a dark cell gets the theme's light text, as the contrast rule does for shapes.
      const surface = back ? surfaceOf(back) : under
      const body = element(cell, 'a:txBody') ?? ''
      const cls = [ctx.sheet.cls(`border:1px solid ${styled ? css(light) : '#bfbfbf'};vertical-align:top;padding:0`), fillClass(back, ctx)].filter(Boolean).join(' ')
      return `<td class="${cls}"${span > 1 ? ` colspan="${Math.min(span, 63)}"` : ''}${rowSpan > 1 ? ` rowspan="${Math.min(rowSpan, 999)}"` : ''}>${body ? textHtml(body, {}, ctx, { title: false, colour, ...(surface ? { surface } : {}) }).replace(/^<div class="tb /, '<div class="tc ') : ''}</td>`
    }).join('')
    return `<tr${height ? ` class="${ctx.sheet.cls(`height:${px(height)}`)}"` : ''}>${cells}</tr>`
  }).join('')
  const colgroup = `<colgroup>${cols.map((width) => `<col class="${ctx.sheet.cls(`width:${px(width)}`)}">`).join('')}</colgroup>`
  return `<table class="tt ${boxClass(ctx, t, { ...box, cy: 0 }).trim()}">${colgroup}<tbody>${html}</tbody></table>`
}

// ---- a template slide as HTML (PIR-167, PIR-168) ----
export interface TemplateFile { files: Files; slides: string[]; closing?: string; presentation: string; size: { cx: number; cy: number } }
function contextFor(file: TemplateFile, slidePath: string, sheet: Sheet, slideNo: number): { ctx: Context; slide: Part } {
  const slide = partOf(file.files, slidePath)
  const layoutPath = slide.rels.filter((rel) => typeIs(rel, 'slideLayout')).map((rel) => resolve(slidePath, rel.target))[0]
  const layout = layoutPath ? partOf(file.files, layoutPath) : undefined
  const masterPath = layout?.rels.filter((rel) => typeIs(rel, 'slideMaster')).map((rel) => resolve(layout.path, rel.target))[0]
  const master = masterPath ? partOf(file.files, masterPath) : undefined
  const themePath = master?.rels.filter((rel) => typeIs(rel, 'theme')).map((rel) => resolve(master.path, rel.target))[0]
  const theme = themeOf(themePath ? read(file.files, themePath) : '')
  const sx = slideWidth / file.size.cx, sy = slideHeight / file.size.cy
  return { slide, ctx: { files: file.files, sheet, theme, map: colourMapOf(master?.xml ?? '', layout?.xml ?? '', slide.xml), sx, sy, pt: 12700 * Math.min(sx, sy), ...(layout ? { layout } : {}), ...(master ? { master } : {}), defaults: file.presentation, slideNo, painted: [] } }
}
// PIR-167: the background — the slide's own, else its layout's, else its master's; white without any.
function backgroundClass(ctx: Context, slide: Part): { cls: string; surface?: Rgba } {
  const of = (declaration: string) => {
    if (declaration.startsWith('@')) return { cls: declaration.slice(1) }
    const colours = [...declaration.matchAll(/#([0-9a-f]{6})/g)].map((match) => rgbOf(match[1]))
    const surface = colours.length ? { r: colours.reduce((sum, colour) => sum + colour.r, 0) / colours.length, g: colours.reduce((sum, colour) => sum + colour.g, 0) / colours.length, b: colours.reduce((sum, colour) => sum + colour.b, 0) / colours.length, a: 1 } : undefined
    return { cls: ctx.sheet.cls(declaration), ...(surface ? { surface } : {}) }
  }
  for (const part of [slide, ctx.layout, ctx.master]) { if (!part) continue; const found = backgroundOf(part, ctx); if (found !== undefined) return of(found || 'background:#ffffff') }
  return of(`background:${css(colourOf('<a:schemeClr val="bg1"/>', ctx.theme, ctx.map) ?? rgbOf('FFFFFF'))}`)
}
const hidesMaster = (xml: string | undefined) => attr(openTag(xml ?? '', 'p:(?:sld|sldLayout)') ?? '', 'showMasterSp') === '0'
// One template slide, its placeholders filled as the .pptx fills them, as HTML built from its parsed values.
export function templateSlideHtml(file: TemplateFile, slidePath: string, filledXml: string, sheet: Sheet, slideNo: number): string {
  const { ctx, slide } = contextFor(file, slidePath, sheet, slideNo)
  const filled: Part = { ...slide, xml: filledXml }
  const root: Transform = { ox: 0, oy: 0, kx: ctx.sx, ky: ctx.sy }
  const background = backgroundClass(ctx, filled)
  if (background.surface) ctx.surface = background.surface
  const layers: string[] = []
  if (!hidesMaster(filledXml)) {
    if (ctx.master && !hidesMaster(ctx.layout?.xml)) layers.push(...topElements(treeOf(ctx.master.xml)).map((xml) => drawingHtml(xml, ctx, ctx.master!, root, false)))
    if (ctx.layout) layers.push(...topElements(treeOf(ctx.layout.xml)).map((xml) => drawingHtml(xml, ctx, ctx.layout!, root, false)))
  }
  layers.push(...topElements(treeOf(filledXml)).map((xml) => drawingHtml(xml, ctx, filled, root, true)))
  return `<div class="tbg ${background.cls}"></div>\n${layers.filter(Boolean).join('\n')}`
}

// ---- the footer of every slide but the Title and the closing slide (PIR-169) ----
export interface FooterPlace { num?: string; org?: string; centre: string }
function footerPlaces(file: TemplateFile, slidePath: string, sheet: Sheet): FooterPlace {
  const { ctx } = contextFor(file, slidePath, sheet, 1)
  const root: Transform = { ox: 0, oy: 0, kx: ctx.sx, ky: ctx.sy }
  const placeOf = (type: string, align: string) => {
    const shape = findPlaceholder(ctx.layout?.xml, { type, idx: '0' }, false) ?? findPlaceholder(ctx.master?.xml, { type, idx: '0' }, false)
    const box = xfrmOf(shape) ?? (shape ? xfrmOf(findPlaceholder(ctx.master?.xml, { type, idx: '0' }, false)) : undefined)
    if (!shape || !box) return undefined
    const inherited: Inherited = { ...(findPlaceholder(ctx.master?.xml, { type, idx: '0' }, false) ? { master: findPlaceholder(ctx.master?.xml, { type, idx: '0' }, false) } : {}), layout: shape, txStyle: element(element(ctx.master?.xml ?? '', 'p:txStyles') ?? '', 'p:otherStyle') }
    const styles = [element(element(shape, 'p:txBody') ?? '', 'a:lstStyle'), element(element(inherited.master ?? '', 'p:txBody') ?? '', 'a:lstStyle'), inherited.txStyle]
    const props = styles.map((style) => levelOf(style, 1) ?? {})
    const run = merge(runProps(element(element(shape, 'p:txBody') ?? '', 'a:rPr'), ctx), ...props.map((level) => runProps(level.rPr, ctx)))
    const algn = props.map((level) => level.algn).find(Boolean) ?? align
    const anchor = attr(openTag(element(shape, 'p:txBody') ?? '', 'a:bodyPr') ?? '', 'anchor') ?? 'ctr'
    return [boxClass(ctx, root, box), sheet.cls(`display:flex;flex-direction:column;justify-content:${anchor === 't' ? 'flex-start' : anchor === 'b' ? 'flex-end' : 'center'};padding:0 ${px(91440 * ctx.sx)};text-align:${algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left'};font-family:${fontStack(run.font || ctx.theme.minor)};font-size:${px((run.sz ?? 12) * ctx.pt)};color:${css(run.colour ?? themeColour('tx1', ctx.theme, ctx.map))}${run.b ? ';font-weight:700' : ''}`)].join(' ')
  }
  const y = slideHeight - padBottom - 32
  const corner = (left: number, width: number, align: string) => [sheet.cls(`left:${px(left)};top:${px(y)};width:${px(width)};height:28px`), sheet.cls(`display:flex;flex-direction:column;justify-content:center;text-align:${align};font-size:12px`)].join(' ')
  const num = placeOf('sldNum', 'r'), org = placeOf('ftr', 'ctr')
  return { ...(num ? { num } : {}), ...(org ? { org } : {}), centre: corner(padX + 220, slideWidth - 2 * padX - 640, 'center') }
}
// PM-28 (changed 30 Nov 2026): the footer text the template has no placeholder for (and the centre text always) in the
// deck's grey where it reads (4.5:1) on the slide's background, else the theme's dark or light text (readableOn) — e.g.
// on a dark divider. A picture background (its colour not known) keeps the grey.
export const footerGrey = '#6b778a'
export function footerColour(surface: Rgba | undefined, theme: Theme): string {
  return !surface || contrast(rgbOf(footerGrey.slice(1)), surface) >= 4.5 ? footerGrey : css(readableOn(surface, theme))
}
export function footerHtml(place: FooterPlace, footer: { slideNo: number; slideCount: number; org: string; centre: string }, sheet: Sheet, colour = footerGrey): string {
  const y = slideHeight - padBottom - 32, tone = sheet.cls(`color:${colour}`)
  const corner = (left: number, width: number, align: string) => [sheet.cls(`left:${px(left)};top:${px(y)};width:${px(width)};height:28px`), sheet.cls(`display:flex;flex-direction:column;justify-content:center;text-align:${align};font-size:12px`)].join(' ')
  return `<footer class="tf"><span class="slide-number ${place.num ?? `${corner(padX, 200, 'left')} ${tone}`}">${footer.slideNo} / ${footer.slideCount}</span>${footer.centre ? `<span class="footer-text ${place.centre} ${tone}">${text(footer.centre)}</span>` : ''}${footer.org ? `<span class="footer-org ${place.org ?? `${corner(slideWidth - padX - 400, 400, 'right')} ${tone}`}">${text(footer.org)}</span>` : ''}</footer>`
}

// The fixed styles of the template slides (classes only, no value from the template).
export const templateStyle = `.slide.tpl{padding:0}
.tpl .tbg,.tpl .sh,.tpl .pic,.tpl .ln,.tpl .tt{position:absolute;margin:0}
.tpl .tbg{inset:0;background-repeat:no-repeat}
.tpl .pic{background-repeat:no-repeat}
.tpl .sh{display:flex;flex-direction:column;overflow:visible;box-sizing:border-box}
.tpl .tb{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:visible;box-sizing:border-box;overflow-wrap:anywhere}
.tpl .tc{display:block;padding:4px 6px;overflow-wrap:anywhere}
.tpl .tb p,.tpl .tc p{margin:0}
.tpl .tt{table-layout:fixed;border-collapse:collapse}
.slide footer.tf{position:absolute;inset:0;display:block;height:auto;margin:0;padding:0;border:0;pointer-events:none;white-space:nowrap}
.slide footer.tf>span{position:absolute;overflow:hidden;text-overflow:ellipsis}
`

// ---- the deck (PIR-167…PIR-173) ----
export interface LookResult { look?: MeetingLook; notes: string[] }
const pageLabel = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&(?:amp|lt|gt|quot|#39);/g, (code) => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" })[code]!).replace(/\s+/g, ' ').trim()
// The HTML deck's slides from the template in Storage: the four kinds drawn from it, every other slide the HTML deck's
// own; a template that cannot be used gives no look and a note (the HTML deck then has its own look, PIR-172).
export async function meetingLook(meeting: Meeting, template: Uint8Array): Promise<LookResult> {
  const opened = await openTemplate(template)
  const cannot = (problems: string[]) => ({ notes: [`The PowerPoint template cannot be used for the HTML deck (${problems.join(' ')}): it has its own look.`] })
  if (!opened.files || opened.problems.length) return cannot(opened.problems.length ? opened.problems : ['it cannot be opened'])
  const layouts = await layoutSlides(opened.files)
  if (layouts.problems.length) return cannot(layouts.problems)
  const presentation = read(opened.files, 'ppt/presentation.xml')
  const size = /<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/.exec(presentation)
  const file: TemplateFile = { files: opened.files, slides: layouts.slides, ...(layouts.closing ? { closing: layouts.closing } : {}), presentation, size: { cx: Number(size?.[1] ?? pptxParts.W) || pptxParts.W, cy: Number(size?.[2] ?? pptxParts.H) || pptxParts.H } }
  const [titlePath, dividerPath, featurePath] = layouts.slides
  const settings = meeting.settings ?? defaultMeetingSettings()
  const tones: Tones = { learnings: settings.learningsColour, struggles: settings.strugglesColour }
  const sheet = new Sheet()
  const plan = deckPlan(meeting)
  const total = plan.length + (file.closing ? 1 : 0)
  const own = (xml: string) => /\{SlideNo\}|\{OrgName\}|<p:ph\b[^>]*type="sldNum"/.test(xml)
  const sources = { title: read(file.files, titlePath), divider: read(file.files, dividerPath), feature: read(file.files, featurePath) }
  const inherits = { title: inheritOf(file.files, titlePath), divider: inheritOf(file.files, dividerPath), feature: inheritOf(file.files, featurePath) }
  const pages: (Slide | TemplatePage)[] = plan.map((entry, at): Slide | TemplatePage => {
    const common = commonValues(meeting, at + 1, total)
    if (entry.from === 'native') return entry.slide
    if (entry.from === 'title') return { template: 'title', kind: 'title', label: meetingSlideTitle(meeting), footer: false, html: templateSlideHtml(file, titlePath, fillSlideXml(sources.title, common, undefined, inherits.title), sheet, at + 1) }
    if (entry.from === 'group') return { template: 'divider', kind: 'team', label: entry.values.AssignedTo ?? entry.values.GroupName ?? '', footer: !own(sources.divider), html: templateSlideHtml(file, dividerPath, fillSlideXml(sources.divider, { ...common, ...entry.values }, undefined, inherits.divider), sheet, at + 1) }
    const values: Values = { ...common, ...entry.values }
    return { template: 'feature', kind: entry.kind ?? 'team', label: `#${values.FeatureId} ${values.FeatureTitle}`, footer: !own(sources.feature), html: templateSlideHtml(file, featurePath, fillSlideXml(sources.feature, values, tones, inherits.feature), sheet, at + 1) }
  })
  if (file.closing) {
    const html = templateSlideHtml(file, file.closing, fillSlideXml(read(file.files, file.closing), commonValues(meeting, total, total), undefined, inheritOf(file.files, file.closing)), sheet, total)
    pages.push({ template: 'closing', kind: 'closing', label: pageLabel(html.replace(/^<div class="tbg[^>]*><\/div>/, '')).slice(0, 120) || 'Closing slide', footer: false, html })
  }
  const place = footerPlaces(file, featurePath, sheet)
  const org = meetingFooterOrg(meeting), centre = meetingFooter(meeting)
  // PM-28: the footer's colour on each page's background (the HTML deck's own slides are white).
  const colourOn = (path: string) => { const { ctx, slide } = contextFor(file, path, sheet, 1); return footerColour(backgroundClass(ctx, slide).surface, ctx.theme) }
  const colours = { divider: colourOn(dividerPath), feature: colourOn(featurePath) }
  const toneOf = (page: Slide | TemplatePage) => 'template' in page && (page.template === 'divider' || page.template === 'feature') ? colours[page.template] : footerGrey
  const footers = pages.map((page, at) => footerHtml(place, { slideNo: at + 1, slideCount: pages.length, org, centre }, sheet, toneOf(page)))
  return { look: { style: `${templateStyle}${sheet.style()}\n`, pages, footer: (slideNo) => footers[slideNo - 1] ?? '' }, notes: [...sheet.notes] }
}
