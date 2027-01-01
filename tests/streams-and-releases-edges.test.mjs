import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { changeCustomStream, customStreamDefs } from '../src/customStreams.ts'
import { currentStreamName, setCustomStreams } from '../src/streams.ts'
import { streamPatterns } from '../src/releaseSettings.ts'
import { linesStream } from '../src/monthlyPack.ts'
import { decodeExport, parseWindchillExport } from '../src/windchillExport.ts'
import { documentNameColumn, nameColumnGuessed, releasesFromDocumentName, trimSeparators } from '../src/windchillReleases.ts'
import { maxWindchillRows, parseWindchillSnapshot, windchillSnapshotFile } from '../src/windchillSnapshots.ts'
import { deleteWindchillExportInGit } from '../src/windchillRemoval.ts'
import { dailyFeatureMatcher } from '../src/dpMilestoneMatches.ts'
import { dpMilestonePlan, planTotals, totalsText } from '../src/dpMilestoneSprints.ts'
import { parseFeatureSetup } from '../src/featureSetup.ts'
import { defaultMeetingSettings, meetingSettingsProblems, withCurrentStreams } from '../src/piMeetingSettings.ts'
import { emptyArrangement, sameArrangement, showItem, titleSection } from '../src/piMeetingArrange.ts'

// Edge cases of the streams, the Windchill exports, the DP milestones and the PI meeting. All data is synthetic.
afterEach(() => setCustomStreams([]))
const stream = (name, aliases = []) => ({ name, rule: 'title', fuzzy: false, aliases })

test('STR-06: a rename that would drop an earlier name is refused', () => {
  const list = [stream('Labels F', ['Labels A', 'Labels B', 'Labels C', 'Labels D', 'Labels E'])]
  assert.throws(() => changeCustomStream(list, 'Labels F', { ...list[0], name: 'Labels G' }), /already has 5 earlier names/)
  assert.deepEqual(changeCustomStream(list, 'Labels F', { ...list[0], name: 'Labels G', aliases: ['Labels A'] })[0].aliases, ['Labels F', 'Labels A'])
  assert.equal(changeCustomStream(list, 'Labels F', { ...list[0], name: 'Labels A' })[0].aliases.length, 5, 'back to an earlier name: nothing is lost')
})

test('STR-06: naming patterns, Monthly pack lines and meeting streams follow a renamed stream', () => {
  const settings = { namingPatterns: { 'Old labels': [{ name: 'A', pattern: 'LBL_{release}' }] } }
  setCustomStreams(customStreamDefs([stream('New labels', ['Old labels'])]))
  assert.equal(currentStreamName('old labels'), 'New labels')
  assert.equal(currentStreamName('Something else'), 'Something else')
  assert.equal(streamPatterns(settings, 'New labels')[0].pattern, 'LBL_{release}')
  assert.deepEqual(streamPatterns({ namingPatterns: { ...settings.namingPatterns, 'New labels': [] } }, 'New labels'), [], 'its own entry wins, also an empty one')
  assert.equal(linesStream({ streams: ['Old labels'] }, 'New labels'), true)
  assert.equal(linesStream({ streams: ['Other'] }, 'New labels'), false)
  const meeting = withCurrentStreams({ ...defaultMeetingSettings(), streams: ['Old labels', 'New labels', 'DP'], groupStreams: [{ group: 'Tools', streams: ['Old labels'] }] })
  assert.deepEqual([meeting.streams, meeting.groupStreams[0].streams], [['New labels', 'DP'], ['New labels']])
})

const bytes = (text, big = false) => { const out = new Uint8Array(2 + text.length * 2), view = new DataView(out.buffer); view.setUint16(0, 0xfeff, !big); [...text].forEach((char, at) => view.setUint16(2 + at * 2, char.charCodeAt(0), !big)); return out }
test('CON-33: an export in 16-bit Unicode or western Windows text is read as text, any other file is refused', () => {
  const text = 'Name\tNumber\r\nM\u00fcller\tD-1\r\n'
  assert.equal(decodeExport(new TextEncoder().encode(text)), text)
  assert.equal(decodeExport(bytes(text)), text)
  assert.equal(decodeExport(bytes(text, true)), text)
  assert.equal(decodeExport(Uint8Array.from([...text].map((char) => char.charCodeAt(0)))), text)
  assert.throws(() => decodeExport(Uint8Array.from([78, 0, 1, 0, 2])), /not a text export/)
})

test('CON-33: a quote after a space opens a quoted cell, repeated columns keep every value, over-wide rows are counted', () => {
  assert.equal(parseWindchillExport('Name,Folder,Date\na, "b,c",2026-10-01\n').rows[0].Folder, 'b,c')
  const twice = parseWindchillExport('Name,Name (2),Name\n1,2,3\n')
  assert.equal(new Set(twice.columns).size, 3)
  assert.deepEqual(twice.columns.map((column) => twice.rows[0][column]), ['1', '2', '3'])
  assert.equal(twice.wide, undefined)
  assert.equal(parseWindchillExport('Name,Number\na,1,extra\nb,2,,\nc,3\n').wide, 1)
})

test('CON-71: without a Name column the Title column is read, and a guess is known as one', () => {
  assert.equal(documentNameColumn(['Number', 'Title', 'Modified']), 'Title')
  assert.deepEqual([nameColumnGuessed(['Number', 'Title']), nameColumnGuessed(['Number', 'Name'])], [true, false])
})

test('CON-71: a very long cell takes no time to read', () => {
  const began = performance.now()
  for (const part of ['_', '- ', ' and', '1.', 'v_', '(']) releasesFromDocumentName(`a${part.repeat(20000)}b`)
  assert.ok(performance.now() - began < 1500, 'not longer than the text')
  assert.equal(trimSeparators(' - and _Sample and band (x) and - '), 'Sample and band (x)')
})

const view = { id: 'wc-1', name: 'Sample export', entitySet: 'DocMgmt/Documents', filters: [], columns: ['Name'] }
const source = (extra = {}) => ({ viewId: 'wc-1', name: 'Sample export', fetchedAt: '2026-10-20T10:00:00Z', query: 'q', columns: ['Name'], rows: [{ Name: 'a' }], ...extra })
test('CON-36: an export in Git without columns, with too many rows or with an impossible time harms nobody', () => {
  const now = Date.parse('2026-10-21T00:00:00Z'), read = (extra) => { const file = windchillSnapshotFile(view, source()); return parseWindchillSnapshot(JSON.stringify({ ...file, source: { ...file.source, ...extra } }), now) }
  assert.deepEqual(read({ columns: undefined }).source.columns, ['Name'])
  assert.deepEqual(read({ columns: [1] }).source.columns, ['Name'])
  assert.throws(() => read({ rows: Array.from({ length: maxWindchillRows + 1 }, () => ({ Name: 'a' })) }), /more than 20,000 results/)
  for (const fetchedAt of ['never', '2027-01-01T00:00:00Z']) assert.throws(() => read({ fetchedAt }), /no valid time/)
})

const item = (id, type, title, extra = {}) => ({ key: `o/p/${id}`, id, organization: 'o', project: 'p', title, workItemType: type, state: 'Active', assignedTo: '', areaPath: 'p', iterationPath: 'p\\S1', fields: {}, ...extra })
const release = (id, fields) => item(id, 'Release', 'Sample 3.1', { fields: { 'Custom.PsName': 'Sample', 'Custom.Release': '3.1', 'Custom.SourceProgram': 'Art-X', ...fields } })
const feature = (id) => item(id, 'Feature', 'Art-X | Sample | 3.1')
const prd = item(101, 'User Story', 'PRD : Review', { parentId: 100 })
const sprint = { id: 's1', name: 'S1', path: 'p\\S1', attributes: { startDate: '2026-12-01', finishDate: '2026-12-14' }, teamConfigured: true }

test('DMS-02: rows of one release that disagree on Done change nothing', () => {
  const day = { 'Custom.DRPCDate': '2026-12-04' }
  const plan = (...rows) => dpMilestonePlan({ rows, board: [feature(100), prd], iterations: [sprint], settings: {}, today: '2026-12-10' })
  const entry = plan(release(1, { ...day, 'Custom.DRPCStatus': 'Done' }), release(2, { ...day, 'Custom.DRPCStatus': 'Planned' }))[0].entries[0]
  assert.equal(entry.close, false)
  assert.match(entry.text, /its rows disagree \(Done and Planned\)/)
  const same = plan(release(1, { ...day, 'Custom.DRPCStatus': 'Done' }), release(2, day))
  assert.equal(same[0].entries[0].close, true, 'a row without a status does not disagree')
  assert.match(totalsText(planTotals(same)), /^0 User Stories to move and close, 1 to close \(already in its Sprint\)/)
})

test('DMS-21: a Feature added after the match of the day is found, and another project has its own matches', () => {
  const map = new Map(), storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value) } }
  const run = (board, scope = 'o/p') => { const matcher = dailyFeatureMatcher({ board, epicIds: [], threshold: 80, today: '2026-12-07', storage, scope }); const match = matcher.featureOf('k', [release(1, {})]); matcher.save(); return { match, now: matcher.matchedNow() } }
  assert.equal(run([feature(100)]).now, 1)
  assert.equal(run([feature(100)]).now, 0, 'kept')
  assert.equal(run([feature(100), item(200, 'Feature', 'Something else entirely')]).now, 0, 'a new Feature that does not match: kept')
  const tie = run([feature(100), item(200, 'Feature', 'Something else entirely'), feature(300)])
  assert.deepEqual([tie.now, tie.match.featureTies?.length], [1, 1], 'a second Feature that matches is a tie, not overlooked')
  assert.equal(run([feature(100)], 'o/q').now, 1)
})

test('CON-118: when the files of an export are gone already, no empty commit is made', async () => {
  const calls = []
  const answer = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  const fetchImpl = async (url, init = {}) => {
    calls.push(`${init.method ?? 'GET'} ${new URL(url).pathname}`)
    const path = new URL(url).pathname
    if (path.endsWith('/branches/main') || /\/commits\/[^/]+$/.test(path) && !path.includes('/git/')) return answer({ name: 'main', commit: { sha: 'c1' } })
    if (path.includes('/git/ref')) return answer({ ref: 'refs/heads/main', object: { sha: 'c1', type: 'commit' } })
    if (path.includes('/git/commits')) return answer({ sha: 'c1', tree: { sha: 't1' } })
    if (path.includes('/git/trees')) return answer({ sha: 't1', tree: [], truncated: false })
    return new Response('{}', { status: 404 })
  }
  assert.deepEqual((await deleteWindchillExportInGit({ owner: 'example', repo: 'storage', branch: 'main', path: 'data.json' }, 't', 'wc-1', 'Sample export', fetchImpl)).deleted, [])
  assert.deepEqual(calls.filter((call) => !call.startsWith('GET')), [])
})

test('EPS-01: an empty entry in the Feature setup file is skipped, not the whole file refused', () => {
  const file = parseFeatureSetup(JSON.stringify({ schema: 1, kind: 'feature-setup', epics: [null, 5, { epicId: 7, title: 'Sample', featureDoD: 'Done', stories: [], task: {} }] }))
  assert.deepEqual(file.epics.map((entry) => entry.epicId), [7])
})

test('PIR-85: an emptied default of Long-running is reported, not replaced', () => {
  assert.match(meetingSettingsProblems({ ...defaultMeetingSettings(), longRunningMonthsDefault: Number.NaN }).join(' '), /Long-running after \(months\), default/)
})

test('PIR-187: the same arrangement stored in another order is the same; the Title stays shown', () => {
  const one = { ...emptyArrangement(), items: { a: ['1'], b: ['2'] } }, other = { ...emptyArrangement(), items: { b: ['2'], a: ['1'] } }
  assert.equal(sameArrangement(one, other), true)
  assert.equal(sameArrangement(one, { ...other, items: { a: ['2'], b: ['2'] } }), false)
  assert.deepEqual(showItem(one, titleSection, 'slide:x', false), one)
})
