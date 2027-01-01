import test from 'node:test'
import assert from 'node:assert/strict'
import { addGroup, addPageReason, builtInGroups, emptyLayout, groupReason, groupsForAdding, kindOf, menuGroups, mergeMenuLayoutText, mergeOwners, moveGroup, movePage, moveReason, pageMenuReason, pageRights, pagesOfGroup, parseMenuLayout, placePage, placementOf, readOnlyMenuReason, removeGroup, removeGroupReason, removePlacement, renameGroup, serializeMenuLayout, setGroupSettings } from '../src/menuLayout.ts'
import { canManagePages, defaultPolicy, parseAccess, rightsFor, serializeAccess } from '../src/access.ts'
import { conqPage, emptyPage, parseOnDemandPage, serializeOnDemandPage } from '../src/onDemand.ts'
import { fileLabel } from '../src/gitWatch.ts'
import { duplicatePageNames, menuLabel, normalPageName, pageNameClash, pageNameError } from '../src/pageNames.ts'
import { capReason, knownPeople, noEmailReason, ownerOptions, ownersFromList, teamPeopleOnce } from '../src/ownerPeople.ts'

test('PGB-18: co-owners are picked from the people the app knows; owners not in the list stay, marked; no email: disabled; at most 50', () => {
  const people = knownPeople([
    { assignedTo: 'Ana Costa', assignedToEmail: 'Ana.Costa@Example.com' }, { assignedTo: 'Ana Costa' }, { assignedTo: 'Ben Ito' }, { assignedTo: 'Unassigned' },
  ], [{ name: 'ana.costa@example.com', email: 'ana.costa@example.com' }, { name: 'carla@example.com', email: 'carla@example.com' }])
  assert.deepEqual(people, [{ name: 'Ana Costa', email: 'ana.costa@example.com' }, { name: 'Ben Ito' }, { name: 'carla@example.com', email: 'carla@example.com' }], 'by name, the email of any item, a role member known by name listed once')
  const options = ownerOptions(people, ['old.owner@example.com', 'ana.costa@example.com'])
  assert.deepEqual(options, [
    { key: 'ana.costa@example.com', label: 'Ana Costa (ana.costa@example.com)', disabled: '' },
    { key: 'carla@example.com', label: 'carla@example.com', disabled: '' },
    { key: 'old.owner@example.com', label: 'old.owner@example.com — not in Azure DevOps', disabled: '' },
    { key: 'name:Ben Ito', label: 'Ben Ito', disabled: noEmailReason },
  ])
  assert.deepEqual(ownersFromList(['Ana.Costa@example.com', 'name:Ben Ito', 'old.owner@example.com']), ['ana.costa@example.com', 'old.owner@example.com'], 'lower-case emails, as stored before')
  const fifty = Array.from({ length: 50 }, (_, index) => `p${index}@example.com`)
  assert.equal(ownerOptions(people, fifty).find((option) => option.key === 'carla@example.com').disabled, capReason, 'at most 50')
  assert.equal(ownersFromList([...fifty, 'carla@example.com']).length, 50)
})

const owner = 'tool.owner@example.com', groupOwner = 'group.lead@example.com', pageOwner = 'page.keeper@example.com', nobody = 'someone@example.com'
const pages = [conqPage(), emptyPage('supplier-issues', 'Supplier issues'), emptyPage('audit-log', 'Audit log')]
function layout() {
  let next = emptyLayout()
  const quality = addGroup(next, 'Quality', { owners: [groupOwner] })
  next = placePage(quality.layout, 'supplier-issues', { type: 'table', group: quality.id, icon: '⚑', owners: [pageOwner] }, pages.map((page) => page.id))
  return { layout: next, quality: quality.id }
}

test('PGB-03: the menu layout file is validated when read — bad groups, ids, emails and icons dropped, a file that is not a layout refused — and written in a stable order (TC-PGB-02)', () => {
  const file = parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout',
    groups: { 'g-quality': { name: '  Quality  ', order: 2, acceptsPages: true, owners: ['Group.Lead@Example.com', 'not an email', 'group.lead@example.com'] }, 'g-nameless': { order: 1 }, 'bad id': { name: 'X' }, 'on-demand': { acceptsPages: false, owners: [] }, 'data-insights': { acceptsPages: true, owners: [owner] } },
    pages: { 'supplier-issues': { type: 'table', group: 'g-quality', order: 1, icon: '⚑', owners: [pageOwner] }, 'Bad Id': { type: 'table' }, odd: { type: 'release-stream', group: 'g-gone', icon: '🙂', order: -4 } } }))
  assert.deepEqual(Object.keys(file.groups).sort(), ['data-insights', 'g-quality', 'on-demand'])
  assert.deepEqual(file.groups['g-quality'], { name: 'Quality', order: 2, acceptsPages: true, owners: [groupOwner] }, 'emails lower case, each once; not an email dropped')
  assert.equal(file.groups['on-demand'].acceptsPages, false)
  assert.deepEqual(Object.keys(file.pages).sort(), ['odd', 'supplier-issues'])
  assert.deepEqual(file.pages.odd, { type: 'release-stream', group: 'g-gone', order: 0, icon: '▦', owners: [] }, 'a later kind kept as written, an unknown icon the default')
  assert.equal(kindOf(file, 'odd'), 'table-insights', 'shown as Table + Insights by this build')
  assert.equal(placementOf(file, 'odd').group, 'data-insights', 'PGB-98: a group that no longer exists: Data Insights')
  for (const bad of ['not json', '[]', JSON.stringify({ schema: 2, kind: 'menu-layout' }), JSON.stringify({ schema: 1, kind: 'on-demand-page' })]) assert.throws(() => parseMenuLayout(bad), /menu-layout\.json is not/)
  const text = serializeMenuLayout(file)
  assert.equal(serializeMenuLayout(parseMenuLayout(text)), text, 'written and read back unchanged')
  assert.deepEqual(Object.keys(JSON.parse(text).groups), ['data-insights', 'g-quality', 'on-demand'], 'groups in id order')
  assert.equal(JSON.parse(text).groups['on-demand'].name, undefined, 'a built-in group keeps no name')
  assert.equal(fileLabel('data/menu-layout.json', 'data/planning-data.json'), 'Pages & menu')
})

test('PGB-02, PGB-04: the menu groups — built-in ones in menu order (Settings not configurable, On-Demand accepting pages by default), then custom ones by their order; pages of a group by order then name (TC-PGB-03)', () => {
  const groups = menuGroups(emptyLayout())
  assert.deepEqual(groups.map((group) => group.name), ['Data Insights', 'My Work', 'I&D Board', 'Release Details', 'Other views', 'On-Demand', 'Documentation', 'My Playground'])
  assert.deepEqual(groups.filter((group) => group.acceptsPages).map((group) => group.id), ['on-demand', 'my-playground'], 'My Playground: everyone’s own pages (PGB-90)')
  assert.equal(builtInGroups.some((group) => group.name === 'Settings'), false)
  let { layout: next, quality } = layout()
  const second = addGroup(next, 'Audits'); next = second.layout
  assert.deepEqual(menuGroups(next).map((group) => group.name), ['Data Insights', 'My Work', 'I&D Board', 'Release Details', 'Other views', 'On-Demand', 'Quality', 'Audits', 'Documentation', 'My Playground'], 'groups of your own follow On-Demand, as in the menu')
  next = moveGroup(next, second.id, -1)
  assert.deepEqual(menuGroups(next).map((group) => group.name).slice(6, 8), ['Audits', 'Quality'], 'reordered')
  assert.deepEqual(pagesOfGroup(next, pages, quality).map((page) => page.id), ['supplier-issues'])
  assert.deepEqual(pagesOfGroup(next, pages, 'on-demand').map((page) => page.name), ['Audit log', 'CoNQ'], 'unplaced pages in name order')
  next = placePage(next, 'conq', { group: quality }, pages.map((page) => page.id))
  assert.deepEqual(pagesOfGroup(next, pages, quality).map((page) => page.id), ['supplier-issues', 'conq'], 'a page moved in goes last')
  next = movePage(next, pages, 'conq', -1)
  assert.deepEqual(pagesOfGroup(next, pages, quality).map((page) => page.id), ['conq', 'supplier-issues'])
  assert.equal(placementOf(next, 'conq').type, 'table-insights', 'moving keeps the type')
})

test('PGB-06: groups — a name is required and unique (built-in names too), a built-in group is only configured, a custom group is removed only when empty (TC-PGB-04)', () => {
  const { layout: next, quality } = layout()
  assert.throws(() => addGroup(next, ' '), /Give the group a name/)
  assert.throws(() => addGroup(next, 'quality'), /already a group named “quality”/)
  assert.throws(() => addGroup(next, 'On-Demand'), /already a group named/)
  assert.throws(() => renameGroup(next, 'on-demand', 'Other'), /built-in group cannot be renamed/)
  assert.equal(menuGroups(renameGroup(next, quality, 'Quality pages')).find((group) => group.id === quality).name, 'Quality pages')
  const ids = pages.map((page) => page.id)
  assert.match(removeGroupReason(next, quality, ids), /Move or remove its 1 page first/)
  assert.throws(() => removeGroup(next, quality, ids), /only an empty group/)
  assert.match(removeGroupReason(next, 'data-insights', ids), /built-in group cannot be removed/)
  // PGB-52: On-Demand may be removed once it holds no added page (here CoNQ and the pages without a placement).
  assert.match(removeGroupReason(next, 'on-demand', ids), /Move or remove its \d+ pages? first/)
  const emptied = removePlacement(next, 'supplier-issues')
  assert.equal(removeGroupReason(emptied, quality, ids), '')
  assert.equal(menuGroups(removeGroup(emptied, quality, ids)).some((group) => group.id === quality), false)
  const configured = setGroupSettings(next, 'data-insights', { acceptsPages: true, owners: ['A@Example.com'] })
  assert.deepEqual(menuGroups(configured).find((group) => group.id === 'data-insights'), { id: 'data-insights', name: 'Data Insights', builtIn: true, order: 0, acceptsPages: true, owners: ['a@example.com'] })
})

test('PGB-08…PGB-11: rights — Tool Owner, group co-owner, page co-owner and nobody for each action; the role-wide On-Demand rights still apply; fail closed (TC-PGB-05)', () => {
  const { layout: next, quality } = layout()
  const none = () => false
  const viewer = (email, manager = false, can = none) => ({ email, can, readOnly: false, manager })
  const tool = viewer(owner, true), lead = viewer(groupOwner), keeper = viewer(pageOwner), other = viewer(nobody)
  // Groups and their settings: Tool Owner only.
  assert.equal(groupReason(tool), '')
  for (const person of [lead, keeper, other]) assert.match(groupReason(person), /Only a Tool Owner \(“Manage pages and menu groups”\)/)
  // Adding a page to Quality: Tool Owner and the group co-owner.
  assert.equal(addPageReason(tool, next, quality), '')
  assert.equal(addPageReason(lead, next, quality), '')
  for (const person of [keeper, other]) assert.equal(addPageReason(person, next, quality), 'Only a Tool Owner or a co-owner of the group “Quality” can add pages to it.')
  assert.equal(addPageReason(tool, next, 'data-insights'), '“Data Insights” does not accept added pages. A Tool Owner can turn this on in Admin → Pages & reports → Menu groups & pages.')
  assert.deepEqual(groupsForAdding(lead, next).map((group) => group.name), ['Quality', 'My Playground'])
  assert.deepEqual(groupsForAdding(other, next).map((group) => group.name), ['My Playground'], 'everyone adds pages of their own (PGB-90)')
  // Rename, reorder, remove a page and name its co-owners: Tool Owner and the group co-owner.
  for (const person of [tool, lead]) assert.equal(pageMenuReason(person, next, 'supplier-issues'), '')
  for (const person of [keeper, other]) assert.match(pageMenuReason(person, next, 'supplier-issues'), /Only a Tool Owner or a co-owner of the group “Quality”/)
  // Moving: the Tool Owner anywhere that accepts pages; a group co-owner within the groups they co-own.
  assert.equal(moveReason(tool, next, 'supplier-issues', 'on-demand'), '')
  assert.match(moveReason(lead, next, 'supplier-issues', 'on-demand'), /Only a Tool Owner can move a page to another group/)
  assert.equal(moveReason(lead, next, 'supplier-issues', quality), '')
  assert.match(moveReason(tool, next, 'supplier-issues', 'my-work'), /does not accept added pages/)
  assert.equal(moveReason(tool, next, 'supplier-issues', 'testing'), 'That group is no longer in the menu.', 'Testing is no longer a built-in group (NAV-56)')
  // Set up the page and edit its rows: page co-owner and group co-owner; Tool Owner and nobody without the role rights.
  assert.deepEqual(pageRights(keeper, next, 'supplier-issues'), { setup: true, rows: true, owner: true, editAll: true, anyRow: true })
  assert.deepEqual(pageRights(lead, next, 'supplier-issues'), { setup: true, rows: true, owner: true, editAll: true, anyRow: true })
  assert.deepEqual(pageRights(other, next, 'supplier-issues'), { setup: false, rows: true, owner: false, editAll: false, anyRow: false })
  assert.deepEqual(pageRights(keeper, next, 'conq'), { setup: false, rows: true, owner: false, editAll: false, anyRow: false }, 'a page co-owner holds only their page')
  assert.deepEqual(pageRights(lead, next, 'conq'), { setup: false, rows: true, owner: false, editAll: false, anyRow: false }, 'a group co-owner holds only their group')
  // CON-103 keeps working as role-wide rights across all pages.
  const setupRole = viewer(nobody, false, (action) => action === 'ondemand.setup')
  assert.deepEqual(pageRights(setupRole, next, 'supplier-issues'), { setup: true, rows: true, owner: false, editAll: false, anyRow: false })
  assert.equal(addPageReason(setupRole, next, 'on-demand'), '', 'the setup right adds pages to On-Demand, as before')
  assert.match(addPageReason(setupRole, next, quality), /Only a Tool Owner or a co-owner/)
  assert.equal(pageMenuReason(setupRole, next, 'conq'), '')
  // A group that stops accepting added pages: its co-owners hold nothing until it is on again.
  const closed = setGroupSettings(next, quality, { acceptsPages: false, owners: [groupOwner] })
  assert.deepEqual(pageRights(lead, closed, 'supplier-issues'), { setup: false, rows: true, owner: false, editAll: false, anyRow: false })
  assert.deepEqual(pageRights(keeper, closed, 'supplier-issues'), { setup: true, rows: true, owner: true, editAll: true, anyRow: true }, 'a page co-owner keeps their page')
  // Fail closed (CON-101): no roles file, nothing — not even for owners.
  const readOnly = { email: groupOwner, can: () => true, readOnly: true, manager: true }
  assert.deepEqual(pageRights(readOnly, next, 'supplier-issues'), { setup: false, rows: false, owner: false, editAll: false, anyRow: false })
  for (const reason of [groupReason(readOnly), addPageReason(readOnly, next, quality), pageMenuReason(readOnly, next, 'supplier-issues'), moveReason(readOnly, next, 'supplier-issues', 'on-demand')]) assert.equal(reason, readOnlyMenuReason)
  // Without a work email nobody is an owner.
  assert.deepEqual(pageRights(viewer(''), next, 'supplier-issues'), { setup: false, rows: true, owner: false, editAll: false, anyRow: false })
})

test('CON-106: “Manage pages and menu groups” — Tool Owner only in the starting matrix and for an access.json written before permissions 5; while no Tool Owner exists, those who manage access (TC-PGB-06)', () => {
  const policy = defaultPolicy('lead@example.com')
  assert.ok(policy.roles['Tool Owner'].actions.includes('pages.manage'))
  for (const role of ['Admin', 'Product Owner', 'People Manager', 'Scrum Master', 'Team Member']) assert.ok(!policy.roles[role].actions.includes('pages.manage'), `${role} has no pages.manage`)
  assert.match(serializeAccess(policy), /"permissions": 21/)
  // A file written with permissions 4: a listed Tool Owner gets it, nobody else.
  const v4 = JSON.parse(serializeAccess(policy)); v4.permissions = 4
  for (const rights of Object.values(v4.roles)) rights.actions = rights.actions.filter((key) => key !== 'pages.manage')
  const read = parseAccess(JSON.stringify(v4))
  assert.ok(read.roles['Tool Owner'].actions.includes('pages.manage'))
  for (const role of ['Admin', 'Product Owner', 'People Manager', 'Scrum Master', 'Team Member']) assert.ok(!read.roles[role].actions.includes('pages.manage'), role)
  // Saved again (permissions 5), Not set stays Not set.
  read.roles['Tool Owner'].actions = read.roles['Tool Owner'].actions.filter((key) => key !== 'pages.manage')
  assert.ok(!parseAccess(serializeAccess(read)).roles['Tool Owner'].actions.includes('pages.manage'))
  // An older file without the Tool Owner role: that role gets every right (CON-93); no other role gets it.
  const old = parseAccess(JSON.stringify({ schema: 1, defaultRole: null, roles: { Admin: { areas: [], actions: ['settings.manage', 'access.manage'] } }, members: {} }))
  assert.ok(old.roles['Tool Owner'].actions.includes('pages.manage') && !old.roles.Admin.actions.includes('pages.manage'))
  // canManagePages: the holder; while no Tool Owner exists, whoever manages access; nobody without a policy.
  policy.members['owner@example.com'] = ['Tool Owner']
  assert.equal(canManagePages(policy, rightsFor(policy, 'owner@example.com')), true)
  assert.equal(canManagePages(policy, rightsFor(policy, 'lead@example.com')), false, 'Admin does not while a Tool Owner exists')
  delete policy.members['owner@example.com']
  assert.equal(canManagePages(policy, rightsFor(policy, 'lead@example.com')), true, 'no Tool Owner yet: the Admin who manages access')
  assert.equal(canManagePages(null, rightsFor(null, 'lead@example.com', true)), false)
})

test('PGB-13: CoNQ migrates in place — without a placement it is a Table + Insights page in On-Demand, its file untouched; a group removed elsewhere sends its pages to Data Insights (TC-PGB-07)', () => {
  const conq = { ...conqPage(), columns: [{ id: 'c1', name: 'Category', type: 'dropdown', options: ['Scrap'], required: false }], rows: [{ id: 'r1', key: 'CONQ-261102-AAA2', seq: 1, cells: { c1: 'Scrap' } }], insights: [{ id: 'i1', title: 'By category', type: 'bar', category: 'c1', second: '', measure: 'count', value: '', filters: [], sort: 'value' }] }
  const text = serializeOnDemandPage(conq)
  for (const menu of [emptyLayout(), parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: {} }))]) {
    assert.deepEqual(placementOf(menu, 'conq'), { type: 'table-insights', group: 'on-demand', order: Number.MAX_SAFE_INTEGER, icon: '▦', owners: [], placed: false })
    assert.equal(kindOf(menu, 'conq'), 'table-insights')
  }
  assert.equal(serializeOnDemandPage(parseOnDemandPage(text, 'conq')), text, 'the page file, its keys, IDs and insights unchanged')
  // Placed in a group that is later removed (by another save): back in On-Demand, type and owners kept.
  const { layout: next, quality } = layout()
  const gone = { ...next, groups: Object.fromEntries(Object.entries(next.groups).filter(([id]) => id !== quality)) }
  assert.deepEqual([placementOf(gone, 'supplier-issues').group, placementOf(gone, 'supplier-issues').type, placementOf(gone, 'supplier-issues').owners], ['data-insights', 'table', [pageOwner]])
})

test('PGB-03, GIT-17: two saves of the menu layout are merged by group and page — fields three ways, the later save where both changed, co-owners as sets with removals kept (TC-PGB-08)', () => {
  const { layout: base, quality } = layout()
  const baseText = serializeMenuLayout(base)
  // Mine: a new group, Quality renamed, a co-owner added to Quality. Theirs: Quality reordered, another co-owner added
  // and the first one removed, the page's icon changed.
  let mine = addGroup(base, 'Audits').layout
  mine = renameGroup(mine, quality, 'Quality pages')
  mine = setGroupSettings(mine, quality, { acceptsPages: true, owners: [groupOwner, 'mine@example.com'] })
  let theirs = setGroupSettings(base, quality, { acceptsPages: true, owners: ['theirs@example.com'] })
  theirs = { ...theirs, groups: { ...theirs.groups, [quality]: { ...theirs.groups[quality], order: 7 } } }
  theirs = placePage(theirs, 'supplier-issues', { icon: '★' })
  const merged = parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(mine), serializeMenuLayout(theirs), true))
  assert.equal(merged.groups[quality].name, 'Quality pages', 'mine changed the name')
  assert.equal(merged.groups[quality].order, 7, 'theirs changed the order')
  assert.deepEqual(merged.groups[quality].owners.sort(), ['mine@example.com', 'theirs@example.com'], 'both added; the one theirs removed stays removed')
  assert.ok(Object.values(merged.groups).some((group) => group.name === 'Audits'), 'my new group kept')
  assert.equal(merged.pages['supplier-issues'].icon, '★')
  // Both changed the same field: the later save wins.
  const a = placePage(base, 'supplier-issues', { icon: '◎' }), b = placePage(base, 'supplier-issues', { icon: '◇' })
  assert.equal(parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(a), serializeMenuLayout(b), true)).pages['supplier-issues'].icon, '◎')
  assert.equal(parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(a), serializeMenuLayout(b), false)).pages['supplier-issues'].icon, '◇')
  // One removed a page's placement, the other changed it: the later save wins; removed and untouched: removed.
  const removed = removePlacement(base, 'supplier-issues')
  assert.equal(parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(removed), serializeMenuLayout(a), true)).pages['supplier-issues'], undefined)
  assert.equal(parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(removed), serializeMenuLayout(a), false)).pages['supplier-issues'].icon, '◎')
  assert.equal(parseMenuLayout(mergeMenuLayoutText(baseText, serializeMenuLayout(removed), baseText, false)).pages['supplier-issues'], undefined)
  // Without a base (never read here): every entry of both stays, owners united.
  const noBase = parseMenuLayout(mergeMenuLayoutText(null, serializeMenuLayout(mine), serializeMenuLayout(theirs), true))
  assert.deepEqual(noBase.groups[quality].owners.sort(), [groupOwner, 'mine@example.com', 'theirs@example.com'].sort())
  assert.deepEqual(mergeOwners(['a@x.com', 'b@x.com'], ['a@x.com', 'c@x.com'], ['a@x.com', 'b@x.com', 'd@x.com']), ['a@x.com', 'd@x.com', 'c@x.com'])
  // A side that is not a layout: my text is written as it is.
  assert.throws(() => mergeMenuLayoutText(baseText, serializeMenuLayout(mine), 'broken', true), /cannot be read by this version of the app, so it was not written over/)
})

test('PGB-15, PGB-16: page names are compared ignoring case, spaces and width forms; a clash names the page and its group', () => {
  assert.equal(normalPageName('  CoNQ   Report '), 'conq report')
  assert.equal(normalPageName('ＣｏＮＱ'), 'conq', 'full-width forms (NFKC)')
  assert.equal(normalPageName('Co​NQ'), 'conq', 'zero-width characters')
  assert.equal(normalPageName('Ｑｕａｌｉｔｙ　Ｄａｓｈ'), 'quality dash', 'an ideographic space')
  const taken = [
    { key: 'page:health', name: 'Backlog Health', group: 'Data Insights' },
    { key: 'admin:pages', name: 'Pages & menu', group: 'Admin' },
    { key: 'stream:DP', name: 'DP', group: 'Release Details' },
    { key: 'ondemand:conq', name: 'CoNQ', group: 'On-Demand' },
    { key: 'ondemand:audits', name: 'Audits', group: 'Quality' },
  ]
  assert.equal(pageNameError('conq', taken), 'There is already a page named “CoNQ” (in On-Demand). Choose another name.')
  assert.equal(pageNameError(' BACKLOG HEALTH ', taken), 'There is already a page named “Backlog Health” (in Data Insights). Choose another name.', 'a built-in page')
  assert.equal(pageNameClash('dp', taken)?.key, 'stream:DP', 'a release stream')
  assert.equal(pageNameClash('AUDITS', taken)?.group, 'Quality', 'in any group')
  assert.equal(pageNameError('CoNQ', taken, 'ondemand:conq'), '', 'a rename keeping its own name')
  assert.equal(pageNameError('conq ', taken, 'ondemand:audits'), 'There is already a page named “CoNQ” (in On-Demand). Choose another name.', 'a rename to another page\'s name')
  assert.equal(pageNameError('CoNQ 2', taken), '')
  assert.equal(pageNameError('   ', taken), '', 'an empty name is not a clash (the field asks for a name)')
})

test('PGB-17: duplicate page names already in Git are kept and listed with their groups; the menu tells them apart', () => {
  const named = [
    { key: 'page:overview', name: 'Team Capacity', group: 'Data Insights' },
    { key: 'ondemand:conq', name: 'CoNQ', group: 'On-Demand' },
    { key: 'ondemand:conq-2', name: 'conq', group: 'Quality' },
    { key: 'ondemand:audits', name: 'Audits', group: 'Quality' },
  ]
  const sets = duplicatePageNames(named)
  assert.deepEqual(sets.map((set) => set.map((entry) => entry.key)), [['ondemand:conq', 'ondemand:conq-2']], 'both pages kept, nothing renamed')
  assert.equal(menuLabel(named[1], sets), 'CoNQ (On-Demand)')
  assert.equal(menuLabel(named[2], sets), 'conq (Quality)')
  assert.equal(menuLabel(named[3], sets), 'Audits', 'a unique name as it is')
  assert.deepEqual(duplicatePageNames([{ key: 'admin:home', name: 'Overview', group: 'Admin' }, { key: 'page:x', name: 'overview', group: 'Data Insights' }]), [], 'built-in names alone are not listed')
})

test('PGB-21: the Time Writing team is read once per session and its members are offered as co-owners; a refused read offers the others, silently (TC-PGB-16)', async () => {
  let reads = 0
  const read = async () => { reads += 1; return [{ name: 'Rita Gomez', email: 'rita.gomez@example.com' }, { name: 'Omar Haddad' }] }
  const [first, second] = await Promise.all([teamPeopleOnce('org/project/team-a', read), teamPeopleOnce('org/project/team-a', read)])
  assert.equal(reads, 1, 'one read for the session')
  assert.deepEqual(first, second)
  const people = knownPeople([{ assignedTo: 'Ana Silva', assignedToEmail: 'ana@example.com' }], [...first, { name: 'rita.gomez@example.com', email: 'rita.gomez@example.com' }])
  assert.deepEqual(people.map((person) => person.name), ['Ana Silva', 'Omar Haddad', 'Rita Gomez'], 'a team member without fetched work is listed; the role member by email is the same person')
  const options = ownerOptions(people, [])
  assert.deepEqual(options.map((option) => [option.label, option.disabled === '']), [['Ana Silva (ana@example.com)', true], ['Rita Gomez (rita.gomez@example.com)', true], ['Omar Haddad', false]])
  assert.deepEqual(await teamPeopleOnce('org/project/refused', async () => { throw new Error('401') }), [], 'refused: nobody, no error')
})

test('PGR-01…PGR-04: who contributes is the page\'s own setting — everyone by default, the people named or only the owners; a contributor changes only the rows they added (TC-PGR-01)', async () => {
  const { contributing, contributes, ownRow, parseMenuLayout, serializeMenuLayout, pageRights, placePage, emptyLayout } = await import('../src/menuLayout.ts')
  const viewer = (email, actions = []) => ({ email, can: (action) => actions.includes(action), readOnly: false, manager: false })
  let layout = placePage(emptyLayout(), 'conq', { type: 'table', group: 'on-demand', icon: '▤', owners: ['ana@example.com'] })
  assert.equal(contributes(layout, 'conq', 'ben@example.com'), true, 'everyone by default')
  assert.deepEqual(pageRights(viewer('ben@example.com'), layout, 'conq'), { setup: false, rows: true, owner: false, editAll: false, anyRow: false }, 'a contributor adds rows; changes only their own')
  assert.deepEqual(pageRights(viewer('ana@example.com'), layout, 'conq'), { setup: true, rows: true, owner: true, editAll: true, anyRow: true }, 'the owner changes everything')
  layout = placePage(layout, 'conq', { contribute: 'named', contributors: ['ben@example.com'] })
  assert.equal(pageRights(viewer('ben@example.com'), layout, 'conq').rows, true)
  assert.equal(pageRights(viewer('cleo@example.com'), layout, 'conq').rows, false, 'not named: views only')
  layout = placePage(layout, 'conq', { contribute: 'owners', contributors: undefined })
  assert.equal(pageRights(viewer('ben@example.com'), layout, 'conq').rows, false, 'only the owners')
  const text = serializeMenuLayout(layout)
  assert.match(text, /"contribute": "owners"/)
  assert.deepEqual(parseMenuLayout(text).pages.conq.contribute, 'owners', 'kept in menu-layout.json')
  assert.deepEqual(contributing('named', ['BEN@example.com', 'not an email']), { contribute: 'named', contributors: ['ben@example.com'] }, 'work e-mails only, lower case')
  assert.deepEqual(contributing('anyone', []), {}, 'anything else is everyone (written as nothing)')
  assert.equal(ownRow({ addedBy: 'Ben@Example.com' }, 'ben@example.com'), true)
  assert.equal(ownRow({ addedBy: 'ana@example.com' }, 'ben@example.com'), false)
  assert.equal(ownRow({}, 'ben@example.com'), false, 'a row without who added it is nobody\'s own')
})

test('PGR-07: "Contributors can change every row" — off by default; on, every contributor changes any row, not the owners\' bulk tools (TC-PGR-04)', async () => {
  const { pageRights, placePage, parseMenuLayout, serializeMenuLayout, emptyLayout } = await import('../src/menuLayout.ts')
  const viewer = (email) => ({ email, can: () => false, readOnly: false, manager: false })
  let layout = placePage(emptyLayout(), 'map', { type: 'table', group: 'on-demand', icon: '▤', owners: ['ana@example.com'] })
  assert.equal(pageRights(viewer('ben@example.com'), layout, 'map').anyRow, false, 'off by default')
  layout = placePage(layout, 'map', { sharedRows: true })
  const ben = pageRights(viewer('ben@example.com'), layout, 'map')
  assert.equal(ben.anyRow, true, 'a contributor changes any row')
  assert.equal(ben.editAll, false, 'Replace… and Upload Excel stay with the owners')
  const text = serializeMenuLayout(layout)
  assert.match(text, /"sharedRows": true/)
  assert.equal(parseMenuLayout(text).pages.map.sharedRows, true, 'kept in menu-layout.json')
  assert.equal(placePage(layout, 'map', { icon: '▦' }).pages.map.sharedRows, true, 'kept when the page is changed otherwise')
  layout = placePage(layout, 'map', { contribute: 'named', contributors: ['cleo@example.com'] })
  assert.equal(pageRights(viewer('ben@example.com'), layout, 'map').anyRow, false, 'not a contributor: no row')
  assert.equal(pageRights(viewer('cleo@example.com'), layout, 'map').anyRow, true)
  layout = placePage(layout, 'map', { sharedRows: undefined })
  assert.equal('sharedRows' in parseMenuLayout(serializeMenuLayout(layout)).pages.map, false, 'off again: not written')
})

test('PGR-01, PGR-05: the person who adds a page is its first owner; its owners set who contributes on the page itself (TC-PGR-02)', async () => {
  const { readFileSync } = await import('node:fs')
  const { creatorFirst } = await import('../src/menuLayout.ts')
  assert.deepEqual(creatorFirst('Ana@Example.com', ['ben@example.com', 'ana@example.com']), ['ana@example.com', 'ben@example.com'])
  assert.deepEqual(creatorFirst('', ['ben@example.com']), ['ben@example.com'])
  const dialogs = readFileSync(new URL('../src/components/PageDialogs.tsx', import.meta.url), 'utf8')
  assert.match(dialogs, /owners: mine \? \[\] : addedPageOwners\(viewer\.email, owners\), \.\.\.\(mine \? \{\} : contributeFrom\(contribute\)\)/, 'asked when the page is added (PGR-10)')
  const page = readFileSync(new URL('../src/pages/OnDemandPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /label: 'Page rights…'/, 'on the page, not in People & access')
  assert.match(page, /viewer\.manager \|\| rights\.owner \? ''/, 'its owners and the Tool Owner')
  assert.match(page, /rights\.anyRow \|\| ownRow\(row, me\)/, 'a contributor changes the rows they added')
})

test('PGR-10: Add page, Edit the page and Page rights name the Owner and the Co-owners — one list in menu-layout.json, the owner first; the person adding a page stays among its owners (TC-PGR-06)', async () => {
  const { readFileSync } = await import('node:fs')
  const { addedPageOwners, ownerProblem, ownersChoiceOf, ownersFromChoice } = await import('../src/menuLayout.ts')
  assert.deepEqual(ownersChoiceOf(['ana@example.com', 'ben@example.com']), { owner: 'ana@example.com', coOwners: ['ben@example.com'] })
  assert.deepEqual(ownersChoiceOf([]), { owner: '', coOwners: [] })
  assert.deepEqual(ownersFromChoice({ owner: 'Ben@Example.com', coOwners: ['ana@example.com', 'ben@example.com'] }), ['ben@example.com', 'ana@example.com'], 'the owner first, each once')
  assert.deepEqual(addedPageOwners('Ana@Example.com', { owner: 'ana@example.com', coOwners: ['cleo@example.com'] }), ['ana@example.com', 'cleo@example.com'], 'by default the person adding the page owns it')
  assert.deepEqual(addedPageOwners('ana@example.com', { owner: 'ben@example.com', coOwners: [] }), ['ben@example.com', 'ana@example.com'], 'someone else as Owner: the person adding it is a co-owner')
  assert.deepEqual(addedPageOwners('', { owner: '', coOwners: ['ben@example.com'] }), ['ben@example.com'])
  assert.match(ownerProblem({ owner: 'Ben Smith', coOwners: [] }), /not a work e-mail/)
  assert.equal(ownerProblem({ owner: '', coOwners: [] }), '')
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const dialogs = read('../src/components/PageDialogs.tsx')
  assert.match(dialogs, /useState<OwnersChoice>\(\{ owner: viewer\.email\.trim\(\)\.toLowerCase\(\), coOwners: \[\] \}\)/, 'Add page: the Owner is the person adding it unless they pick someone else')
  assert.equal((dialogs.match(/<PageOwnersFields /g) ?? []).length, 2, 'Add page and Edit the page')
  assert.match(dialogs, /<SearchSelect label="Owner"/, 'the Owner is searched among the people')
  assert.match(dialogs, /<OwnersField label="Co-owners"/)
  assert.doesNotMatch(dialogs, /label="Page co-owners"/)
  assert.match(read('../src/components/PageRightsDialog.tsx'), /<PageOwnersFields value=\{owners\} onChange=\{setOwners\} fixedOwner=\{fixedOwner\}/, 'Page rights too')
})

test('PGB-98: an added page whose group is not in the menu — removed, unknown or none named — shows in Data Insights, kept there by the next save (TC-PGB-49)', () => {
  const placed = (group) => ({ type: 'table', order: 3, icon: '▦', owners: ['ana.costa@example.com'], ...(group ? { group } : {}) })
  const layout = parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout', groups: { 'data-insights': { acceptsPages: false, owners: [] }, 'on-demand': { acceptsPages: true, owners: [], removed: true }, 'g-quality': { name: 'Quality', order: 1, acceptsPages: true, owners: [] } },
    pages: { gone: placed('g-gone'), unknown: placed('testing'), none: placed(), former: placed('data-governance'), removed: placed('on-demand'), kept: placed('g-quality') } }))
  const pages = ['gone', 'unknown', 'none', 'former', 'removed', 'kept', 'never-placed'].map((id) => ({ id, name: id }))
  assert.deepEqual(pagesOfGroup(layout, pages, 'data-insights').map((page) => page.id).sort(), ['former', 'gone', 'never-placed', 'none', 'removed', 'unknown'], 'also when Data Insights does not accept added pages')
  assert.deepEqual(pagesOfGroup(layout, pages, 'g-quality').map((page) => page.id), ['kept'])
  assert.deepEqual([placementOf(layout, 'gone').order, placementOf(layout, 'gone').owners], [3, ['ana.costa@example.com']], 'its order and co-owners stay')
  assert.equal(JSON.parse(serializeMenuLayout(layout)).pages.former.group, 'data-insights')
  assert.equal(placementOf(emptyLayout(), 'conq').group, 'on-demand', 'a page that was never placed stays in On-Demand while that group is in the menu')
})
