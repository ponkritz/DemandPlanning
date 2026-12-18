import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, openSection, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// TC-MOV-03 (MOV-01…MOV-04): the Tool Owner sets where the app has moved in Admin → Pages & reports → App address — the
// form starts with today's values; the new web address and repository are saved to app-location.json on a mocked GitHub;
// every copy (a Team Member's too) shows "This app has moved to …", and the desktop download links follow the
// repository. A Team Member has no App address section. Synthetic data; each step waits for what it needs.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'owner@example.com': ['Tool Owner'] }; return serializeAccess(value) }
const open = (gh, email) => openPage(app, { git: { repo: gh, email } })
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

test('TC-MOV-03: the Tool Owner sets the new web address and repository; every copy says the app has moved and the desktop links follow; a Team Member cannot set it', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const owner = await open(gh, 'owner@example.com')
  await openSection(owner.page, 'Pages & reports', 'App address')
  const panel = owner.page.locator('.panel', { has: owner.page.getByRole('heading', { name: 'App address' }) })
  await panel.getByText('ponkritz/DemandPlanning (built in)').waitFor()
  await panel.getByRole('button', { name: 'Edit…' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Where the app lives' })
  assert.equal(await dialog.getByLabel('GitHub repository').inputValue(), 'ponkritz/DemandPlanning', 'starts with today\'s repository')
  assert.equal(await dialog.getByRole('button', { name: 'Save to Git' }).isDisabled(), true, 'nothing changed yet')
  await dialog.getByLabel('Web address').fill('https://new-owner.github.io/DemandPlanning/')
  await dialog.getByLabel('GitHub repository').fill('new-owner/DemandPlanning')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => Boolean(gh.read('app-location.json')), 'app-location.json saved')
  const saved = JSON.parse(gh.read('app-location.json'))
  assert.equal(saved.webUrl, 'https://new-owner.github.io/DemandPlanning/')
  assert.equal(saved.repo, 'new-owner/DemandPlanning')
  assert.doesNotMatch(gh.read('app-location.json'), /@/, 'no e-mail address')
  assert.deepEqual(owner.errors, [])
  await owner.context.close()

  // A Team Member's copy (another address): the notice and the desktop links of the new repository; no App address.
  const member = await open(gh, 'member@example.com')
  const notice = member.page.locator('.app-moved-notice')
  await notice.waitFor()
  assert.match(await notice.innerText(), /This app has moved to https:\/\/new-owner\.github\.io\/DemandPlanning\//)
  assert.equal(await notice.getByRole('link').getAttribute('href'), 'https://new-owner.github.io/DemandPlanning/')
  await member.page.getByRole('button', { name: /Desktop app/ }).click()
  const download = member.page.getByRole('dialog', { name: 'Download the desktop app' })
  assert.match(await download.locator('a.download-card').first().getAttribute('href'), /^https:\/\/github\.com\/new-owner\/DemandPlanning\/releases\/download\/desktop-latest\//)
  await member.page.keyboard.press('Escape')
  await download.waitFor({ state: 'detached' })
  await openSection(member.page, 'Pages & reports', 'Broadcasts').catch(() => undefined)
  assert.equal(await member.page.getByRole('tab', { name: 'App address' }).count(), 0, 'a Team Member has no App address section')
  assert.deepEqual(member.errors, [])
  await member.context.close()
})
