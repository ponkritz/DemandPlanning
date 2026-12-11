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
}
export interface SummaryTotals { features: number; reviewed: number; pending: number; notRead: number; percent: number | null; people: number; peoplePending: number }
export interface PiReviewSummary { rows: SummaryRow[]; totals: SummaryTotals }

export const percentOf = (reviewed: number, features: number, notRead: number): number | null => features > 0 && notRead === 0 ? Math.round(reviewed / features * 100) : null

export interface SummaryInput {
  features: readonly AzureWorkItem[]; pi: string; setup?: PiFormSetup; now?: number
  entryOf: (item: AzureWorkItem) => Discussion | undefined
  storedOf?: (item: AzureWorkItem) => StoredComment[] | undefined
}

// PIR-223, PIR-224: one row per person (Assigned To, the name's letter case and spaces ignored), sorted by name, the
// Unassigned row last; the totals over every Feature. people / peoplePending count named people only (not Unassigned).
export function piReviewSummaryOf({ features, pi, setup, now = Date.now(), entryOf, storedOf }: SummaryInput): PiReviewSummary {
  const period = reviewPeriodOf(pi)
  const byPerson = new Map<string, SummaryRow>()
  for (const item of features) {
    const person = item.assignedTo.trim(), key = person.toLowerCase()
    const row = byPerson.get(key) ?? { key, person: person || unassignedLabel, features: 0, reviewed: 0, pending: 0, notRead: 0, percent: null, moves: 0, lastReview: '' }
    byPerson.set(key, row)
    const status = reviewStatusOf(entryOf(item), person || undefined, period, setup, now, storedOf?.(item))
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
  const sum = (pick: (row: SummaryRow) => number) => rows.reduce((total, row) => total + pick(row), 0)
  const named = rows.filter((row) => row.key !== '')
  const totals: SummaryTotals = { features: sum((row) => row.features), reviewed: sum((row) => row.reviewed), pending: sum((row) => row.pending), notRead: sum((row) => row.notRead), percent: null, people: named.length, peoplePending: named.filter((row) => row.pending > 0).length }
  totals.percent = percentOf(totals.reviewed, totals.features, totals.notRead)
  return { rows, totals }
}

// PIR-224: the days from today (a local calendar day, YYYY-MM-DD) to the PI Review meeting (PIR-218): 0 on the day,
// negative after it; null without a meeting date.
export function daysToMeeting(today: string, meeting: string | undefined): number | null {
  if (!meeting) return null
  const days = daysUntil(today, meeting)
  return Number.isFinite(days) ? days : null
}
export const meetingText = (days: number | null) => days == null ? 'Not set' : days === 0 ? 'Today' : days > 0 ? String(days) : 'Held'
