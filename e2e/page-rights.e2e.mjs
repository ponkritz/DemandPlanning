import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, startApp } from './helpers.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// TC-PGR-03 (PGR-01…PGR-05): the rights of an On-Demand page are set on the page. A Team Member (no On-Demand role rights)
// contributes by default — adds a row, edits the row they added, cannot edit a row someone else added, cannot change many
// rows at once or the page's rights; the page's owner sets "Only the owners" in ⋯ → Page rights…, saved to
// menu-layout.json, after which the Team Member only views. Synthetic data, a mocked GitHub; every step waits for what it
// needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const ana = 'ana.owner@example.com', tom = 'tom.member@example.com'
const at = '2026-12-01T09:00:00.000Z'
const conq = { schema: 1, kind: 'on-demand-page', id: 'conq', name: 'CoNQ', description: 'Cost of Non-Quality', keyPrefix: 'CONQ', columns: [{ id: 'c1', name: 'Category', type: 'text' }], rows: [
  { id: 'r-tom', key: 'CONQ-1', seq: 1, addedBy: tom, addedAt: at, cells: { c1: 'Rework' } },
  { id: 'r-ana', key: 'CONQ-2', seq: 2, addedBy: ana, addedAt: at, cells: { c1: 'Scrap' } },
] }
// access.json: everyone a Team Member (sees On-Demand pages; neither "Set up On-Demand pages" nor "Edit On-Demand data").
function policy() { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = {}; return serializeAccess(value) }
const layout = (page) => JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { conq: { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [ana], ...page } } })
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
  const { page, context, errors } = await openPage(app, { init: signIn, initArg: email })
  const { writes, read } = await mockGitHub(context, files)
  await page.reload()
  await page.locator('.sidebar nav').waitFor()
  await Promise.all([read('access.json'), read('menu-layout.json')])
  await page.locator('.sidebar nav button', { hasText: 'CoNQ' }).first().click()
  await page.locator('tbody tr', { hasText: 'Scrap' }).waitFor()
  return { page, context, writes, errors }
}
const lastLayout = (writes) => writes.filter((write) => write.path === 'menu-layout.json').at(-1)?.data
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

test('TC-PGR-03: a Team Member contributes by default and edits only the rows they added; the owner sets "Only the owners" in Page rights…, and then the Team Member views only', async () => {
  const files = { 'access.json': policy(), 'on-demand/conq.json': JSON.stringify(conq), 'menu-layout.json': layout({}) }
  const member = await open(tom, files)
  const editOf = (text) => member.page.locator('tbody tr', { hasText: text }).getByRole('button', { name: /^Edit row / })
  assert.equal(await editOf('Rework').isDisabled(), false, 'their own row: Edit')
  assert.equal(await editOf('Scrap').isDisabled(), true, 'a row someone else added: no Edit')
  assert.match(await editOf('Scrap').getAttribute('title'), /You can change the rows you added; this row was added by ana\.owner@example\.com/)
  assert.equal(await member.page.getByRole('button', { name: '＋ Add row' }).isDisabled(), false, 'a contributor adds rows')
  await member.page.getByRole('button', { name: 'More actions: page CoNQ' }).click()
  assert.equal(await member.page.getByRole('menuitem', { name: 'Page rights…' }).isDisabled(), true, 'only the owners set the rights')
  assert.equal(await member.page.getByRole('menuitem', { name: 'Upload Excel…' }).isDisabled(), true, 'changing many rows: the owners')
  await member.page.keyboard.press('Escape')
  assert.deepEqual(member.errors, [])
  await member.context.close()

  // The owner: ⋯ → Page rights… → Only the owners → Save to Git.
  const owner = await open(ana, files)
  assert.equal(await owner.page.locator('tbody tr', { hasText: 'Rework' }).getByRole('button', { name: /^Edit row / }).isDisabled(), false, 'the owner edits anyone\'s row')
  await owner.page.getByRole('button', { name: 'More actions: page CoNQ' }).click()
  await owner.page.getByRole('menuitem', { name: 'Page rights…' }).click()
  const rights = owner.page.getByRole('dialog', { name: 'Who changes CoNQ' })
  await rights.getByRole('radio', { name: /^Only the owners/ }).check()
  await rights.getByRole('button', { name: 'Save to Git' }).click()
  await rights.waitFor({ state: 'detached' })
  await until(() => lastLayout(owner.writes)?.pages.conq.contribute === 'owners', 'menu-layout.json saved with Only the owners')
  assert.deepEqual(lastLayout(owner.writes).pages.conq.owners, [ana])
  assert.deepEqual(owner.errors, [])
  await owner.context.close()

  // The Team Member again: views only.
  const viewer = await open(tom, files)
  const add = viewer.page.getByRole('button', { name: '＋ Add row' })
  assert.equal(await add.isDisabled(), true)
  assert.match(await add.getAttribute('title'), /Only the owners of CoNQ add rows here/)
  assert.equal(await viewer.page.locator('tbody tr', { hasText: 'Rework' }).getByRole('button', { name: /^Edit row / }).isDisabled(), true, 'not even their own row any more')
  assert.deepEqual(viewer.errors, [])
  await viewer.context.close()
})
