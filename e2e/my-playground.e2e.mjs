import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, profileItem, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// TC-PGB-48 (UAT): My Playground (PGB-90…PGB-97) against one mocked GitHub (e2e/fakeGitHub.mjs) shared by two browsers.
// Ana's My view (SET-17, in her browser) moves into My Playground on the first start and the My views section is gone;
// she adds a page of her own with ＋ Add page, reloads and still sees it; Ben (a Tool Owner) never sees her pages — not
// in his menu, not in Menu groups & pages, where My Playground is a built-in group without Remove. Synthetic data only;
// every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const ana = 'ana@example.com', ben = 'ben.tool@example.com'
const profilesKey = 'demand-planning-azure-connection-profiles-v1'
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [ben]: ['Tool Owner'] }; return serializeAccess(value) }
const myView = { id: 'my-0a1b2c3d4e5f', url: 'https://dev.azure.com/example/Project', reason: 'My open bugs', viewName: 'My open bugs', role: 'reference', showInMenu: true, mine: true, token: '', query: "SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'Bug' AND [System.State] <> 'Closed'" }
const until = async (check, what) => { for (let i = 0; i < 1200; i++) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } throw new Error(`Timed out waiting for ${what}`) }
const playground = (page) => page.locator('.sidebar nav .nav-section', { has: page.locator('button.nav-group', { hasText: /MY PLAYGROUND/i }) })

async function person(gh, email, profiles = []) {
  const context = await app.browser.newContext({ viewport: { width: 1400, height: 1000 } })
  await context.addInitScript(({ work, list, key }) => {
    localStorage.setItem('demand-planning-setup-guide-v1', 'dismissed')
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', work)
    // The views of this browser, set once (a reload keeps what the app changed).
    if (list.length && !sessionStorage.getItem('seeded')) { localStorage.setItem(key, JSON.stringify(list)); sessionStorage.setItem('seeded', '1') }
  }, { work: email, list: profiles, key: profilesKey })
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', gh.route)
  const page = await context.newPage()
  const errors = [], urls = []
  context.on('request', (request) => urls.push(decodeURIComponent(request.url())))
  page.on('pageerror', (error) => errors.push(error.message))
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  await page.goto(app.url)
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors, urls }
}
const fileOf = (gh, email) => { const raw = gh.read(`my-playground/${email}.json`); return raw ? JSON.parse(raw) : null }
const absent = (value) => value == null
// PLAYGROUND_SHOTS=<folder> saves the screenshots.
const shot = async (locator, name) => { const folder = process.env.PLAYGROUND_SHOTS; if (!folder) return; mkdirSync(folder, { recursive: true }); await locator.screenshot({ path: `${folder}/${name}.png` }) }

test('TC-PGB-48: My views move into My Playground; a page of your own is added, kept after a reload and never seen by anyone else', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const first = await person(gh, ana, [myView])
  const { page } = first
  // 1. The move: the view becomes a private Table (Query) page in Ana's own file, then leaves this browser.
  await until(() => Boolean(fileOf(gh, ana)?.pages?.length), 'the My view written to my-playground/ana@example.com.json')
  const file = fileOf(gh, ana)
  assert.deepEqual(file.pages.map((entry) => [entry.name, entry.source?.wiql?.project]), [['My open bugs', 'Project']])
  assert.match(file.pages[0].source.wiql.text, /\[System\.WorkItemType\] = 'Bug'/, 'the same query')
  assert.deepEqual(file.migrated, [myView.id], 'the marker: moved once')
  await until(async () => !(await page.evaluate((key) => localStorage.getItem(key) ?? '', profilesKey)).includes(myView.id), 'the old view deleted here after the write')
  await playground(page).getByRole('button', { name: /My open bugs/ }).waitFor()
  assert.ok(absent(gh.read('menu-layout.json')), 'nothing written to the shared menu')
  // The My views section is gone from My settings.
  await profileItem(page, 'My settings')
  const sections = page.getByRole('tablist', { name: 'Sections' })
  await sections.getByRole('tab', { name: 'Connections' }).waitFor()
  assert.equal(await sections.getByRole('tab', { name: 'My views' }).count(), 0)

  // 2. ＋ Add page in My Playground: a Table of her own rows.
  await playground(page).getByRole('button', { name: /Add page/ }).click()
  const add = page.getByRole('dialog', { name: 'Add a page to My Playground' })
  assert.match(await text(add), /only you see it/)
  assert.equal(await add.getByLabel('Page co-owners').count(), 0, 'no co-owners on a page of your own')
  await add.getByRole('checkbox', { name: 'Table (Build your own)' }).check()
  await add.getByLabel('Page name', { exact: true }).fill('Supplier notes')
  await shot(add, 'add-page')
  await add.getByRole('button', { name: 'Add page' }).click()
  await add.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Supplier notes' }).waitFor()
  await until(() => fileOf(gh, ana)?.pages?.some((entry) => entry.name === 'Supplier notes'), 'the page saved to her own file')
  assert.ok(absent(gh.read('menu-layout.json')), 'still nothing in the shared menu')
  assert.equal(Object.keys(gh.files()).some((path) => path.startsWith('on-demand/')), false, 'no shared page file')
  assert.equal(fileOf(gh, ana).pages.length, 2, 'the moved view is not added twice')

  // 3. Reload: both pages are still there, read from Git; the view is not moved again.
  const writes = gh.writes.length
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await playground(page).getByRole('button', { name: /Supplier notes/ }).waitFor()
  await playground(page).getByRole('button', { name: /My open bugs/ }).waitFor()
  await playground(page).getByRole('button', { name: /Supplier notes/ }).click()
  await page.locator('header.topbar h1', { hasText: 'Supplier notes' }).waitFor()
  assert.equal(gh.writes.length, writes, 'nothing written by the reload')
  await shot(page, 'page-after-reload')
  assert.deepEqual(first.errors, [])

  // 4. Ben, a Tool Owner on another computer: no page of Ana's anywhere; My Playground is built-in, cannot be removed.
  const second = await person(gh, ben)
  await playground(second.page).getByRole('button', { name: /Add page/ }).waitFor()
  assert.doesNotMatch(await text(second.page.locator('.sidebar nav')), /Supplier notes|My open bugs/)
  await navigate(second.page, 'Pages & reports')
  const groups = second.page.locator('.pgb-groups')
  const row = groups.locator('tbody tr', { hasText: 'My Playground' })
  await row.waitFor()
  assert.match(await text(row), /Built-in.*Private pages: only each person sees theirs/)
  await shot(groups, 'admin-groups')
  await shot(second.page.locator('.sidebar'), 'other-person-sidebar')
  assert.equal(await groups.getByRole('button', { name: 'Remove group My Playground' }).count(), 0, 'not removable')
  await until(async () => !(await groups.getByRole('button', { name: 'Move group My Playground up' }).isDisabled()), 'the menu layout read')
  assert.doesNotMatch(await text(second.page.locator('.pgb-pages')), /Supplier notes|My open bugs/)
  assert.equal(second.urls.some((url) => url.includes(`my-playground/${ana}`)), false, 'Ben’s app never reads Ana’s file')
  assert.deepEqual(second.errors, [])
  await first.context.close(); await second.context.close()
})
