import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { choiceFromShown, columnOptionsLabel, fitColumnChoice, sameColumnChoice, shownFromChoice } from '../src/columnOptions.ts'
import { backlogColumns, defaultBacklogColumns, normalizeBacklogColumns } from '../src/backlogView.ts'
import { readOwnView, writeOwnView } from '../src/tableViews.ts'

// UI-76: one column settings design — Column options on every table. Sources are read with CRLF as LF.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const memory = (entries = {}) => { const map = new Map(Object.entries(entries)); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), map } }
const all = backlogColumns.map((column) => column.id)

test('UI-76: the board\'s saved column list and a DataTable view open unchanged in Column options and come back the same (TC-UI-60)', () => {
  // The QMS-0025 board: what an earlier version kept (this browser, or the team default in Git) is a list of shown ids.
  for (const saved of [['id', 'title', 'state', 'assignedTo'], ['title', 'tags', 'order'], [...defaultBacklogColumns], ['state', 'title']]) {
    const choice = choiceFromShown(all, saved)
    assert.deepEqual(choice.order.slice(0, saved.length), saved, 'the shown columns first, in their order')
    assert.deepEqual([...choice.hidden].sort(), all.filter((id) => !saved.includes(id)).sort(), 'every other column hidden')
    assert.deepEqual(normalizeBacklogColumns(shownFromChoice(choice)), normalizeBacklogColumns(saved), 'written back unchanged')
  }
  // A column the board no longer has is dropped; the Title stays (always shown).
  assert.deepEqual(shownFromChoice(choiceFromShown(all, ['id', 'gone', 'title'])), ['id', 'title'])
  assert.deepEqual(fitColumnChoice(all, { order: ['id'], hidden: ['title', 'state'] }, ['title']).hidden, ['state'], 'an always-shown column is never hidden')

  // A DataTable: its own view in this browser keeps its shape; the pop-up's choice is its order and hidden columns.
  const storage = memory({ 'demand-planning-table-layout-v1:people': JSON.stringify({ order: ['b', 'a'], hidden: ['c'], widths: { a: 150 }, wrap: true }) })
  const before = storage.map.get('demand-planning-table-layout-v1:people')
  const view = readOwnView('people', storage)
  const choice = fitColumnChoice(['a', 'b', 'c', 'd'], { order: view.order, hidden: view.hidden })
  assert.deepEqual(choice, { order: ['b', 'a', 'c', 'd'], hidden: ['c'] }, 'new columns come last, shown')
  writeOwnView('people', { ...view, order: choice.order.filter((id) => view.order.includes(id)), hidden: choice.hidden }, storage)
  assert.deepEqual(JSON.parse(storage.map.get('demand-planning-table-layout-v1:people')), JSON.parse(before), 'the stored view is the same')
  assert.equal(sameColumnChoice({ order: ['a', 'b'], hidden: ['b', 'a'] }, { order: ['a', 'b'], hidden: ['a', 'b'] }), true)
  assert.equal(sameColumnChoice({ order: ['a', 'b'], hidden: [] }, { order: ['b', 'a'], hidden: [] }), false)
  assert.deepEqual(fitColumnChoice(['a', 'b'], { order: ['b', 'x', 'b'], hidden: ['x', 'a', 'a'] }), { order: ['b', 'a'], hidden: ['a'] }, 'each known column once')
})

test('UI-76: DataTable and the QMS-0025 board use the one Column options pop-up; no Columns panel or second pop-up is left (TC-UI-60)', () => {
  assert.equal(columnOptionsLabel, 'Column options')
  const pop = read('src/components/ColumnOptions.tsx')
  assert.match(pop, /export function ColumnOptions\(/)
  assert.match(pop, /export function ColumnOptionsButton\(/)
  assert.match(pop, /<Modal title=\{columnOptionsLabel\}/, 'a pop-up (UI-STANDARDS §4) titled Column options')
  assert.match(pop, /dirty=\{dirty\}/, 'a changed draft asks before it is dropped (UI-48)')
  assert.match(pop, />\{resetLabel\}<\/button><button type="button" className="ghost" onClick=\{onClose\}>Cancel<\/button><button type="button" className="primary" onClick=\{\(\) => onApply\(draft\)\}>Apply<\/button>/, 'Reset, Cancel, then Apply as the main action')
  assert.match(pop, /aria-label=\{`Move \$\{column\.label\} up`\}/)
  for (const path of ['src/components/DataTable.tsx', 'src/components/BacklogTable.tsx']) {
    const source = read(path)
    assert.match(source, /<ColumnOptions /, `${path}: the shared pop-up`)
    assert.match(source, /<ColumnOptionsButton /, `${path}: the shared button`)
    assert.doesNotMatch(source, /column-chooser|⚙ Column Options|title="Column Options"/, `${path}: no other column settings`)
  }
  for (const path of ['src/fresh.css', 'src/App.css']) assert.doesNotMatch(read(path), /\.column-chooser|\.backlog-column-(options|choice)/, `${path}: the old styles are gone`)
})

test('UI-76: UI-STANDARDS §5 and the tables skill name Column options as the one building block (TC-UI-60)', () => {
  const standard = read('docs/UI-STANDARDS.md')
  const section = /^## 5\. Tables\n([\s\S]*?)^## 6\./m.exec(standard)?.[1] ?? ''
  assert.match(section, /\*\*Column options\*\* \(2026-12-21, UI-76\)/)
  assert.match(section, /`ColumnOptions`/)
  const skill = read('.claude/skills/ui-tables/SKILL.md')
  assert.match(skill, /- `ColumnOptions` — `src\/components\/ColumnOptions\.tsx`/)
  assert.match(skill, /^description: .*Column options/m)
})
