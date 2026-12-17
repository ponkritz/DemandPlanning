import test from 'node:test'
import assert from 'node:assert/strict'
import { addMyTabReason, emptyMyDashboard, maxMyBlocks, maxMyTabs, moveBlock, myBlankBlock, myDashboardKey, myOpenTabKey, myTabKey, myTabNameProblem, myTabOut, myTabsKey, myTabsOut, openTabOf, overviewTab, parseMyTab, parseMyTabs, removeMyTab, renameMyTab, moveMyTab, withBlock, withMyTab, limitToMe } from '../src/myDashboard.ts'
import { azureWorkFields, azureWorkSource, fieldsDataset } from '../src/dashboardSources.ts'
import { emptyViews, parseViews, serializeViews, withDefaults } from '../src/personalViews.ts'

// MYD-41…MYD-44: tabs of the person's own on My dashboard, with blocks ("Insights") on each, kept only with their own
// personal views — never in the shared defaults.
const work = fieldsDataset(azureWorkSource, 'Azure DevOps work', 'k', 'n', azureWorkFields, [])
const bar = { ...myBlankBlock(work, 'b1', 'bar'), title: 'Work by state', category: 'aw-state' }

test('MYD-41, MYD-43: tabs are added, renamed, moved and removed; names unique, not Overview; at most 8 of my own (TC-MYD-24)', () => {
  let tabs = withMyTab([], { id: 'tq1', name: '  Quality   work ' })
  tabs = withMyTab(tabs, { id: 'tq2', name: 'Releases' })
  assert.deepEqual(tabs, [{ id: 'tq1', name: 'Quality work' }, { id: 'tq2', name: 'Releases' }])
  assert.match(myTabNameProblem(tabs, 'releases'), /already a tab named “releases” on My dashboard/)
  assert.match(myTabNameProblem(tabs, 'Overview'), /already a tab named/)
  assert.equal(myTabNameProblem(tabs, 'Releases', 'tq2'), '', 'its own name when renamed')
  assert.match(myTabNameProblem(tabs, ' '), /Give the tab a name/)
  assert.throws(() => withMyTab(tabs, { id: 'tq3', name: 'releases' }), /already a tab/)
  assert.deepEqual(renameMyTab(tabs, 'tq2', 'Counts').map((tab) => tab.name), ['Quality work', 'Counts'])
  assert.deepEqual(moveMyTab(tabs, 'tq2', -1).map((tab) => tab.id), ['tq2', 'tq1'])
  assert.deepEqual(removeMyTab(tabs, 'tq1').map((tab) => tab.id), ['tq2'])
  // The cap: 8 tabs of my own (the cap of a page's tabs, PGB-34), Overview not counted.
  const full = Array.from({ length: maxMyTabs }, (_, at) => ({ id: `t${at}`, name: `Tab ${at}` }))
  assert.equal(maxMyTabs, 8)
  assert.match(addMyTabReason(full), /at most 8 tabs of your own/)
  assert.throws(() => withMyTab(full, { id: 'tx', name: 'One more' }), /at most 8/)
  // Read back: bad ids, repeated ids or names, Overview and more than 8 are dropped.
  assert.deepEqual(parseMyTabs({ tabs: [{ id: 'ta', name: 'A' }, { id: 'ta', name: 'B' }, { id: 'tb', name: 'a' }, { id: 'Bad id!', name: 'C' }, { id: 'tc', name: 'overview' }, { id: 'td', name: '' }] }), [{ id: 'ta', name: 'A' }])
  assert.deepEqual(parseMyTabs({ tabs: [...full, { id: 'tz', name: 'Ninth' }] }).length, 8)
  assert.deepEqual(parseMyTabs('nonsense'), [])
  // The tab that opens: the last one opened while it is there, else Overview.
  assert.equal(openTabOf('tq2', tabs), 'tq2')
  assert.equal(openTabOf('gone', tabs), overviewTab)
  assert.equal(openTabOf(undefined, []), overviewTab)
})

test('MYD-42, MYD-44: a tab\'s blocks are kept as my own personal views entries, read back, capped; the shared defaults never carry them; an older app version keeps them (TC-MYD-24, TC-MYD-25)', () => {
  const tab = withBlock(emptyMyDashboard(), bar)
  const views = parseViews(serializeViews({ ...emptyViews(), filters: { [myTabsKey]: myTabsOut([{ id: 'tq1', name: 'Quality' }]), [myTabKey('tq1')]: myTabOut(tab), [myOpenTabKey]: 'tq1' } }))
  assert.deepEqual(parseMyTabs(views.filters[myTabsKey]), [{ id: 'tq1', name: 'Quality' }])
  assert.deepEqual(parseMyTab(views.filters[myTabKey('tq1')]).dashboard.blocks.map((block) => [block.id, block.title]), [['b1', 'Work by state']])
  assert.equal(openTabOf(views.filters[myOpenTabKey], parseMyTabs(views.filters[myTabsKey])), 'tq1')
  assert.equal(myTabKey('tq1'), 'my-dashboard-tab:tq1')
  assert.deepEqual(Object.keys(myTabOut(withBlock(emptyMyDashboard(), bar))), ['blocks'], 'no sizes of sections, no person')
  // The cap of a tab: 20 blocks, as My dashboard's own.
  const twenty = Array.from({ length: maxMyBlocks }, (_, at) => ({ ...bar, id: `b${at}` })).reduce((dash, block) => withBlock(dash, block), emptyMyDashboard())
  assert.throws(() => withBlock(twenty, { ...bar, id: 'one-more' }), /at most 20 blocks/)
  assert.deepEqual(moveBlock(withBlock(tab, { ...bar, id: 'b2' }), 'b2', -1).blocks.map((block) => block.id), ['b2', 'b1'])
  // Use as default for everyone writes sections and menu only (MYD-09): a planted default tab never shows for me, and
  // the page reads only my own entries (ownFilter) — the defaults' entries are not mine.
  const defaults = { ...emptyViews(), filters: { [myTabsKey]: myTabsOut([{ id: 'tplanted', name: 'Planted' }]), [myTabKey('tplanted')]: myTabOut(tab) } }
  assert.deepEqual(parseMyTabs(withDefaults(views, defaults).filters[myTabsKey]), [{ id: 'tq1', name: 'Quality' }], 'mine wins over a default')
  assert.deepEqual(parseMyTabs(emptyViews().filters[myTabsKey]), [], 'no own entry: no tabs, whatever the defaults hold')
  // An older app version knows only `my-dashboard`: it writes that entry and keeps the others as they are.
  const older = parseViews(serializeViews({ ...views, filters: { ...views.filters, [myDashboardKey]: { blocks: [], sizes: {} } } }))
  assert.deepEqual(parseMyTabs(older.filters[myTabsKey]), [{ id: 'tq1', name: 'Quality' }])
})

test('MYD-42, MYD-37: blocks on a tab follow Assigned to = Me like Overview\'s (TC-MYD-24)', () => {
  const rows = [['#1', 'Ana Costa'], ['#2', 'Ben Okafor']].map(([id, who]) => ({ key: id, cells: { 'aw-id': id, 'aw-assigned': who } }))
  const entry = { dataset: fieldsDataset(azureWorkSource, 'Azure DevOps work', 'k', 'n', azureWorkFields, rows), kind: 'k' }
  assert.deepEqual(limitToMe([entry], { email: 'ben.okafor@example.com' }, [])[0].dataset.page.rows.map((row) => row.cells['aw-id']), ['#2'])
})
