import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { seedState } from '../src/seed.ts'
import { connectionPresetsFixture as connectionPresets } from '../tests/fixtures/connectionPresets.mjs'
import { infoText, openPage, openTeamMembers, startApp, toggleFilter } from './helpers.mjs'

// CAP-91…CAP-93 (TC-CAP-62): Team Capacity → Show: Date range — the figures of the range are the sums of its whole months;
// a month only partly in the range is left out and the page says so (whole months only); a range without a whole month
// counts nothing; the month view stays as before. Synthetic data only. Every step
// waits for what it needs, never for a time (CI-12). E2E_SHOTS=<folder>: a screenshot of the page in a Date range.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS || ''
const preset = connectionPresets.find((entry) => entry.key === 'time-writing-cloud')
const scope = { organization: preset.organization, project: preset.project, team: preset.team }
const year = new Date().getFullYear()
const stamp = new Date(year, 0, 1).toISOString()
const item = (id, workItemType, title, parentId, assignedTo = '', originalEstimate, completedWork) => ({
  ...scope, id, key: String(id), title, workItemType, parentId, assignedTo, originalEstimate, completedWork,
  state: 'Active', areaPath: '', iterationPath: '', tags: '', url: '', syncedAt: stamp,
})
const ada = 'Ada Example', sam = 'Sam Example'
const items = [
  item(100, 'Epic', 'Platform'), item(101, 'Feature', 'Core', 100), item(102, 'User Story', 'Core - Time Writing', 101),
  item(103, 'Task', `April ${year} | Core`, 102, ada, 120, 90), item(104, 'Task', `May ${year} | Core`, 102, ada, 60, 30),
  item(203, 'Task', `April ${year} | Core`, 102, sam, 80, 40), item(204, 'Task', `May ${year} | Core`, 102, sam, 40, 40),
]
const data = { ...seedState, azureWorkItems: items, azureBacklogScope: { ...scope, itemKeys: items.map((entry) => entry.key), areaPaths: [], fetchedAt: stamp, sample: true },
  resourceProfiles: { [ada]: { listed: true, region: 'India', role: 'QE' }, [sam]: { listed: true, region: 'US', role: 'QMS' } },
  capacitySettings: { defaultJoinedOn: '2020-01-01' } }
const initial = { init: (state) => { if (!sessionStorage.getItem('cap-period-fixture')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(state)); sessionStorage.setItem('cap-period-fixture', 'loaded') } }, initArg: data }
const tile = (page, label) => page.locator('.metric-grid article').filter({ has: page.getByText(label, { exact: true }) })
const tileValue = async (page, label) => Number((await tile(page, label).locator('strong').innerText()).replace(/,/g, ''))
const labels = ['Full capacity (h)', 'Standard deductions (h)', 'Available (h)', 'Planned work (h)', 'Actual work (h)']
const readTiles = async (page) => Object.fromEntries(await Promise.all(labels.map(async (label) => [label, await tileValue(page, label)])))
const chooseMonth = async (page, key, name) => { await page.locator('input[type="month"][aria-label="Month"]').fill(key); await page.getByText(`Capacity in ${name} ${year} beside`, { exact: false }).waitFor() }

test('TC-CAP-62: Team Capacity → Date range — the figures are the sums of the whole months; a partial month is left out; a range with no whole month counts nothing; Selected month as before', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, ...initial, scale: shots ? 2 : undefined, width: 1440 })
  // A day after May's Actuals not completed window, so the statuses do not depend on the real date.
  await page.clock.setFixedTime(new Date(Date.UTC(year, 6, 15, 12)))
  await openTeamMembers(page)
  await page.getByRole('heading', { name: 'Team workload' }).waitFor()
  const show = page.getByLabel('Period', { exact: true })
  // CAP-91: the Release pages' control without All months; Selected month first and chosen.
  assert.deepEqual(await show.locator('option').allInnerTexts(), ['Month', 'Year / Quarter / Month', 'PI', 'Date range'])
  assert.equal(await show.inputValue(), 'month')
  assert.equal(await page.locator('header.topbar input[type="month"]').count(), 0, 'CAP-131: one month field, in the filter row')
  await chooseMonth(page, `${year}-05`, 'May')
  const may = await readTiles(page)
  await chooseMonth(page, `${year}-04`, 'April')
  const april = await readTiles(page)
  assert.equal(april['Planned work (h)'], 200)
  assert.equal(may['Planned work (h)'], 100)
  // Date range: starts as the header month (April), then 1 April – 31 May.
  await show.selectOption('range')
  await page.getByLabel('To', { exact: true }).fill(`${year}-05-31`)
  await page.getByText(`Capacity in 1 Apr ${year} – 31 May ${year} beside`, { exact: false }).waitFor()
  await tile(page, 'Planned work (h)').getByText('300', { exact: true }).waitFor()
  const range = await readTiles(page)
  for (const label of labels) assert.ok(Math.abs(range[label] - april[label] - may[label]) <= 1, `${label}: ${range[label]} is April ${april[label]} + May ${may[label]}`)
  // ⓘ says how a range is counted.
  assert.match(await infoText(page, page.locator('.panel').filter({ has: page.getByRole('heading', { name: 'Team workload' }) })), /Whole months only\./)
  if (shots) await page.screenshot({ path: `${shots}/cap-range.png`, fullPage: false })
  // A partial month is left out: 1 April – 15 May counts April only, and the period bar says so.
  await page.getByLabel('To', { exact: true }).fill(`${year}-05-15`)
  const counted = page.locator('.team-capacity-counted')
  await counted.getByText(`Counts April ${year};`, { exact: false }).waitFor()
  assert.match(await counted.innerText(), /is left out \(whole months only\)\.$/)
  await tile(page, 'Planned work (h)').getByText('200', { exact: true }).waitFor()
  assert.deepEqual(await readTiles(page), april, '1 April – 15 May is April exactly')
  // No whole month: 1–15 April counts nothing, with the notice and no tiles.
  await page.getByLabel('To', { exact: true }).fill(`${year}-04-15`)
  await page.locator('.team-capacity-nothing').getByText('No whole month in this range', { exact: false }).waitFor()
  await page.getByText('Nothing counted in this range.', { exact: true }).waitFor()
  assert.equal(await page.locator('.metric-grid article').count(), 0)
  // Remembered; back to Selected month the page is the month as before.
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await openTeamMembers(page)
  // The remembered range (1–15 April) still counts nothing.
  await page.getByText('Nothing counted in this range.', { exact: true }).waitFor()
  await page.getByLabel('Period', { exact: true }).waitFor()
  assert.equal(await page.getByLabel('Period', { exact: true }).inputValue(), 'range')
  await page.getByLabel('Period', { exact: true }).selectOption('month')
  await chooseMonth(page, `${year}-04`, 'April')
  assert.deepEqual(await readTiles(page), april)
  // CAP-123: every tab uses the same period: the one Show control stays above the tabs.
  await page.getByRole('tablist', { name: 'Team Capacity tabs' }).getByRole('tab', { name: 'Workload' }).click()
  assert.equal(await page.getByLabel('Period', { exact: true }).count(), 1)
  await page.locator('.dash-scope', { hasText: `April ${year} ·` }).waitFor()
  // CAP-124: the Status filter counts on this tab too — nobody is Overloaded; Reset filters: everyone again.
  await toggleFilter(page, 'Status', 'Plan: Overloaded')
  await page.getByText('Change the period or filters above the tabs', { exact: false }).first().waitFor()
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await page.locator('.dash-scope', { hasText: '2 people' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
