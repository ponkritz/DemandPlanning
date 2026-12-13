// PAL-01…PAL-12: the People and access change log — its entries per kind, the file format and validation, the union by id
// and the -2 rule for a full year file, the one-commit save (with fakeGitHub), the managers-only rule, the app's copy
// after a direct save, and the fill from Git history (idempotency, attribution, paging, the summary entry, the caps).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'
import { defaultPolicy, rightsFor, serializeAccess, setCell, withMemberRoles } from '../src/access.ts'
import { csvSafe } from '../src/csv.ts'
import { setCommitSaver, commitSaver } from '../src/gitStorage.ts'
import { setViewAsGuard } from '../src/viewAs.ts'
import { serializePart, splitPlanning } from '../src/planningSplit.ts'
import { planningData, serializePlanning } from '../src/gitStorage.ts'
import { viewAsRights } from '../src/viewAs.ts'
import { changeLogRows, cleanEntry, diffAccess, diffCapacity, diffProfiles, historyEntries, historyId, historyItems, lineText, lineOf, logFileOf, logFolderOf, loggedProfileFields, maxText, mergeEntries, parseLog, personLog, placeEntries, saveBlocked, saverOf, seesChangeLog, serializeLog, splitFirstText, toEntries, unloggedProfileFields, whoOf } from '../src/peopleLog.ts'
import { adoptCommitted, commitPeopleChange, mergeProfiles, peopleText, capacityText, storedCapacity } from '../src/peopleSave.ts'
import { listCommits, planBackfill, runBackfill } from '../src/peopleBackfill.ts'
import { parseProgress, serializeProgress } from '../src/peopleLog.ts'

const config = { owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }
const at = '2026-12-13T10:15:02Z'
const people = (profiles) => serializePart({ resourceProfiles: profiles }, 'people')
const capacity = (settings) => capacityText(storedCapacity(settings))
const policyWith = (members = {}) => { const policy = defaultPolicy(); policy.members = members; return policy }
const logOf = (gh, year = 2026, part = 1) => { const text = gh.read(`people-access-log/${part > 1 ? `${year}-${part}` : year}.json`); return text ? parseLog(text).entries : [] }

test('PAL-01: entries per kind — profile fields, roles file, default role, rights, members, Tool Owner and access manager worked out from the rights, the team-wide settings (TC-PAL-01)', () => {
  const before = { 'Ann Example': { region: 'India', role: 'QE' }, 'Ben Example': { removed: true } }
  const after = { 'Ann Example': { region: 'Netherlands', role: 'QE', peopleManager: true, joinedOn: '2026-01-05' }, 'Ben Example': {} }
  const changes = diffProfiles(before, after, (name) => name === 'Ann Example' ? 'ann.example@example.com' : undefined)
  assert.deepEqual(changes.map((change) => `${change.target}|${change.field}|${change.old}|${change.new}`), ['Ann Example|region|India|Netherlands', 'Ann Example|peopleManager||yes', 'Ann Example|joinedOn||2026-01-05', 'Ben Example|removed|yes|'])
  assert.equal(changes[0].email, 'ann.example@example.com')
  assert.deepEqual(diffProfiles(before, before), [], 'a save that changes nothing gives no entry')
  // The roles file.
  assert.deepEqual(diffAccess(null, defaultPolicy()), [{ kind: 'roles-file', target: '', field: 'access.json', old: '', new: 'set up' }])
  const old = policyWith({ 'ann.example@example.com': ['Team Member'], 'cleo.example@example.com': ['Tool Owner'] })
  const next = structuredClone(old)
  next.defaultRole = 'Scrum Master'
  setCell(next.roles.Admin, 'people.edit', 'unset')
  next.members['ann.example@example.com'] = ['Admin']
  const access = diffAccess(old, next, (email) => email === 'ann.example@example.com' ? 'Ann Example' : undefined)
  const kinds = access.map((change) => `${change.kind}|${change.target}|${change.field}|${change.old}|${change.new}`)
  assert.ok(kinds.includes('default-role||defaultRole|Team Member|Scrum Master'))
  assert.ok(kinds.includes('right|Admin|people.edit|allow|unset'))
  assert.ok(kinds.includes('member|Ann Example|Admin||member') && kinds.includes('member|Ann Example|Team Member|member|'))
  assert.ok(kinds.includes('access-manager|Ann Example|access.manage|no|yes'), 'access manager from the effective rights (rightsFor)')
  assert.ok(!kinds.some((kind) => kind.startsWith('tool-owner|')), 'Admin has no streams.manage: no Tool Owner change')
  const owner = withMemberRoles(old, 'ann.example@example.com', ['Tool Owner'])
  assert.ok(diffAccess(old, owner).some((change) => change.kind === 'tool-owner' && change.target === 'ann.example@example.com' && change.new === 'yes'), 'without a name the email is the target')
  // Default Time tracking started and the Capacity roles.
  assert.deepEqual(diffCapacity({ defaultJoinedOn: '2026-05-01' }, { defaultJoinedOn: '2026-06-01' }).map((change) => [change.kind, change.old, change.new]), [['default-joined', '2026-05-01', '2026-06-01']])
  assert.deepEqual(diffCapacity({}, { capacityRoles: { excludedResourceRoles: ['Lead'], excludedAccessRoles: ['People Manager'] } }).map((change) => [change.kind, change.field, change.old, change.new]), [['capacity-roles', 'excludedResourceRoles', 'Lead, Manager', 'Lead']])
})

test('PAL-01: every field of a person profile is logged or named as bookkeeping — a new field cannot go unlogged (TC-PAL-01)', () => {
  const source = readFileSync(new URL('../src/capacity.ts', import.meta.url), 'utf8')
  const body = /export interface ResourceProfile \{([^}]*)\}/.exec(source)[1]
  const keys = [...body.matchAll(/(\w+)\?:/g)].map((match) => match[1])
  assert.ok(keys.length >= 9)
  assert.deepEqual([...keys].sort(), [...loggedProfileFields, ...unloggedProfileFields].sort())
})

test('PAL-02, PAL-05: the file format — validated on read, bad entries dropped, texts cut to 500 characters, only year files, a non-log refused (TC-PAL-02)', () => {
  const good = { id: 'pal-1', at, by: 'ben.example@example.com', kind: 'person', target: 'Ann Example', field: 'region', old: 'India', new: 'x'.repeat(900) }
  const text = JSON.stringify({ schema: 1, kind: 'people-access-log', year: 2026, entries: [good, { ...good, id: '' }, { ...good, id: 'pal-2', at: 'yesterday' }, { ...good, id: 'pal-3', kind: 'hack' }, { ...good, id: 'pal-4', token: 'ghp_secret', source: 'evil', commit: 'nope' }] })
  const read = parseLog(text)
  assert.equal(read.entries.length, 2)
  assert.equal(read.dropped, 3)
  assert.equal(read.entries[0].new.length, maxText)
  assert.equal('token' in read.entries[1], false, 'nothing but the listed fields is kept')
  assert.equal(read.entries[1].source, undefined)
  assert.throws(() => parseLog('{"schema":1,"entries":[]}'), /not a People and access log/)
  assert.throws(() => parseLog('not json'), /not valid JSON/)
  assert.equal(cleanEntry({ ...good, at: '2026-12-13T10:15:02.123Z' }), null, 'the time is UTC to the second')
  assert.deepEqual([logFileOf('2026.json'), logFileOf('2026-2.json'), logFileOf('2026-1.json'), logFileOf('backfill.json'), logFileOf('2026.json.bak')], [{ year: 2026, part: 1 }, { year: 2026, part: 2 }, null, null, null])
  assert.equal(logFolderOf('data/planning-data.json'), 'data/people-access-log')
  const written = serializeLog(2026, read.entries)
  assert.deepEqual(parseLog(written).entries, read.entries, 'written as read back')
  assert.match(written, /^\{\n {2}"schema": 1,\n {2}"kind": "people-access-log",\n {2}"year": 2026,/)
})

test('PAL-03: who and when — the work email, else the name, else "unknown"; the name kept apart; never "You" (TC-PAL-03)', () => {
  assert.deepEqual(saverOf({ name: 'Ben Example', email: 'Ben.Example@example.com' }), { by: 'ben.example@example.com', byName: 'Ben Example' })
  assert.deepEqual(saverOf({ name: 'Ben Example' }), { by: 'Ben Example' })
  assert.deepEqual(saverOf({}), { by: 'unknown' })
  const [entry] = toEntries([{ kind: 'person', target: 'Ann Example', field: 'region', old: 'India', new: 'US' }], { at, by: 'ben.example@example.com', byName: 'Ben Example' })
  assert.match(entry.id, /^pal-[0-9a-z]+$/)
  assert.equal(entry.at, at)
  assert.equal(whoOf(entry), 'Ben Example (ben.example@example.com)')
  assert.doesNotMatch(JSON.stringify(entry), /\bYou\b/)
  setCommitSaver({ name: 'Ben [Example]', email: 'ben.example@example.com' })
  assert.deepEqual(commitSaver(), { name: 'Ben Example', email: 'ben.example@example.com' })
  setCommitSaver({})
})

test('PAL-05: kept for good — the union by id, sorted by time and id, an entry never changed or dropped (TC-PAL-05)', () => {
  const a = { id: 'pal-a', at: '2026-12-13T10:00:00Z', by: 'x', kind: 'person', target: 'A', field: 'region', old: '', new: 'US' }
  const b = { ...a, id: 'pal-b', at: '2026-12-12T10:00:00Z' }
  const changedCopy = { ...a, new: 'India' }
  assert.deepEqual(mergeEntries([a], [changedCopy, b]).map((entry) => [entry.id, entry.new]), [['pal-b', 'US'], ['pal-a', 'US']])
})

test('PAL-05, OI-26: a full year file goes on in <YYYY>-2.json, -3 …; a file that is not a log is never written over; the UTC year decides (TC-PAL-05)', () => {
  const entry = (id, when = at) => ({ id, at: when, by: 'x', kind: 'person', target: 'A', field: 'region', old: '', new: 'y'.repeat(200) })
  const current = Array.from({ length: 4 }, (_, index) => entry(`pal-${index}`))
  const limit = Buffer.byteLength(serializeLog(2026, current)) + 50
  const placed = placeEntries([{ name: '2026.json', entries: current }], [entry('pal-new-1'), entry('pal-new-2'), entry('pal-new-3')], limit)
  assert.deepEqual(Object.keys(placed.files), ['2026-2.json'], 'the full file is not written; the entries go on in the next part')
  assert.ok(Object.values(placed.files).every((text) => Buffer.byteLength(text) <= limit))
  assert.equal(parseLog(placed.files['2026-2.json']).entries.length, 3)
  const many = placeEntries([], Array.from({ length: 9 }, (_, index) => entry(`pal-m${index}`)), limit)
  assert.deepEqual(Object.keys(many.files), ['2026.json', '2026-2.json', '2026-3.json'], 'split over as many parts as needed — never refused')
  const bad = placeEntries([{ name: '2026.json', problem: 'is not valid JSON' }], [entry('pal-x')])
  assert.deepEqual(Object.keys(bad.files), ['2026-2.json'])
  assert.deepEqual(Object.keys(placeEntries([{ name: '2026.json', entries: [entry('pal-x')] }], [entry('pal-x')]).files), [], 'an id already written is not written again')
  const years = placeEntries([], [entry('pal-y1', '2026-12-31T23:59:59Z'), entry('pal-y2', '2027-01-01T00:00:00Z')])
  assert.deepEqual(Object.keys(years.files).sort(), ['2026.json', '2027.json'])
})

const seeded = (extra = {}) => fakeGitHub({ files: {
  'access.json': serializeAccess(policyWith({ 'ben.example@example.com': ['Admin', 'Tool Owner'] })),
  'setup/people.json': people({ 'Ann Example': { region: 'India', role: 'QE' }, 'Cleo Example': { region: 'US' } }),
  'setup/capacity.json': capacity({ defaultJoinedOn: '2026-05-01', hoursPerDay: 8 }),
  ...extra,
} })
const change = (extra) => ({ message: 'People & access: test', at, by: 'ben.example@example.com', byName: 'Ben Example', ...extra })

test('PAL-04: one save is ONE commit — the profile, access.json and the log entries together; nothing for a save that changes nothing (TC-PAL-04)', async () => {
  const gh = seeded()
  const base = { 'Ann Example': { region: 'India', role: 'QE' }, 'Cleo Example': { region: 'US' } }
  const policy = policyWith({ 'ben.example@example.com': ['Admin', 'Tool Owner'] })
  const after = withMemberRoles(policy, 'ann.example@example.com', ['Scrum Master'])
  const before = gh.writes.length
  const result = await commitPeopleChange(config, 'token', change({ profiles: { base, mine: { ...base, 'Ann Example': { region: 'Netherlands', role: 'QE' } } }, access: { base: { policy, sha: (await (await gh.fetch('https://api.github.com/repos/example/storage/contents/access.json')).json()).sha }, after, email: 'ben.example@example.com' }, emailOf: (name) => name === 'Ann Example' ? 'ann.example@example.com' : undefined, nameOf: (email) => email === 'ann.example@example.com' ? 'Ann Example' : undefined }), gh.fetch)
  assert.equal(gh.writes.length, before + 1, 'one commit')
  assert.deepEqual(gh.writes.at(-1).paths.sort(), ['access.json', 'people-access-log/2026.json', 'setup/people.json'])
  assert.match(gh.writes.at(-1).message, /\[saved 2026-12-13T10:15:02Z\]/)
  const entries = logOf(gh)
  assert.deepEqual(entries.map((entry) => `${entry.kind}|${entry.target}|${entry.field}|${entry.old}|${entry.new}`).sort(), ['member|Ann Example|Scrum Master||member', 'person|Ann Example|region|India|Netherlands'])
  assert.ok(entries.every((entry) => entry.save === entries[0].save && entry.by === 'ben.example@example.com' && entry.byName === 'Ben Example'), 'one save id: shown as one change')
  assert.equal(result.entries.length, 2)
  assert.equal(JSON.parse(gh.read('setup/people.json')).resourceProfiles['Ann Example'].region, 'Netherlands')
  // Nothing changed: nothing written.
  const same = await commitPeopleChange(config, 'token', change({ profiles: { base: result.people.profiles, mine: result.people.profiles } }), gh.fetch)
  assert.equal(same.unchanged, true)
  assert.equal(gh.writes.length, before + 1)
})

test('PAL-04, GIT-17: people.json is merged by person and field with a save made meanwhile; the later save wins on the same field (TC-PAL-04)', async () => {
  const gh = seeded()
  const base = { 'Ann Example': { region: 'India', role: 'QE' }, 'Cleo Example': { region: 'US' } }
  // Someone else saved: Ann's role and Cleo's region.
  gh.put('setup/people.json', people({ 'Ann Example': { region: 'India', role: 'Lead' }, 'Cleo Example': { region: 'India' } }))
  const result = await commitPeopleChange(config, 'token', change({ profiles: { base, mine: { 'Ann Example': { region: 'US', role: 'QE' }, 'Cleo Example': { region: 'Netherlands' } } } }), gh.fetch)
  const saved = JSON.parse(gh.read('setup/people.json')).resourceProfiles
  assert.deepEqual(saved['Ann Example'], { region: 'US', role: 'Lead' }, 'their role kept, my region written')
  assert.equal(saved['Cleo Example'].region, 'Netherlands', 'the same field: the later save (this one) wins')
  assert.deepEqual(result.entries.map((entry) => `${entry.target}|${entry.field}|${entry.old}|${entry.new}`).sort(), ['Ann Example|region|India|US', 'Cleo Example|region|India|Netherlands'], 'the entries say what this commit changed')
  assert.deepEqual(mergeProfiles({ A: { region: 'US' } }, {}, { A: { region: 'US', role: 'QE' } }), { A: { region: 'US', role: 'QE' } }, 'a change wins over a removal')
  assert.deepEqual(mergeProfiles({ A: { region: 'US', role: 'QE' } }, { A: { role: 'QE' } }, { A: { region: 'US', role: 'Lead' } }), { A: { role: 'Lead' } }, 'field by field: my cleared region, their role')
})

test('PAL-04, CON-132: access.json saved by someone else since — the save is refused and NOTHING is written, not even the profile (TC-PAL-04)', async () => {
  const gh = seeded()
  const policy = policyWith({ 'ben.example@example.com': ['Admin', 'Tool Owner'] })
  const sha = (await (await gh.fetch('https://api.github.com/repos/example/storage/contents/access.json')).json()).sha
  gh.put('access.json', serializeAccess(policyWith({ 'ben.example@example.com': ['Admin', 'Tool Owner'], 'dan.example@example.com': ['Admin'] })))
  const before = gh.writes.length
  const base = { 'Ann Example': { region: 'India', role: 'QE' } }
  await assert.rejects(commitPeopleChange(config, 'token', change({ profiles: { base, mine: { 'Ann Example': { region: 'US', role: 'QE' } } }, access: { base: { policy, sha }, after: withMemberRoles(policy, 'ann.example@example.com', ['Admin']), email: 'ben.example@example.com' } }), gh.fetch), /someone else saved access\.json/)
  assert.equal(gh.writes.length, before)
  assert.equal(gh.read('people-access-log/2026.json'), null)
  assert.equal(JSON.parse(gh.read('setup/people.json')).resourceProfiles['Ann Example'].region, 'India')
  // CON-131: a refused change (the saver would lose Manage access) reads and writes nothing.
  await assert.rejects(commitPeopleChange(config, 'token', change({ access: { base: { policy, sha }, after: withMemberRoles(policy, 'ben.example@example.com', ['Team Member']), email: 'ben.example@example.com' } }), gh.fetch), /^Error: Not saved/)
  assert.equal(gh.writes.length, before)
})

test('PAL-03: nothing is written while viewing as someone else (TC-PAL-03)', async (t) => {
  const gh = seeded()
  setViewAsGuard('the role Team Member')
  t.after(() => setViewAsGuard(''))
  await assert.rejects(commitPeopleChange(config, 'token', change({ capacity: { defaultJoinedOn: '2026-06-01' } }), gh.fetch), /viewing as/i)
  assert.equal(gh.read('people-access-log/2026.json'), null)
})

test('PAL-04: capacity.json — only the keys changed here, merged with Git’s other keys (TC-PAL-04)', async () => {
  const gh = seeded()
  gh.put('setup/capacity.json', capacity({ defaultJoinedOn: '2026-05-01', hoursPerDay: 7.5 }))
  const result = await commitPeopleChange(config, 'token', change({ capacity: { defaultJoinedOn: '2026-06-01' } }), gh.fetch)
  const saved = JSON.parse(gh.read('setup/capacity.json')).capacitySettings
  assert.equal(saved.hoursPerDay, 7.5, 'someone else’s change kept')
  assert.equal(saved.defaultJoinedOn, '2026-06-01')
  assert.deepEqual(result.entries.map((entry) => [entry.kind, entry.old, entry.new]), [['default-joined', '2026-05-01', '2026-06-01']])
})

test('PAL-04, GIT-44: after a direct save the app’s copy is the commit’s — not unsaved, not written again by Save to Git, other unsaved capacity changes kept (TC-PAL-04)', async () => {
  const gh = seeded()
  const loaded = planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: { 'Ann Example': { region: 'India', role: 'QE' }, 'Cleo Example': { region: 'US' } }, capacitySettings: storedCapacity({ defaultJoinedOn: '2026-05-01', hoursPerDay: 8 }) })
  const synced = serializePlanning(loaded)
  // In this browser: an unsaved capacity change of another key (hours per day).
  const state = { ...loaded, capacitySettings: { ...loaded.capacitySettings, hoursPerDay: 6 } }
  const result = await commitPeopleChange(config, 'token', change({ profiles: { base: loaded.resourceProfiles, mine: { ...loaded.resourceProfiles, 'Ann Example': { region: 'US', role: 'QE' } } }, capacity: { defaultJoinedOn: '2026-07-01' } }), gh.fetch)
  const next = adoptCommitted(synced, state, result, ['defaultJoinedOn'])
  const after = { ...state, resourceProfiles: next.resourceProfiles, capacitySettings: next.capacitySettings }
  const parts = splitPlanning(planningData(after))
  assert.equal(parts.people, gh.read('setup/people.json'), 'Save to Git finds people.json unchanged: not written again')
  assert.equal(next.capacitySettings.hoursPerDay, 6, 'the unsaved change of another key stays')
  assert.equal(next.capacitySettings.defaultJoinedOn, '2026-07-01')
  const syncedNow = JSON.parse(next.synced)
  assert.equal(syncedNow.resourceProfiles['Ann Example'].region, 'US', 'the people part is synced: no false "Unsaved"')
  assert.equal(syncedNow.capacitySettings.hoursPerDay, 8, 'the synced capacity is Git’s: the hours per day still show as unsaved')
  assert.equal(serializePlanning(planningData({ ...after, capacitySettings: { ...after.capacitySettings, hoursPerDay: 8 } })), next.synced, 'with no unsaved change left, nothing is dirty')
  assert.equal(peopleText(result.people.profiles), result.people.text)
})

test('PAL-04: the save is disabled with a reason that says why — and what to do while the planning data is one file (TC-PAL-13)', () => {
  const ok = { connected: true, isSample: false, readOnly: false, viewingAs: false, rolesLoaded: true, planningMode: 'split' }
  assert.equal(saveBlocked(ok, true), '')
  assert.match(saveBlocked({ ...ok, connected: false }, true), /Git storage/)
  assert.match(saveBlocked({ ...ok, isSample: true }, true), /sample/)
  assert.match(saveBlocked({ ...ok, viewingAs: true }, true), /View as/)
  assert.match(saveBlocked({ ...ok, readOnly: true }, true), /can read but not save/)
  assert.match(saveBlocked({ ...ok, rolesLoaded: false }, true), /roles are not loaded/)
  assert.equal(saveBlocked({ ...ok, planningMode: 'single' }, true), splitFirstText)
  assert.match(splitFirstText, /Move to one file per part/, 'says what to do')
  assert.equal(saveBlocked({ ...ok, planningMode: 'single' }, false), '', 'a save of access.json alone does not wait for the split')
})

test('PAL-06: only the holders of Edit people or Edit roles and members see the log — also in View as; nobody before the roles are loaded (TC-PAL-06)', () => {
  const policy = policyWith({ 'admin@example.com': ['Admin'], 'tm@example.com': ['Team Member'], 'pm@example.com': ['People Manager'] })
  assert.equal(seesChangeLog(policy, rightsFor(policy, 'admin@example.com')), true)
  assert.equal(seesChangeLog(policy, rightsFor(policy, 'tm@example.com')), false)
  assert.equal(seesChangeLog(policy, rightsFor(policy, 'pm@example.com')), false, 'the starting People Manager has neither right')
  setCell(policy.roles['People Manager'], 'people.edit', 'allow')
  assert.equal(seesChangeLog(policy, rightsFor(policy, 'pm@example.com')), true)
  assert.equal(seesChangeLog(policy, viewAsRights(policy, { kind: 'role', role: 'Team Member' })), false, 'View as: the viewed role’s rights')
  assert.equal(seesChangeLog(null, rightsFor(null, '', true)), false)
})

test('PAL-07: the person’s History — by name, CAP-68 name or email; one item per save, newest first; roles as Added to / Removed from; "from Git history" (TC-PAL-07)', () => {
  const entries = [
    ...toEntries([{ kind: 'person', target: 'Ann Example', field: 'region', old: 'India', new: 'US' }, { kind: 'member', target: 'Ann Example', field: 'Admin', old: '', new: 'member', email: 'ann.example@example.com' }], { at: '2026-12-13T10:00:00Z', by: 'ben.example@example.com', byName: 'Ben Example' }),
    ...historyEntries({ sha: 'a'.repeat(40), date: '2026-10-02T08:00:00Z', author: 'Cleo Example' }, [{ kind: 'person', target: 'A. Example', field: 'joinedOn', old: '', new: '2026-01-05' }]),
    ...toEntries([{ kind: 'tool-owner', target: 'ann.example@example.com', field: 'streams.manage', old: 'no', new: 'yes', email: 'ann.example@example.com' }], { at: '2026-12-14T09:00:00Z', by: 'Dan Example' }),
    ...toEntries([{ kind: 'person', target: 'Other Person', field: 'region', old: '', new: 'US' }], { at: at, by: 'x' }),
  ]
  const mine = personLog(entries, ['Ann Example', 'A. Example'], 'ann.example@example.com')
  assert.equal(mine.length, 4)
  const items = historyItems(mine)
  assert.deepEqual(items.map((item) => [item.head, item.by, item.lines.map(lineText), item.note ?? '']), [
    ['Changed', 'Dan Example', ['Became Tool Owner'], ''],
    ['Changed', 'Ben Example (ben.example@example.com)', ['Region: India → US', 'Added to Admin'], ''],
    ['Changed', 'Cleo Example', ['Time tracking started: (empty) → 2026-01-05'], 'from Git history'],
  ])
})

test('PAL-08: the Change log rows — role rights, the default role, Tool Owners, access managers, memberships, the team-wide settings; not the profile fields; Export neutralises formulas (TC-PAL-08)', () => {
  const entries = toEntries([
    { kind: 'right', target: 'Admin', field: 'people.edit', old: 'allow', new: 'unset' },
    { kind: 'default-role', target: '', field: 'defaultRole', old: 'Team Member', new: 'Scrum Master' },
    { kind: 'member', target: '=HYPERLINK("http://x")', field: 'Admin', old: '', new: 'member' },
    { kind: 'person', target: 'Ann Example', field: 'region', old: 'India', new: 'US' },
    { kind: 'capacity-roles', target: '', field: 'excludedResourceRoles', old: 'Lead, Manager', new: 'Lead' },
  ], { at, by: 'ben.example@example.com' })
  const rows = changeLogRows(entries)
  assert.deepEqual(rows.map((row) => row.what).sort(), ['App access · =HYPERLINK("http://x")', 'Capacity roles', 'Default role', 'Role rights · Admin · Edit people'].sort())
  assert.equal(rows.find((row) => row.what.startsWith('Role rights')).change, 'Allow → Not set')
  assert.equal(rows.find((row) => row.what.startsWith('Role rights')).role, 'Admin')
  assert.equal(csvSafe(rows.find((row) => row.what.startsWith('App access')).what), 'App access · =HYPERLINK("http://x")', 'not formula-like at the start')
  assert.equal(csvSafe('=HYPERLINK("http://x")'), '\'=HYPERLINK("http://x")', 'the CSV export neutralises a formula')
  assert.equal(lineOf(entries[0]).field, 'Edit people (region, team role, reports to, dates), remove and restore')
})

// ---- Fill the log from Git history -------------------------------------------------------------------------------
const history = () => {
  const gh = fakeGitHub({ files: {} })
  const p0 = policyWith({ 'ben.example@example.com': ['Admin', 'Tool Owner'] })
  gh.put('access.json', serializeAccess(p0), 'main', 'Set up roles [by Ben Example <ben.example@example.com>]', 'gh-ben')
  // The same policy reformatted (whole-file rewrite) and an older permissions version: no entries.
  gh.put('access.json', JSON.stringify(JSON.parse(serializeAccess(p0))), 'main', 'Reformat', 'gh-bot')
  const p1 = withMemberRoles(p0, 'ann.example@example.com', ['Scrum Master'])
  gh.put('access.json', serializeAccess(p1), 'main', 'Give Ann access', 'Cleo Example')
  const p2 = structuredClone(p1); setCell(p2.roles.Admin, 'people.edit', 'deny')
  gh.put('access.json', serializeAccess(p2), 'main', 'Deny [by dan.example@example.com]', '')
  // The planning data in one file, then split.
  gh.put('planning-data.json', serializePlanning(planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: { 'Ann Example': { region: 'India' } }, capacitySettings: storedCapacity({ defaultJoinedOn: '2026-05-01' }) })), 'main', 'Planning', 'Ben')
  gh.put('planning-data.json', serializePlanning(planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: { 'Ann Example': { region: 'US' } }, capacitySettings: storedCapacity({ defaultJoinedOn: '2026-05-01' }) })), 'main', 'Planning 2', 'Ben')
  gh.put('setup/people.json', people({ 'Ann Example': { region: 'US', role: 'QE' } }), 'main', 'Split', 'Ben')
  gh.put('setup/capacity.json', capacity({ defaultJoinedOn: '2026-06-01' }), 'main', 'Split capacity', 'Ben')
  gh.put('setup/people.json', '{ not json', 'main', 'Broken by hand', 'Eve')
  gh.put('setup/people.json', people({ 'Ann Example': { region: 'Netherlands', role: 'QE' } }), 'main', 'Fixed', 'Eve')
  return gh
}
const writer = (gh) => async (entries, progress) => { await commitPeopleChange(config, 'token', { message: `log ${entries.length}`, at, by: 'tool.owner@example.com', entries, files: { 'people-access-log/backfill.json': serializeProgress(progress) } }, gh.fetch) }

test('PAL-10, PAL-11: the fill reads every version oldest to newest, compares by value, attributes [by …] → author → "unknown", and a second run adds nothing (TC-PAL-11)', async () => {
  const gh = history()
  const plan = await planBackfill(config, 'token', { progress: parseProgress(null) }, gh.fetch)
  const listCalls = plan.listCalls
  const progress = parseProgress(gh.read('people-access-log/backfill.json'))
  assert.ok(listCalls >= 5, 'one listing per file followed and the log folder')
  assert.deepEqual(Object.fromEntries(plan.files.map((file) => [file.path, file.commits])), { 'access.json': 4, 'planning-data.json': 2, 'setup/people.json': 3, 'setup/capacity.json': 1 })
  const result = await runBackfill(config, 'token', plan, progress, { write: writer(gh) }, gh.fetch)
  assert.equal(result.read, 10)
  assert.deepEqual(result.skipped.length, 1, 'the broken version is skipped and named')
  assert.match(result.skipped[0], /setup\/people\.json at [0-9a-f]{7}/)
  const entries = logOf(gh)
  const lines = entries.map((entry) => `${entry.kind}|${entry.target}|${entry.field}|${entry.old}|${entry.new}|${entry.by}`)
  assert.ok(lines.includes('roles-file||access.json||set up|ben.example@example.com'), 'the first version: Roles file set up, by the [by …] tag')
  assert.ok(lines.includes('member|ann.example@example.com|Scrum Master||member|Cleo Example'), 'no tag: the author name')
  assert.ok(lines.includes('right|Admin|people.edit|allow|deny|dan.example@example.com'))
  assert.ok(lines.includes('person|Ann Example|region|India|US|Ben'), 'between two single-file versions')
  assert.ok(lines.includes('person|Ann Example|role||QE|Ben'), 'the first setup/people.json compared with the last single file')
  assert.ok(lines.includes('person|Ann Example|region|US|Netherlands|Eve'), 'after the broken version: compared with the last good one')
  assert.ok(lines.includes('default-joined||defaultJoinedOn|2026-05-01|2026-06-01|Ben'))
  assert.equal(entries.filter((entry) => entry.kind === 'access-manager' || entry.kind === 'tool-owner').length, 0)
  assert.equal(entries.length, 7, 'the reformatted rewrite gives nothing')
  assert.ok(entries.every((entry) => entry.source === 'git-history' && /^[0-9a-f]{40}$/.test(entry.commit) && entry.id === historyId(entry.commit, entry)))
  assert.ok(entries.every((entry) => /^2026-11-23T08:00:\d{2}Z$/.test(entry.at)), 'at: the commit time')
  // A second run: nothing more to read; forcing it from the start adds nothing twice (ids from commit + change).
  const again = await planBackfill(config, 'token', { progress: parseProgress(gh.read('people-access-log/backfill.json')) }, gh.fetch)
  assert.equal(again.toRead, 0)
  const forced = await planBackfill(config, 'token', { progress: parseProgress(null) }, gh.fetch)
  await runBackfill(config, 'token', forced, parseProgress(null), { write: writer(gh) }, gh.fetch)
  assert.equal(logOf(gh).length, 7, 'idempotent')
})

test('PAL-11: commits that also wrote a log file and those after the first app-written entry are skipped (TC-PAL-11)', async () => {
  const gh = history()
  // A live save: access.json and the log in one commit (as PAL-04 writes it).
  const policy = policyWith({ 'ben.example@example.com': ['Admin', 'Tool Owner'] })
  const sha = (await (await gh.fetch('https://api.github.com/repos/example/storage/contents/access.json')).json()).sha
  const current = (await import('../src/access.ts')).parseAccess(gh.read('access.json'))
  // The fake's clock: commit n is at 08:00:n on 23 Nov 2026 — the live save is commit 12.
  const live = await commitPeopleChange(config, 'token', change({ at: '2026-11-23T08:00:12Z', access: { base: { policy: current, sha }, after: withMemberRoles(current, 'zed.example@example.com', ['Admin']), email: 'ben.example@example.com' } }), gh.fetch)
  gh.put('access.json', serializeAccess(withMemberRoles(policy, 'late.example@example.com', ['Admin'])), 'main', 'After the first live entry', 'Late')
  const { plan } = { plan: await planBackfill(config, 'token', { progress: parseProgress(null), firstLiveAt: live.entries[0].at }, gh.fetch) }
  assert.equal(plan.tracks.find((track) => track.track === 'access').versions.length, 4, 'the live commit (with a log file) is left out')
})

test('PAL-12: at most 1,500 versions per run (here 3), batches of at most 500 (here 2), the next run goes on; >200 changes give one summary entry (TC-PAL-12)', async () => {
  const gh = history()
  const plan = await planBackfill(config, 'token', { progress: parseProgress(null) }, gh.fetch)
  const writes = []
  const first = await runBackfill(config, 'token', plan, parseProgress(null), { write: async (entries, progress) => { writes.push(entries.length); await writer(gh)(entries, progress) }, limit: 3, batch: 2 }, gh.fetch)
  assert.equal(first.read, 3)
  assert.ok(first.left > 0, 'what is left is named')
  assert.ok(writes.every((count) => count <= 2), `batches of at most 2: ${writes.join(', ')}`)
  const progress = parseProgress(gh.read('people-access-log/backfill.json'))
  assert.ok(progress.tracks.access, 'the progress is written with the entries')
  const next = await planBackfill(config, 'token', { progress }, gh.fetch)
  const second = await runBackfill(config, 'token', next, progress, { write: writer(gh) }, gh.fetch)
  assert.equal(second.left, 0)
  assert.equal(logOf(gh).length, 7, 'the two runs together: every entry once')
  // Stop: what was read is written.
  const gh2 = history()
  const controller = new AbortController()
  const plan2 = await planBackfill(config, 'token', { progress: parseProgress(null) }, gh2.fetch)
  const stopped = await runBackfill(config, 'token', plan2, parseProgress(null), { write: writer(gh2), signal: controller.signal, onProgress: (text) => { if (/: 2 of/.test(text)) controller.abort() } }, gh2.fetch)
  assert.equal(stopped.stopped, true)
  assert.ok(logOf(gh2).length >= 1)
  // The summary entry.
  const changes = Array.from({ length: 201 }, (_, index) => ({ kind: 'person', target: `P${index}`, field: 'region', old: '', new: 'US' }))
  const summary = historyEntries({ sha: 'b'.repeat(40), date: at, author: 'Bulk' }, changes, 'person')
  assert.deepEqual(summary.map((entry) => [entry.field, entry.new]), [['summary', '201 changes in one commit (not itemised)']])
  assert.equal(changeLogRows(summary)[0].what, 'People · several changes', 'shown in the Change log')
})

test('PAL-10: the commit list of a file is read every page, 100 at a time (TC-PAL-10)', async () => {
  const gh = fakeGitHub({ files: {} })
  for (let index = 0; index < 205; index += 1) gh.put('access.json', serializeAccess(withMemberRoles(defaultPolicy(), `p${index}@example.com`, ['Admin'])), 'main', `v${index}`, 'Ben')
  const { commits, calls } = await listCommits(config, 'token', 'access.json', gh.fetch)
  assert.equal(commits.length, 205)
  assert.equal(calls, 3)
  assert.ok(gh.calls.filter((call) => call.includes('/commits')).length === 3)
})
