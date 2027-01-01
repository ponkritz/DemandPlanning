import type { MonthLock } from './capacity.ts'
import { timeWritingMonth } from './azureInsights.ts'
import { endOfUtcDay } from './businessTime.ts'
import { pad2 } from './format.ts'
import type { EditLockRules } from './workItemEdit.ts'

// Month locks (MON-06, MON-07, MON-21…MON-24): every month M has its own plan lock date and actuals lock date — by
// default the plan lock day of M (5th) and the actuals lock day of M+1 (4th), both set in Admin → Capacity & time &
// periods — and Settings can move either date for one month or lock it early. The day itself is still open; the lock
// starts at the end of that day in UTC (NAV-51), the same moment for every viewer. Everything is kept with the capacity settings in Git, so
// every computer sees the same locks, and each is worked out from the current time, so a new month starts open. The
// Monthly Time Writing page and the Task creation paths (New Feature, Complete children, Bulk actions month Tasks, the
// Edit form) share these rules: a Time Writing Task created after planning has locked is tagged ad-hoc.
export interface LockSettings { planLockDay?: number; actualsLockDay?: number; monthLocks?: Record<string, MonthLock>; absenceEpicId?: number }
export const defaultPlanLockDay = 5
export const defaultActualsLockDay = 4
export const nextMonth = (month: string) => { const date = new Date(`${month}-01T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() + 1); return date.toISOString().slice(0, 7) }
export const planLockDate = (settings: LockSettings, month: string) => settings.monthLocks?.[month]?.planOn ?? `${month}-${pad2(settings.planLockDay ?? defaultPlanLockDay)}`
export const actualsLockDate = (settings: LockSettings, month: string) => settings.monthLocks?.[month]?.actualsOn ?? `${nextMonth(month)}-${pad2(settings.actualsLockDay ?? defaultActualsLockDay)}`
// The lock starts when the lock day ends (UTC, NAV-51).
const endOfDay = endOfUtcDay
export function planningLocked(settings: LockSettings, month: string, now = new Date()) {
  return Boolean(settings.monthLocks?.[month]?.planLocked) || now > endOfDay(planLockDate(settings, month))
}
export function actualsLocked(settings: LockSettings, month: string, now = new Date()) {
  return Boolean(settings.monthLocks?.[month]?.actualsLocked) || now > endOfDay(actualsLockDate(settings, month))
}

// The lock settings of Settings, kept current by the App, so the creation paths outside the Monthly page can check them.
let current: LockSettings = {}
export const setLockSettings = (next: LockSettings) => { current = next }
// ACT-03, MON-25: why Time Writing cannot save yet — the shared capacity settings (month locks, the leave Epic) were never
// read in this browser and Git storage has not given them, so the built-in ones would decide. '' when they are known.
export function sharedSettingsWait(git: { connected: boolean; status: string }, stored: unknown) {
  if (!git.connected || stored || ['synced', 'saving', 'empty'].includes(git.status)) return ''
  return git.status === 'loading' ? 'The shared settings (month locks, leave Epic) are still being read from Git: saving waits for them.' : 'The shared settings (month locks, leave Epic) could not be read from Git, so nothing is saved to Azure DevOps. Check the Git connection (My settings → Connections).'
}
export const absenceEpicNow = () => current.absenceEpicId
export const planningLockedNow = (month: string, now = new Date()) => planningLocked(current, month, now)
export const actualsLockedNow = (month: string, now = new Date()) => actualsLocked(current, month, now)
// MON-25: the lock rules the writers of a month Task's hours use unless given others — the app's lock settings, asked
// at the moment of each write (not when a page was drawn or a save started, M05-003).
export const appLockRules: EditLockRules = { planningLocked: (month) => planningLockedNow(month), actualsLocked: (month) => actualsLockedNow(month) }
// A month Task title's month ("October 2026") is locked for planning now: a new Task for it is tagged ad-hoc. Asked of
// the same rules as the writers (MON-25), so a page and the writer agree.
export const adhocAfterLock = (monthLabel: string, now?: Date) => { const month = timeWritingMonth(monthLabel); return Boolean(month && (now ? planningLockedNow(month, now) : appLockRules.planningLocked(month))) }
