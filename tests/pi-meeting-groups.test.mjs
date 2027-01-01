import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { buildMeetingHtml, byPersonOrder, groupSections, meetingCounts, meetingFeatures, meetingSlides, personSections, savedMeetingsKey, slideOrder, toneStyle } from '../src/piMeeting.ts'
import { meetingExec } from '../src/piMeetingData.ts'
import { featuresPerGroupSlides, groupCounts, groupTiles, wholeShares } from '../src/piMeetingExec.ts'
import { contrastRatio, deckText, defaultGeneralName, defaultLearningsColour, defaultMeetingSettings, defaultStrugglesColour, discussionColourProblem, generalProblem, groupsProblems, meetingSettingsChanges, meetingSettingsProblems, parseMeetingSettings, readGeneral, safeDiscussionColour, serializeMeetingSettings } from '../src/piMeetingSettings.ts'
import { featureTeams, maxStoryDiscussions, storiesToRead, storyReadNote, storyReviews } from '../src/piMeetingTeam.ts'
import { isStoryReviewFor, storyReviewHeadingIn } from '../src/piReview.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'
import { assigneeOf, comparePeople } from '../src/piMeetingText.ts'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
// PIR-275: General / Misc is not included by default; these tests are about it, so they include it.
// PIR-282: Team dividers and Releases per team is hidden here, so the Sections per person draw the team dividers (PIR-270) these tests are about.
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: ['group-flow'], general: { name: 'General / Misc', epics: [], include: true } })

// PIR-96…PIR-103 (product owner, 29 Nov 2026; TC-PIR-99…TC-PIR-107): the groups of the PI Review Meeting with General /
// Misc, the Features per team slide, the slides by Assigned To, the discussion colours, the Team and the Story reviews.
// Synthetic data only: the groups "Platform Services (PLS)" (Audits #110) and "Quality Tools (QTL)" (Tools #100), the
// Business Management Epic #130 ticked for General / Misc, Plans #120 in no group; PI 26.4 runs 7 Sep to 29 Nov 2026.
const plain = (html) => html.replace(/<(div|span) class="c l\d+"(?: title="[^"]*")?>([\s\S]*?)<\/\1>(?=<\/t[dh]>|<\/li>)/g, '$2').replace(/ class="c l\d+"(?: title="[^"]*")?/g, '').replace(/ class="([^"]*?) c l\d+"(?: title="[^"]*")?/g, ' class="$1"')
const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, state: 'Active', assignedTo: 'Rita Gomez <rita.gomez@example.com>', iterationPath: 'p', ...extra })
const tools = wi(100, 'Epic', 'Tools'), audits = wi(110, 'Epic', 'Audits'), plans = wi(120, 'Epic', 'Plans'), business = wi(130, 'Epic', 'Business Management')
const epics = { 100: tools, 110: audits, 120: plans, 130: business }
const feature = (id, epicId, extra = {}) => wi(id, 'Feature', `Feature ${id}`, { ...(epicId ? { parentId: epicId } : {}), iterationPath: 'p\\PI 26.4', createdDate: '2026-08-01T00:00:00Z', ...extra })
const ken = 'Ken Ito <ken.ito@example.com>', ana = 'Ana Silva', lee = 'Lee Park'
const pi = [
  feature(201, 110, { createdDate: '2026-09-07T08:00:00Z', state: 'Closed', closedDate: '2026-11-29T21:00:00Z' }), // created on the PI's first day, closed on its last
  feature(202, 110, { createdDate: '2026-09-06T23:00:00Z', state: 'Closed', closedDate: '2026-11-30T01:00:00Z', assignedTo: ken }), // created the day before, closed the day after
  feature(203, 110, { createdDate: '2026-11-29T10:00:00Z', state: 'Done', closedDate: '2026-10-01T10:00:00Z', assignedTo: '' }), // created the last day, Done in the PI
  feature(204, 100, { assignedTo: ken, state: 'Resolved', closedDate: '2026-10-01T10:00:00Z' }), // Resolved is finished too
  feature(205, 100, { assignedTo: ana }),
  feature(206, 130, { assignedTo: lee }), feature(207, 120), feature(208, 0, { assignedTo: ana }),
]
const moved = { item: feature(209, 100, { iterationPath: 'p\\PI 27.1', assignedTo: ana, createdDate: '2026-10-02T00:00:00Z' }), epic: tools, movedTo: 'PI 27.1', wasIn: ['p\\PI 26.4', 'p\\PI 27.1'] }
const rows = [...pi.map((item) => ({ item, ...(item.parentId ? { epic: epics[item.parentId] } : {}) })), moved]
const setup = builtInFormSetup(), start = '2026-09-01'
const headed = (move, mode, author = 'Rita Gomez <rita.gomez@example.com>', learnings = 'book the rig early', struggles = 'vendor late') => ({ text: `Feature Review for PI 26.4\nLearnings of PI 26.4:\n- ${learnings}\nStruggles of PI 26.4:\n- ${struggles}\nWhether the feature needs to be shifted to PI 27.1 : ${move}\nAdvise to discuss the Feature during the Review meeting: ${mode}\nAdditional Remarks (If Any):\n- order spares`, author })
const done = (...comments) => ({ state: 'done', comments: comments.map((comment, at) => ({ id: at + 1, date: `2026-11-0${at + 1}T09:00:00Z`, ...comment })), capped: false, readAt: '2026-11-26T10:00:00Z' })
const discussions = {
  'o/p/201': done(headed('Yes', 'Discuss during Meeting')), 'o/p/202': done(headed('No', '', ken)), 'o/p/203': done(headed('Yes', '')),
  'o/p/204': done(headed('No', 'Discuss during Meeting', 'Ana Silva')), 'o/p/205': done(headed('No', 'Discuss during Meeting', ana)), 'o/p/206': done(headed('No', '', lee)),
  'o/p/208': done(headed('No', '', ana)), 'o/p/209': done(headed('No', 'Discuss during Meeting', ana)),
}
const features = meetingFeatures(rows, (key) => discussions[key], setup, start, 'PI 26.4')
const node = (path, from, to) => ({ name: path.split('\\').at(-1), path: `\\p\\Iteration\\${path}`, attributes: { startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` } })
const iterations = [node('PI 26.3', '2026-06-08', '2026-09-06'), node('PI 26.4', '2026-09-07', '2026-11-29')]
const exec = meetingExec({ pi: 'PI 26.4', features, iterations, items: Object.values(epics), today: '2026-11-27', start, setup, settings: defaultMeetingSettings(), pis: ['p\\PI 26.4', 'p\\PI 26.3'], previousFeatures: [], discussionOf: () => undefined, releases: [], streamEpics: {}, moveOf: () => '' })
const pls = { name: 'Platform Services', short: 'PLS', epics: [110] }, qtl = { name: 'Quality Tools', short: 'QTL', epics: [100] }
const grouped = (extra = {}) => ({ ...shownSettings(), teams: [pls, qtl], general: { name: defaultGeneralName, epics: [130], include: true }, ...extra })
const meetingOf = (settings = grouped(), extra = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features, settings, exec, ...extra })
// PIR-247: Topics for discussion is titled by person too — the person's divider is the slide of kind team.
const slideOf = (slides, title) => slides.find((slide) => slide.title === title && slide.kind !== 'topics')

test('PIR-96, PIR-97: General / Misc — the Epics ticked for it and every Feature of no group, always last and only with Features; the name editable; read tolerantly (TC-PIR-99)', () => {
  const sections = groupSections(meetingOf())
  assert.deepEqual(sections.map((section) => [section.label, section.features.map((entry) => entry.id)]), [
    ['Platform Services (PLS)', [201, 202, 203]], ['Quality Tools (QTL)', [204, 205, 209]], ['General / Misc', [206, 207, 208]],
  ], 'Business Management (ticked), Plans (in no group) and a Feature without an Epic')
  assert.equal(sections.at(-1).general.name, 'General / Misc')
  // The name is editable; no Feature left for it: no section.
  assert.equal(groupSections(meetingOf(grouped({ general: { name: 'Other work', epics: [130], include: true } }))).at(-1).label, 'Other work')
  assert.deepEqual(groupSections(meetingOf(grouped({ teams: [pls, { ...qtl, epics: [100, 120, 130] }] }), { features: features.filter((entry) => entry.id !== 208) })).map((section) => section.label), ['Platform Services (PLS)', 'Quality Tools (QTL)'])
  // No groups: no sections, whatever General / Misc holds.
  assert.deepEqual(groupSections(meetingOf(grouped({ teams: [] }))), [])
  // The Agenda names it last; PIR-158: no group divider any more — its Features' slides (in their person's section) name it
  // in the eyebrow.
  const slides = meetingSlides(meetingOf())
  assert.deepEqual([...plain(slides.find((slide) => slide.kind === 'agenda').body).matchAll(/<li>([^<]*)<\/li>/g)].map((found) => found[1]), ['Platform Services (PLS)', 'Quality Tools (QTL)', 'General / Misc'])
  assert.equal(slideOf(slides, 'General / Misc').eyebrow, 'TEAM · 3 OF 3', 'PIR-270: a group divider, General / Misc last')
  assert.equal(slideOf(slides, '#206 Feature 206').eyebrow, 'GENERAL / MISC · REVIEWED · BUSINESS MANAGEMENT · 1 OF 1')
  // The setting: written only when it differs, read back; an Epic of a group or a name of a group refused; tolerant read.
  assert.deepEqual(serializeMeetingSettings(defaultMeetingSettings()).general, { name: defaultGeneralName })
  assert.deepEqual(serializeMeetingSettings(grouped()).general, { name: defaultGeneralName, epics: [130], include: true }, 'PIR-277: include written only when true')
  assert.deepEqual(serializeMeetingSettings(grouped({ general: { name: 'Other work', epics: [] } })).general, { name: 'Other work' })
  const saved = serializePiFormSetup({ ...builtInFormSetup(), meeting: grouped() })
  assert.deepEqual(parsePiFormSetup(saved).meeting.general, { name: 'General / Misc', epics: [130], include: true })
  assert.deepEqual(JSON.parse(saved).meeting.teams, [{ name: 'Platform Services', short: 'PLS', epics: [110] }, { name: 'Quality Tools', short: 'QTL', epics: [100] }], 'the groups keep the stored key `teams`')
  assert.match(generalProblem({ name: 'General / Misc', epics: [110] }, new Set([110])), /Epic #110 already belongs to another team/)
  assert.match(generalProblem({ name: 'quality tools', epics: [] }, new Set(), new Set(['quality tools'])), /is used twice/)
  assert.equal(generalProblem({ name: ' ', epics: [] }), 'General / Misc name: enter a name.')
  assert.deepEqual(groupsProblems([pls], { name: 'General / Misc', epics: [110] }), ['General / Misc: Epic #110 already belongs to another team (an Epic belongs to one team only).'])
  assert.deepEqual(readGeneral({ name: 'Misc', epics: [110] }, [pls]), { general: { name: 'General / Misc', epics: [] }, notes: ['General / Misc: Misc: Epic #110 already belongs to another team (an Epic belongs to one team only) — the default is used.'] })
  assert.deepEqual(readGeneral('x', []).notes, ['General / Misc: not an object — the default is used.'])
  assert.deepEqual(parseMeetingSettings({ teams: [pls], general: { epics: [110] } }).general, { name: 'General / Misc', epics: [] }, 'never refused')
  assert.deepEqual(meetingSettingsChanges(grouped(), grouped({ general: { name: 'Other', epics: [130] } })), ['teams'])
})

// SET-39: the groups are set in PO & Team mapping → Groups; the Agenda sentence stays in Edit meeting presentation…
// (its own change in the commit), and the data stays where it was (meeting.teams, meeting.general, meeting.agenda).
test('SET-39: the Agenda sentence is a change of its own, apart from the groups; the groups keep their keys (TC-SET-25)', () => {
  assert.deepEqual(meetingSettingsChanges(grouped(), grouped({ agenda: 'The groups of PI {PI}' })), ['Agenda sentence'])
  assert.deepEqual(meetingSettingsChanges(grouped(), grouped({ teams: [qtl, pls] })), ['teams'], 'the order of the groups')
  assert.deepEqual(meetingSettingsChanges(grouped(), grouped({ teams: [qtl], agenda: '' })), ['teams', 'Agenda sentence'])
  const saved = JSON.parse(serializePiFormSetup({ ...builtInFormSetup(), meeting: grouped({ agenda: 'The groups of PI {PI}' }) })).meeting
  assert.deepEqual([saved.teams.length, saved.general, saved.agenda], [2, { name: defaultGeneralName, epics: [130], include: true }, 'The groups of PI {PI}'], 'no migration: the same keys of pi-review-form.json')
})

test('PIR-98: the four counts per group — In the PI (moved too), Created during the PI (both ends), Closed (Closed / Done in the PI), Carried forward once; the slide with the chart beside the table and the divider’s KPI cards (TC-PIR-100)', async () => {
  const span = exec.span
  const [platform, quality, general] = groupSections(meetingOf())
  // 201 created on the first day (in), 202 the day before (out), 203 on the last day (in). Closed: 201 on the last day
  // (in), 202 the day after (out), 203 Done in the PI (in). Carried forward: 201 and 203 Move = Yes.
  assert.deepEqual(groupCounts(platform.features, span), { inPi: 3, created: 2, closed: 2, carried: 2 })
  // 209 moved to PI 27.1 (In the PI, created in the PI, carried forward once although reviewed Move = No); 204 Resolved
  // with a Closed Date in the PI is closed (M06-026).
  assert.deepEqual(groupCounts(quality.features, span), { inPi: 3, created: 1, closed: 1, carried: 1 })
  assert.deepEqual(groupCounts(general.features, span), { inPi: 3, created: 0, closed: 0, carried: 0 })
  // A Feature both moved and Move = Yes counts once.
  assert.equal(groupCounts([{ ...features.find((entry) => entry.id === 201), movedTo: 'PI 27.1' }], span).carried, 1)
  // Without the PI's dates Created and Closed are "—", never 0.
  assert.deepEqual(groupCounts(platform.features, undefined), { inPi: 3, created: null, closed: null, carried: 2 })
  // The slide: right after the Agenda; the pie (left) and the table (right) side by side; the totals row.
  // PIR-281: in the default order after the Agenda, the teams' blocks (hidden in this file) and Closure.
  assert.deepEqual(slideOrder.slice(1, 5), ['agenda', 'group-flow', 'closure', 'groups'])
  const slides = meetingSlides(meetingOf())
  assert.deepEqual(slides.slice(0, 4).map((slide) => slide.kind), ['title', 'agenda', 'closure', 'groups'])
  const slide = slides[3], body = plain(slide.body)
  assert.equal(slide.title, 'Features per team')
  assert.equal(slide.eyebrow, 'FEATURES PER TEAM · 3 TEAMS')
  // PIR-108, PIR-109, PIR-279: the one KPI card (In the PI) first, then the pie without a frame beside the table; the four counts stay on the dividers.
  assert.match(body, /^<dl class="tiles n1"><div class="tile"><dt>In the PI<\/dt><dd><strong>9<\/strong>[\s\S]*<\/dl>\n<div class="side-by-side"><div class="side-chart"><figure class="chart"><svg[^>]*aria-label="Features per team: In the PI per team — pie chart">[\s\S]*<\/figure><\/div><div class="side-table"><table class="t"/)
  assert.doesNotMatch(body, /chart-frame|Created during the PI|Carried forward|Closed|Number of Features/)
  assert.deepEqual([...body.matchAll(/<tr><td>([^<]*)<\/td>((?:<td class="num"[^>]*>[^<]*<\/td>){2})<\/tr>/g)].map((found) => `${found[1]}: ${[...found[2].matchAll(/>([^<]*)<\/td>/g)].map((cell) => cell[1]).join(' ')}`), ['Platform Services (PLS): 3 34', 'Quality Tools (QTL): 3 33', 'General / Misc: 3 33'])
  assert.match(body, /<tfoot><tr><th scope="row">All teams<\/th><td class="num">9<\/td><td class="num">100<\/td><\/tr><\/tfoot>/)
  // Without the PI's dates the slide is the same (it no longer shows Created or Closed).
  const bare = plain(meetingSlides(meetingOf(grouped(), { exec: { ...exec, span: undefined, spanWhy: 'The PI’s dates are not known.' } })).find((slide) => slide.kind === 'groups').body)
  assert.doesNotMatch(bare, /The PI’s dates are not known/)
  assert.match(bare, /<tr><td>Platform Services \(PLS\)<\/td><td class="num" data-value="3">3<\/td><td class="num" data-value="34">34<\/td><\/tr>/)
  // PIR-158: a person's divider: the same four numbers for their Features as KPI cards, then Reviewed / Discuss / Offline.
  // Rita Gomez: 201 (created on the first day, closed on the last, Move = Yes) and 207 (not read).
  const divider = plain(slideOf(slides, 'Rita Gomez').body)
  assert.match(divider, /<dt>In the PI<\/dt><dd><strong>2<\/strong>[\s\S]*<dt>Created during the PI<\/dt><dd><strong>1<\/strong>[\s\S]*<dt>Closed<\/dt><dd><strong>1<\/strong>[\s\S]*<dt>Carried forward<\/dt><dd><strong>1<\/strong>/)
  assert.match(divider, /<dt>Reviewed<\/dt><dd><strong>1<\/strong><small>1 not reviewed — in “Features not reviewed”<\/small>/)
  assert.deepEqual(groupTiles(meetingOf(), quality.features).map((tile) => `${tile.label} ${tile.value} ${tile.detail}`)[0], 'In the PI 3 1 moved to a later PI')
  // The file holds no style attribute and no request.
  const html = await buildMeetingHtml(meetingOf())
  assert.doesNotMatch(html, /\sstyle=|https?:/)
})

// PIR-279 (TC-PIR-381): the Features per team slide as a pie chart. The slide maker is called with synthetic groups (only the
// number of Features of each matters); the rounding rule is the largest remainder: each share rounded down to a whole per
// cent, the points left over to 100 go one each to the largest remainders (the earlier group first on a tie).
const pieSlide = (counts, names = counts.map((_, at) => `Group ${at + 1}`), pi = 'PI 26.4') => featuresPerGroupSlides({ pi }, counts.map((count, at) => ({ label: names[at], features: Array.from({ length: count }, () => ({})) }))).map((slide) => ({ ...slide, body: plain(slide.body) }))
const tableShares = (html) => [...plain(html).matchAll(/<tr><td>([^<]*)<\/td><td class="num"[^>]*>(\d+)<\/td><td class="num"[^>]*>([^<]*)<\/td><\/tr>/g)].map((found) => [found[1], Number(found[2]), found[3]])
const legendOf = (html) => [...html.matchAll(/<rect x="[\d.]+" y="[\d.]+" width="12" height="12" rx="2" fill="([^"]+)"><\/rect><text [^>]*class="label">([^<]*)(?:<title>[^<]*<\/title>)?<\/text>/g)].map((found) => ({ colour: found[1], text: found[2] }))

test('PIR-279: no footnote paragraph and one KPI card “In the PI” — the Created, Closed and Carried forward cards, columns and note are gone from the slide', () => {
  const [slide] = pieSlide([12, 8, 5, 5])
  assert.equal(slide.title, 'Features per team')
  assert.match(slide.body, /^<dl class="tiles n1"><div class="tile"><dt>In the PI<\/dt><dd><strong>30<\/strong>/)
  assert.equal((slide.body.match(/<div class="tile">/g) ?? []).length, 1)
  assert.doesNotMatch(slide.body, /class="note|<p[ >]|Created during the PI|Closed|Carried forward|Number of Features|every Feature of the group/)
  assert.ok(slide.body.trimEnd().endsWith('</div>'), 'the slide ends with the pie and its table: nothing below')
})

test('PIR-279: a slice per group with its count and percentage in the legend, in the Agenda’s order; the shares are whole per cent and add up to 100 (largest remainder), the same in the pie and the table', () => {
  const [slide] = pieSlide([12, 8, 5, 5], ['PLS', 'QTL', 'Misc A', 'General / Misc'])
  assert.equal((slide.body.match(/<path /g) ?? []).length, 4, 'a slice per group')
  // 12, 8, 5, 5 of 30: 40, 26.67, 16.67, 16.67 → rounded down 40 + 26 + 16 + 16 = 98; the 2 points left go to the largest remainders (QTL, Misc A) → 40, 27, 17, 16.
  assert.deepEqual(legendOf(slide.body).map((entry) => entry.text), ['PLS — 12 (40 %)', 'QTL — 8 (27 %)', 'Misc A — 5 (17 %)', 'General / Misc — 5 (16 %)'], 'General / Misc last')
  assert.deepEqual(tableShares(slide.body), [['PLS', 12, '40'], ['QTL', 8, '27'], ['Misc A', 5, '17'], ['General / Misc', 5, '16']])
  assert.match(slide.body, /<title>PLS: 12 \(40 %\)<\/title>/, 'the slice’s tooltip')
  for (const counts of [[1, 1, 1], [1, 2, 4, 8, 16, 32], [7, 7, 7, 7, 7, 7, 7], [1, 0, 999], [3, 3], [5, 0, 5]]) {
    const shares = wholeShares(counts)
    assert.equal(shares.reduce((sum, value) => sum + value, 0), 100, `shares of ${counts} add up to 100`)
    assert.deepEqual(tableShares(pieSlide(counts)[0].body).map((row) => Number(row[2])), shares, 'the table shows the same numbers')
  }
  assert.deepEqual(wholeShares([1, 1, 1]), [34, 33, 33], 'a tie goes to the earlier group')
  assert.deepEqual(wholeShares([0, 0]), [0, 0], 'no total: no division by 0')
  assert.match(slide.body, /<tfoot><tr><th scope="row">All teams<\/th><td class="num">30<\/td><td class="num">100<\/td><\/tr><\/tfoot>/)
})

test('PIR-279: a group with 0 Features has no slice and no legend entry, but keeps its table row', () => {
  const [slide] = pieSlide([5, 0, 5], ['Alpha', 'Empty', 'Beta'])
  assert.equal((slide.body.match(/<path /g) ?? []).length, 2)
  assert.deepEqual(legendOf(slide.body).map((entry) => entry.text), ['Alpha — 5 (50 %)', 'Beta — 5 (50 %)'])
  assert.deepEqual(tableShares(slide.body), [['Alpha', 5, '50'], ['Empty', 0, '0'], ['Beta', 5, '50']])
})

test('PIR-279: one group with Features, or a total of 0 — the fixed sentence instead of the pie, the table stays, nothing divides by 0', () => {
  const [one] = pieSlide([9, 0], ['Alpha', 'Empty'])
  assert.match(one.body, /<p>A pie chart needs at least two teams with Features: one team holds all 9 Features\.<\/p>/)
  assert.doesNotMatch(one.body, /<svg|<path/)
  assert.deepEqual(tableShares(one.body), [['Alpha', 9, '100'], ['Empty', 0, '0']])
  assert.match(pieSlide([1])[0].body, /one team holds all 1 Feature\./)
  const [zero] = pieSlide([0, 0, 0], ['A', 'B', 'C'], 'PI 27.1')
  assert.match(zero.body, /No team has Features in PI 27\.1\./)
  assert.doesNotMatch(zero.body, /<svg|<path|NaN|Infinity/)
  assert.match(zero.body, /<dt>In the PI<\/dt><dd><strong>0<\/strong>/)
  assert.deepEqual(tableShares(zero.body), [['A', 0, '—'], ['B', 0, '—'], ['C', 0, '—']])
  assert.match(zero.body, /<th scope="row">All teams<\/th><td class="num">0<\/td><td class="num">—<\/td>/)
  assert.deepEqual(pieSlide([]), [], 'no groups: no slide')
})

test('PIR-279: many groups — every group with Features is in the legend with its own colour (twelve and beyond), the pie is on the first slide only and every table row is kept', () => {
  const counts = Array.from({ length: 12 }, (_, at) => at + 1)
  const [slide] = pieSlide(counts)
  const legend = legendOf(slide.body)
  assert.equal(legend.length, 12, 'all twelve in the legend')
  assert.equal(new Set(legend.map((entry) => entry.colour)).size, 12, 'twelve distinct colours')
  assert.equal(new Set([...slide.body.matchAll(/<path d="[^"]*" fill="([^"]+)"/g)].map((found) => found[1])).size, 12)
  const beyond = pieSlide(Array.from({ length: 30 }, () => 3))
  assert.equal(new Set(legendOf(beyond[0].body).map((entry) => entry.colour)).size, 30, 'thirty groups, thirty colours')
  assert.equal(legendOf(beyond[0].body).length, 30)
  assert.ok(legendOf(beyond[0].body).every((entry) => / — \d+ \(\d+ %\)$/.test(entry.text)), 'the count and the percentage are never clipped')
  const longName = pieSlide([5, 5], ['A very long group name that goes on and on and on and on and on and on', 'B'])[0].body
  assert.ok(legendOf(longName).every((entry) => / — 5 \(50 %\)$/.test(entry.text)) && legendOf(longName)[0].text.includes('…'), 'a long name is cut, its count and percentage stay')
  assert.match(longName, /<title>A very long group name that goes on and on and on and on and on and on — 5 \(50 %\)<\/title><\/text>/, 'the full text in a tooltip')
  assert.deepEqual(beyond.flatMap((page) => tableShares(page.body)).map((row) => row[0]), Array.from({ length: 30 }, (_, at) => `Group ${at + 1}`), 'every table row, in order')
  assert.equal(beyond.filter((page) => page.body.includes('<svg')).length, 1, 'the pie is not split over the slides')
  assert.ok(beyond.length >= 2 && /^Features per team \(1 of \d+\)$/.test(beyond[0].title))
  assert.equal(beyond.filter((page) => page.body.includes('All teams')).length, 1, 'the totals row on the last part')
})

test('PIR-279: a hostile group name is escaped in the legend, the tooltip, the label and the table', () => {
  const hostile = '<img src=x onerror=alert(1)> & "quote"'
  const [slide] = pieSlide([4, 6], [hostile, 'Safe'])
  assert.doesNotMatch(slide.body, /<img/)
  assert.match(slide.body, /&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;quote&quot; — 4 \(40 %\)/)
  assert.doesNotMatch(slide.body, /onerror=alert\(1\)>/)
  assert.doesNotMatch(slide.body, /\sstyle=|https?:/)
})

test('PIR-158, PIR-99: with groups the Feature slides are grouped per Assigned To — a divider per person (name order, Unassigned last), then their Features in today’s order, the eyebrow naming the Feature’s group (TC-PIR-161)', () => {
  assert.equal(assigneeOf(''), 'Unassigned')
  assert.equal(assigneeOf(ken), 'Ken Ito')
  assert.deepEqual(['Unassigned', 'rita Gomez', 'Ana Silva', 'Ken Ito'].sort(comparePeople), ['Ana Silva', 'Ken Ito', 'rita Gomez', 'Unassigned'])
  // One section per person with a Feature in the PI (every status), people by name, Unassigned last.
  assert.deepEqual(personSections(meetingOf()).map((section) => [section.name, section.features.map((entry) => entry.id)]), [
    ['Ana Silva', [205, 208, 209]], ['Ken Ito', [202, 204]], ['Lee Park', [206]], ['Rita Gomez', [201, 207]], ['Unassigned', [203]],
  ])
  const slides = meetingSlides(meetingOf())
  const team = slides.filter((slide) => ['team', 'discuss', 'reviewed'].includes(slide.kind))
  // PIR-270: with groups the people follow their first group (then name), each group's divider in front of them.
  assert.deepEqual(team.map((slide) => `${slide.title} · ${slide.eyebrow}`), [
    'Platform Services · TEAM · 1 OF 3',
    'Ken Ito · ASSIGNED TO · 1 OF 5', '#204 Feature 204 · QTL · DISCUSS DURING MEETING · 1 OF 1', '#202 Feature 202 · PLS · REVIEWED · AUDITS · 1 OF 1',
    'Rita Gomez · ASSIGNED TO · 2 OF 5', '#201 Feature 201 · PLS · DISCUSS DURING MEETING · 1 OF 1',
    'Unassigned · ASSIGNED TO · 3 OF 5', '#203 Feature 203 · PLS · REVIEWED · AUDITS · 1 OF 1',
    'Quality Tools · TEAM · 2 OF 3',
    'Ana Silva · ASSIGNED TO · 4 OF 5', '#205 Feature 205 · QTL · DISCUSS DURING MEETING · 1 OF 2', '#209 Feature 209 · QTL · DISCUSS DURING MEETING · 2 OF 2', '#208 Feature 208 · GENERAL / MISC · REVIEWED · NO EPIC · 1 OF 1',
    'General / Misc · TEAM · 3 OF 3',
    'Lee Park · ASSIGNED TO · 5 OF 5', '#206 Feature 206 · GENERAL / MISC · REVIEWED · BUSINESS MANAGEMENT · 1 OF 1',
  ])
  // The divider names the person (no person heading on the Feature slides) and the groups of their Features.
  assert.equal(team.some((slide) => /class="person/.test(slide.body)), false)
  assert.match(plain(slideOf(slides, 'Ana Silva').body), /Teams: Quality Tools \(QTL\), General \/ Misc/)
  // Within a person: Discuss during Meeting first, then the reviewed ones by Epic.
  assert.deepEqual(byPersonOrder({ ...meetingOf(), features: features.filter((entry) => [204, 202].includes(entry.id)).map((entry) => ({ ...entry, assignedTo: 'Ken Ito' })) }).map((entry) => entry.id), [204, 202])
})

test('PIR-166: without groups the Feature slides are grouped per Assigned To too — the same people and order as with groups, no group names, each Feature slide once; the Slides order works the same (TC-PIR-168)', async () => {
  const flat = meetingOf(shownSettings())
  // The same sections as with groups: people by name, Unassigned last, every Feature of the PI in its person's section.
  assert.deepEqual(personSections(flat), personSections(meetingOf()))
  const slides = meetingSlides(flat)
  assert.equal(slides.some((slide) => ['agenda', 'groups'].includes(slide.kind)), false, 'no Agenda, no Features per team')
  const team = slides.filter((slide) => ['team', 'discuss', 'reviewed'].includes(slide.kind))
  assert.deepEqual(team.map((slide) => `${slide.title} · ${slide.eyebrow}`), [
    'Ana Silva · ASSIGNED TO · 1 OF 5', '#205 Feature 205 · DISCUSS DURING MEETING · 1 OF 2', '#209 Feature 209 · DISCUSS DURING MEETING · 2 OF 2', '#208 Feature 208 · REVIEWED · NO EPIC · 1 OF 1',
    'Ken Ito · ASSIGNED TO · 2 OF 5', '#204 Feature 204 · DISCUSS DURING MEETING · 1 OF 1', '#202 Feature 202 · REVIEWED · AUDITS · 1 OF 1',
    'Lee Park · ASSIGNED TO · 3 OF 5', '#206 Feature 206 · REVIEWED · BUSINESS MANAGEMENT · 1 OF 1',
    'Rita Gomez · ASSIGNED TO · 4 OF 5', '#201 Feature 201 · DISCUSS DURING MEETING · 1 OF 1',
    'Unassigned · ASSIGNED TO · 5 OF 5', '#203 Feature 203 · REVIEWED · AUDITS · 1 OF 1',
  ])
  // Each Feature slide once (the same Features as with groups); the sections one block after the executive slides.
  const titles = (list) => list.filter((slide) => slide.kind === 'discuss' || slide.kind === 'reviewed').map((slide) => slide.title)
  assert.equal(new Set(titles(slides)).size, titles(slides).length, 'no Feature slide twice')
  assert.deepEqual(titles(slides).sort(), titles(meetingSlides(meetingOf())).sort())
  const kinds = slides.map((slide) => slide.kind), first = kinds.indexOf('team'), after = kinds.findIndex((kind, at) => at > first && !['team', 'discuss', 'reviewed'].includes(kind))
  assert.ok(kinds.lastIndexOf('long-running') < first, 'after the executive slides')
  assert.equal(kinds[after], 'person-themes', 'PIR-203: then Learnings and Struggles per person')
  assert.equal(kinds.slice(after).some((kind) => ['team', 'discuss', 'reviewed'].includes(kind)), false, 'one block')
  // The divider names the person's Epics instead of groups; the not-reviewed Features stay on their one list.
  const ana = plain(slideOf(slides, 'Ana Silva').body)
  assert.match(ana, /Epics: Tools, No Epic/)
  assert.doesNotMatch(ana, /Groups:/)
  assert.ok(slides.some((slide) => slide.kind === 'not-reviewed' && /207/.test(slide.body)))
  assert.equal(slides.some((slide) => /class="person/.test(slide.body)), false, 'no person heading: the divider names the person')
  // PIR-106: the Slides order and Show work the same without groups — moved up as one block, hidden as one block.
  const moved = meetingSlides(meetingOf({ ...shownSettings(), slideOrder: ['title', 'team', ...slideOrder.filter((kind) => kind !== 'title' && kind !== 'team')] }))
  assert.deepEqual(moved.slice(0, 2).map((slide) => `${slide.kind}: ${slide.title}`), ['title: PI Review Meeting — PI 26.4', 'team: Ana Silva'])
  assert.equal(meetingSlides(meetingOf({ ...defaultMeetingSettings(), hiddenSlides: ['team'] })).some((slide) => ['team', 'discuss', 'reviewed'].includes(slide.kind)), false)
  // A saved order or hidden list naming the retired kinds Discuss during Meeting / Reviewed Features is read without them.
  const older = parseMeetingSettings({ slideOrder: ['title', 'discuss', 'reviewed', 'summary'], hiddenSlides: ['discuss', 'reviewed'] })
  assert.equal(older.slideOrder.includes('discuss') || older.slideOrder.includes('reviewed') || older.hiddenSlides.length > 0, false)
  assert.deepEqual(titles(meetingSlides(meetingOf(older))).sort(), titles(slides).sort(), 'their Features still shown, once')
  assert.match(await buildMeetingHtml(flat), /Ana Silva/)
})

test('PIR-99, PIR-247: Topics for discussion — one table per Assigned To, the same points joined with the Features’ titles, without When or Raised by; a long table runs on with nothing cut (TC-PIR-102)', () => {
  // PIR-246, PIR-247 (changed 13 Dec 2026): one table per Assigned To on a slide of their own, the points grouped as on
  // Learnings and Struggles per person; no Raised by (the review is the Assigned To's), no date.
  const slides = meetingSlides(meetingOf()).filter((entry) => entry.kind === 'topics')
  assert.deepEqual(slides.map((slide) => `${slide.eyebrow} | ${slide.title}`), ['TOPICS FOR DISCUSSION · 1 OF 3 | Ana Silva', 'TOPICS FOR DISCUSSION · 2 OF 3 | Ken Ito', 'TOPICS FOR DISCUSSION · 3 OF 3 | Rita Gomez'])
  const body = plain(slides[0].body)
  assert.doesNotMatch(body, />When<|Raised by/)
  assert.deepEqual([...body.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map((found) => found[1]), ['Point', 'Features'])
  // Ana's two Features wrote the same points: each point once, with both titles; a Learning on the light green, a Struggle
  // on the light red, a Remark plain.
  assert.match(body, /<tr class="tone-learnings"><td>book the rig early<\/td><td>#205 Feature 205, #209 Feature 209<\/td><\/tr>/)
  assert.match(body, /<tr class="tone-struggles"><td>vendor late<\/td><td>#205 Feature 205, #209 Feature 209<\/td><\/tr>/)
  // PIR-246, PIR-247 (changed by PIR-281): Additional Remarks are never on the slide.
  assert.doesNotMatch(body, /order spares|Additional Remarks/)
  // A long list runs on, nothing cut: the heading row repeated "(continued)".
  const long = features.map((entry) => entry.id === 205 ? { ...entry, review: { ...entry.review, learnings: Array.from({ length: 30 }, (_, at) => `point ${at + 1}`).join('\n') } } : entry)
  const pages = meetingSlides({ ...meetingOf(), features: long }).filter((entry) => entry.kind === 'topics' && entry.title.startsWith('Ana Silva'))
  assert.ok(pages.length >= 2)
  assert.match(plain(pages[1].body), /<tr class="group"><th scope="colgroup" colspan="2">Learnings <small>\(continued\)<\/small>/)
  assert.equal(pages.map((page) => page.body).join('').match(/point \d+</g).length, 30)
})

test('PIR-100: the discussion colours — #rrggbb with 4.5:1 for the slide text, refused with the reason, read tolerantly, only the validated value in the file’s styles (TC-PIR-103)', async () => {
  assert.equal(deckText, '#1b2430')
  assert.equal(defaultLearningsColour, '#e8f5e9')
  assert.equal(defaultStrugglesColour, '#fdecea')
  assert.ok(contrastRatio(defaultLearningsColour, deckText) >= 4.5 && contrastRatio(defaultStrugglesColour, deckText) >= 4.5)
  assert.equal(discussionColourProblem('Learnings colour', '#e8f5e9'), '')
  assert.match(discussionColourProblem('Struggles colour', '#5a1010'), /^Struggles colour #5a1010: the slide text \(#1b2430\) on it has a contrast of 1\.\d\d:1, below the 4\.5:1 of WCAG AA/)
  assert.match(discussionColourProblem('Learnings colour', 'green'), /is not a colour written #rrggbb/)
  assert.match(meetingSettingsProblems({ ...defaultMeetingSettings(), learningsColour: '#333333' }).join(' '), /Learnings colour #333333/)
  // Written only when not the default; read back lower case; a bad colour of the file left out with a note.
  { const out = serializeMeetingSettings({ ...defaultMeetingSettings(), strugglesColour: '#ffe0e0' }); assert.deepEqual([out.strugglesColour, out.learningsColour], ['#ffe0e0', defaultLearningsColour]) }
  assert.equal(parseMeetingSettings({ learningsColour: '#D7F0DA' }).learningsColour, '#d7f0da')
  const hostile = parseMeetingSettings({ learningsColour: 'red;}body{display:none', strugglesColour: '#101010' })
  assert.equal(hostile.learningsColour, '#e8f5e9')
  assert.equal(hostile.strugglesColour, '#fdecea')
  assert.equal(hostile.colourNotes.length, 2)
  assert.match(hostile.colourNotes[1], /Struggles colour #101010: .* — the default #fdecea is used\.$/)
  assert.deepEqual(meetingSettingsChanges(hostile, { ...hostile, colourNotes: undefined }), ['discussion colours'])
  // Even a value that bypassed the reader never reaches the styles.
  assert.equal(safeDiscussionColour('red;}x{', '#e8f5e9'), '#e8f5e9')
  assert.equal(safeDiscussionColour('#ABCDEF', '#e8f5e9'), '#abcdef')
  assert.doesNotMatch(toneStyle({ learningsColour: 'red;}body{display:none}', strugglesColour: '#000000' }), /red|display:none|#000000/)
  // The deck: the Learnings and Struggles of a Feature slide on their colours; Additional Remarks not.
  const settings = grouped({ learningsColour: '#d7f0da', strugglesColour: '#ffe0e0' })
  const html = await buildMeetingHtml(meetingOf(settings))
  assert.match(html, /\.tone-learnings,\.themes\.tone-learnings li,tr\.tone-learnings td\{background:#d7f0da\}/)
  assert.match(html, /\.tone-struggles,\.themes\.tone-struggles li,tr\.tone-struggles td\{background:#ffe0e0\}/)
  const slide = meetingSlides(meetingOf(settings)).find((entry) => entry.title === '#201 Feature 201')
  assert.match(slide.body, /<section class="part tone tone-learnings"><h3>Learnings<\/h3>/)
  assert.match(slide.body, /<section class="part tone tone-struggles"><h3>Struggles<\/h3>/)
  assert.match(slide.body, /<section class="part"><h3>Additional Remarks<\/h3>/)
  assert.match(meetingSlides(meetingOf(settings)).find((entry) => entry.kind === 'learnings').body, /<ul class="themes tone tone-learnings">/)
  assert.match(meetingSlides(meetingOf(settings)).find((entry) => entry.kind === 'struggles').body, /<ul class="themes tone tone-struggles">/)
})

test('PIR-102: the Team of a Feature — everyone Assigned To a User Story or Task under it (not Removed), the owner first, with the hours of the PI’s month Tasks (TC-PIR-104)', async () => {
  const items = [...pi,
    wi(301, 'User Story', 'Rig booking', { parentId: 201, assignedTo: ken }), wi(302, 'Task', 'Book the rig', { parentId: 301, assignedTo: lee }),
    wi(303, 'Task', 'September 2026 | Time Writing', { parentId: 201, assignedTo: ken, completedWork: 12 }), wi(304, 'Task', 'October 2026 | Time Writing', { parentId: 301, assignedTo: ken, completedWork: 8.5 }),
    wi(305, 'Task', 'August 2026 | Time Writing', { parentId: 201, assignedTo: ken, completedWork: 40 }), // not a month of the PI
    wi(306, 'Task', 'November 2026 | Time Writing', { parentId: 201, assignedTo: 'Rita Gomez <rita.gomez@example.com>', completedWork: 20 }),
    wi(307, 'User Story', 'Removed story', { parentId: 201, assignedTo: 'Zoe Removed', state: 'Removed' }), wi(308, 'Task', 'Unassigned task', { parentId: 201, assignedTo: '' }),
    wi(309, 'Task', 'Regular work', { parentId: 201, assignedTo: ana, completedWork: 5 }), // not a month Task: no hours
  ]
  const teams = featureTeams(items, [{ id: 201, assignedTo: 'Rita Gomez <rita.gomez@example.com>' }, { id: 205, assignedTo: '' }], ['2026-09', '2026-10', '2026-11'])
  assert.deepEqual(teams.get(201), [{ name: 'Rita Gomez', hours: 20, owner: true }, { name: 'Ana Silva', hours: 0 }, { name: 'Ken Ito', hours: 20.5 }, { name: 'Lee Park', hours: 0 }])
  assert.equal(teams.has(205), false, 'nobody: no Team')
  // The PI's months not known: the people without hours.
  assert.deepEqual(featureTeams(items, [{ id: 201, assignedTo: '' }], null).get(201).map((member) => `${member.name} ${member.hours}`), ['Ana Silva null', 'Ken Ito null', 'Lee Park null', 'Rita Gomez null'])
  // On the slide: after the facts, the owner marked, display names only.
  const withTeam = features.map((entry) => entry.id === 201 ? { ...entry, team: teams.get(201) } : entry)
  const slide = meetingSlides(meetingOf(grouped(), { features: withTeam })).find((entry) => entry.title === '#201 Feature 201')
  assert.match(plain(slide.body), /<p class="team"><strong>Team · hours in the PI<\/strong> <span class="member">Rita Gomez <small>\(owner\)<\/small> <span class="num">20 h<\/span><\/span> · <span class="member">Ana Silva <span class="num">0 h<\/span><\/span> · <span class="member">Ken Ito <span class="num">20\.5 h<\/span><\/span>/)
  assert.ok(slide.body.indexOf('class="team') > slide.body.indexOf('<dl class="facts"') && slide.body.indexOf('class="team') < slide.body.indexOf('tone-learnings'))
  assert.doesNotMatch(await buildMeetingHtml(meetingOf(grouped(), { features: withTeam })), /@example\.com/)
})

test('PIR-101, PIR-103: Story reviews — headed "Story Review for PI …" on the member’s User Story, split like a Feature review, shown after the owner’s, never counted as a review; the Stories read capped (TC-PIR-105)', () => {
  // The heading: strict, the word Story; a Feature heading or the words alone are no Story review.
  assert.deepEqual(storyReviewHeadingIn('**Story Review for PI 26.4**\nLearnings:\n- a'), { pi: 'PI 26.4', body: 'Learnings:\n- a' })
  assert.equal(storyReviewHeadingIn('Feature Review for PI 26.4\nLearnings: a'), undefined)
  assert.equal(storyReviewHeadingIn('Story Review\nLearnings: a'), undefined)
  assert.equal(storyReviewHeadingIn('Story Review for PI 26.4 was postponed'), undefined)
  assert.equal(isStoryReviewFor({ text: 'Story Review for PI 2026.4\nLearnings: a' }, 'PI 26.4'), true)
  assert.equal(isStoryReviewFor({ text: 'Story Review for PI 26.3\nLearnings: a' }, 'PI 26.4'), false)
  const story = (id, parentId, assignedTo, state = 'Active') => wi(id, 'User Story', `Story ${id}`, { parentId, assignedTo, state })
  const stories = storiesToRead([...pi, story(311, 201, ken), story(312, 201, lee), story(313, 205, ana), story(314, 201, 'X', 'Removed'), wi(315, 'Task', 'Task', { parentId: 311 })], [201, 205])
  assert.deepEqual(stories.stories.map((entry) => [entry.story.id, entry.featureId]), [[311, 201], [312, 201], [313, 205]])
  assert.equal(stories.over, 0)
  const capped = storiesToRead([...pi, ...Array.from({ length: maxStoryDiscussions + 5 }, (_, at) => story(1000 + at, 201, ken))], [201])
  assert.equal(capped.stories.length, maxStoryDiscussions)
  assert.equal(capped.over, 5)
  assert.equal(storyReadNote(2, 5, 'the read failed'), ' 2 Story Discussions were not read (the read failed): their Story reviews are left out. 5 User Stories over the limit of 200 were not read for Story reviews.')
  assert.equal(storyReadNote(0, 0), '')
  const storyComment = (text, date = '2026-11-10T09:00:00Z', author = ken) => ({ id: Number(date.slice(8, 10)), date, text, author })
  const storyDiscussions = {
    'o/p/311': done(storyComment('Story Review for PI 26.4\nLearnings of PI 26.4:\n- pair on the rig\nStruggles of PI 26.4:\n- parts late\nAdditional Remarks (If Any):\n- none yet', '2026-11-05T09:00:00Z'), storyComment('Story Review for PI 26.4\nLearnings of PI 26.4:\n- pair on the rig early\nStruggles of PI 26.4:\n- parts late')),
    'o/p/312': done(storyComment('Learnings: not headed', '2026-11-05T09:00:00Z', lee)),
    'o/p/313': { state: 'error', error: 'Server error' },
  }
  const reviews = storyReviews(stories.stories, (key) => storyDiscussions[key], setup, start, 'PI 26.4')
  assert.deepEqual([...reviews.keys()], [201])
  assert.deepEqual(reviews.get(201).map((entry) => ({ ...entry, date: '' })), [{ storyId: 311, storyTitle: 'Story 311', author: 'Ken Ito', date: '', from: 'Headings', learnings: 'pair on the rig early', struggles: 'parts late', remarks: '' }], 'the latest one; not headed: none')
  // Before the start date: ignored.
  assert.equal(storyReviews(stories.stories, (key) => storyDiscussions[key], setup, '2026-11-20', 'PI 26.4').size, 0)
  // On the slide: after the owner's review and byline, under the member's name, on the same colours.
  const withStories = features.map((entry) => entry.id === 201 ? { ...entry, storyReviews: reviews.get(201) } : entry)
  const meeting = meetingOf(grouped(), { features: withStories })
  const slide = meetingSlides(meeting).find((entry) => entry.title === '#201 Feature 201'), body = plain(slide.body)
  assert.match(body, /<p class="byline">Review by Rita Gomez, [^<]*<\/p>\n<p class="story-head">Story review · Ken Ito · #311 Story 311 · [^<]*<\/p>\n<div class="columns"><section class="part tone tone-learnings"><h3>Learnings<\/h3><p>pair on the rig early<\/p><\/section><section class="part tone tone-struggles"><h3>Struggles<\/h3><p>parts late<\/p><\/section><\/div>/)
  // Never a review of the Feature: the counts and Review completion are the same with or without Story reviews.
  assert.deepEqual(meetingCounts(withStories), meetingCounts(features))
  assert.equal(meetingSlides(meeting).find((entry) => entry.kind === 'completion').body, meetingSlides(meetingOf()).find((entry) => entry.kind === 'completion').body)
})

test('PIR-96, PIR-98, PIR-166: a deck without groups is still valid — no Agenda, no Features per group; the sections per person (TC-PIR-107)', async () => {
  const flat = meetingOf(shownSettings())
  const slides = meetingSlides(flat)
  assert.equal(slides.some((slide) => ['agenda', 'groups'].includes(slide.kind)), false)
  assert.ok(slides.some((slide) => slide.kind === 'team'))
  assert.ok(slides.some((slide) => slide.kind === 'discuss') && slides.some((slide) => slide.kind === 'reviewed'))
  // General / Misc set without any group: still the deck without groups.
  assert.deepEqual(meetingSlides(meetingOf({ ...shownSettings(), general: { name: 'Misc', epics: [130] } })).map((slide) => slide.title), slides.map((slide) => slide.title))
  // An older settings object without general / colours (an older caller) builds the same deck.
  const older = { ...shownSettings() }
  delete older.general; delete older.learningsColour; delete older.strugglesColour
  assert.deepEqual(meetingSlides(meetingOf(older)).map((slide) => slide.title), slides.map((slide) => slide.title))
  const html = await buildMeetingHtml(meetingOf(older))
  assert.match(html, /\.tone-learnings,[^{]*\{background:#e8f5e9\}/)
})

// PM-14, PM-15, PM-19, PM-20, PM-21, PM-23 (30 Nov 2026, KB-210…KB-215; TC-PIR-220…TC-PIR-225): the slide content of the
// independent review's "slide content correctness" findings. Synthetic data only.
const reviewOf = (mode = '') => ({ author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveValue: 'No', movePi: '', mode, reviewMode: mode, remarks: '', fields: [], text: '' })
const plainFeature = (id, assignedTo, extra = {}) => ({ id, title: `Feature ${id}`, epic: 'Tools', epicId: 100, assignedTo, state: 'Active', status: 'reviewed', review: reviewOf(), ...extra })
const plainMeeting = (list, extra = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: list, settings: shownSettings(), ...extra })

test('PM-14: with a Product Owner the four facts of a Feature slide sit on four columns, as measured (TC-PIR-220)', async () => {
  const meeting = plainMeeting([plainFeature(201, 'Rita Gomez')], { owners: { 100: 'Lee Park' } })
  const html = await buildMeetingHtml(meeting)
  assert.match(html, /\.facts\.n4\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)\}/)
  const feature = meetingSlides(meeting).find((slide) => /<dt>Product Owner<\/dt>/.test(slide.body))
  assert.match(feature.body, /<dl class="facts n4"><div><dt>Epic<\/dt>[\s\S]*?<dt>Product Owner<\/dt>[\s\S]*?<dt>Assigned to<\/dt>[\s\S]*?<dt>State<\/dt>/)
  // Without Product Owners: three facts on the three columns, as before.
  const three = meetingSlides(plainMeeting([plainFeature(201, 'Rita Gomez')])).find((slide) => /<dt>State<\/dt>/.test(slide.body))
  assert.match(three.body, /<dl class="facts"><div><dt>Epic/)
})

test('PM-15, PIR-247: a long Feature title in Topics for discussion is shown whole in the Features column, no filler (TC-PIR-221)', () => {
  const long = 'Calibration of every rig in the lab with the vendor before the audit week and the spares ordered for each line of the plant'
  const slide = meetingSlides(plainMeeting([plainFeature(201, 'Rita Gomez', { title: long, review: reviewOf('Discuss during Meeting') })])).find((entry) => entry.kind === 'topics')
  // PIR-247 (changed 13 Dec 2026): the Features column holds the titles (no ID box); the whole title, no filler.
  assert.match(slide.body, new RegExp(`<td><div class="c l\\d">#201 ${long}</div></td>`))
  assert.doesNotMatch(slide.body, /xxx/)
})

test('PM-19: person sections use the arrangement’s key — letter case merges, e-mail-only names stay "Unknown" (nothing from the address), a person called "Unassigned" is not the unassigned Features (TC-PIR-222)', () => {
  const meeting = plainMeeting([
    plainFeature(201, 'Ana Silva'), plainFeature(202, 'ana silva'), plainFeature(203, 'ken.ito@example.com'), plainFeature(204, 'lee.park@example.com'),
    plainFeature(205, 'Unassigned'), plainFeature(206, ''),
  ])
  const sections = personSections(meeting)
  assert.deepEqual(sections.map((section) => [section.name, section.key, section.features.map((entry) => entry.id)]), [
    ['Ana Silva', 'person:ana silva', [201, 202]], ['Unknown', 'person:unknown', [203, 204]],
    ['Unassigned', 'person:unassigned', [206]], ['Unassigned', 'person:unassigned (named)', [205]],
  ])
  assert.equal(new Set(sections.map((section) => section.key)).size, sections.length, 'one section per key: Move and Hide act on one')
  // The slides carry the same keys (one divider per section); no e-mail address reaches them.
  const slides = meetingSlides(meeting).filter((slide) => slide.kind === 'team')
  assert.deepEqual([...new Set(slides.map((slide) => slide.section))], sections.map((section) => section.key))
  assert.equal(slides.filter((slide) => slide.item === 'divider').length, sections.length)
  assert.doesNotMatch(slides.map((slide) => slide.body).join(''), /@example\.com|ken\.ito|lee\.park/, 'nothing derived from an e-mail address')
  assert.equal(assigneeOf('Rita Gomez <rita.gomez@example.com>'), 'Rita Gomez', 'a display name is kept')
})

test('PM-20: an Assigned To of only spaces is "Unassigned" on the divider, the Feature slide and the Features not reviewed (TC-PIR-223)', () => {
  const meeting = plainMeeting([plainFeature(201, '   '), plainFeature(202, ' \t ', { status: 'none', review: undefined })])
  const slides = meetingSlides(meeting)
  assert.equal(personSections(meeting)[0].name, 'Unassigned')
  assert.match(slides.find((slide) => /<dt>Assigned to<\/dt>/.test(slide.body)).body, /<dt>Assigned to<\/dt><dd[^>]*>Unassigned<\/dd>/)
  assert.match(plain(slides.find((slide) => slide.kind === 'not-reviewed').body), /<td>Unassigned<\/td>/)
  assert.doesNotMatch(slides.map((slide) => slide.body).join(''), /Unknown/)
})

test('PM-21: Summary by Epic has a row per Epic ID — two Epics with the same title stay two rows, each with its Product Owner (TC-PIR-224)', () => {
  const meeting = plainMeeting([plainFeature(201, 'Ana Silva'), plainFeature(202, 'Ken Ito', { epicId: 140 })], { owners: { 100: 'Lee Park', 140: 'Rita Gomez' } })
  const body = plain(meetingSlides(meeting).find((slide) => slide.title === 'Summary by Epic').body)
  assert.deepEqual([...body.matchAll(/<tr><td>(Tools)<\/td><td>([^<]+)<\/td><td class="num"[^>]*>(\d+)<\/td>/g)].map((found) => found.slice(1).join(' · ')), ['Tools · Lee Park · 1', 'Tools · Rita Gomez · 1'])
})

test('PM-23: the list of saved meetings is read for the repository and branch as well as the PI (TC-PIR-225)', async () => {
  const folder = 'pi-review/meetings/PI-26.4', repo = { owner: 'example', repo: 'planning-data', branch: 'main' }
  assert.notEqual(savedMeetingsKey(folder, repo), savedMeetingsKey(folder, { ...repo, repo: 'other-data' }))
  assert.notEqual(savedMeetingsKey(folder, repo), savedMeetingsKey(folder, { ...repo, branch: 'test' }))
  assert.notEqual(savedMeetingsKey(folder, repo), savedMeetingsKey('pi-review/meetings/PI-27.1', repo))
  assert.equal(savedMeetingsKey(folder, repo), savedMeetingsKey(folder, { ...repo }))
  // The hook keys its listing with it and no longer switches the dependency rule off.
  const source = await readFile(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.match(source, /savedMeetingsKey\(folder, git\?\.config\)/)
  assert.doesNotMatch(source, /eslint-disable-line react-hooks\/exhaustive-deps/)
})
