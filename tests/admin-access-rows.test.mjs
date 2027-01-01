import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { accessChangeProblem, defaultPolicy, serializeAccess, withMemberRoles } from '../src/access.ts'
import { cachedPolicy, cachePolicy } from '../src/accessCache.ts'
import * as guards from '../src/accessSave.ts'
import { auditActor, setAuditActor, unknownActor } from '../src/auditActor.ts'
import { profileKeyOf, profileOf } from '../src/capacity.ts'
import { lockDaysProblem, withMonthLock } from '../src/monthLockChange.ts'
import { serializeRow } from '../src/rowFiles.ts'
import { minuteMs } from '../src/rowLocks.ts'
import { removeRow, takeLock } from '../src/rowPageGit.ts'
import { fakeGitHub } from '../e2e/fakeGitHub.mjs'

// Synthetic data only.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const config = { owner: 'example', repo: 'storage', branch: 'main', path: 'planning-data.json' }

test('TC-CON-175: only who may manage access now changes the roles; the first roles file can still be set up', () => {
  const before = withMemberRoles(withMemberRoles(defaultPolicy('admin@example.com'), 'admin@example.com', ['Tool Owner', 'Admin']), 'sm@example.com', ['Scrum Master'])
  const after = withMemberRoles(before, 'sm@example.com', ['Scrum Master', 'Admin'])
  assert.match(accessChangeProblem(before, after, 'sm@example.com'), /^Not saved: only people with “Manage access”/, 'a Scrum Master who would make themselves Admin')
  assert.equal(accessChangeProblem(before, after, 'admin@example.com'), '')
  assert.equal(accessChangeProblem(null, defaultPolicy('sm@example.com'), 'sm@example.com'), '', 'no roles file yet')
})

test('TC-CON-176: the roles kept in the browser belong to one repository', (t) => {
  const stored = new Map()
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) }
  t.after(() => { delete globalThis.localStorage })
  cachePolicy('example/a@main:access.json', serializeAccess(defaultPolicy('admin@example.com')))
  assert.ok(cachedPolicy('example/a@main:access.json'))
  assert.ok(cachedPolicy(''), 'Git storage not connected: the last roles read apply')
  assert.equal(cachedPolicy('example/b@main:access.json'), null, 'another repository: none, so read-only')
  // Kept by an earlier version, without the repository: only while Git storage is not connected.
  stored.delete('demand-planning-access-scope-v1')
  assert.equal(cachedPolicy('example/a@main:access.json'), null)
  cachePolicy('example/a@main:access.json', null)
  assert.equal(cachedPolicy(''), null)
  assert.match(read('src/useAccess.ts'), /policy: current\.scope === scope \? current\.policy : cachedPolicy\(scope\)/, 'also after a failed read')
})

test('TC-CON-177: the shared Feature setup, Epic setup and role starter views are refused without the right, before any request', () => {
  const { assertCanWriteEpicSetup, assertCanWriteFeatureSetup, assertCanWriteRoleStarters, setSharedSetupRights } = guards
  const refusals = () => [assertCanWriteFeatureSetup, assertCanWriteEpicSetup, assertCanWriteRoleStarters].map((check) => { try { check(); return '' } catch (failure) { return failure.message } })
  setSharedSetupRights(null)
  for (const why of refusals()) assert.match(why, /^Not saved: your role may not change .*Nothing was changed in Git\.$/)
  setSharedSetupRights((action) => action === 'setup.values')
  assert.deepEqual(refusals().map(Boolean), [true, false, true], 'the value lists and templates are in the Epic setup file')
  setSharedSetupRights((action) => ['setup.feature', 'setup.epic', 'storage.shared'].includes(action))
  assert.deepEqual(refusals(), ['', '', ''])
  setSharedSetupRights(null)
  const files = read('src/useGitSharedFiles.ts')
  for (const [writer, check] of [['writeFeatureSetup', 'assertCanWriteFeatureSetup'], ['writeEpicSetup', 'assertCanWriteEpicSetup'], ['writeRoleStarters', 'assertCanWriteRoleStarters']]) {
    const body = files.slice(files.indexOf(`async function ${writer}(`)); const at = body.indexOf(`${check}()`)
    assert.ok(at > 0 && at < body.indexOf('trackWrite('), `${writer} checks the right before the write`)
  }
  assert.match(read('src/useAccess.ts'), /setSharedSetupRights\(!current\.policy \|\| active \? null/, 'none before the roles are read, none in View as')
})

test('TC-CON-178: a recorded change names the signed-in person', () => {
  setAuditActor({ email: 'Lea@Example.com', name: 'Lea Lead' }); assert.equal(auditActor(), 'lea@example.com')
  setAuditActor({ name: 'Lea Lead' }); assert.equal(auditActor(), 'Lea Lead')
  setAuditActor({}); assert.equal(auditActor(), unknownActor)
  const files = (dir) => readdirSync(new URL(`../${dir}`, import.meta.url)).flatMap((name) => { const path = `${dir}/${name}`; return statSync(new URL(`../${path}`, import.meta.url)).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [] })
  assert.deepEqual(files('src').filter((path) => /actor: '/.test(read(path))), [], 'no entry with a fixed name')
  assert.match(read('src/App.tsx'), /setAuditActor\(\{ name: saverName, email: saverEmail \}\)/)
})

test('TC-MON-14: a change of a month lock needs its reason, and lock days are checked before they are saved', () => {
  const now = '2026-12-10T08:00:00.000Z'
  assert.throws(() => withMonthLock({}, '2026-12', { planLocked: true }, '  ', 'lea@example.com', now), /enter the reason/)
  const locked = withMonthLock({}, '2026-12', { planLocked: true }, ' Budget closed ', 'lea@example.com', now)
  assert.deepEqual(locked.monthLocks['2026-12'], { planLocked: true, reason: 'Budget closed', updatedAt: now, updatedBy: 'lea@example.com' })
  const open = withMonthLock(locked, '2026-12', { planLocked: undefined }, 'Late change', 'lea@example.com', now)
  assert.equal('planLocked' in open.monthLocks['2026-12'], false)
  assert.equal(open.monthLocks['2026-12'].reason, 'Late change')
  assert.equal(lockDaysProblem(5, 4), '')
  assert.match(lockDaysProblem(0, 4), /Last day to update the plan must be a whole day from 1 to 28/)
  assert.match(lockDaysProblem(5.5, NaN), /plan and Last day to update actuals/)
  assert.doesNotMatch(read('src/pages/AdminPage.tsx') + read('src/components/MonthLocksPanel.tsx'), /Approved operational extension/, 'no reason written for the person')
})

test('TC-CAP-88: People finds and saves a profile under the spelling it is kept in', () => {
  const capacity = { profiles: { 'lee,  Ann': { region: 'India', leftOn: '2026-11-30' } } }
  assert.equal(profileOf('Lee, Ann', capacity).leftOn, '2026-11-30')
  assert.equal(profileKeyOf('Lee, Ann', capacity), 'lee,  Ann')
  const page = read('src/pages/AdminPage.tsx')
  assert.match(page, /const savedAs = \(name: string\) => profileKeyOf\(name, capacity\) \?\? name/)
  assert.match(page, /patchProfiles\(base, names\.map\(savedAs\), patch\)/)
  assert.match(page, /patchProfiles\(base, \[savedAs\(person\.name\)\], patch\)/)
  assert.match(page, /const profile = profileOf\(name, capacity\) \?\? \{\}/)
  assert.match(page, /!profileOf\(person\.name, capacity\)\?\.region/)
})

test('TC-OND-220: a row someone else changed is not deleted; one already gone is done', async () => {
  const row = { key: 'CONQ-261123-K7Q2', id: 'CONQ-1', seq: 1, cells: { name: 'Mine' }, log: [] }, path = `on-demand/conq/rows/${row.key}.json`
  const target = { ...config, path }, text = serializeRow(row)
  const same = fakeGitHub({ files: { [path]: text } })
  await removeRow(target, 't', row, text, 'delete', same.fetch)
  assert.equal(same.read(path), null)
  await removeRow(target, 't', row, text, 'delete', same.fetch) // gone already
  const theirs = serializeRow({ ...row, cells: { name: 'Theirs' } })
  const changed = fakeGitHub({ files: { [path]: theirs } })
  await assert.rejects(removeRow(target, 't', row, text, 'delete', changed.fetch), /^Error: Not deleted: someone else changed this row/)
  assert.equal(changed.read(path), theirs, 'their change is kept')
  await assert.rejects(removeRow(target, 't', { ...row, key: '' }, null, 'delete', same.fetch), /no file in Git yet/)
  assert.match(read('src/useGitRowPages.ts'), /removeRow\(rowTarget\(single\), token, single, singleBase,[^\n]*\n\s+delete seenText\.current/)
})

test('TC-OND-221: a row lock needs a work email', async () => {
  const gh = fakeGitHub()
  for (const by of ['', 'Ann Lee']) await assert.rejects(takeLock(config, 't', 'conq', 'CONQ-261123-K7Q2', { by, name: by, session: 's' }, 0, 15 * minuteMs, gh.fetch), /^Error: Not locked: read your work email/)
  assert.equal(gh.writes.length, 0)
  assert.match(read('src/pages/OnDemandPage.tsx'), /const meReason = rowFiles && !me\.includes\('@'\)/)
})
