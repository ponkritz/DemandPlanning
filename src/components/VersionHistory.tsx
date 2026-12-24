import { useMemo, useState } from 'react'
import { DataTable, type DataColumn } from './DataTable'
import { MultiSelect } from './MultiSelect'
import { TablePanel } from './ui'
import { changeText, versionHistory, versionReleases, type VersionRelease } from '../versionHistory'
import { versionAuthors } from '../versionAuthors'

const authorsOf = (row: VersionRelease) => (versionAuthors[row.version] ?? []).map(({ login, name }) => name ? `${name} (@${login})` : `@${login}`).join(', ')
// DOC-15: the Version history on the Documentation page — one row per release (Date, Version, Kind, Changes, PR, Author),
// newest first, read from the release notes of this build. Its Changes cell lists the changes'
// titles, separated by "; " (the full text in search and Export). Kind filter and search narrow it.
const columns: DataColumn<VersionRelease>[] = [
  { id: 'date', label: 'Date', value: (row) => row.date, firstSortDesc: true },
  // Sorted by the order of the release notes (newest first), not as text: 15.5.0 is newer than 9.0.0.
  { id: 'version', label: 'Version', value: (row) => 100000 - row.order, render: (row) => row.version.startsWith('before') ? row.version : `v${row.version}`, exportValue: (row) => row.version, shown: (row) => row.version, firstSortDesc: true, groupable: false },
  { id: 'kind', label: 'Kind', value: (row) => row.kinds.join(', ') },
  { id: 'changes', label: 'Changes', value: (row) => row.changes.map(changeText).join(' · '), render: (row) => row.changes.map((change) => change.title || change.text).join('; '), groupable: false },
  { id: 'pr', label: 'PR', value: (row) => row.prs?.map((pr) => `#${pr}`).join(', ') ?? '', align: 'right', groupable: false },
  { id: 'author', label: 'Author', value: authorsOf, hint: 'GitHub accounts that merged the pull requests in this release.' },
]

export function VersionHistory({ source }: { source: string }) {
  const rows = useMemo(() => versionReleases(versionHistory(source)), [source])
  const kinds = useMemo(() => [...new Set(rows.flatMap((row) => row.kinds))].sort((a, b) => a.localeCompare(b)), [rows])
  const [chosen, setChosen] = useState<string[]>([])
  const [text, setText] = useState('')
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown = rows.filter((row) => (!chosen.length || row.kinds.some((kind) => chosen.includes(kind))) && words.every((word) => `v${row.version} ${row.date} ${row.kinds.join(' ')} ${row.changes.map(changeText).join(' ')} ${row.prs?.map((pr) => `#${pr}`).join(' ') ?? ''} ${authorsOf(row)}`.toLowerCase().includes(word)))
  return <TablePanel title="Version history" info="Every version of this build's app, newest first: one row per release with its date, kinds of changes, changes, pull requests and the GitHub accounts that merged them. An empty Author means the merge could not be identified. Read from the release notes and GitHub merge records bundled with this build." count={`${shown.length} of ${rows.length} versions`}>
    <div className="button-row" role="group" aria-label="Version history filters">
      <MultiSelect label="Kind" options={kinds.map((kind) => [kind, kind])} value={chosen} onChange={setChosen} />
      <input type="search" placeholder="Search…" aria-label="Search the version history" value={text} onChange={(event) => setText(event.target.value)} />
      <button type="button" className="ghost" onClick={() => { setChosen([]); setText('') }}>Reset filters</button>
    </div>
    <DataTable id="version-history" columns={columns} rows={shown} rowKey={(row) => row.version} exportName="Version history" defaultSort={{ id: 'version', desc: true }} limit={300} empty={rows.length ? 'No version matches the filters.' : 'No release notes in this build.'} />
  </TablePanel>
}
