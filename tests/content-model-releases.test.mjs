import test from 'node:test'
import assert from 'node:assert/strict'
import { cachedModelReleases, modelFolderMatch, modelReleaseNumber, modelReleases, windchillReleases, windchillSupported } from '../src/windchillReleases.ts'
import { modelFilterSummary, modelFolderFilter, normalizeModelReleaseSettings, normalizeReleaseSourceSettings, plainReleaseTitle, releaseFeatureTitle, withModelReleaseSettings } from '../src/releaseSource.ts'
import { labelForView, labelOf, modelReleaseFilter, modelStream, setModelReleaseFilter, sitExportSource, streamLabel, streamNamed, streamNamedBy, windchillOptionsForView } from '../src/streams.ts'
import { completedCount, defaultStreamReleases } from '../src/releaseOverview.ts'
import { boardMatchText, contentTitlePrefix, dpBoardCandidates, releaseBoardMatch } from '../src/dpBoardMatch.ts'
import { customStreamProblem, parseCustomStreams, ruleOptions } from '../src/customStreams.ts'
import { defaultPackSetup } from '../src/monthlyPackBasics.ts'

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
  assert.match(modelFilterSummary({ modelReleases: { level: 3, folders: ['GRP-A', 'GRP-B'] } }), /S&S IT export · 3rd folder of the Location: GRP-A, GRP-B/)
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
  assert.equal(streamLabel('DP'), 'DP', 'other streams by their name')
  assert.equal(streamLabel('Unknown'), 'Unknown')
  for (const name of ['Content', 'content', 'Content [Completed Releases]', 'Content / Model Releases', 'Content / Model Releases [x]']) assert.equal(streamNamedBy([name], 'azure')?.name, 'Content', name)
  assert.equal(streamNamed('Content / Model Releases')?.name, 'Content', 'found by its shown name')
  assert.equal(labelForView('Content'), 'Content / Model Releases')
  assert.equal(labelForView('Content [Completed Releases]'), 'Content / Model Releases [Completed Releases]')
  assert.equal(labelForView('Content / Model Releases [x]'), 'Content / Model Releases [x]', 'already the shown name')
  assert.equal(labelForView('DP [Completed Releases]'), 'DP [Completed Releases]')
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
