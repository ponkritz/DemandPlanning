import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildMonthlyPack, defaultPackSetup, emptyNotes, maxBoxText, maxKpiText, parsePackNotes, packSlides, yoyLine } from '../src/monthlyPack.ts'
import { fitScale, tooLong, withAutofit } from '../src/pptxTemplate.ts'
import { normalizeXml } from '../src/ooxmlNormalize.ts'
import { buildMeetingPptx, checkDeckTemplate, commonValues, hasOwnFooter } from '../src/piMeetingPptx.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { myReviewOf, reviewFormFrom } from '../src/piReviewPost.ts'
import { runBulkReview } from '../src/piReviewBulk.ts'
import { showOfValue } from '../src/piReview.ts'
import { reviewStatusOf } from '../src/piReviewReminder.ts'
import { unzip, zip } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'

// Edge cases of the Monthly pack, PI Review and the meeting deck. Synthetic data only.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const decoder = new TextDecoder()
const headed = 'Feature Review for PI 26.4\nLearnings: book the rig early\nMove to next PI: No'
const period = { pi: 'Q\\PI 26.4' }

test('PCK-05: the yearly change says how many months of last year have figures, and that the month is not over', () => {
  const streams = { '2026-02': [{ name: 'DP', releases: ['A'], supported: 4 }], '2025-02': [{ name: 'DP', releases: ['B'], supported: 2 }] }
  const input = { month: '2026-02', setup: defaultPackSetup, notes: emptyNotes('2026-02'), items: [], streamsOf: (month) => streams[month] ?? [], utilization: { month: null, ytd: null, qeMonth: null }, timeZone: 'UTC' }
  assert.match(yoyLine(buildMonthlyPack(input)), /last year has figures for 1 of 2 months/)
  assert.match(JSON.stringify(packSlides(buildMonthlyPack({ ...input, running: true }))), /month in progress/)
})

test('PCK-10: a box and a KPI value have the same limit on the page and in the reader', () => {
  const kept = parsePackNotes(JSON.stringify({ schema: 1, month: '2026-02', text: { focusAreas: 'x'.repeat(maxBoxText) }, kpiValues: { teds: '9'.repeat(maxKpiText) } }))
  assert.equal(kept.text.focusAreas.length, maxBoxText); assert.equal(kept.kpiValues.teds.length, maxKpiText)
  assert.match(read('src/components/MonthlyPackPanel.tsx'), /maxLength=\{maxKpiText\}/)
})

test('PCK-08: text that does not fit at the smallest size is reported, and the fit stands before the 3-D parts of a box', () => {
  const long = Array.from({ length: 200 }, () => 'a long line of text that needs room in the box')
  assert.equal(fitScale(long, 1_000_000, 300_000, 1000), 0.3); assert.equal(tooLong(long, 1_000_000, 300_000, 1000), true)
  assert.equal(tooLong(['short'], 1_000_000, 300_000, 1000), false)
  assert.match(withAutofit('<a:bodyPr wrap="square"><a:prstTxWarp prst="textNoShape"/><a:noAutofit/><a:scene3d/><a:extLst/></a:bodyPr>', 1), /<a:prstTxWarp prst="textNoShape"\/><a:normAutofit\/><a:scene3d\/><a:extLst\/>/)
})

test('PIR-110: a template with a slide that is not well formed, or with a slide without a layout, is refused', async () => {
  const change = async (path, by) => { const files = await unzip(syntheticDeckTemplate()); files.set(path, new TextEncoder().encode(by(decoder.decode(files.get(path))))); return zip([...files].map(([name, data]) => [name, decoder.decode(data)])) }
  assert.deepEqual((await checkDeckTemplate(syntheticDeckTemplate(), 'deck.pptx')).problems, [])
  const names = [...(await unzip(syntheticDeckTemplate())).keys()], slide = names.find((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
  assert.match((await checkDeckTemplate(await change(slide, (xml) => xml.replace('</p:spTree>', '<p:sp>'.repeat(50))), 'deck.pptx')).problems.join(' '), /not well formed/)
  const rels = slide.replace('slides/', 'slides/_rels/') + '.rels'
  assert.match((await checkDeckTemplate(await change(rels, (xml) => xml.replace(/<Relationship\b[^>]*slideLayout"[^>]*>/, '')), 'deck.pptx')).problems.join(' '), /has no layout/)
})

test('PIR-190: true and false are read as 1 and 0 in every template', () => {
  assert.match(normalizeXml('<a:tbl xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:tblPr firstRow="true" bandRow="false"/></a:tbl>').xml, /firstRow="1" bandRow="0"/)
})

test('PIR-169: only a slide number counts as the footer of a template slide, also when it is split over runs', () => {
  const runs = (...parts) => `<p:sp><p:txBody><a:p>${parts.map((part) => `<a:r><a:t>${part}</a:t></a:r>`).join('')}</a:p></p:txBody></p:sp>`
  assert.equal(hasOwnFooter(runs('{Slide', 'No}')), true); assert.equal(hasOwnFooter(runs('{OrgName}')), false)
  assert.equal(hasOwnFooter('<p:nvPr><p:ph type="sldNum"/></p:nvPr>'), true)
})

const meeting = (extra = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026', builtBy: 'Rita Gomez', start: '2026-09-01', features: [], settings: { ...defaultMeetingSettings(), author: 'Rita Gomez <rita@corp.example>' }, ...extra })
test('PIR-61: an email address typed in the Author does not reach the PowerPoint slides', async () => {
  assert.doesNotMatch(Object.values(commonValues(meeting(), 1, 3)).join(' '), /@corp/)
  const files = await unzip((await buildMeetingPptx(meeting())).bytes)
  assert.ok(![...files].some(([name, data]) => name.endsWith('.xml') && decoder.decode(data).includes('@corp')))
})

test('PIR-116: the points of a line chart are written as a table on the PowerPoint slide', async () => {
  const { nativeSlideXml } = await import('../src/piMeetingPptx.ts')
  const body = '<div class="side-by-side"><div class="side-chart"><figure class="chart"><svg><circle><title>Oct 2026: 120 h</title></circle><circle><title>Nov 2026: 80 h</title></circle></svg></figure></div><div class="side-table"><p class="muted">No spike in this PI.</p></div></div><p class="note">Epics by Epic ID; click a column header to re-sort.</p>'
  const xml = nativeSlideXml({ title: 'Hours', eyebrow: 'TRENDS', body, kind: 'trends' }, { ex: 9525, ey: 9525, ef: 1, footerPh: {} }, {}, { slideNo: 1, slideCount: 2, org: '', centre: '' }).xml
  for (const text of ['Oct 2026', '120 h', 'Nov 2026', '80 h', 'No spike in this PI.', 'Epics by Epic ID.']) assert.ok(xml.includes(text), text)
})

test('PIR-17: my review is found by my email first, so a person with the same name does not count', () => {
  const comment = { id: 1, author: 'Rita Gomez', authorEmail: 'rita.two@example.com', text: headed, date: '2026-11-20T10:00:00Z' }
  const entry = { state: 'done', comments: [comment], capped: false, readAt: '' }
  assert.equal(myReviewOf([comment], { email: 'rita.gomez@example.com', name: 'Rita Gomez' }), undefined)
  assert.equal(reviewStatusOf(entry, { email: 'rita.gomez@example.com', name: 'Rita Gomez' }, period).state, 'none')
  assert.equal(reviewStatusOf(entry, { email: 'rita.two@example.com', name: 'Gomez, Rita' }, period).state, 'reviewed')
})

const item = { id: 201, key: 'azure:201', title: 'Feature 201', assignedTo: '', state: 'Active' }
const writes = (now) => { const done = []; return { done, ownNow: async () => now, post: async () => { done.push('post') }, edit: async () => { done.push('edit') }, reread: async () => undefined } }
const only = async (target, now, text = '<div>new</div>') => { const kept = writes(now), out = await runBulkReview([{ target: { item, ...target }, form: {}, text }], kept); return { ...out[0], done: kept.done } }
test('PIR-37: a review edited elsewhere is not overwritten, and one that is there already with the same text counts as posted', async () => {
  const edited = await only({ replace: { commentId: 5, date: '', text: 'old' } }, { id: 5, text: 'changed by another tab' })
  assert.equal(edited.result, 'failed'); assert.match(edited.reason, /was edited in Azure DevOps/); assert.deepEqual(edited.done, [])
  assert.equal((await only({ replace: { commentId: 5, date: '', text: 'old' } }, { id: 5, text: 'old' })).result, 'replaced')
  const there = await only({}, { id: 9, text: 'new' })
  assert.equal(there.result, 'posted'); assert.deepEqual(there.done, [], 'no second comment')
})

test('PIR-34: an edit reads the comment again first, and a write without an answer is checked before anything else is offered', () => {
  const writer = read('src/piReviewWriter.ts'), form = read('src/pages/PiReviewForm.tsx')
  assert.match(writer, /now\.text !== current\.editing!\.text\) throw new Error\('This review was edited in Azure DevOps/)
  assert.match(writer, /throw new UnsureWrite\(/)
  assert.match(form, /editing\?\.failed && !editing\.unsure && onPostNew/)
})

test('PIR-13: a review without a Move answer starts with the default of the form setup', () => {
  const setup = { schema: 1, kind: 'x', fields: [{ id: 'move', label: 'Move', heading: 'Move to {PI}', type: 'dropdown', options: ['Yes', 'No'], required: true, defaultValue: 'Yes', help: '' }] }
  assert.equal(reviewFormFrom({ from: 'Headings', learnings: 'x' }, 'PI 27.1', setup).move, 'Yes')
  assert.equal(reviewFormFrom({ from: 'Headings', moveValue: 'No' }, 'PI 27.1', setup).move, 'No')
})

test('PIR-194: an advice value named like a part of the language has no meaning of its own', () => {
  assert.equal(showOfValue({ options: ['constructor'], shows: {} }, 'constructor'), undefined)
  assert.equal(showOfValue({ options: ['constructor'], shows: { constructor: 'none' } }, 'constructor'), 'none')
})

test('PIR-19: the form kept in the browser belongs to one repository, and a late answer of another one is dropped', () => {
  const hook = read('src/usePiFormSetup.ts')
  assert.match(hook, /localStorage\.getItem\(scopeKey\) === scope/)
  assert.match(hook, /if \(wanted\.current !== scope\) return/)
  assert.match(hook, /const setup = file \?\? builtIn/)
})
