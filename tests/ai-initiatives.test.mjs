import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initiativeRecords as records, initiativesFile, initiativeSpec, initiativeStatuses, mergeInitiativesText, toolStarters } from '../src/aiInitiatives.ts'
import { improvementRecords } from '../src/improvements.ts'
import { maxRecords } from '../src/records.ts'
import { parseRisks } from '../src/risks.ts'

// AI Initiatives (AII-01…AII-07): the shared records (src/records.ts) with the descriptor of src/aiInitiatives.ts.
// Synthetic names and data only.
const tia = 'Tia Member', tom = 'Tom Owner'
const id = (n) => `a-${String(n).padStart(12, '0')}`
const at = (day, time = '09:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`
const item = (n, title, extra = {}) => ({ id: id(n), title, description: '', features: [], tool: 'Claude', status: 'idea', benefit: '', by: tia, at: at(1), ...extra })
const fileOf = (...initiatives) => ({ schema: 1, kind: 'ai-initiatives', initiatives })
const text = (...initiatives) => JSON.stringify(fileOf(...initiatives))
const draft = (title, extra = {}) => ({ title, description: '', features: [], tool: 'Claude', status: 'idea', benefit: '', ...extra })
const pat = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrst'
const mail = 'tom.owner@example.com'

test('AII-04: the file is ai-initiatives/ai-initiatives.json, schema 1, kind ai-initiatives, list "initiatives"; ids are "a-" and 12 lower-case letters and digits; the fields are stored in the file\'s order, trimmed', () => {
  assert.equal(initiativesFile, 'ai-initiatives/ai-initiatives.json')
  assert.deepEqual(records.empty(), { schema: 1, kind: 'ai-initiatives', initiatives: [] })
  assert.deepEqual(records.parse(null), records.empty())
  for (let n = 0; n < 20; n++) assert.match(records.newId(), /^a-[a-z0-9]{12}$/)
  const saved = records.serialize(records.add(records.empty(), [draft(' Draft  test cases ', { tool: '  Test   Case Copilot ', status: 'trial', benefit: ' A first  draft in minutes ', description: ' Two testers. ', features: [{ id: 9, title: 'Labels' }, { id: 7, title: 'Lab rig' }] })], tia, at(1), [id(1)]))
  assert.deepEqual(JSON.parse(saved), fileOf(item(1, 'Draft test cases', { tool: 'Test Case Copilot', status: 'trial', benefit: 'A first draft in minutes', description: 'Two testers.', features: [{ id: 7, title: 'Lab rig' }, { id: 9, title: 'Labels' }] })))
  assert.deepEqual(Object.keys(JSON.parse(saved)), ['schema', 'kind', 'initiatives'])
  assert.deepEqual(Object.keys(JSON.parse(saved).initiatives[0]), ['id', 'title', 'description', 'features', 'tool', 'status', 'benefit', 'by', 'at'])
  const changed = records.serialize(records.change(records.parse(saved), id(1), draft('Draft test cases', { status: 'in-use' }), tia, at(2)))
  assert.deepEqual(Object.keys(JSON.parse(changed).initiatives[0]), ['id', 'title', 'description', 'features', 'tool', 'status', 'benefit', 'by', 'at', 'changedAt', 'changedBy'])
  assert.doesNotMatch(saved, /@|token|pat\b/i)
})

test('AII-04: read strictly — the rules of the risks file, a tool of 1 to 80 characters, a benefit of at most 200 and one of the four statuses; a file that breaks a rule is not used, with the reason', () => {
  const bad = (value, reason) => assert.throws(() => records.parse(typeof value === 'string' ? value : JSON.stringify(value)), reason)
  bad('{not json', /not JSON/)
  bad([], /not an AI initiatives file/)
  bad({ schema: 2, kind: 'ai-initiatives', initiatives: [] }, /another schema/)
  bad({ schema: 1, kind: 'project-risks', initiatives: [] }, /not of the kind "ai-initiatives"/)
  bad({ schema: 1, kind: 'ai-initiatives', risks: [] }, /no list of AI initiatives/)
  bad(fileOf(...Array.from({ length: maxRecords + 1 }, (_, n) => item(n, 'Draft test cases'))), /more than 1,000 entries/)
  bad(`${text(item(1, 'Draft test cases'))}${' '.repeat(900_000)}`, /larger than 900,000 bytes/)
  bad(fileOf(item(1, '')), /title of 1 to 120/)
  bad(fileOf(item(1, 'Draft test cases', { description: 'x'.repeat(2001) })), /description/)
  bad(fileOf(item(1, 'Draft test cases', { features: Array.from({ length: 21 }, (_, n) => ({ id: n + 1, title: 'F' })) })), /more than 20 Features/)
  for (const tool of ['', '   ', 'x'.repeat(81), 7, undefined]) bad(fileOf(item(1, 'Draft test cases', { tool })), /tool of 1 to 80 characters/)
  for (const benefit of ['x'.repeat(201), 7, undefined]) bad(fileOf(item(1, 'Draft test cases', { benefit })), /benefit of more than 200 characters/)
  for (const status of ['open', 'closed', 'Idea', 'in use', '', undefined]) bad(fileOf(item(1, 'Draft test cases', { status })), /status that is not "idea", "trial", "in-use", "stopped"/)
  bad(fileOf(item(1, 'Draft test cases', { by: mail })), /who recorded it/)
  bad(fileOf(item(1, 'Draft test cases', { changedAt: at(2) })), /who changed it/)
  // There is no Close: closedAt / closedBy, as any unknown field, make the file unusable.
  bad(fileOf(item(1, 'Draft test cases', { closedAt: at(2), closedBy: tom })), /field the file does not have/)
  bad(fileOf(item(1, 'Draft test cases', { url: 'https://example.com' })), /field the file does not have/)
  bad(fileOf({ ...item(1, 'Draft test cases'), id: 'i-000000000001' }), /no usable id/)
  bad(fileOf(item(1, 'Draft test cases'), item(1, 'Other')), /twice/)
  bad(fileOf({ id: id(1), removedAt: at(2), removedBy: tom, tool: 'Claude' }), /removed AI initiative/)
  // An e-mail address in the title, the description, the tool, the benefit or a Feature's title.
  for (const extra of [{ title: `Ask ${mail}` }, { description: `see ${mail}` }, { tool: mail }, { benefit: `Ask ${mail}` }, { features: [{ id: 7, title: `Mailbox ${mail}` }] }]) assert.throws(() => records.parse(text(item(1, 'Draft test cases', extra))), (error) => error.message === `AI initiative ${id(1)} holds an e-mail address`)
  const good = fileOf(item(1, 'Draft test cases', { tool: 'x'.repeat(80), benefit: 'y'.repeat(200), status: 'in-use', changedAt: at(2), changedBy: tia }), item(2, 'Summaries', { status: 'stopped' }), { id: id(3), removedAt: at(4), removedBy: tom })
  assert.deepEqual(records.parse(JSON.stringify(good)), good)
  // Each file is read for itself: it is neither a risks nor an improvements file.
  assert.throws(() => parseRisks(JSON.stringify(good)), /not of the kind "project-risks"/)
  assert.throws(() => improvementRecords.parse(JSON.stringify(good)), /not of the kind "scope-for-improvements"/)
  // useGitStorage.ts and the useGit*.ts parts it is split into (one hook).
  const useGitStorageMain = readFileSync(new URL('../src/useGitStorage.ts', import.meta.url), 'utf8')
  const git = [useGitStorageMain, ...[...useGitStorageMain.matchAll(/^import .* from '\.\/(useGit\w+)'\r?$/gm)].map((part) => readFileSync(new URL(`../src/${part[1]}.ts`, import.meta.url), 'utf8'))].join('\n')
  assert.match(git, /initiatives: \{ path: 'ai-initiatives\/ai-initiatives\.json', name: 'AI initiatives', merge: async \(\) => \(await import\('\.\/aiInitiatives'\)\)\.mergeInitiativesText \}/)
})

test('AII-02: the statuses are exactly Idea, Trial, In use, Stopped; a new block starts at Idea and nothing else is pre-filled; Save to Git says why it is disabled — no title, no tool, a text that is too long', () => {
  assert.deepEqual(initiativeStatuses, [['idea', 'Idea'], ['trial', 'Trial'], ['in-use', 'In use'], ['stopped', 'Stopped']])
  assert.deepEqual(records.emptyDraft(), { title: '', description: '', features: [], tool: '', status: 'idea', benefit: '' })
  assert.equal(records.draftHasText(records.emptyDraft()), false, 'the start status alone is not text')
  assert.equal(records.draftHasText({ ...records.emptyDraft(), status: 'trial' }), false)
  assert.equal(records.draftHasText({ ...records.emptyDraft(), tool: 'Claude' }), true)
  assert.equal(records.draftHasText({ ...records.emptyDraft(), benefit: 'Faster' }), true)
  assert.equal(records.draftsProblem([records.emptyDraft()]), 'The AI initiative has no title.')
  assert.equal(records.draftsProblem([draft('Draft test cases', { tool: '  ' })]), 'The AI initiative has no tool.')
  assert.equal(records.draftsProblem([draft('Draft test cases'), draft('')]), 'AI initiative 2 has no title.')
  assert.equal(records.draftsProblem([draft('Draft test cases'), draft('Summaries', { tool: '' })]), 'AI initiative 2 has no tool.')
  assert.equal(records.draftsProblem([draft('Draft test cases', { tool: 'x'.repeat(81) })]), 'The AI initiative: the tool may be up to 80 characters (it has 81).')
  assert.equal(records.draftsProblem([draft('Draft test cases', { benefit: 'x'.repeat(201) })]), 'The AI initiative: the benefit may be up to 200 characters (it has 201).')
  assert.equal(records.draftsProblem([draft('Draft test cases', { status: 'done' })]), 'The AI initiative has no status.')
  assert.match(records.draftsProblem([draft('Draft test cases', { description: 'x'.repeat(2001) })]), /up to 2,000 characters/)
  assert.equal(records.draftsProblem([draft('Draft test cases', { tool: 'x'.repeat(80), benefit: 'y'.repeat(200) })]), '')
  for (const status of ['idea', 'trial', 'in-use', 'stopped']) assert.equal(records.add(records.empty(), [draft('Draft test cases', { status })], tia, at(1)).initiatives[0].status, status)
  assert.throws(() => records.add(records.empty(), [draft('Draft test cases', { status: 'open' })], tia, at(1)), /has no status/)
  assert.deepEqual(['idea', 'trial', 'in-use', 'stopped'].map(records.statusLabel), ['Idea', 'Trial', 'In use', 'Stopped'])
})

test('AII-05: a text that looks like a secret or holds an e-mail address — in the title, the description, the tool, the benefit or a Feature\'s title — is refused when recorded and when changed, and the text is never in the message', () => {
  const file = records.add(records.empty(), [draft('Draft test cases')], tia, at(1), [id(1)])
  const fields = (value) => [draft(`Key ${value}`.slice(0, 120)), draft('Draft test cases', { description: `see ${value}` }), draft('Draft test cases', { tool: value.slice(0, 80) }), draft('Draft test cases', { benefit: `uses ${value}` }), draft('Draft test cases', { features: [{ id: 9, title: `Rotate ${value}` }] })]
  for (const [secret, found] of [[pat, 'an Azure DevOps PAT'], [`ghp_${'a1'.repeat(20)}`, 'a GitHub token'], [`Bearer ${'abc123'.repeat(5)}`, 'a Bearer token'], ['-----BEGIN RSA PRIVATE KEY-----', 'a private key']]) {
    for (const made of fields(secret)) {
      const refused = (error) => error.message === `Not saved: The AI initiative holds what looks like ${found}. Never put a PAT or a token in an AI initiative.` && !error.message.includes(secret)
      assert.throws(() => records.add(records.empty(), [made], tia, at(1)), refused, found)
      assert.throws(() => records.change(file, id(1), made, tia, at(2)), refused, found)
    }
  }
  const noMail = (error) => /^Not saved: The AI initiative (holds an e-mail address\. Name people by their name only\.|names a Feature whose title holds an e-mail address\. Leave that Feature out\.)$/.test(error.message)
  for (const made of fields(mail)) {
    assert.throws(() => records.add(records.empty(), [made], tia, at(1)), noMail)
    assert.throws(() => records.change(file, id(1), made, tia, at(2)), noMail)
  }
  assert.deepEqual(file.initiatives, [item(1, 'Draft test cases')], 'the initiative stays as it was')
  assert.throws(() => records.add(records.empty(), [draft('Draft test cases')], mail, at(1)), /name is not known yet, and an AI initiative is always stored/)
})

test('AII-05: two saves made meanwhile are merged by id — one added by someone else is kept, the later save wins on the same one, a removal always wins; nothing is saved over a file that cannot be used or past the limits; the commit message names how many and who', () => {
  const base = text(item(1, 'Draft test cases'))
  const mine = text(item(1, 'Draft test cases'), item(2, 'Summaries', { at: at(2) }))
  const theirs = text(item(1, 'Draft test cases'), item(3, 'Review hints', { by: tom, at: at(3), tool: 'GitHub Copilot' }))
  assert.deepEqual(JSON.parse(mergeInitiativesText(base, mine, theirs, true)).initiatives.map((entry) => entry.id), [id(1), id(2), id(3)])
  const trial = text(item(1, 'Draft test cases', { status: 'trial', changedAt: at(4), changedBy: tia })), stopped = text(item(1, 'Draft test cases', { status: 'stopped', changedAt: at(5), changedBy: tia }))
  assert.equal(JSON.parse(mergeInitiativesText(base, trial, stopped, true)).initiatives[0].status, 'trial')
  assert.equal(JSON.parse(mergeInitiativesText(base, trial, stopped, false)).initiatives[0].status, 'stopped')
  const gone = text({ id: id(1), removedAt: at(6), removedBy: tom })
  for (const later of [true, false]) {
    assert.deepEqual(JSON.parse(mergeInitiativesText(base, trial, gone, later)).initiatives, [{ id: id(1), removedAt: at(6), removedBy: tom }])
    assert.deepEqual(JSON.parse(mergeInitiativesText(base, gone, trial, later)).initiatives, [{ id: id(1), removedAt: at(6), removedBy: tom }])
  }
  assert.throws(() => mergeInitiativesText(null, mine, '{broken', true), (error) => error.message === 'Not saved: the AI initiatives file in Git storage cannot be used (it is not JSON). Nothing was saved over it.')
  const many = (from) => text(...Array.from({ length: 600 }, (_, n) => item(from + n, 'Draft test cases')))
  assert.throws(() => mergeInitiativesText(null, many(0), many(600), true), /The AI initiatives file is full \(1,000 entries, removed ones included, or 900,000 bytes\)/)
  assert.throws(() => records.add(fileOf(...Array.from({ length: maxRecords }, (_, n) => item(n, 'Draft test cases'))), [draft('One more')], tia, at(2)), /The AI initiatives file is full/)
  assert.equal(records.commitMessage('recorded', 2, tia), 'AI initiatives: 2 recorded by Tia Member')
  assert.equal(records.commitMessage('changed', 1, 'Ann Lee [by Bob <bob@example.com>]'), 'AI initiatives: 1 changed by Ann Lee by Bob bob@example.com')
  assert.equal(records.commitMessage('removed', 1, '  <Ann>   [Lee]  '), 'AI initiatives: 1 removed by Ann Lee')
})

test('AII-03: the Tool suggestions — the tools recorded (folded, in the spelling recorded first, most used first, then by name), then the starters ChatGPT, Claude, In-house tool that none uses yet; 50 at most; the starters alone while the file was not read', () => {
  assert.deepEqual(toolStarters, ['ChatGPT', 'Claude', 'In-house tool'])
  const starters = [{ title: 'ChatGPT', count: 0 }, { title: 'Claude', count: 0 }, { title: 'In-house tool', count: 0 }]
  assert.deepEqual(records.toolSuggestions(null), starters, 'the file could not be read')
  assert.deepEqual(records.toolSuggestions(records.empty()), starters, 'nothing recorded yet')
  const file = fileOf(
    item(1, 'A', { tool: 'Rig Insight', at: at(1) }), item(2, 'B', { tool: 'claude', at: at(2) }), item(3, 'C', { tool: 'Claude.', at: at(3) }), item(4, 'D', { tool: ' CLAUDE ', at: at(4), status: 'stopped' }),
    item(5, 'E', { tool: 'GitHub Copilot', at: at(5) }), item(6, 'F', { tool: 'rig  insight!', at: at(6) }), item(7, 'G', { tool: 'Bench Bot', at: at(7) }), { id: id(8), removedAt: at(8), removedBy: tom })
  assert.deepEqual(records.toolSuggestions(file), [{ title: 'claude', count: 3 }, { title: 'Rig Insight', count: 2 }, { title: 'Bench Bot', count: 1 }, { title: 'GitHub Copilot', count: 1 }, { title: 'ChatGPT', count: 0 }, { title: 'In-house tool', count: 0 }])
  // A removed initiative's tool leaves the list; a new tool is a suggestion once it is saved.
  const one = records.add(records.empty(), [draft('Draft test cases', { tool: 'Test Case Copilot' })], tia, at(1), [id(1)])
  assert.deepEqual(records.toolSuggestions(one).map((entry) => entry.title), ['Test Case Copilot', 'ChatGPT', 'Claude', 'In-house tool'])
  assert.deepEqual(records.toolSuggestions(records.remove(one, id(1), tia, at(2))), starters)
  const lots = fileOf(...Array.from({ length: 60 }, (_, n) => item(n, 'A', { tool: `Tool ${String(n).padStart(2, '0')}` })))
  assert.equal(records.toolSuggestions(lots).length, 50, 'at most 50 are offered')
  assert.equal(records.toolSuggestions(fileOf(...lots.initiatives.slice(0, 48))).length, 50)
  assert.equal(records.suggestionHint(1), '1 initiative')
  assert.equal(records.suggestionHint(3), '3 initiatives')
  // The titles are suggested by the rules of RSK-03.
  assert.deepEqual(records.titleSuggestions(fileOf(item(1, 'Draft test cases'), item(2, 'draft test cases.', { at: at(2) }), item(3, 'Summaries', { at: at(3) }))), [{ title: 'Draft test cases', count: 2 }, { title: 'Summaries', count: 1 }])
  // The tool is a name only: the modules open no connection.
  for (const file of ['aiInitiatives.ts', 'records.ts']) assert.doesNotMatch(readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'), /fetch\(|https?:\/\/|XMLHttpRequest|WebSocket/)
})

test('AII-06: the list is those not Stopped first, newest first, with their count; Change… sets every field, the Status included, with who and when; a removed one keeps only its id; rights — the recorder Change and Remove on their own, initiatives.manage Change and Remove on any, never Close (REC-02, REC-05)', () => {
  const file = fileOf(item(1, 'Draft test cases', { at: at(1) }), item(2, 'Chatbot', { at: at(5), status: 'stopped' }), item(3, 'Summaries', { at: at(3), status: 'in-use' }), item(4, 'Review hints', { at: at(4), status: 'trial' }), { id: id(5), removedAt: at(6), removedBy: tom })
  assert.deepEqual(records.listed(file).map((entry) => entry.id), [id(4), id(3), id(1), id(2)])
  assert.equal(records.openCount(file), 3)
  let changed = records.change(file, id(1), draft('Draft test cases from requirements', { tool: 'Test Case Copilot', status: 'in-use', benefit: 'Minutes, not hours' }), tia, at(7))
  assert.deepEqual(changed.initiatives[0], item(1, 'Draft test cases from requirements', { tool: 'Test Case Copilot', status: 'in-use', benefit: 'Minutes, not hours', changedAt: at(7), changedBy: tia }))
  changed = records.change(changed, id(1), draft('Draft test cases from requirements', { tool: 'Test Case Copilot', status: 'stopped' }), tia, at(8))
  assert.deepEqual([changed.initiatives[0].status, changed.initiatives[0].changedAt], ['stopped', at(8)])
  assert.equal(records.openCount(changed), 2)
  const removed = records.remove(changed, id(1), tom, at(9))
  assert.deepEqual(removed.initiatives[0], { id: id(1), removedAt: at(9), removedBy: tom })
  assert.throws(() => records.change(removed, id(1), draft('Again'), tia, at(10)), /this AI initiative is no longer in the list/)
  assert.deepEqual(records.rights({ by: 'Tia Member' }, { name: ' tia  MEMBER ', manage: false }), { change: true, close: false, remove: true })
  assert.deepEqual(records.rights({ by: tia }, { name: tia, manage: true }), { change: true, close: false, remove: true })
  assert.deepEqual(records.rights({ by: tia }, { name: tom, manage: true }), { change: true, close: false, remove: true })
  assert.deepEqual(records.rights({ by: tia }, { name: tom, manage: false }), { change: false, close: false, remove: false })
})

test('AII-05 / AII-07: an AI initiative cannot be saved in the cases of RSK-07, worded for AI initiatives; there is no monthly question and no slide', () => {
  const env = { viewingAs: false, isSample: false, connected: true, readOnly: false, loaded: true, fileError: '', name: tia }
  assert.equal(records.blocked(env), '')
  assert.match(records.blocked({ ...env, viewingAs: true }), /no AI initiative is recorded or changed/)
  assert.match(records.blocked({ ...env, isSample: true }), /AI initiatives are not saved to Git/)
  assert.match(records.blocked({ ...env, connected: false }), /to record AI initiatives/)
  assert.match(records.blocked({ ...env, readOnly: true }), /AI initiatives cannot be recorded with it/)
  assert.match(records.blocked({ ...env, fileError: 'it is not JSON' }), /The AI initiatives file in Git storage cannot be used \(it is not JSON\).*repair ai-initiatives\/ai-initiatives\.json\./)
  assert.match(records.blocked({ ...env, loaded: false }), /Reading the AI initiatives/)
  assert.match(records.blocked({ ...env, name: '' }), /An AI initiative is always stored with who recorded it/)
  assert.match(records.listNote({ ...env, connected: false }), /The AI initiatives are kept in Git storage/)
  assert.equal(initiativeSpec.meeting, undefined)
  assert.doesNotMatch(readFileSync(new URL('../src/aiInitiatives.ts', import.meta.url), 'utf8'), /asked|riskMonth|localStorage|'risks\/risks\.json'/)
})
