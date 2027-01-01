// PI Review: the Scrum Master's review completion pop-up (PIR-230…PIR-233). On the last 3 working days before a PI's
// PI Review meeting (PIR-218), a Scrum Master who may open PI Review sees, on the first opening of the tool that day, the
// review completion of that PI ("{r} of {f} Features reviewed ({P}%).") and who has not reviewed yet. Pure: the roles,
// the PIs, the setup, the day, the Features, the Discussions as read and the stored reviews are passed in. The figures
// are those of PI Review → Summary (piReviewSummaryOf, PIR-223), so the pop-up and the Summary never disagree; the window
// reuses the reminder's local calendar day and meeting date (localDay, daysUntil, meetingDateOf, piReviewReminder.ts).
// Kept free of React so every rule is tested on its own (tests/pi-review-completion.test.mjs).
import { daysUntil, meetingDateOf, reminderMeeting, reviewStatusOf } from './piReviewReminder.ts'
import { piReviewSummaryOf, type SummaryInput } from './piReviewSummary.ts'
import { comparable, piParts, reviewPeriodOf } from './piReviewPost.ts'
import { piName } from './myWork.ts'
import { piCutoff, reviewStartOf, shownFrom } from './piReviewStart.ts'
import type { Discussion } from './piReview.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import type { StoredComment } from './piReviewStore.ts'
import type { AzureWorkItem } from './domain'

// ---- who (PIR-230) ----
// The Scrum Master, Admin or Tool Owner role (changed 14 Dec 2026 by the product owner: Admin and Tool Owner too) among the roles the access policy gives the person (listed by work email, else the default role;
// no roles file loaded: no role, CON-101) AND the right to open PI Review (its menu area, Insights), so the pop-up never
// names people the person could not see on PI Review → Summary; never in View as, with the sample, or without the Time
// Writing connection and its PAT.
export const completionRoles: readonly string[] = ['Scrum Master', 'Admin', 'Tool Owner']
export interface CompletionAudience { roles: readonly string[]; seesPiReview: boolean; viewingAs?: boolean; isSample?: boolean; connected: boolean }
export const completionAudience = ({ roles, seesPiReview, viewingAs = false, isSample = false, connected }: CompletionAudience) =>
  roles.some((role) => completionRoles.includes(role)) && seesPiReview && !viewingAs && !isSample && connected

// ---- when (PIR-230) ----
// The working days: Monday to Friday of the person's local calendar (regional holidays are not taken off, LIM-558).
export const completionWorkingDays = 3
const dayMs = 86_400_000
const dayOf = (day: string) => Date.parse(`${day}T00:00:00Z`)
const dayText = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export const isWorkingDay = (day: string) => { const ms = dayOf(day); if (!Number.isFinite(ms)) return false; const weekday = new Date(ms).getUTCDay(); return weekday >= 1 && weekday <= 5 }
// The last N working days before the meeting, oldest first — the meeting day itself does not count (meeting on Tuesday
// 15 Dec 2026: Thursday 10, Friday 11 and Monday 14 Dec). [] without a valid meeting date.
export function completionDaysOf(meeting: string | undefined, days = completionWorkingDays): string[] {
  const ms = meeting && /^\d{4}-\d{2}-\d{2}$/.test(meeting) ? dayOf(meeting) : NaN
  if (!Number.isFinite(ms)) return []
  const found: string[] = []
  for (let at = ms - dayMs; found.length < days; at -= dayMs) { const day = dayText(at); if (isWorkingDay(day)) found.unshift(day) }
  return found
}
// Today (a local calendar day, YYYY-MM-DD) is one of those days: never on the meeting day or after it, never on a weekend.
export const inCompletionWindow = (today: string, meeting: string | undefined) => completionDaysOf(meeting).includes(today)

// ---- the rules as PI Review setup states them (PIR-252) ----
// The read-only panel "Completion reminder — Scrum Master, Admin, Tool Owner" on PI Review → Setup → Dates and
// reminders: its rows are built from the values above (the roles, the working days), so the panel cannot drift.
const andList = (items: readonly string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
export const completionRuleRows = (): [string, string][] => [
  ['Who', `The ${andList(completionRoles)} who may open PI Review — not in View as, with the synthetic sample, or without the Azure DevOps connection and its PAT.`],
  ['When', `The last ${completionWorkingDays} working days before the PI Review meeting (Monday to Friday; the meeting day not counted; holidays not taken off) — only for a PI with a meeting date that PI Review offers (not before the PI Review start date).`],
  ['How often', 'Once a day per person and PI on this computer, and once only at 100% (every Feature reviewed).'],
  ['One at a time', 'Never together with the Team reminder or the move pop-up.'],
]

// Which PI: of the PIs (the PI picker's, PIR-02) the one whose meeting date (found by its number, PIR-218) puts today in
// the window; with two, the sooner meeting.
// Changed 13 Dec 2026 (product owner): only a PI that PI Review offers — a PI before "PI Review starts from" (PIR-33,
// the setup's reviewStart, else the default) is never picked, even with its meeting date in the window. The app has only
// the PIs of the fetched items here (no second read of the iteration tree on app start), so the PI is judged as PI Review
// judges it when no PI has dates: by its number against the start date's place in its year (piCutoff without
// iterations; a name without a PI number is kept). LIM-563.
export type CompletionPi = { pi: string; meeting: string; daysToMeeting: number }
export function completionPiOf(options: readonly string[], setup: (Pick<PiFormSetup, 'meetingDates'> & Partial<Pick<PiFormSetup, 'reviewStart'>>) | null | undefined, today: string): CompletionPi | undefined {
  const cutoff = piCutoff(reviewStartOf(setup), null, options)
  return options.flatMap((pi) => { const meeting = meetingDateOf(setup, pi); return meeting && shownFrom(pi, cutoff) && inCompletionWindow(today, meeting) ? [{ pi, meeting, daysToMeeting: daysUntil(today, meeting) }] : [] })
    .sort((a, b) => a.meeting.localeCompare(b.meeting))[0]
}

// ---- how often (PIR-230) ----
// Once a day per person and PI on this computer: this browser's local storage keeps, per work email (else name) and PI,
// the last day the pop-up opened — no names of others, no figures. The PI by its number (PI 26.4 = PI 2026.4). At most the latest 20 entries are kept.
export const completionShownKey = 'demand-planning-pir-completion-shown-v1'
export const completionShownKeep = 20
export type ShownDays = Record<string, string>
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
export const shownEntryOf = (person: string, pi: string) => { const who = person.trim().toLowerCase(); const parts = piParts(pi); const which = parts ? `PI ${comparable(parts).join('.')}` : piName(pi); return who && which ? `${who}|${which}` : '' }
// A stored value that is not the expected object (bad JSON, a list, a day that is not a day) is ignored.
export function parseShownDays(text: string | null | undefined): ShownDays {
  if (!text) return {}
  try {
    const value: unknown = JSON.parse(text)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter((entry): entry is [string, string] => entry[0].length <= 400 && isDay(entry[1])))
  } catch { return {} }
}
export const shownOn = (days: ShownDays, person: string, pi: string, today: string) => { const key = shownEntryOf(person, pi); return Boolean(key) && days[key] === today }
export function withShownDay(days: ShownDays, person: string, pi: string, today: string, keep = completionShownKeep): ShownDays {
  const key = shownEntryOf(person, pi)
  if (!key) return days
  const next = { ...days, [key]: today }
  return Object.fromEntries(Object.entries(next).sort((a, b) => b[1].localeCompare(a[1]) || a[0].localeCompare(b[0])).slice(0, keep))
}
type DayStorage = Pick<Storage, 'getItem' | 'setItem'>
const storageOf = (): DayStorage | null => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
export function readShownDays(storage: DayStorage | null = storageOf()): ShownDays {
  try { return parseShownDays(storage?.getItem(completionShownKey)) } catch { return {} }
}
// Kept as soon as the pop-up opens (whichever way it is closed); false when the browser refused it.
export function rememberShownDay(person: string, pi: string, today: string, storage: DayStorage | null = storageOf()): boolean {
  try { if (!storage) return false; storage.setItem(completionShownKey, JSON.stringify(withShownDay(readShownDays(storage), person, pi, today))); return true } catch { return false }
}

// ---- at 100%, once (PIR-230, changed 13 Dec 2026 by the product owner) ----
// When every Feature of the PI is reviewed the pop-up shows once per person and PI ("Every Feature of {PI} has its
// review.") and then not again on a later window day: a separate "done shown" mark per work email (else name) and PI,
// next to the daily key — the same rules (only the day it showed, no names, no figures; bad values ignored; at most the
// latest 20 entries). Below 100% it shows once a day as before. When it shows below 100% (the PI dropped, e.g. a
// review deleted and taken out by the weekly check) the mark is cleared, so a later return to 100% shows once more.
// "Every Feature reviewed" is no Pending Feature (not a share rounded to 100%).
export const completionDoneKey = 'demand-planning-pir-completion-done-v1'
export type DoneMarks = ShownDays
export const parseDoneMarks = parseShownDays
export const doneShown = (marks: DoneMarks, person: string, pi: string) => { const key = shownEntryOf(person, pi); return Boolean(key) && isDay(marks[key]) }
export const withDoneMark = withShownDay
export function withoutDoneMark(marks: DoneMarks, person: string, pi: string): DoneMarks {
  const key = shownEntryOf(person, pi)
  if (!key || !(key in marks)) return marks
  return Object.fromEntries(Object.entries(marks).filter((entry) => entry[0] !== key))
}
export const everyFeatureReviewed = (completion: Completion | null | undefined) => Boolean(completion?.known && completion.pending === 0)
// Whether the pop-up is due by its figures: known, and not 100% already shown to this person for this PI.
export const completionDue = (completion: Completion | null | undefined, marks: DoneMarks, person: string, pi: string) =>
  Boolean(completion?.known) && !(everyFeatureReviewed(completion) && doneShown(marks, person, pi))
export function readDoneMarks(storage: DayStorage | null = storageOf()): DoneMarks {
  try { return parseDoneMarks(storage?.getItem(completionDoneKey)) } catch { return {} }
}
// Kept as soon as the pop-up opens: at 100% the mark (the day), below 100% the mark removed; false when the browser
// refused it.
export function rememberDone(person: string, pi: string, today: string, allReviewed: boolean, storage: DayStorage | null = storageOf()): boolean {
  try {
    if (!storage) return false
    const marks = readDoneMarks(storage)
    const next = allReviewed ? withDoneMark(marks, person, pi, today) : withoutDoneMark(marks, person, pi)
    if (next !== marks) storage.setItem(completionDoneKey, JSON.stringify(next))
    return true
  } catch { return false }
}

// ---- the reads (PIR-232) ----
// The Features whose status the PI review store does not give (storedOf undefined) and whose Discussion is not read in
// this page load: only these are read from Azure DevOps.
export function uncoveredFeatures(features: readonly AzureWorkItem[], storedOf: (item: AzureWorkItem) => StoredComment[] | undefined, entryOf: (item: AzureWorkItem) => Discussion | undefined): AzureWorkItem[] {
  return features.filter((item) => storedOf(item) === undefined && entryOf(item)?.state !== 'done')
}

// ---- the figures (PIR-231, PIR-232) ----
export type CompletionPerson = { person: string; pending: number; unassigned: boolean }
export type Completion =
  | { known: false; why: 'empty' | 'reading' | 'failed' }
  | { known: true; features: number; reviewed: number; pending: number; percent: number; people: CompletionPerson[] }
// The figures of PI Review → Summary for the same Features (piReviewSummaryOf): known only when every Feature's status
// is known — nothing while a read runs, after a failed read or one that did not answer (KB-140), or without Features.
// Not reviewed yet: each Assigned To with Pending Features, most first, then by name; Unassigned last.
export function completionOf(input: SummaryInput): Completion {
  if (!input.features.length) return { known: false, why: 'empty' }
  const { rows, totals } = piReviewSummaryOf(input)
  if (totals.notRead > 0 || totals.percent == null) {
    const period = reviewPeriodOf(input.pi), now = input.now ?? Date.now()
    const failed = input.features.some((item) => reviewStatusOf(input.entryOf(item), { email: item.assignedToEmail, name: item.assignedTo }, period, input.setup, now, input.storedOf?.(item)).state === 'error')
    return { known: false, why: failed ? 'failed' : 'reading' }
  }
  const people = rows.filter((row) => row.pending > 0).map((row) => ({ person: row.person, pending: row.pending, unassigned: row.key === '' }))
    .sort((a, b) => Number(a.unassigned) - Number(b.unassigned) || b.pending - a.pending || a.person.localeCompare(b.person))
  return { known: true, features: totals.features, reviewed: totals.reviewed, pending: totals.pending, percent: totals.percent, people }
}

// ---- the wording (PIR-231) ----
const features = (count: number) => count === 1 ? '1 Feature' : `${count} Features`
export const completionTitle = (pi: string, percent: number) => `Review completion for ${piName(pi)}: ${percent}%`
export const completionLine = (reviewed: number, total: number, percent: number) => `${reviewed} of ${features(total)} reviewed (${percent}%).`
export const completionPersonLine = (person: CompletionPerson) => `${person.person} — ${features(person.pending)}`
export const completionAllReviewed = (pi: string) => `Every Feature of ${piName(pi)} has its review.`
// PIR-219's wording: "PI Review meeting on {date} — in {D} days." ("in 1 day").
export const completionMeeting = reminderMeeting
export const notReviewedHeading = 'Not reviewed yet'

// ---- the start slot (PIR-233) ----
// The holder id of the completion pop-up in the start slot shared with the reminder ('reminder', PIR-214) and the move
// pop-up ('move', PIR-221) — piReviewMove.ts takeStartSlot / freeStartSlot.
export const completionSlotId = 'completion'
