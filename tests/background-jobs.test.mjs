import test from 'node:test'
import assert from 'node:assert/strict'
import { clearFinishedJobs, isRunning, listJobs, resetJobs, runInBackground, runJobAction, runningCount, subscribeJobs } from '../src/backgroundJobs.ts'

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

test('background jobs: run, report progress and the result; the same job is not started twice', async () => {
  resetJobs()
  let finish
  const seen = []
  const stop = subscribeJobs(() => seen.push(listJobs()[0]?.detail))
  const work = (progress) => new Promise((resolve) => { progress('Feature 1 of 2…'); finish = resolve })
  assert.equal(runInBackground('bulk:tasks', 'Create tasks', work), true)
  assert.equal(runInBackground('bulk:tasks', 'Create tasks', work), false, 'a second click while it runs does nothing')
  assert.equal(isRunning('bulk:tasks'), true)
  assert.equal(runningCount(), 1)
  assert.equal(listJobs()[0].detail, 'Feature 1 of 2…')
  finish({ text: '2 tasks created.' })
  await settle()
  assert.deepEqual([listJobs()[0].state, listJobs()[0].detail, isRunning('bulk:tasks')], ['done', '2 tasks created.', false])
  assert.ok(listJobs()[0].finished >= listJobs()[0].started)
  assert.ok(seen.includes('Feature 1 of 2…'), 'listeners hear the progress')
  assert.equal(runInBackground('bulk:tasks', 'Create tasks', async () => ({ text: 'again' })), true, 'it can run again once finished')
  stop()
})

test('background jobs: a failed result or a thrown error marks the job; Clear finished keeps the running ones', async () => {
  resetJobs()
  runInBackground('a', 'Partly done', async () => ({ text: '1 of 2 saved', failed: true }))
  runInBackground('b', 'Throws', async () => { throw new Error('The selected PI/Sprint is no longer current.') })
  let release
  runInBackground('c', 'Still running', () => new Promise((resolve) => { release = resolve }))
  await settle()
  const byKey = Object.fromEntries(listJobs().map((job) => [job.key, [job.state, job.detail]]))
  assert.deepEqual(byKey, { a: ['error', '1 of 2 saved'], b: ['error', 'The selected PI/Sprint is no longer current.'], c: ['running', 'Starting…'] })
  clearFinishedJobs()
  assert.deepEqual(listJobs().map((job) => job.key), ['c'])
  release({ text: 'ok' })
  await settle()
  resetJobs()
})

import { maxFinishedJobs, recordJob } from '../src/backgroundJobs.ts'
test('QV-63: an instant result is a finished entry — done or to check — without blocking a job of the same key (TC-QV-44)', async () => {
  resetJobs()
  let release
  runInBackground('windchill:a', 'Fetch from Windchill · S&S IT', () => new Promise((resolve) => { release = resolve }))
  // The list is cut at 20 finished entries; a running job stays, however old it is.
  for (let at = 0; at < 30; at += 1) recordJob(`import:${at}`, `Import ${at}`, { text: 'Done.' }, () => at)
  assert.equal(listJobs().length, maxFinishedJobs + 1)
  assert.equal(isRunning('windchill:a'), true, 'the running job is not cut')
  resetJobs()
  runInBackground('windchill:a', 'Fetch from Windchill · S&S IT', () => new Promise((resolve) => { release = resolve }))
  const id = recordJob('windchill:a', 'Import Windchill export · S&S IT', { text: '12 results imported from sit.csv.' }, () => 1000)
  assert.equal(typeof id, 'number')
  recordJob('windchill:b', 'Import Windchill export · ECP', { text: 'The file is not a Windchill export.', failed: true }, () => 2000)
  const [failed, done, running] = listJobs()
  assert.deepEqual([failed.label, failed.state, failed.detail, failed.started, failed.finished], ['Import Windchill export · ECP', 'error', 'The file is not a Windchill export.', 2000, 2000], 'newest first; a failure needs a look')
  assert.deepEqual([done.state, done.detail, done.started, done.finished], ['done', '12 results imported from sit.csv.', 1000, 1000])
  assert.equal(running.state, 'running', 'the running job with the same key is untouched')
  assert.equal(isRunning('windchill:a'), true)
  assert.equal(runningCount(), 1, 'a finished entry is never counted as running')
  clearFinishedJobs()
  assert.deepEqual(listJobs().map((job) => job.label), ['Fetch from Windchill · S&S IT'], 'Clear finished removes the recorded entries too')
  release({ text: 'ok' })
  await settle()
  for (let index = 0; index < 25; index += 1) recordJob(`k${index}`, `Entry ${index}`, { text: 'ok' })
  assert.equal(listJobs().length, 20, 'the list keeps the 20 newest entries')
  resetJobs()
})

test('PIR-84: a finished job offers its follow-up (Retry failed) once — taken off the entry when it runs (TC-PIR-84)', async () => {
  resetJobs()
  let runs = 0
  runInBackground('pireview:bulk', 'PI review for 3 Features', async () => ({ text: 'Posted 2 · Replaced 0 · Failed 1 (#203).', failed: true, action: { label: 'Retry failed (1)', run: () => { runs += 1 } } }))
  await settle()
  const job = listJobs()[0]
  assert.deepEqual([job.state, job.action?.label], ['error', 'Retry failed (1)'])
  runJobAction(job.id)
  runJobAction(job.id)
  assert.equal(runs, 1, 'once, however often it is pressed')
  assert.equal(listJobs()[0].action, undefined)
  resetJobs()
})

// KB-283 (M10-011): a page that subscribes to whether its own job runs gets the same snapshot while other jobs report
// progress, so it does not re-render (useSyncExternalStore compares snapshots); the whole job list changes every tick.
test('TC-PIR-366: PIR-262 — the meeting deck watching its own save job is not woken by the progress of other jobs; its lists stay the same object (KB-283)', async () => {
  resetJobs()
  let finish
  const own = () => isRunning('pireview:actions:PI 1')
  const before = own(), list = listJobs()
  runInBackground('bulk:tasks', 'Create tasks', (progress) => new Promise((resolve) => { progress('Feature 1 of 9…'); progress('Feature 2 of 9…'); finish = resolve }))
  assert.notEqual(listJobs(), list, 'the job list is a new array on every update')
  assert.equal(own(), before, 'the own running state is unchanged')
  finish({ text: 'Done.' })
  await settle()
  assert.equal(own(), false)
  const { readFileSync } = await import('node:fs')
  const deck = readFileSync(new URL('../src/components/PiMeetingDeck.tsx', import.meta.url), 'utf8'), editors = readFileSync(new URL('../src/components/PiMeetingActions.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(deck + editors, /useSyncExternalStore\(subscribeJobs, listJobs\)/, 'the deck does not re-render on every job tick')
  assert.match(deck, /useSyncExternalStore\(subscribeJobs, \(\) => Boolean\(deck && isRunning\(meeting\.actionsJob\(deck\.pi\)\)\)\)/, 'only whether its own save runs')
  assert.match(editors, /const lists = useMemo<MeetingLists>\(/, 'the deck lists are the same object until a list changes')
  assert.match(deck, /const typed = useDeferredValue\(notes\)/, 'the slides follow the typing through a deferred value')
  resetJobs()
})
