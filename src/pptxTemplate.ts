import { unzip, zipBytes } from './xlsx.ts'
import { normalizePackage } from './ooxmlNormalize.ts'
import { externalLinksWarning, stripExternalLinks, unescapeXml } from './pptxLinks.ts'

// The Monthly pack exported in the team's own PowerPoint template (PCK-08). The template is uploaded in Settings →
// Monthly pack and kept only in the private data repository (Storage), never in the app's source: it carries the
// company's branding and a confidentiality marking. The export copies the template file as it is — masters, layouts,
// theme, fonts, pictures, icons and footer — and changes only the text of the boxes it fills, so the design stays the
// template's. Page 1 is the Performance Pulse (Summary), page 2 the 2x2, in the template's order.
//
// The boxes are found by their labels and positions, not by internal shape ids, so a template saved again in
// PowerPoint still works: the text under SUMMARY, under "Demonstrated value" and "Key next steps", under LEADERSHIP
// SUPPORT REQUESTED, the box holding "Risks:" and "Proposed mitigation:", the two decision lines, the overall status
// (its word, symbol and circle), the KPI PULSE rows (label and value side by side), the title and the month line;
// on the 2x2 the four boxes by their titles. Text that does not fit is shrunk (PowerPoint's shrink on overflow, with
// the scale set for the text written).
export { packTemplateFile } from './fileNames.ts'
export const maxTemplateBytes = 10 * 1024 * 1024

export type OverallStatus = 'On Track' | 'At Risk' | 'Off Track'
export const overallStatuses: OverallStatus[] = ['On Track', 'At Risk', 'Off Track']
export interface PulseFill {
  department: string
  monthLine: string
  summary: string[]
  status: string
  takeaways: string[]
  nextSteps: string[]
  decision: string[]
  risks: string[]
  mitigation: string[]
  leadership: string[]
  kpis: { label: string; value: string }[]
  twoByTwo: { deliverables: string[]; observations: string[]; focus: string[]; support: string[] }
}

// ---- XML helpers (only what the slides need) ----
// Characters XML 1.0 does not allow are dropped: control characters other than tab and line breaks, U+FFFE, U+FFFF and a
// lone surrogate (PM-41, KB-193: before, U+FFFE / U+FFFF passed and the .pptx needed repair). Also for pptx.ts.
export const xmlAllowed = (char: string) => { const code = char.codePointAt(0) ?? 0; return code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || code >= 0x10000 }
export const escapeXml = (text: string) => [...text].filter(xmlAllowed).join('').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!)
export { unescapeXml }
interface Shape { start: number; end: number; xml: string; x: number; y: number; cx: number; cy: number; text: string; paragraphs: string[] }
function shapesOf(slide: string): Shape[] {
  const list: Shape[] = []
  for (const match of slide.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)) {
    const xml = match[0]
    const off = /<a:off x="(-?\d+)" y="(-?\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(xml)
    const paragraphs = [...xml.matchAll(/<a:p>[\s\S]*?<\/a:p>|<a:p\/>/g)].map((entry) => entry[0])
    list.push({ start: match.index!, end: match.index! + xml.length, xml, x: Number(off?.[1] ?? 0), y: Number(off?.[2] ?? 0), cx: Number(off?.[3] ?? 0), cy: Number(off?.[4] ?? 0),
      text: paragraphs.map((paragraph) => [...paragraph.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((entry) => unescapeXml(entry[1])).join('')).join('\n').trim(), paragraphs })
  }
  return list
}
const norm = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase()
const labelled = (shapes: Shape[], label: string) => shapes.find((shape) => norm(shape.text) === norm(label))
// The text box under a label: starts at or right of the label's left edge and within its width, below it, wide enough
// to hold text (icons are narrow), not itself a label; the nearest one.
function bodyBelow(shapes: Shape[], label: Shape, labels: string[]) {
  return shapes.filter((shape) => shape !== label && /<p:txBody>/.test(shape.xml) && shape.cx >= 1_000_000 && shape.y > label.y + label.cy / 2
    && shape.x >= label.x - 50_000 && shape.x <= label.x + Math.max(label.cx, 200_000) && !labels.some((name) => norm(shape.text) === norm(name)))
    .sort((a, b) => a.y - b.y)[0]
}
export const pPrOf = (paragraph: string) => /<a:pPr\b[^>]*\/>|<a:pPr\b[\s\S]*?<\/a:pPr>/.exec(paragraph)?.[0] ?? ''
export const rPrOf = (paragraph: string) => /<a:rPr\b[^>]*\/>|<a:rPr\b[\s\S]*?<\/a:rPr>/.exec(paragraph)?.[0] ?? (/<a:endParaRPr\b[^>]*\/>|<a:endParaRPr\b[\s\S]*?<\/a:endParaRPr>/.exec(paragraph)?.[0] ?? '<a:rPr lang="en-US"/>').replace(/a:endParaRPr/g, 'a:rPr')
export const endOf = (paragraph: string) => /<a:endParaRPr\b[^>]*\/>|<a:endParaRPr\b[\s\S]*?<\/a:endParaRPr>/.exec(paragraph)?.[0] ?? ''
// A paragraph like the pattern (its bullet / numbering, spacing and run formatting) with new text.
function paragraphLike(pattern: string, line: string, rPr = rPrOf(pattern)) {
  return line ? `<a:p>${pPrOf(pattern)}<a:r>${rPr.replace(/\s*dirty="\d"/, '')}<a:t>${escapeXml(line)}</a:t></a:r></a:p>` : `<a:p>${pPrOf(pattern)}${endOf(pattern) || rPr.replace(/a:rPr/g, 'a:endParaRPr')}</a:p>`
}
export const sizeOf = (xml: string) => Number(/<a:rPr\b[^>]*\bsz="(\d+)"/.exec(xml)?.[1] ?? /\bsz="(\d+)"/.exec(xml)?.[1] ?? 1000)
// Shrink on overflow: the scale PowerPoint would use for this text (estimated from the box size, the font size and the
// text length), so the slide opens with all text inside the box.
export function fitScale(lines: string[], cx: number, cy: number, sz: number) {
  const point = 12700, size = sz / 100 * point, width = Math.max(cx - 120_000, point), height = Math.max(cy - 20_000, point)
  const rows = (scale: number) => lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length * size * scale * 0.5 / width)), 0)
  for (let scale = 1; scale >= 0.3; scale -= 0.025) if (rows(scale) * size * scale * 1.2 <= height) return Math.round(scale * 1000) / 1000
  return 0.3
}
// True when the text is still too long at the smallest scale.
export const tooLong = (lines: string[], cx: number, cy: number, sz: number) => { const point = 12700, size = sz / 100 * point * 0.3, width = Math.max(cx - 120_000, point); return lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length * size * 0.5 / width)), 0) * size * 1.2 > Math.max(cy - 20_000, point) }
export function withAutofit(shapeXml: string, scale: number) {
  const fit = scale < 1 ? `<a:normAutofit fontScale="${Math.round(scale * 100_000)}" lnSpcReduction="${scale < 0.8 ? 20000 : 10000}"/>` : '<a:normAutofit/>'
  return shapeXml.replace(/<a:bodyPr([^>]*)\/>/, `<a:bodyPr$1>${fit}</a:bodyPr>`).replace(/(<a:bodyPr[^>]*>)([\s\S]*?)(<\/a:bodyPr>)/, (_, open: string, inner: string, close: string) => {
    // The order of the standard: the text warp, the fit, then the 3-D parts and the extensions.
    const rest = inner.replace(/<a:(?:noAutofit|spAutoFit)\/>|<a:normAutofit[^>]*\/>/g, ''), at = rest.search(/<a:(?:scene3d|sp3d|flatTx|extLst)\b/)
    return `${open}${at < 0 ? rest + fit : rest.slice(0, at) + fit + rest.slice(at)}${close}`
  })
}
// Replaces the paragraphs of a shape (from `keep` on) with the given ones, and sets shrink on overflow.
function setParagraphs(shape: Shape, keep: number, paragraphs: string[], lines: string[]) {
  const body = /<p:txBody>([\s\S]*)<\/p:txBody>/.exec(shape.xml)
  if (!body) return shape.xml
  const head = body[1].slice(0, body[1].indexOf(shape.paragraphs[0] ?? '</p:txBody>'))
  const kept = shape.paragraphs.slice(0, keep).join('')
  // PM-22 (KB-192): a function replacer, so "$'", "$&" or "$$" in the text is written as it is (a replacement string would expand them).
  const xml = shape.xml.replace(body[0], () => `<p:txBody>${head}${kept}${paragraphs.join('') || paragraphLike(shape.paragraphs.at(-1) ?? '<a:p/>', '')}</p:txBody>`)
  return withAutofit(xml, fitScale(lines, shape.cx, shape.cy, sizeOf(shape.xml)))
}
// The paragraph to copy for list lines: the first one with a run after the kept ones, else the last one.
const patternOf = (shape: Shape, from = 0) => shape.paragraphs.slice(from).find((paragraph) => /<a:r>/.test(paragraph)) ?? shape.paragraphs.at(-1) ?? '<a:p/>'
const fillList = (shape: Shape, lines: string[], keep = 0) => setParagraphs(shape, keep, lines.map((line) => paragraphLike(patternOf(shape, keep), line)), lines)
// Replaces one shape's text in place (title, status word, …), keeping the first run's formatting. PowerPoint may keep one
// line as several runs: the text goes in the first one and the others are emptied.
const setRunText = (xml: string, text: string) => { let at = 0; return xml.replace(/<a:t>[^<]*<\/a:t>/g, () => at++ ? '<a:t></a:t>' : `<a:t>${escapeXml(text)}</a:t>`) }
// The same for the one paragraph whose whole text fits; undefined leaves the paragraph as it is.
const setLine = (xml: string, make: (text: string) => string | undefined) => xml.replace(/<a:p>[\s\S]*?<\/a:p>/g, (paragraph) => {
  const next = make([...paragraph.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((entry) => unescapeXml(entry[1])).join(''))
  return next == null ? paragraph : setRunText(paragraph, next)
})

const statusLook: Record<OverallStatus, { symbol: string; circle: string; text?: string }> = {
  'On Track': { symbol: '✓', circle: '0E7A11' },
  'At Risk': { symbol: '!', circle: 'E8A317', text: 'B26B00' },
  'Off Track': { symbol: '✕', circle: 'C00000', text: 'C00000' },
}
// PCK-08: no status chosen is "Not set" in grey — never a green On Track nobody judged.
export const notSetStatus = 'Not set'
const notSetLook = { symbol: '–', circle: '7F7F7F', text: '595959' }

// ---- The two slides ----
const pulseLabels = ['SUMMARY', 'OVERALL STATUS', 'KEY TAKEAWAYS', 'Demonstrated value', 'Key next steps', 'DECISION REQUIRED', 'RISKS', 'LEADERSHIP SUPPORT REQUESTED', 'KPI PULSE']
export function fillPulseSlide(slide: string, fill: PulseFill): { xml: string; missing: string[]; tight: string[] } {
  const tight: string[] = []
  const shapes = shapesOf(slide)
  const changes = new Map<Shape, string>()
  const missing: string[] = []
  const change = (shape: Shape | undefined, what: string, make: (shape: Shape) => string) => { if (shape) changes.set(shape, make(shape)); else missing.push(what) }
  // Title "<Department>| Performance Pulse update" and the month line "<Month YYYY> Update".
  const title = shapes.find((shape) => /performance pulse update/i.test(shape.text))
  change(title, 'title', (shape) => setLine(shape.xml, (text) => {
    const named = /^([^|]*)\|(.*Performance Pulse update.*)$/i.exec(text)
    if (named) return fill.department.trim() ? `${fill.department.trim()}|${named[2]}` : undefined
    return /^\s*[A-Z][a-z]+ \d{4} Update\s*$/.test(text) ? fill.monthLine : undefined
  }))
  const body = (label: string, what: string, lines: string[]) => { const found = labelled(shapes, label); change(found && bodyBelow(shapes, found, pulseLabels), what, (shape) => { if (tooLong(lines, shape.cx, shape.cy, sizeOf(shape.xml))) tight.push(what); return fillList(shape, lines) }) }
  body('SUMMARY', 'Summary', fill.summary)
  body('Demonstrated value', 'Key takeaways', fill.takeaways)
  body('Key next steps', 'Key next steps', fill.nextSteps)
  body('LEADERSHIP SUPPORT REQUESTED', 'Leadership support requested', fill.leadership)
  // Risks: the "Risks:" heading, its bullets, the "Proposed mitigation:" heading and its bullets, as in the template.
  const risks = shapes.find((shape) => /^risks:/im.test(shape.text) && /proposed mitigation:/i.test(shape.text))
  change(risks, 'Risks', (shape) => {
    const heading = shape.paragraphs.find((paragraph) => /<a:t>\s*Risks:\s*<\/a:t>/.test(paragraph)) ?? shape.paragraphs[0]
    const mitigation = shape.paragraphs.find((paragraph) => /Proposed mitigation:/.test(paragraph)) ?? heading
    const bullet = shape.paragraphs.find((paragraph) => /<a:buChar\b/.test(paragraph) && /<a:r>/.test(paragraph)) ?? heading
    const list = (lines: string[]) => (lines.length ? lines : ['']).map((line) => paragraphLike(bullet, line))
    const all = ['Risks:', ...fill.risks, 'Proposed mitigation:', ...fill.mitigation]
    if (tooLong(all, shape.cx, shape.cy, sizeOf(shape.xml))) tight.push('Risks')
    return setParagraphs(shape, 0, [heading, ...list(fill.risks), mitigation, ...list(fill.mitigation)], all)
  })
  // Decision required: the first line in the bracketed headline, the rest in the line below it.
  const headline = shapes.find((shape) => /^\[[^\]]*\]$/.test(shape.text.replace(/\s+/g, ' ')))
  const detail = shapes.find((shape) => norm(shape.text) === 'placeholder')
  change(headline, 'Decision required', (shape) => fillList(shape, fill.decision.slice(0, 1)))
  change(detail, 'Decision required (detail)', (shape) => { if (tooLong(fill.decision.slice(1), shape.cx, shape.cy, sizeOf(shape.xml))) tight.push('Decision required'); return fillList(shape, fill.decision.slice(1)) })
  // Overall status: the word, the symbol in the circle, and the circle's colour.
  const word = shapes.find((shape) => overallStatuses.some((status) => norm(status) === norm(shape.text)))
  const chosen = overallStatuses.find((status) => norm(status) === norm(fill.status))
  const look = chosen ? statusLook[chosen] : notSetLook
  change(word, 'Overall status', (shape) => { const xml = setRunText(shape.xml, chosen ?? notSetStatus); return look.text ? xml.replace(/<a:srgbClr val="[0-9A-F]{6}"\/>/gi, `<a:srgbClr val="${look.text}"/>`) : xml })
  const symbol = shapes.find((shape) => /^[✓✔!✕✖×]$/.test(shape.text))
  change(symbol, 'Overall status symbol', (shape) => setRunText(shape.xml, look.symbol))
  const circle = symbol && shapes.find((shape) => /prst="ellipse"/.test(shape.xml) && Math.abs(shape.x - symbol.x) < 50_000 && Math.abs(shape.y - symbol.y) < 50_000)
  if (circle) changes.set(circle, circle.xml.replace(/(<p:spPr>[\s\S]*?<a:solidFill>)<a:srgbClr val="[0-9A-F]{6}"\/>/i, `$1<a:srgbClr val="${look.circle}"/>`))
  // KPI PULSE: the rows under the label, a name on the left and its value on the right, filled in order.
  const kpi = shapes.find((shape) => norm(shape.text) === 'kpi pulse')
  if (!kpi) missing.push('KPI Pulse')
  else {
    // The rows stop at the bottom of the KPI box (the frame under the label), so the footer below is never taken.
    const frame = shapes.filter((shape) => shape !== kpi && shape.cx >= kpi.cx * 0.9 && shape.y <= kpi.y + kpi.cy && shape.y + shape.cy > kpi.y + kpi.cy).sort((a, b) => b.cy - a.cy)[0]
    const bottom = frame ? frame.y + frame.cy : kpi.y + 1_300_000
    const inside = shapes.filter((shape) => shape !== kpi && /<p:txBody>/.test(shape.xml) && /<a:r>|<a:endParaRPr/.test(shape.xml) && shape.y > kpi.y + kpi.cy / 2 && shape.y + shape.cy / 2 < bottom && shape.x >= kpi.x - 50_000 && shape.x < kpi.x + kpi.cx && shape.cx < kpi.cx * 0.8 && shape.cy < 400_000)
    const split = kpi.x + kpi.cx * 0.55
    const names = inside.filter((shape) => shape.x < split).sort((a, b) => a.y - b.y)
    const values = inside.filter((shape) => shape.x >= split)
    names.forEach((name, index) => {
      const row = fill.kpis[index]
      changes.set(name, setRunText(name.xml, row?.label ?? ''))
      const near = values.filter((value) => Math.abs(value.y - name.y) < 90_000).sort((a, b) => Number(Boolean(b.text)) - Number(Boolean(a.text)) || Math.abs(a.y - name.y) - Math.abs(b.y - name.y))
      near.forEach((value, at) => changes.set(value, at === 0 ? (/<a:t>/.test(value.xml) ? setRunText(value.xml, row?.value ?? '') : fillList(value, [row?.value ?? ''])) : value.xml.replace(/<a:t>[^<]*<\/a:t>/g, '<a:t></a:t>')))
    })
    if (fill.kpis.length > names.length) missing.push(`KPI rows beyond the template's ${names.length}`)
  }
  let xml = slide
  for (const [shape, next] of [...changes.entries()].sort((a, b) => b[0].start - a[0].start)) xml = xml.slice(0, shape.start) + next + xml.slice(shape.end)
  return { xml, missing, tight }
}

export function fillTwoByTwoSlide(slide: string, fill: PulseFill['twoByTwo']): { xml: string; missing: string[]; tight: string[] } {
  const tight: string[] = []
  const shapes = shapesOf(slide)
  const boxes: [string, string[]][] = [['Actions/Deliverables Realized', fill.deliverables], ['Observations, Challenges & Risks', fill.observations], ['Focus Areas for Next Months', fill.focus], ['Support Requested / Topics to Highlight', fill.support]]
  const missing: string[] = []
  let xml = slide
  const changes: [Shape, string][] = []
  const found = boxes.map(([title, lines]) => ({ title, lines, shape: shapes.find((entry) => norm(entry.text.split('\n')[0]) === norm(title)) }))
  // One look for the lines of all four boxes: the template's bulleted line (the boxes differ in the template), in the
  // titles' colour at 10 pt and the theme's body font; the title stays each box's first paragraph.
  const bulleted = found.flatMap((entry) => entry.shape?.paragraphs.slice(1) ?? []).find((paragraph) => /<a:buChar\b/.test(paragraph))
  const pattern = bulleted ?? '<a:p><a:pPr marL="171450" indent="-171450"><a:buFont typeface="Arial"/><a:buChar char="•"/></a:pPr></a:p>'
  for (const { title, lines, shape } of found) {
    if (!shape) { missing.push(title); continue }
    const colour = /<a:srgbClr val="([0-9A-F]{6})"\/>/i.exec(rPrOf(shape.paragraphs[0]))?.[1] ?? '002060'
    const rPr = `<a:rPr lang="en-US" sz="1000" b="0"><a:solidFill><a:srgbClr val="${colour}"/></a:solidFill></a:rPr>`
    if (tooLong([title, ...lines], shape.cx, shape.cy, sizeOf(shape.xml))) tight.push(title)
    changes.push([shape, setParagraphs(shape, 1, lines.map((line) => paragraphLike(pattern, line, rPr)), [title, ...lines])])
  }
  for (const [shape, next] of changes.sort((a, b) => b[0].start - a[0].start)) xml = xml.slice(0, shape.start) + next + xml.slice(shape.end)
  return { xml, missing, tight }
}

// ---- The file ----
export async function slidesOf(files: Map<string, Uint8Array>) {
  const decoder = new TextDecoder()
  const presentation = decoder.decode(files.get('ppt/presentation.xml') ?? new Uint8Array())
  const rels = decoder.decode(files.get('ppt/_rels/presentation.xml.rels') ?? new Uint8Array())
  const targets = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((match) => [/Id="([^"]+)"/.exec(match[0])?.[1] ?? '', /Target="([^"]+)"/.exec(match[0])?.[1] ?? '']))
  return [...presentation.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map((match) => `ppt/${(targets.get(match[1]) ?? '').replace(/^\/?ppt\//, '')}`).filter((path) => files.has(path))
}
// PM-71 (KB-194): the one safe opening of an uploaded PowerPoint template, for the Monthly pack (PCK-08) and the PI Review
// Meeting (PIR-110; SM-400…SM-409) alike — size cap, at most 100 MB unpacked (the zip reader's cap) and 2,000 parts, no
// part with an unsafe name ("..", a leading "/" or "\", a drive letter, a control character), a presentation (not a
// .potx or .ppsx), no macros or ActiveX, no DOCTYPE or ENTITY in any XML part. Before, the Monthly pack's check had only
// the size cap and the zip reader's cap.
export const maxTemplateEntries = 2000
const unsafeName = (name: string) => /(^|\/)\.\.(\/|$)/.test(name) || /^[/\\]/.test(name) || name.includes('\\') || /^[A-Za-z]:/.test(name) || [...name].some((char) => char.charCodeAt(0) < 32)
export async function openPptxSafely(bytes: Uint8Array): Promise<{ files?: Map<string, Uint8Array>; problems: string[] }> {
  if (bytes.length > maxTemplateBytes) return { problems: [`The template is larger than ${maxTemplateBytes / 1024 / 1024} MB.`] }
  let files: Map<string, Uint8Array>
  try { files = await unzip(bytes) } catch (failure) {
    return { problems: [/too large/i.test(failure instanceof Error ? failure.message : '') ? 'The template unpacks to more than 100 MB: it is refused.' : 'This is not a PowerPoint (.pptx) file.'] }
  }
  const decoder = new TextDecoder()
  const problems: string[] = []
  if (files.size > maxTemplateEntries) problems.push(`The template holds more than ${maxTemplateEntries} parts: it is refused.`)
  if ([...files.keys()].some(unsafeName)) problems.push('The template holds a part with an unsafe name (“..”, a leading “/” or “\\”): it is refused.')
  const types = decoder.decode(files.get('[Content_Types].xml') ?? new Uint8Array())
  if (!files.has('ppt/presentation.xml') || !types) return { problems: [...problems, 'This is not a PowerPoint (.pptx) file.'] }
  if (/macroEnabled/i.test(types) || [...files.keys()].some((name) => /vbaProject\.bin$/i.test(name) || /^ppt\/activeX\//i.test(name))) problems.push('The template holds macros or ActiveX controls (a .pptm): save it as a PowerPoint Presentation (.pptx) without macros.')
  else if (!/presentationml\.presentation\.main\+xml/.test(types)) problems.push('This is not a PowerPoint Presentation (.pptx) — a template (.potx) or show (.ppsx)? Save it as .pptx.')
  for (const [name, data] of files) if (/\.(xml|rels)$/i.test(name) && /<!DOCTYPE|<!ENTITY/i.test(decoder.decode(data))) { problems.push('The template holds an XML part with a DOCTYPE or ENTITY declaration: it is refused.'); break }
  return { files, problems }
}

// Checks an uploaded template: a PowerPoint file with a Performance Pulse slide and a 2x2 slide this export can fill.
// PCK-08: every part in one spelling (PIR-190), so every link to outside the file is recognised and the text is found
// whatever program saved the file. The readers above look for the bare tags: the attributes a shape, paragraph, run or
// text may carry (xml:space, a namespace of the app's four) go, the namespaces to the slide itself. A slide that is not
// well formed is refused (null: fine).
const slidePart = /^ppt\/slides\/[^/]+\.xml$/i
const packNs = { a: 'http://schemas.openxmlformats.org/drawingml/2006/main', r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', p: 'http://schemas.openxmlformats.org/presentationml/2006/main' }
const bareTags = (xml: string) => xml
  .replace(/<(p:sp|p:txBody|a:p|a:r|a:t)((?: (?:xml:space|xmlns:(?:a|p|r|mc))="[^"]*")+)(\/?)>/g, '<$1$3>').replace(/<a:t\/>/g, '<a:t></a:t>')
  .replace(/<p:sld(?=[\s>])[^>]*/, (root) => `${root}${Object.entries(packNs).filter(([prefix]) => !root.includes(` xmlns:${prefix}=`)).map(([prefix, uri]) => ` xmlns:${prefix}="${uri}"`).join('')}`)
function tidyParts(files: Map<string, Uint8Array>): string | null {
  const infos = normalizePackage(files), decoder = new TextDecoder(), encoder = new TextEncoder()
  for (const [name, info] of infos) if (slidePart.test(name)) {
    if (!info.scanned) return 'A slide of the template is not well formed: open it in PowerPoint and save it again.'
    files.set(name, encoder.encode(bareTags(decoder.decode(files.get(name)!))))
  }
  return null
}
// The text of a slide, a paragraph per line, whatever runs it is split over.
const slideWords = (slide: string) => slide.split('</a:p>').map((part) => [...part.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((match) => unescapeXml(match[1])).join('')).join('\n')
const isPulse = (slide: string) => /KPI PULSE/i.test(slideWords(slide)), isGrid = (slide: string) => /Actions\/Deliverables Realized/i.test(slideWords(slide))
// The names of reviewers and the speaker notes of the template do not travel with the pack (as in the PI Review deck).
const privatePart = /^ppt\/(?:comments|notesSlides)\/|^ppt\/(?:commentAuthors|authors)\.xml$/i
function dropPrivateParts(files: Map<string, Uint8Array>) {
  const gone = [...files.keys()].filter((name) => privatePart.test(name))
  if (!gone.length) return
  for (const name of gone) files.delete(name)
  const decoder = new TextDecoder(), encoder = new TextEncoder()
  const without = (name: string, pattern: RegExp) => { const data = files.get(name); if (data) files.set(name, encoder.encode(decoder.decode(data).replace(pattern, ''))) }
  without('[Content_Types].xml', /<Override\b[^>]*PartName="\/ppt\/(?:(?:comments|notesSlides)\/[^"]*|(?:commentAuthors|authors)\.xml)"[^>]*\/>/gi)
  for (const name of files.keys()) if (/^ppt\/(?:slides\/)?_rels\/[^/]+\.rels$/i.test(name)) without(name, /<Relationship\b[^>]*\/(?:comments|notesSlide|commentAuthors|authors)"[^>]*>/g)
}
export async function checkTemplate(bytes: Uint8Array): Promise<{ problems: string[]; warnings: string[] }> {
  const opened = await openPptxSafely(bytes)
  if (!opened.files || opened.problems.length) return { problems: opened.problems, warnings: [] }
  const files = opened.files
  const broken = tidyParts(files)
  if (broken) return { problems: [broken], warnings: [] }
  const decoder = new TextDecoder()
  const slides = (await slidesOf(files)).map((path) => decoder.decode(files.get(path)!))
  const pulse = slides.find(isPulse), grid = slides.find(isGrid)
  const problems = [...(pulse ? [] : ['No Performance Pulse slide (with KPI PULSE) was found.']), ...(grid ? [] : ['No 2x2 slide (with "Actions/Deliverables Realized") was found.'])]
  const empty: PulseFill = { department: '', monthLine: '', summary: [], status: '', takeaways: [], nextSteps: [], decision: [], risks: [], mitigation: [], leadership: [], kpis: [], twoByTwo: { deliverables: [], observations: [], focus: [], support: [] } }
  const warnings = [...(pulse ? fillPulseSlide(pulse, empty).missing.filter((entry) => !entry.startsWith('KPI rows')) : []), ...(grid ? fillTwoByTwoSlide(grid, empty.twoByTwo).missing : [])]
  const linked = externalLinksWarning(stripExternalLinks(files))
  return { problems, warnings: [...warnings.map((entry) => `Not found in the template: ${entry}.`), ...(linked ? [linked] : [])] }
}
// The template with the pack's text: every other part of the file is kept as it is. The file properties name nobody.
export async function fillTemplate(bytes: Uint8Array, fill: PulseFill, now = new Date()): Promise<{ bytes: Uint8Array; missing: string[]; tight: string[] }> {
  // PM-71: checked again before use (it may have been changed in Storage since it was uploaded).
  const opened = await openPptxSafely(bytes)
  if (!opened.files || opened.problems.length) throw new Error(`The PowerPoint template cannot be used: ${opened.problems.join(' ')}`)
  const files = opened.files
  const broken = tidyParts(files)
  if (broken) throw new Error(`The PowerPoint template cannot be used: ${broken}`)
  dropPrivateParts(files)
  const decoder = new TextDecoder(), encoder = new TextEncoder()
  stripExternalLinks(files) // PCK-08 (M07-021): opening the pack fetches nothing
  const missing: string[] = [], tight: string[] = []
  for (const path of await slidesOf(files)) {
    const slide = decoder.decode(files.get(path)!)
    if (isPulse(slide)) { const done = fillPulseSlide(slide, fill); files.set(path, encoder.encode(done.xml)); missing.push(...done.missing); tight.push(...done.tight) }
    else if (isGrid(slide)) { const done = fillTwoByTwoSlide(slide, fill.twoByTwo); files.set(path, encoder.encode(done.xml)); missing.push(...done.missing); tight.push(...done.tight) }
  }
  const core = files.get('docProps/core.xml')
  if (core) files.set('docProps/core.xml', encoder.encode(decoder.decode(core).replace(/<cp:lastModifiedBy>[^<]*<\/cp:lastModifiedBy>/, '<cp:lastModifiedBy></cp:lastModifiedBy>').replace(/<dc:creator>[^<]*<\/dc:creator>/, '<dc:creator></dc:creator>').replace(/(<dcterms:modified[^>]*>)[^<]*(<\/dcterms:modified>)/, `$1${now.toISOString().replace(/\.\d+Z$/, 'Z')}$2`)))
  const app = files.get('docProps/app.xml')
  if (app) files.set('docProps/app.xml', encoder.encode(decoder.decode(app).replace(/<(Company|Manager)>[^<]*<\/\1>/g, '<$1></$1>').replace(/<Notes>\d+<\/Notes>/, '<Notes>0</Notes>')))
  // [Content_Types].xml first, as PowerPoint writes it.
  const entries = [...files.entries()].sort(([a], [b]) => Number(b === '[Content_Types].xml') - Number(a === '[Content_Types].xml'))
  return { bytes: zipBytes(entries), missing, tight }
}
