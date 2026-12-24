// UI-32: the border of a form field (input, select, text area, the segmented control) is drawn in the --field-border
// token, which keeps a contrast of at least 3:1 (WCAG 2.2, 1.4.11 non-text contrast) against the page surfaces a field
// sits on — in the light theme and in both dark-theme blocks (the chosen theme and the system's).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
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

test('TC-UI-38: UI-42 the Admin section highlight — one token --section-alt in the light and both dark blocks keeps --text / --text-2 at 4.5:1 and --field-border at 3:1, differs from --surface; set once in CSS, only on the Admin menu pages', () => {
  const blocks = [css.split(':root[data-theme="dark"]')[0], ...css.split(/:root\[data-theme="dark"\]|:root:not\(\[data-theme="light"\]\)/).slice(1, 3)]
  assert.equal(blocks.length, 3)
  for (const block of blocks) {
    const tint = tokenIn(block, 'section-alt'), surface = tokenIn(block, 'surface')
    assert.ok(tint, 'every theme block defines --section-alt')
    for (const [name, least] of [['text', 4.5], ['text-2', 4.5], ['field-border', 3]]) {
      const colour = tokenIn(block, name)
      assert.ok(contrast(colour, tint) >= least, `--${name} ${colour} on ${tint}: ${contrast(colour, tint).toFixed(2)}:1`)
    }
    assert.notEqual(tint, surface, 'the tint differs from --surface')
    assert.ok(contrast(tint, surface) > 1.05, `${tint} vs ${surface}: visibly different`)
  }
  assert.equal(tokenIn(blocks[1], 'section-alt'), tokenIn(blocks[2], 'section-alt'), 'the chosen dark theme and the system\'s dark mode alike')
  // Set once: the one rule paints it, nothing else uses the token; the Page marks every second top-level panel.
  const fresh = read('src/fresh.css'), app = read('src/App.css')
  assert.equal((fresh.match(/var\(--section-alt\)/g) ?? []).length, 1)
  assert.match(fresh, /(^|\n)\.panel\[data-section-alt\]\{background:var\(--section-alt\)\}/)
  assert.doesNotMatch(app, /section-alt/)
  const ui = read('src/components/ui.tsx')
  assert.match(ui, /querySelectorAll<HTMLElement>\('article\.panel'\)\]\.filter\(\(panel\) => !panel\.parentElement\?\.closest\('article\.panel'\)\)/, 'panels counted in document order, a panel inside another not counted')
  assert.match(ui, /const alt = index % 2 === 1/, 'the 2nd, 4th, …')
  const admin = read('src/pages/AdminPage.tsx')
  assert.match(admin, /<Page alternatePanels=\{tab !== 'my' && tab !== 'look'\}/, 'the Admin menu pages, not My settings or Look & feel')
  const pages = (dir) => readdirSync(fileURLToPath(new URL(`../${dir}`, import.meta.url))).filter((name) => /\.tsx$/.test(name)).map((name) => `${dir}/${name}`)
  assert.deepEqual([...pages('src/pages'), ...pages('src/components')].filter((path) => read(path).includes('alternatePanels=')), ['src/pages/AdminPage.tsx', 'src/pages/PiReviewPage.tsx'], 'SET-80: also PI Review → Setup')
})
