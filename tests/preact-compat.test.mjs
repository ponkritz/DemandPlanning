import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// NFR-10 / TC-PERF-02: the app renders with Preact (react aliased to preact/compat) and src/preactCompat.ts closes the
// differences the app relies on. That layer reads one internal of Preact's build — the mangled `__e` (`_dom`) of a
// rendered vnode — so Preact is pinned exactly and these tests fail when the pin, the internal or the wiring changes.

// A Windows checkout has CRLF line ends: every file is read with LF only, so the patterns below match on any OS.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const pkg = JSON.parse(read('package.json'))

test('preact is pinned to an exact version that matches the lockfile (TC-PERF-02)', () => {
  const pinned = pkg.dependencies?.preact
  assert.equal(typeof pinned, 'string', 'preact is a runtime dependency in package.json')
  assert.match(pinned, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, `preact must be an exact x.y.z version (no ^ ~ > < * x or range), found "${pinned}"`)

  const lock = read('pnpm-lock.yaml')
  const root = lock.match(/^importers:\n\n? {2}\.:\n([\s\S]*?)(?=^ {2}\S|^\S)/m)
  assert.ok(root, 'pnpm-lock.yaml has the root importer')
  const entry = root[1].match(/^ {6}preact:\n {8}specifier: (.+)\n {8}version: (.+)$/m)
  assert.ok(entry, 'the root importer lists preact')
  assert.equal(entry[1].trim(), pinned, 'the lockfile specifier is the pinned version')
  assert.equal(entry[2].trim(), pinned, 'the lockfile resolves preact to exactly the pinned version')
  assert.match(lock, new RegExp(`^ {2}preact@${pinned.replaceAll('.', '\\.')}:$`, 'm'), 'the lockfile has the package entry of the pinned version')

  assert.equal(JSON.parse(read('node_modules/preact/package.json')).version, pinned, 'the installed preact is the pinned version (run pnpm install)')
})

test("Preact's build still keeps a rendered vnode's element in __e, which preactCompat reads (TC-PERF-02)", async () => {
  // 1. The build's vnode shape: createVNode's object literal in the shipped source (sourcesContent of the build's source
  // map) against the same literal in dist/preact.mjs, field by field — `_dom` must be mangled to `__e`.
  const dist = read('node_modules/preact/dist/preact.mjs')
  const map = JSON.parse(read('node_modules/preact/dist/preact.mjs.map'))
  const sourceIndex = map.sources.findIndex((source) => source.endsWith('src/create-element.js'))
  assert.ok(sourceIndex >= 0 && map.sourcesContent?.[sourceIndex], "the build's source map carries src/create-element.js")
  const sourceLiteral = map.sourcesContent[sourceIndex].match(/const vnode = \{([\s\S]*?)\};/)
  assert.ok(sourceLiteral, 'createVNode builds the vnode as one object literal')
  const sourceKeys = sourceLiteral[1].split(',').map((part) => part.trim().split(':')[0].trim()).filter(Boolean)
  const distLiteral = dist.match(/\{type:[\w$]+,props:[\w$]+,key:[\w$]+,ref:[\w$]+,([^}]*)\}/)
  assert.ok(distLiteral, 'dist/preact.mjs builds the vnode as one object literal')
  const distKeys = ['type', 'props', 'key', 'ref', ...distLiteral[1].split(',').map((part) => part.split(':')[0])]
  assert.equal(distKeys.length, sourceKeys.length, `the vnode literal has the same fields in source (${sourceKeys}) and build (${distKeys})`)
  const mangled = Object.fromEntries(sourceKeys.map((key, i) => [key, distKeys[i]]))
  assert.equal(mangled._dom, '__e', `Preact's build renamed the vnode's _dom to ${mangled._dom}; update the field read in src/preactCompat.ts`)

  // 2. A fresh vnode of the installed package carries the field.
  const preact = await import('preact')
  const vnode = preact.createElement('div', null)
  assert.ok(Object.hasOwn(vnode, '__e'), `a fresh vnode has no __e; its keys are ${Object.keys(vnode)}`)
  assert.equal(vnode.__e, null, 'not rendered yet: no element')

  // 3. Behaviour: render into a minimal document (no DOM in node:test) and check that options.diffed — the hook
  // preactCompat uses — sees each element vnode with __e set to exactly the element Preact created for it.
  const created = []
  const makeNode = (name, nodeType = 1) => ({
    localName: name, nodeName: name.toUpperCase(), nodeType, namespaceURI: 'http://www.w3.org/1999/xhtml', childNodes: [], attributes: {}, style: {}, parentNode: null, ownerDocument: doc,
    get firstChild() { return this.childNodes[0] ?? null },
    get nextSibling() { const siblings = this.parentNode?.childNodes; return siblings ? siblings[siblings.indexOf(this) + 1] ?? null : null },
    insertBefore(child, ref) { child.parentNode?.removeChild(child); child.parentNode = this; const i = ref ? this.childNodes.indexOf(ref) : -1; if (i < 0) this.childNodes.push(child); else this.childNodes.splice(i, 0, child); return child },
    appendChild(child) { return this.insertBefore(child, null) },
    removeChild(child) { this.childNodes.splice(this.childNodes.indexOf(child), 1); child.parentNode = null; return child },
    remove() { this.parentNode?.removeChild(this) },
    setAttribute(key, value) { this.attributes[key] = String(value) }, removeAttribute(key) { delete this.attributes[key] }, getAttribute(key) { return this.attributes[key] ?? null },
    addEventListener() {}, removeEventListener() {},
  })
  const doc = {
    createElementNS(_namespace, name) { const node = makeNode(name); created.push(node); return node },
    createElement(name) { return doc.createElementNS(null, name) },
    createTextNode(text) { const node = makeNode('#text', 3); node.data = text; return node },
  }
  const container = makeNode('div')
  const seen = []
  const previous = preact.options.diffed
  preact.options.diffed = (node) => { if (typeof node.type === 'string') seen.push({ type: node.type, element: node.__e }); previous?.(node) }
  try {
    preact.render(preact.createElement('section', { title: 'x' }, preact.createElement('span', null, 'text')), container)
  } finally {
    preact.options.diffed = previous
  }
  assert.deepEqual(seen.map((entry) => entry.type), ['span', 'section'], 'diffed ran for each element vnode')
  for (const { type, element } of seen) {
    assert.ok(created.includes(element), `the ${type} vnode's __e is not the element Preact created (Preact renamed its _dom field)`)
    assert.equal(element.localName, type)
  }
  assert.equal(container.childNodes[0], seen.find((entry) => entry.type === 'section').element, 'the rendered section is the one in __e')

  // 4. preactCompat still reads exactly this field in its diffed hook.
  const compat = read('src/preactCompat.ts')
  const diffedHook = compat.match(/options\.diffed = \(node\) => \{([\s\S]*?)\n\}/)
  assert.ok(diffedHook, 'src/preactCompat.ts sets options.diffed')
  assert.match(diffedHook[1], /\.__e\b/, 'the diffed hook reads the element from __e')
  const fields = [...diffedHook[1].matchAll(/\{\s*(__\w+)\?:/g)].map((m) => m[1])
  assert.deepEqual(fields, ['__e'], 'the only mangled field preactCompat reads is __e')
})

test('preactCompat is imported first by the app and the published-page viewer, and vite aliases react to preact/compat (TC-PERF-02)', () => {
  // The compat module patches preact's options, so it must run before any other module renders or creates a vnode:
  // NFR-10 has it imported first by both entries, before even the react imports.
  for (const [entry, compatPath] of [['src/main.tsx', './preactCompat'], ['src/standalone/viewer.tsx', '../preactCompat']]) {
    const imports = [...read(entry).matchAll(/^import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1])
    assert.equal(imports[0], compatPath, `${entry}: ${compatPath} is the very first import (found ${imports[0]})`)
    assert.equal(imports.filter((specifier) => specifier === compatPath).length, 1, `${entry} imports ${compatPath} once`)
    assert.ok(imports.includes('react') && imports.slice(1).some((specifier) => specifier.startsWith('.')), `${entry}: react and the app's own modules come after ${compatPath}`)
  }

  const config = read('vite.config.ts')
  const aliasLiteral = config.match(/const preactAlias = (\{[^}]*\})/)
  assert.ok(aliasLiteral, 'vite.config.ts defines preactAlias')
  const alias = JSON.parse(aliasLiteral[1].replace(/'/g, '"').replace(/([{,]\s*)(\w+)\s*:/g, '$1"$2":'))
  assert.equal(alias.react, 'preact/compat')
  assert.equal(alias['react-dom'], 'preact/compat')
  assert.equal(alias['react-dom/client'], 'preact/compat/client')
  assert.equal(alias['react/jsx-runtime'], 'preact/jsx-runtime')
  const viewerBuild = config.match(/await build\(\{([\s\S]*?)\n {4}\}\)/)
  assert.ok(viewerBuild, 'vite.config.ts has the viewer build')
  assert.match(viewerBuild[1], /resolve: \{ alias: preactAlias \}/, 'the published-page viewer build aliases react to preact')
  assert.match(viewerBuild[1], /entry: 'src\/standalone\/viewer\.tsx'/)
  const appBuild = config.match(/export default defineConfig\(\{([\s\S]*)\}\)\s*$/)
  assert.ok(appBuild, 'vite.config.ts exports the app build')
  assert.match(appBuild[1], /^ {2}resolve: \{ alias: preactAlias \},$/m, 'the app build aliases react to preact')
})
