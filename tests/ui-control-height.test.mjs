// UI-43 (TC-UI-39): one control height for every filter bar, controls row and toolbar — the token --control-height (36 px) is
// defined once, the shared rule in src/fresh.css sets it (and no other height) on the controls of the rows it lists, the
// PI Review rows keep no height of their own, and the list of rows is the one the E2E sweep (e2e/ui-filter-rows.e2e.mjs) measures.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
const index = read('src/index.css'), fresh = read('src/fresh.css'), sweep = read('e2e/ui-filter-rows.e2e.mjs')
const whole = fresh.slice(fresh.indexOf('/* UI-43')), block = whole.slice(0, whole.indexOf('/* UI-43: a table'))

test('UI-43: --control-height is 36 px and defined once, in :root (TC-UI-39)', () => {
  assert.equal([...index.matchAll(/--control-height:\s*36px/g)].length, 1)
  assert.equal([...(index + read('src/App.css') + fresh).matchAll(/--control-height:/g)].length, 1, 'no second definition anywhere')
  assert.ok(index.indexOf('--control-height:36px') < index.indexOf('}'), 'in the first (:root) block')
})

test('UI-43: the shared rule gives the controls of the filter rows --control-height and no other height (TC-UI-39)', () => {
  assert.ok(block.length > 200, 'the UI-43 rule is at the end of fresh.css')
  const heights = [...block.matchAll(/(?:^|[;{])(min-)?height:([^;}]+)/g)].map((match) => match[2].trim())
  assert.ok(heights.length >= 2)
  assert.deepEqual([...new Set(heights)], ['var(--control-height)'], 'every height of the rule is the token')
  assert.match(block, /box-sizing:border-box/)
  assert.match(block, /white-space:nowrap/)
  assert.doesNotMatch(block, /[^-]height:\s*\d+px/, 'no literal height')
})

test('UI-43: the buttons of a table row’s Actions column share --row-action-height, defined once (TC-UI-39)', () => {
  assert.equal([...index.matchAll(/--row-action-height:\s*28px/g)].length, 1)
  const rows = whole.slice(whole.indexOf('/* UI-43: a table'))
  assert.match(rows, /\.data-table td \.button-row>button[^{]*\{[^}]*height:var\(--row-action-height\)/)
  assert.match(rows, /\.data-table td\{vertical-align:middle\}\.data-table th\{vertical-align:bottom\}/)
  assert.match(rows, /\.data-table-head\{display:inline-flex/)
})

test('UI-43: the PI Review filter rows have no height of their own and keep their labels above (TC-UI-39)', () => {
  const pir = fresh.split('\n').filter((line) => /\.pir-filters/.test(line) && !line.includes('UI-43')).join('\n')
  assert.doesNotMatch(pir, /(^|[^-])height:\s*36px/)
  assert.match(fresh, /\.pir-filters,\.button-row\.pir-filters\{align-items:flex-end\}/)
})

test('UI-43: the rows the E2E sweep measures are the rows the shared rule lists (TC-UI-39)', () => {
  const css = block.match(/:where\((\.filter-bar,\.pir-filters,[^)]*)\) :is\(select/)?.[1].split(','), measured = sweep.match(/rowSelector = '(\.filter-bar,\.pir-filters,[^']*)'/)?.[1].split(',')
  assert.ok(css && css.length >= 15, 'the rule lists the rows')
  assert.deepEqual(measured, css)
})

test('UI-88: a field in a row of controls has no padding above or below its text; a long choice ends with … (TC-UI-73)', () => {
  const lines = read('src/fresh.css').split('\n')
  const rowsOf = (line) => line.slice(0, line.indexOf(') '))
  const height = lines.find((line) => line.startsWith(':where(.filter-bar') && line.endsWith('min-height:var(--control-height)}') && line.includes('.segmented,button'))
  const padding = lines.find((line) => line.startsWith(':where(.filter-bar') && line.includes(':is(select,input') && line.endsWith('{padding-block:0}'))
  assert.ok(height && padding, 'both shared rules are there')
  assert.equal(rowsOf(padding), rowsOf(height), 'the same rows')
  assert.match(read('src/index.css'), /^select \{ text-overflow:ellipsis; \}$/m)
})
