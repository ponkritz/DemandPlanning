import test from 'node:test'
import assert from 'node:assert/strict'
import { isMeValue, limitToMe, unknownMe } from '../src/myDashboard.ts'
import { azureWorkFields, azureWorkSource, capacityFields, capacitySource, fieldsDataset, personColumnOf, personFieldOf, releaseFields, releasesSource } from '../src/dashboardSources.ts'
import { hoursDataset } from '../src/dashboardHours.ts'
import { datasetPage, scopeText, teamWideText } from '../src/dashboardPages.ts'

// MYD-37…MYD-40: everything on My dashboard follows "Assigned to = Me" — the viewer, resolved when the page is drawn.
const work = (rows) => ({ dataset: fieldsDataset(azureWorkSource, 'Azure DevOps work', 'k', 'n', azureWorkFields, rows.map(([id, assigned]) => ({ key: `#${id}`, cells: { 'aw-id': `#${id}`, 'aw-title': `Item ${id}`, 'aw-state': 'Active', 'aw-assigned': assigned } }))), kind: 'Azure DevOps work' })
const rowsOf = (entry) => entry.dataset.page.rows.map((row) => row.cells['aw-id'])
const ana = { email: 'ana.costa@example.com', name: 'Ana Costa' }
const ben = { email: 'ben.jones@example.com', name: 'Ben Jones' }

test('MYD-37: a work-items source keeps only the rows whose Assigned To is me — display name, email and "Name <email>", any case (TC-MYD-22)', () => {
  const source = work([[1, 'Ana Costa'], [2, 'ana costa'], [3, 'Ben Jones'], [4, 'Unassigned'], [5, 'ANA.COSTA@EXAMPLE.COM'], [6, 'Ana Costa <ana.costa@example.com>'], [7, 'Ana Costa <someone.else@example.com>'], [8, 'Costa, Ana']])
  const [limited] = limitToMe([source], ana, ['Ana Costa', 'Costa, Ana'])
  assert.deepEqual(rowsOf(limited), ['#1', '#2', '#5', '#6', '#8'], 'name, any case, email, name with my email, another name my email carries')
  assert.deepEqual(limited.dataset.scope, { kind: 'mine', field: 'Assigned to', total: 8 })
  assert.match(scopeText(limited.dataset.scope, 5), /Only yours: the rows whose Assigned to is you \(5 of 8\)\./)
  // The person field's filter lists only my own values (no other names offered).
  assert.ok(!limited.dataset.page.columns.find((column) => column.id === 'aw-assigned').options.includes('Ben Jones'))
  // Without an email, matched by display name only; an email in a cell is then never mine.
  assert.deepEqual(rowsOf(limitToMe([source], { name: 'Ana Costa' }, [])[0]), ['#1', '#2'])
  // An Azure DevOps identity shown without its email ("ana.costa") is the part of my email before @.
  assert.equal(isMeValue('ana.costa', ana, []), true)
  // Data without emails (cached or sample items) and only my work email known: my email read as a name.
  assert.equal(isMeValue('Ana Costa', { email: 'ana.costa@example.com' }, []), true)
  assert.equal(isMeValue('Ana Coster', { email: 'ana.costa@example.com' }, []), false)
  assert.equal(isMeValue('', ana, ['Ana Costa']), false, 'an empty cell is nobody’s')
})

test('MYD-37, MYD-01: two people, the same saved block, each sees their own rows — the block stores the rule, never a name (TC-MYD-22)', () => {
  const source = work([[1, 'Ana Costa'], [2, 'Ben Jones'], [3, 'Ben Jones']])
  assert.deepEqual(rowsOf(limitToMe([source], ana, ['Ana Costa'])[0]), ['#1'])
  assert.deepEqual(rowsOf(limitToMe([source], ben, ['Ben Jones'])[0]), ['#2', '#3'])
  // Nobody known: a person-limited source says why instead of showing the team's rows.
  const [nobody] = limitToMe([source], {}, [])
  assert.equal(nobody.dataset.problem, unknownMe)
})

test('MYD-38: a source without a person field stays team-wide and is flagged; one with a problem is left as it is (TC-MYD-23)', () => {
  const releases = { dataset: fieldsDataset(releasesSource, 'Releases per stream', 'as in Pulse Check', 'n', releaseFields, [{ cells: { 'rl-stream': 'DP', 'rl-status': 'Completed' } }, { cells: { 'rl-stream': 'CP', 'rl-status': 'Completed' } }]), kind: 'Releases per stream' }
  assert.equal(personFieldOf(releases.dataset), undefined)
  const [team] = limitToMe([releases], ana, ['Ana Costa'])
  assert.equal(team.dataset.page.rows.length, 2, 'every row kept')
  assert.deepEqual(team.dataset.scope, { kind: 'team' })
  assert.equal(scopeText(team.dataset.scope, 2), `${teamWideText}.`)
  assert.equal(teamWideText, 'Team-wide: this source has no Assigned To')
  // Even without an identity a team-wide source is shown (flagged), not hidden.
  assert.equal(limitToMe([releases], {}, [])[0].dataset.problem, undefined)
  const blocked = { dataset: { key: azureWorkSource, name: 'Azure DevOps work', page: datasetPage('x', 'x', [], []), problem: 'Not available for your role.' }, kind: 'x' }
  assert.equal(limitToMe([blocked], ana, [])[0], blocked)
})

test('MYD-37: the Time Writing hours, capacity and On-Demand table pages with an Assigned To / Owner column are limited to me (TC-MYD-22)', () => {
  const hours = hoursDataset([
    { person: 'Ana Costa', stream: 'DP', feature: 'F', month: '2026-12', planned: 8, booked: 6 },
    { person: 'Ben Jones', stream: 'DP', feature: 'F', month: '2026-12', planned: 4, booked: 4 },
  ])
  const [mine] = limitToMe([{ dataset: hours, kind: 'Time Writing hours' }], ana, ['Ana Costa'])
  assert.deepEqual(mine.dataset.page.rows.map((row) => row.cells['tw-person']), ['Ana Costa'])
  assert.equal(mine.dataset.scope.field, 'Team member')
  const capacity = fieldsDataset(capacitySource, 'Capacity and utilization', 'k', 'n', capacityFields, [{ cells: { 'cp-person': 'Ben Jones' } }, { cells: { 'cp-person': 'ANA COSTA' } }])
  assert.deepEqual(limitToMe([{ dataset: capacity, kind: 'c' }], ana, ['Ana Costa'])[0].dataset.page.rows.map((row) => row.cells['cp-person']), ['ANA COSTA'])
  // A table page: its column named Assigned To (else Owner), not a Number or Date column; none → team-wide.
  const column = (id, name, type = 'text') => ({ id, name, type, options: [], required: false })
  const page = (columns, rows) => ({ key: 'page:risks', name: 'Risks', page: datasetPage('risks', 'Risks', columns, rows.map((cells, at) => ({ id: `r${at}`, cells }))) })
  const owned = page([column('c1', 'Title'), column('c2', ' owner ')], [{ c1: 'A', c2: 'ana.costa@example.com' }, { c1: 'B', c2: 'Ben Jones' }])
  assert.equal(personColumnOf(owned), 'c2')
  assert.deepEqual(limitToMe([{ dataset: owned, kind: 'p' }], ana, [])[0].dataset.page.rows.map((row) => row.cells.c1), ['A'])
  assert.equal(personColumnOf(page([column('c1', 'Owner', 'number')], [])), undefined)
  assert.deepEqual(limitToMe([{ dataset: page([column('c1', 'Title')], [{ c1: 'A' }]), kind: 'p' }], ana, [])[0].dataset.scope, { kind: 'team' })
})
