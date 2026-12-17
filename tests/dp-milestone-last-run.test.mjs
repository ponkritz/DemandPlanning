import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dpMilestoneLastRunKey, dpMilestoneSprintsJobKey, lastRunText, lastRunVersion, nextRunText, readLastRun, saveLastRun, subscribeLastRun } from '../src/dpMilestoneLastRun.ts'
import { dpMilestoneSprintsBlocked, dpMilestoneSprintsWaiting, startDpMilestoneSprintsJob } from '../src/dpMilestoneSprintsJob.ts'
import { listJobs, resetJobs, runInBackground } from '../src/backgroundJobs.ts'

// DMS-22, DMS-23 (TC-DMS-16, TC-DMS-17): the last run of DP milestone Sprints on this computer, kept in this browser's
// local storage and read strictly, and the sentence of its next run. All data is synthetic.
const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const memory = (text) => { const map = new Map(text == null ? [] : [[dpMilestoneLastRunKey, text]]); return { map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) } }
const good = { at: '2026-12-08T09:14:03.120Z', by: 'Lena Example', state: 'done', result: '3 moved and closed, 1 IQOQ moved, 1 failed', job: 4 }

test('DMS-22: the kept last run is read strictly — its shape only; anything else is no record', () => {
  assert.deepEqual(readLastRun(memory(JSON.stringify(good))), good)
  const { job: _job, ...noJob } = good
  assert.deepEqual(readLastRun(memory(JSON.stringify({ ...noJob, state: 'checked', result: 'Nothing due' }))), { ...noJob, state: 'checked', result: 'Nothing due' }, 'without a Background jobs entry')
  assert.deepEqual(readLastRun(memory(JSON.stringify({ ...good, by: '' }))), { ...good, by: '' }, 'name not known')
  const bad = [
    'not json', 'null', '[]', '"text"', '42', JSON.stringify([good]),
    JSON.stringify({ ...good, extra: 1 }), JSON.stringify({ ...good, pat: 'x' }), JSON.stringify({ by: good.by, state: good.state, result: good.result }),
    JSON.stringify({ ...good, at: '2026-12-08' }), JSON.stringify({ ...good, at: 'yesterday' }), JSON.stringify({ ...good, at: '2026-13-45T99:99:99Z' }), JSON.stringify({ ...good, at: 5 }),
    JSON.stringify({ ...good, by: 'lena@example.com' }), JSON.stringify({ ...good, by: 'L'.repeat(81) }), JSON.stringify({ ...good, by: 'Lena\nExample' }), JSON.stringify({ ...good, by: null }),
    JSON.stringify({ ...good, state: 'ok' }), JSON.stringify({ ...good, state: 1 }), JSON.stringify({ ...good, result: 'x'.repeat(301) }), JSON.stringify({ ...good, result: ['a'] }),
    JSON.stringify({ ...good, job: 0 }), JSON.stringify({ ...good, job: -1 }), JSON.stringify({ ...good, job: 1.5 }), JSON.stringify({ ...good, job: '4' }), JSON.stringify({ ...good, job: null }),
    JSON.stringify({ ...good, result: `${'x'.repeat(290)}` }).padEnd(1001, ' '),
  ]
  for (const text of bad) assert.equal(readLastRun(memory(text)), null, text.slice(0, 80))
  assert.equal(readLastRun(memory()), null, 'nothing kept')
  assert.equal(readLastRun(null), null, 'no storage')
  assert.equal(readLastRun({ getItem: () => { throw new Error('blocked') }, setItem: () => undefined }), null, 'storage refuses')
})

test('DMS-22: the job keeps its check, its start and its totals — display name only, its Background jobs entry, no e-mail or PAT', async () => {
  resetJobs()
  const storage = memory(), now = new Date('2026-12-08T09:14:03.120Z')
  let heard = 0
  const stop = subscribeLastRun(() => { heard++ })
  const before = lastRunVersion()
  saveLastRun({ state: 'checked', result: 'Nothing due' }, ' Lena Example ', { storage, now })
  assert.deepEqual(JSON.parse(storage.map.get(dpMilestoneLastRunKey)), { at: '2026-12-08T09:14:03.120Z', by: 'Lena Example', state: 'checked', result: 'Nothing due' })
  saveLastRun({ state: 'checked', result: 'Nothing due' }, 'lena@example.com', { storage, now })
  assert.equal(readLastRun(storage).by, '', 'an e-mail address is never kept')
  let finish
  runInBackground(dpMilestoneSprintsJobKey, 'DP milestone Sprints', () => new Promise((resolve) => { finish = resolve }))
  const id = listJobs()[0].id
  saveLastRun({ state: 'running', result: '' }, 'Lena Example', { storage, now })
  assert.equal(readLastRun(storage).job, id, 'the entry of the job just started')
  saveLastRun({ state: 'failed', result: '3 moved and closed, 1 IQOQ moved, 1 failed' }, 'Lena Example', { storage, now })
  assert.deepEqual(readLastRun(storage), { at: '2026-12-08T09:14:03.120Z', by: 'Lena Example', state: 'failed', result: '3 moved and closed, 1 IQOQ moved, 1 failed', job: id }, 'the result keeps the entry of its start')
  saveLastRun({ state: 'checked', result: 'Nothing due' }, 'Lena Example', { storage, now })
  assert.equal(readLastRun(storage).job, undefined, 'a check without a job names no entry')
  assert.ok(heard >= 5 && lastRunVersion() > before, 'the panel is told'); stop()
  assert.doesNotThrow(() => saveLastRun({ state: 'checked', result: 'Nothing due' }, 'Lena', { storage: { getItem: () => null, setItem: () => { throw new Error('full') } } }), 'not kept: nothing said')
  assert.doesNotThrow(() => saveLastRun({ state: 'checked', result: 'Nothing due' }, 'Lena', { storage: null }))
  finish({ text: 'done' }); resetJobs()

  // The job reports: nothing due; started, then its totals; a run that stops, why.
  const runs = [], record = (run) => runs.push(run)
  const config = { organization: 'o', project: 'p', team: 'T' }
  assert.equal(startDpMilestoneSprintsJob({ config, pat: 'p', rows: [], board: [], iterations: [], epicIds: [], threshold: 80, dpFetchedAt: '', today: '2026-12-08', plans: [], onDone: () => undefined, onRun: record }), false)
  assert.deepEqual(runs, [{ state: 'checked', result: 'Nothing due' }])
  const story = { key: 'o/p/101', id: 101, organization: 'o', project: 'p', title: 'PRD : Review', workItemType: 'User Story', state: 'Active', assignedTo: '', areaPath: 'p', iterationPath: 'p', fields: {} }
  const plans = [{ key: 'r', name: 'Sample 3.1', rowIds: [1], entries: [{ milestone: 'PRD', day: '2026-12-04', story, moveTo: 'p\\S24', close: true, text: '' }] }]
  for (const [read, expected] of [[async () => { throw new Error('503 from Azure DevOps') }, { state: 'failed', result: 'Stopped: 503 from Azure DevOps' }], [async () => [], { state: 'done', result: 'Nothing to change: up to date' }]]) {
    runs.length = 0
    let work
    startDpMilestoneSprintsJob({ config, pat: 'p', rows: [], board: [story], iterations: [], epicIds: [], threshold: 80, dpFetchedAt: '', today: '2026-12-08', plans, onDone: () => undefined, onRun: record, readIterations: read, read: async () => [story], readChildren: async () => [], run: (key, label, job) => { work = job((text) => text); return true } })
    assert.deepEqual(runs, [{ state: 'running', result: '' }], 'started')
    await work.catch(() => undefined)
    assert.deepEqual(runs.at(-1), expected)
  }
  // Nothing of it goes to Git, a backup or an export: only this module touches the key.
  for (const file of ['gitStorage.ts', 'browserState.ts', 'store.ts', 'download.ts', 'dpMilestoneSprintsJob.ts']) assert.doesNotMatch(source(`src/${file}`), /dp-milestone-last-run|dpMilestoneLastRunKey/, `${file}: not in Git or a backup`)
  assert.doesNotMatch(source('src/dpMilestoneLastRun.ts'), /creatorEmail|\.pat\b|\bpat:|token/, 'no e-mail or PAT is handed in')
})

test('DMS-23: the next run on this computer — one sentence from the job’s own guard and its once-a-day rule', () => {
  const ok = { on: true, isSample: false, viewingAs: false, readOnly: false, canState: true, canMove: true, canRun: true, hasConfig: true, pat: 'x', cloud: true, timeWritingFetched: '2026-12-08T06:00:00Z', dpLoaded: true, busy: false, settingsLoaded: true }
  const next = (change = {}, ranToday = false, running = false) => { const env = { ...ok, ...change }; return nextRunText({ on: env.on, blocked: dpMilestoneSprintsBlocked(env), waiting: dpMilestoneSprintsWaiting(env), ranToday, running }) }
  assert.equal(next(), 'At the next fetch of the Digital Platform and Time Writing data (today not checked yet).')
  assert.equal(next({}, true), 'Already checked today on this computer — next at the first fetch tomorrow.')
  assert.equal(next({}, true, true), 'Running now — see Background jobs.')
  assert.equal(next({ on: false }), 'Not on this computer: Automatic updates are Off.')
  assert.equal(next({ on: false, isSample: true }, true), 'Not on this computer: Automatic updates are Off.', 'Off first: it runs on no computer')
  assert.equal(next({ isSample: true }), 'Not on this computer: the sample data is shown.')
  assert.equal(next({ viewingAs: true }), 'Not on this computer: you are viewing the app as someone else.')
  for (const change of [{ readOnly: true }, { canState: false }, { canMove: false }, { canRun: false }]) assert.equal(next(change, true), 'Not on this computer: your roles do not allow all three of “Digital Platform milestone Sprints”, “Change the state” and “Move to another Sprint or PI”.', JSON.stringify(change))
  assert.equal(next({ pat: ' ' }), 'Not on this computer: no PAT for the Time Writing connection on this computer.')
  assert.equal(next({ hasConfig: false }), 'Not on this computer: no PAT for the Time Writing connection on this computer.')
  assert.equal(next({ cloud: false }), 'Not on this computer: the Time Writing connection is not on dev.azure.com.')
  assert.equal(next({ dpLoaded: false }), 'At the next fetch of the Digital Platform and Time Writing data (today not checked yet) — not now: the Digital Platform data is not loaded yet.')
  assert.equal(next({ timeWritingFetched: '' }), 'At the next fetch of the Digital Platform and Time Writing data (today not checked yet) — not now: the Time Writing data is not fetched yet.')
  assert.equal(next({ settingsLoaded: false }), 'At the next fetch of the Digital Platform and Time Writing data (today not checked yet) — not now: the shared settings are not loaded from Git, or this browser has changes not saved to Git.')
  assert.equal(next({ busy: true }), 'At the next fetch of the Digital Platform and Time Writing data (today not checked yet) — not now: a fetch is running.')
  assert.equal(next({ dpLoaded: false }, true), 'Already checked today on this computer — next at the first fetch tomorrow.')
  // The guard is the job's own (DMS-13): the panel adds no rule of its own.
  assert.doesNotMatch(source('src/dpMilestoneLastRun.ts'), /canState|canMove|viewingAs|isSample|settingsLoaded/)
  // What the Last run row says.
  assert.equal(lastRunText(good), 'Lena Example · 3 moved and closed, 1 IQOQ moved, 1 failed')
  assert.equal(lastRunText({ ...good, by: '', state: 'checked', result: 'Nothing due' }), 'Nothing due')
  assert.equal(lastRunText({ ...good, state: 'running', result: '' }, true), 'Lena Example · Started — running now')
  assert.equal(lastRunText({ ...good, state: 'running', result: '' }), 'Lena Example · Started — no result recorded (the app was closed before the job ended)')
  // The panel: two rows of its SettingsSummary (UI-STANDARDS §3), the link to the Background jobs entry.
  const panel = source('src/components/DpMilestoneSprintsPanel.tsx')
  assert.match(panel, /\['Last run on this computer', last \? [^\n]*: 'Not recorded on this computer', lastJob \? <button type="button" className="text-button" onClick=\{\(\) => showJob\(lastJob\)\}>Show in Background jobs →<\/button> : null\]/)
  assert.match(panel, /\['Next run on this computer', nextLine\]/)
})
