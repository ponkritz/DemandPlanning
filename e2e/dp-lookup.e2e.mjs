import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { closeColumnOptions, navigate, openColumnOptions, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// Release Details → Digital Platform without a QE (DPF-06, EPS-12; TC-DPF-19, UAT) and look-ups in an On-Demand page
// (QFC-19; TC-QFC-17), against a mocked GitHub: the table has no QE or Possible QE column and Setup per Epic asks for
// none, also with a Feature setup saved by an older version; Create Features asks who all the Features are assigned to,
// changeable per row; a Formula column can still read a mapping page. Synthetic data only; every step waits for what it
// needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const owner = 'owner@example.com'
const epicId = 15000
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [owner]: ['Tool Owner'] }; return serializeAccess(value) }
// A mapping page: made-up platforms and people.
const resourceMapping = () => JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'resource-mapping', name: 'Resource Mapping', description: 'Which QE covers which platform', keyPrefix: 'RM', insights: [],
  columns: [{ id: 'c1', name: 'Platform', type: 'text', options: [], required: true }, { id: 'c2', name: 'QE', type: 'text', options: [], required: false }, { id: 'c3', name: 'Possible QE', type: 'text', options: [], required: false }],
  rows: [
    { id: 'r1', key: 'RM-261120-A1B2', seq: 1, addedBy: owner, addedAt: '2026-11-20T08:00:00.000Z', cells: { c1: 'Dose Planning', c2: 'asha.example@example.com', c3: 'Cara Example, Dev Example' } },
    { id: 'r2', key: 'RM-261120-C3D4', seq: 2, addedBy: owner, addedAt: '2026-11-20T08:05:00.000Z', cells: { c1: 'Treatment Planning System', c2: 'Ben Example' } },
  ] })
const layout = () => JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { 'resource-mapping': { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [] } } })
const featureSetup = () => `${JSON.stringify({ schema: 1, kind: 'feature-setup', epics: [{ epicId, epicTitle: 'Example DP releases', featureDoD: 'Done when reviewed.', stories: [], qePage: { pageId: 'resource-mapping', matchColumn: 'c1', qeColumn: 'c2', possibleColumn: 'c3' } }] }, null, 2)}\n`
// An on-prem DP view whose fetched data is in Git (the web app shows it): three made-up DP releases.
const base = 'https://tfs.example.invalid/Coll'
const dpView = { id: 'dp-view', reason: 'DP', viewName: 'DP', role: 'release-source', showInMenu: true, url: `${base}/DP`, baseUrl: base, token: 'e2e-token-0123456789', query: "SELECT [System.Id], [Custom.PsName] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'" }
const release = (id, name, version) => ({ key: `coll/dp/${id}`, id, organization: 'Coll', project: 'DP', title: `${name} ${version}`, workItemType: 'Release', state: 'Approved', assignedTo: '', areaPath: 'DP', iterationPath: 'DP', tags: '', url: '', syncedAt: '2026-11-24T08:00:00.000Z',
  fields: { 'Custom.PsName': name, 'Custom.Release': version, 'Custom.SourceProgram': 'DP', 'Custom.DDTDate': '2026-11-10T00:00:00Z' } })
const snapshot = () => JSON.stringify({ schema: 1, kind: 'azure-view-snapshot', connection: dpView, source: { connectionId: dpView.id, name: 'DP', role: 'release-source', organization: 'Coll', project: 'DP', query: dpView.query, fetchedAt: '2026-11-24T08:00:00.000Z',
  items: [release(700001, 'Dose Planning', '5.0.0.0'), release(700002, 'Planning System', '2.1.0.0'), release(700003, 'Unmapped Tool', '1.0.0.0')] } })
const repository = () => fakeGitHub({ files: { 'access.json': policy(), 'menu-layout.json': layout(), 'on-demand/resource-mapping.json': resourceMapping(), 'feature-setup.json': featureSetup(), 'azure-data/dp-view.json': snapshot() } })

test('TC-DPF-19: the Digital Platform table has no QE or Possible QE column and Setup per Epic no QE page; Create Features assigns all the Features to one person, changeable per row', async () => {
  const gh = repository()
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, init: ({ who, view }) => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', who)
    localStorage.setItem('demand-planning-bulk-epics-v1', JSON.stringify({ DP: 15000 }))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([view]))
  }, initArg: { who: owner, view: dpView } })
  // The raw read of a file (the on-prem view data, like GitHub's raw media type) is answered here; the rest by the fake.
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), file = /\/contents\/(.+)$/.exec(new URL(request.url()).pathname)?.[1]
    if (request.method() === 'GET' && /raw/.test(request.headers().accept ?? '') && file) { const body = gh.read(decodeURIComponent(file)); return body == null ? route.fulfill({ status: 404, body: '{}' }) : route.fulfill({ status: 200, contentType: 'text/plain', body }) }
    return gh.route(route)
  })
  await context.route(/dev\.azure\.com|tfs\.example\.invalid/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await page.reload()
  await page.locator('.sidebar nav').waitFor()

  // (1) Setup per Epic → the DP bulk Epic: no QE page.
  await page.locator('.sidebar nav button', { hasText: 'Resource Mapping' }).first().waitFor()
  await navigate(page, 'Feature setup')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Setup per Epic' }).click()
  await page.locator('.efe-epics button', { hasText: `#${epicId}` }).click()
  const main = page.locator('.efe-main')
  await main.getByRole('heading', { name: 'User Stories' }).waitFor()
  assert.doesNotMatch(await text(main), /\bQE\b/, 'an older setup’s QE page is not shown')

  // (2) Release Details → DP: no QE columns; Create Features asks for the person.
  await page.locator('.sidebar nav button').filter({ hasText: /(^|[^A-Za-z])Digital Platform$/ }).first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  const releases = page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).first()
  await releases.locator('tbody tr', { hasText: 'Dose Planning' }).first().waitFor()
  const headers = (await releases.locator('thead th').allTextContents()).map((header) => header.replace(/[▴▾▲▼↑↓]/g, '').trim())
  assert.ok(headers.includes('Release name') && !headers.some((header) => /\bQEs?\b/.test(header)), `no QE column: ${headers.join(' | ')}`)
  await releases.getByRole('button', { name: 'Select all shown', exact: true }).click()
  await releases.getByRole('button', { name: /^Create Features \(\d+\)$/ }).click()
  const dialog = page.getByRole('dialog').filter({ hasText: /Create Features for \d+ Digital Platform release/ })
  await dialog.waitFor()
  const row = (name) => dialog.locator('tbody tr', { hasText: name }).first()
  const pick = (name) => row(name).getByRole('combobox', { name: /^Assigned to for / })
  assert.doesNotMatch(await text(dialog), /\bQE\b/)
  assert.equal(await pick('Dose Planning').inputValue(), '', 'nobody is assigned until chosen')
  await dialog.getByRole('combobox', { name: 'Assign all the Features to' }).fill('Asha.Example@example.com')
  for (const name of ['Dose Planning', 'Planning System', 'Unmapped Tool']) assert.equal(await pick(name).inputValue(), 'asha.example@example.com', `${name}: the person for all`)
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized/.test(entry)), [])
  await context.close()
})

test('TC-QFC-17: a Formula column with XLOOKUP and VLOOKUP on the Digital Platform table reads the QE and Possible QE of the Resource Mapping page', async () => {
  const gh = repository()
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, init: ({ who, view }) => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', who)
    localStorage.setItem('demand-planning-bulk-epics-v1', JSON.stringify({ DP: 15000 }))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify([view]))
  }, initArg: { who: owner, view: dpView } })
  // The raw read of a file (the on-prem view data, like GitHub's raw media type) is answered here; the rest by the fake.
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), file = /\/contents\/(.+)$/.exec(new URL(request.url()).pathname)?.[1]
    if (request.method() === 'GET' && /raw/.test(request.headers().accept ?? '') && file) { const body = gh.read(decodeURIComponent(file)); return body == null ? route.fulfill({ status: 404, body: '{}' }) : route.fulfill({ status: 200, contentType: 'text/plain', body }) }
    return gh.route(route)
  })
  await context.route(/dev\.azure\.com|tfs\.example\.invalid/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await page.reload()
  await page.locator('.sidebar nav').waitFor()

  await page.locator('.sidebar nav button').filter({ hasText: /(^|[^A-Za-z])Digital Platform$/ }).first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.getByLabel('Period', { exact: true }).selectOption('all')
  const releases = page.locator('.panel', { has: page.locator('h2', { hasText: /^Releases/ }) }).first()
  await releases.locator('tbody tr', { hasText: 'Dose Planning' }).first().waitFor()
  const panel = await openColumnOptions(releases)
  await panel.getByRole('button', { name: 'Formula columns…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Formula columns' })
  await dialog.getByRole('button', { name: '＋ Add formula column' }).click()
  const insert = await dialog.locator('.od-formula-columns button').allTextContents()
  const product = insert.find((name) => /ps ?name/i.test(name))
  assert.ok(product, `the product is a column to insert: ${insert.join(' ')}`)
  const formula = dialog.getByLabel('Formula column 1 formula')
  await dialog.getByLabel('Formula column 1 name').fill('Mapped possible QE')
  await formula.fill(`XLOOKUP(${product}, "Resource Mappin", "Platform", "Possible QE", "none")`)
  await dialog.locator('.od-formula-error').getByText(/“Resource Mappin” is not an On-Demand page\. The pages are “Resource Mapping”/).waitFor()
  await formula.fill(`XLOOKUP(${product}, "Resource Mapping", "Platform", "Possible QE", "none")`)
  await dialog.locator('.od-formula-preview').getByText('Cara Example, Dev Example').waitFor()
  await dialog.getByRole('button', { name: '＋ Add formula column' }).click()
  await dialog.getByLabel('Formula column 2 name').fill('Mapped QE')
  await dialog.getByLabel('Formula column 2 formula').fill(`VLOOKUP(${product}, "Resource Mapping", 2, FALSE)`)
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await closeColumnOptions(panel, 'Cancel')
  await releases.locator('thead th', { hasText: 'Mapped possible QE' }).waitFor()
  const row = async (name) => text(releases.locator('tbody tr', { hasText: name }).first())
  assert.match(await row('Dose Planning'), /Cara Example, Dev Example\s+asha\.example@example\.com/)
  assert.match(await row('Unmapped Tool'), /none\s+—/, 'the text for not found; without one “—”')
  assert.match(gh.read('table-formulas.json'), /XLOOKUP\(\{Custom\.PsName\}, \\"Resource Mapping\\", \\"Platform\\"/)
  assert.ok(!/Cara Example|asha\.example/.test(gh.read('table-formulas.json')), 'only the formula is saved, no value')
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized/.test(entry)), [])
  await context.close()
})
