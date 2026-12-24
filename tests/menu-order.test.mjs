import test from 'node:test'
import assert from 'node:assert/strict'
import { addGroup, builtInPagesOf, defaultGroupOrder, emptyLayout, hasGroupOrder, homeButtons, menuGroups, mergeMenuLayoutText, moveBuiltInPage, moveGroup, movePage, pagesOfGroup, parseMenuLayout, placePage, resetGroupOrder, serializeMenuLayout, setHidden } from '../src/menuLayout.ts'
import { pageListChange } from '../src/onDemand.ts'
import { otherMenuViews, toolSourceRefs } from '../src/backlogViews.ts'
import { releasePins } from '../src/releasePins.ts'

// PGB-44…PGB-47, NAV-63: the order of the menu groups and of the pages in a group (menu-layout.json), the tab pages kept
// out of a group's order, a page renamed elsewhere read again, and the Tool Validations sources under Release Details.
const names = (layout) => menuGroups(layout).map((group) => group.name)
const standard = ['Data Insights', 'My Work', 'I&D Board', 'Release Details', 'Other views', 'On-Demand', 'Data & governance']

test('PGB-44: every group moves, built-in ones too; the order is kept in menu-layout.json, read back, and a layout without it keeps the default order (TC-PGB-34)', () => {
  let layout = addGroup(emptyLayout(), 'Quality').layout
  assert.deepEqual(names(layout), ['Data Insights', 'My Work', 'I&D Board', 'Release Details', 'Other views', 'On-Demand', 'Quality', 'Data & governance', 'My Playground'], 'default: groups of your own after On-Demand; My Playground last (PGB-90)')
  assert.equal(hasGroupOrder(layout), false)
  layout = moveGroup(layout, 'my-work', -1)
  assert.deepEqual(names(layout).slice(0, 2), ['My Work', 'Data Insights'], 'a built-in group moved')
  assert.equal(hasGroupOrder(layout), true)
  layout = moveGroup(layout, 'data-governance', -1)
  assert.deepEqual(names(layout).slice(-3), ['Data & governance', 'Quality', 'My Playground'])
  assert.equal(moveGroup(layout, 'my-work', -1), layout, 'the first group does not move up')
  // Written and read back: an order on every group; built-in groups keep no name.
  const text = serializeMenuLayout(layout)
  const file = JSON.parse(text)
  assert.equal(file.groups['my-work'].order, 1)
  assert.equal(file.groups['my-work'].name, undefined)
  assert.equal(file.groups['on-demand'].acceptsPages, true, 'On-Demand keeps accepting pages')
  assert.deepEqual(names(parseMenuLayout(text)), names(layout))
  // A new group goes last (before Admin); Restore the default order takes the built-in orders out.
  const added = addGroup(layout, 'Audits').layout
  assert.equal(names(added).at(-1), 'Audits')
  assert.deepEqual(names(resetGroupOrder(added)), ['Data Insights', 'My Work', 'I&D Board', 'Release Details', 'Other views', 'On-Demand', 'Quality', 'Audits', 'Data & governance', 'My Playground'])
  assert.deepEqual(defaultGroupOrder(added).slice(0, 2), ['data-insights', 'my-work'], 'the default order, whatever was saved')
  // LIM-731: an older app version writes the built-in groups without their order — the default order comes back.
  const older = JSON.parse(text)
  for (const group of Object.values(older.groups)) if (group.name == null) delete group.order
  assert.deepEqual(names(parseMenuLayout(JSON.stringify(older))), ['Data Insights', 'My Work', 'I&D Board', 'Release Details', 'Other views', 'On-Demand', 'Quality', 'Data & governance', 'My Playground'])
  // A bad order is dropped (as any bad field).
  assert.equal(parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout', groups: { 'my-work': { order: 'first', acceptsPages: false, owners: [] } }, pages: {} })).groups['my-work'].order, undefined)
})

test('PGB-44, GIT-17: two saves that move groups are merged field by field; a save of an older app version keeps the default order; Home buttons follow the order (TC-PGB-35)', () => {
  const base = addGroup(emptyLayout(), 'Quality').layout
  const baseText = serializeMenuLayout(base)
  const mine = moveGroup(base, 'data-governance', -1)
  const theirs = placePage(base, 'audits', { group: 'on-demand' })
  const merged = parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(mine), serializeMenuLayout(theirs), true))
  assert.deepEqual(names(merged), names(mine), 'my order kept with their page')
  assert.ok(merged.pages.audits, 'their page kept')
  // The same moves merged either way round give the same order (deterministic).
  const a = moveGroup(base, 'my-work', -1), b = moveGroup(base, 'other-views', -1)
  const ab = names(parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(a), serializeMenuLayout(b), true)))
  const ba = names(parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(b), serializeMenuLayout(a), false)))
  assert.deepEqual(ab, ba)
  assert.equal(ab.length, 9)
  // An older app (no order on built-in groups) saving after my move: its file has none → default order, its change kept.
  const mineText = serializeMenuLayout(mine), older = JSON.parse(mineText)
  for (const group of Object.values(older.groups)) if (group.name == null) delete group.order
  older.groups['g-quality'].owners = ['old@example.com']
  const afterOld = parseMenuLayout(mergeMenuLayoutText(mineText, mineText, JSON.stringify(older), false))
  assert.deepEqual(names(afterOld), [...standard.slice(0, 6), 'Quality', 'Data & governance', 'My Playground'])
  assert.deepEqual(afterOld.groups['g-quality'].owners, ['old@example.com'])
  // NAV-62: the Home buttons in the order of the groups.
  let layout = placePage(placePage(base, 'x', { group: 'on-demand', home: true }), 'y', { group: 'g-quality', home: true })
  const shown = (groupId) => Object.entries(layout.pages).filter(([, place]) => place.group === groupId).map(([id]) => ({ id, name: id }))
  assert.deepEqual(homeButtons(layout, shown).map((entry) => entry.page.id), ['x', 'y'])
  layout = moveGroup(layout, 'g-quality', -1)
  assert.deepEqual(homeButtons(layout, shown).map((entry) => entry.page.id), ['y', 'x'])
})

test('PGB-45: the pages of the tool in a built-in group move among themselves (Team Capacity, Pulse Check …); the order is kept per group, unknown ids dropped (TC-PGB-36)', () => {
  const ids = (layout, group) => builtInPagesOf(layout, group).map((page) => page.id)
  assert.deepEqual(ids(emptyLayout(), 'data-insights'), ['teamcapacity', 'overview', 'pulse', 'pireview', 'people', 'risks', 'improvements', 'initiatives'])
  assert.deepEqual(ids(emptyLayout(), 'my-work'), ['mydash', 'activities', 'mywork', 'bulk', 'mypireview'])
  assert.deepEqual(ids(emptyLayout(), 'release-details'), [], 'Release Details keeps its streams A–Z (NAV-52)')
  let layout = moveBuiltInPage(emptyLayout(), 'data-insights', 'pulse', -1)
  layout = moveBuiltInPage(layout, 'data-insights', 'pulse', -1)
  assert.deepEqual(ids(layout, 'data-insights').slice(0, 3), ['pulse', 'teamcapacity', 'overview'])
  layout = moveBuiltInPage(layout, 'data-insights', 'teamcapacity', 1)
  assert.deepEqual(ids(layout, 'data-insights').slice(0, 3), ['pulse', 'overview', 'teamcapacity'])
  assert.equal(moveBuiltInPage(layout, 'data-insights', 'pulse', -1), layout, 'the first page does not move up')
  assert.equal(moveBuiltInPage(layout, 'data-insights', 'mydash', 1), layout, 'a page of another group does not move here')
  const text = serializeMenuLayout(layout)
  assert.deepEqual(JSON.parse(text).groups['data-insights'].pageOrder, ['pulse', 'overview', 'teamcapacity', 'pireview', 'people', 'risks', 'improvements', 'initiatives'])
  assert.deepEqual(ids(parseMenuLayout(text), 'data-insights'), ids(layout, 'data-insights'))
  // Unknown and foreign ids are dropped; a page missing from the order follows the ordered ones.
  const read = parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout', groups: { 'data-insights': { acceptsPages: false, owners: [], pageOrder: ['risks', 'gone', 'mydash', 'risks'] } }, pages: {} }))
  assert.deepEqual(read.groups['data-insights'].pageOrder, ['risks'])
  assert.deepEqual(ids(read, 'data-insights'), ['risks', 'teamcapacity', 'overview', 'pulse', 'pireview', 'people', 'improvements', 'initiatives'])
  // Merged with another save that changed the group's co-owners: both kept.
  const theirs = { ...emptyLayout(), groups: { 'data-insights': { acceptsPages: false, owners: ['a@example.com'] } } }
  const merged = parseMenuLayout(mergeMenuLayoutText(serializeMenuLayout(emptyLayout()), text, serializeMenuLayout(theirs), false))
  assert.deepEqual([merged.groups['data-insights'].pageOrder[0], merged.groups['data-insights'].owners], ['pulse', ['a@example.com']])
})

test('PGB-46: ↑ ↓ of an added page skip the tab pages and move a shown page past hidden ones, so every move changes the menu (TC-PGB-37)', () => {
  const pages = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'h', name: 'H' }, { id: 'c', name: 'C' }, { id: 't', name: 'T', tabOf: 'a' }, { id: 'tv', name: 'TV tab' }]
  let layout = emptyLayout()
  for (const [index, id] of ['a', 'b', 'h', 'c', 't', 'tv'].entries()) layout = placePage(layout, id, { group: 'on-demand', order: index + 1 })
  layout = setHidden(layout, 'h', true)
  const order = (next) => pagesOfGroup(next, pages.filter((page) => !page.tabOf && page.id !== 'tv'), 'on-demand').map((page) => page.id)
  const down = movePage(layout, pages, 'b', 1, ['tv'])
  assert.deepEqual(order(down), ['a', 'h', 'c', 'b'])
  assert.deepEqual(order(down).filter((id) => id !== 'h'), ['a', 'c', 'b'], 'B moved past the hidden page H: the menu changed')
  assert.equal(movePage(layout, pages, 'c', 1, ['tv']), layout, 'C is the last page: the tab pages are not slots of the group')
  assert.equal(down.pages.t.order, 5, 'a tab page keeps its place (its order is its host’s tabs)')
  assert.deepEqual(order(movePage(layout, pages, 'h', -1, ['tv'])), ['a', 'h', 'b', 'c'], 'a hidden page moves one place')
  // KB-352: a move keeps the page's rights (who may add and change rows, PGR-02, PGR-07).
  const rights = placePage(layout, 'b', { contribute: 'named', contributors: ['x@example.com'], sharedRows: true })
  const kept = movePage(rights, pages, 'b', 1, ['tv']).pages.b
  assert.deepEqual([kept.contribute, kept.contributors, kept.sharedRows], ['named', ['x@example.com'], true])
})

test('PGB-47: a page renamed elsewhere (its file moved) is read again when the folder is listed, unless it is the page in use with unsaved edits (TC-PGB-38)', () => {
  const listed = [{ id: 'a', rows: false, moved: true }, { id: 'b', rows: false }, { id: 'c', rows: false }]
  assert.deepEqual(pageListChange(['a', 'b'], listed).read.map((entry) => entry.id), ['a', 'c'])
  assert.deepEqual(pageListChange(['a', 'b'], listed, (id) => id === 'a').read.map((entry) => entry.id), ['c'])
})

test('NAV-63: the connections and Windchill exports that are Tool Validations sources are listed under Release Details, not Other views (TC-NAV-64)', () => {
  const profiles = [{ id: 'tw', reason: 'Time Writing', role: 'time-tracking', showInMenu: true }, { id: 'list', reason: 'Tool List TFS', role: 'backlog-view', showInMenu: true }, { id: 'risk', reason: 'Risk register', role: 'backlog-view', showInMenu: true }]
  const views = [{ id: 'list', name: 'Tool List TFS', readOnly: true, role: 'backlog-view', onPrem: false }, { id: 'risk', name: 'Risk register', readOnly: true, role: 'backlog-view', onPrem: false }]
  const windchill = [{ id: 'w1', name: 'Tool export', exportFile: 'a.csv' }, { id: 'w2', name: 'Supplier audit', exportFile: 'b.csv' }]
  const refs = toolSourceRefs([{ kind: 'stream' }, { kind: 'azure', ref: 'list' }, { kind: 'windchill', ref: 'w1' }, { kind: 'ondemand', ref: 'manual' }])
  assert.deepEqual(refs, { azure: ['list'], windchill: ['w1'] })
  const others = otherMenuViews(views, profiles, windchill, refs)
  assert.deepEqual([others.azure.map((view) => view.id), others.windchill.map((view) => view.id)], [['risk'], ['w2']])
  assert.deepEqual([others.tool.azure.map((view) => view.id), others.tool.windchill.map((view) => view.id)], [['list'], ['w1']])
  assert.deepEqual(otherMenuViews(views, profiles, windchill).azure.map((view) => view.id), ['list', 'risk'], 'without sources: as before')
  const pins = releasePins({ windchillViews: [], profiles, views, others, sees: () => true })
  assert.equal(pins.find((pin) => pin.id === 'view:list')?.group, 'Release Details', 'the same pin, now in Release Details')
  assert.equal(pins.find((pin) => pin.id === 'view:risk')?.group, 'Other views')
})
