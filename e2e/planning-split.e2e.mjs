import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, openPerson, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { planningData, serializePlanning } from '../src/gitStorage.ts'

// GIT-41…GIT-45 (TC-GIT-42 UAT, TC-GIT-43): the shared planning data moves once from the single planning-data.json to one
// file per part in setup/, in one commit, leaving planning-data.json as it was; a later People change saves only
// setup/people.json. A mocked GitHub and Azure DevOps team; synthetic names only. Every step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const jobs = async (page) => { await page.locator('.jobs-button').click(); const panel = page.getByRole('dialog', { name: 'Background jobs' }); await panel.waitFor(); return panel }
const parts = ['setup/baseline-rules.json', 'setup/capacity.json', 'setup/people.json', 'setup/release-scopes.json', 'setup/release-sources.json', 'setup/setup-links.json', 'setup/table-defaults.json']

async function setRegion(page, name, region) {
  const drawer = await openPerson(page, name)
  await drawer.getByRole('button', { name: 'Edit', exact: true }).click()
  await drawer.getByLabel('Region', { exact: true }).selectOption(region)
  await drawer.getByRole('button', { name: 'Save', exact: true }).click()
  await drawer.getByRole('button', { name: 'Edit', exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await drawer.waitFor({ state: 'detached' })
}
async function saveToGit(page) {
  await page.locator('.git-bar-dirty').getByRole('button', { name: 'Save to Git' }).click()
  await page.locator('.git-bar-synced').waitFor()
}

test('TC-GIT-42: the first Save to Git moves planning-data.json to one file per part in setup/ in one commit and leaves it unchanged; TC-GIT-43: a People change then saves only setup/people.json', async () => {
  const policy = defaultPolicy()
  policy.defaultRole = 'Team Member'
  policy.members = { 'lead@example.com': ['Tool Owner'] }
  const single = serializePlanning(planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: { 'Rita Gomez': { region: 'US', role: 'QE' }, 'Omar Haddad': { region: 'Netherlands', role: 'QMS' } }, capacitySettings: { absenceEpicId: 1234, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80 }, tableDefaults: { defaultDensity: 'compact' } }))
  const gh = fakeGitHub({ files: { 'access.json': serializeAccess(policy), 'planning-data.json': single } })
  const profile = { id: 'tw-people', url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: 'lead@example.com' }
  const { page, context, errors } = await openPage(app, { init: (connection) => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([connection]))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'lead@example.com')
  }, initArg: profile })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', (route) => /\/teams\/[^/]+\/members/.test(route.request().url())
    ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ value: [{ identity: { displayName: 'Rita Gomez', uniqueName: 'rita.gomez@example.com' } }, { identity: { displayName: 'Omar Haddad', uniqueName: 'omar.haddad@example.com' } }, { identity: { displayName: 'Lea Lead', uniqueName: 'lead@example.com' } }] }) })
    : route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.reload()

  // (1) No part file yet: the single file is read as before.
  await navigate(page, 'Data & history')
  const storage = page.locator('.connection-panel', { hasText: 'Git storage' }).first()
  await storage.locator('.notice', { hasText: 'Loaded from example/storage · planning-data.json' }).waitFor()
  await navigate(page, 'People & access')
  await page.locator('.people-table tr[data-row-key="Rita Gomez"]').waitFor()
  assert.match(await text(page.locator('.people-table tr[data-row-key="Rita Gomez"]')), /US/, 'the region from planning-data.json')

  // (2) The first save: every part in one commit; planning-data.json unchanged (the copy older apps read).
  await setRegion(page, 'Rita Gomez', 'India')
  const before = gh.writes.length
  await saveToGit(page)
  const moved = gh.writes.slice(before)
  assert.equal(moved.length, 1, 'one commit')
  assert.deepEqual([...moved[0].paths].sort(), parts, 'the seven part files, nothing else')
  assert.equal(gh.read('planning-data.json'), single, 'planning-data.json is left as it was')
  assert.equal(JSON.parse(gh.read('setup/people.json')).resourceProfiles['Rita Gomez'].region, 'India')
  assert.deepEqual(Object.keys(JSON.parse(gh.read('setup/people.json'))), ['schema', 'part', 'resourceProfiles'], 'a small header, then the part')
  assert.equal(JSON.parse(gh.read('setup/table-defaults.json')).tableDefaults.defaultDensity, 'compact', 'every part carried over')
  for (const path of parts) assert.equal(gh.read(path).includes('test-token') || gh.read(path).includes('x'.repeat(52)), false, `${path}: no token or PAT`)
  const panel = await jobs(page)
  assert.match(await text(panel.locator('li.job', { hasText: 'Planning data moved to one file per part' })), /Saved as 7 files in example\/storage · setup\/ in one commit; planning-data\.json is left unchanged as a backup for older apps/)
  await panel.getByRole('button', { name: 'Close', exact: true }).click()

  // (3) A later People change: only setup/people.json.
  await setRegion(page, 'Omar Haddad', 'US')
  const next = gh.writes.length
  await saveToGit(page)
  assert.deepEqual(gh.writes.slice(next).map((write) => write.paths), [['setup/people.json']], 'one commit of the People file only')
  assert.equal(JSON.parse(gh.read('setup/people.json')).resourceProfiles['Omar Haddad'].region, 'US')
  assert.equal(gh.read('planning-data.json'), single, 'still unchanged')

  // (4) After a reload the part files are read (and the stale single file is not).
  const reads = gh.calls.length
  await page.reload()
  await navigate(page, 'Data & history')
  await page.locator('.connection-panel', { hasText: 'Git storage' }).first().locator('.notice', { hasText: 'Loaded from example/storage · setup/' }).waitFor()
  assert.equal(gh.calls.slice(reads).some((call) => call === 'GET /repos/example/storage/contents/planning-data.json'), false, 'planning-data.json is not read once the parts exist')
  await navigate(page, 'People & access')
  await page.locator('.people-table tr[data-row-key="Omar Haddad"]').waitFor()
  assert.match(await text(page.locator('.people-table tr[data-row-key="Rita Gomez"]')), /India/)
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized|Failed to load resource/.test(entry)), [])
  await context.close()
})
