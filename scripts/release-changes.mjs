#!/usr/bin/env node
// CI-09 / CI-11: change notes → version and release notes. Every pull request adds its own `docs/changes/<name>.md`
// (front matter `bump: major | minor | patch`, then its release-notes text) instead of editing the version in
// package.json and the top of docs/RELEASE-NOTES.md, so two open pull requests never conflict on them. After a merge to
// main the job "Write release commit" runs `--apply`: the highest bump of the notes waiting gives the next version, their
// texts (each with "PR #N by <author>." taken from the squash commit that added it) become that version's entry at the top of
// RELEASE-NOTES.md, package.json takes the version and the notes are removed; the job then regenerates the SWBOM and the
// traceability matrix and pushes one release commit. It runs only this repository's scripts with Node.js; nothing is
// installed (CI-07).
// CI-11 (KB-391): the same job runs `--counts`, which writes the counts of the DFMEA and Known issues rows, so no pull
// request edits those shared lines.
// Usage: node scripts/release-changes.mjs --check            validate the waiting notes
//        node scripts/release-changes.mjs --apply [date]     write the release; prints the new version, or nothing
//        node scripts/release-changes.mjs --counts           write the counts of the DFMEA.md summary and KNOWN-ISSUES.md
//        node scripts/release-changes.mjs --pr-check <base>  a pull request adds a note and leaves the version alone
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const bumps = ['patch', 'minor', 'major']
const root = new URL('../', import.meta.url)
const path = (file) => fileURLToPath(new URL(file, root))
export const changesDir = 'docs/changes'

// A note: "---\nbump: minor\n---\n" then the text (at least one "- " line). The name: lower-case letters, digits, hyphens.
export function parseChange(text, file = 'note') {
  if (!/^[a-z0-9][a-z0-9-]{0,79}\.md$/.test(file.split('/').pop())) throw new Error(`${file}: name it with lower-case letters, digits and hyphens, ending .md`)
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text)
  if (!match) throw new Error(`${file}: start with front matter "---\\nbump: minor\\n---"`)
  const lines = match[1].split(/\r?\n/).filter((line) => line.trim()).map((line) => { const at = line.indexOf(':'); return [line.slice(0, at).trim(), line.slice(at + 1).trim()] })
  const fields = Object.fromEntries(lines)
  if (lines.length !== Object.keys(fields).length) throw new Error(`${file}: write bump once`)
  if (!bumps.includes(fields.bump)) throw new Error(`${file}: bump must be major, minor or patch`)
  const body = match[2].replace(/\r\n/g, '\n').trim()
  if (!/^- \S/m.test(body)) throw new Error(`${file}: list at least one change as a "- " line`)
  if (/^#{1,2} /m.test(body)) throw new Error(`${file}: use **bold** labels, not "#" or "##" headings (they would end the release entry)`)
  return { file, bump: fields.bump, body }
}

export function nextVersion(version, kinds) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`package.json: the version ${version} is not x.y.z`)
  const [major, minor, patch] = version.split('.').map(Number)
  const top = Math.max(...kinds.map((kind) => bumps.indexOf(kind)))
  if (top === 2) return `${major + 1}.0.0`
  if (top === 1) return `${major}.${minor + 1}.0`
  if (top === 0) return `${major}.${minor}.${patch + 1}`
  return version
}

export const prOf = (subject) => /\(#(\d+)\)\s*$/.exec(subject ?? '')?.[1]

// DOC-15: the author's name of that commit (never an email); without markdown signs, so the entry stays one line of text.
// The app's author merges with these GitHub accounts: the documents name the person, not the account.
const authorOf = { ponkritz: 'Krithikha', 'neurolooom-eng': 'Krithikha' }
export const byAuthor = (account) => { const name = Object.hasOwn(authorOf, account ?? '') ? authorOf[account] : account; const clean = (name ?? '').replace(/[^\p{L}\p{N} .'’-]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 80); return clean ? ` by ${clean}` : '' }

// The new entry goes above the newest "## vX.Y.Z — date" heading; each note ends with its PR unless it names it.
export function withEntry(notes, version, date, changes) {
  // A change pushed without a pull request still names its author.
  const signed = (change) => byAuthor(change.author) ? `${change.body}\n\nAuthor: ${byAuthor(change.author).slice(4)}.` : change.body
  const body = changes.map((change) => change.pr && !new RegExp(`#${change.pr}\\b`).test(change.body) ? `${change.body}\n\nPR #${change.pr}${byAuthor(change.author)}.` : change.pr ? change.body : signed(change)).join('\n\n')
  const at = notes.search(/^## v\d+\.\d+\.\d+ — /m)
  const entry = `## v${version} — ${date}\n\n${body}\n\n`
  return at < 0 ? `${notes.trimEnd()}\n\n${entry}` : `${notes.slice(0, at)}${entry}${notes.slice(at)}`
}

// --pr-check: the version a pull request must leave in package.json — the base's, or the newest release commit
// ("Release vX.Y.Z", written by CI on main) that the branch has taken in since the base (subjects newest first).
export const versionToKeep = (baseVersion, subjects) => {
  for (const subject of subjects) { const release = /^Release v(\d+\.\d+\.\d+)\b/.exec(subject.trim()); if (release) return release[1] }
  return baseVersion
}

export const setVersion = (packageText, version) => packageText.replace(/("version":\s*")\d+\.\d+\.\d+(")/, `$1${version}$2`)

// The counts kept in the documents, worked out from their rows. Throws when the line to write is not there exactly once.
function replaceLine(text, pattern, line, what) {
  const found = text.match(new RegExp(pattern.source, 'gm')) ?? []
  if (found.length !== 1) throw new Error(`${what}: expected one count line, found ${found.length}`)
  return text.replace(new RegExp(pattern.source, 'm'), () => line)
}
export function withDfmeaCount(text) {
  const rows = [...text.matchAll(/^\| DF-\d+ \|.*$/gm)].map((match) => match[0].split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim()))
  const residual = (row) => Number(/(\d+)\D*$/.exec(row[10] ?? '')?.[1] ?? 0)
  const counts = [['With S = 5', (row) => row[5] === '5'], ['Initial RPN ≥ 40', (row) => Number(row[8]) >= 40], ['Residual RPN ≥ 15', (row) => residual(row) >= 15]]
  let out = replaceLine(text, /^\| Failure modes analysed \| \d+ \|/, `| Failure modes analysed | ${rows.length} |`, 'DFMEA.md')
  for (const [name, test] of counts) if (out.includes(`\n| ${name} |`)) out = replaceLine(out, new RegExp(`^\\| ${name} \\| \\d+ \\|`), `| ${name} | ${rows.filter(test).length} |`, `DFMEA.md, ${name}`)
  return out
}
// KNOWN-ISSUES.md holds the count line and the open rows, FIXED-ISSUES.md the fixed ones (DOC-30).
export function withIssueCounts(text, fixedText) {
  const counts = {}
  let section = ''
  for (const line of `${text}\n${fixedText}`.split(/\r?\n/)) {
    if (/^#{2,4} /.test(line)) section = /^#### Scope/.test(line) ? 'scope' : /^### (\d\.\d)/.exec(line)?.[1] ?? ''
    const id = /^\| (KB|OI|R|LIM)-\d+ \|/.exec(line)
    if (id) counts[`${section} ${id[1]}`] = (counts[`${section} ${id[1]}`] ?? 0) + 1
  }
  const known = ['1.1 KB', '1.2 OI', '1.3 R', '1.4 LIM', 'scope LIM', '2.1 KB', '2.2 OI', '2.3 R', '2.4 LIM']
  const stray = Object.keys(counts).filter((key) => !known.includes(key))
  if (stray.length) throw new Error(`KNOWN-ISSUES.md / FIXED-ISSUES.md: rows in a table of another kind (section and kind: ${stray.join(', ')})`)
  const [kb, oi, risks, limits, scope, fixedKb, fixedOi, fixedRisks, fixedLimits] = known.map((key) => counts[key] ?? 0)
  const some = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
  return replaceLine(text, /^\*\*Open: .*? · Fixed: \d+\*\* \([^)]*\)/, `**Open: ${some(kb, 'known bug')}, ${some(oi, 'open issue')}, ${some(risks, 'accepted residual risk')}, ${some(limits, 'accepted limitation')} (and ${some(scope, 'scope note')}) · Fixed: ${fixedKb + fixedOi + fixedRisks + fixedLimits}** (${some(fixedKb, 'bug')}, ${some(fixedOi, 'open issue')}, ${some(fixedRisks, 'residual risk')}, ${some(fixedLimits, 'limitation')})`, 'KNOWN-ISSUES.md')
}

const noteFiles = () => existsSync(path(changesDir)) ? readdirSync(path(changesDir)).filter((name) => name.endsWith('.md') && name !== 'README.md').sort() : []
const readNotes = () => noteFiles().map((name) => parseChange(readFileSync(path(`${changesDir}/${name}`), 'utf8'), `${changesDir}/${name}`))
const git = (...args) => execFileSync('git', args, { cwd: path('.'), encoding: 'utf8' }).trim()

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mode = process.argv[2]
  try {
    if (mode === '--check') {
      const notes = readNotes()
      console.log(`Change notes: ${notes.length} waiting${notes.length ? ` (${notes.map((note) => `${note.file.split('/').pop()}: ${note.bump}`).join(', ')})` : ''}.`)
    } else if (mode === '--apply') {
      const date = process.argv[3] ?? new Date().toISOString().slice(0, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('date must be YYYY-MM-DD')
      const notes = readNotes()
      if (!notes.length) process.exit(0)
      // The pull request of a note: the squash commit "Title (#N)" that added it.
      const changes = notes.map((note) => { const [author = '', subject = ''] = git('log', '--diff-filter=A', '-1', '--format=%an%x09%s', '--', note.file).split('\t'); return { ...note, pr: prOf(subject), author } })
      const pkgText = readFileSync(path('package.json'), 'utf8')
      const version = nextVersion(JSON.parse(pkgText).version, changes.map((change) => change.bump))
      writeFileSync(path('package.json'), setVersion(pkgText, version))
      writeFileSync(path('docs/RELEASE-NOTES.md'), withEntry(readFileSync(path('docs/RELEASE-NOTES.md'), 'utf8'), version, date, changes))
      for (const note of notes) rmSync(path(note.file))
      console.log(version)
    } else if (mode === '--counts') {
      for (const [file, write] of [['docs/DFMEA.md', withDfmeaCount], ['docs/KNOWN-ISSUES.md', (text) => withIssueCounts(text, readFileSync(path('docs/FIXED-ISSUES.md'), 'utf8'))]]) writeFileSync(path(file), write(readFileSync(path(file), 'utf8')))
    } else if (mode === '--pr-check') {
      const base = process.argv[3] ?? ''
      if (!/^[0-9a-f]{40}$/.test(base)) throw new Error('give the base commit (40 hex characters)')
      const added = git('diff', '--name-only', '--diff-filter=A', `${base}...HEAD`, '--', changesDir).split('\n').filter((file) => file.endsWith('.md') && !file.endsWith('/README.md'))
      const deep = added.filter((file) => file.slice(changesDir.length + 1).includes('/'))
      // A base without package.json is the first import of the app into a repository: no version to keep.
      const baseFiles = git('ls-tree', '--name-only', base).split('\n')
      const baseVersion = baseFiles.includes('package.json') ? JSON.parse(git('show', `${base}:package.json`)).version : undefined
      // The base of the event can be older than main: a release commit made right after the base was recorded and
      // merged into the branch since carries the version the branch must keep (KB-209).
      const before = versionToKeep(baseVersion, git('log', '--format=%s', `${base}..HEAD`).split('\n'))
      const now = JSON.parse(readFileSync(path('package.json'), 'utf8')).version
      const problems = []
      if (deep.length) problems.push(`Move ${deep.join(', ')} to ${changesDir}/: a note in a folder below it is not released.`)
      if (!added.length) problems.push(`Add a change note ${changesDir}/<name>.md (see ${changesDir}/README.md).`)
      if (before !== undefined && before !== now) problems.push(`Leave the version in package.json at ${before}: CI sets it from the change notes after the merge.`)
      readNotes()
      if (problems.length) throw new Error(problems.join('\n'))
      console.log(`Change note${added.length === 1 ? '' : 's'}: ${added.join(', ')}.`)
    } else {
      throw new Error('Usage: release-changes.mjs --check | --apply [YYYY-MM-DD] | --counts | --pr-check <base sha>')
    }
  } catch (failure) {
    console.error(failure instanceof Error ? failure.message : String(failure))
    process.exit(1)
  }
}
