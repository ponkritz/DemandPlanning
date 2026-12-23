import { parseInline, parseMarkdown, type Block, type ListBlock } from './markdown.ts'
import { pages, type Page } from './pages/registry.ts'
import { adminSections, settingsPages, type AdminTab } from './settingsTabs.ts'
import { destinations, destructive, guidance, near, normalize, type Guidance, type HelpContext } from './askHelp.ts'

// HLP-01…HLP-10: Ask the app — answers to "how do I…", "where do I find…" and "what can the app do?" from the app's own
// documents of this build (the User guide first, then the README and the requirements), found by their words in the
// browser. Nothing leaves the computer: no server, no AI model, no key. An answer is the documents' own passages as
// plain text (never HTML), each with where it comes from, the section of the Documentation page it opens and the pages
// of the app it names.

export interface AskSource { file: string; label: string; source: string; weight: number; inDocs: boolean }
// Where a passage sends the reader: a page of the menu, or a Settings page (and its section).
export type AskTarget = { kind: 'page'; page: Page; label: string } | { kind: 'settings'; tab: AdminTab; section?: string; label: string }
export interface Passage {
  file: string; docLabel: string; inDocs: boolean; weight: number
  title: string; trail: string[]; anchor: string; text: string; raw: string
  // HLP-10: the User guide's screenshot of the passage, or of its section (a path as the document writes it).
  image?: AskImage
  terms: Map<string, number>; length: number; head: Set<string>; trailTerms: Set<string>; sequence: string[]; titleWords: string[]
}
export interface AskIndex { passages: Passage[]; df: Map<string, number>; averageLength: number; features: string[]; purpose?: Passage; destinations: AskTarget[]; byId: Map<string, Passage>; aliases: Map<string, Passage>; concepts: Concept[] }
export interface AskImage { alt: string; src: string }
export interface AskHit { passage: Passage; score: number; text: string; brief: string; targets: AskTarget[]; concept?: Concept }
// HLP-17: a concept of the User guide's Concepts chapter — its heading, one sentence, the bullets "**Term:** one line"
// and one closing sentence, as plain text (never HTML), with the places it names.
export interface ConceptItem { term: string; text: string }
export interface Concept { title: string; area: string; anchor: string; lead: string; items: ConceptItem[]; closing: string; raw: string; names: string[][]; targets: AskTarget[] }
export type AskAnswer = Guidance | { kind: 'passages'; hits: AskHit[] } | { kind: 'capabilities'; intro?: AskHit; features: string[] } | { kind: 'none' }

// HLP-02: the sources in order of preference; the weight favours the User guide when two passages match as well.
export const askSourceWeights: Record<string, number> = { 'USER-GUIDE.md': 1, 'README.md': 0.7, 'REQUIREMENTS-SPECIFICATION.md': 0.55 }
export const maxPassageChars = 900
// HLP-04: the weight of a passage under a release-history heading of the User guide.
export const whatsNewWeight = 0.3
const whatsNew = /^(what's new|new in |release notes|version history)/i
// HLP-17: the weight of a passage of the User guide's Concepts chapter in the free search — below the how-to sections;
// a concept question ("concept of Time Writing", "what is Pulse Check") gets its concept first (conceptAnswer).
export const conceptWeight = 0.5
const conceptsChapter = /^concepts$/i
export const maxHits = 3

// Words that say nothing about the subject of a question.
const stopWords = new Set(('a an the and or but of to in on at by for from with without into onto about as is are was were be been being am do does did done ' +
  'how what where when which who whom whose why can could may might shall should will would must i me my mine we us our you your yours it its this that these those ' +
  'they them their theirs he she his her him there here then than so if not no yes please tell show find found see get got need want app apps application let lets i\'m im one some any all each every just also ' +
  'use using way ways thing things something anything help know way go going have has had make made').split(/\s+/))

// HLP-03: lower-case words of letters and digits (the full-width ＋ and → are not part of a word), light stemming.
export function stem(word: string): string {
  let out = word
  if (out.length > 4 && out.endsWith('ies')) out = `${out.slice(0, -3)}y`
  else if (out.length > 4 && /(ss|x|ch|sh)es$/.test(out)) out = out.slice(0, -2)
  else if (out.length > 3 && out.endsWith('s') && !/(ss|us|is)$/.test(out)) out = out.slice(0, -1)
  if (out.length > 5 && out.endsWith('ing')) out = out.slice(0, -3)
  else if (out.length > 4 && out.endsWith('ed') && !out.endsWith('eed')) out = out.slice(0, -2)
  // write / writing / writes → writ; store / stored → stor: the same stem with and without the ending.
  if (out.length > 3 && out.endsWith('e') && !out.endsWith('ee')) out = out.slice(0, -1)
  return out
}
export const words = (text: string): string[] => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
export const terms = (text: string): string[] => words(text).filter((word) => !stopWords.has(word)).map(stem)

// Markdown inline → plain text: images dropped, links and emphasis as their words, code as its text.
export function plain(text: string): string {
  return parseInline(text).map((part) => part.kind === 'image' ? '' : part.kind === 'strong' || part.kind === 'em' || part.kind === 'link' ? plain(part.text) : part.text).join('').replace(/\s+/g, ' ').trim()
}
const listText = (list: ListBlock, depth = 0): string[] => list.items.flatMap((item, index) => [`${'  '.repeat(depth)}${list.ordered ? `${index + 1}.` : '•'} ${plain(item.text)}`, ...item.children.flatMap((child) => listText(child, depth + 1))])
const listRaw = (list: ListBlock): string[] => list.items.flatMap((item) => [item.text, ...item.children.flatMap(listRaw)])

const boldLead = /^\*\*([^*]+?)\*\*/
const requirementId = /^[A-Z][A-Z0-9]*-\d+/

// HLP-02: a document → passages. A passage starts at a heading or at a paragraph that begins with a bold lead-in
// (and, in the README, at each item of a list with bold-led items), and holds the paragraphs, lists and tables that follow; its anchor
// is its heading's id on the Documentation page (the same ids, the whole document parsed at once). The User guide's
// Contents is left out (a list of links that would match every question); a requirements row is a passage of its own.
export function splitDocument(doc: AskSource): Passage[] {
  const blocks: Block[] = parseMarkdown(doc.source)
  const out: Passage[] = []
  const stack: { level: number; title: string; id: string }[] = []
  type Draft = { title: string; trail: string[]; anchor: string; text: string[]; raw: string[]; images: AskImage[] }
  const sectionImage = new Map<string, AskImage>()
  let current: Draft | null = null
  let skipping = false
  const flush = () => { if (current && current.text.join('').trim()) out.push({ ...passage(doc, current.title, current.trail, current.anchor, current.text.join('\n'), current.raw.join('\n')), ...(current.images[0] ? { image: current.images[0] } : {}) }); current = null }
  const anchor = () => stack[stack.length - 1]?.id ?? ''
  const trail = () => stack.filter((entry) => entry.level > 1).map((entry) => entry.title)
  const start = (title: string, extra: string[] = []): Draft => { flush(); const draft: Draft = { title, trail: [...trail(), ...extra], anchor: anchor(), text: [], raw: [], images: [] }; current = draft; return draft }
  // The passage in progress, or one under the current heading (text before any heading or lead-in).
  const pending = (): Draft | null => current
  const open = (): Draft => pending() ?? start(stack[stack.length - 1]?.title ?? doc.label)
  for (const block of blocks) {
    if (block.kind === 'heading') {
      while (stack.length && stack[stack.length - 1].level >= block.level) stack.pop()
      const title = plain(block.text)
      stack.push({ level: block.level, title, id: block.id })
      if (block.level <= 2) skipping = doc.file === 'USER-GUIDE.md' && /^contents$/i.test(title)
      if (skipping) { flush(); continue }
      start(title)
      continue
    }
    if (skipping) continue
    if (block.kind === 'paragraph') {
      const lead = boldLead.exec(block.text)
      // A lead-in sentence right under a heading belongs to the heading's passage (the heading names it better); a
      // lead-in that is a title of its own ("**Broadcasts** [BRD-01…]") starts a passage.
      const titleOnly = lead && /^\s*(\[[^\]]*\])?\s*$/.test(block.text.slice(lead[0].length))
      const draft = lead && (titleOnly || pending()?.text.length !== 0) ? start(plain(lead[1]), [plain(lead[1])]) : open()
      const line = plain(block.text)
      if (line) { draft.text.push(line); draft.raw.push(block.text) }
      if (doc.file === 'USER-GUIDE.md') for (const part of parseInline(block.text)) if (part.kind === 'image') {
        const image = { alt: part.text, src: part.href }
        draft.images.push(image)
        if (!sectionImage.has(draft.anchor)) sectionImage.set(draft.anchor, image)
      }
    } else if (block.kind === 'list') {
      const leads = block.items.filter((item) => boldLead.test(item.text))
      if (doc.file === 'README.md' && leads.length >= 2) {
        // The README's long lists of what is implemented: each item a passage of its own, titled by its bold lead-in
        // (an item without one by the heading above it). In the User guide a list stays with the sentence before it.
        for (const item of block.items) {
          const lead = boldLead.exec(item.text)
          const title = lead ? plain(lead[1]) : stack[stack.length - 1]?.title ?? doc.label
          const one: ListBlock = { kind: 'list', ordered: block.ordered, items: [item] }
          const draft = start(title, lead ? [title] : [])
          draft.text.push(...listText(one).map((line) => line.replace(/^(•|1\.) /, ''))); draft.raw.push(...listRaw(one))
        }
        flush()
        continue
      }
      const draft = open()
      draft.text.push(...listText(block)); draft.raw.push(...listRaw(block))
    } else if (block.kind === 'table') {
      if (doc.file === 'REQUIREMENTS-SPECIFICATION.md' && block.rows.some((row) => requirementId.test(row[0] ?? ''))) {
        for (const row of block.rows) {
          if (!requirementId.test(row[0] ?? '') || !row[1]) continue
          const lead = boldLead.exec(row[1])
          const id = plain(row[0])
          const draft = start(lead ? `${id} ${plain(lead[1]).replace(/\.$/, '')}` : id, [id])
          draft.text.push(plain(row[1])); draft.raw.push(row[1])
        }
        flush()
        continue
      }
      const draft = open()
      for (const row of [block.header, ...block.rows]) { draft.text.push(row.map(plain).filter(Boolean).join(' — ')); draft.raw.push(row.join(' ')) }
    }
  }
  flush()
  // A passage without a screenshot of its own shows its section's first one.
  return out.map((entry) => entry.image || !sectionImage.has(entry.anchor) ? entry : { ...entry, image: sectionImage.get(entry.anchor) })
}

function passage(doc: AskSource, title: string, trail: string[], anchor: string, text: string, raw: string): Passage {
  const sequence = terms(text)
  const counts = new Map<string, number>()
  for (const term of sequence) counts.set(term, (counts.get(term) ?? 0) + 1)
  const head = new Set(terms(title)), trailTerms = new Set(terms(trail.join(' ')))
  // Release history ("What's new", "New in …", the release notes) ranks well below the how-to sections: still shown
  // when nothing else matches.
  const weight = trail.some((part) => whatsNew.test(part)) ? doc.weight * whatsNewWeight : doc.file === 'USER-GUIDE.md' && conceptsChapter.test(trail[0] ?? '') ? doc.weight * conceptWeight : doc.weight
  return { file: doc.file, docLabel: doc.label, inDocs: doc.inDocs, weight, title, trail, anchor, text, raw, terms: counts, length: sequence.length, head, trailTerms, sequence, titleWords: words(title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')).map(stem) }
}

// HLP-02, HLP-07: the index of every passage, the document frequency of each word, and what the app can do — the
// README's headings of its areas (not the build and deployment ones) — with the User guide's "What the app is for".
export function buildIndex(sources: AskSource[], changes: string[] = []): AskIndex {
  const passages = sources.flatMap(splitDocument)
  const df = new Map<string, number>()
  for (const entry of passages) for (const term of new Set([...entry.terms.keys(), ...entry.head, ...entry.trailTerms])) df.set(term, (df.get(term) ?? 0) + 1)
  const averageLength = passages.reduce((sum, entry) => sum + entry.length, 0) / Math.max(1, passages.length)
  const readme = sources.find((source) => source.file === 'README.md')
  const purpose = passages.find((entry) => entry.file === 'USER-GUIDE.md' && /^what the app is for$/i.test(entry.title))
  const byId = new Map<string, Passage>()
  for (const entry of passages) {
    const id = requirementId.exec(entry.title)?.[0]
    if (entry.file === 'REQUIREMENTS-SPECIFICATION.md' && id) byId.set(id, entry)
  }
  // Feature labels survive release when CI moves pending notes into Release notes.
  // Newest first. Link to the current guide or requirement, never to historical instructions.
  const aliases = new Map<string, Passage>()
  const guide = new Map(passages.filter(p => p.file === 'USER-GUIDE.md' && p.weight === 1).map(p => [normalize(p.title), p]))
  for (const change of changes) {
    for (const [, label, details] of change.matchAll(/^- \*\*([^*\n]+)\*\*([^\n]*)/gm)) {
      const name = normalize(label)
      if (!name || aliases.has(name)) continue
      for (const id of details.match(/\b[A-Z][A-Z0-9]*-\d+\b/g) ?? []) {
        const current = byId.get(id)
        if (!current || /^\*\(Retired/.test(current.raw)) continue
        aliases.set(name, guide.get(name) ?? current)
        break
      }
    }
  }
  const guideSource = sources.find((source) => source.file === 'USER-GUIDE.md')
  const concepts = guideSource ? conceptsOf(guideSource.source) : []
  return { passages, df, averageLength, destinations: destinations(), byId, aliases, concepts, features: readme ? featureHeadings(readme.source) : [], ...(purpose ? { purpose } : {}) }
}

// HLP-17: the concepts of the User guide — each "### <Area> concept" of the chapter "## Concepts": the paragraph before
// its list is the sentence of what it is, each list item "**Term:** one line" a bullet, the paragraph after it the
// closing sentence. Its names are the area and each part of it split at " and " ("Streams and Release details": streams,
// release details), so no list of aliases needs upkeep. A concept names up to maxConceptTargets places.
export const maxConceptTargets = 4
const conceptHeading = /^(.+?) concept$/i
const conceptTerm = /^\*\*([^*]+?):?\*\*:?\s*([\s\S]*)$/
export function conceptsOf(source: string): Concept[] {
  const out: Concept[] = []
  let inChapter = false
  let current: Concept | null = null
  const raw: string[] = []
  const finish = () => { if (current) out.push({ ...current, raw: raw.join('\n'), targets: targetsOf(raw.join('\n'), maxConceptTargets) }); current = null; raw.length = 0 }
  for (const block of parseMarkdown(source)) {
    if (block.kind === 'heading') {
      if (block.level <= 3) finish()
      if (block.level <= 2) inChapter = conceptsChapter.test(plain(block.text))
      const area = block.level === 3 && inChapter ? conceptHeading.exec(plain(block.text))?.[1] : undefined
      if (area) current = { title: plain(block.text), area, anchor: block.id, lead: '', items: [], closing: '', raw: '', targets: [],
        names: [area, ...area.split(/ and | & /)].map((name) => words(name)).filter((name, at, all) => name.length && all.findIndex((other) => other.join(' ') === name.join(' ')) === at) }
      continue
    }
    if (!current) continue
    if (block.kind === 'paragraph') {
      raw.push(block.text)
      if (!current.items.length) current.lead = [current.lead, plain(block.text)].filter(Boolean).join(' ')
      else current.closing = [current.closing, plain(block.text)].filter(Boolean).join(' ')
    } else if (block.kind === 'list') {
      for (const item of block.items) {
        raw.push(item.text)
        const lead = conceptTerm.exec(item.text)
        current.items.push(lead ? { term: plain(lead[1]).replace(/:$/, ''), text: plain(lead[2]) } : { term: '', text: plain(item.text) })
      }
    }
  }
  finish()
  return out
}

// HLP-17: the area a concept question asks about — "concept of X", "X concept", "what is X", "what are X", "how does X
// work", "what does X do", "explain X", "tell me about X" — or undefined. A bare name ("Pulse Check") is not a concept
// question: it keeps its page lookup (HLP-11).
const conceptCues = [
  /^(?:please )?(?:(?:give|tell|show|explain|describe)(?: me| us)? )?(?:the |a )?(?:concept|idea|basics?|overview)(?: of| behind| for| on)? (?:the )?(.+)$/,
  /^(?:please )?(?:(?:give|tell|show|explain|describe)(?: me| us)? )?(?:the |a )?(.+?) (?:concept|basics|overview)$/,
  /^what (?:is|are) (?:the |a )?(.+)$/,
  /^whats (?:the |a )?(.+)$/,
  /^what does (?:the )?(.+?) do$/,
  /^how (?:does|do|is|are) (?:the )?(.+?) work(?:s|ing)?$/,
  /^(?:please )?(?:explain|describe|define)(?: me| us)? (?:the )?(.+)$/,
  /^(?:tell me )?about (?:the )?(.+)$/,
]
export function conceptSubject(question: string): string | undefined {
  const q = normalize(question)
  for (const cue of conceptCues) {
    const subject = cue.exec(q)?.[1]
    if (subject) return subject.replace(/^(?:the )?(?:concept|idea) (?:of|behind) (?:the )?/, '').replace(/ (?:page|concept|area)$/, '').trim()
  }
  return undefined
}
// HLP-17: the concept whose name is the subject, word by word — the same stem, or (words of five letters or more) one
// letter added, left out, changed or two swapped, as the spelling help (HLP-11). An exact name wins; two concepts
// matched only by spelling answer neither.
export function findConcept(concepts: Concept[], subject: string): Concept | undefined {
  const asked = words(subject).filter((word) => !['the', 'a', 'an'].includes(word))
  if (!asked.length) return undefined
  const fits = (fuzzy: boolean) => concepts.filter((concept) => concept.names.some((name) => name.length === asked.length &&
    name.every((word, at) => stem(word) === stem(asked[at]) || (fuzzy && word.length >= 5 && asked[at].length >= 5 && near(word, asked[at])))))
  const exact = fits(false)
  if (exact.length) return exact[0]
  const close = fits(true)
  return close.length === 1 ? close[0] : undefined
}
export function conceptAnswer(index: AskIndex, question: string): AskAnswer | undefined {
  const subject = conceptSubject(question)
  const concept = subject === undefined ? undefined : findConcept(index.concepts, subject)
  if (!concept) return undefined
  const passage = index.passages.find((entry) => entry.file === 'USER-GUIDE.md' && entry.anchor === concept.anchor)
  if (!passage) return undefined
  const first: AskHit = { passage, score: 1, text: shorten(passage.text), brief: brief(passage.text), targets: concept.targets, concept }
  const others = search(index, question).filter((hit) => hit.passage !== passage).slice(0, maxHits - 1)
  return { kind: 'passages', hits: [first, ...others] }
}

const notFeatures = /^(run|github actions deployment|documentation|production prerequisites|planned adapters|maintenance-risk controls)$/i
const buildHeadings = /^(desktop downloads|versions, build identity and force update)$/i
export function featureHeadings(source: string): string[] {
  let skip = false
  const out: string[] = []
  for (const block of parseMarkdown(source)) {
    if (block.kind !== 'heading') continue
    const title = plain(block.text)
    if (block.level === 2) skip = notFeatures.test(title)
    else if (block.level === 3 && !skip && !buildHeadings.test(title) && !out.includes(title)) out.push(title)
  }
  return out
}

// HLP-07: a question about what the app can do.
export const isCapabilityQuestion = (question: string) => /\b(capabilit\w*|what (can|could) (the app|this app|it|you|this|i) do|what (does|do) (the app|this app|it|this) do|what (is|are) (the app|this app|it|this) for|features? (of|in) (the|this) app|what('s| is) in (the|this) app)\b/i.test(question)

// HLP-05: the pages a passage names, as places to go: "Admin → <Settings page> → <section>" (or "Settings → …") and a
// page of the menu written in bold, in the order they appear; at most three. Hidden pages are never offered.
const settingsSectionsOf = (tab: AdminTab) => adminSections[tab].flatMap((section) => [section, ...(section.children ?? [])])
export function targetsOf(raw: string, limit = maxHits): AskTarget[] {
  const text = plain(raw)
  const found: { at: number; target: AskTarget }[] = []
  for (const tab of settingsPages) {
    for (const root of ['Admin', 'Settings']) {
      const lead = `${root} → ${tab.label}`
      let at = text.indexOf(lead)
      while (at >= 0) {
        const after = text.slice(at + lead.length)
        const section = after.startsWith(' → ') ? settingsSectionsOf(tab.key).filter((entry) => after.slice(3).startsWith(entry.label)).sort((a, b) => b.label.length - a.label.length)[0] : undefined
        found.push({ at, target: section ? { kind: 'settings', tab: tab.key, section: section.key, label: `${tab.label} → ${section.label}` } : { kind: 'settings', tab: tab.key, label: tab.label } })
        at = text.indexOf(lead, at + lead.length)
      }
    }
  }
  const menu = pages.filter((entry) => !entry.hidden && entry.id !== 'admin')
  for (const match of raw.matchAll(/\*\*([^*]+?)\*\*/g)) {
    // "**Backlog Health**", or a path "**Data & governance → Backlog Health**" whose last part is a page of the menu.
    const bold = plain(match[1]).replace(/[.:]$/, '')
    const last = bold.split(' → ').pop() ?? bold
    const entry = menu.find((page) => page.label === last && (last === bold || !/^(Admin|Settings)$/.test(bold.split(' → ')[0])))
    if (entry) found.push({ at: text.indexOf(bold), target: { kind: 'page', page: entry.id, label: entry.label } })
  }
  const seen = new Set<string>()
  return found.sort((a, b) => a.at - b.at).map((entry) => entry.target).filter((target) => {
    const key = target.kind === 'page' ? target.page : `${target.tab}:${target.section ?? ''}`
    if (seen.has(key)) return false
    seen.add(key); return true
  }).slice(0, limit)
}

// HLP-03, HLP-04: rank the passages for a question — BM25 over the passage's words, words of its heading counted
// extra, a bonus when the question's words stand together in it, scaled by the share of the question's words it holds
// and by its source (the User guide first). A passage must hold at least half of the question's words to count.
export function search(index: AskIndex, question: string, limit = maxHits): AskHit[] {
  const asked = [...new Set(terms(question))]
  if (!asked.length) return []
  const total = index.passages.length
  const idf = (term: string) => { const n = index.df.get(term) ?? 0; return Math.log(1 + (total - n + 0.5) / (n + 0.5)) }
  const known = asked.filter((term) => index.df.has(term))
  if (!known.length) return []
  const sequence = terms(question), spoken = words(question).map(stem)
  // An action alone must never match an unrelated subject such as a different reset.
  const strict = destructive.test(normalize(question))
  if (strict && asked.length < 2) return []
  const need = strict ? asked.length : Math.ceil(asked.length / 2)
  const scored: { passage: Passage; score: number }[] = []
  for (const entry of index.passages) {
    let score = 0, matched = 0
    for (const term of asked) {
      const count = entry.terms.get(term) ?? 0, inHead = entry.head.has(term), inTrail = entry.trailTerms.has(term)
      if (!count && !inHead && !inTrail) continue
      matched += 1
      const weight = idf(term)
      score += weight * (count * 2.2) / (count + 1.2 * (0.25 + 0.75 * entry.length / index.averageLength))
      if (inHead) score += weight * 3
      else if (inTrail) score += weight
    }
    if (matched < need) continue
    if (sequence.length > 1 && hasRun(entry.sequence, sequence)) score += sequence.reduce((sum, term) => sum + idf(term), 0) * 0.5
    // The passage's title said in the question ("what is View as", "add a broadcast"): its own section.
    if (entry.head.size && hasRun(spoken, entry.titleWords)) score += [...entry.head].reduce((sum, term) => sum + idf(term), 0) * 2
    score *= (matched / asked.length) ** 2 * entry.weight
    scored.push({ passage: entry, score })
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map(({ passage: entry, score }) => ({ passage: entry, score, text: shorten(entry.text), brief: brief(entry.text), targets: targetsOf(entry.raw) }))
}
function hasRun(haystack: string[], needle: string[]) {
  outer: for (let at = 0; at + needle.length <= haystack.length; at += 1) {
    for (let index = 0; index < needle.length; index += 1) if (haystack[at + index] !== needle[index]) continue outer
    return true
  }
  return false
}
// HLP-06 (product owner, 18 Dec 2026: "Less words.. Keep it precise to the point"): the short form of a passage — its
// lead line and its numbered steps (else its first bullets), each cut at a sentence end, at most maxBriefChars in all.
export const maxBriefChars = 320
export function brief(text: string, max = maxBriefChars): string {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  if (!lines.length) return ''
  const steps = lines.filter((line) => /^\d+\.\s/.test(line))
  const rest = (steps.length ? steps : lines.slice(1).filter((line) => line.startsWith('•')).slice(0, 3))
  const lead = /^(\d+\.|•)\s/.test(lines[0]) ? '' : sentence(lines[0], 160)
  const out: string[] = lead ? [lead] : []
  let used = lead.length
  for (const line of rest) {
    const one = sentence(line, 140)
    if (out.length && used + one.length > max) { out.push('…'); break }
    out.push(one); used += one.length
  }
  return out.join('\n')
}
// The first sentence of a line, or the line cut at a word, at most max characters.
function sentence(line: string, max: number): string {
  const prefix = /^(\d+\.|•)\s+/.exec(line)?.[0] ?? ''
  const body = line.slice(prefix.length)
  // A sentence ends at ". " or ": " before a capital or a digit (not "e.g. a"), or at the end of the line.
  const end = body.search(/[.:](?=\s+[A-Z0-9(“"＋]|$)/)
  const first = prefix + (end >= 0 ? body.slice(0, end + 1) : body)
  if (first.length <= max) return first
  const cut = first.slice(0, max)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2)).trimEnd()} …`
}
// HLP-06: at most maxPassageChars, cut at the end of a line or a sentence.
export function shorten(text: string, max = maxPassageChars): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const end = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '))
  return `${(end > max / 2 ? cut.slice(0, end + 1) : cut).trimEnd()} …`
}

// HLP-04, HLP-07, HLP-08: the answer to a question.
export function answer(index: AskIndex, question: string, context: HelpContext = { page: 'home' }): AskAnswer {
  const id = question.trim().toUpperCase().match(/^(?:WHAT IS |SHOW |EXPLAIN )?([A-Z][A-Z0-9]*-\d+)\??$/)?.[1]
  if (id) {
    const p = index.byId.get(id)
    return p ? { kind: 'passages', hits: [{ passage: p, score: 1, brief: brief(p.text), text: shorten(p.text), targets: targetsOf(p.raw) }] } : { kind: 'none' }
  }
  if (!/\bhere\b/i.test(question) && isCapabilityQuestion(question) && index.features.length) {
    const intro = index.purpose ? { passage: index.purpose, score: 0, text: shorten(index.purpose.text), brief: brief(index.purpose.text), targets: targetsOf(index.purpose.raw) } : undefined
    return { kind: 'capabilities', features: index.features, ...(intro ? { intro } : {}) }
  }
  // HLP-17: "concept of Time Writing", "what is Pulse Check", "how does Tool Validations work": the concept first.
  const concept = conceptAnswer(index, question)
  if (concept) return concept
  const help = guidance(question, context, index.destinations, word => index.df.has(stem(word)))
  // Keep the original guide passage, picture and deep link for exact page lookups.
  if (help?.lookup && help.targets.length === 1 && help.targets[0].kind === 'page') {
    const target = help.targets[0]
    const p = index.passages.find(entry => entry.file === 'USER-GUIDE.md' && entry.weight === 1 && normalize(entry.title) === normalize(target.label))
    if (p) return { kind: 'passages', hits: [{ passage: p, score: 1, brief: brief(p.text), text: shorten(p.text), targets: [target] }] }
  }
  if (help && help.source !== 'Spelling') return help
  const name = normalize(question)
  const feature = index.aliases.get(name) ?? index.aliases.get(name.replace(/^(how (do|can) i (use )?|where (is|can i find) |what is |show me )(the )?/, ''))
  if (feature) return { kind: 'passages', hits: [{ passage: feature, score: 1, brief: brief(feature.text), text: shorten(feature.text), targets: targetsOf(feature.raw) }] }
  if (help) return help
  const hits = search(index, question)
  return hits.length ? { kind: 'passages', hits } : { kind: 'none' }
}

// "User guide › Broadcasts › Links and tasks in a broadcast": where a passage comes from.
export const whereFrom = (passage: Passage) => [passage.docLabel, ...passage.trail.filter((part, index, all) => all.indexOf(part) === index)].join(' › ')
