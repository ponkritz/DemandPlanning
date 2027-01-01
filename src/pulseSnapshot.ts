import { previousMonth } from './monthMath.ts'

// PSN-01…PSN-08 The monthly snapshot of Pulse Check: one file per month, pulse-snapshots/<YYYY-MM>.json in the Git data
// repository, written once and never replaced. It holds finished tables (texts and numbers as they were shown), not the
// inputs, so that a later fetch, setting or formula changes nothing in it. This module is pure: the format, its strict
// reader, the month that is due and what a snapshot waits for (tests/pulse-snapshot.test.mjs).
export const snapshotFolderName = 'pulse-snapshots', snapshotKind = 'pulse-snapshot'
export const snapshotDay = 15
export const snapshotPath = (month: string) => `${snapshotFolderName}/${month}.json`
export const snapshotMonthOf = (name: string) => /^(\d{4}-(?:0[1-9]|1[0-2]))\.json$/.exec(name)?.[1]

export type SnapshotCell = string | number | null
export interface SnapshotColumn { label: string; type?: 'number' | 'date' | 'link' }
export interface SnapshotTable { id: string; tab: string; title: string; note?: string; columns: SnapshotColumn[]; rows: SnapshotCell[][] }
export interface PulseSnapshot { schema: 1; kind: typeof snapshotKind; month: string; savedAt: string; savedBy: string; notes: string[]; tables: SnapshotTable[] }

// PSN-01: the month whose snapshot is due on a day (UTC): the previous month from the 15th, before that the one before it.
export function dueMonth(today: string) {
  const last = previousMonth(today.slice(0, 7))
  return Number(today.slice(8, 10)) >= snapshotDay ? last : previousMonth(last)
}
const nextMonth = (month: string) => { const [year, at] = month.split('-').map(Number); return at === 12 ? `${year + 1}-01` : `${year}-${String(at + 1).padStart(2, '0')}` }
// The day a month's snapshot is taken from, and the first day after the month.
export const dueDay = (month: string) => `${nextMonth(month)}-${snapshotDay}`
export const monthEnd = (month: string) => `${nextMonth(month)}-01`

// PSN-03: what the snapshot of a month waits for — hours read from the 15th on, and release data read after the month ended.
export interface SnapshotSource { name: string; fetchedAt: string }
export interface SnapshotWait { name: string; fetchedAt: string; hours?: true }
export function waitingFor(month: string, hours: SnapshotSource, streams: readonly SnapshotSource[]): SnapshotWait[] {
  const older = (source: SnapshotSource, day: string) => !Number.isFinite(Date.parse(source.fetchedAt)) || new Date(source.fetchedAt).toISOString().slice(0, 10) < day
  return [...(older(hours, dueDay(month)) ? [{ ...hours, hours: true as const }] : []), ...streams.filter((source) => older(source, monthEnd(month))).map(({ name, fetchedAt }) => ({ name, fetchedAt }))]
}
// Whether the app saves it by itself now: at once when it waits for nothing; from the 20th also with older release data
// (named in the snapshot). Hours that are too old, and a source without any data here, are always waited for: what is saved
// cannot be corrected. Someone who may can save it by hand at any time.
export const graceDay = 20
export function savesBy(month: string, today: string, waits: readonly SnapshotWait[]) {
  return !waits.length || (today >= `${nextMonth(month)}-${graceDay}` && waits.every((wait) => !wait.hours && wait.fetchedAt))
}

// PSN-09: the pages a snapshot holds, chosen for everyone (pulse-snapshots/setup.json): the parts of Pulse Check and Team
// Capacity below, a records page, or a shared On-Demand page ("page:<id>"). Without the file: every part below.
export interface SnapshotPage { key: string; name: string }
export const snapshotParts: SnapshotPage[] = [
  { key: 'releases', name: 'Releases' }, { key: 'work', name: 'Work closed and opened' }, { key: 'utilization', name: 'Utilization' },
  { key: 'members', name: 'Team members' }, { key: 'gaps', name: 'Time Writing gaps' }, { key: 'ongoing', name: 'Ongoing activities' },
]
export const snapshotRecords: SnapshotPage[] = [{ key: 'risks', name: 'Risks' }, { key: 'improvements', name: 'Improvements' }, { key: 'initiatives', name: 'AI Initiatives' }]
// PSN-09, PSN-10: a page of the snapshot is named as in the menu: group → page → tab, with the part of a tab that two of them
// come from. `place` gives the group and the page of the menu (undefined: not found, then the name saved with it).
const snapshotTabs: Record<string, { page: string; tab: string }> = {
  releases: { page: 'pulse', tab: 'Releases' }, work: { page: 'pulse', tab: 'Last month (work closed and opened)' }, utilization: { page: 'teamcapacity', tab: 'Utilization' },
  members: { page: 'teamcapacity', tab: 'Team members' }, gaps: { page: 'pulse', tab: 'Last month (Time Writing gaps)' }, ongoing: { page: 'pulse', tab: 'Ongoing activities' },
}
export type SnapshotPlace = (page: string) => { group: string; page: string } | undefined
export function snapshotName(key: string, saved: string, place: SnapshotPlace) {
  const part = snapshotTabs[key], at = place(part?.page ?? key)
  return at ? [at.group, at.page, part?.tab].filter(Boolean).join(' → ') : saved
}
// The first snapshots named their pages by the part only ("Team members"): shown with the full name too.
const firstTabs: Record<string, string> = { Releases: 'releases', Work: 'work', Utilization: 'utilization', 'Team members': 'members', Gaps: 'gaps', Ongoing: 'ongoing' }
export function snapshotTabName(table: Pick<SnapshotTable, 'id' | 'tab'>, place: SnapshotPlace) {
  if (table.tab.includes(' → ')) return table.tab
  const added = snapshotRecords.some((page) => page.key === table.id) || table.id.startsWith('page-')
  const key = added ? table.id.replace(/^page-/, 'page:') : firstTabs[table.tab]
  return key ? snapshotName(key, table.tab, place) : table.tab
}
export const snapshotSetupPath = `${snapshotFolderName}/setup.json`, maxSnapshotPages = 40
const isPageKey = (key: string) => [...snapshotParts, ...snapshotRecords].some((page) => page.key === key) || /^page:[a-z0-9][a-z0-9-]{0,79}$/.test(key)
export const serializeSnapshotSetup = (pages: readonly SnapshotPage[]) => `${JSON.stringify({ schema: 1, kind: 'pulse-snapshot-setup', pages: pages.map(({ key, name }) => ({ key, name })) }, null, 2)}\n`
export function parseSnapshotSetup(source: string | null | undefined): SnapshotPage[] {
  if (source == null || !source.trim()) return snapshotParts
  const refuse = (why: string) => new Error(`${snapshotSetupPath} cannot be used: ${why}.`)
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw refuse('it is not valid JSON') }
  const input = record(raw), pages = input?.pages
  if (!input || input.schema !== 1 || input.kind !== 'pulse-snapshot-setup' || !Array.isArray(pages) || !pages.length || pages.length > maxSnapshotPages) throw refuse('its list of pages cannot be read')
  const read = pages.map((entry): SnapshotPage => { const page = record(entry); if (!page || !text(page.key) || !isPageKey(page.key) || !text(page.name)) throw refuse('a page of its list cannot be read'); return { key: page.key, name: page.name } })
  return read.filter((page, at) => read.findIndex((entry) => entry.key === page.key) === at)
}

export const serializeSnapshot = (snapshot: PulseSnapshot) => `${JSON.stringify(snapshot)}\n`

// PSN-06: read strictly — a file that is not the snapshot of its month is refused as a whole with the reason.
const limits = { tables: 200, columns: 80, rows: 50_000, text: 10_000 }
const types = ['number', 'date', 'link']
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const text = (value: unknown, max = 300): value is string => typeof value === 'string' && value.length <= max
export function parseSnapshot(source: string, month: string): PulseSnapshot {
  const file = snapshotPath(month), refuse = (why: string) => new Error(`${file} cannot be shown: ${why}.`)
  let raw: unknown
  try { raw = JSON.parse(source) } catch { throw refuse('it is not valid JSON') }
  const input = record(raw)
  if (!input || input.schema !== 1 || input.kind !== snapshotKind) throw refuse('it is not a Pulse Check snapshot')
  if (input.month !== month) throw refuse('it is the snapshot of another month')
  if (!text(input.savedAt) || !Number.isFinite(Date.parse(input.savedAt)) || !text(input.savedBy) || !Array.isArray(input.notes) || !input.notes.every((note) => text(note, limits.text))) throw refuse('who saved it and when cannot be read')
  if (!Array.isArray(input.tables) || !input.tables.length || input.tables.length > limits.tables) throw refuse('its tables cannot be read')
  const tables = input.tables.map((value): SnapshotTable => {
    const table = record(value)
    if (!table || !text(table.id) || !text(table.tab) || !text(table.title) || (table.note !== undefined && !text(table.note, limits.text)) || !Array.isArray(table.columns) || !table.columns.length || table.columns.length > limits.columns || !Array.isArray(table.rows) || table.rows.length > limits.rows) throw refuse('a table cannot be read')
    const columns = table.columns.map((entry): SnapshotColumn => {
      const column = record(entry)
      if (!column || !text(column.label) || (column.type !== undefined && !types.includes(column.type as string))) throw refuse(`a column of ${table.title} cannot be read`)
      return { label: column.label, ...(column.type ? { type: column.type as SnapshotColumn['type'] } : {}) }
    })
    const rows = table.rows as unknown[]
    if (!rows.every((row) => Array.isArray(row) && row.length === columns.length && row.every((cell) => cell === null || text(cell, limits.text) || (typeof cell === 'number' && Number.isFinite(cell))))) throw refuse(`a row of ${table.title} cannot be read`)
    return { id: table.id, tab: table.tab, title: table.title, ...(table.note ? { note: table.note as string } : {}), columns, rows: rows as SnapshotCell[][] }
  })
  return { schema: 1, kind: snapshotKind, month, savedAt: input.savedAt, savedBy: input.savedBy, notes: input.notes as string[], tables }
}
