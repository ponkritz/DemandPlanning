import { parseInline, parseMarkdown, type Block, type ListBlock } from './markdown.ts'
import { pages, type Page } from './pages/registry.ts'
import { settingsCatalogue } from './pageSettings.ts'
import { adminSections, piSetupTab, settingsAreas, type AdminTab } from './settingsTabs.ts'
import { destinations, destructive, guidance, near, normalize, type Guidance, type HelpContext } from './askHelp.ts'
import { abbreviations, comparison, nearest, readPhrases, synonyms } from './askWords.ts'

// HLP-01…HLP-10: Ask the app — answers to "how do I…", "where do I find…" and "what can the app do?" from the app's own
// documents of this build (the User guide first, then the README and the requirements), found by their words in the
// browser. Nothing leaves the computer: no server, no AI model, no key. An answer is the documents' own passages as
// plain text (never HTML), each with where it comes from, the section of the Tool Documentation page it opens and the pages
// of the app it names.

export interface AskSource { file: string; label: string; source: string; weight: number; inDocs: boolean }
// Where a passage sends the reader: a page of the menu, or a Settings page (and its section).
export type AskTarget = { kind: 'page'; page: Page; tab?: string; label: string } | { kind: 'settings'; tab: AdminTab; section?: string; label: string }
export interface Passage {
  file: string; docLabel: string; inDocs: boolean; weight: number
  title: string; trail: string[]; anchor: string; text: string; raw: string
  // HLP-10: the User guide's screenshot of the passage, or of its section (a path as the document writes it).
  image?: AskImage
  terms: Map<string, number>; length: number; head: Set<string>; trailTerms: Set<string>; sequence: string[]; titleWords: string[]; trailWords: string[]
}
export interface AskIndex { passages: Passage[]; df: Map<string, number>; averageLength: number; features: string[]; purpose?: Passage; destinations: AskTarget[]; byId: Map<string, Passage>; aliases: Map<string, Passage>; concepts: Concept[]; vocabulary: Map<string, number>; places: string[][] }
export interface AskImage { alt: string; src: string }
export interface AskHit { passage: Passage; score: number; text: string; brief: string; targets: AskTarget[]; concept?: Concept }
// HLP-17: a concept of the User guide's Concepts chapter — its heading, one sentence, the bullets "**Term:** one line"
// and one closing sentence, as plain text (never HTML), with the places it names.
export interface ConceptItem { term: string; text: string }
export interface Concept { title: string; area: string; anchor: string; lead: string; items: ConceptItem[]; closing: string; raw: string; names: string[][]; targets: AskTarget[] }
// compared (HLP-19): the first two hits are the two sides of a comparison, shown together. corrected (HLP-18): the
// question as it was read when a word was misspelled. related (HLP-20): areas of concepts to ask about next.
export interface Passages { kind: 'passages'; hits: AskHit[]; compared?: true; corrected?: string; related?: string[] }
export type AskAnswer = Guidance | Passages | { kind: 'capabilities'; intro?: AskHit; features: string[] } | { kind: 'none' }

// HLP-02: the sources in order of preference; the weight favours the User guide when two passages match as well.
export const askSourceWeights: Record<string, number> = { 'USER-GUIDE.md': 1, 'README.md': 0.6, 'REQUIREMENTS-SPECIFICATION.md': 0.25 }
export const maxPassageChars = 900
// HLP-04: the weight of a passage under a release-history heading of the User guide.
export const whatsNewWeight = 0.3
const whatsNew = /^(what's new|new in |release notes|version history)/i
// HLP-17: the weight of a passage of the User guide's Concepts chapter in the free search — below the how-to sections;
// a concept question ("concept of Time Writing", "what is Pulse Check") gets its concept first (conceptAnswer).
export const conceptWeight = 0.7
const conceptsChapter = /^concepts$/i
export const maxHits = 3
// HLP-04: the least share of the question a passage must hold, a rare word weighing more: "weather today" is no question
// about a passage that only says "today".
export const minShare = 0.4
// HLP-04: what the share of a heading named in the question adds.
export const headingWeight = 2
// HLP-04: a section under the heading of a page the question names.
export const placeWeight = 1.4

// Words that say nothing about the subject of a question.
const stopWords = new Set(('a an the and or but of to in on at by for from with without into onto about as is are was were be been being am do does did done ' +
  'how what where when which who whom whose why can could may might shall should will would must i me my mine we us our you your yours it its this that these those ' +
  'they them their theirs he she his her him there here then than so if not no yes please tell show find found see get got need want app apps application let lets i\'m im one some any all each every just also ' +
  'use using way ways thing things something anything somebody someone help know way go going have has had make made take without company').split(/\s+/))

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
const synonymsOf = synonyms(stem)
export const terms = (text: string): string[] => words(text).filter((word) => !stopWords.has(word)).map(stem)

// Markdown inline → plain text: images dropped, links and emphasis as their words, code as its text.
export function plain(text: string): string {
  return parseInline(text).map((part) => part.kind === 'image' ? '' : part.kind === 'strong' || part.kind === 'em' || part.kind === 'link' ? plain(part.text) : part.text).join('').replace(/\s+/g, ' ').trim()
}
const listText = (list: ListBlock, depth = 0): string[] => list.items.flatMap((item, index) => [`${'  '.repeat(depth)}${list.ordered ? `${index + 1}.` : '•'} ${plain(item.text)}`, ...item.children.flatMap((child) => listText(child, depth + 1))])
const listRaw = (list: ListBlock): string[] => list.items.flatMap((item) => [item.text, ...item.children.flatMap(listRaw)])

const boldLead = /^\*\*([^*]+?)\*\*/
const requirementId = /^[A-Z][A-Z0-9]*-\d+/
// HLP-21: a requirement or a section that is retired — "*(Retired — see …)*", "*Retired:*", "**Retired** (…)", a heading
// "… *(retired, NAV-56)*" or "… *retired by BKL-66*" — is not part of the index, so it is never an answer.
export const isRetired = (raw: string, title = '') => /^\s*(?:\*\(retired\b|[*_]*retired(?=\s*[*_:)—–]))/i.test(raw) || /\*retired by /i.test(raw) || /\(retired\b/i.test(title)

// HLP-02: a document → passages. A passage starts at a heading or at a paragraph that begins with a bold lead-in
// (and, in the README, at each item of a list with bold-led items), and holds the paragraphs, lists and tables that follow; its anchor
// is its heading's id on the Tool Documentation page (the same ids, the whole document parsed at once). The User guide's
// Contents is left out (a list of links that would match every question); a requirements row is a passage of its own.
export function splitDocument(doc: AskSource): Passage[] {
  const blocks: Block[] = parseMarkdown(doc.source)
  const out: Passage[] = []
  const stack: { level: number; title: string; id: string }[] = []
  type Draft = { title: string; trail: string[]; anchor: string; text: string[]; raw: string[]; images: AskImage[] }
  const sectionImage = new Map<string, AskImage>()
  // HLP-21: a section whose requirements are all retired has no answer either: its other text goes with them.
  const activeRows = new Map<string, number>()
  let current: Draft | null = null
  let skipping = false
  const flush = () => { if (current && current.text.join('').trim() && !isRetired(current.raw.join('\n'), [current.title, ...current.trail].join(' '))) out.push({ ...passage(doc, current.title, current.trail, current.anchor, current.text.join('\n'), current.raw.join('\n')), ...(current.images[0] ? { image: current.images[0] } : {}) }); current = null }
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
          activeRows.set(anchor(), (activeRows.get(anchor()) ?? 0) + (isRetired(row[1]) ? 0 : 1))
          if (isRetired(row[1])) continue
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
  return out.filter((entry) => activeRows.get(entry.anchor) !== 0).map((entry) => entry.image || !sectionImage.has(entry.anchor) ? entry : { ...entry, image: sectionImage.get(entry.anchor) })
}

function passage(doc: AskSource, title: string, trail: string[], anchor: string, text: string, raw: string): Passage {
  const sequence = terms(text)
  const counts = new Map<string, number>()
  for (const term of sequence) counts.set(term, (counts.get(term) ?? 0) + 1)
  // A role or a note in brackets behind a title — "View as (Admins)" — says who, not what.
  // Words in bold are the names of buttons, fields and terms: they count as the words of the headings above.
  const bold = [...raw.matchAll(/\*\*([^*]+)\*\*/g)].map((match) => match[1]).join(' ')
  const head = new Set(terms(title.replace(/\s+\([^)]*\)/g, ' '))), trailTerms = new Set(terms(`${trail.join(' ')} ${bold}`))
  // Release history ("What's new", "New in …", the release notes) ranks well below the how-to sections: still shown
  // when nothing else matches.
  const weight = trail.some((part) => whatsNew.test(part)) ? doc.weight * whatsNewWeight : doc.file === 'USER-GUIDE.md' && conceptsChapter.test(trail[0] ?? '') ? doc.weight * conceptWeight : doc.weight
  return { file: doc.file, docLabel: doc.label, inDocs: doc.inDocs, weight, title, trail, anchor, text, raw, terms: counts, length: sequence.length, head, trailTerms, sequence, titleWords: words(title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')).map(stem), trailWords: words(trail.join(' ')).map(stem) }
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
        if (!current) continue
        aliases.set(name, guide.get(name) ?? current)
        break
      }
    }
  }
  // HLP-18: the words a misspelled one may mean: those of the User guide and the README, and of the names of the pages and
  // settings. The requirements quote people as they typed, so their rare words are not known words.
  const vocabulary = new Map<string, number>()
  const places = destinations()
  for (const text of [...passages.filter((entry) => entry.file !== 'REQUIREMENTS-SPECIFICATION.md').map((entry) => `${entry.title} ${entry.text}`), ...places.map((entry) => entry.label), ...Object.values(settingsCatalogue).map((entry) => entry.label)]) {
    for (const word of words(text)) if (!/\d/.test(word)) vocabulary.set(word, (vocabulary.get(word) ?? 0) + 1)
  }
  const guideSource = sources.find((source) => source.file === 'USER-GUIDE.md')
  const concepts = guideSource ? conceptsOf(guideSource.source) : []
  return { passages, df, averageLength, destinations: places, vocabulary, places: places.filter((entry) => entry.kind === 'page' && !entry.tab).map((entry) => words(entry.label).map(stem)), byId, aliases, concepts, features: readme ? featureHeadings(readme.source) : [], ...(purpose ? { purpose } : {}) }
}

// HLP-17: the concepts of the User guide — each "### <Area> concept" of the chapter "## Concepts": the paragraph before
// its list is the sentence of what it is, each list item "**Term:** one line" a bullet, the paragraph after it the
// closing sentence. Its names are the area and each part of it split at " and " or a comma ("Streams and Release details":
// streams, release details), so no list of aliases needs upkeep. A concept names up to maxConceptTargets places.
export const maxConceptTargets = 4
const conceptHeading = /^(.+?) concept$/i
// A name with a short form in brackets — "Digital Platform (DP)" — goes by both; "pages" or "page" may be left out.
const wordsKey = (name: string[]) => name.join(' ')
function namesOf(title: string): string[][] {
  const parts = [title, ...title.split(/,\s+(?:and )?| and /)]
  const names = parts.flatMap((part) => [part, part.replace(/\s*[([][^)\]]*[)\]]/g, ''), ...[...part.matchAll(/\(([^)]*)\)/g)].map((match) => match[1])]).map(words)
  return [...names, ...names.map((name) => name.length > 1 && /^pages?$/.test(name[name.length - 1]) ? name.slice(0, -1) : [])]
    .filter((name, at, all) => name.length && all.findIndex((other) => wordsKey(other) === wordsKey(name)) === at)
}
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
        names: namesOf(area) }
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
  /^what (?:is|are) (?:the |an? )?(.+?)(?: for| used for| about)?$/,
  /^whats (?:the |an? )?(.+)$/,
  /^what (?:does|can|may) (?:the |an? )?(.+?) (?:do|see|change)$/,
  /^how (?:does|do|is|are) (?:the )?(.+?) work(?:s|ing)?$/,
  /^(?:please )?(?:explain|describe|define)(?: me| us)? (?:the )?(.+)$/,
  /^(?:tell me )?about (?:the )?(.+)$/,
  /^how (?:is|are|do you|does the app) (?:the )?(.+?) (?:counted|calculated|computed|measured|worked out)$/,
  /^what (?:does|do) (?:the |a |an )?(.+?) (?:mean|stand for)$/,
  /^(?:please )?(?:(?:give|tell|show)(?: me| us)? )?(?:the |a )?(.+?) (?:concept|basics|meaning|definition|explained)$/,
  /^(?:meaning|definition) of (?:the |a |an )?(.+)$/,
]
export function conceptSubject(question: string): string | undefined {
  const q = normalize(question)
  for (const cue of conceptCues) {
    const subject = cue.exec(q)?.[1]
    if (subject) return subject.replace(/^(?:the )?(?:concept|idea|meaning) (?:of|behind) (?:the )?/, '').replace(/ (?:page|concept|area)$/, '').trim()
  }
  return undefined
}
// HLP-17: the concept whose name is the subject, word by word — the same stem, or (words of five letters or more) one
// letter added, left out, changed or two swapped, as the spelling help (HLP-11). An exact name wins; two concepts
// matched only by spelling answer neither. An abbreviation is also read as what it stands for (HLP-18).
export function findConcept(concepts: Concept[], subject: string): Concept | undefined {
  return byName(concepts, subject, (concept) => concept.names)
}
// HLP-17: a term that is a bullet of a concept ("Bucket rules", "CoNQ") is answered with the concept that explains it.
const findTerm = (concepts: Concept[], subject: string) => byName(concepts, subject, (concept) => concept.items.flatMap((item) => namesOf(item.term)))
function byName(concepts: Concept[], subject: string, names: (concept: Concept) => string[][]): Concept | undefined {
  const said = (list: string[]) => list.filter((word) => !['the', 'a', 'an'].includes(word)), own = said(words(subject))
  for (const asked of [own, own.flatMap((word) => words(abbreviations[word] ?? word))]) {
    if (!asked.length) return undefined
    const fits = (fuzzy: boolean) => concepts.filter((concept) => names(concept).map(said).some((name) => name.length === asked.length &&
      name.every((word, at) => stem(word) === stem(asked[at]) || (fuzzy && word.length >= 5 && asked[at].length >= 5 && near(word, asked[at])))))
    const exact = fits(false)
    if (exact.length) return exact[0]
    const close = fits(true)
    if (close.length === 1) return close[0]
  }
  return undefined
}
const plainTitle = (title: string) => normalize(title.replace(/\s+\([^)]*\)/g, ''))
const stemmed = (text: string) => words(text).filter((word) => !['the', 'a', 'an'].includes(word)).map(stem).join(' ')
const guideSection = (index: AskIndex, subject: string) => index.passages.find((entry) => entry.file === 'USER-GUIDE.md' && entry.weight === 1 && stemmed(plainTitle(entry.title)) === stemmed(subject))
const conceptHit = (index: AskIndex, concept: Concept): AskHit | undefined => {
  const passage = index.passages.find((entry) => entry.file === 'USER-GUIDE.md' && entry.anchor === concept.anchor)
  return passage && { passage, score: 1, text: shorten(passage.text), brief: brief(passage.text), targets: concept.targets, concept }
}
const passageHit = (passage: Passage, targets = targetsOf(passage.raw)): AskHit => ({ passage, score: 1, text: shorten(passage.text), brief: brief(passage.text), targets })
// The concept of a subject, by its name or — when the User guide has no section of that name — by one of its terms.
const conceptOf = (index: AskIndex, subject: string) => findConcept(index.concepts, subject) ?? (guideSection(index, subject) ? undefined : findTerm(index.concepts, subject))
const withOthers = (index: AskIndex, question: string, first: AskHit): Passages => ({ kind: 'passages', hits: [first, ...search(index, question).filter((hit) => hit.passage !== first.passage).slice(0, maxHits - 1)] })
export function conceptAnswer(index: AskIndex, question: string, subject = conceptSubject(question)): Passages | undefined {
  const concept = subject === undefined ? undefined : conceptOf(index, subject)
  const first = concept && conceptHit(index, concept)
  return first && withOthers(index, question, first)
}

// HLP-19: "difference between X and Y": the concept (or the section) of each, shown together; one concept that explains
// both is shown alone. When one side is not known the question is searched as any other.
export function comparisonAnswer(index: AskIndex, question: string): Passages | undefined {
  const asked = comparison(normalize(question))
  if (!asked) return undefined
  const known = (subject: string) => { const concept = conceptOf(index, subject); if (concept) return conceptHit(index, concept); const section = guideSection(index, subject); return section && passageHit(section) }
  // "planned and actual hours": the last word belongs to both sides.
  const last = asked.right.split(' ').pop()!
  const left = known(asked.left) ?? known(`${asked.left} ${last}`), right = known(asked.right) ?? known(asked.right.replace(/ \S+$/, ''))
  if (left && right) return left.passage === right.passage ? withOthers(index, `${asked.left} ${asked.right}`, left) : { kind: 'passages', hits: [left, right], compared: true }
  if (!asked.certain) return undefined
  // A side that is no known name: the best passage about it.
  const one = left ?? search(index, asked.left)[0], other = right ?? search(index, asked.right).find((hit) => hit.passage !== one?.passage)
  if (one && other && one.passage !== other.passage) return { kind: 'passages', hits: [one, other], compared: true }
  const hits = search(index, `${asked.left} ${asked.right}`)
  return hits.length ? { kind: 'passages', hits } : undefined
}

// HLP-20: the areas of up to three concepts to ask about next: those the shown passages name, the most telling first
// (a name in a heading, then the longer name, then the more often named), without the concepts already shown.
export const maxRelated = 3
export function relatedAreas(index: AskIndex, hits: AskHit[]): string[] {
  const text = hits.map((hit) => hit.concept ? hit.concept.raw : `${hit.passage.trail.join(' ')}\n${hit.text}`).join('\n'), own = words(text).map(stem)
  const headings = hits.map((hit) => words(hit.passage.trail.join(' ')).map(stem))
  const shown = new Set(hits.map((hit) => hit.passage.anchor))
  const scored = index.concepts.filter((concept) => !shown.has(concept.anchor)).map((concept) => {
    const score = Math.max(...concept.names.map((name) => {
      const stems = name.map(stem), count = own.filter((_, at) => stems.every((term, next) => own[at + next] === term)).length
      return count ? stems.length * 2 + Math.min(count, 3) + (headings.some((heading) => hasRun(heading, stems)) ? 4 : 0) : 0
    }))
    return { area: concept.area, score }
  })
  // One short word ("period", "home") says too little to suggest a concept for it.
  return scored.filter((entry) => entry.score >= 4).sort((a, b) => b.score - a.score).slice(0, maxRelated).map((entry) => entry.area)
}

// HLP-18: the question with its misspelled words replaced by the nearest words of the documents; undefined when every word
// is known. A word with a digit, or of three letters or fewer, is left as typed.
export function corrected(index: AskIndex, question: string): string | undefined {
  const known = new Set([...index.vocabulary.keys()].map(stem))
  let changed = false
  const out = question.replace(/\p{L}+/gu, (word) => {
    const lower = word.toLowerCase()
    if (lower.length < 4 || stopWords.has(lower) || known.has(stem(lower)) || synonymsOf.has(stem(lower)) || abbreviations[lower]) return word
    const right = nearest(lower, index.vocabulary)
    if (!right) return word
    changed = true
    return right
  })
  return changed ? out : undefined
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
  for (const tab of settingsAreas) {
    for (const lead of tab.key === piSetupTab ? [tab.place] : [`Admin → ${tab.label}`, `Settings → ${tab.label}`]) {
      let at = text.indexOf(lead)
      while (at >= 0) {
        const after = text.slice(at + lead.length)
        const section = after.startsWith(' → ') ? settingsSectionsOf(tab.key).filter((entry) => after.slice(3).startsWith(entry.label)).sort((a, b) => b.label.length - a.label.length)[0] : undefined
        found.push({ at, target: section ? { kind: 'settings', tab: tab.key, section: section.key, label: `${tab.place} → ${section.label}` } : { kind: 'settings', tab: tab.key, label: tab.place } })
        at = text.indexOf(lead, at + lead.length)
      }
    }
  }
  const menu = pages.filter((entry) => !entry.hidden && entry.id !== 'admin')
  for (const match of raw.matchAll(/\*\*([^*]+?)\*\*/g)) {
    // "**Backlog Health**", or a path "**Data Insights → Backlog Health**" whose last part is a page of the menu.
    const bold = plain(match[1]).replace(/[.:]$/, '')
    const last = bold.split(' → ').pop() ?? bold
    const entry = menu.find((page) => page.label === last && (last === bold || !/^(Admin|Settings)$/.test(bold.split(' → ')[0])))
    if (entry) found.push({ at: text.indexOf(bold), target: { kind: 'page', page: entry.id, label: entry.label } })
  }
  const seen = new Set<string>()
  return found.sort((a, b) => a.at - b.at).map((entry) => entry.target).filter((target) => {
    const key = target.kind === 'page' ? `${target.page}:${target.tab ?? ''}` : `${target.tab}:${target.section ?? ''}`
    if (seen.has(key)) return false
    seen.add(key); return true
  }).slice(0, limit)
}

// HLP-18: a word of the question as the passages may say it: the word itself, what an abbreviation stands for (all its
// words), and its synonyms at a lower weight.
interface Option { stems: string[]; weight: number }
interface Slot { options: Option[]; weight: number }
const synonymWeight = 0.6
const slotOf = (index: AskIndex, word: string, idf: (term: string) => number): Slot => {
  const own = stem(word), long = abbreviations[word]
  const options: Option[] = [{ stems: [own], weight: 1 }, ...(long ? [{ stems: terms(long), weight: 1 }] : []), ...[...synonymsOf.get(own) ?? []].map((other) => ({ stems: [other], weight: synonymWeight }))]
    .filter((option) => option.stems.every((term) => index.df.has(term)))
  return { options, weight: index.df.has(own) || !options.length ? idf(own) : Math.max(...options.map((option) => option.weight * idf(option.stems[0]))) }
}

// HLP-03, HLP-04: rank the passages for a question — BM25 over the passage's words, words of its heading counted extra,
// more the more of the heading the question names, a bonus when the question's words stand together in it, scaled by the
// share of the question's words it holds (a rare word weighs more) and by its source (the User guide first). A passage
// must hold at least half of the question's words to count, of a question of more than six words a third.
export function search(index: AskIndex, question: string, limit = maxHits): AskHit[] {
  const read = readPhrases(normalize(question))
  const askedWords = [...new Map(words(read).filter((word) => !stopWords.has(word)).map((word) => [stem(word), word])).values()]
  if (!askedWords.length) return []
  const total = index.passages.length
  const idf = (term: string) => { const n = index.df.get(term) ?? 0; return Math.log(1 + (total - n + 0.5) / (n + 0.5)) }
  // An action alone must never match an unrelated subject such as a different reset.
  const strict = destructive.test(read)
  if (strict && askedWords.length < 2) return []
  const slots = askedWords.map((word) => slotOf(index, word, idf))
  // In a long question a word the documents do not have is a detail of the person's story; in a short one it is the subject.
  if (slots.length > 4) for (const slot of slots) if (!slot.options.length) slot.weight *= 0.3
  const all = slots.reduce((sum, slot) => sum + slot.weight, 0)
  if (!slots.some((slot) => slot.options.length)) return []
  const sequence = terms(read), spoken = words(read).map(stem)
  const need = strict ? slots.length : Math.ceil(slots.length / (slots.length > 6 ? 3 : 2))
  // A page the question names ("… to my dashboard"): the sections under that page's heading come first.
  const said = index.places.filter((name) => hasRun(spoken, name))
  const scored: { passage: Passage; score: number }[] = []
  for (const entry of index.passages) {
    let score = 0, matched = 0, held = 0
    const named = new Set<string>()
    for (const slot of slots) {
      let best = 0, share = 0
      for (const option of slot.options) {
        let part = 0, found = true
        for (const term of option.stems) {
          const count = entry.terms.get(term) ?? 0, inHead = entry.head.has(term), inTrail = entry.trailTerms.has(term)
          if (!count && !inHead && !inTrail) { found = false; break }
          part += idf(term) * ((count * 2.2) / (count + 1.2 * (0.25 + 0.75 * entry.length / index.averageLength)) + (inHead ? 3 : inTrail ? 1 : 0))
        }
        if (!found) continue
        for (const term of option.stems) if (entry.head.has(term)) named.add(term)
        part *= option.weight / option.stems.length
        if (part > best) { best = part; share = option.weight }
      }
      if (!best) continue
      matched += 1; held += slot.weight * share; score += best
    }
    if (matched < need || held / all < (slots.length > 6 ? minShare / 2 : minShare)) continue
    if (sequence.length > 1 && hasRun(entry.sequence, sequence)) score += all * 0.5
    // The more of a heading the question names, the more likely it is about that section.
    if (named.size) {
      const sum = (list: Iterable<string>) => [...list].reduce((value, term) => value + idf(term), 0)
      const title = sum(named)
      score += title * (title / sum(entry.head)) * headingWeight
    }
    // The passage's title said in the question ("what is View as", "add a broadcast"): its own section.
    if (entry.head.size && hasRun(spoken, entry.titleWords)) score += [...entry.head].reduce((sum, term) => sum + idf(term), 0) * 2
    score *= (held / all) ** 2 * entry.weight
    if (said.length && said.some((name) => hasRun(entry.trailWords, name))) score *= placeWeight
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

// HLP-04, HLP-07, HLP-08, HLP-18…HLP-20: the answer to a question — of its corrected words when one was misspelled — with
// the concepts to ask about next.
export function answer(index: AskIndex, question: string, context: HelpContext = { page: 'home' }): AskAnswer {
  const help = guidance(question, context, index.destinations, word => index.df.has(stem(word)))
  let reply = direct(index, question, help), right: string | undefined
  if (!reply) {
    // A single misspelled word is asked about ("Did you mean…", HLP-11); a longer question is read with the word corrected.
    right = words(question).length > 1 ? corrected(index, question) : undefined
    if (!right && help) return help
    const asked = right ?? question
    reply = (right && direct(index, right, guidance(right, context, index.destinations, () => true))) || searched(index, asked)
  }
  if (reply.kind === 'guidance' && right) return { ...reply, corrected: right }
  if (reply.kind !== 'passages') return reply
  const related = relatedAreas(index, reply.hits.slice(0, reply.compared ? 2 : 1))
  return { ...reply, ...(right ? { corrected: right } : {}), ...(related.length ? { related } : {}) }
}
// The answers known by name: an ID, what the app can do, a comparison, a concept, a page, a fixed answer, a feature.
function direct(index: AskIndex, question: string, help: Guidance | undefined): AskAnswer | undefined {
  const id = question.trim().toUpperCase().match(/^(?:WHAT IS |SHOW |EXPLAIN )?([A-Z][A-Z0-9]*-\d+)\??$/)?.[1]
  if (id) {
    const p = index.byId.get(id)
    if (p) return { kind: 'passages', hits: [passageHit(p)] }
    if (!conceptAnswer(index, question)) return { kind: 'none' }
  }
  if (!/\bhere\b/i.test(question) && isCapabilityQuestion(question) && index.features.length && !findConcept(index.concepts, conceptSubject(question) ?? '')) {
    const intro = index.purpose ? { ...passageHit(index.purpose), score: 0 } : undefined
    return { kind: 'capabilities', features: index.features, ...(intro ? { intro } : {}) }
  }
  // HLP-19: "difference between Pulse Check and Team Capacity": both, side by side.
  const both = comparisonAnswer(index, question)
  if (both) return both
  // HLP-17: "concept of Time Writing", "what is Pulse Check", "how does Tool Validations work": the concept first. A fixed
  // answer to the same words ("What does NPRA mean?") stays the short one.
  const concept = help && !help.lookup && /\bmeans?\b/.test(normalize(question)) ? undefined : conceptAnswer(index, question)
  if (concept) return concept
  // Keep the original guide passage, picture and deep link for exact page lookups.
  if (help?.lookup && help.targets.length === 1 && help.targets[0].kind === 'page') {
    const target = help.targets[0]
    const p = index.passages.find(entry => entry.file === 'USER-GUIDE.md' && entry.weight === 1 && normalize(entry.title) === normalize(target.label))
    if (p) return { kind: 'passages', hits: [passageHit(p, [target])] }
  }
  if (help && help.source !== 'Spelling') return help
  const name = normalize(question)
  const feature = index.aliases.get(name) ?? index.aliases.get(name.replace(/^(how (do|can) i (use )?|where (is|can i find) |what is |show me )(the )?/, ''))
  if (feature?.file === 'USER-GUIDE.md') return { kind: 'passages', hits: [passageHit(feature)] }
  if (feature) {
    // A feature known by its requirement: the User guide section its name says comes first, then the requirement.
    const others = search(index, question).filter((hit) => hit.passage !== feature), asked = terms(question)
    const guide = others.find((hit) => hit.passage.file === 'USER-GUIDE.md' && hit.passage.head.size > 0 && ([...hit.passage.head].every((term) => asked.includes(term)) || asked.every((term) => hit.passage.head.has(term) || hit.passage.trailTerms.has(term))))
    return { kind: 'passages', hits: [...(guide ? [guide] : []), passageHit(feature), ...others.filter((hit) => hit !== guide)].slice(0, maxHits) }
  }
  if (help) return undefined
  // A name alone that is no page and no section ("ad-hoc work"): its concept.
  const named = guideSection(index, name) ? undefined : findConcept(index.concepts, name)
  if (named) return conceptAnswer(index, question, name)
  // "what does ad-hoc mean": the one concept whose name is the subject and one word more ("Ad-hoc work").
  const subject = words(conceptSubject(question) ?? '').map(stem)
  const longer = subject.length ? index.concepts.filter((concept) => concept.names.some((full) => full.length === subject.length + 1 && subject.every((term, at) => stem(full[at]) === term))) : []
  const first = longer.length === 1 ? conceptHit(index, longer[0]) : undefined
  return first && withOthers(index, question, first)
}
function searched(index: AskIndex, question: string): AskAnswer {
  const hits = search(index, question)
  return hits.length ? { kind: 'passages', hits } : { kind: 'none' }
}

// "User guide › Broadcasts › Links and tasks in a broadcast": where a passage comes from.
export const whereFrom = (passage: Passage) => [passage.docLabel, ...passage.trail.filter((part, index, all) => all.indexOf(part) === index)].join(' › ')
