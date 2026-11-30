import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml, deckSlides, meetingFeatures, meetingSlides, setupHiddenKinds } from '../src/piMeeting.ts'
import { deckPlan } from '../src/piMeetingPptx.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { arrangeEntries, arrangeRows, arrangementSaveBlock, canConductMeeting, deckModel, emptyArrangement, hasFullScope, inScope, mergeArrangementText, mergeOrder, moveItem, moveSection, personKey, readArrangement, saveArrangement, scopedKinds, serializeArrangement, showItem, showSection, titleSection, unitOf } from '../src/piMeetingArrange.ts'
import { arrangementPath, isArrangementPath } from '../src/piMeetingFile.ts'
import { defaultPolicy, parseAccess, rightsFor, serializeAccess } from '../src/access.ts'

// PIR-180…PIR-189 (product owner, 30 Nov 2026: "re-arrange in the output, not as part of setup … Re-arrange, Hide"):
// TC-PIR-180…TC-PIR-187. Synthetic data only: PI 26.4, the Epics Tools #100 and Audits #110, three people.
const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, state: 'Active', assignedTo: 'Rita Gomez', assignedToEmail: 'rita.gomez@example.com', iterationPath: 'p\\PI 26.4', ...extra })
const tools = wi(100, 'Epic', 'Tools'), audits = wi(110, 'Epic', 'Audits')
const ken = { assignedTo: 'Ken Ito', assignedToEmail: 'ken.ito@example.com' }, ana = { assignedTo: 'Ana Silva', assignedToEmail: 'ana.silva@example.com' }
const items = [wi(201, 'Feature', 'Calibrate rig', { parentId: 100 }), wi(202, 'Feature', 'Audit plan', { parentId: 110, ...ken }), wi(203, 'Feature', 'Fixture library', { parentId: 100, ...ana }), wi(204, 'Feature', 'Gauge list', { parentId: 110, ...ken })]
const rows = items.map((item) => ({ item, epic: item.parentId === 100 ? tools : audits }))
const review = (mode) => ({ text: `Feature Review for PI 26.4\nLearnings of PI 26.4:\n- book the rig early\nStruggles of PI 26.4:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1:\nNo\nReview meeting:\n${mode}`, author: 'Rita Gomez' })
const done = (comment) => ({ state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', ...comment }], capped: false, readAt: '2026-11-26T10:00:00Z' })
const discussions = { 'o/p/201': done(review('Discuss during Meeting')), 'o/p/202': done(review('Offline Review')), 'o/p/203': done(review('Offline Review')), 'o/p/204': done(review('Discuss during Meeting')) }
const setup = builtInFormSetup(), start = '2026-09-01'
const meetingOf = (settings = {}, extra = {}, list = rows) => ({ pi: 'PI 26.4', builtAt: '30 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: meetingFeatures(list, (key) => discussions[key], setup, start, 'PI 26.4'), settings: { ...defaultMeetingSettings(), ...settings }, ...extra })
const sections = (slides) => [...new Set(slides.map((slide) => unitOf(slide).section))]

test('PIR-182: every slide has a stable identity — the person sections, their divider and Feature slides, a kind’s slides; run-on parts stay with their slide (TC-PIR-180)', () => {
  const slides = deckSlides(meetingOf())
  const people = sections(slides).filter((section) => section.startsWith('person:'))
  assert.deepEqual(people, ['person:ana silva', 'person:ken ito', 'person:rita gomez'])
  const ken = slides.filter((slide) => unitOf(slide).section === personKey('Ken Ito')).map((slide) => unitOf(slide).item)
  assert.deepEqual(ken, ['divider', 'feature:202', 'feature:204'], 'the divider, then the Feature slides as the deck builds them')
  assert.deepEqual(unitOf({ kind: 'learnings', title: 'Learnings (2 of 3)' }), { kind: 'learnings', section: 'kind:learnings', item: 'slide:learnings' })
  assert.deepEqual(unitOf({ kind: 'epic-releases', title: 'Tools (#100) (2 of 2)' }), { kind: 'epic-releases', section: 'kind:epic-releases', item: 'epic:100' })
  assert.equal(sections(slides)[0], titleSection)
})

test('PIR-183…PIR-186: move and hide sections and single slides — the Title stays first and shown, a kind hidden in the setup can be shown again, Reset is the setup order (TC-PIR-181)', () => {
  const meeting = meetingOf({ hiddenSlides: ['learnings'] }), slides = deckSlides(meeting), model = deckModel(slides, unitOf, (slide) => slide.title)
  const hidden = setupHiddenKinds(meeting)
  // Without an arrangement: the setup order, the kinds hidden there left out — today's deck.
  assert.deepEqual(meetingSlides(meeting).map((slide) => slide.title), meetingSlides({ ...meeting, arrangement: emptyArrangement() }).map((slide) => slide.title))
  assert.ok(!meetingSlides(meeting).some((slide) => slide.kind === 'learnings'))
  // Move Struggles up twice, Ken's section to the top (after the Title), Feature 202 above 204, hide Rita's divider and
  // the Summary, show Learnings again.
  let value = emptyArrangement()
  value = moveSection(model, value, 'kind:struggles', -1)
  for (let step = 0; step < 20; step += 1) value = moveSection(model, value, personKey('Ken Ito'), -1)
  value = moveSection(model, value, titleSection, 1)
  value = moveItem(model, value, personKey('Ken Ito'), 'feature:204', -1)
  value = showItem(value, personKey('Rita Gomez'), 'divider', false)
  value = showSection(value, 'kind:summary', false, false)
  value = showSection(value, 'kind:learnings', true, true)
  const shown = meetingSlides({ ...meeting, arrangement: value }), units = shown.map(unitOf)
  assert.equal(units[0].section, titleSection, 'the Title stays first')
  assert.deepEqual(units.slice(1, 4).map((unit) => `${unit.section}/${unit.item}`), ['person:ken ito/divider', 'person:ken ito/feature:204', 'person:ken ito/feature:202'])
  assert.ok(!units.some((unit) => unit.section === 'kind:summary'), 'the Summary is hidden')
  assert.ok(!units.some((unit) => unit.section === personKey('Rita Gomez') && unit.item === 'divider'), 'one slide hidden, the rest of the section kept')
  assert.ok(units.some((unit) => unit.section === personKey('Rita Gomez') && unit.item === 'feature:201'))
  assert.ok(units.some((unit) => unit.kind === 'learnings'), 'a kind hidden in the setup is shown again for this meeting')
  assert.ok(units.findIndex((unit) => unit.kind === 'struggles') < units.findIndex((unit) => unit.kind === 'learnings'))
  // The rows of Arrange slides: the hidden ones are listed (to show again), the Title fixed.
  const list = arrangeRows(model, value, hidden)
  assert.equal(list[0].fixed, true)
  assert.equal(list.find((row) => row.section === 'kind:summary').hidden, true)
  assert.equal(list.find((row) => row.section === 'kind:learnings').bySetup, true)
  assert.equal(list.find((row) => row.section === 'kind:learnings').hidden, false)
  // Hiding the Title does nothing; showing a hidden section again; Reset is the empty arrangement (the setup order).
  assert.deepEqual(showSection(value, titleSection, false, false), value)
  assert.ok(meetingSlides({ ...meeting, arrangement: showSection(value, 'kind:summary', true, false) }).some((slide) => slide.kind === 'summary'))
})

test('PIR-184: a saved arrangement and a changed PI — removed Features are ignored, new Features, people and kinds take their setup place (TC-PIR-182)', () => {
  assert.deepEqual(mergeOrder(['c', 'x', 'a', 'a', 7], ['a', 'b', 'c', 'd']), ['c', 'd', 'a', 'b'], 'd after c, b after a: each after the one before it by default')
  assert.deepEqual(mergeOrder([], ['a', 'b']), ['a', 'b'])
  const value = { ...emptyArrangement(), sections: ['kind:title', personKey('Rita Gomez'), personKey('Gone Person'), 'kind:summary'], items: { [personKey('Ken Ito')]: ['feature:202', 'feature:999', 'feature:204'] }, hidden: ['person:gone person', 'kind:summary/slide:nothing'] }
  // A new person (Lee Park) with a new Feature 205 under Tools.
  const more = [...rows, { item: wi(205, 'Feature', 'New fixture', { parentId: 100, assignedTo: 'Lee Park', assignedToEmail: 'lee.park@example.com' }), epic: tools }]
  const slides = meetingSlides({ ...meetingOf({}, {}, more), arrangement: value }), people = sections(slides).filter((section) => section.startsWith('person:'))
  assert.deepEqual(people, ['person:rita gomez', 'person:ana silva', 'person:ken ito', 'person:lee park'], 'Rita moved first; the others after her in name order, Lee new in his place')
  assert.deepEqual(slides.filter((slide) => unitOf(slide).section === personKey('Ken Ito')).map((slide) => unitOf(slide).item), ['divider', 'feature:202', 'feature:204'])
})

test('PIR-183, PIR-187: the arrangement in Git — written and read tolerantly; another PI, another schema or broken JSON is the setup order with a note (TC-PIR-183)', () => {
  const value = { sections: ['kind:summary'], items: { 'person:ken ito': ['feature:202'] }, hidden: ['kind:hours'], shown: [] }
  const text = serializeArrangement('PI 26.4', value, 'Rita Gomez')
  assert.ok(!text.includes('@'), 'no email in the file')
  assert.deepEqual(readArrangement(text, 'PI 26.4'), { arrangement: value, savedBy: 'Rita Gomez', note: '' })
  assert.match(readArrangement(text, 'PI 27.1').note, /another PI/)
  assert.match(readArrangement('{', 'PI 26.4').note, /could not be read/)
  assert.match(readArrangement('{"schema":2,"kind":"pi-meeting-arrangement","pi":"PI 26.4"}', 'PI 26.4').note, /not one this version reads/)
  assert.deepEqual(readArrangement(JSON.stringify({ schema: 1, kind: 'pi-meeting-arrangement', pi: 'PI 26.4', sections: 'x', hidden: [1, 'kind:hours', 'kind:hours', 'y'.repeat(300)], items: { a: 'b' } }), 'PI 26.4').arrangement, { sections: [], items: {}, hidden: ['kind:hours'], shown: [] })
  assert.deepEqual(readArrangement(null, 'PI 26.4').arrangement, emptyArrangement())
  assert.equal(arrangementPath('PI 26.4'), 'pi-review/meetings/PI-26.4/arrangement.json')
  assert.equal(isArrangementPath(arrangementPath('PI 26.4')), true)
  for (const path of ['pi-review/meetings/PI-26.4/../access.json', 'pi-review/meetings/PI-26.4/arrangement.js', 'access.json']) assert.equal(isArrangementPath(path), false, path)
  // The queued write: the later save wins as a whole, so a newer one saved by someone else is kept.
  assert.equal(mergeArrangementText(null, 'mine', 'theirs', true), 'mine')
  assert.equal(mergeArrangementText(null, 'mine', 'theirs', false), 'theirs')
})

test('PIR-180, PIR-187: who conducts — pireview.conduct (Tool Owner, Admin, Scrum Master, People Manager), today’s conductors of an older access.json keep it; the write checks the right itself (TC-PIR-184)', async () => {
  const policy = defaultPolicy('lead@example.com')
  const holders = Object.entries(policy.roles).filter(([, rights]) => rights.actions.includes('pireview.conduct')).map(([role]) => role)
  assert.deepEqual(holders, ['Tool Owner', 'Admin', 'People Manager', 'Scrum Master'])
  // A file written before permissions 10: the starting matrix for the roles it lists, and every role with
  // pireview.post or pireview.setup there (the People Manager of the starting matrix keeps conducting).
  const v9 = JSON.parse(serializeAccess(policy)); v9.permissions = 9
  for (const rights of Object.values(v9.roles)) rights.actions = rights.actions.filter((key) => key !== 'pireview.conduct')
  const read = parseAccess(JSON.stringify(v9))
  for (const role of ['Tool Owner', 'Admin', 'Scrum Master', 'People Manager']) assert.ok(read.roles[role].actions.includes('pireview.conduct'), role)
  for (const role of ['Product Owner', 'Team Member']) assert.ok(!read.roles[role].actions.includes('pireview.conduct'), role)
  // Saved again (permissions 10), a right set to Not set stays so.
  read.roles['People Manager'].actions = read.roles['People Manager'].actions.filter((key) => key !== 'pireview.conduct')
  assert.ok(!parseAccess(serializeAccess(read)).roles['People Manager'].actions.includes('pireview.conduct'))
  assert.equal(rightsFor(null, 'x@example.com').actions.has('pireview.conduct'), false, 'fail closed before the roles load')
  assert.equal(canConductMeeting((action) => action === 'pireview.conduct'), true)
  assert.equal(canConductMeeting(() => false), false)
  // The write itself refuses without the right (and in View as, with sample data, without Git, with a read-only token).
  const ok = { canConduct: true, viewingAs: '', rolesMissing: false, isSample: false, connected: true, readOnly: false }
  assert.equal(arrangementSaveBlock(ok), '')
  assert.match(arrangementSaveBlock({ ...ok, canConduct: false }), /PI Review Meeting: conduct/)
  assert.match(arrangementSaveBlock({ ...ok, viewingAs: 'Team Member' }), /Viewing as Team Member/)
  assert.match(arrangementSaveBlock({ ...ok, isSample: true }), /sample data/)
  assert.match(arrangementSaveBlock({ ...ok, readOnly: true }), /read but not save/)
  assert.match(arrangementSaveBlock({ ...ok, rolesMissing: true }), /roles file is not loaded/)
  const writes = []
  const target = { writeMeetingArrangement: async (pi, text, message) => { writes.push({ pi, text, message }); return { text } } }
  const value = { ...emptyArrangement(), hidden: ['kind:hours'] }
  await assert.rejects(saveArrangement(target, { ...ok, canConduct: false }, 'PI 26.4', value, 'Ken Ito'), /PI Review Meeting: conduct/)
  await assert.rejects(saveArrangement(target, { ...ok, viewingAs: 'Team Member' }, 'PI 26.4', value, 'Ken Ito'), /Viewing as/)
  assert.equal(writes.length, 0, 'nothing reached Git')
  const saved = await saveArrangement(target, ok, 'PI 26.4', value, 'Rita Gomez')
  assert.equal(writes.length, 1)
  assert.equal(writes[0].message, 'PI Review Meeting slide arrangement — PI 26.4')
  assert.deepEqual(saved, { arrangement: value, keptNewer: false, savedBy: 'Rita Gomez' })
  // Someone else saved a newer one meanwhile: theirs is kept and returned.
  const theirs = serializeArrangement('PI 26.4', { ...emptyArrangement(), hidden: ['kind:summary'] }, 'Ken Ito')
  const kept = await saveArrangement({ writeMeetingArrangement: async () => ({ text: theirs }) }, ok, 'PI 26.4', value, 'Rita Gomez')
  assert.deepEqual(kept, { arrangement: { ...emptyArrangement(), hidden: ['kind:summary'] }, keptNewer: true, savedBy: 'Ken Ito' })
})

test('PIR-181: Review shows what the person may see — a Team Member their Features, a Product Owner their Epics’ Features, the full scope everything; the overview slides only for the full scope (TC-PIR-185)', () => {
  assert.equal(hasFullScope((action) => action === 'pireview.conduct'), true)
  assert.equal(hasFullScope((action) => action === 'pireview.post'), true)
  assert.equal(hasFullScope((action) => action === 'pireview.setup'), false)
  const member = { full: false, email: 'ken.ito@example.com', name: 'Ken Ito', epics: [] }
  const owner = { full: false, email: 'ana.silva@example.com', name: 'Ana Silva', epics: [110] }
  const scoped = (scope) => rows.filter((row) => inScope(scope, row.item, row.epic.id)).map((row) => row.item.id)
  assert.deepEqual(scoped({ full: true }), [201, 202, 203, 204])
  assert.deepEqual(scoped(member), [202, 204])
  assert.deepEqual(scoped(owner), [202, 203, 204], 'her own Feature and the Features of her Epic Audits')
  assert.deepEqual(scoped({ full: false, email: '', name: '', epics: [] }), [], 'nobody known: nothing')
  // By name only when the email is not known on one side (the rule of My PI Review).
  assert.equal(inScope({ full: false, email: '', name: 'ken ito', epics: [] }, { assignedTo: 'Ken Ito' }), true)
  assert.equal(inScope({ full: false, email: 'someone@example.com', name: 'Ken Ito', epics: [] }, { assignedTo: 'Ken Ito', assignedToEmail: 'ken.ito@example.com' }), false)
  // The member's deck: the Title, his section (its divider counting his Features only) and the Features not reviewed.
  const mine = rows.filter((row) => inScope(member, row.item, row.epic.id))
  const slides = meetingSlides(meetingOf({}, { only: scopedKinds }, mine))
  assert.deepEqual([...new Set(slides.map((slide) => slide.kind))].filter((kind) => kind !== 'discuss' && kind !== 'reviewed'), ['title', 'team', 'not-reviewed'])
  assert.deepEqual(sections(slides).filter((section) => section.startsWith('person:')), ['person:ken ito'])
  assert.ok(!slides.some((slide) => /Calibrate rig|Fixture library/.test(slide.title + slide.body)), 'nobody else’s Feature')
  // The conductor's arrangement applies to Review too (a hidden Feature slide stays hidden).
  const arranged = meetingSlides(meetingOf({}, { only: scopedKinds, arrangement: { ...emptyArrangement(), hidden: ['person:ken ito/feature:204'] } }, mine))
  assert.ok(!arranged.some((slide) => unitOf(slide).item === 'feature:204'))
})

test('PIR-185, PIR-188: the HTML file and the .pptx follow this PI’s arrangement and hidden slides (TC-PIR-186)', async () => {
  const plain = meetingOf(), model = deckModel(deckSlides(plain), unitOf, (slide) => slide.title)
  let value = { ...emptyArrangement(), hidden: ['kind:summary', `${personKey('Ana Silva')}/feature:203`] }
  for (let step = 0; step < 30; step += 1) value = moveSection(model, value, 'kind:struggles', -1)
  for (let step = 0; step < 30; step += 1) value = moveSection(model, value, personKey('Ken Ito'), -1)
  value = moveSection(model, value, personKey('Ken Ito'), 1)
  const meeting = { ...plain, arrangement: value }
  const html = await buildMeetingHtml(meeting)
  const labels = [...html.matchAll(/aria-label="\d+ of \d+: ([^"]*)"/g)].map((found) => found[1])
  assert.equal(labels[1], 'Struggles')
  assert.equal(labels[2], 'Ken Ito')
  assert.match(labels[3], /^#202 /)
  assert.match(labels[4], /^#204 /)
  assert.ok(!labels.includes('Summary'), 'the hidden Summary is not in the file')
  assert.ok(!labels.some((label) => /^#203 /.test(label)), 'the hidden Feature slide is not in the file')
  const plan = deckPlan(meeting), named = plan.map((entry) => entry.from === 'native' ? entry.slide.title : entry.from === 'title' ? 'Title' : entry.from === 'group' ? `Divider ${entry.values.AssignedTo}` : `Feature ${entry.values.FeatureId}`)
  assert.deepEqual(named.slice(0, 5), ['Title', 'Struggles', 'Divider Ken Ito', 'Feature 202', 'Feature 204'])
  assert.ok(!named.includes('Summary') && !named.includes('Feature 203'))
  // The same identities in both: every .pptx entry that is not native has its unit in the HTML deck.
  const ids = new Set(meetingSlides(meeting).map((slide) => { const unit = unitOf(slide); return `${unit.section}/${unit.item}` }))
  for (const entry of plan.filter((entry) => entry.from === 'feature')) assert.ok([...ids].some((id) => id.endsWith(`/feature:${entry.values.FeatureId}`)))
  // PIR-171, PIR-185: in the team template's look the template pages (person dividers, Feature slides) follow it too;
  // the template's closing slide stays last.
  const drawn = await meetingLook(meeting, syntheticDeckTemplate({ look: true }))
  assert.ok(drawn.look, drawn.notes.join(' '))
  const pages = [...(await buildMeetingHtml(meeting, drawn.look)).matchAll(/aria-label="\d+ of \d+: ([^"]*)"/g)].map((found) => found[1])
  assert.deepEqual(pages.slice(1, 5).map((label) => label.replace(/^(#\d+) .*/, '$1')), ['Struggles', 'Ken Ito', '#202', '#204'])
  assert.ok(!pages.includes('Summary') && !pages.some((label) => label.startsWith('#203 ')))
  assert.equal(drawn.look.pages.at(-1).template, 'closing')
  // Without an arrangement the deck is today's.
  assert.deepEqual(arrangeEntries([1, 2], () => ({ kind: 'summary', section: 'kind:summary', item: 'x' }), null, []), [1, 2])
})
