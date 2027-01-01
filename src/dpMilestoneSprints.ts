import type { AzureWorkItem } from './domain'
import { isTimeWritingStory } from './azureInsights.ts'
import type { AzureIteration } from './azureRead.ts'
import { dpBoardCandidates, dpBoardMatch, type BoardMatch, type DpBoardCandidates } from './dpBoardMatch.ts'
import { utcDay } from './dpBulkDates.ts'
import { dpReleaseKey, dpReleaseName } from './dpMilestones.ts'
import type { DpMilestoneSprintSettings } from './dpMilestoneSprintSettings.ts'
import { fieldOf } from './fieldOf.ts'
import { isFinishedState } from './workStates.ts'

// DMS-01…DMS-09, DMS-16: the plan of DP milestone Sprints — pure, from data already loaded. For each release of the
// DP query (read only; its server may be on-premises) and each of its milestones PRD, SFV, DT and IQOQ: the milestone's
// User Story under the release's Feature on the Time Writing connection, the Sprint that holds the done day, and what
// is due — move and close (PRD, SFV, DT), move only (IQOQ; a person verifies and closes it) — or why nothing is.
// The background job, the DP table's column and the Admin preview all use this one plan, so what is shown is what is
// written. Nothing here reads or writes Azure DevOps.
export type MilestoneKind = 'PRD' | 'SFV' | 'DT' | 'IQOQ'
export const datedMilestones = [['PRD', 'DRPCDate', 'DRPCStatus'], ['SFV', 'DRfHDate', 'DRfHStatus'], ['DT', 'DDTDate', 'DDTStatus']] as const
export const milestoneKinds: readonly MilestoneKind[] = ['PRD', 'SFV', 'DT', 'IQOQ']

// DMS-04: the title starts with the milestone's name as a whole word ("PRD - Review…", "SFV: …"; not "DTX …").
const titleStarts: Record<MilestoneKind, RegExp> = { PRD: /^PRD(?![A-Za-z0-9])/i, SFV: /^SFV(?![A-Za-z0-9])/i, DT: /^DT(?![A-Za-z0-9])/i, IQOQ: /^(IQOQ|IOQO|IQ[/\- ]OQ)(?![A-Za-z0-9])/i }
export const milestoneOfTitle = (title: string): MilestoneKind | undefined => milestoneKinds.find((kind) => titleStarts[kind].test(title.trim()))

const dayOf = (iso: string | undefined) => iso?.slice(0, 10)
const isDated = (item: AzureIteration) => Boolean(dayOf(item.attributes?.startDate) && dayOf(item.attributes?.finishDate))
const under = (child: string, parent: string) => child.toLowerCase().startsWith(`${parent.toLowerCase()}\\`)
// DMS-05: a Sprint is a dated iteration with no dated iteration below it; finished Sprints count.
export const sprintsOf = (iterations: AzureIteration[]) => iterations.filter((item) => isDated(item) && !iterations.some((child) => under(child.path, item.path) && isDated(child)))
// The Sprint whose start day ≤ day ≤ finish day; the team's own first; more than one is reported, never guessed.
// A day between two Sprints (the product owner, 7 Dec 2026: "there is a brief period in dec where there is no
// Sprint.. Retain the user story / Feature in the last valid sprint"): the last Sprint that finished before the day —
// `gap` says so. No Sprint at or before the day: nothing.
export function sprintHoldingDay(iterations: AzureIteration[], day: string): { sprint?: AzureIteration; many?: AzureIteration[]; gap?: boolean } {
  const all = sprintsOf(iterations), ownFirst = (list: AzureIteration[]) => { const team = list.filter((item) => item.teamConfigured); return team.length ? team : list }
  const holding = ownFirst(all.filter((item) => dayOf(item.attributes!.startDate)! <= day && day <= dayOf(item.attributes!.finishDate)!))
  if (holding.length) return holding.length === 1 ? { sprint: holding[0] } : { many: holding }
  const before = ownFirst(all.filter((item) => dayOf(item.attributes!.finishDate)! < day))
  const lastFinish = before.map((item) => dayOf(item.attributes!.finishDate)!).sort().at(-1)
  const last = before.filter((item) => dayOf(item.attributes!.finishDate) === lastFinish)
  return last.length === 1 ? { sprint: last[0], gap: true } : last.length > 1 ? { many: last } : {}
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const dayText = (day: string) => `${Number(day.slice(8, 10))} ${months[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`
const isDone = (status: string | undefined) => (status ?? '').replace(/\s+/g, '').toLowerCase() === 'done'
const isOpen = (item: Pick<AzureWorkItem, 'state'>) => ['new', 'active'].includes(item.state.trim().toLowerCase())
const samePath = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const numbers = (items: AzureWorkItem[]) => items.map((item) => `#${item.id}`).join(' and ')

export interface MilestoneEntry {
  milestone: MilestoneKind
  // The done day (PRD, SFV, DT) or the day of the milestone whose Sprint IQOQ follows.
  day?: string
  story?: AzureWorkItem
  sprint?: AzureIteration
  // What the job writes: the Iteration Path to set (when it differs) and whether the story is then closed.
  moveTo?: string
  close: boolean
  // What the DP table shows; `skipped` says why nothing is written when something could have been expected.
  text: string
  skipped?: string
}
export interface ReleasePlan { key: string; name: string; rowIds: number[]; feature?: AzureWorkItem; entries: MilestoneEntry[]; skipped?: string }
export interface MilestonePlanInput {
  rows: AzureWorkItem[]
  board: AzureWorkItem[]
  candidates?: DpBoardCandidates
  // DMS-21: the matched Feature of a release as worked out earlier today (dpMilestoneMatches.ts); without it each release
  // is matched now, which is slow on a large board.
  featureOf?: (key: string, rows: AzureWorkItem[]) => BoardMatch
  iterations: AzureIteration[]
  settings: Pick<DpMilestoneSprintSettings, 'from'>
  today: string
  threshold?: number
}
export const isDue = (entry: MilestoneEntry) => Boolean(entry.story && (entry.moveTo || entry.close))

// DMS-02: whether one dated milestone is done across the rows of a release — its Status is Done — and its done day
// for the Sprint (DMS-05). done without a day: closed without a move, and noDay says why (no date, a day in the future).
// why: not done, or not handled (rows giving different days, a day before the from-day).
function doneDay(rows: AzureWorkItem[], name: MilestoneKind, dateField: string, statusField: string, today: string, from?: string): { done: boolean; day?: string; noDay?: string; why?: string } {
  const days = new Set<string>(); let why: string | undefined, done = false, open = ''
  for (const row of rows) {
    const status = fieldOf(row, statusField)?.trim(), day = utcDay(fieldOf(row, dateField))
    if (!isDone(status)) { why ??= `${name}: ${status || 'no status'}`; open ||= status || ''; continue }
    done = true
    if (day) days.add(day)
  }
  if (!done) return { done, why }
  // DMS-02: rows that contradict each other are reported, never decided.
  if (open) return { done: false, why: `${name}: its rows disagree (Done and ${open})` }
  if (days.size > 1) return { done: false, why: `${name}: its rows give different done days (${[...days].sort().map(dayText).join(' and ')})` }
  const day = [...days][0]
  if (!day) return { done, noDay: `${name}: Done without a date` }
  if (from && day < from) return { done: false, why: `${name}: done before ${dayText(from)} — not handled` }
  if (day > today) return { done, noDay: `${name}: Done on ${dayText(day)}, a day in the future` }
  return { done, day }
}

export function dpMilestonePlan({ rows, board, candidates, featureOf, iterations, settings, today, threshold = 80 }: MilestonePlanInput): ReleasePlan[] {
  let all = candidates
  const matchOf = featureOf ?? ((_key: string, releaseRows: AzureWorkItem[]) => dpBoardMatch(releaseRows[0], all ??= dpBoardCandidates(board), threshold))
  const byRelease = new Map<string, AzureWorkItem[]>()
  for (const row of rows) { const key = dpReleaseKey(row); byRelease.set(key, [...(byRelease.get(key) ?? []), row]) }
  const children = new Map<number, AzureWorkItem[]>()
  for (const item of board) if (item.parentId != null) children.set(item.parentId, [...(children.get(item.parentId) ?? []), item])
  const iterationOf = (path: string) => iterations.find((item) => samePath(item.path, path))
  const sprintName = (path: string) => iterationOf(path)?.name ?? path.split('\\').pop() ?? path

  return [...byRelease].map(([key, releaseRows]): ReleasePlan => {
    const { name, release } = dpReleaseName(releaseRows[0]), title = [name, release].filter(Boolean).join(' ')
    const base = { key, name: title, rowIds: releaseRows.map((row) => row.id) }
    const match = matchOf(key, releaseRows)
    // DMS-03: no Feature, or a second one scoring as high as the best: nothing is written on a guess.
    if (!match.feature) return { ...base, entries: [], skipped: 'no Feature matched' }
    if (match.featureTies?.length) return { ...base, entries: [], skipped: `${match.featureTies.length + 1} Features match: ${numbers([match.feature.item, ...match.featureTies.map((hit) => hit.item)])}` }
    const feature = match.feature.item
    const stories = (children.get(feature.id) ?? []).filter((item) => item.workItemType === 'User Story' && item.state.trim().toLowerCase() !== 'removed' && !isTimeWritingStory(item))
    // DMS-04: the one direct child User Story named after the milestone.
    const storyOf = (kind: MilestoneKind): { story?: AzureWorkItem; why?: string } => {
      const found = stories.filter((item) => milestoneOfTitle(item.title) === kind)
      return found.length === 1 ? { story: found[0] } : found.length ? { why: `${found.length} ${kind} User Stories: ${numbers(found)}` } : { why: `no ${kind} User Story under Feature #${feature.id}` }
    }
    const state = (story: AzureWorkItem) => `${story.state} · ${sprintName(story.iterationPath)}`
    const targets: { day: string; sprint: AzureIteration }[] = []
    const entries: MilestoneEntry[] = datedMilestones.map(([kind, dateField, statusField]): MilestoneEntry => {
      const { done, day, noDay, why } = doneDay(releaseRows, kind, dateField, statusField, today, settings.from)
      const { story, why: noStory } = storyOf(kind)
      const held = day ? sprintHoldingDay(iterations, day) : {}
      if (day && held.sprint) targets.push({ day, sprint: held.sprint })
      const entry = { milestone: kind, close: false, ...(day ? { day } : {}), ...(story ? { story } : {}), ...(held.sprint ? { sprint: held.sprint } : {}) }
      if (!story) return { ...entry, text: noStory!, skipped: noStory }
      // DMS-08: a story that is not New or Active is never changed.
      if (!isOpen(story)) return { ...entry, text: `${kind} #${story.id} ${state(story)}` }
      if (!done) return { ...entry, text: `${kind} #${story.id} ${state(story)} — ${why ?? `${kind}: not done`}`, skipped: why }
      // DMS-05, DMS-06: Done without a usable day — no date, a day in the future, no Sprint or more than one holding it:
      // closed where it is, not moved.
      const stay = !day ? noDay! : !held.sprint ? held.many ? `${kind} ${dayText(day)}: ${held.many.length} Sprints fit it (${held.many.map((item) => item.name).join(', ')})` : `${kind} ${dayText(day)}: no Sprint on or before it` : undefined
      const moveTo = held.sprint && !samePath(story.iterationPath, held.sprint.path) ? held.sprint.path : undefined
      // In a gap between Sprints the last Sprint before the day is used, and the text says so.
      const where = stay ? `not moved — ${stay}` : held.gap ? `${held.sprint!.name} (no Sprint on ${dayText(day!)}: the last one before it)` : held.sprint!.name
      // DMS-09: an unfinished child Task keeps the story open; the Tasks themselves are never touched.
      const openTasks = (children.get(story.id) ?? []).filter((item) => item.workItemType === 'Task' && !isFinishedState(item.state) && item.state.trim().toLowerCase() !== 'removed').length
      if (openTasks) {
        const reason = `not closed: ${openTasks} open Task${openTasks === 1 ? '' : 's'}`
        return { ...entry, ...(moveTo ? { moveTo } : {}), text: moveTo ? `${kind} #${story.id} to move to ${where}, ${reason}` : `${kind} #${story.id} ${state(story)} — ${reason}`, skipped: reason }
      }
      return { ...entry, ...(moveTo ? { moveTo } : {}), close: true, text: moveTo ? `${kind} #${story.id} to move to ${where} and close` : `${kind} #${story.id} to close (${where})` }
    })
    // DMS-07: IQOQ follows the latest Sprint (by start day) of the done PRD, SFV, DT; forward only; never closed.
    // Every IQOQ story of the Feature is moved (a release can have more than one, e.g. one per region); none is closed.
    const iqoqStories = stories.filter((item) => milestoneOfTitle(item.title) === 'IQOQ')
    const latest = targets.sort((a, b) => dayOf(b.sprint.attributes!.startDate)!.localeCompare(dayOf(a.sprint.attributes!.startDate)!))[0]
    const iqoqEntry = (story: AzureWorkItem): MilestoneEntry => {
      const entry = { milestone: 'IQOQ' as const, close: false, story, ...(latest ? { day: latest.day, sprint: latest.sprint } : {}) }
      if (!isOpen(story)) return { ...entry, text: `IQOQ #${story.id} ${state(story)}` }
      if (!latest) return { ...entry, text: `IQOQ #${story.id} ${state(story)} — none of PRD, SFV, DT done with a Sprint`, skipped: 'none of PRD, SFV, DT done with a Sprint' }
      const current = iterationOf(story.iterationPath), currentStart = current && isDated(current) ? dayOf(current.attributes!.startDate)! : undefined
      const ahead = samePath(story.iterationPath, latest.sprint.path) || (currentStart != null && currentStart >= dayOf(latest.sprint.attributes!.startDate)!)
      return ahead ? { ...entry, text: `IQOQ #${story.id} ${state(story)} — verify and close` } : { ...entry, moveTo: latest.sprint.path, text: `IQOQ #${story.id} to move to ${latest.sprint.name} — then verify and close` }
    }
    const noIqoq = `no IQOQ User Story under Feature #${feature.id}`
    const iqoq: MilestoneEntry[] = iqoqStories.length ? iqoqStories.map(iqoqEntry) : [{ milestone: 'IQOQ', close: false, text: noIqoq, skipped: noIqoq }]
    return { ...base, feature, entries: [...entries, ...iqoq] }
  })
}

// DMS-15, DMS-17: the totals of a plan, for the preview and the job's result.
export function planTotals(plans: ReleasePlan[]) {
  const entries = plans.flatMap((plan) => plan.entries)
  return {
    close: entries.filter((entry) => entry.milestone !== 'IQOQ' && entry.close && entry.moveTo).length,
    closeOnly: entries.filter((entry) => entry.milestone !== 'IQOQ' && entry.close && !entry.moveTo).length,
    moveOnly: entries.filter((entry) => entry.milestone !== 'IQOQ' && !entry.close && entry.moveTo).length,
    iqoq: entries.filter((entry) => entry.milestone === 'IQOQ' && entry.moveTo).length,
    skipped: entries.filter((entry) => entry.skipped && !isDue(entry)).length + plans.filter((plan) => plan.skipped).length,
  }
}
export const totalsText = (totals: ReturnType<typeof planTotals>) => [`${totals.close} User Stor${totals.close === 1 ? 'y' : 'ies'} to move and close`, ...(totals.closeOnly ? [`${totals.closeOnly} to close (already in its Sprint)`] : []), ...(totals.moveOnly ? [`${totals.moveOnly} to move, not close`] : []), `${totals.iqoq} IQOQ to move`, `${totals.skipped} skipped`].join(', ')
// DMS-18: what the DP table shows for a row's release.
export const planText = (plan: ReleasePlan | undefined) => !plan ? '' : plan.skipped ? `Milestone User Stories: ${plan.skipped}` : plan.entries.map((entry) => entry.text).join(' · ')
