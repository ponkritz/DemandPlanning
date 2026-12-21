import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { teamCapacity, teamCapacityPeriod, wholeMonths, wholeMonthsText } from '../src/teamCapacity.ts'
import { releasePeriodOf } from '../src/releasePeriod.ts'
import { rangeSlices } from '../src/pulseRange.ts'

// CAP-91…CAP-93 Team Capacity over a PI or a Date range: the whole months of the period added up per person (a month only
// partly in a Date range is left out — whole months only), utilization and statuses from the sums. Synthetic data only.
const item = (id, workItemType, title, fields = {}) => ({
  id, key: `org/project/${id}`, workItemType, title, state: 'Active', tags: '', assignedTo: '',
  areaPath: '', iterationPath: '', organization: 'org', project: 'project', syncedAt: '', url: '', ...fields,
})
const task = (id, parentId, assignedTo, month, originalEstimate, completedWork, fields) => item(id, 'Task', `${month} | Time Writing`, { parentId, assignedTo, originalEstimate, completedWork, ...fields })
const items = [
  item(1, 'Epic', 'First stream'), item(2, 'Epic', 'Second stream'), item(90, 'Epic', 'Holidays and Training'),
  item(11, 'Feature', 'First release', { parentId: 1 }), item(12, 'Feature', 'Second release', { parentId: 2 }),
  item(21, 'User Story', 'First release - Time Writing', { parentId: 11 }), item(22, 'User Story', 'Second release - Time Writing', { parentId: 12 }),
  item(91, 'Feature', 'Ana - PTO', { parentId: 90 }), item(92, 'Feature', 'Public Holidays - India', { parentId: 90 }),
  task(31, 21, 'Ana', 'October 2026', 100, 80), task(32, 22, 'Ben', 'October 2026', 120, 60),
  task(33, 21, 'Ana', 'November 2026', 90, 30), task(34, 22, 'Ben', 'November 2026', 20, 10, { tags: 'Ad-hoc' }),
  task(35, 21, 'Ana', 'December 2026', 40, 0),
  task(93, 91, 'Ana', 'October 2026', 16, 16), task(94, 92, '', 'November 2026', 8),
]
const settings = {
  ...defaultCapacitySettings, absenceEpicId: 90, defaultJoinedOn: '2020-01-01',
  teamCapacityDeductions: { travel: 2, breaks: 3, meetings: 1 }, defaultProfileId: 'current-v3-deductions',
  profiles: { Ana: { region: 'India', role: 'QE' }, Ben: { region: 'Netherlands', role: 'QMS' }, Cora: { region: 'India', role: 'QE', joinedOn: '2026-11-16' } },
}
const input = { items, settings, people: ['Cora'], now: new Date('2027-03-01T00:00:00Z') }
const figures = ['employedDays', 'grossHours', 'holidayHours', 'ptoHours', 'sharedHours', 'capacityHours', 'plannedHours', 'actualHours', 'adhocPlannedHours', 'adhocActualHours', 'remainingHours']
const pick = (row) => Object.fromEntries(figures.map((key) => [key, row[key]]))
const close = (actual, expected, what) => { for (const key of Object.keys(expected)) assert.ok(Math.abs(actual[key] - expected[key]) < 1e-9, `${what} ${key}: ${actual[key]} ≠ ${expected[key]}`) }

test('CAP-92: a range of whole months is the sum of its months, per person, in the total and in the tiles', () => {
  const months = ['2026-10', '2026-11'].map((month) => teamCapacity({ ...input, month }))
  const period = teamCapacityPeriod(input, rangeSlices({ from: '2026-10-01', to: '2026-11-30' }))
  assert.deepEqual(period.rows.map((row) => row.name), ['Ana', 'Ben', 'Cora'])
  for (const row of period.rows) {
    const expected = Object.fromEntries(figures.map((key) => [key, months.reduce((sum, model) => sum + (model.rows.find((entry) => entry.name === row.name)?.[key] ?? 0), 0)]))
    close(pick(row), expected, row.name)
  }
  for (const key of ['grossHours', 'holidayHours', 'ptoHours', 'sharedHours', 'capacityHours', 'plannedHours', 'actualHours', 'remainingHours']) {
    assert.ok(Math.abs(period.totals[key] - months.reduce((sum, model) => sum + model.totals[key], 0)) < 1e-9, `total ${key}`)
  }
  assert.equal(period.workingDays, months[0].workingDays + months[1].workingDays)
  assert.equal(period.adhocTotals.adhocPlannedHours, 20)
  // Cora joined on 16 Nov: only November counts for her, from that day.
  const cora = period.rows.find((row) => row.name === 'Cora')
  assert.equal(cora.employedDays, teamCapacity({ ...input, month: '2026-11' }).rows.find((row) => row.name === 'Cora').employedDays)
  // Ana's tasks of both months are listed.
  assert.deepEqual(period.rows[0].tasks.map((entry) => entry.id).sort(), [31, 33, 93])
})

test('CAP-92: utilization and the statuses are worked out again from the sums, and the status filters apply after the sums', () => {
  const period = teamCapacityPeriod(input, rangeSlices({ from: '2026-10-01', to: '2026-11-30' }))
  const ben = period.rows.find((row) => row.name === 'Ben')
  // Ben: 140 h planned of (176 + 168 − deductions) available — below 50 %: Planning not completed over the two months.
  assert.equal(ben.planningNotCompleted, ben.ownPlannedHours < ben.capacityHours / 2)
  assert.equal(ben.planStatus, 'Planning not completed')
  const onlyBen = teamCapacityPeriod(input, rangeSlices({ from: '2026-10-01', to: '2026-11-30' }), { planStatuses: ['Planning not completed'], people: ['Ben'] })
  assert.deepEqual(onlyBen.rows.map((row) => row.name), ['Ben'])
  assert.equal(onlyBen.totals.capacityHours, ben.capacityHours)
})

test('CAP-92: whole months only — a month only partly in a Date range is left out, not pro-rated (TC-CAP-61)', () => {
  // 1 Oct – 15 Nov 2026: October counts in full, 1–15 November is left out.
  const slices = rangeSlices({ from: '2026-10-01', to: '2026-11-15' })
  assert.deepEqual(wholeMonths(slices), { counted: ['2026-10'], left: [{ month: '2026-11', days: { from: '2026-11-01', to: '2026-11-15' } }] })
  const october = teamCapacity({ ...input, month: '2026-10' })
  const period = teamCapacityPeriod(input, slices)
  assert.deepEqual(period.rows.map(pick), october.rows.map(pick), 'the period is October exactly')
  assert.deepEqual(period.totals, october.totals)
  assert.equal(period.workingDays, october.workingDays)
  // Cora joined on 16 Nov: November is left out, so she is not in the period.
  assert.equal(period.rows.some((row) => row.name === 'Cora'), false)
  assert.deepEqual(period.rows[0].tasks.map((entry) => entry.id).sort(), [31, 93], 'only the Tasks of the whole months')
  const day = (value) => value
  assert.equal(wholeMonthsText(slices, (month) => month, day), 'Counts 2026-10; 2026-11-01 – 2026-11-15 is left out (whole months only).')
  assert.equal(wholeMonthsText(rangeSlices({ from: '2026-10-01', to: '2026-11-30' }), (month) => month, day), '', 'whole months: nothing to say')
  assert.equal(wholeMonthsText(rangeSlices({ from: '2026-09-16', to: '2026-11-15' }), (month) => month, day), 'Counts 2026-10; 2026-09-16 – 2026-09-30 and 2026-11-01 – 2026-11-15 are left out (whole months only).')
})

test('CAP-92: a Date range without a whole month counts nothing and says so (TC-CAP-61)', () => {
  const slices = rangeSlices({ from: '2026-11-01', to: '2026-11-15' })
  assert.deepEqual(wholeMonths(slices).counted, [])
  assert.match(wholeMonthsText(slices, (month) => month, (value) => value), /^No whole month in this range: 2026-11-01 – 2026-11-15 is left out \(whole months only\), so nothing is counted\.$/)
  assert.throws(() => teamCapacityPeriod(input, slices), /at least one whole month/)
})

test('CAP-92: a PI counts its whole months, the same as their sum', () => {
  const pi = releasePeriodOf({ kind: 'pi', key: 'PI 4' }, '2026-12', { label: 'PI 4', span: { start: '2026-10-08', end: '2026-12-20', sprints: [] }, why: '' })
  assert.deepEqual(pi.slices, [{ month: '2026-10' }, { month: '2026-11' }, { month: '2026-12' }])
  const period = teamCapacityPeriod(input, pi.slices)
  const sum = ['2026-10', '2026-11', '2026-12'].reduce((hours, month) => hours + teamCapacity({ ...input, month }).totals.plannedHours, 0)
  assert.equal(period.totals.plannedHours, sum)
  assert.equal(period.totals.plannedHours, 370)
})

test('CAP-91: Selected month stays as before — one whole month is that month exactly', () => {
  const month = teamCapacity({ ...input, month: '2026-10' })
  const period = teamCapacityPeriod(input, [{ month: '2026-10' }])
  assert.deepEqual(period.rows.map(pick), month.rows.map(pick))
  assert.deepEqual(period.rows.map((row) => [row.planStatus, row.actualStatus]), month.rows.map((row) => [row.planStatus, row.actualStatus]))
  assert.deepEqual(period.totals, month.totals)
  assert.throws(() => teamCapacityPeriod(input, []), /at least one whole month/)
})

test('CAP-92: Actuals not completed over a period — a person flagged in a month of the period whose check is open', () => {
  const now = new Date('2026-11-26T12:00:00Z')
  const november = teamCapacity({ ...input, month: '2026-11', now })
  assert.equal(november.actualsWindow.open, true)
  assert.equal(november.rows.find((row) => row.name === 'Ana').actualStatus, 'Actuals not completed')
  const period = teamCapacityPeriod({ ...input, now }, rangeSlices({ from: '2026-10-01', to: '2026-11-30' }))
  const ana = period.rows.find((row) => row.name === 'Ana')
  assert.ok(ana.ownActualHours >= ana.ownPlannedHours / 2, 'the sums alone would not flag her')
  assert.equal(ana.actualStatus, 'Actuals not completed')
  assert.equal(period.actualsWindow.open, true)
  assert.equal(period.actualsNotCompleted, november.actualsNotCompleted)
  // A period whose months are all closed: no flag.
  assert.equal(teamCapacityPeriod(input, rangeSlices({ from: '2026-10-01', to: '2026-11-30' })).actualsNotCompleted, 0)
})
