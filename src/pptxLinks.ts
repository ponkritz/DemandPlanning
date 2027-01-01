// Links from a PowerPoint template to content outside the file: found and removed, for the PI Review Meeting's deck and the
// Monthly pack.
export const unescapeXml = (text: string) => text.replace(/&(amp|lt|gt|quot|apos);/g, (_, code: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[code]!)
const decoder = new TextDecoder(), encoder = new TextEncoder()
export interface Rel { id: string; type: string; target: string; external: boolean; xml: string }
export const relations = (xml: string): Rel[] => [...xml.matchAll(/<Relationship\b[^>]*>/g)].map((match) => ({ xml: match[0], id: /\bId="([^"]+)"/.exec(match[0])?.[1] ?? '', type: /\bType="([^"]+)"/.exec(match[0])?.[1] ?? '', target: unescapeXml(/\bTarget="([^"]+)"/.exec(match[0])?.[1] ?? ''), external: /TargetMode="External"/.test(match[0]) }))
export const typeIs = (rel: Rel, name: string) => rel.type.endsWith(`/${name}`)

// ---- PM-52, PCK-08 (KB-191, M07-021; SM-405, SM-411, SM-432; DF-650, DF-711): links to content outside the file ----
// Decision D6 was not answered by the product owner; this is the RECOMMENDED DEFAULT for both decks, which the product owner may change:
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
