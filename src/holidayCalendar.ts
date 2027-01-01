// CAP-132: the holiday calendar — the days of each region's public holidays and wellness days, kept with the capacity
// settings. A region and month with days in it takes its holiday hours from here instead of the month Tasks, so each
// person loses only the days between their first and last day. Pure: no DOM, Git or network.
import type { Region, SharedTimeScope } from './capacity.ts'

// CAP-138: the type is free text or empty, for information only — nothing checks it and nothing depends on it.
export interface CalendarDay { date: string; name: string; scope: SharedTimeScope; type: string }
export interface CountedDay extends CalendarDay { hours: number }
type CalendarSettings = { holidayCalendar?: CalendarDay[]; hoursPerDay: number }

const scopes = ['everyone', 'India', 'Netherlands', 'US']
export const maxCalendarDays = 1000
export const maxTypeLength = 60
export const isCalendarDate = (value: unknown): value is string => { if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const date = new Date(`${value}T00:00:00Z`); return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value }
export const calendarKey = (day: Pick<CalendarDay, 'date' | 'scope'>) => `${day.date}|${day.scope}`
// v23.24 to v23.26 kept one of two keys; they read as the words those versions showed.
const earlierType = (type: string, scope: unknown) => type === 'holiday' ? 'Public holiday' : type === 'wellness' ? scope === 'Netherlands' ? 'Collective holiday' : 'Wellness day' : type.trim().slice(0, maxTypeLength)
export function normalizeHolidayCalendar(value: unknown): CalendarDay[] {
  if (!Array.isArray(value)) return []
  const days = new Map<string, CalendarDay>()
  for (const raw of value) {
    const { date, name, scope, type } = (raw ?? {}) as Record<string, unknown>
    if (!isCalendarDate(date) || !scopes.includes(scope as string) || typeof name !== 'string' || !name.trim()) continue
    const day: CalendarDay = { date, name: name.trim().slice(0, 120), scope: scope as SharedTimeScope, type: typeof type === 'string' ? earlierType(type, scope) : '' }
    days.set(calendarKey(day), day)
  }
  return [...days.values()].sort((a, b) => calendarKey(a) < calendarKey(b) ? -1 : 1).slice(0, maxCalendarDays)
}

// CAP-142: my change over the newest calendar, day by day (date and region): a day changed here wins, every other day is
// as Git has it. base: the calendar my change was made from.
export function mergeDays(base: readonly CalendarDay[], mine: readonly CalendarDay[], theirs: readonly CalendarDay[]): CalendarDay[] {
  const by = (days: readonly CalendarDay[]) => new Map(days.map((day) => [calendarKey(day), day]))
  const was = by(base), now = by(mine), out = by(theirs)
  const same = (a?: CalendarDay, b?: CalendarDay) => a === b || Boolean(a && b) && a!.name === b!.name && a!.type === b!.type
  for (const key of new Set([...was.keys(), ...now.keys()])) if (!same(was.get(key), now.get(key))) { const day = now.get(key); if (day) out.set(key, day); else out.delete(key) }
  return normalizeHolidayCalendar([...out.values()])
}

export const isWeekend = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() % 6 === 0
// Each day takes off one full working day (Funded hours per day), a weekend day nothing; two on one date count once.
export function countedDays(days: readonly CalendarDay[], hoursPerDay: number): CountedDay[] {
  const byDate = new Map<string, CountedDay>()
  for (const day of days) {
    if (!isWeekend(day.date) && !byDate.has(day.date)) byDate.set(day.date, { ...day, hours: hoursPerDay })
  }
  return [...byDate.values()]
}
export const calendarMonth = (settings: CalendarSettings, month: string) => (settings.holidayCalendar ?? []).filter((day) => day.date.startsWith(month))
// The days that count for one person in a month: everyone's and their region's, from their first to their last day.
export const calendarDaysFor = (settings: CalendarSettings, month: string, region: Region | undefined, employed: { joinedOn?: string; leftOn?: string }) => countedDays(calendarMonth(settings, month).filter((day) => (day.scope === 'everyone' || day.scope === region) && !(employed.joinedOn && day.date < employed.joinedOn) && !(employed.leftOn && day.date > employed.leftOn)), settings.hoursPerDay)
// Whether the calendar replaces the holiday Tasks of this scope in the month (else the Tasks count as before, CAP-11).
export const calendarCovers = (settings: CalendarSettings, month: string, scope: SharedTimeScope) => calendarMonth(settings, month).some((day) => day.scope === scope)
