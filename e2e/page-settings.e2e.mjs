import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { loadSample, navigate, openPage, startApp } from './helpers.mjs'

// SET-46, SET-51…SET-53 (TC-SET-38, TC-SET-39, TC-SET-37; formerly TC-SET-18, TC-SET-19, TC-SET-20 of SET-32…SET-36): the settings of a page in a pop-up on the page
// itself. A Tool Owner sees ⚙ Settings for Time Writing at the top right, opens it — the list of the settings used on the
// page, each one click away with the same editor as Admin — changes the default last day to update the plan under Month
// locks, and Admin → Capacity & time → Month locks shows the same change (one store, one save); ← All settings goes back
// to the list and Open in Admin → to the section. A Team Member sees no ⚙ on Time Writing, My Tasks [Board], DP. On
// Release Details → DP, ⚙ lists DP's row of Stream mapping, its Release counts and its Release Classification.
// Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.PAGE_SETTINGS_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }
// The settings a page's ⚙ pop-up lists (the names in the first column), and opening one / going back to the list.
const listOf = async (dialog) => { const names = dialog.locator('table.settings-list tbody tr td:first-child button'); await names.first().waitFor(); return (await names.allInnerTexts()).map((label) => label.trim()) }
const choose = (dialog, name) => dialog.locator('table.settings-list').getByRole('button', { name, exact: true }).click()
const back = async (dialog) => { await dialog.getByRole('button', { name: /^← All settings for / }).click(); await dialog.locator('table.settings-list').waitFor() }
const insights = ['Month-end forecast', 'Plan accuracy', 'Stream momentum', 'Resilience', 'Unusual months', 'Plan health', 'Persistent overload', 'Concentration'].map((name) => `Insight thresholds: ${name}`)
const gear = (page, name) => page.getByRole('button', { name: `Settings for ${name}`, exact: true })

// The DP, CP, IOCC and Content queries (read-only, never answered: 401) beside the sample's Time Writing.
const query = "SELECT [System.Id] FROM WorkItems WHERE [System.TeamProject] = @project AND [System.State] = 'Approved'"
const view = (name) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), url: `https://azure.example.com/tfs/Collection/${encodeURIComponent(name)}`, baseUrl: 'https://azure.example.com/tfs', token: 'e2e-token-0123456789', reason: name, viewName: name, role: 'release-source', query, showInMenu: true })
const profiles = [{ id: 'tw', url: 'https://dev.azure.com/example-org/Example%20Project/_backlogs/backlog/Team%20A/Epics', token: '', reason: 'QMS-0025', role: 'time-tracking', showInMenu: true }, ...['DP', 'CP', 'IOCC', 'Content'].map(view)]
async function open(roles, { streams = false } = {}) {
  const opened = await openPage(app, { roles, width: 1440, height: 1000, scale: shots ? 2 : undefined, ...(streams ? { init: (list) => { localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(list)) }, initArg: profiles } : {}) })
  await opened.page.emulateMedia({ colorScheme: 'light' })
  if (streams) {
    await opened.context.route(/azure\.example\.com|dev\.azure\.com/, (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
    for (const name of ['Get started', 'Could not fetch from Azure DevOps']) {
      const dialog = opened.page.getByRole('dialog').filter({ hasText: name })
      await opened.page.addLocatorHandler(dialog, () => dialog.getByRole('button', { name: 'Close', exact: true }).last().click())
    }
  }
  await loadSample(opened.page)
  return opened
}

test('TC-SET-38: a Tool Owner opens ⚙ Settings for Time Writing, changes a Month lock day there and Admin shows the same change; ← All settings and Open in Admin → work', async () => {
  const { page, context, errors } = await open(true)
  await navigate(page, 'Time Writing')
  // SET-52: Time Writing's page ⚙ is at the top right and lists the settings used on the page.
  assert.equal(await gear(page, 'Time Writing').count(), 1, 'one page ⚙ on Time Writing')
  await gear(page, 'Time Writing').click()
  const dialog = page.getByRole('dialog', { name: 'Settings for Time Writing' })
  await dialog.waitFor()
  assert.deepEqual(await listOf(dialog), ['Standard deductions', 'Funded hours per day', 'Team Holidays and Training Epic', 'Calculation profiles', 'Hour classification', 'Holidays and common activities', 'Month locks', 'Setup per Epic', 'User Story templates'], 'the settings of Time Writing, in order')
  // One click: the Month locks panel of Admin, with its Git bar and Reason for change.
  await choose(dialog, 'Month locks')
  const planDay = dialog.getByLabel('Last day to update the plan')
  await planDay.waitFor()
  assert.equal(await dialog.getByText('Open in Admin →').count(), 1, 'the setting links to its Admin section')
  await planDay.fill('9')
  await dialog.getByText('of the month (every month without its own date)').waitFor()
  await planDay.blur()
  assert.equal(await planDay.inputValue(), '9')
  await shot(page, 'page-settings-time-writing')
  // ← All settings for Time Writing: back to the list, in the same pop-up.
  await back(dialog)
  // Escape closes the pop-up; the ⚙ gets the focus back.
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  // Admin → Capacity & time → Month locks: the same change (one store, saved the same way).
  await navigate(page, 'Capacity & time')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Month locks' }).click()
  assert.equal(await page.getByLabel('Last day to update the plan').inputValue(), '9', 'Admin shows the change made in the pop-up')
  // Open in Admin → from the pop-up opens that section.
  await navigate(page, 'My Tasks [Board]')
  await gear(page, 'My Tasks [Board]').click()
  const tasks = page.getByRole('dialog', { name: 'Settings for My Tasks [Board]' })
  assert.deepEqual(await listOf(tasks), ['Team Holidays and Training Epic', 'Setup per Epic', 'User Story templates'], 'the settings of My Tasks [Board], in order')
  // The editors are the Admin panels.
  await choose(tasks, 'User Story templates')
  await tasks.getByRole('heading', { name: 'User Story templates' }).first().waitFor()
  assert.equal(await tasks.getByRole('heading', { name: 'My templates' }).count(), 0, 'My templates stay in Admin (personal)')
  await back(tasks)
  await choose(tasks, 'Team Holidays and Training Epic')
  await tasks.getByLabel('Team Holidays and Training Epic ID').waitFor()
  assert.equal(await tasks.getByLabel('Funded hours per day').count(), 0, 'only that one setting')
  await tasks.getByRole('button', { name: 'Open in Admin →' }).click()
  await tasks.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Capacity & time' }).waitFor()
  await page.getByRole('tab', { name: 'Capacity', exact: true, selected: true }).waitFor()
  // Team overview and Pulse Check have theirs.
  await navigate(page, 'Team overview')
  await gear(page, 'Team overview').click()
  const overview = page.getByRole('dialog', { name: 'Settings for Team overview' })
  assert.deepEqual(await listOf(overview), ['Utilization bands', 'Standard deductions', 'Funded hours per day', 'Calculation profiles', 'Capacity roles', 'Hour classification', 'Holidays and common activities', ...insights, 'Release counts'])
  await overview.getByRole('button', { name: 'Close', exact: true }).last().click()
  await overview.waitFor({ state: 'detached' })
  await navigate(page, 'Pulse Check')
  await gear(page, 'Pulse Check').click()
  const pulse = page.getByRole('dialog', { name: 'Settings for Pulse Check' })
  assert.deepEqual(await listOf(pulse), ['Release counts', 'Monthly pack setup', 'Calculation profiles', 'NPRA maximum'])
  await page.keyboard.press('Escape')
  await pulse.waitFor({ state: 'detached' })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SET-39: a Team Member sees no ⚙ settings on Time Writing, My Tasks [Board] or a Release Details page', async () => {
  const { page, context, errors } = await open('Team Member', { streams: true })
  for (const name of ['Time Writing', 'My Tasks [Board]', 'Digital Platform']) {
    await navigate(page, name)
    await page.locator('header.topbar h1', { hasText: name }).waitFor()
    await page.locator('.content').first().waitFor()
    assert.equal(await page.getByRole('button', { name: /^Settings for / }).count(), 0, `${name}: no page ⚙ for a Team Member`)
    assert.equal(await page.locator('.settings-gear').count(), 0, `${name}: no item ⚙ either`)
  }
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-SET-37: on Release Details → DP the ⚙ lists DP’s row of Stream mapping, its Release counts and its Release Classification', async () => {
  const { page, context, errors } = await open(true, { streams: true })
  await navigate(page, 'Digital Platform')
  await gear(page, 'Digital Platform').click()
  const dialog = page.getByRole('dialog', { name: 'Settings for Digital Platform' })
  await dialog.waitFor()
  assert.deepEqual(await listOf(dialog), ['Stream mapping', 'Release counts', 'Release Classification'])
  // Stream mapping: DP's row (with its data sets) only, no other stream and none of the panels below it.
  await choose(dialog, 'Stream mapping')
  const rows = dialog.locator('.connection-panel table tbody tr td:first-child strong')
  await rows.first().waitFor()
  const streams = (await rows.allInnerTexts()).map((name) => name.trim())
  assert.ok(streams.includes('Digital Platform'), 'DP’s row')
  for (const other of ['Time Writing', 'Clinical Platform', 'Interoperability', 'Content / Model Releases', 'Tool Validations']) assert.ok(!streams.includes(other), `no ${other} row`)
  await shot(page, 'page-settings-release-dp')
  // Release counts: DP's, of the month shown.
  await back(dialog)
  await choose(dialog, 'Release counts')
  assert.equal(await dialog.getByLabel('Stream for entered counts').inputValue(), 'DP')
  assert.equal(await dialog.getByLabel('Stream for entered counts').isDisabled(), true, 'the stream is the page’s')
  // Release Classification: Setup per Epic of DP's bulk creation Epic (none mapped in the sample: it says so).
  await back(dialog)
  await choose(dialog, 'Release Classification')
  await dialog.locator('.page-settings-class').waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
  await gear(page, 'Digital Platform').waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
