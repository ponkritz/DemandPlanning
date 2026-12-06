import type { AzureConnectionProfileSummary } from '../azureCredentials'
import { overrides, reasonOf, recordOf, saveOverride, type ConnectionSpeed, type Override, type SpeedReason, type SpeedThresholds } from '../connectionSpeed'
import { formatDateTime, formatInteger } from '../format'
import { useConnectionSpeed } from '../useConnectionSpeed'
import { DataTable, type DataColumn } from './DataTable'
import { EmptyState, Notice, TablePanel, WriteBlocked } from './ui'
import { speedInformationOnly } from './ConnectionSpeedThresholdsPanel'

// SPD-08: My settings → Connection speed. One row per saved connection measured at least once on this computer (its
// latest measurement), the class with its reason (SPD-04) and the override of this computer (SPD-06). Everything shown
// is read from this browser's or desktop installation's local storage (SPD-03); nothing here is shared.
// SPD-07: the class and the override are shown only — no fetch reads them.
const overrideLabels: Record<Override, string> = { auto: 'Automatic', always: 'Always cache', never: 'Never cache' }
// Seconds as measured (to the millisecond), so a value just over its threshold never reads as equal to it.
const seconds = (value: number) => Number(value.toFixed(3)).toLocaleString('en-US', { maximumFractionDigits: 3 })
// SPD-08: the value and the threshold it is over; for a connection kept Heavy, what ends it.
function reasonText(reason: SpeedReason) {
  if (reason.kept) return 'Heavy until 3 fetches in a row stay under the thresholds'
  return reason.signals.map((signal) => signal.kind === 'duration' ? `${signal.count > 1 ? `Median of the last ${signal.count} fetches` : 'Last fetch'} ${seconds(signal.value)} s, over ${seconds(signal.threshold)} s`
    : signal.kind === 'items' ? `${formatInteger(signal.value)} items, over ${formatInteger(signal.threshold)}`
      : `Stopped responding for ${seconds(signal.value)} s, over ${seconds(signal.threshold)} s`).join('; ')
}
interface SpeedRow { id: string; name: string; record: ConnectionSpeed; at: string; durationSeconds: number; items: number; requests: number; freezeSeconds: number | null; className: string; reason: string }

// viewingAs (CON-92): View as is on — the override cannot be changed, with the reason.
export function ConnectionSpeedPanel({ profiles, thresholds, viewingAs = false }: { profiles: AzureConnectionProfileSummary[]; thresholds: SpeedThresholds; viewingAs?: boolean }) {
  const store = useConnectionSpeed()
  const blocked = viewingAs ? 'Not while viewing as someone else: View as is read-only.' : ''
  // A measured connection that is not saved here any more is not shown.
  const rows: SpeedRow[] = profiles.flatMap((profile) => {
    const record = recordOf(store, profile.id), latest = record?.measurements.at(-1)
    if (!record || !latest) return []
    return [{ id: profile.id, name: profile.reason, record, at: latest.at, durationSeconds: latest.durationMs / 1000, items: latest.items, requests: latest.requests, freezeSeconds: latest.longestFreezeMs == null ? null : latest.longestFreezeMs / 1000, className: record.class === 'heavy' ? 'Heavy' : 'Normal', reason: reasonText(reasonOf(record, thresholds)) }]
  })
  const columns: DataColumn<SpeedRow>[] = [
    { id: 'connection', label: 'Connection', value: (row) => row.name, groupable: false },
    { id: 'fetched', label: 'Last fetched', value: (row) => row.at, render: (row) => formatDateTime(row.at), firstSortDesc: true, groupable: false },
    { id: 'duration', label: 'Duration (s)', value: (row) => row.durationSeconds, render: (row) => seconds(row.durationSeconds), align: 'right', firstSortDesc: true, groupable: false },
    { id: 'items', label: 'Items', value: (row) => row.items, render: (row) => formatInteger(row.items), align: 'right', firstSortDesc: true, groupable: false },
    { id: 'requests', label: 'Requests', value: (row) => row.requests, render: (row) => formatInteger(row.requests), align: 'right', firstSortDesc: true, groupable: false },
    { id: 'freeze', label: 'Longest freeze (s)', value: (row) => row.freezeSeconds, render: (row) => row.freezeSeconds == null ? 'Not measured' : seconds(row.freezeSeconds), exportValue: (row) => row.freezeSeconds ?? 'Not measured', align: 'right', firstSortDesc: true, groupable: false },
    { id: 'class', label: 'Class', value: (row) => row.className, render: (row) => <><strong>{row.className}</strong>{row.reason && <small>{row.reason}</small>}</>, exportValue: (row) => row.reason ? `${row.className}: ${row.reason}` : row.className },
    { id: 'override', label: 'Override', value: (row) => overrideLabels[row.record.override], sortable: false, render: (row) => <select aria-label={`Override for ${row.name}`} value={row.record.override} disabled={Boolean(blocked)} title={blocked || undefined} onChange={(event) => { saveOverride(row.id, event.target.value as Override) }}>
      {overrides.map((key) => <option key={key} value={key}>{overrideLabels[key]}</option>)}
    </select> },
  ]
  return <TablePanel className="connection-speed" title="Connection speed" detail="Measured on this computer and its network. The same connection can be Heavy here and Normal on another computer."
    info={<ul>
      <li>Every fetch of a saved connection that ends without an error is measured: its duration until the result is saved, the items it returned, the requests it sent and the longest time the page stopped responding.</li>
      <li>Heavy: the median duration of the last 3 fetches, the items or the longest freeze of the latest fetch is over its threshold (Admin → Capacity &amp; time → Thresholds). It is Normal again after 3 fetches in a row under every threshold.</li>
      <li>The last 5 measurements, the class and the override are kept in this browser or desktop app only: numbers, never in Git or a backup.</li>
    </ul>}
    count={rows.length ? `${rows.length} of ${profiles.length} connections` : undefined}>
    <Notice tone="info">{speedInformationOnly}</Notice>
    {rows.length > 0 && <WriteBlocked reason={blocked} />}
    <DataTable id="connection-speed" columns={columns} rows={rows} rowKey={(row) => row.id} exportName="Connection speed" defaultSort={{ id: 'connection', desc: false }}
      empty={<EmptyState title="Nothing measured on this computer yet. Fetch a connection (↻ Refresh) to see its speed here." />} />
  </TablePanel>
}
