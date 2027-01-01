import test from 'node:test'
import assert from 'node:assert/strict'
import { parseThemePreference, nextThemePreference, readThemePreference, themeStorageKey } from '../src/theme.ts'
import { formatDate, relativeTime } from '../src/format.ts'

const memory = () => { const store = new Map(); return { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), store } }
test('theme preference parses, cycles and resolves against the system setting', () => {
  assert.equal(parseThemePreference('dark'), 'dark'); assert.equal(parseThemePreference('purple'), 'system'); assert.equal(parseThemePreference(null), 'system')
  assert.equal(nextThemePreference('system'), 'light'); assert.equal(nextThemePreference('light'), 'dark'); assert.equal(nextThemePreference('dark'), 'system')
})
test('?theme= applies once and is remembered; otherwise the stored preference is used', () => {
  const storage = memory()
  assert.equal(readThemePreference('?theme=dark', storage), 'dark'); assert.equal(storage.store.get(themeStorageKey), 'dark')
  assert.equal(readThemePreference('', storage), 'dark')
  assert.equal(readThemePreference('?theme=nonsense', storage), 'system')
  assert.equal(readThemePreference('', { getItem: () => { throw new Error('blocked') }, setItem: () => {} }), 'system')
})
test('relative freshness labels', () => {
  const now = new Date('2026-10-16T22:00:00Z')
  assert.equal(relativeTime(undefined, now), '—'); assert.equal(relativeTime('nope', now, 'never'), 'never')
  assert.equal(relativeTime('2026-10-16T21:59:40Z', now), 'just now'); assert.equal(relativeTime('2026-10-16T21:58:50Z', now), '1 min ago')
  assert.equal(relativeTime('2026-10-16T22:00:20Z', now), 'just now'); assert.equal(relativeTime('2026-10-18T22:00:00Z', now), formatDate('2026-10-18T22:00:00Z'), 'a time to come is shown as it is')
  assert.equal(relativeTime('2026-10-16T21:35:00Z', now), '25 min ago'); assert.equal(relativeTime('2026-10-16T19:00:00Z', now), '3 h ago')
  assert.equal(relativeTime('2026-10-15T21:00:00Z', now), '1 day ago'); assert.equal(relativeTime('2026-10-13T21:00:00Z', now), '3 days ago')
  assert.equal(relativeTime('2026-09-01T21:00:00Z', now), formatDate('2026-09-01T21:00:00Z'), 'beyond a week the date in the team format (UI-81)')
})

// ACT-33 (product owner, 3 Dec 2026: "a different colour … contrast and grouped", not the dark theme): Time Writing's
// "Leave and holidays" divider and its leave and holiday rows share one highlight token of the palette, as one block with a
// coloured edge; no colour of its own, and no opposite-theme classes left in the token blocks.
test('TC-ACT-28: the leave and holidays block takes its own colour tokens, tokens only, a rounded outline on all sides, teal and lighter than the page in the dark theme (ACT-33, ACT-35, ACT-36)', async () => {
  const { readFileSync } = await import('node:fs')
  const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  const index = read('index.css'), app = read('App.css'), fresh = read('fresh.css'), page = read('pages/MyActivitiesPage.tsx')
  // The token exists in the light block and in both dark blocks.
  assert.equal(index.match(/--hl-purple-bg:#[0-9a-f]{6}/g)?.length, 3)
  assert.equal(index.match(/--hl-purple-line:#[0-9a-f]{6}/g)?.length, 3)
  const section = fresh.split('\n').filter((line) => line.includes('act-absence')).join('\n')
  // ACT-36: the block's own teal tokens — the light value, and the same lighter value in both dark blocks.
  assert.deepEqual(index.match(/--act-leave-bg:#[0-9a-f]{6}/g), ['--act-leave-bg:#d5f2ee', '--act-leave-bg:#114440', '--act-leave-bg:#114440'])
  assert.deepEqual(index.match(/--act-leave-line:#[0-9a-f]{6}/g), ['--act-leave-line:#0d9488', '--act-leave-line:#2dd4bf', '--act-leave-line:#2dd4bf'])
  assert.match(section, /\.act-table tr\.act-absence td\{background:var\(--act-leave-bg\)/, 'one background for the divider and every absence row')
  // ACT-35: one 2 px outline in the line token on all four sides, with rounded corners.
  assert.match(section, /tr\.act-absence\{[^}]*--act-edge:var\(--act-leave-line\)/, 'the outline takes the line token')
  assert.match(section, /tr\.act-absence td:first-child\{box-shadow:inset 2px 0 0 var\(--act-edge\)\}/, 'the left edge down the block')
  assert.match(section, /tr\.act-absence td:last-child\{box-shadow:inset -2px 0 0 var\(--act-edge\)\}/, 'the right edge down the block')
  assert.match(section, /tr\.act-absence\.act-absence-head td\{[^}]*inset 0 2px 0 var\(--act-edge\);border-radius:var\(--act-round\) var\(--act-round\) 0 0\}/, 'the divider heads the block, its top corners rounded')
  assert.match(section, /tr\.act-absence:last-child td:first-child\{[^}]*border-bottom-left-radius:var\(--act-round\)\}/, 'the bottom corners rounded')
  assert.match(fresh, /\.data-table\.act-table table\{border-collapse:separate;border-spacing:0\}/, 'separate cells so the corners can be rounded')
  assert.doesNotMatch(section, /#[0-9a-fA-F]{3,8}\b|rgb\(/, 'tokens only')
  // The opposite theme is gone: no theme classes on the token blocks, none on the rows.
  for (const text of [index, app, fresh, page]) assert.doesNotMatch(text, /theme-light|theme-dark|oppositeThemeClass/)
})
