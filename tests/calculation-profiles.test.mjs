import test from 'node:test'
import assert from 'node:assert/strict'
import { capacityModel, defaultCapacitySettings, normalizeCapacitySettings, oldCalculation } from '../src/capacity.ts'
import { allProfiles, defaultProfile, lockedPeople, profileFormula, withViewedProfile } from '../src/calculationProfiles.ts'
// CAP-75: the built-in v2 (Current) by its id — the list is in version order (v1, v2, v3).
const v2Of = (list) => list.find((profile) => profile.id === 'current-v4')

const item = (id, extra = {}) => ({ key: `org/project/${id}`, id, title: 'Release - Time Writing', workItemType: 'User Story', state: 'Active', assignedTo: '', areaPath: '', iterationPath: '', tags: '', url: '', organization: 'org', project: 'project', syncedAt: '', ...extra })
// Ana: work 160 h (plan 120), PTO 16 + sick 8 without an estimate; Ben: work 50 h (plan 60). October 2026: 22 days × 8 h.
const backlog = [
  item(1, { workItemType: 'Epic', title: 'Stream A' }), item(2, { workItemType: 'Epic', title: 'Stream B' }), item(900, { workItemType: 'Epic', title: 'Absence' }),
  item(10, { workItemType: 'Feature', parentId: 1, title: 'Release 1' }), item(11, { workItemType: 'Feature', parentId: 2, title: 'Release 2' }),
  item(20, { parentId: 10 }), item(21, { parentId: 11 }),
  item(30, { workItemType: 'Task', parentId: 20, title: 'October 2026 | Release 1', assignedTo: 'Ana', originalEstimate: 100, completedWork: 120 }),
  item(31, { workItemType: 'Task', parentId: 21, title: 'October 2026 | Release 2', assignedTo: 'Ana', originalEstimate: 20, completedWork: 40 }),
  item(32, { workItemType: 'Task', parentId: 21, title: 'October 2026 | Release 2', assignedTo: 'Ben', originalEstimate: 60, completedWork: 50 }),
  item(40, { workItemType: 'Feature', parentId: 900, title: 'Ana - PTO', assignedTo: 'Ana' }), item(41, { parentId: 40, title: 'Ana - Time Writing' }),
  item(42, { workItemType: 'Task', parentId: 41, title: 'October 2026 | Ana - PTO', assignedTo: 'Ana', completedWork: 16 }),
  item(43, { workItemType: 'Task', parentId: 41, title: 'October 2026 | Ana - Sick leave', assignedTo: 'Ana', completedWork: 8 }),
]
const withNpra = [...backlog,
  item(12, { workItemType: 'Feature', parentId: 2, title: 'Trainings', tags: 'NPRA Hours; Training' }), item(22, { parentId: 12 }),
  item(60, { workItemType: 'Task', parentId: 20, title: 'October 2026 | Stand-ups', assignedTo: 'Ana', tags: 'npra', originalEstimate: 10, completedWork: 12 }),
  item(61, { workItemType: 'Task', parentId: 22, title: 'October 2026 | White belt', assignedTo: 'Ben', originalEstimate: 20, completedWork: 30 }),
]
// CAP-77: these figures are v2's (Current); v2 is chosen explicitly now that v3 is the built-in default.
const settings = { ...defaultCapacitySettings, npraHoursPerMonth: 0, absenceEpicId: 900, defaultProfileId: 'current-v4', defaultChosenWithV3: true }
const unchosen = { ...defaultCapacitySettings, npraHoursPerMonth: 0, absenceEpicId: 900 }
const person = (model, name) => model.people.find((entry) => entry.name === name)
const figures = (entry) => [entry.available, entry.utilized, entry.utilizedPlanned, entry.utilization, entry.plannedUtilization, entry.status]
const finance = { id: 'finance', name: 'Finance view', treatment: { work: 'count', absence: 'ignore', training: 'deduct', npraOther: 'count', common: 'ignore' }, plannedSource: { work: 'completed' }, capacityBase: 'fixed', fixedHours: 160, minusStandardHours: true, statusFrom: 'planned' }

test('CAP-41/42: the default profile is v3 (CAP-77) until another one is chosen; v2 when chosen', () => {
  assert.equal(capacityModel(backlog, '2026-10', unchosen).profile.name, 'v3 — Current with standard deductions', 'CAP-77: v3 is the default')
  const model = capacityModel(backlog, '2026-10', settings)
  assert.deepEqual(allProfiles(settings).map((profile) => [profile.id, profile.name, profile.builtIn]), [['old-calculation', 'v1 — Old Calculation', true], ['current-v4', 'v2 — Current', true], ['current-v3-deductions', 'v3 — Current with standard deductions', true]], 'CAP-75: in version order')
  assert.equal(model.profile.name, 'v2 — Current', 'v2 when chosen')
  assert.deepEqual(figures(person(model, 'Ana')), [152, 160, 120, 105.26, 78.95, 'Overloaded'])
  assert.match(model.profile.formula, /Actual utilization = Total actual ÷ Available hours; Planned utilization = Total planned ÷ Available hours\. Total actual = Project work \+ Training \+ Other NPRA \+ Common activities \(Completed Work\).*Available hours = Funded Hours \(working days employed × Funded hours per day, 8h\) − Absence hours/)
})

test('CAP-41: the built-in "Old Calculation" profile gives the Old Calculation figures; status from the plan', () => {
  const chosen = normalizeCapacitySettings({ ...settings, defaultProfileId: 'old-calculation' })
  assert.equal(chosen.defaultProfileId, 'old-calculation')
  const model = capacityModel(backlog, '2026-10', chosen)
  const old = oldCalculation(capacityModel(backlog, '2026-10', settings)).rows
  for (const row of old) {
    const entry = person(model, row.name)
    assert.deepEqual([entry.available, entry.utilizedPlanned, entry.utilized, entry.plannedUtilization, entry.utilization, entry.status], [row.netCapacity, row.planned, row.actual, row.plannedUtilization, row.actualUtilization, row.status], row.name)
  }
  // Ana: 176 − 32 Standard Hours = 144; plan 120 + 24 absence (no estimate: Completed Work); recorded 160 + 24.
  assert.deepEqual(figures(person(model, 'Ana')), [144, 184, 144, 127.78, 100, 'Balanced'] /* exactly at 100%: not overloaded (strictly above) */)
})

test('CAP-41: a custom profile — fixed base, Standard Hours, a deducted, counted and ignored bucket, plan source, status from the plan', () => {
  const custom = normalizeCapacitySettings({ ...settings, calculationProfiles: [finance], defaultProfileId: 'finance' })
  const model = capacityModel(withNpra, '2026-10', custom)
  // Ana: 160 − 32 = 128 (absence ignored); recorded 160 work + 12 other NPRA; plan 160 (work: Completed Work) + 10.
  assert.deepEqual(figures(person(model, 'Ana')), [128, 172, 170, 134.38, 132.81, 'Overloaded'])
  // Ben: 160 − 32 − 30 h training deducted = 98; recorded 50 work; plan 50 (Completed Work).
  assert.deepEqual(figures(person(model, 'Ben')), [98, 50, 50, 51.02, 51.02, 'Has capacity'])
  assert.deepEqual([model.totals.available, model.totals.utilized], [226, 222])
  assert.equal(model.profile.name, 'Finance view')
  assert.equal(profileFormula(defaultProfile(custom), custom), 'Profile “Finance view”: Actual utilization = Total actual ÷ Available hours; Planned utilization = Total planned ÷ Available hours. Total actual = Project work + Other NPRA (Completed Work); Total planned = the same from Original Estimate (Project work: Completed Work). Available hours = Funded Hours (160h a month, pro rata to the days employed) − Standard Hours (32h) − Training hours (never below 0 per person). Ignored: Absence, Common activities. Status from the planned utilization.')
  // The fixed hours are pro rata to the days employed: Ben joins on 16 October (11 of 22 working days): 80 − 32 − 30.
  const joined = capacityModel(withNpra, '2026-10', { ...custom, profiles: { Ben: { joinedOn: '2026-10-16' } } })
  assert.equal(person(joined, 'Ben').available, 18)
})

test('CAP-41: a shared-time group left out of a profile leaves every bucket', () => {
  const holiday = [item(70, { workItemType: 'Feature', parentId: 900, title: 'Holidays' }), item(71, { parentId: 70, title: 'Holidays - Time Writing' }), item(72, { workItemType: 'Task', parentId: 71, title: 'October 2026 | Diwali', originalEstimate: 8, completedWork: 8 })]
  const base = { ...settings, sharedTime: [{ id: 70, kind: 'holiday', scope: 'India' }] }
  const v4copy = { ...v2Of(allProfiles(settings)), id: 'no-india', name: 'Without India holidays', builtIn: undefined, excludedGroups: ['India'] }
  const run = (extra) => person(capacityModel([...backlog, ...holiday], '2026-10', { ...normalizeCapacitySettings({ ...base, ...extra }), profiles: { Ana: { region: 'India' } } }), 'Ana').available
  assert.equal(run({}), 144, 'v4: 176 − 24 absence − 8 India holiday')
  assert.equal(run({ calculationProfiles: [v4copy], defaultProfileId: 'no-india' }), 152)
})

test('CAP-41: profiles read from Git are checked; unknown defaults fall back to "Current (v4)"', () => {
  const read = normalizeCapacitySettings({ calculationProfiles: [
    { ...finance, id: 'current-v4' }, { ...finance, id: 'Bad Id' }, { id: 'none', treatment: { absence: 'deduct' } }, { ...finance, id: 'zero', fixedHours: 0 },
    { id: 'ok', name: '  Mine  ', treatment: { work: 'count', absence: 'bogus' }, plannedSource: { work: 'nope' }, excludedGroups: ['US', 'Mars'], statusFrom: 'x', minusStandardHours: 'yes' }, { ...finance, id: 'ok' },
  ], defaultProfileId: 'ok' })
  assert.deepEqual(read.calculationProfiles.map((profile) => profile.id), ['current-v4', 'ok'], 'CAP-53: a profile with a built-in id is kept as the edited built-in')
  assert.deepEqual(read.calculationProfiles.slice(1), [{ id: 'ok', name: 'Mine', treatment: { work: 'count', absence: 'ignore', training: 'ignore', npraOther: 'ignore', common: 'ignore' }, plannedSource: { work: 'estimate', absence: 'estimate', training: 'estimate', npraOther: 'estimate', common: 'estimate' }, capacityBase: 'workingDays', minusStandardHours: false, excludedGroups: ['US'], statusFrom: 'actual' }])
  assert.equal(read.defaultProfileId, 'ok')
  assert.equal('defaultProfileId' in normalizeCapacitySettings({ defaultProfileId: 'missing' }), false)
  assert.equal('defaultProfileId' in normalizeCapacitySettings({ defaultProfileId: 'current-v3-deductions' }), false, 'the built-in default (v3, CAP-77) needs no entry')
  assert.equal(normalizeCapacitySettings({ defaultProfileId: 'current-v4', defaultChosenWithV3: true }).defaultProfileId, 'current-v4', 'v2 chosen (Make default) is kept')
  assert.equal('calculationProfiles' in normalizeCapacitySettings({}), false)
})

test('CAP-43: locked figures stay as locked when the data, the settings or the profile change; unlocking shows the live figures', () => {
  const before = capacityModel(backlog, '2026-10', settings)
  const lock = { lockedOn: '2026-11-09T10:00:00.000Z', lockedBy: 'Admin One', profileName: before.profile.name, formula: before.profile.formula, people: lockedPeople(before.people) }
  const locked = normalizeCapacitySettings(JSON.parse(JSON.stringify({ ...settings, figureLocks: { '2026-10': [lock] } })))
  const later = [...backlog, item(80, { workItemType: 'Task', parentId: 20, title: 'October 2026 | Release 1', assignedTo: 'Ana', originalEstimate: 50, completedWork: 100 })]
  const after = capacityModel(later, '2026-10', { ...locked, hoursPerDay: 7, defaultProfileId: 'old-calculation' })
  assert.deepEqual(after.people.map(figures), before.people.map(figures))
  assert.deepEqual([after.totals.available, after.totals.utilized, after.totals.utilization], [before.totals.available, before.totals.utilized, before.totals.utilization])
  assert.deepEqual(after.locked, { lockedOn: lock.lockedOn, lockedBy: 'Admin One', profileName: 'v2 — Current' })
  assert.equal(after.profile.name, 'v2 — Current', 'the profile it was locked with')
  assert.equal(capacityModel(later, '2026-09', locked).locked, undefined, 'other months stay live')
  const unlocked = normalizeCapacitySettings({ ...locked, figureLocks: { '2026-10': [{ ...lock, unlockedOn: '2026-11-10T09:00:00.000Z', unlockedBy: 'Admin One', unlockReason: 'Late PTO booked' }] } })
  assert.equal(unlocked.figureLocks['2026-10'][0].unlockReason, 'Late PTO booked', 'kept as history')
  const live = capacityModel(later, '2026-10', unlocked)
  assert.equal(live.locked, undefined)
  assert.equal(person(live, 'Ana').utilized, 260)
})

test('CAP-43: locked figures read from Git are checked', () => {
  const read = normalizeCapacitySettings({ figureLocks: {
    'bad': [{ lockedOn: 'x', people: [] }], '2026-09': 'nope', '2026-08': [{ people: [] }],
    '2026-10': [...Array.from({ length: 6 }, (_, at) => ({ lockedOn: `2026-11-0${at + 1}`, lockedBy: 'A', people: [] })), { lockedOn: '2026-11-09', lockedBy: 'B'.repeat(300), profileName: 'P', formula: 'f', people: [{ name: '' }, { name: 'Ana', funded: 'abc', utilization: 'x', status: 'Super', absenceByKind: { PTO: 8, Mars: 1 }, sharedByScope: { Mars: { planned: 1 }, US: { planned: 2, actual: 'y' } }, streams: [{ key: 'k', title: 't', work: 5, epic: { id: 1 } }, {}] }] }],
  } })
  assert.deepEqual(Object.keys(read.figureLocks), ['2026-10'])
  assert.equal(read.figureLocks['2026-10'].length, 5, 'the latest five per month')
  const last = read.figureLocks['2026-10'].at(-1)
  assert.equal(last.lockedBy.length, 200)
  assert.equal(last.people.length, 1)
  const [ana] = last.people
  assert.deepEqual([ana.name, ana.funded, ana.utilization, ana.status, ana.absenceByKind.PTO, 'Mars' in ana.absenceByKind], ['Ana', 0, null, 'No bookings', 8, false])
  assert.deepEqual(ana.sharedByScope, { US: { planned: 2, actual: 0 } })
  assert.deepEqual(ana.streams, [{ key: 'k', title: 't', work: 5, planned: 0, tasks: 0 }])
})

test('CAP-44: viewing a page with another profile changes only the settings that page computes with', () => {
  const shared = normalizeCapacitySettings({ ...settings, calculationProfiles: [finance] })
  const viewed = withViewedProfile(shared, 'old-calculation')
  assert.equal(defaultProfile(viewed).name, 'v1 — Old Calculation')
  assert.equal(defaultProfile(shared).name, 'v2 — Current', 'the shared settings are not changed')
  assert.deepEqual(figures(person(capacityModel(backlog, '2026-10', viewed), 'Ana')), [144, 184, 144, 127.78, 100, 'Balanced'] /* exactly at 100%: not overloaded (strictly above) */)
  assert.equal(withViewedProfile(shared, ''), shared, 'no choice: the default')
  assert.equal(withViewedProfile(shared, 'missing'), shared, 'an unknown profile: the default')
  assert.equal(defaultProfile(withViewedProfile(shared, 'finance')).name, 'Finance view')
  // A locked month keeps its locked figures whatever profile is viewed.
  const before = capacityModel(backlog, '2026-10', settings)
  const locked = normalizeCapacitySettings({ ...shared, figureLocks: { '2026-10': [{ lockedOn: '2026-11-09T10:00:00Z', lockedBy: 'A', profileName: 'Current (v4)', formula: 'f', people: lockedPeople(before.people) }] } })
  assert.deepEqual(capacityModel(backlog, '2026-10', withViewedProfile(locked, 'old-calculation')).people.map(figures), before.people.map(figures))
})

test('CAP-52: a profile chooses its Absence kinds and NPRA parts; the cards show its names and formulas', async () => {
  const { termHints, termsOf, normalizeProfileTerms, normalizeCalculationProfiles } = await import('../src/calculationProfiles.ts')
  const holidayPto = { ...v2Of(allProfiles(settings)), id: 'holiday-pto', name: 'Holiday + PTO', builtIn: undefined, absenceKinds: ['PTO', 'Public holiday'], npraIncludes: ['npra'] }
  const chosen = normalizeCapacitySettings({ ...settings, calculationProfiles: [holidayPto], defaultProfileId: 'holiday-pto', profileTerms: { 'holiday-pto': { funded: 'Contract hours', absence: 'Absence', npra: 'Bad<name>' } } })
  assert.deepEqual(chosen.calculationProfiles[0].absenceKinds, ['PTO', 'Public holiday'], 'kept in the built-in order')
  assert.deepEqual(chosen.profileTerms, { 'holiday-pto': { funded: 'Contract hours' } }, 'a built-in name and an unsafe one are not stored')
  const ana = person(capacityModel(backlog, '2026-10', chosen), 'Ana')
  assert.equal(ana.absence, 16, 'PTO only: the 8h sick leave is not in the Absence figure')
  assert.equal(ana.available, 160, '176h funded − 16h PTO: sick leave is ignored, not deducted')
  assert.equal(person(capacityModel(backlog, '2026-10', settings), 'Ana').available, 152, 'the default profile still deducts all leave')
  const npra = capacityModel(withNpra, '2026-10', chosen)
  assert.equal(person(npra, 'Ana').npra, 12, 'NPRA-tagged hours')
  assert.equal(person(npra, 'Ben').npra, 0, 'training left out of NPRA Hours')
  assert.equal(person(capacityModel(withNpra, '2026-10', settings), 'Ben').npra, 30, 'the default profile includes training')
  assert.deepEqual(termHints(chosen.calculationProfiles[0], chosen), { utilization: '[Total actual ÷ Available hours]', funded: '[Working days × Funded hrs per day (8h)]', absence: '[Holiday + PTO]', npra: '[Tagged NPRA hours]' })
  assert.deepEqual(termHints(v2Of(allProfiles(settings)), settings).absence, '[Holiday + PTO + Sick + Unplanned + Other]')
  assert.equal(termsOf(chosen, 'holiday-pto').funded, 'Contract hours')
  assert.equal(termsOf(chosen, 'current-v4').funded, 'Funded Hours', 'other profiles keep the built-in names')
  assert.match(capacityModel(backlog, '2026-10', chosen).profile.formula, /Available hours = Contract hours \(working days.*Absence = Public holiday \+ PTO \(other leave ignored\)\. NPRA Hours = NPRA-tagged hours\./)
  assert.equal(normalizeProfileTerms({ 'Bad Id': { funded: 'X' } }), undefined)
  assert.equal(normalizeCalculationProfiles([{ ...holidayPto, absenceKinds: ['PTO', 'Sick Leave', 'Unplanned Leave', 'Public holiday', 'Other absence'] }])[0].absenceKinds, undefined, 'all kinds: nothing stored')
})

test('CAP-53: a built-in profile can be edited; it keeps its id and place, is marked changed, and reset brings the built-in back', () => {
  const builtIn = v2Of(allProfiles(settings))
  const edited = normalizeCapacitySettings({ ...settings, calculationProfiles: [{ ...builtIn, builtIn: true, name: 'Current (v4)', absenceKinds: ['PTO', 'Public holiday'] }] })
  const profiles = allProfiles(edited)
  assert.deepEqual(profiles.map((profile) => [profile.id, profile.builtIn, profile.edited ?? false]), [['old-calculation', true, false], ['current-v4', true, true], ['current-v3-deductions', true, false]], 'no extra profile: the built-in is replaced in place')
  assert.equal(defaultProfile(edited).id, 'current-v4')
  assert.equal(person(capacityModel(backlog, '2026-10', edited), 'Ana').available, 160, 'the edited default profile drives the figures (sick leave ignored)')
  const reset = normalizeCapacitySettings({ ...edited, calculationProfiles: [] })
  assert.equal(v2Of(allProfiles(reset)).edited, undefined)
  assert.equal(person(capacityModel(backlog, '2026-10', reset), 'Ana').available, 152, 'reset: the built-in figures again')
  assert.equal(normalizeCapacitySettings({ ...settings, calculationProfiles: [{ ...builtIn }, { ...builtIn, name: 'Twice' }] }).calculationProfiles.length, 1, 'one stored version per built-in')
})

test('CAP-54: the utilization formula as Top ÷ Bottom follows the profile and its names', async () => {
  const { formulaSentence, formulaParts } = await import('../src/calculationProfiles.ts')
  const [old, current] = allProfiles(settings)
  assert.equal(formulaSentence(current, settings), 'Utilization = (Project work + Training + Other NPRA + Common activities) ÷ (Funded Hours − Absence) × 100')
  assert.equal(formulaSentence(old, settings), 'Utilization = (Project work + Absence + Training + Other NPRA + Common activities) ÷ (Funded Hours − Standard Hours) × 100')
  assert.equal(formulaSentence(finance, settings), 'Utilization = (Project work + Other NPRA) ÷ (Funded Hours − Training − Standard Hours) × 100', 'ignored figures are in neither part')
  const named = normalizeCapacitySettings({ ...settings, profileTerms: { 'current-v4': { funded: 'Contract hours', utilization: 'Load' } } })
  assert.deepEqual(formulaParts(current, named).base, 'Contract hours')
  assert.match(formulaSentence(current, named), /^Load = .* ÷ \(Contract hours − Absence\) × 100$/, 'in the profile\'s own names')
})

test('CAP-55: a profile with a typed formula — the v4 formula typed gives the v4 figures; another formula drives person and team', async () => {
  const { groupUtilization } = await import('../src/calculationProfiles.ts')
  const ticks = capacityModel(backlog, '2026-10', settings)
  const v4 = v2Of(allProfiles(settings))
  const typed = normalizeCapacitySettings({ ...settings, calculationProfiles: [{ ...v4, formula: '=([Project work] + [Training] + [Other NPRA] + [Common activities]) / ([Funded Hours] - [Absence]) * 100' }] })
  assert.ok(v2Of(allProfiles(typed)).formula, 'kept as the edited built-in')
  const model = capacityModel(backlog, '2026-10', typed)
  for (const name of ['Ana', 'Ben']) assert.deepEqual(figures(person(model, name)), figures(person(ticks, name)), `${name}: same figures as the ticks`)
  assert.equal(model.totals.utilization, ticks.totals.utilization, 'same team total')
  assert.match(profileFormula(v2Of(allProfiles(typed)), typed), /Utilization =\(\[Project work\].*typed formula/)
  const workOnly = normalizeCapacitySettings({ ...settings, calculationProfiles: [{ ...v4, formula: '=[Project work] / [Funded Hours] * 100' }] })
  const other = capacityModel(backlog, '2026-10', workOnly)
  assert.equal(person(other, 'Ana').utilization, Math.round(160 / 176 * 10000) / 100, 'Ana: 160 h ÷ 22 days × 8 h')
  assert.equal(person(other, 'Ana').plannedUtilization, Math.round(120 / 176 * 10000) / 100, 'planned: Original Estimate')
  const people = other.people.filter((entry) => entry.formulaFigures)
  assert.equal(groupUtilization(people, v2Of(allProfiles(workOnly))).actual, Math.round((160 + 50) / (176 * people.length) * 10000) / 100, 'the team: the formula on the figures added up')
  assert.equal(normalizeCapacitySettings({ ...settings, calculationProfiles: [{ ...v4, id: 'x', formula: '=[Nope] / 2' }] }).calculationProfiles?.[0]?.formula, undefined, 'a formula that does not read is dropped')
})
