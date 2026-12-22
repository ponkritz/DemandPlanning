import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, navigate, openPage, startApp, text } from './helpers.mjs'

// UI-82 (TC-UI-66): one KPI tile with the change built in — Pulse Check's Change tile is drawn by Metric's delta: the
// same difference as the table's Total row, its sign, green when more releases and red when fewer (muted ±0), and
// "against <the period compared with>" under it. Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

test('TC-UI-66: Pulse Check → Quarter — the Change tile shows the Total row\'s change in the shared delta format, against Q3 2026', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await navigate(page, 'Import Windchill export')
  await page.getByLabel(/name/i).first().fill('S&S IT').catch(() => {})
  await page.locator('input[type=file]').first().setInputFiles(fixture('windchill-export.csv'))
  await page.locator('.panel').filter({ has: page.locator('h2, h3', { hasText: /^Releases/ }) }).first().waitFor()
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill('2026-11')
  await page.locator('.pulse-period select').first().selectOption('quarter')
  const releases = page.locator('.panel').filter({ has: page.locator('h2', { hasText: /^Releases · Q4 2026 vs Q3 2026/ }) }).first()
  const total = releases.locator('tr.matrix-total')
  await total.waitFor()
  const cells = await total.locator('td').allInnerTexts()
  const change = cells[3].trim()
  assert.match(change, /^([+−]\d+|±0)$/, `the Total row's change: ${cells.join(' | ')}`)
  const tile = page.locator('.metric-grid article', { has: page.locator('span', { hasText: /^Change$/ }) })
  await tile.waitFor()
  assert.equal(await text(tile.locator('strong')), change, 'the tile shows the same difference as the table')
  assert.equal(await text(tile.locator('small.metric-delta-line')), 'against Q3 2026')
  const tone = await tile.locator('strong .metric-delta').getAttribute('class')
  assert.match(tone, change.startsWith('+') ? /\bpositive\b/ : change.startsWith('−') ? /\bnegative\b/ : /\bmuted\b/, 'more releases are good: green, fewer red, none muted')
  assert.deepEqual(errors, [])
  await context.close()
})
