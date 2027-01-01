import { useEffect, useState } from 'react'
import { AssignAll, ClassPick, noAssignee, PersonPick, SprintPick } from './BulkPick'
import { boardPeople, personEmail } from '../contentBulk'
import type { AzureWorkItem } from '../domain'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { FeatureSetups } from '../featureSetup'
import { bulkEpicOn, bulkJobKey, bulkRunning, presetSprint, refuseExisting } from '../bulkCreate'
import { useDpCreateContext } from '../useDpCreateContext'
import { useDpStream } from '../useStreamEpics'
import { streamLabel } from '../streams'
import { dpCreateLines, dpStorySprints, storySprintText, withStorySprints } from '../dpCreatePlan'
import type { BoardHit } from '../dpBoardMatch'
import { createFeatureWithMonthTasks, utcMonthLabel, popupIterationPairs, sprintRecheck, readAzureIterations, withFeatureDoD, type AzureIteration, type IterationPair } from '../azureDevOps'
import { bulkCreateResult } from '../bulkCreateResult'
import { runInBackground } from '../backgroundJobs'
import { adhocAfterLock } from '../planningLock'
import { Modal, Notice } from './ui'
import { dpDateLabel, manyMonthTasks } from '../dpBulkDates'

// DPF-04: Create Features for the selected DP releases — under the DP bulk creation Epic (QV-59), each titled Program |
// Service | Release, with the DoD and default User Stories of its release type (that Epic's Feature setup), the Release
// Classification (the Epic’s list, detected from the release number by its rules, DPF-11), the Time Writing story and month Task, all assigned to
// the person chosen, in the PI / Sprint chosen. One after another as a background job; releases that cannot be created
// are listed with the reason and skipped.
// DPF-13…DPF-16: each Feature gets its Start date and Target date from the DP query's date columns mapped in Admin →
// Admin → Streams → Bulk creation (DRPE Date and DDT Date by default), shown per row; a missing date is left
// empty with a note, a Start date after the Target date skips the row with the reason. The Time Writing Tasks are the
// current month's only, or — with the optional tick box — every month from the Start date's month to the
// Target date's month (never before the current month, New Feature's rule; the row says when it starts later).
// The pop-up is full size (UI-30): its list scrolls between the fixed header and actions.
export function DpBulkCreate({ rows, azure, featureSetup, featureMatch, onClose }: { rows: AzureWorkItem[]; azure: AzureWorkspace; featureSetup?: FeatureSetups | null; featureMatch: (row: AzureWorkItem) => BoardHit | undefined; onClose: () => void }) {
  // DPF-17: the same settings and rules as the New Feature form from a DP release (dpCreatePlan): the DP bulk Epic
  // (QV-59; 0: not set, Create is blocked), its setup, Release Classification (DPF-07, DPF-08) and
  // Epic setup fields (EPS-03), the dates (DPF-14, DPF-15) and the Time Writing months (DPF-16).
  const context = useDpCreateContext(featureSetup)
  const { epicId: dpEpicId, fromAllEpics, setup, classes, dateColumns } = context
  const dpStream = useDpStream()
  // DPF-06: who each Feature is assigned to — the one person for all, or the one picked on its row.
  const [person, setPerson] = useState('')
  const [picks, setPicks] = useState<Record<string, string>>({})
  const people = boardPeople(azure.items)
  const email = personEmail(person, people)
  const ownerOf = (line: { row: AzureWorkItem }) => picks[String(line.row.id)] || email
  const [classPicks, setClassPicks] = useState<Record<string, string>>({})
  // DPF-16: optional, not ticked by default — unticked keeps one Task for the current month.
  const [fromStart, setFromStart] = useState(false)
  const currentMonth = utcMonthLabel()
  // EPS-10: the iteration tree, for the Sprint of each User Story from its milestone date.
  const [iterations, setIterations] = useState<AzureIteration[] | null>(null)
  const lines = dpCreateLines(rows, context, { featureMatch, classPicks, fromStart, currentMonth })
    .map((line) => ({ ...line, sprints: dpStorySprints(line.set?.stories ?? [], line.row, iterations) }))
  const ready = lines.filter((line) => !line.skip)
  const taskTotal = ready.reduce((sum, line) => sum + line.months.length, 0)
  const { epic, problem: epicProblem } = bulkEpicOn(azure.items, dpEpicId, dpStream)
  const [pairs, setPairs] = useState<IterationPair[] | null>(null)
  const [choice, setChoice] = useState('')
  const [error, setError] = useState('')
  const [running, setRunning] = useState('')
  useEffect(() => {
    if (!azure.config || !azure.pat) return
    let active = true
    readAzureIterations(azure.config, azure.pat).then((options) => {
      if (!active) return
      setIterations(options)
      const found = popupIterationPairs(options)
      setPairs(found)
      setChoice(presetSprint(found))
    }).catch((failure) => { if (active) setError(failure instanceof Error ? failure.message : 'Unable to load the PI / Sprint.') })
    return () => { active = false }
  }, [azure.config, azure.pat])
  const pair = pairs?.find((entry) => entry.sprint.path === choice)
  const blocked = azure.isSample ? 'Synthetic sample data is loaded: creating in Azure DevOps is disabled.' : !azure.config || !azure.pat ? 'Connect the QMS-0025 Time Writing connection with a PAT first (My settings → Connections).' : epicProblem ? epicProblem : !pairs ? (error || 'Loading the PI / Sprint…') : !pairs.length ? 'No current or future PI / Sprint was found in Azure DevOps.' : !pair ? 'Choose the PI / Sprint.' : !ready.length ? 'None of the selected releases can be created (see the reasons).' : ready.some((line) => !ownerOf(line)) ? noAssignee : ''

  function create() {
    if (blocked || !azure.config || !epic || !pair) return
    const config = azure.config, token = azure.pat
    const started = runInBackground(bulkJobKey(epic.id), `Create ${ready.length} ${streamLabel(dpStream)} Feature${ready.length === 1 ? '' : 's'}`, async (progress) => {
      // NAV-59: the Sprint chosen is checked again right before the first write.
      progress('Checking the PI / Sprint…')
      const changed = await sprintRecheck(config, token, pair.sprint.path)
      if (changed) return { text: changed, failed: true }
      const outcome = bulkCreateResult(ready.length)
      for (const [index, line] of ready.entries()) {
        progress(`${index + 1} of ${ready.length}: ${line.title}…`)
        const owner = ownerOf(line)
        try {
          await refuseExisting(config, token, epic.id, line.title)
          const feature = { parentId: epic.id, title: line.title, description: withFeatureDoD(line.set!.featureDoD, '', undefined, line.fieldLines), acceptanceCriteria: '', areaPath: epic.areaPath, iterationPath: pair.pi.path, storyIterationPath: pair.sprint.path, assignedTo: owner, ...(line.dates.start ? { startDate: line.dates.start } : {}), ...(line.dates.target ? { targetDate: line.dates.target } : {}) }
          // DPF-16: the Time Writing months chosen (current month only, or Start to Target), each Task ad-hoc after its lock.
          const bundle = await createFeatureWithMonthTasks(config, token, feature, { stories: withStorySprints(line.set!.stories, line.sprints), reviewStory: false, ...(setup?.timeWritingStory ? { timeWritingStory: setup.timeWritingStory } : {}), task: { ...(setup?.task ?? { title: '{month} | {feature}', description: '', assignedTo: '', areaPath: '', iterationPath: '' }), assignedTo: owner } }, line.months, adhocAfterLock)
          azure.featureCreated([epic, ...bundle.items])
          outcome.created(`#${bundle.feature.id} ${line.title} → ${owner}${line.months.length > 1 ? ` (${line.months.length} month Tasks)` : ''}${line.warned.length ? ` (empty: ${line.warned.join(', ')})` : ''}`)
        } catch (failure) {
          const made = outcome.failure(line.title, failure)
          if (made.length) azure.featureCreated([epic, ...made])
        }
      }
      return outcome.result()
    })
    if (!started) { setRunning(bulkRunning); return }
    onClose()
  }

  const monthsText = (months: string[]) => months.length === 1 ? months[0] : `${months.length}: ${months[0]} – ${months[months.length - 1]}`
  const startLabel = dpDateLabel(dateColumns.start), targetLabel = dpDateLabel(dateColumns.target)
  return <Modal eyebrow="DIGITAL PLATFORM RELEASES" full title={`Create Features for ${rows.length} Digital Platform release${rows.length === 1 ? '' : 's'}`} onClose={onClose}>
    <div className="dp-bulk">
      <AssignAll id="dp-bulk-people" person={person} email={email} people={people} onChange={setPerson} />
      <SprintPick pairs={pairs} value={choice} onPick={setChoice} />
      <p className="muted">Under Epic #{dpEpicId}{epic ? ` “${epic.title}”` : ''}. Each Feature gets the DoD and User Stories of its {classes.label} (Admin → Feature setup → Epic {dpEpicId}{fromAllEpics ? '; this Epic has no setup of its own: All Epics is used' : ''}), its Time Writing story and month Task, all assigned to that person. <strong>Start date</strong> from the {startLabel}, <strong>Target date</strong> from the {targetLabel}.</p>
      <div className="dp-bulk-months">
        <label className="check"><input type="checkbox" checked={fromStart} onChange={(event) => setFromStart(event.target.checked)} aria-describedby="dp-bulk-months-help" />Create Time Writing month Tasks from the Start date to the Target date</label>
        <small id="dp-bulk-months-help" className="muted">{fromStart ? 'One Task per month from the Start date’s month to the Target date’s month; a month before this one cannot get a new Task, so such a row starts in the current month (see its Time Writing Tasks).' : `Not ticked: one Time Writing Task per Feature, for ${currentMonth}, as before.`} {ready.length > 0 && <strong>{taskTotal} Time Writing Task{taskTotal === 1 ? '' : 's'} in all.</strong>}</small>
      </div>
      <div className="azure-table modal-scroll"><table aria-label="Digital Platform releases to create">
        <thead><tr><th scope="col">Release name</th><th scope="col">Version</th>{classes.values.length > 0 && <th scope="col">{classes.label}</th>}<th scope="col">Feature title</th><th scope="col">User Stories</th><th scope="col" title={`From ${startLabel}`}>Start date</th><th scope="col" title={`From ${targetLabel}`}>Target date</th><th scope="col">Time Writing Tasks</th><th scope="col">Assigned to</th><th scope="col">Result</th></tr></thead>
        <tbody>{lines.map((line) => <tr key={line.row.id} className={line.skip ? 'muted' : undefined}>
          <td>{line.name}</td>
          <td>{line.version || '—'}</td>
          {classes.values.length > 0 && <td><ClassPick label={line.title} field={classes.label} values={classes.values} value={line.classification} detected={line.detected} version={line.version} onPick={(value) => setClassPicks((current) => ({ ...current, [String(line.row.id)]: value }))} /></td>}
          <td>{line.title}</td>
          <td>{line.set ? line.set.stories.map((story) => story.title.split(' :')[0]).join(', ') || 'none' : '—'}{storySprintText(line.sprints) && <small className="muted dp-story-sprints">{storySprintText(line.sprints)}</small>}{line.sprints.filter((entry) => entry.note).map((entry) => <small key={entry.note} className="warning-text">{entry.note}</small>)}</td>
          <td className="nowrap">{line.dates.start ?? <span className="warning-text">—</span>}</td>
          <td className="nowrap">{line.dates.target ?? <span className="warning-text">—</span>}</td>
          <td>{line.months.length ? <>{monthsText(line.months)}{line.monthsNote && <small className="muted">{line.monthsNote}</small>}{line.months.length > manyMonthTasks && <small className="warning-text">{line.months.length} month Tasks: check the Target date</small>}</> : '—'}</td>
          <td>{line.skip ? '—' : <PersonPick label={line.title} email={ownerOf(line)} people={people} onPick={(picked) => setPicks((current) => ({ ...current, [String(line.row.id)]: picked }))} />}</td>
          <td>{line.skip ? <span className="warning-text">Skipped: {line.skip}</span> : <>Will be created{line.note && <small className="warning-text"> — {line.note}</small>}{line.warned.length > 0 && <small className="warning-text"> — empty {line.warned.join(', ')}</small>}{line.dates.notes.map((note) => <small key={note} className="warning-text"> — {note}</small>)}</>}</td>
        </tr>)}</tbody>
      </table></div>
      {running && <Notice tone="info">{running}</Notice>}
      {blocked && <Notice tone={error ? 'error' : 'info'}>{blocked}</Notice>}
      <div className="button-row">
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="primary" disabled={Boolean(blocked)} onClick={create}>Create {ready.length} Feature{ready.length === 1 ? '' : 's'}</button>
      </div>
    </div>
  </Modal>
}
