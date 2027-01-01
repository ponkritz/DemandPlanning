import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { recordJob } from '../backgroundJobs'
import { utcToday } from '../businessTime'
import { downloadXlsx } from '../download'
import { formatDateTime, formatShortDate, monthName } from '../format'
import { dueMonth, maxSnapshotPages, parseSnapshot, parseSnapshotSetup, serializeSnapshotSetup, snapshotDay, snapshotParts, snapshotName, snapshotRecords, snapshotTabName, type PulseSnapshot, type SnapshotCell, type SnapshotPage, type SnapshotPlace, type SnapshotTable, type SnapshotWait } from '../pulseSnapshot'
import { prepareSnapshot, saveSnapshot, snapshotsVersion, subscribeSnapshots, type SnapshotBase, type SnapshotEnv } from '../pulseSnapshotSave'
import { snapshotWaits, snapshotWorkbook } from '../pulseSnapshotTables'
import { useCan, useWriteBlock } from '../useCan'
import type { GitStorage } from '../useGitStorage'
import { DataTable, type DataColumn } from './DataTable'
import { useTableDefaults } from './tableDesign'
import { EmptyState, Modal, Notice, Panel, SettingsSummary, TablePanel } from './ui'

// PSN-04…PSN-08: Pulse Check → Monthly snapshots. One month's saved figures, read-only, as the file in Git holds them.
type Row = { key: number; cells: SnapshotCell[] }
function SnapshotTableView({ table, month }: { table: SnapshotTable; month: string }) {
  const columns = useMemo(() => table.columns.map((column, at): DataColumn<Row> => ({
    id: column.label, label: column.label, value: (row) => row.cells[at],
    ...(column.type === 'number' ? { align: 'right' as const } : {}),
    ...(column.type === 'date' ? { render: (row: Row) => formatShortDate(String(row.cells[at] ?? '')) || '—' } : {}),
    ...(column.type === 'link' ? { sortable: false, render: (row: Row) => { const url = String(row.cells[at] ?? ''); return /^https:\/\//i.test(url) ? <a href={url} target="_blank" rel="noreferrer">Open</a> : '—' } } : {}),
  })), [table])
  const rows = useMemo(() => table.rows.map((cells, key) => ({ key, cells })), [table])
  return <TablePanel title={table.title} detail={table.note}><DataTable id={`pulse-snapshot-${table.id}`} columns={columns} rows={rows} rowKey={(row) => String(row.key)} exportName={`pulse-snapshot-${month}-${table.id}`} empty="Nothing in this month." /></TablePanel>
}

function SnapshotView({ snapshot, monthField, place }: { snapshot: PulseSnapshot; monthField: ReactNode; place: SnapshotPlace }) {
  const tableDefaults = useTableDefaults(), can = useCan()
  const tabOf = (table: SnapshotTable) => snapshotTabName(table, place), tabs = [...new Set(snapshot.tables.map(tabOf))]
  const [picked, setPicked] = useState(''), tab = tabs.includes(picked) ? picked : tabs[0]
  const download = () => downloadXlsx(snapshotWorkbook(snapshot, tableDefaults.excelDateFormat), `pulse-check-snapshot-${snapshot.month}.xlsx`)
  return <>
    {snapshot.notes.length > 0 && <Notice tone="warning"><strong>Saved with older or missing data:</strong> {snapshot.notes.join(' ')}</Notice>}
    <div className="dash-filters">{monthField}<label className="dash-select">Page<select aria-label="Page" value={tab} onChange={(event) => setPicked(event.currentTarget.value)}>{tabs.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label>
      {can('data.export') && tableDefaults.exportFormats.includes('xlsx') && <button type="button" className="ghost" onClick={download}>Download (Excel)</button>}</div>
    <p className="dash-scope">Saved on {formatDateTime(snapshot.savedAt)} by {snapshot.savedBy}. Read only: a later fetch or setting changes nothing here.</p>
    {snapshot.tables.filter((table) => tabOf(table) === tab).map((table) => <SnapshotTableView key={table.id} table={table} month={snapshot.month} />)}
  </>
}

// PSN-09: Edit pages… — the pages the next snapshots hold, for everyone.
function PagesDialog({ choices, chosen, onSave, onClose }: { choices: { title: string; pages: SnapshotPage[] }[]; chosen: SnapshotPage[]; onSave: (pages: SnapshotPage[]) => Promise<void>; onClose: () => void }) {
  const [picked, setPicked] = useState(() => new Set(chosen.map((page) => page.key)))
  const [error, setError] = useState(''), [saving, setSaving] = useState(false)
  const all = choices.flatMap((group) => group.pages)
  const why = !picked.size ? 'Choose at least one page.' : picked.size > maxSnapshotPages ? `Choose at most ${maxSnapshotPages} pages.` : ''
  const toggle = (key: string) => setPicked((current) => { const next = new Set(current); if (!next.delete(key)) next.add(key); return next })
  const save = async () => { setSaving(true); setError(''); try { await onSave(all.filter((page) => picked.has(page.key))); onClose() } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); setSaving(false) } }
  return <Modal eyebrow="MONTHLY SNAPSHOTS" title="Pages in the snapshot" onClose={onClose}>
    <p className="dash-scope">For the next snapshots, for everyone. Months already saved do not change. Everyone who sees Pulse Check sees the pages chosen here.</p>
    {choices.filter((group) => group.pages.length).map((group) => <fieldset key={group.title} className="milestone-choices"><legend>{group.title}</legend>
      {group.pages.map((page) => <label key={page.key} className="checkbox-label"><input type="checkbox" checked={picked.has(page.key)} onChange={() => toggle(page.key)} /> {page.name}</label>)}
    </fieldset>)}
    {error && <Notice tone="error">{error}</Notice>}
    {why && <p className="muted">{why}</p>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={Boolean(why) || saving} onClick={() => void save()}>Save to Git</button></div>
  </Modal>
}

export function PulseSnapshots({ git, base, isSample }: { git: GitStorage; base: SnapshotBase; isSample: boolean }) {
  const { can, why } = useWriteBlock()
  const version = useSyncExternalStore(subscribeSnapshots, snapshotsVersion)
  const { listPulseSnapshots, readPulseSnapshot, readSnapshotSetup, connected } = git
  const [months, setMonths] = useState<string[] | null>(null), [error, setError] = useState('')
  const [setup, setSetup] = useState<{ pages: SnapshotPage[]; sha: string | null } | null>(null)
  const [chosen, setChosen] = useState(''), [shown, setShown] = useState<{ month: string; snapshot?: PulseSnapshot; error?: string } | null>(null)
  const [open, setOpen] = useState<'' | 'pages' | 'save'>(''), [pending, setPending] = useState<{ env: SnapshotEnv; waits: SnapshotWait[] } | null>(null)
  const due = dueMonth(utcToday())
  useEffect(() => {
    if (!connected || isSample) return
    let active = true
    void Promise.all([listPulseSnapshots(), readSnapshotSetup()]).then(([list, file]) => { if (!active) return; setMonths(list); setSetup({ pages: parseSnapshotSetup(file.text), sha: file.sha }); setError('') }).catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : String(failure)) })
    return () => { active = false }
  }, [connected, isSample, listPulseSnapshots, readSnapshotSetup, version])
  const month = months?.includes(chosen) ? chosen : months?.[0] ?? ''
  useEffect(() => {
    if (!month) return
    let active = true
    void readPulseSnapshot(month).then((text) => { if (active) setShown(text == null ? { month, error: 'The file was not found in Git storage.' } : { month, snapshot: parseSnapshot(text, month) }) }).catch((failure: unknown) => { if (active) setShown({ month, error: failure instanceof Error ? failure.message : String(failure) }) })
    return () => { active = false }
  }, [month, readPulseSnapshot])
  // What the due month waits for: only worked out while it is not saved.
  const missing = months !== null && !months.includes(due)
  const latest = useRef({ git, base })
  useEffect(() => { latest.current = { git, base } })
  useEffect(() => {
    if (!missing || !setup) return
    let active = true
    void prepareSnapshot(latest.current.git, latest.current.base).then((env) => { if (active) setPending({ env, waits: snapshotWaits(env, due) }) }).catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : String(failure)) })
    return () => { active = false }
  }, [missing, due, setup])
  if (isSample) return <EmptyState title="No snapshots with the sample data." detail="Snapshots are kept in Git storage, which the synthetic sample does not use." />
  if (!connected) return <EmptyState title="Git storage is not connected." detail="Snapshots are kept in Git storage (My settings → Connections)." />
  const mayNot = why('pulse.snapshot') || (git.readOnly ? 'View only: your Git token can read but not save.' : '')
  const named = (page: SnapshotPage): SnapshotPage => ({ key: page.key, name: snapshotName(page.key, page.name, base.place) })
  const choices = setup && [
    { title: 'Pulse Check and Team Capacity', pages: snapshotParts.map(named) },
    { title: 'Risks, improvements and AI initiatives', pages: snapshotRecords.filter((page) => base.records[page.key as 'risks'].on || setup.pages.some((entry) => entry.key === page.key)).map(named) },
    { title: 'On-Demand pages (shared pages only)', pages: [...base.onDemand.map((page) => named({ key: `page:${page.id}`, name: page.name })), ...setup.pages.filter((page) => page.key.startsWith('page:') && !base.onDemand.some((entry) => `page:${entry.id}` === page.key)).map((page) => ({ ...page, name: `${page.name} (not found)` }))] },
  ]
  const savePages = async (pages: SnapshotPage[]) => {
    const text = serializeSnapshotSetup(pages), saved = await git.writeSnapshotSetup(text, setup?.sha ?? null, 'Pages of the Pulse Check snapshot')
    setSetup({ pages: parseSnapshotSetup(text), sha: saved.sha })
    recordJob('pulse-snapshot-pages', 'Pages in the snapshot', { text: `Saved: ${pages.length} page${pages.length === 1 ? '' : 's'}.` })
  }
  const monthField = <label className="dash-select">Snapshot of<select aria-label="Snapshot of" value={month} onChange={(event) => setChosen(event.currentTarget.value)}>{(months ?? []).map((entry) => <option key={entry} value={entry}>{monthName(entry)}</option>)}</select></label>
  const waitText = (wait: SnapshotWait) => `${wait.name} (${wait.fetchedAt ? `read on ${formatShortDate(wait.fetchedAt)}` : 'no data here'})`
  return <>
    <Panel title="Monthly snapshots" info={<p>From the {snapshotDay}th, the app saves the previous month once, at the first start by someone who may. The figures are stored as they were shown, so nothing changes them later. It waits for data read after the month ended.</p>}>
      {error && <Notice tone="error">{error}</Notice>}
      {setup && <SettingsSummary rows={[['Pages in the snapshot', <ul className="snapshot-pages">{setup.pages.map((page) => <li key={page.key}>{named(page).name}</li>)}</ul>, <button key="edit" type="button" className="ghost" disabled={Boolean(mayNot)} title={mayNot} onClick={() => setOpen('pages')}>Edit pages…</button>]]} />}
      {setup && mayNot && <p className="muted">{mayNot}</p>}
      {missing && <Notice tone="warning"><p><strong>{monthName(due)} is not saved yet.</strong> {!pending ? '' : pending.waits.length ? `It waits for newer data: ${pending.waits.map(waitText).join(', ')}.` : 'It is saved at the next start of the app by someone who may save it.'}</p>
        {can('pulse.snapshot') && !git.readOnly && <button type="button" className="ghost" disabled={!pending} onClick={() => setOpen('save')}>Save snapshot…</button>}</Notice>}
      {!months && !error && <p className="muted" role="status">Loading the snapshots…</p>}
      {months && !months.length && <EmptyState title="No month is saved yet." />}
    </Panel>
    {shown?.month === month && shown.error && <div className="dash-filters">{monthField}</div>}
    {shown?.month === month && shown.error && <Notice tone="error">{shown.error}</Notice>}
    {shown?.month === month && shown.snapshot && <SnapshotView key={month} snapshot={shown.snapshot} monthField={monthField} place={base.place} />}
    {open === 'pages' && setup && choices && <PagesDialog choices={choices} chosen={setup.pages} onSave={savePages} onClose={() => setOpen('')} />}
    {open === 'save' && pending && <Modal eyebrow="MONTHLY SNAPSHOTS" title={`Save the snapshot of ${monthName(due)}`} form={false} onClose={() => setOpen('')}>
      <p>The snapshot is saved for everyone and cannot be changed, replaced or removed in the app.</p>
      {pending.waits.length > 0 && <Notice tone="warning">Older or missing data goes in as it is: {pending.waits.map(waitText).join(', ')}.</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setOpen('')}>Cancel</button><button type="button" className="primary" onClick={() => { setOpen(''); saveSnapshot(git, pending.env, due) }}>Save snapshot</button></div>
    </Modal>}
  </>
}
