import test from 'node:test'
import assert from 'node:assert/strict'
import { findTourTarget, markTourSeen, readTourFlag, tourKey, tourSeen, tourStartsByItself, tourSteps } from '../src/guidedTour.ts'

// The guided tour (TOUR-01…TOUR-10): the rule for when it starts by itself, its one stored value and its steps.
// The pop-up, the keyboard and the pages are covered by e2e/guided-tour.e2e.mjs.

// A Storage stand-in that records every call.
const memory = (initial = {}) => {
  const values = new Map(Object.entries(initial)), calls = []
  return {
    calls, values,
    getItem: (key) => { calls.push(['get', key]); return values.has(key) ? values.get(key) : null },
    setItem: (key, value) => { calls.push(['set', key, value]); values.set(key, String(value)) },
  }
}

test('TOUR-01, TOUR-08: the tour starts by itself only when the flag is not “seen”, Get started was not dismissed and no required setup step is done (TC-TOUR-01, TC-TOUR-05)', () => {
  // The very first open: nothing stored, nothing done.
  assert.equal(tourStartsByItself({ flag: null, guide: null, requiredDone: 0 }), true)
  // A flag that is not exactly "seen" counts as not seen (TC-TOUR-05 step 2).
  for (const flag of ['', 'Seen', 'SEEN', ' seen', 'seen ', 'true', '1', 'yes', 'dismissed', '{"seen":true}']) {
    assert.equal(tourStartsByItself({ flag, guide: null, requiredDone: 0 }), true, `flag ${JSON.stringify(flag)}`)
  }
  // Seen: never by itself again (a reload, a second tab).
  assert.equal(tourStartsByItself({ flag: 'seen', guide: null, requiredDone: 0 }), false)
  // Get started dismissed ("Don't show again automatically"): not by itself.
  assert.equal(tourStartsByItself({ flag: null, guide: 'dismissed', requiredDone: 0 }), false)
  // Any other value of the guide key does not stop it.
  assert.equal(tourStartsByItself({ flag: null, guide: 'open', requiredDone: 0 }), true)
  // A required setup step done (e.g. Git storage connected): not by itself.
  for (const requiredDone of [1, 2, 4]) assert.equal(tourStartsByItself({ flag: null, guide: null, requiredDone }), false, `${requiredDone} done`)
  // Every reason together.
  assert.equal(tourStartsByItself({ flag: 'seen', guide: 'dismissed', requiredDone: 3 }), false)
})

test('TOUR-08: the flag `demand-planning-tour-v1` is read strictly — only “seen” counts as seen; markTourSeen stores only that key and a storage that refuses it throws no error (TC-TOUR-05)', () => {
  assert.equal(tourKey, 'demand-planning-tour-v1')
  assert.equal(tourSeen('seen'), true)
  for (const value of [null, undefined, '', 'Seen', 'SEEN', ' seen', 'seen\n', 'true', '1', 'false', 'dismissed']) assert.equal(tourSeen(value), false, JSON.stringify(value))

  // readTourFlag reads only the tour key and returns the raw value.
  const stored = memory({ [tourKey]: 'Seen', other: 'seen' })
  assert.equal(readTourFlag(stored), 'Seen')
  assert.deepEqual(stored.calls, [['get', tourKey]])
  assert.equal(readTourFlag(memory()), null)
  // A storage that cannot be read (blocked by the browser) reads as not set, without an error.
  assert.equal(readTourFlag({ getItem: () => { throw new Error('SecurityError') } }), null)

  // markTourSeen writes exactly one key with exactly "seen", and keeps every other value.
  const before = memory({ 'demand-planning-setup-guide-v1': 'dismissed', 'demand-planning-usage-v1': '{"enabled":true,"counts":{"home":2}}' })
  markTourSeen(before)
  assert.deepEqual(before.calls, [['set', tourKey, 'seen']])
  assert.deepEqual(Object.fromEntries(before.values), { 'demand-planning-setup-guide-v1': 'dismissed', 'demand-planning-usage-v1': '{"enabled":true,"counts":{"home":2}}', [tourKey]: 'seen' })
  assert.equal(tourSeen(readTourFlag(before)), true)
  // Twice is the same as once.
  markTourSeen(before)
  assert.equal(before.values.get(tourKey), 'seen')
  assert.equal(before.values.size, 3)

  // A storage that refuses the write (full, private mode): no error; the tour is seen for this visit only (LIM-408).
  let tried = 0
  assert.doesNotThrow(() => markTourSeen({ setItem: () => { tried++; throw new Error('QuotaExceededError') } }))
  assert.equal(tried, 1)
})

test('TOUR-04, TOUR-10: fifteen steps in the Quick start’s order, each pointing at the exact button or field it names, with a title, a text and an element; only the menu step opens ☰ (TC-TOUR-03, TC-TOUR-06)', () => {
  assert.equal(tourSteps.length, 15)
  assert.deepEqual(tourSteps.map((step) => step.title), ['Home', 'The menu', '↻ Refresh', 'Setup · n/4', 'Background jobs', 'Your initial: profile and My settings', 'A greyed-out button says why', 'The month', '＋ Add a new activity', 'Planned (h) and Actual (h)', 'Save', 'Filter by type', 'Edit', 'Close <type>', 'My dashboard'])
  const ids = tourSteps.map((step) => step.id)
  assert.equal(new Set(ids).size, ids.length, 'step ids are unique (the pop-up’s title and text ids are built from them)')
  for (const step of tourSteps) {
    assert.ok(step.id && /^[a-z0-9-]+$/.test(step.id), `${step.title}: an id`)
    assert.ok(step.title.trim(), 'a title')
    assert.ok(step.text.trim().length > 40, `${step.title}: a text`)
    assert.ok(step.target.trim(), `${step.title}: an element`)
    assert.ok(!/\bundefined\b|\bnull\b/.test(step.text), `${step.title}: no unset value in the text`)
    // TOUR-10: no step after the menu outlines a whole page or the whole top bar.
    if (!['home', 'menu'].includes(step.id)) assert.ok(!['main', '.topbar-actions', '.profile-menu'].includes(step.target), `${step.title}: an exact element, not ${step.target}`)
  }
  // Only the menu step opens ☰ at phone width.
  assert.deepEqual(tourSteps.filter((step) => step.menu).map((step) => step.id), ['menu'])
  assert.equal(tourSteps.find((step) => step.menu).target, '.sidebar nav')
  // The pages the steps open, in order: Home, Time Writing, My Tasks [Board], My dashboard.
  assert.deepEqual(tourSteps.map((step) => step.page ?? null), ['home', null, null, null, null, null, 'activities', 'activities', 'activities', 'activities', 'activities', 'mywork', 'mywork', 'mywork', 'mydash'])
  // The elements the steps highlight, and the name they must start with where several match.
  assert.deepEqual(tourSteps.map((step) => step.label ? `${step.target} | ${step.label}` : step.target), ['.home', '.sidebar nav', '.topbar .icon-refresh', '.topbar .setup-button', '.jobs-indicator', '.topbar .profile-button', '.write-blocked', '.topbar .month-picker', 'main .act-add-open', 'main .act-card table', 'main .act-save-top', 'main .chip | All', 'main .text-button | Edit', 'main button | Close ', 'main button.primary | ＋ Add block'])
  // The texts name what the person looks for and clicks.
  const text = Object.fromEntries(tourSteps.map((step) => [step.id, step.text]))
  assert.match(text.refresh, /Click ↻ Refresh/)
  assert.match(text.setup, /Connect Git storage, Save PAT, Your work email, then Fetch now/)
  assert.match(text.jobs, /⟳ n running/)
  assert.match(text.profile, /Take the tour/)
  assert.match(text.month, /month in the top bar/)
  assert.match(text.add, /click ＋ Add a new activity/)
  assert.match(text.save, /Click Save n activities/)
  assert.match(text.edit, /Click Edit/)
  assert.match(text.close, /Close Feature, Close User Story or Close Task/)
  assert.match(text.mydash, /＋ Add block…/)
  assert.match(text.mydash, /Take the tour/)
})

test('TOUR-10: findTourTarget returns the first shown element matching the target whose name or text starts with the label; hidden or unmatched elements give null (TC-TOUR-06)', () => {
  const element = (name, { shown = true, aria } = {}) => ({ name, getClientRects: () => (shown ? [{}] : []), getAttribute: (key) => (key === 'aria-label' ? aria ?? null : null), textContent: ` ${name} ` })
  const root = (map) => ({ querySelectorAll: (selector) => map[selector] ?? [] })
  const buttons = [element('Close Feature', { shown: false }), element('Columns (5 of 6)'), element('Close User Story'), element('Close Task')]
  // The first shown match of the label; a hidden one is skipped.
  assert.equal(findTourTarget({ target: 'main button', label: 'Close ' }, root({ 'main button': buttons })).name, 'Close User Story')
  // Without a label: the first shown match.
  assert.equal(findTourTarget({ target: 'main button' }, root({ 'main button': buttons })).name, 'Columns (5 of 6)')
  // The accessible name wins over the text (an icon button).
  assert.equal(findTourTarget({ target: '.x', label: 'Refresh' }, root({ '.x': [element('↻', { aria: 'Refresh from Azure' })] })).name, '↻')
  // Nothing shown or nothing matching: null, so the step is centred (TOUR-07).
  assert.equal(findTourTarget({ target: 'main button', label: 'Edit' }, root({ 'main button': buttons })), null)
  assert.equal(findTourTarget({ target: '.none' }, root({})), null)
  assert.equal(findTourTarget({ target: '.x' }, root({ '.x': [element('a', { shown: false })] })), null)
})
