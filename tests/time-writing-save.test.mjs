import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beginRowSave, changedRowKeys, draftsAfterSave, endRowSave, hoursText, isChanged, rowSaveFor, rowSaveSnapshot, subscribeRowSave, tickedAfterSave } from '../src/timeWritingSave.ts'
import { isRunning, listJobs, resetJobs, runInBackground } from '../src/backgroundJobs.ts'
import { appShellSource } from './app-shell-source.mjs'

// Time Writing (ACT-39…ACT-44; TC-ACT-33…TC-ACT-37): which rows count as unsaved (the rows Save counts), what stays
// typed after a save (a row edited or ticked meanwhile, a failed row, a new Task whose hours were not written), the
// store of the rows a running save holds, and one save at a time (the background job key the page's writes share).
// The page's own part is checked on its source text: one changed set for the count, the colour and the word; the
// fields disabled per row key; no wipe of the typed hours.
// ACT-48, ACT-50 (TC-ACT-42, TC-ACT-44): a running save holds its rows only in the month and for the person it was
// started for; its end touches only the mount that started it; after Discard changes a failed row keeps nothing typed
// and is named in the result of the job.
const app = appShellSource().replace(/\r\n/g, '\n')
const page = readFileSync(new URL('../src/pages/MyActivitiesPage.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const css = readFileSync(new URL('../src/fresh.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
// A part of the page's source: from a start marker up to an end marker (both must be there).
const part = (from, to) => { const start = page.indexOf(from); assert.ok(start >= 0, `the page has "${from}"`); const end = page.indexOf(to, start + from.length); assert.ok(end > start, `the page has "${to}" after "${from}"`); return page.slice(start, end) }
const saveAll = part('function saveAll()', '// ACT-17')
const columns = part('const activityColumns', '// ACT-34')

// Month Tasks as the page holds them: A saved 8 / 2, B saved 16 / nothing, C nothing saved.
const rows = [
  { key: 'task:1', task: { originalEstimate: 8, completedWork: 2 } },
  { key: 'task:2', task: { originalEstimate: 16, completedWork: null } },
  { key: 'task:3', task: {} },
]
// The page's rule for what Save counts (ACT-03): the changed month Tasks, then the rows to add that are ticked.
const toAdd = ['feature:40', 'story:51', 'feature:60:PTO']
const counted = (drafts, ticked) => [...changedRowKeys(rows, drafts), ...toAdd.filter((key) => ticked[key] ?? false)]

test('ACT-39, ACT-40: the changed set is the set Save counts — a month Task whose Planned or Actual differs from the saved value and a row ticked to add; typed back or unticked it leaves the set (TC-ACT-33)', () => {
  // The text an hour field shows for a saved value: nothing saved is empty, 0 is "0".
  assert.deepEqual([hoursText(8), hoursText(0), hoursText(2.5), hoursText(null), hoursText(undefined)], ['8', '0', '2.5', '', ''])
  // Nothing typed, nothing ticked: nothing counts.
  assert.deepEqual(counted({}, {}), [])
  assert.equal(isChanged(undefined, rows[0].task), false)
  assert.equal(isChanged({}, rows[0].task), false, 'a row that was touched but holds no typed text is not changed')
  // Planned or Actual typed and different from the saved value: the row counts — each field alone, and both.
  assert.equal(isChanged({ planned: '10' }, rows[0].task), true)
  assert.equal(isChanged({ actual: '4' }, rows[0].task), true)
  assert.equal(isChanged({ planned: '10', actual: '4' }, rows[0].task), true)
  assert.equal(isChanged({ planned: '8', actual: '4' }, rows[0].task), true, 'one field typed back, the other still differs')
  // Typed back to the saved value: not changed any more — without a save (ACT-40).
  assert.equal(isChanged({ planned: '8', actual: '2' }, rows[0].task), false)
  assert.equal(isChanged({ actual: '' }, rows[1].task), false, 'emptied again where nothing was saved')
  assert.equal(isChanged({ planned: '', actual: '' }, rows[2].task), false)
  // The edges of "differs": an emptied field that had a value, a 0 where nothing was saved, another spelling of the number.
  assert.equal(isChanged({ actual: '' }, rows[0].task), true, 'the saved 2 was cleared')
  assert.equal(isChanged({ actual: '0' }, rows[1].task), true, '0 typed where nothing was saved')
  assert.equal(isChanged({ actual: '2.0' }, rows[0].task), true, 'the text is compared, as the Save count always did')
  assert.equal(isChanged({ actual: '0' }, { completedWork: 0 }), false)
  // The set, in the order of the rows: only the rows that differ.
  const drafts = { 'task:3': { planned: '5' }, 'task:1': { actual: '4' }, 'task:2': { planned: '16' }, 'task:9': { actual: '1' } }
  assert.deepEqual(changedRowKeys(rows, drafts), ['task:1', 'task:3'], 'B was typed back to 16; a draft of a row that is not listed does not count')
  // With a row ticked to add: the set Save counts ("Save 3 activities").
  assert.deepEqual(counted(drafts, { 'story:51': true }), ['task:1', 'task:3', 'story:51'])
  // A row to add counts by its tick alone, not by hours typed in it.
  assert.deepEqual(counted({ 'feature:40': { planned: '3' } }, {}), [])
  assert.deepEqual(counted({ 'feature:40': { planned: '3' } }, { 'feature:40': true }), ['feature:40'])
  // Typed back and unticked: both leave the set.
  assert.deepEqual(counted({ ...drafts, 'task:1': { actual: '2' } }, { 'story:51': false }), ['task:3'])
  assert.deepEqual(counted({ 'task:1': { actual: '2' }, 'task:3': { planned: '' } }, {}), [])
})

test('ACT-40: draftsAfterSave drops the typed hours of each saved row and tickedAfterSave its tick, so its mark goes (TC-ACT-33)', () => {
  const sent = { 'task:1': { actual: '4' }, 'task:3': { planned: '5', actual: '1' }, 'feature:40': { planned: '3' } }
  const ticked = { 'feature:40': true, 'story:51': true }
  const after = draftsAfterSave(sent, sent, { saved: ['feature:40', 'story:51', 'task:1', 'task:3'] })
  assert.deepEqual(after, {}, 'every saved row loses what was typed (story:51 had no hours typed: nothing to drop)')
  assert.deepEqual(tickedAfterSave(ticked, ['feature:40', 'story:51']), {}, 'the rows whose Task was added lose their tick')
  // The marks: no month Task differs any more and no row is ticked — also against the values as they were before the save.
  assert.deepEqual(changedRowKeys(rows, after), [])
  assert.deepEqual(counted(after, tickedAfterSave(ticked, ['feature:40', 'story:51'])), [])
  // Only the saved rows: a row the save did not write keeps its draft and its tick.
  const partly = draftsAfterSave(sent, sent, { saved: ['task:1'] })
  assert.deepEqual(partly, { 'task:3': { planned: '5', actual: '1' }, 'feature:40': { planned: '3' } })
  assert.deepEqual(tickedAfterSave(ticked, ['story:51']), { 'feature:40': true })
  // Neither changes what it was given, and nothing to do gives the same object back (no needless redraw).
  assert.deepEqual(sent, { 'task:1': { actual: '4' }, 'task:3': { planned: '5', actual: '1' }, 'feature:40': { planned: '3' } })
  assert.deepEqual(ticked, { 'feature:40': true, 'story:51': true })
  assert.equal(draftsAfterSave(sent, sent, {}), sent)
  assert.equal(draftsAfterSave(sent, sent, { saved: ['task:77'] }), sent)
  assert.equal(tickedAfterSave(ticked, []), ticked)
  assert.equal(tickedAfterSave(ticked, ['feature:99']), ticked)
  // Iterables are taken, as the page may pass a Set.
  assert.deepEqual(draftsAfterSave(sent, sent, { saved: new Set(['task:1', 'task:3', 'feature:40']) }), {})
  assert.deepEqual(tickedAfterSave(ticked, new Set(['feature:40'])), { 'story:51': true })
})

test('ACT-39: MyActivitiesPage marks a row and counts it for Save from the same changed set — one rule (TC-ACT-33)', () => {
  // The changed month Tasks come from isChanged of the shared module; the rows to add from their tick.
  assert.match(page, /import \{[^}]*\bisChanged\b[^}]*\} from '\.\.\/timeWritingSave'/)
  assert.match(page, /const changedExisting = existing\.filter\(\(row\) => isChanged\(hours\[row\.key\], row\.task!\)\)/)
  assert.match(page, /const chosenNew = toAdd\.filter\(isTicked\)/)
  // One set: the number on Save, the keys of the marked rows.
  assert.match(page, /const pendingCount = changedExisting\.length \+ chosenNew\.length/)
  assert.match(page, /const pendingKeys = new Set\(\[\.\.\.changedExisting, \.\.\.chosenNew\]\.map\(\(row\) => row\.key\)\)/)
  // The colour and the word come from that set (and from the rows the running save holds, until it ends) — nothing else.
  assert.match(page, /const rowMarked = \(row: Row\) => pendingKeys\.has\(row\.key\) \|\| rowSave\.marked\.has\(row\.key\)/)
  assert.match(page, /rowMarked\(row\) \? 'act-changed' : ''/)
  assert.equal(page.split("'act-changed'").length - 1, 1, 'the class is given in one place')
  assert.match(page, /pendingKeys\.has\(row\.key\) \? <> · <b className="act-row-state">Unsaved<\/b><\/>/)
  assert.equal(page.split('>Unsaved<').length - 1, 1, 'the word is written in one place')
  // Both kinds of row show the word: a month Task and a row to add.
  assert.equal(columns.split('{rowState(row)}').length - 1, 2)
  // Save counts and writes that same set, and the Unsaved changes tile starts from the same number.
  assert.match(page, /pendingCount \? `Save \$\{pendingCount\} activit\$\{pendingCount === 1 \? 'y' : 'ies'\}` : 'Nothing to save'/)
  assert.match(saveAll, /const edits = hours, chosen = chosenNew, changed = changedExisting/)
  assert.match(page, /const unsaved = pendingCount \+ /)
  // The tint: the amber highlight token behind every cell of the row, on screen only (no tint in print), tokens only.
  const rule = /@media screen\{\.data-table\.act-table tr\.act-changed td\{background:var\(--hl-amber-bg\)\}/
  assert.match(css, rule)
  for (const line of css.split('\n').filter((entry) => entry.includes('act-changed') || entry.includes('act-row-state'))) assert.doesNotMatch(line.replace(/@media[^{]*\{/g, ''), /#[0-9a-f]{3,8}\b|rgb\(/i, `tokens only: ${line}`)
  assert.equal(css.split('\n').filter((line) => line.includes('tr.act-changed') && !line.includes('@media screen')).length, 0, 'no rule for the mark outside @media screen')
})

test('ACT-41: the lock store holds exactly the keys of the rows a save writes and is cleared when the save ends, also when it throws (TC-ACT-34)', async () => {
  endRowSave()
  const idle = rowSaveSnapshot()
  assert.deepEqual([[...idle.keys], [...idle.marked]], [[], []], 'nothing is held while no save runs')
  let heard = 0
  const stop = subscribeRowSave(() => { heard += 1 })
  endRowSave()
  assert.equal(heard, 0, 'ending when nothing runs tells nobody')
  // A save of two rows: exactly those keys, and the rows that keep their mark until it ends.
  beginRowSave(['task:1', 'feature:40'], ['task:1', 'feature:40'])
  const held = rowSaveSnapshot()
  assert.deepEqual([...held.keys].sort(), ['feature:40', 'task:1'])
  assert.deepEqual([...held.marked].sort(), ['feature:40', 'task:1'])
  assert.equal(held.keys.has('task:2'), false, 'another row is not held')
  assert.equal(heard, 1)
  assert.equal(rowSaveSnapshot(), held, 'the same snapshot until the set changes (useSyncExternalStore)')
  endRowSave()
  assert.equal(rowSaveSnapshot(), idle)
  assert.equal(heard, 2)
  // Close Tasks and Add a new activity hold rows without the mark (their rows were not counted by Save).
  beginRowSave(['task:2'])
  assert.deepEqual([[...rowSaveSnapshot().keys], [...rowSaveSnapshot().marked]], [['task:2'], []])
  endRowSave()
  // A save that writes no row holds none.
  beginRowSave([])
  assert.equal(rowSaveSnapshot().keys.size, 0)
  endRowSave()
  assert.equal(rowSaveSnapshot(), idle)
  // As the page runs it — a background job with try / finally: held while it runs, cleared when it throws.
  resetJobs()
  let fail
  assert.equal(runInBackground('activities:save', 'Save 1 activity', async () => {
    beginRowSave(['task:3'], ['task:3'])
    try { await new Promise((_, reject) => { fail = reject }); return { text: 'never' } } finally { endRowSave() }
  }), true)
  assert.deepEqual([...rowSaveSnapshot().keys], ['task:3'], 'held from the moment the save starts')
  fail(new Error('Failed to fetch'))
  await settle()
  assert.deepEqual([listJobs()[0].state, listJobs()[0].detail], ['error', 'Failed to fetch'])
  assert.equal(rowSaveSnapshot(), idle, 'no row stays locked after an error')
  // … and when it ends with its result.
  let finish
  runInBackground('activities:save', 'Save 1 activity', async () => {
    beginRowSave(['task:1'], ['task:1'])
    try { await new Promise((resolve) => { finish = resolve }); return { text: '0 activities added, 1 updated.' } } finally { endRowSave() }
  })
  assert.deepEqual([...rowSaveSnapshot().keys], ['task:1'])
  finish()
  await settle()
  assert.equal(rowSaveSnapshot(), idle)
  // A listener that stopped listening hears nothing more.
  const before = heard
  stop()
  beginRowSave(['task:1']); endRowSave()
  assert.equal(heard, before)
  // Every job of the page that holds rows releases them in a finally.
  for (const [name, from, to] of [['Save', 'function saveAll()', '// ACT-17'], ['Close', 'function runClose(', 'function saveNew()'], ['Add a new activity', 'function saveNew()', '// ACT-34']]) {
    const body = part(from, to)
    assert.equal(body.split('beginRowSave(').length - 1, 1, `${name} holds its rows once`)
    assert.match(body, /\} finally \{ endRowSave\(\) \}/, `${name} releases them in a finally`)
    assert.ok(body.indexOf('beginRowSave(') > body.indexOf("runInBackground('activities:save'"), `${name} holds them inside its job, so a refused start holds nothing`)
  }
  // What each holds: Save the rows it counted (marked until it ends), Close the month Tasks being closed, Add the Task it replaces.
  assert.match(saveAll, /const keys = \[\.\.\.chosen, \.\.\.changed\]\.map\(\(row\) => row\.key\)\s+beginRowSave\(keys, keys, scope\)/)
  assert.match(page, /beginRowSave\(selection\.items\.map\(\(item\) => `task:\$\{item\.id\}`\), \[\], scope\)/)
  assert.match(page, /lockedKeys = existingTask \? \[`task:\$\{existingTask\.id\}`\] : \[\]/)
  // A holiday's hours, a new User Story and a new work Task hold no row.
  for (const [from, to] of [['function saveHolidayHours()', 'const capacityWhy'], ['function saveWorkTask()', 'function saveStory()'], ['function saveStory()', '// ACT-18']]) assert.doesNotMatch(part(from, to), /beginRowSave/)
})

test('ACT-41: MyActivitiesPage disables the hour fields and the tick box per row key, not by the page-wide saving flag (TC-ACT-34)', () => {
  // The store is read with useSyncExternalStore, so the page follows a save that outlives it.
  // ACT-48: … and holds its rows only in the month and for the person it was started for (rowSaveFor).
  assert.match(page, /const rowSave = rowSaveFor\(useSyncExternalStore\(subscribeRowSave, rowSaveSnapshot\), scope\)/)
  // The hour fields: the row's own reasons, or the row is held by the running save.
  assert.match(page, /const hourInput = \(row: Row, field: keyof Hours, disabled: boolean\) => <input className="act-hours"[^>]*disabled=\{disabled \|\| rowSave\.keys\.has\(row\.key\)\}/)
  // The tick box of a row to add and the Close tick box of a month Task: per row key.
  assert.match(columns, /aria-label=\{`Add \$\{row\.title\}`\} checked=\{isTicked\(row\)\} disabled=\{rowSave\.keys\.has\(row\.key\)\}/)
  assert.match(columns, /aria-label=\{`Close \$\{row\.title\}`\} checked=\{closing\[row\.key\] \?\? false\} disabled=\{rowSave\.keys\.has\(row\.key\)\}/)
  // No cell of the table is disabled by the page-wide flag, and the hour fields' own reasons do not name it.
  assert.doesNotMatch(columns, /\bsaving\b/, 'the columns do not read the page-wide saving flag')
  assert.doesNotMatch(part('const hourInput', '// ACT-33'), /\bsaving\b/)
  const reasons = [...columns.matchAll(/hourInput\(row, '(planned|actual)', ([^\n]*?)\) \},?\n/g)].map((match) => match[2])
  assert.equal(reasons.length, 2, 'Planned (h) and Actual (h)')
  // MON-26 (TC-MON-13): a row to add keeps its Planned field after the planning lock (its new Task is tagged ad-hoc and
  // created with the hours); its Actual field follows the actuals lock; an existing Task follows the locks as before.
  assert.match(reasons[0], /^row\.task \? planLocked \|\| adhocTask\(row\.task\) \|\| closedTask\(row\) \|\| Boolean\(row\.holiday\) : !isTicked\(row\)$/, 'Planned: locked on an existing Task, open on a ticked row to add')
  assert.match(reasons[1], /^row\.task \? actualLocked \|\| .*closedTask\(row\) \|\| Boolean\(row\.holiday\) : actualLocked \|\| !isTicked\(row\)$/, 'Actual: the actuals lock, a closed Task, a holiday, a row not ticked — as before')
  // The reason in the row: Saving… in place of Unsaved for a held row.
  assert.match(page, /const rowState = \(row: Row\) => rowSave\.keys\.has\(row\.key\) \? <> · <b className="act-row-state">Saving…<\/b><\/> : pendingKeys\.has/)
  // What stays usable while a save runs is not tied to the flag: Add of a suggestion, Add all, the fold of Leave to add.
  const suggestions = part('aria-labelledby="act-suggest"', '{holidayEdit && <Modal')
  assert.doesNotMatch(suggestions, /\bsaving\b/)
  assert.doesNotMatch(part('className="text-button act-leave-toggle"', '</button>'), /disabled/)
})

test('ACT-42: draftsAfterSave keeps the hours typed on another row while the save ran and tickedAfterSave a row ticked meanwhile; the save writes the values of the moment it started (TC-ACT-35)', () => {
  // Save pressed with A changed; while it ran B was typed and a Leave to add row ticked with hours.
  const sent = { 'task:1': { actual: '4' } }
  const current = { 'task:1': { actual: '4' }, 'task:2': { actual: '5' }, 'feature:60:PTO': { planned: '8' } }
  const after = draftsAfterSave(current, sent, { saved: ['task:1'] })
  assert.deepEqual(after, { 'task:2': { actual: '5' }, 'feature:60:PTO': { planned: '8' } }, 'only the row the save wrote is cleared')
  assert.deepEqual(tickedAfterSave({ 'feature:60:PTO': true }, []), { 'feature:60:PTO': true }, 'the tick made meanwhile stays')
  // They count for the next Save: B differs from its saved value, the leave row is ticked.
  assert.deepEqual(counted(after, { 'feature:60:PTO': true }), ['task:2', 'feature:60:PTO'])
  // A save that added a Task (the full refresh follows): a row ticked meanwhile is not unticked with it.
  assert.deepEqual(tickedAfterSave({ 'feature:40': true, 'story:51': true }, ['feature:40']), { 'story:51': true })
  // The values of the moment Save was pressed are a snapshot of their own: what is typed later does not change it …
  assert.deepEqual(sent, { 'task:1': { actual: '4' } })
  assert.deepEqual(current, { 'task:1': { actual: '4' }, 'task:2': { actual: '5' }, 'feature:60:PTO': { planned: '8' } }, 'the drafts given are not changed')
  // … and a saved row whose draft is no longer what was sent keeps the newer text (never overwritten by the end of a save).
  assert.deepEqual(draftsAfterSave({ 'task:1': { actual: '7' } }, sent, { saved: ['task:1'] }), { 'task:1': { actual: '7' } })
  assert.deepEqual(draftsAfterSave({ 'task:1': { actual: '4', planned: '9' } }, sent, { saved: ['task:1'] }), { 'task:1': { actual: '4', planned: '9' } }, 'the other field typed meanwhile')
  // A row that was not in the drafts when Save was pressed and is typed now (a new Task added without hours): kept.
  assert.deepEqual(draftsAfterSave({ 'feature:40': { actual: '2' } }, {}, { saved: ['feature:40'] }), { 'feature:40': { actual: '2' } })
  // The page: the job writes from the snapshot taken when Save was pressed, never from the drafts as they are later.
  const job = saveAll.slice(saveAll.indexOf("runInBackground('activities:save'"))
  assert.ok(saveAll.indexOf('const edits = hours, chosen = chosenNew, changed = changedExisting') < saveAll.indexOf("runInBackground('activities:save'"), 'the snapshot is taken before the job starts')
  assert.doesNotMatch(job, /hours\[row\.key\]|\bchangedExisting\b|\bchosenNew\b|\bticked\[/, 'the job reads edits / chosen / changed only')
  assert.match(job, /for \(const \[index, row\] of chosen\.entries\(\)\)/)
  assert.match(job, /for \(const \[index, row\] of changed\.entries\(\)\)/)
  assert.match(job, /effortOf\(edits\[row\.key\] \?\? \{\}\)/)
  assert.match(job, /edit = edits\[row\.key\] \?\? \{\}/)
  // At its end the drafts and ticks of that moment go through the two functions (a functional update: the state then).
  assert.match(job, /setHours\(\(current\) => draftsAfterSave\(current, edits, \{ saved: savedKeys, failed: failedKeys, moved \}\)\)/)
  assert.match(job, /setTicked\(\(current\) => tickedAfterSave\(current, createdKeys\)\)/)
})

test('ACT-42, ACT-43: MyActivitiesPage does not wipe the typed hours at the end of a save — no setHours({}) (TC-ACT-35)', () => {
  // ACT-46, ACT-50: the one place that empties them is Discard changes of the leave question (discardTyped), asked for
  // by the person — never the end of a save.
  const discard = page.split('\n').find((line) => line.includes('const discardTyped = '))
  assert.match(discard, /const discardTyped = useCallback\(\(\) => \{ setHours\(\{\}\); setTicked\(\{\}\); setNewHours\(\{\}\); setClosing\(\{\}\); setCloseMode\(false\) \}, \[\]\)/)
  const rest = page.replace(discard, '')
  assert.doesNotMatch(rest, /setHours\(\s*\{\s*\}\s*\)/, 'no setHours({})')
  assert.doesNotMatch(rest, /setTicked\(\s*\{\s*\}\s*\)/, 'no setTicked({})')
  assert.doesNotMatch(saveAll, /discardTyped/, 'a save never discards')
  // Besides it the typed hours change in two places only: a field typed in, and the end of a save through draftsAfterSave.
  const setters = [...rest.matchAll(/\bsetHours\(([^\n]{0,60})/g)].map((match) => match[1])
  assert.equal(setters.length, 2, setters.join(' | '))
  assert.ok(setters.some((text) => text.startsWith('(current) => ({ ...current, [row.key]:')), 'typing in a field')
  assert.ok(setters.some((text) => text.startsWith('(current) => draftsAfterSave(current, edits,')), 'the end of a save')
  // The ticks: a tick box, Add, Add all, and the end of a save through tickedAfterSave — each keeps the other ticks.
  const ticks = [...rest.matchAll(/\bsetTicked\(([^\n]{0,60})/g)].map((match) => match[1])
  assert.equal(ticks.length, 4, ticks.join(' | '))
  for (const text of ticks) assert.ok(text.startsWith('(current) => ({ ...current, ') || text.startsWith('(current) => tickedAfterSave(current, createdKeys)'), text)
  // The other jobs of the page (close, a new activity, a User Story, a Task, a holiday) do not touch the typed hours.
  for (const [from, to] of [['function runClose(', 'function saveNew()'], ['function saveNew()', '// ACT-34'], ['function saveWorkTask()', '// ACT-18'], ['function saveHolidayHours()', 'const capacityWhy']]) assert.doesNotMatch(part(from, to), /\bsetHours\(|\bsetTicked\(/)
})

test('ACT-43: draftsAfterSave keeps the typed hours of a failed row and tickedAfterSave its tick; the saved rows of the same save are cleared (TC-ACT-36)', () => {
  // One save: A written, E failed; a Leave to add row whose Task could not be added (ticked, 8 typed); a suggestion added.
  const sent = { 'task:1': { actual: '6' }, 'task:2': { actual: '1' }, 'feature:60:PTO': { planned: '8' }, 'feature:40': { planned: '3' } }
  const ticked = { 'feature:60:PTO': true, 'feature:40': true }
  const after = draftsAfterSave(sent, sent, { saved: ['feature:40', 'task:1'], failed: ['feature:60:PTO', 'task:2'] })
  assert.deepEqual(after, { 'task:2': { actual: '1' }, 'feature:60:PTO': { planned: '8' } }, 'the failed rows keep what was typed, the saved ones are cleared')
  // No Task was created for the failed row to add: it stays ticked; the added one loses its tick.
  const ticks = tickedAfterSave(ticked, ['feature:40'])
  assert.deepEqual(ticks, { 'feature:60:PTO': true })
  // Both failed rows still count: marked, in Save and in Unsaved changes ("Save 2 activities").
  assert.deepEqual(counted(after, ticks), ['task:2', 'feature:60:PTO'])
  // Every row failed (the network went): nothing is cleared, the same object is kept.
  assert.equal(draftsAfterSave(sent, sent, { failed: Object.keys(sent) }), sent)
  assert.equal(tickedAfterSave(ticked, []), ticked)
  // A row named both saved and failed is kept (failed wins: never drop what may not be written).
  assert.deepEqual(draftsAfterSave({ 'task:1': { actual: '6' } }, { 'task:1': { actual: '6' } }, { saved: ['task:1'], failed: ['task:1'] }), { 'task:1': { actual: '6' } })
  // The failed row edited after the result, then saved: cleared by that save.
  const retyped = { ...after, 'task:2': { actual: '2' } }
  assert.deepEqual(draftsAfterSave(retyped, retyped, { saved: ['task:2'] }), { 'feature:60:PTO': { planned: '8' } })
  // The page: a failed month Task and a row whose Task could not be added are named failed, with the reason in the result.
  assert.match(saveAll, /catch \(failure\) \{ failed\.push\(`#\$\{task\.id\}: \$\{failure instanceof Error \? failure\.message : 'failed'\}`\); failedKeys\.push\(row\.key\) \}/)
  // (a row to add: the reason alone when no Task was added; "Task #n added, its hours not saved: reason" when it was)
  assert.match(saveAll, /const reason = failure instanceof Error \? failure\.message : 'failed'\s+failed\.push\(taskId != null && !written \? `\$\{row\.title\}: Task #\$\{taskId\} added, its hours not saved: \$\{reason\}` : `\$\{row\.title\}: \$\{reason\}`\)/)
  assert.match(saveAll, /if \(taskId == null\) failedKeys\.push\(row\.key\)/)
  assert.match(saveAll, /\$\{failed\.length \? ` \$\{failed\.length\} failed — \$\{failed\.join\(' · '\)\}` : ''\}/)
  // A month Task is named saved only after its write returned (it throws when Azure DevOps does not confirm the hours).
  assert.match(saveAll, /try \{ const result = await azure\.saveTimeWritingEffort\([^\n]*saved \+= 1; savedKeys\.push\(row\.key\) \}/)
})

test('ACT-43: a new row whose Task was added but whose hours were not saved carries the typed hours under the key of the new Task (TC-ACT-36)', () => {
  // The suggestion feature:40 was added as Task #812, then the write of its hours failed.
  const sent = { 'feature:40': { planned: '3', actual: '1' }, 'task:1': { actual: '6' } }
  const after = draftsAfterSave(sent, sent, { saved: ['task:1'], moved: { 'feature:40': 'task:812' } })
  assert.deepEqual(after, { 'task:812': { planned: '3', actual: '1' } }, 'the typed hours are on the row of the new Task; the old key is gone')
  // Its Task exists, so the row to add loses its tick (after the refresh it is a month Task's row).
  assert.deepEqual(tickedAfterSave({ 'feature:40': true }, ['feature:40']), {})
  // The new Task has no hours, so its row counts as unsaved and the next Save writes them.
  const added = [...rows, { key: 'task:812', task: {} }]
  assert.deepEqual(changedRowKeys(added, after), ['task:812'])
  assert.deepEqual(changedRowKeys(added, draftsAfterSave(after, after, { saved: ['task:812'] })), [])
  // With the Epic setup's default hours on the new Task, a typed value equal to them is not a change; another is.
  assert.equal(isChanged({ planned: '8' }, { originalEstimate: 8 }), false)
  assert.equal(isChanged({ planned: '3', actual: '1' }, { originalEstimate: 8 }), true)
  // A leave row to add and a story row move the same way.
  assert.deepEqual(draftsAfterSave({ 'feature:60:PTO': { planned: '8' }, 'story:51': { actual: '2' } }, {}, { moved: { 'feature:60:PTO': 'task:900', 'story:51': 'task:901' } }), { 'task:900': { planned: '8' }, 'task:901': { actual: '2' } })
  // Hours already typed on the new Task's row are kept, the moved ones win field by field.
  assert.deepEqual(draftsAfterSave({ 'feature:40': { actual: '1' }, 'task:812': { planned: '9', actual: '5' } }, {}, { moved: { 'feature:40': 'task:812' } }), { 'task:812': { planned: '9', actual: '1' } })
  // Nothing typed in the row (its Task was added, nothing to carry), or moved onto itself: nothing changes.
  const none = { 'task:1': { actual: '6' } }
  assert.equal(draftsAfterSave(none, none, { moved: { 'feature:40': 'task:812' } }), none)
  assert.equal(draftsAfterSave(none, none, { moved: { 'task:1': 'task:1' } }), none)
  // A moved row is not also named saved or failed by the page, and what it was given is not changed.
  assert.deepEqual(sent, { 'feature:40': { planned: '3', actual: '1' }, 'task:1': { actual: '6' } })
  // The page: Task added and hours written → saved; Task added, hours not written → moved to "task:<id>" and unticked;
  // no Task → failed (stays ticked with its hours).
  assert.match(saveAll, /taskId = result\.task\.id/)
  // MON-26: a new Task is created with its hours (one write); a Task that existed meanwhile takes them through the writer.
  assert.match(saveAll, /const updated = result\.status === 'exists' \? await updateAzureTimeWritingEffort\(config, pat, result\.task\.id, effort\.plan, effort\.actual, false, undefined, undefined, unseenHours\) : result\.task\s+written = true/)
  assert.match(saveAll, /else \{ createdKeys\.push\(row\.key\); if \(written\) savedKeys\.push\(row\.key\); else moved\[row\.key\] = `task:\$\{taskId\}` \}/)
  // The key of a month Task's row is "task:<id>" — the key the hours are moved to.
  assert.match(page, /return \{ key: `task:\$\{task\.id\}`,/)
})

test('ACT-44: a save started while one runs is refused and not queued (TC-ACT-37)', async () => {
  resetJobs(); endRowSave()
  const key = 'activities:save'
  let finish, second = 0
  // The first save holds row A and waits for Azure DevOps.
  assert.equal(runInBackground(key, 'Save 1 activity for December 2026', async () => {
    beginRowSave(['task:1'], ['task:1'])
    try { await new Promise((resolve) => { finish = resolve }); return { text: '0 activities added, 1 updated for December 2026.' } } finally { endRowSave() }
  }), true)
  assert.equal(isRunning(key), true)
  // A second save — Save again, a Close, an added activity, a holiday's hours: all share the key — is refused …
  const again = () => runInBackground(key, 'Save 2 activities for December 2026', async () => { second += 1; beginRowSave(['task:2'], ['task:2']); try { return { text: 'second' } } finally { endRowSave() } })
  assert.equal(again(), false)
  assert.equal(again(), false, 'pressed twice more: still refused')
  assert.equal(second, 0, 'its work did not start')
  assert.equal(listJobs().length, 1, 'no second entry in the list of jobs')
  assert.deepEqual([...rowSaveSnapshot().keys], ['task:1'], 'the rows held are still those of the running save')
  // … and not queued: when the first ends, nothing starts by itself.
  finish()
  await settle(); await settle()
  assert.deepEqual([listJobs().length, listJobs()[0].state, listJobs()[0].detail], [1, 'done', '0 activities added, 1 updated for December 2026.'])
  assert.equal(second, 0, 'the refused save never runs')
  assert.equal(isRunning(key), false)
  assert.equal(rowSaveSnapshot().keys.size, 0)
  // Once it has ended, the next Save starts (also after a save that failed).
  assert.equal(again(), true)
  await settle()
  assert.equal(second, 1)
  assert.equal(runInBackground(key, 'Save', async () => { throw new Error('offline') }), true)
  await settle()
  assert.equal(runInBackground(key, 'Save', async () => ({ text: 'ok' })), true, 'a failed save does not block the next one')
  await settle()
  // The page: every job it starts has that one key, and each refused start says so instead of doing anything.
  const starts = [...page.matchAll(/runInBackground\(\s*([^,]+),/g)].map((match) => match[1])
  assert.equal(starts.length, 6, 'Save, a holiday\'s hours, a new Task, a new User Story, Close, Add a new activity')
  assert.deepEqual([...new Set(starts)], ["'activities:save'"])
  assert.equal(page.split("if (!started) setMessage({ tone: 'info', text: 'Your activities are already being saved (see the top bar).' })").length - 1, 6)
  // Save and the actions that start a save are disabled while the job with that key runs, with the line that says why.
  assert.match(page, /const saving = useSyncExternalStore\(subscribeJobs, \(\) => isRunning\('activities:save'\)\)/)
  assert.match(page, /const savingWhy = saving \? 'A save is running: what you change now is kept and saved with the next Save\.' : ''/)
  assert.match(page, /disabled=\{!pendingCount \|\| saving \|\| Boolean\(saveWhy\)\}[^>]*onClick=\{saveAll\}>\{saving \? 'Saving…' : pendingCount \?/)
  assert.match(page, /className="ghost act-add-open" disabled=\{saving \|\| Boolean\(createWhy\)\}/)
  assert.match(page, /checked=\{closeMode === 'features'\} disabled=\{saving\}/)
  assert.match(page, /checked=\{closeMode === 'tasks'\} disabled=\{saving\}/)
  assert.match(page, /disabled=\{!closingRows\.length \|\| saving \|\| Boolean\(closeWhy\)\}/)
  assert.match(page, /aria-label=\{`Edit the hours of \$\{entry\.name\}`\} disabled=\{Boolean\(why\) \|\| saving\}/)
  assert.match(page, /<WriteBlocked reason=\{savingWhy\} \/>/)
  // The buttons of the pop-ups that start a save: Save hours, Add Task, Add User Story, Save activity.
  for (const [handler, name] of [['saveHolidayHours', 'Save hours'], ['saveWorkTask', 'Add Task'], ['saveStory', 'Add User Story'], ['saveNew', 'Save activity']]) assert.match(page, new RegExp(`disabled=\\{[^}]*\\bsaving\\b[^}]*\\}[^>]*onClick=\\{${handler}\\}>${name}<`), `${name} is disabled while a save runs`)
})

test('ACT-48: the lock and the tint of a running save apply only in the month and for the person it was started for (TC-ACT-42)', () => {
  endRowSave()
  const december = '2026-12|Lea Lead|', january = '2027-01|Lea Lead|', other = '2026-12|Sam Tester|', viewed = '2026-12|Lea Lead|sam@example.com'
  // No save runs: nothing is held anywhere.
  const idle = rowSaveFor(rowSaveSnapshot(), december)
  assert.deepEqual([[...idle.keys], [...idle.marked]], [[], []])
  // A save of December for Lea: a month Task and a row to add whose key is the same in every month ("feature:<id>").
  beginRowSave(['task:1', 'feature:400'], ['task:1', 'feature:400'], december)
  const save = rowSaveSnapshot()
  assert.equal(save.scope, december)
  // In its own month and for its own person: the rows are held (read-only, Saving…) and marked (the tint).
  const here = rowSaveFor(save, december)
  assert.equal(here, save, 'the save itself')
  assert.deepEqual([here.keys.has('task:1'), here.keys.has('feature:400'), here.marked.has('feature:400')], [true, true, true])
  // Another month, another person, the same person viewed as someone else: nothing is held and nothing is marked —
  // also not the row with the same key.
  for (const [name, scope] of [['another month', january], ['another person', other], ['viewing as a person', viewed], ['no scope', '']]) {
    const there = rowSaveFor(save, scope)
    assert.deepEqual([there.keys.size, there.marked.size, there.keys.has('feature:400'), there.marked.has('feature:400'), there.keys.has('task:1')], [0, 0, false, false, false], name)
    assert.equal(rowSaveFor(save, scope), there, `${name}: the same object for the same input (useSyncExternalStore)`)
    assert.equal(there, idle, `${name}: as when no save runs`)
  }
  // Opened again in December while it runs: held again (the save is a background job, the store is outside the page).
  assert.equal(rowSaveFor(rowSaveSnapshot(), december), save)
  // A Close or an added activity started in January holds its row there, not in December.
  endRowSave()
  beginRowSave(['task:7'], [], january)
  assert.deepEqual([rowSaveFor(rowSaveSnapshot(), january).keys.has('task:7'), rowSaveFor(rowSaveSnapshot(), december).keys.size], [true, 0])
  endRowSave()
  assert.equal(rowSaveFor(rowSaveSnapshot(), january), idle)
  // A save started without a scope (the default) is held only by a page without one — never by a month's page.
  beginRowSave(['task:1'], ['task:1'])
  assert.deepEqual([rowSaveFor(rowSaveSnapshot(), december).keys.size, rowSaveFor(rowSaveSnapshot(), '').keys.size], [0, 1])
  endRowSave()
  // The page: every lock and mark it shows comes from the scoped rows; each of its jobs names its scope.
  assert.match(page, /const rowSave = rowSaveFor\(useSyncExternalStore\(subscribeRowSave, rowSaveSnapshot\), scope\)/)
  assert.equal(page.split('rowSaveSnapshot').length - 1, 2, 'imported and read in that one place')
  assert.equal(page.split(', scope)').length - 1, 4, 'rowSaveFor and the three jobs that hold rows')
  // The scope is the month, the chosen name and the person viewed as (the app's, the same string as the page's key).
  assert.match(app, /const timeWritingScope = `\$\{page === 'actuals' \? actualsMonth : month\}\|\$\{my\.chosenName\}\|\$\{viewAs\?\.kind === 'person' \? viewAs\.email \|\| viewAs\.name : ''\}`/)
  assert.match(app, /<MyActivitiesPage key=\{timeWritingScope\} scope=\{timeWritingScope\} /)
})

test('ACT-48: the end of a save of one month and person does not drop the hours typed for another (TC-ACT-42)', () => {
  // The risk: a row to add has the same key in every month ("feature:400"). A save of December sent 6 for it; in January
  // the same row is ticked with 6 typed. Applied to January's drafts the end of December's save would drop them:
  const sent = { 'feature:400': { actual: '6' } }, january = { 'feature:400': { actual: '6' } }, tickedJanuary = { 'feature:400': true }
  assert.deepEqual(draftsAfterSave(january, sent, { saved: ['feature:400'] }), {}, 'the functions themselves do not know the month')
  assert.deepEqual(tickedAfterSave(tickedJanuary, ['feature:400']), {})
  // So the end of a save must reach only the page it was started on. That is how the page is built: the job updates
  // the state of its own mount (the setters of the closure, functional updates) …
  assert.match(saveAll, /setHours\(\(current\) => draftsAfterSave\(current, edits, \{ saved: savedKeys, failed: failedKeys, moved \}\)\)/)
  assert.match(saveAll, /setTicked\(\(current\) => tickedAfterSave\(current, createdKeys\)\)/)
  // … the typed hours and ticks are state of that mount only …
  assert.match(page, /const \[hours, setHours\] = useState<Record<string, Hours>>\(\{\}\)/)
  assert.match(page, /const \[ticked, setTicked\] = useState<Record<string, boolean>>\(\{\}\)/)
  // … and another month or person is another mount (the key), whose state the ended save's setters do not reach.
  assert.match(app, /<MyActivitiesPage key=\{timeWritingScope\} scope=\{timeWritingScope\} /)
  assert.match(app, /const timeWritingScope = `\$\{page === 'actuals' \? actualsMonth : month\}\|\$\{my\.chosenName\}\|/)
  // Nothing typed is shared between mounts: the module holds the locked keys only, never drafts.
  const store = readFileSync(new URL('../src/timeWritingSave.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.deepEqual([...store.matchAll(/^let (\w+)/gm)].map((match) => match[1]), ['rowSave'], 'one module-level value: the rows held')
  assert.match(store, /export type RowSave = \{ readonly keys: ReadonlySet<string>; readonly marked: ReadonlySet<string>; readonly scope: string \}/)
  // The lock of the ended save does not stay behind in the other month either: ending it clears the store for all.
  beginRowSave(['feature:400'], ['feature:400'], '2026-12|Lea Lead|')
  assert.equal(rowSaveFor(rowSaveSnapshot(), '2027-01|Lea Lead|').keys.has('feature:400'), false)
  endRowSave()
  assert.equal(rowSaveSnapshot().keys.size, 0)
  // (The behaviour itself — 7 typed in the other month is still there when the held save ends — is the E2E TC-ACT-42.)
})

test('ACT-50: after Discard changes a row of the running save that fails keeps no typed hours and the result of the job names it with the reason (TC-ACT-44)', async () => {
  // Save was pressed with A and E changed and a row to add ticked with hours; then Discard changes emptied the page.
  const sent = { 'task:1': { actual: '6' }, 'task:2': { actual: '1' }, 'feature:400': { actual: '3' } }
  const afterDiscard = {}, ticksAfterDiscard = {}
  // The save ends: A written, E failed, the Task of the row to add could not be added. Nothing typed comes back —
  // draftsAfterSave only ever removes or moves what is in the drafts now, it never puts back what was sent.
  assert.equal(draftsAfterSave(afterDiscard, sent, { saved: ['task:1'], failed: ['task:2', 'feature:400'] }), afterDiscard, 'the failed rows keep no typed hours')
  assert.equal(tickedAfterSave(ticksAfterDiscard, []), ticksAfterDiscard, 'the row that could not be added is not ticked again')
  // The Task added but its hours not written: nothing to carry to the new Task's row either.
  assert.equal(draftsAfterSave(afterDiscard, sent, { moved: { 'feature:400': 'task:812' } }), afterDiscard)
  assert.equal(tickedAfterSave(ticksAfterDiscard, ['feature:400']), ticksAfterDiscard)
  // So nothing counts as unsaved afterwards: no mark, Save reads Nothing to save.
  assert.deepEqual(counted(draftsAfterSave(afterDiscard, sent, { failed: Object.keys(sent) }), ticksAfterDiscard), [])
  // (After Keep editing the same end keeps the failed rows — ACT-43, the case of TC-ACT-36.)
  assert.deepEqual(draftsAfterSave(sent, sent, { saved: ['task:1'], failed: ['task:2', 'feature:400'] }), { 'task:2': { actual: '1' }, 'feature:400': { actual: '3' } })
  // Discard changes is the page's discardTyped: it empties the drafts and the ticks the end of the save then reads.
  assert.match(page, /const discardTyped = useCallback\(\(\) => \{ setHours\(\{\}\); setTicked\(\{\}\); setNewHours\(\{\}\); setClosing\(\{\}\); setCloseMode\(false\) \}, \[\]\)/)
  // The result: the job returns the text that names each failed row with its reason, and says that it failed …
  assert.match(saveAll, /const text = `\$\{created\} activit\$\{created === 1 \? 'y' : 'ies'\} added, \$\{saved\} updated for \$\{label\}\.\$\{notes\.map\(\(note\) => ` \$\{note\}`\)\.join\(''\)\}\$\{failed\.length \? ` \$\{failed\.length\} failed — \$\{failed\.join\(' · '\)\}` : ''\}`/)
  assert.match(saveAll, /const problems = failed\.length \+ unconfirmed > 0[\s\S]*return \{ text, failed: problems \}/)
  assert.match(saveAll, /failed\.push\(`#\$\{task\.id\}: \$\{failure instanceof Error \? failure\.message : 'failed'\}`\)/)
  // … which does not depend on the page still being shown: the text is built from the job's own lists, not from state.
  const job = saveAll.slice(saveAll.indexOf("runInBackground('activities:save'"))
  assert.ok(job.indexOf('const failed: string[] = []') > 0, 'the list of failures is the job\'s own')
  // … and Background jobs keeps it as the job's detail, in state "to check" (error) — also when the page is gone.
  resetJobs(); endRowSave()
  let fail
  const failures = []
  assert.equal(runInBackground('activities:save', 'Save 2 activities for December 2026', async () => {
    beginRowSave(['task:1', 'task:2'], ['task:1', 'task:2'], '2026-12|Lea Lead|')
    try {
      try { await new Promise((_, reject) => { fail = reject }) } catch (failure) { failures.push(`#2: ${failure instanceof Error ? failure.message : 'failed'}`) }
      const text = `0 activities added, 1 updated for December 2026.${failures.length ? ` ${failures.length} failed — ${failures.join(' · ')}` : ''}`
      return { text, failed: failures.length > 0 }
    } finally { endRowSave() }
  }), true)
  // The person leaves (Discard changes): the page's guard and state are gone, the job goes on.
  assert.equal(isRunning('activities:save'), true)
  fail(new Error('TF401320: mocked refusal of this write.'))
  await settle(); await settle()
  const [ended] = listJobs()
  assert.deepEqual([ended.state, ended.label], ['error', 'Save 2 activities for December 2026'])
  assert.equal(ended.detail, '0 activities added, 1 updated for December 2026. 1 failed — #2: TF401320: mocked refusal of this write.', 'the row and the reason')
  assert.equal(rowSaveSnapshot().keys.size, 0, 'and no row stays locked')
  resetJobs()
})
