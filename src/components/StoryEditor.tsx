import { useEffect, useMemo, useRef, useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { addUserStory, readAzureIterations, todaysIterationPairs, futureIterationPairs, betweenSuffix, validStoryPoints, storyPriorities, storyRisks, storyValueAreas, type AzureIteration, type IterationPair, type AzureConfig } from '../azureDevOps'
import { Modal, RequiredLegend, RequiredMark } from './ui'
import { PersonPicker } from './PersonPicker'
import { assignablePeople } from '../myWork'
import { askConfirm } from '../confirm'
import { runInBackground } from '../backgroundJobs'
import { useEpicSetupFile } from '../useEpicSetup'
import { useMyStoryTemplates } from '../useMyStoryTemplates'
import { StoryTemplatePick } from './StoryTemplatePick'
import { replaceQuestion, templateReplaces } from '../myStoryTemplates'

// ＋ User Story under a Feature (Backlogs and My Tasks [Board]), kept minimal: the title, the Feature it goes under (can
// be changed), one row with Assigned to, Sprint, Story Points and Priority, then Description and Acceptance criteria;
// Risk and Value area are folded under "More fields" (defaults: not set, Business). State is New and the Area Path is
// always the Feature's (createUserStory re-reads it): neither is shown or editable. Save runs as a background job: the form closes and the top bar shows the result.
export interface StoryEditorResult { story: AzureWorkItem; feature: AzureWorkItem; text: string }
export function StoryEditor({ feature: initial, items, config, savedPat = '', me, canChoose, onSavePat, onCreated, onDone, onFailed, onClose }: { feature: AzureWorkItem; items: AzureWorkItem[]; config: AzureConfig; savedPat?: string; me: string; canChoose: boolean; onSavePat?: (pat: string) => void; onCreated?: (items: AzureWorkItem[]) => void; onDone: (result: StoryEditorResult) => void; onFailed?: (text: string) => void; onClose: () => void }) {
  const people = useMemo(() => assignablePeople(items), [items])
  // Features of this project (not Removed or Closed), with the one the form was opened on always listed.
  const features = useMemo(() => {
    const list = items.filter((item) => item.workItemType === 'Feature' && !['removed', 'closed'].includes(item.state.trim().toLowerCase()) && item.organization.toLowerCase() === config.organization.toLowerCase() && item.project.toLowerCase() === config.project.toLowerCase())
    return (list.some((item) => item.key === initial.key) ? list : [initial, ...list]).sort((a, b) => a.id - b.id)
  }, [items, config.organization, config.project, initial])
  const [feature, setFeature] = useState(initial)
  // STT-07: a shared template or one of my own (after them, "Mine") can fill the title and description.
  const epicFile = useEpicSetupFile()
  const mine = useMyStoryTemplates(me)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [acceptance, setAcceptance] = useState('')
  // BKL-27: an optional first comment, added to the story's Discussion.
  const [comment, setComment] = useState('')
  const [storyPoints, setStoryPoints] = useState('')
  // Azure's defaults for a new User Story: Priority 2, Value area Business, no Risk.
  const [priority, setPriority] = useState(2)
  const [risk, setRisk] = useState('')
  const [valueArea, setValueArea] = useState('Business')
  const [assigneeName, setAssigneeName] = useState('')
  const assignee = canChoose && assigneeName ? people.find((person) => person.name === assigneeName)?.email ?? '' : me
  const [sprintPath, setSprintPath] = useState('')
  const [iterationChoices, setIterationChoices] = useState<AzureIteration[]>([])
  const [iterationLoading, setIterationLoading] = useState(false)
  const [pat, setPat] = useState(savedPat)
  const showPat = !savedPat
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const pairs = todaysIterationPairs(iterationChoices), futurePairs = futureIterationPairs(iterationChoices)
  const pairLabel = (pair: IterationPair) => `${pair.pi.name} → ${pair.sprint.name} (${pair.sprint.attributes?.startDate?.slice(5, 10)} – ${pair.sprint.attributes?.finishDate?.slice(5, 10)})${betweenSuffix(pair)}`
  // The saved PAT loads the PI / Sprint schedule as soon as the form opens; one current Sprint is chosen for you.
  useEffect(() => { if (savedPat) void loadIterations(savedPat) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function loadIterations(token = pat || savedPat) {
    setError(''); setIterationLoading(true)
    try {
      const options = await readAzureIterations(config, token)
      setIterationChoices(options)
      const current = todaysIterationPairs(options), future = futureIterationPairs(options)
      if (current.length === 1) setSprintPath(current[0].sprint.path)
      else if (!current.length && future.length === 1) setSprintPath(future[0].sprint.path)
      else { setSprintPath(''); setError(current.length ? 'Several current PI/Sprint branches overlap. Select the correct team schedule below.' : future.length ? 'No current dated Sprint was found. Select one future PI/Sprint below.' : 'No current or future dated PI → Sprint pair found. Check start/finish dates and nesting in Azure Project settings, then reload.') }
    }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to load iteration paths.') }
    finally { setIterationLoading(false) }
  }

  // STT-07: a template fills the title and description; what was typed there is replaced only after a question.
  const [filled, setFilled] = useState<{ title: string; description: string } | null>(null)
  async function pickTemplate(story: { title: string; description: string }) {
    const typed = templateReplaces({ title, description }, filled)
    if (typed && !(await askConfirm({ ...replaceQuestion(typed), eyebrow: 'NEW USER STORY' }))) return
    setTitle(story.title); setDescription(story.description); setFilled(story)
  }
  // A title the template filled with the Feature's name follows the Feature chosen; a title typed since stays.
  function changeFeature(next: AzureWorkItem) {
    if (filled && title === filled.title && feature.title.trim() && title.includes(feature.title.trim())) { const renamed = title.split(feature.title.trim()).join(next.title.trim()).slice(0, 255); setTitle(renamed); setFilled({ ...filled, title: renamed }) }
    setFeature(next)
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const open = /\{[^{}]+\}/.exec(title)
    if (open) { setError(`Replace ${open[0]} in the title first: it is a placeholder of the template.`); return }
    const token = pat || savedPat
    const points = storyPoints.trim() ? Number(storyPoints) : undefined
    if (points != null && !validStoryPoints(points)) { setError('Story Points must be a number from 0 to 1,000.'); return }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(assignee)) { setError(me ? 'Choose who the User Story is assigned to.' : 'Read your work email from your token (My settings) first.'); return }
    if (!token.trim()) { setError('Enter a Work Items (Read & Write) PAT.'); return }
    submitting.current = true
    onSavePat?.(token)
    const input = { parentId: feature.id, title: title.trim(), description, acceptanceCriteria: acceptance, iterationPath: sprintPath, assignedTo: assignee, ...(points != null ? { storyPoints: points } : {}), priority, ...(risk ? { risk } : {}), valueArea }
    const started = runInBackground(`story:${feature.id}:${input.title.toLowerCase()}`, `New User Story “${input.title}”`, async (progress) => {
      try {
        progress('Creating the User Story…')
        const { story, commentError } = await addUserStory(config, token, { ...input, comment })
        onCreated?.([feature, story])
        const text = `created under Feature #${feature.id} and verified, assigned to ${input.assignedTo}${comment.trim() && !commentError ? ', with your comment' : ''}.${commentError ? ` The comment could not be added: ${commentError}` : ''}`
        onDone({ story, feature, text })
        return { text: `User Story #${story.id} “${story.title}” ${text}`, failed: Boolean(commentError) }
      } catch (failure) {
        const text = failure instanceof Error ? failure.message : 'Unable to create the User Story.'
        onFailed?.(text)
        return { text, failed: true }
      }
    })
    submitting.current = false
    if (!started) { setError('This User Story is already being created in the background (see the top bar).'); return }
    onClose()
  }

  return <Modal title="New User Story" eyebrow="AZURE DEVOPS WRITE" onClose={onClose}><form onSubmit={save} className="nf-form story-form">
    <RequiredLegend />
    <StoryTemplatePick shared={epicFile} mine={mine.templates} epicId={feature.parentId} featureTitle={feature.title} onPick={(story) => void pickTemplate(story)} />
    <input className="nf-title" aria-label="User Story title" required maxLength={255} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="User Story title" autoFocus />
    <label className="story-parent">Under Feature<select value={feature.key} onChange={(event) => changeFeature(features.find((item) => item.key === event.target.value) ?? feature)}>{features.map((item) => <option value={item.key} key={item.key}>#{item.id} · {item.title}</option>)}</select></label>
    <div className="story-row">
      <label>Assigned to{canChoose ? <PersonPicker label="Assigned to" value={assigneeName} people={people.filter((person) => person.email !== me).map((person) => person.name)} onChange={setAssigneeName} meLabel={me ? `Me (${me})` : 'Choose a person…'} /> : <span className="nf-value" title={me}>{me || 'Read your work email from your token (My settings)'}</span>}</label>
      <label><span className="field-label">Sprint<RequiredMark /></span><select aria-label="PI / Sprint schedule" required value={sprintPath} onChange={(event) => setSprintPath(event.target.value)} disabled={iterationLoading}><option value="">{iterationLoading ? 'Loading…' : pairs.length + futurePairs.length ? 'Select a Sprint' : 'Load the schedule ↻'}</option>{pairs.length > 0 && <optgroup label="Current">{pairs.map((pair) => <option key={pair.sprint.path} value={pair.sprint.path}>{pairLabel(pair)}</option>)}</optgroup>}{futurePairs.length > 0 && <optgroup label="Future">{futurePairs.map((pair) => <option key={pair.sprint.path} value={pair.sprint.path}>{pairLabel(pair)}</option>)}</optgroup>}</select>
        {!iterationLoading && !sprintPath && <button type="button" className="text-button" onClick={() => void loadIterations()} disabled={!(pat || savedPat)} title="Reload the current and future PI / Sprint schedule">↻ Reload</button>}</label>
      <label>Story Points<input type="number" min="0" max="1000" step="any" value={storyPoints} onChange={(event) => setStoryPoints(event.target.value)} placeholder="—" /></label>
      <label>Priority<select value={priority} onChange={(event) => setPriority(Number(event.target.value))}>{storyPriorities.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
    </div>
    <label>Description<textarea maxLength={100000} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
    <label>Acceptance criteria<textarea maxLength={100000} rows={2} value={acceptance} onChange={(event) => setAcceptance(event.target.value)} /></label>
    <label>Comment <small className="muted">(added to its Discussion)</small><textarea maxLength={100000} rows={2} value={comment} onChange={(event) => setComment(event.target.value)} /></label>
    <details className="nf-more"><summary>More fields (Risk {risk || 'not set'} · Value area {valueArea})</summary>
      <div className="story-row">
        <label>Risk<select value={risk} onChange={(event) => setRisk(event.target.value)}><option value="">(not set)</option>{storyRisks.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>Value area<select value={valueArea} onChange={(event) => setValueArea(event.target.value)}>{storyValueAreas.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      </div>
    </details>
    {showPat && <label><span className="field-label">PAT — Work Items: Read &amp; Write<RequiredMark /></span><input type="password" required autoComplete="off" value={pat} onChange={(event) => { setPat(event.target.value); setIterationChoices([]); setSprintPath('') }} /><small>Saved in this browser only. Enter it, then ↻ Reload.</small></label>}
    {error && <div className="notice error" role="alert">{error}</div>}
    <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={iterationLoading || !title.trim() || !sprintPath}>Save</button></div>
  </form></Modal>
}
