import test from 'node:test'
import assert from 'node:assert/strict'
import { requiredOpen, setupSteps } from '../src/setupGuide.ts'

const tw = { type: 'ado', key: 'dev.azure.com/org', name: 'Our backlog', where: 'dev.azure.com/org', uses: ['Time Writing'], timeWriting: true, help: 'Ask Ana for access.', link: 'https://dev.azure.com/org/_usersSettings/tokens' }
const git = { type: 'git', key: 'git', name: 'Team storage', where: 'org/data', uses: ['Shared setup'], timeWriting: false }
const onPrem = { type: 'ado', key: 'https://tfs.example.com/tfs/apac', name: 'Release server', where: 'tfs.example.com/tfs/APAC', uses: ['DP', 'CP'], timeWriting: false }
const rows = [git, tw, onPrem]
const base = { gitConnected: false, gitReadOnly: false, connections: rows, tokens: [], email: '', fetched: false, sample: false, canManage: false }
const states = (facts) => Object.fromEntries(setupSteps(facts).map((step) => [step.id, step.state]))
const server = `ado:${onPrem.key}`
const ready = { ...base, gitConnected: true, tokens: [tw.key, onPrem.key], email: 'ana@example.com', fetched: true, region: 'India' }

test('CON-258: Get started shows the connections of the list in its order, with their names, then Fetch data and the region', () => {
  assert.deepEqual(setupSteps(base).map((step) => step.title), ['Team storage', 'Our backlog', 'Release server', 'Fetch data', 'Region and role'])
  assert.deepEqual(setupSteps({ ...base, connections: [onPrem, git, tw] }).map((step) => step.id), [server, 'git', 'pat', 'fetch', 'region'], 'the order of the list')
  assert.equal(setupSteps(base)[1].connection.help, 'Ask Ana for access.')
  assert.deepEqual(setupSteps(base).filter((step) => step.required).map((step) => step.id), ['git', 'pat', 'fetch'])
  assert.deepEqual(states(base), { git: 'todo', pat: 'todo', [server]: 'todo', fetch: 'blocked', region: 'blocked' })
  assert.equal(requiredOpen(setupSteps(base)), 3)
  const without = setupSteps({ ...base, connections: [git] }).find((step) => step.id === 'pat')
  assert.deepEqual([without.input, without.required], ['pat', true], 'no Time Writing connection yet: the token can still be entered (NAV-103)')
})

test('CON-259: the Time Writing step is done with a token and the email; without an email it offers Try again and the fetch is not held up', () => {
  const saved = { ...base, gitConnected: true, tokens: [tw.key] }
  assert.deepEqual([states(saved).pat, states(saved).fetch], ['todo', 'todo'])
  assert.equal(setupSteps(saved).find((step) => step.id === 'pat').needsEmail, true)
  const known = { ...saved, email: 'ana@example.com' }
  assert.deepEqual(states(known), { git: 'done', pat: 'done', [server]: 'todo', fetch: 'todo', region: 'blocked' })
  assert.match(setupSteps({ ...known, sample: true }).find((step) => step.id === 'fetch').why, /Sample data/)
  assert.ok(setupSteps({ ...base, gitConnected: true, gitReadOnly: true }).find((step) => step.id === 'git').how.some((line) => /read but not save/.test(line)))
})

test('fully set up: nothing required left; the region follows the facts and who may change it', () => {
  assert.equal(requiredOpen(setupSteps(ready)), 0)
  assert.deepEqual(states(ready), { git: 'done', pat: 'done', [server]: 'done', fetch: 'done', region: 'done' })
  const noRegion = setupSteps({ ...ready, region: undefined }).find((step) => step.id === 'region')
  assert.deepEqual([noRegion.state, noRegion.tab, /Ask your People Manager/.test(noRegion.how[0])], ['todo', undefined, true], 'without the right to manage, the step says whom to ask')
  assert.equal(setupSteps({ ...ready, region: undefined, canManage: true }).find((step) => step.id === 'region').tab, 'resources')
})

import { readTokenOwner } from '../src/tokenEmail.ts'
test('CON-259: the token’s owner is read as it is saved; a refused token is not saved, an owner who cannot be read yet is no obstacle', async () => {
  const config = { organization: 'org', project: 'Quality', team: 'T' }
  const found = await readTokenOwner(config, 'pat', async () => ({ email: 'ana@example.com', name: 'Ana', via: 'Assigned To' }))
  assert.deepEqual([found.save, found.email, found.text], [true, 'ana@example.com', 'You are Ana, ana@example.com.'])
  const none = await readTokenOwner(config, 'pat', async () => null)
  assert.deepEqual([none.save, none.email, none.tone], [true, '', 'warning'])
  assert.match(none.text, /No work item is assigned to.*Try again/)
  const refused = await readTokenOwner(config, 'pat', async () => { throw new Error('Azure DevOps returned 401 Unauthorized') })
  assert.deepEqual([refused.save, refused.tone], [false, 'error'])
  const offline = await readTokenOwner(config, 'pat', async () => { throw new Error('TypeError: Failed to fetch') })
  assert.deepEqual([offline.save, offline.email, offline.tone], [true, '', 'warning'])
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
})

import { fetchProblemKind } from '../src/setupGuide.ts'
test('NAV-41: a failed fetch reopens the token step (token problems) and the Fetch step (any problem)', () => {
  assert.equal(fetchProblemKind('Azure DevOps returned 401 Unauthorized'), 'auth')
  assert.equal(fetchProblemKind('The PAT has expired'), 'auth')
  assert.equal(fetchProblemKind('No PAT in this browser for the Time Writing connection.'), 'auth')
  assert.equal(fetchProblemKind('TypeError: Failed to fetch'), 'network')
  assert.equal(fetchProblemKind('Request timed out'), 'network')
  assert.equal(fetchProblemKind('The team was not found'), 'other')
  assert.deepEqual([states(ready).pat, states(ready).fetch], ['done', 'done'])
  assert.deepEqual([states({ ...ready, fetchProblem: 'auth' }).pat, states({ ...ready, fetchProblem: 'auth' }).fetch], ['todo', 'todo'])
  assert.deepEqual([states({ ...ready, fetchProblem: 'network' }).pat, states({ ...ready, fetchProblem: 'network' }).fetch], ['done', 'todo'])
  assert.equal(requiredOpen(setupSteps({ ...ready, fetchProblem: 'auth' })), 2)
})

import { cloudKey } from '../src/setupConnections.ts'
import { savedCloudOrganizations } from '../src/azureCredentials.ts'
test('NAV-103: before the Time Writing connection is known the step takes the organization and the token; a name or a pasted address gives the same server (TC-NAV-69)', () => {
  const step = setupSteps({ ...ready, connections: ready.connections.filter((row) => !row.timeWriting), organizations: ['example-org'] }).find((entry) => entry.id === 'pat')
  assert.deepEqual([step.state, step.input, step.askOrganization], ['todo', 'pat', { saved: ['example-org'] }])
  assert.equal(setupSteps(ready).find((entry) => entry.id === 'pat').askOrganization, undefined, 'a known connection names its server')
  for (const value of ['example-org', ' Example-Org ', 'https://dev.azure.com/example-org/Project', 'dev.azure.com/example-org']) assert.equal(cloudKey(value).toLowerCase(), 'https://dev.azure.com/example-org', value)
  for (const value of ['', 'a b', 'https://tfs.example.com/x', 'https://dev.azure.com/', '-x']) assert.equal(cloudKey(value), '', value)
  const storage = { getItem: () => JSON.stringify({ 'https://dev.azure.com/example-org': 'x', 'https://tfs.example.com/coll': 'y' }) }
  assert.deepEqual(savedCloudOrganizations(storage), ['example-org'], 'cloud organizations only, never the token')
})

test('NAV-103: before Git is connected a dev.azure.com server of the shared list is the Time Writing step — no second step (TC-NAV-69)', () => {
  const row = (name, key) => ({ type: 'ado', key, name, where: key.slice(8), uses: [], timeWriting: false })
  const backlog = row('Time Writing - Backlog', 'https://dev.azure.com/org-a'), other = row('Releases', 'https://dev.azure.com/org-b')
  const pats = (connections, tokens = []) => setupSteps({ ...base, connections, tokens, organizations: tokens.length ? ['org-a'] : [] }).filter((step) => step.id === 'pat')
  const [step, ...more] = pats([git, onPrem, other, backlog])
  assert.deepEqual([step.title, step.required, step.state, step.askOrganization, more.length], ['Time Writing - Backlog', true, 'todo', undefined, 0])
  const [saved] = pats([git, other, backlog], [backlog.key])
  assert.deepEqual([saved.state, saved.awaitsGit, saved.needsEmail], ['todo', true, undefined], 'the token waits for the Git storage')
  assert.equal(pats([git, other])[0].title, 'Releases', 'the only dev.azure.com server')
  assert.deepEqual(pats([git, other, row('Backlog', 'https://dev.azure.com/org-c')]), [], 'not known which one: each server keeps its own step')
  assert.ok(pats([git, onPrem])[0].askOrganization, 'no dev.azure.com server in the list: the organization is asked')
  assert.equal(setupSteps({ ...base, connections: [git, onPrem, other, backlog] }).length, 6, 'four connections, Fetch data and the region')
})
