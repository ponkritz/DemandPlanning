import test from 'node:test'
import assert from 'node:assert/strict'
import { meetingReleaseInputs, meetingStreamEpics } from '../src/piMeetingSources.ts'
import { setCustomStreams, setModelReleaseFilter } from '../src/streams.ts'
import { piMonths, piReleases, piReleaseList } from '../src/piMeetingData.ts'
import { windchillLinesOf } from '../src/cumulativeReleases.ts'
import { completedCount, defaultStreamReleases } from '../src/releaseOverview.ts'
import { releaseSlides } from '../src/piMeetingExec.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// PIR-54, PIR-57, PIR-161 (PM-31; TC-PIR-243): where the PI Review Meeting's releases and long-running Features come from —
// each branch of src/piMeetingSources.ts on its own with a fake stream state. Synthetic data only: a custom stream
// "Platform" (its own Epics #120 and Audits #110) with a fetched query, an IOCC connection not fetched yet, DP and Content
// without a connection, the Windchill stream S&S IT and a stream no longer set up.
const doc = (id, title, approvalDate) => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath: 'DHP\\Gateway', iterationPath: 'DHP\\Release 2.1', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', approvalDate })
const source = (connectionId, items, fetchedAt = '2026-10-20T00:00:00Z') => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', ...(fetchedAt ? { fetchedAt } : {}), items })
const profiles = [{ id: 'pl', reason: 'Platform', role: 'reference' }, { id: 'io', reason: 'IOCC', role: 'reference' }]
const settings = { featureEpics: { dp: [100, 110], IOCC: [110] } }
const state = { azureSources: [source('pl', [doc(1, 'Gateway Release Notes', '2026-10-05T10:00:00Z'), doc(2, 'Gateway Release Plan', '2026-11-03T10:00:00Z')]), source('io', [], '')], releaseSourceSettings: settings }
// The Epic setup: Audits #110 has a Release Classification list (x.y → Release, x.y.z → MLD); #120 has none.
const epicFile = { schema: 1, kind: 'epic-setup', lists: [{ id: 'rc', name: 'RC', values: ['Release', 'MLD'] }], epics: [{ epicId: 110, epicTitle: 'Audits', fields: [{ label: 'Release Classification', type: 'list', list: 'rc', ifEmpty: 'block', into: 'description', classRules: [{ value: 'Release', parts: ['x.0', 'x.y'] }, { value: 'MLD', parts: ['x.y.z'] }] }] }] }
const withPlatform = (run) => { setCustomStreams([{ name: 'Platform', source: 'azure', rule: 'path', fuzzy: false, epics: [120, 110] }]); try { return run() } finally { setCustomStreams([]) } }

test('PIR-54, PIR-57, PIR-243 (PM-31): the months of the PI by the month of the 15th — over a year end, a one-day PI, a PI inside one month (TC-PIR-243)', () => {
  // PIR-243 (changed 13 Dec 2026): the releases are read for the months of the PI only — each month whose 15th day is
  // inside the PI's dates (piMonths), not every month touching it.
  assert.deepEqual(piMonths({ start: '2026-11-20', end: '2027-01-10' }), ['2026-12'])
  assert.deepEqual(piMonths({ start: '2026-12-31', end: '2026-12-31' }), [], 'a one-day PI without a 15th: none')
  assert.deepEqual(piMonths({ start: '2026-09-07', end: '2026-09-30' }), ['2026-09'])
  assert.deepEqual(piMonths({ start: '2026-01-31', end: '2026-03-01' }), ['2026-02'], 'the 31st does not skip February')
  assert.deepEqual(piMonths({ start: '2026-10-01', end: '2026-09-30' }), [], 'an end before the start: none')
})

test('PIR-57, PIR-161 (PM-31): the Epics of each ticked stream — a mapped stream its mapping (any letter case), a custom stream its own Epics, an unmapped or unknown stream none (TC-PIR-243)', () => withPlatform(() => {
  assert.deepEqual(meetingStreamEpics(['DP', 'iocc', 'Platform', 'CP', 'Gone'], settings), { DP: [100, 110], iocc: [110], Platform: [120, 110], CP: [], Gone: [] })
  assert.deepEqual(meetingStreamEpics(['DP'], undefined), { DP: [] }, 'no settings: no mapping')
  assert.deepEqual(meetingStreamEpics([], settings), {})
}))

test('PIR-54, PIR-161 (PM-31): the release inputs per ticked stream — no longer set up, Windchill, no connection, not fetched, fetched with and without a Release Classification (TC-PIR-243)', () => withPlatform(() => {
  const inputs = meetingReleaseInputs(['Gone', 'S&S IT', 'DP', 'Content', 'IOCC', 'Platform'], ['2026-10'], state, profiles, epicFile)
  const by = Object.fromEntries(inputs.map((entry) => [entry.stream, entry]))
  assert.deepEqual(inputs.map((entry) => entry.stream), ['Gone', 'S&S IT', 'DP', 'Content', 'IOCC', 'Platform'], 'one input per ticked stream, in their order')
  assert.deepEqual(by.Gone, { stream: 'Gone', why: 'This stream is no longer set up (Admin → Streams).', releases: [] })
  // PIR-208: without the Windchill exports given, S&S IT says so (TC-PIR-286 covers the exports themselves).
  assert.deepEqual(by['S&S IT'], { stream: 'S&S IT', why: 'The Windchill exports were not given to this meeting.', releases: [] })
  // DP and IOCC say what Release Details says (their noData); Content, without that, why there is no data.
  assert.deepEqual(by.DP, { stream: 'DP', why: 'No Release Details data: not set up.', releases: [] })
  assert.deepEqual(by.Content, { stream: 'Content', why: 'No Release Details data: no connection is set up for it.', releases: [] })
  assert.deepEqual(by.IOCC, { stream: 'IOCC', why: 'No Release Details data: not fetched yet.', releases: [] })
  // Platform: fetched; its release with its month (PIR-243: the month decides, not the date); classified by the first of its Epics that has a Release
  // Classification list (#110 — #120 has none).
  const platform = by.Platform
  assert.equal(platform.why, undefined)
  assert.deepEqual(platform.releases, [{ key: '|gateway|2.1', release: '2.1', name: 'Gateway', documents: 1, month: '2026-10' }])
  assert.deepEqual(platform.supported, [])
  assert.equal(platform.classWhy, undefined)
  assert.equal(platform.classify('2.1'), 'Release')
  assert.equal(platform.classify('2.1.3'), 'MLD')
  // Two months: the releases of each month, each with its own month.
  assert.deepEqual(meetingReleaseInputs(['Platform'], ['2026-10', '2026-11'], state, profiles, epicFile)[0].releases.map((entry) => [entry.month, entry.name]), [['2026-10', 'Gateway'], ['2026-11', 'Gateway']])
  // No Epic of the stream with a Release Classification: said so, nothing classified.
  const unclassified = meetingReleaseInputs(['Platform'], ['2026-10'], state, profiles, null)[0]
  assert.equal(unclassified.classify, undefined)
  assert.equal(unclassified.classWhy, 'No Epic of Platform has a Release Classification list (Admin → Feature setup).')
  assert.equal(unclassified.releases.length, 1, 'the releases are still listed')
  // The stream's query not fetched yet: no releases, the reason instead.
  const partly = { ...state, azureSources: [source('pl', state.azureSources[0].items, '')] }
  assert.deepEqual(meetingReleaseInputs(['Platform'], ['2026-10', '2026-11'], partly, profiles, epicFile)[0], { stream: 'Platform', why: 'No Release Details data: not fetched yet.', releases: [] })
}))

// PIR-208…PIR-210: the Windchill streams and Content / Model Releases in Releases in the PI. Synthetic data only: a PI
// from 20 Sep to 10 Dec 2026 — the months touching it are Sep…Dec, its months (the 15th inside its dates, PIR-55) Oct and
// Nov; an S&S IT export, two ECP exports and placeholder group / model folders.
const wcColumns = ['Name', 'Location', 'Last Modified']
const wcRow = (Name, Location, date) => ({ Name, Location, 'Last Modified': date })
const piSpan = { start: '2026-09-20', end: '2026-12-10' }
const touching = piMonths(piSpan)
const snsRows = [
  wcRow('Plan', '/Products/Remote Viewer 1.6/DHF', '2026-10-02'),
  wcRow('Report', '/Products/Remote Viewer 1.6/DHF', '2026-11-03'),
  wcRow('SRS', '/Products/Remote Viewer 1.7/DHF', '2026-11-20'),
  wcRow('Early', '/Products/Service Tool 3.1/DHF', '2026-09-25'),
  wcRow('Late', '/Products/Service Tool 3.2/DHF', '2026-12-05'),
  wcRow('Model plan', '/Products/GRP-A/Model X/1.0/DHF', '2026-10-10'),
  wcRow('Model report', '/Products/GRP-A/Model X/1.0/DHF', '2026-11-12'),
  wcRow('Model index', '/Products/GRP-B/Model Y', '2026-11-14'),
]
const wcView = (id, name, extra = {}) => ({ id, name, exportFile: `${id}.csv`, columns: wcColumns, ...extra })
const wcSource = (viewId, name, rows) => ({ viewId, name, fetchedAt: '2026-12-01T00:00:00Z', query: `file:${viewId}.csv`, columns: wcColumns, rows })
const ecp1 = [wcRow('Plan', '/Projects/PJ-1001 Alpha/DHF', '2026-10-05')]
const ecp2 = [wcRow('Plan', '/Projects/PJ-1001 Alpha/DHF', '2026-11-05'), wcRow('Spec', '/Projects/PJ-2002 Beta/DHF', '2026-10-06'), wcRow('Spec', '/Projects/PJ-3003 Gamma/DHF', '2026-12-02')]
const sources = [wcSource('w1', 'S&S IT', snsRows), wcSource('e1', 'ECP - Type 1', ecp1), wcSource('e2', 'ECP - Type 2', ecp2)]
const windchill = { views: [wcView('w1', 'S&S IT'), wcView('e1', 'ECP - Type 1', { logic: 'ecp' }), wcView('e2', 'ECP - Type 2', { logic: 'ecp' })], sources }
const modelSettings = { modelReleases: { level: 2, folders: ['GRP-A', 'GRP-B'] } }
const counted = (input) => piReleases([input], piSpan, piMonths(piSpan), '')[0]
// The Pulse Check lines of the PI's months, each release once (the labels windchillSupported gives).
const pulseUnion = (name) => new Set(piMonths(piSpan).flatMap((month) => windchillLinesOf(windchill, month).filter((line) => line.name.startsWith(name)).flatMap((line) => line.releases.map((label) => `${line.name}|${label}`)))).size

test('PIR-208: a Windchill stream counts its releases over the PI’s months, each once — as Pulse Check counts each month; ECP every export (TC-PIR-285)', () => {
  assert.deepEqual(piMonths(piSpan), ['2026-10', '2026-11'], 'the boundary months Sep and Dec are not the PI’s (their 15th is outside its dates)')
  const [sns, ecp] = meetingReleaseInputs(['S&S IT', 'ECP'], touching, { azureSources: [] }, [], null, windchill)
  assert.equal(sns.why, undefined)
  assert.equal(sns.noClasses, true)
  // Remote Viewer 1.6 has documents in Oct and Nov: one release; Service Tool 3.1 (Sep) and 3.2 (Dec) are in boundary
  // months; without a folder filter the model folders are S&S IT releases too (Model X 1.0; Model Y has no number).
  const sitCount = counted(sns)
  assert.equal(sitCount.releases, 3)
  assert.equal(sitCount.releases, pulseUnion('S&S IT'), 'the union of Pulse Check’s S&S IT lines of the PI’s months')
  assert.deepEqual(sns.releases.filter((entry) => entry.month === '2026-10').map((entry) => [entry.name, entry.release]).sort(), [['Model X', '1.0'], ['Remote Viewer', '1.6']], 'name and number apart, by month')
  assert.equal(sns.releases.some((entry) => entry.date), false, 'a Windchill release has no date: its month decides')
  // ECP: PJ-1001 is in both exports (once per export), PJ-2002 in October, PJ-3003 in December (a boundary month).
  assert.equal(counted(ecp).releases, 3)
  assert.equal(counted(ecp).releases, pulseUnion('ECP'))
  // Releases per Epic (PIR-161) lists them as Completed releases of their stream by name and number.
  const list = piReleaseList([sns], piSpan, piMonths(piSpan))
  assert.deepEqual(list.map((entry) => [entry.name, entry.release, entry.status, entry.documents]).sort(), [['Model X', '1.0', 'Completed', null], ['Remote Viewer', '1.6', 'Completed', null], ['Remote Viewer', '1.7', 'Completed', null]])
})

test('PIR-208: a Windchill stream without an imported export says why instead of a count (TC-PIR-286)', () => {
  const none = { views: [], sources: [] }
  assert.deepEqual(meetingReleaseInputs(['S&S IT'], touching, { azureSources: [] }, [], null, none)[0], { stream: 'S&S IT', why: 'No Windchill export imported for Service Platform (Release Details → Service Platform).', releases: [] })
  const notImported = { views: [wcView('w1', 'S&S IT')], sources: [] }
  assert.match(meetingReleaseInputs(['S&S IT'], touching, { azureSources: [] }, [], null, notImported)[0].why, /^No Windchill export imported for Service Platform/)
  assert.match(meetingReleaseInputs(['ECP'], touching, { azureSources: [] }, [], null, none)[0].why, /^No Windchill export imported for IEN \(Capabilities\)/)
  assert.equal(meetingReleaseInputs(['S&S IT'], touching, { azureSources: [] }, [], null)[0].why, 'The Windchill exports were not given to this meeting.')
  const row = counted(meetingReleaseInputs(['S&S IT'], touching, { azureSources: [] }, [], null, none)[0])
  assert.deepEqual([row.releases, row.why], [null, 'No Windchill export imported for Service Platform (Release Details → Service Platform).'])
})

test('PIR-209: Content counts the releases of its Content / Model Releases page over the PI; S&S IT leaves the matched documents out, one count per document (TC-PIR-287)', () => {
  const doc2 = (id, title, approvalDate) => ({ ...doc(id, title, approvalDate), areaPath: 'DHP\\Content' })
  const contentProfiles = [{ id: 'ct', reason: 'Content', role: 'reference' }]
  const state = { azureSources: [source('ct', [doc2(1, 'Label Set ABC v4', '2026-10-08T10:00:00Z'), doc2(2, 'Label Set DEF v1', '2026-09-22T10:00:00Z')], '2026-12-01T00:00:00Z')], releaseSourceSettings: modelSettings, windchillSources: sources }
  setModelReleaseFilter({ level: 2, folders: ['GRP-A', 'GRP-B'] })
  // Content is a bulk-creation stream: its own bulk Epic is read from this browser's storage (none here).
  const saved = globalThis.localStorage
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  try {
    const [content, sns] = meetingReleaseInputs(['Content', 'S&S IT'], touching, state, contentProfiles, null, windchill)
    // The page's releases of each PI month (its Azure DevOps releases by their date, its model releases by month), each once.
    const page = piMonths(piSpan).map((month) => defaultStreamReleases(state, contentProfiles, month).find((stream) => stream.name === 'Content'))
    const pageModels = new Set(page.flatMap((stream) => stream.releases.slice(stream.models.azure).map((entry) => `${entry.name}|${entry.release}`)))
    assert.deepEqual([...pageModels].sort(), ['Model X|1.0', 'Model Y|'], 'Model X 1.0 in Oct and Nov: one release; Model Y in Nov')
    assert.deepEqual(page.map(completedCount), [2, 2], 'the page: Oct — Label Set ABC v4, Model X 1.0; Nov — Model X 1.0, Model Y')
    const meetingModels = new Set(content.releases.filter((entry) => entry.key.startsWith('model|') && piMonths(piSpan).includes(entry.month)).map((entry) => `${entry.name}|${entry.release}`))
    assert.deepEqual([...meetingModels].sort(), [...pageModels].sort(), 'the meeting’s model releases are the page’s')
    // Azure DevOps: Label Set ABC v4 (8 Oct); DEF v1 (22 Sep) is in September, not a month of the PI (PIR-243).
    assert.equal(counted(content).releases, 3, 'Label Set ABC v4, Model X 1.0, Model Y — each once')
    assert.equal(content.releases.filter((entry) => entry.key.startsWith('model|')).every((entry) => !entry.date), true, 'model releases go by their month')
    // S&S IT: Remote Viewer 1.6 and 1.7 only — the model folders' documents are Content’s (CMR-11).
    assert.equal(counted(sns).releases, 2)
    assert.equal(counted(sns).releases, pulseUnion('S&S IT'), 'as Pulse Check’s S&S IT line')
    // Content without its Azure DevOps connection still counts its model releases, as its page does (CMR-09).
    const unconnected = meetingReleaseInputs(['Content'], touching, { ...state, azureSources: [] }, [], null, windchill)[0]
    assert.deepEqual([unconnected.why, counted(unconnected).releases], [undefined, 2])
    // Without the S&S IT export: the reason, as before.
    assert.match(meetingReleaseInputs(['Content'], touching, { ...state, azureSources: [], windchillSources: [] }, [], null, windchill)[0].why, /No Release Details data/)
  } finally { setModelReleaseFilter(undefined); globalThis.localStorage = saved }
})

test('PIR-210: a Windchill row’s Release Classification is "—" without a note; the Azure DevOps streams keep theirs (TC-PIR-288)', () => withPlatform(() => {
  const [sns, platform, unclassified] = [
    meetingReleaseInputs(['S&S IT'], touching, { azureSources: [] }, [], null, windchill)[0],
    meetingReleaseInputs(['Platform'], ['2026-10'], state, profiles, epicFile)[0],
    meetingReleaseInputs(['Platform'], ['2026-10'], state, profiles, null)[0],
  ]
  // PIR-244, PIR-248 (changed 13 Dec 2026): a Windchill stream's Supported are its Completed; no breakdown and no note.
  assert.deepEqual(counted(sns), { stream: 'S&S IT', releases: 3, why: '', supported: 3, months: [{ month: '2026-10', completed: 2, supported: 2 }, { month: '2026-11', completed: 1, supported: 1 }], breakdown: { label: '', counts: [], unclassified: 0, why: '' } })
  const span = { start: '2026-09-07', end: '2026-11-29' }
  // Platform (a custom stream "Like DP"): no Supported count, with the reason; its Release Classification kept.
  assert.deepEqual(piReleases([platform], span, piMonths(span), '')[0], { stream: 'Platform', releases: 1, why: '', supported: null, supportedWhy: 'Counts releases only, no Supported (STR-03).', months: [{ month: '2026-09', completed: 0, supported: null }, { month: '2026-10', completed: 1, supported: null }, { month: '2026-11', completed: 0, supported: null }], breakdown: { label: 'Release Classification', counts: [['Release', 1]], unclassified: 0, why: '' } })
  assert.match(piReleases([unclassified], span, piMonths(span), '')[0].breakdown.why, /No Epic of Platform has a Release Classification list/, 'unchanged')
  const releases = [counted(sns), piReleases([platform], span, piMonths(span), '')[0]]
  const meeting = { pi: 'PI 26.4', builtAt: '', builtBy: '', start: '2026-09-01', features: [], settings: defaultMeetingSettings(), exec: { span, spanWhy: '', releases, releasesWhy: '' } }
  const body = releaseSlides(meeting).map((slide) => slide.body).join('').replace(/<div class="c l\d+">([^<]*)<\/div>/g, '$1')
  assert.match(body, /<td[^>]*>Service Platform<\/td><td class="num" data-value="3">3<\/td><td class="num" data-value="3">3<\/td>(?:<td class="num"[^>]*>[^<]*<\/td>){3}<td[^>]*>—<\/td>/, 'S&S IT: 3, "—" with no note')
  assert.match(body, /<td[^>]*>Platform<\/td><td class="num" data-value="1">1<\/td><td class="num" data-value="-1">(?:<div[^>]*>)?— Counts releases only, no Supported \(STR-03\)\.(?:<\/div>)?<\/td><td class="num" data-value="0">0 \/ —<\/td><td class="num" data-value="1">1 \/ —<\/td><td class="num" data-value="0">0 \/ —<\/td><td[^>]*>Release Classification: Release 1<\/td>/)
  assert.match(body, /a month whose 15th day is inside the PI’s dates/, 'the note says which month a release counts in')
}))
