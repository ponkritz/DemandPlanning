import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyPage, mergeOnDemandText, parseOnDemandPage, serializeOnDemandPage } from '../src/onDemand.ts'
import { addPageTab, addTabReason, insightTarget, insightTargets, insightsTabName, maxPageTabs, movePageTab, orphanTabs, parsePageTabs, removePageTab, renamePageTab, restoreTabs, tabNameProblem, tabPageName, tabsListProblem, tabsReason } from '../src/pageTabs.ts'
import { builtinDashboardId, builtinInsightsReason, builtinSource, teamCapacityDataset } from '../src/builtinInsights.ts'
import { mergeDashboardText, parseDashboard, serializeDashboard } from '../src/dashboardPages.ts'
import { gitRequestMs, isGitTimeout, isNetworkFailure, withTimeLimit } from '../src/gitStorage.ts'
import { saveFailureText, retryTransient } from '../src/gitSaveQueue.ts'
import { emptyLayout, placePage } from '../src/menuLayout.ts'
import { serializeHead, headOf } from '../src/rowFiles.ts'

// PGB-32…PGB-39 (TC-PGB-24…TC-PGB-30, TC-GIT-45): tabs and insights of an existing page, the Add page pop-up never left busy, the
// GitHub request time limit (GIT-46) and the Insights of Team Capacity. Synthetic data only.
const host = () => ({ ...emptyPage('supplier-issues', 'Supplier issues'), columns: [{ id: 'c1', name: 'Category', type: 'dropdown', options: ['Scrap'], required: false }], rows: [{ id: 'r1', key: 'SUPPLIER-261203-AAAA', seq: 1, cells: { c1: 'Scrap' } }] })
const viewer = (over = {}) => ({ email: 'owner@example.com', can: () => false, readOnly: false, manager: false, ...over })
const git = { connected: true, readOnly: false, isSample: false }

test('PGB-37: a page without tabs is written byte for byte as before; tabs and tabOf round trip through the page file (TC-PGB-28)', () => {
  const plain = serializeOnDemandPage(host())
  assert.equal(plain.includes('"tabs"'), false)
  assert.equal(plain.includes('"tabOf"'), false)
  const old = JSON.parse(plain)
  assert.deepEqual(parseOnDemandPage(JSON.stringify(old), 'supplier-issues').tabs, undefined, 'an old page file without tabs loads without tabs')
  const withTabs = { ...host(), tabs: [{ id: 'supplier-issues-notes', name: 'Notes' }, { id: 'supplier-issues-insights', name: 'Insights' }] }
  const text = serializeOnDemandPage(withTabs)
  const read = parseOnDemandPage(text, 'supplier-issues')
  assert.deepEqual(read.tabs, withTabs.tabs)
  assert.equal(serializeOnDemandPage(read), text, 'the same text again')
  const tab = { ...emptyPage('supplier-issues-notes', 'Supplier issues · Notes'), tabOf: 'supplier-issues' }
  assert.equal(parseOnDemandPage(serializeOnDemandPage(tab), 'supplier-issues-notes').tabOf, 'supplier-issues')
  // A query page keeps them too.
  const query = { ...emptyPage('open-defects', 'Open defects', '', { kind: 'query', query: { id: 'q1', name: 'Open defects', server: 'https://dev.azure.com/example', project: 'DHP', queryId: '0f8a3c1e-2b4d-4e6f-8a9b-1c2d3e4f5a6b' } }), tabs: [{ id: 'open-defects-charts', name: 'Charts' }] }
  assert.deepEqual(parseOnDemandPage(serializeOnDemandPage(query), 'open-defects').tabs, query.tabs)
  // A row-file page's head (page.json) holds them, and a change of them is a change of the head.
  assert.deepEqual(JSON.parse(serializeHead({ ...withTabs, storage: 'rows' })).tabs, withTabs.tabs)
  assert.notDeepEqual(headOf(host()), headOf(withTabs))
})

test('PGB-37: the tabs are validated when the file is read — bad ids, repeats, the page itself, at most 8; tabOf not itself (TC-PGB-28)', () => {
  const tabs = parsePageTabs([{ id: 'a-tab', name: ' Notes  here ' }, { id: 'a-tab', name: 'Again' }, { id: 'B', name: 'Upper' }, { id: 'self', name: 'Self' }, { id: 'other', name: 'notes here' }, { id: 'x', name: '' }, 'junk', null], 'self')
  assert.deepEqual(tabs, [{ id: 'a-tab', name: 'Notes here' }])
  assert.equal(parsePageTabs(Array.from({ length: 12 }, (_, index) => ({ id: `t${index}`, name: `Tab ${index}` })), 'self').length, maxPageTabs)
  const page = parseOnDemandPage(JSON.stringify({ ...JSON.parse(serializeOnDemandPage(host())), tabOf: 'supplier-issues', tabs: 'not a list' }), 'supplier-issues')
  assert.equal(page.tabOf, undefined)
  assert.equal(page.tabs, undefined)
})

test('PGB-37, PGB-38: two saves of the tabs merge by id, the order of the save that changed it; an older app that drops the field does not keep the tabs (TC-PGB-28, TC-PGB-29)', () => {
  const base = serializeOnDemandPage({ ...host(), tabs: [{ id: 'notes', name: 'Notes' }] })
  const mine = serializeOnDemandPage({ ...host(), tabs: [{ id: 'notes', name: 'Notes' }, { id: 'charts', name: 'Charts' }] })
  const theirs = serializeOnDemandPage({ ...host(), tabs: [{ id: 'notes', name: 'Remarks' }] })
  assert.deepEqual(parseOnDemandPage(mergeOnDemandText(base, mine, theirs, true)).tabs, [{ id: 'notes', name: 'Remarks' }, { id: 'charts', name: 'Charts' }])
  // An older version reads the file without the field and saves it without it: the list is gone from the host…
  const older = JSON.parse(base); delete older.tabs
  assert.equal(parseOnDemandPage(mergeOnDemandText(base, `${JSON.stringify(older)}\n`, base, true)).tabs, undefined)
  // …but the tab page still names its host (PGB-38): the new app finds it and puts it back.
  const pages = [{ id: 'notes', name: 'Supplier issues · Notes', tabOf: 'supplier-issues' }, { id: 'other', name: 'Other', tabOf: 'elsewhere' }]
  const orphans = orphanTabs(pages, 'supplier-issues', [], 'Supplier issues')
  assert.deepEqual(orphans, [{ id: 'notes', name: 'Notes' }])
  assert.deepEqual(orphanTabs(pages, 'supplier-issues', [{ id: 'notes', name: 'Notes' }], 'Supplier issues'), [])
  assert.deepEqual(restoreTabs([{ id: 'later', name: 'Notes' }], orphans, 'Supplier issues'), [{ id: 'later', name: 'Notes' }, { id: 'notes', name: 'Notes 2' }])
})

test('PGB-34, PGB-35: tab names unique on the page (and not the page’s own), add / rename / move / remove (TC-PGB-26)', () => {
  const tabs = [{ id: 'a', name: 'Notes' }, { id: 'b', name: 'Charts' }]
  assert.equal(tabNameProblem(tabs, '', 'Supplier issues'), 'Give the tab a name.')
  assert.match(tabNameProblem(tabs, ' notes ', 'Supplier issues'), /already a tab named “notes” on Supplier issues/)
  assert.match(tabNameProblem(tabs, 'SUPPLIER issues', 'Supplier issues'), /already a tab/)
  assert.match(tabNameProblem(tabs, 'x'.repeat(41), 'Supplier issues'), /at most 40/)
  assert.equal(tabNameProblem(tabs, 'Notes', 'Supplier issues', 'a'), '', 'its own name when renamed')
  assert.deepEqual(addPageTab(tabs, { id: 'c', name: ' Plan ' }), [...tabs, { id: 'c', name: 'Plan' }])
  assert.deepEqual(renamePageTab(tabs, 'b', 'Graphs'), [{ id: 'a', name: 'Notes' }, { id: 'b', name: 'Graphs' }])
  assert.deepEqual(movePageTab(tabs, 'b', -1), [{ id: 'b', name: 'Charts' }, { id: 'a', name: 'Notes' }])
  assert.deepEqual(movePageTab(tabs, 'a', -1), tabs, 'the first stays first')
  assert.deepEqual(removePageTab(tabs, 'a'), [{ id: 'b', name: 'Charts' }])
  assert.match(tabsListProblem([{ id: 'a', name: 'X' }, { id: 'b', name: 'x' }], 'P'), /already a tab/)
  assert.match(addTabReason(Array.from({ length: maxPageTabs }, (_, index) => ({ id: `t${index}`, name: `T${index}` }))), /at most 8 tabs/)
  assert.equal(tabPageName('Supplier issues', 'Notes'), 'Supplier issues · Notes')
})

test('PGB-33: who may change a page’s tabs and insights — the page’s setup right, a dashboard’s build right; never a tab, a sample or without Git (TC-PGB-25)', () => {
  let layout = placePage(emptyLayout(), 'supplier-issues', { type: 'table', group: 'on-demand', owners: ['owner@example.com'] })
  layout = placePage(layout, 'quality', { type: 'dashboard', group: 'on-demand', owners: [] })
  const page = { id: 'supplier-issues', name: 'Supplier issues' }
  assert.equal(tabsReason(viewer(), layout, git, page), '', 'a page co-owner')
  assert.match(tabsReason(viewer({ email: 'someone@example.com' }), layout, git, page), /Set up On-Demand pages/)
  assert.equal(tabsReason(viewer({ email: '', can: (action) => action === 'ondemand.setup' }), layout, git, page), '')
  assert.match(tabsReason(viewer({ email: '', can: (action) => action === 'ondemand.setup' }), layout, git, { id: 'quality', name: 'Quality' }), /Build On-Demand Dashboards/)
  assert.equal(tabsReason(viewer({ email: '', can: (action) => action === 'dashboards.build' }), layout, git, { id: 'quality', name: 'Quality' }), '')
  assert.match(tabsReason(viewer(), layout, git, { ...page, tabOf: 'other' }), /cannot have tabs/)
  assert.match(tabsReason(viewer(), layout, git, { ...page, sample: true }), /Live/)
  assert.match(tabsReason(viewer(), layout, { ...git, connected: false }, page), /Connect Git storage/)
  assert.match(tabsReason(viewer({ readOnly: true }), layout, git, page), /Set up On-Demand pages/)
})

test('PGB-36: Add insights offers the pages the viewer may change and says where the insights go (TC-PGB-27)', () => {
  let layout = placePage(emptyLayout(), 'supplier-issues', { type: 'table', group: 'on-demand', owners: ['owner@example.com'] })
  layout = placePage(layout, 'quality', { type: 'dashboard', group: 'on-demand', owners: ['owner@example.com'] })
  layout = placePage(layout, 'conq', { type: 'table-insights', group: 'on-demand', owners: ['owner@example.com'] })
  layout = placePage(layout, 'hidden-one', { type: 'table', group: 'on-demand', owners: ['owner@example.com'], hidden: true })
  layout = placePage(layout, 'conq-board', { type: 'dashboard', group: 'on-demand', owners: [], hidden: true })
  layout = placePage(layout, 'not-mine', { type: 'table', group: 'on-demand', owners: [] })
  const pages = [{ id: 'supplier-issues', name: 'Supplier issues' }, { id: 'quality', name: 'Quality' }, { id: 'conq', name: 'CoNQ', tabs: [{ id: 'conq-board', name: 'Board' }] }, { id: 'hidden-one', name: 'Hidden' }, { id: 'conq-board', name: 'CoNQ · Board', tabOf: 'conq' }, { id: 'not-mine', name: 'Not mine' }]
  const targets = insightTargets(pages, layout, (page) => !tabsReason(viewer(), layout, git, page))
  assert.deepEqual(targets.map((target) => [target.name, target.dashboard, target.tab, target.newTab]), [['CoNQ', 'conq-board', 'Board', false], ['Quality', 'quality', '', false], ['Supplier issues', '', 'Insights', true]])
  assert.equal(insightTarget({ id: 'conq', name: 'CoNQ' }, layout, pages).tab, 'Insights 2', 'a Table + Insights page has its own Insights tab')
  assert.equal(insightsTabName([{ id: 'a', name: 'insights' }], 'table'), 'Insights 2')
})

test('PGB-39: Team Capacity’s rows as a data source, its builders, its file; a dashboard file keeps blocks over it (TC-PGB-30)', () => {
  const dataset = teamCapacityDataset([
    { name: 'Alex Example', role: 'Developer', region: 'Europe', planStatus: 'Balanced', actualStatus: 'Capacity', grossHours: 160, ptoHours: 8, leaveHours: 0, holidayHours: 8, sharedHours: 10, capacityHours: 134, plannedHours: 120, actualHours: 100, remainingHours: 14 },
    { name: 'Sam Sample', planStatus: 'Capacity', actualStatus: 'No capacity', grossHours: 160, ptoHours: 0, leaveHours: 0, holidayHours: 0, sharedHours: 0, capacityHours: 0, plannedHours: 0, actualHours: 0, remainingHours: 0 },
  ], 'December 2026')
  assert.equal(dataset.key, 'builtin:teamcapacity')
  assert.deepEqual(dataset.page.columns.map((column) => column.name).slice(0, 6), ['Team member', 'Role', 'Region', 'Plan status', 'Actual status', 'Full capacity (h)'])
  assert.deepEqual(dataset.page.rows[0].cells, { member: 'Alex Example', role: 'Developer', region: 'Europe', status: 'Balanced', actualStatus: 'Capacity', gross: '160', pto: '8', leave: '0', holiday: '8', deductions: '10', available: '134', planned: '120', gap: '14', actual: '100', planUtil: '89.55', actualUtil: '74.63' })
  assert.equal(dataset.page.rows[1].cells.planUtil, '', 'no utilization without capacity')
  assert.deepEqual(dataset.page.columns.find((column) => column.id === 'status').options, ['Balanced', 'Capacity'])
  assert.deepEqual(dataset.page.columns.find((column) => column.id === 'actualStatus').options, ['Capacity', 'No capacity'], 'CAP-84: the Actual status beside the Plan status')
  assert.equal(builtinDashboardId('teamcapacity'), 'builtin-teamcapacity')
  assert.equal(builtinInsightsReason(viewer({ manager: true }), git, 'teamcapacity'), '')
  assert.equal(builtinInsightsReason(viewer({ can: (action) => action === 'dashboards.build' }), git, 'teamcapacity'), '')
  assert.match(builtinInsightsReason(viewer(), git, 'teamcapacity'), /Only the Tool Owner/)
  assert.match(builtinInsightsReason(viewer({ manager: true, viewingAs: true }), git, 'teamcapacity'), /View as/)
  assert.match(builtinInsightsReason(viewer({ manager: true }), { ...git, isSample: true }, 'teamcapacity'), /Synthetic/)
  const file = { schema: 1, kind: 'dashboard', id: 'builtin-teamcapacity', tabs: [], filters: [], blocks: [{ id: 'b1', title: 'Planned by member', type: 'bar', source: builtinSource('teamcapacity'), category: 'member', measure: 'sum', value: 'planned', sort: 'value', filters: [], period: '', tab: '', options: { grid: { x: 6, y: 0, w: 6, h: 8 } } }] }
  const parsed = parseDashboard(JSON.stringify(file), 'builtin-teamcapacity')
  assert.deepEqual(parsed.dropped, [])
  const text = serializeDashboard(parsed.dashboard)
  const moved = serializeDashboard({ ...parsed.dashboard, blocks: [{ ...parsed.dashboard.blocks[0], options: { grid: { x: 0, y: 0, w: 12, h: 8 } } }] })
  assert.deepEqual(parseDashboard(mergeDashboardText(text, moved, text, true)).dashboard.blocks[0].options.grid, { x: 0, y: 0, w: 12, h: 8 }, 'a move is kept through the merged save')
})

test('GIT-46: a GitHub request without an answer is given up after the time limit and reported in plain words (TC-GIT-45)', async () => {
  assert.equal(gitRequestMs, 120_000)
  // AbortSignal.timeout does not keep Node's event loop alive: a timer does while the test waits.
  const alive = setInterval(() => undefined, 1000)
  try {
  const hanging = (input, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)))
  const limited = withTimeLimit(hanging, 30)
  const failure = await limited('https://api.github.com/repos/example/storage/contents/x.json', {}).then(() => null, (error) => error)
  assert.equal(isGitTimeout(failure), true)
  assert.equal(isNetworkFailure(failure), true, 'a timeout is a network failure of GIT-27: tried once more')
  assert.match(saveFailureText(failure, 'menu-layout.json'), /^GitHub did not answer within 2 minutes \(network, VPN or proxy\): menu-layout.json is not saved\. Your change is kept here/)
  let runs = 0
  await assert.rejects(retryTransient(() => { runs++; return limited('https://api.github.com/x', {}) }, 'menu-layout.json', 0, () => 1), /did not answer within 2 minutes/)
  assert.equal(runs, 2, 'tried once more by itself')
  // A request with its own signal keeps it.
  const own = new AbortController()
  let seen = null
  await withTimeLimit((input, init) => { seen = init.signal; return Promise.resolve(new Response('{}')) }, 30)('https://api.github.com/x', { signal: own.signal })
  assert.equal(seen, own.signal)
  } finally { clearInterval(alive) }
})
