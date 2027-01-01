import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { nextVersion, parseChange, prOf, setVersion, versionToKeep, withDfmeaCount, withEntry, withIssueCounts } from '../scripts/release-changes.mjs'
import { releaseEntry } from '../scripts/release-entry.mjs'

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

test('CI-09: every waiting change note is valid — a bump type and at least one change (TC-CI-05)', () => {
  const files = readdirSync(new URL('../docs/changes/', import.meta.url)).filter((name) => name.endsWith('.md') && name !== 'README.md')
  for (const name of files) assert.doesNotThrow(() => parseChange(read(`docs/changes/${name}`), name), name)
  assert.ok(read('docs/changes/README.md').includes('bump: minor'), 'the folder explains the format')
})

test('CI-09: a change note is read exactly; malformed ones are refused (TC-CI-05)', () => {
  assert.deepEqual(parseChange('---\nbump: patch\n---\n**Fixed**\n- A fix (X-01).\n', 'a-fix.md'), { file: 'a-fix.md', bump: 'patch', body: '**Fixed**\n- A fix (X-01).' })
  assert.equal(parseChange('---\r\nbump: major\r\n---\r\n- Breaks it.\r\n', 'b.md').bump, 'major', 'Windows line ends')
  assert.throws(() => parseChange('- no front matter', 'c.md'), /front matter/)
  assert.throws(() => parseChange('---\nbump: huge\n---\n- x', 'c.md'), /major, minor or patch/)
  assert.throws(() => parseChange('---\nbump: minor\n---\nNo list.', 'c.md'), /"- " line/)
  assert.throws(() => parseChange('---\nbump: minor\n---\n## v9.9.9 — 2026-01-01\n- x', 'c.md'), /headings/, 'a heading would cut the release entry')
  assert.throws(() => parseChange('---\nbump: minor\n---\n- x', 'Bad Name.md'), /lower-case/)
})

test('CI-11: the highest bump of the waiting notes gives the next version (TC-CI-07)', () => {
  assert.equal(nextVersion('7.42.4', ['patch']), '7.42.5')
  assert.equal(nextVersion('7.42.4', ['patch', 'minor', 'patch']), '7.43.0')
  assert.equal(nextVersion('7.42.4', ['minor', 'major']), '8.0.0')
  assert.equal(nextVersion('7.9.9', ['minor']), '7.10.0', 'numbers, not text')
  assert.equal(setVersion('{\n  "name": "x",\n  "version": "7.42.4",\n  "a": 1\n}\n', '7.43.0'), '{\n  "name": "x",\n  "version": "7.43.0",\n  "a": 1\n}\n', 'only the version changes')
})

test('CI-11: the notes become the new version’s entry at the top, each with its pull request (TC-CI-07)', () => {
  assert.equal(prOf('Story templates (v7.40.0) (#316)'), '316')
  assert.equal(prOf('Release v7.43.0 [skip ci]'), undefined)
  const notes = '# Release notes\n\nIntro.\n\n## v7.42.4 — 2026-11-21\n\n- Old.\n'
  const out = withEntry(notes, '7.43.0', '2026-11-22', [{ body: '**Added**\n- A (X-01).', pr: '325' }, { body: '- B, PR #326.', pr: '326' }, { body: '- C.' }])
  assert.equal(out, '# Release notes\n\nIntro.\n\n## v7.43.0 — 2026-11-22\n\n**Added**\n- A (X-01).\n\nPR #325.\n\n- B, PR #326.\n\n- C.\n\n## v7.42.4 — 2026-11-21\n\n- Old.\n')
  assert.equal(releaseEntry(out, '7.43.0'), '**Added**\n- A (X-01).\n\nPR #325.\n\n- B, PR #326.\n\n- C.', 'the tagged release takes exactly this entry')
})

test('CI-11: the release commit is written after every merge by a job that installs nothing; builds use that commit (TC-CI-07)', () => {
  const workflow = read('.github/workflows/build-and-deploy.yml')
  const job = workflow.slice(workflow.indexOf('  release-commit:'), workflow.indexOf('\n  validate-and-package:'))
  assert.match(job, /if: github\.event_name != 'pull_request' && github\.ref == 'refs\/heads\/main'/, 'only on main')
  assert.match(job, /contents: write/)
  assert.match(job, /group: release-commit\n\s+cancel-in-progress: false/, 'one release commit at a time')
  assert.doesNotMatch(job, /pnpm|npm (ci|install)|npx/, 'no dependency is installed or run where the token can push (CI-07)')
  assert.match(job, /persist-credentials: false/)
  assert.match(job, /node scripts\/release-changes\.mjs --apply/)
  assert.match(job, /node scripts\/release-changes\.mjs --counts/)
  assert.match(job, /node scripts\/swbom\.mjs/); assert.match(job, /node scripts\/traceability\.mjs/)
  assert.doesNotMatch(job.split('run: |')[1] ?? '', /\$\{\{/, 'the script reads environment variables, not expressions (CI-07)')
  assert.match(workflow, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/, 'a run on main is not cancelled by the next merge')
  const jobs = workflow.split(/\n(?=  [a-z-]+:\n)/)
  for (const name of ['validate-and-package', 'end-to-end', 'package-macos', 'publish-tagged-release', 'build-web-site']) {
    const block = jobs.find((part) => part.startsWith(`  ${name}:\n`)) ?? ''
    assert.match(block, /needs\.release-commit\.outputs\.sha \|\| github\.sha/, `${name} builds the release commit`)
  }
  assert.match(workflow, /node scripts\/release-changes\.mjs --pr-check "\$BASE_SHA"/, 'a pull request must add a note and leave the version alone')
})

test('CI-09: a pull request keeps the version of the newest release commit it took in from main, even when the event base is older (TC-CI-05, KB-209)', () => {
  assert.equal(versionToKeep('14.28.0', []), '14.28.0', 'no release since the base: the base version')
  assert.equal(versionToKeep('14.28.0', ['Merge remote-tracking branch', 'Release v14.29.0 [skip ci]', 'PI Review Meeting: …', 'Release v14.28.5 [skip ci]']), '14.29.0', 'the newest release commit in the branch wins')
  assert.equal(versionToKeep('14.28.0', ['Bump the version to Release v99.0.0']), '14.28.0', 'only a subject that starts with "Release v" counts')
  assert.equal(versionToKeep(undefined, []), undefined, 'first import: no version to keep')
})

test('CI-11: the counts of the DFMEA and Known issues rows are written by the release commit (TC-CI-07)', () => {
  assert.equal(withDfmeaCount('| DF-01 | a |\n| DF-1601 | b |\n\n| Failure modes analysed | 9 |\n'), '| DF-01 | a |\n| DF-1601 | b |\n\n| Failure modes analysed | 2 |\n')
  assert.throws(() => withDfmeaCount('| DF-01 | a |\n'), /expected one count line, found 0/)
  const register = (counts) => `**Open: ${counts} — by CI.\n\n### 1.1 Known bugs (KB)\n| KB-01 | a |\n### 1.4 Accepted limitations\n| LIM-01 | a |\n| LIM-02 | a |\n#### Scope notes\n| LIM-03 | a |\n`
  const fixed = '## 2. Fixed\n### 2.1 Fixed bugs (KB)\n| KB-02 | a |\n| KB-03 | a |\n'
  const current = register('1 known bug, 0 open issues, 0 accepted residual risks, 2 accepted limitations (and 1 scope note) · Fixed: 2** (2 bugs, 0 open issues, 0 residual risks, 0 limitations)')
  assert.equal(withIssueCounts(register('9 known bugs (and 9 scope notes) · Fixed: 9** (9 bugs)'), fixed), current)
  assert.equal(withIssueCounts(current, fixed), current, 'written twice, the same')
  assert.throws(() => withIssueCounts(current, fixed.replace('| KB-02 |', '| OI-02 |')), /another kind.*2\.1 OI/, 'a row in the wrong table is named')
})
