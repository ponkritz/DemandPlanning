// The pages of the tool in the menu (PGB-49…PGB-51) and the removable built-in groups On-Demand and Other views (PGB-52).
import test from 'node:test'
import assert from 'node:assert/strict'
import { addGroup, builtInGroupOfPage, builtInHidden, builtInName, builtInNameError, builtInPagesOf, editBuiltInPage, editBuiltInReason, editableBuiltIn, emptyLayout, fallbackGroup, groupsForAdding, menuGroups, mergeMenuLayoutText, moveBuiltInPage, parseMenuLayout, placePage, placementOf, removeGroup, removeGroupReason, removedGroups, resetBuiltInPages, serializeMenuLayout, setGroupRemoved } from '../src/menuLayout.ts'
import { pageMeta } from '../src/pages/registry.ts'

const ids = (layout, group) => builtInPagesOf(layout, group).map((page) => page.id)
const scrum = () => addGroup(emptyLayout(), 'Scrum activities')

test('PGB-49: a page of the tool moves to a group of your own and is ordered there; Restore the default pages puts it back (TC-PGB-40)', () => {
  const { layout: start, id } = scrum()
  let layout = editBuiltInPage(start, 'pireview', { group: id })
  layout = editBuiltInPage(layout, 'health', { group: id })
  layout = editBuiltInPage(layout, 'pulse', { group: id })
  assert.deepEqual(ids(layout, id), ['pulse', 'pireview', 'health'], 'the build order until moved')
  assert.equal(ids(layout, 'data-insights').includes('pireview'), false, 'no longer in Data Insights')
  assert.equal(builtInGroupOfPage(layout, pageMeta('pireview')), id)
  layout = moveBuiltInPage(layout, id, 'health', -1)
  assert.deepEqual(ids(layout, id), ['pulse', 'health', 'pireview'], '↑ ↓ work in the group of your own')
  const text = serializeMenuLayout(layout)
  assert.deepEqual(JSON.parse(text).builtInPages, { health: { group: id }, pireview: { group: id }, pulse: { group: id } })
  assert.deepEqual(ids(parseMenuLayout(text), id), ['pulse', 'health', 'pireview'], 'read back the same')
  // A group removed meanwhile (or unknown to the menu): the page shows in its own group.
  const gone = parseMenuLayout(text.replace(/"g-scrum-activities": \{[^}]*\},?/, ''))
  assert.equal(builtInGroupOfPage(gone, pageMeta('pireview')), 'data-insights')
  const reset = resetBuiltInPages(layout)
  assert.equal(reset.builtInPages, undefined)
  assert.deepEqual(ids(reset, 'data-insights'), ids(emptyLayout(), 'data-insights'))
  assert.equal(serializeMenuLayout(emptyLayout()).includes('builtInPages'), false, 'an unchanged layout is written as before')
})

test('PGB-50, PGB-51: the menu name (unique, empty = as built) and hidden; Admin, Home, the Backlogs and Release Details are not editable (TC-PGB-40)', () => {
  let layout = editBuiltInPage(emptyLayout(), 'pulse', { name: 'Monthly pulse' })
  assert.equal(builtInName(layout, pageMeta('pulse')), 'Monthly pulse')
  assert.match(builtInNameError(layout, 'overview', 'monthly PULSE'), /already the name of another page/)
  assert.match(builtInNameError(layout, 'overview', 'Sample findings', ['Sample findings']), /already the name/)
  assert.equal(builtInNameError(layout, 'pulse', 'Monthly pulse'), '')
  layout = editBuiltInPage(layout, 'pulse', { name: '' })
  assert.equal(layout.builtInPages, undefined, 'back to the built name: nothing kept')
  layout = editBuiltInPage(layout, 'docs', { hidden: true })
  assert.equal(builtInHidden(layout, 'docs'), true)
  assert.equal(ids(layout, 'data-governance').includes('docs'), true, 'still listed (hidden only from the menu)')
  for (const id of ['admin', 'home', 'board', 'ondemand', 'brite', 'windchill']) { assert.equal(editableBuiltIn(id), false, id); assert.ok(editBuiltInReason(id)); assert.throws(() => editBuiltInPage(emptyLayout(), id, { hidden: true })) }
  // Unknown pages and bad groups in the file are dropped.
  const read = parseMenuLayout(JSON.stringify({ schema: 1, kind: 'menu-layout', groups: {}, pages: {}, builtInPages: { admin: { hidden: true }, pulse: { group: 'release-details', name: '  Pulse  ' }, nothing: { hidden: true } } }))
  assert.deepEqual(read.builtInPages, { pulse: { name: 'Pulse' } })
})

test('PGB-49: the edits of the pages of the tool are merged field by field (GIT-17)', () => {
  const base = serializeMenuLayout(emptyLayout())
  const mine = serializeMenuLayout(editBuiltInPage(emptyLayout(), 'pulse', { name: 'Monthly pulse' }))
  const theirs = serializeMenuLayout(editBuiltInPage(editBuiltInPage(emptyLayout(), 'pulse', { hidden: true }), 'docs', { group: 'my-work' }))
  const merged = parseMenuLayout(mergeMenuLayoutText(base, mine, theirs, true))
  assert.deepEqual(merged.builtInPages, { docs: { group: 'my-work' }, pulse: { name: 'Monthly pulse', hidden: true } })
  // One side restored the default: removed, as the other did not change it.
  const restored = parseMenuLayout(mergeMenuLayoutText(mine, base, mine, true))
  assert.equal(restored.builtInPages, undefined)
})

test('PGB-52: On-Demand and Other views can be removed when they hold no added page, and restored; a custom group holding a moved page is not empty (TC-PGB-41)', () => {
  const layout = emptyLayout()
  assert.match(removeGroupReason(layout, 'data-insights', []), /built-in group cannot be removed/)
  assert.match(removeGroupReason(layout, 'on-demand', ['conq']), /Move or remove its 1 page first/, 'CoNQ (no placement) is in On-Demand')
  assert.equal(removeGroupReason(layout, 'other-views', ['conq']), '', 'Other views holds no added page')
  const removed = removeGroup(layout, 'other-views', ['conq'])
  assert.equal(menuGroups(removed).some((group) => group.id === 'other-views'), false)
  assert.deepEqual(removedGroups(removed).map((group) => group.id), ['other-views'])
  assert.equal(JSON.parse(serializeMenuLayout(removed)).groups['other-views'].removed, true)
  assert.equal(groupsForAdding({ email: '', can: () => true, readOnly: false, manager: true }, removed).some((group) => group.id === 'other-views'), false, '＋ Add page no longer offers it')
  assert.equal(menuGroups(setGroupRemoved(removed, 'other-views', false)).some((group) => group.id === 'other-views'), true, 'Restore')
  // On-Demand removed: a page whose group is not in the menu goes to the first group that accepts added pages.
  let quality = addGroup(emptyLayout(), 'Quality')
  let next = placePage(quality.layout, 'conq', { group: quality.id })
  next = removeGroup(next, 'on-demand', ['conq'])
  assert.equal(fallbackGroup(next), quality.id)
  assert.equal(placementOf(next, 'stray').group, quality.id)
  const owners = setGroupRemoved({ ...next, groups: { ...next.groups, 'on-demand': { ...next.groups['on-demand'], owners: ['a@example.com'] } } }, 'on-demand', false)
  assert.deepEqual(menuGroups(owners).find((group) => group.id === 'on-demand').owners, ['a@example.com'], 'co-owners kept while removed')
  assert.throws(() => setGroupRemoved(emptyLayout(), 'my-work', true), /Only On-Demand and Other views/)
  const { layout: withScrum, id } = scrum()
  const moved = editBuiltInPage(withScrum, 'pireview', { group: id })
  assert.match(removeGroupReason(moved, id, []), /Move or remove its 1 page first/)
})
