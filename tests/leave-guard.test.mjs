import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { leaveAsks, leaveDiscard, leaveEyebrow, leaveGuardSnapshot, leaveKeep, leaveQuestion, leaveReason, leaveSavingNote, leaveTitle, setLeaveGuard, subscribeLeaveGuard } from '../src/leaveGuard.ts'
import { appShellSource } from './app-shell-source.mjs'

// Time Writing (ACT-45…ACT-51; TC-ACT-39…TC-ACT-45): what would be lost by leaving the page, the month or the person,
// and the one question asked first. The rule and the texts are the shared module's (src/leaveGuard.ts) and are run here;
// the app shell's and the page's own part is checked on their source text: the page gives the guard the count of its
// Unsaved changes tile; every way of leaving that the person asks for passes the guard, the tour's own steps and the
// app's own page changes do not; the page is mounted anew for each month and person; the browser's leave warning is
// registered in the browser only. The scenarios themselves run in e2e/time-writing-leave.e2e.mjs.
const app = appShellSource().replace(/\r\n/g, '\n')
const page = readFileSync(new URL('../src/pages/MyActivitiesPage.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const count = (text, piece) => text.split(piece).length - 1
const lineWith = (text, piece) => { const lines = text.split('\n').filter((line) => line.includes(piece)); assert.equal(lines.length, 1, `one line has "${piece}" (${lines.length})`); return lines[0] }
const guardOf = (over = {}) => ({ count: 0, saving: false, monthLabel: 'December 2026', discard: () => {}, ...over })

test('ACT-45: the leave question is asked only when the Unsaved changes count is above 0 — one count, no second rule (TC-ACT-39)', () => {
  setLeaveGuard(null)
  // Time Writing is not shown: nothing to ask for.
  assert.equal(leaveGuardSnapshot(), null)
  assert.equal(leaveAsks(), false)
  assert.equal(leaveAsks(null), false)
  // The count alone decides: 0 never asks, 1 and more always do — whatever else the guard holds.
  assert.equal(leaveAsks(guardOf({ count: 0 })), false)
  assert.equal(leaveAsks(guardOf({ count: 1 })), true)
  assert.equal(leaveAsks(guardOf({ count: 12 })), true)
  assert.equal(leaveAsks(guardOf({ count: 0, saving: true })), false, 'a running save whose rows no longer count does not ask')
  assert.equal(leaveAsks(guardOf({ count: 1, saving: true })), true)
  assert.equal(leaveAsks(guardOf({ count: 0, monthLabel: '' })), false)
  // Without an argument it reads what Time Writing set last — the store the app shell reads.
  let heard = 0
  const stop = subscribeLeaveGuard(() => { heard += 1 })
  const two = guardOf({ count: 2 })
  setLeaveGuard(two)
  assert.equal(leaveGuardSnapshot(), two, 'the same object until another is set (useSyncExternalStore)')
  assert.deepEqual([leaveAsks(), heard], [true, 1])
  setLeaveGuard(two)
  assert.equal(heard, 1, 'the same guard set again tells nobody')
  setLeaveGuard(guardOf({ count: 0 }))
  assert.deepEqual([leaveAsks(), heard], [false, 2], 'typed back or saved: the count is 0 and nothing is asked')
  // The page gone (another page is shown): the guard is cleared and nothing is asked.
  setLeaveGuard(guardOf({ count: 3 }))
  setLeaveGuard(null)
  assert.deepEqual([leaveAsks(), leaveGuardSnapshot(), heard], [false, null, 4])
  stop()
  setLeaveGuard(guardOf({ count: 1 }))
  assert.equal(heard, 4, 'a listener that stopped hears nothing more')
  setLeaveGuard(null)
  // The app shell decides with leaveAsks and nothing else: the helper every guarded action passes, and the tour's own start.
  assert.match(app, /const guarded = \(go: \(\) => void, why: LeaveCause\) => \{\s+const guard = leaveGuardSnapshot\(\)\s+if \(guard && leaveAsks\(guard\)\) setLeaveAsk\(\{ go, why, count: guard\.count, saving: guard\.saving, monthLabel: guard\.monthLabel, where: guard\.where \}\); else go\(\)\s+\}/)
  assert.equal(count(app, 'setLeaveAsk({'), 1, 'the question is opened in one place')
  assert.doesNotMatch(app, /guard\.count\s*[<>=!]|leaveGuard\.count\s*[<>=!]/, 'no second comparison of the count in the app shell')
  assert.doesNotMatch(app, /window\.confirm|\bconfirm\(/, 'never window.confirm')
})

test('ACT-45: MyActivitiesPage gives the leave guard the count the Unsaved changes tile shows (TC-ACT-39)', () => {
  // The tile: the rows Save counts plus the filled hour fields of Add a new activity — shown when it is above 0.
  assert.match(page, /const unsaved = pendingCount \+ Object\.keys\(newHours\)\.filter\(\(key\) => newHours\[key as keyof Hours\]\?\.trim\(\)\)\.length/)
  assert.match(page, /\{unsaved > 0 && <Metric label="Unsaved changes" value=\{unsaved\}/)
  assert.equal(count(page, 'label="Unsaved changes"'), 1, 'one tile')
  // The guard's count is that number (0 while the page shows no tiles: nobody known, nothing loaded) — no other formula.
  assert.match(page, /const leaveCount = my\.known && azure\.items\.length \? unsaved : 0/)
  assert.equal(count(page, 'const leaveCount ='), 1)
  // The tiles, and so the tile, are shown only for a known person (the other half of the condition above).
  assert.match(page, /\{!my\.known \? <EmptyState title="Who are you in Azure DevOps\?"/)
  // Given to the guard on every change of it, with the month shown and the page's own discard; cleared when the page goes.
  assert.match(page, /import \{ setLeaveGuard \} from '\.\.\/leaveGuard'/)
  assert.match(page, /useEffect\(\(\) => \{ setLeaveGuard\(\{ count: leaveCount, saving: leaveSaving, monthLabel: label, discard: discardTyped \}\) \}, \[leaveCount, leaveSaving, label, discardTyped\]\)/)
  assert.match(page, /useEffect\(\(\) => \(\) => setLeaveGuard\(null\), \[\]\)/)
  assert.equal(count(page, 'setLeaveGuard('), 2, 'set in one place, cleared in one place')
  // The browser's leave warning (ACT-49) follows the same count.
  assert.match(page, /if \(!leaveCount\) return\s+const warn = \(event: BeforeUnloadEvent\) => \{ event\.preventDefault\(\); event\.returnValue = '' \}\s+window\.addEventListener\('beforeunload', warn\)\s+return \(\) => window\.removeEventListener\('beforeunload', warn\)\s+\}, \[leaveCount\]\)/)
  // Not counted (ACT-45): the Close ticks and the texts of the pop-ups do not enter the number.
  const unsavedLine = lineWith(page, 'const unsaved = ')
  assert.doesNotMatch(unsavedLine, /closing|story|holidayEdit|workTask/)
})

test('ACT-46, ACT-47, ACT-51: the question names the count and the month and ends with its cause — another page, the month, the person, the tour — in the singular and the plural (TC-ACT-40)', () => {
  assert.equal(leaveTitle(), 'Discard the unsaved Time Writing changes?')
  // CAP-152: the same question on the Leave Calendar names that page.
  assert.deepEqual([leaveTitle('Leave Calendar'), leaveEyebrow('January 2027', 'Leave Calendar'), leaveQuestion(2, 'January 2027', 'page', 'Leave Calendar')], ['Discard the unsaved Leave Calendar changes?', 'LEAVE CALENDAR · JANUARY 2027', '2 unsaved changes on Leave Calendar for January 2027 are not saved to Azure DevOps. Opening another page discards them.'])
  assert.match(leaveQuestion(1, 'January 2027', 'tab', 'Leave Calendar'), /Opening another tab discards it\.$/, 'CAP-152: another tab of the Admin page')
  assert.equal(leaveEyebrow('December 2026'), 'TIME WRITING · DECEMBER 2026')
  assert.equal(leaveEyebrow('January 2027'), 'TIME WRITING · JANUARY 2027')
  assert.deepEqual([leaveKeep, leaveDiscard], ['Keep editing', 'Discard changes'])
  // One change: "change … is … discards it."
  assert.equal(leaveQuestion(1, 'December 2026', 'page'), '1 unsaved change on Time Writing for December 2026 is not saved to Azure DevOps. Opening another page discards it.')
  assert.equal(leaveQuestion(1, 'December 2026', 'month'), '1 unsaved change on Time Writing for December 2026 is not saved to Azure DevOps. Changing the month discards it.')
  assert.equal(leaveQuestion(1, 'December 2026', 'person'), '1 unsaved change on Time Writing for December 2026 is not saved to Azure DevOps. Changing the person discards it.')
  assert.equal(leaveQuestion(1, 'December 2026', 'tour'), '1 unsaved change on Time Writing for December 2026 is not saved to Azure DevOps. Starting the tour discards it.')
  // More than one: "changes … are … discards them."
  assert.equal(leaveQuestion(2, 'January 2027', 'page'), '2 unsaved changes on Time Writing for January 2027 are not saved to Azure DevOps. Opening another page discards them.')
  assert.equal(leaveQuestion(5, 'January 2027', 'month'), '5 unsaved changes on Time Writing for January 2027 are not saved to Azure DevOps. Changing the month discards them.')
  assert.equal(leaveQuestion(12, 'January 2027', 'person'), '12 unsaved changes on Time Writing for January 2027 are not saved to Azure DevOps. Changing the person discards them.')
  assert.equal(leaveQuestion(3, 'January 2027', 'tour'), '3 unsaved changes on Time Writing for January 2027 are not saved to Azure DevOps. Starting the tour discards them.')
  // The last sentence alone, for each cause.
  assert.deepEqual(['page', 'month', 'person', 'tour'].map((cause) => leaveReason(cause, 1)), ['Opening another page discards it.', 'Changing the month discards it.', 'Changing the person discards it.', 'Starting the tour discards it.'])
  assert.deepEqual(['page', 'month', 'person', 'tour'].map((cause) => leaveReason(cause, 2)), ['Opening another page discards them.', 'Changing the month discards them.', 'Changing the person discards them.', 'Starting the tour discards them.'])
  // The pop-up shows exactly these texts: the module's, with the cause the action gave.
  assert.match(app, /\{leaveAsk && <Modal eyebrow=\{leaveEyebrow\(leaveNow\.monthLabel, leaveNow\.where\)\} title=\{leaveTitle\(leaveNow\.where\)\} form=\{false\} onClose=\{\(\) => setLeaveAsk\(null\)\}>\s+<p>\{leaveQuestion\(leaveNow\.count, leaveNow\.monthLabel, leaveAsk\.why, leaveNow\.where\)\}<\/p>/)
  // The count shown is the page's count of the moment (a running save may write a row meanwhile), else as when asked.
  assert.match(app, /const leaveNow = leaveGuard && leaveAsks\(leaveGuard\) \? leaveGuard : leaveAsk \?\? \{ count: 0, saving: false, monthLabel: '', where: undefined \}/)
  assert.match(app, /const leaveGuard = useSyncExternalStore\(subscribeLeaveGuard, leaveGuardSnapshot\)/)
})

test('ACT-46: Keep editing changes nothing; Discard changes clears what was typed before it opens what was asked for (TC-ACT-40)', () => {
  // The two buttons of the pop-up: Keep editing first, ghost, with the focus; Discard changes last, the danger button.
  const actions = /<div className="modal-actions">\s+<button type="button" className="ghost" autoFocus onClick=\{\(\) => setLeaveAsk\(null\)\}>\{leaveKeep\}<\/button>\s+<button type="button" className="danger-button" onClick=\{\(\) => \{ const \{ go \} = leaveAsk; setLeaveAsk\(null\); leaveGuardSnapshot\(\)\?\.discard\(\); go\(\) \}\}>\{leaveDiscard\}<\/button>\s+<\/div>\s+<\/Modal>\}/
  assert.match(app, actions)
  // Keep editing, × and Escape (the Modal's onClose) only close the question: no discard, nothing of what was asked for.
  const modal = app.slice(app.indexOf('{leaveAsk && <Modal'), app.indexOf('</Modal>}', app.indexOf('{leaveAsk && <Modal')))
  assert.equal(count(modal, 'go()'), 1, 'what was asked for runs in one place: Discard changes')
  assert.equal(count(modal, 'discard()'), 1)
  assert.equal(count(modal, 'setLeaveAsk(null)'), 3, 'onClose, Keep editing, Discard changes')
  // The same order with the store, as the app shell runs it: ask → Keep editing → ask → Discard changes.
  const log = []
  let typed = { 'task:1': { actual: '5' } }, asked = null
  const set = () => setLeaveGuard({ count: Object.keys(typed).length, saving: false, monthLabel: 'December 2026', discard: () => { typed = {}; log.push('discard'); set() } })
  const guarded = (go) => { const guard = leaveGuardSnapshot(); if (guard && leaveAsks(guard)) asked = { go }; else go() }
  set()
  guarded(() => log.push('open:mydash'))
  assert.deepEqual([log, Boolean(asked)], [[], true], 'asked first: nothing has happened yet')
  // Keep editing.
  asked = null
  assert.deepEqual([log, typed, leaveAsks()], [[], { 'task:1': { actual: '5' } }, true], 'nothing opened, everything typed is still there and still asked for')
  // Discard changes.
  guarded(() => log.push('open:mydash'))
  { const { go } = asked; asked = null; leaveGuardSnapshot()?.discard(); go() }
  assert.deepEqual(log, ['discard', 'open:mydash'], 'cleared first, then opened')
  assert.deepEqual([typed, leaveAsks()], [{}, false])
  // Without unsaved changes what is asked for runs at once.
  guarded(() => log.push('open:board'))
  assert.deepEqual([log.at(-1), asked], ['open:board', null])
  setLeaveGuard(null)
  // The page's discard: the typed hours, the ticks, the hours of Add a new activity and the Close ticks.
  assert.match(page, /const discardTyped = useCallback\(\(\) => \{ setHours\(\{\}\); setTicked\(\{\}\); setNewHours\(\{\}\); setClosing\(\{\}\); setCloseMode\(false\) \}, \[\]\)/)
  assert.equal(count(page, 'discardTyped'), 3, 'defined, given to the guard, named in the effect — called by nothing on the page itself')
})

test('ACT-46, ACT-47, ACT-51: App opens a page, changes the month and the person and starts Take the tour through the leave guard (TC-ACT-40)', () => {
  // A page (the menu, Home, a link on a page): the page already shown is not asked for.
  assert.match(app, /const setPage = \(asked: Page\) => \{ const next = pageFor\(asked\) \?\? 'home'; if \(next === page\) setPageNow\(next\); else guarded\(\(\) => setPageNow\(next\), 'page'\) \}/)
  // The header's Month: asked before anything changes; the same month is no change.
  assert.match(app, /const setMonth = \(value: string \| \(\(current: string\) => string\)\) => \{ const next = typeof value === 'function' \? value\(monthNow\.current\) : value; if \(next !== month\) guarded\(\(\) => \{ monthNow\.current = next; setMonthNow\(next\) \}, 'month'\) \}/)
  // The Person picker: the value shown stays the name in use until Discard changes.
  assert.match(app, /<PersonPicker label="Person" value=\{my\.chosenName\} people=\{my\.people\} onChange=\{\(name\) => \{ if \(name !== my\.chosenName\) guarded\(\(\) => my\.setName\(name\), 'person'\) \}\}/)
  assert.equal(count(app, 'my.setName('), 1, 'the person is changed in one place')
  // Take the tour.
  assert.match(app, /const startTour = \(\) => guarded\(\(\) => \{ markTourSeen\(\); touring\.current = true; setGuideOpen\(false\); setTour\(\{ from: requested \}\) \}, 'tour'\)/)
  assert.match(app, /label: 'Take the tour',[^\n]*onClick: startTour \}/)
  // The other ways of opening a page: a view, an added page, a Windchill export, a settings page (also from Search
  // settings and a settings pop-up), the user guide, the start view, starting View as.
  for (const name of ['openView', 'openOnDemand', 'openWindchill', 'switchView', 'openUserGuide', 'openDocAt', 'openMyPiReview', 'openPiReviewSummary']) assert.match(app, new RegExp(`const ${name} = \\([^)]*\\) => guarded\\(\\(\\) => \\{[^\\n]*setPageNow\\([^\\n]*\\}, 'page'\\)`), `${name} asks first`)
  assert.match(app, /const openSettings = [^\n]*if \(tab === piSetupTab\) openPageTab\([^\n]*; else guarded\(\(\) => \{[^\n]*setPageNow\('admin'\) \}, 'page'\) \}/, 'openSettings asks first')
  assert.match(app, /const openPageTab = [^\n]*openDocAt\(tab, ''\) : guarded\(\(\) => \{[^\n]*setPageNow\(target\) \}, 'page'\)/, 'openPageTab asks first (NAV-105)')
  // The user guide: the stored Tool Documentation tab is written inside the guarded action too, so Keep editing changes nothing (DF-836).
  const guide = lineWith(app, 'const openUserGuide = ')
  assert.match(guide, /^\s*const openUserGuide = \(\) => guarded\(\(\) => \{ try \{ pageMemory\.setItem\('demand-planning-docs-tab-v1', 'USER-GUIDE\.md'\) \} catch \{[^}]*\} setDocsVisit\(\(visit\) => visit \+ 1\); setPageNow\('docs'\) \}, 'page'\)$/)
  assert.match(app, /<ViewAsDialog [^\n]*onStart=\{\(next\) => guarded\(\(\) => \{ setViewAs\(next\); setViewAsOpen\(false\); setPageNow\(startPageOf\(startView\)\) \}, 'page'\)\}/)
  // Exit View as for a person changes the person shown: asked as a change of the person; for a role nothing is typed for anyone else.
  assert.match(app, /onClick=\{\(\) => viewAs\?\.kind === 'person' \? guarded\(\(\) => setViewAs\(null\), 'person'\) : setViewAs\(null\)\}>Exit View as</)
  // Nothing else changes the page or the month: every raw setter is inside guarded(…), or one of the app's own (ACT-51).
  const own = ['const [requested, setPageNow] = useState', 'if (next === page) setPageNow(next)', 'const endTour = () => { if (tour) setPageNow(tour.from)', 'const openTourPage = useCallback((next: Page) => setPageNow(next), [])']
  for (const piece of own) assert.equal(count(app, piece), 1, piece)
  const rawPage = app.split('\n').filter((line) => /\bsetPageNow\(/.test(line))
  for (const line of rawPage) assert.ok(/guarded\(\(\) => [^\n]*setPageNow\(/.test(line) || own.some((piece) => line.includes(piece)), `a page change outside the guard: ${line.trim().slice(0, 160)}`)
  assert.equal(count(app.replace(/\/\/[^\n]*/g, ''), 'setPageNow'), 18, 'the declaration, the same page, fourteen guarded ways (ACT-58: Mark as done on Actuals; NAV-105: a tab asked for by name; PIR-214: Open My PI Review of the PI review reminder; PIR-231: Open PI Review of the completion pop-up; BRD-14: a reminder\'s page link; HLP-06: Ask the app\'s Open in Tool Documentation), the tour\'s step and its return')
  assert.equal(count(app, 'setMonthNow'), 2, 'the declaration and the guarded change')
  // The pages get the guarded ones, never the raw setters.
  assert.match(app, /const pageProps = \{ store, month, setMonth \}/)
  assert.doesNotMatch(app, /=\{setPageNow\}|=\{setMonthNow\}|navigate=\{setPageNow\}/)
  assert.match(app, /<MyActivitiesPage [^>]*?onOpen=\{setPage\}/)
})

test('ACT-46, ACT-51: no page, month, person or View-as change in App goes around the leave guard except the tour\'s own steps and navigation by the app itself (TC-ACT-40)', () => {
  // Every call of a raw setter in the app shell (src/App.tsx and its modules, comments left out), as [setter, how it is reached]. A call is "guarded"
  // when it stands inside the action given to guarded(…) on its line; every other call must be one of the places
  // named below, each exactly once. A new caller outside the guard changes this list and fails here: decide then
  // whether it is asked for by the person (→ guarded) or is the app's own (→ name it here, with the requirement).
  const code = app.split('\n').map((line) => line.replace(/^\s*\/\/.*$/, '').replace(/\{\/\*.*?\*\/\}/g, ''))
  const setters = ['setPageNow', 'setMonthNow', 'my.setName', 'setViewAs']
  // The text of every guarded(…) action of a line: from "guarded(() =>" to its closing "}, '<cause>')" or ", '<cause>')".
  const guardedParts = (line) => [...line.matchAll(/guarded\(\(\) => (\{.*?\}|[^{][^,]*?), '(page|month|person|tour)'\)/g)].map((match) => ({ body: match[1], cause: match[2] }))
  const calls = []
  for (const line of code) {
    const inside = guardedParts(line)
    for (const setter of setters) {
      const piece = `${setter}(`
      const total = count(line, piece), guardedCalls = inside.reduce((sum, part) => sum + count(part.body, piece), 0)
      for (const part of inside) for (let n = 0; n < count(part.body, piece); n++) calls.push(`${setter} guarded:${part.cause}`)
      for (let n = 0; n < total - guardedCalls; n++) calls.push(`${setter} RAW ${line.trim().slice(0, 70)}`)
    }
  }
  const raw = calls.filter((call) => call.includes(' RAW '))
  // The allowed unguarded calls, exactly: the page already shown (no change), the tour's return and its own steps
  // (ACT-51), and Exit View as from a role view (the person shown does not change).
  assert.deepEqual(raw, [
    "setPageNow RAW const setPage = (asked: Page) => { const next = pageFor(asked) ?? 'hom",
    'setPageNow RAW const endTour = () => { if (tour) setPageNow(tour.from); setTour(null)',
    'setPageNow RAW const openTourPage = useCallback((next: Page) => setPageNow(next), [])',
    'setViewAs RAW {access.viewingAs && <div className="view-as-banner" role="status"><sp',
  ])
  // … the first of them only for the same page, the last only for a role.
  assert.match(app, /if \(next === page\) setPageNow\(next\); else guarded\(/)
  assert.match(app, /viewAs\?\.kind === 'person' \? guarded\(\(\) => setViewAs\(null\), 'person'\) : setViewAs\(null\)\}>Exit View as</)
  // The guarded calls, by setter and cause: thirteen page changes (setPage, switchView, openView, openUserGuide,
  // openOnDemand, openWindchill, openSettings, starting View as, PIR-214's openMyPiReview, PIR-231's openPiReviewSummary, BRD-14's reminder page link, HLP-06's openDocAt, NAV-105's openPageTab), one month, one person, View as started and ended.
  const tally = {}
  for (const call of calls.filter((entry) => !entry.includes(' RAW '))) tally[call] = (tally[call] ?? 0) + 1
  assert.deepEqual(tally, { 'setPageNow guarded:page': 14, 'setMonthNow guarded:month': 1, 'my.setName guarded:person': 1, 'setViewAs guarded:page': 1, 'setViewAs guarded:person': 1 })
  // Nothing was missed by the reading above: the totals of each name in the code (calls plus the two declarations).
  const all = code.join('\n')
  assert.deepEqual(setters.map((setter) => count(all, `${setter}(`)), [17, 1, 1, 3])
  assert.deepEqual(['setPageNow', 'setMonthNow', 'setViewAs'].map((setter) => (all.match(new RegExp(`\\b${setter}\\b`, 'g')) ?? []).length), [18, 2, 4], 'each name: its calls and its useState declaration — never passed on as a value')
  assert.match(all, /const \[requested, setPageNow\] = useState<Page>\(/)
  assert.match(all, /const \[month, setMonthNow\] = useState\(/)
  assert.match(all, /const \[viewAs, setViewAs\] = useState<ViewAs \| null>\(null\)/)
  // The person: App is the only caller of setName (the pages get `my` to read), so the picker is the one way.
  const sources = readdirSync(new URL('../src/', import.meta.url), { recursive: true }).map(String).filter((name) => /\.tsx?$/.test(name))
  const callers = sources.filter((name) => /\.setName\(/.test(readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')))
  assert.deepEqual(callers, ['App.tsx'])
  // Navigation by the app itself (ACT-51) calls no setter at all: the page shown is derived from the roles.
  assert.match(all, /const page = allowed\(requested\) \? requested : pages\.find\(\(entry\) => allowed\(entry\.id\)\)\?\.id \?\? 'admin'/)
  // After a view is deleted on its own page (onGone) the app opens the start page through setPage — guarded, and
  // never reached from Time Writing (it is shown on the deleted view's page).
  assert.match(all, /setGoneNote\(\{ page: target, text \}\); setPage\(target\)/)
})

test('ACT-48: MyActivitiesPage is keyed by the month and the person, so each change starts it empty (TC-ACT-42)', () => {
  // The scope: the month, the name chosen in the Person picker and the person viewed as — what the person chose.
  assert.match(app, /const timeWritingScope = `\$\{page === 'actuals' \? actualsMonth : month\}\|\$\{my\.chosenName\}\|\$\{viewAs\?\.kind === 'person' \? viewAs\.email \|\| viewAs\.name : ''\}`/)
  // The page is mounted anew for each scope (React's key) and is told its scope.
  assert.match(app, /\{\(page === 'activities' \|\| page === 'actuals'\) && <MyActivitiesPage key=\{timeWritingScope\} scope=\{timeWritingScope\} /)
  assert.equal(count(app, '<MyActivitiesPage '), 1)
  // Everything typed is state of that mount, starting empty: hours, ticks, Add a new activity, the Close ticks.
  assert.match(page, /const \[ticked, setTicked\] = useState<Record<string, boolean>>\(\{\}\)/)
  assert.match(page, /const \[hours, setHours\] = useState<Record<string, Hours>>\(\{\}\)/)
  assert.match(page, /const \[newHours, setNewHours\] = useState<Hours>\(\{\}\)/)
  assert.match(page, /const \[closeMode, setCloseMode\] = useState<false \| 'features' \| 'tasks'>\(false\)/)
  assert.match(page, /const \[closing, setClosing\] = useState<Record<string, boolean>>\(\{\}\)/)
  // … and none of it is kept outside the mount: not in the browser's storage, not at module level.
  const head = page.slice(0, page.indexOf('export function MyActivitiesPage('))
  assert.doesNotMatch(head, /\blet \w+\s*(:[^=\n]+)?=\s*(\{|new (Map|Set))/, 'no module-level store of typed values')
  for (const name of ['hours', 'ticked', 'newHours', 'closing']) assert.doesNotMatch(page, new RegExp(`(localStorage|sessionStorage)\\.setItem\\([^\\n]*\\b${name}\\b`), `${name} is not stored`)
  // The scope reaches the save's lock, so a running save holds its rows only where it was started.
  assert.match(page, /export function MyActivitiesPage\(\{ azure, store, my, month, scope, assign, featureSetup, settingsWait = '', setupNote = '', viewingAs = '', git, access, onOpen \}/)
  assert.match(page, /const rowSave = rowSaveFor\(useSyncExternalStore\(subscribeRowSave, rowSaveSnapshot\), scope\)/)
  assert.equal(count(page, 'beginRowSave('), 3)
  for (const call of page.match(/beginRowSave\([^\n]*/g)) assert.match(call, /^beginRowSave\([^\n]*?, scope\)/, call)
})

test('ACT-49: the leave warning of Time Writing is registered only while something is unsaved, in the browser and in the desktop app (TC-ACT-43)', () => {
  // The page's listener: only with unsaved changes (ACT-45's count), with or without the desktop bridge on window.
  const start = page.indexOf('// ACT-49:'), end = page.indexOf('}, [leaveCount])', start)
  assert.ok(start >= 0 && end > start, 'the page has the ACT-49 effect')
  const effect = page.slice(start, end)
  assert.match(effect, /useEffect\(\(\) => \{\s+if \(!leaveCount\) return\s+const warn = /)
  assert.doesNotMatch(effect, /azureDevOps/, 'the desktop app is not left out any more (ACT-52)')
  assert.match(effect, /return \(\) => window\.removeEventListener\('beforeunload', warn\)/, 'removed when the count is 0 again or the page goes')
  assert.equal(count(page, "addEventListener('beforeunload'"), 1, 'one listener on the page')
})

test('ACT-52: the desktop app answers a prevented unload of its main window with the Stay / Leave box — Stay is the default and the cancel button, only Leave lets the unload go on, fixed text (TC-ACT-46)', () => {
  const electron = new URL('../electron/', import.meta.url)
  const files = readdirSync(electron, { recursive: true }).map(String).filter((name) => /\.(c|m)?js$/.test(name))
  const sources = Object.fromEntries(files.map((name) => [name, readFileSync(new URL(name, electron), 'utf8').replace(/\r\n/g, '\n')]))
  // One handler, in the main process, on the main window (createWindow) — not on the sign-in or export windows.
  assert.deepEqual(files.filter((name) => sources[name].includes('will-prevent-unload')), ['main.cjs'])
  const main = sources['main.cjs']
  assert.equal(count(main, "'will-prevent-unload'"), 1)
  const from = main.indexOf('function createWindow()'), handler = main.indexOf("window.webContents.on('will-prevent-unload'"), load = main.indexOf('window.loadFile(', from)
  assert.ok(from >= 0 && handler > from && load > handler, 'registered in createWindow before the app is loaded')
  const body = main.slice(handler, main.indexOf('\n  })', handler))
  assert.match(body, /dialog\.showMessageBoxSync\(window, \{[^}]*buttons: \['Stay', 'Leave'\][^}]*\}\)/)
  assert.match(body, /defaultId: 0, cancelId: 0/, 'Stay is the default and what Escape or closing the box gives')
  assert.match(body, /message: 'Leave Demand Planning Hub\?'/)
  assert.match(body, /if \(choice === 1\) event\.preventDefault\(\)/, 'only Leave ignores the page\'s objection')
  assert.equal(count(body, 'event.preventDefault()'), 1)
  // Fixed text: nothing from the page, no template text, no new channel between page and main process.
  assert.doesNotMatch(body, /\$\{|ipcMain|webContents\.send|executeJavaScript/)
  assert.doesNotMatch(sources['preload.cjs'], /unload/i)
})

test('ACT-50: while rows of a running save still count the question adds the sentence about the save going on in the background; not when none counts (TC-ACT-44)', () => {
  assert.equal(leaveSavingNote, 'A save is still running and goes on in the background. If one of its rows fails after you leave, the hours typed for it are not kept; Background jobs names the row.')
  // The pop-up adds it as its own paragraph, only when the guard says so.
  assert.match(app, /<p>\{leaveQuestion\(leaveNow\.count, leaveNow\.monthLabel, leaveAsk\.why, leaveNow\.where\)\}<\/p>\s+\{leaveNow\.saving && <p>\{leaveSavingNote\}<\/p>\}/)
  assert.equal(count(app, 'leaveSavingNote'), 2, 'imported and shown once')
  // The page: a save runs AND one of the rows it marked still counts as unsaved (a row of this month and person only:
  // rowSave is already narrowed to the page's scope).
  assert.match(page, /const leaveSaving = saving && \[\.\.\.rowSave\.marked\]\.some\(\(key\) => pendingKeys\.has\(key\)\)/)
  assert.ok(page.indexOf('const rowSave = rowSaveFor(') < page.indexOf('const leaveSaving ='), 'the scoped rows of the save')
  // The rule itself, with the page's sets: saving, the rows the save marked, the rows that count now.
  const leaveSaving = (saving, marked, pending) => saving && [...marked].some((key) => pending.has(key))
  assert.equal(leaveSaving(true, new Set(['task:1', 'task:2']), new Set(['task:2', 'task:9'])), true, 'one row of the save is not written yet')
  assert.equal(leaveSaving(true, new Set(['task:1']), new Set(['task:9'])), false, 'every row of the save is written; only a row typed meanwhile counts')
  assert.equal(leaveSaving(true, new Set(['task:1']), new Set()), false, 'written and read back, the refresh still runs: nothing counts')
  assert.equal(leaveSaving(true, new Set(), new Set(['task:9'])), false, 'a Close or an added activity marks no row')
  assert.equal(leaveSaving(false, new Set(['task:1']), new Set(['task:1'])), false, 'no save runs')
  // With nothing counted nothing is asked at all, whatever the save does (ACT-45).
  assert.equal(leaveAsks(guardOf({ count: 0, saving: true })), false)
  // The question of the moment carries the flag from the guard, as it carries the count.
  assert.match(app, /setLeaveAsk\(\{ go, why, count: guard\.count, saving: guard\.saving, monthLabel: guard\.monthLabel, where: guard\.where \}\)/)
})

test('ACT-51: the tour\'s own steps, its return and a page change made by the app itself do not go through the leave guard; the tour does not start by itself over unsaved Time Writing changes (TC-ACT-45)', () => {
  // The pages the tour opens and the page it returns to: the raw setter, never guarded.
  assert.match(app, /const openTourPage = useCallback\(\(next: Page\) => setPageNow\(next\), \[\]\)/)
  assert.match(app, /const endTour = \(\) => \{ if \(tour\) setPageNow\(tour\.from\); setTour\(null\); setNavOpen\(false\) \}/)
  assert.match(app, /\{tour && <Suspense fallback=\{null\}><GuidedTour steps=\{tourSteps\} canOpen=\{allowed\} onOpen=\{openTourPage\} onMenu=\{tourMenu\} onEnd=\{endTour\} \/><\/Suspense>\}/)
  for (const name of ['openTourPage', 'endTour']) assert.doesNotMatch(lineWith(app, `const ${name} = `), /guarded\(/, `${name} does not ask`)
  // A page the viewer's roles no longer include: the page shown is derived from the roles, without an action and
  // without a question (what was typed goes with the page, LIM-419).
  const shown = lineWith(app, 'const page = allowed(requested)')
  assert.match(shown, /const page = allowed\(requested\) \? requested : pages\.find\(\(entry\) => allowed\(entry\.id\)\)\?\.id \?\? 'admin'/)
  assert.doesNotMatch(shown, /guarded|leaveAsks|setLeaveAsk/)
  // The tour that starts by itself: with unsaved changes it returns before it is marked as seen and before it starts.
  const start = app.indexOf('useEffect(() => {\n    if (!tourReady) return'), end = app.indexOf('}, [tourReady, guideAuto, requiredDone, requested])', start)
  assert.ok(start >= 0 && end > start, 'the effect that starts the tour by itself')
  const auto = app.slice(start, end)
  const stop = auto.indexOf('if (leaveAsks()) return')
  assert.ok(stop > 0, 'it reads the leave guard')
  assert.ok(stop < auto.indexOf('markTourSeen()') && stop < auto.indexOf('setTour({ from: requested })'), 'before the tour is marked as seen and before it starts')
  assert.equal(count(auto, 'markTourSeen()'), 1)
  assert.doesNotMatch(auto, /setLeaveAsk|guarded\(/, 'it does not ask either: it just does not start')
  // Its rule in the store: unsaved changes on Time Writing → no start; none, or the page not shown → start.
  setLeaveGuard(guardOf({ count: 1 }))
  assert.equal(leaveAsks(), true)
  setLeaveGuard(guardOf({ count: 0 }))
  assert.equal(leaveAsks(), false)
  setLeaveGuard(null)
  assert.equal(leaveAsks(), false)
})
