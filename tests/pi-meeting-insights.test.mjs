import test from 'node:test'
import assert from 'node:assert/strict'
import { conductedLine, meetingSlides, slideMakers, buildMeetingHtml } from '../src/piMeeting.ts'
import { cleanPage, cleanTopic, insightGroups, insightNoData, insightNotAvailable, insightNotRead, insightSlideCount, insightSlides, maxInsightSlides, moreInsightSlidesText, slideItemOf, slideTitleOf } from '../src/piMeetingInsights.ts'
import { insightOf, buildInsights } from '../src/piMeetingInsightsBuild.ts'
import { countInsightSlides, insightsReader } from '../src/piMeetingInsightsRead.ts'
import { piReviewDatasets, piReviewSources, releasesNotLoaded, slideMarkOf } from '../src/builtinInsights.ts'
import { parseDashboard, piReviewSourcePattern, serializeDashboard } from '../src/dashboardPages.ts'
import { fieldsDataset, toolMasterSource, releasesSource } from '../src/dashboardSources.ts'
import { defaultSlideOrder, readSlides, slideKindLabel, slideKindNote } from '../src/piMeetingSlides.ts'
import { scopedKinds, unitOf } from '../src/piMeetingArrange.ts'
import { buildMeetingPptx, commonValues, deckPlaceholders } from '../src/piMeetingPptx.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { prepareMeeting } from '../src/piMeetingPrepare.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { unzip } from '../src/xlsx.ts'

// PIS-01…PIS-12 (product owner, 15 Dec 2026): Insights of PI Review → Summary as slides of the PI Review Meeting.
// Synthetic data only: made-up people, tools and streams.
const decoder = new TextDecoder()
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const period = { start: '2026-09-07', end: '2026-11-29' }
const fields = [{ id: 'f-name', name: 'Tool', type: 'category' }, { id: 'f-date', name: 'Validated', type: 'date' }, { id: 'f-n', name: 'Documents', type: 'number' }, { id: 'f-st', name: 'Status', type: 'category' }]
const row = (name, date, n, st = 'OK') => ({ cells: { 'f-name': name, 'f-date': date, 'f-n': String(n), 'f-st': st } })
const rows = [row('Tool A', '2026-09-06', 1), row('Tool B', '2026-09-07', 2), row('Tool C', '2026-10-15', 3, 'Overdue'), row('Tool D', '2026-11-29', 4), row('Tool E', '2026-11-30', 5, 'Overdue'), row('Tool F', '', 6)]
const dataset = (key = 'tools:master', problem) => problem ? { ...fieldsDataset(key, 'Tool Validations master list', 'Tool Validations', 'note', fields, []), problem } : fieldsDataset(key, 'Tool Validations master list', 'Tool Validations', 'note', fields, rows)
const block = (extra = {}) => ({ id: 'b1', title: 'Tools by status', type: 'bar', source: 'tools:master', category: 'f-st', second: '', measure: 'count', value: '', filters: [], sort: 'value', period: '', tab: '', slide: true, slideTopic: 'Tool Validation', slidePage: 1, ...extra })
const item = (id, topic, page, extra = {}) => ({ id, title: `Insight ${id}`, type: 'kpi', topic, page, kpi: '7', ...extra })
const meetingOf = (extra = {}) => ({ pi: 'PI 26.4', builtAt: '15 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: [], settings: { ...defaultMeetingSettings(), hiddenSlides: [], subtitle: 'Built {date}, {time}' }, ...extra })

test('PIS-02: the slide mark is validated when read — only a tick counts, the topic is trimmed, collapsed and cut at 40, the page 1…20 else 1, an unticked block keeps none', () => {
  const file = (blocks) => JSON.stringify({ schema: 1, kind: 'dashboard', id: 'builtin-pireviewsummary', tabs: [], filters: [], blocks })
  const base = { id: 'b1', title: 'T', type: 'bar', source: 'tools:master', category: 'c', measure: 'count' }
  const read = (extra) => parseDashboard(file([{ ...base, ...extra }]), 'builtin-pireviewsummary', piReviewSourcePattern).dashboard.blocks[0]
  assert.deepEqual([read({ slide: true, slideTopic: '  Tool   Validation ', slidePage: 3 })].map((b) => [b.slide, b.slideTopic, b.slidePage]), [[true, 'Tool Validation', 3]])
  assert.equal(read({ slide: true, slidePage: 21 }).slidePage, 1)
  assert.equal(read({ slide: true, slidePage: 2.5 }).slidePage, 1)
  assert.equal(read({ slide: true, slidePage: '4' }).slidePage, 1)
  assert.equal(read({ slide: true, slideTopic: 'x'.repeat(60) }).slideTopic.length, 40)
  assert.equal(read({ slide: true, slideTopic: '   ' }).slideTopic, undefined, 'empty: the slide says Insights')
  const off = read({ slide: 'yes', slideTopic: 'Releases', slidePage: 2 })
  assert.deepEqual([off.slide, off.slideTopic, off.slidePage], [undefined, undefined, undefined])
  assert.equal(read({ slide: false, slideTopic: 'Releases' }).slideTopic, undefined, 'the options of an unticked Insight are dropped')
  const saved = serializeDashboard(parseDashboard(file([{ ...base, slide: true, slideTopic: 'Releases', slidePage: 2 }, { ...base, id: 'b2' }]), 'builtin-pireviewsummary', piReviewSourcePattern).dashboard)
  const out = JSON.parse(saved).blocks
  assert.deepEqual([out[0].slide, out[0].slideTopic, out[0].slidePage], [true, 'Releases', 2])
  assert.ok(!('slide' in out[1]) && !('slidePage' in out[1]), 'written only when ticked')
  assert.equal(slideMarkOf({ slide: true, slideTopic: 'Releases', slidePage: 2 }), 'Slide: Releases – Pg 2')
  assert.equal(slideMarkOf({}), '')
  assert.equal(cleanPage(0), 1); assert.equal(cleanTopic('  a  b '), 'a b')
})

test('PIS-01, PIS-14, PIS-18, QV-77: the file allows the six data sources (Pulse Check · Counted releases the sixth) and every source of My dashboard’s registry but a personal My view; an Insight naming another is left out with the message of DSH-08', () => {
  const file = (source) => JSON.stringify({ schema: 1, kind: 'dashboard', id: 'builtin-pireviewsummary', tabs: [], filters: [], blocks: [{ id: 'b1', title: 'T', type: 'kpi', source, measure: 'count' }] })
  for (const source of [...piReviewSources, 'hours:time-writing', 'azure:work', 'page:x', 'capacity:people', 'kpi:tracker', 'history:hours', 'windchill:w1', 'azv:c1']) assert.equal(parseDashboard(file(source), 'builtin-pireviewsummary', piReviewSourcePattern).dashboard.blocks.length, 1, source)
  for (const source of ['builtin:teamcapacity', 'tools:other', 'azm:mine', 'azq:saved']) {
    const parsed = parseDashboard(file(source), 'builtin-pireviewsummary', piReviewSourcePattern)
    assert.equal(parsed.dashboard.blocks.length, 0, source)
    assert.match(parsed.dropped[0], /no known data source/)
  }
  assert.equal(piReviewSources.length, 6)
  assert.ok(piReviewSources.includes('releases:counted'))
})

test('PIS-01, PIS-07, QV-77: the six datasets follow the viewer’s areas — a source not seen is blocked with no rows, release data not loaded says so', () => {
  const summary = fieldsDataset('builtin:pireviewsummary', 'PI Review summary', 'this page', 'n', [{ id: 'person', name: 'Person', type: 'category' }], [{ cells: { person: 'Rita Gomez' } }])
  const file = { schema: 1, kind: 'tool-validations', defaultDays: 60, tools: [], sources: [], columns: [] }
  const tools = { file: { ...file, tools: [{ name: 'Tool A', version: '1', sources: {} }] }, connected: true, loaded: true }
  const releases = { loaded: true, input: { state: {}, profiles: [], streamsOf: () => [{ name: 'DP', releases: [{ name: 'Rel', release: '1.0.0.0', documents: 1 }], noData: false }] } }
  const seen = piReviewDatasets({ sees: () => true, today: '2026-12-15', summary, months: ['2026-10'], tools, releases })
  assert.deepEqual(seen.map((entry) => entry.key), piReviewSources)
  assert.ok(seen.slice(1).every((entry) => !entry.problem || /Git|Connect/.test(entry.problem) === false))
  assert.equal(seen.find((entry) => entry.key === releasesSource).page.rows.length, 1)
  const blind = piReviewDatasets({ sees: () => false, today: '2026-12-15', summary, months: ['2026-10'], tools, releases })
  assert.deepEqual(blind.map((entry) => entry.key), piReviewSources)
  for (const entry of blind.slice(1)) { assert.equal(entry.problem, 'Not available for your role.', entry.key); assert.equal(entry.page.rows.length, 0, `${entry.key}: no rows kept`) }
  assert.equal(blind[0].problem, undefined, 'the people rows are the PI Review page’s own')
  const unloaded = piReviewDatasets({ sees: () => true, today: '2026-12-15', summary, months: ['2026-10'], tools: undefined, releases: { loaded: false, input: releases.input } })
  assert.equal(unloaded.find((entry) => entry.key === releasesSource).problem, releasesNotLoaded)
  assert.equal(unloaded.find((entry) => entry.key === releasesSource).page.rows.length, 0)
  // QV-77: the Counted releases rows follow the same rules — loaded: the month's rows; not loaded: says so, no rows.
  assert.equal(seen.find((entry) => entry.key === 'releases:counted').page.rows.length, 1)
  assert.equal(unloaded.find((entry) => entry.key === 'releases:counted').problem, releasesNotLoaded)
})

test('PIS-03: one slide per topic and page — case and spaces ignored, topics by first appearance, pages ascending with gaps kept, two Insights on one page share a slide', () => {
  const items = [item('a', 'Tool Validation', 2), item('b', ' tool  validation ', 1), item('c', 'Releases', 3), item('d', 'TOOL VALIDATION', 1), item('e', '', 1), item('f', 'Releases', 1)]
  const groups = insightGroups(items)
  assert.deepEqual(groups.map((group) => [group.topic, group.page, group.items.map((entry) => entry.id)]), [['Tool Validation', 1, ['b', 'd']], ['Tool Validation', 2, ['a']], ['Releases', 1, ['f']], ['Releases', 3, ['c']], ['Insights', 1, ['e']]])
  assert.equal(slideTitleOf('Tool Validation', 1), 'Tool Validation – Pg 1')
  assert.equal(slideTitleOf('', 4), 'Insights – Pg 4')
  assert.equal(slideTitleOf('Releases', 99), 'Releases – Pg 1', 'a page outside 1…20 is 1')
  const slides = insightSlides({ insights: { items } })
  assert.deepEqual([...new Set(slides.map((slide) => slide.title.replace(/ \(\d+ of \d+\)$/, '')))], ['Tool Validation – Pg 1', 'Tool Validation – Pg 2', 'Releases – Pg 1', 'Releases – Pg 3', 'Insights – Pg 1'])
  assert.ok(slides.every((slide) => slide.kind === 'insights' && slide.eyebrow === 'INSIGHTS' && slide.section === 'kind:insights'))
  assert.equal(slides[0].item, slideItemOf('Tool Validation', 1))
  assert.deepEqual(insightSlides({ insights: { items: [] } }), [], 'none ticked: no Insight slide')
  assert.deepEqual(insightSlides({}), [])
  assert.equal(insightSlideCount([{ topic: 'a', page: 1 }, { topic: 'A', page: 1 }, { topic: 'a', page: 2 }]), 2)
})

test('PIS-03: at most 10 Insight slides, then “+ n more Insight slides”', () => {
  const items = Array.from({ length: 13 }, (_, at) => item(`i${at}`, `Topic ${at}`, 1))
  const slides = insightSlides({ insights: { items } })
  assert.equal(new Set(slides.map((slide) => slide.item)).size, maxInsightSlides)
  assert.ok(plain(slides.at(-1).body).includes(moreInsightSlidesText(3)))
  assert.equal(moreInsightSlidesText(1), '+ 1 more Insight slide — see the Insights panel in PI Review → Summary.')
  assert.ok(!slides.slice(0, -1).some((slide) => plain(slide.body).includes('more Insight')))
})

test('PIS-05: a slide shows each Insight — KPI tiles side by side, a chart with its figures table, a pivot table, a narrative, the reason when it cannot be drawn; everything escaped', () => {
  const hostile = '<img src=x onerror=alert(1)>'
  const items = [
    item('k1', 'Summary', 1, { title: `Open ${hostile}`, kpi: '12', subject: 'Count of rows', counted: '6 of 6 rows counted' }),
    item('k2', 'Summary', 1, { title: 'Overdue', kpi: '2' }),
    { id: 'c', title: `By status ${hostile}`, type: 'bar', topic: 'Summary', page: 1, subject: 'Count by Status', counted: '6 of 6 rows counted', chart: { kind: 'bar', categories: ['OK', hostile], series: ['Count'], values: [[4], [2]], unit: '', valueName: 'Count' }, table: { head: ['Status', 'Count'], rows: [['OK', '4'], [hostile, '2']], foot: ['Total', '6'] } },
    { id: 'l', title: 'Trend', type: 'line', topic: 'Summary', page: 1, chart: { kind: 'line', categories: ['Sep', 'Oct', 'Nov'], series: ['Count'], values: [[1], [3], [2]], unit: '', valueName: 'Count' }, table: { head: ['Month', 'Count'], rows: [['Sep', '1'], ['Oct', '3'], ['Nov', '2']] } },
    { id: 'p', title: 'Share', type: 'pie', topic: 'Summary', page: 1, chart: { kind: 'pie', categories: ['A', 'B'], series: ['Count'], values: [[3], [1]], unit: '', valueName: 'Count' }, table: { head: ['Status', 'Count'], rows: [['A', '3'], ['B', '1']] } },
    { id: 't', title: 'Pivot', type: 'table', topic: 'Summary', page: 1, table: { head: ['Status', 'Count'], rows: [['OK', '4']] } },
    { id: 'n', title: 'Words', type: 'narrative', topic: 'Summary', page: 1, lines: ['6 rows counted.', `Highest ${hostile}`] },
    { id: 'x', title: 'Broken', type: 'bar', topic: 'Summary', page: 1, note: 'This Insight cannot be drawn: pick a column.' },
    { id: 'e', title: 'Empty', type: 'bar', topic: 'Summary', page: 1, note: insightNoData },
  ]
  const html = insightSlides({ insights: { items } }).map((slide) => slide.body).join('\n')
  assert.ok(!html.includes(hostile), 'the hostile text is never markup')
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.ok(!/<img /.test(html))
  assert.match(html, /class="tiles n2"/, 'the two tiles side by side')
  assert.match(html, /<svg class="chart"/)
  assert.match(html, /class="t insight-figures"/)
  assert.ok((html.match(/<polyline/g) ?? []).length >= 1, 'a line chart')
  assert.match(html, /<path d="M/, 'a pie chart')
  for (const word of ['6 of 6 rows counted', 'Count by Status', 'This Insight cannot be drawn: pick a column.', 'No data for this selection.', '6 rows counted.']) assert.ok(plain(html).includes(word), word)
})

test('PIS-05, PIS-06: the figures — rules of the panel; with a period column the PI’s first and last day count (UTC), rows without a date are left out and counted; without one nothing is limited', () => {
  const unlimited = insightOf(block({ type: 'kpi', category: '' }), dataset(), period, 'PI 26.4')
  assert.equal(unlimited.kpi, '6'); assert.equal(unlimited.period, undefined, 'no period column: not limited')
  assert.equal(unlimited.counted, '6 of 6 rows counted')
  const limited = insightOf(block({ type: 'kpi', category: '', period: 'f-date' }), dataset(), period, 'PI 26.4')
  assert.equal(limited.kpi, '3', 'Sep 7 and Nov 29 are in, Sep 6 and Nov 30 out')
  assert.match(limited.period, /^PI 26\.4, .*7.*Sep.*2026.*29.*Nov.*2026$|^PI 26\.4, /)
  assert.match(limited.counted, /3 of 6 rows counted \(2 outside the PI, 1 without a date\)/)
  assert.equal(insightOf(block({ type: 'kpi', category: '', period: 'f-date' }), dataset(), undefined, 'PI 26.4').kpi, '6', 'the PI has no dates: not limited')
  const bar = insightOf(block(), dataset(), period, 'PI 26.4')
  assert.equal(bar.chart.kind, 'bar'); assert.deepEqual(bar.chart.categories.sort(), ['OK', 'Overdue']); assert.equal(bar.table.head[0], 'Status')
  const pie = insightOf(block({ type: 'pie' }), dataset(), period, 'PI 26.4'); assert.equal(pie.chart.kind, 'pie')
  const pareto = insightOf(block({ type: 'pareto' }), dataset(), period, 'PI 26.4'); assert.equal(pareto.chart.kind, 'pareto')
  const line = insightOf(block({ type: 'line', category: 'f-date', sort: 'label' }), dataset(), period, 'PI 26.4'); assert.equal(line.chart.kind, 'line')
  const pivot = insightOf(block({ type: 'table' }), dataset(), period, 'PI 26.4'); assert.ok(pivot.table.rows.length && !pivot.chart)
  const narrative = insightOf(block({ type: 'narrative', category: '', narrative: { auto: ['total'], rules: [] } }), dataset(), period, 'PI 26.4'); assert.ok(narrative.lines?.length)
  assert.equal(insightOf(block({ type: 'kpi', category: '', period: 'f-date' }), dataset(), { start: '2030-01-01', end: '2030-01-31' }, 'PI 26.4').note, insightNoData, 'no row in the PI: the sentence, not a 0')
  assert.match(insightOf(block({ category: '' }), dataset(), period, 'PI 26.4').note, /cannot be drawn/)
})

test('PIS-07: a source the builder may not see gives the fixed sentence and no row; one not read gives the other — never a Git error, a PAT or a path', () => {
  const noRole = insightOf(block(), dataset('tools:master', 'Not available for your role.'), period, 'PI 26.4')
  assert.equal(noRole.note, insightNotAvailable)
  assert.equal(insightNotAvailable, 'Not available: the person who built this meeting may not see this data.')
  assert.ok(!noRole.chart && !noRole.table && !noRole.kpi && !noRole.counted, 'nothing worked out or kept')
  for (const problem of ['Connect Git storage (My settings → Servers and PATs) to see x.', 'GitHub said 401 for https://api.github.com/repos/acme/data token=ghp_secret', releasesNotLoaded]) {
    const insight = insightOf(block(), dataset('tools:master', problem), period, 'PI 26.4')
    assert.equal(insight.note, insightNotRead); assert.ok(!JSON.stringify(insight).includes('ghp_'))
  }
  assert.equal(insightNotRead, 'The data of this Insight could not be read when the meeting was built.')
  assert.equal(insightOf(block({ source: 'releases:streams' }), undefined, period, 'PI 26.4').note, insightNotRead, 'a source with no dataset')
  const snapshot = buildInsights({ blocks: [block(), block({ id: 'b2', slide: undefined })], datasets: [dataset()], period, pi: 'PI 26.4' })
  assert.equal(snapshot.items.length, 1, 'only the ticked Insights')
  assert.ok(JSON.stringify(snapshot).length < 4000, 'figures, not rows')
  assert.ok(!JSON.stringify(snapshot).includes('Tool C'), 'no source row is kept in the snapshot')
})

test('PIS-04, PIS-09, PIS-10: a new kind after Tools and before Risks, moved and hidden like the others, read tolerantly, none in a scoped Review; one arrangement item per topic and page', () => {
  // PIS-04 as changed by PIR-281: in the default flow Insights is hidden by default and stands before Topics for discussion.
  assert.equal(defaultSlideOrder.indexOf('insights'), defaultSlideOrder.indexOf('struggles') + 1)
  assert.equal(defaultSlideOrder.indexOf('topics'), defaultSlideOrder.indexOf('insights') + 1)
  assert.ok(defaultMeetingSettings().hiddenSlides.includes('insights'))
  assert.equal(slideKindLabel.insights, 'Insights'); assert.match(slideKindNote.insights, /ticked/)
  assert.ok(!scopedKinds.includes('insights'))
  assert.ok(slideMakers.insights)
  const old = readSlides(['title', 'summary', 'tools', 'risks'], ['tools'])
  assert.equal(old.slideOrder.indexOf('insights'), old.slideOrder.indexOf('struggles') + 1, 'a setup saved before it gets the default place: after the kind before it in the default order (PIR-107)')
  assert.deepEqual(readSlides(['title', 'pie-chart'], []).slideOrder.includes('pie-chart'), false)
  const meeting = meetingOf({ insights: { items: [item('a', 'Tool Validation', 1), item('b', 'Releases', 2)] } })
  const slides = meetingSlides(meeting).filter((slide) => slide.kind === 'insights')
  assert.deepEqual(slides.map((slide) => slide.title), ['Tool Validation – Pg 1', 'Releases – Pg 2'])
  assert.deepEqual(slides.map((slide) => unitOf(slide)), [{ kind: 'insights', section: 'kind:insights', item: 'insight:tool validation:1' }, { kind: 'insights', section: 'kind:insights', item: 'insight:releases:2' }])
  const hidden = meetingSlides({ ...meeting, settings: { ...meeting.settings, hiddenSlides: ['insights'] } }).filter((slide) => slide.kind === 'insights')
  assert.equal(hidden.length, 0, 'hidden in the Slides list like every kind')
  const hideOne = meetingSlides({ ...meeting, arrangement: { sections: [], items: {}, hidden: ['kind:insights/insight:releases:2'], shown: [] } }).filter((slide) => slide.kind === 'insights')
  assert.deepEqual(hideOne.map((slide) => slide.title), ['Tool Validation – Pg 1'])
  const scoped = meetingSlides({ ...meeting, only: ['title', 'team'] }).filter((slide) => slide.kind === 'insights')
  assert.equal(scoped.length, 0, 'none in a scoped Review')
  const html = await_free(meeting)
  assert.match(html, /Tool Validation – Pg 1/)
})
const await_free = (meeting) => meetingSlides(meeting).map((slide) => slide.title).join('|')

test('PIS-12: “Conducted by {name}” on the first slide — only when set by Conduct / Download .pptx, never Unknown, scoped, or when a template field already shows the name', async () => {
  const set = meetingOf({ conductedBy: 'Rita Gomez' })
  assert.equal(conductedLine(set), 'Conducted by Rita Gomez')
  const first = meetingSlides(set)[0]
  assert.equal(first.kind, 'title'); assert.ok(plain(first.body).includes('Conducted by Rita Gomez'))
  assert.ok(!meetingSlides(meetingOf()).some((slide) => plain(slide.body).includes('Conducted by')), 'Open PI Meeting: the marker is not set')
  assert.equal(conductedLine(meetingOf({ conductedBy: 'Unknown' })), '')
  assert.equal(conductedLine(meetingOf({ conductedBy: '  ' })), '')
  assert.equal(conductedLine({ ...set, only: ['title'] }), '', 'scoped Review')
  assert.equal(conductedLine({ ...set, settings: defaultMeetingSettings() }), '', 'the default Subtitle “Built {date}, {time} by {builtBy}” already holds the name')
  assert.equal(conductedLine({ ...set, settings: { ...set.settings, subtitle: 'Built {date} by {builtBy}' } }), '', 'a Subtitle holding {builtBy}')
  const page = { ...set.settings, orgName: 'Org', piTitle: 'PI {PI}', author: '{builtBy}', dept: 'Quality' }
  assert.equal(conductedLine({ ...set, settings: page }), '', 'the Author field already shows the name')
  const html = plain(await buildMeetingHtml({ ...set, settings: { ...page, author: 'Someone Else', titlePage: true } }))
  assert.ok(html.length > 0)
  assert.ok(deckPlaceholders.some((entry) => entry.name === 'ConductedBy'))
  assert.equal(commonValues(set, 1, 1).ConductedBy, 'Conducted by Rita Gomez')
  assert.equal(commonValues(meetingOf(), 1, 1).ConductedBy, '')
  const hostile = meetingOf({ conductedBy: '<b>Eve</b>' })
  assert.ok(!meetingSlides(hostile)[0].body.includes('<b>Eve'), 'escaped')
})

test('PIS-08: the .pptx writes an Insight slide as native shapes — the figures table and the chart note, no picture or chart part', async () => {
  const items = [{ id: 'c', title: 'By status', type: 'bar', topic: 'Tool Validation', page: 1, subject: 'Count by Status', counted: '6 of 6 rows counted', chart: { kind: 'bar', categories: ['OK', 'Overdue'], series: ['Count'], values: [[4], [2]], unit: '', valueName: 'Count' }, table: { head: ['Status', 'Count'], rows: [['OK', '4'], ['Overdue', '2']], foot: ['Total', '6'] } }, item('k', 'Tool Validation', 1, { title: 'Open tools', kpi: '12' })]
  const deck = await buildMeetingPptx(meetingOf({ conductedBy: 'Rita Gomez', insights: { items } }), null, new Date('2026-12-15T10:00:00Z'))
  const files = await unzip(deck.bytes)
  const names = [...files.keys()]
  assert.ok(!names.some((name) => /ppt\/(charts|media)\//.test(name)), 'no chart part and no picture')
  const slideXml = names.filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map((name) => decoder.decode(files.get(name)))
  const found = slideXml.find((xml) => xml.includes('Tool Validation – Pg 1'))
  assert.ok(found, 'the slide title with the en dash')
  for (const word of ['By status', 'Overdue', '>4<', 'Total', 'Open tools', '>12<', 'Charts are drawn in the HTML deck']) assert.ok(found.includes(word), word)
  assert.ok(deck.charts >= 1)
  assert.ok(slideXml[0].includes('Conducted by Rita Gomez'), 'the first slide')
  assert.ok(!found.includes('<p:pic'))
})

test('PIS-12: an e-mail-like “Conducted by” name never reaches the line or the {ConductedBy} value — the display name or nothing', () => {
  const email = meetingOf({ conductedBy: 'rita.gomez@example.com' })
  assert.equal(conductedLine(email), '', 'only an e-mail address: Unknown, so no line')
  assert.equal(commonValues(email, 1, 1).ConductedBy, '')
  const mixed = meetingOf({ conductedBy: 'Rita Gomez <rita.gomez@example.com>' })
  assert.equal(conductedLine(mixed), 'Conducted by Rita Gomez')
  assert.equal(commonValues(mixed, 1, 1).ConductedBy, 'Conducted by Rita Gomez')
  const inline = meetingOf({ conductedBy: 'Rita rita.gomez@example.com 0f8fad5b-d9cb-469f-a165-70867728950e' })
  for (const value of [conductedLine(inline), commonValues(inline, 1, 1).ConductedBy]) assert.ok(!/@|\[email\]|\[id\]|[0-9a-f]{8}-[0-9a-f]{4}/.test(value), value)
  assert.ok(!meetingSlides(email).some((slide) => /rita\.gomez|example\.com/.test(slide.body)))
})

test('PIS-07, PIS-11: the build reads the file with the conductor’s rights — a scoped build reads nothing, sample data and a failed read give no slides, a role-blind builder gets the fixed sentence', async () => {
  const file = JSON.stringify({ schema: 1, kind: 'dashboard', id: 'builtin-pireviewsummary', tabs: [], filters: [], blocks: [
    { id: 'b1', title: 'Open tools', type: 'kpi', source: 'tools:master', measure: 'count', slide: true, slideTopic: 'Tool Validation', slidePage: 1 },
    { id: 'b2', title: 'People', type: 'kpi', source: 'builtin:pireviewsummary', measure: 'count', slide: true, slideTopic: 'Summary', slidePage: 1 },
    { id: 'b3', title: 'Not ticked', type: 'kpi', source: 'builtin:pireviewsummary', measure: 'count' }] })
  const summaryRows = [{ person: 'Rita Gomez', features: 3, reviewed: 2, pending: 1, notRead: 0, percent: 67, moves: 1, lastReview: '2026-11-20T10:00:00Z' }]
  const input = { pi: 'PI 26.4', piText: 'PI 26.4', today: '2026-12-15', period, months: ['2026-10'], summaryRows }
  let reads = 0
  const git = { connected: true, readDashboard: async (id) => { reads += 1; assert.equal(id, 'builtin-pireviewsummary'); return { text: file } }, readToolValidations: async () => { reads += 100; return { text: null } } }
  const blind = await insightsReader(git, false, () => false)(input)
  assert.equal(blind.insights.items.length, 2)
  assert.equal(blind.insights.items[0].note, insightNotAvailable, 'the conductor may not see Release Details')
  assert.equal(reads, 1, 'the master list is not even read for a builder who may not see it')
  assert.equal(blind.insights.items[1].kpi, '1')
  const seen = await insightsReader(git, false, (area) => area === 'release')(input)
  assert.equal(seen.insights.items[0].note, insightNoData, 'an empty master list')
  assert.deepEqual(await insightsReader(git, true, () => true)(input), {}, 'sample data')
  assert.deepEqual(await insightsReader({ connected: false }, false, () => true)(input), {}, 'no Git storage')
  assert.deepEqual(await insightsReader(undefined, false, () => true)(input), {})
  const failed = await insightsReader({ connected: true, readDashboard: async () => { throw new Error('token ghp_secret https://x/y') } }, false, () => true)(input)
  assert.equal(failed.insights, undefined); assert.ok(!JSON.stringify(failed).includes('ghp_'))
  assert.equal(await countInsightSlides(git, false), 2)
  assert.equal(await countInsightSlides(git, true), null)
  assert.equal(await countInsightSlides({ connected: true, readDashboard: async () => ({ text: null }) }, false), 0)
})

test('PIS-07, PIS-12: prepareMeeting — the Insights are read only for the full build; a scoped Review has none', async () => {
  let calls = 0
  const insights = async () => { calls += 1; return { insights: { items: [item('a', 'Releases', 1)] } } }
  const base = { pi: 'PI 26.4', rows: [], setup: builtInFormSetup(), start: '2026-09-01', config: null, pat: '', readBlocked: 'x', viewer: { env: { name: 'Rita Gomez' } }, scope: { full: true }, insights }
  const full = await prepareMeeting(base, false).prepare(() => undefined)
  assert.equal(full.meeting.insights.items.length, 1); assert.equal(calls, 1)
  assert.equal(full.meeting.builtBy, 'Rita Gomez'); assert.equal(full.meeting.conductedBy, undefined, 'builtBy is not the marker: Open PI Meeting builds through here too')
  const scoped = await prepareMeeting({ ...base, scope: { full: false, email: 'a@b.c', name: 'Rita Gomez', epics: [] } }, true).prepare(() => undefined)
  assert.equal(scoped.meeting.insights, undefined); assert.equal(calls, 1, 'a scoped Review reads no Insights')
  const none = await prepareMeeting({ ...base, insights: async () => ({ note: 'The Insights of PI Review → Summary could not be read, so the meeting has no Insight slides.' }) }, false).prepare(() => undefined)
  assert.equal(none.meeting.insights, undefined); assert.match(none.readNote, /could not be read/)
})

test('PIS-02, PIS-03: hostile topic and title text is escaped in the slide title and the arrangement item', () => {
  const hostile = '<script>alert(1)</script>'
  const slides = insightSlides({ insights: { items: [item('a', hostile, 1, { title: hostile })] } })
  const html = JSON.stringify(slides.map((slide) => slide.body))
  assert.ok(!html.includes('<script>'))
  assert.equal(slides[0].title, `${cleanTopic(hostile)} – Pg 1`.slice(0, 200))
  assert.ok(slides[0].item.startsWith('insight:'))
})

test('PIS-02: the topic is cut by characters — no half of an emoji is kept in the file or on the slide', () => {
  const topic = `a${'😀'.repeat(45)}`
  const cut = cleanTopic(topic)
  assert.equal([...cut].length, 40)
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(cut), 'no lone surrogate')
  const file = parseDashboard(JSON.stringify({ schema: 1, kind: 'dashboard', id: 'builtin-pireviewsummary', tabs: [], filters: [], blocks: [{ id: 'b1', title: 'K', type: 'kpi', source: 'builtin:pireviewsummary', measure: 'count', slide: true, slideTopic: topic, slidePage: 1 }] }), 'builtin-pireviewsummary', piReviewSourcePattern).dashboard
  assert.equal(file.blocks[0].slideTopic, cut)
})
