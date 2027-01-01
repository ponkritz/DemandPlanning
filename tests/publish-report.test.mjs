import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultPolicy, parseAccess, rightsFor, serializeAccess } from '../src/access.ts'
import { cutReportPage, hasPeople, hiddenText, leftOutNote, leftOutRowsNote, mergeParts, namesWarning, pageFilterText, readPageFilters, readPeopleChoices, readReport, reportCounts, reportSummary, reportTargetId, safePeopleChoices, smallHiddenNote, smallShownNote } from '../src/publishReport.ts'
import { readPublished } from '../src/publishData.ts'
import { buildStandaloneHtml } from '../src/standaloneHtml.ts'
import { pageIdPattern } from '../src/onDemand.ts'
import { readFileSync } from 'node:fs'
import { isDue, parseSchedules, scheduleKey, scheduleText } from '../src/publishSchedule.ts'

// Synthetic people only.
const page = () => ({
  tiles: [
    { label: 'Planned utilization', value: '82%', people: 2 },
    { label: 'Releases', value: '4' },
  ],
  tables: [
    { name: 'Team capacity', columns: [{ label: 'Team member' }, { label: 'Capacity h', align: 'right' }], rows: [{ cells: ['Alex Example', 120] }, { cells: ['Bo Sample', 100] }], total: ['Total', 220], totalPeople: 2, all: 2, people: 'rows', filters: ['Team member: Alex Example, Bo Sample'], personFilter: true },
    { name: 'Team member Time Writing', columns: [{ label: 'Team member' }, { label: 'Hours', align: 'right' }], rows: [{ cells: ['Alex Example', 8] }], all: 1, people: 'one', filters: [] },
    { name: 'Workload by role', columns: [{ label: 'Role' }, { label: 'People' }, { label: 'Plan h' }], rows: [{ cells: ['Tester', 4, 300], people: 4 }, { cells: ['Architect', 1, 80], people: 1 }], all: 2, filters: [] },
    { name: 'Forecast by team member', columns: [{ label: 'Person' }, { label: 'Plan h' }], rows: [{ cells: ['Alex Example', 40], person: true }, { cells: ['Bo Sample', 30], person: true }], all: 2, filters: [] },
    { name: 'Releases per stream', columns: [{ label: 'Stream' }, { label: 'Releases' }], rows: [{ cells: ['Stream A', 3] }], all: 1, filters: [] },
  ],
})
const options = (choices) => ({ name: 'Team Capacity', group: 'Team insights', month: '2026-11', filters: readPageFilters([{ label: 'Region', values: ['North'] }, { label: 'Team member', values: ['Alex Example', 'Bo Sample'], person: true }]), publishedBy: 'publisher@example.com', now: new Date('2026-12-05T10:00:00Z'), at: '5 Dec 2026 10:00', ...(choices ? { choices } : {}) })

test('PUB-03: “Publish report pages as interactive HTML” — Tool Owner, Admin, Product Owner and Scrum Master; permissions 12; an older file gives it to the roles it lists as the starting matrix does (TC-PUB-01)', () => {
  const policy = defaultPolicy('lead@example.com')
  const people = { 'Tool Owner': 'to@example.com', Admin: 'admin@example.com', 'Product Owner': 'po@example.com', 'People Manager': 'pm@example.com', 'Scrum Master': 'sm@example.com', 'Team Member': 'tm@example.com' }
  for (const [role, email] of Object.entries(people)) policy.members[email] = [role]
  const may = Object.fromEntries(Object.entries(people).map(([role, email]) => [role, rightsFor(policy, email).actions.has('pages.publish')]))
  assert.deepEqual(may, { 'Tool Owner': true, Admin: true, 'Product Owner': true, 'People Manager': false, 'Scrum Master': true, 'Team Member': false })
  assert.match(serializeAccess(policy), /"permissions": 21/)
  // A file saved with permissions 11: the roles it lists get the right as in the starting matrix; a role it does not list gets nothing.
  const v11 = JSON.parse(serializeAccess(policy))
  v11.permissions = 11
  for (const rights of Object.values(v11.roles)) rights.actions = rights.actions.filter((key) => key !== 'pages.publish')
  delete v11.roles['Scrum Master']
  const read = parseAccess(JSON.stringify(v11))
  assert.ok(read.roles['Product Owner'].actions.includes('pages.publish'))
  assert.ok(!read.roles['Team Member'].actions.includes('pages.publish'))
  assert.deepEqual(read.roles['Scrum Master'], { areas: [], actions: [] }, 'a role missing from the file still has no rights')
  // Saved with permissions 12 and the right taken away: it stays away.
  const v12 = JSON.parse(serializeAccess(policy))
  v12.roles['Product Owner'].actions = v12.roles['Product Owner'].actions.filter((key) => key !== 'pages.publish')
  assert.ok(!parseAccess(JSON.stringify(v12)).roles['Product Owner'].actions.includes('pages.publish'))
})

test('PUB-08…PUB-10, PUB-15: Totals only (the default) — tables of team members keep their Total, hand-built person rows are dropped, figures of fewer than 3 people hidden, the names of the filter counted (TC-PUB-02)', () => {
  assert.deepEqual(safePeopleChoices, { names: false, hideSmall: true })
  const file = cutReportPage(page(), options())
  assert.equal(file.kind, 'page')
  assert.equal(file.charts, false)
  const tables = Object.fromEntries(file.page.tables.map((table) => [table.name, table]))
  assert.deepEqual(Object.keys(tables), ['Team capacity', 'Workload by role', 'Releases per stream'], 'the table of one team member and a table of person rows only are left out')
  assert.deepEqual(tables['Team capacity'].rows, [])
  assert.deepEqual(tables['Team capacity'].total, ['Total', hiddenText], 'a Total of 2 people is hidden')
  assert.deepEqual(tables['Workload by role'].rows, [['Tester', 4, 300], ['Architect', hiddenText, hiddenText]])
  assert.deepEqual(tables['Releases per stream'].rows, [['Stream A', 3]], 'a table without people is published as shown')
  assert.deepEqual(file.page.tiles, [{ label: 'Planned utilization', value: hiddenText }, { label: 'Releases', value: '4' }])
  assert.ok(file.meta.notes.includes(leftOutNote('Team member Time Writing')))
  assert.ok(file.meta.notes.includes(leftOutRowsNote('Forecast by team member')))
  assert.ok(file.meta.notes.includes(smallHiddenNote))
  assert.ok(!file.meta.notes.includes(namesWarning))
  assert.deepEqual(file.meta.cut, ['Month: 2026-11', 'Region: North', 'Team member: 2 people chosen', 'Team capacity — Team member: filtered'])
  const json = JSON.stringify(file)
  assert.ok(!json.includes('Alex Example') && !json.includes('Bo Sample'), 'no name of a team member is in the file')
  assert.deepEqual(file.page.people, safePeopleChoices)
  assert.deepEqual(reportCounts(file), { tables: 3, rows: 3, tiles: 2 })
  assert.equal(reportSummary(file), '3 tables, 3 rows, 2 tiles')
})

test('PUB-08, PUB-10: Totals only without hiding small groups; By team member with names — every row, the names warning and the names of the filter (TC-PUB-03)', () => {
  const shown = cutReportPage(page(), options({ names: false, hideSmall: false }))
  const tables = Object.fromEntries(shown.page.tables.map((table) => [table.name, table]))
  assert.deepEqual(tables['Team capacity'].total, ['Total', 220])
  assert.deepEqual(tables['Workload by role'].rows[1], ['Architect', 1, 80])
  assert.equal(shown.page.tiles[0].value, '82%')
  assert.ok(shown.meta.notes.includes(smallShownNote))
  const named = cutReportPage(page(), options({ names: true, hideSmall: true }))
  assert.equal(named.page.tables.length, 5)
  assert.equal(named.page.tables[0].rows.length, 2)
  assert.deepEqual(named.page.tables[3].rows, [['Alex Example', 40], ['Bo Sample', 30]])
  assert.equal(named.page.tiles[0].value, '82%', 'with names nothing is hidden')
  assert.ok(named.meta.notes.includes(namesWarning))
  assert.ok(named.meta.cut.includes('Team member: Alex Example, Bo Sample'))
  assert.deepEqual(named.page.people, { names: true, hideSmall: true })
  // A page without people's figures: no choice, no People's figures note.
  const plain = { tiles: [{ label: 'Open items', value: '12' }], tables: [page().tables[4]] }
  assert.ok(!hasPeople(plain))
  const file = cutReportPage(plain, options({ names: true, hideSmall: false }))
  assert.equal(file.page.people, undefined)
  assert.ok(!file.meta.notes.includes(namesWarning))
})

test('PUB-09: the page filters and the choices are read strictly (TC-PUB-04)', () => {
  assert.deepEqual(readPageFilters([{ label: 'Stream', values: ['A', 3, 'B'] }, { label: 'Empty', values: [] }, { values: ['x'] }, 'nope', null]), [{ label: 'Stream', values: ['A', 'B'] }])
  assert.deepEqual(readPageFilters('not a list'), [])
  assert.equal(pageFilterText({ label: 'Team member', values: ['Alex Example'], person: true }, false), 'Team member: 1 person chosen')
  assert.equal(pageFilterText({ label: 'Team member', values: ['Alex Example'], person: true }, true), 'Team member: Alex Example')
  assert.equal(pageFilterText({ label: 'Region', values: ['North', 'South'] }, false), 'Region: North, South')
  assert.deepEqual(readPeopleChoices(null), { names: false, hideSmall: true })
  assert.deepEqual(readPeopleChoices({ names: 'yes', hideSmall: 0 }), { names: false, hideSmall: true }, 'only true turns names on; only false turns hiding off')
  assert.deepEqual(readPeopleChoices({ names: true, hideSmall: false }), { names: true, hideSmall: false })
})

test('PUB-11: the published page file is read back strictly and its JSON cannot close the viewer script (TC-PUB-05)', async () => {
  const file = cutReportPage(page(), options({ names: true, hideSmall: false }))
  const again = readPublished(JSON.stringify(file))
  assert.equal(again.kind, 'page')
  assert.deepEqual(again.page, file.page)
  assert.equal(readPublished(JSON.stringify({ ...file, kind: 'other' })), null)
  assert.equal(readPublished(JSON.stringify({ ...file, page: 'broken' })), null, 'a page file without a readable page is refused')
  const strict = readReport({ group: 'G', tiles: [{ label: 'L', value: 5, extra: 'x' }], tables: [{ name: 'T', columns: [{ label: 'A', align: 'diagonal' }, { label: 'B' }], rows: [['a', 1, 'dropped'], 'junk'], total: [{ x: 1 }, Infinity], all: 'many' }] })
  assert.deepEqual(strict, { group: 'G', tiles: [{ label: 'L', value: '' }], tables: [{ name: 'T', columns: [{ label: 'A' }, { label: 'B' }], rows: [['a', 1], [null, null]], total: [null, null], all: 0 }] })
  assert.equal(readReport(['x']), null)
  const hostile = cutReportPage({ tiles: [], tables: [{ name: '</script><script>alert(1)</script>', columns: [{ label: 'A' }], rows: [{ cells: ['<img src=x onerror=alert(1)>'] }], all: 1, filters: [] }] }, options())
  const html = await buildStandaloneHtml(hostile, { js: 'void 0', css: 'body{}' })
  assert.ok(!html.includes('</script><script>alert(1)'), 'the data cannot end the script element')
  assert.ok(!html.includes('<img src=x'), 'markup in a cell is not written as markup')
})

test('PUB-11, OND-73: a report page’s file target id is one the browser’s file picker and the desktop app accept, one per page and stream, never an On-Demand page’s (TC-PUB-07)', () => {
  const keys = ['teamcapacity', 'overview', 'health', 'brite', 'windchill', 'board:DP', 'board:CP', 'board:S&S IT', 'board:S S IT', 'board:Tool Validations', 'board:A very long custom stream name that goes on', 'board:Ünïcödé stream', 'board:']
  const ids = keys.map(reportTargetId)
  for (const [index, id] of ids.entries()) {
    assert.match(id, /^[a-z0-9][a-z0-9-]{0,39}$/, `${keys[index]}: the desktop app's page id`)
    assert.ok(pageIdPattern.test(id), `${keys[index]}: an On-Demand page id's shape`)
    assert.match(`publish-${id}`.slice(0, 32), /^[A-Za-z0-9_-]{1,32}$/, `${keys[index]}: the browser picker's id`)
    assert.ok(id.startsWith('report--'), 'apart from the On-Demand page ids, which never hold two hyphens in a row')
  }
  assert.equal(new Set(ids).size, ids.length, 'one target per page and stream ("S&S IT" and "S S IT" apart)')
  assert.equal(reportTargetId('teamcapacity'), reportTargetId('teamcapacity'), 'the same page keeps its file')
})

test('PUB-16: the tables and tiles of each ticked tab follow the page’s own, in tab order, named “Tab — Table” (TC-PUB-08)', () => {
  const table = (name) => ({ name, columns: [{ label: 'Stream' }], rows: [{ cells: ['Stream A'] }], all: 1, filters: [] })
  const own = { tiles: [{ label: 'Planned utilization', value: '82%', people: 4 }], tables: [] }
  const merged = mergeParts(own, [
    { label: 'Workload', page: { tiles: [], tables: [table('Change by role'), table('Change by stream')] } },
    { label: 'Streams', page: { tiles: [{ label: 'Streams', value: '3' }], tables: [table('Planned demand and effort per stream')] } },
    { label: 'Definitions', page: { tiles: [], tables: [] } },
  ])
  assert.deepEqual(merged.tiles.map((tile) => tile.label), ['Planned utilization', 'Streams — Streams'])
  assert.equal(merged.tiles[0].people, 4, 'the page’s own tiles as they are')
  assert.deepEqual(merged.tables.map((entry) => entry.name), ['Workload — Change by role', 'Workload — Change by stream', 'Streams — Planned demand and effort per stream'])
  assert.deepEqual(merged.tables[2].rows, [{ cells: ['Stream A'] }], 'nothing but the name changed')
  assert.deepEqual(mergeParts(own, []), own, 'no tab ticked: the page’s own')
})

// PUB-18…PUB-20 (TC-PUB-10…TC-PUB-12): a report page's schedule on this computer. src/publishRun.ts and
// src/components/PublishPageButton.tsx hold React and the app's modules (not loadable here): their parts that decide are
// read from the source and checked as text, the rules they use (src/publishSchedule.ts, src/publishReport.ts) run here.
const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const local = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute)

test('PUB-18: a report page\'s schedule keeps the tabs and People\'s figures, read back strictly (TC-PUB-10)', () => {
  assert.equal(scheduleKey, 'demand-planning-publish-schedule-v1', 'the store of OND-78')
  const report = reportTargetId('overview'), onDemand = 'conq'
  const setAt = local(1, 6).toISOString()
  const onDemandEntry = { mode: 'daily', day: 1, time: '06:00', setAt, cut: { kind: 'table', choice: { filters: {} } } }
  const store = (entry) => parseSchedules(JSON.stringify({ [report]: entry, [onDemand]: onDemandEntry }))
  const weekly = { mode: 'weekly', day: 1, time: '07:30', setAt, tabs: ['streams', 'quality'], people: { names: false, hideSmall: true } }
  const read = store(weekly)
  assert.deepEqual(read[report], weekly)
  assert.equal(scheduleText(read[report]), 'Weekly on Monday at 07:30')
  const otherPage = store({ ...weekly, tabs: undefined })[onDemand]
  assert.deepEqual(read[onDemand], otherPage, 'the On-Demand page’s entry is read the same beside it')
  assert.equal(read[onDemand].mode, 'daily')
  // An unknown or malformed tab and a tab that is not text are dropped, the others kept; tabs not a list: none saved.
  assert.deepEqual(store({ ...weekly, tabs: ['streams', 7, null, '</script>', 'Plan quality', 'quality'] })[report].tabs, ['streams', 'quality'])
  assert.equal(store({ ...weekly, tabs: 'streams' })[report].tabs, undefined)
  assert.ok(!('tabs' in store({ ...weekly, tabs: { streams: true } })[report]))
  // People's figures: only true turns names on, only false turns hiding off; anything else the safe choices.
  assert.deepEqual(store({ ...weekly, people: { names: 'yes', hideSmall: 0 } })[report].people, safePeopleChoices)
  assert.deepEqual(store({ ...weekly, people: { names: true, hideSmall: false } })[report].people, { names: true, hideSmall: false })
  assert.equal(store({ ...weekly, people: undefined })[report].people, undefined, 'missing: the run uses the safe choices')
  assert.equal(store({ ...weekly, people: ['names'] })[report].people, undefined)
  assert.equal(store({ ...weekly, time: '7:30' })[report], undefined, 'a time not HH:MM: the entry is dropped')
  // The pop-up's Save schedule (PublishPageButton): the mode, day, time, when it was saved, the ticked tabs and the
  // People's figures — never a filter, a token or a path; Off removes the entry; the run uses the saved choices or the safe ones.
  const dialog = source('components/PublishPageButton.tsx')
  assert.match(dialog, /writeSchedule\(id, \(\) => draft\.mode === 'off' \? undefined : \{ mode: draft\.mode, day: draft\.day, time: draft\.time, setAt: new Date\(\)\.toISOString\(\), \.\.\.\(page\.repo \? \{ repo: page\.repo \} : \{\}\), \.\.\.\(parts \? \{ tabs: ticked \} : \{\}\), \.\.\.\(people \? \{ people: choice \} : \{\}\) \}\)/)
  assert.match(dialog, /const choices = schedule\.people \?\? safePeopleChoices/)
  const saved = store({ mode: 'daily', day: 1, time: '07:00', setAt, tabs: ['capacity'], people: safePeopleChoices })[report]
  assert.deepEqual(Object.keys(saved).sort(), ['day', 'mode', 'people', 'setAt', 'tabs', 'time'])
  assert.doesNotMatch(JSON.stringify(saved), /token|PAT|cut|filter|\.html|[/\\]/i)
})

test('PUB-13, PUB-19: the On-Demand scheduler never runs a report page\'s schedule; a missed schedule is due once (TC-PUB-11)', () => {
  // isReportSchedule as src/publishRun.ts defines it, and the scheduler's loop: a report page's id is passed over before
  // anything is read or written (no run, no failure, no last-run entry).
  const run = source('publishRun.ts')
  const definition = /export const isReportSchedule = \((\w+): string\) => ([^\n]+)\n/.exec(run)
  assert.ok(definition, 'isReportSchedule is defined in src/publishRun.ts')
  const isReportSchedule = new Function(definition[1], `return ${definition[2]}`)
  const loop = run.slice(run.indexOf('for (const [id, schedule] of Object.entries(readSchedules()))'))
  assert.match(loop, /^for \(const \[id, schedule\] of Object\.entries\(readSchedules\(\)\)\) \{\n(?:\s+\/\/[^\n]*\n)?\s+if \(isReportSchedule\(id\) \|\| !isDue\(schedule, now\) \|\| isRunning\(`publish:\$\{id\}`\)\) continue\n/)
  const report = reportTargetId('overview'), onDemand = 'conq'
  assert.equal(isReportSchedule(report), true)
  for (const key of ['board:DP', 'board:S&S IT', 'teamcapacity']) assert.equal(isReportSchedule(reportTargetId(key)), true)
  for (const id of [onDemand, 'report-overview', 'supplier-issues', 'my-report--x']) assert.equal(isReportSchedule(id), false, `${id} is an On-Demand page`)
  const setAt = local(1, 6).toISOString()
  const schedules = parseSchedules(JSON.stringify({ [report]: { mode: 'daily', day: 1, time: '07:00', setAt }, [onDemand]: { mode: 'daily', day: 1, time: '07:00', setAt } }))
  const picked = Object.entries(schedules).filter(([id, schedule]) => !(isReportSchedule(id) || !isDue(schedule, local(2, 8)))).map(([id]) => id)
  assert.deepEqual(picked, [onDemand], 'the On-Demand page only, though both are due')
  // OND-79's rule as the open page uses it (useReportSchedule): not before the first moment, once for a week missed.
  const schedule = schedules[report]
  assert.equal(isDue(schedule, local(1, 6, 59)), false, 'not due before 07:00 on the day it was saved')
  assert.equal(isDue(schedule, local(1, 7)), true)
  assert.equal(isDue(schedule, local(8, 9)), true, 'a week without opening the page: due')
  const ran = { ...schedule, lastRun: local(8, 9).toISOString(), lastOk: true }
  assert.equal(isDue(ran, local(8, 9, 1)), false, 'one run however many were missed')
  assert.equal(isDue(ran, local(9, 6, 59)), false)
  assert.equal(isDue(ran, local(9, 7)), true, 'due again at 07:00 the next day')
  // The page records the run before it publishes and records a failure with its time (no second run within the minute).
  const dialog = source('components/PublishPageButton.tsx')
  assert.match(dialog, /if \(!live \|\| busy\.current \|\| !schedule \|\| !isDue\(schedule, now\)/)
  assert.match(dialog, /writeSchedule\(id, \(entry\) => entry && \{ \.\.\.entry, lastRun: now\.toISOString\(\) \}\)\n\s+const choices/)
  assert.match(dialog, /if \(!collected\.tiles\.length && !collected\.tables\.length\) return false\n/, 'nothing drawn yet: the run waits and is not counted')
})

test('PUB-20: a scheduled report-page file says scheduled publish (TC-PUB-12)', async () => {
  const collected = { tiles: [{ label: 'Planned utilization', value: '82%', people: 4 }], tables: [page().tables[4]] }
  const common = { name: 'Team Capacity', group: 'Team insights', filters: [{ label: 'Period', values: ['December 2026'] }], publishedBy: 'Pat Publisher', now: new Date('2026-12-08T09:00:00Z'), at: '8 Dec 2026, 09:00 UTC', choices: safePeopleChoices }
  const scheduled = cutReportPage(collected, { ...common, scheduled: true })
  const now = cutReportPage(collected, common)
  assert.equal(scheduled.meta.scheduled, true)
  assert.ok(!('scheduled' in now.meta), 'published now: no scheduled in its meta')
  assert.deepEqual(scheduled.meta.cut, ['Period: December 2026'])
  assert.deepEqual({ ...scheduled, meta: { ...scheduled.meta, scheduled: undefined } }, { ...now, meta: { ...now.meta, scheduled: undefined } }, 'the tables, tiles and People’s figures are the same')
  // The file: its data read back as the viewer reads it, and the header the viewer writes from it.
  const html = await buildStandaloneHtml(scheduled, { js: 'void 0', css: 'body{}' })
  const start = html.indexOf('id="dp-published">') + 'id="dp-published">'.length
  const data = readPublished(html.slice(start, html.indexOf('</script>', start)))
  assert.equal(data.meta.scheduled, true)
  assert.equal(data.meta.by, 'Pat Publisher')
  const viewer = source('standalone/ViewerApp.tsx')
  assert.match(viewer, /Published by <strong>\{meta\.by \|\| 'unknown'\}<\/strong> on \{meta\.at\}\{meta\.scheduled \? ' \(scheduled publish\)' : ''\}/)
  assert.match(viewer, /data\.kind === 'page' \? `Data published: \$\{data\.meta\.cut\.length \? data\.meta\.cut\.join\(' · '\)/)
  assert.equal(`Data published: ${data.meta.cut.join(' · ')}`, 'Data published: Period: December 2026')
  // The scheduled run (useReportSchedule) cuts the page with scheduled: true; Publish now does not.
  const dialog = source('components/PublishPageButton.tsx')
  assert.match(dialog, /runPublish\(\{ pageId: id, name: current\.name, interactive: false, scheduled: true, prepare: \(at\) => cutReportPage\(collected, \{[^}]*choices, scheduled: true, data: current\.data \}\) \}\)/)
  assert.match(dialog, /const prepare = \(now: Date\) => cutReportPage\(collected, \{[^}]*choices: choice, data: page\.data \}\)/)
})

test('PUB-11, PUB-19: the file says when its data was fetched; a run waits while the data is loading (TC-PUB-14)', () => {
  const said = 'Data fetched 24 Nov 2026, 14:32 CET.'
  const options = { name: 'BRITE', group: 'Release Details', filters: [], publishedBy: 'Ana', now: new Date('2026-11-24T13:32:00Z'), at: 'now' }
  assert.equal(cutReportPage({ tiles: [], tables: [] }, { ...options, data: said }).meta.notes[0], said)
  assert.ok(!cutReportPage({ tiles: [], tables: [] }, options).meta.notes.some((note) => note.startsWith('Data fetched')))
  assert.match(source('components/PublishPageButton.tsx'), /if \(!active \|\| paused \|\| page\.viewingAs \|\| page\.loading\) return/)
  assert.match(source('usePublishScheduler.ts'), /if \(latest\.current\.ready\) run\.publishDue/)
})
