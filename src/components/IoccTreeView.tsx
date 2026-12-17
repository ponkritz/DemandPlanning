import { useStreamEpics } from '../useStreamEpics'
import { useMemo, useState } from 'react'
import { DataTable } from './DataTable'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { FeatureSetups } from '../featureSetup'
import type { AzureWorkItem } from '../domain'
import type { IoccTreeReport, IoccTreeRow } from '../ioccTree'
import { ioccTreeDocumentTypes, ioccTreeSignedText } from '../ioccTree'
import { boardMatch, boardMatchText, dpBoardCandidates } from '../dpBoardMatch'
import { releaseOnlyTitle, timeWritingHours } from '../releaseSource'
import { matchedFeatureColumns, qmsColumn } from './matchedFeatureColumns'
import { formatDate, formatDateTime, monthName } from '../format'
import { BoardMatchCell } from './DpBoardColumn'
import { Notice, Pill, TablePanel } from './ui'
import { defaultCpReportingSettings } from '../cpReporting'
import { countedRows } from '../releaseOverview'
import { countedColumn, CountedFilterLine, countedKeeps, CountedMissing, type CountingView } from './ReleasePage'

// QV-92: Release Details → Interoperability with a release tree query (ioccTree) — one row per Release container with a
// QA/QE signature in the month, as Clinical Platform's report (CpReportView): Release name ▸ (opens the month's
// signatures and the documents still unsigned), Release, the date its Release Notes or Verification Report was
// QA/QE-signed, Documents signed of total, Release type (QV-98, a stream column),
// Container, Completed, the matched Feature's Time Writing columns and the QMS-0025 match last (UI-STANDARDS §10).
// period (QV-84): the PI or Date range shown (the report is then All months narrowed to its days), as on CP.
export function IoccTreeView({ counting, report, period, stream, azure, assign, featureSetup, threshold, keep }: { counting?: CountingView; period?: { label: string; file: string }; report: IoccTreeReport; stream: string; azure: AzureWorkspace; assign?: { me: string; canChoose: boolean }; featureSetup?: FeatureSetups | null; threshold: number; keep?: (features: (AzureWorkItem | undefined)[]) => boolean }) {
  const [open, setOpen] = useState('')
  const epics = useStreamEpics(stream)
  const candidates = useMemo(() => dpBoardCandidates(azure.items, epics), [azure.items, epics])
  const titleOf = (row: IoccTreeRow) => row.release ? releaseOnlyTitle(row.name, row.release) : row.container.title
  const matches = useMemo(() => new Map(report.rows.map((row) => [row.container.id, boardMatch({ names: [row.name, row.container.title], versions: [row.release], created: titleOf(row) }, candidates, threshold)])), [report.rows, candidates, threshold])
  // QV-95: the "Counted as" column and the Completed / Supported tiles as the table's filter, as on CP (CpReportView).
  const joined = useMemo(() => counting ? countedRows(counting.counted, report.rows, (row) => String(row.container.id), (row) => [row.container.id]) : undefined, [counting, report.rows])
  const rows = report.rows.filter((row) => (!keep || keep([matches.get(row.container.id)?.feature?.item])) && countedKeeps(counting?.only ?? '', joined?.byRow.get(String(row.container.id))))
  const allMonths = !period && report.month === 'all', fileMonth = period?.file ?? report.month
  const month = period?.label ?? (allMonths ? 'all months' : monthName(report.month))
  const hoursOf = useMemo(() => timeWritingHours(azure.items), [azure.items])
  const evidence = (row: IoccTreeRow) => <ul className="cp-evidence">
    {row.signatures.map((entry) => <li key={`${entry.documentId}:${entry.slot}`}><a href={entry.url} target="_blank" rel="noreferrer">{entry.documentId} {entry.documentTitle}</a> <small>{`${entry.name} (${entry.role}, slot ${entry.slot}) ${formatDateTime(entry.date)}`}</small></li>)}
    {row.unsigned.map((document) => <li key={`unsigned:${document.id}`}><a href={document.url} target="_blank" rel="noreferrer">{document.id} {document.title}</a> <small>{[document.workItemType, document.state, allMonths ? 'no QA/QE signature' : `no QA/QE signature by the end of ${month}`, document.path.slice(1, -1).join(' / ')].filter(Boolean).join(' · ')}</small></li>)}
  </ul>
  return <>
    <TablePanel title="Releases" count={`${report.rows.length} release${report.rows.length === 1 ? '' : 's'} · ${report.signedDocuments} QA/QE-signed document${report.signedDocuments === 1 ? '' : 's'}`}
      info={<p>Rule in use: <strong>release tree — Release Notes or Verification Report QA/QE-signed</strong>. A release is a <strong>Release item with no Release below it</strong> in the tree query (a Release that holds other Releases is a container, not a release; documents directly under it are not counted and are listed as a data issue); its <strong>documents</strong> are the work items of type {ioccTreeDocumentTypes.join(', ')} under it (for the nearest Release above them); folders, Tasks, Bugs and other types are not counted. <strong>Supported</strong>: at least one document under it has a QA/QE signature dated in the month (an approver slot with a name, a role on the QA/QE list — {defaultCpReportingSettings.roles.join(', ')} — and a date, the month in UTC). <strong>Completed</strong>: its Release Notes or Verification Report (by the Title, else the Type field) has a QA/QE signature, the first of those in the month. <strong>Release type</strong>: the Area Path segment after the stream’s area, from the Release container (else its documents), else the group of the naming pattern. <strong>Release name</strong>: the stream’s naming patterns on the container’s title (keeping its version), else the title without its version and the word Release.</p>}
      empty={report.rows.length ? undefined : allMonths ? 'No QA/QE signature in any month. Refresh the connection.' : `No QA/QE signature in ${month}. Pick another month in the header, choose All months, or refresh the connection.`}>
      {counting && <CountedFilterLine view={counting} />}
      {report.rows.length > 0 && <DataTable id="iocc-tree-report" rows={rows} rowKey={(row) => String(row.container.id)} exportName={`${stream} releases ${fileMonth}`}
        expand={(row) => open === String(row.container.id) ? evidence(row) : null}
        columns={[
          { id: 'release', label: 'Release name', value: (row) => row.label, render: (row) => <button type="button" className="text-button" aria-expanded={open === String(row.container.id)} onClick={() => setOpen(open === String(row.container.id) ? '' : String(row.container.id))}>{open === String(row.container.id) ? '▾' : '▸'} {row.label}</button> },
          { id: 'version', label: 'Release', value: (row) => row.release, render: (row) => row.release || '—' },
          { id: 'approved', label: 'Release Notes / VR signed', firstSortDesc: true, value: (row) => row.completedDate ?? '', render: (row) => row.completedDate ? formatDate(row.completedDate) : '—', title: (row) => row.completedBy && `${row.completedBy} QA/QE-signed` },
          { id: 'signed', label: 'Documents signed', align: 'right', firstSortDesc: true, value: (row) => row.signedByMonth, render: (row) => `${row.signedByMonth} of ${row.documents}`, title: (row) => ioccTreeSignedText(row) },
          { id: 'type', label: 'Release type', value: (row) => row.type, render: (row) => row.type || '—' },
          { id: 'container', label: 'Container', value: (row) => row.container.id, render: (row) => <a href={row.container.url} target="_blank" rel="noreferrer">{row.container.id}</a> },
          { id: 'completed', label: 'Completed', value: (row) => row.completed ? 'Completed' : '', render: (row) => row.completed ? <Pill tone="open">Completed</Pill> : '—' },
          ...(joined ? [countedColumn<IoccTreeRow>((row) => joined.byRow.get(String(row.container.id)), () => `no QA/QE signature in ${monthName(counting!.month)}`)] : []),
          ...matchedFeatureColumns<IoccTreeRow>((row) => matches.get(row.container.id)?.feature, hoursOf),
          { id: 'match', label: 'QMS-0025 match', ...qmsColumn, value: (row) => boardMatchText(matches.get(row.container.id) ?? {}), render: (row) => <BoardMatchCell match={matches.get(row.container.id) ?? {}} azure={azure} stream={stream} title={titleOf(row)} assign={assign} featureSetup={featureSetup} /> },
        ]} />}
      {joined && <CountedMissing missing={joined.missing} />}
    </TablePanel>
    {report.issues.length > 0 && <Notice tone="warning"><details><summary>{report.issues.length} data issue{report.issues.length === 1 ? '' : 's'} to check (not counted, never silently dropped)</summary><ul>{report.issues.map((issue, index) => <li key={index}>{issue.text}</li>)}</ul></details></Notice>}
  </>
}
