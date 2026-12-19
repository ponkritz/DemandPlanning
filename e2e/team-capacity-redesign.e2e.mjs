import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { loadSample, navigate, openPage, startApp, text } from './helpers.mjs'

let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// CAP-87, CAP-90, OV-17 (TC-CAP-60 UAT): Team Capacity as it was (Team members, the top-bar month) with Team overview's
// tabs after it — each with Team overview's own period and filters — and Team overview's notice with its link. Synthetic
// sample (SMP-01). E2E_SHOTS=<folder> also saves the screenshots of the pull request. Every step waits on what it needs.
const shots = process.env.E2E_SHOTS
const tabNames = ['Team members', 'Workload', 'Streams', 'Plan quality', 'Old Calculation', 'Definitions']

test('TC-CAP-60: Team Capacity keeps Team members as it was and shows Team overview’s tabs after it, each with its own period; Team overview points to Team Capacity', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, scale: shots ? 2 : undefined, width: 1440 })
  if (shots) mkdirSync(shots, { recursive: true })
  await loadSample(page)
  // Step 1: Team members first — the page as before, the top-bar month as its period; no headline tiles.
  await navigate(page, 'Team Capacity')
  const content = page.locator('.content')
  const tablist = page.getByRole('tablist', { name: 'Team Capacity tabs' })
  await tablist.waitFor()
  assert.deepEqual((await tablist.getByRole('tab').allInnerTexts()).map((label) => label.trim()), tabNames)
  assert.equal(await tablist.getByRole('tab', { name: 'Team members' }).getAttribute('aria-selected'), 'true')
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()
  await page.getByRole('group', { name: 'Team capacity filters' }).waitFor()
  const key = await page.locator('header.topbar input[aria-label="Month"]').inputValue()
  const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key}-15T00:00:00Z`))
  await page.getByText(`Capacity in ${monthName} after`, { exact: false }).waitFor()
  assert.equal(await content.locator('.dash-tile').count(), 0, 'no headline tiles')
  if (shots) await page.screenshot({ path: `${shots}/team-capacity-tab-row.png` })

  // Step 2: each of Team overview's tabs, with Team overview's filter row (Year, Quarter, Month …) inside the tab.
  const expectations = [['Workload', 'Repeated overload & concentration'], ['Streams', 'Who works on each stream'], ['Plan quality', 'How well do plans predict the hours?'], ['Definitions', 'Definitions, assumptions & source']]
  for (const [name, heading] of expectations) {
    await tablist.getByRole('tab', { name, exact: true }).click()
    await content.getByRole('heading', { name: heading }).first().waitFor()
    const bar = content.getByRole('group', { name: 'Dashboard filters' })
    for (const label of ['Year', 'Quarter', 'Month']) await bar.getByRole('button', { name: new RegExp(`^${label}: `) }).waitFor()
    if (name === 'Workload' && shots) await page.screenshot({ path: `${shots}/team-capacity-workload.png` })
  }
  // The period of these tabs is Team overview's: the quarter of the top-bar month (OV-15), as on Team overview.
  await tablist.getByRole('tab', { name: 'Workload', exact: true }).click()
  const quarter = `Q${Math.ceil(Number(key.slice(5)) / 3)}`
  await content.locator('.dash-scope', { hasText: `${quarter} ${key.slice(0, 4)}` }).waitFor()
  await tablist.getByRole('tab', { name: 'Old Calculation', exact: true }).click()
  const old = content.getByRole('table', { name: 'Old Calculation' })
  await old.waitFor()
  assert.ok(await old.locator('tbody tr').count() > 0, 'Old Calculation lists people')
  await content.getByRole('group', { name: 'Standard Hours' }).getByRole('button', { name: 'Edit Standard Hours' }).waitFor()
  // Team members again: the page as before.
  await tablist.getByRole('tab', { name: 'Team members' }).click()
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()

  // Step 3: Team overview's notice and its link.
  await navigate(page, 'Team overview')
  const notice = content.locator('.team-overview-moving')
  await notice.waitFor()
  assert.match(await text(notice), /^Team overview is moving to Team Capacity/)
  if (shots) await page.screenshot({ path: `${shots}/team-overview-notice.png` })
  await notice.getByRole('button', { name: 'Open Team Capacity →' }).click()
  await page.locator('header.topbar h1', { hasText: 'Team Capacity' }).waitFor()
  await tablist.waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

// CAP-90: the rights of Team overview — a Scrum Master (Team insights, no "Change defaults for everyone") sees the tabs
// but cannot change Standard Hours or the groups counted; a Team Member (no Team insights) has neither page.
test('TC-CAP-60: Team Capacity keeps Team overview’s rights — a Scrum Master reads Old Calculation, a Team Member has no Team Capacity', async () => {
  for (const role of ['Scrum Master', 'Team Member']) {
    const { page, context, errors } = await openPage(app, { roles: role })
    await loadSample(page)
    const entries = await page.locator('.sidebar nav button').allInnerTexts()
    if (role === 'Team Member') {
      assert.ok(!entries.some((entry) => /Team Capacity/.test(entry)), 'no Team Capacity in the menu')
      assert.ok(!entries.some((entry) => /Team overview/.test(entry)), 'and no Team overview, as before')
    } else {
      await navigate(page, 'Team Capacity')
      await page.getByRole('tablist', { name: 'Team Capacity tabs' }).getByRole('tab', { name: 'Old Calculation', exact: true }).click()
      await page.getByRole('table', { name: 'Old Calculation' }).waitFor()
      const standard = page.getByRole('group', { name: 'Standard Hours' })
      assert.equal(await standard.getByRole('button', { name: 'Edit Standard Hours' }).count(), 0, 'no Edit Standard Hours without the right')
      assert.match(await text(standard), /changed by roles that manage shared settings/)
      for (const box of await page.getByRole('group', { name: 'Shared time counted' }).getByRole('checkbox').all()) assert.equal(await box.isDisabled(), true, 'the groups counted cannot be changed')
    }
    assert.deepEqual(errors, [])
    await context.close()
  }
})
