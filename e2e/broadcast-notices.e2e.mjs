import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { openPage, openSection, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// BRD-02…BRD-11 (TC-BRD-07, UAT): the Tool Owner adds a 3-day reminder in Admin → Pages & reports → Reminders (saved
// to a mocked GitHub as broadcasts.json, a display name and never an e-mail); a Team Member sees it at the top of the page
// as plain text and dismisses it (it stays dismissed after a reload); after its last day (the browser's clock) it is gone
// while a longer reminder is still shown; a Team Member has no Reminders section. Synthetic data only; every step
// waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'owner@example.com': ['Tool Owner'] }; return serializeAccess(value) }
// A longer reminder already in Git (everyone, 30 days from 15 Dec 2026): the step after the end date waits for it.
const welcome = { schema: 1, kind: 'broadcasts', broadcasts: { 'b-welcome': { message: 'Welcome to the PI 2027.1 planning weeks.', severity: 'info', start: '2026-12-15', days: 30, audience: [], by: 'Tina Owner', at: '2026-12-15T08:00:00.000Z' } } }
const message = '<b>Azure DevOps</b> maintenance on Saturday, see https://status.example.com'
async function open(gh, email, when) {
  return openPage(app, { git: { repo: gh, email }, routes: async (context) => { await context.clock.setFixedTime(new Date(when)) } })
}
const banner = (page) => page.getByRole('region', { name: 'Reminders' })
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

test('TC-BRD-07: the Tool Owner adds a notice for 3 days; a Team Member sees it as text and dismisses it; after its last day it is gone; a Team Member cannot add one', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'broadcasts.json': `${JSON.stringify(welcome, null, 2)}\n` } })

  const owner = await open(gh, 'owner@example.com', '2026-12-17T09:00:00Z')
  await openSection(owner.page, 'Pages & reports', 'Reminders')
  const panel = owner.page.locator('.broadcasts-setup')
  await panel.locator('tbody tr', { hasText: 'Welcome to the PI 2027.1' }).waitFor()
  await panel.getByRole('button', { name: '＋ Add reminder…' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Add a reminder' })
  await dialog.getByRole('textbox', { name: 'Message' }).fill(message)
  assert.equal(await dialog.getByRole('spinbutton', { name: 'Number of days' }).inputValue(), '7', 'BRD-04: 7 days by default')
  await dialog.getByRole('spinbutton', { name: 'Number of days' }).fill('3')
  await dialog.getByRole('combobox', { name: 'Severity' }).selectOption('warning')
  await dialog.getByRole('button', { name: 'Add reminder' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => (gh.read('broadcasts.json') ?? '').includes('maintenance on Saturday'), 'broadcasts.json saved to Git')
  const saved = Object.values(JSON.parse(gh.read('broadcasts.json')).broadcasts).find((entry) => entry.message === message)
  assert.deepEqual({ start: saved.start, days: saved.days, severity: saved.severity, audience: saved.audience }, { start: '2026-12-17', days: 3, severity: 'warning', audience: [] })
  assert.doesNotMatch(gh.read('broadcasts.json'), /@/, 'never an e-mail address')
  await panel.locator('tbody tr', { hasText: 'maintenance on Saturday' }).filter({ hasText: 'Active' }).waitFor()
  await banner(owner.page).getByText(message, { exact: true }).waitFor()
  assert.deepEqual(owner.errors, [])
  await owner.context.close()

  const member = await open(gh, 'tm@example.com', '2026-12-19T15:00:00Z')
  const shown = banner(member.page).locator('.notice', { hasText: 'maintenance on Saturday' })
  await shown.waitFor()
  assert.equal(await shown.locator('.broadcast-text').innerText(), message, 'BRD-10: the message as typed, as text')
  assert.equal(await banner(member.page).locator('b, a').count(), 0, 'no HTML and no link from the message')
  assert.match(await shown.getAttribute('class'), /warning/, 'Warning tone')
  await shown.getByRole('button', { name: /^Dismiss the reminder/ }).click()
  await shown.waitFor({ state: 'detached' })
  await member.page.reload()
  await banner(member.page).getByText('Welcome to the PI 2027.1 planning weeks.').waitFor()
  assert.equal(await shown.count(), 0, 'BRD-08: still dismissed after a reload')
  // BRD-02: no Reminders section without the right.
  // (Pages & reports shows a Team Member one section only — Menu groups & pages — so there is no row of sections.)
  await openSection(member.page, 'Pages & reports', 'Menu groups & pages')
  await member.page.locator('header.topbar h1', { hasText: 'Pages & reports' }).waitFor()
  assert.equal(await member.page.getByRole('tab', { name: 'Reminders', exact: true }).count(), 0)
  assert.equal(await member.page.getByRole('button', { name: '＋ Add reminder…' }).count(), 0)
  assert.deepEqual(member.errors, [])
  await member.context.close()

  // BRD-06: the day after its last day (20 Dec) it is gone by itself — for someone who never dismissed it too.
  const later = await open(gh, 'sm@example.com', '2026-12-20T00:30:00Z')
  await banner(later.page).getByText('Welcome to the PI 2027.1 planning weeks.').waitFor()
  assert.equal(await banner(later.page).locator('.notice', { hasText: 'maintenance on Saturday' }).count(), 0)
  assert.deepEqual(later.errors, [])
  await later.context.close()
})

test('TC-BRD-08: more than three reminders — the newest three and ＋n more; End now and Remove ask first and are saved to Git', async () => {
  const many = { schema: 1, kind: 'broadcasts', broadcasts: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`b-${n}`, { message: `Notice number ${n}.`, severity: 'info', start: '2026-12-16', days: 5, audience: [], by: 'Tina Owner', at: `2026-12-16T0${n}:00:00.000Z` }])) }
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'broadcasts.json': `${JSON.stringify(many, null, 2)}\n` } })
  const owner = await open(gh, 'owner@example.com', '2026-12-17T09:00:00Z')
  await banner(owner.page).getByText('Notice number 5.').waitFor()
  assert.deepEqual(await banner(owner.page).locator('.broadcast-text').allInnerTexts(), ['Notice number 5.', 'Notice number 4.', 'Notice number 3.'], 'newest first, three shown')
  await banner(owner.page).getByRole('button', { name: '＋2 more' }).click()
  const all = owner.page.getByRole('dialog', { name: '5 reminders' })
  await all.getByText('Notice number 1.').waitFor()
  await all.locator('.modal-actions').getByRole('button', { name: 'Close' }).click()
  await all.waitFor({ state: 'detached' })

  await openSection(owner.page, 'Pages & reports', 'Reminders')
  const panel = owner.page.locator('.broadcasts-setup')
  await panel.getByRole('button', { name: 'End the reminder “Notice number 5.” now' }).click()
  const ending = owner.page.getByRole('dialog', { name: 'End this reminder now?' })
  await ending.getByRole('button', { name: 'End reminder' }).click()
  await ending.waitFor({ state: 'detached' })
  await until(() => JSON.parse(gh.read('broadcasts.json')).broadcasts['b-5'].ended === '2026-12-17', 'b-5 ended in Git')
  await panel.locator('tbody tr', { hasText: 'Notice number 5.' }).filter({ hasText: 'Ended' }).waitFor()
  await banner(owner.page).getByText('Notice number 2.').waitFor()
  assert.equal(await banner(owner.page).getByText('Notice number 5.').count(), 0, 'an ended reminder leaves the banner')
  await panel.getByRole('button', { name: 'Remove the reminder “Notice number 4.”' }).click()
  const removing = owner.page.getByRole('dialog', { name: 'Remove this reminder?' })
  await removing.getByRole('button', { name: 'Remove reminder' }).click()
  await removing.waitFor({ state: 'detached' })
  await until(() => !JSON.parse(gh.read('broadcasts.json')).broadcasts['b-4'], 'b-4 removed from Git')
  await panel.locator('tbody tr', { hasText: 'Notice number 4.' }).waitFor({ state: 'detached' })
  assert.deepEqual(owner.errors, [])
  await owner.context.close()
})

test('TC-HLP-14: reminder actions follow access, show saved rows and open a cancellable draft', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'broadcasts.json': JSON.stringify(welcome) } })
  for (const owner of [true, false]) {
    const { page, context, errors } = await open(gh, owner ? 'owner@example.com' : 'member@example.com', '2026-12-17T09:00:00Z')
    try {
      const help = page.getByRole('dialog', { name: 'Ask the app' })
      const launch = () => page.locator('header.topbar').getByRole('button', { name: 'Ask the app' }).click()
      await launch()
      await help.getByRole('button', { name: 'Admin settings' }).click()
      if (owner) {
        await help.locator('summary', { hasText: 'Pages & reports' }).click()
        await help.getByRole('button', { name: 'List reminders' }).click()
        await page.locator('.broadcasts-setup tbody tr', { hasText: 'Welcome to the PI' }).waitFor()
        await launch()
      }
      const input = help.getByRole('textbox', { name: 'Your question' })
      await input.fill('Add a new reminder')
      await input.press('Enter')
      await help.locator('.ask-turn').first().getByText(/You asked: Add a new reminder/).waitFor()
      if (owner) {
        await help.getByRole('button', { name: /Add reminder/ }).click()
        const dialog = page.getByRole('dialog', { name: 'Add a reminder' })
        await dialog.getByRole('textbox', { name: 'Message' }).fill('Draft only')
        await dialog.getByRole('button', { name: 'Cancel' }).click()
        await dialog.waitFor({ state: 'detached' })
        assert.deepEqual(JSON.parse(gh.read('broadcasts.json')), welcome)
      } else {
        assert.equal(await help.locator('button').filter({ hasText: /List reminders|Add reminder/ }).count(), 0)
      }
      assert.deepEqual(errors, [])
    } finally { await context.close() }
  }
})

test('TC-BRD-30: a monthly reminder is shown each month, a Dismiss holds for that month only, and End now stops the repeats', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const owner = await open(gh, 'owner@example.com', '2027-01-31T09:00:00Z')
  await openSection(owner.page, 'Pages & reports', 'Reminders')
  const panel = owner.page.locator('.broadcasts-setup')
  await panel.getByRole('button', { name: '＋ Add reminder…' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Add a reminder' })
  await dialog.getByRole('textbox', { name: 'Message' }).fill('Enter your planned hours.')
  await dialog.getByRole('spinbutton', { name: 'Number of days' }).fill('5')
  assert.equal(await dialog.getByRole('combobox', { name: 'Repeat' }).inputValue(), '', 'it does not repeat by default')
  await dialog.getByRole('combobox', { name: 'Repeat' }).selectOption({ label: 'Monthly' })
  await dialog.getByText(/^Empty: it repeats until you end it\. Shown again from .*28.*31.*30/).waitFor()
  if (process.env.SHOT) await dialog.screenshot({ path: `${process.env.SHOT}-add.png` })
  await dialog.getByRole('button', { name: 'Add reminder' }).click()
  await dialog.waitFor({ state: 'detached' })
  const saved = () => Object.values(JSON.parse(gh.read('broadcasts.json')).broadcasts)[0]
  assert.deepEqual([saved().start, saved().days, saved().repeat], ['2027-01-31', 5, 'monthly'])
  const row = panel.locator('tbody tr', { hasText: 'Enter your planned hours.' })
  await row.filter({ hasText: 'Active' }).filter({ hasText: /Monthly · next / }).waitFor()
  if (process.env.SHOT) await panel.screenshot({ path: `${process.env.SHOT}-list.png` })

  const member = await open(gh, 'tm@example.com', '2027-02-02T09:00:00Z')
  const shown = banner(member.page).getByText('Enter your planned hours.')
  await shown.waitFor()
  await banner(member.page).getByRole('button', { name: /^Dismiss the reminder/ }).click()
  await shown.waitFor({ state: 'detached' })
  await member.context.clock.setFixedTime(new Date('2027-02-28T09:00:00Z'))
  await member.page.reload()
  await shown.waitFor()
  assert.deepEqual(member.errors, [])
  await member.context.close()

  await row.getByRole('button', { name: /^End the reminder/ }).click()
  const ask = owner.page.getByRole('dialog', { name: 'End this reminder now?' })
  await ask.getByText('it does not repeat again').waitFor()
  await ask.getByRole('button', { name: 'End reminder' }).click()
  await row.filter({ hasText: 'Ended' }).waitFor()
  assert.equal(saved().ended, '2027-01-31')
  assert.deepEqual(owner.errors, [])
  await owner.context.close()
  const later = await open(gh, 'sm@example.com', '2027-03-31T09:00:00Z')
  await later.page.locator('header.topbar h1').waitFor()
  await until(async () => (await later.page.evaluate(() => JSON.stringify(localStorage))).includes('planned hours'), 'the reminders read')
  assert.equal(await banner(later.page).count(), 0)
  await later.context.close()
})

// BRD-43, BRD-44 (TC-BRD-32, UAT): a guide with a picture on a reminder of the team's own.
test('TC-BRD-32: a reminder with a guide and a picture is added, opened by a Team Member and removed with its picture', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const owner = await open(gh, 'owner@example.com', '2026-12-17T09:00:00Z'), page = owner.page
  await openSection(page, 'Pages & reports', 'Reminders')
  await page.getByRole('heading', { name: 'Automatic reminders' }).waitFor()
  const panel = page.locator('.broadcasts-setup')
  await panel.getByRole('button', { name: '＋ Add reminder…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a reminder' })
  await dialog.getByRole('textbox', { name: 'Message' }).fill('Update the risk list.')
  await dialog.getByRole('button', { name: '＋ Add step' }).click()
  await dialog.getByRole('textbox', { name: 'Step 1' }).fill('Open Risks and check the dates.')
  const png = Buffer.from(await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 100; const draw = canvas.getContext('2d'); draw.fillStyle = '#4f46e5'; draw.fillRect(0, 0, 300, 100); return canvas.toDataURL('image/png').split(',')[1] }), 'base64')
  await dialog.getByLabel('Picture file of step 1').setInputFiles({ name: 'risks.png', mimeType: 'image/png', buffer: png })
  await dialog.getByRole('img', { name: 'Step 1' }).waitFor()
  await dialog.getByRole('button', { name: 'Add reminder' }).click()
  await dialog.waitFor({ state: 'detached' })
  const row = panel.locator('tbody tr', { hasText: 'Update the risk list.' })
  await row.getByText('1 step', { exact: true }).waitFor()
  const name = Object.values(JSON.parse(gh.read('broadcasts.json')).broadcasts)[0].guide[0].picture
  assert.ok(gh.read(`windchill-guide/${name}`), 'the picture is in Git')
  if (process.env.WC_SHOT) await page.screenshot({ path: `${process.env.WC_SHOT}/rem-admin.png`, fullPage: true })

  const member = await open(gh, 'ben@example.com', '2026-12-17T10:00:00Z')
  await banner(member.page).getByRole('button', { name: 'How to do “Update the risk list.”' }).click()
  const guide = member.page.getByRole('dialog', { name: 'How to do it' })
  await guide.getByText('Open Risks and check the dates.').waitFor()
  await guide.getByRole('img', { name: 'Step 1: Open Risks and check the dates.' }).waitFor()
  if (process.env.WC_SHOT) await member.page.screenshot({ path: `${process.env.WC_SHOT}/rem-guide.png` })
  await guide.getByRole('button', { name: 'Close', exact: true }).last().click()
  assert.deepEqual(member.errors, [])
  await member.context.close()

  await row.getByRole('button', { name: /^Remove the reminder/ }).click()
  await page.getByRole('dialog', { name: 'Remove this reminder?' }).getByRole('button', { name: 'Remove reminder' }).click()
  await until(() => !gh.read(`windchill-guide/${name}`), 'the picture removed from Git')
  assert.deepEqual(owner.errors, [])
  await owner.context.close()
})
