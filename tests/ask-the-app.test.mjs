import test from 'node:test'
import assert from 'node:assert/strict'
import { readRequirements } from '../scripts/traceability.mjs'
import { parseChange } from '../scripts/release-changes.mjs'
import { pages } from '../src/pages/registry.ts'
import { adminSections, settingsPages, settingsDestination } from '../src/settingsTabs.ts'
import { actionGroups, matchActions, pageCommands, pageTasks } from '../src/askActions.ts'
import { actions } from '../src/access.ts'
import { settingsCatalogue } from '../src/pageSettings.ts'
import { adminActions, normalize } from '../src/askHelp.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { questions, score } from './ask-questions.mjs'
import { abbreviations, comparison, distance, nearest } from '../src/askWords.ts'
import { answer, askSourceWeights, brief, buildIndex, conceptsOf, conceptSubject, conceptWeight, featureHeadings, findConcept, maxConceptTargets, maxBriefChars, isCapabilityQuestion, isRetired, maxPassageChars, maxRelated, search, shorten, splitDocument, stem, targetsOf, terms, whereFrom } from '../src/askTheApp.ts'
import { parseMarkdown } from '../src/markdown.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const source = (file, label, inDocs = true) => ({ file, label, inDocs, weight: askSourceWeights[file], source: read(file === 'README.md' ? file : `docs/${file}`) })
const sources = [source('USER-GUIDE.md', 'User guide'), source('README.md', 'README', false), source('REQUIREMENTS-SPECIFICATION.md', 'Requirements')]
const index = buildIndex(sources)
const doc = (text, file = 'USER-GUIDE.md') => ({ file, label: file === 'USER-GUIDE.md' ? 'User guide' : 'Requirements', inDocs: true, weight: 1, source: text })

test('HLP-03: words of a question — lower case, no common words, the same light stemming on both sides; ＋ and → are not words (TC-HLP-01)', () => {
  assert.deepEqual(terms('How do I add a broadcast?'), ['add', 'broadcast'])
  assert.deepEqual(terms('Where can I find the Backlog Health page'), ['backlog', 'health', 'pag'])
  assert.deepEqual(terms('＋ Add broadcast… → Pages & reports'), ['add', 'broadcast', 'pag', 'report'])
  for (const [a, b] of [['add', 'adding'], ['add', 'added'], ['broadcast', 'broadcasts'], ['write', 'writing'], ['store', 'stored'], ['entry', 'entries'], ['box', 'boxes']]) assert.equal(stem(a), stem(b), `${a} / ${b}`)
  assert.equal(stem('access'), 'access', 'a double s stays')
  assert.deepEqual(terms('how do I'), [], 'nothing left: no question to search')
})

test('HLP-02: a document → passages at headings, bold lead-ins and requirement rows; anchors are the Documentation page\'s heading ids; Contents left out (TC-HLP-02)', () => {
  const guide = splitDocument(doc(['# Guide', '', '## Contents', '', '- [Broadcasts](#broadcasts)', '', '## Broadcasts', '', '**Admin → Pages & reports → Broadcasts** holds the list.', '', '1. Choose **＋ Add broadcast…**.', '', '**End a broadcast** [BRD-05]', '', 'Choose End now.', '', '## Broadcasts', '', 'A second heading of the same name.', '', '![A picture](user-guide/images/x.png)'].join('\n')))
  assert.deepEqual(guide.map((entry) => [entry.title, entry.anchor]), [['Broadcasts', 'broadcasts'], ['End a broadcast', 'broadcasts'], ['Broadcasts', 'broadcasts-1']], 'the lead-in sentence stays with its heading; a title-only lead-in starts a passage; ids as parseMarkdown gives them')
  assert.equal(guide[0].text, 'Admin → Pages & reports → Broadcasts holds the list.\n1. Choose ＋ Add broadcast….', 'plain text, list lines numbered')
  assert.deepEqual(guide[1].trail, ['Broadcasts', 'End a broadcast'])
  assert.ok(!guide.some((entry) => /Contents/.test(entry.title)), 'the Contents list is left out')
  assert.ok(!guide[2].text.includes('picture') && !guide[2].text.includes('png'), 'images are left out')
  // The anchors are the ids the Documentation page gives its headings (the whole document parsed at once).
  const ids = new Set(parseMarkdown(sources[0].source).filter((block) => block.kind === 'heading').map((block) => block.id))
  for (const entry of index.passages.filter((one) => one.file === 'USER-GUIDE.md')) assert.ok(ids.has(entry.anchor), `${entry.title}: #${entry.anchor}`)
  // A requirement row is a passage of its own, titled by its ID and its bold lead-in.
  const rows = splitDocument(doc(['## 5.60 Broadcasts (BRD)', '', '| ID | Requirement | Ver. | Pri. | Trace |', '|---|---|---|---|---|', '| BRD-04 | **Add a broadcast.** ＋ Add broadcast… opens the pop-up. | T | M | UC-57 |', '| BRD-05 | End now ends it. | T | M | UC-57 |'].join('\n'), 'REQUIREMENTS-SPECIFICATION.md'))
  assert.deepEqual(rows.map((entry) => entry.title), ['BRD-04 Add a broadcast', 'BRD-05'])
  assert.equal(rows[0].text, 'Add a broadcast. ＋ Add broadcast… opens the pop-up.', 'the requirement text only, not Ver. / Pri. / Trace')
  assert.equal(whereFrom(rows[0]), 'Requirements › 5.60 Broadcasts (BRD) › BRD-04')
  // The README's list of what is implemented: one passage per bold-led item.
  const readme = splitDocument({ ...doc(['## Current baseline', '', '- **Backlog Health** (what the Scrum Master needs)', '- **People & access** holds the roles'].join('\n')), file: 'README.md', label: 'README', inDocs: false })
  assert.deepEqual(readme.map((entry) => entry.title), ['Backlog Health', 'People & access'])
  // In the User guide a list of bold-led items stays with the sentence that introduces it.
  const list = splitDocument(doc(['## Backlog Health', '', '**Data & governance → Backlog Health** lists:', '', '- **In older Sprints** — open work.', '- **Unassigned** — nobody.'].join('\n')))
  assert.deepEqual(list.map((entry) => entry.title), ['Backlog Health'])
  assert.equal(list[0].text, 'Data & governance → Backlog Health lists:\n• In older Sprints — open work.\n• Unassigned — nobody.')
})

test('HLP-04: ranking — the User guide first for "how do I add a broadcast"; at least half of the words; at most three; best first (TC-HLP-03)', () => {
  const hits = search(index, 'how do I add a broadcast')
  assert.equal(hits.length, 3)
  assert.equal(hits[0].passage.file, 'USER-GUIDE.md', 'a User guide passage first')
  assert.match(hits[0].passage.title, /broadcast/i)
  assert.deepEqual(hits[0].passage.trail.slice(0, 2), ['Admin', 'Broadcasts'], 'the how-to section, not the release history')
  // Release history ("What's new", "New in …") ranks well below the how-to sections, and is still found alone.
  for (const question of ['how do I add a broadcast', 'how do I connect Azure DevOps', 'where do I find Backlog Health', 'how do I create a feature']) {
    const top = search(index, question)[0]
    assert.ok(!top.passage.trail.some((part) => /^(what's new|new in )/i.test(part)), `${question}: ${whereFrom(top.passage)}`)
  }
  const history = buildIndex([doc("## What's new\n\n### New in Admin\n\n**Broadcasts** [BRD-01]\n\nAdd a broadcast in Admin.\n\n## Admin\n\n### Broadcasts\n\nAdd a broadcast here.")])
  assert.deepEqual(search(history, 'add a broadcast').map((hit) => hit.passage.trail[0]), ['Admin', "What's new"])
  assert.ok(history.passages.find((entry) => entry.trail[0] === "What's new").weight <= 0.3)
  assert.ok(hits.every((hit, at) => at === 0 || hits[at - 1].score >= hit.score), 'best first')
  const health = search(index, 'where do I find Backlog Health')[0]
  assert.equal(whereFrom(health.passage), 'User guide › Reports › Backlog Health')
  assert.match(health.text, /\n• In older Sprints/, 'the whole section, not only its first line')
  assert.equal(search(index, 'what is View as')[0].passage.title, 'View as (Admins)', 'its title said in the question')
  assert.equal(search(index, 'how do I connect Azure DevOps')[0].passage.title, 'Connect Azure DevOps: one PAT per server')
  // The source weight: the same passage in the README and the User guide — the guide first.
  const twin = buildIndex([doc('## Broadcasts\n\nAdd a broadcast here.'), { ...doc('## Broadcasts\n\nAdd a broadcast here.'), file: 'README.md', label: 'README', inDocs: false, weight: askSourceWeights['README.md'] }])
  assert.deepEqual(search(twin, 'add a broadcast').map((hit) => hit.passage.docLabel), ['User guide', 'README'])
  // At least half of the question's words.
  const small = buildIndex([doc('## Alpha\n\nalpha beta.\n\n## Gamma\n\ngamma delta.')])
  assert.deepEqual(search(small, 'alpha gamma delta').map((hit) => hit.passage.title), ['Gamma'], 'two of three words: counted; one of three: not')
  assert.deepEqual(search(small, 'xyzzy'), [])
})

test('HLP-05: the places a passage names — Admin → Settings page → section and bold pages of the menu, in order, at most three, never a hidden page (TC-HLP-04)', () => {
  assert.deepEqual(targetsOf('As an Admin open **Admin → Pages & reports → Broadcasts** and choose **＋ Add broadcast…**.'), [{ kind: 'settings', tab: 'pages', section: 'broadcasts', label: 'Pages & reports → Broadcasts' }])
  assert.deepEqual(targetsOf('Settings → People & access lists them.'), [{ kind: 'settings', tab: 'resources', label: 'People & access' }])
  assert.deepEqual(targetsOf('**Data & governance → Backlog Health** lists, then **Time Writing**.').map((target) => target.label), ['Backlog Health', 'Time Writing'])
  assert.deepEqual(targetsOf('**KPI tracker** is hidden; **Risks** is not.').map((target) => target.label), ['Risks'], 'hidden pages are never offered')
  assert.deepEqual(targetsOf('**Risks**, **Improvements**, **AI Initiatives** and **Backlogs**').length, 3, 'at most three')
  assert.deepEqual(targetsOf('Backlog Health without bold, and **Backlog Health** twice: **Backlog Health**').length, 1, 'once each, only in bold')
  assert.deepEqual(targetsOf('Admin → Pages & reports → Records'), [{ kind: 'settings', tab: 'pages', label: 'Pages & reports' }], 'an unknown section: the Settings page alone')
  const hit = search(index, 'how do I add a broadcast').find((one) => one.passage.file === 'USER-GUIDE.md')
  assert.ok(hit.targets.some((target) => target.kind === 'settings' && target.tab === 'pages' && target.section === 'broadcasts'))
})

test('HLP-06: plain text — no Markdown marks, no HTML, at most 900 characters cut at a line or sentence; the source path (TC-HLP-05)', () => {
  const [entry] = splitDocument(doc('## Links\n\nSee **bold**, *it*, `code` and [the guide](USER-GUIDE.md#links) <b>not html</b> ![img](x.png).'))
  assert.equal(entry.text, 'See bold, it, code and the guide <b>not html</b> .', 'marks gone; an HTML tag stays visible text, never markup')
  const long = Array.from({ length: 60 }, (_, at) => `Sentence ${at} is here.`).join(' ')
  const cut = shorten(long)
  assert.ok(cut.length <= maxPassageChars + 2 && cut.endsWith('. …'), cut.slice(-20))
  assert.equal(shorten('short'), 'short')
  for (const question of ['how do I add a broadcast', 'where do I find Backlog Health', 'export to Excel']) {
    for (const hit of search(index, question)) {
      assert.doesNotMatch(hit.text, /\*\*|!\[|\]\(/, `${question}: no Markdown in ${whereFrom(hit.passage)}`)
      assert.ok(hit.text.length <= maxPassageChars + 2)
    }
  }
  // The panel renders passages as text children only (no innerHTML, no Markdown renderer).
  const panel = read('src/components/AskTheApp.tsx')
  assert.doesNotMatch(panel, /dangerouslySetInnerHTML|innerHTML|<Markdown/)
  assert.match(panel, /<p className="ask-text">\{all \? entry\.text : entry\.brief\}<\/p>/)
})

test('HLP-07, HLP-08: what the app can do — the README areas; a question the documents do not answer (TC-HLP-06)', () => {
  for (const question of ['What can the app do?', 'what are its capabilities', 'What is the app for?', 'what does this app do']) assert.ok(isCapabilityQuestion(question), question)
  assert.ok(!isCapabilityQuestion('how do I add a broadcast'))
  const reply = answer(index, 'What can the app do?')
  assert.equal(reply.kind, 'capabilities')
  assert.ok(reply.features.includes('Broadcasts') && reply.features.includes('On-Demand pages'))
  assert.ok(!reply.features.includes('Desktop downloads') && !reply.features.includes('Versions, build identity and Force Update'), 'not the build and deployment headings')
  assert.equal(reply.intro.passage.title, 'What the app is for')
  assert.deepEqual(featureHeadings('## Run\n\n### Desktop downloads\n\n## Data\n\n### Broadcasts\n\n### Broadcasts'), ['Broadcasts'])
  assert.deepEqual(answer(index, 'xyzzy plugh frobnicate'), { kind: 'none' })
  assert.deepEqual(answer(index, 'how do I'), { kind: 'none' }, 'only common words')
})

test('HLP-09: in the browser only — the answer code makes no request and holds no key; the drawer loads on demand (TC-HLP-09)', () => {
  for (const file of ['src/askTheApp.ts', 'src/components/AskTheApp.tsx']) {
    const code = read(file)
    assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\/|localStorage|sessionStorage|indexedDB/, `${file}: no request, no storage`)
  }
  const shell = read('src/App.tsx')
  assert.match(shell, /\{askOpen && <Suspense fallback=\{null\}><AskTheApp nav=\{askNav\}/)
  assert.doesNotMatch(shell, /from '\.\/components\/AskTheApp'/, 'never imported by the shell itself')
  assert.match(read('src/appModules.ts'), /export const AskTheApp = lazy\(\(\) => import\('\.\/components\/AskTheApp'\)/)
  // HLP-01: shown with the User guide's condition; the drawer never asks to discard.
  assert.match(shell, /\{allowed\('docs'\) && <button type="button" className="ghost ask-button" onClick=\{\(\) => setAskOpen\(true\)\}>Ask the app<\/button>\}/)
  assert.match(read('src/components/AskTheApp.tsx'), /<Drawer eyebrow="HELP · DOCUMENTS OF THIS BUILD" title="Ask the app" onClose=\{onClose\} guard=\{false\}/)
  // HLP-05, HLP-06: only places the person may open; the Documentation link only with the Documentation page.
  assert.match(shell, /canOpen: \(target: AskTarget\) => target\.kind === 'page' \? allowed\(target\.page\) : settingsPageAllowed\(target\.tab\)/)
  assert.match(shell, /\.\.\.\(allowed\('docs'\) \? \{ openDoc: openDocAt \} : \{\}\)/)
})

test('HLP-06, HLP-10: the short form — lead line and numbered steps, at most 320 characters; the User guide screenshot of the passage or its section (TC-HLP-10)', () => {
  assert.equal(brief('Add a broadcast. It is shown to everyone.\n1. Open Admin. Then wait.\n2. Choose Add.\nA note that is not a step.'), 'Add a broadcast.\n1. Open Admin.\n2. Choose Add.', 'the lead sentence and the first sentence of each step')
  assert.equal(brief('Backlog Health lists:\n• One.\n• Two.\n• Three.\n• Four.'), 'Backlog Health lists:\n• One.\n• Two.\n• Three.', 'without steps: the first three bullets')
  const many = brief(['Lead line.', ...Array.from({ length: 12 }, (_, at) => `${at + 1}. Step number ${at + 1} with some words to make it long enough to count.`)].join('\n'))
  assert.ok(many.length <= maxBriefChars + 160 && many.endsWith('…'), many)
  for (const question of ['how do I add a broadcast', 'how do I connect Azure DevOps', 'where do I find Backlog Health']) {
    const top = search(index, question)[0]
    assert.ok(top.brief.length > 0 && top.brief.length < top.text.length + 1 && top.brief.length <= maxBriefChars + 160, question)
    assert.doesNotMatch(top.brief, /\*\*|!\[|\]\(/)
  }
  // Pictures: the passage's own image, else its section's first; only from the User guide; the alt text of the document.
  const pictures = splitDocument(doc(['## Backlog Health', '', '**Data & governance → Backlog Health** lists:', '', '![Backlog Health](user-guide/images/backlog-health.png)', '', '**Fix Time Writing titles…** renames them.', '', '## Other', '', 'No picture here.'].join('\n')))
  assert.deepEqual(pictures.map((entry) => entry.image), [{ alt: 'Backlog Health', src: 'user-guide/images/backlog-health.png' }, { alt: 'Backlog Health', src: 'user-guide/images/backlog-health.png' }, undefined])
  assert.equal(splitDocument({ ...doc('## A\n\n![x](user-guide/images/home.png)\n\nText.'), file: 'README.md', label: 'README', inDocs: false })[0].image, undefined, 'README passages have no pictures')
  const health = search(index, 'where do I find Backlog Health')[0]
  assert.equal(health.passage.image?.src, 'user-guide/images/backlog-health.png')
  // Every picture an answer can show is a file of the build (DOC-13), never an address from elsewhere.
  for (const entry of index.passages.filter((one) => one.image)) assert.match(entry.image.src, /^user-guide\/images\/[\w.-]+\.png$/, entry.image.src)
  const panel = read('src/components/AskTheApp.tsx')
  assert.match(panel, /const src = entry\.passage\.image \? mediaUrl\(entry\.passage\.image\.src\) : undefined/, 'only through the build\'s own media files')
  assert.match(panel, /More answers \(\{hits\.length - first\}\)/)
})

test('HLP-11: tasks, corrections and safe fallback (TC-HLP-11)', () => {
  for (const q of ['How to log time?', 'timesheet', 'time sheet', 'Where do I enter my hours?', 'How do I record PTO?']) {
    assert.equal(answer(index, q).targets[0].page, 'activities', q)
  }
  for (const [q, expected] of [
    ['How many hours did I log last week?', /weekly/], ['Show me open risks', /status/],
    ['Who is overloaded this month?', /Team overview/], ['How do I reset my password?', /account provider/],
    ['How can I export to Excel?', /toolbar/], ['What does NPRA mean?', /non-project/],
    ['What is my capacity?', /My dashboard/], ['How do I change my PAT?', /Connections/],
  ]) assert.match(answer(index, q).text, expected, q)
  assert.deepEqual(answer(index, 'capcity').choices, ['capacity'])
  assert.equal(answer(index, 'capacity').choices.length, 3)
  assert.equal(answer(index, 'reset xyzzy123').kind, 'none')
  assert.equal(answer(index, 'Where is my dashboard?').hits[0].targets[0].page, 'mydash')
  assert.equal(answer(index, 'Edit selected rows').hits[0].passage.title, 'Edit selected rows')
})

test('HLP-12: only the supplied local status determines the checks (TC-HLP-12)', () => {
  const page = 'activities'
  assert.match(answer(index, 'What can I do here?', { page }).source, /Time Writing/)
  assert.match(answer(index, 'Why can’t I edit my hours?', { page }).text, /lock/)
  assert.match(answer(index, 'Why is Save disabled?', { page, viewingAs: true }).text, /View as/)
  assert.match(answer(index, 'Why is Save disabled?', { page: 'ondemand', gitConnected: false }).text, /disconnected/)
  assert.match(answer(index, 'Why is my data missing?', { page, scopeHidden: true }).text, /hidden/)
  assert.match(answer(index, 'Why is my data missing?', { page, hasItems: false }).text, /No work items/)
  assert.doesNotMatch(read('src/askHelp.ts'), /fetch\(|XMLHttpRequest|localStorage|sessionStorage|https?:/)
})

test('HLP-13: every active requirement, menu page and settings section is indexed (TC-HLP-13)', () => {
  const active = new Set(readRequirements().detailed.filter(r => !r.retired).map(r => r.id))
  assert.ok(active.size > 0)
  for (const id of active) {
    const hit = answer(index, id.toLowerCase()).hits?.[0]
    assert.ok(hit?.passage.text && hit.passage.title.split(' ')[0] === id, id)
  }
  assert.deepEqual(index.destinations.filter(t => t.kind === 'page' && !t.tab).map(t => t.page), pages.filter(p => !p.hidden).map(p => p.id))
  for (const { key } of settingsPages) {
    assert.deepEqual(index.destinations.filter(t => t.kind === 'settings' && t.tab === key).map(t => t.section), [undefined, ...adminSections[key].flatMap(s => [s.key, ...(s.children ?? []).map(c => c.key)])])
    assert.equal(settingsDestination(key, 'not-a-section', () => true), undefined)
    for (const section of adminSections[key]) for (const child of section.children ?? []) {
      assert.equal(settingsDestination(key, child.key, () => true)?.child.key, child.key)
      if (child.needs?.length) assert.equal(settingsDestination(key, child.key, () => false), undefined)
    }
  }
  const notes = readdirSync(new URL('../docs/changes/', import.meta.url))
    .filter(file => file.endsWith('.md') && file !== 'README.md')
    .map(file => parseChange(read('docs/changes/' + file), file))
  const released = read('docs/RELEASE-NOTES.md')
  const actual = buildIndex(sources, [...notes.map(n => n.body), released])
  // The User guide's own section comes first, the feature's requirement next.
  assert.deepEqual(answer(actual, 'Edit selected rows on On-Demand pages').hits.slice(0, 2).map((hit) => [hit.passage.file, hit.passage.title.split(' ')[0]]), [['USER-GUIDE.md', 'Edit'], ['REQUIREMENTS-SPECIFICATION.md', 'OND-160']])
  for (const { file, bump, body } of notes) {
    if (bump === 'patch') continue
    for (const line of body.split('\n').filter(line => line.startsWith('- '))) {
      const label = /^- \*\*([^*]+)\*\*/.exec(line)?.[1]
      const id = line.match(/\b[A-Z][A-Z0-9]*-\d+\b/)?.[0]
      assert.ok(label && active.has(id), file + ' needs a bold feature name and active ID in ' + line)
      const entry = actual.aliases.get(normalize(label))
      assert.ok(entry && (entry.title.startsWith(id + ' ') || normalize(entry.title) === normalize(label) || entry.title === id), file + ' missing or conflicting label ' + label)
      assert.ok(answer(actual, label).hits?.some(hit => hit.passage === entry), file + ' cannot find ' + label)
    }
  }
  const note = '- **Future workflow** — select the new button (ZZZ-101).'
  const spec = doc('# Spec\n\n| ID | Requirement |\n|---|---|\n| ZZZ-101 | A new action. |', 'REQUIREMENTS-SPECIFICATION.md')
  for (const change of [note, '## v99.0.0\n\n' + note]) {
    assert.equal(answer(buildIndex([spec], [change]), 'Future workflow').hits[0].passage.title, 'ZZZ-101')
  }
})

test('HLP-14: Admin and Broadcast requests use registered targets (TC-HLP-14)', () => {
  assert.deepEqual(answer(index, 'Admin settings').targets, index.destinations.filter(t => t.kind === 'settings'))
  for (const q of ['broadcast', 'Add a new broadcast', 'Show me existing broadcasts', 'List broadcasts']) {
    assert.deepEqual(answer(index, q).targets.map(t => [t.tab, t.section]), [['pages', 'broadcasts']])
  }
  assert.equal(answer(index, 'How do I add a broadcast?').kind, 'passages')
})

test('HLP-15: every Admin section declares actions and every page editor uses its own capability (TC-HLP-15)', () => {
  const all = () => true, none = () => false
  const destinations = index.destinations.filter(t => t.kind === 'settings')
  for (const { key } of settingsPages) {
    for (const section of adminSections[key].flatMap(s => [s, ...(s.children ?? [])])) {
      const target = destinations.find(t => t.tab === key && t.section === section.key)
      assert.ok(target, section.label)
      const actions = adminActions(target, all)
      assert.equal(actions[0].kind, 'open')
      assert.ok(['view', 'catalogue'].includes(section.actions) || section.actions?.length, section.label)
      if (section.actions === 'catalogue') assert.ok(actions.some(a => a.kind === 'editor'), section.label)
      if (section.needs?.length) assert.deepEqual(adminActions(target, none), [], section.label)
      if (Array.isArray(section.actions)) for (const command of section.actions) {
        assert.ok(actions.some(a => a.label === command.label), command.label)
        assert.ok(!adminActions(target, none).some(a => a.label === command.label), command.label)
      }
    }
  }
  for (const setting of Object.values(settingsCatalogue)) {
    const t = destinations.find(t => t.tab === setting.tab && t.section === (setting.sub ?? setting.section))
    const offered = can => adminActions(t, can).some(a => a.id === setting.id)
    assert.ok(offered(all), setting.id)
    assert.equal(offered(right => !setting.change.includes(right)), false, setting.id)
    assert.ok(answer(index, 'Edit ' + setting.label).targets?.some(target => target === t), setting.label)
  }
  assert.equal(answer(index, 'My capacity').targets[0].page, 'mydash')
  const lists = answer(index, 'New team list').targets[0]
  assert.deepEqual(adminActions(lists, right => right === 'setup.values').map(a => a.kind), ['open'])
  assert.deepEqual(adminActions(lists, right => right === 'lists.manage').map(a => a.kind), ['open', 'listDraft'])
  const target = answer(index, 'Edit capacity roles').targets[0]
  assert.deepEqual(adminActions(target, right => right === 'people.capacityRoles').map(a => a.label), ['Capacity', 'Edit Capacity roles'])
  const risks = answer(index, 'Edit fields of risks').targets[0]
  assert.deepEqual(adminActions(risks, right => right === 'risks.manage').map(a => a.label), ['Risks', 'Edit Fields of risks'])
  for (const flags of [{ gitReadOnly: true }, { gitConnected: false }, { sample: true }]) {
    const broadcast = answer(index, 'Broadcast', { page: 'home', ...flags }).targets[0]
    assert.deepEqual(adminActions(broadcast, right => right === 'broadcast.manage').map(a => a.kind), ['open', 'broadcastDraft'])
  }
})

test('HLP-16: page, feature, editor and custom page capabilities follow the live viewer (TC-HLP-16)', () => {
  const launched = []
  const grants = new Set()
  const allowed = new Set(['home', 'activities', 'ondemand'])
  const item = { id: 'abc', label: 'Resource mapping', kind: 'table', rows: false, anyRow: false, editAll: false, setup: false,
    build: false, open: () => launched.push('open'), add: () => launched.push('add') }
  const source = {
    allowed: id => allowed.has(id), can: key => grants.has(key), viewingAs: false, writableBacklog: true,
    open: (page, command) => launched.push([page, command]), edit: id => launched.push(id), custom: [item],
    views: [], records: [{ key: 'risk', label: 'Record Risk', onClick: () => launched.push('risk') }],
    profile: [{ key: 'future', label: 'Future menu action', onClick: () => launched.push('future') }],
  }
  const find = q => matchActions(actionGroups(source), q)?.[0]
  assert.equal(find('Record a risk'), undefined)
  assert.equal(find('Add a new activity'), undefined)
  assert.equal(find('Add row to Resource mapping'), undefined)
  assert.equal(find('Edit selected rows'), undefined)
  assert.equal(find('KPI tracker'), undefined)
  assert.equal(find('Time Writing').settings.length, 0)
  find('Future menu action').buttons[0].run()
  allowed.add('risks')
  grants.add('azure.write')
  grants.add('work.hours')
  grants.add('capacity.settings')
  find('Add activity').buttons.find(b => b.label === 'Add a new activity').run()
  find('Record a risk').buttons.find(b => b.label === 'Record Risk').run()
  assert.ok(find('Time Writing').tasks.includes('Enter hours'))
  item.rows = true
  find('Add a row to Resource mapping').buttons.find(b => b.label === 'Add row').run()
  assert.deepEqual(launched, ['future', ['activities', 'activity'], 'risk', 'add'])
  assert.equal(find('Resource mapping').tasks.includes('Upload Excel'), false)
  item.kind = 'query'
  assert.equal(find('Add row to Resource mapping'), undefined)
  item.kind = 'dashboard'
  assert.deepEqual(find('Resource mapping').tasks, [])
  item.build = true
  assert.deepEqual(find('Resource mapping').tasks, ['Edit dashboard'])
  allowed.delete('ondemand')
  assert.equal(find('Resource mapping'), undefined)
  grants.clear()
  assert.equal(find('Add activity'), undefined)
  assert.equal(find('Time Writing').tasks.length, 0)
  assert.deepEqual(Object.keys(pageTasks).sort(), pages.map(p => p.id).sort())
  const full = actionGroups({ ...source, can: () => true, allowed: () => true, addPage: () => {} })
  for (const page of pages.filter(p => !p.hidden && p.id !== 'admin')) assert.ok(full.some(g => g.key === page.id), page.id)
  for (const command of Object.values(pageCommands)) {
    assert.ok(full.find(g => g.key === command.page).buttons.some(b => b.label === command.label))
  }
  // Specialized checks are supplied by the profile, custom-page and release registries.
  // The automatic DP sprint policy has no interactive command.
  const covered = new Set(['access.viewAs', 'ondemand.setup', 'ondemand.edit', 'dashboards.build', 'work.bulk', 'work.milestoneSprints'])
  for (const tasks of Object.values(pageTasks)) for (const [, ...rights] of tasks) rights.forEach(r => covered.add(r))
  for (const def of [...Object.values(pageCommands), ...Object.values(settingsCatalogue)]) (def.needs ?? def.change).forEach(r => covered.add(r))
  for (const section of Object.values(adminSections).flat().flatMap(s => [s, ...(s.children ?? [])])) {
    section.needs?.forEach(r => covered.add(r))
    if (Array.isArray(section.actions)) for (const cmd of section.actions) cmd.needs.forEach(r => covered.add(r))
  }
  assert.deepEqual(actions.map(a => a.key).filter(key => !covered.has(key)), [], 'Register new capabilities in Ask the app')
  assert.doesNotMatch(read('src/askActions.ts'), /fetch\(|localStorage|sessionStorage|https?:/)
})

test('HLP-17: every concept of the User guide is the top answer to "concept of <area>" and "what is <area>", formatted, with places that exist (TC-HLP-17)', () => {
  const guide = sources[0].source.replace(/\r\n?/g, '\n') // a Windows checkout has CRLF line ends
  const chapter = guide.split('\n## Concepts\n')[1].split('\n## ')[0]
  const headings = [...chapter.matchAll(/^### (.+ concept)$/gm)].map((match) => match[1])
  assert.ok(headings.length >= 55, `at least 55 concepts: ${headings.length}`)
  assert.deepEqual(index.concepts.map((concept) => concept.title), headings, 'every concept heading of the chapter, in order')
  const menu = new Set(pages.filter((page) => !page.hidden && page.id !== 'admin').map((page) => page.label))
  const tabs = new Map(settingsPages.map((tab) => [tab.label, tab.key]))
  for (const concept of index.concepts) {
    // The shape of the product owner's example: one sentence, 3–6 bullets "**Term:** one line", one closing sentence.
    assert.ok(concept.lead && !concept.lead.includes('\n'), `${concept.title}: one sentence of what it is`)
    assert.ok(concept.items.length >= 3 && concept.items.length <= 6, `${concept.title}: ${concept.items.length} bullets`)
    for (const item of concept.items) assert.ok(item.term && item.text && !/\*\*|\]\(/.test(item.text), `${concept.title}: ${item.term} — a bold term and one line of plain text`)
    assert.ok(concept.closing, `${concept.title}: a closing sentence`)
    // Ask the app finds it first for the two questions of the coverage rule, and for a few more ways of asking.
    for (const question of [`concept of ${concept.area}`, `what is ${concept.area}`, `What is the ${concept.area}?`, `${concept.area} concept`, `explain ${concept.area}`, `how does ${concept.area} work`]) {
      const reply = answer(index, question)
      assert.equal(reply.kind, 'passages', question)
      assert.equal(reply.hits[0].concept?.title, concept.title, question)
      assert.equal(reply.hits[0].passage.anchor, concept.anchor, `${question}: Open in the User guide opens its section`)
      assert.ok(reply.hits.length <= 3 && reply.hits.slice(1).every((hit) => hit.passage !== reply.hits[0].passage), `${question}: at most two more answers`)
    }
    // Every place it names exists: a bold name in its sentences is a page of the menu, every "Admin → …" path a
    // Settings page (and section) of the registry, and each of them is offered as a link.
    assert.ok(concept.targets.length >= 1 && concept.targets.length <= maxConceptTargets, `${concept.title}: links`)
    const sentences = [concept.raw.split('\n')[0], concept.raw.split('\n').at(-1)]
    for (const [, bold] of sentences.join('\n').matchAll(/\*\*([^*]+?)\*\*/g)) {
      if (bold === 'Ask the app') continue
      assert.ok(menu.has(bold), `${concept.title}: **${bold}** is a page of the menu`)
      assert.ok(concept.targets.some((target) => target.kind === 'page' && target.label === bold), `${concept.title}: ${bold} is a link`)
    }
    for (const [, path] of concept.raw.matchAll(/Admin → ([^.;,()]+)/g)) {
      const [named, section] = path.trim().split(' → ')
      const tab = [...tabs.keys()].find((label) => named === label || named.startsWith(label + ' '))
      assert.ok(tab, `${concept.title}: Admin → ${named} is a Settings page`)
      if (section) assert.ok(adminSections[tabs.get(tab)].flatMap((entry) => [entry, ...(entry.children ?? [])]).some((entry) => section === entry.label || section.startsWith(entry.label + ' ')), `${concept.title}: ${tab} → ${section} starts with a section`)
    }
    for (const target of concept.targets) {
      if (target.kind === 'page') assert.ok(pages.some((page) => page.id === target.page && !page.hidden), target.label)
      else assert.ok(index.destinations.some((entry) => entry.kind === 'settings' && entry.tab === target.tab && entry.section === target.section), target.label)
    }
  }
  // The product owner's question and close variants, typos within the spelling help's tolerance.
  for (const [question, title] of [['Give the Concept of Time Writing.', 'Time Writing concept'], ['concept of time writting', 'Time Writing concept'],
    ['what is Pulse Check', 'Pulse Check concept'], ['how does Tool Validations work', 'Tool Validations concept'], ['explain streams', 'Streams and Release details concept'],
    ['what are release details', 'Streams and Release details concept'], ['tell me about git storage', 'Git storage and shared setup concept'], ['what are roles', 'Access and roles concept'],
    ['how does bulk creation work', 'Feature setup and bulk creation concept'], ['what is team capcity', 'Team Capacity concept'], ["what's the idea behind PI Review", 'PI Review concept']]) {
    assert.equal(answer(index, question).hits?.[0]?.concept?.title, title, question)
  }
  // Not a concept question: a bare page name keeps its page lookup, other questions keep their answers.
  assert.equal(answer(index, 'Pulse Check').hits[0].concept, undefined)
  assert.equal(answer(index, 'Pulse Check').hits[0].targets[0].page, 'pulse')
  assert.equal(answer(index, 'capacity').choices.length, 3)
  assert.match(answer(index, 'What is my capacity?').text, /My dashboard/)
  assert.equal(answer(index, 'what is View as').hits[0].concept, undefined)
  assert.equal(answer(index, 'What can the app do?').kind, 'capabilities')
  assert.equal(conceptSubject('how do I add a broadcast'), undefined)
  assert.equal(conceptSubject('What is the concept of Pulse Check?'), 'pulse check')
  assert.equal(findConcept(index.concepts, 'xyzzy'), undefined)
  // In the free search a concept ranks below the how-to sections.
  assert.ok(index.passages.filter((entry) => entry.trail[0] === 'Concepts').every((entry) => entry.weight === conceptWeight))
  assert.equal(whereFrom(search(index, 'where do I find Backlog Health')[0].passage), 'User guide › Reports › Backlog Health')
  // The parser: heading, sentence, bullets, closing; only "### … concept" under "## Concepts".
  const parsed = conceptsOf(['## Concepts', '', '### Alpha and beta concept', '', '**Pulse Check** is a page.', '', '- **One:** first.', '- **Two:** second.', '', 'So it works.', '', '## Other', '', '### Gamma concept', '', 'Not a concept.'].join('\n'))
  assert.deepEqual(parsed.map(({ title, area, anchor, lead, items, closing, names }) => ({ title, area, anchor, lead, items, closing, names })), [{
    title: 'Alpha and beta concept', area: 'Alpha and beta', anchor: 'alpha-and-beta-concept', lead: 'Pulse Check is a page.',
    items: [{ term: 'One', text: 'first.' }, { term: 'Two', text: 'second.' }], closing: 'So it works.', names: [['alpha', 'and', 'beta'], ['alpha'], ['beta']],
  }])
  assert.deepEqual(parsed[0].targets.map((target) => target.label), ['Pulse Check'])
  // The panel renders a concept from the guide's words as text in its own elements: no innerHTML, no Markdown renderer.
  const panel = read('src/components/AskTheApp.tsx')
  assert.match(panel, /<p className="ask-concept-title" role="heading" aria-level=\{3\}>\{concept\.title\}<\/p>/)
  assert.match(panel, /<li key=\{at\}>\{item\.term && <strong>\{item\.term\}:<\/strong>\} \{item\.text\}<\/li>/)
  assert.match(panel, /openDoc\('USER-GUIDE\.md', concept\.anchor\) \}\}>Open in the User guide →<\/button>/)
})

test('HLP-17: every page of the menu and every Admin page has a concept; no two concepts share a name (TC-HLP-17)', () => {
  const home = { admin: 'Admin and My settings concept' }
  for (const page of pages.filter((entry) => !entry.hidden)) {
    const reply = answer(index, `what is ${home[page.id] ? 'Admin' : page.label}`)
    assert.ok(reply.hits?.[0].concept, `${page.label} has a concept, or is a bullet of one`)
    if (home[page.id]) assert.equal(reply.hits[0].concept.title, home[page.id])
  }
  // An Admin page: its concept, or the User guide's own section of that name.
  for (const { label } of settingsPages) {
    const first = answer(index, `what is ${label}`).hits?.[0]
    assert.ok(first?.concept || first?.passage.title === label, `${label} has a concept or a section`)
  }
  const names = index.concepts.flatMap((concept) => concept.names.map((name) => name.join(' ')))
  assert.deepEqual(names.filter((name, at) => names.indexOf(name) !== at), [], 'one concept per name')
})

test('HLP-18: abbreviations, synonyms and misspelled words find the same answers; the question as read is given back (TC-HLP-18)', () => {
  const guide = doc(['# Guide', '', '## Definition of Done', '', 'The checks of a story.', '', '## Refresh', '', 'Reads the items again.', '', '## Broadcasts', '', 'Add a broadcast for the team.'].join('\n'))
  const small = buildIndex([guide])
  const first = (question) => answer(small, question).hits?.[0].passage.title
  assert.equal(first('where are the dod checks'), 'Definition of Done', 'an abbreviation is read as its long form')
  assert.equal(first('how do I reload'), 'Refresh', 'a synonym')
  const typo = answer(small, 'how do I add a brodcast')
  assert.equal(typo.hits[0].passage.title, 'Broadcasts')
  assert.equal(typo.corrected, 'how do I add a broadcast', 'the drawer says how the question was read')
  assert.equal(answer(small, 'how do I add a broadcast').corrected, undefined)
  const rights = answer(index, 'roel rights')
  assert.deepEqual([rights.kind, rights.corrected], ['guidance', 'role rights'], 'also for an answer that is a place in Settings')
  assert.equal(answer(small, 'how do I calibrate a printer').kind, 'none', 'an unknown subject is not bent into a known word')
  assert.deepEqual(answer(index, 'capcity').choices, ['capacity'], 'one misspelled word alone is asked about (HLP-11)')
  assert.deepEqual([distance('brodcast', 'broadcast', 2), distance('pusle', 'pulse', 1), distance('abc', 'xyz', 1)], [1, 1, 2])
  const words = new Map([['role', 5], ['pulse', 9], ['report', 3]])
  assert.deepEqual(['roel', 'pusle', 'rule', 'reprot', 'xyzzy'].map((word) => nearest(word, words)), ['role', 'pulse', undefined, 'report', undefined])
  for (const [short, long] of Object.entries(abbreviations)) assert.ok(terms(long).every((term) => index.df.has(term)), `${short}: ${long} is said in the documents`)
  assert.doesNotMatch(read('src/askWords.ts'), /fetch\(|localStorage|sessionStorage|https?:/)
})

test('HLP-18: the measured questions — the first answer and the first three hold their level (TC-HLP-18)', () => {
  const ids = new Set(parseMarkdown(sources[0].source).filter((block) => block.kind === 'heading').map((block) => block.id))
  const concepts = new Set(index.concepts.map((concept) => concept.area)), menu = new Set(pages.map((page) => page.id))
  const place = (want) => {
    const [kind, tab, section] = want.split(':')
    if (kind === 'c') return concepts.has(want.slice(2))
    if (kind === 'page') return menu.has(tab)
    if (kind === 'settings') return Boolean(adminSections[tab]) && (!section || adminSections[tab].flatMap((entry) => [entry, ...(entry.children ?? [])]).some((entry) => entry.key === section))
    return ids.has(want) || want === 'local' || want === 'pat'
  }
  assert.deepEqual(questions.flatMap((entry) => entry.want.filter((want) => !place(want)).map((want) => `${entry.question}: ${want}`)), [], 'every expected place exists')
  assert.equal(new Set(questions.map((entry) => normalize(entry.question))).size, questions.length)
  const full = buildIndex(sources, [read('docs/RELEASE-NOTES.md')])
  const reached = {}
  for (const entry of questions) {
    const result = score(answer(full, entry.question), entry), sum = reached[entry.group] ??= { asked: 0, first: 0, top: 0 }
    sum.asked += 1; sum.first += Number(result.first); sum.top += Number(result.top)
  }
  // The level reached. A lower one means that a change of the documents or the ranking made answers worse.
  const floor = { tuned: { first: 104, top: 118 }, 'held out': { first: 26, top: 31 }, fresh: { first: 23, top: 30 } }
  for (const [group, { first, top }] of Object.entries(floor)) {
    assert.ok(reached[group].first >= first && reached[group].top >= top, `${group}: ${JSON.stringify(reached[group])}, at least ${first} first and ${top} in three`)
  }
  assert.ok(questions.length >= 60 && reached['held out'].asked >= 31 && reached.fresh.asked >= 36)
  // The drawer tries the page's actions first: none of these questions is taken for one.
  const groups = actionGroups({ allowed: () => true, can: () => true, viewingAs: false, writableBacklog: true, open() {}, edit() {}, addPage() {}, custom: [], views: [], records: [], profile: [] })
  assert.deepEqual(questions.filter((entry) => matchActions(groups, entry.question)).map((entry) => entry.question), [])
})

test('HLP-19: "difference between X and Y" shows both sides at once; one concept that explains both is shown alone (TC-HLP-19)', () => {
  assert.deepEqual(comparison('difference between a snapshot and a backup'), { left: 'snapshot', right: 'backup', certain: true })
  assert.deepEqual(comparison('sprint check vs backlog health'), { left: 'sprint check', right: 'backlog health', certain: true })
  assert.deepEqual(comparison('risk or improvement'), { left: 'risk', right: 'improvement', certain: false })
  assert.equal(comparison('how do i add a broadcast'), undefined)
  for (const question of ['What is the difference between Team overview and Team Capacity?', 'Team overview vs Team Capacity', 'compare Team overview with Team Capacity', 'How is Team overview different from Team Capacity?', 'Team overview or Team Capacity']) {
    const reply = answer(index, question)
    assert.equal(reply.compared, true, question)
    assert.deepEqual(reply.hits.map((hit) => hit.concept?.area), ['Team overview', 'Team Capacity'], question)
  }
  const one = answer(index, 'difference between completed and supported')
  assert.equal(one.compared, undefined)
  assert.equal(one.hits[0].concept.area, 'Completed and Supported')
  assert.equal(answer(index, 'How do I hide or delete a row').compared, undefined, 'an "or" between unknown names is an ordinary question')
  assert.match(read('src/components/AskTheApp.tsx'), /first=\{turn\.reply\.compared \? 2 : 1\}/)
})

test('HLP-20: an answer names at most three other concepts to ask about next, each with an answer (TC-HLP-20)', () => {
  const reply = answer(index, 'what is Pulse Check')
  assert.ok(reply.related.length >= 1 && reply.related.length <= maxRelated)
  assert.ok(!reply.related.includes('Pulse Check'), 'never the concept shown')
  for (const { area } of index.concepts) {
    const next = answer(index, `What is ${area}?`).related ?? []
    assert.ok(next.length <= maxRelated && !next.includes(area), area)
    for (const other of next) assert.ok(index.concepts.some((concept) => concept.area === other), other)
  }
  // The button asks "What is …?": that is no action of a page.
  assert.equal(matchActions([{ key: 'pulse', label: 'Pulse Check', buttons: [], tasks: [], settings: [] }], 'What is Pulse Check?'), undefined)
})

test('HLP-21: a retired requirement or section is never an answer (TC-HLP-21)', () => {
  const spec = doc(['# Spec', '', '## 5.1 Things (ZZZ)', '', '| ID | Requirement |', '|---|---|', '| ZZZ-101 | **Purple lamp.** The purple lamp glows. |', '| ZZZ-102 | *(Retired — see ZZZ-101)* The crimson kettle whistles. |', '| UR-901 | *(Retired)* A crimson kettle for everyone. |', '', '### 5.2 Kettles (KET) — UC-9 *(retired, ZZZ-101)*', '', 'All about the crimson kettle.', '', '## 5.3 Lamps', '', '*Retired:* the kettle was removed.', '', '## 5.4 Teapots (TEA)', '', 'The enamel teapot has a lid.', '', '| ID | Requirement |', '|---|---|', '| TEA-01 | *(Retired — see ZZZ-101)* A teapot. |'].join('\n'), 'REQUIREMENTS-SPECIFICATION.md')
  const small = buildIndex([spec], ['- **Crimson kettle** — new (ZZZ-102).'])
  assert.equal(answer(small, 'purple lamp').hits[0].passage.title, 'ZZZ-101 Purple lamp')
  for (const question of ['ZZZ-102', 'what is ZZZ-102', 'UR-901', 'crimson kettle', 'how does the crimson kettle whistle', 'enamel teapot lid']) assert.equal(answer(small, question).kind, 'none', question)
  assert.ok(isRetired('*(Retired — see NAV-54)* text') && isRetired('**Retired** (v1)') && isRetired('*Retired:* the page') && !isRetired('A row can be retired.') && !isRetired('**Retired text is never an answer.** A requirement'))
  // The documents of this build: no retired row by its ID, and none in the index.
  const retired = [...sources[2].source.matchAll(/^\| ([A-Z][A-Z0-9]*-\d+) \| \*\(Retired/gm)].map((match) => match[1])
  for (const id of retired) assert.equal(index.byId.has(id), false, id)
  for (const id of retired.slice(0, 20)) assert.equal(answer(index, id).kind, 'none', id)
  assert.ok(!index.passages.some((entry) => /^\s*\*\(Retired/i.test(entry.raw)))
  // Nor any other text of a section whose requirements are all retired.
  const sections = sources[2].source.replace(/\r\n?/g, '\n').split(/\n(?=#{2,4} )/).map((text) => ({ title: text.split('\n')[0].replace(/^#+ /, ''), rows: [...text.matchAll(/^\| [A-Z][A-Z0-9]*-\d+ \| (.*)$/gm)].map((match) => match[1]) }))
  for (const { title, rows } of sections) if (rows.length && rows.every((row) => isRetired(row))) assert.ok(!index.passages.some((entry) => entry.file === 'REQUIREMENTS-SPECIFICATION.md' && entry.trail.some((part) => part === title || part === title.replace(/\*/g, ''))), title)
})
