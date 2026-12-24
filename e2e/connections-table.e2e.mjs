import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, openPage, profileItem, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

// TC-CON-166 (CON-258): the connections table of Admin → Streams, and Get started with the same rows in the same order.
// Synthetic hosts and data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const base = 'https://tfs.example.invalid/tfs/Coll'
const views = [
  { id: 'tw', url: 'https://dev.azure.com/example-org/Example/_backlogs/backlog/Example%20Team/Epics', reason: 'Time Writing', viewName: 'Time Writing', role: 'time-tracking', showInMenu: true },
  { id: 'dp', url: `${base}/Project`, baseUrl: base, reason: 'DP', viewName: 'DP', role: 'release-source', showInMenu: true, query: 'SELECT [System.Id] FROM WorkItems WHERE [System.Id] > 0' },
]

test('TC-CON-166: a Tool Owner names, orders and explains the connections; Get started shows the same rows in the same order', async () => {
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles('Tool Owner'), 'azure-views.json': JSON.stringify({ schema: 1, kind: 'azure-devops-views', views }) } })
  const { page, context, errors } = await openPage(app, { roles: true, init: () => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route(`${base}/**`, (route) => route.abort())
  await context.route('https://dev.azure.com/**', (route) => route.abort())
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  // The fetch at start has no token: Get started opens with the reason (NAV-41).
  const guide = page.getByRole('dialog', { name: 'Get started', exact: true })
  await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await guide.waitFor({ state: 'detached' })
  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connections' }).click()
  const table = page.locator('.connection-panel table').first()
  const names = async () => (await table.locator('tbody tr td:first-child strong').allInnerTexts()).map((name) => name.trim())
  await table.getByText('tfs.example.invalid/tfs/Coll', { exact: true }).first().waitFor()
  assert.deepEqual(await names(), ['Git storage', 'Azure DevOps · Time Writing', 'tfs.example.invalid/tfs/Coll'])

  // CON-261: the Tool Owner edits the address in the same pop-up, and says whether it is Mandatory. A token is refused.
  await page.getByRole('button', { name: 'Edit tfs.example.invalid/tfs/Coll' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit tfs.example.invalid/tfs/Coll' })
  assert.equal(await edit.getByLabel(/^Organization/).isDisabled(), false)
  await edit.getByLabel('Get started').selectOption('yes')
  await edit.getByLabel(/^Name/).fill('Release server')
  await edit.getByLabel(/^Instructions/).fill(`My token ghp_${'a1'.repeat(20)}`)
  await edit.getByRole('button', { name: 'Save connection' }).click()
  await edit.getByText(/looks like a GitHub token/).waitFor()
  await edit.getByLabel(/^Instructions/).fill('Connect the VPN.\nThen ask Ana Costa for access.')
  await edit.getByRole('button', { name: 'Save connection' }).click()
  await edit.waitFor({ state: 'detached' })

  await page.getByRole('button', { name: '＋ Add connection…' }).click()
  const add = page.getByRole('dialog', { name: 'Add connection' })
  await add.getByLabel(/^Name/).fill('Test lab')
  await add.getByLabel(/^Organization/).fill('lab-org')
  await add.getByRole('button', { name: 'Add connection' }).click()
  await add.waitFor({ state: 'detached' })
  const act = async (name, item) => { await page.getByRole('button', { name: `More actions: ${name}` }).click(); return page.getByRole('menuitem', { name: item }) }
  for (let at = 0; at < 2; at++) await (await act('Test lab', 'Move up')).click()
  const order = ['Git storage', 'Test lab', 'Azure DevOps · Time Writing', 'Release server']
  await table.locator('tbody tr').nth(1).getByText('Test lab').waitFor()
  assert.deepEqual(await names(), order)
  const removal = await act('Release server', 'Remove from the list…')
  assert.equal(await removal.isDisabled(), true, 'a server in use stays')
  await page.keyboard.press('Escape')
  await removal.waitFor({ state: 'detached' })
  assert.match(await text(table.locator('tbody tr', { hasText: 'Release server' })), /Mandatory/)
  assert.match(await text(table.locator('tbody tr', { hasText: 'Test lab' })), /Optional/)
  // CON-260: at 1,440 px the token fields and the actions are in view, without scrolling sideways.
  await page.setViewportSize({ width: 1440, height: 1000 })
  // The layout with a long list of streams and a long repository name (written into the page: only the layout counts here).
  await table.evaluate((element) => { [...element.querySelectorAll('.connection-uses')].at(-1).textContent = 'CP_Release, Content, CP, IOCC, DP, Service Platform copy, Signed documents, Tool List'; element.querySelector('tbody small').textContent = 'example-organization/Example_DemandPlanningStorage · main' })
  const wide = await page.locator('.connections-table .data-table-scroll').evaluate((box) => box.scrollWidth - box.clientWidth)
  assert.ok(wide <= 1, `nothing cut off at the right (${wide} px)`)
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

  // Shared with everyone in the setup links; no token in the file.
  // NAV-102: the pop-up is switched off for everyone.
  await page.getByLabel(/^Get started opens by itself/).uncheck()
  await page.getByRole('button', { name: 'Save to Git' }).first().click()
  await page.locator('.git-bar').first().waitFor({ state: 'detached' })
  assert.match(gh.files()['setup/setup-links.json'] ?? gh.files()['planning-data.json'], /"guideOff": ?true/)

  await page.getByRole('button', { name: /^Setup ·/ }).click()
  await guide.waitFor()
  assert.match(await text(guide), /OF 4 REQUIRED STEPS DONE/, 'Git storage, Time Writing, the mandatory server and the fetch')
  const steps = await guide.locator('.setup-step-head strong').evaluateAll((list) => list.map((entry) => entry.firstChild.textContent))
  assert.deepEqual(steps, [...order, 'Fetch data', 'Region and role'])
  assert.match(await text(guide), /Connect the VPN\.\s+Then ask Ana Costa for access\./)
  // The next start: no pop-up although steps are open and the fetch has no token; the Setup button still opens it.
  await page.reload()
  await page.getByRole('button', { name: /^Setup ·/ }).waitFor()
  await page.getByRole('button', { name: /to check$/ }).waitFor()
  assert.equal(await guide.count(), 0)
  await page.getByRole('button', { name: /^Setup ·/ }).click()
  await guide.waitFor()
  assert.deepEqual(errors.filter((entry) => !/ERR_FAILED|Failed to load/.test(entry)), [])
  await context.close()
})
