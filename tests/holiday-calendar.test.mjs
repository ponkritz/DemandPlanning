import test from 'node:test'
import assert from 'node:assert/strict'
import { capacityModel, defaultCapacitySettings, normalizeCapacitySettings } from '../src/capacity.ts'
import { defaultPolicy, parseAccess, rightsFor, roles } from '../src/access.ts'
import { countedDays, mergeDays, normalizeHolidayCalendar } from '../src/holidayCalendar.ts'
import { calendarDate, calendarRows, holidayTaskRows, mergeCalendar, monthCells, readCalendarFile, regionDays, withHolidayList } from '../src/holidayCalendarFile.ts'
import { holidaysFor } from '../src/regionalHolidays.ts'
import { teamCapacity } from '../src/teamCapacity.ts'

const base = { organization: 'org', project: 'Quality', state: 'Active', areaPath: 'Quality', iterationPath: 'Quality', tags: '', url: 'https://dev.azure.com/org/Quality/_workitems/edit/1', syncedAt: '', assignedTo: '' }
const item = (id, workItemType, title, parentId, extra = {}) => ({ ...base, key: `org/quality/${id}`, id, workItemType, title, parentId, ...extra })
const absence = defaultCapacitySettings.absenceEpicId
const day = (date, name, scope = 'India', extra = {}) => ({ date, name, scope, type: 'Public holiday', ...extra })
const january = [day('2027-01-01', 'New Year'), day('2027-01-15', 'Harvest'), day('2027-01-25', 'Founders'), day('2027-01-26', 'Republic Day')]
const work = (id, who) => item(id, 'Task', 'January 2027 | Core', 52, { assignedTo: who, originalEstimate: 8 })
const people = ['Ana Leaver', 'Ben Stays', 'Cara Joins', 'Dan Dutch']
const items = [
  item(absence, 'Epic', 'Team Holidays and Training'), item(2, 'Feature', 'Public Holidays - India', absence), item(3, 'User Story', 'Public Holidays - India - Time Writing', 2),
  item(10, 'Task', 'January 2027 | Public holidays', 3, { originalEstimate: 32 }), item(11, 'Task', 'February 2027 | Public holidays', 3, { originalEstimate: 8 }),
  item(50, 'Epic', 'Quality stream'), item(51, 'Feature', 'Core', 50), item(52, 'User Story', 'Core - Time Writing', 51), ...people.map((who, at) => work(60 + at, who)),
]
const profiles = { 'Ana Leaver': { region: 'India', leftOn: '2027-01-08' }, 'Ben Stays': { region: 'India' }, 'Cara Joins': { region: 'India', joinedOn: '2027-01-18' }, 'Dan Dutch': { region: 'Netherlands' } }
const settings = (holidayCalendar, extra = {}) => ({ ...defaultCapacitySettings, profiles, ...(holidayCalendar ? { holidayCalendar } : {}), ...extra })
const absences = (given, month = '2027-01') => Object.fromEntries(capacityModel(items, month, given).people.map((person) => [person.name, person.absence]))

test('CAP-132: a person loses only the calendar days between their first and last day; the month Task is not counted as well (TC-CAP-91)', () => {
  assert.deepEqual(absences(settings()), { 'Ana Leaver': 32, 'Ben Stays': 32, 'Cara Joins': 32, 'Dan Dutch': 0 }, 'without a calendar: the Task, as before')
  assert.deepEqual(absences(settings(january)), { 'Ana Leaver': 8, 'Ben Stays': 32, 'Cara Joins': 16, 'Dan Dutch': 0 })
  const ana = capacityModel(items, '2027-01', settings(january, { teamCapacityDeductions: { travel: 10, breaks: 0, meetings: 0 } })).people.find((person) => person.name === 'Ana Leaver')
  assert.equal(ana.funded, 48); assert.equal(Math.round(ana.available * 100) / 100, 37.14)
  const team = teamCapacity({ items, month: '2027-01', settings: settings(january), people: [...people, 'Eve Notasks'] })
  const rows = Object.fromEntries((team.people ?? team.rows).map((row) => [row.name, row.holidayHours]))
  assert.equal(rows['Ana Leaver'], 8); assert.equal(rows['Cara Joins'], 16)
  const quiet = { ...settings(january), profiles: { ...profiles, 'Eve Notasks': { region: 'India', leftOn: '2027-01-15' } } }
  const eve = teamCapacity({ items, month: '2027-01', settings: quiet, people: ['Eve Notasks'] })
  assert.equal((eve.people ?? eve.rows).find((row) => row.name === 'Eve Notasks').holidayHours, 16, 'a member without Tasks too')
})

test('CAP-132, CAP-136: a full working day each, weekends, one date twice, other months and wellness days (TC-CAP-91)', () => {
  assert.deepEqual(countedDays([day('2027-01-02', 'Saturday'), day('2027-01-15', 'Harvest'), day('2027-01-15', 'Pause', 'everyone'), day('2027-01-18', 'Founders')], 8).map((entry) => [entry.name, entry.hours]), [['Harvest', 8], ['Founders', 8]])
  const onlyJanuary = capacityModel([...items, item(70, 'Task', 'February 2027 | Core', 52, { assignedTo: 'Ben Stays', originalEstimate: 8 })], '2027-02', settings(january))
  assert.equal(onlyJanuary.people.find((person) => person.name === 'Ben Stays').absence, 8, 'February is not in the calendar: its Task counts')
  const wellnessTask = [...items, item(4, 'Feature', 'Wellness Holidays - India', absence), item(5, 'User Story', 'Wellness Holidays - India - Time Writing', 4), item(12, 'Task', 'January 2027 | Wellness', 5, { originalEstimate: 8 })]
  const ben = (calendar) => capacityModel(wellnessTask, '2027-01', settings(calendar)).people.find((person) => person.name === 'Ben Stays').absence
  assert.equal(ben(january), 32, 'CAP-138: the calendar replaces every holiday Task of the region and month, whatever its type')
  assert.equal(ben([...january, day('2027-01-20', 'Wellness day', 'India', { type: 'Wellness day' })]), 40)
  assert.equal(ben(normalizeHolidayCalendar([...january, day('2027-01-20', 'Wellness day', 'India', { type: 'Wellness day', hours: 4 })])), 40, 'hours kept by an earlier version are not used')
  const clean = normalizeCapacitySettings({ holidayCalendar: [...january, { date: '2027-02-30', name: 'x', scope: 'India' }, { date: '2027-03-01', name: 'x', scope: 'Mars' }, null] })
  assert.deepEqual(clean.holidayCalendar, january, 'a damaged day is dropped')
  assert.deepEqual(normalizeCapacitySettings(JSON.parse(JSON.stringify(clean))).holidayCalendar, january, 'round trip')
  assert.equal(normalizeCapacitySettings({}).holidayCalendar, undefined)
})

test('CAP-133, CAP-137: a calendar file is read or refused as a whole, and replaces only the same year and region (TC-CAP-92)', () => {
  const read = readCalendarFile([{ name: 'Sheet1', rows: [['date', 'Holiday', 'Region', 'Type', 'Hours'], ['2027-01-01', 'New Year', 'India', '', ''], ['15 Jan 2027', 'Harvest', 'IN', 'Public holiday', '4'], ['', '', '', '', ''], ['2027-03-19', 'Pause', 'everyone', 'Wellness day', '']] }])
  assert.deepEqual(read.problems, [])
  assert.deepEqual(read.days, [day('2027-01-01', 'New Year', 'India', { type: '' }), day('2027-01-15', 'Harvest'), day('2027-03-19', 'Pause', 'everyone', { type: 'Wellness day' })])
  const bad = readCalendarFile([{ name: 'Sheet1', rows: [['Date', 'Holiday', 'Region', 'Hours'], ['01/02/2027', 'A', 'India', ''], ['2027-01-01', 'B', 'Mars', '30'], ['2027-01-04', 'C', 'US', ''], ['2027-01-04', 'D', 'US', '']] }])
  assert.match(bad.problems[0], /^Row 2: the date “01\/02\/2027” is not clear/); assert.match(bad.problems[1], /^Row 3: the region must be /); assert.match(bad.problems[2], /^Row 5: the same day and region as row 4/)
  assert.match(readCalendarFile([{ name: 'x', rows: [['Day', 'Name']] }]).problems[0], /must have the columns Date, Holiday and Region/)
  assert.equal(calendarDate('31 Feb 2027'), ''); assert.equal(calendarDate('2027-01-15 00:00'), '2027-01-15')
  const current = normalizeHolidayCalendar([...january, day('2026-12-25', 'Christmas'), day('2027-01-20', 'Pause', 'India', { type: 'Wellness day' }), day('2027-01-01', 'New Year', 'US')])
  const merged = mergeCalendar(current, [day('2027-01-01', 'New Year')])
  assert.deepEqual(merged.days.map((entry) => `${entry.date} ${entry.scope}`), ['2026-12-25 India', '2027-01-01 India', '2027-01-01 US'])
  assert.deepEqual(merged.summary, ['India 2027: 1 day (replaces 5)'])
  assert.deepEqual(calendarRows([day('2027-01-15', 'Harvest')]), [['Date', 'Day', 'Holiday', 'Type', 'Region'], ['2027-01-15', 'Fri', 'Harvest', 'Public holiday', 'India']])
  assert.deepEqual(readCalendarFile([{ name: 'x', rows: [['Date', 'Day', 'Holiday', 'Region'], ['2027-01-15', 'Mon', 'Harvest', 'India']] }]).days, [day('2027-01-15', 'Harvest', 'India', { type: '' })], 'the day comes from the date, never from the file')
  assert.deepEqual(readCalendarFile([{ name: 'again', rows: calendarRows(current).map((row) => row.map(String)) }]).days, current, 'the download can be uploaded again')
})

test('CAP-134, CAP-138: the month hours for the holiday Tasks — one Task is written, none, two, closed and locked months are not (TC-CAP-93)', () => {
  const now = new Date('2027-01-04T10:00:00Z')
  const row = (list, given) => holidayTaskRows(list, given, now).map((entry) => [entry.month, entry.scope, entry.hours, entry.task?.id, entry.effort, entry.blocked, entry.same])
  assert.deepEqual(row(items, settings([...january, day('2027-02-10', 'Spring'), day('2027-02-11', 'Spring 2')])), [['2027-01', 'India', 32, 10, { plan: 32, actual: 32 }, '', false], ['2027-02', 'India', 16, 11, { plan: 16 }, '', false]])
  assert.equal(row([...items.filter((entry) => entry.id !== 10), item(10, 'Task', 'January 2027 | Public holidays', 3, { originalEstimate: 32, completedWork: 32 })], settings(january))[0][6], true)
  assert.match(row(items, settings([day('2027-01-01', 'New Year', 'US')]))[0][5], /No holiday Task/)
  assert.match(row([...items, item(13, 'Task', 'January 2027 | Second', 3)], settings(january))[0][5], /2 holiday Tasks/)
  assert.match(row(items.map((entry) => entry.id === 10 ? { ...entry, state: 'Closed' } : entry), settings(january))[0][5], /The Task is Closed/)
  assert.match(row(items, settings(january, { monthLocks: { '2027-01': { actualsLocked: true } } }))[0][5], /locked/)
  assert.equal(row(items, settings([...january, day('2027-01-20', 'Pause', 'India', { type: 'Wellness day' })]))[0][2], 40, 'one Task takes every type')
  const withWellness = [...items, item(4, 'Feature', 'Wellness Holidays - India', absence), item(5, 'User Story', 'Wellness Holidays - India - Time Writing', 4), item(12, 'Task', 'January 2027 | Wellness', 5)]
  const both = row(withWellness, settings([...january, day('2027-01-20', 'Pause', 'India', { type: 'Wellness day' })]))
  assert.deepEqual([both.length, both[0][2], both[0][3], both[0][5]], [1, 40, 10, ''], 'the Public Holidays Task takes them, not a wellness Task')
})

test('CAP-135: Time Writing lists the calendar days that count for the person, and those that do not (TC-CAP-94)', () => {
  const ana = holidaysFor(items, '2027-01', settings(january), ['Ana Leaver'])
  assert.deepEqual([ana.hours, ana.holidays.length, ana.days.map((entry) => entry.name), ana.missed.map((entry) => entry.name)], [8, 0, ['New Year'], ['Harvest', 'Founders', 'Republic Day']])
  const before = holidaysFor(items, '2027-01', settings(), ['Ana Leaver'])
  assert.deepEqual([before.hours, before.holidays.length, before.days, before.missed], [32, 1, [], []])
})

test('CAP-138: the type is any text or none, never checked, and changes nothing (TC-CAP-95)', () => {
  const week = (type) => normalizeHolidayCalendar(january.map((entry) => ({ ...entry, type })))
  for (const type of ['', 'Wellness day', 'PH – floating / optional']) {
    assert.deepEqual(absences(settings(week(type))), absences(settings(january)), type)
    assert.deepEqual(holidayTaskRows(items, settings(week(type)), new Date('2027-01-04T10:00:00Z')).map(({ task, hours, blocked }) => [task.id, hours, blocked]), [[10, 32, '']], type)
  }
  const rows = [['2027-05-07', 'Bridge day', 'NL', 'collective HOLIDAY'], ['2027-05-07', 'Pause', 'India', 'Wellness'], ['2027-04-27', 'Kings Day', 'NL', 'xyz 123'], ['2027-12-25', 'Christmas', 'NL', ''], ['2027-12-26', 'Long', 'NL', 'x'.repeat(200)]]
  const read = readCalendarFile([{ name: 'x', rows: [['Date', 'Holiday', 'Region', 'Type'], ...rows] }])
  assert.deepEqual(read.problems, [])
  assert.deepEqual(read.days.map((entry) => entry.type), ['collective HOLIDAY', 'Wellness', 'xyz 123', '', 'x'.repeat(60)], 'kept as written')
  assert.deepEqual(calendarRows(read.days).slice(1, 5).map((entry) => entry[3]), ['collective HOLIDAY', 'Wellness', 'xyz 123', ''])
  const earlier = normalizeHolidayCalendar([day('2027-01-01', 'A', 'India', { type: 'holiday' }), day('2027-01-02', 'B', 'India', { type: 'wellness' }), day('2027-01-03', 'C', 'Netherlands', { type: 'wellness' }), day('2027-01-04', 'D', 'US', { type: 7 })])
  assert.deepEqual(earlier.map((entry) => entry.type), ['Public holiday', 'Wellness day', 'Collective holiday', ''], 'the keys of earlier versions')
})

test('CAP-139: each region’s calendar has its own days and everyone’s, on the right weekday (TC-CAP-96)', () => {
  assert.deepEqual([monthCells('2027-01').slice(0, 5), monthCells('2027-01').length], [[null, null, null, null, '2027-01-01'], 35], '1 January 2027 is a Friday')
  assert.deepEqual([monthCells('2027-02')[0], monthCells('2027-02').length, monthCells('2028-02').filter(Boolean).length, monthCells('2027-08').indexOf('2027-08-01')], ['2027-02-01', 28, 29, 6])
  const all = [day('2027-05-07', 'Shutdown', 'everyone'), ...january, day('2027-04-27', 'Kings Day', 'Netherlands'), day('2027-05-07', 'Bridge day', 'Netherlands'), day('2026-12-25', 'Christmas', 'Netherlands')]
  assert.deepEqual(regionDays(all, 'Netherlands', '2027').map((entry) => entry.name), ['Kings Day', 'Bridge day', 'Shutdown'])
  assert.deepEqual(regionDays(all, 'US', '2027').map((entry) => entry.name), ['Shutdown'])
  assert.deepEqual(regionDays(all, 'India', '2027-01').length, 4)
})

test('CAP-140, CAP-141: every role changes the calendar, also with an older access.json; a Deny wins (TC-CAP-97)', () => {
  const policy = defaultPolicy('lead@example.com')
  for (const role of roles) assert.ok(policy.roles[role].actions.includes('holidays.edit'), role)
  const older = JSON.stringify({ schema: 1, permissions: 19, defaultRole: 'Team Member', roles: { 'Team Member': { areas: ['overview'], actions: ['work.hours'] }, 'Scrum Master': { areas: ['overview'], actions: ['holidays.edit'], deny: ['holidays.edit'] } }, members: { 'sam@example.com': ['Scrum Master'] } })
  const read = parseAccess(older)
  assert.deepEqual(read.roles['Team Member'], { areas: ['overview'], actions: ['work.hours', 'holidays.edit'] })
  assert.deepEqual([rightsFor(read, 'tom@example.com').actions.has('holidays.edit'), rightsFor(read, 'sam@example.com').actions.has('holidays.edit')], [true, false])
  const taken = parseAccess(older.replace('"permissions":19', '"permissions":21'))
  assert.ok(!taken.roles['Team Member'].actions.includes('holidays.edit'), 'a file of this version is taken as written')
})

test('CAP-142: two people change the calendar at once — each day changed here wins, every other day stays (TC-CAP-97)', () => {
  const [year, harvest, founders, republic] = january, moved = { ...harvest, name: 'Harvest feast' }, dutch = day('2027-04-27', 'King’s Day', 'Netherlands')
  assert.deepEqual(mergeDays(january, [year, moved, republic], [...january, dutch]), [year, moved, republic, dutch], 'one renamed and one removed here, one added there')
  assert.deepEqual(mergeDays(january, january, [year]), [year], 'nothing changed here: as Git has it')
  assert.deepEqual(mergeDays([], [founders], []), [founders], 'the first day')
})

test('CAP-143: the holidays of the month in the description — added, replaced in place, other text kept, formatted text left alone (TC-CAP-98)', () => {
  const list = 'Holidays in January 2027, India:\n1 January 2027 (Friday): New Year\n15 January 2027 (Friday): Harvest'
  const days = january.slice(0, 2), write = (text, given = days) => withHolidayList(text, '2027-01', 'India', given)
  assert.equal(write(''), list)
  assert.equal(write('Plan of the region.'), `Plan of the region.\n\n${list}`)
  assert.equal(write(`Before\n\n${list}\n\nAfter`), null, 'the same: nothing to write')
  assert.equal(write(`Before\n\n${list.replaceAll('\n', '\n\n')}\n\nAfter`), null, 'the same, with the line breaks of the Azure DevOps editor')
  assert.equal(write(`Before\n\n${list}\n\nAfter`, [days[0]]), `Before\n\n${list.split('\n').slice(0, 2).join('\n')}\n\nAfter`, 'replaced in its place')
  const row = (description) => { const { list: missing, formatted, same } = holidayTaskRows(items.map((entry) => entry.id === 10 ? { ...entry, completedWork: 32, description } : entry), settings(january), new Date('2027-01-04T10:00:00Z'))[0]; return [same, missing, formatted] }
  assert.deepEqual(row(''), [true, true, false], 'right hours, the list is missing')
  assert.deepEqual(row(write('Note', january).replaceAll('\n', '<br>')), [true, false, false])
  assert.deepEqual(row('<ul><li>Agreed</li></ul>'), [true, false, true], 'formatting would be lost')
})
