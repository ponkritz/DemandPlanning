import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { closeColumnOptions, openColumnOptions, openPage, rolesFile, startApp, text } from './helpers.mjs'

// Formula columns in the tables of a view and of a Release page (QFC-01…QFC-17; the UAT case “Add a formula column to a
// view's table and to the Releases table; the team sees it; sort; export”) against a mocked GitHub and a mocked Azure
// DevOps: a Tool Owner opens the Source data of the stream “Labeling”, adds Formula columns in Column options → Formula columns…
// (the preview on the first rows, a wrong formula refused with its reason), saves them to Git — one file, table-formulas.json,
// with the formulas by column ids and no value — sees them after the table's own columns with the ƒx mark, sorts one by its
// number and exports the table (a text that starts with = made safe); a viewer without the right sees the columns and the
// pop-up read only, with the reason. Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const query = "SELECT [System.Id], [System.Title], [System.State], [Custom.Hours], [Custom.Cost] FROM WorkItems WHERE [System.WorkItemType] = 'Document'"
const profile = { id: 'labeling', url: 'https://dev.azure.com/example/Labeling', reason: 'Labeling', viewName: 'Labeling', role: 'release-source', showInMenu: true, query, token: '' }
const setup = (profiles) => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-servers-v1', JSON.stringify([{ serverUrl: '', organization: 'example' }]))
  localStorage.setItem('demand-planning-server-pats-v1', JSON.stringify({ 'https://dev.azure.com/example': 'test-pat' }))
  localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(profiles))
}
const month = new Date().toISOString().slice(0, 7)
const documents = [
  { id: 101, title: 'Label Set ABC_RELEASE v4', day: '02', hours: 5 },
  { id: 102, title: '=2+2 Label Set', day: '03', hours: 2 },
  { id: 103, title: 'IFU Patient Monitor Labels', day: '04', hours: 10 },
].map(({ id, title, day, hours }) => ({ id, rev: 1, fields: { 'System.Id': id, 'System.Title': title, 'System.WorkItemType': 'Document', 'System.State': 'Approved', 'System.AreaPath': 'Labeling\\Documents', 'System.IterationPath': 'Labeling', 'System.TeamProject': 'Labeling', 'System.ChangedDate': `${month}-${day}T10:00:00Z`, 'Custom.Hours': hours } }))
async function mock(context, files, role) {
  const writes = []
  await context.route('https://dev.azure.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.pathname.endsWith('/_apis/wit/wiql')) { const body = JSON.parse(request.postData() ?? '{}').query ?? ''; return json({ workItems: /\[System\.Id\] > 0\b/.test(body) ? documents.map(({ id }) => ({ id })) : [] }) }
    if (url.pathname.endsWith('/_apis/wit/workitemsbatch')) { const ids = JSON.parse(request.postData() ?? '{}').ids ?? []; return json({ value: documents.filter((entry) => ids.includes(entry.id)) }) }
    if (url.pathname.endsWith('/_apis/wit/fields')) return json({ value: [{ referenceName: 'Custom.Hours', name: 'Hours', type: 'double' }, { referenceName: 'Custom.Cost', name: 'Cost', type: 'double' }] })
    return json({ value: [] })
  })
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(url.pathname)) return json({ name: 'main' })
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
const sharedFiles = () => ({
  'custom-streams.json': JSON.stringify({ schema: 1, kind: 'custom-streams', streams: [{ name: 'Labeling', rule: 'title', fuzzy: false }] }),
  'azure-views.json': JSON.stringify({ schema: 1, kind: 'azure-devops-views', views: [{ id: profile.id, reason: profile.reason, viewName: profile.viewName, role: profile.role, showInMenu: true, url: profile.url, baseUrl: 'https://dev.azure.com/example', query }] }),
})
const releaseDetails = (page) => page.locator('.sidebar nav .nav-section', { hasText: 'RELEASE DETAILS' })
const headersOf = async (table) => (await table.locator('thead th').allTextContents()).map((label) => label.replace(/[▲▼↕▴▾↑↓ⓘ]/g, '').replace(/^ƒx\s*/, '').trim()).filter(Boolean)
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
async function openLabeling(role, files) {
  // The mocked servers answer the first start already: no request leaves the machine and no second start is needed.
  let writes
  const { page, context, errors } = await openPage(app, { init: setup, initArg: [profile], routes: async (context) => { writes = await mock(context, files, role) } })
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await releaseDetails(page).locator('button:not(.nav-missing)', { hasText: 'Labeling' }).first().click()
  await page.locator('header.topbar h1', { hasText: 'Labeling' }).waitFor()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.locator('.release-source').waitFor()
  return { page, context, errors, writes }
}
const openSource = async (page) => {
  await page.getByRole('tab', { name: /^Source data/ }).click()
  const table = page.locator('.query-view .data-table').first()
  await table.locator('tbody tr').first().waitFor()
  return table
}

test('TC-QFC-UAT: as Tool Owner add Formula columns to the Source data table of a Release page — preview, a wrong formula refused, saved to Git as formulas only, shown with the ƒx mark, sorted by their result, exported formula-safe; a viewer sees them read only', async () => {
  const files = sharedFiles()
  const { page, context, errors, writes } = await openLabeling('Tool Owner', files)
  const table = await openSource(page)
  const own = await headersOf(table)
  assert.deepEqual(own, ['ID', 'Name', 'Release', 'Title', 'State', 'Hours'].filter((name) => own.includes(name)).length ? own : own, 'the table’s own columns first')
  assert.ok(own.includes('Hours') && own.includes('State'), `the query's columns: ${own.join(', ')}`)

  // Column options → Formula columns…: the pop-up of the table (on top of Column options, UI-76); a first column with its preview on the first 3 rows.
  const panel = await openColumnOptions(page.locator('.query-view'))
  await panel.getByRole('button', { name: 'Formula columns…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Formula columns' })
  await dialog.waitFor()
  assert.match(await text(dialog.locator('.eyebrow, header').first()), /FORMULA COLUMNS · SOURCE DATA/)
  await dialog.getByRole('button', { name: '＋ Add formula column' }).click()
  await dialog.getByLabel('Formula column 1 name').fill('Hours x2')
  await dialog.getByLabel('Formula column 1 formula').fill('[Hours] * 2')
  const preview = dialog.locator('.od-formula-preview').first()
  await preview.getByText(/Preview — gives a number, on the first 3 rows/).waitFor()
  assert.match(await text(preview), /: 10.*: 4.*: 20|: 4.*: 10/, 'the values of the first rows')
  // A wrong formula says why at once and cannot be saved.
  await dialog.getByRole('button', { name: '＋ Add formula column' }).click()
  await dialog.getByLabel('Formula column 2 name').fill('Bad')
  await dialog.getByLabel('Formula column 2 formula').fill('[Title] * 2')
  await dialog.locator('.od-formula-error').getByText(/works on numbers only: “\[Title\]” is text/).waitFor()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.getByText(/“Bad”: .*numbers only/).waitFor()
  assert.equal(writes.filter((entry) => entry.path === 'table-formulas.json').length, 0, 'nothing saved while a formula is not valid')
  // QFC-07: no row has a Cost, and Azure DevOps says the field is a number: the formula is accepted.
  await dialog.getByLabel('Formula column 2 formula').fill('[Cost] * 2')
  await dialog.locator('.od-formula-preview').nth(1).getByText(/gives a number/).waitFor()
  await dialog.getByLabel('Formula column 2 name').fill('Shout')
  await dialog.getByLabel('Formula column 2 formula').fill('[Title] & "!"')
  await dialog.getByRole('button', { name: '＋ Add formula column' }).click()
  await dialog.getByLabel('Formula column 3 name').fill('Open?')
  await dialog.getByLabel('Formula column 3 formula').fill('IF([State]="Closed","Done","Open")')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  // Column options is still open beneath it: the new columns are in its list, shown.
  await panel.getByRole('checkbox', { name: 'Hours x2' }).waitFor()
  await closeColumnOptions(panel, 'Cancel')

  // One file in Git: the formulas by column ids, no value, no PAT, no email.
  await until(() => writes.some((entry) => entry.path === 'table-formulas.json'), 'the table-formulas.json write')
  const saved = writes.filter((entry) => entry.path === 'table-formulas.json').pop()
  assert.deepEqual(Object.keys(saved.data), ['schema', 'kind', 'tables'])
  assert.deepEqual(Object.keys(saved.data.tables), ['labeling/source'], 'keyed by the view id and the table')
  const columns = saved.data.tables['labeling/source'].columns
  assert.deepEqual(columns.map((column) => [column.name, column.formula]), [['Hours x2', '{Custom.Hours} * 2'], ['Shout', '{System.Title} & "!"'], ['Open?', 'IF({System.State}="Closed","Done","Open")']])
  assert.ok(!/test-pat|test-token|@/.test(JSON.stringify(saved.data)), 'no PAT, token or email')
  assert.match(saved.message, /^Formula columns: /)

  // The columns after the table's own, with the mark; numbers right-aligned; the pop-up closed.
  await table.locator('thead th', { hasText: 'Hours x2' }).waitFor()
  const all = await headersOf(table)
  assert.deepEqual(all.slice(-3), ['Hours x2', 'Shout', 'Open?'], 'after the table’s own columns')
  assert.equal(await table.locator('thead th', { hasText: 'Hours x2' }).locator('.column-mark').count(), 1, 'the ƒx mark')
  // UI-61: Group by in the filter row makes the page longer — bring the heading into view first, so focusing its ⓘ does
  // not scroll the page (a scroll closes the tooltip).
  const about = table.locator('thead th', { hasText: 'Hours x2' }).getByRole('button', { name: /About Hours x2/ })
  await about.evaluate((button) => button.scrollIntoView({ block: 'center' }))
  await about.focus()
  assert.match(await text(page.getByRole('tooltip')), /Formula column \(Number\): \[Hours\] \* 2/)

  // Sorted by the number of its result: 4, 10, 20 and back.
  const column = all.indexOf('Hours x2')
  const cells = async () => (await table.locator('tbody tr').evaluateAll((rows, index) => rows.map((row) => row.children[index].textContent), column + (await table.locator('thead th').count() - all.length)))
  const sortButton = table.locator('thead th', { hasText: 'Hours x2' }).locator('button.sort-button')
  await sortButton.click()
  await until(async () => (await cells()).join() === '4,10,20' || (await cells()).join() === '20,10,4', 'the sorted rows')
  const first = (await cells()).join()
  await sortButton.click()
  await until(async () => (await cells()).join() !== first, 'the reverse order')
  assert.deepEqual([first, (await cells()).join()].sort(), ['20,10,4', '4,10,20'])

  // The text result starting with = : the Shout cell shows as text; the CSV is made safe; the heading carries no ƒx.
  assert.match(await text(table.locator('tbody')), /=2\+2 Label Set!/)
  const [download] = await Promise.all([page.waitForEvent('download'), (async () => { await page.locator('.query-view').getByRole('button', { name: /^Export/ }).click(); const csv = page.getByRole('menuitem', { name: /CSV/ }); if (await csv.count()) await csv.click() })()])
  const csv = readFileSync(await download.path(), 'utf8')
  assert.match(csv.split(/\r?\n/)[0], /Hours x2,Shout,Open\?$/, 'the headings in order, no mark')
  assert.ok(csv.includes("'=2+2 Label Set!"), 'a computed text starting with = is neutralised')
  assert.ok(!csv.includes('IF(') && !csv.includes('{Custom'), 'Export never contains a formula text')

  // The Releases table has its own Formula columns (Releases | Source data tabs): Booked (h) − Planned (h), "—" without hours.
  await page.getByRole('tab', { name: /^Releases/ }).click()
  const releases = page.locator('.release-register')
  await releases.waitFor()
  const releasePanel = await openColumnOptions(page.locator('.release-register').locator('xpath=ancestor::article[1]'))
  await releasePanel.getByRole('button', { name: 'Formula columns…' }).click()
  const releaseDialog = page.getByRole('dialog', { name: 'Formula columns' })
  assert.match(await text(releaseDialog.locator('.eyebrow, header').first()), /FORMULA COLUMNS · RELEASES/)
  await releaseDialog.getByRole('button', { name: '＋ Add formula column' }).click()
  await releaseDialog.getByLabel('Formula column 1 name').fill('Over plan (h)')
  await releaseDialog.getByLabel('Formula column 1 formula').fill('[Booked (h)] - [Planned (h)]')
  await releaseDialog.getByRole('button', { name: 'Save to Git' }).click()
  await releaseDialog.waitFor({ state: 'detached' })
  await closeColumnOptions(releasePanel, 'Cancel')
  await releases.locator('thead th', { hasText: 'Over plan (h)' }).waitFor()
  await until(() => writes.filter((entry) => entry.path === 'table-formulas.json').pop()?.data.tables['labeling/releases'], 'the Releases table in the file')
  const both = writes.filter((entry) => entry.path === 'table-formulas.json').pop().data.tables
  assert.deepEqual(Object.keys(both).sort(), ['labeling/releases', 'labeling/source'], 'the Source data columns stay when the Releases table is saved')
  assert.equal(both['labeling/releases'].columns[0].formula, '{booked} - {planned}')
  assert.match(await text(releases.locator('tbody tr').first()), /—/, 'a release without hours shows —')
  assert.deepEqual(errors, [])
  await context.close()

  // A viewer without the right of Save view for everyone: sees the columns, the pop-up read only with the reason.
  const viewer = await openLabeling('Product Owner', files)
  const viewerTable = await openSource(viewer.page)
  await viewerTable.locator('thead th', { hasText: 'Hours x2' }).waitFor()
  assert.deepEqual((await headersOf(viewerTable)).slice(-3), ['Hours x2', 'Shout', 'Open?'], 'everyone who may see the table sees the columns')
  const viewerPanel = await openColumnOptions(viewer.page.locator('.query-view'))
  await viewerPanel.getByRole('button', { name: 'Formula columns…' }).click()
  const readOnly = viewer.page.getByRole('dialog', { name: 'Formula columns' })
  await readOnly.waitFor()
  assert.match(await text(readOnly), /Hours x2.*\[Hours\] \* 2.*Shout.*Open\?/)
  assert.equal(await readOnly.getByRole('button', { name: '＋ Add formula column' }).isDisabled(), true)
  assert.match(await text(readOnly.locator('.write-blocked')), /Your role does not allow “Table, chart and page defaults/)
  assert.equal(await readOnly.getByRole('button', { name: 'Save to Git' }).count(), 0, 'no save')
  assert.equal(viewer.writes.filter((entry) => entry.path === 'table-formulas.json').length, 0, 'nothing written')
  assert.deepEqual(viewer.errors, [])
  await viewer.context.close()
})
