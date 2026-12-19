import test from 'node:test'
import assert from 'node:assert/strict'
import { changeRights, pageSettingLists, pageSettingRows, pageSettingsLabel, settingsCatalogue, settingsFor, settingsPageOf, showsPageSettings } from '../src/pageSettings.ts'
import { adminSections } from '../src/settingsTabs.ts'
import { defaultPolicy } from '../src/access.ts'

// SET-52, SET-53 (formerly SET-32…SET-36): the page ⚙ "Settings for <page>" — which settings each page lists, and to
// whom (the rights of a role of the starting matrix; View as uses the viewed role's rights the same way). The catalogue,
// the item ⚙s and the per-setting saves are in targeted-settings.test.mjs. Synthetic data only.
const roleCan = (role) => { const actions = defaultPolicy().roles[role].actions; return (action) => actions.includes(action) }
const labels = (list) => list.map((entry) => entry.label)
const names = (page) => pageSettingLists[page].map((id) => settingsCatalogue[id].label)
const toolOwner = roleCan('Tool Owner'), scrumMaster = roleCan('Scrum Master'), teamMember = roleCan('Team Member'), admin = roleCan('Admin'), productOwner = roleCan('Product Owner')
const insights = ['Month-end forecast', 'Plan accuracy', 'Stream momentum', 'Resilience', 'Unusual months', 'Plan health', 'Persistent overload', 'Concentration'].map((name) => `Insight thresholds: ${name}`)
const pages = ['activities', 'mywork', 'mydash', 'overview', 'teamcapacity', 'pulse']

test('SET-52: the settings each page lists, in order — individual settings, not Admin sections', () => {
  assert.deepEqual(names('activities'), ['Standard deductions', 'Funded hours per day', 'Team Holidays and Training Epic', 'Calculation profiles', 'Hour classification', 'Holidays and common activities', 'Month locks', 'Setup per Epic', 'User Story templates'])
  assert.deepEqual(names('mywork'), ['Team Holidays and Training Epic', 'Setup per Epic', 'User Story templates'])
  assert.deepEqual(names('mydash'), ['Standard deductions', 'Funded hours per day', 'Utilization bands', 'Calculation profiles', 'Hour classification', 'Holidays and common activities', 'Team Holidays and Training Epic'])
  assert.deepEqual(names('overview'), ['Utilization bands', 'Standard deductions', 'Funded hours per day', 'Calculation profiles', 'Capacity roles', 'Hour classification', 'Holidays and common activities', ...insights, 'Release counts'])
  assert.deepEqual(names('teamcapacity'), ['Standard deductions', 'Funded hours per day', 'Holidays and common activities', 'Hour classification', 'Capacity roles', 'Team Holidays and Training Epic', 'Utilization bands', 'Calculation profiles', ...insights, 'Release counts'], 'CAP-82: the bands, with Actuals not completed below, on Team Capacity too; CAP-89: and the settings of Team overview’s tiles and tabs')
  assert.deepEqual(Object.keys(pageSettingRows), ['activities', 'mywork', 'mydash', 'overview', 'teamcapacity', 'pulse', 'release', 'risks', 'improvements', 'initiatives'], 'no list for the removed Planning Overview and Capacity vs Actual (NAV-56)')
  assert.deepEqual(names('pulse'), ['Release counts', 'Monthly pack setup', 'Calculation profiles', 'NPRA maximum'])
  assert.deepEqual(names('release'), ['Stream mapping', 'Release counts', 'Release Classification'])
  // REC-08: each record page lists the setup of its kind (on / off); RCF-06: and its fields, a setting of their own;
  // RFE-02: Improvements and AI Initiatives also the Epic for created Features (not Risks).
  assert.deepEqual(['risks', 'improvements', 'initiatives'].map(names), [['Risks: on / off', 'Fields of risks'], ['Improvements: on / off', 'Fields of improvements', 'Epic for created Features of improvements'], ['AI initiatives: on / off', 'Fields of AI initiatives', 'Epic for created Features of AI initiatives']])
  for (const [page, rows] of Object.entries(pageSettingRows)) {
    assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, `${page}: each setting once`)
    for (const row of rows) {
      assert.ok(row.where.trim(), `${page} · ${row.id}: says where on the page it counts`)
      assert.notEqual(settingsCatalogue[row.id].section, 'tables', 'Design defaults is not a setting of a page (it stays in Admin)')
      assert.notEqual(settingsCatalogue[row.id].tab, 'my', 'personal settings are not listed')
    }
  }
  assert.equal(pageSettingsLabel('Time Writing'), 'Settings for Time Writing')
})

test('SET-53: the rights that change an Admin section — the shared part only', () => {
  assert.deepEqual(changeRights('epics', 'setup'), ['setup.feature', 'setup.epic'], 'not “Create work items”: the person’s own version is not a shared setting')
  assert.deepEqual(changeRights('connections', 'mapping'), ['streams.manage', 'streams.options'])
  assert.deepEqual(changeRights('epics', 'templates'), ['setup.values'], 'the shared templates; My templates stay in Admin')
  assert.deepEqual(changeRights('capacity', 'classification'), ['capacity.rules', 'capacity.time'], 'the section holds two settings: Hour classification and Holidays and common activities')
  // A right that changes a setting is one of its Admin section's permissions (or the section is shown to everyone).
  for (const setting of Object.values(settingsCatalogue)) {
    const section = adminSections[setting.tab].find((item) => item.key === setting.section)
    assert.ok(section, `${setting.label}: ${setting.tab}:${setting.section} is an Admin section`)
    for (const action of setting.change) {
      assert.ok(changeRights(setting.tab, setting.section).includes(action), `${setting.label}: ${action} is a right of its section`)
      if (section.needs) assert.ok(section.needs.includes(action), `${setting.label}: ${action} is one of its Admin permissions`)
    }
  }
})

test('SET-52, SET-53: a Tool Owner gets every setting of every page; a Team Member none (no page ⚙)', () => {
  for (const page of pages) {
    assert.deepEqual(labels(settingsFor(page, toolOwner)), names(page), `${page}: every setting`)
    assert.deepEqual(settingsFor(page, teamMember), [], `${page}: nothing for a Team Member`)
    assert.equal(showsPageSettings(page, teamMember), false)
  }
  assert.deepEqual(labels(settingsFor('release', toolOwner, 'DP')), ['Stream mapping', 'Release counts', 'Release Classification'])
  assert.deepEqual(labels(settingsFor('release', toolOwner, 'CP')), ['Stream mapping', 'Release counts'], 'CP: no bulk creation Epic')
  assert.deepEqual(labels(settingsFor('release', toolOwner, 'Content')), ['Stream mapping', 'Release Classification'], 'Content: no Release counts')
  assert.deepEqual(labels(settingsFor('release', toolOwner, 'S&S IT')), ['Stream mapping'], 'a Windchill stream: its row only')
  assert.deepEqual(settingsFor('release', toolOwner), [], 'a read-only view that is not a stream has no settings')
  for (const stream of ['DP', 'CP', 'IOCC', 'Content', 'S&S IT']) assert.equal(showsPageSettings('release', teamMember, stream), false, `${stream}: no ⚙ for a Team Member`)
})

test('SET-53: a Scrum Master, an Admin and a Product Owner see only the settings their role may change; View as follows the viewed role', () => {
  // Scrum Master (starting matrix): Edit the shared Feature setup and the Epic setup — Setup per Epic, nothing else.
  assert.deepEqual(labels(settingsFor('activities', scrumMaster)), ['Setup per Epic'])
  assert.deepEqual(labels(settingsFor('mywork', scrumMaster)), ['Setup per Epic'])
  assert.deepEqual(labels(settingsFor('release', scrumMaster, 'DP')), ['Release Classification'])
  assert.deepEqual(settingsFor('release', scrumMaster, 'CP'), [], 'CP: nothing a Scrum Master may change')
  for (const page of ['overview', 'mydash', 'pulse', 'teamcapacity']) assert.equal(showsPageSettings(page, scrumMaster), false, `${page}: no ⚙ for a Scrum Master`)
  // Admin: everything but the stream mapping itself (Tool Owner) — the Epics to match keep Stream mapping in.
  assert.deepEqual(labels(settingsFor('activities', admin)), names('activities'))
  assert.deepEqual(labels(settingsFor('release', admin, 'IOCC')), ['Stream mapping', 'Release counts', 'Release Classification'])
  // Product Owner: none of these settings.
  for (const page of pages) assert.equal(showsPageSettings(page, productOwner), false, `${page}: no ⚙ for a Product Owner`)
  // A role changed in Role rights counts: only Month locks — Time Writing lists it, the other pages nothing.
  const locksOnly = (action) => action === 'capacity.periods'
  assert.deepEqual(labels(settingsFor('activities', locksOnly)), ['Month locks'])
  for (const page of pages.filter((page) => page !== 'activities')) assert.equal(showsPageSettings(page, locksOnly), false, page)
  // Holidays and common activities without the bucket rules: that setting only, not Hour classification.
  assert.deepEqual(labels(settingsFor('teamcapacity', (action) => action === 'capacity.time')), ['Holidays and common activities'])
  assert.deepEqual(labels(settingsFor('teamcapacity', (action) => action === 'capacity.rules')), ['Hour classification', ...insights], 'CAP-89: and the insight thresholds of the analysis tabs')
  // View as: the app passes the viewed role's rights — a Tool Owner viewing as a Team Member sees no ⚙.
  assert.deepEqual(settingsFor('activities', teamMember), [])
  // Fail closed: no roles file loaded → no right → no ⚙.
  for (const page of pages) assert.equal(showsPageSettings(page, () => false), false)
})

test('SET-52: which app pages have settings', () => {
  for (const page of pages) assert.equal(settingsPageOf(page), page)
  assert.equal(settingsPageOf('board', 'DP'), 'release', 'a stream’s Release Details page')
  assert.equal(settingsPageOf('windchill', 'S&S IT'), 'release', 'a Windchill export of a stream')
  assert.equal(settingsPageOf('board'), null, 'the backlog or another view')
  for (const page of ['home', 'admin', 'pireview', 'mypireview', 'docs', 'ondemand', 'bulk', 'health']) assert.equal(settingsPageOf(page), null, `${page}: no page settings (LIM-394; PI Review keeps its own ⚙)`)
})
