// PI review reminder (PIR-214…PIR-217): when the PI is about to close, the people who still have Features to review on
// My PI Review are prompted when they open the tool (a pop-up, PIR-214) and reminded on every page (a notice, PIR-215),
// until all their reviews for that PI are written or the PI has ended (PIR-219: with a PI Review meeting date, until the
// day before the meeting). Pure: the iterations, the Features, the
// Discussions as read, the date and the setup are passed in. The review status is the one My PI Review shows (PIR-17,
// PIR-49), from the one function both use (reviewStatusOf), so the reminder and the page never disagree.
import { discussionStuck, discussionStuckAfterMs, piFeatures, type Discussion, type ReviewSplit, type ReviewStatusState } from './piReview.ts'
import { comparable, comparePiNumbers, myReviewOf, piParts, piText, reviewCountOf, type ReviewCount, type ReviewPeriod } from './piReviewPost.ts'
import { shownFrom, type PiCutoff } from './piReviewStart.ts'
import { combinedComments, type StoredComment } from './piReviewStore.ts'
import { isMine, piName, type Me } from './myWork.ts'
import { formatDate } from './format.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import { newestShown, type WorkItemComment } from './azureDevOps.ts'
import type { AzureWorkItem } from './domain'
import { pageMemory } from './pageMemory.ts'

// ---- the review status (PIR-17, PIR-49; shared with My PI Review) ----
// KB-140: now — a read still running after discussionStuckAfterMs is shown as not read (with Retry on the page).
// DSC-08: stored — the Feature's reviews in the PI review store: the status is filled from them until the Discussion is read.
export type ReviewStatus = { state: ReviewStatusState; comment?: WorkItemComment; split?: ReviewSplit; error?: string; count?: ReviewCount }
export function reviewStatusOf(entry: Discussion | undefined, person: string | { email?: string; name?: string } | undefined, period: ReviewPeriod, setup?: PiFormSetup, now = Date.now(), stored?: StoredComment[]): ReviewStatus {
  if (entry && discussionStuck(entry, now)) return { state: 'error', error: `Azure DevOps did not answer within ${discussionStuckAfterMs / 1000} s.` }
  if (entry?.state === 'error') return { state: 'error', error: entry.error }
  const comments = combinedComments(entry, stored)
  if (!comments) return { state: entry?.state === 'loading' ? 'loading' : 'unread' }
  const newest = newestShown(comments)
  const mine = myReviewOf(newest, person, setup, period.pi) ?? myReviewOf(newest, person, setup)
  if (!mine) return { state: 'none' }
  const count = reviewCountOf({ reviewedPi: mine.split.reviewedPi }, period)
  return { state: count.counts ? 'reviewed' : 'other', ...mine, count }
}

// PIR-216: the Features a person must review for a PI — My PI Review's default list, "Features assigned to me" (PIR-17:
// the PI's Features, not Removed and not under the absence Epic, whose Assigned To is the person, by work email else name). The Features of the Epics
// they are the Product Owner of (PIR-71) are not counted: their review is the assignee's.
export function myReviewFeatures(items: AzureWorkItem[], pi: string, me: Me | undefined, absenceEpicId: number | undefined): AzureWorkItem[] {
  return me ? piFeatures(items, pi, { absenceEpicId }).filter((item) => isMine(item, me)) : []
}

// PIR-216: the count of the reminder — known only when every Feature's status is known: a Discussion not read yet (or
// being read) leaves it unknown (no reminder yet), a read that failed or did not answer stops the reminder (no wrong
// count); otherwise the Features Not reviewed (none yet, or only a review for another PI).
export type PendingReviews = { known: false; why: 'reading' | 'failed' } | { known: true; pending: number; total: number }
export function pendingReviewsOf(states: readonly ReviewStatusState[]): PendingReviews {
  if (states.some((state) => state === 'error')) return { known: false, why: 'failed' }
  if (states.some((state) => state === 'unread' || state === 'loading')) return { known: false, why: 'reading' }
  return { known: true, pending: states.filter((state) => state === 'none' || state === 'other').length, total: states.length }
}

// ---- the window (PIR-216) ----
// A calendar day (YYYY-MM-DD) of the viewer's own clock (local time, not UTC).
export const localDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
// The days from today to the PI's end date (0 on the end date, negative after it).
export const daysUntil = (today: string, end: string) => dayNumber(end) - dayNumber(today)
// "Within N days": end date − N ≤ today ≤ end date (both days included). N + 1 days before: not yet; after the end: no.
// PIR-219: with a PI Review meeting date (PIR-218) the reminder goes on until the day before the meeting — it starts N days
// before the end date, or N days before the meeting when that comes first, and stops at the end of meeting − 1 (also
// when that is after the end date; on the meeting day and after it: no). Without a meeting date: as before.
export function inReminderWindow(today: string, end: string, days: number, meeting?: string): boolean {
  const left = daysUntil(today, end)
  if (!Number.isFinite(left)) return false
  const toMeeting = meeting ? daysUntil(today, meeting) : NaN
  if (!Number.isFinite(toMeeting)) return left >= 0 && left <= days
  return toMeeting >= 1 && (left <= days || toMeeting <= days)
}

// PIR-218: the meeting date of a PI — the entry of the setup whose PI number is the PI's ("PI 26.4" also for PI 2026.4,
// as PIR-25 compares PIs); undefined when none is set. The key the tool writes for a PI: "PI" and its number.
export const meetingKeyOf = (pi: string) => piText(piName(pi))
export function meetingDateOf(setup: Pick<PiFormSetup, 'meetingDates'> | null | undefined, pi: string): string | undefined {
  const own = piParts(pi)
  if (!own) return undefined
  const found = Object.entries(setup?.meetingDates ?? {}).find(([key]) => { const parts = piParts(key); return parts !== null && comparePiNumbers(parts, own) === 0 })
  return found?.[1]
}

// The PI that is closing — the PIs of the PI picker (the iteration tree and the fetched Features, PIR-02) whose end
// date, read as PIR-25 reads it (the PI-level iteration's finish, else the last finish of its dated Sprints; the same PI
// in several subtrees merged), puts today inside the window; not a PI before "PI Review starts from" (PIR-33). A PI
// without an end date is never one. Soonest end first (then the lower number), so the caller takes the first that holds
// the person's Features.
// PIR-219: meetingOf — the PI's meeting date (PIR-218), which moves the window's stop to the day before the meeting.
export type ClosingPi = { pi: string; end: string; daysLeft: number; meeting?: string; daysToMeeting?: number }
export function closingPisOf(options: readonly string[], cutoff: PiCutoff, today: string, days: number, meetingOf: (pi: string) => string | undefined = () => undefined): ClosingPi[] {
  const found: (ClosingPi & { parts: number[] })[] = []
  for (const pi of options) {
    const all = piParts(pi)
    if (!all || !shownFrom(pi, cutoff)) continue
    const parts = all.length > 2 ? all.slice(0, 2) : all
    const period = cutoff.periods.get(comparable(parts).join('.'))
    const meeting = meetingOf(pi)
    if (!period || !inReminderWindow(today, period.finish, days, meeting)) continue
    found.push({ pi, end: period.finish, daysLeft: daysUntil(today, period.finish), ...(meeting ? { meeting, daysToMeeting: daysUntil(today, meeting) } : {}), parts })
  }
  return found.sort((a, b) => a.end.localeCompare(b.end) || comparable(a.parts).join('.').localeCompare(comparable(b.parts).join('.'), undefined, { numeric: true })).map(({ pi, end, daysLeft, meeting, daysToMeeting }) => ({ pi, end, daysLeft, ...(meeting ? { meeting, daysToMeeting } : {}) }))
}

// ---- Open My PI Review (PIR-214, PIR-215) ----
// My PI Review's remembered PI and Show (PIR-17, PIR-71), in this browser; the reminder's Open My PI Review sets them to
// the closing PI and "Features assigned to me", so the page lists the Features the reminder counted.
export const myPiReviewPiKey = 'demand-planning-my-pi-review-pi-v1'
export const myPiReviewShowKey = 'demand-planning-my-pi-review-show-v1'
export function rememberReminderPi(pi: string) {
  try { pageMemory.setItem(myPiReviewPiKey, pi); pageMemory.setItem(myPiReviewShowKey, 'assigned') } catch { /* the page then opens on the current PI */ }
}

// ---- the wording (PIR-214, PIR-215) ----
export const reminderTitle = (pending: number, pi: string) => `${pending === 1 ? '1 Feature' : `${pending} Features`} to review for ${piName(pi)}`
const inDays = (days: number) => days === 0 ? 'today' : days === 1 ? 'in 1 day' : `in ${days} days`
// PIR-219: after the end date (the reminder going on until the meeting) the PI "closed on" its end date.
export const reminderWhen = (pi: string, end: string, daysLeft: number) => daysLeft < 0 ? `${piName(pi)} closed on ${formatDate(end)}.` : `${piName(pi)} closes on ${formatDate(end)} — ${inDays(daysLeft)}.`
// PIR-219: the second line when the PI has a meeting date (PIR-218).
export const reminderMeeting = (meeting: string, daysToMeeting: number) => `PI Review meeting on ${formatDate(meeting)} — ${inDays(daysToMeeting)}.`
