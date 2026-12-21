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
