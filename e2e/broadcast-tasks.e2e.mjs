import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, openSection, peopleRepo, sampleOnGitState, startApp } from './helpers.mjs'
import { sampleProfiles } from '../src/sampleData.ts'
import { defaultPolicy } from '../src/access.ts'

// BRD-13…BRD-20 (TC-BRD-13, UAT): the Tool Owner adds a broadcast with a page link and a web link, assigned to two people
// (saved to a mocked GitHub: their display names, never an e-mail); each of them gets it as a pop-up at the start (Later
// closes it) and at the top of every page without Dismiss; the page link opens the page; Mark as done saves their own
// name and it is gone for them; once both are done it is Completed (2 of 2 done) and nobody sees it; a person not
// assigned never sees it. Synthetic data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

// The synthetic sample's work items, with the work e-mails of Ana Costa and Ben Okafor, so the app knows their names.
const emails = { 'Ana Costa': 'ana@example.com', 'Ben Okafor': 'ben@example.com', 'Chen Wei': 'chen@example.com', 'Emil Novak': 'emil@example.com' }
const state = () => { const base = sampleOnGitState(); return { ...base, azureWorkItems: base.azureWorkItems.map((item) => emails[item.assignedTo] ? { ...item, assignedToEmail: emails[item.assignedTo] } : item) } }
async function open(repo, email) {
  return openPage(app, { git: { repo, email }, initArg: state(), init: (data) => { if (!sessionStorage.getItem('broadcast-tasks')) { localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(data)); sessionStorage.setItem('broadcast-tasks', 'loaded') } },
    routes: async (context) => { await context.clock.setFixedTime(new Date('2026-12-17T09:00:00Z')) } })
}
const banner = (page) => page.getByRole('region', { name: 'Broadcasts' })
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }
const file = (repo) => JSON.parse(repo.read('broadcasts.json') ?? '{"broadcasts":{}}')
const task = (repo) => Object.values(file(repo).broadcasts).find((entry) => entry.message === 'Sign the PI 2027.1 release plan.')
const message = 'Sign the PI 2027.1 release plan.'
// BRD-37: the Page field is the shared searchable select — type to narrow it, then pick the option (its menu group beside it).
const pageOptions = (dialog) => dialog.getByRole('listbox', { name: 'Pages of the menu' }).getByRole('option')
async function pickPage(dialog, text, name = text) {
  const field = dialog.getByRole('combobox', { name: 'Page' }).last()
  await field.click()
  await field.fill(text)
  await pageOptions(dialog).filter({ hasText: name }).first().click()
  await dialog.getByRole('listbox', { name: 'Pages of the menu' }).waitFor({ state: 'detached' })
}

test('TC-BRD-13: a broadcast with links assigned to two people pops up for them, each marks it done, then it is completed; nobody else sees it', async () => {
  const repo = peopleRepo({ profiles: sampleProfiles })

  const owner = await open(repo, 'emil@example.com')
  await openSection(owner.page, 'Pages & reports', 'Broadcasts')
  const panel = owner.page.locator('.broadcasts-setup')
  await panel.getByRole('button', { name: '＋ Add broadcast…' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Add a broadcast' })
  await dialog.getByRole('textbox', { name: 'Message' }).fill(message)
  await dialog.getByRole('button', { name: '＋ Add link' }).click()
  await pickPage(dialog, 'Pulse Check')
  await dialog.getByRole('button', { name: '＋ Add link' }).click()
  await dialog.getByRole('combobox', { name: 'Link 2' }).selectOption('url')
  await dialog.getByRole('textbox', { name: 'Web link' }).fill('http://example.invalid/plan')
  await dialog.getByRole('textbox', { name: 'Button text' }).nth(1).fill('The plan')
  await dialog.getByRole('button', { name: /^Assign to people/ }).click()
  await dialog.getByRole('checkbox', { name: 'Ana Costa' }).check()
  await dialog.getByRole('checkbox', { name: 'Ben Okafor' }).check()
  await dialog.getByRole('button', { name: 'Add broadcast' }).click()
  await dialog.getByText(/Link 2: .*https:\/\//).waitFor()
  await dialog.getByRole('textbox', { name: 'Web link' }).fill('https://example.invalid/plan')
  await dialog.getByRole('button', { name: 'Add broadcast' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => Boolean(task(repo)), 'broadcasts.json saved to Git')
  assert.deepEqual({ people: task(repo).people, links: task(repo).links, audience: task(repo).audience }, { people: ['Ana Costa', 'Ben Okafor'], links: [{ label: 'Pulse Check', page: 'pulse' }, { label: 'The plan', url: 'https://example.invalid/plan' }], audience: [] })
  assert.doesNotMatch(repo.read('broadcasts.json'), /@/, 'never an e-mail address')
  await panel.locator('tbody tr', { hasText: message }).filter({ hasText: '0 of 2 done' }).waitFor()
  assert.equal(await banner(owner.page).getByText(message).count(), 0, 'not assigned to the sender: not shown to them')
  assert.deepEqual(owner.errors, [])
  await owner.context.close()

  // Ana: the pop-up at the start; Later closes it; the notice stays, without Dismiss; the page link opens Pulse Check.
  const ana = await open(repo, 'ana@example.com')
  const popup = ana.page.getByRole('dialog', { name: 'A task for you' })
  await popup.getByText(message).waitFor()
  assert.equal(await popup.getByRole('link', { name: 'The plan →' }).getAttribute('href'), 'https://example.invalid/plan')
  assert.equal(await popup.getByRole('link', { name: 'The plan →' }).getAttribute('target'), '_blank')
  await popup.getByRole('button', { name: 'Later' }).click()
  await popup.waitFor({ state: 'detached' })
  const notice = banner(ana.page).locator('.notice', { hasText: message })
  await notice.waitFor()
  assert.equal(await notice.getByRole('button', { name: /^Dismiss/ }).count(), 0, 'a task cannot be dismissed')
  await notice.getByRole('button', { name: 'Pulse Check →' }).click()
  await ana.page.locator('header.topbar h1', { hasText: 'Pulse Check' }).waitFor()
  await notice.getByRole('button', { name: `Mark “${message}” as done` }).click()
  await notice.waitFor({ state: 'detached' })
  await until(() => Boolean(task(repo)?.done?.['Ana Costa']), 'Ana’s done mark in Git')
  assert.deepEqual(Object.keys(task(repo).done), ['Ana Costa'], 'only her own name')
  await ana.page.reload()
  await ana.page.locator('header.topbar').waitFor()
  assert.equal(await ana.page.getByRole('dialog', { name: 'A task for you' }).count(), 0)
  assert.deepEqual(ana.errors, [])
  await ana.context.close()

  // Chen is not assigned: nothing.
  const chen = await open(repo, 'chen@example.com')
  await chen.page.locator('header.topbar').waitFor()
  await openSection(chen.page, 'Pages & reports', 'Broadcasts')
  assert.equal(await banner(chen.page).getByText(message).count(), 0)
  assert.equal(await chen.page.getByRole('dialog', { name: 'A task for you' }).count(), 0)
  await chen.context.close()

  // Ben marks it done in the pop-up: everyone is done, so it is completed.
  const ben = await open(repo, 'ben@example.com')
  const his = ben.page.getByRole('dialog', { name: 'A task for you' })
  await his.getByRole('button', { name: `Mark “${message}” as done` }).click()
  await his.waitFor({ state: 'detached' })
  await until(() => Boolean(task(repo)?.done?.['Ben Okafor']), 'Ben’s done mark in Git')
  assert.deepEqual(Object.keys(task(repo).done).sort(), ['Ana Costa', 'Ben Okafor'], 'Ana’s mark kept')
  await openSection(ben.page, 'Pages & reports', 'Broadcasts')
  await ben.page.locator('.broadcasts-setup tbody tr', { hasText: message }).filter({ hasText: 'Completed' }).filter({ hasText: '2 of 2 done' }).waitFor()
  assert.equal(await banner(ben.page).getByText(message).count(), 0)
  assert.deepEqual(ben.errors, [])
  await ben.context.close()
})

// BRD-21 (TC-BRD-14): the Page list offers every page of the menu, grouped as in the menu — here a Release Details stream of
// the synthetic sample — and where it is not set up, the link says so (as the menu's "not set up" entry).
test('TC-BRD-14: a link to a Release Details stream — it is in the Page list under its menu group; where the stream is not set up the link says so', async () => {
  const repo = peopleRepo({ profiles: sampleProfiles })
  const owner = await open(repo, 'emil@example.com')
  await openSection(owner.page, 'Pages & reports', 'Broadcasts')
  await owner.page.locator('.broadcasts-setup').getByRole('button', { name: '＋ Add broadcast…' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Add a broadcast' })
  await dialog.getByRole('textbox', { name: 'Message' }).fill('Check the Clinical Platform releases.')
  await dialog.getByRole('button', { name: '＋ Add link' }).click()
  // Typing the group's name lists its pages (the group is each option's second text).
  await dialog.getByRole('combobox', { name: 'Page' }).click()
  await dialog.getByRole('combobox', { name: 'Page' }).fill('Release Details')
  await pageOptions(dialog).first().waitFor()
  const streams = await pageOptions(dialog).allTextContents()
  assert.ok(streams.every((text) => text.includes('Release Details')), `the pages of the menu group: ${streams.join(', ')}`)
  await pageOptions(dialog).filter({ hasText: 'Clinical Platform' }).first().click()
  await dialog.getByRole('button', { name: 'Add broadcast' }).click()
  await dialog.waitFor({ state: 'detached' })
  const saved = () => Object.values(file(repo).broadcasts).find((entry) => entry.message === 'Check the Clinical Platform releases.')
  await until(() => Boolean(saved()), 'broadcasts.json saved to Git')
  const [stream] = saved().links
  assert.match(stream.page, /^release:/, `a stream by the menu's key: ${stream.page}`)
  // Everyone (the sender too) sees it. The sample's streams have no connection in this browser, so the link says why it
  // cannot open (as the menu's "not set up" entry) instead of "your role cannot open this page".
  await banner(owner.page).getByText(`${stream.label}: not set up on this computer`).waitFor()
  assert.deepEqual(owner.errors, [])
  await owner.context.close()
})

// BRD-37 (TC-BRD-25): the Page field offers every page of the menu, the Admin pages too, searchable by name or group; the
// link opens the Admin page as the menu does, and someone whose role does not show that Admin page sees the link's
// "your role cannot open this page" instead of a button.
test('TC-BRD-25: a link to an Admin page — found by typing, opens it for the Tool Owner; a Team Member without the right sees that their role cannot open it', async () => {
  const policy = defaultPolicy(); policy.defaultRole = 'Team Member'; policy.members = { 'emil@example.com': ['Tool Owner'] }
  assert.ok(!policy.roles['Team Member'].actions.includes('layout.defaults'), 'the synthetic roles: a Team Member cannot set the design defaults')
  const repo = peopleRepo({ profiles: sampleProfiles, policy })
  const owner = await open(repo, 'emil@example.com')
  await openSection(owner.page, 'Pages & reports', 'Broadcasts')
  await owner.page.locator('.broadcasts-setup').getByRole('button', { name: '＋ Add broadcast…' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Add a broadcast' })
  await dialog.getByRole('textbox', { name: 'Message' }).fill('Check the new design defaults.')
  await dialog.getByRole('button', { name: '＋ Add link' }).click()
  await dialog.getByRole('combobox', { name: 'Page' }).click()
  await dialog.getByRole('combobox', { name: 'Page' }).fill('Admin')
  await pageOptions(dialog).first().waitFor()
  const admin = await pageOptions(dialog).allTextContents()
  for (const name of ['Overview', 'Streams', 'People & access', 'Pages & reports', 'Design defaults', 'Data & history']) assert.ok(admin.some((text) => text.startsWith(name)), `the Admin page ${name}: ${admin.join(', ')}`)
  await dialog.getByRole('combobox', { name: 'Page' }).fill('Design def')
  await pageOptions(dialog).filter({ hasText: 'Design defaults' }).first().click()
  await dialog.getByRole('button', { name: 'Add broadcast' }).click()
  await dialog.waitFor({ state: 'detached' })
  const saved = () => Object.values(file(repo).broadcasts).find((entry) => entry.message === 'Check the new design defaults.')
  await until(() => Boolean(saved()), 'broadcasts.json saved to Git')
  assert.deepEqual(saved().links, [{ label: 'Design defaults', page: 'admin:design' }])
  await openSection(owner.page, 'Data & history', 'Git history')
  await banner(owner.page).getByRole('button', { name: 'Design defaults →' }).click()
  await owner.page.locator('header.topbar h1', { hasText: 'Design defaults' }).waitFor()
  assert.deepEqual(owner.errors, [])
  await owner.context.close()

  const chen = await open(repo, 'chen@example.com')
  await banner(chen.page).getByText('Design defaults: your role cannot open this page').waitFor()
  assert.equal(await banner(chen.page).getByRole('button', { name: 'Design defaults →' }).count(), 0)
  assert.deepEqual(chen.errors, [])
  await chen.context.close()
})
