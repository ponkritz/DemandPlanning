import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultPolicy, roles } from '../src/access.ts'
import { cardPages, cardTexts, rolePages } from '../src/homeCards.ts'
import { maxCards, parseOwnCards, parseRoleHome, rolePins, withRoleHome } from '../src/roleHome.ts'
import { homeFigures } from '../src/homeFigures.ts'
import { featuresWithoutDoD, unassignedItems } from '../src/backlogHealth.ts'
import { splitCounted } from '../src/azureInsights.ts'
import { capacityContext } from '../src/capacity.ts'
import { teamCapacity } from '../src/teamCapacity.ts'
import { pages } from '../src/pages/registry.ts'
import { sampleDataset, sampleProfiles } from '../src/sampleData.ts'

const month = '2026-12', now = new Date('2026-12-15T09:00:00Z')
const { items } = sampleDataset({ organization: 'example', project: 'Example', team: '', query: '' }, month)
const state = { resourceProfiles: sampleProfiles }

const every = () => true

test("NAV-106: the cards follow the roles, most important first; only pages the person may open, at most seven (TC-NAV-72)", () => {
  for (const role of roles) assert.deepEqual(cardPages({ roles: [role], can: every, near: true })[0], rolePages[role][0], role)
  assert.equal(cardPages({ roles: [], can: every })[0], 'activities', 'no role: the Team Member cards')
  const both = cardPages({ roles: ['Team Member', 'People Manager'], can: every })
  assert.deepEqual(both.slice(0, 2), ['teamcapacity', 'activities'], 'the first page of each role comes first')
  assert.equal(both.length, maxCards); assert.equal(new Set(both).size, both.length)
  const few = cardPages({ roles: ['Product Owner'], can: (page) => ['board', 'mydash', 'risks', 'docs'].includes(page) })
  assert.deepEqual(few, ['board', 'risks', 'mydash', 'docs'], 'only pages the person may open')
  assert.deepEqual(cardPages({ roles: ['Admin'], can: () => false }), [])
})

test("NAV-106: with the starting role rights every role gets seven cards (TC-NAV-72)", () => {
  const policy = defaultPolicy()
  // The area of each page as the menu has it (areaOf in App.tsx); People needs the right to edit people.
  const area = { teamcapacity: 'insights', pulse: 'insights', pireview: 'insights', activities: 'monthly', mypireview: 'mywork', mydash: 'overview' }
  const cards = (role) => cardPages({ roles: [role], can: (page) => page === 'admin' || (page === 'people' ? policy.roles[role].actions.includes('people.edit') : policy.roles[role].areas.includes(area[page] ?? page)) })
  for (const role of roles) assert.equal(cards(role).length, maxCards, role)
  assert.deepEqual(cards('Product Owner'), ['board', 'health', 'pulse', 'teamcapacity', 'risks', 'improvements', 'mydash'], 'with Team insights (CON-264)')
  assert.ok(!cards('People Manager').includes('people'), 'without the right to edit people')
})

test("NAV-108, NAV-109: the large card is the role's, own pins fill the next ones, an Admin's list replaces the built-in one (TC-NAV-73)", () => {
  const pins = ['ondemand:suppliers', 'risks', 'gone']
  const can = (key) => key !== 'gone'
  assert.deepEqual(cardPages({ roles: ['Scrum Master'], pins, can }).slice(0, 4), ['health', 'ondemand:suppliers', 'risks', 'board'])
  const setup = parseRoleHome({ 'Scrum Master': { cards: ['bulk', 'docs'], pinned: [] } })
  assert.deepEqual(cardPages({ roles: ['Scrum Master'], setup, can }).slice(0, 3), ['bulk', 'docs', 'activities'], 'too few: filled from the Team Member list')
  assert.equal(cardPages({ roles: ['Admin'], setup, can })[0], 'teamcapacity', 'another role keeps the built-in list')
})

test("NAV-109, NAV-110: the setup per role is read strictly, a role with empty lists is as built in, pins of several roles are joined (TC-NAV-73)", () => {
  assert.deepEqual(parseRoleHome('x'), {}); assert.deepEqual(parseRoleHome({ Guest: { cards: ['risks'] }, Admin: null }), {})
  const read = parseRoleHome({ Admin: { cards: ['admin', 'admin', '<b>', 7, ...Array.from({ length: 12 }, (_, at) => `p${at}`)], pinned: 'all' } })
  assert.equal(read.Admin.cards.length, maxCards); assert.deepEqual(read.Admin.cards.slice(0, 2), ['admin', 'p0']); assert.deepEqual(read.Admin.pinned, [])
  const setup = withRoleHome(withRoleHome({}, 'Team Member', { cards: [], pinned: ['bulk', 'risks'] }), 'People Manager', { cards: [], pinned: ['pulse', 'bulk'] })
  assert.deepEqual(rolePins(setup, ['Team Member', 'People Manager']), ['pulse', 'bulk', 'risks'])
  assert.deepEqual(withRoleHome(setup, 'Team Member', { cards: [], pinned: [] }), { 'People Manager': { cards: [], pinned: ['pulse', 'bulk'] } })
})

test("NAV-111: the PI review pages come from a role's list only while a review is near, then on the first medium card; an own pin always shows (TC-NAV-74)", () => {
  const cards = (extra) => cardPages({ roles: ['Scrum Master'], can: every, ...extra })
  assert.ok(!cards({}).includes('pireview')); assert.equal(cards({}).length, maxCards)
  assert.deepEqual(cards({ near: true, pins: ['risks'] }).slice(0, 3), ['health', 'pireview', 'risks'])
  assert.ok(cards({ pins: ['pireview'] }).includes('pireview'))
  assert.equal(cardPages({ roles: ['Product Owner'], can: every, near: true })[0], 'pireview', 'the large card of a Product Owner')
  assert.equal(cardPages({ roles: ['Product Owner'], can: every })[0], 'board')
})

test("NAV-112: the person's own cards replace those of the role; nothing left to show, the role's come back (TC-NAV-75)", () => {
  const cards = (own, extra) => cardPages({ roles: ['Scrum Master'], pins: ['risks'], own, can: every, ...extra })
  assert.deepEqual(cards(['docs', 'bulk']), ['docs', 'bulk'])
  assert.deepEqual(cards(['docs', 'pireview']), ['docs']); assert.deepEqual(cards(['docs', 'pireview'], { near: true }), ['docs', 'pireview'])
  assert.equal(cards(['pireview'])[0], 'health')
  assert.deepEqual(parseOwnCards(['docs', 'docs', '<i>', ...Array.from({ length: 9 }, (_, at) => `p${at}`)]).length, maxCards); assert.deepEqual(parseOwnCards({}), [])
})

test("NAV-106: each role's cards have words and an icon, and name a page of the app (TC-NAV-72)", () => {
  const ids = new Set(pages.map((page) => page.id))
  for (const role of roles) for (const page of rolePages[role]) {
    assert.ok(ids.has(page), page)
    assert.ok(cardTexts[page]?.lead && cardTexts[page].detail && /^M[\d.a-zA-Z -]+$/.test(cardTexts[page].icon), page)
  }
})

test("NAV-107: a card's figure is the figure of its page; no loaded data, no figure (TC-NAV-72)", () => {
  const settings = capacityContext(state), team = teamCapacity({ items, month, settings, now })
  const person = team.rows.find((row) => row.actualHours > 0).name
  const input = { pages: Object.keys(cardTexts), items, reportItems: items, month, state, me: { name: person }, known: true, pending: 3, now }
  const figures = homeFigures(input)
  assert.equal(figures.teamcapacity.chip, `${Math.round(team.totals.plannedHours / team.totals.capacityHours * 100)} % planned`)
  assert.ok(figures.teamcapacity.line.startsWith(`${team.rows.filter((row) => row.planStatus === 'Overloaded').length} pe`))
  const mine = team.rows.find((row) => row.name === person)
  assert.equal(figures.activities.of, mine.capacityHours); assert.equal(figures.activities.done, Math.min(mine.actualHours, mine.capacityHours))
  assert.match(figures.activities.line, / h booked for December 2026$/)
  assert.equal(figures.mywork.chip, '3 open')
  const dod = splitCounted(featuresWithoutDoD(items)).counted.length, nobody = splitCounted(unassignedItems(items)).counted.length
  assert.ok(figures.health.line.startsWith(`${dod} Feature`)); assert.ok(figures.health.line.includes(`${nobody} item`))
  assert.equal(figures.pulse, undefined, 'a page without a figure shows its description')
  assert.deepEqual(homeFigures({ ...input, items: [], reportItems: [] }), {}, 'nothing loaded: never a zero')
  const unknown = homeFigures({ ...input, me: {}, known: false, pending: 0 })
  assert.deepEqual([unknown.activities, unknown.mywork, unknown.bulk], [undefined, undefined, undefined], 'nobody known: no personal figures')
})
