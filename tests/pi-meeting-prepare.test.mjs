import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareMeeting } from '../src/piMeetingPrepare.ts'
import { meetingFileName, meetingSlides } from '../src/piMeeting.ts'
import { scopedKinds } from '../src/piMeetingArrange.ts'
import { setDiscussion } from '../src/piReview.ts'
import { clearHistories, readHistories } from '../src/piMeetingMoved.ts'
import { builtInFormSetup } from '../src/piReviewSetup.ts'

// PIR-42…PIR-57, PIR-181 (PM-57; TC-PIR-240): one build of the PI Review Meeting as the page makes it — prepareMeeting,
// the step the hook usePiMeeting runs for Conduct PI Meeting, Download .pptx and Open PI Meeting — for the full scope
// and for a scoped Review (a Product Owner, a Team Member, nobody). No connection is given, so nothing is read from
// Azure DevOps: the Discussions and the histories of the moved Features are set in memory first. Synthetic data only:
// PI 26.3 and PI 26.4 (the meeting) in the iteration tree, PI 27.1 later; the Epics Tools #100 and Audits #110.
const base = { organization: 'o', project: 'p', areaPath: 'p', tags: '', url: '', syncedAt: '', state: 'Active', createdDate: '2026-08-01T00:00:00Z' }
const who = { rita: { assignedTo: 'Rita Gomez', assignedToEmail: 'rita.gomez@example.com' }, ken: { assignedTo: 'Ken Ito', assignedToEmail: 'ken.ito@example.com' }, ana: { assignedTo: 'Ana Silva', assignedToEmail: 'ana.silva@example.com' }, lee: { assignedTo: 'Lee Park', assignedToEmail: 'lee.park@example.com' } }
const wi = (id, workItemType, title, extra = {}) => ({ ...base, key: `o/p/${id}`, id, workItemType, title, iterationPath: 'p', assignedTo: '', ...extra })
const tools = wi(100, 'Epic', 'Tools'), audits = wi(110, 'Epic', 'Audits')
const feature = (id, epic, person, iterationPath = 'p\\PI 26.4') => wi(id, 'Feature', `Feature ${id}`, { parentId: epic.id, iterationPath, ...who[person] })
// PI 26.4: 201 Rita (Tools), 202 Ken (Audits), 203 Ana (Tools), 204 Ken (Audits). Moved out of PI 26.4 to PI 27.1 (their
// history shows PI 26.4): 206 Lee under Audits, 207 Lee under Tools. PI 26.3: 150 Rita (Tools).
const inPi = [feature(201, tools, 'rita'), feature(202, audits, 'ken'), feature(203, tools, 'ana'), feature(204, audits, 'ken')]
const moved = [feature(206, audits, 'lee', 'p\\PI 27.1'), feature(207, tools, 'lee', 'p\\PI 27.1')]
const items = [tools, audits, ...inPi, ...moved, feature(150, tools, 'rita', 'p\\PI 26.3')]
const rows = inPi.map((item) => ({ item, epic: item.parentId === 100 ? tools : audits }))
const node = (path, start, end) => ({ name: path.split('\\').at(-1), path: `p\\${path}`, attributes: { startDate: `${start}T00:00:00Z`, finishDate: `${end}T00:00:00Z` } })
const iterations = [node('PI 26.3', '2026-06-08', '2026-09-06'), node('PI 26.4', '2026-09-07', '2026-11-29'), node('PI 27.1', '2026-11-30', '2027-02-28')]
const capacity = { absenceEpicId: 999, hoursPerDay: 8, overloadedAt: 100, availableBelow: 80, npraHoursPerMonth: 0, defaultJoinedOn: '2026-01-01' }
const context = { items, iterations, capacity, absenceEpicId: 999, withStories: false, history: null, releaseState: { azureSources: [], releaseSource: { kind: 'none' } }, profiles: [], epicFile: null, team: 'Quality' }
const setup = builtInFormSetup(), start = '2026-09-01'
const review = (forPi) => ({ state: 'done', comments: [{ id: 1, date: '2026-11-02T09:00:00Z', author: 'Rita Gomez', text: `Feature Review for ${forPi}\nLearnings of ${forPi}:\n- book the rig early\nStruggles of ${forPi}:\n- vendor late\nWhether the feature needs to be shifted to PI 27.1:\nNo\nReview meeting:\nOffline Review` }], capped: false, readAt: '2026-11-26T10:00:00Z' })
const scopes = {
  full: { full: true },
  owner: { full: false, email: 'ana.silva@example.com', name: 'Ana Silva', epics: [110] },
  member: { full: false, email: 'ken.ito@example.com', name: 'Ken Ito', epics: [] },
  nobody: { full: false, email: '', name: '', epics: [] },
}
const at = new Date('2026-11-26T10:00:00Z')
const input = (scope, extra = {}) => ({ pi: 'p\\PI 26.4', rows, setup, start, config: null, pat: '', readBlocked: '', viewer: { env: { name: ' Rita Gomez ' } }, context, scope, ...extra })
const build = async (scope, scoped, extra) => { const progress = [], prepared = prepareMeeting(input(scope, extra), scoped, at); return { ...prepared, ...(await prepared.prepare((text) => progress.push(text))), progress } }
const ids = (meeting) => meeting.features.map((entry) => entry.id)

test('PIR-181, PIR-42 (PM-57): the build of the page for a scoped Review — a Product Owner’s own and her Epics’ Features, a moved Feature only in her scope, no executive figures and no previous PI; the full scope everything (TC-PIR-240)', async () => {
  for (const item of [...inPi, ...moved, items.at(-1)]) setDiscussion(item.key, review(item.id === 150 ? 'PI 26.3' : 'PI 26.4'))
  clearHistories()
  // The histories, as a read would keep them: the moved Features were in PI 26.4 and are in PI 27.1 now; the Features of
  // PI 26.4 (candidates for a move out of the previous PI) never were in PI 26.3.
  const history = { value: [{ fields: { 'System.IterationPath': { oldValue: 'p\\PI 26.4', newValue: 'p\\PI 27.1' } } }] }
  await readHistories([...inPi, ...moved], async (operation, { workItemId }) => workItemId > 205 ? history : { value: [] }, { rateWait: () => null })

  // The full scope (Conduct PI Meeting, Download .pptx, a conductor's Open PI Meeting): every Feature of the PI and both
  // moved ones, the executive figures with the previous PI, the whole deck.
  const full = await build(scopes.full, false)
  assert.equal(full.at, at)
  assert.equal(full.file, meetingFileName('PI 26.4', at))
  assert.deepEqual(ids(full.meeting), [201, 202, 203, 204, 206, 207])
  assert.deepEqual(full.meeting.features.filter((entry) => entry.movedTo).map((entry) => [entry.id, entry.movedTo]), [[206, 'PI 27.1'], [207, 'PI 27.1']])
  assert.equal(full.meeting.pi, 'PI 26.4')
  assert.equal(full.meeting.builtBy, 'Rita Gomez', 'the builder’s display name, trimmed')
  assert.equal(full.meeting.team, 'Quality')
  assert.equal(full.meeting.only, undefined, 'the whole deck')
  assert.ok(full.meeting.exec, 'the executive figures')
  assert.equal(full.meeting.exec.previous.pi, 'PI 26.3', 'the previous PI from the iterations')
  assert.equal(full.readNote, '', 'every Discussion and history known: nothing to say')
  // PIR-281: an overview slide of the default flow (the Summary is hidden by default).
  assert.ok(meetingSlides(full.meeting).some((slide) => slide.kind === 'closure'))

  // A Product Owner (Ana Silva, Product Owner of Audits #110): her own Feature 203 under Tools, the Features of Audits —
  // 202, 204 and the moved 206 — but not Lee's moved 207 under Tools (another person's, outside her Epics).
  const owner = await build(scopes.owner, true)
  assert.deepEqual(ids(owner.meeting), [202, 203, 204, 206])
  assert.deepEqual(owner.meeting.only, scopedKinds, 'the scoped kinds only')
  assert.equal(owner.meeting.exec, undefined, 'no executive figures in a scoped Review')
  const kinds = new Set(meetingSlides(owner.meeting).map((slide) => slide.kind))
  for (const kind of ['summary', 'agenda', 'executive', 'pi-trend', 'hours']) assert.ok(!kinds.has(kind), `no ${kind} slide`)
  assert.ok(!meetingSlides(owner.meeting).some((slide) => /Feature 201|Feature 207|PI 26\.3/.test(slide.title + slide.body)), 'nobody else’s Feature and nothing of the previous PI')

  // A Team Member (Ken Ito): his two Features, no moved one; nobody known: nothing.
  assert.deepEqual(ids((await build(scopes.member, true)).meeting), [202, 204])
  assert.deepEqual(ids((await build(scopes.nobody, true)).meeting), [])
  // The scope matters only for a scoped build: the full build of a scoped person's page is still the whole PI.
  assert.deepEqual(ids((await build(scopes.member, false)).meeting), [201, 202, 203, 204, 206, 207])
})

test('PIR-42, PIR-45 (PM-57): without a connection nothing is read — a Discussion not read is listed as not reviewed with the reason, a blocked read says why; no name: Unknown (TC-PIR-240)', async () => {
  for (const item of [...inPi, ...moved, items.at(-1)]) setDiscussion(item.key, review('PI 26.4'))
  setDiscussion('o/p/204', undefined)
  clearHistories()
  const plain = await build(scopes.full, false, { context: undefined, viewer: { env: null } })
  assert.equal(plain.meeting.builtBy, 'Unknown')
  assert.equal(plain.meeting.exec, undefined, 'no executive figures without the fetched data')
  assert.deepEqual(ids(plain.meeting), [201, 202, 203, 204], 'without the fetched data no moved Feature')
  assert.equal(plain.readNote, ' 1 Discussion was not read (Connect the Time Writing connection (with its PAT) to read them): listed as not reviewed.')
  assert.equal(plain.meeting.features.find((entry) => entry.id === 204).status, 'unread')
  assert.deepEqual(plain.progress, ['Building the slides…'], 'no read started')
  const blocked = await build(scopes.full, false, { readBlocked: 'Viewing as Team Member: nothing is read.' })
  assert.match(blocked.readNote, /^ 1 Discussion was not read \(Viewing as Team Member: nothing is read\): listed as not reviewed\. 6 Features now in a later PI were not checked for a move out of this PI or the previous one \(Viewing as Team Member: nothing is read\): left out\.$/)
  assert.deepEqual(ids(blocked.meeting), [201, 202, 203, 204], 'the moved Features whose history is not known are left out (2 of this PI, 4 candidates of the previous one)')
  // A scoped Review checks only the moved Feature in the person's scope (206 under Audits) — nothing of the previous PI;
  // her 204 (Audits) is the Discussion not read.
  const owner = await build(scopes.owner, true, { readBlocked: 'Viewing as Team Member: nothing is read.' })
  assert.equal(owner.readNote, ' 1 Discussion was not read (Viewing as Team Member: nothing is read): listed as not reviewed. 1 Feature now in a later PI was not checked for a move out of this PI or the previous one (Viewing as Team Member: nothing is read): left out.')
})

// PIR-204: the risks of the Risks slide are read by the caller (the hook reads risks/risks.json from Git storage) and
// handed to the build as a reader: this step reads no Git itself and keeps what the reader gives in the snapshot.
test('PIR-204: prepareMeeting takes the risks from the reader given — the open risks, or "not-read" with its reason — after saying "Reading the risks…", for a scoped Review too; without a reader the meeting holds none', async () => {
  for (const item of [...inPi, ...moved, items.at(-1)]) setDiscussion(item.key, review(item.id === 150 ? 'PI 26.3' : 'PI 26.4'))
  clearHistories()
  const recorded = [
    { id: 'r-000000000001', title: 'Supplier late', description: 'Two weeks behind.', features: [{ id: 202, title: 'Stored title of 202' }], by: 'Ken Ito', at: '2026-11-03T09:00:00Z' },
    { id: 'r-000000000002', title: 'Lab closed in December', description: '', features: [], by: 'Rita Gomez', at: '2026-11-04T09:00:00Z' },
    { id: 'r-000000000003', title: 'Other PI only', description: '', features: [{ id: 150, title: 'Feature 150' }], by: 'Rita Gomez', at: '2026-11-05T09:00:00Z' },
  ]
  let reads = 0
  const reader = async () => { reads += 1; return { risks: recorded } }
  const risksSlides = (meeting) => meetingSlides(meeting).filter((slide) => slide.kind === 'risks')

  // The reader's risks are the meeting's, as given; the reader is called once per build, and the progress says so.
  const full = await build(scopes.full, false, { risks: reader })
  assert.equal(reads, 1, 'read once, at the build')
  assert.equal(full.meeting.risks, recorded)
  assert.equal('risksNote' in full.meeting, false, 'no note with risks read')
  assert.deepEqual(full.progress.filter((entry) => /risks|slides/.test(entry)), ['Building the slides…', 'Reading the risks…'], full.progress.join(' | '))
  // The slide: the two risks of this PI's Features or of no Feature (the Feature's title of this PI's data), not the third.
  const [slide] = risksSlides(full.meeting)
  assert.equal(slide.eyebrow, 'RISKS · 2 OPEN')
  assert.match(slide.body, /Supplier late[\s\S]*Two weeks behind\.[\s\S]*Feature 202[\s\S]*Ken Ito[\s\S]*Lab closed in December/)
  assert.doesNotMatch(slide.body, /Other PI only|Stored title of 202/)

  // Not read: 'not-read' and the reader's reason, shown on the slide in place of "no risks".
  const unread = await build(scopes.full, false, { risks: async () => ({ risks: 'not-read', note: 'The risks could not be read from Git storage (the read failed).' }) })
  assert.equal(unread.meeting.risks, 'not-read')
  assert.equal(unread.meeting.risksNote, 'The risks could not be read from Git storage (the read failed).')
  assert.deepEqual(risksSlides(unread.meeting).map((entry) => [entry.eyebrow, entry.body]), [['RISKS', '<p class="muted">The risks could not be read from Git storage (the read failed).</p>']])
  assert.ok(unread.progress.includes('Reading the risks…'))

  // A scoped Review (Ken Ito: 202 and 204) reads them too; its slide keeps the risk of his Feature and the one without a Feature.
  const member = await build(scopes.member, true, { risks: reader })
  assert.equal(reads, 2)
  assert.equal(member.meeting.risks, recorded)
  assert.ok(member.meeting.only.includes('risks'), 'the Risks slide is one of the scoped kinds')
  assert.equal(risksSlides(member.meeting)[0].eyebrow, 'RISKS · 2 OPEN')
  // Rita Gomez's scope (201 only): the risk that names 202 is not on her slide.
  const other = await build({ full: false, email: 'rita.gomez@example.com', name: 'Rita Gomez', epics: [] }, true, { risks: reader })
  assert.deepEqual(ids(other.meeting), [201])
  assert.equal(risksSlides(other.meeting)[0].eyebrow, 'RISKS · 1 OPEN')
  assert.doesNotMatch(risksSlides(other.meeting)[0].body, /Supplier late/)

  // No reader given: nothing is read, and the meeting holds neither risks nor a note.
  const none = await build(scopes.full, false)
  assert.equal(reads, 3)
  assert.equal('risks' in none.meeting, false)
  assert.equal('risksNote' in none.meeting, false)
  assert.ok(!none.progress.includes('Reading the risks…'))
})
