import { useState } from 'react'
import { DataTable, type DataColumn } from './DataTable'
import { MultiSelect } from './MultiSelect'
import { ChangeHistory } from './ChangeHistory'
import { Modal, Notice, TablePanel, WriteBlocked } from './ui'
import { runInBackground, recordJob } from '../backgroundJobs'
import { formatDate, formatDateTime, plural } from '../format'
import { changeLogRows, historyItems, personLog, whatGroup, logFolderName, type ChangeLogRow } from '../peopleLog'
import type { PeopleLogState } from '../usePeopleLog'

const failureText = (failure: unknown) => failure instanceof Error ? failure.message : String(failure)
import { maxVersions, type BackfillPlan } from '../peopleBackfill'
import type { BackfillProgress } from '../peopleLog'
import type { GitStorage } from '../useGitStorage'

// PAL-05…PAL-10: what People & access shows of its change log — the person's History (in their drawer) and the Change
// log table — and the Tool Owner's Fill the log from Git history…. Only the managers (Edit people or Edit roles and
// members, PAL-06) get any of it: for everyone else the caller passes enabled = false and nothing is read.

// PAL-07: the last section of the person's drawer.
export function PersonHistory({ log, name, names, email }: { log: PeopleLogState; name: string; names: string[]; email?: string }) {
  if (!log.enabled) return null
  if (log.loading && !log.entries.length) return <section className="od-history" aria-label="History"><h3>History</h3><p className="muted" role="status">Loading the History…</p></section>
  const items = historyItems(personLog(log.entries, [name, ...names], email), (day) => formatDate(day))
  return <ChangeHistory items={items} empty={log.error ? `The History was not read: ${log.error}` : `No changes recorded for ${name} yet.`} footer={`Every saved change is kept in Git, one file per year (${logFolderName}/); nothing is deleted.`} />
}

// PAL-09: what the log proves, and what it does not.
const changeLogInfo = <>
  <p>The log records the changes saved <strong>by this app</strong> in People &amp; access from this release on, and the changes filled in from the Git history (Fill the log from Git history…, marked "from Git history").</p>
  <p><strong>Who</strong> is the work email set in My settings on the saver's computer: it is not verified (CON-41). An entry from Git history names the app user of the commit, else the commit's author name.</p>
  <p>Anyone with write access to the data repository can edit the files in {logFolderName}/ outside the app: the <strong>Git history</strong> of {logFolderName}/ is the record of such edits.</p>
  <p>Being hidden in the app does not keep the files from people who can read the repository.</p>
</>

// PAL-08: the Change log on People & access (DataTable in a TablePanel, UI-STANDARDS §5) with its filters (§7).
export function ChangeLogPanel({ log, git, fill }: { log: PeopleLogState; git: Pick<GitStorage, 'planPeopleBackfill' | 'runPeopleBackfill'>; fill: { show: boolean; blocked: string } }) {
  const [what, setWhat] = useState<string[]>([])
  const [role, setRole] = useState<string[]>([])
  const [who, setWho] = useState<string[]>([])
  const [planning, setPlanning] = useState(false)
  const [plan, setPlan] = useState<{ plan: BackfillPlan; progress: BackfillProgress } | null>(null)
  const rows = changeLogRows(log.entries, (day) => formatDate(day))
  const shown = rows.filter((row) => (!what.length || what.includes(whatGroup(row.entry))) && (!role.length || role.includes(row.role)) && (!who.length || who.includes(row.who)))
  const options = (values: string[]): [string, string][] => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b)).map((value) => [value, value])
  const changed = what.length > 0 || role.length > 0 || who.length > 0
  const columns: DataColumn<ChangeLogRow>[] = [
    { id: 'when', label: 'When', value: (row) => row.at, shown: (row) => formatDateTime(row.at), render: (row) => formatDateTime(row.at), firstSortDesc: true, groupable: false },
    { id: 'who', label: 'Who', value: (row) => row.who },
    { id: 'what', label: 'What', value: (row) => row.what },
    { id: 'change', label: 'Change', value: (row) => row.note ? `${row.change} (${row.note})` : row.change, render: (row) => <>{row.change}{row.note && <small className="change-log-note">{row.note}</small>}</> },
  ]
  const firstLiveAt = log.entries.filter((entry) => !entry.source).map((entry) => entry.at).sort()[0]
  async function openFill() {
    setPlanning(true)
    try { setPlan(await git.planPeopleBackfill(firstLiveAt)) } catch (failure) { recordJob('people-log:fill', 'Fill the log from Git history', { text: `The Git history was not read: ${failureText(failure)}`, failed: true }) } finally { setPlanning(false) }
  }
  function startFill(chosen: { plan: BackfillPlan; progress: BackfillProgress }) {
    setPlan(null)
    runInBackground('people-log:fill', 'Fill the log from Git history', async (progress, signal) => {
      progress(`Reading Git history: 0 of ${Math.min(chosen.plan.toRead, maxVersions)} commits`)
      const result = await git.runPeopleBackfill(chosen.plan, chosen.progress, { signal, onProgress: progress })
      log.reload()
      const parts = [`${plural(result.read, 'version')} read; ${plural(result.entries, 'entry', 'entries')} written to ${logFolderName}/ in ${plural(result.batches, 'commit')}.`]
      if (result.stopped) parts.push('Stopped: what was read so far is written.')
      if (result.skipped.length) parts.push(`Skipped (could not be read or understood): ${result.skipped.join('; ')}.`)
      if (result.left) parts.push(`${plural(result.left, 'commit')} not read yet: run Fill the log from Git history… again later.`)
      return { text: parts.join(' '), failed: result.skipped.length > 0 }
    }, Date.now, true)
  }
  const toolbar = <span className="people-filters">
    <MultiSelect label="What" options={options(rows.map((row) => whatGroup(row.entry)))} value={what} onChange={setWhat} />
    <MultiSelect label="Role" options={options(rows.map((row) => row.role))} value={role} onChange={setRole} />
    <MultiSelect label="Who" options={options(rows.map((row) => row.who))} value={who} onChange={setWho} search />
    <button type="button" className="ghost" disabled={!changed} onClick={() => { setWhat([]); setRole([]); setWho([]) }}>Reset filters</button>
  </span>
  return <TablePanel className="admin-section change-log-panel" eyebrow="PEOPLE & ACCESS" title="Change log" info={changeLogInfo} count={`${shown.length} of ${plural(rows.length, 'change')}`}
    action={fill.show ? <button type="button" className="ghost" disabled={Boolean(fill.blocked) || planning} title={fill.blocked || undefined} onClick={() => void openFill()}>{planning ? 'Reading the list of commits…' : 'Fill the log from Git history…'}</button> : undefined}>
    {fill.show && <WriteBlocked reason={fill.blocked} />}
    {log.problems.length > 0 && <Notice tone="warning">{log.problems.join(' ')}</Notice>}
    {log.error && <Notice tone="error">The change log was not read: {log.error}</Notice>}
    {log.loading && !log.entries.length ? <p className="muted" role="status">Loading the change log…</p>
      : <DataTable id="admin:change-log" className="change-log-table" columns={columns} rows={shown} rowKey={(row) => row.id} exportName="People and access change log" toolbar={toolbar}
        defaultSort={{ id: 'when', desc: true }} empty={rows.length ? 'No change matches the filters.' : 'No changes recorded yet.'} />}
    {plan && <FillDialog plan={plan.plan} onClose={() => setPlan(null)} onFill={() => startFill(plan)} />}
  </TablePanel>
}

// PAL-10: the confirmation — per file how many commits will be read, about how many GitHub requests, and that the
// entries name the people of those commits.
function FillDialog({ plan, onClose, onFill }: { plan: BackfillPlan; onClose: () => void; onFill: () => void }) {
  const reading = Math.min(plan.toRead, maxVersions)
  const requests = reading + Math.max(1, Math.ceil(reading / 100)) * 5
  return <Modal eyebrow="PEOPLE & ACCESS · CHANGE LOG" title="Fill the log from Git history" onClose={onClose} form={false}>
    <p>The change log is filled once from the Git history of these files, oldest to newest:</p>
    <ul className="fill-files">{plan.files.filter((file) => file.commits > 0).map((file) => <li key={file.path}><strong>{file.path}</strong>: {plural(file.commits, 'commit')}</li>)}</ul>
    {plan.toRead ? <>
      <p>{plural(reading, 'version')} will be read{plan.toRead > maxVersions ? ` now (at most ${maxVersions.toLocaleString('en-US')} per run; the other ${(plan.toRead - maxVersions).toLocaleString('en-US')} on a later run)` : ''}: about {requests.toLocaleString('en-US')} GitHub requests on your token (GitHub allows 5,000 an hour). Progress and Stop are in Background jobs.</p>
      <p>The entries name the people of those commits — the app user named in each commit, else its GitHub author name — and are written to {logFolderName}/ in Git, for everyone who can read the repository.</p>
    </> : <p className="muted">Nothing to read: the history of these files is in the log already.</p>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className="primary" disabled={!plan.toRead} onClick={onFill}>Fill the log</button></div>
  </Modal>
}
