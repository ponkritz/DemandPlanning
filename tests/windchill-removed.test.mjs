// GIT-63 (TC-GIT-61): a Windchill export removed here is remembered, so the read from Git never adds it back; importing
// it again here takes it off the list. Pure helpers of src/windchillViews.ts over an in-memory storage.
import assert from 'node:assert/strict'
import test from 'node:test'
import { loadRemovedWindchill, notRemovedHere, setWindchillRemoved } from '../src/windchillViews.ts'

const memory = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, String(value)) } } }

test('GIT-63: a removed export is remembered and left out of the Git folder listing; importing it again brings it back (TC-GIT-61)', () => {
  const storage = memory()
  assert.deepEqual([...loadRemovedWindchill(storage)], [])
  setWindchillRemoved('wc-model-releases', true, storage)
  setWindchillRemoved('wc-model-releases', true, storage)
  assert.deepEqual([...loadRemovedWindchill(storage)], ['wc-model-releases'], 'kept once')
  const listing = [{ name: 'wc-model-releases.json', sha: 'a' }, { name: 'wc-s-and-s-it.json', sha: 'b' }]
  assert.deepEqual(notRemovedHere(listing, loadRemovedWindchill(storage)).map((entry) => entry.name), ['wc-s-and-s-it.json'], 'only the removed one is left out')
  setWindchillRemoved('wc-model-releases', false, storage)
  assert.deepEqual(notRemovedHere(listing, loadRemovedWindchill(storage)).length, 2, 'importing again takes it off the list')
})

test('GIT-63: a broken or foreign stored list is read as empty or filtered (TC-GIT-61)', () => {
  const storage = memory()
  storage.setItem('demand-planning-windchill-removed-v1', '{not json')
  assert.deepEqual([...loadRemovedWindchill(storage)], [])
  storage.setItem('demand-planning-windchill-removed-v1', JSON.stringify(['ok-id', 42, '../etc', 'x'.repeat(81)]))
  assert.deepEqual([...loadRemovedWindchill(storage)], ['ok-id'])
})
