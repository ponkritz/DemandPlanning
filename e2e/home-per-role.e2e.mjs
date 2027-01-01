import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { openPage, openSection, profileItem, sampleOnGitState, startApp } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// Home and pins per role (NAV-106, NAV-108…NAV-110, NAV-112, UI-90) against one mocked GitHub (e2e/fakeGitHub.mjs): the Tool Owner sets the Home cards and
// the pins of Team Members; a Team Member sees them, changes the pins, and chooses their own cards. HOME_ROLE_SHOTS=<folder> saves the
// screenshots.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })

const shots = process.env.HOME_ROLE_SHOTS
const shot = async (page, name, target) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await (target ?? page).screenshot({ path: `${shots}/${name}.png` }) }
const tool = 'tool.owner@example.com', member = 'alex.morgan@example.com'
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [tool]: ['Tool Owner'] }; return serializeAccess(value) }
const suppliers = JSON.stringify({ schema: 1, kind: 'on-demand-page', id: 'suppliers', name: 'Suppliers', description: '', keyPrefix: 'SUP', columns: [{ id: 'c1', name: 'Supplier', type: 'text' }], rows: [] })
const person = async (gh, email) => {
  const opened = await openPage(app, { width: 1440, height: 1000, scale: shots ? 2 : undefined, git: { repo: gh, email }, initArg: sampleOnGitState(), init: (state) => { if (!localStorage.getItem('demand-planning-mvp-v1')) localStorage.setItem('demand-planning-mvp-v1', JSON.stringify(state)) } })
  await opened.page.emulateMedia({ colorScheme: 'light' })
  return opened
}
const cards = async (page) => (await page.locator('.home-card').evaluateAll((all) => all.map((card) => card.getAttribute('aria-label').replace('Open ', ''))))
const pins = async (page) => (await page.locator('.nav-pinned .nav-items button').evaluateAll((all) => all.map((entry) => entry.lastChild.textContent.trim())))
const until = async (check, what) => { for (let i = 0; i < 400; i++) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } throw new Error(`Timed out waiting for ${what}`) }
const home = (page) => page.locator('.sidebar nav button', { hasText: 'Home' }).first().click()
const add = async (dialog, field, name) => { const box = dialog.getByRole('combobox', { name: field, exact: true }); await box.click(); await box.fill(name); await dialog.getByRole('option', { name: new RegExp(`^${name}`) }).first().click() }

test('TC-NAV-73: the Tool Owner sets the Home cards and pins of a role; its people see them, and their own pins come first', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy(), 'menu-layout.json': JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: { suppliers: { type: 'table', group: 'on-demand', order: 1, icon: '▦', owners: [] } } }), 'on-demand/Suppliers--suppliers.json': suppliers } })
  const owner = await person(gh, tool)
  await openSection(owner.page, 'Pages & reports', 'Home & pins per role')
  await owner.page.getByRole('button', { name: 'Edit Team Member' }).waitFor()
  await shot(owner.page, 'admin-home-pins')
  await owner.page.getByRole('button', { name: 'Edit Team Member' }).click()
  const dialog = owner.page.getByRole('dialog', { name: 'Team Member' })
  assert.ok(await dialog.getByRole('button', { name: 'Save to Git' }).isDisabled(), 'nothing changed yet')
  // My Tasks first (the large card); Suppliers added last; a page the role may not open says so.
  await dialog.getByRole('button', { name: 'Move My Tasks [Board] up' }).click()
  await dialog.getByRole('button', { name: 'Remove Risks' }).click()
  await add(dialog, 'Add a card', 'Suppliers')
  await add(dialog, 'Add a pin', 'Sprint check')
  await add(dialog, 'Add a pin', 'Pulse Check')
  await dialog.getByText('This role may not open it, so it is not shown.').waitFor()
  await shot(owner.page, 'admin-home-pins-edit')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  await until(() => gh.files()['personal-views-defaults.json'], 'the setup in Git')
  const saved = JSON.parse(gh.files()['personal-views-defaults.json']).filters['role-home']
  assert.deepEqual(Object.keys(saved), ['Team Member'])
  assert.equal(saved['Team Member'].cards[0], 'mywork')
  assert.deepEqual(saved['Team Member'].pinned, ['bulk', 'pulse'])
  assert.deepEqual(owner.errors, [])
  await owner.context.close()

  const { page, context, errors } = await person(gh, member)
  await until(async () => (await cards(page))[0] === 'My Tasks [Board]', 'the role’s large card')
  assert.deepEqual(await pins(page), ['Sprint check'], 'the pins of the role the person may open')
  await until(async () => (await cards(page)).includes('Suppliers'), 'the added page as a card')
  assert.equal((await cards(page)).length, 7)
  await page.locator('.home-chip').first().waitFor()
  await shot(page, 'home-team-member')
  // Their own pins: first after the large card, and the menu is theirs from now on.
  await profileItem(page, 'Customize menu')
  const menu = page.getByRole('dialog', { name: 'Customize menu' })
  await menu.getByLabel('Pin Sprint check').click()
  await menu.getByLabel('Pin Risks').click()
  await menu.getByRole('button', { name: 'Done' }).click()
  await home(page)
  assert.deepEqual(await pins(page), ['Risks'])
  assert.deepEqual((await cards(page)).slice(0, 2), ['My Tasks [Board]', 'Risks'])
  await shot(page, 'home-own-pins')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-NAV-75: a person chooses their own Home cards and their order; they survive a reload, and the cards of the role come back', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors } = await person(gh, member)
  await until(async () => (await cards(page)).length === 7, 'the cards of the role')
  const before = await cards(page)
  const customize = page.getByRole('button', { name: 'Customize Home…' }), dialog = page.getByRole('dialog', { name: 'Customize Home' })
  await customize.click()
  assert.ok(await dialog.getByRole('button', { name: 'Save', exact: true }).isDisabled(), 'nothing changed yet')
  await dialog.getByRole('button', { name: `Move ${before[1]} up` }).click()
  await dialog.getByRole('button', { name: `Remove ${before[6]}` }).click()
  await add(dialog, 'Add a card', 'Tool Documentation')
  await shot(page, 'home-customize')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  const mine = [before[1], before[0], ...before.slice(2, 6), 'Tool Documentation']
  assert.deepEqual(await cards(page), mine)
  await until(() => gh.files()[`personal-views/${member}.json`]?.includes('home-cards'), 'the choice in Git')
  await page.reload()
  await until(async () => (await cards(page)).join() === mine.join(), 'the own cards after a reload')
  await customize.click()
  await dialog.getByRole('button', { name: 'Use the cards of my role' }).click()
  await until(async () => (await cards(page)).join() === before.join(), 'the cards of the role again')
  assert.deepEqual(errors, [])
  await context.close()
})

test('TC-UI-75: saved settings are a list — one line per setting, its Edit… at the right end; under each other on a narrow screen', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const { page, context, errors } = await person(gh, tool)
  await openSection(page, 'Pages & reports', 'Home & pins per role')
  const rows = page.locator('.settings-summary > div')
  const boxes = () => rows.evaluateAll((all) => all.map((row) => { const [term, value, button] = ['dt', '.summary-value', 'button'].map((part) => row.querySelector(part).getBoundingClientRect()); return { top: row.getBoundingClientRect().top, beside: value.left >= term.right, last: button.left >= value.right } }))
  await rows.first().waitFor()
  const wide = await boxes()
  assert.equal(wide.length, 6, 'a line for each role')
  assert.ok(wide.every((row, at) => row.beside && row.last && (at === 0 || row.top > wide[at - 1].top)))
  await page.setViewportSize({ width: 390, height: 900 })
  await until(async () => (await boxes()).every((row) => !row.beside), 'the value under its name')
  assert.deepEqual(errors, [])
  await context.close()
})
