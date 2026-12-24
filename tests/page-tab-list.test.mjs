import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { pageTabList } from '../src/pageTabList.ts'
import { docEntries, docPhases } from '../src/docs/list.ts'
import { designGroups, designTabs } from '../src/designTabs.ts'
import { searchByName } from '../src/adminOverview.ts'
import { filterTiles } from '../src/homeTiles.ts'
import { pages } from '../src/pages/registry.ts'

// UI-63, NAV-105: every tab of the built-in pages is found by name, and the pages with more than 7 sections have an index.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const tabsOf = (page) => pageTabList.filter((entry) => entry.page === page)

test('UI-63, NAV-105: the list of page tabs names the tabs the pages draw (TC-NAV-71)', () => {
  assert.equal(new Set(pageTabList.map((entry) => `${entry.page}:${entry.tab}`)).size, pageTabList.length, 'each tab once')
  assert.ok(pageTabList.every((entry) => pages.some((page) => page.id === entry.page && !page.hidden)))
  const capacity = read('src/pages/TeamCapacityPage.tsx'), overview = read('src/pages/DashboardPage.tsx'), pulse = read('src/pages/PulseCheckPage.tsx'), health = read('src/pages/BacklogHealthPage.tsx'), review = read('src/pages/PiReviewPage.tsx')
  const drawn = [...capacity.match(/const overviewTabs[^=]*= (\[\[.*\]\])/)[1].matchAll(/\['(\w+)', '([^']+)'\]/g)].map((m) => [m[1], m[2]])
  assert.deepEqual(tabsOf('teamcapacity').map((entry) => [entry.tab, entry.label]), [['@main', 'Team members'], ...drawn])
  for (const entry of tabsOf('overview')) assert.ok(overview.includes(`['${entry.tab}', '${entry.label}']`), entry.label)
  for (const entry of tabsOf('pulse')) assert.ok(pulse.includes(`['${entry.tab}', '${entry.label}'`) || pulse.includes(`['${entry.tab}', \`${entry.label} ·`), entry.label)
  assert.deepEqual(tabsOf('pulse').map((entry) => entry.tab), [...pulse.match(/const tabKeys: Tab\[\] = \[(.*)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]))
  for (const entry of tabsOf('health')) assert.ok(health.includes(`key: '${entry.tab}', label: '${entry.label}'`), entry.label)
  for (const entry of tabsOf('pireview')) assert.ok(review.includes(`key: '${entry.tab}', label: '${entry.label}'`), entry.label)
  assert.deepEqual(tabsOf('docs').map((entry) => entry.tab), docEntries.map((entry) => entry.file), 'every document, and the Version history')
  assert.deepEqual(readdirSync(new URL('../docs/', import.meta.url)).filter((file) => file.endsWith('.md')).sort(), docEntries.map((entry) => entry.file).filter((file) => file.endsWith('.md')).sort())
})

test('NAV-105: Search and Home find a tab by its name; Setup of PI Review needs its right (TC-NAV-71)', () => {
  const named = pageTabList.map((entry) => ({ label: entry.label, page: pages.find((page) => page.id === entry.page).label, words: entry.words ?? '' }))
  const first = (query) => { const hit = searchByName(query, named)[0]; return `${hit.page} → ${hit.label}` }
  assert.equal(first('monthly pack'), 'Pulse Check → Monthly pack')
  assert.equal(first('plan quality'), 'Team Capacity → Plan quality')
  assert.equal(first('known issues'), 'Documentation → Known issues')
  assert.equal(first('pi review setup'), 'PI Review → Setup')
  assert.deepEqual(pageTabList.filter((entry) => entry.needs).map((entry) => [entry.tab, entry.needs]), [['setup', ['pireview.setup']]])
  const link = { key: 'pulse', label: 'Pulse Check', icon: '', open: () => {}, tabs: [{ key: 'pulse:pack', label: 'Pulse Check → Monthly pack', icon: '', open: () => {} }] }
  const tile = { key: 'insights', title: 'Team Insights', detail: '', tone: 'lilac', open: () => {}, links: [link] }
  assert.deepEqual(filterTiles([tile], 'monthly pack')[0].links.map((entry) => entry.key), ['pulse:pack'])
  assert.deepEqual(filterTiles([tile], tile.links[0].label)[0].links.map((entry) => entry.key), ['pulse'], 'no tab when the search names just the page')
  assert.deepEqual(filterTiles([tile], '')[0].links.map((entry) => entry.key), ['pulse'], 'no tab without a search')
})

test('UI-63: Documentation and Design defaults have the section index — groups in order, every item in one group; no tab row (TC-UI-69)', () => {
  assert.deepEqual([...new Set(docEntries.map((entry) => entry.phase))], [...docPhases])
  assert.deepEqual(designGroups.flatMap((group) => group.keys).sort(), designTabs.map((tab) => tab.key).sort(), 'each kind in one group')
  for (const file of ['src/pages/DocsPage.tsx', 'src/components/DesignDefaultsPage.tsx']) { const code = read(file); assert.match(code, /<SectionIndex id=/); assert.doesNotMatch(code, /role="tablist"|<SectionTabs/) }
  const index = read('src/components/SectionIndex.tsx')
  assert.match(index, /const openAll = 20/)
  assert.match(index, /aria-expanded=\{open\}/); assert.match(index, /aria-current=/); assert.match(index, /type="search"/)
})
