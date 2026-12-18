import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { addBroadcast, addDays, broadcastProblem, cleanMessage, dismissedFor, dismissFor, emptyBroadcasts, endBroadcast, endOf, mergeBroadcastsText, parseBroadcasts, removeBroadcast, serializeBroadcasts, shownBroadcasts, statusOf, visibleTo } from '../src/broadcasts.ts'
import { defaultPolicy, parseAccess, rightsFor, serializeAccess } from '../src/access.ts'
import { assertCanManageBroadcasts, setBroadcastsGuard } from '../src/accessSave.ts'
import { adminSections, sectionsFor } from '../src/settingsTabs.ts'
import { pagesOfFile } from '../src/gitWatch.ts'

const at = '2026-12-17T09:00:00.000Z'
const input = (extra = {}) => ({ message: 'Azure DevOps maintenance on Saturday.', severity: 'info', start: '2026-12-17', days: 3, audience: [], ...extra })
const one = (extra = {}) => addBroadcast(emptyBroadcasts(), 'b-1', input(extra), 'Tina Owner', at)

test('BRD-06: shown from the start day for the number of days — start ≤ today < start + days; End now ends it today (TC-BRD-01)', () => {
  const entry = one().broadcasts['b-1']
  assert.equal(endOf(entry), '2026-12-20')
  assert.equal(statusOf(entry, '2026-12-16'), 'scheduled', 'the day before the start')
  for (const day of ['2026-12-17', '2026-12-18', '2026-12-19']) assert.equal(statusOf(entry, day), 'active', day)
  assert.equal(statusOf(entry, '2026-12-20'), 'ended', 'the day after the last day: gone by itself')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2028-02-28', 1), '2028-02-29', 'UTC days, leap years included')
  const ended = endBroadcast(one(), 'b-1', '2026-12-18', 'Ada Admin').broadcasts['b-1']
  assert.equal(statusOf(ended, '2026-12-17'), 'active')
  assert.equal(statusOf(ended, '2026-12-18'), 'ended')
  assert.equal(ended.endedBy, 'Ada Admin')
  const early = endBroadcast(one({ start: '2026-12-24' }), 'b-1', '2026-12-17', 'Ada').broadcasts['b-1']
  assert.equal(statusOf(early, '2026-12-17'), 'ended', 'a scheduled broadcast ended before it starts')
  assert.equal(statusOf(early, '2026-12-25'), 'ended')
  assert.deepEqual(removeBroadcast(one(), 'b-1').broadcasts, {})
})

test('BRD-07, BRD-08: the audience, newest first, and the dismissals per person (TC-BRD-02)', () => {
  const store = new Map()
  globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) }
  let file = one()
  file = addBroadcast(file, 'b-2', input({ message: 'Scrum Masters: PI planning moved.', audience: ['Scrum Master'], severity: 'warning' }), 'Tina', '2026-12-17T10:00:00.000Z')
  file = addBroadcast(file, 'b-3', input({ message: 'Next week', start: '2026-12-21' }), 'Tina', '2026-12-17T11:00:00.000Z')
  assert.ok(visibleTo(file.broadcasts['b-1'], []), 'no roles: everyone')
  assert.ok(!visibleTo(file.broadcasts['b-2'], ['Team Member']) && visibleTo(file.broadcasts['b-2'], ['Team Member', 'Scrum Master']))
  assert.deepEqual(shownBroadcasts(file, '2026-12-17', ['Scrum Master'], []).map((entry) => entry.id), ['b-2', 'b-1'], 'newest first; a scheduled one not yet')
  assert.deepEqual(shownBroadcasts(file, '2026-12-17', ['Team Member'], []).map((entry) => entry.id), ['b-1'])
  assert.deepEqual(dismissedFor('Ana@Example.com'), [])
  dismissFor('ana@example.com', 'b-1', Object.keys(file.broadcasts))
  assert.deepEqual(dismissedFor('ANA@example.com'), ['b-1'], 'per person, whatever the case of the e-mail')
  assert.deepEqual(dismissedFor('ben@example.com'), [], 'another person still sees it')
  assert.deepEqual(shownBroadcasts(file, '2026-12-18', ['Team Member'], dismissedFor('ana@example.com')), [], 'stays hidden on the next days')
  assert.deepEqual(dismissFor('ana@example.com', 'b-3', ['b-3']), ['b-3'], 'a broadcast no longer in the file is forgotten')
  globalThis.localStorage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.deepEqual(dismissedFor('ana@example.com'), [], 'storage blocked: nothing remembered, no error')
  dismissFor('ana@example.com', 'b-1', ['b-1'])
  delete globalThis.localStorage
})

test('BRD-03, BRD-04: validation of a new broadcast — message required, at most 300 characters, 1 to 30 days, start today or later (TC-BRD-03)', () => {
  const today = '2026-12-17'
  assert.equal(broadcastProblem({ message: 'Hello', days: 7, start: today }, today), '')
  assert.match(broadcastProblem({ message: '   ', days: 7, start: today }, today), /Type the message/)
  assert.match(broadcastProblem({ message: 'x'.repeat(301), days: 7, start: today }, today), /keep it to 300/)
  assert.equal(broadcastProblem({ message: 'x'.repeat(300), days: 7, start: today }, today), '')
  for (const days of [0, 31, 2.5, Number.NaN]) assert.match(broadcastProblem({ message: 'x', days, start: today }, today), /1 to 30/, String(days))
  assert.equal(broadcastProblem({ message: 'x', days: 30, start: today }, today), '')
  assert.match(broadcastProblem({ message: 'x', days: 1, start: '2026-12-16' }, today), /in the past/)
  assert.match(broadcastProblem({ message: 'x', days: 1, start: '2026-02-30' }, today), /start date/)
})

test('BRD-09, BRD-10: broadcasts.json — read strictly, texts cleaned and cut, no e-mail kept, merged by broadcast (TC-BRD-04)', () => {
  const text = serializeBroadcasts(one())
  assert.deepEqual(parseBroadcasts(text), one())
  assert.throws(() => parseBroadcasts('{'), /not valid JSON/)
  assert.throws(() => parseBroadcasts(JSON.stringify({ schema: 2, kind: 'broadcasts', broadcasts: {} })), /not a broadcasts file/)
  const hostile = '<img src=x onerror="alert(1)">\u0000\u001b[31m' + 'y'.repeat(400)
  const read = parseBroadcasts(JSON.stringify({ schema: 1, kind: 'broadcasts', broadcasts: {
    'b-ok': { message: hostile, severity: 'danger', start: '2026-12-17', days: 3, audience: ['Admin', 'Hacker'], by: 'eve@example.com', at: 'x' },
    'b-days': { message: 'x', start: '2026-12-17', days: 31 }, 'b-start': { message: 'x', start: '17/12/2026', days: 3 }, 'B AD': { message: 'x', start: '2026-12-17', days: 3 }, 'b-empty': { message: ' ', start: '2026-12-17', days: 3 },
  } }))
  assert.deepEqual(Object.keys(read.broadcasts), ['b-ok'], 'invalid entries are left out')
  const ok = read.broadcasts['b-ok']
  assert.equal(ok.message.length, 300, 'cut to 300 characters')
  assert.ok(ok.message.startsWith('<img src=x onerror="alert(1)"> [31m'), 'kept as text (shown as text, never as HTML); control characters gone')
  assert.doesNotMatch(ok.message, /[\u0000-\u001f]/)
  assert.equal(ok.severity, 'info', 'an unknown severity reads as Info')
  assert.deepEqual(ok.audience, ['Admin'], 'unknown roles left out')
  assert.equal(ok.by, 'someone', 'an e-mail address is never kept')
  assert.equal(cleanMessage('a\n\n  b\tc'), 'a b c')
  // GIT-17: two Admins add one each meanwhile; an end and an add meanwhile.
  const base = serializeBroadcasts(one())
  const mine = serializeBroadcasts(addBroadcast(one(), 'b-2', input({ message: 'Mine' }), 'Ada', at))
  const theirs = serializeBroadcasts(endBroadcast(addBroadcast(one(), 'b-3', input({ message: 'Theirs' }), 'Tina', at), 'b-1', '2026-12-18', 'Tina'))
  const merged = parseBroadcasts(mergeBroadcastsText(base, mine, theirs, true))
  assert.deepEqual(Object.keys(merged.broadcasts).sort(), ['b-1', 'b-2', 'b-3'])
  assert.equal(merged.broadcasts['b-1'].ended, '2026-12-18')
  const removed = parseBroadcasts(mergeBroadcastsText(base, serializeBroadcasts(removeBroadcast(one(), 'b-1')), mine, true))
  assert.deepEqual(Object.keys(removed.broadcasts), ['b-2'], 'a removal meanwhile is kept')
  let full = emptyBroadcasts()
  for (let n = 0; n < 199; n += 1) full = addBroadcast(full, `b-${n}`, input(), 'Ada', at)
  const fromMine = serializeBroadcasts(addBroadcast(full, 'b-y', input(), 'Ada', at)), fromTheirs = serializeBroadcasts(addBroadcast(full, 'b-x', input(), 'Tina', at))
  assert.equal(mergeBroadcastsText(serializeBroadcasts(full), fromMine, fromTheirs, true), fromMine, 'a merge over 200 broadcasts keeps the later save, never throws')
  assert.equal(mergeBroadcastsText(serializeBroadcasts(full), fromMine, fromTheirs, false), fromTheirs)
})

test('BRD-02, BRD-11: “Broadcasts” is permissions 16 — Tool Owner and Admin by default and for an older access.json; the write guard; Admin → Pages & reports → Broadcasts (TC-BRD-05)', () => {
  const starting = defaultPolicy()
  const holders = Object.entries(starting.roles).filter(([, rights]) => rights.actions.includes('broadcast.manage')).map(([role]) => role)
  assert.deepEqual(holders, ['Tool Owner', 'Admin'])
  const older = JSON.parse(serializeAccess(starting))
  older.permissions = 15
  for (const rights of Object.values(older.roles)) rights.actions = rights.actions.filter((key) => key !== 'broadcast.manage')
  older.members = { 'ada@example.com': ['Admin'], 'tm@example.com': ['Team Member'], 'sm@example.com': ['Scrum Master'] }
  const read = parseAccess(JSON.stringify(older))
  assert.ok(rightsFor(read, 'ada@example.com').actions.has('broadcast.manage'), 'an older file: Admin gets it')
  assert.ok(!rightsFor(read, 'tm@example.com').actions.has('broadcast.manage') && !rightsFor(read, 'sm@example.com').actions.has('broadcast.manage'), 'nobody else')
  assert.match(serializeAccess(read), /"permissions": 16/)
  setBroadcastsGuard(false)
  assert.throws(() => assertCanManageBroadcasts(), /Not saved: only people with “Broadcasts/)
  setBroadcastsGuard(true)
  assert.doesNotThrow(() => assertCanManageBroadcasts())
  setBroadcastsGuard(false)
  assert.deepEqual(adminSections.pages.find((section) => section.key === 'broadcasts').needs, ['broadcast.manage'])
  assert.ok(!sectionsFor('pages', (action) => action !== 'broadcast.manage').some((section) => section.key === 'broadcasts'), 'not shown without the right')
  assert.deepEqual(pagesOfFile('data/broadcasts.json', 'data/planning-data.json').pages, ['admin:pages'], 'no notice on every page for a newer file')
})

test('BRD-10: the banner and the setup show the message as text only — never HTML, Markdown or a link (TC-BRD-06)', () => {
  for (const file of ['src/components/BroadcastBanner.tsx', 'src/components/BroadcastsPanel.tsx']) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|innerHTML|<Markdown|markdown|href=/, file)
    assert.doesNotMatch(source, /window\.confirm/, `${file}: confirmations are pop-ups`)
  }
  assert.match(readFileSync(new URL('../src/components/BroadcastBanner.tsx', import.meta.url), 'utf8'), /\{entry\.message\}/)
})
