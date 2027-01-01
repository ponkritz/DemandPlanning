import type { CapacitySettings, MonthLock } from './capacity.ts'

// MON-21…MON-24: a change of the month locks, worked out apart from the panel. Every change of ONE month needs a typed
// reason: it is kept with the month's lock and in the changes, so nothing is written for the person.
export type LockPatch = Partial<Pick<MonthLock, 'planOn' | 'actualsOn' | 'planLocked' | 'actualsLocked'>>
export const reasonMissing = 'Not saved: enter the reason for this change.'
export function withMonthLock(settings: CapacitySettings, month: string, patch: LockPatch, reason: string, by: string, now: string): CapacitySettings {
  if (!reason.trim()) throw new Error(reasonMissing)
  const next: MonthLock = { ...settings.monthLocks?.[month], ...patch, reason: reason.trim(), updatedAt: now, updatedBy: by || 'Settings' }
  for (const key of Object.keys(patch) as (keyof LockPatch)[]) if (patch[key] === undefined) delete next[key]
  return { ...settings, monthLocks: { ...(settings.monthLocks ?? {}), [month]: next } }
}
// The default lock days: whole days 1 to 28; '' when both may be saved, else why not.
export function lockDaysProblem(plan: number, actuals: number): string {
  const wrong = [...(validDay(plan) ? [] : ['Last day to update the plan']), ...(validDay(actuals) ? [] : ['Last day to update actuals'])]
  return wrong.length ? `Not saved: ${wrong.join(' and ')} must be a whole day from 1 to 28.` : ''
}
const validDay = (day: number) => Number.isInteger(day) && day >= 1 && day <= 28
