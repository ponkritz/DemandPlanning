import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml, meetingSlides, slideMakers } from '../src/piMeeting.ts'
import { expiryEyebrow, expiryTitle, maxToolRows, moreCompletedText, moreToolsText, noToolsText, nothingExpiringText, piDatesUnknown, toolSlides, toolsBySource, toolsEyebrow, toolsNotRead, toolsReader, toolsSnapshot, twoSourcesNote } from '../src/piMeetingTools.ts'
import { defaultSlideOrder, slideKindLabel, slideKindNote, completeOrder } from '../src/piMeetingSlides.ts'
import { emptyArrangement, scopedKinds, unitOf } from '../src/piMeetingArrange.ts'
import { deckPlan } from '../src/piMeetingPptx.ts'
import { prepareMeeting } from '../src/piMeetingPrepare.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { emptyFile, serializeToolValidations, toolKey } from '../src/toolValidations.ts'

// PIR-227…PIR-229 (product owner, 11 Dec 2026): the Tools slides of the PI Review Meeting — the total, the tools per
// source, the validations completed in the PI, then the expiry (the Expiry list's counts with the team default window and
// at most 8 expiring tools, overdue first, most days overdue first, then due soon, "+ n more"); one slide when it fits,
// else two of one kind; not read, empty and nothing expiring each one sentence. Synthetic data only: tools named
// "Tool A"… of a made-up lab and made-up sources.
const today = '2026-12-11'
const period = { start: '2026-09-07', end: '2026-11-29' }
const tool = (name, version, days) => ({ name, version, due: new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10), days })
const status = (expiring, extra = {}) => ({ today, days: 30, total: 40, overdue: expiring.filter((entry) => entry.days < 0).length, due: expiring.filter((entry) => entry.days >= 0).length, none: 3, expiring, sources: [{ name: 'Tool Validations', count: 30 }, { name: 'Lab list', count: 12 }], period, completed: [], ...extra })
const plain = (html) => html.replace(/\s+/g, ' ')
const rowsOf = (body, className) => { const found = new RegExp(`<table class="t ${className}"[\\s\\S]*?</table>`).exec(body); return !found ? [] : [...found[0].matchAll(/<tr>(.*?)<\/tr>/gs)].map((match) => [...match[1].matchAll(/<(?:td|th)[^>]*><div[^>]*>(.*?)<\/div><\/(?:td|th)>/g)].map((cell) => cell[1].replace(/<[^>]+>/g, ''))).filter((row) => row.length) }
const tilesOf = (body) => [...plain(body).matchAll(/<dt[^>]*>(.*?)<\/dt><dd><strong>(.*?)<\/strong>/g)].map((match) => `${match[1]}: ${match[2]}`)
const meetingOf = (extra = {}) => ({ pi: 'PI 26.4', builtAt: '11 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features: [], settings: defaultMeetingSettings(), ...extra })
const eleven = [tool('Tool D', '1.0', 12), tool('Tool A', '2.1', -3), tool('Tool B', '', -40), tool('Tool E', '3', 0), tool('Tool C', '1.2', -15), tool('Tool F', '1', 29),
  tool('Tool G', '4', -1), tool('Tool H', '5', 5), tool('Tool I', '6', 20), tool('Tool J', '7', -200), tool('Tool K', '8', 2)]

test('PIR-227, PIR-229: two slides of one kind when it does not fit — total, per source with the note and completed in the PI, then the expiry: overdue first (most days overdue first), due soon, at most 8 with “+ n more” (TC-PIR-316)', () => {
  const completed = Array.from({ length: 11 }, (_, at) => ({ name: `Validated ${String.fromCharCode(65 + at)}`, version: '1', date: `2026-10-${String(10 + at).padStart(2, '0')}` }))
  const slides = toolSlides({ tools: status(eleven, { completed }) })
  assert.equal(slides.length, 2, 'two slides')
  assert.deepEqual(slides.map((slide) => [slide.kind, slide.eyebrow, slide.title]), [['tools', toolsEyebrow, 'Tools'], ['tools', expiryEyebrow, expiryTitle]])
  assert.deepEqual([toolsEyebrow, expiryEyebrow], ['TOOL VALIDATIONS', 'TOOL VALIDATIONS · EXPIRY'])
  // One section in the arrangement: the two move and hide together.
  assert.deepEqual([...new Set(slides.map((slide) => unitOf(slide).section))], ['kind:tools'])
  const [first, second] = slides.map((slide) => plain(slide.body))
  // 1 and 2: the total and the tools per source, with the note; 3: completed in the PI, the latest first, as many as fit.
  assert.deepEqual(tilesOf(first), ['Total tools: 40', 'Completed in the PI: 11'])
  assert.match(first, /Validation date 7 Sept? 2026 – 29 Nov 2026/)
  assert.deepEqual(rowsOf(first, 'tools-sources').filter((row) => row[0] !== 'Source'), [['Tool Validations', '30'], ['Lab list', '12']])
  assert.ok(first.includes(twoSourcesNote))
  assert.doesNotMatch(first, /Added by hand/)
  const done = rowsOf(first, 'tools-completed')
  assert.ok(done.length >= 3 && done.length <= 8, `${done.length} completed rows`)
  assert.deepEqual(done.slice(0, 2).map((row) => row[0]), ['Validated K', 'Validated J'])
  assert.ok(first.includes(moreCompletedText(11 - done.length)))
  // 4: the expiry tiles and the list.
  assert.deepEqual(tilesOf(second), ['Overdue: 5', 'Due in the next 30 days: 6', 'No due date: 3'])
  assert.match(second, /Due by 10 Jan 2027 \(team default window\)/)
  // PIR-294: under the charts the list is shortened to what fits (at most 8), the same order, the rest in "+ n more".
  const rows = rowsOf(second, 'tools').filter((row) => row[0] !== 'Tool')
  assert.ok(rows.length >= 1 && rows.length <= maxToolRows, `${rows.length} expiring rows`)
  assert.equal(maxToolRows, 8)
  assert.deepEqual(rows.map((row) => `${row[0]} ${row[1]} | ${row[4]} | ${row[5]}`), [
    'Tool J 7 | 200 days overdue | Overdue', 'Tool B — | 40 days overdue | Overdue', 'Tool C 1.2 | 15 days overdue | Overdue', 'Tool A 2.1 | 3 days overdue | Overdue', 'Tool G 4 | 1 day overdue | Overdue',
    'Tool E 3 | Due today | Due soon', 'Tool K 8 | 2 days left | Due soon', 'Tool H 5 | 5 days left | Due soon',
  ].slice(0, rows.length))
  assert.equal(rows[0][3], '25 May 2026')
  assert.match(second, /<span class="pill overdue">Overdue<\/span>/)
  assert.match(plain(toolSlides({ tools: status([tool('Tool H', '5', 5)]) }).at(-1).body), /<span class="pill due">Due soon<\/span>/)
  assert.equal(moreToolsText(3), '+ 3 more — see Tool Validations → Expiry list.')
  assert.ok(second.includes(moreToolsText(11 - rows.length)))
  // As many expiring as rows shown: no "+ n more".
  assert.doesNotMatch(plain(toolSlides({ tools: status(eleven.slice(0, rows.length)) }).at(-1).body), /more — see Tool Validations → Expiry/)
  // A tool name is text, never markup.
  const hostile = toolSlides({ tools: status([tool('<img src=x onerror=alert(1)>', '1', -2)]) }).map((slide) => slide.body).join('')
  assert.doesNotMatch(hostile, /<img/)
  assert.match(hostile, /&lt;img src=x onerror=alert\(1\)&gt;/)
})

test('PIR-227, PIR-229: one slide when it all fits; PI dates unknown instead of a number (TC-PIR-316)', () => {
  const small = toolSlides({ tools: status([tool('Tool A', '1', -2), tool('Tool B', '2', 4)], { total: 5, completed: [{ name: 'Tool C', version: '3', date: '2026-10-01' }] }) })
  // PIR-293, PIR-294: with the two pies the overview and the expiry no longer fit on one slide — never more than two.
  assert.ok(small.length <= 2, 'at most two slides')
  assert.deepEqual([small[0].eyebrow, small[0].title], [toolsEyebrow, 'Tools'])
  const body = plain(small.map((slide) => slide.body).join(''))
  assert.deepEqual(tilesOf(body), ['Total tools: 5', 'Completed in the PI: 1', 'Overdue: 1', 'Due in the next 30 days: 1', 'No due date: 3'])
  assert.deepEqual(rowsOf(body, 'tools-completed').filter((row) => row[0] !== 'Completed in the PI'), [['Tool C', '3', '1 Oct 2026']])
  assert.deepEqual(rowsOf(body, 'tools').map((row) => row[0]).filter((name) => name !== 'Tool'), ['Tool A', 'Tool B'])
  // No PI dates: the tile says so, no completed list.
  const unknown = plain(toolSlides({ tools: status([], { total: 5, period: undefined, completed: [] }) })[0].body)
  assert.ok(tilesOf(unknown).includes(`Completed in the PI: ${piDatesUnknown}`))
  assert.doesNotMatch(unknown, /tools-completed/)
})

test('PIR-227, PIR-228: not read, no tools and nothing expiring — one sentence each (TC-PIR-316)', () => {
  const sentence = (meeting) => { const slides = toolSlides(meeting); assert.equal(slides.length, 1); return plain(slides[0].body) }
  assert.equal(sentence({ tools: 'not-read', toolsNote: toolsNotRead.sample }), `<p class="muted">${toolsNotRead.sample}</p>`)
  assert.equal(sentence({ tools: 'not-read' }), `<p class="muted">${toolsNotRead.noGit}</p>`)
  assert.equal(sentence({}), `<p class="muted">${toolsNotRead.missing}</p>`, 'a meeting built without the read never says “nothing expiring”')
  assert.equal(sentence({ tools: status([], { total: 0, none: 0 }) }), `<p class="muted">${noToolsText}</p>`)
  // Nothing expiring: the tiles and a short positive sentence, no expiry table.
  const none = plain(toolSlides({ tools: status([], { total: 12, none: 2 }) }).map((slide) => slide.body).join(''))
  assert.ok(none.includes(nothingExpiringText(30)))
  assert.match(none, /Overdue<\/dt><dd><strong>0</)
  assert.doesNotMatch(none, /<table class="t tools"/)
})

test('PIR-229: tools per source — Tool List sources only, a tool in two sources in each, an entry with no source in no row; completed in the PI with both ends included (TC-PIR-317)', () => {
  const entry = (name, links, validationDate) => ({ name, version: '1', sources: links, ...(validationDate ? { validationDate } : {}) })
  const file = {
    sources: [{ id: 'stream', name: 'Tool Validations' }, { id: 'lab', name: 'Lab list', category: 'tools' }, { id: 'docs', name: 'Validation documents', category: 'documents' }, { id: 'old', name: 'Old export' }],
    tools: [
      entry('Both', { stream: { inSource: true }, lab: { inSource: true } }, '2026-09-07'),
      entry('Stream only', { stream: { inSource: true } }, '2026-11-29'),
      entry('Gone from lab', { lab: { inSource: false } }, '2026-09-06'),
      entry('No source', {}, '2026-11-30'),
      entry('In docs too', { docs: { inSource: true }, stream: { inSource: true } }, '2026-10-15T12:00:00Z'),
      entry('Undated', { old: { inSource: true } }),
    ],
  }
  const counted = toolsBySource(file, period)
  assert.deepEqual(counted.sources, [{ name: 'Tool Validations', count: 3 }, { name: 'Lab list', count: 1 }, { name: 'Old export', count: 1 }], 'no Validation Documents source, no Added by hand row')
  // The first and the last day of the PI count; the day before and the day after do not; the latest first.
  assert.deepEqual(counted.completed, [{ name: 'Stream only', version: '1', date: '2026-11-29' }, { name: 'In docs too', version: '1', date: '2026-10-15' }, { name: 'Both', version: '1', date: '2026-09-07' }])
  assert.deepEqual(counted.period, period)
  // No PI dates: nothing counted as completed, no period.
  const unknown = toolsBySource(file, undefined)
  assert.deepEqual([unknown.completed, unknown.period], [[], undefined])
})

test('PIR-228, PIR-229: the read — the master list with the team default window (never a personal one), names and dates only; sample, no Git, a failed read and an unusable file say why (TC-PIR-317)', async () => {
  const at = '2026-01-01T00:00:00Z'
  const entry = (name, version, extra) => ({ key: toolKey(name, version), name, version, manual: [], sources: { stream: { inSource: true } }, addedAt: at, notes: 'internal note', addedBy: 'Rita Gomez', ...extra })
  const file = { ...emptyFile(), defaultDays: 45, tools: [
    entry('Tool A', '1', { dueDate: '2026-12-01' }), entry('Tool B', '2', { dueDate: '2027-01-20', validationDate: '2026-10-01' }), entry('Tool C', '', { dueDate: '2027-01-30' }),
    entry('Tool D', '1', { dueDate: '2027-06-01' }), entry('Tool E', '1', {}),
  ] }
  const git = (read) => ({ connected: true, isSample: false, readToolValidations: read })
  const read = await toolsReader(git(async () => ({ text: serializeToolValidations(file) })), false)(today, period)
  // 45 days ahead: B (40 days) is due, C (50 days) is later; E has no due date; D later.
  assert.deepEqual(read.tools, { today, days: 45, total: 5, overdue: 1, due: 1, none: 1, later: 2, expiring: [{ name: 'Tool A', version: '1', due: '2026-12-01', days: -10, sources: ['Tool Validations'] }, { name: 'Tool B', version: '2', due: '2027-01-20', days: 40, sources: ['Tool Validations'] }],
    sources: [{ name: 'Tool Validations', count: 5 }], completed: [{ name: 'Tool B', version: '2', date: '2026-10-01' }], period })
  assert.doesNotMatch(JSON.stringify(read), /internal note|Rita Gomez/, 'no notes or people in the snapshot')
  // No file yet: an empty master list.
  assert.deepEqual((await toolsReader(git(async () => ({ text: null })), false)(today)).tools.total, 0)
  // Not read, with the reason; a Git error never reaches the slide (it can name the repository).
  assert.deepEqual(await toolsReader(git(async () => ({ text: '' })), true)(today), { tools: 'not-read', note: toolsNotRead.sample })
  assert.deepEqual(await toolsReader({ ...git(async () => ({ text: '' })), isSample: true }, false)(today), { tools: 'not-read', note: toolsNotRead.sample })
  assert.deepEqual(await toolsReader(undefined, false)(today), { tools: 'not-read', note: toolsNotRead.noGit })
  assert.deepEqual(await toolsReader({ ...git(async () => ({ text: '' })), connected: false }, false)(today), { tools: 'not-read', note: toolsNotRead.noGit })
  assert.deepEqual(await toolsReader(git(async () => { throw new Error('example/storage: 404') }), false)(today), { tools: 'not-read', note: toolsNotRead.failed('the read failed') })
  assert.deepEqual(await toolsReader(git(async () => ({ text: '{"schema":2}' })), false)(today), { tools: 'not-read', note: toolsNotRead.failed('the file cannot be used') })
  // The snapshot rule on its own: overdue and due soon listed, sorted; "later" and "none" not listed.
  const snap = toolsSnapshot([{ entry: { name: 'X', version: '' }, due: '2026-12-20', days: 9, status: 'due' }, { entry: { name: 'Y', version: '' }, status: 'none' }, { entry: { name: 'Z', version: '' }, due: '2026-12-01', days: -10, status: 'overdue' }], 3, 30, today)
  assert.deepEqual(snap.expiring.map((entry) => entry.name), ['Z', 'X'])
})

test('PIR-227, PIR-228: the Tools slides before the Risks, arrangeable and hidable as one kind, in the HTML deck and the .pptx; read once per full build with the PI’s dates, not for a scoped Review (TC-PIR-317)', async () => {
  // PIR-281, PIR-293: after Topics for discussion, right before the Risks.
  assert.deepEqual(defaultSlideOrder.slice(defaultSlideOrder.indexOf('topics'), defaultSlideOrder.indexOf('risks') + 1), ['topics', 'tools', 'risks'])
  assert.equal(slideKindLabel.tools, 'Tools')
  assert.match(slideKindNote.tools, /at most 2 slides/)
  assert.equal(typeof slideMakers.tools, 'function')
  assert.ok(!scopedKinds.includes('tools'), 'a scoped Review has no Tools slide')
  // A saved setup order or a PI's saved arrangement from before: the Tools slides right before the Risks.
  const older = completeOrder(['title', 'summary', 'learnings', 'struggles', 'risks'])
  assert.equal(older.indexOf('tools'), older.indexOf('risks') - 1)
  const tools = status(eleven)
  const savedArrangement = { ...emptyArrangement(), sections: ['kind:title', 'kind:summary', 'kind:struggles', 'kind:risks', 'kind:learnings'] }
  const kinds = meetingSlides(meetingOf({ tools, arrangement: savedArrangement })).map((slide) => slide.kind)
  assert.deepEqual(kinds.slice(kinds.indexOf('tools'), kinds.indexOf('risks') + 1), ['tools', 'tools', 'risks'])
  // Moved as one: both slides before the Summary.
  const moved = meetingSlides(meetingOf({ tools, arrangement: { ...emptyArrangement(), sections: ['kind:title', 'kind:tools', 'kind:summary'] } })).map((slide) => slide.kind).filter((kind) => kind !== 'closure')
  assert.deepEqual(moved.slice(0, 3), ['title', 'tools', 'tools'])
  assert.ok(moved.indexOf('risks') > 2)
  // Hidden in the setup, or for one PI: both left out.
  assert.ok(!meetingSlides(meetingOf({ tools, settings: { ...defaultMeetingSettings(), hiddenSlides: ['tools'] } })).some((slide) => slide.kind === 'tools'))
  assert.ok(!meetingSlides(meetingOf({ tools, arrangement: { ...emptyArrangement(), hidden: ['kind:tools'] } })).some((slide) => slide.kind === 'tools'))
  // The .pptx plan and the HTML file hold both.
  assert.equal(deckPlan(meetingOf({ tools })).filter((entry) => entry.from === 'native' && entry.slide.kind === 'tools').length, 2)
  const html = await buildMeetingHtml(meetingOf({ tools }))
  assert.match(html, /TOOL VALIDATIONS · EXPIRY/)
  assert.match(html, /\.pill\.overdue\{/)
  // prepareMeeting reads the master list on the build's UTC day for the full deck only, with the PI's dates when known.
  const calls = []
  const reader = async (day, span) => { calls.push([day, span]); return { tools } }
  const input = { pi: 'p\\PI 26.4', rows: [], setup: builtInFormSetup(), start: '2026-09-01', config: null, pat: '', readBlocked: '', viewer: { env: { name: 'Rita Gomez' } }, scope: { full: true }, tools: reader }
  const full = await prepareMeeting(input, false, new Date('2026-12-11T23:30:00Z')).prepare(() => {})
  assert.deepEqual([calls, full.meeting.tools], [[['2026-12-11', undefined]], tools], 'no iterations: no PI dates')
  const node = (path, start, end) => ({ name: path.split('\\').at(-1), path: `p\\${path}`, attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${end}T00:00:00Z` } })
  const context = { items: [], iterations: [node('PI 26.4', '2026-09-07', '2026-11-29')], capacity: { absenceEpicId: 999, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, npraHoursPerMonth: 0, defaultJoinedOn: '2026-01-01' }, absenceEpicId: 999, withStories: false, history: null, releaseState: { azureSources: [], releaseSource: { kind: 'none' } }, profiles: [], epicFile: null }
  await prepareMeeting({ ...input, context }, false, new Date('2026-12-11T23:30:00Z')).prepare(() => {})
  assert.deepEqual(calls.at(-1), ['2026-12-11', period], 'the PI’s own start and finish dates')
  const scoped = await prepareMeeting(input, true, new Date('2026-12-11T23:30:00Z')).prepare(() => {})
  assert.deepEqual([calls.length, scoped.meeting.tools], [2, undefined])
})
