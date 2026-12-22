// UI-83 (TC-UI-67): a table's own actions (＋ Add row, ＋ New template, imports, bulk edits) sit with its actions on the
// right (DataTable `actions`), never on its filter line (`toolbar`, the FilterBar that folds with ▸ Filters). This guard
// reads every <DataTable …> in src, takes its `toolbar={…}` (with balanced braces), follows a name it is given
// (`toolbar={toolbar}`, `{actions}` inside it) to its `const` in the same file, and fails on a button whose label
// starts with ＋, + or Add.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n?/g, '\n')

// The text from an opening { to its matching }. Quotes are not skipped: an apostrophe in JSX text is no string, and a
// brace inside a string is rare enough here (a template literal's ${…} is balanced anyway).
export function balanced(source, open) {
  let depth = 0
  for (let at = open; at < source.length; at++) {
    if (source[at] === '{') depth++
    else if (source[at] === '}' && --depth === 0) return source.slice(open + 1, at)
  }
  return source.slice(open + 1)
}

// The value of `const name = …` in the file, up to the end of its statement (a line that starts a new one).
function constant(source, name) {
  const found = new RegExp(`\\bconst ${name}\\s*=\\s*`).exec(source)
  if (!found) return ''
  const rest = source.slice(found.index + found[0].length)
  const end = rest.search(/\n {0,4}(?:const|let|function|return|if|useEffect)\b/)
  return end < 0 ? rest : rest.slice(0, end)
}

// The toolbar of each DataTable of a source text, with the names it uses filled in from the same file.
export function toolbars(source) {
  const out = []
  for (const table of source.matchAll(/<DataTable\b/g)) {
    // Walk the tag's own props: a `toolbar={` at the tag's depth, until the tag closes (`>` outside every brace).
    let at = table.index + '<DataTable'.length, start = -1
    while (at < source.length) {
      const char = source[at]
      if (char === '{') { at += balanced(source, at).length + 2; continue }
      if (char === '"') { at = source.indexOf(char, at + 1) + 1; continue }
      if (char === '>') break
      if (source.startsWith('toolbar={', at) && /\s/.test(source[at - 1])) { start = at + 'toolbar='.length; break }
      at++
    }
    if (start < 0) continue
    let body = balanced(source, start)
    const seen = new Set()
    for (let round = 0; round < 3; round++) {
      // A name that is the whole toolbar, a JSX child ({actions}) or a branch (a ? b : c, a && b).
      const names = [...body.matchAll(/^\s*([a-zA-Z_]\w*)\s*$|\{\s*([a-zA-Z_]\w*)\s*\}|(?:&&|\?|:)\s*([a-zA-Z_]\w*)\s*(?=$|[}:)])/gm)].map((match) => match[1] ?? match[2] ?? match[3]).filter((name) => !seen.has(name))
      for (const name of names) { seen.add(name); const value = constant(source, name); if (value) body += `\n${value}` }
    }
    out.push(body)
  }
  return out
}

// The end of a JSX tag that starts at `at` (just after the `>` outside every brace and attribute string).
function tagEnd(source, at) {
  while (at < source.length) {
    const char = source[at]
    if (char === '{') { at += balanced(source, at).length + 2; continue }
    if (char === '"') { at = source.indexOf(char, at + 1) + 1; continue }
    if (char === '>') return at + 1
    at++
  }
  return at
}

// The labels of the buttons of a piece of JSX that start with ＋, + or Add (after an optional {expression}).
export const addButtons = (jsx) => [...jsx.matchAll(/<button\b/g)].map((button) => {
  const label = jsx.slice(tagEnd(jsx, button.index + 7)).replace(/^\s*(?:\{[^}]*\}\s*)?/, '')
  return /^(?:[＋+]|Add\b)[^<{]*/.exec(label)?.[0].trim()
}).filter(Boolean)

test('UI-83: no DataTable has a ＋ / Add button among its filters (toolbar) — it goes in actions (TC-UI-67)', () => {
  const found = []
  for (const name of readdirSync(join(root, 'src'), { recursive: true })) {
    const file = `src/${String(name).split('\\').join('/')}`
    if (!file.endsWith('.tsx')) continue
    const source = read(file)
    for (const bar of toolbars(source)) for (const label of addButtons(bar)) found.push(`${file}: “${label}” in toolbar`)
  }
  assert.deepEqual(found, [], `A button that acts on the whole table goes in DataTable's actions, on the right with Columns / Export — never among the filters (UI-STANDARDS §5, UI-83).\n${found.join('\n')}`)
})

test('UI-83: the guard finds a ＋ Add row put in the toolbar, also through a name (TC-UI-67)', () => {
  const inline = `<DataTable id="x" columns={c} rows={r} rowKey={(row) => row.id}
    toolbar={<><input className="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      <button type="button" className="ghost" disabled={Boolean(why)} title={why || undefined} onClick={() => { open({ id: 1 }) }}>＋ Add row</button></>} />`
  assert.deepEqual(toolbars(inline).flatMap(addButtons), ['＋ Add row'])
  const named = `const newButton = <button type="button" onClick={start}>＋ New template…</button>
  return <DataTable id="y" toolbar={newButton} rows={r} />`
  assert.deepEqual(toolbars(named).flatMap(addButtons), ['＋ New template…'])
  const child = `const actions = <button type="button" onClick={add}>Add a source…</button>
  return <DataTable id="c" toolbar={<>{actions}<input className="search" /></>} />`
  assert.deepEqual(toolbars(child).flatMap(addButtons), ['Add a source…'])
  const asActions = `<DataTable id="z" toolbar={<input className="search" />} actions={<button type="button">＋ Add row</button>} />`
  assert.deepEqual(toolbars(asActions).flatMap(addButtons), [])
  const filters = `<DataTable id="f" toolbar={<><MultiSelect label="Role" /><button type="button" className="ghost" onClick={reset}>Reset filters</button></>} />`
  assert.deepEqual(toolbars(filters).flatMap(addButtons), [])
})
