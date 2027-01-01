import type { AzureWorkItem } from './domain'
import { timeWritingStoryIds } from './azureInsights.ts'
import { piMonths, type PiSpan } from './piSpan.ts'
import type { Me } from './myWork.ts'
import { isMeValue } from './myDashboard.ts'
import { formatCell } from './queryView.ts'
import { isFinishedState } from './workStates.ts'
import { rangeProblem } from './pulseRange.ts'

// MYD-65…MYD-69: Completed work on a tab of the person's own on My dashboard — the Features and User Stories assigned to
// the person that were closed in a year, a PI or a date range, as a hierarchy with their descriptions and a summary.
// Kept free of React (tests/completed-work.test.mjs).

// ---- the tab's choice, kept with the person's views apart from the tab's blocks, so an older app version leaves it ----
export type WorkPeriodKind = 'year' | 'pi' | 'range'
export interface WorkPeriod { kind: WorkPeriodKind; year: number; pi: string; from: string; to: string }
export const myTabWorkKey = (id: string) => `my-dashboard-work:${id}`
export const newWorkPeriod = (year: number): WorkPeriod => ({ kind: 'year', year, pi: '', from: `${year}-01-01`, to: `${year}-12-31` })
// Read back strictly; null — the tab shows no Completed work.
export function parseWorkPeriod(value: unknown, year: number): WorkPeriod | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Record<string, unknown>, out = newWorkPeriod(year)
  if (raw.kind === 'pi' || raw.kind === 'range') out.kind = raw.kind
  if (Number.isInteger(raw.year) && (raw.year as number) >= 2000 && (raw.year as number) <= 2100) out.year = raw.year as number
  if (typeof raw.pi === 'string') out.pi = raw.pi.slice(0, 300)
  if (typeof raw.from === 'string' && typeof raw.to === 'string' && !rangeProblem(raw.from, raw.to)) { out.from = raw.from; out.to = raw.to }
  return out
}
// The days counted (both included); null while a PI has no known dates.
export function workDays(period: WorkPeriod, span?: Pick<PiSpan, 'start' | 'end'>): { from: string; to: string } | null {
  if (period.kind === 'year') return { from: `${period.year}-01-01`, to: `${period.year}-12-31` }
  if (period.kind === 'range') return { from: period.from, to: period.to }
  return span ? { from: span.start.slice(0, 10), to: span.end.slice(0, 10) } : null
}
// The months the tab's own blocks count: the year's, the PI's (as everywhere, QV-81), else every month the range touches.
export function workMonths(period: WorkPeriod, span?: Pick<PiSpan, 'start' | 'end'>): string[] {
  if (period.kind === 'pi') return span ? piMonths(span) : []
  const days = workDays(period)!, out: string[] = []
  for (let at = days.from.slice(0, 7); at <= days.to.slice(0, 7) && out.length < 240;) { out.push(at); const [year, month] = at.split('-').map(Number); at = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}` }
  return out
}

// ---- the rows ----
export interface WorkRow {
  item: AzureWorkItem
  level: 0 | 1
  counted: boolean // yours and closed in the period; a row that is not counted is there for its context
  epic: string
  feature: AzureWorkItem | null
  description: string
  children: WorkRow[]
}
export interface CompletedWork { rows: WorkRow[]; features: number; stories: number; epics: { epic: string; features: number; stories: number }[] }
export const noEpic = '(no Epic)'

// A Feature of yours closed in the period is listed with all its User Stories; a User Story of yours closed in the period
// under another Feature is listed under that Feature, which is then not counted. A User Story without a Feature stands
// alone. Time Writing User Stories, Removed and Cut items are left out. ownOnly (a role that sees its own items, not the
// team's backlogs, MYD-16): no other person's User Story, and another person's Feature by its title only.
export function completedWork(items: AzureWorkItem[], me: Me, names: readonly string[], days: { from: string; to: string }, ownOnly = false): CompletedWork {
  const live = items.filter((item) => item.id > 0 && !['removed', 'cut'].includes(item.state.trim().toLowerCase()))
  // Two connections may hold the same ID: a parent is looked up in the item's own organization.
  const keyOf = (item: Pick<AzureWorkItem, 'organization'>, id: number) => `${item.organization.toLowerCase()}/${id}`
  const byId = new Map(live.map((item) => [keyOf(item, item.id), item]))
  const parentOf = (item: AzureWorkItem) => item.parentId == null ? undefined : byId.get(keyOf(item, item.parentId))
  const above = (item: AzureWorkItem, type: string) => { const seen = new Set([item.id]); let at = parentOf(item); while (at && !seen.has(at.id)) { if (at.workItemType === type) return at; seen.add(at.id); at = parentOf(at) } return null }
  // The rule of the other blocks (MYD-37); an item that carries an email is decided by it when the person's is known.
  const email = me.email?.trim().toLowerCase()
  const mine = (item: AzureWorkItem) => email && item.assignedToEmail ? item.assignedToEmail.toLowerCase() === email : isMeValue(item.assignedTo, me, names)
  const counted = (item: AzureWorkItem) => { const day = item.closedDate?.slice(0, 10) ?? ''; return isFinishedState(item.state) && day >= days.from && day <= days.to && day !== '' && mine(item) }
  const timeWriting = timeWritingStoryIds(live)
  const stories = live.filter((item) => item.workItemType === 'User Story' && !timeWriting.has(item.id))
  const row = (item: AzureWorkItem, level: 0 | 1, children: WorkRow[] = []): WorkRow => ({ item, level, counted: counted(item), epic: above(item, 'Epic')?.title ?? noEpic, feature: item.workItemType === 'Feature' ? item : above(item, 'Feature'), description: ownOnly && !mine(item) ? '' : formatCell(item.description), children })
  const under = new Map<string, AzureWorkItem[]>(), alone: AzureWorkItem[] = []
  for (const story of stories) {
    const feature = above(story, 'Feature')
    if (feature) under.set(feature.key, [...(under.get(feature.key) ?? []), story])
    else if (counted(story)) alone.push(story)
  }
  const byClosed = (a: WorkRow, b: WorkRow) => (b.item.closedDate ?? '').localeCompare(a.item.closedDate ?? '') || a.item.id - b.item.id
  const rows: WorkRow[] = alone.map((story) => row(story, 0))
  for (const feature of live) {
    if (feature.workItemType !== 'Feature') continue
    const own = counted(feature), below = (under.get(feature.key) ?? []).filter((story) => counted(story) || (own && (!ownOnly || mine(story))))
    if (own || below.length) rows.push(row(feature, 0, below.map((story) => row(story, 1)).sort((a, b) => a.item.id - b.item.id)))
  }
  rows.sort(byClosed)
  const all = rows.flatMap((entry) => [entry, ...entry.children]).filter((entry) => entry.counted)
  const epics = new Map<string, { epic: string; features: number; stories: number }>()
  for (const entry of all) { const sum = epics.get(entry.epic) ?? { epic: entry.epic, features: 0, stories: 0 }; if (entry.item.workItemType === 'Feature') sum.features++; else sum.stories++; epics.set(entry.epic, sum) }
  return { rows, features: all.filter((entry) => entry.item.workItemType === 'Feature').length, stories: all.filter((entry) => entry.item.workItemType === 'User Story').length, epics: [...epics.values()].sort((a, b) => a.epic.localeCompare(b.epic)) }
}
// The export: each Feature followed by its User Stories, whether open on the page or not.
export const inOrder = (rows: WorkRow[]) => rows.flatMap((entry) => [entry, ...entry.children])
