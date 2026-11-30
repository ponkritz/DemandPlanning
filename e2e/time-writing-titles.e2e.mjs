import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { loadSample, navigate, openPage, startApp, text } from './helpers.mjs'

// Time Writing titles follow the Feature name (BKL-36 changed 30 Nov 2026, BKL-54, CON-144; TC-CON-105 UAT, TC-BKL-43).
// Against a mocked dev.azure.com that records every PATCH: Features renamed directly in Azure DevOps leave their Time
// Writing stories ("… | Time Writing", "… _ time writing") and month Tasks on the old name. Backlog Health → Fix Time
// Writing titles… previews them (Feature, ID, type, from → to), the renames the rules prove ticked and a story whose
// name is not an earlier title unticked, and renames the ticked ones as a background job (only the title, each at its
// revision). The Time Writing page renames the person's own Features' titles by itself when it loads. With the
// synthetic sample the action is disabled with its reason. Synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }

const now = new Date()
const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const me = 'lead@example.com', other = 'ben.okafor@example.com'
const raw = (id, type, title, parent, who = me) => ({ id, rev: 3, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: who === me ? 'Lea Lead' : 'Ben Okafor', uniqueName: who } } })
const worldOf = () => [
  raw(100, 'Epic', 'Quality stream', undefined),
  // Renamed in Azure DevOps from "Core platform": the person's story made by hand with " | ", and its month Task.
  raw(200, 'Feature', 'Core platform 2', 100, other), raw(201, 'User Story', 'Core platform | Time Writing', 200, other), raw(202, 'Task', `${month} | Core platform`, 201, other),
  // Renamed from "Lab tools": a story without month Tasks, proven by the Feature's title history only.
  raw(300, 'Feature', 'Lab instruments', 100, other), raw(301, 'User Story', 'Lab tools _ time writing', 300, other),
  // A story named after something that never was the Feature's title: listed unticked, never renamed by itself.
  raw(400, 'Feature', 'Reports', 100, other), raw(401, 'User Story', 'Ben Okafor - Time Writing', 400, other),
  // In line: nothing to do.
  raw(500, 'Feature', 'Audit trail', 100, other), raw(501, 'User Story', 'Audit trail - Time Writing', 500, other), raw(502, 'Task', `${month} | Audit trail`, 501, other),
]
const history = { 300: [[undefined, 'Lab tools'], ['Lab tools', 'Lab instruments']], 400: [[undefined, 'Reports']] }
function fakeAzure(world = worldOf()) {
  const patches = []
  const route = (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    const updates = /\/_apis\/wit\/workItems\/(\d+)\/updates$/i.exec(path)
    if (updates) return json({ value: (history[Number(updates[1])] ?? []).map(([oldValue, newValue]) => ({ fields: { 'System.Title': { oldValue, newValue } } })) })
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
  return { route, patches, world }
}
// The titles each PATCH set, as "id:title".
const titles = (patches) => patches.flatMap((patch) => patch.body.filter((entry) => entry.path === '/fields/System.Title').map((entry) => `${patch.id}:${entry.value}`))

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
async function jobsPanel(page) {
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  await panel.waitFor()
  return panel
}
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

test('TC-CON-105: Backlog Health → Fix Time Writing titles… previews the stale titles (proven ticked, unproven not) and renames the ticked ones, keeping the separator and spelling', async () => {
  const { page, context, errors, azure } = await openApp()
  await navigate(page, 'Backlog Health')
  const fix = page.getByRole('button', { name: 'Fix Time Writing titles…' })
  await fix.waitFor()
  assert.equal(await fix.isEnabled(), true)
  await fix.click()
  const popup = page.getByRole('dialog', { name: 'Fix Time Writing titles' })
  await popup.locator('table tbody tr').first().waitFor()
  const rows = popup.locator('table tbody tr')
  assert.equal(await rows.count(), 4, 'two Features’ stories, one Task and the unproven story; Audit trail is in line')
  const row = (id) => rows.filter({ has: page.locator('a', { hasText: new RegExp(`^#${id}$`) }) })
  assert.match(await text(row(201)), /Core platform \| Time Writing → Core platform 2 \| Time Writing/)
  assert.match(await text(row(202)), new RegExp(`${month} \\| Core platform → ${month} \\| Core platform 2`))
  assert.match(await text(row(301)), /Lab tools _ time writing → Lab instruments _ time writing/, 'separator and spelling kept; proven by the title history')
  assert.match(await text(row(401)), /Not proven/)
  for (const id of [201, 202, 301]) assert.equal(await row(id).getByRole('checkbox').isChecked(), true, `#${id} ticked: the rules prove it`)
  assert.equal(await row(401).getByRole('checkbox').isChecked(), false, '#401 not ticked')
  await shot(page, 'time-writing-titles-1-preview')
  assert.deepEqual(azure.patches, [], 'nothing written by the preview')
  await popup.getByRole('button', { name: 'Rename 3 items' }).click()
  await popup.waitFor({ state: 'detached' })
  const panel = await jobsPanel(page)
  const job = panel.locator('li.job', { hasText: 'Fix Time Writing titles' })
  await job.getByText(/Time Writing titles renamed/).waitFor()
  assert.match(await text(job), /3 of 3 Time Writing titles renamed/)
  assert.deepEqual(titles(azure.patches).sort(), [`201:Core platform 2 | Time Writing`, `202:${month} | Core platform 2`, '301:Lab instruments _ time writing'].sort())
  assert.ok(azure.patches.every((patch) => patch.host === 'dev.azure.com' && patch.body.filter((entry) => entry.path?.startsWith('/fields/')).every((entry) => entry.path === '/fields/System.Title')), 'only the title is written, to dev.azure.com')
  assert.equal(azure.world.find((item) => item.id === 401).fields['System.Title'], 'Ben Okafor - Time Writing', 'the unticked story stays')
  await shot(page, 'time-writing-titles-2-jobs')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-BKL-43: when Time Writing loads, the person’s own Features renamed in Azure DevOps get their Time Writing titles renamed silently', async () => {
  const { page, context, errors, azure } = await openApp()
  // Make Core platform 2 the person's own: its month Task is assigned to them.
  azure.world.find((item) => item.id === 202).fields['System.AssignedTo'] = { displayName: 'Lea Lead', uniqueName: me }
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Time Writing')
  const expected = [`201:Core platform 2 | Time Writing`, `202:${month} | Core platform 2`]
  await until(page, () => expected.every((entry) => titles(azure.patches).includes(entry)))
  assert.deepEqual(titles(azure.patches).sort(), expected.sort(), 'only the person’s own Feature; nothing else written')
  assert.ok(!titles(azure.patches).some((entry) => entry.startsWith('301:') || entry.startsWith('401:')), 'other people’s Features are not checked on load')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-105: with the synthetic sample, Fix Time Writing titles… is disabled and says why', async () => {
  const { page, context } = await openPage(app, { roles: true })
  await loadSample(page)
  await navigate(page, 'Backlog Health')
  const fix = page.getByRole('button', { name: 'Fix Time Writing titles…' })
  await fix.waitFor()
  assert.equal(await fix.isDisabled(), true)
  assert.match(await text(page.locator('.page-toolbar .write-blocked')), /Synthetic sample data is loaded/)
  await context.close()
})

// Waits for a condition on the mocked server (the PATCHes it recorded), one animation frame of the page at a time —
// on what the step needs, never on time.
async function until(page, check) {
  for (let frames = 0; !check() && frames < 3000; frames += 1) await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))))
  assert.ok(check(), 'the expected writes arrived')
}
