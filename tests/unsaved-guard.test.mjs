import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const ui = readFileSync(new URL('../src/components/ui.tsx', import.meta.url), 'utf8')
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('UI-48: Modal and Drawer ask before unsaved changes are lost; searches, a table\'s filters and data-guard=off are not changes (TC-UI-43)', () => {
  assert.match(ui, /export function useUnsavedGuard/)
  assert.match(ui, /target\.type === 'search'/)
  assert.match(ui, /\[data-guard="off"\], \.data-table-toolbar, \.data-table-group-bar, \.data-table-filters, \.column-options/)
  assert.match(ui, /event\.isTrusted/, 'only the person\'s own input counts')
  assert.match(ui, /useUnsavedGuard\(dialog, guard && !blocking && \(form \|\| dirty !== undefined\), dirty\)/, 'Modal: pop-ups with input, never a blocking one')
  assert.match(ui, /useUnsavedGuard\(panel, guard, dirty\)/, 'Drawer')
  assert.match(ui, /onClick=\{attempt\} aria-label="Close">×/, '× asks')
  assert.match(ui, /title="Discard your changes\?"/)
  assert.match(ui, /autoFocus onClick=\{onKeep\}>Keep editing<\/button><button type="button" className="danger-button" onClick=\{onDiscard\}>Discard changes/, 'Keep editing first, Discard changes last')
})

test('UI-48: the pop-ups with their own question keep it, and no page builds a second Discard your changes? (TC-UI-43)', () => {
  for (const path of ['components/RecordDialog.tsx', 'components/PeoplePanel.tsx', 'pages/OnDemandRowDrawer.tsx', 'components/PiMeetingDeck.tsx', 'components/PageSettings.tsx']) assert.match(read(path), /guard=\{false\}/, path)
  const own = ['components/ui.tsx', 'components/PeoplePanel.tsx', 'pages/OnDemandRowDrawer.tsx']
  const files = [...readdirSync(new URL('../src/components', import.meta.url)).map((name) => `components/${name}`), ...readdirSync(new URL('../src/pages', import.meta.url)).map((name) => `pages/${name}`)].filter((name) => name.endsWith('.tsx') && !own.includes(name))
  for (const path of files) assert.doesNotMatch(read(path), /title="Discard your changes\?"/, `${path}: use the built-in question`)
})
