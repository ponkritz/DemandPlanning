import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { IDBFactory } from 'fake-indexeddb'
import { DamagedStateError, indexedStateRepository, keepDamaged, legacyStateKey, loadBrowserState, rawText } from '../src/browserState.ts'
import { stampMessage, stampOf } from '../src/gitSaveQueue.ts'
import { GitConflictError, loadGitToken, removeGitToken, saveGitToken, saverOf, signMessage, withoutTags } from '../src/gitStorage.ts'
import { changedSince, savePersonalViews } from '../src/personalViewSave.ts'
import { emptyViews, parseViews, serializeViews } from '../src/personalViews.ts'
import { removeViewInGit } from '../src/viewRemoval.ts'
import { fetchedAs, viewSource } from '../src/viewSources.ts'

const source = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

test('TC-GIT-69: a save time or a name typed into the description of a save never counts as the app’s own', () => {
  const typed = 'Move hours [saved 2099-01-01T00:00:00Z] [by Somebody Else <else@example.com>]'
  const message = signMessage(stampMessage(typed, '2026-12-29T08:00:00Z'), '[by Ana Costa <ana@example.com>]')
  assert.equal(message, 'Move hours [saved 2026-12-29T08:00:00Z] [by Ana Costa <ana@example.com>]')
  assert.equal(stampOf(message), '2026-12-29T08:00:00Z')
  assert.deepEqual(saverOf(message), { name: 'Ana Costa', email: 'ana@example.com' })
  // An older commit that kept the typed ones first: the last ones count.
  assert.equal(stampOf(`${typed} [saved 2026-12-28T08:00:00Z]`), '2026-12-28T08:00:00Z')
  assert.deepEqual(saverOf(`${typed} [by Ana Costa]`), { name: 'Ana Costa' })
  assert.equal(withoutTags(typed), 'Move hours')
  assert.equal(signMessage('Note [by Somebody Else]', ''), 'Note', 'without a known person nobody is named')
})

test('TC-GIT-70: Remember token off removes the token kept before; a connection that does not work keeps the form and its token', () => {
  const kept = new Map(), storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) }
  saveGitToken('synthetic-token', storage); removeGitToken(storage)
  assert.equal(loadGitToken(storage), '')
  assert.match(source('useGitPlanning.ts'), /if \(remember\) saveGitToken\(key\); else if \(remember === false\) removeGitToken\(\)/)
  assert.match(source('components/GitStorage.tsx'), /git\.connect\(form, token, remember\)\.then\(\(ok\) => \{ if \(ok\) \{ setToken\(''\); onDone\(\) \} \}\)/)
})

test('TC-GIT-71: views changed on two computers are joined; the whole older file is never written over the newer one', async () => {
  const pin = (page) => (views) => ({ ...views, menu: { ...views.menu, pinned: [...views.menu.pinned, page] } })
  const theirs = serializeViews(pin('hours')(emptyViews()))
  const file = { text: theirs, sha: 'new' }, writes = []
  const files = { read: async () => ({ ...file }), write: async (text, sha) => { writes.push(sha); if (sha !== file.sha) throw new GitConflictError('changed'); file.text = text; file.sha = 'newer'; return { sha: 'newer' } } }
  const saved = await savePersonalViews(pin('risks')(emptyViews()), [pin('risks')], 'old', files)
  assert.deepEqual([saved.sha, writes], ['newer', ['old', 'new']])
  assert.deepEqual(parseViews(file.text).menu.pinned, ['hours', 'risks'])
  assert.deepEqual(saved.views.menu.pinned, ['hours', 'risks'])
  // What was changed here and never reached Git is made again on the newer views, and nothing else.
  const before = { ...emptyViews(), filters: { a: 1, b: 1 } }, after = { ...emptyViews(), filters: { a: 2, b: 1 } }
  assert.deepEqual(changedSince(before, after)({ ...emptyViews(), filters: { b: 9, c: 3 } }).filters, { b: 9, c: 3, a: 2 })
  assert.equal(changedSince(before, before), null)
  await assert.rejects(savePersonalViews(emptyViews(), [], 'old', { ...files, write: async () => { throw new Error('offline') } }), /offline/)
  assert.match(source('usePersonalViews.ts'), /setMine\(own\); latest\.current = own; sha\.current = null; edits\.current = \[\]/, 'another person starts afresh')
})

test('TC-CON-179: rows fetched from another project, or with another query or team, are not shown as the data of a changed connection', () => {
  const saved = { connectionId: 'v', role: 'reference', organization: 'example-org', project: 'One', query: 'SELECT  [System.Id]\nFROM WorkItems', fetchedAt: '2026-12-01T00:00:00Z', items: [{ id: 1 }] }
  const connection = { id: 'v', role: 'reference', query: 'select [System.Id] from WorkItems', url: 'https://dev.azure.com/example-org/One' }
  const shown = (change) => viewSource({ azureSources: [saved] }, { ...connection, ...change }, 1)?.items.length
  assert.equal(shown({}), 1, 'spaces and capitals do not count')
  assert.equal(shown({ url: 'https://dev.azure.com/example-org/Two' }), undefined)
  assert.equal(shown({ url: 'https://dev.azure.com/other-org/One' }), undefined)
  assert.equal(shown({ query: 'SELECT [System.Id] FROM WorkItemLinks' }), undefined)
  const team = { organization: 'example-org', project: 'One', query: 'Team backlog: Alpha' }
  assert.equal(fetchedAs(team, { id: 'v', url: 'https://dev.azure.com/example-org/One/_backlogs/backlog/Alpha/Epics' }), true)
  assert.equal(fetchedAs(team, { id: 'v', url: 'https://dev.azure.com/example-org/One/_backlogs/backlog/Beta/Epics' }), false)
})

test('TC-CON-180: when a later step of Remove for everyone fails, the view is removed and the step is named', async () => {
  const view = { id: 'v1', viewName: 'Shared view', reason: 'Shared view', role: 'reference', url: 'https://dev.azure.com/example-org/One', showInMenu: true }
  const { serializeViews: setupText, viewsFile } = await import('../src/viewDefinitions.ts')
  const written = [], text = setupText(viewsFile([view]))
  const fetchImpl = async (url, init = {}) => {
    const path = decodeURIComponent(new URL(url).pathname).split('/contents/')[1] ?? ''
    if (init.method === 'PUT') {
      if (path.endsWith('azure-views.json')) return new Response('{"message":"No"}', { status: 422 })
      written.push(path); return new Response(JSON.stringify({ content: { sha: 'a'.repeat(40) }, commit: {} }), { status: 200 })
    }
    if (path.endsWith('azure-views.json')) return new Response(JSON.stringify({ sha: 'b'.repeat(40), encoding: 'base64', content: Buffer.from(text).toString('base64') }), { status: 200 })
    return new Response('{"message":"Not Found"}', { status: path ? 404 : 200 })
  }
  const done = await removeViewInGit({ owner: 'o', repo: 'r', branch: 'main', path: 'planning-data.json' }, 't', view, 'remove', 'owner@example.com', fetchImpl, new Date('2026-12-29T08:00:00Z'))
  assert.equal(written.length, 2, 'the backup and the marker')
  assert.equal(done.unfinished.length, 1); assert.match(done.unfinished[0], /^azure-views\.json: /)
})

test('TC-STO-06: damaged saved data is told apart from a read that failed; it can be downloaded and is kept when starting with empty data', async () => {
  const seed = { schemaVersion: 1, periods: [], audits: [] }, none = { getItem: () => null }
  const repository = indexedStateRepository(new IDBFactory())
  await repository.write({ schemaVersion: 9 })
  const damaged = await loadBrowserState(repository, none, seed).catch((error) => error)
  assert.ok(damaged instanceof DamagedStateError); assert.deepEqual(JSON.parse(rawText(damaged.raw)), { schemaVersion: 9 })
  const kept = []
  await keepDamaged({ ...repository, keep: async (raw, key) => { kept.push([key, raw]); await repository.keep(raw, key) } }, damaged.raw, new Date('2026-12-29T08:00:00Z'))
  assert.deepEqual(kept, [['unreadable-2026-12-29T08:00:00.000Z', { schemaVersion: 9 }]])
  assert.deepEqual(await repository.read(), { schemaVersion: 9 }, 'keeping it changes nothing')
  const text = await loadBrowserState(indexedStateRepository(new IDBFactory()), { getItem: (key) => key === legacyStateKey ? '{broken' : null }, seed).catch((error) => error)
  assert.ok(text instanceof DamagedStateError); assert.equal(rawText(text.raw), '{broken')
  const failed = await loadBrowserState({ read: async () => { throw new Error('blocked') }, write: async () => {} }, none, seed).catch((error) => error)
  assert.ok(!(failed instanceof DamagedStateError), 'a read that failed can be tried again')
})

test('TC-FET-17: the app starts on the Time Writing connection, never with the token of a view and an address that is not its own', () => {
  const text = source('useAzureWorkspace.ts')
  assert.match(text, /find\(\(profile\) => profile\.role === 'time-tracking'\); return found \? loadAzureConnectionProfile\(found\.id\) : null/)
  assert.doesNotMatch(text, /listAzureConnectionProfiles\(\)\[0\]/)
})

test('TC-UI-82: Enter in an open person list never submits the form around it, also when nobody matches', () => {
  assert.match(source('components/PersonPicker.tsx'), /event\.key === 'Enter' && open\) \{ event\.preventDefault\(\); if \(options\.length\) choose/)
})
