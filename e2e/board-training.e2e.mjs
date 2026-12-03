import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// TC-ATM-27 (ATM-34, ATM-04): training under the Team Holidays and Training Epic is on My Tasks [Board]; leave stays off.
// Against a mocked dev.azure.com (read only: nothing is saved). The signed-in person has project work (a Feature, its
// Time Writing story and month Task) and, under the absence Epic, their own Feature holding a PTO story, a Sick Leave
// story, the "<Name> | Training | Time Writing" story with its month Task, a named training story with a Task, and a
// colleague's PTO story. The board lists the two Features, the two training stories and their Tasks with the project
// work (8 items: the menu's pending count and Pending work agree, the chips add up); the Feature under the Epic opens to
// its training only and offers no Close Feature; My dashboard's My open work counts the project work only.
// Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const now = new Date()
const label = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const me = 'lead@example.com', absenceEpic = 37778
const raw = (id, type, title, parent, fields = {}) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me }, ...fields } })
const colleague = { 'System.AssignedTo': { displayName: 'Cal Colleague', uniqueName: 'cal@example.com' } }
const world = [
  raw(100, 'Epic', 'Quality stream'), raw(200, 'Feature', 'Core platform', 100), raw(201, 'User Story', 'Core platform - Time Writing', 200), raw(202, 'Task', `${label} | Core platform`, 201),
  raw(absenceEpic, 'Epic', 'Team Holidays and Training'), raw(300, 'Feature', 'Lea Lead - Absence', absenceEpic),
  raw(301, 'User Story', 'Lea Lead | PTO | Time Writing', 300), raw(302, 'Task', `${label} | Lea Lead | PTO`, 301),
  raw(311, 'User Story', 'Lea Lead | Training | Time Writing', 300), raw(312, 'Task', `${label} | Lea Lead | Training`, 311),
  raw(321, 'User Story', 'Lea Lead | Sick Leave | Time Writing', 300), raw(322, 'Task', `${label} | Lea Lead | Sick Leave`, 321),
  raw(331, 'User Story', 'GMP refresher training', 300), raw(332, 'Task', 'Prepare the GMP refresher', 331),
  raw(351, 'User Story', 'Cal Colleague | PTO | Time Writing', 300, colleague),
]
function route(route) {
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
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }
const tile = (page, name, scope = page) => scope.locator('.metric-grid article', { has: page.locator('span', { hasText: new RegExp(`^${name}$`) }) }).first()

test('TC-ATM-27: My Tasks [Board] lists my training story, its Task and my Feature under the Team Holidays and Training Epic; PTO and Sick Leave stay off', async () => {
  const writes = []
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, roles: true, init: ({ list, email }) => {
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: [cloud], email: me } })
  await context.route('https://dev.azure.com/**', (entry) => { if (entry.request().method() === 'PATCH') writes.push(entry.request().url()); return route(entry) })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  // The menu's pending count: the project work (3) and the training under the Epic with its Feature (5).
  const badge = page.locator('.sidebar nav .nav-badge')
  await badge.filter({ hasText: /^8$/ }).waitFor()
  assert.equal(await badge.getAttribute('aria-label'), '8 pending')
  await navigate(page, 'My Tasks [Board]')
  const table = page.locator('.work-table')
  const top = table.locator('tbody tr:not(.work-child)')
  const rowOf = (id) => table.locator('tbody tr', { has: page.getByRole('link', { name: `#${id}`, exact: true }) })
  const ids = async (rows) => (await rows.locator('td:first-child a').allInnerTexts()).map((entry) => entry.trim())
  // The board opens on Features: mine under the Epic is listed with the project Feature.
  await rowOf(300).waitFor()
  assert.deepEqual(await ids(top), ['#200', '#300'])
  // Pending work equals the menu's count and the chips add up to it.
  assert.equal(await text(tile(page, 'Pending work').locator('strong').first()), '8')
  assert.equal(await text(badge), '8')
  const chips = page.locator('.chip-row button.chip')
  const chip = (name) => chips.filter({ hasText: new RegExp(`^${name} \\d+$`) })
  const countOf = async (name) => Number(/(\d+)$/.exec(await text(chip(name)))[1])
  const counts = {}
  for (const name of ['Feature', 'User Story', 'Auto Time Writing US', 'Bug', 'Task']) counts[name] = await countOf(name)
  assert.deepEqual(counts, { Feature: 2, 'User Story': 1, 'Auto Time Writing US': 2, Bug: 0, Task: 3 })
  assert.equal(Object.values(counts).reduce((sum, count) => sum + count, 0), 8, 'every listed item in exactly one bucket')
  // The Feature under the Epic: no Close Feature, Complete children or ＋ Time Writing Task (its other stories are leave);
  // Edit and ＋ User Story stay. The project Feature keeps all of its actions.
  const container = rowOf(300), project = rowOf(200)
  assert.equal(await container.getByRole('button', { name: 'Close Feature', exact: true }).count(), 0)
  assert.equal(await container.getByRole('button', { name: 'Complete children', exact: true }).count(), 0)
  assert.equal(await container.getByRole('button', { name: '＋ Time Writing Task', exact: true }).count(), 0)
  assert.equal(await container.getByRole('button', { name: 'Edit', exact: true }).count(), 1)
  assert.equal(await container.getByRole('button', { name: '＋ User Story', exact: true }).count(), 1)
  assert.equal(await project.getByRole('button', { name: 'Close Feature', exact: true }).count(), 1)
  assert.equal(await project.getByRole('button', { name: '＋ Time Writing Task', exact: true }).count(), 1)
  // Opened, it shows its two training stories only: no PTO or Sick Leave story, mine or the colleague's.
  const toggle = page.getByRole('button', { name: 'Expand Feature #300: 2 child items', exact: true })
  await toggle.click()
  await page.getByRole('button', { name: 'Collapse Feature #300: 2 child items', exact: true }).waitFor()
  await rowOf(331).waitFor()
  assert.deepEqual(await ids(table.locator('tbody tr.work-child')), ['#311', '#331'])
  await page.getByRole('button', { name: 'Expand User Story #331: 1 item', exact: true }).click()
  await rowOf(332).waitFor()
  await page.getByRole('button', { name: 'Expand User Story #311: 1 item', exact: true }).click()
  await rowOf(312).waitFor()
  assert.deepEqual(await ids(table.locator('tbody tr.work-child')), ['#311', '#312', '#331', '#332'])
  assert.doesNotMatch(await table.innerText(), /PTO|Sick Leave|Cal Colleague/)
  // The training story under it keeps its actions, without ＋ Time Writing Task (month Tasks under the Epic are added on Time Writing).
  assert.equal(await rowOf(331).getByRole('button', { name: 'Close User Story', exact: true }).count(), 1)
  assert.equal(await rowOf(331).getByRole('button', { name: 'Edit', exact: true }).count(), 1)
  assert.equal(await rowOf(331).getByRole('button', { name: '＋ Time Writing Task', exact: true }).count(), 0)
  await page.getByRole('button', { name: 'Collapse Feature #300: 2 child items', exact: true }).click()
  await rowOf(331).waitFor({ state: 'detached' })
  // All: the eight items, in ascending ID; none of the leave.
  await page.getByRole('button', { name: 'All', exact: true }).first().click()
  await rowOf(332).waitFor()
  assert.deepEqual(await ids(top), ['#200', '#201', '#202', '#300', '#311', '#312', '#331', '#332'])
  assert.doesNotMatch(await table.innerText(), /PTO|Sick Leave/)
  // The training story has its normal actions as a row of its own; Close User Story lists the story alone — not its
  // Feature and the leave under it, although it is the last open User Story there that is not a Time Writing story.
  const story = rowOf(331)
  assert.equal(await story.getByRole('button', { name: 'Edit', exact: true }).count(), 1)
  await story.getByRole('button', { name: 'Close User Story', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: /Close User Story #331/ })
  await dialog.waitFor()
  assert.equal(await dialog.getByRole('checkbox').count(), 1, 'one item to close')
  assert.doesNotMatch(await dialog.innerText(), /PTO|Sick Leave|#300|Lea Lead - Absence/)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  // The search finds the training and never the leave.
  const search = page.getByRole('searchbox', { name: 'Search all assigned work' })
  await search.fill('refresher')
  await page.locator('.my-work-search .muted', { hasText: '2 of 8 match, all types' }).waitFor()
  assert.deepEqual(await ids(top), ['#331', '#332'])
  for (const word of ['PTO', 'Sick']) {
    await search.fill(word)
    await page.getByText(`Nothing matches “${word}” in any type.`).waitFor()
    assert.equal(await top.count(), 0)
  }
  // My dashboard: My open work counts the project work only — the training under the Epic is not in it.
  await navigate(page, 'My dashboard')
  const work = page.locator('section', { has: page.getByRole('heading', { name: 'My open work' }) }).first()
  await tile(page, 'Features', work).waitFor()
  assert.equal(await text(tile(page, 'Features', work)), 'Features 1 open, assigned to you')
  assert.equal(await text(tile(page, 'User Stories', work)), 'User Stories 1 1 Tasks, 0 Bugs')
  assert.equal(await text(badge), '8', 'the menu still counts what the board lists')
  assert.deepEqual(writes, [], 'nothing was written to Azure DevOps')
  assert.deepEqual(errors, [])
  await context.close()
})
