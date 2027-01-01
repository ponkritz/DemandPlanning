import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { emptyFile } from '../src/toolValidationsBasics.ts'
import { serializeToolValidations } from '../src/toolValidations.ts'

// The order of the menu groups and pages (PGB-44…PGB-47) against one mocked GitHub (e2e/fakeGitHub.mjs): the Tool Owner
// moves the built-in group My Work up and Pulse Check up in Data Insights — the sidebar follows at once and
// menu-layout.json keeps the order (TC-PGB-34, UAT); the tab pages of Tool Validations and of an added page are listed under
// their host, without ↑ ↓, and not in the menu (TC-PGB-37); a page renamed by someone else shows its new name in the menu
// and on Menu groups & pages without a reload (TC-PGB-38). MENU_ORDER_SHOTS=<folder> saves the screenshots.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const tool = 'tool.owner@example.com'
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [tool]: ['Tool Owner'] }; return serializeAccess(value) }
const pageFile = (id, name, extra = {}) => JSON.stringify({ schema: 1, kind: 'on-demand-page', id, name, description: '', keyPrefix: id.slice(0, 6).toUpperCase(), columns: [{ id: 'c1', name: 'Item', type: 'text' }], rows: [], ...extra })
const layout = () => JSON.stringify({ schema: 1, kind: 'menu-layout', groups: { 'g-quality': { name: 'Quality', order: 1, acceptsPages: true, owners: [] } }, pages: {
  'supplier-issues': { type: 'table', group: 'g-quality', order: 1, icon: '⚑', owners: [] },
  'supplier-notes': { type: 'table', group: 'g-quality', order: 2, icon: '▦', owners: [], hidden: true },
  audits: { type: 'table', group: 'g-quality', order: 3, icon: '▦', owners: [] },
  'tool-checks': { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [], hidden: true },
} })
const repository = () => fakeGitHub({ files: {
  'access.json': policy(), 'menu-layout.json': layout(),
  'on-demand/Supplier issues--supplier-issues.json': pageFile('supplier-issues', 'Supplier issues', { tabs: [{ id: 'supplier-notes', name: 'Notes' }] }),
  'on-demand/Supplier issues · Notes--supplier-notes.json': pageFile('supplier-notes', 'Supplier issues · Notes', { tabOf: 'supplier-issues' }),
  'on-demand/Audits--audits.json': pageFile('audits', 'Audits'),
  'on-demand/Tool checks--tool-checks.json': pageFile('tool-checks', 'Tool checks'),
  'tool-validations.json': serializeToolValidations({ ...emptyFile(), tabs: [{ pageId: 'tool-checks', name: 'Tool checks', kind: 'table' }] }),
} })

async function person(gh, email) {
  const context = await app.browser.newContext({ viewport: { width: 1400, height: process.env.MENU_ORDER_SHOTS ? 2600 : 1000 }, deviceScaleFactor: process.env.MENU_ORDER_SHOTS ? 2 : 1 })
  await context.clock.install()
  await context.addInitScript((work) => {
    localStorage.setItem('demand-planning-setup-guide-v1', 'dismissed')
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', work)
  }, email)
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', gh.route)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const slowdown = Number(process.env.E2E_CPU_SLOWDOWN ?? 1)
  if (slowdown > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slowdown })
  await page.goto(app.url)
  await page.locator('.sidebar nav').waitFor()
  return { page, context, errors }
}
const headings = (page) => page.locator('.sidebar nav .nav-section:not(.nav-home):not(.nav-pinned) button.nav-group').allInnerTexts()
const group = (page, name) => page.locator('.sidebar nav .nav-section', { has: page.locator('button.nav-group', { hasText: name.toUpperCase() }) })
const until = async (check, what) => { for (let i = 0; i < 400; i++) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } throw new Error(`Timed out waiting for ${what}`) }
const shot = async (page, name, locator) => { const folder = process.env.MENU_ORDER_SHOTS; if (!folder) return; mkdirSync(folder, { recursive: true }); await (locator ?? page).screenshot({ path: `${folder}/${name}.png` }) }
// The open-app check (GIT-18) runs every 5 minutes: the browser's clock is moved on until the locator shows.
async function checkUntil(page, locator) {
  for (let i = 0; i < 6; i++) {
    await page.clock.fastForward('05:01')
    if (await locator.waitFor({ timeout: 3000 }).then(() => true, () => false)) return
  }
  throw new Error('The open-app check never showed the change')
}

test('TC-PGB-34: the Tool Owner moves the built-in group My Work up and Pulse Check up in Data Insights — the sidebar follows at once, menu-layout.json keeps the order', async () => {
  const gh = repository()
  const { page, context, errors } = await person(gh, tool)
  const order = async () => (await headings(page)).map((entry) => entry.replace(/[▾▸]/g, '').trim().toLowerCase())
  assert.ok((await order()).indexOf('data insights') < (await order()).indexOf('my work'), 'default: Data insights before My work')
  await navigate(page, 'Pages & reports')
  const groups = page.locator('.pgb-groups')
  const up = groups.getByRole('button', { name: 'Move group My Work up' })
  await until(async () => !(await up.isDisabled()), 'the menu layout read from Git')
  assert.equal(await groups.getByRole('button', { name: 'Move group Data Insights up' }).isDisabled(), true, 'the first group cannot move up')
  assert.equal(await groups.getByRole('button', { name: 'Restore the default order' }).isDisabled(), true, 'nothing to restore yet')
  await shot(page, 'admin-groups-before', groups)
  await up.click()
  await until(async () => JSON.parse(gh.read('menu-layout.json')).groups['my-work']?.order === 1, 'the order saved to Git')
  const saved = JSON.parse(gh.read('menu-layout.json'))
  assert.deepEqual(Object.entries(saved.groups).sort(([, a], [, b]) => a.order - b.order).map(([id]) => id), ['my-work', 'data-insights', 'i-d-board', 'release-details', 'other-views', 'on-demand', 'g-quality', 'documentation', 'my-playground'])
  assert.equal(saved.groups['on-demand'].acceptsPages, true, 'On-Demand still accepts pages')
  assert.deepEqual(saved.pages['supplier-issues'], { type: 'table', group: 'g-quality', order: 1, icon: '⚑', owners: [] }, 'the pages untouched')
  await until(async () => /^1 My Work/.test(await text(groups.locator('tbody tr').first())), 'My Work first in the list')
  await until(async () => (await order()).indexOf('my work') < (await order()).indexOf('data insights'), 'My work above Data insights in the sidebar')
  assert.equal((await order()).at(-1).startsWith('admin'), true, 'Admin stays last')
  // Quality (a group of your own) moved up three places — past On-Demand and Other views (not in this sidebar: nothing
  // in them here) and Release Details — with three clicks in a row while the first save is held: none is lost (KB-390).
  const savedOrder = () => Object.entries(JSON.parse(gh.read('menu-layout.json')).groups).sort(([, a], [, b]) => a.order - b.order).map(([id]) => id)
  let release, held = 0
  const clicked = new Promise((resolve) => { release = resolve })
  await context.route('https://api.github.com/**/menu-layout.json*', async (route) => { if (route.request().method() === 'PUT') { held += 1; await clicked } await route.fallback() })
  for (let i = 0; i < 3; i++) await groups.getByRole('button', { name: 'Move group Quality up' }).click()
  await until(async () => held === 1, 'the first save under way')
  release()
  await until(async () => savedOrder().indexOf('g-quality') === 3, 'Quality three places up in Git')
  assert.deepEqual(savedOrder(), ['my-work', 'data-insights', 'i-d-board', 'g-quality', 'release-details', 'other-views', 'on-demand', 'documentation', 'my-playground'])
  await until(async () => { const now = await order(); return now.indexOf('quality') >= 0 && now.indexOf('quality') < now.indexOf('release details') }, 'Quality above Release Details in the sidebar')
  // Pulse Check up among the pages of the tool in Data Insights.
  const pages = page.locator('.pgb-pages')
  const pulseUp = pages.getByRole('button', { name: 'Move page Pulse Check up' })
  await until(async () => !(await pulseUp.isDisabled()), 'the save done')
  await pulseUp.click()
  await until(async () => /^∿ Pulse Check ⚖ Team Capacity/.test(await text(group(page, 'Data insights').locator('.nav-items').first())), 'Pulse Check above Team Capacity')
  assert.deepEqual(JSON.parse(gh.read('menu-layout.json')).groups['data-insights'].pageOrder.slice(0, 3), ['pulse', 'teamcapacity', 'pireview'])
  await shot(page, 'admin-groups-after', groups)
  await shot(page, 'sidebar-after', page.locator('.sidebar'))
  // Restore the default order: the built-in groups back in place, Quality after On-Demand.
  const restore = groups.getByRole('button', { name: 'Restore the default order' })
  await until(async () => !(await restore.isDisabled()), 'restore offered')
  await restore.click()
  await until(async () => { const now = await order(); return now.indexOf('data insights') < now.indexOf('my work') }, 'the default order back in the sidebar')
  const listed = async () => (await groups.locator('tbody tr td:nth-child(2)').allInnerTexts()).map((cell) => cell.trim())
  await until(async () => (await listed()).join() === 'Data Insights,My Work,I&D Board,Release Details,Other views,On-Demand,Quality,Documentation,My Playground', 'the default order in the list: Quality after On-Demand')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-37: the tab pages of Tool Validations and of an added page are listed under their host, without ↑ ↓, and stay out of the menu', async () => {
  const gh = repository()
  const { page, context, errors } = await person(gh, tool)
  await navigate(page, 'Pages & reports')
  const pages = page.locator('.pgb-pages')
  await pages.locator('tbody tr', { hasText: 'Tool checks' }).waitFor()
  const rowTexts = (await pages.locator('tbody tr').allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim())
  const at = (name) => rowTexts.findIndex((row) => row.includes(name))
  assert.match(rowTexts[at('Tool checks')], /^Release Details Tab 1 ▦ Tool checks Tab of Tool Validations/, 'listed in Release Details, as a tab of Tool Validations')
  assert.equal(at('Supplier issues · Notes'), at('Supplier issues') + 1, 'the tab right under its page')
  assert.match(rowTexts[at('Supplier issues · Notes')], /Tab 1 ▦ Supplier issues · Notes Tab of Supplier issues/)
  assert.equal(at('Audits'), at('Supplier issues · Notes') + 1)
  for (const name of ['Tool checks', 'Supplier issues · Notes']) assert.equal(await pages.getByRole('button', { name: `Move page ${name} up` }).count(), 0, `${name}: no ↑ ↓ (its order is its host's tabs)`)
  // Supplier issues ↓ moves past its tab: Audits comes first.
  const down = pages.getByRole('button', { name: 'Move page Supplier issues down' })
  await until(async () => !(await down.isDisabled()), 'the menu layout read from Git')
  await down.click()
  await until(async () => /Audits.*Supplier issues/.test(await text(group(page, 'Quality'))), 'Audits above Supplier issues in the menu')
  assert.doesNotMatch(await text(page.locator('.sidebar nav')), /Tool checks|Notes/, 'the tab pages are not menu entries')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-38: a page renamed by someone else shows its new name in the menu and on Menu groups & pages, without a reload', async () => {
  const gh = repository()
  const { page, context, errors } = await person(gh, tool)
  await page.evaluate(() => { window.__notReloaded = true })
  await navigate(page, 'Pages & reports')
  await page.locator('.pgb-pages tbody tr', { hasText: 'Audits' }).waitFor()
  // Another person renames Audits: its file moves with its name (OND-120), the menu layout is not changed.
  gh.put('on-demand/Audits--audits.json', null)
  gh.put('on-demand/Supplier audits--audits.json', pageFile('audits', 'Supplier audits'))
  await checkUntil(page, group(page, 'Quality').getByRole('button', { name: /Supplier audits/ }))
  await page.locator('.pgb-pages tbody tr', { hasText: 'Supplier audits' }).waitFor()
  assert.equal(await page.locator('.pgb-pages tbody tr', { hasText: /^\s*Quality\s+\d+\s+▦\s+Audits/ }).count(), 0, 'the old name is gone')
  assert.equal(await page.evaluate(() => window.__notReloaded), true, 'no full reload')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-39: Menu groups & pages open in menu order even with a remembered sort; sorted by another column, Sort by Order brings ↑ ↓ back (KB-363)', async () => {
  const gh = repository()
  const { page, context, errors } = await person(gh, tool)
  // The cause of KB-363: a sort kept from an earlier visit (the table's own view in this browser) disabled every ↑ ↓.
  await page.evaluate(() => {
    localStorage.setItem('demand-planning-table-layout-v1:pages-menu:groups', JSON.stringify({ sort: { id: 'pg-group', desc: false } }))
    localStorage.setItem('demand-planning-table-layout-v1:pages-menu:pages', JSON.stringify({ sort: { id: 'pp-page', desc: false }, groupBy: ['pp-group'] }))
  })
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await navigate(page, 'Pages & reports')
  const groups = page.locator('.pgb-groups'), pages = page.locator('.pgb-pages')
  const up = groups.getByRole('button', { name: 'Move group My Work up' })
  await until(async () => !(await up.isDisabled()), '↑ usable: the table opens in menu order')
  assert.equal(await groups.getByRole('button', { name: 'Sort by Order' }).count(), 0, 'not sorted, so no Sort by Order')
  assert.match(await text(groups.locator('tbody tr').first()), /^1 Data Insights/)
  // Sorted by Order (ascending) is the menu order: ↑ ↓ keep working.
  await groups.locator('thead').getByRole('button', { name: 'Order', exact: true }).click()
  assert.equal(await up.isDisabled(), false, 'Order ascending keeps ↑ ↓')
  // Sorted by Group: ↑ ↓ disabled, the reason and Sort by Order visible in the panel.
  await groups.locator('thead').getByRole('button', { name: 'Group', exact: true }).click()
  const back = groups.getByRole('button', { name: 'Sort by Order' })
  await back.waitFor()
  assert.equal(await up.isDisabled(), true)
  assert.match(await text(groups), /Sorted by another column/)
  await back.click()
  await back.waitFor({ state: 'detached' })
  assert.equal(await up.isDisabled(), false)
  // The page ↑ works too, and the sidebar follows.
  const pulseUp = pages.getByRole('button', { name: 'Move page Pulse Check up' })
  await until(async () => !(await pulseUp.isDisabled()), 'page ↑ usable')
  await pulseUp.click()
  await until(async () => JSON.parse(gh.read('menu-layout.json')).groups['data-insights']?.pageOrder?.indexOf('pulse') === 0, 'the page order saved to Git')
  await until(async () => /∿ Pulse Check ⚖ Team Capacity/.test(await text(group(page, 'Data insights').locator('.nav-items').first())), 'Pulse Check above Team Capacity in the sidebar')
  // After a reload the order is kept and the tables are still in menu order (the sort is not remembered).
  await groups.locator('thead').getByRole('button', { name: 'Group', exact: true }).click()
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await until(async () => /∿ Pulse Check ⚖ Team Capacity/.test(await text(group(page, 'Data insights').locator('.nav-items').first())), 'the order kept after a reload')
  await navigate(page, 'Pages & reports')
  await until(async () => !(await page.locator('.pgb-groups').getByRole('button', { name: 'Move group My Work up' }).isDisabled()), '↑ usable after a reload')
  assert.equal(await page.locator('.pgb-groups').getByRole('button', { name: 'Sort by Order' }).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-40: the Tool Owner moves PI Review into a group of their own, renames and hides pages of the tool — the sidebar follows; Restore the default pages puts them back', async () => {
  const gh = repository()
  const { page, context, errors } = await person(gh, tool)
  await navigate(page, 'Pages & reports')
  const pages = page.locator('.pgb-pages')
  const edit = pages.getByRole('button', { name: 'Edit page PI Review' })
  await until(async () => !(await edit.isDisabled()), 'the menu layout read from Git')
  await edit.click()
  let dialog = page.getByRole('dialog', { name: 'Edit PI Review' })
  await dialog.getByLabel('Group').selectOption({ label: 'Quality' })
  await dialog.getByLabel('Menu name').fill('PI Review (Scrum)')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(async () => JSON.parse(gh.read('menu-layout.json')).builtInPages?.pireview?.group === 'g-quality', 'the move saved to Git')
  assert.deepEqual(JSON.parse(gh.read('menu-layout.json')).builtInPages.pireview, { group: 'g-quality', name: 'PI Review (Scrum)' })
  await until(async () => /PI Review \(Scrum\)/.test(await text(group(page, 'Quality'))), 'PI Review in Quality in the sidebar, with its new name')
  assert.equal(/PI Review/.test(await text(group(page, 'Data insights'))), false, 'no longer in Data Insights')
  // Hide Documentation from the menu.
  const docs = pages.getByRole('button', { name: 'Edit page Tool Documentation' })
  await until(async () => !(await docs.isDisabled()), 'the save done')
  await docs.click()
  dialog = page.getByRole('dialog', { name: 'Edit Tool Documentation' })
  await dialog.getByLabel('Hide from the menu').check()
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(async () => !/Tool Documentation/.test(await text(page.locator('.sidebar nav'))), 'Documentation hidden from the menu')
  // The page opens with its menu name in the top bar.
  await group(page, 'Quality').locator('.nav-items button', { hasText: 'PI Review (Scrum)' }).click()
  await page.locator('header.topbar h1', { hasText: 'PI Review (Scrum)' }).waitFor()
  await navigate(page, 'Pages & reports')
  const restore = page.locator('.pgb-pages').getByRole('button', { name: 'Restore the default pages' })
  await until(async () => !(await restore.isDisabled()), 'restore offered')
  await restore.click()
  await until(async () => JSON.parse(gh.read('menu-layout.json')).builtInPages === undefined, 'the edits cleared in Git')
  await until(async () => /PI Review/.test(await text(group(page, 'Data insights'))) && /Tool Documentation/.test(await text(page.locator('.sidebar nav'))), 'back in Data Insights, Documentation shown')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-41: the Tool Owner removes Other views (no added page) from the menu after a confirmation and restores it; On-Demand with added pages cannot be removed', async () => {
  const gh = repository()
  const { page, context, errors } = await person(gh, tool)
  await navigate(page, 'Pages & reports')
  const groups = page.locator('.pgb-groups')
  const onDemand = groups.getByRole('button', { name: 'Remove group On-Demand' })
  await until(async () => (await groups.getByRole('button', { name: 'Remove group Other views' }).count()) > 0 && !(await groups.getByRole('button', { name: 'Move group My Work up' }).isDisabled()), 'the menu layout read from Git')
  assert.equal(await onDemand.isDisabled(), true, 'On-Demand holds an added page')
  assert.match(await onDemand.getAttribute('title'), /Move or remove its \d+ pages? first/)
  await groups.getByRole('button', { name: 'Remove group Other views' }).click()
  const dialog = page.getByRole('dialog', { name: 'Remove the group' })
  assert.match(await text(dialog), /Admin → Streams/)
  await dialog.getByRole('button', { name: 'Remove group' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(async () => JSON.parse(gh.read('menu-layout.json')).groups['other-views']?.removed === true, 'removed in Git')
  const row = groups.locator('tbody tr', { hasText: 'Other views' })
  await until(async () => /Removed from the menu/.test(await text(row)), 'listed as removed')
  await row.getByRole('button', { name: 'Restore group Other views' }).click()
  await until(async () => JSON.parse(gh.read('menu-layout.json')).groups['other-views']?.removed === undefined, 'restored in Git')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-PGB-49: added pages of a group that is gone show under Data Insights and open from there', async () => {
  const gh = repository(), file = JSON.parse(layout())
  file.pages.audits.group = 'data-governance'; file.pages['supplier-issues'].group = 'g-removed'
  gh.put('menu-layout.json', JSON.stringify(file))
  const { page, context, errors } = await person(gh, tool)
  const insights = group(page, 'Data insights')
  await insights.getByRole('button', { name: /Audits$/ }).waitFor()
  await insights.getByRole('button', { name: /Supplier issues$/ }).waitFor()
  assert.doesNotMatch(await text(group(page, 'Documentation')), /Audits/)
  await insights.getByRole('button', { name: /Audits$/ }).click()
  await page.locator('header.topbar h1', { hasText: 'Audits' }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()
})
