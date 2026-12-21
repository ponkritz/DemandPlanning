import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { seedState } from '../src/seed.ts'
import { connectionPresetsFixture as connectionPresets } from '../tests/fixtures/connectionPresets.mjs'
import { menuOf, navigate, openPage, rolesFile, startApp } from './helpers.mjs'

// PGB-32…PGB-39 against a mocked GitHub, synthetic data only: the Add page pop-up is never left busy (TC-PGB-24); a tab
// added to an existing page, renamed and removed (TC-PGB-26, UAT); ＋ Add insights on a page, choosing the page the
// insights go to (TC-PGB-27, UAT); charts added to Team Capacity, moved, sized and kept after a reload (TC-PGB-30, UAT).
// Every step waits for what it needs (a dialog, a write, a text), never for a time (CI-12).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS || ''
const year = new Date().getUTCFullYear()
const issues = {
  schema: 1, kind: 'on-demand-page', id: 'supplier-issues', name: 'Supplier issues', description: '', keyPrefix: 'SUPPLIER',
  columns: [{ id: 'c1', name: 'Category', type: 'dropdown', options: ['Scrap', 'Rework', 'Delay'] }, { id: 'c2', name: 'Cost', type: 'currency', currency: 'EUR' }, { id: 'c3', name: 'Found on', type: 'date' }],
  rows: [['r1', 'Scrap', '1200 EUR', `${year}-02-10`], ['r2', 'Scrap', '300 EUR', `${year}-05-03`], ['r3', 'Rework', '450 EUR', `${year}-05-20`], ['r4', 'Delay', '80 EUR', `${year}-09-01`]]
    .map(([id, category, cost, found], index) => ({ id, key: `SUPPLIER-261203-AB${index}C`, seq: index + 1, cells: { c1: category, c2: cost, c3: found } })),
}
const baseFiles = () => ({
  'on-demand/supplier-issues.json': JSON.stringify(issues),
  'on-demand/quality-board.json': JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'quality-board', name: 'Quality board', description: '', keyPrefix: 'QUALITYB', columns: [], rows: [] }),
  'menu-layout.json': JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { 'supplier-issues': { type: 'table', group: 'on-demand', order: 1, icon: '⚑', owners: [] }, 'quality-board': { type: 'dashboard', group: 'on-demand', order: 2, icon: '◔', owners: [] } } }),
})
// The data repository: files by path (text), access.json with everyone in `role`, every write recorded; hang(path, method)
// true: that request is never answered (a connection that drops the answer).
async function mockGitHub(context, files, role, hang = () => false) {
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
    if (hang(path, request.method())) return undefined
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      const body = JSON.parse(request.postData())
      files[path] = Buffer.from(body.content, 'base64').toString()
      writes.push({ path, data: JSON.parse(files[path]) })
      return json({ content: { sha: `v${writes.length}` }, commit: { html_url: `https://github.com/example/storage/commit/v${writes.length}` } })
    }
    if (path === 'access.json') return json(rolesFile(role))
    const folder = Object.keys(files).filter((file) => file.startsWith(`${path}/`))
    if (folder.length) return json(folder.filter((file) => !file.slice(path.length + 1).includes('/')).map((file) => ({ type: 'file', name: file.slice(path.length + 1), path: file, sha: `s${files[file].length}` })))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  return writes
}
async function open(files, { role = 'Tool Owner', hang, initArg, width = 1440, height = 1000, scale } = {}) {
  const { page, context, errors } = await openPage(app, { init: (arg) => { const [email, extra] = arg; localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' })); localStorage.setItem('demand-planning-git-token-v1', 'test-token'); localStorage.setItem('demand-planning-work-email-v1', email); if (extra && !sessionStorage.getItem('fixture')) { for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value); sessionStorage.setItem('fixture', 'loaded') } }, initArg: ['tool.owner@example.com', initArg ?? null], width, height, scale })
  const writes = await mockGitHub(context, files, role, hang)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors, writes }
}
const openAdded = async (page, name) => { await page.locator('.sidebar nav button', { hasText: name }).first().click(); await page.locator('header.topbar h1', { hasText: name }).waitFor(); await page.locator('.page-loading').waitFor({ state: 'detached' }) }
// The write a step needs (polled as the mock records it); a safety limit only so that a missing write fails with the paths written.
const waitWrite = async (writes, test) => { const until = Date.now() + 30_000; for (;;) { const found = writes.find(test); if (found) return found; if (Date.now() > until) throw new Error(`no such write; written: ${writes.map((write) => write.path).join(', ')}`); await new Promise((resolve) => setTimeout(resolve, 50)) } }
const pageMenu = async (page, name, item) => { const menu = await menuOf(page, `page ${name}`); await menu.getByRole('menuitem', { name: item }).click() }

test('TC-PGB-24: the Add page pop-up is never left busy — a refused file is said before saving, and Close leaves a save GitHub never answers', async () => {
  const files = baseFiles()
  const { page, context, errors } = await open(files, { hang: (path, method) => method === 'PUT' && /^on-demand\/.*stuck/i.test(path) })
  await navigate(page, 'Pages & reports')
  await page.getByRole('button', { name: '＋ Add page…' }).click()
  const add = page.getByRole('dialog', { name: 'Add a page' })
  // A file the app cannot read: the main button is disabled with the reason …
  await add.getByLabel('Start from a file', { exact: true }).setInputFiles({ name: 'empty.csv', mimeType: 'text/csv', buffer: Buffer.from('') })
  await add.locator('#start-file-problem').waitFor()
  await add.getByLabel('Page name', { exact: true }).fill('Refused start')
  assert.equal(await add.getByRole('button', { name: 'Add page' }).isDisabled(), true)
  // … and a submit that still reaches the form (Enter, assistive technology) says why instead of staying "Saving to Git…".
  await add.locator('form').evaluate((form) => form.requestSubmit())
  await add.locator('.notice', { hasText: 'Choose a file the app can read, or clear Start from a file.' }).waitFor()
  assert.equal(await add.getByRole('button', { name: 'Cancel' }).isEnabled(), true, 'not busy: Cancel works')
  assert.equal(await add.getByRole('button', { name: 'Saving to Git…' }).count(), 0)
  // A save GitHub never answers: Close (instead of Cancel) leaves the pop-up; the save goes on in Background jobs.
  await add.getByLabel('Start from a file', { exact: true }).setInputFiles([])
  await add.getByRole('checkbox', { name: 'Table (Build your own)' }).uncheck(); await add.getByRole('checkbox', { name: 'Dashboard', exact: true }).check()
  await add.getByLabel('Page name', { exact: true }).fill('Stuck dashboard')
  await add.getByRole('button', { name: 'Add page' }).click()
  await add.getByRole('button', { name: 'Saving to Git…' }).waitFor()
  await add.getByText('Close leaves it saving: the result is in Background jobs.').waitFor()
  await add.locator('.modal-actions').getByRole('button', { name: 'Close', exact: true }).click()
  await add.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Pages & reports' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-26: a tab is added to an existing page (a table of its own), renamed and removed — saved with the page in Git, its page kept hidden', async () => {
  const files = baseFiles()
  const { page, context, errors, writes } = await open(files, { scale: shots ? 2 : undefined })
  await openAdded(page, 'Supplier issues')
  await pageMenu(page, 'Supplier issues', '＋ Add tab…')
  const dialog = page.getByRole('dialog', { name: 'Add a tab' })
  await dialog.getByLabel('Tab name').fill('Actions')
  assert.equal(await dialog.getByRole('checkbox', { name: 'Table (Build your own)' }).isChecked(), true, 'the page type as Add page offers it')
  if (shots) await page.screenshot({ path: `${shots}/page-add-tab.png` })
  await dialog.getByRole('button', { name: 'Add tab' }).click()
  await dialog.waitFor({ state: 'detached' })
  const tabs = page.getByRole('tablist', { name: 'Tabs of Supplier issues' })
  await tabs.getByRole('tab', { name: 'Actions', selected: true }).waitFor()
  const host = await waitWrite(writes, (write) => write.data.id === 'supplier-issues' && write.data.tabs?.length)
  const tabId = host.data.tabs[0].id
  assert.deepEqual(host.data.tabs, [{ id: tabId, name: 'Actions' }])
  const tabPage = writes.find((write) => write.path.startsWith('on-demand/') && write.data.id === tabId)
  assert.equal(tabPage.data.tabOf, 'supplier-issues')
  assert.equal(tabPage.data.name, 'Supplier issues · Actions')
  const placed = writes.filter((write) => write.path === 'menu-layout.json').at(-1).data.pages[tabId]
  assert.equal(placed.hidden, true, 'the tab page is hidden from the menu')
  assert.equal(placed.group, 'on-demand')
  // The tab shows its page embedded: an empty table its owners set up.
  await page.getByText('No columns yet.').waitFor()
  await tabs.getByRole('tab', { name: 'Supplier issues' }).click()
  await page.locator('.od-panel table').first().waitFor()
  if (shots) { await tabs.getByRole('tab', { name: 'Actions' }).click(); await page.getByText('No columns yet.').waitFor(); await page.screenshot({ path: `${shots}/page-tabs.png` }) }
  // Rename it and move nothing (one tab): Tabs….
  await pageMenu(page, 'Supplier issues', 'Tabs…')
  let manage = page.getByRole('dialog', { name: 'Tabs of Supplier issues' })
  await manage.getByLabel('Name of the tab 1').fill('Follow-up')
  await manage.getByRole('button', { name: 'Save to Git' }).click()
  await manage.waitFor({ state: 'detached' })
  await tabs.getByRole('tab', { name: 'Follow-up' }).waitFor()
  assert.deepEqual(writes.filter((write) => write.data.id === 'supplier-issues').at(-1).data.tabs, [{ id: tabId, name: 'Follow-up' }])
  // Remove it: the page shows its own content only; the tab's page stays in Git, hidden, no longer naming the host.
  await pageMenu(page, 'Supplier issues', 'Tabs…')
  manage = page.getByRole('dialog', { name: 'Tabs of Supplier issues' })
  await manage.getByRole('button', { name: 'Remove the tab Follow-up' }).click()
  await manage.getByRole('button', { name: 'Save to Git' }).click()
  await manage.waitFor({ state: 'detached' })
  await tabs.waitFor({ state: 'detached' })
  await waitWrite(writes, (write) => write.data.id === tabId && !('tabOf' in write.data))
  assert.equal(writes.filter((write) => write.data.id === 'supplier-issues').at(-1).data.tabs, undefined)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-27: ＋ Add insights on a page — the user picks the page the insights go to: a table page gets an Insights tab, a dashboard a block', async () => {
  const files = baseFiles()
  const { page, context, errors, writes } = await open(files, { scale: shots ? 2 : undefined })
  await openAdded(page, 'Supplier issues')
  await pageMenu(page, 'Supplier issues', '＋ Add insights…')
  let pick = page.getByRole('dialog', { name: 'Add insights' })
  const target = pick.getByLabel('Add to page')
  assert.equal(await target.inputValue(), 'supplier-issues', 'the page shown first')
  assert.deepEqual((await target.locator('option').allInnerTexts()), ['Quality board (On-Demand Dashboard)', 'Supplier issues (Table)'])
  await pick.getByText('Supplier issues gets a tab “Insights” (an On-Demand Dashboard) with this first block.').waitFor()
  if (shots) await page.screenshot({ path: `${shots}/page-add-insights-picker.png` })
  await pick.getByRole('button', { name: 'Add insights…' }).click()
  let block = page.getByRole('dialog', { name: 'Add a block' })
  assert.equal(await block.getByLabel('Data source').inputValue(), 'page:supplier-issues', 'the chosen page’s own rows first')
  await block.getByLabel('Title').fill('Issues by category')
  await block.getByRole('radio', { name: 'Bar chart' }).check()
  await block.getByLabel('Categories by').selectOption({ label: 'Category (Dropdown)' })
  await block.getByRole('button', { name: 'Add block' }).click()
  await block.waitFor({ state: 'detached' })
  const tabs = page.getByRole('tablist', { name: 'Tabs of Supplier issues' })
  await tabs.getByRole('tab', { name: 'Insights', selected: true }).waitFor()
  await page.locator('.dsh-block', { has: page.locator('h2', { hasText: 'Issues by category' }) }).locator('.viz-root').waitFor()
  const host = await waitWrite(writes, (write) => write.data.id === 'supplier-issues' && write.data.tabs?.length)
  const insightsId = host.data.tabs[0].id
  assert.deepEqual(host.data.tabs, [{ id: insightsId, name: 'Insights' }])
  const saved = await waitWrite(writes, (write) => write.path.startsWith('dashboards/') && write.data.id === insightsId)
  assert.deepEqual(saved.data.blocks.map((entry) => [entry.type, entry.title, entry.source, entry.category]), [['bar', 'Issues by category', 'page:supplier-issues', 'c1']])
  if (shots) await page.screenshot({ path: `${shots}/page-with-insights.png` })
  // From the same page, insights for another page: the dashboard Quality board gets the block and opens.
  await tabs.getByRole('tab', { name: 'Supplier issues' }).click()
  await pageMenu(page, 'Supplier issues', '＋ Add insights…')
  pick = page.getByRole('dialog', { name: 'Add insights' })
  await pick.getByLabel('Add to page').selectOption('quality-board')
  await pick.getByText('A block of the dashboard Quality board.').waitFor()
  await pick.getByRole('button', { name: 'Add insights…' }).click()
  block = page.getByRole('dialog', { name: 'Add a block' })
  await block.getByLabel('Title').fill('Issues')
  await block.getByLabel('Data source').selectOption({ label: 'Supplier issues (table page)' })
  await block.getByRole('button', { name: 'Add block' }).click()
  await block.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Quality board' }).waitFor()
  await page.locator('.metric-grid article', { hasText: 'Issues' }).waitFor()
  const board = await waitWrite(writes, (write) => write.path.startsWith('dashboards/') && write.data.id === 'quality-board')
  assert.deepEqual(board.data.blocks.map((entry) => [entry.type, entry.title]), [['kpi', 'Issues']])
  assert.deepEqual(errors, [])
  await context.close()
})

// Team Capacity: synthetic member-months as in team-capacity.e2e.mjs.
const preset = connectionPresets.find((entry) => entry.key === 'time-writing-cloud')
const scope = { organization: preset.organization, project: preset.project, team: preset.team }
const stamp = new Date(year, 0, 1).toISOString()
const item = (id, workItemType, title, parentId, assignedTo = '', originalEstimate, completedWork) => ({ ...scope, id, key: String(id), title, workItemType, parentId, assignedTo, originalEstimate, completedWork, state: 'Active', areaPath: '', iterationPath: '', tags: '', url: '', syncedAt: stamp })
const items = [
  item(100, 'Epic', 'Platform'), item(101, 'Feature', 'Core', 100), item(102, 'User Story', 'Core - Time Writing', 101),
  item(103, 'Task', `April ${year} | Core`, 102, 'Ada Example', 120, 90), item(203, 'Task', `April ${year} | Core`, 102, 'Sam Example', 60, 40),
]
const planning = { ...seedState, azureWorkItems: items, azureBacklogScope: { ...scope, itemKeys: items.map((entry) => entry.key), areaPaths: [], fetchedAt: stamp },
  resourceProfiles: { 'Ada Example': { listed: true, region: 'India', role: 'QE' }, 'Sam Example': { listed: true, region: 'US', role: 'QMS' } }, capacitySettings: { defaultJoinedOn: '2020-01-01' } }

test('TC-PGB-30: charts are added to Team Capacity over its rows, moved and sized for everyone, and kept after a reload', async () => {
  const files = {}
  const { page, context, errors, writes } = await open(files, { initArg: { 'demand-planning-mvp-v1': JSON.stringify(planning) }, scale: shots ? 2 : undefined })
  await navigate(page, 'Team Capacity')
  await page.locator('header.topbar input[aria-label="Month"]').fill(`${year}-04`)
  const insights = page.locator('.builtin-insights')
  await insights.getByText('No charts yet.').waitFor()
  for (const [title, value] of [['Planned work by member', 'planned'], ['Actual work by member', 'actual']]) {
    await insights.getByRole('button', { name: '＋ Add chart…' }).click()
    const block = page.getByRole('dialog', { name: 'Add a block' })
    await block.getByLabel('Title').fill(title)
    await block.getByRole('radio', { name: 'Bar chart' }).check()
    await block.getByLabel('Categories by').selectOption({ label: 'Team member (Dropdown)' })
    await block.getByLabel('Measure').selectOption('sum')
    await block.getByLabel('Of the Number column').selectOption(value)
    await block.getByRole('button', { name: 'Add block' }).click()
    await block.waitFor({ state: 'detached' })
    await insights.locator('.dsh-block', { has: page.locator('h2', { hasText: title }) }).locator('.viz-root').waitFor()
  }
  if (shots) { await insights.evaluate((element) => element.scrollIntoView({ block: 'start' })); await page.screenshot({ path: `${shots}/team-capacity-charts.png` }) }
  const file = 'dashboards/builtin-teamcapacity.json'
  let saved = writes.filter((write) => write.path === file).at(-1)
  assert.deepEqual(saved.data.blocks.map((entry) => [entry.title, entry.source, entry.category, entry.value]), [['Planned work by member', 'builtin:teamcapacity', 'member', 'planned'], ['Actual work by member', 'builtin:teamcapacity', 'member', 'actual']])
  // Arrange on the page: the second chart moved one column with the keyboard on its ⠿ (→ Enter keeps), then the first made taller on its corner.
  await insights.getByRole('button', { name: 'Arrange on the page' }).click()
  const count = writes.length
  const handle = insights.getByRole('button', { name: /Move Actual work by member/ })
  const column = Number(/column (\d+)/.exec(await handle.getAttribute('aria-label'))[1])
  assert.ok(column > 1, 'the second chart starts right of the first')
  await handle.focus()
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Enter')
  await waitWrite(writes, (write, index) => index >= count && write.path === file)
  saved = writes.filter((write) => write.path === file).at(-1)
  const grid = Object.fromEntries(saved.data.blocks.map((entry) => [entry.title, entry.options?.grid]))
  assert.equal(grid['Actual work by member'].x, column - 2, 'moved one column to the left')
  const sized = writes.length
  const corner = insights.getByRole('button', { name: /Resize Planned work by member/ })
  await corner.focus()
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
  await waitWrite(writes, (write, index) => index >= sized && write.path === file)
  saved = writes.filter((write) => write.path === file).at(-1)
  const after = Object.fromEntries(saved.data.blocks.map((entry) => [entry.title, entry.options?.grid]))
  assert.ok(after['Planned work by member'].h > grid['Planned work by member'].h, 'taller')
  await insights.getByRole('button', { name: 'Done arranging' }).first().click()
  // Reload: the charts, their place and size come back from Git.
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Team Capacity')
  await page.locator('header.topbar input[aria-label="Month"]').fill(`${year}-04`)
  await insights.locator('.dsh-block', { has: page.locator('h2', { hasText: 'Planned work by member' }) }).locator('.viz-root').waitFor()
  const titles = await insights.locator('.dsh-block h2').allInnerTexts()
  assert.deepEqual(titles.map((title) => title.replace(/ⓘ.*$/s, '').trim()).sort(), ['Actual work by member', 'Planned work by member'])
  assert.deepEqual(errors, [])
  await context.close()
})
