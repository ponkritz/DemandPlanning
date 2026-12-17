import test from 'node:test'
import assert from 'node:assert/strict'
import { buildMeetingHtml, groupedThemes, isMeetingHtml, meetingRisks, meetingSlides, moreThemesText, noRisksText, personThemeMax, risksNotRead, similarThemes, slideMakers, slideOrder } from '../src/piMeeting.ts'
import { deckPlan, buildMeetingPptx } from '../src/piMeetingPptx.ts'
import { meetingLook } from '../src/piMeetingHtmlTemplate.ts'
import { defaultMeetingSettings, parseMeetingSettings, serializeMeetingSettings } from '../src/piMeetingSettings.ts'
import { completeOrder, defaultHiddenSlides, defaultSlideOrder, hiddenKindsOf, legacySlideOrder, shownKinds, slideKindLabel, slideKindNote } from '../src/piMeetingSlides.ts'
import { emptyArrangement, scopedKinds } from '../src/piMeetingArrange.ts'
import { parsePiFormSetup, serializePiFormSetup, builtInFormSetup } from '../src/piReviewSetup.ts'
import { unzip } from '../src/xlsx.ts'
import { syntheticDeckTemplate } from '../e2e/deckTemplate.mjs'

// PIR-201…PIR-204 (7 Dec 2026): Learnings and Struggles per person as a table with the titles of the Features, points of
// similar wording as one point, the per-person slides in the place of the Feature slides (Sections per person hidden by
// default) and the Risks slide — in the HTML deck and the .pptx. Synthetic data only: three people of "Example Quality
// Org", their Features of two synthetic Epics and five risks.
const review = (learnings, struggles, extra = {}) => ({ author: 'Rita Gomez', date: '20 Nov 2026, 10:00 CET', from: 'Headings', learnings, struggles, move: 'No', moveValue: 'No', movePi: '', mode: 'Discuss during Meeting', reviewMode: 'Discuss during Meeting', remarks: '', fields: [], text: '', ...extra })
const feature = (id, title, assignedTo, learnings, struggles, extra = {}) => ({ id, title, epic: id < 210 ? 'Tools' : 'Audits', epicId: id < 210 ? 100 : 110, assignedTo, state: 'Active', status: 'reviewed', review: review(learnings, struggles, extra.review), ...(extra.feature ?? {}) })
const features = [
  feature(201, 'Lab rig upgrade', 'Rita Gomez', 'Book the rig early\nReuse the fixtures', 'Vendor delivered late\nThe test rig was available'),
  feature(202, 'Fixture library', 'Rita Gomez', 'book the rig EARLY.', 'The vendor delivered late\nThe test rig was not available\nSprint 3 was too short'),
  feature(203, 'Calibration plan', 'Rita Gomez', 'None', 'Sprint 5 was too short\nvendor delivered late!', { review: { from: 'Keywords' } }),
  feature(204, 'Supplier audit pack', 'Ken Ito', 'Start the audit pack in the first sprint', 'None'),
  feature(211, 'Audit checklist', 'Ana Silva', 'None', 'Lab was busy'),
  { id: 212, title: 'Old review only', epic: 'Audits', epicId: 110, assignedTo: 'Ana Silva', state: 'Active', status: 'none' },
]
const risks = [
  { id: 'r-bbbbbbbbbbbb', title: 'Vendor may slip again', description: 'The firmware delivery has slipped twice.', features: [{ id: 202, title: 'Fixture library (old title)' }, { id: 201, title: 'Lab rig upgrade' }], by: 'Rita Gomez', at: '2026-12-02T09:30:00Z' },
  { id: 'r-aaaaaaaaaaaa', title: 'Lab booked out in January', description: '', features: [], by: 'Rita Gomez <rita.gomez@example.com>', at: '2026-12-02T15:00:00Z' },
  { id: 'r-cccccccccccc', title: 'Audit date not confirmed', description: 'Waiting for the notified body.', features: [{ id: 211, title: 'Audit checklist' }, { id: 999, title: 'Feature of another PI' }], by: 'Ana Silva', at: '2026-12-05T08:00:00Z' },
  { id: 'r-dddddddddddd', title: 'Only one calibrated rig', description: 'A failure stops every test.', features: [{ id: 201, title: 'Lab rig upgrade' }], by: 'Rita Gomez', at: '2026-11-20T08:00:00Z' },
  { id: 'r-eeeeeeeeeeee', title: 'Risk of another PI', description: 'Not for this deck.', features: [{ id: 999, title: 'Feature of another PI' }], by: 'Ken Ito', at: '2026-12-01T08:00:00Z' },
]
// PIR-281: these tests are about the per-person tables, the Risks slide and the deck of the version before the default
// flow — its order, with only the Sections per person hidden (and Closure, a kind new in PIR-281).
const deckBefore = () => ({ ...defaultMeetingSettings(), slideOrder: completeOrder(legacySlideOrder), hiddenSlides: ['team', 'closure'] })
const meetingOf = (settings = deckBefore(), extra = {}) => ({ pi: 'PI 26.4', builtAt: '7 Dec 2026, 10:00 CET', builtBy: 'Rita Gomez', start: '2026-09-01', features, settings, risks, ...extra })
const plain = (html) => html.replace(/<(div|span) class="c l\d+"(?: title="[^"]*")?>([\s\S]*?)<\/\1>(?=<\/t[dh]>)/g, '$2')
const rowsOf = (body) => [...plain(body).matchAll(/<tr(?: class="([^"]*)")?>(.*?)<\/tr>/g)].filter((match) => !/scope="col"/.test(match[2])).map((match) => `${match[1] ?? ''}: ${match[2].replace(/<\/t[dh]><t[dh][^>]*>/g, ' | ').replace(/<[^>]+>/g, '')}`)
const decoder = new TextDecoder()
const slideTexts = async (bytes) => { const files = await unzip(bytes); return [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort((a, b) => Number(/\d+/.exec(a.slice(16))[0]) - Number(/\d+/.exec(b.slice(16))[0])).map((name) => { const xml = decoder.decode(files.get(name)); return { xml, texts: [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((match) => match[1]) } }) }

test('PIR-202: points of similar wording are one point — 80 % of the letter pairs against the first spelling, at least 12 letters and digits, the same numbers and the same number of negation words; never a Learning with a Struggle', () => {
  // The examples of the requirement.
  assert.equal(similarThemes('Vendor delivered late', 'The vendor delivered late'), true)
  assert.equal(similarThemes('The test rig was available', 'The test rig was not available'), false, 'a negation word more')
  assert.equal(similarThemes('The test rig was available', 'The test rig wasn’t available'), false, 'a word ending in n’t is a negation word')
  assert.equal(similarThemes('Sprint 3 was too short', 'Sprint 5 was too short'), false, 'other numbers')
  assert.equal(similarThemes('We had 2 rigs for 3 teams', 'We had 3 rigs for 2 teams'), false, 'the same numbers in another order')
  // The same point by the rule of PIR-199 joins whatever its length; similar wording needs 12 letters and digits on both sides.
  assert.equal(similarThemes('Book  early!', 'book early'), true)
  assert.equal(similarThemes('vendor late', 'vendors late'), false, 'under 12 letters and digits: only the same point joins')
  assert.equal(similarThemes('Vendor delivered late', 'Lab was busy all month'), false)
  // Rita Gomez's Struggles: by Feature ID then line; each joins the first earlier point; the first spelling is shown.
  const rita = features.filter((entry) => entry.assignedTo === 'Rita Gomez')
  assert.deepEqual(groupedThemes(rita, 'struggles').map((item) => `${item.text} | ${item.titles.join(', ')}${item.suggested ? ' (suggested)' : ''}`), [
    'Vendor delivered late | Lab rig upgrade, Fixture library, Calibration plan',
    'The test rig was available | Lab rig upgrade',
    'The test rig was not available | Fixture library',
    'Sprint 3 was too short | Fixture library',
    'Sprint 5 was too short | Calibration plan (suggested)',
  ])
  // "(suggested)" only when every copy is a keyword guess; "None" is left out; the Learnings are grouped on their own.
  assert.deepEqual(groupedThemes(rita, 'learnings').map((item) => [item.text, item.ids, item.suggested]), [['Book the rig early', [201, 202], false], ['Reuse the fixtures', [201], false]])
  // Against the first spelling, not against a point that joined it: C is like B (which joined A) but not like A.
  const chain = ['Vendor delivered the rig late', 'The vendor delivered the test rig late', 'The vendor delivered the test rig too late again'].map((line, at) => ({ id: at + 1, title: `F${at + 1}`, status: 'reviewed', review: { learnings: '', struggles: line, from: 'Headings' } }))
  assert.equal(similarThemes(chain[0].review.struggles, chain[1].review.struggles) && similarThemes(chain[1].review.struggles, chain[2].review.struggles) && !similarThemes(chain[0].review.struggles, chain[2].review.struggles), true)
  assert.deepEqual(groupedThemes(chain, 'struggles').map((item) => item.ids), [[1, 2], [3]])
  // The Learnings and Struggles slides of PIR-45 are not grouped.
  assert.equal(slideMakers.struggles(meetingOf())[0].body.match(/endor delivered late/g).length, 3)
})

test('PIR-201: Learnings and Struggles per person as a table — Point and Features (the Feature titles by ID, joined with ", "), a heading row per list, rows on the list’s colour, at most 4 lines a cell with the full text as tooltip, at most 2 slides', async () => {
  const slides = meetingSlides(meetingOf()).filter((slide) => slide.kind === 'person-themes')
  assert.deepEqual(slides.map((slide) => `${slide.eyebrow} | ${slide.title}`), ['LEARNINGS AND STRUGGLES · 1 OF 3 | Ana Silva', 'LEARNINGS AND STRUGGLES · 2 OF 3 | Ken Ito', 'LEARNINGS AND STRUGGLES · 3 OF 3 | Rita Gomez'])
  assert.deepEqual(rowsOf(slides[2].body), [
    'group: Learnings',
    'tone-learnings: Book the rig early | Lab rig upgrade, Fixture library',
    'tone-learnings: Reuse the fixtures | Lab rig upgrade',
    'group: Struggles',
    'tone-struggles: Vendor delivered late | Lab rig upgrade, Fixture library, Calibration plan',
    'tone-struggles: The test rig was available | Lab rig upgrade',
    'tone-struggles: The test rig was not available | Fixture library',
    'tone-struggles: Sprint 3 was too short | Fixture library',
    'tone-struggles: Sprint 5 was too short (suggested) | Calibration plan',
  ])
  assert.match(slides[2].body, /<th scope="col"><span class="c l1">Point<\/span><\/th><th scope="col"><span class="c l1">Features<\/span><\/th>/)
  assert.doesNotMatch(slides.map((slide) => slide.body).join(''), /#20\d|class="fid"|class="columns"/, 'titles, not "#id"; one table, not side by side')
  // The heading row of a list without points is left out.
  assert.deepEqual(rowsOf(slides[0].body), ['group: Struggles', 'tone-struggles: Lab was busy | Audit checklist'])
  assert.deepEqual(rowsOf(slides[1].body), ['group: Learnings', 'tone-learnings: Start the audit pack in the first sprint | Supplier audit pack'])
  // The colours of PIR-100 reach the rows in the file.
  const html = await buildMeetingHtml(meetingOf())
  assert.match(html, /tr\.tone-learnings td\{background:#[0-9a-f]{6}\}/)
  assert.equal(await isMeetingHtml(html), true)
  // A long point and many Feature titles: at most 4 lines each, the full text as the cell's tooltip.
  const long = 'This point is written out at great length so that it cannot fit the four lines a point may take on the slide. '.repeat(6).trim()
  const wide = Array.from({ length: 30 }, (_, at) => feature(300 + at, `Feature with a rather long title number ${at + 1}`, 'Lee Park', long, 'None'))
  const cut = meetingSlides(meetingOf(undefined, { features: wide })).filter((slide) => slide.kind === 'person-themes')
  assert.equal(cut.length, 1)
  assert.match(cut[0].body, /<td><div class="c l4" title="This point is written out[^"]*">This point/)
  assert.match(cut[0].body, /<td><div class="c l4" title="Feature with a rather long title number 1, Feature with a rather long title number 2, [^"]*number 30">/)
  // More rows than two slides hold: the longer list is cut from its end; the table runs on with its heading row "(continued)".
  const many = Array.from({ length: 60 }, (_, at) => feature(400 + at, `Feature ${at + 1}`, 'Lee Park', `Learning about topic ${String.fromCharCode(65 + (at % 26))}${at} of the calibration work`, at < 3 ? `Struggle with supplier ${at + 1} during the build` : 'None'))
  const two = meetingSlides(meetingOf(undefined, { features: many })).filter((slide) => slide.kind === 'person-themes')
  assert.deepEqual(two.map((slide) => slide.title), ['Lee Park (1 of 2)', 'Lee Park (2 of 2)'])
  assert.equal(two.length, personThemeMax)
  assert.match(two[1].body, /<tr class="group"><th scope="colgroup" colspan="2"><div class="c l1">Learnings <small>\(continued\)<\/small><\/div><\/th><\/tr>/)
  const all = two.flatMap((slide) => rowsOf(slide.body))
  const more = all.find((row) => /\+ \d+ more/.test(row))
  assert.match(more, /^tone-learnings more: \+ \d+ more — on the Learnings slides \| $/, 'the Learnings were cut; Sections per person hidden, the Learnings slides shown')
  assert.equal(all.filter((row) => row.startsWith('tone-learnings:')).length + Number(/\+ (\d+) more/.exec(more)[1]), 60, 'every Learning shown or counted')
  assert.equal(all.filter((row) => row.startsWith('tone-struggles:')).length, 3, 'the shorter list is whole')
  assert.ok(two.every((slide) => slide.item === two[0].item), 'one person: one item of the kind in Conduct')
  // The last row names where the rest is: the Feature slides while Sections per person is shown, else the Learnings /
  // Struggles slides while that kind is shown, else nothing.
  const shown = { ...defaultMeetingSettings(), hiddenSlides: [] }
  assert.equal(moreThemesText(meetingOf(shown), 'struggles', 4), '+ 4 more — on the Feature slides')
  assert.equal(moreThemesText(meetingOf(), 'struggles', 4), '+ 4 more — on the Struggles slides')
  assert.equal(moreThemesText(meetingOf({ ...defaultMeetingSettings(), hiddenSlides: ['team', 'learnings'] }), 'learnings', 1), '+ 1 more')
  assert.equal(moreThemesText(meetingOf(undefined, { only: scopedKinds }), 'learnings', 2), '+ 2 more', 'a scoped deck has neither')
  assert.equal(moreThemesText(meetingOf(undefined, { arrangement: { ...emptyArrangement(), shown: ['person:rita gomez'] } }), 'learnings', 2), '+ 2 more — on the Feature slides', 'shown again for this PI in Conduct')
})

test('PIR-203: the per-person slides take the place of the Feature slides — Sections per person hidden by default, Learnings and Struggles per person right after it, Risks last; a saved setup keeps its own', () => {
  // PIR-281: the order of the version before is kept as a constant (a file without a stored order keeps it); the default
  // flow hides more kinds — the Sections per person among them, Learnings and Struggles per person still right after it.
  assert.deepEqual(legacySlideOrder, ['title', 'agenda', 'groups', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'topics', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'team', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'tools', 'insights', 'risks'])
  assert.deepEqual(slideOrder, [...defaultSlideOrder])
  assert.deepEqual([defaultSlideOrder.indexOf('person-themes') - defaultSlideOrder.indexOf('team'), defaultSlideOrder.indexOf('risks') - defaultSlideOrder.indexOf('tools')], [1, 1])
  const defaults = defaultMeetingSettings()
  assert.deepEqual(defaults.hiddenSlides, [...defaultHiddenSlides])
  assert.ok(defaultHiddenSlides.includes('team') && defaultHiddenSlides.includes('person-themes'))
  assert.equal(slideKindNote.team, 'one divider per Assigned To and their Features, as one block (with teams, a divider before each team’s people while Team dividers and Releases per team is hidden) — hidden by default')
  assert.equal(slideKindLabel.risks, 'Risks')
  // The deck with only the Sections per person hidden: no divider and no Feature slide, the per-person tables.
  {
    const meeting = meetingOf()
    const kinds = [...new Set(meetingSlides(meeting).map((slide) => slide.kind))]
    assert.deepEqual(kinds, ['title', 'summary', 'summary-epics', 'executive', 'completion', 'pi-trend', 'repeat', 'topics', 'releases', 'hours', 'utilization', 'trends', 'long-running', 'person-themes', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'tools', 'risks'])
    assert.equal(deckPlan(meeting).some((entry) => entry.from === 'group' || entry.from === 'feature'), false, 'PIR-112: the .pptx has no person dividers and no Feature slides')
  }
  // PIR-281: the default deck (a setup never saved, or no settings at all) — no divider, no Feature slide, and the default flow.
  for (const meeting of [meetingOf(defaults), { ...meetingOf(), settings: undefined }]) {
    assert.deepEqual([...new Set(meetingSlides(meeting).map((slide) => slide.kind))], ['title', 'closure', 'topics', 'tools', 'risks'])
    assert.equal(deckPlan(meeting).some((entry) => entry.from === 'group' || entry.from === 'feature'), false)
  }
  assert.deepEqual(hiddenKindsOf(undefined), [...defaultHiddenSlides])
  // Ticking Show brings the dividers and the Feature slides back, the per-person tables right after them.
  const shown = [...new Set(meetingSlides(meetingOf({ ...defaults, hiddenSlides: [] })).map((slide) => slide.kind))]
  assert.deepEqual(shown.slice(shown.indexOf('team'), shown.indexOf('team') + 3), ['team', 'discuss', 'person-themes'])
  // … and so does showing a person's section again for one PI in Conduct.
  const again = meetingSlides(meetingOf(undefined, { arrangement: { ...emptyArrangement(), shown: ['person:rita gomez'] } }))
  assert.deepEqual(again.filter((slide) => slide.kind === 'team').map((slide) => slide.title), ['Rita Gomez'])
  // A saved setup keeps its Feature slides: stored in full (PIR-200) and used as stored.
  const saved = parsePiFormSetup(serializePiFormSetup({ ...builtInFormSetup(), meeting: { ...defaults, hiddenSlides: [], slideOrder: completeOrder(['title', 'summary', 'team', 'epic-releases', 'not-reviewed', 'learnings', 'struggles', 'person-themes']) } })).meeting
  assert.deepEqual(saved.hiddenSlides, [])
  assert.ok(saved.slideOrder.indexOf('person-themes') > saved.slideOrder.indexOf('struggles'), 'its own order kept')
  assert.equal(shownKinds(saved).includes('team'), true)
  // A file saved before PIR-200 (only what differed) names no hidden kinds: it hides none — not the new default.
  const before = parseMeetingSettings({ accent: '#1b5e20' })
  assert.deepEqual(before.hiddenSlides, [])
  assert.equal(meetingSlides(meetingOf(before)).some((slide) => slide.kind === 'team'), true)
  assert.deepEqual(serializeMeetingSettings(before).hiddenSlides, [], 'and stays so at its next save')
  // Only a setup that keeps no meeting settings follows the new default.
  assert.equal(parsePiFormSetup(serializePiFormSetup(builtInFormSetup())).meeting, undefined)
  assert.deepEqual(parseMeetingSettings(undefined).hiddenSlides, [...defaultHiddenSlides])
  // A saved order without the kinds: Learnings and Struggles per person right after Sections per person, Risks at its default place (PIR-107).
  const older = completeOrder(['title', 'summary', 'learnings', 'team', 'struggles', 'not-reviewed'])
  assert.equal(older.indexOf('person-themes'), older.indexOf('team') + 1)
  // PIR-227, PIS-04, PIR-281: Insights, Topics, Tools and Risks, which this older order never names, after the Struggles in the default order.
  assert.deepEqual(older.slice(older.indexOf('struggles'), older.indexOf('struggles') + 5), ['struggles', 'insights', 'topics', 'tools', 'risks'])
  // The texts no longer point to a Feature slide while the sections are hidden.
  const tiles = (meeting) => meetingSlides(meeting).find((slide) => slide.kind === 'summary').body
  const offline = features.map((entry) => entry.id === 204 ? { ...entry, review: { ...entry.review, mode: 'Review Offline', reviewMode: 'Review Offline' } } : entry)
  assert.match(tiles(meetingOf(undefined, { features: offline })), /Review Offline<\/dt><dd><strong>1<\/strong><small class="c l1">no Feature slide<\/small>/)
  assert.doesNotMatch(tiles(meetingOf(undefined, { features: offline })), /one slide each|listed, no Feature slide/)
  const withSections = tiles(meetingOf({ ...defaults, hiddenSlides: [] }, { features: offline }))
  assert.match(withSections, /<small class="c l1">listed, no Feature slide<\/small>/)
  assert.match(withSections, /<small class="c l1">one slide each, next<\/small>/)
  // PIR-181: a scoped Review also holds the per-person tables of its Features and the Risks slide.
  assert.deepEqual([...scopedKinds], ['title', 'team', 'person-themes', 'not-reviewed', 'risks'])
  const mine = features.filter((entry) => entry.assignedTo === 'Ken Ito')
  const scoped = meetingSlides(meetingOf(undefined, { features: mine, only: scopedKinds }))
  assert.deepEqual(scoped.map((slide) => `${slide.kind}: ${slide.title}`), ['title: PI Review Meeting — PI 26.4', 'person-themes: Ken Ito', 'not-reviewed: Features not reviewed', 'risks: Risks'])
  // … with only the risks that name a Feature in scope and those that name no Feature.
  assert.deepEqual(meetingRisks(meetingOf(undefined, { features: mine, only: scopedKinds })).map((risk) => risk.title), ['Lab booked out in January'])
})

test('PIR-204: the Risks slide — the open risks that name a Feature of the PI or no Feature, by recorder then day, the Feature titles of this PI’s data, run on without a limit; none recorded and not read say so', async () => {
  const slides = meetingSlides(meetingOf()), at = slides.findIndex((slide) => slide.kind === 'risks')
  assert.equal(at, slides.length - 1, 'last in the default order')
  const slide = slides[at]
  assert.deepEqual([slide.eyebrow, slide.title], ['RISKS · 4 OPEN', 'Risks'])
  assert.deepEqual([...plain(slide.body).matchAll(/<th scope="col">(.*?)<\/th>/g)].map((match) => match[1]), ['Risk', 'Description', 'Features', 'Recorded by', 'Recorded'])
  // By the recorder (the people order of PIR-158), then the day (oldest first), then the risk's id; a risk that names only
  // Features of other PIs is left out; the title in this PI's data, else the one stored with the risk; "—" without any.
  const listed = meetingRisks(meetingOf())
  assert.deepEqual(listed.map((risk) => [risk.title, risk.features, risk.by]), [
    ['Audit date not confirmed', 'Audit checklist, Feature of another PI', 'Ana Silva'],
    ['Only one calibrated rig', 'Lab rig upgrade', 'Rita Gomez'],
    ['Lab booked out in January', '—', 'Rita Gomez'],
    ['Vendor may slip again', 'Lab rig upgrade, Fixture library', 'Rita Gomez'],
  ])
  assert.match(listed[0].day, /2026/)
  assert.match(listed[0].day, /\b5\b/)
  const rows = rowsOf(slide.body)
  assert.equal(rows.length, 4)
  assert.match(rows[3], /^: Vendor may slip again \| The firmware delivery has slipped twice\. \| Lab rig upgrade, Fixture library \| Rita Gomez \| /)
  // Only display names, never an e-mail address; every value escaped.
  const hostile = [{ title: '<img src=x onerror=alert(1)>', description: 'mail ken.ito@example.com "now"', features: [], by: 'Ken Ito <ken.ito@example.com>', at: '2026-12-03T10:00:00Z' }]
  const html = await buildMeetingHtml(meetingOf(undefined, { risks: hostile }))
  assert.doesNotMatch(html, /@example\.com|<img/)
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/)
  assert.match(html, /<td><div class="c l1">Ken Ito<\/div><\/td>/)
  assert.equal(await isMeetingHtml(html), true)
  // Risk at most 2 lines, Description wraps to its full text up to 12 lines (changed 14 Dec 2026, TC-PIR-358), the full
  // text as the tooltip only when even that is not enough.
  const wordy = [{ title: 'A risk title that is far too long for the two lines the column gives it on the slide of the meeting, so it is cut', description: 'A description that goes on. '.repeat(30).trim(), features: [], by: 'Rita Gomez', at: '2026-12-03T10:00:00Z' }]
  const cut = meetingSlides(meetingOf(undefined, { risks: wordy })).at(-1).body
  assert.match(cut, /<td><div class="c l2" title="A risk title that is far too long[^"]*">/)
  assert.match(cut, /<td><div class="c l12" title="A description that goes on\.[^"]*">/)
  // A description of a few hundred characters (as in the product owner's example) is shown whole: no clamp shorter than
  // its lines, no tooltip, so nothing is cut.
  const medium = [{ title: 'Competence & Training', description: 'New teams onboarding to the way of working do not have any trainings. During one of the releases a lot of requirements were found to be mapped incorrectly and the root cause was that new third-party team members had no training on the mapping rules.', features: [], by: 'Rita Gomez', at: '2026-12-03T10:00:00Z' }]
  const whole = meetingSlides(meetingOf(undefined, { risks: medium })).at(-1).body
  const cell = whole.match(/<td><div class="c l(\d+)"([^>]*)>New teams onboarding/)
  assert.ok(cell, 'the description cell')
  assert.ok(Number(cell[1]) > 4, `more than four lines given (${cell[1]})`)
  assert.doesNotMatch(cell[2], /title=/, 'not cut: no tooltip')
  // Many risks: the table runs on over further slides, "(n of N)", without a cap; one item in Conduct.
  const many = Array.from({ length: 70 }, (_, index) => ({ id: `r-${String(index).padStart(12, '0')}`, title: `Risk ${index + 1}`, description: 'Something may go wrong.', features: [{ id: 201, title: 'Lab rig upgrade' }], by: 'Rita Gomez', at: '2026-12-03T10:00:00Z' }))
  const run = meetingSlides(meetingOf(undefined, { risks: many })).filter((entry) => entry.kind === 'risks')
  assert.ok(run.length >= 3, `${run.length} slides`)
  assert.deepEqual(run.map((entry) => entry.title), run.map((_, index) => `Risks (${index + 1} of ${run.length})`))
  assert.ok(run.every((entry) => entry.eyebrow === 'RISKS · 70 OPEN'))
  assert.equal(run.flatMap((entry) => rowsOf(entry.body)).length, 70, 'every risk on a slide')
  assert.deepEqual(run.flatMap((entry) => rowsOf(entry.body)).slice(0, 2).map((row) => row.split(' | ')[0]), [': Risk 1', ': Risk 2'], 'the same recorder and day: by the risk’s id')
  // None recorded (also: only risks of other PIs) and not read.
  const text = (meeting) => meetingSlides(meeting).filter((entry) => entry.kind === 'risks').map((entry) => entry.body.replace(/<[^>]+>/g, ''))
  assert.equal(noRisksText, 'No open risks were recorded for the Features of this PI.')
  assert.deepEqual(text(meetingOf(undefined, { risks: undefined })), [noRisksText])
  assert.deepEqual(text(meetingOf(undefined, { risks: [risks[4]] })), [noRisksText])
  assert.deepEqual(text(meetingOf(undefined, { risks: 'not-read', risksNote: risksNotRead.sample })), ['The risks are not read with sample data.'])
  assert.deepEqual(text(meetingOf(undefined, { risks: 'not-read', risksNote: risksNotRead.noGit })), ['The risks are read from Git storage, which is not connected.'])
  assert.deepEqual(text(meetingOf(undefined, { risks: 'not-read', risksNote: risksNotRead.failed('HTTP 503 <b>') })), ['The risks could not be read from Git storage (HTTP 503 &lt;b&gt;).'])
  assert.equal(meetingSlides(meetingOf(undefined, { risks: 'not-read', risksNote: risksNotRead.sample })).some((entry) => entry.kind === 'person-themes'), true, 'the meeting is built all the same')
  // Hidden in the Slides list: no Risks slide.
  assert.equal(meetingSlides(meetingOf({ ...defaultMeetingSettings(), hiddenSlides: ['team', 'risks'] })).some((entry) => entry.kind === 'risks'), false)
})

test('PIR-201, PIR-204, PIR-112: the .pptx and the HTML deck in the team’s template hold the per-person tables and the Risks slide in the Slides order — native tables, the rows on their colours, the not-read text', async () => {
  const meeting = meetingOf()
  const plan = deckPlan(meeting)
  assert.deepEqual(plan.map((entry) => entry.from === 'native' ? entry.slide.kind : entry.from), meetingSlides(meeting).map((slide) => slide.kind), 'the same slides in the same order as the HTML deck')
  for (const template of [null, syntheticDeckTemplate()]) {
    const deck = await buildMeetingPptx(meeting, template, new Date('2026-12-07T10:00:00Z'))
    const slides = await slideTexts(deck.bytes)
    // Rita Gomez's table: the heading rows across both columns, each point with its Feature titles, the list's colour.
    const ritaAt = plan.findIndex((entry) => entry.from === 'native' && entry.slide.kind === 'person-themes' && entry.slide.title === 'Rita Gomez')
    const rita = slides[ritaAt]
    assert.match(rita.xml, /<a:tbl>/)
    const joined = rita.texts.join('|')
    assert.match(joined, /Rita Gomez/)
    assert.match(joined, /Point\|Features\|Learnings\|Book the rig early\|Lab rig upgrade, Fixture library\|Reuse the fixtures\|Lab rig upgrade\|Struggles\|Vendor delivered late\|Lab rig upgrade, Fixture library, Calibration plan\|/)
    assert.match(joined, /Sprint 5 was too short \(suggested\)\|Calibration plan/)
    assert.match(rita.xml, /<a:tc gridSpan="2">[\s\S]*?<a:t>Learnings<\/a:t>/)
    assert.match(rita.xml, /<a:t>Book the rig early<\/a:t>[\s\S]*?<a:tcPr[^>]*><a:solidFill><a:srgbClr val="E8F5E9"\/>/, 'a Learning on the Learnings colour')
    assert.match(rita.xml, /<a:t>Vendor delivered late<\/a:t>[\s\S]*?<a:tcPr[^>]*><a:solidFill><a:srgbClr val="FDECEA"\/>/, 'a Struggle on the Struggles colour')
    // The Risks slide: the last of the deck's own slides (the template's closing slide after it).
    const riskAt = plan.findIndex((entry) => entry.from === 'native' && entry.slide.kind === 'risks')
    assert.equal(riskAt, plan.length - 1)
    const risk = slides[riskAt].texts.join('|')
    assert.match(risk, /RISKS · 4 OPEN/)
    assert.match(risk, /Risk\|Description\|Features\|Recorded by\|Recorded\|Audit date not confirmed\|Waiting for the notified body\.\|Audit checklist, Feature of another PI\|Ana Silva\|/)
    assert.match(risk, /Vendor may slip again\|The firmware delivery has slipped twice\.\|Lab rig upgrade, Fixture library\|Rita Gomez\|/)
    assert.doesNotMatch(slides.map((slide) => slide.texts.join('|')).join('|'), /Risk of another PI|@example\.com/)
  }
  // Not read: the reason on the slide of the .pptx too.
  const unread = { ...meeting, risks: 'not-read', risksNote: risksNotRead.noGit }
  const deck = await slideTexts((await buildMeetingPptx(unread, null, new Date('2026-12-07T10:00:00Z'))).bytes)
  assert.match(deck[deckPlan(unread).findIndex((entry) => entry.from === 'native' && entry.slide.kind === 'risks')].texts.join('|'), /Risks\|The risks are read from Git storage, which is not connected\./)
  // The HTML deck in the team's template draws both kinds as the deck's own slides (PIR-167).
  const drawn = await meetingLook(meeting, syntheticDeckTemplate({ look: true }))
  assert.ok(drawn.look, drawn.notes.join(' '))
  const html = await buildMeetingHtml(meeting, drawn.look)
  assert.match(html, /<section class="slide slide-person-themes"[^>]*aria-label="\d+ of \d+: Rita Gomez">/)
  assert.match(html, /<section class="slide slide-risks"[^>]*aria-label="\d+ of \d+: Risks">/)
  assert.match(html, /<table class="t person-themes" aria-label="Learnings and Struggles of Rita Gomez">/)
  assert.equal(await isMeetingHtml(html), true)
})
