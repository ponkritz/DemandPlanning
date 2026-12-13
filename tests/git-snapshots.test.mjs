import test from 'node:test'
import assert from 'node:assert/strict'
import { snapshotFile, serializeSnapshot, parseSnapshot, snapshotDigest, applySnapshots, sharedThroughGit } from '../src/gitSnapshots.ts'
import { readFileSync } from 'node:fs'
import { listFolder, readRawFile, fileSha } from '../src/gitStorage.ts'
import { appShellSource } from './app-shell-source.mjs'

const connection = { id: 'dp', url: 'https://ads.corp.example/tfs/Coll/DHFI', baseUrl: 'https://ads.corp.example/tfs', reason: 'DP', viewName: 'Digital Platform', role: 'release-source', query: 'SELECT [System.Id] FROM WorkItems WHERE x = 1' }
const item = (id, extra = {}) => ({ key: `coll/dhfi/${id}`, id, organization: 'Coll', project: 'DHFI', title: `Doc ${id}`, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath: 'DHFI', iterationPath: 'DHFI', tags: '', url: '', syncedAt: '2026-10-20T10:00:00Z', ...extra })
const source = (fetchedAt, n = 2) => ({ connectionId: 'dp', name: 'DP', role: 'release-source', organization: 'Coll', project: 'DHFI', query: connection.query, fetchedAt, items: Array.from({ length: n }, (_, id) => item(id)) })

test('only on-prem read-only views go through Git; the file has the settings and data, never a PAT', () => {
  assert.equal(sharedThroughGit(connection), true)
  assert.equal(sharedThroughGit({ ...connection, role: 'time-tracking' }), false, 'QMS-0025 Time Writing is fetched directly')
  assert.equal(sharedThroughGit({ ...connection, baseUrl: undefined }), false, 'cloud views are fetched directly')
  const text = serializeSnapshot(snapshotFile({ ...connection, token: 'pat' }, { ...source('2026-10-20T10:00:00Z'), fromGit: true }))
  assert.equal(text.includes('pat"') || text.includes('token') || text.includes('fromGit'), false)
  assert.equal(parseSnapshot(text).source.items.length, 2)
  assert.throws(() => parseSnapshot('{"schema":1,"kind":"azure-devops-views","views":[]}'), /not a Demand Planning view snapshot/)
})

test('an unchanged fetch has the same digest; a newer snapshot from Git replaces an older one only', async () => {
  assert.equal(await snapshotDigest(source('2026-10-20T10:00:00Z')), await snapshotDigest(source('2026-10-21T10:00:00Z')), 'fetch time does not count')
  const stamped = (at) => ({ ...source(at), items: [item(1, { syncedAt: at })] })
  assert.equal(await snapshotDigest(stamped('2026-10-20T10:00:00Z')), await snapshotDigest(stamped('2026-10-21T10:00:00Z')), 'nor each item’s own fetch time')
  assert.notEqual(await snapshotDigest(source('2026-10-20T10:00:00Z')), await snapshotDigest(source('2026-10-20T10:00:00Z', 3)))
  const file = parseSnapshot(serializeSnapshot(snapshotFile(connection, source('2026-10-20T10:00:00Z', 3))))
  const older = applySnapshots([source('2026-10-19T10:00:00Z', 1)], [file])
  assert.deepEqual([older.applied, older.sources[0].items.length, older.sources[0].fromGit], [['Digital Platform'], 3, true])
  const newer = applySnapshots([source('2026-10-21T10:00:00Z', 1)], [file])
  assert.deepEqual([newer.applied, newer.sources[0].items.length], [[], 1], 'a newer local fetch is kept')
  assert.equal(applySnapshots(undefined, [file]).sources.length, 1)
})

test('Git helpers: folder listing, raw read for large files, version id of any size', async () => {
  const config = { owner: 'me', repo: 'data', branch: 'main', path: 'azure-data' }
  const seen = []
  const fetchImpl = async (url, init = {}) => {
    seen.push(init.headers?.Accept)
    if (url.includes('/contents/azure-data?')) return Response.json([{ type: 'file', name: 'dp.json', path: 'azure-data/dp.json', sha: 'a' }, { type: 'dir', name: 'x', path: 'azure-data/x', sha: 'b' }])
    if (init.headers?.Accept === 'application/vnd.github.raw+json') return new Response('raw text')
    return Response.json({ sha: 'big', content: '', encoding: 'none' })
  }
  assert.deepEqual(await listFolder(config, 't', fetchImpl), [{ name: 'dp.json', path: 'azure-data/dp.json', sha: 'a' }])
  assert.equal(await readRawFile({ ...config, path: 'azure-data/dp.json' }, 't', fetchImpl), 'raw text')
  assert.equal(await fileSha({ ...config, path: 'azure-data/dp.json' }, 't', fetchImpl), 'big')
  const missing = async (url) => new Response('', { status: url.includes('/branches/') ? 200 : 404 })
  assert.deepEqual(await listFolder(config, 't', missing), [])
  assert.equal(await fileSha(config, 't', missing), null)
})

test('a snapshot with invalid items or an unreadable fetch time is refused; unreadable local dates are replaced', () => {
  const text = (file) => serializeSnapshot(file)
  assert.throws(() => parseSnapshot(text({ ...snapshotFile(connection, source('2026-10-20T10:00:00Z')), source: { ...source('2026-10-20T10:00:00Z'), items: [null] } })), /invalid work items/)
  assert.throws(() => parseSnapshot(text({ ...snapshotFile(connection, source('2026-10-20T10:00:00Z')), source: { ...source('2026-10-20T10:00:00Z'), items: [{ id: 1 }] } })), /invalid work items/)
  assert.throws(() => parseSnapshot(text(snapshotFile(connection, source('yesterday')))), /not a Demand/)
  const file = parseSnapshot(text(snapshotFile(connection, source('2026-10-20T10:00:00Z', 3))))
  assert.deepEqual(applySnapshots([source('garbage', 1)], [file]).sources[0].items.length, 3, 'local data without a readable fetch time is replaced')
  assert.deepEqual(applySnapshots([source('2026-10-21T10:00:00Z', 1)], [{ ...file, source: { ...file.source, fetchedAt: 'garbage' } }]).applied, [], 'a snapshot without a readable fetch time never replaces data')
})

test('a snapshot fetched with another query than the connection has here is not applied (TC-CON-45)', () => {
  const file = parseSnapshot(serializeSnapshot(snapshotFile(connection, { ...source('2026-10-22T10:00:00Z', 3), query: 'SELECT [System.Id] FROM WorkItems WHERE old = 1' })))
  const result = applySnapshots([source('2026-10-20T10:00:00Z', 1)], [file], () => connection.query)
  assert.deepEqual([result.applied, result.otherQuery, result.sources[0].items.length], [[], ['Digital Platform'], 1], 'the newer old-query data does not replace the data here')
  const same = applySnapshots([source('2026-10-20T10:00:00Z', 1)], [parseSnapshot(serializeSnapshot(snapshotFile(connection, source('2026-10-22T10:00:00Z', 3))))], () => `  ${connection.query.toUpperCase()} `)
  assert.equal(same.sources[0].items.length, 3, 'the same query (spaces and letter case aside) is applied')
  assert.equal(applySnapshots(undefined, [file], () => undefined).sources.length, 1, 'a connection without a query takes the data')
})

// GIT-47 (TC-GIT-46): the on-prem views' data from Git is read after start, file by file.
const code = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('GIT-47: at start the on-prem views\' data is read only after the setup and the start-up fetch (or 60 seconds), once the browser is idle (TC-GIT-46)', () => {
  const app = appShellSource()
  const setupChain = app.slice(app.indexOf('const setup = git.syncViews('), app.indexOf('const exports = git.pullWindchill()'))
  assert.doesNotMatch(setupChain, /pullSnapshots/, 'the setup chain no longer reads the data')
  const startJob = app.slice(app.indexOf("runInBackground('startup:fetch'"), app.indexOf('const [snapshotWaitOver'))
  assert.match(startJob, /try \{[\s\S]*await azure\.fetchCloud\(\)[\s\S]*\} finally \{ setStartFetchOver\(true\) \}/, 'the fetch ends the wait, fetched or failed')
  assert.match(app, /window\.setTimeout\(\(\) => setSnapshotWaitOver\(true\), 60000\)/)
  const pull = app.slice(app.indexOf('const snapshotsPulled = useRef(false)'))
  assert.match(pull, /window\.azureDevOps \|\| !git\.connected \|\| azure\.isSample \|\| !setupSynced \|\| !\(startFetchOver \|\| snapshotWaitOver \|\| \(autoFetched\.current && !azure\.connectionProfiles\.length\)\)\) return/)
  assert.match(pull, /void whenIdle\(\)\.then\(\(\) => git\.pullSnapshots\(\)\)/)
  assert.match(app, /requestIdleCallback\(\(\) => resolve\(\), \{ timeout: 5000 \}\)/)
})

test('GIT-47: the files are read one after another and each is applied as soon as it is read, with a turn for the browser between files (TC-GIT-46)', () => {
  // useGitStorage.ts and the useGit*.ts parts it is split into (one hook).
  const useGitStorageMain = code('src/useGitStorage.ts')
  const hook = [useGitStorageMain, ...[...useGitStorageMain.matchAll(/^import .* from '\.\/(useGit\w+)'\r?$/gm)].map((part) => code(`src/${part[1]}.ts`))].join('\n')
  const pull = hook.slice(hook.indexOf('async function pullSnapshots('), hook.indexOf('async function pullSnapshot('))
  const loop = pull.slice(pull.indexOf('for (const [index, entry] of entries.entries())'))
  assert.ok(loop.indexOf('window.setTimeout(resolve, 0)') < loop.indexOf('readRawFile('), 'a turn before each file but the first')
  assert.ok(loop.indexOf('readRawFile(') < loop.indexOf('store.setState('), 'applied in the loop, right after the read')
  assert.match(loop, /store\.setState\(\(state\) => \(\{ \.\.\.state, azureSources: applySnapshots\(state\.azureSources, \[file\], queryOf\)\.sources \}\)\)/)
  assert.doesNotMatch(pull, /store\.update\(/, 'no single update of all files at the end')
})

test('GIT-47: applying the files one by one gives the same data as applying them together; an older file never replaces newer data (TC-GIT-46)', () => {
  const other = { ...connection, id: 'cp' }
  const a = snapshotFile(connection, source('2026-10-21T10:00:00Z', 3))
  const b = snapshotFile(other, { ...source('2026-10-21T10:00:00Z', 2), connectionId: 'cp' })
  const stale = snapshotFile(connection, source('2026-10-20T10:00:00Z', 1))
  const together = applySnapshots([], [a, b, stale]).sources
  let oneByOne = []
  for (const file of [a, b, stale]) oneByOne = applySnapshots(oneByOne, [file]).sources
  assert.deepEqual(oneByOne, together)
  assert.equal(oneByOne.find((entry) => entry.connectionId === 'dp').items.length, 3, 'the older file did not replace the newer data')
})
