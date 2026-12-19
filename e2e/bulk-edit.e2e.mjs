import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { menuOf, navigate, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// Edit selected rows (OND-160…OND-163; TC-OND-163, UAT): Resource Mapping — two releases ticked get one QE in one save, a
// row being hidden cannot be ticked; a contributor ticks only the rows they added. Saved to the mocked GitHub
// (e2e/fakeGitHub.mjs) at once, each changed row with a History entry. Synthetic data only; every step waits for what it
// needs, never for a time. BULK_SHOTS=<folder> saves the screenshots (1440 px, light, scale 2).
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const lead = 'lead@example.com', kim = 'kim@example.com'
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [lead]: ['Tool Owner'] }; return serializeAccess(value) }
const layout = () => JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { 'qe-releases': { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [lead] } } })
const releases = () => JSON.stringify({
  schema: 1, kind: 'on-demand-page', id: 'qe-releases', name: 'QE releases', description: 'Releases and their QE', keyPrefix: 'QER',
  columns: [{ id: 'c1', name: 'Release', type: 'text', options: [], required: true }, { id: 'c2', name: 'QE', type: 'text', options: [], required: false }],
  rows: [
    { id: 'r1', key: 'QER-261120-K7Q2', seq: 1, addedBy: 'ana@example.com', addedAt: '2026-11-20T08:00:00.000Z', cells: { c1: 'Example 1.0', c2: 'Alex Example' } },
    { id: 'r2', key: 'QER-261120-M3P4', seq: 2, addedBy: 'ana@example.com', addedAt: '2026-11-20T08:05:00.000Z', cells: { c1: 'Example 1.1', c2: 'Kim Example' } },
    { id: 'r3', key: 'QER-261120-N4Q5', seq: 3, addedBy: 'kim@example.com', addedAt: '2026-11-20T08:10:00.000Z', cells: { c1: 'Example 2.0', c2: 'ALEX EXAMPLE' } },
  ],
  insights: [],
})
const repository = () => fakeGitHub({ files: { 'access.json': policy(), 'menu-layout.json': layout(), 'on-demand/qe-releases.json': releases() } })
const shots = process.env.BULK_SHOTS

async function open(gh, work = lead) {
  const context = await app.browser.newContext({ viewport: { width: shots ? 1440 : 1300, height: 1000 }, deviceScaleFactor: shots ? 2 : 1 })
  await context.addInitScript((work) => {
    localStorage.setItem('demand-planning-setup-guide-v1', 'dismissed')
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', work)
  }, work)
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', gh.route)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  // The guide that opens when Azure DevOps cannot be read is closed whenever it shows.
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  await page.addLocatorHandler(guide, () => guide.getByRole('button', { name: 'Close', exact: true }).last().click())
  await page.goto(app.url)
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors }
}
const until = async (check, what) => { for (let i = 0; i < 400; i++) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } throw new Error(`Timed out waiting for ${what}`) }
async function shoot(page, name) {
  if (!shots) return
  mkdirSync(shots, { recursive: true })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.screenshot({ path: `${shots}/${name}-1440-light.png` })
}

test('TC-OND-163: Edit selected rows — the owner ticks two rows, sets the QE once, saved to Git with a History entry per row; a contributor ticks only their own rows, or every row once the owner allows it (TC-PGR-04)', async () => {
  const gh = repository()
  const { page, context, errors } = await open(gh)
  await navigate(page, 'QE releases')
  const row = (id) => page.locator('.od-panel table tbody tr', { hasText: id })
  await row('QER-0003').waitFor()
  assert.equal(await page.getByRole('button', { name: /^Edit selected rows/ }).count(), 0, 'shown once a row is ticked')
  await row('QER-0001').getByRole('checkbox', { name: 'Select QER-0001' }).check()
  await row('QER-0002').getByRole('checkbox', { name: 'Select QER-0002' }).check()
  await page.getByRole('button', { name: 'Edit selected rows (2)…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Change 2 rows' })
  await dialog.waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Save to Git' }).isDisabled(), true, 'nothing chosen yet')
  await dialog.getByRole('checkbox', { name: 'Change QE' }).check()
  await dialog.getByLabel('QE', { exact: true }).fill('Sam Example')
  await shoot(page, 'bulk-edit-dialog')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => (gh.read('on-demand/qe-releases.json') ?? '').includes('Changed with Edit selected rows'), 'the edit saved to Git')
  const saved = JSON.parse(gh.read('on-demand/qe-releases.json'))
  assert.deepEqual(saved.rows.map((entry) => entry.cells.c2), ['Sam Example', 'Sam Example', 'ALEX EXAMPLE'])
  assert.deepEqual(saved.rows.map((entry) => (entry.log ?? []).at(-1)?.comment ?? ''), ['Changed with Edit selected rows', 'Changed with Edit selected rows', ''])
  assert.equal(saved.rows[0].log.at(-1).by, lead)
  await row('QER-0002').filter({ hasText: 'Sam Example' }).waitFor()
  assert.equal(await page.getByRole('button', { name: /^Edit selected rows/ }).count(), 0, 'the selection is cleared after the save')
  await page.locator('.jobs-button').click()
  const jobs = page.getByRole('dialog', { name: 'Background jobs' })
  await jobs.getByText('Edit selected rows · QE releases').waitFor()
  assert.match(await text(jobs), /QE: 2 rows changed/)
  assert.deepEqual(errors, [])
  await context.close()

  // A contributor (Team Member, contributes by default, PGR-04): only the row they added can be ticked.
  const member = await open(gh, kim)
  await navigate(member.page, 'QE releases')
  const theirs = member.page.locator('.od-panel table tbody tr', { hasText: 'QER-0003' })
  await theirs.waitFor()
  assert.equal(await member.page.locator('.od-panel table tbody tr', { hasText: 'QER-0001' }).getByRole('checkbox').isDisabled(), true, 'another person\'s row')
  await theirs.getByRole('checkbox', { name: 'Select QER-0003' }).check()
  await member.page.getByRole('button', { name: 'Edit selected rows (1)…' }).waitFor()
  await shoot(member.page, 'bulk-edit-contributor')
  assert.deepEqual(member.errors, [])
  await member.context.close()

  // PGR-07: the owner lets contributors change every row (⋯ → Page rights…); then the contributor can tick any row.
  const owner = await open(gh)
  await navigate(owner.page, 'QE releases')
  await owner.page.locator('.od-panel table tbody tr', { hasText: 'QER-0003' }).waitFor()
  await (await menuOf(owner.page, 'page QE releases')).getByRole('menuitem', { name: 'Page rights…' }).click()
  const rights = owner.page.getByRole('dialog', { name: 'Who changes QE releases' })
  const shared = rights.getByRole('checkbox', { name: /Contributors can change every row/ })
  assert.equal(await shared.isChecked(), false, 'off by default')
  await shared.check()
  await shoot(owner.page, 'bulk-edit-shared-rows')
  await rights.getByRole('button', { name: 'Save to Git' }).click()
  await rights.waitFor({ state: 'detached' })
  await until(() => (gh.read('menu-layout.json') ?? '').includes('"sharedRows": true'), 'the setting saved to Git')
  await owner.context.close()
  const anyone = await open(gh, kim)
  await navigate(anyone.page, 'QE releases')
  const first = anyone.page.locator('.od-panel table tbody tr', { hasText: 'QER-0001' })
  await first.waitFor()
  await first.getByRole('checkbox', { name: 'Select QER-0001' }).check()
  assert.equal(await first.getByRole('button', { name: /^Edit row/ }).isDisabled(), false, 'and edit it one by one')
  assert.deepEqual(anyone.errors, [])
  await anyone.context.close()
})
