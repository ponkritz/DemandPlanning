import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

// GIT-61, GIT-62 (TC-GIT-60): the Windchill exports in Git are loaded at start without a click, and a newer version
// saved by someone else is loaded by itself when a page that shows streams is opened (Admin → Streams) — listed in
// Background jobs as "Windchill exports from Git". GitHub is mocked; Azure DevOps answers nothing. Synthetic data only;
// every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const columns = ['Number', 'Name', 'State', 'Last Modified']
const exportView = { id: 'wc-supplier-docs', name: 'Supplier Docs', entitySet: '', filters: [], columns, showInMenu: true, exportFile: 'supplier-docs.csv' }
const row = (number, name) => ({ Number: number, Name: name, State: 'Released', 'Last Modified': '2026-11-20' })
const exportFile = (rows, fetchedAt) => JSON.stringify({ schema: 1, kind: 'windchill-view-snapshot', view: exportView, source: { viewId: exportView.id, name: exportView.name, fetchedAt, query: '', columns, rows } })

test('TC-GIT-60: Windchill exports load from Git at start, and a newer one loads by itself when Admin → Streams is opened', async () => {
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles('Tool Owner'), 'windchill-data/wc-supplier-docs.json': exportFile([row('DOC-1', 'Widget 1.0 Report')], '2026-11-24T08:00:00.000Z') } })
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, roles: true, init: () => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'owner@example.com')
  } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await page.reload()
  // At start: the export is in the menu (Other views) without any click.
  await page.locator('.sidebar nav button', { hasText: 'Supplier Docs' }).first().waitFor()
  assert.equal(await page.getByRole('dialog', { name: 'Load latest Release Details' }).count(), 0, 'no pop-up')
  // Someone saves a newer version of the export to Git.
  gh.put('windchill-data/wc-supplier-docs.json', exportFile([row('DOC-1', 'Widget 1.0 Report'), row('DOC-2', 'Widget 1.1 Report')], '2026-12-19T08:00:00.000Z'))
  // Opening Admin → Streams checks Git at once and loads it (GIT-62).
  await navigate(page, /Streams$/)
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  const job = panel.locator('li.job', { hasText: 'Windchill exports from Git' }).first()
  await job.waitFor()
  assert.match(await text(job), /Loaded: wc-supplier-docs/)
  await panel.getByRole('button', { name: 'Close' }).click()
  // The newer version (two rows) is shown on the export's page.
  await page.locator('.sidebar nav button', { hasText: 'Supplier Docs' }).first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.getByRole('tab', { name: 'Source data (2)' }).waitFor()
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized|Failed to fetch/.test(entry)), [])
  await context.close()
})

// GIT-63 (TC-GIT-61): an export removed here with Remove this export… stays removed — the read from Git (at start, after
// each check, when Admin → Streams opens) never adds it back, even when a newer version of it is saved to Git.
test('TC-GIT-61: a Windchill export removed here is not added back by the read from Git', async () => {
  const ecpView = { ...exportView, id: 'wc-ecp-type-9', name: 'IEN (Capabilities) - Type 9', exportFile: 'ecp-type-9.csv', logic: 'ecp', projectLevel: 2 }
  const ecpFile = (rows, fetchedAt) => JSON.stringify({ schema: 1, kind: 'windchill-view-snapshot', view: ecpView, source: { viewId: ecpView.id, name: ecpView.name, fetchedAt, query: '', columns, rows } })
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles('Tool Owner'), 'windchill-data/wc-ecp-type-9.json': ecpFile([row('DOC-1', 'Widget 1.0 Report')], '2026-11-24T08:00:00.000Z') } })
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, roles: true, init: () => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', 'owner@example.com')
  } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  for (const title of ['Get started', 'Could not fetch from Azure DevOps']) {
    const dialog = page.getByRole('dialog').filter({ hasText: title })
    await page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
  }
  await page.reload()
  const entry = page.locator('.sidebar nav button', { hasText: 'IEN (Capabilities) - Type 9' })
  await entry.first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'More actions: IEN (Capabilities) - Type 9' }).click()
  page.once('dialog', (dialog) => { void dialog.accept() })
  await page.getByRole('menuitem', { name: 'Remove this export…' }).click()
  await entry.first().waitFor({ state: 'detached' })
  // Someone saves a newer version to Git; opening Admin → Streams reads the folder again.
  gh.put('windchill-data/wc-ecp-type-9.json', ecpFile([row('DOC-1', 'Widget 1.0 Report'), row('DOC-2', 'Widget 1.1 Report')], '2026-12-19T08:00:00.000Z'))
  const seen = gh.calls.length
  await navigate(page, /Streams$/)
  while (!gh.calls.slice(seen).some((call) => /^GET .*\/contents\/windchill-data(\?|$)/.test(call))) await new Promise((resolve) => setTimeout(resolve, 50))
  await page.waitForLoadState('networkidle')
  assert.equal(await entry.count(), 0, 'not back after the check')
  assert.equal(gh.calls.slice(seen).some((call) => /windchill-data\/wc-ecp-type-9\.json/.test(call)), false, 'its file is not read again')
  // Nor after a new start.
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await page.waitForLoadState('networkidle')
  assert.equal(await entry.count(), 0, 'not back after a new start')
  assert.deepEqual(errors.filter((item) => !/401|Unauthorized|Failed to fetch/.test(item)), [])
  await context.close()
})
