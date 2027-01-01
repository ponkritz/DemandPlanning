import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { improvementRecords as records, improvementsFile, improvementSpec, mergeImprovementsText } from '../src/improvements.ts'
import { maxRecords, maxRecordsBytes } from '../src/records.ts'
import { parseRisks, riskRecords, serializeRisks } from '../src/risks.ts'
import { appShellSource } from './app-shell-source.mjs'

// Scope for Improvements (IMP-01…IMP-06): the shared records (src/records.ts) with the descriptor of
// src/improvements.ts. Synthetic names and data only.
const tia = 'Tia Member', tom = 'Tom Owner'
const id = (n) => `i-${String(n).padStart(12, '0')}`
const at = (day, time = '09:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`
const item = (n, title, extra = {}) => ({ id: id(n), title, description: '', features: [], by: tia, at: at(1), status: 'open', ...extra })
const fileOf = (...improvements) => ({ schema: 1, kind: 'scope-for-improvements', improvements })
const text = (...improvements) => JSON.stringify(fileOf(...improvements))
const draft = (title, extra = {}) => ({ title, description: '', features: [], ...extra })
const pat = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrst'
const mail = 'tom.owner@example.com'

test('IMP-03: the file is improvements/improvements.json, schema 1, kind scope-for-improvements, with the entries of a risk; ids are "i-" and 12 lower-case letters and digits; a missing file is an empty list', () => {
  assert.equal(improvementsFile, 'improvements/improvements.json')
  assert.deepEqual(records.empty(), { schema: 1, kind: 'scope-for-improvements', improvements: [] })
  assert.deepEqual(records.parse(null), records.empty())
  assert.deepEqual(records.parse('  '), records.empty())
  for (let n = 0; n < 20; n++) assert.match(records.newId(), /^i-[a-z0-9]{12}$/)
  const saved = records.serialize(records.add(records.empty(), [draft('  Review   checklists earlier ', { description: ' In week one. ', features: [{ id: 9, title: 'Labels' }, { id: 7, title: 'Lab rig' }, { id: 9, title: 'Labels' }] })], ` ${tia} `, at(1), [id(1)]))
  assert.deepEqual(JSON.parse(saved), fileOf(item(1, 'Review checklists earlier', { description: 'In week one.', features: [{ id: 7, title: 'Lab rig' }, { id: 9, title: 'Labels' }] })))
  assert.deepEqual(Object.keys(JSON.parse(saved)), ['schema', 'kind', 'improvements'])
  assert.deepEqual(Object.keys(JSON.parse(saved).improvements[0]), ['id', 'title', 'description', 'features', 'by', 'at', 'status'])
  assert.ok(saved.endsWith('\n'))
  assert.doesNotMatch(saved, /@|token|pat\b/i)
})

test('IMP-03: read strictly — not JSON, another schema or kind, too many entries, too large or an entry that breaks a rule is not used, with the reason', () => {
  const bad = (value, reason) => assert.throws(() => records.parse(typeof value === 'string' ? value : JSON.stringify(value)), reason)
  bad('{not json', /not JSON/)
  bad([], /not an improvements file/)
  bad({ schema: 2, kind: 'scope-for-improvements', improvements: [] }, /another schema/)
  bad({ schema: 1, kind: 'project-risks', improvements: [] }, /not of the kind "scope-for-improvements"/)
  bad({ schema: 1, kind: 'scope-for-improvements', risks: [] }, /no list of improvements/)
  bad({ schema: 1, kind: 'scope-for-improvements', improvements: [], risks: [] }, /no list of improvements/)
  bad(fileOf(...Array.from({ length: maxRecords + 1 }, (_, n) => item(n, 'Earlier reviews'))), /more than 1,000 entries/)
  bad(`${text(item(1, 'Earlier reviews'))}${' '.repeat(maxRecordsBytes)}`, /larger than 900,000 bytes/)
  bad(fileOf(item(1, '')), /title of 1 to 120/)
  bad(fileOf(item(1, 'x'.repeat(121))), /title of 1 to 120/)
  bad(fileOf(item(1, 'Earlier reviews', { description: 'x'.repeat(2001) })), /description/)
  bad(fileOf(item(1, 'Earlier reviews', { features: Array.from({ length: 21 }, (_, n) => ({ id: n + 1, title: 'F' })) })), /more than 20 Features/)
  for (const feature of [{ id: 0, title: 'F' }, { id: '7', title: 'F' }, { id: 7 }, { id: 7, title: 'x'.repeat(301) }, { id: 7, title: 'F', url: 'https://example.com' }]) bad(fileOf(item(1, 'Earlier reviews', { features: [feature] })), /Feature that is not usable/)
  bad(fileOf(item(1, 'Earlier reviews', { by: 'x'.repeat(257) })), /who recorded it/)
  bad(fileOf(item(1, 'Earlier reviews', { by: mail })), /who recorded it/)
  bad(fileOf(item(1, 'Earlier reviews', { status: 'idea' })), /neither open nor closed/)
  bad(fileOf(item(1, 'Earlier reviews', { status: 'closed' })), /who closed it/)
  bad(fileOf(item(1, 'Earlier reviews', { changedAt: at(2) })), /who changed it/)
  // A field of another kind, or an unknown one, makes the file unusable.
  bad(fileOf(item(1, 'Earlier reviews', { tool: 'Claude' })), /field the file does not have/)
  bad(fileOf(item(1, 'Earlier reviews', { email: mail })), /field the file does not have/)
  // The id of another kind is not an improvement's.
  bad(fileOf({ ...item(1, 'Earlier reviews'), id: 'r-000000000001' }), /no usable id/)
  bad(fileOf(item(1, 'Earlier reviews'), item(1, 'Other')), /twice/)
  bad(fileOf({ id: id(1), removedAt: at(2) }), /removed improvement/)
  // An e-mail address in the title, the description or a Feature's title: the message never holds it.
  for (const made of [item(1, `Ask ${mail}`), item(1, 'Earlier reviews', { description: `see ${mail}` }), item(1, 'Earlier reviews', { features: [{ id: 7, title: `Mailbox of ${mail}` }] })]) assert.throws(() => records.parse(text(made)), (error) => error.message === `improvement ${id(1)} holds an e-mail address`)
  const good = fileOf(item(1, 'Earlier reviews', { description: 'Week one.', features: [{ id: 7, title: 'Lab rig' }], changedAt: at(2), changedBy: tia }), item(2, 'Shorter stand-ups', { status: 'closed', closedAt: at(3), closedBy: tom }), { id: id(3), removedAt: at(4), removedBy: tom })
  assert.deepEqual(records.parse(JSON.stringify(good)), good)
})

test('IMP-03: each file is read for itself — a risks file is not an improvements file and the other way round, and the risks file keeps its released format', () => {
  const risks = serializeRisks(riskRecords.add(riskRecords.empty(), [draft('Supplier late')], tia, at(1), ['r-000000000001']))
  assert.equal(risks, `${JSON.stringify({ schema: 1, kind: 'project-risks', risks: [{ id: 'r-000000000001', title: 'Supplier late', description: '', features: [], by: tia, at: at(1), status: 'open' }] }, null, 1)}\n`, 'risks/risks.json is byte for byte as released')
  assert.throws(() => records.parse(risks), /not of the kind/)
  const improvements = records.serialize(records.add(records.empty(), [draft('Earlier reviews')], tia, at(1), [id(1)]))
  assert.throws(() => parseRisks(improvements), /not of the kind "project-risks"/)
  // The path and the merge of each kind are fixed in the app's Git storage; the risks path is not theirs.
  // useGitStorage.ts and the useGit*.ts parts it is split into (one hook).
  const useGitStorageMain = readFileSync(new URL('../src/useGitStorage.ts', import.meta.url), 'utf8')
  const git = [useGitStorageMain, ...[...useGitStorageMain.matchAll(/^import .* from '\.\/(useGit\w+)'\r?$/gm)].map((part) => readFileSync(new URL(`../src/${part[1]}.ts`, import.meta.url), 'utf8'))].join('\n')
  assert.match(git, /improvements: \{ path: 'improvements\/improvements\.json', name: 'improvements', merge: async \(\) => \(await import\('\.\/improvements'\)\)\.mergeImprovementsText \}/)
  assert.match(git, /risks: \{ path: risksFilePath, name: 'risks', merge: async \(\) => \(await import\('\.\/risks'\)\)\.mergeRisksText \}/)
  assert.doesNotMatch(readFileSync(new URL('../src/improvements.ts', import.meta.url), 'utf8'), /'risks\/risks\.json'|risksFile|localStorage/, 'the kind names no path but its own')
})

test('IMP-02: Save to Git says why it is disabled — a block without a title, a text that is too long, more than 20 Features', () => {
  assert.equal(records.draftsProblem([draft('')]), 'The improvement has no title.')
  assert.equal(records.draftsProblem([draft('Earlier reviews'), draft('  ')]), 'Improvement 2 has no title.')
  assert.match(records.draftsProblem([draft('x'.repeat(121))]), /^The improvement: the title may be up to 120 characters \(it has 121\)\.$/)
  assert.match(records.draftsProblem([draft('Earlier reviews', { description: 'x'.repeat(2001) })]), /up to 2,000 characters/)
  assert.match(records.draftsProblem([draft('Earlier reviews', { features: Array.from({ length: 21 }, (_, n) => ({ id: n + 1, title: 'F' })) })]), /at most 20 Features/)
  assert.equal(records.draftsProblem([draft('Earlier reviews')]), '')
  assert.deepEqual(records.emptyDraft(), { title: '', description: '', features: [] }, 'nothing is pre-filled, and there is no tool, status or benefit')
  assert.equal(records.draftHasText(records.emptyDraft()), false)
  assert.equal(records.draftHasText(draft('', { features: [{ id: 7, title: 'F' }] })), true)
})

test('IMP-04: a save that would pass 1,000 entries or 900,000 bytes is refused with the reason; the commit message names how many and who, without [ ] < >', () => {
  const fullFile = fileOf(...Array.from({ length: maxRecords }, (_, n) => item(n, 'Earlier reviews')))
  assert.throws(() => records.add(fullFile, [draft('One more')], tia, at(2)), /^Error: The improvements file is full \(1,000 entries, removed ones included, or 900,000 bytes\)/)
  const large = fileOf(...Array.from({ length: 449 }, (_, n) => item(n, 'Earlier reviews', { description: 'x'.repeat(2000) })))
  assert.throws(() => records.add(large, [draft('One more', { description: 'x'.repeat(2000) })], tia, at(2)), /The improvements file is full/)
  assert.throws(() => records.add(records.empty(), [], tia, at(1)), /no improvement to save/)
  assert.throws(() => records.add(records.empty(), [draft('Earlier reviews')], mail, at(1)), /name is not known yet, and an improvement is always stored/)
  assert.equal(records.commitMessage('recorded', 2, tia), 'Improvements: 2 recorded by Tia Member')
  for (const kind of ['changed', 'closed', 'reopened', 'removed']) assert.equal(records.commitMessage(kind, 1, 'Ann Lee [by Bob <bob@example.com>]'), `Improvements: 1 ${kind} by Ann Lee by Bob bob@example.com`)
})

test('IMP-04: a text that looks like a secret or holds an e-mail address — in the title, the description or a Feature\'s title — is refused when recorded and when changed, and the text is never in the message', () => {
  const file = records.add(records.empty(), [draft('Earlier reviews')], tia, at(1), [id(1)])
  for (const [secret, found] of [[pat, 'an Azure DevOps PAT'], [`ghp_${'a1'.repeat(20)}`, 'a GitHub token'], [`Bearer ${'abc123'.repeat(5)}`, 'a Bearer token'], ['-----BEGIN RSA PRIVATE KEY-----', 'a private key']]) {
    for (const made of [draft(`Key ${secret}`), draft('Earlier reviews', { description: `see ${secret}` }), draft('Earlier reviews', { features: [{ id: 9, title: `Rotate ${secret}` }] })]) {
      const refused = (error) => error.message === `Not saved: The improvement holds what looks like ${found}. Never put a PAT or a token in an improvement.` && !error.message.includes(secret)
      assert.throws(() => records.add(records.empty(), [made], tia, at(1)), refused, found)
      assert.throws(() => records.change(file, id(1), made, tia, at(2)), refused, found)
    }
  }
  const noMail = (error) => /^Not saved: .* e-mail address\./.test(error.message) && !error.message.includes('@')
  for (const made of [draft(`Ask ${mail}`), draft('Earlier reviews', { description: `Contact:\n${mail}` }), draft('Earlier reviews', { features: [{ id: 9, title: `Mailbox ${mail}` }] })]) {
    assert.throws(() => records.add(records.empty(), [made], tia, at(1)), noMail)
    assert.throws(() => records.change(file, id(1), made, tia, at(2)), noMail)
  }
  assert.throws(() => records.add(records.empty(), [draft('Fine'), draft(`Ask ${mail}`)], tia, at(1)), /^Error: Not saved: Improvement 2 holds an e-mail address\. Name people by their name only\.$/)
  assert.deepEqual(file.improvements, [item(1, 'Earlier reviews')], 'the improvement stays as it was')
  assert.equal(records.add(records.empty(), [draft('Reviews @ the lab', { description: 'Ask @Tom.' })], tia, at(1)).improvements.length, 1, 'an "@" on its own is text')
})

test('IMP-04: two saves made meanwhile are merged by id — one added by someone else is kept, the later save wins on the same one, a removal always wins, and nothing is saved over a file that cannot be used or past the limits', () => {
  const base = text(item(1, 'Earlier reviews'))
  const mine = text(item(1, 'Earlier reviews'), item(2, 'Shorter stand-ups', { at: at(2) }))
  const theirs = text(item(1, 'Earlier reviews'), item(3, 'One test rig calendar', { by: tom, at: at(3) }))
  assert.deepEqual(JSON.parse(mergeImprovementsText(base, mine, theirs, true)).improvements.map((entry) => entry.id), [id(1), id(2), id(3)])
  const changedMine = text(item(1, 'Earlier reviews, in week one', { changedAt: at(4), changedBy: tia })), changedTheirs = text(item(1, 'Earlier reviews', { status: 'closed', closedAt: at(5), closedBy: tom }))
  assert.equal(JSON.parse(mergeImprovementsText(base, changedMine, changedTheirs, true)).improvements[0].title, 'Earlier reviews, in week one')
  assert.equal(JSON.parse(mergeImprovementsText(base, changedMine, changedTheirs, false)).improvements[0].status, 'closed')
  // A removal on either side wins, whichever save is later.
  const gone = text({ id: id(1), removedAt: at(6), removedBy: tom })
  for (const later of [true, false]) {
    assert.deepEqual(JSON.parse(mergeImprovementsText(base, changedMine, gone, later)).improvements, [{ id: id(1), removedAt: at(6), removedBy: tom }])
    assert.deepEqual(JSON.parse(mergeImprovementsText(base, gone, changedMine, later)).improvements, [{ id: id(1), removedAt: at(6), removedBy: tom }])
  }
  assert.throws(() => mergeImprovementsText(null, mine, '{broken', true), (error) => error.message === 'Not saved: the improvements file in Git storage cannot be used (it is not JSON). Nothing was saved over it.')
  assert.throws(() => mergeImprovementsText(null, mine, JSON.stringify({ schema: 1, kind: 'project-risks', risks: [] }), true), /cannot be used \(it is not of the kind/)
  const many = (from) => text(...Array.from({ length: 600 }, (_, n) => item(from + n, 'Earlier reviews')))
  assert.throws(() => mergeImprovementsText(null, many(0), many(600), true), /The improvements file is full/)
})

test('IMP-05: change, close, reopen and remove stamp who and when; a removed one keeps only its id, when and by whom; rights — the recorder all on their own, improvements.manage all on any (REC-02, REC-05)', () => {
  let file = records.add(records.empty(), [draft('Earlier reviews')], tia, at(1), [id(1)])
  file = records.change(file, id(1), draft('Earlier reviews, in week one', { description: 'A first pass.' }), tia, at(2))
  assert.deepEqual(file.improvements[0], item(1, 'Earlier reviews, in week one', { description: 'A first pass.', changedAt: at(2), changedBy: tia }))
  file = records.close(file, id(1), tom, at(3))
  assert.deepEqual([file.improvements[0].status, file.improvements[0].closedAt, file.improvements[0].closedBy], ['closed', at(3), tom])
  assert.equal(records.openCount(file), 0)
  assert.equal(records.titleSuggestions(file).length, 1, 'a closed one stays in the suggestions')
  file = records.reopen(file, id(1), tom, at(4))
  assert.deepEqual(file.improvements[0], item(1, 'Earlier reviews, in week one', { description: 'A first pass.', changedAt: at(4), changedBy: tom }))
  file = records.remove(file, id(1), tom, at(5))
  assert.deepEqual(file.improvements, [{ id: id(1), removedAt: at(5), removedBy: tom }])
  assert.deepEqual(records.listed(file), [])
  assert.deepEqual(records.titleSuggestions(file), [])
  assert.throws(() => records.change(file, id(1), draft('Again'), tia, at(6)), /this improvement is no longer in the list/)
  assert.deepEqual(records.rights({ by: 'Tia Member' }, { name: '  tia   member ', manage: false }), { change: true, close: true, remove: true })
  assert.deepEqual(records.rights({ by: tia }, { name: tom, manage: true }), { change: true, close: true, remove: true })
  assert.deepEqual(records.rights({ by: tia }, { name: tom, manage: false }), { change: false, close: false, remove: false })
  assert.deepEqual(records.rights({ by: tia }, { name: '', manage: false }), { change: false, close: false, remove: false })
})

test('IMP-05 / IMP-02: the list is open first, newest first, with the count of the open ones; titles are suggested by the rules of RSK-03 with the hint in improvements', () => {
  const file = fileOf(item(1, 'Earlier reviews', { at: at(1) }), item(2, 'Shorter stand-ups', { at: at(2), status: 'closed', closedAt: at(3), closedBy: tom }), item(3, 'earlier reviews.', { at: at(4) }), item(4, 'One test rig calendar', { at: at(5) }), { id: id(5), removedAt: at(6), removedBy: tom })
  assert.deepEqual(records.listed(file).map((entry) => entry.id), [id(4), id(3), id(1), id(2)])
  assert.equal(records.openCount(file), 3)
  assert.deepEqual(records.titleSuggestions(file), [{ title: 'Earlier reviews', count: 2 }, { title: 'One test rig calendar', count: 1 }, { title: 'Shorter stand-ups', count: 1 }])
  assert.equal(records.suggestionHint(1), '1 improvement')
  assert.equal(records.suggestionHint(3), '3 improvements')
  const lots = fileOf(...Array.from({ length: 60 }, (_, n) => item(n, `Improvement ${String(n).padStart(2, '0')}`)))
  assert.equal(records.titleSuggestions(lots).length, 50)
  assert.equal(records.statusLabel('closed'), 'Closed')
})

test('IMP-04: an improvement cannot be saved in View as, with sample data, without Git storage, with a read-only token, before the file is read or when it cannot be used, or without a known display name — worded for improvements', () => {
  const env = { viewingAs: false, isSample: false, connected: true, readOnly: false, loaded: true, fileError: '', name: tia }
  assert.equal(records.blocked(env), '')
  assert.match(records.blocked({ ...env, viewingAs: true }), /no improvement is recorded or changed/)
  assert.match(records.blocked({ ...env, isSample: true }), /improvements are not saved to Git/)
  assert.match(records.blocked({ ...env, connected: false }), /Connect Git storage .* to record improvements/)
  assert.match(records.blocked({ ...env, readOnly: true }), /improvements cannot be recorded with it/)
  assert.match(records.blocked({ ...env, fileError: 'it is not JSON' }), /The improvements file in Git storage cannot be used \(it is not JSON\): nothing is saved over it\. Ask a Tool Owner to repair improvements\/improvements\.json\./)
  assert.match(records.blocked({ ...env, loaded: false }), /Reading the improvements/)
  for (const name of ['', mail]) assert.match(records.blocked({ ...env, name }), /Your name is not known yet.*An improvement is always stored with who recorded it/)
  assert.equal(records.listNote(env), '')
  assert.match(records.listNote({ ...env, isSample: true }), /the improvements in Git storage are not read/)
  assert.match(records.listNote({ ...env, connected: false }), /The improvements are kept in Git storage, which is not connected/)
  assert.match(records.listNote({ ...env, fileError: 'it is not JSON' }), /cannot be used \(it is not JSON\)/)
})

test('IMP-06 / IMP-01: no monthly question and no slide of improvements — the kind is not a meeting kind, its module knows nothing of the risk question, and the app opens its pop-up on demand only', () => {
  assert.equal(improvementSpec.meeting, undefined)
  assert.doesNotMatch(readFileSync(new URL('../src/improvements.ts', import.meta.url), 'utf8'), /asked|riskMonth|Meeting\b/)
  const center = readFileSync(new URL('../src/components/RecordCenter.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(center, /riskAskedKey|markAnswered|onRecorded|localStorage/, 'saving an improvement or an AI initiative never marks the month of the risk question')
  // PIR-262: only the team's action slides (usePiMeeting, read only, in the build's job) show the open improvements and AI
  // initiatives; the meeting's own slides do not (PIR-287: the kinds Improvements and AI initiatives are rows of the Slides
  // list, their slides still come with the action slides).
  for (const file of ['piMeeting.ts', 'piMeetingSlides.ts', 'piMeetingPrepare.ts']) assert.doesNotMatch(readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'), /improvements\.json|ai-initiatives\.json|readRecords/, `${file} does not read the improvements or the AI initiatives`)
  const app = appShellSource()
  assert.match(app, /const RecordCenter = lazy\(\(\) => import\('\.\/components\/RecordCenter'\)/, 'loaded on demand (NFR-08)')
  assert.match(app, /\{recordOpen && <Suspense fallback=\{null\}><RecordCenter kind=\{recordOpen\}/, 'mounted — and its file read — only while the pop-up is open')
  assert.doesNotMatch(app, /from '\.\/(records|improvements|aiInitiatives|useRecords)'/)
  // IMP-01, AII-01: the three actions in this order, on Home and in the profile menu of the classic view.
  assert.deepEqual([...app.matchAll(/label: '(Record [A-Za-z ]+)', icon: '＋'/g)].map((match) => match[1]), ['Record Risk', 'Record Improvement', 'Record AI Initiative'])
  assert.match(app, /\.\.\.\(startView === 'classic' \? recordActions : \[\]\)/)
  // NAV-62: Home also gets the pages' buttons (pageButtons) after the Record buttons.
  assert.match(app, /<HomePage tiles=\{homeTiles\} cards=\{homeCards\} name=\{my\.me\.name\}[\s\S]*? records=\{recordActions\} onAddPage=\{onHomeAddPage\}\s+pageButtons=\{homePageButtons\.map\(/)
})
