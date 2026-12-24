import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { navigate, openPage, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// TC-SET-11 (UAT): starter views per access role (SET-21…SET-25), against one mocked GitHub shared by two browsers. The
// admin adds a starter view for the Team Member role in Admin → Data & history → Other views; a Team Member opens the app
// and finds it as a page of their own in My Playground (PGB-94); after a new start it is not copied or moved again.
// Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.E2E_SHOTS
const profilesKey = 'demand-planning-azure-connection-profiles-v1'
const policy = defaultPolicy()
policy.defaultRole = 'Team Member'
policy.members = { 'admin@example.com': ['Admin'] }
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
const ids = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]').map((entry) => entry.id).sort(), profilesKey)

// The fetch at start is refused (401) and its guide opens by itself: closed first, so that it does not overlap a step. A
// guide of a later fetch is closed when it is in the way.
async function closeGuide(page) {
  const guide = page.getByRole('dialog').filter({ hasText: 'Could not fetch from Azure DevOps' })
  const close = () => guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  await page.removeLocatorHandler(guide)
  await close()
  await guide.waitFor({ state: 'detached' })
  await page.addLocatorHandler(guide, close)
}
// A person with Git storage connected, their Time Writing connection (a server for the views) and a PAT for it.
async function open(gh, email) {
  const tw = { id: `tw-${email.split('@')[0]}`, url: 'https://dev.azure.com/example/Project/_backlogs/backlog/Team%20A/Features', reason: 'Time Writing', token: 'x'.repeat(52), role: 'time-tracking', creatorEmail: email }
  const { page, context, errors } = await openPage(app, { width: 1440, height: 1000, ...(shots ? { scale: 2 } : {}), init: ({ profiles, who }) => {
    if (!localStorage.getItem('demand-planning-azure-connection-profiles-v1')) localStorage.setItem('demand-planning-azure-connection-profiles-v1', JSON.stringify(profiles))
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', who)
  }, initArg: { profiles: [tw], who: email } })
  await context.route('https://api.github.com/**', gh.route)
  await context.route('https://dev.azure.com/**', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }))
  await page.reload()
  await closeGuide(page)
  return { page, context, errors }
}
// At 390 px the menu slides out of view first (waited for, not timed); `focus` is scrolled into view for the picture.
async function shot(page, name, focus) {
  if (!shots) return
  mkdirSync(shots, { recursive: true })
  for (const [width, label] of [[1440, '1440'], [390, '390']]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
    if (width === 390) await page.waitForFunction(() => { const bar = document.querySelector('.sidebar'); return !bar || bar.getBoundingClientRect().right <= 1 })
    if (focus) await focus.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${shots}/${name}-${label}.png` })
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
}

test('TC-SET-11: the admin sets up a starter view for Team Members — a Team Member finds it once, as a page of their own in My Playground', async () => {
  const gh = fakeGitHub({ files: { 'access.json': serializeAccess(policy) } })
  // The admin adds the starter view for the Team Member role.
  const admin = await open(gh, 'admin@example.com')
  await navigate(admin.page, 'Data & history')
  await admin.page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Other views' }).click()
  const panel = admin.page.locator('.role-starter-views')
  await panel.getByText('No starter views yet.').waitFor()
  await panel.getByRole('button', { name: '＋ Add starter view' }).click()
  const form = admin.page.getByRole('form', { name: 'Starter view' })
  await form.getByLabel('Name').fill('Team open bugs')
  await form.getByLabel('Server').selectOption({ index: 1 })
  await form.getByLabel('Project').fill('Project')
  await form.getByLabel('Query (WIQL)').fill("SELECT [System.Id] FROM WorkItems WHERE [System.WorkItemType] = 'Bug' AND [System.State] <> 'Closed'")
  await form.getByLabel('Team Member').check()
  await form.getByRole('button', { name: 'Save to Git' }).click()
  await panel.getByText(/“Team open bugs” saved for Team Member/).waitFor()
  const saved = JSON.parse(gh.read('other-views/role-starters.json'))
  assert.deepEqual(saved.views.map((view) => [view.name, view.roles, view.server, view.project]), [['Team open bugs', ['Team Member'], 'https://dev.azure.com/example', 'Project']])
  assert.equal(gh.read('other-views/role-starters.json').includes('x'.repeat(52)), false, 'no PAT in Git')
  await shot(admin.page, 'starter-views-admin', panel)
  // The admin's own role (Admin) has no starter view: nothing is copied for them.
  assert.equal((await ids(admin.page)).some((id) => id.startsWith('my-starter-')), false)

  // A Team Member opens the app: the starter view is copied for their role and moves into their My Playground as a page
  // of their own (PGB-94, SET-25) — in their own file in Git, out of this browser.
  const member = await open(gh, 'tm@example.com')
  const playground = member.page.locator('.sidebar nav .nav-section', { has: member.page.locator('button.nav-group', { hasText: /MY PLAYGROUND/i }) })
  await playground.getByRole('button', { name: /Team open bugs/ }).waitFor()
  const mineFile = () => JSON.parse(gh.read('my-playground/tm@example.com.json'))
  assert.deepEqual(mineFile().pages.map((entry) => [entry.name, entry.source.wiql.project]), [['Team open bugs', 'Project']])
  assert.equal(mineFile().migrated.filter((id) => id.startsWith('my-starter-')).length, 1)
  await until(async () => !(await ids(member.page)).some((id) => id.startsWith('my-starter-')), 'the copy moved out of this browser')
  await shot(member.page, 'starter-views-my-playground', playground)
  // After a new start it is neither copied nor moved again.
  await member.page.reload()
  await closeGuide(member.page)
  await until(() => member.page.evaluate(() => (localStorage.getItem('demand-planning-starter-views-applied-v1') ?? '').includes('starter-')), 'the start-up step')
  await playground.getByRole('button', { name: /Team open bugs/ }).waitFor()
  assert.equal(mineFile().pages.length, 1, 'once, never twice')
  assert.equal((await ids(member.page)).some((id) => id.startsWith('my-starter-')), false, 'a starter view is not copied again')
  for (const run of [admin, member]) assert.deepEqual(run.errors.filter((entry) => !/401|Unauthorized|Failed to fetch/.test(entry)), [])
  await admin.context.close(); await member.context.close()
})
