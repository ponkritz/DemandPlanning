import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { loadSample, navigate, openPage, peopleRepo, startApp } from './helpers.mjs'
import { defaultPolicy } from '../src/access.ts'

// The synthetic sample's own user (SMP-07): with no roles file and no Git storage, loading the sample makes the viewer
// a Tool Owner with every right — Admin and every page in the menu, ＋ Add page… adds a page that is kept in this browser
// only (nothing goes to Git or Azure DevOps) (TC-SMP-03). The divider of Setup per Epic (CON-163): arrow keys on the
// separator change the Epic list's width, kept after a reload (TC-CON-163).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const adminGroup = (page) => page.locator('.sidebar .nav-section', { has: page.locator('button.nav-group', { hasText: 'ADMIN' }) })

test('TC-SMP-03: the sample user is a Tool Owner — every page and ＋ Add page… work, the added page stays in this browser', async () => {
  const { page, context, errors } = await openPage(app)
  const github = []
  await context.route('https://api.github.com/**', (route) => { github.push(route.request().method()); return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }) })
  await loadSample(page)
  await adminGroup(page).waitFor()
  await adminGroup(page).locator('.nav-items button', { hasText: 'Pages & reports' }).first().waitFor()
  await navigate(page, 'Pages & reports')
  const add = page.getByRole('button', { name: '＋ Add page…' }).first()
  await add.waitFor()
  assert.equal(await add.isDisabled(), false, '＋ Add page… is offered to the sample Tool Owner')
  await add.click()
  const dialog = page.getByRole('dialog', { name: /^Add a page/ })
  await dialog.getByLabel('Page name', { exact: true }).fill('Sample findings')
  await dialog.getByRole('button', { name: 'Add page' }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Sample findings' }).waitFor()
  await page.locator('.sidebar nav button', { hasText: 'Sample findings' }).first().waitFor()
  assert.equal(github.filter((method) => method === 'PUT' || method === 'DELETE').length, 0, 'nothing written to Git')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SMP-03: with Git storage and a roles file, a Team Member who loads the sample keeps their own rights and nothing is written to Git', async () => {
  const policy = defaultPolicy(); policy.defaultRole = 'Team Member'; policy.members = {}
  const repo = peopleRepo({ policy })
  const { page, context, errors } = await openPage(app, { git: { repo, email: 'member@example.com' } })
  await page.getByRole('button', { name: 'Load synthetic sample' }).first().waitFor()
  const before = repo.writes.length, callsBefore = repo.calls.length
  await loadSample(page)
  await page.locator('.sidebar nav').waitFor()
  // The roles file is read from Git: the Team Member's own rights apply, so Admin's ＋ Add page… offers only My Playground (PGB-90).
  await navigate(page, 'Pages & reports')
  const add = page.locator('.content').getByRole('button', { name: '＋ Add page…' }).first()
  await add.waitFor()
  assert.equal(await add.isDisabled(), false, '＋ Add page… is open for a page of their own')
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'Add a page' })
  await dialog.waitFor()
  assert.deepEqual(await dialog.getByLabel('Menu group').locator('option').allInnerTexts(), ['My Playground'], 'no shared group for the Team Member')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await dialog.waitFor({ state: 'detached' })
  assert.equal(repo.writes.length, before, 'no commit made to the team repository')
  const sent = repo.calls.slice(callsBefore).filter((call) => /^(PUT|DELETE|PATCH)\b/.test(call) || /^POST .*\/git\//.test(call)).filter((call) => !call.includes('.demand-planning-write-check'))
  assert.deepEqual(sent, [], 'no write request sent to GitHub after the sample was loaded')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-CON-163: the divider of Setup per Epic changes the Epic list width with the keys and keeps it after a reload', async () => {
  const { page, context, errors } = await openPage(app, { width: 1400 })
  await loadSample(page)
  await adminGroup(page).locator('.nav-items button', { hasText: 'Feature setup' }).first().click()
  await page.locator('header.topbar h1', { hasText: 'Feature setup' }).waitFor()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  const tab = page.getByRole('tab', { name: 'Setup per Epic' })
  if (await tab.count()) await tab.click()
  const divider = page.getByRole('separator', { name: 'Width of the Epic list' })
  await divider.waitFor()
  const list = page.locator('.efe-epics')
  const before = (await list.boundingBox()).width
  await divider.focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  const now = Number(await divider.getAttribute('aria-valuenow'))
  assert.ok(now > 280, `aria-valuenow grew (${now})`)
  const wider = (await list.boundingBox()).width
  assert.ok(wider > before, `the list got wider (${before} → ${wider})`)
  await page.reload()
  await adminGroup(page).locator('.nav-items button', { hasText: 'Feature setup' }).first().click()
  await page.locator('header.topbar h1', { hasText: 'Feature setup' }).waitFor()
  await page.locator('.page-loading').waitFor({ state: 'detached' })
  if (await page.getByRole('tab', { name: 'Setup per Epic' }).count()) await page.getByRole('tab', { name: 'Setup per Epic' }).click()
  await page.getByRole('separator', { name: 'Width of the Epic list' }).waitFor()
  assert.equal(Number(await page.getByRole('separator', { name: 'Width of the Epic list' }).getAttribute('aria-valuenow')), now, 'kept in this browser')
  assert.deepEqual(errors, [])
  await context.close()
})
