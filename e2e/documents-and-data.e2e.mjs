import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { actionRow, closeColumnOptions, fixture, loadSample, navigate, openColumnOptions, openPage, openSection, profileItem, startApp, text, toggleFilter, indexItems, openIndexItem, chooseEpic } from './helpers.mjs'
// CMR-01: the menu shows Content as “Content / Model Releases” (its stored name stays “Content”; STR-11: ⋯, ⚙ and About show the name too).
const shownName = (name) => ({ Content: 'Content \\/ Model Releases', DP: 'Digital Platform', CP: 'Clinical Platform', IOCC: 'Interoperability', 'S&S IT': 'Service Platform' })[name] ?? name
// STR-11: the name as the page shows it (⋯, ⚙, About, the bulk creation rows).
const shownAs = (name) => ({ Content: 'Content / Model Releases', DP: 'Digital Platform', CP: 'Clinical Platform', IOCC: 'Interoperability', 'S&S IT': 'Service Platform' })[name] ?? name

// UI-10: every table has one Export that offers Excel or CSV.
const exportFrom = async (page, scope, format = 'CSV (.csv)') => { await scope.getByRole('button', { name: /^Export/ }).first().click(); const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: format }).click()]); return download }

// Documentation, Windchill export and data-safety scenarios of the UAT (TC-DOC-01, TC-DOC-02, TC-CON-39, TC-CON-37,
// TC-STO-04, TC-INS-01, TC-QV-23, TC-QV-43, TC-QV-55, TC-QV-40, TC-QV-44), automated against the built web app.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// UI-63: every closed group of the section index opened.
const openGroups = async (nav) => { await nav.waitFor(); const closed = nav.locator('.section-index-group[aria-expanded="false"]'); while (await closed.count()) await closed.first().click() }

test('TC-DOC-01: the Tool Documentation page has one tab per document in docs/, each rendered without raw Markdown', async () => {
  const { page, context, errors } = await openPage(app)
  await navigate(page, 'Tool Documentation')
  const files = readdirSync(new URL('../docs/', import.meta.url)).filter((file) => file.endsWith('.md'))
  // DOC-15, DOC-17: one entry per document, and the Version history (a table read from the release notes, TC-DOC-05). Above
  // 20 entries only the group of the document shown is open (UI-63).
  const nav = page.getByRole('navigation', { name: 'Documents', exact: true })
  assert.deepEqual(await indexItems(page, 'Documents').allInnerTexts(), ['User guide', 'Quick start'], 'the other phases are closed')
  await openGroups(nav)
  const allTabs = indexItems(page, 'Documents')
  assert.equal(await allTabs.count(), files.length + 1, `${files.length} entries, one per document, and the Version history`)
  const tabs = allTabs.filter({ hasNotText: /^Version history$/ })
  assert.equal(await tabs.count(), files.length)
  for (let index = 0; index < files.length; index += 1) {
    await tabs.nth(index).click()
    const panel = page.locator('.docs-panel')
    await panel.locator('h1, h2').first().waitFor()
    // The test plan itself quotes "|---|" and "**" as examples of raw Markdown, so only unrendered table rules are checked.
    const body = await panel.innerText()
    assert.doesNotMatch(body, /^\|---\|/m, `${await tabs.nth(index).innerText()} shows no raw Markdown`)
    assert.doesNotMatch(body, /^\*\*TC-/m, `${await tabs.nth(index).innerText()} renders bold text`)
    assert.match(body, /docs\/.+\.md · this build/)
  }
  for (const label of ['Validation package', 'Traceability matrix', 'Known issues', 'Software components', 'Security assessment', 'DFMEA', 'Development process']) {
    assert.equal(await tabs.filter({ hasText: label }).count(), 1, `${label} tab`)
  }
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-DOC-07: Tool Documentation groups the document tabs under the V-model phases, in order', async () => {
  const { page, context, errors } = await openPage(app)
  await navigate(page, 'Tool Documentation')
  const nav = page.getByRole('navigation', { name: 'Documents', exact: true })
  await nav.waitFor()
  await openGroups(nav)
  // DOC-17: the phases as groups of the index, in the order of VALIDATION-PACKAGE.md §1.1, with Start here first (DOC-12).
  const phases = (await nav.locator('.section-index-group').allInnerTexts()).map((label) => label.replace(/[▾▸]/g, '').trim().toLowerCase())
  assert.deepEqual(phases, ['start here', '1 plan', '2 design inputs', '3 risk and security', '4 design outputs', '5 verification', '6 validation', '7 release and transfer', 'reference'])
  const tabsOf = async (phase) => (await nav.locator('.section-index-section').filter({ has: page.locator('.section-index-group', { hasText: phase }) }).locator('.section-index-item').allInnerTexts()).map((label) => label.trim())
  assert.deepEqual(await tabsOf('Start here'), ['User guide', 'Quick start'])
  assert.deepEqual(await tabsOf('2 Design inputs'), ['Requirements', 'Retired requirements', 'UI standards'])
  assert.deepEqual(await tabsOf('4 Design outputs'), ['Technical design', 'Mind map', 'Data flow', 'Software components', 'SWBOM', 'Azure DevOps setup'])
  assert.deepEqual(await tabsOf('7 Release and transfer'), ['Version history', 'Release notes', 'Known issues', 'Fixed issues', 'Handover to a new owner', 'Moving the app'])
  // UI-63: a closed group stays closed for the person after a reload; the filter finds a document in any group.
  await nav.getByRole('button', { name: 'Reference' }).click()
  await page.reload()
  await navigate(page, 'Tool Documentation')
  await nav.getByRole('button', { name: 'Reference', expanded: false }).waitFor()
  await nav.getByRole('button', { name: '5 Verification', expanded: true }).waitFor()
  await nav.getByRole('searchbox').fill('known')
  assert.deepEqual(await indexItems(page, 'Documents').allInnerTexts(), ['Known issues'])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-DOC-05: Tool Documentation → Version history — date, version and changes, one row per release, newest first; filter by kind and search', async () => {
  const { page, context, errors } = await openPage(app)
  await navigate(page, 'Tool Documentation')
  await openGroups(page.getByRole('navigation', { name: 'Documents', exact: true }))
  const tabs = indexItems(page, 'Documents')
  const labels = (await tabs.allInnerTexts()).map((label) => label.trim())
  assert.equal(labels.indexOf('Version history') + 1, labels.indexOf('Release notes'), 'right before the Release notes')
  await tabs.filter({ hasText: /^Version history$/ }).click()
  const table = page.locator('.content table').first()
  await table.locator('tbody tr').first().waitFor()
  assert.deepEqual((await table.locator('thead th').allInnerTexts()).map((label) => label.replace(/[▾▴]/g, '').trim().toLowerCase()).slice(0, 6), ['date', 'version', 'kind', 'changes', 'author', 'pr'])
  // The newest version of this build first, as in package.json and the release notes.
  const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
  const first = table.locator('tbody tr').first()
  assert.match(await text(first), new RegExp(`^\\d{4}-\\d{2}-\\d{2}\\s+v${version.replaceAll('.', '\\.')}\\b`))
  const count = page.locator('.record-count').filter({ hasText: /^\d+ of \d+ versions$/ })
  const all = await text(count)
  // Search narrows the rows; Reset filters brings them back.
  // #49 is one of two PRs recorded for v16.0.1; the row lists both and is Fixed.
  await page.getByRole('searchbox', { name: 'Search the version history' }).fill('#49')
  await count.filter({ hasText: /^1 of / }).waitFor()
  const match = await table.locator('tbody tr').first().locator('td').allInnerTexts()
  assert.equal(match[1], 'v16.0.1')
  assert.equal(match[2], 'Fixed')
  assert.match(match[3], /Ask the app feature lookup; Edit selected rows on On-Demand pages/)
  assert.equal(match[5], '#49, #50')
  await toggleFilter(page, 'Kind', 'Added')
  await count.filter({ hasText: /^0 of / }).waitFor()
  await toggleFilter(page, 'Kind', 'Added')
  await toggleFilter(page, 'Kind', 'Fixed')
  await count.filter({ hasText: /^1 of / }).waitFor()
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await count.filter({ hasText: all }).waitFor()
  // The release notes themselves stay one tab further, as a document.
  await tabs.filter({ hasText: /^Release notes$/ }).click()
  await page.locator('.docs-panel', { hasText: 'docs/RELEASE-NOTES.md · this build' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-DOC-02: a link to another document opens it at the linked section, and Download .md downloads the document', async () => {
  const { page, context, errors } = await openPage(app)
  await navigate(page, 'Tool Documentation')
  await openIndexItem(page, 'Documents', 'Requirements')
  await page.locator('.docs-panel a', { hasText: 'TEST-PLAN.md §7' }).first().click()
  assert.equal(await text(page.locator('.section-index-item[aria-current]')), 'Test plan')
  // Document headings are rendered one level down (the panel title is the h2), so a "##" section is an h3.
  await page.locator('.docs-panel h3', { hasText: '7. Requirements coverage matrix' }).waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download .md' }).click()])
  assert.equal(download.suggestedFilename(), 'TEST-PLAN.md')
  assert.equal(readFileSync(await download.path(), 'utf8'), readFileSync(new URL('../docs/TEST-PLAN.md', import.meta.url), 'utf8'))
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-DOC-14, TC-DOC-18: the Data flow and the Mind map show their chart from the build', async () => {
  const { page, context, errors } = await openPage(app)
  await navigate(page, 'Tool Documentation')
  for (const [name, rows] of [['Data flow', 10], ['Mind map', 34]]) {
  await openIndexItem(page, 'Documents', name)
  await page.locator('.docs-panel img.markdown-image[alt^="' + (rows === 10 ? 'Data flow' : 'Flow between the views:') + '"]').waitFor()
  const chart = page.locator('.docs-panel img.markdown-image')
  await chart.scrollIntoViewIfNeeded()
  await page.waitForFunction((element) => element.complete && element.naturalWidth > 0, await chart.elementHandle())
  const facts = await chart.evaluate((element) => ({ src: element.currentSrc, fits: element.getBoundingClientRect().width <= element.parentElement.getBoundingClientRect().width + 1 }))
  assert.ok(facts.src.startsWith(new URL(app.url).origin) || facts.src.startsWith('data:image/svg+xml'), 'a file of the build')
  assert.equal(facts.fits, true, 'inside the page')
  assert.equal(await page.locator('.docs-panel table').first().locator('tbody tr').count(), rows, 'the rows of the first table')
  }
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-DOC-04: the user guide is the first tab and the profile menu\'s User guide opens it; its screenshots load from the build and its clips play from the build', async () => {
  const { page, context, errors } = await openPage(app)
  await navigate(page, 'Tool Documentation')
  // Another document is chosen first, so that the profile menu has to bring the guide back.
  await openIndexItem(page, 'Documents', 'Requirements')
  await profileItem(page, 'User guide')
  const tabs = indexItems(page, 'Documents')
  assert.equal(await text(tabs.first()), 'User guide', 'the first tab')
  assert.equal(await text(page.locator('.section-index-item[aria-current]')), 'User guide', 'opened by the profile menu')
  const panel = page.locator('.docs-panel')
  await panel.locator('h2', { hasText: 'User guide' }).first().waitFor()
  // Every screenshot is a file of this build (same origin or data:) and loads; none is left as text.
  const origin = new URL(app.url).origin
  const images = panel.locator('img.markdown-image')
  assert.ok(await images.count() >= 30, 'the screenshots are shown')
  assert.equal(await panel.locator('span.muted', { hasText: /^\[/ }).count(), 0, 'no picture missing from the build')
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded()
    await page.waitForFunction((element) => element.complete, await image.elementHandle())
    const { src, width } = await image.evaluate((element) => ({ src: element.currentSrc, width: element.naturalWidth }))
    assert.ok(src.startsWith(origin) || src.startsWith('data:image/png'), `${src} is from the app`)
    assert.ok(width > 0, `${src} loads`)
  }
  // The clips: muted, loaded only when played, from the app's own files, with a poster; one plays.
  const videos = panel.locator('figure.markdown-video video')
  assert.ok(await videos.count() >= 6, 'the clips are shown')
  for (const video of await videos.all()) {
    const facts = await video.evaluate((element) => ({ src: element.src, poster: element.poster, muted: element.muted, preload: element.preload, controls: element.controls }))
    assert.ok(facts.src.startsWith(origin), `${facts.src} is from the app`)
    assert.ok(facts.poster, 'a poster')
    assert.deepEqual([facts.muted, facts.preload, facts.controls], [true, 'none', true])
  }
  const first = videos.first()
  await first.scrollIntoViewIfNeeded()
  await first.evaluate((element) => element.play())
  await page.waitForFunction((element) => element.currentTime > 0.2, await first.elementHandle())
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-39 / TC-CON-37 / TC-QV-27: a Windchill export lists its unique releases, clubbed names included, its raw rows on their own tab, and exports a neutralised CSV', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await navigate(page, 'Import Windchill export')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  const releases = page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first()
  await releases.waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  const body = await text(releases)
  assert.match(body, /5 releases · 6 of 7 documents · 1 clubbed/)
  // QV-62: Release name ▸ (opens the documents), Release, the latest date, Documents (a count).
  for (const row of ['▸ Remote Diagnostics 1.6 2026-10-01 2', '▸ Service1_rel1_Service2_rel2 1 + 2 2026-10-06 1', '▸ DemoLink 3.2 2026-08-01 1']) assert.ok(body.includes(row), row)
  assert.match(body, /1 document without a release number in the name/)
  const download = await exportFrom(page, releases)
  const csv = readFileSync(await download.path(), 'utf8')
  assert.match(csv, /Remote Diagnostics/)
  // CON-69: a cell that a spreadsheet would read as a formula is prefixed so that it stays text.
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-formula.csv'))
  // CON-108: the question names what is replaced.
  await page.getByRole('dialog', { name: /^Upload to “/ }).getByRole('button', { name: 'Replace results', exact: true }).click()
  await page.locator('.notice, .panel', { hasText: /windchill-formula/ }).first().waitFor().catch(() => {})
  // VIEW-01, QV-62: the imported rows are on the "Source data" tab, not below the releases.
  assert.equal(await page.getByLabel(/^Search (?!the app)/).count(), 0, 'the raw rows are not shown on the Releases tab')
  await page.getByRole('tab', { name: /^Source data/ }).click()
  await page.getByLabel(/^Search (?!the app)/).waitFor()
  const exported = await exportFrom(page, page.getByRole('tabpanel'))
  const content = readFileSync(await exported.path(), 'utf8')
  assert.ok(content.includes("'=HYPERLINK") || content.includes('"\'=HYPERLINK'), `formula cell is neutralised: ${content.split('\n')[1]}`)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-STO-04 / TC-INS-01: a JSON backup contains the app state but no PAT, connection profile or Git token', async () => {
  const secret = 'e2e-secret-pat-value-0123456789'
  const { page, context, errors } = await openPage(app, { init: () => {
    localStorage.setItem('demand-planning-git-token-v1', 'e2e-secret-git-token-9876543210')
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([{ id: 'tw', url: 'https://dev.azure.com/org/QMS', reason: 'QMS-0025', role: 'time-tracking', creatorEmail: 'me@example.com', showInMenu: true, token: 'e2e-secret-pat-value-0123456789' }]))
  } })
  // The start-up fetch with the test PAT fails (NAV-41 opens Get started with the reason): close it first.
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await page.reload()
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await guide.waitFor({ timeout: 20000 })
  await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await openSection(page, 'Data & history', 'Backup and restore')
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export current JSON backup/ }).click()])
  assert.match(download.suggestedFilename(), /^demand-planning-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const backup = readFileSync(await download.path(), 'utf8')
  const state = JSON.parse(backup)
  assert.ok(typeof state === 'object' && state !== null && 'schemaVersion' in state)
  assert.equal(backup.includes(secret), false, 'no PAT in the backup (STO-09)')
  assert.equal(backup.includes('e2e-secret-git-token'), false, 'no Git token in the backup (STO-09)')
  // STO-07, STO-08: the same file is restored only after the tick; a file that is no backup is refused.
  const panel = page.locator('.panel', { hasText: 'Backup and restore' })
  await panel.locator('input[type=file]').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
  await panel.locator('.notice').waitFor()
  assert.equal(await panel.getByRole('button', { name: 'Restore this backup' }).count(), 0, 'not a backup')
  await panel.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  const restore = panel.getByRole('button', { name: 'Restore this backup' })
  await restore.waitFor()
  assert.equal(await restore.isDisabled(), true)
  await panel.getByRole('checkbox').check()
  await restore.click()
  await panel.getByText('Backup loaded into the app.').waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-40: an export with a Location column reads its releases from Location, lists the unique locations and exports them', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await navigate(page, 'Import Windchill export')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-locations.csv'))
  const releases = page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first()
  await releases.waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  let body = await text(releases)
  assert.match(body, /5 releases · 6 of 7 documents · from Location/)
  for (const row of ['DemoLink R3.2', 'Remote Diagnostics 1.7', '▸ Remote Diagnostics 1.6 2026-10-01 2 1', 'Service1 1.0']) assert.ok(body.includes(row), row)
  assert.match(body, /1 document without a release in the Location/)
  assert.deepEqual((await releases.locator('tbody tr td:first-child button').allInnerTexts()).map((name) => name.replace(/^▸\s*/, '')), ['Service1', 'Sample Portal', 'Remote Diagnostics', 'Remote Diagnostics', 'DemoLink'], 'newest Last Modified first')
  await releases.locator('summary', { hasText: /unique locations/ }).click()
  body = await text(releases)
  assert.match(body, /6 unique locations/)
  assert.ok(body.includes('/Products/Remote Diagnostics 1.6/DHF 2 Remote Diagnostics 1.6'), 'the unique locations table shows the folder, its count and the release read from it')
  assert.ok(body.includes('/Quality/Manuals 1 none'))
  assert.equal(await page.getByRole('button', { name: 'Save locations to Git' }).count(), 0, 'no Git storage connected: no save button')
  const download = await exportFrom(page, releases.locator('details.dp-counted', { hasText: /unique locations/ }))
  // The CSV starts with a UTF-8 byte-order mark so that Excel reads it as UTF-8.
  const csv = readFileSync(await download.path(), 'utf8').replace(/^\uFEFF/, '').split('\r\n')
  assert.equal(csv[0], 'Location,Documents,Releases read from it,Release folder')
  assert.equal(csv[1], '/Products/Remote Diagnostics 1.6/DHF,2,Remote Diagnostics 1.6,Products/Remote Diagnostics 1.6')
  await releases.locator('label.inline-field', { hasText: /^Read from/ }).locator('select').selectOption('name')
  // The names in this fixture are plain document names: only the clubbed one holds releases.
  assert.match(await text(releases), /1 release · 1 of 7 documents · 1 clubbed · from Document name/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-41: the export page follows the header month, sorts by any column and has draggable column widths', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await navigate(page, 'Import Windchill export')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  const releases = page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first()
  await releases.waitFor()
  const month = page.getByLabel('Month', { exact: true })
  assert.equal(await month.count(), 1, 'the export page shows the header month picker')
  await month.fill('2026-10')
  assert.match(await text(releases), /4 of 5 releases with a document Last Modified in October 2026 · 5 documents/)
  await month.fill('2026-08')
  let body = await text(releases)
  assert.match(body, /1 of 5 releases with a document Last Modified in August 2026 · 1 document/)
  assert.ok(body.includes('DemoLink 3.2'))
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  assert.match(await text(releases), /5 releases · 6 of 7 documents/)
  const names = async () => (await releases.locator('tbody tr td:first-child button').allInnerTexts()).map((name) => name.replace(/^▸\s*/, ''))
  await releases.getByRole('button', { name: /^Release name/ }).click()
  assert.deepEqual((await names())[0], 'DemoLink', 'A→Z')
  await releases.getByRole('button', { name: /^Release name/ }).click()
  assert.deepEqual((await names())[0], 'Service1_rel1_Service2_rel2', 'Z→A')
  await releases.getByRole('button', { name: /^Latest Last Modified/ }).click()
  assert.deepEqual((await names())[0], 'Service1_rel1_Service2_rel2', 'newest first again (2026-10-06)')
  // QV-65: 8 headings — Release name, Release, Latest Last Modified, Documents, Time Writing Feature, Planned (h), Booked (h), QMS-0025 match.
  assert.equal(await releases.locator('th [role=separator]').count(), 8, 'every heading (the hours and QMS-0025 match included) has a resize handle')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-23: the export\'s releases have a QMS-0025 match column with Create Feature, sortable, as on the DP table', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await navigate(page, 'Import Windchill export')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  const releases = page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first()
  await releases.waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  assert.equal(await releases.getByRole('button', { name: /^QMS-0025 match/ }).count(), 1, 'the column heading sorts')
  const rows = releases.locator('table').first().locator('tbody > tr')
  assert.equal(await rows.count(), 5)
  // Without the QMS-0025 board loaded there is nothing to match: each row says so and offers Create Feature, disabled
  // with the reason (no Time Writing connection, or no Epic loaded to put the Feature under).
  assert.equal(await releases.locator('.board-match', { hasText: 'board not loaded' }).count(), 5)
  const create = releases.getByRole('button', { name: 'Create Feature' })
  assert.equal(await create.count(), 5)
  assert.equal(await create.first().isDisabled(), true)
  assert.match(await releases.locator('.board-match small.muted').nth(1).innerText(), /Connect the QMS-0025 Time Writing connection first|Load the QMS-0025 board first/)
  await releases.getByRole('button', { name: /^QMS-0025 match/ }).click()
  assert.equal(await rows.count(), 5, 'sorting by the match keeps every release')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-53 / TC-QV-43: "＋ ECP" imports the export as the ECP page whatever the file is called, read by project, with the common Release name / Release columns', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await page.locator('nav button', { hasText: /^＋\s*IEN \(Capabilities\)$/ }).click()
  assert.equal(await page.getByLabel(/^Name/).first().inputValue(), 'ECP', 'the import is named after the stream')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-ecp.csv'))
  const releases = page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first()
  await releases.waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  const body = await text(releases)
  assert.match(body, /123456/)
  // QV-62 (CON-86 retired): an ECP release is a project, shown with the columns every Release page has.
  const headers = (await releases.locator('thead th').allTextContents()).map((header) => header.trim().toLowerCase())
  assert.deepEqual(headers.slice(0, 2), ['release name', 'release'], `common columns first: ${headers.join(' | ')}`)
  assert.ok(!headers.some((header) => header.startsWith('project')), `no Project columns: ${headers.join(' | ')}`)
  assert.equal(await page.getByRole('tab', { name: 'Releases', exact: true }).getAttribute('aria-selected'), 'true', 'the main tab is Releases, not Projects')
  assert.match(body, /Lab Automation/)
  assert.equal(await page.locator('nav button', { hasText: /^＋\s*IEN \(Capabilities\)$/ }).count(), 0, 'ECP is no longer "not imported"')
  assert.equal(await page.locator('nav button', { hasText: /^\S*\s*IEN \(Capabilities\)$/ }).count(), 1, 'ECP opens the export')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-55 / TC-QV-28: an ECP setup named "ECP - Type 2" reads projects from the 3rd Location folder, is listed on its own, with compact page actions', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await page.locator('nav button', { hasText: /^＋\s*IEN \(Capabilities\)$/ }).click()
  assert.equal(await page.getByLabel('Logic').inputValue(), 'ecp', 'opened from ＋ ECP: the ECP setup')
  await page.getByLabel('Project details at').selectOption('3')
  await page.getByLabel(/^Name/).first().fill('ECP - Type 2')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-ecp-type2.csv'))
  const releases = page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first()
  await releases.waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  let body = await text(releases)
  assert.match(body, /Patient Monitor/)
  assert.match(body, /Scanner/)
  assert.equal(await page.locator('nav button', { hasText: /IEN \(Capabilities\) - Type 2$/ }).count(), 1, 'the export has its own menu entry')
  assert.equal(await page.locator('nav button', { hasText: /IEN \(Capabilities\) export$/ }).count(), 1, '＋ ECP export adds another')
  // TC-QV-28: the page's actions are compact — a small import button and a ⋯ menu with the rest.
  assert.equal(await page.getByRole('button', { name: 'Remove' }).count(), 0, 'no full-size Remove button')
  assert.equal(await page.locator('.view-actions button[title="Import newer export"]').count(), 1, 'Import newer export is a small button with its name as tooltip')
  await page.getByRole('button', { name: 'More actions: IEN (Capabilities) - Type 2' }).click()
  assert.equal(await page.getByRole('menuitem', { name: 'Remove this export…' }).count(), 1, 'Remove is in the ⋯ menu')
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('menu').count(), 0, 'Escape closes the menu')
  // The setup can be changed on the export's page: the 2nd folder gives the parent folder instead.
  await releases.getByLabel('Project details at').selectOption('2')
  await page.getByRole('dialog', { name: 'Change how this export is read?' }).getByRole('button', { name: 'Save', exact: true }).click()
  body = await text(releases)
  assert.match(body, /Programs/)
  assert.doesNotMatch(body, /Patient Monitor ▸/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-04 / TC-UI-05: every table follows the table default — move, hide, density, one Export with Excel dates; Settings → Table defaults changes them all', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await navigate(page, 'Import Windchill export')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.getByRole('tab', { name: /^Source data/ }).click()
  const table = page.getByRole('tabpanel')
  const headings = () => table.locator('thead th').allTextContents()
  assert.deepEqual((await headings()).map((h) => h.trim()), ['Number', 'Name', 'State', 'Last Modified'])
  // Move with Column options (↑) and hide a column there, then Apply (UI-76); the order and choice stay for this table.
  const options = await openColumnOptions(table)
  await options.getByRole('button', { name: 'Move Name up' }).click()
  await options.getByRole('checkbox', { name: 'State', exact: true }).uncheck()
  assert.deepEqual((await headings()).map((h) => h.trim()), ['Number', 'Name', 'State', 'Last Modified'], 'nothing changes before Apply')
  await closeColumnOptions(options)
  assert.deepEqual((await headings()).map((h) => h.trim()), ['Name', 'Number', 'Last Modified'], '1, 2, 3 → 2, 1, 3; State hidden')
  await table.getByLabel('Row density').selectOption('compact')
  assert.equal(await table.locator('.data-table-compact').count(), 1)
  // One Export: Excel holds the date as a real date-time (a number with a date format).
  await table.getByRole('button', { name: /^Export/ }).first().click()
  const [xlsx] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Excel (.xlsx)' }).click()])
  assert.match(xlsx.suggestedFilename(), /\.xlsx$/)
  const { readXlsx } = await import('../src/xlsx.ts')
  const [sheet] = await readXlsx(new Uint8Array(readFileSync(await xlsx.path())))
  assert.deepEqual(sheet.rows[0], ['Name', 'Number', 'Last Modified'], 'the export follows the shown columns and order')
  assert.match(sheet.rows[1][2], /^\d{4}-\d{2}-\d{2}/, 'the date cell is a real date in the workbook (read back as a date)')
  // Admin → Design defaults → Tables (SET-18, UI-45, UI-52): Edit… → without CSV → Save; every Export offers Excel only.
  await navigate(page, 'Design defaults')
  await openIndexItem(page, 'Design defaults', 'Tables')
  await page.locator('.panel', { has: page.getByRole('heading', { name: 'Tables' }) }).getByRole('button', { name: 'Edit…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the table defaults' })
  await editor.getByRole('checkbox', { name: 'CSV (.csv)' }).uncheck()
  await editor.getByRole('button', { name: 'Save' }).click()
  await editor.waitFor({ state: 'detached' })
  await navigate(page, 'Import Windchill export')
  await page.locator('nav button', { hasText: /windchill-export/ }).first().click().catch(() => {})
  await page.getByRole('tab', { name: /^Source data/ }).click()
  assert.equal(await page.getByRole('tabpanel').getByRole('button', { name: 'Export Excel' }).count(), 1, 'one format: a single Export Excel button')
  assert.deepEqual(errors, [])
  await context.close()
})

// UI-52: Admin → Design defaults, on one of its tabs.
const openDesign = async (page, tab) => {
  await navigate(page, 'Design defaults')
  await openIndexItem(page, 'Design defaults', tab)
  await page.locator('.panel', { has: page.getByRole('heading', { name: 'Fixed rules' }) }).waitFor()
}

test('TC-UI-41: Design defaults — each tab a summary with Edit… and Save, pop-up sizes for every pop-up, Reset asks first', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1280, height: 900 })
  await openDesign(page, 'Pop-ups')
  const popups = page.locator('.panel', { has: page.getByRole('heading', { name: 'Pop-ups' }) })
  await popups.getByText('50% of the window, at least 480 px, at most 620 px').waitFor()
  const width = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--popup-width'))
  assert.equal(await width(), 'clamp(480px, 50vw, 620px)', 'the built-in pop-up width')
  await popups.getByRole('button', { name: 'Edit…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the pop-up sizes' })
  assert.equal(await editor.getByRole('button', { name: 'Save' }).isDisabled(), true, 'nothing changed yet: Save waits')
  await editor.getByRole('combobox', { name: 'Pop-up: Share of the window', exact: true }).selectOption('60')
  await editor.getByRole('combobox', { name: 'Pop-up: At most', exact: true }).selectOption('720')
  await editor.getByRole('button', { name: 'Save' }).click()
  await editor.waitFor({ state: 'detached' })
  await popups.getByText('60% of the window, at least 480 px, at most 720 px').waitFor()
  assert.equal(await width(), 'clamp(480px, 60vw, 720px)', 'every pop-up follows it now')
  // Reset asks first; Cancel keeps the values.
  await page.getByRole('button', { name: 'Reset to the built-in defaults…' }).click()
  const confirm = page.getByRole('dialog', { name: 'Reset every design default?' })
  assert.equal(Math.round((await confirm.boundingBox()).width), 720, 'the confirmation itself is 60% of a 1280 px window, at most 720 px')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await confirm.waitFor({ state: 'detached' })
  assert.equal(await width(), 'clamp(480px, 60vw, 720px)')
  await page.getByRole('button', { name: 'Reset to the built-in defaults…' }).click()
  await confirm.getByRole('button', { name: 'Reset for everyone' }).click()
  await popups.getByText('50% of the window, at least 480 px, at most 620 px').waitFor()
  assert.equal(await width(), 'clamp(480px, 50vw, 620px)')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-45: How it looks shows the sample table, chart and pop-up widths; an Edit… pop-up previews its values before Save and Cancel leaves everything as saved', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await openDesign(page, 'Tables')
  const looks = page.locator('.panel', { has: page.getByRole('heading', { name: 'How it looks' }) })
  const sample = looks.locator('.design-preview .data-table')
  await sample.locator('tbody tr', { hasText: 'Sample release 4.2' }).waitFor()
  assert.equal(await sample.evaluate((table) => table.classList.contains('data-table-comfortable')), true, 'the saved density: Comfortable')
  // Tables → Edit… → Compact: the pop-up's sample table is compact at once, before Save.
  await page.locator('.panel', { has: page.getByRole('heading', { name: 'Tables' }) }).getByRole('button', { name: 'Edit…' }).click()
  const tables = page.getByRole('dialog', { name: 'Edit the table defaults' })
  await tables.locator('.design-preview .data-table-comfortable').waitFor()
  await tables.getByRole('combobox', { name: 'Row density' }).first().selectOption('compact')
  await tables.locator('.design-preview .data-table-compact').waitFor()
  await tables.getByRole('button', { name: 'Cancel' }).click()
  await tables.waitFor({ state: 'detached' })
  assert.equal(await sample.evaluate((table) => table.classList.contains('data-table-comfortable')), true, 'Cancel: the page still shows the saved density')
  await openDesign(page, 'Charts')
  await looks.getByRole('checkbox', { name: 'Data labels' }).waitFor()
  // Pop-ups → Edit… → at most 720 px: the preview shows it on a 1440 px screen, the app's pop-ups keep theirs until Save.
  await openDesign(page, 'Pop-ups')
  assert.equal(await looks.locator('.design-preview-popup[data-size="popupWidth"][data-width="620"]').count(), 1, 'Pop-up 620 px on 1440 px')
  await page.locator('.panel', { has: page.getByRole('heading', { name: 'Pop-ups' }) }).getByRole('button', { name: 'Edit…' }).click()
  const popups = page.getByRole('dialog', { name: 'Edit the pop-up sizes' })
  await popups.getByRole('combobox', { name: 'Pop-up: At most', exact: true }).selectOption('720')
  await popups.locator('.design-preview-popup[data-size="popupWidth"][data-width="720"]').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--popup-width')), 'clamp(480px, 50vw, 620px)', 'nothing changes in the app before Save')
  await popups.getByRole('button', { name: 'Cancel' }).click()
  await popups.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-46: Alternating row colours — switched on in Design defaults → Tables, every table shows every second row tinted', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await openDesign(page, 'Tables')
  const looks = page.locator('.panel', { has: page.getByRole('heading', { name: 'How it looks' }) })
  await looks.locator('.design-preview .data-table').waitFor()
  assert.equal(await looks.locator('.design-preview .data-table-striped').count(), 0, 'off unless set')
  await page.locator('.panel', { has: page.getByRole('heading', { name: 'Tables' }) }).getByRole('button', { name: 'Edit…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit the table defaults' })
  await editor.getByRole('checkbox', { name: /^Alternating row colours/ }).check()
  await editor.locator('.design-preview .data-table-striped').waitFor()
  await editor.getByRole('button', { name: 'Save' }).click()
  await editor.waitFor({ state: 'detached' })
  const table = looks.locator('.design-preview .data-table-striped')
  await table.waitFor()
  const colours = await table.locator('tbody tr').evaluateAll((rows) => rows.slice(0, 2).map((row) => getComputedStyle(row.querySelector('td')).backgroundColor))
  assert.notEqual(colours[0], colours[1], `rows alternate: ${colours.join(' / ')}`)
  // KB-351: in the light theme the tint is --row-stripe (#eceff3), not the near-white --surface-2 (#f3f4f6).
  assert.equal(colours[1], 'rgb(236, 239, 243)', 'the light stripe is the visible --row-stripe')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-06: the page tables follow the table default too — My Work keeps its tree, Backlog Health its lists, each with Column options and one Export', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await page.getByRole('button', { name: 'Load synthetic sample' }).click()
  await navigate(page, 'My Tasks [Board]')
  const pick = page.locator('input[placeholder^="Choose a person"]').first()
  await pick.click(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
  const work = page.locator('.data-table').first()
  await work.locator('button.tree-toggle').first().click()
  assert.ok(await work.locator('tr.work-child').count() > 0, 'a Feature opens its children as rows of the same table')
  assert.equal(await work.getByRole('button', { name: /^Column options/ }).count(), 1)
  assert.equal(await work.getByRole('button', { name: /^Export/ }).count(), 1)
  await navigate(page, 'Backlog Health')
  assert.equal(await page.getByRole('button', { name: 'Export CSV' }).count(), 0, 'no second export: the table has its own')
  assert.equal(await page.locator('.data-table').getByRole('button', { name: /^Column options/ }).count(), 1)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-18: Pulse Check shows the Supported summary next to Releases, with the S&S IT export\'s releases of the month', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await navigate(page, 'Import Windchill export')
  // The export page names the import after the stream so that Pulse Check finds it.
  await page.getByLabel(/name/i).first().fill('S&S IT').catch(() => {})
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()
  await navigate(page, 'Pulse Check')
  // The Releases tab shows the month before the header month ("Releases · last month").
  await page.getByLabel('Month', { exact: true }).fill('2026-11')
  await page.getByRole('tab', { name: /^Releases ·/ }).click()
  const supported = page.locator('.supported-summary')
  await supported.waitFor()
  const body = await text(supported)
  assert.match(body, /SUPPORTED/)
  assert.match(body, /October 2026 · 4 supported releases/)
  assert.match(body, /Service Platform \[4\] : Service1_rel1_Service2_rel2 1 \+ 2, Sample Portal 12\.1, Remote Diagnostics 1\.7, Remote Diagnostics 1\.6/)
  await page.getByLabel('Month', { exact: true }).fill('2026-09')
  assert.match(await text(supported), /Service Platform \[1\] : DemoLink 3\.2/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-17: Pulse Check folds the DP Supported Releases list; Show list opens it and the choice is remembered', async () => {
  const { page, context, errors } = await openPage(app, { init: () => {
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([{ id: 'dp', url: 'https://azure.example.com/tfs/Collection/DP', baseUrl: 'https://azure.example.com/tfs', reason: 'DP', viewName: 'DP', role: 'release-source', query: 'SELECT [System.Id] FROM WorkItems', showInMenu: true, token: 'e2e-dp-token-0123456789' }]))
  } })
  await navigate(page, 'Pulse Check')
  await page.getByRole('tab', { name: /^Current month releases/ }).click()
  const panel = page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Supported Releases · Digital Platform/ }) }).first()
  await panel.waitFor()
  const toggle = panel.getByRole('button', { name: 'Show list' })
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false', 'folded by default')
  assert.equal(await panel.locator('.empty-state, table').count(), 0, 'no list and no message while folded')
  assert.match(await text(panel), /0 releases · 0 milestones/, 'the count stays visible')
  await toggle.click()
  assert.match(await text(panel), /The Digital Platform view has not been fetched yet/)
  assert.equal(await panel.getByRole('button', { name: 'Hide list' }).getAttribute('aria-expanded'), 'true')
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Pulse Check')
  await page.getByRole('tab', { name: /^Current month releases/ }).click()
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Supported Releases · Digital Platform/ }) }).first().getByRole('button', { name: 'Hide list' }).waitFor() // remembered for this viewer
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-42: tables fit their columns — widening a column widens the table — and Wrap text wraps long cells', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1300 })
  await navigate(page, 'Import Windchill export')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  const releases = page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first()
  await releases.waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  const table = releases.locator('table.resizable')
  assert.match(await table.getAttribute('class'), /\bno-wrap\b/, 'one line per cell by default')
  const widths = () => table.locator('thead th').evaluateAll((cells) => cells.map((cell) => Math.round(cell.getBoundingClientRect().width)))
  const before = await widths(), tableBefore = (await table.boundingBox()).width
  // Drag the right edge of the first heading 200px to the right.
  const handle = table.locator('thead th').first().locator('[role=separator]')
  const box = await handle.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 200, box.y + box.height / 2, { steps: 5 })
  await page.mouse.up()
  const after = await widths(), tableAfter = (await table.boundingBox()).width
  assert.ok(after[0] >= before[0] + 190, `the first column grew (${before[0]} → ${after[0]})`)
  assert.deepEqual(after.slice(1), before.slice(1), 'the other columns keep their width')
  assert.ok(tableAfter >= tableBefore + 190, `the table grew instead (${tableBefore} → ${tableAfter})`)
  await releases.getByLabel('Wrap text').check()
  assert.match(await table.getAttribute('class'), /\bwrap\b/)
  assert.equal(await table.locator('tbody td').first().evaluate((cell) => getComputedStyle(cell).whiteSpace), 'pre-wrap')
  await releases.getByLabel('Wrap text').uncheck()
  assert.equal(await table.locator('tbody td').first().evaluate((cell) => getComputedStyle(cell).whiteSpace), 'nowrap')
  assert.deepEqual(errors, [])
  await context.close()
})

// QV-132: State, Type and People are filters of the table on every Azure DevOps stream, not rows above it.
test('TC-QV-118: a stream’s Releases table has State, Type and People as filters with their counts, no summary rows; they narrow the table and Reset filters shows all', async () => {
  const query = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'"
  const view = (name) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), url: `https://azure.example.com/tfs/Collection/${encodeURIComponent(name)}`, baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: name, viewName: name, role: 'release-source', query, showInMenu: true })
  const profiles = [{ id: 'tw', url: 'https://dev.azure.com/example-org/Quality%20Project/_backlogs/backlog/Example%20Team/Epics', token: '', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }, ...['DP', 'CP', 'IOCC', 'Content'].map(view)]
  const { page, context, errors } = await openPage(app, { roles: true, init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await loadSample(page)
  for (const name of ['DP', 'CP', 'IOCC', 'Content']) {
    await page.locator('.sidebar nav button').filter({ hasText: new RegExp(`(^|[^A-Za-z])${shownName(name)}$`) }).first().click()
    await page.locator('.page-loading').waitFor({ state: 'detached' })
    await page.getByLabel('Period', { exact: true }).selectOption('all')
    if (name !== 'DP') await page.getByRole('tab', { name: /^Source data/ }).click()
    const filters = page.getByRole('group', { name: / filters$/ }).filter({ has: page.getByRole('button', { name: /^People/ }) }).first()
    await filters.waitFor()
    assert.equal(await page.locator('.summary-row').count(), 0, `${name}: no State / Type / People rows`)
    const view = page.locator('.query-view'), count = view.getByText(/ of \d+ items/).first()
    const [, all] = /of (\d+) items/.exec(await text(count))
    assert.match(await text(count), /\d+ overdue · \d+ changed in 7 days/, `${name}: overdue and changed in the count line`)
    if (process.env.SHOT && name === 'DP') { await page.setViewportSize({ width: 1600, height: 1000 }); await page.screenshot({ path: process.env.SHOT }); await page.setViewportSize({ width: 1300, height: 1000 }) }
    await filters.getByRole('button', { name: /^Type/ }).click()
    const option = filters.locator('label', { hasText: /\(\d+\)$/ }).first(), [, n] = /\((\d+)\)$/.exec(await text(option))
    await option.click()
    await view.getByText(`${n} of ${all} items · filtered`).waitFor()
    await page.keyboard.press('Escape')
    await filters.getByRole('button', { name: 'Reset filters' }).click()
    await view.getByText(`${all} of ${all} items`).waitFor()
    assert.doesNotMatch(await text(count), /filtered/, `${name}: every row again`)
  }
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-43: every Release page has the source bar, counts, Releases | Source data tabs (Tool Validations: Expiry list | Master list | Tool List [TFS] | Setup, no Releases table) and the common columns in order', async () => {
  // DP, IOCC and Content read the synthetic sample's release documents (the same query, so each shows them); the
  // Time Writing connection comes first so that the sample loads. Nothing is fetched: Azure DevOps answers 401.
  const query = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'"
  const view = (name) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), url: `https://azure.example.com/tfs/Collection/${encodeURIComponent(name)}`, baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: name, viewName: name, role: 'release-source', query, showInMenu: true })
  const profiles = [{ id: 'tw', url: 'https://dev.azure.com/example-org/Quality%20Project/_backlogs/backlog/Example%20Team/Epics', token: '', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }, ...['DP', 'IOCC', 'Content', 'Tool Validations'].map(view)]
  const { page, context, errors } = await openPage(app, { roles: true, init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  const guide = page.getByRole('dialog').filter({ hasText: 'Get started' })
  if (await guide.waitFor({ timeout: 10000 }).then(() => true, () => false)) await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await loadSample(page)
  const open = async (name) => { await page.locator('.sidebar nav button').filter({ hasText: new RegExp(`(^|[^A-Za-z])${shownName(name)}$`) }).first().click(); await page.locator('.page-loading').waitFor({ state: 'detached' }); await page.locator('.release-source').getByRole('button', { name: `More actions: ${shownAs(name)}`, exact: true }).waitFor() }
  const releases = () => page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).first()
  const headers = async () => (await releases().locator('thead').waitFor(), await releases().locator('thead th').allTextContents()).map((header) => header.replace(/[▴▾▲▼↑↓ⓘ]/g, '').trim().toLowerCase())
  const show = page.getByLabel('Period', { exact: true })
  // counts: the tiles after Releases in {Month} (QV-58, QV-64; at most three, UI-STANDARDS §9).
  const parts = async (name, { counts }) => {
    const bar = page.locator('.release-source')
    // (1) Source bar (QV-70): only Show: {month} / All months, ↻ and ⋯ — no name, source or ⓘ Info; where the data
    // comes from and when it was fetched is the first line of ⋯ (not an action).
    assert.equal(await text(bar.locator('.view-source-bar')).then((shown) => shown.includes(' · ')), false, `${name}: no name · source · fetched in the bar`)
    assert.equal(await bar.getByRole('button', { name: 'Info', exact: true }).count(), 0, `${name}: no ⓘ Info in the bar`)
    await bar.getByRole('button', { name: `More actions: ${shownAs(name)}`, exact: true }).click()
    const menu = page.getByRole('menu', { name: shownAs(name) })
    assert.match(await text(menu.locator('.view-actions-note')), /^.+ · .*(fetched|imported) /, `${name}: ⋯ starts with source · when fetched`)
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'detached' })
    // TVL-14 (a named exception to §10 (1) and (3)): Tool Validations has no Releases table, so no Show — its
    // master list's Current Month Status and counts are for the header month.
    // QV-134: elsewhere the drop-down Period, with the Month beside it; nothing of it in the top bar.
    const tool = name === 'Tool Validations'
    const monthLabel = await page.getByLabel('Month', { exact: true }).inputValue().then((value) => new Date(`${value}-01T00:00:00Z`).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }))
    if (tool) {
      assert.equal(await show.count(), 0, `${name}: no Period`)
    } else {
      // QV-84: Month | PI | Date range | All months.
      assert.deepEqual(await show.locator('option').allInnerTexts(), ['Month', 'PI', 'Date range', 'All months'], `${name}: Period: Month / PI / Date range / All months`)
      assert.equal(await show.inputValue(), 'month', `${name}: the selected month by default`)
    }
    assert.equal(await bar.locator('.view-actions .primary', { hasText: '↻' }).count(), 1, `${name}: ↻`)
    assert.equal(await bar.getByRole('button', { name: `More actions: ${shownAs(name)}` }).count(), 1, `${name}: ⋯`)
    // (2) Counts: every stream, with the tiles it has a rule for; the numbers in the one KPI size (24px, §9).
    // TVL-64 (a named exception to §1 / §9): Tool Validations shows them as compact tiles (number and a short label) in the
    // header row, beside ↻ and Publish, on every tab; their sentences are in the one ⓘ What was counted.
    if (tool) {
      await page.locator('.page-toolbar .release-counts-inline').waitFor()
      assert.equal(await page.locator('.release-page > .release-counts').count() + await page.getByRole('tabpanel').locator('.release-counts').count(), 0, `${name}: no counts above the tabs or on a tab`)
      assert.equal(await page.locator('.release-counts small').count(), 0, `${name}: no sentence under the numbers`)
    }
    assert.deepEqual((await page.locator('.release-counts .metric-grid article > span').allInnerTexts()).map((label) => label.trim().toLowerCase()), [`${tool ? 'validations' : 'releases'} in ${monthLabel.toLowerCase()}`, ...(tool ? counts.map((count) => count.replace(/ validations$/, '')) : counts)], `${name}: the counts`)
    assert.equal(await page.locator('.release-counts').getByRole('button', { name: /What was counted/ }).count(), 1, `${name}: ⓘ What was counted`)
    for (const size of await page.locator('.release-counts .metric-grid article > strong').evaluateAll((numbers) => numbers.map((number) => getComputedStyle(number).fontSize))) assert.equal(size, '24px', `${name}: KPI numbers 24px`)
    // (3) Tabs: Releases | Source data (n), with every month shown.
    if (!tool) await show.selectOption('all')
    const tabs = page.getByRole('tablist', { name: 'Result' })
    await tabs.waitFor()
    const labels = (await tabs.getByRole('tab').allInnerTexts()).map((label) => label.trim())
    // TVL-14 (a named exception to §10 (3)): Tool Validations has Expiry list | Master list | Tool List [TFS] (the
    // query's rows; Validation Documents [TFS] with a second query), then a tab per other source and Setup last; no
    // Releases table.
    if (tool) {
      assert.deepEqual(labels, ['Expiry list', 'Master list', 'Tool List [TFS]', 'Setup'], `${name}: Expiry list | Master list | Tool List [TFS] | Setup`)
      await tabs.getByRole('tab', { name: 'Tool List [TFS]' }).click()
      await page.locator('.panel', { has: page.locator('h2', { hasText: /^Tool List \[TFS\]/ }) }).locator('tbody tr').first().waitFor()
      assert.equal(await page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).count(), 0, `${name}: no Releases table`)
      return
    }
    assert.equal(labels[0], 'Releases', `${name}: the Releases tab first`)
    assert.match(labels.at(-1), /^Source data \(\d+\)$/, `${name}: Source data (n)`)
    assert.deepEqual(labels.slice(1, -1), [], `${name}: no tabs between`)
  }
  // The common end of the Releases table (QV-65): the Time Writing Feature, its hours, then the QMS-0025 match.
  const commonEnd = ['time writing feature', 'planned (h)', 'booked (h)', 'qms-0025 match']
  const rightAligned = async (label) => { const index = (await headers()).indexOf(label) + 1; return releases().locator(`tbody tr td:nth-child(${index})`).first().evaluate((cell) => getComputedStyle(cell).textAlign) }
  await open('DP')
  await parts('DP', { counts: ['completed', 'supported'] })
  // QV-70: what ⓘ Info held — the month filter rule, the items fetched, the milestone names — is behind ⋯ → About this source….
  await page.getByRole('button', { name: 'More actions: Digital Platform', exact: true }).click()
  await page.getByRole('menuitem', { name: 'About this source…' }).click()
  const about = page.getByRole('dialog', { name: 'About this source' })
  assert.match(await text(about), /RELEASE PAGE · Digital Platform/i, 'About: the eyebrow names the page')
  assert.match(await text(about), / · fetched .*Month: DDT Date \(UTC\).*items fetched/, 'About: source · fetched, then the details')
  await about.getByRole('button', { name: 'Close', exact: true }).last().click()
  await about.waitFor({ state: 'detached' })
  // (4) DP: its query's rows are the releases — Select first (bulk Create Features), the QMS-0025 match last.
  let shown = await headers()
  assert.equal(shown[0], 'select', 'DP: Select first')
  assert.deepEqual(shown.slice(1, 4), ['release name', 'version', 'release classification (detected)'], 'DPF-12: then Release name, Version, Release Classification (detected)')
  assert.deepEqual(shown.slice(-4), commonEnd, 'DP: Time Writing Feature, Planned (h), Booked (h), then QMS-0025 match last')
  for (const label of ['planned (h)', 'booked (h)']) assert.equal(await rightAligned(label), 'right', `DP: ${label} right-aligned`)
  for (const label of ['Select all shown', 'Clear']) assert.equal(await releases().getByRole('button', { name: label, exact: true }).count(), 1, `DP toolbar: ${label}`)
  assert.equal(await releases().getByRole('button', { name: /^Create Features \(0\)$/ }).count(), 1)

  await open('IOCC')
  await parts('IOCC', { counts: ['completed', 'supported'] })

  // QV-64: Content counts its releases of the month (no Completed or Supported rule); Tool Validations its master
  // list's tools, Supported as Pulse Check counts them (no Completed rule with one query, TVL-36).
  await open('Tool Validations')
  await parts('Tool Validations', { counts: ['supported validations'] })

  await open('Content')
  await parts('Content', { counts: [] })
  shown = await headers()
  assert.deepEqual(shown, ['select', 'release name', 'approved', 'documents', 'time writing feature', 'planned (h)', 'booked (h)', 'qms-0025 match'], 'Content: the common columns in the standard order (no Release number: the Title is the release)')
  assert.equal(await releases().locator('tbody tr td:nth-child(4)').first().evaluate((cell) => getComputedStyle(cell).textAlign), 'right', 'Documents right-aligned')
  assert.equal(await releases().getByRole('button', { name: 'Select all shown', exact: true }).count(), 1, 'Content toolbar: Select all shown')

  await navigate(page, 'Import Windchill export')
  await page.getByLabel(/^Name/).first().fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.getByRole('tab', { name: /^Source data/ }).waitFor()
  await parts('S&S IT', { counts: ['supported'] })
  assert.deepEqual(await headers(), ['release name', 'release', 'latest last modified', 'documents', ...commonEnd], 'S&S IT: Release name, Release, the latest date (Approved place), Documents, the matched Feature with its hours, the QMS-0025 match')
  for (const label of ['documents', 'planned (h)', 'booked (h)']) assert.equal(await rightAligned(label), 'right', `S&S IT: ${label} right-aligned`)
  // QV-64: the tiles count what the table lists for the month — the same number as the table's "n of N releases".
  await show.selectOption('month')
  const [listed] = (await text(releases().locator('.record-count'))).match(/^\d+/) ?? ['']
  assert.equal(await text(page.locator('.release-counts .metric-grid article').first().locator('strong')), listed, 'S&S IT: Releases in the month = the releases the table lists')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-55: every Release page shows Period, Month, ↻, ⋯ and ⚙ on one row, with no empty band above the tiles', async () => {
  // The DP, CP, IOCC, Content and Tool Validations pages read the synthetic sample (as TC-QV-43); an Epic with a Product
  // Owner in the cached Epic setup brings no filter into the bar.
  const query = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'"
  const view = (name) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), url: `https://azure.example.com/tfs/Collection/${encodeURIComponent(name)}`, baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: name, viewName: name, role: 'release-source', query, showInMenu: true })
  const profiles = [{ id: 'tw', url: 'https://dev.azure.com/example-org/Example%20Project/_backlogs/backlog/Example%20Team/Epics', token: '', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }, ...['DP', 'CP', 'IOCC', 'Content', 'Tool Validations'].map(view)]
  const epicSetup = { schema: 1, kind: 'epic-setup', lists: [], epics: [{ epicId: 1, epicTitle: 'Sample Epic', fields: [], productOwner: { email: 'owner.a@example.com', name: 'Owner A' } }] }
  const { page, context, errors } = await openPage(app, { width: 1536, roles: true, init: ([list, setup]) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)); localStorage.setItem('demand-planning-epic-setup-v1', JSON.stringify(setup)) }, initArg: [profiles, epicSetup] })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  const guide = page.getByRole('dialog').filter({ hasText: 'Get started' })
  if (await guide.waitFor({ timeout: 10000 }).then(() => true, () => false)) await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await loadSample(page)
  const check = async (name) => {
    const row = await actionRow(page, `Settings for ${shownAs(name)}`)
    assert.equal(row.toolbars, 1, `${name}: one row of page actions`)
    assert.ok(row.sameRow, `${name}: ⚙ on the row of Period, ↻ and ⋯ (${JSON.stringify(row)})`)
    assert.ok(row.gearLast, `${name}: ⚙ last, at the right end`)
    assert.ok(row.height <= row.line + 4, `${name}: the row is one line of controls high (${row.height} px for a ${row.line} px line)`)
    assert.ok(row.gap >= 0 && row.gap <= 20, `${name}: no empty band under the row (${row.gap} px)`)
    const bar = page.locator('.page-toolbar .release-source')
    assert.equal(await bar.getByRole('button', { name: `More actions: ${shownAs(name)}`, exact: true }).count(), 1, `${name}: ⋯ in the row`)
    assert.equal(await bar.getByLabel('Month', { exact: true }).count(), 1, `${name}: the month in the row`)
    assert.equal(await page.locator('header.topbar input[type=month]').count(), 0, `${name}: no second month in the top bar`)
    assert.equal(await bar.getByRole('button', { name: /^Product Owner: / }).count(), 0, `${name}: no Product Owner filter (retired)`)
    // The first thing under the row (a warning about the data, else the tiles) follows at the page's gap.
    const top = await page.locator('.release-page > .release-counts, .release-page > .result-tabs').first().evaluate((element) => Math.round(element.getBoundingClientRect().top))
    const under = await page.locator('.content > .page-toolbar').evaluate((element) => Math.round(element.getBoundingClientRect().bottom))
    const notices = await page.locator('.release-page > .notice').evaluateAll((list) => list.reduce((sum, notice) => sum + Math.round(notice.getBoundingClientRect().height) + 14, 0))
    assert.ok(top - under - notices <= 20, `${name}: the tiles or tabs follow the row and its warnings (${top - under - notices} px of empty space)`)
  }
  for (const name of ['DP', 'CP', 'IOCC', 'Content', 'Tool Validations']) {
    await page.locator('.sidebar nav button').filter({ hasText: new RegExp(`(^|[^A-Za-z])${shownName(name)}$`) }).first().click()
    await page.locator('.page-loading').waitFor({ state: 'detached' })
    await page.locator('.release-source').getByRole('button', { name: `More actions: ${shownAs(name)}`, exact: true }).waitFor()
    await check(name)
  }
  // A Windchill stream's page (S&S IT, imported from an export) has the same row.
  await navigate(page, 'Import Windchill export')
  await page.getByLabel(/^Name/).first().fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.getByRole('tab', { name: /^Source data/ }).waitFor()
  await check('S&S IT', { owner: false })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-56 / UAT: the four columns from the QMS-0025 board share one soft tint with a hint on every heading — DP, Content and a Windchill page, light and dark, hovered and ticked rows', async () => {
  // The same synthetic release pages as TC-QV-55 (nothing is fetched: Azure DevOps answers 401). QV-74.
  const query = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'"
  const view = (name) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), url: `https://azure.example.com/tfs/Collection/${encodeURIComponent(name)}`, baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: name, viewName: name, role: 'release-source', query, showInMenu: true })
  const profiles = [{ id: 'tw', url: 'https://dev.azure.com/example-org/Example%20Project/_backlogs/backlog/Example%20Team/Epics', token: '', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }, ...['DP', 'Content'].map(view)]
  const { page, context, errors } = await openPage(app, { width: 1536, roles: true, scale: 1, init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  const guide = page.getByRole('dialog').filter({ hasText: 'Get started' })
  if (await guide.waitFor({ timeout: 10000 }).then(() => true, () => false)) await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await loadSample(page)
  const four = ['Time Writing Feature', 'Planned (h)', 'Booked (h)', 'QMS-0025 match']
  const releases = () => page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).first()
  // What a colour token resolves to in the theme in use (a probe element, so it is the computed rgb).
  const token = (name) => page.evaluate((property) => { const probe = document.createElement('i'); probe.style.background = `var(${property})`; document.body.append(probe); const colour = getComputedStyle(probe).backgroundColor; probe.remove(); return colour }, name)
  const setTheme = async (theme) => { await page.evaluate((value) => document.documentElement.setAttribute('data-theme', value), theme); await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve()))) }
  const background = (locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor)
  // QMS_SHOTS=<folder>: a picture of the table scrolled to its right end (where the four columns are), for a look by eye.
  const shoot = async (name, theme) => {
    if (!process.env.QMS_SHOTS) return
    const scroll = releases().locator('.data-table-scroll').first()
    await scroll.evaluate((element) => { element.scrollLeft = element.scrollWidth; element.scrollIntoView({ block: 'start' }); window.scrollBy(0, -200) })
    await page.screenshot({ path: `${process.env.QMS_SHOTS}/${name}-${theme}.png` })
    await scroll.evaluate((element) => { element.scrollLeft = 0 })
  }
  const check = async (name) => {
    const table = releases().locator('table').first()
    await table.locator('tbody tr').first().waitFor()
    const heads = table.locator('thead th')
    const labels = (await heads.allTextContents()).map((label) => label.replace(/[▴▾▲▼↑↓]/g, '').trim())
    for (const label of four) {
      const head = heads.filter({ hasText: label }).first()
      assert.match(await head.getAttribute('class'), /\bqms-head\b/, `${name}: ${label} heading is in the group`)
      assert.equal(await head.getByRole('button', { name: `About ${label}` }).count(), 1, `${name}: ${label} has the ⓘ hint`)
      const at = labels.findIndex((entry) => entry.startsWith(label))
      assert.match(await table.locator('tbody tr').first().locator('td').nth(at).getAttribute('class'), /\bqms-cell\b/, `${name}: a ${label} cell is in the group`)
    }
    const others = labels.map((label, at) => ({ label, at })).filter(({ label }) => label && !four.some((entry) => label.startsWith(entry)))
    for (const { label, at } of others) {
      assert.doesNotMatch(await heads.nth(at).getAttribute('class') ?? '', /qms/, `${name}: ${label} heading has no tint`)
      assert.doesNotMatch(await table.locator('tbody tr').first().locator('td').nth(at).getAttribute('class') ?? '', /qms/, `${name}: ${label} cell has no tint`)
    }
    assert.ok(others.length > 0, `${name}: columns outside the group`)
    const first = table.locator('tbody tr').first()
    for (const theme of ['light', 'dark']) {
      await page.mouse.move(0, 0)
      await setTheme(theme)
      const soft = await token('--qms-soft'), surface = await token('--surface')
      assert.notEqual(soft, surface)
      for (const label of four) {
        const at = labels.findIndex((entry) => entry.startsWith(label))
        assert.equal(await background(heads.nth(at)), soft, `${name} ${theme}: ${label} heading tint`)
        assert.equal(await background(first.locator('td').nth(at)), soft, `${name} ${theme}: ${label} cell tint`)
      }
      const plain = others.find(({ label }) => label !== 'Select')
      assert.notEqual(await background(first.locator('td').nth(plain.at)), soft, `${name} ${theme}: ${plain.label} cell is not tinted`)
      // The heading's line under it, and the text still readable (the heading colour is a token, not the tint).
      assert.equal(await heads.nth(labels.findIndex((entry) => entry.startsWith(four[0]))).evaluate((element) => getComputedStyle(element).boxShadow.includes('inset')), true, `${name} ${theme}: the line under the heading`)
      // A hovered row: its colour mixes into the tint, the group stays tinted (no transparent cell).
      const at = labels.findIndex((entry) => entry.startsWith('Planned'))
      await first.hover()
      const hovered = await background(first.locator('td').nth(at))
      assert.notEqual(hovered, 'rgba(0, 0, 0, 0)', `${name} ${theme}: hovered cell keeps a background`)
      await page.mouse.move(0, 0)
      await shoot(name.replace(/\W+/g, '-'), theme)
    }
    await setTheme('light')
  }
  // The DP table, with a row ticked (Select): the tint stays; Total and group rows have none (no cell class on them).
  const open = async (name) => { await page.locator('.sidebar nav button').filter({ hasText: new RegExp(`(^|[^A-Za-z])${shownName(name)}$`) }).first().click(); await page.locator('.page-loading').waitFor({ state: 'detached' }); await page.locator('.release-source').getByRole('button', { name: `More actions: ${shownAs(name)}`, exact: true }).waitFor(); await page.getByLabel('Period', { exact: true }).selectOption('all') }
  await open('DP')
  await releases().locator('tbody tr').first().waitFor()
  const dpRow = releases().locator('tbody tr').first()
  await dpRow.getByRole('checkbox').check()
  assert.match(await text(releases()), /1 selected/, 'a row is ticked')
  await check('DP')
  const planned = releases().locator('thead th').filter({ hasText: 'Planned (h)' })
  await page.mouse.move(0, 0)
  await setTheme('dark')
  assert.equal(await background(dpRow.locator('td').nth((await releases().locator('thead th').allTextContents()).findIndex((label) => label.includes('Planned')))), await token('--qms-soft'), 'DP dark: a ticked row keeps the tint')
  await setTheme('light')
  // The hint says where the colour comes from.
  await page.mouse.move(0, 0)
  await planned.getByRole('button', { name: 'About Planned (h)' }).scrollIntoViewIfNeeded()
  // Focus opens the hint; a scroll closes it again, so focus again until it stays (not a wait on time).
  const aboutPlanned = planned.getByRole('button', { name: 'About Planned (h)' }), tip = page.getByRole('tooltip')
  for (let attempt = 0; attempt < 5 && !(await tip.isVisible()); attempt += 1) { await aboutPlanned.blur(); await aboutPlanned.focus(); await tip.waitFor({ timeout: 2000 }).catch(() => undefined) }
  assert.equal(await text(page.getByRole('tooltip')), 'From QMS-0025 (the Time Writing board)', 'the hint text')
  await page.keyboard.press('Escape')
  await page.getByRole('tooltip').waitFor({ state: 'detached' })
  // Export carries no colour, no hint and the same headings (QV-74: the hint is not a heading).
  const csv = readFileSync(await (await exportFrom(page, releases())).path(), 'utf8')
  assert.match(csv.split('\n')[0], /Time Writing Feature.*Planned \(h\).*Booked \(h\).*QMS-0025 match/, 'Export: the same headings')
  assert.doesNotMatch(csv.split('\n')[0], /From QMS-0025|ⓘ|About /, 'Export: no hint text')
  // CP's table needs the signed documents of a release-folder tree, which the sample does not hold: its columns are covered by tests/qms-columns.test.mjs.
  await open('Content')
  await check('Content')
  await navigate(page, 'Import Windchill export')
  await page.getByLabel(/^Name/).first().fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.getByRole('tab', { name: /^Source data/ }).waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  await check('S&S IT')
  // The Source data tab has no tint.
  await page.getByRole('tab', { name: /^Source data/ }).click()
  assert.equal(await page.locator('th.qms-head, td.qms-cell').count(), 0, 'Source data: no tint')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-40: no bulk creation Epic is built in — without one mapped, Create Features is disabled with the reason and opens Bulk creation; my own Epic set there is used', async () => {
  // The same synthetic DP, IOCC and Content release pages as TC-QV-43; nothing is fetched (Azure DevOps answers 401).
  const query = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'"
  const view = (name) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), url: `https://azure.example.com/tfs/Collection/${encodeURIComponent(name)}`, baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: name, viewName: name, role: 'release-source', query, showInMenu: true })
  const profiles = [{ id: 'tw', url: 'https://dev.azure.com/example-org/Quality%20Project/_backlogs/backlog/Example%20Team/Epics', token: '', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }, ...['DP', 'IOCC', 'Content'].map(view)]
  const { page, context, errors } = await openPage(app, { roles: true, init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles })
  await context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await loadSample(page)
  const open = async (name) => { await page.locator('.sidebar nav button').filter({ hasText: new RegExp(`(^|[^A-Za-z])${shownName(name)}$`) }).first().click(); await page.locator('.page-loading').waitFor({ state: 'detached' }); await page.locator('.release-source').getByRole('button', { name: `More actions: ${shownAs(name)}`, exact: true }).waitFor(); await page.getByLabel('Period', { exact: true }).selectOption('all') }
  const releases = () => page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).first()
  const note = (stream) => releases().getByRole('note').filter({ hasText: `No ${shownAs(stream)} bulk creation Epic is set` })
  const create = () => releases().getByRole('button', { name: /^Create Features \(\d+\)$/ })
  await open('DP')
  assert.equal(await text(note('DP')), 'No Digital Platform bulk creation Epic is set: map it in Admin → Streams → Bulk creation.', 'the reason next to the button')
  await releases().getByRole('button', { name: 'Select all shown', exact: true }).click()
  assert.notEqual(await text(create()), 'Create Features (0)', 'releases are ticked')
  assert.equal(await create().isDisabled(), true, 'DP Create Features is disabled without a mapped Epic')
  // Content too (the IOCC sample here has no releases; IOCC shares Content's release table and reason, L1).
  await open('Content')
  await note('Content').waitFor()
  assert.equal(await create().isDisabled(), true, 'Content Create Features is disabled too')
  // The button next to the reason opens Admin → Streams → Bulk creation: every stream "not set".
  await open('DP')
  await releases().getByRole('button', { name: 'Open Bulk creation Epics' }).click()
  const panel = page.locator('.bulk-epics')
  await panel.waitFor()
  assert.equal(await text(page.locator('header.topbar h1')), 'Streams')
  assert.equal(await page.getByRole('tab', { name: 'Bulk creation' }).getAttribute('aria-selected'), 'true', 'SET-29: the shared bulk creation Epics')
  const row = (stream) => page.locator('.bulk-epics').getByRole('row', { name: new RegExp(`^${shownAs(stream)}`) })
  for (const stream of ['DP', 'IOCC', 'Content']) { assert.match(await text(row(stream)), /not set/, `${stream}: not set`); assert.doesNotMatch(await text(row(stream)), /built in/, `${stream}: no built-in Epic`) }
  // No Git storage is connected, so the shared Epic cannot be set there: set my own in the same table (SET-71).
  await chooseEpic(panel, 'Digital Platform my bulk Epic', '15000')
  await row('DP').getByRole('button', { name: 'Save' }).click()
  await row('DP').filter({ hasText: /#15000.*mine/ }).waitFor()
  // Mapped: the reason is gone, Create Features opens and works under the mapped Epic.
  await open('DP')
  await releases().getByRole('button', { name: 'Select all shown', exact: true }).click()
  assert.equal(await note('DP').count(), 0, 'no reason once the Epic is mapped')
  assert.equal(await create().isDisabled(), false, 'Create Features is enabled')
  await create().click()
  const dialog = page.getByRole('dialog').filter({ hasText: /Create Features for \d+ Digital Platform release/ })
  await dialog.waitFor()
  assert.match(await text(dialog), /Under Epic #15000/, 'the mapped Epic is used')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-QV-44: the result of an action on a Release page — a Windchill import, a file that is not an export — is listed in Background jobs, not as a notice on the page', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await navigate(page, 'Import Windchill export')
  await page.getByLabel(/^Name/).first().fill('S&S IT')
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.getByRole('tab', { name: /^Source data/ }).waitFor()
  const notices = page.locator('.release-page .notice')
  assert.equal(await notices.filter({ hasText: /imported/ }).count(), 0, 'no "imported" notice on the page')
  // QV-63: the import is a finished entry named after the export, with its result.
  const jobs = page.locator('.jobs-button')
  await jobs.click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  const imported = panel.locator('li.job', { hasText: 'Import Windchill export · Service Platform' })
  assert.match(await text(imported), /Done .*7 results imported from windchill-export\.csv\./)
  assert.match(await imported.getAttribute('class'), /\bjob-done\b/)
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  // A newer file that is not an export: the entry needs a look; the page keeps no error notice.
  // KB-230: the button is reached with Tab and opens the file picker with Enter.
  const newer = page.locator('.view-actions').getByRole('button', { name: 'Import newer export', exact: true })
  // Listened for before the keys: the browser reports the picker only from then on.
  const picker = page.waitForEvent('filechooser')
  await newer.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  assert.equal(await newer.evaluate((element) => { element.addEventListener('click', () => { element.dataset.clicked = 'yes' }, { once: true }); return element === document.activeElement }), true, 'a Tab stop')
  await page.keyboard.press('Enter')
  assert.equal(await newer.getAttribute('data-clicked'), 'yes', 'Enter presses the button')
  await (await picker).setFiles({ name: 'not-an-export.csv', mimeType: 'text/csv', buffer: Buffer.from('<html><body>Sign in</body></html>') })
  await page.locator('.jobs-button.jobs-failed').waitFor()
  assert.match(await text(jobs), /1 to check/, 'the top-bar button says how many need a look')
  await jobs.click()
  const failed = panel.locator('li.job-error', { hasText: 'Import Windchill export · Service Platform' })
  assert.match(await text(failed), /Needs a look .*This is a web page \(HTML\), not a CSV export\./)
  assert.equal(await notices.filter({ hasText: /web page|could not be read/ }).count(), 0, 'no error notice on the page')
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  await panel.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'More actions: Service Platform', exact: true }).click()
  assert.match(await text(page.getByRole('menu', { name: 'Service Platform' }).locator('.view-actions-note')), /7 results · imported/, 'the data shown is unchanged')
  // CON-108: ⋯ → Upload latest export… takes a newer export for this page (the same page, its name kept).
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('menu', { name: 'Service Platform' }).getByRole('menuitem', { name: 'Upload latest export…' }).click()
  await (await chooser).setFiles(fixture('windchill-export.csv'))
  await page.getByRole('dialog', { name: /^Upload to “/ }).getByRole('button', { name: 'Replace results', exact: true }).click()
  await jobs.click()
  await panel.locator('li.job-done', { hasText: 'Import Windchill export · Service Platform' }).nth(1).waitFor()
  await panel.getByRole('button', { name: 'Close', exact: true }).click()
  assert.equal(await text(page.locator('header.topbar h1')), 'Service Platform', 'the same page')
  assert.deepEqual(errors, [])
  await context.close()
})
