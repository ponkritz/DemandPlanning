import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewModeOf, reviewModes, reviewSplit, showOfValue } from '../src/piReview.ts'
import { builtInFields, builtInFormSetup, fieldDrafts, fieldsOf, optionShows, parsePiFormSetup, rekeyShows, serializePiFormSetup, setupProblems, showProblems } from '../src/piReviewSetup.ts'
import { formSetupProblems } from '../src/piReviewPost.ts'
import { sameReviewText } from '../src/piReviewBulk.ts'
import { meetingCounts, meetingFeatures, meetingSlides, topicSlides } from '../src/piMeeting.ts'
import { deckPlan, featureValues } from '../src/piMeetingPptx.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'

// PIR-194, PIR-195 (TC-PIR-260…TC-PIR-264): the editable values of "Advise to discuss the Feature during the Review
// meeting", what each means for the PI Review Meeting, and the Feature slide that shows only that part. Synthetic data
// only: a quality team "Example Quality Org", generated Features and reviews.
const advice = (setup = builtInFormSetup()) => setup.fields.find((field) => field.id === 'review')
const start = '2026-09-01'
const headed = (mode, { learnings = '- calibrate first', struggles = '- vendor late', remarks = '' } = {}) => `Feature Review for PI 26.4\nLearnings of PI 26.4:\n${learnings}\nStruggles of PI 26.4:\n${struggles}\nWhether the feature needs to be shifted to PI 27.1 : No\nAdvise to discuss the Feature during the Review meeting : ${mode}${remarks ? `\nAdditional Remarks:\n${remarks}` : ''}`
const item = (id, title, assignedTo = 'Rita Gomez') => ({ key: `example/project/${id}`, id, organization: 'example', project: 'project', title, workItemType: 'Feature', state: 'Active', assignedTo, areaPath: 'Quality', iterationPath: 'Quality\\PI 26.4', parentId: 100 })
const tools = { ...item(100, 'Tools'), workItemType: 'Epic' }
const done = (text) => ({ state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', authorEmail: 'rita.gomez@example.com', text }], capped: false, readAt: '2026-11-26T10:00:00Z' })
// One Feature per value, each with its own review.
function meetingOf(modes, setup = builtInFormSetup()) {
  const rows = modes.map((_, at) => ({ item: item(301 + at, `Feature ${301 + at}`), epic: tools }))
  const discussions = Object.fromEntries(modes.map((mode, at) => [`example/project/${301 + at}`, done(headed(mode, { remarks: '- ask the lab' }))]))
  const features = meetingFeatures(rows, (key) => discussions[key], setup, start, 'PI 26.4')
  // PIR-203: Sections per person are hidden by default; these tests are about the Feature slides, so the setup shows them.
  return { pi: 'PI 26.4', builtAt: '30 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start, features, settings: { ...defaultMeetingSettings(), hiddenSlides: [] } }
}
const featureSlide = (meeting, id) => meetingSlides(meeting).find((slide) => slide.title.startsWith(`#${id} `))

test('PIR-194: the four default values of the advice, each with what it shows in the meeting; an old “Offline Review” reads as Review Offline (TC-PIR-260)', () => {
  assert.deepEqual(reviewModes, ['Review Offline', 'Discuss Learnings in Review Meeting', 'Discuss Struggles in Review Meeting', 'Discuss during Meeting'])
  const field = advice()
  assert.deepEqual(field.options, [...reviewModes], 'the built-in form offers the four values')
  assert.equal(field.defaultValue, '', 'still no default (UI-STANDARDS §12)')
  assert.deepEqual(field.shows, { 'Review Offline': 'none', 'Discuss Learnings in Review Meeting': 'learnings', 'Discuss Struggles in Review Meeting': 'struggles', 'Discuss during Meeting': 'both' })
  // Read from the words when the setup says nothing: the team's earlier answers keep working.
  assert.deepEqual(['Offline Review', 'offline', 'No', 'Review Offline', 'reviewed offline', 'Discuss Learnings in Review Meeting', 'discuss the learnings', 'Discuss Struggles in Review Meeting', 'Discuss during Meeting', 'Discuss both during Review Meeting', 'Discuss learnings and struggles', 'yes', 'maybe'].map(reviewModeOf),
    ['Review Offline', 'Review Offline', 'Review Offline', 'Review Offline', 'Review Offline', 'Discuss Learnings in Review Meeting', 'Discuss Learnings in Review Meeting', 'Discuss Struggles in Review Meeting', 'Discuss during Meeting', 'Discuss during Meeting', 'Discuss during Meeting', 'Discuss during Meeting', undefined])
  // A review written before keeps its column value: "Discuss during Meeting" unchanged, "Offline Review" as Review Offline.
  const kept = reviewSplit(headed('Discuss during Meeting'), builtInFormSetup())
  assert.deepEqual([kept.review, kept.reviewMode, kept.reviewShow], ['Discuss during Meeting', 'Discuss during Meeting', 'both'])
  const old = reviewSplit(headed('Offline Review'), builtInFormSetup())
  assert.deepEqual([old.review, old.reviewMode, old.reviewShow], ['Offline Review', 'Review Offline', 'none'])
  // PIR-84: a bulk row left as it was is not rewritten only because the value is now called Review Offline.
  assert.ok(sameReviewText('<p>Advise to discuss the Feature during the Review meeting : Review Offline</p>', 'Advise to discuss the Feature during the Review meeting : Offline Review'))
  assert.ok(!sameReviewText('<p>Advise to discuss the Feature during the Review meeting : Discuss during Meeting</p>', 'Advise to discuss the Feature during the Review meeting : Offline Review'))
})

test('PIR-194: the values are edited like any choice — renamed, added, removed, reordered — and each keeps its meaning; the file holds the meanings, an older file still reads (TC-PIR-261)', () => {
  const setup = builtInFormSetup()
  const field = advice(setup)
  // Renamed in place: the same list but for one value keeps the meaning; reordered or removed: kept by value.
  const renamed = ['Review Offline', 'Learnings only in the meeting', 'Discuss Struggles in Review Meeting', 'Discuss during Meeting']
  assert.equal(rekeyShows(field.options, renamed, field.shows)['Learnings only in the meeting'], 'learnings')
  assert.deepEqual(rekeyShows(field.options, [...field.options].reverse(), field.shows), field.shows)
  assert.deepEqual(Object.keys(rekeyShows(field.options, field.options.slice(1), field.shows)), field.options.slice(1))
  // A team's own value with its own meaning: saved, read back, and used by the split (its text kept as written).
  const changed = { ...setup, fields: setup.fields.map((entry) => entry.id === 'review' ? { ...entry, options: [...renamed, 'Discuss with the PO'], shows: { ...rekeyShows(field.options, renamed, field.shows), 'Discuss with the PO': 'none' } } : entry) }
  assert.deepEqual(setupProblems(changed), [])
  assert.deepEqual(formSetupProblems(changed), [], 'each value is read back as written')
  const read = parsePiFormSetup(serializePiFormSetup(changed))
  assert.deepEqual(advice(read).shows, advice(changed).shows)
  assert.match(serializePiFormSetup(changed), /"shows": \{\n\s+"Review Offline": "none",\n\s+"Learnings only in the meeting": "learnings"/)
  const po = reviewSplit(headed('Discuss with the PO'), read)
  assert.deepEqual([po.reviewMode, po.reviewShow], [undefined, 'none'], 'its meaning wins over its words; its text is shown as written')
  assert.equal(reviewSplit(headed('Learnings only in the meeting'), read).reviewShow, 'learnings')
  // The editor's round trip keeps the meanings; a value whose meaning is neither set nor in its words must be chosen.
  assert.deepEqual(fieldsOf(fieldDrafts(read.fields), Object.fromEntries(read.fields.map((entry) => [entry.id, { heading: entry.heading, defaultValue: entry.defaultValue }])), advice(read).shows), read.fields)
  assert.deepEqual(showProblems({ ...advice(read), options: [...advice(read).options, 'Later'] }), ['Advise to discuss the Feature during the Review meeting?: choose what “Later” shows in the PI Review Meeting.'])
  assert.deepEqual(showProblems(advice(read)), [])
  // The file is read strictly: meanings only on the advice, each for one of its values and a known meaning.
  const bad = (change) => setupProblems({ ...setup, fields: setup.fields.map((entry) => change(entry)) }).join(' ')
  assert.match(bad((entry) => entry.id === 'remarks' ? { ...entry, shows: { x: 'none' } } : entry), /only the Review meeting advice says what its values show/)
  assert.match(bad((entry) => entry.id === 'review' ? { ...entry, shows: { ...entry.shows, Gone: 'none' } } : entry), /“Gone” has a meaning in the meeting but is not one of its options/)
  assert.match(bad((entry) => entry.id === 'review' ? { ...entry, shows: { ...entry.shows, 'Review Offline': 'hidden' } } : entry), /no valid meaning/)
  // A file saved before (the two old values, no meanings) is still read, its values read from their words.
  const older = parsePiFormSetup(JSON.stringify({ schema: 1, kind: 'pi-review-form', fields: builtInFields().map((entry) => entry.id === 'review' ? { ...entry, options: ['Discuss during Meeting', 'Offline Review'], shows: undefined } : entry) }))
  assert.deepEqual(optionShows(advice(older)), { 'Discuss during Meeting': 'both', 'Offline Review': 'none' })
  assert.equal(showOfValue(advice(older), 'Offline Review'), 'none')
})

test('PIR-195: the Feature slide shows only the part its advice names — Learnings, Struggles, both; Review Offline has no Feature slide and is listed on the divider (TC-PIR-262)', () => {
  const meeting = meetingOf(['Discuss Learnings in Review Meeting', 'Discuss Struggles in Review Meeting', 'Discuss during Meeting', 'Review Offline'])
  const [learnings, struggles, both] = [301, 302, 303].map((id) => featureSlide(meeting, id).body)
  assert.match(learnings, /<h3>Learnings<\/h3><p[^>]*>calibrate first<\/p>/)
  assert.doesNotMatch(learnings, /Struggles|vendor late/, 'Discuss Learnings: only the Learnings')
  assert.match(struggles, /<h3>Struggles<\/h3><p[^>]*>vendor late<\/p>/)
  assert.doesNotMatch(struggles, /Learnings|calibrate first/, 'Discuss Struggles: only the Struggles')
  assert.match(both, /<h3>Learnings<\/h3><p[^>]*>calibrate first<\/p>[\s\S]*<h3>Struggles<\/h3><p[^>]*>vendor late<\/p>/, 'Discuss during Meeting: both, as before')
  assert.equal(featureSlide(meeting, 304), undefined, 'Review Offline: no Feature slide')
  const divider = meetingSlides(meeting).find((slide) => slide.kind === 'team' && slide.title === 'Rita Gomez')
  assert.match(divider.body, /Reviewed offline \(no Feature slide\): #304 Feature 304/)
  assert.match(divider.body, /Discuss during Meeting<\/[^>]+>[\s\S]*?>3</, 'the three values that show a part count as discussed')
  // The counts: a value that shows the Learnings or the Struggles is discussed in the meeting; Review Offline is offline.
  const counts = meetingCounts(meeting.features)
  assert.deepEqual([counts.discuss, counts.offline, counts.noMode], [3, 1, 0])
  assert.ok(meetingSlides(meeting).every((slide) => slide.kind !== 'reviewed'), 'every reviewed Feature with a slide here is discussed')
  // The eyebrows count the discussed Features of the person.
  assert.deepEqual([301, 302, 303].map((id) => featureSlide(meeting, id).eyebrow), ['DISCUSS DURING MEETING · 1 OF 3', 'DISCUSS DURING MEETING · 2 OF 3', 'DISCUSS DURING MEETING · 3 OF 3'])
})

test('PIR-195: the template pages and the .pptx follow the same rule — {Learnings} / {Struggles} empty when not shown, no Feature slide for Review Offline; Topics only the advice meaning Discuss during Meeting (TC-PIR-263)', () => {
  const meeting = meetingOf(['Discuss Learnings in Review Meeting', 'Discuss Struggles in Review Meeting', 'Discuss during Meeting', 'Review Offline'])
  const plan = deckPlan(meeting).filter((entry) => entry.from === 'feature')
  assert.deepEqual(plan.map((entry) => entry.values.FeatureId), ['301', '302', '303'], 'Review Offline: no Feature slide in the .pptx nor in the HTML deck’s template pages (the same plan)')
  // The Feature reviewed offline is listed on its person's divider there too ({ReviewedOffline}, slide 2).
  assert.equal(deckPlan(meeting).find((entry) => entry.from === 'group').values.ReviewedOffline, 'Reviewed offline (no Feature slide): #304 Feature 304')
  const values = (id) => featureValues(meeting, meeting.features.find((feature) => feature.id === id))
  assert.deepEqual([values(301).Learnings, values(301).Struggles], ['calibrate first', ''])
  assert.deepEqual([values(302).Learnings, values(302).Struggles], ['', 'vendor late'])
  assert.deepEqual([values(303).Learnings, values(303).Struggles], ['calibrate first', 'vendor late'])
  assert.equal(values(301).ReviewMode, 'Discuss Learnings in Review Meeting')
  // The members' Story reviews follow the Feature's advice too.
  const withStory = { ...meeting.features[0], storyReviews: [{ storyId: 401, storyTitle: 'Rig drivers', author: 'Ken Ito', date: '1 Nov 2026', from: 'Headings', learnings: 'Driver docs help', struggles: 'Late parts', remarks: '' }] }
  const story = featureValues(meeting, withStory)
  assert.match(story.Learnings, /Story review · Ken Ito · #401 Rig drivers\nDriver docs help/)
  assert.equal(story.Struggles, '')
  // Topics for discussion (PIR-246, changed 16 Dec 2026 by PIR-281): the values that show the Learnings, the Struggles or
  // both — each Feature's Learnings only when its advice shows them, its Struggles likewise; not Review Offline; no
  // Additional Remarks.
  const topics = topicSlides(meeting)
  assert.equal(topics.length, 1)
  assert.deepEqual([...topics[0].body.matchAll(/<tr(?: class="([\w-]+)")?><td><div class="c l\d">([^<]*)<\/div><\/td><td><div class="c l\d">([^<]*)</g)].map((found) => `${found[1] ?? 'remark'}: ${found[2]} (${found[3]})`), [
    'tone-learnings: calibrate first (#301 Feature 301, #303 Feature 303)', 'tone-struggles: vendor late (#302 Feature 302, #303 Feature 303)',
  ])
})

test('PIR-195: reviews written before stay as they were — “Discuss during Meeting” keeps its slide with both parts; a value without a meaning keeps its slide and is not counted (TC-PIR-264)', () => {
  const meeting = meetingOf(['Discuss during Meeting', 'Later'])
  const old = featureSlide(meeting, 301)
  assert.equal(old.eyebrow, 'DISCUSS DURING MEETING · 1 OF 1')
  assert.match(old.body, /<h3>Learnings<\/h3><p[^>]*>calibrate first<\/p>[\s\S]*<h3>Struggles<\/h3><p[^>]*>vendor late<\/p>[\s\S]*<dt>Review meeting<\/dt><dd[^>]*>Discuss during Meeting<\/dd>/)
  const other = featureSlide(meeting, 302)
  assert.match(other.eyebrow, /^REVIEWED · TOOLS · 1 OF 1$/)
  assert.match(other.body, /<h3>Learnings<\/h3>[\s\S]*<h3>Struggles<\/h3>/, 'not given: both parts, as before')
  const counts = meetingCounts(meeting.features)
  assert.deepEqual([counts.discuss, counts.offline, counts.noMode], [1, 0, 1])
  // A team's file with the two old values: "Offline Review" now has no Feature slide; "Discuss during Meeting" as before.
  const older = parsePiFormSetup(JSON.stringify({ schema: 1, kind: 'pi-review-form', fields: builtInFields().map((entry) => entry.id === 'review' ? { ...entry, options: ['Discuss during Meeting', 'Offline Review'], shows: undefined } : entry) }))
  const teamDeck = meetingOf(['Discuss during Meeting', 'Offline Review'], older)
  assert.ok(featureSlide(teamDeck, 301))
  assert.equal(featureSlide(teamDeck, 302), undefined)
  assert.equal(teamDeck.features[1].review.mode, 'Review Offline')
})
