import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const setup = { fields: [{ key: 'title', label: 'Risk', type: 'text', mode: 'optional' }, { key: 'description', label: 'Description', type: 'longtext', mode: 'optional' }, { key: 'status', label: 'Status', type: 'fixed', mode: 'optional', values: [{ key: 'open', label: 'Open' }, { key: 'closed', label: 'Closed' }] }] }
const entry = (over = {}) => ({ id: 'r-abc', title: 'Late supplier', description: '', features: [], status: 'open', by: 'Ana Costa', at: '2026-12-01T09:00:00Z', ...over })
const label = (status) => status === 'closed' ? 'Closed' : 'Open'

test('REC-33: a save adds one History entry per entry recorded or changed — who, when, the fields that changed (old → new); nothing for an entry left as it was (TC-REC-27)', async () => {
  const { historyEntries, snapshotOf } = await import('../src/recordHistory.ts')
  const snap = (value) => snapshotOf(value, setup, label)
  const added = historyEntries({}, { 'r-abc': snap(entry()) }, 'Ana Costa', '2026-12-01T09:00:00Z')
  assert.equal(added['r-abc'].added, true)
  assert.deepEqual(added['r-abc'].changes.map((change) => [change.column, change.to]), [['title', 'Late supplier'], ['status', 'Open']], 'the fields that have a value')
  const changed = historyEntries({ 'r-abc': snap(entry()) }, { 'r-abc': snap(entry({ description: 'Two weeks', status: 'closed' })) }, 'Ben Okafor', '2026-12-02T09:00:00Z')
  assert.deepEqual(changed['r-abc'].changes, [{ column: 'description', from: '', to: 'Two weeks' }, { column: 'status', from: 'Open', to: 'Closed' }])
  assert.equal(changed['r-abc'].by, 'Ben Okafor')
  assert.equal(changed['r-abc'].added, undefined)
  assert.deepEqual(historyEntries({ 'r-abc': snap(entry()) }, { 'r-abc': snap(entry()) }, 'Ben Okafor', '2026-12-02T09:00:00Z'), {}, 'no change: no entry')
  assert.equal(historyEntries({}, { 'r-abc': snap(entry()) }, 'ana@example.com', '2026-12-02T09:00:00Z')['r-abc'].by, 'someone', 'never an e-mail address')
})

test('REC-34, REC-35: the History is a file of its own beside the data file — read strictly, merged by log entry, the last 100 per entry; the data file is untouched (TC-REC-28)', async () => {
  const { emptyHistory, historyPaths, mergeRecordHistoryText, parseRecordHistory, serializeRecordHistory, withHistory } = await import('../src/recordHistory.ts')
  assert.deepEqual(historyPaths, { risks: 'risks/risks-history.json', improvements: 'improvements/improvements-history.json', initiatives: 'ai-initiatives/ai-initiatives-history.json' })
  const one = { id: 'l1', at: '2026-12-01T09:00:00.000Z', by: 'Ana Costa', added: true, changes: [{ column: 'title', from: '', to: 'Late supplier' }] }
  const two = { id: 'l2', at: '2026-12-02T09:00:00.000Z', by: 'Ben Okafor', changes: [{ column: 'title', from: 'Late supplier', to: 'Late supplier (EU)' }] }
  const mine = serializeRecordHistory(withHistory(emptyHistory('risks'), { 'r-abc': one }))
  const theirs = serializeRecordHistory(withHistory(emptyHistory('risks'), { 'r-abc': two }))
  const merged = parseRecordHistory(mergeRecordHistoryText('risks')(null, mine, theirs, true), 'risks')
  assert.deepEqual(merged.entries['r-abc'].map((entry) => entry.id), ['l1', 'l2'], 'both saves kept, oldest first')
  assert.throws(() => parseRecordHistory(mine, 'improvements'), /not of improvements/)
  assert.throws(() => parseRecordHistory('{"schema":2,"kind":"records-history","of":"risks","entries":{}}', 'risks'), /not a records history/)
  const many = Array.from({ length: 120 }, (_, n) => ({ ...two, id: `l${n + 10}`, at: new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString() }))
  const capped = parseRecordHistory(serializeRecordHistory({ ...emptyHistory('risks'), entries: { 'r-abc': many } }), 'risks')
  assert.equal(capped.entries['r-abc'].length, 100)
  const mailed = parseRecordHistory(JSON.stringify({ schema: 1, kind: 'records-history', of: 'risks', entries: { 'r-abc': [{ ...one, by: 'ana@example.com' }] } }), 'risks')
  assert.equal(mailed.entries['r-abc'][0].by, 'someone')
  const hook = source('useRecords.ts')
  assert.match(hook, /const result = await git\.writeRecords\(key, text,[^\n]*\n[^\n]*\n[^\n]*\n\s*logChange\(before, changed\)/, 'the History is written only after the entries are saved')
  assert.match(hook, /The \$\{kind\.spec\.many\} themselves are saved\./, 'a History that fails never undoes the save; Background jobs says so')
  assert.match(source('useGitRecords.ts'), /queueText\(siblingConfig\(config, historyPaths\[kind\]\), token, text, commitMessage, mergeRecordHistoryText\(kind\)\)/)
})

test('REC-29…REC-31: Risks, Improvements and AI Initiatives have co-owners in builtin-page-tabs.json — named by the Tool Owner, given the kind’s manage rights on the page; no tabs (TC-REC-29)', async () => {
  const { parseBuiltinTabs, serializeBuiltinTabs, withBuiltinOwners, emptyBuiltinTabs, builtinOwnersReason, isBuiltinTabHost } = await import('../src/builtinPageTabs.ts')
  const file = withBuiltinOwners(emptyBuiltinTabs(), 'risks', ['Lead@Example.com', 'not an email'])
  const read = parseBuiltinTabs(serializeBuiltinTabs(file))
  assert.deepEqual(read.pages.risks, { owners: ['lead@example.com'], tabs: [] })
  assert.deepEqual(parseBuiltinTabs(JSON.stringify({ schema: 1, kind: 'builtin-page-tabs', pages: { improvements: { owners: ['a@example.com'], tabs: [{ id: 'x', name: 'Tab' }] } } })).pages.improvements.tabs, [], 'a records page takes no tabs')
  assert.equal(isBuiltinTabHost('risks'), false)
  const viewer = { readOnly: false, viewingAs: false, manager: false, email: 'b@example.com', can: () => false }
  const git = { connected: true, readOnly: false, isSample: false }
  // PGR-11: the Tool Owner and the page's co-owners set who changes a records page (Team Capacity: the Tool Owner only).
  assert.equal(builtinOwnersReason(viewer, git, 'initiatives'), 'Only the Tool Owner and the co-owners of AI Initiatives set who changes it.')
  assert.equal(builtinOwnersReason(viewer, git, 'initiatives', true), '')
  assert.match(builtinOwnersReason(viewer, git, 'teamcapacity', true), /Only the Tool Owner .* names the co-owners of Team Capacity/)
  const page = source('pages/RecordsPage.tsx')
  assert.match(page, /const manage = manageRight \|\| owners\.owns/, 'a co-owner has the manage rights of the kind on its page')
  assert.match(page, /<ViewActions label=\{`page \$\{kind\.spec\.Many\}`\} items=\{\[owners\.item\]\} \/>/, '⋯ → Page rights…')
  const hook = source('useRecordOwners.tsx')
  assert.match(hook, /!env\.viewer\.readOnly && !env\.viewer\.viewingAs && email && owners\.includes\(email\)/, 'fail closed: never in View as, without the roles file or before the file is read')
})

test('REC-32: an entry opens in the drawer from its row, with its fields and its History (ChangeHistory) last; Edit and Remove by the row’s rights (TC-REC-30)', () => {
  const page = source('pages/RecordsPage.tsx')
  assert.match(page, /onRowOpen=\{\(entry, list\) => setOpen\(\{ id: entry\.id, ids: list\.map\(\(item\) => item\.id\) \}\)\}/)
  assert.match(page, /<ChangeHistory items=\{items\} empty=\{empty\}/)
  assert.match(page, /canChange=\{rights\.change\} canRemove=\{rights\.remove\}/)
})

test('PGR-11: a records page has ⋯ → Page rights… — the pop-up of an added page, with the Tool Owner as its Owner, the Co-owners and everyone contributing; set by the Tool Owner and the co-owners (TC-PGR-07)', () => {
  const hook = source('useRecordOwners.tsx')
  assert.match(hook, /label: 'Page rights…'/)
  assert.match(hook, /<RightsDialog name=\{name\} owners=\{owners\} fixedOwner="The Tool Owner \(Admin → People & access\)"/, 'the same pop-up as an added page')
  assert.match(hook, /builtinOwnersReason\(env\.viewer, env\.git, pageId, owns\)/, 'a co-owner may open it; read from the file first (fail closed)')
  const dialog = source('components/PageRightsDialog.tsx')
  assert.match(dialog, /export function PageRightsDialog[\s\S]*<RightsDialog /, 'an added page uses the same RightsDialog')
  assert.match(dialog, /Everyone who sees \{name\}: they record entries and change the ones they recorded\./, 'records: everyone contributes')
})
