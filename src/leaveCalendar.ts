// CAP-144…CAP-152: a person's leave days on a calendar, kept in the description of their month Task of each type of leave;
// the hours of the Task follow the days. Pure: no DOM, Git or network; loaded with the page Leave Calendar only.
import type { AzureWorkItem } from './domain.ts'
import { timeWritingMonth } from './azureInsights.ts'
import { rulesOf } from './bucketRules.ts'
import { activeFigureLock } from './calculationProfiles.ts'
import { personKey, sharedTimeOf, type CapacitySettings } from './capacity.ts'
import { monthName } from './format.ts'
import { hasFormatting, weekday, withBlock } from './holidayCalendarFile.ts'
import { isCalendarDate } from './holidayCalendar.ts'
import { itemIndex, parentsOf } from './itemChain.ts'
import { absenceStoryType, leaveTaskCandidates, ownsTask, type Me, type MonthTaskCandidate } from './myWork.ts'
import { actualsLocked, planningLocked } from './planningLock.ts'
import { editableText, isAdhocTask } from './workItemEdit.ts'
import { isOpenState } from './workStates.ts'

export const leaveKinds = ['PTO', 'Sick Leave', 'Unplanned Leave'] as const
export type LeaveKind = typeof leaveKinds[number]
export interface LeaveDay { date: string; half: boolean }
export const byDate = (days: readonly LeaveDay[]) => [...days].sort((a, b) => a.date < b.date ? -1 : 1)
export const dayCount = (days: readonly LeaveDay[]) => days.reduce((sum, day) => sum + (day.half ? 0.5 : 1), 0)
export const sameDays = (a: readonly LeaveDay[], b: readonly LeaveDay[]) => JSON.stringify(byDate(a)) === JSON.stringify(byDate(b))
export const daysText = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`

// CAP-147: the block of the description: "Leave days in January 2027, PTO: 1.5 days" and one line per day.
const own = /^Leave days in \p{L}+ \d{4}, [^\n]*(?:\n+\d{1,2} \p{L}+ \d{4} \(\p{L}+\)[^\n]*)*/mu
export function withLeaveDays(text: string, month: string, kind: LeaveKind, days: readonly LeaveDay[]) {
  return withBlock(text, own, days.length ? [`Leave days in ${monthName(month)}, ${kind}: ${daysText(dayCount(days))}`, ...byDate(days).map((day) => `${Number(day.date.slice(8))} ${monthName(month)} (${weekday(day.date, 'long')})${day.half ? ', half day' : ''}`)].join('\n') : '')
}
// The days of the block; null without one. A line that is no day of the month is left out.
export function leaveDaysOf(text: string, month: string): LeaveDay[] | null {
  const found = own.exec(text)
  if (!found) return null
  const days = new Map<string, LeaveDay>()
  for (const line of found[0].split('\n').slice(1)) {
    const match = /^(\d{1,2}) \p{L}+ \d{4} \(\p{L}+\)(.*)$/u.exec(line.trim()), date = match ? `${month}-${match[1].padStart(2, '0')}` : ''
    if (match && isCalendarDate(date)) days.set(date, { date, half: /half day/i.test(match[2]) })
  }
  return byDate([...days.values()])
}

interface LeaveTask { task: AzureWorkItem; feature?: AzureWorkItem; kind?: LeaveKind; days: LeaveDay[] | null; hours: number }
// The month's leave Tasks under the absence Epic: no public holiday, no training.
function leaveTasks(items: readonly AzureWorkItem[], month: string, settings: CapacitySettings): LeaveTask[] {
  const index = itemIndex(items), rules = rulesOf(settings)
  return items.flatMap((task) => {
    if (task.workItemType !== 'Task' || task.state.trim().toLowerCase() === 'removed' || timeWritingMonth(task.title) !== month) return []
    const chain = parentsOf(task, index)
    if (!chain.some((item) => item.workItemType === 'Epic' && item.id === settings.absenceEpicId) || sharedTimeOf(task, chain, settings)) return []
    const story = chain.find((item) => item.workItemType === 'User Story'), feature = chain.find((item) => item.workItemType === 'Feature')
    const kind = [story, feature && { ...feature, workItemType: 'User Story' as const }, task].map((item) => item && absenceStoryType(item, rules)).find(Boolean)
    if (kind === 'Training') return []
    return [{ task, feature, kind, days: leaveDaysOf(editableText(task.description), month), hours: task.completedWork ?? task.originalEstimate ?? 0 }]
  })
}

export interface LeaveRow { kind: LeaveKind; month: string; days: LeaveDay[]; hours: number; task?: AzureWorkItem; candidate?: MonthTaskCandidate; blocked: string; undated: boolean }
// CAP-144, CAP-146, CAP-149: my leave of a month, one row per type. blocked: why its days cannot be changed; undated: the Task has
// hours and no days, so the person picks the days before the hours are replaced.
export function myLeave(items: AzureWorkItem[], me: Me, month: string, settings: CapacitySettings, now = new Date()): LeaveRow[] {
  const mine = leaveTasks(items, month, settings).filter((entry) => ownsTask(entry.task, entry.feature, me))
  const candidates = leaveTaskCandidates(items, me, monthName(month), settings.absenceEpicId, settings)
  const closed = activeFigureLock(settings, month) || actualsLocked(settings, month, now) ? `${monthName(month)} is locked` : ''
  return leaveKinds.map((kind) => {
    const found = mine.filter((entry) => entry.kind === kind), entry = found.length === 1 ? found[0] : undefined
    const candidate = found.length ? undefined : candidates.find((row) => row.kind === kind && row.status !== 'exists')
    const blocked = closed || (found.length > 1 ? `${found.length} ${kind} Tasks in ${monthName(month)}: keep one in Azure DevOps`
      : !entry ? candidate ? '' : `No ${kind} User Story or Feature in your name under the leave Epic`
      : !isOpenState(entry.task.state) ? `Task #${entry.task.id} is ${entry.task.state}`
      : hasFormatting(entry.task.description ?? '') ? `The description of Task #${entry.task.id} has formatting (bold, lists, links), which saving the days would remove`
      : planFixed(entry.task, settings, now) && month > now.toISOString().slice(0, 7) ? `Planning of ${monthName(month)} is locked: change these days from the 1st`
      : '')
    return { kind, month, days: entry?.days ?? found.flatMap((row) => row.days ?? []), hours: found.reduce((sum, row) => sum + row.hours, 0), ...(entry ? { task: entry.task } : {}), ...(candidate ? { candidate } : {}), blocked, undated: found.some((row) => row.days == null && row.hours > 0) }
  })
}
// A Task made after the planning lock (ad-hoc) was never part of the locked plan: its planned hours follow the days (CAP-158).
const planFixed = (task: AzureWorkItem, settings: CapacitySettings, now: Date) => !isAdhocTask(task.tags) && planningLocked(settings, timeWritingMonth(task.title)!, now)

// CAP-146, CAP-148: what Save writes. Planned hours until planning is locked; Actual hours when asked for, when the Task
// has them already, or when Planned can no longer change.
export function leaveEffort(row: Pick<LeaveRow, 'task' | 'month'>, hours: number, taken: boolean, settings: CapacitySettings, now = new Date()): { plan?: number; actual?: number } {
  const fixed = Boolean(row.task) && planFixed(row.task!, settings, now), later = row.month > now.toISOString().slice(0, 7)
  return { ...(fixed ? {} : { plan: hours }), ...(row.task?.completedWork != null || (!later && (taken || fixed)) ? { actual: hours } : {}) }
}

// CAP-145: a click on a day. The same type and length takes it away; a full day replaces the other types, and two half
// days of different types share a day.
export type LeaveDraft = Record<LeaveKind, LeaveDay[]>
export function toggleDay(days: LeaveDraft, kind: LeaveKind, date: string, half: boolean): LeaveDraft {
  const was = days[kind].find((day) => day.date === date), off = was?.half === half
  const entries = leaveKinds.map((entry) => {
    const rest = days[entry].filter((day) => day.date !== date)
    if (entry === kind) return [entry, off ? rest : byDate([...rest, { date, half }])]
    const other = days[entry].find((day) => day.date === date)
    return [entry, off || !other || (half && other.half) ? days[entry] : rest]
  })
  return Object.fromEntries(entries) as LeaveDraft
}

export interface PersonLeave { name: string; days: LeaveDraft; hours: number; undated: number }
// CAP-151: everyone's leave of a month, for a person with the right leave.all. undated: hours on Tasks without days.
export function everyonesLeave(items: readonly AzureWorkItem[], month: string, settings: CapacitySettings): PersonLeave[] {
  const people = new Map<string, PersonLeave>()
  for (const { task, feature, kind, days, hours } of leaveTasks(items, month, settings)) {
    const name = (task.assignedTo.trim() || feature?.assignedTo.trim()) ?? ''
    if (!name || (!hours && !days?.length)) continue
    const person = people.get(personKey(name)) ?? { name, days: { PTO: [], 'Sick Leave': [], 'Unplanned Leave': [] }, hours: 0, undated: 0 }
    if (days && kind) person.days[kind] = byDate([...person.days[kind], ...days])
    else person.undated += hours
    person.hours += hours
    people.set(personKey(name), person)
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
}
// "4, 5, 6 (half)": the days of a month as short text.
export const shortDays = (days: readonly LeaveDay[]) => days.map((day) => `${Number(day.date.slice(8))}${day.half ? ' (half)' : ''}`).join(', ')
