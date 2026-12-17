import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml, meetingSlides, meetingSlideTitle, slideOrder } from '../src/piMeeting.ts'
import { defaultMeetingSettings, defaultPiTitle, defaultTitleDate, maxAuthor, maxDept, maxOrgName, maxPiTitle, maxQms, maxTitleDate, meetingSettingsChanges, meetingSettingsProblems, parseMeetingSettings, sameMeetingSettings, serializeMeetingSettings, slideNotesNote, titlePageFields, usesTitlePage } from '../src/piMeetingSettings.ts'
import { completeHidden, completeOrder, defaultHiddenSlides, defaultSlideOrder, legacySlideOrder, moveKind, readSlides, shownKinds, slideKindLabel } from '../src/piMeetingSlides.ts'
import { builtInFormSetup, parsePiFormSetup, serializePiFormSetup } from '../src/piReviewSetup.ts'

// PIR-104…PIR-107 (TC-PIR-109…TC-PIR-111, TC-PIR-113): the title page, the footer, and the slides rearranged and hidden.
// Synthetic data only: a quality organisation "Example Quality Org", Features of two synthetic Epics.
const review = (move, mode = '') => ({ author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings: 'Calibrate first', struggles: 'Vendor late', move, moveValue: move, movePi: '', mode, reviewMode: mode, remarks: '', fields: [], text: '' })
const features = [
  { id: 201, title: 'Lab rig upgrade', epic: 'Tools', epicId: 100, assignedTo: 'Rita Gomez', state: 'Active', status: 'reviewed', review: review('No', 'Discuss during Meeting') },
  { id: 202, title: 'Fixture library', epic: 'Tools', epicId: 100, assignedTo: 'Ken Ito', state: 'Active', status: 'reviewed', review: review('Yes') },
  { id: 211, title: 'Audit pack', epic: 'Audits', epicId: 110, assignedTo: 'Ken Ito', state: 'Active', status: 'none' },
]
const meetingOf = (settings = defaultMeetingSettings(), extra = {}) => ({ pi: 'PI 26.4', builtAt: '29 Nov 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features, settings, ...extra })
const page = { orgName: 'Example Quality Org', piTitle: 'PI {PI} Review', qms: 'QMS-0042 rev. 3', author: '{builtBy}', dept: 'Quality Engineering', titleDate: '{date}' }
const kinds = (slides) => [...new Set(slides.map((slide) => slide.kind))]

test('PIR-104: the title page — Org name, PI name and number, QMS, Author, Dept, Date in that order, empty ones left out; the Title and Subtitle while it is not in use (TC-PIR-109)', async () => {
  const defaults = defaultMeetingSettings()
  assert.deepEqual(titlePageFields.map((field) => field.label), ['Org name', 'PI name and number', 'QMS', 'Author', 'Dept', 'Date'])
  assert.equal(defaults.piTitle, defaultPiTitle)
  assert.equal(defaultPiTitle, 'PI {PI}')
  assert.equal(defaults.titleDate, defaultTitleDate)
  assert.equal(defaultTitleDate, '{date}')
  for (const key of ['orgName', 'qms', 'author', 'dept']) assert.equal(defaults[key], '')
  // The rule: in use when Org name, QMS, Author or Dept holds a text, or PI name / Date holds one other than its default.
  assert.equal(usesTitlePage(defaults), false, 'a new setup: the Title and Subtitle, as before')
  assert.equal(usesTitlePage({ ...defaults, piTitle: '', titleDate: '' }), false, 'all empty: the Title and Subtitle')
  assert.equal(usesTitlePage({ ...defaults, piTitle: '  PI {PI} ' }), false, 'the default (spaces ignored) does not count')
  for (const change of [{ orgName: 'Example Quality Org' }, { qms: 'QMS-0042' }, { author: 'Rita Gomez' }, { dept: 'Quality' }, { piTitle: 'Increment {PI}' }, { titleDate: '{date}, {time}' }]) assert.equal(usesTitlePage({ ...defaults, ...change }), true, JSON.stringify(change))
  assert.equal(usesTitlePage(undefined), false)

  // An old settings file (Title and Subtitle only, no title-page keys) builds the title slide as before.
  const old = parseMeetingSettings({ title: 'Quarterly review — PI {PI}', subtitle: 'by {builtBy}' })
  assert.equal(usesTitlePage(old), false)
  const before = meetingSlides(meetingOf(old))[0]
  assert.equal(before.title, 'Quarterly review — PI 26.4')
  assert.equal(before.titlePage, undefined)
  assert.match(before.body, /class="lead subtitle[^"]*">by Rita Gomez<\/p>/)
  const oldHtml = await buildMeetingHtml(meetingOf(old))
  assert.match(oldHtml, /<h1>Quarterly review — PI 26\.4<\/h1>/)

  // With the title page: the Org name above the PI name (the h1), then QMS, Author, Dept and Date; no Subtitle.
  const settings = { ...defaults, ...page, subtitle: 'not shown' }
  const slide = meetingSlides(meetingOf(settings))[0]
  assert.deepEqual(slide.titlePage, { org: 'Example Quality Org', name: 'PI 26.4 Review' })
  assert.equal(slide.title, 'PI 26.4 Review')
  assert.equal(meetingSlideTitle(meetingOf(settings)), 'PI 26.4 Review')
  assert.doesNotMatch(slide.body, /not shown/)
  const html = await buildMeetingHtml(meetingOf(settings))
  const title = /<section class="slide slide-title title-page"[\s\S]*?<\/section>/.exec(html)[0]
  const order = ['Example Quality Org', 'PI 26.4 Review', 'QMS-0042 rev. 3', 'Rita Gomez', 'Quality Engineering', '29 Nov 2026'].map((value) => title.indexOf(`>${value}<`))
  assert.ok(order.every((at) => at > 0), `every field shown: ${order}`)
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'in the order Org name, PI name, QMS, Author, Dept, Date')
  assert.match(title, /<p class="org c l1">Example Quality Org<\/p><h1>PI 26\.4 Review<\/h1><\/header>/)
  assert.match(title, /<dl class="title-meta"><div><dt>Author<\/dt><dd class="c l1">Rita Gomez<\/dd><\/div><div><dt>Dept<\/dt><dd class="c l1">Quality Engineering<\/dd><\/div><div><dt>Date<\/dt><dd class="c l1">29 Nov 2026<\/dd><\/div><\/dl>/)
  // Empty fields are left out of the slide.
  const sparse = await buildMeetingHtml(meetingOf({ ...defaults, orgName: 'Example Quality Org', piTitle: '', titleDate: '' }))
  const sparseTitle = /<section class="slide slide-title title-page"[\s\S]*?<\/section>/.exec(sparse)[0]
  assert.doesNotMatch(sparseTitle, /<h1>|title-meta|class="lead qms/)
  assert.match(sparseTitle, /aria-label="1 of \d+: Example Quality Org"/, 'the slide is named by the Org name without a PI name')

  // Saved only when it differs from the defaults; read back the same; the changes name the title slide.
  const saved = serializeMeetingSettings(settings)
  assert.deepEqual({ orgName: saved.orgName, piTitle: saved.piTitle, qms: saved.qms, author: saved.author, dept: saved.dept, titleDate: saved.titleDate }, { ...page, titleDate: defaultTitleDate }, 'PIR-200: every title-page value is written, a missing one as the default')
  const round = parsePiFormSetup(serializePiFormSetup({ ...builtInFormSetup(), meeting: settings })).meeting
  for (const key of Object.keys(page)) assert.equal(round[key], page[key], key)
  assert.deepEqual(meetingSettingsChanges(defaults, { ...defaults, dept: 'Quality' }), ['title slide'])
})

test('PIR-104: the title-page fields — one line, a length cap each, placeholders only from the list; every value escaped (TC-PIR-113)', async () => {
  const defaults = defaultMeetingSettings()
  const caps = { orgName: maxOrgName, piTitle: maxPiTitle, qms: maxQms, author: maxAuthor, dept: maxDept, titleDate: maxTitleDate }
  assert.deepEqual(caps, { orgName: 80, piTitle: 80, qms: 120, author: 80, dept: 80, titleDate: 40 })
  for (const field of titlePageFields) {
    assert.deepEqual(meetingSettingsProblems({ ...defaults, [field.key]: 'x'.repeat(caps[field.key]) }), [], field.label)
    assert.match(meetingSettingsProblems({ ...defaults, [field.key]: 'x'.repeat(caps[field.key] + 1) }).join(' '), new RegExp(`${field.label} is longer than ${caps[field.key]} characters`))
    assert.match(meetingSettingsProblems({ ...defaults, [field.key]: 'a\nb' }).join(' '), new RegExp(`${field.label} is one line`))
    assert.match(meetingSettingsProblems({ ...defaults, [field.key]: '{owner}' }).join(' '), /\{owner\} is not a placeholder/)
  }
  // PM-59 (changed 30 Nov 2026): read tolerantly — the default with a note, never refused.
  assert.match(parseMeetingSettings({ orgName: 7 }).fieldNotes.join(' '), /meeting\.orgName is not a text — the default is used/)
  const long = parseMeetingSettings({ qms: 'x'.repeat(121), author: 'Rita Gomez' })
  assert.deepEqual([long.qms, long.author], [defaults.qms, 'Rita Gomez'])
  assert.match(long.fieldNotes.join(' '), /QMS is longer than 120 characters — the default is used/)
  // Hostile values become text, never markup: on the title slide and in every footer.
  const hostile = { ...defaults, orgName: '<img src=x onerror=alert(1)>', piTitle: '"</h1><script>alert(2)</script>', qms: 'A & B <b>', author: '</dd>{builtBy}', dept: "x' onmouseover='y", footer: '<i>centre</i>' }
  const html = await buildMeetingHtml(meetingOf(hostile))
  assert.equal(html.match(/<script/gi).length, 1, 'only the file’s own script')
  assert.doesNotMatch(html, /<img|<b>|<i>|<\/h1><script/)
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'))
  assert.ok(html.includes('&quot;&lt;/h1&gt;&lt;script&gt;alert(2)&lt;/script&gt;'))
  assert.ok(html.includes('A &amp; B &lt;b&gt;'))
  assert.ok(html.includes('&lt;/dd&gt;Rita Gomez'))
  assert.ok(html.includes('<span class="footer-org">&lt;img src=x onerror=alert(1)&gt;</span>'))
  assert.ok(html.includes('<span class="footer-text">&lt;i&gt;centre&lt;/i&gt;</span>'))
})

test('PIR-105: the footer — no footer on the title slide; the slide number at the left corner, the Org name at the right, the optional centre text (TC-PIR-110)', async () => {
  const defaults = defaultMeetingSettings()
  assert.equal(defaults.footer, '', 'no centre text for a new setup')
  const html = await buildMeetingHtml(meetingOf({ ...defaults, orgName: 'Example Quality Org', footer: 'Confidential · PI {PI}' }))
  const sections = html.split('<section class="slide slide-').slice(1).map((part) => [part, /^[a-z-]+/.exec(part)[0]])
  const total = sections.length
  assert.ok(total > 3)
  assert.equal(sections[0][1], 'title')
  assert.doesNotMatch(sections[0][0], /<footer/, 'no footer on the title slide')
  sections.slice(1).forEach((section, at) => assert.match(section[0], new RegExp(`<footer><span class="slide-number">${at + 2} / ${total}</span><span class="footer-text">Confidential · PI 26\\.4</span><span class="footer-org">Example Quality Org</span></footer>`), section[1]))
  // The number first (left corner), the Org name last (right corner): the grid of the footer.
  assert.match(html, /\.slide footer\{flex:none;display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,2fr\) minmax\(0,1fr\)/)
  assert.match(html, /\.slide-number\{text-align:left/)
  assert.match(html, /\.footer-org\{text-align:right\}/)
  // No Org name: the right corner is empty; no footer text: the centre is empty.
  const bare = await buildMeetingHtml(meetingOf(defaults))
  assert.match(bare, /<footer><span class="slide-number">2 \/ \d+<\/span><span class="footer-text"><\/span><span class="footer-org"><\/span><\/footer>/)
  // A footer text saved by an earlier version stays shown; a file without one (the old default) has no centre text.
  assert.equal(parseMeetingSettings({ footer: 'Confidential · {team}' }).footer, 'Confidential · {team}')
  assert.equal(parseMeetingSettings({}).footer, '')
  // The presenting controls get their own band below the slide (the slide at 92 % of the fit, raised by 4 vh).
  assert.match(html, /\.js \.slide\.current\{[^}]*transform:translate\(-50%,calc\(-50% - 4vh\)\) scale\(calc\(var\(--scale,1\) \* \.92\)\)/)
})

test('PIR-106, PIR-107: the slides rearranged and hidden — Title fixed, group sections one block, read tolerantly, unknown and new kinds (TC-PIR-111)', () => {
  assert.deepEqual(slideOrder, defaultSlideOrder)
  assert.equal(defaultSlideOrder.length + 2, Object.keys(slideKindLabel).length, 'a name for every kind (PIR-166: and the two kinds of the Feature slides, no longer in the list)')
  assert.deepEqual([defaultSlideOrder.includes('discuss'), defaultSlideOrder.includes('reviewed')], [false, false])
  assert.equal(slideKindLabel.team, 'Sections per person')
  assert.equal(slideKindLabel['epic-releases'], 'Releases per Epic')
  const defaults = defaultMeetingSettings()
  assert.deepEqual(defaults.slideOrder, [...defaultSlideOrder])
  // PIR-281: the default flow — the kinds hidden by default (PIR-203: the Sections per person among them); the others shown.
  assert.deepEqual(defaults.hiddenSlides, [...defaultHiddenSlides])
  assert.deepEqual(shownKinds(defaults), ['title', 'agenda', 'group-flow', 'closure', 'topics', 'tools', 'risks', 'improvements', 'ai-initiatives', 'epic-pages', 'actions'], 'the default flow')
  assert.deepEqual(kinds(meetingSlides(meetingOf())), kinds(meetingSlides(meetingOf(undefined))), 'no settings: the same deck')
  // ↑ ↓: the Title never moves and nothing moves above it.
  assert.deepEqual(moveKind(defaultSlideOrder, 'title', 1), [...defaultSlideOrder])
  assert.deepEqual(moveKind(defaultSlideOrder, 'agenda', -1), [...defaultSlideOrder])
  assert.deepEqual(moveKind(defaultSlideOrder, 'actions', 1), [...defaultSlideOrder])
  const moved = moveKind(defaultSlideOrder, 'learnings', -1)
  assert.deepEqual(moved.slice(moved.indexOf('epic-releases'), moved.indexOf('insights') + 1), ['epic-releases', 'learnings', 'not-reviewed', 'struggles', 'insights'])
  // The deck follows the order; a hidden kind is left out; the Title cannot be hidden.
  const order = ['title', 'struggles', 'summary', 'executive', 'not-reviewed']
  const settings = { ...defaults, slideOrder: completeOrder(order), hiddenSlides: completeHidden(['title', 'completion', 'learnings', 'closure']) }
  assert.deepEqual(settings.hiddenSlides, ['closure', 'completion', 'learnings'], 'never the Title')
  const deck = kinds(meetingSlides(meetingOf(settings)))
  // The kinds the list does not name keep their default place (Summary by Epic after the Summary, …).
  assert.deepEqual(deck.slice(0, 8), ['title', 'struggles', 'topics', 'tools', 'risks', 'summary', 'summary-epics', 'executive'], 'a kind the order does not name after its default predecessor')
  assert.equal(deck.at(-1), 'not-reviewed')
  assert.ok(!deck.includes('completion') && !deck.includes('learnings'))
  assert.equal(shownKinds({ hiddenSlides: ['title'] })[0], 'title')
  // Review completion hidden is fine; Features not reviewed hidden: the completion number opens nothing.
  const noList = meetingSlides(meetingOf({ ...defaults, hiddenSlides: ['not-reviewed'] }))
  const everyKind = { ...defaults, hiddenSlides: [] }
  assert.doesNotMatch(noList.find((slide) => slide.kind === 'completion').body, /data-goto/)
  assert.match(meetingSlides(meetingOf(everyKind)).find((slide) => slide.kind === 'completion').body, /data-goto="not-reviewed"/)
  // The sections per person are one kind (PIR-158): moved as one block (each person's divider with their Features).
  const grouped = { ...defaults, hiddenSlides: ['group-flow'], teams: [{ name: 'Quality Tools', short: 'QTL', epics: [100] }, { name: 'Platform Services', short: 'PLS', epics: [110] }], slideOrder: completeOrder(['title', 'team', ...defaultSlideOrder.filter((kind) => kind !== 'team')]) }
  const titles = meetingSlides(meetingOf(grouped)).map((slide) => slide.title)
  // PIR-270: with groups a divider per group in front of its first person (Platform Services: its people all shown under
  // Quality Tools, so its divider is the last item of the sections). PIR-282: while Team dividers and Releases per team is hidden.
  assert.deepEqual(titles.slice(0, 10), ['PI Review Meeting — PI 26.4', 'Quality Tools', 'Ken Ito', '#202 Fixture library', 'Rita Gomez', '#201 Lab rig upgrade', 'Platform Services', 'Agenda', 'Closure', 'Features per team'])
  // Read tolerantly: unknown kinds left out, repeated ones once, the Title first, missing ones (e.g. a kind added by a later
  // version, or one this file never named) at their default place.
  const read = readSlides(['summary', 'pie-chart', 'summary', 'title', 'struggles', 42], ['learnings', 'confetti', 'title'])
  assert.deepEqual(read.notes, [])
  assert.equal(read.slideOrder[0], 'title')
  assert.deepEqual(read.slideOrder.slice(0, 7), ['title', 'agenda', 'group-flow', 'closure', 'groups', 'summary', 'summary-epics'], 'the Agenda, the teams’ blocks, Closure and Features per team at their default place after the Title')
  assert.ok(read.slideOrder.indexOf('struggles') > read.slideOrder.indexOf('summary'), 'the file’s order of the kinds it names kept (each missing kind goes right after its default predecessor)')
  assert.equal(read.slideOrder.filter((kind) => kind === 'summary').length, 1)
  assert.ok(!read.slideOrder.includes('pie-chart'))
  assert.deepEqual([...read.slideOrder].sort(), [...defaultSlideOrder].sort(), 'every kind once')
  assert.deepEqual(read.hiddenSlides, ['learnings'])
  // A kind the file does not name takes its default place: after the nearest earlier kind of the default order.
  const missing = completeOrder(defaultSlideOrder.filter((kind) => kind !== 'groups' && kind !== 'learnings'))
  assert.deepEqual(missing, [...defaultSlideOrder])
  const shuffled = completeOrder(['title', 'struggles', 'summary'])
  assert.deepEqual(shuffled.slice(0, 17), ['title', 'agenda', 'group-flow', 'closure', 'groups', 'struggles', 'insights', 'topics', 'tools', 'risks', 'improvements', 'ai-initiatives', 'epic-pages', 'questions', 'actions', 'summary', 'summary-epics'])
  assert.equal(shuffled.indexOf('learnings'), shuffled.indexOf('not-reviewed') + 1)
  // Not a list: the default, with a note (shown until saved again); a file that names them reads the same back.
  const bad = parseMeetingSettings({ slideOrder: 'summary', hiddenSlides: { learnings: true } })
  // PIR-281: no usable stored order — the default order of the version before this one, the new kinds placed by PIR-107.
  assert.deepEqual(bad.slideOrder, completeOrder(legacySlideOrder))
  assert.deepEqual(bad.slideOrder.filter((kind) => !legacySlideOrder.includes(kind)), ['group-flow', 'closure', 'improvements', 'ai-initiatives', 'epic-pages', 'questions', 'actions'])
  assert.deepEqual(bad.hiddenSlides, [])
  assert.deepEqual(bad.slideNotes, ['The slide order is not a list — the earlier default order is used.', 'The hidden slides are not a list — every slide is shown.'])
  assert.match(slideNotesNote(bad.slideNotes), /^Not all of the slide setup saved in Git can be used: The slide order is not a list/)
  assert.deepEqual([serializeMeetingSettings(defaults).slideOrder, serializeMeetingSettings(defaults).hiddenSlides], [defaults.slideOrder, [...defaultHiddenSlides]], 'PIR-200, PIR-203: the default order and the default hidden kinds are written')
  const out = serializeMeetingSettings(settings)
  assert.deepEqual(out.hiddenSlides, ['closure', 'completion', 'learnings'])
  assert.deepEqual(out.slideOrder, settings.slideOrder, 'the whole order written')
  const back = parsePiFormSetup(serializePiFormSetup({ ...builtInFormSetup(), meeting: settings })).meeting
  assert.deepEqual(back.slideOrder, settings.slideOrder)
  assert.deepEqual(back.hiddenSlides, settings.hiddenSlides)
  assert.equal(sameMeetingSettings(back, settings), true)
  assert.deepEqual(meetingSettingsChanges(defaults, settings), ['slides'])
})
