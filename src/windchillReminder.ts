// CON-272…CON-277: the monthly reminder to upload the Windchill exports, and the guide that says how to make each export
// (steps with pictures, the filters to set). One shared file in the Git data repository, windchill-reminder.json next to
// the planning data; the pictures are files of their own in windchill-guide/. Pure: no DOM, Git or network.
import { cannotJoin, cannotMerge, mergeKeyed, type Merge } from './gitSaveQueue.ts'
import { cleanPeople } from './broadcasts.ts'
import { cleanSteps, stepPictures, type GuideStep } from './guideSteps.ts'
import { dateColumn, parseExportDate } from './windchillReleases.ts'
import { previousMonth } from './monthMath.ts'

export const reminderFile = 'windchill-reminder.json', reminderKind = 'windchill-reminder', guideFolder = 'windchill-guide'
export const maxFilters = 30, maxCell = 200, maxExports = 100, defaultLastDay = 7
export interface GuideFilter { field: string; condition: string; value: string }
// remind: true or false as a person set it; missing — on for the export of a stream, off for any other export.
export interface ExportGuide { remind?: boolean; filters: GuideFilter[]; steps: GuideStep[] }
// lastDay: the last day of the month to upload by. people: who is reminded; empty — everyone who may import.
export interface ReminderFile { schema: 1; kind: typeof reminderKind; lastDay: number; people: string[]; exports: Record<string, ExportGuide> }
export const emptyReminder = (): ReminderFile => ({ schema: 1, kind: reminderKind, lastDay: defaultLastDay, people: [], exports: {} })
export const emptyGuide = (): ExportGuide => ({ filters: [], steps: [] })

const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : ''
export const isLastDay = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 28
const isExportId = (id: string) => /^[\w-]{1,80}$/.test(id) && id !== '__proto__'

export function cleanGuide(value: unknown): ExportGuide {
  const entry = record(value) ?? {}
  const filters = (Array.isArray(entry.filters) ? entry.filters : []).map((item) => { const row = record(item) ?? {}; return { field: text(row.field, maxCell), condition: text(row.condition, maxCell), value: text(row.value, maxCell) } }).filter((row) => row.field || row.value).slice(0, maxFilters)
  return { ...(typeof entry.remind === 'boolean' ? { remind: entry.remind } : {}), filters, steps: cleanSteps(entry.steps) }
}
// Anything that is not the file is refused as a whole; a wrong part of it is left out or takes its default.
export function parseReminder(source: string): ReminderFile {
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw new Error(`${reminderFile} is not valid JSON.`) }
  const input = record(raw), list = record(input?.exports)
  if (!input || input.schema !== 1 || input.kind !== reminderKind || !list) throw new Error(`${reminderFile} is not a Windchill reminder file (schema 1).`)
  const entries = Object.entries(list).filter(([id]) => isExportId(id))
  if (entries.length > maxExports) throw new Error(`${reminderFile} holds more than ${maxExports} exports.`)
  return { schema: 1, kind: reminderKind, lastDay: isLastDay(input.lastDay) ? input.lastDay : defaultLastDay, people: cleanPeople(input.people), exports: Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)).map(([id, value]) => [id, cleanGuide(value)])) }
}
export const serializeReminder = (file: ReminderFile) => `${JSON.stringify(parseReminder(JSON.stringify(file)), null, 2)}\n`
const safeParse = (value: string | null) => { if (!value) return null; try { return parseReminder(value) } catch { return null } }
// GIT-17: two saves meanwhile are joined by export; the last day and the people each take the save that changed them.
export const mergeReminderText: Merge = (baseText, mineText, theirsText, mineLater) => {
  const base = safeParse(baseText), mine = safeParse(mineText), theirs = safeParse(theirsText)
  if (!mine || !theirs) return cannotMerge(mineText, theirsText)
  const parts = (file: ReminderFile) => ({ lastDay: file.lastDay, people: file.people }) as Record<string, unknown>
  const head = mergeKeyed(base && parts(base), parts(mine), parts(theirs), mineLater) as Pick<ReminderFile, 'lastDay' | 'people'>
  try { return serializeReminder({ ...mine, ...head, exports: mergeKeyed(base?.exports ?? null, mine.exports, theirs.exports, mineLater) }) } catch (failure) { return cannotJoin(failure) }
}
export const picturesOf = (file: ReminderFile) => stepPictures(Object.values(file.exports).map((guide) => guide.steps))

// CON-273: is the export of this month here? By the day (UTC) its results were last uploaded, here or by anyone in Git.
export type UploadState = 'off' | 'uploaded' | 'due' | 'late'
export function uploadState(on: boolean, uploadedAt: string | undefined, today: string, lastDay: number): UploadState {
  if (uploadedAt && uploadedAt.slice(0, 7) >= today.slice(0, 7)) return 'uploaded'
  return !on ? 'off' : Number(today.slice(8, 10)) > lastDay ? 'late' : 'due'
}
export const remindsFor = (guide: ExportGuide | undefined, ofStream: boolean) => guide?.remind ?? ofStream
// CON-274: reminded — the people chosen, else everyone who may import (the caller checks the right).
export const isReminded = (people: readonly string[], me: string) => { const own = cleanPeople([me])[0]?.toLowerCase(); return !people.length || (Boolean(own) && people.some((name) => name.toLowerCase() === own)) }

// CON-277: the day of the newest document of an export, and whether the file looks like an old one: nothing in it is
// dated in the month before today's or later. '' without a date column or a readable date.
export function newestDocument(rows: readonly Record<string, unknown>[], columns: string[], today: string): string {
  const column = dateColumn(columns)
  if (!column) return ''
  const end = Date.parse(`${today}T23:59:59Z`)
  let newest = -Infinity
  for (const row of rows) { const cell = row[column], at = typeof cell === 'string' ? parseExportDate(cell) : undefined; if (at !== undefined && at <= end && at > newest) newest = at }
  return Number.isFinite(newest) ? new Date(newest).toISOString().slice(0, 10) : ''
}
export const looksOld = (newest: string, today: string) => Boolean(newest) && newest.slice(0, 7) < previousMonth(today.slice(0, 7))
