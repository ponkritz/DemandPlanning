import { useEffect, useMemo, useRef, useState } from 'react'
import type { AzureWorkItem } from '../domain'
import { completeFeatureFromSetup, createFeatureWithMonthHours, addUserStory, typedHoursProblem, utcMonthLabel, HierarchyCreationError, withFeatureDoD, readAzureIterations, storyPriorities, todaysIterationPairs, futureIterationPairs, writableSprint, betweenSuffix, type AzureIteration, type IterationPair, type AzureConfig, type FeatureInput, type MonthHours } from '../azureDevOps'
import { SearchSelect } from './SearchSelect'
import { Modal, Info, Notice, RequiredLegend, RequiredMark } from './ui'
import { PersonPicker } from './PersonPicker'
import { assignablePeople } from '../myWork'
import { runInBackground } from '../backgroundJobs'
import { useCan } from '../useCan'
import { useStoryHoursStore } from '../useStoryHours'
import { nameOf } from '../storyHours'
import { adhocAfterLock } from '../planningLock'
import { featureMonths, monthRows, type MonthRowInput } from '../featureMonths'
import { dpTaskMonths } from '../dpBulkDates'
import { dpMilestoneOf, dpStorySprints, withStorySprints, type DpPrefill } from '../dpCreatePlan'
import { useEpicSetupFile } from '../useEpicSetup'
import { useMyStoryTemplates } from '../useMyStoryTemplates'
import { StoryTemplatePick } from './StoryTemplatePick'
import { onPremValues, useOnPremSources } from '../onPremValues'
import { asTitleFields, epicFieldsFor, featureFromFields, listOf, offList } from '../epicSetup'
import { chooseSetup, setForClass, withLinkedStories, emptySetup, fieldKey, fieldLines, fieldPlaceholders, fieldTitle, fieldsFromItems, fieldsFromTitle, fillTitle, missingValues, reviewStoryTitle, setupFor, titleValues, type FeatureSetups } from '../featureSetup'

// The "Add Feature under an Epic" / "Complete Feature children" modal, shared by the QMS-0025 board and Assigned to
// Me. mode.parent: create a Feature (the Epic can still be changed) with its children; mode.resume: add the missing
// children of an existing Feature. The Feature and every new child are assigned to the person chosen, else to me.
// initialTitle: the Feature title to start from (Release Details: "Program | Service | Release" of the release).
// releaseItems: the on-prem work items of that release; they fill the Epic setup's title fields (their source field).
// month: the Time Writing month of the new Task (Time Writing: the month shown); default the current month (UTC, NAV-51).
// Every new Feature, from any page, is created here (BKL-26): the Epic's setup (else the built-in rules), the Epic's
// Area Path, the PI chosen (the current one preselected) and the stories in its Sprint.
// BKL-63…BKL-67 (New Feature redesign, 12 Dec 2026): one page that opens with only the Parent Epic; once one is chosen the
// sections Feature, Acceptance Criteria (Feature DoD), User Stories and Time Writing appear, all at once. Complete
// Feature children keeps its own form (everything at once).
export type FeatureEditorMode = { parent: AzureWorkItem; resume?: undefined } | { resume: AzureWorkItem; parent?: undefined }
export interface FeatureEditorResult { feature: AzureWorkItem; items: AzureWorkItem[]; text: string; parent?: AzureWorkItem }
export function FeatureEditor({ mode, items, config, savedPat = '', me, canChoose, featureSetup, initialTitle = '', releaseItems, month, dp, onSavePat, onCreated, onDone, onPartial, onClose }: { mode: FeatureEditorMode; initialTitle?: string; month?: string; releaseItems?: AzureWorkItem[]; dp?: DpPrefill; items: AzureWorkItem[]; config: AzureConfig; savedPat?: string; me: string; canChoose: boolean; featureSetup?: FeatureSetups | null; onSavePat?: (pat: string) => void; onCreated?: (items: AzureWorkItem[]) => void; onDone: (result: FeatureEditorResult) => void; onPartial: (text: string, items: AzureWorkItem[], parent?: AzureWorkItem) => void; onClose: () => void }) {
  const people = useMemo(() => assignablePeople(items), [items])
  const resumeFeature = mode.resume ?? null
  const scoped = useMemo(() => items.filter((item) => item.state.trim().toLowerCase() !== 'removed' && item.organization.toLowerCase() === config.organization.toLowerCase() && item.project.toLowerCase() === config.project.toLowerCase()), [items, config.organization, config.project])
  const epics = scoped.filter((item) => item.workItemType === 'Epic').sort((a, b) => a.id - b.id)
  // A new Feature: the Parent Epic starts blank on every opening and is chosen in the form (BKL-23); the Epic the form
  // was opened from is only offered in the list.
  // DPF-17: opened from a DP release (dp), the Parent Epic starts as the DP bulk creation Epic (QV-59), as bulk uses it;
  // it can still be changed.
  const isNew = !resumeFeature
  // BKL-55: "Track hours per User Story" — chosen at creation (never pre-ticked), saved to story-hours.json after the
  // Feature exists; with the right to the shared Feature setup and Git storage that can write, else disabled with why.
  const can = useCan(), storyHoursStore = useStoryHoursStore()
  const [perStory, setPerStory] = useState(false)
  const perStoryBlock = storyHoursStore ? storyHoursStore.blockFor(can('setup.feature')) : 'Not available here.'
  const offered = [mode.parent, dp?.epic].filter((epic): epic is AzureWorkItem => Boolean(epic))
  const epicOptions = [...offered.filter((epic, index) => !epics.some((item) => item.key === epic.key) && offered.findIndex((item) => item.key === epic.key) === index), ...epics]
  const [parentChoice, setParent] = useState<AzureWorkItem | null | undefined>(undefined)
  const parent = parentChoice === undefined ? dp?.epic ?? null : parentChoice
  // DPF-17: from a DP release the person starts as the QE from the QE page (DPF-02, the rule of bulk) when it matches
  // someone on the board, else me; it can still be changed.
  const [assigneeChoice, setAssigneeName] = useState<string | null>(() => resumeFeature && canChoose ? people.find((person) => person.email === resumeFeature.assignedToEmail && person.email !== me)?.name ?? '' : dp ? null : '')
  const dpQeName = dp?.email && dp.email !== me ? people.find((person) => person.email === dp.email)?.name ?? '' : ''
  const assigneeName = assigneeChoice ?? (canChoose ? dpQeName : '')
  const assignee = canChoose && assigneeName ? people.find((person) => person.name === assigneeName)?.email ?? '' : me
  const [titleText, setTitleText] = useState(resumeFeature?.title ?? initialTitle)
  // BKL-64: with title fields in the Epic's setup the title follows them until it is changed by hand — then it no longer
  // follows them until the Epic is changed.
  const [titleTyped, setTitleTyped] = useState(Boolean(resumeFeature))
  const [typedFields, setTypedFields] = useState<Record<string, string>>({})
  // The Feature DoD is mandatory: it starts from the Epic's setup, else empty to type (DPF-09), until typed.
  const [dodText, setDodText] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  // BKL-31 / BKL-66: Start Date and Target date decide the months of the Time Writing section.
  // DPF-17: from a DP release, prefilled from its mapped date columns (DPF-13, DPF-14) — still changeable.
  const [startDate, setStartDate] = useState(dp?.start ?? '')
  const [targetDate, setTargetDate] = useState(dp?.target ?? '')
  // BKL-52: the new Feature's Priority (Azure DevOps Microsoft.VSTS.Common.Priority), 1–4, default 2 as in Azure DevOps.
  const [priority, setPriority] = useState(2)
  // BKL-66: the hours typed per month (a month not typed shows the pre-filled default; an emptied one stays empty).
  const [monthHours, setMonthHours] = useState<Record<string, MonthRowInput>>({})
  const [iterationPath, setIterationPath] = useState('')
  const [sprintPath, setSprintPath] = useState('')
  const [iterationChoices, setIterationChoices] = useState<AzureIteration[]>([])
  const [iterationLoading, setIterationLoading] = useState(false)
  const [sprintNote, setSprintNote] = useState('')
  const [pat, setPat] = useState(savedPat)
  // BKL-65: the PAT line stands in place of the Sprint select — without a saved PAT, when the saved one cannot read the
  // Sprints (patReason) or on "Use another PAT"; it goes once the Sprints are loaded.
  const [patLine, setPatLine] = useState(!savedPat)
  const [patReason, setPatReason] = useState('')
  const [creating, setCreating] = useState(false)
  // BKL-25: a User Story of the person's own (title, description) created under the new Feature, in the Sprint chosen.
  const [ownStory, setOwnStory] = useState({ title: '', description: '', comment: '' })
  const submitting = useRef(false)
  const [error, setError] = useState('')
  const pairs = todaysIterationPairs(iterationChoices) // NAV-59: between Sprints, the last ended Sprint
  const futurePairs = futureIterationPairs(iterationChoices)
  const selectablePairs = [...pairs, ...futurePairs]
  const todayMonth = utcMonthLabel()
  const baseMonth = month || todayMonth
  let months: string[] = [baseMonth], monthsError = ''
  if (!resumeFeature) { try { months = featureMonths({ startDate, targetDate, formMonth: baseMonth, currentMonth: todayMonth }) } catch (failure) { monthsError = failure instanceof Error ? failure.message : 'Check the dates.' } }
  // DPF-17: from a DP release bulk's notes on the months (no Start date, a Start before this month, no or a past Target).
  const monthsNote = isNew && dp && !monthsError ? dpTaskMonths(true, { ...(startDate ? { start: startDate } : {}), ...(targetDate ? { target: targetDate } : {}) }, baseMonth).note : ''
  const monthLabel = months[0]
  // The Epic's own setup (Admin → Feature setup → Setup per Epic), if any: its optional User Stories replace the PU / Full Release
  // milestones (all ticked by default) and its Task defaults apply.
  // My own setup of the Epic first, else the shared one; the switch below picks the shared one instead.
  const [preferShared, setPreferShared] = useState(Boolean(dp))
  const epicId = parent?.id ?? resumeFeature?.parentId
  const { setup: unlinkedSetup, source: setupSource } = chooseSetup(featureSetup, epicId, preferShared)
  // EPS-02: the Epic setup's fields (Admin → Feature setup) apply to every new Feature under the Epic and take the place
  // of the Feature setup's title fields.
  const epicFile = useEpicSetupFile()
  // STT-07: Your own User Story can start from a shared template or one of my own ("Mine").
  const myTemplates = useMyStoryTemplates(me)
  // STT-02: stories linked to a User Story template take its current title and description.
  const baseSetup = withLinkedStories(unlinkedSetup, epicFile?.storyTemplates)
  const onPremSources = useOnPremSources()
  const epicEntry = resumeFeature ? undefined : epicFieldsFor(epicFile, epicId)
  const titleFields = resumeFeature || !epicEntry ? [] : asTitleFields(epicEntry.fields)
  const bothSetups = Boolean(setupFor(featureSetup?.personal ?? null, epicId) && setupFor(featureSetup?.shared ?? null, epicId))
  // Title fields in the other setup of the Epic (mine vs shared) only: say so, with a switch, instead of hiding them.
  const otherSetup = bothSetups ? chooseSetup(featureSetup, epicId, !preferShared).setup : undefined
  const fieldsElsewhere = !resumeFeature && !epicEntry && !titleFields.length && Boolean(otherSetup?.titleFields?.length)
  // DPF-17: from a DP release the fields are read as bulk reads them (EPS-03: the release's items only) and the Release
  // Classification starts as the value detected from the release number (DPF-11).
  const fromRelease = releaseItems?.length ? fieldsFromItems(titleFields, releaseItems) : [], fromTitle = dp ? [] : fieldsFromTitle(titleFields, initialTitle)
  const dpClass = dp?.classification.trim() ? titleFields.findIndex((field) => fieldKey(field.label) === 'releaseclassification') : -1
  const fieldValues = titleFields.map((field, index) => typedFields[fieldKey(field.label)] ?? (index === dpClass ? dp!.classification.trim() : fromRelease[index] || fromTitle[index] || ''))
  // DPF-07, BKL-33: the Release Classification chosen in the Epic setup's own field (there is no built-in picker) picks the DoD and
  // User Stories set for that value, else the Epic's default.
  const classField = epicEntry ? epicEntry.fields.findIndex((field) => fieldKey(field.label) === 'releaseclassification') : -1
  const classValue = classField >= 0 ? fieldValues[classField] ?? '' : ''
  const classSet = setForClass(baseSetup, classValue)
  // DPF-09: an Epic without a setup gets no built-in PU / Full Release stories or DoD: an empty setup (the Review of
  // Deliverables story and your own story only; the DoD is typed).
  const epicSetup = baseSetup && classSet ? { ...baseSetup, featureDoD: classSet.featureDoD, stories: classSet.stories } : baseSetup ?? (epicId != null ? emptySetup(epicId) : undefined)
  // With an Epic setup the Title follows its pattern or its Title fields; fields that go only into the Description leave the typed title.
  const fromFields = epicEntry ? featureFromFields(epicEntry, fieldValues, titleText) : undefined
  // DPF-17: from a DP release the title is bulk's — the Epic setup's title pattern, else Program | Service | Release.
  const fieldsMakeTitle = dp ? Boolean(epicEntry?.titlePattern) : epicEntry ? Boolean(epicEntry.titlePattern || epicEntry.fields.some((field) => field.into !== 'description')) : titleFields.length > 0
  const title = fieldsMakeTitle && !titleTyped ? (fromFields ? fromFields.title : fieldTitle(fieldValues)) : titleText
  const offListFields = epicEntry ? offList(epicEntry, fieldValues, epicFile) : []
  const setTitle = (value: string) => { setTitleText(value); setTitleTyped(true) }
  // BKL-38: Complete children lists the Epic's User Stories unticked: the person decides which to add.
  const [skipStories, setSkipStories] = useState<number[]>(() => resumeFeature && epicSetup ? epicSetup.stories.map((_, index) => index) : [])
  // The built-in "Review of Deliverables - <Feature>" story: optional, in the Sprint chosen. It and the milestone /
  // optional stories exclude each other: ticking one side clears the other. By default the stories are ticked and it
  // is not, unless there are no stories to tick.
  // DPF-17: from a DP release not ticked, as bulk creates no Review of Deliverables story.
  const [reviewChoice, setReviewChoice] = useState<boolean | null>(dp ? false : null)
  // A different classification offers other stories: start their choice afresh.
  const [storiesOf, setStoriesOf] = useState(classValue)
  if (storiesOf !== classValue) { setStoriesOf(classValue); setSkipStories([]); setReviewChoice(dp ? false : null); setDodText(null) }
  const reviewStory = reviewChoice ?? (epicSetup ? epicSetup.stories.length === 0 : true)
  // EPS-10: from a DP release each User Story's Sprint from its "Sprint from" milestone date, as in bulk; else the Sprint chosen.
  const storySprints = dp && epicSetup ? dpStorySprints(epicSetup.stories, dp.row, iterationChoices) : []
  const chooseReview = (checked: boolean) => { setReviewChoice(checked); if (checked) { setSkipStories(epicSetup ? epicSetup.stories.map((_, index) => index) : []) } }
  const storiesChosen = (count: number) => { if (count > 0) setReviewChoice(false) }
  const dod = dodText ?? (epicSetup ? epicSetup.featureDoD.trim() : '')
  const needsDoD = isNew
  const values = { ...titleValues(title, monthLabel, titleFields), ...(titleFields.length ? fieldPlaceholders(titleFields, fieldValues) : {}) }
  const filled = (template: string) => { const missing = missingValues(template, values); return missing.length ? `${template} (needs ${titleFields.length ? missing.map((key) => titleFields.find((field) => fieldKey(field.label) === key)?.label ?? key).join(', ') : '“Program | Service | Release”'})` : fillTitle(template, values) }
  // BKL-66: one row per month, the Epic setup's default Original Estimate pre-filled in every month (DPF-17, product owner
  // 12 Dec 2026: on a DP release only in the first month, still editable); a month gets its Task only with hours.
  const defaultEstimate = epicSetup?.task.originalEstimate
  const rows = monthRows(months, monthHours, (_, index) => defaultEstimate != null && (!dp || index === 0) ? String(defaultEstimate) : '', todayMonth)
  const taskCount = rows.filter((row) => row.task).length
  const setHours = (label: string, change: MonthRowInput) => setMonthHours((now) => ({ ...now, [label]: { ...now[label], ...change } }))
  // BKL-63: a new Epic resets what depends on it — the title fields and the title, the DoD, the User Stories and the hours.
  const chooseEpic = (epic: AzureWorkItem | null) => {
    setParent(epic); setTypedFields({}); setTitleText(initialTitle); setTitleTyped(false); setDodText(null)
    setSkipStories([]); setReviewChoice(dp ? false : null); setMonthHours({}); setPreferShared(Boolean(dp))
  }
  // BKL-65: the saved PAT loads the PI / Sprint schedule as soon as the editor opens.
  useEffect(() => { if (savedPat) void loadIterations(savedPat) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  function closeEditor() { if (submitting.current) return; onClose() }

  async function loadIterations(token = pat || savedPat) {
    setError(''); setSprintNote(''); setIterationLoading(true)
    try {
      const options = await readAzureIterations(config, token)
      setIterationChoices(options); setPatLine(false); setPatReason('')
      const current = todaysIterationPairs(options), future = futureIterationPairs(options)
      if (current.length === 1) { setIterationPath(current[0].pi.path); setSprintPath(current[0].sprint.path) }
      else if (!current.length && future.length === 1) { setIterationPath(future[0].pi.path); setSprintPath(future[0].sprint.path) }
      else { setIterationPath(''); setSprintPath(''); setSprintNote(current.length ? 'Several current PI/Sprint branches overlap. Select the correct team schedule.' : future.length ? 'No current dated Sprint was found. Select one future PI/Sprint.' : 'No current or future dated PI → Sprint pair found. Check start/finish dates and nesting in Azure Project settings.') }
    }
    catch (failure) {
      const reason = failure instanceof Error ? failure.message : 'Unable to load iteration paths.'
      // BKL-65: a new Feature asks for the PAT in place of the Sprint select, with the reason; Complete children shows it.
      if (isNew) { setPatLine(true); setPatReason(reason); setIterationChoices([]); setIterationPath(''); setSprintPath('') } else setError(reason)
    }
    finally { setIterationLoading(false) }
  }
  const useAnotherPat = () => { setPat(''); setPatLine(true); setPatReason(''); setIterationChoices([]); setIterationPath(''); setSprintPath(''); setSprintNote('') }

  // BKL-63: what is still missing, said in one line next to the disabled Create Feature.
  const blockedFields = fromFields?.blocked ?? []
  const missingItems = [...blockedFields, !title.trim() && 'the Feature title', patLine ? 'your PAT, to load the Sprints' : !sprintPath && 'the PI → Sprint', !dod.trim() && 'the Acceptance Criteria (Feature DoD)', monthsError && 'valid Start and Target dates'].filter(Boolean) as string[]
  const missingText = !isNew ? '' : !parent ? 'To create it, choose the Parent Epic first.' : missingItems.length ? `To create it, fill in ${missingItems.join(', ')}.` : ''

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    if (isNew && !parent) { setError('Choose the parent Epic.'); return }
    if (isNew && missingText) return
    if (monthsError) { setError(monthsError); return }
    if (fromFields?.blocked.length) { setError(`Fill ${fromFields.blocked.join(', ')}: the Epic setup of #${epicId} needs ${fromFields.blocked.length === 1 ? 'it' : 'them'} (Admin → Feature setup).`); return }
    const token = pat; setError(''); submitting.current = true; setCreating(true)
    const stop = (text: string) => { setError(text); submitting.current = false; setCreating(false) }
    const parseHours = (value: string, label: string) => { if (!value.trim()) return undefined; const hours = Number(value); if (!Number.isFinite(hours) || hours < 0 || hours > 1000000) throw new Error(`${label} must be a number from 0 to 1,000,000.`); return hours }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(assignee)) { stop(me ? 'Choose who the Feature and its children are assigned to.' : 'Configure the Feature creator email in Azure DevOps settings before creating a Feature.'); return }
    const feature: FeatureInput = { parentId: parent?.id ?? 0, title: title.trim(), description: needsDoD ? withFeatureDoD(dod, description, undefined, (fromFields ? fromFields.lines : fieldLines(titleFields, fieldValues))) : '', acceptanceCriteria: '', areaPath: parent?.areaPath ?? '', iterationPath, assignedTo: assignee, storyIterationPath: sprintPath, ...(isNew && startDate ? { startDate } : {}), targetDate, ...(isNew ? { priority } : {}) }
    // BKL-66: every month with the hours shown in its row (none for a future month's Completed Work); only those with
    // hours get a Task.
    let monthEntries: MonthHours[] = []
    if (isNew) {
      try { monthEntries = rows.map((row) => ({ month: row.month, originalEstimate: parseHours(row.plan, `Original Estimate of ${row.month}`), completedWork: row.future ? undefined : parseHours(row.done, `Completed Work of ${row.month}`), adhoc: adhocAfterLock(row.month) })) }
      catch (failure) { stop(failure instanceof Error ? failure.message : 'Invalid Task effort.'); return }
      // MON-25 (M06-007): Completed Work typed for a month whose actuals have locked is refused before anything is
      // created, with the Edit form's reason; MON-26: an Original Estimate for a planning-locked month is not — that
      // month's new Task is tagged ad-hoc and created with it (typedHoursProblem). The writers check again.
      const lockedHours = monthEntries.map((entry) => { const problem = typedHoursProblem(entry.month, entry); return problem ? `${entry.month}: ${problem}` : '' }).find(Boolean)
      if (lockedHours) { stop(lockedHours); return }
    }
    onSavePat?.(token)
    // The writes run as a background job: the form closes at once and the top bar shows progress and the result.
    const label = resumeFeature ? `Complete children of #${resumeFeature.id}` : `New Feature “${feature.title}”`
    const started = runInBackground(`feature:${resumeFeature ? resumeFeature.id : `${parent?.id}:${feature.title.toLowerCase()}`}`, label, async (progress) => {
    try {
      progress('Checking the PI / Sprint…')
      const choices = await readAzureIterations(config, token)
      if (!writableSprint(choices, sprintPath, iterationPath).ok) throw new Error('The selected PI/Sprint is no longer current. Choose it again and review it before creating. No write was attempted.')
      progress('Creating the Feature and its children…')
      if (!epicSetup) throw new Error('Choose the parent Epic.')
      const children = { stories: withStorySprints(epicSetup.stories, storySprints).filter((_, index) => !skipStories.includes(index)), reviewStory, titleFields: epicEntry ? titleFields : epicSetup.titleFields, ...(titleFields.length ? { fieldValues } : {}), timeWritingStory: epicSetup.timeWritingStory, task: epicSetup.task }
      // Complete children: the month's Task as before (BKL-14), tagged ad-hoc after the planning lock (checked now).
      // New Feature (BKL-66): the Time Writing story always, a Task only for each month with hours (the hours in its create).
      const bundle = resumeFeature ? await completeFeatureFromSetup(config, token, resumeFeature.id, children, monthLabel, undefined, sprintPath, assignee, adhocAfterLock(monthLabel)) : await createFeatureWithMonthHours(config, token, feature, children, monthEntries, undefined, progress)
      let result = { feature: bundle.feature, items: bundle.items }
      // BKL-60: said when the Time Writing story or Task went to the project root (no current Sprint found).
      let storyText = 'iterationNote' in bundle && bundle.iterationNote ? ` ${bundle.iterationNote}` : ''
      const own = { title: ownStory.title.trim(), description: ownStory.description.trim(), comment: ownStory.comment.trim() }
      if (own.title) {
        try {
          progress('Adding your User Story…')
          const { story, commentError } = await addUserStory(config, token, { parentId: result.feature.id, title: own.title, description: own.description, acceptanceCriteria: '', iterationPath: sprintPath, assignedTo: assignee, comment: own.comment })
          result = { ...result, items: [...result.items, story] }
          storyText = ` Your User Story #${story.id} “${story.title}” was added${own.comment && !commentError ? ', with your comment' : ''}.${commentError ? ` Its comment could not be added (${commentError}).` : ''}`
        } catch (failure) { storyText = ` Your User Story could not be added (${failure instanceof Error ? failure.message : 'failed'}); add it with New User Story.` }
      }
      if (perStory && storyHoursStore && !perStoryBlock) {
        try { progress('Switching on hours per User Story…'); await storyHoursStore.change([result.feature.id], true, nameOf(items, me), `Hours per User Story on: Feature #${result.feature.id}`); storyText += ' Hours per User Story: on.' }
        catch (failure) { storyText += ` Hours per User Story could not be switched on (${failure instanceof Error ? failure.message : 'failed'}); switch it on in Admin → Feature setup → Hours per User Story.` }
      }
      onCreated?.(parent ? [parent, ...result.items] : result.items)
      const withHours = monthEntries.filter((entry) => rows.find((row) => row.month === entry.month)?.task)
      const adhocMonths = withHours.filter((entry) => entry.adhoc).map((entry) => entry.month)
      const tasksText = resumeFeature ? `${monthLabel} task` : !withHours.length ? 'no month Task (no month has hours; add one with ＋ Time Writing Task)' : withHours.length === 1 ? `the ${withHours[0].month} Task` : `${withHours.length} month Tasks (${withHours.map((entry) => entry.month).join(', ')})`
      const adhocText = resumeFeature ? adhocAfterLock(monthLabel) ? ' (a new Task is tagged ad-hoc: planning is locked)' : '' : adhocMonths.length ? ` (${adhocMonths.join(', ')}: tagged ad-hoc, planning is locked)` : ''
      const doneText = `Hierarchy complete: ${epicSetup.stories.length - skipStories.length} optional User Stories, ${reviewStory ? 'Review of Deliverables story, ' : ''}Time Writing story and ${tasksText} verified${adhocText}.`
      onDone({ feature: result.feature, items: result.items, parent: parent ?? undefined, text: doneText })
      return { text: `#${result.feature.id} “${result.feature.title}”: ${doneText}${storyText}`, failed: storyText.includes('could not') }
    } catch (failure) {
      const detail = failure instanceof Error ? failure.message : 'Unable to create the hierarchy.'
      if (failure instanceof HierarchyCreationError && failure.createdItems.length) {
        onCreated?.(parent ? [parent, ...failure.createdItems] : failure.createdItems)
        onPartial(detail, failure.createdItems, parent ?? undefined)
        return { text: `${detail} ${failure.createdItems.length} item(s) were created; Complete Feature children adds the rest.`, failed: true }
      }
      return { text: `${detail} Nothing was created.`, failed: true }
    }
    })
    submitting.current = false; setCreating(false)
    if (!started) { setError('This Feature is already being created in the background (see the top bar).'); return }
    onClose()
  }

  const childCount = (epicSetup ? epicSetup.stories.length - skipStories.length : 0) + (reviewStory ? 1 : 0) + 1 + (resumeFeature ? 1 : taskCount)
  const pairLabel = (pair: IterationPair) => `${pair.pi.name} → ${pair.sprint.name} (${pair.sprint.attributes?.startDate?.slice(5, 10)} – ${pair.sprint.attributes?.finishDate?.slice(5, 10)})${betweenSuffix(pair)}`
  const switchSetup = () => { setPreferShared(!preferShared); setSkipStories([]); setReviewChoice(null); setDodText(null) }
  const sprintSelect = (label: string) => <select aria-label={label} required value={sprintPath} onChange={(event) => { const pair = selectablePairs.find((value) => value.sprint.path === event.target.value); setSprintPath(pair?.sprint.path ?? ''); setIterationPath(pair?.pi.path ?? '') }} disabled={creating || iterationLoading}><option value="">{iterationLoading ? 'Loading the Sprints…' : selectablePairs.length ? 'Choose a PI → Sprint…' : 'No Sprints loaded'}</option>{pairs.length > 0 && <optgroup label="Current">{pairs.map((pair) => <option key={pair.sprint.path} value={pair.sprint.path}>{pairLabel(pair)}</option>)}</optgroup>}{futurePairs.length > 0 && <optgroup label="Future">{futurePairs.map((pair) => <option key={pair.sprint.path} value={pair.sprint.path}>{pairLabel(pair)}</option>)}</optgroup>}</select>
  const stories = epicSetup ? <fieldset className="milestone-choices" disabled={creating}><legend>Optional User Stories</legend>
    {epicSetup.stories.length > 0 && <div className="button-row"><button type="button" className="text-button" onClick={() => { setSkipStories([]); storiesChosen(epicSetup.stories.length) }}>Select all</button><button type="button" className="text-button" onClick={() => { setSkipStories(epicSetup.stories.map((_, index) => index)); setReviewChoice(false) }}>Deselect all</button></div>}
    {epicSetup.stories.map((story, index) => <label className="checkbox-label" key={index}><input type="checkbox" checked={!skipStories.includes(index)} onChange={(event) => { setSkipStories((now) => event.target.checked ? now.filter((value) => value !== index) : [...now, index]); if (event.target.checked) setReviewChoice(false) }} />{filled(story.title)}{storySprints[index]?.sprintFrom && <small className={storySprints[index].path ? 'muted nf-story-sprint' : 'warning-text nf-story-sprint'}>{storySprints[index].path ? `${dpMilestoneOf(storySprints[index].sprintFrom)} → ${storySprints[index].sprint}` : storySprints[index].note}</small>}</label>)}
    <label className="checkbox-label"><input type="checkbox" checked={reviewStory} onChange={(event) => chooseReview(event.target.checked)} />{reviewStoryTitle(title.trim() || '{feature}')} <small className="muted">(built-in, in the Sprint)</small></label>
  </fieldset> : null
  // BKL-49: collapsed until opened; the summary names the story once a title is typed.
  const ownStoryFold = <details className="nf-more nf-own-story-fold"><summary>Your own User Story {ownStory.title.trim() ? <small className="muted"> · {ownStory.title.trim()}</small> : null}</summary>
    <fieldset className="milestone-choices nf-own-story" disabled={creating} aria-label="Your own User Story">
      <StoryTemplatePick shared={epicFile} mine={myTemplates.templates} epicId={epicId} featureTitle={title} onPick={(story) => setOwnStory((current) => ({ ...current, ...story }))} />
      <label>User Story title<input value={ownStory.title} maxLength={255} placeholder="Leave empty for none" onChange={(event) => setOwnStory((current) => ({ ...current, title: event.target.value }))} /></label>
      <label>User Story description<textarea value={ownStory.description} rows={2} placeholder="What needs to be done, and why" onChange={(event) => setOwnStory((current) => ({ ...current, description: event.target.value }))} /></label>
      <label>Comment <small className="muted">(added to its Discussion)</small><textarea value={ownStory.comment} rows={2} onChange={(event) => setOwnStory((current) => ({ ...current, comment: event.target.value }))} /></label>
      <small className="muted">Created under {resumeFeature ? 'the' : 'the new'} Feature in the Sprint chosen, assigned like the Feature.</small>
    </fieldset></details>
  const assignedTo = <>{canChoose ? <PersonPicker label="Assigned to" value={assigneeName} people={people.filter((person) => person.email !== me).map((person) => person.name)} onChange={setAssigneeName} meLabel={me ? `Me (${me})` : 'Choose a person…'} /> : <span className="nf-value" title={me}>{me || 'Read your work email from your token (My settings)'}</span>}{dp && assigneeChoice === null && <small className={dp.email && (dp.email === me || (canChoose && dpQeName)) ? 'muted' : 'warning-text'}>{dp.email && dp.email !== me && !canChoose ? `The QE page names ${dp.qe}; you can assign only to yourself` : dp.email && dp.email !== me && !dpQeName ? `QE ${dp.qe} is not on the loaded board: assigned to you unless you choose` : dp.qeNote}</small>}</>

  // Complete Feature children keeps its own form: everything at once (BKL-63).
  if (resumeFeature) return <Modal title="Complete Feature children" eyebrow="AZURE DEVOPS WRITE" onClose={closeEditor}><form onSubmit={(event) => void create(event)} className="nf-form">
      <RequiredLegend />
      <input className="nf-title" aria-label="Feature title" value={title} disabled />
      <div className="nf-strip">
        <label>Assigned to{assignedTo}</label>
        <label>State<span className="nf-value">{resumeFeature.state}</span></label>
        <label>Area<span className="nf-value" title={resumeFeature.areaPath}>{resumeFeature.areaPath.split('\\').pop()}</span></label>
        <label><span className="field-label">Iteration (PI → Sprint)<RequiredMark /></span>{sprintSelect('PI / Sprint schedule')}
          <button type="button" className="text-button" onClick={() => void loadIterations()} disabled={creating || iterationLoading || !(pat || savedPat)} title="Reload the current and future PI / Sprint schedule">↻ Reload</button>{sprintNote && <small>{sprintNote}</small>}</label>
      </div>
      {patLine ? <label><span className="field-label">PAT — Work Items: Read &amp; Write<RequiredMark /></span><input type="password" required autoComplete="off" value={pat} onChange={(event) => { setPat(event.target.value); setIterationChoices([]); setIterationPath(''); setSprintPath('') }} disabled={creating} /><small>Saved in this browser only. Enter it, then ↻ Reload the schedule.</small></label>
        : <p className="muted nf-pat-saved">Using your saved Azure DevOps token. <button type="button" className="text-button" disabled={creating} onClick={() => setPatLine(true)}>Use another token</button></p>}
      <p className="muted">Adds the missing children of #{resumeFeature.id} without recreating the Feature. Tick the User Stories to add — none is ticked — or add one of your own. Existing children with the same title are reused.</p>
      <section className="nf-children" aria-label="Child work items"><p className="nf-children-head"><strong>Child work items</strong> · {childCount} will be created or checked{baseSetup && epicSetup ? ` · ${setupSource === 'personal' ? 'your' : 'shared'} setup of Epic #${epicSetup.epicId}${classSet ? ` · ${classValue}` : ''}` : ''}</p>
        {epicSetup && bothSetups && <p className="muted setup-source"><button type="button" className="text-button" disabled={creating} onClick={switchSetup}>{preferShared ? 'Use my own setup instead' : 'Use the shared setup instead'}</button></p>}
        {stories}
        {ownStoryFold}
        <p className="info-line"><Info label="Paths and assignment">Feature → {resumeFeature.iterationPath}. Optional User Stories → {sprintPath || 'the Sprint chosen'}. The Time Writing story and Task go to the current PI + Sprint (the project root when none is found), in the Feature’s Area Path (an existing month Task of the person is reused). Every new item is assigned to {assignee || 'the person chosen'}. {month ? `Time Writing month: ${monthLabel}.` : 'The current month is the UTC month.'}</Info></p>
      </section>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" onClick={closeEditor} disabled={creating}>Cancel</button>
        <button className="primary" disabled={creating || iterationLoading || !sprintPath}>{creating ? 'Creating and verifying…' : 'Complete missing children'}</button></div>
    </form></Modal>

  const featureName = title.trim() || '…'
  const lockedMonths = rows.filter((row) => adhocAfterLock(row.month)).map((row) => row.month)
  const plannedTotal = rows.reduce((sum, row) => sum + (Number(row.plan) || 0), 0), doneTotal = rows.reduce((sum, row) => sum + (Number(row.done) || 0), 0)
  // BKL-63: Enter in a field never creates the Feature — only Create Feature does (Enter in the PAT field loads the Sprints).
  const noEnter = (event: React.KeyboardEvent<HTMLFormElement>) => { if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault() }
  return <Modal title="New Feature" eyebrow="AZURE DEVOPS WRITE" onClose={closeEditor}><form onSubmit={(event) => void create(event)} className="nf-form" noValidate onKeyDown={noEnter}>
      <RequiredLegend />
      <section className="nf-section">
        {parent && <h3>Feature</h3>}
        {!parent && <p className="muted nf-hint">Start with the Parent Epic: it decides the title fields, the Acceptance Criteria and the User Stories offered.</p>}
        <label><span className="field-label">Parent Epic<RequiredMark /></span><SearchSelect required label="Parent Epic" listLabel="Epics" disabled={creating} value={parent?.key ?? ''} options={epicOptions.map((epic) => ({ value: epic.key, label: `#${epic.id} ${epic.title}` }))} placeholder="Choose the parent Epic…" empty="No Epic matches" onChange={(key) => chooseEpic(epicOptions.find((item) => item.key === key) ?? null)} />{dp && parentChoice === undefined && (dp.epic ? <small className="muted">The Digital Platform bulk creation Epic, as Create Features uses it.</small> : <small className="warning-text">{dp.epicNote}</small>)}</label>
        {parent && <>
          {dp?.warning && <Notice tone="warning">{dp.warning}</Notice>}
          {fieldsElsewhere && <p className="muted">The {setupSource === 'personal' ? 'shared' : 'your own'} setup of this Epic has title fields ({otherSetup!.titleFields!.map((field) => field.label).join(', ')}); this form uses {setupSource === 'personal' ? 'your own' : 'the shared'} setup. <button type="button" className="text-button" disabled={creating} onClick={switchSetup}>{setupSource === 'personal' ? 'Use the shared setup' : 'Use my own setup'}</button></p>}
          {titleFields.length > 0 && <div className="nf-fields">{titleFields.map((field, index) => {
            const spec = epicEntry?.fields[index], list = spec?.type === 'list' ? listOf(epicFile, spec.list) : undefined
            // EPS-06: a Text field with an on-prem field offers the values found in the fetched on-prem data.
            const source = spec ? (spec.type === 'text' ? spec.source : undefined) : field.source || undefined
            const fromOnPrem = !list && source ? onPremValues(onPremSources, source) : []
            const options = list ? list.values : fromOnPrem
            // BKL-64: a field changed keeps the title following the fields only while it was not changed by hand.
            const set = (value: string) => setTypedFields((current) => ({ ...current, [fieldKey(field.label)]: value }))
            const required = spec?.ifEmpty === 'block'
            const hint = spec ? required ? 'Required' : spec.ifEmpty === 'warn' ? 'Warns if empty' : 'Optional' : field.source ? `On-prem: ${field.source}` : 'Optional'
            return <label key={field.label}><span className="field-label">{field.label}{required && <RequiredMark />}</span>
              {options.length ? <select value={fieldValues[index]} disabled={creating} required={required} title={source && !list ? `Values of ${source} in the fetched on-prem data` : undefined} onChange={(event) => set(event.target.value)}><option value="">{hint}…</option>{[...options, ...(fieldValues[index] && !options.includes(fieldValues[index]) ? [fieldValues[index]] : [])].map((value) => <option key={value} value={value}>{value}</option>)}</select>
                : <input type={spec?.type === 'date' ? 'date' : spec?.type === 'number' ? 'number' : 'text'} value={fieldValues[index]} maxLength={255} disabled={creating} required={required} onChange={(event) => set(event.target.value)} placeholder={source && !list ? `${hint} — no values of ${source} fetched yet` : hint} />}
            </label>
          })}</div>}
          <label><span className="field-label">Feature title<RequiredMark /></span><input aria-label="Feature title" name="title" required maxLength={255} value={title} onChange={(event) => setTitle(event.target.value)} disabled={creating} placeholder={titleFields.length ? titleFields.map((field) => field.label).join(' | ') : 'Program | Service | Release'} autoFocus={Boolean(parent) && !titleFields.length} />
            <small className="muted nf-title-note">{fieldsMakeTitle ? `Built from the fields above${titleTyped ? ' — changed by hand; it no longer follows them' : ''}.` : !titleFields.length ? 'This Epic has no title fields set up: type the title.' : ''}{fromFields?.lines.length ? ` Into the Description: ${epicEntry!.fields.filter((field) => field.into !== 'title').map((field) => field.label).join(', ')}.` : ''}</small></label>
          {fromFields && fromFields.warned.length > 0 && <Notice tone="warning">Empty: {fromFields.warned.join(', ')} — the Feature is created, and the Epic setup asks for {fromFields.warned.length === 1 ? 'it' : 'them'}.</Notice>}
          {offListFields.length > 0 && <Notice tone="warning">Not in its list: {offListFields.join(', ')}.</Notice>}
          <div className="nf-pair">
            <label>Assigned to{assignedTo}</label>
            <label>Priority<select aria-label="Priority" value={priority} disabled={creating} onChange={(event) => setPriority(Number(event.target.value))} title="The Feature's Priority in Azure DevOps (1 highest – 4 lowest)">{storyPriorities.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          </div>
          <div className="nf-sprint">
            <div className="nf-sprint-head"><span className="field-label" id="nf-sprint-label">PI → Sprint<RequiredMark /></span>{!patLine && <button type="button" className="text-button nf-other-pat" disabled={creating} onClick={useAnotherPat}>Use another PAT</button>}</div>
            {patLine ? <div className="nf-pat" role="group" aria-labelledby="nf-sprint-label">
              <p>{patReason ? `The Sprints could not be read with the saved PAT (${patReason.replace(/\.$/, '')}). ` : ''}Enter your PAT (Work Items: Read &amp; Write) to load the Sprints. It is saved in this browser only.</p>
              <div className="nf-pat-row"><input type="password" aria-label="PAT" autoComplete="off" value={pat} disabled={creating || iterationLoading} onChange={(event) => setPat(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && pat.trim()) void loadIterations(pat) }} />
                <button type="button" className="ghost" disabled={creating || iterationLoading || !pat.trim()} onClick={() => void loadIterations(pat)}>{iterationLoading ? 'Loading the Sprints…' : 'Load Sprints'}</button></div>
            </div> : sprintSelect('PI → Sprint')}
            {!patLine && iterationLoading && <small className="muted" role="status">Loading the Sprints…</small>}
            {!patLine && sprintNote && <small>{sprintNote}</small>}
          </div>
          <div className="nf-pair">
            <label>Start date<input name="startDate" type="date" aria-label="Start date" value={startDate} disabled={creating} onChange={(event) => setStartDate(event.target.value)} title={dp ? `From the ${dp.startLabel} of the release; you can change it.` : 'Empty: the Time Writing months start in the month of the form (not before the current month).'} />{dp && !startDate && dp.startNote && <small className="warning-text">{dp.startNote}</small>}</label>
            <label>Target date<input name="targetDate" type="date" aria-label="Target date" value={targetDate} min={startDate || undefined} disabled={creating} onChange={(event) => setTargetDate(event.target.value)} title={dp ? `From the ${dp.targetLabel} of the release; you can change it.` : 'The Time Writing section lists every month up to this one.'} />{dp && !targetDate && dp.targetNote && <small className="warning-text">{dp.targetNote}</small>}</label>
          </div>
          {monthsError && <p className="error-text nf-months-error" role="alert">{monthsError}</p>}
          <p className="muted nf-created-as">Created as New, in the Area of the Parent Epic.</p>
        </>}
      </section>
      {parent && <>
        <section className="nf-section">
          <h3>Acceptance Criteria (Feature DoD)</h3>
          <label><span className="field-label">Acceptance Criteria (Feature DoD)<RequiredMark /></span><textarea required maxLength={100000} rows={6} value={dod} onChange={(event) => setDodText(event.target.value)} disabled={creating} placeholder={`What has to be true for “${title.trim() || 'this Feature'}” to be done`} /><small>{dodText == null && epicSetup?.featureDoD.trim() ? `From the ${setupSource === 'personal' ? 'your own' : 'shared'} setup of Epic #${epicSetup.epicId}${classSet ? ` for ${classValue}` : ''}. ` : dodText == null ? 'This Epic has no Acceptance Criteria (Feature DoD) set up: type it. ' : ''}Saved at the top of the Description as “Feature DoD: …”.</small></label>
          {/* BKL-53: the one acceptance field of a new Feature is the DoD above; the fold holds the optional Description only. */}
          <details className="nf-more"><summary>Description</summary>
            <label>Description<textarea name="description" maxLength={100000} value={description} onChange={(event) => setDescription(event.target.value)} disabled={creating} /></label>
          </details>
        </section>
        <section className="nf-section">
          {/* BKL-67: one ⓘ beside the heading replaces the former always-created sentence and the Paths and assignment chip. */}
          <h3>User Stories <Info iconOnly label="About the User Stories">The Feature always gets the Time Writing User Story “{featureName} - Time Writing” in the current PI + Sprint (the project root when none is found), with the month Tasks of the Time Writing section under it, in the Feature’s Area Path. The User Stories ticked here go to {sprintPath ? sprintPath.split('\\').slice(-2).join(' → ') : 'the Sprint chosen'}{dp ? ' (or the Sprint of their milestone date)' : ''}, in the Area Path of the Parent Epic, as does the Feature. Every new item is assigned to {assignee || 'the person chosen'}.</Info></h3>
          {epicSetup && bothSetups && <p className="muted setup-source">{setupSource === 'personal' ? 'Your own' : 'The shared'} setup of Epic #{epicSetup.epicId}. <button type="button" className="text-button" disabled={creating} onClick={switchSetup}>{preferShared ? 'Use my own setup instead' : 'Use the shared setup instead'}</button></p>}
          {stories}
          <label className="checkbox-label nf-story-hours"><input type="checkbox" checked={perStory} disabled={creating || Boolean(perStoryBlock)} onChange={(event) => setPerStory(event.target.checked)} />Track hours per User Story <small className="muted">(month Time Writing Tasks under each User Story; changed later in Admin → Feature setup → Hours per User Story)</small></label>
          {perStoryBlock && <small className="muted">{perStoryBlock}</small>}
          {ownStoryFold}
        </section>
        <section className="nf-section">
          <h3>Time Writing</h3>
          <p className="muted nf-hint">A month gets the Task “{'{Month}'} | {featureName}” only when it has hours.{defaultEstimate != null ? ` The Epic’s default (${defaultEstimate} h) is filled in${dp ? ' for the first month' : ''}; clear a month for no Task.` : ''} Completed Work cannot be entered for a future month.{monthsNote ? ` Months ${monthsNote}.` : ''}</p>
          <div className="nf-hours-scroll"><table className="nf-month-hours"><thead><tr><th scope="col">Month</th><th scope="col" className="num">Original Estimate (h)</th><th scope="col" className="num">Completed Work (h)</th><th scope="col">Task</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.month}><th scope="row">{row.month}{adhocAfterLock(row.month) && <small className="muted" title={`Planning for ${row.month} is locked: a new Task is tagged ad-hoc.`}> · ad-hoc</small>}</th>
              <td className="num"><input type="number" aria-label={`Original Estimate (h) ${row.month}`} min="0" max="1000000" step="0.25" value={row.plan} onChange={(event) => setHours(row.month, { plan: event.target.value })} disabled={creating} placeholder="No hours" /></td>
              <td className="num"><input type="number" aria-label={`Completed Work (h) ${row.month}`} min="0" max="1000000" step="0.25" value={row.done} onChange={(event) => setHours(row.month, { done: event.target.value })} disabled={creating || row.future} placeholder={row.future ? '—' : 'No hours'} /></td>
              <td className={row.task ? 'nf-task' : 'nf-task muted'}>{row.task ? 'Created' : 'No Task'}</td></tr>)}</tbody>
            <tfoot><tr><th scope="row">Total</th><td className="num">{plannedTotal}</td><td className="num">{doneTotal}</td><td>{taskCount} {taskCount === 1 ? 'Task' : 'Tasks'}</td></tr></tfoot>
          </table></div>
          {lockedMonths.length > 0 && <p className="muted adhoc-note">Planning for {lockedMonths.join(', ')} is locked: a new Task {lockedMonths.length === 1 ? 'of that month' : 'of those months'} is tagged <code>ad-hoc</code> and gets its Original Estimate when it is created.</p>}
          <p className="muted nf-hint">The Time Writing User Story “{featureName} - Time Writing” is always created, so month Tasks can be added later.</p>
        </section>
      </>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions">{missingText && <p className="nf-missing" role="status">{missingText}</p>}<button type="button" className="ghost" onClick={closeEditor} disabled={creating}>Cancel</button>
        <button className="primary" disabled={creating || iterationLoading || Boolean(missingText)}>{creating ? 'Creating and verifying…' : 'Create Feature'}</button></div>
    </form></Modal>
}
