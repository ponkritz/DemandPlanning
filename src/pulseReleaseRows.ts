import { completedCount, releaseDetailOf, supportedCount, type ReleaseDetail, type ReleaseStream, type StreamRelease, type SupportedEntry } from './releaseOverview.ts'
import { allStreams, windchillKindOf, windchillOptionsForView } from './streams.ts'
import { cachedWindchillReleases, parseExportDate, type WindchillRelease } from './windchillReleases.ts'
import { windchillCell } from './windchillViews.ts'
import { readExports, windchillLinesOf, windchillReleasesOf, type WindchillInput } from './cumulativeReleases.ts'
import { periodEntries } from './pulsePeriods.ts'
import { inDays, utcMonthKey, type DayRange } from './businessTime.ts'
import { formatDate } from './format.ts'

// QV-75, QV-76 Pulse Check's "Counted releases" table: one row per release and kind behind the page's Completed and
// Supported counts. Nothing is counted here a second time: the Month rows are the streams' own lists
// (stream.releases, stream.supportedEntries, the Windchill lines of windchillLinesOf) cut to completedCount /
// supportedCount, and the Supported summary of the page is drawn from the same lines (supportedLinesOf); the period rows
// are the entries periodStreams counts (periodEntries). Pure functions, no request, no write
// (tests/pulse-release-rows.test.mjs).

export type CountedKind = 'Completed' | 'Supported'
export const enteredRelease = '(entered by an Admin)'
export const enteredSource = 'Entered by an Admin (no release rows)'
// A field the counted row does not carry stays empty ('' / undefined) — never guessed or read again (LIM-617).
export interface CountedReleaseRow {
  key: string
  stream: string // the stream's stored name (the key of the Streams filter); shown through streamLabel
  kind: CountedKind
  release: string
  type: string
  date: string // the date that put the release in the month (in a period: in the latest month it was counted in)
  months: string[] // YYYY-MM; a period row names every month of the period the release was counted in
  source: string
  sourceKind: string // STR-45: Azure DevOps, Windchill or Manual upload ('' for a count an Admin entered)
  fetchedAt: string
  id?: number
  url: string // https only (SM-09, SM-615)
  state: string
  documents?: number
  details: string
  entered: boolean
}
type Row = Omit<CountedReleaseRow, 'key'>
// The Windchill exports as Pulse Check holds them; fetchedAt is when an export was imported.
export interface WindchillData { views: WindchillInput['views']; sources: (WindchillInput['sources'][number] & { fetchedAt?: string; query?: string })[]; skip?: WindchillInput['skip'] }
// The connections by id, for the Source of a stream's rows (its view name).
export type SourceProfile = { id: string; viewName?: string; reason?: string }

// SM-09, SM-615: only an https link is clickable (Preact does not neutralise other schemes); anything else is no link.
export const releaseLink = (url: string | undefined) => url && /^https:\/\//i.test(url) ? url : ''
const detailsText = (details: ReleaseDetail['details']) => (details ?? []).map((entry) => entry.date ? `${entry.text} ${formatDate(entry.date)}` : entry.text).filter(Boolean).join(' · ')
const sourceOf = (stream: ReleaseStream, profiles: readonly SourceProfile[]) => { const profile = profiles.find((entry) => entry.id === stream.id); return profile ? profile.viewName || profile.reason || '' : '' }
const nameOf = (release: Pick<StreamRelease, 'name' | 'release'>) => [release.name, release.release].filter(Boolean).join(' ')

// A release of the stream's Releases list (Completed; Supported for a Tool Validations stream read from one query).
function releaseRow(stream: ReleaseStream, release: StreamRelease, kind: CountedKind, month: string, profiles: readonly SourceProfile[]): Row {
  const detail = releaseDetailOf(release) ?? {}
  return { stream: stream.name, kind, release: nameOf(release), type: release.type ?? '', date: ('date' in detail ? detail.date : release.approvalDate) ?? '', months: [month], source: detail.source ?? sourceOf(stream, profiles), sourceKind: detail.sourceKind ?? 'Azure DevOps', fetchedAt: detail.fetchedAt ?? stream.fetchedAt, ...(detail.id != null ? { id: detail.id } : {}), url: releaseLink(detail.url), state: detail.state ?? '', ...(detail.noDocuments ? {} : { documents: release.documents }), details: detailsText(detail.details), entered: false }
}
// A Supported Release of the stream (supportedEntries); one added by a further source names that source (STR-43).
function supportedRow(stream: ReleaseStream, entry: SupportedEntry, month: string, profiles: readonly SourceProfile[]): Row {
  const detail = releaseDetailOf(entry) ?? {}
  return { stream: stream.name, kind: 'Supported', release: entry.name != null ? nameOf({ name: entry.name, release: entry.release ?? '' }) || entry.label : entry.label, type: detail.type ?? '', date: detail.date ?? '', months: [month], source: detail.source ?? sourceOf(stream, profiles), sourceKind: detail.sourceKind ?? 'Azure DevOps', fetchedAt: detail.fetchedAt ?? stream.fetchedAt, ...(detail.id != null ? { id: detail.id } : {}), url: releaseLink(detail.url), state: detail.state ?? '', ...(detail.documents != null ? { documents: detail.documents } : {}), details: detailsText(detail.details), entered: false }
}
// QV-58: a count an Admin entered is not built from rows — that many rows marked as such, nothing else filled.
const enteredRows = (stream: ReleaseStream, kind: CountedKind, count: number, month: string): Row[] => Array.from({ length: count }, () => ({ stream: stream.name, kind, release: enteredRelease, type: '', date: '', months: [month], source: enteredSource, sourceKind: '', fetchedAt: '', url: '', state: '', details: '', entered: true }))

// The Windchill exports of a month: each export's line as the Supported summary counts it (windchillLinesOf — the
// labels) with, beside each label, the release it names (windchillReleasesOf lists the same releases in the same order)
// for its date and documents in the month. The row count is the line's; the release only fills the detail fields.
// days (QV-81): only the days of the month in a Date range — the lines, the releases and their documents alike.
function windchillMonth(windchill: WindchillData, month: string, days?: DayRange) {
  const exports = readExports(windchill), found = windchillReleasesOf(windchill, month, days)
  return windchillLinesOf(windchill, month, days).map((line, index) => {
    const view = exports[index]?.view, source = view ? windchill.sources.find((entry) => entry.viewId === view.id) : undefined
    const releases = found[index]?.releases.length === line.releases.length ? found[index].releases : []
    const column = source && view ? cachedWindchillReleases(source.rows, source.columns.length ? source.columns : view.columns, windchillOptionsForView(view)).dateColumn : undefined
    return { name: line.name, releases: line.releases, rowOf: (at: number, kind: CountedKind): Row => windchillRow(line.name, line.releases[at], kind, month, releases[at], column, view?.name ?? line.name, source?.fetchedAt ?? '', days, windchillKindOf(source)) }
  })
}
function windchillRow(stream: string, label: string, kind: CountedKind, month: string, release: WindchillRelease | undefined, dateColumn: string | undefined, source: string, fetchedAt: string, days?: DayRange, sourceKind = 'Windchill'): Row {
  // The documents dated in the month, and the newest of their dates: what put the release in the month (CON-73).
  // The date as its UTC day (the day the month rule reads), so it is shown as that calendar date in every time zone.
  const dates = release && dateColumn ? release.documents.map((document) => parseExportDate(windchillCell(document.row, dateColumn))).filter((at): at is number => at !== undefined && utcMonthKey(at) === month && inDays(at, days)) : []
  return { stream, kind, release: label, type: '', date: dates.length ? new Date(Math.max(...dates)).toISOString().slice(0, 10) : '', months: [month], source, sourceKind, fetchedAt, url: '', state: '', ...(release && dateColumn ? { documents: dates.length } : {}), details: '', entered: false }
}

// The Supported summary's lines of a month (QV-33, QV-34, QV-36) with the row behind each release: DP's, IOCC's, CP's and
// (two queries) Tool Validations' Supported Releases; the tools of a Tool Validations stream read from one query; then
// each Windchill export's releases with a document dated in the month. `releases` are the texts the summary shows.
export interface SupportedLineRows { name: string; releases: string[]; rows: Row[]; stream?: ReleaseStream }
// days (PIS-13): only the days of the month kept (the PI's days in PI Review's Insights); the streams were counted with them.
export function supportedLinesOf(streams: ReleaseStream[], windchill: WindchillData, month: string, profiles: readonly SourceProfile[] = [], days?: DayRange): SupportedLineRows[] {
  return [
    ...streams.filter((stream) => stream.supportedEntries).map((stream) => ({ name: stream.name, stream, releases: stream.supportedEntries!.map((entry) => entry.label), rows: stream.supportedEntries!.map((entry) => supportedRow(stream, entry, month, profiles)) })),
    // Tool Validations: the unique tools with a document in the month (validated or supported), one entry per tool;
    // with its two queries (TVL-21) its Supported tools are listed above, as supportedEntries.
    ...streams.filter((stream) => { const rule = allStreams().find((def) => def.name === stream.name)?.rule; return rule === 'tool' && !stream.supportedEntries }).map((stream) => ({ name: stream.name, stream, releases: stream.releases.map(nameOf), rows: stream.releases.map((entry) => releaseRow(stream, entry, 'Supported', month, profiles)) })),
    ...windchillMonth(windchill, month, days).map((line) => ({ name: line.name, releases: line.releases, rows: line.releases.map((_, at) => line.rowOf(at, 'Supported')) })),
  ]
}

const keyed = (rows: Row[]): CountedReleaseRow[] => rows.map((row, index) => ({ ...row, key: `${row.stream}\u0000${row.kind}\u0000${index}` }))

// A Month tab's rows: per stream its Completed rows (completedCount: the Releases list, or the entered number as marked
// rows) and its Supported rows (supportedCount: the Supported summary's line, or the entered number as marked rows),
// then the Windchill exports' lines (Supported, as the summary counts them).
// days (PIS-13): the days of the month kept, as the streams were counted with (undefined: the whole month).
export function monthReleaseRows(streams: ReleaseStream[], windchill: WindchillData, month: string, profiles: readonly SourceProfile[] = [], days?: DayRange): CountedReleaseRow[] {
  const lines = supportedLinesOf(streams, windchill, month, profiles, days)
  const rows: Row[] = []
  for (const stream of streams) {
    const completed = completedCount(stream), supported = supportedCount(stream)
    rows.push(...(completed !== stream.releases.length || (stream.noData && stream.entered?.completed != null) ? enteredRows(stream, 'Completed', completed, month) : stream.releases.map((release) => releaseRow(stream, release, 'Completed', month, profiles))))
    const line = lines.find((entry) => entry.stream === stream)
    rows.push(...(stream.noData && stream.entered?.supported != null ? enteredRows(stream, 'Supported', supported ?? 0, month) : line?.rows ?? []))
  }
  for (const line of lines) if (!line.stream) rows.push(...line.rows)
  return keyed(rows)
}

// A Quarter / Half-year / Year view's rows: the entries of the period table (periodEntries — periodStreams counts
// them): each release once with every month it was counted in; the Windchill exports' releases among the Completed, as
// that table counts them; no entered counts (the period table counts none). The detail fields are those of the latest
// month the release was counted in; documents add up over its months.
// perMonth[i]: the streams of months[i] (defaultStreamReleases), as the period table reads them. days[i] (QV-83, a PI or
// Date range): the days of months[i] in a Date range, as perMonth[i] was counted with; undefined: the whole month.
export function periodReleaseRows(months: string[], perMonth: ReleaseStream[][], windchill: WindchillData, profiles: readonly SourceProfile[] = [], days: (DayRange | undefined)[] = []): CountedReleaseRow[] {
  const perWindchill = months.map((month, index) => windchillMonth(windchill, month, days[index]))
  const rows: Row[] = []
  const monthsOf = (hits: { month: number }[]) => [...new Set(hits.map((hit) => months[hit.month]))].sort()
  const sum = (values: (number | undefined)[]) => values.some((value) => value != null) ? { documents: values.reduce<number>((total, value) => total + (value ?? 0), 0) } : {}
  for (const stream of periodEntries(perMonth, perWindchill)) {
    for (const entry of stream.releases) {
      const found = entry.hits.map((hit) => hit.stream && hit.release ? releaseRow(hit.stream, hit.release, 'Completed', months[hit.month], profiles) : perWindchill[hit.month][hit.line!].rowOf(hit.at!, 'Completed'))
      const latest = found[found.length - 1], { documents: _documents, ...rest } = latest
      rows.push({ ...rest, stream: stream.name, months: monthsOf(entry.hits), ...sum(found.map((row) => row.documents)) })
    }
    for (const entry of stream.supported ?? []) {
      const found = entry.hits.map((hit) => supportedRow(hit.stream, hit.entry, months[hit.month], profiles))
      const latest = found[found.length - 1], { documents: _documents, ...rest } = latest
      rows.push({ ...rest, stream: stream.name, months: monthsOf(entry.hits), ...sum(found.map((row) => row.documents)) })
    }
  }
  return keyed(rows)
}

// The panel's count: the rows of the streams counted (QV-66), per kind.
export function countedTotals(rows: CountedReleaseRow[], counted: (stream: string) => boolean = () => true) {
  const shown = rows.filter((row) => counted(row.stream))
  return { completed: shown.filter((row) => row.kind === 'Completed').length, supported: shown.filter((row) => row.kind === 'Supported').length }
}
