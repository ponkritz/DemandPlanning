import test from 'node:test'
import assert from 'node:assert/strict'
import { meetingFeatures, meetingSlides, teamBlock, teamLabel } from '../src/piMeeting.ts'
import { historyNote, hoursAndUtilization, hoursHistoryOf, meetingExec, missingHistoryWhy, piMonths, piSpanOf, teamInputs } from '../src/piMeetingData.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { featureTeams } from '../src/piMeetingTeam.ts'
import { buildHistoryFile, featureChecks, parseHistoryFile, parseHistorySheet, serializeHistory, withHistory } from '../src/history.ts'
import { buildMeetingPptx, featureValues } from '../src/piMeetingPptx.ts'
import { unzip } from '../src/xlsx.ts'
import { personMonths, totals } from '../src/dashboard.ts'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: [] })

// PIR-150…PIR-157 (TC-PIR-150…TC-PIR-158; product owner, 29 Nov 2026: "the tool has come into place from Nov, but the PI started in Oct — how do
// we map the hours for those in the slide?" → Historical hours): the PI Review Meeting's hours, utilization and trends
// take the months before the cut-off of the Historical hours from history-hours.json and the months from the cut-off on
// from Azure DevOps — the HIS-05 merge (withHistory) the Dashboard reads, never both for a month. Synthetic data only.
const setup = builtInFormSetup(), start = '2026-09-01', today = '2026-11-29'
const node = (path, from, to) => ({ name: path.split('\\').at(-1), path: `\\Project\\Iteration\\${path}`, ...(from ? { attributes: { startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` } } : {}) })
// PI 26.3 Jun–Aug, PI 26.4 Sep–Nov (its months Sep, Oct, Nov 2026), PI 27.1 Dec–Feb.
const iterations = [node('PI 26.3', '2026-06-08', '2026-09-06'), node('PI 26.4', '2026-09-07', '2026-11-29'), node('PI 27.1', '2026-11-30', '2027-02-28')]
const base = { organization: 'o', project: 'p', assignedTo: 'Rita Gomez', areaPath: 'p', tags: '', url: '', syncedAt: '' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, state: 'Active', iterationPath: 'p', ...extra })
const tools = wi(100, 'Epic', 'Tools'), audits = wi(110, 'Epic', 'Audits')
const f201 = wi(201, 'Feature', 'Rig upgrade', { parentId: 100, iterationPath: 'p\\PI 26.4', assignedTo: 'Rita Gomez' })
const f211 = wi(211, 'Feature', 'Audit pack', { parentId: 110, iterationPath: 'p\\PI 26.4', assignedTo: 'Ken Ito' })
let next = 1000
const task = (month, parent, hours, who = 'Rita Gomez') => wi(next++, 'Task', `${month} | Time Writing`, { parentId: parent.id, assignedTo: who, originalEstimate: hours, completedWork: hours })
// Azure DevOps: Tools 30 h and Audits 10 h in every month of the PI — Sep and Oct were booked late in Azure DevOps too,
// so they must not count once the history covers them.
const items = [tools, audits, f201, f211,
  task('September 2026', f201, 30), task('October 2026', f201, 30), task('November 2026', f201, 30),
  task('September 2026', f211, 10, 'Ken Ito'), task('October 2026', f211, 10, 'Ken Ito'), task('November 2026', f211, 10, 'Ken Ito'),
]
const capacity = { absenceEpicId: 999, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, npraHoursPerMonth: 0, defaultJoinedOn: '2026-01-01' }
const row = (person, month, epicId, actual, extra = {}) => ({ person, month, epicId, stream: '', activity: 'Planning sheet', actual, ...extra })
const historyOf = (rows, cutoff = '2026-11') => buildHistoryFile({ rows, cutoff, source: 'plan.xlsx', sheet: 'TransformedData', importedBy: 'lead', streamEpics: {}, people: {} }, '2026-11-20T10:00:00Z')
// History: Sep and Oct — Tools 50 h (Rita) and Audits 20 h (Ken) a month; the cut-off is November.
const full = historyOf([row('Rita Gomez', '2026-09', 100, 50), row('Ken Ito', '2026-09', 110, 20), row('Rita Gomez', '2026-10', 100, 50), row('Ken Ito', '2026-10', 110, 20)])
const months = piMonths(piSpanOf(iterations, 'PI 26.4').span)

test('PIR-150: the months before the cut-off from Historical hours, from the cut-off on from Azure DevOps — never both for a month (TC-PIR-150)', () => {
  assert.deepEqual(months, ['2026-09', '2026-10', '2026-11'])
  const { hours } = hoursAndUtilization(items, months, today, capacity, full)
  assert.deepEqual(hours.byMonth.map((entry) => [entry.month, entry.total]), [['2026-09', 70], ['2026-10', 70], ['2026-11', 40]], 'Sep, Oct: history only (70 h, not 70 + 40); Nov: Azure DevOps only')
  assert.equal(hours.total, 180)
  assert.deepEqual(hours.byMonth.map((entry) => Boolean(entry.historical)), [true, true, false])
  // The same rule as the Dashboard (HIS-05): the totals agree with personMonths over withHistory's items.
  assert.deepEqual(hours.history, { cutoff: '2026-11', months: ['2026-09', '2026-10'], missing: [] })
  // History rows from the cut-off on never count, even if the file holds one (only months before the cut-off are kept).
  const late = historyOf([...full.rows, row('Rita Gomez', '2026-11', 100, 500)])
  assert.equal(hoursAndUtilization(items, months, today, capacity, late).hours.total, 180, 'a November row of the history is not counted: Azure DevOps counts from the cut-off')
  // Without Historical hours: Azure DevOps for every month, as before.
  assert.equal(hoursAndUtilization(items, months, today, capacity, null).hours.total, 120)
  assert.equal(hoursAndUtilization(items, months, today, capacity).hours.history, undefined)
})

test('PIR-150: Hours per Epic adds the historical hours to the Epic of the row; Allocation % over both sources (TC-PIR-151)', () => {
  const { hours } = hoursAndUtilization(items, months, today, capacity, full)
  assert.deepEqual(hours.byEpic.map((entry) => [entry.title, entry.epicId, entry.hours, entry.share, Boolean(entry.historical)]), [['Tools', 100, 130, 72.2, true], ['Audits', 110, 50, 27.8, true]])
  // An Epic with only Azure DevOps hours (from the cut-off on) is not marked.
  const onlyTools = historyOf([row('Rita Gomez', '2026-09', 100, 50), row('Rita Gomez', '2026-10', 100, 50)])
  const marked = hoursAndUtilization(items, months, today, capacity, onlyTools).hours.byEpic.map((entry) => [entry.title, Boolean(entry.historical)])
  assert.deepEqual(marked, [['Tools', true], ['Audits', false]])
  // An Epic No not in the fetched data: its own line, without an Epic ID of its own (the history's stand-in).
  const other = hoursAndUtilization(items, months, today, capacity, historyOf([...full.rows, row('Rita Gomez', '2026-10', 777, 8)])).hours.byEpic.find((entry) => entry.title === 'Epic 777')
  assert.deepEqual([other.hours, other.epicId, other.historical], [8, undefined, true])
})

test('PIR-154: utilization over the same capacity months — the history months count their capacity like the Dashboard (TC-PIR-152)', () => {
  const { utilization } = hoursAndUtilization(items, months, today, capacity, full)
  assert.deepEqual(utilization.byMonth.map((entry) => entry.actual), [70, 70, 40])
  assert.deepEqual(utilization.months, months)
  // The Dashboard's own figures over the merged items (withHistory, HIS-05) are the deck's.
  const dashboard = totals(personMonths(withHistory(items, full).items, months, today, capacity))
  assert.equal(utilization.percent, dashboard.actualUtil)
  assert.equal(utilization.capacity, dashboard.capacity)
  assert.equal(utilization.people, 2)
})

test('PIR-153: a month before the cut-off without Historical hours shows "—" with the reason — never 0; it is left out of the team utilization (TC-PIR-153)', () => {
  // Only October in the history: September has no Historical hours (and its Azure DevOps Tasks do not count).
  const october = historyOf([row('Rita Gomez', '2026-10', 100, 50), row('Ken Ito', '2026-10', 110, 20)])
  const { hours, utilization } = hoursAndUtilization(items, months, today, capacity, october)
  assert.deepEqual(hoursHistoryOf(october, months), { cutoff: '2026-11', months: ['2026-10'], missing: ['2026-09'] })
  assert.equal(hours.missingWhy, missingHistoryWhy(['2026-09'], '2026-11'))
  assert.match(hours.missingWhy, /^No Historical hours for Sep 2026: before Nov 2026 only Historical hours count \(Admin → Data & history → Historical hours\), Azure DevOps from Nov 2026 on\.$/)
  const september = hours.byMonth.find((entry) => entry.month === '2026-09')
  assert.ok(september.missing, 'September is marked missing')
  assert.equal(hours.total, 110, 'Oct 70 h + Nov 40 h; September’s 40 h of Azure DevOps are not counted')
  const sepUtil = utilization.byMonth.find((entry) => entry.month === '2026-09')
  assert.equal(sepUtil.percent, null)
  assert.ok(sepUtil.missing)
  const counted = utilization.byMonth.filter((entry) => !entry.missing)
  assert.equal(utilization.capacity, Math.round(counted.reduce((sum, entry) => sum + entry.capacity, 0) * 100) / 100, 'September’s capacity is not set against hours never recorded')
  // The slides: "—" with the reason on Hours per Epic, Utilization (actual and utilization) and the hours trend.
  const exec = meetingExec({ pi: 'PI 26.4', features: [], iterations, items, capacity, today, start, setup, settings: defaultMeetingSettings(), pis: ['p\\PI 26.4', 'p\\PI 26.3'], discussionOf: () => undefined, releases: [], streamEpics: {}, moveOf: () => '', history: october })
  const slides = meetingSlides({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: [], settings: defaultMeetingSettings(), exec })
  const body = (kind) => slides.filter((slide) => slide.kind === kind).map((slide) => slide.body).join('')
  assert.match(body('hours'), /class="missing[^"]*"><strong>—<\/strong> <span>No Historical hours for Sep 2026/)
  assert.match(body('utilization'), /class="missing[^"]*"><strong>—<\/strong> <span>No Historical hours for Sep 2026/)
  const septemberRow = /<tr><td data-value="2026-09">[\s\S]*?<\/tr>/.exec(body('utilization'))[0]
  assert.deepEqual([...septemberRow.matchAll(/<div class="c l1">([^<]*)<\/div>/g)].map((cell) => cell[1]).filter((cell, at) => at !== 2), ['Sep 2026', '—', '—'], 'September’s actual hours and utilization are "—", never 0 h')
  const trend = exec.trends[0]
  assert.deepEqual(trend.points.map((point) => point.label), ['Oct 2026', 'Nov 2026'], 'September is left out of the line')
  assert.match(trend.missing, /No Historical hours for Sep 2026/)
  // Every month before the cut-off without history: the figure itself is "—" with the reason.
  const none = hoursAndUtilization(items, ['2026-09', '2026-10'], today, capacity, historyOf([row('Rita Gomez', '2026-06', 100, 5)]))
  assert.match(none.hours.why, /^No Historical hours for Sep 2026, Oct 2026/)
  assert.equal(none.utilization.percent, null)
})

test('PIR-151: the slide says once "Hours before {cut-off month} from Historical hours"; the rows with Historical hours are marked "incl. historical" (TC-PIR-154)', () => {
  assert.equal(historyNote('2026-11'), 'Hours before Nov 2026 from Historical hours')
  const exec = meetingExec({ pi: 'PI 26.4', features: [], iterations, items, capacity, today, start, setup, settings: defaultMeetingSettings(), pis: ['p\\PI 26.4', 'p\\PI 26.3'], discussionOf: () => undefined, releases: [], streamEpics: {}, moveOf: () => '', history: full })
  assert.equal(exec.historyCutoff, '2026-11')
  const slides = meetingSlides({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: [], settings: defaultMeetingSettings(), exec })
  const body = (kind) => slides.filter((slide) => slide.kind === kind).map((slide) => slide.body).join('')
  for (const kind of ['hours', 'utilization', 'pi-trend']) assert.equal(body(kind).split('Hours before Nov 2026 from Historical hours').length - 1, 1, `${kind}: the note once`)
  assert.equal(slides.filter((slide) => slide.kind === 'trends' && slide.title === 'Actual hours (team, by month)').map((slide) => slide.body).join('').split('Hours before Nov 2026 from Historical hours').length - 1, 1, 'the hours trend: the note once')
  assert.match(body('hours'), /Tools <small class="muted">incl\. historical<\/small>/)
  assert.match(body('hours'), /booked on Epics in the PI’s months, incl\. historical/)
  assert.match(body('utilization'), /Sep 2026 <small class="muted">incl\. historical<\/small>/)
  assert.doesNotMatch(body('utilization'), /Nov 2026 <small class="muted">incl\. historical/)
  // A PI wholly from the cut-off on: no note, no mark — the deck as before.
  const later = meetingExec({ pi: 'PI 27.1', features: [], iterations, items, capacity, today, start, setup, settings: defaultMeetingSettings(), pis: ['p\\PI 27.1', 'p\\PI 26.4'], discussionOf: () => undefined, releases: [], streamEpics: {}, moveOf: () => '', history: full })
  assert.equal(later.hours.history, undefined)
  const laterSlides = meetingSlides({ pi: 'PI 27.1', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: [], settings: defaultMeetingSettings(), exec: later })
  const laterHours = laterSlides.filter((slide) => slide.kind === 'hours').map((slide) => slide.body).join('')
  assert.doesNotMatch(laterHours, /Historical hours|incl\. historical/)
  // …but its PI-over-PI trend compares with PI 26.4, whose hours hold history: the note there, once.
  assert.equal(later.previous.historical, true)
  assert.equal(later.previous.hours, 180)
  assert.equal(laterSlides.filter((slide) => slide.kind === 'pi-trend').map((slide) => slide.body).join('').split('Hours before Nov 2026 from Historical hours').length - 1, 1)
})

test('PIR-152, PIR-157: Team hours on a Feature slide — before the cut-off only the historical rows mapped to the Feature (per person), from the cut-off on Azure DevOps, never both; the Team line says so (TC-PIR-155)', () => {
  // Sep: Rita 50 h mapped to Feature 201; Oct: Ken 15 h mapped to 201, Rita 50 h on the Tools Epic only (no Feature) and
  // 9 h with a Feature ID not in the data (#999, placed by its Epic). Azure DevOps: Rita 30 h on 201 every month.
  const mapped = historyOf([row('Rita Gomez', '2026-09', 100, 50, { featureId: 201 }), row('Ken Ito', '2026-10', 100, 15, { featureId: 201 }), row('Rita Gomez', '2026-10', 100, 50), row('Rita Gomez', '2026-10', 100, 9, { featureId: 999 })])
  const input = teamInputs(items, months, mapped)
  assert.equal(input.from, '2026-11')
  assert.deepEqual(input.months, months)
  const teams = featureTeams(input.items, [{ id: 201, assignedTo: 'Rita Gomez' }], input.months)
  assert.deepEqual(teams.get(201).map((member) => [member.name, member.hours]), [['Rita Gomez', 80], ['Ken Ito', 15]], 'Rita: 50 h mapped (Sep) + 30 h Azure DevOps (Nov) — not the Sep / Oct Azure DevOps Tasks, not the Epic-only or unknown-Feature rows; Ken: his mapped October row')
  // The Epic figures still hold every historical row (mapped or not).
  assert.equal(hoursAndUtilization(items, months, today, capacity, mapped).hours.byEpic.find((entry) => entry.title === 'Tools').hours, 50 + 15 + 50 + 9 + 30)
  // Without rows mapped to the Feature, the months before the cut-off add nothing to its Team (and say so on the line).
  const unmapped = teamInputs(items, months, full)
  assert.deepEqual(featureTeams(unmapped.items, [{ id: 201, assignedTo: 'Rita Gomez' }], unmapped.months).get(201).map((member) => [member.name, member.hours]), [['Rita Gomez', 30]])
  // No history, or a PI from the cut-off on: as before (no note).
  assert.deepEqual(teamInputs(items, months, null), { items, months })
  assert.equal(teamInputs(items, ['2026-12', '2027-01'], full).from, undefined)
  assert.equal(teamLabel('2026-11'), 'Team · hours in the PI (before Nov 2026: only Historical hours mapped to this Feature)')
  assert.equal(teamLabel(), 'Team · hours in the PI')
  const block = teamBlock(teams.get(201), '2026-11').take(1000, true).piece.html
  assert.match(block, /<strong>Team · hours in the PI \(before Nov 2026: only Historical hours mapped to this Feature\)<\/strong>/)
  // The Feature slide of the deck.
  const review = `Feature Review for PI 26.4\nLearnings of PI 26.4:\n- calibrate first\nStruggles of PI 26.4:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1 : No\nAdvise to discuss the Feature during the Review meeting: Discuss during Meeting`
  const discussion = { state: 'done', comments: [{ id: 1, date: '2026-11-20T09:00:00Z', text: review, author: 'Rita Gomez <rita.gomez@example.com>' }], capped: false, readAt: '2026-11-29T09:00:00Z' }
  const features = meetingFeatures([{ item: f201, epic: tools }], () => discussion, setup, start, 'PI 26.4').map((feature) => ({ ...feature, team: teams.get(201), teamFrom: '2026-11' }))
  const slides = meetingSlides({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features, settings: shownSettings() })
  const featureSlide = slides.find((slide) => slide.title === '#201 Rig upgrade')
  assert.match(featureSlide.body, /before Nov 2026: only Historical hours mapped to this Feature/)
  assert.match(featureSlide.body, /Rita Gomez <small>\(owner\)<\/small> <span class="num">80 h<\/span>/)
})

test('PIR-157: the import reads a Feature column — headed "Feature", "Feature ID", "feature no" (any case) — keeps a positive ID, lists a malformed one and keeps the row by its Epic; read back, older files stay valid (TC-PIR-158)', () => {
  for (const heading of ['Feature', 'Feature ID', 'feature  no', 'FEATURE NR.']) {
    const sheet = [['QA/QE', 'Month(Date)', 'Epic No', heading, 'Actual'], ['Rita Gomez', '2026-10-01', '100', '#201', '8'], ['Ken Ito', '2026-10-01', '100', 'Rig upgrade', '4'], ['Ana Silva', '2026-10-01', '100', '', '2']]
    const parsed = parseHistorySheet(sheet, '2026-11')
    assert.deepEqual(parsed.rows.map((entry) => [entry.person, entry.featureId, entry.epicId]), [['Rita Gomez', 201, 100], ['Ken Ito', undefined, 100], ['Ana Silva', undefined, 100]], heading)
    assert.deepEqual(parsed.unreadable, [{ row: 3, column: 'Feature No', value: 'Rig upgrade' }], `${heading}: the malformed Feature listed, the row kept by its Epic`)
  }
  // A Feature ID not in the fetched data is listed (HIS-10) and the row counts by its Epic.
  assert.deepEqual(featureChecks([{ person: 'Rita Gomez', month: '2026-10', epicId: 100, featureId: 999, stream: '', activity: '', actual: 9 }], items).missing, [999])
  // Read back: the Feature ID validated like the other fields; a file without it (older) reads as before.
  const file = historyOf([row('Rita Gomez', '2026-10', 100, 8, { featureId: 201 })])
  assert.equal(parseHistoryFile(serializeHistory(file)).rows[0].featureId, 201)
  const bad = JSON.parse(serializeHistory(file)); bad.rows[0].featureId = -3; bad.rows.push({ person: 'Ken Ito', month: '2026-10', epicId: 100, featureId: '201', actual: 4 })
  assert.deepEqual(parseHistoryFile(JSON.stringify(bad)).rows.map((entry) => entry.featureId), [undefined, undefined])
  const old = JSON.parse(serializeHistory(historyOf([row('Ken Ito', '2026-10', 110, 4)])))
  assert.equal(parseHistoryFile(JSON.stringify(old)).rows[0].epicId, 110)
})

test('PIR-150, PIR-155: the cut-off at a PI boundary — a cut-off on the PI’s first month is Azure DevOps only; on the month after the PI, history only (TC-PIR-156)', () => {
  const atStart = historyOf(full.rows.filter((entry) => entry.month < '2026-09'), '2026-09')
  const first = hoursAndUtilization(items, months, today, capacity, atStart)
  assert.equal(first.hours.history, undefined, 'no month of the PI is before the cut-off')
  assert.equal(first.hours.total, 120, 'Azure DevOps for every month, as without history')
  const after = historyOf([...full.rows, row('Rita Gomez', '2026-11', 100, 60)], '2026-12')
  const whole = hoursAndUtilization(items, months, today, capacity, after)
  assert.deepEqual(whole.hours.history, { cutoff: '2026-12', months: ['2026-09', '2026-10', '2026-11'], missing: [] })
  assert.equal(whole.hours.total, 200, 'history only: 70 + 70 + 60, none of the 120 h of Azure DevOps')
  // PI 26.3 (Jun–Aug) wholly before the cut-off without its history: the previous PI's hours are "—" with the reason.
  const exec = meetingExec({ pi: 'PI 26.4', features: [], iterations, items, capacity, today, start, setup, settings: defaultMeetingSettings(), pis: ['p\\PI 26.4', 'p\\PI 26.3'], discussionOf: () => undefined, releases: [], streamEpics: {}, moveOf: () => '', history: full })
  assert.equal(exec.previous.hours, null)
  assert.match(exec.previous.why.hours, /^No Historical hours for Jun 2026, Jul 2026, Aug 2026/)
})

test('PIR-156: the PowerPoint deck shows the same — the note on its hours slides, "incl. historical", "—" with the reason and the Team note (TC-PIR-157)', async () => {
  const october = historyOf([row('Rita Gomez', '2026-10', 100, 50), row('Ken Ito', '2026-10', 110, 20)])
  const exec = meetingExec({ pi: 'PI 26.4', features: [], iterations, items, capacity, today, start, setup, settings: defaultMeetingSettings(), pis: ['p\\PI 26.4', 'p\\PI 26.3'], discussionOf: () => undefined, releases: [], streamEpics: {}, moveOf: () => '', history: october })
  const team = [{ name: 'Rita Gomez', hours: 30, owner: true }]
  const feature = { id: 201, title: 'Rig upgrade', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'none', team, teamFrom: '2026-11' }
  const meeting = { pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: [feature], settings: shownSettings(), exec }
  assert.equal(featureValues(meeting, feature).Team, 'Rita Gomez (owner) 30 h (before Nov 2026: only Historical hours mapped to this Feature)')
  assert.equal(featureValues(meeting, { ...feature, teamFrom: undefined }).Team, 'Rita Gomez (owner) 30 h', 'a PI from the cut-off on: as before')
  const files = await unzip((await buildMeetingPptx(meeting, null, new Date('2026-11-29T10:00:00Z'))).bytes)
  const all = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, bytes]) => new TextDecoder().decode(bytes)).join('')
  assert.match(all, /Hours before Nov 2026 from Historical hours/)
  assert.match(all, /incl\. historical/)
  assert.match(all, /No Historical hours for Sep 2026/)
})
