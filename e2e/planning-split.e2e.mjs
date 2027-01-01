import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openGitStorage, openSection, openPage, openPerson, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { planningData, serializePlanning } from '../src/gitStorage.ts'
import { partPath, splitPlanning } from '../src/planningSplit.ts'

// GIT-41…GIT-45 (TC-GIT-42 UAT, TC-GIT-43): the shared planning data moves once from the single planning-data.json to one
// file per part in setup/, in one commit, leaving planning-data.json as it was; a later People change saves only
// setup/people.json (at once, with its change log entries, PAL-04). Until the move, People saves are disabled with a
// reason that says what to do, and the move is one click on People (TC-PAL-13). A mocked GitHub and Azure DevOps team; synthetic names only. Every step waits for what it needs.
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

test('TC-GIT-42: the first Save to Git (Move to one file per part on People) moves planning-data.json to one file per part in setup/ in one commit and leaves it unchanged; TC-GIT-43: a People change then saves only setup/people.json, at once with its log', async () => {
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
  await openGitStorage(page)
  const storage = page.locator('.connection-panel', { hasText: 'Git storage' }).first()
  await storage.locator('.notice', { hasText: 'Loaded from example/storage · planning-data.json' }).waitFor()
  await navigate(page, 'People & access')
  await page.locator('.people-table tr[data-row-key="Rita Gomez"]').waitFor()
  assert.match(await text(page.locator('.people-table tr[data-row-key="Rita Gomez"]')), /US/, 'the region from planning-data.json')

  // (2) PAL-04: People saves wait for the move, and say what to do; the move is one click (the first Save to Git).
  const rita = await openPerson(page, 'Rita Gomez')
  assert.equal(await rita.getByRole('button', { name: 'Edit', exact: true }).isDisabled(), false, 'the roles can still be changed (access.json alone)')
  assert.match(await text(rita.locator('.write-blocked')), /still one file: choose Move to one file per part/)
  assert.equal(await rita.getByRole('button', { name: 'Not part of the team' }).isDisabled(), true)
  await page.keyboard.press('Escape')
  await rita.waitFor({ state: 'detached' })
  const split = page.locator('.people-split')
  assert.match(await text(split), /The planning data in Git is still one file/)
  // The first save: every part in one commit; planning-data.json unchanged (the copy older apps read).
  const before = gh.writes.length
  await split.getByRole('button', { name: 'Move to one file per part' }).click()
  await split.waitFor({ state: 'detached' })
  const moved = gh.writes.slice(before)
  assert.equal(moved.length, 1, 'one commit')
  assert.deepEqual([...moved[0].paths].sort(), parts, 'the seven part files, nothing else')
  assert.equal(gh.read('planning-data.json'), single, 'planning-data.json is left as it was')
  assert.equal(JSON.parse(gh.read('setup/people.json')).resourceProfiles['Rita Gomez'].region, 'US', 'moved as it was')
  assert.deepEqual(Object.keys(JSON.parse(gh.read('setup/people.json'))), ['schema', 'part', 'resourceProfiles'], 'a small header, then the part')
  assert.equal(JSON.parse(gh.read('setup/table-defaults.json')).tableDefaults.defaultDensity, 'compact', 'every part carried over')
  for (const path of parts) assert.equal(gh.read(path).includes('test-token') || gh.read(path).includes('x'.repeat(52)), false, `${path}: no token or PAT`)
  const panel = await jobs(page)
  assert.match(await text(panel.locator('li.job', { hasText: 'Planning data moved to one file per part' })), /Saved as 7 files in example\/storage · setup\/ in one commit; planning-data\.json is left unchanged as a backup for older apps/)
  await panel.getByRole('button', { name: 'Close', exact: true }).click()

  // (3) A later People change: only setup/people.json, at once, in one commit with its log file (PAL-04).
  await setRegion(page, 'Rita Gomez', 'India')
  await setRegion(page, 'Omar Haddad', 'US')
  assert.deepEqual(gh.writes.slice(-2).map((write) => [...write.paths].sort()), [0, 1].map(() => [`people-access-log/${new Date().getUTCFullYear()}.json`, 'setup/people.json']), 'one commit each: the People file and its log')
  assert.equal(JSON.parse(gh.read('setup/people.json')).resourceProfiles['Omar Haddad'].region, 'US')
  assert.equal(gh.read('planning-data.json'), single, 'still unchanged')
  assert.equal(await page.locator('.git-bar').count(), 0, 'no Git bar on People')

  // (4) After a reload the part files are read (and the stale single file is not).
  const reads = gh.calls.length
  await page.reload()
  await openGitStorage(page)
  await page.locator('.connection-panel', { hasText: 'Git storage' }).first().locator('.notice', { hasText: 'Loaded from example/storage · setup/' }).waitFor()
  assert.equal(gh.calls.slice(reads).some((call) => call === 'GET /repos/example/storage/contents/planning-data.json'), false, 'planning-data.json is not read once the parts exist')
  await navigate(page, 'People & access')
  await page.locator('.people-table tr[data-row-key="Omar Haddad"]').waitFor()
  assert.match(await text(page.locator('.people-table tr[data-row-key="Rita Gomez"]')), /India/)
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized|Failed to load resource/.test(entry)), [])
  await context.close()
})

test('TC-GIT-64: after a backup is restored, Save to Git writes only the parts the person may change and names the others; TC-SET-50: a value that is not valid is named before the restore', async () => {
  const policy = defaultPolicy()
  policy.defaultRole = 'Admin'
  policy.roles.Admin = { ...policy.roles.Admin, actions: policy.roles.Admin.actions.filter((action) => !action.startsWith('capacity.') && action !== 'people.capacityRoles') }
  const data = planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: {}, capacitySettings: { hoursPerDay: 8 }, tableDefaults: { defaultDensity: 'compact' } })
  const gh = fakeGitHub({ files: { 'access.json': serializeAccess(policy), ...Object.fromEntries(Object.entries(splitPlanning(data)).map(([part, body]) => [partPath('planning-data.json', part), body])) } })
  const { page, context } = await openPage(app, { init: () => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'lead@example.com')
  } })
  await context.route('https://api.github.com/**', gh.route)
  await page.reload()
  await openSection(page, 'Data & history', 'Backup and restore')
  const panel = page.locator('.panel', { hasText: 'Backup and restore' }).last()
  const backup = { schemaVersion: 1, periods: [], audits: [], baselineRules: [], releaseScopes: [], resourceProfiles: {}, capacitySettings: { ...data.capacitySettings, hoursPerDay: 6, planLockDay: 40 }, tableDefaults: { defaultDensity: 'comfortable' } }
  await panel.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
  await panel.getByText('Last day to update the plan: 40 is not valid, 5 is used').waitFor()
  await panel.getByRole('checkbox').check()
  await panel.getByRole('button', { name: 'Restore this backup' }).click()
  await navigate(page, 'Overview')
  const bar = page.locator('.git-bar').first()
  await bar.getByText(/Left out of Save to Git, because you do not have the right to change them: Capacity settings\./).waitFor()
  const before = gh.writes.length
  await bar.getByRole('button', { name: 'Save to Git' }).click()
  // Only the part without a right is left: nothing more to save, and it is still named.
  await bar.getByRole('button', { name: 'Load latest from Git' }).waitFor()
  assert.deepEqual(gh.writes.slice(before).map((write) => write.paths), [['setup/table-defaults.json']])
  assert.equal(JSON.parse(gh.read('setup/capacity.json')).capacitySettings.hoursPerDay, 8, 'kept as in Git')
  const jobsPanel = await jobs(page)
  assert.match(await text(jobsPanel.locator('li.job', { hasText: 'Save to Git' })), /Left out, because you do not have the right to change them: Capacity settings/)
  await context.close()
})
