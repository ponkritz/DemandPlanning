import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareMeeting } from '../src/piMeetingPrepare.ts'
import { meetingSlides } from '../src/piMeeting.ts'
import { deckPlan } from '../src/piMeetingPptx.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { setDiscussion } from '../src/piReview.ts'
import { buildReviewComment } from '../src/piReviewPost.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { myPresentation, myPresentationFile, myPresentationLabel, presentationBlock, presentationRule } from '../src/piMyPresentation.ts'
import { migrateMyPiReviewView, myPiReviewColumnOrder, myPiReviewColumnsMark, myPiReviewDefaultColumns, myPiReviewHidden, myPiReviewTable, piReviewColumnOrder, withNewColumnsHidden } from '../src/piReviewColumnSet.ts'
import { readOwnView, writeOwnView } from '../src/tableViews.ts'

// PIR-408…PIR-410 (TC-PIR-408…TC-PIR-410): My PI Review offers every column of PI Review with its own columns as the
// default; Preview My PI Presentation always gives a slide per reviewed Feature with both Learnings and Struggles; who may
// preview, download and export. Synthetic data only: PI 26.4, Rita's Features 301…304 (Epic Tools #100), one per advice.

test('TC-PIR-408: My PI Review offers the columns of PI Review in its order (its own review columns in place of Date and Time of Comment); the columns of before stay the default; a view saved before keeps the columns it shows', () => {
  assert.deepEqual(myPiReviewColumnOrder, piReviewColumnOrder.flatMap((id) => id === 'latest-date' ? ['status', 'date'] : [id]))
  assert.deepEqual(myPiReviewColumnOrder.filter((id) => !myPiReviewHidden(id, false)), [...myPiReviewDefaultColumns])
  assert.deepEqual(myPiReviewColumnOrder.filter((id) => !myPiReviewHidden(id, true)), ['id', 'title', 'epic', 'state', 'assigned', 'status', 'date', 'move', 'review-mode', 'actions'])
  // A field added in the form setup is offered, hidden.
  assert.equal(myPiReviewHidden('field-risk', false), true)
  const all = [...myPiReviewColumnOrder, 'field-risk']
  // A saved view that hides a column: the new columns are added to its hidden list once.
  assert.deepEqual(withNewColumnsHidden({ hidden: ['review-mode'], widths: { title: 300 } }, all, false), { hidden: ['review-mode', 'epic', 'epic-id', 'product-owner', 'assigned', 'target', 'iteration', 'comments', 'latest-comment', 'struggles', 'learnings', 'remarks', 'old-format', 'reviewed-pi', 'split-from', 'field-risk'], widths: { title: 300 } })
  // In My Epics (as Product Owner) Epic and Assigned to existed and were shown: they stay shown.
  assert.ok(!withNewColumnsHidden({ hidden: [] }, all, true).hidden.includes('epic'))
  // A view that hides nothing (only widths) uses the defaults, which hide the new columns already.
  const widthsOnly = { widths: { title: 300 } }
  assert.equal(withNewColumnsHidden(widthsOnly, all, false), widthsOnly)
  // The migration runs once (a mark in this browser): a column ticked on later stays shown.
  const map = new Map(), storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) }
  writeOwnView(myPiReviewTable, { hidden: ['move'] }, storage)
  migrateMyPiReviewView(all, false, storage)
  assert.ok(readOwnView(myPiReviewTable, storage).hidden.includes('struggles'))
  assert.equal(map.get(myPiReviewColumnsMark), '1')
  writeOwnView(myPiReviewTable, { hidden: ['move'] }, storage)
  migrateMyPiReviewView(all, false, storage)
  assert.deepEqual(readOwnView(myPiReviewTable, storage).hidden, ['move'])
})

const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '', state: 'Active', createdDate: '2026-08-01T00:00:00Z' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, iterationPath: 'p', assignedTo: '', ...extra })
const tools = wi(100, 'Epic', 'Tools')
const feature = (id) => wi(id, 'Feature', `Feature ${id}`, { parentId: 100, iterationPath: 'p\\PI 26.4', assignedTo: 'Rita Gomez', assignedToEmail: 'rita.gomez@example.com' })
const modes = { 301: 'Review Offline', 302: 'Discuss Learnings in Review Meeting', 303: 'Discuss Struggles in Review Meeting', 304: 'Discuss during Meeting' }
const rows = Object.keys(modes).map((id) => ({ item: feature(Number(id)), epic: tools }))
for (const [id, mode] of Object.entries(modes)) setDiscussion(`o/p/${id}`, { state: 'done', capped: false, readAt: '2026-11-26T10:00:00Z', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', text: buildReviewComment({ learnings: `learned ${id}`, struggles: `struggled ${id}`, move: 'No', moveReason: '', movePi: 'PI 27.1', remarks: '', reviewedPi: 'PI 26.4', mode }) }] })
// The team's setup hides the Sections per person and the Learnings and Struggles per person; Conduct hid Rita's section.
const setup = { ...builtInFormSetup(), meeting: { ...defaultMeetingSettings(), hiddenSlides: ['team', 'person-themes', 'summary'] } }
const scope = { full: false, email: 'rita.gomez@example.com', name: 'Rita Gomez', epics: [] }
const build = async () => (await prepareMeeting({ pi: 'p\\PI 26.4', rows, setup, start: '2026-09-01', config: null, pat: '', readBlocked: '', viewer: { env: { name: 'Rita Gomez' } }, scope }, true, new Date('2026-11-26T10:00:00Z')).prepare(() => {})).meeting
const text = (slides) => slides.map((slide) => `${slide.eyebrow} ${slide.title} ${slide.body}`).join('\n')

test('TC-PIR-409: Preview My PI Presentation gives a slide per reviewed Feature with its Learnings and Struggles and the person’s Learnings and Struggles, whatever the setup, the Conduct arrangement or the advice of the review', async () => {
  assert.equal(myPresentationLabel, 'Preview My PI Presentation')
  const meeting = await build()
  const arranged = { ...meeting, arrangement: { sections: [], items: {}, hidden: ['person:rita gomez', 'kind:person-themes'], shown: [] } }
  // As Open PI Meeting builds it with this setup: no Feature slide at all.
  assert.equal(meetingSlides(arranged).filter((slide) => /^#30\d /.test(slide.title)).length, 0)
  const preview = myPresentation(arranged)
  const slides = meetingSlides(preview)
  for (const id of Object.keys(modes)) {
    const own = slides.filter((slide) => slide.title === `#${id} Feature ${id}`)
    assert.equal(own.length >= 1, true, `a slide for #${id}`)
    assert.ok(text(own).includes(`learned ${id}`) && text(own).includes(`struggled ${id}`), `#${id} shows both: ${text(own)}`)
  }
  // The person's Learnings and Struggles, and no "reviewed offline (no Feature slide)" line on the divider.
  const themes = slides.filter((slide) => slide.kind === 'person-themes')
  assert.ok(themes.length && text(themes).includes('learned 301') && text(themes).includes('struggled 304'), text(themes))
  assert.ok(!text(slides).includes('Reviewed offline (no Feature slide)'))
  // The setup's other choices stay (a scoped Review has no Summary anyway); the meeting builds set no everyFeature.
  assert.equal(meeting.everyFeature, undefined)
  // The .pptx plan of the preview: the same Feature slides, each with its Learnings and Struggles.
  const plan = deckPlan(preview).filter((slide) => slide.from === 'feature')
  assert.deepEqual(plan.map((slide) => slide.values.FeatureId).sort(), ['301', '302', '303', '304'])
  for (const slide of plan) assert.ok(slide.values.Learnings && slide.values.Struggles, `#${slide.values.FeatureId}: ${slide.values.Learnings} / ${slide.values.Struggles}`)
})

test('TC-PIR-410: preview, download and Export only on one’s own list or for the Product Owner of the Epics of all the Features listed; the copy’s file name names the PI and the person', () => {
  assert.equal(presentationBlock({ other: '', viewerEpics: [], epicIds: [100, undefined] }), '')
  assert.equal(presentationBlock({ other: 'Ken Ito', viewerEpics: [100, 110], epicIds: [100, 110] }), '')
  const why = presentationBlock({ other: 'Ken Ito', viewerEpics: [100], epicIds: [100, 110] })
  assert.equal(why, `This is Ken Ito’s list. ${presentationRule}`)
  assert.ok(presentationBlock({ other: 'Ken Ito', viewerEpics: [100], epicIds: [100, undefined] }))
  assert.ok(presentationBlock({ other: 'Ken Ito', viewerEpics: [], epicIds: [] }))
  assert.equal(myPresentationFile('PI 26.4', 'Rita Gómez', new Date(2026, 11, 18, 14, 30), 'pptx'), 'My-PI-Presentation-PI-26.4-Rita-Gomez-2026-12-18-1430.pptx')
})
