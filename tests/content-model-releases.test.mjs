import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { betterModelDepth, cachedModelReleases, dateColumn, locationFolders, modelFolderMatch, modelReleaseNumber, modelReleases, parseExportDate, windchillReleases, windchillSupported } from '../src/windchillReleases.ts'
import { depthLabel, modelFilterSummary, modelFolderFilter, modelReleaseDepth, normalizeModelReleaseSettings, releaseFolderPosition, normalizeReleaseSourceSettings, plainReleaseTitle, releaseFeatureTitle, withModelReleaseSettings } from '../src/releaseSource.ts'
import { labelForView, labelOf, modelReleaseFilter, modelStream, setModelReleaseFilter, setWindchillLocationChoice, setWindchillSetupViews, sitExportRead, sitExportSource, streamLabel, streamNamed, streamNamedBy, windchillOptionsForView } from '../src/streams.ts'
import { completedCount, defaultStreamReleases, modelMonth, modelPartOf } from '../src/releaseOverview.ts'
import { boardMatchText, contentTitlePrefix, dpBoardCandidates, releaseBoardMatch } from '../src/dpBoardMatch.ts'
import { customStreamProblem, parseCustomStreams, ruleOptions } from '../src/customStreams.ts'
import { defaultPackSetup } from '../src/monthlyPackBasics.ts'
import { setConnectionPresets } from '../src/connectionPresets.ts'
import { connectionPresetsFixture } from './fixtures/connectionPresets.mjs'

// The team's presets come from Git storage (connection-presets.json); the tests use synthetic ones (STR-08 reads them).
setConnectionPresets(connectionPresetsFixture)

// CMR-01…CMR-12: Content / Model Releases — the Content stream with the model releases of the S&S IT Windchill export
// (group folders at a level set by the Tool Owner). Synthetic data: placeholder folder and model names only.

const columns = ['Name', 'Location', 'Last Modified']
const row = (Name, Location, date) => ({ Name, Location, 'Last Modified': date })
const filter = { level: 2, folders: ['GRP-A', 'GRP-B'] }

test('CMR-04: a row counts when the folder at the set level equals a folder name — whole name, letter case ignored (TC-CMR-04)', () => {
  assert.deepEqual(modelFolderMatch('/Models/GRP-A/Model X/v2.0/DHF', filter), { group: 'GRP-A', model: 'Model X', number: '2.0' })
  assert.deepEqual(modelFolderMatch('Models/grp-a/Model X', filter), { group: 'GRP-A', model: 'Model X' }, 'letter case ignored; a leading "/" does not count')
  assert.deepEqual(modelFolderMatch('/Models/ GRP-B /Model Y', filter), { group: 'GRP-B', model: 'Model Y' }, 'outer spaces of a folder removed')
  assert.deepEqual(modelFolderMatch('/Models/GRP-A', filter), { group: 'GRP-A' }, 'directly in the group folder: counted, no model folder')
  for (const location of ['/Models/GRP-A 2/Model X', '/Models/GRP/Model X', '/GRP-A/Models/Model X', '/Models', '', '/Models/GRP-*/Model X']) assert.equal(modelFolderMatch(location, filter), undefined, `${location || '(empty)'}: no partial match, no wildcard, another level, too few folders`)
  assert.deepEqual(modelFolderMatch('/GRP-A/Model X/1.0', { level: 1, folders: ['grp-a'] }), { group: 'grp-a', model: 'Model X', number: '1.0' }, 'level 1')
  assert.deepEqual(modelFolderMatch('/a/b/c/d/e/GRP-A/Model Z', { level: 6, folders: ['GRP-A'] }), { group: 'GRP-A', model: 'Model Z' }, 'level 6')
  assert.equal(modelFolderMatch('/Models/GRP-A/Model X', undefined), undefined, 'no filter: nothing counts')
  assert.equal(modelFolderMatch('/Models/GRP-A/Model X', { level: 2, folders: [] }), undefined, 'no folder name: nothing counts')
})

test('CMR-05: the release number — a leading v / ver / version / R / Rel / Release and spaces dropped; trailing zeros count (TC-CMR-05)', () => {
  assert.equal(modelReleaseNumber('v2.0'), '2.0')
  assert.equal(modelReleaseNumber('2.0'), '2.0')
  for (const folder of ['V 2.0', 'ver2.0', 'Version 2.0', 'R2.0', 'Rel 2.0', 'Release 2.0', 'release_2.0']) assert.equal(modelReleaseNumber(folder), '2.0', folder)
  assert.notEqual(modelReleaseNumber('2.0'), modelReleaseNumber('2.0.0'), 'trailing zeros count')
  assert.equal(modelReleaseNumber('Draft'), 'Draft', 'a sub folder without a digit is the number as written')
  assert.equal(modelReleaseNumber('Revision'), 'Revision', 'no digit after the prefix: kept as written')
})

test('CMR-05, CMR-06: releases by group, model folder and number, each counted once with its newest document’s date; "not a release" listed (TC-CMR-05)', () => {
  const rows = [
    row('Plan', '/Models/GRP-A/Model X/1.0', '2026-10-02'),
    row('Report', '/Models/GRP-A/Model X/v2.0', '2026-10-05'),
    row('Notes', '/Models/GRP-A/model x/2.0/Deeper/Still', '2026-11-03'),
    row('Overview', '/Models/GRP-A/Model X', '2026-09-01'),
    row('Index', '/Models/GRP-B/Model Y', '2026-10-10'),
    row('Loose', '/Models/GRP-A', '2026-10-11'),
    row('Elsewhere', '/Products/Service Tool/Release 3.1', '2026-10-12'),
    row('No location', '', '2026-10-12'),
  ]
  const result = modelReleases(rows, columns, filter)
  const shown = result.releases.map((entry) => `${entry.group}|${entry.name}|${entry.release}|${entry.documents.length}|${entry.latest}`)
  assert.deepEqual(shown, ['GRP-A|Model X|2.0|2|2026-11-03', 'GRP-B|Model Y||1|2026-10-10', 'GRP-A|Model X|1.0|1|2026-10-02', 'GRP-A|Model X||1|2026-09-01'], '"1.0" and "v2.0" two releases; "v2.0" and "2.0" one; deeper folders belong to the sub folder; the model folder alone a release without a number; newest first')
  assert.deepEqual(result.releases[0].months.sort(), ['2026-10', '2026-11'], 'in every month one of its documents is dated in (CON-73)')
  assert.equal(result.documents.length, 6, 'every counted row, "not a release" included')
  assert.deepEqual(result.documents.filter((document) => !document.model).map((document) => document.row.Name), ['Loose'], 'directly in a group folder: not a release')
  assert.equal(result.releases.some((entry) => entry.documents.some((document) => document.name === 'Loose')), false, 'and not counted as a release')
  assert.deepEqual(modelReleases(rows, columns, undefined).releases, [], 'no filter: no Windchill part')
  assert.deepEqual(modelReleases(rows, ['Name', 'Last Modified'], filter).releases, [], 'no Location column: no Windchill part')
  assert.equal(cachedModelReleases(rows, columns, filter), cachedModelReleases(rows, columns, { ...filter }), 'read once per data set and filter (KB-27)')
})

test('CMR-03: the folder filter is read strictly — level 1–6, names text, trimmed, at most 200 characters, at most 20, repeats kept once (TC-CMR-03)', () => {
  assert.equal(normalizeModelReleaseSettings(undefined), undefined)
  assert.equal(normalizeModelReleaseSettings([]), undefined)
  assert.equal(normalizeModelReleaseSettings({ level: 9, folders: [] }), undefined, 'nothing valid: nothing kept')
  assert.deepEqual(normalizeModelReleaseSettings({ level: 3, folders: [' GRP-A ', 'grp-a', 'GRP-B', '', 7, null, 'x'.repeat(201), 'GRP\u0000-C'], extra: true }), { level: 3, folders: ['GRP-A', 'GRP-B', 'GRP-C'] })
  assert.deepEqual(normalizeModelReleaseSettings({ level: 0, folders: ['GRP-A'] }), { folders: ['GRP-A'] }, 'a level outside 1–6 dropped')
  assert.deepEqual(normalizeModelReleaseSettings({ level: 2.5, folders: ['GRP-A'] }), { folders: ['GRP-A'] }, 'a level that is not whole dropped')
  assert.equal(normalizeModelReleaseSettings({ folders: ['x'.repeat(200)] }).folders[0].length, 200, '200 characters kept')
  assert.equal(normalizeModelReleaseSettings({ folders: Array.from({ length: 25 }, (_, index) => `G${index}`) }).folders.length, 20, 'at most 20')
  assert.deepEqual(modelFolderFilter({ modelReleases: { folders: ['GRP-A'] } }), { level: 2, folders: ['GRP-A'] }, 'the 2nd folder by default')
  assert.equal(modelFolderFilter({ modelReleases: { level: 4 } }), undefined, 'without a name: Azure DevOps only')
  assert.deepEqual(normalizeReleaseSourceSettings({ modelReleases: { level: 4, folders: ['GRP-A'] }, matchThreshold: 90 }).modelReleases, { level: 4, folders: ['GRP-A'] }, 'part of the shared release-source settings (GIT-14)')
  assert.match(modelFilterSummary({ modelReleases: { level: 3, folders: ['GRP-A', 'GRP-B'] } }), /Service Platform export · 3rd folder of the Location: GRP-A, GRP-B/)
  assert.match(modelFilterSummary({}), /^Not set: Content \/ Model Releases reads Azure DevOps only/)
})

test('CMR-03: a change of the folder filter is saved with the release-source settings and audited (TC-CMR-03)', () => {
  const state = { releaseSourceSettings: { matchThreshold: 90 }, audits: [] }
  withModelReleaseSettings(state, { level: 3, folders: ['GRP-A', 'grp-a'] }, 'Content / Model Releases: GRP-A')
  assert.deepEqual(state.releaseSourceSettings, { matchThreshold: 90, modelReleases: { level: 3, folders: ['GRP-A'] } })
  assert.deepEqual([state.audits[0].entity, state.audits[0].entityId, state.audits[0].action, state.audits[0].detail], ['ReleaseSourceSettings', 'model-releases', 'Update', 'Content / Model Releases: GRP-A'])
  withModelReleaseSettings(state, {}, 'cleared')
  assert.deepEqual(state.releaseSourceSettings, { matchThreshold: 90 }, 'cleared: the setting is removed, the rest kept')
  assert.equal(state.audits.length, 2)
})

test('CMR-01, CMR-02: the stream is shown as “Content / Model Releases”; “Content” stays its key and finds its connections (TC-CMR-01, TC-CMR-02)', () => {
  assert.deepEqual([modelStream().name, labelOf(modelStream())], ['Content', 'Content / Model Releases'])
  assert.equal(streamLabel('Content'), 'Content / Model Releases')
  assert.equal(streamLabel('Tool Validations'), 'Tool Validations', 'a stream without a label by its name')
  assert.equal(streamLabel('Unknown'), 'Unknown')
  for (const name of ['Content', 'content', 'Content [Completed Releases]', 'Content / Model Releases', 'Content / Model Releases [x]']) assert.equal(streamNamedBy([name], 'azure')?.name, 'Content', name)
  assert.equal(streamNamed('Content / Model Releases')?.name, 'Content', 'found by its shown name')
  assert.equal(labelForView('Content'), 'Content / Model Releases')
  assert.equal(labelForView('Content [Completed Releases]'), 'Content / Model Releases [Completed Releases]')
  assert.equal(labelForView('Content / Model Releases [x]'), 'Content / Model Releases [x]', 'already the shown name')
  assert.equal(labelForView('S&S IT export'), 'S&S IT export', 'S&S IT is a Windchill stream: an Azure DevOps view of that name is not its')
})

test('CMR-11: rows counted for Content / Model Releases leave S&S IT’s releases and counts; other exports keep them (TC-CMR-11)', () => {
  const rows = [
    row('Report', '/Products/Service Tool/Release 3.1', '2026-10-02'),
    row('Plan', '/Products/GRP-A/Release 4.0', '2026-10-03'),
    row('Loose', '/Products/GRP-A', '2026-10-04'),
  ]
  const before = windchillReleases(rows, columns, {})
  const after = windchillReleases(rows, columns, { excludeModels: { level: 2, folders: ['grp-a'] } })
  assert.equal(before.excluded, 0)
  assert.deepEqual([after.releases.map((entry) => `${entry.name} ${entry.release}`), after.excluded], [['Service Tool Release 3.1'], 2], 'the "not a release" row is counted for the stream, so it leaves S&S IT too')
  try {
    setModelReleaseFilter({ level: 2, folders: ['GRP-A'] })
    assert.deepEqual(modelReleaseFilter(), { level: 2, folders: ['GRP-A'] })
    assert.deepEqual(windchillOptionsForView({ name: 'S&S IT' }), { excludeModels: { level: 2, folders: ['GRP-A'] } }, 'the S&S IT export')
    assert.deepEqual(windchillOptionsForView({ name: 'ECP - Type 1', logic: 'ecp' }), { project: true, projectLevel: 2 }, 'never an ECP export')
    assert.deepEqual(windchillSupported(rows, columns, '2026-10', windchillOptionsForView({ name: 'S&S IT' })), ['Service Tool Release 3.1'], 'Pulse Check’s S&S IT line')
  } finally { setModelReleaseFilter(undefined) }
  assert.deepEqual(windchillOptionsForView({ name: 'S&S IT' }), {}, 'no filter: S&S IT as before')
})

test('CMR-04: the S&S IT export among the Windchill data — the export S&S IT reads (imported first), never another (TC-CMR-04)', () => {
  const sources = [{ viewId: 'e', name: 'ECP - Type 1', query: 'file:e.csv' }, { viewId: 'f', name: 'S&S IT', query: 'https://server/query' }, { viewId: 's', name: 'S&S IT', query: 'file:sns.csv' }]
  assert.equal(sitExportSource(sources)?.viewId, 's', 'the imported file first')
  assert.equal(sitExportSource(sources.slice(0, 2))?.viewId, 'f', 'else the one fetched from Windchill')
  assert.equal(sitExportSource(sources.slice(0, 1)), undefined, 'no S&S IT export: an ECP export is never read')
  assert.equal(sitExportSource(undefined), undefined)
})

// The Content connection (a title-rule stream) with one document approved in October, and the S&S IT export.
const doc = (id, title, approvalDate) => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath: 'DHP\\Content', iterationPath: 'DHP', tags: '', url: `https://x/${id}`, organization: 'o', project: 'p', syncedAt: '', approvalDate })
const profiles = [{ id: 'ct', reason: 'Content', role: 'reference' }]
const azure = { connectionId: 'ct', name: 'ct', role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-11-20T00:00:00Z', items: [doc(1, 'Label Set ABC v4', '2026-10-08T10:00:00Z')] }
const sns = (rows) => ({ viewId: 'w1', name: 'S&S IT', fetchedAt: '2026-11-20T00:00:00Z', query: 'file:sns.csv', columns, rows })
const snsRows = [
  row('Plan', '/Models/GRP-A/Model X/1.0', '2026-10-02'),
  row('Report', '/Models/GRP-A/Model X/v1.0', '2026-10-05'),
  row('Index', '/Models/GRP-B/Model Y', '2026-10-10'),
  row('Old', '/Models/GRP-B/Model Z', '2026-08-10'),
  row('Loose', '/Models/GRP-A', '2026-10-11'),
]
const contentOf = (state, month = '2026-10') => defaultStreamReleases(state, profiles, month).find((stream) => stream.name === 'Content')

test('CMR-07: one count — the month’s Azure DevOps and Windchill releases of the stream together, each once (TC-CMR-07)', () => {
  const settings = { modelReleases: { folders: ['GRP-A', 'GRP-B'] } }
  const content = contentOf({ azureSources: [azure], releaseSourceSettings: settings, windchillSources: [sns(snsRows)] })
  assert.equal(completedCount(content), 3, '1 from Azure DevOps, 2 from Windchill (Model X 1.0 counted once, Model Y; Model Z is August)')
  assert.deepEqual(content.models && [content.models.azure, content.models.windchill, content.models.documents, content.models.exportName], [1, 2, 3, 'S&S IT'])
  assert.deepEqual(content.releases.map((entry) => [entry.name, entry.release].filter(Boolean).join(' ')), ['Label Set ABC v4', 'Model Y', 'Model X 1.0'], 'Azure DevOps first, then Windchill newest first')
  assert.equal(content.titles.filter((title) => !title.url).length, 3, 'the Windchill documents in the quadrant, without a link')
  assert.equal(completedCount(contentOf({ azureSources: [azure], releaseSourceSettings: settings, windchillSources: [sns(snsRows)] }, '2026-08')), 1, 'August: Model Z')
  // Without a folder name, or without the export: Azure DevOps only (CMR-09: counts cover the part that is there).
  assert.equal(completedCount(contentOf({ azureSources: [azure], releaseSourceSettings: {}, windchillSources: [sns(snsRows)] })), 1)
  const missing = contentOf({ azureSources: [azure], releaseSourceSettings: settings, windchillSources: [] })
  assert.deepEqual([completedCount(missing), missing.models?.windchill], [1, 0], 'no export imported: the Azure DevOps part')
  // No Azure DevOps connection: the Windchill part still counts.
  const unconnected = defaultStreamReleases({ azureSources: [], releaseSourceSettings: settings, windchillSources: [sns(snsRows)] }, [], '2026-10').find((stream) => stream.name === 'Content')
  assert.equal(completedCount(unconnected), 2)
})

test('CMR-08: new Features carry no stream prefix; a Feature titled “Content | …” or “Content / Model Releases | …” still matches at 100 % (TC-CMR-08)', () => {
  assert.equal(plainReleaseTitle({ name: 'Model X', release: '2.0' }), 'Model X 2.0')
  assert.equal(plainReleaseTitle({ name: 'Label Set ABC v4', release: '' }), 'Label Set ABC v4')
  for (const title of ['Content | Model X | 2.0', 'content|Model X', 'Content / Model Releases | Model X', ' CONTENT  /  model releases  |Model X']) assert.match(title, contentTitlePrefix, title)
  assert.doesNotMatch('Contents | Model X', contentTitlePrefix)
  assert.doesNotMatch('Model X | Content |', contentTitlePrefix)
  const board = (id, title) => ({ key: `b/${id}`, id, title, workItemType: 'Feature', state: 'Active', url: `https://x/${id}` })
  const release = { name: 'Model X', release: '2.0' }
  for (const title of [releaseFeatureTitle('Content', 'Model X', '2.0'), 'Content / Model Releases | Model X | 2.0', plainReleaseTitle(release)]) {
    const match = releaseBoardMatch(release, 'Content', plainReleaseTitle(release), dpBoardCandidates([board(70, title)]), 80, undefined, true)
    assert.deepEqual([match.feature?.item.id, match.feature?.score], [70, 100], title)
  }
  const none = releaseBoardMatch(release, 'Content', plainReleaseTitle(release), dpBoardCandidates([board(71, 'Content | Model Q | 9.9')]), 80, undefined, true)
  assert.match(boardMatchText(none), /^No match/, 'another release does not match')
})

test('CMR-10: the rule “Like Content / Model Releases” keeps its key; the stream’s names are refused for a custom stream, also from Git (TC-CMR-10)', () => {
  const rule = ruleOptions.find((option) => option.key === 'title')
  assert.equal(rule.label, 'Like Content / Model Releases — each document is a release by its title')
  for (const name of ['Content', 'content', 'Content / Model Releases']) assert.match(customStreamProblem({ name, rule: 'title' }), /is the name of the built-in stream or page “Content \/ Model Releases”/, name)
  assert.match(customStreamProblem({ name: 'Content Completed', rule: 'title' }), /from the built-in stream Content \/ Model Releases/)
  const file = JSON.stringify({ schema: 1, kind: 'custom-streams', streams: [{ name: 'Content / Model Releases', rule: 'title', fuzzy: false }, { name: 'Labels', rule: 'title', fuzzy: false }] })
  assert.deepEqual(parseCustomStreams(file).streams.map((stream) => stream.name), ['Labels'], 'refused when read from Git')
})

test('CMR-12: the Monthly pack’s default line is labelled “Content / Model Releases” and fed by the key “Content” (TC-CMR-12)', () => {
  const line = defaultPackSetup.lines.find((entry) => entry.id === 'content')
  assert.deepEqual([line.label, line.streams], ['Content / Model Releases', ['Content']])
})

test('CMR-13: a model release is in every month one of its documents’ date is in — the same column and months as S&S IT; documents without a readable date counted and shown (TC-CMR-13)', () => {
  // A Windchill export with another date column after "Last Modified" and Last Modified written with a time zone.
  const wide = ['Number', 'Name', 'Location', 'Last Modified', 'Created Date']
  const at = (Number, Name, Location, modified, created = '2025-01-01') => ({ Number, Name, Location, 'Last Modified': modified, 'Created Date': created })
  const rows = [
    at('M-1', 'Plan', '/Models/GRP-A/Model X/1.0', '2026-10-02 09:15:23 CEST'),
    at('M-2', 'Report', '/Models/GRP-A/Model X/1.0', '10/5/26 9:15 AM'),
    at('M-3', 'Notes', '/Models/GRP-A/Model X/1.0', '2026-11-03T08:00:00.000Z'),
    at('M-4', 'Index', '/Models/GRP-B/Model Y', 'Thu Oct 01 23:30:00 UTC 2026'),
    at('M-5', 'Draft', '/Models/GRP-B/Model W', 'last week'),
    at('M-6', 'Empty', '/Models/GRP-B/Model W', ''),
    at('S-1', 'Service Tool Report', '/Products/Service Tool/Release 3.1', '2026/10/03 10:00'),
  ]
  const model = modelReleases(rows, wide, filter)
  assert.equal(model.dateColumn, 'Last Modified')
  const months = Object.fromEntries(model.releases.map((entry) => [`${entry.name} ${entry.release}`.trim(), entry.months.sort()]))
  assert.deepEqual(months, { 'Model X 1.0': ['2026-10', '2026-11'], 'Model Y': ['2026-10'], 'Model W': [] }, 'every month a document’s Last Modified is in, as written (CEST, Z and UTC not shifted)')
  assert.deepEqual([model.undated, model.undatedExample], [2, 'last week'], 'two documents without a readable date; the first value as written')
  // S&S IT reads the same export (without the filter: before CMR-11 leaves the rows out) with the same column and months.
  const sit = windchillReleases(rows, wide, {})
  assert.equal(sit.dateColumn, model.dateColumn, 'one date column per export')
  const sitX = sit.releases.find((entry) => entry.locations.includes('/Models/GRP-A/Model X/1.0'))
  assert.deepEqual(sitX?.months.sort(), months['Model X 1.0'], 'the same months as S&S IT for the same documents')
  // The count of the month: the Windchill releases of the month (releasesInMonth over months, as S&S IT).
  const settings = { modelReleases: { folders: ['GRP-A', 'GRP-B'] } }
  const source = { viewId: 'w1', name: 'S&S IT', fetchedAt: '2026-11-20T00:00:00Z', query: 'file:sns.csv', columns: wide, rows }
  const content = (month) => defaultStreamReleases({ azureSources: [], releaseSourceSettings: settings, windchillSources: [source] }, [], month).find((stream) => stream.name === 'Content')
  assert.deepEqual(content('2026-10').releases.map((entry) => `${entry.name} ${entry.release}`.trim()).sort(), ['Model X 1.0', 'Model Y'], 'October: Model X 1.0 and Model Y')
  assert.deepEqual([content('2026-10').models?.windchill, content('2026-10').models?.documents], [2, 3], 'their documents of the month: Plan, Report, Index')
  assert.deepEqual(content('2026-11').releases.map((entry) => `${entry.name} ${entry.release}`.trim()), ['Model X 1.0'], 'November: Model X 1.0 again (Notes)')
  assert.deepEqual(modelReleases(rows, ['Number', 'Name', 'Location'], filter).undated, 6, 'no date column: every document of a release is undated')
})

// CMR-14…CMR-18: Model releases from Windchill showed 0 in every month. Synthetic data: placeholder folders and names.

test('CMR-14: modelReleases says where the documents drop out — read, with a Location, at the level, in a group, in a model folder, dated, in the month; the folders at the level, the months with releases and the date column (TC-CMR-14)', () => {
  const rows = [
    row('Plan', '/Models/GRP-A/Model X/1.0', '2026-10-02'),
    row('Report', '/Models/GRP-A/Model X/1.0', '2026-11-05'),
    row('Index', '/Models/GRP-B/Model Y', 'last week'),
    row('Loose', '/Models/GRP-A', '2026-10-11'),
    row('Other', '/Models/Service/Tool', '2026-10-12'),
    row('Other 2', '/Models/Service', '2026-10-12'),
    row('Short', '/Models', '2026-10-12'),
    row('No location', '', '2026-10-12'),
  ]
  const result = modelReleases(rows, columns, filter)
  assert.deepEqual(result.funnel, { documents: 8, withLocation: 7, atLevel: 6, inGroup: 4, inModel: 3, dated: 2, byMonth: { '2026-10': 1, '2026-11': 1 } })
  assert.deepEqual(result.levelFolders, [{ name: 'GRP-A', documents: 3 }, { name: 'Service', documents: 2 }, { name: 'GRP-B', documents: 1 }], 'most documents first')
  assert.deepEqual(result.releaseMonths, [{ month: '2026-11', releases: 1 }, { month: '2026-10', releases: 1 }], 'the months with a release, newest first')
  assert.equal(result.dateColumn, 'Last Modified')
  // At most five folder names at the level.
  const many = Array.from({ length: 7 }, (_, index) => row(`D${index}`, `/Models/F${index}/Model`, '2026-10-01'))
  assert.equal(modelReleases(many, columns, filter).levelFolders.length, 5)
  // A wrong level: nothing in a group folder, the folders at that level show what is there.
  const wrong = modelReleases(rows, columns, { level: 3, folders: ['GRP-A'] })
  assert.deepEqual([wrong.funnel.atLevel, wrong.funnel.inGroup, wrong.levelFolders.map((entry) => entry.name)], [4, 0, ['Model X', 'Model Y', 'Tool']])
  // The level one too deep (the names are model folders): every listed document is directly in its "group" folder.
  const deep = modelReleases([row('A', '/Models/GRP-A/Model X', '2026-10-01'), row('B', '/Models/GRP-A/Model X', '2026-10-02')], columns, { level: 3, folders: ['Model X'] })
  assert.deepEqual([deep.funnel.inGroup, deep.funnel.inModel, deep.releases.length], [2, 0, 0])
  // No Location column: documents read, none with a Location.
  assert.deepEqual(modelReleases(rows, ['Name', 'Last Modified'], filter).funnel, { documents: 8, withLocation: 0, atLevel: 0, inGroup: 0, inModel: 0, dated: 0, byMonth: {} })
})

test('CMR-15: the Location is split on "/" and "\\"; inner spaces, non-breaking ones too, are collapsed before the names are compared (TC-CMR-15)', () => {
  assert.deepEqual(locationFolders('\\Models\\GRP-A\\Model X\\1.0'), ['Models', 'GRP-A', 'Model X', '1.0'])
  assert.deepEqual(modelFolderMatch('\\Models\\GRP-A\\Model X\\v1.0', filter), { group: 'GRP-A', model: 'Model X', number: '1.0' }, 'backslashes')
  assert.deepEqual(modelFolderMatch('/Models\\GRP-A//Model X', filter), { group: 'GRP-A', model: 'Model X' }, 'mixed and doubled separators')
  const spaced = { level: 2, folders: ['Group  One'] }
  assert.deepEqual(modelFolderMatch('/Models/Group\u00a0One/Model\u00a0\u00a0X/1.0', spaced), { group: 'Group One', model: 'Model X', number: '1.0' }, 'non-breaking and double spaces')
  assert.deepEqual(modelFolderMatch('/Models/ group   one /Model X', spaced)?.group, 'Group One', 'letter case ignored as before')
  assert.equal(modelFolderMatch('/Models/GroupOne/Model X', spaced), undefined, 'spaces are collapsed, not removed')
  assert.equal(modelFolderMatch('/Models/GRP-A 2/Model X', filter), undefined, 'still no partial name')
  // One release for the same model folder written with a non-breaking space.
  const result = modelReleases([row('A', '/Models/GRP-A/Model X/1.0', '2026-10-01'), row('B', '\\Models\\GRP-A\\Model\u00a0X\\1.0', '2026-10-02')], columns, filter)
  assert.deepEqual(result.releases.map((entry) => [entry.name, entry.release, entry.documents.length]), [['Model X', '1.0', 2]])
})

test('CMR-16: export dates with a zone in parentheses, an IANA name, "+0000 UTC", "Coordinated Universal Time", "… at 9:15 AM" and day-month-year with dashes are read as written; values read before read the same (TC-CMR-16)', () => {
  const iso = (text) => { const at = parseExportDate(text); return at === undefined ? undefined : new Date(at).toISOString() }
  for (const [text, want] of [
    ['2026-10-27 09:15 (UTC)', '2026-10-27T09:15:00.000Z'], ['27-Oct-2026 09:15 (UTC)', '2026-10-27T09:15:00.000Z'], ['2026-10-27T09:15:00Z (UTC)', '2026-10-27T09:15:00.000Z'],
    ['2026-10-27 09:15:00 Etc/UTC', '2026-10-27T09:15:00.000Z'], ['2026-10-27 23:30 Europe/Berlin', '2026-10-27T23:30:00.000Z'], ['2026-10-27 09:15 UTC (Etc/UTC)', '2026-10-27T09:15:00.000Z'],
    ['Tue Oct 27 09:15:00 Etc/UTC 2026', '2026-10-27T09:15:00.000Z'], ['2026-10-27 09:15:00 +0000 UTC', '2026-10-27T09:15:00.000Z'],
    ['2026-10-27 09:15 Coordinated Universal Time', '2026-10-27T09:15:00.000Z'], ['Oct 27, 2026 9:15 AM (Coordinated Universal Time)', '2026-10-27T09:15:00.000Z'],
    ['October 27, 2026 at 9:15 AM', '2026-10-27T09:15:00.000Z'], ['27 Oct 2026 at 21:15', '2026-10-27T21:15:00.000Z'], ['10/27/2026 at 9:15 PM UTC', '2026-10-27T21:15:00.000Z'],
    ['27-10-2026', '2026-10-27T00:00:00.000Z'], ['27-10-2026 09:15', '2026-10-27T09:15:00.000Z'], ['01-10-2026 23:30 (UTC)', '2026-10-01T23:30:00.000Z'],
  ]) assert.equal(iso(text), want, text)
  // Every value read before reads the same.
  for (const [text, want] of [['2026-10-01', '2026-10-01T00:00:00.000Z'], ['27.10.2026', '2026-10-27T00:00:00.000Z'], ['10/1/26 9:15 AM', '2026-10-01T09:15:00.000Z'], ['2026-10-02 09:15:23 CEST', '2026-10-02T09:15:23.000Z'], ['Thu Oct 01 23:30:00 UTC 2026', '2026-10-01T23:30:00.000Z'], ['2026-10-01T23:15:23+01:00', '2026-10-01T23:15:23.000Z'], ['27-Oct-2026', '2026-10-27T00:00:00.000Z']]) assert.equal(iso(text), want, text)
  for (const text of ['Etc/UTC', 'Europe/Berlin', '(UTC)', 'Coordinated Universal Time', '10-27-2026', '27-10-26', '31-02-2026', '2026-10-27 at', 'at 9:15 AM', '1.6.10', 'Release 3.1']) assert.equal(iso(text), undefined, `${text}: not a date`)
})

test('CMR-17: the date column — "Last Modified" first, else a modified or date column that is not a person or flag column, else as before; shared by S&S IT (TC-CMR-17)', () => {
  assert.equal(dateColumn(['Name', 'Modified By', 'Last Modified']), 'Last Modified', '"Modified By" before "Last Modified"')
  assert.equal(dateColumn(['Name', 'Created Date', 'last modified']), 'last modified', 'Last Modified wins over an earlier date column, letter case ignored')
  assert.equal(dateColumn(['Name', 'Modified By', 'Creator', 'Modifier', 'Last User', 'Created Date']), 'Created Date', 'person columns skipped')
  assert.equal(dateColumn(['Name', 'Last Modified By', 'Modified']), 'Modified')
  assert.equal(dateColumn(['Released', 'Created Date']), 'Released', 'otherwise the first as before')
  assert.equal(dateColumn(['Name', 'Modified By']), 'Modified By', 'only a person column: as before')
  assert.equal(dateColumn(['Name', 'Location']), undefined)
  // The model part and S&S IT read the same column.
  const wide = ['Number', 'Name', 'Location', 'Modified By', 'Last Modified']
  const rows = [{ Number: 'M-1', Name: 'Plan', Location: '/Models/GRP-A/Model X/1.0', 'Modified By': 'User A', 'Last Modified': '2026-10-02 09:15 (UTC)' }]
  const model = modelReleases(rows, wide, filter)
  assert.deepEqual([model.dateColumn, model.releases[0].months], ['Last Modified', ['2026-10']], 'counted in October, not 0 in every month')
  assert.equal(windchillReleases(rows, wide, {}).dateColumn, 'Last Modified')
})

test('CMR-18: the model part reads the export, columns and Location column of the S&S IT page (TC-CMR-18)', () => {
  const settings = { modelReleases: { folders: ['GRP-A'] } }
  const folderRows = [{ Name: 'Plan', Path: '/Models/GRP-A/Model X/1.0', Location: 'Site 1', 'Last Modified': '2026-10-02' }]
  const imported = { viewId: 'v-sit', name: 'S&S IT', fetchedAt: '2026-11-20T00:00:00Z', query: 'file:sns.csv', columns: [], rows: folderRows }
  const other = { viewId: 'v-old', name: 'S&S IT', fetchedAt: '2026-11-20T00:00:00Z', query: 'file:old.csv', columns: ['Name', 'Location', 'Last Modified'], rows: [] }
  const views = [{ id: 'v-sit', name: 'S&S IT', exportFile: 'sns.csv', columns: ['Name', 'Path', 'Location', 'Last Modified'] }, { id: 'v-old', name: 'S&S IT old', exportFile: 'old.csv', columns: [] }]
  try {
    setWindchillSetupViews(views)
    const read = sitExportRead([other, imported])
    assert.deepEqual([read?.source.viewId, read?.columns], ['v-sit', views[0].columns], 'the export of the S&S IT menu entry, with the view’s columns when the import has none')
    assert.equal(read?.locationColumn, undefined, 'no Location column chosen')
    const state = { releaseSourceSettings: settings, windchillSources: [other, imported] }
    assert.equal(modelPartOf(state)?.result?.funnel.inGroup, 0, '"Location" found by name holds no folder')
    setWindchillLocationChoice('v-sit', 'Path')
    assert.equal(sitExportRead([other, imported])?.locationColumn, 'Path')
    const part = modelPartOf(state)
    assert.deepEqual([part?.result?.locationColumn, part?.result?.releases.map((entry) => entry.name), modelMonth(part, '2026-10').length], ['Path', ['Model X'], 1], 'the Location column chosen on the S&S IT page')
    setWindchillLocationChoice('v-sit', 'Missing')
    assert.equal(sitExportRead([other, imported])?.locationColumn, undefined, 'a column the export does not have is ignored')
  } finally { setWindchillLocationChoice('v-sit', ''); setWindchillSetupViews([]) }
  // Without the views (a plain function): by the export's name, as before.
  assert.equal(sitExportRead([other])?.source.viewId, 'v-old')
})

// CMR-19…CMR-21: the release folder N folders below the group folder (a grouping folder between them). Synthetic folder
// names only ("Line A", "Alpha 2.1").
const deepRows = [
  row('Alpha plan', '/Org/Site/Area/Models/Line A/Alpha 2.1', '2026-10-02'),
  row('Alpha report', '/Org/Site/Area/Models/Line A/Alpha 2.1/DHF', '2026-10-05'),
  row('Beta plan', '/Org/Site/Area/Models/Line A/Beta 1.0/v1.1/Reports', '2026-10-07'),
  row('Gamma plan', '/Org/Site/Area/Models/Line B/Gamma 3', '2026-11-03'),
  row('Line note', '/Org/Site/Area/Models/Line B', '2026-10-09'),
  row('Group note', '/Org/Site/Area/Models', '2026-10-10'),
  row('Other', '/Org/Site/Area/Tools/Line C/Delta 1', '2026-10-11'),
]
const level4 = { level: 4, folders: ['Models'] }

test('CMR-19: the release folder depth — a whole number 1–6, 1 by default and not stored, read strictly from Git; the folder of the Location it gives (TC-CMR-19)', () => {
  assert.deepEqual(normalizeModelReleaseSettings({ level: 4, folders: ['Models'], depth: 2 }), { level: 4, folders: ['Models'], depth: 2 })
  assert.deepEqual(normalizeModelReleaseSettings({ folders: ['Models'], depth: 1 }), { folders: ['Models'] }, 'depth 1 (the default) is not stored: setups saved before stay the same')
  for (const depth of [0, -1, 1.5, 7, '2', null, true, Number.NaN]) assert.deepEqual(normalizeModelReleaseSettings({ folders: ['Models'], depth }), { folders: ['Models'] }, `${String(depth)}: dropped, depth 1`)
  assert.equal(modelFolderFilter({ modelReleases: { depth: 2 } }), undefined, 'a depth alone is no filter: Azure DevOps only')
  assert.deepEqual(modelFolderFilter({ modelReleases: { level: 4, folders: ['Models'], depth: 2 } }), { level: 4, folders: ['Models'], depth: 2 })
  assert.deepEqual(modelFolderFilter({ modelReleases: { level: 4, folders: ['Models'], depth: 'two' } }), { level: 4, folders: ['Models'] }, 'an invalid stored value reads as depth 1')
  assert.deepEqual([modelReleaseDepth(undefined), modelReleaseDepth(3), modelReleaseDepth(9)], [1, 3, 1])
  assert.deepEqual([releaseFolderPosition(4, 2), releaseFolderPosition(4, undefined), releaseFolderPosition(2, 0)], [6, 5, 3], 'group level + depth')
  assert.equal(depthLabel(2), '2 folders below the group folder')
  assert.match(modelFilterSummary({ modelReleases: { level: 4, folders: ['Models'], depth: 2 } }), /4th folder of the Location: Models · release folder: 2 folders below the group folder \(folder 6 of the Location\)/)
  assert.match(modelFilterSummary({ modelReleases: { folders: ['GRP-A'] } }), /release folder: 1 folder below the group folder \(folder 3 of the Location\)/)
  // Saved with the shared release-source settings (Git, backups): the depth round-trips; depth 1 leaves no key.
  const state = withModelReleaseSettings({ releaseSourceSettings: { matchThreshold: 70 }, audits: [] }, { level: 4, folders: ['Models'], depth: 2 }, 'test')
  assert.deepEqual(normalizeReleaseSourceSettings(JSON.parse(JSON.stringify(state.releaseSourceSettings))), { matchThreshold: 70, modelReleases: { level: 4, folders: ['Models'], depth: 2 } })
  assert.deepEqual(withModelReleaseSettings(state, { level: 4, folders: ['Models'], depth: 1 }, 'test').releaseSourceSettings.modelReleases, { level: 4, folders: ['Models'] })
  // The setup dialog offers the depth with the folder of the Location it gives.
  const dialog = readFileSync(new URL('../src/components/ModelReleases.tsx', import.meta.url), 'utf8')
  assert.match(dialog, /aria-label="Release folder"/)
  assert.match(dialog, /Releases are read from folder \{level \+ depth\} of the Location\./)
})

test('CMR-20: with depth 2 the folder below the group folder groups the releases and the next one is the release; its sub folder the number; documents above it are not a release; depth 1 unchanged (TC-CMR-20)', () => {
  // Depth 1 (unchanged): the folder below the group folder is the release, the next one its number.
  assert.deepEqual(modelFolderMatch('/Org/Site/Area/Models/Line A/Alpha 2.1', level4), { group: 'Models', model: 'Line A', number: 'Alpha2.1' })
  assert.deepEqual(modelFolderMatch('/Org/Site/Area/Models/Line A/Alpha 2.1', { ...level4, depth: 1 }), { group: 'Models', model: 'Line A', number: 'Alpha2.1' }, 'depth 1 = no depth (the number as read before: spaces dropped)')
  // Depth 2: the grouping folder is kept, not part of the release.
  const two = { ...level4, depth: 2 }
  assert.deepEqual(modelFolderMatch('/Org/Site/Area/Models/Line A/Alpha 2.1/DHF', two), { group: 'Models', grouping: 'Line A', model: 'Alpha 2.1', number: 'DHF' })
  assert.deepEqual(modelFolderMatch('/Org/Site/Area/Models/Line A/Beta 1.0/v1.1/Reports', two), { group: 'Models', grouping: 'Line A', model: 'Beta 1.0', number: '1.1' }, 'the sub folder below the release folder is the number')
  assert.deepEqual(modelFolderMatch('/Org/Site/Area/Models/Line B', two), { group: 'Models', grouping: 'Line B' }, 'in the grouping folder: counted, not a release')
  assert.deepEqual(modelFolderMatch('/Org/Site/Area/Models', two), { group: 'Models' }, 'in the group folder: counted, not a release')
  assert.deepEqual(modelFolderMatch('/a/G/x/y/Rel', { level: 2, folders: ['G'], depth: 3 }), { group: 'G', grouping: 'x/y', model: 'Rel' }, 'depth 3: two grouping folders')
  assert.equal(modelFolderMatch('/Org/Site/Area/Tools/Line C/Delta 1', two), undefined, 'another group folder: not the stream\'s')
  const result = modelReleases(deepRows, columns, two)
  assert.deepEqual(result.releases.map((entry) => [entry.group, entry.name, entry.release, entry.documents.length].join('|')).sort(), ['Models|Alpha 2.1|DHF|1', 'Models|Alpha 2.1||1', 'Models|Beta 1.0|1.1|1', 'Models|Gamma 3||1'])
  assert.deepEqual(result.documents.filter((document) => !document.model).map((document) => document.grouping ?? ''), ['Line B', ''], 'the grouping and group folder rows: not a release')
  assert.deepEqual([result.funnel.inGroup, result.funnel.inModel], [6, 4])
  // Two grouping folders with a release of the same name: one release (folder 6 alone names it).
  const same = modelReleases([row('A', '/M/Line A/Alpha', '2026-10-01'), row('B', '/M/Line B/Alpha', '2026-10-02')], columns, { level: 1, folders: ['M'], depth: 2 })
  assert.deepEqual(same.releases.map((entry) => [entry.name, entry.documents.length]), [['Alpha', 2]])
  // Callers: S&S IT leaves out every row in the group folder, whatever the depth (CMR-11); the Release page, Pulse Check
  // and the PI meeting read modelPartOf, which carries the depth.
  assert.equal(windchillReleases(deepRows, columns, { excludeModels: two }).excluded, 6)
  const part = modelPartOf({ releaseSourceSettings: { modelReleases: { level: 4, folders: ['Models'], depth: 2 } }, windchillSources: [{ viewId: 's', name: 'S&S IT', query: 'file:sns.csv', rows: deepRows, columns, fetchedAt: '2026-10-31T00:00:00Z' }] })
  assert.deepEqual(part?.filter, two)
  assert.deepEqual(modelMonth(part, '2026-10').map(({ release }) => release.name).sort(), ['Alpha 2.1', 'Alpha 2.1', 'Beta 1.0'])
})

test('CMR-21: the zero breakdown counts the releases every other depth would give and suggests the nearest that counts in the month (TC-CMR-21)', () => {
  // Depth 3 is one too deep: documents in Models, none in a release folder; depth 2 would count 3 releases in October.
  const deep = modelReleases(deepRows, columns, { ...level4, depth: 3 })
  assert.deepEqual([deep.funnel.inGroup, deep.funnel.inModel, deep.releases.length], [6, 2, 2], 'only the rows with sub folders reach depth 3')
  const tooDeep = modelReleases(deepRows.filter((entry) => !/DHF|Reports/.test(entry.Location)), columns, { ...level4, depth: 3 })
  assert.deepEqual([tooDeep.funnel.inGroup, tooDeep.funnel.inModel], [4, 0])
  assert.deepEqual(tooDeep.depths, [{ depth: 1, releases: 3, byMonth: { '2026-10': 2, '2026-11': 1 } }, { depth: 2, releases: 2, byMonth: { '2026-10': 1, '2026-11': 1 } }])
  assert.deepEqual(betterModelDepth(tooDeep.depths, 3, '2026-10', true), { depth: 2, releases: 2, byMonth: { '2026-10': 1, '2026-11': 1 } }, 'the nearest depth with releases in the month')
  assert.equal(betterModelDepth(tooDeep.depths, 3, '2025-01', false), undefined, 'none in the month and releases at the set depth: no hint')
  assert.equal(betterModelDepth(tooDeep.depths, 3, '2025-01', true)?.depth, 2, 'no release at the set depth: the nearest depth with any release')
  assert.equal(betterModelDepth([], 1, '2026-10', true), undefined)
  // Depth 1 vs 2 on the same rows: each depth is counted on its own.
  assert.deepEqual(modelReleases(deepRows, columns, level4).depths.map((entry) => [entry.depth, entry.releases]), [[1, 4], [2, 4], [3, 2], [4, 1]])
  const breakdown = readFileSync(new URL('../src/components/ModelReleases.tsx', import.meta.url), 'utf8')
  assert.match(breakdown, /but none has a folder/)
  assert.match(breakdown, /would be counted in \$\{monthName\(month\)\}/)
  assert.match(breakdown, /Set Release folder to/)
})
