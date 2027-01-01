import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { moveOwnViewData, ownDataFiles, ownDataFolder, viewDataPath } from '../src/ownViewData.ts'
import { serializeSnapshot, snapshotFile } from '../src/gitSnapshots.ts'
import { viewDataFiles } from '../src/viewRemoval.ts'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'

// CON-262, CON-263 (TC-CON-169): the on-prem data of an own view is in its owner's folder; a stream's stays shared. Synthetic data only.
const base = 'https://tfs.example.invalid/Coll', email = 'Ana@Example.com', folder = 'other-views/ana@example.com'
const view = (id, viewName, extra = {}) => ({ id, reason: viewName, viewName, role: 'reference', url: `${base}/Project`, baseUrl: base, query: 'SELECT [System.Id] FROM WorkItems', ...extra })
const mine = view('mine-1', 'Supplier X'), stream = view('dp-1', 'DP', { role: 'release-source' })
const data = (connection, fetchedAt = '2026-12-01T10:00:00.000Z') => serializeSnapshot(snapshotFile(connection, { connectionId: connection.id, name: connection.viewName, role: connection.role, organization: 'Coll', project: 'Project', query: connection.query, fetchedAt, items: [] }))
const setup = (views) => JSON.stringify({ schema: 1, kind: 'azure-devops-views', views })
const config = { owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }

test('CON-262: an own view’s data goes to the person’s own folder, a stream’s to azure-data/, and nothing is saved without a work email (TC-CON-169)', () => {
  assert.equal(ownDataFolder(email), folder)
  assert.equal(viewDataPath(mine, email), `${folder}/mine-1.json`)
  assert.equal(viewDataPath(stream, email), 'azure-data/dp-1.json')
  assert.equal(viewDataPath(stream, ''), 'azure-data/dp-1.json', 'a stream needs no work email')
  assert.equal(viewDataPath(mine, ''), '', 'an own view without a work email has no place, never the shared one')
  const source = readFileSync(new URL('../src/useGitSnapshots.ts', import.meta.url), 'utf8')
  assert.match(source, /const path = viewDataPath\(profile, readWorkEmail\(\)\)\s+if \(!path\) \{ note\(/, 'the save uses this place and says why nothing is saved')
})

test('CON-263: only the person’s own views leave the shared folder — a stream and another person’s view stay, newer own data is kept (TC-CON-169)', async () => {
  const other = view('other-1', 'Audit Y'), wrong = view('listed-1', 'Listed in the shared setup'), newer = view('mine-2', 'Kept newer')
  const gh = fakeGitHub({ files: {
    'azure-views.json': setup([stream, wrong]),
    ...Object.fromEntries([mine, stream, other, wrong, newer].map((entry) => [`azure-data/${entry.id}.json`, data(entry)])),
    [`${folder}/mine-2.json`]: data(newer, '2026-12-05T10:00:00.000Z'),
  } })
  const moved = await moveOwnViewData(config, 'test-token', email, [mine, stream, wrong, newer], gh.fetch)
  assert.deepEqual(moved, ['Supplier X', 'Kept newer'])
  assert.equal(gh.read('azure-data/mine-1.json'), null)
  assert.equal(JSON.parse(gh.read(`${folder}/mine-1.json`)).connection.id, 'mine-1')
  for (const id of ['dp-1', 'other-1', 'listed-1']) assert.ok(gh.read(`azure-data/${id}.json`), `${id} stays in the shared folder`)
  assert.equal(JSON.parse(gh.read(`${folder}/mine-2.json`)).source.fetchedAt, '2026-12-05T10:00:00.000Z', 'the newer data is not replaced')
  const writes = gh.writes.length
  assert.deepEqual(await moveOwnViewData(config, 'test-token', email, [mine, newer], gh.fetch), [], 'a second start has nothing to move')
  assert.equal(gh.writes.length, writes)
  assert.deepEqual(await ownDataFiles(config, 'test-token', 'mine-1', gh.fetch), [`${folder}/mine-1.json`])
  assert.deepEqual(await viewDataFiles(config, 'test-token', 'mine-1', gh.fetch), [`${folder}/mine-1.json`], 'Delete for everyone lists it')
})

test('CON-263: the shared file stays when the copy in the own folder cannot be written (TC-CON-169)', async () => {
  const gh = fakeGitHub({ files: { 'azure-views.json': setup([]), 'azure-data/mine-1.json': data(mine) } })
  const failing = (url, init) => init?.method === 'PUT' ? Promise.resolve(new Response('{"message":"Server Error"}', { status: 500 })) : gh.fetch(url, init)
  assert.deepEqual(await moveOwnViewData(config, 'test-token', email, [mine], failing), [])
  assert.ok(gh.read('azure-data/mine-1.json'))
})
