import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { addRisks, answeredMonth, changeRisk, closeRisk, draftsProblem, emptyRisks, featureChoices, featureLabel, featureTitles, isRemoved, listedRisks, maxRiskAskedPeople, maxRisks, maxRisksBytes, mergeRisksText, newRiskId, openRiskCount, parseRiskAsked, parseRisks, removeRisk, reopenRisk, riskAskedKey, riskBlocked, riskCommitMessage, riskMonth, riskMonthName, riskQuestionDue, riskRights, risksFile, risksForMeeting, risksListNote, riskTitleKey, serializeRisks, suggestionHint, titleSuggestions, withAnswered } from '../src/risks.ts'
import { themeKey } from '../src/piMeeting.ts'

// Project risks (RSK-01…RSK-11): the pure rules of src/risks.ts. Synthetic names and data only.
const tia = 'Tia Member', tom = 'Tom Owner', rita = 'Rita Gomez'
const id = (n) => `r-${String(n).padStart(12, '0')}`
const at = (day, time = '09:00:00') => `2026-12-${String(day).padStart(2, '0')}T${time}Z`
const risk = (n, title, extra = {}) => ({ id: id(n), title, description: '', features: [], by: tia, at: at(1), status: 'open', ...extra })
const fileOf = (...risks) => ({ schema: 1, kind: 'project-risks', risks })
const text = (...risks) => JSON.stringify(fileOf(...risks))
const draft = (title, extra = {}) => ({ title, description: '', features: [], ...extra })
const pat = 'abcdefghijklmnopqrstuvwxyz234567abcdefghijklmnopqrst'

test('RSK-05: the file is one path, schema 1, kind project-risks; a missing or empty file is an empty list; ids are "r-" and 12 lower-case letters and digits', () => {
  assert.equal(risksFile, 'risks/risks.json')
  assert.deepEqual(parseRisks(null), emptyRisks())
  assert.deepEqual(parseRisks(''), emptyRisks())
  assert.deepEqual(emptyRisks(), { schema: 1, kind: 'project-risks', risks: [] })
  for (let n = 0; n < 50; n++) assert.match(newRiskId(), /^r-[a-z0-9]{12}$/)
  assert.equal(newRiskId(() => [0, 1, 25, 26, 35, 36, 255, 254, 253, 252, 2, 3, 4, 5, 6, 7]), 'r-abz09acdefgh', 'values of 252 and more are drawn again')
})

test('RSK-05: read strictly — not JSON, another schema or kind, too many entries, too large or an entry that breaks a rule is not used, with the reason', () => {
  const bad = (value, reason) => assert.throws(() => parseRisks(typeof value === 'string' ? value : JSON.stringify(value)), reason)
  bad('{not json', /not JSON/)
  bad([], /not a risks file/)
  bad({ schema: 2, kind: 'project-risks', risks: [] }, /another schema/)
  bad({ schema: 1, kind: 'my-story-templates', risks: [] }, /kind/)
  bad({ schema: 1, kind: 'project-risks' }, /no list of risks/)
  bad({ schema: 1, kind: 'project-risks', risks: [], people: {} }, /no list of risks/)
  bad(fileOf(...Array.from({ length: maxRisks + 1 }, (_, n) => risk(n, 'Supplier late'))), /more than 1,000 entries/)
  bad(`${text(risk(1, 'Supplier late'))}${' '.repeat(maxRisksBytes)}`, /larger than 900,000 bytes/)
  bad(fileOf(risk(1, '')), /title of 1 to 120/)
  bad(fileOf(risk(1, 'x'.repeat(121))), /title of 1 to 120/)
  bad(fileOf(risk(1, 'Supplier late', { description: 'x'.repeat(2001) })), /description/)
  bad(fileOf(risk(1, 'Supplier late', { features: Array.from({ length: 21 }, (_, n) => ({ id: n + 1, title: 'F' })) })), /more than 20 Features/)
  for (const feature of [{ id: 0, title: 'F' }, { id: 1.5, title: 'F' }, { id: '7', title: 'F' }, { id: 7 }, { id: 7, title: 'x'.repeat(301) }, { id: 7, title: 'F', url: 'https://example.com' }]) bad(fileOf(risk(1, 'Supplier late', { features: [feature] })), /Feature that is not usable/)
  bad(fileOf(risk(1, 'Supplier late', { features: [{ id: 7, title: 'F' }, { id: 7, title: 'F' }] })), /Feature that is not usable/)
  bad(fileOf(risk(1, 'Supplier late', { by: 'x'.repeat(257) })), /who recorded it/)
  bad(fileOf(risk(1, 'Supplier late', { at: '2026-12-01 09:00' })), /who recorded it/)
  bad(fileOf(risk(1, 'Supplier late', { status: 'done' })), /neither open nor closed/)
  bad(fileOf(risk(1, 'Supplier late', { status: 'closed' })), /who closed it/)
  bad(fileOf(risk(1, 'Supplier late', { closedAt: at(2), closedBy: tom })), /who closed it/)
  bad(fileOf(risk(1, 'Supplier late', { changedAt: at(2) })), /who changed it/)
  bad(fileOf({ ...risk(1, 'Supplier late'), id: 'R-000000000001' }), /no usable id/)
  bad(fileOf(risk(1, 'Supplier late'), risk(1, 'Other')), /twice/)
  bad(fileOf({ id: id(1), removedAt: at(2) }), /removed risk/)
  bad(fileOf({ id: id(1), removedAt: at(2), removedBy: tom, title: 'Supplier late' }), /removed risk/)
  const good = fileOf(risk(1, 'Supplier late', { description: 'Two weeks.', features: [{ id: 7, title: 'Lab rig' }], changedAt: at(2), changedBy: tia }), risk(2, 'Budget', { status: 'closed', closedAt: at(3), closedBy: tom }), { id: id(3), removedAt: at(4), removedBy: tom })
  assert.deepEqual(parseRisks(JSON.stringify(good)), good)
})

test('RSK-05: the file never holds an e-mail address, an identity id, a PAT or a token — a name that is an e-mail address or an unknown field makes it unusable', () => {
  assert.throws(() => parseRisks(text(risk(1, 'Supplier late', { by: 'tia.member@example.com' }))), /who recorded it/)
  assert.throws(() => parseRisks(text(risk(1, 'Supplier late', { email: 'tia.member@example.com' }))), /field the file does not have/)
  assert.throws(() => parseRisks(text(risk(1, 'Supplier late', { byId: '7f3c' }))), /field the file does not have/)
  assert.throws(() => addRisks(emptyRisks(), [draft('Supplier late')], 'tia.member@example.com', at(1)), /name is not known/)
  const saved = serializeRisks(addRisks(emptyRisks(), [draft('Supplier late', { description: 'Two weeks.', features: [{ id: 7, title: 'Lab rig' }] })], tia, at(1), [id(1)]))
  assert.deepEqual(Object.keys(JSON.parse(saved)), ['schema', 'kind', 'risks'])
  assert.deepEqual(Object.keys(JSON.parse(saved).risks[0]), ['id', 'title', 'description', 'features', 'by', 'at', 'status'])
  assert.doesNotMatch(saved, /@|token|pat\b/i)
})

test('RSK-02: Save to Git says why it is disabled — a block without a title, a text that is too long, more than 20 Features', () => {
  assert.equal(draftsProblem([draft('Supplier late')]), '')
  assert.equal(draftsProblem([draft('  ')]), 'The risk has no title.')
  assert.equal(draftsProblem([draft('Supplier late'), draft('')]), 'Risk 2 has no title.')
  assert.match(draftsProblem([draft('x'.repeat(121))]), /title may be up to 120 characters \(it has 121\)/)
  assert.match(draftsProblem([draft('a'), draft('b', { description: 'x'.repeat(2001) })]), /^Risk 2: the description may be up to 2,000 characters/)
  assert.match(draftsProblem([draft('a', { features: Array.from({ length: 21 }, (_, n) => ({ id: n + 1, title: 'F' })) })]), /at most 20 Features/)
})

test('RSK-06: a save adds every block as an open risk of the recorder, trimmed, with each Feature\'s ID and title, in one file; the commit message names how many and who', () => {
  const file = addRisks(emptyRisks(), [draft('  Supplier   late ', { description: ' Two weeks. ', features: [{ id: 9, title: 'Fixture  library' }, { id: 7, title: 'Lab rig' }, { id: 9, title: 'Fixture library' }] }), draft('Budget')], ` ${tia} `, at(1), [id(1), id(2)])
  assert.deepEqual(file.risks, [
    { id: id(1), title: 'Supplier late', description: 'Two weeks.', features: [{ id: 7, title: 'Lab rig' }, { id: 9, title: 'Fixture library' }], by: tia, at: at(1), status: 'open' },
    { id: id(2), title: 'Budget', description: '', features: [], by: tia, at: at(1), status: 'open' },
  ])
  assert.deepEqual(parseRisks(serializeRisks(file)), file)
  assert.equal(riskCommitMessage('recorded', 2, tia), 'Risks: 2 recorded by Tia Member')
  assert.equal(riskCommitMessage('closed', 1, tom), 'Risks: 1 closed by Tom Owner')
  assert.throws(() => addRisks(emptyRisks(), [draft('a'), draft('')], tia, at(1)), /Not saved: Risk 2 has no title/)
  assert.throws(() => addRisks(emptyRisks(), [], tia, at(1)), /no risk to save/)
  assert.match(addRisks(emptyRisks(), [draft('a')], tia, at(1)).risks[0].id, /^r-[a-z0-9]{12}$/)
})

test('RSK-06: a save that would pass 1,000 entries or 900,000 bytes is refused with the reason and nothing is written', () => {
  const fullFile = fileOf(...Array.from({ length: maxRisks }, (_, n) => risk(n, 'Supplier late')))
  assert.throws(() => addRisks(fullFile, [draft('One more')], tia, at(2)), /The risks file is full \(1,000 entries, removed ones included, or 900,000 bytes\)/)
  const large = fileOf(...Array.from({ length: 410 }, (_, n) => risk(n, 'Supplier late', { description: 'x'.repeat(2000) })))
  assert.ok(serializeRisks(large).length < maxRisksBytes)
  assert.throws(() => addRisks(large, Array.from({ length: 20 }, () => draft('One more', { description: 'x'.repeat(2000) })), tia, at(2)), /The risks file is full/)
  assert.throws(() => serializeRisks(fileOf(...Array.from({ length: maxRisks + 1 }, (_, n) => risk(n, 'a')))), /The risks file is full/)
})

test('RSK-06: text that looks like a secret (STT-06) is refused with what was found, and the text is never in the message', () => {
  for (const [secret, found] of [[pat, 'an Azure DevOps PAT'], [`ghp_${'a1'.repeat(20)}`, 'a GitHub token'], [`Bearer ${'abc123'.repeat(5)}`, 'a Bearer token'], ['-----BEGIN RSA PRIVATE KEY-----', 'a private key']]) {
    for (const made of [draft(`Key ${secret}`.slice(0, 120)), draft('Supplier late', { description: `see ${secret}` })]) {
      if (!made.title.includes(secret) && !made.description.includes(secret)) continue
      assert.throws(() => addRisks(emptyRisks(), [made], tia, at(1)), (error) => error.message.includes(found) && !error.message.includes(secret), found)
    }
  }
  const file = addRisks(emptyRisks(), [draft('Supplier late')], tia, at(1), [id(1)])
  assert.throws(() => changeRisk(file, id(1), draft('Supplier late', { description: pat }), tia, at(2)), /an Azure DevOps PAT/)
})

// RSK-05 (security review): an e-mail address typed into the text of a risk — not only one in a name — never reaches the file.
test('RSK-05: a risk whose title or description holds an e-mail address is refused when it is recorded and when it is changed — the message never holds the text — and a file that holds one cannot be used', () => {
  const mail = 'tom.owner@example.com'
  const refused = (error) => /^Not saved: .* holds an e-mail address\. Name people by their name only\.$/.test(error.message) && !error.message.includes(mail) && !error.message.includes('@') && !error.message.includes('Supplier')
  const drafts = [draft(`Supplier late — ask ${mail}`), draft('Supplier late', { description: `Supplier contact:\n${mail} knows the dates.` })]
  for (const made of drafts) assert.throws(() => addRisks(emptyRisks(), [made], tia, at(1)), refused)
  // One of several blocks: the message names the block, nothing is added.
  assert.throws(() => addRisks(emptyRisks(), [draft('Rig late'), drafts[0]], tia, at(1)), (error) => refused(error) && error.message.startsWith('Not saved: Risk 2 holds'))
  // Changed: refused as well, and the risk stays as it was.
  const file = addRisks(emptyRisks(), [draft('Supplier late', { description: 'Two weeks.' })], tia, at(1), [id(1)])
  for (const made of drafts) assert.throws(() => changeRisk(file, id(1), made, tia, at(2)), (error) => refused(error) && error.message.startsWith('Not saved: The risk holds'))
  assert.deepEqual(file.risks, [risk(1, 'Supplier late', { description: 'Two weeks.' })])
  // Not an address: an "@" on its own or a mention without a domain is text.
  assert.equal(addRisks(emptyRisks(), [draft('Rig booked @ the lab', { description: 'Ask @Tom about 2 @ 3 pm.' })], tia, at(1), [id(2)]).risks.length, 1)
  // The file: a risk that holds one in its title or description makes the whole file unusable (nothing of it is used).
  assert.throws(() => parseRisks(text(risk(1, `Ask ${mail}`))), (error) => error.message === `risk ${id(1)} holds an e-mail address` && !error.message.includes(mail))
  assert.throws(() => parseRisks(text(risk(2, 'Rig late'), risk(1, 'Supplier late', { description: `see ${mail}` }))), (error) => error.message === `risk ${id(1)} holds an e-mail address`)
  assert.throws(() => serializeRisks(fileOf(risk(1, 'Supplier late', { description: mail }))), /holds an e-mail address/)
  // …and the merge never saves over it nor writes it.
  assert.throws(() => mergeRisksText(null, text(risk(2, 'Rig late')), text(risk(1, `Ask ${mail}`)), true), (error) => error.message === `Not saved: the risks file in Git storage cannot be used (risk ${id(1)} holds an e-mail address). Nothing was saved over it.`)
})

test('RSK-06: a Feature title that looks like a secret (STT-06) is refused when the risk is recorded and when it is changed, and the title is never in the message', () => {
  for (const [secret, found] of [[pat, 'an Azure DevOps PAT'], [`ghp_${'a1'.repeat(20)}`, 'a GitHub token'], [`Bearer ${'abc123'.repeat(5)}`, 'a Bearer token'], ['-----BEGIN RSA PRIVATE KEY-----', 'a private key']]) {
    const made = draft('Supplier late', { description: 'Two weeks.', features: [{ id: 7, title: 'Lab rig' }, { id: 9, title: `Rotate ${secret}` }] })
    const refused = (error) => error.message === `Not saved: The risk holds what looks like ${found}. Never put a PAT or a token in a risk.` && !error.message.includes(secret) && !error.message.includes('Rotate')
    assert.throws(() => addRisks(emptyRisks(), [made], tia, at(1)), refused, found)
    const file = addRisks(emptyRisks(), [draft('Supplier late', { features: [{ id: 7, title: 'Lab rig' }] })], tia, at(1), [id(1)])
    assert.throws(() => changeRisk(file, id(1), made, tia, at(2)), refused, found)
    assert.deepEqual(file.risks[0].features, [{ id: 7, title: 'Lab rig' }], 'the risk stays as it was')
  }
  // A Feature title without one is stored as it is.
  assert.deepEqual(addRisks(emptyRisks(), [draft('Supplier late', { features: [{ id: 9, title: 'Rotate the PAT of the build agent' }] })], tia, at(1), [id(1)]).risks[0].features, [{ id: 9, title: 'Rotate the PAT of the build agent' }])
})

test('RSK-06: the commit message names the person without the characters [ ] < >, so a display name cannot pose as the "[by …]" suffix of a save', () => {
  assert.equal(riskCommitMessage('recorded', 1, 'Ann Lee [by Bob Other]'), 'Risks: 1 recorded by Ann Lee by Bob Other')
  assert.equal(riskCommitMessage('changed', 1, 'Ann Lee [by Bob Other <bob.other@example.com>]'), 'Risks: 1 changed by Ann Lee by Bob Other bob.other@example.com')
  assert.equal(riskCommitMessage('removed', 3, '  <Ann>   [Lee]  '), 'Risks: 3 removed by Ann Lee')
  for (const kind of ['recorded', 'changed', 'closed', 'reopened', 'removed']) assert.doesNotMatch(riskCommitMessage(kind, 2, 'A[n]n <L>ee [by X]'), /[[\]<>]/)
  assert.equal(riskCommitMessage('reopened', 1, "Tia O'Member-Lee (QE)"), "Risks: 1 reopened by Tia O'Member-Lee (QE)", 'other characters of a name are kept')
})

test('RSK-06: two saves made meanwhile are merged by id — a risk added by someone else is kept, and where both changed the same risk the later save wins', () => {
  const base = serializeRisks(fileOf(risk(1, 'Supplier late')))
  const mine = serializeRisks(addRisks(parseRisks(base), [draft('Budget')], tia, at(2), [id(2)]))
  const theirs = serializeRisks(addRisks(parseRisks(base), [draft('Staffing')], tom, at(2, '08:00:00'), [id(3)]))
  assert.deepEqual(parseRisks(mergeRisksText(base, mine, theirs, true)).risks.map((entry) => entry.title).sort(), ['Budget', 'Staffing', 'Supplier late'])
  // Both changed risk 1: the later save's version is kept, whichever side it is.
  const mineChanged = serializeRisks(changeRisk(parseRisks(base), id(1), draft('Supplier very late'), tia, at(3)))
  const theirsClosed = serializeRisks(closeRisk(parseRisks(base), id(1), tom, at(3)))
  assert.equal(parseRisks(mergeRisksText(base, mineChanged, theirsClosed, true)).risks[0].title, 'Supplier very late')
  assert.equal(parseRisks(mergeRisksText(base, mineChanged, theirsClosed, false)).risks[0].status, 'closed')
  // Without a base (the file was never read here) both sides' risks stay.
  assert.equal(parseRisks(mergeRisksText(null, mine, theirs, true)).risks.length, 3)
  // The same text on every computer: the entries by time, then id.
  assert.equal(mergeRisksText(base, mine, theirs, true), mergeRisksText(base, theirs, mine, false))
})

test('RSK-05 / RSK-06: the merge never saves over a file that cannot be used, nor past the limits', () => {
  const base = serializeRisks(fileOf(risk(1, 'Supplier late')))
  const mine = serializeRisks(addRisks(parseRisks(base), [draft('Budget')], tia, at(2), [id(2)]))
  assert.throws(() => mergeRisksText(base, mine, '{broken', true), /cannot be used \(it is not JSON\)\. Nothing was saved over it/)
  assert.throws(() => mergeRisksText(base, mine, JSON.stringify({ schema: 2, kind: 'project-risks', risks: [] }), true), /cannot be used/)
  const theirsFull = serializeRisks(fileOf(...Array.from({ length: maxRisks }, (_, n) => risk(n + 10, 'Staffing'))))
  assert.throws(() => mergeRisksText(null, mine, theirsFull, true), /The risks file is full/)
})

test('RSK-09: a removed risk keeps only its id, when and by whom — and a save made meanwhile cannot bring it back', () => {
  const file = fileOf(risk(1, 'Supplier late', { description: 'Two weeks.', features: [{ id: 7, title: 'Lab rig' }] }), risk(2, 'Budget'))
  const removed = removeRisk(file, id(1), tom, at(5))
  assert.deepEqual(removed.risks[0], { id: id(1), removedAt: at(5), removedBy: tom })
  assert.ok(isRemoved(removed.risks[0]))
  assert.doesNotMatch(serializeRisks(removed), /Supplier late|Two weeks|Lab rig/)
  assert.deepEqual(listedRisks(removed).map((entry) => entry.title), ['Budget'])
  assert.deepEqual(titleSuggestions(removed).map((entry) => entry.title), ['Budget'])
  assert.deepEqual(risksForMeeting(removed, [7]).map((entry) => entry.title), ['Budget'])
  assert.throws(() => closeRisk(removed, id(1), tom, at(6)), /no longer in the list/)
  // Someone changed the risk meanwhile, and saves later: the removal stays, on whichever side it is.
  const base = serializeRisks(file), gone = serializeRisks(removed), changed = serializeRisks(changeRisk(file, id(1), draft('Supplier very late'), tia, at(6)))
  for (const [mine, theirs, mineLater] of [[changed, gone, true], [changed, gone, false], [gone, changed, true], [gone, changed, false]]) {
    const merged = parseRisks(mergeRisksText(base, mine, theirs, mineLater))
    assert.deepEqual(merged.risks.find((entry) => entry.id === id(1)), { id: id(1), removedAt: at(5), removedBy: tom })
    assert.equal(merged.risks.length, 2)
  }
})

test('RSK-09: change, close and reopen stamp who and when; a closed risk stays in the list and the suggestions', () => {
  const file = fileOf(risk(1, 'Supplier late'))
  const changed = changeRisk(file, id(1), draft('Supplier very late', { description: 'Four weeks.', features: [{ id: 7, title: 'Lab rig' }] }), tia, at(2))
  assert.deepEqual(changed.risks[0], { id: id(1), title: 'Supplier very late', description: 'Four weeks.', features: [{ id: 7, title: 'Lab rig' }], by: tia, at: at(1), status: 'open', changedAt: at(2), changedBy: tia })
  const closed = closeRisk(changed, id(1), tom, at(3))
  assert.deepEqual([closed.risks[0].status, closed.risks[0].closedAt, closed.risks[0].closedBy], ['closed', at(3), tom])
  assert.deepEqual(listedRisks(closed).map((entry) => entry.title), ['Supplier very late'])
  assert.deepEqual(titleSuggestions(closed).map((entry) => entry.title), ['Supplier very late'])
  assert.equal(openRiskCount(closed), 0)
  const reopened = reopenRisk(closed, id(1), tom, at(4))
  assert.deepEqual(reopened.risks[0], { id: id(1), title: 'Supplier very late', description: 'Four weeks.', features: [{ id: 7, title: 'Lab rig' }], by: tia, at: at(1), status: 'open', changedAt: at(4), changedBy: tom })
  assert.deepEqual(parseRisks(serializeRisks(reopened)), reopened)
  assert.throws(() => changeRisk(file, id(1), draft(''), tia, at(2)), /has no title/)
  assert.throws(() => changeRisk(file, id(9), draft('x'), tia, at(2)), /no longer in the list/)
})

test('RSK-09, REC-02, REC-05: rights — the recorder (display name, letter case and outer spaces ignored) can Change, Close / Reopen and Remove their own; risks.manage can Change, Close / Reopen and Remove any', () => {
  const mine = risk(1, 'Supplier late', { by: tia })
  assert.deepEqual(riskRights(mine, { name: '  tia MEMBER ', manage: false }), { change: true, close: true, remove: true })
  assert.deepEqual(riskRights(mine, { name: tom, manage: false }), { change: false, close: false, remove: false })
  assert.deepEqual(riskRights(mine, { name: tom, manage: true }), { change: true, close: true, remove: true })
  assert.deepEqual(riskRights(mine, { name: tia, manage: true }), { change: true, close: true, remove: true })
  assert.deepEqual(riskRights(mine, { name: '', manage: false }), { change: false, close: false, remove: false })
})

test('RSK-08: everyone sees every risk that is not removed — open first, newest first — with the Features\' titles by ID and the count of open risks', () => {
  const file = fileOf(risk(1, 'Old open', { at: at(1) }), risk(2, 'Closed late', { at: at(9), status: 'closed', closedAt: at(10), closedBy: tom }), risk(3, 'New open', { at: at(5), by: tom, features: [{ id: 9, title: 'Fixture library' }, { id: 7, title: 'Lab rig' }, { id: 11, title: '' }] }), { id: id(4), removedAt: at(6), removedBy: tom })
  assert.deepEqual(listedRisks(file).map((entry) => entry.title), ['New open', 'Old open', 'Closed late'])
  assert.equal(openRiskCount(file), 2)
  assert.equal(featureTitles(file.risks[2]), 'Lab rig, Fixture library, #11')
  assert.equal(risksListNote({ isSample: true, connected: true, loaded: true, fileError: '' }), 'Synthetic sample data is loaded: the risks in Git storage are not read.')
  assert.match(risksListNote({ isSample: false, connected: false, loaded: false, fileError: '' }), /not connected/)
  assert.match(risksListNote({ isSample: false, connected: true, loaded: true, fileError: 'it is not JSON' }), /cannot be used \(it is not JSON\)/)
  assert.equal(risksListNote({ isSample: false, connected: true, loaded: true, fileError: '' }), '')
})

test('RSK-03: suggested titles — the recorded titles of open and closed risks, most used first, then by title (letter case ignored)', () => {
  const file = fileOf(risk(1, 'supplier late'), risk(2, 'Budget'), risk(3, 'Staffing', { status: 'closed', closedAt: at(2), closedBy: tom }), risk(4, 'Staffing'), risk(5, 'alignment'), { id: id(6), removedAt: at(3), removedBy: tom })
  assert.deepEqual(titleSuggestions(file), [{ title: 'Staffing', count: 2 }, { title: 'alignment', count: 1 }, { title: 'Budget', count: 1 }, { title: 'supplier late', count: 1 }])
  assert.deepEqual(titleSuggestions(emptyRisks()), [])
  assert.equal(suggestionHint(3), '3 risks')
  assert.equal(suggestionHint(1), '1 risk')
})

test('RSK-03: titles that differ only in letter case, spaces or a final full stop, colon, semicolon or exclamation mark are one suggestion (the rule of PIR-199), in the spelling recorded first', () => {
  const variants = ['Supplier late', 'supplier  LATE.', ' Supplier late! ', 'Supplier late:', 'Supplier late;']
  for (const title of [...variants, 'Supplier late?', 'Supplier, late']) assert.equal(riskTitleKey(title), themeKey(title), title)
  const file = fileOf(...variants.map((title, n) => risk(n + 1, title.trim(), { at: at(9 - n) })), risk(8, 'Supplier late?', { at: at(1) }))
  assert.deepEqual(titleSuggestions(file), [{ title: 'Supplier late;', count: 5 }, { title: 'Supplier late?', count: 1 }], 'the spelling of the risk recorded first (the earliest time)')
})

test('RSK-03: at most 50 suggestions are offered', () => {
  const file = fileOf(...Array.from({ length: 70 }, (_, n) => risk(n, `Title ${String(n).padStart(2, '0')}`)), risk(99, 'Title 69'))
  const list = titleSuggestions(file)
  assert.equal(list.length, 50)
  assert.deepEqual(list[0], { title: 'Title 69', count: 2 })
  assert.equal(list[49].title, 'Title 48')
})

test('RSK-04: the Features offered — not Removed, once per ID, those assigned to the person first, then the others, by ID, as "#id title"', () => {
  const item = (n, title, extra = {}) => ({ id: n, title, workItemType: 'Feature', state: 'Active', assignedTo: tom, assignedToEmail: 'tom.owner@example.com', ...extra })
  const items = [item(30, 'Thirty'), item(10, 'Ten'), item(20, 'Mine by email', { assignedTo: tia, assignedToEmail: 'Tia.Member@example.com' }), item(40, 'Gone', { state: 'Removed' }), item(50, 'A story', { workItemType: 'User Story' }), item(25, 'Mine by name', { assignedTo: 'tia member', assignedToEmail: undefined }), item(10, 'Ten')]
  const choices = featureChoices(items, { email: 'tia.member@example.com', name: tia })
  assert.deepEqual(choices.map((feature) => feature.id), [20, 25, 10, 30])
  assert.equal(featureLabel(choices[0]), '#20 Mine by email')
  assert.deepEqual(featureChoices(items, {}).map((feature) => feature.id), [10, 20, 25, 30])
  assert.deepEqual(featureChoices([], { name: tia }), [])
})

test('RSK-07: a risk cannot be saved in View as, with sample data, without Git storage, with a read-only token, before the file is read or when it cannot be used, or without a known display name', () => {
  const ok = { viewingAs: false, isSample: false, connected: true, readOnly: false, loaded: true, fileError: '', name: tia }
  assert.equal(riskBlocked(ok), '')
  assert.match(riskBlocked({ ...ok, viewingAs: true }), /Viewing as someone else/)
  assert.match(riskBlocked({ ...ok, isSample: true }), /sample data/)
  assert.match(riskBlocked({ ...ok, connected: false }), /Connect Git storage/)
  assert.match(riskBlocked({ ...ok, readOnly: true }), /can read but not save/)
  assert.match(riskBlocked({ ...ok, loaded: false }), /Reading the risks/)
  assert.match(riskBlocked({ ...ok, fileError: 'it is not JSON' }), /cannot be used \(it is not JSON\): nothing is saved over it/)
  assert.match(riskBlocked({ ...ok, name: '' }), /^Your name is not known yet/)
  assert.match(riskBlocked({ ...ok, name: 'tia.member@example.com' }), /an e-mail address is never used in its place/)
})

test('RSK-10: the monthly question is asked only when a risk could be saved, the month is not answered, it was not asked in this page load and nothing it waits for is open', () => {
  const due = { blocked: '', email: 'tia.member@example.com', month: '2026-12', answered: '2026-11', askedThisLoad: false, waiting: false }
  assert.equal(riskQuestionDue(due), true)
  assert.equal(riskQuestionDue({ ...due, answered: '' }), true)
  assert.equal(riskQuestionDue({ ...due, answered: '2026-12' }), false, 'answered this month')
  assert.equal(riskQuestionDue({ ...due, askedThisLoad: true }), false, 'once per page load')
  assert.equal(riskQuestionDue({ ...due, waiting: true }), false, 'the guided tour, Get started or the Streams prompt is open')
  assert.equal(riskQuestionDue({ ...due, email: '' }), false)
  const ok = { viewingAs: false, isSample: false, connected: true, readOnly: false, loaded: true, fileError: '', name: tia }
  for (const change of [{ viewingAs: true }, { isSample: true }, { connected: false }, { readOnly: true }, { loaded: false }, { fileError: 'it is not JSON' }, { name: '' }]) assert.equal(riskQuestionDue({ ...due, blocked: riskBlocked({ ...ok, ...change }) }), false, JSON.stringify(change))
  assert.equal(riskMonth(new Date(2026, 11, 7, 23, 30)), '2026-12', 'the month of the computer\'s own date')
  assert.equal(riskMonth(new Date(2027, 0, 1, 0, 5)), '2027-01')
  assert.equal(riskMonthName('2026-12'), 'December 2026')
})

test('RSK-11: the answered month per person — keyed by the work e-mail, at most 20 people, read strictly; a mark that cannot be read counts as not answered', () => {
  assert.equal(riskAskedKey, 'demand-planning-risk-asked-v1')
  let marks = parseRiskAsked(null)
  assert.deepEqual(marks, { schema: 1, people: {} })
  marks = withAnswered(marks, ' Tia.Member@Example.com ', '2026-12')
  assert.deepEqual(marks.people, { 'tia.member@example.com': '2026-12' })
  assert.equal(answeredMonth(marks, 'TIA.member@example.com'), '2026-12')
  assert.equal(answeredMonth(marks, 'tom.owner@example.com'), '', 'a second person on this browser is asked themselves')
  assert.deepEqual(parseRiskAsked(JSON.stringify(marks)), marks)
  for (const raw of ['{broken', '[]', JSON.stringify({ schema: 2, people: marks.people }), JSON.stringify({ schema: 1, people: [] })]) assert.deepEqual(parseRiskAsked(raw).people, {})
  assert.deepEqual(parseRiskAsked(JSON.stringify({ schema: 1, people: { 'not an email': '2026-12', 'tom.owner@example.com': 'December', 'rita.gomez@example.com': '2026-11' } })).people, { 'rita.gomez@example.com': '2026-11' })
  assert.deepEqual(withAnswered(marks, '', '2026-12'), marks)
  for (let n = 0; n < 25; n++) marks = withAnswered(marks, `person${n}@example.com`, '2026-12')
  assert.equal(Object.keys(marks.people).length, maxRiskAskedPeople)
  assert.equal(answeredMonth(marks, 'person24@example.com'), '2026-12')
  assert.equal(answeredMonth(marks, 'tia.member@example.com'), '', 'the oldest are dropped')
  assert.equal(Object.keys(parseRiskAsked(JSON.stringify(marks)).people).length, 20)
})

test('RSK-11: the mark is kept in this browser only — the risks file and its module never hold it, and the Git path is the risks file alone', () => {
  const source = readFileSync(new URL('../src/risks.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /localStorage|sessionStorage/, 'pure: the component reads and writes the mark')
  // useGitStorage.ts and the useGit*.ts parts it is split into (one hook).
  const useGitStorageMain = readFileSync(new URL('../src/useGitStorage.ts', import.meta.url), 'utf8')
  const git = [useGitStorageMain, ...[...useGitStorageMain.matchAll(/^import .* from '\.\/(useGit\w+)'\r?$/gm)].map((part) => readFileSync(new URL(`../src/${part[1]}.ts`, import.meta.url), 'utf8'))].join('\n')
  assert.match(git, /const risksFilePath = 'risks\/risks\.json'/)
  assert.doesNotMatch(git, /risk-asked/)
  const saved = serializeRisks(addRisks(emptyRisks(), [draft('Supplier late')], tia, at(1)))
  assert.doesNotMatch(saved, /asked|2026-12"/)
})

test('PIR-204 / RSK-09: risksForMeeting gives the open risks that name one of the PI\'s Features or no Feature, by recorder, then the time recorded, then the id', () => {
  const file = fileOf(
    risk(1, 'Names a PI Feature', { by: tom, at: at(3), features: [{ id: 9, title: 'Fixture library' }, { id: 7, title: 'Lab rig' }], description: 'Two weeks.' }),
    risk(2, 'No Feature', { by: tia, at: at(4) }),
    risk(3, 'Other PI only', { by: tia, at: at(1), features: [{ id: 99, title: 'Elsewhere' }] }),
    risk(4, 'Closed', { by: tia, at: at(1), status: 'closed', closedAt: at(2), closedBy: tom }),
    { id: id(5), removedAt: at(2), removedBy: tom },
    risk(6, 'Earlier by Tia', { by: 'tia member', at: at(2), features: [{ id: 7, title: 'Lab rig' }, { id: 99, title: 'Elsewhere' }] }),
    risk(7, 'Same time, later id', { by: rita, at: at(2) }), risk(0, 'Same time, earlier id', { by: rita, at: at(2) }),
  )
  const list = risksForMeeting(file, [7, 9])
  assert.deepEqual(list.map((entry) => entry.title), ['Same time, earlier id', 'Same time, later id', 'Earlier by Tia', 'No Feature', 'Names a PI Feature'])
  assert.deepEqual(list[4], { id: id(1), title: 'Names a PI Feature', description: 'Two weeks.', features: [{ id: 7, title: 'Lab rig' }, { id: 9, title: 'Fixture library' }], by: tom, at: at(3) })
  assert.deepEqual(risksForMeeting(file, []).map((entry) => entry.title), ['Same time, earlier id', 'Same time, later id', 'No Feature'])
  assert.deepEqual(risksForMeeting(emptyRisks(), [7]), [])
})
