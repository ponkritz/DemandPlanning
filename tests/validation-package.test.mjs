import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { withDfmeaCount, withIssueCounts } from '../scripts/release-changes.mjs'
import { idsIn, readKnownIssues, readRequirements, readTestCases } from '../scripts/traceability.mjs'

// The Validation Package documents (DOC-09, DOC-11): each has its required sections, its own IDs are unique, and every
// requirement, test case, mitigation, DFMEA row, finding, risk or issue it cites exists in the document that owns it.
const doc = (file) => readFileSync(new URL(`../docs/${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const rowIds = (text, prefix) => [...text.matchAll(new RegExp(String.raw`^\| (${prefix}-\d+) \|`, 'gm'))].map((m) => m[1])
const unique = (ids, what) => assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], `${what} IDs are unique`)

const sections = {
  'VALIDATION-PACKAGE.md': ['## 1. Documents of the package', '## 2. How the package is kept valid', '## 3. Validation summary for this build', '## 4. Intended use statement', '## 5. Approval'],
  'SECURITY-ASSESSMENT.md': ['## 1. Scope and assets', '## 2. Code analysis and penetration test', '### 2.2 Findings', '### 2.3 Controls confirmed working', '## 3. Product security risk assessment', '## 4. Mitigations and their trace to the requirements', '## 5. Re-assessment'],
  'DFMEA.md': ['## 1. Credentials, connections and access', '## 2. Reading and writing Azure DevOps', '## 3. Capacity and booked hours', '## 4. Storage, sharing and recovery', '## 5. Exports, imports and rendering', '## 6. Update and deployment', '## 7. Releases, Pulse Check and streams', '## 8. Tool Validations', '## 9. PI Review and the PI Review Meeting', '## 10. On-Demand pages, records and own pages', '## 11. Menu, settings, charts and help', '## 12. Summary'],
  'DEVELOPMENT-PROCESS.md': ['## 1. Intended use and classification', '## 2. Roles', '## 3. Life-cycle model', '## 4. Change procedure (one pull request)', '## 5. Verification strategy', '## 6. Computer Software Assurance (FDA CSA) approach', '## 7. Risk management file', '## 8. Configuration management', '## 9. Problem resolution', '## 10. Training and competence', '## 11. Gaps against the standards (as of this revision)'],
  'KNOWN-ISSUES.md': ['## 1. Open', '### 1.1 Known bugs (KB)', '### 1.2 Open issues (OI)', '### 1.3 Accepted residual risks', '### 1.4 Accepted limitations'],
  'FIXED-ISSUES.md': ['## 2. Fixed', '### 2.1 Fixed bugs (KB)', '### 2.2 Closed open issues (OI)', '### 2.3 Closed residual risks', '### 2.4 Closed limitations'],
  'SOFTWARE-COMPONENTS.md': ['## 1. In-house components', '## 2. Third-party components (SOUP)', '## 3. Platforms and services', '## 4. Known vulnerabilities in third-party components'],
  'TECHNICAL-DESIGN.md': ['## 1. Purpose', '## 2. Architecture overview', '## 3. Detail by requirement area'],
  'RETIRED-REQUIREMENTS.md': ['## 4. Detailed requirements', '## 5. Test cases', '## 6. Design', '## 7. Failure modes', '## 8. Security risks and mitigations'],
  'REQUIREMENTS-SPECIFICATION.md': ['## 2. Stakeholders and use cases', '## 3. User requirements', '## 4. System requirements', '## 5. Detailed requirements', '## 6. Non-functional requirements', '## 7. Interface requirements', '## 8. Open issues', '## 9. Traceability'],
}

test('every package document has its required sections', () => {
  for (const [file, headings] of Object.entries(sections)) {
    const text = doc(file)
    for (const heading of headings) assert.ok(text.includes(`\n${heading}\n`), `${file} has "${heading}"`)
  }
})

test('mitigations, DFMEA rows, findings, risks and issues have unique IDs; the counts are current on main (TC-CI-07)', () => {
  // A retired row moves to RETIRED-REQUIREMENTS.md (DOC-34); its ID is never used again.
  const retired = doc('RETIRED-REQUIREMENTS.md')
  const security = doc('SECURITY-ASSESSMENT.md'), dfmea = doc('DFMEA.md'), open = doc('KNOWN-ISSUES.md'), fixed = doc('FIXED-ISSUES.md'), issues = `${open}\n${fixed}`
  unique(rowIds(security, 'PT'), 'finding'); unique([...rowIds(security, 'R'), ...rowIds(retired, 'R')], 'risk'); unique([...rowIds(security, 'SM'), ...rowIds(retired, 'SM')], 'mitigation')
  unique([...rowIds(dfmea, 'DF'), ...rowIds(retired, 'DF')], 'DFMEA')
  for (const [file, text] of [['DFMEA.md', dfmea], ['SECURITY-ASSESSMENT.md', security]]) assert.doesNotMatch(text, /^\| (?:DF|SM|R)-\d+ \| \*\(Retired/m, `${file} holds no retired row`)
  const rows = dfmea.split(/\r?\n/).filter((line) => /^\| DF-\d+ \|/.test(line))
  assert.deepEqual(rows.filter((line) => line.split(/(?<!\\)\|/).length !== 15).map((line) => line.slice(0, 10)), [], 'every DFMEA row has 13 columns')
  unique([...rowIds(issues, 'KB'), ...rowIds(issues, 'OI'), ...rowIds(issues, 'LIM'), ...rowIds(issues, 'R')], 'issue')
  // CI-11: the release commit writes the counts, so a pull request may leave them; the rows must still be countable.
  const counted = [withDfmeaCount(dfmea), withIssueCounts(open, fixed)]
  if (process.env.CHECK_GENERATED === '1') assert.deepEqual(counted.map((text, i) => text === [dfmea, open][i]), [true, true], 'the counts are current: run `node scripts/release-changes.mjs --counts`')
  assert.ok(rowIds(security, 'SM').length >= 20 && rowIds(security, 'R').length >= 15 && rowIds(security, 'PT').length >= 10)
})

test('every ID cited in the package exists where it is defined', () => {
  const { useCases, userReqs, systemReqs, detailed } = readRequirements()
  const security = `${doc('SECURITY-ASSESSMENT.md')}\n${doc('RETIRED-REQUIREMENTS.md')}`, dfmea = `${doc('DFMEA.md')}\n${doc('RETIRED-REQUIREMENTS.md')}`, issues = `${doc('KNOWN-ISSUES.md')}\n${doc('FIXED-ISSUES.md')}`
  const known = new Map([
    ...[...useCases, ...userReqs, ...systemReqs, ...detailed].map((item) => [item.id, 'REQUIREMENTS-SPECIFICATION.md']),
    ...readTestCases().map((tc) => [tc.id, 'TEST-PLAN.md']),
    ...readKnownIssues().map((issue) => [issue.id, 'KNOWN-ISSUES.md']),
    ...[...rowIds(issues, 'LIM'), ...rowIds(issues, 'R')].map((id) => [id, 'KNOWN-ISSUES.md']),
    ...[...rowIds(security, 'PT'), ...rowIds(security, 'R'), ...rowIds(security, 'SM')].map((id) => [id, 'SECURITY-ASSESSMENT.md']),
    ...rowIds(dfmea, 'DF').map((id) => [id, 'DFMEA.md']),
  ])
  // Prefixes that are not cross-references: asset and boundary labels, test data, environments, document IDs.
  const local = /^(A|B|TD|ENV|S|O|D|RPN|DPH|SRS|TP|VP|SA|KI|SC|SDP|DFMEA|CFR|ISO|IEC|GHSA|CVE|SHA|QMS|L|X|Q)$/
  for (const file of ['VALIDATION-PACKAGE.md', 'SECURITY-ASSESSMENT.md', 'DFMEA.md', 'DEVELOPMENT-PROCESS.md', 'KNOWN-ISSUES.md', 'FIXED-ISSUES.md', 'SOFTWARE-COMPONENTS.md', 'TECHNICAL-DESIGN.md']) {
    const text = doc(file).replace(/`[^`]*`/g, '').replace(/\d+ CFR \d+\.\d+\(\w\)/g, '').replace(/ISO \d+(:\d+)?/g, '').replace(/IEC \d+/g, '')
    // Test-case IDs are matched whole first, so that "INS-01" inside "TC-INS-01" is not read as a requirement.
    const cited = [...new Set([...idsIn(text.replace(/\bTC-[A-Z]+-\d+\b/g, '')), ...[...text.matchAll(/\b(TC-[A-Z]+-\d+)\b/g)].map((m) => m[1])])]
    for (const id of cited) {
      const prefix = id.split('-')[0]
      if (local.test(prefix)) continue
      assert.ok(known.has(id), `${file} cites ${id}, which is defined nowhere`)
    }
  }
})

test('the package index lists every document in docs/, and the app bundles them all', () => {
  const index = doc('VALIDATION-PACKAGE.md')
  const bundled = readFileSync(new URL('../src/docs/index.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  for (const file of Object.keys(sections)) {
    if (file !== 'VALIDATION-PACKAGE.md') assert.ok(index.includes(`[${file}](${file})`), `VALIDATION-PACKAGE.md lists ${file}`)
    assert.ok(bundled.includes(`docs/${file}?raw`), `${file} is bundled for the Tool Documentation page`)
  }
})

// DEVELOPMENT-PROCESS.md §12: the detail of each requirement area goes to TECHNICAL-DESIGN.md under the area's prefix, so
// every prefix of the requirement rows has its section there (use cases, user and system requirements excepted).
test('TECHNICAL-DESIGN.md has a section for every requirement area prefix', () => {
  const { detailed } = readRequirements()
  const design = doc('TECHNICAL-DESIGN.md')
  const prefixes = [...new Set(detailed.filter((req) => !req.retired).map((req) => req.id.split('-')[0]))]
  for (const prefix of ['NFR', 'IF']) if (!prefixes.includes(prefix)) prefixes.push(prefix)
  for (const prefix of prefixes) assert.match(design, new RegExp(String.raw`^### .+ \(${prefix}\)`, 'm'), `TECHNICAL-DESIGN.md has a section for ${prefix}`)
})

// DOC-17 (TC-DOC-07): the Tool Documentation page groups the documents by the phases of the V-model map, in its order.
test('DOC-17: every bundled document has a phase, in the order of the V-model map (TC-DOC-07)', () => {
  const bundled = readFileSync(new URL('../src/docs/list.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const phases = JSON.parse(/export const docPhases = (\[[^\]]+\])/.exec(bundled)[1].replaceAll("'", '"'))
  assert.deepEqual(phases, ['Start here', '1 Plan', '2 Design inputs', '3 Risk and security', '4 Design outputs', '5 Verification', '6 Validation', '7 Release and transfer', 'Reference'])
  const entries = [...bundled.matchAll(/\{ file: '([^']+)', label: '[^']+', phase: '([^']+)' \}/g)].map((m) => ({ file: m[1], phase: m[2] }))
  const files = readdirSync(new URL('../docs/', import.meta.url)).filter((file) => file.endsWith('.md'))
  assert.deepEqual(entries.map((e) => e.file).sort(), files.sort(), 'every document in docs/ has one entry with a phase')
  const order = entries.map((e) => phases.indexOf(e.phase))
  assert.ok(order.every((n) => n >= 0), 'every phase is one of the list')
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'the documents are listed in phase order')
  const map = doc('VALIDATION-PACKAGE.md').split('### 1.1 V-model map')[1].split('\n## ')[0]
  for (const { file, phase } of entries) {
    if (phase === 'Start here') continue
    assert.match(map, new RegExp(String.raw`^\| ${phase} \| [^|]*${file.replace(/[.]/g, '\\.')}`, 'm'), `VALIDATION-PACKAGE.md §1.1 puts ${file} under ${phase}`)
  }
})

test('DOC-28: retired requirements and test cases are only in RETIRED-REQUIREMENTS.md (TC-DOC-12)', () => {
  const retired = doc('RETIRED-REQUIREMENTS.md')
  assert.doesNotMatch(doc('REQUIREMENTS-SPECIFICATION.md'), /^\| [A-Z]{2,4}-\d+ \| \*\(Retired/m)
  assert.doesNotMatch(doc('TEST-PLAN.md'), /^\*\*TC-[A-Z]+-\d+ [^*]+\*\* — \*\(Retired/m)
  const rows = retired.split('\n').filter((line) => /^\| [A-Z]{2,4}-\d+ \|/.test(line)), cases = retired.split('\n').filter((line) => line.startsWith('**TC-'))
  assert.ok(rows.length >= 199 && cases.length >= 109, 'nothing retired is lost')
  for (const line of rows) assert.match(line, /^\| [A-Z]{2,4}-\d+ \| \*\(Retired/)
  for (const line of cases) assert.match(line, /^\*\*TC-[A-Z]+-\d+ [^*]+\*\* — \*\(Retired/)
})

test('DOC-30: open issues are in KNOWN-ISSUES.md, fixed and closed ones only in FIXED-ISSUES.md (TC-DOC-15)', () => {
  const open = doc('KNOWN-ISSUES.md'), fixed = doc('FIXED-ISSUES.md')
  const rows = (text) => text.split('\n').filter((line) => /^\| (KB|OI|LIM|R)-\d+ \|/.test(line))
  assert.doesNotMatch(open, /^## 2\. Fixed/m)
  assert.doesNotMatch(fixed, /^## 1\. Open/m)
  assert.ok(rows(fixed).length >= 290, 'no fixed issue is lost')
  // A row that is fixed in part says what is "Still open" and stays.
  for (const line of rows(open).filter((row) => !row.includes('Still open'))) assert.doesNotMatch(line, /\| (Fixed|Closed)\b/, `${line.slice(0, 12)} is fixed or closed: move it to FIXED-ISSUES.md`)
})

test('DOC-31: links between the documents lead to existing files and named test files exist (TC-DOC-16)', () => {
  const root = new URL('../', import.meta.url), missing = []
  const files = ['README.md', ...readdirSync(new URL('docs/', root)).filter((name) => name.endsWith('.md') && name !== 'RELEASE-NOTES.md').map((name) => `docs/${name}`)]
  for (const file of files) {
    readFileSync(new URL(file, root), 'utf8').split(/\r?\n/).forEach((line, index) => {
      // Text in backticks is an example, not a link.
      for (const [, target] of line.replace(/`[^`]*`/g, '').matchAll(/\]\(([^)\s#]+)(?:#[^)\s]*)?\)/g)) {
        if (!/^[a-z]+:/i.test(target) && !existsSync(new URL(target, new URL(file, root)))) missing.push(`${file}:${index + 1} ${target}`)
      }
      if (file === 'docs/TEST-PLAN.md') for (const [, name, kind] of line.matchAll(/`([\w-]+\.(test|e2e)\.mjs)`/g)) {
        if (!existsSync(new URL(`${kind === 'test' ? 'tests' : 'e2e'}/${name}`, root))) missing.push(`${file}:${index + 1} ${name}`)
      }
    })
  }
  assert.deepEqual(missing, [])
})
