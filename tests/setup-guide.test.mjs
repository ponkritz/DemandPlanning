import test from 'node:test'
import assert from 'node:assert/strict'
import { requiredOpen, setupSteps } from '../src/setupGuide.ts'

const streams = (ready) => ['DP', 'CP', 'IOCC', 'Content', 'Tool Validations'].map((name, index) => ({ name, connected: index < ready }))
const base = { gitConnected: false, gitReadOnly: false, timeWriting: false, email: '', pat: false, fetched: false, sample: false, canManage: false, streams: streams(0) }
const states = (facts) => Object.fromEntries(setupSteps(facts).map((step) => [step.id, step.state]))

test('a first-time user: Git first, then the connection and token, then the email (read from the token), then Fetch', () => {
  assert.deepEqual(states(base), { git: 'todo', pat: 'todo', email: 'blocked', fetch: 'blocked', region: 'blocked', streams: 'blocked' })
  assert.equal(requiredOpen(setupSteps(base)), 4)
  assert.deepEqual(setupSteps(base).filter((step) => step.required).map((step) => step.id), ['git', 'pat', 'email', 'fetch'])
  // NAV-39: the email step offers Detect from my token next to typing it; the PAT field only with a Time Writing connection.
  const email = setupSteps({ ...base, timeWriting: true, pat: true }).find((step) => step.id === 'email')
  assert.deepEqual([email.state, email.input, email.action], ['todo', 'email', 'detect-email'])
  assert.equal(setupSteps(base).find((step) => step.id === 'pat').input, undefined)
  assert.equal(setupSteps({ ...base, timeWriting: true }).find((step) => step.id === 'pat').input, 'pat')
})

test('partly set up: Git and the connection done, the PAT is next, then the email, then Fetch', () => {
  const facts = { ...base, gitConnected: true, timeWriting: true }
  assert.deepEqual(states(facts), { git: 'done', pat: 'todo', email: 'blocked', fetch: 'blocked', region: 'blocked', streams: 'blocked' })
  assert.deepEqual(states({ ...facts, pat: true }), { git: 'done', pat: 'done', email: 'todo', fetch: 'blocked', region: 'blocked', streams: 'todo' })
  assert.deepEqual(states({ ...facts, pat: true, email: 'ana@example.com' }), { git: 'done', pat: 'done', email: 'done', fetch: 'todo', region: 'blocked', streams: 'todo' })
  assert.match(setupSteps({ ...facts, pat: true, email: 'ana@example.com', sample: true }).find((step) => step.id === 'fetch').why, /Sample data/)
  assert.ok(setupSteps({ ...base, gitConnected: true, gitReadOnly: true }).find((step) => step.id === 'git').how.some((line) => /read but not save/.test(line)))
})

test('fully set up: nothing required left; region and streams follow the facts and who may change them', () => {
  const facts = { ...base, gitConnected: true, timeWriting: true, email: 'ana@example.com', pat: true, fetched: true, region: 'India', streams: streams(5) }
  assert.equal(requiredOpen(setupSteps(facts)), 0)
  assert.deepEqual(states(facts), { git: 'done', pat: 'done', email: 'done', fetch: 'done', region: 'done', streams: 'done' })
  const noRegion = setupSteps({ ...facts, region: undefined }).find((step) => step.id === 'region')
  assert.deepEqual([noRegion.state, noRegion.tab, /Ask your People Manager/.test(noRegion.how[0])], ['todo', undefined, true], 'without the right to manage, the step says whom to ask')
  assert.equal(setupSteps({ ...facts, region: undefined, canManage: true }).find((step) => step.id === 'region').tab, 'resources')
  assert.match(setupSteps({ ...facts, streams: streams(2) }).find((step) => step.id === 'streams').why, /2 of 5 ready/)
})

test('release streams: only the streams count — the retired data sets Pedestal and DHFI are not asked for (STR-24)', () => {
  const facts = { ...base, gitConnected: true, timeWriting: true, email: 'ana@example.com', pat: true, fetched: true, region: 'India', streams: streams(5) }
  const step = setupSteps(facts).find((entry) => entry.id === 'streams')
  assert.equal(step.state, 'done', 'five streams ready is enough')
  assert.doesNotMatch(`${step.why} ${step.how.join(' ')}`, /Pedestal|DHFI/)
  assert.match(setupSteps({ ...facts, streams: streams(4) }).find((entry) => entry.id === 'streams').why, /4 of 5 ready; missing: Tool Validations/)
})

import { detectWorkEmail } from '../src/azureDevOps.ts'
test('NAV-39: the work email is read from the token owner\'s work items (@Me): Assigned To first, then Created By, then Changed By', async () => {
  const config = { organization: 'org', project: 'Quality', team: 'T' }
  const calls = []
  const world = { 'System.AssignedTo': [], 'System.CreatedBy': [7], 'System.ChangedBy': [9] }
  const transport = async (request) => {
    calls.push(request)
    if (request.operation === 'query') { assert.match(request.query, /^SELECT \[System\.Id\] FROM WorkItems WHERE \[System\.\w+\] = @Me/); const field = /\[(System\.\w+)\] = @Me/.exec(request.query)[1]; return { workItems: world[field].map((id) => ({ id })) } }
    if (request.operation === 'items') return { value: [{ id: request.ids[0], fields: { 'System.CreatedBy': { displayName: 'Ana Costa', uniqueName: 'Ana.Costa@Example.com' }, 'System.ChangedBy': 'Ben <ben@example.com>' } }] }
    throw new Error(`unexpected ${request.operation}`)
  }
  assert.deepEqual(await detectWorkEmail(config, 'pat', transport), { email: 'ana.costa@example.com', name: 'Ana Costa', via: 'Created By' })
  assert.ok(calls.every((call) => call.operation === 'query' || call.operation === 'items'), 'read only')
  world['System.CreatedBy'] = []
  assert.deepEqual(await detectWorkEmail(config, 'pat', transport), { email: 'ben@example.com', name: 'Ben', via: 'Changed By' }, 'the "Name <email>" form is read too')
  world['System.ChangedBy'] = []
  assert.equal(await detectWorkEmail(config, 'pat', transport), null, 'no work item yet: nothing found')
  await assert.rejects(detectWorkEmail(config, ' ', transport), /token/)
})

import { normalizeSetupLinks, parsePlanning, planningData, serializePlanning } from '../src/gitStorage.ts'
test('NAV-40: the token links are https only, shared in the planning data and kept through a round trip', () => {
  assert.deepEqual(normalizeSetupLinks({ github: 'https://github.com/settings/tokens', azure: 'http://dev.azure.com/x', tfs: 'not a link', other: 'https://x' }), { github: 'https://github.com/settings/tokens' })
  assert.equal(normalizeSetupLinks({ github: '' }), undefined)
  const data = planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: {}, setupLinks: { tfs: 'https://tfs.example.com/APAC/_usersSettings/tokens' } })
  assert.deepEqual(parsePlanning(serializePlanning(data)).setupLinks, { tfs: 'https://tfs.example.com/APAC/_usersSettings/tokens' })
  assert.equal('setupLinks' in planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: {} }), false, 'no links: nothing written')
  const steps = setupSteps(base)
  assert.deepEqual(steps.map((step) => step.link ?? ''), ['github', 'azure', '', '', '', 'tfs'])
  assert.equal(steps.at(-1).title, 'TFS APAC settings [Digital Platform / Clinical Platform / Interoperability / Content / Model Releases]')
})

import { fetchProblemKind } from '../src/setupGuide.ts'
test('NAV-41: a failed fetch reopens the token step (token problems) and the Fetch step (any problem)', () => {
  assert.equal(fetchProblemKind('Azure DevOps returned 401 Unauthorized'), 'auth')
  assert.equal(fetchProblemKind('The PAT has expired'), 'auth')
  assert.equal(fetchProblemKind('No PAT in this browser for the Time Writing connection.'), 'auth')
  assert.equal(fetchProblemKind('Azure DevOps could not be reached. Check your network/VPN. If browser cross-origin access is blocked, use the desktop package with the same PAT.'), 'network')
  assert.equal(fetchProblemKind('Access denied (403); check PAT and network permissions.'), 'auth')
  assert.equal(fetchProblemKind('TypeError: Failed to fetch'), 'network')
  assert.equal(fetchProblemKind('Request timed out'), 'network')
  assert.equal(fetchProblemKind('The team was not found'), 'other')
  const ready = { ...base, gitConnected: true, timeWriting: true, pat: true, email: 'ana@example.com', fetched: true }
  assert.deepEqual([states(ready).pat, states(ready).fetch], ['done', 'done'])
  assert.deepEqual([states({ ...ready, fetchProblem: 'auth' }).pat, states({ ...ready, fetchProblem: 'auth' }).fetch], ['todo', 'todo'])
  assert.deepEqual([states({ ...ready, fetchProblem: 'network' }).pat, states({ ...ready, fetchProblem: 'network' }).fetch], ['done', 'todo'])
  assert.equal(requiredOpen(setupSteps({ ...ready, fetchProblem: 'auth' })), 2)
})


test('NAV-39: an Azure PAT entered before Git stays scoped to its project organization', async () => {
  const { saveSetupProjectPat, loadSetupProject, loadAzureConnectionProfile } = await import('../src/azureCredentials.ts')
  const { restoreViews } = await import('../src/viewDefinitions.ts')
  const values = new Map()
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) }
  assert.throws(() => saveSetupProjectPat('https://example.com/org/project', 'test-pat', storage))
  assert.throws(() => saveSetupProjectPat('https://dev.azure.com/org', 'test-pat', storage))
  saveSetupProjectPat('https://dev.azure.com/my-org/My%20Project', 'test-pat', storage)
  assert.equal(loadSetupProject(storage), 'https://dev.azure.com/my-org/My%20Project')
  const own = { id: 'mine', url: 'https://dev.azure.com/my-org/My%20Project', reason: 'QMS', role: 'time-tracking' }
  const other = { id: 'other', url: 'https://dev.azure.com/other-org/Other', reason: 'Other', role: 'reference' }
  const result = restoreViews([own, other], null, storage)
  assert.deepEqual(result.noPat, ['Other'])
  assert.equal(loadAzureConnectionProfile('mine', storage).token, 'test-pat')
  assert.equal(loadAzureConnectionProfile('other', storage).token, '')
})


test('NAV-39: email detection checks other identity formats and recent matching items', async () => {
  const config = { organization: 'org', project: 'Quality', team: 'T' }
  const transport = async (request) => request.operation === 'query'
    ? { workItems: [{ id: 1 }, { id: 2 }] }
    : { value: [{ id: 1, fields: { 'System.AssignedTo': { displayName: 'Person', uniqueName: 'opaque-id' } } }, { id: 2, fields: { 'System.AssignedTo': { displayName: 'Person', uniqueName: 'opaque-id', mailAddress: 'person@example.com' } } }] }
  assert.deepEqual(await detectWorkEmail(config, 'test-pat', transport), { email: 'person@example.com', name: 'Person', via: 'Assigned To' })
})


test('NAV-39: Windows proxy carries the scoped PAT for email detection', async () => {
  const { createRequire } = await import('node:module')
  const { requestAzureDevOps, azureReadRequest } = createRequire(import.meta.url)('../electron/azure-devops.cjs')
  const urls = []
  const fetchStub = async (url, options) => {
    urls.push(url)
    assert.equal(options.headers.Authorization, `Basic ${Buffer.from(':test-pat').toString('base64')}`)
    const response = url.includes('/wiql') ? { workItems: [{ id: 7 }] } : { value: [{ id: 7, fields: { 'System.AssignedTo': { mailAddress: 'person@example.com', displayName: 'Person' } } }] }
    return new Response(JSON.stringify(response), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const config = { organization: 'org', project: 'Quality', team: '' }
  const result = await detectWorkEmail(config, 'test-pat', (input) => requestAzureDevOps(input, fetchStub))
  assert.equal(result.email, 'person@example.com')
  assert.throws(() => azureReadRequest({ ...config, pat: 'test-pat', operation: 'areas' }), /Invalid connection details/ )
  assert.equal(urls.length, 2)
  assert.ok(urls.every((url) => url.startsWith('https://dev.azure.com/org/Quality/')))
})
