import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { emptyPlayground, migrateMyViews, myViewPage, parsePlayground, planMigration, playgroundPath, privateDashboardReason, privatePagesInOrder, serializePlayground, withPage, withoutPage } from '../src/playground.ts'
import { addPageReason, emptyLayout, groupsForAdding, hasGroupOrder, menuGroups, mergeMenuLayoutText, moveGroup, moveReason, parseMenuLayout, placementOf, playgroundGroup, removableBuiltIn, removeGroupReason, renameGroup, serializeMenuLayout, setGroupSettings, viewAsPlaygroundReason } from '../src/menuLayout.ts'
import { emptyPage } from '../src/onDemand.ts'

// My Playground (PGB-90…PGB-97): each person's own private pages in my-playground/<email>.json, the migration of My
// views (SET-17) and the built-in group in the shared menu layout. Synthetic data only.
const viewer = (over = {}) => ({ email: 'ana@example.com', can: () => false, readOnly: false, manager: false, ...over })
const myView = (id, name, query = "SELECT [System.Id] FROM WorkItems WHERE [System.State] <> 'Closed'") => ({ id, url: 'https://dev.azure.com/example/Project%20A', reason: name, viewName: name, role: 'reference', query, mine: true })

test('PGB-91: the file is named from the work email, read strictly and written in a stable order (TC-PGB-45)', () => {
  assert.equal(playgroundPath(' Ana.Costa@Example.com '), 'my-playground/ana.costa@example.com.json')
  assert.equal(playgroundPath('not an email'), '', 'no work email, no file')
  assert.equal(playgroundPath('a/../b@example.com'), 'my-playground/a___b@example.com.json', 'no folder can be named')
  let file = withPage(emptyPlayground(), emptyPage('mine-notes', 'Notes'), { type: 'table', icon: '★' })
  file = withPage(file, emptyPage('mine-audits', 'Audits'))
  const text = serializePlayground(file)
  const back = parsePlayground(text)
  assert.deepEqual(back.problems, [])
  assert.deepEqual(privatePagesInOrder(back.file).map((page) => page.name), ['Notes', 'Audits'], 'in the order they were added')
  assert.deepEqual(back.file.placements['mine-notes'], { type: 'table', icon: '★', order: 1 })
  assert.equal(serializePlayground(back.file), text, 'the same file writes the same text')
  // Hostile or broken input: a page the On-Demand parser refuses is left out and named; unknown types, icons and ids dropped.
  const hostile = JSON.stringify({ schema: 1, kind: 'my-playground', pages: [{ id: '../x', kind: 'on-demand-page' }, { schema: 1, kind: 'nope', id: 'mine-bad' }, JSON.parse(serializePlayground(file)).pages[0]], placements: { 'mine-audits': { type: 'dashboard', icon: '<script>', order: -5 } }, migrated: ['ok-id', '../bad', 'ok-id'], extra: 'dropped' })
  const read = parsePlayground(hostile)
  assert.deepEqual(read.file.pages.map((page) => page.id), ['mine-audits'])
  assert.equal(read.problems.length, 2)
  assert.deepEqual(read.file.placements['mine-audits'], { type: 'table-insights', icon: '▦', order: 0 }, 'a dashboard is never a private page; the icon from the fixed set')
  assert.deepEqual(read.file.migrated, ['ok-id'])
  assert.throws(() => parsePlayground('{"schema":1,"kind":"menu-layout"}'), /not a playground/)
  assert.throws(() => withPage(file, emptyPage('mine-x', 'X'), { type: 'dashboard' }), (error) => error.message === privateDashboardReason)
  assert.deepEqual(withoutPage(file, 'mine-notes').pages.map((page) => page.id), ['mine-audits'])
})

test('PGB-94: My views become private Table (Query) pages with the same names and queries — once, never twice (TC-PGB-46)', () => {
  const views = [myView('my-a1', 'My open bugs'), myView('my-b2', 'Team queue'), { ...myView('shared-1', 'Shared'), mine: false }]
  const first = planMigration(emptyPlayground(), views, ['team-queue'])
  assert.deepEqual(first.added, ['my-a1', 'my-b2'], 'only the views of your own')
  assert.deepEqual(first.remove, ['my-a1', 'my-b2'])
  assert.deepEqual(first.file.pages.map((page) => page.name), ['My open bugs', 'Team queue'])
  const page = first.file.pages[0]
  assert.deepEqual(page.source, { kind: 'query', wiql: { name: 'My open bugs', server: 'https://dev.azure.com/example', project: 'Project A', text: "SELECT [System.Id] FROM WorkItems WHERE [System.State] <> 'Closed'" } })
  assert.equal(first.file.placements[page.id].type, 'table')
  assert.ok(first.file.pages.every((entry) => entry.id.startsWith('mine-')), 'a private page id never takes a shared one')
  // Idempotent: the same views again (a reload, a second computer, a delete that failed) add nothing.
  const again = planMigration(first.file, views)
  assert.equal(again.changed, false)
  assert.deepEqual(again.added, [])
  assert.deepEqual(again.remove, ['my-a1', 'my-b2'], 'they are only deleted here')
  assert.equal(serializePlayground(again.file), serializePlayground(first.file))
  // A page deleted later by its owner is not brought back by its old view.
  const deleted = planMigration(withoutPage(first.file, page.id), views)
  assert.equal(deleted.file.pages.length, 1)
  // An on-prem view keeps its server; a query the page cannot run is kept as written and the page says why.
  const onPrem = myViewPage({ id: 'my-op', url: 'https://tfs.example.com/tfs/Coll/Proj', baseUrl: 'https://tfs.example.com/tfs/Coll', reason: 'Old', query: 'SELECT [System.Id] FROM WorkItems ASOF \'2026-01-01\'' }, [])
  assert.equal(onPrem.source.kind, 'invalid')
  assert.equal(onPrem.source.keep.wiql.server, 'https://tfs.example.com/tfs/Coll')
  assert.equal(onPrem.source.keep.wiql.project, 'Proj')
  assert.match(onPrem.source.keep.wiql.text, /ASOF/)
})

test('PGB-94: a move that fails half way loses nothing — the views stay until the pages are written, and a second run never duplicates (TC-PGB-46)', async () => {
  const views = [myView('my-a1', 'My open bugs'), myView('my-b2', 'Team queue')]
  let stored = { text: null, sha: null }, writes = 0
  const here = new Set(views.map((view) => view.id))
  const io = (over = {}) => ({ read: async () => stored, write: async (text) => { writes++; stored = { text, sha: `v${writes}` }; return { sha: stored.sha } }, remove: (id) => { here.delete(id) }, ...over })
  // 1. The write fails: nothing deleted here, nothing in Git.
  await assert.rejects(migrateMyViews(io({ write: async () => { throw new Error('network down') } }), views, [], 'ana@example.com'), /network down/)
  assert.equal(here.size, 2)
  assert.equal(stored.text, null)
  // 2. The read fails: the same.
  await assert.rejects(migrateMyViews(io({ read: async () => { throw new Error('no access') } }), views, [], 'ana@example.com'), /no access/)
  assert.equal(here.size, 2)
  // 3. Written, but the second delete fails: that view stays here and is not added again next time.
  let calls = 0
  const done = await migrateMyViews(io({ remove: (id) => { if (++calls === 2) throw new Error('blocked'); here.delete(id) } }), views, [], 'ana@example.com')
  assert.deepEqual(done.added, ['my-a1', 'my-b2'])
  assert.deepEqual(done.kept, ['my-b2'])
  assert.deepEqual([...here], ['my-b2'])
  assert.equal(writes, 1)
  const next = await migrateMyViews(io(), views.filter((view) => here.has(view.id)), [], 'ana@example.com')
  assert.deepEqual(next.added, [])
  assert.equal(writes, 1, 'nothing written again')
  assert.equal(here.size, 0)
  assert.equal(parsePlayground(stored.text).file.pages.length, 2, 'two pages, never four')
  assert.deepEqual(parsePlayground(stored.text).file.migrated, ['my-a1', 'my-b2'])
})

test('PGB-90, PGB-93, PGB-97: My Playground in the shared menu — for everyone, last before Admin, renamed, moved, never removed, never a shared page (TC-PGB-47)', () => {
  const layout = emptyLayout()
  assert.equal(menuGroups(layout).at(-1).id, playgroundGroup, 'last (Admin is after it)')
  assert.equal(addPageReason(viewer(), layout, playgroundGroup), '', 'any person adds a page of their own')
  assert.equal(addPageReason(viewer({ readOnly: true }), layout, playgroundGroup), '', 'also before the roles file is read')
  assert.equal(addPageReason(viewer({ viewingAs: true, readOnly: true }), layout, playgroundGroup), viewAsPlaygroundReason)
  assert.ok(groupsForAdding(viewer(), layout).some((group) => group.id === playgroundGroup))
  assert.equal(removableBuiltIn(playgroundGroup), false)
  assert.match(removeGroupReason(layout, playgroundGroup, []), /cannot be removed/)
  // Renamed by the Tool Owner: the name is kept in the file and survives a merge; empty is the default again.
  const renamed = renameGroup(layout, playgroundGroup, 'Sandbox')
  assert.equal(menuGroups(renamed).find((group) => group.id === playgroundGroup).name, 'Sandbox')
  const text = serializeMenuLayout(renamed)
  assert.equal(JSON.parse(text).groups[playgroundGroup].label, 'Sandbox')
  assert.equal(menuGroups(parseMenuLayout(text)).find((group) => group.id === playgroundGroup).name, 'Sandbox')
  assert.equal(menuGroups(parseMenuLayout(mergeMenuLayoutText(serializeMenuLayout(layout), text, serializeMenuLayout(moveGroup(layout, 'my-work', -1)), true))).find((group) => group.id === playgroundGroup).name, 'Sandbox', 'kept in a merged save')
  assert.equal(menuGroups(renameGroup(renamed, playgroundGroup, '')).find((group) => group.id === playgroundGroup).name, 'My Playground')
  assert.throws(() => renameGroup(layout, playgroundGroup, 'My Work'), /already a group/)
  assert.equal(setGroupSettings(layout, playgroundGroup, { acceptsPages: false, owners: ['x@example.com'] }), layout, 'no settings, no co-owners')
  assert.deepEqual(parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout', groups: { [playgroundGroup]: { acceptsPages: false, owners: ['x@example.com'] } }, pages: {} })).groups[playgroundGroup], { acceptsPages: true, owners: [] })
  // ↑ ↓: it moves like any group.
  const up = moveGroup(layout, playgroundGroup, -1)
  assert.equal(menuGroups(up).at(-1).id, 'data-governance')
  // A layout saved with an order of every group before My Playground existed keeps that order (it goes last).
  const older = { schema: 1, kind: 'menu-layout', groups: Object.fromEntries(['my-work', 'data-insights', 'i-d-board', 'release-details', 'other-views', 'on-demand', 'data-governance'].map((id, index) => [id, { order: index + 1, acceptsPages: id === 'on-demand', owners: [] }])), pages: {} }
  const parsed = parseMenuLayout(JSON.stringify(older))
  assert.equal(hasGroupOrder(parsed), true)
  assert.deepEqual(menuGroups(parsed).map((group) => group.id), ['my-work', 'data-insights', 'i-d-board', 'release-details', 'other-views', 'on-demand', 'data-governance', playgroundGroup])
  // PGB-97: a shared page placed in My Playground (by hand or an older app) shows in On-Demand; none is moved there.
  const hand = parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { audits: { type: 'table', group: playgroundGroup, order: 1, icon: '▦', owners: [] } } }))
  assert.equal(placementOf(hand, 'audits').group, 'on-demand')
  assert.match(moveReason(viewer({ manager: true }), hand, 'audits', playgroundGroup), /each person’s own pages only/)
})

test('PGB-90: the sidebar, App and Add page use the private store for My Playground only (TC-PGB-47)', () => {
  const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const sidebar = read('AppSidebar.tsx'), app = read('App.tsx'), dialogs = read('AppPageDialogs.tsx'), hook = read('usePlayground.ts')
  assert.match(sidebar, /groupIdOf\(group\) === playgroundGroup \? \[\{ key: 'playground'/)
  assert.match(sidebar, /Add page<\/button>/)
  assert.match(app, /onDemand=\{privateOpen \? playground\.store : onDemand\} menu=\{privateOpen \? playground\.menu : menu\}/)
  assert.match(dialogs, /input\.group === playgroundGroup \? playground\.create\(input\) : createPage/)
  // View as reads no private file; the sample keeps pages in this tab only.
  assert.match(hook, /if \(viewingAs \|\| sample \|\| !email \|\| !connected\) return/)
  assert.match(hook, /if \(sample\) \{ latest\.current = next; setState/)
})
