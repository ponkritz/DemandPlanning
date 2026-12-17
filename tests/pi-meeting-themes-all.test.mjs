import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareMeeting } from '../src/piMeetingPrepare.ts'
import { hasThemes, meetingSlides, personSections, personThemeSlides, slideMakers, themeFeaturesOf } from '../src/piMeeting.ts'
import { buildMeetingPptx } from '../src/piMeetingPptx.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { setDiscussion } from '../src/piReview.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { unzip } from '../src/xlsx.ts'

// PIR-297 (TC-PIR-407): the Learnings and Struggles slides are not limited to the Epics tagged to a team — a reviewed
// Feature whose Epic is in no team (General / Misc not included, PIR-276) still gives its Learnings and Struggles, while
// every other slide stays without it. Synthetic data only: Epic Tools #100 is the team "Platform Services"; Epic Audits
// #110 is in no team. PI 26.4: 201 Rita (Tools), 203 Ana (Tools), 202 and 204 Ken (Audits), 205 Ken (Audits, no review).
const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '', state: 'Active', createdDate: '2026-08-01T00:00:00Z' }
const who = { rita: { assignedTo: 'Rita Gomez', assignedToEmail: 'rita.gomez@example.com' }, ken: { assignedTo: 'Ken Ito', assignedToEmail: 'ken.ito@example.com' }, ana: { assignedTo: 'Ana Silva', assignedToEmail: 'ana.silva@example.com' } }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, iterationPath: 'p', assignedTo: '', ...extra })
const tools = wi(100, 'Epic', 'Tools'), audits = wi(110, 'Epic', 'Audits')
const feature = (id, epic, person) => wi(id, 'Feature', `Feature ${id}`, { parentId: epic.id, iterationPath: 'p\\PI 26.4', ...who[person] })
const inPi = [feature(201, tools, 'rita'), feature(202, audits, 'ken'), feature(203, tools, 'ana'), feature(204, audits, 'ken'), feature(205, audits, 'ken')]
const rows = inPi.map((item) => ({ item, epic: item.parentId === 100 ? tools : audits }))
const reviewText = (learnings, struggles, mode = 'Offline Review') => buildReviewComment({ learnings, struggles, move: 'No', moveReason: '', movePi: 'PI 27.1', remarks: '', reviewedPi: 'PI 26.4', mode })
const discussion = (text) => ({ state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', text }], capped: false, readAt: '2026-11-26T10:00:00Z' })
setDiscussion('o/p/203', discussion(reviewText('pair on reviews', 'test lab busy')))
// 202 is to Discuss during Meeting (Topics for discussion, PIR-246); the others are reviewed offline.
setDiscussion('o/p/202', discussion(reviewText('audit checklist saves a day', 'auditor availability', 'Discuss during Meeting')))
setDiscussion('o/p/201', discussion(reviewText('book the rig early', 'vendor late', 'Discuss during Meeting')))
setDiscussion('o/p/204', discussion(reviewText('audit checklist saves a day', 'evidence spread over sites')))
setDiscussion('o/p/205', discussion(reviewText('None', 'None')))
const team = { name: 'Platform Services', short: 'PLS', epics: [100] }
// Every kind shown, General / Misc not included (the default, PIR-275).
const setup = { ...builtInFormSetup(), meeting: { ...defaultMeetingSettings(), teams: [team], hiddenSlides: [] } }
const scopes = { full: { full: true }, member: { full: false, email: 'ken.ito@example.com', name: 'Ken Ito', epics: [] }, owner: { full: false, email: 'ana.silva@example.com', name: 'Ana Silva', epics: [110] } }
const at = new Date('2026-11-26T10:00:00Z')
const build = async (scope, scoped) => (await prepareMeeting({ pi: 'p\\PI 26.4', rows, setup, start: '2026-09-01', config: null, pat: '', readBlocked: '', viewer: { env: { name: 'Rita Gomez' } }, scope }, scoped, at).prepare(() => {})).meeting
const ids = (list) => list.map((entry) => entry.id)
const bodyOf = (slides) => slides.map((slide) => `${slide.eyebrow} ${slide.title} ${slide.body}`).join('\n')

test('TC-PIR-407: the build keeps the reviewed Features of an Epic in no team with Learnings or Struggles apart (themeOnly) — not in the deck’s Features (PIR-297, PIR-276)', async () => {
  const meeting = await build(scopes.full, false)
  assert.deepEqual(ids(meeting.features), [201, 203], 'the deck’s Features: the team’s Epic only (PIR-276 unchanged)')
  assert.deepEqual(ids(meeting.themeOnly), [202, 204], '205 has only “None” answers: left out')
  assert.deepEqual(ids(themeFeaturesOf(meeting)), [201, 203, 202, 204])
  assert.equal(hasThemes(meeting.themeOnly[0]), true)
  // General / Misc included: nothing is left out, so nothing is kept apart.
  const included = await (prepareMeeting({ pi: 'p\\PI 26.4', rows, setup: { ...setup, meeting: { ...setup.meeting, general: { name: 'General / Misc', epics: [], include: true } } }, start: '2026-09-01', config: null, pat: '', readBlocked: '', viewer: { env: { name: 'Rita' } }, scope: scopes.full }, false, at).prepare(() => {}))
  assert.equal(included.meeting.themeOnly, undefined)
  assert.deepEqual(ids(included.meeting.features), [201, 202, 203, 204, 205])
})

test('TC-PIR-407: a Feature under an Epic not tagged to any team appears on the Learnings, the Struggles, the Learnings and Struggles per person and the Topics for discussion slides (HTML deck and .pptx); no other slide names it (PIR-297)', async () => {
  const meeting = await build(scopes.full, false)
  const slides = meetingSlides(meeting)
  const learnings = bodyOf(slides.filter((slide) => slide.kind === 'learnings')), struggles = bodyOf(slides.filter((slide) => slide.kind === 'struggles'))
  assert.match(learnings, /#202<\/span>[^\r\n]*audit checklist saves a day/)
  assert.match(learnings, /#204<\/span>/)
  assert.match(learnings, /#201<\/span>[^\r\n]*book the rig early/, 'the team’s Features stay')
  assert.match(struggles, /#202<\/span>[^\r\n]*auditor availability/)
  assert.match(struggles, /#204<\/span>[^\r\n]*evidence spread over sites/)
  assert.match(learnings, /THEMES · 4 LEARNINGS/, 'one line each of 201, 202, 203 and 204 (the Themes list every line, PIR-45)')
  // Learnings and Struggles per person: Ken (every Feature in no team's Epic) gets his slide; the same point of 202 and 204 once.
  const person = slides.filter((slide) => slide.kind === 'person-themes')
  assert.deepEqual(person.map((slide) => slide.title), ['Ana Silva', 'Ken Ito', 'Rita Gomez'])
  assert.match(person[1].body, /audit checklist saves a day<\/div><\/td><td><div class="c l1">Feature 202, Feature 204<\/div>/)
  assert.match(person[1].body, /auditor availability/)
  // Topics for discussion (the Learnings and Struggles of the default deck): Ken's slide with 202, to Discuss during Meeting.
  const topics = slides.filter((slide) => slide.kind === 'topics')
  assert.deepEqual(topics.map((slide) => slide.title), ['Ken Ito', 'Rita Gomez'])
  assert.match(topics[0].body, /audit checklist saves a day<\/div><\/td><td><div class="c l1">#202 Feature 202<\/div>/)
  assert.match(topics[0].body, /auditor availability/)
  assert.doesNotMatch(bodyOf(topics), /#204|evidence spread/, '204 is reviewed offline: not a topic')
  // Every other slide stays without them (PIR-276): no Feature slide, no person section, no count.
  const others = bodyOf(slides.filter((slide) => !['learnings', 'struggles', 'person-themes', 'topics'].includes(slide.kind)))
  assert.doesNotMatch(others, /Feature 202|Feature 204|#202|#204|Ken Ito|audit checklist/)
  assert.deepEqual(personSections(meeting).map((section) => section.name), ['Ana Silva', 'Rita Gomez'], 'the Sections per person are unchanged')
  // The .pptx draws the same slides.
  const files = await unzip((await buildMeetingPptx(meeting, null)).bytes)
  const pptx = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, data]) => new TextDecoder().decode(data)).join('\n')
  assert.match(pptx, /audit checklist saves a day/)
  assert.match(pptx, /evidence spread over sites/)
  assert.match(pptx, /Ken Ito/)
})

test('TC-PIR-407: a scoped Review — a person scope still shows only that person’s Features, also those in no team’s Epic (PIR-297, PIR-181)', async () => {
  const member = await build(scopes.member, true)
  assert.deepEqual(ids(member.features), [], 'Ken’s Features are all in Audits: none in the deck')
  assert.deepEqual(ids(member.themeOnly), [202, 204])
  const person = personThemeSlides(member)
  assert.deepEqual(person.map((slide) => slide.title), ['Ken Ito'])
  assert.match(person[0].body, /audit checklist saves a day/)
  const owner = await build(scopes.owner, true)
  assert.deepEqual([ids(owner.features), ids(owner.themeOnly)], [[203], [202, 204]], 'Ana: her own Feature and those of Audits, the Epic she is the Product Owner of')
  assert.doesNotMatch(bodyOf(personThemeSlides(owner)), /book the rig early/, 'nobody else’s Feature')
  // A meeting saved before this version (no themeOnly) gives its slides as before.
  const old = { ...owner, themeOnly: undefined }
  assert.doesNotMatch(bodyOf(slideMakers.learnings(old)), /#202/)
})
