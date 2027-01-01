import { streamLabel } from '../streams'
import { useEffect, useState } from 'react'
import { AssignAll, noAssignee, PersonPick, SprintPick } from './BulkPick'
import { epicFieldsFor, withEpicFields } from '../epicSetup'
import { useEpicSetupFile } from '../useEpicSetup'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { ReleaseEntry } from '../releaseSettings'
import type { BoardHit } from '../dpBoardMatch'
import { boardPeople, contentBulk, contentPlan, personEmail } from '../contentBulk'
import { useBulkEpic } from '../useStreamEpics'
import { bulkEpicOn, bulkJobKey, bulkRunning, presetSprint, refuseExisting } from '../bulkCreate'
import { createFeatureFromSetup, utcMonthLabel, popupIterationPairs, sprintRecheck, readAzureIterations, withFeatureDoD, type IterationPair } from '../azureDevOps'
import { bulkCreateResult } from '../bulkCreateResult'
import { runInBackground } from '../backgroundJobs'
import { adhocAfterLock } from '../planningLock'
import { Modal, Notice } from './ui'

// CNB-01…02: Create Features for the selected Content releases — the pop-up asks for the one person they are all
// assigned to, lists each Feature (or why it is skipped) and creates them one after another as a background job.
export function ContentBulkCreate({ stream, releases, featureTitle, featureMatch, azure, onClose }: { stream: string; releases: ReleaseEntry[]; featureTitle: (release: ReleaseEntry) => string; featureMatch: (release: ReleaseEntry) => BoardHit | undefined; azure: AzureWorkspace; onClose: () => void }) {
  // QV-59: the Content bulk Epic — mine, else shared; none built in (0: not set, Create is blocked).
  const contentEpicId = useBulkEpic(stream).epicId ?? 0
  const rawPlan = contentPlan(releases, featureTitle, featureMatch)
  // EPS-03: the Epic setup's fields of the bulk Epic.
  const plan = withEpicFields(rawPlan, epicFieldsFor(useEpicSetupFile(), contentEpicId), (line) => line.release.items)
  const people = boardPeople(azure.items)
  const [person, setPerson] = useState('')
  const email = personEmail(person, people)
  // DPF-06: each release's person — the one chosen for all, or the one picked on its row.
  const [picks, setPicks] = useState<Record<string, string>>({})
  const ownerOf = (line: { release: { key: string } }) => picks[line.release.key] || email
  const ready = plan.filter((line) => !line.skip)
  const { epic, problem: epicProblem } = bulkEpicOn(azure.items, contentEpicId, stream)
  const [pairs, setPairs] = useState<IterationPair[] | null>(null)
  const [choice, setChoice] = useState('')
  const [error, setError] = useState('')
  const [running, setRunning] = useState('')
  useEffect(() => {
    if (!azure.config || !azure.pat) return
    let active = true
    readAzureIterations(azure.config, azure.pat).then((options) => { if (!active) return; const found = popupIterationPairs(options); setPairs(found); setChoice(presetSprint(found)) })
      .catch((failure) => { if (active) setError(failure instanceof Error ? failure.message : 'Unable to load the PI / Sprint.') })
    return () => { active = false }
  }, [azure.config, azure.pat])
  const pair = pairs?.find((entry) => entry.sprint.path === choice)
  const blocked = azure.isSample ? 'Synthetic sample data is loaded: creating in Azure DevOps is disabled.' : !azure.config || !azure.pat ? 'Connect the QMS-0025 Time Writing connection with a PAT first (My settings → Connections).' : epicProblem ? epicProblem : !pairs ? (error || 'Loading the PI / Sprint…') : !pairs.length ? 'No current or future PI / Sprint was found in Azure DevOps.' : !pair ? 'Choose the PI / Sprint.' : !ready.length ? 'None of the selected releases can be created (see the reasons).' : ready.some((line) => !ownerOf(line)) ? noAssignee : ''

  function create() {
    if (blocked || !azure.config || !epic || !pair) return
    const config = azure.config, token = azure.pat, month = utcMonthLabel(), adhoc = adhocAfterLock(month)
    const started = runInBackground(bulkJobKey(epic.id), `Create ${ready.length} ${streamLabel(stream)} Feature${ready.length === 1 ? '' : 's'}`, async (progress) => {
      // NAV-59: the Sprint chosen is checked again right before the first write.
      progress('Checking the PI / Sprint…')
      const changed = await sprintRecheck(config, token, pair.sprint.path)
      if (changed) return { text: changed, failed: true }
      const outcome = bulkCreateResult(ready.length, streamLabel(stream))
      for (const [index, line] of ready.entries()) {
        progress(`${index + 1} of ${ready.length}: ${line.title}…`)
        const owner = ownerOf(line)
        try {
          await refuseExisting(config, token, epic.id, line.title)
          const feature = { parentId: epic.id, title: line.title, description: withFeatureDoD(contentBulk.featureDoD, '', undefined, line.fieldLines), acceptanceCriteria: '', areaPath: epic.areaPath, iterationPath: pair.pi.path, storyIterationPath: pair.sprint.path, assignedTo: owner }
          const bundle = await createFeatureFromSetup(config, token, feature, { stories: [], reviewStory: true, task: { title: '{month} | {feature}', description: '', originalEstimate: contentBulk.taskEstimate, assignedTo: owner, areaPath: '', iterationPath: '' } }, month, undefined, adhoc)
          azure.featureCreated([epic, ...bundle.items])
          outcome.created(`#${bundle.feature.id} ${line.title} → ${owner}${line.warned.length ? ` (empty: ${line.warned.join(', ')})` : ''}`)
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

  return <Modal eyebrow={streamLabel(stream).toUpperCase()} wide title={`Create Features for ${releases.length} release${releases.length === 1 ? '' : 's'} of ${streamLabel(stream)}`} onClose={onClose}>
    <div className="dp-bulk">
      <AssignAll id="content-bulk-people" person={person} email={email} people={people} onChange={setPerson} />
      <SprintPick pairs={pairs} value={choice} onPick={setChoice} />
      <p className="muted">Under Epic #{contentEpicId}{epic ? ` “${epic.title}”` : ''}, each with the DoD “{contentBulk.featureDoD}”, the User Story “Review of Deliverables - &lt;Feature title&gt;” in the current Sprint and the Time Writing story with its month Task ({contentBulk.taskEstimate} h Original Estimate), all assigned to that person.</p>
      <div className="azure-table"><table>
        <thead><tr><th scope="col">Feature title</th><th scope="col">Assigned to</th><th scope="col">Result</th></tr></thead>
        <tbody>{plan.map((line) => <tr key={line.release.key} className={line.skip ? 'muted' : undefined}><td>{line.title}</td><td>{line.skip ? '—' : <PersonPick label={line.title} email={ownerOf(line)} people={people} onPick={(picked) => setPicks((current) => ({ ...current, [line.release.key]: picked }))} />}</td><td>{line.skip ? <span className="warning-text">Skipped: {line.skip}</span> : <>Will be created{line.note && <small className="warning-text"> — {line.note}</small>}{line.warned.length > 0 && <small className="warning-text"> — empty {line.warned.join(', ')}</small>}</>}</td></tr>)}</tbody>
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
