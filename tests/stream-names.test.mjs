import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { addCustomStream, changeCustomStream, customStreamProblem, parseCustomStreams, ruleOptions, serializeCustomStreams, shownNameOwner } from '../src/customStreams.ts'
import { defaultStreams, labelForView, labelOf, releaseMenuEntries, setCustomStreams, streamLabel, streamNamed, streamNamedBy, streamOfProfile } from '../src/streams.ts'
import { bulkStreams } from '../src/bulkEpics.ts'
import { bulkStreams as settingBulkStreams, changeSettingLabel } from '../src/pageSettings.ts'
import { countStreams, epicMatchStreams, modelFilterSummary, releaseFeatureTitle } from '../src/releaseSource.ts'
import { personalPatternStreams } from '../src/myNamingPatterns.ts'
import { completedFields, fieldsDataset, releaseFields } from '../src/dashboardSources.ts'
import { displayText, optionLabel } from '../src/onDemand.ts'
import { bucketsOf, passesFilter } from '../src/onDemandInsights.ts'
import { defaultPackSetup } from '../src/monthlyPackBasics.ts'
import { streamPinIds } from '../src/releasePins.ts'
import { meetingReleaseInputs } from '../src/piMeetingSources.ts'

// STR-11…STR-14 (product owner, 16 Dec 2026): DP, CP and IOCC are shown as Digital Platform, Clinical Platform and
// Interoperability — by the stream's label only. The keys stay what is stored and compared, the new names claim no
// connection, view or export, and a custom stream saved under one of them before is still read.
const shownNames = { DP: 'Digital Platform', CP: 'Clinical Platform', IOCC: 'Interoperability' }
const file = (streams) => JSON.stringify({ schema: 1, kind: 'custom-streams', streams })
afterEach(() => setCustomStreams([]))

test('STR-11: DP, CP and IOCC are shown as Digital Platform, Clinical Platform and Interoperability — menu, view titles, setting names and the Insights’ Stream column (TC-STR-11)', () => {
  for (const [key, shown] of Object.entries(shownNames)) {
    const stream = defaultStreams.find((entry) => entry.name === key)
    assert.deepEqual([labelOf(stream), streamLabel(key), streamLabel(key.toLowerCase())], [shown, shown, shown], key)
    assert.equal(labelForView(`${key} [Completed Releases]`), `${shown} [Completed Releases]`, 'the page title of the stream’s connection')
    assert.equal(labelForView(key), shown)
  }
  assert.equal(streamLabel('Content'), 'Content / Model Releases', 'CMR-01 as before')
  assert.deepEqual([streamLabel('Tool Validations'), streamLabel('ECP'), streamLabel('My stream')], ['Tool Validations', 'IEN (Capabilities)', 'My stream'], 'the others by their name (S&S IT: Service Platform, STR-15)')
  // The Release Details menu: sorted A–Z by the shown name (NAV-52).
  assert.deepEqual(releaseMenuEntries([]).filter((entry) => entry.kind === 'azure').map((entry) => entry.label), ['Clinical Platform', 'Content / Model Releases', 'Digital Platform', 'Interoperability', 'Tool Validations'])
  assert.equal(changeSettingLabel('mapping', 'CP'), 'Change Stream mapping of Clinical Platform')
  // Insights: the Stream column of the two release sources shows the name; one definition (the stream's label).
  for (const [fields, id] of [[releaseFields, 'rl-stream'], [completedFields, 'cr-stream']]) {
    const page = fieldsDataset('k', 'n', 'kind', 'note', fields, ['DP', 'CP', 'IOCC', 'Content', 'ECP'].map((stream) => ({ cells: { [id]: stream } }))).page
    const column = page.columns.find((entry) => entry.id === id)
    assert.deepEqual(column.shown, { ...shownNames, Content: 'Content / Model Releases', ECP: 'IEN (Capabilities)' }, `${id}: only the values shown under another text`)
    assert.deepEqual(bucketsOf(column, 'IOCC'), [{ key: 'IOCC', label: 'Interoperability' }], 'a chart’s category and legend')
    assert.equal(displayText(column, 'DP'), 'Digital Platform', 'a table cell and its export')
    assert.deepEqual([optionLabel(column, 'CP', '(none)'), optionLabel(column, 'ECP', '(none)'), optionLabel(column, '', '(none)')], ['Clinical Platform', 'IEN (Capabilities)', '(none)'], 'a filter’s choices')
  }
  const source = readFileSync(new URL('../src/streams.ts', import.meta.url), 'utf8')
  for (const [key, shown] of Object.entries(shownNames)) assert.match(source, new RegExp(`\\{ name: '${key}', label: '${shown}', source: 'azure'`), 'the label on the stream definition')
})

test('STR-12: the keys DP, CP and IOCC stay what is stored and compared — key lists, Insights values and filters, Feature title prefix, Monthly pack setup (TC-STR-12)', () => {
  assert.deepEqual(defaultStreams.map((stream) => stream.name), ['DP', 'CP', 'IOCC', 'Content', 'Tool Validations', 'S&S IT', 'ECP'])
  assert.deepEqual([[...countStreams], [...epicMatchStreams], [...bulkStreams], [...settingBulkStreams], [...personalPatternStreams]], [['CP', 'DP', 'IOCC'], ['DP', 'CP', 'IOCC', 'Content'], ['DP', 'IOCC', 'Content'], ['DP', 'IOCC', 'Content'], ['IOCC', 'Content', 'Tool Validations']])
  // Insights: the cell, the column's options and the bucket key are the key, so a saved filter or colour pin on "DP" still matches.
  const rows = [{ cells: { 'rl-stream': 'DP' } }, { cells: { 'rl-stream': 'CP' } }]
  const page = fieldsDataset('k', 'n', 'kind', 'note', releaseFields, rows).page, column = page.columns.find((entry) => entry.id === 'rl-stream')
  assert.deepEqual(column.options, ['CP', 'DP'])
  assert.deepEqual(page.rows.map((row) => row.cells['rl-stream']), ['DP', 'CP'], 'the rows hold the key')
  assert.deepEqual(page.rows.map((row) => passesFilter(column, { column: 'rl-stream', values: ['DP'] }, row)), [true, false], 'a filter saved with the key')
  assert.deepEqual(page.rows.map((row) => passesFilter(column, { column: 'rl-stream', values: ['Digital Platform'] }, row)), [false, false], 'the shown name is not a value')
  // Created Features keep the prefix; the default Monthly pack lines keep their stream keys.
  assert.equal(releaseFeatureTitle('DP', 'DoseNav', '2.1.0'), 'DP | DoseNav | 2.1.0')
  assert.deepEqual(defaultPackSetup.lines.filter((line) => ['dp', 'cp', 'iocc'].includes(line.id)).map((line) => line.streams), [['DP'], ['CP'], ['IOCC']])
  // A lookup by key still finds the stream; the custom streams file is written as before (no label, no new field).
  assert.deepEqual(['DP', 'cp', 'IOCC [Completed Releases]', 'DP_Completed'].map((name) => streamNamedBy([name], 'azure')?.name), ['DP', 'CP', 'IOCC', 'DP'])
  assert.equal(serializeCustomStreams([{ name: 'Labeling', rule: 'title', fuzzy: false }]), `${JSON.stringify({ schema: 1, kind: 'custom-streams', streams: [{ name: 'Labeling', rule: 'title', fuzzy: false }] }, null, 2)}\n`)
})

test('STR-13: the new names claim nothing — a connection, Other view or export named “Digital Platform …” is not DP’s; Content / Model Releases keeps its own (TC-STR-13)', () => {
  for (const shown of Object.values(shownNames)) {
    for (const name of [shown, `${shown} [Approved]`, `${shown} releases`, shown.toLowerCase()]) {
      assert.equal(streamNamedBy([name], 'azure'), undefined, `${name}: no stream`)
      assert.equal(streamNamedBy([name]), undefined, `${name}: no stream of any source`)
      assert.equal(streamOfProfile({ viewName: name, reason: name, role: 'reference' }), undefined, `${name}: an Other view`)
      assert.equal(labelForView(name), name, `${name}: its title as named`)
    }
    assert.equal(streamNamed(shown), undefined, `${shown}: not found as a stream’s name`)
  }
  // Membership stays by key and earlier names.
  assert.equal(streamOfProfile({ viewName: 'DP [Completed Releases]', reason: 'DP_Completed', role: 'release-source' })?.name, 'DP')
  assert.equal(streamNamedBy(['QRE export'], 'windchill')?.name, 'ECP', 'an earlier name (alias) as before')
  // CMR-02 unchanged: the one label that is also a connection name.
  assert.equal(streamNamedBy(['Content / Model Releases [x]'], 'azure')?.name, 'Content')
  assert.equal(streamNamed('Content / Model Releases')?.name, 'Content')
  assert.deepEqual(defaultStreams.filter((stream) => stream.labelClaims).map((stream) => stream.name), ['Content'])
})

test('STR-13: a custom stream saved as “Digital Platform” is still read, edited and renamed; a new stream or a rename to one of the three names is refused (TC-STR-14)', () => {
  const saved = [{ name: 'Digital Platform', rule: 'title', fuzzy: false, epics: [7] }, { name: 'Labeling', rule: 'title', fuzzy: false, aliases: ['Interoperability'] }]
  const parsed = parseCustomStreams(file(saved))
  assert.deepEqual(parsed.refused, [], 'never refused when read: the stream would vanish with its settings')
  assert.deepEqual(parsed.streams, saved)
  assert.deepEqual(parseCustomStreams(serializeCustomStreams(parsed.streams)).streams, saved, 'and written back unchanged')
  assert.deepEqual([shownNameOwner('Digital Platform'), shownNameOwner('digital  platform'), shownNameOwner('Labeling'), shownNameOwner('Content / Model Releases')], ['DP', 'DP', undefined, undefined], 'the note in Admin → Streams names the built-in stream')
  // Its connection is its own, as before the change; DP keeps DP's.
  setCustomStreams([{ name: 'Digital Platform', source: 'azure', rule: 'title', fuzzy: false }])
  assert.deepEqual(['Digital Platform [Approved]', 'DP [Completed Releases]'].map((name) => { const stream = streamNamedBy([name], 'azure'); return [stream?.name, Boolean(stream?.custom)] }), [['Digital Platform', true], ['DP', false]])
  assert.equal(streamLabel('Digital Platform'), 'Digital Platform')
  setCustomStreams([])
  // New names: refused with the reason — as a name and as an earlier name.
  for (const shown of Object.values(shownNames)) {
    assert.match(customStreamProblem({ name: shown, rule: 'title' }), new RegExp(`“${shown}” is the name of the built-in stream or page “${shown}”: choose another name`))
    assert.match(customStreamProblem({ name: 'Labels', rule: 'title', aliases: [shown] }), new RegExp(`the earlier name “${shown}” is the built-in “${shown}”`))
    assert.throws(() => addCustomStream([], { name: shown, rule: 'title', fuzzy: false }), /choose another name/)
  }
  assert.throws(() => changeCustomStream(parsed.streams, 'Labeling', { name: 'Clinical Platform', rule: 'title', fuzzy: false }), /“Clinical Platform” is the name of the built-in stream or page/, 'a rename TO one of the names')
  // The saved one: changed (its Epics) and renamed — the old name stays its earlier name, so its connection stays with it.
  assert.deepEqual(changeCustomStream(parsed.streams, 'Digital Platform', { name: 'Digital Platform', rule: 'title', fuzzy: true, epics: [7, 8] })[0], { name: 'Digital Platform', rule: 'title', fuzzy: true, epics: [7, 8] })
  assert.deepEqual(changeCustomStream(parsed.streams, 'Digital Platform', { name: 'DigiPlat', rule: 'title', fuzzy: false })[0], { name: 'DigiPlat', rule: 'title', fuzzy: false, aliases: ['Digital Platform'] })
  assert.deepEqual(changeCustomStream(parsed.streams, 'Labeling', { name: 'Labels', rule: 'title', fuzzy: false, aliases: ['Interoperability'] })[1].aliases, ['Labeling', 'Interoperability'], 'an earlier name it already had is kept')
  // The keys and CMR-10's name stay refused when read, as before.
  assert.deepEqual(parseCustomStreams(file([{ name: 'dp', rule: 'title' }, { name: 'Content / Model Releases', rule: 'title' }])).streams, [])
})

// STR-15 (product owner, 17 Dec 2026): S&S IT is shown as Service Platform by its label, as STR-11 does for DP, CP and
// IOCC. "S&S IT" stays the key: what is stored and compared, and the name its Windchill export is matched by.
test('STR-15: S&S IT is shown as Service Platform — menu, export page title, jobs, rule name, help; the key S&S IT stays what is stored and matched; the label claims nothing (TC-STR-17)', () => {
  const stream = defaultStreams.find((entry) => entry.name === 'S&S IT')
  assert.deepEqual([labelOf(stream), streamLabel('S&S IT'), streamLabel('s&s it'), streamLabel('S S IT')], ['Service Platform', 'Service Platform', 'Service Platform', 'Service Platform'])
  assert.equal(stream.labelClaims, undefined, 'the label claims nothing (as STR-13)')
  assert.match(readFileSync(new URL('../src/streams.ts', import.meta.url), 'utf8'), /\{ name: 'S&S IT', label: 'Service Platform', source: 'windchill'/, 'one definition: the label on the stream')
  // The export page's title and the jobs: the export's stored name with the key replaced; other exports as named.
  assert.deepEqual(['S&S IT', 'S&S IT export', 'S&S IT [Oct]', 'ECP - Type 1', 'GSS_BST released documents', 'Service Platform'].map((name) => labelForView(name, 'windchill')), ['Service Platform', 'Service Platform export', 'Service Platform [Oct]', 'IEN (Capabilities) - Type 1', 'GSS_BST released documents', 'Service Platform'])
  // The Release Details menu, A–Z by the shown name: imported or not (＋), the entry is Service Platform.
  const views = [{ id: 'ss', name: 'S&S IT', exportFile: 'ss.csv' }, { id: 'e1', name: 'ECP - Type 1', exportFile: 'e1.csv', logic: 'ecp' }]
  const menu = (list) => releaseMenuEntries(list).map((entry) => entry.label)
  assert.deepEqual(menu(views), ['Clinical Platform', 'Content / Model Releases', 'Digital Platform', 'IEN (Capabilities) - Type 1', 'Interoperability', 'Service Platform', 'Tool Validations', 'IEN (Capabilities) export'])
  assert.deepEqual(menu([]), ['Clinical Platform', 'Content / Model Releases', 'Digital Platform', 'IEN (Capabilities)', 'Interoperability', 'Service Platform', 'Tool Validations'])
  // Texts: the rule of a custom Windchill stream, the folder filter summary, the PI Review Meeting's reason.
  assert.equal(ruleOptions.find((option) => option.key === 'windchill').label, 'Like Service Platform — Windchill path')
  assert.match(modelFilterSummary({ modelReleases: { level: 2, folders: ['GRP-A'] } }), /^Service Platform export · 2nd folder of the Location: GRP-A/)
  assert.equal(meetingReleaseInputs(['S&S IT'], ['2026-10'], { azureSources: [] }, [], null, { views: [], sources: [] })[0].why, 'No Windchill export imported for Service Platform (Release Details → Service Platform).')
  // Keys unchanged: the stream's name, its export matched by "S&S IT …", the Monthly pack line, the pin id, the PI input.
  assert.deepEqual(defaultStreams.map((entry) => entry.name), ['DP', 'CP', 'IOCC', 'Content', 'Tool Validations', 'S&S IT', 'ECP'])
  assert.deepEqual(['S&S IT', 'S&S IT export', 's&s it'].map((name) => streamNamedBy([name], 'windchill')?.name), ['S&S IT', 'S&S IT', 'S&S IT'])
  assert.deepEqual(defaultPackSetup.lines.find((line) => line.id === 'serviceability').streams, ['S&S IT'])
  assert.equal(streamPinIds(defaultStreams).get('S&S IT'), 'release:s-s-it')
  assert.equal(meetingReleaseInputs(['S&S IT'], ['2026-10'], { azureSources: [] }, [], null)[0].stream, 'S&S IT')
  // The new name claims nothing: an export named "Service Platform …" is not S&S IT's; a lookup by the name finds no stream.
  for (const name of ['Service Platform', 'Service Platform export', 'service platform']) {
    assert.equal(streamNamedBy([name], 'windchill'), undefined, name)
    assert.equal(streamNamedBy([name]), undefined, name)
  }
  assert.equal(streamNamed('Service Platform'), undefined)
  // A custom stream: a new one or a rename to "Service Platform" is refused; one saved before is read and named in the note.
  assert.match(customStreamProblem({ name: 'Service Platform', rule: 'windchill' }), /“Service Platform” is the name of the built-in stream or page “Service Platform”: choose another name/)
  const saved = parseCustomStreams(file([{ name: 'Service Platform', rule: 'windchill', fuzzy: false }]))
  assert.deepEqual([saved.refused, saved.streams.map((entry) => entry.name), shownNameOwner('Service Platform')], [[], ['Service Platform'], 'S&S IT'])
})

test('STR-19: ECP is shown as IEN (Capabilities) — menu, export names, rule name; the key ECP stays what is stored and matched; the label claims nothing (TC-STR-20)', () => {
  assert.equal(streamLabel('ECP'), 'IEN (Capabilities)')
  assert.equal(defaultStreams.find((stream) => stream.name === 'ECP')?.labelClaims, undefined, 'the label claims nothing')
  assert.equal(streamNamedBy(['ECP - Type 1'], 'windchill')?.name, 'ECP', 'an export is matched by the key')
  assert.equal(streamNamedBy(['QRE export'], 'windchill')?.name, 'ECP', 'and by its earlier name')
  assert.equal(streamNamedBy(['IEN (Capabilities) - Type 1'], 'windchill'), undefined, 'not by the shown name')
  assert.deepEqual(['ECP', 'ECP - Type 1', 'QRE export'].map((name) => labelForView(name, 'windchill')), ['IEN (Capabilities)', 'IEN (Capabilities) - Type 1', 'QRE export'])
  assert.equal(ruleOptions.find((rule) => rule.key === 'windchill-project')?.label, 'Like IEN (Capabilities) — Windchill projects', 'the rule keeps its key windchill-project')
  assert.match(customStreamProblem({ name: 'IEN (Capabilities)', rule: 'title' }), /is the name of the built-in stream or page “IEN \(Capabilities\)”/, 'a new stream cannot take the shown name')
  assert.equal(customStreamProblem({ name: 'IEN (Capabilities)', rule: 'title' }, [], [], ['IEN (Capabilities)']), '', 'one saved before keeps working (STR-13)')
})
