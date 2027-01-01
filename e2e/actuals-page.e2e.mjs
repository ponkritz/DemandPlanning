import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, loadSample, navigate, openPage, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { seedState } from '../src/seed.ts'

// ACT-55…ACT-58 (TC-ACT-51, UAT) and NAV-116 (TC-NAV-81). Git is mocked; synthetic data only.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const on = (day) => async (context) => { await context.clock.setFixedTime(new Date(`${day}T09:00:00Z`)) }
const open = (day, init) => openPage(app, { git: { repo: fakeGitHub({ files: { 'access.json': cachedRoles('Team Member') } }), email: 'owner@example.com' }, routes: on(day), init })
const entry = (page) => page.locator('.sidebar nav').locator('button', { hasText: /Actuals$/ })
const message = (page) => page.getByRole('region', { name: 'Actuals reminder' })

test('TC-ACT-51: Actuals and its message show until Mark as done, or until the lock day has passed', async () => {
  const first = await open('2027-01-02')
  await message(first.page).waitFor()
  assert.match(await text(message(first.page)), /Complete your actuals of December 2026\. You can change them until January 4, 2027/)
  assert.equal(await entry(first.page).count(), 1)
  assert.equal(await first.page.getByRole('dialog').count(), 0, 'a message only, no pop-up')
  await message(first.page).getByRole('button', { name: 'Open Actuals →' }).click()
  await first.page.getByRole('heading', { level: 1, name: 'Actuals' }).waitFor()
  if (process.env.WC_SHOT) await first.page.screenshot({ path: `${process.env.WC_SHOT}/actuals.png` })
  await message(first.page).getByRole('button', { name: 'Mark as done' }).click()
  await first.page.getByRole('heading', { level: 1, name: 'Time Writing' }).waitFor()
  await message(first.page).waitFor({ state: 'detached' })
  assert.equal(await entry(first.page).count(), 0)
  assert.deepEqual(first.errors, [])
  await first.context.close()

  // Marked as done stays so this month; the next month asks again; after the lock day nothing is shown.
  const done = () => { localStorage.setItem('demand-planning-actuals-done-v1', JSON.stringify({ 'owner@example.com': '2026-12' })) }
  for (const [day, init, shown] of [['2027-01-03', done, 0], ['2027-02-02', done, 1], ['2027-01-05', undefined, 0]]) {
    const next = await open(day, init)
    await next.page.locator('.sidebar nav').locator('button', { hasText: /Time Writing$/ }).first().waitFor()
    if (shown) await message(next.page).waitFor(); else await next.page.waitForLoadState('networkidle')
    assert.deepEqual([await message(next.page).count(), await entry(next.page).count()], [shown, shown], day)
    await next.context.close()
  }
})

test('TC-ACT-52: Actuals is Time Writing of last month', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, routes: on('2027-01-02'), init: () => { localStorage.setItem('demand-planning-my-name-v1', 'Ana Costa') } })
  await loadSample(page)
  await navigate(page, 'Actuals')
  const row = page.locator('.activities-page > .page-toolbar')
  await row.getByText('Your activities for December 2026').waitFor()
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/actuals-sample.png` })
  await navigate(page, 'Time Writing')
  await row.getByText('Your activities for January 2027').waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-NAV-81: View as lists active people only', async () => {
  const policy = JSON.parse(cachedRoles('Tool Owner'))
  const members = { ...policy.members, 'ben@example.com': ['Team Member'], 'ana@example.com': ['Team Member'] }
  const gh = fakeGitHub({ files: { 'access.json': JSON.stringify({ ...policy, members }) } })
  const { page, context } = await openPage(app, { git: { repo: gh, email: 'owner@example.com' }, routes: on('2027-01-20'), init: (data) => { localStorage.setItem('demand-planning-mvp-v1', data) }, initArg: JSON.stringify({ ...seedState, resourceProfiles: { 'Ben Okafor': { email: 'ben@example.com', leftOn: '2026-12-31' } } }) })
  await page.getByRole('button', { name: /^Profile/ }).click()
  await page.getByRole('menuitem', { name: /View as/ }).click()
  const list = page.getByRole('dialog', { name: 'View as' }).getByRole('combobox')
  await list.waitFor()
  await list.locator('option', { hasText: 'ben@example.com' }).waitFor({ state: 'detached' })
  assert.equal(await list.locator('option', { hasText: 'ana@example.com' }).count(), 1)
  await context.close()
})
