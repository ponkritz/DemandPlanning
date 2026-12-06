import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// BKL-55…BKL-57 (TC-BKL-46): the Scrum Master switches a Feature to hours per User Story in Admin → Feature setup →
// Hours per User Story (saved to a mocked GitHub as story-hours.json, a display name and never an e-mail); a Team Member
// sees the table read only with the reason. A fake dev.azure.com. Synthetic data only; every step waits for what it
// needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const rita = { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' }
const raw = (id, type, title, parent, state = 'Active') => ({ id, rev: 1, fields: { 'System.TeamProject': 'Project', 'System.WorkItemType': type, 'System.Title': title, 'System.State': state, 'System.AreaPath': 'Project\\Quality', 'System.IterationPath': 'Project', ...(parent ? { 'System.Parent': parent } : {}), 'System.AssignedTo': rita } })
const world = [raw(100, 'Epic', 'DP releases'), raw(201, 'Feature', 'Lab rig upgrade', 100), raw(202, 'Feature', 'Gauge study', 100), raw(301, 'User Story', 'Design review', 201),
  raw(203, 'Feature', 'Old audit', 100, 'Closed'), raw(110, 'Epic', 'Retired programme', undefined, 'Closed'), raw(211, 'Feature', 'Archive clean-up', 110)]
function fakeAzure(route) {
  const request = route.request(), path = decodeURIComponent(new URL(request.url()).pathname)
  const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
  if (path.endsWith('/_apis/work/teamsettings/teamfieldvalues')) return json({ field: { referenceName: 'System.AreaPath' }, values: [{ value: 'Project\\Quality', includeChildren: true }] })
  if (path.endsWith('/_apis/work/backlogs/Microsoft.EpicCategory/workItems')) return json({ workItems: [{ target: { id: 100 } }, { target: { id: 110 } }] })
  if (path.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: world.filter((item) => ids.includes(item.id)) }) }
  if (path.endsWith('/_apis/wit/wiql')) {
    const query = JSON.parse(request.postData() ?? '{}').query ?? ''
    const parents = (/\[System\.Parent\] IN \(([\d,]+)\)/.exec(query)?.[1] ?? '').split(',').map(Number), after = Number(/\[System\.Id\] > (\d+)/.exec(query)?.[1] ?? 0)
    return json({ workItems: world.filter((item) => parents.includes(item.fields['System.Parent']) && item.id > after).map((item) => ({ id: item.id })) })
  }
  if (path.endsWith('/_apis/wit/classificationnodes/iterations')) return json({ name: 'Project', path: '\\Project\\Iteration', children: [] })
  return json({ value: [] })
}
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'sm@example.com': ['Scrum Master'] }; return serializeAccess(value) }
async function open(gh, email) {
  const profile = { id: 'tw-sh', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 900, init: ({ connection, mail }) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', mail)
  }, initArg: { connection: profile, mail: email } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', fakeAzure)
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Feature setup')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Hours per User Story' }).click()
  return { page, context, errors, panel: page.locator('.hours-per-story'), epics: page.locator('.hours-per-story-epics') }
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

test('TC-BKL-46: the Scrum Master switches a Feature to hours per User Story in Admin; saved to Git without an e-mail; a Team Member sees it read only', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const sm = await open(gh, 'sm@example.com')
  const row = sm.panel.locator('tbody tr', { hasText: 'Lab rig upgrade' })
  await row.waitFor()
  assert.equal(await sm.panel.locator('tbody tr', { hasText: 'Design review' }).count(), 0, 'only Features are listed')
  await sm.panel.getByRole('button', { name: 'Switch on hours per User Story for Feature #201' }).click()
  const dialog = sm.page.getByRole('dialog', { name: 'Switch on hours per User Story' })
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => /"201"/.test(gh.read('story-hours.json') ?? ''), 'story-hours.json saved to Git')
  const saved = JSON.parse(gh.read('story-hours.json'))
  assert.equal(saved.features['201'].on, true)
  assert.doesNotMatch(gh.read('story-hours.json'), /@/, 'never an e-mail address')
  await row.filter({ hasText: 'On' }).getByRole('button', { name: 'Switch off hours per User Story for Feature #201' }).waitFor()
  assert.deepEqual(sm.errors, [])
  await sm.context.close()

  const member = await open(gh, 'tm@example.com')
  await member.panel.locator('tbody tr', { hasText: 'Lab rig upgrade' }).filter({ hasText: 'On' }).waitFor()
  assert.ok(await member.panel.getByRole('button', { name: 'Switch off hours per User Story for Feature #201' }).isDisabled())
  await member.page.getByText(/Edit the shared Feature setup/).first().waitFor()
  assert.deepEqual(member.errors, [])
  await member.context.close()
})

test('TC-BKL-51: the Scrum Master switches an Epic on — its open Features follow, one switched off on its own stays off; closed Epics and Features are not offered', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const sm = await open(gh, 'sm@example.com')
  await sm.epics.locator('tbody tr', { hasText: 'DP releases' }).waitFor()
  await sm.panel.locator('tbody tr', { hasText: 'Gauge study' }).waitFor()
  assert.equal(await sm.epics.locator('tbody tr', { hasText: 'Retired programme' }).count(), 0, 'a closed Epic is not listed')
  assert.equal(await sm.panel.locator('tbody tr', { hasText: 'Old audit' }).count(), 0, 'a closed Feature is not listed')
  // The Epic on: its open Features read "On (Epic)".
  await sm.epics.getByRole('button', { name: 'Switch on hours per User Story for Epic #100' }).click()
  const dialog = sm.page.getByRole('dialog', { name: 'Switch on hours per User Story' })
  await dialog.getByText('All open Features of this Epic, also new ones, put month Tasks under the User Story. A Feature switched off on its own stays off.').waitFor()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => /"epics"/.test(gh.read('story-hours.json') ?? ''), 'the Epic saved to Git')
  assert.equal(JSON.parse(gh.read('story-hours.json')).epics['100'].on, true)
  for (const title of ['Lab rig upgrade', 'Gauge study']) await sm.panel.locator('tbody tr', { hasText: title }).filter({ hasText: 'On (Epic)' }).waitFor()
  // One Feature switched off on its own stays off under the Epic.
  await sm.panel.getByRole('button', { name: 'Switch off hours per User Story for Feature #202' }).click()
  const off = sm.page.getByRole('dialog', { name: 'Switch off hours per User Story' })
  await off.getByRole('button', { name: 'Save to Git' }).click()
  await off.waitFor({ state: 'detached' })
  await until(() => JSON.parse(gh.read('story-hours.json') ?? '{}').features?.['202']?.on === false, 'the Feature switched off')
  await sm.panel.getByRole('button', { name: 'Switch on hours per User Story for Feature #202' }).waitFor()
  await sm.panel.locator('tbody tr', { hasText: 'Lab rig upgrade' }).filter({ hasText: 'On (Epic)' }).waitFor()
  assert.deepEqual(sm.errors, [])
  await sm.context.close()
})
