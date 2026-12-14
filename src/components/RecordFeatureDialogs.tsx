import { useEffect, useMemo, useState } from 'react'
import { createAzureFeature, createUserStory, popupIterationPairs, betweenSuffix, sprintRecheck, readAzureIterations, type IterationPair } from '../azureDevOps'
import { runInBackground } from '../backgroundJobs'
import { boardPeople } from '../contentBulk'
import type { AzureWorkItem } from '../domain'
import type { FieldSetup } from '../recordFields'
import { actionItemsText, assigneeOf, closeOffer, createButtonText, createFeatureEyebrow, featureBackReference, featurePlan, formProblem, maxFeatureStories, maxWorkItemTitle, storiesCountText, storyTitles, type FeatureKind } from '../recordFeature'
import { recordReason, recordStamp, type AnyRecords, type RecordItem } from '../records'
import type { RecordsStore } from '../useRecords'
import type { RecordsAzure } from './RecordFeatures'
import { PersonPicker } from './PersonPicker'
import { Modal, Notice, RequiredLegend, RequiredMark, WriteBlocked } from './ui'

// RFE-03…RFE-05, RFE-07: the pop-ups of Create Feature (useRecordFeatures, RecordFeatures.tsx) — part of the lazy Records chunk.
// RFE-03, RFE-04: the pop-up — Feature title (the entry's), Assigned To (the entry's when the board knows the person),
// Acceptance Criteria (Feature DoD, required, empty), the PI / Sprint (as DP Create Features, popupIterationPairs: today's
// pairs; between Sprints the last ended one, preselected, and the next dated one, NAV-59; else the future ones; chosen by
// the person when there are several), Action items one per line with their count — each becomes a User Story under the
// Feature; Cancel, then "Create Feature and n action items". Nothing is created for others without
// the person's choice.
export function CreateFeatureDialog({ kind, featureKind, entry, epicId, store, name, setup, azure, stillBlocked, onCreated, onClose }: { kind: AnyRecords; featureKind: FeatureKind; entry: RecordItem; epicId: number; store: RecordsStore; name: string; setup: FieldSetup; azure: RecordsAzure; stillBlocked: () => string; onCreated: () => void; onClose: () => void }) {
  const { spec } = kind
  const people = useMemo(() => boardPeople(azure.items as AzureWorkItem[]), [azure.items])
  const [title, setTitle] = useState(entry.title)
  const [person, setPerson] = useState(() => assigneeOf(entry, setup, people))
  const [dod, setDod] = useState('')
  const [stories, setStories] = useState('')
  const [pairs, setPairs] = useState<IterationPair[] | null>(null)
  const [choice, setChoice] = useState('')
  const [error, setError] = useState('')
  const config = azure.config!, pat = azure.pat
  useEffect(() => {
    let active = true
    readAzureIterations(config, pat).then((options) => {
      if (!active) return
      const found = popupIterationPairs(options)
      setPairs(found)
      if (found.length === 1 || found[0]?.between) setChoice(found[0].sprint.path)
    }).catch((failure) => { if (active) setError(`The PI / Sprint could not be read: ${failure instanceof Error ? failure.message : String(failure)}`) })
    return () => { active = false }
  }, [config, pat])
  const pair = pairs?.find((entry) => entry.sprint.path === choice)
  const email = people.find((entry) => entry.name === person)?.email ?? ''
  const form = { title, dod, assignedTo: email, piPath: pair?.pi.path ?? '', sprintPath: pair?.sprint.path ?? '', stories }
  const lines = storyTitles(stories)
  const epicItem = azure.items.find((item) => item.id === epicId && item.workItemType === 'Epic')
  const why = stillBlocked() || (!pairs ? (error || 'Loading the PI / Sprint…') : !pairs.length ? 'No current or future PI / Sprint was found in Azure DevOps.' : formProblem(form))
  function create() {
    if (why) return
    const plan = featurePlan(featureKind, entry, epicId, form)
    const short = entry.title.slice(0, 60)
    const started = runInBackground(`${spec.key}:feature:${entry.id}`, `Create Feature · ${short}`, async (progress) => {
      // RFE-08: the rights and the Epic are checked again before the first write.
      const again = stillBlocked()
      if (again) return { text: `Not created: ${again}`, failed: true }
      // NAV-59: the Sprint chosen is checked again right before the first write.
      progress('Checking the PI / Sprint…')
      const changed = await sprintRecheck(config, pat, form.sprintPath)
      if (changed) return { text: changed, failed: true }
      progress('Creating the Feature in Azure DevOps…')
      let feature: AzureWorkItem
      try { feature = await createAzureFeature(config, pat, plan.feature) }
      catch (failure) { return { text: `Not created: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true } }
      azure.featureCreated([feature])
      // RFE-05: the link is saved to Git at once, so a retry never creates the Feature again.
      progress(`Saving Feature #${feature.id} to the ${spec.one} in Git…`)
      const link = () => store.save('changed', 1, (file) => kind.linkFeature(file, entry.id, feature.id, name, recordStamp()), () => `${spec.Many}: Feature #${feature.id} created from ${spec.one} ${entry.id} by ${name.replace(/[[\]<>]/g, ' ').trim()}`)
      let linkError = ''
      try { await link() } catch (failure) { linkError = recordReason(failure) }
      const made: AzureWorkItem[] = [], failed: string[] = []
      for (const [index, story] of plan.stories.entries()) {
        progress(`User Story ${index + 1} of ${plan.stories.length}: ${story.title.slice(0, 60)}…`)
        try { made.push(await createUserStory(config, pat, { ...story, parentId: feature.id })) }
        catch (failure) { failed.push(`“${story.title.slice(0, 60)}”: ${failure instanceof Error ? failure.message : String(failure)}`) }
      }
      if (made.length) azure.featureCreated([feature, ...made])
      onCreated()
      const created = `Feature #${feature.id} “${feature.title}” created under Epic #${epicId}${plan.stories.length ? ` with ${made.length} of ${storiesCountText(plan.stories.length)}` : ''}`
      const missing = failed.length ? ` Not created: ${failed.join('; ')} — add them under Feature #${feature.id} in Azure DevOps.` : ''
      if (linkError) {
        const relink = (): void => { runInBackground(`${spec.key}:feature-link:${entry.id}`, `Link Feature #${feature.id} · ${short}`, async (step) => { step('Saving to Git…'); try { await link(); onCreated(); return { text: `Feature #${feature.id} is linked to the ${spec.one} and saved to Git storage.` } } catch (again) { return { text: `${recordReason(again)} Feature #${feature.id} exists in Azure DevOps: link it again, never create it again.`, failed: true, action: { label: `Link Feature #${feature.id}`, run: relink } } } }) }
        return { text: `${created}, but it was not saved to the ${spec.one} in Git (${linkError.replace(/^Not saved: /, '')}). Do not create it again: link the existing Feature #${feature.id}.${missing}`, failed: true, action: { label: `Link Feature #${feature.id}`, run: relink } }
      }
      return { text: `${created}, and saved to the ${spec.one} in Git storage.${missing}`, failed: failed.length > 0 }
    })
    if (!started) { setError('A Feature is already being created for this entry (see Background jobs).'); return }
    onClose()
  }
  return <Modal eyebrow={createFeatureEyebrow(featureKind)} title="Create Feature" onClose={onClose}>
    <form className="risk-form record-feature-form" onSubmit={(event) => { event.preventDefault(); create() }}>
      <RequiredLegend />
      <p className="muted">Under Epic #{epicId}{epicItem ? ` “${epicItem.title}”` : ''}, in its Area Path. The Description holds the Feature DoD, the description of the {spec.one} and “{featureBackReference(featureKind, entry.id)}”.</p>
      <label><span className="field-label">Feature title<RequiredMark /></span><input required maxLength={maxWorkItemTitle} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <label><span className="field-label">Assigned To<RequiredMark /></span><PersonPicker label="Assigned To" required value={person} people={people.map((entry) => entry.name)} meLabel="Choose…" onChange={setPerson} /></label>
      <small className="muted">The Feature and its User Stories. {people.length ? 'The people of the loaded Time Writing data.' : 'Fetch the Time Writing data to choose a person.'}</small>
      <label><span className="field-label">Acceptance Criteria (Feature DoD)<RequiredMark /></span><textarea required rows={3} value={dod} onChange={(event) => setDod(event.target.value)} /></label>
      <small className="muted">Written at the top of the Feature’s Description as “Feature DoD: …”.</small>
      {pairs && pairs.length > 1 && <label><span className="field-label">PI / Sprint<RequiredMark /></span><select required aria-label="PI / Sprint" value={choice} onChange={(event) => setChoice(event.target.value)}>
        <option value="" disabled>Choose…</option>
        {pairs.map((entry) => <option key={entry.sprint.path} value={entry.sprint.path}>{entry.pi.name} / {entry.sprint.name}{betweenSuffix(entry)}</option>)}
      </select></label>}
      {pairs && pairs.length === 1 && <p className="muted">PI / Sprint: {pairs[0].pi.name} / {pairs[0].sprint.name}{betweenSuffix(pairs[0])} — the Feature in the PI, its User Stories in the Sprint.</p>}
      {!pairs && !error && <p className="muted" role="status">Loading the PI / Sprint…</p>}
      <label>Action items<textarea rows={5} value={stories} placeholder={'Draft the checklist\nReview it with the team'} onChange={(event) => setStories(event.target.value)} /></label>
      <small className="muted">Each action item becomes a User Story under the Feature, assigned like the Feature.</small>
      <small className="muted" aria-live="polite">{actionItemsText(lines.length)} — one per line, at most {maxFeatureStories}, each up to {maxWorkItemTitle} characters.</small>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions risk-actions">
        <WriteBlocked reason={why} />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={Boolean(why)}>{createButtonText(lines.length)}</button>
      </div>
    </form>
  </Modal>
}

// RFE-07: the offer confirmed — Close the improvement (or set the AI initiative to Stopped) for everyone, saved to Git.
export function EndFromFeature({ kind, entry, store, name, manage, setup, state, onClose }: { kind: AnyRecords; entry: RecordItem; store: RecordsStore; name: string; manage: boolean; setup: FieldSetup; state?: string; onClose: () => void }) {
  const { spec } = kind
  const offer = closeOffer(spec, entry, state, setup)
  if (!offer) return null
  function end() {
    runInBackground(`${spec.key}:${entry.id}`, `${offer!.action} · ${entry.title.slice(0, 60)}`, async (progress) => {
      progress('Saving to Git…')
      try {
        // RFE-07: the right is checked again before the write.
        if (!manage) throw new Error(`you may not change this ${spec.one}.`)
        await store.save(spec.statuses ? 'changed' : 'closed', 1, (file) => kind.endFromFeature(file, entry.id, name, recordStamp()))
        return { text: `${spec.statuses ? offer!.action : 'Closed'} and saved to Git storage: Feature #${entry.feature?.id} is ${state}.` }
      } catch (failure) { return { text: recordReason(failure), failed: true } }
    })
    onClose()
  }
  return <Modal eyebrow={`${spec.Many.toUpperCase()} · ${spec.statuses ? 'CHANGE' : 'CLOSE'}`} title={offer.title} form={false} onClose={onClose}>
    <p>Feature #{entry.feature?.id} is {state} in Azure DevOps. {offer.text}: “{entry.title}” {spec.statuses ? 'counts as ended' : 'stays in the list as closed'}, and who did it and when is saved to Git storage. Nothing is written to Azure DevOps.</p>
    <div className="modal-actions">
      <button type="button" className="ghost" onClick={onClose}>Cancel</button>
      <button type="button" className="primary" onClick={end}>{offer.action}</button>
    </div>
  </Modal>
}
