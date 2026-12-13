import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actionKeys, actionPlace, actionTopics, addedKind, emptyNotes, isNotesPath, isTestingSection, itemLink, maxEntries, maxFocus, maxItems, mergeNotes, draftNotes, newItemId, noActionYet, notInGit, notesPath, notesProblem, notesReadNote, notesSaveBlock, parseNotes, qualityNote, sameNotes, saveNotes, serializeNotes, slideKeys, slideTitles, testingFileName, testingKeyOf, testingSection, testingSlides } from '../src/piReviewTesting.ts'
import { buildMeetingHtml, deckSlides, meetingFeatures, meetingSlides, setupHiddenKinds } from '../src/piMeeting.ts'
import { arrangedPlan, buildMeetingPptx, deckPlan } from '../src/piMeetingPptx.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { arrangeRows, deckModel, emptyArrangement, moveSection, showSection, unitOf } from '../src/piMeetingArrange.ts'
import { slideKindLabel, hiddenKindsOf } from '../src/piMeetingSlides.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { unzip } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'
import { areas, defaultPolicy, parseAccess, serializeAccess } from '../src/access.ts'
import { pages } from '../src/pages/registry.ts'

// PRT-01…PRT-21 PI Review Testing (preview; TC-PRT-03…TC-PRT-16): the full PI Review Meeting with the question → action
// slides added through the meeting's one extension point (Meeting.extra, none by default: the meeting is byte for byte
// the same), their places and texts, this page's own arrangement, the file of the PI (pi-review-testing/PI-<pi>.json:
// strict read, stable write, merge, refusals), the downloads' names, the menu area. Synthetic data only.

const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/prt/${id}`, id, workItemType, title, state: 'Active', assignedTo: 'Rita Gomez', iterationPath: 'p\\PI 26.4', ...extra })
const tools = wi(100, 'Epic', 'Tools')
const rows = [wi(201, 'Feature', 'Calibrate rig', { parentId: 100 }), wi(202, 'Feature', 'Audit plan', { parentId: 100, assignedTo: 'Ken Ito' })].map((item) => ({ item, epic: tools }))
const review = { state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', text: 'Feature Review for PI 26.4\nLearnings of PI 26.4:\n- book the rig early\nStruggles of PI 26.4:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1:\nNo\nReview meeting:\nDiscuss during Meeting' }], capped: false, readAt: '2026-11-26T10:00:00Z' }
const start = '2026-09-01'
const meetingOf = (settings = {}, extra = {}) => ({ pi: 'PI 26.4', builtAt: '30 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features: meetingFeatures(rows, () => review, builtInFormSetup(), start, 'PI 26.4'), settings: { ...defaultMeetingSettings(), hiddenSlides: [], ...settings }, ...extra })
const typed = () => ({ ...emptyNotes('PI 26.4'), actions: { service: 'Ask for two more testers', objectives: '<b>Finish</b> the audit pack', risks: 'Decide on the vendor by 15 Jan' }, focus: ['Shorter rig bookings'], items: [{ id: 't-aaaaaaaaaaaa', action: 'Book the rig for PI 27.1', owner: 'Rita Gomez', due: '2027-01-15', feature: 4711 }] })
const lists = { labels: slideKindLabel, improvements: { label: 'Improvements', one: 'Improvement', rows: [{ title: 'Faster rig booking', status: 'Open', feature: 900 }], total: 1 }, initiatives: { label: 'AI Initiatives', one: 'AI Initiative', note: 'Synthetic sample data is loaded: the AI initiatives are not read from Git.', rows: [], total: 0 } }
const withExtra = (meeting, notes = typed()) => ({ ...meeting, extra: testingSlides(notes, lists) })
const titles = (slides) => slides.map((slide) => slide.title)
const now = new Date('2026-11-30T09:00:00Z')

test('PRT-06, PRT-16: the question → action slides — six questions with an Action, Focus areas and the Action list, each near its topic (TC-PRT-03)', () => {
  assert.deepEqual([...slideKeys], ['service', 'objectives', 'quality', 'learnings', 'risks', 'improvements', 'focus', 'actions'])
  assert.deepEqual([...actionKeys], ['service', 'objectives', 'quality', 'learnings', 'risks', 'improvements'])
  assert.equal(slideTitles.service.question, 'Did we serve the teams, within our capacity?')
  assert.equal(slideTitles.objectives.question, 'Did we do what we committed to?')
  assert.equal(slideTitles.quality.question, 'Is quality getting better or worse?')
  assert.equal(slideTitles.learnings.question, 'What do we keep, what do we change?')
  assert.deepEqual(actionPlace, { service: 'utilization', objectives: 'repeat', quality: 'long-running', learnings: 'struggles', risks: 'risks', improvements: 'risks', focus: 'end', actions: 'end' })
  // PRT-16: the meeting's own slides are named, not drawn again.
  assert.deepEqual(actionTopics.service, ['releases', 'hours', 'utilization'])
  assert.deepEqual(actionTopics.quality, [])
  const extra = testingSlides(typed(), lists)
  assert.deepEqual([...new Set(extra.map((entry) => unitOf(entry.slide).section))], slideKeys.map(testingSection))
  assert.ok(extra.every((entry) => entry.slide.kind === addedKind && isTestingSection(entry.slide.section)))
  assert.equal(testingKeyOf('testing:focus'), 'focus'); assert.equal(testingKeyOf('kind:summary'), undefined)
  const bodyOf = (key) => extra.filter((entry) => entry.slide.section === testingSection(key)).map((entry) => entry.slide.body).join('\n')
  assert.match(bodyOf('service'), /On the meeting’s slides: Releases in the PI, Hours per Epic, Utilization\./)
  assert.match(bodyOf('service'), /<h3>Action<\/h3><p[^>]*>Ask for two more testers<\/p>/)
  assert.match(bodyOf('objectives'), /&lt;b&gt;Finish&lt;\/b&gt; the audit pack/, 'typed text is escaped, never markup')
  assert.match(bodyOf('quality'), new RegExp(qualityNote.slice(0, 30)))
  assert.match(bodyOf('learnings'), new RegExp(noActionYet))
  assert.match(bodyOf('improvements'), /Faster rig booking[\s\S]*#900[\s\S]*Synthetic sample data is loaded: the AI initiatives/)
  assert.match(bodyOf('focus'), /Shorter rig bookings/)
  assert.match(bodyOf('actions'), /Book the rig for PI 27\.1[\s\S]*Rita Gomez[\s\S]*#4711/)
  // PRT-18: at most six of each kind, the rest named.
  const many = testingSlides(emptyNotes('PI 26.4'), { labels: slideKindLabel, improvements: { label: 'Improvements', one: 'Improvement', rows: Array.from({ length: 9 }, (_, at) => ({ title: `I${at}`, status: 'Open' })), total: 9 } })
  const improvementText = many.filter((entry) => entry.slide.section === 'testing:improvements').map((entry) => entry.slide.body).join('')
  assert.ok(improvementText.includes('I5') && !improvementText.includes('I6'))
  assert.match(improvementText, new RegExp(`The first ${maxEntries} of 9 open improvements`))
})

test('PRT-15: the extension point — with no extra slides (left out, undefined or none) the deck, the HTML file, the template look and the .pptx are byte for byte the same (TC-PRT-04)', async () => {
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

test('PRT-15, PRT-16: the full meeting with the action slides — after their topic in the setup order (hidden kinds too), Focus areas and the Action list last, before the template’s closing slide; in the HTML, on screen and in the .pptx (TC-PRT-05)', async () => {
  const plain = meetingOf(), meeting = withExtra(plain)
  const slides = meetingSlides(meeting), all = titles(slides)
  // Every slide of the meeting is there, in its order; the action slides in between.
  assert.deepEqual(all.filter((title) => !slideTitles[slideKeys.find((key) => slideTitles[key].question === title.replace(/ \(\d+ of \d+\)$/, ''))]), titles(meetingSlides(plain)))
  const at = (title) => all.indexOf(title), lastOf = (kind) => slides.map((slide) => slide.kind).lastIndexOf(kind)
  assert.equal(at(slideTitles.service.question), lastOf('utilization') + 1)
  assert.equal(at(slideTitles.objectives.question), lastOf('repeat') + 1)
  assert.equal(at(slideTitles.learnings.question), lastOf('struggles') + 1)
  assert.equal(at(slideTitles.risks.question), lastOf('risks') + 1)
  assert.equal(at(slideTitles.improvements.question), at(slideTitles.risks.question) + 1)
  assert.deepEqual(all.slice(-2), [slideTitles.focus.question, slideTitles.actions.question])
  // The setup's own order moves them with their topic; a kind hidden by the setup does not hide its question.
  const moved = meetingSlides(withExtra(meetingOf({ slideOrder: ['title', 'risks', 'summary'], hiddenSlides: ['utilization'] })))
  assert.equal(titles(moved).indexOf(slideTitles.risks.question), moved.map((slide) => slide.kind).lastIndexOf('risks') + 1)
  assert.ok(titles(moved).includes(slideTitles.service.question))
  assert.ok(!moved.some((slide) => slide.kind === 'utilization'))
  // A scoped Review (PIR-181): the questions whose topic is not in the deck go to the end.
  const scoped = meetingSlides(withExtra(meetingOf({}, { only: ['title', 'team', 'person-themes', 'not-reviewed', 'risks'] })))
  assert.deepEqual(titles(scoped).slice(-6), [slideTitles.service.question, slideTitles.objectives.question, slideTitles.quality.question, slideTitles.learnings.question, slideTitles.focus.question, slideTitles.actions.question])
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
  assert.equal(deck.slides, plain_.slides + testingSlides(typed(), lists).length)
  assert.equal(deckPlan(meeting).length, deckPlan(plain).length + testingSlides(typed(), lists).length)
  const files = await unzip(deck.bytes), text = [...files].filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).map(([, bytes]) => new TextDecoder().decode(bytes)).join('')
  for (const typedText of ['Ask for two more testers', 'Decide on the vendor by 15 Jan', 'Shorter rig bookings', 'Book the rig for PI 27.1']) assert.ok(text.includes(typedText), typedText)
})

test('PRT-17: this page’s own arrangement — the action slides move and hide like any slide, the meeting’s sections too; the setup order by default (TC-PRT-06)', () => {
  const meeting = withExtra(meetingOf()), slides = deckSlides(meeting), model = deckModel(slides, unitOf, (slide) => slide.title)
  const rows_ = arrangeRows(model, emptyArrangement(), setupHiddenKinds(meeting))
  assert.ok(rows_.filter((row) => isTestingSection(row.section)).every((row) => !row.hidden && !row.bySetup), 'never hidden by the setup')
  let value = moveSection(model, emptyArrangement(), testingSection('actions'), -1)
  value = showSection(value, testingSection('quality'), false, false)
  value = showSection(value, 'kind:summary', false, false)
  const shown = titles(meetingSlides({ ...meeting, arrangement: value }))
  assert.deepEqual(shown.slice(-2), [slideTitles.actions.question, slideTitles.focus.question])
  assert.ok(!shown.includes(slideTitles.quality.question) && !shown.includes('Summary'))
  // Kept in the notes of the PI, written only when not empty, read back strictly, merged.
  const notes = { ...typed(), arrangement: value }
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
  assert.deepEqual(hiddenKindsOf(undefined), ['team'])
})

test('PRT-10, PRT-11: the file of the PI — its own path, strict read, stable write, display names only; a file without an arrangement as before (TC-PRT-08)', () => {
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
  refuse({ schema: 1, kind: 'records', pi: 'PI 26.4' }, /not a PI Review Testing file/)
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
})

test('PRT-12: a save merges with what someone else saved, retries once on a conflict, and refuses where nothing may be saved (TC-PRT-09)', async () => {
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
  assert.equal(writes[1].message, 'PI Review Testing PI 26.4: actions saved by Ken Ito')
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
})

test('PRT-09: a QMS-0025 item links to its work item (TC-PRT-10)', () => {
  assert.equal(itemLink(7, [{ id: 7, url: 'https://dev.azure.com/o/p/_workitems/edit/7' }], ''), 'https://dev.azure.com/o/p/_workitems/edit/7')
  assert.equal(itemLink(8, [], 'https://dev.azure.com/o/QMS-0025/'), 'https://dev.azure.com/o/QMS-0025/_workitems/edit/8')
  assert.equal(itemLink(8, [{ id: 8, url: 'javascript:alert(1)' }], ''), '')
  assert.equal(itemLink(8, [], ''), '')
})

test('PRT-19: the downloads are named apart from the real meeting’s files and are not saved to Git (TC-PRT-12)', () => {
  const name = testingFileName('PI 26.4', new Date(2026, 10, 30, 9, 5))
  assert.equal(name, 'PI-Review-Testing-PI-26.4-2026-11-30-0905')
  assert.ok(!/^PI-Review-Meeting-/.test(name))
  assert.match(notInGit, /not saved to Git/)
})

test('PRT-01, PRT-21: the menu area — Tool Owner, Admin and Scrum Master by default; the page never writes the real meeting’s files (TC-PRT-11)', () => {
  assert.deepEqual(areas.find((area) => area.key === 'pitesting'), { key: 'pitesting', label: 'PI Review Testing (preview)', since: 15 })
  const policy = defaultPolicy()
  assert.deepEqual(Object.entries(policy.roles).filter(([, rights]) => rights.areas.includes('pitesting')).map(([role]) => role), ['Tool Owner', 'Admin', 'Scrum Master'])
  const v14 = JSON.parse(serializeAccess(policy)); v14.permissions = 14
  for (const rights of Object.values(v14.roles)) rights.areas = rights.areas.filter((area) => area !== 'pitesting')
  delete v14.roles.Admin
  const read = parseAccess(JSON.stringify(v14))
  assert.deepEqual(Object.entries(read.roles).filter(([, rights]) => rights.areas.includes('pitesting')).map(([role]) => role), ['Tool Owner', 'Scrum Master'], 'a role the file does not list gets nothing')
  read.roles['Scrum Master'].areas = read.roles['Scrum Master'].areas.filter((area) => area !== 'pitesting')
  assert.ok(!parseAccess(serializeAccess(read)).roles['Scrum Master'].areas.includes('pitesting'))
  const insights = pages.filter((page) => page.group === 'Data Insights').map((page) => page.id)
  assert.equal(insights[insights.indexOf('pireview') + 1], 'pitesting')
  // PRT-21: the page builds the meeting from its exported functions and writes only its own file — never a saved meeting,
  // the real arrangement.json, the records or Azure DevOps.
  const page = readFileSync(new URL('../src/pages/PiReviewTestingPage.tsx', import.meta.url), 'utf8'), pure = readFileSync(new URL('../src/piReviewTesting.ts', import.meta.url), 'utf8')
  for (const write of ['writeMeeting', 'writeMeetingArrangement', 'readMeetingArrangement', 'saveDeckArrangementTo', 'arrangementPath', 'meetingPath', 'writeRecords', 'writeRisks', 'piReviewGit', 'usePiMeeting', 'addComment', 'requestAzure']) assert.ok(!page.includes(write) && !pure.includes(write), write)
  assert.equal((page.match(/writeTextFile\(/g) ?? []).length, 1, 'one write: the file of the PI')
  assert.match(page, /siblingConfig\(git\.config, notesPath\(/)
  // PRT-15: the one extension point of the meeting modules is additive (an optional field, none by default).
  const meeting = readFileSync(new URL('../src/piMeeting.ts', import.meta.url), 'utf8')
  assert.match(meeting, /export interface Meeting \{ extra\?: readonly ExtraSlide\[\];/)
})

test('PRT-12: a draft typed before the file was read is merged onto it, never saved over it (TC-PRT-13)', async () => {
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
  // The page holds the draft with the notes it was typed on, and saves what is shown.
  const page = readFileSync(new URL('../src/pages/PiReviewTestingPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /setDraft\(\{ notes: next\(notes\), from: base \}\)/)
  assert.match(page, /const notes = mine \? draftNotes\(mine, base\) : base/)
})

// KB-284 (M10-015): the overview shows loading or why the file is not read — never "No action written yet." for it.
test('PRT-20: the overview says loading, or why the file of the PI is not read, until it is read (TC-PRT-15)', () => {
  assert.deepEqual(notesReadNote({ isSample: false, connected: true, loaded: false }), { loading: true, text: 'Loading the file of this PI from Git…' })
  assert.equal(notesReadNote({ isSample: false, connected: true, loaded: true }), null)
  const noGit = notesReadNote({ isSample: false, connected: false, loaded: false })
  assert.equal(noGit.loading, false)
  assert.match(noGit.text, /^Git storage is not connected: the file of this PI is not read/)
  const sample = notesReadNote({ isSample: true, connected: true, loaded: false })
  assert.equal(sample.loading, false)
  assert.match(sample.text, /^Synthetic sample data is loaded: the file of this PI is not read/)
  assert.notEqual(sample.text, noActionYet)
})
