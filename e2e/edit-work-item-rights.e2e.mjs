import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { navigate, openPage, startApp, text } from './helpers.mjs'

// Waits for a condition the page reaches once the roles are read, rather than reading it once (CI-12: never on time).
const until = async (check, what) => { for (const end = Date.now() + 30000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

// TC-CON-113 (CON-94, changed 12 Dec 2026, review finding M01-005): the Edit form asks for the right of each field it
// changes. A role with "Edit the fields of a work item" but without "Change the state" and "Move to another Sprint or PI"
// sees State and Sprint disabled, with one visible line naming the missing rights; a title change is still saved and the
// PATCH holds the title only. Against a mocked dev.azure.com; synthetic data only; every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const me = 'lead@example.com'
const raw = (id, type, title, parent) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': 'Active', 'System.AreaPath': 'Quality', 'System.IterationPath': 'Quality\\PI 1\\Sprint 1', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me } } })
const cloud = { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'Time Writing', role: 'time-tracking', showInMenu: true, creatorEmail: me }
// Everyone is a Team Member whose role allows editing the fields but not the state or the Sprint.
const roles = () => { const policy = defaultPolicy(); policy.roles['Team Member'].actions = policy.roles['Team Member'].actions.filter((key) => key !== 'work.state' && key !== 'work.move'); return serializeAccess(policy) }

test('TC-CON-113: without “Change the state” and “Move to another Sprint or PI” the Edit form disables State and Sprint and says why; a title change is saved alone', async () => {
  const world = [raw(100, 'Epic', 'Quality stream'), raw(200, 'Feature', 'Core platform', 100), raw(201, 'User Story', 'Prepare the validation', 200)]
  const patches = []
  const route = (entry) => {
    const request = entry.request(), path = decodeURIComponent(new URL(request.url()).pathname)
    const json = (body) => entry.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    const edited = /\/_apis\/wit\/workitems\/(\d+)$/.exec(path)
    if (request.method() === 'PATCH' && edited) {
      const body = JSON.parse(request.postData() ?? '[]'), item = world.find((entry) => entry.id === Number(edited[1]))
      patches.push(body)
      for (const op of body) if (op.op === 'add' && op.path.startsWith('/fields/')) item.fields[op.path.slice('/fields/'.length)] = op.value
      item.rev += 1
      return json(item)
    }
    if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Quality', includeChildren: true }] })
    if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }] })
    if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
    if (path.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      const one = /\[System\.Parent\] = (\d+)/.exec(query), many = /\[System\.Parent\] IN \(([\d,\s]+)\)/.exec(query)
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
    }
    if (path.endsWith('/comments')) return json({ comments: [], count: 0 })
    return json({ value: [] })
  }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ list, email, access }) => {
    localStorage.setItem('demand-planning-access-v1', access)
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: [cloud], email: me, access: roles() }, routes: (ctx) => ctx.route('https://dev.azure.com/**', route) })
  await page.reload()
  await navigate(page, 'My Tasks [Board]')
  const table = page.locator('.work-table')
  await table.locator('tbody tr', { has: page.getByRole('link', { name: '#200', exact: true }) }).waitFor()
  await page.getByRole('button', { name: 'All', exact: true }).first().click()
  const row = table.locator('tbody tr', { has: page.getByRole('link', { name: '#201', exact: true }) })
  await row.waitFor()
  const edit = row.getByRole('button', { name: 'Edit', exact: true })
  await until(() => edit.isEnabled(), 'Edit the fields is allowed: the Edit form opens')
  await edit.click()
  const form = page.locator('form.edit-form')
  await form.getByRole('textbox', { name: 'User Story title' }).waitFor()
  const state = form.locator('label', { hasText: /^State/ }).locator('select'), sprint = form.getByRole('combobox', { name: 'Iteration', exact: true })
  await until(() => state.isDisabled(), 'State needs “Change the state”')
  await until(() => sprint.isDisabled(), 'the Sprint needs “Move to another Sprint or PI”')
  const reason = 'Your role does not allow “Change the state (Active, Closed), Close Features”, “Move to another Sprint or PI (Sprint check, PI check)”. An Admin can change this in Admin → People & access → Role rights.'
  assert.equal(await text(form.locator('.write-blocked').first()), reason, 'one visible line names both missing rights')
  assert.equal(await state.getAttribute('title'), 'Your role does not allow “Change the state (Active, Closed), Close Features”. An Admin can change this in Admin → People & access → Role rights.')
  // A title change needs "Edit the fields" only: it is saved, and the PATCH holds the revision test and the title alone.
  await form.getByRole('textbox', { name: 'User Story title' }).fill('Prepare the validation plan')
  await form.getByRole('button', { name: 'Save', exact: true }).click()
  await form.waitFor({ state: 'detached' })
  await until(() => patches.length >= 1, 'the PATCH')
  assert.equal(patches.length, 1, 'one PATCH')
  assert.deepEqual(patches[0].map((op) => op.path), ['/rev', '/fields/System.Title'], 'no State and no Iteration Path is written')
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized/.test(entry)), [])
  await context.close()
})
