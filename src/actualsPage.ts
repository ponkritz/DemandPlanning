import { utcToday } from './businessTime.ts'
import { previousMonth } from './monthMath.ts'
import { actualsLocked, type LockSettings } from './planningLock.ts'

// ACT-55…ACT-58: the page Actuals — Time Writing of last month, offered only while its actuals can still be changed and
// until the person marks them as done. Pure apart from the mark, kept per person in this browser (guarded).
export const actualsMonth = (now = new Date()) => previousMonth(utcToday(now).slice(0, 7))
// The month to complete, or '' when its actuals are locked or this person marked it as done.
export function openActuals(settings: LockSettings, done: string, now = new Date()) {
  const month = actualsMonth(now)
  return actualsLocked(settings, month, now) || done === month ? '' : month
}

const key = 'demand-planning-actuals-done-v1'
function readAll(): Record<string, string> {
  try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, string> : {} } catch { return {} }
}
const personKey = (person: string) => person.trim().toLowerCase()
// The last month this person marked as done.
export const actualsDone = (person: string) => { const month = readAll()[personKey(person)]; return typeof month === 'string' ? month : '' }
export function markActualsDone(person: string, month: string) {
  try { localStorage.setItem(key, JSON.stringify({ ...readAll(), [personKey(person)]: month })) } catch { /* no storage: asked again at the next start */ }
}
