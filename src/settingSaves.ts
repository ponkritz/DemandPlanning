import { actualsNotUpdatedBelowOf, planningNotCompletedBelowOf, defaultTeamCapacityDeductions, normalizeCapacitySettings, type CapacitySettings } from './capacity.ts'
import { defaultInsightThresholds, normalizeInsightThresholds, thresholdFields, validThreshold, type InsightThresholds, type ThresholdKey } from './insightThresholds.ts'
import { defaultProfile } from './calculationProfiles.ts'
import { actualsLockDate, planLockDate } from './planningLock.ts'
import { settingsCatalogue, type CapacityPart, type SettingId } from './pageSettings.ts'
import { builtInSetup, type RecordKindKey, type RecordsSetup } from './recordsSetup.ts'

// SET-47: one save per shared setting. The five capacity settings were the parts of one form whose save wrote all of
// them; each now has its own editor and its own save, which writes ONLY its fields onto the saved settings and keeps
// every other shared setting as it is (KB-41) — holidays and activities, locks, profiles, roles, thresholds, the other
// four parts — with one Changes entry naming the setting. Pure: the Admin page and the pop-ups use the same functions.

// keep: a field a caller may leave out (undefined), which then keeps its saved value (CAP-82, added to a part later).
export interface PartField { name: string; label: string; min: number; max?: number; step: number; whole?: boolean; hint?: string; keep?: boolean }
export const capacityParts: CapacityPart[] = ['absenceEpic', 'hoursPerDay', 'bands', 'npra', 'deductions']
export const capacityPartFields: Record<CapacityPart, { intro?: string; fields: PartField[] }> = {
  absenceEpic: { fields: [{ name: 'absenceEpicId', label: 'Team Holidays and Training Epic ID', min: 1, step: 1, whole: true, hint: 'Leave under this Epic counts as absence (Feature and Task titles decide PTO, Sick Leave or Unplanned Leave); a Task, Story or Feature titled with "Training" counts as NPRA instead.' }] },
  hoursPerDay: { fields: [{ name: 'hoursPerDay', label: 'Funded hours per day', min: 0.25, step: 0.25, hint: 'A person’s full capacity is the working days they are employed in the month × these hours.' }] },
  // CAP-82, CAP-85: Actuals not completed below (% of plan; saved as actualsNotUpdatedBelow); CAP-84: Planning not completed below (% of available), next to the bands (Team Capacity's Status and Actual work tile).
  bands: { intro: 'A person or team above the first is Overloaded, below the second Has capacity, between them Balanced.', fields: [{ name: 'overloadedAt', label: 'Overloaded above (%)', min: 1, step: 1 }, { name: 'availableBelow', label: 'Has capacity below (%)', min: 0, step: 1 }, { name: 'planningNotCompletedBelow', label: 'Planning not completed below (% of available)', min: 1, max: 100, step: 1, whole: true, keep: true, hint: 'Team Capacity: a member with planned work below this share of their available hours (none planned included) has the Plan status Planning not completed.' }, { name: 'actualsNotUpdatedBelow', label: 'Actuals not completed below (% of plan)', min: 1, max: 100, step: 1, whole: true, keep: true, hint: 'Team Capacity: a member (and the team on the Actual work tile) whose actual work is below this share of the planned work is Actuals not completed — checked against the whole month plan from the last 7 days of the month until the actuals closure (Month locks), never before or after. 1 to 100, default 50.' }] },
  npra: { fields: [{ name: 'npraHoursPerMonth', label: 'NPRA maximum per person per month (h)', min: 0, step: 0.5, hint: 'Non-project related activities (internal meetings, trainings): Tasks tagged “NPRA”. Only the NPRA hours booked come off the available hours; they are tracked against this maximum and hours over it are flagged. 0 tracks without a maximum.' }] },
  deductions: {
    intro: 'Per person per month. Taken off the capacity — on every page, Team Capacity included — when the default calculation profile takes them off (the built-in v3, Calculation profiles), pro-rated by the working days a person is employed in the month.',
    fields: [{ name: 'capacityTravel', label: 'Travel (h)', min: 0, step: 0.01 }, { name: 'capacityBreaks', label: 'Breaks (h)', min: 0, step: 0.01 }, { name: 'capacityMeetings', label: 'Meetings (h)', min: 0, step: 0.01 }],
  },
}
// The saved values of a part, by field name (what its editor starts from).
export function capacityPartValues(part: CapacityPart, settings: CapacitySettings): Record<string, number> {
  const deductions = settings.teamCapacityDeductions ?? defaultTeamCapacityDeductions
  if (part === 'deductions') return { capacityTravel: deductions.travel, capacityBreaks: deductions.breaks, capacityMeetings: deductions.meetings }
  if (part === 'absenceEpic') return { absenceEpicId: settings.absenceEpicId }
  if (part === 'hoursPerDay') return { hoursPerDay: settings.hoursPerDay }
  if (part === 'bands') return { overloadedAt: settings.overloadedAt, availableBelow: settings.availableBelow, planningNotCompletedBelow: planningNotCompletedBelowOf(settings), actualsNotUpdatedBelow: actualsNotUpdatedBelowOf(settings) }
  return { npraHoursPerMonth: settings.npraHoursPerMonth }
}
const numberOf = (value: unknown) => typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
// Why the input of a part cannot be saved ('' when it can): a number in range in every field; the bands in order.
// (normalizeCapacitySettings would otherwise replace a wrong value by the built-in default without a word.)
export function capacityPartProblem(part: CapacityPart, input: Record<string, unknown>): string {
  for (const field of capacityPartFields[part].fields) {
    if (field.keep && input[field.name] === undefined) continue
    const number = numberOf(input[field.name])
    if (!Number.isFinite(number) || number < field.min || number > (field.max ?? 1000000) || (field.whole && !Number.isInteger(number))) return `${field.label}: enter a ${field.whole ? 'whole ' : ''}number ${field.max != null ? `from ${field.min} to ${field.max}` : `of ${field.min} or more`}.`
  }
  if (part === 'bands' && numberOf(input.availableBelow) >= numberOf(input.overloadedAt)) return 'Has capacity below must be lower than Overloaded above.'
  return ''
}
const trim = (number: number) => String(Math.round(number * 100) / 100)
// The settings with only this part changed, and the Changes entry naming it. Throws when the input cannot be saved.
// The Changes entry states the values as stored (not rounded), so the audit says what was saved.
export function applyCapacityPart(current: unknown, part: CapacityPart, input: Record<string, unknown>): { settings: CapacitySettings; detail: string } {
  const problem = capacityPartProblem(part, input)
  if (problem) throw new Error(problem)
  const saved = normalizeCapacitySettings(current)
  const value = (name: string) => numberOf(input[name])
  if (part === 'deductions') {
    const settings = normalizeCapacitySettings({ ...saved, teamCapacityDeductions: { travel: value('capacityTravel'), breaks: value('capacityBreaks'), meetings: value('capacityMeetings') } })
    const stored = settings.teamCapacityDeductions ?? defaultTeamCapacityDeductions
    return { settings, detail: `Standard deductions per person per month: travel ${String(stored.travel)}h, breaks ${String(stored.breaks)}h, meetings ${String(stored.meetings)}h` }
  }
  if (part === 'absenceEpic') { const settings = normalizeCapacitySettings({ ...saved, absenceEpicId: value('absenceEpicId') }); return { settings, detail: `Team Holidays and Training Epic: #${String(settings.absenceEpicId)}` } }
  if (part === 'hoursPerDay') { const settings = normalizeCapacitySettings({ ...saved, hoursPerDay: value('hoursPerDay') }); return { settings, detail: `Funded hours per day: ${String(settings.hoursPerDay)}h` } }
  if (part === 'bands') { const settings = normalizeCapacitySettings({ ...saved, overloadedAt: value('overloadedAt'), availableBelow: value('availableBelow'), ...(input.planningNotCompletedBelow != null ? { planningNotCompletedBelow: value('planningNotCompletedBelow') } : {}), ...(input.actualsNotUpdatedBelow != null ? { actualsNotUpdatedBelow: value('actualsNotUpdatedBelow') } : {}) }); return { settings, detail: `Utilization bands: overloaded above ${String(settings.overloadedAt)}%, has capacity below ${String(settings.availableBelow)}%; planning not completed below ${String(planningNotCompletedBelowOf(settings))}% of available; actuals not completed below ${String(actualsNotUpdatedBelowOf(settings))}% of plan` } }
  const settings = normalizeCapacitySettings({ ...saved, npraHoursPerMonth: value('npraHoursPerMonth') })
  return { settings, detail: `NPRA maximum: ${String(settings.npraHoursPerMonth)}h per person per month` }
}

// SET-47: the Insight thresholds of some insights only (an item ⚙ of Team overview): the fields of those groups, and a
// save that takes the edited groups from the draft and every other threshold from what is saved.
export const thresholdFieldsOf = (groups?: string[]) => groups ? thresholdFields.filter((field) => groups.includes(field.group)) : thresholdFields
export function mergeThresholdGroups(saved: InsightThresholds, groups: string[] | undefined, edited: Partial<Record<ThresholdKey, number>>): InsightThresholds {
  const next = { ...saved }
  for (const { key } of thresholdFieldsOf(groups)) if (edited[key] != null) next[key] = edited[key]!
  return next
}
// What stops a save of these groups: a value out of range, or — across groups too — Plan health's amber not below green.
export function thresholdProblems(merged: InsightThresholds, groups?: string[]): { wrong: ThresholdKey[]; amberAboveGreen: boolean } {
  return { wrong: thresholdFieldsOf(groups).filter(({ key }) => !validThreshold(key, merged[key])).map(({ key }) => key), amberAboveGreen: merged.healthAmber >= merged.healthGreen }
}
// The stored value (undefined = all built-in) and the Changes entry: all thresholds, or the named insights only.
export function thresholdSave(merged: InsightThresholds, groups?: string[]): { stored: InsightThresholds | undefined; detail: string } {
  const stored = normalizeInsightThresholds(merged)
  const shown = thresholdFieldsOf(groups)
  const values = shown.map(({ key, group, label, unit }) => `${group} ${label} ${(stored ?? defaultInsightThresholds)[key]} ${unit}`).join('; ')
  const allBuiltIn = shown.every(({ key }) => (stored ?? defaultInsightThresholds)[key] === defaultInsightThresholds[key])
  return { stored, detail: `Insight thresholds${groups ? ` (${groups.join(', ')})` : ''} ${allBuiltIn ? 'set to the built-in values' : 'changed'}: ${values}` }
}

// SET-52: the current value of a setting in short, for its row of the page ⚙ list ('' when there is nothing short to say).
export function settingValueText(id: SettingId, context: { settings: CapacitySettings; month: string; stream?: string; counts?: Record<string, Record<string, { completed?: number; supported?: number }>>; records?: RecordsSetup }): string {
  const { settings, month } = context
  const deductions = settings.teamCapacityDeductions ?? defaultTeamCapacityDeductions
  const group = settingsCatalogue[id].groups
  if (group) { const saved = settings.insightThresholds ?? defaultInsightThresholds; return thresholdFieldsOf(group).map((field) => `${saved[field.key]} ${field.unit}`).join(' · ') }
  switch (id) {
    case 'deductions': return `Travel ${trim(deductions.travel)} h · Breaks ${trim(deductions.breaks)} h · Meetings ${trim(deductions.meetings)} h`
    case 'hoursPerDay': return `${trim(settings.hoursPerDay)} h`
    case 'absenceEpic': return `#${settings.absenceEpicId}`
    case 'bands': return `Overloaded above ${trim(settings.overloadedAt)}% · has capacity below ${trim(settings.availableBelow)}% · planning not completed below ${planningNotCompletedBelowOf(settings)}% of available · actuals not completed below ${actualsNotUpdatedBelowOf(settings)}% of plan`
    case 'npra': return settings.npraHoursPerMonth > 0 ? `${trim(settings.npraHoursPerMonth)} h per person per month` : 'No maximum'
    case 'profiles': return `Default: ${defaultProfile(settings).name}`
    case 'bucketRules': return settings.bucketRules ? 'Own words and tags' : 'Built-in words and tags'
    case 'sharedTime': { const count = settings.sharedTime?.length ?? 0; return `${count} ${count === 1 ? 'entry' : 'entries'}` }
    case 'capacityRoles': { const roles = settings.capacityRoles; return roles ? `Left out: ${[...roles.excludedResourceRoles, ...roles.excludedAccessRoles].join(', ') || 'nobody'}` : 'Built-in' }
    case 'locks': return `Plan: last day ${planLockDate(settings, month)} · actuals: ${actualsLockDate(settings, month)}`
    case 'counts': { const entry = context.stream ? context.counts?.[context.stream]?.[month] : undefined; return context.stream ? entry ? `Completed ${entry.completed ?? '—'} · Supported ${entry.supported ?? '—'} entered` : 'None entered' : '' }
    // REC-08: On / Off of one kind. RCF-06: its fields are kept in its own data file, read when the editor opens.
    case 'records:risks': case 'records:improvements': case 'records:initiatives': return (context.records ?? builtInSetup())[id.slice('records:'.length) as RecordKindKey].on ? 'On' : 'Off'
    case 'fields:risks': case 'fields:improvements': case 'fields:initiatives': return 'Set in the data file of the kind'
    default: return ''
  }
}
