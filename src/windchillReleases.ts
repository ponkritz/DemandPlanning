import { inDays, utcMonthKey, type DayRange } from './businessTime.ts'
import { modelReleaseDepth, modelReleaseDepths, normalizeVersion, type ModelFolderFilter } from './releaseSource.ts'
import { windchillCell } from './windchillViews.ts'

// Releases in a Windchill export. Preferred source: the **Location** column (the document's folder path), whose folder
// names follow a few fixed shapes — the release name and number in one folder ("/Products/Remote Diagnostics 1.6/DHF")
// or in two ("/Remote Diagnostics/1.6/") — so a release is read from the deepest folder that holds a version
// (releaseFromLocation). Fallback: the document Name, which holds the release name(s), the release number(s) and then the
// document name, with any delimiters ("Remote Diagnostics 1.6 Verification Report", "Sample Portal - v12.1 -
// Test Plan", "DemoLink_R3.2_SRS"). A name or folder can be "clubbed" over several releases, name + number pairs one
// after the other: "Ser1 Rel1_Ser2 Rel2_Test Plan" or "Viewer 1.6 & 1.7 SRS". A clubbed name is ONE release, kept as
// written ("Ser1 Rel1_Ser2 Rel2", number "Rel1 + Rel2"), counted once; its parts are kept for information. Every
// version in the text ends a part: its name is the text since the previous version (or the start); a version with
// no name before it (the "& 1.7") takes the previous part's name; the text after the last version is the document name. A version is two
// or more numbers joined by dots (1.6, 12.1.0.3), optionally after "v", "ver", "version", "R", "Rel" or "Release"; a
// single number counts only after one of those words ("Release 5", "rel2"); a version in brackets ("(v2)") is the
// document's revision and is skipped. Delimiters around names and versions
// (space, - _ | / : ; , + & "and", brackets) are dropped. The unique releases are name + number, ignoring case and
// spaces in the name and trailing zero parts in the number (3.1 = 3.1.0).
export interface DocumentRelease { name: string; release: string; raw: string; document: string; span: string }
export interface ReleasePart { name: string; release: string; raw: string }
export interface WindchillRelease { key: string; name: string; release: string; clubbed: boolean; parts: ReleasePart[]; documents: { name: string; row: Record<string, unknown> }[]; latest: string; latestAt?: number; months: string[]; locations: string[]; project?: boolean }
export type ReleaseSource = 'location' | 'name'
export interface LocationRelease { name: string; release: string; folder: string; clubbed: boolean; parts: ReleasePart[]; project?: boolean }
export interface UniqueLocation { location: string; count: number; releases: LocationRelease[] }

const sep = String.raw`[\s_\-|/:;,+&([{]`
const prefix = String.raw`(?:v|ver\.?|version|r|rel\.?|release)[\s_.:-]*`
const versionToken = new RegExp(String.raw`(^|(?<!${sep})${sep}+)(?:${prefix})?(\d+(?:\.\d+)+)(?![\d.]*\d)|(^|(?<!${sep})${sep}+)${prefix}(\d+)(?![\d.])`, 'gi')
// The separators and the word "and" off both ends, in one pass from each end: a cell of an export is outside text, so
// its length must not decide how long the reading takes.
const leadSeparator = /[\s_\-|/:;,.+&()[\]{}]/, tailSeparator = /[\s_\-|/:;,.+&([{]/, wordChar = /[a-z0-9]/i
export function trimSeparators(text: string) {
  const andAt = (at: number) => text.slice(at, at + 3).toLowerCase() === 'and' && !wordChar.test(text[at - 1] ?? '') && !wordChar.test(text[at + 3] ?? '')
  let from = 0, to = text.length
  for (;;) { if (from < to && leadSeparator.test(text[from])) from += 1; else if (to - from >= 3 && andAt(from)) from += 3; else break }
  for (;;) { if (to > from && tailSeparator.test(text[to - 1])) to -= 1; else if (to - from >= 3 && andAt(to - 3)) to -= 3; else break }
  return text.slice(from, to).replace(/\s+/g, ' ').trim()
}

// Every release a document name names, in order, with the document name (the text after the last version).
export function releasesFromDocumentName(text: string): DocumentRelease[] {
  const value = text.replace(/\s+/g, ' ').trim()
  const found: { name: string; release: string; raw: string }[] = []
  let from = 0, end = 0
  for (const match of value.matchAll(versionToken)) {
    const lead = match[1] ?? match[3] ?? '', release = match[2] ?? match[4], at = match.index + lead.length
    // The version as written (prefix included: "rel1", "R3.2", "v12.1"), kept as is for the Location source.
    const raw = match[0].slice(lead.length)
    // A version in brackets is the document's revision ("DHF Index (v2)"), not a release.
    if (/[([{]\s*$/.test(lead) && /^\s*[)\]}]/.test(value.slice(match.index + match[0].length))) continue
    const name = trimSeparators(value.slice(from, at)) || found.at(-1)?.name || ''
    if (name) found.push({ name, release, raw })
    from = end = match.index + match[0].length
  }
  const document = trimSeparators(value.slice(end))
  // span: the text up to the last version, as written — the identity of a clubbed name.
  const span = trimSeparators(value.slice(0, end))
  return found.map((entry) => ({ ...entry, document, span }))
}
// A clubbed text (several name + version parts) as one release, kept as written; a single part as itself.
export function oneRelease(parts: ReleasePart[], span: string): { name: string; release: string; raw: string; clubbed: boolean; parts: ReleasePart[] } | undefined {
  if (!parts.length) return undefined
  if (parts.length === 1) return { ...parts[0], clubbed: false, parts }
  return { name: span, release: parts.map((part) => part.release).join(' + '), raw: parts.map((part) => part.raw).join(' + '), clubbed: true, parts }
}
// The first release of a document name (kept for single-release callers).
export const releaseFromDocumentName = (text: string): DocumentRelease | undefined => releasesFromDocumentName(text)[0]

// The column holding the folder path: "Location" if the export has it, else the first column naming a location, folder or path.
export function locationColumn(columns: string[]) {
  return columns.find((column) => column.trim().toLowerCase() === 'location') ?? columns.find((column) => /location|folder|path/i.test(column))
}
const pureVersion = /^(?:v|ver\.?|version|r|rel\.?|release)?[\s_.:-]*(\d+(?:\.\d+)*)$/i
// The release a folder path names: from the deepest folder that holds a version — the name and version in one folder
// ("Remote Diagnostics 1.6"), a clubbed folder ("Ser1 Rel1_Ser2 Rel2", "Viewer 1.6 & 1.7": one release as written), or
// a folder that is only a version under the folder that is the name ("Remote Diagnostics/1.6", "DemoLink/R3.2"). The
// folders after it (the document type, "DHF", "Test Reports") are ignored. The release number is kept exactly as the
// folder writes it ("R3.2", "rel1", "1.6.0"): different texts are different releases. Empty when no folder holds a version.
export function releasesFromLocation(location: string): LocationRelease[] {
  const folders = location.split(/[\\/]+/).map((folder) => folder.trim()).filter(Boolean)
  for (let index = folders.length - 1; index >= 0; index -= 1) {
    const folder = folders[index], path = () => folders.slice(0, index + 1).join('/')
    const bare = pureVersion.exec(folder)
    if (bare && /\d/.test(bare[1])) {
      const parent = folders[index - 1]
      if (parent && !pureVersion.test(parent) && !releasesFromDocumentName(parent).length) { const part = { name: trimSeparators(parent), release: folder, raw: folder }; return [{ ...part, folder: path(), clubbed: false, parts: [part] }] }
      continue
    }
    const found = releasesFromDocumentName(folder)
    const one = oneRelease(found.map((entry) => ({ name: entry.name, release: entry.raw, raw: entry.raw })), found[0]?.span ?? folder)
    if (one) return [{ name: one.name, release: one.release, folder: path(), clubbed: one.clubbed, parts: one.parts }]
  }
  return []
}
export const releaseFromLocation = (location: string): LocationRelease | undefined => releasesFromLocation(location)[0]
// ECP (CON-83): a Location reads "Parent folder/Project number Project name/Phase/…"; each release is the second folder,
// "<project number> <project name>", whatever the name, and every document anywhere under it belongs to it. Leading
// slashes do not count ("/Projects/PJ-1234 Name/DHF" and "Projects/PJ-1234 Name/DHF" → PJ-1234, Name). The number is the
// folder's first word when it holds a digit ("PJ-1234", "pj_77" → PJ-77, "123456"); a folder without one is a name only.
const project = /^(PJ[-_ ]?\d+)[\s_:.-]*(.*)$/i
const projectParts = (folder: string) => {
  const pj = project.exec(folder)
  if (pj) return { name: pj[2].trim(), release: pj[1].toUpperCase().replace(/^PJ[-_ ]?/, 'PJ-') }
  const [first = '', ...rest] = folder.split(/\s+/)
  return /\d/.test(first) ? { name: rest.join(' ').replace(/^[\s_:.-]+/, '').trim(), release: first.replace(/[\s_:.-]+$/, '') } : { name: folder, release: '' }
}
export function projectFromLocation(location: string, level = 2): LocationRelease | undefined {
  const segments = location.split(/[\\/]+/).map((segment) => segment.trim()).filter(Boolean)
  const at = Number.isInteger(level) && level >= 1 ? level : 2
  const folder = segments[at - 1] ?? ''
  if (!folder) return undefined
  const { name, release } = projectParts(folder)
  return { name, release, folder: `${/^[\\/]/.test(location.trim()) ? '/' : ''}${segments.slice(0, at).join('/')}`, clubbed: false, parts: [{ name, release, raw: folder }], project: true }
}
// CMR-04, CMR-05 (Content / Model Releases): a Location ".../<group folder>/<model folder>/[<sub folder>]/…" of the
// S&S IT export. The folder at the set level (the path split on "/" or "\\", a leading "/" not counted, each folder's inner
// spaces collapsed and outer spaces removed, CMR-15) must equal one of the group folder names, ignoring letter case only — no partial name, no wildcard. The
// release is the model folder directly below it, named as written; a sub folder of the model folder is its release
// number (a leading v / ver / version / R / Rel / Release and spaces dropped when a digit follows: "v2.0" = "2.0";
// trailing zeros count), folders deeper than the sub folder belong to the sub folder's release, and a document directly
// in the model folder is the release without a number. A document directly in the group folder is a counted row that is
// not a release. undefined: the row is not the stream's (no Location, too few folders, another folder name).
// CMR-20: with the depth (filter.depth, 1 by default) the model (release) folder is that many folders below the group
// folder; the folders between are grouping folders (e.g. a product line or a year), kept in grouping ("Line A") but not
// part of the release; the sub folder below the release folder is its number. A document in the group folder or in a
// grouping folder is a counted row that is not a release.
export interface ModelFolderHit { group: string; model?: string; number?: string; grouping?: string }
export function modelReleaseNumber(folder: string) {
  const text = folder.trim()
  const bare = text.replace(/^(?:version|release|ver|rel|v|r)[\s._:-]*(?=\d)/i, '')
  return /\d/.test(bare) ? bare.replace(/\s+/g, '') : text
}
// CMR-15: the folders of a Location as compared — split on "/" or "\\" (as releasesFromLocation), each folder's inner
// spaces (non-breaking ones too) collapsed to one and its outer spaces removed.
export const locationFolders = (location: string) => location.split(/[\\/]+/).map(folderName).filter(Boolean)
export const folderName = (text: string) => text.replace(/[\s\u00a0\u200b\ufeff]+/g, ' ').trim()
export function modelFolderMatch(location: string, filter: ModelFolderFilter | undefined): ModelFolderHit | undefined {
  if (!filter?.folders.length || !Number.isInteger(filter.level) || filter.level < 1) return undefined
  const segments = locationFolders(location)
  const folder = segments[filter.level - 1]
  if (!folder) return undefined
  const group = filter.folders.find((name) => folderName(name).toLowerCase() === folder.toLowerCase())
  if (!group) return undefined
  const depth = modelReleaseDepth(filter.depth)
  const grouping = segments.slice(filter.level, filter.level + depth - 1).join('/')
  const model = segments[filter.level + depth - 1], sub = segments[filter.level + depth]
  return { group: folderName(group), ...(grouping ? { grouping } : {}), ...(model ? { model } : {}), ...(model && sub ? { number: modelReleaseNumber(sub) } : {}) }
}
// Without a Location, a document named "PJ-<number> <name> …" still names its project (CON-83).
const projectFromName = (text: string): LocationRelease | undefined => project.test(text.trim()) ? projectFromLocation(`-/${text.trim()}`) : undefined
// Every distinct Location value with its document count and the release read from it, most documents first.
export function uniqueLocations(rows: Record<string, unknown>[], column: string): UniqueLocation[] {
  const counts = new Map<string, number>()
  for (const row of rows) { const location = windchillCell(row, column).trim(); if (location) counts.set(location, (counts.get(location) ?? 0) + 1) }
  return [...counts].map(([location, count]) => ({ location, count, releases: releasesFromLocation(location) })).sort((a, b) => b.count - a.count || a.location.localeCompare(b.location))
}

// The column holding the document names: "Name" if the export has it, else the first column whose name contains "name".
export function documentNameColumn(columns: string[]) {
  return columns.find((column) => column.trim().toLowerCase() === 'name') ?? columns.find((column) => /name/i.test(column) && !/organi[sz]ation|context|creator|modifier/i.test(column)) ?? columns.find((column) => /title/i.test(column)) ?? columns[0] ?? ''
}
// Whether that column only is a guess: no column is named like a name (the page says which column is read).
export const nameColumnGuessed = (columns: string[]) => Boolean(columns.length) && !/name/i.test(documentNameColumn(columns))
// CMR-17: the column that dates the documents (S&S IT, ECP and Content / Model Releases alike): a column named "Last
// Modified" first; else the first modified, released or date column that is not a person or flag column ("Modified By",
// "Creator", "Modifier", "… User"); else the first column named like one of those, as before.
const personColumn = /\bby\b|creator|modifier|user/i
export function dateColumn(columns: string[]) {
  return columns.find((column) => /^\s*last\s+modified\b/i.test(column) && !personColumn.test(column))
    ?? columns.find((column) => /last modified|modified|released|date/i.test(column) && !personColumn.test(column))
    ?? columns.find((column) => /last modified|modified|released|date/i.test(column))
}
const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
// A date as a Windchill export writes it, as a UTC timestamp: ISO (2026-10-01, 2026-10-01T09:15), day-month-year with
// the month as a word (27-Oct-2026, 27 Oct 2026 09:15, Oct 27, 2026), dotted (27.10.2026) or slashed (27/10/2026,
// 10/27/2026: the part above 12 is the day; when both could be the month, month/day/year is assumed), each with an
// optional time. Undefined when the text is not a date, so that it is never mistaken for one.
// A cell of a Windchill export for sorting and export (UI-11): a date as a Date (the wall-clock time written), else the text.
export function windchillDateValue(text: string): string | Date {
  if (!/\d/.test(text) || text.length > 40) return text
  const at = parseExportDate(text)
  if (at === undefined) return text
  const utc = new Date(at)
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds())
}
// NFR-11: the patterns are compiled once, not on every call; the export of a large Windchill export reads tens of
// thousands of dates, and compiling seven patterns per date froze the window for seconds.
// CMR-13: a time-zone marker after the time ("Z", "UTC", "GMT", "CET", "CEST", "+01:00", "UTC+1") is allowed and
// ignored — the date and time are read as written (wall clock, UTC, NAV-51), never shifted to another day.
// CMR-16: also an IANA name ("Etc/UTC", "Europe/Berlin"), "Coordinated Universal Time", an offset with a name
// ("+0000 UTC") and any of these in parentheses ("(UTC)") — read the same way, as written.
const zoneName = String.raw`(?:Z|(?:UTC|GMT|CET|CEST|MET|MEST|WET|WEST|EET|EEST|BST|IST|EST|EDT|CST|CDT|MST|MDT|PST|PDT|JST|KST|SGT|AEST|AEDT)(?:\s*[+-]\d{1,2}(?::?\d{2})?)?|[+-]\d{2}:?\d{2}|Coordinated\s+Universal\s+Time|(?:Etc|Europe|America|Asia|Africa|Australia|Pacific|Atlantic|Indian|Antarctica|Arctic)/[A-Za-z_]+(?:[+-]\d{1,2})?(?:/[A-Za-z_]+)?)`
const zoneOne = String.raw`(?:${zoneName}|\(\s*${zoneName}\s*\))`
const zone = String.raw`(?:\s*${zoneOne}(?:\s+${zoneOne})?)?`
// CMR-16: the time after a space, a "T" or " at " ("October 27, 2026 at 9:15 AM").
const clock = String.raw`(?:(?:,?\s+at\s+|,?[\sT]+)(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(?:(AM|PM))?)?${zone}`
// A leading weekday ("Thu", "Thursday,") is allowed before a date with the month as a word.
const weekday = String.raw`(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?`
const isoDate = new RegExp(String.raw`^(\d{4})-(\d{2})-(\d{2})${clock}$`, 'i')
const yearFirst = new RegExp(String.raw`^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})${clock}$`, 'i')
const dayMonthWord = new RegExp(String.raw`^${weekday}(\d{1,2})[-\s.]([A-Za-z]{3})[A-Za-z]*\.?[-\s.,]+(\d{4}|\d{2})${clock}$`, 'i')
const monthWordDay = new RegExp(String.raw`^${weekday}([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{1,2}),?\s+(\d{4})${clock}$`, 'i')
const javaDate = new RegExp(String.raw`^${weekday}([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?${zone}\s+(\d{4})$`, 'i')
const dayMonthDotted = new RegExp(String.raw`^(\d{1,2})([.-])(\d{1,2})\2(\d{4})${clock}$`, 'i')
const slashed = new RegExp(String.raw`^(\d{1,2})/(\d{1,2})/(\d{4}|\d{2})${clock}$`, 'i')
const parsedDates = new Map<string, number | undefined>()
export function parseExportDate(text: string): number | undefined {
  const value = text.trim()
  if (!value) return undefined
  if (parsedDates.has(value)) return parsedDates.get(value)
  const at = readExportDate(value)
  if (parsedDates.size >= 20000) parsedDates.clear()
  parsedDates.set(value, at)
  return at
}
function readExportDate(value: string): number | undefined {
  const time = (hours = '0', minutes = '0', seconds = '0') => [Number(hours), Number(minutes), Number(seconds)]
  const stamp = (year: number, month: number, day: number, parts: number[] = [0, 0, 0]) => {
    if (month < 1 || month > 12 || day < 1 || day > 31) return undefined
    const at = Date.UTC(year, month - 1, day, ...parts)
    return new Date(at).getUTCDate() === day ? at : undefined
  }
  const pm = (hours: string | undefined, marker: string | undefined) => { let h = Number(hours ?? 0); if (marker?.toUpperCase() === 'PM' && h < 12) h += 12; if (marker?.toUpperCase() === 'AM' && h === 12) h = 0; return String(h) }
  // A two-digit year ("10/1/26") is 20yy — only where a date is written with slashes or the month as a word.
  const year = (text: string) => text.length === 2 ? 2000 + Number(text) : Number(text)
  let m = isoDate.exec(value)
  if (m) return stamp(Number(m[1]), Number(m[2]), Number(m[3]), time(pm(m[4], m[7]), m[5], m[6]))
  // Year first with slashes or dots, or a one-digit month or day: 2026/10/01, 2026.10.01, 2026-10-1.
  m = yearFirst.exec(value)
  if (m) return stamp(Number(m[1]), Number(m[3]), Number(m[4]), time(pm(m[5], m[8]), m[6], m[7]))
  m = dayMonthWord.exec(value)
  if (m) { const month = monthNames.indexOf(m[2].toLowerCase()) + 1; return month ? stamp(year(m[3]), month, Number(m[1]), time(pm(m[4], m[7]), m[5], m[6])) : undefined }
  m = monthWordDay.exec(value)
  if (m) { const month = monthNames.indexOf(m[1].toLowerCase()) + 1; return month ? stamp(Number(m[3]), month, Number(m[2]), time(pm(m[4], m[7]), m[5], m[6])) : undefined }
  // Java's date text: "Thu Oct 01 09:15:23 UTC 2026" (the zone before the year).
  m = javaDate.exec(value)
  if (m) { const month = monthNames.indexOf(m[1].toLowerCase()) + 1; return month ? stamp(Number(m[6]), month, Number(m[2]), time(m[3], m[4], m[5])) : undefined }
  // Day-month-year with dots, or with dashes (CMR-16: "27-10-2026"; a four-digit year only).
  m = dayMonthDotted.exec(value)
  if (m) return stamp(Number(m[4]), Number(m[3]), Number(m[1]), time(pm(m[5], m[8]), m[6], m[7]))
  m = slashed.exec(value)
  if (m) { const a = Number(m[1]), b = Number(m[2]); const [month, day] = a > 12 ? [b, a] : [a, b]; return stamp(year(m[3]), month, day, time(pm(m[4], m[7]), m[5], m[6])) }
  return undefined
}

// project: ECP logic (CON-83); projectLevel: the Location folder holding "<project number> <project name>" (2 = second, CON-87).
// excludeModels (CMR-11): the rows Content / Model Releases counts (modelFolderMatch) are left out — S&S IT's export.
export interface ReleaseOptions { source?: ReleaseSource | 'auto'; nameColumn?: string; locationColumn?: string; project?: boolean; projectLevel?: number; excludeModels?: ModelFolderFilter }
// Unique releases of an export. Source 'location' reads the Location column, 'name' the document names, 'auto' (the
// default) Location when the export has such a column, else the names. A document counts once per release it names.
export function windchillReleases(rows: Record<string, unknown>[], columns: string[], options: ReleaseOptions | string = {}) {
  const chosen = typeof options === 'string' ? { nameColumn: options } : options
  const nameColumn = chosen.nameColumn || documentNameColumn(columns)
  const location = chosen.locationColumn || locationColumn(columns)
  const source: ReleaseSource = chosen.source === 'name' || (chosen.source !== 'location' && !location) ? 'name' : 'location'
  const byKey = new Map<string, WindchillRelease>()
  const seen = new Map<string, Set<Record<string, unknown>>>()
  const unmatched: string[] = []
  const date = dateColumn(columns)
  // CMR-11: S&S IT leaves out the documents counted for Content / Model Releases (by the Location, whatever Read from).
  const exclude = chosen.excludeModels?.folders.length ? chosen.excludeModels : undefined
  const excludeColumn = exclude ? location || locationColumn(columns) : undefined
  let excluded = 0
  for (const row of rows) {
    if (exclude && excludeColumn && modelFolderMatch(windchillCell(row, excludeColumn), exclude)) { excluded += 1; continue }
    const text = windchillCell(row, nameColumn).trim()
    const folder = source === 'location' && location ? windchillCell(row, location).trim() : ''
    // From Location the number is kept as written (CON-72); from the names trailing zeros are ignored (CON-71).
    // A clubbed name or folder is one release (oneRelease), kept as written and counted once.
    const parsed = releasesFromDocumentName(text)
    const release = chosen.project
      ? ((entry) => entry && { ...entry, document: text, key: entry.release.toLowerCase() })(folder ? projectFromLocation(folder, chosen.projectLevel) : projectFromName(text))
      : source === 'location'
      ? (([entry]) => entry && { ...entry, document: text, key: entry.release.toLowerCase() })(releasesFromLocation(folder))
      : (() => { const one = oneRelease(parsed, parsed[0]?.span ?? ''); return one && { ...one, document: parsed[0]?.document ?? '', key: one.clubbed ? one.release.toLowerCase() : normalizeVersion(one.release) } })()
    if (!release) { if (text || folder) unmatched.push(source === 'location' ? folder || text : text); continue }
    const when = date ? windchillCell(row, date) : ''
    {
      const key = `${release.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}\u0000${release.key}`
      const entry = byKey.get(key) ?? { key, name: release.name, release: release.release, clubbed: release.clubbed, parts: release.parts, documents: [], latest: '', months: [], locations: [], ...(chosen.project ? { project: true } : {}) }
      const counted = seen.get(key) ?? new Set<Record<string, unknown>>()
      if (counted.has(row)) continue
      counted.add(row); seen.set(key, counted)
      entry.documents.push({ name: release.document || text, row })
      if (folder && !entry.locations.includes(folder)) entry.locations.push(folder)
      // The latest date by value; text that is not a date is compared as text, only among such texts.
      const at = parseExportDate(when)
      // Every month a document of the release is dated in (CON-73): the release is supported in each of them.
      if (at !== undefined) { const month = utcMonthKey(at)!; if (!entry.months.includes(month)) entry.months.push(month) }
      if (at !== undefined ? entry.latestAt === undefined || at > entry.latestAt : entry.latestAt === undefined && when > entry.latest) { entry.latest = when; entry.latestAt = at }
      byKey.set(key, entry)
    }
  }
  // Newest first by the latest date (releases without a readable date last), then by name and version.
  const releases = [...byKey.values()].sort((a, b) => (b.latestAt ?? -Infinity) - (a.latestAt ?? -Infinity) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || b.release.localeCompare(a.release, undefined, { numeric: true }))
  const clubbed = releases.filter((entry) => entry.clubbed).length
  const locations = source === 'location' && location ? uniqueLocations(rows, location) : []
  return { releases, unmatched, clubbed, nameColumn, locationColumn: location, source, locations, dateColumn: date, excluded }
}

// CMR-04…CMR-06: the releases of Content / Model Releases in the S&S IT export — one per group, model folder (letter
// case ignored) and number, counted once however many documents it holds; its Latest date is its newest document's
// date (the export's date column as read for S&S IT, CON-73: a release is in every month one of its documents is dated
// in). documents: every counted row (the Windchill documents tab) with its group, model folder and number, or "not a
// release" (a document directly in a group folder). The document Name is not used, nor the naming patterns.
export interface ModelRelease { key: string; group: string; name: string; release: string; documents: { name: string; row: Record<string, unknown> }[]; latest: string; latestAt?: number; months: string[]; locations: string[] }
export interface ModelDocument { row: Record<string, unknown>; group: string; model: string; number: string; release?: string; grouping?: string }
// CMR-14: where the export's documents drop out on their way to a counted release — documents read, with a Location,
// with a folder at the set level, in a group folder, in a model folder (the releases' documents), with a readable date;
// byMonth: the releases' documents dated in each month (YYYY-MM). levelFolders: the most common folder names at the set
// level (at most 5, most documents first), so that a wrong level or name shows; releaseMonths: the months with a
// release and how many, newest first.
export interface ModelFunnel { documents: number; withLocation: number; atLevel: number; inGroup: number; inModel: number; dated: number; byMonth: Record<string, number> }
// CMR-21: depths — for each release-folder depth (1–6, CMR-19) at which the group folders' documents name a release: how
// many releases that depth gives in all and in each month (YYYY-MM), so that the breakdown can show what another depth
// would count.
export interface ModelDepthCount { depth: number; releases: number; byMonth: Record<string, number> }
// CMR-21: the other depth to suggest when the set one counts no release in the month — the nearest depth that counts
// releases in the month; when no document is in a release folder at all, the nearest that counts any release.
export function betterModelDepth(depths: ModelDepthCount[], depth: number, month: string, noRelease: boolean) {
  const others = depths.filter((entry) => entry.depth !== depth && entry.releases > 0).sort((a, b) => Math.abs(a.depth - depth) - Math.abs(b.depth - depth) || a.depth - b.depth)
  return others.find((entry) => (entry.byMonth[month] ?? 0) > 0) ?? (noRelease ? others[0] : undefined)
}
export interface ModelBreakdown { funnel: ModelFunnel; levelFolders: { name: string; documents: number }[]; releaseMonths: { month: string; releases: number }[]; depths: ModelDepthCount[] }
// CMR-18: locationColumn — the Location column chosen on the S&S IT page (its Location column override), else found by name.
export interface ModelReadOptions { locationColumn?: string }
export function modelReleases(rows: Record<string, unknown>[], columns: string[], filter: ModelFolderFilter | undefined, options: ModelReadOptions = {}) {
  const location = options.locationColumn && columns.includes(options.locationColumn) ? options.locationColumn : locationColumn(columns)
  const nameColumn = documentNameColumn(columns), date = dateColumn(columns)
  const byKey = new Map<string, ModelRelease>()
  const documents: ModelDocument[] = []
  // CMR-13: the documents of a release whose date cell (the date column, as S&S IT reads it) holds no readable date —
  // empty or in a format not read — and the first such value as written, to show the user.
  let undated = 0, undatedExample = ''
  const funnel: ModelFunnel = { documents: rows.length, withLocation: 0, atLevel: 0, inGroup: 0, inModel: 0, dated: 0, byMonth: {} }
  const atLevel = new Map<string, { name: string; documents: number }>()
  // CMR-21: per depth, the releases (group, release folder, number) with the months their documents are dated in.
  const byDepth = new Map<number, Map<string, Set<string>>>()
  const breakdown = (): ModelBreakdown => {
    const months = new Map<string, number>()
    for (const release of byKey.values()) for (const month of release.months) months.set(month, (months.get(month) ?? 0) + 1)
    const depths = [...byDepth].sort((a, b) => a[0] - b[0]).map(([depth, found]): ModelDepthCount => {
      const perMonth: Record<string, number> = {}
      for (const set of found.values()) for (const month of set) perMonth[month] = (perMonth[month] ?? 0) + 1
      return { depth, releases: found.size, byMonth: perMonth }
    })
    return { funnel, levelFolders: [...atLevel.values()].sort((a, b) => b.documents - a.documents || a.name.localeCompare(b.name)).slice(0, 5), releaseMonths: [...months].map(([month, releases]) => ({ month, releases })).sort((a, b) => b.month.localeCompare(a.month)), depths }
  }
  if (!filter?.folders.length || !location) return { releases: [] as ModelRelease[], documents, locationColumn: location, dateColumn: date, nameColumn, undated, undatedExample, ...breakdown() }
  for (const row of rows) {
    const folder = windchillCell(row, location).trim()
    if (!folder) continue
    funnel.withLocation += 1
    const named = locationFolders(folder)[filter.level - 1]
    if (named) { funnel.atLevel += 1; const key = named.toLowerCase(); const seen = atLevel.get(key) ?? { name: named, documents: 0 }; seen.documents += 1; atLevel.set(key, seen) }
    const hit = modelFolderMatch(folder, filter)
    if (!hit) continue
    funnel.inGroup += 1
    const when = date ? windchillCell(row, date) : ''
    const at = parseExportDate(when)
    // CMR-21: the release this row would be at every depth.
    for (const depth of modelReleaseDepths) {
      const other = depth === modelReleaseDepth(filter.depth) ? hit : modelFolderMatch(folder, { ...filter, depth })
      if (!other?.model) continue
      const found = byDepth.get(depth) ?? new Map<string, Set<string>>()
      const id = `${other.group.toLowerCase()}\u0000${other.model.toLowerCase()}\u0000${(other.number ?? '').toLowerCase()}`
      const set = found.get(id) ?? new Set<string>()
      if (at !== undefined) set.add(utcMonthKey(at)!)
      found.set(id, set); byDepth.set(depth, found)
    }
    const grouping = hit.grouping ? { grouping: hit.grouping } : {}
    if (!hit.model) { documents.push({ row, group: hit.group, model: '', number: '', ...grouping }); continue }
    funnel.inModel += 1
    const number = hit.number ?? ''
    const key = `${hit.group.toLowerCase()}\u0000${hit.model.toLowerCase()}\u0000${number.toLowerCase()}`
    const entry = byKey.get(key) ?? { key, group: hit.group, name: hit.model, release: number, documents: [], latest: '', months: [], locations: [] }
    documents.push({ row, group: hit.group, model: hit.model, number, release: key, ...grouping })
    entry.documents.push({ name: windchillCell(row, nameColumn).trim(), row })
    if (!entry.locations.includes(folder)) entry.locations.push(folder)
    if (at === undefined) { undated += 1; if (!undatedExample && when.trim()) undatedExample = when.trim().slice(0, 60) }
    if (at !== undefined) { const month = utcMonthKey(at)!; funnel.dated += 1; funnel.byMonth[month] = (funnel.byMonth[month] ?? 0) + 1; if (!entry.months.includes(month)) entry.months.push(month) }
    if (at !== undefined ? entry.latestAt === undefined || at > entry.latestAt : entry.latestAt === undefined && when > entry.latest) { entry.latest = when; entry.latestAt = at }
    byKey.set(key, entry)
  }
  const releases = [...byKey.values()].sort((a, b) => (b.latestAt ?? -Infinity) - (a.latestAt ?? -Infinity) || a.group.localeCompare(b.group, undefined, { sensitivity: 'base' }) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || b.release.localeCompare(a.release, undefined, { numeric: true }))
  return { releases, documents, locationColumn: location, dateColumn: date, nameColumn, undated, undatedExample, ...breakdown() }
}
// Read once per imported data set, filter and Location column (KB-27).
const modelCache = new WeakMap<object, Map<string, ReturnType<typeof modelReleases>>>()
export function cachedModelReleases(rows: Record<string, unknown>[], columns: string[], filter: ModelFolderFilter | undefined, options: ModelReadOptions = {}) {
  let byKey = modelCache.get(rows)
  if (!byKey) { byKey = new Map(); modelCache.set(rows, byKey) }
  const key = JSON.stringify([columns, filter ?? null, options.locationColumn ?? ''])
  let result = byKey.get(key)
  if (!result) { result = modelReleases(rows, columns, filter, options); byKey.set(key, result) }
  return result
}

// The month (YYYY-MM) of a release's latest date, from the parsed value (the date as written, read as UTC: NAV-51);
// undefined when no date could be read.
export const releaseMonth = (entry: Pick<WindchillRelease, 'latestAt'>) => entry.latestAt === undefined ? undefined : utcMonthKey(entry.latestAt)
// The releases with a document dated in the month (YYYY-MM), as chosen in the header month picker (CON-73): a
// document signed in the month counts its release for that month, whatever the release's newer documents.
export const releasesInMonth = <T extends Pick<WindchillRelease, 'latestAt'> & { months?: string[] }>(releases: T[], month: string) => releases.filter((entry) => entry.months ? entry.months.includes(month) : releaseMonth(entry) === month)

// The releases of a Windchill export with a document dated in the month, as "name number" texts for the Pulse Check
// Supported line (QV-33), newest first.
// The unique releases of an export are read once per imported data set and reused for every month (KB-27).
const releaseCache = new WeakMap<object, Map<string, ReturnType<typeof windchillReleases>>>()
export function cachedWindchillReleases(rows: Record<string, unknown>[], columns: string[], options: ReleaseOptions = {}) {
  let byKey = releaseCache.get(rows)
  if (!byKey) { byKey = new Map(); releaseCache.set(rows, byKey) }
  const key = JSON.stringify([columns, options])
  let result = byKey.get(key)
  if (!result) { result = windchillReleases(rows, columns, options); byKey.set(key, result) }
  return result
}
// QV-81: with days (Pulse Check's Date range), only the releases with a document dated on a day of the range, each
// document by its own date (UTC day).
export function releasesOnDays<T extends Pick<WindchillRelease, 'latestAt' | 'documents'> & { months?: string[] }>(releases: T[], month: string, dateColumn: string | undefined, days?: DayRange): T[] {
  const found = releasesInMonth(releases, month)
  if (!days) return found
  return found.filter((entry) => dateColumn !== undefined && entry.documents.some((document) => { const at = parseExportDate(windchillCell(document.row, dateColumn)); return at !== undefined && inDays(at, days) }))
}
export const windchillSupported = (rows: Record<string, unknown>[], columns: string[], month: string, options: ReleaseOptions = {}, days?: DayRange) => ((result) => releasesOnDays(result.releases, month, result.dateColumn, days))(cachedWindchillReleases(rows, columns, options)).map((entry) => options.project ? `${entry.release} ${entry.name}`.trim() : `${entry.name} ${entry.release}`)

// The analysis file saved to the Git data repository (windchill-analysis/<export>-locations.json): every distinct
// Location with its document count and the release read from it, plus the unique releases — so that the folder
// naming can be studied and the parser checked against the real exports. No document contents, no credentials.
export interface WindchillLocationsFile { schema: 1; kind: 'windchill-locations'; viewId: string; export: string; column: string; generatedAt: string; documents: number; locations: UniqueLocation[]; releases: { name: string; release: string; documents: number; locations: string[] }[] }
export { windchillAnalysisFolder } from './fileNames.ts'
export function windchillLocationsFile(view: { id: string; name: string }, result: ReturnType<typeof windchillReleases>, documents: number, generatedAt = new Date().toISOString()): WindchillLocationsFile {
  return { schema: 1, kind: 'windchill-locations', viewId: view.id, export: view.name, column: result.locationColumn ?? '', generatedAt, documents, locations: result.locations, releases: result.releases.map((entry) => ({ name: entry.name, release: entry.release, documents: entry.documents.length, locations: entry.locations })) }
}
// What the import says when the name column is only a guess (CON-71).
export const exportNameNote = (columns: string[]) => nameColumnGuessed(columns) && !locationColumn(columns) ? ` No column is named “Name”: the document names are read from “${documentNameColumn(columns)}”.` : ''
