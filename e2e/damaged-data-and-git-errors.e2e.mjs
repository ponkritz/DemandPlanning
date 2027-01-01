import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { navigate, openGitStorage, openPage, openSampleOnGit, peopleRepo, startApp, text } from './helpers.mjs'

// STO-11, NFR-14, GIT-02, GIT-75, GIT-76: what a person sees when something fails — damaged saved data, a page that
// cannot be drawn, a Git connection that does not work, a Save to Git that is refused — and that nothing is lost by it.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// The record kept in this browser's database.
const stored = (page) => page.evaluate(() => new Promise((resolve, reject) => {
  const open = indexedDB.open('demand-planning-data-v1', 1)
  open.onerror = () => reject(open.error)
  open.onsuccess = () => { const all = open.result.transaction('snapshots').objectStore('snapshots'), keys = all.getAllKeys(), values = all.getAll(); values.onsuccess = () => { open.result.close(); resolve(keys.result.map((key, index) => [key, values.result[index]])) } }
}))

test('TC-STO-07: damaged saved data can be downloaded, and the app starts with empty data while the damaged data is kept', async () => {
  const { page, context, errors } = await openPage(app)
  // The app has saved its own data; then the record is damaged, as after a broken disk write.
  for (;;) { if ((await stored(page)).length) break }
  await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('demand-planning-data-v1', 1)
    open.onsuccess = () => { const change = open.result.transaction('snapshots', 'readwrite'); change.objectStore('snapshots').put({ schemaVersion: 9, note: 'damaged' }, 'current'); change.oncomplete = () => { open.result.close(); resolve() }; change.onerror = () => reject(change.error) }
  }))
  await page.reload()
  await page.getByText('The saved data is damaged. Download it first.').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download the damaged data' }).click()])
  assert.match(download.suggestedFilename(), /^demand-planning-damaged-\d{4}-\d{2}-\d{2}\.json$/)
  assert.deepEqual(JSON.parse(readFileSync(await download.path(), 'utf8')), { schemaVersion: 9, note: 'damaged' })
  await page.getByRole('button', { name: 'Start with empty data' }).click()
  await page.locator('header.topbar h1').waitFor()
  const kept = (await stored(page)).filter(([key]) => String(key).startsWith('unreadable-'))
  assert.deepEqual(kept.map(([, value]) => value), [{ schemaVersion: 9, note: 'damaged' }])
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-NFR-01: a page that cannot be drawn leaves the menu in place, offers a backup, and another page opens', async () => {
  const { page, context } = await openPage(app, { roles: true, routes: (context) => context.route('**/assets/TeamCapacityPage-*.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("Synthetic page error")' })) })
  await navigate(page, 'Team Capacity')
  const notice = page.getByRole('alert').filter({ hasText: 'This page could not be drawn.' })
  await notice.waitFor()
  assert.match(await text(notice), /Synthetic page error/)
  const [download] = await Promise.all([page.waitForEvent('download'), notice.getByRole('button', { name: 'Export JSON backup now' }).click()])
  assert.match(download.suggestedFilename(), /^demand-planning-backup-/)
  await notice.getByRole('button', { name: 'Go to Home' }).click()
  await notice.waitFor({ state: 'detached' })
  await page.locator('header.topbar h1', { hasText: 'Home' }).waitFor()
  await context.close()
})

test('TC-GIT-72: a Git connection that does not work keeps the form open with its token and the reason; the next try connects', async () => {
  const repo = peopleRepo()
  let refuse = true
  const { page, context, errors } = await openPage(app, { routes: (context) => context.route('https://api.github.com/**', (route) => refuse ? route.fulfill({ status: 401, json: { message: 'Bad credentials' } }) : repo.route(route)) })
  await openGitStorage(page)
  await page.getByRole('button', { name: 'Connect Git storage…' }).click()
  const form = page.getByRole('dialog').filter({ has: page.getByLabel('GitHub token') })
  await form.getByLabel('Owner (user or organisation)').fill('example')
  await form.getByLabel('Repository', { exact: true }).fill('storage')
  await form.getByLabel('GitHub token').fill('synthetic-token')
  await form.getByLabel('Remember token in this browser').uncheck()
  await form.locator('button.primary').click()
  await form.locator('.notice.error').waitFor()
  assert.equal(await form.getByLabel('GitHub token').inputValue(), 'synthetic-token')
  refuse = false
  await form.locator('button.primary').click()
  await form.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => localStorage.getItem('demand-planning-git-token-v1')), null, 'not remembered: not kept in this browser')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-GIT-73: a Save to Git that is refused keeps the changes and their description, and Save to Git tries again', async () => {
  const { page, context, repo, errors } = await openSampleOnGit(app)
  await navigate(page, 'Capacity & time')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Month locks' }).click()
  await page.getByRole('button', { name: 'Edit default days…' }).click()
  const days = page.getByRole('dialog', { name: 'Edit default days' })
  await days.getByLabel('Last day to update the plan').fill('9')
  await days.getByRole('button', { name: 'Save', exact: true }).click()
  const refused = (route) => route.request().method() === 'GET' ? route.fallback() : route.fulfill({ status: 400, json: { message: 'Synthetic refusal' } })
  await context.route('https://api.github.com/**', refused)
  const bar = page.locator('.git-bar-dirty').first()
  await bar.getByLabel('Change description').fill('Lock day 9')
  await bar.getByRole('button', { name: 'Save to Git' }).click()
  await page.locator('.git-bar.notice.error').first().waitFor()
  assert.equal(await bar.getByLabel('Change description').inputValue(), 'Lock day 9')
  const before = repo.writes.length
  await context.unroute('https://api.github.com/**', refused)
  await bar.getByRole('button', { name: 'Save to Git' }).click()
  await bar.waitFor({ state: 'detached' })
  assert.equal(repo.writes.length, before + 1)
  assert.match(repo.read('setup/capacity.json'), /"planLockDay": 9/)
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-STO-08: before a backup is restored, the shared parts it changes are named, with what Save to Git does then', async () => {
  const { page, context, errors } = await openSampleOnGit(app)
  await navigate(page, 'Data & history')
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Backup and restore' }).click()
  const data = (await stored(page)).find(([key]) => key === 'current')[1]
  data.capacitySettings = { ...data.capacitySettings, planLockDay: 21 }
  await page.getByLabel('Choose a Demand Planning JSON backup').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) })
  const notice = page.locator('.notice', { hasText: 'Restore replaces the current app dataset' })
  await notice.waitFor()
  assert.match(await text(notice), /Shared data in this backup that differs: [^.]*Capacity[^.]*\. The next Save to Git gives it to everyone who uses the shared setup\./)
  assert.deepEqual(errors, [])
  await context.close()
})
