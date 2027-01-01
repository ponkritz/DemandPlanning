import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { normalizeTableDefaults, referenceScreen, tableDefaults, widthChoices, widthCss, widthFromPx, widthOn, widthSizes, widthVariable } from '../src/tableDefaults.ts'

// Line ends as in the repository: a Windows checkout (core.autocrlf) has CRLF, the source patterns below use \n.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const page = read('src/components/DesignDefaultsPage.tsx')
const tabs = read('src/components/DesignTabs.tsx')
const preview = read('src/components/DesignPreview.tsx')
const css = read('src/App.css') + read('src/fresh.css')
const app = read('src/App.tsx')

test('UI-53: sizes as a share of the window with limits — the built-in values give today\'s widths on a 1440 px screen (TC-UI-48)', () => {
  assert.equal(referenceScreen, 1440)
  assert.deepEqual(widthSizes.map((size) => widthOn(tableDefaults[size], 1440)), [620, 680, 1180, 520], 'pop-up, wide, large editor, drawer as before')
  assert.deepEqual(tableDefaults.popupWidth, { pct: 50, min: 480, max: 620 })
  assert.equal(widthOn(tableDefaults.popupWidth, 1024), 512, 'a small laptop: half the window')
  assert.equal(widthOn(tableDefaults.popupWidth, 800), 480, 'never below “At least”')
  assert.equal(widthOn(tableDefaults.popupLargeWidth, 2560), 1180, 'never above “At most” on a wide monitor')
  for (const size of widthSizes) for (const key of ['pct', 'min', 'max']) assert.ok(widthChoices[key].includes(tableDefaults[size][key]), `${size}.${key} is one of the choices`)
  assert.equal(widthCss({ pct: 60, min: 480, max: 1180 }), 'clamp(480px, 60vw, 1180px)')
})

test('UI-53: an older file with fixed px widths still reads — the same width on a 1440 px screen (within 5%) (TC-UI-48)', () => {
  for (const px of [560, 620, 720, 680, 840, 1040, 980, 1180, 1400]) {
    const rule = normalizeTableDefaults({ popupWidth: px }).popupWidth
    assert.ok(Math.abs(widthOn(rule, 1440) - px) <= px * 0.05, `${px} px → ${JSON.stringify(rule)} → ${widthOn(rule, 1440)} px`)
    assert.ok(rule.min <= rule.max)
  }
  assert.deepEqual(widthFromPx(620, tableDefaults.popupWidth), { pct: 50, min: 480, max: 620 }, 'the old built-in becomes the new built-in')
  const old = normalizeTableDefaults({ popupWidth: 720, popupWideWidth: 1040, popupLargeWidth: 1400 })
  assert.deepEqual([old.popupWidth, old.popupWideWidth, old.popupLargeWidth].map((rule) => widthOn(rule, 1440)), [720, 1040, 1400])
  const bad = normalizeTableDefaults({ popupWidth: 99999, popupWideWidth: '840', popupLargeWidth: -1, drawerWidth: { pct: 33, min: 'x', max: 9999 } })
  assert.deepEqual([bad.popupWidth, bad.popupWideWidth, bad.popupLargeWidth, bad.drawerWidth], [tableDefaults.popupWidth, tableDefaults.popupWideWidth, tableDefaults.popupLargeWidth, tableDefaults.drawerWidth], 'an unlisted value or a text falls back to the built-in')
  assert.deepEqual(normalizeTableDefaults({ popupWidth: { pct: 60, min: 800, max: 620 } }).popupWidth, { pct: 60, min: 560, max: 620 }, 'the lower limit is never above the upper one')
})

test('UI-53, UI-54: every pop-up and drawer reads its width from the CSS variables on the page root, capped by the screen (TC-UI-48, TC-UI-49)', () => {
  assert.match(css, /\.modal\{width:min\(var\(--popup-width,620px\),100%\)/, 'the clamp is inside the variable; a phone still uses its whole width')
  assert.match(css, /\.modal-wide\{width:min\(var\(--popup-wide-width,680px\),100%\)\}/)
  assert.doesNotMatch(css, /\.modal:has\([^)]*\)\{width:min\(\d+px/, 'no large editor keeps a fixed width')
  assert.match(css, /\.drawer\{width:min\(var\(--drawer-width,520px\),100vw\);/)
  assert.match(css, /@media\(max-width:560px\)\{\.drawer\{width:100vw;/, 'a phone: the whole width')
  assert.deepEqual(Object.values(widthVariable), ['--popup-width', '--popup-wide-width', '--popup-large-width', '--drawer-width'])
  assert.match(app, /root\.setProperty\(widthVariable\[size\], widthCss\(tableDesign\[size\]\)\)/)
})

test('UI-52: the Design defaults page — a summary with Edit… per settable tab, Save only after a change, one Reset that asks first, the person named (TC-UI-47)', () => {
  assert.match(page, /<SectionIndex id="design"/, 'UI-63: its kinds in an index on the left')
  assert.match(page, /<SettingsSummary rows=\{editor\.summary\(current\)\} \/>/)
  assert.doesNotMatch(page.replace(/function EditTab[\s\S]*/, ''), /onChange=/, 'nothing on the page itself saves on a tick')
  assert.match(page, /disabled=\{Boolean\(blocked\)\}>Save</, 'Save only after a change (and with valid limits)')
  assert.match(page, /'Nothing is changed yet\.'/)
  assert.equal((page.match(/>Reset to the built-in defaults…</g) ?? []).length, 1, 'one Reset for the whole page')
  assert.match(page, /Reset every design default\?/); assert.match(page, /Cancel<\/button><button type="button" className="danger-button"/, 'Cancel first, the reset last')
  assert.match(page, /— by \$\{by/, 'the change log names the person')
  assert.match(read('src/pages/AdminPage.tsx'), /const DesignDefaultsPage = lazy\(/, 'loaded when opened')
  assert.ok(!read('src/pages/AdminPage.tsx').includes('DesignDefaultsPanel'), 'the old section is gone')
})

test('UI-50: the preview draws the real building blocks under the values given, sizes only as scaled boxes (TC-UI-45)', () => {
  assert.match(preview, /<TableDefaultsContext\.Provider value=\{defaults\}>/, 'the values reach the preview alone')
  assert.match(preview, /<DataTable id="design-defaults-preview"/, 'the shared table')
  assert.match(preview, /<ParetoChart /, 'a real chart with its Data labels')
  assert.match(preview, /<Metrics>/, 'real KPI tiles')
  assert.doesNotMatch(preview, /setProperty\(|--popup-width|setDisplayFormat|applyPageLayout/, 'never the app\'s own widths, formats or margins')
  assert.match(preview, /data-guard="off"/, 'trying the sample is no unsaved change (UI-48)')
  assert.match(page, /<DesignPreview defaults=\{current\} parts=\{editor\.preview\} \/>/, 'How it looks: the saved values')
  assert.match(page, /<DesignPreview defaults=\{normalizeTableDefaults\(draft\)\} parts=\{editor\.preview\} \/>/, 'each Edit… pop-up: the values being chosen')
})

test('UI-51: Alternating row colours — a Design default of every table, off unless set; kept from Git as a yes/no only (TC-UI-46)', () => {
  assert.equal(tableDefaults.stripedRows, false, 'off: tables look as before')
  assert.equal(normalizeTableDefaults({ stripedRows: true }).stripedRows, true)
  assert.equal(normalizeTableDefaults({ stripedRows: 'yes' }).stripedRows, false, 'only true or false')
  const table = read('src/components/DataTable.tsx')
  assert.match(table, /\$\{defaults\.stripedRows \? ' data-table-striped' : ''\}/)
  assert.match(css, /\.data-table-striped tbody tr:not\(\.data-table-group\):not\(\.matrix-total\):not\(\[class\*="hl-"\]\):nth-child\(even\) td\{background:var\(--row-stripe\)\}/, 'a token, not a colour of its own')
  assert.match(tabs, /flag\(draft, set, 'stripedRows', 'Alternating row colours'/, 'set in Design defaults → Tables → Edit…')
})

test('UI-55: KPI cards — tiles per row and room from the Design defaults, Auto keeps the count rule, the narrow screens keep theirs (TC-UI-50)', () => {
  assert.equal(tableDefaults.kpiPerRow, 'auto'); assert.equal(tableDefaults.kpiSize, 'compact')
  assert.equal(normalizeTableDefaults({ kpiPerRow: '6', kpiSize: 'roomy' }).kpiPerRow, '6')
  assert.equal(normalizeTableDefaults({ kpiPerRow: 7, kpiSize: 'huge' }).kpiPerRow, 'auto')
  const ui = read('src/components/ui.tsx')
  assert.match(ui, /const \{ kpiPerRow, kpiSize \} = useTableDefaults\(\)/, 'Metrics reads the defaults (the preview passes its own)')
  assert.match(ui, /data-per-row=\{kpiPerRow === 'auto' \? undefined : kpiPerRow\}/)
  for (const n of [4, 5, 6]) assert.ok(css.includes(`html body .metric-grid[data-per-row="${n}"]:not(.od-kpi-cards):not(.od-kpi){grid-template-columns:repeat(${n},minmax(0,1fr))}`), `${n} per row`)
  assert.match(css, /@media\(min-width:1000px\)\{html body \.metric-grid\[data-per-row="4"\]/, 'only on a wide screen')
  // LIM-395: with Auto six tiles stand in two even rows of three.
  assert.ok(read('src/App.css').includes('.metric-grid:not(.od-kpi-cards,.od-kpi):has(> article:nth-child(6):last-child){grid-template-columns:repeat(3,minmax(0,1fr))}'))
})

test('UI-56: the Filter by column row starts as the Design default says (TC-UI-51)', () => {
  assert.equal(tableDefaults.filterRowOpen, false, 'hidden, as before')
  assert.equal(normalizeTableDefaults({ filterRowOpen: true }).filterRowOpen, true)
  assert.match(read('src/components/DataTable.tsx'), /const \[filterRow, setFilterRow\] = useState\(defaults\.filterRowOpen\)/)
  assert.equal(tableDefaults.filterBarFolded, false, 'filter rows open, as before')
  assert.equal(normalizeTableDefaults({ filterBarFolded: true }).filterBarFolded, true)
  assert.match(read('src/components/FilterBar.tsx'), /const own = readShown\(id\); return own \? own === 'folded' : filterBarFolded/, 'the person\'s own fold or open wins')
})

test('UI-57: dates and numbers — the shared helpers follow the team format; the built-in keeps today\'s output (TC-UI-52)', async () => {
  const format = await import('../src/format.ts')
  const builtIn = format.builtInDisplay
  assert.deepEqual(builtIn, { dateFormat: 'builtin', hoursDecimals: 2, thousands: true, numberStyle: 'comma' })
  assert.equal(format.formatShortDate('2026-12-05', '—', builtIn), '5 Dec 2026')
  const as = (dateFormat) => ({ ...builtIn, dateFormat })
  assert.equal(format.formatDate('2026-12-18', '—', undefined, as('d MMM yyyy')), '18 Dec 2026')
  assert.equal(format.formatDate('2026-12-18', '—', undefined, as('yyyy-mm-dd')), '2026-12-18')
  assert.equal(format.formatShortDate('2026-12-05', '—', as('dd/mm/yyyy')), '05/12/2026')
  assert.match(format.formatDateTime('2026-12-18T09:05:00Z', '—', 'UTC', as('yyyy-mm-dd')), /^2026-12-18, 09:05( AM)? UTC$/i)
  assert.equal(format.formatHours(1234.567, { ...builtIn, hoursDecimals: 1, thousands: false }), (1234.6).toLocaleString(undefined, { useGrouping: false }))
  assert.equal(format.formatHours(1234.567, { ...builtIn, hoursDecimals: 0 }), (1235).toLocaleString())
  assert.equal(format.formatInteger(12345, { ...builtIn, thousands: false }), '12345')
  assert.equal(format.formatInteger(12345), '12,345')
  // The app sets the team format once, before the pages render.
  try {
    format.setDisplayFormat({ dateFormat: 'yyyy-mm-dd', hoursDecimals: 2, thousands: true })
    assert.equal(format.formatShortDate('2026-12-05'), '2026-12-05')
  } finally { format.setDisplayFormat(builtIn) }
  assert.match(app, /const design = normalizeTableDefaults\(store\.state\.tableDefaults\); setDisplayFormat\(design\)/)
  assert.equal(normalizeTableDefaults({ dateFormat: 'mm/dd/yy', hoursDecimals: 5 }).dateFormat, 'builtin')
  assert.equal(normalizeTableDefaults({ hoursDecimals: 5 }).hoursDecimals, 2)
})

test('UI-58: page layout — the person\'s own wins, else the team default, else the built-in (TC-UI-53)', async () => {
  const { effectivePageLayout, loadOwnPageLayout, clearOwnPageLayout, savePageLayout, defaultPageLayout, pageLayoutKey } = await import('../src/pageLayout.ts')
  const data = new Map(), storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }
  const team = { top: 0, right: 8, bottom: 0, left: 8, border: false }
  assert.equal(loadOwnPageLayout(storage), null, 'nothing of their own')
  assert.deepEqual(effectivePageLayout(null, undefined), defaultPageLayout, 'built in')
  assert.deepEqual(effectivePageLayout(null, team), team, 'the team default')
  savePageLayout({ top: 4, right: 30, bottom: 4, left: 30, border: true }, storage)
  assert.deepEqual(effectivePageLayout(loadOwnPageLayout(storage), team), { top: 4, right: 30, bottom: 4, left: 30, border: true }, 'their own wins')
  clearOwnPageLayout(storage)
  assert.equal(data.has(pageLayoutKey), false, 'Use the team default forgets their own')
  assert.deepEqual(normalizeTableDefaults({ pageLayout: { top: 99, right: -3, bottom: 'x', left: 12, border: false } }).pageLayout, { top: 64, right: 0, bottom: 10, left: 12, border: false })
  assert.deepEqual(tableDefaults.pageLayout, defaultPageLayout, 'the built-in team default is the built-in layout')
  assert.match(app, /applyPageLayout\(effectivePageLayout\(loadOwnPageLayout\(\), tableDesign\.pageLayout\)\)/)
  const look = read('src/components/LookAndFeel.tsx')
  assert.match(look, /\{own \? 'Your own layout' : 'Team default'\}/)
  assert.match(look, />Use the team default</)
})

test('UI-59: a tab for every kind of component of UI-STANDARDS, each with its fixed rules and a link to its section (TC-UI-54)', async () => {
  const { designTabs } = await import('../src/designTabs.ts')
  const { slug } = await import('../src/markdown.ts')
  const { tabEditors } = { tabEditors: Object.fromEntries([...tabs.matchAll(/^  (\w+): \{\n    title:/gm)].map((match) => [match[1], true])) }
  const standards = read('docs/UI-STANDARDS.md')
  const headings = [...standards.matchAll(/^## (.+)$/gm)].map((match) => match[1])
  for (const tab of designTabs) {
    assert.ok(headings.includes(tab.heading), `${tab.label}: § ${tab.heading} exists`)
    assert.ok(tab.rules.length >= 2, `${tab.label}: its fixed rules`)
    assert.equal(Boolean(tabEditors[tab.key]), tab.settable, `${tab.label}: an Edit… exactly when settable`)
    assert.ok(slug(tab.heading))
    for (const rule of tab.rules) assert.ok(!rule.includes('|'), 'no pipe in a rule')
  }
  for (const section of ['1. Page layout', '2. Panels', '3. Forms', '4. Pop-ups', '4a. Drawers', '5. Tables', '6. Buttons', '7. Tabs and filters', '8. Messages', '9. KPI tiles and charts', '11. Colours, type and spacing', '12. UI defaults']) assert.ok(designTabs.some((tab) => tab.heading === section), `§ ${section} has a tab`)
  assert.match(page, /openDocs\('UI-STANDARDS\.md', slug\(tab\.heading\)\)/)
  assert.match(app, /openDocAt\(file, section\)/, 'opened as Ask the app opens it, through the leave guard (HLP-06)')
})

// KB-351: --surface-2 (#f3f4f6, 1.10:1 on white) was too light to see on many light screens.
test('UI-51: the stripe token --row-stripe shows on a light screen — at least 1.15:1 on --surface in the light theme, text still readable on it (TC-UI-46, KB-351)', () => {
  const tokens = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  const blocks = [tokens.split(':root[data-theme="dark"]')[0], ...tokens.split(/:root\[data-theme="dark"\]|:root:not\(\[data-theme="light"\]\)/).slice(1, 3)]
  const hex = (block, name) => `#${new RegExp(`--${name}:\\s*#([0-9a-fA-F]{6})\\b`).exec(block)?.[1]}`
  const luminance = (value) => { const [r, g, b] = [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const ratio = (a, b) => { const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05) }
  assert.equal(blocks.length, 3)
  for (const [index, block] of blocks.entries()) {
    const stripe = hex(block, 'row-stripe'), surface = block === blocks[0] ? '#ffffff' : hex(block, 'surface')
    assert.match(stripe, /^#[0-9a-f]{6}$/i, 'every theme block defines --row-stripe')
    assert.ok(ratio(stripe, surface) >= (index === 0 ? 1.15 : 1.1), `the stripe ${stripe} on ${surface}: ${ratio(stripe, surface).toFixed(3)}:1`)
    assert.ok(ratio(hex(block, 'text-2'), stripe) >= 4.5, 'secondary text stays readable on a striped row')
  }
  assert.match(css, /\.team-capacity-striped tbody tr:not\(\.matrix-total\):not\(\.data-table-group\):nth-child\(even\) td \{ background: var\(--row-stripe\); \}/, 'Team Capacity uses the same stripe')
})
