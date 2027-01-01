import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { reviewSplit } from '../src/piReview.ts'
import { reviewPageBlock } from '../src/piReviewPost.ts'
import { builtInFormSetup, mergePiFormText, parsePiFormSetup, serializePiFormSetup, withFormerHeadings } from '../src/piReviewSetup.ts'
import { piSpanOf } from '../src/piSpan.ts'
import { samePiName } from '../src/piNumber.ts'
import { featureTeams } from '../src/piMeetingTeam.ts'
import { meetingSlides } from '../src/piMeeting.ts'
import { epicReleaseFigures, epicReleaseSlides } from '../src/piMeetingEpicReleases.ts'
import { meetingReleaseInputs } from '../src/piMeetingSources.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { buildMeetingPptx, parseHtml, textOf } from '../src/piMeetingPptx.ts'
import { unzip } from '../src/xlsx.ts'

// TC-PIR-415…TC-PIR-419: a PI review keeps its text, and the PI Review Meeting never shows a part as the whole. Synthetic
// data only: PI 26.4, the Epic Tools (#100), Rita Gomez and Ken Ito.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
const risks = { id: 'f-risks', label: 'Open risks', heading: 'Open risks', type: 'longtext', options: [], required: false, defaultValue: '', help: '' }
const comment = 'Feature Review for PI 26.4\n\nLearnings:\nCalibrate first\n\nWhether the feature needs to be shifted to PI 26.5:\nNo\n\nOpen risks:\nVendor late'

test('TC-PIR-415: the heading of a removed or renamed field is kept — its text never moves to another field; the file keeps it over a save, a read and a merge', () => {
  const built = builtInFormSetup(), before = { ...built, fields: [...built.fields, risks] }
  assert.equal(reviewSplit(comment, before).extra?.['f-risks'], 'Vendor late')
  const after = withFormerHeadings(built, before)
  const split = reviewSplit(comment, after)
  assert.equal(split.struggles ?? '', '', 'not in Struggles')
  assert.equal(split.moveRest ?? '', '', '“Open” is not a reason of Move')
  assert.equal(split.learnings, 'Calibrate first')
  // Renamed: the older reviews are read into the same field.
  const renamed = withFormerHeadings({ ...built, fields: [...built.fields, { ...risks, label: 'Watch list', heading: 'Watch list' }] }, before)
  assert.equal(reviewSplit(comment, renamed).extra?.['f-risks'], 'Vendor late')
  // The file: written, read back, merged with another person's save; a heading in use is never a former one.
  assert.deepEqual(parsePiFormSetup(serializePiFormSetup(after)).former, [{ id: 'f-risks', heading: 'Open risks' }])
  assert.deepEqual(parsePiFormSetup(mergePiFormText(serializePiFormSetup(before), serializePiFormSetup(after), serializePiFormSetup(before), true)).former, [{ id: 'f-risks', heading: 'Open risks' }])
  assert.equal(withFormerHeadings(before, after).former, undefined)
  // A former heading that cannot be used is left out; the form is still read.
  const odd = { ...JSON.parse(serializePiFormSetup(after)), former: [{ id: 'f-risks', heading: 'Open risks' }, { id: '__proto__', heading: 'x' }, { id: 'f-a', heading: '<b>' }, 'text'] }
  assert.deepEqual(parsePiFormSetup(JSON.stringify(odd)).former, [{ id: 'f-risks', heading: 'Open risks' }])
  assert.match(read('src/usePiFormSetup.ts'), /serializePiFormSetup\(withFormerHeadings\(next, file \?\? builtIn\)\)/, 'Save keeps them')
})

test('TC-PIR-416: no review is written while the form of the team is still being read from Git, or could not be read', () => {
  const viewer = { can: () => true, readOnly: false, viewingAs: '', email: 'rita.gomez@example.com', isSample: false, config: { serverUrl: 'https://dev.azure.com', organization: 'o', project: 'p' }, pat: 'x' }
  assert.equal(reviewPageBlock(viewer), '')
  assert.match(reviewPageBlock({ ...viewer, formWait: 'The PI Review form is still being read from Git: wait a moment.' }), /still being read from Git/)
  // The reason comes from the store of the form (formWaitOf).
  const source = /export const formWaitOf = \(store: [^=]*\) => (.*)\n/.exec(read('src/usePiFormSetup.ts'))[1]
  const formWaitOf = new Function('store', `return ${source}`)
  assert.equal(formWaitOf({ connected: false, loaded: false, error: '' }), '', 'without Git storage: the built-in form')
  assert.match(formWaitOf({ connected: true, loaded: false, error: '' }), /still being read/)
  assert.match(formWaitOf({ connected: true, loaded: true, error: 'No access.' }), /could not be read from Git: No access\. Reload the page/)
  assert.equal(formWaitOf({ connected: true, loaded: true, error: '' }), '')
  assert.equal(formWaitOf({ connected: true, loaded: true, file: {}, error: 'later' }), '', 'a form read before stays in use')
  assert.match(read('src/App.tsx'), /formWait: formWaitOf\(piForm\)/)
})

test('TC-PIR-417: a PI is found by its number however its name is written, and a Sprint named after its PI is not the PI', () => {
  for (const name of ['PI 2026.4', 'PI26.4', 'PI-26.4', 'pi 26.4', 'Release PI 26.4']) assert.ok(samePiName(name, 'Quality\\PI 26.4'), name)
  assert.equal(samePiName('PI 26.4', 'PI 26.5'), false)
  assert.equal(samePiName('PI Planning', 'Hardening'), false)
  const node = (path, startDate, finishDate) => ({ path, name: path.split('\\').at(-1), attributes: { startDate, finishDate } })
  const tree = [node('Quality\\PI 2026.4', '2026-09-07', '2026-11-29'), node('Quality\\PI 2026.4\\PI 26.4 Sprint 1', '2026-09-07', '2026-09-20'), node('Quality\\PI 2026.5', '2026-11-30', '2027-02-21')]
  assert.deepEqual(piSpanOf(tree, 'PI 26.4').span, { start: '2026-09-07', end: '2026-11-29', sprints: [{ name: 'PI 26.4 Sprint 1', start: '2026-09-07', end: '2026-09-20' }] })
  assert.match(piSpanOf(tree, 'PI 26.6').why, /is not in the iterations read/)
})

const review = { author: 'Rita Gomez', date: '20 Nov 2026', from: 'Headings', learnings: 'Calibrate first', struggles: '', move: 'No', mode: 'Discuss during Meeting', remarks: '', fields: [] }
const feature = { id: 201, title: 'Dose Planning 1.2', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review, team: [{ name: 'Rita Gomez', hours: 30, owner: true }] }
const exec = {
  span: { start: '2026-09-07', end: '2026-11-29', sprints: [] }, spanWhy: '', previousWhy: '', streaks: [], streakWhy: '', trendsBy: '', trends: [], long: { rows: [], byStream: [], piDays: null, why: '' },
  hours: { months: ['2026-10'], total: 90, byEpic: [{ key: '#100', title: 'Tools', epicId: 100, hours: 90, share: 100 }], byMonth: [], why: '' },
  utilization: { months: ['2026-10'], actual: 0, capacity: 0, percent: null, byMonth: [], people: 0, why: '' },
  releases: [{ stream: 'DP', releases: null, classes: [], unclassified: 0, why: 'not fetched yet.', classWhy: '' }], releasesWhy: '', releaseList: [],
}
const meetingOf = (extra = {}) => ({ pi: 'PI 26.4', builtAt: '30 Nov 2026', builtBy: 'Rita Gomez', start: '2026-09-01', features: [feature], settings: { ...defaultMeetingSettings(), hiddenSlides: [], streams: ['DP'] }, exec, ...extra })

test('TC-PIR-418: the PI Review Meeting says what it could not read — a stream not read is “—”, never 0; hours with a month missing are not complete; Features not checked for a move are named on the first slide and the Summary; the shared bulk Epic only', () => {
  const [epic] = epicReleaseFigures(meetingOf())
  assert.match(epic.averageWhy, /^Not read: /)
  const body = epicReleaseSlides(meetingOf())[0].body
  assert.match(plain(body), /Releases in the PI — not read: /)
  assert.ok(body.indexOf('Not read:') < body.indexOf('<dl class="tiles'), 'said above the figures')
  const missing = epicReleaseSlides(meetingOf({ exec: { ...exec, hours: { ...exec.hours, missingWhy: 'Sep 2026 has no hours.' }, releases: [], releaseList: [{ key: 'k', stream: 'DP', name: 'Dose Planning', release: '1.2', status: 'Completed', month: '2026-10' }] } }))[0].body
  assert.match(plain(missing), /Sep 2026 has no hours\..*90 h ÷ 1 release · not complete/)
  // PIR-93: not checked for a move out of the PI.
  const said = /Not complete: 2 Features now in a later PI were not checked for a move out of this PI/
  const slides = meetingSlides(meetingOf({ uncheckedMoves: 2 }))
  assert.match(plain(slides[0].body), said)
  assert.match(plain(slides.find((slide) => slide.kind === 'summary').body), said)
  assert.ok(!meetingSlides(meetingOf()).some((slide) => said.test(plain(slide.body))))
  assert.match(read('src/piMeetingPrepare.ts'), /uncheckedMoves: here\.unread/)
  assert.match(read('src/components/PiMeetingDeck.tsx'), /<Notice tone="warning">\{deck\.readNote\.trim\(\)\}<\/Notice>/)
  // PIR-150: the build waits for the Historical hours, and a failed read is said.
  assert.match(read('src/usePiMeeting.ts'), /context\?\.historyLoading \? 'The Historical hours are still being read from Git: wait a moment\.'/)
  for (const file of ['src/pages/PiReviewPage.tsx', 'src/pages/MyPiReviewPage.tsx']) assert.match(read(file), /historyLoading: true.*historyWhy: history\.note/)
  // PIR-54: the builder's own bulk Epic (this browser) does not change the figures.
  const doc = { key: 'o/p/1', id: 1, title: 'DP | Dose Planning | 1.2', workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath: 'p', iterationPath: 'p', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', approvalDate: '2026-10-05T10:00:00Z' }
  const state = { azureSources: [{ connectionId: 'dp', name: 'dp', role: 'reference', organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-10-20T00:00:00Z', items: [doc] }], releaseSourceSettings: {} }
  const epicFile = { schema: 1, kind: 'epic-setup', lists: [{ id: 'rc', name: 'RC', values: ['Release', 'MLD'] }], epics: [{ epicId: 110, epicTitle: 'Audits', fields: [{ label: 'Release Classification', type: 'list', list: 'rc', ifEmpty: 'block', into: 'description' }] }] }
  const own = globalThis.localStorage
  const inputs = () => JSON.stringify(meetingReleaseInputs(['DP'], ['2026-10'], state, [{ id: 'dp', reason: 'DP', role: 'reference' }], epicFile).map((entry) => ({ ...entry, classify: Boolean(entry.classify) })))
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null } })
    const without = inputs()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => JSON.stringify({ DP: 110, CP: 110 }) } })
    assert.equal(inputs(), without)
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: own }) }
})

test('TC-PIR-419: one person counts once in the Team of a Feature, whatever the spelling; two people of one name stay two', () => {
  const wi = (id, workItemType, parentId, assignedTo, assignedToEmail, extra = {}) => ({ id, key: `o/p/${id}`, workItemType, title: `Item ${id}`, state: 'Active', parentId, assignedTo, assignedToEmail, ...extra })
  const hours = (id, parentId, name, email, completedWork) => wi(id, 'Task', parentId, name, email, { title: 'Oct 2026', completedWork })
  const items = [wi(201, 'Feature', 100, 'Gomez, Rita', 'rita.gomez@example.com'), hours(301, 201, 'Rita Gomez', 'Rita.Gomez@example.com', 5), hours(302, 201, 'gomez,  rita', 'rita.gomez@example.com', 3), hours(303, 201, 'Ken Ito', 'ken.ito@example.com', 2), hours(304, 201, 'Ken Ito', 'ken.ito2@example.com', 4)]
  const team = featureTeams(items, [{ id: 201, assignedTo: 'Gomez, Rita', assignedToEmail: 'rita.gomez@example.com' }], ['2026-10']).get(201)
  assert.deepEqual(team.map((member) => [member.owner ?? false, member.hours]), [[true, 8], [false, 2], [false, 4]])
  assert.ok(!JSON.stringify(team).includes('@'), 'no e-mail in the deck')
})

test('TC-PIR-420: the tables of the PowerPoint file are cut as on the slide and end inside it', async () => {
  const long = Array.from({ length: 60 }, (_, at) => `word${at}`).join(' ')
  const features = Array.from({ length: 40 }, (_, at) => ({ ...feature, id: 300 + at, title: `${at} ${long}`, status: 'none', review: undefined }))
  const deck = await buildMeetingPptx(meetingOf({ features }), null, new Date('2026-11-30T10:00:00Z'))
  const files = await unzip(deck.bytes), decode = (path) => new TextDecoder().decode(files.get(path))
  const height = Number(/<p:sldSz[^>]*cy="(\d+)"/.exec(decode('ppt/presentation.xml'))[1])
  let tables = 0
  for (const path of [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))) for (const frame of decode(path).match(/<p:graphicFrame>.*?<\/p:graphicFrame>/gs) ?? []) {
    tables += 1
    const y = Number(/<a:off x="-?\d+" y="(-?\d+)"/.exec(frame)[1]), rows = [...frame.matchAll(/<a:tr h="(\d+)"/g)].map((match) => Number(match[1])), cy = Number(/<a:ext cx="\d+" cy="(\d+)"/.exec(frame)[1])
    assert.equal(cy, rows.reduce((sum, row) => sum + row, 0), 'as high as its rows')
    assert.ok(y + cy <= height, `${path}: the table ends inside the slide (${y + cy} of ${height})`)
    assert.ok(!frame.includes('word59'), `${path}: a long cell is cut`)
    if (frame.includes('word1')) assert.ok(new Set(rows).size > 1, 'a row of two lines is higher than one of one line')
  }
  assert.ok(tables > 0)
  assert.equal(typeof textOf(parseHtml('<p>x</p>')), 'string')
})

test('TC-PIR-421: a review that could not be posted comes back with its text, and Fit to window uses the place of the slide', () => {
  const writer = read('src/piReviewWriter.ts')
  assert.match(writer, /const back: Writing = \{ \.\.\.current, initial: form, editing: undefined, .*failed: message \}/)
  assert.match(writer, /if \(isRunning\('pireview:bulk'\)\) \{ setWriting\(\{ \.\.\.writing, waiting:/)
  assert.match(read('src/pages/MyPiReviewPage.tsx'), /const started = bulk\.post\(jobs, skipped\); if \(started\) setSelected\(\[\]\); return started/)
  const css = read('src/fresh.css')
  assert.match(css, /\.pir-deck-stage\{[^}]*container-type:size/)
  assert.doesNotMatch(css, /100vh - 320px/)
})
