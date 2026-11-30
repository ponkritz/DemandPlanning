// PIR-110…PIR-118 The PI Review Meeting as a PowerPoint deck (.pptx), in the team's own template (product owner, 29 Nov
// 2026: "Allow me to update the Template for Individual Slide, Title Page and the Grouping page … it has to pick from the
// Template. Same for Feature Slide, it has a specific format and that needs to be adhered.").
//
// The template is a .pptx uploaded in Admin → Feature & PI setup → PI Review form → Meeting presentation and kept only in
// the private Storage repository (pi-meeting-template.pptx), never in the app — like the Monthly pack's template (PCK-08),
// with the same zip reader and writer (xlsx.ts), the same size cap and the same shrink on overflow (pptxTemplate.ts).
// Its FIRST THREE SLIDES are the three layouts (simpler than slide layout names, which PowerPoint users rarely see):
// slide 1 the Title, slide 2 the person divider (until PIR-159 the Group divider), slide 3 the Feature slide; PIR-160: a
// template of more than three slides gives its LAST slide as the deck's closing slide (copied as it is, the placeholders
// filled); the slides between are ignored. Their text
// holds placeholders such as {OrgName} or {FeatureTitle} (`deckPlaceholders`, the one list); a placeholder this app does
// not know is left as written and named in a warning after the upload.
//
// The deck: the Title from slide 1, each person's divider from slide 2 (PIR-158, PIR-159: the sections per Assigned To),
// one Feature slide from slide 3 per reviewed Feature in the deck's order (the person's own, PIR-99; the members' Story
// reviews in {Learnings} and
// {Struggles} under the member's name, PIR-103), in the Slides order of the setup with the hidden kinds left out
// (PIR-106). Every other slide (Agenda, Summary, the executive and analytics slides, Topics, Themes, Not reviewed …) is
// made from the HTML deck's own blocks (piMeeting.ts) as native PowerPoint text boxes and tables on the layout of slide 3
// (its master and background), with the template's title placeholder when the layout has one. Charts are not drawn in
// PowerPoint: their table carries the figures and the slide says so (PIR-116); the closing slide last (PIR-160). Every
// slide but the title and the closing slide has a footer —
// the slide number left, the Org name right: the template's own ({SlideNo} / {OrgName} or its slide-number placeholder),
// else the layout's footer placeholders, else two text boxes in the corners.
//
// Without a template the same code runs on a built-in template (`builtInDeckTemplate`) that matches the HTML deck.
//
// Untrusted input (SM-400…SM-409): the uploaded file is checked before it is saved and again before it is used — size cap,
// at most 2,000 entries and 100 MB unpacked (the zip reader's cap), no entry name with "..", a leading "/" or "\", no
// DOCTYPE or ENTITY in any XML part, no macros (vbaProject.bin, ActiveX, a macro-enabled or template content type), and
// none of the parts that cannot be repeated per slide (charts, SmartArt, embedded objects, links to another slide) on the
// three layout slides. XML is never parsed by a DOM: text is found with fixed patterns and every value is written as
// escaped XML text (escapeXml: & < > " and control characters), with e-mail addresses and identity ids taken out (scrub).
// Pure: no DOM, Git or network.
import { zipBytes } from './xlsx.ts'
import { endOf, escapeXml, fitScale, maxTemplateBytes, maxTemplateEntries, openPptxSafely, pPrOf, rPrOf, sizeOf, slidesOf, unescapeXml, withAutofit } from './pptxTemplate.ts'
import { pptxParts } from './pptx.ts'
import { byPersonOrder, deckKinds, groupOfFeature, setupHiddenKinds, meetingFooter, personSections, meetingFooterOrg, meetingSlideTitle, meetingValues, slideMakers, teamNote, teamText, titleField, type GroupSection, type Meeting, type MeetingFeature, type PersonSection, type Slide } from './piMeeting.ts'
import { assigneeOf, displayName, lines, scrub } from './piMeetingText.ts'
import { defaultMeetingSettings, fillPlaceholders, isHexColour, usesTitlePage, type MeetingSettings } from './piMeetingSettings.ts'
import type { SlideKind } from './piMeetingSlides.ts'
import { arrangeEntries, titleSection, unitOf, type Unit } from './piMeetingArrange.ts'
import { groupTiles } from './piMeetingExec.ts'
import { ownerOfEpic } from './piMeetingData.ts'
import { movedLabel } from './piMeetingMoved.ts'
import { footerHeight, headerHeight, padBottom, padTop, padX, slack, slideHeight, slideWidth, titleLines } from './piMeetingLayout.ts'

export { meetingTemplateFile } from './piMeetingFile.ts'
export const maxDeckTemplateBytes = maxTemplateBytes
export { maxTemplateEntries }

// ---- the placeholders (PIR-111): the one list, shown in the setup as a reference table ----
// PIR-159: slide 2 is the person divider ('Person divider', until then the Group divider; its placeholders kept).
export type DeckLayout = 'Title' | 'Person divider' | 'Feature' | 'Every slide'
export interface DeckPlaceholder { name: string; layout: DeckLayout; filled: string }
export const deckPlaceholders: readonly DeckPlaceholder[] = [
  { name: 'OrgName', layout: 'Every slide', filled: 'Org name of the title page (also the footer’s right corner)' },
  { name: 'PI', layout: 'Every slide', filled: 'The PI, e.g. “PI 26.4”' },
  { name: 'PITitle', layout: 'Title', filled: 'PI name and number of the title page (else the Title of the setup)' },
  { name: 'Subtitle', layout: 'Title', filled: 'The Subtitle of the setup, while the title page is not in use' },
  { name: 'QMS', layout: 'Title', filled: 'QMS of the title page' },
  { name: 'Author', layout: 'Title', filled: 'Author of the title page' },
  { name: 'ScrumMaster', layout: 'Title', filled: 'Another name for {Author}: the Author of the title page' },
  { name: 'Dept', layout: 'Title', filled: 'Dept of the title page' },
  { name: 'Date', layout: 'Title', filled: 'Date of the title page (default the build’s date)' },
  { name: 'SlideNo', layout: 'Every slide', filled: 'The number of the slide in the deck' },
  { name: 'SlideCount', layout: 'Every slide', filled: 'The number of slides in the deck' },
  { name: 'GroupName', layout: 'Person divider', filled: 'The person’s name (as {AssignedTo}, for templates made for the Group divider); on a Feature slide the Feature’s group (General / Misc for the rest)' },
  { name: 'GroupShort', layout: 'Person divider', filled: 'Empty on the person divider (the sections are per person)' },
  { name: 'InThePI', layout: 'Person divider', filled: 'The person’s Features in the PI' },
  { name: 'Created', layout: 'Person divider', filled: 'The person’s Features created during the PI' },
  { name: 'Closed', layout: 'Person divider', filled: 'The person’s Features closed in the PI' },
  { name: 'CarriedForward', layout: 'Person divider', filled: 'The person’s Features carried forward' },
  { name: 'FeatureId', layout: 'Feature', filled: 'The Feature’s ID' },
  { name: 'FeatureTitle', layout: 'Feature', filled: 'The Feature’s title' },
  { name: 'Epic', layout: 'Feature', filled: 'Its Epic (“No Epic” without one)' },
  { name: 'ProductOwner', layout: 'Feature', filled: 'The Epic’s Product Owner' },
  { name: 'AssignedTo', layout: 'Feature', filled: 'Assigned To (display name); on the person divider (slide 2) the person' },
  { name: 'State', layout: 'Feature', filled: 'Its state (and “Moved to …” for a moved Feature)' },
  { name: 'MoveToNextPI', layout: 'Feature', filled: 'Move to next PI of the review, with the reason' },
  { name: 'ReviewMode', layout: 'Feature', filled: 'Review meeting: Discuss during Meeting or Offline Review' },
  { name: 'Learnings', layout: 'Feature', filled: 'The Learnings, one paragraph each; then the members’ Story reviews under their names' },
  { name: 'Struggles', layout: 'Feature', filled: 'The Struggles, as the Learnings' },
  { name: 'Remarks', layout: 'Feature', filled: 'Additional Remarks and the form’s own fields' },
  { name: 'Team', layout: 'Feature', filled: 'The Team with the hours booked in the PI' },
  { name: 'ReviewedBy', layout: 'Feature', filled: 'Who wrote the review, and when' },
]
const known = new Set(deckPlaceholders.map((entry) => entry.name))
const placeholderPattern = /\{([A-Za-z][A-Za-z0-9]{0,39})\}/g
export const placeholderNames = (text: string) => [...text.matchAll(placeholderPattern)].map((match) => match[1])
export type Values = Record<string, string>

// ---- the template: checked as untrusted input (SM-400…SM-409) ----
const decoder = new TextDecoder(), encoder = new TextEncoder()
const read = (files: Map<string, Uint8Array>, path: string) => { const bytes = files.get(path); return bytes ? decoder.decode(bytes) : '' }
export const relsOf = (path: string) => path.replace(/([^/]+)$/, '_rels/$1.rels')
export const resolve = (from: string, target: string) => { if (target.startsWith('/')) return target.slice(1); const parts = from.split('/').slice(0, -1); for (const part of target.split('/')) { if (part === '..') parts.pop(); else if (part !== '.') parts.push(part) } return parts.join('/') }
export interface Rel { id: string; type: string; target: string; external: boolean; xml: string }
export const relations = (xml: string): Rel[] => [...xml.matchAll(/<Relationship\b[^>]*>/g)].map((match) => ({ xml: match[0], id: /\bId="([^"]+)"/.exec(match[0])?.[1] ?? '', type: /\bType="([^"]+)"/.exec(match[0])?.[1] ?? '', target: unescapeXml(/\bTarget="([^"]+)"/.exec(match[0])?.[1] ?? ''), external: /TargetMode="External"/.test(match[0]) }))
export const typeIs = (rel: Rel, name: string) => rel.type.endsWith(`/${name}`)
// The parts a slide cannot share with its copies (or that need another slide of the template).
const unrepeatable = ['chart', 'chartUserShapes', 'diagramData', 'diagramLayout', 'diagramQuickStyle', 'diagramColors', 'diagramDrawing', 'oleObject', 'package', 'slide', 'control', 'activeXControlBinary']
export const layoutNames = ['Title', 'Person divider', 'Feature'] as const

export interface TemplateCheck { problems: string[]; warnings: string[]; unknown: string[] }
// PM-71: the same safe opening as the Monthly pack's template (pptxTemplate.ts openPptxSafely).
export const openTemplate = openPptxSafely

// ---- PM-52 (KB-191; SM-405, SM-411, SM-432; DF-650, DF-711): links to content outside the file ----
// Decision D6 was not answered by the product owner; this is the RECOMMENDED DEFAULT, which the product owner may change:
// hyperlinks in the text are kept (they open only when clicked); every other relationship to something outside the file —
// a linked picture, a linked (OLE) object, linked video or audio, any other external link — is removed from every part
// that goes into the .pptx (masters, layouts, notes and handout masters, theme, the copied slides), with the pictures and
// objects that used it, so opening the deck never fetches anything. The HTML deck never links outside (data: pictures
// only, PIR-170). After the upload the panel names what is removed (externalLinksWarning).
export type StrippedKind = 'picture' | 'object' | 'media' | 'link'
export interface StrippedLink { part: string; kind: StrippedKind }
const kindOf = (rel: Rel): StrippedKind => typeIs(rel, 'image') ? 'picture' : typeIs(rel, 'oleObject') || typeIs(rel, 'package') ? 'object' : /\/(?:video|audio|media)$/.test(rel.type) ? 'media' : 'link'
const dropsOf = (rel: Rel) => rel.external && !typeIs(rel, 'hyperlink')
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// The part without what used a removed relationship: a picture or object frame that refers to it goes, any other
// reference (a background's linked picture) loses the attribute.
function unlink(xml: string, ids: string[]) {
  let out = xml
  for (const id of ids) {
    const ref = new RegExp(`\\br:[A-Za-z]+="${escapeRe(id)}"`)
    out = out.replace(/<p:graphicFrame\b[\s\S]*?<\/p:graphicFrame>/g, (frame) => ref.test(frame) ? '' : frame)
      .replace(/<p:pic\b[^>]*>[\s\S]*?<\/p:pic>/g, (pic) => ref.test(pic) ? '' : pic)
      .replace(new RegExp(`\\s+r:[A-Za-z]+="${escapeRe(id)}"`, 'g'), () => '')
  }
  return out
}
export function stripExternalLinks(files: Map<string, Uint8Array>): StrippedLink[] {
  const stripped: StrippedLink[] = []
  for (const [name, data] of [...files]) {
    if (!/\.rels$/i.test(name)) continue
    const xml = decoder.decode(data)
    const dropped = relations(xml).filter(dropsOf)
    if (!dropped.length) continue
    files.set(name, encoder.encode(xml.replace(/<Relationship\b[^>]*?(?:\/>|>\s*<\/Relationship>)/g, (tag) => relations(tag).some(dropsOf) ? '' : tag)))
    const part = name.replace(/(^|\/)_rels\/([^/]+)\.rels$/, '$1$2'), source = part !== name ? files.get(part) : undefined
    if (source) files.set(part, encoder.encode(unlink(decoder.decode(source), dropped.map((rel) => rel.id))))
    stripped.push(...dropped.map((rel) => ({ part: part === name ? name : part, kind: kindOf(rel) })))
  }
  return stripped
}
const partLabel = (part: string) => /slideMasters\//.test(part) ? 'slide master' : /slideLayouts\//.test(part) ? 'slide layout' : /notesMasters\//.test(part) ? 'notes master' : /handoutMasters\//.test(part) ? 'handout master' : /theme\//.test(part) ? 'theme' : /slides\/slide(\d+)\.xml$/.exec(part) ? `slide ${/slides\/slide(\d+)\.xml$/.exec(part)![1]}` : part
const kindLabels: Record<StrippedKind, [string, string]> = { picture: ['linked picture', 'linked pictures'], object: ['linked object', 'linked objects'], media: ['linked video or audio', 'linked videos or audio'], link: ['other external link', 'other external links'] }
export function externalLinksWarning(stripped: StrippedLink[]): string {
  if (!stripped.length) return ''
  const counts = (['picture', 'object', 'media', 'link'] as const).map((kind) => [kind, stripped.filter((entry) => entry.kind === kind).length] as const).filter(([, count]) => count)
  const where = [...new Set(stripped.map((entry) => partLabel(entry.part)))]
  return `Content linked from outside the file is removed from every deck, so opening it fetches nothing: ${counts.map(([kind, count]) => `${count} ${kindLabels[kind][count === 1 ? 0 : 1]}`).join(', ')} (${where.join(', ')}). Insert pictures and objects into the file to keep them; hyperlinks in the text are kept.`
}
// The parts of the template that go into a deck: everything but its slides, notes and comments, and the slides used.
const deckParts = (files: Map<string, Uint8Array>, used: string[]) => new Map([...files].filter(([name]) => !/^ppt\/(?:slides|notesSlides|comments)\//.test(name) || used.some((path) => name === path || name === relsOf(path))))
// PM-40 (KB-196): the comment authors (ppt/commentAuthors.xml, ppt/authors.xml) are left out, as the comments are.
const authorPart = /^ppt\/(?:commentAuthors|authors)\.xml$/
// The three layout slides (paths) and their own problems.
// PIR-160: closing — the template's last slide when it has more than three (none when it holds a part that cannot be
// copied: then a warning, and the deck has no closing slide).
export async function layoutSlides(files: Map<string, Uint8Array>) {
  const slides = await slidesOf(files)
  const problems: string[] = [], warnings: string[] = []
  if (slides.length < 3) problems.push(`The template has ${slides.length} slide${slides.length === 1 ? '' : 's'}: it needs three — slide 1 the Title, slide 2 the person divider, slide 3 the Feature slide.`)
  const cannot = (path: string) => { const rels = relations(read(files, relsOf(path))); return { parts: rels.some((rel) => !rel.external && unrepeatable.some((name) => typeIs(rel, name))), web: rels.some((rel) => rel.external && typeIs(rel, 'image')) } }
  slides.slice(0, 3).forEach((path, at) => {
    const found = cannot(path)
    if (found.parts) problems.push(`The ${layoutNames[at]} slide (slide ${at + 1}) holds a chart, SmartArt, an embedded object or a link to another slide, which cannot be repeated: use text, shapes, tables and pictures.`)
    if (found.web) problems.push(`The ${layoutNames[at]} slide (slide ${at + 1}) links a picture on the web: insert the picture into the file instead.`)
  })
  let closing: string | undefined
  if (slides.length > 3) {
    const path = slides[slides.length - 1], found = cannot(path)
    if (found.parts || found.web) warnings.push(`The closing slide (slide ${slides.length}) ${found.parts ? 'holds a chart, SmartArt, an embedded object or a link to another slide' : 'links a picture on the web'}: it is left out of the deck.`)
    else closing = path
    if (slides.length > 4) warnings.push(`${slides.length === 5 ? 'Slide 4 is' : `Slides 4–${slides.length - 1} are`} ignored; slide ${slides.length} is the closing slide.`)
  }
  return { slides: slides.slice(0, 3), closing, problems, warnings }
}
const paragraphText = (paragraph: string) => [...paragraph.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map((match) => unescapeXml(match[1])).join('')
const paragraphsOf = (xml: string) => [...xml.matchAll(/<a:p>[\s\S]*?<\/a:p>|<a:p\/>/g)].map((match) => match[0])
// PIR-110, PIR-111: an uploaded template — refused with the problems, else saved with the warnings (unknown placeholders,
// a layout slide without any placeholder).
export async function checkDeckTemplate(bytes: Uint8Array, fileName = 'template.pptx'): Promise<TemplateCheck> {
  if (!/\.pptx$/i.test(fileName)) return { problems: [/\.(pptm|potm|ppsm)$/i.test(fileName) ? 'A macro-enabled file (.pptm) is refused: save it as a PowerPoint Presentation (.pptx).' : 'Choose a PowerPoint Presentation (.pptx).'], warnings: [], unknown: [] }
  const opened = await openTemplate(bytes)
  if (!opened.files) return { problems: opened.problems, warnings: [], unknown: [] }
  const layouts = await layoutSlides(opened.files)
  const problems = [...opened.problems, ...layouts.problems]
  const unknown = new Set<string>(), warnings: string[] = []
  const namesOf = (path: string) => paragraphsOf(read(opened.files!, path)).flatMap((paragraph) => placeholderNames(paragraphText(paragraph)))
  layouts.slides.forEach((path, at) => {
    const names = namesOf(path)
    for (const name of names) if (!known.has(name)) unknown.add(name)
    if (!names.some((name) => known.has(name))) warnings.push(`The ${layoutNames[at]} slide (slide ${at + 1}) has no placeholder: it is copied as it is.`)
  })
  // PIR-160: the closing slide's own placeholders count too (it may have none: it is copied as it is).
  if (layouts.closing) for (const name of namesOf(layouts.closing)) if (!known.has(name)) unknown.add(name)
  warnings.push(...layouts.warnings)
  // PM-52: what is removed from every deck (D6, the recommended default).
  const linked = externalLinksWarning(stripExternalLinks(deckParts(opened.files, [...layouts.slides, ...(layouts.closing ? [layouts.closing] : [])])))
  if (linked) warnings.push(linked)
  if (unknown.size) warnings.unshift(`Unknown placeholders, left as written: ${[...unknown].map((name) => `{${name}}`).join(' ')}.`)
  return { problems, warnings, unknown: [...unknown] }
}

// ---- filling a layout slide (PIR-112) ----
const cleanRPr = (rPr: string) => rPr.replace(/\s*(?:dirty|err|smtClean)="\d"/g, '')
const runOf = (rPr: string, value: string) => `<a:r>${cleanRPr(rPr)}<a:t>${escapeXml(value)}</a:t></a:r>`
function paragraphWith(pattern: string, value: string) {
  const pPr = pPrOf(pattern), rPr = rPrOf(pattern), end = endOf(pattern)
  const parts = value.split('\n')
  const runs = parts.map((part, at) => `${at ? `<a:br>${cleanRPr(rPr)}</a:br>` : ''}${part ? runOf(rPr, part) : ''}`).join('')
  return `<a:p>${pPr}${runs}${end}</a:p>`
}
// One paragraph with its placeholders filled; a paragraph that is only one placeholder becomes one paragraph per line of
// its value (keeping its bullet and formatting); an unknown placeholder stays as written.
function fillParagraph(paragraph: string, values: Values): { xml: string; text: string[]; names: string[] } | null {
  const joined = paragraphText(paragraph)
  const names = placeholderNames(joined)
  if (!names.length) return null
  const whole = /^\s*\{([A-Za-z][A-Za-z0-9]*)\}\s*$/.exec(joined)
  if (whole && known.has(whole[1])) {
    const all = (values[whole[1]] ?? '').split('\n')
    return { xml: all.map((line) => paragraphWith(paragraph, line)).join(''), text: all, names }
  }
  const fill = (value: string) => value.replace(placeholderPattern, (match, name: string) => known.has(name) ? values[name] ?? '' : match)
  const filled = fill(joined)
  // Each placeholder inside one run: filled in its run, so the other runs keep their own look (a bold label).
  const runs = [...paragraph.matchAll(/<a:r>[\s\S]*?<\/a:r>/g)].map((match) => match[0])
  if (runs.flatMap((entry) => placeholderNames(paragraphText(entry))).length === names.length) {
    const xml = paragraph.replace(/<a:r>[\s\S]*?<\/a:r>/g, (entry) => {
      const value = paragraphText(entry)
      if (!placeholderNames(value).length) return entry
      const rPr = rPrOf(entry)
      return fill(value).split('\n').map((part, at) => `${at ? `<a:br>${cleanRPr(rPr)}</a:br>` : ''}${runOf(rPr, part)}`).join('')
    })
    return { xml, text: filled.split('\n'), names }
  }
  return { xml: paragraphWith(paragraph, filled), text: filled.split('\n'), names }
}
const fillOf = (hex: string) => `<a:solidFill><a:srgbClr val="${hex.replace('#', '').toUpperCase()}"/></a:solidFill>`
const hasFill = (xml: string) => /<a:(?:solidFill|gradFill|blipFill|pattFill|grpFill)\b/.test(xml.replace(/<a:ln\b[\s\S]*?<\/a:ln>|<a:ln\b[^>]*\/>/g, ''))
// PIR-117: a shape's fill where the template sets none (no fill or "no fill").
function withShapeFill(shape: string, hex: string) {
  const spPr = /<p:spPr\/>|<p:spPr\b[^>]*>[\s\S]*?<\/p:spPr>/.exec(shape)?.[0]
  if (!spPr || hasFill(spPr)) return shape
  const fill = fillOf(hex)
  let next: string
  if (spPr === '<p:spPr/>') next = `<p:spPr>${fill}</p:spPr>`
  else if (/<a:noFill\/>/.test(spPr.replace(/<a:ln\b[\s\S]*?<\/a:ln>/g, ''))) next = spPr.replace(/^([\s\S]*?)<a:noFill\/>/, (_, before: string) => /<a:ln\b/.test(before) ? `${before}<a:noFill/>` : `${before}${fill}`)
  else if (/<\/a:(?:prstGeom|custGeom)>|<a:prstGeom\b[^>]*\/>/.test(spPr)) next = spPr.replace(/(<\/a:(?:prstGeom|custGeom)>|<a:prstGeom\b[^>]*\/>)/, `$1${fill}`)
  else if (/<\/a:xfrm>/.test(spPr)) next = spPr.replace('</a:xfrm>', `</a:xfrm>${fill}`)
  else next = spPr.replace(/^(<p:spPr\b[^>]*>)/, `$1${fill}`)
  return shape.replace(spPr, next)
}
function withCellFill(cell: string, hex: string) {
  const tcPr = /<a:tcPr\b[^>]*\/>|<a:tcPr\b[^>]*>[\s\S]*?<\/a:tcPr>/.exec(cell)?.[0]
  if (!tcPr) return cell.replace('</a:tc>', `<a:tcPr>${fillOf(hex)}</a:tcPr></a:tc>`)
  if (hasFill(tcPr) || /<a:noFill\/>/.test(tcPr.replace(/<a:ln[A-Za-z]*\b[\s\S]*?<\/a:ln[A-Za-z]*>/g, ''))) return cell
  const next = tcPr.endsWith('/>') ? tcPr.replace(/\/>$/, `>${fillOf(hex)}</a:tcPr>`) : tcPr.replace(/(<a:extLst>|<\/a:tcPr>)/, `${fillOf(hex)}$1`)
  return cell.replace(tcPr, next)
}
export interface Tones { learnings: string; struggles: string }
// Fills every shape and table cell of a layout slide: the text, shrink on overflow, the Learnings / Struggles fill.
export function fillSlideXml(slide: string, values: Values, tones?: Tones): string {
  const fillText = (xml: string) => { let changed = false; const text: string[] = [], names: string[] = []; const out = xml.replace(/<a:p>[\s\S]*?<\/a:p>/g, (paragraph) => { const done = fillParagraph(paragraph, values); if (!done) { text.push(paragraphText(paragraph)); return paragraph } changed = true; text.push(...done.text); names.push(...done.names); return done.xml }); return { out, changed, text, names } }
  const toneOf = (names: string[]) => tones ? names.includes('Learnings') ? tones.learnings : names.includes('Struggles') ? tones.struggles : '' : ''
  let xml = slide.replace(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/g, (cell) => { const done = fillText(cell); if (!done.changed) return cell; const tone = toneOf(done.names); return tone ? withCellFill(done.out, tone) : done.out })
  xml = xml.replace(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/g, (shape) => {
    const done = fillText(shape)
    if (!done.changed) return shape
    const off = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(shape)
    let out = off ? withAutofit(done.out, fitScale(done.text, Number(off[3]), Number(off[4]), sizeOf(shape))) : done.out
    const tone = toneOf(done.names)
    if (tone) out = withShapeFill(out, tone)
    return out
  })
  return xml
}

// ---- the values (PIR-112, PIR-113) ----
const settingsOf = (meeting: Meeting): MeetingSettings => meeting.settings ?? defaultMeetingSettings()
const clean = (value: string) => scrub(value).replace(/\r\n?/g, '\n')
export function commonValues(meeting: Meeting, slideNo: number, slideCount: number): Values {
  const page = usesTitlePage(settingsOf(meeting))
  return {
    OrgName: meetingFooterOrg(meeting), PI: meeting.pi, PITitle: meetingSlideTitle(meeting), Subtitle: page ? '' : fillPlaceholders(settingsOf(meeting).subtitle, meetingValues(meeting)).trim(),
    // PIR-165: {ScrumMaster} is another name for {Author}.
    QMS: titleField(meeting, 'qms'), Author: titleField(meeting, 'author'), ScrumMaster: titleField(meeting, 'author'), Dept: titleField(meeting, 'dept'), Date: titleField(meeting, 'titleDate'),
    SlideNo: String(slideNo), SlideCount: String(slideCount),
  }
}
export function groupValues(meeting: Meeting, section: GroupSection): Values {
  const [inPi, created, closed, carried] = groupTiles(meeting, section.features).map((tile) => tile.value)
  return { GroupName: section.team?.name ?? section.label, GroupShort: section.team?.short ?? '', InThePI: inPi, Created: created, Closed: closed, CarriedForward: carried }
}
// PIR-159: a person's divider (slide 2) — {AssignedTo} and {GroupName} the person's name ({GroupShort} empty), the four
// numbers of their Features in the PI.
export function personValues(meeting: Meeting, section: PersonSection): Values {
  const [inPi, created, closed, carried] = groupTiles(meeting, section.features).map((tile) => tile.value)
  const name = clean(section.name)
  return { AssignedTo: name, GroupName: name, GroupShort: '', InThePI: inPi, Created: created, Closed: closed, CarriedForward: carried }
}
const point = (list: string[]) => list.join('\n')
// PIR-113: a Feature's values — its review's Learnings and Struggles, then each member's Story review under the
// member's name ("Story review · Ken Ito · #301 Title"), the remarks and the form's own fields.
export function featureValues(meeting: Meeting, feature: MeetingFeature, group = ''): Values {
  const review = feature.review
  const story = (which: 'learnings' | 'struggles') => (feature.storyReviews ?? []).flatMap((entry) => { const points = lines(entry[which]); return points.length ? [`Story review · ${displayName(entry.author)} · #${entry.storyId} ${entry.storyTitle}`, ...points] : [] })
  const own = (which: 'learnings' | 'struggles') => review && review.from !== 'None' ? lines(review[which]) : []
  const remarks = review ? [...(review.from === 'None' ? [`Comment: ${review.text.replace(/\s*\n\s*/g, ' ').trim()}`] : []), ...(review.remarks ? lines(review.remarks) : []), ...review.fields.map((field) => `${field.label}: ${field.text.replace(/\s*\n\s*/g, ' ').trim()}`)] : []
  const values: Values = {
    GroupName: group, FeatureId: String(feature.id), FeatureTitle: feature.title, Epic: feature.epic || 'No Epic', ProductOwner: ownerOfEpic(meeting, feature.epicId),
    AssignedTo: assigneeOf(feature.assignedTo), State: `${feature.state}${feature.movedTo ? ` · ${movedLabel(feature.movedTo)}` : ''}`,
    MoveToNextPI: review?.move ?? '', ReviewMode: review?.mode ?? '', Learnings: point([...own('learnings'), ...story('learnings')]), Struggles: point([...own('struggles'), ...story('struggles')]),
    Remarks: point(remarks), Team: feature.team?.length ? `${teamText(feature.team)}${feature.teamFrom ? ` (${teamNote(feature.teamFrom)})` : ''}` : '', ReviewedBy: review ? `${displayName(review.author)}, ${review.date}` : '',
  }
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, clean(value)]))
}

// ---- the plan: which slide comes from where (PIR-112, PIR-106) ----
// PIR-167: kind — the slide kind a Feature slide belongs to (the HTML deck's section class).
export type DeckSlide = { from: 'title' } | { from: 'group'; values: Values } | { from: 'feature'; values: Values; kind?: SlideKind } | { from: 'native'; slide: Slide }
// PIR-185: in this PI's arrangement (sections and single slides moved and hidden — the same identities as the HTML deck),
// else in the setup's order with the hidden kinds left out; a scoped deck only its kinds (PIR-181).
export function arrangedPlan(meeting: Meeting): { slide: DeckSlide; unit: Unit }[] {
  const plan: { slide: DeckSlide; unit: Unit }[] = []
  for (const kind of deckKinds(meeting)) {
    if (kind === 'title') plan.push({ slide: { from: 'title' }, unit: { kind, section: titleSection, item: 'slide:title' } })
    else if (kind === 'team') {
      // PIR-158, PIR-159: one section per person — the divider from slide 2, then the person's reviewed Features from slide 3
      // (PIR-166: with or without groups; without groups {GroupName} of a Feature slide is empty).
      const groups = groupOfFeature(meeting)
      for (const section of personSections(meeting)) {
        const key = section.key
        plan.push({ slide: { from: 'group', values: personValues(meeting, section) }, unit: { kind, section: key, item: 'divider' } })
        for (const feature of byPersonOrder({ ...meeting, features: section.features })) { const group = groups.get(feature.id); plan.push({ slide: { from: 'feature', kind: 'team', values: featureValues(meeting, feature, group ? group.team?.name ?? group.label : '') }, unit: { kind, section: key, item: `feature:${feature.id}` } }) }
      }
    } else for (const slide of slideMakers[kind](meeting)) plan.push({ slide: { from: 'native', slide }, unit: unitOf(slide) })
  }
  return arrangeEntries(plan, (entry) => entry.unit, meeting.arrangement, setupHiddenKinds(meeting))
}
export const deckPlan = (meeting: Meeting): DeckSlide[] => arrangedPlan(meeting).map((entry) => entry.slide)

// ---- the native slides (PIR-114, PIR-115): the HTML deck's blocks as PowerPoint text boxes and tables ----
// A tiny reader of the slide HTML this app writes itself (piMeetingLayout.ts): elements, attributes, text.
interface HtmlNode { tag: string; cls: string[]; children: (HtmlNode | string)[] }
const voidTags = new Set(['col', 'br', 'hr', 'img', 'input', 'wbr', 'meta', 'link'])
export function parseHtml(html: string): HtmlNode {
  const root: HtmlNode = { tag: '', cls: [], children: [] }, stack = [root]
  for (const match of html.matchAll(/<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)|</g)) {
    const [all, closing, tag, attrs, self, textPart] = match
    if (all.startsWith('<!--')) continue
    if (textPart !== undefined || all === '<') { stack.at(-1)!.children.push(textPart ?? '<'); continue }
    const name = tag.toLowerCase()
    if (closing) { const at = stack.map((node) => node.tag).lastIndexOf(name); if (at > 0) stack.length = at; continue }
    const node: HtmlNode = { tag: name, cls: (/\bclass="([^"]*)"/.exec(attrs)?.[1] ?? '').split(/\s+/).filter(Boolean), children: [] }
    stack.at(-1)!.children.push(node)
    if (!self && !voidTags.has(name)) stack.push(node)
  }
  return root
}
const htmlEntities = (value: string) => value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (_, code: string) => { const lower = code.toLowerCase(); if (lower === 'nbsp') return ' '; if (!lower.startsWith('#')) return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[lower]; const point = lower.startsWith('#x') ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10); return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '' })
const elements = (node: HtmlNode) => node.children.filter((child): child is HtmlNode => typeof child !== 'string')
const has = (node: HtmlNode, name: string) => node.cls.includes(name)
const find = (node: HtmlNode, test: (node: HtmlNode) => boolean): HtmlNode | undefined => { for (const child of elements(node)) { if (test(child)) return child; const deep = find(child, test); if (deep) return deep } return undefined }
const findAll = (node: HtmlNode, test: (node: HtmlNode) => boolean, out: HtmlNode[] = []): HtmlNode[] => { for (const child of elements(node)) { if (test(child)) out.push(child); else findAll(child, test, out) } return out }
export const textOf = (node: HtmlNode | string): string => typeof node === 'string' ? htmlEntities(node) : node.tag === 'svg' ? '' : node.children.map(textOf).join('')
const flat = (node: HtmlNode) => textOf(node).replace(/\s+/g, ' ').trim()

// The geometry of the deck: EMU per CSS px of the 1280 × 720 canvas (the template's slide size), the title and footer
// placeholders of the layout used for the native slides.
interface Geometry { ex: number; ey: number; ef: number; titlePh?: string; titleBottom?: number; footerPh: { num?: string; ftr?: string; top?: number } }
type Tone = 'body' | 'muted' | 'accent' | 'warning'
interface Run { text: string; px: number; bold?: boolean; tone?: Tone }
interface Para { runs: Run[]; bullet?: boolean; align?: 'l' | 'ctr' | 'r' }
const colour = (tone: Tone = 'body') => tone === 'accent' ? '<a:schemeClr val="accent1"/>' : tone === 'muted' ? '<a:schemeClr val="tx1"><a:lumMod val="65000"/><a:lumOff val="35000"/></a:schemeClr>' : tone === 'warning' ? '<a:srgbClr val="8A5300"/>' : '<a:schemeClr val="tx1"/>'
class SlideWriter {
  id = 1
  shapes: string[] = []
  readonly geo: Geometry
  readonly fontScale: number
  constructor(geo: Geometry, fontScale = 1) { this.geo = geo; this.fontScale = fontScale }
  next() { this.id += 1; return this.id }
  sz(px: number) { return Math.max(600, Math.round(px * 75 * this.geo.ef * this.fontScale)) }
  xfrm(x: number, y: number, w: number, h: number) { const { ex, ey } = this.geo; return `<a:xfrm><a:off x="${Math.round(x * ex)}" y="${Math.round(y * ey)}"/><a:ext cx="${Math.max(1, Math.round(w * ex))}" cy="${Math.max(1, Math.round(h * ey))}"/></a:xfrm>` }
  runXml(run: Run) { return `<a:r><a:rPr lang="en-US" sz="${this.sz(run.px)}"${run.bold ? ' b="1"' : ''} dirty="0"><a:solidFill>${colour(run.tone)}</a:solidFill></a:rPr><a:t>${escapeXml(clean(run.text))}</a:t></a:r>` }
  paraXml(para: Para) {
    const size = this.sz(para.runs[0]?.px ?? 15)
    return `<a:p><a:pPr${para.bullet ? ' marL="228600" indent="-228600"' : ' marL="0" indent="0"'}${para.align && para.align !== 'l' ? ` algn="${para.align}"` : ''}>${para.bullet ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>'}</a:pPr>${para.runs.map((run) => this.runXml(run)).join('')}<a:endParaRPr lang="en-US" sz="${size}" dirty="0"/></a:p>`
  }
  // A text box; fill: a hex colour, or "tile" (the background a little darker).
  text(x: number, y: number, w: number, h: number, paras: Para[], fill?: string, name = 'Text') {
    const id = this.next(), list = paras.length ? paras : [{ runs: [{ text: '', px: 15 }] }]
    const scale = fitScale(list.map((para) => para.runs.map((run) => run.text).join('')), Math.round(w * this.geo.ex), Math.round(h * this.geo.ey), this.sz(list[0].runs[0]?.px ?? 15))
    const fit = scale < 1 ? `<a:normAutofit fontScale="${Math.round(scale * 100_000)}" lnSpcReduction="${scale < 0.8 ? 20000 : 10000}"/>` : '<a:normAutofit/>'
    const fillXml = fill === 'tile' ? '<a:solidFill><a:schemeClr val="bg1"><a:lumMod val="95000"/></a:schemeClr></a:solidFill>' : fill ? fillOf(fill) : '<a:noFill/>'
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name} ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${this.xfrm(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillXml}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="72000" tIns="36000" rIns="72000" bIns="36000" rtlCol="0" anchor="t">${fit}</a:bodyPr><a:lstStyle/>${list.map((para) => this.paraXml(para)).join('')}</p:txBody></p:sp>`)
  }
  // The layout's placeholder (title, slide number, footer) with the given paragraphs.
  placeholder(phTag: string, name: string, paragraphs: string) {
    const id = this.next()
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name} ${id}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${phTag}</p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`)
  }
  table(x: number, y: number, w: number, widths: number[], rows: { cells: { text: string; num?: boolean; span?: boolean }[]; head?: boolean; fill?: string; bold?: boolean }[], px = 14) {
    const id = this.next(), total = widths.reduce((sum, width) => sum + width, 0) || 1
    const cols = widths.map((width) => Math.max(1, Math.round(w * this.geo.ex * width / total)))
    const rowH = Math.round((px * 1.36 + 11) * this.geo.ey)
    const cell = (value: { text: string; num?: boolean }, head: boolean, bold: boolean, fill: string | undefined, span = 0) => `<a:tc${span > 1 ? ` gridSpan="${span}"` : ''}><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr${value.num ? ' algn="r"' : ''}/><a:r><a:rPr lang="en-US" sz="${this.sz(head ? 12 : px)}"${head || bold ? ' b="1"' : ''} dirty="0"/><a:t>${escapeXml(clean(value.text))}</a:t></a:r></a:p></a:txBody><a:tcPr marL="72000" marR="72000" marT="36000" marB="36000">${fill ? fillOf(fill) : ''}</a:tcPr></a:tc>`
    const body = rows.map((row) => {
      if (row.cells.length === 1 && row.cells[0].span) return `<a:tr h="${rowH}">${cell(row.cells[0], false, true, row.fill, cols.length)}${cols.slice(1).map(() => '<a:tc hMerge="1"><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></a:txBody><a:tcPr/></a:tc>').join('')}</a:tr>`
      return `<a:tr h="${rowH}">${cols.map((_, at) => cell(row.cells[at] ?? { text: '' }, Boolean(row.head), Boolean(row.bold), row.fill)).join('')}</a:tr>`
    }).join('')
    this.shapes.push(`<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${Math.round(x * this.geo.ex)}" y="${Math.round(y * this.geo.ey)}"/><a:ext cx="${cols.reduce((sum, col) => sum + col, 0)}" cy="${rowH * rows.length}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"><a:tableStyleId>${tableStyle}</a:tableStyleId></a:tblPr><a:tblGrid>${cols.map((col) => `<a:gridCol w="${col}"/>`).join('')}</a:tblGrid>${body}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`)
  }
}
const tableStyle = '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}'
const toneFill = (node: HtmlNode, tones: Tones) => has(node, 'tone-learnings') ? tones.learnings : has(node, 'tone-struggles') ? tones.struggles : undefined
const paragraphLook = (node: HtmlNode): Run => {
  const value = flat(node)
  if (has(node, 'big')) return { text: value, px: 20 }
  if (has(node, 'person') || has(node, 'story-head')) return { text: value, px: 14, bold: true, tone: 'accent' }
  if (has(node, 'warning') || has(node, 'moved')) return { text: value, px: 14, tone: 'warning' }
  if (has(node, 'muted') || has(node, 'byline') || has(node, 'rule') || has(node, 'note') || has(node, 'missing')) return { text: value, px: 13, tone: 'muted' }
  return { text: value, px: has(node, 'team') ? 14 : 15 }
}
const itemsOf = (node: HtmlNode) => findAll(node, (child) => child.tag === 'li').map((li) => flat(li))
function sectionParas(node: HtmlNode): Para[] {
  const head = find(node, (child) => child.tag === 'h3')
  const items = find(node, (child) => child.tag === 'ul') ? itemsOf(node) : [...findAll(node, (child) => child.tag === 'p').map(flat)]
  return [{ runs: [{ text: head ? flat(head) : '', px: 13, bold: true, tone: 'accent' }] }, ...items.map((item) => ({ runs: [{ text: item, px: 15 }], bullet: items.length > 1 }))]
}
function tableRows(node: HtmlNode, tones: Tones) {
  const widths = findAll(node, (child) => child.tag === 'col').map((col) => Number(/^w(\d+)$/.exec(col.cls.find((name) => /^w\d+$/.test(name)) ?? '')?.[1] ?? 10))
  const rows: Parameters<SlideWriter['table']>[4] = []
  const head = find(node, (child) => child.tag === 'thead')
  if (head) for (const tr of findAll(head, (child) => child.tag === 'tr')) rows.push({ head: true, cells: elements(tr).map((cell) => ({ text: flat(cell), num: has(cell, 'num') })) })
  for (const part of ['tbody', 'tfoot']) {
    const section = find(node, (child) => child.tag === part)
    if (!section) continue
    for (const tr of findAll(section, (child) => child.tag === 'tr')) {
      if (has(tr, 'group')) { rows.push({ cells: [{ text: flat(tr), span: true }] }); continue }
      rows.push({ cells: elements(tr).map((cell) => ({ text: flat(cell), num: has(cell, 'num') })), fill: toneFill(tr, tones), bold: part === 'tfoot' })
    }
  }
  return { widths: widths.length ? widths : (rows[0]?.cells.map(() => 1) ?? [1]), rows }
}
// One block of the HTML slide drawn in its box (x, y, w, h in canvas px). Returns whether it held a chart.
function drawBlock(out: SlideWriter, node: HtmlNode, x: number, y: number, w: number, h: number, tones: Tones): boolean {
  const gap = 12
  if (node.tag === 'table') { const { widths, rows } = tableRows(node, tones); out.table(x, y, w, widths, rows); return false }
  if (node.tag === 'dl' && has(node, 'tiles')) {
    const tiles = elements(node), columns = Number(/^n(\d)$/.exec(node.cls.find((name) => /^n\d$/.test(name)) ?? '')?.[1] ?? Math.min(4, tiles.length)) || 1
    const rows = Math.ceil(tiles.length / columns), tileW = (w - gap * (columns - 1)) / columns, tileH = (h - gap * (rows - 1)) / rows
    tiles.forEach((tile, at) => {
      const label = find(tile, (child) => child.tag === 'dt'), value = find(tile, (child) => child.tag === 'strong'), detail = find(tile, (child) => child.tag === 'small')
      out.text(x + (at % columns) * (tileW + gap), y + Math.floor(at / columns) * (tileH + gap), tileW, tileH, [
        { runs: [{ text: label ? flat(label) : '', px: 13, tone: 'muted' }] }, { runs: [{ text: value ? flat(value) : '', px: 28, bold: true }] }, ...(detail ? [{ runs: [{ text: flat(detail), px: 12, tone: 'muted' as Tone }] }] : []),
      ], 'tile', 'Card')
    })
    return false
  }
  if (node.tag === 'dl') {
    const facts = elements(node), factW = (w - 32 * (facts.length - 1)) / Math.max(1, facts.length)
    facts.forEach((fact, at) => { const label = find(fact, (child) => child.tag === 'dt'), value = find(fact, (child) => child.tag === 'dd'); out.text(x + at * (factW + 32), y, factW, h, [{ runs: [{ text: label ? flat(label) : '', px: 12, bold: true, tone: 'muted' }] }, { runs: [{ text: value ? flat(value) : '', px: 15 }] }]) })
    return false
  }
  if (node.tag === 'div' && has(node, 'columns')) {
    const parts = elements(node), half = (w - 24) / 2
    parts.slice(0, 2).forEach((part, at) => { if (elements(part).length) out.text(x + at * (half + 24), y, half, h, sectionParas(part), toneFill(part, tones)) })
    return false
  }
  if (node.tag === 'div' && has(node, 'side-by-side')) {
    // PIR-116: the chart is not drawn; its table takes the width.
    const table = find(node, (child) => child.tag === 'table')
    if (table) drawBlock(out, table, x, y, w, h, tones)
    return true
  }
  if (node.tag === 'figure') { out.text(x, y, w, Math.min(h, 40), [{ runs: [{ text: `${find(node, (child) => child.tag === 'svg') ? 'Chart' : 'Figure'} shown in the HTML deck.`, px: 13, tone: 'muted' }] }]); return true }
  if (node.tag === 'section') { out.text(x, y, w, h, sectionParas(node), toneFill(node, tones)); return false }
  if (node.tag === 'ul') { const items = itemsOf(node); out.text(x, y, w, h, items.map((item) => ({ runs: [{ text: item, px: 15 }], bullet: true })), toneFill(node, tones)); return false }
  if (node.tag === 'p') { out.text(x, y, w, h, [{ runs: [paragraphLook(node)] }]); return false }
  const value = flat(node)
  if (value) out.text(x, y, w, h, [{ runs: [{ text: value, px: 15 }] }])
  return false
}
// The height a block is given when the slide has no measured parts (the few slides made without flowSlides).
const guessHeight = (node: HtmlNode) => node.tag === 'table' ? 30 * (findAll(node, (child) => child.tag === 'tr').length + 1) : node.tag === 'ul' ? 32 * itemsOf(node).length : node.tag === 'dl' ? 112 : 30
export const chartNote = 'Charts are drawn in the HTML deck; here each chart’s figures are in its table.'
export interface Footer { slideNo: number; slideCount: number; org: string; centre: string }
function drawFooter(out: SlideWriter, footer: Footer) {
  const { num, ftr } = out.geo.footerPh
  const y = slideHeight - padBottom - 32, numberText = `${footer.slideNo} / ${footer.slideCount}`
  if (num) out.placeholder(num, 'Slide Number', `<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US"/><a:t>${footer.slideNo}</a:t></a:fld><a:r><a:rPr lang="en-US"/><a:t> / ${footer.slideCount}</a:t></a:r></a:p>`)
  else out.text(padX, y, 200, 28, [{ runs: [{ text: numberText, px: 12, tone: 'muted' }] }], undefined, 'Slide number')
  if (ftr && footer.org) out.placeholder(ftr, 'Footer', `<a:p><a:r><a:rPr lang="en-US"/><a:t>${escapeXml(clean(footer.org))}</a:t></a:r></a:p>`)
  else if (footer.org) out.text(slideWidth - padX - 400, y, 400, 28, [{ runs: [{ text: footer.org, px: 12, tone: 'muted' }], align: 'r' }], undefined, 'Org name')
  if (footer.centre) out.text(padX + 220, y, slideWidth - 2 * padX - 640, 28, [{ runs: [{ text: footer.centre, px: 12, tone: 'muted' }], align: 'ctr' }], undefined, 'Footer text')
}
const spTreeHead = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
const slideDoc = (shapes: string) => `${pptxParts.header}<p:sld ${pptxParts.NS}><p:cSld><p:spTree>${spTreeHead}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
// PIR-114: one slide of the HTML deck as a native PowerPoint slide: its eyebrow and title (in the layout's title
// placeholder when it has one), its blocks where the HTML slide has them (scaled into the room the template leaves), the
// chart note, the footer.
export function nativeSlideXml(slide: Slide, geo: Geometry, tones: Tones, footer: Footer): { xml: string; chart: boolean } {
  const lines = titleLines(slide.title)
  const htmlTop = padTop + headerHeight(lines), htmlBottom = slideHeight - padBottom - footerHeight - slack
  const footerTop = Math.min(geo.footerPh.top ?? Infinity, slideHeight - padBottom - 32)
  const head = new SlideWriter(geo)
  let top: number
  if (geo.titlePh && geo.titleBottom != null) {
    head.placeholder(geo.titlePh, 'Title', `<a:p><a:r><a:rPr lang="en-US"/><a:t>${escapeXml(clean(slide.title))}</a:t></a:r></a:p>`)
    head.text(padX, geo.titleBottom + 4, slideWidth - 2 * padX, 22, [{ runs: [{ text: slide.eyebrow, px: 12, bold: true, tone: 'accent' }] }], undefined, 'Eyebrow')
    top = geo.titleBottom + 32
  } else {
    head.text(padX, padTop - 4, slideWidth - 2 * padX, 24, [{ runs: [{ text: slide.eyebrow, px: 12, bold: true, tone: 'accent' }] }], undefined, 'Eyebrow')
    head.text(padX, padTop + 16, slideWidth - 2 * padX, 34 * lines + 8, [{ runs: [{ text: slide.title, px: 28, bold: true }] }], undefined, 'Title')
    top = htmlTop
  }
  const room = Math.max(120, footerTop - 8 - top - (/<figure class="chart"/.test(slide.body) ? 22 : 0))
  const scale = Math.min(1, room / (htmlBottom - htmlTop))
  const out = new SlideWriter(geo, Math.max(0.6, scale))
  out.id = head.id
  out.shapes.push(...head.shapes)
  const parts = slide.parts ?? elements(parseHtml(slide.body)).map((node) => ({ html: '', node, height: guessHeight(node) }))
  let y = 0, chart = false
  for (const part of parts) {
    const nodes = 'node' in part ? [part.node as HtmlNode] : elements(parseHtml(part.html))
    // A part of several blocks (a table with its note): the first takes the room, the rest 24 px each below it.
    const extra = Math.max(0, nodes.length - 1) * 24, main = Math.max(20, part.height - extra)
    nodes.forEach((node, at) => { const by = at === 0 ? 0 : main + (at - 1) * 24; if (drawBlock(out, node, padX, top + (y + by) * scale, slideWidth - 2 * padX, (at === 0 ? main : 24) * scale, tones)) chart = true })
    y += part.height + 12
  }
  if (chart) out.text(padX, footerTop - 26, slideWidth - 2 * padX, 22, [{ runs: [{ text: chartNote, px: 12, tone: 'muted' }] }], undefined, 'Chart note')
  drawFooter(out, footer)
  return { xml: slideDoc(out.shapes.join('')), chart }
}

// ---- the built-in template (PIR-118): the HTML deck's look, three slides of placeholders ----
export function builtInDeckTemplate(options: { accent?: string; present?: ReadonlySet<string> } = {}): Uint8Array {
  // PM-42 (KB-195): only a #rrggbb colour reaches the XML; anything else gives the default accent.
  const accent = (isHexColour(options.accent) ? options.accent : defaultMeetingSettings().accent).replace('#', '').toUpperCase()
  const present = options.present ?? new Set(deckPlaceholders.map((entry) => entry.name))
  const geo: Geometry = { ex: 9525, ey: 9525, ef: 1, footerPh: {} }
  const tile = 'F2F4F8'
  const footer = (out: SlideWriter) => {
    const y = slideHeight - padBottom - 32
    out.text(padX, y, 200, 28, [{ runs: [{ text: '{SlideNo} / {SlideCount}', px: 12, tone: 'muted' }] }], undefined, 'Slide number')
    out.text(slideWidth - padX - 400, y, 400, 28, [{ runs: [{ text: '{OrgName}', px: 12, tone: 'muted' }], align: 'r' }], undefined, 'Org name')
  }
  const bar = (out: SlideWriter) => { const id = out.next(); out.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Accent ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${out.xfrm(0, 0, 16, slideHeight)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillOf(accent)}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`) }
  // Slide 1: the Title — Org name above the PI name, then QMS, Author, Dept and Date (only the fields in use).
  const title = new SlideWriter(geo)
  bar(title)
  let y = 210
  if (present.has('OrgName')) { title.text(96, y, 1088, 36, [{ runs: [{ text: '{OrgName}', px: 20, bold: true, tone: 'muted' }] }]); y += 44 }
  title.text(96, y, 1088, 110, [{ runs: [{ text: '{PITitle}', px: 44, bold: true, tone: 'accent' }] }]); y += 120
  if (present.has('Subtitle')) { title.text(96, y, 1088, 36, [{ runs: [{ text: '{Subtitle}', px: 20 }] }]); y += 44 }
  if (present.has('QMS')) { title.text(96, y, 1088, 36, [{ runs: [{ text: '{QMS}', px: 18 }] }]); y += 44 }
  for (const [label, name] of [['Author', 'Author'], ['Dept', 'Dept'], ['Date', 'Date']] as const) if (present.has(name)) { title.text(96, y, 1088, 30, [{ runs: [{ text: `${label}  `, px: 15, bold: true, tone: 'muted' }, { text: `{${name}}`, px: 15 }] }]); y += 32 }
  // Slide 2: the person divider (PIR-159) — the person's name, the four figures of their Features as cards.
  const group = new SlideWriter(geo)
  group.text(padX, padTop - 4, 1184, 24, [{ runs: [{ text: 'ASSIGNED TO', px: 12, bold: true, tone: 'accent' }] }])
  group.text(padX, padTop + 16, 1184, 50, [{ runs: [{ text: '{AssignedTo}', px: 28, bold: true }] }])
  ;[['In the PI', 'InThePI'], ['Created during the PI', 'Created'], ['Closed', 'Closed'], ['Carried forward', 'CarriedForward']].forEach(([label, name], at) => group.text(padX + at * (287 + 12), 170, 287, 112, [{ runs: [{ text: label, px: 13, tone: 'muted' }] }, { runs: [{ text: `{${name}}`, px: 28, bold: true }] }], tile, 'Card'))
  footer(group)
  // Slide 3: the Feature — its facts, Team, Learnings | Struggles (their fills from the setup), Move to next PI and Review
  // meeting, Remarks, who reviewed it.
  const feature = new SlideWriter(geo)
  feature.text(padX, padTop - 4, 1184, 24, [{ runs: [{ text: 'FEATURE · {GroupName}', px: 12, bold: true, tone: 'accent' }] }])
  feature.text(padX, padTop + 16, 1184, 76, [{ runs: [{ text: '#{FeatureId} {FeatureTitle}', px: 28, bold: true }] }])
  const facts = [['Epic', 'Epic'], ...(present.has('ProductOwner') ? [['Product Owner', 'ProductOwner']] : []), ['Assigned to', 'AssignedTo'], ['State', 'State']]
  const factW = (1184 - 32 * (facts.length - 1)) / facts.length
  facts.forEach(([label, name], at) => feature.text(padX + at * (factW + 32), 128, factW, 48, [{ runs: [{ text: label, px: 12, bold: true, tone: 'muted' }] }, { runs: [{ text: `{${name}}`, px: 15 }] }]))
  if (present.has('Team')) feature.text(padX, 180, 1184, 30, [{ runs: [{ text: 'Team · hours in the PI  ', px: 14, bold: true }, { text: '{Team}', px: 14 }] }])
  feature.text(padX, 216, 580, 250, [{ runs: [{ text: 'Learnings', px: 13, bold: true, tone: 'accent' }] }, { runs: [{ text: '{Learnings}', px: 15 }], bullet: true }])
  feature.text(padX + 604, 216, 580, 250, [{ runs: [{ text: 'Struggles', px: 13, bold: true, tone: 'accent' }] }, { runs: [{ text: '{Struggles}', px: 15 }], bullet: true }])
  feature.text(padX, 476, 1184, 30, [{ runs: [{ text: 'Move to next PI  ', px: 14, bold: true }, { text: '{MoveToNextPI}', px: 14 }, { text: '   ·   Review meeting  ', px: 14, bold: true }, { text: '{ReviewMode}', px: 14 }] }])
  feature.text(padX, 512, 1184, 120, [{ runs: [{ text: 'Additional Remarks', px: 13, bold: true, tone: 'accent' }] }, { runs: [{ text: '{Remarks}', px: 15 }] }])
  feature.text(padX, 636, 1184, 24, [{ runs: [{ text: 'Review by {ReviewedBy}', px: 13, tone: 'muted' }] }])
  footer(feature)
  const { rels, theme, master, layout, header, NS, W, H } = pptxParts
  const slides = [title, group, feature].map((writer) => slideDoc(writer.shapes.join('')))
  const files: [string, string][] = [
    ['[Content_Types].xml', `${header}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>${slides.map((_, at) => `<Override PartName="/ppt/slides/slide${at + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']])],
    ['ppt/presentation.xml', `${header}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, at) => `<p:sldId id="${256 + at}" r:id="rId${at + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`],
    ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ...slides.map((_, at): [string, string, string] => [`rId${at + 3}`, 'slide', `slides/slide${at + 1}.xml`]), [`rId${slides.length + 3}`, 'tableStyles', 'tableStyles.xml']])],
    // The tables' style (Medium Style 2 – Accent 1, PowerPoint's own) named as the default.
    ['ppt/tableStyles.xml', `${header}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="${tableStyle}"/>`],
    ['ppt/slideMasters/slideMaster1.xml', master],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])],
    ['ppt/slideLayouts/slideLayout1.xml', layout],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
    ['ppt/theme/theme1.xml', theme.replace('<a:accent1><a:srgbClr val="0B2A6F"/></a:accent1>', `<a:accent1><a:srgbClr val="${accent}"/></a:accent1>`)],
    ...slides.flatMap((xml, at): [string, string][] => [[`ppt/slides/slide${at + 1}.xml`, xml], [`ppt/slides/_rels/slide${at + 1}.xml.rels`, rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']])]]),
  ]
  return zipBytes(files.map(([name, text]) => [name, encoder.encode(text)]))
}

// ---- the deck (PIR-112…PIR-118) ----
const phTag = (xml: string, type: RegExp) => { for (const match of xml.matchAll(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/g)) { const tag = /<p:ph\b[^>]*\/>/.exec(match[0])?.[0]; if (tag && type.test(/\btype="([^"]+)"/.exec(tag)?.[1] ?? '')) return { tag, xml: match[0] } } return undefined }
const boxOf = (xml: string | undefined) => { const off = xml && /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(xml); return off ? { y: Number(off[2]), cy: Number(off[4]) } : undefined }
function geometryOf(files: Map<string, Uint8Array>, layoutPath: string): Geometry {
  const presentation = read(files, 'ppt/presentation.xml')
  const size = /<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/.exec(presentation)
  const cx = Number(size?.[1] ?? pptxParts.W), cy = Number(size?.[2] ?? pptxParts.H)
  const ex = cx / slideWidth, ey = cy / slideHeight
  const layout = read(files, layoutPath)
  const masterPath = relations(read(files, relsOf(layoutPath))).filter((rel) => typeIs(rel, 'slideMaster')).map((rel) => resolve(layoutPath, rel.target))[0]
  const master = masterPath ? read(files, masterPath) : ''
  const title = phTag(layout, /^(?:title|ctrTitle)$/)
  const titleBox = boxOf(title?.xml) ?? (title ? boxOf(phTag(master, /^title$/)?.xml) : undefined)
  const num = phTag(layout, /^sldNum$/), ftr = phTag(layout, /^ftr$/)
  const tops = [num, ftr].map((entry) => boxOf(entry?.xml) ?? (entry ? boxOf(phTag(master, new RegExp(`^${/type="([^"]+)"/.exec(entry.tag)?.[1]}$`))?.xml) : undefined)).filter((box): box is { y: number; cy: number } => Boolean(box)).map((box) => box.y / ey)
  return {
    ex, ey, ef: Math.min(ex, ey) / 9525,
    ...(title && titleBox ? { titlePh: title.tag, titleBottom: (titleBox.y + titleBox.cy) / ey } : {}),
    footerPh: { ...(num ? { num: num.tag } : {}), ...(ftr ? { ftr: ftr.tag } : {}), ...(tops.length ? { top: Math.min(...tops) } : {}) },
  }
}
export interface DeckResult { bytes: Uint8Array; slides: number; builtIn: boolean; charts: number; warnings: string[] }
// PIR-112: the whole meeting deck from the template (null: the built-in one, PIR-118). A template that fails the checks
// is refused with the reason (it may have been changed in Storage since it was uploaded).
export async function buildMeetingPptx(meeting: Meeting, template: Uint8Array | null, now = new Date()): Promise<DeckResult> {
  const settings = settingsOf(meeting)
  const plan = deckPlan(meeting)
  // PIR-118: the built-in Title shows only the fields in use (the Title and Subtitle while the title page is not used).
  const present = new Set(Object.entries(commonValues(meeting, 1, 1)).filter(([key, value]) => value && (usesTitlePage(settings) || !['QMS', 'Author', 'Dept', 'Date'].includes(key))).map(([key]) => key))
  if (Object.values(meeting.owners ?? {}).some(Boolean)) present.add('ProductOwner')
  if (meeting.features.some((feature) => feature.team?.length)) present.add('Team')
  const bytes = template ?? builtInDeckTemplate({ accent: settings.accent, present })
  const opened = await openTemplate(bytes)
  if (!opened.files || opened.problems.length) throw new Error(`The PowerPoint template cannot be used: ${opened.problems.join(' ')}`)
  const files = opened.files
  const layouts = await layoutSlides(files)
  if (layouts.problems.length) throw new Error(`The PowerPoint template cannot be used: ${layouts.problems.join(' ')}`)
  const [titlePath, groupPath, featurePath] = layouts.slides
  // PIR-160: the template's last slide (more than three) as the closing slide, after every other slide.
  const fullPlan: (DeckSlide | { from: 'closing'; path: string })[] = layouts.closing ? [...plan, { from: 'closing', path: layouts.closing }] : plan
  const layoutOf = (slidePath: string) => relations(read(files, relsOf(slidePath))).filter((rel) => typeIs(rel, 'slideLayout')).map((rel) => resolve(slidePath, rel.target))[0] ?? ''
  const nativeLayout = layoutOf(featurePath)
  const geo = geometryOf(files, nativeLayout)
  const tones: Tones = { learnings: settings.learningsColour, struggles: settings.strugglesColour }
  const org = meetingFooterOrg(meeting), centre = meetingFooter(meeting)
  const sources = { title: read(files, titlePath), group: read(files, groupPath), feature: read(files, featurePath) }
  const relsXml = { title: read(files, relsOf(titlePath)), group: read(files, relsOf(groupPath)), feature: read(files, relsOf(featurePath)) }
  const ownFooter = (xml: string) => /\{SlideNo\}|\{OrgName\}|<p:ph\b[^>]*type="sldNum"/.test(xml)
  // Adds the footer to a copied Group / Feature slide that has none of its own.
  const footerShapes = (source: string, xml: string, footer: Footer) => {
    if (ownFooter(source)) return xml
    const out = new SlideWriter(geometryOf(files, nativeLayout))
    out.id = Math.max(1, ...[...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map((match) => Number(match[1]))) + 10
    drawFooter(out, footer)
    // PM-22 (KB-192): a function replacer — the footer's Org name may hold "$'" or "$&", which a replacement string expands.
    return xml.replace(/<\/p:spTree>/, () => `${out.shapes.join('')}</p:spTree>`)
  }
  const keptRels = (xml: string) => xml.replace(/<Relationship\b[^>]*>/g, (tag) => /\/(?:notesSlide|comments)"/.test(tag) ? '' : tag)
  // PM-17 (KB-197): a layout or closing slide hidden in the template (show="0") is shown in the deck, as in the HTML.
  const shown = (xml: string) => xml.replace(/(<p:sld\b[^>]*?)\s+show="(?:0|false)"/, '$1')
  const total = fullPlan.length
  let charts = 0
  const made = fullPlan.map((entry, at): { xml: string; rels: string } => {
    const footer: Footer = { slideNo: at + 1, slideCount: total, org, centre }
    const common = commonValues(meeting, at + 1, total)
    if (entry.from === 'title') return { xml: shown(fillSlideXml(sources.title, common)), rels: keptRels(relsXml.title) }
    if (entry.from === 'closing') return { xml: shown(fillSlideXml(read(files, entry.path), common)), rels: keptRels(read(files, relsOf(entry.path))) }
    if (entry.from === 'group') return { xml: shown(footerShapes(sources.group, fillSlideXml(sources.group, { ...common, ...entry.values }), footer)), rels: keptRels(relsXml.group) }
    if (entry.from === 'feature') return { xml: shown(footerShapes(sources.feature, fillSlideXml(sources.feature, { ...common, ...entry.values }, tones), footer)), rels: keptRels(relsXml.feature) }
    const done = nativeSlideXml(entry.slide, geo, tones, footer)
    if (done.chart) charts += 1
    return { xml: done.xml, rels: pptxParts.rels([['rId1', 'slideLayout', `../${nativeLayout.replace(/^ppt\//, '')}`]]) }
  })
  // The package: the template's parts without its slides (and their notes, comments and comment authors), then the deck's slides.
  const out = new Map([...files].filter(([name]) => !/^ppt\/(?:slides|notesSlides|comments)\//.test(name) && !authorPart.test(name)))
  made.forEach((slide, at) => { out.set(`ppt/slides/slide${at + 1}.xml`, encoder.encode(slide.xml)); out.set(`ppt/slides/_rels/slide${at + 1}.xml.rels`, encoder.encode(slide.rels)) })
  const presentationRels = read(files, 'ppt/_rels/presentation.xml.rels').replace(/<Relationship\b[^>]*\/relationships\/slide"[^>]*>/g, '').replace(/<Relationship\b[^>]*\/(?:commentAuthors|authors)"[^>]*>/g, '')
  const taken = Math.max(0, ...[...presentationRels.matchAll(/\bId="rId(\d+)"/g)].map((match) => Number(match[1])))
  const slideRels = made.map((_, at) => `<Relationship Id="rId${taken + 1 + at}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${at + 1}.xml"/>`).join('')
  out.set('ppt/_rels/presentation.xml.rels', encoder.encode(presentationRels.replace('</Relationships>', `${slideRels}</Relationships>`)))
  const ids = `<p:sldIdLst>${made.map((_, at) => `<p:sldId id="${256 + at}" r:id="rId${taken + 1 + at}"/>`).join('')}</p:sldIdLst>`
  const presentation = read(files, 'ppt/presentation.xml').replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>|<p:sldIdLst\/>/, ids)
    .replace(/<p:custShowLst>[\s\S]*?<\/p:custShowLst>/, '').replace(/<p:ext uri="\{521415D9-36F7-43E2-AB2F-B90AF26B5E84\}">[\s\S]*?<\/p:ext>/, '')
  out.set('ppt/presentation.xml', encoder.encode(presentation))
  const types = read(files, '[Content_Types].xml').replace(/<Override\b[^>]*PartName="\/ppt\/(?:slides|notesSlides|comments)\/[^"]*"[^>]*\/>|<Override\b[^>]*PartName="\/ppt\/(?:commentAuthors|authors)\.xml"[^>]*\/>/g, '')
    .replace('</Types>', `${made.map((_, at) => `<Override PartName="/ppt/slides/slide${at + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`)
  out.set('[Content_Types].xml', encoder.encode(types))
  const app = files.get('docProps/app.xml')
  if (app) out.set('docProps/app.xml', encoder.encode(decoder.decode(app).replace(/<Slides>\d+<\/Slides>/, `<Slides>${made.length}</Slides>`).replace(/<Notes>\d+<\/Notes>/, '<Notes>0</Notes>')))
  // The file properties name nobody (as the Monthly pack's).
  const core = files.get('docProps/core.xml')
  if (core) out.set('docProps/core.xml', encoder.encode(decoder.decode(core).replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/, '<cp:lastModifiedBy></cp:lastModifiedBy>').replace(/<dc:creator>[^<]*<\/dc:creator>/, '<dc:creator></dc:creator>').replace(/(<dcterms:modified[^>]*>)[^<]*(<\/dcterms:modified>)/, `$1${now.toISOString().replace(/\.\d+Z$/, 'Z')}$2`)))
  // PM-52: no link to content outside the file (D6, the recommended default: hyperlinks kept).
  stripExternalLinks(out)
  const entries = [...out.entries()].sort(([a], [b]) => Number(b === '[Content_Types].xml') - Number(a === '[Content_Types].xml'))
  return { bytes: zipBytes(entries), slides: made.length, builtIn: !template, charts, warnings: [] }
}
export const meetingPptxName = (htmlName: string) => htmlName.replace(/\.html$/, '.pptx')
