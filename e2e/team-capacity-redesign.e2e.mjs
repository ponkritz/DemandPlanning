import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { loadSample, navigate, openPage, openTeamMembers, startApp, text } from './helpers.mjs'

let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// CAP-87, CAP-90, CAP-121 (TC-CAP-60 UAT): Team Capacity's tabs — Overview first, Team members with the top-bar month,
// the others with one shared period and filters — and no Team overview in the menu. Synthetic
// sample (SMP-01). E2E_SHOTS=<folder> also saves the screenshots of the pull request. Every step waits on what it needs.
const shots = process.env.E2E_SHOTS
const tabNames = ['Overview', 'Team members', 'Workload', 'Streams', 'Plan quality', 'Utilization']

test('TC-CAP-60: Team Capacity opens on Overview and has all its tabs under one period and filter row; Team overview is not in the menu', async () => {
  // A fixed day in the last month of a quarter: in its first month there is nothing to compare month on month.
  const { page, context, errors } = await openPage(app, { roles: true, scale: shots ? 2 : undefined, width: 1440, routes: (context) => context.clock.setFixedTime(new Date('2026-12-15T09:00:00Z')) })
  if (shots) mkdirSync(shots, { recursive: true })
  await loadSample(page)
  // Step 1: Overview first, with its three tiles; a tile opens the tab that explains it. Then Team members: the top-bar month.
  await navigate(page, 'Team Capacity')
  const content = page.locator('.content')
  const tablist = page.getByRole('tablist', { name: 'Team Capacity tabs' })
  await tablist.waitFor()
  assert.equal(await tablist.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected'), 'true')
  await content.locator('.dash-tile').nth(2).waitFor()
  assert.equal(await content.locator('.dash-tile').count(), 3)
  if (shots) await page.screenshot({ path: `${shots}/team-capacity-overview.png` })
  await content.locator('.dash-tile').first().getByRole('button').click()
  await page.locator('[role="tab"][aria-selected="true"]', { hasText: 'Plan quality' }).waitFor()
  await openTeamMembers(page)
  assert.deepEqual((await tablist.getByRole('tab').allInnerTexts()).map((label) => label.trim()), tabNames)
  assert.equal(await tablist.getByRole('tab', { name: 'Team members' }).getAttribute('aria-selected'), 'true')
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()
  await page.getByRole('group', { name: 'Team capacity filters' }).waitFor()
  const key = await page.locator('input[type="month"][aria-label="Month"]').inputValue()
  const monthName = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key}-15T00:00:00Z`))
  await page.getByText(`Capacity in ${monthName} beside`, { exact: false }).waitFor()
  assert.equal(await content.locator('.dash-tile').count(), 0, 'no headline tiles')
  if (shots) await page.screenshot({ path: `${shots}/team-capacity-tab-row.png` })

  // Step 2: each other tab, under the one period and filter row above the tabs (CAP-123).
  const expectations = [['Workload', 'People to look at'], ['Streams', 'Who works on each stream'], ['Plan quality', 'How well do plans predict the hours?']]
  for (const [name, heading] of expectations) {
    await tablist.getByRole('tab', { name, exact: true }).click()
    await content.getByRole('heading', { name: heading }).first().waitFor()
    assert.equal(await content.getByLabel('Period', { exact: true }).count(), 1)
    assert.equal(await content.getByRole('group', { name: 'Team capacity filters' }).count(), 1)
    if (name === 'Workload' && shots) await page.screenshot({ path: `${shots}/team-capacity-workload.png` })
  }
  // The period of these tabs: the top-bar month, as on Team members.
  await tablist.getByRole('tab', { name: 'Workload', exact: true }).click()
  await content.locator('.dash-scope', { hasText: `${monthName} ·` }).waitFor()
  // CAP-125: one heatmap with a switch, one change table with a switch, one stream chart with a switch.
  const heat = content.locator('.panel', { has: page.getByRole('heading', { name: 'Recorded utilization by month' }) })
  await heat.locator('th', { hasText: /^Team member$/ }).first().waitFor()
  await heat.getByRole('button', { name: 'Roles', exact: true }).click()
  await heat.locator('th', { hasText: /^Role$/ }).first().waitFor()
  await heat.getByRole('button', { name: 'Regions', exact: true }).click()
  await heat.locator('th', { hasText: /^Region$/ }).first().waitFor()
  await heat.getByRole('button', { name: 'Planned', exact: true }).click()
  await content.getByRole('heading', { name: 'Planned utilization by month' }).waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('months')
  await content.locator('table[data-publish-name="Change by stream"]').waitFor()
  await content.getByRole('group', { name: 'Change by' }).getByRole('button', { name: 'By team member' }).click()
  await content.locator('table[data-publish-name="Change by team member"]').waitFor()
  assert.equal(await content.locator('table[data-publish-name^="Change by"]').count(), 1, 'one change table')
  if (shots) await page.screenshot({ path: `${shots}/clean-workload.png`, fullPage: true })
  await tablist.getByRole('tab', { name: 'Streams', exact: true }).click()
  await content.locator('th', { hasText: /^Trend$/ }).first().waitFor()
  await content.locator('th', { hasText: /^Rests on one person$/ }).first().waitFor()
  const unplanned = content.locator('.panel', { has: page.getByRole('heading', { name: 'Overrun and ad-hoc hours' }) })
  await unplanned.getByText(/above estimate on/).waitFor()
  if (shots) await page.screenshot({ path: `${shots}/clean-streams.png`, fullPage: true })
  await unplanned.getByRole('button', { name: 'Ad-hoc', exact: true }).click()
  await unplanned.getByText(/of recorded hours/).waitFor()
  await page.getByLabel('Period', { exact: true }).selectOption('month')
  // CAP-126: every definition behind one link, on every tab.
  await content.getByRole('button', { name: 'Definitions', exact: true }).click()
  const definitions = page.getByRole('dialog', { name: 'Definitions, assumptions & source' })
  await definitions.getByText('Persistent overload', { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await definitions.waitFor({ state: 'detached' })
  // Team members again: the page as before.
  await tablist.getByRole('tab', { name: 'Team members' }).click()
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()

  const retired = await page.locator('.sidebar nav button').allInnerTexts()
  await context.close()

  // Step 3: the page Team overview is not in the menu (its id opens Team Capacity: pi-meeting-actions.test).
  assert.ok(!retired.some((entry) => /Team overview/.test(entry)), 'no Team overview in the menu')
  assert.deepEqual(errors, [])
})

// CAP-36, CAP-90: a Scrum Master (Team insights) reads the tabs; a Team Member (no Team insights) does not have the page.
// Standard Hours are edited with the calculation profiles by a role that manages shared settings.
test('TC-CAP-60: the rights of Team Capacity’s tabs — a Scrum Master reads them, a Team Member has no Team Capacity', async () => {
  for (const role of ['Scrum Master', 'Team Member']) {
    const { page, context, errors } = await openPage(app, { roles: role })
    await loadSample(page)
    const entries = await page.locator('.sidebar nav button').allInnerTexts()
    if (role === 'Team Member') {
      assert.ok(!entries.some((entry) => /Team Capacity/.test(entry)), 'no Team Capacity in the menu')
    } else {
      await openTeamMembers(page)
      await page.getByRole('tablist', { name: 'Team Capacity tabs' }).getByRole('tab', { name: 'Utilization', exact: true }).click()
      await page.locator('.content table tbody tr').first().waitFor()
      assert.equal(await page.getByRole('button', { name: /^Lock figures/ }).count(), 0, 'no Lock figures without the right')
    }
    assert.deepEqual(errors, [])
    await context.close()
  }
})

test('TC-CAP-11: Standard Hours — shown and edited below the calculation profiles, the breakup sets the total', async () => {
  const { page, context, errors } = await openPage(app, { roles: true })
  await loadSample(page)
  await navigate(page, 'Capacity & time')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Calculation profiles' }).click()
  const content = page.locator('.content')
  await content.getByText('32h per person per month (Standard hours 32h)').waitFor()
  await content.getByRole('button', { name: 'Edit Standard Hours…' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit Standard Hours' })
  await editor.getByRole('textbox', { name: 'Breakup 1' }).fill('Team meetings')
  await editor.getByRole('spinbutton', { name: 'Hours 1' }).fill('8')
  await editor.getByRole('button', { name: '＋ Add breakup line' }).click()
  await editor.getByRole('textbox', { name: 'Breakup 2' }).fill('Admin')
  await editor.getByRole('spinbutton', { name: 'Hours 2' }).fill('800')
  assert.equal(await editor.getByRole('button', { name: 'Save Standard Hours' }).isDisabled(), true, 'at most 744 h')
  await editor.getByRole('spinbutton', { name: 'Hours 2' }).fill('16')
  assert.match(await text(editor), /Standard Hours \(total\)\s*24h/i)
  await editor.getByRole('button', { name: 'Save Standard Hours' }).click()
  await editor.waitFor({ state: 'detached' })
  await content.getByText('24h per person per month (Team meetings 8h · Admin 16h)').waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})

// CAP-131 (TC-CAP-84 UAT): one row for the period and every filter, one month field, at a laptop's and a monitor's width.
test('TC-CAP-84: Team Capacity has one filter row with one period; the month is not in the top bar too', async () => {
  for (const width of [1366, 1920]) {
    const { page, context, errors } = await openPage(app, { roles: true, width, allFilters: false })
    await loadSample(page)
    await navigate(page, 'Team Capacity')
    const row = page.getByRole('group', { name: 'Team capacity filters' }), period = page.getByLabel('Period', { exact: true })
    await row.getByRole('button', { name: 'Reset filters' }).waitFor()
    assert.equal(await page.locator('input[type="month"]').count(), 1, 'one month field')
    assert.equal(await page.locator('header.topbar input[type="month"]').count(), 0)
    const oneLine = async (what) => {
      const bottoms = await row.locator('button.multi-button, select, input, button.ghost').evaluateAll((list) => list.filter((element) => element.getClientRects().length).map((element) => Math.round(element.getBoundingClientRect().bottom)))
      assert.ok(bottoms.length > 5 && Math.max(...bottoms) - Math.min(...bottoms) <= 1, `${width} px, ${what}: one line (${bottoms})`)
    }
    await oneLine('Month')
    // Nothing but the row stands between the page's own buttons and the tabs.
    const gap = await page.evaluate(() => document.querySelector('[role="tablist"][aria-label="Team Capacity tabs"]').getBoundingClientRect().top - document.querySelector('.filter-bar').getBoundingClientRect().bottom)
    assert.ok(gap >= 0 && gap < 30, `the tabs follow the row (${gap} px)`)
    // The month field changes the page's month; a Date range replaces it by From and To.
    const month = page.locator('input[type="month"]'), year = (await month.inputValue()).slice(0, 4)
    await month.fill(`${year}-04`)
    await page.getByText(`Capacity in April ${year} beside`, { exact: false }).waitFor()
    await period.selectOption('range')
    await page.getByLabel('From', { exact: true }).waitFor()
    assert.equal(await month.count(), 0)
    assert.equal(await row.locator('input[type="date"]').count(), 2)
    await oneLine('Date range')
    assert.deepEqual(errors, [])
    await context.close()
  }
})
