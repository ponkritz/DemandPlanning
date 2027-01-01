import test from 'node:test'
import assert from 'node:assert/strict'
import { builtinEntry, builtinOwnersReason, builtinOwns, builtinTabHosts, builtinTabsFile, builtinTabsReason, emptyBuiltinTabs, isBuiltinTabHost, mergeBuiltinTabsText, parseBuiltinTabs, reservedPageIds, serializeBuiltinTabs, withBuiltinOwners, withBuiltinTabs } from '../src/builtinPageTabs.ts'
import { builtInGroupOf } from '../src/menuLayout.ts'
import { mergePageTabs, orphanTabs, restoreTabs } from '../src/pageTabs.ts'
import { pagesOfFile } from '../src/gitWatch.ts'

// PGB-41…PGB-43 (TC-PGB-32): tabs on a built-in page — Team Capacity's list and co-owners in builtin-page-tabs.json, merged
// by tab id and as sets of co-owners, the rights (the Tool Owner and the page's co-owners), the list found again from the tab
// pages (PGB-38). Synthetic data only.
const viewer = (over = {}) => ({ email: 'ada@example.com', can: () => true, readOnly: false, manager: false, ...over })
const git = { connected: true, readOnly: false, isSample: false }
const file = (pages) => serializeBuiltinTabs({ schema: 1, kind: 'builtin-page-tabs', pages })

test('PGB-42: the file keeps the tabs and co-owners of Team Capacity only, validated; an empty list is written as before (TC-PGB-32)', () => {
  assert.equal(builtinTabsFile, 'builtin-page-tabs.json')
  assert.deepEqual(Object.keys(builtinTabHosts), ['teamcapacity'])
  assert.equal(builtinTabHosts.teamcapacity.group, builtInGroupOf('Data Insights'), 'the tab pages go to Team Capacity’s own menu group')
  assert.equal(isBuiltinTabHost('teamcapacity'), true)
  assert.equal(isBuiltinTabHost('pireview'), false)
  assert.equal(serializeBuiltinTabs(emptyBuiltinTabs()), '{\n  "schema": 1,\n  "kind": "builtin-page-tabs",\n  "pages": {}\n}\n')
  const read = parseBuiltinTabs(JSON.stringify({ schema: 1, kind: 'builtin-page-tabs', pages: {
    teamcapacity: { owners: ['Ada@Example.com', 'not an email', 'ada@example.com'], tabs: [{ id: 'team-capacity-plans', name: ' Plans ' }, { id: 'team-capacity-plans', name: 'Again' }, { id: 'teamcapacity', name: 'Self' }, { id: 'BAD', name: 'Bad' }] },
    pireview: { owners: ['sam@example.com'], tabs: [{ id: 'x', name: 'X' }] },
  } }))
  assert.deepEqual(read.pages, { teamcapacity: { owners: ['ada@example.com'], tabs: [{ id: 'team-capacity-plans', name: 'Plans' }] } }, 'a page that takes no tabs is dropped')
  assert.equal(serializeBuiltinTabs(parseBuiltinTabs(serializeBuiltinTabs(read))), serializeBuiltinTabs(read), 'the same text again')
  assert.throws(() => parseBuiltinTabs('{'), /not valid JSON/)
  assert.throws(() => parseBuiltinTabs(JSON.stringify({ schema: 1, kind: 'menu-layout' })), /not a list of built-in page tabs/)
  const changed = withBuiltinOwners(withBuiltinTabs(emptyBuiltinTabs(), 'teamcapacity', [{ id: 'a', name: 'A' }]), 'teamcapacity', ['SAM@example.com'])
  assert.deepEqual(builtinEntry(changed, 'teamcapacity'), { owners: ['sam@example.com'], tabs: [{ id: 'a', name: 'A' }] })
  assert.deepEqual(builtinEntry(emptyBuiltinTabs(), 'teamcapacity'), { owners: [], tabs: [] })
  // GIT-18: a newer file opens Team Capacity afresh.
  assert.deepEqual(pagesOfFile('builtin-page-tabs.json', 'planning-data.json'), { pages: ['teamcapacity'], loader: 'remount' })
  // PGB-41: no added page takes the id of a built-in page that takes tabs.
  assert.deepEqual(reservedPageIds, ['teamcapacity'])
})

test('PGB-42: two saves merge — a tab each person added stays, a removal and a rename are kept, co-owners merge as sets (TC-PGB-32)', () => {
  const base = file({ teamcapacity: { owners: ['ada@example.com'], tabs: [{ id: 'plans', name: 'Plans' }] } })
  const mine = file({ teamcapacity: { owners: ['ada@example.com', 'sam@example.com'], tabs: [{ id: 'plans', name: 'Plans' }, { id: 'leave', name: 'Leave' }] } })
  const theirs = file({ teamcapacity: { owners: [], tabs: [{ id: 'plans', name: 'Plan notes' }, { id: 'risks', name: 'Risks' }] } })
  const merged = parseBuiltinTabs(mergeBuiltinTabsText(base, mine, theirs, true)).pages.teamcapacity
  assert.deepEqual(merged.tabs.map((tab) => tab.name).sort(), ['Leave', 'Plan notes', 'Risks'])
  assert.deepEqual(merged.owners, ['sam@example.com'], 'Ada removed by them, Sam added by me')
  const removed = file({ teamcapacity: { owners: ['ada@example.com'], tabs: [] } })
  assert.deepEqual(parseBuiltinTabs(mergeBuiltinTabsText(base, removed, base, true)).pages, { teamcapacity: { owners: ['ada@example.com'], tabs: [] } }, 'a removed tab stays removed')
  assert.throws(() => mergeBuiltinTabsText(base, theirs, 'not json', true), /cannot be read by this version of the app, so it was not written over/, 'GIT-70: an unreadable file in Git is never written over')
  // The same tab merge as a page file's (PGB-37): without a base both sides' tabs stay.
  assert.deepEqual(mergePageTabs(null, [{ id: 'a', name: 'A' }], [{ id: 'b', name: 'B' }], true), [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }])
})

test('PGB-41, PGB-43: who changes Team Capacity’s tabs — the Tool Owner and its co-owners; only the Tool Owner names the co-owners (TC-PGB-32)', () => {
  const owned = withBuiltinOwners(emptyBuiltinTabs(), 'teamcapacity', ['ada@example.com'])
  assert.equal(builtinTabsReason(viewer({ manager: true }), git, emptyBuiltinTabs(), 'teamcapacity'), '', 'the Tool Owner')
  assert.equal(builtinTabsReason(viewer({ email: ' ADA@example.com ' }), git, owned, 'teamcapacity'), '', 'a co-owner')
  assert.match(builtinTabsReason(viewer(), git, emptyBuiltinTabs(), 'teamcapacity'), /Only the Tool Owner and the co-owners of Team Capacity/, 'a role right alone gives no tabs')
  assert.equal(builtinOwns(viewer(), owned, 'teamcapacity'), true)
  assert.equal(builtinOwns(viewer({ readOnly: true }), owned, 'teamcapacity'), false, 'fail closed without the roles file')
  assert.equal(builtinOwns(viewer({ viewingAs: true, manager: true }), owned, 'teamcapacity'), false, 'not in View as')
  assert.match(builtinTabsReason(viewer({ manager: true }), { ...git, connected: false }, owned, 'teamcapacity'), /Connect Git storage/)
  assert.match(builtinTabsReason(viewer({ manager: true }), { ...git, isSample: true }, owned, 'teamcapacity'), /sample data/)
  assert.match(builtinTabsReason(viewer({ manager: true }), { ...git, readOnly: true }, owned, 'teamcapacity'), /View only/)
  assert.equal(builtinOwnersReason(viewer({ manager: true }), git, 'teamcapacity'), '')
  assert.match(builtinOwnersReason(viewer(), git, 'teamcapacity'), /Only the Tool Owner/, 'a co-owner does not name co-owners')
})

test('PGB-41, PGB-38: a tab page names Team Capacity, so a lost list is found again and put back (TC-PGB-32)', () => {
  const pages = [{ id: 'team-capacity-plans', name: 'Team Capacity · Plans', tabOf: 'teamcapacity' }, { id: 'other', name: 'Other', tabOf: 'supplier-issues' }]
  const orphans = orphanTabs(pages, 'teamcapacity', [], 'Team Capacity')
  assert.deepEqual(orphans, [{ id: 'team-capacity-plans', name: 'Plans' }])
  assert.deepEqual(restoreTabs([], orphans, 'Team Capacity'), [{ id: 'team-capacity-plans', name: 'Plans' }])
  assert.deepEqual(orphanTabs(pages, 'teamcapacity', [{ id: 'team-capacity-plans', name: 'Plans' }], 'Team Capacity'), [])
})
