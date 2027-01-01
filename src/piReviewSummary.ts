// PI Review → Summary (PIR-223…PIR-226): the review completion of a PI, one row per person. Pure: the PI's Features (as
// the PI Review page lists them, PIR-03), the Discussions as read and the PI review store's stored reviews are passed in.
// The status of each Feature is the one shared rule (reviewStatusOf, PIR-17, PIR-49, PIR-216): the review written by the
// Feature's Assigned To, headed "Feature Review for <the PI>" — so the Summary, My PI Review and the PI review reminder
// never disagree. Nothing is guessed: a Feature whose Discussion is not read yet (and not in the store) is counted as
// Not read, and a share that depends on it is not given. Kept free of React so that every rule is tested on its own
// (tests/pi-review-summary.test.mjs).
import { daysUntil, reviewStatusOf } from './piReviewReminder.ts'
import { reviewPeriodOf } from './piReviewPost.ts'
import { shownDateOf } from './azureDevOps.ts'
import { inSpan, type PiSpan } from './piSpan.ts'
import { closedOn } from './closedOn.ts'
import { isFinishedState } from './workStates.ts'
import type { Discussion, ReviewStatusState } from './piReview.ts'
import type { PiFormSetup } from './piReviewSetup.ts'
import type { StoredComment } from './piReviewStore.ts'
import type { AzureWorkItem } from './domain'

// PIR-223: the classes — the reminder's (PIR-216, pendingReviewsOf): Reviewed; Pending = Not reviewed (no review yet, or
// only a review for another PI); Not read = the status is not known yet (not read, being read, or the read failed).
// The tool has no "review not required" class: every Feature of the PI is to be reviewed by its Assigned To.
export type SummaryClass = 'reviewed' | 'pending' | 'notRead'
export const summaryClassOf = (state: ReviewStatusState): SummaryClass => state === 'reviewed' ? 'reviewed' : state === 'none' || state === 'other' ? 'pending' : 'notRead'

// The label of the Features nobody is assigned to (as PI Review's Assigned to filter, PIR-16).
export const unassignedLabel = 'Unassigned'

export interface SummaryRow {
  // key: the person's name in lower case ('' for nobody); person: the Assigned To display name as Azure DevOps gives it.
  key: string; person: string
  features: number; reviewed: number; pending: number; notRead: number
  // Whole per cent of the Features reviewed; null while a Feature's status is not known (Not read) or without Features.
  percent: number | null
  // The Features whose counted review answers Move to next PI with Yes (PIR-220's rule: not Partly or No).
  moves: number
  // The newest counted review (its shown date: when it was last updated, else written, PIR-38); '' without one.
  lastReview: string
  // PIS-19: the Features (work item type Feature) of the row whose Closed Date falls in the PI's start and finish dates
  // (UTC days, both included); closed: their count, null while the PI's dates are not known (nothing is guessed).
  closed: number | null; closedItems: AzureWorkItem[]
}
export interface SummaryTotals { features: number; reviewed: number; pending: number; notRead: number; percent: number | null; people: number; peoplePending: number }
export interface PiReviewSummary { rows: SummaryRow[]; totals: SummaryTotals }

export const percentOf = (reviewed: number, features: number, notRead: number): number | null => features > 0 && notRead === 0 ? Math.round(reviewed / features * 100) : null

export interface ClassContext {
  pi: string; setup?: PiFormSetup; now?: number
  entryOf: (item: AzureWorkItem) => Discussion | undefined
  storedOf?: (item: AzureWorkItem) => StoredComment[] | undefined
}
// span: the PI's dates (piSpanOf); without it the Features closed in the PI are not worked out.
export interface SummaryInput extends ClassContext { features: readonly AzureWorkItem[]; span?: Pick<PiSpan, 'start' | 'end'> }
// PIS-19: a Feature closed in the PI — a Feature (not a User Story) whose Closed Date (with its fallbacks, closedDateFrom)
// is a day from the PI's start to its finish. Counted for its Assigned To, the owner of the Feature (not Closed By).
export const closedInPi = (item: AzureWorkItem, span: Pick<PiSpan, 'start' | 'end'>) => item.workItemType.trim().toLowerCase() === 'feature' && isFinishedState(item.state) && inSpan(span, closedOn(item))

// PIR-223, PIR-249: the one rule for a single Feature — its Assigned To's review for the PI (reviewStatusOf), used by the
// Summary's rows and by the Features tab's Review filter, so a Feature counts the same on both.
const featureStatusOf = (item: AzureWorkItem, { pi, setup, now = Date.now(), entryOf, storedOf }: ClassContext) =>
  reviewStatusOf(entryOf(item), { email: item.assignedToEmail, name: item.assignedTo }, reviewPeriodOf(pi), setup, now, storedOf?.(item))
export const featureClassOf = (item: AzureWorkItem, context: ClassContext): SummaryClass => summaryClassOf(featureStatusOf(item, context).state)

// PIR-223, PIR-224: one row per person (Assigned To, the name's letter case and spaces ignored), sorted by name, the
// Unassigned row last; the totals over every Feature. people / peoplePending count named people only (not Unassigned).
export function piReviewSummaryOf({ features, now = Date.now(), span, ...rest }: SummaryInput): PiReviewSummary {
  const context: ClassContext = { ...rest, now }
  const byPerson = new Map<string, SummaryRow>()
  for (const item of features) {
    const person = item.assignedTo.trim(), key = person.toLowerCase()
    const row = byPerson.get(key) ?? { key, person: person || unassignedLabel, features: 0, reviewed: 0, pending: 0, notRead: 0, percent: null, moves: 0, lastReview: '', closed: span ? 0 : null, closedItems: [] }
    byPerson.set(key, row)
    if (span && closedInPi(item, span)) { row.closed! += 1; row.closedItems.push(item) }
    const status = featureStatusOf(item, context)
    row.features += 1
    const kind = summaryClassOf(status.state)
    row[kind] += 1
    if (kind === 'reviewed' && status.comment) {
      if (status.split?.moveValue === 'Yes') row.moves += 1
      const date = shownDateOf(status.comment)
      if (date > row.lastReview) row.lastReview = date
    }
  }
  const rows = [...byPerson.values()].map((row) => ({ ...row, percent: percentOf(row.reviewed, row.features, row.notRead) }))
    .sort((a, b) => (a.key === '' ? 1 : 0) - (b.key === '' ? 1 : 0) || a.person.localeCompare(b.person))
  return { rows, totals: summaryTotalsOf(rows) }
}

// PIR-224, PIR-250: the totals of the rows given (the whole PI, or the rows a Summary filter shows). people /
// peoplePending count named people only (not Unassigned).
export function summaryTotalsOf(rows: readonly SummaryRow[]): SummaryTotals {
  const sum = (pick: (row: SummaryRow) => number) => rows.reduce((total, row) => total + pick(row), 0)
  const named = rows.filter((row) => row.key !== '')
  const totals: SummaryTotals = { features: sum((row) => row.features), reviewed: sum((row) => row.reviewed), pending: sum((row) => row.pending), notRead: sum((row) => row.notRead), percent: null, people: named.length, peoplePending: named.filter((row) => row.pending > 0).length }
  totals.percent = percentOf(totals.reviewed, totals.features, totals.notRead)
  return totals
}

// PIR-250: the Summary's filters — Person (row keys, '' = Unassigned) and Review: Reviewed = every Feature reviewed
// (100 %), Not reviewed = at least one Feature Pending or Not read. Nothing chosen = All.
export type SummaryReview = 'reviewed' | 'notReviewed'
export const summaryReviewOf = (row: SummaryRow): SummaryReview => row.features > 0 && row.reviewed === row.features ? 'reviewed' : 'notReviewed'
export function filterSummaryRows(rows: readonly SummaryRow[], { people, review }: { people: readonly string[]; review: readonly SummaryReview[] }): SummaryRow[] {
  return rows.filter((row) => (!people.length || people.includes(row.key)) && (!review.length || review.includes(summaryReviewOf(row))))
}

// PIR-224: the days from today (a local calendar day, YYYY-MM-DD) to the PI Review meeting (PIR-218): 0 on the day,
// negative after it; null without a meeting date.
export function daysToMeeting(today: string, meeting: string | undefined): number | null {
  if (!meeting) return null
  const days = daysUntil(today, meeting)
  return Number.isFinite(days) ? days : null
}
export const meetingText = (days: number | null) => days == null ? 'Not set' : days === 0 ? 'Today' : days > 0 ? String(days) : 'Held'
