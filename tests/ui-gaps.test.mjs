import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pages } from '../src/pages/registry.ts'
import { completedCount, uncounted } from '../src/releaseOverview.ts'

const css = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')
const channel = (value) => { const part = value / 255; return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4 }
const light = (hex) => { const full = hex.length === 4 ? [...hex.slice(1)].map((digit) => digit + digit).join('') : hex.slice(1); return [0.2126, 0.7152, 0.0722].reduce((sum, weight, at) => sum + weight * channel(parseInt(full.slice(at * 2, at * 2 + 2), 16)), 0) }
const contrast = (one, two) => { const [high, low] = [light(one), light(two)].sort((a, b) => b - a); return (high + 0.05) / (low + 0.05) }

test('UI-94: every built-in page in the menu has an icon of its own (TC-UI-78)', () => {
  const seen = new Map()
  for (const page of pages.filter((entry) => !entry.hidden && entry.id !== 'windchill')) {
    assert.ok(!seen.has(page.icon), `${page.label} and ${seen.get(page.icon)} share ${page.icon}`)
    seen.set(page.icon, page.label)
  }
})

test('UI-98: text colours reach 4.5 : 1 on every surface, light and dark (TC-UI-81)', () => {
  const blocks = [...css('index.css').matchAll(/\{[^{}]*--text-3:[^{}]*\}/g)].map((match) => match[0])
  assert.equal(blocks.length, 3, 'the light tokens and the two dark sets')
  for (const block of blocks) {
    const token = (name) => new RegExp(`${name}:\\s*(#[0-9a-fA-F]{3,6})\\b`).exec(block)[1]
    for (const color of ['--text', '--text-2', '--text-3']) for (const surface of ['--bg', '--surface', '--surface-2', '--row-stripe']) {
      const ratio = contrast(token(color), token(surface))
      assert.ok(ratio >= 4.5, `${color} on ${surface}: ${ratio.toFixed(2)}`)
    }
  }
  assert.ok(!/\.backlog-table-scroll\{[^}]*background:(white|#fff)/.test(css('App.css')), 'the backlog table follows the theme')
})

test('NAV-58: white text on the record buttons reaches 4.5 : 1 (TC-UI-81)', () => {
  const colors = [...css('fresh.css').matchAll(/\.home-record-(?:risk|improvement|initiative)(?::hover)?\{background:(#[0-9a-f]{6})!important\}/g)].map((match) => match[1])
  assert.equal(colors.length, 6, 'one solid colour and its hover for each button')
  for (const color of colors) assert.ok(contrast('#ffffff', color) >= 4.5, `${color}: ${contrast('#ffffff', color).toFixed(2)}`)
})

test('QV-133: a stream not set up or not fetched has no count; a real 0 stays (TC-QV-119)', () => {
  assert.equal(uncounted({ notSetUp: true }), 'not set up')
  assert.equal(uncounted({ noData: 'not fetched yet' }), 'not fetched yet')
  assert.equal(uncounted({}), '', 'data without a release is a real 0')
})
