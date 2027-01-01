import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actions, areas, defaultPolicy, parseAccess, rightsFor, serializeAccess, setCell } from '../src/access.ts'
import { initiativeRecords } from '../src/aiInitiatives.ts'
import { improvementRecords } from '../src/improvements.ts'
import { slideMakers } from '../src/piMeeting.ts'
import { builtInSetup, kindFields, mergeRecordsSetupText, offText, parseRecordsSetup, recordsSetupFile, serializeRecordsSetup, setupChangeText, setupOf, withKindSetup } from '../src/recordsSetup.ts'
import { riskQuestionDue, riskRecords, riskRights, serializeRisks } from '../src/risks.ts'
import { appShellSource } from './app-shell-source.mjs'

// Risks, improvements and AI initiatives as pages, with rights and a setup per kind (REC-01…REC-09). Synthetic names
// and data only.
const tia = 'Tia Member', tom = 'Tom Owner', pia = 'Pia Owner'
const at = (day, time = '09:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`
const rid = (n) => `r-${String(n).padStart(12, '0')}`
const aid = (n) => `a-${String(n).padStart(12, '0')}`
const draft = (title, extra = {}) => ({ title, description: '', features: [], ...extra })
const aiDraft = (title, extra = {}) => ({ title, description: '', features: [], tool: 'Claude', status: 'idea', benefit: '', ...extra })
const recordKeys = ['risks', 'improvements', 'initiatives']
const manageKeys = ['risks.manage', 'improvements.manage', 'initiatives.manage']
const roles = ['Tool Owner', 'Admin', 'Product Owner', 'People Manager', 'Scrum Master', 'Team Member']
// An access.json as permissions 13 wrote it: the same roles, without the keys of permissions 14.
const olderFile = (policy, version = 13) => {
  const raw = JSON.parse(serializeAccess(policy)); raw.permissions = version
  for (const rights of Object.values(raw.roles)) {
    rights.areas = rights.areas.filter((key) => !recordKeys.includes(key))
    rights.actions = rights.actions.filter((key) => !manageKeys.includes(key))
    if (rights.deny) rights.deny = rights.deny.filter((key) => !recordKeys.includes(key) && !manageKeys.includes(key))
  }
  return raw
}

test('REC-04, REC-05: the three menu areas and the three manage actions are permissions 14, in their own group; the starting matrix gives View to every role and Manage to Tool Owner, Admin and Product Owner (TC-REC-04)', () => {
  assert.deepEqual(areas.filter((area) => recordKeys.includes(area.key)).map((area) => [area.key, area.label, area.since]), [['risks', 'Risks', 14], ['improvements', 'Improvements', 14], ['initiatives', 'AI Initiatives', 14]])
  const manage = actions.filter((action) => manageKeys.includes(action.key))
  assert.deepEqual(manage.map((action) => [action.key, action.group, action.since]), manageKeys.map((key) => [key, 'Risks, improvements and AI initiatives', 14]))
  assert.deepEqual(manage.map((action) => action.label), ['Risks: change, close, reopen and remove anyone’s risk', 'Improvements: change, close, reopen and remove anyone’s improvement', 'AI initiatives: change and remove anyone’s AI initiative'])
  const policy = defaultPolicy('lead@example.com')
  for (const role of roles) {
    for (const key of recordKeys) assert.ok(policy.roles[role].areas.includes(key), `${role} sees ${key}`)
    for (const key of manageKeys) assert.equal(policy.roles[role].actions.includes(key), ['Tool Owner', 'Admin', 'Product Owner'].includes(role), `${role} · ${key}`)
  }
  assert.match(serializeAccess(policy), /"permissions": 21/)
  assert.deepEqual(parseAccess(serializeAccess(policy)), policy, 'a file of this version is read as written')
})

test('REC-04, REC-05: an access.json older than permissions 14 — View for every role it lists, Manage for its Tool Owner, Admin and Product Owner and every role holding PI Review Meeting: conduct; a role it does not list gets nothing; a Deny wins; nothing else changes (TC-REC-05)', () => {
  const policy = defaultPolicy('lead@example.com')
  const raw = olderFile(policy)
  // A People Manager that conducts the meeting; a Team Member that does not.
  raw.roles['People Manager'].actions = [...raw.roles['People Manager'].actions.filter((key) => key !== 'pireview.conduct'), 'pireview.conduct']
  raw.roles['Team Member'].actions = raw.roles['Team Member'].actions.filter((key) => key !== 'pireview.conduct')
  const read = parseAccess(JSON.stringify(raw))
  for (const role of roles) for (const key of recordKeys) assert.ok(read.roles[role].areas.includes(key), `${role} sees ${key}`)
  const conducts = (role) => raw.roles[role].actions.includes('pireview.conduct')
  for (const role of roles) for (const key of manageKeys) assert.equal(read.roles[role].actions.includes(key), ['Tool Owner', 'Admin', 'Product Owner'].includes(role) || conducts(role), `${role} · ${key}`)
  assert.ok(read.roles['People Manager'].actions.includes('risks.manage'), 'the People Manager conducts, so it keeps the rights conduct gave')
  assert.ok(!read.roles['Team Member'].actions.includes('risks.manage'))
  // Nothing else changes.
  for (const role of roles) {
    assert.deepEqual(read.roles[role].areas.filter((key) => !recordKeys.includes(key)), raw.roles[role].areas, `${role}: the other areas`)
    // RIN-01: a file older than permissions 17 also gives each kind's Insights right where its manage right is.
    assert.deepEqual(read.roles[role].actions.filter((key) => !manageKeys.includes(key) && !key.endsWith('.insights')).sort(), raw.roles[role].actions.filter((key) => !key.endsWith('.insights')).sort(), `${role}: the other actions`)
    for (const key of manageKeys) assert.equal(read.roles[role].actions.includes(key.replace('.manage', '.insights')), read.roles[role].actions.includes(key), `${role} · ${key}: its Insights right alike`)
  }
  // A role the file does not list has no rights.
  const without = olderFile(policy); delete without.roles['People Manager']
  assert.deepEqual(parseAccess(JSON.stringify(without)).roles['People Manager'], { areas: [], actions: [] })
  // A Deny wins over the migration of its own role; another role's allow wins over it (CON-94, changed 9 Dec 2026:
  // the highest access applies).
  const denied = olderFile(policy)
  denied.roles['Team Member'].deny = ['risks']
  denied.members = { 'pm@example.com': ['People Manager', 'Team Member'], 'tm@example.com': ['Team Member'] }
  const readDenied = parseAccess(JSON.stringify(denied))
  const alone = rightsFor(readDenied, 'tm@example.com')
  assert.ok(!alone.areas.has('risks') && alone.areas.has('improvements'), 'the Team Member alone: denied')
  assert.ok(rightsFor(readDenied, 'pm@example.com').areas.has('risks'), 'the People Manager allows it')
  // Saved again: permissions 14, taken as written — Manage removed from the Product Owner stays removed.
  const again = parseAccess(JSON.stringify(olderFile(policy)))
  assert.match(serializeAccess(again), /"permissions": 21/)
  setCell(again.roles['Product Owner'], 'risks.manage', 'unset')
  assert.ok(!parseAccess(serializeAccess(again)).roles['Product Owner'].actions.includes('risks.manage'))
  // From 14 on, conduct gives no right on the entries.
  const fresh = defaultPolicy('lead@example.com')
  fresh.roles['Team Member'].actions = [...fresh.roles['Team Member'].actions, 'pireview.conduct']
  assert.ok(!parseAccess(serializeAccess(fresh)).roles['Team Member'].actions.includes('risks.manage'))
})

test('REC-02, REC-05: rights on an entry — the recorder on their own, a holder of the kind\'s manage on every one, Change… included; nobody else; AI initiatives have no Close / Reopen (TC-REC-02)', () => {
  const entry = { by: tia }
  for (const kind of [riskRecords, improvementRecords]) {
    assert.deepEqual(kind.rights(entry, { name: ' tia member ', manage: false }), { change: true, close: true, remove: true }, 'the recorder')
    assert.deepEqual(kind.rights(entry, { name: tom, manage: true }), { change: true, close: true, remove: true }, 'a holder of manage')
    assert.deepEqual(kind.rights(entry, { name: tom, manage: false }), { change: false, close: false, remove: false }, 'neither')
    assert.deepEqual(kind.rights(entry, { name: '', manage: false }), { change: false, close: false, remove: false }, 'name not known')
  }
  assert.deepEqual(initiativeRecords.rights(entry, { name: tom, manage: true }), { change: true, close: false, remove: true })
  assert.deepEqual(riskRights(entry, { name: tom, manage: true }), { change: true, close: true, remove: true })
  // A change by someone else keeps who recorded it and stores who changed it.
  const file = riskRecords.add(riskRecords.empty(), [draft('Supplier late')], tia, at(1), [rid(1)])
  const changed = riskRecords.change(file, rid(1), draft('Supplier late in January'), pia, at(2))
  assert.deepEqual(riskRecords.live(changed).map(({ title, by, at: when, changedBy, changedAt }) => ({ title, by, at: when, changedBy, changedAt })), [{ title: 'Supplier late in January', by: tia, at: at(1), changedBy: pia, changedAt: at(2) }])
  // The modules of the kinds no longer know PI Review Meeting: conduct.
  for (const file of ['records.ts', 'risks.ts', 'components/RecordDialog.tsx', 'pages/RecordsPage.tsx']) assert.doesNotMatch(readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'), /pireview\.conduct|conduct:/, file)
})

test('REC-01, REC-03: the count — {shown} of {all} {kind} · {open} open (AI initiatives: not stopped), {all} counting every entry that is not removed (TC-REC-01)', () => {
  let risks = riskRecords.add(riskRecords.empty(), [draft('One'), draft('Two'), draft('Three')], tia, at(1), [rid(1), rid(2), rid(3)])
  risks = riskRecords.close(risks, rid(2), tia, at(2))
  risks = riskRecords.remove(risks, rid(3), tia, at(3))
  assert.equal(riskRecords.countText(2, risks), '2 of 2 risks · 1 open')
  assert.equal(riskRecords.countText(1, risks), '1 of 2 risks · 1 open', 'a search shows fewer')
  let ai = initiativeRecords.add(initiativeRecords.empty(), [aiDraft('A'), aiDraft('B', { status: 'stopped' }), aiDraft('C')], tia, at(1), [aid(1), aid(2), aid(3)])
  assert.equal(initiativeRecords.countText(3, ai), '3 of 3 AI initiatives · 2 not stopped')
  ai = initiativeRecords.remove(ai, aid(3), tia, at(2))
  assert.equal(initiativeRecords.countText(2, ai), '2 of 2 AI initiatives · 1 not stopped')
  assert.equal(improvementRecords.countText(0, improvementRecords.empty()), '0 of 0 improvements · 0 open')
})

test('REC-07: Required — the save says which block misses what; a required Features field with no Features loaded says so; Hidden is never required (TC-REC-07)', () => {
  const required = { description: 'required', features: 'required' }
  assert.equal(riskRecords.draftsProblem([draft('One', { description: 'Why' }), draft('Two')], { description: 'required' }), 'Risk 2 has no description.')
  assert.equal(improvementRecords.draftsProblem([draft('One', { description: 'Why' })], required), 'The improvement has no Features.', 'one block: "The improvement"')
  assert.equal(initiativeRecords.draftsProblem([aiDraft('One')], { benefit: 'required' }), 'The AI initiative has no benefit.')
  assert.equal(riskRecords.draftsProblem([draft('One', { description: 'Why', features: [{ id: 7, title: 'Lab rig' }] })], required), '')
  assert.equal(riskRecords.featuresMissing({ features: 'required' }, 0), 'No Features are loaded: Features are required for risks.')
  assert.equal(riskRecords.featuresMissing({ features: 'required' }, 3), '')
  assert.equal(riskRecords.featuresMissing({ features: 'optional' }, 0), '')
  assert.equal(riskRecords.draftsProblem([draft('One')], { description: 'hidden', features: 'hidden' }), '')
  // A save is checked too (not only the button).
  assert.throws(() => riskRecords.add(riskRecords.empty(), [draft('One')], tia, at(1), [rid(1)], { description: 'required' }), /has no description/)
  // Required counts for saves only: an entry recorded before, without the field, still reads.
  const old = riskRecords.add(riskRecords.empty(), [draft('One')], tia, at(1), [rid(1)])
  assert.deepEqual(riskRecords.parse(riskRecords.serialize(old)), old)
})

test('REC-07: Hidden — a new entry stores the field empty, a change keeps the stored value, and the risks file stays byte for byte as released (TC-REC-08)', () => {
  const hidden = { description: 'hidden', features: 'hidden' }
  const file = riskRecords.add(riskRecords.empty(), [draft('Supplier late', { description: 'typed before it was hidden', features: [{ id: 7, title: 'Lab rig' }] })], tia, at(1), [rid(1)], hidden)
  assert.deepEqual(riskRecords.live(file).map(({ description, features }) => ({ description, features })), [{ description: '', features: [] }])
  assert.equal(serializeRisks(file), `${JSON.stringify({ schema: 1, kind: 'project-risks', risks: [{ id: rid(1), title: 'Supplier late', description: '', features: [], by: tia, at: at(1), status: 'open' }] }, null, 1)}\n`, 'risks/risks.json is byte for byte as released')
  const before = riskRecords.add(riskRecords.empty(), [draft('Supplier late', { description: 'Week one.', features: [{ id: 7, title: 'Lab rig' }] })], tia, at(1), [rid(1)])
  const changed = riskRecords.change(before, rid(1), draft('Supplier late in January'), tom, at(2), hidden)
  assert.deepEqual(riskRecords.live(changed).map(({ title, description, features }) => ({ title, description, features })), [{ title: 'Supplier late in January', description: 'Week one.', features: [{ id: 7, title: 'Lab rig' }] }])
  const ai = initiativeRecords.add(initiativeRecords.empty(), [aiDraft('Drafts', { benefit: 'typed' })], tia, at(1), [aid(1)], { benefit: 'hidden' })
  assert.equal(initiativeRecords.live(ai)[0].benefit, '')
  assert.deepEqual(Object.keys(JSON.parse(initiativeRecords.serialize(ai)).initiatives[0]), ['id', 'title', 'description', 'features', 'tool', 'status', 'benefit', 'by', 'at'], 'the file keeps its format')
})

test('REC-08: records-setup.json — read strictly; a missing or unusable file is the built-in setup; written in one order; never an e-mail address (TC-REC-06)', () => {
  assert.equal(recordsSetupFile, 'records-setup.json')
  const built = builtInSetup()
  assert.deepEqual(Object.keys(built), recordKeys)
  for (const kind of recordKeys) assert.deepEqual(built[kind], { on: true, fields: Object.fromEntries(kindFields[kind].map((field) => [field, 'optional'])) })
  assert.deepEqual(kindFields, { risks: ['description', 'features'], improvements: ['description', 'features'], initiatives: ['benefit', 'description', 'features'] })
  assert.deepEqual(setupOf(null), built, 'missing, not read or unusable: as released')
  const good = { schema: 1, kind: 'records-setup', initiatives: { on: false, fields: { benefit: 'required', features: 'hidden' } }, changedAt: at(8), changedBy: 'Ada Admin' }
  const file = parseRecordsSetup(JSON.stringify(good))
  assert.deepEqual(setupOf(file).initiatives, { on: false, fields: { benefit: 'required', description: 'optional', features: 'hidden' } })
  assert.deepEqual(setupOf(file).risks, built.risks, 'a kind the file does not set is as built in')
  const text = serializeRecordsSetup(file)
  assert.deepEqual(Object.keys(JSON.parse(text)), ['schema', 'kind', 'risks', 'improvements', 'initiatives', 'changedAt', 'changedBy'])
  assert.equal(serializeRecordsSetup(parseRecordsSetup(text)), text, 'one order')
  const bad = (value, pattern) => assert.throws(() => parseRecordsSetup(typeof value === 'string' ? value : JSON.stringify(value)), pattern)
  bad('{', /not JSON/)
  bad([], /not a records setup file/)
  bad({ ...good, schema: 2 }, /another schema/)
  bad({ ...good, kind: 'project-risks' }, /not of the kind "records-setup"/)
  bad({ ...good, extra: 1 }, /holds "extra"/)
  bad({ ...good, risks: { on: 'yes', fields: {} } }, /not \{ on, fields \}/)
  bad({ ...good, risks: { on: true, fields: { benefit: 'optional' } } }, /no field "benefit"/)
  bad({ ...good, risks: { on: true, fields: { description: 'mandatory' } } }, /not "optional", "required" or "hidden"/)
  bad({ ...good, changedBy: 'ada.admin@example.com' }, /never an e-mail address/)
  bad({ ...good, changedAt: undefined }, /who changed it and when/)
  bad('x'.repeat(20001), /larger than 20,000/)
  // A save stamps who and when, the name trimmed; an unknown name is refused.
  const saved = withKindSetup(null, 'risks', { on: false, fields: { description: 'required', features: 'optional' } }, '  Ada   Admin ', at(9))
  assert.deepEqual([saved.risks, saved.changedBy, saved.changedAt], [{ on: false, fields: { description: 'required', features: 'optional' } }, 'Ada Admin', at(9)])
  assert.throws(() => withKindSetup(null, 'risks', built.risks, '', at(9)), /name is not known/)
  assert.equal(setupChangeText('initiatives', setupOf(file).initiatives), 'AI initiatives: Off; Benefit required, Description optional, Features hidden')
  assert.match(offText('risks'), /monthly risks question.*keeps its Risks slide/)
  assert.doesNotMatch(offText('improvements'), /monthly|slide/)
})

test('REC-08: two setup saves meanwhile are merged per kind — the later save wins a kind both changed; a file that cannot be used is never merged into (TC-REC-06)', () => {
  const base = serializeRecordsSetup(withKindSetup(null, 'risks', builtInSetup().risks, 'Ada Admin', at(1)))
  const mine = serializeRecordsSetup(withKindSetup(parseRecordsSetup(base), 'risks', { on: false, fields: builtInSetup().risks.fields }, 'Ada Admin', at(2)))
  const theirs = serializeRecordsSetup(withKindSetup(parseRecordsSetup(base), 'initiatives', { on: true, fields: { benefit: 'hidden', description: 'optional', features: 'optional' } }, 'Tom Owner', at(3)))
  const merged = setupOf(parseRecordsSetup(mergeRecordsSetupText(base, mine, theirs, true)))
  assert.equal(merged.risks.on, false)
  assert.equal(merged.initiatives.fields.benefit, 'hidden')
  const both = serializeRecordsSetup(withKindSetup(parseRecordsSetup(base), 'risks', { on: true, fields: { description: 'required', features: 'optional' } }, 'Tom Owner', at(3)))
  assert.equal(setupOf(parseRecordsSetup(mergeRecordsSetupText(base, mine, both, true))).risks.on, false, 'mine is later')
  assert.equal(setupOf(parseRecordsSetup(mergeRecordsSetupText(base, mine, both, false))).risks.fields.description, 'required', 'theirs is later')
  assert.throws(() => mergeRecordsSetupText(base, mine, 'not json', true), /cannot be read by this version of the app, so it was not written over/, 'GIT-70: an unusable file is never written over')
})

test('REC-06: while Risks are off the monthly question is not asked; the PI Review Meeting keeps its Risks slide; a hidden field is not a column of the slide (TC-REC-03)', () => {
  const due = { blocked: '', email: 'tia.member@example.com', month: '2026-12', answered: '2026-11', askedThisLoad: false, waiting: false }
  assert.equal(riskQuestionDue(due), true)
  assert.equal(riskQuestionDue({ ...due, on: true }), true)
  assert.equal(riskQuestionDue({ ...due, on: false }), false, 'Risks are off')
  const center = readFileSync(new URL('../src/components/RiskCenter.tsx', import.meta.url), 'utf8')
  assert.match(center, /riskQuestionDue\(\{ on,/)
  assert.match(center, /\{open && on && <RecordDialog/, 'the pop-up cannot be opened while Risks are off')
  // The meeting reads the risks whatever the setup: the setup only leaves hidden columns out.
  const meeting = (extra = {}) => ({ pi: 'PI 26.4', builtAt: '7 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: [{ id: 7, title: 'Lab rig' }], risks: [{ id: rid(1), title: 'Supplier late', description: 'Week one.', features: [{ id: 7, title: 'Lab rig' }], by: tia, at: at(1), status: 'open' }], ...extra })
  const heads = (slides) => [...slides[0].body.matchAll(/<th[^>]*><span[^>]*>([^<]*)</g)].map((match) => match[1])
  assert.deepEqual(heads(slideMakers.risks(meeting())), ['Risk', 'Description', 'Features', 'Recorded by', 'Recorded'])
  assert.deepEqual(heads(slideMakers.risks(meeting({ risksHidden: ['description'] }))), ['Risk', 'Features', 'Recorded by', 'Recorded'])
  assert.deepEqual(heads(slideMakers.risks(meeting({ risksHidden: ['description', 'features'] }))), ['Risk', 'Recorded by', 'Recorded'])
  // The other columns share the width: still 100 % in all.
  const widths = [...slideMakers.risks(meeting({ risksHidden: ['description'] }))[0].body.matchAll(/<col class="w(\d+)">/g)].reduce((sum, match) => sum + Number(match[1]), 0)
  assert.ok(widths >= 99 && widths <= 101, String(widths))
  const usePi = readFileSync(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(usePi, /setup\.risks\.on|\.on\b.*readRisks/, 'Risks off does not stop the meeting from reading the risks')
})

test('REC-01, REC-06, REC-08, REC-09: the three pages after People, shown only while the kind is on, loaded on demand; the setup section and the page ⚙ (TC-REC-09)', async () => {
  const { pages } = await import('../src/pages/registry.ts')
  const insights = pages.filter((page) => page.group === 'Data Insights').map((page) => page.id)
  // PIR-261: the preview PI Review Testing is retired: the three pages follow PI Review again.
  assert.deepEqual(insights.slice(insights.indexOf('pireview'), insights.indexOf('pireview') + 6), ['pireview', 'health', 'people', 'risks', 'improvements', 'initiatives'])
  assert.deepEqual(pages.filter((page) => recordKeys.includes(page.id)).map((page) => page.label), ['Risks', 'Improvements', 'AI Initiatives'])
  const app = appShellSource()
  assert.match(app, /const RecordsPage = lazy\(\(\) => import\('\.\/pages\/RecordsPage'\)/, 'NFR-08: loaded on demand')
  assert.doesNotMatch(app, /from '\.\/(records|improvements|aiInitiatives|useRecords|pages\/RecordsPage)'/)
  assert.match(app, /if \(isRecordsPage\(id\) && !recordsSetup\.setup\[id\]\.on\) return false/, 'a kind turned off: its page is not allowed')
  assert.match(app, /\.\.\.\(recordsOn\.risks\.on \? \[\{ key: 'risk', label: 'Record Risk'/)
  const { adminSections } = await import('../src/settingsTabs.ts')
  const section = adminSections.pages.find((entry) => entry.key === 'records')
  // RCF-06: the section is also shown to the holders of a kind's manage permission (the fields of that kind).
  assert.deepEqual([section.label, section.needs, section.children.map((child) => child.label)], ['Risks, improvements, AI initiatives', ['storage.shared', 'risks.manage', 'improvements.manage', 'initiatives.manage'], ['Risks', 'Improvements', 'AI initiatives']])
  const { settingsCatalogue } = await import('../src/pageSettings.ts')
  for (const kind of recordKeys) assert.deepEqual(settingsCatalogue[`records:${kind}`].needs ?? settingsCatalogue[`records:${kind}`].change, ['storage.shared'])
})

test('RIN-01: each kind has its own Insights right (permissions 17) — the starting matrix gives it where the manage right is; an older access.json gives it to the roles holding that kind\'s manage right, no one else (TC-RIN-01)', async () => {
  const { explainAccess, recordInsights, recordManage } = await import('../src/access.ts')
  assert.deepEqual(recordInsights, ['risks.insights', 'improvements.insights', 'initiatives.insights'])
  for (const key of recordInsights) { const entry = actions.find((action) => action.key === key); assert.equal(entry.group, 'Risks, improvements and AI initiatives'); assert.equal(entry.since, 17); assert.match(entry.label, /: add and change Insights \(charts and tables\)$/) }
  const starting = defaultPolicy()
  for (const [role, rights] of Object.entries(starting.roles)) for (const [i, key] of recordInsights.entries()) assert.equal(rights.actions.includes(key), rights.actions.includes(recordManage[i]), `${role} · ${key}`)
  // An older file (permissions 16): the Team Member holds improvements.manage there, the Product Owner lost risks.manage.
  const old = defaultPolicy(); old.roles['Team Member'].actions.push('improvements.manage'); old.roles['Product Owner'].actions = old.roles['Product Owner'].actions.filter((key) => key !== 'risks.manage' && !key.endsWith('.insights'))
  for (const rights of Object.values(old.roles)) rights.actions = rights.actions.filter((key) => !key.endsWith('.insights'))
  const text = serializeAccess(old).replace('"permissions": 21', '"permissions": 16')
  const read = parseAccess(text)
  assert.ok(read.roles['Team Member'].actions.includes('improvements.insights') && !read.roles['Team Member'].actions.includes('risks.insights'), 'by the manage right it held')
  assert.ok(!read.roles['Product Owner'].actions.includes('risks.insights') && read.roles['Product Owner'].actions.includes('improvements.insights'), 'not from the starting matrix')
  // Saved again (17): taken as written — an Admin can then take it away without the manage right changing.
  setCell(read.roles['Team Member'], 'improvements.insights', 'none')
  assert.ok(!parseAccess(serializeAccess(read)).roles['Team Member'].actions.includes('improvements.insights'))
  assert.ok(parseAccess(serializeAccess(read)).roles['Team Member'].actions.includes('improvements.manage'))
  assert.equal(explainAccess(read, 'x@example.com', 'improvements.insights').allowed, false)
})

test('RIN-02, RIN-03: a person named in People & access gets a kind\'s Insights right whatever their roles; only the Insights rights can be given; the records pages and Check access follow it (TC-RIN-02)', async () => {
  const { explainAccess, withGrants } = await import('../src/access.ts')
  const policy = defaultPolicy(); policy.members = { 'tia@example.com': ['Team Member'] }
  const given = withGrants(policy, 'Tia@Example.com', ['improvements.insights', 'work.edit'])
  assert.deepEqual(given.grants, { 'tia@example.com': ['improvements.insights'] }, 'by work e-mail; only the Insights rights')
  assert.ok(rightsFor(given, 'tia@example.com').actions.has('improvements.insights') && !rightsFor(given, 'tia@example.com').actions.has('risks.insights'))
  assert.ok(!rightsFor(given, 'ben@example.com').actions.has('improvements.insights'), 'nobody else')
  assert.deepEqual(rightsFor(given, 'tia@example.com').roles, ['Team Member'], 'her roles unchanged')
  const answer = explainAccess(given, 'tia@example.com', 'improvements.insights')
  assert.ok(answer.allowed && answer.granted && !answer.allowedBy.length)
  // Written and read back; a grant that is not an Insights right or not an e-mail is left out; none: no grants key.
  const text = serializeAccess(given)
  assert.match(text, /"grants": \{\s*"tia@example\.com": \[\s*"improvements\.insights"\s*\]/)
  assert.deepEqual(parseAccess(text).grants, given.grants)
  assert.deepEqual(parseAccess(text.replace('"improvements.insights"', '"improvements.insights", "access.manage"').replace('"tia@example.com": [', '"not-an-email": ["risks.insights"], "tia@example.com": [')).grants, given.grants)
  assert.doesNotMatch(serializeAccess(withGrants(given, 'tia@example.com', [])), /grants/)
  // The page: the Insights tab needs the kind's Insights right (not its manage right).
  const page = readFileSync(new URL('../src/pages/RecordsPage.tsx', import.meta.url), 'utf8')
  // REC-30: a co-owner of the page needs no Insights right; everyone else keeps the role check.
  assert.match(page, /const insightsReason = store\.blocked \|\| \(owners\.owns \? '' : block\.noteFor\('on this page', `\$\{key\}\.insights`\)\)/)
  assert.match(page, /<RecordsInsights [^\n]*setupReason=\{insightsReason\}/)
  // People & access: the person's drawer offers Add Insights, saved with their roles in one access.json save.
  const admin = readFileSync(new URL('../src/pages/AdminPage.tsx', import.meta.url), 'utf8')
  assert.match(admin, /withGrants\(roles\?\.policy \?\? access\.policy \?\? defaultPolicy\(access\.email\), person\.email, given\)/)
  assert.match(readFileSync(new URL('../src/components/PeoplePanel.tsx', import.meta.url), 'utf8'), /<MultiSelect label="Add Insights" emptyLabel="Only by role"/)
})
