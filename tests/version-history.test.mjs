import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { changeText, plainMarkdown, splitChange, versionHistory, versionReleases } from '../src/versionHistory.ts'

// DOC-15 (TC-DOC-05): the Version history read from the release notes — one row per change. Synthetic entries.
const notes = `# Release notes

Version history of the app, newest first.

## v2.1.0 — 2026-12-02

**Added**
- **Holiday hours** — a holiday's hours can be changed on [Time Writing](README.md) (CAP-76).
- **Second change**: with \`code\` and *emphasis*.

**Fixed**
- A fix without a bold title.

DF-1, SM-2; TC-CAP-46.

PR #51.

## v2.0.1 — 2026-12-01

**Fixes**
- **Old kind name** — read as Fixed,
  wrapped onto a second line.

## v2.0.0 — 2026-11-30

Only a paragraph, no list. PR #7.

## Before v1.3.0 — 17 October to 1 November 2026

- **Planning:** the early features.
`

test('DOC-15: the release notes as rows — date, version, kind, title, text and PR per change, in the file’s order (TC-DOC-05)', () => {
  const rows = versionHistory(notes)
  assert.deepEqual(rows.map((row) => [row.version, row.date, row.kind, row.title, row.pr ?? null]), [
    ['2.1.0', '2026-12-02', 'Added', 'Holiday hours', 51],
    ['2.1.0', '2026-12-02', 'Added', 'Second change', 51],
    ['2.1.0', '2026-12-02', 'Fixed', '', 51],
    ['2.0.1', '2026-12-01', 'Fixed', 'Old kind name', null],
    ['2.0.0', '2026-11-30', '', '', 7],
    ['before 1.3.0', '17 October to 1 November 2026', '', 'Planning', null],
  ])
  assert.deepEqual(rows.map((row) => row.order), [0, 1, 2, 3, 4, 5], 'newest first')
  assert.equal(rows[0].text, "a holiday's hours can be changed on Time Writing (CAP-76).", 'links and bold as plain text')
  assert.equal(rows[1].text, 'with code and emphasis.')
  assert.equal(rows[2].text, 'A fix without a bold title.')
  assert.equal(rows[3].text, 'read as Fixed, wrapped onto a second line.', 'a wrapped line continues its change')
  assert.equal(rows[4].text, 'Only a paragraph, no list.', 'an entry without a list: its paragraph, without the PR')
  assert.equal(rows.some((row) => /DF-1|TC-CAP-46/.test(row.text)), false, 'the ID line is not a change')
})

test('DOC-15: one row per release — its date, kinds, changes and PR, newest first (TC-DOC-05)', () => {
  const releases = versionReleases(versionHistory(notes))
  assert.deepEqual(releases.map((row) => [row.version, row.date, row.kinds.join(', '), row.changes.length, row.pr ?? null, row.order]), [
    ['2.1.0', '2026-12-02', 'Added, Fixed', 3, 51, 0],
    ['2.0.1', '2026-12-01', 'Fixed', 1, null, 1],
    ['2.0.0', '2026-11-30', '', 1, 7, 2],
    ['before 1.3.0', '17 October to 1 November 2026', '', 1, null, 3],
  ])
  assert.deepEqual(releases[0].changes.map(changeText), ["Holiday hours — a holiday's hours can be changed on Time Writing (CAP-76).", 'Second change — with code and emphasis.', 'A fix without a bold title.'])
  assert.deepEqual(versionReleases([]), [])
})

test('DOC-15: every PR in a DemandPlanning release is kept once (TC-DOC-05)', () => {
  const source = readFileSync(new URL('../docs/RELEASE-NOTES.md', import.meta.url), 'utf8')
  const release = versionReleases(versionHistory(source)).find((row) => row.version === '16.0.1')
  assert.deepEqual(release.prs, [49, 50])
  const sample = '## v1.0.0 — 2026-01-01\n\n- One.\n\nPR #1.\n\n- Two.\n\nPR #2.\n\nPR #1.\n'
  assert.deepEqual(versionReleases(versionHistory(sample))[0].prs, [1, 2])
})

test('DOC-15: change titles and inline markdown (TC-DOC-05)', () => {
  assert.deepEqual(splitChange('**Title** — text'), { title: 'Title', text: 'text' })
  assert.deepEqual(splitChange('**Title:** text'), { title: 'Title', text: 'text' })
  assert.deepEqual(splitChange('**Title**: text'), { title: 'Title', text: 'text' })
  assert.deepEqual(splitChange('No title here'), { title: '', text: 'No title here' })
  assert.equal(plainMarkdown('**a** *b* `c` [d](e.md)'), 'a b c d')
})

test('DOC-15: every version of this build’s release notes is in the Version history, the newest first (TC-DOC-05)', () => {
  const source = readFileSync(new URL('../docs/RELEASE-NOTES.md', import.meta.url), 'utf8')
  const rows = versionHistory(source)
  const headings = source.split('\n').filter((line) => /^## (v\d+\.\d+\.\d+ — \d{4}-\d{2}-\d{2}|Before v)/.test(line)).length
  assert.equal(new Set(rows.map((row) => row.version)).size, headings, 'one or more rows per version')
  assert.equal(versionReleases(rows).length, headings, 'one row per release')
  assert.equal(rows[0].version, JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version)
  assert.ok(rows.every((row) => row.title || row.text), 'no empty change')
  assert.ok(rows.every((row) => !/\*\*|\]\(/.test(`${row.title} ${row.text}`)), 'no raw markdown')
})
