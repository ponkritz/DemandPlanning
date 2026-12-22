import { useEffect, useRef, useState } from 'react'
import { runInBackground } from '../backgroundJobs'
import { DataTable, type DataColumn } from './DataTable'
import { EmptyState, Modal, Notice, Panel, Pill, WriteBlocked } from './ui'
import { useWriteBlock } from '../useCan'
import { betweenSuffix, collectionUrl, sprintRecheck, todaysIterationPairs, isCloudBase, readAzureIterations, readAzureWorkItems, timeWritingPlaceOf, updateAzureWorkItem, type AzureIteration } from '../azureDevOps'
import { timeWritingMonth } from '../azureInsights'
import { timeWritingMoveCandidates, type Me } from '../myWork'
import type { AzureWorkItem } from '../domain'
import type { AzureWorkspace } from '../useAzureWorkspace'
import { formatShortDate, plural } from '../format'
import { fetchAfterSave } from '../connectionSpeed'

const shortPath = (path: string) => path.split('\\').slice(1).join(' › ') || path

// BKL-61: Sprint check → "Move Time Writing items to the current Sprint…" — a one-off move of the person's open Time
// Writing stories and month Tasks of the current and later months that are still at the project root (made before
// BKL-60) to the current PI + Sprint, the Sprint new ones get (timeWritingPlaceOf). Confirmed in a pop-up that names the
// items and the Sprint; run as a background job with Sprint check's Move write (updateAzureWorkItem, Iteration Path
// only), each item read again first and left alone when it was moved, closed or removed meanwhile. Needs the right of
// Sprint check's Move (work.move); disabled with the reason without it, without a PAT, with the sample and on-premises.
export function MoveTimeWritingPanel({ azure, me, blocked }: { azure: AzureWorkspace; me: Me; blocked: string }) {
  const write = useWriteBlock()
  const [open, setOpen] = useState(false)
  const rows = timeWritingMoveCandidates(azure.items, me)
  const stories = rows.filter((item) => item.workItemType === 'User Story').length
  // On-premises servers are read-only (the transport refuses the write too): said before anything is tried.
  const onPremises = azure.config && !isCloudBase(collectionUrl(azure.config)) ? 'The Time Writing connection is on-premises (read-only): nothing is moved.' : ''
  const why = blocked || onPremises || write.why('work.move')
  const opener = useRef<HTMLButtonElement>(null)
  return <Panel className="action-card" eyebrow="SPRINT · TIME WRITING" title="Time Writing items at the project root" info="Time Writing stories and month Tasks are operational: they carry the PI and Sprint of the day they are created and are not counted as work here or on Backlog Health. Items created before that sit at the project root; this moves your open ones — the Time Writing stories and the month Tasks of this month and later — to the current PI + Sprint once. Earlier months, Closed and Removed items stay where they are.">
    {rows.length ? <>
      <p>{plural(rows.length, 'open Time Writing item')} of yours {rows.length === 1 ? 'is' : 'are'} still at the project root ({stories} Time Writing stor{stories === 1 ? 'y' : 'ies'}, {plural(rows.length - stories, 'month Task')}).</p>
      <div className="button-row"><WriteBlocked reason={why} /><button ref={opener} type="button" className="primary" disabled={Boolean(why)} title={why || undefined} onClick={() => setOpen(true)}>Move Time Writing items to the current Sprint…</button></div>
    </> : <EmptyState title="No Time Writing item of yours is left at the project root." detail="New Time Writing stories and month Tasks get the current PI + Sprint when they are created." />}
    {open && !why && <MoveTimeWritingDialog azure={azure} rows={rows} onClose={() => setOpen(false)} restoreFocus={() => opener.current} />}
  </Panel>
}

const rowKey = (item: AzureWorkItem) => String(item.id)
function MoveTimeWritingDialog({ azure, rows, onClose, restoreFocus }: { azure: AzureWorkspace; rows: AzureWorkItem[]; onClose: () => void; restoreFocus: () => HTMLElement | null }) {
  const [iterations, setIterations] = useState<AzureIteration[] | null>(null)
  const [error, setError] = useState('')
  // The items as they were when the pop-up opened; the Sprint read once now.
  const [opened] = useState(() => ({ config: azure.config!, pat: azure.pat, rows }))
  useEffect(() => {
    let active = true
    readAzureIterations(opened.config, opened.pat).then((all) => { if (active) setIterations(all) }, (failure) => { if (active) setError(`${failure instanceof Error ? failure.message : 'The team’s iterations could not be read.'} Nothing is moved.`) })
    return () => { active = false }
  }, [opened.config, opened.pat])
  const list = opened.rows
  const pair = iterations ? todaysIterationPairs(iterations)[0] : undefined // NAV-59: between Sprints, the last ended Sprint
  const target = iterations && pair ? timeWritingPlaceOf(iterations, opened.config.project).path : ''
  const columns: DataColumn<AzureWorkItem>[] = [
    { id: 'id', label: 'ID', value: (item) => item.id, render: (item) => item.url ? <a href={item.url} target="_blank" rel="noreferrer">#{item.id}</a> : `#${item.id}`, align: 'right', groupable: false },
    { id: 'type', label: 'Type', value: (item) => item.workItemType === 'Task' ? 'Month Task' : 'Time Writing story', render: (item) => <Pill>{item.workItemType === 'Task' ? 'Month Task' : 'Time Writing story'}</Pill> },
    { id: 'title', label: 'Title', value: (item) => item.title },
    { id: 'month', label: 'Month', value: (item) => timeWritingMonth(item.title) ?? '' },
    { id: 'state', label: 'State', value: (item) => item.state },
    { id: 'iteration', label: 'Iteration now', value: (item) => item.iterationPath },
  ]
  function move() {
    if (!target || !list.length) return
    const { config, pat } = opened, to = target, chosen = list
    const label = `Move ${plural(chosen.length, 'Time Writing item')} to ${shortPath(to)}`
    const started = runInBackground('bulk:move-time-writing', label, async (progress) => {
      // NAV-59: the Sprint chosen is checked again right before the first write.
      progress('Checking the PI / Sprint…')
      const changed = await sprintRecheck(config, pat, to)
      if (changed) return { text: changed, failed: true }
      const moved: AzureWorkItem[] = [], failed: string[] = [], skipped: string[] = []
      progress('Reading the items again…')
      const now = new Map((await readAzureWorkItems(config, pat, chosen.map((item) => item.id))).map((item) => [item.id, item]))
      for (const [index, item] of chosen.entries()) {
        progress(`Moving ${index + 1} of ${chosen.length}…`)
        const fresh = now.get(item.id), state = fresh?.state.trim().toLowerCase() ?? ''
        if (!fresh || state === 'closed' || state === 'removed' || fresh.iterationPath.trim().toLowerCase() !== fresh.project.trim().toLowerCase()) { skipped.push(`#${item.id}`); continue }
        try { moved.push(await updateAzureWorkItem(config, pat, item.id, { iterationPath: to })) } catch (failure) { failed.push(`#${item.id}: ${failure instanceof Error ? failure.message : 'failed'}`) }
      }
      if (moved.length) azure.applyWorkItems(moved, 'Move Time Writing items', `${moved.length} Time Writing item(s) moved from the project root to ${to} (BKL-61): ${moved.map((entry) => `#${entry.id}`).join(', ')}.`)
      const text = `${moved.length} of ${chosen.length} moved to ${shortPath(to)}${moved.length ? ` (${moved.map((entry) => `#${entry.id}`).join(', ')})` : ''}.${skipped.length ? ` Left alone, moved, closed or removed meanwhile: ${skipped.join(', ')}.` : ''}${failed.length ? ` ${failed.length} failed — ${failed.join(' · ')}` : ''}`
      // SPD-09: every move confirmed — the items read back are merged above, nothing is fetched again. SPD-10: a failed move keeps the refresh.
      if (fetchAfterSave({ failed: failed.length })) { progress('Refreshing the backlog…'); await azure.refresh() }
      return { text, failed: failed.length > 0 }
    })
    if (!started) { setError('Time Writing items are already being moved (see the top bar).'); return }
    onClose()
  }
  const stop = error ? 'The current Sprint is not known.' : !iterations ? 'Waiting for the current Sprint.' : !target ? 'No current Sprint: nothing can be moved.' : ''
  return <Modal eyebrow="AZURE DEVOPS WRITE · SPRINT" title="Move Time Writing items to the current Sprint" full onClose={onClose} form={false} restoreFocus={restoreFocus}>
    <div>
      <div className="modal-scroll">
        {!iterations && !error && <p className="muted" role="status">Loading the current Sprint…</p>}
        {error && <Notice tone="error">{error}</Notice>}
        {iterations && !pair && <EmptyState title="No current Sprint found." detail="No team iteration with start and finish dates covering today under a PI: check the team’s iteration dates in Azure DevOps, then try again." />}
        {pair && <p>These {plural(list.length, 'item')} move from the project root to <strong>{pair.pi.name} › {pair.sprint.name}</strong> ({formatShortDate(pair.sprint.attributes?.startDate)} – {formatShortDate(pair.sprint.attributes?.finishDate)}){betweenSuffix(pair)}, the Sprint new Time Writing items get. Only the Iteration Path changes; the state and hours stay.</p>}
        <DataTable id="sprint-check:time-writing-move" groupFilter={false} rows={list} rowKey={rowKey} columns={columns} status={`${plural(list.length, 'item')}`} empty="No Time Writing item to move." />
      </div>
      <div className="modal-actions">
        <WriteBlocked reason={stop} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="primary" disabled={Boolean(stop)} title={stop || undefined} onClick={move}>Move {plural(list.length, 'item')}</button>
      </div>
    </div>
  </Modal>
}
