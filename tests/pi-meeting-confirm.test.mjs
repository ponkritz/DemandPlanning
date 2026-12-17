import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { asksFirst, continueWhy, epicNameOf, hiddenAgendaText, hiddenTeamText, notSavedText, saveTickFirst, savedOnContinueText, meetingConfirmModel, movedReadKey, noEpicName, noSentence, pendingReadCount, readingText, readingWhy, sharedRead } from '../src/piMeetingConfirm.ts'
import { movedHere, movedReadBlock, movedResult, readMovedFeatures, withMoved } from '../src/piMeetingPrepare.ts'
import { clearHistories } from '../src/piMeetingMoved.ts'
import { groupSections, meetingFeatures } from '../src/piMeeting.ts'
import { defaultMeetingSettings, groupDividerCountsHelp, groupDividerCountsLabel, groupNotesNote, parseMeetingSettings, serializeMeetingSettings, withGroupDividerCounts } from '../src/piMeetingSettings.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'

// PIR-234…PIR-238 (TC-PIR-327…TC-PIR-331): the confirmation of the Agenda and the groups before the full PI Review
// Meeting is built — the pure model (src/piMeetingConfirm.ts), the moved-Features step shared with the build
// (src/piMeetingPrepare.ts) and the wiring of the buttons. Synthetic data only: PI 26.4 (the meeting), PI 27.1 later; the
// Epics Tools #100, Audits #110, Labs #120 (in no group) and Misc #130 (ticked for General / Misc).
const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '', state: 'Active', createdDate: '2026-08-01T00:00:00Z', assignedTo: 'Rita Gomez' }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, iterationPath: 'p', ...extra })
const tools = wi(100, 'Epic', 'Tools'), audits = wi(110, 'Epic', 'Audits'), labs = wi(120, 'Epic', 'Labs'), misc = wi(130, 'Epic', 'Misc')
const feature = (id, epic, iterationPath = 'p\\PI 26.4') => wi(id, 'Feature', `Feature ${id}`, { ...(epic ? { parentId: epic.id } : {}), iterationPath })
const epics = [tools, audits, labs, misc]
const inPi = [feature(201, tools), feature(202, audits), feature(203, tools), feature(204, labs), feature(205, misc), feature(206, null)]
// Now in PI 27.1: 211 under Audits and 212 under Labs (their history shows PI 26.4), 213 under Tools (never in PI 26.4).
const later = [feature(211, audits, 'p\\PI 27.1'), feature(212, labs, 'p\\PI 27.1'), feature(213, tools, 'p\\PI 27.1')]
const items = [...epics, ...inPi, ...later]
const byId = new Map(items.map((item) => [item.id, item]))
const rowOf = (item) => ({ item, epic: item.parentId ? byId.get(item.parentId) : undefined })
const rows = inPi.map(rowOf)
const context = { items, iterations: [], capacity: { absenceEpicId: 999 }, absenceEpicId: 999, withStories: false, history: null, releaseState: { azureSources: [], releaseSource: { kind: 'none' } }, profiles: [], epicFile: null, team: 'Quality' }
const groups = (extra = {}) => ({ ...defaultMeetingSettings(), teams: [{ name: 'Platform', short: 'PLS', epics: [100] }, { name: 'Compliance', short: '', epics: [110] }], general: { name: 'General / Misc', epics: [130], include: true }, ...extra })
const titles = new Map(epics.map((epic) => [epic.id, epic.title]))
const at = new Date('2026-12-13T09:30:00Z')
const modelOf = (settings, list = rows, more = {}) => meetingConfirmModel({ pi: 'PI 26.4', settings, rows: list, epicTitle: epicNameOf(titles), at, builtBy: 'Rita Gomez', team: 'Quality', ...more })
const config = { organization: 'o', project: 'p', team: '' }
const updates = (...paths) => ({ value: paths.map((path, index) => ({ fields: { 'System.IterationPath': { ...(index ? { oldValue: paths[index - 1] } : {}), newValue: path } } })) })
const fakeRead = (histories, log = []) => async (operation, extra) => { log.push(extra.workItemId); const found = histories[extra.workItemId]; if (found instanceof Error) throw found; return found }
const history = { 211: updates('p\\PI 26.4', 'p\\PI 27.1'), 212: updates('p\\PI 26.4\\Sprint 3', 'p\\PI 27.1'), 213: updates('p\\PI 27.1') }

test('TC-PIR-327: PIR-234 — the confirmation is shown only for the whole deck; a scoped deck (or no scope given) is built at the click', () => {
  assert.equal(asksFirst({ full: true }), true)
  assert.equal(asksFirst({ full: false, email: 'ken.ito@example.com', name: 'Ken Ito', epics: [] }), false)
  assert.equal(asksFirst(undefined), false, 'fail closed: no scope, no pop-up with aggregate figures')
  // The buttons: Conduct PI Meeting and Download .pptx always ask; Open PI Meeting only with the whole deck (meeting.scope.full),
  // never on My PI Review (reviewOnly). PIR-261: PI Review Testing is retired.
  const page = readFileSync(new URL('../src/pages/PiMeeting.tsx', import.meta.url), 'utf8')
  assert.match(page, /onClick=\{\(\) => setAsking\('html'\)\}>Conduct PI Meeting</)
  assert.match(page, /onClick=\{\(\) => setAsking\('pptx'\)\}>Download \.pptx</)
  assert.match(page, /const asks = !reviewOnly && asksFirst\(meeting\.scope\)/)
  assert.match(page, /if \(asks\) setAsking\(true\); else meeting\.openDeck\(\)/)
})

test('TC-PIR-328: PIR-235 — the counts per group are the deck’s own (groupSections), General / Misc last with its ticked Epics, the Epics in no group with "No Epic", the Agenda sentence filled', () => {
  const settings = groups()
  const model = modelOf(settings)
  // The same rule as the deck: the deck's sections from the same Features give the same counts.
  const deck = groupSections({ pi: 'PI 26.4', builtAt: '13 Dec 2026, 10:30 CET', builtBy: 'Rita Gomez', start: '2026-09-01', settings, features: meetingFeatures(rows, () => undefined, builtInFormSetup(), '2026-09-01', 'PI 26.4') })
  assert.deepEqual([...model.groups.map((group) => group.count), model.general.count], deck.map((section) => section.features.length))
  assert.deepEqual(model.groups.map((group) => group.label), ['Platform (PLS)', 'Compliance'])
  assert.deepEqual(model.groups.map((group) => group.order), [1, 2])
  assert.deepEqual(model.groups[0].epics, ['Tools (#100)'])
  assert.deepEqual(model.groups.map((group) => group.count), [2, 1])
  // General / Misc: its ticked Epic Misc, every Epic in no team; 3 Features (Labs, Misc, no Epic).
  assert.deepEqual(model.general, { name: 'General / Misc', epics: ['Misc (#130)', 'every Epic in no team'], count: 3, shown: true, included: true, leftOut: null })
  // The Epics in no group (Misc is ticked, so not listed), then "No Epic".
  assert.deepEqual(model.noGroupEpics.map((epic) => [epic.name, epic.count]), [['Labs (#120)', 1], [noEpicName, 1]])
  // The Agenda: {PI} the number, {team} the setup's else the project, {builtBy}, {date}.
  const agenda = modelOf(groups({ agenda: 'PI {PI} of {team} by {builtBy} on {date}' }))
  assert.equal(agenda.agenda, 'PI 26.4 of Quality by Rita Gomez on 13 Dec 2026')
  assert.equal(modelOf(groups({ agenda: 'Team {team}', team: 'QE Team' })).agenda, 'Team QE Team')
  assert.equal(modelOf(groups({ agenda: '' })).agenda, noSentence)
  // An Epic not fetched is "Epic #id".
  assert.deepEqual(modelOf(groups({ teams: [{ name: 'Other', short: '', epics: [555] }] })).groups[0].epics, ['Epic #555'])
})

test('TC-PIR-328: PIR-235 — General / Misc with no Features is "not on the Agenda", and none in no group says so; PIR-90 notes are passed through', () => {
  const grouped = rows.filter((row) => row.epic && [100, 110].includes(row.epic.id))
  const model = modelOf(groups(), grouped)
  assert.equal(model.general.shown, false)
  assert.equal(model.general.count, 0)
  assert.deepEqual(model.noGroupEpics, [])
  const notes = ['Team 3: no name — left out.']
  assert.equal(modelOf(groups({ teamNotes: notes })).groupNotes, groupNotesNote(notes))
  assert.equal(modelOf(groups()).groupNotes, '')
})

test('TC-PIR-328: PIR-235 — hostile text in a group name, an Epic title and the Agenda sentence stays plain text (rendered as React text, never as HTML)', () => {
  const hostile = '<img src=x onerror="window.hacked=1">'
  const list = [...rows, { item: feature(290, null), epic: { id: 140, title: hostile } }]
  const model = modelOf(groups({ teams: [{ name: hostile, short: '', epics: [100] }], agenda: `${hostile} {PI}` }), list)
  assert.equal(model.groups[0].label, hostile)
  assert.equal(model.agenda, `${hostile} 26.4`)
  assert.ok(model.noGroupEpics.some((epic) => epic.name === `${hostile} (#140)`))
  const component = readFileSync(new URL('../src/components/PiMeetingConfirm.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(component, /dangerouslySetInnerHTML|innerHTML|<a\s/)
})

test('TC-PIR-329: PIR-236 — without groups the model is the no-groups state; with groups a hidden Agenda or Features per group is named', () => {
  const none = modelOf(defaultMeetingSettings())
  assert.equal(none.noGroups, true)
  assert.deepEqual(none.groups, [])
  assert.equal(none.hiddenAgenda, false)
  const hidden = modelOf(groups({ hiddenSlides: ['agenda', 'groups'] }))
  assert.equal(hidden.hiddenAgenda, true)
  assert.equal(hidden.hiddenGroups, true)
  assert.equal(modelOf(groups({ hiddenSlides: ['team'] })).hiddenAgenda, false)
  assert.match(hiddenAgendaText, /Agenda slide is hidden in the Slides list/)
})

test('TC-PIR-330: PIR-237 — Continue runs the clicked action, is disabled with the reason of that button or while the moved Features are read; the editors are the existing ones and the right is required', () => {
  assert.equal(continueWhy({ pi: 'PI 26.4', reading: true, actionWhy: '' }), readingWhy('PI 26.4'))
  assert.equal(readingWhy('PI 26.4'), 'The moved Features of PI 26.4 are still being read.')
  assert.equal(continueWhy({ pi: 'PI 26.4', reading: false, actionWhy: 'Building the PI Review Meeting — see Background jobs.' }), 'Building the PI Review Meeting — see Background jobs.')
  assert.equal(continueWhy({ pi: 'PI 26.4', reading: false, actionWhy: '' }), '')
  const page = readFileSync(new URL('../src/pages/PiMeeting.tsx', import.meta.url), 'utf8')
  // Continue re-checks the button's reason, then runs exactly the clicked action.
  assert.match(page, /if \(meeting\.why\) return; if \(format === 'pptx'\) meeting\.buildPptx\(\); else meeting\.build\(\)/)
  assert.match(page, /if \(!meeting\.reviewWhy\) meeting\.openDeck\(\)/)
  const component = readFileSync(new URL('../src/components/PiMeetingConfirm.tsx', import.meta.url), 'utf8')
  assert.match(component, /<PiGroupsEditorFor /)
  assert.match(component, /<PiMeetingSettingsEditorFor /)
  assert.match(component, /eyebrow="PI REVIEW · MEETING"/)
  // Cancel (ghost) first, Continue (primary) last.
  assert.match(component, /className="ghost" onClick=\{onClose\}>Cancel<\/button><button type="button" className="primary" disabled=\{Boolean\(why\)\} onClick=\{\(\) => void cont\(\)\}>Continue</)
  // The pages take the formSetupBlock reason as a required prop (fail closed).
  assert.match(readFileSync(new URL('../src/pages/PiReviewPage.tsx', import.meta.url), 'utf8'), /piForm: PiFormStore; piFormBlock: string; by: string[;}]/)
})

test('TC-PIR-331: PIR-238 — the moved Features are counted in their group and in General / Misc; the build then reads none of them again', async () => {
  clearHistories()
  const candidates = movedHere({ pi: 'p\\PI 26.4', rows, context })
  assert.deepEqual(candidates.map((item) => item.id), [211, 212, 213])
  const log = []
  const progress = []
  const read = await readMovedFeatures([{ pi: 'p\\PI 26.4', candidates }], { config, pat: 'x', readBlocked: '', read: fakeRead(history, log) }, (done, total) => progress.push(`${done}/${total}`))
  assert.deepEqual(log.sort(), [211, 212, 213])
  assert.equal(progress[0], '0/3')
  assert.equal(read.note, '')
  const counted = withMoved(rows, read.moved[0].moved, context)
  const model = modelOf(groups(), counted)
  // 211 (Audits) counts in Compliance, 212 (Labs) in General / Misc and under Labs; 213 was never in PI 26.4.
  assert.deepEqual(model.groups.map((group) => group.count), [2, 2])
  assert.equal(model.general.count, 4)
  assert.deepEqual(model.noGroupEpics.map((epic) => [epic.name, epic.count]), [['Labs (#120)', 2], [noEpicName, 1]])
  assert.equal(readingText('PI 26.4', 1, 3), 'Reading the moved Features of PI 26.4… 1 of 3')
  // The build's call (this PI and the previous one): nothing of this PI is requested again.
  const again = []
  await readMovedFeatures([{ pi: 'p\\PI 26.4', candidates }], { config, pat: 'x', readBlocked: '', read: fakeRead(history, again) })
  assert.deepEqual(again, [])
})

test('TC-PIR-331: PIR-238 — a failed, refused or blocked read shows the counts without those Features and the build’s sentence; a failed one is read again by the build; a read that never answers ends (DF-1118, DF-1119)', async () => {
  clearHistories()
  const candidates = movedHere({ pi: 'p\\PI 26.4', rows, context })
  const failing = { ...history, 212: new Error('timeout: no answer within 45 s') }
  const read = await readMovedFeatures([{ pi: 'p\\PI 26.4', candidates }], { config, pat: 'x', readBlocked: '', read: fakeRead(failing) })
  assert.match(read.note, /^ 1 Feature now in a later PI was not checked for a move out of this PI or the previous one \(the history could not be read\): left out\.$/)
  assert.doesNotMatch(read.note, /timeout|45 s|https?:/, 'the reason is a fixed text, never the error')
  const model = modelOf(groups(), withMoved(rows, read.moved[0].moved, context))
  assert.equal(model.general.count, 3, '212 is left out')
  // Once the read ended Continue is no longer held by it.
  assert.equal(continueWhy({ pi: 'PI 26.4', reading: false, actionWhy: '' }), '')
  // The build tries the failed one again — only that one.
  const again = []
  await readMovedFeatures([{ pi: 'p\\PI 26.4', candidates }], { config, pat: 'x', readBlocked: '', read: fakeRead(history, again) })
  assert.deepEqual(again, [212])
  // Refused (401/403): the read stops with the refusal's sentence.
  clearHistories()
  const refused = Object.assign(new Error('refused'), { status: 403 })
  const denied = await readMovedFeatures([{ pi: 'p\\PI 26.4', candidates }], { config, pat: 'x', readBlocked: '', read: fakeRead({ 211: refused, 212: refused, 213: refused }) })
  assert.match(denied.note, /not checked .*\(access to the history was refused\)|not checked .*\(the history could not be read\)/)
  // Blocked (the sample) or no connection: nothing is read; the counts come without them, with why.
  clearHistories()
  const log = []
  const sample = await readMovedFeatures([{ pi: 'p\\PI 26.4', candidates }], { config, pat: 'x', readBlocked: 'Synthetic sample data is loaded', read: fakeRead(history, log) })
  assert.deepEqual(log, [])
  assert.match(sample.note, /^ 3 Features now in a later PI were not checked .*\(Synthetic sample data is loaded\): left out\.$/)
  assert.equal(movedReadBlock({ config: null, readBlocked: '' }), 'Connect the Time Writing connection (with its PAT) to read the history')
  assert.match(movedResult([{ pi: 'p\\PI 26.4', candidates }], movedReadBlock({ config: null, readBlocked: '' })).note, /Connect the Time Writing connection/)
})

test('TC-PIR-331: PIR-238 — without groups nothing is read (no candidates are taken), and the component reads only with groups', () => {
  const component = readFileSync(new URL('../src/components/PiMeetingConfirm.tsx', import.meta.url), 'utf8')
  assert.match(component, /const candidates = useMemo\(\(\) => withGroups \? movedHere\(\{ pi, rows, context \}\) : \[\]/)
  // The build uses the same step (not a copy of the read).
  const prepare = readFileSync(new URL('../src/piMeetingPrepare.ts', import.meta.url), 'utf8')
  assert.match(prepare, /const read = await readMovedFeatures\(\[\{ pi, candidates: movedOf\.here \}/)
  assert.match(prepare, /here: movedHere\(\{ pi, rows, context: ctx \}\)/)
  assert.equal(prepare.match(/readHistories\(/g).length, 1, 'one call of readHistories: in the shared step')
})

test('TC-PIR-331: PIR-238 — one pending read per PI and candidate set: open → Cancel → open requests each Feature once (DF-1120)', async () => {
  clearHistories()
  const candidates = movedHere({ pi: 'p\\PI 26.4', rows, context })
  const log = []
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const slow = async (operation, extra) => { await gate; return fakeRead(history, log)(operation, extra) }
  const key = movedReadKey('p\\PI 26.4', candidates)
  const run = (onProgress) => readMovedFeatures([{ pi: 'p\\PI 26.4', candidates }], { config, pat: 'x', readBlocked: '', read: slow }, onProgress)
  // First pop-up opens, then Cancel (stops listening only).
  const seen = []
  const first = sharedRead(key, run, (done, total) => seen.push(`${done}/${total}`))
  first.stop()
  // Second pop-up (a new click) joins the same read and gets its progress so far.
  const second = sharedRead(key, run, (done, total) => seen.push(`b ${done}/${total}`))
  assert.equal(pendingReadCount(), 1)
  assert.equal(second.promise, first.promise)
  release()
  const result = await second.promise
  assert.equal(result.note, '')
  assert.deepEqual(log.sort(), [211, 212, 213], 'each Feature requested once')
  assert.equal(pendingReadCount(), 0)
  assert.ok(seen.includes('b 0/3'))
  // Another candidate set (a refetch with a new Changed Date) is another key.
  assert.notEqual(movedReadKey('p\\PI 26.4', [{ ...candidates[0], changedDate: '2026-12-13T10:00:00Z' }]), movedReadKey('p\\PI 26.4', [candidates[0]]))
})

// PIR-280: the tick "Show the counts on team dividers" in the pop-up, saved by Continue.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const component = () => read('src/components/PiMeetingConfirm.tsx')

test('PIR-280: hiddenTeam — set with groups when Sections per person are hidden (the default), clear when shown and without groups', () => {
  // PIR-282, PIR-292: the team dividers come from the kind Team dividers and Releases per team (shown by default), else from
  // the Sections per person — the note shows only while both kinds are hidden.
  assert.equal(modelOf(groups()).hiddenTeam, false, 'the default deck has the team dividers (group-flow is shown)')
  assert.equal(modelOf(groups({ hiddenSlides: ['team', 'group-flow'] })).hiddenTeam, true)
  assert.equal(modelOf(groups({ hiddenSlides: ['group-flow'] })).hiddenTeam, false, 'the Sections per person draw them')
  assert.equal(modelOf(groups({ hiddenSlides: [] })).hiddenTeam, false)
  assert.equal(modelOf(groups({ hiddenSlides: ['agenda'] })).hiddenTeam, false)
  assert.equal(modelOf(defaultMeetingSettings()).hiddenTeam, false, 'no groups: the no-groups text, no dividers to explain')
  assert.equal(hiddenTeamText, 'The team dividers are hidden in the Slides list (Edit meeting presentation…).')
  assert.match(component(), /model\.hiddenTeam && <Notice tone="warning">\{hiddenTeamText\}<\/Notice>/)
})

test('PIR-280: the tick shows the saved value, one text with the editor, only in the groups branch; the pending line shows while it differs', () => {
  const c = component()
  assert.match(c, /const saved = Boolean\(source\.settings\?\.groupDividerCounts\)/)
  assert.match(c, /const \[pending, setPending\] = useState<boolean \| null>\(null\)/, 'a pending choice, initialised from the saved value')
  assert.match(c, /const ticked = pending \?\? saved, changed = ticked !== saved/)
  assert.match(c, /\{changed && <small className="muted" role="status">\{savedOnContinueText\}<\/small>\}/)
  assert.equal(savedOnContinueText, 'Saved for everyone when you continue')
  assert.equal(groupDividerCountsLabel, 'Show the counts on team dividers')
  assert.match(groupDividerCountsHelp, /In the PI, Created during the PI, Closed, Carried forward/)
  const editor = read('src/components/PiMeetingSettingsPanel.tsx')
  assert.match(editor, /\{groupDividerCountsLabel\}<\/label>\s*<small>\{groupDividerCountsHelp\}<\/small>/, 'the editor uses the same texts')
  // Under the Groups table (before the Epics in no group), in the groups branch (after "model.noGroups ?"), not in the no-groups one.
  const tick = c.indexOf('groupDividerCountsLabel}</label>'), noGroups = c.indexOf('{model.noGroups ? <>'), groupsBranch = c.indexOf('</> : <>', noGroups)
  assert.ok(tick > groupsBranch && tick < c.indexOf('<h3>Epics of {name} in no team</h3>'))
  assert.match(c, /checked=\{ticked\}/)
})

test('PIR-280: the saved value is read back (true only when ticked; written only when ticked, by the editor’s own serializer)', () => {
  const off = withGroupDividerCounts(defaultMeetingSettings(), false)
  assert.deepEqual(off.changes, [], 'unticked stays unticked: nothing to save')
  const on = withGroupDividerCounts(defaultMeetingSettings(), true)
  assert.deepEqual(on.changes, ['counts on team dividers'], 'the change log of the editor')
  assert.equal(on.next.groupDividerCounts, true)
  const written = serializeMeetingSettings(on.next)
  assert.equal(written.groupDividerCounts, true)
  assert.equal(parseMeetingSettings(JSON.parse(JSON.stringify(written))).groupDividerCounts, true, 'read back as ticked')
  const cleared = withGroupDividerCounts(on.next, false)
  assert.deepEqual(cleared.changes, ['counts on team dividers'])
  assert.equal('groupDividerCounts' in serializeMeetingSettings(cleared.next), false, 'unticked again: the key is not written')
  // The other values travel unchanged.
  assert.deepEqual(on.next.teams, defaultMeetingSettings().teams)
  assert.equal(on.next.agenda, defaultMeetingSettings().agenda)
})

test('PIR-280: Continue saves the changed tick first and only then builds; an unchanged tick writes nothing; a failed save builds nothing', async () => {
  const log = []
  const ok = await saveTickFirst(true, async () => { log.push('save'); return true })
  assert.deepEqual(ok, { proceed: true, saved: true })
  assert.deepEqual(log, ['save'])
  const unchanged = await saveTickFirst(false, async () => { log.push('write!'); return true })
  assert.deepEqual(unchanged, { proceed: true, saved: false })
  assert.deepEqual(log, ['save'], 'no write')
  const nothing = await saveTickFirst(true, async () => false)
  assert.deepEqual(nothing, { proceed: true, saved: false }, 'the saved value already was the choice: no write, build')
  const failed = await saveTickFirst(true, async () => { throw new Error('The write was refused (403).') })
  assert.deepEqual(failed, { proceed: false, reason: 'The write was refused (403).' })
  assert.equal(notSavedText(failed.reason), 'Not saved: The write was refused (403).')
  const c = component()
  // Continue: unchanged → the build as today; failed → "Not saved", pop-up open, no build; saved → the build only once the
  // page holds the saved setup (a new `source.settings`), so it does not run on the old closure.
  assert.match(c, /if \(!changed\) return onContinue\(\)/)
  assert.match(c, /if \(editBlock \|\| !editors\.store\) return setNotSaved\(notSavedText\(/, 'fails closed at the click: no write, no build')
  assert.match(c, /if \(!result\.proceed\) return setNotSaved\(notSavedText\(result\.reason\)\)/)
  assert.match(c, /if \(result\.saved\) setAfter\(\{ before: source\.settings \}\); else onContinue\(\)/)
  assert.match(c, /useEffect\(\(\) => \{ if \(after && source\.settings !== after\.before\) goOn\(\) \}, \[after, source\.settings\]\)/)
  assert.match(c, /const goOn = useEffectEvent\(\(\) => onContinue\(\)\)/, 'the latest onContinue (and with it the build) is called')
  assert.match(c, /\{notSaved && <Notice tone="error">\{notSaved\}<\/Notice>\}/)
  // The build reads the setup of its own render (usePiMeeting's `setup`) — the same render as source.settings.
  const hook = read('src/usePiMeeting.ts')
  assert.match(hook, /settings: setup\.meeting/)
  assert.match(hook, /prepareMeeting\(\{ pi, rows, setup,/)
})

test('PIR-280: the save is the editor’s own saver; Cancel, ×, Escape and the tick itself write nothing', () => {
  const panel = read('src/components/PiMeetingSettingsPanel.tsx')
  assert.match(panel, /export async function saveGroupDividerCounts\(store: PiFormStore, by: string, value: boolean\)/)
  assert.match(panel, /await saver\(store, by\)\(next, changes\)/, 'same saver: same store, by-name commit, merge')
  assert.equal((panel.match(/const saver = /g) ?? []).length, 1, 'no second save path')
  const c = component()
  // The only write in the component is Continue's save; the tick, Cancel and the Modal's × / Escape only change state or close.
  assert.equal((c.match(/saveGroupDividerCounts\(/g) ?? []).length, 1)
  assert.match(c, /onChange=\{\(event\) => \{ setPending\(event\.target\.checked\); setNotSaved\(''\) \}\}/)
  assert.match(c, /<Modal wide [^>]*onClose=\{onClose\}/)
  assert.match(c, /className="ghost" onClick=\{onClose\}>Cancel</)
})

test('PIR-280: a blocked editor disables the tick with the editors’ reason; Open PI Meeting without a store is disabled with the page reason', () => {
  const c = component()
  assert.match(c, /const editBlock = editors\.block \|\| \(editors\.store \? '' : 'The PI Review form setup is not available on this page\.'\)/)
  assert.match(c, /disabled=\{Boolean\(editBlock\) \|\| saving \|\| Boolean\(after\)\} title=\{editBlock \|\| undefined\}/)
  assert.match(c, /<WriteBlocked reason=\{editBlock\} \/>/, 'the pop-up’s own line, once')
  // Without a store nothing is written even if the tick were changed.
  assert.match(c, /editBlock \|\| !editors\.store\) return setNotSaved\(/)
  const page = read('src/pages/PiMeeting.tsx')
  assert.match(page, /editors \?\? \{ block: 'The PI Review form setup is not available on this page\.', by: '' \}/)
  // Every user of the pop-up goes through these two buttons (PI Review: MeetingButton + MeetingOpenButton with the page's editors).
  assert.match(read('src/pages/PiReviewPage.tsx'), /<MeetingButton meeting=\{meeting\} editors=\{editors\} \/><MeetingOpenButton meeting=\{meeting\} editors=\{editors\}/)
})
