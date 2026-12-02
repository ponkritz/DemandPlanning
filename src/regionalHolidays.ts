// CAP-73 (product owner, 2 Dec 2026: "I need the regional leaves listed for every user… Users are getting
// confused if the regional holidays are added or not. They end up duplicating."): the holidays already counted for a
// person in a month — the month Tasks of every Epic or Feature mapped as holidays (Admin → Capacity & time → Holidays and
// common activities, or a "Public Holidays - <Region>" Feature under the absence Epic) whose scope is everyone or the
// person's region (Admin → People & access → People). They are taken off everyone's capacity in scope without anyone
// booking them, so a person must not add them again as their own leave. Pure: no DOM, Git or network.
import type { AzureWorkItem } from './domain'
import { timeWritingMonth } from './azureInsights.ts'
import { inScope, profileOf, sharedTimeOf, type CapacitySettings, type Region, type SharedTimeScope } from './capacity.ts'

export interface HolidayEntry { id: number; name: string; hours: number; scope: SharedTimeScope; url: string; holder: string; plan?: number; actual?: number }
export interface PersonHolidays { region?: Region; holidays: HolidayEntry[]; hours: number; others: number }

// The holiday's name: the month Task's title without its month ("December 2026 | Christmas" → "Christmas").
export const holidayName = (title: string) => title.replace(/^\s*[A-Za-z]+ \d{4}\s*[|:\-–—_]+\s*/, '').replace(/\s*[|:\-–—_]+\s*[A-Za-z]+ \d{4}\s*$/, '').trim() || title.trim()

// CAP-73: names — every name the person goes by (their profile is the first that has one). Holidays of everyone and of
// their region, by name; others — the holidays of the month in other regions (not counted for them). Without a region only
// the holidays for everyone apply.
export function holidaysFor(items: readonly AzureWorkItem[], month: string, settings: CapacitySettings, names: readonly string[]): PersonHolidays {
  const byId = new Map(items.map((item) => [item.id, item]))
  const chainOf = (task: AzureWorkItem) => { const chain: AzureWorkItem[] = []; let at = task.parentId == null ? undefined : byId.get(task.parentId); for (let guard = 0; at && guard < 8; guard += 1) { chain.push(at); at = at.parentId == null ? undefined : byId.get(at.parentId) } return chain }
  const region = names.map((name) => profileOf(name, settings)?.region).find(Boolean)
  const holidays: HolidayEntry[] = []
  let others = 0
  for (const task of items) {
    if (task.workItemType !== 'Task' || task.state.trim().toLowerCase() === 'removed' || timeWritingMonth(task.title) !== month) continue
    const chain = chainOf(task), rule = sharedTimeOf(task, chain, settings)
    if (rule?.kind !== 'holiday') continue
    if (!inScope(rule.scope, region)) { others += 1; continue }
    // CAP-60: a holiday counts its Completed Work, else its Original Estimate, else one working day.
    const hours = (task.completedWork ?? 0) || (task.originalEstimate ?? 0) || settings.hoursPerDay
    holidays.push({ id: task.id, name: holidayName(task.title), hours, scope: rule.scope, url: task.url, holder: rule.label || rule.source.title, ...(task.originalEstimate != null ? { plan: task.originalEstimate } : {}), ...(task.completedWork != null ? { actual: task.completedWork } : {}) })
  }
  holidays.sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)
  return { ...(region ? { region } : {}), holidays, hours: holidays.reduce((sum, entry) => sum + entry.hours, 0), others }
}

// CAP-76 (product owner, 2 Dec 2026: "Allow users to edit the Regional Holidays, not just display those"; only the hours,
// own region only): why the hours of a listed holiday cannot be changed by this person now, or '' when they can. A holiday
// of the person's own region needs no right; one for everyone (or another region) changes other people's capacity, so it
// needs the right to edit the holidays (capacity.time). Actuals locked for the month: nothing can change.
export interface HolidayEditContext { region?: Region; canEditAll: boolean; actualLocked: boolean; label: string; blocked?: string }
export function holidayEditBlock(entry: Pick<HolidayEntry, 'scope'>, context: HolidayEditContext): string {
  if (context.blocked) return context.blocked
  if (entry.scope === 'everyone' && !context.canEditAll) return 'This holiday is for everyone: changing it needs the right to edit the holidays (Admin → Capacity & time).'
  if (entry.scope !== 'everyone' && entry.scope !== context.region && !context.canEditAll) return `Only the holidays of your own region${context.region ? ` (${context.region})` : ''} can be changed.`
  if (context.actualLocked) return `Actuals of ${context.label} are locked.`
  return ''
}

// CAP-76: what the new hours write, following Time Writing's own rules (MON-06, MON-07) and how capacity counts a holiday
// (Completed Work, else Original Estimate, CAP-60): Original Estimate while planning is open; Completed Work unless the
// month is later than now and the holiday has none yet (a later month has no Completed Work); after the planning lock
// only Completed Work.
export function holidayEffort(entry: Pick<HolidayEntry, 'actual'>, hours: number, context: { planLocked: boolean; later: boolean }): { plan?: number; actual?: number } {
  const actual = !context.later || entry.actual != null ? hours : undefined
  return { ...(context.planLocked ? {} : { plan: hours }), ...(actual != null || context.planLocked ? { actual: hours } : {}) }
}

// CAP-76: the typed hours of a holiday, or why they are not valid.
export function holidayHoursOf(text: string): { hours?: number; problem?: string } {
  const trimmed = text.trim()
  if (!trimmed) return { problem: 'Enter the hours.' }
  const hours = Number(trimmed)
  if (!Number.isFinite(hours) || hours < 0 || hours > 1000) return { problem: 'Hours must be a number from 0 to 1,000.' }
  return { hours: Math.round(hours * 100) / 100 }
}
