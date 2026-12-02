import test from 'node:test'
import assert from 'node:assert/strict'
import { meetingReleaseInputs, meetingStreamEpics, monthsTouching } from '../src/piMeetingSources.ts'
import { setCustomStreams } from '../src/streams.ts'

// PIR-54, PIR-57, PIR-161 (PM-31; TC-PIR-243): where the PI Review Meeting's releases and long-running Features come from —
// each branch of src/piMeetingSources.ts on its own with a fake stream state. Synthetic data only: a custom stream
// "Platform" (its own Epics #120 and Audits #110) with a fetched query, an IOCC connection not fetched yet, DP and Content
// without a connection, the Windchill stream S&S IT and a stream no longer set up.
const doc = (id, title, approvalDate) => ({ key: `o/p/${id}`, id, title, workItemType: 'Document', state: 'Approved', assignedTo: '', areaPath: 'DHP\\Gateway', iterationPath: 'DHP\\Release 2.1', tags: '', url: '', organization: 'o', project: 'p', syncedAt: '', approvalDate })
const source = (connectionId, items, fetchedAt = '2026-10-20T00:00:00Z') => ({ connectionId, name: connectionId, role: 'reference', organization: 'o', project: 'p', query: 'q', ...(fetchedAt ? { fetchedAt } : {}), items })
const profiles = [{ id: 'pl', reason: 'Platform', role: 'reference' }, { id: 'io', reason: 'IOCC', role: 'reference' }]
const settings = { featureEpics: { dp: [100, 110], IOCC: [110] } }
const state = { azureSources: [source('pl', [doc(1, 'Gateway Release Notes', '2026-10-05T10:00:00Z'), doc(2, 'Gateway Release Plan', '2026-11-03T10:00:00Z')]), source('io', [], '')], releaseSourceSettings: settings }
// The Epic setup: Audits #110 has a Release Classification list (x.y → Release, x.y.z → MLD); #120 has none.
const epicFile = { schema: 1, kind: 'epic-setup', lists: [{ id: 'rc', name: 'RC', values: ['Release', 'MLD'] }], epics: [{ epicId: 110, epicTitle: 'Audits', fields: [{ label: 'Release Classification', type: 'list', list: 'rc', ifEmpty: 'block', into: 'description', classRules: [{ value: 'Release', parts: ['x.0', 'x.y'] }, { value: 'MLD', parts: ['x.y.z'] }] }] }] }
const withPlatform = (run) => { setCustomStreams([{ name: 'Platform', source: 'azure', rule: 'path', fuzzy: false, epics: [120, 110] }]); try { return run() } finally { setCustomStreams([]) } }

test('PIR-54, PIR-57 (PM-31): the months touching the PI — over a year end, a one-day PI, a PI inside one month (TC-PIR-243)', () => {
  assert.deepEqual(monthsTouching('2026-11-20', '2027-01-10'), ['2026-11', '2026-12', '2027-01'])
  assert.deepEqual(monthsTouching('2026-12-31', '2026-12-31'), ['2026-12'], 'a one-day PI: its month')
  assert.deepEqual(monthsTouching('2026-09-07', '2026-09-30'), ['2026-09'])
  assert.deepEqual(monthsTouching('2026-01-31', '2026-03-01'), ['2026-01', '2026-02', '2026-03'], 'the 31st does not skip February')
  assert.deepEqual(monthsTouching('2026-10-01', '2026-09-30'), [], 'an end before the start: none')
})

test('PIR-57, PIR-161 (PM-31): the Epics of each ticked stream — a mapped stream its mapping (any letter case), a custom stream its own Epics, an unmapped or unknown stream none (TC-PIR-243)', () => withPlatform(() => {
  assert.deepEqual(meetingStreamEpics(['DP', 'iocc', 'Platform', 'CP', 'Gone'], settings), { DP: [100, 110], iocc: [110], Platform: [120, 110], CP: [], Gone: [] })
  assert.deepEqual(meetingStreamEpics(['DP'], undefined), { DP: [] }, 'no settings: no mapping')
  assert.deepEqual(meetingStreamEpics([], settings), {})
}))

test('PIR-54, PIR-161 (PM-31): the release inputs per ticked stream — no longer set up, Windchill, no connection, not fetched, fetched with and without a Release Classification (TC-PIR-243)', () => withPlatform(() => {
  const inputs = meetingReleaseInputs(['Gone', 'S&S IT', 'DP', 'Content', 'IOCC', 'Platform'], ['2026-10'], state, profiles, epicFile)
  const by = Object.fromEntries(inputs.map((entry) => [entry.stream, entry]))
  assert.deepEqual(inputs.map((entry) => entry.stream), ['Gone', 'S&S IT', 'DP', 'Content', 'IOCC', 'Platform'], 'one input per ticked stream, in their order')
  assert.deepEqual(by.Gone, { stream: 'Gone', why: 'This stream is no longer set up (Admin → Streams).', releases: [] })
  assert.deepEqual(by['S&S IT'], { stream: 'S&S IT', why: 'Releases of Windchill exports are not read by the meeting (only the Azure DevOps streams).', releases: [] })
  // DP and IOCC say what Release Details says (their noData); Content, without that, why there is no data.
  assert.deepEqual(by.DP, { stream: 'DP', why: 'No Release Details data: not set up.', releases: [] })
  assert.deepEqual(by.Content, { stream: 'Content', why: 'No Release Details data: no connection is set up for it.', releases: [] })
  assert.deepEqual(by.IOCC, { stream: 'IOCC', why: 'No Release Details data: not fetched yet.', releases: [] })
  // Platform: fetched; its release with its month and date; classified by the first of its Epics that has a Release
  // Classification list (#110 — #120 has none).
  const platform = by.Platform
  assert.equal(platform.why, undefined)
  assert.deepEqual(platform.releases, [{ key: '|gateway|2.1', release: '2.1', name: 'Gateway', documents: 1, date: '2026-10-05T10:00:00Z', month: '2026-10' }])
  assert.deepEqual(platform.supported, [])
  assert.equal(platform.classWhy, undefined)
  assert.equal(platform.classify('2.1'), 'Release')
  assert.equal(platform.classify('2.1.3'), 'MLD')
  // Two months: the releases of each month, each with its own month.
  assert.deepEqual(meetingReleaseInputs(['Platform'], ['2026-10', '2026-11'], state, profiles, epicFile)[0].releases.map((entry) => [entry.month, entry.date]), [['2026-10', '2026-10-05T10:00:00Z'], ['2026-11', '2026-11-03T10:00:00Z']])
  // No Epic of the stream with a Release Classification: said so, nothing classified.
  const unclassified = meetingReleaseInputs(['Platform'], ['2026-10'], state, profiles, null)[0]
  assert.equal(unclassified.classify, undefined)
  assert.equal(unclassified.classWhy, 'No Epic of Platform has a Release Classification list (Admin → Feature & PI setup).')
  assert.equal(unclassified.releases.length, 1, 'the releases are still listed')
  // The stream's query not fetched yet: no releases, the reason instead.
  const partly = { ...state, azureSources: [source('pl', state.azureSources[0].items, '')] }
  assert.deepEqual(meetingReleaseInputs(['Platform'], ['2026-10', '2026-11'], partly, profiles, epicFile)[0], { stream: 'Platform', why: 'No Release Details data: not fetched yet.', releases: [] })
}))
