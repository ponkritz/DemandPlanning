import test from 'node:test'
import assert from 'node:assert/strict'
import { groupSections, meetingFeatures, meetingSlides, personSections, teamParts, teamSectionOrder } from '../src/piMeeting.ts'
import { meetingExec } from '../src/piMeetingData.ts'
import { arrangedPlan } from '../src/piMeetingPptx.ts'
import { buildMeetingPptx } from '../src/piMeetingPptx.ts'
import { itemKey, unitOf } from '../src/piMeetingArrange.ts'
import { unzip } from '../src/xlsx.ts'
import { epicReleaseFigures } from '../src/piMeetingEpicReleases.ts'
import { meetingConfirmModel, notIncludedText } from '../src/piMeetingConfirm.ts'
import { defaultMeetingSettings, leaveOutGeneral, meetingSettingsChanges, parseMeetingSettings, readGeneral, serializeMeetingSettings } from '../src/piMeetingSettings.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// PIR-275…PIR-278: General / Misc is optional in the PI Review Meeting (off by default). Synthetic data only.
const wi = (id, type, extra = {}) => ({ key: `example/project/${id}`, id, title: `${type} ${id}`, workItemType: type, state: 'Active', assignedTo: 'Rita Gomez', iterationPath: 'Project\\PI 26.4', ...extra })
const epic = (id) => wi(id, 'Epic', { assignedTo: '', iterationPath: 'Project' })
const epics = { 100: epic(100), 130: epic(130) }
// Rita: named group (201) and General / Misc (202, no Epic); Ana: only named (203); Lee: only General / Misc (204 in the no-group Epic 130).
const items = [wi(201, 'Feature', { parentId: 100 }), wi(202, 'Feature', { assignedTo: 'Rita Gomez' }), wi(203, 'Feature', { parentId: 100, assignedTo: 'Ana Silva' }), wi(204, 'Feature', { parentId: 130, assignedTo: 'Lee Park' })]
const rows = items.map((item) => ({ item, ...(item.parentId ? { epic: epics[item.parentId] } : {}) }))
const features = meetingFeatures(rows, () => undefined, builtInFormSetup(), '2026-09-21', 'PI 26.4')
const pls = { name: 'Platform Services', short: 'PLS', epics: [100] }
// PIR-282: Team dividers and Releases per team is hidden here, so the Sections per person draw the team dividers (PIR-270) these tests are about.
const base = { ...defaultMeetingSettings(), hiddenSlides: ['group-flow'], teams: [pls] }
const on = { ...base, general: { name: 'General / Misc', epics: [], include: true } }
const meetingOf = (settings, list = features) => ({ pi: 'PI 26.4', builtAt: '27 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-21', features: list, settings })

test('PIR-275, PIR-277: General / Misc is not included by default; include is read tolerantly and written only when true', () => {
  assert.equal(defaultMeetingSettings().general.include, undefined)
  assert.equal(parseMeetingSettings({ teams: [pls] }).general.include, undefined, 'missing = not included')
  assert.equal(readGeneral({ name: 'Misc' }, []).general.include, undefined)
  assert.equal(readGeneral({ include: true }, []).general.include, true)
  for (const value of ['yes', 1, null, 'true']) {
    const read = readGeneral({ name: 'Other work', include: value }, [])
    assert.equal(read.general.include, undefined, `${String(value)} = not included`)
    assert.equal(read.general.name, 'Other work', 'the name stays')
    assert.match(read.notes.join(' '), /not true or false/)
  }
  assert.equal(readGeneral({ include: false }, []).notes.length, 0)
  assert.equal('include' in serializeMeetingSettings(base).general, false, 'written only when true')
  assert.equal(serializeMeetingSettings(on).general.include, true)
  const saved = serializePiFormSetup({ ...builtInFormSetup(), meeting: on })
  assert.equal(JSON.parse(saved).meeting.general.include, true)
  assert.equal(parsePiFormSetup(saved).meeting.general.include, true, 'read back')
  assert.deepEqual(meetingSettingsChanges(base, on), ['teams'])
  // Untick: name and Epics stay saved.
  const off = { ...on, general: { name: 'Other work', epics: [130] } }
  assert.deepEqual(serializeMeetingSettings(off).general, { name: 'Other work', epics: [130] })
})

test('PIR-276, PIR-278: off — groupSections, the Agenda and the person sections leave General / Misc out; on — it is last', () => {
  const off = meetingOf(base, leaveOutGeneral(base, features, (feature) => feature.epicId).kept)
  assert.deepEqual(groupSections(off).map((section) => [section.label, section.features.map((entry) => entry.id)]), [['Platform Services (PLS)', [201, 203]]])
  assert.deepEqual(groupSections(meetingOf(on)).map((section) => section.label), ['Platform Services (PLS)', 'General / Misc'])
  // Even a Meeting made with the Features of General / Misc still in it leaves them out of the sections (one rule).
  const raw = meetingOf(base)
  assert.deepEqual(groupSections(raw).map((section) => section.label), ['Platform Services (PLS)'])
  assert.deepEqual(personSections(raw).map((section) => [section.name, section.features.map((entry) => entry.id)]), [['Ana Silva', [203]], ['Rita Gomez', [201]]], 'Rita keeps her section with the named-group Feature only; Lee (all in General / Misc) has none')
  assert.deepEqual(teamSectionOrder(raw).sections.map((section) => section.name), ['Ana Silva', 'Rita Gomez'])
  assert.deepEqual(personSections(meetingOf(on)).map((section) => section.name), ['Ana Silva', 'Lee Park', 'Rita Gomez'])
  // Dividers: one group only.
  const dividers = teamParts(raw).filter((part) => 'divider' in part)
  assert.equal(dividers.length, 1)
  assert.deepEqual(teamParts(meetingOf(on)).filter((part) => 'divider' in part).length, 2)
  // The Agenda and the slides.
  const agenda = meetingSlides(raw).find((slide) => slide.kind === 'agenda').body
  assert.doesNotMatch(agenda, /General/)
  assert.match(meetingSlides(meetingOf(on)).find((slide) => slide.kind === 'agenda').body, /General \/ Misc/)
  assert.equal(meetingSlides(raw).some((slide) => /General \/ Misc/i.test(`${slide.eyebrow} ${slide.title}`)), false)
})

test('PIR-276: no groups — the setting has no effect; Releases per Epic follows the same rule', () => {
  assert.deepEqual(leaveOutGeneral({ ...base, teams: [] }, features, (feature) => feature.epicId).left, [])
  assert.equal(groupSections(meetingOf({ ...base, teams: [] })).length, 0)
  assert.equal(personSections(meetingOf({ ...base, teams: [] })).length, 3)
  const split = leaveOutGeneral(base, features, (feature) => feature.epicId)
  assert.deepEqual([split.kept.map((entry) => entry.id), split.left.map((entry) => entry.id)], [[201, 203], [202, 204]])
  assert.equal(leaveOutGeneral(on, features, (feature) => feature.epicId).left.length, 0)
  assert.deepEqual(epicReleaseFigures(meetingOf(base)).map((entry) => entry.epicId), [100], 'Epic 130 (General / Misc) has no slide')
  assert.deepEqual(epicReleaseFigures(meetingOf(on)).map((entry) => entry.epicId), [100, 130])
})

test('PIR-276, PIR-278: the confirmation names what is left out — Features and people with none left in the meeting', () => {
  const titles = (id) => `Epic #${id}`
  const model = (settings) => meetingConfirmModel({ pi: 'PI 26.4', settings, rows, epicTitle: titles, at: new Date('2026-12-13T09:30:00Z'), builtBy: 'Rita Gomez', team: '' })
  const off = model(base).general
  assert.deepEqual([off.included, off.shown, off.leftOut], [false, false, { features: 2, people: 1 }])
  assert.equal(notIncludedText(off.leftOut), 'Not included in the meeting: 2 Features, 1 person')
  assert.equal(notIncludedText({ features: 1, people: 2 }), 'Not included in the meeting: 1 Feature, 2 people')
  const included = model(on).general
  assert.deepEqual([included.included, included.shown, included.leftOut], [true, true, null])
  assert.equal(model({ ...base, teams: [] }).general.leftOut, null, 'no groups: nothing is left out')
})

// ---- DF-1266: the executive figures built from all the items (hours, trends, long-running) leave General / Misc out too ----
const node = (path, start, end) => ({ name: path.split('\\').at(-1), path: `\\Project\\Iteration\\${path}`, ...(start ? { attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${end}T00:00:00Z` } } : {}) })
const iterations = [node('PI 26.3'), node('PI 26.3\\Sprint 1', '2026-06-08', '2026-09-06'), node('PI 26.4'), node('PI 26.4', '2026-09-07', '2026-11-29'), node('PI 26.4\\Sprint 1', '2026-09-07', '2026-11-29')]
const xi = (id, workItemType, title, extra = {}) => ({ organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '', key: `o/p/${id}`, id, workItemType, title, state: 'Active', assignedTo: 'Rita Gomez', iterationPath: 'p', ...extra })
const xEpics = { 100: xi(100, 'Epic', 'Epic 100'), 130: xi(130, 'Epic', 'Epic 130') }
const xFeature = (id, parent, extra = {}) => xi(id, 'Feature', `Feature ${id}`, { parentId: parent, iterationPath: 'p\\PI 26.4', createdDate: '2026-08-01T00:00:00Z', ...extra })
let nextTask = 1000
const hoursTask = (month, parent, hours) => xi(nextTask++, 'Task', `${month} | Time Writing`, { parentId: parent, originalEstimate: hours, completedWork: hours })
const xPi = [xFeature(201, 100), xFeature(203, 100, { assignedTo: 'Ana Silva' }), xFeature(204, 130, { assignedTo: 'Lee Park' }), xFeature(205, 130, { assignedTo: 'Lee Park', state: 'Closed', closedDate: '2026-10-10T08:00:00Z' })]
const xItems = [...Object.values(xEpics), ...xPi, xFeature(300, 100, { iterationPath: 'p', createdDate: '2025-01-01T00:00:00Z' }), xFeature(304, 130, { iterationPath: 'p', createdDate: '2025-01-01T00:00:00Z' }),
  hoursTask('October 2026', 201, 30), hoursTask('October 2026', 204, 50), hoursTask('November 2026', 204, 20)]
const xRows = xPi.map((item) => ({ item, epic: xEpics[item.parentId] }))
const capacity = { absenceEpicId: 999, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, npraHoursPerMonth: 0, defaultJoinedOn: '2026-01-01' }
const xSetup = builtInFormSetup()
const xFeatures = meetingFeatures(xRows, () => undefined, xSetup, '2026-09-01', 'PI 26.4')
// What prepareMeeting does: the deck's Features without those of General / Misc, then the executive figures from all the items.
const deckOf = (settings, previous = []) => {
  const kept = leaveOutGeneral(settings, xFeatures, (feature) => feature.epicId).kept
  const exec = meetingExec({ pi: 'PI 26.4', features: kept, iterations, items: xItems, capacity, today: '2026-11-26', start: '2026-09-01', setup: xSetup, settings, pis: ['p\\PI 26.4', 'p\\PI 26.3'], previousFeatures: previous, discussionOf: () => undefined, releases: [], streamEpics: { DP: [100, 130] }, moveOf: () => 'No' })
  return { pi: 'PI 26.4', builtAt: '27 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: kept, settings, exec, team: 'Quality' }
}
const execSettings = (settings) => ({ ...settings, streams: ['DP'] })
const slideText = (meeting) => meetingSlides(meeting).map((slide) => `${slide.eyebrow} ${slide.title} ${slide.body}`).join('\n')
const left = /Epic 130|#130|\bFeature 204\b|\bFeature 205\b|\bFeature 304\b/

test('TC-PIR-379: no slide of the deck — hours per Epic, trends, long-running Features — names an Epic or Feature of General / Misc when it is not included (DF-1266)', () => {
  const offSettings = execSettings(base), onSettings = execSettings(on)
  const off = deckOf(offSettings)
  assert.equal(left.test(slideText(off)), false, 'no General / Misc Epic or Feature title on any slide')
  assert.deepEqual(off.exec.hours.byEpic.map((entry) => entry.epicId), [100], 'Hours per Epic: Epic 100 only')
  assert.equal(off.exec.hours.total, 30, 'the total is of the Epics kept (the rows add up)')
  assert.deepEqual(off.exec.long.rows.map((entry) => entry.id), [300])
  assert.deepEqual(off.exec.long.byStream.map((entry) => [entry.stream, entry.count]), [['DP', 1]], 'the count of the stream follows the rows')
  assert.match(slideText(off), /Epic 100/, 'the Epics of the groups stay')
  // Control: with General / Misc included the same fixture does reach those slides, so the check above can fail.
  const included = deckOf(onSettings)
  assert.match(slideText(included), /Epic 130/)
  assert.match(slideText(included), /Feature 304/)
  assert.deepEqual(included.exec.hours.byEpic.map((entry) => entry.epicId).sort(), [100, 130])
  assert.equal(included.exec.hours.total, 100)
})

test('TC-PIR-379: the previous PI’s comparison figures leave the Features of General / Misc out too, like this PI’s (DF-1266)', () => {
  const earlier = [{ id: 150, title: 'Old 150', epic: 'Epic 100', epicId: 100, state: 'Closed', closedDate: '2026-07-01', status: 'none' }, { id: 151, title: 'Old 151', epic: 'Epic 130', epicId: 130, state: 'Closed', closedDate: '2026-07-02', status: 'none' }]
  assert.equal(deckOf(execSettings(base), earlier).exec.previous.closed, 1, 'only Feature 150 (Epic 100, in a group)')
  assert.equal(deckOf(execSettings(on), earlier).exec.previous.closed, 2, 'included: both count')
})

test('TC-PIR-379: the .pptx leaves General / Misc out when it is not included', async () => {
  const names = (bytes) => unzip(bytes).then((files) => [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, data]) => new TextDecoder().decode(data)).join('\n'))
  // As prepareMeeting builds it: the Features of General / Misc are not in the list.
  const raw = meetingOf(base, leaveOutGeneral(base, features, (feature) => feature.epicId).kept)
  const offText = await names((await buildMeetingPptx(raw, null)).bytes), onText = await names((await buildMeetingPptx(meetingOf(on), null)).bytes)
  assert.doesNotMatch(offText, /General \/ Misc/, 'no slide of the .pptx names it')
  assert.doesNotMatch(offText, /Feature (202|204)\b/, 'nor the Features of it (202 has no Epic, 204 is in Epic 130)')
  assert.match(offText, /Feature 201\b/, 'the Features of the group stay')
  assert.match(onText, /General \/ Misc/, 'control: ticked, the .pptx names it')
  assert.match(onText, /Feature 204\b/)
  const planOf = (meeting) => arrangedPlan(meeting).map((entry) => entry.unit.item)
  assert.equal(planOf(raw).some((item) => /general/i.test(item)), false)
  assert.equal(planOf(meetingOf(on)).some((item) => /general/i.test(item)), true)
})

test('TC-PIR-379: a saved arrangement naming group:general / misc still opens when it is not included', () => {
  const generalUnits = meetingSlides(meetingOf(on)).map(unitOf).filter((unit) => /general \/ misc/i.test(`${unit.section} ${unit.item}`))
  assert.ok(generalUnits.length > 0, 'ticked, the deck has units named for General / Misc')
  const kept = leaveOutGeneral(base, features, (feature) => feature.epicId).kept
  const other = meetingSlides(meetingOf(base, kept)).map(unitOf)
  const section = generalUnits[0].section
  const arrangement = { sections: [section], items: { [section]: generalUnits.map((unit) => unit.item) }, hidden: generalUnits.map((unit) => itemKey(unit.section, unit.item)), shown: [] }
  const opened = { ...meetingOf(base, kept), arrangement }
  let slides
  assert.doesNotThrow(() => { slides = meetingSlides(opened) })
  assert.doesNotThrow(() => arrangedPlan(opened))
  assert.equal(slides.some((slide) => /general \/ misc/i.test(`${slide.eyebrow} ${slide.title} ${slide.body}`)), false, 'the item is simply not listed')
  assert.deepEqual(slides.map((slide) => slide.title), meetingSlides(meetingOf(base, kept)).map((slide) => slide.title), 'the other slides keep their order')
  assert.equal(other.some((unit) => generalUnits.some((entry) => entry.section === unit.section && entry.item === unit.item)), false)
  // The same arrangement with it ticked finds its items again.
  assert.ok(meetingSlides({ ...meetingOf(on), arrangement }).length > 0)
})
