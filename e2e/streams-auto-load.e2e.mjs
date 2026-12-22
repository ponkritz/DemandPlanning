import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
// UI-84: the app's own confirmation pop-up (not the browser's box): wait for it by its question, click its action.
const confirmInApp = async (page, title, action) => { const ask = page.getByRole('dialog', { name: title }); await ask.waitFor(); const text = (await ask.innerText()).replace(/\s+/g, ' ').trim(); await ask.locator('.modal-actions').getByRole('button', { name: action, exact: true }).click(); await ask.waitFor({ state: 'detached' }); return text }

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
  // A second export (Supplier Docs) stays: its newer version in Git is the signal that a read has come to its end.
  // The folder is listed in name order and read one file after another, so wc-ecp-type-9 would be read before it.
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles('Tool Owner'), 'windchill-data/wc-ecp-type-9.json': ecpFile([row('DOC-1', 'Widget 1.0 Report')], '2026-11-24T08:00:00.000Z'), 'windchill-data/wc-supplier-docs.json': exportFile([row('DOC-1', 'Widget 1.0 Report')], '2026-11-24T08:00:00.000Z') } })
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
  // The browser's clock, so that the minute between two checks of a stream page (GIT-62) can pass without waiting for it.
  await page.clock.install()
  await page.reload()
  const entry = page.locator('.sidebar nav button', { hasText: 'IEN (Capabilities) - Type 9' })
  await entry.first().click()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'More actions: IEN (Capabilities) - Type 9' }).click()
  await page.getByRole('menuitem', { name: 'Remove this export…' }).click()
  await confirmInApp(page, 'Remove this Windchill export?', 'Remove export')
  await entry.first().waitFor({ state: 'detached' })
  // Someone saves newer versions of both exports to Git; opening Admin → Streams reads the folder again.
  gh.put('windchill-data/wc-ecp-type-9.json', ecpFile([row('DOC-1', 'Widget 1.0 Report'), row('DOC-2', 'Widget 1.1 Report')], '2026-12-19T08:00:00.000Z'))
  gh.put('windchill-data/wc-supplier-docs.json', exportFile([row('DOC-1', 'Widget 1.0 Report'), row('DOC-2', 'Widget 1.1 Report')], '2026-12-19T08:00:00.000Z'))
  const seen = gh.calls.length
  // Opening the export's page above already checked Git; a stream page checks again once a minute has passed (GIT-62).
  // KB-372: without moving the clock the check came only with the 5-minute watch, and the test took 5 minutes.
  await page.clock.fastForward('01:01')
  await navigate(page, /Streams$/)
  // KB-374: the check has ended when its background job names what it loaded — not when the network is idle, which
  // was reached before the check (no wait at all) or, after a new start, not within 30 s on a busy machine.
  await page.locator('.jobs-button').click()
  const panel = page.getByRole('dialog', { name: 'Background jobs' })
  const job = panel.locator('li.job', { hasText: 'Loaded: wc-supplier-docs' }).first()
  await job.waitFor()
  assert.doesNotMatch(await text(job), /wc-ecp-type-9/, 'the removed export is not loaded')
  await panel.getByRole('button', { name: 'Close' }).click()
  assert.equal(await entry.count(), 0, 'not back after the check')
  assert.equal(gh.calls.slice(seen).some((call) => /windchill-data\/wc-ecp-type-9\.json/.test(call)), false, 'its file is not read again')
  // Nor after a new start: the read at start has passed the removed export once it reads Supplier Docs.
  const restart = gh.calls.length
  await page.reload()
  while (!gh.calls.slice(restart).some((call) => /^GET .*\/contents\/windchill-data\/wc-supplier-docs\.json/.test(call))) await new Promise((resolve) => setTimeout(resolve, 50))
  await page.locator('.sidebar nav button', { hasText: 'Supplier Docs' }).first().waitFor()
  assert.equal(gh.calls.slice(restart).some((call) => /windchill-data\/wc-ecp-type-9\.json/.test(call)), false, 'its file is not read at start')
  assert.equal(await entry.count(), 0, 'not back after a new start')
  assert.deepEqual(errors.filter((item) => !/401|Unauthorized|Failed to fetch/.test(item)), [])
  await context.close()
})
