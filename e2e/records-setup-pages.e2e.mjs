import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { openFor, openRecord, openRecordsPage, raw, tia, tom, until } from './recordFixture.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'

// Risks, Improvements and AI Initiatives as pages, with a setup per kind (REC-01…REC-09, UC-49): against a mocked GitHub
// (access.json; no records-setup.json and no AI initiatives file yet) and a fake dev.azure.com. Tom Owner (Tool Owner:
// "Shared setup in Git …", initiatives.manage) sets the fields of AI initiatives in Admin — Benefit required, Description
// hidden (ai-initiatives.json, RCF) — and turns Improvements off (records-setup.json): Record Improvement and the page
// Improvements are gone. Tia Member
// (Team Member) records an AI initiative with the reduced form; the page AI Initiatives shows it without a Description
// column. Pia Owner (Product Owner: initiatives.manage) changes Tia's initiative: it stays recorded by Tia. Synthetic
// data only; every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const pia = { displayName: 'Pia Owner', uniqueName: 'pia.owner@example.com' }
const policy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { [tom.uniqueName]: ['Tool Owner'], [tia.uniqueName]: ['Team Member'], [pia.uniqueName]: ['Product Owner'] }; return serializeAccess(value) }
const setupOf = (gh) => JSON.parse(gh.files()['records-setup.json'])
const listOf = (gh) => JSON.parse(gh.files()['ai-initiatives/ai-initiatives.json']).initiatives
const insights = async (page) => (await page.locator('.sidebar nav .nav-section', { has: page.locator('.nav-group', { hasText: /data insights/i }) }).locator('.nav-items button').allInnerTexts()).map((label) => label.replace(/^\W+/, '').trim())
const homeRecords = (page) => page.locator('.home-actions .home-records button').allInnerTexts()
// Admin → Pages & reports → Risks, improvements, AI initiatives → one kind.
async function openSetup(page, kind) {
  await page.locator('.sidebar nav button', { hasText: /^\W*Pages & reports$/ }).click()
  await page.locator('header.topbar h1', { hasText: 'Pages & reports' }).waitFor()
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Risks, improvements, AI initiatives', exact: true }).click()
  await page.getByRole('tablist', { name: 'Risks, improvements, AI initiatives sections' }).getByRole('tab', { name: kind, exact: true }).click()
  const panel = page.locator('.panel', { has: page.locator('.eyebrow', { hasText: new RegExp(`^SETTINGS · ${kind.toUpperCase()}$`) }) })
  await panel.waitFor()
  await panel.getByRole('button', { name: /^Edit the setup of/ }).and(page.locator(':enabled')).waitFor()
  return panel
}

test('TC-REC-01: Risks, Improvements and AI Initiatives as pages — an Admin sets the AI initiative fields and turns Improvements off, a Team Member records with the reduced form and the page shows it, a Product Owner changes another person\'s initiative', async () => {
  const gh = fakeGitHub({ files: { 'access.json': policy() } })
  const admin = await openFor(app, gh, tom.uniqueName)
  let page = admin.page
  // REC-01: the three pages end Data Insights after PI Review; the three Record buttons on Home.
  // PIR-261: the preview PI Review Testing is retired: the three pages follow PI Review.
  await until(async () => (await insights(page)).includes('People'), 'the rights read from Git (the page People needs “Edit people”)')
  assert.deepEqual((await insights(page)).slice(-4), ['People', 'Risks', 'Improvements', 'AI Initiatives'])
  await page.locator('.home-actions').getByRole('button', { name: 'Record AI Initiative', exact: true }).waitFor()
  assert.deepEqual(await homeRecords(page), ['Risk', 'Improvement', 'AI Initiative'], 'NAV-58: shown without "Record"')

  // REC-07, RCF-01, RCF-06: AI initiatives — Benefit required, Description hidden, in Fields of AI initiatives; saved
  // with the initiatives (ai-initiatives.json, schema 2), not in records-setup.json.
  let panel = await openSetup(page, 'AI initiatives')
  assert.match(await text(panel), /Recording On Fields Set in Fields of AI initiatives.*Never — the built-in setup/)
  const fields = page.locator('.panel', { has: page.locator('.eyebrow', { hasText: /^SETTINGS · AI INITIATIVES · FIELDS$/ }) })
  await fields.getByRole('button', { name: 'Edit the fields of AI initiatives…' }).and(page.locator(':enabled')).click()
  let editor = page.getByRole('dialog', { name: 'Edit the fields of AI initiatives' })
  for (const [name, mode] of [['Benefit', 'required'], ['Description', 'hidden']]) {
    await editor.getByRole('button', { name: `Edit ${name}…`, exact: true }).click()
    const field = page.getByRole('dialog', { name: `Edit ${name}`, exact: true })
    await field.getByRole('combobox', { name: 'Shown' }).selectOption(mode)
    await field.getByRole('button', { name: 'Change field' }).click()
    await field.waitFor({ state: 'detached' })
  }
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await until(() => gh.files()['ai-initiatives/ai-initiatives.json'], 'ai-initiatives.json in Git')
  const stored = JSON.parse(gh.files()['ai-initiatives/ai-initiatives.json'])
  assert.equal(stored.schema, 2)
  assert.deepEqual(Object.fromEntries(stored.setup.fields.map((field) => [field.key, field.mode])), { title: 'required', tool: 'required', status: 'required', benefit: 'required', description: 'hidden', features: 'optional' })
  assert.equal(stored.setup.changedBy, 'Tom Owner')
  assert.deepEqual(stored.initiatives, [])
  assert.doesNotMatch(gh.files()['ai-initiatives/ai-initiatives.json'], /@|test-token/, 'no e-mail address and no token')
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^AI initiatives: fields changed by Tom Owner/)
  assert.equal(gh.files()['records-setup.json'], undefined, 'the fields are not in the records setup')
  await fields.locator('.settings-summary', { hasText: 'Required' }).waitFor()

  // REC-06: Improvements off — asked first, naming what is hidden for everyone; nothing is removed.
  panel = await openSetup(page, 'Improvements')
  await panel.getByRole('button', { name: 'Edit the setup of improvements…' }).click()
  editor = page.getByRole('dialog', { name: 'Edit the setup of improvements' })
  await editor.getByRole('combobox', { name: 'Recording' }).selectOption('off')
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  const asking = page.getByRole('dialog', { name: 'Turn Improvements off?' })
  assert.match(await text(asking), /Record Improvement and the page Improvements under Data Insights\. Nothing is removed/)
  await asking.getByRole('button', { name: 'Turn Improvements off' }).click()
  await until(() => gh.files()['records-setup.json'] && setupOf(gh).improvements.on === false, 'Improvements off in Git')
  assert.equal(setupOf(gh).initiatives.on, true, 'the other kind is kept')
  await until(async () => !(await insights(page)).includes('Improvements'), 'Improvements out of the menu')
  assert.deepEqual((await insights(page)).slice(-3), ['People', 'Risks', 'AI Initiatives'])
  assert.deepEqual(admin.errors, [])
  await admin.context.close()

  // REC-06, REC-07: Tia Member — no Record Improvement; the AI initiative form without Description, Benefit required.
  const member = await openFor(app, gh, tia.uniqueName)
  page = member.page
  await page.locator('.home-actions').getByRole('button', { name: 'Record AI Initiative', exact: true }).waitFor()
  // Until records-setup.json is read every kind is on (LIM-468): wait for the setup from Git to apply.
  await until(async () => (await homeRecords(page)).join('|') === 'Risk|AI Initiative', 'the setup from Git applied on Home')
  assert.ok(!(await insights(page)).includes('Improvements'))
  const dialog = await openRecord(page, 'Record AI Initiative', 'Record AI initiative', 'The AI initiative has no title.')
  assert.deepEqual((await dialog.locator('.risk-block > label').allInnerTexts()).map((label) => label.split('\n')[0].trim()), ['Initiative', 'Tool', 'Status', 'Benefit'])
  assert.equal(await dialog.getByRole('textbox', { name: 'AI initiative 1: description' }).count(), 0)
  await dialog.getByRole('textbox', { name: 'AI initiative 1: title' }).fill('Summaries of review minutes')
  await dialog.getByRole('combobox', { name: 'AI initiative 1: tool' }).fill('Claude')
  await page.keyboard.press('Escape')
  await dialog.locator('.risk-actions .write-blocked', { hasText: 'The AI initiative has no benefit.' }).waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Save to Git' }).isDisabled(), true)
  await dialog.getByRole('textbox', { name: 'AI initiative 1: benefit' }).fill('Minutes ready the same day')
  await dialog.getByRole('button', { name: 'Save to Git' }).click()
  await dialog.waitFor({ state: 'detached' })
  const [saved] = listOf(gh)
  assert.deepEqual({ title: saved.title, description: saved.description, benefit: saved.benefit, by: saved.by }, { title: 'Summaries of review minutes', description: '', benefit: 'Minutes ready the same day', by: 'Tia Member' })
  // REC-01, REC-07: the page — the count, no Description column, the recorder's actions.
  let table = await openRecordsPage(page, 'AI Initiatives')
  assert.equal(await text(table.locator('.record-count')), '1 of 1 AI initiatives · 1 not stopped')
  assert.deepEqual((await table.locator('thead th').allInnerTexts()).map((cell) => cell.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean), ['initiative', 'tool', 'status', 'benefit', 'features', 'recorded by', 'recorded', 'actions'])
  const mine = table.locator('tbody tr', { hasText: 'Summaries of review minutes' })
  assert.deepEqual(await mine.getByRole('button').allInnerTexts(), ['Change…', 'Remove…'])
  assert.deepEqual(member.errors, [])
  await member.context.close()

  // REC-02, REC-05: Pia Owner (Product Owner: initiatives.manage) changes Tia's initiative; it stays recorded by Tia.
  const owner = await openFor(app, gh, pia.uniqueName, { more: [raw(208, 'Feature', 'Review minutes template', 100, pia)] })
  page = owner.page
  table = await openRecordsPage(page, 'AI Initiatives')
  const theirs = table.locator('tbody tr', { hasText: 'Summaries of review minutes' })
  assert.match(await text(theirs), /Tia Member/)
  assert.deepEqual(await theirs.getByRole('button').allInnerTexts(), ['↑', '↓', 'Change…', 'Create Feature…', 'Remove…'], 'a manager also has ↑ ↓ (REC-11) and Create Feature… (RFE-01)')
  await theirs.getByRole('button', { name: 'Change Summaries of review minutes…' }).click()
  const change = page.getByRole('dialog', { name: 'Change AI initiative', exact: true })
  assert.match(await text(change), /Recorded by Tia Member on .*; it stays recorded by them, and the change is stored with your name\./)
  assert.equal(await change.getByRole('textbox', { name: 'AI initiative: description' }).count(), 0, 'hidden in the Change… pop-up too')
  await change.getByRole('combobox', { name: 'AI initiative: status' }).selectOption('in-use')
  await change.getByRole('button', { name: 'Save to Git' }).click()
  await change.waitFor({ state: 'detached' })
  await until(() => listOf(gh)[0].status === 'in-use', 'the change in Git')
  assert.deepEqual([listOf(gh)[0].by, listOf(gh)[0].changedBy], ['Tia Member', 'Pia Owner'])
  assert.match(gh.writes.filter((write) => !write.paths.some((path) => path.endsWith('-history.json'))).at(-1).message, /^AI initiatives: 1 changed by Pia Owner \[saved /)
  await theirs.locator('td', { hasText: /^In use$/ }).waitFor()
  assert.equal(gh.files()['improvements/improvements.json'], undefined, 'nothing was written for the kind turned off')
  assert.deepEqual(owner.errors, [])
  await owner.context.close()
})
