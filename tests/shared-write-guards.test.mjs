import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { applyUpdate, changesPlanning } from '../src/storeUpdate.ts'
import { seedState } from '../src/seed.ts'
import { planningData } from '../src/gitStorage.ts'
import { GitQueueError, mergeHistoryText, mergeViewsBackupText, mergeViewsDefaultsText, writeQueuedText } from '../src/gitSaveQueue.ts'
import { assertCanImportWindchill, mayImportWindchill, setWindchillGuard } from '../src/accessSave.ts'
const { readHosts, windchillHostGate } = createRequire(import.meta.url)('../electron/windchill-hosts.cjs')

// Synthetic data only.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const after = (change) => applyUpdate(seedState, (draft) => { change(draft); return draft })

test('CON-265: a change of any part of the shared planning data is recognised, any other change is not (TC-CON-171)', () => {
  const changes = {
    baselineRules: (draft) => { draft.baselineRules = [...(draft.baselineRules ?? []), { id: 'x' }] }, releaseScopes: (draft) => { draft.releaseScopes = [...(draft.releaseScopes ?? []), { id: 'x' }] },
    resourceProfiles: (draft) => { draft.resourceProfiles = { Ann: { region: 'NL' } } }, capacitySettings: (draft) => { draft.capacitySettings = { monthLocks: { '2026-12': { planLocked: true } } } },
    setupLinks: (draft) => { draft.setupLinks = { guide: 'x' } }, tableDefaults: (draft) => { draft.tableDefaults = { zebra: true } }, releaseSourceSettings: (draft) => { draft.releaseSourceSettings = { matchThreshold: 0.5 } },
  }
  for (const [key, change] of Object.entries(changes)) assert.equal(changesPlanning(seedState, after(change)), true, key)
  assert.equal(changesPlanning(seedState, after((draft) => { draft.audits.unshift({ id: 'a' }); draft.azureSources = [] })), false, 'an audit row or a fetched view is no planning data')
  // Every part Save to Git writes is one of the parts checked.
  const written = Object.keys(planningData({ ...seedState, setupLinks: {}, capacitySettings: {}, tableDefaults: {}, releaseSourceSettings: { matchThreshold: 0.5 } })).filter((key) => key !== 'schema')
  assert.deepEqual(written.filter((key) => !Object.hasOwn(changes, key)), [])
})

test('CON-265: the store refuses such a change, Reset and Restore while View as is on; only a load from Git and the sample pass (TC-CON-171)', () => {
  const store = read('src/store.ts')
  assert.match(store, /if \(loaded \|\| !viewingAs\(\) \|\| !changesPlanning\(current, next\)\) return next/)
  assert.match(store, /function reset\(\) \{\n {4}if \(viewingAs\(\)\) \{ refused\(\); return \}/)
  assert.match(store, /function restoreBackup\(value: unknown\) \{\n {4}if \(viewingAs\(\)\) throw/)
  assert.equal(read('src/useGitPlanning.ts').match(/, true\)\n/g)?.length >= 1, true)
})

test('CON-266: the clean-up and every write of the shared connections check the stream mapping right first (TC-CON-172)', () => {
  const views = read('src/useGitViews.ts')
  const body = (name) => views.slice(views.indexOf(`async function ${name}(`), views.indexOf('\n  }\n', views.indexOf(`async function ${name}(`)))
  for (const [name, firstWrite] of [['writeViews', 'trackWrite('], ['resetViews', 'writeTextFile(']]) {
    const text = body(name), check = text.indexOf('assertCanManageStreams()')
    assert.ok(check > 0 && check < text.indexOf(firstWrite), `${name}: the check comes before the first write`)
  }
})

test('CON-267: importing, setting up, saving and deleting a Windchill export need the right; fail closed (TC-CON-173)', () => {
  assert.equal(mayImportWindchill(), false, 'nobody until the roles are loaded')
  assert.throws(assertCanImportWindchill, /only people with “Import Windchill exports”/)
  setWindchillGuard(true); assert.doesNotThrow(assertCanImportWindchill)
  setWindchillGuard(false); assert.throws(assertCanImportWindchill)
  const access = read('src/useAccess.ts')
  assert.match(access, /const windchillAllowed = !active && rights\.actions\.has\('windchill\.import'\)/)
})

test('CON-268: the desktop app asks once before a Windchill host gets the Windows sign-in, and remembers only an Allow (TC-CON-174)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'windchill-hosts-'))
  try {
    const asked = []
    let answer = false
    const allow = windchillHostGate(() => dir, async (host) => { asked.push(host); return answer })
    await assert.rejects(allow(new URL('https://plm.example.com/Windchill/')), /plm\.example\.com is not allowed as the Windchill host of this computer, so nothing was sent to it/)
    assert.deepEqual(readHosts(dir), [], 'a refusal is not remembered')
    answer = true
    await Promise.all([allow(new URL('https://PLM.example.com/Windchill/')), allow(new URL('https://plm.example.com/Windchill/'))])
    assert.deepEqual(asked, ['plm.example.com', 'plm.example.com'], 'two requests at once ask one question')
    await allow(new URL('https://plm.example.com/Windchill/'))
    assert.equal(asked.length, 2, 'not asked again')
    await allow(new URL('https://other.example.com/Windchill/'))
    assert.deepEqual(asked.slice(2), ['other.example.com'], 'another host is asked for')
    assert.deepEqual(readHosts(dir), ['other.example.com', 'plm.example.com'])
    writeFileSync(join(dir, 'windchill-hosts.json'), '{broken')
    assert.deepEqual(readHosts(dir), [], 'an unreadable list allows nothing')
  } finally { rmSync(dir, { recursive: true, force: true }) }
  const main = read('electron/main.cjs')
  assert.ok(main.indexOf('await allowWindchillHost(url)') < main.indexOf('allowNTLMCredentialsForDomains(url.hostname)'), 'asked before single sign-on is enabled')
  assert.equal(main.match(/await windchillFetch\(event, request\)/g)?.length, 3, 'test, search and sign-in all ask')
})

const config = { owner: 'acme', repo: 'data', branch: 'main', path: 'setup/history-hours.json' }
const history = JSON.stringify({ schema: 1, kind: 'history-hours', cutoff: '2026-10', rows: [] })
test('GIT-70: a file in Git that cannot be read, is of another kind or has a newer schema is never written over (TC-GIT-65)', async () => {
  for (const [name, merge, mine] of [['history', mergeHistoryText, history], ['default views', mergeViewsDefaultsText, JSON.stringify({ schema: 1, kind: 'personal-views', sections: {} })], ['backup', mergeViewsBackupText, JSON.stringify({ schema: 1, kind: 'azure-views', views: [] })]]) {
    const value = JSON.parse(mine)
    for (const theirs of ['{broken', '[]', JSON.stringify({ ...value, schema: 2, rows: [], views: [] }), JSON.stringify({ ...value, kind: 'something-else', rows: [], views: [] })]) assert.throws(() => merge(null, mine, theirs, true), GitQueueError, `${name}: ${theirs}`)
    assert.equal(merge(null, mine, ' \n', true), mine, `${name}: an empty file has nothing to lose`)
  }
  // The whole save: nothing is written, and the message names the file.
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    calls.push(init.method ?? 'GET')
    const body = String(url).includes('/commits') ? [] : { type: 'file', encoding: 'base64', sha: 's1', content: Buffer.from('{"rows": "moved"}').toString('base64') }
    return { ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }
  }
  await assert.rejects(writeQueuedText(config, 't', { text: history, base: null, at: '2026-12-27T10:00:00Z', message: 'Historical hours', merge: mergeHistoryText }, fetchImpl), (error) => error instanceof GitQueueError && /^Not saved: setup\/history-hours\.json in Git cannot be read by this version of the app, so it was not written over\. Your change is kept here\./.test(error.message))
  assert.equal(calls.some((method) => method !== 'GET'), false, 'nothing is written')
})
