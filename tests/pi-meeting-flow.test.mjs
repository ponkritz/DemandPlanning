import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { buildMeetingHtml, deckSlides, groupEpicLabels, groupEpicNames, groupSections, kindShown, meetingFeatures, meetingSlides, personThemeSlides, slideMakers, topicSlides } from '../src/piMeeting.ts'
import { epicWithId } from '../src/piMeetingText.ts'
import { deckModel, emptyArrangement, scopedKinds, unitOf } from '../src/piMeetingArrange.ts'
import { meetingExec, releaseStreamsOf, teamStreamsOf } from '../src/piMeetingData.ts'
import { closureSlides, epicPageItem, epicPageSlides, noTeamFigure, stillOpenCounts, teamDividerSlides, teamReleaseSlides } from '../src/piMeetingFlow.ts'
import { addActionBlock, emptyNotes, maxItems, notesProblem, withItem } from '../src/piMeetingActions.ts'
import { deckPlan, featureValues } from '../src/piMeetingPptx.ts'
import { defaultMeetingSettings, epicPageProblem, epicPagesProblems, groupDividerCountsLabel, groupStreamsFor, groupStreamsProblems, meetingSettingsChanges, mergeMeetingSettings, parseMeetingSettings, readEpicPages, readGroupStreams, serializeMeetingSettings, streamsOfGroup, withDefaultFlow, withGroupStreams } from '../src/piMeetingSettings.ts'
import { completeHidden, completeOrder, defaultHiddenSlides, defaultSlideOrder, legacySlideOrder, readSlides, slideKindLabel, slideKindNote } from '../src/piMeetingSlides.ts'
import { expirySourceRows, maxSourceBars, moreBarsText, noSource, toolSlides, toolsSnapshot } from '../src/piMeetingTools.ts'
import { hiddenTeamText, noGroupsText } from '../src/piMeetingConfirm.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'

// PIR-281…PIR-294 (product owner, 16 Dec 2026; TC-PIR-385…TC-PIR-403): the default flow of the PI Review Meeting — the
// default order and what is hidden, the teams' blocks (divider and Releases slide), the streams of a team, Closure, the
// Per-Epic slides, the Team wording and the charts of the Tools slides. Synthetic data only: the teams "Platform Services
// (PLS)" (Audits #110) and "Quality Tools (QTL)" (Tools #100); PI 26.4 runs 7 Sep to 29 Nov 2026.
const plain = (html) => html.replace(/\s+/g, ' ')
const cellsOf = (body, className) => { const found = new RegExp(`<table class="t ${className}"[\\s\\S]*?</table>`).exec(body); return !found ? [] : [...found[0].matchAll(/<tr>(.*?)<\/tr>/gs)].map((match) => [...match[1].matchAll(/<(?:td|th)[^>]*>(.*?)<\/(?:td|th)>/gs)].map((cell) => cell[1].replace(/<[^>]+>/g, '').trim())).filter((row) => row.length) }
const tilesOf = (body) => [...plain(body).matchAll(/<dt[^>]*>(.*?)<\/dt><dd><strong>(.*?)<\/strong>/g)].map((match) => `${match[1].replace(/<[^>]+>/g, '')}: ${match[2]}`)
const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, state: 'Active', assignedTo: 'Rita Gomez <rita.gomez@example.com>', iterationPath: 'p', ...extra })
const tools = wi(100, 'Epic', 'Tools'), audits = wi(110, 'Epic', 'Audits'), plans = wi(120, 'Epic', 'Plans')
const epics = { 100: tools, 110: audits, 120: plans }
const feature = (id, epicId, extra = {}) => wi(id, 'Feature', `Feature ${id}`, { parentId: epicId, iterationPath: 'p\\PI 26.4', createdDate: '2026-08-01T00:00:00Z', ...extra })
const ken = 'Ken Ito <ken.ito@example.com>'
const pi = [
  feature(201, 110, { state: 'Closed', closedDate: '2026-11-29T21:00:00Z' }), // closed on the PI's last day
  feature(202, 110, { state: 'Closed', closedDate: '2026-11-30T01:00:00Z', assignedTo: ken }), // closed the day after
  feature(203, 110, { state: 'Done', closedDate: '2026-10-01T10:00:00Z', assignedTo: '' }),
  feature(204, 100, { assignedTo: ken }), feature(205, 100, { state: 'Closed', closedDate: '2026-10-05T10:00:00Z' }),
  feature(207, 120),
]
const moved = { item: feature(209, 100, { iterationPath: 'p\\PI 27.1', assignedTo: ken }), epic: tools, movedTo: 'PI 27.1', wasIn: ['p\\PI 26.4', 'p\\PI 27.1'] }
const rows = [...pi.map((item) => ({ item, epic: epics[item.parentId] })), moved]
const setup = builtInFormSetup(), start = '2026-09-01'
const headed = (move, mode, learnings = 'book the rig early', struggles = 'vendor late') => ({ text: `Feature Review for PI 26.4\nLearnings of PI 26.4:\n- ${learnings}\nStruggles of PI 26.4:\n- ${struggles}\nWhether the feature needs to be shifted to PI 27.1 : ${move}\nAdvise to discuss the Feature during the Review meeting: ${mode}\nAdditional Remarks (If Any):\n- order spares`, author: 'Rita Gomez <rita.gomez@example.com>' })
const done = (comment) => ({ state: 'done', comments: [{ id: 1, date: '2026-11-01T09:00:00Z', ...comment }], capped: false, readAt: '2026-11-26T10:00:00Z' })
const discussions = { 'o/p/201': done(headed('Yes', 'Discuss during Meeting')), 'o/p/204': done(headed('No', 'Discuss during Meeting')) }
const features = meetingFeatures(rows, (key) => discussions[key], setup, start, 'PI 26.4')
const node = (path, from, to) => ({ name: path, path: `\\p\\Iteration\\${path}`, attributes: { startDate: `${from}T00:00:00Z`, finishDate: `${to}T00:00:00Z` } })
const iterations = [node('PI 26.3', '2026-06-08', '2026-09-06'), node('PI 26.4', '2026-09-07', '2026-11-29')]
const pls = { name: 'Platform Services', short: 'PLS', epics: [110] }, qtl = { name: 'Quality Tools', short: 'QTL', epics: [100] }
const teamed = (extra = {}) => ({ ...defaultMeetingSettings(), teams: [pls, qtl], ...extra })
const releases = [
  { stream: 'DP', releases: [{ key: 'a', release: '1.0', month: '2026-09' }, { key: 'b', release: '1.1', month: '2026-08' }, { key: 'c', release: '2.0', month: '2026-10' }, { key: 'a', release: '1.0', month: '2026-10' }], supported: [{ key: 's', name: 'S', release: '9', month: '2026-10' }] },
  { stream: 'CP', releases: [{ key: 'x', release: '3', month: '2026-11' }], noSupported: 'CP has no Supported releases.' },
  { stream: 'IOCC', why: 'No Release Details data: not fetched yet.', releases: [] },
]
const execOf = (settings, extra = {}) => meetingExec({ pi: 'PI 26.4', features, iterations, items: Object.values(epics), today: '2026-11-27', start, setup, settings, pis: ['p\\PI 26.4', 'p\\PI 26.3'], previousFeatures: [], discussionOf: () => undefined, releases, streamEpics: {}, moveOf: () => '', ...extra })
const meetingOf = (settings = teamed(), extra = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features, settings, exec: execOf(settings), ...extra })
const kindsOf = (meeting) => meetingSlides(meeting).map((slide) => slide.kind)
const titlesOf = (meeting, kind) => meetingSlides(meeting).filter((slide) => slide.kind === kind).map((slide) => `${slide.eyebrow} | ${slide.title}`)

test('PIR-281: the default order — Title, Agenda, the teams’ blocks, Closure, the hidden kinds, then Topics, Tools, Risks, Improvements, AI initiatives, Per-Epic slides, the question slides and the Action list last; twenty kinds hidden by default (TC-PIR-385)', () => {
  assert.deepEqual(defaultSlideOrder, ['title', 'agenda', 'group-flow', 'closure', 'groups', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'insights', 'topics', 'tools', 'risks', 'improvements', 'ai-initiatives', 'epic-pages', 'questions', 'actions'])
  assert.deepEqual(defaultHiddenSlides, ['groups', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'insights', 'improvements', 'ai-initiatives', 'questions'])
  assert.deepEqual(defaultMeetingSettings().hiddenSlides, defaultHiddenSlides)
  assert.deepEqual(defaultMeetingSettings().slideOrder, defaultSlideOrder)
  // No kind is removed: each has its maker, its name and its note.
  for (const kind of defaultSlideOrder) { assert.equal(typeof slideMakers[kind], 'function', kind); assert.ok(slideKindLabel[kind], kind); }
  assert.deepEqual(['group-flow', 'closure', 'improvements', 'ai-initiatives', 'epic-pages', 'questions', 'actions'].map((kind) => slideKindLabel[kind]), ['Team dividers and Releases per team', 'Closure', 'Improvements', 'AI initiatives', 'Per-Epic slides', 'Question slides and Focus areas', 'Action list'])
  // A never-saved setup: the deck of the default flow, in this order (no stream ticked: no Releases slide; no list read).
  assert.deepEqual([...new Set(kindsOf(meetingOf()))], ['title', 'agenda', 'group-flow', 'closure', 'topics', 'tools', 'risks'])
  assert.deepEqual([...new Set(kindsOf({ ...meetingOf(), settings: undefined }))].slice(0, 2), ['title', 'closure'], 'a meeting without settings follows the default')
  // A scoped Review shows none of the new kinds.
  for (const kind of ['group-flow', 'closure', 'improvements', 'ai-initiatives', 'epic-pages', 'questions', 'actions']) assert.ok(!scopedKinds.includes(kind), kind)
})

test('PIR-281: a saved setup keeps its order and its hidden kinds — the new kinds take their default place and are shown (TC-PIR-386)', () => {
  // The file of a setup saved by the version before: every kind of then, Sections per person and Insights shown.
  const saved = parseMeetingSettings({ teams: [pls, qtl], slideOrder: ['title', 'agenda', 'groups', 'summary', 'risks', 'team', 'topics', 'tools'], hiddenSlides: ['summary', 'person-themes'] })
  assert.deepEqual(saved.slideOrder.filter((kind) => ['title', 'agenda', 'groups', 'summary', 'risks', 'team', 'topics', 'tools'].includes(kind)), ['title', 'agenda', 'groups', 'summary', 'risks', 'team', 'topics', 'tools'], 'the stored order is kept')
  assert.deepEqual(saved.hiddenSlides, ['summary', 'person-themes'], 'only what the setup hid is hidden — the new kinds are shown')
  const at = (kind) => saved.slideOrder.indexOf(kind)
  assert.equal(at('group-flow'), at('agenda') + 1)
  assert.equal(at('closure'), at('group-flow') + 1)
  assert.ok(at('improvements') > at('risks') && at('ai-initiatives') === at('improvements') + 1)
  assert.ok(at('actions') > at('ai-initiatives'))
  assert.equal(saved.slideOrder.length, defaultSlideOrder.length)
  // Written and read again: the same.
  const again = parseMeetingSettings(serializeMeetingSettings(saved))
  assert.deepEqual([again.slideOrder, again.hiddenSlides], [saved.slideOrder, saved.hiddenSlides])
  // completeOrder / completeHidden (PIR-107): an unknown kind is left out, a kind is there once.
  assert.deepEqual(completeOrder(['risks', 'nonsense', 'risks']).filter((kind) => kind === 'risks').length, 1)
  assert.deepEqual(completeHidden(['title', 'questions', 'nonsense']), ['questions'])
})

test('PIR-281: meeting settings without a stored slide order keep the default order of the version before, the new kinds placed by PIR-107, none hidden (TC-PIR-387)', () => {
  assert.deepEqual(legacySlideOrder, ['title', 'agenda', 'groups', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'topics', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'tools', 'insights', 'risks'])
  const read = readSlides(undefined, undefined)
  assert.deepEqual(read.slideOrder.filter((kind) => legacySlideOrder.includes(kind)), legacySlideOrder)
  assert.deepEqual([read.hiddenSlides, read.notes], [[], []])
  const old = parseMeetingSettings({ title: 'PI Review {PI}' })
  assert.deepEqual(old.slideOrder, read.slideOrder)
  assert.deepEqual(old.hiddenSlides, [])
  assert.ok(old.slideOrder.indexOf('topics') < old.slideOrder.indexOf('releases'), 'Topics where it was')
  // No meeting settings at all: the new default.
  assert.deepEqual(parseMeetingSettings(undefined).slideOrder, defaultSlideOrder)
  // A value that is not a list: the note, and the earlier order.
  assert.deepEqual(readSlides('x', undefined).notes, ['The slide order is not a list — the earlier default order is used.'])
})

test('PIR-281: “Use the default flow” puts a saved setup in the default order and hides the default kinds — the draft only, every other setting kept (TC-PIR-385)', async () => {
  const saved = { ...teamed({ groupStreams: [{ group: 'Platform Services', streams: ['DP'] }] }), slideOrder: completeOrder(legacySlideOrder), hiddenSlides: ['closure'], agenda: 'Our agenda' }
  const next = withDefaultFlow(saved)
  assert.deepEqual(next.slideOrder, defaultSlideOrder)
  assert.deepEqual(next.hiddenSlides, defaultHiddenSlides)
  assert.deepEqual({ ...next, slideOrder: saved.slideOrder, hiddenSlides: saved.hiddenSlides }, saved)
  assert.deepEqual(saved.hiddenSlides, ['closure'], 'the saved setup itself is not changed')
  assert.deepEqual(meetingSettingsChanges(saved, saved), [])
  assert.ok(meetingSettingsChanges(saved, next).length > 0, 'a change to save')
  // Written back and read again: the default flow.
  const read = parseMeetingSettings(JSON.parse(JSON.stringify(serializeMeetingSettings(next))))
  assert.deepEqual([read.slideOrder, read.hiddenSlides], [defaultSlideOrder, defaultHiddenSlides])
  // The editor: a ghost button on the draft, with the hint; disabled with the reason when saving is blocked.
  const panel = await readFile(new URL('../src/components/PiMeetingSettingsPanel.tsx', import.meta.url), 'utf8')
  assert.match(panel, /className="ghost" disabled=\{Boolean\(blocked\)\} title=\{blocked \|\| undefined\} onClick=\{\(\) => set\(withDefaultFlow\(draft\)\)\}>Use the default flow<\/button>/)
  assert.ok(panel.includes('Puts the slides in the default order and hides the others; saved for everyone when you save.'))
})

test('PIR-282: Team dividers and Releases per team — per team its divider, then its Releases slide; independent of Sections per person, and no divider twice (TC-PIR-388)', () => {
  const settings = teamed({ groupStreams: [{ group: 'Platform Services', streams: ['DP', 'CP'] }] })
  const meeting = meetingOf(settings)
  assert.deepEqual(titlesOf(meeting, 'group-flow'), ['TEAM · 1 OF 2 | Platform Services', 'RELEASES · TEAM 1 OF 2 | Releases — Platform Services', 'TEAM · 2 OF 2 | Quality Tools'])
  assert.ok(kindShown(meeting, 'group-flow'))
  // Sections per person shown too: its people's dividers, but no team divider of its own.
  const both = meetingOf({ ...settings, hiddenSlides: [] })
  const team = meetingSlides(both).filter((slide) => slide.kind === 'team')
  assert.ok(team.length > 0)
  assert.ok(!team.some((slide) => /^TEAM · \d+ OF \d+$/.test(slide.eyebrow)), 'no team divider inside the Sections per person')
  assert.equal(meetingSlides(both).filter((slide) => /^TEAM · \d+ OF \d+$/.test(slide.eyebrow)).length, 2)
  // The kind hidden: the Sections per person keep their team dividers (PIR-270).
  const hidden = meetingOf({ ...settings, hiddenSlides: ['group-flow'] })
  assert.ok(!kindShown(hidden, 'group-flow'))
  assert.deepEqual(meetingSlides(hidden).filter((slide) => /^TEAM · \d+ OF \d+$/.test(slide.eyebrow)).map((slide) => slide.kind), ['team', 'team'])
  // Every team's block hidden for this PI in Conduct: the dividers do not come back inside the Sections per person.
  const allHidden = { ...both, arrangement: { ...emptyArrangement(), hidden: ['teamflow:platform services', 'teamflow:quality tools'] } }
  assert.ok(!kindShown(allHidden, 'group-flow'))
  assert.ok(meetingSlides(allHidden).some((slide) => slide.kind === 'team'))
  assert.deepEqual(meetingSlides(allHidden).filter((slide) => /^TEAM · \d+ OF \d+$/.test(slide.eyebrow)), [])
  // Without teams, and in a scoped Review: no slide of the kind.
  assert.deepEqual(titlesOf(meetingOf(defaultMeetingSettings()), 'group-flow'), [])
  assert.deepEqual(titlesOf({ ...meeting, only: ['title', 'team'] }, 'group-flow'), [])
})

test('PIR-282: in Conduct each team is a section “teamflow:<team>” with the items divider and releases — moved or hidden as one, the Releases slide hidden alone, a kind hidden in the setup shown again per team; an older arrangement is still read (TC-PIR-389)', () => {
  const settings = teamed({ groupStreams: [{ group: 'Platform Services', streams: ['DP'] }, { group: 'Quality Tools', streams: ['CP'] }] })
  const meeting = meetingOf(settings)
  const flow = deckSlides(meeting).filter((slide) => slide.kind === 'group-flow')
  assert.deepEqual(flow.map((slide) => { const unit = unitOf(slide); return `${unit.section} / ${unit.item}` }), ['teamflow:platform services / divider', 'teamflow:platform services / releases', 'teamflow:quality tools / divider', 'teamflow:quality tools / releases'])
  const model = deckModel(deckSlides(meeting), unitOf, (slide) => slide.title)
  assert.deepEqual(model.filter((section) => section.section.startsWith('teamflow:')).map((section) => section.label), ['Team · Platform Services', 'Team · Quality Tools'])
  const eyebrows = (arrangement) => meetingSlides({ ...meeting, arrangement: { ...emptyArrangement(), ...arrangement } }).filter((slide) => slide.kind === 'group-flow').map((slide) => slide.eyebrow)
  // Moved as one block: Quality Tools first.
  assert.deepEqual(eyebrows({ sections: ['kind:title', 'kind:agenda', 'teamflow:quality tools', 'teamflow:platform services'] }), ['TEAM · 2 OF 2', 'RELEASES · TEAM 2 OF 2', 'TEAM · 1 OF 2', 'RELEASES · TEAM 1 OF 2'])
  // One team hidden; one Releases slide hidden alone.
  assert.deepEqual(eyebrows({ hidden: ['teamflow:platform services'] }), ['TEAM · 2 OF 2', 'RELEASES · TEAM 2 OF 2'])
  assert.deepEqual(eyebrows({ hidden: ['teamflow:quality tools/releases'] }), ['TEAM · 1 OF 2', 'RELEASES · TEAM 1 OF 2', 'TEAM · 2 OF 2'])
  // Hidden in the setup, shown again for one team in this PI — and then the Sections per person draw no team divider.
  const off = meetingOf({ ...settings, hiddenSlides: ['group-flow'] })
  const again = { ...off, arrangement: { ...emptyArrangement(), shown: ['teamflow:quality tools'] } }
  assert.deepEqual(meetingSlides(again).filter((slide) => slide.kind === 'group-flow').map((slide) => slide.eyebrow), ['TEAM · 2 OF 2', 'RELEASES · TEAM 2 OF 2'])
  assert.ok(kindShown(again, 'group-flow'))
  // An arrangement saved before this version (it names no teamflow section): the blocks at their default place.
  const older = kindsOf({ ...meeting, arrangement: { ...emptyArrangement(), sections: ['kind:title', 'kind:agenda', 'kind:risks'] } })
  assert.deepEqual(older.slice(0, 6), ['title', 'agenda', 'group-flow', 'group-flow', 'group-flow', 'group-flow'])
})

test('PIR-283: a team divider — TEAM · n OF N, the name, the short name, the Epics and one count In the PI; the four counts instead with the tick; no People line (TC-PIR-390)', () => {
  const meeting = meetingOf()
  const [first, second] = meetingSlides(meeting).filter((slide) => slide.kind === 'group-flow')
  assert.deepEqual([first.eyebrow, first.title, second.eyebrow, second.title], ['TEAM · 1 OF 2', 'Platform Services', 'TEAM · 2 OF 2', 'Quality Tools'])
  assert.deepEqual(tilesOf(first.body), ['In the PI: 3', 'Still open: 0'])
  assert.deepEqual(tilesOf(second.body), ['In the PI: 3', 'Still open: 1'], 'the Feature moved to a later PI counts (PIR-98)')
  assert.match(plain(first.body), /1 closed outside the PI’s dates/, 'PLS: 202 closed the day after the PI (PIR-295)')
  assert.match(plain(first.body), />PLS</)
  assert.match(first.body, /<ul class="epics"><li><div class="[^"]*">#110 Audits<\/div><\/li>/, 'the Epics as bullets (PIR-283)')
  assert.doesNotMatch(first.body, /People|under an earlier team/)
  // The tick of PIR-272 / PIR-280 — the one setting: four counts instead of the one.
  assert.equal(groupDividerCountsLabel, 'Show the counts on team dividers')
  const four = meetingSlides(meetingOf(teamed({ groupDividerCounts: true }))).filter((slide) => slide.kind === 'group-flow')[0]
  assert.deepEqual(tilesOf(four.body).map((tile) => tile.split(':')[0]), ['In the PI', 'Created during the PI', 'Closed', 'Carried forward', 'Still open'])
  // The maker itself: a team without a short name, a hostile name escaped.
  const bare = teamDividerSlides(meeting, { label: '<b>X</b>', team: { name: '<b>X</b>', short: '', epics: [] }, features: [] }, 0, 1, [])
  assert.equal(bare.length, 1)
  assert.equal(bare[0].title, '<b>X</b>', 'the title is escaped where it is drawn')
  assert.match(plain(bare[0].body), /Epics: none/)
  assert.doesNotMatch(bare[0].body, /class="big"/)
})

test('PIR-284: meeting.groupStreams — written only for a team with streams, read tolerantly with notes, merged as one key, renamed with its team and removed with it (TC-PIR-391)', () => {
  const settings = teamed({ groupStreams: [{ group: 'Quality Tools', streams: ['CP'] }, { group: 'Platform Services', streams: [] }] })
  const written = serializeMeetingSettings(settings)
  assert.deepEqual(written.groupStreams, [{ group: 'Quality Tools', streams: ['CP'] }])
  assert.equal(serializeMeetingSettings(teamed()).groupStreams, undefined, 'no key without a stream')
  assert.equal(serializeMeetingSettings(teamed()).epicPages, undefined)
  assert.deepEqual(parseMeetingSettings(written).groupStreams, [{ group: 'Quality Tools', streams: ['CP'] }])
  // Tolerant: the team's own spelling, in the teams' order; what cannot be used is left out with a note.
  const read = readGroupStreams([{ group: ' quality tools ', streams: ['CP', 'CP', 7, 'x'.repeat(61)] }, { group: 'Nobody', streams: ['DP'] }, 'text', { group: 'Platform Services', streams: ['DP'] }], [pls, qtl])
  assert.deepEqual(read.groupStreams, [{ group: 'Platform Services', streams: ['DP'] }, { group: 'Quality Tools', streams: ['CP'] }])
  assert.ok(read.notes.length >= 3, read.notes.join(' | '))
  assert.ok(read.notes.every((note) => /left out/.test(note)), read.notes.join(' | '))
  assert.deepEqual(readGroupStreams({}, [pls]).notes, ['Releases per team: not a list — left out.'])
  assert.doesNotThrow(() => parseMeetingSettings({ teams: [pls], groupStreams: 'x', epicPages: 5 }))
  // The editor: one team's streams replaced, none ticked removes the entry; the check before a save.
  assert.deepEqual(withGroupStreams(settings, 'Platform Services', ['DP', 'IOCC']), [{ group: 'Platform Services', streams: ['DP', 'IOCC'] }, { group: 'Quality Tools', streams: ['CP'] }])
  assert.deepEqual(withGroupStreams(teamed({ groupStreams: [{ group: 'Quality Tools', streams: ['CP'] }] }), 'Quality Tools', []), [])
  assert.deepEqual(streamsOfGroup(settings, 'QUALITY TOOLS'), ['CP'])
  assert.deepEqual(groupStreamsProblems([{ group: 'Nobody', streams: ['DP'] }], [pls]), ['Releases per team: “Nobody” is not a team.'])
  // Edit teams…: renamed keeps its streams, removed loses its entry, the teams' new order.
  const before = { groupStreams: [{ group: 'Platform Services', streams: ['DP'] }, { group: 'Quality Tools', streams: ['CP'] }] }
  assert.deepEqual(groupStreamsFor(before, [{ ...qtl, name: 'Quality Tooling' }, pls], { from: 'Quality Tools', to: 'Quality Tooling' }), [{ group: 'Quality Tooling', streams: ['CP'] }, { group: 'Platform Services', streams: ['DP'] }])
  assert.deepEqual(groupStreamsFor(before, [pls]), [{ group: 'Platform Services', streams: ['DP'] }])
  // The change log names it; a save made meanwhile to another key is kept.
  assert.deepEqual(meetingSettingsChanges(teamed(), settings), ['releases per team'])
  const merged = mergeMeetingSettings(teamed(), settings, teamed({ title: 'Their title' }), true)
  assert.deepEqual([merged.groupStreams, merged.title], [[{ group: 'Quality Tools', streams: ['CP'] }], 'Their title'])
})

test('PIR-285: the Releases slide of a team — Stream, Completed, Supported and All streams, the figures of Releases in the PI; “—” with the reason; no slide without a stream (TC-PIR-392)', () => {
  const settings = teamed({ streams: ['DP'], groupStreams: [{ group: 'Platform Services', streams: ['CP', 'DP', 'IOCC'] }] })
  assert.deepEqual(teamStreamsOf(settings), ['DP', 'CP', 'IOCC'], 'in the stream order of the app')
  assert.deepEqual(releaseStreamsOf(settings), ['DP', 'CP', 'IOCC'], 'read once: Release-based streams, then the teams’ streams not among them')
  assert.deepEqual(releaseStreamsOf(teamed({ streams: ['IOCC'], groupStreams: [{ group: 'Quality Tools', streams: ['DP'] }] })), ['IOCC', 'DP'])
  const meeting = meetingOf(settings), exec = meeting.exec
  // The same function and figures: DP's row of Releases in the PI is DP's row of the teams.
  assert.deepEqual(exec.releases.map((row) => row.stream), ['DP'], 'Releases in the PI keeps only the Release-based streams')
  const dp = exec.teamReleases.find((row) => row.stream === 'DP')
  assert.deepEqual([dp.releases, dp.supported], [exec.releases[0].releases, exec.releases[0].supported])
  assert.equal(dp.releases, 2, 'each release once over the PI, in a month of the PI')
  const slides = meetingSlides(meeting).filter((slide) => slide.kind === 'group-flow' && slide.eyebrow.startsWith('RELEASES'))
  assert.deepEqual(slides.map((slide) => [slide.eyebrow, slide.title]), [['RELEASES · TEAM 1 OF 2', 'Releases — Platform Services']])
  const table = cellsOf(slides[0].body, 'team-releases')
  assert.deepEqual(table[0], ['Stream', 'Completed', 'Supported'])
  assert.deepEqual(table.slice(1).map((row) => row.join(' | ')), [`Digital Platform | 2 | ${dp.supported ?? '—'}`, 'Clinical Platform | 1 | — CP has no Supported releases.', 'Interoperability | — | —', `All streams | 3 | ${dp.supported ?? '—'}`])
  assert.match(plain(slides[0].body), /No figure — Interoperability: No Release Details data: not fetched yet\./)
  assert.doesNotMatch(slides[0].body, /<svg|2026-09|Sep 2026/, 'counts only: no chart, no months')
  // The maker: one stream — no All streams row; a stream the meeting holds no figure for; a meeting without figures.
  const group = { label: 'Platform Services (PLS)', team: pls, features: [] }
  const one = teamReleaseSlides({ ...meeting, settings: teamed({ groupStreams: [{ group: 'Platform Services', streams: ['CP'] }] }) }, group, 0, 2)
  assert.doesNotMatch(one[0].body, /All streams/)
  const unknown = teamReleaseSlides({ ...meeting, settings: teamed({ groupStreams: [{ group: 'Platform Services', streams: ['ECP'] }] }) }, group, 0, 2)
  assert.ok(plain(unknown[0].body).includes(noTeamFigure))
  assert.equal(teamReleaseSlides({ ...meeting, exec: undefined }, group, 0, 2).length, 1)
  assert.deepEqual(teamReleaseSlides(meetingOf(teamed()), group, 0, 2), [], 'no stream ticked: no slide')
  assert.deepEqual(teamReleaseSlides(meeting, { label: 'General / Misc', features: [] }, 2, 3), [], 'General / Misc has no streams (LIM-597)')
})

test('PIR-286: the Closure slide — per team and All teams: Closed in the PI and Carried forward, each Feature once; “—” with the reason without the PI’s dates; All Features without teams (TC-PIR-393)', () => {
  const meeting = meetingOf()
  const slides = meetingSlides(meeting).filter((slide) => slide.kind === 'closure')
  assert.deepEqual(slides.map((slide) => [slide.eyebrow, slide.title]), [['CLOSURE', 'Closure']])
  assert.equal(unitOf(slides[0]).section, 'kind:closure')
  const table = cellsOf(slides[0].body, 'closure')
  // PLS: 201 closed on the last day and 203 Done in the PI (202 the day after: not); 201 says Move to next PI = Yes.
  // QTL: 205 closed in the PI; 209 moved to a later PI.
  assert.deepEqual(table, [['Team', 'Closed in the PI', 'Carried forward', 'Still open'], ['Platform Services (PLS)', '2', '1', '0'], ['Quality Tools (QTL)', '1', '1', '1'], ['All teams', '3', '2', '1']])
  // Without the PI's dates: "—" and why; Carried forward still counted.
  const bare = closureSlides({ ...meeting, exec: { ...meeting.exec, span: undefined, spanWhy: 'The PI’s dates are not known.' } }, [{ label: 'Platform Services (PLS)', team: pls, features: features.filter((entry) => entry.epicId === 110) }], features)
  assert.deepEqual(cellsOf(bare[0].body, 'closure').slice(1), [['Platform Services (PLS)', '—', '1', '0'], ['All teams', '—', '2', '2']])
  assert.match(plain(bare[0].body), /Closed in the PI: — The PI’s dates are not known\./)
  // Without teams: the one row.
  const none = meetingSlides(meetingOf(defaultMeetingSettings())).filter((slide) => slide.kind === 'closure')
  assert.deepEqual(cellsOf(none[0].body, 'closure').slice(1), [['All Features', '3', '2', '2']])
  assert.doesNotMatch(none[0].body, /All teams/)
  // Many teams: the table runs on.
  const many = closureSlides(meeting, Array.from({ length: 40 }, (_, at) => ({ label: `Team ${at + 1}`, features: [] })), features)
  assert.ok(many.length > 1)
  assert.match(many[0].title, /^Closure \(1 of \d+\)$/)
  assert.ok(!scopedKinds.includes('closure'))
})

test('PIR-290: meeting.epicPages — an Epic once with a title of 1 to 80 characters, at most 20; written only with an entry and read tolerantly with notes (TC-PIR-398)', () => {
  assert.equal(epicPageProblem({ epic: 110, title: 'Audits in depth' }), '')
  assert.match(epicPageProblem({ epic: 0, title: 'x' }), /choose an Epic/)
  assert.match(epicPageProblem({ epic: 110, title: ' ' }), /enter a title/)
  assert.match(epicPageProblem({ epic: 110, title: 'x'.repeat(81) }), /at most 80 characters/)
  assert.match(epicPageProblem({ epic: 110, title: 'a {b}' }), /without \{ \}/)
  assert.match(epicPageProblem({ epic: 110, title: 'x' }, new Set([110])), /an Epic at most once/)
  assert.match(epicPagesProblems(Array.from({ length: 21 }, (_, at) => ({ epic: at + 1, title: 'x' })))[0], /At most 20/)
  const read = readEpicPages([{ epic: 110, title: ' Audits ' }, { epic: 110, title: 'again' }, { epic: 'x', title: 'no id' }, { epic: 100, title: '' }, 5, { epic: 100, title: 'Tools' }])
  assert.deepEqual(read.epicPages, [{ epic: 110, title: 'Audits' }, { epic: 100, title: 'Tools' }])
  assert.equal(read.notes.length, 4)
  assert.equal(readEpicPages(Array.from({ length: 25 }, (_, at) => ({ epic: at + 1, title: 'x' }))).epicPages.length, 20)
  const settings = teamed({ epicPages: [{ epic: 110, title: 'Audits' }] })
  assert.deepEqual(serializeMeetingSettings(settings).epicPages, [{ epic: 110, title: 'Audits' }])
  assert.deepEqual(parseMeetingSettings(serializeMeetingSettings(settings)).epicPages, [{ epic: 110, title: 'Audits' }])
  assert.deepEqual(meetingSettingsChanges(teamed(), settings), ['Per-Epic slides'])
  // The kind: after AI initiatives, before the Action list, shown by default, no slide without an entry.
  assert.equal(defaultSlideOrder.indexOf('epic-pages'), defaultSlideOrder.indexOf('ai-initiatives') + 1)
  assert.ok(defaultSlideOrder.indexOf('epic-pages') < defaultSlideOrder.indexOf('actions') && !defaultHiddenSlides.includes('epic-pages'))
  assert.ok(!kindsOf(meetingOf()).includes('epic-pages'))
})

test('PIR-291: a Per-Epic slide — every Feature of the Epic in the meeting by ID with State, Assigned To and Moved to; the table runs on; an Epic without Features says so; one item per entry (TC-PIR-399)', () => {
  const meeting = meetingOf(teamed({ epicPages: [{ epic: 100, title: 'Tools in depth' }, { epic: 999, title: 'Nothing here' }] }))
  const slides = meetingSlides(meeting).filter((slide) => slide.kind === 'epic-pages')
  assert.deepEqual(slides.map((slide) => [slide.eyebrow, slide.title]), [['EPIC · Tools (#100)', 'Tools in depth'], ['EPIC · #999', 'Nothing here']])
  assert.deepEqual(cellsOf(slides[0].body, 'epic-page'), [['Feature', 'Created', 'State', 'Assigned To', 'Moved to'], ['#204 Feature 204', '1 Aug 2026', 'Active', 'Ken Ito', '—'], ['#205 Feature 205', '1 Aug 2026', 'Closed', 'Rita Gomez', '—'], ['#209 Feature 209', '1 Aug 2026', 'Active', 'Ken Ito', 'PI 27.1']])
  assert.doesNotMatch(slides[0].body, /example\.com/, 'display names only')
  assert.match(plain(slides[1].body), /No Feature of this Epic is in the meeting of PI 26\.4\./)
  assert.deepEqual(slides.map((slide) => { const unit = unitOf(slide); return `${unit.section} / ${unit.item}` }), ['kind:epic-pages / epicpage:100', 'kind:epic-pages / epicpage:999'])
  assert.equal(epicPageItem(100), 'epicpage:100')
  // One entry hidden for the PI in Conduct.
  assert.deepEqual(meetingSlides({ ...meeting, arrangement: { ...emptyArrangement(), hidden: ['kind:epic-pages/epicpage:999'] } }).filter((slide) => slide.kind === 'epic-pages').map((slide) => slide.title), ['Tools in depth'])
  // Many Features: "(n of N)", nothing cut. Unassigned; a hostile title is text.
  const lots = Array.from({ length: 60 }, (_, at) => ({ id: 1000 + at, title: at ? `Feature ${at}` : '<img src=x>', epicId: 7, epic: 'Big', state: 'New', assignedTo: '' }))
  const long = epicPageSlides({ ...meeting, settings: teamed({ epicPages: [{ epic: 7, title: 'Big Epic' }] }) }, lots)
  assert.ok(long.length > 1)
  assert.match(long[0].title, /^Big Epic \(1 of \d+\)$/)
  assert.equal(long.reduce((sum, slide) => sum + cellsOf(slide.body, 'epic-page').filter((row) => row[0] !== 'Feature').length, 0), 60)
  assert.match(long[0].body, /Unassigned/)
  assert.doesNotMatch(long[0].body, /<img/)
  assert.ok(long.every((slide) => slide.item === 'epicpage:7'))
  assert.ok(!scopedKinds.includes('epic-pages'))
  // Oldest first by the Created Date, then by ID; a Feature without one last; closed ones listed (changed 17 Dec 2026).
  const dated = [{ id: 3, title: 'C', epicId: 8, epic: 'Imp', state: 'Closed', assignedTo: '', createdDate: '2026-09-01T08:00:00Z' }, { id: 1, title: 'A', epicId: 8, epic: 'Imp', state: 'Active', assignedTo: '' }, { id: 2, title: 'B', epicId: 8, epic: 'Imp', state: 'Done', assignedTo: '', createdDate: '2026-07-15T08:00:00Z' }]
  const sorted = epicPageSlides({ ...meeting, settings: teamed({ epicPages: [{ epic: 8, title: 'Improvements' }] }) }, dated)
  assert.deepEqual(cellsOf(sorted[0].body, 'epic-page').slice(1).map((row) => [row[0], row[1], row[2]]), [['#2 B', '15 Jul 2026', 'Done'], ['#3 C', '1 Sept 2026', 'Closed'], ['#1 A', '—', 'Active']])
})

test('PIR-292: Teams, not Groups — the slides, the Slides list, the pop-up texts and the settings say Team; the stored keys, the kind keys and General / Misc keep their names (TC-PIR-400)', async () => {
  assert.deepEqual([slideKindLabel.groups, slideKindLabel.team, slideKindLabel['group-flow']], ['Features per team', 'Sections per person', 'Team dividers and Releases per team'])
  for (const kind of ['agenda', 'groups', 'group-flow']) assert.match(slideKindNote[kind], /with teams only/, kind)
  assert.doesNotMatch(Object.values(slideKindLabel).concat(Object.values(slideKindNote)).join('\n'), /\b[Gg]roups?\b/)
  assert.match(noGroupsText, /^No teams are set up/)
  assert.equal(hiddenTeamText, 'The team dividers are hidden in the Slides list (Edit meeting presentation…).')
  const meeting = meetingOf(teamed({ hiddenSlides: [] }))
  const text = meetingSlides(meeting).map((slide) => `${slide.eyebrow} ${slide.title} ${slide.body}`).join('\n').replace(/<[^>]+>/g, ' ')
  assert.doesNotMatch(text, /\b[Gg]roups?\b/, 'no slide says group')
  assert.match(text, /Features per team/)
  assert.match(text, /All teams/)
  // Nothing stored is renamed: the keys of the file.
  const written = serializeMeetingSettings(teamed({ groupDividerCounts: true, groupStreams: [{ group: 'Quality Tools', streams: ['CP'] }], general: { name: 'General / Misc', epics: [], include: true } }))
  for (const key of ['teams', 'general', 'groupDividerCounts', 'groupStreams']) assert.ok(key in written, key)
  assert.equal(written.general.name, 'General / Misc')
  // The texts of the setup and of the pop-up (source check — \r?\n safe: single lines only).
  const [panel, confirm, tabs] = await Promise.all(['src/components/PiMeetingSettingsPanel.tsx', 'src/components/PiMeetingConfirm.tsx', 'src/settingsTabs.ts'].map((file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8')))
  for (const wording of ['Edit teams…', '＋ Add team…', 'Releases per team']) assert.ok(panel.includes(wording), wording)
  assert.doesNotMatch(`${panel}\n${confirm}`, /Edit groups…|Add group…|group dividers|Features per group/)
  assert.match(tabs, /'Teams'/)
  // Kept apart: the placeholders of the team's template.
  const pptx = await readFile(new URL('../src/piMeetingPptx.ts', import.meta.url), 'utf8')
  assert.match(pptx, /\{GroupName\}/)
})

test('PIR-293: Tools per source as a pie — a slice per source, the legend with count and whole-per-cent share adding up to 100, the note kept and the Source / Tools table for the .pptx (TC-PIR-401)', () => {
  const today = '2026-12-11'
  const status = (extra = {}) => ({ today, days: 30, total: 40, overdue: 0, due: 0, none: 3, later: 37, expiring: [], sources: [{ name: 'Tool Validations', count: 30 }, { name: 'Lab list', count: 12 }, { name: 'Bench', count: 1 }], completed: [], ...extra })
  const first = plain(toolSlides({ tools: status() })[0].body)
  assert.match(first, /<svg[^>]*aria-label="Tools per source — pie chart"/)
  const shares = [...first.matchAll(/(Tool Validations|Lab list|Bench) — (\d+) \((\d+) %\)/g)].map((found) => [found[1], Number(found[2]), Number(found[3])])
  const legend = ['Tool Validations', 'Lab list', 'Bench'].map((name) => shares.find((entry) => entry[0] === name))
  assert.deepEqual(legend.map((entry) => entry[1]), [30, 12, 1])
  assert.equal(legend.reduce((sum, entry) => sum + entry[2], 0), 100, 'the shares are of the sum of the source counts and add up to 100')
  assert.match(first, /A tool in two sources counts in each\./)
  // The figures without the chart: the table beside the pie (the .pptx draws it full width).
  assert.deepEqual(cellsOf(first, 'tools-sources').slice(1), [['Tool Validations', '30'], ['Lab list', '12'], ['Bench', '1']])
  assert.match(first, /class="side-by-side"/)
  // A source without tools is no slice but stays in the table; no sources: no chart.
  const zero = plain(toolSlides({ tools: status({ sources: [{ name: 'Tool Validations', count: 30 }, { name: 'Empty list', count: 0 }] }) })[0].body)
  assert.doesNotMatch(zero, /Empty list — 0 \(/)
  assert.ok(cellsOf(zero, 'tools-sources').some((row) => row[0] === 'Empty list'))
  assert.doesNotMatch(plain(toolSlides({ tools: status({ sources: [] }) })[0].body), /Tools per source — pie chart/)
  // Shown by default, after Topics and before Risks.
  assert.ok(!defaultHiddenSlides.includes('tools'))
  assert.deepEqual(defaultSlideOrder.slice(defaultSlideOrder.indexOf('topics'), defaultSlideOrder.indexOf('topics') + 3), ['topics', 'tools', 'risks'])
})

test('PIR-294: the Tools expiry — the status pie of four counts, the expiring tools per source with No source, the Source column, and the snapshot’s source names and later count; at most two slides (TC-PIR-402)', () => {
  const today = '2026-12-11'
  const row = (name, status, days, links) => ({ entry: { name, version: '1', sources: Object.fromEntries(links.map((id) => [id, { inSource: true }])) }, ...(days == null ? {} : { due: new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10), days }), status })
  const sources = [{ id: 'stream', name: 'Tool Validations' }, { id: 'lab', name: 'Lab list', category: 'tools' }, { id: 'docs', name: 'Validation documents', category: 'documents' }]
  const snapshot = toolsSnapshot([row('A', 'overdue', -5, ['stream', 'lab']), row('B', 'due', 3, ['lab', 'docs']), row('C', 'due', 9, []), row('D', 'none', undefined, ['stream']), row('E', 'later', 90, ['stream']), row('F', 'later', 99, ['stream'])], 6, 30, today, sources)
  assert.deepEqual([snapshot.overdue, snapshot.due, snapshot.none, snapshot.later], [1, 2, 1, 2])
  assert.deepEqual(snapshot.expiring.map((tool) => [tool.name, tool.sources]), [['A', ['Tool Validations', 'Lab list']], ['B', ['Lab list']], ['C', []]], 'Tool List sources only, names only')
  assert.equal(toolsSnapshot([row('A', 'overdue', -5, ['stream'])], 1, 30, today).expiring[0].sources, undefined, 'without the file’s sources: no names')
  const tools = { ...snapshot, sources: [{ name: 'Tool Validations', count: 4 }, { name: 'Lab list', count: 2 }], completed: [] }
  // (b) a bar per source with its overdue and due-soon tools; a tool in two sources in each; none: "No source", last.
  assert.deepEqual(expirySourceRows(tools), [{ name: 'Tool Validations', overdue: 1, due: 0 }, { name: 'Lab list', overdue: 1, due: 1 }, { name: noSource, overdue: 0, due: 1 }])
  assert.equal(noSource, 'No source')
  const slides = toolSlides({ tools })
  assert.ok(slides.length <= 2, 'at most two slides')
  assert.ok(slides.every((slide) => slide.kind === 'tools'))
  const body = plain(slides.at(-1).body)
  // (a) the status pie: the four counts, each tool once, with count and share.
  assert.match(body, /<svg[^>]*aria-label="Expiry status — pie chart"/)
  for (const wording of ['Overdue — 1 (17 %)', 'Due in the next 30 days — 2 (33 %)', 'Valid beyond 30 days — 2 (33 %)', 'No due date — 1 (17 %)']) assert.ok(body.includes(wording), wording)
  assert.match(body, /Expiring tools per source/)
  assert.deepEqual(tilesOf(body).slice(-3), ['Overdue: 1', 'Due in the next 30 days: 2', 'No due date: 1'], 'the three tiles stay')
  // (c) the column Source, joined with ", ", "—" for none; the rows and their order as PIR-227.
  const table = cellsOf(body, 'tools')
  assert.deepEqual(table[0], ['Tool', 'Version', 'Source', 'Due date', 'Days left', 'Status'])
  assert.deepEqual(table.slice(1).map((cells) => `${cells[0]} | ${cells[2]} | ${cells[5]}`), ['A | Tool Validations, Lab list | Overdue', 'B | Lab list | Due soon', 'C | — | Due soon'])
  // More sources than bars: the note; a snapshot from before (no later, no sources) still draws.
  assert.equal(maxSourceBars, 6)
  assert.equal(moreBarsText(2), '+ 2 more sources with expiring tools — see Tool Validations → Expiry list.')
  const older = toolSlides({ tools: { today, days: 30, total: 5, overdue: 1, due: 0, none: 1, expiring: [{ name: 'A', version: '1', due: '2026-12-01', days: -10 }], sources: [{ name: 'Tool Validations', count: 5 }], completed: [] } })
  assert.match(plain(older.at(-1).body), /Valid beyond 30 days — 3 \(60 %\)/)
  assert.deepEqual(cellsOf(older.at(-1).body, 'tools')[1][2], '—')
})

test('PIR-282, PIR-286, PIR-291: the new kinds are in the HTML file and the .pptx plan as native slides (TC-PIR-403)', async () => {
  const meeting = meetingOf(teamed({ groupStreams: [{ group: 'Platform Services', streams: ['DP'] }], epicPages: [{ epic: 100, title: 'Tools in depth' }] }))
  const html = await buildMeetingHtml(meeting)
  for (const wording of ['TEAM · 1 OF 2', 'RELEASES · TEAM 1 OF 2', 'Releases — Platform Services', 'CLOSURE', 'Tools in depth']) assert.ok(html.includes(wording), wording)
  const plan = deckPlan(meeting)
  const native = (kind) => plan.filter((entry) => entry.from === 'native' && entry.slide.kind === kind).length
  assert.deepEqual([native('group-flow'), native('closure'), native('epic-pages')], [3, 1, 1])
})

test('PIR-289: ＋ Add action… under every slide in Conduct — the Action list’s pop-up adding to the same draft; disabled with the save reason and at 50 actions; none in Review or on the Action list slide (TC-PIR-397)', async () => {
  // One list: an added item is appended to the notes of the PI, a changed one replaced — nothing else is touched.
  const notes = { ...emptyNotes('PI 26.4'), focus: ['Fewer carry-overs'] }
  const first = { id: 't-000000000001', action: 'Book the rig', owner: 'Rita Gomez', due: '2027-01-15' }
  const one = withItem(notes, first)
  assert.deepEqual([one.items, one.focus, notes.items], [[first], ['Fewer carry-overs'], []])
  assert.deepEqual(withItem(one, { ...first, action: 'Book the rig early' }).items, [{ ...first, action: 'Book the rig early' }])
  assert.equal(withItem(one, { id: 't-000000000002', action: 'Ask the vendor', owner: 'Ken Ito' }).items.length, 2)
  assert.equal(notesProblem(one), '', 'the same checks as the Action list')
  // The reasons: where the actions cannot be saved, that reason; else the list is full at 50.
  assert.equal(maxItems, 50)
  assert.equal(addActionBlock(0, ''), '')
  assert.equal(addActionBlock(49, ''), '')
  assert.equal(addActionBlock(50, ''), 'At most 50 actions.')
  assert.equal(addActionBlock(50, 'View as: the actions are not saved.'), 'View as: the actions are not saved.')
  // The deck (source check; single lines): Conduct only, the whole deck only (actions), not on the Action list slide, and
  // the draft's own change — no second save path.
  const [deck, editor] = await Promise.all(['src/components/PiMeetingDeck.tsx', 'src/components/PiMeetingActions.tsx'].map((file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8')))
  assert.match(deck, /\{conducting && editors && notes && actions && current && slideKey !== 'actions' && <AddAction [^\n]*change=\{change\}[^\n]*saveWhy=\{meeting\.actionsSaveWhy\(deck\)\} \/>\}/)
  const add = /export function AddAction\([\s\S]*?\r?\n\}\r?\n/.exec(editor)[0]
  assert.match(add, /addActionBlock\(notes\.items\.length, saveWhy\)/)
  assert.match(add, /disabled=\{Boolean\(why\)\}[^\n]*＋ Add action…<\/button>/)
  assert.match(add, /<WriteBlocked reason=\{why\} \/>/)
  assert.match(add, /<ItemDialog item=\{null\}[^\n]*change\(\(value\) => withItem\(value, item\)\)/)
  assert.doesNotMatch(add, /saveNotes|writeMeetingActions|git\./, 'nothing is written here: Save actions to Git saves the draft')
})

test('PIR-290: the part Per-Epic slides of Edit meeting presentation… — a table with ＋ Add Per-Epic slide…, Edit…, Remove and ↑ ↓, the Epic picker “#id title” and the required marks (TC-PIR-398)', async () => {
  const panel = await readFile(new URL('../src/components/PiMeetingSettingsPanel.tsx', import.meta.url), 'utf8')
  for (const wording of ['<h3>Per-Epic slides</h3>', 'aria-label="Per-Epic slides"', '＋ Add Per-Epic slide…', 'aria-label={`Move ${entry.title} up`}', 'aria-label={`Move ${entry.title} down`}', 'aria-label={`Edit ${entry.title}`}', 'aria-label={`Remove ${entry.title}`}', "['Per-Epic slides',"]) assert.ok(panel.includes(wording), wording)
  const editor = /function EpicPageEditor\([\s\S]*?\r?\n\}\r?\n/.exec(panel)[0]
  assert.match(editor, /<RequiredLegend \/>/)
  assert.equal(editor.match(/<RequiredMark \/>/g).length, 2)
  assert.match(editor, /<SearchSelect label="Epic" required/)
  assert.match(editor, /epicPageProblem\(next, new Set\(taken\)\)/)
  assert.match(editor, /!taken\.includes\(id\)/, 'an Epic that has a slide is not offered')
  assert.match(panel, /const epicOption = [^\n]*`#\$\{id\} \$\{/)
  assert.match(panel, /disabled=\{Boolean\(pagesFull\)\}[^\n]*<WriteBlocked reason=\{pagesFull\} \/>/)
})

test('PIR-295: Still open on the team divider and the Closure slide — not Closed / Done and not carried forward; a Feature closed outside the PI’s dates is named (TC-PIR-405)', () => {
  const span = { start: '2026-10-01', end: '2026-12-31' }
  const list = [
    { state: 'Active', closedDate: '', status: 'pending' },
    { state: 'New', closedDate: '', status: 'reviewed', review: { moveValue: 'No' } },
    { state: 'Active', closedDate: '', status: 'reviewed', review: { moveValue: 'Yes' } },
    { state: 'Active', closedDate: '', movedTo: 'PI 27.1' },
    { state: 'Closed', closedDate: '2026-11-10T10:00:00Z' },
    { state: 'Done', closedDate: '2027-01-05T10:00:00Z' },
  ]
  assert.deepEqual(stillOpenCounts(list, span), { open: 2, closedOutside: 1 })
  assert.deepEqual(stillOpenCounts(list, undefined), { open: 2, closedOutside: 0 }, 'without the PI’s dates nothing is named as closed outside')
  assert.deepEqual(stillOpenCounts([], span), { open: 0, closedOutside: 0 })
  const meeting = meetingOf()
  const open = teamDividerSlides(meeting, { label: 'Team A', team: { name: 'Team A', short: '', epics: [] }, features: list }, 0, 1, [])
  assert.deepEqual(tilesOf(open[0].body), ['In the PI: 6', 'Still open: 2'])
  assert.match(plain(open[0].body), /not Closed \/ Done, not carried forward/)
})

// PIR-296 (product owner, 17 Dec 2026: "Add the Feature ID, Epic ID in PI Review"; TC-PIR-406).
test('PIR-296: the Epics of a team divider with their IDs — “#110 Audits”; General / Misc by Epic ID with “No Epic” last; the .pptx carries the same text', () => {
  assert.equal(epicWithId(110, 'Audits'), '#110 Audits')
  assert.equal(epicWithId(110, ''), '#110')
  assert.equal(epicWithId(undefined, ''), 'No Epic')
  assert.equal(epicWithId(undefined, 'Loose name'), 'Loose name')
  const settings = teamed({ teams: [pls], general: { name: 'General / Misc', epics: [], include: true } })
  const meeting = meetingOf(settings)
  const sections = groupSections(meeting)
  assert.deepEqual(sections.map((section) => groupEpicLabels(meeting, section)), [['#110 Audits'], ['#100 Tools', '#120 Plans']])
  const loose = { label: 'General / Misc', general: settings.general, features: [{ ...features[0], epic: '', epicId: undefined }, ...features.slice(3)] }
  assert.equal(groupEpicLabels(meeting, loose).at(-1), 'No Epic', '"No Epic" last')
  const dividers = meetingSlides(meeting).filter((slide) => slide.kind === 'group-flow' && slide.eyebrow.startsWith('TEAM'))
  assert.deepEqual(dividers.map((slide) => [...slide.body.matchAll(/<li><div class="[^"]*">([^<]*)<\/div><\/li>/g)].map((found) => found[1])), [['#110 Audits'], ['#100 Tools', '#120 Plans']])
  // PIR-283's other divider (the Sections per person, PIR-271) keeps the names.
  assert.deepEqual(groupEpicNames(meeting, sections[0]), ['Audits'])
  // The .pptx draws the same slide from its HTML.
  const native = deckPlan(meeting).filter((entry) => entry.from === 'native' && entry.slide.kind === 'group-flow' && entry.slide.eyebrow.startsWith('TEAM'))
  assert.ok(native.length === 2 && native[0].slide.body.includes('#110 Audits'))
})

test('PIR-296: Topics for discussion names each point’s Features by ID and title, also a point joined from several Features; Learnings and Struggles per person keep the titles', () => {
  const same = features.map((entry) => entry.id === 204 ? { ...entry, assignedTo: 'Rita Gomez' } : entry)
  const topics = topicSlides({ ...meetingOf(), features: same })
  assert.equal(topics.length, 1)
  assert.match(topics[0].body, /book the rig early<\/div><\/td><td><div class=\"c l1\">#201 Feature 201, #204 Feature 204<\/div>/)
  assert.match(topics[0].body, /vendor late<\/div><\/td><td><div class=\"c l1\">#201 Feature 201, #204 Feature 204<\/div>/)
  const untitled = topicSlides({ ...meetingOf(), features: same.map((entry) => entry.id === 201 ? { ...entry, title: '' } : entry) })
  assert.match(untitled[0].body, />#201, #204 Feature 204<\/div>/, 'a Feature without a title by its ID once')
  const person = personThemeSlides({ ...meetingOf(), features: same })
  assert.match(person[0].body, />Feature 201, Feature 204<\/div>/)
})

test('PIR-296: a Feature slide shows the Epic with its ID — the Epic fact “#110 Audits” in the HTML deck and {Epic} of the .pptx; “No Epic” without one', () => {
  const meeting = meetingOf()
  const slide = meetingSlides({ ...meeting, settings: { ...meeting.settings, hiddenSlides: [] } }).find((entry) => entry.title === '#201 Feature 201')
  assert.match(slide.body, /<dt>Epic<\/dt><dd[^>]*>#110 Audits<\/dd>/)
  assert.equal(featureValues(meeting, features[0]).Epic, '#110 Audits')
  assert.equal(featureValues(meeting, features[0]).FeatureId, '201')
  assert.equal(featureValues(meeting, { ...features[0], epic: '', epicId: undefined }).Epic, 'No Epic')
})
