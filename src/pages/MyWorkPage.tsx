import { useState } from 'react'
import { DataTable } from '../components/DataTable'
import { MonthTasksDialog } from '../components/MonthTasksDialog'
import { CloseItemsDialog } from '../components/CloseItemsDialog'
import { closeChosen, closeTree, storyCloseRows, type CloseRow, type closeSelection } from '../closeList'
type CloseSelection = ReturnType<typeof closeSelection>
import { EmptyState, Metric, Metrics, Notice, Page, Pill, TablePanel, WriteBlocked, type Tone } from '../components/ui'
import { useWriteBlock } from '../useCan'
import { utcMonthLabel, updateAzureWorkItem } from '../azureDevOps'
import { capacityContext } from '../capacity'
import { bucketCounts, featureChildren, hasOptionalStories, inBucket, isAbsenceTraining, isMine, matchesWork, monthTaskCandidates, nextStateFor, storyChildren, timeWritingBucket, underEpic, workBuckets } from '../myWork'
import { activateFeatureOf, closeRelated, type FollowUpResult } from '../closeChain'
import { formatHours } from '../format'
import { timeWritingMonth, timeWritingStoryIds } from '../azureInsights'
import type { AzureWorkItem } from '../domain'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { MyWork } from '../useMyWork'
import type { PageProps } from './types'
import { FeatureEditor, type FeatureEditorMode } from '../components/FeatureEditor'
import { StoryEditor } from '../components/StoryEditor'
import { WorkItemEditor } from '../components/WorkItemEditor'
import { completeChildrenOn, type FeatureSetups } from '../featureSetup'
import { usePageSettingsGear, useSettingGear } from '../usePageSettingsGear'
import { fetchAfterSave } from '../connectionSpeed'
import { askConfirm } from '../confirm'

type Log = { tone: 'success' | 'error' | 'info'; text: string }
const stateTone = (state: string): Tone => /new|proposed|to do/i.test(state) ? 'info' : /active|in progress|committed|doing/i.test(state) ? 'open' : 'neutral'
const shortPath = (path: string) => path.split('\\').slice(1).join(' › ') || path

export function MyWorkPage({ azure, store, my, month: headerMonth, onOpenActivities, assign, featureSetup }: { azure: AzureWorkspace; store: PageProps['store']; my: MyWork; month?: string; onOpenActivities: () => void; assign?: { me: string; canChoose: boolean }; featureSetup?: FeatureSetups | null }) {
  // SET-32: ⚙ Settings for this page (page actions, last), for the people who may change one of its settings.
  const settingsGear = usePageSettingsGear()
  // SET-46: the item ⚙ of a tile / panel whose figure a shared setting drives (null without the right, SET-53).
  const gear = useSettingGear()
  const [busy, setBusy] = useState('')
  // CON-102: every button that changes Azure DevOps is disabled when the viewer lacks its permission (one line says why).
  const write = useWriteBlock()
  const [log, setLog] = useState<Log[]>([])
  // Opens on Features; the list is always in ascending ID order.
  const [typeFilter, setTypeFilter] = useState('Feature')
  // The search looks through all types at once; the type chips apply again when it is cleared.
  const [search, setSearch] = useState('')
  const searching = Boolean(search.trim())
  // Features opened to show their User Stories, Bugs and Tasks (everyone's), reset by a refresh of the list.
  const [expanded, setExpanded] = useState<string[]>([])
  // New Feature (under an Epic, with its children) and Complete Feature children, with the board's editor.
  const [editor, setEditor] = useState<FeatureEditorMode | null>(null)
  // ＋ User Story under a Feature (the New User Story form).
  const [storyOf, setStoryOf] = useState<AzureWorkItem | null>(null)
  // Edit a Feature, User Story or Task.
  const [editing, setEditing] = useState<AzureWorkItem | null>(null)
  // BKL-34: ＋ Time Writing Task opens the months-and-hours pop-up.
  const [monthFor, setMonthFor] = useState<AzureWorkItem | null>(null)
  const epics = azure.items.filter((item) => item.workItemType === 'Epic' && item.state.trim().toLowerCase() !== 'removed').sort((a, b) => a.id - b.id)
  const meEmail = (assign?.me || azure.creatorEmail).trim().toLowerCase()
  const toggle = (key: string) => setExpanded((current) => current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key])
  const { config, pat } = azure
  const month = utcMonthLabel()
  const capacitySettings = capacityContext(store.state), absenceEpicId = capacitySettings.absenceEpicId
  // ATM-34: work under the Team Holidays and Training Epic — its Feature is the person's permanent container of leave
  // and training: no Close Feature, Complete children or ＋ Time Writing Task there, and a training User Story closes alone.
  const inAbsence = underEpic(azure.items, absenceEpicId)
  const blocked = azure.isSample ? 'Synthetic sample data is loaded: changes to Azure DevOps are disabled.' : !config || !pat.trim() ? 'Connect the Time Writing connection (with its PAT) to change items in Azure DevOps.' : ''
  const pending = my.pending
  const found = searching ? pending.filter((row) => matchesWork(row, search)) : pending
  // ATM-31: the Time Writing User Stories have their own bucket, "Auto Time Writing US", apart from the other User Stories.
  const storyIds = timeWritingStoryIds(azure.items)
  const isTimeWritingUs = (item: AzureWorkItem) => item.workItemType === 'User Story' && storyIds.has(item.id)
  const shown = (searching ? found : found.filter(({ item }) => inBucket(item, typeFilter, storyIds))).toSorted((a, b) => a.item.id - b.item.id)
  const counts: Record<string, number> = bucketCounts(pending, storyIds)
  const candidates = my.known ? monthTaskCandidates(azure.items, my.me, month, absenceEpicId, capacitySettings) : []
  const missing = candidates.filter((row) => row.status === 'needs-task' || row.status === 'needs-story')
  const sharedMissing = missing.filter((row) => row.shared)
  const note = (entry: Log) => setLog((current) => [entry, ...current].slice(0, 8))
  const noteFollowUp = (result: FollowUpResult, apply: (closed: AzureWorkItem[]) => void) => {
    if (result.closed.length) { apply(result.closed); note({ tone: 'success', text: `Also closed ${result.closed.map((entry) => `#${entry.id}`).join(', ')}.` }) }
    else if (result.follow && !result.confirmed && !result.skipped.length) note({ tone: 'info', text: result.follow.kind === 'stories' ? 'Its User Stories were left open.' : 'The Feature was left open.' })
    for (const text of [...result.skipped, ...result.failed]) note({ tone: result.failed.includes(text) ? 'error' : 'info', text })
  }

  // BKL-39: closing a Feature or a User Story opens the pop-up of what it closes (the last User Story brings its Feature,
  // Time Writing story and Tasks); a Task or Bug is closed after one confirmation.
  const [closeAsk, setCloseAsk] = useState<{ item: AzureWorkItem; rows: CloseRow[] } | null>(null)
  // With sample data Close on a Feature or User Story still opens the pop-up, to see what would close (nothing is written).
  const previewClose = (entry: AzureWorkItem, state: string) => azure.isSample && state === 'Closed' && (entry.workItemType === 'Feature' || entry.workItemType === 'User Story' || (entry.workItemType === 'Task' && timeWritingMonth(entry.title) != null))
  async function closeSelected(item: AzureWorkItem, selection: CloseSelection) {
    setCloseAsk(null)
    if (blocked || !config) return
    setBusy(`state-${item.id}`)
    try {
      const result = await closeChosen(config, pat, selection)
      if (result.closed.length) { azure.applyWorkItems(result.closed, 'Close item', result.closed.map((entry) => `#${entry.id} → ${entry.state}`).join(', ')); note({ tone: 'success', text: `Closed ${result.closed.map((entry) => `#${entry.id}`).join(', ')}.` }) }
      // BKL-43: the later months' Time Writing Tasks removed with 0 h.
      if (result.removed.length) { azure.applyWorkItems(result.removed, 'Close item', result.removed.map((entry) => `#${entry.id} → Removed, 0 h`).join(', ')); note({ tone: 'success', text: `Removed the later months' Time Writing Tasks ${result.removed.map((entry) => `#${entry.id}`).join(', ')} (0 h).` }) }
      for (const text of [...result.failed, ...result.skipped]) note({ tone: result.failed.includes(text) ? 'error' : 'info', text })
      note({ tone: 'info', text: 'Refreshing data…' }); await azure.refresh()
    } finally { setBusy('') }
  }
  async function finish(item: AzureWorkItem, state: string) {
    // BKL-39: the pop-up opens with sample data too (to see what would close); its Close is disabled then.
    // BKL-42: a month Time Writing Task closes through the same pop-up (with the question whether its hours are entered).
    const monthTask = item.workItemType === 'Task' && timeWritingMonth(item.title) != null
    if (state === 'Closed' && (item.workItemType === 'Feature' || item.workItemType === 'User Story' || monthTask)) {
      const rows = item.workItemType === 'User Story' ? storyCloseRows(azure.items, item, my.me, undefined, inAbsence(item)) : closeTree(azure.items, item, my.me)
      if (rows.length) { setCloseAsk({ item, rows }); return }
    }
    if (blocked || !config) return
    if (!(await askConfirm({ eyebrow: 'AZURE DEVOPS WRITE', title: `${state === 'Active' ? 'Set' : 'Close'} #${item.id}${state === 'Active' ? ' to Active' : ''}?`, body: `${item.workItemType} #${item.id} “${item.title}”: its State is set to ${state} in Azure DevOps.`, action: state === 'Active' ? 'Set to Active' : `Close ${item.workItemType}` }))) return
    setBusy(`state-${item.id}`)
    // SPD-09: when only this item was written (read back and merged above) nothing is fetched again. SPD-10: the whole
    // backlog is refreshed from Azure when a Feature was set to Active with it, related items were closed or a write failed.
    const outcome = { failed: 0, others: 0 }
    try {
      const updated = await updateAzureWorkItem(config, pat, item.id, { state }); azure.applyWorkItems([updated], 'Close item', `#${item.id} ${item.state} → ${updated.state}`); note({ tone: 'success', text: `#${item.id} is now ${updated.state}.` })
      // Closing a Feature offers to close its open User Stories; closing the last open User Story offers to close the Feature.
      // ATM-28: a User Story set to Active makes its New Feature Active.
      if (state === 'Active') { try { const feature = await activateFeatureOf(config, pat, azure.items, updated); if (feature) { outcome.others += 1; azure.applyWorkItems([feature], 'Set Active', `#${feature.id} → ${feature.state}`); note({ tone: 'success', text: `Feature #${feature.id} is now Active (one of its User Stories is Active).` }) } } catch (failure) { outcome.failed += 1; note({ tone: 'error', text: `The Feature could not be set to Active: ${failure instanceof Error ? failure.message : 'update failed'}` }) } }
      if (state === 'Closed') { const related = await closeRelated(config, pat, azure.items, updated, (question) => askConfirm({ eyebrow: 'AZURE DEVOPS WRITE', title: 'Close the related items too?', body: question, action: 'Close related items' })); outcome.others += related.closed.length; outcome.failed += related.failed.length; noteFollowUp(related, (closed) => azure.applyWorkItems(closed, 'Close item', closed.map((entry) => `#${entry.id} → ${entry.state}`).join(', '))) }
      if (fetchAfterSave(outcome)) { note({ tone: 'info', text: 'Refreshing data…' }); await azure.refresh() }
    }
    // SPD-10: a write that failed or could not be confirmed may still have reached Azure DevOps: fetch again.
    catch (failure) { outcome.failed += 1; note({ tone: 'error', text: `#${item.id}: ${failure instanceof Error ? failure.message : 'update failed'}` }); if (fetchAfterSave(outcome)) { note({ tone: 'info', text: 'Refreshing data…' }); await azure.refresh() } }
    finally { setBusy('') }
  }

  // UI-33: who the work belongs to shares the row of the page actions (⚙ last).
  return <Page actions={settingsGear ?? undefined} bar={<section className="me-bar">
      <div><span className="eyebrow">WORK ASSIGNED TO</span><strong>{my.me.name ?? my.me.email ?? 'Not set'}</strong>{my.me.email && <small>{my.me.email}</small>}</div>
    </section>}>
    {!my.known ? <EmptyState title="Who are you in Azure DevOps?" detail="Set the Feature creator email on your Time Writing connection, or choose your name with Person at the top right." />
      : <>
        <Metrics>
          <Metric label="Pending work" value={pending.length} hint="New or active items assigned to you" />
          <Metric label="Features" value={counts.Feature ?? 0} hint={`${counts['User Story'] ?? 0} stories · ${counts[timeWritingBucket] ?? 0} Auto Time Writing US · ${counts.Bug ?? 0} bugs`} />
          <Metric label="Tasks" value={counts.Task ?? 0} hint="Including Time Writing tasks" />
          <Metric label={`${month} tasks missing`} setting={gear('tasksMissing')} value={missing.length} hint={<>{candidates.length - missing.length} of {candidates.length} Features covered · <button type="button" className="text-button" onClick={onOpenActivities}>Time Writing →</button></>} tone={missing.length ? 'negative' : undefined} />
        </Metrics>
        {sharedMissing.length > 0 && <Notice tone="info">You work on {sharedMissing.length} shared Feature{sharedMissing.length === 1 ? '' : 's'} owned by someone else without your {month} task: {sharedMissing.map((row) => `${row.feature.id} (owner ${row.shared!.owner})`).join(', ')}. <button type="button" className="text-button" onClick={onOpenActivities}>Add in Time Writing →</button></Notice>}
        {blocked && <Notice tone="warning">{blocked}</Notice>}
        {log.map((entry, index) => <Notice key={index} tone={entry.tone}>{entry.text}</Notice>)}
        <TablePanel title="Pending work" info={<ul>
          <li>New and active items assigned to the person shown (matched by email, else by name), always in ascending ID order. Epics and leave under the Team Holidays and Training Epic are left out; training under it is listed.</li>
          <li>Search looks through every type at once: ID (with or without #), title, type, state, Feature, Epic, Area Path, Iteration Path and tags. Every word must match, in any order and case. Esc or a type chip clears it.</li>
          <li>▸ on a Feature opens what is directly under it (its User Stories, and any Bugs or Tasks placed straight under it); ▸ on a User Story then opens its Tasks. Everyone's items are shown, whoever they are assigned to, in ascending ID order (Removed items left out). Tasks show planned and recorded hours. Items of yours that are New or Active keep their Close action; other people's show Not mine. A Feature under the Team Holidays and Training Epic opens to its training User Stories and their Tasks only.</li>
          <li>Auto Time Writing US holds your Time Writing User Stories (a story with month Tasks, or one whose title says Time Writing); they are not counted under User Story. + on one opens its Month Tasks, and the expanded story and its Tasks are highlighted and marked “expanded”.</li>
          <li>＋ New Feature creates a Feature under an Epic with its User Stories and this month's Time Writing task, as on the QMS-0025 board; Complete children appears only on a Feature with no optional User Story yet (the Time Writing story does not count) and adds what is missing. Both ask for the PAT and refresh the data afterwards.</li>
          <li>Close &lt;type&gt; sets the State to Closed. A Feature or User Story in New offers Set … to Active; only an Active one can be closed (other states say Set to Active first). Only the State is written, after confirmation, then the data is refreshed. A Feature under the Team Holidays and Training Epic offers no Close Feature, Complete children or ＋ Time Writing Task (its other stories are your leave; add its month Tasks on Time Writing); a training User Story under it closes alone.</li>
          <li>Azure DevOps refuses a change its process does not allow; the error is shown.</li>
        </ul>} count={`${shown.length} of ${pending.length}`}
          action={<div className="chip-row"><WriteBlocked reason={write.note('azure.write', 'work.edit', 'work.state')} /><button type="button" className="primary" disabled={Boolean(blocked) || !epics.length || Boolean(write.why('azure.write'))} title={write.why('azure.write') || (epics.length ? 'Create a Feature under an Epic with its User Stories and Time Writing task' : 'No Epic in the Time Writing backlog yet')} onClick={() => setEditor({ parent: epics[0] })}>＋ New Feature</button>{['All', ...workBuckets, 'Other'].map((type) => <button type="button" key={type} className={`chip ${!searching && typeFilter === type ? 'chip-on' : ''}`} aria-pressed={!searching && typeFilter === type} onClick={() => { setTypeFilter(type); setSearch('') }}>{type}{type !== 'All' && type !== 'Other' ? ` ${counts[type] ?? 0}` : ''}</button>)}</div>}
          empty={shown.length ? undefined : searching ? `Nothing matches “${search.trim()}” in any type.` : pending.length ? 'Nothing of this type.' : 'No pending work assigned to you.'}>
          <div className="query-toolbar my-work-search"><input type="search" className="search" aria-label="Search all assigned work" placeholder="Search all types (ID, title, state, Feature, path…)" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') setSearch('') }} />{searching && <span className="muted">{shown.length} of {pending.length} match, all types</span>}</div>
          {/* UI-07: the work list on the table default; a Feature opens its children as rows of the same table. */}
          {shown.length > 0 && (() => {
            const monthButton = (entry: AzureWorkItem) => (entry.workItemType === 'Feature' || entry.workItemType === 'User Story') && config && meEmail && !inAbsence(entry) ? <button type="button" className="text-button" disabled={Boolean(blocked) || busy.startsWith('month-') || Boolean(write.why('azure.write'))} title={write.why('azure.write') || 'Add your Time Writing Task for the month in the header under this Feature (or the Feature above this Story)'} onClick={() => setMonthFor(entry)}>＋ Time Writing Task</button> : null
            const editButton = (entry: AzureWorkItem) => ['Feature', 'User Story', 'Task'].includes(entry.workItemType) ? <button type="button" className="text-button" disabled={Boolean(blocked) || Boolean(write.why('work.edit'))} title={write.why('work.edit') || `Edit ${entry.workItemType} #${entry.id}`} onClick={() => setEditing(entry)}>Edit</button> : null
            const action = (entry: AzureWorkItem) => { const next = nextStateFor(entry, azure.items); return next ? <button type="button" className="ghost" disabled={(Boolean(blocked) && !previewClose(entry, next.state)) || busy === `state-${entry.id}` || Boolean(write.why('work.state'))} title={write.why('work.state') || undefined} onClick={() => void finish(entry, next.state)}>{busy === `state-${entry.id}` ? 'Saving…' : next.label}</button> : entry.workItemType === 'Feature' && /new/i.test(entry.state) ? <small className="muted" title="A Feature becomes Active only when one of its User Stories is Active">Set a User Story to Active first</small> : <small className="muted" title="Only an Active Feature or User Story can be closed">Set to Active first</small> }
            // ATM-34: a Feature under the Team Holidays and Training Epic opens to its training only (no leave, of anyone).
            type WorkRow = { item: AzureWorkItem; feature?: AzureWorkItem; depth: 0 | 1 | 2; below: AzureWorkItem[]; top: AzureWorkItem; story?: AzureWorkItem; absence?: true }
            const under = (row: WorkRow) => featureChildren(azure.items, row.item, row.absence ? isAbsenceTraining : undefined)
            const topRows: WorkRow[] = shown.map(({ item, feature, absence }) => ({ item, feature, depth: 0, below: [], top: item, ...(absence ? { absence } : {}) }))
            const childrenOf = (row: WorkRow): WorkRow[] => {
              if (row.depth === 0 && !expanded.includes(row.item.key)) return []
              if (row.depth === 0 && row.item.workItemType === 'Feature') return under(row).map((child) => ({ item: child.item, depth: 1, below: child.children, top: row.item }))
              // ATM-31: a Time Writing User Story opens to its Month Tasks.
              if (row.depth === 0) return isTimeWritingUs(row.item) ? storyChildren(azure.items, row.item).map((task) => ({ item: task, feature: row.feature, depth: 1, below: [], top: row.item, story: row.item })) : []
              if (row.depth === 1) return expanded.includes(row.item.key) ? row.below.map((grandchild) => ({ item: grandchild, depth: 2, below: [], top: row.top, ...(isTimeWritingUs(row.item) ? { story: row.item } : {}) })) : []
              return []
            }
            // ATM-31: the Time Writing User Story is named as such on its row; expanded, the row and its Month Tasks are highlighted.
            const timeWritingTag = (entry: AzureWorkItem) => isTimeWritingUs(entry) ? <span className="pill pill-info work-tw-tag">{timeWritingBucket}{expanded.includes(entry.key) ? ' · expanded' : ''}</span> : null
            const itemCell = (row: WorkRow) => {
              if (row.depth === 0) { const item = row.item, story = isTimeWritingUs(item), children = item.workItemType === 'Feature' || story ? (story ? storyChildren(azure.items, item) : under(row)) : [], open = expanded.includes(item.key), count = children.length; return <>{children.length ? <button type="button" className="tree-toggle work-toggle" aria-expanded={open} aria-label={story ? `${open ? 'Collapse' : 'Expand'} ${timeWritingBucket} #${item.id}: ${count} Month ${count === 1 ? 'Task' : 'Tasks'}` : `${open ? 'Collapse' : 'Expand'} Feature #${item.id}: ${count} child items`} title={story ? `${count} Month ${count === 1 ? 'Task' : 'Tasks'} under this Time Writing User Story` : `${count} ${count === 1 ? 'item' : 'items'} directly under this Feature`} onClick={() => toggle(item.key)}>{open ? '−' : '+'}</button> : item.workItemType === 'Feature' || story ? <span className="work-toggle work-toggle-empty" title={story ? 'No Month Tasks under this Time Writing User Story' : 'No User Stories or Tasks under this Feature'} aria-hidden="true">·</span> : null}<span className={`type-dot type-${item.workItemType.replace(/\s/g, '').toLowerCase()}`} aria-hidden="true" /><a href={item.url} target="_blank" rel="noreferrer">#{item.id}</a> <strong className="inline">{item.title}</strong>{timeWritingTag(item)}<small>{item.workItemType}{children.length ? ` · ${count} ${story ? (count === 1 ? 'Month Task' : 'Month Tasks') : count === 1 ? 'item' : 'items'}` : ''}</small></> }
              const entry = row.item, below = row.below
              const open = expanded.includes(entry.key)
              return <><span className="work-indent" aria-hidden="true" />{below.length ? <button type="button" className="tree-toggle work-toggle" aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} ${entry.workItemType} #${entry.id}: ${below.length} ${below.length === 1 ? 'item' : 'items'}`} onClick={() => toggle(entry.key)}>{open ? '−' : '+'}</button> : <span className="work-toggle work-toggle-empty" aria-hidden="true" />}<span className={`type-dot type-${entry.workItemType.replace(/\s/g, '').toLowerCase()}`} aria-hidden="true" /><a href={entry.url} target="_blank" rel="noreferrer">#{entry.id}</a> <strong className="inline">{entry.title}</strong>{timeWritingTag(entry)}<small>{entry.workItemType}{below.length ? ` · ${below.length} ${below.length === 1 ? (below[0].workItemType === 'Task' ? 'Task' : 'item') : (below.every((task) => task.workItemType === 'Task') ? 'Tasks' : 'items')}` : ''}{entry.assignedTo ? ` · ${entry.assignedTo}` : ' · Unassigned'}{entry.workItemType === 'Task' && (entry.originalEstimate != null || entry.completedWork != null) ? ` · ${formatHours(entry.originalEstimate ?? 0)}h planned, ${formatHours(entry.completedWork ?? 0)}h recorded` : ''}</small></>
            }
            return <DataTable id="my-work" groupFilter={false} className="work-table" rows={topRows} rowKey={(row) => row.item.key} exportName="Assigned to me" subRows={childrenOf}
              rowClassName={(row) => { const open = expanded.includes(row.item.key); return [row.depth ? `work-child work-depth-${row.depth}` : '', open ? 'work-open' : '', open && isTimeWritingUs(row.item) ? 'work-tw-open' : '', row.story ? 'work-tw-child' : ''].filter(Boolean).join(' ') || undefined }}
              columns={[
                { id: 'item', label: 'Item', value: (row) => `#${row.item.id} ${row.item.title}`, render: itemCell },
                { id: 'type', label: 'Type', value: (row) => row.item.workItemType, defaultHidden: true },
                { id: 'state', label: 'State', value: (row) => row.item.state, render: (row) => <Pill tone={stateTone(row.item.state)}>{row.item.state}</Pill> },
                { id: 'feature', label: 'Feature', value: (row) => row.depth ? (row.feature ?? row.top).title : row.feature && row.feature.id !== row.item.id ? row.feature.title : '', render: (row) => row.depth ? <small className="plain">{(row.feature ?? row.top).title}</small> : row.feature && row.feature.id !== row.item.id ? <small className="plain">{row.feature.title}</small> : '—' },
                { id: 'iteration', label: 'Iteration', value: (row) => shortPath(row.item.iterationPath), render: (row) => <small className="plain">{shortPath(row.item.iterationPath)}</small> },
                { id: 'action', label: 'Action', sortable: false, export: false, render: (row) => { if (row.depth === 0) { const item = row.item, container = item.workItemType === 'Feature' && Boolean(row.absence); return <>{(!container || nextStateFor(item, azure.items)?.state === 'Active') && action(item)}{item.workItemType === 'Feature' && !container && completeChildrenOn(featureSetup, item.parentId) && !hasOptionalStories(azure.items, item) && <button type="button" className="text-button" disabled={Boolean(blocked) || Boolean(write.why('azure.write'))} title={write.why('azure.write') || "Add the missing User Stories and this month's Time Writing task under this Feature"} onClick={() => setEditor({ resume: item })}>Complete children</button>}{editButton(item)}{monthButton(item)}{item.workItemType === 'Feature' && <button type="button" className="text-button" disabled={Boolean(blocked) || Boolean(write.why('azure.write'))} title={write.why('azure.write') || 'Create a User Story under this Feature'} onClick={() => setStoryOf(item)}>＋ User Story</button>}</> } const entry = row.item; return <>{isMine(entry, my.me) && nextStateFor(entry, azure.items) && /new|active/i.test(entry.state) ? action(entry) : <small className="muted">{isMine(entry, my.me) ? '—' : 'Not mine'}</small>}{editButton(entry)}{monthButton(entry)}</> } },
              ]} />
          })()}
        </TablePanel>
        {closeAsk && <CloseItemsDialog title={`Close ${closeAsk.item.workItemType} #${closeAsk.item.id}`} intro={closeAsk.rows.length > 1 ? (closeAsk.item.workItemType === 'Feature' ? 'Everything still open under the Feature is listed.' : 'This is the last open User Story of its Feature: the Feature, its Time Writing story and Tasks are listed too.') + ' Tick what to close; children close first.' : 'Close this item in Azure DevOps?'} rows={closeAsk.rows} asked={closeAsk.item.id} blocked={blocked || undefined} onConfirm={(selection) => void closeSelected(closeAsk.item, selection)} onClose={() => setCloseAsk(null)} />}
        {monthFor && config && <MonthTasksDialog item={monthFor} items={azure.items} config={config} pat={pat} me={meEmail} canChoose={Boolean(assign?.canChoose)} month={headerMonth} featureSetup={featureSetup} onClose={() => setMonthFor(null)} onFailed={(text, changed) => { if (changed.length) azure.applyWorkItems(changed, 'Add Time Writing Task', text); setLog((current) => [{ tone: 'error', text }, ...current]) }} onDone={(text, changed) => { setMonthFor(null); azure.applyWorkItems(changed, 'Add Time Writing Task', text); setLog((current) => [{ tone: 'success', text }, ...current]) }} />}
        {editing && config && <WorkItemEditor item={editing} items={azure.items} config={config} savedPat={pat} me={meEmail} canChoose={Boolean(assign?.canChoose)} onSavePat={azure.rememberPat} onUpdated={azure.featureCreated} onClose={() => setEditing(null)}
          onDone={(text, _item, outcome) => { note({ tone: 'success', text }); if (fetchAfterSave(outcome)) void azure.refresh() }} onFailed={(text) => note({ tone: 'error', text })} />}
        {storyOf && config && <StoryEditor feature={storyOf} items={azure.items} config={config} savedPat={pat} me={meEmail} canChoose={Boolean(assign?.canChoose)} onSavePat={azure.rememberPat} onCreated={azure.featureCreated} onClose={() => setStoryOf(null)}
          onDone={(done) => { note({ tone: 'success', text: `User Story #${done.story.id} “${done.story.title}” ${done.text}` }); void azure.refresh() }} onFailed={(text) => note({ tone: 'error', text })} />}
        {editor && config && <FeatureEditor mode={editor} items={azure.items} config={config} savedPat={pat} me={meEmail} canChoose={Boolean(assign?.canChoose)} featureSetup={featureSetup} onSavePat={azure.rememberPat} onCreated={azure.featureCreated} onClose={() => setEditor(null)}
          onDone={(done) => { setEditor(null); note({ tone: 'success', text: `${done.feature.workItemType} #${done.feature.id} “${done.feature.title}”: ${done.text}` }); void azure.refresh() }}
          onPartial={(text) => { setEditor(null); note({ tone: 'error', text }); void azure.refresh() }} />}
      </>}
  </Page>
}
