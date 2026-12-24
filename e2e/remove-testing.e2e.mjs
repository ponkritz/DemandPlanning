import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, profileItem, startApp, text } from './helpers.mjs'

// The Testing menu and its two pages removed (NAV-56; TC-NAV-56): an Admin — the only role that saw the heading — has
// no Testing heading and neither Planning Overview nor Capacity vs Actual in the menu, on Home, in Search pages and settings
// (Ctrl K) or in Customize menu; what an earlier version left in this browser (pins and a hidden entry of the two
// pages, their page counts, a folded Testing heading) is left out without an error. Synthetic data only; every step
// waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const removed = /Planning Overview|Capacity vs Actual/
// This browser as an earlier version left it: both pages pinned beside Backlog Health, one hidden, counted, Testing folded.
const stored = {
  'demand-planning-views-v1:local': JSON.stringify({ schema: 1, kind: 'personal-views', sections: {}, menu: { pinned: ['planover', 'health', 'capactual'], hidden: ['capactual'] }, filters: {} }),
  'demand-planning-usage-v1': JSON.stringify({ enabled: true, since: '2026-11-01', counts: { planover: 7, capactual: 3, snapshots: 2 } }),
  'demand-planning-nav-collapsed-v1': JSON.stringify(['Testing']),
}
const labels = async (page, heading) => (await page.locator('.sidebar nav .nav-section', { has: page.locator('.nav-group', { hasText: heading }) }).locator('.nav-items button').allInnerTexts()).map((entry) => entry.replace(/^\s*\S+\s*/u, '').replace(/\s+/g, ' ').trim())

test('TC-NAV-56: no Testing heading, Planning Overview or Capacity vs Actual in the menu, on Home, in Search pages and settings or Customize menu; a stored pin of a removed page does not break the menu', async () => {
  const { page, context, errors } = await openPage(app, { roles: 'Admin', width: 1440, init: (entries) => { for (const [key, value] of Object.entries(entries)) if (localStorage.getItem(key) == null) localStorage.setItem(key, value) }, initArg: stored })
  // Step 1: the menu — the stored pins of the two pages fall away, the other pin shows as before; no Testing heading.
  await page.locator('.sidebar .nav-pinned button', { hasText: 'Backlog Health' }).waitFor()
  assert.deepEqual(await labels(page, 'PINNED'), ['Backlog Health'], 'only the pin of a page that still exists')
  const headings = (await page.locator('.sidebar nav .nav-group').allInnerTexts()).map((entry) => entry.replace(/[▾▸]/g, '').replace(/\s+/g, ' ').trim().toUpperCase())
  assert.ok(headings.includes('MY WORK') && headings.includes('DATA & GOVERNANCE'), `the other headings are there: ${headings.join(', ')}`)
  assert.equal(headings.some((entry) => /TESTING/.test(entry)), false, `no Testing heading: ${headings.join(', ')}`)
  assert.equal(await page.locator('.sidebar nav button', { hasText: removed }).count(), 0, 'neither page in the menu')
  assert.match(await text(page.locator('.sidebar nav')), /Time Writing.*Backlog Health.*Documentation/s, 'the rest of the menu is there')
  // The Testing heading folded by an earlier version is forgotten: nothing is folded, so Expand all has nothing to do.
  assert.equal(await page.getByRole('group', { name: 'Menu headings' }).getByRole('button', { name: 'Expand all', exact: true }).isDisabled(), true)
  // Step 2: Home (the start page) — the tile Data & Documents stays, with Backlog Health as its first link.
  const tile = page.locator('.home-tile[aria-label="Data & Documents"]')
  await tile.waitFor()
  assert.equal((await tile.locator('.home-link').evaluateAll((list) => list.map((link) => link.getAttribute('aria-label'))))[0], 'Backlog Health')
  assert.doesNotMatch(await text(page.locator('.home')), removed, 'no tile or link names the removed pages')
  assert.doesNotMatch(await text(page.locator('.home')), /being tried out/)
  for (const words of ['planning overview', 'capacity vs actual']) {
    await page.getByLabel('Search pages').fill(words)
    await page.locator('.home-empty', { hasText: `Nothing matches “${words}”.` }).waitFor()
  }
  await page.getByLabel('Search pages').fill('')
  await tile.waitFor()
  // Step 3: Search pages and settings (Ctrl K) finds neither page.
  await profileItem(page, 'Search pages and settings')
  const search = page.getByRole('dialog').filter({ hasText: 'Search pages and settings' })
  for (const words of ['planning overview', 'capacity vs actual']) {
    await search.getByLabel('Search pages and settings').fill(words)
    await search.getByText(`Nothing matches “${words}”.`).waitFor()
    assert.equal(await search.getByRole('option').count(), 0)
  }
  await search.getByLabel('Search pages and settings').fill('testing')
  await search.locator('.settings-search-results').waitFor({ state: 'attached' })
  assert.doesNotMatch(await text(search), removed)
  await search.getByRole('button', { name: 'Close' }).first().click()
  await search.waitFor({ state: 'detached' })
  // Step 4: Customize menu lists neither page and no Testing group; the Backlog Health pin is ticked; Done keeps the menu.
  await profileItem(page, 'Customize menu')
  const customize = page.getByRole('dialog', { name: 'Customize menu' })
  await customize.getByRole('checkbox', { name: 'Pin Backlog Health' }).waitFor()
  assert.equal(await customize.getByRole('checkbox', { name: 'Pin Backlog Health' }).isChecked(), true)
  const groups = (await customize.locator('tr.menu-group').allInnerTexts()).map((entry) => entry.trim().toUpperCase())
  assert.ok(groups.includes('MY WORK') && !groups.includes('TESTING'), `no Testing group: ${groups.join(', ')}`)
  assert.equal(await customize.getByRole('checkbox', { name: /Planning Overview|Capacity vs Actual/ }).count(), 0)
  assert.doesNotMatch(await text(customize), removed)
  // A change made now is saved over the old entries without an error: Pulse Check pinned beside Backlog Health.
  await customize.getByRole('checkbox', { name: 'Pin Pulse Check' }).check()
  await customize.getByRole('button', { name: 'Done', exact: true }).click()
  await customize.waitFor({ state: 'detached' })
  await page.locator('.sidebar .nav-pinned button', { hasText: 'Pulse Check' }).waitFor()
  assert.deepEqual(await labels(page, 'PINNED'), ['Backlog Health', 'Pulse Check'])
  // Step 5: after a reload the menu is the same, and a page still opens from it.
  await page.reload()
  await page.locator('.sidebar .nav-pinned button', { hasText: 'Pulse Check' }).waitFor()
  assert.deepEqual(await labels(page, 'PINNED'), ['Backlog Health', 'Pulse Check'])
  assert.equal(await page.locator('.sidebar nav button', { hasText: removed }).count(), 0)
  await navigate(page, 'Backlog Health')
  assert.equal(await text(page.locator('header.topbar h1')), 'Backlog Health')
  assert.deepEqual(errors, [])
  await context.close()
})
