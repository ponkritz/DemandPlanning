import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildMeetingHtml, deckSlides, meetingFeatures, meetingSaveBlock, meetingSlides, meetingTitle, setupHiddenKinds } from '../src/piMeeting.ts'
import { arrangedPlan, deckPlan } from '../src/piMeetingPptx.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { arrangeEntries, arrangeRows, arrangementSaveBlock, canConductMeeting, gitCopyChoice, gitCopyLabel, gitCopyNotTicked, deckFor, deckModel, emptyArrangement, hasFullScope, inScope, mergeArrangementText, mergeOrder, moveItem, moveSection, personKey, readArrangement, maxArrangementId, readSavedArrangement, saveArrangement, saveDeckArrangementTo, scopedKinds, serializeArrangement, showItem, showSection, titleSection, unitOf } from '../src/piMeetingArrange.ts'
import { arrangementPath, isArrangementPath, isMeetingPath, meetingPath, piSlug } from '../src/piMeetingFile.ts'
import { saveStamp, writeQueuedText } from '../src/gitSaveQueue.ts'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { defaultPolicy, parseAccess, rightsFor, serializeAccess } from '../src/access.ts'
// PIR-203: Sections per person are hidden by default; these tests are about the dividers and the Feature slides, so they
// use a setup that shows them (as a saved setup does).
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: [] })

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
const discussions = { 'o/p/201': done(review('Discuss during Meeting')), 'o/p/202': done(review('')), 'o/p/203': done(review('')), 'o/p/204': done(review('Discuss during Meeting')) }
const setup = builtInFormSetup(), start = '2026-09-01'
const meetingOf = (settings = {}, extra = {}, list = rows) => ({ pi: 'PI 26.4', builtAt: '30 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: meetingFeatures(list, (key) => discussions[key], setup, start, 'PI 26.4'), settings: { ...shownSettings(), ...settings }, ...extra })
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
  assert.deepEqual(readArrangement(JSON.stringify({ schema: 1, kind: 'pi-meeting-arrangement', pi: 'PI 26.4', sections: 'x', hidden: [1, 'kind:hours', 'kind:hours', 'y'.repeat(401)], items: { a: 'b' } }), 'PI 26.4').arrangement, { sections: [], items: {}, hidden: ['kind:hours'], shown: [] })
  assert.deepEqual(readArrangement(null, 'PI 26.4').arrangement, emptyArrangement())
  assert.equal(arrangementPath('PI 26.4'), 'pi-review/meetings/PI-26.4/arrangement.json')
  assert.equal(isArrangementPath(arrangementPath('PI 26.4')), true)
  for (const path of ['pi-review/meetings/PI-26.4/../access.json', 'pi-review/meetings/PI-26.4/arrangement.js', 'access.json']) assert.equal(isArrangementPath(path), false, path)
  // The queued write (changed 30 Nov 2026, D1): called only when Git changed since the deck was opened — theirs is kept as
  // a whole, whatever the click times.
  assert.equal(mergeArrangementText(null, 'mine', 'theirs'), 'theirs')
  assert.equal(mergeArrangementText('old', 'mine', 'theirs'), 'theirs')
})

// PIR-183 (PM-37; TC-PIR-245): the tolerant reader's limits, each at its edge — at most 1,000 entries a list and 1,000
// sections in items, ids and item keys of at most 400 characters, savedBy cut at 120, and a "__proto__" key read as data.
test('PIR-183 (PM-37): the arrangement reader’s limits — 1,000 entries a list, 1,000 sections of items, ids up to 400 characters, savedBy 120, "__proto__" only data (TC-PIR-245)', () => {
  const file = (fields) => JSON.stringify({ schema: 1, kind: 'pi-meeting-arrangement', pi: 'PI 26.4', ...fields })
  const many = (count, prefix) => Array.from({ length: count }, (_, at) => `${prefix}${at}`)
  // 1,001 distinct entries: the first 1,000 kept, in order; a repeated entry counts once before the cut.
  for (const list of ['sections', 'hidden', 'shown']) {
    const read = readArrangement(file({ [list]: ['kind:summary', 'kind:summary', ...many(1000, 'kind:k')] }), 'PI 26.4').arrangement[list]
    assert.equal(read.length, 1000, list)
    assert.deepEqual([read[0], read[1], read.at(-1)], ['kind:summary', 'kind:k0', 'kind:k998'], list)
  }
  const items = readArrangement(file({ items: { 'person:ken ito': many(1001, 'feature:') } }), 'PI 26.4').arrangement.items['person:ken ito']
  assert.equal(items.length, 1000)
  assert.equal(items.at(-1), 'feature:999')
  // 1,001 sections in items: the first 1,000.
  const sections = readArrangement(file({ items: Object.fromEntries(many(1001, 'person:p').map((key) => [key, ['divider']])) }), 'PI 26.4').arrangement.items
  assert.equal(Object.keys(sections).length, 1000)
  assert.ok(!('person:p1000' in sections))
  // Ids of 400 characters are kept, of 401 left out — in the lists and as a key of items (KB-231).
  const at200 = `kind:${'x'.repeat(395)}`, at201 = `${at200}y`
  assert.deepEqual(readArrangement(file({ hidden: [at200, at201], items: { [at200]: ['divider'], [at201]: ['divider'], 'person:ana silva': [at201] } }), 'PI 26.4').arrangement, { sections: [], items: { [at200]: ['divider'] }, hidden: [at200], shown: [] })
  // savedBy: 120 characters at most; anything but a text is nobody.
  assert.equal(readArrangement(file({ savedBy: 'R'.repeat(121) }), 'PI 26.4').savedBy, 'R'.repeat(120))
  assert.equal(readArrangement(file({ savedBy: 'R'.repeat(120) }), 'PI 26.4').savedBy.length, 120)
  assert.equal(readArrangement(file({ savedBy: { name: 'x' } }), 'PI 26.4').savedBy, '')
  // "__proto__" and "constructor" as section keys are plain data: nothing reaches a prototype.
  const hostile = readArrangement('{"schema":1,"kind":"pi-meeting-arrangement","pi":"PI 26.4","items":{"__proto__":["polluted"],"constructor":["feature:1"]},"hidden":["__proto__"]}', 'PI 26.4').arrangement
  assert.equal(Object.getPrototypeOf(hostile.items), Object.prototype)
  assert.equal(({}).polluted, undefined)
  assert.deepEqual(Object.keys(hostile.items), ['__proto__', 'constructor'])
  assert.deepEqual(hostile.items.constructor, ['feature:1'])
  assert.deepEqual(hostile.hidden, ['__proto__'])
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
  assert.deepEqual(saved, { arrangement: value, keptNewer: false, savedBy: 'Rita Gomez', text: writes[0].text })
  // Someone else saved a newer one meanwhile: theirs is kept and returned.
  const theirs = serializeArrangement('PI 26.4', { ...emptyArrangement(), hidden: ['kind:summary'] }, 'Ken Ito')
  const kept = await saveArrangement({ writeMeetingArrangement: async () => ({ text: theirs }) }, ok, 'PI 26.4', value, 'Rita Gomez')
  assert.deepEqual(kept, { arrangement: { ...emptyArrangement(), hidden: ['kind:summary'] }, keptNewer: true, savedBy: 'Ken Ito', text: theirs })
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
  // PIR-203, PIR-204: and his Learnings and Struggles per person and the Risks slide.
  const mine = rows.filter((row) => inScope(member, row.item, row.epic.id))
  const slides = meetingSlides(meetingOf({}, { only: scopedKinds }, mine))
  assert.deepEqual([...new Set(slides.map((slide) => slide.kind))].filter((kind) => kind !== 'discuss' && kind !== 'reviewed'), ['title', 'team', 'person-themes', 'not-reviewed', 'risks'])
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
  // The same identities in both (PM-80: exactly — the person's section and the Feature, not a match on the end of the id):
  // every .pptx Feature slide has its unit in the HTML deck.
  const ids = new Set(meetingSlides(meeting).map((slide) => { const unit = unitOf(slide); return `${unit.section}/${unit.item}` }))
  const features = arrangedPlan(meeting).filter((entry) => entry.slide.from === 'feature').map((entry) => `${entry.unit.section}/${entry.unit.item}`)
  assert.deepEqual(features, ['person:ken ito/feature:202', 'person:ken ito/feature:204', 'person:rita gomez/feature:201'])
  for (const id of features) assert.ok(ids.has(id), id)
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

// PIR-185, PIR-186 (PM-29; TC-PIR-242): the HTML deck and the .pptx are one plan — for every arrangement the .pptx has the
// same slides as the HTML deck, in the same order, with the same hidden ones left out and the same identities (the Title's
// own item aside: it is fixed, never moved or hidden), and the file's slide numbers n of N count the same slides.
test('PIR-185, PIR-186 (PM-29): the .pptx plan and the HTML deck agree slide by slide for every arrangement — order, hidden slides, identities, titles and numbering (TC-PIR-242)', async () => {
  const label = (entry, meeting) => entry.slide.from === 'native' ? entry.slide.slide.title : entry.slide.from === 'title' ? meetingTitle(meeting.pi) : entry.slide.from === 'group' ? entry.slide.values.AssignedTo : `#${entry.slide.values.FeatureId} ${entry.slide.values.FeatureTitle}`
  const id = (unit) => unit.section === titleSection ? titleSection : `${unit.section}/${unit.item}`
  const plain = meetingOf(), model = deckModel(deckSlides(plain), unitOf, (slide) => slide.title)
  let moved = emptyArrangement()
  for (let step = 0; step < 30; step += 1) moved = moveSection(model, moved, 'kind:struggles', -1)
  moved = moveSection(model, moved, personKey('Rita Gomez'), -1)
  moved = moveItem(model, moved, personKey('Ken Ito'), 'feature:204', -1)
  const cases = {
    'the setup order': [{}, undefined],
    'moved and hidden': [{}, { ...moved, hidden: ['kind:summary', `${personKey('Ana Silva')}/feature:203`, `${personKey('Ken Ito')}/divider`] }],
    'a whole person hidden, a kind hidden in the setup shown again': [{ hiddenSlides: ['learnings', 'summary'] }, { ...emptyArrangement(), hidden: [personKey('Ken Ito')], shown: ['kind:learnings'] }],
    'groups': [{ teams: [{ name: 'Tools team', short: 'TT', epics: [100] }] }, moved],
    'everything but the Title hidden': [{}, { ...emptyArrangement(), hidden: model.map((section) => section.section) }],
  }
  for (const [name, [settings, arrangement]] of Object.entries(cases)) {
    const meeting = { ...meetingOf(settings), ...(arrangement ? { arrangement } : {}) }
    const html = meetingSlides(meeting), plan = arrangedPlan(meeting)
    assert.ok(html.length > 0, name)
    assert.deepEqual(plan.map((entry) => id(entry.unit)), html.map((slide) => id(unitOf(slide))), `${name}: the same slides in the same order`)
    assert.deepEqual(plan.map((entry) => label(entry, meeting)), html.map((slide) => slide.title), `${name}: the same titles`)
    // The file's own numbering: "n of N: title" on every slide, N the .pptx's slide count.
    const numbered = [...(await buildMeetingHtml(meeting)).matchAll(/aria-label="(\d+) of (\d+): ([^"]*)"/g)].map((found) => ({ n: Number(found[1]), total: Number(found[2]) }))
    assert.deepEqual(numbered.map((entry) => entry.n), plan.map((_, at) => at + 1), `${name}: numbered 1 … N`)
    assert.ok(numbered.every((entry) => entry.total === plan.length), `${name}: N is the .pptx's slide count`)
  }
  assert.deepEqual(arrangedPlan({ ...meetingOf(), arrangement: cases['everything but the Title hidden'][1] }).map((entry) => entry.slide.from), ['title'], 'the Title stays')
})

// PIR-187, PIR-188 (changed 30 Nov 2026, product-owner decision D1 "Keep theirs, tell me"; PM-01, PM-02, PM-05): the
// arrangement written through the real queued Git write (writeQueuedText with mergeArrangementText, as Git storage
// does) against the fake GitHub of the E2E scenarios. Synthetic data only.
const repo = { owner: 'example', repo: 'storage', branch: 'main' }
const gitTarget = (gh) => ({ writeMeetingArrangement: (pi, text, message, base) => writeQueuedText({ ...repo, path: arrangementPath(pi) }, 't', { text, base: base ?? null, at: saveStamp(), message, merge: mergeArrangementText }, gh.fetch) })
const okState = { canConduct: true, viewingAs: '', rolesMissing: false, isSample: false, connected: true, readOnly: false }
const readFrom = (gh) => async (pi) => gh.read(arrangementPath(pi))
const arranged = (hidden) => ({ ...emptyArrangement(), hidden })

test('PIR-187, PIR-188: a deck built for one PI saves and downloads for that PI after the page switched to another PI; a build that ends after the switch is not opened (TC-PIR-192)', async () => {
  const gh = fakeGitHub({ files: {} })
  // Open PI Meeting on PI 26.4; while it builds the person chooses PI 27.1.
  const saved = await readSavedArrangement(readFrom(gh), 'PI 26.4')
  const deck = { pi: 'PI 26.4', base: saved.base, blocked: saved.blocked }
  assert.equal(deckFor(deck, 'PI 27.1'), null, 'not shown on PI 27.1’s page')
  assert.equal(deckFor(deck, 'PI 26.4'), deck)
  // Even a save made from that deck writes PI 26.4’s file, never PI 27.1’s.
  const result = await saveDeckArrangementTo(gitTarget(gh), okState, deck, arranged(['kind:summary']), 'Rita Gomez')
  assert.equal(result.outcome, 'saved', result.text)
  assert.match(result.text, /PI 26\.4/)
  assert.doesNotMatch(result.text, /PI 27\.1/)
  assert.equal(JSON.parse(gh.read(arrangementPath('PI 26.4'))).pi, 'PI 26.4')
  assert.equal(gh.read(arrangementPath('PI 27.1')), null, 'PI 27.1’s arrangement is untouched')
  // The HTML copy of a Download goes to the deck's PI folder.
  assert.match(meetingPath(deck.pi, new Date(2026, 10, 30, 10, 0)), /^pi-review\/meetings\/PI-26\.4\//)
})

test('PIR-187: a save from a deck opened before someone else saved keeps theirs, says who and changes nothing in Git; a save from the current arrangement is written (TC-PIR-193)', async () => {
  const gh = fakeGitHub({ files: { [arrangementPath('PI 26.4')]: serializeArrangement('PI 26.4', arranged(['kind:hours']), 'Rita Gomez') } })
  // Rita opens the meeting (base: her earlier arrangement); Ken opens it too, and saves first.
  const rita = await readSavedArrangement(readFrom(gh), 'PI 26.4'), ken = await readSavedArrangement(readFrom(gh), 'PI 26.4')
  assert.equal(rita.blocked, '')
  const kens = await saveDeckArrangementTo(gitTarget(gh), okState, { pi: 'PI 26.4', base: ken.base, blocked: ken.blocked }, arranged(['kind:learnings']), 'Ken Ito')
  assert.equal(kens.outcome, 'saved', kens.text)
  const theirs = gh.read(arrangementPath('PI 26.4'))
  // Rita saves later (her click is later): Ken's newer arrangement is kept, and the result says so.
  const stale = await saveDeckArrangementTo(gitTarget(gh), okState, { pi: 'PI 26.4', base: rita.base, blocked: rita.blocked }, arranged(['kind:summary']), 'Rita Gomez')
  assert.equal(stale.outcome, 'kept')
  assert.match(stale.text, /^Not saved: Ken Ito saved a newer slide arrangement of PI 26\.4 after you opened the meeting, and theirs is kept in Git\./)
  assert.match(stale.text, /Reload their arrangement/)
  assert.deepEqual(stale.arrangement, arranged(['kind:learnings']))
  assert.equal(gh.read(arrangementPath('PI 26.4')), theirs, 'Ken’s arrangement is still in Git')
  // After Reload their arrangement (the deck's base is what is in Git now) her save is written.
  const again = await saveDeckArrangementTo(gitTarget(gh), okState, { pi: 'PI 26.4', base: stale.base, blocked: '' }, arranged(['kind:learnings', 'kind:summary']), 'Rita Gomez')
  assert.equal(again.outcome, 'saved', again.text)
  assert.deepEqual(readArrangement(gh.read(arrangementPath('PI 26.4')), 'PI 26.4').arrangement.hidden, ['kind:learnings', 'kind:summary'])
  // Normal saves: none in Git when the deck opened → written; a second save from the same deck (base: the first) → written.
  const fresh = fakeGitHub({ files: {} })
  const opened = await readSavedArrangement(readFrom(fresh), 'PI 26.4')
  assert.equal(opened.base, null)
  const first = await saveDeckArrangementTo(gitTarget(fresh), okState, { pi: 'PI 26.4', base: opened.base, blocked: '' }, arranged(['kind:hours']), 'Rita Gomez')
  assert.equal(first.outcome, 'saved')
  const second = await saveDeckArrangementTo(gitTarget(fresh), okState, { pi: 'PI 26.4', base: first.base, blocked: '' }, arranged(['kind:hours', 'kind:summary']), 'Rita Gomez')
  assert.equal(second.outcome, 'saved', second.text)
  assert.deepEqual(readArrangement(fresh.read(arrangementPath('PI 26.4')), 'PI 26.4').arrangement.hidden, ['kind:hours', 'kind:summary'])
  // Someone saved one while the deck had none: theirs is kept too.
  const late = await saveDeckArrangementTo(gitTarget(fresh), okState, { pi: 'PI 26.4', base: null, blocked: '' }, arranged(['kind:team']), 'Ken Ito')
  assert.equal(late.outcome, 'kept')
})

test('PIR-183, PIR-187: no Save after the arrangement could not be read or used — the stored file is not replaced; without Git storage the deck says no arrangement is read (TC-PIR-194)', async () => {
  const stored = serializeArrangement('PI 26.4', arranged(['kind:hours']), 'Ken Ito')
  const gh = fakeGitHub({ files: { [arrangementPath('PI 26.4')]: stored } })
  // The read fails (offline, 403, 5xx): the setup order with a note, and Save refused before anything reaches Git.
  const failed = await readSavedArrangement(async () => { throw new Error('HTTP 503') }, 'PI 26.4')
  assert.deepEqual(failed.arrangement, emptyArrangement())
  assert.match(failed.note, /could not be read from Git \(HTTP 503\): the setup order is used\./)
  assert.match(failed.blocked, /could not be read, so saving would replace it unseen\. Close the meeting and open it again\./)
  const refused = await saveDeckArrangementTo(gitTarget(gh), okState, { pi: 'PI 26.4', base: failed.base, blocked: failed.blocked }, arranged(['kind:summary']), 'Rita Gomez')
  assert.equal(refused.outcome, 'failed')
  assert.match(refused.text, /was not saved: The saved slide arrangement of PI 26\.4 could not be read/)
  assert.equal(gh.read(arrangementPath('PI 26.4')), stored, 'the stored arrangement is unchanged')
  // A newer schema, broken JSON or a file for another PI: shown as the setup order, not replaced.
  for (const text of ['{"schema":2,"kind":"pi-meeting-arrangement","pi":"PI 26.4"}', '{', serializeArrangement('PI 26/4', arranged([]), 'Ken Ito')]) {
    const read = await readSavedArrangement(async () => text, 'PI 26.4')
    assert.ok(read.blocked, text)
    assert.match(read.blocked, /saving would replace that file, so it is off/)
    await assert.rejects(saveArrangement(gitTarget(gh), okState, 'PI 26.4', arranged(['kind:summary']), 'Rita Gomez', { base: read.base, blocked: read.blocked }))
  }
  assert.equal(gh.read(arrangementPath('PI 26.4')), stored)
  // No Git storage or sample data: no read, the reason on the deck (PM-46); Save is blocked by its own reason.
  const none = await readSavedArrangement(null, 'PI 26.4', 'Git storage is not connected (My settings → Servers and PATs): the setup order is used; a saved slide arrangement is not read.')
  assert.deepEqual(none, { arrangement: emptyArrangement(), savedBy: '', note: 'Git storage is not connected (My settings → Servers and PATs): the setup order is used; a saved slide arrangement is not read.', base: null, blocked: '' })
})

test('PIR-183: a PI name cut at 40 characters never ends in "-" or "." — its arrangement and meetings are saved (TC-PIR-195)', () => {
  const long = `PI ${'A'.repeat(39)} B`
  assert.equal(piSlug(long), 'A'.repeat(39))
  assert.equal(isArrangementPath(arrangementPath(long)), true)
  assert.equal(isMeetingPath(meetingPath(long, new Date(2026, 10, 30, 10, 0))), true)
  assert.equal(piSlug(`PI ${'1.'.repeat(30)}`).endsWith('.'), false)
  for (const pi of ['PI 26.4', 'PI 2026 Q1', 'PI/26..4', 'PI %', '  PI 27.1  ']) assert.equal(isArrangementPath(arrangementPath(pi)), true, pi)
  assert.equal(piSlug('PI 26.4'), '26.4', 'short names keep their folder')
})

test('PIR-180: an access.json older than permissions 10 gives conduct to every role holding pireview.post or pireview.setup there — not to others, and not in a file of permissions 10 (TC-PIR-209)', () => {
  // PM-50: the earlier test passed through the starting matrix only, so removing the migration failed nothing.
  const fileOf = (version, holds) => {
    const file = JSON.parse(serializeAccess(defaultPolicy('lead@example.com'))); file.permissions = version
    for (const [role, rights] of Object.entries(file.roles)) rights.actions = [...rights.actions.filter((key) => !['pireview.conduct', 'pireview.post', 'pireview.setup'].includes(key)), ...(holds[role] ?? [])]
    return parseAccess(JSON.stringify(file))
  }
  const conducts = (policy, role) => policy.roles[role].actions.includes('pireview.conduct')
  const v9 = fileOf(9, { 'Product Owner': ['pireview.post'], 'Team Member': ['pireview.setup'] })
  assert.equal(conducts(v9, 'Product Owner'), true, 'v9: the Product Owner with pireview.post gains conduct')
  assert.equal(conducts(v9, 'Team Member'), true, 'v9: the Team Member with pireview.setup gains conduct')
  const none = fileOf(9, {})
  assert.equal(conducts(none, 'Product Owner'), false, 'v9: without either right, no conduct')
  assert.equal(conducts(none, 'Team Member'), false)
  const v10 = fileOf(10, { 'Product Owner': ['pireview.post'], 'Team Member': ['pireview.setup'] })
  assert.equal(conducts(v10, 'Product Owner'), false, 'v10: conduct as saved (Not set stays)')
  assert.equal(conducts(v10, 'Team Member'), false)
})

test('CON-151 (D5): Download HTML in Conduct asks before the Git copy — "Also save a copy to Git", ticked by default, off and disabled with the reason where the copy cannot be saved (TC-CON-111)', () => {
  assert.equal(gitCopyLabel, 'Also save a copy to Git')
  assert.deepEqual(gitCopyChoice('', true), { available: true, checked: true, reason: '' }, 'ticked by default for Conduct')
  assert.deepEqual(gitCopyChoice('', false), { available: true, checked: false, reason: '' }, 'unticked: no copy')
  const why = meetingSaveBlock({ viewingAs: '', rolesMissing: false, isSample: false, connected: false, readOnly: false })
  assert.deepEqual(gitCopyChoice(why, true), { available: false, checked: false, reason: why }, 'not possible: off, with the reason')
  assert.match(gitCopyNotTicked, /No copy saved to Git/)
  // The deck passes the tick box to the download; the hook writes the copy only when it is ticked.
  const deck = readFileSync(new URL('../src/components/PiMeetingDeck.tsx', import.meta.url), 'utf8'), hook = readFileSync(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.match(deck, /useState\(true\)/)
  assert.match(deck, /deckDownload\('html', draft, copy\.checked, shownActions\)/)
  assert.match(deck, /deckDownload\('pptx', draft, false, shownActions\)/)
  assert.match(hook, /if \(!copy\) return finish\(/)
})

test('PIR-181 (changed 30 Nov 2026, PM-60): the meeting hook has no fail-open scope — every caller names whose slides Review shows (TC-PIR-213)', () => {
  const hook = readFileSync(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(hook, /scope = \{ full: true \}/)
  assert.match(hook, /context\?: MeetingContext; scope: MeetingScope;/)
  for (const page of ['MyPiReviewPage', 'PiReviewPage']) assert.match(readFileSync(new URL(`../src/pages/${page}.tsx`, import.meta.url), 'utf8'), /usePiMeeting\(\{.*\bscope\b/, page)
})

test('PIR-59, PIR-158, PIR-166 (PM-10, PM-24): the Meeting presentation help says what the deck does — dark title kept in print, sections per person (TC-PIR-214)', () => {
  const panel = readFileSync(new URL('../src/components/PiMeetingSettingsPanel.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(panel, /Printed light either way/)
  assert.match(panel, /Kept dark in print and PDF\./)
  assert.doesNotMatch(panel, /group sections move as one block|then each has a section/)
  assert.match(panel, /the sections per person \(a divider and the Feature slides of each Assigned To\) move as one block/)
  assert.match(panel, /The sections are per person, not per group/)
})

test('PIR-183 (KB-231): a hidden person with a long display name stays hidden after a reload — what is written is what is read (TC-PIR-259)', () => {
  const long = personKey(`Ana ${'Silva'.repeat(50)}`)
  assert.ok(long.length > 200 && long.length < maxArrangementId, 'a name of about 250 characters')
  const value = { sections: [long], items: { [long]: ['divider', 'feature:201'] }, hidden: [long, `${long}/feature:201`], shown: [] }
  assert.deepEqual(readArrangement(serializeArrangement('PI 26.4', value, 'Rita Gomez'), 'PI 26.4').arrangement, value, 'saved and read back unchanged')
  // An id the reader would drop is not written either: Save and the next read agree.
  const tooLong = `kind:${'x'.repeat(maxArrangementId)}`
  const written = JSON.parse(serializeArrangement('PI 26.4', { sections: [tooLong], items: { [tooLong]: ['divider'] }, hidden: [tooLong], shown: [] }, 'Rita Gomez'))
  assert.deepEqual([written.sections, written.items, written.hidden], [undefined, undefined, undefined])
})
