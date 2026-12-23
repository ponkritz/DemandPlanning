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
const headersOf = async (table) => (await table.locator('thead th').allTextContents()).map((label) => label.replace(/[▲▼↕▴▾↑↓ⓘ]/g, '').trim()).filter(Boolean)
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
  assert.match(await text(row), /^Model releases from Windchill Model releases \(Windchill\) .*Not set: Content \/ Model Releases reads Azure DevOps only .*Not set/)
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
  assert.match(await text(row), /Service Platform export · 2nd folder of the Location: GRP-A, GRP-B/, 'a repeated name kept once')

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
  const sit = page.locator('.supported-summary li', { hasText: 'Service Platform [2]' })
  await sit.waitFor()
  assert.match(await text(sit), /Model Q 1\.0, Service Tool Release 3\.1$/, 'S&S IT keeps the rows outside the group folders ("GRP-A 2" included), not Model X or Model Y')
  const quadrant = page.locator('.release-quadrant', { has: page.locator('h2', { hasText: /^Content \/ Model Releases$/ }) })
  assert.equal(await quadrant.locator('.quadrant-titles li span', { hasText: 'Model X Plan' }).count(), 1, 'a Windchill document without a link')
  assert.deepEqual(errors, [])
  await context.close()
})

// CMR-13 (TC-CMR-13): a model release is in every month one of its documents' Last Modified is in, read as S&S IT
// reads it — here Last Modified as Windchill writes it with a time zone ("… CEST", "Thu Oct 01 23:30:00 UTC 2026",
// "10/5/26 9:15 AM"), formats the app did not read before (both pages then showed 0 for every month). The Windchill
// documents tab says which column dates the documents and names a value it cannot read; in a month without releases the
// tab stays.
for (const [timezoneId, displayedDay] of [['UTC', 'October 1, 2026'], ['Asia/Kolkata', 'October 2, 2026']]) test(`TC-CMR-13: model releases are counted in the month of their documents’ Last Modified, as S&S IT counts; Create Feature on Windchill rows; the documents tab names the date column and an unreadable value (${timezoneId})`, async () => {
  const { page, context, errors } = await openPage(app, { roles: true, timezoneId, init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const name of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: name })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await loadSample(page)
  await navigate(page, 'Import Windchill export')
  await page.getByLabel('Name', { exact: true }).fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-model-releases-dates.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()
  await page.locator('header.topbar input[type=month]').fill('2026-10')
  // S&S IT (no folder filter yet) counts its releases of October by Last Modified: Model X 1.0 and Service Tool 3.1
  // (its own rule reads a release from a folder with a version; Model Y has none).
  await page.locator('.release-counts', { hasText: /Releases in October 2026\s*2\s*The releases/ }).waitFor()

  await openContent(page)
  const azureOnly = await tileCount(page)
  await navigate(page, /Streams$/)
  const row = page.locator('tr.model-releases-row')
  await row.getByRole('button', { name: 'Edit…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit model releases from Windchill' })
  await dialog.getByLabel('Folder names').fill('GRP-A\nGRP-B')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  await row.getByText('Folder filter set').waitFor()

  // The same months as S&S IT: October has Model X 1.0 and Model Y (Model W's "last week" is no date).
  await openContent(page)
  await page.locator('.release-counts', { hasText: /2 from Windchill/ }).waitFor()
  assert.equal(await tileCount(page), azureOnly + 2)
  const table = page.locator('.release-register')
  const modelX = table.locator('tbody tr', { hasText: 'Model X' }).filter({ hasText: 'Windchill' })
  await modelX.waitFor()
  assert.match(await text(modelX), /Model X 1\.0 October 5, 2026 2 Windchill GRP-A/, 'both documents, the newest Last Modified as Approved')
  assert.ok((await text(table.locator('tbody tr', { hasText: 'Model Y' }))).includes(`${displayedDay} 1 Windchill GRP-B`), '23:30 UTC is shown in the viewer’s time zone')
  assert.equal(await table.locator('tbody tr', { hasText: 'Model W' }).count(), 0, 'no readable date: in no month')
  // CMR-08: Create Feature and Select on a Windchill row (creation itself is disabled with the sample data).
  await modelX.getByRole('button', { name: /Create Feature/ }).waitFor()
  await modelX.getByRole('checkbox', { name: 'Select Model X' }).waitFor()

  // The Windchill documents tab: the date column used, and the value it cannot read.
  await page.getByRole('tab', { name: /^Windchill documents \(4\)$/ }).click()
  const documents = page.getByRole('tabpanel')
  await documents.getByText(/Dated by: Last Modified/).waitFor()
  await documents.locator('.notice', { hasText: '1 document without a readable Last Modified date: not counted in any month — for example “last week”.' }).waitFor()

  // A month without any release keeps the tabs, so the note can still be read.
  await page.locator('header.topbar input[type=month]').fill('2025-01')
  await page.getByRole('tab', { name: /^Windchill documents \(4\)$/ }).waitFor()
  await page.locator('.release-counts', { hasText: /0 from Windchill/ }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

// CMR-14…CMR-18 (TC-CMR-14): Model releases from Windchill showed 0 in every month. A first set-up with the folder
// level one too deep counts no Windchill release, and the page says where the documents drop out (the steps, the
// folders found at that level); after the level is corrected the releases are counted — Locations with "\" and a
// non-breaking space, "Modified By" before "Last Modified" and dates written with "(UTC)", "Etc/UTC", "… at 9:15 AM"
// and "27-10-2026". In a month without releases the Windchill documents tab names the months that have some.
test('TC-CMR-14: Model releases from Windchill at 0 — the page shows where the documents drop out; after the folder level is corrected the releases are counted', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const name of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: name })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await loadSample(page)
  await navigate(page, 'Import Windchill export')
  await page.getByLabel('Name', { exact: true }).fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-model-releases-zero.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()
  await page.locator('header.topbar input[type=month]').fill('2026-10')
  await openContent(page)
  const azureOnly = await tileCount(page)

  // The folder filter set one level too deep: 3rd folder, the group folders' names.
  const setFilter = async (level) => {
    await navigate(page, /Streams$/)
    const row = page.locator('tr.model-releases-row')
    await row.getByRole('button', { name: 'Edit…' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit model releases from Windchill' })
    await dialog.getByLabel('Folder level').selectOption(String(level))
    await dialog.getByLabel('Folder names').fill('GRP-A\nGRP B')
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()
    await dialog.waitFor({ state: 'detached' })
    await row.getByText('Folder filter set').waitFor()
  }
  await setFilter(3)
  await openContent(page)
  const zero = page.locator('.notice.model-zero')
  await zero.waitFor()
  assert.equal(await tileCount(page), azureOnly, 'no Windchill release counted')
  const said = await text(zero)
  assert.match(said, /No document of the Service Platform export has the folder GRP-A, GRP B at level 3\./)
  assert.match(said, /5 documents read; 5 with a Location\. 5 documents with a folder at level 3\. 0 documents in a group folder \(GRP-A, GRP B\)\./, 'the steps')
  assert.match(said, /Most common folders at level 3: Model X \(2\), Model Y \(1\), Model Z \(1\), Release 3\.1 \(1\)\./, 'what is at the level')
  assert.match(said, /Dated by: Last Modified\./, '"Last Modified", not "Modified By"')
  await zero.getByRole('button', { name: 'What the steps count' }).waitFor()

  // Corrected to the 2nd folder: Model X 1.0, Model Y (non-breaking space, Etc/UTC) and Model Z (27-10-2026) in October.
  await setFilter(2)
  await openContent(page)
  await page.locator('.release-counts', { hasText: /3 from Windchill/ }).waitFor()
  assert.equal(await tileCount(page), azureOnly + 3)
  assert.equal(await zero.count(), 0, 'no breakdown while releases are counted')
  const table = page.locator('.release-register')
  assert.match(await text(table.locator('tbody tr', { hasText: 'Model X' }).filter({ hasText: 'Windchill' })), /Model X 1\.0 October 5, 2026 2 Windchill GRP-A/, '"\\" and "/" paths, "v1.0" and "1.0" one release')
  assert.match(await text(table.locator('tbody tr', { hasText: 'Model Y' })), /October 1, 2026 1 Windchill GRP B/, '23:30 Etc/UTC stays on October 1')

  // A month without releases: the breakdown on the page and in the Windchill documents tab names October.
  await page.locator('header.topbar input[type=month]').fill('2025-01')
  // Only the month has no release: one quiet line, the steps and months behind ⓘ (no warning box).
  const quiet = page.locator('.model-zero-quiet')
  await quiet.first().waitFor()
  assert.match(await text(quiet.first()), /^No Windchill release in January 2025\./)
  assert.equal(await zero.count(), 0, 'no warning box for a month without releases')
  await quiet.first().getByRole('button', { name: 'Why no release' }).waitFor()
  await page.getByRole('tab', { name: /^Windchill documents \(4\)$/ }).click()
  await page.getByRole('tabpanel').locator('.model-zero-quiet', { hasText: 'No Windchill release in January 2025.' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

// CMR-19…CMR-21 (TC-CMR-20): the group folder "Models" is the 4th folder of the Location, the 5th only a grouping folder
// (a product line) and the 6th the release. With the release folder 3 folders below the group folder nothing is a
// release and the breakdown says that 2 folders below (folder 6) would count 3 releases; set to 2, the releases are
// counted, named by folder 6 alone, and the Windchill documents tab shows the grouping folder. Synthetic folder names.
test('TC-CMR-20: the release folder two folders below the group folder (folder 6 of the Location) — the breakdown suggests it, then the releases are counted', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const name of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: name })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await loadSample(page)
  await navigate(page, 'Import Windchill export')
  await page.getByLabel('Name', { exact: true }).fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-model-releases-depth.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()
  await page.locator('header.topbar input[type=month]').fill('2026-10')
  await openContent(page)
  const azureOnly = await tileCount(page)

  // CMR-19: the setting, 1 folder below by default, with the folder of the Location it gives.
  const setFilter = async (depth) => {
    await navigate(page, /Streams$/)
    const row = page.locator('tr.model-releases-row')
    await row.getByRole('button', { name: 'Edit…' }).click()
    const dialog = page.getByRole('dialog', { name: 'Edit model releases from Windchill' })
    await dialog.getByLabel('Folder level').selectOption('4')
    await dialog.getByLabel('Folder names').fill('Models')
    await dialog.getByLabel('Release folder').selectOption(String(depth))
    await dialog.locator('.model-release-position', { hasText: `Releases are read from folder ${4 + depth} of the Location.` }).waitFor()
    await dialog.getByRole('button', { name: 'Save', exact: true }).click()
    await dialog.waitFor({ state: 'detached' })
    await row.getByText(`release folder: ${depth} folder${depth === 1 ? '' : 's'} below the group folder (folder ${4 + depth} of the Location)`).waitFor()
  }
  await navigate(page, /Streams$/)
  await page.locator('tr.model-releases-row').getByRole('button', { name: 'Edit…' }).click()
  const fresh = page.getByRole('dialog', { name: 'Edit model releases from Windchill' })
  assert.equal(await fresh.getByLabel('Release folder').inputValue(), '1', '1 folder below by default')
  await fresh.getByRole('button', { name: 'Cancel' }).click()
  await fresh.waitFor({ state: 'detached' })

  // CMR-21: one folder too deep — the documents are in Models, none in a release folder; the breakdown names the fix.
  await setFilter(3)
  await openContent(page)
  const zero = page.locator('.notice.model-zero')
  await zero.waitFor()
  assert.equal(await tileCount(page), azureOnly, 'no Windchill release counted')
  const said = await text(zero)
  assert.match(said, /5 documents are in Models, but none has a folder 3 levels below it \(folder 7 of the Location\): no release\./)
  assert.match(said, /With the release folder 2 folders below the group folder \(folder 6 of the Location\), 3 releases would be counted in October 2026 \(3 releases in all months\)\./)

  // CMR-20: set to 2 — Alpha 2.1 (two documents), Beta 1.0 and Gamma 3.0, named by folder 6 alone; Line A is a grouping folder.
  await setFilter(2)
  await openContent(page)
  await page.locator('.release-counts', { hasText: /3 from Windchill/ }).waitFor()
  assert.equal(await tileCount(page), azureOnly + 3)
  assert.equal(await zero.count(), 0, 'no breakdown while releases are counted')
  const table = page.locator('.release-register')
  const alpha = table.locator('tbody tr', { hasText: 'Alpha 2.1' }).filter({ hasText: 'Windchill' })
  await alpha.waitFor()
  assert.match(await text(alpha), /Alpha 2\.1 .*2 Windchill Models/, 'two documents, one release, the group Models')
  assert.equal(await table.locator('tbody tr', { hasText: 'Line A' }).count(), 0, 'the grouping folder is no release')
  await page.getByRole('tab', { name: /^Windchill documents \(5\)$/ }).click()
  const documents = page.getByRole('tabpanel')
  await documents.getByText('not a release', { exact: true }).waitFor()
  assert.deepEqual((await headersOf(documents.locator('table').first())).slice(0, 4), ['Group', 'Grouping folder', 'Model folder', 'Release'])
  assert.match(await text(documents), /1 directly in a group or grouping folder: not a release, not counted/)
  assert.deepEqual(errors, [])
  await context.close()
})
