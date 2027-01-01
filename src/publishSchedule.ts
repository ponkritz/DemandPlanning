// OND-78, OND-79 Scheduled publish of a standalone HTML file: per page, Off / Daily / Weekly (a day) at a time, set by
// the Tool Owner or the page's co-owners and kept on this computer only (this browser's or the desktop app's local
// storage — never in Git). It runs only while the app is open; a run missed while the app was closed runs at the next
// start (once, however many were missed). Times are the computer's local time. Nothing here reads the clock itself.

import { readCut, type PublishCut } from './publishData.ts'

export type ScheduleMode = 'off' | 'daily' | 'weekly'
// OND-96: cut — the filters a scheduled run publishes with (the publisher's, saved with the schedule), cutText — their
// words as the pop-up shows them; a schedule saved before has none (its runs use the filters remembered for the page).
// repo: the Git data repository the schedule was saved for; one of another repository does not run here.
// PUB-18: a report page's schedule also keeps the ticked tabs (Team Capacity, PUB-16) and the People's figures choices;
// never its filters (a run uses those on screen then, PUB-20).
export interface PublishSchedule { mode: ScheduleMode; day: number; time: string; setAt: string; lastRun?: string; lastOk?: boolean; lastText?: string; cut?: PublishCut; cutText?: string; tabs?: string[]; people?: { names: boolean; hideSmall: boolean }; repo?: string }
export const scheduleKey = 'demand-planning-publish-schedule-v1'
export const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/
const tabPattern = /^[A-Za-z0-9][\w-]{0,39}$/
const readTabs = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((tab): tab is string => typeof tab === 'string' && tabPattern.test(tab)))].slice(0, 12) : undefined
const readPeople = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? { names: (value as Record<string, unknown>).names === true, hideSmall: (value as Record<string, unknown>).hideSmall !== false } : undefined
const iso = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : undefined
export const offSchedule = (now: Date): PublishSchedule => ({ mode: 'off', day: 1, time: '07:00', setAt: now.toISOString() })

// Read back strictly: a page id, a known mode, a day 0–6, HH:MM, valid times; the rest dropped.
export function parseSchedules(text: string | null): Record<string, PublishSchedule> {
  let raw: unknown
  try { raw = JSON.parse(text ?? '{}') } catch { return {} }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, PublishSchedule> = {}
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id) || !value || typeof value !== 'object') continue
    const entry = value as Record<string, unknown>
    const mode = entry.mode === 'daily' || entry.mode === 'weekly' ? entry.mode : 'off'
    const setAt = iso(entry.setAt)
    if (!setAt || typeof entry.time !== 'string' || !timePattern.test(entry.time)) continue
    const day = Number.isInteger(entry.day) && (entry.day as number) >= 0 && (entry.day as number) <= 6 ? entry.day as number : 1
    const cut = readCut(entry.cut), tabs = readTabs(entry.tabs), people = readPeople(entry.people)
    out[id] = { mode, day, time: entry.time, setAt, ...(iso(entry.lastRun) ? { lastRun: iso(entry.lastRun) } : {}), ...(typeof entry.lastOk === 'boolean' ? { lastOk: entry.lastOk } : {}), ...(typeof entry.lastText === 'string' ? { lastText: entry.lastText.slice(0, 500) } : {}),
      ...(cut ? { cut } : {}), ...(cut && typeof entry.cutText === 'string' ? { cutText: entry.cutText.slice(0, 500) } : {}), ...(tabs ? { tabs } : {}), ...(people ? { people } : {}), ...(typeof entry.repo === 'string' && entry.repo ? { repo: entry.repo.slice(0, 300) } : {}) }
  }
  return out
}

// The latest scheduled moment at or before now (local time), or null when off.
export function lastOccurrence(schedule: Pick<PublishSchedule, 'mode' | 'day' | 'time'>, now: Date): Date | null {
  const match = timePattern.exec(schedule.time)
  if (schedule.mode === 'off' || !match) return null
  // Each day's moment is made on its own: stepping back from a time that a clock change skips would move it by an hour.
  const at = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, Number(match[1]), Number(match[2]))
  const back = schedule.mode === 'daily' ? 0 : (now.getDay() - schedule.day + 7) % 7
  const latest = at(back)
  return latest > now ? at(back + (schedule.mode === 'daily' ? 1 : 7)) : latest
}
// The next scheduled moment after now (local time), or null when off.
export function nextOccurrence(schedule: Pick<PublishSchedule, 'mode' | 'day' | 'time'>, now: Date): Date | null {
  const last = lastOccurrence(schedule, now)
  if (!last) return null
  const [hours, minutes] = schedule.time.split(':').map(Number)
  return new Date(last.getFullYear(), last.getMonth(), last.getDate() + (schedule.mode === 'daily' ? 1 : 7), hours, minutes)
}
// Due: a scheduled moment has passed since the schedule was set and since the last run (a missed one included).
export function isDue(schedule: PublishSchedule, now: Date) {
  const last = lastOccurrence(schedule, now)
  if (!last || last.getTime() <= Date.parse(schedule.setAt)) return false
  return !schedule.lastRun || Date.parse(schedule.lastRun) < last.getTime()
}
export const scheduleText = (schedule: Pick<PublishSchedule, 'mode' | 'day' | 'time'>) => schedule.mode === 'off' ? 'Off' : schedule.mode === 'daily' ? `Daily at ${schedule.time}` : `Weekly on ${dayNames[schedule.day]} at ${schedule.time}`
