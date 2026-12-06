import test from 'node:test'
import assert from 'node:assert/strict'
import { classify, connectionSpeedKey, defaultSpeedThresholds, fetchAfterSave, forgetSpeedOf, heavySignals, keepConnections, medianDurationMs, normaliseSpeedThresholds, parseSpeedStore, readSpeedStore, reasonOf, recordMeasurement, recordOf, removeConnections, saveMeasurement, saveOverride, setOverride, storedSpeedThresholds, subscribeSpeed } from '../src/connectionSpeed.ts'
import { normalizeCapacitySettings } from '../src/capacity.ts'

const t = defaultSpeedThresholds
const m = (durationMs, items = 10, longestFreezeMs = 0, extra = {}) => ({ at: '2026-12-06T08:00:00.000Z', durationMs, items, requests: 4, longestFreezeMs, ...extra })
const memory = (initial) => { const data = new Map(initial == null ? [] : [[connectionSpeedKey, initial]]); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)) }, text: () => data.get(connectionSpeedKey) ?? null } }
const feed = (list, start = null) => list.reduce((store, entry) => recordMeasurement(store, 'c1', entry, t), start ?? {})

test('SPD-03: the last 5 measurements of each connection are kept, the oldest dropped (TC-SPD-02)', () => {
  const store = feed([1, 2, 3, 4, 5, 6, 7].map((n) => m(n * 100)))
  assert.deepEqual(store.c1.measurements.map((entry) => entry.durationMs), [300, 400, 500, 600, 700])
  const two = recordMeasurement(store, 'c2', m(50), t)
  assert.equal(two.c2.measurements.length, 1); assert.equal(two.c1.measurements.length, 5)
  // On this computer's storage: written under the one key, and the subscribers are told.
  const storage = memory(); let told = 0; const stop = subscribeSpeed(() => { told += 1 })
  for (let n = 1; n <= 6; n += 1) assert.equal(saveMeasurement('c1', m(n), t, storage), true)
  stop()
  assert.equal(told, 6)
  assert.deepEqual(readSpeedStore(storage).c1.measurements.map((entry) => entry.durationMs), [2, 3, 4, 5, 6])
  assert.equal(readSpeedStore(storage), readSpeedStore(storage))
  assert.equal(saveMeasurement('c1', m(1), t, null), false)
})

test('SPD-03: malformed or unknown stored data is dropped when read (TC-SPD-02)', () => {
  for (const text of [null, '', '{', '[]', '"x"', '5', 'null']) assert.deepEqual(parseSpeedStore(text), {})
  const good = m(120, 30, null)
  const parsed = parseSpeedStore(JSON.stringify({
    c1: { measurements: [good, { ...good, durationMs: -1 }, { ...good, items: '3' }, { ...good, requests: 1.5 }, { ...good, at: 'yesterday' }, { ...good, longestFreezeMs: 'x' }, null, 7], class: 'heavy', override: 'always' },
    c2: { measurements: 'none', class: 'heavy', override: 'sometimes' },
    c3: { measurements: [good], class: 'slow', override: 'never' },
    'bad id!': { measurements: [good], class: 'normal', override: 'auto' },
    c4: 'text', c5: [good],
    __proto__: { measurements: [good] },
  }))
  assert.deepEqual(Object.keys(parsed).sort(), ['c1', 'c3'])
  assert.deepEqual(parsed.c1, { measurements: [good], class: 'heavy', override: 'always' })
  assert.deepEqual(parsed.c3, { measurements: [good], class: 'normal', override: 'never' })
  assert.equal(parseSpeedStore(JSON.stringify({ c1: { measurements: [1, 2, 3, 4, 5, 6, 7].map((n) => m(n)) } })).c1.measurements.length, 5)
  // An override without a measurement is kept, with no class.
  assert.deepEqual(parseSpeedStore(JSON.stringify({ c1: { override: 'never', class: 'heavy' } })).c1, { measurements: [], class: null, override: 'never' })
  assert.deepEqual(readSpeedStore(memory('{broken')), {})
  assert.deepEqual(readSpeedStore({ getItem: () => { throw new Error('blocked') } }), {})
})

test('SPD-03: the stored record holds numbers only — no item content, title, query text, server address, email or token (TC-SPD-02)', () => {
  const storage = memory()
  saveMeasurement('c1', m(1200, 40, 80, { title: 'Secret Feature', query: 'SELECT [System.Id]', baseUrl: 'https://tfs.example.com', email: 'a@b.example', pat: 'pat-123', token: 'pat-123' }), t, storage)
  saveOverride('c1', 'always', storage)
  const stored = JSON.parse(storage.text())
  assert.deepEqual(stored, { c1: { measurements: [{ at: '2026-12-06T08:00:00.000Z', durationMs: 1200, items: 40, requests: 4, longestFreezeMs: 80 }], class: 'normal', override: 'always' } })
  assert.doesNotMatch(storage.text(), /Secret|SELECT|tfs\.example|@|pat-123/)
  // Extra parts in stored data never pass through a read either.
  const read = parseSpeedStore(JSON.stringify({ c1: { ...stored.c1, name: 'Time Writing', measurements: [{ ...stored.c1.measurements[0], title: 'x' }] } }))
  assert.deepEqual(Object.keys(read.c1).sort(), ['class', 'measurements', 'override'])
  assert.deepEqual(Object.keys(read.c1.measurements[0]).sort(), ['at', 'durationMs', 'items', 'longestFreezeMs', 'requests'])
  // A measurement that is not numbers, or an ID that is not a connection ID, is not recorded at all.
  assert.deepEqual(recordMeasurement({}, 'c1', m('fast'), t), {})
  assert.deepEqual(recordMeasurement({}, 'https://server/x', m(1), t), {})
})

test('SPD-03: removing a connection from this computer deletes its measurements (TC-SPD-02)', () => {
  const store = recordMeasurement(recordMeasurement(feed([m(1)]), 'c2', m(2), t), 'c3', m(3), t)
  assert.deepEqual(Object.keys(removeConnections(store, ['c2'])), ['c1', 'c3'])
  assert.deepEqual(Object.keys(keepConnections(store, ['c3', 'c9'])), ['c3'])
  assert.equal(keepConnections(store, ['c1', 'c2', 'c3']), store)
  const storage = memory(JSON.stringify(store))
  assert.equal(forgetSpeedOf(['c1', 'c3'], storage), true)
  assert.deepEqual(Object.keys(JSON.parse(storage.text())), ['c2'])
})

test('SPD-04: a value exactly at its threshold is not over it — duration, items and longest freeze each at and just over the threshold (TC-SPD-03)', () => {
  assert.equal(classify([m(5000, 2000, 500)], t), 'normal')
  assert.equal(classify([m(5001)], t), 'heavy')
  assert.equal(classify([m(100, 2001)], t), 'heavy')
  assert.equal(classify([m(100, 10, 501)], t), 'heavy')
  // A freeze not measured never makes a connection Heavy (SPD-02).
  assert.equal(classify([m(100, 10, null)], t), 'normal')
  assert.deepEqual(heavySignals([m(6200, 2340, 800)], t), [{ kind: 'duration', value: 6.2, threshold: 5, count: 1 }, { kind: 'items', value: 2340, threshold: 2000 }, { kind: 'freeze', value: 0.8, threshold: 0.5 }])
  // Changed thresholds are the ones used.
  assert.equal(classify([m(1500)], { ...t, durationSeconds: 1 }), 'heavy')
  assert.equal(classify([m(1000, 100, 100)], { durationSeconds: 1, items: 100, freezeSeconds: 0.1 }), 'normal')
})

test('SPD-04: the median duration of the last three measurements decides, not the latest one (TC-SPD-03)', () => {
  assert.equal(classify([m(1000), m(1000), m(60000)], t), 'normal')
  assert.equal(classify([m(6000), m(1000), m(7000)], t), 'heavy')
  // Only the last three count; the items and the freeze are those of the latest measurement only.
  assert.equal(classify([m(9000), m(9000), m(1000), m(1000), m(1000)], t), 'normal')
  assert.equal(classify([m(100, 5000, 900), m(100)], t), 'normal')
  assert.equal(medianDurationMs([m(9000), m(3000), m(1000), m(2000)]), 2000)
  assert.deepEqual(reasonOf({ measurements: [m(6000), m(1000), m(7000)], class: 'heavy' }, t), { signals: [{ kind: 'duration', value: 6, threshold: 5, count: 3 }], kept: false })
})

test('SPD-04: fewer than three measurements use what exists — one value, the mean of two; none gives no class (TC-SPD-03)', () => {
  assert.equal(classify([], t), null)
  assert.equal(classify([], t, 'heavy'), null)
  assert.equal(classify([m(5001)], t), 'heavy')
  assert.equal(classify([m(4000), m(6000)], t), 'normal')
  assert.equal(classify([m(4000), m(6002)], t), 'heavy')
  assert.equal(medianDurationMs([m(4000), m(6002)]), 5001)
  assert.deepEqual(reasonOf(undefined, t), { signals: [], kept: false })
})

test('SPD-04: a Heavy connection goes back to Normal only after three measurements in a row at or under every threshold; a freeze not measured counts as under (TC-SPD-03)', () => {
  let store = feed([m(100, 3000)])
  assert.equal(store.c1.class, 'heavy')
  store = feed([m(100)], store); assert.equal(store.c1.class, 'heavy')
  assert.deepEqual(reasonOf(store.c1, t), { signals: [], kept: true })
  store = feed([m(100)], store); assert.equal(store.c1.class, 'heavy')
  store = feed([m(5000, 2000, null)], store); assert.equal(store.c1.class, 'normal')
  // One measurement over a threshold among the last three keeps it Heavy, though the median is under.
  store = feed([m(9000), m(9000), m(100), m(100)])
  assert.equal(store.c1.class, 'heavy')
  assert.equal(feed([m(100)], store).c1.class, 'normal')
  // A Normal connection is not made Heavy by one slow fetch among fast ones.
  assert.equal(feed([m(100), m(100), m(9000), m(100)]).c1.class, 'normal')
  // The class is set when a measurement is recorded: a changed threshold applies from the next one, not on read.
  const strict = { ...t, durationSeconds: 1 }
  const before = feed([m(2000), m(2000), m(2000)])
  assert.equal(parseSpeedStore(JSON.stringify(before)).c1.class, 'normal')
  assert.equal(recordMeasurement(before, 'c1', m(2000), strict).c1.class, 'heavy')
})

test('SPD-05: the thresholds normaliser keeps a number in its range and drops the rest — 1–120 s, 100–100,000 whole items, 0.1–10 s; defaults 5 s, 2,000 items, 0.5 s (TC-SPD-04)', () => {
  assert.deepEqual(defaultSpeedThresholds, { durationSeconds: 5, items: 2000, freezeSeconds: 0.5 })
  for (const value of [undefined, null, 'x', 5, [], {}]) assert.deepEqual(normaliseSpeedThresholds(value), defaultSpeedThresholds)
  assert.deepEqual(normaliseSpeedThresholds({ durationSeconds: 1, items: 100, freezeSeconds: 0.1 }), { durationSeconds: 1, items: 100, freezeSeconds: 0.1 })
  assert.deepEqual(normaliseSpeedThresholds({ durationSeconds: 120, items: 100000, freezeSeconds: 10 }), { durationSeconds: 120, items: 100000, freezeSeconds: 10 })
  // Outside its range, not a number, or items not whole: dropped (the built-in value), never clamped.
  assert.deepEqual(normaliseSpeedThresholds({ durationSeconds: 0.9, items: 99, freezeSeconds: 0.09 }), defaultSpeedThresholds)
  assert.deepEqual(normaliseSpeedThresholds({ durationSeconds: 121, items: 100001, freezeSeconds: 10.1 }), defaultSpeedThresholds)
  assert.deepEqual(normaliseSpeedThresholds({ durationSeconds: '8', items: 2500.5, freezeSeconds: NaN }), defaultSpeedThresholds)
  assert.deepEqual(normaliseSpeedThresholds({ durationSeconds: 8, items: 'many', extra: 1 }), { durationSeconds: 8, items: 2000, freezeSeconds: 0.5 })
  // With the capacity settings: nothing is stored while every value is the built-in one; older data has no field.
  assert.equal(storedSpeedThresholds({ durationSeconds: 5 }), undefined)
  assert.equal('connectionSpeed' in normalizeCapacitySettings({}), false)
  assert.equal('connectionSpeed' in normalizeCapacitySettings({ connectionSpeed: { durationSeconds: 500 } }), false)
  assert.deepEqual(normalizeCapacitySettings({ connectionSpeed: { durationSeconds: 8, items: 50 } }).connectionSpeed, { durationSeconds: 8, items: 2000, freezeSeconds: 0.5 })
})

test('SPD-06, SPD-07: the override is kept with the measurements and does not change the class (TC-SPD-05)', () => {
  const heavy = feed([m(9000)]), normal = feed([m(100)])
  for (const override of ['always', 'never', 'auto']) {
    assert.equal(setOverride(heavy, 'c1', override).c1.class, 'heavy')
    assert.equal(setOverride(normal, 'c1', override).c1.class, 'normal')
    assert.deepEqual(setOverride(heavy, 'c1', override).c1.measurements, heavy.c1.measurements)
  }
  assert.equal(heavy.c1.override, 'auto')
  // The next measurement keeps the override, and the class follows the measurements only.
  const next = recordMeasurement(setOverride(normal, 'c1', 'never'), 'c1', m(100), t)
  assert.equal(next.c1.override, 'never'); assert.equal(next.c1.class, 'normal')
  assert.equal(recordMeasurement(setOverride(normal, 'c1', 'never'), 'c1', m(100, 9000), t).c1.class, 'heavy')
  assert.equal(setOverride(normal, 'c1', 'sometimes'), normal)
  assert.equal(setOverride({}, 'c9', 'always').c9.class, null)
  // SM-479: an ID that is a property every object inherits ("constructor", "toString") finds no record.
  for (const id of ['constructor', 'toString', 'hasOwnProperty']) {
    assert.equal(recordOf({}, id), undefined, id); assert.equal(recordOf(normal, id), undefined, id)
    const empty = {}
    assert.equal(setOverride(empty, id, 'auto'), empty, `${id}: no record, so Automatic changes nothing`)
    assert.deepEqual(setOverride({}, id, 'never')[id], { measurements: [], class: null, override: 'never' })
    assert.deepEqual(recordMeasurement({}, id, m(100), t)[id], { measurements: [m(100)], class: 'normal', override: 'auto' })
    assert.deepEqual(reasonOf(recordOf(heavy, id), t), { signals: [], kept: false })
  }
  assert.equal(recordOf(normal, 'c1'), normal.c1)
  // SPD-09, SPD-10: the decision after a save — merge only, or fetch again.
  assert.equal(fetchAfterSave({}), false); assert.equal(fetchAfterSave({ failed: 0, others: 0, created: 0 }), false)
  assert.equal(fetchAfterSave({ failed: 1 }), true); assert.equal(fetchAfterSave({ others: 1 }), true); assert.equal(fetchAfterSave({ created: 1 }), true)
})
