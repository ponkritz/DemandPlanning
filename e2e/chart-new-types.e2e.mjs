import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { editorTab, menuOf, openPage, rolesFile, startApp } from './helpers.mjs'


// CHT-90…CHT-95 The six further charts against a mocked GitHub, synthetic rows only: the charts of a saved page drawn from
// their rows, with their Table view and the rows behind them, and two of them added in the pop-up.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const streams = ['Platform', 'Mobile', 'Reporting', 'Data', 'Service'], states = ['New', 'Active', 'Closed']
const columns = [
  { id: 'c1', name: 'Stream', type: 'dropdown', options: streams }, { id: 'c2', name: 'State', type: 'dropdown', options: states }, { id: 'c3', name: 'Closed on', type: 'date' },
  { id: 'c4', name: 'Planned hours', type: 'number' }, { id: 'c5', name: 'Actual hours', type: 'number' }, { id: 'c6', name: 'Days', type: 'number' },
  { id: 'c7', name: 'Step', type: 'dropdown', options: ['Q1 open', 'New', 'Reopened', 'Closed', 'Rejected'] }, { id: 'c8', name: 'Change', type: 'number' },
]
const steps = [['Q1 open', 42], ['New', 18], ['Reopened', 5], ['Closed', -27], ['Rejected', -6]]
const rows = Array.from({ length: 60 }, (_, index) => ({ id: `r${index + 1}`, seq: index + 1, key: `HRS-260101-AA${String(index).padStart(2, '0')}`, cells: {
  c1: streams[index * 7 % 5 && index % 3 ? index % 5 : 0], c2: states[index % 4 % 3], c3: `2026-0${index % 8 + 1}-1${index % 9}`, c4: String(20 + index % 5 * 10), c5: String(14 + index * 13 % 47), c6: String(3 + index * index % 37),
  ...(steps[index] ? { c7: steps[index][0], c8: String(steps[index][1]) } : {}),
} }))
const chart = (id, title, type, rest) => ({ id, title, type, category: 'c1', measure: 'count', sort: 'label', ...rest })
const insights = [
  chart('i1', 'Closed per month', 'heatmap', { second: 'c3' }),
  chart('i2', 'Hours against plan', 'bullet', { measure: 'sum', value: 'c5', options: { plan: 'c4' } }),
  chart('i3', 'Open defects', 'waterfall', { category: 'c7', measure: 'sum', value: 'c8', filters: [{ column: 'c7', values: steps.map(([name]) => name) }], options: { startTotal: true } }),
  chart('i4', 'Days open', 'histogram', { category: 'c6', options: { step: 5 } }),
  chart('i5', 'States per stream', 'bar', { second: 'c2', options: { grouping: 'share' } }),
  chart('i6', 'Hours per month', 'area', { category: 'c3', second: 'c2', measure: 'sum', value: 'c5' }),
]
const hours = { schema: 1, kind: 'on-demand-page', id: 'delivery-hours', name: 'Delivery hours', description: 'Synthetic hours', keyPrefix: 'HRS', columns, rows }
const files = (saved) => ({
  'on-demand/delivery-hours.json': JSON.stringify({ ...hours, ...(saved.length ? { insights: saved } : {}) }),
  'menu-layout.json': JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { 'delivery-hours': { type: 'table-insights', group: 'on-demand', order: 1, icon: '⚑', owners: [] } } }),
})
const signIn = () => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-work-email-v1', 'tool.owner@example.com')
  // The File System Access API: what is published is kept for the test.
  window.__written = []
  window.showSaveFilePicker = async (options) => ({ kind: 'file', name: options.suggestedName, queryPermission: async () => 'granted', requestPermission: async () => 'granted',
    createWritable: async () => { const parts = []; return { write: async (data) => { parts.push(typeof data === 'string' ? data : await data.text()) }, close: async () => { window.__written.push(parts.join('')) } } } })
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
async function open(saved) {
  const { page, context, errors } = await openPage(app, { init: signIn, width: 1440, height: 1000 })
  const writes = await mockGitHub(context, files(saved))
  await page.reload()
  await page.locator('.sidebar nav button', { hasText: 'Delivery hours' }).click()
  await page.getByRole('tab', { name: /^Insights/ }).click()
  return { page, context, errors, writes }
}
const panelOf = (page, title) => page.locator('.od-insight', { has: page.locator('h2', { hasText: title }) })

test('TC-CHT-88: the six new charts of a page are drawn from its rows, with their Table view, the rows behind a step and the published page', async () => {
  const { page, context, errors } = await open(insights)
  const panel = (title) => panelOf(page, title)
  await panel('Hours per month').locator('svg.viz-fixed .viz-area').nth(2).waitFor()
  // Heatmap: 5 streams × 8 months, a number in each cell and the lowest and highest in the legend.
  assert.equal(await panel('Closed per month').locator('.viz-cell').count(), 40)
  assert.equal(await panel('Closed per month').locator('svg.viz-fixed .viz-end-label').count(), 40)
  assert.match(await panel('Closed per month').locator('.viz-legend').innerText(), /lowest[\s\S]*highest/)
  // Planned against actual: a plan mark and a share per stream; the Table view names both columns.
  const plan = panel('Hours against plan')
  assert.equal(await plan.locator('.viz-tick-mark').count(), 5)
  assert.match(await plan.locator('svg.viz-fixed .viz-end-label').first().textContent(), /^\d+%$/)
  await plan.getByRole('button', { name: 'Table' }).click()
  assert.match((await plan.locator('table thead').innerText()).replace(/\s+/g, ' '), /Stream Actual hours Planned hours Actual ÷ planned/i)
  // Waterfall: the starting total, the steps with their sign and the last total.
  assert.deepEqual(await panel('Open defects').locator('.viz-data-label').allTextContents(), ['42', '+18', '+5', '−27', '−6', '32'])
  // 100% stacked: the axis ends at 100%.
  assert.ok((await panel('States per stream').locator('svg.viz-fixed .viz-tick').allTextContents()).includes('100%'))
  // Histogram: the median, and a click on a step lists its rows.
  const days = panel('Days open')
  assert.match(await days.locator('.viz-target-group').textContent(), /^Median \d/)
  await days.locator('svg.viz-fixed .viz-bar').first().click()
  const behind = page.getByRole('dialog', { name: 'Rows behind 0 to 4' })
  await behind.waitFor()
  assert.ok((await behind.locator('tbody tr').count()) > 0)
  await behind.getByRole('button', { name: 'Close' }).last().click()
  // The published interactive page draws the same charts, on its own and offline.
  await (await menuOf(page, 'page Delivery hours')).getByRole('menuitem', { name: 'Publish interactive HTML…' }).click()
  await page.getByRole('dialog', { name: 'Publish interactive HTML' }).getByRole('button', { name: 'Publish now' }).click()
  await page.waitForFunction(() => window.__written?.length === 1)
  const html = await page.evaluate(() => window.__written[0])
  await context.route(/published\.example/, (route) => route.fulfill({ contentType: 'text/html', body: html }))
  const viewer = await context.newPage()
  viewer.on('pageerror', (error) => errors.push(error.message))
  await viewer.goto('https://published.example/')
  await panelOf(viewer, 'Hours per month').locator('svg.viz-fixed .viz-area').nth(2).waitFor()
  assert.equal(await panelOf(viewer, 'Closed per month').locator('.viz-cell').count(), 40)
  assert.equal(await panelOf(viewer, 'Hours against plan').locator('.viz-tick-mark').count(), 5)
  assert.deepEqual(await panelOf(viewer, 'Open defects').locator('.viz-data-label').allTextContents(), ['42', '+18', '+5', '−27', '−6', '32'])
  assert.match(await panelOf(viewer, 'Days open').locator('.viz-target-group').textContent(), /^Median \d/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CHT-89: a Tool Owner adds a heatmap and a Planned against actual chart, and stacks bars to 100% — saved in Git', async () => {
  const { page, context, errors, writes } = await open([])
  const add = async (title, type, more = async () => {}) => {
    await page.getByRole('button', { name: '＋ Add chart / table' }).first().click()
    const dialog = page.getByRole('dialog', { name: 'Add a chart or table' })
    await dialog.getByRole('textbox', { name: 'Title' }).fill(title)
    await dialog.getByRole('radio', { name: type }).check()
    await more(dialog)
    await dialog.locator('.od-insight-preview svg.viz-fixed').waitFor()
    await dialog.getByRole('button', { name: 'Add chart' }).click()
    await dialog.waitFor({ state: 'detached' })
    await panelOf(page, title).locator('svg.viz-fixed').waitFor()
  }
  await add('Grid', 'Heatmap')
  await add('Plan check', 'Planned against actual', async (dialog) => {
    // The plan is found by its name; the actual is the next number.
    assert.equal(await dialog.getByLabel('Planned', { exact: true }).inputValue(), 'c4')
    assert.equal(await dialog.getByLabel('Actual', { exact: true }).inputValue(), 'c5')
  })
  await add('Shares', 'Bar / column', async (dialog) => {
    await dialog.getByLabel('Stacked by').selectOption({ label: 'State' })
    await editorTab(dialog, 'Format')
    await dialog.getByLabel('Series').selectOption({ label: '100% stacked (shares)' })
  })
  await page.locator('.jobs-button', { hasText: 'Jobs done' }).waitFor()
  const saved = writes.filter((write) => write.path === 'on-demand/delivery-hours.json').at(-1).data.insights
  assert.deepEqual(saved.map(({ type, category, second, measure, value, options }) => ({ type, category, second, measure, value, options })), [
    { type: 'heatmap', category: 'c1', second: 'c2', measure: 'count', value: undefined, options: undefined },
    { type: 'bullet', category: 'c1', second: undefined, measure: 'sum', value: 'c5', options: { plan: 'c4' } },
    { type: 'bar', category: 'c1', second: 'c2', measure: 'count', value: undefined, options: { grouping: 'share' } },
  ])
  assert.deepEqual(errors, [])
  await context.close()
})
