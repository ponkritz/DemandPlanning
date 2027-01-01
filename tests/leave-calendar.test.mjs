import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultPolicy, parseAccess, roles } from '../src/access.ts'
import { capacityModel, defaultCapacitySettings } from '../src/capacity.ts'
import { settingsPagesFor } from '../src/settingsTabs.ts'
import { dayCount, everyonesLeave, leaveDaysOf, leaveEffort, myLeave, shortDays, toggleDay, withLeaveDays } from '../src/leaveCalendar.ts'
import { monthHoursLock } from '../src/workItemEdit.ts'
import { leaveTaskCandidates } from '../src/myWork.ts'

const base = { organization: 'org', project: 'Quality', state: 'Active', areaPath: 'Quality', iterationPath: 'Quality', tags: '', url: '', syncedAt: '', assignedTo: '' }
const item = (id, workItemType, title, parentId, extra = {}) => ({ ...base, key: `org/quality/${id}`, id, workItemType, title, parentId, ...extra })
const absence = defaultCapacitySettings.absenceEpicId, ana = { assignedTo: 'Ana Costa', assignedToEmail: 'ana@example.com' }, ben = { assignedTo: 'Ben Ito', assignedToEmail: 'ben@example.com' }
const me = { name: 'Ana Costa', email: 'ana@example.com' }, now = new Date('2027-01-04T10:00:00Z'), month = '2027-01'
const text = 'Leave days in January 2027, PTO: 1.5 days\n5 January 2027 (Tuesday)\n6 January 2027 (Wednesday), half day'
const days = [{ date: '2027-01-05', half: false }, { date: '2027-01-06', half: true }]
const world = (pto = {}) => [
  item(absence, 'Epic', 'Team Holidays and Training'), item(10, 'Feature', 'Ana Costa', absence, ana), item(20, 'Feature', 'Ben Ito', absence, ben), item(30, 'Feature', 'Public Holidays - India', absence),
  item(11, 'User Story', 'Ana Costa | PTO | Time Writing', 10, ana), item(12, 'Task', 'January 2027 | Ana Costa | PTO | Time Writing', 11, { ...ana, originalEstimate: 12, description: text.replaceAll('\n', '<br>'), ...pto }),
  item(13, 'User Story', 'Ana Costa | Sick Leave | Time Writing', 10, ana), item(15, 'User Story', 'Ana Costa | Training | Time Writing', 10, ana), item(16, 'Task', 'January 2027 | Ana Costa | Training | Time Writing', 15, { ...ana, originalEstimate: 8 }),
  item(21, 'User Story', 'Ben Ito | Sick Leave | Time Writing', 20, ben), item(22, 'Task', 'January 2027 | Ben Ito | Sick Leave | Time Writing', 21, { ...ben, originalEstimate: 16, completedWork: 24 }),
  item(31, 'User Story', 'Public Holidays - India - Time Writing', 30), item(32, 'Task', 'January 2027 | Public holidays', 31, { ...ana, originalEstimate: 32 }),
]
const row = (rows, kind) => rows.find((entry) => entry.kind === kind)

test('CAP-144, CAP-150: every role may save its own leave; only the People Manager and the Tool Owner see everyone’s dates, also with an older access.json (TC-CAP-99)', () => {
  const policy = defaultPolicy()
  for (const role of roles) assert.ok(policy.roles[role].actions.includes('work.hours'), role)
  // CAP-154: the Admin page with both calendars, for every role by default.
  for (const role of roles) assert.ok(settingsPagesFor((action) => policy.roles[role].actions.includes(action)).some((page) => page.label === 'Holiday and Leave Calendar'), role)
  assert.deepEqual(roles.filter((role) => policy.roles[role].actions.includes('leave.all')).sort(), ['People Manager', 'Tool Owner'])
  const read = parseAccess(JSON.stringify({ schema: 1, permissions: 20, defaultRole: 'Team Member', roles: { 'Team Member': { areas: ['overview'], actions: ['work.hours'] }, 'People Manager': { areas: ['overview', 'insights'], actions: ['work.hours'] } }, members: {} }))
  assert.deepEqual([read.roles['Team Member'], read.roles['People Manager']], [{ areas: ['overview'], actions: ['work.hours'] }, { areas: ['overview', 'insights'], actions: ['work.hours', 'leave.all'] }])
})

test('CAP-145: a click adds a day, the same click removes it; a full day replaces another type, two half days share a day (TC-CAP-100)', () => {
  const none = { PTO: [], 'Sick Leave': [], 'Unplanned Leave': [] }, date = '2027-01-05'
  const pto = toggleDay(none, 'PTO', date, false)
  assert.deepEqual(pto.PTO, [{ date, half: false }]); assert.deepEqual(toggleDay(pto, 'PTO', date, false), none)
  assert.deepEqual(toggleDay(pto, 'PTO', date, true).PTO, [{ date, half: true }], 'full becomes half')
  assert.deepEqual(toggleDay(pto, 'Sick Leave', date, true), { ...none, 'Sick Leave': [{ date, half: true }] }, 'the full PTO day goes')
  const shared = toggleDay(toggleDay(none, 'PTO', date, true), 'Sick Leave', date, true)
  assert.deepEqual([shared.PTO.length, shared['Sick Leave'].length], [1, 1])
  assert.deepEqual(toggleDay(shared, 'Unplanned Leave', date, false), { ...none, 'Unplanned Leave': [{ date, half: false }] })
  assert.deepEqual(toggleDay(shared, 'PTO', date, true)['Sick Leave'], [{ date, half: true }], 'removing one half keeps the other')
})

test('CAP-147: the days in the description — written, read back, replaced in place, removed; other text stays (TC-CAP-101)', () => {
  assert.equal(withLeaveDays('', month, 'PTO', days), text)
  assert.deepEqual(leaveDaysOf(text, month), days); assert.deepEqual(leaveDaysOf(text.replaceAll('\n', '\n\n'), month), days, 'as the Azure DevOps editor writes it')
  assert.equal(leaveDaysOf('Family visit', month), null)
  const around = `Before\n\n${text}\n\nAfter`
  assert.equal(withLeaveDays(around, month, 'PTO', days), null, 'the same: nothing to write')
  assert.equal(withLeaveDays(around, month, 'PTO', [days[0]]), 'Before\n\nLeave days in January 2027, PTO: 1 day\n5 January 2027 (Tuesday)\n\nAfter')
  assert.match(withLeaveDays(around, month, 'PTO', []), /^Before\n+After$/); assert.equal(withLeaveDays(text, month, 'PTO', []), '')
  assert.deepEqual(leaveDaysOf(`${text}\n31 February 2027 (Monday)`, '2027-02').map((day) => day.date), ['2027-02-05', '2027-02-06'], 'a day the month does not have is left out')
})

test('CAP-146, CAP-148, CAP-149: my leave per type — only mine, no training, no public holiday; why it is read only; which hours are written (TC-CAP-102)', () => {
  const settings = defaultCapacitySettings, rows = myLeave(world(), me, month, settings, now), pto = row(rows, 'PTO')
  assert.deepEqual([pto.task.id, pto.days, pto.hours, pto.blocked, pto.undated], [12, days, 12, '', false])
  assert.equal(row(rows, 'Sick Leave').candidate.status, 'needs-task'); assert.equal(row(rows, 'Unplanned Leave').candidate.status, 'needs-story'); assert.equal(dayCount(pto.days) * settings.hoursPerDay, 12)
  assert.equal(row(myLeave(world({ description: 'Trip' }), me, month, settings, now), 'PTO').undated, true)
  const why = (extra, given = settings, at = now) => row(myLeave(world(extra), me, month, given, at), 'PTO').blocked
  assert.match(why({ state: 'Closed' }), /#12 is Closed/); assert.match(why({ description: '<ul><li>x</li></ul>' }), /formatting/)
  assert.match(why({}, settings, new Date('2027-06-01T10:00:00Z')), /January 2027 is locked/)
  assert.match(row(myLeave([...world(), item(14, 'Task', 'January 2027 | PTO again', 11, ana)], me, month, settings, now), 'PTO').blocked, /2 PTO Tasks/)
  assert.match(row(myLeave(world(), { name: 'Cy Roe', email: 'cy@example.com' }, month, settings, now), 'PTO').blocked, /No PTO User Story or Feature/)
  const early = new Date('2026-12-20T10:00:00Z'), task = (extra = {}) => ({ month, task: { ...world()[5], ...extra } })
  assert.deepEqual(leaveEffort(task(), 12, true, settings, early), { plan: 12 }, 'a later month: no Actual')
  assert.deepEqual(leaveEffort(task({ tags: 'ad-hoc' }), 0, false, settings, now), { plan: 0 }, 'CAP-158: made after the planning lock, its planned hours follow the days')
  const open = { ...settings, monthLocks: undefined }, before = new Date('2027-01-01T01:00:00Z')
  const plain = leaveEffort(task(), 12, false, open, early); assert.equal(plain.actual, undefined)
  assert.equal(leaveEffort(task({ completedWork: 8 }), 12, false, settings, now).actual, 12, 'an Actual that is there follows the days')
  assert.equal(leaveEffort(task(), 12, true, settings, before).actual, 12)
})

test('CAP-151: everyone’s leave — days per type, hours without dates apart; training and public holidays left out; capacity takes the same hours (TC-CAP-103)', () => {
  const list = everyonesLeave(world(), month, defaultCapacitySettings)
  assert.deepEqual(list.map((person) => [person.name, shortDays(person.days.PTO), person.hours, person.undated]), [['Ana Costa', '5, 6 (half)', 12, 0], ['Ben Ito', '', 24, 24]])
  const absent = capacityModel(world().filter((entry) => ![30, 31, 32].includes(entry.id)), month, defaultCapacitySettings).people.find((person) => person.name === 'Ben Ito')
  assert.equal(absent?.absence ?? 24, 24)
})

test("ATM-27, KB-417: a leave type whose month Task the person already has is not offered again, also when its story is closed or another person's (TC-ATM-30)", () => {
  const feature = item(50, 'Feature', 'Ana Costa', absence, ana), task = item(52, 'Task', 'January 2027 | Ana Costa | Sick Leave | Time Writing', 51, ana)
  const epic = item(absence, 'Epic', 'Team Holidays and Training')
  const offered = (story, month = 'January 2027', given = task) => leaveTaskCandidates([epic, feature, story, given], { name: 'Ana Costa', email: 'ana@example.com' }, month, absence, defaultCapacitySettings).filter((entry) => entry.kind === 'Sick Leave' && entry.status !== 'exists').length
  const title = 'Ana Costa | Sick Leave | Time Writing'
  for (const given of [ana, { ...ana, state: 'Closed' }, ben, { assignedTo: '' }]) assert.equal(offered(item(51, 'User Story', title, 50, given)), 0, JSON.stringify(given))
  assert.equal(offered(item(51, 'User Story', title, 50, ana), undefined, { ...task, assignedTo: '', assignedToEmail: '' }), 0, 'an unassigned Task counts for the person of the Feature')
  assert.equal(offered(item(51, 'User Story', title, 50, { ...ana, state: 'Closed' }), 'February 2027'), 1, 'another month is still offered')
})

test('CAP-158: only the save of leave days may change the estimate of an ad-hoc Task; a planned Task stays locked (TC-CAP-107)', () => {
  const open = { planningLocked: () => true, actualsLocked: () => false }, adhoc = { originalEstimate: 8, tags: 'ad-hoc' }, change = { originalEstimate: 0 }
  assert.match(monthHoursLock(adhoc, '2026-12', change, open).problem, /set when the Task is created/, 'every other writer')
  assert.equal(monthHoursLock(adhoc, '2026-12', change, { ...open, leave: true }).problem, '')
  assert.match(monthHoursLock({ originalEstimate: 8, tags: '' }, '2026-12', change, { ...open, leave: true }).problem, /planning has locked/)
})
