import type { AzureWorkItem } from './domain'
import { itemIndex, parentsOf, type ItemIndex } from './itemChain.ts'
import { calendarCovers, calendarDaysFor, calendarMonth, countedDays, normalizeHolidayCalendar, type CalendarDay } from './holidayCalendar.ts'
import { isMonthTask, timeWritingMonth, workingDays } from './azureInsights.ts'
import { isMine, type Me } from './myWork.ts'
import { isAdhocTagged, isImportedRow } from './adhocFigures.ts'
import { absenceKindBy, defaultBucketRules, isNpraTaskBy, isTrainingTaggedBy, isTrainingWorkBy, normalizeBucketRules, rulesOf, type BucketRules } from './bucketRules.ts'
import { normalizeInsightThresholds, type InsightThresholds } from './insightThresholds.ts'
import { storedSpeedThresholds, type SpeedThresholds } from './connectionSpeed.ts'
// CAP-75: a saved default may be any built-in (v1, v2, v3) or a profile of one's own.
import { defaultActualsLockDay, defaultPlanLockDay } from './planningLock.ts'
import { currentProfileId, deductionsProfileId, oldProfileId } from './calculationProfiles.ts'
import { activeFigureLock, damagedLocks, addHours, applyProfile, groupUtilization, type FormulaFigureSet, defaultProfile, emptyCalcInputs, normalizeCalculationProfiles, normalizeFigureLocks, normalizeProfileTerms, profileFormula, type ProfileTerms, type BucketHours, type BucketKey, type CalcInputs, type CalculationProfile, type FigureLock } from './calculationProfiles.ts'

// Capacity model for the selected month. Source rows are the Tasks whose title starts or ends with the month and year
// ("October 2026 | …", any delimiter), under any story; absence is everything under the
// configured absence Epic, where each person has a Feature for PTO / Sick Leave / Unplanned Leave.
// Shared time: an Epic or Feature (by ID) whose month Tasks apply to many people at once instead of to the assignee —
// regional or company holidays (absence) and common activities such as PI Planning or an audit (reserved time). The
// scope is everyone or the people mapped to one region (Admin → People & access → People). Hours per Task: Original Estimate, else
// Completed Work, else one working day.
export type SharedTimeKind = 'holiday' | 'activity'
export type SharedTimeScope = 'everyone' | Region
export interface SharedTimeRule { id: number; kind: SharedTimeKind; scope: SharedTimeScope; label?: string }
// NPRA (non-project related activities: internal meetings such as stand-ups, special projects and town halls, and
// trainings such as white belt, AI and Cornerstone): a Task is NPRA when it or an ancestor carries a tag starting with
// "NPRA" ("NPRA", "NPRA Hours", "NPRA - Training") or "Training" (CAP-32). The hours booked on NPRA Tasks count as
// utilized hours (CAP-13, CAP-38; a calculation profile can set this) and are tracked against npraHoursPerMonth (20 by default),
// the maximum per person per month; hours over it are flagged. 0 tracks without a maximum.
// defaultJoinedOn: the Time tracking started of everyone without their own (YYYY-MM-DD; '' for none): months before it give them no
// capacity (CAP-15).
// Month locks (MON-06, MON-07, MON-21…MON-24): each month's plan and actuals lock dates (YYYY-MM-DD, the day itself still
// open), an early lock per month, and the reason and who changed it — kept with the capacity settings in Git.
// CAP-36: hours every person keeps for standard activities, deducted from the Old Calculation Net Capacity; the total
// is the sum of the breakup lines (one set for everyone and every month, shared in Git with the capacity settings).
// A number as people write it: a finite number or a plain decimal text; '0x10', '1e3' and true are none.
export const plainDecimal = (value: unknown) => typeof value === 'number' ? value : typeof value === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(value) ? Number(value) : NaN
const hoursLineValid = (raw: unknown) => { const hours = plainDecimal((raw as { hours?: unknown } | null)?.hours); return Number.isFinite(hours) && hours >= 0 && hours <= 744 }
export interface StandardHourLine { label: string; hours: number }
export const defaultStandardHours: StandardHourLine[] = [{ label: 'Standard hours', hours: 32 }]
export function normalizeStandardHours(value: unknown): StandardHourLine[] {
  // An empty list is 0 h (the breakup was emptied); a list without one usable line is not: the default applies (SET-81 names it).
  if (!Array.isArray(value) || (value.length > 0 && !value.some(hoursLineValid))) return defaultStandardHours.map((line) => ({ ...line }))
  return value.slice(0, 20).flatMap((raw) => {
    const entry = (raw && typeof raw === 'object' ? raw : {}) as { label?: unknown; hours?: unknown }
    if (!hoursLineValid(raw)) return []
    const hours = plainDecimal(entry.hours)
    const label = typeof entry.label === 'string' && entry.label.trim() ? entry.label.trim().slice(0, 80) : 'Standard hours'
    return [{ label, hours: Math.round(hours * 100) / 100 }]
  })
}
export const standardHoursTotal = (lines: StandardHourLine[] | undefined) => Math.round((lines ?? defaultStandardHours).reduce((sum, line) => sum + line.hours, 0) * 100) / 100
export interface MonthLock { planOn?: string; actualsOn?: string; planLocked?: boolean; actualsLocked?: boolean; reason?: string; updatedAt?: string; updatedBy?: string }
export const defaultTeamCapacityDeductions = { travel: 0, breaks: 0, meetings: 0 }
export type TeamCapacityDeductions = typeof defaultTeamCapacityDeductions

function normalizeTeamCapacityDeductions(value: unknown): TeamCapacityDeductions | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const input = value as Record<string, unknown>
  const hours = (key: keyof TeamCapacityDeductions) => {
    const raw = input[key]
    const number = plainDecimal(raw)
    return Number.isFinite(number) && number > 0 ? number : 0
  }
  const deductions = { travel: hours('travel'), breaks: hours('breaks'), meetings: hours('meetings') }
  return deductions.travel || deductions.breaks || deductions.meetings ? deductions : undefined
}

export interface CapacitySettings { teamCapacityDeductions?: TeamCapacityDeductions; actualsNotUpdatedBelow?: number; planningNotCompletedBelow?: number; planLockDay?: number; actualsLockDay?: number; monthLocks?: Record<string, MonthLock>; absenceEpicId: number; hoursPerDay: number; overloadedAt: number; availableBelow: number; npraHoursPerMonth: number; defaultJoinedOn?: string; sharedTime?: SharedTimeRule[]; standardHours?: StandardHourLine[]; oldCalcExcludedScopes?: SharedTimeScope[]; profiles?: Record<string, ResourceProfile>
  // CAP-41/42: custom calculation profiles and the default profile's id; CAP-43: the locked figures per month.
  calculationProfiles?: CalculationProfile[]; defaultProfileId?: string; defaultChosenWithV3?: boolean; figureLocks?: Record<string, FigureLock[]>
  // CAP-52: the names of the figures per calculation profile (cards, columns, formula); undefined = the built-in names.
  profileTerms?: ProfileTerms
  // CAP-46: the words and tags that decide absence kinds, training and other NPRA (built-in ones when unset).
  bucketRules?: BucketRules
  // CAP-47: the insight thresholds of Team Capacity (built-in values when unset).
  insightThresholds?: InsightThresholds
  // CAP-132: the public holidays and wellness days per region, by date.
  holidayCalendar?: CalendarDay[]
  // SPD-05: the Connection speed thresholds (built-in values when unset; a value outside its range is dropped when read).
  connectionSpeed?: SpeedThresholds
  // CAP-50: the team roles and app access roles left out of capacity (built-in: Lead, Manager; People Manager).
  capacityRoles?: CapacityRoles
  // CAP-50: each person's app access roles by email (from access.json at run time; never stored here).
  accessRoles?: Record<string, string[]>
  // CAP-51: each person's work email as Azure DevOps gives it (Assigned To), set by the app at run time; never stored.
  azureEmails?: Record<string, string> }
export interface CapacityRoles { excludedResourceRoles: ResourceRole[]; excludedAccessRoles: string[] }
// CAP-82: Team Capacity's "Actuals not completed" (CAP-85; the setting keeps its saved name) — a member's actual work below this % of their (pro-rated) planned work;
// a whole number from 1 to 100, kept in the shared capacity settings only once set (a settings file without it reads 50).
export const defaultActualsNotUpdatedBelow = 50
const actualsBelowOf = (value: unknown) => { const number = Number(value); return value != null && value !== '' && Number.isInteger(number) && number >= 1 && number <= 100 ? number : undefined }
export const actualsNotUpdatedBelowOf = (settings: Pick<CapacitySettings, 'actualsNotUpdatedBelow'>) => actualsBelowOf(settings.actualsNotUpdatedBelow) ?? defaultActualsNotUpdatedBelow
// CAP-84: Team Capacity's "Planning not completed" — a member's own planned work (0 h included, CAP-85) below this % of their available
// hours; a whole number from 1 to 100, kept in the shared capacity settings only once set (a settings file without it reads 50).
export const defaultPlanningNotCompletedBelow = 50
export const planningNotCompletedBelowOf = (settings: Pick<CapacitySettings, 'planningNotCompletedBelow'>) => actualsBelowOf(settings.planningNotCompletedBelow) ?? defaultPlanningNotCompletedBelow
export const defaultCapacitySettings: CapacitySettings = { absenceEpicId: 37778, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, npraHoursPerMonth: 20, defaultJoinedOn: '2026-05-01' }
// An NPRA Task: tagged itself, or under a tagged Story / Feature / Epic (the absence Epic and mapped shared time win).
// CAP-46: the tags come from the bucket rules (built-in: NPRA, Training).
export const isTrainingTagged = (task: AzureWorkItem, chain: AzureWorkItem[], rules: BucketRules = defaultBucketRules) => isTrainingTaggedBy(rules, task, chain)
export const isNpraTask = (task: AzureWorkItem, chain: AzureWorkItem[], rules: BucketRules = defaultBucketRules) => isNpraTaskBy(rules, task, chain)
export const regions = ['India', 'Netherlands', 'US'] as const
export type Region = typeof regions[number]
export type LoadStatus = 'Overloaded' | 'Balanced' | 'Has capacity' | 'No bookings'
export type AbsenceKind = 'PTO' | 'Sick Leave' | 'Unplanned Leave' | 'Public holiday' | 'Other absence'
export const absenceKinds: AbsenceKind[] = ['PTO', 'Sick Leave', 'Unplanned Leave', 'Public holiday', 'Other absence']

// Resource profile kept with the shared app data and keyed by the Azure Assigned To display name. Region decides
// which regional holidays apply; role and reporting line describe the team structure. joinedOn / leftOn (YYYY-MM-DD,
// both days worked) limit the person's funded hours to the working days they are employed: a month before joining or
// after leaving gives them no capacity and leaves them out of the head-count; a month they join or leave in is prorated.
export const resourceRoles = ['QE', 'QMS', 'CAPA', 'Lead', 'Manager'] as const
export type ResourceRole = typeof resourceRoles[number]
// removed (CAP-33): taken out of Admin → People & access → People and out of every capacity figure (their hours too); restorable.
// CAP-49: email links the person (Azure DevOps display name) to their app access (access.json is keyed by email).
export interface ResourceProfile { region?: Region; role?: ResourceRole; reportsTo?: string; peopleManager?: boolean; joinedOn?: string; leftOn?: string; listed?: 'team' | 'added'; removed?: boolean; email?: string; sample?: boolean }
// An impossible day (2026-13-01) is no day, never an error (KB-413).
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value)

// SMP-10: a person of the synthetic sample is never part of the shared data; withoutSample takes the sample's people and
// release documents out of the state when real data replaces the sample.
export const realProfiles = <P extends { sample?: boolean }>(profiles: Record<string, P>): Record<string, P> => Object.fromEntries(Object.entries(profiles).filter(([, profile]) => !profile.sample))
export function withoutSample<T extends { resourceProfiles?: Record<string, { sample?: boolean }>; releaseSource?: { sample?: boolean } }>(draft: T): T {
  if (draft.resourceProfiles) draft.resourceProfiles = realProfiles(draft.resourceProfiles)
  if (draft.releaseSource?.sample) delete draft.releaseSource
  return draft
}
export function normalizeProfiles(value: unknown): Record<string, ResourceProfile> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const result: Record<string, ResourceProfile> = {}
  for (const [name, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!name.trim() || !raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const input = raw as Record<string, unknown>
    const profile: ResourceProfile = {}
    if (regions.includes(input.region as Region)) profile.region = input.region as Region
    if (resourceRoles.includes(input.role as ResourceRole)) profile.role = input.role as ResourceRole
    if (typeof input.reportsTo === 'string' && input.reportsTo.trim() && input.reportsTo !== name) profile.reportsTo = input.reportsTo
    if (input.peopleManager === true) profile.peopleManager = true
    if (isDay(input.joinedOn)) profile.joinedOn = input.joinedOn
    if (isDay(input.leftOn) && !(profile.joinedOn && input.leftOn < profile.joinedOn)) profile.leftOn = input.leftOn
    if (input.listed === 'team' || input.listed === 'added') profile.listed = input.listed
    if (input.removed === true) profile.removed = true
    if (input.sample === true) profile.sample = true
    if (typeof input.email === 'string' && /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(input.email.trim())) profile.email = input.email.trim().toLowerCase()
    if (Object.keys(profile).length) result[name] = profile
  }
  return result
}

// A Feature under the absence Epic whose title names holidays and a region (e.g. "Public Holidays - India") holds
// that region's holidays; its month Tasks apply to everyone mapped to the region instead of to the assignee.
export function holidayRegion(title: string): Region | null {
  if (!/\bholidays?\b/i.test(title)) return null
  // A country by its name anywhere, or by its code: set apart by a separator (any case), or in capitals next to the
  // holiday words ("NL Public Holidays", "Holidays US 2026"). "Holidays IN the summer" names none; two countries: none.
  const named = (name: RegExp, code: string) => name.test(title) || new RegExp(`(?:^|[-–—|:,/([])\\s*${code}\\s*(?:$|[-–—|:,/)\\]])`, 'i').test(title) || new RegExp(`^${code}\\s|\\s${code}\\s*(?:$|[-–—|:,/)\\]\\d])`).test(title)
  const found: Region[] = [...(named(/\bindia\b/i, 'IN') ? ['India' as const] : []), ...(named(/\b(netherlands|holland|dutch)\b/i, 'NL') ? ['Netherlands' as const] : []), ...(named(/\b(united states|usa)\b/i, 'US') ? ['US' as const] : [])]
  return found.length === 1 ? found[0] : null
}

// Working days (Monday–Friday) of a month that fall within a person's employment, joining and leaving days included.
export function employedDays(month: string, profile?: Pick<ResourceProfile, 'joinedOn' | 'leftOn'>) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Choose a valid month.')
  const [year, index] = month.split('-').map(Number), last = new Date(Date.UTC(year, index, 0)).getUTCDate()
  let days = 0
  for (let day = 1; day <= last; day += 1) {
    const weekday = new Date(Date.UTC(year, index - 1, day)).getUTCDay(), date = `${month}-${String(day).padStart(2, '0')}`
    if (weekday === 0 || weekday === 6 || (profile?.joinedOn && date < profile.joinedOn) || (profile?.leftOn && date > profile.leftOn)) continue
    days += 1
  }
  return days
}

// adhocPlanned / adhocWork (CAP-86): the part of planned / work on month Tasks tagged ad-hoc (absent in figures locked before).
export interface StreamLoad { key: string; epic?: AzureWorkItem; title: string; work: number; planned: number; tasks: number; adhocPlanned?: number; adhocWork?: number }
// npra: hours booked on NPRA Tasks; npraAllowance: the per-person allowance; npraOver: hours over it (0 within it);
// npraDeducted: the NPRA hours a calculation profile takes off the capacity (0 in the built-in profiles).
export interface PersonLoad {
  name: string; employedDays: number; funded: number; absence: number; absenceByKind: Record<AbsenceKind, number>; reserved: number; available: number
  npra: number; npraPlanned: number; npraTasks: number; npraAllowance: number; npraOver: number; npraDeducted: number
  // CAP-74: the standard deductions taken off this person's capacity this month (pro-rated); absent in figures locked before.
  standardDeductions?: number
  // CAP-38: NPRA split into Trainings and Other NPRA; common activities planned / recorded; utilized = every hour that
  // counts as used (work + trainings + other NPRA + common activities). npra = training + npraOther; npraDeducted is 0.
  training: number; trainingPlanned: number; npraOther: number; npraOtherPlanned: number; reservedPlanned: number; reservedActual: number
  utilized: number; utilizedPlanned: number
  // CAP-55: the figures a typed formula read for this person (group totals add them up).
  formulaFigures?: FormulaFigureSet
  work: number; planned: number; utilization: number | null; plannedUtilization: number | null; status: LoadStatus; tasks: number; streams: StreamLoad[]
  // CAP-35 (Old Calculation): every hour of the person — work, absence, holidays, training, NPRA and the shared time
  // that applies to them — planned (Original Estimate) and actual (Completed Work).
  allPlanned: number; allActual: number
  // MYD-32: the part of utilizedPlanned / utilized (work, trainings, other NPRA) on month Tasks tagged ad-hoc; absent in
  // figures locked before. imported: the person's hours of the month include imported Historical hours (CAP-79).
  adhocPlanned?: number; adhocWork?: number; imported?: boolean
  // CAP-37: the shared time ('All' / 'All-<Region>') in allPlanned / allActual, by scope, so the Old Calculation can leave a group out.
  sharedByScope: Partial<Record<SharedTimeScope, { planned: number; actual: number }>>
}
export interface StreamSummary extends StreamLoad { people: number; features: number; share: number | null }

type ThresholdKey = 'absenceEpicId' | 'hoursPerDay' | 'overloadedAt' | 'availableBelow' | 'npraHoursPerMonth'
// The default Time tracking started: a valid day, '' when cleared, else the built-in default (1 May 2026).
const defaultJoinedOf = (value: unknown) => value === '' ? '' : isDay(value) ? value : defaultCapacitySettings.defaultJoinedOn!
export function normalizeCapacitySettings(value: unknown): CapacitySettings {
  const input = (value && typeof value === 'object' ? value : {}) as Partial<Record<ThresholdKey, unknown>>
  const number = (key: ThresholdKey, min: number) => { const candidate = plainDecimal(input[key]); return Number.isFinite(candidate) && candidate >= min ? candidate : defaultCapacitySettings[key] }
  const sharedTime = normalizeSharedTime((value as { sharedTime?: unknown } | null)?.sharedTime)
  const settings = { absenceEpicId: Math.trunc(number('absenceEpicId', 1)), hoursPerDay: number('hoursPerDay', 0.25), overloadedAt: number('overloadedAt', 1), availableBelow: number('availableBelow', 0), npraHoursPerMonth: number('npraHoursPerMonth', 0), defaultJoinedOn: defaultJoinedOf((value as { defaultJoinedOn?: unknown } | null)?.defaultJoinedOn), ...(sharedTime.length ? { sharedTime } : {}) }
  const locks = normalizeLocks(value)
  const deductions = normalizeTeamCapacityDeductions((value as Partial<CapacitySettings> | null)?.teamCapacityDeductions)
  // CAP-36: kept only once set (an empty breakup is 0 h); without one the default 32 h applies.
  const standard = (value as { standardHours?: unknown } | null)?.standardHours
  // CAP-37: the shared-time groups left out of the Old Calculation (kept only when some are).
  const excluded = (value as { oldCalcExcludedScopes?: unknown } | null)?.oldCalcExcludedScopes
  const oldCalcExcludedScopes = Array.isArray(excluded) ? sharedTimeScopes.filter((scope) => excluded.includes(scope)) : []
  // CAP-41…43: custom profiles, the default profile (a known id only) and the locked figures, each kept only once set.
  const raw = (value ?? {}) as { calculationProfiles?: unknown; defaultProfileId?: unknown; defaultChosenWithV3?: unknown; figureLocks?: unknown; bucketRules?: unknown; insightThresholds?: unknown; connectionSpeed?: unknown; capacityRoles?: unknown; profileTerms?: unknown }
  const profileTerms = normalizeProfileTerms(raw.profileTerms)
  const capacityRoles = normalizeCapacityRoles(raw.capacityRoles)
  const insightThresholds = normalizeInsightThresholds(raw.insightThresholds)
  const connectionSpeed = storedSpeedThresholds(raw.connectionSpeed)
  const bucketRules = normalizeBucketRules(raw.bucketRules)
  const calculationProfiles = normalizeCalculationProfiles(raw.calculationProfiles)
  // CAP-77, CAP-78: v3 is the default without a stored entry; a v2 default saved before v3 became the default (no
  // defaultChosenWithV3 mark) is dropped once, so it reads as v3. An Admin's Make default since then carries the mark.
  const defaultProfileId = typeof raw.defaultProfileId === 'string' && [currentProfileId, oldProfileId, deductionsProfileId, ...calculationProfiles.map((profile) => profile.id)].includes(raw.defaultProfileId) && raw.defaultProfileId !== deductionsProfileId && (raw.defaultProfileId !== currentProfileId || raw.defaultChosenWithV3 === true) ? raw.defaultProfileId : undefined
  const figureLocks = normalizeFigureLocks(raw.figureLocks)
  const actualsNotUpdatedBelow = actualsBelowOf((value as { actualsNotUpdatedBelow?: unknown } | null)?.actualsNotUpdatedBelow)
  const planningNotCompletedBelow = actualsBelowOf((value as { planningNotCompletedBelow?: unknown } | null)?.planningNotCompletedBelow)
  const holidayCalendar = normalizeHolidayCalendar((value as { holidayCalendar?: unknown } | null)?.holidayCalendar)
  const withLocks = { ...settings, ...locks, ...(holidayCalendar.length ? { holidayCalendar } : {}), ...(deductions ? { teamCapacityDeductions: deductions } : {}), ...(Array.isArray(standard) ? { standardHours: normalizeStandardHours(standard) } : {}), ...(oldCalcExcludedScopes.length ? { oldCalcExcludedScopes } : {}), ...(calculationProfiles.length ? { calculationProfiles } : {}), ...(defaultProfileId ? { defaultProfileId, ...(raw.defaultChosenWithV3 === true ? { defaultChosenWithV3: true } : {}) } : {}), ...(Object.keys(figureLocks).length ? { figureLocks } : {}), ...(bucketRules ? { bucketRules } : {}), ...(insightThresholds ? { insightThresholds } : {}), ...(connectionSpeed ? { connectionSpeed } : {}), ...(capacityRoles ? { capacityRoles } : {}), ...(profileTerms ? { profileTerms } : {}), ...(actualsNotUpdatedBelow != null ? { actualsNotUpdatedBelow } : {}), ...(planningNotCompletedBelow != null ? { planningNotCompletedBelow } : {}) }
  // The two limits must be in order: the one that does not fit with the built-in other one is replaced, not both.
  const { availableBelow, overloadedAt } = withLocks
  if (availableBelow < overloadedAt) return withLocks
  if (overloadedAt > defaultCapacitySettings.availableBelow) return { ...withLocks, availableBelow: defaultCapacitySettings.availableBelow }
  return { ...withLocks, overloadedAt: Math.max(defaultCapacitySettings.overloadedAt, availableBelow + 1) }
}
// SET-81: the stored capacity values that were not usable, so another value is used instead (normalizeCapacitySettings):
// each with its name as Admin shows it, the stored value and the value used. A missing value (an older file) is none.
export interface ReplacedValue { label: string; stored: string; used: string }
const plain = (value: unknown) => { const text = typeof value === 'string' ? value : JSON.stringify(value) ?? String(value); return text.length > 40 ? `${text.slice(0, 40)}…` : text || 'empty' }
export function replacedCapacityValues(value: unknown): ReplacedValue[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  const raw = value as Record<string, unknown>, used = normalizeCapacitySettings(value)
  const number = (key: keyof CapacitySettings, label: string, fallback?: number): ReplacedValue[] => {
    const now = (used[key] as number | undefined) ?? fallback
    return raw[key] === undefined || (raw[key] !== null && raw[key] !== '' && Number(raw[key]) === now) ? [] : [{ label, stored: plain(raw[key]), used: String(now) }]
  }
  return [
    ...number('hoursPerDay', 'Funded hours per day'), ...number('absenceEpicId', 'Team Holidays and Training Epic'),
    ...number('overloadedAt', 'Overloaded above (%)'), ...number('availableBelow', 'Has capacity below (%)'), ...number('npraHoursPerMonth', 'NPRA maximum (h)'),
    ...number('planningNotCompletedBelow', 'Planning not completed below (%)', defaultPlanningNotCompletedBelow), ...number('actualsNotUpdatedBelow', 'Actuals not completed below (%)', defaultActualsNotUpdatedBelow),
    ...number('planLockDay', 'Last day to update the plan', defaultPlanLockDay), ...number('actualsLockDay', 'Last day to update actuals', defaultActualsLockDay),
    ...(Array.isArray(raw.standardHours) ? raw.standardHours.filter((line) => !hoursLineValid(line)).map((line) => ({ label: 'Standard hours line', stored: plain(line), used: `a total of ${standardHoursTotal(used.standardHours)} h` })) : []),
    ...(raw.teamCapacityDeductions && typeof raw.teamCapacityDeductions === 'object' ? (['travel', 'breaks', 'meetings'] as const).flatMap((key) => { const stored = (raw.teamCapacityDeductions as Record<string, unknown>)[key], hours = plainDecimal(stored); return stored === undefined || (Number.isFinite(hours) && hours >= 0) ? [] : [{ label: `Standard deductions, ${key}`, stored: plain(stored), used: '0 h' }] }) : []),
    ...damagedLocks(raw.figureLocks).map((entry) => ({ label: `Locked figures of ${entry.month}`, stored: `${entry.count} unreadable figure${entry.count === 1 ? '' : 's'}`, used: '0' })),
    ...(raw.defaultJoinedOn !== undefined && raw.defaultJoinedOn !== used.defaultJoinedOn ? [{ label: 'Time tracking started', stored: plain(raw.defaultJoinedOn), used: plain(used.defaultJoinedOn) }] : []),
  ]
}
export const replacedText = (list: ReplacedValue[]) => list.map((entry) => `${entry.label}: ${entry.stored} is not valid, ${entry.used} is used`).join('; ')
const lockDay = (value: unknown) => { const day = Number(value); return Number.isInteger(day) && day >= 1 && day <= 28 ? day : undefined }
function normalizeLocks(value: unknown) {
  const input = (value && typeof value === 'object' ? value : {}) as { planLockDay?: unknown; actualsLockDay?: unknown; monthLocks?: unknown }
  const monthLocks: Record<string, MonthLock> = {}
  if (input.monthLocks && typeof input.monthLocks === 'object' && !Array.isArray(input.monthLocks)) for (const [month, raw] of Object.entries(input.monthLocks as Record<string, unknown>)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !raw || typeof raw !== 'object') continue
    const entry = raw as Record<string, unknown>, lock: MonthLock = {}
    if (isDay(entry.planOn)) lock.planOn = entry.planOn
    if (isDay(entry.actualsOn)) lock.actualsOn = entry.actualsOn
    if (entry.planLocked === true) lock.planLocked = true
    if (entry.actualsLocked === true) lock.actualsLocked = true
    if (typeof entry.reason === 'string' && entry.reason.trim()) lock.reason = entry.reason.trim().slice(0, 500)
    if (typeof entry.updatedAt === 'string') lock.updatedAt = entry.updatedAt.slice(0, 40)
    if (typeof entry.updatedBy === 'string') lock.updatedBy = entry.updatedBy.slice(0, 200)
    if (lock.planOn || lock.actualsOn || lock.planLocked || lock.actualsLocked) monthLocks[month] = lock
  }
  const planLockDay = lockDay(input.planLockDay), actualsLockDay = lockDay(input.actualsLockDay)
  return { ...(planLockDay ? { planLockDay } : {}), ...(actualsLockDay ? { actualsLockDay } : {}), ...(Object.keys(monthLocks).length ? { monthLocks } : {}) }
}

// Settings the capacity model reads from the shared app data: thresholds plus each person's resource profile.
// Mappings read from the shared app data: one per work item ID (the last one wins), with a valid kind and scope.
export function normalizeSharedTime(value: unknown): SharedTimeRule[] {
  if (!Array.isArray(value)) return []
  const rules = new Map<number, SharedTimeRule>()
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const input = raw as Record<string, unknown>
    const id = Number(input.id), kind = input.kind, scope = input.scope
    if (!Number.isSafeInteger(id) || id < 1 || (kind !== 'holiday' && kind !== 'activity') || !(scope === 'everyone' || regions.includes(scope as Region))) continue
    const label = typeof input.label === 'string' ? input.label.trim().slice(0, 120) : ''
    rules.set(id, { id, kind, scope: scope as SharedTimeScope, ...(label ? { label } : {}) })
  }
  return [...rules.values()]
}
// The shared-time rule of a month Task: the nearest of the Task and its ancestors (nearest first) that is mapped; else a
// Feature under the absence Epic named like "Public Holidays - India" counts as that region's holidays (kept from
// before the mapping existed). undefined: an ordinary Task of its assignee.
export function sharedTimeOf(task: AzureWorkItem, chain: AzureWorkItem[], settings: CapacitySettings): (SharedTimeRule & { source: AzureWorkItem }) | undefined {
  const rules = settings.sharedTime ?? []
  if (rules.length) for (const item of [task, ...chain]) { const rule = rules.find((entry) => entry.id === item.id); if (rule) return { ...rule, source: item } }
  const epic = chain.find((item) => item.workItemType === 'Epic'), feature = chain.find((item) => item.workItemType === 'Feature')
  const region = epic?.id === settings.absenceEpicId && feature ? holidayRegion(feature.title) : null
  return region && feature ? { id: feature.id, kind: 'holiday', scope: region, source: feature } : undefined
}
// The shared-time groups: 'All' (everyone) and 'All-<Region>'.
export const sharedTimeScopes: SharedTimeScope[] = ['everyone', ...regions]
export const sharedTimeScopeLabel = (scope: SharedTimeScope) => scope === 'everyone' ? 'All' : `All-${scope}`
export const inScope = (scope: SharedTimeScope, region: Region | undefined) => scope === 'everyone' || scope === region

// CAP-68 (KB-235): a person's profile (People & access: Time tracking started, Left on, region, role) for an Azure
// DevOps name — the profile saved under exactly that name; else the one profile whose name is the same apart from letter
// case and spaces (non-breaking and other Unicode spaces too); else the one profile whose e-mail is the person's Azure
// DevOps e-mail (azureEmails). Two or more such profiles: none (the defaults apply — never a guess).
// KB-237: spaces around a comma or semicolon are ignored too — Azure DevOps may give "Surname , First" for a name saved
// as "Surname, First" (and the other way round).
export const personKey = (name: string) => name.replace(/[\s\u00a0\u2000-\u200b\u202f\u205f\u3000\ufeff]+/g, ' ').replace(/ ?([,;]) ?/g, '$1 ').trim().toLowerCase()
const profileIndex = new WeakMap<Record<string, ResourceProfile>, { byKey: Map<string, string[]>; byEmail: Map<string, string[]> }>()
function indexOf(profiles: Record<string, ResourceProfile>) {
  let index = profileIndex.get(profiles)
  if (!index) {
    const byKey = new Map<string, string[]>(), byEmail = new Map<string, string[]>()
    const add = (map: Map<string, string[]>, key: string, name: string) => { if (key) map.set(key, [...(map.get(key) ?? []), name]) }
    for (const [name, profile] of Object.entries(profiles)) { add(byKey, personKey(name), name); add(byEmail, profile.email?.trim().toLowerCase() ?? '', name) }
    index = { byKey, byEmail }
    profileIndex.set(profiles, index)
  }
  return index
}
export function profileKeyOf(name: string, settings: Pick<CapacitySettings, 'profiles' | 'azureEmails'>): string | undefined {
  const profiles = settings.profiles
  if (!profiles || !name) return undefined
  if (Object.hasOwn(profiles, name)) return name
  const index = indexOf(profiles)
  const byName = index.byKey.get(personKey(name)) ?? []
  if (byName.length) return byName.length === 1 ? byName[0] : undefined
  const emails = settings.azureEmails ?? {}
  const email = emails[name]?.trim().toLowerCase()
  if (!email) return undefined
  const byEmail = index.byEmail.get(email) ?? []
  if (byEmail.length) return byEmail.length === 1 ? byEmail[0] : undefined
  // KB-237: the profile saved under another name that Azure DevOps gives the same work e-mail (e.g. the team list's
  // "Surname, First" and the Assigned To "Surname , First") — the same person. Two or more: none.
  const sameEmail = Object.keys(profiles).filter((key) => key !== name && emails[key]?.trim().toLowerCase() === email)
  return sameEmail.length === 1 ? sameEmail[0] : undefined
}
// KB-238: the profile that holds a person's Time tracking started / Left on. The team list can give one spelling ("Surname
// , First", listed, no dates) and People hold the dates under another ("Surname, First"): when the profile found by
// profileKeyOf has no dates of its own, the one other profile of the same person (the same name apart from letter case,
// spaces and spaces around a comma — or the same work e-mail) that has dates gives them. Two or more such: none.
const hasDates = (profile: ResourceProfile | undefined) => Boolean(profile?.joinedOn || profile?.leftOn)
export function datesKeyOf(name: string, settings: Pick<CapacitySettings, 'profiles' | 'azureEmails'>): string | undefined {
  const profiles = settings.profiles, key = profileKeyOf(name, settings)
  if (!profiles || !name || (key !== undefined && hasDates(profiles[key]))) return key
  const emails = settings.azureEmails ?? {}, own = personKey(name), email = emails[name]?.trim().toLowerCase()
  const same = Object.keys(profiles).filter((other) => other !== key && other !== name && hasDates(profiles[other]) && !profiles[other].removed
    && (personKey(other) === own || (email !== undefined && email !== '' && (profiles[other].email?.trim().toLowerCase() === email || emails[other]?.trim().toLowerCase() === email))))
  return same.length === 1 ? same[0] : key
}
export const profileOf = (name: string, settings: Pick<CapacitySettings, 'profiles' | 'azureEmails'>): ResourceProfile | undefined => {
  const key = profileKeyOf(name, settings), datesKey = datesKeyOf(name, settings)
  const profile = key === undefined ? undefined : settings.profiles?.[key]
  if (datesKey === undefined || datesKey === key) return profile
  const dates = settings.profiles?.[datesKey] ?? {}
  return { ...(profile ?? {}), ...(dates.joinedOn ? { joinedOn: dates.joinedOn } : {}), ...(dates.leftOn ? { leftOn: dates.leftOn } : {}) }
}

// CAP-50: the app access roles by email, set by the app whenever access.json is loaded or saved, so every page counts
// capacity with the same roles.
let currentAccessRoles: Record<string, string[]> = {}
let currentAzureEmails: Record<string, string> = {}
// CAP-51: the work email of each Azure DevOps name, from the fetched work (Assigned To), set by the app on every render.
// KB-237: also the members of the Time Writing team (name and work e-mail as Azure DevOps gives them); the Assigned To
// of the fetched work wins for a name in both.
let azureEmailsKey = '', azureEmailsCount = 0
// A number that changes whenever the e-mails change, for pages that keep a computed model (useMemo dependencies).
export const azureEmailsVersion = () => azureEmailsCount
export function setAzureEmails(items: { assignedTo?: string; assignedToEmail?: string }[], team: readonly { name: string; email?: string }[] = []) {
  const next: Record<string, string> = Object.fromEntries([
    ...team.flatMap((member) => member.name && member.email ? [[member.name, member.email.toLowerCase()]] : []),
    ...items.flatMap((item) => item.assignedTo && item.assignedToEmail ? [[item.assignedTo, item.assignedToEmail.toLowerCase()]] : []),
  ])
  const key = JSON.stringify(next)
  if (key === azureEmailsKey) return
  azureEmailsKey = key; azureEmailsCount += 1; currentAzureEmails = next
}
export function setAccessRoles(members: Record<string, string[]> | undefined) { currentAccessRoles = Object.fromEntries(Object.entries(members ?? {}).map(([email, list]) => [email.toLowerCase(), [...list]])) }
export function capacityContext(state: { capacitySettings?: unknown; resourceProfiles?: unknown }): CapacitySettings {
  return { ...normalizeCapacitySettings(state.capacitySettings), profiles: normalizeProfiles(state.resourceProfiles), accessRoles: currentAccessRoles, azureEmails: currentAzureEmails }
}

// CAP-50: which roles count for capacity. Built-in: Lead and Manager (team roles) and People Manager (app access role, or
// the People manager tick in Resources) are left out. Stored only when it differs from the built-in choice.
export const accessRoleNames = ['Tool Owner', 'Admin', 'Product Owner', 'People Manager', 'Scrum Master', 'Team Member'] as const
export const defaultCapacityRoles: CapacityRoles = { excludedResourceRoles: ['Lead', 'Manager'], excludedAccessRoles: ['People Manager'] }
export function normalizeCapacityRoles(value: unknown): CapacityRoles | undefined {
  if (!value || typeof value !== 'object') return undefined
  const input = value as { excludedResourceRoles?: unknown; excludedAccessRoles?: unknown }
  const pick = <T extends string>(list: unknown, allowed: readonly T[], fallback: T[]) => Array.isArray(list) ? allowed.filter((entry) => list.includes(entry)) : [...fallback]
  const roles = { excludedResourceRoles: pick(input.excludedResourceRoles, resourceRoles, defaultCapacityRoles.excludedResourceRoles), excludedAccessRoles: pick(input.excludedAccessRoles, accessRoleNames, defaultCapacityRoles.excludedAccessRoles as typeof accessRoleNames[number][]) as string[] }
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((entry) => b.includes(entry))
  return same(roles.excludedResourceRoles, defaultCapacityRoles.excludedResourceRoles) && same(roles.excludedAccessRoles, defaultCapacityRoles.excludedAccessRoles) ? undefined : roles
}
// Why a person is not counted for capacity because of a role (undefined when counted).
// CAP-57: only the person's team Role (People & access) decides whether they count for capacity — never their app
// access role (Admin, People Manager, …) nor the People manager tick, which only grant rights in the app.
export function roleExclusion(name: string, settings: CapacitySettings): string | undefined {
  const roles = settings.capacityRoles ?? defaultCapacityRoles, profile = profileOf(name, settings)
  return profile?.role && roles.excludedResourceRoles.includes(profile.role) ? `team role ${profile.role}` : undefined
}

export const absenceKind = (titles: string[], rules: BucketRules = defaultBucketRules): AbsenceKind => absenceKindBy(rules, titles)

export function loadStatus(utilization: number | null, settings: CapacitySettings): LoadStatus {
  if (utilization == null) return 'No bookings'
  if (utilization > settings.overloadedAt) return 'Overloaded' // CAP: strictly above the limit (owner decision 9)
  if (utilization < settings.availableBelow) return 'Has capacity'
  return 'Balanced'
}

const hours = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
// CAP-11, CAP-63: a holiday's hours — its Completed Work if recorded (0 too), else its Original Estimate, else one working day.
export const holidayHours = (task: Pick<AzureWorkItem, 'completedWork' | 'originalEstimate'>, hoursPerDay: number) => hours(task.completedWork ?? task.originalEstimate ?? hoursPerDay)
const percent = (numerator: number, denominator: number) => denominator > 0 ? Math.round(numerator / denominator * 10000) / 100 : null

// CAP-68, CAP-71: every spelling of one person's Assigned To (letter case and spaces, the same work e-mail or the same
// profile) read as one name, so their month counts once: the name of a profile, else the spelling on most Tasks. The
// same list back when nobody has two spellings.
export function onePerPerson(items: AzureWorkItem[], settings: Pick<CapacitySettings, 'profiles' | 'azureEmails'>): AzureWorkItem[] {
  const count = new Map<string, number>(), emails = new Map<string, string>()
  for (const item of items) {
    if (!item.assignedTo) continue
    count.set(item.assignedTo, (count.get(item.assignedTo) ?? 0) + (item.workItemType === 'Task' ? 1 : 0))
    if (item.assignedToEmail) emails.set(item.assignedTo, item.assignedToEmail.trim().toLowerCase())
  }
  const groups = new Map<string, Set<string>>() // a key of the person → every spelling with that key
  for (const name of count.keys()) {
    if (name === 'Unassigned') continue
    const profile = profileKeyOf(name, settings), email = emails.get(name) || settings.azureEmails?.[name]?.trim().toLowerCase()
    let group = new Set([name])
    const keys = [`name:${personKey(name)}`, ...(email ? [`email:${email}`] : []), ...(profile !== undefined ? [`profile:${profile}`] : [])]
    for (const key of keys) { const found = groups.get(key); if (found && found !== group) { for (const entry of group) found.add(entry); for (const [other, set] of groups) if (set === group) groups.set(other, found); group = found } }
    for (const key of keys) groups.set(key, group)
  }
  const shown = new Map<string, string>()
  for (const group of new Set(groups.values())) {
    if (group.size < 2) continue
    const order = [...group].sort((a, b) => Number(settings.profiles?.[b] !== undefined) - Number(settings.profiles?.[a] !== undefined) || count.get(b)! - count.get(a)! || a.localeCompare(b))
    for (const name of order.slice(1)) shown.set(name, order[0])
  }
  return shown.size ? items.map((item) => { const name = shown.get(item.assignedTo); return name === undefined ? item : { ...item, assignedTo: name } }) : items
}

export function capacityModel(source: AzureWorkItem[], month: string, settings: CapacitySettings = defaultCapacitySettings) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Choose a valid month.')
  const items = onePerPerson([...new Map(source.filter(item => item.state.trim().toLowerCase() !== 'removed').map(item => [item.key, item])).values()], settings)
  const index = itemIndex(items)
  const ancestors = (item: AzureWorkItem) => parentsOf(item, index)
  const monthlyTasks = items.filter(item => isMonthTask(item) && timeWritingMonth(item.title) === month)
  const funded = workingDays(month) * settings.hoursPerDay
  const rules = rulesOf(settings)
  const outside = new Map<string, { name: string; tasks: number; hours: number; joinedOn?: string; leftOn?: string }>()
  const removedPeople = new Map<string, { name: string; tasks: number; hours: number }>()
  const notCounted = new Map<string, { name: string; tasks: number; hours: number; reason: string }>()
  // A person's own Time tracking started wins; without one, the default Time tracking started of the settings applies.
  // CAP-68: the profile found by name, letter case and spaces, or e-mail (profileOf).
  const profileFor = (name: string) => profileOf(name, settings)
  const employmentOf = (name: string) => ({ joinedOn: profileFor(name)?.joinedOn ?? (settings.defaultJoinedOn || undefined), leftOn: profileFor(name)?.leftOn })
  // Settings read before the NPRA allowance existed (or built by hand) take the default allowance.
  const npraAllowance = typeof settings.npraHoursPerMonth === 'number' && Number.isFinite(settings.npraHoursPerMonth) && settings.npraHoursPerMonth >= 0 ? settings.npraHoursPerMonth : defaultCapacitySettings.npraHoursPerMonth
  const people = new Map<string, PersonLoad & { streamMap: Map<string, StreamLoad> }>()
  // CAP-41: the hours of each bucket per person, for the calculation profile.
  const calcs = new Map<string, CalcInputs>()
  const calcOf = (name: string) => { const found = calcs.get(name); if (found) return found; const made = emptyCalcInputs(); calcs.set(name, made); return made }
  const ownTask = (work: number, planned: number, deducted = work, tasks = 1): BucketHours => ({ estimate: planned, completed: work, estimateElseCompleted: planned || work, deducted, tasks })
  const streams = new Map<string, StreamSummary & { names: Set<string>; featureKeys: Set<string> }>()
  const emptyKinds = (): Record<AbsenceKind, number> => ({ 'PTO': 0, 'Sick Leave': 0, 'Unplanned Leave': 0, 'Public holiday': 0, 'Other absence': 0 })
  // Shared time (holidays, common activities): hours per mapped Epic / Feature, applied to the people in scope below.
  const shared = new Map<number | string, SharedTimeRule & { source: AzureWorkItem; hours: number; actual: number; tasks: number }>()
  for (const task of monthlyTasks) {
    const chain = ancestors(task)
    const epic = chain.find(item => item.workItemType === 'Epic')
    const feature = chain.find(item => item.workItemType === 'Feature')
    // An imported row for a group (HIS-13: "All", "All-BLR", "All-NL", "All-US") is shared time for that group: a
    // holiday under the absence Epic (or a mapped holiday Feature), else a common activity; trainings count as activity.
    const group = task.id < 0 && task.organization === 'history' ? /(?:^|;)\s*Shared:\s*(everyone|India|Netherlands|US)\s*(?:;|$)/.exec(task.tags)?.[1] as SharedTimeScope | undefined : undefined
    if (group) {
      const mapped = sharedTimeOf(task, chain, settings)
      // CAP-132: the calendar holds these days; the row is not counted again.
      const kind: SharedTimeKind = mapped?.kind ?? (epic?.id === settings.absenceEpicId && !isTrainingWorkBy(rules, task, chain) ? 'holiday' : 'activity')
      if (kind === 'holiday' && calendarCovers(settings, month, group)) continue
      const id = feature?.id ?? task.id, key = `history:${id}:${group}`
      const entry = shared.get(key) ?? { id, kind, scope: group, source: feature ?? task, hours: 0, actual: 0, tasks: 0 }
      entry.hours += hours(task.completedWork) || hours(task.originalEstimate); entry.actual += hours(task.completedWork); entry.tasks += 1
      shared.set(key, entry); continue
    }
    const rule = sharedTimeOf(task, chain, settings)
    // An imported historical row (HIS-12) is one person's own hours: under a holiday or common-activity Feature it
    // counts for that person only, never added up and spread over everyone in scope like an Azure DevOps booking.
    const inCalendar = rule?.kind === 'holiday' && calendarCovers(settings, month, rule.scope)
    const ownShare = rule && task.organization === 'history' && task.id < 0 ? rule : undefined
    if (rule && !ownShare) {
      if (inCalendar) continue // CAP-132
      const entry = shared.get(rule.id) ?? { ...rule, hours: 0, actual: 0, tasks: 0 }
      // CAP-60: a holiday is deducted by its actual if recorded, else planned (Completed Work, else Original Estimate,
      // else one working day); a common activity keeps its plan first (its hours are the planned utilized hours).
      entry.hours += rule.kind === 'holiday' ? holidayHours(task, settings.hoursPerDay) : hours(task.originalEstimate) || hours(task.completedWork) || settings.hoursPerDay; entry.actual += hours(task.completedWork); entry.tasks += 1
      shared.set(rule.id, entry); continue
    }
    const name = task.assignedTo || feature?.assignedTo || 'Unassigned'
    // CAP-33: a person removed in Admin → People & access → People is not counted — no capacity, no hours; listed apart.
    if (profileFor(name)?.removed) { const entry = removedPeople.get(name) ?? { name, tasks: 0, hours: 0 }; entry.tasks += 1; entry.hours += hours(task.completedWork); removedPeople.set(name, entry); continue }
    // CAP-50: a person in a role not counted for capacity (e.g. Lead, People Manager) is listed apart, hours too.
    const excludedBy = roleExclusion(name, settings)
    if (excludedBy) { const entry = notCounted.get(name) ?? { name, tasks: 0, hours: 0, reason: excludedBy }; entry.tasks += 1; entry.hours += hours(task.completedWork); notCounted.set(name, entry); continue }
    // Employed on no working day of the month (joined later or left earlier): no capacity, not counted; the hours
    // booked are listed apart (outsideEmployment) so they can be checked.
    const employment = employmentOf(name)
    const days = employedDays(month, employment)
    if (!days) { const entry = outside.get(name) ?? { name, tasks: 0, hours: 0, joinedOn: employment.joinedOn, leftOn: employment.leftOn }; entry.tasks += 1; entry.hours += hours(task.completedWork); outside.set(name, entry); continue }
    const personFunded = days * settings.hoursPerDay
    const person = people.get(name) ?? { name, employedDays: days, funded: personFunded, absence: 0, absenceByKind: emptyKinds(), available: personFunded, work: 0, planned: 0, utilization: null, plannedUtilization: null, status: 'No bookings' as LoadStatus, tasks: 0, streams: [], npra: 0, npraPlanned: 0, npraTasks: 0, npraAllowance, npraOver: 0, npraDeducted: 0, reserved: 0, allPlanned: 0, allActual: 0, sharedByScope: {}, training: 0, trainingPlanned: 0, npraOther: 0, npraOtherPlanned: 0, reservedPlanned: 0, reservedActual: 0, utilized: 0, utilizedPlanned: 0, adhocPlanned: 0, adhocWork: 0, imported: false, streamMap: new Map() }
    people.set(name, person)
    if (inCalendar) continue // CAP-132: an imported holiday of one's own
    const work = hours(task.completedWork), planned = hours(task.originalEstimate)
    person.allPlanned += planned; person.allActual += work
    if (isImportedRow(task)) person.imported = true
    // CAP-86, MYD-32: an ad-hoc Task's hours, counted below only where they count as planned / utilized work.
    const adhoc = isAdhocTagged(task.tags)
    if (ownShare) {
      const own = work || planned
      // CAP-40: a holiday with no Original Estimate counts its Completed Work as planned in the Old Calculation.
      if (ownShare.kind === 'holiday') { person.absence += own; person.absenceByKind['Public holiday'] += own; if (!planned) person.allPlanned += work } else { person.reserved += own; person.reservedPlanned += planned; person.reservedActual += work }
      addHours(calcOf(name).own[ownShare.kind === 'holiday' ? 'absence' : 'common'], ownTask(work, planned, own, 0))
      if (ownShare.kind === 'holiday') addHours(calcOf(name).absenceByKind['Public holiday'] ??= { estimate: 0, completed: 0, estimateElseCompleted: 0, deducted: 0, tasks: 0 }, ownTask(work, planned, own, 0))
      continue
    }
    // Team Holidays and Training (CAP-16): leave is absence; training is NPRA.
    const training = epic?.id === settings.absenceEpicId && isTrainingWorkBy(rules, task, chain)
    if (epic?.id === settings.absenceEpicId && !training) {
      const kind = absenceKind([task.title, ...chain.filter(item => item.workItemType !== 'Epic').map(item => item.title)], rules)
      // CAP-60: leave comes off the capacity by its actual if recorded, else planned (Completed Work when above 0,
      // else Original Estimate), the same rule as holidays — planned leave lowers the capacity before it is booked.
      const own = work || planned
      person.absence += own; person.absenceByKind[kind] += own
      // CAP-40: absence with no Original Estimate counts its Completed Work as planned in the Old Calculation.
      if (!planned) person.allPlanned += work
      addHours(calcOf(name).own.absence, ownTask(work, planned, own))
      addHours(calcOf(name).absenceByKind[kind] ??= { estimate: 0, completed: 0, estimateElseCompleted: 0, deducted: 0, tasks: 0 }, ownTask(work, planned, own))
      continue
    }
    if (training || isNpraTask(task, chain, rules)) {
      person.npra += work; person.npraPlanned += planned; person.npraTasks += 1
      if (adhoc) { person.adhocPlanned! += planned; person.adhocWork! += work }
      // CAP-38: a training (under the absence Epic, or tagged Training on the Task or above it) vs any other NPRA.
      if (training || isTrainingTagged(task, chain, rules)) { person.training += work; person.trainingPlanned += planned; addHours(calcOf(name).own.training, ownTask(work, planned)) } else { person.npraOther += work; person.npraOtherPlanned += planned; addHours(calcOf(name).own.npraOther, ownTask(work, planned)) }
      continue
    }
    person.work += work; person.planned += planned; person.tasks += 1
    if (adhoc) { person.adhocPlanned! += planned; person.adhocWork! += work }
    addHours(calcOf(name).own.work, ownTask(work, planned))
    const key = epic?.key ?? 'unmapped', title = epic?.title ?? 'No Epic path'
    const personStream = person.streamMap.get(key) ?? { key, epic, title, work: 0, planned: 0, tasks: 0, adhocPlanned: 0, adhocWork: 0 }
    personStream.work += work; personStream.planned += planned; personStream.tasks += 1; person.streamMap.set(key, personStream)
    if (adhoc) { personStream.adhocPlanned = (personStream.adhocPlanned ?? 0) + planned; personStream.adhocWork = (personStream.adhocWork ?? 0) + work }
    const stream = streams.get(key) ?? { key, epic, title, work: 0, planned: 0, tasks: 0, people: 0, features: 0, share: null, names: new Set<string>(), featureKeys: new Set<string>() }
    stream.work += work; stream.planned += planned; stream.tasks += 1; stream.names.add(name); if (feature) stream.featureKeys.add(feature.key); streams.set(key, stream)
  }
  // CAP-132: each person's own days of the calendar, from their first to their last day, as absence.
  const calendarPeople = [...people.values()].map((person) => {
    const region = profileFor(person.name)?.region
    for (const { scope, hours: each } of calendarDaysFor(settings, month, region, employmentOf(person.name))) {
      person.absence += each; person.absenceByKind['Public holiday'] += each; person.allPlanned += each; person.allActual += each
      const byScope = person.sharedByScope[scope] ??= { planned: 0, actual: 0 }
      byScope.planned += each; byScope.actual += each
      addHours((calcOf(person.name).shared[scope] ??= {}).absence ??= { estimate: 0, completed: 0, estimateElseCompleted: 0, deducted: 0, tasks: 0 }, { estimate: each, completed: each, estimateElseCompleted: each, deducted: each })
    }
    return region
  })
  const calendarTime = sharedTimeScopes.flatMap((scope, index) => {
    const days = calendarMonth(settings, month).filter((day) => day.scope === scope)
    return days.length ? [{ id: -1 - index, kind: 'holiday' as const, scope, title: 'Holiday calendar', hours: countedDays(days, settings.hoursPerDay).reduce((sum, day) => sum + day.hours, 0), tasks: 0, item: undefined, people: calendarPeople.filter((region) => inScope(scope, region)).length }] : []
  })
  const taskTime = [...shared.values()].map((entry) => {
    const inside = [...people.values()].filter((person) => inScope(entry.scope, profileFor(person.name)?.region))
    for (const person of inside) {
      if (entry.kind === 'holiday') { person.absence += entry.hours; person.absenceByKind['Public holiday'] += entry.hours }
      else { person.reserved += entry.hours; person.reservedPlanned += entry.hours; person.reservedActual += entry.actual }
      person.allPlanned += entry.hours; person.allActual += entry.actual
      const byScope = person.sharedByScope[entry.scope] ?? { planned: 0, actual: 0 }
      byScope.planned += entry.hours; byScope.actual += entry.actual; person.sharedByScope[entry.scope] = byScope
      const calc = calcOf(person.name), bucket: BucketKey = entry.kind === 'holiday' ? 'absence' : 'common'
      const part = (calc.shared[entry.scope] ??= {})[bucket] ??= { estimate: 0, completed: 0, estimateElseCompleted: 0, deducted: 0, tasks: 0 }
      addHours(part, { estimate: entry.hours, completed: entry.actual, estimateElseCompleted: entry.hours, deducted: entry.hours })
    }
    const { source, actual: _actual, ...rule } = entry
    return { ...rule, title: rule.label || source.title, item: source, people: inside.length }
  })
  const sharedTime = [...taskTime, ...calendarTime].sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title))
  // Regional holidays by region (kept for the Resources summary).
  const holidays = regions.map((region) => ({ region, hours: sharedTime.filter((entry) => entry.kind === 'holiday' && entry.scope === region).reduce((sum, entry) => sum + entry.hours, 0), people: [...people.values()].filter(person => profileFor(person.name)?.region === region).length })).filter((entry) => entry.hours > 0)
  // CAP-38 / CAP-41: the figures come from the default calculation profile. Its built-in "v2 — Current" (CAP-75) is the CAP-38
  // formula: Utilization = utilized hours ÷ (Contractual hours − Absence hours); Contractual = working days employed ×
  // hours per day (funded); Absence = PTO + Sick Leave + Unplanned Leave + Public holidays + Other absence; Trainings,
  // other NPRA and common activities count as utilized hours. The NPRA allowance is a check only.
  const profile = defaultProfile(settings)
  const livePeople: PersonLoad[] = [...people.values()].map(person => {
    const npraOver = person.npraAllowance > 0 ? Math.max(0, person.npra - person.npraAllowance) : 0
    const figures = applyProfile(person, calcs.get(person.name) ?? emptyCalcInputs(), profile, settings, workingDays(month))
    const { streamMap, ...rest } = person
    return { ...rest, npraOver, ...figures, streams: [...streamMap.values()].sort((a, b) => b.work - a.work) }
  })
  // CAP-43: a month whose figures are locked shows the person figures as they were locked.
  const lock = activeFigureLock(settings, month)
  const personList: PersonLoad[] = (lock ? lock.people.map((person) => ({ ...person, streams: person.streams.map((stream) => ({ ...stream })) })) : livePeople)
    .sort((a, b) => (b.utilization ?? -1) - (a.utilization ?? -1) || a.name.localeCompare(b.name))
  const totalWork = [...streams.values()].reduce((sum, stream) => sum + stream.work, 0)
  const streamList: StreamSummary[] = [...streams.values()].map(({ names, featureKeys, ...stream }) => ({ ...stream, people: names.size, features: featureKeys.size, share: percent(stream.work, totalWork) })).sort((a, b) => b.work - a.work)
  // The team figure adds up the people (each person's available hours already at least 0).
  type SumKey = 'funded' | 'absence' | 'reserved' | 'npra' | 'npraDeducted' | 'npraOver' | 'work' | 'planned' | 'available' | 'utilized' | 'utilizedPlanned' | 'training' | 'npraOther' | 'reservedActual' | 'reservedPlanned'
  const sum = (key: SumKey) => personList.reduce((total, person) => total + person[key], 0)
  const totals = { funded: sum('funded'), absence: sum('absence'), reserved: sum('reserved'), npra: sum('npra'), npraDeducted: sum('npraDeducted'), npraOver: sum('npraOver'), work: lock ? sum('work') : totalWork, planned: sum('planned') }
  const available = sum('available'), utilized = sum('utilized'), utilizedPlanned = sum('utilizedPlanned')
  // CAP-55: a typed formula runs on the people's figures added up; a locked month keeps the hours ÷ capacity total.
  const team = groupUtilization(personList, lock ? undefined : profile)
  const absenceByKind = personList.reduce((kinds, person) => { for (const kind of absenceKinds) kinds[kind] += person.absenceByKind[kind]; return kinds }, emptyKinds())
  return {
    month, settings, workingDays: workingDays(month), fundedPerPerson: funded, profile: lock ? { name: lock.profileName, formula: lock.formula, definition: profile } : { name: profile.name, formula: profileFormula(profile, settings), definition: profile }, locked: lock ? { lockedOn: lock.lockedOn, lockedBy: lock.lockedBy, profileName: lock.profileName } : undefined, outsideEmployment: [...outside.values()], removed: [...removedPeople.values()], notCounted: [...notCounted.values()], prorated: personList.filter((person) => person.employedDays < workingDays(month)).map((person) => ({ name: person.name, days: person.employedDays, funded: person.funded })), monthlyTasks, people: personList, streams: streamList, holidays, sharedTime,
    totals: { ...totals, available, utilized, utilizedPlanned, training: sum('training'), npraOther: sum('npraOther'), reservedActual: sum('reservedActual'), reservedPlanned: sum('reservedPlanned'), absenceByKind, utilization: personList.some(person => person.utilization != null) ? team.actual : null, plannedUtilization: personList.some(person => person.plannedUtilization != null) ? team.planned : null },
    counts: { npraOver: personList.filter(person => person.npraOver > 0).length, overloaded: personList.filter(person => person.status === 'Overloaded').length, balanced: personList.filter(person => person.status === 'Balanced').length, hasCapacity: personList.filter(person => person.status === 'Has capacity').length, noBookings: personList.filter(person => person.status === 'No bookings').length },
  }
}
export type CapacityModel = ReturnType<typeof capacityModel>

// Funded, available and actual hours per month for the trend chart; months without any Time Writing Task are gaps.
export interface MonthlyHours { month: string; funded: number | null; available: number | null; actual: number | null; planned: number | null; utilization: number | null; plannedUtilization: number | null; absence: number; people: number; workingDays: number; streams: { key: string; title: string; work: number; planned: number }[]; byPerson: { name: string; utilization: number | null; work: number; available: number; status: LoadStatus }[] }
export function monthlyHours(source: AzureWorkItem[], endMonth: string, span = 12, settings: CapacitySettings = defaultCapacitySettings): MonthlyHours[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(endMonth)) throw new Error('Choose a valid month.')
  return Array.from({ length: span }, (_, index) => {
    const date = new Date(`${endMonth}-01T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() - (span - 1 - index))
    const month = date.toISOString().slice(0, 7)
    const model = capacityModel(source, month, settings)
    const booked = model.people.some((person) => person.utilization != null)
    return {
      month, funded: model.people.length ? model.totals.funded : null, available: model.people.length ? model.totals.available : null, actual: booked ? model.totals.utilized : null, planned: booked ? model.totals.utilizedPlanned : null,
      utilization: booked ? model.totals.utilization : null, plannedUtilization: booked ? model.totals.plannedUtilization : null,
      absence: model.totals.absence, people: model.people.length, workingDays: model.workingDays,
      streams: model.streams.map((stream) => ({ key: stream.key, title: stream.title, work: stream.work, planned: stream.planned })),
      byPerson: model.people.map((person) => ({ name: person.name, utilization: person.utilization, work: person.utilized, available: person.available, status: person.status })),
    }
  })
}

// Problem analysis over a window of months: hours of overrun (Completed Work above a positive Original Estimate)
// and ad-hoc hours (Tasks tagged "ad-hoc"), each grouped by Feature and by Epic, for Pareto charts. Absence is excluded.
export interface ProblemItem { key: string; title: string; work: number; colorKey: string; group: string; tasks: number }
export interface ProblemSet { feature: ProblemItem[]; epic: ProblemItem[]; total: number; tasks: number }
export function problemBreakdown(source: AzureWorkItem[], months: string[], settings: CapacitySettings = defaultCapacitySettings) {
  const monthSet = new Set(months)
  const items = [...new Map(source.filter((item) => item.state.trim().toLowerCase() !== 'removed').map((item) => [item.key, item])).values()]
  const index = itemIndex(items)
  const tasks = items.filter((item) => isMonthTask(item) && monthSet.has(timeWritingMonth(item.title) ?? ''))
  const chainOf = (item: AzureWorkItem) => parentsOf(item, index)
  type Bucket = { feature: Map<string, ProblemItem>; epic: Map<string, ProblemItem>; total: number; tasks: number }
  const bucket = (): Bucket => ({ feature: new Map(), epic: new Map(), total: 0, tasks: 0 })
  const overrun = bucket(), adhoc = bucket()
  let booked = 0
  const add = (target: Bucket, epic: AzureWorkItem | undefined, feature: AzureWorkItem | undefined, amount: number) => {
    target.total += amount; target.tasks += 1
    const epicKey = epic?.key ?? 'unmapped', epicTitle = epic?.title ?? 'No Epic path'
    const groups: Array<[Map<string, ProblemItem>, string, string]> = [[target.feature, feature?.key ?? `${epicKey}/no-feature`, feature?.title ?? `${epicTitle} (no Feature)`], [target.epic, epicKey, epicTitle]]
    for (const [map, key, title] of groups) { const entry = map.get(key) ?? { key, title, work: 0, colorKey: epicKey, group: epicTitle, tasks: 0 }; entry.work += amount; entry.tasks += 1; map.set(key, entry) }
  }
  for (const task of tasks) {
    const chain = chainOf(task), epic = chain.find((item) => item.workItemType === 'Epic'), feature = chain.find((item) => item.workItemType === 'Feature')
    if (epic?.id === settings.absenceEpicId || isNpraTask(task, chain, rulesOf(settings))) continue
    const work = hours(task.completedWork)
    booked += work
    if (typeof task.originalEstimate === 'number' && task.originalEstimate > 0 && work > task.originalEstimate) add(overrun, epic, feature, work - task.originalEstimate)
    if (work > 0 && (task.tags ?? '').split(';').some((tag) => tag.trim().toLowerCase() === 'ad-hoc')) add(adhoc, epic, feature, work)
  }
  const sorted = (map: Map<string, ProblemItem>) => [...map.values()].sort((a, b) => b.work - a.work || a.title.localeCompare(b.title))
  const finish = (target: Bucket): ProblemSet => ({ feature: sorted(target.feature), epic: sorted(target.epic), total: target.total, tasks: target.tasks })
  return { overrun: finish(overrun), adhoc: { ...finish(adhoc), share: booked > 0 ? percent(adhoc.total, booked) : null }, booked }
}

// Resource list derived from Azure: everyone who appears as Assigned To on a Time Writing Task (absence included),
// with the months they booked in, booked and absence hours, their main streams and their load in the selected month.
export interface AzureResource { name: string; firstMonth: string; lastMonth: string; months: number; tasks: number; work: number; absence: number; streams: string[]; status: LoadStatus; utilization: number | null }
export function azureResources(source: AzureWorkItem[], month: string, settings: CapacitySettings = defaultCapacitySettings): AzureResource[] {
  const months = [...new Set(source.filter((item) => item.workItemType === 'Task').map((item) => timeWritingMonth(item.title)).filter((value): value is string => !!value))].sort()
  const people = new Map<string, Omit<AzureResource, 'streams'> & { streamHours: Map<string, number> }>()
  for (const key of months) {
    for (const person of capacityModel(source, key, settings).people) {
      if (person.name === 'Unassigned') continue
      const entry = people.get(person.name) ?? { name: person.name, firstMonth: key, lastMonth: key, months: 0, tasks: 0, work: 0, absence: 0, status: 'No bookings' as LoadStatus, utilization: null, streamHours: new Map<string, number>() }
      entry.lastMonth = key; entry.months += 1; entry.tasks += person.tasks + person.npraTasks; entry.work += person.utilized; entry.absence += person.absence
      for (const stream of person.streams) entry.streamHours.set(stream.title, (entry.streamHours.get(stream.title) ?? 0) + stream.work)
      if (key === month) { entry.status = person.status; entry.utilization = person.utilization }
      people.set(person.name, entry)
    }
  }
  return [...people.values()].map(({ streamHours, ...person }) => ({ ...person, streams: [...streamHours].filter(([, work]) => work > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([title]) => title) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

// One person's slice of the backlog for the Individual Overview: every Epic, Feature and Story stays (for hierarchy),
// but only Tasks assigned to that person, plus shared-time Tasks (holidays, common activities), which apply by scope.
// Scope of a shared-time Task (a holiday or common activity, see sharedTimeOf); undefined for any other item.
function holidayRegionOf(task: AzureWorkItem, index: ItemIndex, settings: CapacitySettings) {
  return sharedTimeOf(task, parentsOf(task, index), settings)?.scope
}

export function itemsForPerson(source: AzureWorkItem[], person: Me, settings: CapacitySettings = defaultCapacitySettings) {
  const index = itemIndex(source)
  return source.filter((item) => item.workItemType !== 'Task' || isMine(item, person) || holidayRegionOf(item, index, settings) != null)
}

// The team narrowed to a region and to roles (none chosen = all): the Tasks of people whose profile (Settings →
// Resources) matches, and the public holidays of the chosen region. People without a profile drop out while a filter
// is on.
export interface TeamFilter { region?: Region; roles: ResourceRole[] }
export const teamFiltered = (filter: TeamFilter) => Boolean(filter.region || filter.roles.length)
// Whether a person (by display name) is in the filtered team: their profile matches the region and roles.
export function inTeam(name: string, filter: TeamFilter, settings: CapacitySettings = defaultCapacitySettings) {
  if (!teamFiltered(filter)) return true
  const profile = profileOf(name, settings)
  return Boolean(profile) && (!filter.region || profile!.region === filter.region) && (!filter.roles.length || (profile!.role != null && filter.roles.includes(profile!.role)))
}
export function itemsForTeam(source: AzureWorkItem[], filter: TeamFilter, settings: CapacitySettings = defaultCapacitySettings) {
  if (!teamFiltered(filter)) return source
  const index = itemIndex(source)
  const matches = (name: string) => inTeam(name, filter, settings)
  return source.filter((item) => {
    if (item.workItemType !== 'Task') return true
    const holiday = holidayRegionOf(item, index, settings)
    return holiday != null ? holiday === 'everyone' || !filter.region || holiday === filter.region : matches(item.assignedTo)
  })
}

// Admin → People & access → People (CAP-29…CAP-31): everyone whose region, role and dates can be set — the people with Time Writing
// (their figures), everyone else Assigned To fetched work, the people of the historical hours (leavers included), the
// Azure DevOps team members and people added by name (kept in their profile as listed), and anyone with a profile.
export type ResourceSource = 'time writing' | 'assigned' | 'history' | 'team' | 'added' | 'profile'
export interface ResourceRow extends AzureResource { sources: ResourceSource[] }
export function resourceRows(timeWriting: AzureResource[], assignees: string[], historyPeople: string[], profiles: Record<string, ResourceProfile>): ResourceRow[] {
  const rows = new Map<string, ResourceRow>(timeWriting.map((person) => [person.name, { ...person, sources: ['time writing'] }]))
  const add = (name: string, source: ResourceSource) => {
    const key = name.trim()
    if (!key || key === 'Unassigned') return
    const row = rows.get(key) ?? { name: key, firstMonth: '', lastMonth: '', months: 0, tasks: 0, work: 0, absence: 0, streams: [], status: 'No bookings' as LoadStatus, utilization: null, sources: [] }
    if (!row.sources.includes(source)) row.sources.push(source)
    rows.set(key, row)
  }
  for (const name of assignees) add(name, 'assigned')
  for (const name of historyPeople) add(name, 'history')
  for (const [name, profile] of Object.entries(profiles)) add(name, profile.listed === 'team' ? 'team' : profile.listed === 'added' ? 'added' : 'profile')
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name))
}

// CAP-56: why a person has no capacity in a month (shown instead of a bare 0h): removed, a role not counted, not
// employed on any working day, or no month Time Writing Task of theirs yet. undefined when they are counted.
export function capacityGap(model: Pick<CapacityModel, 'people' | 'removed' | 'notCounted' | 'outsideEmployment'>, names: string[]): string | undefined {
  const named = (entry: { name: string }) => names.includes(entry.name)
  if (model.people.some(named)) return undefined
  if (model.removed.some(named)) return 'Marked removed in Admin → People & access → People'
  const excluded = model.notCounted.find(named)
  if (excluded) return `Not counted for capacity: ${excluded.reason}`
  const outside = model.outsideEmployment.find(named)
  if (outside) return `Not employed on a working day of the month (Time tracking started ${outside.joinedOn ?? '—'}${outside.leftOn ? `, Left on ${outside.leftOn}` : ''})`
  return 'No month Time Writing Task of yours in this month yet'
}

