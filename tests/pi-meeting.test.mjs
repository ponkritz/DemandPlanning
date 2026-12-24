import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml, groupedThemes, personThemeMax, themeKey, canConductMeeting, displayName, earlierMeetingScriptHashes, isMeetingHtml, meetingScript, isMeetingPath, maxMeetingBytes, meetingBuiltOf, meetingCounts, meetingFeatures, meetingFileName, meetingFolder, meetingPath, meetingPi, meetingSaveBlock, meetingSlides, meetingTitle, scrub, slideMakers, slideOrder, themeItems } from '../src/piMeeting.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'
import { defaultMeetingSettings } from '../src/piMeetingSettings.ts'
import { sha256Base64, inlineScript } from '../src/standaloneHtml.ts'

// PIR-64: the slide markup without its clamp wrappers ("c lN" boxes that hold each text to its counted lines), so the
// content can be read as before.
const plain = (html) => html.replace(/<(div|span) class="c l\d+"(?: title="[^"]*")?>([\s\S]*?)<\/\1>(?=<\/t[dh]>|<\/li>|<span class="arrow")/g, '$2').replace(/ class="c l\d+"(?: title="[^"]*")?/g, '').replace(/ class="([^"]*?) c l\d+"(?: title="[^"]*")?/g, ' class="$1"')
const slidesOf = (meeting) => meetingSlides(meeting).map((slide) => ({ ...slide, body: plain(slide.body) }))
// The PI Review Meeting presentation (PIR-40…PIR-47; TC-PIR-42…TC-PIR-45). Synthetic data only.
const feature = (id, title, epicId, assignedTo = 'Rita Gomez', state = 'Active') => ({ key: `example/project/${id}`, id, title, workItemType: 'Feature', state, assignedTo, assignedToEmail: `${assignedTo.split(' ')[0].toLowerCase()}@example.com`, iterationPath: 'Project\\PI 26.4', parentId: epicId })
const epic = (id, title) => ({ key: `example/project/${id}`, id, title, workItemType: 'Epic', state: 'Active', assignedTo: '', iterationPath: 'Project' })
const review = ({ learnings = '- book the rig early', struggles = '- vendor late', move = 'No', mode = 'Offline Review', remarks = '' } = {}) => `Feature Review for PI 26.4\nLearnings of PI 26.4:\n${learnings}\nStruggles of PI 26.4:\n${struggles}\nWhether the feature needs to be shifted to PI 27.1 : ${move}\nAdvise to discuss the Feature during the Review meeting: ${mode}${remarks ? `\nAdditional Remarks:\n${remarks}` : ''}`
const comment = (id, date, text, author = 'Rita Gomez') => ({ id, date, text, author, authorEmail: 'rita.gomez@example.com' })
const done = (comments) => ({ state: 'done', comments, capped: false, readAt: '2026-11-26T10:00:00Z' })
const tools = epic(100, 'Tools'), audit = epic(110, 'Audits')
const rows = [
  { item: feature(201, 'Lab rig upgrade', 100), epic: tools },
  { item: feature(202, 'Supplier audit pack', 110, 'Ken Ito'), epic: audit },
  { item: feature(203, 'Fixture library', 100), epic: tools },
  { item: feature(204, 'Calibration plan', 110), epic: audit },
  { item: feature(205, 'Old review only', 100), epic: tools },
  { item: feature(206, 'Read failed', 110), epic: audit },
  { item: feature(207, 'Without Epic') },
]
const discussions = {
  'example/project/201': done([comment(1, '2026-10-02T09:00:00Z', review({ mode: 'Discuss during Meeting', move: 'Yes — waiting for the vendor', remarks: 'Needs a decision' }))]),
  'example/project/202': done([comment(2, '2026-10-05T09:00:00Z', review({ learnings: 'None', struggles: '- audit late' }), 'Ken Ito <ken.ito@example.com>')]),
  'example/project/203': done([comment(3, '2026-10-06T09:00:00Z', review({ learnings: '- reuse fixtures', mode: 'Discuss during Meeting' }))]),
  'example/project/204': done([comment(4, '2026-10-07T09:00:00Z', 'Feature Review for PI 26.4\nWe were blocked by the lab. Next time we book early.')]),
  // Only a comment before the start date: not reviewed.
  'example/project/205': done([comment(5, '2026-09-01T09:00:00Z', review({ learnings: '- an old learning' }))]),
  'example/project/206': { state: 'error', error: 'Azure DevOps answered 500.' },
}
const setup = builtInFormSetup(), start = '2026-09-21'
// PIR-203: Sections per person are hidden by default; the tests here are about the whole deck with the Feature slides,
// so they use a setup that shows them (as a saved setup does).
const shownSettings = () => ({ ...defaultMeetingSettings(), hiddenSlides: [] })
const meetingOf = (overrides = {}) => ({ pi: 'PI 26.4', settings: shownSettings(), builtAt: '26 Nov 2026, 14:30 CET', builtBy: 'Rita Gomez', start, features: meetingFeatures(rows, (key) => discussions[key], setup, start, 'PI 26.4'), ...overrides })

test('PIR-42: the snapshot — each Feature reviewed or not by its latest comment on or after the start date; the counts of the Summary (TC-PIR-42)', () => {
  const meeting = meetingOf()
  const status = Object.fromEntries(meeting.features.map((entry) => [entry.id, entry.status]))
  assert.deepEqual(status, { 201: 'reviewed', 202: 'reviewed', 203: 'reviewed', 204: 'reviewed', 205: 'none', 206: 'error', 207: 'unread' })
  const first = meeting.features[0].review
  assert.equal(first.reviewMode, 'Discuss during Meeting')
  assert.equal(first.moveValue, 'Yes')
  assert.match(first.move, /^Yes — waiting for the vendor/)
  assert.equal(first.remarks, 'Needs a decision')
  assert.equal(meeting.features[3].review.from, 'Keywords')
  const counts = meetingCounts(meeting.features)
  assert.deepEqual({ ...counts, nextPis: [...counts.nextPis] }, { features: 7, reviewed: 4, none: 1, unread: 2, yes: 1, no: 2, partly: 0, noMove: 1, discuss: 2, offline: 1, noMode: 1, nextPis: [['PI 27.1', 1]] })
  // Another start date: the same Discussions, read again with it.
  assert.equal(meetingFeatures(rows, (key) => discussions[key], setup, '2026-08-01', 'PI 26.4')[4].status, 'reviewed')
  assert.equal(meetingFeatures(rows, (key) => discussions[key], setup, '2026-10-06', 'PI 26.4')[0].status, 'none')
  // PIR-49: only a comment headed "Feature Review for PI 26.4" is a review of PI 26.4 — not one headed for PI 26.5, not
  // one without the heading (an older review).
  const only = (text) => meetingFeatures([rows[0]], () => done([comment(1, '2026-10-02T09:00:00Z', text)]), setup, start, 'PI 26.4')[0].status
  assert.equal(only(review()), 'reviewed')
  assert.equal(only(review().replace('PI 26.4\n', 'PI 26.5\n')), 'none')
  assert.equal(only(review().replace('Feature Review for PI 26.4\n', '')), 'none')
  assert.equal(meetingFeatures([rows[0]], (key) => discussions[key], setup, start, 'PI 26.5')[0].status, 'none')
})

test('PIR-41, PIR-166: the slides come in one fixed order — Title, Summary, a section per Assigned To (divider, then Discuss during Meeting, then the other reviewed Features by Epic), the Not reviewed list, Learnings, then Struggles (TC-PIR-43)', () => {
  // PIR-51…PIR-57: the executive slides after the Summary, before the sections.
  const executive = ['executive', 'completion', 'pi-trend', 'repeat', 'releases', 'hours', 'utilization', 'trends', 'long-running']
  // PIR-86…PIR-89: 'agenda' and 'groups' are empty without groups (TC-PIR-91). PIR-166: 'discuss' and 'reviewed' are no
  // longer kinds of the list — the Feature slides are in the sections per person ('team'), with or without groups.
  // PIR-281: the default flow — the teams' blocks and Closure after the Agenda; Topics, Tools, Risks, Improvements, AI
  // initiatives, the Per-Epic slides, the question slides and the Action list after the kinds hidden by default.
  assert.deepEqual(slideOrder, ['title', 'agenda', 'group-flow', 'closure', 'groups', 'summary', 'summary-epics', ...executive, 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'insights', 'topics', 'tools', 'risks', 'improvements', 'ai-initiatives', 'epic-pages', 'questions', 'actions'])
  assert.deepEqual(Object.keys(slideMakers).sort(), [...slideOrder, 'discuss', 'reviewed'].sort(), 'each slide type is one function')
  assert.deepEqual([slideMakers.discuss(meetingOf()), slideMakers.reviewed(meetingOf())], [[], []], 'the retired kinds give no slides: each Feature slide once')
  // (Every kind shown here; the Closure and Topics slides have their own tests.)
  const slides = slidesOf(meetingOf()).filter((slide) => !executive.includes(slide.kind) && !['epic-releases', 'closure', 'topics'].includes(slide.kind))
  assert.deepEqual(slides.map((slide) => `${slide.kind}: ${slide.title}`), [
    'title: PI Review Meeting — PI 26.4', 'summary: Summary', 'summary-epics: Summary by Epic',
    // PIR-187: #202 is reviewed offline (Review Offline) — no Feature slide; listed on Ken Ito's divider.
    'team: Ken Ito',
    'team: Rita Gomez', 'discuss: #201 Lab rig upgrade', 'discuss: #203 Fixture library', 'reviewed: #204 Calibration plan',
    // PIR-203, PIR-204: Learnings and Struggles per person right after the sections; Risks last.
    'person-themes: Ken Ito', 'person-themes: Rita Gomez',
    'not-reviewed: Features not reviewed', 'learnings: Learnings', 'struggles: Struggles', 'tools: Tools', 'risks: Risks',
  ])
  assert.match(slides[3].body, /Reviewed offline \(no Feature slide\): #202 Supplier audit pack/)
  // Within a person: Discuss during Meeting first, then by Epic in the chosen order (PIR-62), counted within the person;
  // without groups the eyebrow has no group name and the divider names the person's Epics.
  assert.equal(slides[3].eyebrow, 'ASSIGNED TO · 1 OF 2')
  assert.equal(slides[4].eyebrow, 'ASSIGNED TO · 2 OF 2')
  assert.equal(slides[6].eyebrow, 'DISCUSS DURING MEETING · 2 OF 2')
  assert.equal(slides[7].eyebrow, 'REVIEWED · AUDITS · 1 OF 1')
  assert.match(slides[4].body, /Epics: Tools, Audits, No Epic/)
  assert.doesNotMatch(slides[4].body, /Teams:/)
  slides.splice(3, 5, ...slides.slice(3, 8).filter((slide) => slide.kind !== 'team'))
  // The Not reviewed list names each Feature and why, No Epic last.
  assert.match(slides[8].body, /205<\/td><td>Old review only<\/td><td>Tools<\/td><td>Rita Gomez<\/td><td>No review headed for this PI since /)
  assert.match(slides[8].body, /206<\/td>.*The Discussion could not be read/)
  assert.match(slides[8].body, /207<\/td><td>Without Epic<\/td><td>No Epic<\/td>.*The Discussion was not read/)
  // A Feature slide: its facts, Learnings and Struggles, Move with the reason, the advice, Additional Remarks, the byline.
  const rig = slides.find((slide) => slide.title === '#201 Lab rig upgrade').body
  for (const part of ['<dt>Epic</dt><dd>#100 Tools</dd>', '<dt>Assigned to</dt><dd>Rita Gomez</dd>', '<dt>State</dt><dd>Active</dd>', '<h3>Learnings</h3><p>book the rig early</p>', '<h3>Struggles</h3><p>vendor late</p>', '<dt>Review meeting</dt><dd>Discuss during Meeting</dd>', '<h3>Additional Remarks</h3><p>Needs a decision</p>', 'Review by Rita Gomez, ']) assert.ok(rig.includes(part), part)
  assert.match(rig, /<dt>Move to next PI<\/dt><dd>Yes — waiting for the vendor/)
  // The Themes: each line with its Feature ID, "None" left out, a keyword guess marked.
  assert.deepEqual(themeItems(meetingOf(), 'learnings').map((item) => `#${item.id} ${item.text}${item.suggested ? ' (suggested)' : ''}`), ['#201 book the rig early', '#203 reuse fixtures', '#204 Next time we book early. (suggested)'])
  assert.deepEqual(themeItems(meetingOf(), 'struggles').map((item) => `#${item.id} ${item.text}`), ['#201 vendor late', '#202 audit late', '#203 vendor late', '#204 We were blocked by the lab.'])
  // Without any review: the title, the summary, one Not reviewed list and the empty Themes — still in order.
  const none = slidesOf(meetingOf({ features: meetingFeatures(rows, () => undefined, setup, start, 'PI 26.4') }))
  // PIR-166: each person still has a divider (their Features counted, none reviewed); no Feature slide.
  assert.deepEqual(none.map((slide) => slide.kind).filter((kind) => kind !== 'closure' && kind !== 'topics'), ['title', 'summary', 'summary-epics', ...executive, 'team', 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'tools', 'risks'])
  assert.match(none[0].body, /7 Discussions were not read when it was built/)
})

test('PIR-199, PIR-201: Learnings and Struggles per person — one or two slides per person, a table of the points with the titles of their Features, the same point once, at most two slides (TC-PIR-274)', () => {
  const slides = slidesOf(meetingOf()).filter((slide) => slide.kind === 'person-themes')
  assert.deepEqual(slides.map((slide) => `${slide.eyebrow} | ${slide.title}`), ['LEARNINGS AND STRUGGLES · 1 OF 2 | Ken Ito', 'LEARNINGS AND STRUGGLES · 2 OF 2 | Rita Gomez'])
  const rita = slides[1].body
  // PIR-201: one table — columns Point and Features, a heading row per list, each point on the colour of its list.
  assert.match(rita, /<table class="t person-themes"[^>]*>.*<th scope="col">Point<\/th><th scope="col">Features<\/th>/s)
  assert.match(rita, /<tr class="group"><th scope="colgroup" colspan="2">Learnings<\/th><\/tr>.*<tr class="group"><th scope="colgroup" colspan="2">Struggles<\/th><\/tr>/s)
  assert.doesNotMatch(rita, /class="columns"|class="fid"/, 'no longer side by side, no Feature IDs')
  // "vendor late" on #201 and #203 is one row with both Feature titles, by Feature ID.
  assert.match(rita, /<tr class="tone-struggles"><td>vendor late<\/td><td>Lab rig upgrade, Fixture library<\/td><\/tr>/)
  assert.equal(rita.match(/vendor late/g).length, 1)
  assert.match(rita, /<tr class="tone-learnings"><td>book the rig early<\/td><td>Lab rig upgrade<\/td><\/tr>/)
  assert.match(rita, /Next time we book early\. <small class="muted">\(suggested\)<\/small>/)
  assert.deepEqual(groupedThemes([{ id: 1, title: 'One', review: { learnings: 'Book early.', struggles: '', from: 'Form' } }, { id: 2, title: 'Two', review: { learnings: '  book   EARLY ', struggles: 'None', from: 'Form' } }].map((feature) => ({ ...feature, status: 'reviewed' })), 'learnings').map((item) => `${item.text} ${item.ids.join(',')} ${item.titles.join(', ')}`), ['Book early. 1,2 One, Two'])
  assert.equal(themeKey('Book  Early!'), themeKey('book early'))
  // A person with many points: at most two slides, the rest named in a last row.
  const many = Array.from({ length: 40 }, (_, index) => ({ item: feature(400 + index, `Feature ${index}`, 100), epic: tools }))
  const discussed = Object.fromEntries(many.map(({ item }) => [item.key, done([comment(item.id, '2026-10-02T09:00:00Z', review({ learnings: `- learning number ${item.id} that is written out at some length to take room`, struggles: `- struggle ${item.id}` }))])]))
  const long = slidesOf(meetingOf({ features: meetingFeatures(many, (key) => discussed[key], setup, start, 'PI 26.4') })).filter((slide) => slide.kind === 'person-themes')
  assert.equal(long.length, personThemeMax)
  assert.match(long[1].body, /\+ \d+ more — on the Feature slides/)
  assert.ok(long.every((slide) => slide.item === long[0].item), 'one person: one item of the section')
  // Without any Learning or Struggle: one slide saying so.
  const none = slidesOf(meetingOf({ features: meetingFeatures(rows, () => undefined, setup, start, 'PI 26.4') })).filter((slide) => slide.kind === 'person-themes')
  assert.deepEqual(none.map((slide) => slide.title), ['Learnings and Struggles per person'])
})

test('PIR-45, PIR-65: long lists run over several slides — as many rows as fit on the 16:9 slide (TC-PIR-64)', () => {
  const many = Array.from({ length: 30 }, (_, index) => ({ item: feature(300 + index, `Feature ${index}`, 100), epic: tools }))
  const discussed = Object.fromEntries(many.map(({ item }) => [item.key, done([comment(item.id, '2026-10-02T09:00:00Z', review({ learnings: `- learning ${item.id}`, struggles: 'None' }))])]))
  const slides = slidesOf(meetingOf({ features: meetingFeatures(many, (key) => discussed[key], setup, start, 'PI 26.4') }))
  // A one-line point is 32 px (21 px line, 5 px above and below, a 1 px rule); the body of a slide with a one-line title
  // is 564 px: 17 points a slide.
  const learnings = slides.filter((slide) => slide.kind === 'learnings')
  assert.deepEqual(learnings.map((slide) => slide.title), ['Learnings (1 of 2)', 'Learnings (2 of 2)'])
  assert.deepEqual(learnings.map((slide) => slide.body.match(/<li/g).length), [17, 13])
  // A one-line row is 30 px (19 px line, 5 px above and below, a 1 px rule), the header row 29 px: 17 rows a slide.
  const unread = slidesOf(meetingOf({ features: meetingFeatures(many, () => undefined, setup, start, 'PI 26.4') })).filter((slide) => slide.kind === 'not-reviewed')
  assert.deepEqual(unread.map((slide) => slide.title), ['Features not reviewed (1 of 2)', 'Features not reviewed (2 of 2)'])
  assert.deepEqual(unread.map((slide) => slide.body.match(/<tr>/g).length - 1), [17, 13])
})

test('PIR-43: every value is escaped — a comment with <script> and "</script>" stays text; no e-mail, identity id or external address in the file; the policy blocks every request (TC-PIR-44)', async () => {
  const hostile = '<script>alert(1)</script> and "</script><img src=x onerror=alert(2)>" & \'quotes\''
  const evil = [{ item: { ...feature(201, `Rig ${hostile}`, 100, 'Rita Gomez <rita.gomez@example.com>'), state: '<b>Active</b>' }, epic: epic(100, `Tools ${hostile}`) }]
  const text = review({ learnings: `- ${hostile}`, struggles: '- mail ken.ito@example.com or @<8f1c2d3e-0a1b-4c5d-9e8f-001122334455>', mode: 'Discuss during Meeting', remarks: hostile })
  const meeting = meetingOf({ pi: 'PI 26.4 <i>', builtBy: 'Rita Gomez <rita.gomez@example.com>', features: meetingFeatures(evil, () => done([comment(1, '2026-10-02T09:00:00Z', text, `Ken <ken.ito@example.com>`)]), setup, start, 'PI 26.4') })
  const html = await buildMeetingHtml(meeting)
  // Exactly one script element — the navigation — and no markup from the data.
  assert.equal(html.match(/<script/gi).length, 1)
  assert.equal(html.match(/<\/script>/gi).length, 1)
  const tags = html.match(/<[a-z][^<>]*>/gi)
  assert.deepEqual(tags.map((tag) => tag.replace(/"[^"]*"/g, `""`)).filter((tag) => /^<(?:img|b|i|a|iframe|object|embed|link|form|base|math)\b|\son[a-z]+=|\s(?:src|href|action|poster|srcset|style)=/i.test(tag)), [])
  // PIR-51: the only SVG is the file's own charts (role="img", drawn by the builder), never markup from the data.
  assert.ok(tags.filter((tag) => /^<svg\b/i.test(tag)).every((tag) => /^<svg class="(?:chart|key)"/.test(tag)))
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt; and &quot;&lt;/script&gt;&lt;img src=x onerror=alert(2)&gt;&quot; &amp; &#39;quotes&#39;'))
  // Display names only: no e-mail address, no identity id.
  assert.doesNotMatch(html, /@example\.com|8f1c2d3e-0a1b/)
  assert.match(html, /mail \[email\] or \[id\]/)
  assert.match(html, /Built 26 Nov 2026, 14:30 CET by Rita Gomez</)
  assert.match(html, /Review by Ken, /)
  // No external address and nothing that loads: no http(s), no src, href, link, iframe, object or url().
  assert.doesNotMatch(html, /https?:|url\(|@import/i)
  // The policy of the interactive HTML file: only this script and these styles, by hash; nothing else.
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)[1]
  assert.match(csp, /^default-src 'none'; script-src 'sha256-[A-Za-z0-9+/]{43}='; style-src 'sha256-[A-Za-z0-9+/]{43}='; img-src data:; base-uri 'none'; form-action 'none'$/)
  const script = /<script>([\s\S]*)<\/script>/.exec(html)[1], style = /<style>([\s\S]*?)<\/style>/.exec(html)[1]
  assert.ok(csp.includes(`'sha256-${await sha256Base64(script)}'`) && csp.includes(`'sha256-${await sha256Base64(style)}'`))
  assert.equal(script, inlineScript(script))
  // The title carries the PI, the build date and time; the keyboard and print are part of the file.
  assert.match(html, /<title>PI Review Meeting — PI 26.4 &lt;i&gt; · 26 Nov 2026, 14:30 CET<\/title>/)
  for (const key of ["'ArrowRight'", "'ArrowLeft'", "'Home'", "'End'", "'Escape'"]) assert.ok(script.includes(key), key)
  assert.match(style, /@page\{size:1280px 720px;margin:0\}/)
  assert.match(style, /@media print\{[^@]*\.slide,\.js \.slide,\.js \.slide\.current\{[^}]*break-inside:avoid;break-after:page/)
  // A file of this version is recognised; a changed one is not (Open refuses it).
  assert.equal(await isMeetingHtml(html), true)
  assert.equal(await isMeetingHtml(html.replace("script-src 'sha256-", "script-src 'unsafe-inline' 'sha256-")), false)
  assert.equal(await isMeetingHtml(`<!-- -->${html}`), false)
  assert.equal(await isMeetingHtml(html.replace(script, 'alert(1)').replace(/script-src 'sha256-[^']+'/, `script-src 'sha256-${await sha256Base64('alert(1)')}'`)), false)
})

test('PIR-43: names and text are cleaned of e-mail addresses and identity ids', () => {
  assert.equal(displayName('Rita Gomez <rita.gomez@example.com>'), 'Rita Gomez')
  assert.equal(displayName('rita.gomez@example.com'), 'Unknown')
  assert.equal(displayName(''), 'Unknown')
  assert.equal(scrub('ask @<0a1b2c3d-1111-2222-3333-444455556666> or a.b@example.org'), 'ask [id] or [email]')
})

test('PIR-47: the file path in the Git data repository, and only such paths (TC-PIR-45)', () => {
  const at = new Date(2026, 10, 26, 9, 5)
  assert.equal(meetingPi('Project\\PI 26.4'), 'PI 26.4')
  assert.equal(meetingPi('Project\\PI 2026.4'), 'PI 2026.4')
  assert.equal(meetingTitle('PI 26.4'), 'PI Review Meeting — PI 26.4')
  assert.equal(meetingFolder('PI 26.4'), 'pi-review/meetings/PI-26.4')
  assert.equal(meetingPath('PI 26.4', at), 'pi-review/meetings/PI-26.4/PI-Review-Meeting-PI-26.4-2026-11-26-0905.html')
  assert.equal(meetingFileName('PI 26.4', at, ['PI-Review-Meeting-PI-26.4-2026-11-26-0905.html']), 'PI-Review-Meeting-PI-26.4-2026-11-26-0905-2.html')
  assert.equal(meetingBuiltOf('pi-review/meetings/PI-26.4/PI-Review-Meeting-PI-26.4-2026-11-26-0905.html'), '2026-11-26 09:05')
  for (const path of ['pi-review/meetings/PI-26.4/PI-Review-Meeting-PI-26.4-2026-11-26-0905.html', 'pi-review/meetings/PI-26.4/PI-Review-Meeting-PI-26.4-2026-11-26-0905-2.html', meetingPath('Release 7 / Q3', at)]) assert.equal(isMeetingPath(path), true, path)
  for (const path of ['pi-review/meetings/PI-26.4/../../access.json', 'pi-review/meetings/PI-26.4/PI-Review-Meeting-PI-26.5-2026-11-26-0905.html', 'pi-review/meetings/PI-26.4/notes.html', 'planning-data.json', 'pi-review/meetings/PI-26.4/PI-Review-Meeting-PI-26.4-2026-11-26-0905.js', 'x/pi-review/meetings/PI-26.4/PI-Review-Meeting-PI-26.4-2026-11-26-0905.html']) assert.equal(isMeetingPath(path), false, path)
  assert.equal(maxMeetingBytes, 5 * 1024 * 1024)
})

test('PIR-40, PIR-47: who sees Conduct PI Meeting, and why the Git copy is not saved — the download never blocked (TC-PIR-42)', () => {
  // PIR-180 (changed 30 Nov 2026): the holders of “PI Review Meeting: conduct”; the PI Review leads and the form setup
  // holders of an older access.json keep it (tests/pi-meeting-arrange.test.mjs).
  assert.equal(canConductMeeting((action) => action === 'pireview.conduct'), true)
  assert.equal(canConductMeeting((action) => action === 'pireview.post'), false)
  assert.equal(canConductMeeting(() => false), false)
  const ok = { viewingAs: '', rolesMissing: false, isSample: false, connected: true, readOnly: false }
  assert.equal(meetingSaveBlock(ok), '')
  assert.equal(meetingSaveBlock({ ...ok, viewingAs: 'Ken Ito' }), 'Viewing as Ken Ito: the meeting is downloaded only, not saved to Git.')
  assert.equal(meetingSaveBlock({ ...ok, isSample: true }), 'Synthetic sample data is loaded: the meeting is downloaded only, not saved to Git.')
  assert.equal(meetingSaveBlock({ ...ok, connected: false }), 'Git storage is not connected (My settings → Connections): the meeting is downloaded only.')
  assert.equal(meetingSaveBlock({ ...ok, readOnly: true }), 'Your Git token can read but not save: the meeting is downloaded only.')
  assert.equal(meetingSaveBlock({ ...ok, rolesMissing: true }), 'The roles file is not loaded yet: the meeting is downloaded only, not saved to Git.')
})

// PIR-47 (changed 30 Nov 2026): a meeting saved by an earlier released version (its navigation script before KB-229) is the file of today with
// that version's script — rebuilt here from today's script without the lines KB-229 added.
test('PIR-47: a meeting saved by an earlier released version still opens from the app; a script of unknown hash is still refused (TC-PIR-238)', async () => {
  const previous = meetingScript.split('\n').filter((line) => !/var main = doc\.querySelector\('main'\)|KB-229: while the overview|if \(main\) main\.inert|if \(controls\) controls\.inert/.test(line)).join('\n')
  assert.notEqual(previous, meetingScript, 'the earlier script differs from today’s')
  const oldHash = await sha256Base64(inlineScript(previous))
  assert.deepEqual([...earlierMeetingScriptHashes], [oldHash], 'the allow-list holds exactly the script of v14.25.0 … v14.30.1')
  const html = await buildMeetingHtml(meetingOf())
  const script = /<script>([\s\S]*)<\/script>/.exec(html)[1], hash = await sha256Base64(script)
  const old = html.replace(`<script>${script}</script>`, () => `<script>${inlineScript(previous)}</script>`).replace(`'sha256-${hash}'`, `'sha256-${oldHash}'`)
  assert.equal(await isMeetingHtml(old), true, 'a file of the earlier version opens')
  // An unknown script (its own hash in the policy) is refused, also with the earlier head otherwise intact.
  const unknown = 'console.log(1)'
  assert.equal(await isMeetingHtml(html.replace(`<script>${script}</script>`, `<script>${unknown}</script>`).replace(`'sha256-${hash}'`, `'sha256-${await sha256Base64(unknown)}'`)), false)
  assert.equal(await isMeetingHtml(html.replace(`'sha256-${hash}'`, `'sha256-${'A'.repeat(43)}='`)), false, 'an unknown hash')
  // The other checks still apply to an earlier file: no navigating markup (PM-61), the exact head.
  assert.equal(await isMeetingHtml(old.replace('</main>', '<a href="https://elsewhere.example.invalid/">x</a></main>')), false)
  assert.equal(await isMeetingHtml(`<!-- -->${old}`), false)
})

test('PIR-47: Open refuses a saved file with markup planted after the head that navigates or loads — a meta refresh, a link, a frame, a picture (TC-PIR-208)', async () => {
  const html = await buildMeetingHtml(meetingOf())
  assert.equal(await isMeetingHtml(html), true)
  // KB-198 (PM-61): before, only the head was checked, so these opened in the app's origin (scripts stayed blocked).
  const planted = [
    ['<meta http-equiv="refresh" content="0;url=https://elsewhere.example.invalid/">', '</head>'],
    ['<a href="https://elsewhere.example.invalid/">Sign in again</a>', '<main>'],
    ['<iframe srcdoc="x"></iframe>', '<main>'],
    ['<img src="https://elsewhere.example.invalid/x.png">', '<main>'],
    ['<form action="https://elsewhere.example.invalid/"><button>Go</button></form>', '<main>'],
    ['<base href="https://elsewhere.example.invalid/">', '</head>'],
    ['<link rel="prefetch" href="https://elsewhere.example.invalid/">', '</head>'],
    ['<svg><use href="#x"/></svg>', '<main>'],
  ]
  for (const [markup, before] of planted) assert.equal(await isMeetingHtml(html.replace(before, `${markup}${before}`)), false, markup)
  // A meta refresh in place of one of the head's own meta elements (the count unchanged) is refused too.
  assert.equal(await isMeetingHtml(html.replace('<meta name="referrer" content="no-referrer">', '<meta http-equiv="refresh" content="0;url=https://elsewhere.example.invalid/">')), false)
  // PT-21: a refresh in disguise (an entity, a ">" inside quotes), and a link without a space before its attribute.
  for (const meta of ['<meta http-equiv="&#114;efresh" content="0;url=https://elsewhere.example.invalid/">', '<meta name=">" http-equiv="refresh" content="0;url=https://elsewhere.example.invalid/">']) assert.equal(await isMeetingHtml(html.replace('<meta name="referrer" content="no-referrer">', meta)), false, meta)
  assert.equal(await isMeetingHtml(html.replace('<main>', '<main class="x"href="https://elsewhere.example.invalid/">')), false)
  // Text that only reads like such markup stays text (escaped), and the file still opens.
  const typed = await buildMeetingHtml(meetingOf({ pi: 'PI 26.4 <a href="x"> src=y data=z' }))
  assert.equal(await isMeetingHtml(typed), true)
})
