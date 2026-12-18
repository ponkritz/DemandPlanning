import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { navigate, openPage, startApp } from './helpers.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// TC-NAV-60 (PGB-40, NAV-60, NAV-61): a Tool Owner starts ＋ Add page… on Home — Show a button on Home is ticked — and
// adds a page with its own button label; Home's Quick links show the button and it opens the page; unticked in Edit page,
// the button is gone. A person whose role does not open On-Demand pages sees no button. Synthetic data, a mocked GitHub;
// every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const owner = 'tool.owner@example.com', outsider = 'viewer@example.com'
const conq = { schema: 1, kind: 'on-demand-page', id: 'conq', name: 'CoNQ', description: 'Cost of Non-Quality', keyPrefix: 'CONQ', columns: [{ id: 'c1', name: 'Category', type: 'text' }], rows: [] }
// access.json: the Tool Owner by email; everyone else a Team Member without the On-Demand area.
function policy() {
  const value = defaultPolicy(); value.defaultRole = 'Team Member'
  value.roles['Team Member'].areas = value.roles['Team Member'].areas.filter((area) => area !== 'ondemand')
  value.members = { [owner]: ['Tool Owner'] }
  return serializeAccess(value)
}
const signIn = (email) => {
  localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
  localStorage.setItem('demand-planning-git-token-v1', 'test-token')
  localStorage.setItem('demand-planning-work-email-v1', email)
}
// The data repository: files by path (text), every write recorded; read(path) resolves once the app has read that file.
async function mockGitHub(context, files) {
  const writes = [], waiting = new Map()
  const read = (path) => { if (!waiting.has(path)) { let done; waiting.set(path, { promise: new Promise((resolve) => { done = resolve }), done }) } return waiting.get(path) }
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await context.route('https://api.github.com/**', (route) => {
    const request = route.request(), url = new URL(request.url())
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (/^\/repos\/[^/]+\/[^/]+\/branches\/[^/]+$/.test(url.pathname)) return json({ name: 'main' })
    if (url.pathname === '/repos/example/storage') return json({ permissions: { push: true } })
    if (url.pathname === '/repos/example/storage/commits') return json([])
    const match = /^\/repos\/example\/storage\/contents\/(.*)$/.exec(url.pathname)
    if (!match) return json({ message: 'Not Found' }, 404)
    const path = decodeURIComponent(match[1])
    if (request.method() === 'PUT') {
      if (path === '.demand-planning-write-check') return json({ message: 'Invalid request' }, 422)
      const body = JSON.parse(request.postData())
      files[path] = Buffer.from(body.content, 'base64').toString()
      writes.push({ path, data: JSON.parse(files[path]) })
      return json({ content: { sha: `v${writes.length}` }, commit: { html_url: `https://github.com/example/storage/commit/v${writes.length}` } })
    }
    if (request.method() === 'GET') read(path).done()
    const folder = Object.keys(files).filter((file) => file.startsWith(`${path}/`))
    if (folder.length) return json(folder.map((file) => ({ type: 'file', name: file.slice(path.length + 1), path: file, sha: `s${files[file].length}` })))
    if (files[path] != null) return json({ type: 'file', encoding: 'base64', content: Buffer.from(files[path]).toString('base64'), sha: `s${files[path].length}` })
    return json({ message: 'Not Found' }, 404)
  })
  return { writes, read: (path) => read(path).promise }
}
async function open(email, files) {
  const { page, context } = await openPage(app, { init: signIn, initArg: email })
  const { writes, read } = await mockGitHub(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  return { page, context, writes, read }
}
const goHome = async (page) => { await page.locator('.sidebar nav button', { hasText: 'Home' }).first().click(); await page.getByRole('listitem', { name: 'My Work' }).waitFor() }
const lastLayout = (writes) => writes.filter((write) => write.path === 'menu-layout.json').at(-1)?.data

test('TC-NAV-60: a page added from Home with Show a button on Home gets a button in Home’s head next to Record Risk; unticked, the button is gone; no button for a person who may not open the page; the button adds a row in the page’s own form', async () => {
  const files = { 'access.json': policy(), 'on-demand/conq.json': JSON.stringify(conq) }
  const { page, context, writes } = await open(owner, files)
  await goHome(page)
  assert.equal(await page.getByRole('listitem', { name: 'Quick links' }).count(), 0, 'no Home buttons yet')
  // NAV-61: ＋ Add page… on Home — Show a button on Home ticked; the label is empty (the page name).
  await page.locator('.home-head-actions').getByRole('button', { name: '＋ Add page…' }).click()
  const add = page.getByRole('dialog', { name: 'Add a page' })
  const show = add.getByRole('checkbox', { name: /^Show a button on Home/ })
  assert.equal(await show.isChecked(), true, 'ticked when started from Home')
  await add.getByRole('checkbox', { name: 'Table (Build your own)' }).check()
  await add.getByLabel('Page name', { exact: true }).fill('Supplier issues')
  assert.equal(await add.getByLabel('Button label').getAttribute('placeholder'), 'Supplier issues')
  await add.getByLabel('Button label').fill('Suppliers')
  await add.getByRole('button', { name: 'Add page' }).click()
  await add.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Supplier issues' }).waitFor()
  let placed = lastLayout(writes)?.pages?.['supplier-issues']
  assert.equal(placed?.home, true)
  assert.equal(placed?.homeLabel, 'Suppliers')

  // NAV-62: the button in Home's head, next to the Record buttons; no Quick links tile any more.
  await goHome(page)
  await page.locator('.home-head-actions').getByRole('button', { name: '＋ Suppliers' }).waitFor()
  assert.equal(await page.getByRole('listitem', { name: 'Quick links' }).count(), 0, 'NAV-62: no Quick links tile')

  // Edit page: untick Show a button on Home → no Quick links.
  await navigate(page, 'Pages & reports')
  await page.locator('.pgb-pages').getByRole('button', { name: 'Edit page Supplier issues', exact: true }).click()
  const edit = page.getByRole('dialog', { name: 'Edit the page' })
  const editShow = edit.getByRole('checkbox', { name: /^Show a button on Home/ })
  assert.equal(await editShow.isChecked(), true)
  assert.equal(await edit.getByLabel('Button label').inputValue(), 'Suppliers')
  await editShow.uncheck()
  await edit.getByRole('button', { name: 'Save to Git' }).click()
  await edit.waitFor({ state: 'detached' })
  placed = lastLayout(writes).pages['supplier-issues']
  assert.equal(placed.home, undefined)
  assert.equal(placed.homeLabel, undefined)
  await goHome(page)
  assert.equal(await page.locator('.home-head-actions').getByRole('button', { name: '＋ Suppliers' }).count(), 0, 'unticked: the button is gone')
  await context.close()

  // A person whose role does not open On-Demand pages: no button, no ＋ Add page… on Home.
  files['menu-layout.json'] = JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { conq: { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [], home: true } } })
  const other = await open(outsider, files)
  // The roles and the menu layout (with the button) are read before Home is checked.
  await Promise.all([other.read('access.json'), other.read('menu-layout.json')])
  await goHome(other.page)
  assert.equal(await other.page.locator('.home-head-actions').getByRole('button', { name: '＋ CoNQ' }).count(), 0)
  assert.equal(await other.page.locator('.home-head-actions').getByRole('button', { name: '＋ Add page…' }).count(), 0)
  await other.context.close()
  // The Tool Owner sees the same layout's button.
  const again = await open(owner, files)
  await goHome(again.page)
  // NAV-62: ＋ CoNQ opens CoNQ's own row form on Home (a new row, for editing); Save to Git adds the row, Home stays.
  // KB-347: the button is readable — its text colour differs from its own background (the light theme showed white on white).
  const colours = await again.page.locator('.home-head-actions').getByRole('button', { name: '＋ CoNQ' }).evaluate((button) => { const style = getComputedStyle(button); return [style.color, style.backgroundColor] })
  assert.notEqual(colours[0], colours[1], `text ${colours[0]} on ${colours[1]}`)
  assert.notEqual(colours[1], 'rgba(0, 0, 0, 0)', 'a background of its own')
  await again.page.locator('.home-head-actions').getByRole('button', { name: '＋ CoNQ' }).click()
  const drawer = again.page.locator('aside.drawer[role="dialog"]', { has: again.page.getByRole('heading', { name: 'New row', exact: true }) })
  await drawer.getByLabel('Category').fill('Scrap')
  await drawer.getByRole('button', { name: 'Save to Git' }).click()
  await drawer.waitFor({ state: 'detached' })
  for (const end = Date.now() + 60000; !JSON.parse(files['on-demand/conq.json']).rows?.length && Date.now() < end;) await new Promise((resolve) => setTimeout(resolve, 50))
  assert.deepEqual(JSON.parse(files['on-demand/conq.json']).rows.map((row) => row.cells.c1), ['Scrap'])
  await again.page.getByRole('listitem', { name: 'My Work' }).waitFor()
  await again.context.close()
})
