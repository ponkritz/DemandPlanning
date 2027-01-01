import { isOpenState } from './workStates.ts'
import { utcToday } from './businessTime.ts'
import type { AzureWorkItem } from './domain'
import { isTimeWritingItem, isTimeWritingStory, planMonthStory, timeWritingMonth, timeWritingStoryIds } from './azureInsights.ts'
import { absenceKindBy, defaultBucketRules, isTrainingWorkBy, rulesOf, type BucketRules } from './bucketRules.ts'
import { defaultCapacitySettings, personKey, sharedTimeOf, type CapacitySettings } from './capacity.ts'

// "Me" is matched by Azure email (Assigned To unique name) when known, otherwise by display name.
export interface Me { email?: string; name?: string }
// Not pending: finished (owner decision 10) or gone (Removed, Cut).
export const isPending = (item: Pick<AzureWorkItem, 'state'>) => isOpenState(item.state)
export function isMine(item: Pick<AzureWorkItem, 'assignedTo' | 'assignedToEmail'>, me: Me) {
  const email = me.email?.trim().toLowerCase(), name = me.name?.trim().toLowerCase()
  if (email && item.assignedToEmail) return item.assignedToEmail === email
  return Boolean(name && item.assignedTo.trim().toLowerCase() === name)
}

// Whose Task it is: its assignee's, or — unassigned — the Feature's assignee's, as the capacity counts it (capacity.ts).
export const ownsTask = (task: AzureWorkItem, feature: AzureWorkItem | undefined, me: Me) => isMine(task, me) || Boolean(!task.assignedTo.trim() && !task.assignedToEmail && feature && isMine(feature, me))

export const workTypes = ['Feature', 'User Story', 'Bug', 'Task'] as const

// ATM-31: the buckets (type chips) of My Tasks [Board]. The Time Writing User Story (a story holding month Tasks, or one
// whose title says "Time Writing", timeWritingStoryIds) has a bucket of its own, "Auto Time Writing US", and is not
// counted or listed under User Story; All holds every bucket and Other every type not named.
export const timeWritingBucket = 'Auto Time Writing US'
export const workBuckets = ['Feature', 'User Story', timeWritingBucket, 'Bug', 'Task'] as const
export type WorkBucket = typeof workBuckets[number] | 'Other'
export function workBucketOf(item: Pick<AzureWorkItem, 'id' | 'workItemType'>, storyIds: ReadonlySet<number>): WorkBucket {
  if (item.workItemType === 'User Story' && storyIds.has(item.id)) return timeWritingBucket
  return (workTypes as readonly string[]).includes(item.workItemType) ? item.workItemType as WorkBucket : 'Other'
}
// Pending rows per bucket; the buckets add up to the pending total.
export function bucketCounts(rows: { item: Pick<AzureWorkItem, 'id' | 'workItemType'> }[], storyIds: ReadonlySet<number>): Record<WorkBucket, number> {
  const counts = Object.fromEntries([...workBuckets, 'Other'].map((bucket) => [bucket, 0])) as Record<WorkBucket, number>
  for (const { item } of rows) counts[workBucketOf(item, storyIds)]++
  return counts
}
export const inBucket = (item: Pick<AzureWorkItem, 'id' | 'workItemType'>, bucket: string, storyIds: ReadonlySet<number>) => bucket === 'All' || workBucketOf(item, storyIds) === bucket
// What a Time Writing User Story opens to (ATM-31): its Month Tasks (every item under it, any assignee), Removed left
// out, ascending ID.
export function storyChildren(items: AzureWorkItem[], story: Pick<AzureWorkItem, 'id' | 'organization' | 'project'>) {
  return items.filter((item) => item.parentId === story.id && item.id !== story.id && item.state.trim().toLowerCase() !== 'removed' && item.organization === story.organization && item.project === story.project).sort((a, b) => a.id - b.id)
}

function ancestry(items: AzureWorkItem[]) {
  const byId = new Map(items.map((item) => [item.id, item]))
  return (item: AzureWorkItem) => {
    const chain: AzureWorkItem[] = []; const seen = new Set([item.id]); let current = item.parentId == null ? undefined : byId.get(item.parentId)
    while (current && !seen.has(current.id)) { chain.push(current); seen.add(current.id); current = current.parentId == null ? undefined : byId.get(current.parentId) }
    return chain
  }
}

// Whether an item sits under the given Epic (the Team Holidays and Training Epic, ATM-34); never true without an Epic ID.
export function underEpic(items: AzureWorkItem[], epicId: number | undefined) {
  const chainOf = ancestry(items)
  return (item: AzureWorkItem) => epicId != null && chainOf(item).some((entry) => entry.workItemType === 'Epic' && entry.id === epicId)
}
// ATM-34: what counts as training under the Team Holidays and Training Epic — a User Story, Task or Bug that is training
// by the Time Writing rule (CAP-32, CAP-46: a training word in its title or its User Story's, or a Training / NPRA tag
// on one of them; the Feature's and the Epic's titles and tags are not read). `chain` is what sits above the item.
type TrainingItem = Pick<AzureWorkItem, 'title' | 'workItemType' | 'tags'>
const trainingTypes: readonly string[] = ['User Story', 'Task', 'Bug']
export const isAbsenceTraining = (item: TrainingItem, chain: TrainingItem[] = [], rules: BucketRules = defaultBucketRules) => trainingTypes.includes(item.workItemType) && isTrainingWorkBy(rules, item, chain)

// Pending (not finished) items assigned to me, excluding absence, grouped by type and ordered Feature → Story → Bug → Task, oldest first.
// ATM-34: with `training` (My Tasks [Board]) the person's training under the absence Epic is kept — their training User
// Stories, Tasks and Bugs (isAbsenceTraining), and their own Feature under the Epic while one of those rows sits under
// it. Leave, and a Feature holding no pending training of theirs, stay out. Kept rows carry `absence: true`.
export interface PendingOptions { training?: boolean; rules?: BucketRules }
export interface PendingRow { item: AzureWorkItem; feature?: AzureWorkItem; epic?: AzureWorkItem; absence?: true }
export function myPendingWork(items: AzureWorkItem[], me: Me, absenceEpicId?: number, options: PendingOptions = {}): PendingRow[] {
  const chainOf = ancestry(items)
  const trainingAbove = new Set<number>()
  const pending = items.filter((item) => isPending(item) && isMine(item, me) && item.workItemType !== 'Epic').map((item): PendingRow | null => {
    const chain = chainOf(item)
    const row: PendingRow = { item, feature: chain.find((entry) => entry.workItemType === 'Feature'), epic: chain.find((entry) => entry.workItemType === 'Epic') }
    if (absenceEpicId == null || !chain.some((entry) => entry.workItemType === 'Epic' && entry.id === absenceEpicId)) return row
    if (!options.training) return null
    row.absence = true
    if (item.workItemType === 'Feature') return row
    if (!isAbsenceTraining(item, chain, options.rules)) return null
    for (const entry of chain) trainingAbove.add(entry.id)
    return row
  }).filter((row): row is PendingRow => row != null && !(row.absence && row.item.workItemType === 'Feature' && !trainingAbove.has(row.item.id)))
  const rank = (type: string) => { const index = (workTypes as readonly string[]).indexOf(type); return index < 0 ? workTypes.length : index }
  return pending.sort((a, b) => rank(a.item.workItemType) - rank(b.item.workItemType) || a.item.id - b.item.id)
}

// Search on My Tasks [Board]: every word must appear (any case) in the ID, title, type, state, Feature, Epic, Area Path,
// Iteration Path or tags. A blank search matches everything.
export function matchesWork(row: { item: AzureWorkItem; feature?: AzureWorkItem; epic?: AzureWorkItem }, query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean).map((word) => word.replace(/^#(?=\d)/, ''))
  if (!words.length) return true
  const { item, feature, epic } = row
  const text = [item.id, item.title, item.workItemType, item.state, feature?.title, epic?.title, item.areaPath, item.iterationPath, item.tags].filter((value) => value != null && value !== '').join(' ').toLowerCase()
  return words.every((word) => text.includes(word))
}

// Features that need my month Time Writing task: pending, outside the absence Epic, and either assigned to me or
// holding a pending item of mine. Status comes from the cached backlog; creation re-checks Azure before writing.
// Shared activities: a pending Feature owned by someone else is also mine to write time on when I had a month Task
// under it (any month) or its Description @mentions me (my name, letter case ignored).
export interface MonthTaskCandidate { feature: AzureWorkItem; storyTitle: string; taskTitle: string; status: 'exists' | 'needs-task' | 'needs-story' | 'conflict'; shared?: { owner: string; reason: 'earlier-task' | 'mention' }; leave?: boolean; story?: AzureWorkItem; kind?: AbsenceStoryType }
// The stories a person keeps under their own Feature of the Team Holidays and Training Epic (ATM-27), one per type, titled
// "<Name> | <Type> | Time Writing". A story's type is read from its title ("training" or a Training / NPRA tag: CAP-32).
export const absenceStoryTypes = ['PTO', 'Training', 'Sick Leave', 'Unplanned Leave'] as const
export type AbsenceStoryType = typeof absenceStoryTypes[number]
// CAP-46 (KB-42): by the Bucket rules, as the capacity figures; undefined when no word says which.
export function absenceStoryType(story: Pick<AzureWorkItem, 'title' | 'workItemType' | 'tags'>, rules: BucketRules = defaultBucketRules): AbsenceStoryType | undefined {
  if (isTrainingWorkBy(rules, story)) return 'Training'
  const kind = absenceKindBy(rules, [story.title])
  return kind === 'Other absence' ? undefined : kind
}
export const absenceStoryTitle = (name: string, type: AbsenceStoryType) => `${name.trim()} | ${type} | Time Writing`
// ACT-30: what a leave or training row of Time Writing is — the type of its User Story (else of the Task itself): PTO,
// Sick Leave, Unplanned Leave or Training; "Leave" only when neither title says which. `detail` is the User Story's own
// title when it says more than the standard "<Name> | <Type> | Time Writing" (a named training, for example).
export function absenceRowLabel(story: Pick<AzureWorkItem, 'title' | 'workItemType' | 'tags'> | undefined, task?: Pick<AzureWorkItem, 'title' | 'workItemType' | 'tags'>, training = false, rules: BucketRules = defaultBucketRules): { label: AbsenceStoryType | 'Leave'; detail?: string } {
  // A row counted as training (CAP-32: a training word or tag on the Task or its story) always reads Training, as its colour does.
  const label = training ? 'Training' : (story && absenceStoryType(story, rules)) ?? (task && absenceStoryType(task, rules)) ?? 'Leave'
  const title = story?.title.trim() ?? ''
  // Standard: "<Name> <sep> [<Type> <sep>] Time Writing" with the separators Time Writing stories use (|, -, _).
  const sep = String.raw`(?:\s*\|\s*|\s[-_]\s*)`
  const standard = new RegExp(`^.+?${sep}(?:(?:pto|training|sick leave|unplanned leave)${sep})?time writing\\s*$`, 'i').test(title)
  return title && !standard ? { label, detail: title } : { label }
}
const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }
// The Description as plain text: tags dropped, the common entities decoded, spaces collapsed.
const plainText = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, name: string) => entities[name]).replace(/\s+/g, ' ')
// Azure DevOps writes an @mention as a link "@Display Name"; a typed "@Display Name" counts the same.
export function mentions(description: string | undefined, me: Me) {
  const name = me.name?.trim().toLowerCase()
  if (!description || !name) return false
  const text = plainText(description).toLowerCase(), wanted = `@${name}`
  for (let at = text.indexOf(wanted); at >= 0; at = text.indexOf(wanted, at + 1)) if (!/[\p{L}\p{N}]/u.test(text[at + wanted.length] ?? '')) return true
  return false
}
// ACT-31 (KB-242): the shared-time rule (CAP-10, CAP-11) of an item or of anything above it — a holiday or common
// activity Feature or Epic (mapped, or a "Public Holidays - <Region>" Feature under the absence Epic), the item itself
// included. Such an item belongs to everyone in its scope, never to the person it is assigned to.
export type SharedTimeSettings = Partial<Pick<CapacitySettings, 'sharedTime' | 'absenceEpicId' | 'bucketRules'>>
// ACT-33: work rows first, then the absence rows, each part keeping the order it had (the sort) — the export of
// Your activities follows the section split of the screen.
// ACT-33: the "Leave and holidays" block of Time Writing holds the leave and public holiday
// rows only (kind 'leave'; a public holiday row is a leave-kind row); work and training rows stay above the divider.
export const inLeaveBlock = (row: { kind: 'work' | 'leave' | 'training' }) => row.kind === 'leave'
export const absenceLast = <T>(rows: T[], isAbsence: (row: T) => boolean): T[] => [...rows.filter((row) => !isAbsence(row)), ...rows.filter(isAbsence)]

export function sharedTimeAbove(item: AzureWorkItem, chain: AzureWorkItem[], settings: SharedTimeSettings = {}) {
  return sharedTimeOf(item, [item, ...chain], { ...defaultCapacitySettings, absenceEpicId: settings.absenceEpicId ?? -1, sharedTime: settings.sharedTime })
}
// Leave (ATM-24): my PTO / Sick Leave / Unplanned Leave Features under the Team Holidays and Training Epic — assigned
// to me or holding a User Story of mine, not finished, not training — offered apart in Bulk actions, never counted as a
// missing month Task (leave is not every month). Same story and Task rules as work.
// ACT-31 (KB-242): a holiday or common-activity Feature under the Epic (shared time, sharedTimeAbove) is never a person's
// leave Feature, even when it or its story is assigned to them: its Tasks count for everyone in scope (CAP-11), so leave
// booked there would be taken off everyone's capacity as a holiday.
export function leaveTaskCandidates(items: AzureWorkItem[], me: Me, monthLabel: string, absenceEpicId?: number, settings: SharedTimeSettings = {}): MonthTaskCandidate[] {
  if (absenceEpicId == null) return []
  const chainOf = ancestry(items), rules = rulesOf(settings)
  const underEpic = (item: AzureWorkItem) => chainOf(item).some((entry) => entry.workItemType === 'Epic' && entry.id === absenceEpicId)
  const shared = (item: AzureWorkItem) => Boolean(sharedTimeAbove(item, chainOf(item), { ...settings, absenceEpicId }))
  const featureIds = new Set<number>()
  for (const item of items) {
    if (!isMine(item, me) || item.state.trim().toLowerCase() === 'removed' || !underEpic(item) || timeWritingMonth(item.title) || shared(item)) continue
    const feature = item.workItemType === 'Feature' ? item : item.workItemType === 'User Story' ? chainOf(item).find((entry) => entry.workItemType === 'Feature') : undefined
    if (feature && isPending(feature)) featureIds.add(feature.id)
  }
  // ATM-26: a person's Feature under the Epic holds one story per type (PTO, Training, Sick Leave, Unplanned Leave): one
  // row per open story of theirs, the month Task going under that story. ATM-27: each type without a story of theirs
  // gets a row that creates "<Name> | <Type> | Time Writing" and its month Task. Training rows sit in the same list.
  const month = timeWritingMonth(monthLabel) ?? ''
  const rows: MonthTaskCandidate[] = []
  const legacy = new Set<number>()
  for (const feature of items.filter((item) => featureIds.has(item.id)).sort((a, b) => a.title.localeCompare(b.title))) {
    const live = items.filter((story) => story.parentId === feature.id && story.workItemType === 'User Story' && isMine(story, me) && story.state.trim().toLowerCase() !== 'removed')
    // A Feature named after one type (an older layout: "Ana Costa - PTO", "Training") is offered only that type, and a
    // story under it without a type of its own is of that type.
    const own = absenceStoryType({ ...feature, workItemType: 'User Story' }, rules)
    const kindOf = (story: AzureWorkItem) => absenceStoryType(story, rules) ?? own
    for (const story of live.filter(isPending).sort((a, b) => a.title.localeCompare(b.title))) {
      const has = items.some((task) => task.parentId === story.id && task.workItemType === 'Task' && task.state.trim().toLowerCase() !== 'removed' && ownsTask(task, feature, me) && timeWritingMonth(task.title) === month)
      const kind = kindOf(story)
      rows.push({ feature, story, storyTitle: story.title, taskTitle: `${monthLabel} | ${story.title.trim()}`, status: has ? 'exists' : 'needs-task', leave: true, ...(kind ? { kind } : {}) })
    }
    const name = me.name?.trim() || (isMine(feature, me) ? feature.assignedTo.trim() : '') || live[0]?.assignedTo.trim() || ''
    if (!name) { if (!live.length) legacy.add(feature.id); continue }
    // KB-417: a type whose month Task the person already has is not offered again, also when its story is closed or is not
    // assigned to them.
    const stories = new Map(items.filter((story) => story.parentId === feature.id && story.workItemType === 'User Story').map((story) => [story.id, story]))
    const taken = items.filter((task) => task.workItemType === 'Task' && (stories.has(task.parentId!) || task.parentId === feature.id) && task.state.trim().toLowerCase() !== 'removed' && ownsTask(task, feature, me) && timeWritingMonth(task.title) === month)
      .map((task) => { const story = stories.get(task.parentId!); return (story && kindOf(story)) ?? absenceStoryType({ ...task, workItemType: 'User Story' }, rules) })
    const present = new Set([...live.filter(isPending).map(kindOf), ...taken])
    for (const kind of own ? [own] : absenceStoryTypes) if (!present.has(kind)) {
      const storyTitle = absenceStoryTitle(name, kind)
      rows.push({ feature, storyTitle, taskTitle: `${monthLabel} | ${storyTitle}`, status: 'needs-story', leave: true, kind })
    }
  }
  // A Feature without a name to build the titles from keeps one row by the Time Writing rules (ATM-24/25).
  for (const row of monthRows(items, me, monthLabel, legacy, new Map())) rows.push({ ...row, leave: true })
  return rows
}
// ACT-31 (KB-242): a Feature mapped as holidays (CAP-10) is never missing a person's month Task, wherever it sits: its
// Tasks are everyone's holidays in scope, not the person's work. (Common activities are kept.)
export function monthTaskCandidates(items: AzureWorkItem[], me: Me, monthLabel: string, absenceEpicId?: number, settings: SharedTimeSettings = {}): MonthTaskCandidate[] {
  const chainOf = ancestry(items)
  // The Team Holidays and Training Epic is left out: its leave and training stories have their own list (ATM-24, ATM-27).
  const holiday = (item: AzureWorkItem) => sharedTimeAbove(item, chainOf(item), { ...settings, absenceEpicId })?.kind === 'holiday'
  const inAbsence = (item: AzureWorkItem) => (absenceEpicId != null && chainOf(item).some((entry) => entry.workItemType === 'Epic' && entry.id === absenceEpicId)) || holiday(item)
  const storyIds = timeWritingStoryIds(items)
  const featureIds = new Set<number>()
  // ATM-23: a Feature in my name, or an active Feature holding a User Story in my name — in any state but Removed, my own
  // Time Writing story included, as on a Feature shared by two people who each keep their own stories — or a pending
  // Task / Bug of mine (month Tasks count through "earlier-task" below).
  for (const item of items) {
    if (!isMine(item, me) || inAbsence(item) || item.state.trim().toLowerCase() === 'removed' || timeWritingMonth(item.title)) continue
    if (item.workItemType === 'Feature') { if (isPending(item)) featureIds.add(item.id); continue }
    if (item.workItemType !== 'User Story' && (!isPending(item) || storyIds.has(item.id))) continue
    const feature = chainOf(item).find((entry) => entry.workItemType === 'Feature'); if (feature && isPending(feature)) featureIds.add(feature.id)
  }
  const shared = new Map<number, 'earlier-task' | 'mention'>()
  for (const item of items) {
    if (item.workItemType !== 'Task' || !isMine(item, me) || !timeWritingMonth(item.title)) continue
    const feature = chainOf(item).find((entry) => entry.workItemType === 'Feature')
    if (feature && !featureIds.has(feature.id) && isPending(feature) && !inAbsence(item)) shared.set(feature.id, 'earlier-task')
  }
  for (const feature of items) if (feature.workItemType === 'Feature' && !featureIds.has(feature.id) && !shared.has(feature.id) && isPending(feature) && !inAbsence(feature) && mentions(feature.description, me)) shared.set(feature.id, 'mention')
  for (const id of shared.keys()) featureIds.add(id)
  return monthRows(items, me, monthLabel, featureIds, shared)
}
function monthRows(items: AzureWorkItem[], me: Me, monthLabel: string, featureIds: Set<number>, shared: Map<number, 'earlier-task' | 'mention'>): MonthTaskCandidate[] {
  const month = timeWritingMonth(monthLabel) ?? ''
  const childrenOf = (id: number) => items.filter((item) => item.parentId === id)
  return items.filter((item) => featureIds.has(item.id)).sort((a, b) => a.title.localeCompare(b.title)).map((feature) => {
    const storyTitle = `${feature.title.trim()} - Time Writing`, taskTitle = `${monthLabel} | ${feature.title.trim()}`
    const children = childrenOf(feature.id)
    const plan = planMonthStory(children.filter((item) => item.workItemType === 'User Story').map((story) => ({ story, tasks: childrenOf(story.id) })), children.filter((item) => item.workItemType === 'Task'), month, storyTitle, (entry) => entry.workItemType === 'Task' ? ownsTask(entry, feature, me) : isMine(entry, me))
    const status = plan.status === 'exists' ? 'exists' as const : plan.status === 'use' ? 'needs-task' as const : plan.status === 'create' ? 'needs-story' as const : 'conflict' as const
    const reason = shared.get(feature.id)
    return { feature, storyTitle: plan.status === 'use' ? plan.story.title : storyTitle, taskTitle, status, ...(reason ? { shared: { owner: feature.assignedTo.trim() || 'nobody', reason } } : {}) }
  })
}

// Add a new activity on Time Writing (ACT-04, ACT-08, ACT-17): the Epics offered — the Active ones; ACT-32: for a User
// Story or a Task (kinds 'story' and 'work') also the Team Holidays and Training Epic while it is not finished (its
// month Tasks keep their own Leave and training list, ATM-24) — and the person's own Features (assigned to them, or
// holding a User Story or Task of theirs) in state Active or New under them, under `epicId` when one is chosen. A Feature
// mapped as holidays (ACT-31, CAP-10) is never offered: its Tasks are everyone's holidays in scope, not the person's.
export type AddActivityKind = 'task' | 'story' | 'work' | 'feature'
export function addActivityChoices(items: AzureWorkItem[], me: Me, kind: AddActivityKind, absenceEpicId?: number, settings: SharedTimeSettings = {}, epicId?: number) {
  const chainOf = ancestry(items)
  const withAbsence = kind === 'story' || kind === 'work'
  const epics = items.filter((item) => item.workItemType === 'Epic' && (item.id !== absenceEpicId ? item.state.trim().toLowerCase() === 'active' : withAbsence && isPending(item))).sort((a, b) => a.title.localeCompare(b.title))
  const epicIds = new Set(epics.map((epic) => epic.id))
  const epicOf = (item: AzureWorkItem) => chainOf(item).find((entry) => entry.workItemType === 'Epic')
  const featureOf = (item: AzureWorkItem) => item.workItemType === 'Feature' ? item : chainOf(item).find((entry) => entry.workItemType === 'Feature')
  const own = new Set(items.flatMap((item) => isMine(item, me) ? [featureOf(item)?.id].filter((id): id is number => id != null) : []))
  const features = items.filter((item) => {
    if (item.workItemType !== 'Feature' || !own.has(item.id) || !['active', 'new'].includes(item.state.trim().toLowerCase())) return false
    const epic = epicOf(item)?.id ?? -1
    return epicIds.has(epic) && (epicId == null || epic === epicId) && sharedTimeAbove(item, chainOf(item), { ...settings, absenceEpicId })?.kind !== 'holiday'
  }).sort((a, b) => a.title.localeCompare(b.title))
  return { epics, features }
}

// Dated iterations from Azure (path + start/finish), as read for the Sprint picker.
export interface DatedIteration { path: string; attributes?: { startDate?: string; finishDate?: string } }
// A Sprint is past when its finish date is before today (UTC, NAV-51). Undated or unknown iterations are not past.
export function isPastSprint(path: string, iterations: DatedIteration[], date = new Date()) {
  const sprint = iterations.find((item) => item.path.trim().toLowerCase() === path.trim().toLowerCase())
  const finish = sprint?.attributes?.finishDate?.slice(0, 10)
  return Boolean(finish && /^\d{4}-\d{2}-\d{2}$/.test(finish) && finish < utcToday(date))
}

// Move to the current Sprint applies only to my pending User Stories sitting in a past Sprint. Stories already in the
// current or a future Sprint, in an undated iteration (only a PI: undatedCandidates) and all other work item types are not in this list.
// states: which of them to move — New, Active, or both (other pending states are left alone).
export type MoveStates = 'new' | 'active' | 'both'
export const matchesMoveStates = (state: string, states: MoveStates) => { const value = state.trim().toLowerCase(); return states === 'both' ? value === 'new' || value === 'active' : value === states }
// Time Writing items are operational (ATM-33): never listed or moved here — they get their Sprint when created (BKL-60)
// or with Move Time Writing items to the current Sprint (BKL-61).
export function moveCandidates(items: AzureWorkItem[], me: Me, target: string, iterations: DatedIteration[], absenceEpicId?: number, date = new Date(), states: MoveStates = 'both') {
  return myPendingWork(items, me, absenceEpicId).filter(({ item }) => item.workItemType === 'User Story' && !isTimeWritingItem(item) && matchesMoveStates(item.state, states) && item.iterationPath.trim().toLowerCase() !== target.trim().toLowerCase() && isPastSprint(item.iterationPath, iterations, date))
}

// ATM-35: an iteration without a Sprint: a PI (or any path above a Sprint), or a listed one without a finish date and with
// nothing below it. A path the team does not list, and one with no iterations read, is not known and counts as neither.
export function isWithoutSprint(path: string, iterations: DatedIteration[]) {
  const key = path.trim().toLowerCase()
  if (!key) return false
  if (iterations.some((entry) => entry.path.trim().toLowerCase().startsWith(`${key}\\`))) return true
  const listed = iterations.find((entry) => entry.path.trim().toLowerCase() === key)
  return Boolean(listed && !listed.attributes?.finishDate)
}
// ATM-35: my pending User Stories with no Sprint, which the person may choose to move; the same stories and states as moveCandidates.
export function undatedCandidates(items: AzureWorkItem[], me: Me, iterations: DatedIteration[], absenceEpicId?: number, states: MoveStates = 'both') {
  return myPendingWork(items, me, absenceEpicId).filter(({ item }) => item.workItemType === 'User Story' && !isTimeWritingItem(item) && matchesMoveStates(item.state, states) && isWithoutSprint(item.iterationPath, iterations))
}

// Everyone in the backlog with an Azure email (for choosing who a new work item is assigned to), sorted by name. A name
// used with more than one email shows the email too, so the choice is never ambiguous.
export function assignablePeople(items: AzureWorkItem[]) {
  const byEmail = new Map<string, string>()
  for (const item of items) if (item.assignedToEmail && item.assignedTo.trim() && !byEmail.has(item.assignedToEmail)) byEmail.set(item.assignedToEmail, item.assignedTo.trim())
  const counts = new Map<string, number>()
  for (const name of byEmail.values()) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...byEmail.entries()].map(([email, name]) => ({ email, name: (counts.get(name) ?? 0) > 1 ? `${name} (${email})` : name })).sort((a, b) => a.name.localeCompare(b.name))
}

// State checks over the person's Features and User Stories (work under the absence Epic left out):
//  - a Feature whose User Stories are all Closed should be Closed too;
//  - a User Story whose Tasks are all Closed should be Closed too;
//  - an Active Feature should have at least one Active User Story;
//  - a New Feature with an Active User Story should be Active (ATM-28).
// Only items with children of that kind are judged; Removed children are ignored.
export type StateCheckKind = 'close-feature' | 'close-story' | 'feature-needs-active-story' | 'activate-feature' | 'feature-old-pi'
export interface StateCheck { kind: StateCheckKind; item: AzureWorkItem; children: AzureWorkItem[]; targetPi?: string }
// ATM-30: the PI part of an Iteration Path — up to and including the first segment named PI or Program Increment
// ("Quality\\PI 2026.4\\Sprint 2" → "Quality\\PI 2026.4"); undefined when the path has none. PIR-25: "PI" may be
// followed directly by its number ("PI26.4").
export function piPathOf(iterationPath: string | undefined) {
  const parts = (iterationPath ?? '').split('\\')
  const at = parts.findIndex((part) => /\b(?:pi(?:\b|(?=\d))|program\s*increment\b)/i.test(part))
  return at < 0 ? undefined : parts.slice(0, at + 1).join('\\')
}
export const piName = (path: string) => path.slice(path.lastIndexOf('\\') + 1)
// PIR-02: true when PI a is later than PI b, compared by the PI's name with its numbers ("PI 2026.10" after "PI 2026.9").
export const laterPi = (a: string, b: string) => piName(a).localeCompare(piName(b), undefined, { numeric: true, sensitivity: 'base' }) > 0
const stateIs = (item: Pick<AzureWorkItem, 'state'>, state: string) => item.state.trim().toLowerCase() === state
export function stateChecks(items: AzureWorkItem[], me: Me, absenceEpicId?: number): StateCheck[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  const underAbsence = (item: AzureWorkItem) => { const seen = new Set<number>(); for (let current: AzureWorkItem | undefined = item; current && !seen.has(current.id); current = current.parentId == null ? undefined : byId.get(current.parentId)) { if (current.id === absenceEpicId) return true; seen.add(current.id) } return false }
  const children = new Map<number, AzureWorkItem[]>()
  // ATM-33: Time Writing stories and month Tasks are neither checked nor counted as children (operational, not work);
  // the tree still lists them below a check (stateCheckChildren), marked "Time Writing · not counted".
  for (const item of items) if (item.parentId != null && !stateIs(item, 'removed') && !isTimeWritingItem(item)) children.set(item.parentId, [...(children.get(item.parentId) ?? []), item])
  const checks: StateCheck[] = []
  for (const item of items.filter((entry) => isMine(entry, me) && !stateIs(entry, 'closed') && !stateIs(entry, 'removed') && !underAbsence(entry) && !isTimeWritingItem(entry)).sort((a, b) => a.id - b.id)) {
    if (item.workItemType === 'Feature') {
      const stories = (children.get(item.id) ?? []).filter((child) => child.workItemType === 'User Story')
      if (stories.length && stories.every((story) => stateIs(story, 'closed'))) checks.push({ kind: 'close-feature', item, children: stories })
      else if (stateIs(item, 'active') && !stories.some((story) => stateIs(story, 'active'))) checks.push({ kind: 'feature-needs-active-story', item, children: stories })
      else if (stateIs(item, 'new') && stories.some((story) => stateIs(story, 'active'))) checks.push({ kind: 'activate-feature', item, children: stories.filter((story) => stateIs(story, 'active')) })
      // ATM-30: an Active Feature left in an older PI while its Active User Stories sit in a later one.
      if (stateIs(item, 'active')) {
        const active = stories.filter((story) => stateIs(story, 'active'))
        const target = active.map((story) => piPathOf(story.iterationPath)).filter((path): path is string => Boolean(path)).reduce<string | undefined>((latest, path) => !latest || laterPi(path, latest) ? path : latest, undefined)
        const own = piPathOf(item.iterationPath)
        if (target && (!own || laterPi(target, own))) checks.push({ kind: 'feature-old-pi', item, children: active.filter((story) => piPathOf(story.iterationPath)?.toLowerCase() === target.toLowerCase()), targetPi: target })
      }
    } else if (item.workItemType === 'User Story') {
      const tasks = (children.get(item.id) ?? []).filter((child) => child.workItemType === 'Task')
      if (tasks.length && tasks.every((task) => stateIs(task, 'closed'))) checks.push({ kind: 'close-story', item, children: tasks })
    }
  }
  return checks
}

// What may be done to an item from My Tasks [Board]: a New Feature or User Story is set to Active; only an Active one
// is Closed (nothing in any other state). Tasks and Bugs are closed directly.
// ATM-28: a Feature becomes Active only when one of its User Stories (any, Removed ones aside) is Active.
export const hasActiveStory = (items: Pick<AzureWorkItem, 'parentId' | 'workItemType' | 'state'>[], featureId: number) => items.some((entry) => entry.parentId === featureId && entry.workItemType === 'User Story' && stateIs(entry, 'active'))
export const stagedTypes = ['Feature', 'User Story'] as const
// items given: a New Feature is offered Active only when one of its User Stories is Active (ATM-28).
export function nextStateFor(item: Pick<AzureWorkItem, 'workItemType' | 'state'> & { id?: number }, items?: Pick<AzureWorkItem, 'parentId' | 'workItemType' | 'state'>[]): { state: 'Active' | 'Closed'; label: string } | null {
  if (!(stagedTypes as readonly string[]).includes(item.workItemType)) return { state: 'Closed', label: `Close ${item.workItemType}` }
  if (stateIs(item, 'new') && item.workItemType === 'Feature' && items && item.id != null && !hasActiveStory(items, item.id)) return null
  if (stateIs(item, 'new')) return { state: 'Active', label: `Set ${item.workItemType} to Active` }
  if (stateIs(item, 'active')) return { state: 'Closed', label: `Close ${item.workItemType}` }
  return null
}

// After a close, the follow-up question: closing a Feature offers to close its open User Stories (not Closed, not
// Removed); closing the last open User Story of a Feature offers to close the Feature too (a Feature already Closed
// or Removed is left alone). The states to write per item follow the staged rule: New → Active → Closed.
export type CloseFollowUp = { kind: 'stories'; feature: AzureWorkItem; stories: AzureWorkItem[] } | { kind: 'feature'; feature: AzureWorkItem; story: AzureWorkItem } | null
export function closeFollowUp(items: AzureWorkItem[], closed: Pick<AzureWorkItem, 'id' | 'workItemType' | 'parentId' | 'organization' | 'project'>): CloseFollowUp {
  const live = items.filter((item) => !stateIs(item, 'removed') && item.organization === closed.organization && item.project === closed.project)
  if (closed.workItemType === 'Feature') {
    const feature = live.find((item) => item.id === closed.id)
    const stories = live.filter((item) => item.parentId === closed.id && item.workItemType === 'User Story' && !stateIs(item, 'closed')).sort((a, b) => a.id - b.id)
    return feature && stories.length ? { kind: 'stories', feature, stories } : null
  }
  if (closed.workItemType === 'User Story' && closed.parentId != null) {
    const feature = live.find((item) => item.id === closed.parentId && item.workItemType === 'Feature')
    const story = live.find((item) => item.id === closed.id)
    if (!feature || !story || stateIs(feature, 'closed')) return null
    const others = live.filter((item) => item.parentId === feature.id && item.workItemType === 'User Story' && item.id !== closed.id)
    return others.every((entry) => stateIs(entry, 'closed')) ? { kind: 'feature', feature, story } : null
  }
  return null
}
export const closeStates = (item: Pick<AzureWorkItem, 'workItemType' | 'state'>): ('Active' | 'Closed')[] => !(stagedTypes as readonly string[]).includes(item.workItemType) ? ['Closed'] : stateIs(item, 'new') ? ['Active', 'Closed'] : stateIs(item, 'active') ? ['Closed'] : []
export function followUpQuestion(follow: NonNullable<CloseFollowUp>) {
  if (follow.kind === 'stories') return `Feature #${follow.feature.id} is Closed. Also close its ${follow.stories.length} open User Stor${follow.stories.length === 1 ? 'y' : 'ies'} in Azure DevOps?\n${follow.stories.map((story) => `#${story.id} ${story.title} (${story.state})`).join('\n')}`
  return `#${follow.story.id} was the last open User Story of Feature #${follow.feature.id} “${follow.feature.title}” (${follow.feature.state}). Also close the Feature in Azure DevOps?`
}

// The work under a Feature on My Tasks [Board]: its direct children (User Stories, Bugs, Tasks; any state but Removed)
// in ascending ID order, each with its own children the same way. Items of other people are included: the point is
// to see the whole Feature.
export interface FeatureChild { item: AzureWorkItem; children: AzureWorkItem[] }
// ATM-34: `keep` narrows what is listed — an item directly under the Feature, and each item under a kept one, is listed
// only when keep(item, chain) says so (chain: the kept item above it; the Feature itself is not part of it). For a
// Feature under the Team Holidays and Training Epic the board passes isAbsenceTraining: training only, never leave.
export function featureChildren(items: AzureWorkItem[], feature: Pick<AzureWorkItem, 'id' | 'organization' | 'project'>, keep?: (item: AzureWorkItem, chain: AzureWorkItem[]) => boolean): FeatureChild[] {
  const live = items.filter((item) => item.state.trim().toLowerCase() !== 'removed' && item.organization === feature.organization && item.project === feature.project)
  const childrenOf = (id: number, chain: AzureWorkItem[]) => live.filter((item) => item.parentId === id && item.id !== id && (!keep || keep(item, chain))).sort((a, b) => a.id - b.id)
  return childrenOf(feature.id, []).map((item) => ({ item, children: childrenOf(item.id, [item]) }))
}

// "Complete children" is offered only for a Feature without any optional User Story: a User Story under it (not
// Removed) that is not its Time Writing story. Once one exists, the Feature's children were created and the action
// is hidden; single stories are still added with ＋ User Story.
export function hasOptionalStories(items: AzureWorkItem[], feature: Pick<AzureWorkItem, 'id' | 'organization' | 'project'>) {
  const stories = items.filter((item) => item.workItemType === 'User Story' && item.parentId === feature.id && item.state.trim().toLowerCase() !== 'removed' && item.organization === feature.organization && item.project === feature.project)
  if (!stories.length) return false
  const timeWriting = timeWritingStoryIds(items)
  return stories.some((story) => !timeWriting.has(story.id))
}

// BKL-46: the items a filter picks, every item above them for context and every item below them — below only for the
// items for which `below` says so (Unassigned keeps only the context above, or every unassigned Epic would bring all).
export function withContext(items: AzureWorkItem[], picked: (item: AzureWorkItem) => boolean, below: (item: AzureWorkItem) => boolean = () => true): AzureWorkItem[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  const children = new Map<number, AzureWorkItem[]>()
  for (const item of items) if (item.parentId != null) children.set(item.parentId, [...(children.get(item.parentId) ?? []), item])
  const keep = new Set<number>()
  const down = (item: AzureWorkItem) => { if (keep.has(item.id)) return; keep.add(item.id); for (const child of children.get(item.id) ?? []) down(child) }
  for (const item of items) {
    if (!picked(item)) continue
    if (below(item)) down(item); else keep.add(item.id)
    const seen = new Set([item.id]); let up = item.parentId == null ? undefined : byId.get(item.parentId)
    while (up && !seen.has(up.id)) { keep.add(up.id); seen.add(up.id); up = up.parentId == null ? undefined : byId.get(up.parentId) }
  }
  return items.filter((item) => keep.has(item.id))
}
// The Feature a "＋ Time Writing Task" button works on (BKL-22): the row itself, or the Feature above a User Story.
export function featureOf(items: AzureWorkItem[], item: AzureWorkItem): AzureWorkItem | undefined {
  if (item.workItemType === 'Feature') return item
  const byId = new Map(items.map((entry) => [entry.id, entry])); const seen = new Set<number>()
  for (let up = item.parentId == null ? undefined : byId.get(item.parentId); up && !seen.has(up.id); up = up.parentId == null ? undefined : byId.get(up.parentId)) { if (up.workItemType === 'Feature') return up; seen.add(up.id) }
  return undefined
}

// ATM-29: State checks as a tree — the items shown below a check's row (a Feature's User Stories, a User Story's Tasks;
// Removed ones left out) and whether a row below may be set Active there (only the person's own New User Stories).
// ATM-33: Time Writing stories and month Tasks are listed below too (traceable, marked "Time Writing · not counted" by
// the page) but never offered Active here: they satisfy no state rule.
export function stateCheckChildren(items: AzureWorkItem[], item: Pick<AzureWorkItem, 'id' | 'workItemType' | 'organization' | 'project'>) {
  const type = item.workItemType === 'Feature' ? 'User Story' : item.workItemType === 'User Story' ? 'Task' : ''
  return items.filter((child) => child.parentId === item.id && child.workItemType === type && child.organization === item.organization && child.project === item.project && !stateIs(child, 'removed')).sort((a, b) => a.id - b.id)
}
export const canActivateHere = (child: Pick<AzureWorkItem, 'workItemType' | 'title' | 'state' | 'assignedTo' | 'assignedToEmail'>, me: Me) => child.workItemType === 'User Story' && !isTimeWritingItem(child) && stateIs(child, 'new') && isMine(child, me)

// CAP-56: every name the person goes by on the board — the chosen / derived name and each Assigned To display name of
// items carrying their work email (letter case ignored) — so their own figures are found whichever name Azure DevOps shows.
export function myNames(items: Pick<AzureWorkItem, 'assignedTo' | 'assignedToEmail'>[], me: Me) {
  const email = me.email?.trim().toLowerCase()
  const names = new Set<string>(me.name?.trim() ? [me.name.trim()] : [])
  if (email) for (const item of items) if (item.assignedTo && item.assignedToEmail?.trim().toLowerCase() === email) names.add(item.assignedTo)
  // CAP-71: capacity shows one person under one spelling: every spelling apart from letter case and spaces is theirs too.
  const keys = new Set([...names].map(personKey))
  for (const item of items) if (item.assignedTo && !names.has(item.assignedTo) && keys.has(personKey(item.assignedTo))) names.add(item.assignedTo)
  return [...names]
}

// ACT-21: Time Writing lists in order of Feature number (ID, lowest first): a row's Feature is its own item when that is
// a Feature, else the Feature above it; a row with no Feature above it comes after, by its own ID.
export function byFeatureNumber<T extends { link?: AzureWorkItem }>(items: AzureWorkItem[]) {
  const key = (row: T) => { const link = row.link; if (!link) return [1, Number.MAX_SAFE_INTEGER] as const; const feature = featureOf(items, link); return feature ? [0, feature.id] as const : [1, link.id] as const }
  return (a: T, b: T) => { const [ga, ia] = key(a), [gb, ib] = key(b); return ga - gb || ia - ib }
}

// NAV-47: who My dashboard shows — the person viewed as, else your work email (and its name), else the name you chose
// before an email was set; never another person chosen with the Person picker.
export function selfOf(email: string, nameFromEmail: string | undefined, chosen: string, viewed?: Me): Me {
  if (viewed) return viewed
  if (email) return { email, ...(nameFromEmail ? { name: nameFromEmail } : {}) }
  return chosen ? { name: chosen } : {}
}

// ACT-29: the IDs behind a Time Writing row, to check which Feature a Task is tagged to — the Task, its parent User
// Story (none when the Task's parent is not a User Story) and the Feature above it, all by the parent links: the same
// chain the row's Feature comes from, so the Feature shown always sits above the User Story shown.
export function monthTaskLinks(items: AzureWorkItem[], task: AzureWorkItem | undefined): { task?: AzureWorkItem; story?: AzureWorkItem; feature?: AzureWorkItem } {
  if (!task) return {}
  const parent = task.parentId == null ? undefined : items.find((item) => item.id === task.parentId)
  const story = parent?.workItemType === 'User Story' ? parent : undefined
  const feature = featureOf(items, story ?? task)
  return { task, ...(story ? { story } : {}), ...(feature ? { feature } : {}) }
}

// BKL-61: the one-off move of Time Writing items to the current Sprint (Sprint check). The person's open (not Closed, not
// Removed) Time Writing items still at the project root, as created before BKL-60: their month Tasks of the current or a
// later month (UTC, NAV-51), and their Time Writing stories that hold such a month Task or none at all (a story left with
// only earlier months' Tasks stays where it is). Ascending ID.
export function timeWritingMoveCandidates(items: AzureWorkItem[], me: Me, date = new Date()): AzureWorkItem[] {
  const month = utcToday(date).slice(0, 7)
  const open = (item: AzureWorkItem) => !stateIs(item, 'closed') && !stateIs(item, 'removed')
  const atRoot = (item: AzureWorkItem) => item.iterationPath.trim().toLowerCase() === item.project.trim().toLowerCase()
  const due = (task: AzureWorkItem) => (timeWritingMonth(task.title) ?? '') >= month
  const monthTasks = items.filter((item) => item.workItemType === 'Task' && timeWritingMonth(item.title) != null && !stateIs(item, 'removed'))
  return items.filter((item) => {
    if (!isMine(item, me) || !open(item) || !atRoot(item)) return false
    if (item.workItemType === 'Task') return timeWritingMonth(item.title) != null && due(item)
    if (!isTimeWritingStory(item)) return false
    const under = monthTasks.filter((task) => task.parentId === item.id && task.organization === item.organization && task.project === item.project)
    return !under.length || under.some(due)
  }).sort((a, b) => a.id - b.id)
}
