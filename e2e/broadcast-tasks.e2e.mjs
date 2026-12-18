import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, openSection, peopleRepo, sampleOnGitState, startApp } from './helpers.mjs'
import { sampleProfiles } from '../src/sampleData.ts'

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

test('TC-BRD-13: a broadcast with links assigned to two people pops up for them, each marks it done, then it is completed; nobody else sees it', async () => {
  const repo = peopleRepo({ profiles: sampleProfiles })

  const owner = await open(repo, 'emil@example.com')
  await openSection(owner.page, 'Pages & reports', 'Broadcasts')
  const panel = owner.page.locator('.broadcasts-setup')
  await panel.getByRole('button', { name: '＋ Add broadcast…' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Add a broadcast' })
  await dialog.getByRole('textbox', { name: 'Message' }).fill(message)
  await dialog.getByRole('button', { name: '＋ Add link' }).click()
  await dialog.getByRole('combobox', { name: 'Page' }).selectOption({ label: 'Pulse Check' })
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
  const pageList = dialog.getByRole('combobox', { name: 'Page' })
  const groups = await pageList.locator('optgroup').evaluateAll((list) => list.map((group) => group.label))
  assert.ok(groups.includes('Release Details'), `grouped as in the menu: ${groups.join(', ')}`)
  const streams = await pageList.locator('optgroup[label="Release Details"] option').evaluateAll((list) => list.map((option) => ({ value: option.value, label: option.textContent })))
  const stream = streams.find((entry) => /^release:/.test(entry.value))
  assert.ok(stream, `a stream by the menu's key: ${streams.map((entry) => entry.value).join(', ')}`)
  await pageList.selectOption(stream.value)
  await dialog.getByRole('button', { name: 'Add broadcast' }).click()
  await dialog.waitFor({ state: 'detached' })
  const saved = () => Object.values(file(repo).broadcasts).find((entry) => entry.message === 'Check the Clinical Platform releases.')
  await until(() => Boolean(saved()), 'broadcasts.json saved to Git')
  assert.deepEqual(saved().links, [{ label: stream.label, page: stream.value }])
  // Everyone (the sender too) sees it. The sample's streams have no connection in this browser, so the link says why it
  // cannot open (as the menu's "not set up" entry) instead of "your role cannot open this page".
  await banner(owner.page).getByText(`${stream.label}: not set up on this computer`).waitFor()
  assert.deepEqual(owner.errors, [])
  await owner.context.close()
})
