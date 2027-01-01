import test from 'node:test'
import assert from 'node:assert/strict'
import { meetingSlides, topicSlides, noTopicsText } from '../src/piMeeting.ts'
import { meetingExec, piMonths, piReleaseList, piReleases, repeatRows } from '../src/piMeetingData.ts'
import { leftOutNote, oldReleasesWhy, releaseSlides, repeatSlides, unnumberedNote } from '../src/piMeetingExec.ts'
import { meetingReleaseInputs } from '../src/piMeetingSources.ts'
import { defaultMeetingSettings, meetingSettingsChanges, meetingSettingsProblems, parseMeetingSettings, serializeMeetingSettings } from '../src/piMeetingSettings.ts'
import { hasTag } from '../src/piMeetingText.ts'
import { buildMeetingPptx, deckPlan } from '../src/piMeetingPptx.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { setCustomStreams } from '../src/streams.ts'
import { unzip } from '../src/xlsx.ts'

// PIR-239…PIR-248 (product owner, 13 Dec 2026; TC-PIR-333…TC-PIR-343): Repeat carry-overs scope (the Epics that count, the
// tag that leaves a Feature out, the left-out note), Releases in the PI (Completed / Supported / per month, the month of
// the 15th, each stream's breakdown) and Topics for discussion (only Discuss during Meeting, one table per person).
// Synthetic data only: PI 26.4 runs 7 Sep to 29 Nov 2026; Epics Tools #100, Audits #110, Plans #120.
const span = { start: '2026-09-07', end: '2026-11-29', sprints: [] }, months = piMonths(span)
const decoder = new TextDecoder()

// ---- A: Repeat carry-overs ----
test('TC-PIR-333: Epics that count for Repeat carry-overs — default all, saved sorted and once, written in full, an unusable value takes the default with a note', () => {
  const defaults = defaultMeetingSettings()
  assert.deepEqual(defaults.repeatEpics, [], 'nothing ticked = all Epics')
  const written = serializeMeetingSettings(defaults)
  assert.deepEqual(written.repeatEpics, [], 'written in full, also when empty (PIR-200)')
  assert.equal(written.repeatSkipTag, '')
  assert.deepEqual(parseMeetingSettings(written), defaults, 'reads back the same')
  // A file without the keys (every existing setup) reads all Epics and no tag: the slide stays as it was.
  const { repeatEpics: _epics, repeatSkipTag: _tag, ...older } = written
  assert.deepEqual(parseMeetingSettings(older), defaults)
  // Saved: sorted, each once.
  assert.deepEqual(parseMeetingSettings({ ...written, repeatEpics: [130, 110, 110] }).repeatEpics, [110, 130])
  assert.deepEqual(serializeMeetingSettings({ ...defaults, repeatEpics: [130, 110] }).repeatEpics, [110, 130])
  // Not a list of whole Epic IDs, or more than 200: the default (all Epics) with the PM-59 note; the file is not refused.
  for (const bad of [['123'], [1.5], [-4], [0], [[110]], [1e10], 'all', { 110: true }, Array.from({ length: 201 }, (_, at) => at + 1)]) {
    const read = parseMeetingSettings({ ...written, repeatEpics: bad })
    assert.deepEqual(read.repeatEpics, [], JSON.stringify(bad).slice(0, 40))
    assert.match(read.fieldNotes.join(' '), /Epics that count for Repeat carry-overs: .* — the default is used\./)
    assert.equal(read.title, defaults.title, 'the other values are kept')
  }
  // The editor's save runs the same checks.
  assert.match(meetingSettingsProblems({ ...defaults, repeatEpics: [110, 110] }).join(' '), /an Epic is listed twice/)
  assert.deepEqual(meetingSettingsProblems({ ...defaults, repeatEpics: [110, 130] }), [])
  assert.deepEqual(meetingSettingsChanges(defaults, { ...defaults, repeatEpics: [110] }), ['repeat carry-overs'])
})

test('TC-PIR-334: the no-carry-over tag — one whole tag, trimmed, letter case ignored, empty = none, compared as text; an unusable value takes the default with a note', () => {
  assert.equal(hasTag('Release; not a carry-over ;Audit', 'Not a Carry-over'), true)
  assert.equal(hasTag('Not a carry-over 2', 'Not a carry-over'), false, 'a whole tag, never a part of one')
  assert.equal(hasTag('Not a carry-over', ''), false, 'empty: no exception')
  assert.equal(hasTag(undefined, 'x'), false)
  assert.equal(hasTag('anything', '.*'), false, 'compared as text, not as a pattern')
  assert.equal(hasTag('a.*', '.*'), false)
  assert.equal(hasTag('.*', '.*'), true)
  const written = serializeMeetingSettings(defaultMeetingSettings())
  assert.equal(parseMeetingSettings({ ...written, repeatSkipTag: '  Not a carry-over ' }).repeatSkipTag, 'Not a carry-over')
  for (const bad of ['a;b', 'two\nlines', 'tab\there', 'x'.repeat(101), 42, ['tag']]) {
    const read = parseMeetingSettings({ ...written, repeatSkipTag: bad })
    assert.equal(read.repeatSkipTag, '', JSON.stringify(bad).slice(0, 30))
    assert.ok(read.fieldNotes?.length, 'with a note')
  }
  assert.match(meetingSettingsProblems({ ...defaultMeetingSettings(), repeatSkipTag: 'a;b' }).join(' '), /Leave out of Repeat carry-overs \(tag\): one line of at most 100 characters, without “;”/)
  assert.deepEqual(meetingSettingsChanges(defaultMeetingSettings(), { ...defaultMeetingSettings(), repeatSkipTag: 'Not a carry-over' }), ['repeat carry-overs'])
})

// Long-running Features of the PI (created early 2025, open): #301 Tools, #302 Audits, #303 no Epic, #304 Tools tagged,
// #305 Audits tagged (caught by both rules: counted under the Epics).
const longFeature = (id, epicId, extra = {}) => ({ id, title: `Feature ${id}`, epic: epicId ? `Epic ${epicId}` : '', ...(epicId ? { epicId } : {}), assignedTo: 'Rita Gomez', state: 'Active', createdDate: '2025-01-10T08:00:00Z', status: 'reviewed', ...extra })
const repeatFeatures = [longFeature(301, 100), longFeature(302, 110), longFeature(303, 0), longFeature(304, 100), longFeature(305, 110)]
const items = repeatFeatures.map((feature) => ({ id: feature.id, key: `o/p/${feature.id}`, workItemType: 'Feature', title: feature.title, state: 'Active', tags: feature.id >= 304 ? 'Release; not a carry-over ' : 'Release', assignedTo: '', areaPath: 'p', iterationPath: 'p\\PI 26.4', organization: 'o', project: 'p', url: '', syncedAt: '' }))
const node = (name, from, to) => ({ name, path: `\\p\\Iteration\\${name}`, attributes: { startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` } })
const execWith = (settings) => meetingExec({ pi: 'PI 26.4', features: repeatFeatures, iterations: [node('PI 26.3', '2026-06-08', '2026-09-06'), node('PI 26.4', '2026-09-07', '2026-11-29')], items, today: '2026-11-27', start: '2026-09-01', setup: builtInFormSetup(), settings: { ...defaultMeetingSettings(), ...settings }, pis: ['p\\PI 26.4', 'p\\PI 26.3'], previousFeatures: [], discussionOf: () => undefined, releases: [], streamEpics: {}, moveOf: () => '' })
const meetingOf = (exec, settings = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: [], settings: { ...defaultMeetingSettings(), hiddenSlides: [], ...settings }, exec })
const plainBody = (slides) => slides.map((slide) => slide.body).join('').replace(/<(div|span) class="c l\d+"(?: title="[^"]*")?>([\s\S]*?)<\/\1>(?=<\/t[dh]>|<\/li>|<span class="arrow")/g, '$2').replace(/ class="c l\d+"(?: title="[^"]*")?/g, '').replace(/ class="([^"]*?) c l\d+"(?: title="[^"]*")?/g, ' class="$1"')

test('TC-PIR-335: Repeat carry-overs filtered by the Epics and the tag, both reasons; the note counts what the slide would list under the current N, a Feature caught by both once under the Epics; none for an old snapshot', () => {
  const all = execWith({})
  assert.deepEqual(repeatRows(all, undefined).map((row) => row.id).sort(), [301, 302, 303, 304, 305], 'nothing set: every long-running Feature')
  assert.deepEqual(leftOutNote(all, defaultMeetingSettings()), [], 'nothing left out: no note')
  const settings = { repeatEpics: [100], repeatSkipTag: 'Not a Carry-over' }
  const exec = execWith(settings)
  assert.deepEqual(repeatRows(exec, settings).map((row) => row.id), [301], 'Audits, no Epic and the tagged Feature left out')
  assert.deepEqual(exec.repeatLeftOut.epic.longInPi.map((entry) => entry.id), [302, 303, 305], 'not ticked or without an Epic; #305 (both rules) under the Epics')
  assert.deepEqual(exec.repeatLeftOut.tag.longInPi.map((entry) => entry.id), [304])
  const body = plainBody(repeatSlides(meetingOf(exec, settings)))
  assert.match(body, /Left out: 3 Features of Epics not chosen for Repeat carry-overs \(or without an Epic\); 1 Feature tagged “Not a Carry-over”\. The Epics and the tag are set in PI Review → Setup → Meeting presentation\./)
  assert.match(body, /long-running \(not finished and created more than N months ago, N per Epic, set in PI setup\), for the Epics chosen\./)
  // Only the tag: no ", for the Epics chosen"; the Epic part left out of the note.
  const tagOnly = execWith({ repeatSkipTag: 'not a carry-over' })
  const tagBody = plainBody(repeatSlides(meetingOf(tagOnly, { repeatSkipTag: 'not a carry-over' })))
  assert.match(tagBody, /Left out: 2 Features tagged “not a carry-over”\./)
  assert.doesNotMatch(tagBody, /for the Epics chosen|Epics not chosen/)
  // Under the current N: a carry-over in 2 PIs in a row left out counts only while N is 2.
  const carried = { streaks: [], longInPi: [], repeatLeftOut: { epic: { streaks: [{ id: 401, title: 'Feature 401', epic: 'Epic 110', pis: ['PI 26.4', 'PI 26.3'] }], longInPi: [] }, tag: { streaks: [], longInPi: [] } } }
  assert.equal(leftOutNote(carried, { ...defaultMeetingSettings(), repeatCarryPis: 2 }).length, 1)
  assert.deepEqual(leftOutNote(carried, { ...defaultMeetingSettings(), repeatCarryPis: 3 }), [], 'below N: the slide would not list it')
  // Nothing left: the "None" sentence, then the note.
  const none = plainBody(repeatSlides(meetingOf(execWith({ repeatEpics: [120] }), { repeatEpics: [120] })))
  assert.match(none, /None: no Feature of the PI was carried forward[\s\S]*Left out: 5 Features of Epics not chosen/)
  // A meeting built before (no repeatLeftOut, or a malformed one): no note, nothing thrown.
  const { repeatLeftOut: _left, ...old } = exec
  assert.deepEqual(leftOutNote(old, settings), [])
  assert.deepEqual(leftOutNote({ ...old, repeatLeftOut: 'x' }, settings), [])
  assert.deepEqual(leftOutNote({ ...old, repeatLeftOut: { epic: 1 } }, settings), [])
  // The tag is shown as text (PIR-43, SM-657).
  const hostile = '<img src=x onerror=alert(1)>'
  const escaped = plainBody(repeatSlides(meetingOf({ ...exec, repeatLeftOut: { epic: { streaks: [], longInPi: [] }, tag: exec.repeatLeftOut.tag } }, { repeatSkipTag: hostile })))
  assert.match(escaped, /tagged “&lt;img src=x onerror=alert\(1\)&gt;”/)
  assert.doesNotMatch(escaped, /<img/)
})

// ---- B: Releases in the PI ----
test('TC-PIR-337: Completed, Supported and each month — each release once in its first month of the PI, the months add up, Supported unique by key', () => {
  const input = { stream: 'DP', releases: [
    { key: 'a', release: '1.0', month: '2026-10' }, { key: 'a', release: '1.0', month: '2026-09' }, // once, in September
    { key: 'b', release: '1.1', month: '2026-10' }, { key: 'c', release: '2.0', month: '2026-08' }, // August: not a month of the PI
  ], supported: [{ key: 's1', name: 'A', release: '1.0', month: '2026-09' }, { key: 's1', name: 'A', release: '1.0', month: '2026-10' }, { key: 's2', name: 'B', release: '1.1', month: '2026-10' }],
  classify: (release) => release.endsWith('.0') ? 'Major' : 'Minor' }
  const [row] = piReleases([input], span, months, '')
  assert.deepEqual(row.months, [{ month: '2026-09', completed: 1, supported: 1 }, { month: '2026-10', completed: 1, supported: 1 }, { month: '2026-11', completed: 0, supported: 0 }])
  assert.equal(row.releases, row.months.reduce((sum, entry) => sum + entry.completed, 0), 'the months add up to Completed')
  assert.equal(row.supported, 2)
  assert.deepEqual(row.breakdown, { label: 'Release Classification', counts: [['Major', 1], ['Minor', 1]], unclassified: 0, why: '' })
  assert.deepEqual(piReleaseList([input], span, months).map((entry) => `${entry.key} ${entry.status}`), ['a Completed', 'b Completed', 'supported:s1 Supported', 'supported:s2 Supported'])
  // The slide: "C / S" cells, the total row.
  const body = plainBody(releaseSlides(meetingOf({ span, spanWhy: '', releases: [row, piReleases([{ stream: 'IOCC', releases: [], supported: [] }], span, months, '')[0]], releasesWhy: '' })))
  assert.match(body, /<td>Digital Platform<\/td><td class="num" data-value="2">2<\/td><td class="num" data-value="2">2<\/td><td class="num" data-value="1">1 \/ 1<\/td><td class="num" data-value="1">1 \/ 1<\/td><td class="num" data-value="0">0 \/ 0<\/td>/)
  assert.match(body, /<tfoot><tr><th scope="row">All streams<\/th><td class="num">2<\/td><td class="num">2<\/td><td class="num">1 \/ 1<\/td><td class="num">1 \/ 1<\/td><td class="num">0 \/ 0<\/td><td><\/td><\/tr><\/tfoot>/)
})

test('QV-58: a meeting saved while typed-in counts were used keeps its numbers and its mark (TC-QV-39)', () => {
  const saved = { stream: 'DP', releases: 4, why: '', supported: 6, months: [{ month: '2026-09', completed: 4, supported: 6, entered: true }], breakdown: { label: '', counts: [], unclassified: 0, why: '' } }
  assert.match(plainBody(releaseSlides(meetingOf({ span, spanWhy: '', releases: [saved], releasesWhy: '' }))), /4 \/ 6 <small class="muted">\(entered\)<\/small>/)
})

test('TC-PIR-338: the month of the 15th at the PI’s edges — a PI starting or ending on the 15th; each release in one PI only; Releases per Epic on the same data counts the same releases', () => {
  const first = { start: '2026-09-15', end: '2026-12-15' }, next = { start: '2026-12-16', end: '2027-03-15' }
  assert.deepEqual(piMonths(first), ['2026-09', '2026-10', '2026-11', '2026-12'], 'the 15th on the first and the last day: both months')
  assert.deepEqual(piMonths(next), ['2027-01', '2027-02', '2027-03'], 'December belongs to the PI holding its 15th')
  assert.deepEqual(piMonths({ start: '2026-09-16', end: '2026-12-14' }), ['2026-10', '2026-11'], 'one day off: the edge months are the neighbours’')
  const input = { stream: 'CP', releases: ['2026-08', '2026-09', '2026-12', '2027-01', '2027-03'].map((month, at) => ({ key: `r${at}`, release: '', name: `Release ${at}`, month })) }
  const count = (pi) => piReleases([input], { ...pi, sprints: [] }, piMonths(pi), '')[0]
  const list = (pi) => piReleaseList([input], pi, piMonths(pi)).map((entry) => entry.key)
  assert.equal(count(first).releases, 2)
  assert.equal(count(next).releases, 2)
  assert.deepEqual(list(first), ['r1', 'r2'], 'Releases per Epic: the same releases as Releases in the PI')
  assert.deepEqual(list(next), ['r3', 'r4'])
  assert.equal(list(first).filter((key) => list(next).includes(key)).length, 0, 'never in both PIs')
  // Without the PI's dates every figure is "—" with the reason, as before.
  assert.deepEqual(piReleases([input], undefined, [], 'No PI dates.')[0], { stream: 'CP', releases: null, why: 'No PI dates.', months: [] })
})

const doc = (id, title, approvalDate, areaPath = 'DHP\\Gateway') => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath, iterationPath: 'DHP\\Release 2.1', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', approvalDate })
const source = (connectionId, docs, fetchedAt = '2026-10-20T00:00:00Z') => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', ...(fetchedAt ? { fetchedAt } : {}), items: docs })
const withStorage = (run) => { const saved = globalThis.localStorage; globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }; try { return run() } finally { globalThis.localStorage = saved } }
const withStreams = (streams, run) => { setCustomStreams(streams); try { return run() } finally { setCustomStreams([]) } }

test('TC-PIR-339: Supported per stream — "—" with the reason for Content and a stream "Like DP", Windchill Supported = Completed, DP without data “—”', () => withStorage(() => withStreams([{ name: 'Platform', source: 'azure', rule: 'path', fuzzy: false, epics: [] }], () => {
  const state = { azureSources: [source('pl', [doc(1, 'Gateway Release Notes', '2026-10-05T10:00:00Z')]), source('ct', [doc(2, 'Label Set ABC v4', '2026-10-08T10:00:00Z', 'DHP\\Content')])],
    releaseSourceSettings: { countOverrides: { DP: { '2026-10': { completed: 2, supported: 3 } } } } }
  const profiles = [{ id: 'pl', reason: 'Platform', role: 'reference' }, { id: 'ct', reason: 'Content', role: 'reference' }]
  const [platform, content, dp] = meetingReleaseInputs(['Platform', 'Content', 'DP'], ['2026-10'], state, profiles, null)
  assert.equal(platform.noSupported, 'Counts releases only, no Supported (STR-03).')
  assert.equal(content.noSupported, 'One count of releases, no Supported (CMR-07).')
  const [contentRow] = piReleases([content], span, ['2026-10'], '')
  assert.deepEqual([contentRow.releases, contentRow.supported, contentRow.supportedWhy], [1, null, 'One count of releases, no Supported (CMR-07).'])
  // DP has no connection: “—” with the reason, also with counts typed in before (QV-58).
  assert.equal(dp.why, 'No Release Details data: not set up.')
  assert.deepEqual(meetingReleaseInputs(['DP'], ['2026-10', '2026-11'], state, profiles, null)[0], { stream: 'DP', why: 'No Release Details data: not set up.', releases: [] })
  // A Windchill stream: Supported = its Completed.
  const windchill = { stream: 'S&S IT', noClasses: true, sameSupported: true, releases: [{ key: 'w1', release: '1.6', name: 'Viewer', month: '2026-10' }, { key: 'w2', release: '1.7', name: 'Viewer', month: '2026-11' }] }
  const [wc] = piReleases([windchill], span, months, '')
  assert.deepEqual([wc.releases, wc.supported], [2, 2])
  assert.deepEqual(wc.months.map((entry) => entry.supported), wc.months.map((entry) => entry.completed))
})))

test('TC-PIR-340: the Releases in the PI slide — tiles, the chart and the table, the columns with the months and Product Owner, the total row, the note; an old snapshot; the .pptx table', async () => {
  const pi4 = { start: '2026-09-07', end: '2026-12-27', sprints: [] }
  const rows = piReleases([
    { stream: 'DP', releases: [{ key: 'a', release: '1.0', month: '2026-09' }, { key: 'b', release: '1.2.3.4', month: '2026-12' }], supported: [{ key: 's', name: 'A', release: '1.0', month: '2026-10' }], classify: (release) => release.split('.').length === 2 ? 'Major' : 'Minor' },
    { stream: 'CP', releases: [{ key: 'c', release: '', month: '2026-11' }], supported: [], classify: () => '' },
    { stream: 'Content', why: 'No Release Details data: not fetched yet.', releases: [] },
  ], pi4, piMonths(pi4), '')
  const meeting = { ...meetingOf({ span: pi4, spanWhy: '', releases: rows, releasesWhy: '' }), streamOwners: { DP: 'Rita Gomez' } }
  const slides = releaseSlides(meeting), body = plainBody(slides)
  assert.match(body, /<dt>Completed in the PI<\/dt><dd><strong>3<\/strong>[\s\S]*<dt>Supported in the PI<\/dt><dd><strong>1<\/strong>[\s\S]*<dt>Streams<\/dt><dd><strong>3<\/strong>/)
  assert.match(body, /aria-label="Completed releases per stream"/)
  assert.deepEqual([...body.matchAll(/data-col="\d+">([^<]+)/g)].map((found) => found[1]), ['Stream', 'Product Owner', 'Completed', 'Supported', 'Sep 2026', 'Oct 2026', 'Nov 2026', 'Dec 2026', 'Breakdown'])
  assert.match(body, /<th scope="row">All streams<\/th><td><\/td><td class="num">3<\/td><td class="num">1<\/td><td class="num">1 \/ 0<\/td><td class="num">0 \/ 1<\/td><td class="num">1 \/ 0<\/td><td class="num">1 \/ 0<\/td>/)
  assert.match(body, /a month whose 15th day is inside the PI’s dates/)
  assert.ok(body.includes(unnumberedNote), 'a release without a number: the note says why it is not classified')
  // An old snapshot (no months): its number as Completed, "—" for Supported and the months, with the reason.
  const old = plainBody(releaseSlides(meetingOf({ span, spanWhy: '', releases: [{ stream: 'DP', releases: 4, classes: [['Major', 4]], unclassified: 0, why: '', classWhy: '' }], releasesWhy: '' })))
  assert.match(old, /<td>Digital Platform<\/td><td class="num" data-value="4">4<\/td>(?:<td class="num" data-value="-1">—<\/td>){4}<td>Major 4<\/td>/)
  assert.ok(old.includes(`${oldReleasesWhy}</p>`), 'the reason in the note')
  assert.doesNotMatch(old, /undefined|NaN/)
  // The .pptx: a native table with every column; the chart not drawn.
  const full = { ...meeting, only: ['title', 'releases'] }
  const at = deckPlan(full).findIndex((entry) => entry.from === 'native' && entry.slide.kind === 'releases') + 1
  const files = await unzip((await buildMeetingPptx(full, null)).bytes)
  const xml = decoder.decode(files.get(`ppt/slides/slide${at}.xml`))
  assert.match(xml, /<a:tbl>/)
  const cells = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((found) => found[1]).join('|')
  assert.match(cells, /Stream\|Product Owner\|Completed\|Supported\|Sep 2026\|Oct 2026\|Nov 2026\|Dec 2026\|Breakdown/)
  assert.match(cells, /Digital Platform\|Rita Gomez\|2\|1\|1 \/ 0\|0 \/ 1\|0 \/ 0\|1 \/ 0\|Release Classification: Major 1 · Minor 1/)
  assert.doesNotMatch(xml, /<svg|<c:chart/)
})

test('STR-14: the long stream names in the narrowest Stream column (with Product Owner) — shown whole; a longer name is cut with the full name in its tooltip (TC-STR-15)', () => {
  const pi4 = { start: '2026-09-07', end: '2026-12-27', sprints: [] }, long = 'A custom stream with a forty character nm'.slice(0, 40)
  const rows = piReleases([...['DP', 'CP', 'IOCC', 'Content', long].map((stream) => ({ stream, releases: [{ key: stream, release: '1.0', month: '2026-09' }], supported: [], classify: () => 'Major' }))], pi4, piMonths(pi4), '')
  const body = releaseSlides({ ...meetingOf({ span: pi4, spanWhy: '', releases: rows, releasesWhy: '' }), streamOwners: { DP: 'Rita Gomez' } }).map((slide) => slide.body).join('')
  for (const shown of ['Digital Platform', 'Clinical Platform', 'Interoperability']) {
    assert.match(body, new RegExp(`<td><div class="c l\\d">${shown}</div></td>`), `${shown}: whole, not cut (no tooltip needed)`)
    assert.match(body, new RegExp(`<text[^>]*class="label">${shown}<title>${shown}</title></text>`), `${shown}: the bar's label whole, with its tooltip`)
  }
  assert.match(body, new RegExp(`<td><div class="c l\\d" title="${long}">${long}</div></td>`), 'a name that does not fit is cut (CSS line clamp) with the full name in the tooltip')
  assert.match(body, /<dd><strong>5<\/strong><small class="c l2" title="Digital Platform, Clinical Platform, Interoperability, Content \/ Model Releases, [^"]*">Digital Platform, /, 'the Streams tile lists the shown names, cut after two lines with all of them in the tooltip')
})

test('TC-PIR-341: each stream’s breakdown by its own category — Release Classification, Type of Release (IOCC, "Like IOCC"), Tool Validations by count only ("—"), the unnumbered "not classified", Windchill "—", no list', () => withStreams([{ name: 'Ops', source: 'azure', rule: 'iocc', fuzzy: false, epics: [] }, { name: 'Rigs', source: 'azure', rule: 'tool', fuzzy: false, epics: [] }], () => {
  const state = { azureSources: [source('op', [doc(1, 'Gateway Release Notes', '2026-10-05T10:00:00Z')]), source('rg', [doc(2, 'Gateway Release Notes', '2026-10-05T10:00:00Z')])] }
  const profiles = [{ id: 'op', reason: 'Ops', role: 'reference' }, { id: 'rg', reason: 'Rigs', role: 'reference' }]
  const [ops, rigs] = meetingReleaseInputs(['Ops', 'Rigs'], ['2026-10'], state, profiles, null)
  assert.equal(ops.byType, true, 'a stream "Like IOCC": by Type of Release')
  assert.equal(rigs.noClasses, true, 'counted like Tool Validations: one count, no split'); assert.equal(rigs.classWhy, undefined)
  assert.equal(rigs.classify, undefined)
  const hostile = '<b>Software</b>'
  const rows = piReleases([
    { stream: 'IOCC', byType: true, releases: [{ key: '1', release: '', type: hostile, month: '2026-10' }, { key: '2', release: '', type: hostile, month: '2026-10' }, { key: '3', release: '', type: 'Service', month: '2026-11' }, { key: '4', release: '', month: '2026-11' }] },
    { stream: 'DP', releases: [{ key: 'a', release: '2.0', month: '2026-10' }, { key: 'b', release: '2.0', month: '2026-10' }, { key: 'c', release: '2.1', month: '2026-10' }, { key: 'd', release: 'none', month: '2026-10' }], classify: (release) => ({ '2.0': 'Major', '2.1': 'Minor' })[release] ?? '' },
    { ...rigs, releases: [{ key: 't', release: '', month: '2026-10' }] },
    { stream: 'S&S IT', noClasses: true, sameSupported: true, releases: [{ key: 'w', release: '1.0', month: '2026-10' }] },
    { stream: 'Platform', classWhy: 'No Epic of Platform has a Release Classification list (Admin → Feature setup).', releases: [{ key: 'p', release: '1.0', month: '2026-10' }] },
  ], span, months, '')
  const body = plainBody(releaseSlides(meetingOf({ span, spanWhy: '', releases: rows, releasesWhy: '' })))
  const cell = (stream) => new RegExp(`<td>${stream}</td>[\\s\\S]*?<td>([^<]*)</td></tr>`).exec(body)[1]
  assert.equal(cell('Interoperability'), 'Type of Release: &lt;b&gt;Software&lt;/b&gt; 2 · Service 1 · no type 1', 'by count then name; escaped')
  assert.equal(cell('Digital Platform'), 'Release Classification: Major 2 · Minor 1 · not classified 1')
  assert.equal(cell('Rigs'), '—', 'one count, no split and no note')
  // A meeting built before the split was dropped still holds its reason: shown as "—" too.
  const older = plainBody(releaseSlides(meetingOf({ span, spanWhy: '', releases: rows.map((row) => row.stream === 'Rigs' ? { ...row, breakdown: { ...row.breakdown, why: 'Periodic Review / New Validation: where these values are kept is not known yet.' } } : row), releasesWhy: '' })))
  assert.doesNotMatch(older, /Periodic Review/)
  assert.equal(cell('Service Platform'), '—', 'Windchill: "—" with no note (S&S IT shown as Service Platform, STR-15)')
  assert.equal(cell('Platform'), '— (No Epic of Platform has a Release Classification list (Admin → Feature setup).)')
  assert.doesNotMatch(body, /<b>Software/)
}))

// ---- C: Topics for discussion ----
const reviewOf = (show, learnings, struggles, remarks = '', extra = {}) => ({ show, learnings, struggles, remarks, author: 'Someone Else', date: '01 Nov 2026', from: 'Headings', fields: [], text: '', ...extra })
const topicFeature = (id, assignedTo, review, status = 'reviewed') => ({ id, title: `Feature ${id}`, epic: 'Tools', epicId: 100, assignedTo, state: 'Active', status, ...(review ? { review } : {}) })
const rowsOf = (slides) => slides.flatMap((slide) => [...plainBody([slide]).matchAll(/<tr(?: class="([\w-]*)")?><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((found) => `${slide.title.replace(/ \(\d+ of \d+\)$/, '')} | ${found[1] ?? 'remark'} | ${found[2]} | ${found[3]}`))

test('TC-PIR-342: Topics takes only the advice meaning Discuss during Meeting — a renamed built-in value counts; Learnings-only, Struggles-only, offline, none and not reviewed do not', () => {
  const features = [
    topicFeature(501, 'Ana Silva', reviewOf('both', 'both point', '')),
    topicFeature(502, 'Ana Silva', reviewOf(undefined, 'renamed point', '', '', { reviewMode: 'Talk it through', show: 'both' })),
    topicFeature(503, 'Ana Silva', reviewOf('learnings', 'learnings only', 'hidden')),
    topicFeature(504, 'Ana Silva', reviewOf('struggles', 'hidden', 'struggles only')),
    topicFeature(505, 'Ana Silva', reviewOf('none', 'offline', 'offline')),
    topicFeature(506, 'Ana Silva', reviewOf(undefined, 'no advice', 'no advice')),
    topicFeature(507, 'Ana Silva', reviewOf('both', 'not reviewed', ''), 'none'),
    topicFeature(508, 'Ana Silva', reviewOf(undefined, 'words', '', '', { reviewMode: 'Discuss during Meeting' })),
  ]
  // PIR-246 as changed by PIR-281: the advice that shows the Learnings, the Struggles or both — a Feature's Learnings only
  // when its advice shows them (503: its Struggles "hidden" stay out), its Struggles likewise (504); Review Offline (505),
  // no advice (506) and not reviewed (507) stay out.
  assert.deepEqual(rowsOf(topicSlides({ pi: 'PI 26.4', features })), ['Ana Silva | tone-learnings | both point | #501 Feature 501', 'Ana Silva | tone-learnings | renamed point | #502 Feature 502', 'Ana Silva | tone-learnings | learnings only | #503 Feature 503', 'Ana Silva | tone-learnings | words | #508 Feature 508', 'Ana Silva | tone-struggles | struggles only | #504 Feature 504'])
  assert.equal(noTopicsText, 'No point was raised in a review whose advice shows Learnings or Struggles.')
  // None left: the sentence, still one slide of the kind.
  assert.deepEqual(topicSlides({ pi: 'PI 26.4', features: features.slice(4, 7) }).map((slide) => [slide.kind, slide.title, slide.body.includes(noTopicsText.replace('“', '&ldquo;')) || slide.body.includes(noTopicsText)]), [['topics', 'Topics for discussion', true]])
})

test('TC-PIR-343: Topics — one page per person in name order, grouped as Learnings and Struggles per person with the Additional Remarks, nothing cut, "(n of N)", every point once, escaped, one arrangement item', () => {
  const many = Array.from({ length: 40 }, (_, at) => `distinct point number ${at + 1} about rig ${at * 7} and fixtures`).join('\n')
  const features = [
    topicFeature(601, 'Ken Ito', reviewOf('both', 'book the rig early\n<script>alert(1)</script>', 'vendor late', 'order spares\nNone')),
    topicFeature(602, 'Ken Ito', reviewOf('both', 'Book the rig early.', 'vendor late', '')),
    topicFeature(603, 'Ana Silva', reviewOf('both', many, 'one struggle', 'one remark')),
    topicFeature(604, '', reviewOf('both', 'nobody’s point', '')),
  ]
  const slides = topicSlides({ pi: 'PI 26.4', features })
  const people = [...new Set(slides.map((slide) => slide.title.replace(/ \(\d+ of \d+\)$/, '')))]
  assert.deepEqual(people, ['Ana Silva', 'Ken Ito', 'Unassigned'], 'name order, Unassigned last')
  assert.deepEqual([...new Set(slides.map((slide) => slide.eyebrow))], ['TOPICS FOR DISCUSSION · 1 OF 3', 'TOPICS FOR DISCUSSION · 2 OF 3', 'TOPICS FOR DISCUSSION · 3 OF 3'])
  const ana = slides.filter((slide) => slide.title.startsWith('Ana Silva'))
  assert.ok(ana.length >= 2, 'a long table runs on')
  assert.deepEqual(ana.map((slide) => slide.title), ana.map((_, at) => `Ana Silva (${at + 1} of ${ana.length})`))
  assert.match(plainBody([ana[1]]), /colspan="2">Learnings <small>\(continued\)<\/small>/)
  const rows = rowsOf(slides)
  // Every point once: Ana's 40 Learnings and her Struggle; Ken's same points joined with both titles; "None" left out.
  // PIR-247 as changed by PIR-281: no Additional Remarks.
  for (let at = 1; at <= 40; at += 1) assert.equal(rows.filter((row) => row.includes(`distinct point number ${at} about`)).length, 1, `point ${at}`)
  assert.equal(rows.length, 40 + 1 + 3 + 1)
  assert.deepEqual(rows.filter((row) => row.startsWith('Ken Ito')), [
    'Ken Ito | tone-learnings | book the rig early | #601 Feature 601, #602 Feature 602',
    'Ken Ito | tone-learnings | &lt;script&gt;alert(1)&lt;/script&gt; | #601 Feature 601',
    'Ken Ito | tone-struggles | vendor late | #601 Feature 601, #602 Feature 602',
  ])
  assert.ok(slides.every((slide) => !/Raised by|<script>/.test(slide.body)))
  assert.ok(slides.every((slide) => !/Additional Remarks|order spares|one remark/.test(slide.body)), 'the Additional Remarks are never on the slide')
  // One item in Conduct's arrangement (PIR-183), as before.
  assert.deepEqual([...new Set(slides.map((slide) => slide.item))], ['slide:topics for discussion'])
  const shown = meetingSlides({ pi: 'PI 26.4', builtAt: '', builtBy: '', start: '2026-09-01', features, settings: defaultMeetingSettings() }).filter((slide) => slide.kind === 'topics')
  assert.equal(shown.length, slides.length)
})
