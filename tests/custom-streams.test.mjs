import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { addCustomStream, changeCustomStream, customStreamDefs, customStreamProblem, parseCustomStreams, removeCustomStream, ruleOf, ruleOptions, serializeCustomStreams } from '../src/customStreams.ts'
import { allStreams, releaseMenuEntries, defaultStreams, exportForStream, isEcpExport, profileForStream, setCustomStreams, streamNamedBy, streamOfProfile, streamsVersion, windchillOptionsForView, windchillStreamExports } from '../src/streams.ts'
import { defaultStreamReleases } from '../src/releaseOverview.ts'
import { releaseRegister } from '../src/releaseSource.ts'
import { windchillReleases } from '../src/windchillReleases.ts'
import { otherMenuViews } from '../src/backlogViews.ts'
import { setConnectionPresets } from '../src/connectionPresets.ts'
import { connectionPresetsFixture } from './fixtures/connectionPresets.mjs'

// The team's presets come from Git storage (connection-presets.json); the tests use synthetic ones.
setConnectionPresets(connectionPresetsFixture)

// STR-01…06: custom streams added by the Tool Owner in the shared setup (custom-streams.json).
const file = (streams) => JSON.stringify({ schema: 1, kind: 'custom-streams', streams })
const doc = (id, areaPath, title, approvalDate = '2026-10-05T10:00:00Z') => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath, iterationPath: 'DHP', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', approvalDate })
const source = (connectionId, items) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-10-20T00:00:00Z', items })
afterEach(() => setCustomStreams([]))

test('STR-05: the file read from Git — round trip, each stream checked on its own (unknown rule, CP, built-in names refused with why), a broken file refused whole (TC-STR-02)', () => {
  const entries = [{ name: 'Labeling', rule: 'title', fuzzy: false }, { name: 'Recalls', rule: 'iocc', fuzzy: true, aliases: ['RCL', 'rcl', 'Recalls'], epics: [12, '12', -3, 'x', 40] }, { name: 'Field Actions', rule: 'windchill-project', fuzzy: true, epics: [5] }]
  const parsed = parseCustomStreams(file(entries))
  assert.deepEqual(parsed.refused, [])
  assert.deepEqual(parsed.streams, [
    { name: 'Labeling', rule: 'title', fuzzy: false },
    { name: 'Recalls', rule: 'iocc', fuzzy: true, aliases: ['RCL'], epics: [12, 40] },
    { name: 'Field Actions', rule: 'windchill-project', fuzzy: false },
  ], 'aliases cleaned (no duplicate, not the name), Epics only positive IDs and only where the rule has them, no fuzzy match for Windchill')
  assert.deepEqual(parseCustomStreams(serializeCustomStreams(parsed.streams)).streams, parsed.streams, 'serialize → parse keeps every stream')
  assert.match(serializeCustomStreams(parsed.streams), /^\{\n  "schema": 1,\n  "kind": "custom-streams",/)

  const mixed = parseCustomStreams(file([{ name: 'Labeling', rule: 'title' }, { name: 'Tree', rule: 'cp' }, { name: 'Odd', rule: 'formula' }, { name: 'dp', rule: 'title' }, { name: 'Q R E', rule: 'windchill' }, { name: 'labeling', rule: 'tool' }, { name: 'X', rule: 'title' }, 'text', { name: 'Ok', rule: 'tool', aliases: ['Content'] }]))
  assert.deepEqual(mixed.streams.map((entry) => entry.name), ['Labeling'])
  assert.deepEqual(mixed.refused.map((entry) => entry.name), ['Tree', 'Odd', 'dp', 'Q R E', 'labeling', 'X', '(unnamed)', 'Ok'])
  const reason = (name) => mixed.refused.find((entry) => entry.name === name).reason
  assert.match(reason('Tree'), /Clinical Platform’s release-folder tree rule cannot be used by a custom stream/)
  assert.match(reason('Odd'), /unknown release rule “formula”\. The rules are dp, iocc, title, tool, windchill, windchill-project\./)
  assert.match(reason('dp'), /is the name of the built-in stream or page “Digital Platform”: choose another name/)
  assert.match(reason('Q R E'), /built-in stream or page “QRE”/, 'an earlier name of a built-in stream too')
  assert.equal(customStreamProblem({ name: 'Pedestal', rule: 'dp' }), '', 'STR-24: the retired data sets Pedestal and DHFI are no longer reserved names')
  assert.match(reason('labeling'), /clashes with the custom stream “Labeling”/)
  assert.match(reason('X'), /2 to 40 characters/)
  assert.match(reason('Ok'), /earlier name “Content” is the built-in “Content”/)

  assert.deepEqual(parseCustomStreams(null), { streams: [], refused: [] }, 'no file in Git: no custom streams')
  assert.throws(() => parseCustomStreams('{ nope'), /custom-streams\.json in Git is not valid JSON: the custom streams were not changed/)
  assert.throws(() => parseCustomStreams(JSON.stringify({ schema: 1, kind: 'azure-devops-views', views: [] })), /not a custom streams file \(schema 1\)/)
})

test('STR-01, STR-06: add, rename (the old name kept as an earlier name) and remove; the offered rules by plain names (TC-STR-03)', () => {
  assert.deepEqual(ruleOptions.map((option) => option.label), [
    'Like Digital Platform — release from Area/Iteration path', 'Like Interoperability — grouped by area, name from title', 'Like Content / Model Releases — each document is a release by its title',
    'Like Tool Validations — one per tool', 'Like Service Platform — Windchill path', 'Like IEN (Capabilities) — Windchill projects',
  ])
  assert.ok(ruleOptions.every((option) => option.example && option.gives), 'each with an example')
  let list = addCustomStream([], { name: 'Labeling', rule: 'title', fuzzy: false })
  assert.throws(() => addCustomStream(list, { name: 'LABELING', rule: 'tool', fuzzy: false }), /clashes with the custom stream “Labeling”/)
  assert.throws(() => addCustomStream(list, { name: 'Tool Validations', rule: 'tool', fuzzy: false }), /built-in stream/)
  list = changeCustomStream(list, 'Labeling', { name: 'Labels', rule: 'title', fuzzy: true })
  assert.deepEqual(list, [{ name: 'Labels', rule: 'title', fuzzy: true, aliases: ['Labeling'] }])
  assert.throws(() => changeCustomStream(list, 'Nope', { name: 'X1', rule: 'title', fuzzy: false }), /is not a custom stream/)
  assert.deepEqual(removeCustomStream(list, 'labels'), [])
  assert.equal(customStreamProblem({ name: '', rule: 'title' }), 'Give the stream a name.')
  assert.deepEqual(customStreamDefs([{ name: 'Field Actions', rule: 'windchill-project', fuzzy: false }]), [{ name: 'Field Actions', source: 'windchill', rule: 'path', fuzzy: false, custom: true, project: true }])
  assert.equal(ruleOf({ source: 'windchill', rule: 'path', project: true }).key, 'windchill-project')
})

test('STR-02: allStreams — the built-in streams then the custom ones; a connection goes to the stream with the longest name (TC-STR-01)', () => {
  assert.equal(allStreams(), defaultStreams, 'no custom stream: the built-in list')
  const before = streamsVersion()
  setCustomStreams(customStreamDefs([{ name: 'DP Labels', rule: 'title', fuzzy: false }, { name: 'Labeling', rule: 'title', fuzzy: false, aliases: ['Labelling'] }]))
  assert.ok(streamsVersion() > before, 'a change is announced')
  assert.deepEqual(allStreams().map((stream) => stream.name), ['DP', 'CP', 'IOCC', 'Content', 'Tool Validations', 'S&S IT', 'ECP', 'DP Labels', 'Labeling'])
  const profiles = [{ id: 'dp', reason: 'DP', role: 'release-source' }, { id: 'dpl', reason: 'x', viewName: 'DP Labels [Approved]', role: 'release-source' }, { id: 'old', reason: 'Labelling', role: 'release-source' }]
  assert.equal(streamOfProfile(profiles[1]).name, 'DP Labels', 'the longer name wins over DP')
  assert.equal(profileForStream(allStreams()[0], profiles).id, 'dp', 'DP keeps only its own connection')
  assert.equal(profileForStream(allStreams()[7], profiles).id, 'dpl')
  assert.equal(profileForStream(allStreams()[8], profiles).id, 'old', 'a connection named after an earlier name')
  assert.equal(streamNamedBy(['Labeling export']).name, 'Labeling')
  const views = [{ id: 'dpl', name: 'DP Labels [Approved]', readOnly: true }, { id: 'mine', name: 'Something else', readOnly: true }]
  assert.deepEqual(otherMenuViews(views, profiles, []).azure.map((view) => view.id), ['mine'], 'a custom stream’s view sits under Release Details, not Other views')
  setCustomStreams([])
  assert.deepEqual(otherMenuViews(views, profiles, []).azure.map((view) => view.id), ['dpl', 'mine'], 'removed: its connection is kept, under Other views')
})

test('STR-03: a custom stream “Like IOCC” reads its documents into releases grouped by the Area Path after its name, with Completed and Supported (TC-STR-04)', () => {
  setCustomStreams(customStreamDefs([{ name: 'Labeling', rule: 'iocc', fuzzy: true }]))
  const items = [
    doc(1, 'DHP.Vault\\Labeling\\Mobile\\Docs', 'Mobile Label Set Release 2.3.1 - Release Plan', '2026-10-02T10:00:00Z'),
    doc(2, 'DHP.Vault\\Labeling\\Mobile\\Docs', 'Mobile Label Set Release 2.3.1 - Release Notes', '2026-10-12T10:00:00Z'),
    doc(3, 'DHP.Vault\\Labeling\\Mobile\\Docs', 'Mobile Label Set Release 2.3.1 Verification Report', '2026-10-14T10:00:00Z'),
    doc(4, 'DHP.Vault\\Labeling\\Core', 'Core IFU v4.0 Release Plan', '2026-10-20T10:00:00Z'),
    doc(5, 'DHP.Vault\\Labeling\\Core', 'Core IFU v3.9 Release Notes', '2026-09-20T10:00:00Z'),
  ]
  const register = releaseRegister(items, [], { rule: 'iocc', area: ['Labeling'] })
  assert.deepEqual(register.map((entry) => `${entry.group}|${entry.name}|${entry.release}|${entry.documents}`).sort(), ['Core|Core IFU|3.9|1', 'Core|Core IFU|4.0|1', 'Mobile|Mobile Label Set|2.3.1|3'])
  const profiles = [{ id: 'lab', reason: 'Labeling', viewName: 'Labeling', role: 'release-source' }]
  const streams = defaultStreamReleases({ azureSources: [source('lab', items)] }, profiles, '2026-10', 'UTC')
  const labeling = streams.find((stream) => stream.name === 'Labeling')
  assert.ok(labeling, 'listed after the built-in streams')
  assert.equal(streams.at(-1), labeling)
  assert.deepEqual(labeling.releases.map((entry) => `${entry.type} ${entry.name} ${entry.release}`), ['Mobile Mobile Label Set 2.3.1'], 'Completed: Release Notes or Verification Report signed in the month')
  assert.equal(labeling.supported, 2, 'Supported: the Mobile release and the Core IFU 4.0 plan, each once')
  assert.deepEqual(streams.filter((stream) => stream.notSetUp).map((stream) => stream.name), ['DP', 'CP', 'IOCC', 'Content', 'Tool Validations'])
  // Without the custom stream the IOCC rule finds no "IOCC" segment: nothing is read, and the stream is gone.
  setCustomStreams([])
  assert.equal(releaseRegister(items, [], { rule: 'iocc' }).length, 0)
  assert.equal(defaultStreamReleases({ azureSources: [source('lab', items)] }, profiles, '2026-10', 'UTC').some((stream) => stream.name === 'Labeling'), false)
})

test('STR-03: a custom Windchill stream — “Like S&S IT” has its export, “Like ECP” its exports read by project; ECP keeps its own (TC-STR-05)', () => {
  setCustomStreams(customStreamDefs([{ name: 'Service Docs', rule: 'windchill', fuzzy: false }, { name: 'Field Actions', rule: 'windchill-project', fuzzy: false }]))
  const views = [
    { id: 'ss', name: 'S&S IT', exportFile: 'ss.csv' },
    { id: 'svc', name: 'Service Docs export', exportFile: 'svc.csv' },
    { id: 'ecp1', name: 'ECP - Type 1', exportFile: 'e1.csv', logic: 'ecp', projectLevel: 2 },
    { id: 'fa1', name: 'Field Actions - EU', exportFile: 'fa1.csv', logic: 'ecp', projectLevel: 3 },
    { id: 'fa2', name: 'Field Actions - US', exportFile: 'fa2.csv' },
    { id: 'other', name: 'Something', exportFile: 'o.csv' },
  ]
  assert.deepEqual(windchillStreamExports(views).map((entry) => `${entry.stream.name}:${entry.name}:${entry.view?.id ?? '-'}`), ['S&S IT:S&S IT:ss', 'ECP:ECP - Type 1:ecp1', 'Service Docs:Service Docs:svc', 'Field Actions:Field Actions - EU:fa1', 'Field Actions:Field Actions - US:fa2'])
  assert.equal(exportForStream(allStreams().find((stream) => stream.name === 'Service Docs'), views).id, 'svc')
  assert.ok(isEcpExport(views[4]), 'an export named after a stream “Like ECP” is read by project')
  assert.deepEqual(windchillOptionsForView(views[4]), { project: true, projectLevel: 2 })
  assert.deepEqual(otherMenuViews([], [], views).windchill.map((view) => view.id), ['other'])
  // The custom S&S IT-like stream reads releases from its export as S&S IT does.
  const rows = [{ Name: 'Service Tool 3.1 Verification Report', Location: '/Products/Service Tool/Release 3.1', 'Last Modified': '2026-10-02' }, { Name: 'Service Tool 3.1 Test Plan', Location: '/Products/Service Tool/Release 3.1', 'Last Modified': '2026-10-03' }]
  assert.deepEqual(windchillReleases(rows, ['Name', 'Location', 'Last Modified'], windchillOptionsForView(views[1])).releases.map((entry) => `${entry.name}|${entry.release}|${entry.documents.length}`), ['Service Tool|Release 3.1|2'])
  setCustomStreams([])
  assert.deepEqual(windchillStreamExports(views).map((entry) => entry.view?.id ?? '-'), ['ss', 'ecp1', 'fa1'], 'without them, the ECP-logic export goes back to ECP')
})

test('NAV-52: Release Details is one list — every stream A–Z (case ignored), built-in and custom, Azure and Windchill alike; "＋ ECP export" after them (TC-NAV-52)', () => {
  setCustomStreams(customStreamDefs([{ name: 'labeling', rule: 'title', fuzzy: false }, { name: 'Field Actions', rule: 'windchill-project', fuzzy: false }]))
  const views = [
    { id: 'ss', name: 'S&S IT', exportFile: 'ss.csv' },
    { id: 'ecp1', name: 'ECP - Type 1', exportFile: 'e1.csv', logic: 'ecp', projectLevel: 2 },
    { id: 'ecp2', name: 'ECP - Type 2', exportFile: 'e2.csv', logic: 'ecp', projectLevel: 3 },
  ]
  const shown = (entries) => entries.map((entry) => `${entry.kind}:${entry.label}${entry.kind === 'windchill' ? `:${entry.view?.id ?? '+'}` : ''}`)
  assert.deepEqual(shown(releaseMenuEntries(views)), ['azure:Clinical Platform', 'azure:Content / Model Releases', 'azure:Digital Platform', 'windchill:Field Actions:+', 'windchill:IEN (Capabilities) - Type 1:ecp1', 'windchill:IEN (Capabilities) - Type 2:ecp2', 'azure:Interoperability', 'azure:labeling', 'windchill:Service Platform:ss', 'azure:Tool Validations', 'add-export:IEN (Capabilities) export'])
  // Without exports: each Windchill stream is listed by its shown name (＋, not imported yet; S&S IT as Service Platform, STR-15) and nothing is added after them.
  setCustomStreams([])
  assert.deepEqual(shown(releaseMenuEntries([])), ['azure:Clinical Platform', 'azure:Content / Model Releases', 'azure:Digital Platform', 'windchill:IEN (Capabilities):+', 'azure:Interoperability', 'windchill:Service Platform:+', 'azure:Tool Validations'])
})

import * as customStreamsModule from '../src/customStreams.ts'
import { readTextFile as readGitText } from '../src/gitStorage.ts'
// GIT-25 (KB-92): a repository the token cannot read (GitHub answers 404 for everything) keeps the custom streams cached
// in this browser; only a file really missing in a readable repository clears them.
test('GIT-25: the cached custom streams stay when the repository cannot be read; a missing file in a readable one clears them (TC-GIT-18)', async () => {
  const { readCustomStreamsInto, cachedCustomStreams, customStreamsCacheKey } = customStreamsModule
  const data = new Map(), storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }
  const text = serializeCustomStreams([{ name: 'Lab Systems', rule: 'iocc', fuzzy: false }])
  storage.setItem(customStreamsCacheKey, text)
  const notFound = (readable) => async (url) => ({ ok: readable && url.includes('/branches/'), status: readable && url.includes('/branches/') ? 200 : 404, json: async () => ({}) })
  const locked = { owner: 'example-org', repo: 'streams-locked', branch: 'main', path: 'custom-streams.json' }
  await assert.rejects(readCustomStreamsInto(() => readGitText(locked, 't', notFound(false)), storage), /cannot access it/)
  assert.equal(storage.getItem(customStreamsCacheKey), text, 'the cache is kept')
  assert.deepEqual(cachedCustomStreams(storage).map((entry) => entry.name), ['Lab Systems'])
  const open = { ...locked, repo: 'streams-open' }
  const read = await readCustomStreamsInto(() => readGitText(open, 't', notFound(true)), storage)
  assert.deepEqual([read.streams, read.sha, storage.getItem(customStreamsCacheKey)], [[], null, null], 'a file deleted in a readable repository: no custom streams')
  const hook = readFileSync(new URL('../src/useCustomStreams.ts', import.meta.url), 'utf8')
  assert.match(hook, /readCustomStreamsInto\(readCustomStreams\)/, 'the hook reads through it')
})

// SE-08: a custom name extending a built-in name must not take the built-in stream's connection.
test('STR-08: a custom stream (or earlier name) that would take a built-in stream’s connection is refused; “DP Labels” still keeps its own (TC-STR-08)', async () => {
  const { takenConnections } = await import('../src/customStreams.ts')
  for (const name of ['DP Completed', 'Content Completed', 'IOCC Completed', 'Tool Validations Signed']) {
    assert.match(customStreamProblem({ name, rule: 'title' }), /would take “.+” from the built-in stream (Digital Platform|Content \/ Model Releases|Interoperability|Tool Validations): choose a name that does not start with/, `${name}: a preset connection`)
    assert.equal(parseCustomStreams(file([{ name, rule: 'title' }])).streams.length, 0, `${name}: refused when read from Git too`)
  }
  assert.match(customStreamProblem({ name: 'Labels', rule: 'title', aliases: ['DP Completed'] }), /the earlier name “DP Completed” would take “DP \[Completed Releases\]” from the built-in stream Digital Platform/)
  assert.equal(customStreamProblem({ name: 'DP Labels', rule: 'title' }), '', 'a name that takes no connection of DP is fine (STR-02)')
  assert.equal(customStreamProblem({ name: 'Clinical', rule: 'title' }), '', 'CP keeps “CP [Completed Releases]” / Clinical_Completed: the names tie, the built-in wins')
  // The connections set up here: the one DP reads now is protected; the stream is then not added.
  const profiles = [{ id: 'dp', reason: 'DP release register', viewName: 'DP Register', role: 'release-source' }, { id: 'tw', reason: 'Time Writing', viewName: 'QMS-0025', role: 'time-tracking' }]
  const taken = takenConnections(profiles)
  assert.deepEqual(taken, [{ names: ['DP Register', 'DP release register'], stream: 'DP' }])
  assert.throws(() => addCustomStream([], { name: 'DP Register', rule: 'dp', fuzzy: true }, taken), /would take “DP Register” from the built-in stream Digital Platform/)
  assert.deepEqual(addCustomStream([], { name: 'DP Labels', rule: 'title', fuzzy: false }, taken).map((entry) => entry.name), ['DP Labels'])
  setCustomStreams(customStreamDefs([{ name: 'DP Labels', rule: 'title', fuzzy: false }]))
  assert.equal(streamOfProfile(profiles[0]).name, 'DP', 'DP keeps its connection')
})

// SE-09: names that are properties of every object.
test('STR-05: names like “constructor” or “toString” are refused, and naming-pattern lookups read own entries only (TC-STR-09)', async () => {
  const { patternsFor, normalizeNamingPatterns } = await import('../src/namingPatterns.ts')
  const { streamPatterns } = await import('../src/releaseSource.ts')
  for (const name of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    assert.match(customStreamProblem({ name, rule: 'title' }), /cannot be used as a stream name/, name)
    assert.deepEqual(parseCustomStreams(file([{ name, rule: 'title' }, { name: 'Labeling', rule: 'title' }])).streams.map((entry) => entry.name), ['Labeling'], `${name}: refused when read from Git, the others used`)
  }
  assert.match(customStreamProblem({ name: 'Labeling', rule: 'title', aliases: ['toString'] }), /the earlier name “toString” cannot be used/)
  for (const name of ['constructor', 'toString']) {
    assert.deepEqual(patternsFor(undefined, name), [], `${name}: no patterns, not a function`)
    assert.deepEqual(streamPatterns({}, name), [], `${name}: no patterns from the shared settings either`)
  }
  assert.equal(Object.getPrototypeOf(normalizeNamingPatterns(JSON.parse('{"__proto__": [{"pattern": "{*}"}], "Content": []}'))), Object.prototype, 'a “__proto__” entry is dropped, not made the prototype')
})

// SE-94: the custom streams file is written only with the right, inside Git storage too.
test('STR-07: writeCustomStreams checks “Change the stream mapping” itself (CON-133; TC-STR-10)', () => {
  // useGitStorage.ts and the useGit*.ts parts it is split into (one hook).
  const useGitStorageMain = readFileSync(new URL('../src/useGitStorage.ts', import.meta.url), 'utf8')
  const source = [useGitStorageMain, ...[...useGitStorageMain.matchAll(/^import .* from '\.\/(useGit\w+)'\r?$/gm)].map((part) => readFileSync(new URL(`../src/${part[1]}.ts`, import.meta.url), 'utf8'))].join('\n')
  const start = source.indexOf('async function writeCustomStreams(')
  assert.match(source.slice(start, source.indexOf('\n  }\n', start)), /assertCanManageStreams\(\)/)
})

test('STR-18: the Epics offered in Add / Edit stream — fetched Epics and the Epic setup, each once, A–Z; a chosen Epic not known stays offered; typed IDs checked (TC-STR-21)', async () => {
  const { epicChoices, typedEpicIds } = await import('../src/customStreams.ts')
  const items = [
    { id: 30, title: 'Tools', workItemType: 'Epic', state: 'Active' },
    { id: 10, title: 'Clinical', workItemType: 'Epic', state: 'New' },
    { id: 40, title: 'Old', workItemType: 'Epic', state: 'Removed' },
    { id: 50, title: 'A Feature', workItemType: 'Feature', state: 'Active' },
  ]
  const setup = [{ epicId: 10, epicTitle: 'Clinical (setup)' }, { epicId: 20, epicTitle: 'Labels' }]
  assert.deepEqual(epicChoices(items, setup).map((choice) => choice.label), ['#10 Clinical', '#20 Labels', '#30 Tools'], 'Epics only, not Removed, each once (the fetched title first), A–Z by title')
  const kept = epicChoices(items, setup, [40, 99])
  assert.deepEqual(kept.map((choice) => [choice.id, choice.known]), [[10, true], [20, true], [40, true], [30, true], [99, false]], 'a chosen Removed Epic is offered; a chosen unknown one last')
  assert.equal(kept.at(-1).label, '#99 (not on the board now)')
  assert.deepEqual(epicChoices([], [], []), [], 'nothing known: nothing offered (Other Epic IDs instead)')
  assert.deepEqual(typedEpicIds('12345, #67890 12345'), { ids: [12345, 67890] })
  assert.deepEqual(typedEpicIds(''), { ids: [] })
  assert.equal(typedEpicIds('12a').bad, '12a')
  assert.equal(typedEpicIds('0').bad, '0')
})

test('STR-21, STR-22: Duplicate stream — the copy’s entry has the rule, matching and Epics of the stream, and copyOf; a copied connection is named for the copy; CP cannot be duplicated; an older app version keeps the copy as a stream like it (TC-STR-23)', async () => {
  const { duplicateEntry, duplicateProblem, copiedViewName } = await import('../src/customStreams.ts')
  const dp = defaultStreams.find((stream) => stream.name === 'DP'), cp = defaultStreams.find((stream) => stream.name === 'CP')
  const tool = defaultStreams.find((stream) => stream.name === 'Tool Validations'), ecp = defaultStreams.find((stream) => stream.name === 'ECP')
  assert.deepEqual(duplicateEntry(dp, ' Digital  Platform (copy) ', [], [11, 12]), { name: 'Digital Platform (copy)', rule: 'dp', fuzzy: true, epics: [11, 12], copyOf: 'DP' }, 'DP: the rule Like DP, fuzzy, its Epics')
  assert.deepEqual(duplicateEntry(tool, 'Tools 2', [], [5]), { name: 'Tools 2', rule: 'tool', fuzzy: false, copyOf: 'Tool Validations' }, 'Tool Validations: no Epics (its rule searches the whole board)')
  assert.equal(duplicateEntry(ecp, 'IEN 2').rule, 'windchill-project')
  assert.match(duplicateProblem(cp), /Clinical Platform reads its releases with a rule of its own/)
  assert.throws(() => duplicateEntry(cp, 'CP 2'), /rule of its own/)
  assert.equal(duplicateProblem(dp), '')
  const entries = [{ name: 'Labeling', rule: 'iocc', fuzzy: true, aliases: ['Labelling'], epics: [7] }]
  const labeling = customStreamDefs(entries)[0]
  assert.deepEqual(duplicateEntry(labeling, 'Labeling 2', entries), { name: 'Labeling 2', rule: 'iocc', fuzzy: true, epics: [7], copyOf: 'Labeling' }, 'an added stream: its own settings, not its earlier names')
  assert.deepEqual([copiedViewName('DP [Completed Releases]', dp, 'Digital Platform (copy)'), copiedViewName('Labeling', labeling, 'Labeling (copy)'), copiedViewName('Release register', dp, 'X')], ['Digital Platform (copy) [Completed Releases]', 'Labeling (copy)', 'X Release register'])
  // The file keeps copyOf; read back the copy is a stream like its rule (an older app reads it the same and drops copyOf).
  const list = addCustomStream([], duplicateEntry(dp, 'Digital Platform (copy)', [], [11]))
  const parsed = parseCustomStreams(serializeCustomStreams(list))
  assert.deepEqual(parsed.streams, [{ name: 'Digital Platform (copy)', rule: 'dp', fuzzy: true, epics: [11], copyOf: 'DP' }])
  assert.equal(customStreamDefs(parsed.streams)[0].copyOf, 'DP')
  assert.equal(streamNamedBy(['Digital Platform (copy) [Completed Releases]'], 'azure', [...defaultStreams, ...customStreamDefs(parsed.streams)])?.name, 'Digital Platform (copy)', 'the copied connection belongs to the copy, not to DP')
})

test('STR-22: a duplicate of Digital Platform counts as DP does — its own Release query by the milestone dates; an added stream “Like DP” keeps the path rule (TC-STR-23)', async () => {
  const { defaultStreamReleases } = await import('../src/releaseOverview.ts')
  const { readsLikeDp } = await import('../src/streams.ts')
  const item = (id) => ({ key: `o/p/${id}`, id, title: 'x', workItemType: 'Release', state: 'Active', assignedTo: '', areaPath: 'DHP\\DoseNav', iterationPath: 'DHP\\2.1.0\\S1', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', fields: { PsName: 'DoseNav', Release: '2.1.0', 'Custom.DDTDate': '2026-10-05T00:00:00Z', 'Custom.DDTStatus': 'Done', DRfHDate: '2026-10-02T00:00:00Z', DRfHStatus: 'Done' } })
  const source = (connectionId) => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-10-20T00:00:00Z', items: [item(1)] })
  setCustomStreams(customStreamDefs([{ name: 'Digital Platform (copy)', rule: 'dp', fuzzy: true, copyOf: 'DP' }, { name: 'Like DP', rule: 'dp', fuzzy: true }]))
  try {
    const [copy, like] = allStreams().slice(-2)
    assert.deepEqual([readsLikeDp(defaultStreams[0]), readsLikeDp(copy), readsLikeDp(like)], [true, true, false])
    const profiles = [{ id: 'dp', reason: 'DP', role: 'reference' }, { id: 'dpc', reason: 'Digital Platform (copy) [Completed Releases]', role: 'reference' }, { id: 'like', reason: 'Like DP', role: 'reference' }]
    const state = { azureSources: [source('dp'), source('dpc'), source('like')] }
    const streams = defaultStreamReleases(state, profiles, '2026-10', 'UTC')
    const of = (name) => streams.find((stream) => stream.name === name)
    assert.deepEqual([of('DP').releases.length, of('DP').supported], [1, 1])
    assert.deepEqual([of('Digital Platform (copy)').releases.map((entry) => `${entry.name} ${entry.release}`), of('Digital Platform (copy)').supported], [['DoseNav 2.1.0'], 1], 'the copy: the same releases and Supported as DP')
    assert.equal(of('Like DP').supported, undefined, '“Like DP” counts documents by the path rule')
  } finally { setCustomStreams([]) }
})

test('STR-24: a saved setup with the retired Pedestal and DHFI connections still loads — they are ordinary connections (Other views), not part of the stream mapping, and no preset or key brings them back (TC-STR-24)', async () => {
  const { isStreamMapping, splitSetup } = await import('../src/otherViews.ts')
  const { connectionPresets, pendingPresets } = await import('../src/connectionPresets.ts')
  const streams = await import('../src/streams.ts')
  const pedestal = { id: 'd382a4ad433a4f09b102f2f3e0e5a870', url: 'https://tfs.example/tfs/ExampleCollection/Example', reason: 'DHP', viewName: 'Releases (Pedastal)', role: 'reference', query: 'q' }
  const dhfi = { id: 'f4de17f3cc0ad4d5d0d23493ab5900e5', url: 'https://tfs.example/tfs/ExampleCollection/Example.Vault', reason: 'DHFI', viewName: 'DHFI [Approved]', role: 'reference', query: 'q' }
  const dp = { id: 'dp', url: 'https://tfs.example/tfs/ExampleCollection/Example', reason: 'DP_Completed', viewName: 'DP [Completed Releases]', role: 'release-source', query: 'q' }
  assert.deepEqual([isStreamMapping(pedestal), isStreamMapping(dhfi), isStreamMapping(dp)], [false, false, true])
  const split = splitSetup([pedestal, dhfi, dp])
  assert.deepEqual([split.mapping.map((view) => view.id), split.other.map((view) => view.id)], [['dp'], [pedestal.id, dhfi.id]], 'kept as Other views, never deleted')
  assert.equal(streamOfProfile(dhfi), undefined)
  assert.equal(profileForStream(defaultStreams[0], [pedestal, dhfi, dp])?.id, 'dp', 'DP reads its own Release query')
  assert.ok(!connectionPresets.some((preset) => /pedast|pedestal|dhfi/i.test(`${preset.key} ${preset.viewName}`)), 'no preset of the data sets')
  assert.ok(!pendingPresets([], []).some((preset) => preset.id === pedestal.id || preset.id === dhfi.id))
  for (const name of ['dataSets', 'profileForDataSet', 'dataSetOfProfile']) assert.equal(streams[name], undefined, `${name} is gone`)
})

test('STR-23: a duplicated stream’s connection reads the same server, project and query under its own stream — not a duplicate; two such connections of one stream still are (TC-STR-23)', async () => {
  const { connectionKey, duplicateOf, duplicateConnections } = await import('../src/viewDefinitions.ts')
  setCustomStreams(customStreamDefs([{ name: 'Digital Platform (copy)', rule: 'dp', fuzzy: true, copyOf: 'DP' }]))
  const base = { url: 'https://tfs.example/tfs/ExampleCollection/Example', baseUrl: 'https://tfs.example/tfs', role: 'release-source', query: 'SELECT [System.Id] FROM WorkItems' }
  const dp = { ...base, id: 'dp', reason: 'DP_Completed', viewName: 'DP [Completed Releases]' }
  const copy = { ...base, id: 'copy', reason: 'Digital Platform (copy) [Completed Releases]', viewName: 'Digital Platform (copy) [Completed Releases]' }
  const twin = { ...base, id: 'twin', reason: 'DP twin', viewName: 'DP twin' }
  assert.notEqual(connectionKey(dp), connectionKey(copy))
  assert.equal(duplicateOf(copy, [dp]), undefined, 'saving the copy’s connection is allowed')
  assert.equal(duplicateOf(twin, [dp])?.id, 'dp', 'a second DP connection with the same query is still refused')
  assert.deepEqual(duplicateConnections([dp, copy, twin]).map((profile) => profile.id), ['twin'], 'the start-up clean-up keeps the copy')
})

test('STR-25: Edit keeps a copy of Digital Platform a copy; a copy of DP has a bulk creation Epic of its own (TC-STR-25)', async () => {
  const { duplicateEntry } = await import('../src/customStreams.ts')
  const { normalizeBulkEpics, bulkEpicFor, bulkStreamNames } = await import('../src/bulkEpics.ts')
  const dp = defaultStreams.find((stream) => stream.name === 'DP')
  const copy = duplicateEntry(dp, 'Service Platform [Pedestal]', [], [100])
  const list = addCustomStream([], copy)
  // The Edit pop-up sends the entry without copyOf: it stays a copy of DP while its rule is the same.
  const edited = changeCustomStream(list, copy.name, { name: copy.name, rule: 'dp', fuzzy: true, epics: [300] })
  assert.deepEqual(edited[0], { name: 'Service Platform [Pedestal]', rule: 'dp', fuzzy: true, epics: [300], copyOf: 'DP' })
  // Another rule: no longer a copy of DP.
  assert.equal(changeCustomStream(list, copy.name, { name: copy.name, rule: 'title', fuzzy: false })[0].copyOf, undefined)
  // Bulk creation Epics: the built-in streams by key in any case, a copy by its name; nothing on the prototype.
  assert.deepEqual(normalizeBulkEpics({ dp: '100', 'Service Platform [Pedestal]': 300, __proto__: 5, constructor: 6, x: 7, Content: 0 }), { DP: 100, 'Service Platform [Pedestal]': 300 })
  assert.deepEqual(bulkEpicFor('Service Platform [Pedestal]', { DP: 100, 'Service Platform [Pedestal]': 300 }, {}), { epicId: 300, source: 'shared' })
  assert.deepEqual(bulkEpicFor('Service Platform [Pedestal]', { DP: 100 }, {}), { source: 'none' }, 'a copy never falls back to DP\'s Epic')
  assert.deepEqual(normalizeBulkEpics(JSON.parse('{"__proto__": 5, "Pedestal copy": 9}')), { 'Pedestal copy': 9 }, 'a key __proto__ from Git is dropped')
  assert.deepEqual(bulkEpicFor('constructor', {}, {}), { source: 'none' })
  setCustomStreams(edited)
  try { assert.deepEqual(bulkStreamNames(), ['DP', 'IOCC', 'Content', 'Service Platform [Pedestal]'], 'Admin → Streams → Bulk creation lists the copy') } finally { setCustomStreams([]) }
})
