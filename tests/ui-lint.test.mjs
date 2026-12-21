// CI-16: the UI lint holds every change — whoever writes it — to the checklist of the UI design skills. A file may not
// have more hits of a rule than tests/fixtures/ui-lint-baseline.json allows; a new file starts at zero; and the
// baseline comes down when hits are removed, so the old exceptions can only shrink.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { baselineFile, overBaseline, rules, scan, staleBaseline } from '../scripts/ui-lint.mjs'

const baseline = JSON.parse(readFileSync(baselineFile, 'utf8'))
const fix = 'Remove the hit, or (for computed geometry only) raise the baseline in the same pull request and name it there.'

test('CI-16: no source file has more UI lint hits than its baseline, and a new file has none (TC-CI-13)', () => {
  const over = overBaseline(scan(), baseline)
  assert.deepEqual(over, [], `UI lint:\n${over.join('\n')}\n${fix}`)
})

test('CI-16: the baseline is lowered when hits are removed, so it can only shrink (TC-CI-13)', () => {
  const stale = staleBaseline(scan(), baseline)
  assert.deepEqual(stale, [], `Lower the UI lint baseline: node scripts/ui-lint.mjs --baseline\n${stale.join('\n')}`)
  assert.deepEqual(Object.keys(baseline).sort(), Object.keys(rules).sort(), 'the baseline has one entry per rule')
})

test('CI-16: the checker finds each kind of hit and leaves the allowed forms alone (TC-CI-13)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ui-lint-'))
  try {
    const bad = join(dir, 'Bad.tsx'), good = join(dir, 'Good.tsx'), css = join(dir, 'x.css')
    writeFileSync(bad, "if (window.confirm('Remove?')) remove()\r\n<h4>Sub</h4>\r\n<p style={{ marginTop: 12 }} />\r\nconst c = '#773b93'\r\n")
    writeFileSync(good, "<h3>Sub</h3>\n<p className=\"gap\" />\nconst c = 'var(--feature)'\nconst id = `#${item.id}`\nconst label = '#123 Title'\n")
    writeFileSync(css, '.a{font-size:13px}.b{font-size:15px}.c{font-size:1.2em}\n')
    const hits = scan([bad, good, css])
    const of = (rule) => Object.values(hits[rule]).reduce((sum, n) => sum + n, 0)
    assert.equal(of('window-confirm'), 1)
    assert.equal(of('h4'), 1)
    assert.equal(of('inline-style'), 1)
    assert.equal(of('hex-colour'), 1)
    assert.equal(of('font-size'), 1, 'only 15px is off the type scale')
    assert.equal(Object.keys(hits.h4).some((file) => file.endsWith('Good.tsx')), false)
    const none = Object.fromEntries(Object.keys(rules).map((rule) => [rule, {}]))
    assert.equal(overBaseline(hits, none).length, 5, 'with an empty baseline every hit is reported')
    assert.deepEqual(overBaseline(hits, hits), [])
    assert.equal(staleBaseline(none, hits).length, 5, 'a baseline above the code is reported')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
