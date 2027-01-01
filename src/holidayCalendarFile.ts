// CAP-133, CAP-134: the holiday calendar as a file (read from and written to Excel / CSV) and the hours it gives the
// monthly holiday Tasks. Pure: no DOM, Git or network; loaded with the page Holiday Calendar only.
import type { AzureWorkItem } from './domain.ts'
import { timeWritingMonth } from './azureInsights.ts'
import { isOpenState } from './workStates.ts'
import { itemIndex, parentsOf } from './itemChain.ts'
import { sharedTimeOf, type CapacitySettings, type Region, type SharedTimeScope } from './capacity.ts'
import { calendarKey, countedDays, isCalendarDate, maxCalendarDays, maxTypeLength, normalizeHolidayCalendar, type CalendarDay } from './holidayCalendar.ts'
import { holidayEffort } from './regionalHolidays.ts'
import { actualsLocked, planningLocked } from './planningLock.ts'
import { activeFigureLock } from './calculationProfiles.ts'
import { monthName } from './format.ts'
import { editableText } from './workItemEdit.ts'
import type { WorkbookSheet } from './xlsx.ts'

// CAP-137: the day of the week, always worked out from the date (never read from a file).
export const weekday = (date: string, length: 'short' | 'long' = 'short') => new Intl.DateTimeFormat('en', { weekday: length, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
export const calendarHeader = ['Date', 'Day', 'Holiday', 'Type', 'Region']
export const scopeLabel = (scope: SharedTimeScope) => scope === 'everyone' ? 'Everyone' : scope
export const calendarRows = (days: readonly CalendarDay[]) => [calendarHeader, ...days.map((day) => [day.date, weekday(day.date), day.name, day.type, scopeLabel(day.scope)])]

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
// A date cell: YYYY-MM-DD, or a day with the month's name ("15 Jan 2027", "15-January-2027"). Anything else ("01/02/2027")
// can mean two days, so it is refused.
export function calendarDate(text: string): string {
  const value = text.trim(), iso = /^(\d{4}-\d{2}-\d{2})(?:[ T]00:00(?::00)?)?$/.exec(value)?.[1]
  const named = /^(\d{1,2})[\s-]+([a-z]{3,9})[\s,-]+(\d{4})$/i.exec(value)
  const month = named ? months.indexOf(named[2].slice(0, 3).toLowerCase()) + 1 : 0
  const date = iso ?? (named && month ? `${named[3]}-${String(month).padStart(2, '0')}-${named[1].padStart(2, '0')}` : '')
  return isCalendarDate(date) ? date : ''
}
const scopeNames: [SharedTimeScope, RegExp][] = [['everyone', /^(everyone|all)$/i], ['India', /^(india|in|ind)$/i], ['Netherlands', /^(the netherlands|netherlands|holland|nl|nld)$/i], ['US', /^(united states|usa|us)$/i]]
export const calendarScope = (text: string) => scopeNames.find(([, names]) => names.test(text.trim()))?.[0]

export interface CalendarUpload { days: CalendarDay[]; problems: string[] }
// The first sheet whose header row has Date, Holiday and Region. Every row that cannot be read is a problem; a file with a
// problem is not saved at all.
export function readCalendarFile(sheets: readonly WorkbookSheet[]): CalendarUpload {
  const key = (text: string | undefined) => (text ?? '').trim().toLowerCase()
  const sheet = sheets.find((entry) => ['date', 'holiday', 'region'].every((name) => entry.rows[0]?.some((cell) => key(cell) === name)))
  if (!sheet) return { days: [], problems: ['The first row must have the columns Date, Holiday and Region (Type is optional).'] }
  const at = (name: string) => sheet.rows[0].findIndex((cell) => key(cell) === name)
  const columns = { date: at('date'), name: at('holiday'), type: at('type'), scope: at('region') }
  const days: CalendarDay[] = [], problems: string[] = [], seen = new Map<string, number>()
  sheet.rows.slice(1).forEach((row, index) => {
    const line = index + 2, cell = (column: number) => column < 0 ? '' : (row[column] ?? '').trim()
    if (!row.some((value) => value?.trim())) return
    const date = calendarDate(cell(columns.date)), name = cell(columns.name), scope = calendarScope(cell(columns.scope))
    const type = cell(columns.type).slice(0, maxTypeLength)
    const wrong = [
      ...(date ? [] : [`the date “${cell(columns.date).slice(0, 30)}” is not clear (write 2027-01-15 or 15 Jan 2027)`]),
      ...(name ? [] : ['the holiday has no name']),
      ...(scope ? [] : ['the region must be India, Netherlands, US or Everyone']),
    ]
    if (wrong.length || !scope) { problems.push(`Row ${line}: ${wrong.join('; ')}.`); return }
    const day: CalendarDay = { date, name: name.slice(0, 120), scope, type }, first = seen.get(calendarKey(day))
    if (first) { problems.push(`Row ${line}: the same day and region as row ${first}.`); return }
    seen.set(calendarKey(day), line); days.push(day)
  })
  if (!days.length && !problems.length) problems.push('The file has no days.')
  if (days.length > maxCalendarDays) problems.push(`The file has more than ${maxCalendarDays} days.`)
  return { days, problems }
}
const groupOf = (day: CalendarDay) => `${day.date.slice(0, 4)}|${day.scope}`
// The uploaded days replace every day of the same year and region, whatever its type; every other day stays.
export function mergeCalendar(current: readonly CalendarDay[], uploaded: readonly CalendarDay[]) {
  const groups = [...new Set(uploaded.map(groupOf))].sort()
  const count = (days: readonly CalendarDay[], group: string) => days.filter((day) => groupOf(day) === group).length
  return {
    days: normalizeHolidayCalendar([...current.filter((day) => !groups.includes(groupOf(day))), ...uploaded]),
    summary: groups.map((group) => { const [year, scope] = group.split('|'), old = count(current, group), now = count(uploaded, group); return `${scopeLabel(scope as SharedTimeScope)} ${year}: ${now} ${now === 1 ? 'day' : 'days'}${old ? ` (replaces ${old})` : ''}` }),
  }
}

// CAP-143: the holidays of the month as text in the Task's description. The app's own block (its heading and day lines) is
// replaced where it stands, else added at the end; every other line stays. null: the text is the same already.
const dayLine = (day: CalendarDay) => `${Number(day.date.slice(8))} ${monthName(day.date.slice(0, 7))} (${weekday(day.date, 'long')}): ${day.name}`
export function withHolidayList(text: string, month: string, scope: SharedTimeScope, days: readonly CalendarDay[]): string | null {
  const block = [`Holidays in ${monthName(month)}, ${scopeLabel(scope)}:`, ...days.map(dayLine)].join('\n')
  return withBlock(text, /^Holidays in \p{L}+ \d{4}, [^\n]*:(?:\n+\d{1,2} \p{L}+ \d{4} \(\p{L}+\): [^\n]*)*/mu, block)
}
// The app's own block of a description (own finds it) replaced where it stands, else added at the end ('' removes it).
export function withBlock(text: string, own: RegExp, block: string): string | null {
  const found = own.exec(text)
  const next = found ? (text.slice(0, found.index) + block + text.slice(found.index + found[0].length)).trim() : [text.trim(), block].filter(Boolean).join('\n\n')
  return next.replace(/\n{2,}/g, '\n') === text.trim().replace(/\n{2,}/g, '\n') ? null : next
}
// Formatting (bold, lists, links) that saving the description as text would remove: such a description is left alone.
export const hasFormatting = (html: string) => /<(?!\/?(?:div|p|br|span)\b)[a-z]/i.test(html)

// CAP-134: one row per month and region: every calendar day, whatever its type, goes to the Public Holidays Task. blocked: why it is not
// written; same: nothing to write.
export interface HolidayTaskRow { key: string; month: string; scope: SharedTimeScope; hours: number; task?: AzureWorkItem; effort?: { plan?: number; actual?: number }; blocked: string; same: boolean; days: CalendarDay[]; list: boolean; formatted: boolean }
export function holidayTaskRows(items: readonly AzureWorkItem[], settings: CapacitySettings, now = new Date()): HolidayTaskRow[] {
  const index = itemIndex(items), tasks: { task: AzureWorkItem; month: string; scope: SharedTimeScope; named: boolean }[] = []
  for (const task of items) {
    const month = task.id > 0 && task.workItemType === 'Task' && task.state.trim().toLowerCase() !== 'removed' ? timeWritingMonth(task.title) : undefined
    if (!month) continue
    const chain = parentsOf(task, index), rule = sharedTimeOf(task, chain, settings)
    if (rule?.kind === 'holiday') tasks.push({ task, month, scope: rule.scope, named: [task.title, ...chain.map((item) => item.title), rule.label].some((title) => /\bpublic holidays?\b/i.test(title ?? '')) })
  }
  const calendar = settings.holidayCalendar ?? []
  return [...new Set(calendar.map((day) => `${day.date.slice(0, 7)}|${day.scope}`))].sort().map((group) => {
    const [month, scope] = group.split('|') as [string, SharedTimeScope]
    const own = tasks.filter((entry) => entry.month === month && entry.scope === scope), named = own.filter((entry) => entry.named), found = named.length ? named : own, task = found.length === 1 ? found[0].task : undefined
    const days = calendar.filter((day) => day.scope === scope && day.date.startsWith(month))
    const hours = countedDays(days, settings.hoursPerDay).reduce((sum, day) => sum + day.hours, 0)
    const effort = task && holidayEffort({ actual: task.completedWork }, hours, { planLocked: planningLocked(settings, month, now), later: month > now.toISOString().slice(0, 7) })
    const blocked = !found.length ? 'No holiday Task' : !task ? `${found.length} holiday Tasks: keep one` : !isOpenState(task.state) ? `The Task is ${task.state}` : activeFigureLock(settings, month) || actualsLocked(settings, month, now) ? 'The month is locked' : ''
    return { key: group, month, scope, hours, ...(task ? { task, effort } : {}), blocked, days, formatted: hasFormatting(task?.description ?? ''), list: Boolean(task) && !hasFormatting(task!.description ?? '') && withHolidayList(editableText(task!.description), month, scope, days) != null, same: Boolean(task && effort) && (effort!.plan == null || effort!.plan === task!.originalEstimate) && (effort!.actual == null || effort!.actual === task!.completedWork) }
  })
}
// CAP-139: the cells of a month's calendar, Monday first: null before the 1st.
export function monthCells(month: string): (string | null)[] {
  const first = new Date(`${month}-01T00:00:00Z`), count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  return [...Array<null>((first.getUTCDay() + 6) % 7).fill(null), ...Array.from({ length: count }, (_, at) => `${month}-${String(at + 1).padStart(2, '0')}`)]
}
// A region's own days and everyone's in a year or month, by date (the region's own first).
export const regionDays = (days: readonly CalendarDay[], region: Region, period: string) => days.filter((day) => day.date.startsWith(period) && (day.scope === region || day.scope === 'everyone')).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.scope === region ? -1 : 1)
