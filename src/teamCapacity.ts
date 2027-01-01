import { calendarDaysFor } from './holidayCalendar.ts'
import {
  absenceKind, actualsNotUpdatedBelowOf, planningNotCompletedBelowOf, capacityModel, defaultTeamCapacityDeductions, employedDays, inScope, isNpraTask, onePerPerson, datesKeyOf, personKey, profileKeyOf, profileOf,
  regions, resourceRoles, roleExclusion, sharedTimeOf,
  type CapacitySettings, type Region, type ResourceRole,
} from './capacity.ts'
import { itemIndex, parentsOf } from './itemChain.ts'
import { isTrainingWorkBy, rulesOf } from './bucketRules.ts'
import { utcToday } from './businessTime.ts'
import { actualsLockDate, actualsLocked, type LockSettings } from './planningLock.ts'
import { absenceKindsOf, defaultProfile, standardDeductionsFor } from './calculationProfiles.ts'
import type { AzureWorkItem } from './domain.ts'
import { isImportedRow } from './adhocFigures.ts'

export interface TeamCapacityInput {
  items: readonly AzureWorkItem[]
  month: string
  settings: CapacitySettings
  people?: readonly string[]
  // CAP-82: the moment the Actuals not completed window is judged at; now when not given.
  now?: Date
}

export interface TeamCapacityFilter {
  regions?: readonly Region[]
  roles?: readonly ResourceRole[]
  people?: readonly string[]
  streams?: readonly string[]
  // CAP-84: the Plan status and Actual status filters.
  planStatuses?: readonly TeamCapacityPlanStatus[]
  actualStatuses?: readonly TeamCapacityActualStatus[]
}

// CAP-84 (changes CAP-72, CAP-81, CAP-82): two statuses per row. CAP-85: one bucket each. Plan status —
// "Planning not completed" for a person with available hours whose own planned work (all their Original Estimates under
// counted streams, whatever the Stream filter) is below the set % of the available hours, 0 h included; else the
// Utilization band of the plan utilization shown. Actual status — "Actuals not completed" in its window (CAP-82: own actual
// work below the set % of the own planned work); else the Utilization band of the actual utilization shown.
export const teamCapacityPlanStatuses = ['Planning not completed', 'Overloaded', 'Balanced', 'Capacity', 'No capacity'] as const
export const teamCapacityActualStatuses = ['Actuals not completed', 'Overloaded', 'Balanced', 'Capacity', 'No capacity'] as const

// CAP-82 (CAP-85: named "Actuals not completed"): it is checked only in its window — from the first of the last seven
// calendar days of the month (the app has no other "last week") until the month's actuals closure (the actuals lock
// date of Month locks, MON-07: by default the actuals lock day of the next month; locked early: closed), in UTC (NAV-51).
// Before it the month is still being worked; after it the actuals can no longer be updated.
export function actualsWindow(month: string, settings: LockSettings, now = new Date()) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { from: '', until: '', open: false }
  const [year, index] = month.split('-').map(Number), last = new Date(Date.UTC(year, index, 0)).getUTCDate()
  const from = `${month}-${String(last - 6).padStart(2, '0')}`, until = actualsLockDate(settings, month)
  return { from, until, open: utcToday(now) >= from && !actualsLocked(settings, month, now) }
}
// CAP-82: in the window, actual work below `below` % of the month's planned work (only with planned work).
export const actualsBehind = (planned: number, actual: number, open: boolean, below: number) => open && planned > 0 && actual < planned * below / 100
export type TeamCapacityPlanStatus = typeof teamCapacityPlanStatuses[number]
export type TeamCapacityActualStatus = typeof teamCapacityActualStatuses[number]
export type TeamCapacityStatus = TeamCapacityPlanStatus | TeamCapacityActualStatus
// CAP-81: the Utilization band of a utilization (Overloaded strictly above, Capacity strictly below).
const bandStatus = (util: number, settings: Pick<CapacitySettings, 'overloadedAt' | 'availableBelow'>) => util > settings.overloadedAt ? 'Overloaded' as const : util < settings.availableBelow ? 'Capacity' as const : 'Balanced' as const

export interface TeamCapacityTask {
  id: number
  key: string
  title: string
  url: string
  parentId?: number
  storyId?: number
  featureId?: number
  epicId?: number
  originalEstimate?: number
  completedWork?: number
  kind: 'work' | 'pto' | 'leave' | 'holiday' | 'shared' | 'other'
  // CAP-79: a row of the imported Historical hours (HIS-05) — no link, not in Azure DevOps.
  imported?: boolean
}

const recordedHours = (value: number | undefined) => value != null && Number.isFinite(value) && value >= 0 ? value : undefined
const matches = <T>(values: readonly T[] | undefined, value: T | undefined) => !values?.length || (value !== undefined && values.includes(value))

// CAP-69: the day a person's capacity is counted from — their own Time tracking started (found by CAP-68, and the name it
// is saved under when that is not the Azure DevOps name), else the default Time tracking started, else none.
export type CountedFromSource = 'own' | 'default' | 'none'
export function countedFromOf(name: string, settings: CapacitySettings): { countedFrom?: string; countedFromSource: CountedFromSource; profileName?: string } {
  const key = datesKeyOf(name, settings), own = key === undefined ? undefined : settings.profiles?.[key]?.joinedOn
  if (own) return { countedFrom: own, countedFromSource: 'own', ...(key !== name ? { profileName: key } : {}) }
  return settings.defaultJoinedOn ? { countedFrom: settings.defaultJoinedOn, countedFromSource: 'default' } : { countedFromSource: 'none' }
}

// The sums of members' rows: the Total / team row and the tiles over every row shown, and (CAP-80) the subtotals of a
// group of Team workload over the group's rows — the same sums, so the groups of one level add up to the Total row.
type CapacityFigures = { employedDays: number; grossHours: number; holidayHours: number; ptoHours: number; leaveHours: number; sharedHours: number; capacityHours: number; plannedHours: number; actualHours: number; remainingHours: number; planningNotCompleted: boolean }
export function capacitySums(rows: readonly CapacityFigures[]) {
  const sum = (key: Exclude<keyof CapacityFigures, 'planningNotCompleted'>) => rows.reduce((hours, person) => hours + person[key], 0)
  return {
    people: rows.length, employedDays: sum('employedDays'), grossHours: sum('grossHours'), holidayHours: sum('holidayHours'),
    ptoHours: sum('ptoHours'), leaveHours: sum('leaveHours'), sharedHours: sum('sharedHours'), capacityHours: sum('capacityHours'),
    plannedHours: sum('plannedHours'), actualHours: sum('actualHours'), remainingHours: sum('remainingHours'),
    planningNotCompleted: rows.filter((person) => person.planningNotCompleted).length,
  }
}
export type CapacitySums = ReturnType<typeof capacitySums>
// CAP-86: the ad-hoc part of the rows' planned and actual work and the totals they are a share of — the Total / team row,
// the tiles and (CAP-80) a group's subtotal use the same sums, so the groups add up to the Total row.
type AdhocRow = { plannedHours: number; actualHours: number; adhocPlannedHours: number; adhocActualHours: number }
export function adhocSums(rows: readonly AdhocRow[]) {
  const sum = (key: keyof AdhocRow) => rows.reduce((hours, row) => hours + row[key], 0)
  return { plannedHours: sum('plannedHours'), actualHours: sum('actualHours'), adhocPlannedHours: sum('adhocPlannedHours'), adhocActualHours: sum('adhocActualHours') }
}
// CAP-80: the subtotals of a group of one member's Time Writing Tasks — Original estimate and Completed work, each
// over the Tasks that have a value (undefined when none has, an empty cell as in the rows).
export function taskSums(tasks: readonly Pick<TeamCapacityTask, 'originalEstimate' | 'completedWork'>[]) {
  const sum = (key: 'originalEstimate' | 'completedWork') => tasks.some((task) => task[key] != null) ? tasks.reduce((hours, task) => hours + (task[key] ?? 0), 0) : undefined
  return { originalEstimate: sum('originalEstimate'), completedWork: sum('completedWork') }
}

export function teamCapacity({ items: source, month, settings, people = [], now = new Date() }: TeamCapacityInput, filter: TeamCapacityFilter = {}) {
  const items = onePerPerson([...source], settings) // one row per person, however Azure DevOps spells them
  const check = actualsWindow(month, settings, now), actualsBelow = actualsNotUpdatedBelowOf(settings), planBelow = planningNotCompletedBelowOf(settings)
  // CAP-84: the month still runs (or has not started): its actual hours are only those booked so far.
  const monthOpen = month >= utcToday(now).slice(0, 7)
  // This view calculates the selected month's capacity from source data, independently of frozen utilization figures.
  const base = capacityModel(items, month, { ...settings, figureLocks: undefined })
  const profiles = settings.profiles ?? {}
  const rules = rulesOf(settings)
  const deductions = settings.teamCapacityDeductions ?? defaultTeamCapacityDeductions
  // CAP-74: Team Capacity follows the default calculation profile.
  const profile = defaultProfile(settings), takesDeductions = profile.minusStandardDeductions === true
  const leaveKinds = profile.treatment.absence === 'deduct' ? absenceKindsOf(profile) : [], notDeducted = new Set<string>()
  const employed = (name: string) => { const profile = profileOf(name, settings); return { joinedOn: profile?.joinedOn ?? (settings.defaultJoinedOn || undefined), leftOn: profile?.leftOn } }
  const holidays = base.sharedTime.filter((entry) => entry.kind === 'holiday')
  const live = new Map(base.people.map((person) => [person.name, person]))
  // KB-238: a profile whose dates another spelling takes (datesKeyOf) is that person too — one row, not a second one.
  const keysOf = (name: string) => [profileKeyOf(name, settings), datesKeyOf(name, settings)].filter((key): key is string => key !== undefined && key !== name)
  // CAP-71: everyone in the team — the people with month Tasks and every member of the Time Writing team (people). A
  // team-list spelling of a name already counted (CAP-68: the same apart from letter case and spaces, also around a
  // comma; the same work e-mail; or the same profile) is that person: one row, under the Assigned To name (it holds the Tasks).
  const emailOf = (name: string) => settings.azureEmails?.[name]?.trim().toLowerCase() || undefined
  const samePerson = (a: string, b: string) => {
    if (personKey(a) === personKey(b)) return true
    const email = emailOf(a), key = profileKeyOf(a, settings)
    return (email !== undefined && email === emailOf(b)) || (key !== undefined && key === profileKeyOf(b, settings))
  }
  const azureNames = [...live.keys()], folded: string[] = []
  for (const member of people) {
    const name = member.trim()
    if (!name || azureNames.includes(name) || folded.includes(name)) continue
    if (azureNames.some((other) => samePerson(name, other))) folded.push(name)
    else azureNames.push(name)
  }
  // CAP-68 (KB-235): a listed profile saved under another spelling of a person's Azure DevOps name (letter case, spaces,
  // or found by e-mail) is that person — one row, not a second one; so is a listed profile whose own spelling finds an
  // Azure DevOps name of the roster (KB-238: it takes that name's dates).
  const azureSet = new Set(azureNames)
  const claimed = new Set([...azureNames.flatMap(keysOf), ...folded, ...folded.flatMap(keysOf)])
  const listed = Object.keys(profiles).filter((name) => profiles[name].listed && !claimed.has(name) && (azureSet.has(name) || !keysOf(name).some((key) => azureSet.has(key))))
  const listedClaimed = new Set(listed.flatMap(keysOf))
  const names = new Set([...azureNames, ...listed.filter((name) => !listedClaimed.has(name))])
  const roster = [...names].sort((a, b) => a.localeCompare(b)).flatMap((name) => {
    const profile = profileOf(name, settings)
    if (!name.trim() || name === 'Unassigned' || profile?.removed || roleExclusion(name, settings)) return []
    const days = live.get(name)?.employedDays ?? employedDays(month, employed(name))
    return days ? [{ name, region: profile?.region, role: profile?.role, employedDays: days, ...countedFromOf(name, settings) }] : []
  })
  // CAP-70 (KB-236): profiles with a Time tracking started or Left on that no Azure DevOps name of the fetched data finds
  // (CAP-68) — their dates count for no one, so the person shown under their Azure DevOps name is counted from the default.
  const assignees = new Set(items.flatMap((entry) => entry.assignedTo?.trim() && entry.assignedTo !== 'Unassigned' ? [entry.assignedTo] : []))
  const found = new Set([...assignees, ...azureNames, ...folded, ...names].flatMap((name) => [profileKeyOf(name, settings), datesKeyOf(name, settings)].filter((key): key is string => key !== undefined)))
  const unmatchedProfiles = Object.entries(profiles).filter(([name, profile]) => !profile.removed && (profile.joinedOn || profile.leftOn) && !found.has(name))
    .map(([name, profile]) => ({ name, joinedOn: profile.joinedOn, leftOn: profile.leftOn })).sort((a, b) => a.name.localeCompare(b.name))

  // CAP-66: Stream is the one filter of the work hours — no Product owner filter (an old caller's
  // `owners` is not read).
  const keepsStream = (key: string) => matches(filter.streams, key)
  // Per person: the work Tasks the Stream filter leaves out (the panel's “n of m tasks”).
  const otherStreams = new Map<string, number>()
  const taskGroups = new Map(roster.map((person) => [person.name, [] as TeamCapacityTask[]]))
  const active = new Map(items.filter((entry) => entry.state.trim().toLowerCase() !== 'removed').map((entry) => [entry.key, entry]))
  const index = itemIndex(active.values())
  for (const task of base.monthlyTasks) {
    const chain = parentsOf(task, index)
    const story = chain.find((entry) => entry.workItemType === 'User Story')
    const feature = chain.find((entry) => entry.workItemType === 'Feature')
    const epic = chain.find((entry) => entry.workItemType === 'Epic')
    const tasks = taskGroups.get(task.assignedTo || feature?.assignedTo || 'Unassigned')
    if (!tasks) continue
    const historical = task.id < 0 && task.organization === 'history'
    if (historical && /(?:^|;)\s*Shared:\s*(everyone|India|Netherlands|US)\s*(?:;|$)/.test(task.tags)) continue
    const shared = sharedTimeOf(task, chain, settings)
    if (shared && !historical) continue

    const underAbsence = epic?.id === settings.absenceEpicId
    const training = underAbsence && isTrainingWorkBy(rules, task, chain)
    let kind: TeamCapacityTask['kind'] = 'work'
    if (shared) {
      kind = shared.kind === 'holiday' ? 'holiday' : 'shared'
    } else if (underAbsence && !training) {
      const absence = absenceKind([task.title, ...chain.filter((entry) => entry.workItemType !== 'Epic').map((entry) => entry.title)], rules)
      kind = absence === 'PTO' ? 'pto' : absence === 'Public holiday' ? 'holiday' : 'leave'
      if (kind === 'leave' && !leaveKinds.includes(absence)) notDeducted.add(task.key)
    } else if (training || isNpraTask(task, chain, rules)) {
      kind = 'other'
    }
    if (kind === 'work' && !keepsStream(epic?.key ?? 'unmapped')) { const person = task.assignedTo || feature?.assignedTo || 'Unassigned'; otherStreams.set(person, (otherStreams.get(person) ?? 0) + 1); continue }
    // CAP-79: an imported row's stand-in Epic or Feature (negative ID, HIS-05) has no ID to show; a real one keeps its ID.
    const realId = (entry?: AzureWorkItem) => entry && entry.id > 0 ? entry.id : undefined
    tasks.push({ id: task.id, key: task.key, title: task.title, url: historical ? '' : task.url, parentId: task.parentId,
      storyId: realId(story), featureId: realId(feature), epicId: realId(epic), originalEstimate: recordedHours(task.originalEstimate),
      completedWork: recordedHours(task.completedWork), kind, ...(historical ? { imported: true } : {}) })
  }

  // CAP-79, CAP-86: the month's hours come from imported Historical hours (no ad-hoc mark) — on every row, for its ad-hoc figures.
  const history = base.monthlyTasks.some(isImportedRow)
  const rows = roster.filter(({ name, region, role }) => matches(filter.people, name) && matches(filter.regions, region) && matches(filter.roles, role)).map((person) => {
    const tasks = taskGroups.get(person.name) ?? []
    const own = live.get(person.name)?.streams ?? []
    const streams = own.filter((stream) => keepsStream(stream.key))
    const grossHours = person.employedDays * settings.hoursPerDay
    const holidayHours = live.get(person.name)?.absenceByKind['Public holiday'] ?? [...holidays.filter((rule) => rule.item && inScope(rule.scope, person.region)), ...calendarDaysFor(settings, month, person.region, employed(person.name))].reduce((hours, rule) => hours + rule.hours, 0)
    // CAP-65: PTO, and the other leave (sick, unplanned, other absence) of the kinds the default profile takes off.
    const leaveOf = (kind: TeamCapacityTask['kind']) => tasks.reduce((hours, task) => hours + (task.kind === kind && !notDeducted.has(task.key) ? task.completedWork ?? task.originalEstimate ?? 0 : 0), 0)
    const ptoHours = leaveOf('pto'), leaveHours = leaveOf('leave')
    const plannedHours = streams.reduce((hours, stream) => hours + stream.planned, 0)
    const actualHours = streams.reduce((hours, stream) => hours + stream.work, 0)
    // CAP-86: the ad-hoc part of the planned and actual work shown (the same streams, the Stream filter applied).
    const adhocPlannedHours = streams.reduce((hours, stream) => hours + (stream.adhocPlanned ?? 0), 0)
    const adhocActualHours = streams.reduce((hours, stream) => hours + (stream.adhocWork ?? 0), 0)
    // CAP-74: the standard deductions pro-rated by the working days employed, when the default profile takes them off (v3).
    const sharedHours = takesDeductions ? standardDeductionsFor(settings, person.employedDays, base.workingDays) : 0
    const capacityHours = Math.max(0, grossHours - holidayHours - ptoHours - leaveHours - sharedHours)
    // CAP-72: the person's own planned work of the month (every counted stream, not only the filtered ones).
    const ownPlannedHours = own.reduce((hours, stream) => hours + stream.planned, 0)
    // CAP-84, CAP-85: the own planned work below the set share of the available hours — no planned work at all included.
    const planningNotCompleted = capacityHours > 0 && ownPlannedHours < capacityHours * planBelow / 100
    // CAP-81: Overloaded, Balanced and Capacity are the Utilization bands of the plan (and, CAP-84, the actual) utilization —
    // the same rule and settings (Overloaded above, Has capacity below) as their colour (Util, bandOf), so status and colour agree.
    const planUtil = capacityHours > 0 ? plannedHours / capacityHours * 100 : 0
    const actualUtil = capacityHours > 0 ? actualHours / capacityHours * 100 : 0
    // CAP-82: in the window, the person's own actual work (every counted stream, as CAP-72) below the set share of their own plan.
    const ownActualHours = own.reduce((hours, stream) => hours + stream.work, 0)
    const actualsNotCompleted = actualsBehind(ownPlannedHours, ownActualHours, check.open, actualsBelow)
    const planStatus: TeamCapacityPlanStatus = capacityHours <= 0 ? 'No capacity' : planningNotCompleted ? 'Planning not completed' : bandStatus(planUtil, settings)
    const actualStatus: TeamCapacityActualStatus = capacityHours <= 0 ? 'No capacity' : actualsNotCompleted ? 'Actuals not completed' : bandStatus(actualUtil, settings)
    return { ...person, otherStreamTasks: otherStreams.get(person.name) ?? 0, monthOpen, grossHours, holidayHours, ptoHours, leaveHours, sharedHours, capacityHours, plannedHours, actualHours, adhocPlannedHours, adhocActualHours, remainingHours: capacityHours - plannedHours, ownPlannedHours, ownActualHours, planningNotCompleted, planStatus, actualStatus, tasks, history }
  }).filter((row) => matches(filter.planStatuses, row.planStatus) && matches(filter.actualStatuses, row.actualStatus))
  const totals = capacitySums(rows)
  return {
    month, monthOpen, workingDays: base.workingDays, rows, deductions, totals,
    // CAP-86: the ad-hoc sums of the rows shown; history — the month's hours come from imported Historical hours (CAP-79),
    // which carry no ad-hoc mark, so its ad-hoc figures are shown as "—".
    adhocTotals: adhocSums(rows), history,
    // CAP-82: the window of the check, the threshold, the people flagged, and the team's actual work behind its plan (the Actual work tile).
    actualsWindow: check, actualsBelow, planBelow, actualsNotCompleted: rows.filter((row) => row.actualStatus === 'Actuals not completed').length,
    teamActualsNotCompleted: actualsBehind(totals.plannedHours, totals.actualHours, check.open, actualsBelow),
    options: {
      regions: regions.filter((region) => roster.some((person) => person.region === region)),
      roles: resourceRoles.filter((role) => roster.some((person) => person.role === role)),
      people: roster.map((person) => person.name),
      streams: base.streams.map((stream): [string, string] => [stream.key, stream.title]),
    },
    // CAP-70: the saved dates no Azure DevOps name finds, and the people of the month who could be linked to one (no
    // Time tracking started of their own: counted from the default).
    unmatchedProfiles, linkTargets: roster.filter((person) => person.countedFromSource !== 'own' && azureNames.includes(person.name)).map((person) => person.name),
    mappings: {
      holidays: holidays.map(({ id, title, scope, hours }) => ({ id, title, scope, hours, people: rows.filter((person) => inScope(scope, person.region)).length })),
      unmappedPeople: rows.filter((person) => !person.region).map((person) => person.name),
    },
  }
}
type TeamCapacityModel = ReturnType<typeof teamCapacity>
type PeriodRow = TeamCapacityModel['rows'][number]

// CAP-91…CAP-93: Team Capacity over a PI or a Date range — the whole months of the period, each counted by teamCapacity as
// its own month, then added up per person, so a period is the sum of its months. Product owner, 21 Dec 2026: whole
// months only — a month only partly in a Date range (slice.days) is left out, not pro-rated (Time Writing books hours per
// month, not per day; LIM-781); wholeMonths names the months counted and left out. Utilization, Plan status and Actual
// status are recomputed from the sums; the Plan status and Actual status filters apply after the sums. Actuals not
// completed: a person (or the team) flagged in a month of the period whose check is open.
export interface PeriodSlice { month: string; days?: { from: string; to: string } }
export function wholeMonths(slices: readonly PeriodSlice[]): { counted: string[]; left: PeriodSlice[] } {
  return { counted: slices.filter((slice) => !slice.days).map((slice) => slice.month), left: slices.filter((slice) => Boolean(slice.days)) }
}
// CAP-93: the line of the period bar and of the ⓘ — the months counted and the days left out ("Counts April 2026 – May
// 2026; 1 Jun 2026 – 15 Jun 2026 is left out (whole months only)."); '' for a period of whole months only.
export function wholeMonthsText(slices: readonly PeriodSlice[], monthName: (month: string) => string, dayName: (day: string) => string): string {
  const { counted, left } = wholeMonths(slices)
  if (!left.length) return ''
  const months = counted.length === 0 ? '' : counted.length === 1 ? monthName(counted[0]) : `${monthName(counted[0])} – ${monthName(counted[counted.length - 1])}`
  const out = left.map((slice) => `${dayName(slice.days!.from)} – ${dayName(slice.days!.to)}`).join(' and ')
  return counted.length
    ? `Counts ${months}; ${out} ${left.length === 1 ? 'is' : 'are'} left out (whole months only).`
    : `No whole month in this range: ${out} ${left.length === 1 ? 'is' : 'are'} left out (whole months only), so nothing is counted.`
}
export function teamCapacityPeriod(input: Omit<TeamCapacityInput, 'month'>, slices: readonly PeriodSlice[], filter: TeamCapacityFilter = {}) {
  const { counted } = wholeMonths(slices)
  if (!counted.length) throw new Error('Choose a period with at least one whole month.')
  const { planStatuses, actualStatuses, ...rowFilter } = filter
  const months = counted.map((month) => ({ model: teamCapacity({ ...input, month }, rowFilter) }))
  const last = months[months.length - 1].model
  const { settings } = input
  const summed = ['grossHours', 'holidayHours', 'ptoHours', 'leaveHours', 'sharedHours', 'capacityHours', 'plannedHours', 'actualHours', 'adhocPlannedHours', 'adhocActualHours', 'remainingHours', 'ownPlannedHours', 'ownActualHours'] as const
  const merged = new Map<string, PeriodRow & { flagged: boolean }>()
  for (const { model } of months) for (const row of model.rows) {
    const known = merged.get(row.name)
    const flagged = row.actualStatus === 'Actuals not completed'
    if (!known) { merged.set(row.name, { ...row, tasks: [...row.tasks], flagged }); continue }
    known.otherStreamTasks += row.otherStreamTasks
    for (const key of summed) known[key] += row[key]
    known.employedDays += row.employedDays; known.tasks.push(...row.tasks); known.flagged ||= flagged; known.history ||= row.history; known.monthOpen ||= row.monthOpen
    // The latest month's region and role (People can change them between months).
    known.region = row.region; known.role = row.role
  }
  const planBelow = last.planBelow
  const rows = [...merged.values()].map(({ flagged, ...row }) => {
    const planUtil = row.capacityHours > 0 ? row.plannedHours / row.capacityHours * 100 : 0
    const actualUtil = row.capacityHours > 0 ? row.actualHours / row.capacityHours * 100 : 0
    const planningNotCompleted = row.capacityHours > 0 && row.ownPlannedHours < row.capacityHours * planBelow / 100
    const planStatus: TeamCapacityPlanStatus = row.capacityHours <= 0 ? 'No capacity' : planningNotCompleted ? 'Planning not completed' : bandStatus(planUtil, settings)
    const actualStatus: TeamCapacityActualStatus = row.capacityHours <= 0 ? 'No capacity' : flagged ? 'Actuals not completed' : bandStatus(actualUtil, settings)
    return { ...row, planningNotCompleted, planStatus, actualStatus }
  }).sort((a, b) => a.name.localeCompare(b.name))
    .filter((row) => matches(planStatuses, row.planStatus) && matches(actualStatuses, row.actualStatus))
  const totals = capacitySums(rows)
  const open = months.find(({ model }) => model.actualsWindow.open)?.model
  const union = <T>(lists: T[][], keyOf: (value: T) => string) => [...new Map(lists.flat().map((value) => [keyOf(value), value])).values()]
  const roster = union(months.map(({ model }) => model.options.people), (name) => name).sort((a, b) => a.localeCompare(b))
  return {
    ...last,
    month: last.month, workingDays: months.reduce((days, { model }) => days + model.workingDays, 0), rows, totals,
    adhocTotals: adhocSums(rows), history: months.some(({ model }) => model.history),
    monthOpen: months.some(({ model }) => model.monthOpen),
    actualsWindow: (open ?? last).actualsWindow,
    actualsNotCompleted: rows.filter((row) => row.actualStatus === 'Actuals not completed').length,
    teamActualsNotCompleted: months.some(({ model }) => model.actualsWindow.open && model.teamActualsNotCompleted),
    options: {
      regions: regions.filter((region) => months.some(({ model }) => model.options.regions.includes(region))),
      roles: resourceRoles.filter((role) => months.some(({ model }) => model.options.roles.includes(role))),
      people: roster,
      streams: union(months.map(({ model }) => model.options.streams), ([key]) => key),
    },
    unmatchedProfiles: union(months.map(({ model }) => model.unmatchedProfiles), (entry) => entry.name).sort((a, b) => a.name.localeCompare(b.name)),
    linkTargets: union(months.map(({ model }) => model.linkTargets), (name) => name).sort((a, b) => a.localeCompare(b)),
  }
}
