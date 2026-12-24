import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeReleaseSourceSettings, normalizeStreamSources, streamSourcesOf, withStreamSourceSettings as withSourcesSetting } from '../src/releaseSource.ts'
import { completedCount, defaultStreamReleases, releaseIdentity, supportedCount } from '../src/releaseOverview.ts'
import { monthReleaseRows } from '../src/pulseReleaseRows.ts'
import { completedOf } from '../src/cumulativeReleases.ts'
import { packStreamsOf } from '../src/packInputs.ts'
import { pulseWorkbookSheets, releaseDataHeadings } from '../src/pulseWorkbook.ts'
import { setConnectionPresets } from '../src/connectionPresets.ts'
import { connectionPresetsFixture } from './fixtures/connectionPresets.mjs'

setConnectionPresets(connectionPresetsFixture)

// STR-42…STR-45: several sources under one stream — the stream's own mapping first, then the further sources the Tool
// Owner lists (Azure DevOps connections, Windchill exports, manual uploads through Import Windchill export); the counts
// are added up and a release found in two sources of the stream counts once. Synthetic data only.

const doc = (id, title, approvalDate, areaPath = 'DHP\\Content') => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath, iterationPath: 'DHP', tags: '', url: `https://x.example.invalid/${id}`, organization: 'o', project: 'p', syncedAt: '', approvalDate })
const azureSource = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T00:00:00Z', items })
const columns = ['Name', 'Location', 'Last Modified']
const row = (Name, Location, date) => ({ Name, Location, 'Last Modified': date })
const exportOf = (viewId, name, rows, query = 'file:export.csv') => ({ viewId, name, fetchedAt: '2026-11-21T00:00:00Z', query, columns, rows })

const profiles = [{ id: 'ct', reason: 'Content', role: 'reference' }, { id: 'lab', reason: 'Labels extra', role: 'reference' }]
const content = azureSource('ct', [doc(1, 'Label Set ABC v4', '2026-10-08T10:00:00Z'), doc(2, 'Leaflet Q 2.0', '2026-10-09T10:00:00Z')])
const labels = azureSource('lab', [doc(10, 'Leaflet Q v2.0.0', '2026-10-12T10:00:00Z'), doc(11, 'Insert R 1.1', '2026-10-13T10:00:00Z')])
const models = exportOf('w9', 'Model exports', [row('Plan', '/Products/Scanner Unit/Release 3.1', '2026-10-02'), row('Notes', '/Products/Insert R/Release 1.1', '2026-10-05'), row('Old', '/Products/Older/Release 1.0', '2026-08-05')])
const contentOf = (settings, windchillSources = [models], month = '2026-10') => defaultStreamReleases({ azureSources: [content, labels], releaseSourceSettings: settings, windchillSources }, profiles, month).find((stream) => stream.name === 'Content')

test('STR-42: the further sources are read strictly from the shared settings (TC-STR-42)', () => {
  const read = normalizeStreamSources({
    Content: [{ kind: 'azure', name: ' Labels\u0007 extra ', rule: 'title' }, { kind: 'windchill', name: 'Model exports' }, { kind: 'WINDCHILL', name: 'x' }, { kind: 'azure', name: 'labels extra' }, { kind: 'upload', name: 'Hand list' }, { kind: 'azure', name: 'y'.repeat(121) }, { kind: 'azure', name: 'Rule', rule: 'cp' }, 'text'],
    __proto__: [{ kind: 'azure', name: 'z' }], constructor: [{ kind: 'azure', name: 'z' }], Empty: [], ['x'.repeat(41)]: [{ kind: 'azure', name: 'z' }],
  })
  assert.deepEqual(read, { Content: [{ kind: 'azure', name: 'Labels extra', rule: 'title' }, { kind: 'windchill', name: 'Model exports' }, { kind: 'upload', name: 'Hand list' }, { kind: 'azure', name: 'Rule' }] }, 'control characters dropped, a name twice once, an unknown kind or rule dropped (path is not stored), no prototype key, no empty stream')
  assert.equal(normalizeStreamSources({ Content: Array.from({ length: 15 }, (_, index) => ({ kind: 'azure', name: `S${index}` })) }).Content.length, 10, 'at most 10 sources a stream')
  assert.equal(normalizeStreamSources([]), undefined)
  assert.equal(normalizeReleaseSourceSettings({ streamSources: { Content: [{ kind: 'azure', name: 'A' }] } }).streamSources.Content.length, 1, 'kept with the other release source settings')
  assert.deepEqual(streamSourcesOf({ streamSources: { content: [{ kind: 'azure', name: 'A' }] } }, 'Content'), [{ kind: 'azure', name: 'A' }], 'by the stream key, letter case ignored')
  const state = { audits: [], releaseSourceSettings: { matchThreshold: 70 } }
  withSourcesSetting(state, 'Content', [{ kind: 'windchill', name: 'Model exports' }], 'test')
  assert.deepEqual(state.releaseSourceSettings, { matchThreshold: 70, streamSources: { Content: [{ kind: 'windchill', name: 'Model exports' }] } })
  assert.equal(state.audits[0].entityId, 'stream-sources:Content', 'audited')
  withSourcesSetting(state, 'Content', [], 'test')
  assert.deepEqual(state.releaseSourceSettings, { matchThreshold: 70 }, 'no source left: the entry goes')
})

test('STR-42: without further sources a stream counts exactly as before — the same object (TC-STR-42)', () => {
  const before = contentOf({})
  assert.equal(completedCount(before), 2)
  assert.equal(before.sources, undefined)
  assert.equal(contentOf({ streamSources: { DP: [{ kind: 'azure', name: 'Labels extra' }] } }).sources, undefined, 'another stream’s sources leave it alone')
})

test('STR-43, STR-44: the counts of the sources are added up; a release in two sources of the stream counts once (TC-STR-43)', () => {
  assert.equal(releaseIdentity('Leaflet Q', '2.0'), releaseIdentity('leaflet-q', 'v2.0.0'), 'name without case and punctuation, number as a version')
  assert.notEqual(releaseIdentity('Leaflet Q', '2.0'), releaseIdentity('Leaflet Q', '2.1'))
  const settings = { streamSources: { Content: [{ kind: 'azure', name: 'Labels extra', rule: 'title' }, { kind: 'windchill', name: 'Model exports' }] } }
  const stream = contentOf(settings)
  const names = stream.releases.map((entry) => [entry.name, entry.release].filter(Boolean).join(' '))
  assert.equal(completedCount(stream), 4, '2 from Content + 1 new from Labels extra (Leaflet Q v2.0.0 is Leaflet Q 2.0) + 1 new from the export (Insert R Release 1.1 already counted; Older is August)')
  assert.ok(names.includes('Scanner Unit Release 3.1') && names.includes('Insert R 1.1'), names.join(', '))
  assert.deepEqual(stream.sources.map((part) => [part.kind, part.name, part.found, part.added, part.duplicates]), [['azure', 'Labels extra', true, 1, 1], ['windchill', 'Model exports', true, 1, 1]])
  // The same counts in Pulse Check's Counted releases rows (each row names its source and source type), the cumulative chart and the Monthly pack.
  const rows = monthReleaseRows(defaultStreamReleases({ azureSources: [content, labels], releaseSourceSettings: settings, windchillSources: [models] }, profiles, '2026-10'), { views: [], sources: [] }, '2026-10', profiles).filter((entry) => entry.stream === 'Content')
  assert.equal(rows.filter((entry) => entry.kind === 'Completed').length, 4)
  assert.deepEqual(rows.map((entry) => [entry.release, entry.source, entry.sourceKind]).sort(), [['Insert R 1.1', 'Labels extra', 'Azure DevOps'], ['Label Set ABC v4', 'Content', 'Azure DevOps'], ['Leaflet Q 2.0', 'Content', 'Azure DevOps'], ['Scanner Unit Release 3.1', 'Model exports', 'Manual upload']], 'the export was imported from a file: a manual upload')
  const state = { azureSources: [content, labels], releaseSourceSettings: settings, windchillSources: [models] }
  assert.equal(completedOf(state, profiles, { views: [], sources: [] }, '2026-10').find((entry) => entry.name === 'Content').completed, 4)
  assert.equal(packStreamsOf(state, profiles, { views: [], sources: [] }, '2026-10').find((entry) => entry.name === 'Content').releases.length, 4)
})

test('STR-45: a manual upload counts only data imported from a file; a Windchill export fetched from Windchill is "Windchill" (TC-STR-44)', () => {
  const fetched = exportOf('w9', 'Model exports', models.rows, 'odata:Documents')
  const upload = { streamSources: { Content: [{ kind: 'upload', name: 'Model exports' }] } }
  assert.equal(completedCount(contentOf(upload, [fetched])), 2, 'fetched from Windchill: not a manual upload, nothing added')
  assert.deepEqual(contentOf(upload, [fetched]).sources.map((part) => part.found), [false], 'shown as not found')
  assert.equal(completedCount(contentOf(upload, [models])), 4, 'imported from a file: counted')
  const windchill = contentOf({ streamSources: { Content: [{ kind: 'windchill', name: 'Model exports' }] } }, [fetched])
  assert.equal(completedCount(windchill), 4)
  const rows = monthReleaseRows([windchill], { views: [], sources: [] }, '2026-10', profiles)
  assert.deepEqual([...new Set(rows.filter((entry) => entry.source === 'Model exports').map((entry) => entry.sourceKind))], ['Windchill'])
})

test('STR-43: a source that is gone counts nothing and says so; Supported adds up for a stream counted with Supported Releases (TC-STR-45)', () => {
  const lost = contentOf({ streamSources: { Content: [{ kind: 'azure', name: 'Deleted connection' }, { kind: 'windchill', name: 'Never imported' }] } })
  assert.equal(completedCount(lost), 2)
  assert.deepEqual(lost.sources.map((part) => [part.name, part.found, part.added]), [['Deleted connection', false, 0], ['Never imported', false, 0]])
  // IOCC counts Supported Releases: an added release counts as Completed and as Supported, once.
  const io = azureSource('io', [doc(30, 'Patient Monitor v1.4 Release Notes', '2026-10-21T10:00:00Z', 'DHP\\IOCC\\Core')])
  const ioProfiles = [{ id: 'io', reason: 'IOCC', role: 'reference' }, { id: 'lab', reason: 'Labels extra', role: 'reference' }]
  const iocc = (settings) => defaultStreamReleases({ azureSources: [io, labels], releaseSourceSettings: settings, windchillSources: [models] }, ioProfiles, '2026-10').find((stream) => stream.name === 'IOCC')
  const alone = iocc({}), both = iocc({ streamSources: { IOCC: [{ kind: 'windchill', name: 'Model exports' }] } })
  assert.equal(completedCount(both), completedCount(alone) + 2)
  assert.equal(supportedCount(both), (supportedCount(alone) ?? 0) + 2)
  assert.equal(new Set(both.supportedEntries.map((entry) => entry.key)).size, both.supportedEntries.length, 'each Supported entry once')
})

test('STR-43, STR-45: Download (Excel) — a stream’s rows of every source, each with its Source and Source type (TC-STR-43)', () => {
  const settings = { streamSources: { Content: [{ kind: 'azure', name: 'Labels extra', rule: 'title' }, { kind: 'windchill', name: 'Model exports' }] } }
  const state = { azureSources: [content, labels], releaseSourceSettings: settings, windchillSources: [models] }
  const period = (label, months) => ({ label, months, days: months.map(() => undefined), perMonth: months.map((month) => defaultStreamReleases(state, profiles, month)) })
  const sheets = pulseWorkbookSheets({ current: period('Q4 2026', ['2026-10', '2026-11', '2026-12']), previous: period('Q3 2026', ['2026-07', '2026-08', '2026-09']), windchill: { views: [], sources: [] }, profiles, items: [], counted: () => true, notCounted: [], made: new Date(2026, 11, 21) })
  const rows = sheets.find((sheet) => sheet.name === 'Releases Q4 2026').rows
  const col = (name) => releaseDataHeadings.indexOf(name)
  assert.ok(col('Source type') === col('Source') + 1, 'Source type next to Source')
  const shown = rows.slice(1).filter((row) => row[col('Stream')] === 'Content / Model Releases' && row[col('Counted as')] === 'Completed')
  assert.equal(shown.length, 4, 'the sum of the sources, each release once')
  assert.deepEqual([...new Set(shown.map((row) => `${row[col('Source')]} · ${row[col('Source type')]}`))].sort(), ['Content · Azure DevOps', 'Labels extra · Azure DevOps', 'Model exports · Manual upload'])
})

test('STR-43: an Admin’s entered counts still apply where the stream’s own mapping has no data; Clean up duplicates never offers a further source (TC-STR-45)', async () => {
  const { cleanupCandidates } = await import('../src/connectionCleanup.ts')
  // IOCC without its own connection: the counts an Admin entered for October are its counts (QV-58), further sources included.
  const settings = { countOverrides: { IOCC: { '2026-10': { completed: 7, supported: 5 } } }, streamSources: { IOCC: [{ kind: 'windchill', name: 'Model exports' }] } }
  const iocc = defaultStreamReleases({ azureSources: [], releaseSourceSettings: settings, windchillSources: [models] }, [], '2026-10').find((stream) => stream.name === 'IOCC')
  assert.equal(iocc.noData, 'not set up', 'the stream’s data state stays its own mapping’s')
  assert.deepEqual([completedCount(iocc), supportedCount(iocc)], [7, 5])
  const noEntry = defaultStreamReleases({ azureSources: [], releaseSourceSettings: { streamSources: settings.streamSources }, windchillSources: [models] }, [], '2026-10').find((stream) => stream.name === 'IOCC')
  assert.equal(completedCount(noEntry), 2, 'nothing entered: the further source counts')
  // A connection named after a stream that the stream does not read would be "Not used"; read as a further source it is kept.
  const extra = { id: 'x2', reason: 'Content extra', viewName: 'Content extra', role: 'reference', url: 'https://x.example.invalid/q2', query: 'q2' }
  const roles = [{ profile: extra, stream: { name: 'Content', rule: 'title' }, role: 'unused' }]
  assert.equal(cleanupCandidates([extra], roles, true).length, 1)
  assert.equal(cleanupCandidates([extra], roles, true, ['content EXTRA']).length, 0)
})
