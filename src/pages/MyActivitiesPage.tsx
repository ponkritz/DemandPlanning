import { usePageCommand } from '../pageCommands'
import { Suspense, lazy, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { isRunning, runInBackground, subscribeJobs } from '../backgroundJobs'
import { HierarchyCreationError, addTask, addUserStory, betweenSuffix, todaysIterationPairs, ensureAbsenceStoryMonthTask, ensureMonthTask, ensureStoryMonthTask, futureIterationPairs, readAzureIterations, updateAzureTimeWritingEffort, type AzureIteration } from '../azureDevOps'
import { azureInsights, isTimeWritingStory, timeWritingMonth } from '../azureInsights'
import { capacityContext, capacityGap, capacityModel } from '../capacity'
import type { CountedDay } from '../holidayCalendar'
import { holidayEditBlock, holidayEffort, holidayHoursOf, holidaysFor, type HolidayEntry } from '../regionalHolidays'
import { closeChosen, closeTree, monthKeyNow, type CloseRow, type closeSelection } from '../closeList'
import { CloseItemsDialog } from '../components/CloseItemsDialog'
import { activateAfterHours } from '../closeChain'
import { featuresWorkingOn } from '../monthTaskStates'
type CloseSelection = ReturnType<typeof closeSelection>
import { FeatureEditor } from '../components/FeatureEditor'
import { SearchSelect } from '../components/SearchSelect'
import { EmptyState, Metric, Metrics, Modal, Notice, Page, RequiredLegend, RequiredMark, WriteBlocked } from '../components/ui'
import { DataTable, type DataColumn } from '../components/DataTable'
import { useWriteBlock } from '../useCan'
import { absenceRuleText, capacityParts, capacityText, personMonths, totals } from '../dashboard'
import type { AzureWorkItem } from '../domain'
import { rulesOf } from '../bucketRules'
import { setupHours, type FeatureSetups } from '../featureSetup'
import { formatDate, formatHours, monthName } from '../format'
import { endOfUtcDay, utcToday } from '../businessTime'
import { absenceLast, inLeaveBlock, absenceRowLabel, absenceStoryType, assignablePeople, byFeatureNumber, isMine, ownsTask, isPending, leaveTaskCandidates, myNames, monthTaskCandidates, monthTaskLinks, sharedTimeAbove, addActivityChoices, type MonthTaskCandidate } from '../myWork'
import { actualsLockDate, actualsLocked as isActualsLocked, planLockDate, planningLocked as isPlanningLocked } from '../planningLock'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { Access } from '../useAccess'
import type { GitStorage } from '../useGitStorage'
import type { CalendarKind } from '../components/CalendarDialog'
import type { MyWork } from '../useMyWork'
import { useNow } from '../useNow'
import type { PageProps } from './types'
import { usePageSettingsGear, useSettingGear } from '../usePageSettingsGear'
import { useTimeWritingTitleCheck } from '../useTimeWritingTitleCheck'
import { fetchAfterSave } from '../connectionSpeed'
import { beginRowSave, draftsAfterSave, endRowSave, hoursProblem, hoursText, isChanged, rowSaveFor, rowSaveSnapshot, subscribeRowSave, tickedAfterSave, type HoursDraft } from '../timeWritingSave'
import { setLeaveGuard } from '../leaveGuard'
import { adhocFigures, adhocHoursOf, adhocShareHint, adhocHoursText } from '../adhocFigures'

// Time Writing (ACT-02…ACT-07): one page for a person's month — this month's activities with their planned and actual
// hours (the ones still to add ticked, like copying last month's), a new activity under a stream and Feature, and the
// month's progress with the deadline. Every write uses the existing month-task rules (no duplicates, the lock days, the
// person's own stories) and goes to Azure DevOps only.

type Hours = HoursDraft
type Row = {
  key: string
  title: string
  stream: string
  kind: 'work' | 'leave' | 'training'
  // ACT-30: what the leave or training is (PTO, Sick Leave, Unplanned Leave, Training) and the story's own title when it says more.
  absence?: { label: string; detail?: string }
  task?: AzureWorkItem
  candidate?: MonthTaskCandidate
  // The item the row's ID links to in Azure DevOps (its Feature, or a leave / training story).
  link?: AzureWorkItem
  // ACT-29: the Task's parent User Story (the Feature shown is the one above it).
  story?: AzureWorkItem
  // ACT-31: a month Task of a Feature mapped as holidays (shared time, CAP-11): its scope ("US", or everyone). Its hours
  // are everyone's in scope, changed only with Edit hours… (CAP-76).
  holiday?: string
  // ACT-37: the holiday as listed for the person (CAP-73), so the row offers Edit hours… in the block; shared — a holiday
  // of the month for everyone in the person's scope whose month Task is not theirs (shown, never saved or closed here).
  holidayEntry?: HolidayEntry
  shared?: boolean
}
// ACT-18: a closed month Task is read-only here.
// ＋ Add on a Task that appeared meanwhile: no hours of it were seen, so hours someone entered are not overwritten.
const unseenHours = {}
const closedTask = (row: { task?: AzureWorkItem }) => Boolean(row.task && !isPending(row.task))
const adhocTask = (task: AzureWorkItem) => task.tags.split(';').some((tag) => tag.trim().toLowerCase() === 'ad-hoc')

// scope: the month and person shown, as the app names them (ACT-48). The app mounts the page anew for each scope, so
// nothing typed carries over, and a running save holds its rows only in the scope it was started for.
// CAP-153: loaded when one of the two calendars is opened.
const CalendarDialog = lazy(() => import('../components/CalendarDialog').then((module) => ({ default: module.CalendarDialog })))

export function MyActivitiesPage({ azure, store, my, month, scope, assign, featureSetup, settingsWait = '', setupNote = '', viewingAs = '', git, access, onOpen }: { git: GitStorage; access: Access; settingsWait?: string; setupNote?: string; viewingAs?: string; azure: AzureWorkspace; store: PageProps['store']; my: MyWork; month: string; scope: string; assign?: { me: string; canChoose: boolean }; featureSetup?: FeatureSetups | null; onOpen: (page: 'mywork' | 'bulk') => void }) {
  // SET-32: ⚙ Settings for this page (page actions, last), for the people who may change one of its settings.
  const settingsGear = usePageSettingsGear()
  // SET-46: the item ⚙ of a tile / panel whose figure a shared setting drives (null without the right, SET-53).
  const gear = useSettingGear()
  const now = useNow(60000)
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  // ACT-31, ACT-33: the Leave rows to add, folded under the divider row in Your activities.
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [hours, setHours] = useState<Record<string, Hours>>({})
  const [stream, setStream] = useState('')
  const [featureId, setFeatureId] = useState('')
  const [newHours, setNewHours] = useState<Hours>({})
  // Add a new activity adds a Time Writing task, or a User Story (title, description, an optional first comment).
  const [addKind, setAddKind] = useState<'task' | 'story' | 'work' | 'feature'>('task')
  // ACT-17: a work Task (not Time Writing) under one of the Feature's User Stories.
  const [storyId, setStoryId] = useState('')
  // A new Feature (ACT-12, BKL-26): the same New Feature form as everywhere, for the month and person shown.
  const [featureOpen, setFeatureOpen] = useState(false)
  const [story, setStory] = useState({ title: '', description: '', comment: '' })
  // BKL-27: the story's Sprint — the current one preselected, changeable to another current or future one.
  const [iterations, setIterations] = useState<AzureIteration[] | null>(null)
  const [sprint, setSprint] = useState('')
  const storyPairs = iterations ? [...todaysIterationPairs(iterations), ...futureIterationPairs(iterations)] : [] // NAV-59: between Sprints, the last ended Sprint first
  const [sprintError, setSprintError] = useState('')
  useEffect(() => {
    if ((addKind !== 'story' && addKind !== 'work') || iterations || !azure.config || !azure.pat.trim() || azure.isSample) return
    let live = true
    readAzureIterations(azure.config, azure.pat).then((list) => { if (!live) return; setIterations(list); const current = todaysIterationPairs(list); if (current.length === 1) setSprint(current[0].sprint.path) }, (failure) => { if (live) { setIterations([]); setSprintError(failure instanceof Error ? failure.message : 'the Sprints could not be read') } })
    return () => { live = false }
  }, [addKind, iterations, azure.config, azure.pat, azure.isSample])
  // Suggestions by the Feature's state (ACT-09): Active, New or both.
  const [suggestState, setSuggestState] = useState<'both' | 'active' | 'new'>('both')
  // ACT-18: Close mode — tick Features in the list and close them with one confirmation (no space taken until ticked).
  // ACT-18 / BKL-42: tick Features (Close Features) or this month's Tasks (Close Tasks) in the list to close them.
  const [closeMode, setCloseMode] = useState<false | 'features' | 'tasks'>(false)
  const [closing, setClosing] = useState<Record<string, boolean>>({})
  // ACT-20: Add a new activity is a pop-up opened from the top of the page, next to "Activities of".
  const [addOpen, setAddOpen] = useState(false)
  const [calendar, setCalendar] = useState<CalendarKind | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null)
  // CAP-76: the holiday whose hours are being changed, and the hours typed.
  const [holidayEdit, setHolidayEdit] = useState<{ entry: HolidayEntry; text: string } | null>(null)
  const saving = useSyncExternalStore(subscribeJobs, () => isRunning('activities:save'))
  // ACT-41: only the rows the running save writes are read-only (kept outside the page: the job outlives it).
  // ACT-48: … and only in the month and for the person the save was started for.
  const rowSave = rowSaveFor(useSyncExternalStore(subscribeRowSave, rowSaveSnapshot), scope)
  // ACT-44: one save at a time — why Save and the other actions that start a save are disabled meanwhile.
  const savingWhy = saving ? 'A save is running: what you change now is kept and saved with the next Save.' : ''
  const label = monthName(month)
  const locks = capacityContext(store.state)
  const absenceEpicId = locks.absenceEpicId, rules = rulesOf(locks)
  const planLocked = isPlanningLocked(locks, month, now), actualLocked = isActualsLocked(locks, month, now)
  // ACT-14: the person whose activities are shown — me, or someone chosen at the top right. Work added for someone
  // else is assigned to them, and only by people allowed to create work for others (as in Bulk actions).
  const self = !viewingAs && (!my.chosenName || Boolean(my.me.email) || !(assign?.me || azure.creatorEmail).trim())
  const otherEmail = self ? '' : assignablePeople(azure.items).find((person) => person.name === my.me.name)?.email ?? ''
  const assignee = (self ? assign?.me || azure.creatorEmail : assign?.canChoose ? otherEmail : '').trim().toLowerCase()
  const blocked = viewingAs ? `Read only while viewing as ${viewingAs}: nothing is saved. Exit View as to save.` : azure.isSample ? 'Synthetic sample data is loaded: nothing is saved to Azure DevOps.' : settingsWait ? settingsWait : !azure.config || !azure.pat.trim() ? 'Connect the Time Writing connection (with its PAT) to save to Azure DevOps.' : !self && !assign?.canChoose ? `You are viewing ${my.me.name}'s activities: saving for another person needs the right to create work for others.` : !self && !assignee ? `No work email is known for ${my.me.name}, so nothing can be assigned to them.` : !assignee ? 'Read your work email from your token (My settings) so new tasks are assigned to you.' : ''

  // The parent chain of an item, nearest first.
  const byId = new Map(azure.items.map((item) => [item.id, item]))
  const chainOf = (item: AzureWorkItem) => { const chain: AzureWorkItem[] = []; for (let next = item.parentId == null ? undefined : byId.get(item.parentId); next && chain.length < 6; next = next.parentId == null ? undefined : byId.get(next.parentId)) chain.push(next); return chain }
  const featureOf = (item: AzureWorkItem) => item.workItemType === 'Feature' ? item : chainOf(item).find((entry) => entry.workItemType === 'Feature')
  const epicOf = (item: AzureWorkItem) => item.workItemType === 'Epic' ? item : chainOf(item).find((entry) => entry.workItemType === 'Epic')
  const kindOf = (item: AzureWorkItem): Row['kind'] => epicOf(item)?.id !== absenceEpicId ? 'work' : [item, ...chainOf(item)].some((entry) => entry.workItemType === 'User Story' && absenceStoryType(entry, rules) === 'Training') || absenceStoryType(item, rules) === 'Training' ? 'training' : 'leave'

  // This month's tasks of mine, then the Features still without one (work ticked, leave and training not).
  const mine = my.known ? azure.items.filter((item) => item.workItemType === 'Task' && item.state.trim().toLowerCase() !== 'removed' && ownsTask(item, featureOf(item), my.me) && timeWritingMonth(item.title) === month) : []
  // ACT-21: every list on the page in order of Feature number.
  const byFeature = byFeatureNumber<Row>(azure.items)
  // ACT-29: the Feature comes from the Task's parent chain through its User Story (shown in its own column).
  // ACT-31 (KB-242): a month Task of mine under a Feature mapped as holidays is a public holiday of everyone in its scope
  // (CAP-11, counted once for each of them), not my leave: its pill says Public holiday and its hours are read-only here.
  const holidayOf = (task: AzureWorkItem) => { const rule = sharedTimeAbove(task, chainOf(task), locks); return rule?.kind === 'holiday' ? rule.scope : undefined }
  const existing: Row[] = mine.map((task): Row => {
    const { feature, story } = monthTaskLinks(azure.items, task), holiday = holidayOf(task), kind = holiday ? 'leave' : kindOf(task)
    const absence = holiday ? { label: 'Public holiday', detail: `For ${holiday === 'everyone' ? 'everyone' : `everyone in ${holiday}`}: not one of your holidays (another region), so its hours are not changed here` } : kind === 'work' ? undefined : absenceRowLabel(story, task, kind === 'training', rules)
    return { key: `task:${task.id}`, title: feature?.title ?? task.title, stream: epicOf(task)?.title ?? 'No stream', kind, task, link: feature ?? task, ...(story ? { story } : {}), ...(absence ? { absence } : {}), ...(holiday ? { holiday } : {}) }
  }).sort(byFeature)
  const work = my.known ? monthTaskCandidates(azure.items, my.me, label, absenceEpicId, locks) : []
  const leave = my.known ? leaveTaskCandidates(azure.items, my.me, label, absenceEpicId, locks) : []
  const toAdd: Row[] = [...work, ...leave].filter((row) => row.status === 'needs-task' || row.status === 'needs-story').map((row): Row => ({
    key: row.story ? `story:${row.story.id}` : row.kind ? `feature:${row.feature.id}:${row.kind}` : `feature:${row.feature.id}`,
    title: row.leave ? row.story?.title ?? row.storyTitle : row.feature.title,
    link: row.story ?? row.feature,
    stream: epicOf(row.feature)?.title ?? 'No stream',
    kind: !row.leave ? 'work' : row.kind === 'Training' ? 'training' : 'leave',
    ...(row.leave ? { absence: { label: row.kind ?? 'Leave' } } : {}),
    candidate: row,
  })).sort(byFeature)
  const conflicts = work.filter((row) => row.status === 'conflict')
  // Nothing is chosen for the person (ACT-03): Features without a task are only suggested; Add puts one in the list.
  const isTicked = (row: Row) => ticked[row.key] ?? false
  // BKL-28: the Epic setup's default planned hours are shown in the row of a Task to add, as Save writes them.
  const defaultHours = (feature: AzureWorkItem | undefined) => feature ? hoursText(setupHours(featureSetup, epicOf(feature)?.id, absenceEpicId)) : ''
  const valueOf = (row: Row, field: keyof Hours) => hours[row.key]?.[field] ?? (row.task ? hoursText(field === 'planned' ? row.task.originalEstimate : row.task.completedWork) : field === 'planned' && row.candidate && !row.candidate.leave ? defaultHours(row.candidate.feature) : '')
  const setValue = (row: Row, field: keyof Hours, text: string) => setHours((current) => ({ ...current, [row.key]: { ...current[row.key], [field]: text } }))
  // ACT-39: the unsaved rows — the one rule behind the Save count, the row colour and "Unsaved" in the row.
  const changedExisting = existing.filter((row) => isChanged(hours[row.key], row.task!))
  const chosenNew = toAdd.filter(isTicked)
  const pendingCount = changedExisting.length + chosenNew.length
  const pendingKeys = new Set([...changedExisting, ...chosenNew].map((row) => row.key))
  // CON-102: buttons that change Azure DevOps are disabled when the viewer lacks the permission; one line says why.
  // Save adds new Tasks (create) and writes hours; Close sets the State; the add form creates.
  const write = useWriteBlock()
  const saveWhy = (chosenNew.length ? write.why('azure.write') : '') || write.why('work.hours')
  // After the actuals lock a new month Task would change the figures of a closed month.
  const monthClosed = actualLocked ? `The actuals of ${label} are locked: no Time Writing Task can be added.` : ''
  const createWhy = write.why('azure.write'), closeWhy = write.why('work.state')
  usePageCommand('activity', my.known && !saving && !createWhy, () => setAddOpen(true))

  // Progress: a work or training activity counts as updated once it has actual hours; leave counts once it exists.
  const tracked = [...existing, ...toAdd.filter((row) => row.kind === 'work')]
  const updated = existing.filter((row) => (row.task!.completedWork ?? 0) > 0 || row.kind === 'leave').length
  const percent = tracked.length ? Math.round((updated / tracked.length) * 100) : 0
  const planDay = planLockDate(locks, month), actualsDay = actualsLockDate(locks, month)
  const deadline = planLocked ? actualsDay : planDay
  const daysLeft = Math.ceil((endOfUtcDay(deadline).getTime() - now.getTime()) / 86400000)
  // KPI cards (ACT-11): the figures of Monthly Time Writing for the person (their month Tasks), their capacity as on
  // My dashboard, and the monthly update.
  const kpiItems = my.known ? azure.items.filter((item) => item.workItemType !== 'Task' || ownsTask(item, featureOf(item), my.me)) : []
  // CAP-64: Planned and Actual leave out leave and holidays (taken off the capacity instead).
  const kpi = azureInsights(kpiItems, month, utcToday(), locks)
  // ACT-53: the ad-hoc part of the saved Planned and Actual hours of the KPI cards (leave and holidays left out, CAP-64)
  // and its share of them — the footer under Your activities. Rows not saved yet do not count.
  const adhocSaved = adhocHoursOf(kpi.monthlyTasks.filter((task) => !kpi.absenceTasks.includes(task)))
  const adhoc = adhocFigures({ planned: kpi.plan.value ?? 0, actual: kpi.actual.value ?? 0, adhocPlanned: adhocSaved.planned, adhocActual: adhocSaved.actual })
  // CAP-56: found by every name the person goes by (their work email's Assigned To names too); when they are not in
  // the month's capacity, the tile says why instead of 0h.
  const names = my.known ? myNames(azure.items, my.me) : []
  const ownRows = names.length ? personMonths(azure.items, [month], utcToday(), locks).filter((row) => names.includes(row.person)) : []
  const capacity = ownRows.length ? totals(ownRows).capacity : null
  // CAP-73: the holidays already counted for the person this month (everyone's and their region's), listed so nobody
  // adds them again as leave.
  const holidays = names.length ? holidaysFor(azure.items, month, locks, names) : null
  // CAP-76: the hours of a holiday of the person's own region can be changed here; everyone's (or another region's) need
  // the right to edit the holidays. Only for yourself, connected to Azure DevOps, before the month's actuals lock.
  const holidayBlocked = azure.isSample ? 'Synthetic sample data is loaded: nothing is saved to Azure DevOps.' : !azure.config || !azure.pat.trim() ? 'Connect the Time Writing connection (with its PAT) to save to Azure DevOps.' : !self ? `You are viewing ${my.me.name}'s activities: only your own holidays can be changed.` : write.why('work.hours')
  const holidayWhy = (entry: HolidayEntry) => holidayEditBlock(entry, { region: holidays?.region, canEditAll: write.can('capacity.time'), actualLocked, label, blocked: holidayBlocked })
  const holidayCheck = holidayEdit ? holidayHoursOf(holidayEdit.text) : null
  // ACT-37:
  // every holiday of the month listed for the person (CAP-73) is a row of the Leave and holidays block with Edit hours…
  // (CAP-76) — their own holiday Task's row, and a row for each holiday whose month Task is someone else's (one Task for
  // everyone in its scope). Those rows are shown only: their hours are read-only, never saved, closed or counted here.
  const holidayEntries = new Map((holidays?.holidays ?? []).map((entry) => [entry.id, entry]))
  const scopeText = (scope: string) => scope === 'everyone' ? 'everyone' : `everyone in ${scope}`
  const dayList = (days: CountedDay[]) => days.map((day) => `${formatDate(day.date)} ${day.name} (${formatHours(day.hours)} h)`).join(', ')
  const ownHolidayIds = new Set(existing.map((row) => row.task!.id))
  const sharedHolidays: Row[] = (holidays?.holidays ?? []).filter((entry) => !ownHolidayIds.has(entry.id)).flatMap((entry): Row[] => {
    const task = azure.items.find((item) => item.id === entry.id)
    if (!task) return []
    const { feature, story } = monthTaskLinks(azure.items, task)
    return [{ key: `holiday:${entry.id}`, title: feature?.title ?? entry.name, stream: epicOf(task)?.title ?? 'No stream', kind: 'leave', task, link: feature ?? task, ...(story ? { story } : {}), absence: { label: 'Public holiday', detail: `${entry.name} · for ${scopeText(entry.scope)}` }, holiday: String(entry.scope), holidayEntry: entry, shared: true }]
  })
  const withHoliday = (row: Row): Row => { const entry = row.holiday && row.task ? holidayEntries.get(row.task.id) : undefined; return entry ? { ...row, holidayEntry: entry, absence: { label: 'Public holiday', detail: `${entry.name} · for ${scopeText(entry.scope)}` } } : row.holiday && holidays?.days.concat(holidays.missed).some((day) => day.scope === row.holiday) ? { ...row, absence: { label: 'Public holiday', detail: 'Your hours come from the holiday calendar' } } : row }
  function saveHolidayHours() {
    if (!holidayEdit || !holidayCheck || holidayCheck.hours == null) return
    const entry = holidayEdit.entry, why = holidayWhy(entry)
    if (why) { setMessage({ tone: 'info', text: why }); return }
    const effort = holidayEffort(entry, holidayCheck.hours, { planLocked, later: month > monthKeyNow(now) })
    const config = azure.config!, pat = azure.pat, hoursText = formatHours(holidayCheck.hours)
    const started = runInBackground('activities:save', `Holiday “${entry.name}” to ${hoursText} h`, async (progress) => {
      progress(`Saving the hours of #${entry.id}…`)
      // SPD-09: only the holiday's Task is written; the Task read back is merged, nothing is fetched again.
      try { const updated = await updateAzureTimeWritingEffort(config, pat, entry.id, effort.plan, effort.actual, false, undefined, undefined, azure.items.find((item) => item.id === entry.id)); azure.applyWorkItems([updated], 'Update Azure effort', `Holiday hours of #${updated.id} set to ${hoursText} h.`) }
      catch (failure) { const text = `The hours of ${entry.name} (#${entry.id}) were not saved: ${failure instanceof Error ? failure.message : 'update failed'}`; setMessage({ tone: 'error', text }); progress('Refreshing your work…'); await azure.refresh(); return { text, failed: true } }
      const text = `${entry.name} (#${entry.id}) is now ${hoursText} h for ${entry.scope === 'everyone' ? 'everyone' : entry.scope} in ${label}${effort.plan == null ? ' (Completed Work; planning is locked)' : ''}.`
      setMessage({ tone: 'success', text })
      return { text, failed: false }
    })
    if (!started) setMessage({ tone: 'info', text: 'Your activities are already being saved (see the top bar).' })
    else setHolidayEdit(null)
  }
  const capacityWhy = names.length && !ownRows.length ? capacityGap(capacityModel(azure.items, month, locks), names) : undefined
  const unsaved = pendingCount + Object.keys(newHours).filter((key) => newHours[key as keyof Hours]?.trim()).length
  // ACT-45: the unsaved changes the app asks about before the page, the month or the person is left are the count of
  // the Unsaved changes tile — shown exactly when the tile is. ACT-50: a running save of this month and person still
  // has rows that count. Discard changes clears what is typed and ticked (also the Close ticks).
  const leaveCount = my.known && azure.items.length ? unsaved : 0
  const leaveSaving = saving && [...rowSave.marked].some((key) => pendingKeys.has(key))
  const discardTyped = useCallback(() => { setHours({}); setTicked({}); setNewHours({}); setClosing({}); setCloseMode(false) }, [])
  useEffect(() => { setLeaveGuard({ count: leaveCount, saving: leaveSaving, monthLabel: label, discard: discardTyped }) }, [leaveCount, leaveSaving, label, discardTyped])
  useEffect(() => () => setLeaveGuard(null), [])
  // ACT-49: closing or reloading with unsaved changes asks first, as a running job does (NAV-36) — in a browser with
  // the browser's own leave warning, in the desktop app with its Stay / Leave box (ACT-52, electron/main.cjs).
  useEffect(() => {
    if (!leaveCount) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [leaveCount])
  // A small share of capacity next to the planned and actual hours (ACT-11).
  const pctOf = (hours: number | null, whole: number | null) => whole && hours != null ? <span className="act-pct" title="Share of your capacity">{Math.round(hours / whole * 100)}%</span> : null

  // Add a new activity: a stream (Epic) and a pending Feature under it; mine first.
  // ACT-04, ACT-32: the Epics and the person's own Features offered for the kind chosen (addActivityChoices).
  const choices = addActivityChoices(azure.items, my.known ? my.me : {}, addKind, absenceEpicId, locks), epics = choices.epics
  // Features in state Active or New under an Active Epic; the chosen Epic narrows them, and picking a Feature first fills in its Epic (ACT-04).
  const epicIds = new Set(epics.map((epic) => epic.id))
  // Only the person's own Features (ACT-04): assigned to them, or holding a User Story or Task of theirs; typed text
  // narrows them by ID, title or Epic.
  const ownFeatureIds = new Set(my.known ? azure.items.flatMap((item) => isMine(item, my.me) ? [featureOf(item)?.id].filter((id): id is number => id != null) : []) : [])
  // BKL-54: their Time Writing titles follow the Feature names, also after a rename in Azure DevOps (silently).
  useTimeWritingTitleCheck(azure, ownFeatureIds, absenceEpicId)
  // An Epic chosen for another kind that this kind does not list (the absence Epic, ACT-32) counts as no Epic chosen.
  const streamId = epicIds.has(Number(stream)) ? stream : ''
  const features = streamId ? choices.features.filter((item) => epicOf(item)?.id === Number(streamId)) : choices.features
  const noEpicWhy = epics.length ? '' : 'No Active Epic is in the fetched data: a Feature goes under one.'
  const chosenFeature = features.find((item) => item.id === Number(featureId))
  const absenceFeature = chosenFeature != null && epicOf(chosenFeature)?.id === absenceEpicId
  // My month Task already under the chosen Feature: its hours are shown and what is entered replaces them.
  const existingTask = chosenFeature ? mine.find((task) => featureOf(task)?.id === chosenFeature.id) : undefined
  const newValue = (field: keyof Hours) => newHours[field] ?? (existingTask ? hoursText(field === 'planned' ? existingTask.originalEstimate : existingTask.completedWork) : field === 'planned' ? defaultHours(chosenFeature) : '')

  // MON-25: any change of a locked field is refused, also an emptied one (hoursProblem).
  const checkHours = (entries: (Hours & { adding?: boolean })[]) => hoursProblem(entries, { planLocked, actualLocked, label })
  const effortOf = (entry: Hours) => ({ plan: entry.planned?.trim() ? Number(entry.planned) : undefined, actual: entry.actual?.trim() ? Number(entry.actual) : undefined })

  function saveAll() {
    if (blocked) { setMessage({ tone: 'info', text: blocked }); return }
    if (chosenNew.length && monthClosed) { setMessage({ tone: 'error', text: monthClosed }); return }
    // MON-26: a row to add is a new Task — after the planning lock its Planned hours are taken (tagged ad-hoc).
    const problem = checkHours([...changedExisting.map((row) => ({ planned: hours[row.key]?.planned !== hoursText(row.task!.originalEstimate) ? hours[row.key]?.planned : undefined, actual: hours[row.key]?.actual !== hoursText(row.task!.completedWork) ? hours[row.key]?.actual : undefined })), ...chosenNew.map((row) => ({ planned: hours[row.key]?.planned?.trim() || undefined, actual: hours[row.key]?.actual?.trim() || undefined, adding: true }))])
    if (problem) { setMessage({ tone: 'error', text: problem }); return }
    const config = azure.config!, pat = azure.pat
    const edits = hours, chosen = chosenNew, changed = changedExisting
    const started = runInBackground('activities:save', `Save ${chosen.length + changed.length} activit${chosen.length + changed.length === 1 ? 'y' : 'ies'} for ${label}`, async (progress) => {
      // ACT-41: only the rows this save writes are read-only, and they keep their mark until it ends.
      const keys = [...chosen, ...changed].map((row) => row.key)
      beginRowSave(keys, keys, scope)
      try {
        const failed: string[] = [], notes: string[] = []
        // ACT-42, ACT-43: what happened to each row — a saved row loses its draft, a failed one keeps what was typed.
        const savedKeys: string[] = [], failedKeys: string[] = [], createdKeys: string[] = [], moved: Record<string, string> = {}
        let created = 0, saved = 0, others = 0, unconfirmed = 0
        for (const [index, row] of chosen.entries()) {
          progress(`Adding ${index + 1} of ${chosen.length}…`)
          let taskId: number | undefined, written = false
          try {
            const candidate = row.candidate!
            // BKL-28: the Epic setup's default hours on a new Task, unless planned hours are typed. MON-26: also after the
            // planning lock — the new Task is tagged ad-hoc and its hours go in the create request itself (one write).
            const effort = effortOf(edits[row.key] ?? {})
            const plan = effort.plan ?? (candidate.leave || edits[row.key]?.planned !== undefined ? undefined : setupHours(featureSetup, epicOf(candidate.feature)?.id, absenceEpicId))
            const result = candidate.story ? await ensureStoryMonthTask(config, pat, candidate.story.id, assignee, label, undefined, planLocked, plan, undefined, effort.actual)
              : candidate.leave && candidate.kind ? await ensureAbsenceStoryMonthTask(config, pat, candidate.feature.id, candidate.kind, candidate.storyTitle, (story) => absenceStoryType(story, rules), assignee, label, undefined, planLocked, undefined, { originalEstimate: effort.plan, completedWork: effort.actual })
              : await ensureMonthTask(config, pat, candidate.feature.id, assignee, label, undefined, planLocked, plan, undefined, effort.actual)
            // The Task exists from here on: it counts as added also when its hours are then not written.
            taskId = result.task.id; created += 1
            // BKL-60, NAV-59: said once when a new item went to the project root or, between Sprints, to the last ended Sprint.
            if (result.iterationNote && !notes.includes(result.iterationNote)) notes.push(result.iterationNote)
            if (effort.plan != null || effort.actual != null) {
              // A new Task was created with its hours; one that existed meanwhile takes them through the writer (locks checked).
              const updated = result.status === 'exists' ? await updateAzureTimeWritingEffort(config, pat, result.task.id, effort.plan, effort.actual, false, undefined, undefined, unseenHours) : result.task
              written = true
              // BKL-41: typed hours make the new Task and its Time Writing story Active (the Epic setup's default hours do not).
              const activation = await activateAfterHours(config, pat, [...azure.items, result.story], updated)
              notes.push(...activation.notes, ...activation.failed); unconfirmed += activation.failed.length
            }
            createdKeys.push(row.key); savedKeys.push(row.key)
          } catch (failure) {
            // ACT-43 (MON-26): before the planning lock the Task is created and its hours are written after it; when they
            // fail, the error carries the new Task.
            const made = taskId == null && failure instanceof HierarchyCreationError ? failure.createdItems.find((item) => item.workItemType === 'Task') : undefined
            if (made) { taskId = made.id; created += 1 }
            const reason = failure instanceof Error ? failure.message : 'failed'
            failed.push(taskId != null && !written ? `${row.title}: Task #${taskId} added, its hours not saved: ${reason}` : `${row.title}: ${reason}`)
            // ACT-43: no Task — the row stays ticked with its hours; the Task added but its hours not written — the
            // typed hours go to the row of the new Task.
            if (taskId == null) failedKeys.push(row.key)
            else { createdKeys.push(row.key); if (written) savedKeys.push(row.key); else moved[row.key] = `task:${taskId}` }
          }
        }
        for (const [index, row] of changed.entries()) {
          progress(`Saving hours ${index + 1} of ${changed.length}…`)
          const task = row.task!, edit = edits[row.key] ?? {}
          const plan = edit.planned != null && edit.planned !== hoursText(task.originalEstimate) ? Number(edit.planned) : undefined
          const actual = edit.actual != null && edit.actual !== hoursText(task.completedWork) ? Number(edit.actual) : undefined
          try { const result = await azure.saveTimeWritingEffort(task.id, plan, actual, planLocked && !adhocTask(task) && task.originalEstimate == null && actual != null); notes.push(...result.notes); others += result.others; unconfirmed += result.failed; saved += 1; savedKeys.push(row.key) }
          catch (failure) { failed.push(`#${task.id}: ${failure instanceof Error ? failure.message : 'failed'}`); failedKeys.push(row.key) }
        }
        // ACT-42, ACT-43: only what this save wrote is cleared — never a failed row, nor a row changed or ticked meanwhile.
        setHours((current) => draftsAfterSave(current, edits, { saved: savedKeys, failed: failedKeys, moved }))
        setTicked((current) => tickedAfterSave(current, createdKeys))
        // SPD-09: only hours of existing Tasks saved (each read back and merged): nothing is fetched again. SPD-10: the full
        // refresh when an activity was added, another item was set to Active or renamed with a save, or a write failed.
        if (fetchAfterSave({ created: chosen.length, others, failed: failed.length + unconfirmed })) { progress('Refreshing your work…'); await azure.refresh() }
        const text = `${created} activit${created === 1 ? 'y' : 'ies'} added, ${saved} updated for ${label}.${notes.map((note) => ` ${note}`).join('')}${failed.length ? ` ${failed.length} failed — ${failed.join(' · ')}` : ''}`
        const problems = failed.length + unconfirmed > 0
        setMessage({ tone: problems ? 'error' : 'success', text })
        return { text, failed: problems }
      } finally { endRowSave() }
    })
    if (!started) setMessage({ tone: 'info', text: 'Your activities are already being saved (see the top bar).' })
  }

  // ACT-17: the work Task's parent — the chosen Feature's open User Stories (not its Time Writing story), the person's first.
  const taskStories = chosenFeature ? azure.items.filter((item) => item.workItemType === 'User Story' && item.parentId === chosenFeature.id && !isTimeWritingStory(item) && !['closed', 'removed'].includes(item.state.trim().toLowerCase()))
    .sort((a, b) => Number(isMine(b, my.me)) - Number(isMine(a, my.me)) || a.title.localeCompare(b.title)) : []
  const chosenStory = taskStories.find((item) => String(item.id) === storyId)
  function saveWorkTask() {
    if (blocked) { setMessage({ tone: 'info', text: blocked }); return }
    if (!chosenStory) { setMessage({ tone: 'error', text: 'Choose the User Story the Task goes under.' }); return }
    const title = story.title.trim()
    if (!title || title.length > 255) { setMessage({ tone: 'error', text: 'Enter a Task title of 1–255 characters.' }); return }
    if (!sprint) { setMessage({ tone: 'error', text: 'Choose the Sprint for the Task.' }); return }
    const config = azure.config!, pat = azure.pat, parent = chosenStory, chosenSprint = sprint, entry = { title, description: story.description.trim(), comment: story.comment.trim() }
    const started = runInBackground('activities:save', `New Task “${title}”`, async (progress) => {
      try {
        progress('Creating the Task…')
        const { task, commentError } = await addTask(config, pat, { storyId: parent.id, title: entry.title, description: entry.description, iterationPath: chosenSprint, assignedTo: assignee, comment: entry.comment })
        const note = commentError ? ` The comment could not be added: ${commentError}` : ''
        setStory({ title: '', description: '', comment: '' }); setStoryId('')
        await azure.refresh()
        const text = `Task #${task.id} “${task.title}” added under ${parent.title}${entry.comment && !note ? ', with your comment' : ''}.${note}`
        setMessage({ tone: note ? 'error' : 'success', text })
        return { text, failed: Boolean(note) }
      } catch (failure) {
        const text = failure instanceof Error ? failure.message : 'The Task could not be added.'
        setMessage({ tone: 'error', text })
        return { text, failed: true }
      }
    })
    if (!started) setMessage({ tone: 'info', text: 'Your activities are already being saved (see the top bar).' })
  }
  function saveStory() {
    if (blocked) { setMessage({ tone: 'info', text: blocked }); return }
    if (!chosenFeature) return
    const title = story.title.trim()
    if (!title || title.length > 255) { setMessage({ tone: 'error', text: 'Enter a User Story title of 1–255 characters.' }); return }
    if (!sprint) { setMessage({ tone: 'error', text: 'Choose the Sprint for the User Story.' }); return }
    const config = azure.config!, pat = azure.pat, feature = chosenFeature, chosenSprint = sprint, entry = { title, description: story.description.trim(), comment: story.comment.trim() }
    const started = runInBackground('activities:save', `New User Story “${title}”`, async (progress) => {
      try {
        // BKL-27: the shared User Story rules — the Sprint chosen (checked fresh), the Feature's Area Path, the comment.
        progress('Creating the User Story…')
        const { story: created, commentError } = await addUserStory(config, pat, { parentId: feature.id, title: entry.title, description: entry.description, acceptanceCriteria: '', iterationPath: chosenSprint, assignedTo: assignee, comment: entry.comment })
        const note = commentError ? ` The comment could not be added: ${commentError}` : ''
        setStory({ title: '', description: '', comment: '' })
        await azure.refresh()
        const text = `User Story #${created.id} “${created.title}” added under ${feature.title}${entry.comment && !note ? ', with your comment' : ''}.${note}`
        setMessage({ tone: note ? 'error' : 'success', text })
        return { text, failed: Boolean(note) }
      } catch (failure) {
        const text = failure instanceof Error ? failure.message : 'The User Story could not be added.'
        setMessage({ tone: 'error', text })
        return { text, failed: true }
      }
    })
    if (!started) setMessage({ tone: 'info', text: 'Your activities are already being saved (see the top bar).' })
  }

  // ACT-18: Close Feature — for each ticked Feature, the person's own open Tasks, User Stories and the Feature itself
  // closed in Azure DevOps (children first) after one confirmation that lists them; the month Task is closed with them
  // and its hours become read-only. Only for the person themselves, with the rows' hours saved first.
  const closable = (row: Row) => row.shared ? false : closeMode === 'tasks' ? Boolean(row.task && isPending(row.task)) : row.kind === 'work' && row.link?.workItemType === 'Feature' && isPending(row.link)
  const closingRows = closeMode ? existing.filter((row) => closable(row) && closing[row.key]) : []
  // BKL-39: Close Features opens the pop-up of everything open under the ticked Features (yours ticked).
  const [closeAsk, setCloseAsk] = useState<{ rows: CloseRow[]; features: AzureWorkItem[]; kind: 'Feature' | 'Task' } | null>(null)
  function closeFeatures() {
    if (blocked) { setMessage({ tone: 'info', text: blocked }); return }
    if (!self) { setMessage({ tone: 'info', text: 'Close Features closes your items: choose “Me” first.' }); return }
    const unsavedRows = closingRows.filter((row) => changedExisting.some((entry) => entry.key === row.key))
    if (unsavedRows.length) { setMessage({ tone: 'info', text: `Save your hours first: ${unsavedRows.map((row) => row.title).join(', ')}.` }); return }
    const features = closingRows.map((row) => row.link!).filter((item, index, list) => list.findIndex((entry) => entry.id === item.id) === index)
    const rows = features.flatMap((feature) => closeTree(azure.items, feature, my.me))
    if (!rows.length) { setMessage({ tone: 'info', text: 'Nothing is open under the ticked Features.' }); return }
    setCloseAsk({ rows, features, kind: 'Feature' })
  }
  // BKL-42: Close Tasks — the ticked rows' month Tasks for this month, in the same pop-up (the hours question first).
  function closeTasks() {
    if (blocked) { setMessage({ tone: 'info', text: blocked }); return }
    if (!self) { setMessage({ tone: 'info', text: 'Close Tasks closes your Tasks: choose “Me” first.' }); return }
    const unsavedRows = closingRows.filter((row) => changedExisting.some((entry) => entry.key === row.key))
    if (unsavedRows.length) { setMessage({ tone: 'info', text: `Save your hours first: ${unsavedRows.map((row) => row.title).join(', ')}.` }); return }
    const tasks = closingRows.map((row) => row.task!).filter((item, index, list) => list.findIndex((entry) => entry.id === item.id) === index)
    const rows = tasks.flatMap((task) => closeTree(azure.items, task, my.me))
    if (!rows.length) { setMessage({ tone: 'info', text: 'Nothing open among the ticked Tasks.' }); return }
    setCloseAsk({ rows, features: tasks, kind: 'Task' })
  }
  function runClose(selection: CloseSelection, features: AzureWorkItem[], kind: 'Feature' | 'Task' = 'Feature') {
    setCloseAsk(null)
    const config = azure.config!, pat = azure.pat
    const started = runInBackground('activities:save', `Close ${features.length} ${kind}${features.length === 1 ? '' : 's'}`, async (progress) => {
      // ACT-41: the rows whose month Task is being closed are read-only until the job ends.
      beginRowSave(selection.items.map((item) => `task:${item.id}`), [], scope)
      try {
        const result = await closeChosen(config, pat, selection, undefined, progress)
        if (result.closed.length) azure.applyWorkItems(result.closed, `Close ${kind}`, result.closed.map((entry) => `#${entry.id} → ${entry.state}`).join(', '))
        if (result.removed.length) azure.applyWorkItems(result.removed, `Close ${kind}`, result.removed.map((entry) => `#${entry.id} → Removed, 0 h`).join(', '))
        setClosing({}); setCloseMode(false)
        const open = [...result.failed, ...result.skipped]
        const text = `${result.closed.length} of ${selection.items.length} item${selection.items.length === 1 ? '' : 's'} closed${kind === 'Feature' ? ' under' : ':'} ${features.map((feature) => `#${feature.id}`).join(', ')}.${result.removed.length ? ` ${result.removed.length} later month${result.removed.length === 1 ? '' : 's'}' Time Writing Task${result.removed.length === 1 ? '' : 's'} removed (0 h).` : ''}${open.length ? ` ${open.join(' · ')}` : ''}`
        setMessage({ tone: open.length ? 'error' : 'success', text })
        return { text, failed: open.length > 0 }
      } finally { endRowSave() }
    })
    if (!started) setMessage({ tone: 'info', text: 'Your activities are already being saved (see the top bar).' })
  }

  function saveNew() {
    if (blocked) { setMessage({ tone: 'info', text: blocked }); return }
    if (!chosenFeature) return
    if (!existingTask && monthClosed) { setMessage({ tone: 'error', text: monthClosed }); return }
    // Only what differs from the existing task is sent (an unchanged planned value is not a change after the plan lock).
    const changedOnly = (field: keyof Hours) => { const value = newValue(field); if (!existingTask) return newHours[field]?.trim() || undefined; return value === hoursText(field === 'planned' ? existingTask.originalEstimate : existingTask.completedWork) ? undefined : value }
    const entryToSave: Hours = { planned: changedOnly('planned'), actual: changedOnly('actual') }
    // MON-26: without a Task of the month the Planned hours go to the new Task (tagged ad-hoc after the planning lock).
    const problem = checkHours([{ ...entryToSave, adding: !existingTask }])
    if (problem) { setMessage({ tone: 'error', text: problem }); return }
    const config = azure.config!, pat = azure.pat, feature = chosenFeature, entry = entryToSave, lockedKeys = existingTask ? [`task:${existingTask.id}`] : []
    // The setup's default hours, unless hours were typed or the field was emptied.
    const plan = effortOf(entry).plan ?? (newHours.planned !== undefined ? undefined : setupHours(featureSetup, epicOf(feature)?.id, absenceEpicId))
    const started = runInBackground('activities:save', `Add ${feature.title} for ${label}`, async (progress) => {
      // ACT-41: the row of the month Task this writes to (when the person already has one) is read-only meanwhile.
      beginRowSave(lockedKeys, [], scope)
      let made: number | undefined
      try {
        progress('Adding the month task…')
        const effort = effortOf(entry)
        // MON-26: a new Task gets its hours (typed, else the setup's default) when it is created, also after the planning lock.
        const result = await ensureMonthTask(config, pat, feature.id, assignee, label, undefined, planLocked, plan, undefined, effort.actual)
        made = result.task.id
        if (result.status === 'exists' && (effort.plan != null || effort.actual != null)) await updateAzureTimeWritingEffort(config, pat, result.task.id, effort.plan, effort.actual, false, undefined, undefined, existingTask?.id === result.task.id ? existingTask : unseenHours)
        setNewHours({}); setFeatureId('')
        await azure.refresh()
        const text = result.status === 'exists' ? `${feature.title} already had its ${label} task; its hours were updated.` : `${feature.title} added for ${label}.${result.iterationNote ? ` ${result.iterationNote}` : ''}`
        setMessage({ tone: 'success', text })
        return { text }
      } catch (failure) {
        const reason = failure instanceof Error ? failure.message : 'the activity could not be added'
        const added = made ?? (failure instanceof HierarchyCreationError ? failure.createdItems.find((item) => item.workItemType === 'Task')?.id : undefined)
        // The Task is there but its hours are not: said so, and the list is read again so it shows.
        const text = added != null && !existingTask ? `${feature.title}: Task #${added} added, its hours not saved: ${reason}` : reason
        if (added != null) { progress('Refreshing your work…'); await azure.refresh() }
        setMessage({ tone: 'error', text })
        return { text, failed: true }
      } finally { endRowSave() }
    })
    if (!started) setMessage({ tone: 'info', text: 'Your activities are already being saved (see the top bar).' })
  }

  // ACT-34: the row of Your activities is the page's top row and sticky under the top bar; the tiles stick right below
  // it, so the page keeps the row's real height (it wraps on narrower screens) in --act-bar-h.
  const barRef = useRef<HTMLDivElement | null>(null)
  const hasBar = Boolean(azure.items.length) && my.known
  useEffect(() => {
    const toolbar = barRef.current?.closest<HTMLElement>('.page-toolbar'), page = barRef.current?.closest<HTMLElement>('.activities-page')
    if (!toolbar || !page || typeof ResizeObserver === 'undefined') return
    const apply = () => page.style.setProperty('--act-bar-h', `${Math.ceil(toolbar.getBoundingClientRect().height)}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(toolbar)
    return () => observer.disconnect()
  }, [hasBar])

  if (!azure.items.length) return <Page><EmptyState title="No work items yet" detail="Fetch your Time Writing data from Azure DevOps (Admin → Streams), or load the synthetic sample, to see your activities." /></Page>

  // ACT-53: the Ad-hoc mark — a month Task tagged ad-hoc, and (before Save) a row to add once planning has locked (its new Task is tagged ad-hoc).
  const adhocMark = (row: Row) => row.task ? adhocTask(row.task) : planLocked
  const kindPill = (row: Row) => <>{row.kind === 'work' ? null : <span className={`act-kind act-${row.kind}`}>{row.absence?.label ?? (row.kind === 'training' ? 'Training' : 'Leave')}</span>}
    {adhocMark(row) && <span className="act-kind act-adhoc" title={row.task ? 'Tagged ad-hoc: created after the month’s planning lock; its Original Estimate is locked' : 'Tagged ad-hoc when saved: planning for the month has locked; its planned hours become its Original Estimate'}>Ad-hoc</span>}</>
  const hourInput = (row: Row, field: keyof Hours, disabled: boolean) => <input className="act-hours" aria-label={`${field === 'planned' ? 'Planned' : 'Actual'} hours for ${row.title}`} inputMode="decimal" placeholder="—" disabled={disabled || rowSave.keys.has(row.key)} value={valueOf(row, field)} onChange={(event) => setValue(row, field, event.target.value)} />
  // ACT-33: the leave and
  // public holiday rows — this month's leave and holiday Tasks and the Leave rows to add — go after the divider, whatever
  // the sort (the sort orders the rows within each part). Training stays with the work rows: its Tasks of the month and
  // its rows to add (shown unticked, never pre-ticked, ACT-03 / ACT-30), sorted with them.
  const leaveRows = toAdd.filter(inLeaveBlock)
  const leaveKeys = new Set(leaveRows.map((row) => row.key))
  const trainingRows = toAdd.filter((row) => row.kind === 'training')
  const trainingKeys = new Set(trainingRows.map((row) => row.key))
  const absenceKeys = new Set([...existing.filter(inLeaveBlock).map((row) => row.key), ...sharedHolidays.map((row) => row.key), ...leaveKeys])
  const suggestions = toAdd.filter((row) => row.kind === 'work' && !isTicked(row) && (suggestState === 'both' || row.candidate!.feature.state.trim().toLowerCase() === suggestState))
  // The Azure DevOps ID, opening the item in a new tab.
  const idLink = (item?: AzureWorkItem) => item && item.id > 0 ? <a className="act-id" href={item.url} target="_blank" rel="noreferrer" title={`Open #${item.id} in Azure DevOps`}>#{item.id}</a> : null
  const chosenEpic = epics.find((epic) => epic.id === Number(streamId))
  // Your activities (ACT-02, ACT-03): this month's Tasks, then the suggestions the person added (saved with Save).
  const activityRows = [...existing.map(withHoliday), ...sharedHolidays, ...toAdd.filter((row) => row.kind === 'work' && isTicked(row))]
  const hoursOf = (row: Row, field: keyof Hours) => { const text = valueOf(row, field).trim(); return text && Number.isFinite(Number(text)) ? Number(text) : null }
  // ACT-29: a work item ID opening it in Azure DevOps, or "—" with why there is none.
  const idCell = (item: AzureWorkItem | undefined, why: string) => item && item.id > 0 ? <a href={item.url} target="_blank" rel="noreferrer" title={`Open #${item.id} in Azure DevOps: ${item.title}`}>#{item.id}</a> : <span className="muted" title={why}>—</span>
  const notYet = 'Not created yet: added when you save'
  // CAP-76, ACT-37: Edit hours… of a holiday, in the block and under Holidays — disabled with the reason when it cannot be changed.
  const holidayButton = (entry: HolidayEntry) => { const why = holidayWhy(entry); return <> <button type="button" className="text-button" aria-label={`Edit the hours of ${entry.name}`} disabled={Boolean(why) || saving} title={why || savingWhy || undefined} onClick={() => setHolidayEdit({ entry, text: String(entry.hours) })}>Edit hours…</button>{why && <span className="muted"> {why}</span>}</> }
  // ACT-39, ACT-41: the mark of an unsaved row in words — "Unsaved", or "Saving…" while the running save holds the row
  // (the reason its fields are read-only); the row keeps its colour until that save ends.
  const rowMarked = (row: Row) => pendingKeys.has(row.key) || rowSave.marked.has(row.key)
  // CAP-153: the Leave Calendar writes the same leave Tasks, so leave hours typed or ticked here are saved or discarded first.
  const leaveWhy = [...existing.filter(inLeaveBlock), ...leaveRows].some(rowMarked) ? 'Save or discard the leave hours you changed here first.' : ''
  // CAP-153: the two calendars, each in a pop-up, beside the title of the block Leave and holidays.
  const calendarButtons = <>
          <button type="button" className="ghost" disabled={saving || Boolean(leaveWhy)} title={leaveWhy || savingWhy || undefined} onClick={() => setCalendar('leave')}>Leave Calendar</button>
          <button type="button" className="ghost" onClick={() => setCalendar('holidays')}>Holiday Calendar</button>
          <WriteBlocked reason={leaveWhy && `Leave Calendar: ${leaveWhy}`} />
  </>
  // CAP-155: a click on one's own leave row opens the Leave Calendar; its links, tick box and hours keep their own use.
  const opensLeave = (row: Row) => self && absenceKeys.has(row.key) && !row.shared && !row.holiday
  const onTableClick = (event: { target: EventTarget }) => { const at = event.target as Element; if (!saving && !leaveWhy && at.closest('.act-opens-leave') && !at.closest('a,button,input,label')) setCalendar('leave') }
  const rowState = (row: Row) => rowSave.keys.has(row.key) ? <> · <b className="act-row-state">Saving…</b></> : pendingKeys.has(row.key) ? <> · <b className="act-row-state">Unsaved</b></> : null
  const rowClass = (row: Row) => trainingKeys.has(row.key) ? `act-training-row${isTicked(row) ? '' : ' act-off'}` : !absenceKeys.has(row.key) ? '' : `act-absence${leaveKeys.has(row.key) ? ` act-leave-row${isTicked(row) ? '' : ' act-off'}` : ''}`
  const activityColumns: DataColumn<Row>[] = [
    { id: 'state', label: 'Added', fixed: true, sortable: false, export: false, heading: <span aria-hidden="true" />, render: (row) => row.task
      ? closeMode && closable(row) ? <input type="checkbox" aria-label={`Close ${row.title}`} checked={closing[row.key] ?? false} disabled={rowSave.keys.has(row.key)} onChange={(event) => setClosing((current) => ({ ...current, [row.key]: event.target.checked }))} /> : <span className="act-done" title={closedTask(row) ? 'Closed' : 'Already added for this month'} aria-label={closedTask(row) ? 'Closed' : 'Added'}>✓</span>
      : <input type="checkbox" aria-label={`Add ${row.title}`} checked={isTicked(row)} disabled={rowSave.keys.has(row.key)} onChange={(event) => setTicked((current) => ({ ...current, [row.key]: event.target.checked }))} /> },
    { id: 'epic', label: 'Epic', className: 'act-stream', value: (row) => row.stream },
    { id: 'activity', label: 'Activity', value: (row) => row.title, render: (row) => row.task
      ? <><strong>{idLink(row.link)}{row.title}</strong>{kindPill(row)}<small><span className="act-stream-inline">{row.stream} · </span>{row.absence?.detail ? `${row.absence.detail} · ` : ''}{row.shared ? 'Added for you' : closedTask(row) ? 'Closed · read-only' : 'Added'}{rowState(row)}{row.holidayEntry && holidayButton(row.holidayEntry)}</small></>
      : <><strong>{idLink(row.link)}{row.title}</strong>{kindPill(row)}<small><span className="act-stream-inline">{row.stream} · </span>{row.candidate!.status === 'needs-story' ? 'New story and task' : 'New task'}{row.candidate!.shared ? ` · shared with ${row.candidate!.shared.owner}` : ''}{rowState(row)}</small></> },
    { id: 'story', label: 'User Story ID', groupable: false, value: (row) => row.story?.id ?? null, render: (row) => idCell(row.story, row.task ? 'No parent User Story' : notYet) },
    { id: 'task', label: 'Task ID', groupable: false, value: (row) => row.task?.id ?? null, render: (row) => idCell(row.task, notYet) },
    // MON-26: the Planned hours of a row to add stay editable after the planning lock (its new Task is tagged ad-hoc and
    // created with them); a month Task that exists keeps them locked (planning locked, or tagged ad-hoc).
    { id: 'planned', label: 'Planned (h)', align: 'right', value: (row) => hoursOf(row, 'planned'), render: (row) => hourInput(row, 'planned', row.task ? planLocked || adhocTask(row.task) || closedTask(row) || Boolean(row.holiday) : !isTicked(row)) },
    { id: 'actual', label: 'Actual (h)', align: 'right', value: (row) => hoursOf(row, 'actual'), render: (row) => hourInput(row, 'actual', row.task ? actualLocked || closedTask(row) || Boolean(row.holiday) : actualLocked || !isTicked(row)) },
  ]

  // ACT-34: the title of Your activities and its actions share the row of the page ⚙ and
  // stick under the top bar with the tiles. Not a heading: no h2/h3 outside a panel (UI-STANDARDS §1) — the group is
  // named by the title, and the card below keeps its own (screen-reader) heading.
  const activitiesBar = my.known ? <div className="act-bar" ref={barRef} role="group" aria-labelledby="act-bar-title">
          <strong id="act-bar-title" className="act-bar-title">Your activities for {label}</strong>
          {/* ACT-20: an action of the list, not a heading of the page. */}
          <button type="button" className="ghost act-add-open" disabled={saving || Boolean(createWhy)} title={createWhy || savingWhy || undefined} onClick={() => setAddOpen(true)}>＋ Add a new activity</button>
          <label className="act-close-mode" title="Close your open items under the ticked Features. Their month Tasks become read-only"><input type="checkbox" checked={closeMode === 'features'} disabled={saving} onChange={(event) => { setCloseMode(event.target.checked ? 'features' : false); setClosing({}) }} />Close Features</label>
          <label className="act-close-mode" title="Tick this month's Tasks in the list to close them when the work is done; their hours become read-only"><input type="checkbox" checked={closeMode === 'tasks'} disabled={saving} onChange={(event) => { setCloseMode(event.target.checked ? 'tasks' : false); setClosing({}) }} />Close Tasks</label>
          {closeMode ? <button type="button" className="act-primary act-save-top" disabled={!closingRows.length || saving || Boolean(closeWhy)} title={closeWhy || savingWhy || undefined} onClick={closeMode === 'tasks' ? closeTasks : closeFeatures}>{closingRows.length ? `Close ${closingRows.length} ${closeMode === 'tasks' ? 'Task' : 'Feature'}${closingRows.length === 1 ? '' : 's'}` : `Tick ${closeMode === 'tasks' ? 'Tasks' : 'Features'} to close`}</button>
            : <button type="button" className="act-primary act-save-top" disabled={!pendingCount || saving || Boolean(saveWhy)} title={saveWhy || savingWhy || undefined} onClick={saveAll}>{saving ? 'Saving…' : pendingCount ? `Save ${pendingCount} activit${pendingCount === 1 ? 'y' : 'ies'}` : 'Nothing to save'}</button>}
          <WriteBlocked reason={write.note('azure.write', 'work.hours', 'work.state')} />
          {/* ACT-44: why Save and the actions that start a save are disabled while one runs. */}
          <WriteBlocked reason={savingWhy} />
        </div> : undefined

  return <Page className="activities-page" bar={activitiesBar} actions={settingsGear ?? undefined}>
    {!self && my.known && <div className="act-message act-info" role="status">Showing {my.me.name}'s activities. {assignee ? `What you save here is written for ${my.me.name} (assigned to them).` : 'Saving is not available for another person here.'} Choose “Me” to go back.</div>}
    {message && <div className={`act-message act-${message.tone}`} role="status">{message.text}<button type="button" className="icon-button" aria-label="Dismiss" onClick={() => setMessage(null)}>×</button></div>}
    {!my.known ? <EmptyState title="Who are you in Azure DevOps?" detail="Read your work email from your token (My settings), or choose your name with Person at the top right, to see your activities." /> : <>
    {/* One row of equal tiles (ACT-11, ACT-05): the hours, the tasks, the monthly update and the last day. */}
    <div className="act-top act-sticky">
    <Metrics>
      <Metric label="Capacity" setting={gear('capacity')} value={capacity == null ? '—' : `${formatHours(capacity)}h`} hint={capacity != null ? `${capacityText(capacityParts(ownRows), formatHours)} · ${absenceRuleText}` : capacityWhy ?? 'Your name is not known yet'} />
      <Metric label="Planned hours" value={<>{formatHours(kpi.plan.value)}{pctOf(kpi.plan.value, capacity)}</>} hint="Original Estimate without leave and holidays · % of capacity" />
      <Metric label="Actual hours" value={<>{formatHours(kpi.actual.value)}{pctOf(kpi.actual.value, capacity)}</>} hint="Completed Work without leave and holidays · % of capacity" />
      <Metric label="Features Working on" value={featuresWorkingOn(azure.items, kpi.monthlyTasks)} hint={`Features with your ${label} Time Writing Task`} />
      <article className="act-summary act-tile-update" aria-labelledby="act-progress">
        <span id="act-progress">Monthly update</span>
        <div className="act-ring-row">
          <div className="act-ring" style={{ ['--pct' as string]: `${percent}` }} role="img" aria-label={`${percent}% of activities updated`}><span>{percent}%</span></div>
          <small><b>{updated} of {tracked.length}</b> activities updated · {Math.max(tracked.length - updated, 0)} remaining</small>
        </div>
      </article>
      <article className={`act-tile-deadline${daysLeft <= 3 ? ' act-urgent' : ''}`}>
        {/* SET-48: the ⚙ of the Month locks sits with the last day it sets. */}
        <span className="act-deadline-head">{planLocked ? 'Actuals' : 'Plan'}: last day{gear('lastDay')}</span>
        <strong>{formatDate(deadline)}</strong>
        <small>{daysLeft > 1 ? `${daysLeft} days left` : daysLeft === 1 ? 'Last day tomorrow' : daysLeft === 0 ? 'Today is the last day' : 'Locked'}{!planLocked ? ` · actuals until ${formatDate(actualsDay)}` : ''}</small>
      </article>
      {unsaved > 0 && <Metric label="Unsaved changes" value={unsaved} hint="Saved with Save" tone="negative" />}
    </Metrics>
    </div>
    <div className="act-grid act-add-folded">
      <div className="act-main">
      <section className="act-card" aria-labelledby="act-copy">
        {/* ACT-34: the title and the actions of the list are the page's top row (see bar); the card keeps its heading
            for screen readers, so it is still named and reached as "Your activities for …". */}
        <h3 id="act-copy" className="sr-only">Your activities for {label}</h3>
        <div className="act-intro"><p className="act-sub">Record your activities for {label}. Add activities, enter hours, save once.</p>{!absenceKeys.size && !holidays && calendarButtons}</div>
        {/* ACT-29: the shared table, so the User Story ID and Task ID columns can be hidden with Column options (kept per person) and exported. */}
        {/* ACT-31, ACT-33: work and training rows first (the Training rows to add among them, unticked); then the divider
            "Leave and holidays" and every leave and public holiday row of the month in the same table (so their hours sit
            under Planned (h) and Actual (h)), drawn as one block in its own colour; the Leave rows to add stay folded until
            opened. Sorting orders the rows within each part. */}
        <div onClick={onTableClick}><DataTable id="time-writing-activities" groupFilter={false} className="act-table" columns={activityColumns} rows={[...activityRows, ...trainingRows, ...leaveRows]} rowKey={(row) => row.key} exportName={`Time Writing ${label}`} exportOrder={(rows) => absenceLast(rows, (row) => absenceKeys.has(row.key))}
          rowClassName={(row) => [rowClass(row), rowMarked(row) ? 'act-changed' : '', opensLeave(row) ? 'act-opens-leave' : ''].filter(Boolean).join(' ') || undefined}
          group={(drawn, line, span) => [
            ...drawn.filter((row) => !absenceKeys.has(row.key)).flatMap(line),
            ...(absenceKeys.size || holidays ? [<tr key="absence-head" className="act-absence act-absence-head"><td colSpan={span}>
              {/* ACT-38: the holidays are shown once — as rows of this block (ACT-37); the card "Holidays already added for
                  you" is gone, its ⚙ (SET-46), its line and its total are here. */}
              <div className="act-leave-bar"><strong className="act-absence-title">Leave and holidays</strong>{gear('holidays')}{calendarButtons}</div>
              {leaveRows.length > 0 && <div className="act-leave-bar"><button type="button" className="text-button act-leave-toggle" aria-expanded={leaveOpen} onClick={() => setLeaveOpen(!leaveOpen)}>{leaveOpen ? '▾' : '▸'} Leave to add ({leaveRows.length})</button> <small>— tick only what you take in {label}</small></div>}
              {holidays && <p className="act-sub act-leave-note">{holidays.holidays.length || holidays.days.length ? <>Public holidays{holidays.region ? ` · ${holidays.region}` : ''}: {formatHours(holidays.hours)} h, added for everyone{holidays.region ? ` in ${holidays.region}` : ''} and already taken off your capacity — <strong>do not add them as leave.</strong></> : `No public holidays ${holidays.region ? `for ${holidays.region} ` : ''}in ${label}.`}</p>}
              {/* CAP-135: the days of the holiday calendar that count for this person, and those that do not. */}
              {holidays && holidays.days.length > 0 && <p className="act-sub">From the holiday calendar: {dayList(holidays.days)}.</p>}
              {holidays && holidays.missed.length > 0 && <p className="act-sub">Not taken off, before your first or after your last day: {dayList(holidays.missed)}.</p>}
            </td></tr>,
            ...drawn.filter((row) => absenceKeys.has(row.key) && !leaveKeys.has(row.key)).flatMap(line),
            ...(leaveOpen ? drawn.filter((row) => leaveKeys.has(row.key)).flatMap(line) : [])] : []),
          ]} /></div>
        {!existing.length && !toAdd.some((row) => row.kind === 'work' && isTicked(row)) && <p className="act-sub">No {label} tasks yet. Add one from the suggestions or with Add a new activity.</p>}
        {/* ACT-53: the ad-hoc part of the saved hours (as the Planned / Actual hours cards) and its share, in the ad-hoc colour. */}
        <div className="act-adhoc-footer" role="group" aria-label={`Ad-hoc hours in ${label}`}>
          <Metrics>
            <Metric label="Ad-hoc planned (h)" value={<span className="adhoc-figure">{adhocHoursText(adhoc.plannedHours)}</span>} hint={`${adhocShareHint(adhoc.planShare, 'planned hours')} · saved, without leave and holidays`} />
            <Metric label="Ad-hoc actual (h)" value={<span className="adhoc-figure">{adhocHoursText(adhoc.actualHours)}</span>} hint={`${adhocShareHint(adhoc.actualShare, 'actual hours')} · saved, without leave and holidays`} />
          </Metrics>
        </div>
        {holidays && !holidays.region && <Notice tone="warning">Your region is not set in Admin → People &amp; access → People, so only the holidays for everyone are counted for you{holidays.others ? ` (${holidays.others} regional holiday${holidays.others === 1 ? '' : 's'} this month are not)` : ''}. Ask an Admin to set it.</Notice>}
        {setupNote && <Notice tone="warning">{setupNote}</Notice>}
        {conflicts.length > 0 && <p className="act-sub">{conflicts.length} Feature{conflicts.length === 1 ? ' has' : 's have'} more than one possible story: <button type="button" className="act-link" onClick={() => onOpen('bulk')}>choose in Sprint check</button>.</p>}
      </section>
      {toAdd.some((row) => row.kind === 'work' && !isTicked(row)) && <section className="act-card act-block" aria-labelledby="act-suggest">
            <h3 id="act-suggest">Suggested missing items <small className="muted">({suggestions.length})</small></h3>
            <p className="act-sub">Your open Features without a {label} task. {monthClosed || 'Nothing is added until you choose Add and then Save.'}</p>
            <div className="act-suggest-bar">
              <div className="ovw-chips" role="group" aria-label="Feature state">{(['active', 'new', 'both'] as const).map((value) => <button key={value} type="button" aria-pressed={suggestState === value} className={suggestState === value ? 'active' : ''} onClick={() => setSuggestState(value)}>{value === 'both' ? 'Both' : value === 'active' ? 'Active' : 'New'}</button>)}</div>
              <button type="button" className="act-ghost" disabled={!suggestions.length || Boolean(monthClosed)} title={monthClosed || undefined} onClick={() => setTicked((current) => ({ ...current, ...Object.fromEntries(suggestions.map((row) => [row.key, true])) }))}>Add all ({suggestions.length})</button>
            </div>
            {suggestions.length ? <div className="act-suggest-list">{suggestions.map((row) => <div className="act-suggest" key={row.key}><div><strong>{idLink(row.link)}{row.title}</strong><small>{row.stream} · {row.candidate!.feature.state}{row.candidate!.status === 'needs-story' ? ' · new story and task' : ' · new task'}</small></div><button type="button" className="act-ghost" disabled={Boolean(monthClosed)} title={monthClosed || undefined} onClick={() => setTicked((current) => ({ ...current, [row.key]: true }))}>Add</button></div>)}</div> : <p className="act-sub">No {suggestState === 'new' ? 'New' : 'Active'} Features to suggest.</p>}
      </section>}
      </div>

      {holidayEdit && <Modal title={`Hours of ${holidayEdit.entry.name}`} eyebrow={`TIME WRITING · HOLIDAY · ${label.toUpperCase()}`} form onClose={() => setHolidayEdit(null)}>
        <p>This holiday is added for {holidayEdit.entry.scope === 'everyone' ? 'everyone' : `everyone in ${holidayEdit.entry.scope}`}: the new hours change their capacity for {label}, not only yours. Add your own leave as leave.</p>
        <label>Hours (h)<input type="number" min="0" max="1000" step="0.25" aria-label={`Hours of ${holidayEdit.entry.name}`} value={holidayEdit.text} autoFocus onChange={(event) => setHolidayEdit({ ...holidayEdit, text: event.target.value })} /></label>
        <small className="muted">Now {formatHours(holidayEdit.entry.hours)} h · #{holidayEdit.entry.id} in Azure DevOps{planLocked ? ` · planning of ${label} is locked, so only Completed Work changes` : ''}</small>
        {holidayCheck?.problem && <p className="field-error" role="alert">{holidayCheck.problem}</p>}
        <div className="modal-actions">{holidayWhy(holidayEdit.entry) ? <WriteBlocked reason={holidayWhy(holidayEdit.entry)} /> : null}<button type="button" className="ghost" onClick={() => setHolidayEdit(null)}>Cancel</button>
          <button type="button" className="primary" disabled={Boolean(holidayCheck?.problem) || Boolean(holidayWhy(holidayEdit.entry)) || saving} onClick={saveHolidayHours}>Save hours</button></div>
      </Modal>}
      {addOpen && <Modal title="Add a new activity" eyebrow={`TIME WRITING · ${label.toUpperCase()}`} form dirty={Boolean(story.title.trim() || story.description.trim() || story.comment.trim() || newHours.planned?.trim() || newHours.actual?.trim())} onClose={() => setAddOpen(false)}>
        <section className="act-add-modal" aria-label="Add a new activity">
          {message && <div className={`act-message act-${message.tone}`} role="status">{message.text}</div>}
          <div className="segmented" role="radiogroup" aria-label="What to add">
            <label className={addKind === 'task' ? 'active' : undefined}><input type="radio" name="act-add-kind" checked={addKind === 'task'} onChange={() => setAddKind('task')} />Time Writing task</label>
            <label className={addKind === 'story' ? 'active' : undefined}><input type="radio" name="act-add-kind" checked={addKind === 'story'} onChange={() => setAddKind('story')} />User Story</label>
            <label className={addKind === 'work' ? 'active' : undefined}><input type="radio" name="act-add-kind" checked={addKind === 'work'} onChange={() => setAddKind('work')} />Task</label>
            <label className={addKind === 'feature' ? 'active' : undefined}><input type="radio" name="act-add-kind" checked={addKind === 'feature'} onChange={() => setAddKind('feature')} />Feature</label>
          </div>
          <p className="act-sub">{addKind === 'feature' ? <>Creates a Feature with its User Stories, and your {label} Time Writing story and Task.</> : addKind === 'work' ? <>Adds a Task, not a Time Writing task, under a User Story. It is assigned to you.</> : addKind === 'task' ? <>Adds your {label} Time Writing task under a Feature, so you can book hours on it.</> : <>Adds a User Story under a Feature. It is assigned to you.</>}</p>
          <div className="act-form">
            {addKind !== 'feature' && <RequiredLegend />}
            {addKind !== 'feature' && <label>Epic<select value={streamId} onChange={(event) => { setStream(event.target.value); setFeatureId('') }}><option value="">All Epics</option>{epics.map((epic) => <option key={epic.id} value={epic.id}>#{epic.id} {epic.title}</option>)}</select>{chosenEpic && <span className="act-open">{idLink(chosenEpic)} {chosenEpic.title} ↗</span>}</label>}
            {addKind !== 'feature' && <div className="act-field"><span id="act-feature-label">Feature<RequiredMark /></span><SearchSelect label="Feature" required value={featureId} placeholder={features.length ? 'Choose or type to search your Features (ID, title, Epic)' : 'No Active or New Features of yours here'} empty="No Feature of yours matches"
              options={features.map((feature) => ({ value: String(feature.id), label: `#${feature.id} ${feature.title}`, hint: epicOf(feature)?.title }))}
              onChange={(id) => { setFeatureId(id); const own = epicOf(features.find((feature) => feature.id === Number(id))!); if (own) setStream(String(own.id)) }} />{chosenFeature && <span className="act-open">{idLink(chosenFeature)} {chosenFeature.title} ↗</span>}</div>}
            {addKind === 'feature' ? <>
              <p className="act-hint">The New Feature form opens with {self ? 'you' : my.me.name} as the assignee and {label} as the Time Writing month. It uses the Epic's Feature setup.</p>
              <button type="button" className="act-primary" disabled={Boolean(blocked) || !azure.config || Boolean(createWhy) || Boolean(noEpicWhy)} title={blocked || createWhy || noEpicWhy || undefined} onClick={() => { setAddOpen(false); setFeatureOpen(true) }}>Open New Feature</button>{noEpicWhy && <WriteBlocked reason={noEpicWhy} />}
            </> : addKind === 'story' || addKind === 'work' ? <>
              {addKind === 'work' && <label><span className="field-label">User Story<RequiredMark /></span><select required value={storyId} onChange={(event) => setStoryId(event.target.value)} disabled={!chosenFeature}><option value="">{!chosenFeature ? 'Choose a Feature first' : taskStories.length ? 'Choose a User Story' : 'No open User Story under this Feature'}</option>{taskStories.map((item) => <option key={item.id} value={item.id}>#{item.id} {item.title}</option>)}</select></label>}
              {absenceFeature && addKind === 'story' && <p className="act-hint act-absence-hint">Under {epicOf(chosenFeature)?.title ?? 'the Team Holidays and Training Epic'} hours count as leave, except training. Put the type in the title: PTO, Sick Leave, Unplanned Leave or Training.</p>}
              <label><span className="field-label">Title<RequiredMark /></span><input required value={story.title} maxLength={255} placeholder={addKind === 'work' ? 'What needs to be done' : 'What the story is about'} onChange={(event) => setStory((current) => ({ ...current, title: event.target.value }))} /></label>
              <label>Description<textarea value={story.description} rows={4} placeholder="What needs to be done, and why" onChange={(event) => setStory((current) => ({ ...current, description: event.target.value }))} /></label>
              <label><span className="field-label">Sprint<RequiredMark /></span><select required value={sprint} onChange={(event) => setSprint(event.target.value)} disabled={!storyPairs.length}><option value="">{iterations == null ? (blocked ? 'Not available' : 'Loading the schedule…') : storyPairs.length ? 'Choose a Sprint' : 'No current or future Sprint'}</option>{storyPairs.map((pair) => <option key={pair.sprint.path} value={pair.sprint.path}>{pair.pi.name} → {pair.sprint.name}{betweenSuffix(pair)}</option>)}</select></label>
              {sprintError && <Notice tone="error">The Sprints could not be read: {sprintError} <button type="button" className="text-button" onClick={() => { setSprintError(''); setIterations(null) }}>↻ Reload</button></Notice>}
              <label>Comment <small className="muted">(added to its Discussion)</small><textarea value={story.comment} rows={3} onChange={(event) => setStory((current) => ({ ...current, comment: event.target.value }))} /></label>
              {addKind === 'work' ? <button type="button" className="act-primary" disabled={!chosenStory || !story.title.trim() || !sprint || saving || Boolean(createWhy)} title={createWhy || undefined} onClick={saveWorkTask}>Add Task</button>
                : <button type="button" className="act-primary" disabled={!chosenFeature || !story.title.trim() || !sprint || saving || Boolean(createWhy)} title={createWhy || undefined} onClick={saveStory}>Add User Story</button>}
            </> : <>
            <label>Reporting period<input value={label} readOnly /></label>
            <div className="act-pair">
              <label>Planned hours<input inputMode="decimal" placeholder="—" disabled={Boolean(existingTask) && (planLocked || adhocTask(existingTask!))} value={newValue('planned')} onChange={(event) => setNewHours((current) => ({ ...current, planned: event.target.value }))} /></label>
              <label>Actual hours<input inputMode="decimal" placeholder="—" disabled={actualLocked} value={newValue('actual')} onChange={(event) => setNewHours((current) => ({ ...current, actual: event.target.value }))} /></label>
            </div>
            {existingTask && <p className="act-hint">You already have this task for {label} (#{existingTask.id}). What you save replaces its hours above.</p>}
            {planLocked && <p className="act-hint">{existingTask ? `Planning for ${label} is locked: the planned hours of your task cannot be changed.` : `Planning for ${label} is locked: the task is tagged ad-hoc and its planned hours are locked once created.`}</p>}
            <button type="button" className="act-primary" disabled={!chosenFeature || saving || Boolean(createWhy)} title={createWhy || undefined} onClick={saveNew}>Save activity</button>
            </>}
            {addKind !== 'feature' && <p className="act-sub">Feature not listed? <button type="button" className="act-link" onClick={() => setAddKind('feature')}>Create a new Feature</button></p>}
          </div>
        </section>
      </Modal>}
    </div></>}
    {calendar && <Suspense fallback={null}><CalendarDialog kind={calendar} store={store} azure={azure} git={git} my={my} month={month} access={access} settingsWait={settingsWait} onClose={() => setCalendar(null)} /></Suspense>}
    {closeAsk && <CloseItemsDialog title={`Close ${closeAsk.features.length === 1 ? `${closeAsk.kind} #${closeAsk.features[0].id}` : `${closeAsk.features.length} ${closeAsk.kind}s`}`} intro={closeAsk.kind === 'Task' ? 'The ticked Tasks are listed. Closed Time Writing Tasks become read-only: their hours can no longer be changed here.' : 'Tick what to close. Closed Time Writing Tasks become read-only.'} rows={closeAsk.rows} onConfirm={(selection) => runClose(selection, closeAsk.features, closeAsk.kind)} onClose={() => setCloseAsk(null)} />}
    {featureOpen && azure.config && (chosenEpic ?? epics[0]) && <FeatureEditor mode={{ parent: (chosenEpic ?? epics[0])! }} month={label} items={azure.items} config={azure.config} savedPat={azure.pat} me={assignee} canChoose={self && Boolean(assign?.canChoose)} featureSetup={featureSetup} onSavePat={azure.rememberPat} onCreated={azure.featureCreated} onClose={() => setFeatureOpen(false)}
      onDone={(done) => { setFeatureOpen(false); setMessage({ tone: 'success', text: `Feature #${done.feature.id} “${done.feature.title}”: ${done.text}` }); void azure.refresh() }}
      onPartial={(text) => { setFeatureOpen(false); setMessage({ tone: 'error', text }); void azure.refresh() }} />}
  </Page>
}
