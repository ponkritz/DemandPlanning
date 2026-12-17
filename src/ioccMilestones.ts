import { matchPatterns, type NamingPattern } from './namingPatterns.ts'
import type { AzureWorkItem } from './domain'
import { ioccRelease, ioccReleaseNotesWords } from './releasePath.ts'
import { approvalDateFrom, approvalMonthOf } from './releaseSource.ts'
import { inDays, type DayRange } from './businessTime.ts'

// IOCC Completed and Supported Releases in a month (QV-36), counted like DP (dpMilestones): each release once.
// A release is Completed when its Release Notes or its Verification Report is signed (Author Approval Date) in the
// month; it is Supported when any of its Release Plan, Release Notes or Verification Report is signed in the month —
// so, as for DP, the Completed Releases are also Supported. The document type is read from the Title: a Release Notes
// only with the words Release Notes in it ("Release-Notes", "ReleaseNotes" too), never a bare "Notes" ("Meeting Notes").
export type IoccDocument = 'release-plan' | 'release-notes' | 'verification-report'
export const ioccDocumentNames: Record<IoccDocument, string> = { 'release-plan': 'Release Plan', 'release-notes': 'Release Notes', 'verification-report': 'Verification Report' }
export const ioccCompleting: IoccDocument[] = ['release-notes', 'verification-report']

export function ioccDocumentOf(title: string | undefined): IoccDocument | undefined {
  const text = (title ?? '').toLowerCase()
  if (/\bverification\b.*\breport\b/.test(text)) return 'verification-report'
  if (ioccReleaseNotesWords.test(text)) return 'release-notes'
  if (/\brelease\s*plan\b/.test(text) || (/\bplan\b/.test(text) && /\brelease\b/.test(text) && !/\b(?:test|verification|validation|risk|qualification)\s*plan\b/.test(text))) return 'release-plan'
  return undefined
}

// The release a document belongs to: the Type of Release (Area Path after IOCC), the Title without its version and
// without the document words (ioccRelease), and the version — so a release's plan, notes and report are one release.
export function ioccReleaseOf(item: Pick<AzureWorkItem, 'areaPath' | 'title'>, patterns: NamingPattern[] = [], area?: string[]) {
  // QV-55: the IOCC naming patterns first (Conformance Verification <name>, Test Tools <name>), else the IOCC rule.
  const matched = patterns.length ? matchPatterns(item.title ?? '', patterns) : undefined
  const found = matched ? { group: matched.group, name: matched.name, release: '' } : ioccRelease(item, area)
  if (!found) return undefined
  return { group: found.group ?? '', name: found.name, release: found.release, key: `${found.group ?? ''}\u0000${found.name}\u0000${found.release}`.toLowerCase() }
}

export interface IoccSigned { item: AzureWorkItem; document: IoccDocument; date: string }
export interface IoccRelease { key: string; group: string; name: string; release: string; documents: IoccSigned[]; date: string }

function unique(entries: IoccSigned[], patterns: NamingPattern[] = [], area?: string[]): IoccRelease[] {
  const byKey = new Map<string, IoccRelease>()
  for (const entry of entries) {
    const release = ioccReleaseOf(entry.item, patterns, area)
    if (!release) continue
    const found = byKey.get(release.key)
    if (found) { found.documents.push(entry); if (entry.date > found.date) found.date = entry.date; continue }
    byKey.set(release.key, { ...release, documents: [entry], date: entry.date })
  }
  return [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key))
}

// area: a custom stream “Like IOCC” (STR-03), see ioccRelease. days (QV-81): only the documents signed on a day of the
// range, each by its own date, before the releases are made unique.
export function ioccMonthCounts(items: AzureWorkItem[], month: string, timeZone?: string, patterns: NamingPattern[] = [], area?: string[], days?: DayRange) {
  const signed: IoccSigned[] = []
  for (const item of items) {
    const document = ioccDocumentOf(item.title)
    const date = item.approvalDate ?? approvalDateFrom(item.fields ?? {})
    if (document && date && approvalMonthOf(date, timeZone) === month && inDays(date, days)) signed.push({ item, document, date })
  }
  signed.sort((a, b) => a.date.localeCompare(b.date) || a.item.id - b.item.id)
  return { completed: unique(signed.filter((entry) => ioccCompleting.includes(entry.document)), patterns, area), supported: unique(signed, patterns, area), documents: signed }
}

// Why a release the Releases table lists in the month is not counted (its "Counted as" column): no document type the
// counting reads, no Author Approval Date (listed by its Changed Date), or none of those documents approved in the month.
// span (QV-84): a PI or Date range on a Release page — approved on a day of it.
export function ioccListedReason(items: readonly Pick<AzureWorkItem, 'title' | 'approvalDate' | 'fields'>[], month: string, timeZone?: string, span?: DayRange) {
  const typed = items.filter((item) => ioccDocumentOf(item.title))
  if (!typed.length) return 'not a Release Plan, Release Notes or Verification Report'
  const dated = typed.filter((item) => item.approvalDate ?? approvalDateFrom(item.fields ?? {}))
  if (!dated.length) return 'no Author Approval Date: listed by its Changed Date'
  if (!dated.some((item) => { const date = item.approvalDate ?? approvalDateFrom(item.fields ?? {}); return span ? inDays(date, span) : approvalMonthOf(date, timeZone) === month })) return `its documents were approved ${span ? 'outside the period' : 'in another month'}`
  return ''
}
