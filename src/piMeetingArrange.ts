// PIR-180…PIR-189 The PI Review Meeting output in two modes: Review — look only, the slides the person may see — and Conduct
// — the whole deck, its sections and single slides moved and hidden for this PI's meeting. Here, pure (no DOM, Git or
// network): the stable identity of each slide (its section and its item), the arrangement and how it is applied to the
// deck (HTML on screen, the HTML file and the .pptx alike), its tolerant reader and writer, who may conduct and save it,
// and the Review scope of a person.
import { slideKindLabel, type SlideKind } from './piMeetingSlides.ts'

// ---- PIR-182: the identity of a slide ----
// A unit: the kind of the slide, its section (what moves and hides as a whole) and its item inside the section (one
// slide, with the parts it runs on to: "Learnings (2 of 3)" moves with "Learnings"). Sections: "kind:<kind>" for a kind
// of the Slides list, "person:<name>" for each person's section of "Sections per person". Items: "feature:<id>" for a
// Feature slide, "divider" for a person's divider, "group:<name>" for a group divider (PIR-274: the first item of the
// person section it stands in front of), "epic:<id>" for an Epic of Releases per Epic, else "slide:<title>".
// PIR-282: "teamflow:<team name>" — a team's section of Team dividers and Releases per team, its items "divider" and
// "releases". PIR-291: "epicpage:<Epic ID>" — an entry of the Per-Epic slides.
export interface Unit { kind: SlideKind; section: string; item: string }
export const titleSection = 'kind:title'
export const personKey = (name: string) => `person:${name.trim().toLowerCase()}`
export const itemKey = (section: string, item: string) => `${section}/${item}`
export const baseTitle = (title: string) => title.replace(/ \(\d+ of \d+\)$/, '')
export function unitOf(slide: { kind: SlideKind; title: string; section?: string; item?: string }): Unit {
  const section = slide.section ?? `kind:${slide.kind}`
  if (slide.item) return { kind: slide.kind, section, item: slide.item }
  const base = baseTitle(slide.title)
  const epic = slide.kind === 'epic-releases' ? /\(#(\d+)\)$/.exec(base) : null
  return { kind: slide.kind, section, item: epic ? `epic:${epic[1]}` : `slide:${base.trim().toLowerCase()}` }
}

// ---- PIR-183: the arrangement of this PI's meeting ----
// sections — the order of the sections; items — per section, the order of its items; hidden — sections and items
// ("<section>/<item>") hidden for this meeting; shown — sections of a kind hidden in the setup (PIR-106) shown again for
// this meeting. Only what was changed is listed: everything else keeps the setup's place.
export interface MeetingArrangement { sections: string[]; items: Record<string, string[]>; hidden: string[]; shown: string[] }
export const emptyArrangement = (): MeetingArrangement => ({ sections: [], items: {}, hidden: [], shown: [] })
export const isEmptyArrangement = (value: MeetingArrangement | null | undefined) => !value || (!value.sections.length && !Object.keys(value.items).length && !value.hidden.length && !value.shown.length)

// PIR-184: an order from a saved list — the known ids in the saved order (each once), then every id the list does not
// name (a new Feature, person, Epic or kind) at its default place: right after the nearest id before it in the default
// order that is placed (first when none is). Unknown ids (a removed Feature) are left out.
export function mergeOrder(saved: readonly unknown[], defaults: readonly string[]): string[] {
  const known = new Set(defaults), order: string[] = []
  for (const entry of saved) if (typeof entry === 'string' && known.has(entry) && !order.includes(entry)) order.push(entry)
  defaults.forEach((id, at) => {
    if (order.includes(id)) return
    let after = -1
    for (let back = at - 1; back >= 0 && after < 0; back -= 1) after = order.indexOf(defaults[back])
    order.splice(after + 1, 0, id)
  })
  return order
}
const titleFirst = (order: string[]) => order.includes(titleSection) ? [titleSection, ...order.filter((id) => id !== titleSection)] : order

// The deck as sections of items, in the setup's order (every kind, the hidden ones too), with their names.
export interface DeckItem { item: string; label: string; slides: number }
export interface DeckSection { section: string; kind: SlideKind; label: string; items: DeckItem[] }
export type DeckModel = DeckSection[]
// PIR-256: an action slide's section is labelled by its question (the first slide's title).
// PIR-282: a team's section of the kind Team dividers and Releases per team ("teamflow:<name>") is named after its divider.
export const teamFlowPrefix = 'teamflow:'
const sectionLabel = (kind: SlideKind, section: string, first: string) => section.startsWith('person:') ? `Assigned To · ${first}` : section.startsWith(teamFlowPrefix) ? `Team · ${first}` : section.startsWith('actions:') ? first : slideKindLabel[kind]
export function deckModel<T>(entries: readonly T[], unit: (entry: T) => Unit, title: (entry: T) => string): DeckModel {
  const model: DeckModel = [], at = new Map<string, DeckSection>()
  for (const entry of entries) {
    const { kind, section, item } = unit(entry)
    let found = at.get(section)
    if (!found) { found = { section, kind, label: sectionLabel(kind, section, baseTitle(title(entry))), items: [] }; at.set(section, found); model.push(found) }
    // PIR-274: a person section may start with a group divider — the section is named after the person's divider.
    if (item === 'divider' && section.startsWith('person:')) found.label = sectionLabel(kind, section, baseTitle(title(entry)))
    const known = found.items.find((entryItem) => entryItem.item === item)
    if (known) known.slides += 1
    else found.items.push({ item, label: item === 'divider' ? `Divider · ${baseTitle(title(entry))}` : item.startsWith('group:') ? `Team · ${baseTitle(title(entry))}` : baseTitle(title(entry)), slides: 1 })
  }
  return model
}

// PIR-183, PIR-185: what the deck shows with the arrangement — sections and items in order, hidden ones left out. A kind
// hidden in the setup stays hidden unless shown again for this meeting; the Title is always first and shown.
export interface ArrangeRow extends DeckSection { hidden: boolean; bySetup: boolean; fixed: boolean; items: (DeckItem & { hidden: boolean })[] }
export function arrangeRows(model: DeckModel, value: MeetingArrangement | null | undefined, setupHidden: readonly SlideKind[]): ArrangeRow[] {
  const arrangement = value ?? emptyArrangement(), bySection = new Map(model.map((section) => [section.section, section]))
  return titleFirst(mergeOrder(arrangement.sections, model.map((section) => section.section))).map((id) => {
    const section = bySection.get(id)!, fixed = id === titleSection, bySetup = !fixed && setupHidden.includes(section.kind)
    const hidden = !fixed && (arrangement.hidden.includes(id) || (bySetup && !arrangement.shown.includes(id)))
    const order = mergeOrder(arrangement.items[id] ?? [], section.items.map((entry) => entry.item)), items = new Map(section.items.map((entry) => [entry.item, entry]))
    return { ...section, hidden, bySetup, fixed, items: order.map((item) => ({ ...items.get(item)!, hidden: !fixed && arrangement.hidden.includes(itemKey(id, item)) })) }
  })
}
// PIR-185: the entries (HTML slides or .pptx slides) in the arranged order, the hidden ones left out.
export function arrangeEntries<T>(entries: readonly T[], unit: (entry: T) => Unit, value: MeetingArrangement | null | undefined, setupHidden: readonly SlideKind[]): T[] {
  const model = deckModel(entries, unit, () => ''), groups = new Map<string, T[]>()
  for (const entry of entries) { const { section, item } = unit(entry), key = itemKey(section, item); groups.set(key, [...(groups.get(key) ?? []), entry]) }
  return arrangeRows(model, value, setupHidden).filter((row) => !row.hidden).flatMap((row) => row.items.filter((entry) => !entry.hidden).flatMap((entry) => groups.get(itemKey(row.section, entry.item)) ?? []))
}

// ---- PIR-186: the changes of Conduct (each returns a new arrangement) ----
const swap = (order: string[], id: string, step: -1 | 1, floor = 0) => { const at = order.indexOf(id), to = at + step; if (at < floor || to < floor || to >= order.length) return order; const next = [...order]; [next[at], next[to]] = [next[to], next[at]]; return next }
// A section one place up (-1) or down (+1); the Title stays first (nothing moves above it).
export function moveSection(model: DeckModel, value: MeetingArrangement, section: string, step: -1 | 1): MeetingArrangement {
  if (section === titleSection) return value
  const order = titleFirst(mergeOrder(value.sections, model.map((entry) => entry.section)))
  return { ...value, sections: swap(order, section, step, order[0] === titleSection ? 1 : 0) }
}
// A single slide (item) one place up or down inside its section.
export function moveItem(model: DeckModel, value: MeetingArrangement, section: string, item: string, step: -1 | 1): MeetingArrangement {
  const found = model.find((entry) => entry.section === section)
  if (!found || section === titleSection) return value
  return { ...value, items: { ...value.items, [section]: swap(mergeOrder(value.items[section] ?? [], found.items.map((entry) => entry.item)), item, step) } }
}
// Hide or show a section; a kind hidden in the setup (bySetup) is shown again through `shown`.
export function showSection(value: MeetingArrangement, section: string, show: boolean, bySetup: boolean): MeetingArrangement {
  if (section === titleSection) return value
  const hidden = value.hidden.filter((id) => id !== section), shown = value.shown.filter((id) => id !== section)
  return { ...value, hidden: show || bySetup ? hidden : [...hidden, section], shown: show && bySetup ? [...shown, section] : shown }
}
export function showItem(value: MeetingArrangement, section: string, item: string, show: boolean): MeetingArrangement {
  if (section === titleSection) return value
  const key = itemKey(section, item), hidden = value.hidden.filter((id) => id !== key)
  return { ...value, hidden: show ? hidden : [...hidden, key] }
}

// ---- PIR-183: in Git, read tolerantly ----
// pi-review/meetings/PI-<pi>/arrangement.json (piMeetingFile.ts): schema 1, the PI, who saved it (display name only) and
// the lists above, each only when not empty. Read tolerantly: not JSON, another schema or another PI → no arrangement
// (with a note); anything that is not a list of short texts is left out; at most 1,000 entries a list.
// KB-231 (PM-37): ids up to 400 characters — a person's section "person:<name>" with an Azure DevOps display name of up to
// 256 characters and its Feature items fit — and the same limits apply when the arrangement is written, so what is saved
// is what the next read keeps.
export const arrangementKind = 'pi-meeting-arrangement'
export const maxArrangementId = 400
const maxEntries = 1000, maxId = maxArrangementId
const ids = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0 && entry.length <= maxId))].slice(0, maxEntries) : []
export function serializeArrangement(pi: string, value: MeetingArrangement, savedBy: string): string {
  const items = Object.fromEntries(Object.entries(value.items).slice(0, maxEntries).filter(([key]) => key.length > 0 && key.length <= maxId).map(([key, list]) => [key, ids(list)] as const).filter(([, list]) => list.length))
  const [sections, hidden, shown] = [ids(value.sections), ids(value.hidden), ids(value.shown)]
  return `${JSON.stringify({ schema: 1, kind: arrangementKind, pi, savedBy, ...(sections.length ? { sections } : {}), ...(Object.keys(items).length ? { items } : {}), ...(hidden.length ? { hidden } : {}), ...(shown.length ? { shown } : {}) }, null, 2)}\n`
}
export function readArrangement(text: string | null | undefined, pi: string): { arrangement: MeetingArrangement; savedBy: string; note: string } {
  const none = (note = '') => ({ arrangement: emptyArrangement(), savedBy: '', note })
  if (!text) return none()
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return none('The saved slide arrangement of this PI could not be read: the setup order is used.') }
  const input = raw as Record<string, unknown> | null
  if (!input || typeof input !== 'object' || input.schema !== 1 || input.kind !== arrangementKind) return none('The saved slide arrangement of this PI is not one this version reads: the setup order is used.')
  if (typeof input.pi !== 'string' || input.pi.trim().toLowerCase() !== pi.trim().toLowerCase()) return none('The saved slide arrangement is for another PI: the setup order is used.')
  const rawItems = input.items && typeof input.items === 'object' && !Array.isArray(input.items) ? input.items as Record<string, unknown> : {}
  const items = Object.fromEntries(Object.entries(rawItems).slice(0, maxEntries).filter(([key]) => key.length <= maxId).map(([key, list]) => [key, ids(list)] as const).filter(([, list]) => list.length))
  return { arrangement: { sections: ids(input.sections), items, hidden: ids(input.hidden), shown: ids(input.shown) }, savedBy: typeof input.savedBy === 'string' ? input.savedBy.slice(0, 120) : '', note: '' }
}
// PIR-187 (decision D1 "Keep theirs, tell me"; PM-02, KB-180): the queued Git write
// (GIT-17) calls this only when the file in Git is no longer the one the deck was opened with (its base) — someone else
// saved an arrangement of the PI since. Theirs is kept as a whole, whatever the click times (an arrangement is one
// decision, not merged entry by entry); the caller says so and offers to reload it.
export const mergeArrangementText = (_base: string | null, _mine: string, theirs: string) => theirs

// PIR-183, PIR-187 (PM-05, PM-46; KB-181): the arrangement as read when the deck is built — base: the text read (null:
// none saved), what a save is compared with; blocked: why this deck must not save (the read failed, or the file is of
// another schema, broken or for another PI — a save would replace a file this version did not read); note: what is
// shown on the deck. read null: no arrangement is read (no Git storage, sample data) — the reason (unread) is the note.
export interface SavedArrangement { arrangement: MeetingArrangement; savedBy: string; note: string; base: string | null; blocked: string }
export async function readSavedArrangement(read: ((pi: string) => Promise<string | null>) | null, pi: string, unread = ''): Promise<SavedArrangement> {
  if (!read) return { arrangement: emptyArrangement(), savedBy: '', note: unread, base: null, blocked: '' }
  let text: string | null
  try { text = await read(pi) }
  catch (failure) {
    const why = failure instanceof Error ? failure.message : String(failure)
    return { arrangement: emptyArrangement(), savedBy: '', note: `The slide arrangement of ${pi} could not be read from Git (${why}): the setup order is used.`, base: null, blocked: `The saved slide arrangement of ${pi} could not be read, so saving would replace it unseen. Close the meeting and open it again.` }
  }
  const found = readArrangement(text, pi)
  if (found.note) return { ...found, base: text, blocked: `${found.note.replace(/: the setup order is used\.$/, '')}: saving would replace that file, so it is off. Ask an Admin to check ${pi}’s arrangement.json in the Git data repository.` }
  return { ...found, base: text ?? null, blocked: '' }
}

// ---- PIR-180, PIR-187: who conducts and saves ----
// PIR-180: Conduct (and Conduct PI Meeting, Download .pptx) — the holders of "PI Review Meeting: conduct" (pireview.conduct).
export const canConductMeeting = (can: (action: 'pireview.conduct') => boolean) => can('pireview.conduct')
export interface ArrangementSaveState { canConduct: boolean; viewingAs: string; rolesMissing: boolean; isSample: boolean; connected: boolean; readOnly: boolean }
// PIR-187: why the arrangement cannot be saved to Git ('' when it can).
export function arrangementSaveBlock(state: ArrangementSaveState): string {
  if (state.rolesMissing) return 'The roles file is not loaded yet: the slide arrangement cannot be saved.'
  if (!state.canConduct) return 'Only people with the “PI Review Meeting: conduct” right (by default Scrum Master, Admin, Tool Owner and People Manager) can arrange the slides. An Admin can change this in Admin → People & access → Role rights.'
  if (state.viewingAs) return `Viewing as ${state.viewingAs}: the slide arrangement is not saved to Git.`
  if (state.isSample) return 'Synthetic sample data is loaded: the slide arrangement is not saved to Git.'
  if (!state.connected) return 'Git storage is not connected (My settings → Connections): the slide arrangement is shown here only.'
  if (state.readOnly) return 'Your Git token can read but not save: the slide arrangement is shown here only.'
  return ''
}
// PIR-187: the one write of the arrangement — the rights and save checks are made here, before anything reaches Git; the
// Git storage writer checks the right, View as, sample data and the token once more itself (meetingWrites.ts, PM-49). pi: the PI the deck was built for (PM-01, KB-179: never the PI chosen on the page
// now); from: what the deck read when it was built (PM-02, PM-05) — its base, sent with the write so a newer
// arrangement saved by someone else since is kept (mergeArrangementText), and why it must not save. Returns what is in
// Git afterwards (text: the next save's base; keptNewer: theirs was kept and mine not saved).
// The same arrangement whatever the order its sections' items were stored in.
export const sameArrangement = (one: MeetingArrangement, other: MeetingArrangement) => {
  const text = (value: MeetingArrangement) => JSON.stringify([value.sections, value.hidden, value.shown, Object.entries(value.items).sort(([a], [b]) => a.localeCompare(b))])
  return text(one) === text(other)
}
export interface ArrangementTarget { writeMeetingArrangement: (pi: string, text: string, commitMessage: string, base?: string | null) => Promise<{ text: string }> }
export async function saveArrangement(target: ArrangementTarget | undefined, state: ArrangementSaveState, pi: string, value: MeetingArrangement, savedBy: string, from?: { base: string | null; blocked: string }): Promise<{ arrangement: MeetingArrangement; keptNewer: boolean; savedBy: string; text: string }> {
  const why = arrangementSaveBlock(state) || from?.blocked || (target ? '' : 'Git storage is not connected (My settings → Connections): the slide arrangement is shown here only.')
  if (why || !target) throw new Error(why)
  const text = serializeArrangement(pi, value, savedBy)
  const result = await target.writeMeetingArrangement(pi, text, `PI Review Meeting slide arrangement — ${pi}`, from?.base)
  const kept = readArrangement(result.text, pi)
  // The same arrangement saved by someone else counts as saved (nothing of mine is lost).
  const keptNewer = result.text !== text && !sameArrangement(kept.arrangement, value)
  return { arrangement: kept.arrangement, keptNewer, savedBy: kept.savedBy, text: result.text }
}

// PIR-187, PIR-188 (PM-01, KB-179): a deck belongs to the PI it was built for. It is shown only
// while that PI is chosen on the page (a build that ends after the PI was changed is not opened), and its Save and
// Download use its own PI.
export const deckFor = <T extends { pi: string }>(deck: T | null, chosen: string): T | null => deck && deck.pi === chosen ? deck : null
// The save of a deck's arrangement as one step (decision D1, "Keep theirs, tell me"): saved — the deck's next base is
// what is in Git; kept — someone else saved a newer arrangement since the deck was opened: theirs is kept in Git, mine is
// not saved, and the text says who and offers to reload it; failed — refused (a reason of arrangementSaveBlock, or the
// deck's read failed) or Git failed. text: the Background jobs line.
export interface DeckArrangement { pi: string; base: string | null; blocked: string }
export type DeckSaveResult =
  | { outcome: 'saved'; text: string; arrangement: MeetingArrangement; savedBy: string; base: string }
  | { outcome: 'kept'; text: string; arrangement: MeetingArrangement; savedBy: string; base: string }
  | { outcome: 'failed'; text: string }
export async function saveDeckArrangementTo(target: ArrangementTarget | undefined, state: ArrangementSaveState, deck: DeckArrangement, value: MeetingArrangement, savedBy: string): Promise<DeckSaveResult> {
  const pi = deck.pi
  try {
    const result = await saveArrangement(target, state, pi, value, savedBy, { base: deck.base, blocked: deck.blocked })
    if (result.keptNewer) return { outcome: 'kept', arrangement: result.arrangement, savedBy: result.savedBy, base: result.text, text: `Not saved: ${result.savedBy || 'someone else'} saved a newer slide arrangement of ${pi} after you opened the meeting, and theirs is kept in Git. Your changes are still on screen: choose Reload their arrangement on the meeting to see theirs.` }
    return { outcome: 'saved', arrangement: result.arrangement, savedBy: result.savedBy, base: result.text, text: `Saved the slide arrangement of ${pi} to Git: everyone presenting or downloading ${pi} gets it.` }
  } catch (failure) {
    return { outcome: 'failed', text: `The slide arrangement of ${pi} was not saved: ${failure instanceof Error ? failure.message : String(failure)}` }
  }
}

// ---- PIR-181: the Review scope ----
// full — the whole deck (the holders of pireview.conduct or pireview.post: Scrum Master, Admin, Tool Owner, People Manager and the PI
// Review leads, who already read and post every Feature's review); otherwise own — the Features assigned to the person
// (work email, else display name — the rule of My PI Review) and those under the Epics they are the Product Owner of.
// CON-151 (decision D5): "Download HTML" in Conduct asks before the Git copy — the tick box
// "Also save a copy to Git", on by default for Conduct; off and disabled, with the reason (meetingSaveBlock), where the
// copy cannot be saved. The copy is written only when the box is ticked and available.
export const gitCopyLabel = 'Also save a copy to Git'
export const gitCopyNotTicked = 'No copy saved to Git (“Also save a copy to Git” was not ticked).'
export function gitCopyChoice(saveWhy: string, ticked: boolean): { available: boolean; checked: boolean; reason: string } {
  return { available: !saveWhy, checked: !saveWhy && ticked, reason: saveWhy }
}
export type MeetingScope = { full: true } | { full: false; email: string; name: string; epics: number[] }
export const hasFullScope = (can: (action: 'pireview.conduct' | 'pireview.post') => boolean) => can('pireview.conduct') || can('pireview.post')
export function inScope(scope: MeetingScope, item: { assignedTo: string; assignedToEmail?: string }, epicId?: number): boolean {
  if (scope.full) return true
  if (epicId != null && scope.epics.includes(epicId)) return true
  const email = scope.email.trim().toLowerCase(), name = scope.name.trim().toLowerCase()
  if (email && item.assignedToEmail) return item.assignedToEmail.trim().toLowerCase() === email
  return Boolean(name && item.assignedTo.trim().toLowerCase() === name)
}
// PIR-181: the kinds a scoped Review shows — the Title, the sections per person (only the people of the Features in
// scope, their dividers counting only those Features) and Features not reviewed (only those in scope). Every overview and
// aggregate slide (Agenda, Summary, the executive slides, Releases per Epic, the Themes …) is for the full scope only.
// PIR-203, PIR-204: and the Learnings and Struggles per person of the Features in scope and the Risks slide (the risks that
// name a Feature in scope or no Feature), so a scoped deck is not left with the Title alone while the sections are hidden.
export const scopedKinds: readonly SlideKind[] = ['title', 'team', 'person-themes', 'not-reviewed', 'risks']
export const scopeText = (scope: MeetingScope) => scope.full ? 'The whole deck.' : `Your slides only: the Features assigned to you${scope.epics.length ? ' and those of the Epics you are the Product Owner of' : ''}; the overview slides are for people with the “PI Review Meeting: conduct” right (by default Scrum Master, Admin, Tool Owner and People Manager) or “PI Review: post the review of a Feature”.`
