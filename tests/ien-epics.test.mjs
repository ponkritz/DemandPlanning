import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { epicsText, ienEpicStream, ienFeatures, ienMonth, ienSourceNote, ienSourceSummary, ienWindchillNumbers, projectNumber, pulseWindchill, withIenStream } from '../src/ienEpics.ts'
import { ienPulseSetting, normalizeIenPulseSettings, normalizeReleaseSourceSettings, withIenPulseSettings } from '../src/releaseSettings.ts'
import { applyPlanningData, planningData } from '../src/gitStorage.ts'
import { defaultStreamReleases, releaseDetailOf } from '../src/releaseOverview.ts'
import { cumulativeYear, monthCounts, windchillLinesOf } from '../src/cumulativeReleases.ts'
import { periodComparison, periodEntries, periodStreams } from '../src/pulsePeriods.ts'
import { monthReleaseRows, periodReleaseRows, supportedLinesOf } from '../src/pulseReleaseRows.ts'
import { monthlyOnce } from '../src/pulseYoy.ts'
import { pulseWorkbookData } from '../src/pulseWorkbook.ts'

// STR-32…STR-36 (TC-STR-32…TC-STR-36): Pulse Check counts IEN (Capabilities) — the built-in stream ECP — from its
// Windchill exports (default), from the Features under chosen Epics, or from both; one count in every place Pulse Check
// counts streams. Synthetic data only: a board of three Epics and their Features, and the S&S IT and ECP Windchill exports
// of tests/pulse-release-rows.test.mjs.
const base = { assignedTo: '', iterationPath: 'QMS', tags: '', organization: 'o', project: 'p', areaPath: 'QMS', syncedAt: '2026-12-01T08:00:00Z' }
const item = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, state: 'Closed', url: `https://example.invalid/${id}`, ...extra })
const items = [
  item(10, 'Epic', 'IEN Alpha programme', { state: 'Active' }), item(11, 'Epic', 'Other work', { state: 'Active' }), item(12, 'Epic', 'IEN Beta', { state: 'Active' }),
  item(101, 'Feature', 'PJ-77 Lab Automation', { parentId: 10, closedDate: '2026-10-08T10:00:00Z' }),
  item(102, 'Feature', 'Imaging cart', { parentId: 10, closedDate: '2026-11-03T10:00:00Z' }),
  // The same title under another chosen Epic: two releases.
  item(103, 'Feature', 'Imaging cart', { parentId: 12, closedDate: '2026-11-20T10:00:00Z' }),
  item(104, 'Feature', 'Draft', { parentId: 10, state: 'Active' }),
  item(105, 'Feature', 'Dropped', { parentId: 10, state: 'Removed', closedDate: '2026-10-10T10:00:00Z' }),
  item(106, 'Feature', 'Other feature', { parentId: 11, closedDate: '2026-10-09T10:00:00Z' }),
  item(107, 'User Story', 'A story', { parentId: 101, closedDate: '2026-10-09T10:00:00Z' }),
  item(108, 'Feature', '123456 Patient Monitor Upgrade', { parentId: 10, closedDate: '2026-12-02T10:00:00Z' }),
  // A finished Feature without a Closed Date counts by its last change (closedOn, as Work closed and opened).
  item(109, 'Feature', 'Done without date', { parentId: 12, changedDate: '2026-10-30T10:00:00Z' }),
  // A Feature under a Feature under Epic 12: it counts under Epic 12.
  item(110, 'Feature', 'Nested feature', { parentId: 103, closedDate: '2026-12-05T10:00:00Z' }),
]
const columns = ['Name', 'Location', 'Last Modified']
const row = (Name, Location, date) => ({ Name, Location, 'Last Modified': date })
const snsRows = [row('Report', '/Products/Remote Diagnostics/1.6/DHF', '2026-10-02'), row('SRS', '/Products/Remote Diagnostics/1.7/DHF', '2026-11-03')]
const ecpRows = [row('Charter', 'Projects/123456 Patient Monitor Upgrade/Design Phase', '2026-10-07'), row('Plan', 'Projects/PJ-77 Lab Automation/DHF', '2026-11-12')]
const windchillNamed = (name) => ({
  views: [{ id: 'w1', name: 'S&S IT', exportFile: 'sns.csv', columns }, { id: 'w2', name, exportFile: 'ecp.csv', columns }],
  sources: [{ viewId: 'w1', name: 'S&S IT', fetchedAt: '2026-11-18T09:00:00Z', query: 'file:sns.csv', columns, rows: snsRows }, { viewId: 'w2', name, fetchedAt: '2026-11-19T09:00:00Z', query: 'file:ecp.csv', columns, rows: ecpRows }],
})
const windchill = windchillNamed('ECP')
const state = {}
const noProfiles = []
const months = ['2026-10', '2026-11', '2026-12']
const input = (source, epics = [10, 12], wc = windchill) => ({ source, epics, items, windchill: wc, fetchedAt: '2026-12-01T08:00:00Z' })

// Everything Pulse Check counts, as the page wires it (streamsAt, counting): the period table, the Counted releases
// rows, the Year chart's months, the cumulative year and the workbook.
function everywhere(ien, wc = windchill) {
  const counting = pulseWindchill(wc, ien.source)
  const streamsAt = (month) => withIenStream(defaultStreamReleases(state, noProfiles, month), ien, month)
  const perMonth = months.map((month) => streamsAt(month)), lines = months.map((month) => windchillLinesOf(counting, month))
  const table = periodComparison(periodStreams(perMonth, lines), [])
  const rows = periodReleaseRows(months, perMonth, counting)
  const entries = periodEntries(perMonth, lines)
  const isEcp = (name) => name === 'ECP' || name.startsWith('ECP ')
  const ecpTable = table.filter((entry) => isEcp(entry.name)).reduce((sum, entry) => sum + entry.releases, 0)
  const ecpRows = rows.filter((entry) => isEcp(entry.stream) && entry.kind === 'Completed')
  const monthly = monthlyOnce(entries, isEcp, months.length).reduce((sum, value) => sum + (value ?? 0), 0)
  const cumulative = cumulativeYear(months, months.map((month, index) => monthCounts(perMonth[index], lines[index])), '2026-12-31')
  const ecpCumulative = cumulative.streams.filter((line) => isEcp(line.name)).map((line) => line.monthly)
  const workbook = pulseWorkbookData({ current: { label: 'Q4 2026', months, days: [undefined, undefined, undefined], perMonth }, previous: { label: 'Q3 2026', months: [], days: [], perMonth: [] }, previousWhy: 'none', windchill: counting, items, counted: () => true, made: new Date('2026-12-21T10:00:00Z') })
  const workbookEcp = workbook.rows.filter((entry) => isEcp(entry.name)).reduce((sum, entry) => sum + entry.releases, 0)
  const workbookRows = workbook.current.filter((entry) => isEcp(entry.stream) && entry.kind === 'Completed').length
  return { counting, perMonth, lines, table, ecpTable, ecpRows, monthly, ecpCumulative, workbookEcp, workbookRows }
}

test('STR-32: the IEN Pulse Check source is read strictly from the shared settings; Windchill exports by default; saved to Git with the release source settings (TC-STR-32)', () => {
  assert.deepEqual(ienPulseSetting(undefined), { source: 'windchill', epics: [] }, 'the default: nothing stored')
  assert.deepEqual(ienPulseSetting({}), { source: 'windchill', epics: [] })
  assert.equal(normalizeIenPulseSettings({ source: 'epics', epics: [] }), undefined, 'Epics without an Epic: Windchill exports')
  assert.equal(normalizeIenPulseSettings({ source: 'windchill', epics: [10] }), undefined, 'the default is not stored')
  assert.equal(normalizeIenPulseSettings({ source: 'other', epics: [10] }), undefined)
  assert.equal(normalizeIenPulseSettings([]), undefined)
  assert.deepEqual(normalizeIenPulseSettings({ source: 'both', epics: [10, '11', 0, -3, 1.5, 10, 12], extra: true }), { source: 'both', epics: [10, 12] }, 'whole numbers above 0, each once; unknown keys dropped')
  assert.equal(normalizeIenPulseSettings({ source: 'epics', epics: Array.from({ length: 150 }, (_, index) => index + 1) }).epics.length, 100, 'at most 100 Epics')
  // Saved and loaded with the planning data (release-sources.json), next to the other stream settings.
  const app = { baselineRules: [], releaseScopes: [], resourceProfiles: {}, audits: [], releaseSourceSettings: { modelReleases: { folders: ['GRP-A'] } } }
  withIenPulseSettings(app, { source: 'epics', epics: [12, 10] }, 'IEN (Capabilities): Pulse Check counts from Epics')
  assert.deepEqual(app.releaseSourceSettings.ienPulse, { source: 'epics', epics: [12, 10] })
  assert.deepEqual(app.releaseSourceSettings.modelReleases, { folders: ['GRP-A'] }, 'the other settings kept')
  assert.equal(app.audits[0].entityId, 'ien-pulse', 'audited')
  const loaded = applyPlanningData({ baselineRules: [], releaseScopes: [], resourceProfiles: {} }, JSON.parse(JSON.stringify(planningData(app))))
  assert.deepEqual(ienPulseSetting(loaded.releaseSourceSettings), { source: 'epics', epics: [12, 10] }, 'round trip through Git')
  withIenPulseSettings(app, { source: 'windchill', epics: [10] }, 'back to the default')
  assert.equal(normalizeReleaseSourceSettings(app.releaseSourceSettings).ienPulse, undefined, 'the default removes the entry')
  assert.equal(ienSourceSummary(undefined), 'Windchill exports (default)')
  assert.equal(ienSourceSummary({ ienPulse: { source: 'both', epics: [10, 99] } }, items), 'Epics and Windchill · 2 Epics: #10 IEN Alpha programme, #99')
})

test('STR-33: each Feature under a chosen Epic is one release, Completed in the month of its Closed Date; no Removed Feature, no User Story (TC-STR-33)', () => {
  assert.deepEqual(ienFeatures(items, [10, 12]).map((entry) => [entry.feature.id, entry.epic.id]), [[101, 10], [102, 10], [103, 12], [104, 10], [108, 10], [109, 12], [110, 12]])
  assert.equal(ienFeatures(items, [10, 12]), ienFeatures(items, [10, 12]), 'the same list for the same items and Epics')
  const ien = input('epics')
  assert.deepEqual(months.map((month) => ienMonth(ien, month).counted.map((entry) => entry.feature.id)), [[101, 109], [102, 103], [108, 110]])
  assert.deepEqual(ienMonth(ien, '2026-10', { from: '2026-10-01', to: '2026-10-15' }).counted.map((entry) => entry.feature.id), [101], 'a Date range: its days only')
  const stream = ienEpicStream(ien, '2026-11')
  assert.deepEqual(stream.releases.map((release) => release.name), ['#102 Imaging cart', '#103 Imaging cart'], 'two Features with the same title stay two releases')
  assert.equal(stream.name, 'ECP')
  assert.equal(stream.documents, 0)
  assert.equal(stream.supported, undefined, 'no Supported releases (—)')
  assert.deepEqual(releaseDetailOf(stream.releases[0]), { id: 102, url: 'https://example.invalid/102', state: 'Closed', date: '2026-11-03T10:00:00Z', noDocuments: true, details: [{ text: 'Epic #10 IEN Alpha programme' }], source: 'QMS-0025 board · Features under the chosen Epics', fetchedAt: '2026-12-01T08:00:00Z' })
  assert.match(stream.about, /^Counted from Epics: 2 Features closed in the month\. Supported: —$/)
})

test('STR-33: all Features under a chosen Epic count, at any depth through child Epics; a chain without a chosen Epic and a loop count nothing (TC-STR-33)', () => {
  // Product owner, 21 Dec 2026: "All features under the mapped epics should be counted".
  const deep = [
    item(20, 'Epic', 'IEN Programme', { state: 'Active' }), item(21, 'Epic', 'IEN child Epic', { parentId: 20, state: 'Active' }), item(22, 'Epic', 'IEN grandchild Epic', { parentId: 21, state: 'Active' }),
    item(23, 'Epic', 'Unrelated', { state: 'Active' }),
    item(201, 'Feature', 'Under the chosen Epic', { parentId: 20, closedDate: '2026-11-02T10:00:00Z' }),
    item(202, 'Feature', 'Under a child Epic', { parentId: 21, closedDate: '2026-11-03T10:00:00Z' }),
    item(203, 'Feature', 'Under a grandchild Epic', { parentId: 22, closedDate: '2026-11-04T10:00:00Z' }),
    item(204, 'Feature', 'Elsewhere', { parentId: 23, closedDate: '2026-11-05T10:00:00Z' }),
    // A loop in the parents (bad data): the walk ends, nothing counts.
    item(30, 'Epic', 'Loop A', { parentId: 31, state: 'Active' }), item(31, 'Epic', 'Loop B', { parentId: 30, state: 'Active' }),
    item(205, 'Feature', 'In a loop', { parentId: 30, closedDate: '2026-11-06T10:00:00Z' }),
  ]
  assert.deepEqual(ienFeatures(deep, [20]).map((entry) => [entry.feature.id, entry.epic.id]), [[201, 20], [202, 20], [203, 20]], 'every depth, under the chosen Epic')
  // The nearest chosen Epic is named on the row.
  assert.deepEqual(ienFeatures(deep, [20, 22]).map((entry) => [entry.feature.id, entry.epic.id]), [[201, 20], [202, 20], [203, 22]])
  assert.deepEqual(ienFeatures(deep, [23]).map((entry) => entry.feature.id), [204])
  assert.deepEqual(ienFeatures(deep, [99]), [], 'no chosen Epic above: nothing')
  assert.deepEqual(ienFeatures(deep, [31]).map((entry) => entry.feature.id), [205], 'a loop ends the walk')
  assert.deepEqual(ienMonth({ source: 'epics', epics: [20], items: deep }, '2026-11').counted.map((entry) => entry.feature.id), [201, 202, 203])
})

test('STR-34: Windchill exports (default) — Pulse Check counts exactly as before, no Epic stream (TC-STR-34)', () => {
  const ien = input('windchill', [])
  const streams = defaultStreamReleases(state, noProfiles, '2026-10')
  assert.equal(withIenStream(streams, ien, '2026-10'), streams, 'the same streams')
  assert.equal(withIenStream(streams, undefined, '2026-10'), streams)
  assert.equal(pulseWindchill(windchill, 'windchill'), windchill, 'the same Windchill data')
  const found = everywhere(ien)
  const before = periodComparison(periodStreams(months.map((month) => defaultStreamReleases(state, noProfiles, month)), months.map((month) => windchillLinesOf(windchill, month))), [])
  assert.deepEqual(found.table, before, 'the period table as before')
  assert.equal(found.ecpTable, 2, 'the ECP export: 123456 (October) and PJ-77 (November)')
  assert.deepEqual([found.ecpRows.length, found.monthly, found.workbookEcp, found.workbookRows], [2, 2, 2, 2])
})

test('STR-34: Epics — one count of IEN in every place: Month tab rows, period table, Counted releases, Year chart months, cumulative year, workbook (TC-STR-35)', () => {
  const ien = input('epics')
  const found = everywhere(ien)
  assert.equal(found.lines.flat().some((line) => line.name === 'ECP'), false, 'its Windchill export is not read')
  assert.equal(found.counting.skip.includes('ECP'), true)
  assert.equal(found.ecpTable, 6, 'six Features closed in Q4 2026')
  assert.deepEqual([found.ecpRows.length, found.monthly, found.workbookEcp, found.workbookRows], [6, 6, 6, 6], 'the same number everywhere')
  assert.deepEqual(found.ecpCumulative, [[2, 2, 2]], 'the cumulative year: each month its Features')
  assert.deepEqual(found.ecpRows.map((entry) => [entry.release, entry.id, entry.url, entry.date.slice(0, 10), entry.details]).slice(0, 2), [['#101 PJ-77 Lab Automation', 101, 'https://example.invalid/101', '2026-10-08', 'Epic #10 IEN Alpha programme'], ['#102 Imaging cart', 102, 'https://example.invalid/102', '2026-11-03', 'Epic #10 IEN Alpha programme']])
  // A Month tab: IEN's Features are Completed rows; IEN has no Supported line or rows.
  const october = found.perMonth[0]
  const monthRows = monthReleaseRows(october, found.counting, '2026-10')
  assert.deepEqual([monthRows.filter((entry) => entry.stream === 'ECP' && entry.kind === 'Completed').length, monthRows.filter((entry) => entry.stream === 'ECP' && entry.kind === 'Supported').length], [2, 0])
  assert.equal(supportedLinesOf(october, found.counting, '2026-10').some((line) => line.name === 'ECP'), false, 'Supported: —')
  assert.equal(monthCounts(october, windchillLinesOf(found.counting, '2026-10')).filter((entry) => entry.name === 'ECP').reduce((sum, entry) => sum + entry.completed, 0), 2)
  assert.equal(withIenStream(defaultStreamReleases(state, noProfiles, '2026-10'), ien, '2026-10'), october, 'the same list for the same month (the Counted releases table compares by identity)')
})

test('STR-35: Epics and Windchill — a Feature with the project number of a Windchill release counts once, as that release; without a number both count (TC-STR-36)', () => {
  assert.deepEqual(['PJ-77 Lab Automation', 'pj_77 x', 'PJ 0077 y', '123456 Patient Monitor', 'Imaging cart', '', 'Release 2.0'].map(projectNumber), ['PJ-77', 'PJ-77', 'PJ-0077', '123456', undefined, undefined, undefined])
  assert.deepEqual([...ienWindchillNumbers(windchill)].sort(), ['123456', 'PJ-77'])
  const ien = input('both')
  const october = ienMonth(ien, '2026-10')
  assert.deepEqual([october.counted.map((entry) => entry.feature.id), october.matched.map((entry) => entry.feature.id)], [[109], [101]], 'PJ-77 is the Windchill release (November)')
  assert.deepEqual(ienMonth(ien, '2026-12').matched.map((entry) => entry.feature.id), [108], '123456: the Windchill release of October, whatever month the Feature closed in')
  for (const name of ['ECP', 'ECP - Type 1']) {
    const wc = windchillNamed(name), found = everywhere(input('both', [10, 12], wc), wc)
    // Windchill: 123456 and PJ-77; Features: 109, 102, 103, 110 (101 and 108 are the Windchill releases).
    assert.equal(found.ecpTable, 6, `${name}: each release once`)
    assert.deepEqual([found.ecpRows.length, found.monthly, found.workbookEcp, found.workbookRows], [6, 6, 6, 6], `${name}: the same everywhere`)
    assert.equal(found.lines.flat().filter((line) => line.name === name).length, 3, `${name}: its export is still read`)
  }
  assert.match(ienEpicStream(ien, '2026-10').about, /1 Feature with the project number of a Windchill release counted there \(#101\)/)
})

test('STR-36: the ⓘ says where IEN counts from; the Release page keeps its Windchill exports; the setting is edited with the Epic picker (TC-STR-37)', () => {
  assert.match(ienSourceNote({ source: 'windchill', epics: [] }), /^IEN \(Capabilities\) counts from its Windchill exports/)
  assert.match(ienSourceNote({ source: 'epics', epics: [10], items }), /^IEN \(Capabilities\) counts from Epics: each Feature under #10 IEN Alpha programme is one release, Completed in the month of its Closed Date.*Supported: —.*not counted on Pulse Check \(nor on My dashboard, in the Monthly pack or in PI Review\)\.$/)
  assert.match(ienSourceNote({ source: 'both', epics: [12], items }), /counts once, as the Windchill release/)
  assert.equal(epicsText([12, 5], items), '#12 IEN Beta, #5')
  const page = readFileSync(new URL('../src/pages/PulseCheckPage.tsx', import.meta.url), 'utf8')
  for (const place of ['supportedLinesOf(shown, counting, at', 'windchill={counting} month={at}', 'windchillLinesOf(counting, slice.month, slice.days)', 'windchill: counting, profiles', 'perMonth={streamsOf(view.slices)} windchill={counting}', 'periodEntries(streamsOf(period.slices), linesOf(period.slices))', 'releaseComparison(current, previous)']) assert.ok(page.includes(place), place)
  assert.equal(/defaultStreamReleases\(store\.state, azure\.connectionProfiles, (month|last|at|slice\.month)\b/.test(page.replace('defaultStreamReleases(store.state, azure.connectionProfiles, at, undefined, days)', '')), false, 'every count takes its streams from streamsAt')
  const dialog = readFileSync(new URL('../src/components/IenPulseSource.tsx', import.meta.url), 'utf8')
  assert.match(dialog, /<MultiSelect label="Epics" required search/, 'the Epic picker')
  assert.match(dialog, /<button type="button" className="ghost" onClick=\{onClose\}>Cancel<\/button>\s*<button className="primary"/, 'Cancel, then Save')
  const release = readFileSync(new URL('../src/components/ReleaseView.tsx', import.meta.url), 'utf8')
  assert.equal(/ienEpics|ienPulse/.test(release), false, 'the Release page is unchanged')
})

test('STR-37: the same IEN number in Pulse Check, My dashboard, the Monthly pack and PI Review, for Epics and for Epics and Windchill (TC-STR-39)', async () => {
  const { countingReleases, ienCounting, ienStreamsOf } = await import('../src/ienEpics.ts')
  const { completedSource, entryOf, sourceEntries } = await import('../src/dashboardSources.ts')
  const { capacityContext } = await import('../src/capacity.ts')
  const { packStreamsOf } = await import('../src/packInputs.ts')
  const { meetingReleaseInputs } = await import('../src/piMeetingSources.ts')
  const isEcp = (name) => name === 'ECP' || name.startsWith('ECP ')
  const expected = { epics: [2, 2, 2], both: [2, 3, 1] }
  for (const source of ['epics', 'both']) {
    const ienState = { releaseSourceSettings: { ienPulse: { source, epics: [10, 12] } } }
    // Pulse Check, as the page wires it: ienCounting, then the month's streams and the Windchill lines from the same count.
    const { ien, windchill: counting } = ienCounting(ienState, items, windchill)
    assert.equal(ienCounting(ienState, items, windchill).ien, ien, 'cached: the same input for the same data')
    const streamsAt = ienStreamsOf(ienState, noProfiles, ien)
    const pulse = months.map((month) => monthCounts(streamsAt(month), windchillLinesOf(counting, month)).filter((entry) => isEcp(entry.name)).reduce((sum, entry) => sum + entry.completed, 0))
    assert.deepEqual(pulse, expected[source], `Pulse Check · ${source}`)
    // My dashboard: Completed releases per stream per month, from the release input the page builds (countingReleases).
    const input = { sees: (area) => area === 'release', months, today: '2026-12-31', me: { name: 'Ana' }, items, settings: capacityContext({}), releases: { ...countingReleases({ state: ienState, profiles: noProfiles, windchill }, items), excluded: [] }, kpi: null, history: { file: null, loaded: true, connected: false }, windchill: [], pages: [], hours: () => [] }
    const rows = entryOf(sourceEntries(input), completedSource, input.sees).dataset.page.rows
    const dashboard = months.map((month) => rows.filter((row) => isEcp(row.cells['cr-stream']) && row.cells['cr-month'] === `${month}-01`).reduce((sum, row) => sum + Number(row.cells['cr-completed']), 0))
    assert.deepEqual(dashboard, pulse, `My dashboard · ${source}`)
    // The Monthly pack: the releases of the ECP rows of each month.
    const pack = months.map((month) => packStreamsOf(ienState, noProfiles, windchill, month, items).filter((entry) => isEcp(entry.name)).reduce((sum, entry) => sum + entry.releases.length, 0))
    assert.deepEqual(pack, pulse, `Monthly pack · ${source}`)
    // PI Review: the Releases slides' input for IEN over the months.
    const [meeting] = meetingReleaseInputs(['ECP'], months, ienState, noProfiles, null, windchill, items)
    assert.equal(meeting.why, undefined)
    assert.deepEqual(months.map((month) => meeting.releases.filter((release) => release.month === month).length), pulse, `PI Review · ${source}`)
    assert.equal(Boolean(meeting.noSupported), source === 'epics', 'Supported: — with Epics only')
  }
  // The pages pass the board's items and take their counts from the same function.
  const wired = { 'src/pages/MyDashboardPage.tsx': ['countingReleases({ state: store.state, profiles: azure.connectionProfiles, windchill: windchill ?? noWindchill }, items)'],
    'src/components/MonthlyPackPanel.tsx': ['packStreamsOf(store.state, azure.connectionProfiles, windchill, at, azure.items)'],
    'src/piMeetingPrepare.ts': ['ctx.epicFile, ctx.windchill, ctx.items)', 'items: ctx.items,'],
    'src/pages/PiReviewPage.tsx': ['items: azure.items,'], 'src/components/BuiltinInsights.tsx': ['countingReleases({ state: sources.state'],
    'src/piSummarySources.ts': ['countingReleases(site.releases, site.items)'], 'src/piMeetingInsightsRead.ts': ['countingReleases({ state, profiles: input.releases.profiles'],
    'src/pages/PulseCheckPage.tsx': ['ienCounting(store.state, azure.items, windchill)'] }
  for (const [file, places] of Object.entries(wired)) { const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'); for (const place of places) assert.ok(text.includes(place), `${file}: ${place}`) }
  // Windchill exports (the default): every page counts as before.
  const plain = {}
  const { windchill: same } = ienCounting(plain, items, windchill)
  assert.equal(same, windchill, 'the same Windchill data')
  assert.deepEqual(months.map((month) => packStreamsOf(plain, noProfiles, windchill, month, items).filter((entry) => isEcp(entry.name)).reduce((sum, entry) => sum + entry.releases.length, 0)), months.map((month) => packStreamsOf(plain, noProfiles, windchill, month).filter((entry) => isEcp(entry.name)).reduce((sum, entry) => sum + entry.releases.length, 0)))
})
