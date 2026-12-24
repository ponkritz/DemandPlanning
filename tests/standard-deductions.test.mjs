import test from 'node:test'
import assert from 'node:assert/strict'
import { capacityModel, defaultCapacitySettings, normalizeCapacitySettings } from '../src/capacity.ts'
import { allProfiles, defaultProfile, deductionsProfileId, formulaSentence, normalizeCalculationProfiles, standardDeductionsFor } from '../src/calculationProfiles.ts'
import { capacityParts, capacityText, personMonths, totals } from '../src/dashboard.ts'
import { evaluateFormula } from '../src/formula.ts'
import { teamCapacity } from '../src/teamCapacity.ts'

// CAP-74, CAP-75: the standard deductions per person per month (Travel, Breaks, Meetings; CAP-67) are taken off by the
// built-in calculation profile v3, pro-rated by the working days employed; v3 is the default (CAP-77), v2 (Current) takes
// none off. November 2026 has 21 working days (168 h at 8 h a day). Synthetic data only.
const item = (id, extra = {}) => ({ key: `org/project/${id}`, id, title: 'Story', workItemType: 'User Story', state: 'Active', assignedTo: '', areaPath: '', iterationPath: '', tags: '', url: '', organization: 'org', project: 'proj', syncedAt: '', ...extra })
const items = [
  item(1, { workItemType: 'Epic', title: 'DP' }), item(10, { workItemType: 'Feature', parentId: 1, title: 'DP v4' }), item(11, { parentId: 10, title: 'DP v4 - Time Writing' }),
  item(12, { workItemType: 'Task', parentId: 11, title: 'November 2026 | DP v4', assignedTo: 'Asha', originalEstimate: 40 }),
  item(13, { workItemType: 'Task', parentId: 11, title: 'November 2026 | DP v4', assignedTo: 'Joe', originalEstimate: 20 }),
]
const deductions = { travel: 2, breaks: 6, meetings: 4 }
// Joe joins on Monday 16 Nov 2026: 11 of the 21 working days.
const unchosen = { ...defaultCapacitySettings, teamCapacityDeductions: deductions, profiles: { Joe: { joinedOn: '2026-11-16' } } }
const v2 = { ...unchosen, defaultProfileId: 'current-v4', defaultChosenWithV3: true }
const v3 = { ...unchosen, defaultProfileId: deductionsProfileId }
const personOf = (settings, name) => capacityModel(items, '2026-11', settings).people.find((person) => person.name === name)

test('CAP-75: the built-in calculation profiles are v1 Old Calculation, v2 Current and v3 with standard deductions (TC-CAP-45)', () => {
  assert.deepEqual(allProfiles(v2).map((profile) => profile.name), ['v1 — Old Calculation', 'v2 — Current', 'v3 — Current with standard deductions'])
  assert.equal(defaultProfile(v2).name, 'v2 — Current', 'a saved default of the former "Current (v4)" is v2')
  assert.equal(defaultProfile(v3).name, 'v3 — Current with standard deductions')
  assert.equal(defaultProfile(normalizeCapacitySettings({ defaultProfileId: deductionsProfileId })).id, deductionsProfileId, 'v3 as the default is kept when the settings are read back')
  assert.equal(normalizeCapacitySettings({ defaultProfileId: 'old-calculation' }).defaultProfileId, 'old-calculation')
  assert.equal(formulaSentence(defaultProfile(v3), v3), 'Utilization = (Project work + Training + Other NPRA + Common activities) ÷ (Funded Hours − Absence − Standard deductions) × 100')
  // A profile of one's own can take them off too; the choice is kept only when ticked.
  const own = { id: 'own', name: 'Own', treatment: { work: 'count', absence: 'deduct', training: 'count', npraOther: 'count', common: 'count' }, plannedSource: {}, capacityBase: 'workingDays', minusStandardHours: false, excludedGroups: [], statusFrom: 'actual' }
  assert.equal(normalizeCalculationProfiles([{ ...own, minusStandardDeductions: true }])[0].minusStandardDeductions, true)
  assert.equal('minusStandardDeductions' in normalizeCalculationProfiles([{ ...own, minusStandardDeductions: 'yes' }])[0], false)
})

test('CAP-74: v3 takes the standard deductions off every capacity figure, pro-rated by the working days employed; v2 does not (TC-CAP-44)', () => {
  assert.equal(standardDeductionsFor(v2, 21, 21), 12, 'the whole month: 2 + 6 + 4')
  assert.equal(standardDeductionsFor(v2, 11, 21), 6.29, '11 of 21 working days: 12 × 11 ÷ 21')
  assert.equal(standardDeductionsFor(v2, 0, 21), 0, 'employed on no working day')
  assert.equal(standardDeductionsFor(defaultCapacitySettings, 21, 21), 0, 'none set')
  const asha = personOf(v3, 'Asha'), joe = personOf(v3, 'Joe')
  assert.deepEqual([asha.funded, asha.standardDeductions, asha.available], [168, 12, 156])
  assert.deepEqual([joe.employedDays, joe.funded, joe.standardDeductions, joe.available], [11, 88, 6.29, 81.71])
  assert.deepEqual([personOf(v2, 'Asha').standardDeductions, personOf(v2, 'Asha').available], [0, 168], 'v2: unchanged')
  // Time Writing and My dashboard: the Capacity tile and its hint name them.
  const rows = personMonths(items, ['2026-11'], '2026-11-26', v3).filter((row) => row.person === 'Asha')
  assert.equal(totals(rows).capacity, 156)
  assert.equal(capacityText(capacityParts(rows)), '168h Funded Hours − 12h standard deductions')
  // Team Capacity follows the default profile.
  const team = (settings) => teamCapacity({ items, month: '2026-11', people: [], settings, filter: {} }).rows.find((row) => row.name === 'Joe')
  assert.deepEqual([team(v3).sharedHours, team(v3).capacityHours], [6.29, 81.71])
  assert.deepEqual([team(v2).sharedHours, team(v2).capacityHours], [0, 88])
  // A typed formula reads them as [Standard deductions] in any profile.
  assert.equal(evaluateFormula('[Funded Hours] - [Standard deductions]', { 'Funded Hours': 168, 'Standard deductions': 12 }).value, 156)
})

test('CAP-77: v3 (with standard deductions) is the default without a choice; v2 chosen is kept (TC-CAP-47)', () => {
  assert.equal(defaultProfile(unchosen).name, 'v3 — Current with standard deductions', 'no choice: v3')
  assert.equal(defaultProfile(defaultCapacitySettings).id, deductionsProfileId)
  assert.deepEqual([personOf(unchosen, 'Asha').standardDeductions, personOf(unchosen, 'Asha').available], [12, 156], 'the deductions come off without a choice')
  // Time Writing: 168 h contractual − 12 h standard deductions = 156 h (the reported 184 − 40 − 10 = 134 case).
  assert.equal(totals(personMonths(items, ['2026-11'], '2026-11-26', unchosen).filter((row) => row.person === 'Asha')).capacity, 156)
  assert.equal(teamCapacity({ items, month: '2026-11', people: [], settings: unchosen, filter: {} }).rows.find((row) => row.name === 'Joe').sharedHours, 6.29, 'Team Capacity too')
  assert.equal('defaultProfileId' in normalizeCapacitySettings({ defaultProfileId: deductionsProfileId }), false, 'the built-in default needs no stored entry')
  assert.equal(normalizeCapacitySettings({ defaultProfileId: 'current-v4', defaultChosenWithV3: true }).defaultProfileId, 'current-v4', 'a team that chose v2 since v3 is the default keeps it')
})

test('CAP-78: a v2 default saved before v3 became the default reads as v3 once; a choice made since is kept (TC-CAP-48)', () => {
  const saved = normalizeCapacitySettings({ ...unchosen, defaultProfileId: 'current-v4' })
  assert.equal('defaultProfileId' in saved, false, 'the old v2 default is dropped')
  assert.equal(defaultProfile(saved).id, deductionsProfileId, 'so v3 is the default')
  assert.equal(totals(personMonths(items, ['2026-11'], '2026-11-26', saved).filter((row) => row.person === 'Asha')).capacity, 156, 'and Time Writing takes the deductions off')
  const chosen = normalizeCapacitySettings({ ...unchosen, defaultProfileId: 'current-v4', defaultChosenWithV3: true })
  assert.deepEqual([chosen.defaultProfileId, chosen.defaultChosenWithV3], ['current-v4', true], 'Make default since then: kept, with its mark')
  assert.equal(normalizeCapacitySettings(chosen).defaultProfileId, 'current-v4', 'and still kept when read back again')
  assert.equal(normalizeCapacitySettings({ defaultProfileId: 'old-calculation' }).defaultProfileId, 'old-calculation', 'v1 or a custom default is not touched')
  assert.equal('defaultChosenWithV3' in normalizeCapacitySettings({ defaultChosenWithV3: true }), false, 'no mark without a stored default')
})
