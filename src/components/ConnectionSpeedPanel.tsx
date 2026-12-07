import { useMemo } from 'react'
import { loadAzureConnectionProfile, type AzureConnectionProfileSummary } from '../azureCredentials'
import { latestOf, overrides, reasonOf, recordOf, saveOverride, type MeasurementSource, type Override, type SpeedReason, type SpeedThresholds } from '../connectionSpeed'
import { formatDateTime, formatInteger } from '../format'
import { drawsOf, longestFreezeOf, medianMs, type GitRead } from '../pageSpeed'
import { useConnectionSpeed } from '../useConnectionSpeed'
import { usePageSpeed } from '../usePageSpeed'
import { DataTable, type DataColumn } from './DataTable'
import { EmptyState, Notice, TablePanel, WriteBlocked } from './ui'
import { speedInformationOnly } from './ConnectionSpeedThresholdsPanel'

// SPD-08, SPD-32: My settings → Connection speed. One row for every connection saved on this computer: the latest
// measurement of the source measured last (Azure DevOps or its copy in Git, SPD-31) with that source's class and its
// reason (SPD-04), or why there is no measurement; and the override of this computer (SPD-06). Below it the read of Git
// storage at start and how long each page takes to draw (SPD-36). Everything shown is read from this browser's or
// desktop installation's local storage (SPD-03, SPD-35); nothing here is shared.
// SPD-07: the class and the override are shown only — no fetch and no load reads them.
const overrideLabels: Record<Override, string> = { auto: 'Automatic', always: 'Always cache', never: 'Never cache' }
const sourceLabels: Record<MeasurementSource, string> = { azure: 'Azure DevOps', git: 'Git copy' }
const notMeasured = 'Not measured'
// Seconds as measured (to the millisecond), so a value just over its threshold never reads as equal to it.
const seconds = (value: number) => Number(value.toFixed(3)).toLocaleString('en-US', { maximumFractionDigits: 3 })
const freezeText = (value: number | null) => value == null ? notMeasured : seconds(value)
const inSeconds = (ms: number | null) => ms == null ? null : ms / 1000
// SPD-08: the value and the threshold it is over; for a connection kept Heavy, what ends it.
function reasonText(reason: SpeedReason) {
  if (reason.kept) return 'Heavy until 3 fetches in a row stay under the thresholds'
  return reason.signals.map((signal) => signal.kind === 'duration' ? `${signal.count > 1 ? `Median of the last ${signal.count} fetches` : 'Last fetch'} ${seconds(signal.value)} s, over ${seconds(signal.threshold)} s`
    : signal.kind === 'items' ? `${formatInteger(signal.value)} items, over ${formatInteger(signal.threshold)}`
      : `Stopped responding for ${seconds(signal.value)} s, over ${seconds(signal.threshold)} s`).join('; ')
}
// at … freezeSeconds: of the latest measurement, null without one. note (SPD-32): without a measurement, why; with
// one, "Last fetch failed …" when a later fetch failed.
interface SpeedRow { id: string; name: string; override: Override; source: string; at: string | null; durationSeconds: number | null; items: number | null; requests: number | null; freezeSeconds: number | null; measured: boolean; note: string; className: string; reason: string }
interface GitRow { at: string; durationSeconds: number; medianSeconds: number; requests: number; freezeSeconds: number | null }
interface PageRow { key: string; name: string; at: string; drawSeconds: number; medianSeconds: number; measurements: number; freezeSeconds: number | null }
const number = (value: number | null, format: (value: number) => string) => value == null ? '' : format(value)

// viewingAs (CON-92): View as is on — the override cannot be changed, with the reason.
// failures (SPD-32): why the last fetch of a connection failed in this visit (in memory only; never stored).
// pageNameOf (SPD-36): the name a measured page has now; null when the page does not exist any more.
export function ConnectionSpeedPanel({ profiles, thresholds, viewingAs = false, failures = {}, pageNameOf = () => null }: { profiles: AzureConnectionProfileSummary[]; thresholds: SpeedThresholds; viewingAs?: boolean; failures?: Record<string, string>; pageNameOf?: (key: string) => string | null }) {
  const store = useConnectionSpeed(), pageSpeed = usePageSpeed()
  const blocked = viewingAs ? 'Not while viewing as someone else: View as is read-only.' : ''
  // SPD-32: whether a PAT for the connection's server is on this computer (the PAT itself is not kept here).
  const withPat = useMemo(() => new Set(profiles.filter((profile) => loadAzureConnectionProfile(profile.id)?.token.trim()).map((profile) => profile.id)), [profiles])
  // A measured connection that is not saved here any more is not shown.
  const rows: SpeedRow[] = profiles.map((profile) => {
    const record = recordOf(store, profile.id), shown = latestOf(record), latest = shown?.latest
    const failed = record?.failedAt ? `Last fetch failed ${formatDateTime(record.failedAt)}` : ''
    const why = Object.hasOwn(failures, profile.id) ? failures[profile.id] : ''
    // SPD-32: without a measurement, the first that applies.
    const note = latest ? failed : failed ? `${failed}${why ? `: ${why}` : ''}` : !withPat.has(profile.id) ? 'No PAT on this computer' : 'Not fetched on this computer yet'
    return { id: profile.id, name: profile.reason, override: record?.override ?? 'auto', source: shown ? sourceLabels[shown.source] : '', at: latest?.at ?? null, durationSeconds: inSeconds(latest?.durationMs ?? null), items: latest?.items ?? null, requests: latest?.requests ?? null, freezeSeconds: inSeconds(latest?.longestFreezeMs ?? null), measured: Boolean(latest), note,
      className: !shown ? notMeasured : shown.class === 'heavy' ? 'Heavy' : 'Normal', reason: shown ? reasonText(reasonOf(shown, thresholds)) : '' }
  })
  const columns: DataColumn<SpeedRow>[] = [
    { id: 'connection', label: 'Connection', value: (row) => row.name, groupable: false },
    { id: 'source', label: 'Source', value: (row) => row.source, filterOptions: Object.values(sourceLabels) },
    { id: 'fetched', label: 'Last fetched', value: (row) => row.at, render: (row) => row.at ? <>{formatDateTime(row.at)}{row.note && <small>{row.note}</small>}</> : row.note, exportValue: (row) => row.at ? `${formatDateTime(row.at)}${row.note ? ` — ${row.note}` : ''}` : row.note, firstSortDesc: true, groupable: false },
    { id: 'duration', label: 'Duration (s)', value: (row) => row.durationSeconds, render: (row) => number(row.durationSeconds, seconds), align: 'right', firstSortDesc: true, groupable: false },
    { id: 'items', label: 'Items', value: (row) => row.items, render: (row) => number(row.items, formatInteger), align: 'right', firstSortDesc: true, groupable: false },
    { id: 'requests', label: 'Requests', value: (row) => row.requests, render: (row) => number(row.requests, formatInteger), align: 'right', firstSortDesc: true, groupable: false },
    { id: 'freeze', label: 'Longest freeze (s)', value: (row) => row.freezeSeconds, render: (row) => row.measured ? freezeText(row.freezeSeconds) : '', exportValue: (row) => row.measured ? row.freezeSeconds ?? notMeasured : '', align: 'right', firstSortDesc: true, groupable: false },
    { id: 'class', label: 'Class', value: (row) => row.className, render: (row) => <><strong>{row.className}</strong>{row.reason && <small>{row.reason}</small>}</>, exportValue: (row) => row.reason ? `${row.className}: ${row.reason}` : row.className },
    { id: 'override', label: 'Override', value: (row) => overrideLabels[row.override], sortable: false, render: (row) => <select aria-label={`Override for ${row.name}`} value={row.override} disabled={Boolean(blocked)} title={blocked || undefined} onChange={(event) => { saveOverride(row.id, event.target.value as Override) }}>
      {overrides.map((key) => <option key={key} value={key}>{overrideLabels[key]}</option>)}
    </select> },
  ]

  // SPD-33, SPD-36: the read of Git storage at start — the latest read, with the median of the reads kept.
  const reads: GitRead[] = pageSpeed.git, lastRead = reads.at(-1)
  const gitRows: GitRow[] = lastRead ? [{ at: lastRead.at, durationSeconds: lastRead.durationMs / 1000, medianSeconds: medianMs(reads.map((read) => read.durationMs)) / 1000, requests: lastRead.requests, freezeSeconds: inSeconds(lastRead.longestFreezeMs) }] : []
  const gitColumns: DataColumn<GitRow>[] = [
    { id: 'read', label: 'Last read', value: (row) => row.at, render: (row) => formatDateTime(row.at), groupable: false },
    { id: 'duration', label: 'Duration (s)', value: (row) => row.durationSeconds, render: (row) => seconds(row.durationSeconds), align: 'right', groupable: false },
    { id: 'median', label: `Median of the last ${Math.max(1, reads.length)} (s)`, value: (row) => row.medianSeconds, render: (row) => seconds(row.medianSeconds), align: 'right', groupable: false },
    { id: 'requests', label: 'Requests', value: (row) => row.requests, render: (row) => formatInteger(row.requests), align: 'right', groupable: false },
    { id: 'freeze', label: 'Longest freeze (s)', value: (row) => row.freezeSeconds, render: (row) => freezeText(row.freezeSeconds), exportValue: (row) => row.freezeSeconds ?? notMeasured, align: 'right', groupable: false },
  ]

  // SPD-34, SPD-36: one row per page measured that still exists, under the name it has now.
  const measuredPages = Object.keys(pageSpeed.pages)
  const pageRows: PageRow[] = measuredPages.flatMap((key) => {
    const name = pageNameOf(key), draws = drawsOf(pageSpeed, key), last = draws.at(-1)
    if (name == null || !last) return []
    return [{ key, name, at: last.at, drawSeconds: last.durationMs / 1000, medianSeconds: medianMs(draws.map((draw) => draw.durationMs)) / 1000, measurements: draws.length, freezeSeconds: inSeconds(longestFreezeOf(draws)) }]
  })
  const pageColumns: DataColumn<PageRow>[] = [
    { id: 'page', label: 'Page', value: (row) => row.name, groupable: false },
    { id: 'opened', label: 'Last opened', value: (row) => row.at, render: (row) => formatDateTime(row.at), firstSortDesc: true, groupable: false },
    { id: 'draw', label: 'Last draw (s)', value: (row) => row.drawSeconds, render: (row) => seconds(row.drawSeconds), align: 'right', firstSortDesc: true, groupable: false },
    // SPD-36: the median is of this page's own kept draws, so the row says how many those are.
    { id: 'median', label: 'Median (s)', value: (row) => row.medianSeconds, render: (row) => seconds(row.medianSeconds), align: 'right', firstSortDesc: true, groupable: false },
    { id: 'measurements', label: 'Measurements', value: (row) => row.measurements, align: 'right', firstSortDesc: true, groupable: false },
    { id: 'freeze', label: 'Longest freeze (s)', value: (row) => row.freezeSeconds, render: (row) => freezeText(row.freezeSeconds), exportValue: (row) => row.freezeSeconds ?? notMeasured, align: 'right', firstSortDesc: true, groupable: false },
  ]

  return <>
    <TablePanel className="connection-speed" title="Connection speed" detail="Measured on this computer and its network. The same connection can be Heavy here and Normal on another computer."
      info={<ul>
        <li>Every fetch of a saved connection that ends without an error is measured, and every load of its copy from Git: its duration until the result is saved, the items it returned, the requests it sent and the longest time the page stopped responding. Source says which of the two was measured last; the numbers and the class are those of that source.</li>
        <li>Heavy: the median duration of the last 3 fetches, the items or the longest freeze of the latest fetch is over its threshold (Admin → Capacity &amp; time → Thresholds). It is Normal again after 3 fetches in a row under every threshold.</li>
        <li>A fetch that fails is not measured; only its time is kept, until the next fetch that succeeds.</li>
        <li>The last 5 measurements of each source, the class and the override are kept in this browser or desktop app only: numbers, never in Git or a backup.</li>
      </ul>}
      count={rows.length ? `${rows.length} of ${profiles.length} connections` : undefined}>
      <Notice tone="info">{speedInformationOnly}</Notice>
      {rows.length > 0 && <WriteBlocked reason={blocked} />}
      <DataTable id="connection-speed" columns={columns} rows={rows} rowKey={(row) => row.id} exportName="Connection speed" defaultSort={{ id: 'connection', desc: false }}
        empty={<EmptyState title="No connection on this computer yet. Add one in Servers and PATs." />} />
    </TablePanel>
    <TablePanel className="git-storage-speed" title="Git storage"
      info={<ul>
        <li>The read of the shared files at every start with Git storage connected: from the start of loading the planning data until the connection setup, the on-prem view data (web app) and the Windchill exports have been read.</li>
        <li>Requests are those sent to Git in that time; the number of bytes is not recorded. A read made later (a page&apos;s own file, a check for newer files) is not part of it.</li>
        <li>The last 5 reads are kept in this browser or desktop app only. No class and no override.</li>
      </ul>}>
      <DataTable id="git-storage-speed" columns={gitColumns} rows={gitRows} rowKey={(row) => row.at} exportName="Git storage speed"
        empty={<EmptyState title="Not read on this computer yet." />} />
    </TablePanel>
    <TablePanel className="page-speed" title="Pages" detail="How long each page takes to draw on this computer, from opening it until it is on screen. Data a page reads after that is not included."
      info={<ul>
        <li>Measured every time a page is opened; not while the guided tour runs, when the page is left before it is on screen, or while the window is hidden.</li>
        <li>Longest freeze: the longest time the page stopped responding in any of the kept measurements.</li>
        <li>The last 5 measurements of each page are kept in this browser or desktop app only: times and numbers. No class and no override.</li>
      </ul>}
      count={pageRows.length ? `${pageRows.length} of ${measuredPages.length} pages` : undefined}>
      <DataTable id="page-speed" columns={pageColumns} rows={pageRows} rowKey={(row) => row.key} exportName="Page speed" defaultSort={{ id: 'median', desc: true }}
        empty={<EmptyState title="No page measured on this computer yet." />} />
    </TablePanel>
  </>
}
