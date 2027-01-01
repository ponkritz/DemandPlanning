import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { editorTab, openPage, rolesFile, startApp, text } from './helpers.mjs'

// CHT-84…CHT-89 The Simple table against a mocked GitHub, synthetic rows only: on a Table + Insights page a Tool Owner
// adds a Simple table with two columns (ticked in their order) and a filter, sees the rows, searches them and exports
// them (TC-CHT-78); the same as a block of an On-Demand Dashboard page, sorted and cut to a row limit (TC-CHT-79).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const columns = [
  { id: 'c1', name: 'Epic', type: 'dropdown', options: ['Platform', 'Mobile', 'Reporting'] },
  { id: 'c2', name: 'State', type: 'dropdown', options: ['New', 'Active', 'Closed'] },
  { id: 'c3', name: 'Title', type: 'text' },
  { id: 'c4', name: 'Effort', type: 'number' },
]
const cells = [
  ['Platform', 'New', 'Login page', '5'], ['Platform', 'Active', 'Single sign-on', '8'], ['Mobile', 'Active', 'Offline mode', '13'],
  ['Mobile', 'Closed', 'Push messages', '3'], ['Reporting', 'Active', 'Monthly report', '2'],
]
const rows = cells.map(([c1, c2, c3, c4], index) => ({ id: `r${index + 1}`, seq: index + 1, key: `PLAN-260101-AA${String(index).padStart(2, '0')}`, cells: { c1, c2, c3, c4 } }))
const plan = { schema: 1, kind: 'on-demand-page', id: 'delivery-plan', name: 'Delivery plan', description: 'Synthetic work items', keyPrefix: 'PLAN', columns, rows }
const files = () => ({
  'on-demand/delivery-plan.json': JSON.stringify(plan),
  'on-demand/plan-board.json': JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'plan-board', name: 'Plan board', description: 'The plan at a glance', keyPrefix: 'PLANB', columns: [], rows: [] }),
  'dashboards/plan-board.json': JSON.stringify({ schema: 1, kind: 'dashboard', id: 'plan-board', tabs: [], filters: [], blocks: [] }),
  'menu-layout.json': JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { 'delivery-plan': { type: 'table-insights', group: 'on-demand', order: 1, icon: '⚑', owners: [] }, 'plan-board': { type: 'dashboard', group: 'on-demand', order: 2, icon: '◔', owners: [] } } }),
})
const signIn = () => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-work-email-v1', 'tool.owner@example.com')
}
async function mockGitHub(context, store) {
  const writes = []
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(url.pathname)) return json({ name: 'main' })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      const body = JSON.parse(request.postData())
      store[path] = Buffer.from(body.content, 'base64').toString()
      writes.push({ path, data: JSON.parse(store[path]) })
      return json({ content: { sha: `v${writes.length}` }, commit: { html_url: `https://github.com/example/storage/commit/v${writes.length}` } })
    }
    if (path === 'access.json') return json(rolesFile('Tool Owner'))
    const folder = Object.keys(store).filter((file) => file.startsWith(`${path}/`))
    if (folder.length) return json(folder.map((file) => ({ type: 'file', name: file.slice(path.length + 1), path: file, sha: `s${store[file].length}` })))
    if (store[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(store[path]).toString('base64'), sha: `s${store[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  return writes
}
async function open(store = files()) {
  const { page, context, errors } = await openPage(app, { init: signIn, width: 1440, height: 1000 })
  const writes = await mockGitHub(context, store)
  await page.reload()
  await page.locator('.sidebar nav button', { hasText: 'Delivery plan' }).waitFor()
  return { page, context, errors, writes }
}
const lines = async (table) => (await table.locator('tbody tr').allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim())

// The Data tab: Simple table, nothing ticked (Save says why), then Title and Effort ticked in that order; the Filters tab:
// State = Active.
async function buildList(dialog, save) {
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Active work')
  await dialog.getByRole('radio', { name: 'Simple table' }).check()
  const choose = dialog.locator('fieldset.simple-table-columns')
  await choose.waitFor()
  assert.equal(await dialog.getByLabel('Measure').count(), 0, 'no measure for a Simple table')
  assert.match(await text(choose), /Choose at least one column\./)
  await dialog.getByRole('button', { name: save }).click()
  await dialog.getByRole('alert').filter({ hasText: 'Choose at least one column.' }).waitFor()
  await choose.getByRole('checkbox', { name: 'Effort' }).check()
  await choose.getByRole('checkbox', { name: 'Title' }).check()
  await dialog.getByRole('button', { name: 'Move Title up' }).click()
  await editorTab(dialog, 'Filters')
  await dialog.getByRole('button', { name: '＋ Add filter' }).click()
  await dialog.getByLabel('Filter 1 column').selectOption({ label: 'State' })
  await dialog.locator('.od-filter').getByRole('checkbox', { name: 'Active' }).check()
  await editorTab(dialog, 'Data')
  await dialog.locator('.od-insight-preview table tbody tr').nth(2).waitFor()
}

test('TC-CHT-78: on a Table + Insights page a Tool Owner adds a Simple table with two columns and a filter — the rows listed, searched and exported; saved in Git', async () => {
  const { page, context, errors, writes } = await open()
  await page.locator('.sidebar nav button', { hasText: 'Delivery plan' }).click()
  await page.getByRole('tab', { name: /^Insights/ }).click()
  await page.getByRole('button', { name: '＋ Add chart / table' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a chart or table' })
  await buildList(dialog, 'Add chart')
  await dialog.getByRole('button', { name: 'Add chart' }).click()
  await dialog.waitFor({ state: 'detached' })
  const panel = page.locator('.od-insight', { has: page.locator('h2', { hasText: 'Active work' }) })
  const table = panel.locator('table').first()
  await table.locator('tbody tr').nth(2).waitFor()
  assert.equal((await text(table.locator('thead tr').first())).replace(/\s+/g, ' ').toLowerCase(), 'title effort')
  assert.deepEqual(await lines(table), ['Single sign-on 8', 'Offline mode 13', 'Monthly report 2'])
  assert.match(await text(panel), /3 of 3 rows/)
  // The table's own search narrows the rows listed.
  await panel.getByRole('searchbox', { name: 'Search Active work' }).fill('mode')
  await panel.getByText('1 of 3 rows').waitFor()
  assert.deepEqual(await lines(table), ['Offline mode 13'])
  await panel.getByRole('searchbox', { name: 'Search Active work' }).fill('')
  await panel.getByText('3 of 3 rows').waitFor()
  // Export: the two columns, the rows listed.
  await panel.getByRole('button', { name: 'Export ▾' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'CSV (.csv)' }).click()])
  const csv = readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
  assert.deepEqual(csv, ['Title,Effort', 'Single sign-on,8', 'Offline mode,13', 'Monthly report,2'])
  await page.locator('.jobs-button', { hasText: 'Jobs done' }).waitFor()
  const saved = writes.filter((write) => write.path === 'on-demand/delivery-plan.json').at(-1)
  const { id, ...stored } = saved.data.insights[0]
  assert.ok(id)
  assert.deepEqual(stored, { title: 'Active work', type: 'list', category: '', measure: 'count', filters: [{ column: 'c2', values: ['Active'] }], sort: 'value', list: { fields: ['c3', 'c4'] } })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CHT-79: on an On-Demand Dashboard page a Simple table block, sorted by Effort (descending) and cut to 2 rows; saved in the dashboard’s file', async () => {
  const { page, context, errors, writes } = await open()
  await page.locator('.sidebar nav button', { hasText: 'Plan board' }).click()
  await page.locator('header.topbar h1', { hasText: 'Plan board' }).waitFor()
  await page.getByRole('button', { name: '＋ Add block…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a block' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Active work')
  await dialog.getByRole('radio', { name: 'Simple table' }).check()
  await dialog.getByLabel('Data source').selectOption({ label: 'Delivery plan (table page)' })
  await dialog.getByLabel('Period filter on').selectOption('')
  await buildList(dialog, 'Add block')
  await dialog.getByLabel('Sort by').selectOption({ label: 'Effort' })
  await dialog.getByLabel('Sort order').selectOption('desc')
  await dialog.getByLabel('Row limit').fill('2')
  await dialog.getByRole('button', { name: 'Add block' }).click()
  await dialog.waitFor({ state: 'detached' })
  const panel = page.locator('.dsh-block', { has: page.locator('h2', { hasText: 'Active work' }) })
  const table = panel.locator('table').first()
  await table.locator('tbody tr').nth(1).waitFor()
  assert.deepEqual(await lines(table), ['Offline mode 13', 'Single sign-on 8'])
  assert.match(await text(panel), /2 of 3 rows \(the first 2 listed\)/)
  const saved = writes.filter((write) => write.path === 'dashboards/plan-board.json').at(-1).data.blocks[0]
  assert.deepEqual([saved.type, saved.source, saved.list], ['list', 'page:delivery-plan', { fields: ['c3', 'c4'], sortBy: 'c4', desc: true, limit: 2 }])
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized/.test(entry)), [])
  await context.close()
})

// OND-207, OND-208: a Formula column in a chart of the Insights tab and in a block of a dashboard, with the Median.
test('TC-OND-211: a Tool Owner sums a Formula column by another one in a chart and shows its Median on a dashboard — no value saved', async () => {
  const store = files()
  const formulas = [{ id: 'f1', name: 'Cost', type: 'formula', formula: '={c4} * 100' }, { id: 'f2', name: 'Size', type: 'formula', formula: '=IF({c4} > 4, "Large", "Small")' }]
  store['on-demand/delivery-plan.json'] = JSON.stringify({ ...plan, columns: [...columns, ...formulas] })
  const { page, context, errors, writes } = await open(store)
  await page.locator('.sidebar nav button', { hasText: 'Delivery plan' }).click()
  await page.getByRole('tab', { name: /^Insights/ }).click()
  await page.getByRole('button', { name: '＋ Add chart / table' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a chart or table' })
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Cost by size')
  await dialog.getByRole('radio', { name: 'Pivot table' }).check()
  await dialog.getByLabel('Rows by').selectOption({ label: 'Size (Text)' }).catch(() => dialog.getByLabel('Rows by').selectOption('f2'))
  await dialog.getByLabel('Measure').selectOption('sum')
  await dialog.getByLabel('Of the Number column').selectOption('f1')
  await dialog.getByRole('button', { name: 'Add chart' }).click()
  await dialog.waitFor({ state: 'detached' })
  const panel = page.locator('.od-insight', { has: page.locator('h2', { hasText: 'Cost by size' }) })
  await panel.locator('table tbody tr').nth(1).waitFor()
  assert.match((await text(panel.locator('table').first())).replace(/\s+/g, ' '), /Large 2,600.*Small 500.*Total 3,100/)
  await page.locator('.sidebar nav button', { hasText: 'Plan board' }).click()
  await page.getByRole('button', { name: '＋ Add block…' }).click()
  const block = page.getByRole('dialog', { name: 'Add a block' })
  await block.getByRole('textbox', { name: 'Title' }).fill('Middle cost')
  await block.getByRole('radio', { name: 'KPI tile' }).check()
  await block.getByLabel('Data source').selectOption({ label: 'Delivery plan (table page)' })
  await block.getByLabel('Period filter on').selectOption('')
  await block.getByLabel('Measure').selectOption('median')
  await block.getByLabel('Of the Number column').selectOption('f1')
  await block.getByRole('button', { name: 'Add block' }).click()
  await block.waitFor({ state: 'detached' })
  await page.locator('main').getByText('Median of Cost · 5 of 5 rows').waitFor()
  assert.match((await text(page.locator('main'))).replace(/\s+/g, ' '), /Middle cost 500 Median of Cost/)
  const saved = writes.filter((write) => write.path === 'on-demand/delivery-plan.json').at(-1).data
  assert.deepEqual([saved.insights[0].category, saved.insights[0].value], ['f2', 'f1'])
  assert.ok(saved.rows.every((row) => !('f1' in row.cells) && !('f2' in row.cells)), 'no computed value is saved')
  assert.equal(writes.filter((write) => write.path === 'dashboards/plan-board.json').at(-1).data.blocks[0].measure, 'median')
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized/.test(entry)), [])
  await context.close()
})
