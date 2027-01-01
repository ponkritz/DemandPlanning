import { reportTargetId } from '../src/publishReport.ts'
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { navigate, openPage, startApp, text, toggleFilter } from './helpers.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// PUB-18…PUB-20 (TC-PUB-13, UAT): Team Capacity's schedule on this computer, run the next time the page is open. A Product
// Owner against a mocked GitHub and a fake dev.azure.com (the synthetic month Tasks of TC-PUB-06), showSaveFilePicker
// replaced by a stub that keeps what is written, and the page's clock installed so that time is moved on, never waited
// for: the schedule is saved with Utilization unticked; nothing runs while Team Capacity is not open; opened after the
// time it publishes once — with the Stream filter on screen then, "(scheduled publish)" in the header — and not again a
// minute later. With the right taken away (the roles file changed in Git, loaded quietly) the next run fails: the page
// shows the warning, Background jobs the failure, the file is unchanged, and Remove schedule ends it.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const email = 'po@example.com'
// The fake Time Writing data: month Tasks of this month under a "… - Time Writing" User Story of each Feature.
// A fixed day in the last month of a quarter: in its first month there is nothing to compare month on month.
const today = new Date('2026-12-15T10:00:00Z')
const month = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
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
const connection = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: email }
// The roles file: everyone a Product Owner who also sees Team insights (Team Capacity); `publish` false takes "Publish report
// pages as interactive HTML" away from the role.
const roles = (publish) => { const policy = defaultPolicy(); policy.defaultRole = 'Product Owner'; policy.roles['Product Owner'].areas.push('insights'); if (!publish) policy.roles['Product Owner'].actions = policy.roles['Product Owner'].actions.filter((key) => key !== 'pages.publish'); return serializeAccess(policy) }
const init = ({ work, list }) => {
  localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-work-email-v1', work)
  window.__written = []
  // As the browser (e2e/publish-report-page.e2e.mjs): an id of letters, digits, _ and - only, up to 32 characters.
  window.showSaveFilePicker = async (options) => { if (options.id !== undefined && !/^[A-Za-z0-9_-]{0,32}$/.test(options.id)) throw new TypeError(`Failed to execute 'showSaveFilePicker' on 'Window': ID '${options.id}' contains invalid characters.`); return ({ kind: 'file', name: options.suggestedName, queryPermission: async () => 'granted', requestPermission: async () => 'granted',
    createWritable: async () => { const parts = []; return { write: async (data) => { parts.push(typeof data === 'string' ? data : await data.text()) }, close: async () => { window.__written.push(parts.join('')) } } } }) }
}

const dataOf = (html) => { const start = html.indexOf('id="dp-published">') + 'id="dp-published">'.length; return JSON.parse(html.slice(start, html.indexOf('</script>', start))) }
async function viewerOf(html) {
  const dir = mkdtempSync(join(tmpdir(), 'dph-schedule-'))
  const path = join(dir, 'Team Capacity.html')
  writeFileSync(path, html)
  const viewer = await app.browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await viewer.route(/^(?!file:)/, (route) => route.abort())
  const file = await viewer.newPage()
  await file.goto(pathToFileURL(path).href)
  await file.locator('.pv-header').waitFor()
  return { file, close: async () => { await viewer.close(); rmSync(dir, { recursive: true, force: true }) } }
}
async function teamOverview(page) {
  await navigate(page, 'Team Capacity')
  // CAP-123: the quarter of the month, so the month-to-month tables have two months to compare.
  await page.getByLabel('Period', { exact: true }).selectOption('months')
  await page.locator('header.topbar h1', { hasText: 'Team Capacity' }).waitFor()
  await page.getByRole('tab', { name: 'Workload' }).click()
  await page.locator('table[data-publish-name="Change by stream"] tbody tr', { hasText: 'DP stream' }).waitFor()
}
const hhmm = (at) => `${String(at.getUTCHours()).padStart(2, '0')}:${String(at.getUTCMinutes()).padStart(2, '0')}`

// Git storage with only the roles file; git.publish false: the right taken away.
const fakeGit = (git) => (route) => {
  const request = route.request(), url = new URL(request.url())
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(url.pathname)) return json({ name: 'main' }) // GIT-25: the branch can be read
  if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
  if (url.pathname === '/repos/example/storage/commits') return json([])
  if (request.method() !== 'GET') return json({ message: 'Invalid request' }, 422)
  const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
  if (!match) return json({ message: 'Not Found' }, 404)
  const path = decodeURIComponent(match[1]), sha = git.publish ? 'roles-1' : 'roles-2'
  // GIT-15, GIT-23: the open-app check lists the root folder; a newer access.json is loaded quietly.
  if (path === '') return json([{ type: 'file', name: 'access.json', path: 'access.json', sha }])
  if (path === 'access.json') return json({ type: 'file', encoding: 'base64', content: Buffer.from(roles(git.publish)).toString('base64'), sha })
  return json({ message: 'Not Found' }, 404)
}

test('TC-PUB-13: Schedule Team Capacity, published the next time it is opened', async () => {
  const git = { publish: true }
  const { page, context, errors } = await openPage(app, { init, initArg: { work: email, list: [connection] }, routes: (context) => context.clock.install({ time: today }) })
  await context.route('https://dev.azure.com/**', fakeAzure)
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await context.route('https://api.github.com/**', fakeGit(git))
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  const dialog = page.getByRole('dialog', { name: 'Publish interactive HTML' })
  const schedule = dialog.getByRole('group', { name: 'Schedule' })
  const publishButton = page.getByRole('button', { name: 'Publish interactive HTML…' })
  const written = () => page.evaluate(() => window.__written.length)

  // (1)–(2) Before a file is chosen: Off, the group disabled with the reason.
  await teamOverview(page)
  await publishButton.click()
  await dialog.getByText(/^\d+ tables \(\d+ rows\) and \d+ tiles\./).waitFor()
  assert.equal(await schedule.getByRole('radio', { name: 'Off', exact: true }).isChecked(), true, 'Off by default')
  assert.equal(await schedule.getByRole('radio', { name: 'Daily', exact: true }).isDisabled(), true)
  assert.equal(await schedule.getByRole('button', { name: 'Save schedule', exact: true }).isDisabled(), true)
  await dialog.getByText('Choose the file first: Publish now asks where to save it.', { exact: true }).waitFor()
  // PUB-17, PUB-18: only Off / Daily / Weekly, Save schedule and one line.
  assert.deepEqual(await schedule.getByRole('radio').evaluateAll((list) => list.map((radio) => radio.parentElement.textContent.trim())), ['Off', 'Daily', 'Weekly'])
  assert.equal(await text(schedule), 'Schedule Off Daily Weekly Runs when you open Team Capacity here after that time, with the filters on screen then. Save schedule')

  // (3) Publish now (the stub picks "Team Capacity.html"), then the schedule: Utilization unticked, Daily 5 minutes ahead.
  await dialog.getByRole('button', { name: 'Publish now', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.waitForFunction(() => window.__written.length === 1)
  await publishButton.click()
  await dialog.getByText('Team Capacity.html', { exact: true }).waitFor()
  await dialog.getByRole('group', { name: 'Tabs' }).getByRole('checkbox', { name: 'Utilization', exact: true }).uncheck()
  await schedule.getByRole('radio', { name: 'Daily', exact: true }).check()
  const at = hhmm(new Date(await page.evaluate(() => Date.now()) + 5 * 60_000))
  await schedule.getByLabel('Time', { exact: true }).fill(at)
  // With names: the saved line says so; then saved again with Totals only (the safe choice, used below).
  await dialog.getByRole('radio', { name: 'By team member, with names' }).check()
  await schedule.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await schedule.getByText(`Saved: Daily at ${at}, by team member, with names.`, { exact: true }).waitFor()
  await dialog.getByRole('radio', { name: 'Totals only' }).check()
  await schedule.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await schedule.getByText(`Saved: Daily at ${at}.`, { exact: true }).waitFor()
  await schedule.getByText('Runs when you open Team Capacity here after that time, with the filters on screen then.', { exact: true }).waitFor()
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  // The filter on screen at the next run (remembered on this computer, not with the schedule): Stream DP.
  await toggleFilter(page, 'Stream', 'DP stream')
  await page.getByRole('button', { name: /^Stream: / }).filter({ hasText: 'DP stream' }).waitFor()

  // (4) Away from Team Capacity, the time passes: nothing runs.
  await navigate(page, 'Home')
  await page.clock.fastForward('10:00')
  assert.equal(await written(), 1, 'nothing written while Team Capacity is not open')
  const jobsButton = page.locator('.jobs-button')
  const jobs = page.getByRole('dialog', { name: 'Background jobs' })
  const scheduledJobs = jobs.locator('li', { has: page.getByText('Scheduled publish · Team Capacity', { exact: true }) })
  await jobsButton.click()
  await jobs.waitFor()
  assert.equal(await scheduledJobs.count(), 0)
  await jobsButton.click()
  await jobs.waitFor({ state: 'detached' })

  // (5)–(6) Opened: one scheduled publish, with the filters on screen and the saved tabs and choices.
  await teamOverview(page)
  await page.waitForFunction(() => window.__written.length === 2)
  await jobsButton.click()
  await scheduledJobs.filter({ hasText: /Published Team Capacity \(\d+ tables?, \d+ rows?, \d+ tiles?\) to Team Capacity\.html/ }).waitFor()
  assert.equal(await scheduledJobs.count(), 1)
  await jobsButton.click()
  await jobs.waitFor({ state: 'detached' })
  const html = await page.evaluate(() => window.__written[1])
  const data = dataOf(html)
  assert.equal(data.meta.scheduled, true)
  assert.ok(data.meta.cut.includes('Stream: DP stream'), 'the filter on screen then')
  assert.ok(data.meta.cut.includes('Tabs: Overview, Team members, Workload, Streams, Plan quality'), 'Utilization unticked')
  assert.ok(data.page.tables.every((table) => !table.name.startsWith('Utilization — ')))
  assert.deepEqual(data.page.people, { names: false, hideSmall: true }, 'Totals only')
  for (const name of ['Ana Costa', 'Ben Okafor', 'Chen Wei', 'Diya Sharma']) assert.ok(!html.includes(name), `${name} is not in the file`)
  const viewer = await viewerOf(html)
  assert.match(await text(viewer.file.locator('.pv-published')), /^Published by .+ on .+ \(scheduled publish\)$/)
  assert.match(await text(viewer.file.locator('.pv-cut')), /^Data published: .*Stream: DP stream/)
  await viewer.close()
  // A further minute: no second run.
  await page.clock.fastForward('01:00')
  await page.locator('table[data-publish-name="Change by stream"] tbody tr', { hasText: 'DP stream' }).waitFor()
  assert.equal(await written(), 2, 'one run')

  // (7) The pop-up shows the last run.
  await publishButton.click()
  await schedule.getByText(/^Last run .+: Published Team Capacity \(.+\) to Team Capacity\.html \(\d+ KB\)\.$/).waitFor()
  assert.equal(await schedule.getByRole('radio', { name: 'Daily', exact: true }).isChecked(), true)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })

  // (8) The right taken away in Git (loaded quietly by the open-app check), the next day after the time: the run fails.
  await navigate(page, 'Home')
  git.publish = false
  const note = page.locator('.access-changed-note')
  for (let i = 0; i < 6 && !(await note.count()); i++) {
    await page.clock.fastForward('05:01')
    await note.waitFor({ timeout: 3000 }).catch(() => {})
  }
  await note.waitFor()
  await page.clock.fastForward('24:00:00')
  await navigate(page, 'Team Capacity')
  const warning = page.locator('.publish-schedule-failed')
  await warning.waitFor()
  assert.match(await text(warning), /^The scheduled publish of Team Capacity at .+ failed: Your role does not allow “Publish report pages as interactive HTML”.*\. Remove schedule$/)
  assert.equal(await publishButton.isDisabled(), true)
  await jobsButton.click()
  await scheduledJobs.filter({ hasText: 'Your role does not allow' }).waitFor()
  assert.equal(await scheduledJobs.count(), 2)
  await jobsButton.click()
  await jobs.waitFor({ state: 'detached' })
  assert.equal(await written(), 2, 'the file is unchanged')
  // Remove schedule: the warning goes, the schedule is gone from this computer, no further run.
  await warning.getByRole('button', { name: 'Remove schedule', exact: true }).click()
  await warning.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('demand-planning-publish-schedule-v1') ?? '{}')).filter((id) => id.startsWith('report--')).length), 0)
  await page.clock.fastForward('24:00:00')
  assert.equal(await written(), 2)
  assert.equal(await warning.count(), 0)
  // (9) CAP-121: a schedule kept for the former page Team overview does not run; Team Capacity says so and removes it.
  await navigate(page, 'Home')
  await page.evaluate((id) => { localStorage.setItem('demand-planning-publish-schedule-v1', JSON.stringify({ [id]: { mode: 'daily', day: 1, time: '10:00', setAt: '2026-01-01T10:00:00.000Z' } })) }, reportTargetId('overview'))
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Team Capacity')
  await warning.waitFor()
  assert.match(await text(warning), /^The scheduled publish of Team overview has stopped: its tabs are on Team Capacity now\./)
  await warning.getByRole('button', { name: 'Remove the old schedule', exact: true }).click()
  await warning.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PUB-14: a due schedule waits for the fetch; a schedule removed in another tab stays removed', async () => {
  const { page, context, errors } = await openPage(app, { init, initArg: { work: email, list: [connection] }, routes: (context) => context.clock.setFixedTime(today) })
  let open = () => {}, gate = Promise.resolve()
  await context.route('https://dev.azure.com/**', async (route) => { await gate; return fakeAzure(route) })
  await context.route('https://api.github.com/**', fakeGit({ publish: true }))
  const id = reportTargetId('teamcapacity'), key = 'demand-planning-publish-schedule-v1'
  const due = { mode: 'daily', day: 1, time: '00:00', setAt: new Date(today.getTime() - 3 * 86_400_000).toISOString() }
  // The data of a first visit is kept in this browser; at the next start the page shows it while the fetch still runs.
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await teamOverview(page)
  const stored = () => page.evaluate(() => new Promise((resolve) => { const open = indexedDB.open('demand-planning-data-v1'); open.onsuccess = () => { const get = open.result.transaction('snapshots').objectStore('snapshots').get('current'); get.onsuccess = () => { resolve(JSON.stringify(get.result ?? '').includes('Ana Costa')); open.result.close() } } }))
  while (!await stored()) await new Promise((resolve) => setTimeout(resolve, 50))
  gate = new Promise((resolve) => { open = resolve })
  await page.evaluate(([name, value]) => localStorage.setItem(name, value), [key, JSON.stringify({ [id]: due })])
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  const entry = () => page.evaluate(([name, at]) => JSON.parse(localStorage.getItem(name) ?? '{}')[at] ?? null, [key, id])
  await teamOverview(page)
  await page.locator('.jobs-button').click()
  const jobs = page.getByRole('dialog', { name: 'Background jobs' })
  await jobs.getByText('Fetch Azure DevOps at start').waitFor()
  assert.equal((await entry()).lastRun, undefined, 'the page shows tables but the fetch is still running: the run waits, uncounted')
  // The fetch ends: the run is due, and counted (no file was chosen on this computer, so it says so).
  open()
  await page.locator('.publish-schedule-failed').waitFor()
  assert.ok((await entry()).lastRun)
  // Another tab removes the schedule: this one follows at once and does not write it back.
  const other = await context.newPage()
  await other.goto(page.url())
  await other.evaluate((name) => localStorage.setItem(name, '{}'), key)
  await page.locator('.publish-schedule-failed').waitFor({ state: 'detached' })
  assert.equal(await entry(), null)
  assert.deepEqual(errors, [])
  await context.close()
})
