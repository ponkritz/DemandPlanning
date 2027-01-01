import { listJobs, runInBackground, subscribeJobs } from '../backgroundJobs'
import { useState, useSyncExternalStore } from 'react'
import { EmptyState, Notice, Page, Panel, Pill, WriteBlocked } from '../components/ui'
import { useWriteBlock } from '../useCan'
import { betweenSuffix, sprintRecheck, todaysIterationPairs, readAzureIterations, readChildItems, updateAzureWorkItem, type AzureIteration, type IterationPair } from '../azureDevOps'
import { capacityContext } from '../capacity'
import { canActivateHere, isMine, moveCandidates, undatedCandidates, stateCheckChildren, nextStateFor, stateChecks, type MoveStates, type StateCheck } from '../myWork'
import { activateFeatureOf, closeRelated } from '../closeChain'
import { closeChosen, closeTree, storyCloseRows, type CloseRow, type closeSelection } from '../closeList'
import { CloseItemsDialog } from '../components/CloseItemsDialog'
import { MoveTimeWritingPanel } from '../components/MoveTimeWritingItems'
import { isTimeWritingItem, notCountedLabel } from '../azureInsights'
type CloseSelection = ReturnType<typeof closeSelection>
import type { AzureWorkItem } from '../domain'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { MyWork } from '../useMyWork'
import type { PageProps } from './types'
import { fetchAfterSave } from '../connectionSpeed'
import { askConfirm } from '../confirm'

type Log = { tone: 'success' | 'error' | 'info'; text: string }
type Pair = IterationPair
const shortPath = (path: string) => path.split('\\').slice(1).join(' › ') || path

// Sprint check (ATM-07…ATM-09, ATM-20): move my pending User Stories from past Sprints to the current
// one, and the state checks of my Features and User Stories. ATM-33: Time Writing stories and month Tasks (operational)
// are never moved here and never trigger or satisfy a state check; the State checks tree lists them below a check,
// marked "Time Writing · not counted"; BKL-61 moves those left at the project root to the current Sprint once. Each asks for confirmation; after it the data is refreshed.
// Month Time Writing tasks are added on Time Writing.
// assign: who is creating (their email) and whether they may assign new work to someone else.
// The item's number as a link to it in Azure DevOps (new tab); plain text when no address is known.
function ItemLink({ item }: { item: Pick<AzureWorkItem, 'id' | 'url' | 'workItemType' | 'title'> }) {
  return item.url ? <a className="item-link" href={item.url} target="_blank" rel="noreferrer" title={`Open ${item.workItemType} #${item.id} in Azure DevOps`}>#{item.id}</a> : <>#{item.id}</>
}

// ATM-29: the backlog tree's look — a ⌄ / › toggle, the type icon and the linked title, indented by depth.
function TreeTitle({ item, depth, toggle }: { item: AzureWorkItem; depth: number; toggle?: { open: boolean; onClick: () => void } }) {
  return <div className="backlog-title" style={{ paddingLeft: depth * 20 }}>
    {toggle ? <button type="button" className="tree-toggle" aria-label={`${toggle.open ? 'Collapse' : 'Expand'} ${item.workItemType} ${item.id}`} aria-expanded={toggle.open} onClick={toggle.onClick}>{toggle.open ? '⌄' : '›'}</button> : <span className="tree-toggle" />}
    <span className={`backlog-type-icon backlog-type-${item.workItemType.toLowerCase().replaceAll(' ', '-')}`} aria-hidden="true">{item.workItemType === 'Feature' ? '♜' : item.workItemType === 'Task' ? '☑' : '▣'}</span>
    <a href={item.url} target="_blank" rel="noreferrer" title={item.title}>{item.title}</a>
  </div>
}
const StateDot = ({ state }: { state: string }) => <span className="backlog-state"><i className={`state-dot state-${state.toLowerCase().replaceAll(' ', '-')}`} />{state}</span>

export function SprintCheckPage({ azure, store, my }: { azure: AzureWorkspace; store: PageProps['store']; my: MyWork }) {
  const [busy, setBusy] = useState('')
  // Move runs as a background job (top bar); its button waits while one runs.
  const jobs = useSyncExternalStore(subscribeJobs, listJobs)
  const moving = jobs.some((job) => job.key === 'bulk:move' && job.state === 'running')
  const [log, setLog] = useState<Log[]>([])
  const [pairs, setPairs] = useState<Pair[] | null>(null)
  const [target, setTarget] = useState('')
  const [skipMove, setSkipMove] = useState<Set<number>>(new Set())
  // ATM-35: the stories without a Sprint chosen to move; none is chosen at first.
  const [pickMove, setPickMove] = useState<Set<number>>(new Set())
  const [iterations, setIterations] = useState<AzureIteration[]>([])
  const [moveStates, setMoveStates] = useState<MoveStates>('both')
  // ATM-29: State checks as a backlog tree — each row expands to the items below it.
  const [open, setOpen] = useState<Set<number>>(new Set())
  const toggle = (id: number) => setOpen((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const { config, pat } = azure
  const absenceEpicId = capacityContext(store.state).absenceEpicId
  // CON-102: Move needs work.move, the state buttons work.state; disabled with the reason when the viewer lacks it.
  const write = useWriteBlock(), moveWhy = write.why('work.move'), stateWhy = write.why('work.state')
  const blocked = azure.isSample ? 'Synthetic sample data is loaded: changes to Azure DevOps are disabled.' : !config || !pat.trim() ? 'Connect the Time Writing connection (with its PAT) to change items in Azure DevOps.' : ''
  // Both lists in ascending ID order.
  const toMove = (target ? moveCandidates(azure.items, my.me, target, iterations, absenceEpicId, undefined, moveStates) : []).toSorted((a, b) => a.item.id - b.item.id)
  const clearPicks = () => { setSkipMove(new Set()); setPickMove(new Set()) }
  const undated = (target ? undatedCandidates(azure.items, my.me, iterations, absenceEpicId, moveStates) : []).toSorted((a, b) => a.item.id - b.item.id)
  // ATM-35: another person's stories (chosen with Person) are never ticked for you, and the question names them.
  const self = !my.chosenName || Boolean(my.me.email) || !azure.creatorEmail.trim()
  const ticked = (id: number) => self ? !skipMove.has(id) : pickMove.has(id)
  const tick = (id: number, on: boolean) => { const [set, add] = self ? [setSkipMove, !on] as const : [setPickMove, on] as const; set((current) => { const next = new Set(current); if (add) next.add(id); else next.delete(id); return next }) }
  const chosen = [...toMove.filter(({ item }) => ticked(item.id)), ...undated.filter(({ item }) => pickMove.has(item.id))]
  // State checks over the shown person's Features and User Stories (see stateChecks).
  const checks = my.known ? stateChecks(azure.items, my.me, absenceEpicId) : []
  const checkText: Record<StateCheck['kind'], (check: StateCheck) => string> = {
    'close-feature': (check) => `All ${check.children.length} User Stor${check.children.length === 1 ? 'y is' : 'ies are'} Closed: the Feature should be Closed too.`,
    'close-story': (check) => `All ${check.children.length} Task${check.children.length === 1 ? ' is' : 's are'} Closed: the User Story should be Closed too.`,
    'activate-feature': (check) => `${check.children.length} of its User Stor${check.children.length === 1 ? 'y is' : 'ies are'} Active: the Feature should be Active too.`,
    'feature-old-pi': (check) => `The Feature is in ${shortPath(check.item.iterationPath) || 'no PI'} but its Active User Stor${check.children.length === 1 ? 'y is' : 'ies are'} in ${shortPath(check.targetPi ?? '')}: move the Feature to that PI.`,
    'feature-needs-active-story': (check) => check.children.length ? `The Feature is Active but none of its ${check.children.length} User Stor${check.children.length === 1 ? 'y is' : 'ies are'} Active: set at least one to Active.` : stateCheckChildren(azure.items, check.item).length ? 'The Feature is Active but has only Time Writing stories, which do not count: add a User Story of work and set it to Active.' : 'The Feature is Active but has no User Story: add one and set it to Active.',
  }
  // BKL-39: closing a Feature or User Story here opens the same pop-up as My Tasks [Board].
  const [closeAsk, setCloseAsk] = useState<{ item: AzureWorkItem; rows: CloseRow[] } | null>(null)
  async function closeSelected(item: AzureWorkItem, selection: CloseSelection) {
    setCloseAsk(null)
    if (blocked || !config) return
    setBusy(`check-${item.id}`)
    try {
      const result = await closeChosen(config, pat, selection)
      if (result.closed.length) { azure.applyWorkItems(result.closed, 'State check', result.closed.map((entry) => `#${entry.id} → ${entry.state}`).join(', ')); note({ tone: 'success', text: `Closed ${result.closed.map((entry) => `#${entry.id}`).join(', ')}.` }) }
      // BKL-43: the later months' Time Writing Tasks removed with 0 h.
      if (result.removed.length) { azure.applyWorkItems(result.removed, 'State check', result.removed.map((entry) => `#${entry.id} → Removed, 0 h`).join(', ')); note({ tone: 'success', text: `Removed the later months' Time Writing Tasks ${result.removed.map((entry) => `#${entry.id}`).join(', ')} (0 h).` }) }
      for (const text of [...result.failed, ...result.skipped]) note({ tone: result.failed.includes(text) ? 'error' : 'info', text })
      note({ tone: 'info', text: 'Refreshing data…' }); await azure.refresh()
    } finally { setBusy('') }
  }
  async function applyState(item: AzureWorkItem, state: string) {
    if (state === 'Closed' && (item.workItemType === 'Feature' || item.workItemType === 'User Story')) {
      const rows = item.workItemType === 'Feature' ? closeTree(azure.items, item, my.me) : storyCloseRows(azure.items, item, my.me)
      if (rows.length) { setCloseAsk({ item, rows }); return }
    }
    if (blocked || !config || !(await askConfirm({ eyebrow: 'AZURE DEVOPS WRITE', title: `Set #${item.id} to ${state}?`, body: `${item.workItemType} #${item.id} “${item.title}” is set to ${state} in Azure DevOps.`, action: `Set to ${state}` }))) return
    setBusy(`check-${item.id}`)
    // SPD-09: only this item written (read back and merged): nothing is fetched again. SPD-10: the full refresh when a
    // Feature was set to Active with it, related items were closed or a write failed.
    const outcome = { failed: 0, others: 0 }
    try {
      const updated = await updateAzureWorkItem(config, pat, item.id, { state }, undefined, item); azure.applyWorkItems([updated], 'State check', `#${item.id} ${item.state} → ${updated.state}`); note({ tone: 'success', text: `#${item.id} is now ${updated.state}.` })
      // ATM-28: a User Story set Active makes its New Feature Active too.
      if (state === 'Active' && updated.workItemType === 'User Story') { try { const feature = await activateFeatureOf(config, pat, azure.items, updated); if (feature) { outcome.others += 1; azure.applyWorkItems([feature], 'State check', `#${feature.id} → ${feature.state}`); note({ tone: 'success', text: `Feature #${feature.id} is now ${feature.state} too.` }) } } catch (failure) { outcome.failed += 1; note({ tone: 'error', text: `The Feature could not be set to Active: ${failure instanceof Error ? failure.message : 'update failed'}` }) } }
      // Closing the last open User Story offers to close its Feature too (closeChain).
      if (state === 'Closed') { const result = await closeRelated(config, pat, azure.items, updated, (question) => askConfirm({ eyebrow: 'AZURE DEVOPS WRITE', title: 'Close the related items too?', body: question, action: 'Close related items' })); outcome.others += result.closed.length; outcome.failed += result.failed.length; if (result.closed.length) { azure.applyWorkItems(result.closed, 'State check', result.closed.map((entry) => `#${entry.id} → ${entry.state}`).join(', ')); note({ tone: 'success', text: `Also closed ${result.closed.map((entry) => `#${entry.id}`).join(', ')}.` }) } for (const text of [...result.skipped, ...result.failed]) note({ tone: result.failed.includes(text) ? 'error' : 'info', text }) }
      if (fetchAfterSave(outcome)) { note({ tone: 'info', text: 'Refreshing data…' }); await azure.refresh() }
    }
    // SPD-10: a failed or unconfirmed write may still have reached Azure DevOps: fetch again.
    catch (failure) { outcome.failed += 1; note({ tone: 'error', text: `#${item.id}: ${failure instanceof Error ? failure.message : 'update failed'}` }); if (fetchAfterSave(outcome)) { note({ tone: 'info', text: 'Refreshing data…' }); await azure.refresh() } }
    finally { setBusy('') }
  }
  // ATM-30: move a Feature to the PI of its Active User Stories (Iteration Path only; the state stays).
  async function moveToPi(item: AzureWorkItem, pi: string) {
    if (blocked || !config || !(await askConfirm({ eyebrow: 'AZURE DEVOPS WRITE', title: `Move Feature #${item.id} to ${pi}?`, body: `Feature #${item.id} “${item.title}” moves to ${pi} in Azure DevOps.`, action: `Move to ${pi}` }))) return
    setBusy(`check-${item.id}`)
    try {
      // SPD-09: only the Feature's Iteration Path was written (read back and merged): nothing is fetched again.
      // ATM-30: the User Stories are read again: the move is still due only when their Active ones are still in that PI.
      const stories = await readChildItems(config, pat, item.id), others = azure.items.filter((entry) => entry.parentId !== item.id)
      if (!stateChecks([...others, ...stories], my.me, absenceEpicId).some((check) => check.kind === 'feature-old-pi' && check.item.id === item.id && check.targetPi === pi)) throw new Error('its User Stories changed in Azure DevOps meanwhile, so the move is no longer due. Nothing was changed.')
      const updated = await updateAzureWorkItem(config, pat, item.id, { iterationPath: pi }, undefined, item); azure.applyWorkItems([updated], 'State check', `#${item.id} ${item.iterationPath} → ${updated.iterationPath}`); note({ tone: 'success', text: `#${item.id} is now in ${shortPath(updated.iterationPath)}.` })
    }
    catch (failure) { note({ tone: 'error', text: `#${item.id}: ${failure instanceof Error ? failure.message : 'update failed'}` }); await azure.refresh() }
    finally { setBusy('') }
  }
  const note = (entry: Log) => setLog((current) => [entry, ...current].slice(0, 8))

  async function findSprint() {
    if (!config || !pat.trim()) return
    setBusy('sprint')
    try {
      const all = await readAzureIterations(config, pat)
      setIterations(all)
      const found = todaysIterationPairs(all) // NAV-59: between Sprints, the last ended Sprint
      setPairs(found); setTarget(found.length === 1 ? found[0].sprint.path : ''); clearPicks()
      if (!found.length) note({ tone: 'error', text: 'No current Sprint found: no team iteration with start and finish dates covering today under a PI.' })
    } catch (failure) { note({ tone: 'error', text: failure instanceof Error ? failure.message : 'Could not read iterations.' }) }
    finally { setBusy('') }
  }

  async function moveAll() {
    if (blocked || !config || !target) return
    const rows = chosen
    if (!rows.length || !(await askConfirm({ eyebrow: 'AZURE DEVOPS WRITE', title: `Move ${rows.length} item${rows.length === 1 ? '' : 's'}${self ? '' : ` of ${my.me.name}`}?`, body: `${self ? '' : `These are ${my.me.name}’s User Stories, not yours. `}${rows.length === 1 ? '1 item moves' : `${rows.length} items move`} to ${shortPath(target)} in Azure DevOps.`, action: `Move ${rows.length} item${rows.length === 1 ? '' : 's'}` }))) return
    // A background job: the page stays usable; the top bar shows progress and the result.
    const started = runInBackground('bulk:move', `Move ${rows.length} item${rows.length === 1 ? '' : 's'} to ${shortPath(target)}`, async (progress) => {
      // NAV-59: the Sprint chosen is checked again right before the first write.
      progress('Checking the PI / Sprint…')
      const changed = await sprintRecheck(config, pat, target)
      if (changed) return { text: changed, failed: true }
      const updated: AzureWorkItem[] = [], failed: string[] = []
      for (const [index, { item }] of rows.entries()) {
        progress(`Moving ${index + 1} of ${rows.length}…`)
        try { updated.push(await updateAzureWorkItem(config, pat, item.id, { iterationPath: target }, undefined, item)) } catch (failure) { failed.push(`#${item.id}: ${failure instanceof Error ? failure.message : 'failed'}`) }
      }
      azure.applyWorkItems(updated, 'Move to current sprint', `${updated.length} item(s) moved to ${target}`)
      const text = `${updated.length} moved to ${shortPath(target)}.${failed.length ? ` ${failed.length} failed — ${failed.join(' · ')}` : ''}`
      note({ tone: failed.length ? 'error' : 'success', text })
      // SPD-09: every move confirmed — the items read back are merged above, nothing is fetched again. SPD-10: a failed move keeps the refresh.
      if (fetchAfterSave({ failed: failed.length })) { progress('Refreshing the backlog…'); await azure.refresh() }
      return { text, failed: failed.length > 0 }
    })
    if (!started) note({ tone: 'info', text: 'A move is already running in the background (see the top bar).' })
  }

  return <Page>
    <section className="me-bar">
      <div><span className="eyebrow">WORK ASSIGNED TO</span><strong>{my.me.name ?? my.me.email ?? 'Not set'}</strong>{my.me.email && <small>{my.me.email}</small>}</div>
    </section>
    {!my.known ? <EmptyState title="Who are you in Azure DevOps?" detail="Set your work email in My settings, or choose your name with Person at the top right." />
      : <>
        {blocked && <Notice tone="warning">{blocked}</Notice>}
        {log.map((entry, index) => <Notice key={index} tone={entry.tone}>{entry.text}</Notice>)}
        <div className="sprint-full">
          <Panel className="action-card" eyebrow="SPRINT" title="Move to current PI + Sprint" info="Moves your User Stories in the chosen states from past Sprints to today’s Sprint and its PI. Stories with only a PI are listed too, not ticked. Features, Tasks and Time Writing stories stay.">
            {!pairs ? <button type="button" className="primary" disabled={Boolean(blocked) || busy === 'sprint'} onClick={() => void findSprint()}>{busy === 'sprint' ? 'Reading iterations…' : 'Find current Sprint'}</button>
              : !pairs.length ? <EmptyState title="No current Sprint found." detail="Check the team’s iteration dates in Azure DevOps." />
                : <>
                  <div className="view-switch" role="group" aria-label="States to move"><span>States</span><div className="segmented">{([['new', 'New'], ['active', 'Active'], ['both', 'Both']] as const).map(([value, text]) => <button key={value} type="button" aria-pressed={moveStates === value} onClick={() => { setMoveStates(value); clearPicks() }}>{text}</button>)}</div></div>
                  <label>Target<select value={target} onChange={(event) => { setTarget(event.target.value); clearPicks() }}>{!target && <option value="">Choose a Sprint…</option>}{pairs.map((pair) => <option key={pair.sprint.path} value={pair.sprint.path}>{pair.pi.name} › {pair.sprint.name} ({pair.sprint.attributes?.startDate?.slice(0, 10)} – {pair.sprint.attributes?.finishDate?.slice(0, 10)}){betweenSuffix(pair)}</option>)}</select></label>
                  {toMove.length ? <ul className="pick-list">{toMove.map(({ item }) => <li key={item.id}><label className="check"><input type="checkbox" checked={ticked(item.id)} onChange={(event) => tick(item.id, event.target.checked)} /><Pill>{item.workItemType}</Pill><ItemLink item={item} /> {item.title}<small>{shortPath(item.iterationPath)}</small></label></li>)}</ul> : <p className="muted">None of your pending items is in a past Sprint.</p>}
                  {undated.length > 0 && <><p><strong>Without a Sprint</strong> (only a PI). Tick the ones to move:</p><ul className="pick-list" aria-label="User Stories without a Sprint">{undated.map(({ item }) => <li key={item.id}><label className="check"><input type="checkbox" checked={pickMove.has(item.id)} onChange={(event) => setPickMove((current) => { const next = new Set(current); if (event.target.checked) next.add(item.id); else next.delete(item.id); return next })} /><Pill>{item.workItemType}</Pill><ItemLink item={item} /> {item.title}<small>{shortPath(item.iterationPath)}</small></label></li>)}</ul></>}
                  <div className="button-row"><WriteBlocked reason={moveWhy} /><button type="button" className="primary" title={moveWhy || undefined} disabled={Boolean(blocked) || Boolean(moveWhy) || moving || !chosen.length} onClick={() => void moveAll()}>{moving ? 'Moving…' : ((count) => `Move ${count} item${count === 1 ? '' : 's'}`)(chosen.length)}</button></div>
                </>}
          </Panel>
          {/* BKL-61: the one-off move of the Time Writing items still at the project root to the current PI + Sprint. */}
          <MoveTimeWritingPanel azure={azure} me={my.me} blocked={blocked} />
        </div>
        <Panel className="action-card state-checks" eyebrow="CHECK" title="State checks" info="Items whose state does not match their children: all children Closed → close the parent; an Active Feature needs an Active User Story and moves to its PI. Only Active Features are closed. Time Writing items are listed, not counted.">
          {checks.length > 0 && <WriteBlocked reason={write.note('work.state', 'work.move')} />}
          {checks.length ? <div className="backlog-table-scroll"><table className="backlog-table state-tree" aria-label="State checks">
            <thead><tr><th style={{ width: 70 }}>ID</th><th>Title</th><th style={{ width: 110 }}>State</th><th style={{ width: 150 }}>Assigned To</th><th>Check</th><th style={{ width: 200 }} aria-label="Action" /></tr></thead>
            <tbody>{checks.map((check) => {
              const item = check.item, expanded = open.has(item.id)
              const below = stateCheckChildren(azure.items, item)
              const next = check.kind === 'feature-needs-active-story' || check.kind === 'feature-old-pi' ? null : nextStateFor(item, azure.items)
              const saving = busy === `check-${item.id}`
              return [<tr key={`${check.kind}-${item.id}`} className="state-tree-row">
                <td><ItemLink item={item} /></td>
                <td><TreeTitle item={item} depth={0} toggle={below.length ? { open: expanded, onClick: () => toggle(item.id) } : undefined} /></td>
                <td><StateDot state={item.state} /></td>
                <td>{item.assignedTo || 'Unassigned'}</td>
                <td><span className={`state-check-text${check.kind === 'feature-needs-active-story' ? ' warning-text' : ''}`}>{checkText[check.kind](check)}</span></td>
                <td>{check.kind === 'feature-old-pi' && check.targetPi ? <button type="button" className="backlog-action" title={moveWhy || undefined} disabled={Boolean(blocked) || Boolean(moveWhy) || saving} onClick={() => void moveToPi(item, check.targetPi!)}>{saving ? 'Saving…' : `Move Feature to ${shortPath(check.targetPi)}`}</button>
                  : next ? <button type="button" className="backlog-action" disabled={(Boolean(blocked) && !(azure.isSample && next.state === 'Closed' && (item.workItemType === 'Feature' || item.workItemType === 'User Story'))) || Boolean(stateWhy) || saving} title={stateWhy || undefined} onClick={() => void applyState(item, next.state)}>{saving ? 'Saving…' : next.label}</button>
                  : check.kind === 'feature-needs-active-story' && below.some((child) => !isTimeWritingItem(child)) ? <button type="button" className="backlog-action" aria-expanded={expanded} onClick={() => toggle(item.id)}>{expanded ? 'Hide User Stories' : 'Choose a User Story'}</button>
                  : <a href={item.url} target="_blank" rel="noreferrer">Open in Azure DevOps</a>}</td>
              </tr>, ...(expanded ? below.map((child) => {
                const mine = isMine(child, my.me), childSaving = busy === `check-${child.id}`
                const activate = canActivateHere(child, my.me)
                return <tr key={`${check.kind}-${item.id}-${child.id}`} className="state-tree-child">
                  <td><ItemLink item={child} /></td>
                  <td><TreeTitle item={child} depth={1} /></td>
                  <td><StateDot state={child.state} /></td>
                  <td>{child.assignedTo || 'Unassigned'}</td>
                  <td className="muted">{isTimeWritingItem(child) ? <Pill>{notCountedLabel}</Pill> : child.workItemType === 'User Story' && child.state.trim().toLowerCase() === 'new' && !mine ? 'Not yours: set it Active in Azure DevOps or ask its owner.' : ''}</td>
                  <td>{activate && <button type="button" className="backlog-action" disabled={Boolean(blocked) || Boolean(stateWhy) || childSaving} title={stateWhy || undefined} onClick={() => void applyState(child, 'Active')}>{childSaving ? 'Saving…' : 'Set User Story to Active'}</button>}</td>
                </tr>
              }) : [])]
            })}</tbody>
          </table></div> : <EmptyState title="Nothing to fix." detail="Every Feature and User Story matches the state of its children." />}
        </Panel>
      </>}
    {closeAsk && <CloseItemsDialog title={`Close ${closeAsk.item.workItemType} #${closeAsk.item.id}`} intro={closeAsk.rows.length > 1 ? (closeAsk.item.workItemType === 'Feature' ? 'Everything still open under the Feature is listed.' : 'This is the last open User Story of its Feature: the Feature, its Time Writing story and Tasks are listed too.') + ' Tick what to close; children close first.' : 'Close this item in Azure DevOps?'} rows={closeAsk.rows} asked={closeAsk.item.id} blocked={blocked || undefined} onConfirm={(selection) => void closeSelected(closeAsk.item, selection)} onClose={() => setCloseAsk(null)} />}
  </Page>
}
