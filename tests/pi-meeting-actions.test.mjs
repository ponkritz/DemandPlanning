import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actionKeyOf, actionKeys, actionPlace, actionSection, actionSlides, actionTopics, actionsNotRead, actionsKind, questionsKind, listKinds, emptyNotes, hiddenTopics, isActionSection, isNotesPath, itemLink, kindList, maxActionText, maxEntries, maxFocus, maxFocusText, maxItemText, maxItems, mergeNotes, draftNotes, newItemId, noActionYet, notReadLine, notesPath, notesProblem, notesSaveBlock, parseNotes, qualityNote, sameNotes, saveNotes, serializeNotes, slideKeys, slideTitles, withActions } from '../src/piMeetingActions.ts'
import { buildMeetingHtml, deckSlides, meetingFeatures, meetingSlides, setupHiddenKinds } from '../src/piMeeting.ts'
import { arrangedPlan, buildMeetingPptx, deckPlan } from '../src/piMeetingPptx.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { arrangeRows, deckModel, emptyArrangement, mergeOrder, moveSection, readArrangement, serializeArrangement, showSection, unitOf } from '../src/piMeetingArrange.ts'
import { defaultHiddenSlides, defaultSlideOrder, slideKindLabel, hiddenKindsOf } from '../src/piMeetingSlides.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { unzip } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'
import { areas, defaultPolicy, parseAccess, serializeAccess } from '../src/access.ts'
import { pageFor, pages, retiredPages } from '../src/pages/registry.ts'
import { loadUsage, usageKey } from '../src/usageCounts.ts'
import { parseViews } from '../src/personalViews.ts'
import { improvementRecords } from '../src/improvements.ts'
import { maxMeetingBytes } from '../src/piMeetingFile.ts'
import { maxRecordName, maxRecordTitle } from '../src/records.ts'
import { offersCreateFeature } from '../src/recordFeature.ts'

// PIR-255…PIR-262 (TC-PIR-359…TC-PIR-366): the team's actions in the PI Review Meeting — the question → action slides of
// the whole deck (none in a scoped deck), added through the meeting's one extension point (Meeting.extra, none by default:
// the meeting is byte for byte the same), their places and texts, their sections in the meeting's arrangement, the file of
// the PI (pi-review-testing/PI-<pi>.json: strict read, stable write, merge, refusals, the not-read line), the downloads,
// the improvements and AI initiatives on the slide, and the retired PI Review Testing page read tolerantly. Moved from the
// tests of PI Review Testing (TC-PRT-03…TC-PRT-15, retired). Synthetic data only.

const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/prt/${id}`, id, workItemType, title, state: 'Active', assignedTo: 'Rita Gomez', iterationPath: 'p\\PI 26.4', ...extra })
const tools = wi(100, 'Epic', 'Tools')
const rows = [wi(201, 'Feature', 'Calibrate rig', { parentId: 100 }), wi(202, 'Feature', 'Audit plan', { parentId: 100, assignedTo: 'Ken Ito' })].map((item) => ({ item, epic: tools }))
const review = { state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', text: 'Feature Review for PI 26.4\nLearnings of PI 26.4:\n- book the rig early\nStruggles of PI 26.4:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1:\nNo\nReview meeting:\nDiscuss during Meeting' }], capped: false, readAt: '2026-11-26T10:00:00Z' }
const start = '2026-09-01'
const meetingOf = (settings = {}, extra = {}) => ({ pi: 'PI 26.4', builtAt: '30 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: meetingFeatures(rows, () => review, builtInFormSetup(), start, 'PI 26.4'), settings: { ...defaultMeetingSettings(), hiddenSlides: [], ...settings }, ...extra })
const typed = () => ({ ...emptyNotes('PI 26.4'), actions: { service: 'Ask for two more testers', objectives: '<b>Finish</b> the audit pack', risks: 'Decide on the vendor by 15 Jan' }, focus: ['Shorter rig bookings'], items: [{ id: 't-aaaaaaaaaaaa', action: 'Book the rig for PI 27.1', owner: 'Rita Gomez', due: '2027-01-15', feature: 4711 }] })
const lists = { labels: slideKindLabel, improvements: { label: 'Improvements', one: 'Improvement', rows: [{ title: 'Faster rig booking', status: 'Open', feature: 900 }], total: 1 }, initiatives: { label: 'AI Initiatives', one: 'AI Initiative', note: 'Synthetic sample data is loaded: the AI initiatives are not read from Git.', rows: [], total: 0 } }
const withExtra = (meeting, notes = typed()) => withActions(meeting, { full: true }, notes, lists)
const titles = (slides) => slides.map((slide) => slide.title)
const now = new Date('2026-11-30T09:00:00Z')

test('TC-PIR-359: PIR-255 — the question → action slides: six questions with an Action, Focus areas and the Action list, each after its topic; a topic not shown sends its question to the end; none in a scoped deck', () => {
  assert.deepEqual([...slideKeys], ['service', 'objectives', 'quality', 'learnings', 'risks', 'improvements', 'focus', 'actions'])
  assert.deepEqual([...actionKeys], ['service', 'objectives', 'quality', 'learnings', 'risks', 'improvements'])
  assert.equal(slideTitles.service.question, 'Did we serve the teams, within our capacity?')
  assert.equal(slideTitles.objectives.question, 'Did we do what we committed to?')
  assert.equal(slideTitles.quality.question, 'Is quality getting better or worse?')
  assert.equal(slideTitles.learnings.question, 'What do we keep, what do we change?')
  assert.deepEqual(actionPlace, { service: 'utilization', objectives: 'repeat', quality: 'long-running', learnings: 'struggles', risks: 'risks', improvements: 'ai-initiatives', focus: 'questions', actions: 'actions' })
  // PIR-255: the meeting's own slides are named, not drawn again.
  assert.deepEqual(actionTopics.service, ['releases', 'hours', 'utilization'])
  assert.deepEqual(actionTopics.quality, [])
  const extra = actionSlides(typed(), lists)
  // PIR-287, PIR-288: the questions and Focus areas are of the kind questions, the Action list of the kind actions, each in
  // its own section as before; the two lists are slides of their own kinds, in their kind's section.
  const asked = extra.filter((entry) => isActionSection(unitOf(entry.slide).section))
  assert.deepEqual([...new Set(asked.map((entry) => unitOf(entry.slide).section))], slideKeys.map(actionSection))
  assert.ok(asked.every((entry) => entry.slide.kind === (entry.slide.section === 'actions:actions' ? actionsKind : questionsKind)))
  assert.deepEqual(extra.filter((entry) => !isActionSection(unitOf(entry.slide).section)).map((entry) => [entry.slide.kind, entry.after, unitOf(entry.slide).section, entry.slide.eyebrow, entry.slide.title]), [['improvements', 'improvements', 'kind:improvements', 'IMPROVEMENTS', 'Improvements'], ['ai-initiatives', 'ai-initiatives', 'kind:ai-initiatives', 'AI INITIATIVES', 'AI initiatives']])
  assert.deepEqual(listKinds, { improvements: 'improvements', initiatives: 'ai-initiatives' })
  assert.equal(actionKeyOf('actions:focus'), 'focus'); assert.equal(actionKeyOf('kind:summary'), undefined)
  const bodyOf = (key) => extra.filter((entry) => entry.slide.section === actionSection(key)).map((entry) => entry.slide.body).join('\n')
  assert.match(bodyOf('service'), /On the meeting’s slides: Releases in the PI, Hours per Epic, Utilization\./)
  assert.match(bodyOf('service'), /<h3>Action<\/h3><p[^>]*>Ask for two more testers<\/p>/)
  assert.match(bodyOf('objectives'), /&lt;b&gt;Finish&lt;\/b&gt; the audit pack/, 'typed text is escaped, never markup')
  assert.match(bodyOf('quality'), new RegExp(qualityNote.slice(0, 30)))
  assert.match(bodyOf('learnings'), new RegExp(noActionYet))
  // PIR-287: the question names the two slides and no longer draws the lists; each list is on the slide of its kind.
  assert.match(bodyOf('improvements'), /On the meeting’s slides: Improvements, AI initiatives\./)
  assert.doesNotMatch(bodyOf('improvements'), /Faster rig booking|Synthetic sample data/)
  const listBody = (kind) => extra.filter((entry) => entry.slide.kind === kind).map((entry) => entry.slide.body).join('\n')
  assert.match(listBody('improvements'), /Faster rig booking[\s\S]*#900/)
  assert.match(listBody('ai-initiatives'), /Synthetic sample data is loaded: the AI initiatives/)
  // A kind of record switched off (REC-06) has no slide, and the question does not name it.
  const noInitiatives = actionSlides(typed(), { labels: slideKindLabel, improvements: lists.improvements })
  assert.ok(!noInitiatives.some((entry) => entry.slide.kind === 'ai-initiatives'))
  assert.match(noInitiatives.find((entry) => entry.slide.section === 'actions:improvements').slide.body, /On the meeting’s slides: Improvements\./)
  assert.match(bodyOf('focus'), /Shorter rig bookings/)
  assert.match(bodyOf('actions'), /Book the rig for PI 27\.1[\s\S]*Rita Gomez[\s\S]*#4711/)
  // PIR-262: at most six of each kind, the rest named.
  const many = actionSlides(emptyNotes('PI 26.4'), { labels: slideKindLabel, improvements: { label: 'Improvements', one: 'Improvement', rows: Array.from({ length: 9 }, (_, at) => ({ title: `I${at}`, status: 'Open' })), total: 9 } })
  const improvementText = many.filter((entry) => entry.slide.kind === 'improvements').map((entry) => entry.slide.body).join('')
  assert.ok(improvementText.includes('I5') && !improvementText.includes('I6'))
  assert.match(improvementText, new RegExp(`The first ${maxEntries} of 9 open improvements`))
  // A topic hidden by the setup (and not shown again) or by the arrangement: its question goes to the end, before Focus areas.
  assert.deepEqual(hiddenTopics(['utilization', 'team'], emptyArrangement()), ['utilization'])
  assert.deepEqual(hiddenTopics(['utilization'], { ...emptyArrangement(), shown: ['kind:utilization'], hidden: ['kind:risks'] }), ['risks'])
  const moved = meetingSlides(withExtra(meetingOf({ hiddenSlides: ['utilization'] }))), movedTitles = titles(moved)
  assert.deepEqual(movedTitles.slice(-3), [slideTitles.service.question, slideTitles.focus.question, slideTitles.actions.question])
  const hiddenRisks = { ...emptyArrangement(), hidden: ['kind:risks'] }
  const arrangedTitles = titles(meetingSlides(withExtra(meetingOf({}, { arrangement: hiddenRisks }))))
  // PIR-288: the question of a topic not shown stands at the row Question slides and Focus areas, before Focus areas; the
  // Improvements question stays after its two slides.
  assert.deepEqual(arrangedTitles.slice(-6), ['Improvements', 'AI initiatives', slideTitles.improvements.question, slideTitles.risks.question, slideTitles.focus.question, slideTitles.actions.question])
  // PIR-255 (LIM-576): a scoped deck (My PI Review, Review of a person's own slides) has no action slides at all.
  const scoped = meetingOf({}, { only: ['title', 'team', 'person-themes', 'not-reviewed', 'risks'] })
  assert.equal(withActions(scoped, { full: false }, typed(), lists), scoped)
  assert.ok(!titles(meetingSlides(withActions(scoped, { full: false }, typed(), lists))).some((title) => slideKeys.some((key) => slideTitles[key].question === title)))
})

test('TC-PIR-364: PIR-260 — without action slides (a scoped deck: extra left out, undefined or none) the deck, the HTML file, the template look and the .pptx are byte for byte the same', async () => {
  const template = syntheticDeckTemplate({ look: true })
  for (const settings of [{}, { hiddenSlides: ['team', 'summary'] }]) {
    const plain = meetingOf(settings)
    for (const same of [{ ...plain, extra: undefined }, { ...plain, extra: [] }]) {
      assert.deepEqual(deckSlides(same), deckSlides(plain))
      assert.deepEqual(meetingSlides(same), meetingSlides(plain))
      assert.deepEqual(arrangedPlan(same), arrangedPlan(plain))
      assert.equal(await buildMeetingHtml(same), await buildMeetingHtml(plain))
      assert.equal(await buildMeetingHtml(same, (await meetingLook(same, template)).look), await buildMeetingHtml(plain, (await meetingLook(plain, template)).look))
      assert.deepEqual((await buildMeetingPptx(same, null, now)).bytes, (await buildMeetingPptx(plain, null, now)).bytes)
      assert.deepEqual((await buildMeetingPptx(same, template, now)).bytes, (await buildMeetingPptx(plain, template, now)).bytes)
    }
  }
})

test('TC-PIR-364: PIR-260 — the whole deck with the action slides: after their topic in the setup order, Focus areas and the Action list last, before the template’s closing slide; the texts escaped in the HTML, in the template look and in the .pptx', async () => {
  const plain = meetingOf(), meeting = withExtra(plain)
  const slides = meetingSlides(meeting), all = titles(slides)
  // Every slide of the meeting is there, in its order; the action slides in between.
  assert.deepEqual(slides.filter((slide) => !isActionSection(unitOf(slide).section) && slide.kind !== 'improvements' && slide.kind !== 'ai-initiatives').map((slide) => slide.title), titles(meetingSlides(plain)))
  const at = (title) => all.indexOf(title), lastOf = (kind) => slides.map((slide) => slide.kind).lastIndexOf(kind)
  assert.equal(at(slideTitles.service.question), lastOf('utilization') + 1)
  assert.equal(at(slideTitles.objectives.question), lastOf('repeat') + 1)
  assert.equal(at(slideTitles.learnings.question), lastOf('struggles') + 1)
  assert.equal(at(slideTitles.risks.question), lastOf('risks') + 1)
  // PIR-287: Improvements and AI initiatives each on a slide of its own after Risks, then the question about them.
  assert.deepEqual(all.slice(at(slideTitles.risks.question) + 1, at(slideTitles.improvements.question) + 1), ['Improvements', 'AI initiatives', slideTitles.improvements.question])
  assert.deepEqual(all.slice(-2), [slideTitles.focus.question, slideTitles.actions.question])
  // The setup's own order moves them with their topic; a kind hidden by the setup sends its question to the end.
  const moved = meetingSlides(withExtra(meetingOf({ slideOrder: ['title', 'risks', 'summary'], hiddenSlides: ['utilization'] })))
  assert.equal(titles(moved).indexOf(slideTitles.risks.question), moved.map((slide) => slide.kind).lastIndexOf('risks') + 1)
  assert.ok(titles(moved).includes(slideTitles.service.question))
  assert.ok(!moved.some((slide) => slide.kind === 'utilization'))
  // The HTML file: the typed texts, escaped.
  const html = await buildMeetingHtml(meeting)
  assert.ok(html.includes('Ask for two more testers') && html.includes('&lt;b&gt;Finish&lt;/b&gt;') && !html.includes('<b>Finish'))
  assert.equal((html.match(/<section class="slide /g) ?? []).length, slides.length)
  // The team template: its Title, dividers and Feature slides; the action slides in the deck's own look; the closing slide last.
  const template = syntheticDeckTemplate({ look: true })
  const look = (await meetingLook(meeting, template)).look
  const labels = look.pages.map((page) => 'template' in page ? `${page.template}:${page.label}` : page.title)
  assert.equal(labels.at(-1).startsWith('closing:'), true)
  assert.deepEqual(labels.slice(-3, -1), [slideTitles.focus.question, slideTitles.actions.question])
  assert.ok(labels.some((label) => label.startsWith('feature:')) && labels.some((label) => label.startsWith('divider:')))
  // The .pptx: as many slides as the plan (and the closing slide), the typed text on its native slides.
  const plain_ = await buildMeetingPptx(plain, template, now), deck = await buildMeetingPptx(meeting, template, now)
  assert.equal(deck.slides, plain_.slides + actionSlides(typed(), lists).length)
  assert.equal(deckPlan(meeting).length, deckPlan(plain).length + actionSlides(typed(), lists).length)
  const files = await unzip(deck.bytes), text = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, bytes]) => new TextDecoder().decode(bytes)).join('')
  for (const typedText of ['Ask for two more testers', 'Decide on the vendor by 15 Jan', 'Shorter rig bookings', 'Book the rig for PI 27.1']) assert.ok(text.includes(typedText), typedText)
})

test('TC-PIR-360: PIR-256 — the action slides in the meeting’s arrangement: sections of their own labelled by the question, moved and hidden like any section, kept in arrangement.json, never setup kinds, shown by default', () => {
  const meeting = withExtra(meetingOf()), slides = deckSlides(meeting), model = deckModel(slides, unitOf, (slide) => slide.title)
  const rows_ = arrangeRows(model, emptyArrangement(), setupHiddenKinds(meeting))
  assert.ok(rows_.filter((row) => isActionSection(row.section)).every((row) => !row.hidden && !row.bySetup), 'never hidden by the setup')
  let value = moveSection(model, emptyArrangement(), actionSection('actions'), -1)
  value = showSection(value, actionSection('quality'), false, false)
  value = showSection(value, 'kind:summary', false, false)
  const shown = titles(meetingSlides({ ...meeting, arrangement: value }))
  assert.deepEqual(shown.slice(-2), [slideTitles.actions.question, slideTitles.focus.question])
  assert.ok(!shown.includes(slideTitles.quality.question) && !shown.includes('Summary'))
  // Each action section is labelled by its question (the pill Action in Conduct), never hidden by the setup.
  assert.deepEqual(rows_.filter((row) => isActionSection(row.section)).map((row) => row.label).sort(), slideKeys.map((key) => slideTitles[key].question).sort())
  // PIR-288: they are two kinds of the Slides list — the questions with Focus areas, and the Action list.
  assert.deepEqual([slideKindLabel.questions, slideKindLabel.actions], ['Question slides and Focus areas', 'Action list'])
  // Kept in the meeting's own arrangement.json (PIR-183), read back as written.
  const file = serializeArrangement('PI 26.4', value, 'Rita Gomez'), read = readArrangement(file, 'PI 26.4')
  assert.deepEqual(read.arrangement, value)
  assert.deepEqual(titles(meetingSlides({ ...meeting, arrangement: read.arrangement })), shown)
  // An arrangement left in the actions file by PI Review Testing (PRT-17) is still read strictly, kept on save and never used.
  const notes = { ...typed(), arrangement: value }
  assert.deepEqual(titles(meetingSlides(withActions(meetingOf(), { full: true }, notes, lists))), titles(meetingSlides(withExtra(meetingOf()))), 'the file’s arrangement is not used')
  assert.deepEqual(parseNotes(serializeNotes(notes), 'PI 26.4').arrangement, value)
  assert.ok(!('arrangement' in JSON.parse(serializeNotes({ ...typed(), arrangement: emptyArrangement() }))))
  const bad = (arrangement, why) => assert.throws(() => parseNotes(JSON.stringify({ ...JSON.parse(serializeNotes(typed())), arrangement }), 'PI 26.4'), why)
  bad({ sections: 'x' }, /slide arrangement cannot be used/)
  bad({ sections: ['a', 'a'] }, /slide arrangement/)
  bad({ order: [] }, /slide arrangement/)
  bad(JSON.parse('{"items":{"__proto__":["x"]}}'), /slide arrangement/)
  bad({ hidden: ['x'.repeat(401)] }, /slide arrangement/)
  const merged = mergeNotes(typed(), { ...typed(), arrangement: value }, { ...typed(), focus: ['Theirs'] })
  assert.deepEqual([merged.arrangement, merged.focus], [value, ['Theirs']], 'mine changed, theirs kept elsewhere')
  assert.equal(mergeNotes(typed(), typed(), { ...typed(), arrangement: value }).arrangement, value, 'theirs kept when I did not change it')
  // The setup's hidden kinds stay as they are (the default hides the sections per person).
  assert.deepEqual(hiddenKindsOf(undefined), [...defaultHiddenSlides])
})

test('TC-PIR-361: PIR-257 — the same file per PI (path, kind, schema, strict read, stable write, display names only); not read: the fixed line on every action slide, never a Git error', () => {
  assert.equal(notesPath('PI 2026.4'), 'pi-review-testing/PI-2026.4.json')
  assert.ok(isNotesPath(notesPath('PI 26.4')))
  for (const bad of ['pi-review/meetings/PI-26.4.json', 'pi-review/meetings/PI-26.4/arrangement.json', 'pi-review-testing/../access.json', 'pi-review-testing/PI-.json', 'risks.json']) assert.equal(isNotesPath(bad), false, bad)
  const notes = { ...emptyNotes('PI 26.4'), actions: { service: '  Ask for two more testers ', quality: '' }, focus: ['Audits', 'Rig time'], items: [{ id: 't-abcdefabcdef', action: 'Book the rig', owner: 'Rita Gomez', due: '2027-01-15', feature: 4711 }], changedBy: 'Ken Ito', changedAt: '2026-12-10T09:00:00Z' }
  const text = serializeNotes(notes)
  assert.equal(serializeNotes(parseNotes(text, 'PI 26.4')), text, 'round trip')
  assert.deepEqual(Object.keys(JSON.parse(text)), ['schema', 'kind', 'pi', 'actions', 'focus', 'items', 'changedBy', 'changedAt'], 'the v18.5.0 keys only, without an arrangement')
  assert.deepEqual(JSON.parse(text).actions, { service: 'Ask for two more testers' }, 'empty Actions left out, texts trimmed')
  assert.ok(!/@/.test(text))
  const refuse = (value, why) => assert.throws(() => parseNotes(typeof value === 'string' ? value : JSON.stringify(value), 'PI 26.4'), why)
  refuse('not json', /not valid JSON/)
  refuse({ schema: 1, kind: 'records', pi: 'PI 26.4' }, /not an actions file of the PI Review Meeting/)
  refuse({ schema: 2, kind: 'pi-review-testing', pi: 'PI 26.4' }, /schema 1/)
  refuse({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.3' }, /for PI 26.3, not PI 26.4/)
  refuse({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.4', token: 'x' }, /unknown entry/)
  refuse('{"schema":1,"kind":"pi-review-testing","pi":"PI 26.4","actions":{"__proto__":"x"}}', /actions/)
  refuse({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.4', actions: { risks: 'ask rita.gomez@example.com' } }, /e-mail address/)
  refuse({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.4', items: [{ id: 't-abcdefabcdef', action: 'x', owner: 'rita.gomez@example.com' }] }, /display name/)
  refuse({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.4', items: [{ id: 't-abcdefabcdef', action: 'x', owner: 'Rita', due: '2027-02-30' }] }, /not a date/)
  refuse({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.4', items: [{ id: 't-abcdefabcdef', action: 'x', owner: 'Rita', feature: -1 }] }, /QMS-0025/)
  refuse({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.4', items: [{ id: 't-abcdefabcdef', action: 'x', owner: 'Rita' }, { id: 't-abcdefabcdef', action: 'y', owner: 'Rita' }] }, /twice/)
  refuse({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.4', focus: ['a', 'b', 'c', 'd'] }, new RegExp(`at most ${maxFocus}`))
  refuse(JSON.stringify({ schema: 1, kind: 'pi-review-testing', pi: 'PI 26.4', focus: ['x'.repeat(250_000)] }), /larger than/)
  assert.match(notesProblem({ ...emptyNotes('PI 26.4'), items: Array.from({ length: maxItems + 1 }, () => ({ id: newItemId(), action: 'a', owner: 'Rita' })) }), /At most 50/)
  assert.match(newItemId(), /^t-[a-z0-9]{12}$/)
  assert.ok(sameNotes({ ...notes, changedBy: 'Someone' }, notes), 'who saved last is not a change')
  // Not read (sample, no Git, the read failed, unusable): each action slide says so with a fixed line instead of the texts.
  assert.equal(notReadLine('PI 26.4', actionsNotRead.failed), 'The team’s actions of PI 26.4 were not read: the read failed.')
  for (const reason of Object.values(actionsNotRead)) {
    const extra = actionSlides(typed(), { ...lists, notRead: { pi: 'PI 26.4', reason } })
    assert.equal([...new Set(extra.map((entry) => entry.slide.section).filter(Boolean))].length, slideKeys.length)
    // PIR-287: the two list slides do not come from the actions file — they keep their lists.
    for (const entry of extra.filter((slide) => slide.slide.section)) {
      assert.ok(entry.slide.body.includes(`were not read: ${reason}.`), `${reason}: ${entry.slide.title}`)
      assert.ok(!entry.slide.body.includes(noActionYet) && !entry.slide.body.includes('Ask for two more testers') && !entry.slide.body.includes('Book the rig'), 'no text of the file, no “No action written yet.”')
    }
  }
  // The meeting hook reads the file in the build's job and names only these fixed reasons on a slide.
  const hook = readFileSync(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.match(hook, /notRead: \{ pi: actions\.pi, reason: actions\.notRead \}/)
  assert.match(hook, /return none\(actionsNotRead\.failed, /)
  assert.match(hook, /const actions = scoped \? null : await readActions\(filePi\)/)
})

test('TC-PIR-363: PIR-259 — Save actions to Git merges with what someone else saved, retries once on a conflict, signs “PI Review Meeting <PI>: actions saved by <name>” and refuses where nothing may be saved', async () => {
  const base_ = { ...emptyNotes('PI 26.4'), actions: { service: 'A' }, focus: ['F1'], items: [{ id: 't-aaaaaaaaaaaa', action: 'one', owner: 'Rita' }, { id: 't-bbbbbbbbbbbb', action: 'two', owner: 'Ken' }] }
  const mine = { ...base_, actions: { service: 'A', risks: 'mine' }, items: [{ id: 't-aaaaaaaaaaaa', action: 'one changed', owner: 'Rita' }, { id: 't-cccccccccccc', action: 'three', owner: 'Ana' }] }
  const theirs = { ...base_, actions: { service: 'B' }, focus: ['F1', 'F2'], items: [...base_.items, { id: 't-dddddddddddd', action: 'four', owner: 'Lee' }] }
  const merged = mergeNotes(base_, mine, theirs)
  assert.deepEqual(merged.actions, { service: 'B', risks: 'mine' })
  assert.deepEqual(merged.focus, ['F1', 'F2'])
  assert.deepEqual(merged.items.map((item) => item.action), ['one changed', 'four', 'three'], 'mine changed, mine removed taken out, theirs added kept')
  const files = [{ text: serializeNotes(theirs), sha: 's1' }, { text: serializeNotes(theirs), sha: 's2' }]
  const writes = []
  class Conflict extends Error {}
  const io = { read: async () => files.shift(), write: async (text, sha, message) => { writes.push({ text, sha, message }); if (writes.length === 1) throw new Conflict('409') }, isConflict: (failure) => failure instanceof Conflict }
  const saved = await saveNotes(io, base_, mine, 'Ken Ito', '2026-12-10T09:00:00Z')
  assert.deepEqual(writes.map((write) => write.sha), ['s1', 's2'])
  assert.equal(writes[1].message, 'PI Review Meeting PI 26.4: actions saved by Ken Ito')
  assert.equal(saved.changedBy, 'Ken Ito')
  assert.deepEqual(parseNotes(writes[1].text, 'PI 26.4'), saved)
  await assert.rejects(saveNotes(io, base_, mine, 'ken.ito@example.com', '2026-12-10T09:00:00Z'), /display name is not known/)
  await assert.rejects(saveNotes({ ...io, read: async () => ({ text: null, sha: null }) }, base_, { ...mine, actions: { risks: 'mail ken.ito@example.com' } }, 'Ken Ito', '2026-12-10T09:00:00Z'), /^Error: Not saved: .*e-mail address/)
  const ok = { isSample: false, viewingAs: false, connected: true, readOnly: false, rightWhy: '', fileError: '', loaded: true }
  assert.equal(notesSaveBlock(ok), '')
  assert.match(notesSaveBlock({ ...ok, viewingAs: true }), /^Viewing as/)
  assert.match(notesSaveBlock({ ...ok, isSample: true }), /sample/)
  assert.match(notesSaveBlock({ ...ok, connected: false }), /Connect Git storage/)
  assert.match(notesSaveBlock({ ...ok, readOnly: true }), /View only/)
  assert.equal(notesSaveBlock({ ...ok, rightWhy: 'You need PI Review Meeting: conduct.' }), 'You need PI Review Meeting: conduct.')
  assert.match(notesSaveBlock({ ...ok, fileError: 'the file is not valid JSON.' }), /cannot be used/)
  assert.match(notesSaveBlock({ ...ok, loaded: false }), /Reading/)
  // The writer of Git storage writes only the actions file (isNotesPath), never with the sample or a read-only token.
  const git = readFileSync(new URL('../src/useGitMeetings.ts', import.meta.url), 'utf8')
  assert.match(git, /if \(!isNotesPath\(path\)\) throw/)
  assert.match(git, /if \(isSample\) throw new Error\('Synthetic sample data is loaded\. Saving to Git is disabled\.'\)\r?\n\s*if \(readOnly\) throw/)
  // The deck: the job "PI Review Meeting · <PI> · actions", the right checked again before the write.
  const hook = readFileSync(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.match(hook, /runInBackground\(actionsJob\(current\.pi\), `\$\{meetingName\} · \$\{current\.pi\} · actions`/)
  assert.match(hook, /const why = actionsSaveWhy\(current\)\r?\n\s*if \(why/)
})

test('TC-PIR-362: PIR-258 — a QMS-0025 item of the action list links to its work item', () => {
  assert.equal(itemLink(7, [{ id: 7, url: 'https://dev.azure.com/o/p/_workitems/edit/7' }], ''), 'https://dev.azure.com/o/p/_workitems/edit/7')
  assert.equal(itemLink(8, [], 'https://dev.azure.com/o/QMS-0025/'), 'https://dev.azure.com/o/QMS-0025/_workitems/edit/8')
  assert.equal(itemLink(8, [{ id: 8, url: 'javascript:alert(1)' }], ''), '')
  assert.equal(itemLink(8, [], ''), '')
})

test('TC-PIR-365: PIR-261 — PI Review Testing retired: no page, no area, no Role rights row; an access.json, pin, hidden entry or count naming it is read without an error; its key opens PI Review', () => {
  assert.equal(pages.some((page) => page.id === 'pitesting' || /PI Review Testing/.test(page.label)), false, 'not in the registry the menu, Home, Customize menu and Ctrl K are built from')
  assert.equal(areas.some((area) => area.key === 'pitesting'), false, 'no menu area, no row in Role rights')
  assert.equal(Object.values(defaultPolicy().roles).some((rights) => rights.areas.includes('pitesting')), false)
  // An access.json of v18.x (permissions 15) that names the area in areas and deny: read without an error, the entry left
  // out, no other right changed; saved again it is gone; the permissions number stays 15 (CON-103).
  const policy = defaultPolicy(), old = JSON.parse(serializeAccess(policy))
  old.roles['Scrum Master'].areas.push('pitesting'); old.roles['Team Member'].deny = ['pitesting']
  const read = parseAccess(JSON.stringify(old))
  assert.deepEqual(read.roles['Scrum Master'], policy.roles['Scrum Master'])
  assert.deepEqual(read.roles['Team Member'], policy.roles['Team Member'])
  const saved = serializeAccess(read)
  assert.doesNotMatch(saved, /pitesting/)
  assert.match(saved, /"permissions": 21/)
  // A pin, hidden entry or page count of it is left out where it is read; a key of it opens PI Review.
  const views = parseViews(JSON.stringify({ schema: 1, kind: 'personal-views', sections: {}, menu: { pinned: ['pitesting', 'health'], hidden: ['pitesting'] }, filters: {} }))
  const known = (id) => pages.find((page) => page.id === id)
  assert.deepEqual(views.menu.pinned.flatMap((id) => known(id) ? [known(id).label] : []), ['Backlog Health'])
  assert.deepEqual(views.menu.hidden.flatMap((id) => known(id) ? [id] : []), [])
  const stored = { [usageKey]: JSON.stringify({ enabled: true, since: '2026-11-01', counts: { pitesting: 4, pireview: 2 } }) }
  assert.deepEqual(loadUsage({ getItem: (key) => stored[key] ?? null }).counts, { pireview: 2 })
  assert.deepEqual(retiredPages, { pitesting: 'pireview', overview: 'teamcapacity', holidays: 'activities', leave: 'activities' })
  assert.equal(pageFor('overview'), 'teamcapacity', 'CAP-121: Team overview is Team Capacity')
  assert.equal(pageFor('pitesting'), 'pireview')
  assert.equal(pageFor('pireview'), 'pireview')
  assert.equal(pageFor('planover'), null)
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /const setPage = \(asked: Page\) => \{ const next = pageFor\(asked\) \?\? 'home'/)
  // The actions file stays the store of the meeting's actions: the same path as the preview's (nothing deleted or moved).
  assert.equal(notesPath('PI 2026.4'), 'pi-review-testing/PI-2026.4.json')
  // PIR-255: the meeting's one extension point is additive (an optional field, none by default).
  const meeting = readFileSync(new URL('../src/piMeeting.ts', import.meta.url), 'utf8')
  assert.match(meeting, /export interface Meeting \{ extra\?: readonly ExtraSlide\[\];/)
})

// PIR-262: the open improvements and AI initiatives on the Improvements question slide.
test('TC-PIR-364: PIR-260, PIR-47 — the HTML copy of a deck with the maximum actions (50 in the action list, six focus areas / the longest texts the strict read allows, 6 improvements and 6 AI initiatives) stays under the PIR-47 size limit (maxMeetingBytes) and builds', async () => {
  // The longest texts the strict read allows, made of characters that grow most when escaped ("<" becomes "&lt;").
  const long = (max) => '<'.repeat(max)
  const notes = { ...emptyNotes('PI 26.4'), actions: Object.fromEntries(actionKeys.map((key) => [key, long(maxActionText)])), focus: Array.from({ length: maxFocus }, () => long(maxFocusText)),
    items: Array.from({ length: maxItems }, (_, at) => ({ id: `t-${String(at).padStart(12, '0')}`, action: long(maxItemText), owner: 'R'.repeat(maxRecordName), due: '2027-01-15', feature: 2_000_000_000 })) }
  assert.equal(notesProblem(notes), '', 'the file is within what the strict read allows')
  const rowsOf = () => Array.from({ length: maxEntries }, (_, at) => ({ title: long(maxRecordTitle), status: 'In progress', feature: 2_000_000_000 - at }))
  const full = { labels: slideKindLabel, improvements: { label: 'Improvements', one: 'Improvement', rows: rowsOf(), total: 1000 }, initiatives: { label: 'AI Initiatives', one: 'AI Initiative', rows: rowsOf(), total: 1000 } }
  const meeting = withActions(meetingOf(), { full: true }, notes, full)
  const html = await buildMeetingHtml(meeting)
  const bytes = new TextEncoder().encode(html).length
  assert.ok(html.includes('&lt;&lt;&lt;'), 'built, the texts escaped')
  assert.ok(bytes < maxMeetingBytes, `the HTML copy is ${bytes} bytes, the limit ${maxMeetingBytes}`)
})

test('TC-PIR-366: PIR-262 — Record risk…, Record improvement… and Create Feature… are offered in Conduct only (never in Review mode or on a scoped deck); Create Feature… also needs its kind’s manage right and the Record pop-ups keep their own refusals, as on the records pages', () => {
  // Create Feature… (RFE-01): the holders of the kind’s manage right, on an open entry without a Feature.
  assert.equal(offersCreateFeature({ manage: true, hasFeature: false, ended: false }), true)
  assert.equal(offersCreateFeature({ manage: false, hasFeature: false, ended: false }), false)
  const editors = readFileSync(new URL('../src/components/PiMeetingActions.tsx', import.meta.url), 'utf8')
  assert.match(editors, /manage: manage\[kindKey\]/, 'Create Feature… takes the kind’s manage right')
  // Record risk… / Record improvement…: only where the kind is on, opening the app’s own pop-up with its own refusals.
  assert.match(editors, /slide === 'risks' && records\.risks\.on && .*onClick=\{onRecordRisk\}>Record risk…/)
  // PIR-287: Record improvement… and the open entries are under the slide of their kind (ListEditor), where the kind is on.
  assert.match(editors, /if \(!records\[which\]\.on\) return null/)
  assert.match(editors, /which === 'improvements' && <div className="button-row"><button type="button" className="ghost" onClick=\{onRecordImprovement\}>Record improvement…/)
  assert.doesNotMatch(editors, /slide === 'improvements' &&/, 'the question slide keeps only its Action')
  // They live in ActionEditor, drawn by the deck only in Conduct (never Review, never reviewOnly) and only with editors,
  // which only a whole deck with actions has (a scoped deck reads none).
  const deck = readFileSync(new URL('../src/components/PiMeetingDeck.tsx', import.meta.url), 'utf8')
  assert.match(deck, /const canConduct = Boolean\(deck\?\.full && meeting\.shown && !reviewOnly\)/)
  assert.match(deck, /const conducting = mode === 'conduct' && canConduct/)
  assert.match(deck, /const slideKey = conducting && editors && notes && unit && isActionSection\(unit\.section\)/)
  assert.match(deck, /\{slideKey && editors && notes && <ActionEditor /)
  assert.match(deck, /const listKey = conducting && editors && unit \? unit\.kind === 'improvements' \? 'improvements' as const : unit\.kind === 'ai-initiatives' \? 'initiatives' as const : undefined : undefined/)
  assert.match(deck, /\{listKey && editors && <ListEditor which=\{listKey\} editors=\{editors\} \/>\}/)
  assert.match(deck, /if \(props\.meeting\.deck\?\.actions && props\.actions\) return <WithMeetingLists/)
  assert.match(deck, /return <DeckView \{\.\.\.props\} lists=\{noLists\} editors=\{null\} \/>/)
  const hook = readFileSync(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.match(hook, /const actions = scoped \? null : await readActions\(filePi\)/)
  // The wiring hands over the manage rights of the viewer (access.can), never a constant.
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /const manageOf = \{ risks: access\.can\('risks\.manage'\), improvements: access\.can\('improvements\.manage'\), initiatives: access\.can\('initiatives\.manage'\) \}/)
})

test('TC-PIR-366: PIR-262 — the open improvements on the Improvements slide: at most six in the order of their page, Status and Feature, the list note instead of rows; the page actions read the records files in the build job', () => {
  const kind = improvementRecords.any, fields = {}
  const file = kind.empty()
  assert.deepEqual(kindList(kind, { file, ready: true, note: '' }, fields), { label: 'Improvements', one: 'Improvement', rows: [], total: 0 })
  assert.equal(kindList(kind, { file, ready: false, note: 'Synthetic sample data is loaded: the improvements in Git storage are not read.' }, fields).note, 'Synthetic sample data is loaded: the improvements in Git storage are not read.')
  assert.match(kindList(kind, { file, ready: false, note: '' }, fields).note, /not read yet/)
  // A record's title is text on the slide, escaped like every other slide text (PIR-43, PIR-260).
  const hostile = actionSlides(emptyNotes('PI 26.4'), { labels: slideKindLabel, improvements: { label: 'Improvements', one: 'Improvement', rows: [{ title: '<img src=x onerror=alert(1)> Faster rig booking', status: 'Open' }], total: 1 } })
  const body = hostile.filter((entry) => entry.slide.kind === 'improvements').map((entry) => entry.slide.body).join('')
  assert.ok(body.includes('&lt;img src=x onerror=alert(1)&gt; Faster rig booking') && !body.includes('<img'), 'escaped, never markup')
  // An arrangement saved by a version without the action sections drops their ids when it moves a section (mergeOrder
  // keeps only the sections of its deck): the action slides then fall back to their default places (LIM-575).
  assert.deepEqual(mergeOrder(['actions:focus', 'kind:summary'], ['kind:title', 'kind:summary']), ['kind:title', 'kind:summary'])
  // The note for a file that cannot be read or used is a fixed text (never a Git error on a slide).
  assert.equal(kind.listNote({ isSample: false, connected: true, loaded: true, fileError: 'it could not be read or used' }), 'The improvements file in Git storage cannot be used (it could not be read or used).')
  const hook = readFileSync(new URL('../src/usePiMeeting.ts', import.meta.url), 'utf8')
  assert.match(hook, /catch \{ lists\[key\] = kindList\(kind, \{ file: kind\.empty\(\), ready: false, note: note\('it could not be read or used'\) \}/)
  // The deck on screen offers the app's own record pop-ups and Create Feature… in Conduct only, never on a slide.
  const editors = readFileSync(new URL('../src/components/PiMeetingActions.tsx', import.meta.url), 'utf8')
  assert.match(editors, /useRecordFeatures\(\{ kindKey, kind, store, name, manage: manage\[kindKey\], setup, azure: azure as RecordsAzure \}\)/)
  assert.match(editors, /onClick=\{onRecordRisk\}>Record risk…/)
  assert.match(editors, /onClick=\{onRecordImprovement\}>Record improvement…/)
  const deck = readFileSync(new URL('../src/components/PiMeetingDeck.tsx', import.meta.url), 'utf8')
  assert.match(deck, /const slideKey = conducting && editors && notes/)
})

test('TC-PIR-362: PIR-258 — the actions typed in Conduct are a draft on the file as the deck read it: merged onto a newer file, never saved over it', async () => {
  // The team's file, as Git holds it; the draft was typed while the page still showed empty notes (the file not read
  // yet, or Git storage connected later), then the file arrived.
  const team = { ...emptyNotes('PI 26.4'), actions: { service: 'Ask for two more testers', risks: 'Decide on the vendor' }, focus: ['Shorter rig bookings'], items: [{ id: 't-aaaaaaaaaaaa', action: 'Book the rig', owner: 'Rita Gomez' }, { id: 't-bbbbbbbbbbbb', action: 'Audit plan', owner: 'Ken Ito' }], arrangement: { sections: ['risks'], items: {}, hidden: [], shown: [] } }
  const empty = emptyNotes('PI 26.4')
  const draft = { notes: { ...empty, actions: { objectives: 'Finish the audit pack' } }, from: empty }
  // Without the draft's own base the old page merged (base = the file read, mine = the draft on empty notes): everything
  // of the team's file that was not typed was taken as removed.
  const wiped = mergeNotes(team, draft.notes, team)
  assert.deepEqual(wiped.items, [], 'the bug this test guards against: the merge on the wrong base empties the action list')
  // Shown merged onto the file as read: the team's Actions, focus areas, action list and arrangement kept, the typed Action added.
  const shown = draftNotes(draft, team)
  assert.deepEqual(shown.actions, { service: 'Ask for two more testers', objectives: 'Finish the audit pack', risks: 'Decide on the vendor' })
  assert.deepEqual(shown.focus, ['Shorter rig bookings'])
  assert.deepEqual(shown.items.map((item) => item.action), ['Book the rig', 'Audit plan'])
  assert.deepEqual(shown.arrangement, team.arrangement)
  assert.equal(draftNotes({ notes: shown, from: team }, team), shown, 'a draft on the file as read is shown as typed')
  // Saved as the page does (base = the file as read, mine = what is shown): the file keeps all of the team's notes.
  const writes = []
  const io = { read: async () => ({ text: serializeNotes(team), sha: 's1' }), write: async (text) => { writes.push(text) }, isConflict: () => false }
  const saved = await saveNotes(io, team, shown, 'Ken Ito', '2026-12-12T09:00:00Z')
  const file = parseNotes(writes[0], 'PI 26.4')
  assert.deepEqual(file.actions, shown.actions)
  assert.deepEqual(file.focus, team.focus)
  assert.deepEqual(file.items, team.items)
  assert.deepEqual(file.arrangement, team.arrangement)
  // After the save the draft is cleared: merged onto the saved file it is the saved file.
  assert.ok(sameNotes(draftNotes(draft, saved), saved))
  // A change made after the file arrived starts from what is shown, so the team's notes stay in the draft.
  const next = { notes: { ...shown, focus: [...shown.focus, 'Fewer handovers'] }, from: team }
  assert.deepEqual(draftNotes(next, team).items, team.items)
  assert.deepEqual(draftNotes(next, team).focus, ['Shorter rig bookings', 'Fewer handovers'])
  // The deck holds the draft with the notes it was typed on, and saves and downloads what is shown.
  const deck = readFileSync(new URL('../src/components/PiMeetingDeck.tsx', import.meta.url), 'utf8')
  assert.match(deck, /setNotesDraft\(\{ notes: next\(notes\), from: notesBase \}\)/)
  assert.match(deck, /const notes = notesBase \? notesDraft \? draftNotes\(notesDraft, notesBase\) : notesBase : null/)
  assert.match(deck, /meeting\.saveDeckActions\(notes\)/)
  // Close, × and Escape ask first with actions or an arrangement not saved.
  assert.match(deck, /const close = \(\) => \{ if \(dirty \|\| notesDirty\) setAsking\(true\)/)
})

test('PIR-288: the question slides and Focus areas are the kind questions (hidden by default) and the Action list the kind actions (shown, last) — Show and the place follow the Slides list; Conduct shows a hidden question again for one PI (TC-PIR-396)', () => {
  assert.equal(defaultSlideOrder.at(-1), 'actions')
  assert.ok(defaultHiddenSlides.includes('questions') && !defaultHiddenSlides.includes('actions'))
  // The default deck: no question and no Focus areas; the Action list is the last slide.
  const fresh = withExtra(meetingOf({ hiddenSlides: [...defaultHiddenSlides] }))
  const shown = titles(meetingSlides(fresh))
  assert.equal(shown.at(-1), slideTitles.actions.question)
  for (const key of slideKeys.filter((entry) => entry !== 'actions')) assert.ok(!shown.includes(slideTitles[key].question), key)
  // In Conduct each question is still a section of its own, hidden by the setup and shown again for this PI.
  const model = deckModel(deckSlides(fresh), unitOf, (slide) => slide.title), rows_ = arrangeRows(model, emptyArrangement(), setupHiddenKinds(fresh))
  const row = (key) => rows_.find((entry) => entry.section === actionSection(key))
  assert.deepEqual(slideKeys.map((key) => [row(key).hidden, row(key).bySetup]), [...actionKeys.map(() => [true, true]), [true, true], [false, false]])
  const again = showSection(emptyArrangement(), actionSection('risks'), true, true)
  assert.ok(titles(meetingSlides({ ...fresh, arrangement: again })).includes(slideTitles.risks.question))
  assert.ok(!titles(meetingSlides({ ...fresh, arrangement: again })).includes(slideTitles.focus.question), 'one question shown again, the others stay hidden')
  // The place: the Action list at its row — moved before Risks in the Slides list, it stands there.
  const order = ['title', 'actions', 'risks']
  const early = titles(meetingSlides(withExtra(meetingOf({ slideOrder: order, hiddenSlides: [...defaultHiddenSlides] }))))
  assert.ok(early.indexOf(slideTitles.actions.question) < early.indexOf('Risks'))
  // The kind questions shown: a question follows its topic while the topic is shown, else it stands at the row of its kind with Focus areas.
  const all = meetingSlides(withExtra(meetingOf({ hiddenSlides: defaultHiddenSlides.filter((kind) => !['questions', 'improvements', 'ai-initiatives'].includes(kind)) }))), names = titles(all)
  assert.equal(names.indexOf(slideTitles.risks.question), all.map((slide) => slide.kind).lastIndexOf('risks') + 1)
  assert.deepEqual(names.slice(-6), [slideTitles.service.question, slideTitles.objectives.question, slideTitles.quality.question, slideTitles.learnings.question, slideTitles.focus.question, slideTitles.actions.question])
})

test('PIR-287: Improvements and AI initiatives are two kinds after Risks, each one slide with its list — hidden by default, hidden and moved in the Slides list, none in a scoped deck, in the .pptx as native tables (TC-PIR-395)', async () => {
  assert.deepEqual(defaultSlideOrder.slice(defaultSlideOrder.indexOf('risks'), defaultSlideOrder.indexOf('risks') + 3), ['risks', 'improvements', 'ai-initiatives'])
  // Hidden by default since 17 Dec 2026 (the owner maps Epics or tags instead); shown again in the Slides list.
  assert.ok(defaultHiddenSlides.includes('improvements') && defaultHiddenSlides.includes('ai-initiatives'))
  assert.ok(!titles(meetingSlides(withExtra(meetingOf({ hiddenSlides: [...defaultHiddenSlides] })))).some((title) => title === 'Improvements' || title === 'AI initiatives'))
  assert.deepEqual([slideKindLabel.improvements, slideKindLabel['ai-initiatives']], ['Improvements', 'AI initiatives'])
  const shownHidden = defaultHiddenSlides.filter((kind) => kind !== 'improvements' && kind !== 'ai-initiatives')
  const fresh = withExtra(meetingOf({ hiddenSlides: shownHidden })), slides = meetingSlides(fresh)
  const after = slides.map((slide) => slide.kind).lastIndexOf('risks')
  assert.deepEqual(slides.slice(after + 1, after + 3).map((slide) => [slide.kind, slide.eyebrow, slide.title]), [['improvements', 'IMPROVEMENTS', 'Improvements'], ['ai-initiatives', 'AI INITIATIVES', 'AI initiatives']])
  // Hidden in the Slides list: left out; the other stays.
  const hidden = titles(meetingSlides(withExtra(meetingOf({ hiddenSlides: [...shownHidden, 'improvements'] }))))
  assert.ok(!hidden.includes('Improvements') && hidden.includes('AI initiatives'))
  // Without the actions (a scoped deck) the kinds give no slide.
  assert.ok(!meetingSlides(meetingOf()).some((slide) => slide.kind === 'improvements' || slide.kind === 'ai-initiatives'))
  // The .pptx holds the list as a native table.
  const files = await unzip((await buildMeetingPptx(fresh, null, now)).bytes), text = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, bytes]) => new TextDecoder().decode(bytes)).join('')
  assert.ok(text.includes('Faster rig booking') && text.includes('AI INITIATIVES'))
})
