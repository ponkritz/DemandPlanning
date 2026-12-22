// PIR-255…PIR-262 The team's actions in the PI Review Meeting (moved from the retired preview PI Review Testing, PRT-06,
// PRT-09…PRT-12, PRT-16…PRT-20): the question → action slides of the whole deck, added through the meeting's one
// extension point (Meeting.extra; none in a scoped deck, PIR-255), each placed after its topic's slides. The meeting's
// own slides are not drawn twice: a question whose topic the meeting already shows names those slides and keeps its
// Action. What the team types — the Action of each question, up to three focus areas for the next PI, the action list —
// is kept per PI in the Git data repository: pi-review-testing/PI-<pi>.json (PIR-257: the preview's path, kind and
// schema, so the older app versions still read and merge it, LIM-575). Their order and hiding is the meeting's own
// arrangement.json (PIR-256). Pure: no React, no DOM, no Git, no network (the meeting hook passes the reads and writes
// in), so the rules are unit-tested (tests/pi-meeting-actions.test.mjs).
import { lines } from './piMeetingText.ts'
import { cellOf, contentWidth, flowSlides, paragraph, section, sectionOf, table, type Block } from './piMeetingLayout.ts'
import { isEmptyArrangement, maxArrangementId, type MeetingArrangement } from './piMeetingArrange.ts'
import { formatDate, formatInteger } from './format.ts'
import { isRecordName, maxRecordDescription, newRecordId, type AnyRecords, type RecordFields } from './records.ts'
import type { ExtraSlide, Slide } from './piMeeting.ts'
import { hiddenKindsOf, type SlideKind } from './piMeetingSlides.ts'
import type { Meeting } from './piMeeting.ts'
import type { MeetingScope } from './piMeetingArrange.ts'

// ---- the question → action slides (PIR-255) ----
// PIR-255: the six questions, each with an Action box, then Focus areas for the next PI and the Action list.
export const actionKeys = ['service', 'objectives', 'quality', 'learnings', 'risks', 'improvements'] as const
export type ActionKey = typeof actionKeys[number]
export const slideKeys = [...actionKeys, 'focus', 'actions'] as const
export type SlideKey = typeof slideKeys[number]
export const slideTitles: Record<SlideKey, { eyebrow: string; question: string }> = {
  service: { eyebrow: 'SERVICE AND CAPACITY', question: 'Did we serve the teams, within our capacity?' },
  objectives: { eyebrow: 'OUR OBJECTIVES', question: 'Did we do what we committed to?' },
  quality: { eyebrow: 'QUALITY HEALTH', question: 'Is quality getting better or worse?' },
  learnings: { eyebrow: 'LEARNINGS', question: 'What do we keep, what do we change?' },
  risks: { eyebrow: 'RISKS', question: 'Which risks need a decision?' },
  improvements: { eyebrow: 'IMPROVEMENTS AND AI INITIATIVES', question: 'Which improvements do we take on?' },
  focus: { eyebrow: 'NEXT PI', question: 'Focus areas for the next PI' },
  actions: { eyebrow: 'NEXT PI', question: 'Action list' },
}
// PIR-255, PIR-288: where each slide goes — a question right after the slides of the meeting's topic it asks about (the
// setup's Slides order decides where that is; the Improvements question after the two list slides, PIR-287), Focus areas
// at the place of the row "Question slides and Focus areas" and the Action list at the place of its own row.
export const questionsKind: SlideKind = 'questions'
export const actionsKind: SlideKind = 'actions'
export const actionPlace: Record<SlideKey, SlideKind> = {
  service: 'utilization', objectives: 'repeat', quality: 'long-running', learnings: 'struggles', risks: 'risks', improvements: 'ai-initiatives', focus: questionsKind, actions: actionsKind,
}
// PIR-255: the meeting's slides that already show a question's topic — named on the question slide instead of drawn again.
export const actionTopics: Record<ActionKey, readonly SlideKind[]> = {
  service: ['releases', 'hours', 'utilization'], objectives: ['summary', 'completion', 'repeat'], quality: [], learnings: ['learnings', 'struggles', 'person-themes'], risks: ['risks'], improvements: ['improvements', 'ai-initiatives'],
}
export const qualityNote = 'Not in the tool yet. The quality health figures (for example deviations, CAPAs or audit findings over time) are not read by this tool, so no figures are shown here.'
export const noActionYet = 'No action written yet.'
// PIR-256: the section of a question → action slide in the meeting's arrangement (each moves and hides as a section of
// its own, kept in arrangement.json).
export const actionSection = (key: SlideKey) => `actions:${key}`
export const isActionSection = (section: string) => section.startsWith('actions:')
export const actionKeyOf = (section: string): SlideKey | undefined => (slideKeys as readonly string[]).find((key) => actionSection(key as SlideKey) === section) as SlideKey | undefined

// PIR-262: the open improvements or AI initiatives shown on the Improvements slide (read for the meeting): the first
// maxEntries in the order of their page, or why they are not listed (sample, no Git, switched off).
export const maxEntries = 6
export interface KindList { label: string; one: string; note?: string; rows: { title: string; status: string; feature?: number }[]; total: number }
// PIR-262: a kind's list for the slide — the first maxEntries open entries in the order of their page (REC-16), or the
// note why none are listed (store.note: sample, no Git, a file that cannot be used — fixed texts, never a Git error).
export function kindList(kind: AnyRecords, store: { file: object; ready: boolean; note: string }, fields: RecordFields): KindList {
  const { spec } = kind
  if (store.note) return { label: spec.Many, one: spec.One, note: store.note, rows: [], total: 0 }
  if (!store.ready) return { label: spec.Many, one: spec.One, note: `The ${spec.many} were not read yet.`, rows: [], total: 0 }
  const setup = kind.setupOf(store.file, fields)
  const open = kind.inOrder(store.file).filter((entry) => !kind.isEnded(entry))
  return { label: spec.Many, one: spec.One, rows: open.slice(0, maxEntries).map((entry) => ({ title: entry.title, status: kind.statusLabel(entry.status, store.file, setup), ...(entry.feature ? { feature: entry.feature.id } : {}) })), total: open.length }
}

// PIR-255, PIR-260: the slides added to the meeting — each in the deck's own look (eyebrow, title, the meeting's blocks),
// so the HTML file, the slides on screen and the .pptx draw them like the meeting's own slides, with the typed text.
const actionBlock = (value: string | undefined) => section(sectionOf('Action', lines(value ?? ''), contentWidth, noActionYet))
const topicLine = (key: ActionKey, labels: Record<string, string>, topics: readonly SlideKind[] = actionTopics[key]) => topics.length ? [paragraph('muted', `On the meeting’s slides: ${topics.map((kind) => labels[kind]).join(', ')}.`, { max: 2 })] : []
const kindTable = (list: KindList): Block[] => [
  ...(list.note ? [paragraph('muted', list.note, { max: 2 })]
    : !list.rows.length ? [paragraph('muted', `No open ${list.label.toLowerCase()}.`, { max: 1 })]
      : [table({ label: list.label, columns: [{ label: list.one, width: 56, lines: 2 }, { label: 'Status', width: 22 }, { label: 'Feature', width: 22, num: true }], rows: list.rows.slice(0, maxEntries).map((row) => [cellOf(row.title), cellOf(row.status || '—'), row.feature ? cellOf(`#${row.feature}`, row.feature) : cellOf('—')]) }),
        ...(list.total > maxEntries ? [paragraph('muted', `The first ${maxEntries} of ${list.total} open ${list.label.toLowerCase()}, in the order on the ${list.label} page.`, { max: 1 })] : [])]),
]
// PIR-288: the kind of an added slide — the question slides and Focus areas are of the kind "Question slides and Focus
// areas" (questionsKind), the Action list of the kind "Action list" (actionsKind): the Slides list shows or hides them
// (PIR-106) and Conduct shows a hidden one again per section; its own section (actionSection) keeps each apart in the
// arrangement, as before. PIR-287: the two list slides are of their own kinds, in their kind's section.
export const listKinds = { improvements: 'improvements', initiatives: 'ai-initiatives' } as const satisfies Record<string, SlideKind>
export const listTitles = { improvements: { eyebrow: 'IMPROVEMENTS', title: 'Improvements' }, initiatives: { eyebrow: 'AI INITIATIVES', title: 'AI initiatives' } } as const
const keyed = (key: SlideKey, slides: Slide[]): Slide[] => slides.map((slide) => ({ ...slide, section: actionSection(key), item: 'slide' }))
// PIR-257: why the file of the PI was not read — fixed texts only (a Git error can name the repository, PIR-43).
export const actionsNotRead = { sample: 'synthetic sample data is loaded', noGit: 'Git storage is not connected', failed: 'the read failed', unusable: 'the file cannot be used' } as const
export const notReadLine = (pi: string, reason: string) => `The team’s actions of ${pi} were not read: ${reason}.`
// PIR-255, PIR-288: the topics whose slides are not shown — hidden by the setup (and not shown again for this meeting) or
// by the arrangement; a question about such a topic stands at the place of the row "Question slides and Focus areas".
export function hiddenTopics(setupHidden: readonly SlideKind[], arrangement?: MeetingArrangement): SlideKind[] {
  const anchors = [...new Set([...Object.values(actionPlace), listKinds.improvements])].filter((place) => place !== questionsKind && place !== actionsKind)
  return anchors.filter((kind) => { const section = `kind:${kind}`; return Boolean(arrangement?.hidden.includes(section)) || (setupHidden.includes(kind) && !arrangement?.shown.includes(section)) })
}
// notRead (PIR-257): the fixed line shown on each action slide instead of the team's texts when the file was not read.
// hidden (PIR-255, PIR-288): the topics not shown (hiddenTopics): their questions stand at the row of their kind.
export interface ActionsInput { labels: Record<string, string>; improvements?: KindList; initiatives?: KindList; hidden?: readonly SlideKind[]; notRead?: { pi: string; reason: string } }
export function actionSlides(notes: PiNotes, input: ActionsInput): ExtraSlide[] {
  const missing = input.notRead ? [paragraph('warning', notReadLine(input.notRead.pi, input.notRead.reason), { max: 2 })] : null
  const shown = (kind: SlideKind) => !input.hidden?.includes(kind)
  // PIR-287: the Improvements question follows the AI initiatives slide, else the Improvements slide, while one is shown.
  const placeOf = (key: SlideKey): SlideKind => { const place = actionPlace[key]; return shown(place) ? place : key === 'improvements' && shown(listKinds.improvements) ? listKinds.improvements : questionsKind }
  const list = (which: keyof typeof listKinds, found: KindList | undefined): ExtraSlide[] => found ? flowSlides(listKinds[which], listTitles[which].eyebrow, listTitles[which].title, kindTable(found)).map((slide) => ({ after: listKinds[which], slide })) : []
  const listed = [...(input.improvements ? [listKinds.improvements] : []), ...(input.initiatives ? [listKinds.initiatives] : [])]
  const question = (key: ActionKey, body: Block[]): ExtraSlide[] => keyed(key, flowSlides(questionsKind, slideTitles[key].eyebrow, slideTitles[key].question, [...body, ...(missing ?? [actionBlock(notes.actions[key])])])).map((slide) => ({ after: placeOf(key), slide }))
  const focus = notes.focus.map((entry) => entry.trim()).filter(Boolean)
  const items = notes.items
  return [
    ...question('service', topicLine('service', input.labels)),
    ...question('objectives', topicLine('objectives', input.labels)),
    ...question('quality', [paragraph('missing', qualityNote, { max: 3 })]),
    ...question('learnings', topicLine('learnings', input.labels)),
    ...question('risks', topicLine('risks', input.labels)),
    // PIR-287: each list on a slide of its own kind (none while its kind of record is switched off); the question names them.
    ...list('improvements', input.improvements),
    ...list('initiatives', input.initiatives),
    ...question('improvements', topicLine('improvements', input.labels, listed)),
    ...keyed('focus', flowSlides(questionsKind, slideTitles.focus.eyebrow, slideTitles.focus.question, missing ?? [section(sectionOf('Focus areas', focus, contentWidth, 'None written yet.'))])).map((slide) => ({ after: actionPlace.focus, slide })),
    ...keyed('actions', flowSlides(actionsKind, slideTitles.actions.eyebrow, slideTitles.actions.question, missing ?? (items.length
      ? [table({ label: 'Action list', columns: [{ label: 'Action', width: 52, lines: 3 }, { label: 'Owner', width: 18 }, { label: 'Due', width: 14 }, { label: 'QMS-0025 item', width: 16, num: true }], rows: items.map((item) => [cellOf(item.action), cellOf(item.owner), cellOf(item.due ? formatDate(item.due) : '—', item.due ?? ''), item.feature ? cellOf(`#${item.feature}`, item.feature) : cellOf('—')]) })]
      : [paragraph('muted', 'No actions yet.', { max: 1 })]))).map((slide) => ({ after: actionPlace.actions, slide })),
  ]
}
// PIR-255: the meeting with the team's action slides — the whole deck only (a scoped deck has none, LIM-576); the
// questions whose topic is not shown stand at the row of their kind (hiddenTopics). The meeting is returned unchanged for a scoped deck.
export const withActions = (meeting: Meeting, scope: Pick<MeetingScope, 'full'>, notes: PiNotes, input: Omit<ActionsInput, 'hidden'>): Meeting =>
  scope.full ? { ...meeting, extra: actionSlides(notes, { ...input, hidden: hiddenTopics(hiddenKindsOf(meeting.settings), meeting.arrangement) }) } : meeting

// ---- the file of the PI: pi-review-testing/PI-<pi>.json (PIR-257) ----
// A file of its own: nothing of the meeting's saved files, its arrangement.json, the PI review store or the records is
// read from it or written to it. Display names only; never an e-mail address, a PAT or a token. arrangement — the
// retired preview's own slide arrangement (PRT-17): still read strictly and kept as it is on save, never used.
export { notesFolder, notesPath, isNotesPath } from './piMeetingFile.ts'
export const maxFocus = 3, maxFocusText = 200, maxItems = 50, maxItemText = 300, maxNotesBytes = 200_000
export const maxActionText = maxRecordDescription
export const maxArrangementEntries = 1000
export interface ActionItem { id: string; action: string; owner: string; due?: string; feature?: number }
export interface PiNotes { schema: 1; kind: 'pi-review-testing'; pi: string; actions: Partial<Record<ActionKey, string>>; focus: string[]; items: ActionItem[]; arrangement?: MeetingArrangement; changedBy?: string; changedAt?: string }
export const emptyNotes = (pi: string): PiNotes => ({ schema: 1, kind: 'pi-review-testing', pi, actions: {}, focus: [], items: [] })

const emailPattern = /[^\s@<>()[\]"',;:]+@[^\s@<>()[\]"',;:]+\.[A-Za-z]{2,}/
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
const isStamp = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)
const isItemId = (value: unknown): value is string => typeof value === 'string' && /^t-[a-z0-9]{12}$/.test(value)
// PIR-257 (PRT-11): what is wrong with a text ('' when nothing): too long, or holding an e-mail address.
function textProblem(value: string, max: number, what: string): string {
  if (value.length > max) return `${what} is longer than ${formatInteger(max)} characters.`
  if (emailPattern.test(value)) return `${what} holds an e-mail address: write the person’s name instead.`
  return ''
}
// PIR-257 (PRT-11): the first problem of the notes as they would be saved ('' when they can be saved) — the rules the read applies too.
export function notesProblem(notes: PiNotes): string {
  for (const key of actionKeys) { const value = notes.actions[key]; if (value != null) { const problem = textProblem(value, maxActionText, `The Action of ${slideTitles[key].eyebrow.toLowerCase().replace(/^./, (c) => c.toUpperCase())}`); if (problem) return problem } }
  if (notes.focus.length > maxFocus) return `At most ${maxFocus} focus areas.`
  for (const [at, focus] of notes.focus.entries()) { const problem = textProblem(focus, maxFocusText, `Focus area ${at + 1}`); if (problem) return problem }
  if (notes.items.length > maxItems) return `At most ${maxItems} actions in the action list.`
  for (const [at, item] of notes.items.entries()) {
    const which = `Action ${at + 1}`
    if (!item.action.trim()) return `${which} has no text.`
    const problem = textProblem(item.action, maxItemText, which)
    if (problem) return problem
    if (!isRecordName(item.owner)) return `${which}: the owner is a person’s display name (not an e-mail address), 1 to 256 characters.`
    if (item.due != null && !isDay(item.due)) return `${which}: the due date is not a date.`
    if (item.feature != null && !(Number.isInteger(item.feature) && item.feature > 0 && item.feature < 2 ** 31)) return `${which}: the QMS-0025 item is an ID (a positive whole number).`
  }
  return ''
}

// PRT-17: the arrangement of the file read strictly — only the four lists of the meeting's arrangement, each a list of
// short texts (at most maxArrangementId characters, at most maxArrangementEntries), no key such as "__proto__".
const unsafeKey = (key: string) => key === '__proto__' || key === 'constructor' || key === 'prototype'
const idList = (value: unknown): value is string[] => Array.isArray(value) && value.length <= maxArrangementEntries && value.every((entry) => typeof entry === 'string' && entry.length > 0 && entry.length <= maxArrangementId && !unsafeKey(entry)) && new Set(value).size === value.length
function readArrangementStrictly(value: unknown): MeetingArrangement {
  const bad = () => new Error('the slide arrangement cannot be used.')
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad()
  const input = value as Record<string, unknown>
  if (Object.keys(input).some((key) => !['sections', 'items', 'hidden', 'shown'].includes(key))) throw bad()
  const [sections, hidden, shown] = [input.sections ?? [], input.hidden ?? [], input.shown ?? []]
  if (!idList(sections) || !idList(hidden) || !idList(shown)) throw bad()
  const itemsIn = input.items ?? {}
  if (!itemsIn || typeof itemsIn !== 'object' || Array.isArray(itemsIn)) throw bad()
  const entries = Object.entries(itemsIn as Record<string, unknown>)
  if (entries.length > maxArrangementEntries || entries.some(([key, list]) => !key || key.length > maxArrangementId || unsafeKey(key) || !idList(list))) throw bad()
  const items: Record<string, string[]> = {}
  for (const [key, list] of entries) Object.defineProperty(items, key, { value: [...(list as string[])], enumerable: true, writable: true, configurable: true })
  return { sections: [...sections], items, hidden: [...hidden], shown: [...shown] }
}

// PIR-257 (PRT-11): read strictly — JSON of this kind and schema, at most 200 KB, only the known keys, every text checked; anything
// else makes the file unusable (said on the page; nothing is saved over it). Built from the checked values only, so a key
// such as "__proto__" never reaches an object.
export function parseNotes(text: string, pi: string): PiNotes {
  if (new TextEncoder().encode(text).length > maxNotesBytes) throw new Error(`the file is larger than ${maxNotesBytes / 1000} KB.`)
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error('the file is not valid JSON.') }
  const input = raw as Record<string, unknown> | null
  if (!input || typeof input !== 'object' || Array.isArray(input) || input.schema !== 1 || input.kind !== 'pi-review-testing') throw new Error('the file is not an actions file of the PI Review Meeting (kind pi-review-testing, schema 1).')
  const known = ['schema', 'kind', 'pi', 'actions', 'focus', 'items', 'arrangement', 'changedBy', 'changedAt']
  const extra = Object.keys(input).find((key) => !known.includes(key))
  if (extra) throw new Error(`the file has an unknown entry “${extra.slice(0, 40)}”.`)
  if (typeof input.pi !== 'string' || input.pi !== pi) throw new Error(`the file is for ${typeof input.pi === 'string' ? input.pi.slice(0, 40) : 'another PI'}, not ${pi}.`)
  const actionsIn = input.actions ?? {}
  if (typeof actionsIn !== 'object' || Array.isArray(actionsIn) || actionsIn === null) throw new Error('the actions are not a list of texts.')
  const actions: Partial<Record<ActionKey, string>> = {}
  for (const [key, value] of Object.entries(actionsIn)) {
    if (!(actionKeys as readonly string[]).includes(key) || typeof value !== 'string') throw new Error('the actions are not a list of texts.')
    actions[key as ActionKey] = value
  }
  if (!Array.isArray(input.focus ?? []) || !((input.focus ?? []) as unknown[]).every((entry) => typeof entry === 'string')) throw new Error('the focus areas are not texts.')
  const itemsIn = input.items ?? []
  if (!Array.isArray(itemsIn)) throw new Error('the action list is not a list.')
  const items: ActionItem[] = itemsIn.map((entry: unknown) => {
    const item = entry as Record<string, unknown> | null
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some((key) => !['id', 'action', 'owner', 'due', 'feature'].includes(key)) || !isItemId(item.id) || typeof item.action !== 'string' || typeof item.owner !== 'string' || (item.due != null && typeof item.due !== 'string') || (item.feature != null && typeof item.feature !== 'number')) throw new Error('an action of the action list cannot be used.')
    return { id: item.id, action: item.action, owner: item.owner, ...(item.due != null ? { due: item.due as string } : {}), ...(item.feature != null ? { feature: item.feature as number } : {}) }
  })
  if (new Set(items.map((item) => item.id)).size !== items.length) throw new Error('an action of the action list is there twice.')
  const arrangement = input.arrangement != null ? readArrangementStrictly(input.arrangement) : undefined
  if (input.changedBy != null && !isRecordName(input.changedBy)) throw new Error('who saved it last is not a display name.')
  if (input.changedAt != null && !isStamp(input.changedAt)) throw new Error('when it was saved last is not a time.')
  const notes: PiNotes = { ...emptyNotes(pi), actions, focus: [...(input.focus as string[] ?? [])], items, ...(arrangement && !isEmptyArrangement(arrangement) ? { arrangement } : {}), ...(input.changedBy != null ? { changedBy: input.changedBy as string } : {}), ...(input.changedAt != null ? { changedAt: input.changedAt as string } : {}) }
  const problem = notesProblem(notes)
  if (problem) throw new Error(problem.replace(/^./, (c) => c.toLowerCase()))
  return notes
}
// Stable, diff-friendly text: empty Actions and focus areas are left out, the keys in a fixed order; the arrangement only
// when not empty (a file without one is the same as before PRT-17).
const arrangementJson = (value: MeetingArrangement | undefined) => {
  if (!value || isEmptyArrangement(value)) return {}
  const items = Object.fromEntries(Object.entries(value.items).filter(([, list]) => list.length))
  return { arrangement: { ...(value.sections.length ? { sections: value.sections } : {}), ...(Object.keys(items).length ? { items } : {}), ...(value.hidden.length ? { hidden: value.hidden } : {}), ...(value.shown.length ? { shown: value.shown } : {}) } }
}
export function serializeNotes(notes: PiNotes): string {
  const actions = Object.fromEntries(actionKeys.flatMap((key) => notes.actions[key]?.trim() ? [[key, notes.actions[key]!.trim()]] : []))
  const items = notes.items.map((item) => ({ id: item.id, action: item.action.trim(), owner: item.owner.trim(), ...(item.due ? { due: item.due } : {}), ...(item.feature != null ? { feature: item.feature } : {}) }))
  return `${JSON.stringify({ schema: 1, kind: 'pi-review-testing', pi: notes.pi, actions, focus: notes.focus.map((focus) => focus.trim()).filter(Boolean), items, ...arrangementJson(notes.arrangement), ...(notes.changedBy ? { changedBy: notes.changedBy } : {}), ...(notes.changedAt ? { changedAt: notes.changedAt } : {}) }, null, 1)}\n`
}
export const sameNotes = (a: PiNotes, b: PiNotes) => serializeNotes({ ...a, changedBy: undefined, changedAt: undefined }) === serializeNotes({ ...b, changedBy: undefined, changedAt: undefined })
export const newItemId = (random?: (count: number) => ArrayLike<number>) => newRecordId('t', random)

// PIR-259 (PRT-12): a save merged with what someone else saved since the deck read the file (base): each Action, the focus
// areas and (PRT-17) the arrangement — mine where I changed them, else theirs; the action list by action: mine added and
// changed, mine removed taken out, theirs kept otherwise (theirs first, in their order, then mine added).
export function mergeNotes(base: PiNotes, mine: PiNotes, theirs: PiNotes): PiNotes {
  const actions: Partial<Record<ActionKey, string>> = {}
  for (const key of actionKeys) { const value = (mine.actions[key] ?? '') !== (base.actions[key] ?? '') ? mine.actions[key] : theirs.actions[key]; if (value?.trim()) actions[key] = value }
  const focus = JSON.stringify(mine.focus) !== JSON.stringify(base.focus) ? mine.focus : theirs.focus
  const arrangement = JSON.stringify(arrangementJson(mine.arrangement)) !== JSON.stringify(arrangementJson(base.arrangement)) ? mine.arrangement : theirs.arrangement
  const baseById = new Map(base.items.map((item) => [item.id, item])), mineById = new Map(mine.items.map((item) => [item.id, item]))
  const changed = (item: ActionItem) => { const before = baseById.get(item.id); return !before || JSON.stringify(before) !== JSON.stringify(item) }
  const items = theirs.items.filter((item) => !(baseById.has(item.id) && !mineById.has(item.id))).map((item) => mineById.has(item.id) && changed(mineById.get(item.id)!) ? mineById.get(item.id)! : item)
  for (const item of mine.items) if (!items.some((entry) => entry.id === item.id) && changed(item)) items.push(item)
  const { arrangement: _theirs, ...rest } = theirs
  return { ...rest, actions, focus, items, ...(arrangement && !isEmptyArrangement(arrangement) ? { arrangement } : {}) }
}

// PIR-258 (PRT-12): a draft keeps the notes it was typed on (from). When the file as read differs from them — it was still being
// read, Git storage was connected later, or a save changed it — the draft is shown and saved merged onto the file
// (mergeNotes), so what is in the file and not typed here is kept, never replaced by empty notes.
export interface NotesDraft { notes: PiNotes; from: PiNotes }
export const draftNotes = (draft: NotesDraft, base: PiNotes): PiNotes => sameNotes(draft.from, base) ? draft.notes : mergeNotes(draft.from, draft.notes, base)

// PIR-259: why the actions cannot be saved ('' when they can) — the same refusals as the other shared files of PI
// Review, the right "PI Review Meeting: conduct" (rightWhy: the reason from the role rights, '' when held).
// PIR-289: ＋ Add action… under every slide in Conduct — why the button is disabled ('' when it can be used): the reason
// the actions cannot be saved (PIR-259), else the list is full; and the one way an item enters the list (PIR-258).
export const addActionBlock = (count: number, saveWhy: string): string => saveWhy || (count >= maxItems ? `At most ${maxItems} actions.` : '')
export const withItem = (notes: PiNotes, item: ActionItem): PiNotes => ({ ...notes, items: notes.items.some((entry) => entry.id === item.id) ? notes.items.map((entry) => entry.id === item.id ? item : entry) : [...notes.items, item] })
export function notesSaveBlock(input: { isSample: boolean; viewingAs: boolean; connected: boolean; readOnly: boolean; rightWhy: string; fileError: string; loaded: boolean }): string {
  if (input.viewingAs) return 'Viewing as someone else: read only — nothing is saved.'
  if (input.isSample) return 'Synthetic sample data is loaded. Saving to Git is disabled.'
  if (!input.connected) return 'Connect Git storage (My settings → Servers and PATs) to save: the Actions, focus areas and action list are shared with the team through Git.'
  if (input.readOnly) return 'View only: your Git token can read but not save.'
  if (input.rightWhy) return input.rightWhy
  if (input.fileError) return `The actions file of this PI cannot be used, so nothing is saved over it: ${input.fileError}`
  if (!input.loaded) return 'Reading the actions file of this PI from Git…'
  return ''
}

// PIR-259 (PRT-12): one save — the file read again, merged (mergeNotes), checked and written with the version read; a change by
// someone else in between (a conflict) is read and merged once more. Returns the notes as saved.
export interface NotesIo { read: () => Promise<{ text: string | null; sha: string | null }>; write: (text: string, sha: string | null, message: string) => Promise<unknown>; isConflict: (failure: unknown) => boolean }
const cleanName = (name: string) => name.replace(/[[\]<>\r\n\t]/g, ' ').replace(/\s+/g, ' ').trim()
export async function saveNotes(io: NotesIo, base: PiNotes, mine: PiNotes, by: string, at: string): Promise<PiNotes> {
  const name = cleanName(by)
  if (!isRecordName(name)) throw new Error('Not saved: your display name is not known (it is taken from Azure DevOps).')
  for (let attempt = 0; ; attempt += 1) {
    const latest = await io.read()
    const theirs = latest.text ? parseNotes(latest.text, mine.pi) : emptyNotes(mine.pi)
    const merged = { ...mergeNotes(base, mine, theirs), changedBy: name, changedAt: at }
    const problem = notesProblem(merged)
    if (problem) throw new Error(`Not saved: ${problem}`)
    try { await io.write(serializeNotes(merged), latest.sha, `PI Review Meeting ${mine.pi}: actions saved by ${name}`); return merged }
    catch (failure) { if (attempt >= 1 || !io.isConflict(failure)) throw failure }
  }
}

// PIR-258: a QMS-0025 item of the action list — the work item's own link when it is in the loaded data, else a link built
// from the project's address (base: projectApiBase of the Time Writing connection, '' without one: no link).
export function itemLink(id: number, items: readonly { id: number; url?: string }[], base: string): string {
  const own = items.find((item) => item.id === id)?.url
  if (own && /^https?:\/\//.test(own)) return own
  return /^https?:\/\//.test(base) ? `${base.replace(/\/+$/, '')}/_workitems/edit/${id}` : ''
}
