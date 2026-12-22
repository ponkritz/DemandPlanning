// PIR-234…PIR-238: the confirmation of the Agenda and the groups before the FULL PI Review Meeting is built — the pure
// part (no React, no DOM, no Git): whether a click asks first (the full deck only), what the pop-up shows (the Agenda
// sentence filled as the deck fills it, the groups with their Epics and their Features in the PI by the deck's own rule,
// General / Misc last, the Epics of the PI in no group with "No Epic", the hidden-Agenda notes and the groups' notes),
// why Continue is disabled, and the one pending read of the moved Features per PI and candidate set (PIR-238). Every
// value is plain text: the component writes it as React text, never as HTML.
import { defaultMeetingSettings, fillPlaceholders, groupedBy, groupLabel, groupNotesNote, type MeetingSettings } from './piMeetingSettings.ts'
import { hiddenKindsOf } from './piMeetingSlides.ts'
import { meetingValues, personSectionKey } from './piMeeting.ts'
import { exportStamp } from './printExport.ts'
import type { MeetingScope } from './piMeetingArrange.ts'
import type { AzureWorkItem } from './domain'
import type { MeetingContext, MeetingRow } from './piMeetingPrepare.ts'
import type { AzureConfig } from './azureClient.ts'
import { formatInteger } from './format.ts'

// What the pop-up counts from: the build's own inputs (the PI path, its rows, the context, the connection), the viewer's
// display name ({builtBy}) and the Azure DevOps project ({team} when the settings name none).
export interface ConfirmSource { pi: string; rows: readonly MeetingRow[]; settings: MeetingSettings | undefined; context?: MeetingContext; config: AzureConfig | null; pat: string; readBlocked: string; builtBy: string; team: string
  // PIS-04: the number of Insight slides the Insights panel gives (null: not known) — "Insights: n slides".
  insightSlides?: () => Promise<number | null> }

// PIR-234: the pop-up is shown only before the whole deck — a scoped deck (a Team Member's or Product Owner's own slides,
// My PI Review) is built at the click without it. Fail closed: only an explicit full scope asks.
export const asksFirst = (scope: MeetingScope | undefined) => scope?.full === true

// PIR-235: one row the pop-up counts — a Feature of the PI (moved ones included, PIR-238) and its Epic as the page found it.
export interface ConfirmRow { item: Pick<AzureWorkItem, 'id'> & Partial<Pick<AzureWorkItem, 'assignedTo'>>; epic?: Pick<AzureWorkItem, 'id' | 'title'> }
export interface ConfirmEpic { id?: number; name: string; count: number }
export interface ConfirmGroup { order: number; label: string; epics: string[]; count: number }
export interface ConfirmModel {
  pi: string
  // PIR-236: no groups — the no-Agenda sentence in place of the Agenda, the groups and the Epics in no group.
  noGroups: boolean
  agenda: string
  groups: ConfirmGroup[]
  // PIR-275, PIR-276: included — the tick box; leftOut — with groups and not included, the Features and the people (all their Features in General / Misc) the deck leaves out.
  general: { name: string; epics: string[]; count: number; shown: boolean; included: boolean; leftOut: { features: number; people: number } | null }
  noGroupEpics: ConfirmEpic[]
  // PIR-236: the setup's Slides list hides the Agenda / Features per group (with groups only).
  hiddenAgenda: boolean; hiddenGroups: boolean
  // PIR-280: the Slides list hides Sections per person (the 'team' kind), the only slides with group dividers (with groups only).
  hiddenTeam: boolean
  // PIR-90: the groups of the file left out, as the Groups panel says it ('' when none).
  groupNotes: string
}
export const insightsLineText = (count: number) => `Insights: ${formatInteger(count)} slide${count === 1 ? '' : 's'} (the Insights ticked as slides in PI Review → Summary).`
export const noGroupsText = 'No teams are set up: the meeting has no Agenda slide, no team dividers and no Features per team slide.'
export const noSentence = '(no sentence)'
export const noEpicName = 'No Epic'
export const hiddenAgendaText = 'The Agenda slide is hidden in the Slides list (Edit meeting presentation…).'
export const hiddenGroupsText = 'The Features per team slide is hidden in the Slides list (Edit meeting presentation…).'
export const hiddenTeamText = 'The team dividers are hidden in the Slides list (Edit meeting presentation…).'
// PIR-280: what the tick of the pop-up shows beside it while it differs from the saved value, and the failed save.
export const savedOnContinueText = 'Saved for everyone when you continue'
export const notSavedText = (reason: string) => `Not saved: ${reason}`
export const savingWhy = 'Saving the setting to Git…'
export const notIncludedText = (leftOut: { features: number; people: number }) => `Not included in the meeting: ${leftOut.features} Feature${leftOut.features === 1 ? '' : 's'}, ${leftOut.people} ${leftOut.people === 1 ? 'person' : 'people'}`
export const notIncludedRow = (name: string) => `not included in the meeting (${name} is off)`
export const generalEveryEpic = 'every Epic in no team'
export const featuresIn = (pi: string) => `Features in ${pi}`
export const notOnAgenda = (pi: string) => `no Features in ${pi}: not on the Agenda`
export const everyFeatureGrouped = (pi: string) => `None: every Feature of ${pi} is in a team.`
export const readingText = (pi: string, done: number, total: number) => `Reading the moved Features of ${pi}… ${done} of ${total}`
export const readingWhy = (pi: string) => `The moved Features of ${pi} are still being read.`

// PIR-235: the Epic as the pop-up names it — "Title (#id)" when fetched, else "Epic #id" (as the Groups editor names it).
export const epicNameOf = (titles: ReadonlyMap<number, string>) => (id: number) => titles.get(id) ? `${titles.get(id)} (#${id})` : `Epic #${id}`

export interface ConfirmInput {
  // The PI as the meeting writes it ("PI 26.4").
  pi: string
  settings: MeetingSettings | undefined
  // The rows the build starts from, with the moved Features added (withMoved, PIR-238).
  rows: readonly ConfirmRow[]
  epicTitle: (id: number) => string
  // PIR-58: {date} {time} of the click, {builtBy} the viewer's display name, {team} the settings' Team name else the project.
  at: Date; builtBy: string; team: string
}
export function meetingConfirmModel({ pi, settings: given, rows, epicTitle, at, builtBy, team }: ConfirmInput): ConfirmModel {
  const settings = given ?? defaultMeetingSettings(), groups = settings.teams
  const general = settings.general ?? defaultMeetingSettings().general
  const values = meetingValues({ pi, builtAt: exportStamp(at), builtBy, settings, ...(team ? { team } : {}) })
  const hidden = hiddenKindsOf(settings), noGroups = !groups.length
  const split = groupedBy(groups, rows, (row) => row.epic?.id)
  // PIR-235 (3): the Epics of the rows in General / Misc that are not ticked for it, by the Features counted, then "No Epic".
  const ticked = new Set(general.epics), loose = new Map<string, ConfirmEpic>()
  for (const row of split.rest) {
    if (row.epic && ticked.has(row.epic.id)) continue
    const key = row.epic ? `#${row.epic.id}` : '', entry = loose.get(key) ?? (row.epic ? { id: row.epic.id, name: row.epic.title ? `${row.epic.title} (#${row.epic.id})` : epicTitle(row.epic.id), count: 0 } : { name: noEpicName, count: 0 })
    entry.count += 1
    loose.set(key, entry)
  }
  const noGroupEpics = [...loose.values()].sort((a, b) => (a.id === undefined ? 1 : 0) - (b.id === undefined ? 1 : 0) || (a.id ?? 0) - (b.id ?? 0))
  // PIR-276: the people of the Features left out whose Features are all left out (they get no section).
  const included = general.include === true
  const keptPeople = new Set(groups.length ? groups.flatMap((_, index) => split.groups[index]).map((row) => personSectionKey(row.item.assignedTo)) : [])
  const leftOut = !noGroups && !included ? { features: split.rest.length, people: new Set(split.rest.map((row) => personSectionKey(row.item.assignedTo)).filter((key) => !keptPeople.has(key))).size } : null
  return {
    pi, noGroups,
    agenda: fillPlaceholders(settings.agenda, values) || noSentence,
    groups: groups.map((group, index) => ({ order: index + 1, label: groupLabel(group), epics: group.epics.map(epicTitle), count: split.groups[index].length })),
    general: { name: general.name, epics: [...general.epics.map(epicTitle), generalEveryEpic], count: split.rest.length, shown: included && split.rest.length > 0, included, leftOut },
    noGroupEpics,
    hiddenAgenda: !noGroups && hidden.includes('agenda'), hiddenGroups: !noGroups && hidden.includes('groups'), hiddenTeam: !noGroups && hidden.includes('team') && hidden.includes('group-flow'),
    groupNotes: settings.teamNotes?.length ? groupNotesNote(settings.teamNotes) : '',
  }
}

// PIR-237, PIR-238: why Continue is disabled ('' when it is not) — the moved Features still being read, else the reason
// the clicked button has now (e.g. a build started meanwhile).
export const continueWhy = ({ pi, reading, actionWhy }: { pi: string; reading: boolean; actionWhy: string }) => reading ? readingWhy(pi) : actionWhy

// PIR-280: Continue saves the pending tick first and only a successful save lets the clicked build run. `save` is the
// editor's own save (saveGroupDividerCounts: false when there was nothing to write). Unchanged: nothing is written.
export type TickSave = { proceed: true; saved: boolean } | { proceed: false; reason: string }
export async function saveTickFirst(changed: boolean, save: () => Promise<boolean>): Promise<TickSave> {
  if (!changed) return { proceed: true, saved: false }
  try { return { proceed: true, saved: await save() } } catch (failure) { return { proceed: false, reason: failure instanceof Error ? failure.message : String(failure) } }
}

// ---- PIR-238: one pending read per PI and candidate set ----
// Cancel only stops listening: a read already started goes on (its results land in the history kept in memory). A new
// click on the same PI with the same candidates joins that read instead of requesting the same Features again.
export type ReadProgress = (done: number, total: number) => void
interface Pending<T> { promise: Promise<T>; progress: [number, number]; listeners: Set<ReadProgress> }
const pendingReads = new Map<string, Pending<unknown>>()
export const movedReadKey = (pi: string, candidates: readonly Pick<AzureWorkItem, 'id' | 'changedDate'>[]) => `${pi.toLowerCase()}|${candidates.map((item) => `${item.id}@${item.changedDate ?? ''}`).join(',')}`
export function sharedRead<T>(key: string, run: (onProgress: ReadProgress) => Promise<T>, onProgress?: ReadProgress): { promise: Promise<T>; stop: () => void } {
  let entry = pendingReads.get(key) as Pending<T> | undefined
  if (!entry) {
    const fresh: Pending<T> = { promise: Promise.resolve() as Promise<T>, progress: [0, 0], listeners: new Set() }
    fresh.promise = run((done, total) => { fresh.progress = [done, total]; for (const listen of fresh.listeners) listen(done, total) }).finally(() => { if (pendingReads.get(key) === fresh) pendingReads.delete(key) })
    pendingReads.set(key, fresh)
    entry = fresh
  }
  const listening = entry
  if (onProgress) { listening.listeners.add(onProgress); if (listening.progress[1]) onProgress(...listening.progress) }
  return { promise: listening.promise, stop: () => { if (onProgress) listening.listeners.delete(onProgress) } }
}
export const pendingReadCount = () => pendingReads.size
