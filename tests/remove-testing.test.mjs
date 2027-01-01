import test from 'node:test'
import assert from 'node:assert/strict'
import { pageGroups, pages, readCollapsedNav } from '../src/pages/registry.ts'
import { loadUsage, recordVisit, usageKey } from '../src/usageCounts.ts'
import { usageRows } from '../src/usageView.ts'
import { parseViews } from '../src/personalViews.ts'
import { builtInGroups, findGroup, menuGroups, onDemandGroup, pagesOfGroup, parseMenuLayout, placementOf, serializeMenuLayout } from '../src/menuLayout.ts'
import { alsoUsedBy, itemSettings, pageSettingRows, settingsCatalogue, settingsPageNames, settingsPageOf } from '../src/pageSettings.ts'
import { pagesOfFile } from '../src/gitWatch.ts'

// NAV-56 (TC-NAV-56): the Testing menu and its two pages — Planning Overview (`planover`) and Capacity vs Actual
// (`capactual`) — are removed. What an earlier version left behind (a pin, a hidden entry, a page count, a collapsed
// heading, a shared menu-layout.json naming the group `testing`) is read without an error. Synthetic data only.
const removed = ['planover', 'capactual']

test('TC-NAV-56: the registry has no Testing group and neither Planning Overview nor Capacity vs Actual (NAV-56)', () => {
  assert.equal(pages.some((page) => removed.includes(page.id) || /planning overview|capacity vs actual/i.test(page.label)), false, 'not in the registry the menu, Home, pins, Customize menu and Ctrl K are built from')
  assert.equal(pages.some((page) => page.group === 'Testing'), false, 'no page in a Testing group')
  assert.equal(pageGroups.includes('Testing'), false, 'no Testing heading')
  assert.deepEqual(pageGroups, ['Data Insights', 'My Work', 'I&D Board', 'Release Details', 'Other views', 'On-Demand', 'Documentation', 'My Playground', 'Settings'])
  assert.equal(builtInGroups.some((group) => group.id === 'testing' || group.name === 'Testing'), false, 'not a built-in group of the page builder')
  // The pages with a ⚙, their item ⚙s and the "Also used by …" lines no longer name them (SET-46, SET-50, SET-52).
  for (const id of removed) {
    assert.equal(settingsPageOf(id), null, `${id}: no page ⚙`)
    for (const table of [pageSettingRows, itemSettings, settingsPageNames]) assert.equal(Object.hasOwn(table, id), false, `${id}: no settings entry`)
  }
  for (const id of Object.keys(settingsCatalogue)) for (const page of [null, ...Object.keys(pageSettingRows)]) assert.doesNotMatch(alsoUsedBy(id, page), /Planning Overview|Capacity vs Actual/, `${id} from ${page}`)
  // The shared settings the two pages read stay for the pages that still use them.
  assert.equal(alsoUsedBy('bands', 'mydash'), 'Also used by Team Capacity.', 'Team Capacity reads the bands too (CAP-81, CAP-82)')
  assert.equal(alsoUsedBy('deductions', 'activities'), 'Also used by My dashboard and Team Capacity.')
  // A newer file in Git is no longer announced for them (GIT-18).
  assert.equal(pagesOfFile('data/planning-data.json', 'data/planning-data.json').pages.some((page) => removed.includes(page)), false)
})

test('TC-NAV-56: a stale pin, hidden entry or usage count of a removed page is left out without an error (NAV-56)', () => {
  // A person's own views as an earlier version saved them (this browser or Git): the file is read as before …
  const views = parseViews(JSON.stringify({ schema: 1, kind: 'personal-views', sections: {}, menu: { pinned: ['planover', 'health', 'capactual'], hidden: ['capactual', 'docs'] }, filters: { planover: { region: 'Example Region' } } }))
  assert.deepEqual(views.menu, { pinned: ['planover', 'health', 'capactual'], hidden: ['capactual', 'docs'] }, 'nothing is rewritten in the file')
  // … and the menu resolves each entry against the registry, so the removed pages give no pin and hide nothing.
  const known = (id) => pages.find((page) => page.id === id)
  assert.deepEqual(views.menu.pinned.flatMap((id) => known(id) ? [known(id).label] : []), ['Backlog Health'], 'the other pin shows as before')
  assert.deepEqual(views.menu.hidden.flatMap((id) => known(id) ? [known(id).label] : []), ['Tool Documentation'])
  // The page counts of NAV-45 in this browser: a count of a removed page is dropped, the others kept.
  const stored = { [usageKey]: JSON.stringify({ enabled: true, since: '2026-11-01', counts: { planover: 7, capactual: 3, board: 2 } }) }
  const storage = { getItem: (key) => stored[key] ?? null, setItem: (key, value) => { stored[key] = value }, removeItem: (key) => { delete stored[key] } }
  const usage = loadUsage(storage)
  assert.deepEqual([usage.enabled, usage.counts], [true, { board: 2 }])
  assert.deepEqual(usageRows(usage).map((row) => row.label), ['Backlogs'])
  recordVisit('planover', storage)
  assert.deepEqual(loadUsage(storage).counts, { board: 2 }, 'a visit to a removed page is not counted')
  // A Testing heading folded in an earlier version is forgotten, so Expand all sees only the headings in the menu.
  assert.deepEqual(readCollapsedNav(JSON.stringify(['Testing', 'My Work'])), ['My Work'])
})

test('TC-NAV-56: an older menu layout naming the testing group is read — the group is dropped and its page goes to Data Insights (NAV-56, PGB-98)', () => {
  const older = JSON.stringify({ schema: 1, kind: 'menu-layout',
    groups: { testing: { acceptsPages: true, owners: ['ana.costa@example.com'] }, 'g-quality': { name: 'Quality', order: 1, acceptsPages: true, owners: [] }, 'data-insights': { acceptsPages: true, owners: ['li.wei@example.com'] } },
    pages: { 'trial-page': { type: 'table', group: 'testing', order: 2, icon: '▦', owners: ['sam.example@example.com'] }, 'supplier-issues': { type: 'table-insights', group: 'g-quality', order: 1, icon: '▦', owners: [] } } })
  const layout = parseMenuLayout(older)
  assert.equal(Object.hasOwn(layout.groups, 'testing'), false, 'groups.testing is dropped')
  assert.deepEqual(Object.keys(layout.groups).sort(), ['data-insights', 'g-quality'], 'the other groups are kept')
  assert.deepEqual(layout.groups['data-insights'], { acceptsPages: true, owners: ['li.wei@example.com'] })
  assert.equal(findGroup(layout, 'testing'), undefined)
  assert.equal(menuGroups(layout).some((group) => group.name === 'Testing'), false)
  assert.equal(layout.pages['trial-page'].group, 'data-insights', 'a page of the removed group goes to Data Insights (PGB-98)')
  assert.deepEqual({ ...placementOf(layout, 'trial-page') }, { type: 'table', group: 'data-insights', order: 2, icon: '▦', owners: ['sam.example@example.com'], placed: true }, 'its type, order, icon and co-owners are kept')
  assert.equal(layout.pages['supplier-issues'].group, 'g-quality', 'the other placements are unchanged')
  const added = [{ id: 'trial-page', name: 'Trial page' }, { id: 'supplier-issues', name: 'Supplier issues' }]
  assert.deepEqual(pagesOfGroup(layout, added, 'data-insights').map((page) => page.name), ['Trial page'])
  assert.deepEqual(pagesOfGroup(layout, added, 'testing'), [])
  // Saved again, the file no longer names the group; reading that file gives the same layout.
  const saved = serializeMenuLayout(layout)
  assert.doesNotMatch(saved, /testing/i)
  assert.deepEqual(parseMenuLayout(saved), layout)
})
