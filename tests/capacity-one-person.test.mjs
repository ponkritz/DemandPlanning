import test from 'node:test'
import assert from 'node:assert/strict'
import { capacityModel, defaultCapacitySettings, holidayHours, itemsForPerson, normalizeCapacitySettings } from '../src/capacity.ts'
import { teamCapacity } from '../src/teamCapacity.ts'
import { persistentOverload, personMonths } from '../src/dashboard.ts'
import { hoursLines } from '../src/dashboardHours.ts'
import { holidaysFor } from '../src/regionalHolidays.ts'
import { allProfiles, lockedPeople, normalizeFigureLocks } from '../src/calculationProfiles.ts'
import { evaluateFormula } from '../src/formula.ts'
import { myNames } from '../src/myWork.ts'

const settings = { ...defaultCapacitySettings }, absence = settings.absenceEpicId, month = '2026-10'
const it = (id, type, title, extra = {}) => ({ key: `org/project/${id}`, id, title, workItemType: type, state: 'Active', assignedTo: '', areaPath: '', iterationPath: '', tags: '', url: '', organization: 'org', project: 'project', syncedAt: '', ...extra })
const tree = [it(1, 'Epic', 'Work'), it(2, 'Feature', 'F', { parentId: 1 }), it(3, 'User Story', 'F - Time Writing', { parentId: 2 }), it(absence, 'Epic', 'Leave'), it(12, 'Feature', 'Leave', { parentId: absence }), it(13, 'User Story', 'Sick Leave', { parentId: 12 }), it(20, 'Feature', 'Public Holidays - India', { parentId: absence }), it(21, 'User Story', 'Public Holidays - India', { parentId: 20 })]
const task = (id, parentId, who, est, done, extra = {}) => it(id, 'Task', 'October 2026 | Time Writing', { parentId, assignedTo: who, assignedToEmail: 'john@example.com', originalEstimate: est, completedWork: done, ...extra })

test('CAP-71: two spellings of one person (spaces, letter case, the same work e-mail) count their month once', () => {
  const one = capacityModel([...tree, task(30, 3, 'Doe, John', 40, 40)], month, settings).people[0].funded
  for (const other of ['Doe , John', 'doe, john', 'John Doe']) {
    const items = [...tree, task(30, 3, 'Doe, John', 40, 40), task(31, 3, other, 30, 20), task(32, 3, 'Doe, John', 1, 1)]
    const people = capacityModel(items, month, settings).people
    assert.deepEqual(people.map((person) => [person.name, person.funded, person.work]), [['Doe, John', one, 61]], other)
    assert.equal(personMonths(items, [month], '2026-11-15', settings).length, 1)
    const team = teamCapacity({ items, month, settings: { ...settings, azureEmails: { 'Doe, John': 'john@example.com', [other]: 'john@example.com' } }, people: [other], now: new Date('2026-11-15') })
    assert.deepEqual(team.rows.map((row) => [row.name, row.grossHours, row.actualHours]), [['Doe, John', one, 61]])
    assert.ok(myNames(items, { name: other }).length >= 1)
  }
  assert.deepEqual(myNames([...tree, task(30, 3, 'Doe , John', 1, 1, { assignedToEmail: undefined })], { name: 'Doe, John' }), ['Doe, John', 'Doe , John'])
  // Two people stay two.
  assert.equal(capacityModel([...tree, task(30, 3, 'Doe, John', 40, 40), task(31, 3, 'Roe, Ann', 40, 40, { assignedToEmail: 'ann@example.com' })], month, settings).people.length, 2)
  // The spelling of a saved profile is the name shown.
  const saved = { ...settings, profiles: { 'doe, john': { region: 'India' } } }
  assert.deepEqual(capacityModel([...tree, task(30, 3, 'Doe, John', 4, 4), task(31, 3, 'Doe, John', 4, 4), task(32, 3, 'doe, john', 4, 4)], month, saved).people.map((person) => person.name), ['doe, john'])
})

test('CAP-43: locked figures keep every field when read back (standard deductions, formula figures, ad-hoc hours)', () => {
  const formula = { ...allProfiles(settings)[0], builtIn: undefined, id: 'p-1', name: 'Typed', formula: '[Project work] / [Funded Hours] * 100' }
  for (const extra of [{ teamCapacityDeductions: { travel: 4, breaks: 6, meetings: 8 } }, { calculationProfiles: [formula], defaultProfileId: 'p-1', defaultChosenWithV3: true }]) {
    const people = lockedPeople(capacityModel([...tree, task(30, 3, 'Doe, John', 40, 30, { tags: 'ad-hoc' })], month, normalizeCapacitySettings({ ...settings, ...extra })).people)
    assert.ok(people[0].standardDeductions || people[0].formulaFigures)
    const entry = { lockedOn: '2026-11-15', lockedBy: 'Ann', profileName: 'P', formula: '', people }
    const back = normalizeFigureLocks(JSON.parse(JSON.stringify({ [month]: [entry] })))[month][0].people[0]
    const wanted = JSON.parse(JSON.stringify(people[0]))
    delete wanted.formulaFigures?.booked // a working value of the formula, no figure
    assert.deepEqual(back, wanted)
  }
})

test('DSH-16, CAP-43: a locked month never gives a negative line; its hours stay the locked ones', () => {
  const locked = lockedPeople(capacityModel([...tree, task(30, 3, 'Doe, John', 20, 20)], month, settings).people)
  const frozen = { ...settings, figureLocks: { [month]: [{ lockedOn: '2026-11-15', lockedBy: 'Ann', profileName: 'P', formula: '', people: locked }] } }
  const lines = hoursLines([...tree, task(30, 3, 'Doe, John', 50, 60)], [month], '2026-12-01', frozen)
  assert.deepEqual(lines.map((line) => [line.feature, line.planned, line.booked]), [['(no Feature)', 20, 20]])
  const same = hoursLines([...tree, task(30, 3, 'Doe, John', 20, 20)], [month], '2026-12-01', frozen)
  assert.deepEqual(same.map((line) => [line.feature, line.planned, line.booked]), [['F', 20, 20]])
})

test('CAP-11, CAP-63: a holiday with 0 h recorded or planned counts 0 h; one working day only when nothing is entered', () => {
  assert.deepEqual([holidayHours({ completedWork: 0, originalEstimate: 8 }, 8), holidayHours({ originalEstimate: 0 }, 8), holidayHours({ originalEstimate: 4 }, 8), holidayHours({}, 8)], [0, 0, 4, 8])
  const india = { ...settings, profiles: { 'Doe, John': { region: 'India' } } }
  const items = (extra) => [...tree, task(30, 3, 'Doe, John', 40, 40), it(40, 'Task', 'October 2026 | Diwali', { parentId: 21, ...extra })]
  for (const [extra, expected] of [[{ completedWork: 0, originalEstimate: 0 }, 0], [{}, settings.hoursPerDay]]) {
    assert.equal(capacityModel(items(extra), month, india).people[0].absence, expected)
    assert.equal(holidaysFor(items(extra), month, india, ['Doe, John']).hours, expected)
  }
})

test('CAP-11: an item of another organization with the same number is never read as the parent', () => {
  const other = { organization: 'org2', project: 'other' }
  const foreign = [it(12, 'User Story', 'Real work', { ...other, key: 'org2/other/12', parentId: 11 }), it(11, 'Feature', 'Real Feature', { ...other, key: 'org2/other/11' })]
  const mine = task(50, 12, 'Bob', 40, 40, { ...other, key: 'org2/other/50', assignedToEmail: 'bob@example.com' })
  for (const items of [[...tree, ...foreign, mine], [...foreign, mine, ...tree], [...tree, mine]]) {
    const bob = capacityModel(items, month, settings).people.find((person) => person.name === 'Bob')
    assert.deepEqual([bob.work, bob.absence], [40, 0])
  }
  // A holiday's child of another organization is not taken for a holiday of everyone.
  const clash = task(51, 21, 'Bob', 8, 8, { ...other, key: 'org2/other/51', assignedToEmail: 'bob@example.com' })
  assert.equal(itemsForPerson([...tree, clash], { email: 'ann@example.com' }, settings).includes(clash), false)
})

test('OV-14: a month without figures breaks a run of overloaded months', () => {
  const row = (month) => ({ person: 'Ann', month, status: 'elapsed', actual: 200, plan: 200, capacity: 100 })
  const months = ['2026-01', '2026-02', '2026-03', '2026-04']
  assert.deepEqual(persistentOverload([row('2026-01'), row('2026-03'), row('2026-04')], months, 'actual'), [])
  assert.deepEqual(persistentOverload([row('2026-02'), row('2026-03'), row('2026-04')], months, 'actual'), ['Ann'])
})

test('CAP-55: IF with a missing test gives blank, not the else part', () => {
  const values = { 'Project work': null, 'Funded Hours': 100 }
  assert.equal(evaluateFormula('IF([Project work] > 0, 1, 2)', values).value, null)
  assert.equal(evaluateFormula('IF([Funded Hours] > 0, 1, 2)', values).value, 1)
})
