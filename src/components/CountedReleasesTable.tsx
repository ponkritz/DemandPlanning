import { useMemo, useState } from 'react'
import { DataTable, type DataColumn } from './DataTable'
import { NotCounted } from './ReleaseQuadrants'
import { TablePanel } from './ui'
import { formatDate, formatDateTime, monthName } from '../format'
import { streamLabel } from '../streams'
import type { ReleaseStream } from '../releaseOverview'
import type { DayRange } from '../businessTime'
import { countedTotals, monthReleaseRows, periodReleaseRows, type CountedReleaseRow, type SourceProfile, type WindchillData } from '../pulseReleaseRows'

// QV-75, QV-76 Pulse Check → "Counted releases · {month or period}": the releases behind the view's Completed and
// Supported counts, every stream in one table, with the shared table's search, sort, Filter by column, Group by, Column options
// and Export. The rows come from pulseReleaseRows (the page's own counting functions); nothing is read or written here.
type Counted = (stream: string) => boolean
const monthsText = (row: CountedReleaseRow) => row.months.map(monthName).join(', ')

// exportLabel (QV-83): the period in the Export's file name when it differs from the title's ("2026-12-01 to 2026-12-15").
function CountedReleasesPanel({ rows, label, period, counted, note, exportLabel = label, range = false, ien }: { rows: CountedReleaseRow[]; label: string; period: boolean; counted: Counted; note: string; exportLabel?: string; range?: boolean; ien?: string }) {
  const totals = countedTotals(rows, counted)
  const columns: DataColumn<CountedReleaseRow>[] = [
    // The stream's stored name stays the key (the Streams filter); the label shown is the shared one.
    { id: 'stream', label: 'Stream', value: (row) => streamLabel(row.stream), render: (row) => <strong>{streamLabel(row.stream)}</strong>, filterOptions: [...new Set(rows.map((row) => streamLabel(row.stream)))] },
    { id: 'kind', label: 'Counted as', value: (row) => row.kind, filterOptions: ['Completed', 'Supported'] },
    { id: 'release', label: 'Release', groupable: false, value: (row) => row.release, render: (row) => row.entered ? <span className="muted">{row.release}</span> : row.url ? <a href={row.url} target="_blank" rel="noreferrer">{row.release}</a> : row.release },
    { id: 'type', label: 'Release type', value: (row) => row.type },
    { id: 'date', label: 'Date', groupable: false, firstSortDesc: true, hint: range ? 'The date that put the release in the range; empty when the counted row carries none.' : 'The date that put the release in the month; empty when the counted row carries none.', value: (row) => row.date, render: (row) => row.date ? formatDate(row.date) : '' },
    { id: 'month', label: period ? 'Months' : 'Month', hint: period ? 'Every month of the period the release was counted in.' : undefined, value: (row) => row.months.join(', '), shown: monthsText, exportValue: monthsText, render: monthsText },
    { id: 'source', label: 'Source', value: (row) => row.source },
    { id: 'fetched', label: 'Data from', groupable: false, firstSortDesc: true, hint: 'When the data set of the row was fetched or imported.', value: (row) => row.fetchedAt, render: (row) => row.fetchedAt ? formatDateTime(row.fetchedAt) : '' },
    { id: 'state', label: 'State', value: (row) => row.state },
    { id: 'id', label: 'ID', groupable: false, value: (row) => row.id ?? '' },
    { id: 'documents', label: 'Documents', align: 'right', groupable: false, firstSortDesc: true, value: (row) => row.documents ?? '' },
    { id: 'details', label: 'Details', groupable: false, value: (row) => row.details },
    { id: 'counted', label: 'Counted', value: (row) => counted(row.stream) ? 'Counted' : 'Not counted', render: (row) => counted(row.stream) ? <span className="muted">Counted</span> : <NotCounted />, filterOptions: ['Counted', 'Not counted'] },
  ]
  return <TablePanel className="counted-releases" title={`Counted releases · ${label}`} count={`${totals.completed} completed · ${totals.supported} supported`} empty={rows.length ? undefined : `No release was counted in ${label}.`}
    info={<ul>
      <li>One row per release and kind behind the counts of this view, every stream in one table: per stream, the rows “Completed” and the rows “Supported” are the numbers shown above. A release counted as both has two rows.</li>
      {period
        ? <li>{label}: each release once, with every month of the period it was counted in; the Windchill exports’ releases are listed as Completed, as the period table counts them. Counts an Admin entered are not part of the period table, so they have no rows here. Date, State, ID and Details are those of the latest month the release was counted in; documents add up.</li>
        : <li>A Completed or Supported count an Admin entered for a month without data is listed as that many rows “(entered by an Admin)” with nothing else filled: no release rows stand behind it. The Windchill exports’ releases are listed as Supported, as the Supported summary counts them (in Quarter / Half-year / Year they are among the Completed).</li>}
      {ien && <li>{ien} Its rows from the Epics are the Features: Release “#id title”, its link, Closed Date (Date), State and Epic (Details).</li>}
      <li>Only what the counted rows carry is filled: a link, the ID and the State where one work item stands for the release; the other cells stay empty. Nothing is read again for this table.</li>
      <li>The count of the panel is the rows of the streams counted.{note ? ` ${note} Their rows stay in the table, greyed, with Counted = Not counted.` : ''}</li>
      <li>Export writes the columns shown and every row that matches the filters to one file (Excel or CSV).</li>
    </ul>}>
    {rows.length > 0 && <DataTable id="pulse:counted-releases" rows={rows} rowKey={(row) => row.key} columns={columns} exportName={`Counted releases ${exportLabel}`} groupFilter rowClassName={(row) => counted(row.stream) ? undefined : 'not-counted'} />}
  </TablePanel>
}

// A Month tab (Releases, Current month releases): the rows of that month.
export function MonthCountedReleases({ streams, windchill, month, profiles, counted, note, ien }: { streams: ReleaseStream[]; windchill: WindchillData; month: string; profiles: readonly SourceProfile[]; counted: Counted; note: string; ien?: string }) {
  const { views, sources, skip } = windchill
  // QV-51: worked out once per data set and month (the streams of a month are cached, so their list is the same object).
  const rows = useMemo(() => monthReleaseRows(streams, { views, sources, skip }, month, profiles), [streams, views, sources, skip, month, profiles])
  return <CountedReleasesPanel rows={rows} label={monthName(month)} period={false} counted={counted} note={note} ien={ien} />
}

// Quarter / Half-year / Year, PI and Date range (QV-83): the rows of the period table. perMonth: the streams of each month
// of the period, as the period table reads them (each month's list is cached, so a list changes only when its data
// does); days: a Date range's days of each month (undefined: the whole month).
export function PeriodCountedReleases({ months, label, perMonth, windchill, profiles, counted, note, days = [], exportLabel, ien }: { months: string[]; label: string; perMonth: ReleaseStream[][]; windchill: WindchillData; profiles: readonly SourceProfile[]; counted: Counted; note: string; days?: (DayRange | undefined)[]; exportLabel?: string; ien?: string }) {
  const { views, sources, skip } = windchill, monthsKey = months.join(','), daysKey = days.map((entry) => entry ? `${entry.from}/${entry.to}` : '').join(',')
  // QV-51: the rows are built again only when a month's streams, the exports or the period change, not on every render.
  const [stable, setStable] = useState(perMonth)
  if (stable.length !== perMonth.length || stable.some((streams, index) => streams !== perMonth[index])) setStable(perMonth)
  const rows = useMemo(() => periodReleaseRows(monthsKey.split(','), stable, { views, sources, skip }, profiles, daysKey.split(',').map((entry) => entry ? { from: entry.slice(0, 10), to: entry.slice(11) } : undefined)), [monthsKey, daysKey, stable, views, sources, skip, profiles])
  return <CountedReleasesPanel rows={rows} label={label} period counted={counted} note={note} exportLabel={exportLabel} range={days.some(Boolean)} ien={ien} />
}
