import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { editorTab, navigate, openPage, startApp, text } from './helpers.mjs'
import { seedState } from '../src/seed.ts'

// Pulse Check · Counted releases as a data source (QV-77; TC-QV-61 UAT): an Insight added on My dashboard over the new
// source counts, for one month, the rows of Pulse Check's "Counted releases" table of that month without the Supported rows of
// releases Completed in that month (QV-97). Synthetic data
// only (DP and IOCC views as fetched, a CP count entered by an Admin), dated in January of the current year (the header month, so never in the
// future) so that My dashboard's default period (the current year) holds the month; nothing leaves the machine. Every step waits for what
// it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const year = new Date().getUTCFullYear()
const january = `${year}-01`
const base = { state: 'Approved', assignedTo: '', iterationPath: 'DHP', tags: '', organization: 'o', project: 'p', syncedAt: '' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, areaPath: 'DHP', url: `https://tfs.example.invalid/DHP/_workitems/edit/${id}`, ...extra })
const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: `${january}-28T08:00:00Z`, items })
const dp = (id, name, release, fields) => item(id, 'Release', `${name} ${release}`, { state: 'Active', areaPath: `DHP\\${name}`, fields: { PsName: name, Release: release, ...fields } })
const done = (milestone, day) => ({ [`Custom.${milestone}Date`]: `${january}-${day}T00:00:00Z`, [`Custom.${milestone}Status`]: 'Done' })
const iocc = (id, title, day) => item(id, 'Document', title, { areaPath: 'DHP\\IOCC\\Core', approvalDate: `${january}-${day}T10:00:00Z` })
const state = {
  ...seedState,
  azureSources: [
    source('dp', [dp(1, 'DoseNav', '2.1', { ...done('DDT', '05'), ...done('DRfH', '02') }), dp(2, 'Cora', '3.0', done('DDT', '20'))]),
    source('io', [iocc(30, 'Patient Monitor v1.4 Release Plan', '03'), iocc(31, 'Patient Monitor v1.4 Release Notes', '21')]),
  ],
  releaseSourceSettings: { countOverrides: { CP: { [january]: { completed: 2, supported: 1 } } } },
}
const connection = (id, reason) => ({ id, url: `https://tfs.example.invalid/tfs/DHP/Project/_queries/query/${id}`, reason, token: 'x'.repeat(52), role: 'reference', baseUrl: 'https://tfs.example.invalid/tfs/DHP' })
const profiles = [connection('dp', 'DP'), connection('io', 'IOCC')]

test('TC-QV-61: My dashboard — a KPI tile over Pulse Check · Counted releases for one month counts the rows of Pulse Check’s Counted releases table of that month, without the Supported rows of releases Completed in it', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, initArg: { state, profiles }, init: (data) => {
    if (sessionStorage.getItem('counted-releases-source')) return
    localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data.state))
    localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(data.profiles))
    localStorage.setItem('demand-planning-work-email-v1', 'ana.costa@example.com')
    localStorage.setItem('demand-planning-my-name-v1', 'Ana Costa')
    sessionStorage.setItem('counted-releases-source', 'seeded')
  } })
  // Pulse Check, header month January (never in the future), Current month releases: January's Counted releases table.
  await navigate(page, 'Pulse Check')
  await page.locator('header.topbar input[type=month]').fill(january)
  await page.getByRole('tab', { name: /^Current month releases ·/ }).click()
  const panel = page.locator('.panel').filter({ has: page.locator('h2', { hasText: /^Counted releases · January/ }) }).first()
  await panel.locator('tbody tr').first().waitFor()
  const rows = await panel.locator('tbody tr').count()
  assert.ok(rows >= 5, `the month counts something (${rows} rows)`)
  assert.match(await text(panel.locator('.record-count')), /completed · \d+ supported/)

  // My dashboard: a KPI tile over the new source, Month = January.
  await navigate(page, 'My dashboard')
  await page.locator('.content').getByRole('heading', { name: /^My hours · / }).waitFor()
  await page.getByRole('button', { name: '＋ Add block…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a block' })
  await dialog.waitFor()
  await dialog.getByLabel('Title').fill('Counted in January')
  await dialog.getByRole('radio', { name: 'KPI tile', exact: true }).check()
  const pick = dialog.getByLabel('Data source')
  const label = await pick.locator('option', { hasText: 'Pulse Check · Counted releases' }).first().textContent()
  await pick.selectOption({ label })
  await editorTab(dialog, 'Filters')
  await dialog.getByRole('button', { name: '＋ Add filter' }).click()
  await dialog.getByLabel('Filter 1 column').selectOption({ label: 'Month' })
  await dialog.getByLabel('Filter 1 from month').fill(january)
  await dialog.getByLabel('Filter 1 to month').fill(january)
  await dialog.getByRole('button', { name: 'Add block' }).click()
  await dialog.waitFor({ state: 'detached' })
  const tile = page.locator('.content .my-dash-tile', { has: page.locator('span', { hasText: 'Counted in January' }) })
  await tile.locator('strong', { hasText: /^\d+$/ }).waitFor()
  // QV-97 (TC-QV-82): the source has no Supported row for a release Completed in the same month — DoseNav 2.1 and Cora 3.0
  // (DT Done) and Patient Monitor v1.4 (Release Notes signed) are Completed only there, so the count is the table's rows
  // less those three Supported rows (Pulse Check's own table keeps them, QV-36).
  assert.equal(Number(await text(tile.locator('strong').first())), rows - 3, 'the Insight’s count is the Pulse Check table’s rows of the month without the Supported rows of releases Completed in it')
  assert.deepEqual(errors.filter((entry) => !/401|Unauthorized|tfs\.example\.invalid/.test(entry)), [])
  await context.close()
})
