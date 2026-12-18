import test from 'node:test'
import assert from 'node:assert/strict'
import { selfOf } from '../src/myWork.ts'
import { fetchAllOrder, fetchAllResult } from '../src/fetchOrder.ts'
import { readFileSync } from 'node:fs'
import { listJobs, recordJob, resetJobs } from '../src/backgroundJobs.ts'

test('NAV-47: My dashboard always shows you — your work email, else the name you chose before an email; never the Person picked on other pages (TC-NAV-47)', () => {
  assert.deepEqual(selfOf('ana@x.com', 'Ana Costa', 'Fatima Zahra'), { email: 'ana@x.com', name: 'Ana Costa' }, 'the email wins over a person picked')
  assert.deepEqual(selfOf('ana@x.com', undefined, ''), { email: 'ana@x.com' })
  assert.deepEqual(selfOf('', undefined, 'Ben Okafor'), { name: 'Ben Okafor' }, 'no email yet: the name chosen as yours')
  assert.deepEqual(selfOf('', undefined, ''), {}, 'not known: My dashboard asks who you are')
  assert.deepEqual(selfOf('ana@x.com', 'Ana Costa', '', { name: 'Chen Wei', email: 'chen@x.com' }), { name: 'Chen Wei', email: 'chen@x.com' }, 'View as a person: theirs')
})

test('FET-22: Refresh fetches the Time Writing connection first, then the read-only ones; a duplicate Time Writing connection is left out (TC-FET-10)', () => {
  const profiles = [{ id: 'dp', role: 'release-source' }, { id: 'old', role: 'time-tracking' }, { id: 'tw', role: 'time-tracking' }, { id: 'docs', role: 'documents' }]
  assert.deepEqual(fetchAllOrder(profiles, 'tw').map((profile) => profile.id), ['tw', 'dp', 'docs'])
  assert.deepEqual(fetchAllOrder(profiles, 'dp').map((profile) => profile.id), ['dp', 'docs'], 'an id that is not a Time Writing connection adds nothing first')
  assert.deepEqual(fetchAllOrder(profiles, undefined).map((profile) => profile.id), ['dp', 'docs'])
  assert.deepEqual(fetchAllOrder([{ id: 'norole' }, { id: 'dp', role: 'release-source' }], 'norole').map((profile) => profile.id), ['norole', 'dp'], 'CON-100: a connection without a role counts as read-only')
})

test('FET-25: the result of a fetch is a Background jobs entry, not a notice above every page; partly done counts as failed (TC-FET-12)', () => {
  assert.deepEqual(fetchAllResult(3, 3), { text: '3 of 3 connections fetched and saved.', failed: false })
  assert.deepEqual(fetchAllResult(1, 1), { text: '1 of 1 connection fetched and saved.', failed: false })
  assert.deepEqual(fetchAllResult(1, 2), { text: '1 of 2 connections fetched and saved. See Admin → Streams for the one that failed.', failed: true })
  // FET-26: the connections not fetched are named, so the count and the list agree; without names, the number.
  assert.deepEqual(fetchAllResult(11, 13, ['Pedestal', 'CP']), { text: '11 of 13 connections fetched and saved. Not fetched: Pedestal, CP — see Admin → Streams for the reason.', failed: true })
  assert.equal(fetchAllResult(11, 13).text, '11 of 13 connections fetched and saved. See Admin → Streams for the 2 that failed.')
  // FET-27: a connection whose fetch failed and loaded its data saved to Git shows Failed in Admin → Streams, not Fetched.
  const panel = readFileSync(new URL('../src/components/AzureConnections.tsx', import.meta.url), 'utf8')
  assert.match(panel, /if \(status\?\.state === 'ok' && status\.message\.startsWith\('Fetch failed'\)\) return \['danger', 'Failed'\]/)
  assert.ok(panel.indexOf("startsWith('Fetch failed')") < panel.indexOf("'Connected' : 'Fetched'"), 'checked before Fetched')
  // The entry as the workspace records it (recordJob): finished, named after the connection.
  resetJobs()
  recordJob('azure:fetch-time-writing', 'Fetch Time Writing · Time Writing', { text: 'Time Writing fetched from Azure DevOps and saved.' })
  assert.deepEqual(listJobs().map(({ label, state, detail }) => ({ label, state, detail })), [{ label: 'Fetch Time Writing · Time Writing', state: 'done', detail: 'Time Writing fetched from Azure DevOps and saved.' }])
  resetJobs()
  // Every fetched / saved result of the workspace goes through recordJob; none is set as the page notice any more.
  const source = readFileSync(new URL('../src/useAzureWorkspace.ts', import.meta.url), 'utf8')
  const messages = [...source.matchAll(/setMessage\((`[^`]*`|'[^']*')/g)].map((match) => match[1])
  assert.ok(messages.length > 0)
  for (const text of messages) assert.doesNotMatch(text, /fetched|team-backlog records saved|Preview discarded/, `still a notice: ${text}`)
  for (const key of ['fetch-time-writing', 'fetch-all', 'refresh', 'save-preview', 'discard-preview']) assert.match(source, new RegExp(`fetchResult\\('${key}'`), `${key} is a Background jobs entry`)
  const notices = readFileSync(new URL('../src/components/DataStatus.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(notices, /Preview discarded/, 'Discard records its result as a job')
})
