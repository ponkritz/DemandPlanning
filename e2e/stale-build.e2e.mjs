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
  // The old chunk of Backlog Health is gone once (as after a deploy); the reload finds the new build. The mock stays for the
  // whole scenario and lets every later request through. A one-shot mock ({ times: 1 }) is removed as soon as it has
  // answered, and Playwright then turns its request interception off while the app is already reloading: a reload whose
  // document request starts in that moment is held by the interception and never answered, so the new version never
  // arrives (CI, Dec 2026: waitForURL timed out with the request to ?_dp_refresh= still pending).
  const gone = /\/assets\/BacklogHealthPage-[^/]+\.js(\?.*)?$/
  let served = false
  await page.route(gone, (route) => { if (served) return route.continue(); served = true; return route.fulfill({ status: 404, contentType: 'text/html', body: 'Not found' }) })
  const before = new URL(page.url()).searchParams.get('_dp_refresh')
  // UPD-10: no click — "Loading the new version…" and a load from a fresh address (never the cached page).
  await Promise.all([page.waitForURL((url) => url.searchParams.has('_dp_refresh') && url.searchParams.get('_dp_refresh') !== before), page.locator('.sidebar nav button', { hasText: 'Backlog Health' }).first().click()])
  await page.locator('.sidebar nav').waitFor()
  assert.equal(await page.getByText('Loading the new version…').count(), 0)
  assert.equal(await page.getByText('refresh that connection from Azure DevOps').count(), 0, 'not the data message')
  await context.close()
})

test('TC-UPD-03: when the server still lacks the new code, it reloads once a minute at most and offers Try again', async () => {
  const { page, context } = await openPage(app, { roles: true })
  await page.locator('.sidebar nav').waitFor()
  const gone = /\/assets\/BacklogHealthPage-[^/]+\.js(\?.*)?$/
  await page.route(gone, (route) => route.fulfill({ status: 404, contentType: 'text/html', body: 'Not found' }))
  // A reload was made a moment ago in this tab: no second automatic one.
  await page.evaluate(() => sessionStorage.setItem('demand-planning-stale-reload-v1', String(Date.now())))
  const url = page.url()
  await page.locator('.sidebar nav button', { hasText: 'Backlog Health' }).first().click()
  const status = page.getByRole('status').filter({ hasText: 'Loading the new version…' })
  await status.getByRole('button', { name: 'Try again' }).waitFor()
  assert.match(await text(status), /the server does not have it yet/)
  assert.equal(page.url(), url, 'no reload loop')
  await context.close()
})
