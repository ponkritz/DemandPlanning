import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const bar = read('components/FilterBar.tsx'), css = read('fresh.css')

test('UI-49: the filter row — one line, More filters only when something does not fit, Reset filters kept, the fold remembered per row (TC-UI-44)', () => {
  assert.match(bar, /const storeKey = 'demand-planning-filter-bars-v1'/, 'one remembered map, per row id')
  assert.match(bar, /hidden=\{!more && hiddenCount === 0\}/, 'More filters only when something is hidden')
  assert.match(bar, /`▾ More filters \(\$\{hiddenCount\}\)`/)
  assert.match(bar, /textContent\?\.trim\(\) === 'Reset filters'/, 'Reset filters is never hidden')
  assert.match(bar, /`▸ Filters\$\{inUse \? ` · \$\{inUse\} in use` : ''\}`/, 'the folded row says how many are in use')
  assert.match(bar, /data-guard="off"/, 'a filter changed in a pop-up is no unsaved change (UI-48)')
  assert.match(css, /\.filter-bar \[data-filter-hidden\]\{display:none!important\}/, 'a filter is hidden whole, never clipped')
  assert.doesNotMatch(css.slice(css.indexOf('/* UI-49')), /overflow:hidden/, 'the row never clips (a filter\'s list stays whole)')
  assert.match(css, /:where\(\.filter-bar,\.pir-filters,/, 'the controls of the row are --control-height (UI-43)')
})

test('UI-49: every table\'s filters and the dashboard filter rows use the one FilterBar (TC-UI-44)', () => {
  assert.match(read('components/DataTable.tsx'), /\{toolbar \? <FilterBar id=\{`table:\$\{id\}`\}>/)
  for (const path of ['pages/DashboardPage.tsx', 'pages/CustomDashboardPage.tsx', 'pages/MyDashboardPage.tsx', 'components/BuiltinInsights.tsx', 'pages/OnDemandInsights.tsx', 'components/AzureWorkItemTree.tsx']) {
    const source = read(path)
    assert.match(source, /<FilterBar id=/, path)
    assert.doesNotMatch(source, /<div className="dash-filters[^"]*" role="group"/, `${path}: no hand-built filter row`)
  }
  assert.match(read('components/MultiSelect.tsx'), /data-filter-active=\{chosen\.length > 0 \? 'true' : undefined\}/, 'a MultiSelect with a choice counts as in use')
})
