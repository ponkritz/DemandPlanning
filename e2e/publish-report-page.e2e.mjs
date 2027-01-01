import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openPage, rolesFile, startApp } from './helpers.mjs'

// PUB-01…PUB-15 (TC-PUB-06): Team Capacity published as an interactive HTML file, against a mocked GitHub, a fake
// dev.azure.com (synthetic month Tasks of this month: DP stream booked by 3 people, CP stream by 1) and with
// showSaveFilePicker replaced by a stub that keeps what is written. Totals only (the default): the tables of team members
// are left out and the pop-up says so, CP's figures (1 person) read "fewer than 3 people", and no synthetic name is in the
// file; the file, opened from file:// with every request refused, draws the tiles and tables. By team member, with names:
// the names are in the file and its header warns. A People Manager's button is disabled and says why.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const synthetic = ['Ana Costa', 'Ben Okafor', 'Chen Wei', 'Diya Sharma', 'Emil Novak', 'Fatima Zahra']
const hidden = 'fewer than 3 people'
// The fake Time Writing data: month Tasks of this month under a "… - Time Writing" User Story of each Feature.
// A fixed day in the last month of a quarter: in its first month there is nothing to compare month on month.
const now = new Date('2026-12-15T09:00:00Z')
const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const raw = (id, type, title, parent, who, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...(who ? { 'System.AssignedTo': { displayName: who, uniqueName: `${who.toLowerCase().replace(/ /g, '.')}@example.com` } } : {}), ...fields } })
const task = (id, parent, who, plan, done) => raw(id, 'Task', `${month} | Work`, parent, who, { 'Microsoft.VSTS.Scheduling.OriginalEstimate': plan, 'Microsoft.VSTS.Scheduling.CompletedWork': done })
const world = [
  raw(100, 'Epic', 'DP stream'), raw(200, 'Feature', 'Rig upgrade', 100), raw(201, 'User Story', 'Rig upgrade - Time Writing', 200),
  task(301, 201, 'Ana Costa', 20, 12), task(302, 201, 'Ben Okafor', 16, 9), task(303, 201, 'Chen Wei', 8, 5),
  raw(110, 'Epic', 'CP stream'), raw(210, 'Feature', 'Gauge study', 110), raw(211, 'User Story', 'Gauge study - Time Writing', 210),
  task(311, 211, 'Diya Sharma', 13.27, 37.83),
]
function fakeAzure(route) {
  const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: 110 } }] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
    const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
  }
  const single = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
  if (single) return json(world.find((entry) => entry.id === Number(single[1])) ?? {}, world.some((entry) => entry.id === Number(single[1])) ? 200 : 404)
  return json({ value: [] })
}
const connection = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: 'tool.owner@example.com' }
const files = () => ({})
const init = ({ email, list }) => {
  if (list) localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-work-email-v1', email)
  window.__written = []
  // As the browser: an id of letters, digits, _ and - only, up to 32 characters (else a TypeError).
  window.showSaveFilePicker = async (options) => { if (options.id !== undefined && !/^[A-Za-z0-9_-]{0,32}$/.test(options.id)) throw new TypeError(`Failed to execute 'showSaveFilePicker' on 'Window': ID '${options.id}' contains invalid characters.`); return ({ kind: 'file', name: options.suggestedName, queryPermission: async () => 'granted', requestPermission: async () => 'granted',
    createWritable: async () => { const parts = []; return { write: async (data) => { parts.push(typeof data === 'string' ? data : await data.text()) }, close: async () => { window.__written.push(parts.join('')) } } } }) }
}
async function open({ azure = false, role = 'Tool Owner' } = {}) {
  const { page, context, errors } = await openPage(app, { init, initArg: { email: 'tool.owner@example.com', list: azure ? [connection] : null }, routes: (context) => context.clock.setFixedTime(now) })
  const data = files()
  if (azure) {
    await context.route('https://dev.azure.com/**', fakeAzure)
    const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
    await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  } else await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(url.pathname)) return json({ name: 'main' }) // GIT-25: the branch can be read
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    if (request.method() !== 'GET') return json({ message: 'Invalid request' }, 422)
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (path === 'access.json') return json(rolesFile(role))
    const folder = Object.keys(data).filter((file) => file.startsWith(`${path}/`))
    if (folder.length) return json(folder.map((file) => ({ type: 'file', name: file.slice(path.length + 1), path: file, sha: `s${data[file].length}` })))
    if (data[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(data[path]).toString('base64'), sha: `s${data[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors }
}

const dataOf = (html) => { const start = html.indexOf('id="dp-published">') + 'id="dp-published">'.length; return JSON.parse(html.slice(start, html.indexOf('</script>', start))) }
async function teamOverview(page) {
  await page.locator('.sidebar nav button', { hasText: 'Team Capacity' }).first().click()
  await page.locator('header.topbar h1', { hasText: 'Team Capacity' }).waitFor()
  // CAP-123: the quarter of the month, so the month-to-month tables have two months to compare.
  await page.getByLabel('Period', { exact: true }).selectOption('months')
  await page.getByRole('tab', { name: 'Workload' }).click()
  await page.locator('table[data-publish-name="Change by stream"] tbody tr', { hasText: 'CP stream' }).waitFor()
}
async function viewerOf(html, name) {
  const dir = mkdtempSync(join(tmpdir(), 'dph-page-'))
  const path = join(dir, name)
  writeFileSync(path, html)
  const viewer = await app.browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const requests = [], problems = []
  await viewer.route(/^(?!file:)/, (route) => { requests.push(route.request().url()); return route.abort() })
  const file = await viewer.newPage()
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) await (await viewer.newCDPSession(file)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  file.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()) })
  file.on('pageerror', (error) => problems.push(error.message))
  await file.goto(pathToFileURL(path).href)
  await file.locator('.pv-header').waitFor()
  return { file, requests, problems, close: async () => { await viewer.close(); rmSync(dir, { recursive: true, force: true }) } }
}
const panelRows = (file, title) => file.locator('.pv-rows', { has: file.locator('h2', { hasText: title }) }).locator('tbody tr').evaluateAll((list) => list.map((row) => [...row.cells].map((cell) => cell.innerText.replace(/\s+/g, ' ').trim())))

test('TC-PUB-06: Team Capacity is published as totals without names — the tables of team members left out, a stream of 1 person “fewer than 3 people” — and with names on request; the file works offline; a People Manager may not publish; TC-PUB-08: all its tabs in one file, the tabs ticked in the pop-up', async () => {
  const { page, errors } = await open({ azure: true })
  await teamOverview(page)
  // PUB-01, PUB-12: the button in the page actions; the pop-up says what the file holds and what is left out.
  await page.getByRole('button', { name: 'Publish interactive HTML…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Publish interactive HTML' })
  // PUB-16: every tab listed and ticked; the tables of each tab read, named “Tab — Table”.
  const tabs = dialog.getByRole('group', { name: 'Tabs' })
  const tabNames = ['Overview', 'Team members', 'Workload', 'Streams', 'Plan quality', 'Utilization']
  for (const name of tabNames) assert.equal(await tabs.getByRole('checkbox', { name, exact: true }).isChecked(), true, `${name} is ticked`)
  // PUB-17: the essentials only — the counts, the filters, what is not in the file, the file.
  await dialog.getByText(/^6 tables \(10 rows\) and 16 tiles\./).waitFor()
  await dialog.getByText(/^Filters: .*Period: /).waitFor()
  const notIn = await dialog.getByText(/^Not in the file: charts, /).innerText()
  for (const name of ['Workload — Forecast by team member', 'Streams — Who works on each stream', 'Utilization — Utilization over the period']) assert.ok(notIn.includes(name), `${name} is named as not in the file`)
  assert.equal(await dialog.getByText(/published now only|Names in the other tables|offline file in the viewer/).count(), 0, 'no explanations in the pop-up')
  await dialog.getByText(/^Team Capacity\.html — chosen on Publish now\.$/).waitFor()
  // PUB-08: the safe choices first.
  const people = dialog.getByRole('group', { name: 'People’s figures' })
  assert.equal(await people.getByRole('radio', { name: 'Totals only' }).isChecked(), true)
  assert.equal(await people.getByRole('checkbox', { name: 'Hide figures from fewer than 3 people' }).isChecked(), true)
  await dialog.getByRole('button', { name: 'Publish now' }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.waitForFunction(() => window.__written.length === 1)
  const html = await page.evaluate(() => window.__written[0])
  for (const name of synthetic) assert.ok(!html.includes(name), `${name} is not in the file`)
  assert.ok(!html.includes('37.83'), 'the hours of the stream of 1 person are not in the file')
  const data = dataOf(html)
  assert.equal(data.kind, 'page')
  const capacity = ['Recorded utilization by month', 'Change by stream'].map((name) => `Workload — ${name}`)
  assert.deepEqual(data.page.tables.map((table) => table.name), ['Team members — Team capacity', ...capacity, 'Streams — Planned demand and effort per stream', 'Plan quality — Health by month', 'Plan quality — Planning horizon & recording coverage'])
  assert.deepEqual(data.page.tables[2].rows.find((row) => row[0] === 'CP stream'), ['CP stream', hidden, hidden, hidden, hidden])
  assert.deepEqual(data.page.tables[1].rows.map((row) => row[0]), ['Selected team'], 'the person lines of the heat map are dropped')
  assert.deepEqual(data.meta.cut.filter((entry) => !entry.includes('Period: ') && !entry.includes('Month: ')), [`Tabs: ${tabNames.join(', ')}`], 'nothing filtered: the period and the tabs are written')
  assert.equal(data.meta.cut.filter((entry) => entry.startsWith('Period: ')).length, 1)

  // PUB-11: the file on its own, from file://, every other request refused.
  const viewer = await viewerOf(html, 'Team Capacity.html')
  await viewer.file.locator('.pv-header .eyebrow', { hasText: 'PUBLISHED PAGE · ' }).waitFor()
  await viewer.file.locator('.metric-grid article', { hasText: 'Planned utilization' }).waitFor()
  const stream = await panelRows(viewer.file, 'Workload — Change by stream')
  assert.deepEqual(stream.find((row) => row[0] === 'CP stream'), ['CP stream', hidden, hidden, hidden, hidden])
  assert.equal(await viewer.file.locator('.pv-banner').count(), 0, 'no names banner')
  assert.deepEqual(viewer.requests, [])
  assert.deepEqual(viewer.problems, [])
  await viewer.close()

  // PUB-08, PUB-10: By team member, with names — the warning in the pop-up and in the file; the same file overwritten.
  await page.getByRole('button', { name: 'Publish interactive HTML…' }).click()
  // PUB-16: a tab unticked is left out; none ticked cannot be published.
  for (const name of tabNames) await tabs.getByRole('checkbox', { name, exact: true }).uncheck()
  await dialog.getByText('Tick at least one tab of Team Capacity to publish.').waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Publish now' }).isDisabled(), true)
  await tabs.getByRole('checkbox', { name: 'Workload', exact: true }).check()
  await dialog.getByRole('radio', { name: 'By team member, with names' }).check()
  await dialog.getByText('Each team member’s figures, with names, will be in the file.').waitFor()
  assert.equal(await dialog.getByRole('checkbox', { name: 'Hide figures from fewer than 3 people' }).isDisabled(), true)
  await dialog.getByRole('button', { name: 'Publish now' }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.waitForFunction(() => window.__written.length === 2)
  const named = await page.evaluate(() => window.__written[1])
  const names = dataOf(named)
  assert.ok(names.page.tables.some((table) => table.name === 'Workload — Forecast by team member'))
  assert.ok(names.page.tables.every((table) => table.name.startsWith('Workload — ')), 'only the ticked tab')
  assert.ok(names.meta.cut.includes('Tabs: Workload'))
  assert.ok(named.includes('Diya Sharma') && named.includes('37.83'))
  const second = await viewerOf(named, 'Team Capacity.html')
  await second.file.locator('.pv-banner', { hasText: 'Named team members’ figures.' }).waitFor()
  assert.ok((await panelRows(second.file, 'Workload — Forecast by team member')).some((row) => row[0].startsWith('Diya Sharma')))
  assert.deepEqual(second.requests, [])
  await second.close()
  assert.deepEqual(errors, [])

  // PUB-03: a People Manager sees Team Capacity but may not publish: the button is disabled and says why.
  const member = await open({ azure: true, role: 'People Manager' })
  await member.page.locator('.sidebar nav button', { hasText: 'Team Capacity' }).first().click()
  await member.page.locator('header.topbar h1', { hasText: 'Team Capacity' }).waitFor()
  const button = member.page.getByRole('button', { name: 'Publish interactive HTML…' })
  await member.page.getByText('Your role does not allow “Publish report pages as interactive HTML”.', { exact: false }).first().waitFor()
  assert.equal(await button.isDisabled(), true)
})

