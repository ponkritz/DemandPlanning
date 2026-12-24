import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { isPageFilter, pageMemory, remembersPages, saveVisitFilter, setRemembersPages, visitFilters } from '../src/pageMemory.ts'

const memory = () => { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value) }, removeItem: (key) => { map.delete(key) } } }

test('UI-87: tabs and filters are remembered in the browser, or for the visit only when switched off (TC-UI-72)', () => {
  const had = { local: globalThis.localStorage, session: globalThis.sessionStorage }
  globalThis.localStorage = memory(); globalThis.sessionStorage = memory()
  try {
    assert.equal(remembersPages(), true, 'on by default')
    pageMemory.setItem('tab', 'last')
    assert.equal(localStorage.getItem('tab'), 'last')
    setRemembersPages(false)
    assert.equal(pageMemory.getItem('tab'), null, 'off: the first tab')
    pageMemory.setItem('tab', 'visit')
    assert.deepEqual([pageMemory.getItem('tab'), localStorage.getItem('tab')], ['visit', 'last'])
    saveVisitFilter('pulse', { kind: 'year' })
    assert.deepEqual(visitFilters(), { pulse: { kind: 'year' } })
    sessionStorage.setItem('demand-planning-visit-filters-v1', '[1]')
    assert.deepEqual(visitFilters(), {}, 'another shape is ignored')
    setRemembersPages(true)
    assert.equal(pageMemory.getItem('tab'), 'last', 'on again: the choice from before')
  } finally { globalThis.localStorage = had.local; globalThis.sessionStorage = had.session }
})

test('UI-87: only filters and periods follow the switch, never what a person made; no page remembers its tab on its own (TC-UI-72)', () => {
  for (const entry of ['dashboard', 'pulse', 'pulse-compare', 'people-filters', 'dashboard-page:od-a', 'insights-page:od-a']) assert.equal(isPageFilter(entry), true, entry)
  for (const entry of ['my-dashboard', 'chart-size:x', 'data-mode:od-a']) assert.equal(isPageFilter(entry), false, entry)
  const walk = (dir) => readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(`${dir}${entry.name}/`) : /\.tsx?$/.test(entry.name) ? [`${dir}${entry.name}`] : [])
  for (const file of walk('../src/')) assert.doesNotMatch(readFileSync(new URL(file, import.meta.url), 'utf8'), /(local|session)Storage\.(get|set)Item\((tabKey|docKey|piKey|settingsTabKey|settingsSectionKey|'demand-planning-[a-z-]*tab-v1')/, file)
})
