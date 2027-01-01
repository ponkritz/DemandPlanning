// PIR-110, PIR-168, PIR-190 (KB-232): the XML of an uploaded PowerPoint
// template in ONE spelling before anything reads it, whatever program saved it (PowerPoint for Windows, Mac or the web,
// Google Slides, LibreOffice, a "Strict Open XML" file, a tool that writes its own prefixes).
//
// The readers of the template (the upload check, the .pptx fill, the HTML deck) find text with fixed patterns (no DOM):
// `<a:p>`, `<a:r>`, `<a:t>`, `<p:sp>`. A file may say the same with other words — DrawingML bound to another prefix
// (`<d:p>`) or as the default namespace (`<p xmlns="…drawingml/2006/main">`), the Strict namespaces
// (`http://purl.oclc.org/ooxml/…`), attributes, single quotes, spaces or new lines inside the tags, text in CDATA or as
// character references. normalizeXml rewrites each part to the canonical spelling: the prefixes bound to the DrawingML,
// PresentationML, relationships and markup-compatibility namespaces become a:, p:, r:, mc: (another prefix that used one of
// these names is renamed), the package relationships and content types the default namespace, the Strict namespaces and
// relationship types their Transitional ones (Strict's percentages, lengths in in / cm / mm / pt and true / false as
// Transitional numbers), every tag written `<name attr="value">`, whitespace between tags dropped (not inside a:t), CDATA
// and character references as escaped text. What it saw is kept (prefixes, Strict, AlternateContent …) for the Template check.
//
// Untrusted input (SM-443): it runs only on a file that passed openPptxSafely (size cap, part count, names, no DOCTYPE or
// ENTITY, no macros). One linear scan per part, no regular expression with nested repetition over the part, no DOM, no
// entity expansion (only the five XML entities and numeric references to allowed characters); a part it cannot scan
// (not well formed) is kept as it is. Pure: no DOM, Git or network.
import { escapeXml, xmlAllowed } from './pptxTemplate.ts'

export const dmlNs = 'http://schemas.openxmlformats.org/drawingml/2006/main'
export const pmlNs = 'http://schemas.openxmlformats.org/presentationml/2006/main'
export const relNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
export const mcNs = 'http://schemas.openxmlformats.org/markup-compatibility/2006'
const pkgRelNs = 'http://schemas.openxmlformats.org/package/2006/relationships'
const typesNs = 'http://schemas.openxmlformats.org/package/2006/content-types'
// The canonical prefix of each namespace this app reads ('' the default namespace).
const canonical = new Map<string, string>([[dmlNs, 'a'], [pmlNs, 'p'], [relNs, 'r'], [mcNs, 'mc'], [pkgRelNs, ''], [typesNs, '']])
const reserved = new Set(['a', 'p', 'r', 'mc'])
// Strict → Transitional (ISO/IEC 29500-1 Annex A): …/purl.oclc.org/ooxml/<area>/<name> → …/<area>/2006/<name>.
const strictNames: Record<string, string> = { extendedProperties: 'extended-properties', customProperties: 'custom-properties' }
export const transitional = (uri: string) => {
  const found = /^http:\/\/purl\.oclc\.org\/ooxml\/(drawingml|presentationml|officeDocument|spreadsheetml|wordprocessingml)\/(.+)$/.exec(uri)
  if (!found) return uri
  const path = found[2].split('/').map((part) => strictNames[part] ?? part).join('/')
  return `http://schemas.openxmlformats.org/${found[1]}/2006/${path}`
}
const isStrict = (uri: string) => uri.startsWith('http://purl.oclc.org/ooxml/')

// What a part looked like before it was rewritten (for the Template check, PIR-190) — never its text.
export interface PartInfo {
  dml: string[]; pml: string[]          // the prefixes bound to DrawingML / PresentationML that elements used ('' default)
  strict: boolean                        // Strict Open XML namespaces
  tagExtras: number                      // a:p / a:r / a:t tags with attributes, quotes or spaces beyond the bare tag
  cdata: number                          // CDATA sections and character references in text
  scanned: boolean                       // false: not well formed, kept as it is
}
const emptyInfo = (): PartInfo => ({ dml: [], pml: [], strict: false, tagExtras: 0, cdata: 0, scanned: true })

interface Frame { bind: Map<string, string>; rename: Map<string, string>; name: string; out: string; keepSpace: boolean }
// Attributes whose Strict value may be a length with a unit (ST_UniversalMeasure) or a percentage, or a boolean word.
const measureAttrs = new Set(['x', 'y', 'cx', 'cy', 'w', 'h', 'marL', 'marR', 'marT', 'marB', 'indent', 'lIns', 'tIns', 'rIns', 'bIns', 'defTabSz', 'dist', 'spc'])
const booleanAttrs = new Set(['b', 'i', 'hMerge', 'vMerge', 'firstRow', 'lastRow', 'firstCol', 'lastCol', 'bandRow', 'bandCol', 'flipH', 'flipV', 'showMasterSp', 'show', 'txBox', 'noGrp', 'dirty', 'err', 'smtClean', 'hasCustomPrompt', 'userDrawn', 'hidden', 'rtlCol', 'anchorCtr', 'upright'])
const emuPer: Record<string, number> = { in: 914400, cm: 360000, mm: 36000, pt: 12700, pc: 152400, pi: 152400 }
function strictValue(name: string, value: string): string {
  const percent = /^(-?\d+(?:\.\d+)?)%$/.exec(value)
  if (percent) return String(Math.round(Number(percent[1]) * 1000))
  const measure = measureAttrs.has(name) ? /^(-?\d+(?:\.\d+)?)(in|cm|mm|pt|pc|pi)$/.exec(value) : null
  if (measure) return String(Math.round(Number(measure[1]) * emuPer[measure[2]]))
  if (booleanAttrs.has(name) && (value === 'true' || value === 'false')) return value === 'true' ? '1' : '0'
  return value
}
const isSpace = (char: string) => char === ' ' || char === '\t' || char === '\n' || char === '\r'
const nameEnd = (xml: string, at: number) => { let end = at; while (end < xml.length && !isSpace(xml[end]) && xml[end] !== '/' && xml[end] !== '>' && xml[end] !== '=') end += 1; return end }
const split = (qname: string): [string, string] => { const colon = qname.indexOf(':'); return colon < 0 ? ['', qname] : [qname.slice(0, colon), qname.slice(colon + 1)] }
// Text between tags: CDATA and numeric references to allowed characters as escaped text (the five entities kept).
function textOf(raw: string, info: PartInfo): string {
  return raw.replace(/&#(x[0-9A-Fa-f]{1,6}|\d{1,7});/g, (match, code: string) => {
    const point = code.startsWith('x') ? parseInt(code.slice(1), 16) : parseInt(code, 10)
    if (!Number.isFinite(point) || point <= 0 || point > 0x10ffff) return match
    const char = String.fromCodePoint(point)
    if (!xmlAllowed(char)) return match
    info.cdata += 1
    return escapeXml(char)
  })
}

// One part in the canonical spelling (see the head of the file); the part as it was when it cannot be scanned.
export function normalizeXml(xml: string): { xml: string; info: PartInfo } {
  const info = emptyInfo()
  const fail = () => ({ xml, info: { ...emptyInfo(), scanned: false } })
  const taken = new Set([...xml.matchAll(/xmlns:([A-Za-z_][\w.-]*)=/g)].map((match) => match[1]))
  let fresh = 0
  const freshName = () => { let name: string; do { name = `ns${fresh++}` } while (taken.has(name)); taken.add(name); return name }
  const stack: Frame[] = [{ bind: new Map([['xml', 'http://www.w3.org/XML/1998/namespace']]), rename: new Map(), name: '', out: '', keepSpace: false }]
  const lookup = (prefix: string) => { for (let at = stack.length - 1; at >= 0; at -= 1) { const uri = stack[at].bind.get(prefix); if (uri !== undefined) return uri } return undefined }
  const renamed = (prefix: string) => { for (let at = stack.length - 1; at >= 0; at -= 1) { const name = stack[at].rename.get(prefix); if (name !== undefined) return name } return prefix }
  const outPrefix = (prefix: string) => { if (prefix === 'xml') return 'xml'; const uri = lookup(prefix); const known = uri === undefined ? undefined : canonical.get(transitional(uri)); return known ?? renamed(prefix) }
  const outName = (qname: string) => { const [prefix, local] = split(qname); const out = outPrefix(prefix); return out ? `${out}:${local}` : local }
  const out: string[] = []
  let at = 0
  while (at < xml.length) {
    const lt = xml.indexOf('<', at)
    const raw = lt < 0 ? xml.slice(at) : xml.slice(at, lt)
    if (raw) {
      // Whitespace between tags is dropped in the parts this app reads (it never matters there), kept inside a:t and
      // under xml:space="preserve".
      const top = stack[stack.length - 1]
      if (!/^[ \t\r\n]*$/.test(raw) || top.keepSpace || !top.out || !canonicalOut(top.out)) out.push(textOf(raw, info))
    }
    if (lt < 0) break
    if (xml.startsWith('<!--', lt)) { const end = xml.indexOf('-->', lt + 4); if (end < 0) return fail(); out.push(xml.slice(lt, end + 3)); at = end + 3; continue }
    if (xml.startsWith('<![CDATA[', lt)) { const end = xml.indexOf(']]>', lt + 9); if (end < 0) return fail(); info.cdata += 1; out.push(escapeXml(xml.slice(lt + 9, end))); at = end + 3; continue }
    if (xml.startsWith('<?', lt)) { const end = xml.indexOf('?>', lt + 2); if (end < 0) return fail(); out.push(xml.slice(lt, end + 2)); at = end + 2; continue }
    if (xml.startsWith('<!', lt)) return fail()
    if (xml[lt + 1] === '/') {
      const gt = xml.indexOf('>', lt)
      if (gt < 0 || stack.length < 2) return fail()
      const name = xml.slice(lt + 2, gt).trim(), frame = stack[stack.length - 1]
      if (name !== frame.name) return fail()
      out.push(`</${frame.out}>`)
      stack.pop()
      at = gt + 1
      continue
    }
    // A start tag: its name, its attributes (quoted with " or '), then > or />.
    const end = nameEnd(xml, lt + 1), name = xml.slice(lt + 1, end)
    if (!name) return fail()
    const attrs: [string, string][] = []
    let pos = end, self = false, extras = false
    for (;;) {
      const before = pos
      while (pos < xml.length && isSpace(xml[pos])) pos += 1
      if (pos >= xml.length) return fail()
      if (xml[pos] === '>') { if (pos > before) extras = true; pos += 1; break }
      if (xml[pos] === '/' && xml[pos + 1] === '>') { if (pos > before) extras = true; self = true; pos += 2; break }
      if (pos === before) return fail()
      if (xml.slice(before, pos) !== ' ') extras = true
      const attrEnd = nameEnd(xml, pos), attrName = xml.slice(pos, attrEnd)
      if (!attrName) return fail()
      pos = attrEnd
      while (pos < xml.length && isSpace(xml[pos])) pos += 1
      if (xml[pos] !== '=') return fail()
      pos += 1
      while (pos < xml.length && isSpace(xml[pos])) pos += 1
      const quote = xml[pos]
      if (quote !== '"' && quote !== "'") return fail()
      if (pos !== attrEnd + 1 || quote === "'") extras = true
      const close = xml.indexOf(quote, pos + 1)
      if (close < 0) return fail()
      const value = xml.slice(pos + 1, close)
      attrs.push([attrName, quote === "'" ? value.replace(/"/g, '&quot;') : value])
      pos = close + 1
    }
    // The namespaces this element declares: the known ones under their canonical prefix, the rest kept (renamed when they
    // used a canonical name).
    const frame: Frame = { bind: new Map(), rename: new Map(), name, out: '', keepSpace: stack[stack.length - 1].keepSpace }
    const decls = new Map<string, string>()
    for (const [attrName, value] of attrs) {
      if (attrName !== 'xmlns' && !attrName.startsWith('xmlns:')) continue
      const prefix = attrName === 'xmlns' ? '' : attrName.slice(6)
      frame.bind.set(prefix, value)
      if (isStrict(value)) info.strict = true
      const uri = transitional(value), known = canonical.get(uri)
      if (known !== undefined) { decls.set(known, uri); continue }
      if (prefix && reserved.has(prefix)) { const next = freshName(); frame.rename.set(prefix, next); decls.set(next, uri) } else decls.set(prefix, uri)
    }
    stack.push(frame)
    const [prefix, local] = split(name)
    const uri = lookup(prefix), canon = uri === undefined ? undefined : canonical.get(transitional(uri))
    if (canon === 'a' && !info.dml.includes(prefix)) info.dml.push(prefix)
    if (canon === 'p' && !info.pml.includes(prefix)) info.pml.push(prefix)
    frame.out = outName(name)
    if (canon === 'a' && (local === 'p' || local === 'r' || local === 't') && (extras || attrs.some(([attrName]) => !attrName.startsWith('xmlns')))) info.tagExtras += 1
    const strictDoc = info.strict
    const written: string[] = []
    for (const [key, value] of decls) written.push(` ${key ? `xmlns:${key}` : 'xmlns'}="${value}"`)
    for (const [attrName, value] of attrs) {
      if (attrName === 'xmlns' || attrName.startsWith('xmlns:')) continue
      const [attrPrefix, attrLocal] = split(attrName)
      const outAttr = attrPrefix ? `${outPrefix(attrPrefix)}:${attrLocal}` : attrLocal
      if (attrName === 'xml:space') frame.keepSpace = value === 'preserve'
      // Strict: the presentation's conformance="strict" goes (the part is Transitional now).
      if (outAttr === 'conformance' && frame.out === 'p:presentation') continue
      let next = value
      if (/^mc:(?:Ignorable|MustUnderstand)$/.test(outAttr) || (outAttr === 'Requires' && frame.out === 'mc:Choice')) next = value.split(/\s+/).filter(Boolean).map(outPrefix).join(' ')
      else if (/^mc:(?:ProcessContent|PreserveElements|PreserveAttributes)$/.test(outAttr)) next = value.split(/\s+/).filter(Boolean).map((token) => { const [tokenPrefix, tokenLocal] = split(token); return tokenPrefix ? `${outPrefix(tokenPrefix)}:${tokenLocal}` : token }).join(' ')
      else if (outAttr === 'Type' && frame.out === 'Relationship') next = transitional(value)
      else if (canon && !attrPrefix && booleanAttrs.has(attrLocal) && (value === 'true' || value === 'false')) next = value === 'true' ? '1' : '0'
      else if (strictDoc && canon && /^(?:a|p)$/.test(canon) && !attrPrefix) next = strictValue(attrLocal, value)
      written.push(` ${outAttr}="${next}"`)
    }
    if (canon === 'a' && local === 't') frame.keepSpace = true
    out.push(`<${frame.out}${written.join('')}${self ? '/>' : '>'}`)
    if (self) stack.pop()
    at = pos
  }
  if (stack.length !== 1) return fail()
  return { xml: out.join(''), info }
}
// An element written under one of the canonical prefixes (or the default namespace of the package parts): its whitespace
// between tags can go.
const canonicalOut = (name: string) => /^(?:a|p|mc|r):/.test(name) || /^(?:Relationships|Relationship|Types|Default|Override)$/.test(name)

// The XML parts of a package in the canonical spelling, in place; what each part looked like, by path.
export function normalizePackage(files: Map<string, Uint8Array>): Map<string, PartInfo> {
  const decoder = new TextDecoder(), encoder = new TextEncoder(), infos = new Map<string, PartInfo>()
  for (const [path, bytes] of [...files]) {
    if (!/\.(?:xml|rels)$/i.test(path)) continue
    const text = decoder.decode(bytes)
    const done = normalizeXml(text)
    infos.set(path, done.info)
    if (done.xml !== text) files.set(path, encoder.encode(done.xml))
  }
  return infos
}

// ---- mc:AlternateContent (PIR-168, PIR-190): the first mc:Choice this app understands, else mc:Fallback ----
// Understood: a Choice that requires only DrawingML, PresentationML or the relationships (what this app reads); a Choice
// for an Office extension (p14, a14 …) is not, so its Fallback is used; without a Fallback nothing is shown (as Office does).
const understood = new Set(['a', 'p', 'r'])
// The extent of the element that starts at `start` (a tag `<name …>`), nested elements of the same name counted.
export function elementAt(xml: string, start: number, name: string): number {
  const open = new RegExp(`<(/?)${name.replace(':', '\\:')}(?=[\\s/>])[^>]*?(/?)>`, 'g')
  open.lastIndex = start
  let depth = 0
  for (let found = open.exec(xml); found; found = open.exec(xml)) {
    if (found[2] === '/' && !found[1]) { if (!depth) return found.index + found[0].length; continue }
    depth += found[1] ? -1 : 1
    if (!depth) return found.index + found[0].length
  }
  return -1
}
export type AlternateUse = 'choice' | 'fallback' | 'none'
// The content to use for one mc:AlternateContent element (its inner XML) and which branch it was.
export function alternateOf(element: string): { xml: string; use: AlternateUse } {
  const body = element.replace(/^<mc:AlternateContent\b[^>]*>/, '').replace(/<\/mc:AlternateContent>$/, '')
  const branches: { tag: string; inner: string }[] = []
  for (let at = 0; at < body.length;) {
    const next = body.slice(at).search(/<mc:(?:Choice|Fallback)(?=[\s/>])/)
    if (next < 0) break
    const start = at + next, kind = body.startsWith('<mc:Choice', start) ? 'mc:Choice' : 'mc:Fallback', end = elementAt(body, start, kind)
    if (end < 0) break
    const whole = body.slice(start, end), tag = /^<[^>]*>/.exec(whole)![0]
    branches.push({ tag, inner: tag.endsWith('/>') ? '' : whole.slice(tag.length, whole.length - `</${kind}>`.length) })
    at = end
  }
  const choice = branches.find((branch) => branch.tag.startsWith('<mc:Choice') && (/\bRequires="([^"]*)"/.exec(branch.tag)?.[1] ?? '').split(/\s+/).filter(Boolean).every((prefix) => understood.has(prefix)))
  if (choice) return { xml: choice.inner, use: 'choice' }
  const fallback = branches.find((branch) => branch.tag.startsWith('<mc:Fallback'))
  return fallback ? { xml: fallback.inner, use: 'fallback' } : { xml: '', use: 'none' }
}
// Every mc:AlternateContent of a part replaced by the branch to use (nested ones too); how each was resolved.
export function resolveAlternateContent(xml: string): { xml: string; uses: AlternateUse[] } {
  const uses: AlternateUse[] = []
  // Each part is read once per level of nesting; deeper than 20 levels nothing is shown.
  const resolve = (part: string, depth: number): string => {
    const pieces: string[] = [], open = /<mc:AlternateContent(?=[\s/>])/g
    let at = 0
    for (let found = open.exec(part); found; found = open.exec(part)) {
      const end = elementAt(part, found.index, 'mc:AlternateContent')
      if (end < 0) break
      const chosen = alternateOf(part.slice(found.index, end))
      uses.push(chosen.use)
      pieces.push(part.slice(at, found.index), depth < 20 ? resolve(chosen.xml, depth + 1) : '')
      at = open.lastIndex = end
    }
    return at ? pieces.join('') + part.slice(at) : part
  }
  return { xml: resolve(xml, 0), uses }
}
