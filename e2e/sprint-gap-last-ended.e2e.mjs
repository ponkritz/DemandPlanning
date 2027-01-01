import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { cachedRoles, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

// Between Sprints: the last ended Sprint (NAV-59; TC-NAV-59, UAT). Against a mocked dev.azure.com whose team Sprints
// under PI 99 have all ended before today except the next one, which starts in three days (today is in a gap), a
// mocked on-prem DP query (read only) and a mocked GitHub: a month Time Writing Task added on Time Writing creates its
// story and Task in the last ended Sprint and the result says "Today is between Sprints"; Time Writing's User Story form
// preselects the last ended Sprint, marked "(today is between Sprints)", the next one still selectable; Sprint check's
// Find current Sprint offers it as Target; DP Create Features offers the last ended Sprint (preselected) and the next
// dated Sprint. Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const shot = async (page, name, locator) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await (locator ?? page).screenshot({ path: `${shots}/${name}.png` }) }

const now = new Date()
const label = (months) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const iso = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
const day = (offset) => `${iso(offset)}T00:00:00Z`
const dayText = (offset) => { const value = new Date(Date.now() + offset * 86400000); return `${value.getUTCDate()} ${value.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${value.getUTCFullYear()}` }
const me = 'lead@example.com'
const root = 'Quality', ended = 'Quality\\PI 99\\Sprint 99.1', next = 'Quality\\PI 99\\Sprint 99.2'
const iterations = [
  { name: 'PI 99', path: 'Quality\\PI 99', attributes: { startDate: day(-40), finishDate: day(40) } },
  { name: 'Sprint 99.0', path: 'Quality\\PI 99\\Sprint 99.0', attributes: { startDate: day(-30), finishDate: day(-16) } },
  { name: 'Sprint 99.1', path: ended, attributes: { startDate: day(-15), finishDate: day(-2) } },
  { name: 'Sprint 99.2', path: next, attributes: { startDate: day(3), finishDate: day(16) } },
  { name: 'Sprint 99.3', path: 'Quality\\PI 99\\Sprint 99.3', attributes: { startDate: day(17), finishDate: day(30) } },
]
const raw = (id, type, title, parent, state, iterationPath) => ({ id, rev: 1, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Quality', 'System.IterationPath': iterationPath, ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': { displayName: 'Lea Lead', uniqueName: me } } })
function fakeAzure() {
  const world = [raw(100, 'Epic', 'DP releases', undefined, 'Active', root), raw(400, 'Feature', 'Data hub', 100, 'New', 'Quality\\PI 99'), raw(401, 'User Story', 'Data hub story', 400, 'New', 'Quality\\PI 99')], posts = []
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
      const item = raw(nextId += 1, create[1], field('System.Title'), parent, 'New', field('System.IterationPath') ?? root)
      for (const entry of body) if (entry.path?.startsWith('/fields/') && entry.path !== '/fields/System.AssignedTo') item.fields[entry.path.slice(8)] = entry.value
      world.push(item)
      return json(item)
    }
    return json({ value: [] })
  }
  return { route, posts }
}
// The on-prem DP query: one release, read only.
const dpFields = [['System.Id', 'ID'], ['System.Title', 'Title'], ['Custom.PsName', 'PsName'], ['Custom.Release', 'Release'], ['Custom.SourceProgram', 'SourceProgram'], ['Custom.DRPEDate', 'DRPEDate'], ['Custom.DRPCDate', 'DRPCDate'], ['Custom.DDTDate', 'DDTDate'], ['Custom.DDTStatus', 'DDTStatus']]
const dpQuery = 'SELECT [System.Id], [System.Title], [Custom.PsName], [Custom.Release], [Custom.SourceProgram], [Custom.DRPEDate], [Custom.DRPCDate], [Custom.DDTDate], [Custom.DDTStatus] FROM WorkItems WHERE [System.WorkItemType] = \'Release\''
const release = { id: 501, rev: 1, fields: { 'System.TeamProject': 'DP', 'System.WorkItemType': 'Release', 'System.Title': 'Viewer 4.2', 'System.State': 'Active', 'System.AreaPath': 'DP', 'System.IterationPath': 'DP', 'Custom.PsName': 'Viewer', 'Custom.Release': '4.2', 'Custom.SourceProgram': 'Imaging', 'Custom.DRPEDate': day(20), 'Custom.DRPCDate': day(30), 'Custom.DDTDate': day(60), 'Custom.DDTStatus': 'Planned' } }
function fakeDp(route) {
  const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/wit/fields')) return json({ value: dpFields.map(([referenceName, name]) => ({ referenceName, name })) })
  if (path.endsWith('/_apis/wit/wiql')) return json({ workItems: Number(/\[System\.Id\] > (\d+)/.exec(JSON.parse(request.postData() ?? '{}').query ?? '')?.[1] ?? 0) < 501 ? [{ id: 501 }] : [] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) return json({ value: [release] })
  return json({ value: [] })
}
const featureSetup = { schema: 1, kind: 'feature-setup', epics: [{ epicId: 100, epicTitle: 'DP releases', featureDoD: 'DT is finished.', stories: [], task: { title: '{month} | {feature}', description: '', assignedTo: '', areaPath: '', iterationPath: '' } }] }
const profiles = [
  { id: 'tw', url: 'https://dev.azure.com/example/Quality/_backlogs/backlog/Team%20A/Epics', token: 'x'.repeat(52), reason: 'QMS-0025', role: 'time-tracking', showInMenu: true, creatorEmail: me },
  { id: 'dp', url: 'https://azure.example.com/tfs/Collection/DP', baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: 'DP', viewName: 'DP', role: 'release-source', query: dpQuery, showInMenu: true },
]
const iterationOf = (body) => body.find((entry) => entry.path === '/fields/System.IterationPath')?.value

test('TC-NAV-59: between Sprints the last ended Sprint — Time Writing creates in it and says so, the User Story form preselects it marked "(today is between Sprints)", Sprint check targets it, and DP Create Features offers it and the next dated Sprint', async () => {
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles('Tool Owner'), 'feature-setup.json': `${JSON.stringify(featureSetup, null, 2)}\n` } })
  const azure = fakeAzure()
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, scale: shots ? 2 : undefined, roles: true, init: ({ list, email }) => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', email)
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list))
    localStorage.setItem('demand-planning-bulk-epics-v1', JSON.stringify({ DP: 100 }))
  }, initArg: { list: profiles, email: me } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', azure.route)
  await context.route('https://azure.example.com/**', fakeDp)
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await page.reload()
  await page.locator('.sidebar nav').waitFor()

  // (1) Time Writing → Data hub → Save: the story and the month Task in the last ended Sprint; the result says so.
  await navigate(page, 'Time Writing')
  await page.locator('.act-suggest', { hasText: 'Data hub' }).getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByRole('button', { name: 'Save 1 activity' }).click()
  const message = page.locator('.act-message', { hasText: '1 activity added' })
  await message.waitFor()
  assert.match(await text(message), new RegExp(`Today is between Sprints: the new Time Writing item is in PI 99 › Sprint 99\\.1, the last Sprint that ended \\(${dayText(-2)}\\)\\.`))
  const created = azure.posts.filter((post) => !post.validateOnly)
  assert.deepEqual(created.map((post) => [post.type, iterationOf(post.body)]), [['User Story', ended], ['Task', ended]], `the Time Writing story and ${label(0)} Task in the last ended Sprint`)
  assert.ok(azure.posts.every((post) => post.host === 'dev.azure.com'), 'writes go to dev.azure.com only')
  await shot(page, 'sprint-gap-1-time-writing', message)

  // (2) The User Story form: the last ended Sprint preselected and marked; the next Sprints still selectable.
  await page.getByRole('button', { name: '＋ Add a new activity' }).click()
  const add = page.getByRole('dialog', { name: 'Add a new activity' })
  await add.getByRole('radio', { name: 'User Story', exact: true }).check()
  const sprint = add.locator('label', { has: page.locator('.field-label', { hasText: /^Sprint/ }) }).locator('select')
  await sprint.and(page.locator(':enabled')).waitFor()
  await page.waitForFunction((select) => select.value !== '', await sprint.elementHandle())
  assert.equal(await sprint.inputValue(), ended)
  assert.equal(await text(sprint.locator('option:checked')), 'PI 99 → Sprint 99.1 (today is between Sprints)')
  assert.deepEqual((await sprint.locator('option').allInnerTexts()).slice(1), ['PI 99 → Sprint 99.1 (today is between Sprints)', 'PI 99 → Sprint 99.2', 'PI 99 → Sprint 99.3'])
  await shot(page, 'sprint-gap-2-user-story-form', add)
  await page.keyboard.press('Escape')
  await add.waitFor({ state: 'detached' })

  // (3) Sprint check: Find current Sprint offers the last ended Sprint as Target, marked.
  await navigate(page, 'Sprint check')
  await page.getByRole('button', { name: 'Find current Sprint' }).click()
  const target = page.locator('label', { hasText: /^Target/ }).locator('select')
  await target.waitFor()
  assert.equal(await target.inputValue(), ended)
  assert.match(await text(target.locator('option:checked')), /^PI 99 › Sprint 99\.1 \(.*\) \(today is between Sprints\)$/)

  // TC-ATM-28: the story with only the PI is listed apart and not ticked; ticked, it is counted.
  const undated = page.getByRole('list', { name: 'User Stories without a Sprint' })
  await undated.waitFor()
  const only = undated.getByRole('checkbox')
  assert.equal(await only.count(), 1); assert.equal(await only.isChecked(), false)
  assert.match(await text(undated), /Data hub story/)
  assert.equal(await page.getByRole('button', { name: 'Move 0 items' }).isDisabled(), true)
  await only.check()
  assert.equal(await page.getByRole('button', { name: 'Move 1 item', exact: true }).isEnabled(), true)
  await shot(page, 'sprint-check-undated')

  // (4) DP Create Features: the last ended Sprint first (preselected) and the next dated Sprint, nothing later.
  await page.locator('.sidebar nav button').filter({ hasText: /(^|[^A-Za-z])Digital Platform$/ }).first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.getByRole('button', { name: /^(Fetch|Refresh) from Azure$/ }).first().click()
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  const table = page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).first()
  await table.locator('tbody tr', { hasText: 'Viewer' }).first().waitFor()
  await table.getByRole('button', { name: 'Select all shown', exact: true }).click()
  await table.getByRole('button', { name: 'Create Features (1)' }).click()
  const dialog = page.getByRole('dialog').filter({ hasText: 'Create Features for 1 Digital Platform release' })
  const pick = dialog.getByRole('combobox', { name: 'PI / Sprint' })
  await pick.waitFor()
  assert.deepEqual(await pick.locator('option').allInnerTexts(), ['PI 99 / Sprint 99.1 (today is between Sprints)', 'PI 99 / Sprint 99.2'])
  assert.equal(await text(pick.locator('option:checked')), 'PI 99 / Sprint 99.1 (today is between Sprints)', 'the last ended Sprint preselected')
  await shot(page, 'sprint-gap-3-dp-create-features', dialog)
  assert.deepEqual(errors, [])
  await context.close()
})
