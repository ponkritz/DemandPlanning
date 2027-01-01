import test from 'node:test'
import assert from 'node:assert/strict'
import { meetingSlides, personSections } from '../src/piMeeting.ts'
import { piReleaseList } from '../src/piMeetingData.ts'
import { averageFormula, epicReleaseFigures, epicReleaseSlides, featureHours, releasesOfFeatures } from '../src/piMeetingEpicReleases.ts'
import { commonValues, deckPlan, deckPlaceholders, personValues } from '../src/piMeetingPptx.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { defaultSlideOrder, slideKindLabel } from '../src/piMeetingSlides.ts'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
// PIR-282: Team dividers and Releases per team is hidden here, so the Sections per person draw the team dividers (PIR-270) these tests are about.
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: ['group-flow'], general: { name: 'General / Misc', epics: [], include: true } })

// PIR-158…PIR-165 (product owner, 30 Nov 2026; TC-PIR-160, TC-PIR-162, TC-PIR-164…TC-PIR-166): {ScrumMaster}, the sections per Assigned To, the
// closing slide and Releases per Epic. Synthetic data only: the groups "Platform Services (PLS)" (Audits #110) and
// "Quality Tools (QTL)" (Tools #100), Plans #120 in no group; the stream "DP" with synthetic releases; PI 26.4 runs
// 7 Sep to 29 Nov 2026.
const plain = (html) => html.replace(/<(div|span) class="c l\d+"(?: title="[^"]*")?>([\s\S]*?)<\/\1>(?=<\/t[dh]>|<\/li>)/g, '$2').replace(/ class="c l\d+"(?: title="[^"]*")?/g, '').replace(/ class="([^"]*?) c l\d+"(?: title="[^"]*")?/g, ' class="$1"')
const review = { author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveValue: 'No', movePi: '', mode: '', reviewMode: '', remarks: '', fields: [], text: '' }
const member = (name, hours, owner = false) => ({ name, hours, ...(owner ? { owner: true } : {}) })
const features = [
  { id: 201, title: 'DP | Dose Planning | v1.2', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review, team: [member('Rita Gomez', 30, true), member('Ken Ito', 10)] },
  { id: 202, title: 'Dose Planning Lite 2.0 rollout', epic: 'Tools', epicId: 100, assignedTo: 'Ken Ito', state: 'Active', status: 'reviewed', review, team: [member('Ken Ito', 12, true)] },
  { id: 203, title: 'Audit tool 3.1', epic: 'Audits', epicId: 110, assignedTo: 'Ana Silva', state: 'Active', status: 'reviewed', review, team: [member('Ana Silva', 8, true)] },
  { id: 204, title: 'Dose Planning v1.2 validation', epic: 'Tools', epicId: 100, assignedTo: '', state: 'Active', status: 'none' },
  { id: 205, title: 'Capacity plan', epic: 'Plans', epicId: 120, assignedTo: 'Lee Park', state: 'Active', status: 'reviewed', review, team: [member('Lee Park', 5, true)] },
  { id: 206, title: 'Without Epic', epic: '', assignedTo: 'Lee Park', state: 'Active', status: 'none' },
]
const span = { start: '2026-09-07', end: '2026-11-29', sprints: [] }, months = ['2026-09', '2026-10', '2026-11']
const inputs = [
  { stream: 'DP', releases: [
    { key: 'dp|dose planning|1.2', name: 'Dose Planning', release: '1.2', documents: 0, month: '2026-10' },
    { key: 'dp|dose planning lite|2.0', name: 'Dose Planning Lite', release: '2.0', documents: 3, month: '2026-11' },
    { key: 'dp|dose planning|2.0', name: 'Dose Planning', release: '2.0', documents: 1, month: '2026-11' },
    { key: 'dp|dose planning|1.1', name: 'Dose Planning', release: '1.1', documents: 2, month: '2026-08' }, // a month not of the PI (PIR-243)
  ], supported: [
    { key: 's1', name: 'Dose Planning', release: '1.2', month: '2026-10' }, // also Completed: once
    { key: 's2', name: 'Audit tool', release: '3.1', month: '2026-11' },
  ] },
  { stream: 'Content', why: 'No Release Details data: not fetched yet.', releases: [] },
]
const releaseList = piReleaseList(inputs, span, months)
const exec = {
  span, spanWhy: '', previousWhy: '', streaks: [], streakWhy: '', trendsBy: '', trends: [], long: { rows: [], byStream: [], piDays: null, why: '' },
  hours: { months, total: 120, byEpic: [{ key: '#100', title: 'Tools', epicId: 100, hours: 90, share: 75 }, { key: '#110', title: 'Audits', epicId: 110, hours: 30, share: 25, historical: true }], byMonth: [], why: '' },
  utilization: { months, actual: 0, capacity: 0, percent: null, byMonth: [], people: 0, why: '' },
  releases: [{ stream: 'DP', releases: 3, classes: [], unclassified: 3, why: '', classWhy: '' }, { stream: 'Content', releases: null, classes: [], unclassified: 0, why: 'No Release Details data: not fetched yet.', classWhy: '' }], releasesWhy: '',
  releaseList, historyCutoff: '2026-10',
}
const pls = { name: 'Platform Services', short: 'PLS', epics: [110] }, qtl = { name: 'Quality Tools', short: 'QTL', epics: [100] }
const settings = (extra = {}) => ({ ...shownSettings(), teams: [pls, qtl], streams: ['DP', 'Content'], orgName: 'Example Quality Org', author: 'Rita Gomez', ...extra })
const meetingOf = (extra = {}, meeting = {}) => ({ pi: 'PI 26.4', builtAt: '30 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features, settings: settings(extra), exec, ...meeting })

test('PIR-165: {ScrumMaster} is another name for {Author} — in the one list, filled with the Author of the title page (TC-PIR-160)', () => {
  const entry = deckPlaceholders.find((item) => item.name === 'ScrumMaster')
  assert.equal(entry.layout, 'Title')
  assert.match(entry.filled, /\{Author\}/)
  const values = commonValues(meetingOf({ author: '{builtBy}' }), 1, 1)
  assert.equal(values.ScrumMaster, 'Rita Gomez')
  assert.equal(values.ScrumMaster, values.Author)
  assert.equal(commonValues(meetingOf({ author: '' }), 1, 1).ScrumMaster, '', 'no Author: empty, like {Author}')
})

test('PIR-158, PIR-159: the sections per person — people by name, Unassigned last; the divider’s values ({AssignedTo}, {GroupName} the person, {GroupShort} empty, the four numbers); the same order in the HTML deck and the .pptx (TC-PIR-162)', () => {
  const meeting = meetingOf()
  assert.deepEqual(personSections(meeting).map((section) => section.name), ['Ana Silva', 'Ken Ito', 'Lee Park', 'Rita Gomez', 'Unassigned'])
  const lee = personValues(meeting, personSections(meeting)[2])
  assert.deepEqual(lee, { AssignedTo: 'Lee Park', GroupName: 'Lee Park', GroupShort: '', InThePI: '2', Created: '0', Closed: '0', CarriedForward: '0', ReviewedOffline: '' })
  // PIR-270: with groups the people follow their first group (then name), each group's divider in front of them.
  const html = meetingSlides(meeting).filter((slide) => slide.kind === 'team').map((slide) => slide.title)
  const pptx = deckPlan(meeting).filter((entry) => entry.from === 'group' || (entry.from === 'native' && entry.slide.kind === 'team')).map((entry) => entry.from === 'group' ? entry.values.AssignedTo : entry.slide.title)
  assert.deepEqual(html, ['Platform Services', 'Ana Silva', 'Quality Tools', 'Ken Ito', 'Rita Gomez', 'Unassigned', 'General / Misc', 'Lee Park'])
  assert.deepEqual(pptx, html, 'the same people and group dividers in the same order')
  // The Feature slides after each divider: the person's reviewed Features; {GroupName} on a Feature slide is its group.
  const plan = deckPlan(meeting).filter((entry) => entry.from === 'group' || entry.from === 'feature').map((entry) => entry.from === 'group' ? `· ${entry.values.AssignedTo}` : `${entry.values.FeatureId} ${entry.values.GroupName}`)
  assert.deepEqual(plan, ['· Ana Silva', '203 Platform Services', '· Ken Ito', '202 Quality Tools', '· Rita Gomez', '201 Quality Tools', '· Unassigned', '· Lee Park', '205 General / Misc'])
})

test('PIR-161: the releases of the PI by name — the PI’s dates, each once, Supported only when not also Completed; Features matched by today’s name rule, the longest name winning (TC-PIR-164)', () => {
  assert.deepEqual(releaseList.map((release) => `${release.stream} ${release.name} ${release.release} ${release.status} ${release.month} ${release.documents ?? '—'}`), [
    'DP Dose Planning 1.2 Completed 2026-10 0', 'DP Dose Planning Lite 2.0 Completed 2026-11 3', 'DP Dose Planning 2.0 Completed 2026-11 1', 'DP Audit tool 3.1 Supported 2026-11 —',
  ], 'Dose Planning 1.1 is in a month not of the PI; the Supported Dose Planning 1.2 is the Completed one; Content cannot be read')
  assert.deepEqual(piReleaseList(inputs, undefined, months), [], 'without the PI’s dates: none')
  const matched = releasesOfFeatures(releaseList, features)
  assert.deepEqual([...matched].map(([id, list]) => [id, list.map((release) => `${release.name} ${release.release}`)]), [
    [201, ['Dose Planning 1.2']], [202, ['Dose Planning Lite 2.0']], [203, ['Audit tool 3.1']], [204, ['Dose Planning 1.2']],
  ], '202 names Dose Planning 2.0 too, but counts only for the longest name it matches (Dose Planning Lite)')
  assert.equal(featureHours(features[0], true), 40, 'the Team’s hours in the PI')
  assert.equal(featureHours(features[3], true), 0, 'no Team: 0 h when the PI’s months are known')
  assert.equal(featureHours(features[3], false), null)
  assert.equal(featureHours({ team: [member('Ken Ito', null)] }, true), null)
})

test('PIR-162, PIR-163: Releases per Epic — by group (General / Misc last) then Epic; each release with its Feature and that Feature’s hours; the average = Epic hours ÷ releases, each once; "—" with the reason (TC-PIR-165)', () => {
  const meeting = meetingOf()
  const figures = epicReleaseFigures(meeting, [{ label: 'Platform Services (PLS)', features: features.filter((entry) => entry.epicId === 110) }, { label: 'Quality Tools (QTL)', features: features.filter((entry) => entry.epicId === 100) }, { label: 'General / Misc', features: features.filter((entry) => entry.epicId !== 100 && entry.epicId !== 110) }])
  assert.deepEqual(figures.map((epic) => [epic.epicId, epic.group, epic.releases, epic.epicHours, epic.average]), [[110, 'Platform Services (PLS)', 1, 30, 30], [100, 'Quality Tools (QTL)', 2, 90, 45], [120, 'General / Misc', 0, 0, null]])
  const tools = figures[1]
  assert.deepEqual(tools.rows.map((row) => `${row.release.name} ${row.release.release} · #${row.featureId} · ${row.hours ?? '—'}`), ['Dose Planning 1.2 · #201 · 40', 'Dose Planning 1.2 · #204 · 0', 'Dose Planning Lite 2.0 · #202 · 12'], 'a release tracked by two Features: listed for each, counted once')
  assert.deepEqual([tools.completed, tools.supported], [2, 0])
  assert.equal(figures[2].averageWhy, 'Not read: Content / Model Releases')
  assert.equal(figures[0].historical, true)
  // Without the hours: the Epic hours and the average "—" with the reason.
  const noHours = epicReleaseFigures(meetingOf({}, { exec: { ...exec, hours: { ...exec.hours, byEpic: [], why: 'No Time Writing data for Sep 2026.' } } }))
  assert.deepEqual(noHours.map((epic) => [epic.epicHours, epic.average, epic.averageWhy]).slice(0, 1), [[null, null, 'No Time Writing data for Sep 2026.']])

  // The slides: after the Feature slides (before Features not reviewed), one per Epic in that order.
  // PIR-203: Learnings and Struggles per person sits between the sections per person and Releases per Epic.
  assert.deepEqual(defaultSlideOrder.slice(defaultSlideOrder.indexOf('team'), defaultSlideOrder.indexOf('team') + 3), ['team', 'person-themes', 'epic-releases'])
  assert.equal(slideKindLabel['epic-releases'], 'Releases per Epic')
  const slides = meetingSlides(meeting)
  const epics = slides.filter((slide) => slide.kind === 'epic-releases')
  assert.deepEqual(epics.map((slide) => `${slide.title} · ${slide.eyebrow}`), ['Audits (#110) · RELEASES PER EPIC · PLATFORM SERVICES (PLS)', 'Tools (#100) · RELEASES PER EPIC · QUALITY TOOLS (QTL)', 'Plans (#120) · RELEASES PER EPIC · GENERAL / MISC'])
  assert.ok(slides.findIndex((slide) => slide.kind === 'epic-releases') > slides.findLastIndex((slide) => slide.kind === 'reviewed' || slide.kind === 'discuss'))
  const body = plain(epics[1].body)
  assert.match(body, /<dt>Releases in the PI<\/dt><dd><strong>2<\/strong><small>2 Completed · 0 Supported · not read: Content \/ Model Releases<\/small>/)
  assert.match(body, /<dt>Epic hours in the PI<\/dt><dd><strong>90 h<\/strong>/)
  assert.match(body, /<dt>Average per Epic<\/dt><dd><strong>45 h<\/strong><small>90 h ÷ 2 releases · not complete<\/small>/)
  for (const head of ['Release / document', 'Stream', 'Month', 'Status', 'Documents', 'Feature', 'Hours']) assert.ok(body.includes(`>${head}</th>`), head)
  assert.match(body, /<tr><td>Dose Planning 1\.2<\/td><td>Digital Platform<\/td><td>Oct 2026<\/td><td>Completed<\/td><td class="num"[^>]*>0<\/td><td>#201 DP \| Dose Planning \| v1\.2<\/td><td class="num">40 h<\/td><\/tr>/)
  assert.ok(body.includes(averageFormula), 'the formula in the note')
  assert.match(body, /Not read: Content \/ Model Releases: No Release Details data: not fetched yet\./)
  assert.match(body, /Hours before Oct 2026 from Historical hours/)
  assert.match(plain(epics[0].body), /<small>as on Hours per Epic, incl\. historical<\/small>/)
  assert.match(plain(epics[2].body), /<dt>Average per Epic<\/dt><dd><strong>—<\/strong><small>Not read: Content \/ Model Releases/)
  // Hidden (PIR-106): none; no streams ticked or no figures: one slide with the reason.
  assert.equal(meetingSlides(meetingOf({ hiddenSlides: ['epic-releases'] })).some((slide) => slide.kind === 'epic-releases'), false)
  assert.match(epicReleaseSlides(meetingOf({ streams: [] }))[0].body, /No release-based streams chosen/)
  assert.match(epicReleaseSlides(meetingOf({}, { exec: undefined }))[0].body, /Not worked out: the executive figures were not given/)
  // The .pptx: the same slides, as native slides.
  assert.deepEqual(deckPlan(meeting).filter((entry) => entry.from === 'native' && entry.slide.kind === 'epic-releases').map((entry) => entry.slide.title), epics.map((slide) => slide.title))
})

test('PIR-164: a long Releases per Epic table runs on to "(n of N)" slides, the cards on the first, the note with the last (TC-PIR-166)', () => {
  const names = Array.from({ length: 40 }, (_, at) => `Kit A${String(at + 1).padStart(2, '0')}`)
  const many = [{ stream: 'DP', releases: names.map((name) => ({ key: name, name, release: '1.0', documents: 1, month: '2026-10' })) }]
  const bulk = { id: 301, title: names.map((name) => `${name} 1.0`).join(' · '), epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review, team: [member('Rita Gomez', 80, true)] }
  const meeting = meetingOf({}, { features: [bulk], exec: { ...exec, releaseList: piReleaseList(many, span, months) } })
  const pages = meetingSlides(meeting).filter((slide) => slide.kind === 'epic-releases')
  assert.ok(pages.length >= 2)
  pages.forEach((page, at) => assert.equal(page.title, `Tools (#100) (${at + 1} of ${pages.length})`))
  assert.equal(pages.map((page) => (page.body.match(/<tr><td>/g) ?? []).length).reduce((sum, count) => sum + count, 0), 40, 'every release once over the parts')
  assert.match(plain(pages[0].body), /<strong>2\.3 h<\/strong><small>90 h ÷ 40 releases · not complete<\/small>/, '90 h ÷ 40 = 2.25, to one decimal')
  assert.ok(pages.at(-1).body.includes('Average per Epic = '), 'the note with the last part')
})
