import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml, groupSections, meetingSlides, personSections, teamSectionOrder } from '../src/piMeeting.ts'
import { arrangedPlan, buildMeetingPptx } from '../src/piMeetingPptx.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { groupCounts } from '../src/piMeetingExec.ts'
import { arrangeEntries, arrangeRows, deckModel, emptyArrangement, maxArrangementId, moveSection, scopedKinds, showItem, showSection, unitOf } from '../src/piMeetingArrange.ts'
import { defaultMeetingSettings, mergeMeetingSettings, meetingSettingsChanges, parseMeetingSettings, sameMeetingSettings, serializeMeetingSettings } from '../src/piMeetingSettings.ts'
import { slideKindNote } from '../src/piMeetingSlides.ts'
import { unzip } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'

// PIR-270…PIR-274 (product owner, 14 Dec 2026: "Add divider per Group"; TC-PIR-370…TC-PIR-374): a group divider in front
// of the first person section of each group. Synthetic data only: the groups Platform Services (PLS, Audits #110), Lab
// Systems (LAB, Rigs #130) and Quality Tools (QTL, Tools #100), General / Misc for Plans #120 and no Epic.
const review = (mode = '') => ({ author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first', struggles: 'Vendor late', move: 'No', moveValue: 'No', movePi: '', mode, reviewMode: mode, remarks: '', fields: [], text: '' })
const feature = (id, epic, epicId, assignedTo, extra = {}) => ({ id, title: `Feature ${id}`, epic, ...(epicId ? { epicId } : {}), assignedTo, state: 'Active', status: 'reviewed', review: review(), ...extra })
const features = [
  feature(301, 'Audits', 110, 'Ken Ito'), feature(302, 'Audits', 110, 'Rita Gomez'),
  feature(303, 'Rigs', 130, 'Rita Gomez'),
  feature(304, 'Tools', 100, 'Ana Silva'), feature(305, 'Tools', 100, 'Rita Gomez', { state: 'Closed', closedDate: '2026-10-01' }),
  feature(306, '', undefined, ''), feature(307, 'Plans', 120, 'Ken Ito', { movedTo: 'PI 27.1' }),
]
const pls = { name: 'Platform Services', short: 'PLS', epics: [110] }, lab = { name: 'Lab Systems', short: 'LAB', epics: [130, 140] }, qtl = { name: 'Quality Tools', short: '', epics: [100] }
// PIR-282: Team dividers and Releases per team is hidden here, so the Sections per person draw the team dividers (PIR-270) these tests are about.
const grouped = (extra = {}) => ({ ...defaultMeetingSettings(), hiddenSlides: ['group-flow'], teams: [pls, lab, qtl], general: { name: 'General / Misc', epics: [], include: true }, ...extra })
const meetingOf = (settings = grouped(), extra = {}, list = features) => ({ pi: 'PI 26.4', builtAt: '14 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: list, settings, ...extra })
const plain = (html) => html.replace(/ class="([^"]*?) ?c l\d+"(?: title="[^"]*")?/g, (_, cls) => cls ? ` class="${cls}"` : '')
const teamOf = (slides) => slides.filter((slide) => ['team', 'discuss', 'reviewed'].includes(slide.kind))
const dividerOf = (slides, name) => slides.find((slide) => slide.kind === 'team' && slide.item?.startsWith('group:') && slide.title === name)

test('TC-PIR-370: group dividers in the groups’ order, General / Misc last, each in front of its first person; people by first group then name; one section per person (PIR-270, PIR-158, PIR-166)', () => {
  const meeting = meetingOf()
  assert.deepEqual(teamSectionOrder(meeting).sections.map((section) => section.name), ['Ken Ito', 'Rita Gomez', 'Ana Silva', 'Unassigned'], 'Ken and Rita under Platform Services, Ana under Quality Tools, Unassigned under General / Misc')
  assert.deepEqual(personSections(meeting).map((section) => section.name), ['Ana Silva', 'Ken Ito', 'Rita Gomez', 'Unassigned'], 'the name order stays for the person-themes and Topics')
  const slides = meetingSlides(meeting)
  const shown = teamOf(slides).filter((slide) => slide.kind === 'team').map((slide) => `${slide.title} · ${slide.eyebrow}`)
  assert.deepEqual(shown, [
    'Platform Services · TEAM · 1 OF 4', 'Ken Ito · ASSIGNED TO · 1 OF 4', 'Rita Gomez · ASSIGNED TO · 2 OF 4',
    'Lab Systems · TEAM · 2 OF 4', 'Quality Tools · TEAM · 3 OF 4', 'Ana Silva · ASSIGNED TO · 3 OF 4',
    'General / Misc · TEAM · 4 OF 4', 'Unassigned · ASSIGNED TO · 4 OF 4',
  ], 'Lab Systems: its people all shown earlier — its divider stays, followed by the next group’s')
  // Each Feature slide once; a person in several groups has one section (under the first).
  const ids = teamOf(slides).filter((slide) => slide.kind !== 'team').map((slide) => slide.title)
  assert.deepEqual([...ids].sort(), features.map((entry) => `#${entry.id} Feature ${entry.id}`).sort())
  assert.equal(shown.filter((line) => line.startsWith('Rita Gomez')).length, 1)
  // The last group with no new person: its divider is the last item of the section before it.
  const noUnassigned = meetingSlides(meetingOf(grouped(), {}, features.filter((entry) => entry.id !== 306)))
  const last = teamOf(noUnassigned).at(-1)
  assert.deepEqual([last.title, last.section, last.item], ['General / Misc', 'person:ana silva', 'group:general / misc'])
  // No groups: no group dividers, the people by name (PIR-166 unchanged).
  const flat = teamOf(meetingSlides(meetingOf(grouped({ teams: [] })))).filter((slide) => slide.kind === 'team').map((slide) => slide.title)
  assert.deepEqual(flat, ['Ana Silva', 'Ken Ito', 'Rita Gomez', 'Unassigned'])
})

test('TC-PIR-371: what a group divider shows — name, short name, Epics, People, the earlier-group line; every value escaped (PIR-271, PIR-43)', () => {
  const slides = meetingSlides(meetingOf())
  const platform = plain(dividerOf(slides, 'Platform Services').body)
  assert.match(platform, /<p class="big">PLS<\/p>/)
  assert.match(platform, /<p>Epics: Audits<\/p>/)
  assert.match(platform, /<p>People: Ken Ito, Rita Gomez<\/p>/)
  assert.doesNotMatch(platform, /earlier group/)
  // Lab Systems: an Epic of the setup without a Feature in the PI (#140) is named by its ID; its person shown earlier.
  const labBody = plain(dividerOf(slides, 'Lab Systems').body)
  assert.match(labBody, /<p>Epics: Rigs, #140<\/p>/)
  assert.match(labBody, /<p class="muted">Their section is under an earlier team: Rita Gomez<\/p>/)
  // No short name: no line for it. General / Misc: the Epics of its Features, "No Epic" last; "Unassigned" last.
  const tools = plain(dividerOf(slides, 'Quality Tools').body)
  assert.doesNotMatch(tools, /class="big"/)
  assert.match(tools, /People: Ana Silva, Rita Gomez/)
  const general = plain(dividerOf(slides, 'General / Misc').body)
  assert.match(general, /<p>Epics: Plans, No Epic<\/p>/)
  assert.match(general, /<p>People: Ken Ito, Unassigned<\/p>/)
  assert.match(general, /Their section is under an earlier team: Ken Ito/)
  // Hostile names: escaped in the slide and in the file.
  const hostile = { name: '<img src=x onerror=alert(1)>', short: '<b>', epics: [110] }
  const evil = meetingSlides(meetingOf(grouped({ teams: [hostile] }), {}, features.map((entry) => entry.epicId === 110 ? { ...entry, epic: '<script>x</script>' } : entry)))
  const divider = evil.find((slide) => slide.item === 'group:<img src=x onerror=alert(1)>')
  assert.ok(divider)
  assert.doesNotMatch(divider.body, /<img|<b>|<script>/)
  assert.match(divider.body, /&lt;b&gt;/)
  assert.match(divider.body, /&lt;script&gt;x&lt;\/script&gt;/)
})

test('TC-PIR-371: the counts on a group divider only with the setting, the same numbers as Features per group (PIR-271, PIR-98)', () => {
  const off = meetingSlides(meetingOf())
  assert.equal(off.filter((slide) => slide.item?.startsWith('group:')).some((slide) => /class="tiles/.test(slide.body)), false, 'off by default: no cards')
  const meeting = meetingOf(grouped({ groupDividerCounts: true }))
  const on = meetingSlides(meeting)
  for (const group of groupSections(meeting)) {
    const counts = groupCounts(group.features), body = plain(dividerOf(on, group.team?.name ?? group.label).body)
    assert.match(body, new RegExp(`<dt>In the PI</dt><dd><strong>${counts.inPi}</strong>`), group.label)
    assert.match(body, new RegExp(`<dt>Carried forward</dt><dd><strong>${counts.carried}</strong>`), group.label)
  }
  assert.match(plain(dividerOf(on, 'General / Misc').body), /<small>1 moved to a later PI<\/small>/)
})

test('TC-PIR-372: the setting “Show the counts on group dividers” — off by default, written only when ticked, read tolerantly, merged key by key (PIR-272, PIR-58, PIR-90)', () => {
  assert.equal(defaultMeetingSettings().groupDividerCounts, false)
  assert.equal('groupDividerCounts' in serializeMeetingSettings(defaultMeetingSettings()), false, 'not written while off')
  assert.equal(serializeMeetingSettings({ ...defaultMeetingSettings(), groupDividerCounts: true }).groupDividerCounts, true)
  assert.equal(parseMeetingSettings({ groupDividerCounts: true }).groupDividerCounts, true)
  assert.equal(parseMeetingSettings({}).groupDividerCounts, false, 'an older file: off')
  const odd = parseMeetingSettings({ groupDividerCounts: 'yes' })
  assert.equal(odd.groupDividerCounts, false)
  assert.ok(odd.fieldNotes.some((note) => /groupDividerCounts \(Show the counts on team dividers\) is not true or false — the default \(off\) is used/.test(note)))
  assert.equal(parseMeetingSettings({ groupDividerCounts: false }).fieldNotes, undefined)
  // The change is named in the commit message and counted as a change.
  const on = { ...defaultMeetingSettings(), groupDividerCounts: true }
  assert.deepEqual(meetingSettingsChanges(defaultMeetingSettings(), on), ['counts on team dividers'])
  assert.equal(sameMeetingSettings(defaultMeetingSettings(), on), false)
  // Two saves meanwhile: the key of the side that changed it survives.
  const theirs = { ...defaultMeetingSettings(), title: 'Other title' }
  const merged = mergeMeetingSettings(defaultMeetingSettings(), on, theirs, false)
  assert.deepEqual([merged.groupDividerCounts, merged.title], [true, 'Other title'])
})

test('TC-PIR-373: the .pptx and the template look — group dividers as the deck’s own slides at the same places as the HTML deck, never from slide 2 (PIR-273, PIR-159, PIR-171)', async () => {
  const meeting = meetingOf(grouped({ groupDividerCounts: true }))
  const html = meetingSlides(meeting).map((slide) => { const unit = unitOf(slide); return `${unit.section}/${unit.item}` })
  const plan = arrangedPlan(meeting)
  const native = plan.filter((entry) => entry.slide.from === 'native' && entry.slide.slide.kind === 'team')
  assert.deepEqual(native.map((entry) => entry.slide.slide.title), ['Platform Services', 'Lab Systems', 'Quality Tools', 'General / Misc'])
  assert.deepEqual(native.map((entry) => `${entry.unit.section}/${entry.unit.item}`), ['person:ken ito/group:platform services', 'person:ana silva/group:lab systems', 'person:ana silva/group:quality tools', 'person:unassigned/group:general / misc'])
  assert.deepEqual([...new Set(plan.map((entry) => `${entry.unit.section}/${entry.unit.item}`))].filter((id) => id.startsWith('person:')), [...new Set(html)].filter((id) => id.startsWith('person:')), 'the same places as the HTML deck')
  assert.equal(plan.filter((entry) => entry.slide.from === 'group').length, 4, 'slide 2 only for the four person dividers')
  // In the file: the divider text on a slide of slide 3's layout, no {AssignedTo}.
  const deck = await buildMeetingPptx(meeting, syntheticDeckTemplate(), new Date('2026-12-14T10:00:00Z'))
  const files = await unzip(deck.bytes), decoder = new TextDecoder()
  const at = plan.findIndex((entry) => entry.slide.from === 'native' && entry.slide.slide.title === 'Platform Services') + 1
  const xml = decoder.decode(files.get(`ppt/slides/slide${at}.xml`)), texts = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((found) => found[1]).join('|')
  assert.match(texts, /Platform Services\|TEAM · 1 OF 4\|PLS\|/)
  assert.match(texts, /Epics: Audits/)
  assert.match(texts, /People: Ken Ito, Rita Gomez/)
  assert.match(texts, /In the PI\|2/)
  assert.doesNotMatch(texts, /ASSIGNED TO|\{AssignedTo\}/)
  const featureLayout = /slideLayout\d+\.xml/.exec(decoder.decode(files.get(`ppt/slides/_rels/slide${at + 3}.xml.rels`)))?.[0]
  assert.equal(/slideLayout\d+\.xml/.exec(decoder.decode(files.get(`ppt/slides/_rels/slide${at}.xml.rels`)))?.[0], featureLayout, 'the layout of the native slides (slide 3’s)')
  // The HTML deck in the template's look: person dividers from slide 2, group dividers as the deck's own slides.
  const drawn = await meetingLook(meeting, syntheticDeckTemplate({ look: true }))
  assert.ok(drawn.look, drawn.notes.join(' '))
  const file = await buildMeetingHtml(meeting, drawn.look)
  const sectionOf = (label) => new RegExp(`<section class="([^"]*)"[^>]*aria-label="\\d+ of \\d+: ${label}"`).exec(file)?.[1]
  assert.match(sectionOf('Platform Services'), /^slide slide-team$/)
  assert.match(sectionOf('Ken Ito'), /tpl-divider/)
})

test('TC-PIR-374: group dividers in the Slides list, Conduct and a scoped Review — items of the person section, moved and hidden with it, labelled "Group · …"; none in a scoped Review (PIR-274, PIR-183, PIR-186, PIR-181)', () => {
  assert.match(slideKindNote.team, /with teams, a divider before each team’s people/)
  const meeting = meetingOf()
  const slides = meetingSlides(meeting)
  const model = deckModel(slides, unitOf, (slide) => slide.title)
  const ken = model.find((section) => section.section === 'person:ken ito')
  assert.equal(ken.label, 'Assigned To · Ken Ito', 'the section is named after the person')
  assert.deepEqual(ken.items.slice(0, 2).map((entry) => entry.label), ['Team · Platform Services', 'Divider · Ken Ito'])
  assert.deepEqual(model.find((section) => section.section === 'person:ana silva').items.slice(0, 3).map((entry) => entry.item), ['group:lab systems', 'group:quality tools', 'divider'])
  // Hiding the person section hides its group divider; moving it moves the divider too.
  const hidden = arrangeEntries(slides, unitOf, showSection(emptyArrangement(), 'person:ken ito', false, false), [])
  assert.equal(hidden.some((slide) => slide.title === 'Platform Services'), false)
  const moved = arrangeEntries(slides, unitOf, moveSection(model, emptyArrangement(), 'person:ken ito', 1), []).filter((slide) => slide.kind === 'team').map((slide) => slide.title)
  assert.deepEqual(moved.slice(0, 3), ['Rita Gomez', 'Platform Services', 'Ken Ito'])
  // Conduct hides the group divider alone, as a single slide.
  const single = arrangeEntries(slides, unitOf, showItem(emptyArrangement(), 'person:ken ito', 'group:platform services', false), [])
  assert.deepEqual([single.some((slide) => slide.title === 'Platform Services'), single.some((slide) => slide.title === 'Ken Ito')], [false, true])
  // A saved arrangement without group items keeps working: the divider takes its default place (first).
  const saved = { ...emptyArrangement(), items: { 'person:ken ito': ['feature:301', 'divider'] } }
  const rows = arrangeRows(model, saved, [])
  assert.deepEqual(rows.find((row) => row.section === 'person:ken ito').items.map((entry) => entry.item), ['group:platform services', 'feature:301', 'feature:307', 'divider'], 'a new item without a predecessor first; the others as saved')
  // The item ids stay within the arrangement's cap (a group name is at most 60 characters).
  assert.ok(`group:${'x'.repeat(60)}`.length < maxArrangementId)
  // A scoped Review: no group dividers.
  const scoped = meetingSlides(meetingOf(grouped(), { only: scopedKinds }))
  assert.equal(scoped.some((slide) => slide.item?.startsWith('group:')), false)
  assert.ok(scoped.some((slide) => slide.item === 'divider'), 'the person dividers stay')
})
