import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// UI-78 (TC-UI-61, KB-369): the CSS that makes Wrap text use the table's full width — read as text (CRLF normalised).
const css = readFileSync(new URL('../src/fresh.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const rule = (selector) => { const at = css.indexOf(`${selector}{`); return at < 0 ? '' : css.slice(at + selector.length + 1, css.indexOf('}', at)) }

test('Wrap text: the table takes its box’s full width and no text block in a cell keeps its own width cap; off, as wide as its columns (TC-UI-61)', () => {
  assert.match(rule('.azure-table.data-table-scroll>table.wrap'), /(^|;)width:100%/, 'with Wrap text on the table fills its box')
  const lifted = /\.azure-table\.data-table-scroll>table\.wrap :is\(([^)]*)\)\{max-width:none\}/.exec(css)
  assert.ok(lifted, 'the width caps of text blocks in cells are lifted with Wrap text on')
  for (const block of ['.od-long', '.risk-cell', '.risk-description', '.stt-description', '.description-cell']) assert.ok(lifted[1].split(',').includes(block), `${block} wraps at its column's width`)
  // Each of those blocks still has its cap otherwise (Wrap text off: today's layout), and is listed because it has one.
  for (const block of ['.od-long', '.risk-cell', '.stt-description', '.description-cell']) assert.match(css, new RegExp(`${block.replace('.', '\\.')}\\{[^}]*max-width:\\d`), `${block} keeps its cap with Wrap text off`)
  // QV-38 unchanged: off, the table is as wide as its columns and each cell on one line.
  assert.match(rule('table.resizable,.azure-table table.resizable'), /width:auto/)
  assert.match(rule('table.resizable.no-wrap th,table.resizable.no-wrap td'), /white-space:nowrap/)
})
