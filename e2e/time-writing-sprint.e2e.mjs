import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// Time Writing items in the current PI + Sprint (BKL-60, BKL-61, ATM-33; TC-BKL-50 UAT, TC-BKL-49, TC-ATM-26). Against a
// mocked dev.azure.com that serves the team's iterations (a past Sprint and the current one under PI 99) and records
// every POST (create) and PATCH body: a month Time Writing Task added on Time Writing creates its Time Writing story and
// Task with the current Sprint's Iteration Path; Sprint check neither moves a Time Writing story in a past Sprint nor
// lets one cause or satisfy a state check, but lists it below a check marked "Time Writing · not counted" (ATM-33);
// Backlog Health lists the Time Writing items in In older Sprints with the marker and leaves them out of the tile
// number (CON-152, TC-CON-112); "Move Time Writing items to the current Sprint…" moves my open Time Writing story and month
// Tasks of this month and later still at the project root, with a PATCH of the Iteration Path only. Synthetic data only;
// every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }

const now = new Date()
const label = (months) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10) + 'T00:00:00Z'
const me = 'lead@example.com'
const root = 'Quality', pastSprint = 'Quality\\PI 99\\Sprint 99.1', currentSprint = 'Quality\\PI 99\\Sprint 99.2'
const iterations = [
  { name: 'PI 99', path: 'Quality\\PI 99', attributes: { startDate: day(-40), finishDate: day(40) } },
  { name: 'Sprint 99.1', path: pastSprint, attributes: { startDate: day(-20), finishDate: day(-6) } },
  { name: 'Sprint 99.2', path: currentSprint, attributes: { startDate: day(-5), finishDate: day(9) } },
]
const raw = (id, type, title, parent, state, iterationPath, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me }, ...fields } })
const worldOf = () => [
  raw(100, 'Epic', 'Quality stream', undefined, 'Active', root),
  // Created before BKL-60: the Time Writing story and two month Tasks (this month, next month) at the project root.
  raw(200, 'Feature', 'Core platform', 100, 'Active', 'Quality\\PI 99'), raw(201, 'User Story', 'Core platform - Time Writing', 200, 'Active', root),
  raw(202, 'Task', `${label(0)} | Core platform`, 201, 'New', root), raw(203, 'Task', `${label(1)} | Core platform`, 201, 'New', root),
  raw(210, 'User Story', 'Review deliverables', 200, 'Active', pastSprint),
  // A Time Writing story in a past Sprint: never listed by Move; its Active state is no reason to activate its New Feature.
  raw(300, 'Feature', 'Lab tools', 100, 'New', 'Quality\\PI 99'), raw(220, 'User Story', 'Lab tools - Time Writing', 300, 'Active', pastSprint), raw(221, 'Task', `${label(0)} | Lab tools`, 220, 'Active', pastSprint),
  // A Feature of mine without a month Task: suggested on Time Writing.
  raw(400, 'Feature', 'Data hub', 100, 'New', 'Quality\\PI 99'),
  // An Active Feature whose only Active User Story is its Time Writing story: flagged (ATM-33), the story listed below, marked.
  raw(500, 'Feature', 'Signal review', 100, 'Active', 'Quality\\PI 99'), raw(501, 'User Story', 'Signal review - Time Writing', 500, 'Active', currentSprint),
  raw(502, 'User Story', 'Check signal thresholds', 500, 'New', currentSprint),
]
function fakeAzure() {
  const world = worldOf(), patches = [], posts = []
  let nextId = 900
  const route = (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/teamsettings/iterations')) return json({ value: iterations })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    const create = /\/_apis\/wit\/workitems\/\$(.+)$/.exec(path)
    if (create && request.method() === 'POST') {
      const body = JSON.parse(request.postData() ?? '[]'), field = (name) => body.find((entry) => entry.path === `/fields/${name}`)?.value
      const validateOnly = url.searchParams.get('validateOnly') === 'true'
      posts.push({ type: create[1], host: url.hostname, validateOnly, body })
      if (validateOnly) return json({ id: -1, fields: {} })
      const parent = Number(/\/workItems\/(\d+)$/.exec(body.find((entry) => entry.path === '/relations/-')?.value?.url ?? '')?.[1])
      const item = raw(nextId += 1, create[1], field('System.Title'), parent, 'New', field('System.IterationPath') ?? root, { 'System.AreaPath': field('System.AreaPath'), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: field('System.AssignedTo') }, ...(field('System.Tags') ? { 'System.Tags': field('System.Tags') } : {}) })
      world.push(item)
      return json(item)
    }
    const update = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (update && request.method() === 'PATCH') {
      const item = world.find((entry) => entry.id === Number(update[1])), body = JSON.parse(request.postData() ?? '[]')
      patches.push({ id: item.id, host: url.hostname, body })
      for (const entry of body) if (entry.path?.startsWith('/fields/')) item.fields[entry.path.slice(8)] = entry.value
      item.rev += 1
      return json(item)
    }
    return json({ value: [] })
  }
  return { route, patches, posts, world }
}
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

async function openApp() {
  const azure = fakeAzure()
  const opened = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, roles: true, init: ({ list, email }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: [cloud], email: me } })
  await opened.context.route('https://dev.azure.com/**', azure.route)
  const dialog = opened.page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await opened.page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  await opened.page.reload()
  await opened.page.locator('.sidebar nav').waitFor()
  return { ...opened, azure }
}
const iterationOf = (body) => body.find((entry) => entry.path === '/fields/System.IterationPath')?.value

test('TC-BKL-50: Sprint check moves my open Time Writing items at the project root to the current PI + Sprint (PATCH bodies checked) and lists Time Writing items marked not counted (TC-ATM-26, TC-CON-112); TC-BKL-49: a new month Task and its Time Writing story are created in the current Sprint (POST bodies checked)', async () => {
  const { page, context, errors, azure } = await openApp()
  // TC-BKL-49: Time Writing → Data hub from the suggestions → Save: the story and the Task are created in Sprint 99.2.
  await navigate(page, 'Time Writing')
  const suggestion = page.locator('.act-suggest', { hasText: 'Data hub' })
  await suggestion.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'Save 1 activity' }).click()
  await page.locator('.act-message', { hasText: '1 activity added' }).waitFor()
  const created = azure.posts.filter((post) => !post.validateOnly)
  assert.deepEqual(created.map((post) => [post.type, post.body.find((entry) => entry.path === '/fields/System.Title').value, iterationOf(post.body)]), [
    ['User Story', 'Data hub - Time Writing', currentSprint],
    ['Task', `${label(0)} | Data hub`, currentSprint],
  ], 'the Time Writing story and the month Task carry the current PI + Sprint')
  assert.ok(azure.posts.every((post) => post.host === 'dev.azure.com' && iterationOf(post.body) === currentSprint), 'the validated requests too')
  assert.doesNotMatch(await text(page.locator('.act-message')), /project root/, 'no fallback note: the Sprint was found')

  // ATM-33 (TC-ATM-26): Sprint check lists the work story in the past Sprint, never the Time Writing story #220.
  await navigate(page, 'Sprint check')
  const panel = page.locator('article.panel', { has: page.getByRole('heading', { name: /^Time Writing items at the project root/ }) })
  await panel.getByText('3 open Time Writing items of yours are still at the project root (1 Time Writing story, 2 month Tasks).').waitFor()
  await page.getByRole('button', { name: 'Find current Sprint' }).click()
  const list = page.locator('ul.pick-list')
  await list.waitFor()
  assert.match(await text(list), /#210 Review deliverables/)
  assert.doesNotMatch(await text(list), /Time Writing/, 'no Time Writing story among the items to move')
  const checks = page.locator('article.state-checks')
  const flagged = checks.locator('tr.state-tree-row', { hasText: 'Signal review' })
  await flagged.getByText('The Feature is Active but none of its 1 User Story is Active: set at least one to Active.').waitFor()
  assert.equal(await checks.getByText(/Lab tools/).count(), 0, 'the Active Time Writing story #220 does not make its New Feature need Active')
  assert.equal(await checks.locator('tr.state-tree-row').count(), 1, 'only #500 is flagged: its Active Time Writing story #501 does not satisfy the rule')
  await flagged.getByRole('button', { name: 'Choose a User Story' }).click()
  const twChild = checks.locator('tr.state-tree-child', { hasText: '#501' })
  await twChild.locator('.pill', { hasText: 'Time Writing · not counted' }).waitFor()
  assert.equal(await twChild.getByRole('button').count(), 0, 'the Time Writing story is listed, not offered Active')
  await checks.locator('tr.state-tree-child', { hasText: '#502' }).getByRole('button', { name: 'Set User Story to Active' }).waitFor()
  await shot(page, 'time-writing-sprint-0-state-checks')

  // TC-BKL-50: the one-off move, confirmed in a pop-up naming the items and the Sprint.
  const before = azure.patches.length
  await panel.getByRole('button', { name: 'Move Time Writing items to the current Sprint…' }).click()
  const modal = page.getByRole('dialog', { name: 'Move Time Writing items to the current Sprint' })
  await modal.getByText(/move from the project root to PI 99 › Sprint 99\.2/).waitFor()
  const table = await text(modal.locator('table'))
  for (const id of ['#201', '#202', '#203']) assert.match(table, new RegExp(id))
  assert.doesNotMatch(table, /#220|#221|#210/, 'only the items at the project root')
  await shot(page, 'time-writing-sprint-1-confirm')
  await modal.getByRole('button', { name: 'Move 3 items' }).click()
  await page.locator('.jobs-button').click()
  const jobs = page.getByRole('dialog', { name: 'Background jobs' })
  const job = jobs.locator('li.job', { hasText: 'Move 3 Time Writing items' })
  await job.getByText(/3 of 3 moved to PI 99 › Sprint 99\.2/).waitFor()
  const moved = azure.patches.slice(before)
  assert.deepEqual(moved.map((patch) => patch.id).sort(), [201, 202, 203])
  for (const patch of moved) {
    assert.equal(patch.host, 'dev.azure.com')
    assert.deepEqual(patch.body, [{ op: 'test', path: '/rev', value: 1 }, { op: 'add', path: '/fields/System.IterationPath', value: currentSprint }], 'the Iteration Path only; the state stays')
  }
  await jobs.getByRole('button', { name: 'Close', exact: true }).click()
  await panel.getByText('No Time Writing item of yours is left at the project root.').waitFor()
  await shot(page, 'time-writing-sprint-2-moved')

  // CON-152 (TC-CON-112): Backlog Health lists the Time Writing story #220 and month Task #221 left in the ended Sprint,
  // marked, after the work story #210, and the tile counts only #210.
  await navigate(page, 'Backlog Health')
  const tile = page.locator('.metric-grid article', { hasText: 'In older Sprints' })
  await tile.locator('small', { hasText: '+ 2 Time Writing, not counted' }).waitFor()
  assert.equal(await text(tile.locator('strong')), '1', 'the tile number leaves the Time Writing items out')
  assert.equal(await text(page.getByRole('tab', { name: /^In older Sprints/ })), 'In older Sprints (1)')
  const health = page.locator('article.table-panel', { has: page.getByRole('heading', { name: 'In older Sprints' }) })
  const twRow = health.locator('tbody tr', { hasText: '#220' })
  await twRow.locator('.pill', { hasText: 'Time Writing · not counted' }).waitFor()
  await health.locator('tbody tr', { hasText: '#221' }).locator('.pill', { hasText: 'Time Writing · not counted' }).waitFor()
  assert.equal(await health.locator('tbody tr', { hasText: '#210' }).locator('.pill', { hasText: 'not counted' }).count(), 0, 'the work story is not marked')
  const ids = await health.locator('tbody tr td:first-child').allInnerTexts()
  assert.deepEqual(ids.map((entry) => entry.trim()), ['#210', '#220', '#221'], 'the counted row first, then the Time Writing items')
  assert.match(await text(health.locator('.record-count')), /^1 item \(\+ 2 Time Writing, not counted\)$/)
  await shot(page, 'time-writing-sprint-3-backlog-health')
  assert.deepEqual(errors, [])
  await context.close()
})
