import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cachedRoles, navigate, openPage, openSection, profileItem, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'

// TC-FET-16 (FET-29): the on-premises streams are fetched at start in the web app. TC-CON-165 (CON-257): the address of a
// server is changed once for its connections. TC-GIT-62 (GIT-67), TC-GIT-63 (GIT-68): the section Git history. TC-NAV-66 (NAV-100): no Snapshots. Synthetic hosts and data only;
// every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const oldBase = 'https://old.example.invalid/tfs/Coll', newBase = 'https://new.example.invalid/tfs/Coll', awayBase = 'https://away.example.invalid/tfs/Coll'
const query = 'SELECT [System.Id], [System.Title] FROM WorkItems WHERE [System.Id] > 0'
const stream = (id, name, base) => ({ id, url: `${base}/Project`, baseUrl: base, reason: name, viewName: name, role: 'release-source', showInMenu: true, query })
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
// An on-premises server that answers a web page: no work items, and the PAT of every request noted.
const server = (seen) => (route) => {
  const request = route.request()
  if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
  seen.push(Buffer.from(String(request.headers().authorization ?? '').replace('Basic ', ''), 'base64').toString())
  return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(/\/fields/.test(request.url()) ? { value: [] } : { workItems: [], columns: [] }) })
}
async function open(views, pats, role = 'Tool Owner', history = [], email = '') {
  const gh = fakeGitHub({ files: { 'access.json': cachedRoles(role), 'azure-views.json': JSON.stringify({ schema: 1, kind: 'azure-devops-views', views }) } })
  const seen = { old: [], fresh: [], away: 0 }
  const opened = await openPage(app, { roles: true, init: ({ pats: saved, email: own }) => {
    if (localStorage.getItem('demand-planning-server-pats-v1')) return
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    if (own) localStorage.setItem('demand-planning-work-email-v1', own)
    localStorage.setItem('demand-planning-server-pats-v1', JSON.stringify(saved))
  }, initArg: { pats, email } })
  await opened.context.route('https://api.github.com/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/repos/example/storage/commits' && Number(url.searchParams.get('per_page')) === 100 && history.length) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(history.filter((entry) => !url.searchParams.get('path') || entry.path === url.searchParams.get('path'))) })
    return gh.route(route)
  })
  await opened.context.route(`${oldBase}/**`, server(seen.old))
  await opened.context.route(`${newBase}/**`, server(seen.fresh))
  await opened.context.route(`${awayBase}/**`, (route) => { seen.away++; return route.abort() })
  await opened.page.reload()
  await opened.page.locator('.sidebar nav').waitFor()
  return { ...opened, gh, seen }
}
const until = async (check, what) => { for (let at = 0; at < 600; at++) { if (await check()) return; await new Promise((done) => setTimeout(done, 100)) } assert.fail(`waited for ${what}`) }

test('TC-FET-16: at start the on-premises streams are fetched in the web app; a server not reached is named and is no failure', async () => {
  const { page, context, seen, errors } = await open([stream('dp-view', 'DP', oldBase), stream('cp-view', 'Content', awayBase), stream('io-view', 'IOCC', awayBase)], { [oldBase.toLowerCase()]: 'old-pat', [awayBase.toLowerCase()]: 'away-pat' })
  await page.locator('.jobs-button').click()
  const jobs = page.getByRole('dialog', { name: 'Background jobs' })
  await jobs.getByText('Fetch on-premises streams at start').first().waitFor()
  await jobs.getByText(/1 of 1 connection fetched and saved\. Not reached: away\.example\.invalid \(VPN\?\)/).first().waitFor()
  assert.ok(seen.old.length > 0 && seen.old.every((pat) => pat === ':old-pat'), 'read with the PAT of that server')
  assert.ok(seen.away > 0, 'the other server was asked')
  assert.deepEqual(errors.filter((entry) => !/ERR_FAILED|Failed to load/.test(entry)), [])
  await context.close()
})

test('TC-CON-165: Edit… changes a server’s address once for its connections, with a new PAT, and shares the stream mapping', async () => {
  const { page, context, gh, seen } = await open([stream('dp-view', 'DP', oldBase), stream('io-view', 'IOCC', oldBase)], { [oldBase.toLowerCase()]: 'old-pat' })
  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connections' }).click()
  // CON-261: Edit… holds the address too; a changed one asks for its token and names what will read from it.
  await page.getByRole('button', { name: /^Edit old\.example\.invalid/ }).click()
  const dialog = page.getByRole('dialog', { name: /^Edit old\.example\.invalid/ })
  assert.equal(await dialog.locator('input[type="password"]').count(), 0, 'no token is asked while the address is the same')
  await dialog.getByLabel('Get started').selectOption('yes')
  await dialog.locator('input[type="url"]').first().fill('https://new.example.invalid/tfs')
  await dialog.getByText(/DP, IOCC will read from the new address\./).waitFor()
  await dialog.locator('input[type="password"]').fill('new-pat')
  await dialog.getByRole('button', { name: 'Save connection' }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.getByText(/Address changed from old\.example\.invalid.*2 connections use it\./).waitFor()
  const saved = await page.evaluate(() => ({ pats: JSON.parse(localStorage.getItem('demand-planning-server-pats-v1')), views: JSON.parse(localStorage.getItem('demand-planning-azure-connection-profiles-v1')).map((entry) => entry.url).sort() }))
  assert.deepEqual(saved, { pats: { [newBase.toLowerCase()]: 'new-pat' }, views: [`${newBase}/Project`, `${newBase}/Project`] })
  await until(() => seen.fresh.length > 0, 'the fetch from the new address')
  assert.ok(seen.fresh.every((pat) => pat === ':new-pat'), 'the old PAT is never sent to the new address')
  await until(() => { const file = gh.files()['azure-views.json']; return file.includes(newBase) && !file.includes(oldBase) }, 'the shared mapping in Git')
  assert.doesNotMatch(gh.files()['azure-views.json'], /new-pat|old-pat/)
  await context.close()
})

test('TC-CON-165: without the right to change streams the address of a stream’s server is not editable, and the row says why', async () => {
  const { page, context } = await open([stream('dp-view', 'DP', oldBase)], { [oldBase.toLowerCase()]: 'old-pat' }, 'Team Member')
  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connections' }).click()
  await page.getByLabel(/^Token for old\.example/).waitFor()
  assert.equal(await page.getByRole('button', { name: /^Edit old/ }).count(), 0)
  await page.getByRole('button', { name: /^More actions: old/ }).click()
  const change = page.getByRole('menuitem', { name: 'Change address…' })
  assert.equal(await change.isDisabled(), true)
  assert.equal(await change.getAttribute('title'), 'Address set by the Tool Owner')
  await context.close()
})

test('TC-GIT-62: Git history lists every save with its owner and email; the file filter and the search narrow it', async () => {
  const entry = (digit, path, message, name, email) => ({ path, sha: digit.repeat(40), commit: { message, author: { name, email, date: '2026-12-01T08:00:00Z' }, committer: { date: `2026-12-0${digit}T08:00:00Z` } } })
  const { page, context, errors } = await open([], {}, 'Tool Owner', [
    entry('2', 'broadcasts.json', 'Broadcast added [saved 2026-12-02T08:00:00Z] [by Ana Costa <ana@example.com>]', 'token', 'token@example.com'),
    entry('1', 'access.json', 'Edited in GitHub', 'Ben Ode', 'ben@example.com')])
  await openSection(page, 'Data & history', 'Git history')
  const rows = page.locator('.content table tbody tr')
  await rows.filter({ hasText: 'Ana Costa' }).waitFor()
  assert.match(await text(rows.nth(0)), /Broadcast added — Ana Costa ana@example\.com In the app 2222222/)
  assert.match(await text(rows.nth(1)), /Edited in GitHub — Ben Ode ben@example\.com By the Git account 1111111/)
  assert.equal(await rows.nth(0).getByRole('link').getAttribute('href'), `https://github.com/example/storage/commit/${'2'.repeat(40)}`)
  await page.getByLabel('File', { exact: true }).selectOption('access.json')
  await rows.filter({ hasText: 'Ana Costa' }).waitFor({ state: 'detached' })
  await rows.filter({ hasText: 'Ben Ode' }).waitFor()
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await page.getByLabel('Search the Git history').fill('ana@example')
  await rows.filter({ hasText: 'Ben Ode' }).waitFor({ state: 'detached' })
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-GIT-63: Git history opens on my changes with the unsaved ones on top; the save writes its details; Everyone shows all', async () => {
  const entry = (digit, message) => ({ path: 'setup/capacity.json', sha: digit.repeat(40), commit: { message, author: { name: 'token', email: 'token@example.com', date: '2026-12-01T08:00:00Z' }, committer: { date: `2026-12-0${digit}T08:00:00Z` } } })
  const { page, context, gh, errors } = await open([], {}, 'Tool Owner', [
    entry('3', 'Holidays [by Ana Costa <ana@example.com>]'),
    entry('2', 'My limits\n\n- Utilization bands: overloaded above 105% [by me@example.com]')], 'me@example.com')
  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connections' }).click()
  await page.getByRole('button', { name: '＋ Add connection…' }).click()
  const add = page.getByRole('dialog', { name: 'Add connection' })
  await add.getByLabel(/^Name/).fill('Test lab')
  await add.getByLabel(/^Organization/).fill('lab-org')
  await add.getByRole('button', { name: 'Add connection' }).click()
  await add.waitFor({ state: 'detached' })

  await openSection(page, 'Data & history', 'Git history')
  const rows = page.locator('.content table tbody tr')
  await rows.filter({ hasText: 'My limits' }).waitFor()
  assert.equal(await page.getByLabel('Owner', { exact: true }).inputValue(), 'me')
  assert.equal(await rows.count(), 2, 'not the change of Ana')
  assert.match(await text(rows.nth(0)), /Not saved Not yet saved to Git .*Test lab/)
  assert.match(await text(rows.nth(1)), /My limits Utilization bands: overloaded above 105% /)
  await page.getByLabel('Owner', { exact: true }).selectOption('Ana Costa')
  await rows.filter({ hasText: 'My limits' }).waitFor({ state: 'detached' })
  assert.match(await text(rows), /Holidays — Ana Costa/)
  await page.getByLabel('Owner', { exact: true }).selectOption('Everyone')
  await rows.nth(2).waitFor()
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })

  await profileItem(page, 'My settings')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Connections' }).click()
  await page.getByRole('button', { name: 'Save to Git' }).first().click()
  await page.locator('.git-bar').first().waitFor({ state: 'detached' })
  const saved = gh.writes.map((write) => write.message).find((message) => /Test lab/.test(message))
  assert.match(saved, /^Update planning data\n\n- .*Test lab.* \[by .*me@example\.com>?\]$/s)
  await openSection(page, 'Data & history', 'Git history')
  await rows.filter({ hasText: 'My limits' }).waitFor()
  assert.equal(await rows.filter({ hasText: 'Not yet saved' }).count(), 0)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-NAV-66: no Snapshots or Git history page in the menu; a Team Member has Backup and restore, not Git history', async () => {
  const { page, context, errors } = await open([], {}, 'Team Member')
  await openSection(page, 'Data & history', 'Backup and restore')
  assert.equal(await page.locator('.sidebar nav button', { hasText: /Snapshots|Git history/ }).count(), 0)
  await page.getByRole('button', { name: 'Export current JSON backup' }).waitFor()
  assert.equal(await page.getByRole('tab', { name: 'Git history' }).count(), 0, 'it names people: only with Shared setup in Git')
  assert.deepEqual(errors, [])
  await context.close()
})
