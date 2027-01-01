import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { loadWindchillViews, windchillCell } from '../src/windchillViews.ts'
import { windchillSnapshotFile, parseWindchillSnapshot, applyWindchillSnapshots } from '../src/windchillSnapshots.ts'

const view = { id: 'dhf', name: 'Released DHF', entitySet: 'DocMgmt/Documents', filters: [{ field: 'Number', op: 'startswith', value: 'DHF' }, { field: 'State/Value', op: 'eq', value: 'RELEASED' }, { field: 'LastModified', op: 'ge', value: '2026-09-01' }, { field: 'Name', op: 'contains', value: "O'Brien" }], columns: ['Number', 'Name', 'State/Value'], showInMenu: true }

test('a cell of an export: a column by its name, else a path into the value', () => {
  assert.equal(windchillCell({ Number: 'DHF-1', State: { Value: 'RELEASED', Display: 'Released' } }, 'State/Value'), 'RELEASED')
  assert.equal(windchillCell({ State: { Value: 'RELEASED', Display: 'Released' } }, 'State'), 'Released')
  assert.equal(windchillCell({}, 'Missing/Path'), '')
})

test('CON-280: the app holds no code, bridge or channel that reaches a Windchill server (TC-CON-189)', () => {
  const root = new URL('../', import.meta.url), read = (path) => readFileSync(new URL(path, root), 'utf8')
  for (const gone of ['electron/windchill.cjs', 'electron/windchill-hosts.cjs', 'src/windchill.ts', 'src/windchillBridge.ts', 'src/windchillBrowser.ts']) assert.equal(existsSync(new URL(gone, root)), false, gone)
  const sources = [...readdirSync(new URL('src/', root), { recursive: true }).filter((name) => /\.tsx?$/.test(name)).map((name) => `src/${name.replaceAll('\\', '/')}`), ...readdirSync(new URL('electron/', root)).filter((name) => name.endsWith('.cjs')).map((name) => `electron/${name}`)]
  for (const path of sources) assert.doesNotMatch(read(path), /servlet\/odata|windchill:(test|query|sign-in|sign-out)|window\.windchill|persist:windchill|allowNTLMCredentialsForDomains/, path)
  const main = read('electron/main.cjs')
  assert.match(main, /\['Partitions', 'windchill'\], \['windchill-hosts\.json'\]/, 'the old session and host list are deleted')
})

test('CON-280: a Windchill search saved by an earlier version still opens with its results (TC-CON-189)', () => {
  const storage = { getItem: () => JSON.stringify([view, { ...view, id: 'file', entitySet: '', filters: [], exportFile: 'a.csv' }]) }
  assert.deepEqual(loadWindchillViews(storage).map((entry) => entry.id), ['dhf', 'file'])
})

test('Windchill results through Git: no credentials, newer results replace older ones', () => {
  const source = (at, n) => ({ viewId: 'dhf', name: 'Released DHF', fetchedAt: at, query: 'q', columns: ['Number'], rows: Array.from({ length: n }, (_, i) => ({ Number: `DHF-${i}` })) })
  const file = parseWindchillSnapshot(JSON.stringify(windchillSnapshotFile(view, { ...source('2026-10-20T10:00:00Z', 3), fromGit: true })))
  assert.equal('fromGit' in file.source, false)
  assert.deepEqual(applyWindchillSnapshots([source('2026-10-19T10:00:00Z', 1)], [file]).sources.map((entry) => [entry.rows.length, entry.fromGit]), [[3, true]])
  assert.deepEqual(applyWindchillSnapshots([source('2026-10-21T10:00:00Z', 1)], [file]).applied, [])
  assert.throws(() => parseWindchillSnapshot('{"schema":1,"kind":"azure-view-snapshot"}'), /not a Windchill view snapshot/)
})

test('a Windchill snapshot from Git drops rows that are not plain objects instead of crashing the view (CON-70, PT-07)', () => {
  const source = { viewId: 'dhf', name: 'Released DHF', fetchedAt: '2026-10-20T10:00:00Z', query: 'q', columns: ['Number'], rows: [{ Number: 'DHF-1' }, null, 5, 'text', ['a'], { Number: 'DHF-2' }] }
  const file = parseWindchillSnapshot(JSON.stringify(windchillSnapshotFile(view, source)))
  assert.deepEqual(file.source.rows.map((row) => windchillCell(row, 'Number')), ['DHF-1', 'DHF-2'])
})

test('a next-page link in an older Windchill file from Git is dropped (TC-CON-189, PT-17)', () => {
  const source = { viewId: 'dhf', name: 'Released DHF', fetchedAt: '2026-12-11T10:00:00Z', query: 'q', columns: ['Number'], rows: [] }
  for (const next of ['https://plm.example.com/x', 'javascript:alert(1)', 42]) assert.equal('next' in parseWindchillSnapshot(JSON.stringify({ ...windchillSnapshotFile(view, source), source: { ...source, next } })).source, false, String(next))
})
