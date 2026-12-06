import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { connectionSpeedKey, defaultSpeedThresholds, readSpeedStore, saveMeasurement, startMeasurement, watchFreezes } from '../src/connectionSpeed.ts'
import { countedTransport, requestAzure } from '../src/azureClient.ts'
import { runWorkItemQuery } from '../src/releaseSource.ts'

// SPD-01, SPD-02 (TC-SPD-01): one fetch measured from its start until its result is saved. The fetch is a real query
// fetch (runWorkItemQuery) through the real web transport (requestAzure) on a fake fetch(); the clock, the Long Tasks
// API and the storage are fakes handed in, so nothing waits on real time.
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const config = { organization: 'org', project: 'Quality', team: 'T' }
const wiql = "SELECT [System.Id] FROM WorkItems WHERE [System.State] <> 'Closed'"
const raw = (id) => ({ id, fields: { 'System.TeamProject': 'Quality', 'System.WorkItemType': 'Task', 'System.Title': `Item ${id}`, 'System.State': 'Active', 'System.AreaPath': 'Quality\\A', 'System.IterationPath': 'Quality' } })
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)) }, text: () => data.get(connectionSpeedKey) ?? null } }
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const turn = () => new Promise((resolve) => { setImmediate(resolve) })

// A clock the test moves: every HTTP request takes requestMs, saving the result saveMs.
const fakeClock = (start) => { let time = Date.parse(start); return { now: () => time, pass: (ms) => { time += ms } } }
// Azure DevOps behind fetch(): the query returns the IDs above the one asked for (one page), the batch read their items.
// reply(url, n) may answer a request itself (an error, an api-version refusal).
function fakeServer(ids, clock, requestMs = 0, reply = () => null) {
  const sent = []
  const fetch = async (url, options) => {
    sent.push({ url: String(url), method: options.method, body: options.body })
    clock?.pass(requestMs)
    const own = reply(String(url), sent.length)
    if (own) return own
    if (String(url).includes('/wiql')) { const after = Number(/\[System\.Id\] > (\d+)/.exec(JSON.parse(options.body).query)[1]); return json({ workItems: ids.filter((id) => id > after).map((id) => ({ id })) }) }
    return json({ value: JSON.parse(options.body).ids.map(raw) })
  }
  return { fetch, sent }
}
// The Long Tasks API of a browser: report() delivers long tasks to the observers; onTurn() runs when the page gives the
// event loop one turn (what the fake setTimeout stands for) — the browser reports the task that just ended then.
function longTasks({ supported = ['longtask'], observeFails = false, noTakeRecords = false } = {}) {
  const state = { time: 0, observers: [], onTurn: null, pending: [] }
  class PerformanceObserver {
    static supportedEntryTypes = supported
    constructor(callback) { this.callback = callback; this.active = false; this.options = null; state.observers.push(this) }
    observe(options) { if (observeFails) throw new TypeError('longtask is not supported'); this.options = options; this.active = true }
    disconnect() { this.active = false }
  }
  if (!noTakeRecords) PerformanceObserver.prototype.takeRecords = function () { const rest = state.pending; state.pending = []; return rest }
  const report = (...entries) => { for (const observer of state.observers) if (observer.active) observer.callback({ getEntries: () => entries }) }
  const api = { PerformanceObserver, performance: { now: () => state.time }, setTimeout: (run) => { queueMicrotask(() => { state.onTurn?.(); run() }) } }
  return { api, state, report }
}
const task = (startTime, duration) => ({ startTime, duration, entryType: 'longtask', name: 'self' })

// The measured fetch as useAzureWorkspace runs it: the measurement starts with the fetch, the fetch gets the
// measurement's counter in its transport, saved(items) follows the save of the result and the measurement is stored
// under the connection's ID; a fetch that throws cancels the measurement and stores nothing.
async function measuredFetch({ id, run, clock, api, storage, save = () => {} }) {
  const speed = startMeasurement(clock.now, api), transport = countedTransport(speed.counter)
  try {
    const items = await run(transport)
    save(items)
    const measurement = await speed.saved(items.length)
    assert.equal(saveMeasurement(id, measurement, defaultSpeedThresholds, storage), true)
    return { measurement, items }
  } catch (failure) { speed.cancel(); return { failure } }
}
async function withFetch(fetch, run, windowObject = {}) {
  const original = globalThis.fetch
  globalThis.window = windowObject; globalThis.fetch = fetch
  try { return await run() } finally { delete globalThis.window; globalThis.fetch = original }
}

test('SPD-01: a successful fetch records one measurement — start time, duration, items and HTTP requests (TC-SPD-01)', async () => {
  const clock = fakeClock('2026-12-06T08:00:00.000Z'), storage = memory(), quiet = longTasks()
  // 3 items: the query page, the batch read of its 3 items, the next (empty) page — 3 requests of 400 ms; saving takes 50 ms.
  const server = fakeServer([11, 12, 13], clock, 400)
  const first = await withFetch(server.fetch, () => measuredFetch({ id: 'tw', clock, api: quiet.api, storage, run: (transport) => runWorkItemQuery(config, 'pat', wiql, transport), save: () => clock.pass(50) }))
  assert.equal(first.failure, undefined)
  assert.deepEqual(first.items.map((item) => item.id), [11, 12, 13])
  assert.equal(server.sent.length, 3, 'the fetch sent three HTTP requests')
  assert.deepEqual(first.measurement, { at: '2026-12-06T08:00:00.000Z', durationMs: 1250, items: 3, requests: 3, longestFreezeMs: 0 }, 'start time, duration until the result was saved (not only until the last response), items, requests')
  assert.deepEqual(readSpeedStore(storage), { tw: { measurements: [first.measurement], class: 'normal', override: 'auto' } }, 'one measurement, under the connection ID')
  assert.deepEqual(JSON.parse(storage.text()), { tw: { measurements: [{ at: '2026-12-06T08:00:00.000Z', durationMs: 1250, items: 3, requests: 3, longestFreezeMs: 0 }], class: 'normal', override: 'auto' } })
  assert.ok(server.sent.every((entry) => entry.method === 'POST' && (entry.url.includes('/_apis/wit/wiql') || entry.url.includes('/_apis/wit/workitemsbatch'))), 'only the reads of the fetch were sent: measuring sends nothing and writes nothing')

  // The next fetch of the same connection adds one measurement; another connection is kept under its own ID.
  clock.pass(60_000)
  const again = await withFetch(server.fetch, () => measuredFetch({ id: 'tw', clock, api: quiet.api, storage, run: (transport) => runWorkItemQuery(config, 'pat', wiql, transport) }))
  assert.deepEqual(again.measurement, { at: '2026-12-06T08:01:01.250Z', durationMs: 1200, items: 3, requests: 3, longestFreezeMs: 0 })
  const empty = fakeServer([], clock, 70)
  const view = await withFetch(empty.fetch, () => measuredFetch({ id: 'view-1', clock, api: quiet.api, storage, run: (transport) => runWorkItemQuery(config, 'pat', wiql, transport) }))
  assert.deepEqual([view.measurement.items, view.measurement.requests, view.measurement.durationMs], [0, 1, 70], 'a fetch that returns nothing is measured too: 0 items')
  const stored = readSpeedStore(storage)
  assert.deepEqual(Object.keys(stored).sort(), ['tw', 'view-1'])
  assert.deepEqual([stored.tw.measurements.length, stored['view-1'].measurements.length], [2, 1])

  // HTTP requests: every attempt counts — an api-version retry is a second request of the same call.
  const old = { organization: 'old-server-org', project: 'Quality', team: 'T' }
  const refusing = fakeServer([], null, 0, (_url, n) => n === 1 ? new Response('The requested api-version 7.1 is out of range for this server.', { status: 400 }) : null)
  const retried = { count: 0 }
  await withFetch(refusing.fetch, () => runWorkItemQuery(old, 'pat', wiql, countedTransport(retried)))
  assert.deepEqual([refusing.sent.length, retried.count], [2, 2], 'the refused attempt and the retry are both counted')
  assert.match(refusing.sent[0].url, /api-version=7\.1/); assert.match(refusing.sent[1].url, /api-version=6\.0/)

  // Two fetches that run at the same time are counted apart: each transport adds to its own counter only.
  const small = fakeServer([1], null), large = fakeServer(Array.from({ length: 450 }, (_, index) => index + 1), null)
  const one = { count: 0 }, other = { count: 0 }
  const both = { fetch: (url, options) => (JSON.parse(options.body).query ?? '').includes("'Small'") || JSON.parse(options.body).ids?.length === 1 ? small.fetch(url, options) : large.fetch(url, options) }
  const [few, many] = await withFetch(both.fetch, () => Promise.all([
    runWorkItemQuery(config, 'pat', "SELECT [System.Id] FROM WorkItems WHERE [System.Title] = 'Small'", countedTransport(one)),
    runWorkItemQuery(config, 'pat', wiql, countedTransport(other)),
  ]))
  assert.deepEqual([few.length, many.length], [1, 450])
  assert.deepEqual([one.count, other.count], [small.sent.length, large.sent.length])
  assert.deepEqual([one.count, other.count], [3, 5], '1 item: page, batch, empty page; 450 items: page, 3 batches of 200, empty page')

  // The desktop app: each call handed to its proxy counts once; a call without a counter counts nowhere.
  const proxied = { count: 0 }, calls = []
  const proxy = { azureDevOps: { request: async (request) => { calls.push(request.operation); return request.operation === 'query' ? { workItems: [] } : { value: [] } } } }
  await withFetch(async () => { throw new Error('the desktop app does not use fetch()') }, async () => { await runWorkItemQuery(config, 'pat', wiql, countedTransport(proxied)); await requestAzure({ ...config, pat: 'pat', operation: 'items', ids: [1] }) }, proxy)
  assert.deepEqual([calls, proxied.count], [['query', 'items'], 1])
  // A request refused before it is sent is not counted.
  const refused = { count: 0 }
  await withFetch(server.fetch, () => assert.rejects(requestAzure({ ...config, pat: 'pat', operation: 'saved-query', queryId: 'not-a-guid' }, refused), /Invalid saved query id/))
  assert.equal(refused.count, 0)

  // The wiring in useAzureWorkspace: every kind of connection is fetched through the counted transport of its own
  // measurement, and measured() is called after the result was saved — never before.
  const hook = source('src/useAzureWorkspace.ts')
  const fetchNow = hook.slice(hook.indexOf('async function fetchConnectionNow('), hook.indexOf('// Load from Git: the view\'s data saved to Git'))
  assert.ok(fetchNow.length > 1000 && fetchNow.length < hook.length)
  assert.match(fetchNow, /const speed = startMeasurement\(\), transport = countedTransport\(speed\.counter\)/)
  // … and stored under the connection's ID with the thresholds in use — only while the connection is still saved on
  // this computer (DF-825, SPD-03: a connection removed during its fetch gets no record).
  assert.match(fetchNow, /const measured = \(count: number\) => \{ void speed\.saved\(count\)\.then\(\(measurement\) => \{ if \(loadAzureConnectionProfile\(id\)\) saveMeasurement\(id, measurement, speedThresholdsOf\(store\.state\.capacitySettings\)\) \}\) \}/)
  assert.doesNotMatch(fetchNow.replace('if (loadAzureConnectionProfile(id)) saveMeasurement(', ''), /saveMeasurement\(/, 'no measurement is saved without that check')
  const [timeWriting, releases, backlogView, other2] = [fetchNow.slice(fetchNow.indexOf("if (role === 'time-tracking') {"), fetchNow.indexOf("} else if (role === 'release-source')")), fetchNow.slice(fetchNow.indexOf("} else if (role === 'release-source')"), fetchNow.indexOf("} else if (role === 'backlog-view')")), fetchNow.slice(fetchNow.indexOf("} else if (role === 'backlog-view')"), fetchNow.lastIndexOf('} else {')), fetchNow.slice(fetchNow.lastIndexOf('} else {'), fetchNow.indexOf('} catch (failure) {'))]
  assert.match(timeWriting, /const kept = autoSave\(result\); measured\(kept \? 0 : result\.items\.length\)/, 'Time Writing: measured after the automatic save; an empty result held as a preview counts 0 items')
  for (const [name, branch] of [['release source', releases], ['backlog view', backlogView], ['documents / reference', other2]]) {
    assert.equal(branch.split('measured(').length - 1, 1, `${name}: measured once`)
    assert.ok(branch.indexOf('store.update(') > 0 && branch.indexOf('measured(') > branch.indexOf('store.update('), `${name}: measured after the result was saved`)
  }
  // Every request of the fetch goes through the counted transport: no fetch function is called without it.
  for (const call of fetchNow.match(/\b(?:runWorkItemQuery|withAncestors|fetchAzureWorkItems|fetchReleaseSource|viewLayout)\([^\n]*?\)/g)) assert.match(call, /\btransport\b/, call)
  assert.ok(fetchNow.match(/\b(?:runWorkItemQuery|withAncestors|fetchAzureWorkItems|fetchReleaseSource|viewLayout)\(/g).length >= 8)
})

test('SPD-01: a failed fetch and the synthetic sample record nothing (TC-SPD-01)', async () => {
  const clock = fakeClock('2026-12-06T09:00:00.000Z'), storage = memory()
  // A wrong PAT: the first request is refused.
  const quiet = longTasks()
  const denied = fakeServer([1, 2], clock, 300, () => json({ message: 'Access denied' }, 401))
  const wrongPat = await withFetch(denied.fetch, () => measuredFetch({ id: 'view-1', clock, api: quiet.api, storage, run: (transport) => runWorkItemQuery(config, 'bad-pat', wiql, transport) }))
  assert.ok(wrongPat.failure instanceof Error); assert.equal(wrongPat.measurement, undefined)
  assert.equal(denied.sent.length, 1)
  assert.equal(storage.text(), null, 'nothing is stored for a fetch that failed')
  assert.deepEqual(readSpeedStore(storage), {})
  await turn()
  assert.deepEqual(quiet.state.observers.map((observer) => observer.active), [false], 'the failed fetch stops observing long tasks')

  // A fetch that fails half-way (requests were sent and counted, the items could not all be read) records nothing either.
  const partial = fakeServer([1, 2, 3], clock, 300, (url) => url.includes('workitemsbatch') ? json({ value: [raw(1)] }) : null)
  const halfWay = await withFetch(partial.fetch, () => measuredFetch({ id: 'view-1', clock, api: longTasks().api, storage, run: (transport) => runWorkItemQuery(config, 'pat', wiql, transport) }))
  assert.match(halfWay.failure.message, /could not be read/); assert.equal(partial.sent.length, 2)
  // The network is down: nothing either.
  const offline = await withFetch(async () => { throw new TypeError('Failed to fetch') }, () => measuredFetch({ id: 'view-1', clock, api: longTasks().api, storage, run: (transport) => runWorkItemQuery(config, 'pat', wiql, transport) }))
  assert.match(offline.failure.message, /could not be reached/)
  assert.equal(storage.text(), null)
  // A measurement already kept stays as it is when the next fetch of the connection fails.
  const good = fakeServer([1], clock, 100)
  const before = await withFetch(good.fetch, () => measuredFetch({ id: 'view-1', clock, api: longTasks().api, storage, run: (transport) => runWorkItemQuery(config, 'pat', wiql, transport) }))
  const kept = storage.text()
  await withFetch(denied.fetch, () => measuredFetch({ id: 'view-1', clock, api: longTasks().api, storage, run: (transport) => runWorkItemQuery(config, 'bad-pat', wiql, transport) }))
  assert.equal(storage.text(), kept); assert.deepEqual(readSpeedStore(storage)['view-1'].measurements, [before.measurement])
  // Without a place to store it (a blocked storage) the measurement is dropped, nothing throws.
  assert.equal(saveMeasurement('view-1', before.measurement, defaultSpeedThresholds, null), false)
  // Something that is no measurement (a missing number, a text) is never stored.
  for (const bad of [{ ...before.measurement, items: undefined }, { ...before.measurement, durationMs: Number.NaN }, { ...before.measurement, at: 'now' }, { ...before.measurement, requests: '3' }]) saveMeasurement('view-1', bad, defaultSpeedThresholds, storage)
  assert.equal(storage.text(), kept)

  // In useAzureWorkspace: the failure path cancels the measurement and never saves one.
  const hook = source('src/useAzureWorkspace.ts')
  const fetchNow = hook.slice(hook.indexOf('async function fetchConnectionNow('), hook.indexOf('// Load from Git: the view\'s data saved to Git'))
  const failurePath = fetchNow.slice(fetchNow.indexOf('} catch (failure) {'))
  assert.match(failurePath, /^\} catch \(failure\) \{\s*speed\.cancel\(\)/)
  assert.doesNotMatch(failurePath, /measured\(|saveMeasurement\(|speed\.saved\(/)
  // No PAT, no saved connection: the fetch never starts, so nothing is measured (both return before the measurement starts).
  const beforeStart = fetchNow.slice(0, fetchNow.indexOf('startMeasurement('))
  assert.match(beforeStart, /if \(!profile\) \{[^\n]*return false \}/); assert.match(beforeStart, /if \(!profile\.token\.trim\(\)\) \{/)

  // The synthetic sample: loading it measures nothing — the only measurement of the hook is the one of a real fetch,
  // a measurement is saved only from there, and neither the sample loader nor the sample data touch the speed records.
  assert.equal(hook.split('startMeasurement(').length - 1, 1)
  assert.equal(hook.split('saveMeasurement(').length - 1, 1)
  assert.ok(fetchNow.includes('startMeasurement(') && fetchNow.includes('saveMeasurement('))
  const loadSample = hook.slice(hook.indexOf('function loadSampleData('), hook.indexOf('setMessage(`Synthetic sample dataset loaded'))
  assert.ok(loadSample.length > 200)
  assert.doesNotMatch(loadSample, /startMeasurement|saveMeasurement|measured\(|countedTransport|fetchConnection/)
  assert.doesNotMatch(source('src/sampleData.ts'), /connectionSpeed|saveMeasurement|recordMeasurement/)
  // Load from Git and Save preview are no fetch: they save data without a measurement.
  for (const [name, from, to] of [['loadFromGit', 'async function loadFromGit(', '// Writes a fetched Time Writing result'], ['storeFetched … savePreview', 'function storeFetched(', 'function discardPreview(']]) {
    const body = hook.slice(hook.indexOf(from), hook.indexOf(to))
    assert.ok(body.length > 200, name); assert.doesNotMatch(body, /measured\(|saveMeasurement\(|startMeasurement\(/, name)
  }
})

test('SPD-02: the longest freeze is the longest long task between the start of the fetch and the end of saving; 0 with none, not measured without the Long Tasks API (TC-SPD-01)', async () => {
  // The longest of several long tasks, in whole milliseconds.
  const several = longTasks(); several.state.time = 1000
  const watch = watchFreezes(several.api)
  assert.deepEqual(several.state.observers.map((observer) => [observer.active, observer.options]), [[true, { entryTypes: ['longtask'] }]], 'long tasks are observed from the start of the fetch')
  several.report(task(1100, 120)); several.report(task(1400, 340.4), task(1900, 80))
  several.state.time = 2500
  assert.equal(await watch.end(), 340)
  assert.equal(several.state.observers[0].active, false, 'observing stops with the measurement')

  // None reported: 0.
  const none = longTasks(); none.state.time = 500
  const calm = watchFreezes(none.api); none.state.time = 900
  assert.equal(await calm.end(), 0)

  // The task that saved the result is reported by the browser only after it ended — one turn of the event loop after
  // saved() was called: it counts (delivered to the observer, or still waiting in takeRecords()).
  const late = longTasks(); late.state.time = 1000
  const saving = watchFreezes(late.api)
  late.report(task(1200, 90)); late.state.time = 3000
  late.state.onTurn = () => { late.report(task(2380, 620)) }
  assert.equal(await saving.end(), 620)
  const queued = longTasks(); queued.state.time = 1000
  const waiting = watchFreezes(queued.api)
  queued.report(task(1200, 90)); queued.state.time = 3000
  queued.state.pending = [task(2300, 700)]
  assert.equal(await waiting.end(), 700)
  const plain = longTasks({ noTakeRecords: true }); plain.state.time = 1000
  const simple = watchFreezes(plain.api); plain.report(task(1200, 90)); plain.state.time = 3000
  assert.equal(await simple.end(), 90, 'an observer without takeRecords() gives what was delivered')

  // Only the time of the fetch counts: a long task that ended before the fetch started, and one that started after
  // its result was saved, are left out — also when they are the longest.
  const outside = longTasks(); outside.state.time = 5000
  const bounded = watchFreezes(outside.api)
  outside.report(task(1000, 3000), task(5200, 150))
  outside.state.time = 6000
  outside.state.onTurn = () => { outside.state.time = 9000; outside.report(task(6500, 2000)) }
  assert.equal(await bounded.end(), 150)
  const onlyOutside = longTasks(); onlyOutside.state.time = 5000
  const nothingInside = watchFreezes(onlyOutside.api); onlyOutside.report(task(1000, 3000)); onlyOutside.state.time = 6000
  assert.equal(await nothingInside.end(), 0)

  // Without the Long Tasks API the freeze is not measured (null), never 0.
  assert.equal(await watchFreezes({}).end(), null, 'no PerformanceObserver')
  assert.equal(await watchFreezes({ performance: { now: () => 0 } }).end(), null)
  const firefox = longTasks({ supported: ['navigation', 'resource', 'paint'] })
  assert.equal(await watchFreezes(firefox.api).end(), null, 'a PerformanceObserver that does not know longtask (Firefox, Safari)')
  assert.equal(firefox.state.observers.length, 0, 'nothing is observed then')
  const unlisted = longTasks(); delete unlisted.api.PerformanceObserver.supportedEntryTypes
  assert.equal(await watchFreezes(unlisted.api).end(), null, 'no list of supported entry types')
  assert.equal(await watchFreezes(longTasks({ observeFails: true }).api).end(), null, 'observe() refuses longtask')
  assert.equal(await watchFreezes({ PerformanceObserver: longTasks().api.PerformanceObserver }).end(), null, 'no performance clock')

  // In a measurement: from the start of the fetch to the end of saving, stored in milliseconds; not measured is stored
  // as null and never makes the connection Heavy.
  const clock = fakeClock('2026-12-06T10:00:00.000Z'), storage = memory(), browser = longTasks()
  browser.state.time = 200
  const speed = startMeasurement(clock.now, browser.api)
  browser.report(task(300, 75)); clock.pass(900); browser.state.time = 1100
  browser.state.onTurn = () => { browser.report(task(1010, 810)) }
  const measurement = await speed.saved(4)
  assert.deepEqual(measurement, { at: '2026-12-06T10:00:00.000Z', durationMs: 900, items: 4, requests: 0, longestFreezeMs: 810 })
  saveMeasurement('tw', measurement, defaultSpeedThresholds, storage)
  assert.equal(readSpeedStore(storage).tw.class, 'heavy', 'a freeze of 0.81 s is over the 0.5 s threshold')
  const noApi = await startMeasurement(clock.now, {}).saved(4)
  assert.equal(noApi.longestFreezeMs, null)
  saveMeasurement('view-1', noApi, defaultSpeedThresholds, storage)
  assert.deepEqual(readSpeedStore(storage)['view-1'], { measurements: [{ at: '2026-12-06T10:00:00.900Z', durationMs: 0, items: 4, requests: 0, longestFreezeMs: null }], class: 'normal', override: 'auto' })
  assert.equal(JSON.parse(storage.text())['view-1'].measurements[0].longestFreezeMs, null)

  // A fetch that failed stops observing (cancel) and gives no number.
  const failed = longTasks()
  const cancelled = startMeasurement(clock.now, failed.api)
  assert.equal(failed.state.observers[0].active, true)
  assert.equal(cancelled.cancel(), undefined)
  await turn()
  assert.equal(failed.state.observers[0].active, false)
})
