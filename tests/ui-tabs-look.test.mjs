// UI-44 (TC-UI-40): the tab rows (SectionTabs, ResultTabs and every other .overview-tabs row) look like tabs — a rule under
// the row, boxed tabs, a tinted inactive tab, a chosen tab with an accent bar and open towards the content, a hover tint and a
// focus ring — drawn with tokens only, with the text and border contrasts kept in the light and both dark themes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
const css = read('src/index.css'), fresh = read('src/fresh.css')
const start = fresh.indexOf('/* UI-44'), block = fresh.slice(start, fresh.indexOf('\n.overview-tabs .backlog-tab-active', start) + 400).split('\n').slice(0, 12).join('\n')
const luminance = (hex) => { const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(1 + at, 3 + at), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05) }
const tokenIn = (text, name) => { const hex = new RegExp(`--${name}:\\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b`).exec(text)?.[1]; return hex && `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}` }

test('UI-44: the tab rows are drawn with tokens only and have the rule, the boxed tab, the chosen tab, hover and focus (TC-UI-40)', () => {
  assert.ok(start > 0, 'the UI-44 block is in fresh.css')
  const rules = block.split('\n').filter((line) => line.startsWith('.overview-tabs')).join('\n')
  assert.doesNotMatch(rules, /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/, 'no colour of its own, tokens only')
  assert.match(rules, /\.overview-tabs\{[^}]*border-bottom:1px solid var\(--field-border\)/, 'a visible rule under the row')
  assert.match(rules, /\.overview-tabs \.backlog-tab\{[^}]*border:1px solid[^}]*border-radius:8px 8px 0 0[^}]*background:var\(--surface-2\)/, 'a boxed, tinted tab')
  assert.match(rules, /\.backlog-tab:hover\{[^}]*background:var\(--accent-soft\)/, 'hover')
  assert.match(rules, /\.backlog-tab:focus-visible\{outline:2px solid var\(--accent\)/, 'focus')
  assert.match(rules, /\.backlog-tab-active[^{]*\{[^}]*background:var\(--surface\)[^}]*box-shadow:inset 0 3px 0 var\(--accent\)[^}]*font-weight:600/, 'the chosen tab')
})

test('UI-44: the tab colours keep their contrast in the light and both dark themes (TC-UI-40)', () => {
  const blocks = [css.split(':root[data-theme="dark"]')[0], ...css.split(/:root\[data-theme="dark"\]|:root:not\(\[data-theme="light"\]\)/).slice(1, 3)]
  assert.equal(blocks.length, 3)
  for (const text of blocks) {
    const t = (name) => tokenIn(text, name)
    assert.ok(contrast(t('text-2'), t('surface-2')) >= 4.5, `an inactive tab's label: ${contrast(t('text-2'), t('surface-2')).toFixed(2)}:1`)
    assert.ok(contrast(t('text'), t('surface')) >= 4.5, 'the chosen tab\'s label')
    assert.ok(contrast(t('text'), t('accent-soft')) >= 4.5, 'a hovered tab\'s label')
    for (const behind of ['surface', 'surface-2', 'bg']) assert.ok(contrast(t('field-border'), t(behind)) >= 3, `the tab border on --${behind}`)
    assert.ok(contrast(t('accent'), t('surface')) >= 3, 'the accent bar on the chosen tab')
  }
})
