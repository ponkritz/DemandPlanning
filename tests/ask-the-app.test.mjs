import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { answer, askSourceWeights, brief, buildIndex, featureHeadings, maxBriefChars, isCapabilityQuestion, maxPassageChars, search, shorten, splitDocument, stem, targetsOf, terms, whereFrom } from '../src/askTheApp.ts'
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
  assert.match(shell, /canOpen: \(target: AskTarget\) => target\.kind === 'page' \? allowed\(target\.page\) : allowed\('admin'\) && settingsPagesFor\(access\.can\)/)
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
  assert.match(panel, /More answers \(\{hits\.length - 1\}\)/)
})
