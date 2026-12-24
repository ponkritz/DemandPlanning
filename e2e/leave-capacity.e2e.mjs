import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// Leave and capacity (CAP-63, CAP-64, ACT-28, ACT-30; TC-CAP-35 UAT, TC-ACT-23, TC-ACT-25). Against a mocked dev.azure.com (read only:
// nothing is saved): the signed-in person has, this month, 40 h of leave planned (Original Estimate only, nothing
// recorded yet) under the absence Epic, an 8 h training under it and 40 h of project work planned. Time Writing shows
// Capacity = working days × 8 h − 40 h leave (the leave counts as soon as it is planned), "… contractual − 40h leave"
// with the rule in the hint, and Planned hours = 48 h (work + training, without the leave) as a share of that capacity.
// My dashboard shows the same Planned and Capacity. A second world (the first one plus a Sick Leave story and a named
// training, so the figures above stay as they are) checks what each leave / training row says it is (ACT-30).
// Synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }

const now = new Date()
const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate()
const workingDays = Array.from({ length: last }, (_, day) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), day + 1)).getUTCDay()).filter((day) => day > 0 && day < 6).length
const contractual = workingDays * 8, capacity = contractual - 40
const me = 'lead@example.com', absenceEpic = 37778
const raw = (id, type, title, parent, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me }, ...fields } })
const hours = (plan, done) => ({ ...(plan != null ? { 'Microsoft.VSTS.Scheduling.OriginalEstimate': plan } : {}), ...(done != null ? { 'Microsoft.VSTS.Scheduling.CompletedWork': done } : {}) })
const world = [
  raw(100, 'Epic', 'Quality stream'), raw(200, 'Feature', 'Core platform', 100), raw(201, 'User Story', 'Core platform - Time Writing', 200), raw(202, 'Task', `${label} | Core platform`, 201, hours(40)),
  raw(absenceEpic, 'Epic', 'Team Holidays and Training'), raw(300, 'Feature', 'Lea Lead - Leave and training', absenceEpic),
  raw(301, 'User Story', 'Lea Lead | PTO | Time Writing', 300), raw(302, 'Task', `${label} | Lea Lead | PTO`, 301, hours(40)),
  raw(311, 'User Story', 'Lea Lead | Training | Time Writing', 300), raw(312, 'Task', `${label} | Lea Lead | Training`, 311, hours(8)),
]
const routeFor = (world) => function route(route) {
  const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: absenceEpic } }] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
    const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
  }
  return json({ value: [] })
}
const route = routeFor(world)
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }
const tile = (page, name) => page.locator('.metric-grid article', { has: page.locator('span', { hasText: new RegExp(`^${name}$`) }) }).first()

test('TC-CAP-35, TC-ACT-23: planned leave comes off the capacity at once and stays out of Planned hours on Time Writing and My dashboard', async () => {
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, roles: true, init: ({ list, email }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: [cloud], email: me } })
  await context.route('https://dev.azure.com/**', route)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Time Writing')
  // SET-48, SET-52: with the tiles shown, the "last day" tile carries the ⚙ of the Month locks and the Capacity tile
  // the ⚙ of the Standard deductions; the page ⚙ "Settings for Time Writing" is at the top right.
  await page.locator('.act-tile-deadline').getByRole('button', { name: 'Change Month locks', exact: true }).waitFor()
  await tile(page, 'Capacity').getByRole('button', { name: 'Change Standard deductions', exact: true }).waitFor()
  assert.equal(await page.locator('.page-toolbar').getByRole('button', { name: 'Settings for Time Writing', exact: true }).count(), 1, 'the page ⚙, in the page actions')
  const capacityTile = tile(page, 'Capacity')
  await capacityTile.getByText(`${capacity}h`, { exact: true }).waitFor()
  assert.equal(await text(capacityTile), `Capacity ${capacity}h ${contractual}h Funded Hours − 40h leave · leave and holidays: actual if recorded, else planned`, 'the leave counts as planned: no Completed Work yet')
  const planned = tile(page, 'Planned hours')
  assert.equal(await text(planned), `Planned hours 48${Math.round(48 / capacity * 100)}% Original Estimate without leave and holidays · % of capacity`, 'work 40 h + training 8 h; the 40 h leave is not in Planned')
  assert.equal(await text(tile(page, 'Actual hours')), 'Actual hours — Completed Work without leave and holidays · % of capacity', 'nothing recorded yet; one share, of the capacity (ACT-11), not of the plan')
  await shot(page, 'leave-capacity-1-time-writing')
  // My dashboard: the same Planned and Available as Team Capacity's row (MYD-34): the header month's row of the My hours table.
  await navigate(page, 'My dashboard')
  const mine = page.locator('.content .data-table tbody tr').first()
  const heads = await page.locator('.content .data-table thead th').evaluateAll((list) => list.map((cell) => cell.textContent))
  const cells = await mine.locator('td').allInnerTexts()
  const at = (label) => cells[heads.findIndex((head) => head.replace(/\s*ⓘ\s*/, '').trim().startsWith(label))].trim()
  // Team Capacity's Planned work counts the work only: the 8 h of training are Other (NPRA, training), not planned work (CAP-65).
  assert.equal(at('Planned work (h)'), '40')
  assert.equal(at('Available (h)'), String(capacity))
  await shot(page, 'leave-capacity-2-my-dashboard')
  assert.deepEqual(errors, [])
  await context.close()
})

// ACT-30: the same person also has a Sick Leave story and a named training under the same Feature this month.
// The suggestions under "Leave and training" say their type too.
// The Feature is named for the person only: one named "… Leave and training" is read as a Training-only Feature of the
// older layout (ATM-26) and would be offered no other type.
const kindsWorld = [
  ...world.filter((item) => item.id !== 300), raw(300, 'Feature', 'Lea Lead - Absence', absenceEpic),
  raw(321, 'User Story', 'Lea Lead | Sick Leave | Time Writing', 300), raw(322, 'Task', `${label} | Lea Lead | Sick Leave`, 321, hours(8)),
  raw(331, 'User Story', 'GMP refresher training', 300), raw(332, 'Task', `${label} | Lea Lead | GMP refresher`, 331, hours(4)),
  // A second PTO story without a Task this month: a "New task" suggestion. No Unplanned Leave story: a "New story and task" one.
  raw(341, 'User Story', 'Lea Lead - Vacation - Time Writing', 300),
]

test('TC-ACT-25: two leave rows under one Feature show PTO and Sick Leave, a named training shows its title', async () => {
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, roles: true, init: ({ list, email }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: [cloud], email: me } })
  await context.route('https://dev.azure.com/**', routeFor(kindsWorld))
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Time Writing')
  // A row of Your activities, found by its Task ID (the four rows share the Feature, so also its title and its #300).
  const activities = page.locator('.data-table.act-table')
  const rowOf = (task) => activities.locator('tbody tr', { has: page.getByRole('link', { name: `#${task}`, exact: true }) })
  const pto = rowOf(302), sick = rowOf(322), training = rowOf(312), named = rowOf(332)
  await named.locator('.act-kind:not(.act-adhoc)').waitFor()
  for (const row of [pto, sick, training, named]) {
    assert.equal(await row.count(), 1)
    assert.equal(await text(row.locator('strong')), '#300Lea Lead - Absence', 'the rows share their Feature: only the pill and the small line tell them apart')
  }
  const kind = async (row) => (await row.locator('.act-kind:not(.act-adhoc)').textContent()).trim()
  // The two leave rows no longer both say "Leave": each names the type of its User Story.
  assert.equal(await kind(pto), 'PTO')
  assert.equal(await kind(sick), 'Sick Leave')
  assert.equal(await kind(training), 'Training')
  assert.equal(await kind(named), 'Training')
  assert.equal(await activities.locator('.act-kind:not(.act-adhoc)').count(), 4, 'one pill per leave / training row; the project row has none')
  assert.equal(await activities.locator('.act-kind:not(.act-adhoc)', { hasText: /^Leave$/ }).count(), 0, 'no row is left as plain "Leave"')
  // The colours stay: leave types one class, Training another.
  for (const row of [pto, sick]) assert.match(await row.locator('.act-kind:not(.act-adhoc)').getAttribute('class'), /\bact-leave\b/)
  for (const row of [training, named]) assert.match(await row.locator('.act-kind:not(.act-adhoc)').getAttribute('class'), /\bact-training\b/)
  // The small line: a standard story title adds nothing; the named training shows its title before "Added".
  const small = async (row) => (await row.locator('td small').first().textContent()).replace(/\s+/g, ' ').trim()
  for (const row of [pto, sick, training]) assert.equal(await small(row), 'Team Holidays and Training · Added')
  assert.equal(await small(named), 'Team Holidays and Training · GMP refresher training · Added')
  assert.equal(await small(rowOf(202)), 'Quality stream · Added', 'a project row is as before')
  assert.equal(await rowOf(202).locator('.act-kind:not(.act-adhoc)').count(), 0)
  // Leave and training (the suggestions): each row says its type too, not "Leave" (ACT-53: after the planning lock a row to add also carries the Ad-hoc mark, not counted here).
  // ACT-31, ACT-33: they are rows of the same table, folded under the divider "Leave and holidays" (Leave to add).
  await activities.getByRole('button', { name: /Leave to add/ }).click()
  const suggestions = activities.locator('tbody tr.act-leave-row')
  const suggestion = (title) => suggestions.filter({ has: page.getByRole('checkbox', { name: `Add ${title}`, exact: true }) })
  const vacation = suggestion('Lea Lead - Vacation - Time Writing'), unplanned = suggestion('Lea Lead | Unplanned Leave | Time Writing')
  await unplanned.locator('.act-kind.act-leave').waitFor()
  assert.equal(await suggestions.count(), 2, 'PTO, Sick Leave and Training have their Task this month; the named training is the Training story')
  assert.equal(await kind(vacation), 'PTO', 'a story of its own: the type read from its title')
  assert.equal(await text(vacation.locator('td small').first()), 'New task')
  assert.equal(await kind(unplanned), 'Unplanned Leave', 'a type without a story yet')
  assert.equal(await text(unplanned.locator('td small').first()), 'New story and task')
  for (const row of [vacation, unplanned]) assert.match(await row.locator('.act-kind:not(.act-adhoc)').getAttribute('class'), /\bact-leave\b/)
  assert.equal(await suggestions.locator('.act-kind:not(.act-adhoc)', { hasText: /^Leave$/ }).count(), 0)
  await shot(page, 'leave-capacity-3-leave-kinds')
  assert.deepEqual(errors, [])
  await context.close()
})
