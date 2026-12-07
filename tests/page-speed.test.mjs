import test from 'node:test'
import assert from 'node:assert/strict'
import { drawsOf, keptPageMeasurements, longestFreezeOf, maxPageKeys, medianMs, pageDrawTracker, pageSpeedKey, parsePageSpeed, readPageSpeed, recordGitRead, recordPageDraw, saveGitRead, savePageDraw, subscribePageSpeed, validPageKey } from '../src/pageSpeed.ts'
import { pageIdFor } from '../src/onDemand.ts'

// SPD-33…SPD-36 (TC-SPD-14, TC-SPD-15): the record of page draws and Git storage reads on this computer. The storage,
// the clock and the browser's frame are fakes handed in; nothing waits on real time.
const empty = () => ({ pages: {}, git: [] })
const at = (n) => new Date(Date.parse('2026-12-06T08:00:00.000Z') + n * 1000).toISOString()
const draw = (durationMs, n = 0, longestFreezeMs = 0) => ({ at: at(n), durationMs, longestFreezeMs })
const read = (durationMs, n = 0, requests = 6, longestFreezeMs = 0) => ({ at: at(n), durationMs, requests, longestFreezeMs })
const memory = (initial) => { const data = new Map(initial == null ? [] : [[pageSpeedKey, initial]]); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)) }, text: () => data.get(pageSpeedKey) ?? null } }

test('SPD-35: the last 5 measurements of each page and of Git storage are kept, the oldest dropped (TC-SPD-14)', () => {
  assert.equal(keptPageMeasurements, 5)
  let store = empty()
  for (let n = 1; n <= 7; n += 1) { store = recordPageDraw(store, 'home', draw(n * 10, n)); store = recordGitRead(store, read(n * 100, n)) }
  store = recordPageDraw(store, 'view:c1', draw(5))
  assert.deepEqual(drawsOf(store, 'home').map((entry) => entry.durationMs), [30, 40, 50, 60, 70])
  assert.deepEqual(store.git.map((entry) => entry.durationMs), [300, 400, 500, 600, 700])
  assert.equal(drawsOf(store, 'view:c1').length, 1)
  assert.deepEqual(drawsOf(store, 'toString'), [], 'a name every object has is no page')
  // On this computer's storage: one key, the subscribers are told, the same object while the text is unchanged.
  const storage = memory(); let told = 0; const stop = subscribePageSpeed(() => { told += 1 })
  for (let n = 1; n <= 6; n += 1) { assert.equal(savePageDraw('home', draw(n, n), storage), true); assert.equal(saveGitRead(read(n, n), storage), true) }
  stop()
  assert.equal(told, 12)
  assert.deepEqual(readPageSpeed(storage).pages.home.map((entry) => entry.durationMs), [2, 3, 4, 5, 6])
  assert.deepEqual(readPageSpeed(storage).git.map((entry) => entry.durationMs), [2, 3, 4, 5, 6])
  assert.equal(readPageSpeed(storage), readPageSpeed(storage))
  assert.equal(savePageDraw('home', draw(1), null), false, 'no storage: not stored')
})

test('SPD-35: at most 200 page keys are kept, the page opened longest ago dropped (TC-SPD-14)', () => {
  assert.equal(maxPageKeys, 200)
  let store = empty()
  for (let n = 0; n < 200; n += 1) store = recordPageDraw(store, `view:p${n}`, draw(10, n))
  assert.equal(Object.keys(store.pages).length, 200)
  // The first page is opened again, so the second is now the one opened longest ago.
  store = recordPageDraw(store, 'view:p0', draw(10, 500))
  store = recordPageDraw(store, 'view:new', draw(10, 501))
  assert.equal(Object.keys(store.pages).length, 200)
  assert.equal(Object.hasOwn(store.pages, 'view:p1'), false)
  for (const key of ['view:p0', 'view:p2', 'view:p199', 'view:new']) assert.equal(Object.hasOwn(store.pages, key), true, key)
  // A stored record with more keys is cut when read.
  const many = Object.fromEntries(Array.from({ length: 205 }, (_, n) => [`view:p${n}`, [draw(1, n)]]))
  const parsed = parsePageSpeed(JSON.stringify({ pages: many, git: [] }))
  assert.equal(Object.keys(parsed.pages).length, 200)
  assert.equal(Object.hasOwn(parsed.pages, 'view:p4'), false); assert.equal(Object.hasOwn(parsed.pages, 'view:p5'), true)
})

test('SPD-35: malformed or unknown stored data is dropped when read (TC-SPD-14)', () => {
  for (const text of [null, '', '{', '[]', '"x"', '5', 'null']) assert.deepEqual(parsePageSpeed(text), empty())
  const good = draw(120, 0, null), goodRead = read(900, 0, 4, null)
  const parsed = parsePageSpeed(JSON.stringify({
    pages: {
      home: [good, { ...good, durationMs: -1 }, { ...good, durationMs: 1.5 }, { ...good, at: 'yesterday' }, { ...good, longestFreezeMs: 'x' }, { at: good.at, durationMs: 3 }, null, 7, [good]],
      'settings:speed': [good],
      'My page': [good], 'https://server.example/x': [good], 'home:': [good], 'HOME': [good], '': [good],
      team: 'text', dashboard: [], capacity: [{ ...good, durationMs: '3' }],
      __proto__: [good],
    },
    git: [goodRead, { ...goodRead, requests: -1 }, { ...goodRead, requests: '2' }, { ...goodRead, at: 5 }, good, null],
    other: { home: [good] },
  }))
  assert.deepEqual(parsed, { pages: { home: [good], 'settings:speed': [good] }, git: [goodRead] })
  assert.deepEqual(parsePageSpeed(JSON.stringify({ pages: [good], git: 'none' })), empty())
  assert.equal(parsePageSpeed(JSON.stringify({ pages: { home: [1, 2, 3, 4, 5, 6, 7].map((n) => draw(n, n)) }, git: [1, 2, 3, 4, 5, 6, 7].map((n) => read(n, n)) })).pages.home.length, 5)
  // A malformed measurement or key changes nothing when recorded.
  const store = recordPageDraw(empty(), 'home', good)
  assert.equal(recordPageDraw(store, 'home', { ...good, durationMs: NaN }), store)
  assert.equal(recordPageDraw(store, 'My page', good), store)
  assert.equal(recordGitRead(store, { ...goodRead, requests: undefined }), store)
  assert.deepEqual(readPageSpeed(memory('{broken')), empty())
  assert.deepEqual(readPageSpeed({ getItem: () => { throw new Error('blocked') } }), empty())
})

test('SPD-35: the stored record holds page keys, times and numbers only — no page title as shown, content, person, email, server address or token (TC-SPD-14)', () => {
  const storage = memory()
  // What a caller might hand in by mistake is not stored: only the known parts of a measurement are taken over.
  const extra = { title: 'Team B backlog', person: 'Alex Example', email: 'alex@example.com', server: 'https://dev.azure.com/org', pat: 'secret-token', content: ['Item 1'] }
  assert.equal(savePageDraw('view:c1', { ...draw(250, 0, 60), ...extra }, storage), true)
  assert.equal(saveGitRead({ ...read(1200, 1, 9, null), ...extra }, storage), true)
  assert.equal(savePageDraw('Team B backlog', draw(1), storage), true, 'a title is no key: nothing changes')
  const text = storage.text(), stored = JSON.parse(text)
  assert.deepEqual(stored, { pages: { 'view:c1': [{ at: at(0), durationMs: 250, longestFreezeMs: 60 }] }, git: [{ at: at(1), durationMs: 1200, requests: 9, longestFreezeMs: null }] })
  for (const word of ['Team B', 'Alex', 'example.com', 'dev.azure.com', 'secret', 'Item 1', 'title', 'pat']) assert.equal(text.includes(word), false, word)
  // Every value of the record is a page key, an ISO time, a number or null.
  const values = []
  JSON.stringify(stored, (key, value) => { if (value === null || typeof value !== 'object') values.push(value); return value })
  for (const value of values) assert.ok(value === null || typeof value === 'number' || /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(value), String(value))
  for (const key of Object.keys(stored.pages)) assert.equal(validPageKey(key), true)
})

test('SPD-35: the key of an On-Demand page is ondemand:<page id> and repeats the page\'s name in lower case with hyphens (TC-SPD-14)', () => {
  const id = pageIdFor('Quality Review Q4', [])
  assert.equal(id, 'quality-review-q4')
  const key = `ondemand:${id}`
  assert.equal(validPageKey(key), true)
  const store = recordPageDraw(empty(), key, draw(40))
  assert.deepEqual(Object.keys(store.pages), ['ondemand:quality-review-q4'])
  // The name as typed (capitals, spaces) is never a key; fixed pages and Settings tabs have fixed keys.
  for (const bad of ['ondemand:Quality Review Q4', 'Quality Review Q4', 'ondemand:', 'ondemand:a:b', '__proto__', 'constructor:', 'x'.repeat(21)]) assert.equal(validPageKey(bad), false, bad)
  for (const good of ['home', 'settings:speed', 'view:c1', 'windchill:exp_1']) assert.equal(validPageKey(good), true, good)
})

test('SPD-36: the median of the kept measurements is the middle value, the mean of the two middle ones for an even number (TC-SPD-15)', () => {
  assert.equal(medianMs([]), 0)
  assert.equal(medianMs([70]), 70)
  assert.equal(medianMs([100, 20]), 60)
  assert.equal(medianMs([300, 10, 200]), 200)
  assert.equal(medianMs([400, 100, 300, 200]), 250)
  assert.equal(medianMs([5, 1, 4, 2, 3]), 3)
  const values = [9, 1, 5]; medianMs(values); assert.deepEqual(values, [9, 1, 5], 'the list given is not reordered')
  // The longest freeze of the kept measurements; not measured when none of them was.
  assert.equal(longestFreezeOf([draw(1, 0, 0), draw(1, 1, 80), draw(1, 2, null)]), 80)
  assert.equal(longestFreezeOf([draw(1, 0, null)]), null)
  assert.equal(longestFreezeOf([]), null)
})

// SPD-34 (TC-SPD-13): one draw, from the render in which the page key changes to the first paint after its content.
function browser({ hidden = false } = {}) {
  const state = { time: 1000, frames: [], turns: [], hidden, listeners: [] }
  const api = {
    now: () => Date.parse('2026-12-06T08:00:00.000Z') + state.time, performance: { now: () => state.time },
    requestAnimationFrame: (run) => { state.frames.push(run); return state.frames.length },
    cancelAnimationFrame: (handle) => { state.frames[handle - 1] = null },
    setTimeout: (run) => { state.turns.push(run); return state.turns.length },
    clearTimeout: (handle) => { state.turns[handle - 1] = null },
    document: { get hidden() { return state.hidden }, addEventListener: (type, listener) => { state.listeners.push(listener) } },
  }
  const paint = async () => { for (const run of state.frames.splice(0)) run?.(); for (const run of state.turns.splice(0)) run?.(); await new Promise((resolve) => { setImmediate(resolve) }) }
  return { api, state, paint }
}

test('SPD-34: a page draw is measured from the change of the page key to the first paint after its content; a page left early, the guided tour and a hidden window record nothing (TC-SPD-13)', async () => {
  const { api, state, paint } = browser(), saved = []
  const tracker = pageDrawTracker(api, (key, entry) => { saved.push([key, entry]) })
  tracker.begin('home'); assert.equal(tracker.pending(), true)
  state.time += 40; tracker.begin('home'); tracker.painted('team'); tracker.painted('home'); tracker.painted('home')
  assert.equal(state.frames.length, 1, 'one frame is waited for, whatever is called again')
  state.time += 25; await paint()
  assert.deepEqual(saved, [['home', { at: '2026-12-06T08:00:01.000Z', durationMs: 65, longestFreezeMs: null }]])
  assert.equal(tracker.pending(), false)
  tracker.painted('home'); await paint(); assert.equal(saved.length, 1, 'a page already measured is not measured again')
  // Left before it was painted: given up.
  tracker.begin('team'); tracker.painted('team'); tracker.begin('capacity'); await paint()
  assert.equal(saved.length, 1)
  tracker.painted('capacity'); await paint()
  assert.deepEqual(saved.map(([key]) => key), ['home', 'capacity'])
  // The guided tour, a key that is no page key, and a window hidden at the start or while drawing.
  tracker.begin('team', true); assert.equal(tracker.pending(), false); tracker.painted('team'); await paint()
  // The tour ends and the app shows again the page it started from (TOUR-09): not a page opened, so not measured;
  // the next page opened is.
  tracker.begin('home', true); tracker.begin('capacity', false); assert.equal(tracker.pending(), false); tracker.painted('capacity'); await paint()
  assert.deepEqual(saved.map(([key]) => key), ['home', 'capacity'])
  tracker.begin('capacity', false); tracker.begin('settings', false); tracker.painted('settings'); await paint()
  assert.deepEqual(saved.map(([key]) => key), ['home', 'capacity', 'settings']); saved.pop()
  tracker.begin('Not a key'); tracker.painted('Not a key'); await paint()
  state.hidden = true; tracker.begin('home'); tracker.painted('home'); await paint(); state.hidden = false
  tracker.begin('team'); state.hidden = true; for (const listener of state.listeners) listener(); state.hidden = false; tracker.painted('team'); await paint()
  assert.deepEqual(saved.map(([key]) => key), ['home', 'capacity'])
})
