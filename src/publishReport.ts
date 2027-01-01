import { hiddenFigure } from './onDemand.ts'
import type { PublishedFile } from './publishData.ts'

// PUB-01…PUB-15 Publishing a report page (Team Capacity, a stream's Release page,
// Backlog Health) as an interactive HTML file of the kind 'page': what the page shows when Publish now is
// pressed — its KPI tiles and its tables — cut by the publisher's choice for people's figures. Kept free of React and of
// the DOM so that every rule is tested on its own (tests/publish-report.test.mjs); src/publishCollect.ts reads the page,
// the viewer (src/standalone/) draws the result.

// A cell as published: text, a number, or a date as ISO text (a Date never reaches the JSON as an object).
export type ReportCell = string | number | null
// PUB-05: a tile — its label and its value as shown; a two-count tile (MetricPair) with both halves.
export interface PublishedTile { label: string; value: string; parts?: { label: string; value: string }[] }
// PUB-04, PUB-15: a table — its name, its columns (label and alignment), its rows and its Total row; all: the rows the
// table had before its own search and column filters (for "{n} of {m} rows").
export interface PublishedTable { name: string; columns: { label: string; align?: 'left' | 'right' | 'center' }[]; rows: ReportCell[][]; total?: ReportCell[]; all: number }
// group: the page's menu group ("Team insights", "Release Details", …); month: the top-bar month where the page uses it.
export interface PublishedReport { group: string; month?: string; tiles: PublishedTile[]; tables: PublishedTable[]; people?: PeopleChoices }

// ---- what the page collected (src/publishCollect.ts) ----
// people (PUB-07): 'rows' — each row is one team member (Team workload): the rows are dropped under Totals only, the
// Total row kept, its people = the rows; 'one' — the rows are one person's (Team member Time Writing): left out under
// Totals only. A hand-built table (PUB-15) marks each row instead: person (one team member) or a group with its people.
export interface CollectedRow { cells: ReportCell[]; person?: boolean; people?: number }
export interface CollectedTable { name: string; columns: PublishedTable['columns']; rows: CollectedRow[]; total?: ReportCell[]; totalPeople?: number; all: number; people?: 'rows' | 'one'; filters: string[]; personFilter?: boolean }
// A tile; people: the number of distinct people its figures come from (a per-person tile, PUB-07), else not per person.
export interface CollectedTile extends PublishedTile { people?: number }
export interface CollectedPage { tiles: CollectedTile[]; tables: CollectedTable[] }
// PUB-11: a filter of the page as set — person: its values are team members' names (PUB-09: not written under Totals only).
export interface PageFilter { label: string; values: string[]; person?: boolean }
export function readPageFilters(raw: unknown): PageFilter[] {
  return Array.isArray(raw) ? raw.filter((entry) => entry && typeof entry === 'object' && typeof (entry as PageFilter).label === 'string' && Array.isArray((entry as PageFilter).values)).map((entry) => { const filter = entry as PageFilter; return { label: filter.label, values: filter.values.filter((value): value is string => typeof value === 'string'), ...(filter.person ? { person: true } : {}) } }).filter((filter) => filter.values.length) : []
}
// PUB-09: "Team member: 2 people chosen" under Totals only, the names with By team member.
export const pageFilterText = (filter: PageFilter, names: boolean) => filter.person && !names ? `${filter.label}: ${filter.values.length} ${filter.values.length === 1 ? 'person' : 'people'} chosen` : `${filter.label}: ${filter.values.join(', ')}`

// PUB-08: the publisher's choice for people's figures — names: By team member, with names (else Totals only); hideSmall:
// Hide figures from fewer than 3 people. The safe choices are the default (UI-STANDARDS §12).
export interface PeopleChoices { names: boolean; hideSmall: boolean }
export const safePeopleChoices: PeopleChoices = { names: false, hideSmall: true }
export const minPeople = 3
export const hiddenText = hiddenFigure
export function readPeopleChoices(raw: unknown): PeopleChoices {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return { names: value.names === true, hideSmall: value.hideSmall !== false }
}
// Remembered per report page on this computer (local storage, never in Git), read strictly.
export const peopleChoicesKey = 'demand-planning-publish-people-choices-v1'
export function rememberedPeopleChoices(pageKey: string): PeopleChoices {
  try { const all = JSON.parse(localStorage.getItem(peopleChoicesKey) ?? '{}') as Record<string, unknown>; return readPeopleChoices(all && typeof all === 'object' && !Array.isArray(all) ? all[pageKey] : undefined) } catch { return { ...safePeopleChoices } }
}
export function rememberPeopleChoices(pageKey: string, choices: PeopleChoices) {
  try { const all = JSON.parse(localStorage.getItem(peopleChoicesKey) ?? '{}') as Record<string, unknown>; localStorage.setItem(peopleChoicesKey, JSON.stringify({ ...(all && typeof all === 'object' && !Array.isArray(all) ? all : {}), [pageKey]: readPeopleChoices(choices) })) } catch { /* not kept: the safe default next time */ }
}

// ---- the texts (PUB-06, PUB-08…PUB-10, PUB-13) ----
export const chartsNote = (page: string) => `Charts are not redrawn in this file: where a table on the page holds a chart's figures, that table is here. Open ${page} in the app for its charts and other figures.`
export const namesWarning = 'Named team members’ figures. This file contains the figures of named team members: anyone who receives it can read each person’s figures, also people who may not see this page in the app.'
export const otherNamesNote = 'Names in the other tables (e.g. Assigned to) are published as shown.'
export const smallHiddenNote = `A figure from fewer than ${minPeople} people shows “${hiddenText}” instead of its value: those figures are not in this file.`
export const smallShownNote = `Figures from fewer than ${minPeople} people are not hidden in this file.`
export const leftOutNote = (table: string) => `${table} is left out: it shows figures per team member and has no Total row (Totals only).`
export const leftOutRowsNote = (table: string) => `${table} is left out: it shows figures per team member (Totals only).`
export const peopleText = (choices: PeopleChoices) => choices.names ? 'People’s figures: by team member, with names.' : `People’s figures: totals only; figures from fewer than ${minPeople} people ${choices.hideSmall ? 'hidden' : 'not hidden'}.`
// PUB-07, PUB-08: the page shows figures per person — the group is offered.
export const hasPeople = (page: CollectedPage) => page.tiles.some((tile) => tile.people !== undefined) || page.tables.some((table) => table.people || table.rows.some((row) => row.person || row.people !== undefined))

// A table's filter as published (PUB-09): a filter on the person column is written without the names under Totals only.
const filterText = (table: CollectedTable, names: boolean) => table.filters.length ? (!names && table.personFilter ? [...table.filters.filter((entry) => !entry.startsWith('Team member')), 'Team member: filtered'] : table.filters) : []

// PUB-09, PUB-10, PUB-15: one table cut by the choices; null — left out (with the note why).
function cutTable(table: CollectedTable, choices: PeopleChoices, notes: string[]): PublishedTable | null {
  const totalsOnly = !choices.names, hide = totalsOnly && choices.hideSmall
  const blank = (cells: ReportCell[]) => cells.map((cell, index) => index === 0 ? cell : hiddenText)
  if (totalsOnly && table.people === 'one') { notes.push(leftOutNote(table.name)); return null }
  if (totalsOnly && table.people === 'rows') {
    if (!table.total) { notes.push(leftOutNote(table.name)); return null }
    const people = table.totalPeople ?? table.rows.length
    const label = table.total.findIndex((cell) => cell !== '' && cell !== null)
    return { name: table.name, columns: table.columns, rows: [], all: table.all, total: hide && people < minPeople ? table.total.map((cell, index) => index === label || cell === '' || cell === null ? cell : hiddenText) : table.total }
  }
  // A hand-built table (PUB-15): person rows dropped under Totals only, a group row of 1 or 2 people hidden.
  const rows = table.rows.filter((row) => !(totalsOnly && row.person)).map((row) => hide && row.people !== undefined && row.people < minPeople ? blank(row.cells) : row.cells)
  if (totalsOnly && table.rows.length && !rows.length && !table.total) { notes.push(leftOutRowsNote(table.name)); return null }
  const total = table.total && hide && table.totalPeople !== undefined && table.totalPeople < minPeople ? blank(table.total) : table.total
  return { name: table.name, columns: table.columns, rows, all: table.all, ...(total ? { total } : {}) }
}

// PUB-05, PUB-10: a tile cut by the choices — a per-person tile of 1 or 2 people shows the hidden text (its figures are
// not in the file).
function cutTile(tile: CollectedTile, choices: PeopleChoices): PublishedTile {
  const hide = !choices.names && choices.hideSmall && tile.people !== undefined && tile.people < minPeople
  return { label: tile.label, value: hide ? hiddenText : tile.value, ...(tile.parts ? { parts: tile.parts.map((part) => ({ label: part.label, value: hide ? hiddenText : part.value })) } : {}) }
}

// PUB-16: the page's own tiles, then each chosen tab's tiles and tables, named "{tab} — {name}" (in the order of the tabs).
export function mergeParts(page: CollectedPage, parts: { label: string; page: CollectedPage }[]): CollectedPage {
  return {
    tiles: [...page.tiles, ...parts.flatMap((part) => part.page.tiles.map((tile) => ({ ...tile, label: `${part.label} — ${tile.label}` })))],
    tables: [...page.tables, ...parts.flatMap((part) => part.page.tables.map((table) => ({ ...table, name: `${part.label} — ${table.name}` })))],
  }
}

// PUB-11: the id of a report page's file target (the chosen file remembered per page: the browser's file picker takes an
// id of letters, digits, _ and -, the desktop app [a-z0-9-] up to 40 characters). "report--" keeps it apart from the
// On-Demand page ids (made from a name, never with two hyphens in a row); the hash of the key keeps two keys apart whose
// letters are the same (a stream "S&S IT" and "S S IT").
export function reportTargetId(key: string): string {
  let hash = 0x811c9dc5
  for (const char of key) { hash ^= char.codePointAt(0)!; hash = Math.imul(hash, 0x01000193) >>> 0 }
  const slug = key.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '') || 'page'
  return `report--${slug}-${hash.toString(36)}`
}

// PUB-11: the published file of a report page.
export function cutReportPage(page: CollectedPage, { name, group, month, filters, publishedBy, now, at, choices = safePeopleChoices, scheduled = false, data = '' }: { name: string; group: string; month?: string; filters: PageFilter[]; publishedBy: string; now: Date; at: string; choices?: PeopleChoices; scheduled?: boolean; data?: string }): PublishedFile {
  const people = hasPeople(page)
  const chosen = people ? readPeopleChoices(choices) : safePeopleChoices
  const notes: string[] = []
  const tables = page.tables.map((table) => cutTable(table, chosen, notes)).filter((table): table is PublishedTable => Boolean(table))
  const tiles = page.tiles.map((tile) => cutTile(tile, chosen))
  const tableFilters = page.tables.flatMap((table) => filterText(table, chosen.names).map((entry) => `${table.name} — ${entry}`))
  const cut = [...(month ? [`Month: ${month}`] : []), ...filters.map((filter) => pageFilterText(filter, chosen.names)), ...tableFilters]
  const rows = tables.reduce((sum, table) => sum + table.rows.length, 0), all = page.tables.reduce((sum, table) => sum + table.all, 0)
  const lines = [...(data ? [data] : []), ...notes, chartsNote(name), ...(people ? [peopleText(chosen), chosen.names ? namesWarning : chosen.hideSmall ? smallHiddenNote : smallShownNote] : []), otherNamesNote]
  const report: PublishedReport = { group, ...(month ? { month } : {}), tiles, tables, ...(people ? { people: chosen } : {}) }
  return { schema: 1, kind: 'page', name, description: '', meta: { by: publishedBy, at, atIso: now.toISOString(), cut, rows, all, notes: lines, ...(scheduled ? { scheduled } : {}) }, sources: [], charts: false, page: report }
}

// PUB-12: the counts of the pop-up's warning and the Background job's result.
export const reportCounts = (file: PublishedFile) => ({ tables: file.page?.tables.length ?? 0, rows: file.page?.tables.reduce((sum, table) => sum + table.rows.length, 0) ?? 0, tiles: file.page?.tiles.length ?? 0 })
export const reportSummary = (file: PublishedFile) => { const { tables, rows, tiles } = reportCounts(file); return `${tables} table${tables === 1 ? '' : 's'}, ${rows} row${rows === 1 ? '' : 's'}, ${tiles} tile${tiles === 1 ? '' : 's'}` }

// The viewer reads a 'page' file back strictly: anything not of the shape is dropped.
const cellOf = (value: unknown): ReportCell => typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' ? value.slice(0, 2000) : null
export function readReport(raw: unknown): PublishedReport | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  const text = (entry: unknown) => typeof entry === 'string' ? entry : ''
  const tiles = Array.isArray(value.tiles) ? value.tiles.filter((tile) => tile && typeof tile === 'object').map((tile) => { const entry = tile as Record<string, unknown>; return { label: text(entry.label), value: text(entry.value), ...(Array.isArray(entry.parts) ? { parts: entry.parts.slice(0, 2).map((part) => ({ label: text((part as Record<string, unknown>)?.label), value: text((part as Record<string, unknown>)?.value) })) } : {}) } }) : []
  const align = (entry: unknown): 'left' | 'right' | 'center' | undefined => entry === 'right' || entry === 'center' || entry === 'left' ? entry : undefined
  const tables = Array.isArray(value.tables) ? value.tables.filter((table) => table && typeof table === 'object').map((table) => {
    const entry = table as Record<string, unknown>
    const columns = Array.isArray(entry.columns) ? entry.columns.map((column) => { const field = (column ?? {}) as Record<string, unknown>; const side = align(field.align); return { label: text(field.label), ...(side ? { align: side } : {}) } }) : []
    const row = (cells: unknown) => Array.isArray(cells) ? columns.map((_, index) => cellOf(cells[index])) : columns.map(() => null)
    return { name: text(entry.name), columns, rows: Array.isArray(entry.rows) ? entry.rows.map(row) : [], ...(Array.isArray(entry.total) ? { total: row(entry.total) } : {}), all: typeof entry.all === 'number' ? entry.all : 0 }
  }) : []
  return { group: text(value.group), ...(typeof value.month === 'string' ? { month: value.month } : {}), tiles, tables, ...(value.people && typeof value.people === 'object' ? { people: readPeopleChoices(value.people) } : {}) }
}
