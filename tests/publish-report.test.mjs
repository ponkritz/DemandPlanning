import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultPolicy, parseAccess, rightsFor, serializeAccess } from '../src/access.ts'
import { cutReportPage, hasPeople, hiddenText, leftOutNote, leftOutRowsNote, namesWarning, noScheduleNote, pageFilterText, readPageFilters, readPeopleChoices, readReport, reportCounts, reportSummary, reportTargetId, safePeopleChoices, smallHiddenNote, smallShownNote } from '../src/publishReport.ts'
import { readPublished } from '../src/publishData.ts'
import { buildStandaloneHtml } from '../src/standaloneHtml.ts'
import { pageIdPattern } from '../src/onDemand.ts'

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
const options = (choices) => ({ name: 'Team overview', group: 'Team insights', month: '2026-11', filters: readPageFilters([{ label: 'Region', values: ['North'] }, { label: 'Team member', values: ['Alex Example', 'Bo Sample'], person: true }]), publishedBy: 'publisher@example.com', now: new Date('2026-12-05T10:00:00Z'), at: '5 Dec 2026 10:00', ...(choices ? { choices } : {}) })

test('PUB-03: “Publish report pages as interactive HTML” — Tool Owner, Admin, Product Owner and Scrum Master; permissions 12; an older file gives it to the roles it lists as the starting matrix does (TC-PUB-01)', () => {
  const policy = defaultPolicy('lead@example.com')
  const people = { 'Tool Owner': 'to@example.com', Admin: 'admin@example.com', 'Product Owner': 'po@example.com', 'People Manager': 'pm@example.com', 'Scrum Master': 'sm@example.com', 'Team Member': 'tm@example.com' }
  for (const [role, email] of Object.entries(people)) policy.members[email] = [role]
  const may = Object.fromEntries(Object.entries(people).map(([role, email]) => [role, rightsFor(policy, email).actions.has('pages.publish')]))
  assert.deepEqual(may, { 'Tool Owner': true, Admin: true, 'Product Owner': true, 'People Manager': false, 'Scrum Master': true, 'Team Member': false })
  assert.match(serializeAccess(policy), /"permissions": 12/)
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

test('PUB-09, PUB-13: the page filters and the choices are read strictly; report pages have no schedule (TC-PUB-04)', () => {
  assert.deepEqual(readPageFilters([{ label: 'Stream', values: ['A', 3, 'B'] }, { label: 'Empty', values: [] }, { values: ['x'] }, 'nope', null]), [{ label: 'Stream', values: ['A', 'B'] }])
  assert.deepEqual(readPageFilters('not a list'), [])
  assert.equal(pageFilterText({ label: 'Team member', values: ['Alex Example'], person: true }, false), 'Team member: 1 person chosen')
  assert.equal(pageFilterText({ label: 'Team member', values: ['Alex Example'], person: true }, true), 'Team member: Alex Example')
  assert.equal(pageFilterText({ label: 'Region', values: ['North', 'South'] }, false), 'Region: North, South')
  assert.deepEqual(readPeopleChoices(null), { names: false, hideSmall: true })
  assert.deepEqual(readPeopleChoices({ names: 'yes', hideSmall: 0 }), { names: false, hideSmall: true }, 'only true turns names on; only false turns hiding off')
  assert.deepEqual(readPeopleChoices({ names: true, hideSmall: false }), { names: true, hideSmall: false })
  assert.match(noScheduleNote, /published now only/)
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
  const keys = ['teamcapacity', 'overview', 'kpitracker', 'snapshots', 'health', 'brite', 'windchill', 'board:DP', 'board:CP', 'board:S&S IT', 'board:S S IT', 'board:Tool Validations', 'board:A very long custom stream name that goes on', 'board:Ünïcödé stream', 'board:']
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
