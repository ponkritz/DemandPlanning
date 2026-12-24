import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, rolesFile, startApp, text } from './helpers.mjs'

const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

// Custom streams (STR-01…06): the Tool Owner adds a stream "Labeling" (Azure DevOps, Like Content) without a code
// change, maps a connection named "Labeling", and its Release page appears under Release Details with the parts of
// UI-STANDARDS §10 (TC-STR-06, UAT); a viewer without “Change the stream mapping” sees ＋ Add stream… disabled with the
// reason (TC-STR-07). GitHub and Azure DevOps are mocked; nothing leaves the machine.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// Optional screenshots for the pull request (E2E_SHOTS=<folder>); the assertions never depend on them.
const shots = process.env.E2E_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png`, fullPage: false }) }

const setup = () => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  // A cloud server with its PAT (My settings → Connections), so a stream's query can be set up on it.
  localStorage.setItem('demand-planning-servers-v1', JSON.stringify([{ serverUrl: '', organization: 'example' }]))
  localStorage.setItem('demand-planning-server-pats-v1', JSON.stringify({ 'https://dev.azure.com/example': 'test-pat' }))
}
// The data repository (files by path, every write recorded) and Azure DevOps answering the Labeling query with three
// documents approved this month (two releases).
async function mock(context, files, role = 'Tool Owner') {
  const writes = []
  const now = new Date(), month = now.toISOString().slice(0, 7)
  const documents = [
    { id: 101, title: 'Label Set ABC_RELEASE v4', day: '02' },
    { id: 102, title: 'Label Set ABC_RELEASE v4', day: '03' },
    { id: 103, title: 'IFU Patient Monitor Labels', day: '04' },
  ].map(({ id, title, day }) => ({ id, rev: 1, fields: { 'System.Id': id, 'System.Title': title, 'System.WorkItemType': 'Document', 'System.State': 'Approved', 'System.AreaPath': 'Labeling\\Documents', 'System.IterationPath': 'Labeling', 'System.TeamProject': 'Labeling', 'System.ChangedDate': `${month}-${day}T10:00:00Z`, 'Custom.AuthorApprovalDate': `${month}-${day}T09:00:00Z` } }))
  await context.route('https://dev.azure.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname.endsWith('/_apis/wit/wiql')) {
      const query = JSON.parse(request.postData() ?? '{}').query ?? ''
      return json({ workItems: /\[System\.Id\] > 0\b/.test(query) ? documents.map(({ id }) => ({ id })) : [] })
    }
    if (url.pathname.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: documents.filter((entry) => ids.includes(entry.id)) }) }
    if (url.pathname.endsWith('/_apis/wit/fields')) return json({ value: [{ referenceName: 'Custom.AuthorApprovalDate', name: 'Author Approval Date' }] })
    return json({ value: [] })
  })
  await context.route('https://api.github.com/**', (route) => {
    if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(new URL(route.request().url()).pathname)) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'main' }) }) // GIT-25: the branch can be read
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      const body = JSON.parse(request.postData())
      files[path] = Buffer.from(body.content, 'base64').toString()
      writes.push({ path, message: body.message, data: JSON.parse(files[path]) })
      return json({ content: { sha: `v${writes.length}` }, commit: { html_url: `https://github.com/example/storage/commit/v${writes.length}` } })
    }
    if (path === 'access.json') return json(rolesFile(role))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  return writes
}
const releaseDetails = (page) => page.locator('.sidebar nav .nav-section', { hasText: 'RELEASE DETAILS' })

test('TC-STR-06: as Tool Owner add a stream “Labeling” (Azure DevOps, Like Content), map a connection named “Labeling” — the menu lists it under Release Details and its Release page has the §10 parts', async () => {
  const files = {}
  const { page, context, errors } = await openPage(app, { init: setup, scale: shots ? 2 : undefined })
  const writes = await mock(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  assert.equal(await releaseDetails(page).getByRole('button', { name: /Labeling/ }).count(), 0, 'no Labeling stream yet')

  // Admin → Streams → Stream mapping: ＋ Add stream… with name, source and rule (STR-17: on the Stream mapping itself).
  await navigate(page, /Streams$/)
  const mapping = page.locator('.connection-panel', { hasText: 'STEP 2' })
  const add = mapping.getByRole('button', { name: '＋ Add stream…' })
  await until(async () => !(await add.isDisabled()), 'Add stream enabled once the file is read')
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add stream' })
  await dialog.getByLabel('Name', { exact: true }).fill('Labeling')
  assert.equal(await dialog.getByLabel('Source', { exact: true }).inputValue(), 'azure')
  const rules = (await dialog.getByLabel('Release rule', { exact: true }).locator('option').allInnerTexts()).map((label) => label.trim())
  assert.deepEqual(rules, ['Like Digital Platform — release from Area/Iteration path', 'Like Interoperability — grouped by area, name from title', 'Like Content / Model Releases — each document is a release by its title', 'Like Tool Validations — one per tool'])
  await dialog.getByLabel('Release rule', { exact: true }).selectOption({ label: 'Like Content / Model Releases — each document is a release by its title' })
  // STR-47: the field shows its example only; the explanations are in the one ⓘ, the rarely used fields are folded.
  assert.match(await text(dialog), /Example: Title “Label Set ABC_RELEASE v4”/)
  assert.equal(await dialog.locator('form small:visible').count(), 1, 'no help line but the example')
  assert.equal(await dialog.getByLabel('Earlier names').isVisible(), false)
  await dialog.getByText('More options').click()
  assert.equal(await dialog.getByLabel('Earlier names').isVisible(), true)
  await dialog.getByText('More options').click()
  await dialog.getByRole('button', { name: 'About these fields' }).hover()
  const help = page.getByText('Every document is a release named by its Title').first()
  await help.waitFor()
  await page.mouse.move(1, 1)
  await help.waitFor({ state: 'hidden' })
  await shot(page, 'add-stream-dialog')
  await dialog.getByRole('button', { name: 'Add stream' }).click()
  await dialog.waitFor({ state: 'detached' })
  // The dialog closes when the save is queued; wait for the write to reach the mocked GitHub (a condition, not a time).
  const savedOf = () => writes.filter((entry) => entry.path === 'custom-streams.json').pop()
  for (const until = Date.now() + 30000; !savedOf() && Date.now() < until;) await new Promise((resolve) => setTimeout(resolve, 50))
  const saved = savedOf()
  assert.deepEqual(saved.data, { schema: 1, kind: 'custom-streams', streams: [{ name: 'Labeling', rule: 'title', fuzzy: false }] }, 'saved to the shared setup in Git')
  assert.match(saved.message, /^Add stream: Labeling \(Like Content \/ Model Releases\)( \[by [^\]]+\])?$/)
  // STR-16: the stream is a parent row with its source under it; no "Custom" mark, "Added by the Tool Owner" instead.
  const parent = mapping.locator('tr.stream-parent[data-stream="Labeling"]')
  await parent.waitFor()
  assert.match(await text(parent), /Labeling ?Added by the Tool Owner 1 source: Stream query Like Content \/ Model Releases — each document is a release by its title · Feature matching: Exact Whole board Not mapped Edit Remove/)
  assert.equal(await mapping.getByText('Custom', { exact: true }).count(), 0, 'the word Custom is not shown')

  // The menu lists Labeling under Release Details (one list A–Z, NAV-52), not set up yet (＋).
  const missing = releaseDetails(page).locator('button.nav-missing', { hasText: 'Labeling' })
  await missing.waitFor()
  assert.equal(await missing.getAttribute('title'), 'Not set up: add a connection named “Labeling”')

  // Its source row; Add query maps a connection named “Labeling”.
  const row = mapping.locator('tr.stream-source[data-stream="Labeling"]')
  assert.match(await text(row), /^Labeling Stream query .*Like Content \/ Model Releases — each document is a release by its title — Not mapped/)
  await row.getByRole('button', { name: 'Add query' }).click()
  const form = page.getByRole('dialog', { name: 'New connection' })
  assert.equal(await form.getByLabel('Name', { exact: true }).inputValue(), 'Labeling')
  await form.locator('label', { hasText: /^Server/ }).locator('select').selectOption('https://dev.azure.com/example')
  await form.locator('label', { hasText: /^Project/ }).locator('input').fill('Labeling')
  await form.locator('label.query-field textarea').fill("SELECT [System.Id], [System.Title] FROM WorkItems WHERE [System.WorkItemType] = 'Document'")
  await form.getByRole('button', { name: 'Save and refresh data' }).click()
  await form.waitFor({ state: 'detached' })
  await row.getByText('Fetched').or(row.getByText('Data saved')).first().waitFor()
  // The shared setup is saved after the fetch starts (it reads the setup and its removal markers first): wait for the write.
  for (const end = Date.now() + 30000; !writes.some((entry) => entry.path === 'azure-views.json') && Date.now() < end;) await new Promise((resolve) => setTimeout(resolve, 50))
  const views = writes.filter((entry) => entry.path === 'azure-views.json').pop()
  assert.deepEqual(views.data.views.map((view) => view.viewName), ['Labeling'], 'the connection is shared like every stream connection')
  await shot(page, 'stream-mapping')

  // Release Details → Labeling: the Release page with the §10 parts.
  const entry = releaseDetails(page).locator('button:not(.nav-missing)', { hasText: 'Labeling' })
  await entry.waitFor()
  await shot(page, 'menu')
  await entry.click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  const bar = page.locator('.release-source')
  await bar.waitFor()
  // (1) the source bar (QV-70): Show, ↻ and ⋯; the source and when fetched are the first line of ⋯.
  await bar.getByRole('button', { name: 'More actions: Labeling', exact: true }).click()
  assert.match(await text(page.getByRole('menu', { name: 'Labeling' }).locator('.view-actions-note')), /^example \/ Labeling · query · fetched /, '(1) the source bar: source · fetched in ⋯')
  await page.keyboard.press('Escape')
  assert.equal(await bar.getByRole('radiogroup', { name: 'Show' }).count(), 1, 'Show: Selected month / All months')
  const counts = page.locator('.release-counts')
  assert.match(await text(counts), /Releases in \w+ \d{4} 2/, '(2) the counts: two releases this month')
  const tabs = page.getByRole('tablist').filter({ has: page.getByRole('tab', { name: /^Releases/ }) })
  assert.deepEqual((await tabs.getByRole('tab').allInnerTexts()).map((label) => label.replace(/\s+/g, ' ').trim()), ['Releases', 'Source data (3)'], '(3) the tabs')
  const table = page.locator('.release-register')
  await table.waitFor()
  const headers = (await table.locator('thead th').allTextContents()).map((label) => label.replace(/[▲▼↕ⓘ]/g, '').trim()).filter(Boolean)
  assert.deepEqual(headers, ['Select', 'Release name', 'Approved', 'Documents', 'Time Writing Feature', 'Planned (h)', 'Booked (h)', 'QMS-0025 match'], '(4) the common columns in order, Select for bulk Create Features')
  assert.match(await text(table.locator('tbody')), /IFU Patient Monitor Labels \w+ \d+, \d{4} 1 .*Create Feature.*Label Set ABC_RELEASE v4 \w+ \d+, \d{4} 2 .*Create Feature/s, 'each document a release by its Title, with Create Feature')
  await shot(page, 'release-page')

  // STR-21…STR-23 (TC-STR-22): ⋯ → Duplicate stream… on Labeling — the name "Labeling (copy)", what is copied and the
  // warning; the copy is saved with every setting, gets a copy of the connection and its own Release page.
  await navigate(page, /Streams$/)
  const labeling = mapping.locator('tr.stream-parent[data-stream="Labeling"]')
  await labeling.getByRole('button', { name: 'More actions: Labeling' }).click()
  await page.getByRole('menuitem', { name: 'Duplicate stream…' }).click()
  const duplicate = page.getByRole('dialog', { name: 'Duplicate stream Labeling' })
  assert.equal(await duplicate.getByLabel('Name of the new stream').inputValue(), 'Labeling (copy)')
  assert.match(await text(duplicate), /Release rule: Like Content \/ Model Releases — each document is a release by its title\. .*Source: a new connection “Labeling \(copy\)” with the same server, project and query as “Labeling”/)
  assert.equal(await text(duplicate.locator('.notice', { hasText: 'count these releases twice' })), 'Both streams read the same data, so Pulse Check, the Monthly pack and the PI deck count these releases twice until you change the new stream\'s sources.')
  await duplicate.getByRole('button', { name: 'Duplicate stream' }).click()
  await duplicate.waitFor({ state: 'detached' })
  await until(() => savedOf()?.data.streams.length === 2, 'the copy saved to Git')
  assert.deepEqual(savedOf().data.streams[1], { name: 'Labeling (copy)', rule: 'title', fuzzy: false, copyOf: 'Labeling' })
  assert.match(savedOf().message, /^Duplicate stream: Labeling → Labeling \(copy\)/)
  await until(() => writes.some((entry) => entry.path === 'azure-views.json' && entry.data.views.some((view) => view.viewName === 'Labeling (copy)')), 'the copied connection shared')
  assert.match(await text(mapping.locator('tr.stream-parent[data-stream="Labeling (copy)"]')), /Labeling \(copy\) ?Added by the Tool Owner ?Duplicate of Labeling/)
  const copyEntry = releaseDetails(page).locator('button:not(.nav-missing)', { hasText: 'Labeling (copy)' })
  await copyEntry.waitFor()
  await copyEntry.click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.locator('.release-register').waitFor()
  assert.match(await text(page.locator('.release-counts')), /Releases in \w+ \d{4} 2/, 'the copy counts the same releases')
  await shot(page, 'copy-release-page')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-STR-07: a viewer without “Change the stream mapping” sees the added streams read only — ＋ Add stream…, Edit and Remove disabled with the reason; the stream is still in the menu', async () => {
  const files = { 'custom-streams.json': JSON.stringify({ schema: 1, kind: 'custom-streams', streams: [{ name: 'Labeling', rule: 'title', fuzzy: false }, { name: 'Tree', rule: 'cp', fuzzy: false }] }) }
  const { page, context, errors } = await openPage(app, { init: setup })
  const writes = await mock(context, files, 'Team Member')
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await releaseDetails(page).locator('button', { hasText: 'Labeling' }).waitFor()
  await navigate(page, /Streams$/)
  const panel = page.locator('.connection-panel', { hasText: 'STEP 2' })
  const add = panel.getByRole('button', { name: '＋ Add stream…' })
  const parent = panel.locator('tr.stream-parent[data-stream="Labeling"]')
  await parent.waitFor()
  assert.equal(await add.isDisabled(), true)
  const reason = 'Your role does not allow “Change the stream mapping and its query logic: servers, projects and queries of the streams, their data sets, release naming (Tool Owner)”. An Admin can change this in Admin → People & access → Role rights.'
  assert.equal(await text(panel.locator('.write-blocked', { hasText: 'Add stream' })), `＋ Add stream…, Edit and Remove of an added stream: ${reason}`, 'the reason, visible under the button')
  assert.equal(await add.getAttribute('title'), reason)
  assert.equal(await parent.getByRole('button', { name: 'Edit' }).isDisabled(), true)
  assert.equal(await parent.getByRole('button', { name: 'Remove' }).isDisabled(), true)
  assert.match(await text(panel), /Not used — custom-streams\.json in Git: Tree: “Tree”: Clinical Platform’s release-folder tree rule cannot be used by a custom stream; choose another rule\./, 'a refused stream is named with why')
  await shot(page, 'viewer-disabled')
  assert.equal(writes.length, 0, 'nothing written')
  assert.deepEqual(errors, [])
  await context.close()
})

// STR-16…STR-19 (TC-STR-18, UAT; TC-STR-19): the Stream mapping as a hierarchy — every stream a row with its sources
// and their roles under it, ▾ / ▸ folds them; ＋ Add stream… on the Stream mapping; the Epics of Add / Edit stream picked
// from the known Epics (here the shared Epic setup in Git), with Other Epic IDs typed; a chosen Epic that is not known
// survives an edit; ECP shown as IEN (Capabilities) in the menu and the mapping.
test('TC-STR-18: the Stream mapping lists every stream with its sources and roles; ＋ Add stream… with the Epic picker; IEN (Capabilities) in the menu', async () => {
  const files = { 'epic-setup.json': JSON.stringify({ schema: 1, kind: 'epic-setup', lists: [], epics: [{ epicId: 4101, epicTitle: 'Labeling releases', fields: [] }, { epicId: 4102, epicTitle: 'Clinical content', fields: [] }] }) }
  const { page, context, errors } = await openPage(app, { init: setup, scale: shots ? 2 : undefined })
  const writes = await mock(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  // D: ECP is shown as IEN (Capabilities) in Release Details (not imported yet: ＋).
  await releaseDetails(page).locator('button.nav-missing', { hasText: 'IEN (Capabilities)' }).waitFor()
  assert.equal(await releaseDetails(page).locator('button', { hasText: /^\S*\s*ECP$/ }).count(), 0, 'no entry named ECP')
  await shot(page, 'menu-ien-capabilities')

  await navigate(page, /Streams$/)
  const mapping = page.locator('.connection-panel', { hasText: 'STEP 2' })
  await mapping.locator('tr.stream-parent').first().waitFor()
  const parents = (await mapping.locator('tr.stream-parent td:first-child strong').allInnerTexts()).map((name) => name.trim())
  assert.deepEqual(parents, ['Time Writing', 'Digital Platform', 'Clinical Platform', 'Interoperability', 'Content / Model Releases', 'Tool Validations', 'Service Platform', 'IEN (Capabilities)'])
  const roles = async (key) => (await mapping.locator(`tr.stream-source[data-stream="${key}"] .stream-role`).allInnerTexts()).map((role) => role.trim())
  assert.deepEqual(await roles('DP'), ['Stream query'], 'DP: its Release query only (the retired Pedestal and DHFI are gone, STR-24)')
  assert.deepEqual(await roles('CP'), ['Release tree', 'Names'], 'CP: release tree and names')
  assert.deepEqual(await roles('Content'), ['Stream query', 'Model releases (Windchill)'], 'Content / Model Releases: two sources')
  assert.deepEqual(await roles('Tool Validations'), ['Tool List', 'Validation Documents'])
  assert.deepEqual(await roles('ECP'), ['Windchill export', 'Pulse Check source'], 'IEN: its export and its Pulse Check source (STR-32)')
  assert.match(await text(mapping.locator('tr.stream-parent[data-stream="DP"]')), /Digital Platform ?1 source: Stream query /)
  assert.equal(await mapping.getByText(/Pedestal|DHFI/).count(), 0, 'no Pedestal or DHFI row')
  // ▾ / ▸ folds a stream's sources.
  const toggle = mapping.getByRole('button', { name: 'Fold the sources of Digital Platform' })
  await toggle.click()
  assert.equal(await mapping.locator('tr.stream-source[data-stream="DP"]').count(), 0, 'folded')
  await mapping.getByRole('button', { name: 'Show the sources of Digital Platform' }).click()
  await mapping.locator('tr.stream-source[data-stream="DP"]').first().waitFor()
  await mapping.locator('tr.stream-parent[data-stream="DP"]').scrollIntoViewIfNeeded()
  await shot(page, 'stream-hierarchy')

  // ＋ Add stream… with the Epic picker: the Epics of the Epic setup, A–Z by title; another typed.
  const add = mapping.getByRole('button', { name: '＋ Add stream…' })
  await until(async () => !(await add.isDisabled()), 'Add stream enabled')
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add stream' })
  await dialog.getByLabel('Name', { exact: true }).fill('Labeling')
  const picker = dialog.getByRole('button', { name: /^Epics to match Features in: / })
  assert.equal(await picker.getAttribute('aria-label'), 'Epics to match Features in: Whole board')
  await picker.click()
  const list = dialog.getByRole('listbox', { name: 'Epics to match Features in' })
  assert.deepEqual((await list.locator('label.multi-option').allInnerTexts()).map((label) => label.trim()), ['#4102 Clinical content', '#4101 Labeling releases'])
  await list.getByText('#4101 Labeling releases').click()
  await shot(page, 'add-stream-epic-picker')
  await page.keyboard.press('Escape')
  await dialog.getByText('More options').click()
  await dialog.getByLabel('Other Epic IDs').fill('#5555')
  await dialog.getByRole('button', { name: 'Add stream' }).click()
  await dialog.waitFor({ state: 'detached' })
  const savedOf = () => writes.filter((entry) => entry.path === 'custom-streams.json').pop()
  await until(() => Boolean(savedOf()), 'the stream saved to Git')
  assert.deepEqual(savedOf().data.streams, [{ name: 'Labeling', rule: 'title', fuzzy: false, epics: [4101, 5555] }])

  // Edit: the typed Epic is offered as not on the board now; unticking the known one keeps it.
  const parent = mapping.locator('tr.stream-parent[data-stream="Labeling"]')
  await parent.getByRole('button', { name: 'Edit' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit stream “Labeling”' })
  await edit.getByRole('button', { name: 'Epics to match Features in: 2 selected' }).click()
  await edit.getByRole('listbox', { name: 'Epics to match Features in' }).getByText('#4101 Labeling releases').click()
  await page.keyboard.press('Escape')
  assert.equal(await edit.getByRole('button', { name: /^Epics to match Features in: / }).getAttribute('aria-label'), 'Epics to match Features in: #5555 (not on the board now)')
  const before = writes.length
  await edit.getByRole('button', { name: 'Save to Git' }).click()
  await edit.waitFor({ state: 'detached' })
  await until(() => writes.length > before && savedOf().data.streams[0].epics?.length === 1, 'the change saved')
  assert.deepEqual(savedOf().data.streams[0].epics, [5555])
  assert.deepEqual(errors, [])
  await context.close()
})

// STR-21…STR-23 (TC-STR-22): Duplicate stream… on a built-in stream — Digital Platform's rule and Epics; Clinical
// Platform cannot be duplicated (its tree rule), with the reason; nothing is saved on Cancel.
test('TC-STR-22: Duplicate stream… on Digital Platform shows what is copied and the double-count warning; Clinical Platform says why it cannot be duplicated', async () => {
  const { page, context, errors } = await openPage(app, { init: setup, scale: shots ? 2 : undefined })
  const writes = await mock(context, {})
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, /Streams$/)
  const mapping = page.locator('.connection-panel', { hasText: 'STEP 2' })
  await until(async () => !(await mapping.getByRole('button', { name: '＋ Add stream…' }).isDisabled()), 'the streams file read')
  await mapping.getByRole('button', { name: 'More actions: Clinical Platform' }).click()
  const cp = page.getByRole('menuitem', { name: 'Duplicate stream…' })
  assert.equal(await cp.isDisabled(), true)
  assert.match(await cp.getAttribute('title'), /Clinical Platform reads its releases with a rule of its own/)
  await page.keyboard.press('Escape')
  await mapping.getByRole('button', { name: 'More actions: Digital Platform' }).click()
  await page.getByRole('menuitem', { name: 'Duplicate stream…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Duplicate stream Digital Platform' })
  assert.equal(await dialog.getByLabel('Name of the new stream').inputValue(), 'Digital Platform (copy)')
  assert.match(await text(dialog), /Release rule: as Digital Platform — the Release query counted by its milestone dates \(DDT Date: Completed; a milestone Done: Supported\), with its milestone names and Release page layout\. Feature matching: Fuzzy \(percentage\)\. Epics to match Features in: Whole board\. Source: Digital Platform has no connection yet: use Add query on the new stream's row\./)
  await dialog.locator('.notice', { hasText: 'count these releases twice' }).waitFor()
  await shot(page, 'duplicate-stream-dialog')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.equal(writes.filter((entry) => entry.path === 'custom-streams.json').length, 0, 'nothing saved')
  assert.deepEqual(errors, [])
  await context.close()
})
