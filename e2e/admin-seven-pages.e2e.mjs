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
// SET-42 (TC-SET-27 UAT): the ninth page, PI Review setup, right after PO & Team mapping — Dates and reminders, Review form,
// Meeting presentation, Groups (from PO & Team mapping) and PowerPoint template, one tab each; Feature & PI setup is
// Feature setup without a PI section; remembered and linked old places open the new tab. Dates and reminders (TC-SET-42,
// TC-PIR-347, TC-PIR-348): four panels in order, the start date read-only with "Locked", the completion reminder's rules.
// UI-42 (TC-UI-38): on the Admin pages every second panel is tinted (light and dark), never on My settings.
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
const pages = ['Overview', 'Streams', 'Feature setup', 'PO & Team mapping', 'PI Review setup', 'People & access', 'Capacity & time', 'Pages & reports', 'Design defaults', 'Data & history']
// Opens the app with an Admin page (and its sections) remembered from before, as a browser of an older version had them.
// UI-42: waits until the page's top-level panels alternate — the 1st, 3rd, … the plain --surface, the 2nd, 4th, … the
// --section-alt tint (resolved in the theme in use) — and returns how many there are.
const alternating = (page) => page.waitForFunction(() => {
  const panels = [...document.querySelectorAll('section.content article.panel')].filter((panel) => !panel.parentElement.closest('article.panel'))
  const probe = document.createElement('div'); document.body.append(probe)
  probe.style.backgroundColor = 'var(--section-alt)'; const tint = getComputedStyle(probe).backgroundColor
  probe.style.backgroundColor = 'var(--surface)'; const surface = getComputedStyle(probe).backgroundColor; probe.remove()
  return panels.length > 0 && tint !== surface && panels.every((panel, index) => getComputedStyle(panel).backgroundColor === (index % 2 ? tint : surface) && panel.hasAttribute('data-section-alt') === (index % 2 === 1)) && panels.length
}).then((handle) => handle.jsonValue())
const remembered = ({ tab, sections }) => { localStorage.setItem('demand-planning-settings-tab-v1', tab); if (sections) localStorage.setItem('demand-planning-settings-section-v1', JSON.stringify(sections)) }

test('TC-SET-13: Admin has ten pages in order, opening on the Overview; old keys open their new place; a role with only PI Review setup sees PI Review setup and, read only, Lists and templates', async () => {
  const { page, context, errors } = await openPage(app, { roles: true, width: 1440, height: 1000, scale: shots ? 2 : undefined })
  await page.emulateMedia({ colorScheme: 'light' })
  await loadSample(page)
  // The seven pages, in order, in the ADMIN group of the menu.
  await adminGroup(page).locator('.nav-items button', { hasText: 'Data & history' }).waitFor({ state: 'attached' })
  const menu = await adminMenu(page)
  assert.deepEqual(menu, pages, 'the ten pages, in order (UI-52: Design defaults)')
  for (const old of ['Stream options', 'Epic & Feature setup', 'PI Review Setup', 'People & roles', 'Reports', 'Data & sharing', 'Pages & menu', 'History']) assert.ok(!menu.includes(old), `no ${old}`)
  // Admin (the Home tile, the first page) opens on the Overview.
  await openAdmin(page, 'Overview')
  assert.equal(await text(page.locator('header.topbar h1')), 'Overview')
  await page.getByRole('heading', { name: 'Latest changes' }).waitFor()
  assert.ok(await alternating(page) >= 2, 'UI-42: the Overview alternates its panels')
  await shot(page, 'admin-7-pages-overview')
  // Streams: Stream mapping (with the Epics to match per stream), Release counts, Bulk creation.
  await openAdmin(page, 'Streams')
  assert.deepEqual(await tabs(page), ['Stream mapping', 'Release counts', 'Bulk creation'])
  await page.getByRole('tab', { name: 'Stream mapping' }).click()
  await page.locator('th', { hasText: 'Epics to match' }).waitFor()
  await page.getByRole('button', { name: 'Epics to match Digital Platform Features in' }).click()
  const epics = page.getByRole('dialog', { name: 'Epics to match Digital Platform Features in' })
  await epics.waitFor()
  assert.equal(await epics.getByLabel('Stream for Feature matching').count(), 0, 'the pop-up is for DP only')
  await epics.getByRole('button', { name: 'Done' }).click()
  await epics.waitFor({ state: 'detached' })
  await shot(page, 'admin-7-pages-streams')
  await page.getByRole('tab', { name: 'Bulk creation' }).click()
  const bulk = page.getByRole('table', { name: 'Bulk creation Epics' })
  await bulk.waitFor()
  assert.deepEqual((await bulk.locator('thead th').allTextContents()).map((label) => label.trim()), ['Stream', 'Shared', 'Used'], 'the shared Epics only (SET-29)')
  // Feature setup: the four sections; PI Review setup: five; Capacity & time: five; Pages & reports: five; Design defaults: fourteen; Data & history: five.
  await openAdmin(page, 'Feature setup')
  assert.deepEqual(await tabs(page), ['Setup per Epic', 'Lists', 'User Story templates', 'Hours per User Story'])
  await openAdmin(page, 'PI Review setup')
  assert.deepEqual(await tabs(page), ['Dates and reminders', 'Review form', 'Meeting presentation', 'Teams', 'PowerPoint template'])
  await openAdmin(page, 'Capacity & time')
  assert.deepEqual(await tabs(page), ['Capacity', 'Calculation profiles', 'Hour classification', 'Thresholds', 'Month locks'])
  await page.getByRole('tab', { name: 'Capacity', exact: true }).click()
  await page.getByRole('heading', { name: 'Capacity roles' }).waitFor()
  assert.ok(await alternating(page) >= 2, 'UI-42: Capacity & time → Capacity alternates its panels')
  await openAdmin(page, 'PO & Team mapping')
  assert.deepEqual(await tabs(page), ['Product Owners', 'Team members'])
  await openAdmin(page, 'People & access')
  assert.deepEqual(await tabs(page), ['People', 'Role rights', 'Change log'], 'the Team tree is PO & Team mapping → Team members (SET-40); PAL-08: the Change log after Role rights')
  await openAdmin(page, 'Pages & reports')
  assert.deepEqual(await tabs(page), ['Menu groups & pages', 'Monthly pack', 'Broadcasts', 'App address', 'Risks, improvements, AI initiatives'])
  // UI-52: Design defaults is a page of its own, a tab per kind of component.
  await openAdmin(page, 'Design defaults')
  // The page loads with its first use: wait for its tab row, not for a time.
  await page.getByRole('tablist', { name: 'Sections' }).getByRole('tab', { name: 'Page layout' }).waitFor()
  assert.deepEqual(await tabs(page), ['Page layout', 'Panels', 'Forms', 'Pop-ups', 'Drawers', 'Tables', 'Buttons', 'Tabs & filters', 'Messages', 'KPI cards', 'Charts', 'Colours & type', 'Dates & numbers', 'UI defaults'])
  await openAdmin(page, 'Data & history')
  assert.deepEqual(await tabs(page), ['Other views', 'Connections in Git', 'Historical hours', 'Changes', 'Demo data'])
  await page.getByRole('tab', { name: 'Demo data' }).click()
  await page.getByRole('button', { name: 'Load synthetic sample dataset' }).waitFor()
  await page.getByRole('button', { name: 'Reset synthetic MVP data' }).waitFor()
  await shot(page, 'admin-7-pages-data')
  // My settings: the person's own bulk creation Epics (the Mine column, SET-29).
  await profileItem(page, 'My settings')
  await page.getByRole('tab', { name: 'Servers and PATs' }).click()
  await page.locator('section.content article.panel').nth(1).waitFor()
  assert.equal(await page.locator('section.content article.panel[data-section-alt]').count(), 0, 'UI-42: My settings is not tinted')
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
  for (const [words, header, section] of [['stream options', 'Streams', 'Stream mapping'], ['pi review setup', 'PI Review setup', 'Review form'], ['review start', 'PI Review setup', 'Dates and reminders'], ['history audit', 'Data & history', 'Changes'], ['synthetic sample', 'Data & history', 'Demo data'], ['period control', 'Capacity & time', 'Month locks']]) {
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

test('TC-SET-13: a Scrum Master whose role holds only “PI Review: set up the review form” sees PI Review setup and, read only, Lists and User Story templates in Feature setup, and no Latest changes', async () => {
  const policy = defaultPolicy(); policy.defaultRole = 'Scrum Master'; policy.roles['Scrum Master'].actions = ['pireview.setup']
  const { page, context, errors } = await openPage(app, { init: (text) => { localStorage.setItem('demand-planning-access-v1', text) }, initArg: serializeAccess(policy) })
  await adminGroup(page).locator('.nav-items button', { hasText: 'PI Review setup' }).waitFor({ state: 'attached' })
  const menu = await adminMenu(page)
  assert.ok(!menu.includes('Capacity & time'), 'no Capacity & time: none of its rights')
  assert.ok(!menu.includes('PO & Team mapping'), 'SET-42: no PO & Team mapping — its Groups moved to PI Review setup')
  await openAdmin(page, 'Feature setup')
  assert.equal(await text(page.locator('header.topbar h1')), 'Feature setup')
  assert.deepEqual(await tabs(page), ['Lists', 'User Story templates', 'Hours per User Story'], 'Lists and templates read only for everyone (SET-31); no Setup per Epic')
  await openAdmin(page, 'PI Review setup')
  assert.deepEqual(await tabs(page), ['Dates and reminders', 'Review form', 'Meeting presentation', 'Teams', 'PowerPoint template'])
  await page.getByRole('tab', { name: 'Dates and reminders' }).click()
  // PIR-251: the Scrum Master sees the start date locked, without Edit start date….
  const locked = page.locator('article.pir-start')
  await locked.getByRole('heading', { name: 'PI Review start date (locked)' }).waitFor()
  assert.equal(await text(locked.locator('.pill')), 'Locked')
  assert.equal(await locked.locator('button:not(.info-button)').count(), 0, 'no Edit start date… for the Scrum Master (only the ⓘ)')
  assert.equal(await page.getByRole('button', { name: 'Edit start date…' }).count(), 0)
  await shot(page, 'admin-7-pages-scrum-master')
  await page.getByRole('tab', { name: 'Teams' }).click()
  await page.locator('article.pir-groups-setup').getByRole('button', { name: 'Edit teams…' }).waitFor()
  // The Overview without Latest changes; Data & history without Changes and Connections in Git (SET-27).
  await openAdmin(page, 'Overview')
  await page.getByRole('heading', { name: 'Setup health' }).waitFor()
  assert.equal(await page.getByRole('heading', { name: 'Latest changes' }).count(), 0)
  await openAdmin(page, 'Data & history')
  assert.deepEqual(await tabs(page), ['Other views', 'Demo data'])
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
const piForm = (extra = {}) => `${JSON.stringify({ ...JSON.parse(serializePiFormSetup(builtInFormSetup())), ...extra, schema: 2, meeting: { teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }] } }, null, 2)}\n`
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

test('TC-SET-21: the Tool Owner finds PO & Team mapping after Feature setup — Product Owners (Edit, Save to Git), Team members (moved from People & access); Groups moved on to PI Review setup (TC-SET-27); Search and old places lead there; a Team Member sees the Product Owners read only', async () => {
  const gh = fakeGitHub({ files: { 'access.json': mappingPolicy(), 'epic-setup.json': epicSetup(), 'pi-review-form.json': piForm() } })
  const { page, context, errors } = await withGit(gh, 'owner@example.com')
  await adminGroup(page).locator('.nav-items button', { hasText: 'PO & Team mapping' }).waitFor({ state: 'attached' })
  const menu = await adminMenu(page)
  assert.equal(menu[menu.indexOf('Feature setup') + 1], 'PO & Team mapping', 'right after Feature setup')
  assert.equal(menu[menu.indexOf('PO & Team mapping') + 1], 'PI Review setup', 'SET-42: PI Review setup right after PO & Team mapping')
  await openAdmin(page, 'PO & Team mapping')
  assert.deepEqual(await tabs(page), ['Product Owners', 'Team members'])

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

  // Groups (SET-42: in PI Review setup): the summary and Edit teams… (the editor of before, without the Agenda sentence).
  await openAdmin(page, 'PI Review setup')
  await page.getByRole('tab', { name: 'Teams' }).click()
  const groups = page.locator('article.pir-groups-setup')
  await groups.getByText('1. Quality Tools (QTL) (1 Epic) · 2. General / Misc (not included in the meeting)').waitFor()
  await shot(page, 'po-team-mapping-3-groups')
  await groups.getByRole('button', { name: 'Edit teams…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit the teams' })
  assert.deepEqual(await dialog.getByRole('table', { name: 'Teams' }).locator('tbody tr td:nth-child(2)').allInnerTexts(), ['Quality Tools', 'General / Misc'])
  assert.equal(await dialog.getByLabel('Agenda sentence', { exact: true }).count(), 0)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await dialog.waitFor({ state: 'detached' })

  // Team members: the Team tree (no reporting lines yet in this repository).
  await openAdmin(page, 'PO & Team mapping')
  await page.getByRole('tab', { name: 'Team members' }).click()
  await page.getByRole('heading', { name: 'Team tree' }).waitFor()
  await page.getByText('No reporting lines yet.').waitFor()
  await shot(page, 'po-team-mapping-4-team-members')

  // The old places: Setup per Epic without the Product Owner; the Meeting presentation with a link to Groups; People &
  // access without the Team tree.
  await openAdmin(page, 'Feature setup')
  await page.getByRole('tab', { name: 'Setup per Epic' }).click()
  await page.locator('.efe-epics button', { hasText: '#100' }).click()
  await page.getByRole('heading', { name: /Tools #100/ }).first().waitFor()
  assert.equal(await page.getByRole('combobox', { name: 'Product Owner' }).count(), 0, 'Setup per Epic no longer shows the Product Owner')
  await openAdmin(page, 'PI Review setup')
  await page.getByRole('tab', { name: 'Meeting presentation' }).click()
  const meeting = page.locator('article.pir-meeting-setup')
  await meeting.getByRole('button', { name: 'Edit meeting presentation…' }).waitFor()
  assert.equal(await meeting.getByRole('button', { name: 'Edit teams…' }).count(), 0)
  await meeting.getByRole('button', { name: 'Teams tab →' }).click()
  await page.locator('header.topbar h1', { hasText: 'PI Review setup' }).waitFor()
  await page.getByRole('tab', { name: 'Teams', selected: true }).waitFor()
  await openAdmin(page, 'People & access')
  assert.deepEqual(await tabs(page), ['People', 'Role rights', 'Change log'])
  // Search settings (Ctrl K) finds each by its former words.
  for (const [words, section, header] of [['team tree', 'Team members', 'PO & Team mapping'], ['product owner', 'Product Owners', 'PO & Team mapping'], ['presenting teams', 'Teams', 'PI Review setup']]) {
    await page.keyboard.press('Control+k')
    const search = page.getByRole('dialog').filter({ hasText: 'Search settings' })
    await search.getByLabel('Search settings').fill(words)
    await search.getByLabel('Search settings').press('Enter')
    await search.waitFor({ state: 'detached' })
    await page.locator('header.topbar h1', { hasText: header }).waitFor()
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
  assert.equal(await member.page.getByRole('tablist', { name: 'Sections' }).count(), 0, 'no Team members without its right')
  assert.equal(await adminGroup(member.page).locator('.nav-items button', { hasText: 'PI Review setup' }).count(), 0, 'no PI Review setup without its right')
  assert.equal(await text(table.locator('.write-blocked')), 'View only: your role is not allowed “Edit the Epic setup”.')
  assert.equal(await table.getByRole('button', { name: 'Edit the Product Owner of Tools' }).isDisabled(), true)
  assert.deepEqual(member.errors, [])
  await member.context.close()
})

test('TC-SET-27: PI Review setup — five tabs shown one at a time, each with its panel and its save; Dates and reminders with its four panels, every second tinted, the start date locked; Feature setup keeps no PI section; old remembered places (Feature & PI setup → PI Review form, PO & Team mapping → Groups) open the new tab', async () => {
  const gh = fakeGitHub({ files: { 'access.json': mappingPolicy(), 'pi-review-form.json': piForm({ reviewStart: '2026-09-14' }) } })
  const { page, context, errors } = await withGit(gh, 'owner@example.com')
  await adminGroup(page).locator('.nav-items button', { hasText: 'PI Review setup' }).waitFor({ state: 'attached' })
  await openAdmin(page, 'PI Review setup')
  assert.deepEqual(await tabs(page), ['Dates and reminders', 'Review form', 'Meeting presentation', 'Teams', 'PowerPoint template'])
  await page.locator('.page-toolbar', { hasText: 'When PI Review starts, the fields of the PI review form' }).waitFor()
  // One tab at a time: each shows its own panel only.
  const panels = { 'Dates and reminders': 'article.pir-start', 'Review form': 'article.pir-setup', 'Meeting presentation': 'article.pir-meeting-setup', Teams: 'article.pir-groups-setup', 'PowerPoint template': 'article.pir-deck-template' }
  for (const [name, selector] of Object.entries(panels)) {
    await page.getByRole('tab', { name, exact: true }).click()
    await page.locator(selector).waitFor()
    for (const [other, otherSelector] of Object.entries(panels)) if (other !== name) assert.equal(await page.locator(otherSelector).count(), 0, `${other} hidden on ${name}`)
    await shot(page, `pi-review-setup-${name.toLowerCase().replace(/\W+/g, '-')}`)
  }
  // Dates and reminders (SET-42): the four panels in order; every second one tinted (UI-42) in light and dark.
  await page.getByRole('tab', { name: 'Dates and reminders' }).click()
  const titles = ['PI Review start date (locked)', 'Team reminder — complete your reviews', 'PI Review meeting dates', 'Completion reminder — Scrum Master, Admin, Tool Owner']
  await page.locator('article.pir-completion-setup').waitFor()
  assert.deepEqual((await page.locator('section.content article.panel h2').allTextContents()).map((title) => title.replace('ⓘ Info', '').trim()), titles)
  assert.equal(await alternating(page), 4, 'light: the 2nd and 4th panel tinted')
  await page.emulateMedia({ colorScheme: 'dark' })
  assert.equal(await alternating(page), 4, 'dark: the 2nd and 4th panel tinted')
  await page.emulateMedia({ colorScheme: 'light' })
  // PIR-251: the start date read-only with Locked, no Edit start date… for the Tool Owner either.
  const startPanel = page.locator('article.pir-start')
  assert.match(await text(startPanel.locator('.settings-summary')), /PI Review starts from\s*(?:14 Sep\w* 2026|September 14, 2026)\s*Locked/i)
  assert.equal(await startPanel.locator('button:not(.info-button)').count(), 0, 'only the ⓘ')
  assert.equal(await page.getByRole('button', { name: 'Edit start date…' }).count(), 0)
  // PIR-217: the Team reminder names both ends.
  const reminder = page.locator('article.pir-reminder-setup')
  assert.match(await text(reminder.locator('.settings-summary')), /From\s*10 days before the PI ends \(the default\)\s*Until\s*the day before the PI Review meeting \(the PI’s end date when the PI has no meeting date\)/i)
  // PIR-252: the completion reminder's rules, read-only.
  const completion = page.locator('article.pir-completion-setup')
  assert.match(await text(completion.locator('.settings-summary')), /Who\s*The Scrum Master, Admin and Tool Owner who may open PI Review.*When\s*The last 3 working days before the PI Review meeting.*How often\s*Once a day per person and PI on this computer, and once only at 100%.*One at a time\s*Never together with the Team reminder or the move pop-up\./is)
  assert.equal(await completion.locator('button:not(.info-button)').count(), 0, 'no button but the ⓘ: nothing to change')
  // A save of the reminder writes the same file and carries the start date along (the app never writes a new one).
  await reminder.getByRole('button', { name: 'Edit reminder…' }).click()
  const edit = page.getByRole('dialog', { name: 'Team reminder — complete your reviews' })
  await edit.getByLabel('Days before the PI ends').fill('20')
  await edit.getByRole('button', { name: 'Save to Git' }).click()
  await edit.waitFor({ state: 'detached' })
  await until(() => JSON.parse(gh.read('pi-review-form.json')).reminderDays === 20, 'the reminder saved in pi-review-form.json')
  assert.equal(JSON.parse(gh.read('pi-review-form.json')).reviewStart, '2026-09-14', 'the start date kept')
  assert.deepEqual(JSON.parse(gh.read('pi-review-form.json')).meeting.teams.map((team) => team.name), ['Quality Tools'], 'the groups kept')
  // The tab is remembered: Admin → PI Review setup opens on it again.
  await page.getByRole('tab', { name: 'Meeting presentation' }).click()
  await openAdmin(page, 'Feature setup')
  assert.deepEqual(await tabs(page), ['Setup per Epic', 'Lists', 'User Story templates', 'Hours per User Story'], 'no PI section on Feature setup')
  await openAdmin(page, 'PI Review setup')
  await page.getByRole('tab', { name: 'Meeting presentation', selected: true }).waitFor()
  assert.deepEqual(errors, [])
  await context.close()

  // A browser of the older version: Feature & PI setup remembered on its PI Review form; PO & Team mapping on Groups.
  for (const [sections, tab, selected] of [[{ epics: 'pireview' }, 'epics', 'Review form'], [{ mappings: 'groups' }, 'mappings', 'Teams']]) {
    const old = await openPage(app, { roles: true, init: remembered, initArg: { tab, sections } })
    await openAdmin(old.page, 'PI Review setup')
    await old.page.getByRole('tab', { name: selected, exact: true, selected: true }).waitFor()
    await openAdmin(old.page, tab === 'epics' ? 'Feature setup' : 'PO & Team mapping')
    await old.page.getByRole('tab', { name: tab === 'epics' ? 'Setup per Epic' : 'Product Owners', selected: true }).waitFor()
    assert.deepEqual(old.errors, [])
    await old.context.close()
  }
})
