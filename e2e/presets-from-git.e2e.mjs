import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { mkdirSync } from 'node:fs'
import { connectionPresetsFile, connectionPresetsFixture, exampleCollection } from '../tests/fixtures/connectionPresets.mjs'

// TC-CON-160: the team's connection presets are company-internal, so they are not in the source code: the app reads
// them at start from the private Git storage (connection-presets.json, next to custom-streams.json). With the file,
// Admin → Streams → Stream mapping offers Set up for the preset of each built-in stream; without it there are no
// presets and the app still works. GitHub is mocked; Azure DevOps answers nothing. Synthetic data only; every step
// waits for what it needs, never for a time.
// TC-CON-162: a Tool Owner saves the connections of this browser as the presets (Save connections as presets… → Save
// to Git); the file has no PAT and a fresh browser is offered Set up. A Team Member sees the button disabled with why.
// Optional screenshots (E2E_SHOTS=<folder>); the assertions never depend on them.
const shots = process.env.E2E_SHOTS
const shot = async (locator, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await locator.screenshot({ path: `${shots}/${name}.png` }) }
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { const value = await check(); if (value) return value; await new Promise((resolve) => setTimeout(resolve, 50)) } throw new Error(`Timed out waiting for ${what}`) }
const mappingPanel = (page) => page.locator('.connection-panel', { hasText: 'STEP 2' })
const streamRow = (page, name) => mappingPanel(page).locator('tbody tr').filter({ has: page.locator('td:first-child', { hasText: new RegExp(`^${name}\\b`) }) }).first()

async function open(files, { role = 'Tool Owner', gh = fakeGitHub({ files: { 'access.json': cachedRoles(role), ...files } }), profiles = [], early = null, azure = null } = {}) {
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, roles: role, initArg: { saved: profiles, early }, init: ({ saved, early }) => {
    if (early) localStorage.setItem('demand-planning-server-pats-v1', JSON.stringify(early))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'owner@example.com')
    if (saved.length && !localStorage.getItem('demand-planning-azure-connection-profiles-v1')) localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(saved))
  } })
  // The reads of connection-presets.json that GitHub has answered.
  const presetReads = { count: 0 }
  await context.route('https://api.github.com/**', async (route) => {
    const read = /\/contents\/connection-presets\.json$/.test(new URL(route.request().url()).pathname) && route.request().method() === 'GET'
    await gh.route(route)
    if (read) presetReads.count += 1
  })
  for (const host of ['https://dev.azure.com/**', 'https://tfs.example.invalid/**']) await context.route(host, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  if (azure) await context.route('https://dev.azure.com/**', azure)
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await until(() => presetReads.count > 0, 'the read of connection-presets.json at start')
  return { page, context, errors, presetReads, gh }
}

test('TC-CON-160: the connection presets come from connection-presets.json in Git storage — Admin → Streams → Stream mapping offers Set up for a preset', async () => {
  const { page, errors } = await open({ 'connection-presets.json': connectionPresetsFile() })
  await navigate(page, /Streams$/)
  await mappingPanel(page).locator('thead').waitFor()
  // DP has no connection here: its row offers Set up for the DP preset read from Git, on the preset's (synthetic) server.
  const dp = streamRow(page, 'DP')
  await dp.getByRole('button', { name: 'Set up', exact: true }).waitFor()
  assert.match(await text(dp), new RegExp(exampleCollection), 'the row names where the preset reads')
  for (const name of ['CP', 'IOCC', 'Content']) await streamRow(page, name).getByRole('button', { name: 'Set up', exact: true }).waitFor()
  assert.deepEqual(errors, [])
})

test('TC-CON-160: without the file the app has no presets and still works', async () => {
  const { page, errors, presetReads } = await open({})
  assert.ok(presetReads.count > 0, 'the file was looked for')
  await navigate(page, /Streams$/)
  await mappingPanel(page).locator('thead').waitFor()
  // The built-in streams are listed, with nothing to set up from a preset.
  await streamRow(page, 'DP').waitFor()
  assert.equal(await mappingPanel(page).getByRole('button', { name: 'Set up', exact: true }).count(), 0, 'no preset to set up')
  assert.doesNotMatch(await text(mappingPanel(page)), new RegExp(exampleCollection))
  assert.deepEqual(errors, [])
})

test('TC-NAV-69: a PAT saved before the Git storage is connected is taken over when the Time Writing connection arrives — nothing to type again', async () => {
  const azure = (route) => /wiql/i.test(route.request().url()) ? route.fulfill({ json: { workItems: [{ id: 7 }] } }) : route.fulfill({ json: { count: 1, value: [{ id: 7, fields: { 'System.AssignedTo': { displayName: 'Ana Costa', uniqueName: 'ana.costa@example.com' } } }] } })
  const { page, errors } = await open({ 'connection-presets.json': connectionPresetsFile() }, { early: { 'https://dev.azure.com/example-org': 'synthetic-early-token' }, azure })
  await page.waitForFunction(() => (localStorage.getItem('demand-planning-azure-connection-profiles-v1') ?? '').includes('time-tracking') && localStorage.getItem('demand-planning-work-email-v1') === 'ana.costa@example.com')
  assert.deepEqual(errors, [])
})

// The team's connections as saved in a browser (synthetic, from the fixture), each WITH a PAT in its token field.
const base = (preset) => preset.serverUrl ? `${preset.serverUrl}/${preset.organization}` : `https://dev.azure.com/${preset.organization}`
const savedConnections = connectionPresetsFixture.map((preset) => ({ id: preset.id, url: `${base(preset)}/${preset.project}${preset.team ? `/_backlogs/backlog/${encodeURIComponent(preset.team)}/Epics` : ''}`, ...(preset.serverUrl ? { baseUrl: base(preset) } : {}), reason: preset.name, viewName: preset.viewName, showInMenu: preset.showInMenu, role: preset.role, query: preset.query, token: 'e2e-secret-pat-value', creatorEmail: 'owner@example.com' }))
const presetsPanel = (page) => page.locator('.connection-presets')

test('TC-CON-162: a Tool Owner saves the connections of this browser as connection-presets.json in Git — the file is written without any PAT, a fresh browser is offered Set up; a Team Member sees the button disabled with the reason', async () => {
  const { page, context, errors, gh } = await open({}, { profiles: savedConnections })
  await navigate(page, /Streams$/)
  const panel = presetsPanel(page)
  await panel.waitFor()
  assert.match(await text(panel), /Presets\s*0/i, 'no presets yet')
  assert.match(await text(panel), /From\s*none/i)
  const save = panel.getByRole('button', { name: 'Save connections as presets…' })
  await until(() => save.isEnabled(), 'Save connections as presets… once the file was read and the connections are mapped')
  await save.click()
  const dialog = page.getByRole('dialog').filter({ hasText: 'Save connections as presets' })
  await dialog.locator('tbody tr').nth(4).waitFor()
  assert.equal(await dialog.locator('tbody tr').count(), 5, 'Time Writing and the four mapped streams')
  assert.match(await text(dialog), /DP_Completed/)
  assert.match(await text(dialog), new RegExp(exampleCollection))
  await shot(dialog, 'connection-presets-save')
  await dialog.getByRole('button', { name: 'Save to Git', exact: true }).click()
  const written = await until(() => gh.files()['connection-presets.json'], 'connection-presets.json written to Git')
  await dialog.waitFor({ state: 'detached' })
  assert.doesNotMatch(written, /e2e-secret|owner@example\.com/, 'no PAT and no personal email in the file')
  assert.doesNotMatch(written, /"(pat|token|password)"\s*:/, 'no PAT, token or password field')
  const file = JSON.parse(written)
  assert.equal(file.kind, 'connection-presets')
  assert.deepEqual(file.presets.map((preset) => preset.key), ['time-writing-cloud', 'dp-completed', 'cp-completed', 'iocc-completed', 'content-completed'])
  assert.deepEqual(file.presets.map((preset) => preset.id), connectionPresetsFixture.map((preset) => preset.id), 'each preset keeps the ID of its connection')
  assert.ok(gh.writes.some((entry) => entry.message.startsWith('Connection presets: 5 presets')), gh.writes.map((entry) => entry.message).join(' | '))
  await until(async () => /From\s*connection-presets\.json in Git storage/i.test(await text(panel)), 'the panel names the file in Git')
  assert.match(await text(panel), /Presets\s*5/i)
  await shot(panel, 'connection-presets-panel')
  assert.deepEqual(errors, [])
  await context.close()

  // A fresh browser (no connections) reads the file at start: DP's row offers Set up at once.
  const fresh = await open({}, { gh })
  await navigate(fresh.page, /Streams$/)
  await mappingPanel(fresh.page).locator('thead').waitFor()
  await streamRow(fresh.page, 'DP').getByRole('button', { name: 'Set up', exact: true }).waitFor()
  assert.deepEqual(fresh.errors, [])
  await fresh.context.close()

  // A Team Member: the button is disabled and the reason is shown under the heading.
  const member = await open({ 'connection-presets.json': written }, { role: 'Team Member', profiles: savedConnections })
  await navigate(member.page, /Streams$/)
  const memberPanel = presetsPanel(member.page)
  await memberPanel.waitFor()
  assert.equal(await memberPanel.getByRole('button', { name: 'Save connections as presets…' }).isDisabled(), true)
  assert.match(await text(memberPanel.locator('.write-blocked')), /^Save connections as presets…: Your role does not allow “Change the stream mapping/)
  assert.deepEqual(member.errors, [])
  await member.context.close()
})

// Safety check for the move (CON-160): a team whose streams are all mapped through the shared setup in Git
// (azure-views.json, as every computer loads it at start, GIT-60) loses nothing without connection-presets.json —
// every built-in stream with a preset before stays Mapped, no Set up is needed and nothing fails.
test('TC-CON-160: with every stream in the shared setup and no presets file, each stream stays Mapped and nothing is offered to set up', async () => {
  const { presetProjectUrl } = await import('../src/connectionPresets.ts')
  const views = connectionPresetsFixture.map((preset) => ({ id: preset.id, reason: preset.name, viewName: preset.viewName, role: preset.role, showInMenu: preset.showInMenu, url: preset.role === 'time-tracking' ? `${presetProjectUrl(preset)}/_backlogs/backlog/${encodeURIComponent(preset.team || 'Example Team')}/Epics` : presetProjectUrl(preset), ...(preset.query ? { query: preset.query } : {}), ...(preset.serverUrl && !/dev\.azure\.com/.test(preset.serverUrl) ? { baseUrl: preset.serverUrl } : {}) }))
  const { page, errors, presetReads } = await open({ 'azure-views.json': JSON.stringify({ schema: 1, kind: 'azure-devops-views', views }) })
  await navigate(page, /Streams$/)
  await mappingPanel(page).locator('thead').waitFor()
  await until(() => presetReads.count > 0, 'the presets file looked for')
  // Each connection of the shared setup is a source row of its stream with Fetch (it is mapped); none offers Set up.
  for (const preset of connectionPresetsFixture) {
    const row = mappingPanel(page).locator('tbody tr.stream-source').filter({ has: page.locator('td:first-child', { hasText: preset.viewName }) }).first()
    await row.getByRole('button', { name: 'Fetch', exact: true }).waitFor()
  }
  assert.equal(await mappingPanel(page).getByRole('button', { name: 'Set up', exact: true }).count(), 0, 'nothing to set up')
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized|Failed to fetch/.test(entry)), [])
})
