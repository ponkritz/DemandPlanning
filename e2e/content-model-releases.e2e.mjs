import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, loadSample, navigate, openPage, startApp, text } from './helpers.mjs'

// Content / Model Releases (CMR-01…CMR-12; TC-CMR-06 UAT): the Content stream with the model releases of the S&S IT
// Windchill export. As Tool Owner: import the S&S IT export, set the folder filter (Admin → Streams → Stream mapping →
// Model releases from Windchill → Edit…), then the stream's Release page — one Releases table with the Source and Group
// columns, one count, the Windchill documents tab — and Pulse Check's count, with S&S IT no longer counting the rows.
// Synthetic data and placeholder folder names only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const query = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'"
const view = (name) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), url: `https://azure.example.com/tfs/Collection/${encodeURIComponent(name)}`, baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: name, viewName: name, role: 'release-source', query, showInMenu: true })
const profiles = [{ id: 'tw', url: 'https://dev.azure.com/example-org/Example%20Project/_backlogs/backlog/Team%20A/Epics', token: '', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }, view('Content')]
const releaseDetails = (page) => page.locator('.sidebar nav .nav-section', { hasText: 'RELEASE DETAILS' })
const headersOf = async (table) => (await table.locator('thead th').allTextContents()).map((label) => label.replace(/[▲▼↕▴▾↑↓]/g, '').trim()).filter(Boolean)
const tileCount = async (page) => Number((await text(page.locator('.release-counts'))).match(/Releases in October 2026 (\d+)/)?.[1] ?? NaN)

async function openContent(page) {
  await releaseDetails(page).locator('button:not(.nav-missing)', { hasText: 'Content / Model Releases' }).first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Content / Model Releases' }).waitFor()
  await page.locator('.release-counts').waitFor()
}

test('TC-CMR-06: as Tool Owner set the Windchill folder filter — Content / Model Releases lists the model releases with Source and Group, counts them once, shows the Windchill documents; Pulse Check counts them, S&S IT not', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const name of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: name })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await loadSample(page)

  // The S&S IT export, imported under Release Details.
  await navigate(page, 'Import Windchill export')
  await page.getByLabel('Name', { exact: true }).fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-model-releases.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()
  await page.locator('header.topbar input[type=month]').fill('2026-10')

  // CMR-01: the stream by its new name in the menu and on its page; no folder filter yet: Azure DevOps only.
  await openContent(page)
  const azureOnly = await tileCount(page)
  assert.ok(Number.isInteger(azureOnly), 'the Releases in the month tile')
  assert.equal(await page.getByRole('tab', { name: /^Windchill documents/ }).count(), 0, 'no Windchill documents tab without folder names')

  // CMR-03: Admin → Streams → Stream mapping → Model releases from Windchill → Edit… (Tool Owner).
  await navigate(page, /Streams$/)
  const row = page.locator('tr.model-releases-row')
  await row.waitFor()
  assert.match(await text(row), /Content \/ Model Releases Model releases from Windchill .*Not set: Content \/ Model Releases reads Azure DevOps only .*Not set/)
  await row.getByRole('button', { name: 'Edit…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit model releases from Windchill' })
  await dialog.waitFor()
  assert.equal(await dialog.getByLabel('Folder level').inputValue(), '2', 'the 2nd folder by default')
  // Too long a name: the error says why and Save is disabled (strict, CMR-03).
  await dialog.getByLabel('Folder names').fill('x'.repeat(201))
  await dialog.locator('.notice', { hasText: 'longer than 200 characters' }).waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Save', exact: true }).isDisabled(), true)
  await dialog.getByLabel('Folder names').fill('GRP-A\nGRP-B\ngrp-a')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await row.getByText('Folder filter set').waitFor()
  assert.match(await text(row), /S&S IT export · 2nd folder of the Location: GRP-A, GRP-B/, 'a repeated name kept once')

  // CMR-06, CMR-07: one Releases table with Source and Group; one count (Model X 1.0 once, Model Y; Model Z is August).
  await openContent(page)
  await page.getByRole('tab', { name: /^Windchill documents \(5\)$/ }).waitFor()
  assert.equal(await tileCount(page), azureOnly + 2, 'the tile counts both parts, each release once')
  const table = page.locator('.release-register')
  await table.waitFor()
  const headers = await headersOf(table)
  for (const name of ['Release name', 'Release', 'Approved', 'Documents', 'Source', 'Group', 'QMS-0025 match']) assert.ok(headers.includes(name), `${name}: ${headers.join(' | ')}`)
  assert.ok(headers.indexOf('Documents') < headers.indexOf('Source') && headers.indexOf('Group') < headers.indexOf('QMS-0025 match'), 'Source and Group after the common columns, before the match (§10)')
  const modelX = table.locator('tbody tr', { hasText: 'Model X' }).first()
  await modelX.waitFor()
  assert.match(await text(modelX), /Model X 1\.0 .*2 Windchill GRP-A/, 'one release for "1.0" and "v1.0", two documents')
  assert.match(await text(table.locator('tbody tr', { hasText: 'Model Y' }).first()), /Model Y — .*1 Windchill GRP-B/, 'a model folder without a sub folder: no number; the group as set')
  assert.equal(await table.locator('tbody tr', { hasText: 'Model Q' }).count(), 0, '"GRP-A 2" is not "GRP-A"')
  // CMR-08: Create Feature titles the release by its name and number only.
  const create = modelX.getByRole('button', { name: /Create Feature/ })
  if (await create.count()) assert.doesNotMatch((await create.first().getAttribute('title')) ?? '', /^Content \|/)

  // The Windchill documents tab: the counted rows with group, model folder, release; a row in a group folder "not a release".
  await page.getByRole('tab', { name: /^Windchill documents/ }).click()
  const documents = page.getByRole('tabpanel')
  await documents.getByText('not a release', { exact: true }).waitFor()
  const docHeaders = await headersOf(documents.locator('table').first())
  assert.deepEqual(docHeaders.slice(0, 3), ['Group', 'Model folder', 'Release'])
  for (const column of ['Number', 'Name', 'Location', 'Last Modified']) assert.ok(docHeaders.includes(column), `the export's ${column}`)
  assert.equal(await documents.locator('tbody tr').count(), 5)
  assert.match(await text(documents), /1 directly in a group folder: not a release, not counted/)

  // CMR-07, CMR-11: Pulse Check counts the Windchill releases with Content / Model Releases; S&S IT keeps the rest only.
  await navigate(page, 'Pulse Check')
  // Pulse Check's Month tab looks back at the month before the one selected (October with November selected).
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  await page.getByRole('tab', { name: /^Releases ·/ }).click()
  await page.locator('.release-summary h2', { hasText: /^October 2026/ }).first().waitFor()
  await page.locator('.release-summary li', { hasText: `Content / Model Releases [${azureOnly + 2}]` }).waitFor()
  const sit = page.locator('.supported-summary li', { hasText: 'S&S IT [2]' })
  await sit.waitFor()
  assert.match(await text(sit), /Model Q 1\.0, Service Tool Release 3\.1$/, 'S&S IT keeps the rows outside the group folders ("GRP-A 2" included), not Model X or Model Y')
  const quadrant = page.locator('.release-quadrant', { has: page.locator('h2', { hasText: /^Content \/ Model Releases$/ }) })
  assert.equal(await quadrant.locator('.quadrant-titles li span', { hasText: 'Model X Plan' }).count(), 1, 'a Windchill document without a link')
  assert.deepEqual(errors, [])
  await context.close()
})
