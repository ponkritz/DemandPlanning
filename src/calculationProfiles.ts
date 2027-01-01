import { absenceKinds, loadStatus, sharedTimeScopeLabel, sharedTimeScopes, standardHoursTotal, type AbsenceKind, type CapacitySettings, type LoadStatus, type PersonLoad, type SharedTimeScope, type StreamLoad } from './capacity.ts'
import { checkFormula, evaluateFormula, formulaFigures, maxFormulaLength, type FormulaFigure } from './formula.ts'

// CAP-41…43: calculation profiles. A profile says, for each bucket of hours, whether it counts as utilized, comes off
// the capacity or is ignored; which hours the plan uses; and how the capacity is built. The default profile drives every
// utilization figure in the app. Built-in profiles reproduce today's formula ("v2 — Current"), the Old Calculation ("v1") and v2 with standard deductions ("v3", CAP-74, CAP-75).

// CAP-74: the standard deductions per person per month
// (Admin → Capacity & time → Capacity: Travel, Breaks, Meetings; CAP-67), pro-rated by the working days employed in the
// month (a joiner on day 11 of 22 working days: half). A profile takes them off when it says so (minusStandardDeductions;
// the built-in "v3"). 0 when none is set or the person is employed on no working day.
export function standardDeductionsFor(settings: Pick<CapacitySettings, 'teamCapacityDeductions'>, employedDays: number, workingDays: number) {
  const set = settings.teamCapacityDeductions
  const monthly = set ? set.travel + set.breaks + set.meetings : 0
  if (!(monthly > 0) || !(employedDays > 0) || !(workingDays > 0)) return 0
  return Math.round(monthly * Math.min(1, employedDays / workingDays) * 100) / 100
}

export type BucketKey = 'work' | 'absence' | 'training' | 'npraOther' | 'common'
export const bucketKeys: BucketKey[] = ['work', 'absence', 'training', 'npraOther', 'common']
export const bucketLabel: Record<BucketKey, string> = { work: 'Project work', absence: 'Absence', training: 'Training', npraOther: 'Other NPRA', common: 'Common activities' }
// CAP-52: the names of the figures (cards, columns, formula), set per calculation profile — built-in profiles included —
// in Admin → Capacity & time → Calculation profiles; without names of its own a profile uses these.
export type TermKey = 'utilization' | 'funded' | 'absence' | 'npra' | 'available' | 'work'
export const termKeys: TermKey[] = ['utilization', 'funded', 'absence', 'npra', 'available', 'work']
export const defaultTerms: Record<TermKey, string> = { utilization: 'Utilization', funded: 'Funded Hours', absence: 'Absence', npra: 'NPRA Hours', available: 'Available hours', work: 'Project work' }
export const termMeaning: Record<TermKey, string> = { utilization: 'Total actual ÷ available hours', funded: 'Working days × funded hours per day', absence: 'Holiday + PTO (all leave)', npra: 'Tagged NPRA hours (training included)', available: 'Funded hours − absence', work: 'Booked project hours' }
const termText = /^[\p{L}\p{N}][\p{L}\p{N} ()&/+.%-]{0,39}$/u
export type ProfileTerms = Record<string, Partial<Record<TermKey, string>>>
// Read from the shared app data: profile ids checked, names 1–40 characters (letters, digits, spaces and ( ) & / + . % -),
// a name equal to the built-in one is not stored. Undefined when nothing is left.
export function normalizeProfileTerms(value: unknown): ProfileTerms | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const result: ProfileTerms = {}
  for (const [id, raw] of Object.entries(value as Record<string, unknown>).slice(0, 30)) {
    if (!/^[a-z0-9-]{1,60}$/.test(id) || !raw || typeof raw !== 'object') continue
    const terms = Object.fromEntries(termKeys.flatMap((key) => { const name = typeof (raw as Record<string, unknown>)[key] === 'string' ? ((raw as Record<string, string>)[key]).trim().replace(/\s+/g, ' ') : ''; return name && termText.test(name) && name !== defaultTerms[key] ? [[key, name]] : [] }))
    if (Object.keys(terms).length) result[id] = terms
  }
  return Object.keys(result).length ? result : undefined
}
export const termsOf = (settings: { profileTerms?: ProfileTerms }, profileId: string): Record<TermKey, string> => ({ ...defaultTerms, ...settings.profileTerms?.[profileId] })
// The one-line formula under each card, in the profile's own capacity base and names.
export function termHints(profile: CalculationProfile, settings: CapacitySettings): Record<'utilization' | 'funded' | 'absence' | 'npra', string> {
  const terms = termsOf(settings, profile.id)
  return {
    utilization: `[Total actual ÷ ${terms.available}]`,
    funded: profile.capacityBase === 'fixed' ? `[${profile.fixedHours ?? 0}h a month, pro rata to the days employed]` : `[Working days × Funded hrs per day (${settings.hoursPerDay}h)]`,
    absence: `[${kindOrder.filter((kind) => absenceKindsOf(profile).includes(kind)).map((kind) => kindShort[kind]).join(' + ') || 'nothing'}]`,
    npra: `[${npraPartsOf(profile).length === 2 ? 'Tagged NPRA hours, training included' : npraPartsOf(profile)[0] === 'npra' ? 'Tagged NPRA hours' : npraPartsOf(profile)[0] === 'training' ? 'Training hours' : 'nothing'}]`,
  }
}
export type Treatment = 'count' | 'deduct' | 'ignore'
export const treatments: Treatment[] = ['count', 'deduct', 'ignore']
export type PlannedSource = 'estimate' | 'estimateElseCompleted' | 'completed'
export const plannedSources: PlannedSource[] = ['estimate', 'estimateElseCompleted', 'completed']
export const plannedSourceLabel: Record<PlannedSource, string> = { estimate: 'Original Estimate', estimateElseCompleted: 'Original Estimate, else Completed Work', completed: 'Completed Work' }
export type CapacityBase = 'workingDays' | 'fixed'

export interface CalculationProfile {
  id: string; name: string; builtIn?: boolean
  // CAP-53: a built-in profile changed in Settings (its stored version replaces the built-in one until reset).
  edited?: boolean
  treatment: Record<BucketKey, Treatment>
  plannedSource: Record<BucketKey, PlannedSource>
  capacityBase: CapacityBase; fixedHours?: number; minusStandardHours: boolean
  // CAP-74: the standard deductions (pro-rated) come off the capacity — the built-in v3.
  minusStandardDeductions?: boolean
  excludedGroups: SharedTimeScope[]; statusFrom: 'actual' | 'planned'
  // CAP-52: the leave kinds in the profile's Absence (the others are ignored, not deducted) and what its NPRA Hours
  // include; undefined = all of them (the figures before v7.1.0).
  absenceKinds?: AbsenceKind[]; npraIncludes?: NpraPart[]
  // CAP-55: a typed formula (fx) that gives Utilization and Planned utilization instead of the ticks (CAP-54).
  formula?: string
}
export type NpraPart = 'npra' | 'training'
export const npraParts: NpraPart[] = ['npra', 'training']
export const npraPartLabel: Record<NpraPart, string> = { npra: 'NPRA-tagged hours', training: 'Training (tagged Training, or training under the absence Epic)' }
const kindShort: Record<AbsenceKind, string> = { 'Public holiday': 'Holiday', 'PTO': 'PTO', 'Sick Leave': 'Sick', 'Unplanned Leave': 'Unplanned', 'Other absence': 'Other' }
const kindOrder: AbsenceKind[] = ['Public holiday', 'PTO', 'Sick Leave', 'Unplanned Leave', 'Other absence']
export const absenceKindsOf = (profile: Pick<CalculationProfile, 'absenceKinds'>): AbsenceKind[] => profile.absenceKinds ?? [...absenceKinds]
export const npraPartsOf = (profile: Pick<CalculationProfile, 'npraIncludes'>): NpraPart[] => profile.npraIncludes ?? [...npraParts]

// The hours of one bucket for one person: the plan in each source, the recorded hours, the hours that come off the
// capacity when the bucket is deducted (CAP-60: leave and holidays by their actual if recorded, else planned —
// Completed Work, else Original Estimate; other buckets: Completed Work; shared activities: their plan) and the number
// of the person's own Tasks in it.
export interface BucketHours { estimate: number; completed: number; estimateElseCompleted: number; deducted: number; tasks: number }
export interface CalcInputs { own: Record<BucketKey, BucketHours>; shared: Partial<Record<SharedTimeScope, Partial<Record<BucketKey, BucketHours>>>>; absenceByKind: Partial<Record<AbsenceKind, BucketHours>> }
export const emptyBucket = (): BucketHours => ({ estimate: 0, completed: 0, estimateElseCompleted: 0, deducted: 0, tasks: 0 })
export const emptyCalcInputs = (): CalcInputs => ({ own: { work: emptyBucket(), absence: emptyBucket(), training: emptyBucket(), npraOther: emptyBucket(), common: emptyBucket() }, shared: {}, absenceByKind: {} })
export function addHours(target: BucketHours, add: Partial<BucketHours>) { for (const key of Object.keys(add) as (keyof BucketHours)[]) target[key] += add[key] ?? 0 }

// CAP-75: the built-in profiles by version — v1 Old Calculation, v2 Current (the default; its id is kept from when it was
// called "Current (v4)", so saved defaults and edits still find it), v3 Current with standard deductions.
export const currentProfileId = 'current-v4', oldProfileId = 'old-calculation', deductionsProfileId = 'current-v3-deductions'
const all = <T,>(value: T): Record<BucketKey, T> => ({ work: value, absence: value, training: value, npraOther: value, common: value })
export function builtInProfiles(settings: Pick<CapacitySettings, 'oldCalcExcludedScopes'>): CalculationProfile[] {
  return [
    // The Old Calculation tab's groups (CAP-37) apply to this profile too.
    { id: oldProfileId, name: 'v1 — Old Calculation', builtIn: true, treatment: all<Treatment>('count'), plannedSource: { ...all<PlannedSource>('estimate'), absence: 'estimateElseCompleted' }, capacityBase: 'workingDays', minusStandardHours: true, excludedGroups: [...(settings.oldCalcExcludedScopes ?? [])], statusFrom: 'planned' },
    { id: currentProfileId, name: 'v2 — Current', builtIn: true, treatment: { ...all<Treatment>('count'), absence: 'deduct' }, plannedSource: all<PlannedSource>('estimate'), capacityBase: 'workingDays', minusStandardHours: false, excludedGroups: [], statusFrom: 'actual' },
    { id: deductionsProfileId, name: 'v3 — Current with standard deductions', builtIn: true, treatment: { ...all<Treatment>('count'), absence: 'deduct' }, plannedSource: all<PlannedSource>('estimate'), capacityBase: 'workingDays', minusStandardHours: false, minusStandardDeductions: true, excludedGroups: [], statusFrom: 'actual' },
  ]
}
// CAP-53: a stored profile with a built-in id is the edited version of that built-in profile; it keeps the built-in's
// place and id (so the default and the Old Calculation tab still find it) and is marked edited.
const builtInIds = new Set([currentProfileId, oldProfileId, deductionsProfileId])
export const allProfiles = (settings: CapacitySettings): CalculationProfile[] => {
  const stored = settings.calculationProfiles ?? []
  return [...builtInProfiles(settings).map((profile) => { const edited = stored.find((entry) => entry.id === profile.id); return edited ? { ...edited, builtIn: true, edited: true } : profile }), ...stored.filter((entry) => !builtInIds.has(entry.id))]
}
export function defaultProfile(settings: CapacitySettings): CalculationProfile {
  const profiles = allProfiles(settings)
  // CAP-77: without a choice, v3 (Current with standard deductions) is the default.
  return profiles.find((profile) => profile.id === settings.defaultProfileId) ?? profiles.find((profile) => profile.id === deductionsProfileId) ?? profiles[0]
}

// CAP-44: the settings a page computes with when an Admin views it with another profile: that profile as the
// default, else the shared settings unchanged. Nothing is saved.
export const withViewedProfile = (settings: CapacitySettings, id: string): CapacitySettings => id && allProfiles(settings).some((profile) => profile.id === id) ? { ...settings, defaultProfileId: id } : settings

// CAP-55: a typed formula is kept only when it reads (checked again on every read).
const formulaOf = (value: unknown) => { const formula = typeof value === 'string' ? value.trim().slice(0, maxFormulaLength + 1) : ''; return formula && checkFormula(formula).ok ? { formula } : {} }
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => allowed.includes(value as T) ? value as T : fallback
const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : ''
// The leave kinds and NPRA parts of a profile read from the shared app data: known values only, stored only when not
// every one is chosen.
function kindsAndParts(entry: Record<string, unknown>): Pick<CalculationProfile, 'absenceKinds' | 'npraIncludes'> {
  const kinds = Array.isArray(entry.absenceKinds) ? absenceKinds.filter((kind) => (entry.absenceKinds as unknown[]).includes(kind)) : [...absenceKinds]
  const parts = Array.isArray(entry.npraIncludes) ? npraParts.filter((part) => (entry.npraIncludes as unknown[]).includes(part)) : [...npraParts]
  return { ...(kinds.length < absenceKinds.length ? { absenceKinds: kinds } : {}), ...(parts.length < npraParts.length ? { npraIncludes: parts } : {}) }
}
// Custom profiles read from the shared app data: at most 20, ids unique and not a built-in's, every field checked; at
// least one bucket must count, else the profile is dropped.
export function normalizeCalculationProfiles(value: unknown): CalculationProfile[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  return value.slice(0, 20).flatMap((raw) => {
    const entry = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const id = text(entry.id, 60)
    if (!/^[a-z0-9-]{1,60}$/.test(id) || seen.has(id)) return []
    const treatmentIn = (entry.treatment && typeof entry.treatment === 'object' ? entry.treatment : {}) as Record<string, unknown>
    const sourceIn = (entry.plannedSource && typeof entry.plannedSource === 'object' ? entry.plannedSource : {}) as Record<string, unknown>
    const treatment = Object.fromEntries(bucketKeys.map((key) => [key, pick(treatmentIn[key], treatments, 'ignore')])) as Record<BucketKey, Treatment>
    if (!bucketKeys.some((key) => treatment[key] === 'count') && !('formula' in formulaOf(entry.formula))) return []
    const plannedSource = Object.fromEntries(bucketKeys.map((key) => [key, pick(sourceIn[key], plannedSources, 'estimate')])) as Record<BucketKey, PlannedSource>
    const capacityBase = pick(entry.capacityBase, ['workingDays', 'fixed'] as const, 'workingDays')
    const fixed = Number(entry.fixedHours)
    if (capacityBase === 'fixed' && !(Number.isFinite(fixed) && fixed > 0 && fixed <= 744)) return []
    const groups = Array.isArray(entry.excludedGroups) ? entry.excludedGroups : []
    seen.add(id)
    return [{ id, name: text(entry.name, 80) || 'Profile', treatment, plannedSource, capacityBase, ...(capacityBase === 'fixed' ? { fixedHours: fixed } : {}), minusStandardHours: entry.minusStandardHours === true, ...(entry.minusStandardDeductions === true ? { minusStandardDeductions: true } : {}), excludedGroups: sharedTimeScopes.filter((scope) => groups.includes(scope)), statusFrom: pick(entry.statusFrom, ['actual', 'planned'] as const, 'actual') , ...kindsAndParts(entry), ...formulaOf(entry.formula) }]
  })
}

const round = (value: number) => Math.round(value * 100) / 100
const percent = (numerator: number, denominator: number) => denominator > 0 ? Math.round(numerator / denominator * 10000) / 100 : null

// The figures of one person under a profile. Capacity = base (working days employed × hours per day, or the fixed
// hours pro rata to the days employed) − Standard Hours (when the profile says so) − the deducted buckets, never below
// 0. Utilized = the counted buckets' recorded hours (Completed Work); planned = their plan in the profile's source.
// A group left out (All, All-<Region>) leaves every bucket. Utilization is blank when nothing counted is booked.
export function applyProfile(person: Pick<PersonLoad, 'funded' | 'employedDays'> & Partial<Pick<PersonLoad, 'absenceByKind' | 'training' | 'npraOther'>>, calc: CalcInputs, profile: CalculationProfile, settings: CapacitySettings, workingDays: number) {
  // CAP-52: only the profile's leave kinds make up its absence; shared holidays are the Public holiday kind.
  const kinds = absenceKindsOf(profile), allKinds = kinds.length === absenceKinds.length
  const totalOf = (key: BucketKey): BucketHours => {
    let sum = { ...calc.own[key] }
    if (key === 'absence' && !allKinds) { sum = emptyBucket(); for (const kind of kinds) { const part = calc.absenceByKind[kind]; if (part) addHours(sum, part) } }
    for (const scope of sharedTimeScopes) { const part = calc.shared[scope]?.[key]; if (part && !profile.excludedGroups.includes(scope) && (key !== 'absence' || kinds.includes('Public holiday'))) addHours(sum, part) }
    return sum
  }
  const base = profile.capacityBase === 'fixed' && profile.fixedHours ? round(profile.fixedHours * (workingDays > 0 ? person.employedDays / workingDays : 0)) : person.funded
  let deducted = 0, utilized = 0, utilizedPlanned = 0, booked = false
  const parts = {} as Record<BucketKey, BucketHours>
  for (const key of bucketKeys) {
    const hours = parts[key] = totalOf(key)
    if (profile.treatment[key] === 'deduct') deducted += hours.deducted
    if (profile.treatment[key] === 'count') {
      utilized += hours.completed; utilizedPlanned += hours[profile.plannedSource[key]]
      if (hours.tasks > 0 || hours.estimate > 0 || hours.completed > 0) booked = true
    }
  }
  // CAP-74: the standard deductions (pro-rated) come off the capacity when the profile says so (v3); a typed formula reads
  // them as [Standard deductions] in any profile.
  const prorated = standardDeductionsFor(settings, person.employedDays, workingDays)
  const standardDeductions = profile.minusStandardDeductions ? prorated : 0
  const available = Math.max(0, base - (profile.minusStandardHours ? standardHoursTotal(settings.standardHours) : 0) - deducted - standardDeductions)
  // CAP-55: with a typed formula, the figures go into it — recorded hours for Utilization, the planned source for
  // Planned utilization (Absence as deducted from capacity in both); blank when none of its hour figures is booked.
  const formulaFigures = profile.formula ? figuresOf(parts, profile, base, person.employedDays, settings, prorated) : undefined
  const typed = profile.formula && formulaFigures ? typedUtilization(profile.formula, formulaFigures) : null
  const utilization = typed ? typed.actual : booked ? percent(utilized, available) : null, plannedUtilization = typed ? typed.planned : booked ? percent(utilizedPlanned, available) : null
  const status: LoadStatus = loadStatus(profile.statusFrom === 'planned' ? plannedUtilization : utilization, settings)
  // The profile's Absence and NPRA Hours figures (CAP-52).
  const figures = { ...(person.absenceByKind ? { absence: round(kinds.reduce((sum, kind) => sum + (person.absenceByKind![kind] ?? 0), 0)) } : {}), ...(person.training != null && person.npraOther != null ? { npra: round((npraPartsOf(profile).includes('training') ? person.training : 0) + (npraPartsOf(profile).includes('npra') ? person.npraOther : 0)) } : {}) }
  return { ...figures, ...(formulaFigures ? { formulaFigures } : {}), standardDeductions, available, utilized, utilizedPlanned, utilization, plannedUtilization, status, npraDeducted: (profile.treatment.training === 'deduct' ? parts.training.deducted : 0) + (profile.treatment.npraOther === 'deduct' ? parts.npraOther.deducted : 0) }
}

// CAP-55: the figures a typed formula reads, recorded and planned, for one person (or summed for a group).
export type FigureValues = Record<FormulaFigure, number>
export interface FormulaFigureSet { actual: FigureValues; planned: FigureValues }
const hourFigures: [FormulaFigure, BucketKey][] = [['Project work', 'work'], ['Absence', 'absence'], ['Training', 'training'], ['Other NPRA', 'npraOther'], ['Common activities', 'common']]
function figuresOf(parts: Record<BucketKey, BucketHours>, profile: CalculationProfile, base: number, employedDays: number, settings: CapacitySettings, standardDeductions = 0): FormulaFigureSet & { booked: FormulaFigure[] } {
  const fixed = { 'Funded Hours': base, 'Standard Hours': standardHoursTotal(settings.standardHours), 'Standard deductions': standardDeductions, 'Working days': employedDays, 'Hours per day': settings.hoursPerDay }
  const actual = { ...fixed } as FigureValues, planned = { ...fixed } as FigureValues, booked: FormulaFigure[] = []
  for (const [figure, key] of hourFigures) {
    const hours = parts[key]
    actual[figure] = round(key === 'absence' ? hours.deducted : hours.completed)
    planned[figure] = round(key === 'absence' ? hours.deducted : hours[profile.plannedSource[key]])
    if (hours.tasks > 0 || hours.estimate > 0 || hours.completed > 0) booked.push(figure)
  }
  return { actual, planned, booked }
}
function typedUtilization(formula: string, figures: FormulaFigureSet & { booked?: FormulaFigure[] }) {
  try {
    const actual = evaluateFormula(formula, figures.actual), planned = evaluateFormula(formula, figures.planned)
    const hourUsed = actual.used.filter((figure) => hourFigures.some(([name]) => name === figure))
    if (figures.booked && hourUsed.length && !hourUsed.some((figure) => figures.booked!.includes(figure))) return { actual: null, planned: null }
    const two = (value: number | null) => value == null ? null : Math.round(value * 100) / 100
    return { actual: two(actual.value), planned: two(planned.value) }
  } catch { return { actual: null, planned: null } }
}
// A group's utilization (team, region, role): with a typed formula, the formula on the people's figures added up
// (as Excel would on the column totals); else their utilized hours ÷ their available hours.
export function groupUtilization(people: { utilized: number; utilizedPlanned: number; available: number; formulaFigures?: FormulaFigureSet }[], profile: Pick<CalculationProfile, 'formula'> | undefined, ratio: (part: number, whole: number) => number | null = percent) {
  if (profile?.formula && people.length && people.every((person) => person.formulaFigures)) {
    const sum = (side: 'actual' | 'planned') => Object.fromEntries(formulaFigures.map(([figure]) => [figure, people.reduce((total, person) => total + (person.formulaFigures![side][figure] ?? 0), 0)])) as FigureValues
    const total = { actual: sum('actual'), planned: sum('planned') }
    // Working days and hours per day are per person: the group keeps one person's value, not their sum.
    for (const side of ['actual', 'planned'] as const) { total[side]['Working days'] = people[0].formulaFigures![side]['Working days']; total[side]['Hours per day'] = people[0].formulaFigures![side]['Hours per day'] }
    return typedUtilization(profile.formula, total)
  }
  const utilized = people.reduce((total, person) => total + person.utilized, 0), planned = people.reduce((total, person) => total + person.utilizedPlanned, 0), available = people.reduce((total, person) => total + person.available, 0)
  return { actual: ratio(utilized, available), planned: ratio(planned, available) }
}

// CAP-54: the utilization formula as Top ÷ Bottom, in the profile's names: Top = the counted figures (Total actual),
// Bottom = Funded Hours − the deducted figures (and Standard Hours when the profile takes them off).
export function formulaParts(profile: CalculationProfile, settings: CapacitySettings) {
  const terms = termsOf(settings, profile.id)
  const name = (key: BucketKey) => key === 'work' ? terms.work : key === 'absence' ? terms.absence : bucketLabel[key]
  const top = bucketKeys.filter((key) => profile.treatment[key] === 'count').map(name)
  const bottom = [...bucketKeys.filter((key) => profile.treatment[key] === 'deduct').map(name), ...(profile.minusStandardHours ? ['Standard Hours'] : []), ...(profile.minusStandardDeductions ? ['Standard deductions'] : [])]
  return { utilization: terms.utilization, top, base: terms.funded, bottom }
}
export function formulaSentence(profile: CalculationProfile, settings: CapacitySettings) {
  if (profile.formula) return `${termsOf(settings, profile.id).utilization} ${profile.formula.trim().startsWith('=') ? '' : '= '}${profile.formula.trim()}`
  const { utilization, top, base, bottom } = formulaParts(profile, settings)
  return `${utilization} = (${top.join(' + ') || 'nothing'}) ÷ (${[base, ...bottom].join(' − ')}) × 100`
}

// The formula of a profile in words, shown with every figure it produces.
export function profileFormula(profile: CalculationProfile, settings: CapacitySettings) {
  const terms = termsOf(settings, profile.id)
  const name = (key: BucketKey) => key === 'work' ? terms.work : key === 'absence' ? terms.absence : bucketLabel[key]
  const labels = (treatment: Treatment) => bucketKeys.filter((key) => profile.treatment[key] === treatment).map(name)
  const base = profile.capacityBase === 'fixed' ? `${terms.funded} (${profile.fixedHours ?? 0}h a month, pro rata to the days employed)` : `${terms.funded} (working days employed × Funded hours per day, ${settings.hoursPerDay}h)`
  const available = [base, ...(profile.minusStandardHours ? [`Standard Hours (${standardHoursTotal(settings.standardHours)}h)`] : []), ...(profile.minusStandardDeductions ? [`Standard deductions (${standardDeductionsFor(settings, 1, 1)}h a month, pro rata to the days employed)`] : []), ...labels('deduct').map((label) => /hours$/i.test(label) ? label : `${label} hours`)].join(' − ')
  const sources = bucketKeys.filter((key) => profile.treatment[key] === 'count' && profile.plannedSource[key] !== 'estimate').map((key) => `${name(key)}: ${plannedSourceLabel[profile.plannedSource[key]]}`)
  const ignored = labels('ignore'), groups = profile.excludedGroups.map(sharedTimeScopeLabel)
  const kinds = absenceKindsOf(profile), parts = npraPartsOf(profile)
  const definitions = `${kinds.length < absenceKinds.length ? ` ${terms.absence} = ${kindOrder.filter((kind) => kinds.includes(kind)).join(' + ') || 'nothing'} (other leave ignored).` : ''}${parts.length < npraParts.length ? ` ${terms.npra} = ${parts.map((part) => part === 'npra' ? 'NPRA-tagged hours' : 'Training').join(' + ') || 'nothing'}.` : ''}`
  if (profile.formula) return `Profile “${profile.name}”: ${terms.utilization} ${profile.formula.trim().startsWith('=') ? '' : '= '}${profile.formula.trim()} — typed formula: recorded hours (Completed Work) for Actual, the planned source for Planned; Absence as deducted from capacity; blank when none of its hour figures is booked.${definitions}`
  return `Profile “${profile.name}”: Actual utilization = Total actual ÷ ${terms.available}; Planned utilization = Total planned ÷ ${terms.available}. Total actual = ${labels('count').join(' + ')} (Completed Work); Total planned = the same from Original Estimate${sources.length ? ` (${sources.join('; ')})` : ''}. ${terms.available} = ${available} (never below 0 per person).${ignored.length ? ` Ignored: ${ignored.join(', ')}.` : ''}${groups.length ? ` Groups left out: ${groups.join(', ')}.` : ''} Status from the ${profile.statusFrom === 'planned' ? 'planned' : 'actual'} utilization.${definitions}`
}

// CAP-43 Lock figures: the person figures of a month as presented, kept in the shared app data so that later changes
// (to the profile, the settings or the Azure DevOps data) leave them as they were. Unlocking keeps the entry as history.
export type LockedPerson = Omit<PersonLoad, 'streams'> & { streams: Omit<StreamLoad, 'epic'>[] }
export interface FigureLock { lockedOn: string; lockedBy: string; profileName: string; formula: string; people: LockedPerson[]; unlockedOn?: string; unlockedBy?: string; unlockReason?: string }
export const activeFigureLock = (settings: Pick<CapacitySettings, 'figureLocks'>, month: string) => { const last = settings.figureLocks?.[month]?.at(-1); return last && !last.unlockedOn ? last : undefined }
export function lockedPeople(people: PersonLoad[]): LockedPerson[] {
  return people.map(({ streams, ...person }) => ({ ...person, absenceByKind: { ...person.absenceByKind }, sharedByScope: JSON.parse(JSON.stringify(person.sharedByScope)), streams: streams.map(({ epic: _epic, ...stream }) => stream) }))
}

const numberKeys = ['employedDays', 'funded', 'absence', 'reserved', 'available', 'npra', 'npraPlanned', 'npraTasks', 'npraAllowance', 'npraOver', 'npraDeducted', 'training', 'trainingPlanned', 'npraOther', 'npraOtherPlanned', 'reservedPlanned', 'reservedActual', 'utilized', 'utilizedPlanned', 'work', 'planned', 'tasks', 'allPlanned', 'allActual'] as const
const statuses: LoadStatus[] = ['Overloaded', 'Balanced', 'Has capacity', 'No bookings']
const kinds: AbsenceKind[] = ['PTO', 'Sick Leave', 'Unplanned Leave', 'Public holiday', 'Other absence']
const num = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? n : 0 }
const nullableNum = (value: unknown) => value == null ? null : Number.isFinite(Number(value)) ? Number(value) : null
// CAP-55: the figures a typed formula read, as locked (both sides, each a number).
function normalizeFormulaFigures(raw: unknown): FormulaFigureSet | undefined {
  const sides = (raw && typeof raw === 'object' ? raw : {}) as Record<string, Record<string, unknown> | undefined>
  if (!sides.actual || !sides.planned || typeof sides.actual !== 'object' || typeof sides.planned !== 'object') return undefined
  const side = (from: Record<string, unknown>) => Object.fromEntries(formulaFigures.map(([figure]) => [figure, num(from[figure])])) as FigureValues
  return { actual: side(sides.actual), planned: side(sides.planned) }
}
// The months whose active lock holds a figure that is there but is not a number (read as 0): named in Admin (SET-81).
export function damagedLocks(value: unknown): { month: string; count: number }[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  return Object.entries(value as Record<string, unknown>).flatMap(([month, list]) => {
    const last = (Array.isArray(list) ? list.at(-1) : undefined) as { people?: unknown; unlockedOn?: unknown } | null | undefined
    if (!last || last.unlockedOn || !Array.isArray(last.people)) return []
    const count = last.people.reduce((sum: number, person: unknown) => sum + numberKeys.filter((key) => { const stored = (person as Record<string, unknown> | null)?.[key]; return stored !== undefined && (typeof stored !== 'number' || !Number.isFinite(stored)) }).length, 0)
    return count ? [{ month, count }] : []
  })
}
function normalizeLockedPerson(raw: unknown): LockedPerson | null {
  if (!raw || typeof raw !== 'object') return null
  const entry = raw as Record<string, unknown>
  const name = text(entry.name, 200), figures = normalizeFormulaFigures(entry.formulaFigures)
  if (!name) return null
  const kindsIn = (entry.absenceByKind && typeof entry.absenceByKind === 'object' ? entry.absenceByKind : {}) as Record<string, unknown>
  const scopesIn = (entry.sharedByScope && typeof entry.sharedByScope === 'object' ? entry.sharedByScope : {}) as Record<string, { planned?: unknown; actual?: unknown } | undefined>
  const streams = (Array.isArray(entry.streams) ? entry.streams : []).slice(0, 100).flatMap((stream: unknown) => { const s = (stream && typeof stream === 'object' ? stream : {}) as Record<string, unknown>; const key = text(s.key, 200); return key ? [{ key, title: text(s.title, 300), work: num(s.work), planned: num(s.planned), tasks: num(s.tasks), ...(s.adhocPlanned != null ? { adhocPlanned: num(s.adhocPlanned) } : {}), ...(s.adhocWork != null ? { adhocWork: num(s.adhocWork) } : {}) }] : [] })
  return {
    name, ...Object.fromEntries(numberKeys.map((key) => [key, num(entry[key])])) as Record<typeof numberKeys[number], number>,
    // CAP-74: absent in figures locked before standard deductions existed.
    ...(entry.standardDeductions != null ? { standardDeductions: num(entry.standardDeductions) } : {}), ...(figures ? { formulaFigures: figures } : {}),
    ...(entry.adhocPlanned != null ? { adhocPlanned: num(entry.adhocPlanned) } : {}), ...(entry.adhocWork != null ? { adhocWork: num(entry.adhocWork) } : {}), ...(typeof entry.imported === 'boolean' ? { imported: entry.imported } : {}),
    utilization: nullableNum(entry.utilization), plannedUtilization: nullableNum(entry.plannedUtilization), status: pick(entry.status, statuses, 'No bookings'),
    absenceByKind: Object.fromEntries(kinds.map((kind) => [kind, num(kindsIn[kind])])) as Record<AbsenceKind, number>,
    sharedByScope: Object.fromEntries(sharedTimeScopes.flatMap((scope) => scopesIn[scope] && typeof scopesIn[scope] === 'object' ? [[scope, { planned: num(scopesIn[scope]!.planned), actual: num(scopesIn[scope]!.actual) }]] : [])),
    streams,
  }
}
// Locks read from the shared app data: valid months only, at most 5 entries per month (the latest last), 500 people each.
export function normalizeFigureLocks(value: unknown): Record<string, FigureLock[]> {
  const result: Record<string, FigureLock[]> = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result
  for (const [month, list] of Object.entries(value as Record<string, unknown>)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Array.isArray(list)) continue
    const locks = list.slice(-5).flatMap((raw: unknown) => {
      const entry = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
      const lockedOn = text(entry.lockedOn, 40)
      if (!lockedOn || !Array.isArray(entry.people)) return []
      const unlockedOn = text(entry.unlockedOn, 40)
      return [{ lockedOn, lockedBy: text(entry.lockedBy, 200), profileName: text(entry.profileName, 80), formula: text(entry.formula, 2000), people: entry.people.slice(0, 500).map(normalizeLockedPerson).filter((person): person is LockedPerson => person != null), ...(unlockedOn ? { unlockedOn, unlockedBy: text(entry.unlockedBy, 200), unlockReason: text(entry.unlockReason, 500) } : {}) }]
    })
    if (locks.length) result[month] = locks
  }
  return result
}
