import test from 'node:test'
import assert from 'node:assert/strict'
import { actions, areas, defaultPolicy, formerProductOwnerAreas, formerScrumMasterAreas, parseAccess, serializeAccess, rightsFor, keepsManager, writeBlockedReason } from '../src/access.ts'
import { requestAzure, guardAzureWrites, writePermissions } from '../src/azureDevOps.ts'
import { cellOf, setCell, explainAccess } from '../src/access.ts'
import { settingsPagesFor } from '../src/settingsTabs.ts'
import { canViewAs, viewAsRights } from '../src/viewAs.ts'
import { settingsFor } from '../src/pageSettings.ts'

test('access: no policy means read-only (CON-101); members get the union of their roles, others the default role', () => {
  const none = rightsFor(null, 'anyone@example.com')
  assert.equal(none.restricted, false)
  assert.ok(none.areas.has('health') && none.areas.has('docs'), 'every menu area stays visible')
  assert.equal(none.actions.size, 0, 'no action without a policy (fail closed)')

  const policy = defaultPolicy('Lead@Example.com')
  policy.members['sm@example.com'] = ['Scrum Master']
  policy.members['pm@example.com'] = ['People Manager', 'Product Owner']
  const admin = rightsFor(policy, 'lead@example.com')
  assert.ok(admin.actions.has('access.manage') && admin.areas.has('health'), 'the first saver is Admin (email lower-cased)')
  const sm = rightsFor(policy, 'SM@example.com')
  assert.ok(sm.areas.has('health'), 'Scrum Master sees Backlog Health')
  assert.ok(!sm.actions.has('pack.text'))
  assert.ok(sm.actions.has('azure.createForOthers'), 'Scrum Masters may create work for others')
  const member = rightsFor(policy, 'someone@example.com')
  assert.deepEqual(member.roles, ['Team Member'])
  assert.ok(!member.areas.has('health'), 'only the roles given Backlog Health see it')
  assert.ok(member.areas.has('mywork') && member.actions.has('azure.write'))
  assert.ok(!member.actions.has('azure.createForOthers'), 'Team Members create work for themselves only')
  const both = rightsFor(policy, 'pm@example.com')
  assert.ok(both.areas.has('health') && both.areas.has('insights') && both.actions.has('pack.text') && both.actions.has('pireview.conduct'), 'union of People Manager and Product Owner')
  assert.deepEqual(rightsFor(policy, '').roles, ['Team Member'], 'unknown identity: default role')
  policy.defaultRole = null
  assert.equal(rightsFor(policy, 'someone@example.com').areas.size, 0, 'no default role: nothing but Settings')
})

test('access file: round trip, unknown entries dropped, broken files refused, editor cannot lock themselves out', () => {
  const policy = defaultPolicy('lead@example.com')
  policy.members['sm@example.com'] = ['Scrum Master']
  assert.deepEqual(parseAccess(serializeAccess(policy)), policy)
  const parsed = parseAccess(JSON.stringify({ schema: 1, defaultRole: 'Guest', roles: { 'Scrum Master': { areas: ['health', 'nope'], actions: ['delete-all', 'azure.write'] } }, members: { 'not-an-email': ['Admin'], 'A@B.com': ['Scrum Master', 'Wizard'] } }))
  assert.equal(parsed.defaultRole, null)
  // An older file (no split permissions): azure.write brings the work-item permissions it covered, and the actions the
  // app did not check before are allowed (CON-94).
  // CON-103: the On-Demand area (permissions 4) is shown to every role the older file lists.
  // REC-04, REC-05: so are Risks, Improvements and AI Initiatives (permissions 14); a role that conducts the PI Review
  // Meeting there acts on anyone's risks, improvements and AI initiatives.
  // PIR-261: the retired preview PI Review Testing ('pitesting') is given to nobody.
  assert.deepEqual(parsed.roles['Scrum Master'], { areas: ['health', 'ondemand', 'risks', 'improvements', 'initiatives'], actions: ['azure.write', 'work.edit', 'work.state', 'work.move', 'work.hours', 'work.comment', 'work.bulk', 'data.export', 'setup.feature', 'pireview.setup', 'pireview.conduct', 'pages.publish', 'lists.manage', 'holidays.edit', 'pack.text', 'risks.manage', 'improvements.manage', 'initiatives.manage', 'risks.insights', 'improvements.insights', 'initiatives.insights'] })
  assert.deepEqual(parsed.roles.Admin, { areas: [], actions: ['data.export', 'setup.feature', 'pack.text'] }, 'a role missing from an older file keeps only what the app did not check then')
  assert.deepEqual(parsed.members, { 'a@b.com': ['Scrum Master'] })
  assert.throws(() => parseAccess('{'), /not valid JSON/)
  assert.throws(() => parseAccess('{"schema":2,"roles":{},"members":{}}'), /not an access file/)
  assert.ok(keepsManager(policy, 'lead@example.com'))
  assert.ok(!keepsManager(policy, 'sm@example.com'))
  assert.ok(!keepsManager(policy, ''), 'an unknown editor cannot save')
})

test('a role without Azure changes: write requests are refused before anything is sent', async () => {
  const sent = []
  const original = globalThis.fetch
  globalThis.window = {}
  globalThis.fetch = async (url) => { sent.push(url); return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }) }
  try {
    guardAzureWrites(() => false)
    await assert.rejects(requestAzure({ organization: 'o', project: 'p', team: 't', pat: 'x', operation: 'update-work-item', workItemId: 1, state: 'Closed' }), /role does not allow this change/)
    assert.equal(sent.length, 0)
    await requestAzure({ organization: 'o', project: 'p', team: 't', pat: 'x', operation: 'fields' })
    assert.equal(sent.length, 1, 'reads still work')
  } finally { guardAzureWrites(() => true); delete globalThis.window; globalThis.fetch = original }
})

test('Team insights: My dashboard for every role, the team insights for Tool Owner, Admin, People Manager, Scrum Master (CON-150) and Product Owner (CON-264); older files keep them for the first three (MYD-05, TC-MYD-02)', () => {
  const policy = defaultPolicy('admin@example.com')
  for (const role of Object.keys(policy.roles)) assert.ok(policy.roles[role].areas.includes('overview'), `${role} sees My dashboard`)
  assert.deepEqual(Object.keys(policy.roles).filter((role) => policy.roles[role].areas.includes('insights')), ['Tool Owner', 'Admin', 'Product Owner', 'People Manager', 'Scrum Master'])
  // A file written before the area existed: Admin and People Manager get it, the others do not.
  const old = JSON.parse(serializeAccess(policy))
  for (const role of Object.keys(old.roles)) old.roles[role].areas = old.roles[role].areas.filter((area) => area !== 'insights')
  const migrated = parseAccess(JSON.stringify(old))
  assert.deepEqual(Object.keys(migrated.roles).filter((role) => migrated.roles[role].areas.includes('insights')), ['Tool Owner', 'Admin', 'People Manager'])
  // Once a file lists the area anywhere, it is taken as written: an admin who removed it from People Manager keeps that.
  // (permissions 11: the Scrum Master of a current file keeps what is written — CON-150 migrates older files only.)
  const chosen = JSON.parse(serializeAccess(policy)); chosen.roles['People Manager'].areas = chosen.roles['People Manager'].areas.filter((area) => area !== 'insights')
  assert.equal(parseAccess(JSON.stringify(chosen)).roles['People Manager'].areas.includes('insights'), false)
  assert.equal(rightsFor(parseAccess(serializeAccess(policy)), 'someone@example.com').areas.has('insights'), false, 'the default role (Team Member) sees My dashboard only')
})

const allAreasOf = (list) => areas.map((entry) => entry.key).filter((key) => list.includes(key))
test('CON-150: the Scrum Master sees all of Team insights (PI Review, so they conduct) — new roles files, and older files whose Scrum Master still has the former starting areas; nothing is removed (TC-CON-110)', () => {
  const policy = defaultPolicy('admin@example.com')
  assert.ok(policy.roles['Scrum Master'].areas.includes('insights'))
  assert.ok(policy.roles['Scrum Master'].actions.includes('pireview.conduct'), 'D4: the conductors of the starting matrix can open PI Review')
  // Every starting-matrix holder of "PI Review Meeting: conduct" sees PI Review (the area insights), the one Conduct entry point.
  for (const [role, rights] of Object.entries(policy.roles)) if (rights.actions.includes('pireview.conduct')) assert.ok(rights.areas.includes('insights'), `${role} can open PI Review`)
  assert.deepEqual(formerScrumMasterAreas, ['overview', 'mywork', 'bulk', 'monthly', 'board', 'health', 'release', 'docs', 'ondemand'])
  // An older file (permissions 10) with the former starting matrix for the Scrum Master: insights is added for that role only.
  const v10 = JSON.parse(serializeAccess(policy)); v10.permissions = 10
  v10.roles['Scrum Master'].areas = [...formerScrumMasterAreas]
  v10.roles['Team Member'].areas = v10.roles['Team Member'].areas.filter((area) => area !== 'insights')
  const read = parseAccess(JSON.stringify(v10))
  assert.ok(read.roles['Scrum Master'].areas.includes('insights'))
  // REC-04: a file older than permissions 14 also gives every listed role the pages Risks, Improvements and AI Initiatives.
  const records = ['risks', 'improvements', 'initiatives']
  assert.deepEqual(read.roles['Scrum Master'].areas.filter((area) => area !== 'insights' && !records.includes(area)), formerScrumMasterAreas, 'nothing else changes')
  assert.ok(!read.roles['Team Member'].areas.includes('insights'))
  // REC-05: the Scrum Master conducts the PI Review Meeting, so it also manages the entries; no other action changes.
  assert.deepEqual(read.roles['Scrum Master'].actions.filter((key) => !(key.endsWith('s.manage') || key.endsWith('s.insights')) || !records.includes(key.split('.')[0])), v10.roles['Scrum Master'].actions, 'no other action changes')
  // Saved again (permissions 11), taken as written: an Admin who then removes it from the Scrum Master keeps that.
  assert.match(serializeAccess(read), /"permissions": 21/)
  read.roles['Scrum Master'].areas = read.roles['Scrum Master'].areas.filter((area) => area !== 'insights')
  assert.ok(!parseAccess(serializeAccess(read)).roles['Scrum Master'].areas.includes('insights'))
  // A Scrum Master whose areas were changed (an area added or removed) keeps them as written — never more, never less.
  for (const areas of [formerScrumMasterAreas.filter((area) => area !== 'health'), [...formerScrumMasterAreas, 'snapshots']]) {
    const changed = JSON.parse(JSON.stringify(v10)); changed.roles['Scrum Master'].areas = areas
    assert.deepEqual(parseAccess(JSON.stringify(changed)).roles['Scrum Master'].areas, allAreasOf([...areas, ...records].filter((area) => area !== 'snapshots')), areas.join(','))
  }
  // A file without the Scrum Master role gives it nothing; a denial of the area still wins.
  const without = JSON.parse(JSON.stringify(v10)); delete without.roles['Scrum Master']
  assert.deepEqual(parseAccess(JSON.stringify(without)).roles['Scrum Master'].areas, [])
  const denied = JSON.parse(JSON.stringify(v10)); denied.roles['Scrum Master'].deny = ['insights']
  denied.members = { 'sm@example.com': ['Scrum Master'] }
  assert.equal(rightsFor(parseAccess(JSON.stringify(denied)), 'sm@example.com').areas.has('insights'), false)
})

test('CON-93: the Tool Owner role alone changes the stream mapping; while none exists, those who manage access may; only a Tool Owner changes who holds it (TC-CON-57)', async () => {
  const { canManageStreams, toolOwnerExists, toolOwnerChange } = await import('../src/access.ts')
  const policy = defaultPolicy('admin@example.com')
  assert.equal(policy.roles['Tool Owner'].actions.includes('streams.manage'), true)
  assert.equal(policy.roles.Admin.actions.includes('streams.manage'), false, 'Admins no longer change the stream mapping')
  assert.equal(canManageStreams(null, { actions: new Set() }), false, 'no access file: nobody changes the stream mapping (CON-101, fail closed)')
  assert.equal(canManageStreams(null, rightsFor(null, 'a@b.com', true)), false, 'not even the person setting up the first roles file')
  assert.equal(toolOwnerExists(policy), false)
  assert.equal(canManageStreams(policy, rightsFor(policy, 'admin@example.com')), true, 'no Tool Owner yet: the access manager may, so nobody is locked out')
  const owned = { ...policy, members: { ...policy.members, 'owner@example.com': ['Tool Owner'] } }
  assert.equal(toolOwnerExists(owned), true)
  assert.equal(canManageStreams(owned, rightsFor(owned, 'admin@example.com')), false, 'with a Tool Owner, an Admin may not')
  assert.equal(canManageStreams(owned, rightsFor(owned, 'owner@example.com')), true)
  assert.equal(canManageStreams(owned, rightsFor(owned, 'someone@example.com')), false)
  assert.equal(toolOwnerChange(policy, owned, 'admin@example.com'), '', 'the first Tool Owner is set by the access manager')
  const another = { ...owned, members: { ...owned.members, 'new@example.com': ['Tool Owner'] } }
  assert.match(toolOwnerChange(owned, another, 'admin@example.com'), /Only a Tool Owner/)
  assert.equal(toolOwnerChange(owned, another, 'owner@example.com'), '')
  const none = { ...owned, members: { 'admin@example.com': ['Admin'] } }
  assert.match(toolOwnerChange(owned, none, 'owner@example.com'), /Keep at least one Tool Owner/)
  const teamOnly = { ...owned, members: { ...owned.members, 'tm@example.com': ['Team Member'] } }
  assert.equal(toolOwnerChange(owned, teamOnly, 'admin@example.com'), '', 'other changes stay with the access manager')
  const old = JSON.parse(serializeAccess(policy)); delete old.roles['Tool Owner']
  assert.equal(parseAccess(JSON.stringify(old)).roles['Tool Owner'].actions.includes('streams.manage'), true, 'a file from before the role gives the Tool Owner every right')
})

test('CON-94: every permission is Allow, Deny or Not set per role; the highest access applies; older files keep what they allowed; Check access explains (TC-CON-58)', async () => {
  // Migration: a file written before the split keeps every person's rights.
  const old = parseAccess(JSON.stringify({ schema: 1, defaultRole: 'Team Member', roles: {
    'Admin': { areas: ['overview'], actions: ['azure.write', 'azure.createForOthers', 'settings.manage', 'access.manage'] },
    'Team Member': { areas: ['overview'], actions: [] },
  }, members: { 'lead@example.com': ['Admin'] } }))
  const admin = rightsFor(old, 'lead@example.com'), member = rightsFor(old, 'x@example.com')
  for (const key of ['capacity.periods', 'people.edit', 'streams.options', 'layout.defaults', 'pack.setup', 'access.viewAs', 'work.state', 'work.bulk']) assert.ok(admin.actions.has(key), `Admin keeps ${key}`)
  assert.ok(!admin.actions.has('streams.manage'), 'the stream mapping stays with the Tool Owner')
  assert.ok(!member.actions.has('work.edit') && !member.actions.has('capacity.settings'), 'no Azure changes before: none now')
  assert.ok(member.actions.has('data.export') && member.actions.has('setup.feature'), 'what had no check stays allowed')
  // A file written with the split permissions is read as it is (no migration).
  const split = parseAccess(JSON.stringify({ schema: 1, defaultRole: 'Team Member', roles: { 'Team Member': { areas: [], actions: ['work.hours'] } }, members: {} }))
  assert.deepEqual([...rightsFor(split, '').actions], ['work.hours', 'holidays.edit'])
  // A file saved by this version is never migrated again, even when its roles list old keys only.
  const saved = defaultPolicy('lead@example.com'); saved.roles['Team Member'].actions = ['azure.write']
  for (const rights of Object.values(saved.roles)) if (rights !== saved.roles['Team Member']) rights.actions = []
  assert.match(serializeAccess(saved), /"permissions": 21/)
  assert.deepEqual(parseAccess(serializeAccess(saved)).roles['Team Member'].actions, ['azure.write'], 'Not set stays Not set')

  // The highest access applies (changed 9 Dec 2026): a Deny does not take away what another of the person's roles
  // allows, for actions and areas alike; with no role allowing it, the Deny still removes it. It round-trips through the file.
  const policy = defaultPolicy('lead@example.com')
  policy.members['pm@example.com'] = ['People Manager', 'Team Member']
  policy.members['tm@example.com'] = ['Team Member']
  assert.ok(rightsFor(policy, 'pm@example.com').actions.has('data.export'))
  setCell(policy.roles['Team Member'], 'data.export', 'deny')
  setCell(policy.roles['Team Member'], 'release', 'deny')
  assert.equal(cellOf(policy.roles['Team Member'], 'data.export'), 'deny')
  const pm = rightsFor(policy, 'pm@example.com')
  assert.ok(pm.actions.has('data.export') && pm.areas.has('release'), 'People Manager allows it, so the Team Member Deny does not apply')
  const tm = rightsFor(policy, 'tm@example.com')
  assert.ok(!tm.actions.has('data.export') && !tm.areas.has('release'), 'one role: its Deny removes the right as before')
  assert.deepEqual(parseAccess(serializeAccess(policy)), policy, 'deny is saved and read back')
  const answer = explainAccess(policy, 'pm@example.com', 'data.export')
  assert.deepEqual({ allowed: answer.allowed, allowedBy: answer.allowedBy, deniedBy: answer.deniedBy }, { allowed: true, allowedBy: ['People Manager'], deniedBy: ['Team Member'] })
  const alone = explainAccess(policy, 'tm@example.com', 'data.export')
  assert.deepEqual({ allowed: alone.allowed, allowedBy: alone.allowedBy, deniedBy: alone.deniedBy }, { allowed: false, allowedBy: [], deniedBy: ['Team Member'] })
  setCell(policy.roles['Team Member'], 'data.export', 'unset')
  assert.equal(cellOf(policy.roles['Team Member'], 'data.export'), 'unset')
  assert.ok(explainAccess(policy, 'pm@example.com', 'data.export').allowed, 'Not set: another role may allow it')
  setCell(policy.roles['Team Member'], 'release', 'unset')
  assert.equal(policy.roles['Team Member'].deny, undefined, 'no empty deny list is kept')
  assert.equal(explainAccess(null, 'a@b.com', 'access.manage').allowed, false, 'no policy: no action allowed (CON-101)')
  assert.equal(explainAccess(null, 'a@b.com', 'health').allowed, true, 'no policy: every menu area is shown')
  // Denying Manage access to yourself is refused like removing it.
  setCell(policy.roles.Admin, 'access.manage', 'deny')
  assert.ok(!keepsManager(policy, 'lead@example.com'))

  // Settings pages and View as follow their own permissions.
  const pages = (rights) => settingsPagesFor((key) => rights.actions.has(key)).map((page) => page.key)
  const smOnly = defaultPolicy('lead@example.com'); smOnly.members['sm@example.com'] = ['Scrum Master']
  assert.deepEqual(pages(rightsFor(smOnly, 'sm@example.com')), ['home', 'connections', 'epics', 'mappings', 'resources', 'calendars', 'pages', 'storage'], 'SET-26, SET-37, SET-42: the pages in order; the Scrum Master’s PI Review form and groups are PI Review setup (PIR-29, SET-42)')
  setCell(smOnly.roles['Scrum Master'], 'capacity.periods', 'allow')
  assert.ok(pages(rightsFor(smOnly, 'sm@example.com')).includes('capacity'), 'one capacity permission opens the page')
  assert.ok(canViewAs(rightsFor(smOnly, 'lead@example.com')) && !canViewAs(rightsFor(smOnly, 'sm@example.com')))
  setCell(smOnly.roles['Scrum Master'], 'release', 'deny')
  assert.ok(!viewAsRights(smOnly, { kind: 'role', role: 'Scrum Master' }).areas.has('release'), 'View as a role honours its denials')

  // Each Azure DevOps change needs its own permission; nothing is sent without it.
  assert.deepEqual(writePermissions({ operation: 'update-work-item', state: 'Closed' }), ['work.state'])
  assert.deepEqual(writePermissions({ operation: 'update-work-item', iterationPath: 'P\\S1' }), ['work.move'])
  assert.deepEqual(writePermissions({ operation: 'update-work-item', state: 'Active', iterationPath: 'P\\S1' }), ['work.state', 'work.move'])
  assert.deepEqual(writePermissions({ operation: 'update-time-writing-effort' }), ['work.hours'])
  assert.deepEqual(writePermissions({ operation: 'add-comment' }), ['work.comment'])
  // CON-94 (changed 12 Dec 2026, M01-005): an edit needs the right of each field it changes (TC-CON-113).
  assert.deepEqual(writePermissions({ operation: 'edit-work-item', edit: { title: 'T' } }), ['work.edit'])
  assert.deepEqual(writePermissions({ operation: 'edit-work-item', edit: { state: 'Closed' } }), ['work.state'])
  assert.deepEqual(writePermissions({ operation: 'edit-work-item', edit: { iterationPath: 'P\\S1' } }), ['work.move'])
  assert.deepEqual(writePermissions({ operation: 'edit-work-item', edit: { title: 'T', state: 'Closed', iterationPath: 'P\\S1', completedWork: 40 } }), ['work.edit', 'work.state', 'work.move', 'work.hours'])
  assert.deepEqual(writePermissions({ operation: 'edit-work-item' }), ['work.edit'], 'an edit with no field needs Edit the fields (fail closed)')
  assert.deepEqual(writePermissions({ operation: 'create-child' }), ['azure.write'])
  assert.deepEqual(writePermissions({ operation: 'items' }), [])
  const sent = []
  const original = globalThis.fetch
  globalThis.window = {}
  globalThis.fetch = async (url) => { sent.push(url); return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }) }
  try {
    guardAzureWrites((permission) => permission === 'work.hours')
    await assert.rejects(requestAzure({ organization: 'o', project: 'p', team: 't', pat: 'x', operation: 'update-work-item', workItemId: 1, state: 'Closed' }), /does not allow this change/)
    await assert.rejects(requestAzure({ organization: 'o', project: 'p', team: 't', pat: 'x', operation: 'add-comment', workItemId: 1, comment: 'hi' }), /does not allow this change/)
    assert.equal(sent.length, 0, 'refused before anything is sent')
  } finally { guardAzureWrites(() => true); delete globalThis.window; globalThis.fetch = original }
})


test('CON-94 (changed 9 Dec 2026): the highest access applies — Tool Owner + Team Member keeps risks.manage that Team Member denies; a Deny with no role allowing it still removes; one role and the default role unchanged; areas alike (TC-CON-58)', () => {
  const policy = defaultPolicy('lead@example.com')
  policy.defaultRole = 'Team Member'
  policy.members['owner@example.com'] = ['Tool Owner', 'Team Member']
  policy.members['member@example.com'] = ['Team Member']
  policy.members['po@example.com'] = ['Product Owner', 'Team Member']
  setCell(policy.roles['Team Member'], 'risks.manage', 'deny')
  setCell(policy.roles['Team Member'], 'risks', 'deny')
  // Tool Owner + Team Member: the Tool Owner allows both, so the Team Member Deny does not apply.
  const owner = rightsFor(policy, 'owner@example.com')
  assert.ok(owner.actions.has('risks.manage'), 'risks.manage: the Tool Owner allows it')
  assert.ok(owner.areas.has('risks'), 'the Risks area: the Tool Owner allows it')
  assert.ok(explainAccess(policy, 'owner@example.com', 'risks.manage').allowed)
  // The page ⚙ of Risks lists Fields of risks for that person (pageSettings canChangeSetting).
  const can = (key) => owner.actions.has(key)
  assert.ok(settingsFor('risks', can).map((setting) => setting.label).includes('Fields of risks'), 'Fields of risks in the Risks page ⚙')
  assert.ok(!settingsFor('risks', (key) => rightsFor(policy, 'member@example.com').actions.has(key)).map((setting) => setting.label).includes('Fields of risks'), 'not for the Team Member alone')
  // A Deny with no other role allowing it still removes the right: Product Owner + Team Member, the Product Owner
  // not allowing risks.manage.
  setCell(policy.roles['Product Owner'], 'risks.manage', 'unset')
  setCell(policy.roles['Product Owner'], 'risks', 'unset')
  const po = rightsFor(policy, 'po@example.com')
  assert.ok(!po.actions.has('risks.manage') && !po.areas.has('risks'), 'no role allows it: the Deny removes it')
  assert.equal(explainAccess(policy, 'po@example.com', 'risks.manage').allowed, false)
  // One role: unchanged — the Team Member's own Deny wins.
  const member = rightsFor(policy, 'member@example.com')
  assert.ok(!member.actions.has('risks.manage') && !member.areas.has('risks'))
  // Within one role its Deny wins over its own allow (an older file's migration can write both).
  const both = structuredClone(policy); both.roles['Team Member'].actions.push('risks.manage'); both.roles['Team Member'].areas.push('risks')
  assert.ok(!rightsFor(both, 'member@example.com').actions.has('risks.manage') && !rightsFor(both, 'member@example.com').areas.has('risks'))
  // The default role (email not listed): unchanged.
  const anyone = rightsFor(policy, 'nobody@example.com')
  assert.deepEqual(anyone.roles, ['Team Member'])
  assert.ok(!anyone.actions.has('risks.manage') && !anyone.areas.has('risks'))
  // Without the Deny, a person's rights are the plain union, as before.
  const plain = defaultPolicy('lead@example.com'); plain.members['owner@example.com'] = ['Tool Owner', 'Team Member']
  const union = rightsFor(plain, 'owner@example.com')
  for (const role of ['Tool Owner', 'Team Member']) for (const key of [...plain.roles[role].areas, ...plain.roles[role].actions]) assert.ok(union.areas.has(key) || union.actions.has(key), `${role}: ${key}`)
})
test('EPS-04: Edit Epic setup and its value lists — Tool Owner, Admin (and Scrum Master for the fields) by default; a file of v7.27 gets them as in the starting matrix (TC-EPS-04)', () => {
  const policy = defaultPolicy('lead@example.com')
  policy.members['sm@example.com'] = ['Scrum Master']
  const sm = rightsFor(policy, 'sm@example.com'), admin = rightsFor(policy, 'lead@example.com'), member = rightsFor(policy, 'x@example.com')
  assert.ok(sm.actions.has('setup.epic') && !sm.actions.has('setup.values'))
  assert.ok(admin.actions.has('setup.epic') && admin.actions.has('setup.values'))
  assert.ok(!member.actions.has('setup.epic') && !member.actions.has('setup.values'))
  // A file saved by v7.27 (permissions 2) knew neither permission: they start as in the matrix above.
  const v2 = JSON.parse(serializeAccess(defaultPolicy('lead@example.com')))
  v2.permissions = 2
  for (const rights of Object.values(v2.roles)) rights.actions = rights.actions.filter((key) => key !== 'setup.epic' && key !== 'setup.values')
  v2.roles['Scrum Master'].actions = ['work.hours']
  const read = parseAccess(JSON.stringify(v2))
  assert.ok(read.roles.Admin.actions.includes('setup.values') && read.roles['Scrum Master'].actions.includes('setup.epic'))
  assert.ok(!read.roles['Scrum Master'].actions.includes('setup.feature'), 'other permissions of the file are kept as saved')
  // Saved again (permissions 3), a permission set to Not set stays so.
  read.roles['Scrum Master'].actions = ['work.hours']
  assert.deepEqual(parseAccess(serializeAccess(read)).roles['Scrum Master'].actions, ['work.hours'])
  // An older file (before the split): the holders of the old shared settings right get both.
  const old = parseAccess(JSON.stringify({ schema: 1, defaultRole: null, roles: { Admin: { areas: [], actions: ['settings.manage'] }, 'Scrum Master': { areas: [], actions: [] } }, members: {} }))
  assert.ok(old.roles.Admin.actions.includes('setup.epic') && old.roles.Admin.actions.includes('setup.values'))
  assert.ok(!old.roles['Scrum Master'].actions.includes('setup.epic'))
})

test('CON-94 (M01-005): the write guard refuses an edit that changes State, Iteration or hours without their rights; a title-only edit needs only Edit the fields (TC-CON-113)', async () => {
  const sent = []
  const original = globalThis.fetch
  globalThis.window = {}
  globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }) }
  const edit = (change) => requestAzure({ organization: 'o', project: 'p', team: 't', pat: 'x', operation: 'edit-work-item', workItemId: 1, rev: 3, edit: change })
  try {
    // Only "Edit the fields": State, Sprint and hours are refused before anything is sent (the reviewed bypass).
    guardAzureWrites((permission) => permission === 'work.edit')
    await assert.rejects(edit({ state: 'Closed' }), /does not allow this change/)
    await assert.rejects(edit({ iterationPath: 'P\\S2' }), /does not allow this change/)
    await assert.rejects(edit({ completedWork: 40 }), /does not allow this change/)
    await assert.rejects(edit({ title: 'T', state: 'Closed', iterationPath: 'P\\S2', completedWork: 40 }), /does not allow this change/, 'a mixed edit is refused whole')
    assert.equal(sent.length, 0, 'nothing was sent')
    await edit({ title: 'New title', description: 'd', assignedTo: 'a@b.com' })
    assert.equal(sent.length, 1, 'a title-only edit is sent with Edit the fields alone')
    assert.deepEqual(sent[0].map((op) => op.path), ['/rev', '/fields/System.Title', '/fields/System.Description', '/fields/System.AssignedTo'])
    // Each right lets its own field through, and only with the others its edit needs.
    guardAzureWrites((permission) => permission === 'work.state')
    await edit({ state: 'Active' })
    await assert.rejects(edit({ state: 'Active', title: 'T' }), /does not allow this change/, 'State alone does not edit the title')
    guardAzureWrites((permission) => permission === 'work.move')
    await edit({ iterationPath: 'P\\S2' })
    guardAzureWrites((permission) => ['work.edit', 'work.state', 'work.move', 'work.hours'].includes(permission))
    await edit({ title: 'T', state: 'Closed', iterationPath: 'P\\S2', completedWork: 40 })
    assert.equal(sent.length, 4)
  } finally { guardAzureWrites(() => true); delete globalThis.window; globalThis.fetch = original }
})

test('CON-101: until a roles file is loaded the app is read-only (every menu area, no action, Azure writes refused); only the confirmed absence of access.json lets the viewer set up the first one (TC-CON-63)', async () => {
  const { actions, areas, toolOwnerChange, keepsManager: keeps } = await import('../src/access.ts')
  const none = rightsFor(null, 'lead@example.com')
  assert.equal(none.areas.size, areas.length, 'every menu area stays visible')
  for (const { key } of actions) assert.equal(none.actions.has(key), false, `${key} is denied without a policy`)
  assert.deepEqual(settingsPagesFor((key) => none.actions.has(key)).map((page) => page.key), ['home', 'connections', 'epics', 'resources', 'pages', 'storage'], 'Data & history (to connect Git storage), People & access, Pages & reports (PGB-12) and Feature setup (Lists and templates, SET-31) stay open, read only with the reasons')
  assert.equal(canViewAs(none), false)
  // Bootstrap: Git storage read that no access.json exists — Manage access only, nothing else.
  const first = rightsFor(null, 'lead@example.com', true)
  assert.deepEqual([...first.actions], ['access.manage'])
  assert.equal(first.areas.size, areas.length)
  assert.equal(canViewAs(first), false, 'no View as while setting up')
  // The first file: the creator keeps Manage access; no Tool Owner rule blocks it.
  const policy = defaultPolicy('lead@example.com')
  assert.equal(toolOwnerChange(null, policy, 'lead@example.com'), '')
  assert.ok(keeps(policy, 'lead@example.com'))
  // The Azure write guard starts closed and, set from no policy, refuses every change with the reason.
  const original = globalThis.fetch
  let called = 0
  globalThis.window = {}; globalThis.fetch = async () => { called++; return new Response('{}', { status: 200 }) }
  try {
    const request = { operation: 'add-comment', organization: 'org', project: 'P', team: 'T', pat: 'x', workItemId: 1, comment: 'Hi' }
    guardAzureWrites((permission) => none.actions.has(permission), 'The app is read-only until the access roles (access.json) are loaded.')
    await assert.rejects(() => requestAzure(request), /read-only until the access roles/)
    guardAzureWrites((permission) => first.actions.has(permission))
    await assert.rejects(() => requestAzure({ ...request, operation: 'edit-work-item', rev: 1, edit: { title: 'x' } }), /does not allow/, 'bootstrap allows no Azure DevOps change')
    assert.equal(called, 0, 'nothing was sent')
  } finally { guardAzureWrites(() => true); delete globalThis.window; globalThis.fetch = original }
})

test('CON-101: the Azure write guard is closed before the app sets it', async () => {
  const fresh = await import(`../src/azureClient.ts?fresh=${Date.now()}`)
  const original = globalThis.fetch
  globalThis.window = {}; globalThis.fetch = async () => { throw new Error('nothing may be sent') }
  try {
    await assert.rejects(() => fresh.requestAzure({ operation: 'add-comment', organization: 'org', project: 'P', team: 'T', pat: 'x', workItemId: 1, comment: 'Hi' }), /access roles are not loaded yet/)
  } finally { delete globalThis.window; globalThis.fetch = original }
})

test('CON-102: why a button that writes to Azure DevOps is disabled — read-only before the roles load, else the missing permissions (TC-CON-64)', () => {
  assert.equal(writeBlockedReason(true, []), '', 'nothing missing: no reason, the button stays enabled')
  assert.equal(writeBlockedReason(false, []), '')
  assert.equal(writeBlockedReason(true, ['azure.write', 'work.edit']), 'Read only: the access roles are not loaded yet, so nothing can be changed in Azure DevOps.')
  assert.equal(writeBlockedReason(false, ['work.edit']), 'Your role does not allow “Edit the fields of a work item”. An Admin can change this in Admin → People & access → Role rights.')
  assert.match(writeBlockedReason(false, ['azure.write', 'work.state', 'azure.write']), /^Your role does not allow “Create Features, User Stories and Tasks”, “Change the state \(Active, Closed\), Close Features”\. /, 'each missing permission named once')
  // What the reason is shown for: no roles file gives no action (CON-101), so every write button is disabled.
  const none = rightsFor(null, 'anyone@example.com')
  for (const action of ['azure.write', 'work.edit', 'work.state', 'work.move', 'work.hours', 'work.comment', 'work.bulk']) assert.equal(none.actions.has(action), false, action)
})

test('CON-104: a person can hold several roles — the People section sets them all, in the matrix order; none removes the person; their rights are the union (TC-CON-65)', async () => {
  const { withMemberRoles } = await import('../src/access.ts')
  const start = defaultPolicy('lead@example.com')
  const two = withMemberRoles(start, 'Ana@Example.com', ['Scrum Master', 'Product Owner'])
  assert.deepEqual(two.members['ana@example.com'], ['Product Owner', 'Scrum Master'], 'both kept, matrix order, email normalised')
  assert.equal(start.members['ana@example.com'], undefined, 'the policy passed in is not changed')
  const rights = rightsFor(two, 'ana@example.com')
  assert.deepEqual(rights.roles, ['Product Owner', 'Scrum Master'])
  for (const role of ['Product Owner', 'Scrum Master']) for (const area of two.roles[role].areas) assert.ok(rights.areas.has(area), `${area} from ${role}`)
  const one = withMemberRoles(two, 'ana@example.com', ['Scrum Master'])
  assert.deepEqual(one.members['ana@example.com'], ['Scrum Master'], 'unticking one keeps the other')
  assert.equal(withMemberRoles(one, 'ana@example.com', []).members['ana@example.com'], undefined, 'none: the default role applies')
  assert.deepEqual(parseAccess(serializeAccess(two)).members['ana@example.com'], ['Product Owner', 'Scrum Master'], 'saved and read back')
})

test('CON-117: an older access.json that lists the removed QE Mapping area and its action is read, not refused — the keys are dropped (TC-CON-73)', () => {
  const text = JSON.stringify({ schema: 1, permissions: 9, defaultRole: 'Team Member', roles: {
    'Product Owner': { areas: ['overview', 'qemapping', 'docs'], actions: ['work.edit', 'qemapping.edit', 'data.export'], deny: ['qemapping'] },
    'Team Member': { areas: ['overview', 'qemapping'], actions: ['qemapping.edit'] },
  }, members: { 'po@example.com': ['Product Owner'] } })
  const policy = parseAccess(text)
  // REC-04, REC-05: an older file also gives each listed role the three record pages, and the Product Owner Manage.
  assert.deepEqual(policy.roles['Product Owner'], { areas: ['overview', 'docs', 'risks', 'improvements', 'initiatives'], actions: ['work.edit', 'data.export', 'pages.publish', 'holidays.edit', 'risks.manage', 'improvements.manage', 'initiatives.manage', 'risks.insights', 'improvements.insights', 'initiatives.insights'] }, 'the area, the action and the denial of the area are dropped; the rest is kept')
  assert.deepEqual(policy.roles['Team Member'], { areas: ['overview', 'risks', 'improvements', 'initiatives'], actions: ['holidays.edit'] })
  assert.ok(!areas.some((area) => area.key === 'qemapping') && !actions.some((action) => action.key === 'qemapping.edit'), 'Role rights no longer lists them')
  assert.ok(!serializeAccess(policy).includes('qemapping'), 'saved again without them')
  assert.ok(rightsFor(policy, 'po@example.com').areas.has('docs'), 'the person keeps the rest of their rights')
  // A file whose only permission of the split (CON-94) was qemapping.edit is still read as split: azure.write alone.
  const split = parseAccess(JSON.stringify({ schema: 1, defaultRole: 'Team Member', roles: { 'Team Member': { areas: [], actions: ['qemapping.edit', 'azure.write'] } }, members: {} }))
  assert.deepEqual(split.roles['Team Member'].actions, ['azure.write', 'holidays.edit'], 'not migrated from the old keys')
})

test('CON-159: an access.json that lists the removed Baselines area and its action is read, not refused — the keys are dropped (TC-CON-129)', () => {
  const text = JSON.stringify({ schema: 1, permissions: 18, defaultRole: 'Team Member', roles: {
    'Product Owner': { areas: ['overview', 'baselines', 'docs'], actions: ['work.edit', 'baselines.edit', 'data.export'], deny: ['baselines'] },
    'People Manager': { areas: ['baselines'], actions: ['baselines.edit'] },
  }, members: { 'po@example.com': ['Product Owner'] } })
  const policy = parseAccess(text)
  assert.deepEqual(policy.roles['Product Owner'], { areas: ['overview', 'docs'], actions: ['work.edit', 'data.export', 'holidays.edit'] }, 'the area, the action and the denial are dropped; the rest is kept')
  assert.deepEqual(policy.roles['People Manager'], { areas: [], actions: ['holidays.edit', 'leave.all'] })
  assert.ok(!areas.some((area) => area.key === 'baselines') && !actions.some((action) => action.key === 'baselines.edit'), 'Role rights no longer lists them')
  assert.ok(!serializeAccess(policy).includes('baselines'), 'saved again without them')
  assert.ok(!serializeAccess(defaultPolicy()).includes('baselines'), 'the starting matrix gives them to nobody')
  assert.ok(rightsFor(policy, 'po@example.com').areas.has('docs'), 'the person keeps the rest of their rights')
  // A file written before CON-94 (no split permission) that gave baselines.edit: read, nothing else changes.
  const legacy = parseAccess(JSON.stringify({ schema: 1, defaultRole: 'Team Member', roles: { 'Team Member': { areas: ['overview', 'baselines'], actions: ['azure.write', 'baselines.edit'] } }, members: {} }))
  assert.ok(!legacy.roles['Team Member'].areas.includes('baselines') && legacy.roles['Team Member'].actions.includes('azure.write') && !legacy.roles['Team Member'].actions.includes('baselines.edit'))
})

test('CON-264: the Product Owner sees Team insights and does not conduct; an older file gets it once, changed areas and denials stay (TC-CON-170)', () => {
  const policy = defaultPolicy('admin@example.com'), role = 'Product Owner'
  assert.ok(policy.roles[role].areas.includes('insights'))
  assert.ok(!policy.roles[role].actions.includes('pireview.conduct') && !policy.roles[role].actions.includes('pireview.post'))
  const old = JSON.parse(serializeAccess(policy)); old.permissions = 18
  old.roles[role].areas = old.roles[role].areas.filter((area) => area !== 'insights')
  assert.deepEqual(old.roles[role].areas.filter((area) => !['risks', 'improvements', 'initiatives'].includes(area)), formerProductOwnerAreas)
  const read = parseAccess(JSON.stringify(old))
  assert.ok(read.roles[role].areas.includes('insights'))
  assert.deepEqual(read.roles[role].actions, old.roles[role].actions, 'no action changes')
  for (const other of ['Admin', 'People Manager', 'Scrum Master', 'Team Member']) assert.deepEqual(read.roles[other], parseAccess(serializeAccess(policy)).roles[other], other)
  // Saved again: taken as written, so an Admin can take it away for good.
  read.roles[role].areas = read.roles[role].areas.filter((area) => area !== 'insights')
  assert.ok(!parseAccess(serializeAccess(read)).roles[role].areas.includes('insights'))
  // Areas changed by hand stay; a denial wins.
  const changed = structuredClone(old); changed.roles[role].areas = changed.roles[role].areas.filter((area) => area !== 'health')
  assert.ok(!parseAccess(JSON.stringify(changed)).roles[role].areas.includes('insights'))
  const denied = structuredClone(old); denied.roles[role].deny = ['insights']; denied.members = { 'po@example.com': [role] }
  assert.ok(!rightsFor(parseAccess(JSON.stringify(denied)), 'po@example.com').areas.has('insights'))
})
