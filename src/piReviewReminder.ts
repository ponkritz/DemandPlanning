// PI review reminder (PIR-214…PIR-217): when the PI is about to close, the people who still have Features to review on
// My PI Review are prompted when they open the tool (a pop-up, PIR-214) and reminded on every page (a notice, PIR-215),
// until all their reviews for that PI are written or the PI has ended. Pure: the iterations, the Features, the
// Discussions as read, the date and the setup are passed in. The review status is the one My PI Review shows (PIR-17,
// PIR-49), from the one function both use (reviewStatusOf), so the reminder and the page never disagree.
import { discussionStuck, discussionStuckAfterMs, piFeatures, type Discussion, type ReviewSplit, type ReviewStatusState } from './piReview.ts'
import { comparable, myReviewOf, piParts, reviewCountOf, type ReviewCount, type ReviewPeriod } from './piReviewPost.ts'
import { shownFrom, type PiCutoff } from './piReviewStart.ts'
import { combinedComments, type StoredComment } from './piReviewStore.ts'
import { isMine, piName, type Me } from './myWork.ts'
import { formatDate } from './format.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import type { WorkItemComment } from './azureDevOps.ts'
import type { AzureWorkItem } from './domain'

// ---- the review status (PIR-17, PIR-49; shared with My PI Review) ----
// KB-140: now — a read still running after discussionStuckAfterMs is shown as not read (with Retry on the page).
// DSC-08: stored — the Feature's reviews in the PI review store: the status is filled from them until the Discussion is read.
export type ReviewStatus = { state: ReviewStatusState; comment?: WorkItemComment; split?: ReviewSplit; error?: string; count?: ReviewCount }
export function reviewStatusOf(entry: Discussion | undefined, name: string | undefined, period: ReviewPeriod, setup?: PiFormSetup, now = Date.now(), stored?: StoredComment[]): ReviewStatus {
  if (entry && discussionStuck(entry, now)) return { state: 'error', error: `Azure DevOps did not answer within ${discussionStuckAfterMs / 1000} s.` }
  if (entry?.state === 'error') return { state: 'error', error: entry.error }
  const comments = combinedComments(entry, stored)
  if (!comments) return { state: entry?.state === 'loading' ? 'loading' : 'unread' }
  const newest = [...comments].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  const mine = myReviewOf(newest, name, setup, period.pi) ?? myReviewOf(newest, name, setup)
  if (!mine) return { state: 'none' }
  const count = reviewCountOf({ reviewedPi: mine.split.reviewedPi }, period)
  return { state: count.counts ? 'reviewed' : 'other', ...mine, count }
}

// PIR-216: the Features a person must review for a PI — My PI Review's default list, "Features assigned to me" (PIR-17:
// the PI's Features, not Removed, whose Assigned To is the person, by work email else name). The Features of the Epics
// they are the Product Owner of (PIR-71) are not counted: their review is the assignee's.
export function myReviewFeatures(items: AzureWorkItem[], pi: string, me: Me | undefined): AzureWorkItem[] {
  return me ? piFeatures(items, pi).filter((item) => isMine(item, me)) : []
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
export function inReminderWindow(today: string, end: string, days: number): boolean {
  const left = daysUntil(today, end)
  return Number.isFinite(left) && left >= 0 && left <= days
}

// The PI that is closing — the PIs of the PI picker (the iteration tree and the fetched Features, PIR-02) whose end
// date, read as PIR-25 reads it (the PI-level iteration's finish, else the last finish of its dated Sprints; the same PI
// in several subtrees merged), puts today inside the window; not a PI before "PI Review starts from" (PIR-33). A PI
// without an end date is never one. Soonest end first (then the lower number), so the caller takes the first that holds
// the person's Features.
export type ClosingPi = { pi: string; end: string; daysLeft: number }
export function closingPisOf(options: readonly string[], cutoff: PiCutoff, today: string, days: number): ClosingPi[] {
  const found: (ClosingPi & { parts: number[] })[] = []
  for (const pi of options) {
    const all = piParts(pi)
    if (!all || !shownFrom(pi, cutoff)) continue
    const parts = all.length > 2 ? all.slice(0, 2) : all
    const period = cutoff.periods.get(comparable(parts).join('.'))
    if (!period || !inReminderWindow(today, period.finish, days)) continue
    found.push({ pi, end: period.finish, daysLeft: daysUntil(today, period.finish), parts })
  }
  return found.sort((a, b) => a.end.localeCompare(b.end) || comparable(a.parts).join('.').localeCompare(comparable(b.parts).join('.'), undefined, { numeric: true })).map(({ pi, end, daysLeft }) => ({ pi, end, daysLeft }))
}

// ---- Open My PI Review (PIR-214, PIR-215) ----
// My PI Review's remembered PI and Show (PIR-17, PIR-71), in this browser; the reminder's Open My PI Review sets them to
// the closing PI and "Features assigned to me", so the page lists the Features the reminder counted.
export const myPiReviewPiKey = 'demand-planning-my-pi-review-pi-v1'
export const myPiReviewShowKey = 'demand-planning-my-pi-review-show-v1'
export function rememberReminderPi(pi: string) {
  try { localStorage.setItem(myPiReviewPiKey, pi); localStorage.setItem(myPiReviewShowKey, 'assigned') } catch { /* the page then opens on the current PI */ }
}

// ---- the wording (PIR-214, PIR-215) ----
export const reminderTitle = (pending: number, pi: string) => `${pending === 1 ? '1 Feature' : `${pending} Features`} to review for ${piName(pi)}`
export const reminderWhen = (pi: string, end: string, daysLeft: number) => `${piName(pi)} closes on ${formatDate(end)} — ${daysLeft === 0 ? 'today' : daysLeft === 1 ? 'in 1 day' : `in ${daysLeft} days`}.`
