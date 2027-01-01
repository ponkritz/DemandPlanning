import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { arrangementTarget, meetingWriteRefusal, meetingWriteRights, setMeetingWriteGuard, templateFileOf, writeActionsFile, writeMeetingFile, writeTemplateBytes } from '../src/meetingWrites.ts'
import { setViewAsGuard } from '../src/viewAs.ts'
import { arrangementPath, meetingPath, meetingTemplateFile } from '../src/piMeetingFile.ts'
import { packTemplateFile } from '../src/pptxTemplate.ts'
import { mergeArrangementText } from '../src/piMeetingArrange.ts'
import { saveStamp, writeQueuedText } from '../src/gitSaveQueue.ts'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { defaultPolicy, rightsFor, serializeAccess } from '../src/access.ts'

// The hooks that wire the guard (useAccess) and use it (useGitMeetings) run here for real, without a browser: their
// extensionless imports resolve to the .ts files, and 'react' to a small hook runner (state, memo, effects with deps)
// driven by renderHook below.
const hookRunner = `
const h = () => globalThis.__hookRun
const slot = (init) => { const run = h(); const at = run.at++; if (!(at in run.slots)) run.slots[at] = init(); return run.slots[at] }
const same = (a, b) => Boolean(a && b) && a.length === b.length && a.every((value, at) => Object.is(value, b[at]))
export function useState(init) { const s = slot(() => { const s = { value: typeof init === 'function' ? init() : init }; s.set = (next) => { s.value = typeof next === 'function' ? next(s.value) : next; h().dirty = true }; return s }); return [s.value, s.set] }
export function useMemo(make, deps) { const s = slot(() => ({})); if (!s.deps || !same(s.deps, deps)) { s.value = make(); s.deps = deps } return s.value }
export const useCallback = (fn, deps) => useMemo(() => fn, deps)
export const useRef = (value) => slot(() => ({ current: value }))
export function useEffect(effect, deps) { const run = h(); const s = slot(() => ({})); if (deps && s.deps && same(s.deps, deps)) return; s.deps = deps; run.effects.push(() => { if (typeof s.cleanup === 'function') s.cleanup(); s.cleanup = effect() }) }
export const useLayoutEffect = useEffect
export default { useState, useMemo, useCallback, useRef, useEffect, useLayoutEffect }
`
registerHooks({
  resolve(specifier, context, next) {
    if (!context.parentURL?.includes('/src/')) return next(specifier, context)
    if (specifier === 'react') return { url: `data:text/javascript,${encodeURIComponent(hookRunner)}`, shortCircuit: true }
    if (specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      for (const ext of ['.ts', '.tsx']) { const url = new URL(specifier + ext, context.parentURL); if (existsSync(fileURLToPath(url))) return next(url.href, context) }
    }
    return next(specifier, context)
  },
})
function renderHook(hook) {
  const run = { slots: [], at: 0, effects: [], dirty: false, result: undefined }
  const render = () => {
    globalThis.__hookRun = run; run.at = 0; run.effects = []
    run.result = hook()
    for (const effect of run.effects.splice(0)) effect()
  }
  render()
  return {
    get result() { return run.result },
    // Re-render while state changed, letting promises (the access.json read) finish in between.
    async settle() { for (let round = 0; round < 50; round += 1) { await new Promise((done) => setTimeout(done, 0)); if (!run.dirty) return; run.dirty = false; render() } throw new Error('the hook did not settle') },
  }
}

// PM-49 (KB-190; SM-273, SM-430; TC-PIR-200): the three PI Review Meeting writers of Git storage — the meeting file, the
// slide arrangement and the PowerPoint templates — check the right themselves, with the same refusals, before anything is
// sent. A fake GitHub (e2e/fakeGitHub.mjs) counts the writes. Synthetic data only.
const repo = { owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }
const html = '<!doctype html><title>Synthetic meeting</title>'
const path = meetingPath('PI 26.4', new Date(2026, 10, 30, 10, 0))
const bytes = new TextEncoder().encode('synthetic template')
function setup(rights = ['pireview.conduct', 'pireview.setup', 'pack.setup']) {
  const gh = fakeGitHub({ files: {} })
  const writes = []
  const fetch = async (url, init = {}) => { if (['PUT', 'DELETE', 'POST', 'PATCH'].includes(init.method ?? 'GET')) writes.push({ method: init.method, url }); return gh.fetch(url, init) }
  setMeetingWriteGuard((right) => rights.includes(right), true)
  return { gh, writes, writer: (extra = {}) => ({ config: repo, token: 't', isSample: false, readOnly: false, fetchImpl: fetch, ...extra }) }
}
// The arrangement goes through Git storage's queue in the app; here straight to the queued write.
const saveArrangement = async (writer, pi, text) => { const { target, token } = arrangementTarget(writer, pi); return writeQueuedText(target, token, { text, base: null, at: saveStamp(), message: 'arrangement', merge: mergeArrangementText }, writer.fetchImpl) }
const writers = {
  meeting: (writer) => writeMeetingFile(writer, path, html, 'PI Review Meeting — PI 26.4'),
  arrangement: (writer) => saveArrangement(writer, 'PI 26.4', '{"schema":1}'),
  // PIR-259: the team's actions of a PI.
  actions: (writer) => writeActionsFile(writer, 'PI 26.4', '{"schema":1}\n', null, 'PI Review Meeting PI 26.4: actions saved by Rita Gomez'),
  meetingTemplate: (writer) => writeTemplateBytes(writer, 'meetingTemplate', bytes, 'PI Review Meeting template'),
  packTemplate: (writer) => writeTemplateBytes(writer, 'packTemplate', bytes, 'Monthly pack template'),
}

// M08-013 (TST-S21-01): the module as loaded, before anyone sets the guard — a fresh instance of it (the query makes
// Node load the file again), never given setMeetingWriteGuard.
test('PIR-47, PIR-110, PIR-187, PCK-08: fail closed — before the guard is set, every write kind is refused for a writer with Git, a token that can write and no sample, and nothing reaches Git (TC-PIR-200)', async () => {
  const fresh = await import('../src/meetingWrites.ts?fail-closed')
  assert.notEqual(fresh.meetingWriteRefusal, meetingWriteRefusal, 'a module instance of its own')
  const gh = fakeGitHub({ files: {} })
  let sent = 0
  const fetchImpl = async (url, init = {}) => { sent += 1; return gh.fetch(url, init) }
  const writer = { config: repo, token: 't', isSample: false, readOnly: false, fetchImpl }
  for (const kind of Object.keys(writers)) assert.match(fresh.meetingWriteRefusal(writer, kind), /^Not saved: the access roles \(access\.json\) have not been read from Git storage, so nobody may save .+ Nothing was changed in Git\.$/, kind)
  await assert.rejects(fresh.writeMeetingFile(writer, path, html, 'm'), /access roles \(access\.json\) have not been read/)
  assert.throws(() => fresh.arrangementTarget(writer, 'PI 26.4'), /access roles \(access\.json\) have not been read/)
  await assert.rejects(fresh.writeTemplateBytes(writer, 'meetingTemplate', bytes, 't'), /access roles \(access\.json\) have not been read/)
  await assert.rejects(fresh.writeTemplateBytes(writer, 'packTemplate', null, 't'), /access roles \(access\.json\) have not been read/)
  assert.equal(sent, 0, 'no request at all')
  // Rights that would allow everything do not open it while the roles are not read; read without the right: refused.
  fresh.setMeetingWriteGuard(() => true, false)
  for (const kind of Object.keys(writers)) assert.match(fresh.meetingWriteRefusal(writer, kind), /have not been read/, kind)
  fresh.setMeetingWriteGuard(() => false, true)
  for (const kind of Object.keys(writers)) assert.match(fresh.meetingWriteRefusal(writer, kind), /^Not saved: only the holders of “[^”]+” may save/, kind)
  // Only the roles read and the kind's own right allow it.
  for (const [kind, right] of Object.entries(fresh.meetingWriteRights)) {
    fresh.setMeetingWriteGuard((asked) => asked === right, true)
    assert.equal(fresh.meetingWriteRefusal(writer, kind), '', `${kind} with ${right}`)
  }
})

// M08-013 (TST-S21-01, TST-S21-17): the refusals in their documented order — each condition wins over all the later ones,
// and the View-as refusal is the guard's own (not only the one of the Git layer below).
test('PIR-47, PIR-110, PIR-187, PCK-08: the meeting write guard refuses in its fixed order — no Git or no token, sample, View as, read-only token, roles not read, no right (TC-PIR-200)', (t) => {
  t.after(() => { setViewAsGuard(''); setMeetingWriteGuard(() => false, false) })
  const all = { config: repo, token: 't', isSample: false, readOnly: false }
  const steps = [
    [/^Connect Git storage first\.$/, () => ({ config: null })],
    [/^Connect Git storage first\.$/, () => ({ token: '' })],
    [/^Synthetic sample data is loaded/, () => ({ isSample: true })],
    [/^Read only while viewing as the role Team Member: nothing is saved/, () => { setViewAsGuard('the role Team Member'); return {} }],
    [/^Your Git token is read-only/, () => ({ readOnly: true })],
    [/^Not saved: the access roles \(access\.json\) have not been read/, () => { setMeetingWriteGuard(() => false, false); return {} }],
    [/^Not saved: only the holders of “/, () => { setMeetingWriteGuard(() => false, true); return {} }],
  ]
  for (const kind of Object.keys(writers)) {
    for (let first = 0; first < steps.length; first += 1) {
      // This condition and every later one at once: the first one's refusal is the answer.
      setViewAsGuard(''); setMeetingWriteGuard(() => true, true)
      let writer = { ...all }
      for (let at = steps.length - 1; at >= first; at -= 1) writer = { ...writer, ...steps[at][1]() }
      assert.match(meetingWriteRefusal(writer, kind), steps[first][0], `${kind}: step ${first}`)
    }
  }
  setViewAsGuard(''); setMeetingWriteGuard(() => true, true)
  assert.equal(meetingWriteRefusal(all, 'meeting'), '')
})

test('PIR-47, PIR-110, PIR-187, PCK-08: every meeting writer refuses — no Git, no token, sample data, View as, a read-only token, no right — before anything reaches Git (TC-PIR-200)', async (t) => {
  t.after(() => { setViewAsGuard(''); setMeetingWriteGuard(() => false, false) })
  assert.deepEqual(meetingWriteRights, { meeting: 'pireview.conduct', arrangement: 'pireview.conduct', actions: 'pireview.conduct', meetingTemplate: 'pireview.setup', packTemplate: 'pack.setup' })
  for (const [kind, write] of Object.entries(writers)) {
    const { writes, writer } = setup()
    await assert.rejects(write(writer({ config: null })), /Connect Git storage first/, `${kind}: no Git`)
    await assert.rejects(write(writer({ token: '' })), /Connect Git storage first/, `${kind}: no token`)
    await assert.rejects(write(writer({ isSample: true })), /Synthetic sample data/, `${kind}: sample`)
    // KB-190: before, the template writer saved with a read-only token (only the meeting and arrangement refused it).
    await assert.rejects(write(writer({ readOnly: true })), /read-only/, `${kind}: read-only token`)
    setViewAsGuard('the role Team Member')
    await assert.rejects(write(writer()), /Read only while viewing as the role Team Member/, `${kind}: View as`)
    setViewAsGuard('')
    // The right is checked by the writer itself, whatever the caller showed (before: only by the panel or button).
    const others = Object.values(meetingWriteRights).filter((right) => right !== meetingWriteRights[kind])
    setMeetingWriteGuard((right) => others.includes(right), true)
    await assert.rejects(write(writer()), new RegExp(`Not saved: only the holders of “[^”]+” may save`), `${kind}: without its right`)
    // Every right, but the access roles not read (a cached or failed access.json, M08-101).
    setMeetingWriteGuard(() => true, false)
    await assert.rejects(write(writer()), /access roles \(access\.json\) have not been read/, `${kind}: roles not read`)
    assert.equal(writes.length, 0, `${kind}: nothing was sent to Git`)
  }
  setMeetingWriteGuard(() => false, true)
  assert.match(meetingWriteRefusal({ config: repo, token: 't', isSample: false, readOnly: false }, 'meeting'), /PI Review Meeting: conduct/)
  assert.match(meetingWriteRefusal({ config: repo, token: 't', isSample: false, readOnly: false }, 'meetingTemplate'), /PI Review: set up the review form/)
})

test('PIR-47, PIR-110, PIR-187: with the right each writer saves only its own file — a meeting path, the PI’s arrangement, the template of its kind (TC-PIR-200)', async (t) => {
  t.after(() => setMeetingWriteGuard(() => false, false))
  const { gh, writer } = setup()
  await writers.meeting(writer())
  assert.equal(gh.read(path), html)
  await assert.rejects(writeMeetingFile(writer(), 'access.json', html, 'x'), /Not a PI Review Meeting file/)
  await assert.rejects(writeMeetingFile(writer(), 'pi-review/meetings/PI-26.4/../../access.json', html, 'x'), /Not a PI Review Meeting file/)
  assert.equal(gh.read('access.json'), null)
  await writers.arrangement(writer())
  assert.equal(gh.read(arrangementPath('PI 26.4')), '{"schema":1}')
  // The template path is fixed by its kind (no file name is passed in): only the two template files.
  assert.equal(templateFileOf('meetingTemplate'), meetingTemplateFile)
  assert.equal(templateFileOf('packTemplate'), packTemplateFile)
  const saved = await writers.meetingTemplate(writer())
  assert.equal(saved.target.path, meetingTemplateFile)
  assert.equal(gh.read(meetingTemplateFile), 'synthetic template')
  await writers.packTemplate(writer())
  assert.equal(gh.read(packTemplateFile), 'synthetic template')
  // A holder of only one right saves only its files.
  const only = setup(['pireview.setup'])
  await writers.meetingTemplate(only.writer())
  await assert.rejects(writers.packTemplate(only.writer()), /Monthly pack: setup/)
  await assert.rejects(writers.meeting(only.writer()), /PI Review Meeting: conduct/)
  assert.equal(only.writes.filter((entry) => entry.method === 'PUT').length, 1)
})

// M08-013, M08-101 (TST-S21-01, TST-S21-12): the guard as useAccess sets it. The policy cached in this browser from an
// earlier visit, or one kept after a failed read of access.json, does not open the meeting writers; only this Git
// storage's access.json, read, and the viewer's own right do. View as refuses whatever the rights.
test('PIR-47, PIR-110, PIR-187, PCK-08: useAccess opens the meeting writers only after this Git storage’s access.json was read, and only for the viewer’s own rights — not from the cached copy, not after a failed read, not in View as (TC-PIR-200)', async (t) => {
  const { useAccess } = await import('../src/useAccess.ts')
  const stored = new Map()
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) }
  t.after(() => { delete globalThis.localStorage; setViewAsGuard(''); setMeetingWriteGuard(() => false, false) })
  const lead = 'lead@example.com', policy = defaultPolicy(lead)
  // A cached policy in which the lead holds every right of the writers.
  for (const role of Object.keys(policy.roles)) policy.roles[role] = { ...policy.roles[role] }
  const allRights = Object.values(meetingWriteRights)
  const leadRole = policy.members[lead][0]
  policy.roles[leadRole] = { ...policy.roles[leadRole], actions: [...new Set([...(policy.roles[leadRole].actions ?? []), ...allRights])] }
  const text = serializeAccess(policy)
  assert.deepEqual(allRights.map((right) => rightsFor(policy, lead).actions.has(right)), [true, true, true, true, true], 'the lead holds every right in the policy')
  stored.set('demand-planning-access-v1', text); stored.set('demand-planning-access-scope-v1', 'example/storage@main:access.json')
  const writer = { config: repo, token: 't', isSample: false, readOnly: false }
  const refusals = () => Object.fromEntries(Object.keys(writers).map((kind) => [kind, meetingWriteRefusal(writer, kind)]))
  const none = /^Not saved: the access roles \(access\.json\) have not been read/
  const mount = (readAccess, { email = lead, scope = 'example/storage@main:access.json', viewAs = null } = {}) => {
    const git = { accessScope: scope, readAccess, status: 'idle', writeAccess: async () => ({ sha: 'x' }), accessPath: 'access.json', accessHistory: '' }
    return renderHook(() => useAccess(git, { isSample: false, creatorEmail: email }, viewAs))
  }

  // The cached copy only: before the read, and while the read fails — the page still shows the cached rights.
  let reads = 0
  const failing = mount(async () => { reads += 1; throw new Error('Git storage is not reachable.') })
  for (const [kind, why] of Object.entries(refusals())) assert.match(why, none, `${kind}: before the read`)
  await failing.settle()
  assert.equal(reads, 1)
  assert.equal(failing.result.error, 'Git storage is not reachable.')
  assert.equal(failing.result.can('pireview.conduct'), true, 'the cached rights are still shown')
  for (const [kind, why] of Object.entries(refusals())) assert.match(why, none, `${kind}: after a failed read`)

  // Git storage not connected here (no scope): the cached copy applies to the page, never to the writers.
  const offline = mount(async () => { throw new Error('not called') }, { scope: '' })
  await offline.settle()
  for (const [kind, why] of Object.entries(refusals())) assert.match(why, none, `${kind}: no Git storage`)

  // No access.json in Git (bootstrap): nobody may.
  const empty = mount(async () => ({ text: null, sha: null }))
  await empty.settle()
  assert.equal(empty.result.bootstrap, true)
  for (const [kind, why] of Object.entries(refusals())) assert.match(why, none, `${kind}: no access.json`)

  // Read: the lead may save every file; a Team Member (the default role) only what that role holds.
  const read = mount(async () => ({ text, sha: 'abc' }))
  await read.settle()
  assert.deepEqual(refusals(), { meeting: '', arrangement: '', actions: '', meetingTemplate: '', packTemplate: '' })
  const member = mount(async () => ({ text, sha: 'abc' }), { email: 'someone@example.com' })
  await member.settle()
  for (const [kind, why] of Object.entries(refusals())) {
    if (rightsFor(policy, 'someone@example.com').actions.has(meetingWriteRights[kind])) assert.equal(why, '', kind)
    else assert.match(why, /^Not saved: only the holders of “/, `${kind}: without the right`)
  }

  // View as the lead's own role (all rights): refused, the View-as reason.
  const viewing = mount(async () => ({ text, sha: 'abc' }), { viewAs: { kind: 'role', role: leadRole } })
  await viewing.settle()
  assert.equal(viewing.result.viewingAs?.kind, 'role', 'View as is on')
  for (const [kind, why] of Object.entries(refusals())) assert.match(why, /^Read only while viewing as the role /, `${kind}: View as`)
})

// M08-013: the writers Git storage gives the pages (useGitMeetings) go through the guard — run for real with a stubbed
// network: refused with nothing sent while the guard refuses, written to their own file once it allows.
test('PIR-47, PIR-110, PIR-187, PCK-08: Git storage’s meeting, arrangement and template writers (useGitMeetings) call the guard — refused with no request while it refuses, saved once it allows (TC-PIR-200)', async (t) => {
  const { useGitMeetings } = await import('../src/useGitMeetings.ts')
  const gh = fakeGitHub({ files: {} })
  const sent = [], queuedTexts = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url, init = {}) => { sent.push(init.method ?? 'GET'); return gh.fetch(String(url), init) }
  t.after(() => { globalThis.fetch = realFetch; setViewAsGuard(''); setMeetingWriteGuard(() => false, false) })
  const queueText = async (target) => { queuedTexts.push(target.path); return { sha: 'x', commitUrl: '' } }
  const queue = { current: { enqueue: (_path, _at, run) => run() } }
  const mount = (extra = {}) => renderHook(() => useGitMeetings({ isSample: false, config: repo, token: 't', readOnly: false, trackRead: async () => ({ text: null, sha: null }), queueText, queue, queued: { current: new Set() }, ...extra })).result
  const calls = (api) => ({
    meeting: () => api.writeMeeting(path, html, 'PI Review Meeting — PI 26.4'),
    arrangement: () => api.writeMeetingArrangement('PI 26.4', '{"schema":1}', 'arrangement', null),
    // PIR-259 (TC-PIR-363): the team's actions of a PI, through the same guard.
    actions: () => api.writeMeetingActions('PI 26.4', '{"schema":1}\n', null, 'PI Review Meeting PI 26.4: actions saved by Rita Gomez'),
    meetingTemplate: () => api.writeMeetingTemplate(bytes, 'PI Review Meeting template'),
    packTemplate: () => api.writePackTemplate(bytes, 'Monthly pack template'),
  })
  const api = mount()
  const refusedWith = [
    [/access roles \(access\.json\) have not been read/, () => setMeetingWriteGuard(() => true, false)],
    [/Not saved: only the holders of “/, () => setMeetingWriteGuard(() => false, true)],
    [/Read only while viewing as the role Team Member/, () => { setMeetingWriteGuard(() => true, true); setViewAsGuard('the role Team Member') }],
  ]
  for (const [reason, arrange] of refusedWith) {
    arrange()
    for (const [kind, call] of Object.entries(calls(api))) await assert.rejects(async () => call(), reason, `${kind}: ${reason}`)
    setViewAsGuard('')
  }
  for (const [kind, call] of Object.entries(calls(mount({ readOnly: true })))) { setMeetingWriteGuard(() => true, true); await assert.rejects(async () => call(), /read-only/, `${kind}: read-only token`) }
  for (const [kind, call] of Object.entries(calls(mount({ isSample: true })))) await assert.rejects(async () => call(), /Synthetic sample data/, `${kind}: sample`)
  assert.deepEqual(sent, [], 'no request while the guard refuses')
  assert.deepEqual(queuedTexts, [], 'no arrangement queued while the guard refuses')
  // Allowed: each to its own file.
  setMeetingWriteGuard((right) => Object.values(meetingWriteRights).includes(right), true)
  const allowed = calls(api)
  await allowed.meeting()
  assert.equal(gh.read(path), html)
  await allowed.arrangement()
  assert.deepEqual(queuedTexts, [arrangementPath('PI 26.4')])
  await allowed.actions()
  assert.equal(gh.read('pi-review-testing/PI-26.4.json'), '{"schema":1}\n')
  await allowed.meetingTemplate()
  assert.equal(gh.read(meetingTemplateFile), 'synthetic template')
  await allowed.packTemplate()
  assert.equal(gh.read(packTemplateFile), 'synthetic template')
})
