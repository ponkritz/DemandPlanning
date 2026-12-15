// QV-74 (TC-QV-56): the four columns that come from the QMS-0025 board share one soft tint on heading and cells with a hint on
// each heading. The source is checked as text (the columns are TSX): every one of the four columns spreads qmsColumn, which is
// only class names and a hint (so Export and the published tables, which read label and value, are unchanged); the tint
// tokens keep their contrast in the light and both dark themes and differ from the status bands.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
const css = read('src/index.css'), fresh = read('src/fresh.css')
const linear = (c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const rgb = (hex) => [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16) / 255))
const luminance = (hex) => { const [r, g, b] = rgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05) }
const lab = (hex) => { const [r, g, b] = rgb(hex); const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883; const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))] }
const distance = (a, b) => Math.hypot(...lab(a).map((value, at) => value - lab(b)[at]))
const tokenIn = (text, name) => { const hex = new RegExp(`--${name}:\\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b`).exec(text)?.[1]; return hex && `#${hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex}` }
// The three theme blocks of src/index.css: light, dark, and the dark of the system setting.
const blocks = [css.split(':root[data-theme="dark"]')[0], ...css.split(/:root\[data-theme="dark"\]|:root:not\(\[data-theme="light"\]\)/).slice(1, 3)]

test('QV-74: the four QMS-0025 columns spread qmsColumn (class, cell class, hint) and nothing else of it changes', () => {
  const shared = read('src/components/matchedFeatureColumns.tsx')
  assert.match(shared, /export const QMS_HINT = 'From QMS-0025 \(the Time Writing board\)'/)
  assert.match(shared, /export const qmsColumn = \{ className: 'qms-head', cellClassName: \(\) => 'qms-cell', hint: QMS_HINT \} as const/, 'only the two classes and the hint: no value, label or export field, so Export and published tables are unchanged')
  for (const id of ['feature', 'planned', 'booked']) assert.match(shared, new RegExp(`\\{ id: '${id}', label: '[^']+', \\.\\.\\.qmsColumn,`), `matchedFeatureColumns: ${id}`)
  for (const [file, count] of [['src/components/ReleaseView.tsx', 4], ['src/components/CpReportView.tsx', 1], ['src/components/WindchillReleasesPanel.tsx', 1]]) assert.equal(read(file).split('...qmsColumn').length - 1, count, `${file}: ...qmsColumn on its own columns`)
  assert.match(read('src/useDpBoardColumn.tsx'), /name: 'QMS-0025 match',\n\s+\.\.\.qmsColumn,/, 'the DP match column')
  assert.match(read('src/components/QueryView.tsx'), /className: \['extra-cell', extra\.className\][^\n]*cellClassName: extra\.cellClassName, hint: extra\.hint/, 'QueryView hands the extra column its class, cell class and hint to the table')
})

test('QV-74: the tint is on the heading and the body cells only, stronger than a row tint, never on Total or group rows or in print', () => {
  assert.match(fresh, /\.data-table th\.qms-head\{background:var\(--qms-soft\);[^}]*box-shadow:inset 0 -2px 0 var\(--qms-line\)\}/)
  assert.match(fresh, /\.data-table tbody tr td\.qms-cell\{background:var\(--qms-soft\)\}/, 'more specific than tbody tr.tvl-hl-* td: the group stays on a tinted row')
  assert.match(fresh, /tbody tr:hover td\.qms-cell\{background:color-mix\(in srgb,var\(--accent-soft\) 45%,var\(--qms-soft\)\)\}/)
  assert.match(fresh, /@media print\{\.data-table th\.qms-head,\.data-table tbody tr td\.qms-cell\{background:transparent;box-shadow:none\}\}/)
  const rules = fresh.slice(fresh.indexOf('/* QV-74')).split('\n').filter((line) => line.startsWith('.data-table')).join('\n')
  assert.doesNotMatch(rules, /#[0-9a-fA-F]{3,8}\b|rgba?\(/, 'tokens only')
  // DataTable gives a column's cellClassName to body rows only, and its className to headings and cells.
  const table = read('src/components/DataTable.tsx')
  assert.match(table, /column\.className \?\? '', column\.cellClassName\?\.\(row\) \?\? ''/)
  assert.match(table, /<td key=\{columnId\} className=\{\[column\?\.align[^\n]*column\?\.className \?\? ''\]/, 'group rows get className only')
  assert.doesNotMatch(table.slice(table.indexOf('matrix-total')), /^[^\n]*cellClassName/, 'the Total row has no cell class')
})

test('QV-74: --qms-soft / --qms-line in all three theme blocks keep text at AA and differ from the status bands', () => {
  assert.equal(blocks.length, 3)
  const bands = (text) => ['hl-blue-bg', 'hl-purple-bg', 'hl-grey-bg'].map((name) => tokenIn(text, name))
  const tail = css.slice(css.indexOf('/* TVL-28'))
  const bandBlocks = [tail.split(':root[data-theme="dark"]')[0], ...tail.split(/:root\[data-theme="dark"\]|:root:not\(\[data-theme="light"\]\)/).slice(1, 3)]
  const themes = blocks.map((text, at) => ({ text, band: bandBlocks[at] }))
  for (const { text, band } of themes) {
    const t = (name) => tokenIn(text, name), soft = t('qms-soft'), line = t('qms-line')
    assert.ok(soft && line, 'both tokens defined')
    assert.ok(contrast(t('text'), soft) >= 4.5, `--text on the tint ${contrast(t('text'), soft).toFixed(2)}:1`)
    assert.ok(contrast(t('text-2'), soft) >= 4.5, `--text-2 on the tint ${contrast(t('text-2'), soft).toFixed(2)}:1`)
    assert.ok(contrast(line, soft) >= 3, `the line on the tint ${contrast(line, soft).toFixed(2)}:1`)
    assert.ok(contrast(line, t('surface')) >= 3, 'the line on the surface')
    assert.ok(distance(soft, t('surface')) >= 8, 'the tint is visible against the surface')
    for (const hl of bands(band)) assert.ok(distance(soft, hl) >= 5, `the tint differs from ${hl}: ΔE ${distance(soft, hl).toFixed(1)}`)
    assert.ok(distance(soft, t('section-alt')) >= 5, 'differs from --section-alt')
  }
})
