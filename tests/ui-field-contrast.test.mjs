// UI-32: the border of a form field (input, select, text area, the segmented control) is drawn in the --field-border
// token, which keeps a contrast of at least 3:1 (WCAG 2.2, 1.4.11 non-text contrast) against the page surfaces a field
// sits on — in the light theme and in both dark-theme blocks (the chosen theme and the system's).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
const css = read('src/index.css')

const luminance = (hex) => {
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(1 + at, 3 + at), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05) }
// #fff and #ffffff alike.
const tokenIn = (block, name) => { const hex = new RegExp(`--${name}:\\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b`).exec(block)?.[1]; return hex && `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}` }

test('UI-32: the field border keeps 3:1 against the surfaces in the light and both dark themes (TC-UI-28)', () => {
  const blocks = [css.split(':root[data-theme="dark"]')[0], ...css.split(/:root\[data-theme="dark"\]|:root:not\(\[data-theme="light"\]\)/).slice(1, 3)]
  assert.equal(blocks.length, 3)
  for (const block of blocks) {
    const border = tokenIn(block, 'field-border')
    assert.ok(border, 'every theme block defines --field-border')
    for (const surface of ['surface', 'surface-2', 'bg']) {
      const behind = tokenIn(block, surface)
      assert.ok(behind, `--${surface} is defined next to it`)
      assert.ok(contrast(border, behind) >= 3, `${border} on --${surface} ${behind}: ${contrast(border, behind).toFixed(2)}:1`)
    }
  }
})

test('UI-32: fields and the segmented control draw their border with --field-border, not the faint --line (TC-UI-28)', () => {
  const fresh = read('src/fresh.css'), app = read('src/App.css')
  assert.match(fresh, /(^|\})input,select,textarea\{border:1px solid var\(--field-border\)/m)
  assert.match(app, /(^|\})input,select,textarea\{border:1px solid var\(--field-border\)/m)
  assert.match(fresh, /\.segmented\{border-color:var\(--field-border\)\}/)
  assert.ok(contrast('#e3e6eb', '#ffffff') < 3, 'the old --line border was below 3:1 on white')
})
