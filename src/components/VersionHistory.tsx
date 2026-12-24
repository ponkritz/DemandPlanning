import { useMemo, useState } from 'react'
import { DataTable, type DataColumn } from './DataTable'
import { MultiSelect } from './MultiSelect'
import { TablePanel } from './ui'
import { changeText, versionHistory, versionReleases, type VersionRelease } from '../versionHistory'

// DOC-15: the Version history on the Documentation page — one row per release (Date, Version, Kind, Changes, Author, PR),
// newest first, read from the release notes of this build. Its Changes cell lists the changes'
// titles, separated by "; " (the full text in search and Export). Kind filter and search narrow it.
const columns: DataColumn<VersionRelease>[] = [
  { id: 'date', label: 'Date', value: (row) => row.date, firstSortDesc: true },
  // Sorted by the order of the release notes (newest first), not as text: 15.5.0 is newer than 9.0.0.
  { id: 'version', label: 'Version', value: (row) => 100000 - row.order, render: (row) => row.version.startsWith('before') ? row.version : `v${row.version}`, exportValue: (row) => row.version, shown: (row) => row.version, firstSortDesc: true, groupable: false },
  { id: 'kind', label: 'Kind', value: (row) => row.kinds.join(', ') },
  { id: 'changes', label: 'Changes', value: (row) => row.changes.map(changeText).join(' · '), render: (row) => row.changes.map((change) => change.title || change.text).join('; '), groupable: false },
  { id: 'author', label: 'Author', value: (row) => row.author ?? '' },
  { id: 'pr', label: 'PR', value: (row) => row.prs.join(', '), render: (row) => row.prs.map((pr) => `#${pr}`).join(', '), exportValue: (row) => row.prs.map((pr) => `#${pr}`).join(', '), align: 'right', groupable: false },
]

export function VersionHistory({ source }: { source: string }) {
  const rows = useMemo(() => versionReleases(versionHistory(source)), [source])
  const kinds = useMemo(() => [...new Set(rows.flatMap((row) => row.kinds))].sort((a, b) => a.localeCompare(b)), [rows])
  const [chosen, setChosen] = useState<string[]>([])
  const [text, setText] = useState('')
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = rows.filter((row) => (!chosen.length || row.kinds.some((kind) => chosen.includes(kind))) && words.every((word) => `v${row.version} ${row.date} ${row.kinds.join(' ')} ${row.changes.map(changeText).join(' ')} ${row.author ?? ''} ${row.prs.map((pr) => `#${pr}`).join(' ')}`.toLowerCase().includes(word)))
  const toolbar = <div className="button-row" role="group" aria-label="Version history filters">
    <MultiSelect label="Kind" options={kinds.map((kind) => [kind, kind])} value={chosen} onChange={setChosen} />
    <input type="search" placeholder="Search…" aria-label="Search the version history" value={text} onChange={(event) => setText(event.target.value)} />
    <button type="button" className="ghost" onClick={() => { setChosen([]); setText('') }}>Reset filters</button>
  </div>
  return <TablePanel title="Version history" info="Every version of this build's app, newest first: one row per release with its date, the kinds of its changes, the changes (their titles; search and Export use the full text), its author and its pull request. Read from docs/RELEASE-NOTES.md (Release notes), written by CI for each merged change." count={`${shown.length} of ${rows.length} versions`}>
    <DataTable id="version-history" columns={columns} rows={shown} toolbar={toolbar} rowKey={(row) => row.version} exportName="Version history" defaultSort={{ id: 'version', desc: true }} empty={rows.length ? 'No version matches the filters.' : 'No release notes in this build.'} />
  </TablePanel>
}
