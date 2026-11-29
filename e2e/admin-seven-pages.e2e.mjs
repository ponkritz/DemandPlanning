import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { loadSample, openPage, profileItem, startApp, text } from './helpers.mjs'
import { fakeGitHub } from './fakeGitHub.mjs'
import { defaultPolicy, serializeAccess } from '../src/access.ts'
import { builtInFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// SET-26…SET-29 (TC-SET-13 UAT, TC-SET-14, TC-SET-15, TC-SET-16): Admin in seven pages. As a Tool Owner the menu lists the
// seven pages in order and Admin opens on the Overview; a remembered or linked old page or section ('options',
// 'pireview', 'audit', 'storage:sample', a remembered 'capacity:period') opens its new place; Streams → Stream mapping
// has the Epics to match per stream and My settings the person's own bulk creation Epics. A Scrum Master whose role holds
// only "PI Review: set up the review form" sees Feature & PI setup with the PI Review form only, and no Latest changes.
// SET-37…SET-41 (TC-SET-21 UAT): the eighth page, PO & Team mapping, right after Feature & PI setup — Product Owners
// (from Setup per Epic), Groups (from PI Review form → Meeting presentation) and Team members (the Team tree of People &
// access) — saved to a mocked GitHub in the same files as before; a Team Member sees the Product Owners read only.
// Synthetic data only (no Azure DevOps, no GitHub); every step waits for what it needs, never for a time.
let app
before(async () => { app = await startApp() })
after(async () => { await app.stop() })
const shots = process.env.ADMIN_SHOTS
const shot = async (page, name) => { if (!shots) return; mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}.png` }) }
const tabs = async (page) => (await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab').allInnerTexts()).map((label) => label.trim())
// The entries of the ADMIN group of the menu, and opening one of them.
const adminGroup = (page) => page.locator('.sidebar .nav-section', { has: page.locator('button.nav-group', { hasText: 'ADMIN' }) })
const adminMenu = async (page) => (await adminGroup(page).locator('.nav-items button').allTextContents()).map((label) => label.replace(/^\W+/, '').trim())
const openAdmin = async (page, label) => { await adminGroup(page).locator('.nav-items button', { hasText: label }).first().click(); await page.locator('header.topbar h1', { hasText: label }).waitFor(); await page.locator('.page-loading').waitFor({ state: 'detached' }) }
const pages = ['Overview', 'Streams', 'Feature & PI setup', 'PO & Team mapping', 'People & access', 'Capacity & time', 'Pages & reports', 'Data & history']
// Opens the app with an Admin page (and its sections) remembered from before, as a browser of an older version had them.
const remembered = ({ tab, sections }) => { localStorage.setItem('demand-planning-settings-tab-v1', tab); if (sections) localStorage.setItem('demand-planning-settings-section-v1', JSON.stringify(sections)) }

test('TC-SET-13: Admin has eight pages in order, opening on the Overview; old keys open their new place; a role with only PI Review setup sees the PI Review form and, read only, Lists and templates', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1440, height: 1000, scale: shots ? 2 : undefined })
  await page.emulateMedia({ colorScheme: 'light' })
  await loadSample(page)
  // The seven pages, in order, in the ADMIN group of the menu.
  await adminGroup(page).locator('.nav-items button', { hasText: 'Data & history' }).waitFor({ state: 'attached' })
  const menu = await adminMenu(page)
  assert.deepEqual(menu, pages, 'the eight pages, in order')
  for (const old of ['Stream options', 'Epic & Feature setup', 'PI Review Setup', 'People & roles', 'Reports', 'Data & sharing', 'Pages & menu', 'History']) assert.ok(!menu.includes(old), `no ${old}`)
  // Admin (the Home tile, the first page) opens on the Overview.
  await openAdmin(page, 'Overview')
  assert.equal(await text(page.locator('header.topbar h1')), 'Overview')
  await page.getByRole('heading', { name: 'Latest changes' }).waitFor()
  await shot(page, 'admin-7-pages-overview')
  // Streams: Stream mapping (with the Epics to match per stream), Release counts, Bulk creation.
  await openAdmin(page, 'Streams')
  assert.deepEqual(await tabs(page), ['Stream mapping', 'Release counts', 'Bulk creation'])
  await page.getByRole('tab', { name: 'Stream mapping' }).click()
  await page.locator('th', { hasText: 'Epics to match' }).waitFor()
  await page.getByRole('button', { name: 'Epics to match DP Features in' }).click()
  const epics = page.getByRole('dialog', { name: 'Epics to match DP Features in' })
  await epics.waitFor()
  assert.equal(await epics.getByLabel('Stream for Feature matching').count(), 0, 'the pop-up is for DP only')
  await epics.getByRole('button', { name: 'Done' }).click()
  await epics.waitFor({ state: 'detached' })
  await shot(page, 'admin-7-pages-streams')
  await page.getByRole('tab', { name: 'Bulk creation' }).click()
  const bulk = page.getByRole('table', { name: 'Bulk creation Epics' })
  await bulk.waitFor()
  assert.deepEqual((await bulk.locator('thead th').allTextContents()).map((label) => label.trim()), ['Stream', 'Shared', 'Used'], 'the shared Epics only (SET-29)')
  // Feature & PI setup: the four sections; Capacity & time: five; Pages & reports: three; Data & history: six.
  await openAdmin(page, 'Feature & PI setup')
  assert.deepEqual(await tabs(page), ['Setup per Epic', 'Lists', 'User Story templates', 'PI Review form'])
  await openAdmin(page, 'Capacity & time')
  assert.deepEqual(await tabs(page), ['Capacity', 'Calculation profiles', 'Hour classification', 'Thresholds', 'Month locks'])
  await page.getByRole('tab', { name: 'Capacity', exact: true }).click()
  await page.getByRole('heading', { name: 'Capacity roles' }).waitFor()
  await openAdmin(page, 'PO & Team mapping')
  assert.deepEqual(await tabs(page), ['Product Owners', 'Groups', 'Team members'])
  await openAdmin(page, 'People & access')
  assert.deepEqual(await tabs(page), ['People', 'Role rights'], 'the Team tree is PO & Team mapping → Team members (SET-40)')
  await openAdmin(page, 'Pages & reports')
  assert.deepEqual(await tabs(page), ['Menu groups & pages', 'Monthly pack', 'Table & chart defaults'])
  await openAdmin(page, 'Data & history')
  assert.deepEqual(await tabs(page), ['Git storage', 'Other views', 'Connections in Git', 'Historical hours', 'Changes', 'Demo data'])
  await page.getByRole('tab', { name: 'Demo data' }).click()
  await page.getByRole('button', { name: 'Load synthetic sample dataset' }).waitFor()
  await page.getByRole('button', { name: 'Reset synthetic MVP data' }).waitFor()
  await shot(page, 'admin-7-pages-data')
  // My settings: the person's own bulk creation Epics (the Mine column, SET-29).
  await profileItem(page, 'My settings')
  await page.getByRole('tab', { name: 'My bulk creation Epics' }).click()
  const mine = page.getByRole('table', { name: 'My bulk creation Epics' })
  await mine.waitFor()
  assert.deepEqual((await mine.locator('thead th').allTextContents()).map((label) => label.trim()), ['Stream', 'Mine', 'Used'])
  // Look & feel no longer holds Table and chart defaults (SET-30).
  await profileItem(page, 'Look & feel')
  assert.deepEqual(await tabs(page), ['Page layout', 'Theme and zoom', 'Start view and menu'])
  assert.deepEqual(errors, [])
  await context.close()

  // SET-28: sections remembered by an older version (Period control, Read-only sources) open where they live now.
  const opened = await openPage(app, { roles: true, init: remembered, initArg: { tab: 'audit', sections: { capacity: 'period', storage: 'sources' } } })
  await openAdmin(opened.page, 'Capacity & time')
  await opened.page.getByRole('tab', { name: 'Month locks', selected: true }).waitFor()
  await openAdmin(opened.page, 'Data & history')
  await opened.page.getByRole('tab', { name: 'Other views', selected: true }).waitFor()
  // The old names still find the new place in Search settings (Ctrl K), which opens it.
  for (const [words, header, section] of [['stream options', 'Streams', 'Stream mapping'], ['pi review setup', 'Feature & PI setup', 'PI Review form'], ['history audit', 'Data & history', 'Changes'], ['synthetic sample', 'Data & history', 'Demo data'], ['period control', 'Capacity & time', 'Month locks']]) {
    await opened.page.keyboard.press('Control+k')
    const search = opened.page.getByRole('dialog').filter({ hasText: 'Search settings' })
    await search.getByLabel('Search settings').fill(words)
    await search.getByLabel('Search settings').press('Enter')
    await search.waitFor({ state: 'detached' })
    await opened.page.locator('header.topbar h1', { hasText: header }).waitFor()
    await opened.page.getByRole('tab', { name: section, exact: true, selected: true }).waitFor()
  }
  assert.deepEqual(opened.errors, [])
  await opened.context.close()
})

test('TC-SET-13: a Scrum Master whose role holds only “PI Review: set up the review form” sees Feature & PI setup with the PI Review form and, read only, Lists and User Story templates, and no Latest changes', async () => {
  const policy = defaultPolicy(); policy.defaultRole = 'Scrum Master'; policy.roles['Scrum Master'].actions = ['pireview.setup']
  const { page, context, errors } = await openPage(app, { init: (text) => { localStorage.setItem('demand-planning-access-v1', text) }, initArg: serializeAccess(policy) })
  await adminGroup(page).locator('.nav-items button', { hasText: 'Feature & PI setup' }).waitFor({ state: 'attached' })
  const menu = await adminMenu(page)
  assert.ok(!menu.includes('Capacity & time'), 'no Capacity & time: none of its rights')
  await openAdmin(page, 'Feature & PI setup')
  assert.equal(await text(page.locator('header.topbar h1')), 'Feature & PI setup')
  assert.deepEqual(await tabs(page), ['Lists', 'User Story templates', 'PI Review form'], 'Lists and templates read only for everyone (SET-31); no Setup per Epic')
  await page.getByRole('tab', { name: 'PI Review form' }).click()
  await page.getByText('PI Review starts from').first().waitFor()
  await shot(page, 'admin-7-pages-scrum-master')
  // SET-37: PO & Team mapping with the Groups only (one section: no row of sections).
  await openAdmin(page, 'PO & Team mapping')
  await page.locator('article.pir-groups-setup').getByRole('button', { name: 'Edit groups…' }).waitFor()
  assert.equal(await page.getByRole('tablist', { name: 'Sections' }).count(), 0, 'no Product Owners or Team members without their rights')
  // The Overview without Latest changes; Data & history without Changes and Connections in Git (SET-27).
  await openAdmin(page, 'Overview')
  await page.getByRole('heading', { name: 'Setup health' }).waitFor()
  assert.equal(await page.getByRole('heading', { name: 'Latest changes' }).count(), 0)
  await openAdmin(page, 'Data & history')
  assert.deepEqual(await tabs(page), ['Git storage', 'Other views', 'Demo data'])
  await page.getByRole('tab', { name: 'Demo data' }).click()
  await page.getByRole('button', { name: 'Load synthetic sample dataset' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Reset synthetic MVP data' }).count(), 0, 'Reset needs “Shared setup in Git”')
  assert.deepEqual(errors, [])
  await context.close()
})

// SET-37…SET-41 (TC-SET-21 UAT): PO & Team mapping. Git holds the Epic setup (Tools #100 with Rita Gomez as its Product
// Owner and a Feature field, Audits #110 with a field) and a PI Review form with one group (Quality Tools: Tools).
const rita = { email: 'rita.gomez@example.com', name: 'Rita Gomez' }
const epicSetup = () => `${JSON.stringify({ schema: 1, kind: 'epic-setup', lists: [], epics: [
  { epicId: 100, epicTitle: 'Tools', fields: [{ label: 'Program', type: 'text', ifEmpty: 'optional', into: 'title' }], productOwner: rita },
  { epicId: 110, epicTitle: 'Audits', fields: [{ label: 'Site', type: 'text', ifEmpty: 'optional', into: 'description' }] },
] }, null, 2)}\n`
const piForm = () => `${JSON.stringify({ ...JSON.parse(serializePiFormSetup(builtInFormSetup())), schema: 2, meeting: { teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }] } }, null, 2)}\n`
const mappingPolicy = () => { const value = defaultPolicy(); value.defaultRole = 'Team Member'; value.members = { 'owner@example.com': ['Tool Owner'] }; return serializeAccess(value) }
async function withGit(gh, email) {
  const opened = await openPage(app, { width: 1440, height: 1000, scale: shots ? 2 : undefined, init: (mail) => {
    localStorage.setItem('demand-planning-git-storage-v1', JSON.stringify({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }))
    localStorage.setItem('demand-planning-git-token-v1', 'test-token')
    localStorage.setItem('demand-planning-work-email-v1', mail)
  }, initArg: email })
  await opened.page.emulateMedia({ colorScheme: 'light' })
  await opened.context.route('https://api.github.com/**', gh.route)
  await opened.page.reload()
  await opened.page.locator('.sidebar nav').waitFor()
  return opened
}
const until = async (check, what) => { for (const end = Date.now() + 60000; Date.now() < end;) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)) } assert.fail(`timed out waiting for ${what}`) }

test('TC-SET-21: the Tool Owner finds PO & Team mapping after Feature & PI setup — Product Owners (Edit, Save to Git), Groups (moved from the Meeting presentation, its link), Team members (moved from People & access); Search and old places lead there; a Team Member sees the Product Owners read only', async () => {
  const gh = fakeGitHub({ files: { 'access.json': mappingPolicy(), 'epic-setup.json': epicSetup(), 'pi-review-form.json': piForm() } })
  const { page, context, errors } = await withGit(gh, 'owner@example.com')
  await adminGroup(page).locator('.nav-items button', { hasText: 'PO & Team mapping' }).waitFor({ state: 'attached' })
  const menu = await adminMenu(page)
  assert.equal(menu[menu.indexOf('Feature & PI setup') + 1], 'PO & Team mapping', 'right after Feature & PI setup')
  await openAdmin(page, 'PO & Team mapping')
  assert.deepEqual(await tabs(page), ['Product Owners', 'Groups', 'Team members'])

  // Product Owners: one table for all Epics (Epic ID, Epic, Product Owner, Actions); Edit → No Product Owner → Save to Git.
  await page.getByRole('tab', { name: 'Product Owners' }).click()
  const owners = page.locator('.po-mapping')
  const row = (epic) => owners.locator('tbody tr', { hasText: epic })
  await row('Tools').filter({ hasText: 'Rita Gomez' }).waitFor()
  assert.deepEqual((await owners.locator('thead th').allTextContents()).map((label) => label.replace(/[▴▾]/g, '').trim()), ['Epic ID', 'Epic', 'Product Owner', 'Actions'])
  assert.match(await text(row('Audits')), /^110\s*Audits\s*None\s*Edit$/)
  await shot(page, 'po-team-mapping-1-product-owners')
  await owners.getByRole('button', { name: 'Edit the Product Owner of Tools' }).click()
  const editor = page.getByRole('dialog', { name: 'Product Owner of Tools' })
  await editor.getByText('Nothing changed yet.').waitFor()
  await shot(editor, 'po-team-mapping-2-edit')
  const field = editor.getByRole('combobox', { name: 'Product Owner' })
  await field.click()
  await page.getByRole('option', { name: /^No Product Owner/ }).click()
  await editor.getByRole('button', { name: 'Save to Git' }).click()
  await editor.waitFor({ state: 'detached' })
  await until(() => !/"productOwner"/.test(gh.read('epic-setup.json') ?? ''), 'the Epic setup saved without the Product Owner')
  const saved = JSON.parse(gh.read('epic-setup.json'))
  assert.deepEqual(saved.epics.find((entry) => entry.epicId === 100).fields.map((entry) => entry.label), ['Program'], 'the same file, the Feature fields of the Epic kept')
  await row('Tools').filter({ hasText: 'None' }).waitFor()

  // Groups: the summary and Edit groups… (the editor of before, without the Agenda sentence).
  await page.getByRole('tab', { name: 'Groups' }).click()
  const groups = page.locator('article.pir-groups-setup')
  await groups.getByText('1. Quality Tools (QTL) (1 Epic) · 2. General / Misc (the Features of no group, last)').waitFor()
  await shot(page, 'po-team-mapping-3-groups')
  await groups.getByRole('button', { name: 'Edit groups…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the groups' })
  assert.deepEqual(await dialog.getByRole('table', { name: 'Groups' }).locator('tbody tr td:nth-child(2)').allInnerTexts(), ['Quality Tools', 'General / Misc'])
  assert.equal(await dialog.getByLabel('Agenda sentence', { exact: true }).count(), 0)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await dialog.waitFor({ state: 'detached' })

  // Team members: the Team tree (no reporting lines yet in this repository).
  await page.getByRole('tab', { name: 'Team members' }).click()
  await page.getByRole('heading', { name: 'Team tree' }).waitFor()
  await page.getByText('No reporting lines yet.').waitFor()
  await shot(page, 'po-team-mapping-4-team-members')

  // The old places: Setup per Epic without the Product Owner; the Meeting presentation with a link to Groups; People &
  // access without the Team tree.
  await openAdmin(page, 'Feature & PI setup')
  await page.getByRole('tab', { name: 'Setup per Epic' }).click()
  await page.locator('.efe-epics button', { hasText: '#100' }).click()
  await page.getByRole('heading', { name: /Tools #100/ }).first().waitFor()
  assert.equal(await page.getByRole('combobox', { name: 'Product Owner' }).count(), 0, 'Setup per Epic no longer shows the Product Owner')
  await page.getByRole('tab', { name: 'PI Review form' }).click()
  const meeting = page.locator('article.pir-meeting-setup')
  await meeting.getByRole('button', { name: 'Edit meeting presentation…' }).waitFor()
  assert.equal(await meeting.getByRole('button', { name: 'Edit groups…' }).count(), 0)
  await meeting.getByRole('button', { name: 'PO & Team mapping →' }).click()
  await page.locator('header.topbar h1', { hasText: 'PO & Team mapping' }).waitFor()
  await page.getByRole('tab', { name: 'Groups', selected: true }).waitFor()
  await openAdmin(page, 'People & access')
  assert.deepEqual(await tabs(page), ['People', 'Role rights'])
  // Search settings (Ctrl K) finds each by its former words.
  for (const [words, section] of [['team tree', 'Team members'], ['product owner', 'Product Owners'], ['presenting teams', 'Groups']]) {
    await page.keyboard.press('Control+k')
    const search = page.getByRole('dialog').filter({ hasText: 'Search settings' })
    await search.getByLabel('Search settings').fill(words)
    await search.getByLabel('Search settings').press('Enter')
    await search.waitFor({ state: 'detached' })
    await page.locator('header.topbar h1', { hasText: 'PO & Team mapping' }).waitFor()
    await page.getByRole('tab', { name: section, exact: true, selected: true }).waitFor()
  }
  assert.deepEqual(errors, [])
  await context.close()

  // A Team Member: PO & Team mapping with the Product Owners only, read only with the reason.
  const member = await withGit(gh, 'member@example.com')
  await adminGroup(member.page).locator('.nav-items button', { hasText: 'PO & Team mapping' }).waitFor({ state: 'attached' })
  await openAdmin(member.page, 'PO & Team mapping')
  const table = member.page.locator('.po-mapping')
  await table.locator('tbody tr', { hasText: 'Tools' }).waitFor()
  assert.equal(await member.page.getByRole('tablist', { name: 'Sections' }).count(), 0, 'no Groups or Team members without their rights')
  assert.equal(await text(table.locator('.write-blocked')), 'View only: your role is not allowed “Edit the Epic setup”.')
  assert.equal(await table.getByRole('button', { name: 'Edit the Product Owner of Tools' }).isDisabled(), true)
  assert.deepEqual(member.errors, [])
  await member.context.close()
})
