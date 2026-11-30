import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeBase64, encodeBase64, GitConflictError, historyUrl, parsePlanning, planningData, readPlanningFile, serializePlanning, validateGitConfig, defaultGitRepository, writePlanningFile, loadGitConfig, saveGitConfig, movedRepositoryTarget } from '../src/gitStorage.ts'

const config = { owner: 'acme', repo: 'demand-planning-data', branch: 'main', path: 'planning-data.json' }
const state = { baselineRules: [{ stream: 'CP', types: {}, items: [{ label: 'Documents', hoursPerUnit: 2, baseUnits: 14, driver: 'assets', unitsPerDriver: 11 }] }], releaseScopes: [{ release: 'CP | Care Pathways | v3.1', stream: 'CP', history: [{ at: '2026-10-01T10:00:00Z', drivers: { assets: 10 }, reason: 'Initial' }] }], resourceProfiles: { 'Zoë Müller': { region: 'Netherlands', role: 'QE' }, 'Arjun Rao': { region: 'India', role: 'Lead', peopleManager: true } } }
const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

test('config validation and browser persistence', () => {
  assert.deepEqual(validateGitConfig({ owner: ' acme ', repo: 'demand-planning-data.git', branch: '', path: '/planning-data.json' }), config)
  assert.throws(() => validateGitConfig({ owner: '', repo: 'x' }), /owner/)
  assert.throws(() => validateGitConfig({ owner: 'a', repo: 'b', path: '../secrets.json' }), /path/)
  assert.throws(() => validateGitConfig({ owner: 'a', repo: 'b', path: 'data.txt' }), /\.json/)
  const store = new Map(); const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }
  saveGitConfig(config, storage); assert.deepEqual(loadGitConfig(storage), config)
  assert.equal(historyUrl(config), 'https://github.com/acme/demand-planning-data/commits/main/planning-data.json')
})

test('planning data serialises stably and round-trips, including non-ASCII names', () => {
  const data = planningData(state)
  assert.deepEqual(Object.keys(data.resourceProfiles), ['Arjun Rao', 'Zoë Müller'], 'profiles sorted for clean diffs')
  const text = serializePlanning(data)
  assert.deepEqual(parsePlanning(text), data)
  assert.equal(serializePlanning(planningData(parsePlanning(text))), text, 'loading then saving does not change the file')
  assert.equal(decodeBase64(encodeBase64(text)), text)
  assert.throws(() => parsePlanning('{'), /not valid JSON/)
  assert.throws(() => parsePlanning('{"schema":2}'), /schema 1/)
})

test('read: existing file, missing file in an accessible repo, inaccessible repo', async () => {
  const text = serializePlanning(planningData(state))
  const ok = await readPlanningFile(config, 't', async (url, init) => {
    assert.equal(url, 'https://api.github.com/repos/acme/demand-planning-data/contents/planning-data.json?ref=main')
    assert.equal(init.headers.Authorization, 'Bearer t')
    return response(200, { type: 'file', encoding: 'base64', sha: 'abc', content: encodeBase64(text).replace(/(.{60})/g, '$1\n') })
  })
  assert.equal(ok.sha, 'abc'); assert.deepEqual(ok.data, planningData(state))
  const missing = await readPlanningFile(config, 't', async (url) => url.includes('/contents/') ? response(404, {}) : response(200, { name: 'main' }))
  assert.deepEqual(missing, { data: null, sha: null })
  // Another token (the probe's answer is kept per repository, branch and token: GIT-25).
  await assert.rejects(readPlanningFile(config, 't2', async () => response(404, {})), /not found, or the token cannot access it/)
  await assert.rejects(readPlanningFile(config, 'bad', async () => response(401, {})), /rejected the token/)
})

test('write: one commit with the loaded sha; a concurrent change is a conflict', async () => {
  const data = planningData(state)
  let sent
  const result = await writePlanningFile(config, 't', data, 'abc', 'CP v3.1: 2 assets scoped in', async (url, init) => { sent = { url, init, body: JSON.parse(init.body) }; return response(200, { content: { sha: 'def' }, commit: { html_url: 'https://github.com/acme/demand-planning-data/commit/123' } }) })
  assert.equal(sent.init.method, 'PUT')
  assert.deepEqual([sent.body.message, sent.body.sha, sent.body.branch], ['CP v3.1: 2 assets scoped in', 'abc', 'main'])
  assert.equal(decodeBase64(sent.body.content), serializePlanning(data))
  assert.deepEqual(result, { sha: 'def', commitUrl: 'https://github.com/acme/demand-planning-data/commit/123' })
  const created = await writePlanningFile(config, 't', data, null, '', async (_url, init) => { sent = JSON.parse(init.body); return response(201, { content: { sha: 'new' } }) })
  assert.equal('sha' in sent, false, 'creating the file sends no sha'); assert.equal(sent.message, 'Update planning data'); assert.equal(created.sha, 'new')
  await assert.rejects(writePlanningFile(config, 't', data, 'old', 'x', async () => response(409, {})), GitConflictError)
})

import { canWrite } from '../src/gitStorage.ts'
test('write check: read-only tokens are told apart without writing anything', async () => {
  const config = { owner: 'o', repo: 'r', branch: 'main', path: 'planning-data.json' }
  const run = async (push, probeStatus) => {
    const calls = []
    const result = await canWrite(config, 't', async (url, init = {}) => {
      calls.push([init.method ?? 'GET', url, init.body])
      return url.endsWith('/repos/o/r') ? Response.json({ permissions: { push } }) : new Response('{}', { status: probeStatus })
    })
    return { result, calls }
  }
  const noPush = await run(false, 422)
  assert.equal(noPush.result, false, 'no write permission on the repository')
  assert.equal(noPush.calls.length, 1, 'no probe needed')
  const fineGrainedReadOnly = await run(true, 403)
  assert.equal(fineGrainedReadOnly.result, false, 'the user may write, but this token may not')
  assert.deepEqual(fineGrainedReadOnly.calls[1], ['PUT', 'https://api.github.com/repos/o/r/contents/.demand-planning-write-check', '{}'], 'the probe carries no content, so nothing can be written')
  assert.equal((await run(true, 422)).result, true, 'an incomplete write is rejected only after the token is allowed to write')
  assert.equal((await run(true, 500)).result, null, 'unknown')
  assert.equal(await canWrite(config, 't', async () => new Response('', { status: 401 })), null)
})

import { deleteFile } from '../src/gitStorage.ts'
test('delete: the file as it is now, one commit; a missing file is not an error', async () => {
  const calls = []
  const target = { ...config, path: 'azure-data/tw.json' }
  const done = await deleteFile(target, 't', 'Remove data of replaced connection', async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined })
    return init.method === 'DELETE' ? response(200, {}) : response(200, { sha: 'cur' })
  })
  assert.equal(done, true)
  assert.deepEqual(calls.map((call) => call.method), ['GET', 'DELETE'])
  assert.match(calls[1].url, /\/contents\/azure-data\/tw\.json$/)
  assert.deepEqual(calls[1].body, { message: 'Remove data of replaced connection', sha: 'cur', branch: 'main' })
  assert.equal(await deleteFile(target, 't', 'x', async () => response(404, {})), false)
  await assert.rejects(deleteFile(target, 't', 'x', async (_url, init = {}) => init.method === 'DELETE' ? response(403, {}) : response(200, { sha: 'cur' })), /refused to delete/)
})

test('TC-CAP-36: monthly Team Capacity deductions round-trip through the shared planning file independently of Old Calculation', () => {
  const standardHours = [{ label: 'Standard hours', hours: 32 }]
  const roundTrip = (teamCapacityDeductions) => parsePlanning(serializePlanning(planningData({
    ...state, capacitySettings: { standardHours, teamCapacityDeductions },
  }))).capacitySettings
  const saved = roundTrip({ travel: '2.25', breaks: 4.5, meetings: 8 })
  assert.deepEqual(saved.teamCapacityDeductions, { travel: 2.25, breaks: 4.5, meetings: 8 })
  assert.deepEqual(saved.standardHours, standardHours)
  assert.deepEqual(roundTrip({ travel: -1, breaks: true, meetings: 3 }).teamCapacityDeductions, { travel: 0, breaks: 0, meetings: 3 })
  for (const deductions of [undefined, { travel: 0, breaks: 0, meetings: 0 }, { travel: 'broken', meetings: Infinity }]) {
    assert.equal('teamCapacityDeductions' in roundTrip(deductions), false)
    assert.deepEqual(roundTrip(deductions).standardHours, standardHours)
  }
})

test('capacity settings, holidays and common activities travel in the Git planning file', () => {
  const capacitySettings = { absenceEpicId: 37778, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, sharedTime: [{ id: 900, kind: 'activity', scope: 'everyone', label: 'PI Planning' }, { id: 60, kind: 'holiday', scope: 'India' }] }
  const data = planningData({ ...state, capacitySettings })
  assert.deepEqual(data.capacitySettings.sharedTime.map((rule) => rule.id), [60, 900], 'mappings sorted by ID for clean diffs')
  const text = serializePlanning(data)
  assert.deepEqual(parsePlanning(text), data)
  assert.equal(serializePlanning(planningData(parsePlanning(text))), text, 'loading then saving does not change the file')
  const old = serializePlanning(planningData(state))
  assert.equal('capacitySettings' in parsePlanning(old), false, 'an older file without capacity settings leaves this browser\'s settings alone')
  assert.notEqual(serializePlanning(planningData({ ...state, capacitySettings })), old, 'a local mapping makes the data differ from an older file, so Save to Git is offered')
  assert.deepEqual(parsePlanning(serializePlanning({ ...data, capacitySettings: { ...capacitySettings, sharedTime: [{ id: 'x', kind: 'party', scope: 'Mars' }] } })).capacitySettings.sharedTime, undefined, 'invalid mappings in the file are dropped')
})

test('GIT-24: a connection to the old data repository points to the new one, keeping its branch and data file; any other connection does not (TC-GIT-16)', () => {
  assert.deepEqual(movedRepositoryTarget({ owner: 'ponkritz', repo: 'DemandPlanningStorage', branch: 'main', path: 'planning-data.json' }), { owner: 'philips-internal', repo: 'InD_DemandPlanningStorage', branch: 'main', path: 'planning-data.json' })
  assert.deepEqual(movedRepositoryTarget({ owner: 'PonKritz', repo: 'demandplanningstorage', branch: 'test', path: 'data/planning-data.json' }), { owner: 'philips-internal', repo: 'InD_DemandPlanningStorage', branch: 'test', path: 'data/planning-data.json' }, 'GitHub names are not case-sensitive')
  assert.equal(movedRepositoryTarget({ owner: 'philips-internal', repo: 'InD_DemandPlanningStorage', branch: 'main', path: 'planning-data.json' }), null)
  assert.equal(movedRepositoryTarget({ owner: 'ponkritz', repo: 'DemandPlanning', branch: 'main', path: 'planning-data.json' }), null, 'another repository of the same owner')
  assert.equal(movedRepositoryTarget({ owner: 'acme', repo: 'DemandPlanningStorage', branch: 'main', path: 'planning-data.json' }), null, 'the same name under another owner')
  assert.equal(movedRepositoryTarget(null), null)
})

test('the default data repository is a valid config: philips-internal/InD_DemandPlanningStorage, main, planning-data.json (GIT-13)', () => {
  assert.deepEqual(validateGitConfig(defaultGitRepository), { owner: 'philips-internal', repo: 'InD_DemandPlanningStorage', branch: 'main', path: 'planning-data.json' })
})

test('GIT-14: Table defaults and the release-source settings are shared in the planning file; an older file leaves them alone', () => {
  const state = { baselineRules: [], releaseScopes: [], resourceProfiles: {}, tableDefaults: { defaultDensity: 'compact', exportFormats: ['csv'], bogus: 1 }, releaseSourceSettings: { matchThreshold: 70, approvalDateField: 'Custom.Approved', streamSegment: 2 } }
  const text = serializePlanning(planningData(state))
  const back = parsePlanning(text)
  assert.equal(back.tableDefaults.defaultDensity, 'compact')
  assert.deepEqual(back.tableDefaults.exportFormats, ['csv'])
  assert.equal('bogus' in back.tableDefaults, false, 'unknown values dropped')
  assert.deepEqual(back.releaseSourceSettings, { approvalDateField: 'Custom.Approved', matchThreshold: 70 }, 'only the settings in use')
  assert.equal(serializePlanning(planningData(back)), text, 'loading then saving does not change the file')
  const old = parsePlanning(serializePlanning(planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: {} })))
  assert.equal('tableDefaults' in old, false); assert.equal('releaseSourceSettings' in old, false)
  assert.equal('releaseSourceSettings' in parsePlanning(serializePlanning(planningData({ ...state, releaseSourceSettings: { matchThreshold: 500 } }))), false, 'an invalid threshold is not shared')
})

test('GIT-16: loading from Git asks first only when there are unsaved changes, and names what is replaced', async () => {
  const { confirmReplace, replaceUnsavedText } = await import('../src/gitStorage.ts')
  const asked = []
  const yes = (text) => { asked.push(text); return true }
  const no = (text) => { asked.push(text); return false }
  assert.equal(confirmReplace(false, false, no), true, 'nothing unsaved: loads without asking')
  assert.equal(asked.length, 0)
  assert.equal(confirmReplace(true, false, no), false, 'unsaved and declined: nothing is loaded')
  assert.equal(confirmReplace(true, false, yes), true, 'unsaved and confirmed: loads')
  assert.match(asked[0], /not saved to Git yet \(baselines, release scope, the region \/ role mapping, the capacity settings/)
  assert.match(asked[0], /replaces them with the copy in Git, and they are lost/)
  assert.doesNotMatch(asked[0], /Someone else saved/)
  assert.match(replaceUnsavedText(true), /^Someone else saved the planning data in Git after you started editing\./, 'a save conflict says why')
})

import { listEntries, listFolder, readBinaryFile, readRawFile, readTextAt, readTextFile, fileSha } from '../src/gitStorage.ts'
// GIT-25 (KB-92): GitHub answers 404 for a missing file and for a repository the token cannot see. Each case uses its own
// repository, as the probe's answer is kept for the session.
const probeFetch = (branchStatus, calls = []) => async (url) => { calls.push(url); return url.includes('/branches/') || /\/commits\/[0-9a-f]{40}$/.test(url) ? response(branchStatus, { name: 'main' }) : response(404, { message: 'Not Found' }) }
test('GIT-25: a 404 from a repository the token cannot read is an error, never a missing file — every reader (TC-GIT-18)', async () => {
  const locked = { owner: 'acme', repo: 'moved-data-locked', branch: 'main', path: 'custom-streams.json' }
  const fetchImpl = probeFetch(404)
  const unreadable = /Repository acme\/moved-data-locked or branch main was not found, or the token cannot access it/
  await assert.rejects(readTextFile(locked, 't', fetchImpl), unreadable)
  await assert.rejects(readTextFile({ ...locked, path: 'access.json' }, 't', fetchImpl), unreadable)
  await assert.rejects(readRawFile({ ...locked, path: 'windchill/a.json' }, 't', fetchImpl), unreadable)
  await assert.rejects(readBinaryFile({ ...locked, path: 'pack.pptx' }, 't', fetchImpl), unreadable)
  await assert.rejects(listFolder({ ...locked, path: 'windchill' }, 't', fetchImpl), unreadable)
  await assert.rejects(listEntries({ ...locked, path: 'on-demand' }, 't', fetchImpl), unreadable)
  await assert.rejects(fileSha({ ...locked, path: 'azure-views.json' }, 't', fetchImpl), unreadable)
  await assert.rejects(readTextAt(locked, 't', 'a'.repeat(40), fetchImpl), /moved-data-locked or branch a{40} was not found, or the token cannot access it/)
  // A token GitHub refuses (401) is reported as such, not as a missing file.
  await assert.rejects(readTextFile({ ...locked, repo: 'moved-data-401' }, 't', async (url) => url.includes('/branches/') ? response(401, {}) : response(404, {})), /rejected the token/)
})
test('GIT-25: a 404 in a readable repository is a missing file; the repository is probed once and the answer reused (TC-GIT-18)', async () => {
  const open = { owner: 'acme', repo: 'moved-data-open', branch: 'main', path: 'custom-streams.json' }
  const calls = []
  const fetchImpl = probeFetch(200, calls)
  const reads = await Promise.all([readTextFile(open, 't', fetchImpl), readTextFile({ ...open, path: 'access.json' }, 't', fetchImpl), readRawFile({ ...open, path: 'w.json' }, 't', fetchImpl), listFolder({ ...open, path: 'windchill' }, 't', fetchImpl), fileSha({ ...open, path: 'azure-views.json' }, 't', fetchImpl)])
  assert.deepEqual(reads, [{ text: null, sha: null }, { text: null, sha: null }, null, [], null])
  assert.deepEqual(await readTextFile({ ...open, path: 'azure-views-reset.json' }, 't', fetchImpl), { text: null, sha: null })
  assert.equal(calls.filter((url) => url.includes('/branches/')).length, 1, 'one probe for six reads, also when they run side by side')
  assert.equal(calls.find((url) => url.includes('/branches/')), 'https://api.github.com/repos/acme/moved-data-open/branches/main')
  // Another token has its own answer.
  await readTextFile(open, 'other', fetchImpl)
  assert.equal(calls.filter((url) => url.includes('/branches/')).length, 2)
  // A file read (200) shows the repository readable: a later 404 needs no probe.
  const seen = { owner: 'acme', repo: 'moved-data-seen', branch: 'main', path: 'access.json' }
  const later = []
  await readTextFile(seen, 't', async () => response(200, { type: 'file', encoding: 'base64', content: encodeBase64('{}'), sha: 'a1' }))
  assert.deepEqual(await readTextFile({ ...seen, path: 'missing.json' }, 't', probeFetch(200, later)), { text: null, sha: null })
  assert.equal(later.filter((url) => url.includes('/branches/')).length, 0)
})

test('AR-008: a shared file above 1 MB (encoding "none") is read raw by its version id, and a queued save of it works (TC-GIT-35, TC-GIT-36)', async () => {
  const { fakeGitHub } = await import('../e2e/fakeGitHub.mjs')
  const { readTextFile, readTextAt } = await import('../src/gitStorage.ts')
  const { writeQueuedText, mergeHistoryText } = await import('../src/gitSaveQueue.ts')
  const rows = Array.from({ length: 9000 }, (_, index) => ({ id: `r${index}`, person: 'Synthetic Person', month: '2026-01', hours: index % 40, note: 'x'.repeat(80) }))
  const big = `${JSON.stringify({ schema: 1, rows }, null, 2)}\n`
  assert.ok(big.length > 1024 * 1024, 'above 1 MB')
  const github = fakeGitHub({ owner: 'example', repo: 'storage', files: { 'team/history-hours.json': big, 'team/planning-data.json': serializePlanning(planningData(state)) } })
  const target = { owner: 'example', repo: 'storage', branch: 'main', path: 'team/history-hours.json' }
  const contents = await (await github.fetch('https://api.github.com/repos/example/storage/contents/team/history-hours.json?ref=main')).json()
  assert.equal(contents.encoding, 'none', 'the fake answers as GitHub does above 1 MB'); assert.equal(contents.content, '')
  const read = await readTextFile(target, 'token', github.fetch)
  assert.equal(read.text, big, 'the whole text'); assert.equal(read.sha, contents.sha, 'with its version id')
  assert.ok(github.calls.includes(`GET /repos/example/storage/git/blobs/${contents.sha}`), 'read as the blob of that version')
  // A version read (History) and the planning file read the same way.
  const head = github.heads.main
  assert.equal(await readTextAt(target, 'token', head, github.fetch), big)
  // The queued save (history import): reads the large file first, merges and commits it.
  const change = JSON.parse(big); change.rows.push({ id: 'new', person: 'Synthetic Person', month: '2026-02', hours: 3, note: '' })
  const text = `${JSON.stringify(change, null, 2)}\n`
  const saved = await writeQueuedText(target, 'token', { text, base: big, at: '2026-11-26T10:00:00Z', message: 'Import history', merge: mergeHistoryText }, github.fetch)
  assert.equal(saved.unchanged, false); assert.equal(github.read('team/history-hours.json'), text, 'saved in Git')
  assert.equal((await readTextFile(target, 'token', github.fetch)).text, text, 'and read back above 1 MB')
})

test('AR-008: the planning data file above 1 MB is read too (TC-GIT-37)', async () => {
  const { fakeGitHub } = await import('../e2e/fakeGitHub.mjs')
  const github = fakeGitHub({ owner: 'example', repo: 'storage', files: { 'planning-data.json': serializePlanning(planningData(state)) }, largeAbove: 100 })
  const read = await readPlanningFile({ owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }, 'token', github.fetch)
  assert.ok(read.sha && read.data, 'read raw by its version id when the JSON form has no content')
  assert.deepEqual(read.data.resourceProfiles, planningData(state).resourceProfiles)
})

// SE-10: settings removed for everyone are not kept here and written back.
test('GIT-14: loading a planning file without release-source settings clears this browser’s, so a later save does not bring them back (TC-GIT-38)', async () => {
  const { applyPlanningData } = await import('../src/gitStorage.ts')
  const here = { ...state, capacitySettings: { hoursPerDay: 7 }, tableDefaults: { density: 'compact' }, releaseSourceSettings: { matchThreshold: 70, featureEpics: { DP: [12] } } }
  const file = parsePlanning(serializePlanning(planningData({ ...state, releaseSourceSettings: {} })))
  assert.equal('releaseSourceSettings' in file, false, 'every stream setting cleared: the key is left out of the file (format unchanged)')
  const loaded = applyPlanningData({ ...here }, file)
  assert.equal(loaded.releaseSourceSettings, undefined, 'the file has none: none here either')
  assert.equal('releaseSourceSettings' in planningData(loaded), false, 'the next save writes none')
  assert.deepEqual(loaded.capacitySettings, here.capacitySettings, 'an older file without capacity settings leaves this browser’s alone, as before')
  assert.deepEqual(loaded.tableDefaults, here.tableDefaults, 'Table defaults too')
  const shared = parsePlanning(serializePlanning(planningData({ ...state, releaseSourceSettings: { matchThreshold: 90 } })))
  assert.deepEqual(applyPlanningData({ ...here }, shared).releaseSourceSettings, { matchThreshold: 90 }, 'the file’s settings replace this browser’s')
})
