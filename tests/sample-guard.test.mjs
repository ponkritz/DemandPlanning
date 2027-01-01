import test from 'node:test'
import assert from 'node:assert/strict'
import { guardSampleWrites, requestAzure } from '../src/azureDevOps.ts'
import { readFileSync } from 'node:fs'
import { normalizeProfiles, withoutSample } from '../src/capacity.ts'
import { parsePlanning, planningData, serializePlanning } from '../src/gitStorage.ts'

test('OI-10: with the synthetic sample loaded, every write to Azure DevOps is refused before anything is sent (TC-SMP-02)', async () => {
  const config = { organization: 'example-org', project: 'Quality', team: 'Team A', pat: 'synthetic-test-token' }
  const sent = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (...args) => { sent.push(args); return new Response('{}', { status: 500 }) }
  try {
    guardSampleWrites(() => true)
    for (const request of [
      { ...config, operation: 'create-child', workItemType: 'Task', validateOnly: true, feature: { parentId: 1, title: 'December 2026 | F', description: '', acceptanceCriteria: '', areaPath: 'Quality', assignedTo: 'a@example.invalid' } },
      { ...config, operation: 'update-time-writing-effort', workItemId: 5, planHours: 4 },
      { ...config, operation: 'update-work-item', workItemId: 5, state: 'Closed' },
    ]) await assert.rejects(requestAzure(request), /Synthetic sample data is loaded: nothing is written/, request.operation)
    assert.equal(sent.length, 0, 'nothing was sent')
  } finally { guardSampleWrites(() => false); globalThis.fetch = realFetch }
})

test('SMP-09, SMP-10: the sample stays the sample until real data replaces it, and its people never reach Git (TC-SMP-05)', () => {
  const profiles = { 'Real Person': { role: 'QE' }, 'Emil Novak': { role: 'Manager', sample: true } }
  const saved = serializePlanning(planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: profiles }))
  assert.match(saved, /Real Person/)
  assert.doesNotMatch(saved, /Emil Novak|sample/)
  // A person of the sample changed on screen keeps the mark; a file cannot bring one in.
  assert.equal(normalizeProfiles({ 'Emil Novak': { ...profiles['Emil Novak'], region: 'US' } })['Emil Novak'].sample, true)
  assert.deepEqual(parsePlanning(JSON.stringify({ schema: 1, resourceProfiles: profiles })).resourceProfiles, { 'Real Person': { role: 'QE' } })
  // Real data replaces the sample: its people and release documents go with it; real ones stay.
  assert.deepEqual(withoutSample({ resourceProfiles: profiles, releaseSource: { sample: true, items: [] } }), { resourceProfiles: { 'Real Person': { role: 'QE' } } })
  assert.deepEqual(withoutSample({ resourceProfiles: {}, releaseSource: { items: [1] } }), { resourceProfiles: {}, releaseSource: { items: [1] } })
  const workspace = readFileSync(new URL('../src/useAzureWorkspace.ts', import.meta.url), 'utf8')
  assert.match(workspace, /const isSample = store\.state\.azureBacklogScope\?\.sample === true\r?\n/)
  assert.match(workspace, /withoutSample\(draft\)\r?\n\s+draft\.azureWorkItems = mergeAzureWorkItems/)
})
