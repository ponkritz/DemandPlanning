import type { DateFormat } from './tableDefaults.ts'

// Display formatting shared by every page. Keep values as data; these only render them.
// UI-57: the team's date and number format (Admin → Design defaults → Dates & numbers), set by the app from the saved
// design defaults before it renders; every helper below takes an explicit one too (the preview passes the values being
// chosen). 'builtin' keeps each helper's own form as before (long dates in text, "5 Dec 2026" in tables). Exports keep
// their own formats (real dates in Excel and CSV, file names YYYY-MM-DD).
export interface DisplayFormat { dateFormat: DateFormat; hoursDecimals: 0 | 1 | 2; thousands: boolean }
export const builtInDisplay: DisplayFormat = { dateFormat: 'builtin', hoursDecimals: 2, thousands: true }
let display: DisplayFormat = builtInDisplay
export function setDisplayFormat(next: DisplayFormat) { display = { dateFormat: next.dateFormat, hoursDecimals: next.hoursDecimals, thousands: next.thousands } }
export const displayFormat = () => display
// A calendar day in a fixed format: "18 Dec 2026", "2026-12-18" or "18/12/2026".
function dayIn(format: Exclude<DateFormat, 'builtin'>, date: Date, timeZone?: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', ...(timeZone ? { timeZone } : {}) }).formatToParts(date).map((part) => [part.type, part.value]))
  const month = pad2(Number(new Intl.DateTimeFormat('en-GB', { month: 'numeric', ...(timeZone ? { timeZone } : {}) }).format(date)))
  if (format === 'yyyy-mm-dd') return `${parts.year}-${month}-${parts.day}`
  if (format === 'dd/mm/yyyy') return `${parts.day}/${month}/${parts.year}`
  return `${Number(parts.day)} ${parts.month} ${parts.year}`
}
export function formatHours(value: number | null | undefined, format: DisplayFormat = display) { return value == null ? '—' : Number(value.toFixed(format.hoursDecimals)).toLocaleString(undefined, { maximumFractionDigits: 3, useGrouping: format.thousands }) }
export function formatPercent(value: number | null | undefined, digits = 1) { return value == null ? '—' : `${value.toFixed(digits)}%` }
// Long date in the viewer's time zone, e.g. "30 September 2026". Azure DevOps dates (Author Approval Date, Target
// Date, …) are stored in UTC, so the local calendar date can differ from the UTC one; the month filters and counts use
// the UTC month (NAV-51, businessTime.ts). A plain YYYY-MM-DD is shown as that calendar date. timeZone is for
// tests only.
// NFR-12: each date format is made once (per time zone) and kept: a new Intl.DateTimeFormat for every table cell took
// a large part of drawing a DP table of thousands of rows. The texts are the same.
const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(key: string, make: () => Intl.DateTimeFormat) { let found = formatters.get(key); if (!found) { found = make(); formatters.set(key, found) } return found }
export function formatDate(value: string | undefined, fallback = '—', timeZone?: string, format: DisplayFormat = display) {
  if (!value) return fallback
  const plain = /^\d{4}-\d{2}-\d{2}$/.test(value)
  if (!plain && !Number.isFinite(Date.parse(value))) return value.slice(0, 10)
  if (format.dateFormat !== 'builtin') return dayIn(format.dateFormat, new Date(plain ? `${value}T00:00:00Z` : value), plain ? 'UTC' : timeZone)
  return formatter(`long:${plain ? 'UTC' : timeZone ?? ''}`, () => new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric', ...(plain ? { timeZone: 'UTC' } : timeZone ? { timeZone } : {}) })).format(new Date(plain ? `${value}T00:00:00Z` : value))
}
// Date and time in the viewer's own time zone, with the zone shown (e.g. "20 Oct 2026, 21:05 CEST"): used for when
// data was fetched or saved. timeZone is for tests only.
// A day in the short form "5 Dec 2026" (RSK-08, PIR-204), from a date or a UTC stamp: the same in every browser language,
// so a table column and a slide stay narrow.
export function formatShortDate(value: string | undefined, fallback = '—', format: DisplayFormat = display) {
  const day = String(value ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(`${day}T00:00:00Z`))) return fallback
  if (format.dateFormat !== 'builtin') return dayIn(format.dateFormat, new Date(`${day}T00:00:00Z`), 'UTC')
  return formatter('short', () => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })).format(new Date(`${day}T00:00:00Z`))
}
export function formatDateTime(value: string | undefined, fallback = '—', timeZone?: string, format: DisplayFormat = display) {
  if (!value || !Number.isFinite(Date.parse(value))) return fallback
  if (format.dateFormat !== 'builtin') {
    const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZoneName: 'short', ...(timeZone ? { timeZone } : {}) }).format(new Date(value))
    return `${dayIn(format.dateFormat, new Date(value), timeZone)}, ${time}`
  }
  return formatter(`stamp:${timeZone ?? ''}`, () => new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', ...(timeZone ? { timeZone } : {}) })).format(new Date(value))
}
export function monthName(month: string) { return formatter('month', () => new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' })).format(new Date(`${month}-01T00:00:00`)) }
// Today's date (YYYY-MM-DD) in the viewer's time zone, for display and file names only; the business "today" (months,
// overdue, current Sprint, locks) is utcToday() of businessTime.ts (NAV-51).
export function todayIso(now = new Date(), timeZone?: string) { return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', ...(timeZone ? { timeZone } : {}) }).format(now) }
export function localTimeZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time' } catch { return 'Local time' } }
export function timeZoneLabel(date = new Date()) {
  try { return new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? localTimeZone() } catch { return localTimeZone() }
}
// "just now", "5 min ago", "3 h ago", "2 days ago"; falls back to the absolute local date beyond a week.
export function relativeTime(value: string | undefined, now: Date = new Date(), fallback = '—') {
  if (!value || !Number.isFinite(Date.parse(value))) return fallback
  const seconds = Math.round((now.getTime() - Date.parse(value)) / 1000)
  if (seconds < 45) return 'just now'
  if (seconds < 90) return '1 min ago'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`
  return new Date(value).toLocaleDateString()
}
// Small shared helpers. pad2: "07". plural: "1 row" / "3 rows" (a different plural form as the third argument).
// formatInteger and pluralGrouped group thousands the en-US way ("1,234 rows") for import and upload messages.
export const pad2 = (value: number) => String(value).padStart(2, '0')
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`
export const formatInteger = (value: number, format: DisplayFormat = display) => value.toLocaleString('en-US', { useGrouping: format.thousands })
export const pluralGrouped = (count: number, one: string, many = `${one}s`) => `${formatInteger(count)} ${count === 1 ? one : many}`
