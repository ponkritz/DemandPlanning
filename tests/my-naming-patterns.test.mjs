import test from 'node:test'
import assert from 'node:assert/strict'
import { loadMyNamingPatterns, myPatternsFor, myPatternsVersion, setMyNamingPatterns } from '../src/myNamingPatterns.ts'
import { myStreamPatterns, streamPatterns } from '../src/releaseSource.ts'
import { defaultStreamReleases } from '../src/releaseOverview.ts'

const memory = (initial = {}) => { const data = new Map(Object.entries(initial)); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) } }

test('My naming patterns: IOCC, Content and Tool Validations only, kept here, used for me on my Release pages instead of the shared ones (QV-60, TC-QV-41)', () => {
  const storage = memory({ 'demand-planning-my-naming-patterns-v1': JSON.stringify({ Content: [{ label: '', pattern: 'MY_{*}' }], DP: [{ label: '', pattern: '{*}' }], IOCC: [{ label: '', pattern: '((' }] }) })
  loadMyNamingPatterns(storage)
  assert.deepEqual(myPatternsFor('Content'), [{ label: '', pattern: 'MY_{*}' }])
  assert.equal(myPatternsFor('DP'), undefined, 'never DP or CP')
  const shared = { namingPatterns: { Content: [{ label: '', pattern: 'SHARED_{*}' }], 'Tool Validations': [{ label: 'TV', pattern: 'TV {*}' }] } }
  assert.deepEqual(myStreamPatterns(shared, 'Content'), [{ label: '', pattern: 'MY_{*}' }], 'mine wins where I set it')
  assert.deepEqual(myStreamPatterns(shared, 'Tool Validations'), [{ label: 'TV', pattern: 'TV {*}' }], 'the shared ones elsewhere')
  const before = myPatternsVersion()
  setMyNamingPatterns('Tool Validations', [{ label: ' Mine ', pattern: ' TOOL {*} ' }], storage)
  assert.ok(myPatternsVersion() > before, 'a change is a new version (the figures are worked out again)')
  assert.deepEqual(myStreamPatterns(shared, 'Tool Validations'), [{ label: 'Mine', pattern: 'TOOL {*}' }])
  assert.deepEqual(JSON.parse(storage.getItem('demand-planning-my-naming-patterns-v1'))['Tool Validations'], [{ label: 'Mine', pattern: 'TOOL {*}' }])
  setMyNamingPatterns('Content', undefined, storage)
  assert.deepEqual(myStreamPatterns(shared, 'Content'), [{ label: '', pattern: 'SHARED_{*}' }], 'back to the shared ones')
  assert.throws(() => setMyNamingPatterns('CP', [{ label: '', pattern: '{*}' }], storage), /Interoperability, Content and Tool Validations only/)
  setMyNamingPatterns('Tool Validations', undefined, storage)
})

// SE-06: my own patterns never change the figures everyone shares.
const doc = (id, title) => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath: 'DHP.Vault\\Content', iterationPath: 'DHP', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', approvalDate: '2026-10-05T10:00:00Z' })
test('SE-06: Pulse Check, My dashboard and the pack count with the shared patterns, whatever my own patterns are; my Release page uses mine (QV-60, TC-QV-53)', () => {
  const storage = memory()
  loadMyNamingPatterns(storage)
  const items = [doc(1, 'ABC_RELEASE_IFU'), doc(2, 'ABC_RELEASE_Labels')]
  const state = { azureSources: [{ connectionId: 'content', name: 'content', role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-10-20T00:00:00Z', items }] }
  const profiles = [{ id: 'content', reason: 'Content', viewName: 'Content [Completed Releases]', role: 'release-source' }]
  const content = () => defaultStreamReleases(state, profiles, '2026-10', 'UTC').find((stream) => stream.name === 'Content')
  assert.equal(content().releases.length, 1, 'the built-in pattern: one release ABC_RELEASE with two documents')
  setMyNamingPatterns('Content', [{ label: '', pattern: '{*}' }], storage)
  assert.equal(content().releases.length, 1, 'my own pattern (every Title a release) does not change the shared count')
  assert.notDeepEqual(streamPatterns(undefined, 'Content'), [{ label: '', pattern: '{*}' }], 'the shared patterns are not mine')
  assert.deepEqual(myStreamPatterns(undefined, 'Content'), [{ label: '', pattern: '{*}' }], 'my Release page names the releases with mine')
  setMyNamingPatterns('Content', undefined, storage)
})
