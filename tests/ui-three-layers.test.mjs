// UI-63 (TC-UI-59): the app is reached in at most three steps — menu group → page → tab. A view of the same content is a
// switch on the panel, never a tab row under a tab. A nested row is a `ResultTabs` with a label of its own (UI-STANDARDS
// §7); the rows still left (Tool Validations' Table · Source) are listed here and may only go, never grow.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n?/g, '\n')
// Known nested rows, converted with the menu redesign: file → count. Lower it (or remove the entry) when one goes.
const known = { 'src/components/ToolValidations.tsx': 2 }

const nestedRows = () => {
  const found = {}
  for (const name of readdirSync(join(root, 'src'), { recursive: true })) {
    const file = `src/${String(name).split('\\').join('/')}`
    if (!file.endsWith('.tsx')) continue
    const n = [...read(file).matchAll(/<ResultTabs\b[^>]*?\blabel=/g)].length
    if (n) found[file] = n
  }
  return found
}

test('UI-63: no tab row is nested under a tab beyond the known rows, which may only go (TC-UI-59)', () => {
  const found = nestedRows()
  const over = Object.entries(found).filter(([file, n]) => n > (known[file] ?? 0)).map(([file, n]) => `${file}: ${n} nested tab row(s), allowed ${known[file] ?? 0}`)
  assert.deepEqual(over, [], `A view of the same content is a Segmented switch on the panel, not a tab row under a tab (UI-STANDARDS §7, UI-63).\n${over.join('\n')}`)
  const stale = Object.entries(known).filter(([file, n]) => (found[file] ?? 0) < n).map(([file, n]) => `${file}: allowed ${n}, now ${found[file] ?? 0} — lower the list in this test`)
  assert.deepEqual(stale, [], stale.join('\n'))
})

test('UI-63: UI-STANDARDS and the tabs skill state the three-layer rule (TC-UI-59)', () => {
  assert.match(read('docs/UI-STANDARDS.md'), /Three navigation layers, no more[\s\S]*menu\s+group → page → tab/)
  assert.match(read('.claude/skills/ui-tabs-filters/SKILL.md'), /At most three navigation layers/)
})
