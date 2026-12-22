// UI-80, UI-81 (TC-UI-64, TC-UI-65): one on-screen date and number format — the number style of the design defaults,
// the shared helpers of src/format.ts, exports in their machine form, and a static guard against formatting by hand.
// Synthetic values only.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as format from '../src/format.ts'
import { normalizeTableDefaults, numberStyles, tableDefaults } from '../src/tableDefaults.ts'
import { displayText, emptyPage, tableCsv } from '../src/onDemand.ts'

// Line ends as in the repository: a Windows checkout (core.autocrlf) has CRLF.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const builtIn = format.builtInDisplay
const style = (numberStyle, more = {}) => ({ ...builtIn, numberStyle, ...more })

test('UI-80: the number style — 1,234.5, 1.234,5 or 1 234,5 on screen, comma by default and for unknown values (TC-UI-64)', () => {
  assert.deepEqual([...numberStyles], ['comma', 'dot', 'space'])
  assert.equal(tableDefaults.numberStyle, 'comma', 'the built-in keeps today\'s 1,234.5')
  assert.equal(normalizeTableDefaults({}).numberStyle, 'comma', 'a design-defaults file without the field (older app)')
  assert.equal(normalizeTableDefaults({ numberStyle: 'apostrophe' }).numberStyle, 'comma', 'an unknown value from Git is not kept')
  assert.equal(normalizeTableDefaults({ numberStyle: 'dot', thousands: false }).numberStyle, 'dot')
  assert.equal(normalizeTableDefaults({ numberStyle: 'dot', thousands: false }).thousands, false, 'the Thousands separator switch stays as it was')
  assert.equal(format.formatNumber(1234.5, {}, style('comma')), '1,234.5')
  assert.equal(format.formatNumber(1234.5, {}, style('dot')), '1.234,5')
  assert.equal(format.formatNumber(1234.5, {}, style('space')), '1\u00a0234,5', 'a no-break space, so a number never wraps')
  assert.equal(format.formatNumber(1234.5, {}, style('dot', { thousands: false })), '1234,5', 'no separator; the decimal mark of the style')
  assert.equal(format.formatNumber(-1234567.891, { maxDecimals: 2 }, style('dot')), '-1.234.567,89')
  assert.equal(format.formatNumber(null), '—')
  assert.equal(format.formatInteger(12345, style('space')), '12\u00a0345')
  assert.equal(format.formatHours(1234.567, style('dot', { hoursDecimals: 1 })), '1.234,6')
  assert.equal(format.formatPercent(87.5, 1, style('dot')), '87,5%')
  assert.equal(format.formatPercent(1234.5, 1, style('comma')), '1234.5%', 'a percent is never grouped (as before)')
  assert.equal(format.formatCurrency(1950, 'EUR', style('dot')), '1.950,00 EUR')
  assert.equal(format.formatCurrency(1950, 'JPY', style('comma')), '1,950 JPY', 'the currency\'s own digits')
  // The built-in output is unchanged.
  assert.equal(format.formatNumber(1234.5678), '1,234.568')
  assert.equal(format.formatPercent(12.345), '12.3%')
  assert.equal(format.formatCurrency(1200, 'EUR'), '1,200.00 EUR')
})

test('UI-80: the app sets the style once; exports keep their machine form whatever the style (TC-UI-64)', () => {
  const page = { ...emptyPage('p1', 'Sample costs'), columns: [{ id: 'c1', name: 'Cost', type: 'currency', currency: 'EUR', options: [], required: false }], rows: [{ id: 'r1', cells: { c1: '1200 EUR' } }] }
  try {
    format.setDisplayFormat(style('dot'))
    assert.equal(format.formatInteger(12345), '12.345', 'the screen follows the team style')
    assert.equal(displayText(page.columns[0], '1200 EUR'), '1.200,00 EUR', 'a Currency cell on screen')
    assert.equal(displayText(page.columns[0], '1200 EUR', format.machineNumbers), '1,200.00 EUR', 'the Export value')
    assert.match(tableCsv(page), /"1,200\.00 EUR"/, 'the CSV of the page keeps 1,200.00 EUR')
  } finally { format.setDisplayFormat(builtIn) }
  for (const file of ['src/components/SimpleTable.tsx', 'src/standalone/ViewerApp.tsx', 'src/pages/OnDemandPage.tsx']) {
    assert.match(read(file), /exportValue: \(row\) => column\.type === 'currency' \? displayText\(column, row\.cells\[column\.id\], machineNumbers\)/, `${file}: the Export of a Currency column`)
  }
  assert.match(read('src/components/InsightCharts.tsx'), /exportValue: \(row\) => displayText\(column, row\.cells\[column\.id\], machineNumbers\)/, 'the drill-down table\'s Export')
  const tabs = read('src/components/DesignTabs.tsx')
  assert.match(tabs, /<label>Number style<select value=\{draft\.numberStyle\}/, 'Design defaults → Dates & numbers offers the style')
  assert.match(tabs, /\['Number style', numberLabel\(value\.numberStyle\)\]/, 'and shows it in the summary')
  const preview = read('src/components/DesignPreview.tsx')
  assert.match(preview, /data-sample="percent">\{formatPercent\(87\.5, 1, defaults\)\}/)
  assert.match(preview, /data-sample="currency">\{formatCurrency\(1950, 'EUR', defaults\)\}/)
})

// The files of src that may still call toLocale…String or Intl.NumberFormat, each with why (machine formats only).
// Empty today: every on-screen date and number goes through src/format.ts.
const allowed = new Map([
  ['src/format.ts', 'the shared formatter itself'],
])
const sources = (dir) => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? sources(path) : /\.tsx?$/.test(name) ? [path] : [] })

test('UI-81: no date or number is formatted on screen by hand — no toLocaleString, toLocaleDateString, toLocaleTimeString or Intl.NumberFormat outside src/format.ts (TC-UI-65)', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const found = []
  for (const path of sources(join(root, 'src'))) {
    const file = relative(root, path).replaceAll('\\', '/')
    if (allowed.has(file)) continue
    const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
    text.split('\n').forEach((line, index) => { if (/\.toLocale(Date|Time)?String\(|new Intl\.NumberFormat\(/.test(line)) found.push(`${file}:${index + 1}`) })
  }
  assert.deepEqual(found, [], 'format it with formatDate, formatShortDate, formatDateTime, formatTime, formatNumber, formatInteger, formatHours, formatPercent or formatCurrency of src/format.ts (UI-STANDARDS §12); a machine format (file, export, Azure DevOps) is added to the allow-list with why')
  assert.ok(read('src/format.ts').includes('export function formatNumber('), 'the formatter keeps its number helper')
})
