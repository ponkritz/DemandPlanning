import { isOpenState } from '../workStates'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { syncTitlesAfterSave } from '../monthTaskAction'
import { addComment, editWorkItem, readAzureIterations, readComments, readWorkItemForEdit, currentIterationPairs, futureIterationPairs, updateAzureWorkItem, validStoryPoints, storyPriorities, storyRisks, storyValueAreas, type AzureConfig, type AzureIteration, type WorkItemComment } from '../azureDevOps'
import { editAssignee, editLocks, isAdhocTask, joinDoD, splitDoD, statesFor, type WorkItemEdit } from '../workItemEdit'
import { actualsLockedNow, planningLockedNow } from '../planningLock'
import { isTimeWritingStory } from '../azureInsights'
import { EmptyState, Modal, Notice, RequiredLegend, RequiredMark, WriteBlocked } from './ui'
import { useWriteBlock } from '../useCan'
import { PersonPicker } from './PersonPicker'
import { assignablePeople, hasActiveStory } from '../myWork'
import { activateAfterHours, activateFeatureOf } from '../closeChain'
import { runInBackground } from '../backgroundJobs'
import { formatDateTime } from '../format'
import type { SaveOutcome } from '../connectionSpeed'

// CON-94 (12 Dec 2026): State needs work.state, the Iteration work.move and the hours work.hours (each select / input
// disabled with WriteBlocked without it), as the write guard checks for each changed field (editPermissions).
// Edit a Feature, User Story or Task (Backlogs, My Tasks [Board]): the title; Assigned to, State and Iteration (Feature:
// a PI; story / Task: a Sprint, current or future); the type's own fields (Feature: DoD, Target date; story: Story
// Points, Priority, Risk, Value area; Task: Original Estimate, Completed Work under the Monthly lock rules);
// Description and Acceptance criteria; and the Discussion (read, and add a comment). Locked and not shown: Type, Parent
// and Area Path. The Time Writing story and a month Task keep their iteration; a month Task keeps its month. The form
// reads the item fresh when it opens; Save sends only what changed, refused if the item changed in Azure meanwhile.
// When a Feature moves to another PI, its open User Stories can be moved to a Sprint of that PI in the same job.
type Loaded = Awaited<ReturnType<typeof readWorkItemForEdit>>
export function WorkItemEditor({ item: opened, items, config, savedPat = '', me, canChoose, onSavePat, onUpdated, onDone, onFailed, onClose }: { item: AzureWorkItem; items: AzureWorkItem[]; config: AzureConfig; savedPat?: string; me: string; canChoose: boolean; onSavePat?: (pat: string) => void; onUpdated?: (items: AzureWorkItem[]) => void; onDone?: (text: string, item: AzureWorkItem, outcome: SaveOutcome) => void; onFailed?: (text: string) => void; onClose: () => void }) {
  const people = useMemo(() => assignablePeople(items), [items])
  const [pat, setPat] = useState(savedPat)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState('')
  const [choices, setChoices] = useState<AzureIteration[]>([])
  const [choicesError, setChoicesError] = useState('')
  const [comments, setComments] = useState<WorkItemComment[] | null>(null)
  const [commentsError, setCommentsError] = useState('')
  const [newComment, setNewComment] = useState('')
  const [posting, setPosting] = useState(false)
  // The form's values; set from the fresh read.
  const [title, setTitle] = useState('')
  const [assigneeName, setAssigneeName] = useState('')
  const [assignToMe, setAssignToMe] = useState(false)
  const [state, setState] = useState('')
  const [iterationPath, setIterationPath] = useState('')
  const [dod, setDod] = useState('')
  const [description, setDescription] = useState('')
  const [acceptance, setAcceptance] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [storyPoints, setStoryPoints] = useState('')
  const [priority, setPriority] = useState('')
  const [risk, setRisk] = useState('')
  const [valueArea, setValueArea] = useState('')
  const [originalEstimate, setOriginalEstimate] = useState('')
  const [completedWork, setCompletedWork] = useState('')
  const [moveStories, setMoveStories] = useState(false)
  const [storySprint, setStorySprint] = useState('')
  const submitting = useRef(false)
  const type = opened.workItemType
  const token = pat || savedPat
  // BKL-40: the PAT field stays until the item is read (typing in it does not hide it); "Reading…" shows only while a
  // read is running.
  const [reading, setReading] = useState(Boolean(savedPat))

  async function load(withToken = token) {
    setError(''); setReading(true)
    try {
      const fresh = await readWorkItemForEdit(config, withToken, opened.id)
      const item = fresh.item
      setLoaded(fresh)
      setTitle(item.title); setState(item.state); setIterationPath(item.iterationPath)
      setAssigneeName('')
      const parts = type === 'Feature' ? splitDoD(fresh.description) : { dod: '', rest: fresh.description }
      setDod(parts.dod); setDescription(parts.rest); setAcceptance(fresh.acceptanceCriteria)
      setTargetDate(item.targetDate?.slice(0, 10) ?? '')
      setStoryPoints(item.storyPoints == null ? '' : String(item.storyPoints)); setPriority(fresh.priority == null ? '' : String(fresh.priority)); setRisk(fresh.risk); setValueArea(fresh.valueArea)
      setOriginalEstimate(item.originalEstimate == null ? '' : String(item.originalEstimate)); setCompletedWork(item.completedWork == null ? '' : String(item.completedWork))
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not read the work item.') }
    finally { setReading(false) }
    readAzureIterations(config, withToken).then((list) => { setChoices(list); setChoicesError('') }).catch((failure) => { setChoices([]); setChoicesError(failure instanceof Error ? failure.message : 'Unknown reason.') })
    readComments(config, withToken, opened.id).then((list) => { setComments(list); setCommentsError('') }).catch((failure) => setCommentsError(failure instanceof Error ? failure.message : 'Could not read the Discussion.'))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (token) void load() }, [])

  const item = loaded?.item
  const locks = editLocks(item ?? opened)
  const month = locks.monthTask
  const planLocked = Boolean(month && (planningLockedNow(month) || isAdhocTask(item?.tags ?? '')))
  const actualLocked = Boolean(month && actualsLockedNow(month))
  const pairs = [...currentIterationPairs(choices), ...futureIterationPairs(choices)]
  // Feature: the PIs of the current and future Sprints; story / Task: those Sprints. The current value is always listed.
  const pis = [...new Map(pairs.map((pair) => [pair.pi.path, pair.pi])).values()]
  const iterationOptions = type === 'Feature' ? pis.map((pi) => ({ path: pi.path, label: pi.name })) : pairs.map((pair) => ({ path: pair.sprint.path, label: `${pair.pi.name} → ${pair.sprint.name}` }))
  const withCurrent = item && !iterationOptions.some((option) => option.path === item.iterationPath) ? [{ path: item.iterationPath, label: `${item.iterationPath.split('\\').slice(-2).join(' → ')} (current)` }, ...iterationOptions] : iterationOptions
  const states = [...new Set([...(item ? [item.state] : []), ...statesFor(type)])]
  // BKL-44: Assigned to starts blank and blank keeps it as it is — an unassigned item stays unassigned unless the person
  // picks someone (or, without the right to assign others, ticks "Assign to me"). Nothing is assigned by default.
  const current = item?.assignedToEmail ?? ''
  const currentName = item?.assignedTo || current
  const assignee = editAssignee({ canChoose, chosen: assigneeName ? people.find((person) => person.name === assigneeName)?.email ?? '' : '', assigned: Boolean(currentName), assignToMe, me })
  // Open User Stories under a Feature (not its Time Writing story), offered to follow the Feature to its new PI.
  const openStories = type === 'Feature' ? items.filter((entry) => entry.parentId === opened.id && entry.workItemType === 'User Story' && !isTimeWritingStory(entry) && isOpenState(entry.state)) : []
  const piChanged = Boolean(item && type === 'Feature' && iterationPath !== item.iterationPath)
  // The Description of a Feature holds its DoD too: a change of either sends the whole text.
  const textNow = loaded ? type === 'Feature' ? splitDoD(loaded.description) : { dod: '', rest: loaded.description } : null
  const textChanged = Boolean(textNow && (dod.trim() !== textNow.dod || description.trim() !== textNow.rest))
  const sprintsOfPi = pairs.filter((pair) => pair.pi.path === iterationPath)

  // Only what changed is sent.
  function changes(): WorkItemEdit | string {
    if (!item || !loaded) return 'The work item is not loaded yet.'
    const edit: WorkItemEdit = {}
    if (title.trim() !== item.title.trim()) edit.title = title.trim()
    if (assignee && assignee !== (item.assignedToEmail ?? '')) edit.assignedTo = assignee
    if (state !== item.state) edit.state = state
    // ATM-28: a Feature becomes Active only when one of its User Stories is Active.
    if (type === 'Feature' && edit.state?.trim().toLowerCase() === 'active' && !hasActiveStory(items, opened.id)) return 'A Feature becomes Active only when one of its User Stories is Active: set a User Story to Active first.'
    if (iterationPath !== item.iterationPath) edit.iterationPath = iterationPath
    const parts = type === 'Feature' ? splitDoD(loaded.description) : { dod: '', rest: loaded.description }
    if (type === 'Feature' && (dod.trim() !== parts.dod || description.trim() !== parts.rest)) { if (!dod.trim()) return 'Enter the Acceptance Criteria (Feature DoD): a Feature keeps it.'; edit.description = joinDoD(dod, description) }
    if (type !== 'Feature' && description.trim() !== parts.rest) edit.description = description.trim()
    if (acceptance.trim() !== loaded.acceptanceCriteria) edit.acceptanceCriteria = acceptance.trim()
    if (type === 'Feature' && targetDate !== (item.targetDate?.slice(0, 10) ?? '')) edit.targetDate = targetDate
    if (type === 'User Story') {
      const points = storyPoints.trim() ? Number(storyPoints) : undefined
      if (points == null && item.storyPoints != null) return 'Story Points cannot be emptied here: enter a number (0 is allowed), or empty the field in Azure DevOps.'
      if (points != null && !validStoryPoints(points)) return 'Story Points must be a number from 0 to 1,000.'
      if (points != null && points !== item.storyPoints) edit.storyPoints = points
      if (priority && Number(priority) !== loaded.priority) edit.priority = Number(priority)
      if (risk !== loaded.risk) edit.risk = risk
      if (valueArea && valueArea !== loaded.valueArea) edit.valueArea = valueArea
    }
    if (type === 'Task') {
      for (const [text, current, field, label] of [[originalEstimate, item.originalEstimate, 'originalEstimate', 'Original Estimate'], [completedWork, item.completedWork, 'completedWork', 'Completed Work']] as const) {
        if (!text.trim()) { if (current != null) return `${label} cannot be emptied here: enter a number (0 is allowed).`; continue }
        const value = Number(text)
        if (!Number.isFinite(value) || value < 0 || value > 1_000_000) return `${label} must be a number from 0 to 1,000,000.`
        if (value !== current) edit[field] = value
      }
    }
    return edit
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !loaded) return
    const edit = changes()
    if (typeof edit === 'string') { setError(edit); return }
    const move = piChanged && moveStories && storySprint ? openStories : []
    if (!Object.keys(edit).length && !move.length) { onClose(); return }
    submitting.current = true
    onSavePat?.(token)
    const rev = loaded.rev, label = `Edit ${type} #${opened.id}`
    const started = runInBackground(`edit:${opened.id}`, label, async (progress) => {
      try {
        progress('Saving…')
        const updated = Object.keys(edit).length ? await editWorkItem(config, token, opened.id, rev, edit, { planningLocked: (value) => planningLockedNow(value), actualsLocked: (value) => actualsLockedNow(value) }) : loaded.item
        const moved: AzureWorkItem[] = [], failed: string[] = []
        for (const [index, story] of move.entries()) {
          progress(`Moving User Story ${index + 1} of ${move.length}…`)
          try { moved.push(await updateAzureWorkItem(config, token, story.id, { iterationPath: storySprint }, undefined, story)) } catch (failure) { failed.push(`#${story.id}: ${failure instanceof Error ? failure.message : 'failed'}`) }
        }
        // ATM-28: a User Story set to Active makes its New Feature Active.
        let activated: AzureWorkItem | null = null
        if (edit.state) { try { activated = await activateFeatureOf(config, token, items, updated) } catch (failure) { failed.push(`Feature not set to Active: ${failure instanceof Error ? failure.message : 'failed'}`) } }
        // ACT-24, ACT-25: hours typed on a month Task make it, its Time Writing story and a New Feature Active — only from New;
        // unless the State was chosen in this form.
        const hours = !edit.state && (edit.originalEstimate != null || edit.completedWork != null) ? await activateAfterHours(config, token, items, updated) : { activated: [], notes: [], failed: [] }
        failed.push(...hours.failed)
        const current = hours.activated.find((entry) => entry.id === updated.id) ?? updated
        // BKL-36: the Feature's Time Writing story and month Tasks follow its name (checked on every save, silently).
        progress('Checking the Time Writing titles…')
        const titles = await syncTitlesAfterSave(config, token, items, current)
        onUpdated?.([current, ...hours.activated.filter((entry) => entry.id !== updated.id), ...moved, ...(activated ? [activated] : []), ...titles.renamed])
        const text = `#${opened.id} saved and verified${moved.length ? `; ${moved.length} User Stor${moved.length === 1 ? 'y' : 'ies'} moved to ${storySprint.split('\\').pop()}` : ''}${activated ? `; Feature #${activated.id} is now Active` : ''}.${hours.notes.map((note) => ` ${note}`).join('')}${titles.note}${failed.length ? ` ${failed.length} not done — ${failed.join(' · ')}` : ''}`
        // SPD-09, SPD-10: what the save did besides the edited item — the page fetches again only when it did more or a write failed.
        onDone?.(text, current, { failed: failed.length + (titles.failed ? 1 : 0), others: moved.length + (activated ? 1 : 0) + hours.activated.filter((entry) => entry.id !== updated.id).length + titles.renamed.length })
        return { text, failed: failed.length > 0 }
      } catch (failure) {
        const text = failure instanceof Error ? failure.message : 'The work item could not be saved.'
        onFailed?.(text)
        return { text, failed: true }
      }
    })
    submitting.current = false
    if (!started) { setError('This work item is already being saved in the background (see the top bar).'); return }
    onClose()
  }

  async function post() {
    if (!newComment.trim() || posting) return
    setPosting(true); setCommentsError('')
    try { const added = await addComment(config, token, opened.id, newComment); setComments((list) => [added, ...(list ?? [])]); setNewComment('') }
    catch (failure) { setCommentsError(failure instanceof Error ? failure.message : 'The comment was not added.') }
    finally { setPosting(false) }
  }

  const kind = type === 'User Story' ? 'story' : type.toLowerCase()
  // CON-102: Add comment needs its own permission; disabled with the reason when it is missing.
  const write = useWriteBlock()
  return <Modal title={`${type} #${opened.id}`} eyebrow="EDIT · AZURE DEVOPS WRITE" onClose={onClose}><form onSubmit={save} className="nf-form story-form edit-form">
    <RequiredLegend />
    {!loaded && !reading && savedPat && <div className="button-row"><button type="button" className="ghost" onClick={() => void load()}>Read again</button></div>}
    {!loaded && (!savedPat || Boolean(error)) && <label><span className="field-label">{savedPat ? 'Another PAT' : 'PAT'} — Work Items: Read &amp; Write{!savedPat && <RequiredMark />}</span><input type="password" required={!savedPat} autoComplete="off" value={pat} onChange={(event) => setPat(event.target.value)} /><button type="button" className="text-button" disabled={!pat.trim()} onClick={() => void load(pat)}>Load</button><small>Saved in this browser only.</small></label>}
    {!loaded && reading && <p className="muted" role="status">Reading #{opened.id} from Azure DevOps…</p>}
    {loaded && <>
      <label><span className="field-label">Title<RequiredMark /></span><input className="nf-title" aria-label={`${type} title`} required maxLength={255} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      {month && <p className="muted edit-note">Month Task: the title keeps “{title.split('|')[0].trim() || month}”; it stays at {item?.iterationPath}.</p>}
      <div className="story-row">
        <div className="nf-group" role="group" aria-label="Assigned to"><span>Assigned to</span>{canChoose ? <PersonPicker label="Assigned to" value={assigneeName} people={people.filter((person) => person.email !== current).map((person) => person.name)} onChange={setAssigneeName} meLabel={currentName ? `${currentName}${current && current === me ? ' (me)' : ''}` : 'Unassigned — choose a person'} />
          : currentName ? <span className="nf-value" title={item?.assignedToEmail}>{currentName}</span>
          : <span className="nf-value">Unassigned{me && <label className="checkbox-label edit-assign-me"><input type="checkbox" checked={assignToMe} onChange={(event) => setAssignToMe(event.target.checked)} />Assign to me</label>}</span>}</div>
        <label>State<select value={state} disabled={!write.can('work.state')} title={write.why('work.state') || undefined} onChange={(event) => setState(event.target.value)}>{states.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>{type === 'Feature' ? 'PI' : 'Sprint'}{locks.iterationLocked ? <span className="nf-value" title={item?.iterationPath}>{item?.iterationPath} (locked)</span> : <select aria-label="Iteration" value={iterationPath} disabled={!write.can('work.move')} title={write.why('work.move') || undefined} onChange={(event) => setIterationPath(event.target.value)}>{withCurrent.map((option) => <option key={option.path} value={option.path}>{option.label}</option>)}</select>}</label>
        {choicesError && !locks.iterationLocked && <Notice tone="warning">The {type === 'Feature' ? 'PIs' : 'Sprints'} could not be read, so only the one in use is listed: {choicesError}</Notice>}
        <WriteBlocked reason={write.note('work.state', ...(locks.iterationLocked ? [] : ['work.move' as const]))} />
        {type === 'User Story' && <><label>Story Points<input type="number" min="0" max="1000" step="any" value={storyPoints} onChange={(event) => setStoryPoints(event.target.value)} placeholder="—" /></label>
          <label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value)}>{!priority && <option value="">—</option>}{storyPriorities.map((value) => <option key={value} value={value}>{value}</option>)}</select></label></>}
        {type === 'Feature' && <label>Target date<input type="date" value={targetDate} onChange={(event) => setTargetDate(event.target.value)} /></label>}
        {type === 'Task' && <><label>Original Estimate (h)<input type="number" min="0" max="1000000" step="0.25" value={originalEstimate} disabled={planLocked || !write.can('work.hours')} title={planLocked ? 'Locked: planning has locked for the month (or the Task is ad-hoc)' : write.why('work.hours') || undefined} onChange={(event) => setOriginalEstimate(event.target.value)} /></label>
          {!write.can('work.hours') && <WriteBlocked reason={write.why('work.hours')} />}
          <label>Completed Work (h)<input type="number" min="0" max="1000000" step="0.25" value={completedWork} disabled={actualLocked || !write.can('work.hours')} title={actualLocked ? 'Locked: actuals have locked for the month' : write.why('work.hours') || undefined} onChange={(event) => setCompletedWork(event.target.value)} /></label></>}
      </div>
      {piChanged && openStories.length > 0 && <div className="edit-move">
        <label className="checkbox-label"><input type="checkbox" checked={moveStories} disabled={!write.can('work.move')} title={write.why('work.move') || undefined} onChange={(event) => setMoveStories(event.target.checked)} />Also move its {openStories.length} open User Stor{openStories.length === 1 ? 'y' : 'ies'} to</label>
        <select aria-label="Sprint for the User Stories" value={storySprint} disabled={!moveStories} onChange={(event) => setStorySprint(event.target.value)}><option value="">Select a Sprint</option>{sprintsOfPi.map((pair) => <option key={pair.sprint.path} value={pair.sprint.path}>{pair.sprint.name}</option>)}</select>
        {!write.can('work.move') && <WriteBlocked reason={write.why('work.move')} />}
      </div>}
      {type === 'Feature' && <label><span className="field-label">Acceptance Criteria (Feature DoD)<RequiredMark /></span><textarea required maxLength={100000} rows={2} value={dod} onChange={(event) => setDod(event.target.value)} /></label>}
      <label>Description<textarea maxLength={100000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label>Acceptance criteria<textarea maxLength={100000} rows={2} value={acceptance} onChange={(event) => setAcceptance(event.target.value)} /></label>
      {type === 'User Story' && <details className="nf-more"><summary>More fields (Risk {risk || 'not set'} · Value area {valueArea || 'not set'})</summary>
        <div className="story-row">
          <label>Risk<select value={risk} onChange={(event) => setRisk(event.target.value)}><option value="">(not set)</option>{storyRisks.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label>Value area<select value={valueArea} onChange={(event) => setValueArea(event.target.value)}>{!valueArea && <option value="">(not set)</option>}{storyValueAreas.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        </div>
      </details>}
      {loaded.formatted && textChanged && <Notice tone="warning">This Description has formatting made in Azure DevOps (bold, lists, links). Saving your change replaces it with plain text.</Notice>}
      <p className="muted edit-note">Formatting made in Azure DevOps (bold, lists) is kept unless you change that text{type === 'Feature' ? ' (the Feature DoD and the Description are one text)' : ''}. The {kind}’s parent and Area Path are not changed here.</p>
      <section className="edit-discussion" aria-label="Discussion"><h3>Discussion{comments ? ` (${comments.length})` : ''}</h3>
        <div className="edit-comment-add"><textarea aria-label="Add a comment" rows={2} maxLength={100000} value={newComment} onChange={(event) => setNewComment(event.target.value)} placeholder="Add a comment…" /><button type="button" className="ghost" disabled={posting || !newComment.trim() || Boolean(write.why('work.comment'))} title={write.why('work.comment') || undefined} onClick={() => void post()}>{posting ? 'Adding…' : 'Add comment'}</button></div>
        <WriteBlocked reason={write.why('work.comment')} />
        {commentsError && <Notice tone="error">{commentsError}</Notice>}
        {comments == null && !commentsError && <p className="muted" role="status">Loading the Discussion…</p>}
        {comments?.length === 0 && <EmptyState title="No comments yet." />}
        {comments?.map((comment) => <article key={comment.id} className="edit-comment"><header><strong>{comment.author}</strong> <small className="muted">{comment.date ? formatDateTime(comment.date) : ''}</small></header><p>{comment.text}</p></article>)}
      </section>
    </>}
    {error && <Notice tone="error">{error}</Notice>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={!loaded || !title.trim() || (piChanged && moveStories && !storySprint)}>Save</button></div>
  </form></Modal>
}
