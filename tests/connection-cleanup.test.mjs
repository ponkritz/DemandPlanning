import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { streamRoles } from '../src/streamRoles.ts'
import { cleanupCandidates, cleanupReasonText, connectionKey } from '../src/connectionCleanup.ts'

// CON-156…CON-158 (product owner, 18 Dec 2026: "There are so many duplicates in the stream Json"; "Clearly identify which
// connection - Stream Connection is used and what is not used"): Used / Not used per connection of the stream mapping and
// Clean up duplicates…. Synthetic data only.
const url = 'https://tfs.example.com/tfs/ExampleCollection/Example.Vault', baseUrl = 'https://tfs.example.com/tfs/ExampleCollection'
const view = (id, viewName, extra = {}) => ({ id, url, baseUrl, reason: viewName, viewName, role: 'release-source', query: `SELECT [System.Id] FROM WorkItems WHERE [System.Id] > ${id.length}`, ...extra })
const tree = view('cp-tree', 'CP', { query: 'SELECT [System.Id] FROM WorkItemLinks WHERE [Source].[System.Id] > 0' }), names = view('cp-names', 'CP Releases'), old = view('cp-old', 'CP documents (old)')
const iocc = view('io', 'IOCC', { query: 'SELECT [System.Id] FROM WorkItems WHERE [System.AreaPath] UNDER @project' })
const ioccCopy = view('io2', 'IOCC copy', { url: `${url}/`, query: '  select [System.Id]  FROM WorkItems where [System.AreaPath] under @project ' })
const dp = view('dp', 'DP'), mine = view('mine', 'DP mine', { mine: true }), tw = { id: 'tw', url, reason: 'QMS-0025', role: 'time-tracking' }, tw2 = { ...tw, id: 'tw2' }
const all = [tree, names, old, iocc, ioccCopy, dp, mine, tw, tw2]

test('CON-156, CON-157: Not used = an exact copy of another connection or one its stream does not read; the read one and the Names connection are kept (TC-CON-128)', () => {
  assert.equal(connectionKey(iocc), connectionKey(ioccCopy), 'letter case, spaces and a trailing slash aside')
  const roles = streamRoles(all, { cpNames: 'cp-names' })
  const found = cleanupCandidates(all, roles, true)
  assert.deepEqual(found.map((entry) => `${entry.profile.id}:${entry.reason}`).sort(), ['cp-old:unused', 'io2:copy'])
  assert.equal(found.find((entry) => entry.profile.id === 'io2').of, 'IOCC', 'the copy names the one the stream reads')
  assert.match(cleanupReasonText(found.find((entry) => entry.profile.id === 'io2')), /^A copy of “IOCC”/)
  assert.match(cleanupReasonText(found.find((entry) => entry.profile.id === 'cp-old')), /^Not read by Clinical Platform/)
  for (const id of ['cp-tree', 'cp-names', 'io', 'dp', 'mine', 'tw', 'tw2']) assert.ok(!found.some((entry) => entry.profile.id === id), `${id} is not offered`)
})

test('CON-157: before the CP Names connection is known, no CP connection is offered (the Names one is never offered); Time Writing and own views never (TC-CON-128)', () => {
  const roles = streamRoles(all)
  const found = cleanupCandidates(all, roles, false)
  assert.ok(!found.some((entry) => entry.profile.id.startsWith('cp-')), 'CP extras wait until the Names connection is known')
  assert.deepEqual(found.map((entry) => entry.profile.id), ['io2'])
})

test('CON-156…CON-158: Stream mapping shows In use per connection; Clean up duplicates… removes only the ticked ones for everyone, none pre-ticked, each as Remove for everyone (TC-CON-128)', () => {
  const panel = readFileSync(new URL('../src/components/AzureConnections.tsx', import.meta.url), 'utf8')
  assert.match(panel, /<th>Stream<\/th><th>Role<\/th><th>In use<\/th>/)
  assert.match(panel, /\['warning', 'Not used'/)
  assert.match(panel, /\['open', 'Used', 'A stream reads this connection'\]/)
  assert.match(panel, /Clean up duplicates… \(\{candidates\.length\}\)/)
  assert.match(panel, /disabled=\{Boolean\(removeBlocked\)\}[^\n]*Clean up duplicates/, 'the same right and reasons as Remove for everyone')
  const dialog = readFileSync(new URL('../src/components/CleanupConnections.tsx', import.meta.url), 'utf8')
  assert.match(dialog, /useState<string\[\]>\(\[\]\)/, 'nothing pre-ticked (UI §12)')
  assert.match(dialog, /git\.removeViewForEveryone\(candidate\.profile, 'remove', azure\.creatorEmail\)/, 'each removed as ⋯ → Remove for everyone: backed up, restorable')
  assert.match(dialog, /Select all/)
  assert.doesNotMatch(dialog, /'delete'/, 'never deletes data files')
})
