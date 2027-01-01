import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { seedState } from '../src/seed.ts'
import { defaultCapacitySettings } from '../src/capacity.ts'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// CAP-144…CAP-152 (TC-CAP-104 UAT): a person picks their leave days, Save writes the hours and the days to the PTO Task and
// makes the missing Sick Leave Task; a People Manager sees everyone's dates. Against a mocked dev.azure.com that records
// every write, on a fixed day (4 January 2027). Synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const me = 'lead@example.com', absence = defaultCapacitySettings.absenceEpicId
const raw = (id, type, title, parent, state, who, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), ...(who ? { 'System.AssignedTo': { displayName: who === me ? 'Lea Lead' : who, uniqueName: who } } : {}), ...fields } })
const hours = (plan) => ({ 'Microsoft.VSTS.Scheduling.OriginalEstimate': plan })
const worldOf = () => [
  raw(100, 'Epic', 'Quality stream', undefined, 'Active'),
  raw(200, 'Feature', 'Core platform', 100, 'Active'), raw(201, 'User Story', 'Core platform - Time Writing', 200, 'Active', me), raw(202, 'Task', 'January 2027 | Core platform', 201, 'Active', me, hours(20)),
  raw(absence, 'Epic', 'Team Holidays and Training', undefined, 'Active'),
  raw(300, 'Feature', 'Lea Lead', absence, 'Active', me), raw(301, 'User Story', 'Lea Lead | PTO | Time Writing', 300, 'Active', me), raw(303, 'Task', 'January 2027 | Lea Lead | PTO | Time Writing', 301, 'Active', me, { ...hours(16), 'System.Description': '<div>Family visit.</div>' }),
  raw(304, 'User Story', 'Lea Lead | Sick Leave | Time Writing', 300, 'Active', me),
]
function fakeAzure(more = []) {
  const world = [...worldOf(), ...more], patches = [], created = []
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
      if (fake.refuse) return json({ message: 'Refused by the test.' }, 400)
      const item = world.find((entry) => entry.id === Number(update[1])), body = JSON.parse(request.postData() ?? '[]')
      patches.push({ id: item.id, host: url.hostname, body })
      for (const entry of body) if (entry.path?.startsWith('/fields/')) item.fields[entry.path.slice(8)] = entry.value
      item.rev += 1
      return json(item)
    }
    const made = /\/_apis\/wit\/workitems\/\$(Task|User Story)$/.exec(path)
    if (made) {
      const body = JSON.parse(request.postData() ?? '[]'), item = { id: 900 + world.length, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': made[1], 'System.State': 'New' } }
      for (const entry of body) { if (entry.path?.startsWith('/fields/')) item.fields[entry.path.slice(8)] = entry.value; if (entry.path === '/relations/-') item.fields['System.Parent'] = Number(/(\d+)$/.exec(entry.value.url)[1]) }
      if (typeof item.fields['System.AssignedTo'] === 'string') item.fields['System.AssignedTo'] = { displayName: 'Lea Lead', uniqueName: item.fields['System.AssignedTo'] }
      if (url.searchParams.get('validateOnly') !== 'true') { world.push(item); created.push(item) }
      return json(item)
    }
    const single = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (single) return json(world.find((entry) => entry.id === Number(single[1])) ?? {}, world.some((entry) => entry.id === Number(single[1])) ? 200 : 404)
    return json({ value: [] })
  }
  const fake = { route, patches, created, refuse: false }
  return fake
}
const data = { ...seedState, resourceProfiles: { 'Lea Lead': { listed: true, region: 'India' } }, capacitySettings: { ...defaultCapacitySettings, holidayCalendar: [{ date: '2027-01-15', name: 'Harvest', scope: 'India', type: '' }] } }
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }

const open = (azure, roles) => openPage(app, { width: 1440, height: 900, roles, routes: async (context) => { await context.clock.setFixedTime(new Date('2027-01-04T10:00:00Z')); await context.route('https://dev.azure.com/**', azure.route) }, init: ({ list, email, data }) => {
  localStorage.setItem('demand-planning-work-email-v1', email)
  localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  if (!localStorage.getItem('demand-planning-mvp-v1')) localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data))
}, initArg: { list: [cloud], email: me, data } })

const openTab = async (page, name) => {
  await navigate(page, 'Holiday and Leave Calendar')
  await page.getByRole('tab', { name, exact: true }).click()
}

test('TC-CAP-104: the leave calendar — days picked and saved to the PTO Task and a new Sick Leave Task, only one’s own; a People Manager sees everyone’s dates', async () => {
  const azure = fakeAzure(), { page, context, errors } = await open(azure, 'Team Member')
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await navigate(page, 'Time Writing')
  // CAP-153: a pop-up on Time Writing.
  await page.getByRole('button', { name: 'Leave Calendar', exact: true }).click()
  const popup = page.getByRole('dialog', { name: 'Leave Calendar', exact: true })
  // CAP-144, CAP-150: my own leave; no person to choose and no view of everyone.
  const grid = page.getByRole('group', { name: 'Leave days of January 2027' }), totals = page.getByRole('list', { name: 'Totals' })
  const day = (name) => grid.getByRole('button', { name })
  assert.ok(await page.getByRole('radio', { name: 'PTO' }).isChecked(), 'CAP-145: it opens on PTO')
  await page.getByText('Your PTO Task has 16 h without dates.').waitFor()
  assert.equal(await page.getByRole('radio', { name: 'Everyone' }).count(), 0); assert.equal(await popup.getByLabel('Person').count(), 0)
  // CAP-145: weekends and the public holiday of the region cannot be picked.
  assert.equal(await grid.getByRole('button').count(), 20, '21 working days less one holiday')
  await day(/^January 5, 2027/).click(); await day(/^January 6, 2027/).click()
  await page.getByRole('radio', { name: 'Half day' }).click(); await day(/^January 7, 2027/).click()
  await totals.getByText('2.5 days = 20 h').waitFor()
  await page.getByRole('radio', { name: 'Sick Leave' }).click(); await day(/^January 7, 2027/).click()
  await totals.getByText('0.5 days = 4 h').waitFor()
  assert.match(await day(/^January 7, 2027/).innerText(), /PTO ½ SICK ½/)
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/leave.png`, fullPage: true })
  // CAP-152: closing with unsaved days asks first.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Keep editing' }).click()
  await page.getByRole('button', { name: 'Save leave (2)' }).click()
  // CAP-148: Save asks about Actual; Cancel saves nothing.
  const actual = page.getByRole('dialog', { name: 'Add the hours to Actual?' })
  await actual.getByText('PTO, January 2027: 20 h').waitFor(); await actual.getByText('Sick Leave, January 2027: 4 h').waitFor()
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/leave-actual.png` })
  await actual.getByRole('button', { name: 'Cancel' }).click()
  assert.equal(azure.patches.length, 0)
  await page.getByRole('button', { name: 'Save leave (2)' }).click()
  await actual.getByRole('button', { name: 'Save planned only' }).click()
  // CAP-156: saved, the pop-up closes; opened again, it shows the saved days.
  await popup.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Leave Calendar', exact: true }).click(); await grid.waitFor()
  const field = (body, name) => body.find((entry) => entry.path === `/fields/${name}`)?.value
  const pto = azure.patches.filter((entry) => entry.id === 303)
  assert.equal(pto.length, 1, 'hours and days in one write'); assert.equal(pto[0].host, 'dev.azure.com')
  assert.equal(field(pto[0].body, 'Microsoft.VSTS.Scheduling.OriginalEstimate'), 20); assert.equal(field(pto[0].body, 'Microsoft.VSTS.Scheduling.CompletedWork'), undefined, 'CAP-148: Actual only when chosen')
  assert.equal(field(pto[0].body, 'System.Description'), 'Family visit.<br><br>Leave days in January 2027, PTO: 2.5 days<br>5 January 2027 (Tuesday)<br>6 January 2027 (Wednesday)<br>7 January 2027 (Thursday), half day')
  // CAP-149: the missing Task under the person's own User Story.
  assert.deepEqual(azure.created.map((item) => [item.fields['System.WorkItemType'], item.fields['System.Parent'], item.fields['System.Title']]), [['Task', 304, 'January 2027 | Lea Lead | Sick Leave | Time Writing']])
  assert.match(azure.created[0].fields['System.Description'], /^Leave days in January 2027, Sick Leave: 0\.5 days<br>7 January 2027 \(Thursday\), half day$/)
  await day(/^January 7, 2027: PTO, half day: Sick Leave, half day/).waitFor()
  assert.equal(await totals.getByText('(not saved)').count(), 0)
  // CAP-148: chosen, the hours go to Actual too.
  await page.getByRole('radio', { name: 'PTO' }).click(); await page.getByRole('radio', { name: 'Full day' }).click(); await day(/^January 8, 2027/).click()
  // CAP-156: a save that fails keeps the pop-up open with the days.
  azure.refuse = true
  await page.getByRole('button', { name: 'Save leave (1)' }).click(); await actual.getByRole('button', { name: 'Save planned only' }).click()
  await page.getByRole('button', { name: 'Save leave (1)' }).waitFor()
  await page.getByText('⚠ 1 to check').first().waitFor({ state: 'attached' })
  assert.match(await day(/^January 8, 2027/).innerText(), /PTO/); assert.equal(await popup.count(), 1)
  azure.refuse = false
  await page.getByRole('button', { name: 'Save leave (1)' }).click()
  await actual.getByRole('button', { name: 'Save and add to Actual' }).click()
  await popup.waitFor({ state: 'detached' })
  const last = azure.patches.filter((entry) => entry.id === 303).at(-1)
  assert.deepEqual([field(last.body, 'Microsoft.VSTS.Scheduling.OriginalEstimate'), field(last.body, 'Microsoft.VSTS.Scheduling.CompletedWork')], [28, 28])
  assert.deepEqual(errors, [])
  await context.close()

  const manager = await open(azure, 'People Manager')
  await openTab(manager.page, 'Leave Calendar')
  await manager.page.getByRole('radio', { name: 'Everyone' }).click()
  await manager.page.getByRole('row', { name: /Lea Lead.*India.*5, 6, 7 \(half\), 8.*7 \(half\).*4.*32/ }).waitFor()
  if (process.env.WC_SHOT) await manager.page.screenshot({ path: `${process.env.WC_SHOT}/everyone.png` })
  assert.deepEqual(manager.errors, [])
  await manager.context.close()
})

test('TC-CAP-105: the page Holiday and Leave Calendar is in Admin for a Team Member, no page of My Work; another tab asks about unsaved leave days; Time Writing keeps what is typed', async () => {
  const azure = fakeAzure(), { page, context, errors } = await open(azure, 'Team Member')
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await navigate(page, 'Time Writing')
  assert.equal(await page.locator('.sidebar nav button', { hasText: /^\S*\s*(Holiday Calendar|Leave Calendar)$/ }).count(), 0, 'no pages of their own in My Work')
  const leave = page.getByRole('button', { name: 'Leave Calendar', exact: true }), holidays = page.getByRole('button', { name: 'Holiday Calendar', exact: true })
  // CAP-153: what is typed stays behind the pop-up.
  const actual = page.getByLabel('Actual hours for Core platform')
  await actual.fill('5')
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/tw-buttons.png` })
  await holidays.click()
  const popup = page.getByRole('dialog', { name: 'Holiday Calendar' })
  await popup.getByRole('button', { name: '＋ Add day…' }).waitFor()
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/holidays-popup.png` })
  await page.keyboard.press('Escape'); await popup.waitFor({ state: 'detached' })
  assert.equal(await actual.inputValue(), '5')
  assert.ok(await leave.isEnabled(), 'hours of other work do not stop the Leave Calendar')
  // A leave row typed here is saved or discarded first: both write the same Task.
  await page.getByLabel('Planned hours for Lea Lead', { exact: true }).first().fill('8')
  await page.getByText('Leave Calendar: Save or discard the leave hours you changed here first.').waitFor()
  assert.ok(await leave.isDisabled())
  // Leaving Time Writing still asks: the pop-up left its question alone.
  await navigate(page, 'Holiday and Leave Calendar').catch(() => {})
  await page.getByRole('dialog', { name: 'Discard the unsaved Time Writing changes?' }).getByRole('button', { name: 'Discard changes' }).click()
  // CAP-152: unsaved leave days and another tab.
  await page.getByRole('tab', { name: 'Leave Calendar' }).click()
  await page.getByRole('group', { name: 'Leave days of January 2027' }).getByRole('button', { name: /^January 5, 2027/ }).click()
  const ask = page.getByRole('dialog', { name: 'Discard the unsaved Leave Calendar changes?' })
  await page.getByRole('tab', { name: 'Holiday Calendar' }).click()
  await ask.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Save leave (1)' }).waitFor()
  await page.getByRole('tab', { name: 'Holiday Calendar' }).click()
  await ask.getByRole('button', { name: 'Discard changes' }).click()
  await page.getByRole('button', { name: '＋ Add day…' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CAP-106: the calendar buttons stand in the Leave and holidays block; a click on a leave row opens the Leave Calendar, its hours and links do not; it can fill the window', async () => {
  const azure = fakeAzure(), { page, context, errors } = await open(azure, 'Team Member')
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await navigate(page, 'Time Writing')
  // CAP-153: both buttons beside the title of the block, once on the page.
  const head = page.locator('tr.act-absence-head')
  for (const name of ['Leave Calendar', 'Holiday Calendar']) {
    await head.getByRole('button', { name, exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name, exact: true }).count(), 1)
  }
  // CAP-155: the PTO row opens it; its hours field, a work row and a holiday row do not.
  const row = page.locator('tr.act-opens-leave').first(), popup = page.getByRole('dialog', { name: 'Leave Calendar', exact: true })
  await row.getByLabel(/^Actual hours for/).click()
  await page.locator('.act-table tbody tr:not(.act-absence) .act-stream').first().click()
  assert.equal(await popup.count(), 0)
  if (process.env.WC_SHOT) { await head.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${process.env.WC_SHOT}/tw-block.png` }) }
  await row.locator('.act-stream').click()
  await popup.getByRole('group', { name: 'Leave days of January 2027' }).waitFor()
  // CAP-157: the whole window and back; the day picked stays.
  const size = async () => (await popup.boundingBox()).width, small = await size(), window = page.viewportSize().width
  await popup.getByRole('button', { name: /^January 11, 2027/ }).click()
  await popup.getByRole('button', { name: 'Full screen' }).click()
  await popup.getByRole('button', { name: 'Smaller window' }).waitFor()
  assert.ok(await size() > window - 60, 'the whole window'); await popup.getByRole('button', { name: 'Save leave (1)' }).waitFor()
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/leave-full.png` })
  await popup.getByRole('button', { name: 'Smaller window' }).click(); await popup.getByRole('button', { name: 'Full screen' }).waitFor()
  assert.equal(await size(), small)
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/leave-small.png` })
  await popup.getByRole('button', { name: 'Discard changes' }).click()
  await page.keyboard.press('Escape'); await popup.waitFor({ state: 'detached' })
  // While leave hours typed here are not saved, neither the button nor the row opens it.
  await row.getByLabel(/^Actual hours for/).fill('8')
  await page.getByText('Leave Calendar: Save or discard the leave hours you changed here first.').waitFor()
  await row.locator('.act-stream').click()
  assert.equal(await popup.count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CAP-107: a leave Task made after the planning lock — its day removed, Original Estimate goes to 0', async () => {
  const late = raw(310, 'Task', 'December 2026 | Lea Lead | PTO | Time Writing', 301, 'Active', me, { ...hours(8), 'System.Tags': 'ad-hoc', 'System.Description': 'Leave days in December 2026, PTO: 1 day<br>1 December 2026 (Tuesday)' })
  const azure = fakeAzure([late]), { page, context, errors } = await open(azure, 'Team Member')
  const failed = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(failed, () => failed.getByRole('button', { name: 'Close', exact: true }).last().click())
  await navigate(page, 'Time Writing')
  await page.getByRole('button', { name: 'Leave Calendar', exact: true }).click()
  const popup = page.getByRole('dialog', { name: 'Leave Calendar', exact: true })
  await popup.getByRole('button', { name: 'Previous month' }).click()
  await popup.getByRole('button', { name: /^December 1, 2026: PTO/ }).click()
  await popup.getByRole('button', { name: 'Save leave (1)' }).click()
  await popup.waitFor({ state: 'detached' })
  const fields = Object.fromEntries(azure.patches.filter((entry) => entry.id === 310).flatMap((entry) => entry.body).map((entry) => [entry.path, entry.value]))
  assert.equal(fields['/fields/Microsoft.VSTS.Scheduling.OriginalEstimate'], 0)
  assert.equal(fields['/fields/System.Description'], '', 'the days are gone too')
  assert.equal(fields['/fields/Microsoft.VSTS.Scheduling.CompletedWork'], undefined, 'no Actual was there, none is written')
  assert.deepEqual(errors, [])
  await context.close()
})
