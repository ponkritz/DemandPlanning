import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { adminSections, pickSection, readSettingsSections, readSettingsTab, rememberedSection, resolveSettings, saveSettingsSection, sectionAllowed, sectionsFor, settingsLabel, settingsPages, settingsPagesFor, settingsSectionKey, settingsTabKey, shownSettingsTab, subSectionsFor, subSectionsKey } from '../src/settingsTabs.ts'
import { searchSettings, settingsIndex } from '../src/adminOverview.ts'
import { setupSteps } from '../src/setupGuide.ts'
import { defaultPolicy, rightsFor } from '../src/access.ts'
import { pagesOfFile } from '../src/gitWatch.ts'
import { appShellSource } from './app-shell-source.mjs'

// SET-26…SET-29, SET-37…SET-43, UI-52: Admin in ten pages — the pages and their sections, who sees which (the union of the sections'
// rights), and every former page and section opening where it lives now. Synthetic data only.
const can = (...allowed) => (action) => allowed.includes(action)
const memory = (entries = {}) => { const data = { ...entries }; return { getItem: (key) => data[key] ?? null, setItem: (key, value) => { data[key] = String(value) }, removeItem: (key) => { delete data[key] } } }

test('SET-26, SET-42, UI-52: ten Admin pages in order, each with its sections (TC-SET-13)', () => {
  assert.deepEqual(settingsPages.map((page) => page.label), ['Overview', 'Streams', 'Feature setup', 'PO & Team mapping', 'PI Review setup', 'People & access', 'Capacity & time', 'Pages & reports', 'Design defaults', 'Data & history'])
  assert.deepEqual(settingsPages.map((page) => page.key), ['home', 'connections', 'epics', 'mappings', 'pireview', 'resources', 'capacity', 'pages', 'design', 'storage'], 'the keys of the pages that stay are kept')
  const labels = (key) => adminSections[key].map((section) => section.label)
  assert.deepEqual(labels('connections'), ['Stream mapping', 'Release counts', 'Bulk creation'])
  assert.deepEqual(labels('epics'), ['Setup per Epic', 'Lists', 'User Story templates', 'Hours per User Story'], 'SET-42: no PI section left')
  assert.deepEqual(labels('mappings'), ['Product Owners', 'Team members'], 'SET-42: Groups is in PI Review setup')
  assert.deepEqual(labels('pireview'), ['Dates and reminders', 'Review form', 'Meeting presentation', 'Teams', 'PowerPoint template'])
  assert.deepEqual(labels('resources'), ['People', 'Role rights', 'Change log'], 'the Team tree is Team members of PO & Team mapping (SET-40); PAL-08: the Change log after Role rights')
  assert.deepEqual(labels('capacity'), ['Capacity', 'Calculation profiles', 'Hour classification', 'Thresholds', 'Month locks'])
  assert.deepEqual(labels('pages'), ['Menu groups & pages', 'Monthly pack', 'Broadcasts', 'App address', 'Risks, improvements, AI initiatives'], 'REC-08, BRD-02; UI-52: Design defaults is a page of its own')
  assert.deepEqual(labels('design'), ['Page layout', 'Panels', 'Forms', 'Pop-ups', 'Drawers', 'Tables', 'Buttons', 'Tabs & filters', 'Messages', 'KPI cards', 'Charts', 'Colours & type', 'Dates & numbers', 'UI defaults'], 'UI-52, UI-59: a tab per kind of component of UI-STANDARDS')
  assert.deepEqual(labels('storage'), ['Other views', 'Connections in Git', 'Historical hours', 'Changes', 'Demo data'], 'SET-55: Git storage is in My settings')
  assert.ok(!Object.values(adminSections).flat().some((section) => /Read-only sources|Period control|Capacity roles|History$/.test(section.label)), 'no section of the old names (Read-only sources removed)')
})

test('SET-37, SET-42: PO & Team mapping right after Feature setup — Product Owners and Team members, each with the right it had before (TC-SET-22)', () => {
  const at = settingsPages.findIndex((page) => page.key === 'mappings')
  assert.equal(settingsPages[at - 1].key, 'epics', 'right after Feature setup')
  assert.equal(settingsLabel('mappings'), 'PO & Team mapping')
  assert.deepEqual(adminSections.mappings.map((section) => [section.key, section.scope]), [['owners', 'everyone'], ['members', 'everyone']])
  // The rights where each section lived before: Setup per Epic (EPS-11), the Team tree (CAP-62).
  const setup = adminSections.epics.find((section) => section.key === 'setup').needs
  assert.deepEqual(adminSections.mappings.map((section) => section.needs), [setup, ['people.edit']])
  assert.deepEqual(settingsPages.find((page) => page.key === 'mappings').needs.sort(), ['azure.write', 'people.edit', 'setup.epic', 'setup.feature'])
  // Shown with a right of one of its sections; the other sections hidden; nobody else (the Overview instead).
  assert.deepEqual(sectionsFor('mappings', can('pireview.setup')).map((section) => section.key), [], 'SET-42: Groups moved to PI Review setup')
  assert.deepEqual(sectionsFor('mappings', can('people.edit')).map((section) => section.key), ['members'])
  assert.deepEqual(sectionsFor('mappings', can('azure.write')).map((section) => section.key), ['owners'], 'read only, as in Setup per Epic before')
  assert.equal(shownSettingsTab('mappings', can()), 'home')
  assert.ok(!settingsPagesFor(can()).some((page) => page.key === 'mappings'))
  // The starting matrix: a Team Member and a Scrum Master see the Product Owners (read only); a Tool Owner both.
  const policy = defaultPolicy(); policy.members = { 'tm@example.com': ['Team Member'], 'sm@example.com': ['Scrum Master'], 'to@example.com': ['Tool Owner'] }
  const of = (email) => { const rights = rightsFor(policy, email); return (key) => rights.actions.has(key) }
  assert.deepEqual(sectionsFor('mappings', of('tm@example.com')).map((section) => section.key), ['owners'])
  assert.deepEqual(sectionsFor('mappings', of('sm@example.com')).map((section) => section.key)[0], 'owners')
  assert.deepEqual(sectionsFor('mappings', of('to@example.com')).map((section) => section.key), ['owners', 'members'])
  // The same files: newer data in Git for the Epic setup is named on this page too (GIT-18); the PI Review form only on PI Review setup (SET-42).
  assert.ok(pagesOfFile('data/epic-setup.json', 'data/planning-data.json').pages.includes('admin:mappings'))
  assert.deepEqual(pagesOfFile('data/pi-review-form.json', 'data/planning-data.json').pages, ['admin:pireview'])
})

test('SET-41: the Team tree opens Team members; Search settings finds the sections by their former places (TC-SET-23)', () => {
  assert.deepEqual(resolveSettings('resources', 'tree'), { tab: 'mappings', section: 'members' })
  assert.deepEqual(resolveSettings('resources', 'people'), { tab: 'resources', section: 'people' }, 'People stays')
  const saved = globalThis.localStorage
  try {
    globalThis.localStorage = memory({ [settingsTabKey]: 'resources', [settingsSectionKey]: JSON.stringify({ resources: 'tree' }) })
    assert.equal(readSettingsTab(), 'resources')
    assert.equal(rememberedSection('resources'), undefined, 'the Team tree remembered on People & access: its first section')
  } finally { globalThis.localStorage = saved }
  const find = (words) => searchSettings(words).map((entry) => `${entry.tab}:${entry.section}`)[0]
  assert.equal(find('team tree'), 'mappings:members')
  assert.equal(find('product owner'), 'mappings:owners')
  assert.equal(find('presenting teams'), 'pireview:groups', 'SET-42: Groups is in PI Review setup')
  assert.equal(find('edit groups'), 'pireview:groups')
  assert.equal(find('edit teams'), 'pireview:groups', 'PIR-292: the tab is named Teams')
  assert.ok(!settingsIndex.some((entry) => entry.tab === 'resources' && entry.section === 'tree'), 'one entry per setting')
})

test('SET-27: a page for the holders of a right of one of its sections; sections without the right hidden (TC-SET-14)', () => {
  // A role with only “PI Review: set up the review form”: PI Review setup, and Feature setup read only (SET-31, SET-42).
  const only = can('pireview.setup')
  assert.ok(settingsPagesFor(only).some((page) => page.key === 'epics'))
  assert.deepEqual(sectionsFor('epics', only).map((section) => section.key), ['lists', 'templates', 'storyhours'], 'Lists and User Story templates are shown to everyone, read only (SET-31)')
  assert.equal(shownSettingsTab('pireview', only), 'pireview')
  assert.equal(shownSettingsTab('pireview', can()), 'home', 'SET-42: PI Review setup only for the holders of the right')
  // Capacity & time: the union of its sections' rights (Capacity roles count).
  assert.deepEqual(settingsPages.find((page) => page.key === 'capacity').needs.sort(), ['capacity.periods', 'capacity.rules', 'capacity.settings', 'capacity.time', 'people.capacityRoles'])
  assert.deepEqual(sectionsFor('capacity', can('people.capacityRoles')).map((section) => section.key), ['capacity'])
  assert.deepEqual(sectionsFor('capacity', can('capacity.time')).map((section) => section.key), ['classification'])
  assert.equal(shownSettingsTab('capacity', can()), 'home', 'a page the viewer may not see opens the Overview (no longer Streams)')
  // Changes, Connections in Git and Historical hours need their rights; Demo data and Git storage are everyone's.
  assert.deepEqual(sectionsFor('storage', can()).map((section) => section.key), ['views', 'sample'])
  assert.deepEqual(sectionsFor('storage', can('storage.shared')).map((section) => section.key), ['views', 'shared', 'changes', 'sample'])
  assert.equal(sectionAllowed('my', 'bulk', can()), true, 'My settings is everyone’s')
  // The starting matrix: a Team Member sees Setup per Epic (their own version of the Feature setup) and, read only, Lists and User Story templates (SET-31).
  const policy = defaultPolicy(); policy.members = { 'tm@example.com': ['Team Member'], 'sm@example.com': ['Scrum Master'] }
  const of = (email) => { const rights = rightsFor(policy, email); return (key) => rights.actions.has(key) }
  assert.deepEqual(sectionsFor('epics', of('tm@example.com')).map((section) => section.key), ['setup', 'lists', 'templates', 'storyhours'])
  assert.deepEqual(sectionsFor('epics', of('sm@example.com')).map((section) => section.key), ['setup', 'lists', 'templates', 'storyhours'])
  assert.deepEqual(sectionsFor('pireview', of('sm@example.com')).map((section) => section.key), ['start', 'form', 'meeting', 'groups', 'template'])
  assert.deepEqual(sectionsFor('pireview', of('tm@example.com')).map((section) => section.key), [])
  assert.deepEqual(sectionsFor('connections', of('tm@example.com')).map((section) => section.key), ['mapping', 'counts'], 'the shared Bulk creation needs “Streams: …”')
})

test('SET-28: every former page and section opens where it lives now (TC-SET-15)', () => {
  const where = (tab, section) => resolveSettings(tab, section)
  const cases = [
    [['options'], { tab: 'connections', section: 'mapping' }], [['options', 'epics'], { tab: 'connections', section: 'mapping' }],
    [['options', 'counts'], { tab: 'connections', section: 'counts' }], [['options', 'bulk'], { tab: 'connections', section: 'bulk' }],
    [['epics', 'pireview'], { tab: 'pireview', section: 'form' }], [['mappings', 'groups'], { tab: 'pireview', section: 'groups' }], [['resources', 'capacity-roles'], { tab: 'capacity', section: 'capacity' }],
    [['capacity', 'rules'], { tab: 'capacity', section: 'classification' }], [['capacity', 'time'], { tab: 'capacity', section: 'classification' }],
    [['capacity', 'insights'], { tab: 'capacity', section: 'thresholds' }], [['capacity', 'period'], { tab: 'capacity', section: 'locks' }],
    [['capacity', 'history'], { tab: 'storage', section: 'history' }], [['history'], { tab: 'storage', section: 'history' }],
    [['pack'], { tab: 'pages', section: 'pack' }], [['pack', 'pack'], { tab: 'pages', section: 'pack' }], [['look', 'tables'], { tab: 'design', section: 'tables' }], [['tables'], { tab: 'design', section: 'tables' }], [['pages', 'tables'], { tab: 'design', section: 'tables' }], [['pack', 'tables'], { tab: 'design', section: 'tables' }],
    [['storage', 'sources'], { tab: 'storage', section: 'views' }], [['connections', 'sources'], { tab: 'storage', section: 'views' }],
    [['storage', 'sample'], { tab: 'storage', section: 'sample' }], [['audit'], { tab: 'storage', section: 'changes' }],
    [['resources', 'tree'], { tab: 'mappings', section: 'members' }],
  ]
  for (const [[tab, section], expected] of cases) assert.deepEqual(where(tab, section), expected, `${tab}${section ? `:${section}` : ''}`)
  // Every redirect lands on a section that exists.
  for (const [, { tab, section }] of cases) assert.ok(adminSections[tab].some((entry) => entry.key === section), `${tab}:${section} exists`)
  assert.equal(settingsLabel('audit'), 'Data & history'); assert.equal(settingsLabel('options'), 'Streams'); assert.equal(settingsLabel('pack'), 'Pages & reports')
  // Every Search settings entry opens a page and section that exist (or My settings / Look & feel).
  for (const entry of settingsIndex) if (adminSections[entry.tab] && entry.section) assert.ok(adminSections[entry.tab].some((section) => section.key === entry.section), `${entry.label} → ${entry.tab}:${entry.section}`)
})

test('SET-28: a remembered page or section of before opens where it lives now; the Overview by default (TC-SET-15)', () => {
  const saved = globalThis.localStorage
  try {
    globalThis.localStorage = memory({ [settingsTabKey]: 'audit', [settingsSectionKey]: JSON.stringify({ capacity: 'period', storage: 'sources', epics: 'lists', resources: 'capacity-roles' }) })
    assert.equal(readSettingsTab(), 'storage')
    assert.equal(rememberedSection('capacity'), 'locks')
    assert.equal(rememberedSection('storage'), 'views')
    assert.equal(rememberedSection('epics'), 'lists')
    assert.equal(rememberedSection('resources'), undefined, 'moved to another page: the first section of this one')
    globalThis.localStorage = memory()
    assert.equal(readSettingsTab(), 'home', 'nothing remembered: the Overview')
  } finally { globalThis.localStorage = saved }
})

test('SET-42: PI Review setup — a page of its own with a tab each (Dates and reminders, Review form, Meeting presentation, Groups, PowerPoint template); old links and remembered tabs open it on the right tab; the rights as before (TC-SET-27)', () => {
  const at = settingsPages.findIndex((page) => page.key === 'pireview')
  assert.equal(settingsPages[at - 1].key, 'mappings', 'right after PO & Team mapping')
  assert.equal(settingsLabel('pireview'), 'PI Review setup')
  assert.equal(settingsLabel('epics'), 'Feature setup', 'nothing of PI Review is left on Feature setup')
  assert.deepEqual(adminSections.pireview.map((section) => [section.key, section.label]), [['start', 'Dates and reminders'], ['form', 'Review form'], ['meeting', 'Meeting presentation'], ['groups', 'Teams'], ['template', 'PowerPoint template']])
  assert.ok(adminSections.pireview.every((section) => section.scope === 'everyone' && section.needs.join() === 'pireview.setup'), '“PI Review: set up the review form”, as in Feature & PI setup and PO & Team mapping before')
  assert.deepEqual(settingsPages.find((page) => page.key === 'pireview').needs, ['pireview.setup'])
  assert.ok(!Object.values(adminSections).flat().some((section) => section.key === 'pireview'), 'no section named after the old one')
  // Old links: the former page (PI Review Setup), the former section (Feature & PI setup → PI Review form), the Groups of PO & Team mapping.
  assert.deepEqual(resolveSettings('pireview'), { tab: 'pireview' })
  assert.deepEqual(resolveSettings('epics', 'pireview'), { tab: 'pireview', section: 'form' })
  assert.deepEqual(resolveSettings('mappings', 'groups'), { tab: 'pireview', section: 'groups' })
  assert.deepEqual(resolveSettings('pireview', 'meeting'), { tab: 'pireview', section: 'meeting' })
  // Remembered tabs of before: Feature & PI setup on its PI Review form, PO & Team mapping on Groups.
  const saved = globalThis.localStorage
  try {
    globalThis.localStorage = memory({ [settingsTabKey]: 'epics', [settingsSectionKey]: JSON.stringify({ epics: 'pireview', capacity: 'locks' }) })
    assert.equal(readSettingsTab(), 'pireview')
    assert.equal(rememberedSection('pireview'), 'form')
    assert.deepEqual(readSettingsSections(), { capacity: 'locks', pireview: 'form' }, 'remembered on the new page; Feature setup opens its first section next time')
    assert.equal(readSettingsTab(), 'pireview', 'the next visit too')
    globalThis.localStorage = memory({ [settingsTabKey]: 'mappings', [settingsSectionKey]: JSON.stringify({ mappings: 'groups' }) })
    assert.equal(readSettingsTab(), 'pireview')
    assert.equal(rememberedSection('pireview'), 'groups')
    globalThis.localStorage = memory({ [settingsTabKey]: 'mappings', [settingsSectionKey]: JSON.stringify({ mappings: 'members' }) })
    assert.equal(readSettingsTab(), 'mappings', 'a section that stays: the page stays')
    globalThis.localStorage = memory({ [settingsTabKey]: 'pireview' })
    assert.equal(readSettingsTab(), 'pireview', 'the key of the former page PI Review Setup')
  } finally { globalThis.localStorage = saved }
  // The new-data notice of the PI Review form file is shown on PI Review setup only (someone may be editing it there).
  assert.deepEqual(pagesOfFile('data/pi-review-form.json', 'data/planning-data.json').pages, ['admin:pireview'])
  // The ⚙ of My PI Review and PI Review opens the Review form; Meeting presentation's link opens the tab Groups.
  const app = appShellSource()
  assert.match(app, /openFormSetup: \(\) => openSettings\('pireview', 'form'\)/)
  assert.match(app, /onOpenGroups=\{\(\) => openSettings\('pireview', 'groups'\)\}/)
  const admin = readFileSync(new URL('../src/pages/AdminPage.tsx', import.meta.url), 'utf8')
  for (const part of ['start', 'form', 'meeting', 'template']) assert.match(admin, new RegExp(`${part}: piReview\\?\\.\\('${part}'\\)`), part)
  assert.match(admin, /groups: piGroups,/)
  assert.match(admin, /tab === 'pireview' && <SectionTabs page="pireview"/)
})

test('TC-SET-42: the tab Review start is named Dates and reminders — its key stays start, Search settings finds it by the new and the old words; its four panels in order', () => {
  assert.deepEqual(adminSections.pireview[0], { key: 'start', label: 'Dates and reminders', scope: 'everyone', actions: [{ label: 'Edit dates and reminders', needs: ['pireview.setup'] }], needs: ['pireview.setup'] })
  assert.deepEqual(resolveSettings('pireview', 'start'), { tab: 'pireview', section: 'start' }, 'the key of before opens it')
  const first = (words) => { const entry = searchSettings(words)[0]; return entry && `${entry.tab}:${entry.section}:${entry.label}` }
  for (const words of ['dates and reminders', 'review start', 'pi review starts from', 'start date', 'locked', 'team reminder', 'completion reminder', 'meeting date'])
    assert.equal(first(words), 'pireview:start:Dates and reminders', words)
  assert.ok(!settingsIndex.some((entry) => entry.label === 'Review start'), 'no entry of the old name')
  const page = readFileSync(new URL('../src/pages/PiReviewSetupPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /if \(part === 'start'\) return <><ReviewStartPanel store=\{store\} \/><ReviewReminderPanel [^>]*\/><ReviewMeetingPanel [^>]*\/><CompletionReminderPanel \/>\{queue\}<\/>/, 'start date, Team reminder, meeting dates, completion reminder')
  const panels = readFileSync(new URL('../src/components/PiFormSetupPanel.tsx', import.meta.url), 'utf8')
  for (const title of ['title="PI Review start date (locked)"', "const teamReminderTitle = 'Team reminder — complete your reviews'", 'title="PI Review meeting dates"', 'title={`Completion reminder — ${completionRoles.join(\', \')}`}'])
    assert.ok(panels.includes(title), title)
  assert.equal((panels.match(/<Modal title=\{teamReminderTitle\}/g) ?? []).length, 1, 'the reminder pop-up is named as its panel')
  assert.equal((panels.match(/<Modal title="PI Review meeting dates"/g) ?? []).length, 1, 'the meeting pop-up is named as its panel')
})

test('SET-43: three levels of Admin navigation — a section can have sub-sections, a second row of tabs, each with its own rights and remembered apart (TC-SET-28)', () => {
  const page = adminSections.pireview, before = [...page]
  page.push({ key: 'nested', label: 'Nested', scope: 'everyone', needs: ['pireview.setup'], children: [
    { key: 'one', label: 'One', scope: 'everyone' },
    { key: 'two', label: 'Two', scope: 'everyone', needs: ['people.edit'] },
  ] })
  const saved = globalThis.localStorage
  try {
    assert.deepEqual(subSectionsFor('pireview', 'nested', can('pireview.setup')).map((child) => child.key), ['one'], 'a sub-section without the right is hidden')
    assert.deepEqual(subSectionsFor('pireview', 'nested', can('pireview.setup', 'people.edit')).map((child) => child.key), ['one', 'two'])
    assert.deepEqual(subSectionsFor('pireview', 'nested', can('people.edit')), [], 'nothing without the right of the section itself')
    assert.deepEqual(subSectionsFor('pireview', 'form', can('pireview.setup')), [], 'a section without sub-sections: no second row')
    assert.deepEqual(subSectionsFor('pireview', 'missing', () => true), [])
    assert.equal(subSectionsKey('pireview', 'nested'), 'pireview:nested')
    // Remembered apart from the page's own section; a remembered sub-section is not taken for a moved section.
    globalThis.localStorage = memory()
    saveSettingsSection('pireview', 'nested'); saveSettingsSection(subSectionsKey('pireview', 'nested'), 'two')
    assert.equal(rememberedSection('pireview'), 'nested')
    assert.equal(rememberedSection('pireview:nested'), 'two')
    assert.equal(pickSection(subSectionsFor('pireview', 'nested', can('pireview.setup')).map((child) => child.key), rememberedSection('pireview:nested')), 'one', 'a remembered sub-section the viewer may not see: the first')
  } finally { page.splice(0, page.length, ...before); globalThis.localStorage = saved }
  // The Admin page renders a section with children as a nested SectionTabs (the second row), its nodes 'section:sub'.
  const admin = readFileSync(new URL('../src/pages/AdminPage.tsx', import.meta.url), 'utf8')
  assert.match(admin, /section\.children\?\.length\s*\? <SectionTabs page=\{subSectionsKey\(page, section\.key\)\} label=\{`\$\{section\.label\} sections`\}/)
  assert.match(admin, /nodes\[`\$\{section\.key\}:\$\{child\.key\}`\]/)
  assert.match(readFileSync(new URL('../src/components/SectionTabs.tsx', import.meta.url), 'utf8'), /page: SettingsTab \| SubSectionsKey/)
})

test('SET-55: Git storage is in My settings → Servers and PATs — every old place, the Get started step and Search settings open it there (TC-SET-41)', () => {
  for (const [tab, section] of [['storage', 'git'], ['storage', 'load']]) assert.deepEqual(resolveSettings(tab, section), { tab: 'my', section: 'servers' }, `${tab}:${section}`)
  assert.equal(adminSections.storage.some((section) => section.key === 'git'), false, 'not a section of Data & history')
  const step = setupSteps({ gitConnected: false, gitReadOnly: false, timeWriting: false, email: '', pat: false, fetched: false, sample: false, canManage: false, streams: [] }).find((entry) => entry.id === 'git')
  assert.deepEqual([step.tab, step.section], ['my', 'servers'])
  assert.match(step.how[0], /^My settings → Servers and PATs/)
  const found = searchSettings('git storage token repository')
  assert.ok(found.length && found.every((entry) => !(entry.tab === 'storage' && entry.section === 'git')), 'no Search settings entry for the old place')
  assert.ok(found.some((entry) => entry.tab === 'my' && entry.section === 'servers'), 'Search settings finds Servers and PATs')
})
