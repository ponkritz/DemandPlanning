import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { addGroup, emptyLayout, homeButtons, homeLabelFor, mergeMenuLayoutText, movePage, pagesOfGroup, parseMenuLayout, placePage, removePlacement, serializeMenuLayout, setHidden } from '../src/menuLayout.ts'

// PGB-40, NAV-60: Show a button on Home — a field of the page's place in menu-layout.json; Home's Quick links list the
// flagged pages the viewer sees in the menu, in the menu's order, labelled with the label chosen or the page's name.
const pages = [{ id: 'conq', name: 'CoNQ' }, { id: 'supplier-issues', name: 'Supplier issues' }, { id: 'audits', name: 'Audits' }, { id: 'kpis', name: 'KPIs' }]
function layout() {
  const { layout: withGroup, id } = addGroup(emptyLayout(), 'Quality')
  let next = placePage(withGroup, 'conq', { group: 'on-demand', home: true })
  next = placePage(next, 'supplier-issues', { group: id, home: true, homeLabel: 'Suppliers' })
  next = placePage(next, 'audits', { group: 'data-insights', home: true })
  next = placePage(next, 'kpis', { group: 'on-demand' })
  return { layout: next, group: id }
}
const all = (base) => (groupId) => pagesOfGroup(base, pages, groupId)

test('PGB-40: the Home button is a field of the page’s place — written only when set, kept by edits and moves, read back, merged (TC-PGB-31)', () => {
  const { layout: base } = layout()
  const text = serializeMenuLayout(base)
  const read = parseMenuLayout(text)
  assert.equal(read.pages.conq.home, true)
  assert.equal(read.pages['supplier-issues'].homeLabel, 'Suppliers')
  assert.equal(read.pages.kpis.home, undefined)
  assert.ok(!/"kpis": \{[^}]*home/.test(text), 'a page without the button is written as before')
  assert.equal(placePage(base, 'conq', { icon: '★' }).pages.conq.home, true, 'an edit keeps it')
  assert.equal(movePage(base, pages, 'kpis', -1).pages.conq.home, true, 'a move keeps it')
  assert.equal(placePage(base, 'conq', { home: false }).pages.conq.home, undefined, 'unticked: gone')
  assert.equal(placePage(base, 'supplier-issues', { home: false }).pages['supplier-issues'].homeLabel, undefined, 'no label without the button')
  assert.equal(parseMenuLayout(JSON.stringify({ ...JSON.parse(text), pages: { conq: { type: 'table', group: 'on-demand', home: 'yes', homeLabel: 7 } } })).pages.conq.home, undefined, 'only true is a button')
  assert.equal(parseMenuLayout(JSON.stringify({ ...JSON.parse(text), pages: { conq: { type: 'table', group: 'on-demand', home: true, homeLabel: `  ${'x'.repeat(60)}  ` } } })).pages.conq.homeLabel.length, 40, 'the label is trimmed to 40 characters')
  // One person ticks it while another changes the icon: both stay.
  const mine = serializeMenuLayout(placePage(base, 'kpis', { home: true })), theirs = serializeMenuLayout(placePage(base, 'kpis', { icon: '★' }))
  const merged = parseMenuLayout(mergeMenuLayoutText(text, mine, theirs, true))
  assert.equal(merged.pages.kpis.home, true)
  assert.equal(merged.pages.kpis.icon, '★')
})

test('NAV-60: Home’s Quick links — the flagged pages in the menu’s order, the label chosen or the page’s name, the page’s icon (TC-PGB-31)', () => {
  const { layout: base } = layout()
  const buttons = homeButtons(base, all(base))
  // Data Insights before On-Demand, the custom group Quality after On-Demand (as in the menu).
  assert.deepEqual(buttons.map((entry) => [entry.page.id, entry.label]), [['audits', 'Audits'], ['conq', 'CoNQ'], ['supplier-issues', 'Suppliers']])
  assert.equal(buttons[0].icon, base.pages.audits.icon)
})

test('NAV-60: only the pages the viewer sees — hidden, removed and pages the viewer may not open have no button (TC-PGB-31)', () => {
  const { layout: base } = layout()
  assert.deepEqual(homeButtons(base, () => []).map((entry) => entry.page.id), [], 'without the On-Demand area: no buttons')
  assert.deepEqual(homeButtons(base, (groupId) => all(base)(groupId).filter((page) => page.id !== 'conq')).map((entry) => entry.page.id), ['audits', 'supplier-issues'])
  assert.ok(!homeButtons(setHidden(base, 'conq', true), all(base)).some((entry) => entry.page.id === 'conq'), 'hidden')
  assert.ok(!homeButtons(removePlacement(base, 'conq'), (groupId) => pagesOfGroup(removePlacement(base, 'conq'), pages.filter((page) => page.id !== 'conq'), groupId)).some((entry) => entry.page.id === 'conq'), 'removed')
})

test('PGB-40: the button label — empty or the page’s name keeps none (the page’s name, following a rename), another is kept (TC-PGB-31)', () => {
  assert.equal(homeLabelFor({ home: true, label: '' }, 'CoNQ'), '')
  assert.equal(homeLabelFor({ home: true, label: '  CoNQ ' }, 'CoNQ'), '')
  assert.equal(homeLabelFor({ home: true, label: 'Cost of Non-Quality' }, 'CoNQ'), 'Cost of Non-Quality')
  assert.equal(homeLabelFor({ home: false, label: 'Cost of Non-Quality' }, 'CoNQ'), '', 'no label without the button')
  const placed = placePage(emptyLayout(), 'conq', { group: 'on-demand', home: true })
  assert.equal(homeButtons(placed, () => [{ id: 'conq', name: 'Cost of Non-Quality (renamed)' }])[0].label, 'Cost of Non-Quality (renamed)')
})

test('NAV-62: Home’s head buttons — a table page’s button adds a row in its own row form on Home (with the page’s rights and save), a Dashboard or query page opens; no Quick links tile (TC-NAV-61)', () => {
  const tiles = readFileSync(new URL('../src/appHomeTiles.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(tiles, /key: 'quick-links'/, 'no Quick links tile')
  assert.match(tiles, /return \{ homeTiles, homePageButtons, homeCards \}/)
  const pages = readFileSync(new URL('../src/AppPages.tsx', import.meta.url), 'utf8')
  assert.match(pages, /const addsRow = Boolean\(stored\) && !stored!\.source && kindOf\(menu\.layout, entry\.id\) !== 'dashboard'/)
  assert.match(pages, /onClick: addsRow \? \(\) => setHomeAdding\(entry\.id\) : entry\.open/)
  const home = readFileSync(new URL('../src/pages/HomePage.tsx', import.meta.url), 'utf8')
  assert.match(home, /＋ \{entry\.label\}<\/button>/)
  assert.ok(home.indexOf('pageButtons.length > 0') < home.indexOf('{onAddPage && <button'), 'after the Record buttons, before ＋ Add page…')
  const page = readFileSync(new URL('../src/pages/OnDemandPage.tsx', import.meta.url), 'utf8')
  const body = page.slice(page.indexOf('export function HomeAddRow'))
  assert.match(body, /pageRights\(viewer, menu\.layout, page\.id\)/, 'the page’s own rights')
  assert.match(body, /block\.noteFor\('on this page', 'ondemand\.edit'\)/)
  assert.match(body, /rowSave\(base, keyed, 'add', \{ by: me \}\)/, 'the page’s own save')
  assert.match(body, /<RowDrawer page=\{page\} row=\{draft\} isNew startEditing/)
  const modules = readFileSync(new URL('../src/appModules.ts', import.meta.url), 'utf8')
  assert.match(modules, /export const HomeAddRow = lazy\(\(\) => import\('\.\/pages\/OnDemandPage'\)/, 'loaded with the click (NFR-08)')
})

test('KB-347 (NAV-62): a page’s Home button has a background of its own — the accent with white text, in light and dark (TC-NAV-61)', () => {
  const home = readFileSync(new URL('../src/pages/HomePage.tsx', import.meta.url), 'utf8'), css = readFileSync(new URL('../src/fresh.css', import.meta.url), 'utf8')
  assert.match(home, /className="ghost home-record home-record-page"/)
  assert.match(css, /\.home-record-page\{background:var\(--accent\)!important;color:var\(--surface\)!important\}/, 'not the white text of .home-record on no background')
})
