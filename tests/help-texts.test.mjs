// UI-89: help behind an ⓘ is short, and it never shows program code. Reads every <Info> and `info` text of src with the
// TypeScript parser (typescript/sync, one process for the whole file); what a value fills in ({…}) counts as one word. Lists count per item.
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import test, { after } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as ts from 'typescript/ast'
import { API } from 'typescript/sync'

const api = new API()
after(() => api.close())
/** Reads a source with the parser and gives its tree to the function; the parser then forgets it. */
function parsed(name, source, read) {
  const held = api.createSourceFile(name, source, { scriptKind: ts.ScriptKind.TSX })
  try { return read(held.sourceFile) } finally { held.dispose() }
}
const isPlainText = (node) => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)

const maxHelpWords = 60
const root = fileURLToPath(new URL('../src/', import.meta.url))
const countWords = (text) => text.split(/\s+/).filter((word) => /[A-Za-z]/.test(word)).length

/** The text of a JSX or string node; a filled-in value is one word. */
function textOf(node) {
  if (isPlainText(node) || ts.isJsxText(node)) return node.text
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((span) => `X${span.literal.text}`).join('')
  if (ts.isJsxExpression(node)) return node.expression ? isPlainText(node.expression) ? node.expression.text : ' X ' : ''
  if (ts.isJsxElement(node) || ts.isJsxFragment(node)) return node.children.map(textOf).join('')
  return ''
}
/** The blocks a reader sees apart: each list item or paragraph, else the whole text. */
function blocksOf(node) {
  const items = []
  const visit = (at) => { if (ts.isJsxElement(at) && ['li', 'p'].includes(at.openingElement.tagName.getText())) items.push(textOf(at)); else at.forEachChild(visit) }
  visit(node)
  return items.length ? items : [textOf(node)]
}
/** Every help text of a source: { line, text }. */
export function helpTexts(source, name = 'x.tsx') {
  const found = []
  parsed(name, source, (file) => {
    const add = (node) => { for (const text of blocksOf(node)) found.push({ line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1, text }) }
    const visit = (node) => {
      if (ts.isJsxAttribute(node) && node.name.getText() === 'info' && node.initializer) add(ts.isJsxExpression(node.initializer) && node.initializer.expression ? node.initializer.expression : node.initializer)
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'Info') add(node)
      node.forEachChild(visit)
    }
    visit(file)
  })
  return found
}
/** Plain-string attributes and texts that hold code instead of its value, e.g. info="{T(bands).x}%". */
export function rawCode(source, name = 'x.tsx') {
  const found = []
  parsed(name, source, (file) => {
    const visit = (node) => {
      if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer) && /\$?\{[\w$]+(\.|\()/.test(node.initializer.text)) found.push(`${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${node.initializer.text.slice(0, 80)}`)
      node.forEachChild(visit)
    }
    visit(file)
  })
  return found
}

const files = globSync('**/*.tsx', { cwd: root })

test(`UI-89: a help text has at most ${maxHelpWords} words per paragraph or list item (TC-UI-74)`, () => {
  let seen = 0
  const long = files.flatMap((name) => helpTexts(readFileSync(root + name, 'utf8'), name).flatMap(({ line, text }) => { seen++; const words = countWords(text); return words > maxHelpWords ? [`${name}:${line}: ${words} words`] : [] }))
  assert.ok(seen > 200, `the check reads the help texts (${seen})`)
  assert.deepEqual(long, [])
})

test('UI-89, KB-410: no text shows program code instead of its value (TC-UI-74)', () => {
  assert.deepEqual(files.flatMap((name) => rawCode(readFileSync(root + name, 'utf8'), name).map((hit) => `${name}:${hit}`)), [])
})

test('UI-89: the check finds a long help text and raw code, and leaves placeholders alone (TC-UI-74)', () => {
  const words = Array(maxHelpWords + 1).fill('word').join(' ')
  assert.equal(countWords(helpTexts(`const a = <Info>${words}</Info>`)[0].text), maxHelpWords + 1)
  assert.equal(helpTexts(`const a = <Panel info={<ul><li>${words}</li><li>b</li></ul>} />`).length, 2)
  assert.equal(rawCode('const a = <Section info="Reliable from {T(bands).accuracyReliable}%" />').length, 1)
  assert.deepEqual(rawCode('const a = <Panel info="Placeholders such as {service} and {version}" />'), [])
})
