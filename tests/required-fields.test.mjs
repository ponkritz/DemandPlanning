// UI-41 (UI-STANDARDS §3 Required fields, approved by the product owner on 2026-12-12; TC-UI-37): every required field's
// label ends with the red * (RequiredMark), a form with a required field shows "* Required" once (RequiredLegend), nothing
// says "(optional)" or "— required", a required control is tinted until it has a value and, left empty after the person
// used it, has a red border and its short reason — with the colour tokens only. A scan of src/: the browser check is the
// E2E required-fields.e2e.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n')
const sources = []
const walk = (dir) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else if (path.endsWith('.tsx')) sources.push(relative(root, path).replaceAll('\\', '/')) } }
walk(join(root, 'src'))
// The code without its comments (a comment may name the words this test forbids in a label).
const code = (path) => read(path).split('\n').filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join('\n').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

test('UI-41: RequiredMark is the red * hidden from screen readers, RequiredLegend the "* Required" line (TC-UI-37)', () => {
  const ui = read('src/components/ui.tsx')
  assert.match(ui, /export function RequiredMark\(\) \{\n {2}return <span className="required-mark" aria-hidden="true" \/>/)
  assert.match(ui, /export function RequiredLegend\(\) \{\n {2}return <p className="required-legend"><span className="required-legend-mark" aria-hidden="true">\*<\/span> Required<\/p>/)
  const css = read('src/fresh.css')
  // The * is generated content without alternative text: never part of the field's accessible name or label text.
  assert.match(css, /\.required-mark\{color:var\(--danger-text\)\}\.required-mark::before\{content:"\\a0\*" \/ ""\}/)
  assert.match(css, /\.required-legend-mark\{color:var\(--danger-text\)\}/)
})

test('UI-41: a required control is tinted until filled (not when disabled or read-only) and red with its reason once left empty — tokens only (TC-UI-37)', () => {
  const css = read('src/fresh.css')
  const control = ':is(input:not([type="radio"],[type="checkbox"]),select,textarea)[required]'
  assert.ok(css.includes(`${control}:invalid:not(:disabled,[readonly]){background:var(--required-soft)}`), 'the tint until the control has a value')
  assert.ok(css.includes(`${control}:user-invalid{border-color:var(--danger)}`), 'the red border once left empty')
  assert.ok(css.includes(`label:has(> ${control}:user-invalid)::after{content:"Required: fill this in.";`), 'its short reason under the field')
  const rules = css.split('\n').filter((line) => /required/.test(line) && line.includes('{'))
  for (const rule of rules) assert.doesNotMatch(rule, /#[0-9a-f]{3,8}\b|rgb\(/i, `tokens only: ${rule.slice(0, 80)}`)
  // --required-soft in the light block and both dark blocks of src/index.css.
  const tokens = read('src/index.css')
  assert.deepEqual([...tokens.matchAll(/--required-soft:(#[0-9a-f]{6});/g)].map(([, value]) => value), ['#fff7e0', '#2b2410', '#2b2410'])
})

test('UI-41: no label says "(optional)" or "— required" — a field without * is optional (TC-UI-37)', () => {
  const found = []
  for (const path of sources) {
    const text = code(path)
    for (const match of text.matchAll(/.{0,40}(\(optional[),]|— required['<]|' \(required\)').{0,20}/g)) found.push(`${path}: ${match[0].trim()}`)
  }
  assert.deepEqual(found, [], 'no "(optional)" / "— required" on a label')
  // The field mapping of Tool Validations (its labels are shown as field labels).
  const mapping = /export const mappingFields[^\n]*\n([\s\S]*?)\n\]/.exec(read('src/toolValidations.ts'))?.[1] ?? ''
  assert.ok(mapping.length > 0)
  assert.doesNotMatch(mapping, /\(optional\)/)
})

test('UI-41: every label with a required control carries the * on the line of its text (TC-UI-37)', () => {
  const found = []
  for (const path of sources) {
    const text = code(path)
    // A label whose own text is followed directly by a required control: the * is missing.
    for (const match of text.matchAll(/<label(?: [^>]*)?>([A-Za-z][^<{]*)<(input|select|textarea|SearchSelect|PersonPicker)\b[^>]*?\s(required(?=[\s/>])|required=\{(?!false)|aria-required=)/g)) found.push(`${path}: <label>${match[1]}<${match[2]} … required> without RequiredMark`)
    // The * straight after a label's text: it must be in the label's field-label span (else it is a line of its own).
    for (const match of text.matchAll(/<label(?: [^>]*)?>([^<]*)<RequiredMark/g)) found.push(`${path}: <label>${match[1]}<RequiredMark /> outside a field-label span`)
  }
  assert.deepEqual(found, [])
})

test('UI-41: a form with a required field shows the "* Required" legend (TC-UI-37)', () => {
  // The parts of a form (their legend is in the form that holds them): the field list, the pickers, the narrative and
  // the query fields, and the building blocks themselves.
  const parts = new Map([
    ['src/components/ui.tsx', []],
    ['src/components/MultiSelect.tsx', []],
    ['src/components/ColumnListEditor.tsx', ['src/pages/OnDemandColumnsDialog.tsx', 'src/components/PiFormSetupPanel.tsx']],
    ['src/components/FormulaField.tsx', ['src/pages/OnDemandColumnsDialog.tsx', 'src/components/FormulaColumns.tsx']],
    ['src/components/NarrativeFields.tsx', ['src/components/DashboardBlocks.tsx', 'src/pages/OnDemandInsights.tsx']],
    ['src/components/SimpleTable.tsx', ['src/components/DashboardBlocks.tsx', 'src/pages/OnDemandInsights.tsx']],
    ['src/useAzureQueryPicker.tsx', ['src/components/AzureQueryDialogs.tsx', 'src/useTableQueryPicker.tsx']],
    ['src/useTableQueryPicker.tsx', ['src/pages/QueryTablePage.tsx', 'src/components/PageDialogs.tsx', 'src/components/PageTabs.tsx', 'src/components/ToolValidations.tsx']],
  ])
  const legend = (path) => /<RequiredLegend \/>/.test(read(path))
  const marked = sources.filter((path) => /<RequiredMark \/>/.test(read(path)))
  assert.ok(marked.length >= 40, `the forms are marked (${marked.length} files)`)
  for (const path of marked) {
    if (parts.has(path)) { for (const form of parts.get(path)) if (form.endsWith('.tsx') && !parts.has(form)) assert.ok(legend(form), `${form} (holding ${path}) shows the legend`); continue }
    assert.ok(legend(path), `${path} marks a required field and shows the legend`)
  }
  // The legend is shown once per form: never twice in a row.
  for (const path of sources) assert.doesNotMatch(read(path), /<RequiredLegend \/>\s*<RequiredLegend \/>/, path)
})
