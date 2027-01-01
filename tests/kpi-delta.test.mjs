// UI-82 (TC-UI-66): one KPI tile with a change (delta) built in — Metric's delta prop draws the sign, the colour by good
// or bad and "against <what it is compared with>"; no tile builds its own delta. Synthetic values only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

// Line ends as in the repository: a Windows checkout (core.autocrlf) has CRLF.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const ui = read('src/components/ui.tsx')

test('UI-82: the shared delta format — sign, difference with its unit, percentage, colour by good or bad (TC-UI-66)', async () => {
  const { deltaText, deltaTone } = await import('../src/metricDelta.ts')
  assert.match(read('src/metricDelta.ts'), /export interface MetricDelta \{ value: number \| null \| undefined; against: string; good\?: 'up' \| 'down'; unit\?: string; format\?: \(value: number\) => string; percent\?: number \| null \}/)
  assert.match(ui, /export \{ deltaText, deltaTone, type MetricDelta \}/, 'Metric\'s module offers the format')
  assert.equal(deltaText({ value: 3, against: 'Q3 2026' }), '+3')
  assert.equal(deltaText({ value: -3, against: 'Q3 2026' }), '−3', 'a real minus sign')
  assert.equal(deltaText({ value: 0, against: 'Q3 2026' }), '±0')
  assert.equal(deltaText({ value: null, against: 'Q3 2026' }), '—')
  assert.equal(deltaText({ value: -12.5, unit: 'h', format: (value) => value.toFixed(1), against: 'plan' }), '−12.5h')
  assert.equal(deltaText({ value: 40, unit: 'h', against: 'Nov 26', percent: 12.5 }), '+40h (+12.5%)')
  assert.equal(deltaText({ value: -40, unit: 'h', against: 'Nov 26', percent: -10 }), '−40h (−10%)')
  assert.equal(deltaTone({ value: 3, good: 'up' }), 'positive', 'more is better and more: green')
  assert.equal(deltaTone({ value: -3, good: 'up' }), 'negative', 'more is better and less: red')
  assert.equal(deltaTone({ value: 3, good: 'down' }), 'negative', 'less is better and more: red')
  assert.equal(deltaTone({ value: -3, good: 'down' }), 'positive')
  assert.equal(deltaTone({ value: 0, good: 'up' }), 'muted', 'no change: muted')
  assert.equal(deltaTone({ value: 3 }), 'delta', 'neither good nor bad: the plain bold text colour')
  assert.equal(deltaTone({ value: null, good: 'up' }), 'muted')
  // Metric: the delta under the value, or as the number of a Change tile with "against …" under it.
  assert.match(ui, /export const DeltaLine = \(\{ delta \}: \{ delta: MetricDelta \}\) => <small className="metric-delta-line"><DeltaValue delta=\{delta\} \/> against \{delta\.against\}<\/small>/)
  assert.match(ui, /<strong className=\{tone \?\? ''\}>\{own \? value : <DeltaValue delta=\{delta\} \/>\}<\/strong>\{delta && \(own \? <DeltaLine delta=\{delta\} \/> : <small className="metric-delta-line">against \{delta\.against\}<\/small>\)\}/)
})

test('UI-82: the tiles that compare use the delta prop — Pulse Check\'s Change, Team Capacity\'s tiles and cards (TC-UI-66)', () => {
  const pulse = read('src/pages/PulseCheckPage.tsx'), dashboard = read('src/pages/DashboardPage.tsx')
  assert.match(pulse, /<Metric label="Change" value=\{previousWhy \? <span className="muted">—<\/span> : undefined\} delta=\{previousWhy \? undefined : \{ value: total - totalBefore, against: previous, good: 'up' \}\} hint=\{previousWhy\} \/>/, 'Pulse Check: the same difference, more releases good')
  assert.match(dashboard, /<Metric label="Elapsed months: recorded vs planned" [^\n]*delta=\{elapsed\.plan \? hoursDelta\(Math\.round\(\(elapsed\.actual - elapsed\.plan\) \* 100\) \/ 100, 'planned'\) : undefined\}/)
  assert.match(dashboard, /delta=\{forecast && forecast\.people\.length && forecast\.share > 0 \? hoursDelta\(forecast\.vsPlan, 'plan'\) : undefined\}/)
  assert.match(dashboard, /<Metric label="Unplanned capacity" setting=\{gear\('unplannedCapacity'\)\} delta=\{hoursDelta\(all\.gap, 'plan'\)\}/)
  assert.match(dashboard, /<Card label="Change" delta=\{\{ \.\.\.hoursDelta\(Math\.round\(\(now\.actual - before\.actual\) \* 100\) \/ 100, short\(previous\)\), percent: /)
  assert.match(dashboard, /<Card label="Projected hours" value=\{`\$\{formatHours\(forecast\.projected\)\}h`\} delta=\{forecast\.share > 0 \? hoursDelta\(forecast\.vsPlan, `\$\{formatHours\(forecast\.plan\)\}h planned`\) : undefined\}/)
})

// A tile is a Metric, a Team Capacity Card or headline tile. On its line no hand-built delta: no ▲ / ▼, no signed(…),
// change(…) or compare(…) helper, no "+" by hand for a positive number, no "against" written in the tile.
const tileStart = /<Metric\b|<Card\b|\btile\('/g
const handBuilt = [[/[▲▼]/, '▲ / ▼'], [/\bsigned\(/, 'signed(…)'], [/\b(change|compare)\(/, 'change(…) or compare(…)'], [/> 0 \? '\+'/, "'+' by hand"], [/[`'">}]\s*against\b/, '"against" by hand']]
const sources = (dir) => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? sources(path) : /\.tsx$/.test(name) ? [path] : [] })

test('UI-82: no hand-built delta or comparison line next to Metric — every tile uses the delta prop (TC-UI-66)', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const found = []
  for (const path of sources(join(root, 'src'))) {
    const file = relative(root, path).replaceAll('\\', '/')
    readFileSync(path, 'utf8').replace(/\r\n/g, '\n').split('\n').forEach((line, index) => {
      for (const match of line.matchAll(tileStart)) {
        const tile = line.slice(match.index, (line.indexOf(' />', match.index) + 1 || line.length + 1) - 1) // to the tile's own end (not a fragment's </>)
        for (const [pattern, what] of handBuilt) if (pattern.test(tile)) found.push(`${file}:${index + 1} ${what}`)
      }
    })
  }
  assert.deepEqual(found, [], 'give the tile delta={{ value, against, good }} (Metric, components/ui.tsx; UI-STANDARDS §9) instead of drawing the change by hand')
})
