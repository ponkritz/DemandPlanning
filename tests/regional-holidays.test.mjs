import test from 'node:test'
import assert from 'node:assert/strict'
import { holidayEditBlock, holidayEffort, holidayHoursOf, holidayName, holidaysFor } from '../src/regionalHolidays.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'

const base = { organization: 'org', project: 'Quality', state: 'Active', areaPath: 'Quality', iterationPath: 'Quality', tags: '', url: 'https://dev.azure.com/org/Quality/_workitems/edit/1', syncedAt: '' }
const item = (id, workItemType, title, parentId, extra = {}) => ({ ...base, key: `org/quality/${id}`, id, workItemType, title, parentId, ...extra })
const absence = defaultCapacitySettings.absenceEpicId

test('CAP-73: the holidays already added for a person — everyone’s and their region’s, by name, with hours; other regions not; no region: only everyone’s (TC-CAP-43)', () => {
  const items = [
    item(absence, 'Epic', 'Team Holidays and Training'),
    item(2, 'Feature', 'Public Holidays - India', absence), item(3, 'User Story', 'Public Holidays - India - Time Writing', 2),
    item(4, 'Task', 'December 2026 | Christmas', 3, { originalEstimate: 8 }), item(5, 'Task', 'November 2026 | Diwali', 3, { completedWork: 8 }),
    item(6, 'Feature', 'Public Holidays - Netherlands', absence), item(7, 'User Story', 'Public Holidays - Netherlands - Time Writing', 6),
    item(8, 'Task', 'December 2026 | Second Christmas Day', 7, { originalEstimate: 8 }),
    item(9, 'Epic', 'Company'), item(10, 'Feature', 'Company days', 9), item(11, 'Task', 'December 2026 | Year-end shutdown', 10, { originalEstimate: 16 }),
    item(12, 'Task', 'December 2026 | Removed day', 3, { state: 'Removed', originalEstimate: 8 }),
  ]
  const settings = { ...defaultCapacitySettings, sharedTime: [{ id: 10, kind: 'holiday', scope: 'everyone' }, { id: 2, kind: 'holiday', scope: 'India' }, { id: 6, kind: 'holiday', scope: 'Netherlands' }], profiles: { 'Ana Costa': { region: 'India' } } }
  const ana = holidaysFor(items, '2026-12', settings, ['Ana Costa'])
  assert.equal(ana.region, 'India')
  assert.deepEqual(ana.holidays.map((entry) => `${entry.name} ${entry.hours} ${entry.scope}`), ['Christmas 8 India', 'Year-end shutdown 16 everyone'])
  assert.equal(ana.hours, 24)
  assert.equal(ana.others, 1, 'the Dutch holiday is not hers')
  const nobody = holidaysFor(items, '2026-12', settings, ['Ben Okafor'])
  assert.equal(nobody.region, undefined)
  assert.deepEqual(nobody.holidays.map((entry) => entry.name), ['Year-end shutdown'])
  assert.equal(nobody.others, 2)
  assert.equal(holidayName('December 2026 | Christmas'), 'Christmas')
  assert.equal(holidayName('Christmas - December 2026'), 'Christmas')
})

test('CAP-76: a holiday’s hours can be changed for your own region; everyone’s or another region’s need the right to edit the holidays; not after the actuals lock (TC-CAP-46)', () => {
  const context = { region: 'India', canEditAll: false, actualLocked: false, label: 'December 2026' }
  assert.equal(holidayEditBlock({ scope: 'India' }, context), '', 'own region: no right needed')
  assert.match(holidayEditBlock({ scope: 'everyone' }, context), /for everyone: changing it needs the right to edit the holidays/)
  assert.match(holidayEditBlock({ scope: 'Netherlands' }, context), /Only the holidays of your own region \(India\)/)
  assert.match(holidayEditBlock({ scope: 'India' }, { ...context, region: undefined }), /Only the holidays of your own region can be changed/, 'no region: no regional holiday')
  assert.equal(holidayEditBlock({ scope: 'everyone' }, { ...context, canEditAll: true }), '', 'the right covers everyone’s')
  assert.equal(holidayEditBlock({ scope: 'Netherlands' }, { ...context, canEditAll: true }), '', 'and other regions')
  assert.equal(holidayEditBlock({ scope: 'India' }, { ...context, actualLocked: true }), 'Actuals of December 2026 are locked.')
  assert.equal(holidayEditBlock({ scope: 'India' }, { ...context, blocked: 'Connect first.' }), 'Connect first.', 'the page’s own block first')
})

test('CAP-76: the new holiday hours follow Time Writing’s lock rules and are checked (TC-CAP-46)', () => {
  assert.deepEqual(holidayEffort({}, 4, { planLocked: false, later: false }), { plan: 4, actual: 4 }, 'open month: both')
  assert.deepEqual(holidayEffort({}, 4, { planLocked: true, later: false }), { actual: 4 }, 'planning locked: Completed Work only')
  assert.deepEqual(holidayEffort({}, 4, { planLocked: false, later: true }), { plan: 4 }, 'a later month without Completed Work: Original Estimate only')
  assert.deepEqual(holidayEffort({ actual: 8 }, 4, { planLocked: false, later: true }), { plan: 4, actual: 4 }, 'a later month with Completed Work: both, so capacity follows')
  assert.deepEqual(holidayHoursOf(' 4.5 '), { hours: 4.5 })
  assert.deepEqual(holidayHoursOf('0'), { hours: 0 })
  assert.equal(holidayHoursOf('').problem, 'Enter the hours.')
  assert.match(holidayHoursOf('-1').problem, /from 0 to 1,000/)
  assert.match(holidayHoursOf('1001').problem, /from 0 to 1,000/)
  assert.match(holidayHoursOf('abc').problem, /from 0 to 1,000/)
})

test('CAP-76: each listed holiday keeps its own Original Estimate and Completed Work (TC-CAP-46)', () => {
  const items = [item(absence, 'Epic', 'Team Holidays and Training'), item(2, 'Feature', 'Public Holidays - India', absence), item(3, 'User Story', 'Public Holidays - India - Time Writing', 2),
    item(4, 'Task', 'December 2026 | Christmas', 3, { originalEstimate: 8, completedWork: 4 })]
  const settings = { ...defaultCapacitySettings, sharedTime: [{ id: 2, kind: 'holiday', scope: 'India' }], profiles: { 'Ana Costa': { region: 'India' } } }
  const [entry] = holidaysFor(items, '2026-12', settings, ['Ana Costa']).holidays
  assert.equal(entry.hours, 4, 'Completed Work first (CAP-60)')
  assert.equal(entry.plan, 8)
  assert.equal(entry.actual, 4)
})
