import test from 'node:test'
import assert from 'node:assert/strict'
import { formatHours, formatPercent, formatDate, formatDateTime, monthName, todayIso } from '../src/format.ts'
import { navKeyOf, pages, pageGroups, pageMeta, readCollapsedNav } from '../src/pages/registry.ts'

test('formatHours renders missing values as a dash and rounds to two decimals', () => {
  assert.equal(formatHours(null), '—'); assert.equal(formatHours(undefined), '—')
  assert.equal(formatHours(0), '0'); assert.equal(formatHours(8.125), '8.13'); assert.equal(formatHours(1234.5), (1234.5).toLocaleString())
})
test('formatPercent and formatDate keep dashes for missing data', () => {
  assert.equal(formatPercent(null), '—'); assert.equal(formatPercent(87.456), '87.5%'); assert.equal(formatPercent(50, 0), '50%')
  assert.equal(formatDate(undefined), '—'); assert.equal(formatDate(undefined, 'No target date'), 'No target date'); { const india = formatDate('2026-09-30T20:00:00Z', '—', 'Asia/Kolkata'), ny = formatDate('2026-09-30T20:00:00Z', '—', 'America/New_York'); assert.ok(india.includes('October') && /\b1\b/.test(india), india); assert.ok(ny.includes('September') && /\b30\b/.test(ny), ny) }
  assert.ok(formatDate('2026-10-31').includes('October') && formatDate('2026-10-31').includes('31'), 'a plain date stays that calendar date')
})
test('formatDateTime falls back on empty or unparsable input', () => {
  assert.equal(formatDateTime(undefined, 'Confirmed this session'), 'Confirmed this session'); assert.equal(formatDateTime('not a date'), '—')
  // In the viewer's time zone, with the zone named: the same instant reads differently per zone.
  { const india = formatDateTime('2026-10-16T21:00:00Z', '—', 'Asia/Kolkata'); assert.ok(/\b17\b/.test(india) && india.includes('Oct') && india.includes('02:30'), india) }
  { const ny = formatDateTime('2026-10-16T21:00:00Z', '—', 'America/New_York'); assert.ok(/\b16\b/.test(ny) && ny.includes('05:00'), ny) }
  assert.match(formatDateTime('2026-10-16T21:00:00Z', '—', 'UTC'), /UTC/)
  assert.equal(todayIso(new Date('2026-10-16T21:00:00Z'), 'Asia/Kolkata'), '2026-10-17')
  assert.equal(todayIso(new Date('2026-10-16T21:00:00Z'), 'America/New_York'), '2026-10-16')
})
test('monthName and todayIso use the month key format the app stores', () => {
  assert.equal(monthName('2026-10'), 'October 2026'); assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/)
})
test('page registry has unique ids, known groups and header text for every page', () => {
  assert.equal(new Set(pages.map((page) => page.id)).size, pages.length)
  for (const page of pages) { assert.ok(pageGroups.includes(page.group) || (['home', 'board'].includes(page.id) && page.group === 'Home'), page.id); assert.ok(page.label.trim() && page.detail.trim(), page.id) }
  assert.equal(pageMeta('overview').label, 'Team overview')
  assert.deepEqual(pages.filter((page) => page.usesMonth).map((page) => page.id), ['teamcapacity', 'pulse', 'mydash', 'activities', 'windchill', 'snapshots', 'admin'])
  assert.deepEqual(pages.filter((page) => page.group === 'Data Insights').map((page) => page.id), ['teamcapacity', 'overview', 'pulse', 'pireview', 'risks', 'improvements', 'initiatives', 'kpitracker'], 'REC-01: Risks, Improvements and AI Initiatives right after PI Review (and PRT-01: the preview PI Review Testing between them)')
  assert.deepEqual(pages.filter((page) => page.group === 'My Work').map((page) => page.label), ['My dashboard', 'Time Writing', 'My Tasks [Board]', 'Sprint check', 'My PI Review'], 'NAV-58: My dashboard leads My Work; QMS-0025 is under Home')
})
test('NAV-53, NAV-58: QMS-0025 under Home (in no group), My dashboard in My Work, Backlog Health sits before Documentation in Data & governance, I&D Board holds no page and its remembered collapsed state is forgotten (TC-NAV-53, TC-NAV-58)', () => {
  assert.equal(pageMeta('board').group, 'Home', 'NAV-58: the Time Writing backlog sits under Home, in no group')
  assert.ok(!pageGroups.includes('Home'))
  assert.equal(pageMeta('mydash').group, 'My Work', 'NAV-58: My dashboard is in My Work')
  assert.equal(pageMeta('health').group, 'Data & governance')
  assert.deepEqual(pages.filter((page) => page.group === 'Data & governance').map((page) => page.id), ['snapshots', 'health', 'docs'], 'Backlog Health right before Documentation')
  assert.deepEqual(pages.filter((page) => page.group === 'I&D Board'), [], 'no built-in page in I&D Board')
  assert.ok(pageGroups.includes('I&D Board'), 'the group stays for the pages added to it (PGB-02)')
  // The collapsed state: I&D Board's old key and the old Release Details sub-lists are dropped; the others are kept, once each.
  assert.deepEqual(readCollapsedNav(JSON.stringify(['My Work', 'I&D Board', 'release:ads', 'release:windchill', 'Data & governance', 'My Work', 3])), ['My Work', 'Data & governance'])
  assert.deepEqual(readCollapsedNav(null), [])
  assert.deepEqual(readCollapsedNav('not json'), [])
  assert.deepEqual(readCollapsedNav('{"a":1}'), [])
  assert.equal(navKeyOf('I&D Board'), 'group:i-d-board', 'a heading I&D Board shown again for added pages has a key of its own')
  assert.equal(navKeyOf('My Work'), 'My Work')
})

test('NAV-58: the sidebar headings in sentence case with the area square, plain tile links and the coloured record buttons (TC-NAV-58)', async () => {
  const { readFileSync } = await import('node:fs')
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
  const sidebar = read('src/AppSidebar.tsx'), home = read('src/pages/HomePage.tsx'), tiles = read('src/appHomeTiles.ts'), css = read('src/fresh.css')
  // The headings: sentence case (no toUpperCase), "Admin" for Settings, each with the square of its area.
  assert.ok(!/group\.toUpperCase\(\)/.test(sidebar) && !/>ADMIN</.test(sidebar) && !/>PINNED</.test(sidebar))
  assert.match(sidebar, /'Data Insights': 'Data insights', 'My Work': 'My work', 'I&D Board': 'I&D board'/); assert.match(sidebar, /const sentenceCase = \(group: string\) => builtInHeadings\[group\] \?\? group/)
  assert.match(sidebar, /nav-group-dot nav-group-dot-\$\{groupTone\(group\)\}/)
  // QMS-0025: the backlog's Views right under Home, outside every group.
  assert.match(sidebar, /nav-section nav-home[^\n]*access\.sees\('board'\)[^\n]*views\.filter\(\(entry\) => !entry\.readOnly\)/)
  // Home: My dashboard in the My Work tile, a QMS-0025 tile of its own, the buttons without "Record" but with their full name.
  // PGB-45: the My Work tile lists its group's pages in the menu's order (My dashboard first unless moved).
  assert.match(tiles, /tileOf\(\{ key: 'mywork'[^\n]*links: \[\.\.\.groupLinks\('my-work'\)/)
  assert.ok(!/tileOf\(\{ key: 'mydash'/.test(tiles))
  assert.match(tiles, /tileOf\(\{ key: 'qms', title: timeWriting\.name/)
  assert.match(home, /aria-label=\{record\.label\} onClick=\{record\.onClick\}>\{record\.label\.replace\(\/\^Record \/, ''\)\}/)
  assert.match(home, /home-record home-record-\$\{record\.key\}/)
  // The look: a flat sidebar, tile links without pill or underline, red / green / multi-colour buttons.
  assert.match(css, /\.sidebar\{background:var\(--brand\)!important\}/)
  assert.match(css, /\.home-link\{background:none!important;border:0!important/)
  assert.match(css, /\.home-link:hover,\.home-link:focus-visible\{[^}]*text-decoration:none!important/)
  assert.match(css, /\.home-record-risk\{background:#dc2626/)
  assert.match(css, /\.home-record-improvement\{background:#16a34a/)
  assert.match(css, /\.home-record-initiative\{background:linear-gradient\(90deg,/)
})
