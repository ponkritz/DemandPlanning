import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, startApp, text } from './helpers.mjs'

// TC-UPD-03 (UPD-07): a newer build was deployed while the page was open, so a view's code (a lazily loaded chunk) is
// gone from the server. UPD-10: the page shows "Loading the new version…" and loads the app by itself from a fresh
// address (a new _dp_refresh), never the browser's cached page that would ask for the old code again. Every step waits
// for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

test('TC-UPD-03: a view whose code is gone after a newer deploy loads the new version by itself, from a fresh address', async () => {
  const { page, context } = await openPage(app, { roles: true })
  await page.locator('.sidebar nav').waitFor()
  // The old chunk of Snapshots is gone once (as after a deploy); the reload finds the new build.
  const gone = /\/assets\/SnapshotsPage-[^/]+\.js(\?.*)?$/
  await page.route(gone, (route) => route.fulfill({ status: 404, contentType: 'text/html', body: 'Not found' }), { times: 1 })
  const before = new URL(page.url()).searchParams.get('_dp_refresh')
  // UPD-10: no click — "Loading the new version…" and a load from a fresh address (never the cached page).
  await Promise.all([page.waitForURL((url) => url.searchParams.has('_dp_refresh') && url.searchParams.get('_dp_refresh') !== before), page.locator('.sidebar nav button', { hasText: 'Snapshots' }).first().click()])
  await page.locator('.sidebar nav').waitFor()
  assert.equal(await page.getByText('Loading the new version…').count(), 0)
  assert.equal(await page.getByText('a loaded work item holds a value').count(), 0, 'not the data message')
  await context.close()
})

test('TC-UPD-03: when the server still lacks the new code, it reloads once a minute at most and offers Try again', async () => {
  const { page, context } = await openPage(app, { roles: true })
  await page.locator('.sidebar nav').waitFor()
  const gone = /\/assets\/SnapshotsPage-[^/]+\.js(\?.*)?$/
  await page.route(gone, (route) => route.fulfill({ status: 404, contentType: 'text/html', body: 'Not found' }))
  // A reload was made a moment ago in this tab: no second automatic one.
  await page.evaluate(() => sessionStorage.setItem('demand-planning-stale-reload-v1', String(Date.now())))
  const url = page.url()
  await page.locator('.sidebar nav button', { hasText: 'Snapshots' }).first().click()
  const status = page.getByRole('status').filter({ hasText: 'Loading the new version…' })
  await status.getByRole('button', { name: 'Try again' }).waitFor()
  assert.match(await text(status), /the server does not have it yet/)
  assert.equal(page.url(), url, 'no reload loop')
  await context.close()
})
