import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cleanLink, doneBy, doneCount, isCompleted, markDone, safeUrl, broadcastPictures, occurrence } from '../src/broadcasts.ts'
import { assertCanMarkBroadcastDone, setBroadcastDoneGuard } from '../src/accessSave.ts'
import * as lib from '../src/broadcasts.ts'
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
  assert.equal(statusOf(early, '2026-12-17'), 'ended', 'a scheduled reminder ended before it starts')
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
  assert.deepEqual(dismissFor('ana@example.com', 'b-3', ['b-3']), ['b-3'], 'a reminder no longer in the file is forgotten')
  globalThis.localStorage = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.deepEqual(dismissedFor('ana@example.com'), [], 'storage blocked: nothing remembered, no error')
  dismissFor('ana@example.com', 'b-1', ['b-1'])
  delete globalThis.localStorage
})

test('BRD-03, BRD-04: validation of a new reminder — message required, at most 300 characters, 1 to 30 days, start today or later (TC-BRD-03)', () => {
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

test('BRD-09, BRD-10: broadcasts.json — read strictly, texts cleaned and cut, no e-mail kept, merged by reminder (TC-BRD-04)', () => {
  const text = serializeBroadcasts(one())
  assert.deepEqual(parseBroadcasts(text), one())
  assert.throws(() => parseBroadcasts('{'), /not valid JSON/)
  assert.throws(() => parseBroadcasts(JSON.stringify({ schema: 2, kind: 'broadcasts', broadcasts: {} })), /not a reminders file/)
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
  assert.throws(() => mergeBroadcastsText(serializeBroadcasts(full), fromMine, fromTheirs, true), /do not fit together.*more than 200 reminders.*Your change is kept here/, 'GIT-73: a merge over 200 reminders is refused, neither side dropped')
})

test('BRD-02, BRD-11: “Reminders” is permissions 16 — Tool Owner and Admin by default and for an older access.json; the write guard; Admin → Pages & reports → Reminders (TC-BRD-05)', () => {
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
  assert.match(serializeAccess(read), /"permissions": 21/)
  setBroadcastsGuard(false)
  assert.throws(() => assertCanManageBroadcasts(), /Not saved: only people with “Reminders/)
  setBroadcastsGuard(true)
  assert.doesNotThrow(() => assertCanManageBroadcasts())
  setBroadcastsGuard(false)
  assert.deepEqual(adminSections.pages.find((section) => section.key === 'broadcasts').needs, ['broadcast.manage', 'windchill.import'])
  assert.ok(!sectionsFor('pages', (action) => action !== 'broadcast.manage' && action !== 'windchill.import').some((section) => section.key === 'broadcasts'), 'not shown without the right')
  assert.deepEqual(pagesOfFile('data/broadcasts.json', 'data/planning-data.json').pages, ['admin:pages'], 'no notice on every page for a newer file')
})

test('BRD-10, BRD-14: the banner and the setup show the message as text only — never HTML, Markdown or a link; a link only as its own button (TC-BRD-06)', () => {
  for (const file of ['src/components/BroadcastBanner.tsx', 'src/components/BroadcastsPanel.tsx']) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.doesNotMatch(source, /dangerouslySetInnerHTML|innerHTML|<Markdown|markdown/, file)
    // BRD-14: the only link is a link's own checked https:// address (safeUrl when read), never the message.
    assert.deepEqual([...source.matchAll(/href=\{([^}]*)\}/g)].map((found) => found[1]), file.endsWith('Banner.tsx') ? ['link.url'] : [], file)
    assert.doesNotMatch(source, /window\.confirm/, `${file}: confirmations are pop-ups`)
  }
  assert.match(readFileSync(new URL('../src/components/BroadcastBanner.tsx', import.meta.url), 'utf8'), /\{entry\.message\}/)
})

test('BRD-13: links — up to three, a page of the app or an https:// web link; anything else is left out (TC-BRD-10)', () => {
  assert.equal(safeUrl('https://example.invalid/team/wiki?page=1'), 'https://example.invalid/team/wiki?page=1')
  for (const bad of ['http://example.invalid', 'javascript:alert(1)', 'data:text/html,x', 'https://user:pw@example.invalid', 'ftp://example.invalid', 'example.invalid', `https://example.invalid/${'x'.repeat(500)}`, 42]) assert.equal(safeUrl(bad), '', String(bad).slice(0, 40))
  assert.deepEqual(cleanLink({ page: 'pulse', label: '' }), { label: 'pulse', page: 'pulse' })
  assert.deepEqual(cleanLink({ url: 'https://example.invalid/x', label: '' }), { label: 'example.invalid', url: 'https://example.invalid/x' })
  assert.equal(cleanLink({ page: '../admin', url: 'javascript:x' }), null)
  const read = parseBroadcasts(JSON.stringify({ schema: 1, kind: 'broadcasts', broadcasts: { 'b-1': { message: 'Read the plan', start: '2026-12-17', days: 3, links: [{ page: 'pulse', label: 'Pulse<b>' }, { url: 'javascript:alert(1)', label: 'x' }, { url: 'https://example.invalid/a' }, { page: 'home' }, { page: 'admin' }] } } }))
  assert.deepEqual(read.broadcasts['b-1'].links, [{ label: 'Pulse<b>', page: 'pulse' }, { label: 'example.invalid', url: 'https://example.invalid/a' }, { label: 'home', page: 'home' }], 'the bad one left out, at most three')
  assert.match(broadcastProblem({ message: 'x', days: 3, start: '2026-12-17', links: [{ url: 'http://example.invalid' }] }, '2026-12-17'), /Link 1: .*https:\/\//)
  assert.equal(broadcastProblem({ message: 'x', days: 3, start: '2026-12-17', links: [{ page: 'pulse' }, { url: 'https://example.invalid' }] }, '2026-12-17'), '')
})

test('BRD-15, BRD-16: assigned to people — only they see it (by name, letter case ignored), it cannot be dismissed, roles are not used; no e-mail kept (TC-BRD-11)', () => {
  const file = addBroadcast(emptyBroadcasts(), 'b-t', input({ message: 'Sign the plan', people: ['Ana Costa', 'ben okafor', 'Ben Okafor', 'eve@example.com', ' '], audience: ['Admin'] }), 'Tina', at)
  const task = file.broadcasts['b-t']
  assert.deepEqual(task.people, ['Ana Costa', 'ben okafor'], 'each once, no e-mail address')
  assert.deepEqual(task.audience, [], 'assigned to people: the roles are not used')
  assert.ok(visibleTo(task, [], 'ANA COSTA') && !visibleTo(task, ['Admin'], 'Chen Wei') && !visibleTo(task, ['Admin'], ''), 'only the people, whatever their roles')
  assert.deepEqual(shownBroadcasts(file, '2026-12-17', [], ['b-t'], 'Ana Costa').map((entry) => entry.id), ['b-t'], 'a task is not hidden by Dismiss')
  assert.deepEqual(shownBroadcasts(file, '2026-12-17', ['Admin'], [], 'Chen Wei'), [])
  assert.deepEqual(parseBroadcasts(serializeBroadcasts(file)), file, 'round trip')
  // Never a task turned into a reminder for everyone: a person with only an e-mail address is refused, not left out.
  assert.match(broadcastProblem({ message: 'x', days: 3, start: '2026-12-17', people: ['Ana Costa', 'eve@example.com'] }, '2026-12-17'), /eve@example\.com has no display name/)
  assert.equal(broadcastProblem({ message: 'x', days: 3, start: '2026-12-17', people: ['Ana Costa', 'Ben Okafor <ben@example.com>'] }, '2026-12-17'), '')
  const named = addBroadcast(emptyBroadcasts(), 'b-n', input({ people: ['Ben Okafor <ben@example.com>'] }), 'Tina', at).broadcasts['b-n']
  assert.deepEqual(named.people, ['Ben Okafor'], 'a trailing <e-mail> of an identity is not kept')
  assert.ok(visibleTo(named, [], 'ben okafor <ben@example.com>') && visibleTo(named, [], 'Ben  Okafor'))
})

test('BRD-17…BRD-19: Mark as done — only one\'s own name; gone for them; completed when everyone is done; done marks of two saves kept together (TC-BRD-12)', () => {
  let file = addBroadcast(emptyBroadcasts(), 'b-t', input({ people: ['Ana Costa', 'Ben Okafor'] }), 'Tina', at)
  assert.equal(markDone(file, 'b-t', 'Chen Wei', at), file, 'not assigned: nothing changes')
  const ana = markDone(file, 'b-t', 'ana costa', '2026-12-17T10:00:00Z')
  assert.deepEqual(ana.broadcasts['b-t'].done, { 'Ana Costa': '2026-12-17T10:00:00.000Z' }, 'stored under the name as assigned')
  assert.ok(doneBy(ana.broadcasts['b-t'], 'Ana Costa') && doneCount(ana.broadcasts['b-t']) === 1 && !isCompleted(ana.broadcasts['b-t']))
  assert.deepEqual(shownBroadcasts(ana, '2026-12-17', [], [], 'Ana Costa'), [], 'gone for Ana')
  assert.equal(shownBroadcasts(ana, '2026-12-17', [], [], 'Ben Okafor').length, 1, 'still there for Ben')
  assert.equal(statusOf(ana.broadcasts['b-t'], '2026-12-17'), 'active')
  // Ana and Ben mark it done at the same time from two browsers: both marks are kept; then it is completed.
  const ben = markDone(file, 'b-t', 'Ben Okafor', '2026-12-17T10:01:00Z')
  const merged = parseBroadcasts(mergeBroadcastsText(serializeBroadcasts(file), serializeBroadcasts(ana), serializeBroadcasts(ben), true))
  assert.deepEqual(Object.keys(merged.broadcasts['b-t'].done).sort(), ['Ana Costa', 'Ben Okafor'])
  assert.equal(statusOf(merged.broadcasts['b-t'], '2026-12-17'), 'completed')
  assert.deepEqual(shownBroadcasts(merged, '2026-12-17', [], [], 'Ben Okafor'), [], 'completed: nobody sees it')
  // A done mark for someone not assigned, or with no valid time, is not read.
  file = parseBroadcasts(JSON.stringify({ schema: 1, kind: 'broadcasts', broadcasts: { 'b-t': { ...ana.broadcasts['b-t'], done: { 'Ana Costa': 'x', 'Chen Wei': at } } } }))
  assert.equal(file.broadcasts['b-t'].done, undefined)
})

test('BRD-20: marking done needs no right, but never in View as (TC-BRD-12)', () => {
  setBroadcastDoneGuard(false)
  assert.throws(() => assertCanMarkBroadcastDone(), /View as/)
  setBroadcastDoneGuard(true)
  assertCanMarkBroadcastDone()
  const source = readFileSync(new URL('../src/useGitSharedFiles.ts', import.meta.url), 'utf8')
  const body = source.slice(source.indexOf('async function markBroadcastDone'), source.indexOf('// PGB-03'))
  assert.match(body, /trackRead\(target, token\)/, 'applied to the file as it is in Git')
  assert.match(body, /\(_base: string \| null, _mine: string, theirs: string\) => apply\(theirs\)/, 'on a merge: only the done mark on their file')
  assert.doesNotMatch(body, /assertCanManageBroadcasts/)
})

test('BRD-16: the task pop-up — once per opening of the app, after the other start pop-ups, never together with the PI review pop-ups; the risk question waits for it (TC-BRD-11)', () => {
  const banner = readFileSync(new URL('../src/components/BroadcastBanner.tsx', import.meta.url), 'utf8')
  assert.match(banner, /takeStartSlot\('broadcast'\)/, 'the start slot of the PI review pop-ups')
  assert.match(banner, /let phase: Phase = 'waiting'/, 'kept outside the component: once per page load')
  assert.match(banner, /title=\{tasks\.length === 1 \? 'A task for you'/)
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(app, /<StartNotices [^\n]*me=\{access\.viewingAs \? '' : my\.self\.me\.name \?\? ''\} waiting=\{popupsWait\} onShown=\{setBroadcastShown\}/)
  assert.match(app, /openActionPage\(key as Page\)/, 'a page link uses the shared action route')
  assert.match(app, /const openActionPage = [\s\S]*?guarded\(\(\) => \{ setPageRequest\(request\); setPageNow\(target\) \}, 'page'\)/, 'the shared action route enters the leave guard')
  assert.match(app, /nav=\{linkNav\}/)
})

test('BRD-21: a link can open every page of the menu — built-in pages, added pages and Release Details entries — and is kept from Git by its key (TC-BRD-14)', async () => {
  const { cleanLink } = await import('../src/broadcasts.ts')
  assert.deepEqual(cleanLink({ label: 'CoNQ', page: 'ondemand:p-conq' }), { label: 'CoNQ', page: 'ondemand:p-conq' })
  assert.deepEqual(cleanLink({ label: 'Clinical Platform', page: 'release:clinical-platform' }), { label: 'Clinical Platform', page: 'release:clinical-platform' })
  assert.deepEqual(cleanLink({ label: 'PI Review', page: 'pireview' }), { label: 'PI Review', page: 'pireview' }, 'a built-in page as before')
  assert.equal(cleanLink({ label: 'x', page: 'javascript:alert(1)' }), null, 'no other characters (no parentheses, spaces or slashes)')
  assert.equal(cleanLink({ label: 'x', page: `ondemand:${'a'.repeat(90)}` }), null, 'at most 80 characters')
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.match(app, /\.\.\.releaseLinks\.map\(\(pin\) => \(\{ id: pin\.id, key: pin\.id/, 'the Release Details and Other views entries, by the menu pin keys')
  assert.match(app, /pagesOfGroup\(menu\.layout, onDemand\.pages, group\.id\)\)\.filter\(\(entry\) => !isHidden\(menu\.layout, entry\.id\)\)\.map\(\(entry\) => \(\{ id: `ondemand:\$\{entry\.id\}`, key: `ondemand:\$\{entry\.id\}`/, 'the added pages of every menu group')
  assert.match(app, /if \(key\.startsWith\('ondemand:'\)\) \{ openOnDemand/, 'an added page opens as from the menu')
  assert.match(app, /if \(target\.page === 'board'\) openView\(target\.viewId\); else openWindchill\(target\.viewId\)/, 'a stream opens its view or export')
})

test('BRD-37: the Page field offers every page of the menu — Admin pages too — in menu order, searchable, and an Admin page opens as from the menu (TC-BRD-25)', async () => {
  const { cleanLink } = await import('../src/broadcasts.ts')
  assert.deepEqual(cleanLink({ label: 'Storage', page: 'admin:storage' }), { label: 'Storage', page: 'admin:storage' }, 'an Admin page is kept from Git by its key')
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.match(app, /const linkPages: LinkPage\[\] = inMenuOrder\(\[/, 'in the menu order of the groups and pages (PGB-44, PGB-45)')
  assert.match(app, /\.\.\.settingsPages\.map\(\(item\) => \(\{ id: `admin:\$\{item\.key\}`, key: `admin:\$\{item\.key\}`, label: item\.label, group: 'Admin' \}\)\)/, 'the Admin pages, as the menu lists them')
  assert.match(app, /key\.startsWith\('admin:'\) \? settingsPageAllowed\(key\.slice\('admin:'\.length\)\)/, 'an Admin page only for the people whose rights show it in their menu (else the link says their role cannot open it)')
  assert.match(app, /if \(key\.startsWith\('admin:'\)\) \{ openSettings\(key\.slice\('admin:'\.length\) as SettingsTab\); return \}/, 'it opens as from the menu')
  const panel = readFileSync(new URL('../src/components/BroadcastsPanel.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.match(panel, /<SearchSelect label="Page" listLabel="Pages of the menu"/, 'the shared searchable select')
  assert.match(panel, /hint: page\.group/, 'each page with its menu group')
  assert.doesNotMatch(panel, /<optgroup/, 'no plain select any more')
})

// BRD-38…BRD-42: repeating broadcasts. Synthetic names only.
const series = (extra = {}) => ({ message: 'Enter your planned hours.', severity: 'info', start: '2027-02-01', days: 5, audience: [], by: 'Tina Owner', at: '2027-01-20T08:00:00.000Z', repeat: 'monthly', ...extra })
const inFile = (entry) => ({ schema: 1, kind: 'broadcasts', broadcasts: { 'b-1': entry } })
const shownOn = (entry, day) => lib.shownBroadcasts(inFile(entry), day, [], [], 'Ana Costa').length === 1

test('BRD-38, BRD-39: a reminder repeats weekly to yearly from its start day, month ends and leap years included (TC-BRD-26)', () => {
  const starts = (start, repeat, count) => Array.from({ length: count }, (_, n) => lib.repeatStart(start, repeat, n))
  assert.deepEqual(starts('2026-12-28', 'weekly', 3), ['2026-12-28', '2027-01-04', '2027-01-11'])
  assert.deepEqual(starts('2027-01-31', 'monthly', 4), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'], 'the last day of a shorter month, then the 31st again')
  assert.deepEqual(starts('2026-11-30', 'quarterly', 3), ['2026-11-30', '2027-02-28', '2027-05-30'])
  assert.deepEqual(starts('2026-08-31', 'halfyearly', 3), ['2026-08-31', '2027-02-28', '2027-08-31'])
  assert.deepEqual(starts('2028-02-29', 'yearly', 5), ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'])
  for (const [day, shown] of [['2027-01-31', false], ['2027-02-01', true], ['2027-02-05', true], ['2027-02-06', false], ['2027-02-28', false], ['2027-03-01', true], ['2028-07-05', true], ['2028-07-06', false]]) assert.equal(shownOn(series(), day), shown, day)
  // Against a plain count: every day of two years, for every repeat and a start day at a month end.
  for (const repeat of Object.keys(lib.repeats)) for (const start of ['2027-01-31', '2027-02-10']) {
    const days = 4, entry = series({ repeat, start, days }), expected = new Set(starts(start, repeat, 110).flatMap((first) => Array.from({ length: days }, (_, n) => lib.addDays(first, n))))
    for (let n = -5; n < 730; n++) { const day = lib.addDays(start, n); assert.equal(shownOn(entry, day), expected.has(day), `${repeat} from ${start}: ${day}`) }
  }
  // The last day for a repeat, and End now: between two repeats, during one, and before the first.
  assert.equal(shownOn(series({ until: '2027-03-01' }), '2027-03-05'), true, 'the repeat that starts on the last day is shown in full')
  assert.equal(shownOn(series({ until: '2027-03-01' }), '2027-04-01'), false)
  assert.equal(shownOn(series({ ended: '2027-03-03' }), '2027-03-02'), true)
  for (const day of ['2027-03-03', '2027-04-01', '2030-01-01']) assert.equal(shownOn(series({ ended: '2027-03-03' }), day), false, `ended: ${day}`)
  assert.equal(lib.statusOf(lib.occurrence(series({ ended: '2027-01-25' }), '2027-02-01'), '2027-02-01'), 'ended')
})

test('BRD-38: a repeat is shorter than its interval; a wrong one read from Git is shown once (TC-BRD-27)', () => {
  const input = { message: 'Hours', days: 7, start: '2027-02-01' }
  assert.equal(lib.broadcastProblem({ ...input, repeat: 'weekly' }, '2027-01-20'), '')
  assert.match(lib.broadcastProblem({ ...input, days: 8, repeat: 'weekly' }, '2027-01-20'), /at most 7 for a weekly reminder/)
  assert.match(lib.broadcastProblem({ ...input, days: 29, repeat: 'monthly' }, '2027-01-20'), /at most 28 for a monthly reminder/)
  assert.match(lib.broadcastProblem({ ...input, repeat: 'yearly', until: '2027-01-31' }, '2027-01-20'), /before the start date/)
  const added = lib.addBroadcast(lib.emptyBroadcasts(), 'b-1', { ...input, severity: 'info', audience: [], repeat: 'halfyearly', until: '2028-12-31' }, 'Tina Owner', '2027-01-20T08:00:00Z')
  assert.deepEqual(lib.parseBroadcasts(lib.serializeBroadcasts(added)), added, 'read back the same')
  const read = (entry) => lib.parseBroadcasts(JSON.stringify(inFile(entry))).broadcasts['b-1']
  for (const wrong of [{ repeat: 'hourly' }, { repeat: 'toString' }, { repeat: 'weekly', days: 8 }, { until: '31/12/2027' }, { until: '2027-01-01' }]) { const entry = read(series(wrong)); assert.equal(entry.repeat, undefined, JSON.stringify(wrong)); assert.equal(entry.until, undefined) }
})

test('BRD-40, BRD-41: Dismiss and Done hold for one occurrence; earlier Done marks are kept, two saves joined (TC-BRD-28)', () => {
  const current = (day, entry = series()) => lib.dismissId('b-1', lib.occurrence(entry, day))
  assert.equal(lib.shownBroadcasts(inFile(series()), '2027-02-02', [], [current('2027-02-02')]).length, 0)
  assert.equal(lib.shownBroadcasts(inFile(series()), '2027-03-02', [], [current('2027-02-02')]).length, 1, 'back with the next repeat')
  assert.equal(lib.dismissId('b-1', { ...series(), repeat: undefined }), 'b-1')
  const task = inFile(series({ people: ['Ana Costa', 'Ben Okafor'] }))
  const ana = lib.markDone(task, 'b-1', 'ana costa', '2027-02-02T09:00:00Z'), ben = lib.markDone(task, 'b-1', 'Ben Okafor', '2027-02-03T09:00:00Z')
  const both = lib.parseBroadcasts(lib.mergeBroadcastsText(lib.serializeBroadcasts(task), lib.serializeBroadcasts(ana), lib.serializeBroadcasts(ben), true)), entry = both.broadcasts['b-1']
  assert.deepEqual(entry.doneOn, { '2027-02-01': { 'Ana Costa': '2027-02-02T09:00:00.000Z', 'Ben Okafor': '2027-02-03T09:00:00.000Z' } })
  assert.equal(lib.statusOf(lib.occurrence(entry, '2027-02-04'), '2027-02-04'), 'completed')
  assert.equal(lib.shownBroadcasts(both, '2027-03-01', [], [], 'Ana Costa').length, 1, 'to do again the next month')
  const march = lib.markDone(both, 'b-1', 'Ana Costa', '2027-03-02T09:00:00Z')
  assert.deepEqual(Object.keys(march.broadcasts['b-1'].doneOn), ['2027-02-01', '2027-03-01'])
  assert.deepEqual(Object.keys(lib.markDone(task, 'b-1', 'Ana Costa', '2027-02-20T09:00:00Z').broadcasts['b-1'].doneOn), ['2027-02-01'], 'never a repeat still to come')
})

test('BRD-42: the list shows the current or next occurrence and the one after it (TC-BRD-29)', () => {
  const at = (day, entry = series()) => [lib.occurrence(entry, day).start, lib.statusOf(lib.occurrence(entry, day), day), lib.nextStart(entry, day)]
  assert.deepEqual(at('2027-01-20'), ['2027-02-01', 'scheduled', '2027-03-01'])
  assert.deepEqual(at('2027-02-03'), ['2027-02-01', 'active', '2027-03-01'])
  assert.deepEqual(at('2027-02-10'), ['2027-03-01', 'scheduled', '2027-04-01'])
  assert.deepEqual(at('2027-03-03', series({ until: '2027-03-31' })), ['2027-03-01', 'active', ''])
  assert.deepEqual(at('2027-06-01', series({ until: '2027-03-31' })), ['2027-03-01', 'ended', ''])
})

test('BRD-43: a reminder keeps its guide of texts and pictures; wrong steps are left out (TC-BRD-31)', () => {
  const picture = `${'a'.repeat(32)}.jpg`
  const file = addBroadcast(emptyBroadcasts(), 'b-g', { message: 'Update the risk list', severity: 'info', start: '2027-01-04', days: 5, audience: [], repeat: 'monthly', guide: [{ text: ' Open the page ', picture }, { text: '', picture: '../x.jpg' }, { text: 'Save' }] }, 'Ana Costa', '2027-01-01T09:00:00Z')
  const read = parseBroadcasts(serializeBroadcasts(file))
  assert.deepEqual(read.broadcasts['b-g'].guide, [{ text: 'Open the page', picture }, { text: 'Save' }])
  assert.deepEqual(occurrence(read.broadcasts['b-g'], '2027-02-05').guide?.length, 2, 'each repeat has it')
  assert.deepEqual([...broadcastPictures(read)], [picture])
  const merged = parseBroadcasts(mergeBroadcastsText(null, serializeBroadcasts(file), serializeBroadcasts(emptyBroadcasts()), true))
  assert.equal(merged.broadcasts['b-g'].guide.length, 2)
  assert.equal('guide' in addBroadcast(emptyBroadcasts(), 'b-h', { message: 'x', severity: 'info', start: '2027-01-04', days: 1, audience: [], guide: [] }, 'Ana Costa', '2027-01-01T09:00:00Z').broadcasts['b-h'], false)
  assert.equal(parseBroadcasts(JSON.stringify({ schema: 1, kind: 'broadcasts', broadcasts: { 'b-l': { ...file.broadcasts['b-g'], guide: Array.from({ length: 25 }, () => ({ text: 'step' })) } } })).broadcasts['b-l'].guide.length, 20)
})
