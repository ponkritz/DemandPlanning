import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

// No overwrite of a newer change (ATM-36; TC-ATM-29, UAT), against a mocked dev.azure.com. Two of my User Stories without
// a Sprint are shown on Sprint check; meanwhile one is closed in Azure DevOps. Moving both moves only the other one (its
// PATCH starts with the revision test), and the job says why the first was left. Synthetic data only; no waiting on time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const day = (offset) => `${new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)}T00:00:00Z`
const me = 'lead@example.com', sprint = 'Quality\\PI 99\\Sprint 99.1'
const iterations = [
  { name: 'PI 99', path: 'Quality\\PI 99', attributes: { startDate: day(-20), finishDate: day(40) } },
  { name: 'Sprint 99.1', path: sprint, attributes: { startDate: day(-5), finishDate: day(9) } },
]
const raw = (id, type, title, parent, state, iterationPath) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me } } })
function fakeAzure() {
  const world = [raw(100, 'Epic', 'Releases', undefined, 'Active', 'Quality'), raw(400, 'Feature', 'Data hub', 100, 'New', 'Quality\\PI 99'), raw(401, 'User Story', 'First story', 400, 'New', 'Quality\\PI 99'), raw(402, 'User Story', 'Second story', 400, 'New', 'Quality\\PI 99')], patches = []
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
      const parents = one ? [Number(one[1])] : (many?.[1] ?? '').split(',').map(Number), from = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
      return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > from).map((item) => ({ id: item.id })) })
    }
    const update = /\/_apis\/wit\/workitems\/(\d+)$/i.exec(path)
    if (update && request.method() === 'PATCH') {
      const item = world.find((entry) => entry.id === Number(update[1])), body = JSON.parse(request.postData() ?? '[]')
      patches.push({ id: item.id, body })
      if (body[0]?.op !== 'test' || body[0].value !== item.rev) return json({ message: 'The revision does not match.' }, 412)
      for (const entry of body.slice(1)) item.fields[entry.path.slice(8)] = entry.value
      item.rev += 1
      return json(item)
    }
    return json({ value: [] })
  }
  return { route, world, patches }
}

test('TC-ATM-29: a User Story closed by someone else meanwhile is not moved, and Sprint check says so', async () => {
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles('Tool Owner') } }), azure = fakeAzure()
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, roles: true, init: ({ list, email }) => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
  }, initArg: { list: [{ id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'QMS-0025', role: 'time-tracking', showInMenu: true, creatorEmail: me }], email: me } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', azure.route)
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Sprint check')
  await page.getByRole('button', { name: 'Find current Sprint' }).click()
  const undated = page.getByRole('list', { name: 'User Stories without a Sprint' })
  await undated.getByText('Second story').waitFor()
  for (const box of await undated.getByRole('checkbox').all()) await box.check()

  // Someone else closes the first story in Azure DevOps; the page still shows it as New.
  const first = azure.world.find((item) => item.id === 401)
  first.fields['System.State'] = 'Closed'; first.rev += 1

  await page.getByRole('button', { name: 'Move 2 items', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Move 2 items/ }).click()
  await page.locator('.jobs-button').click()
  const jobs = page.getByRole('dialog', { name: 'Background jobs' })
  await jobs.getByText('was changed in Azure DevOps meanwhile').waitFor()
  assert.match(await text(jobs), /#401 was changed in Azure DevOps meanwhile \(now Closed\)\. Nothing was saved for it: refresh, then try again\./)
  assert.deepEqual(azure.patches, [{ id: 402, body: [{ op: 'test', path: '/rev', value: 1 }, { op: 'add', path: '/fields/System.IterationPath', value: sprint }] }], 'only the other story is written, revision first')
  assert.equal(first.fields['System.IterationPath'], 'Quality\\PI 99')
  assert.deepEqual(errors, [])
  await context.close()
})
