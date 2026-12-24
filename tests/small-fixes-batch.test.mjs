// The small fixes batch: the solid orange page ⚙ (SET-57), the sample Tool Owner (SMP-07), the Table · Source switch of
// Tool Validations (TVL-76), the divider of Setup per Epic (CON-163) and the menu order tables (PGB-48, KB-363).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actions, areas, sampleOwnerRights } from '../src/access.ts'
import { clampSplit, readSplit, splitByKey, splitKey, splitMax, splitMin, writeSplit } from '../src/splitWidth.ts'
import { inOtherOrder, sortRows } from '../src/menuTableSort.ts'
import { setSampleGitGuard } from '../src/viewAs.ts'
import { deleteFileAt, writeTextFile } from '../src/gitStorage.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n?/g, '\n')

test('SET-57: the page ⚙ is solid orange from the settings-icon tokens, no colour of its own (TC-SET-44)', () => {
  const css = read('src/fresh.css')
  const rule = css.match(/\.ghost\.settings-gear\.page-settings-gear:not\(:disabled\)\{([^}]*)\}/)
  assert.ok(rule, 'a rule for the page ⚙')
  assert.match(rule[1], /background:var\(--settings-icon\)/)
  assert.match(rule[1], /color:var\(--surface\)/)
  assert.doesNotMatch(rule[1], /#[0-9a-f]{3,8}/i, 'tokens only')
  assert.match(css, /\.ghost\.settings-gear\.page-settings-gear:not\(:disabled\):hover[^{]*\{[^}]*background:var\(--settings-icon-hover\)/)
  assert.match(read('src/components/PageSettings.tsx'), /className="ghost settings-gear pir-setup-gear page-settings-gear"/)
  assert.match(read('docs/UI-STANDARDS.md'), /page ⚙[^\n]*solid orange|solid orange[^\n]*page ⚙/)
  assert.match(read('.claude/skills/ui-buttons/SKILL.md'), /solid orange/)
})

test('SMP-07: the sample user is a Tool Owner with every menu area and action; Azure DevOps and Git stay guarded (TC-SMP-03)', () => {
  const rights = sampleOwnerRights()
  assert.deepEqual(rights.roles, ['Tool Owner'])
  assert.equal(rights.restricted, true)
  for (const area of areas) assert.ok(rights.areas.has(area.key), area.key)
  for (const action of actions) assert.ok(rights.actions.has(action.key), action.key)
  const access = read('src/useAccess.ts')
  assert.match(access, /const sampleOwner = azure\.isSample && !current\.policy/, 'only without a roles file in force')
  assert.match(access, /sampleOwner \? sampleOwnerRights\(\) : rightsFor/)
  // Local only: the page and the menu layout are kept here, never written to Git, while the sample is loaded.
  assert.match(read('src/useOnDemand.ts'), /if \(git\.isSample\) \{ keepHere\(page\)/)
  assert.match(read('src/useMenuLayout.ts'), /if \(git\.isSample\) \{ setState/)
  assert.match(read('src/azureClient.ts'), /guardSampleWrites/)
})

test('TVL-76: Table · Source of a source tab is a Segmented switch, not a nested tab row (TC-TVL-76)', () => {
  const source = read('src/components/ToolValidations.tsx') + read('src/components/ToolValidationsSources.tsx')
  assert.equal([...source.matchAll(/<ResultTabs\b[^>]*?\blabel=/g)].length, 0, 'no nested ResultTabs row is left')
  // TVL-88: the first view's name is given by the tab (Table, or Preview before merge for a Tool List source).
  assert.match(source, /<Segmented label="Views of this source"/)
  assert.match(source, /first = 'Table'/)
})

test('CON-163: the Epic list width is clamped, moved by the keys and kept in local storage with try/catch (TC-CON-163)', () => {
  assert.equal(clampSplit(10), splitMin)
  assert.equal(clampSplit(9999), splitMax)
  assert.equal(splitByKey(300, 'ArrowRight'), 316)
  assert.equal(splitByKey(300, 'ArrowLeft', true), 236)
  assert.equal(splitByKey(300, 'Home'), splitMin)
  assert.equal(splitByKey(300, 'End'), splitMax)
  assert.equal(splitByKey(300, 'a'), null)
  const box = new Map()
  const storage = { getItem: (key) => box.get(key) ?? null, setItem: (key, value) => box.set(key, value), removeItem: (key) => box.delete(key) }
  assert.equal(readSplit(storage), null)
  writeSplit(350, storage); assert.equal(box.get(splitKey), '350'); assert.equal(readSplit(storage), 350)
  writeSplit(null, storage); assert.equal(readSplit(storage), null)
  const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }
  assert.equal(readSplit(broken), null)
  assert.doesNotThrow(() => writeSplit(300, broken))
  const editor = read('src/components/EpicFeatureEditor.tsx')
  assert.match(editor, /role="separator" aria-orientation="vertical"[^>]*aria-valuenow=\{now\}[^>]*tabIndex=\{0\}/)
})

test('PGB-48: sorted by Order ascending is the menu order; another sort is named and rows are sorted here (TC-PGB-39, KB-363)', () => {
  assert.equal(inOtherOrder(null, 'pg-order'), false)
  assert.equal(inOtherOrder({ id: 'pg-order', desc: false }, 'pg-order'), false, 'Order ascending keeps ↑ ↓ working')
  assert.equal(inOtherOrder({ id: 'pg-order', desc: true }, 'pg-order'), true)
  assert.equal(inOtherOrder({ id: 'pg-name', desc: false }, 'pg-order'), true)
  const rows = [{ n: 'b', o: 1 }, { n: 'a', o: 2 }]
  const columns = [{ id: 'name', value: (row) => row.n }, { id: 'order', value: (row) => row.o }]
  assert.deepEqual(sortRows(rows, columns, null), rows)
  assert.deepEqual(sortRows(rows, columns, { id: 'name', desc: false }).map((row) => row.n), ['a', 'b'])
  assert.deepEqual(sortRows(rows, columns, { id: 'order', desc: true }).map((row) => row.o), [2, 1])
  const page = read('src/pages/PagesMenuPage.tsx')
  assert.match(page, /sort=\{groupSort\} onSort=\{setGroupSort\}/, 'the Menu groups sort is held by the page (never remembered)')
  assert.match(page, /sort=\{pageSort\} onSort=\{setPageSort\}/, 'the Pages sort is held by the page (never remembered)')
  assert.match(page, /Sort by Order<\/button>/, 'a visible way back to the menu order')
})

test('SMP-07: while the sample is loaded every Git write is refused before anything is sent (TC-SMP-03, SM-833)', async () => {
  const calls = []
  const fetchImpl = async (...args) => { calls.push(args); return new Response('{}', { status: 200 }) }
  const config = { owner: 'example', repo: 'storage', branch: 'main', path: 'menu-layout.json' }
  setSampleGitGuard(true)
  try {
    await assert.rejects(writeTextFile(config, 'token', '{}', null, 'x', fetchImpl), /Synthetic sample data is loaded/)
    await assert.rejects(deleteFileAt(config, 'token', 'sha', 'x', fetchImpl), /Synthetic sample data is loaded/)
    assert.equal(calls.length, 0, 'nothing sent')
  } finally { setSampleGitGuard(false) }
  assert.match(read('src/useGitStorage.ts'), /setSampleGitGuard\(isSample\)/)
  assert.doesNotMatch(read('src/pages/PagesMenuPage.tsx'), /groupsGrouped|groupable: false/, 'PGB-48: Group by (UI-61) stays and does not stop ↑ ↓')
})
