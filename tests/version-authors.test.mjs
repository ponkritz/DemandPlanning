import test from 'node:test'
import assert from 'node:assert/strict'
import { authorsByVersion, mergedPulls, renderAuthors } from '../scripts/version-authors.mjs'
import { versionAuthors } from '../src/versionAuthors.ts'

test('DOC-15: merger accounts follow actual first-parent release history, not PR numbers from notes (TC-DOC-05)', () => {
  const a = 'a'.repeat(40), b = 'b'.repeat(40), c = 'c'.repeat(40), d = 'd'.repeat(40), release = 'e'.repeat(40)
  const pulls = [
    { mergeCommit: { oid: a }, mergedBy: { login: 'Pat', name: 'Pat Example' } },
    { mergeCommit: { oid: b }, mergedBy: { login: 'Lee', name: 'lee@example.com' } },
    { mergeCommit: { oid: c }, mergedBy: { login: 'pat' } },
    { mergeCommit: { oid: d }, mergedBy: { login: 'someone' } },
  ]
  const history = `${a}\tNew merge (#2)\n${release}\tRelease v2.0.0 [skip ci]\n${b}\tPR one\n${c}\tPR two\n${d}\tPR three\n${release}\tRelease v1.0.0 [skip ci]\n`
  const existing = [{ login: 'Lee', name: '' }, { login: 'pat', name: '' }, { login: 'someone', name: '' }]
  assert.deepEqual(authorsByVersion(history, pulls), { '2.0.0': existing }, 'an unreleased merge is not added to the last release')
  assert.deepEqual(authorsByVersion(history, pulls, '2.1.0'), { '2.1.0': [{ login: 'Pat', name: 'Pat Example' }], '2.0.0': existing })
  const duplicate = `${release}\tRelease v2.0.0\n${a}\tFirst\n${c}\tSecond\n`
  assert.deepEqual(authorsByVersion(duplicate, pulls), { '2.0.0': [{ login: 'Pat', name: 'Pat Example' }] }, 'one account appears once per release, ignoring case')
  const unsafe = [{ mergeCommit: { oid: a }, mergedBy: { login: 'good', name: '<script>' } }, { mergeCommit: { oid: b }, mergedBy: { login: 'bad@example.com', name: 'Bad' } }]
  assert.deepEqual(authorsByVersion(`${release}\tRelease v2.0.0\n${a}\tFirst\n${b}\tSecond\n`, unsafe), { '2.0.0': [{ login: 'good', name: '' }] }, 'unsafe names and invalid logins are excluded')
  assert.equal(renderAuthors({ '2.0.0': [{ login: 'Pat', name: 'Pat Example' }] }).includes('"2.0.0"'), true)
  assert.ok(Object.values(versionAuthors).every((names) => names.every((author) => typeof author.login === 'string' && !author.name.includes('@'))), 'no email addresses in the index')
})

test('DOC-15: GitHub merger lookup paginates and fails safely (TC-DOC-05)', async () => {
  const calls = []
  const request = async (url, options) => {
    calls.push({ url, options })
    const cursor = JSON.parse(options.body).variables.cursor
    return { ok: true, json: async () => ({ data: { repository: { pullRequests: { nodes: [{ number: cursor ? 2 : 1 }], pageInfo: { hasNextPage: !cursor, endCursor: cursor ? null : 'next' } } } } }) }
  }
  assert.deepEqual((await mergedPulls('owner/repo', 'synthetic-token', request)).map((pr) => pr.number), [1, 2])
  assert.ok(calls.every((call) => call.url === 'https://api.github.com/graphql' && call.options.redirect === 'error'))
  await assert.rejects(mergedPulls('bad/repo/extra', 'synthetic-token', request), /repository/)
  await assert.rejects(mergedPulls('owner/repo', 'synthetic-token', async () => ({ ok: false, status: 403 })), /403/)
  await assert.rejects(mergedPulls('owner/repo', 'synthetic-token', async () => ({ ok: true, json: async () => ({ errors: [{ message: 'failure' }] }) })), /unexpected response/)
})
