import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { seedState } from '../src/seed.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// CAP-76 (TC-CAP-46 UAT): on Time Writing a person changes the hours of a holiday of their own region; everyone's holiday
// needs the right to edit the holidays. Against a mocked dev.azure.com that records every PATCH. Synthetic data only;
// every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const now = new Date()
const label = (months) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
// Planning of this month locks at the end of the 5th (UTC, the default): before it both fields are written, after it only Completed Work.
const planOpen = now.getUTCDate() <= 5
const me = 'lead@example.com', absence = defaultCapacitySettings.absenceEpicId
const raw = (id, type, title, parent, state, who, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...(who ? { 'System.AssignedTo': { displayName: who === me ? 'Lea Lead' : who, uniqueName: who } } : {}), ...fields } })
const hours = (plan) => ({ 'Microsoft.VSTS.Scheduling.OriginalEstimate': plan })
const worldOf = () => [
  raw(100, 'Epic', 'Quality stream', undefined, 'Active'),
  raw(200, 'Feature', 'Core platform', 100, 'Active'), raw(201, 'User Story', 'Core platform - Time Writing', 200, 'Active', me), raw(202, 'Task', `${label(0)} | Core platform`, 201, 'Active', me, hours(40)),
  raw(absence, 'Epic', 'Team Holidays and Training', undefined, 'Active'),
  raw(300, 'Feature', 'Public Holidays - Netherlands', absence, 'Active'), raw(301, 'User Story', 'Public Holidays - Netherlands - Time Writing', 300, 'Active'),
  raw(303, 'Task', `${label(0)} | Kings Day`, 301, 'Active', undefined, hours(8)),
  raw(400, 'Feature', 'Company days', 100, 'Active'), raw(401, 'User Story', 'Company days - Time Writing', 400, 'Active'),
  raw(403, 'Task', `${label(0)} | Year-end shutdown`, 401, 'Active', undefined, hours(16)),
]
function fakeAzure() {
  const world = worldOf(), patches = []
  const route = (route) => {
    const request = route.request(), url = new URL(request.url()), path = decodeURIComponent(url.pathname)
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: absence } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    const update = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (update && request.method() === 'PATCH') {
      const item = world.find((entry) => entry.id === Number(update[1])), body = JSON.parse(request.postData() ?? '[]')
      patches.push({ id: item.id, host: url.hostname, body })
      for (const entry of body) if (entry.path?.startsWith('/fields/')) item.fields[entry.path.slice(8)] = entry.value
      item.rev += 1
      return json(item)
    }
    const single = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (single) return json(world.find((entry) => entry.id === Number(single[1])) ?? {}, world.some((entry) => entry.id === Number(single[1])) ? 200 : 404)
    return json({ value: [] })
  }
  return { route, patches }
}
// Lea's region is the Netherlands (People profile); the Company days Feature is mapped as a holiday for everyone.
const data = { ...seedState, resourceProfiles: { 'Lea Lead': { listed: true, region: 'Netherlands' } }, capacitySettings: { ...defaultCapacitySettings, sharedTime: [{ id: 400, kind: 'holiday', scope: 'everyone' }] } }
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

async function openApp(role) {
  const azure = fakeAzure()
  const opened = await openPage(app, { width: 1440, height: 900, roles: role, init: ({ list, email, data }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    if (!sessionStorage.getItem('holiday-hours-fixture')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data)); sessionStorage.setItem('holiday-hours-fixture', 'loaded') }
  }, initArg: { list: [cloud], email: me, data } })
  await opened.context.route('https://dev.azure.com/**', azure.route)
  const dialog = opened.page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await opened.page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  await opened.page.reload()
  await opened.page.locator('.sidebar nav').waitFor()
  return { ...opened, azure }
}

test('TC-CAP-46: Time Writing — a Team Member changes the hours of their own region’s holiday; everyone’s holiday needs the right to edit the holidays', async () => {
  const { page, context, errors, azure } = await openApp('Team Member')
  await navigate(page, 'Time Writing')
  // ACT-38: the holidays are rows of the Leave and holidays block only (no card of their own).
  const block = page.locator('.data-table.act-table')
  const kings = block.locator('tbody tr.act-absence', { has: page.getByRole('link', { name: '#303', exact: true }) })
  await kings.waitFor()
  assert.match(await text(block.locator('.act-leave-note')), /^Public holidays · Netherlands: 24 h, added for everyone in Netherlands and already taken off your capacity — do not add them as leave\.$/)
  assert.equal(await page.locator('.act-holidays').count(), 0, 'no separate holidays card')
  const shutdown = block.locator('tbody tr.act-absence', { has: page.getByRole('link', { name: '#403', exact: true }) })
  assert.equal(await shutdown.getByRole('button', { name: 'Edit the hours of Year-end shutdown' }).isDisabled(), true, 'everyone’s holiday needs the right')
  assert.match(await text(shutdown), /This holiday is for everyone: changing it needs the right to edit the holidays/)
  await kings.getByRole('button', { name: 'Edit the hours of Kings Day' }).click()
  const dialog = page.getByRole('dialog', { name: 'Hours of Kings Day' })
  await dialog.waitFor()
  assert.match(await text(dialog), /added for everyone in Netherlands: the new hours change their capacity/)
  const field = dialog.getByLabel('Hours of Kings Day')
  assert.equal(await field.inputValue(), '8')
  await field.fill('-2')
  await dialog.getByRole('alert').filter({ hasText: 'Hours must be a number from 0 to 1,000.' }).waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Save hours' }).isDisabled(), true)
  await field.fill('4')
  await dialog.getByRole('button', { name: 'Save hours' }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('.act-message', { hasText: /Kings Day \(#303\) is now 4 h for Netherlands/ }).waitFor()
  const patch = azure.patches.find((entry) => entry.id === 303)
  assert.equal(patch.host, 'dev.azure.com')
  const written = Object.fromEntries(patch.body.filter((entry) => entry.path.startsWith('/fields/Microsoft.VSTS.Scheduling.')).map((entry) => [entry.path.slice(34), entry.value]))
  assert.deepEqual(written, planOpen ? { OriginalEstimate: 4, CompletedWork: 4 } : { CompletedWork: 4 }, 'the hours follow the month’s planning lock')
  assert.deepEqual(azure.patches.map((entry) => entry.id).filter((id) => id !== 303), [], 'nothing else is written')
  await page.waitForFunction(() => [...document.querySelectorAll('.data-table.act-table tbody tr.act-absence')].some((row) => row.querySelector('a[href*="303"]') && [...row.querySelectorAll('input.act-hours')].some((input) => input.value === '4')))
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-ACT-30: Time Writing — the holidays of the month are rows of the Leave and holidays block, each with Edit hours…, even when their Task is not the person’s', async () => {
  const { page, context, errors, azure } = await openApp('Team Member')
  await navigate(page, 'Time Writing')
  const activities = page.locator('.data-table.act-table')
  const rowOf = (task) => activities.locator('tbody tr.act-absence', { has: page.getByRole('link', { name: `#${task}`, exact: true }) })
  const kings = rowOf(303), shutdown = rowOf(403)
  await kings.waitFor()
  // Both holidays of the month sit below the divider, as public holidays, though their month Tasks are assigned to nobody.
  await activities.locator('tbody tr.act-absence-head').waitFor()
  const order = await activities.locator('tbody tr').evaluateAll((rows) => rows.map((row) => row.classList.contains('act-absence-head') ? 'divider' : row.querySelector('a.act-id')?.textContent ?? row.textContent.slice(0, 20)))
  assert.ok(order.indexOf('divider') >= 0 && order.indexOf('divider') < order.findIndex((entry) => /Public Holidays - Netherlands|#300/.test(entry)), `holidays after the divider: ${order.join(' | ')}`)
  for (const [row, name, scope] of [[kings, 'Kings Day', 'everyone in Netherlands'], [shutdown, 'Year-end shutdown', 'everyone']]) {
    assert.equal(await text(row.locator('.act-kind')), 'Public holiday')
    assert.match(await text(row.locator('td small').first()), new RegExp(`${name} · for ${scope} · Added for you`))
    // Shown only: their hours are read-only in the table, and nothing to close.
    assert.equal(await row.getByRole('textbox', { name: /^Planned hours for / }).isDisabled(), true)
    assert.equal(await row.getByRole('textbox', { name: /^Actual hours for / }).isDisabled(), true)
  }
  assert.equal(await kings.getByRole('textbox', { name: /^Planned hours for / }).inputValue(), '8')
  // Everyone's holiday needs the right to edit the holidays (CAP-76): the reason is shown with the disabled button.
  assert.equal(await shutdown.getByRole('button', { name: 'Edit the hours of Year-end shutdown' }).isDisabled(), true)
  assert.match(await text(shutdown), /This holiday is for everyone: changing it needs the right to edit the holidays/)
  // Their own region's holiday: Edit hours… in the block opens the same pop-up and writes only that Task.
  await kings.getByRole('button', { name: 'Edit the hours of Kings Day' }).click()
  const dialog = page.getByRole('dialog', { name: 'Hours of Kings Day' })
  await dialog.waitFor()
  await dialog.getByLabel('Hours of Kings Day').fill('6')
  await dialog.getByRole('button', { name: 'Save hours' }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('.act-message', { hasText: /Kings Day \(#303\) is now 6 h for Netherlands/ }).waitFor()
  assert.deepEqual(azure.patches.map((entry) => entry.id), [303], 'only the holiday is written')
  assert.equal(azure.patches[0].host, 'dev.azure.com')
  // The row shows the new hours once refreshed; nothing is left unsaved.
  await page.waitForFunction(() => [...document.querySelectorAll('.data-table.act-table tbody tr.act-absence')].some((row) => row.querySelector('a[href*="303"]') && [...row.querySelectorAll('input.act-hours')].some((input) => input.value === '6')))
  assert.equal(await page.locator('.metric-grid article', { hasText: 'Unsaved changes' }).count(), 0)
  // Close Tasks offers no box on a holiday that is not the person's.
  const closeTasks = page.getByRole('checkbox', { name: 'Close Tasks', exact: true })
  if (await closeTasks.count()) {
    await closeTasks.check()
    await activities.getByRole('checkbox', { name: /^Close / }).first().waitFor()
    assert.equal(await kings.getByRole('checkbox', { name: /^Close / }).count(), 0)
    assert.equal(await shutdown.getByRole('checkbox', { name: /^Close / }).count(), 0)
  }
  assert.deepEqual(errors, [])
  await context.close()
})
