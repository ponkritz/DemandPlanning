// Findings of the security scan of 23 Dec 2026 (TC-PERF-05): each hostile input is refused or read quickly.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { csvCell, csvSafe } from '../src/csv.ts'
import { compileFormula, formulaContext } from '../src/onDemandFormula.ts'
import { plainAzureText } from '../src/backlogView.ts'
import { commentText, editableText } from '../src/workItemEdit.ts'
import { reviewHeadingIn } from '../src/piReview.ts'
import { withoutEmails } from '../src/azureQuerySources.ts'
import { validateBackup } from '../src/browserState.ts'
import { withoutScripts } from '../src/htmlBlocks.ts'

const quick = (name, run) => { const start = performance.now(); run(); const ms = performance.now() - start; assert.ok(ms < 1500, `${name}: ${Math.round(ms)} ms`) }

test('CON-69: a formula after a semicolon, a tab or a line break inside a CSV value is made text too (TC-PERF-05)', () => {
  assert.equal(csvSafe('Fix pump;=6*7;x'), "Fix pump;'=6*7;x")
  assert.equal(csvSafe('a\t@SUM(A1)'), "a\t'@SUM(A1)")
  assert.equal(csvSafe('a\r\n+cmd'), "a\r\n'+cmd")
  assert.equal(csvSafe('a; -x'), "a; '-x")
  assert.equal(csvSafe('=1'), "'=1")
  for (const plain of ['low; -5; +3.2', '-5', 'a;b', 'one\ntwo', 'x = 3', 'a - b']) assert.equal(csvSafe(plain), plain, plain)
  assert.equal(csvCell('a\n=1'), '"a\n\'=1"')
})

test('NFR-13: a chain of formula columns is checked once per column, and a cycle is still refused (TC-PERF-05)', () => {
  const wide = (id) => Array.from({ length: 40 }, () => `{${id}}`).join(' + ')
  const columns = [{ id: 'n', name: 'N', type: 'number' }, ...Array.from({ length: 10 }, (_, i) => ({ id: `f${i}`, name: `F${i}`, type: 'formula', formula: wide(i ? `f${i - 1}` : 'n') }))]
  quick('10 columns, 40 references each', () => { for (const compiled of formulaContext(columns, '2026-12-23').compiled.values()) assert.ok(compiled.ok) })
  const loop = [{ id: 'a', name: 'A', type: 'formula', formula: '{b} + 1' }, { id: 'b', name: 'B', type: 'formula', formula: '{a} + 1' }]
  assert.equal(compileFormula('{b} + 1', loop, 'a').ok, false)
})

test('NFR-13: very long rich text, comments and names are read quickly (TC-PERF-05)', () => {
  const link = '<a data-vss-mention="x">'
  quick('plainAzureText', () => plainAzureText('<'.repeat(300_000)))
  quick('plainAzureText scripts', () => plainAzureText('<script>'.repeat(50_000)))
  quick('editableText', () => editableText('<style>'.repeat(50_000)))
  quick('review heading', () => reviewHeadingIn(`<div>${'&lt;b'.repeat(60_000)}</div>`))
  quick('commentText', () => commentText(link.repeat(16_000)))
  quick('commentText names', () => commentText(`${link}<b>`.repeat(12_000)))
  quick('withoutEmails', () => withoutEmails('a-'.repeat(60_000)))
})

test('NFR-13: the text read stays the same (TC-PERF-05)', () => {
  assert.equal(plainAzureText('<p>One &amp; <b>two</b></p><script>bad()</script><style>x</style>'), 'One & two')
  assert.equal(withoutScripts('a<SCRIPT>x</script>b<style>y'), 'ab<style>y')
  assert.equal(commentText('<div><a href="#" data-vss-mention="v">@<b>Ada</b> L</a> ok <a href="https://x.example">link</a><ul><li>one</li></ul></div>'), '@Ada L ok link\n\none')
  assert.equal(withoutEmails('Ada L <ada@x.example>'), 'Ada L')
  assert.equal(withoutEmails('ada.l@x.example'), 'ada.l')
})

test('STO-07: a backup whose release data holds a javascript: link is refused (TC-PERF-05)', () => {
  const base = Object.fromEntries(['people', 'activities', 'efforts', 'baselines', 'periods', 'releases', 'audits', 'snapshots', 'masters'].map((key) => [key, []]))
  const item = (url) => ({ id: 1, ...Object.fromEntries(['key', 'organization', 'project', 'title', 'state', 'workItemType', 'assignedTo', 'areaPath', 'iterationPath', 'tags', 'syncedAt'].map((key) => [key, 'x'])), url })
  const backup = (url) => ({ schemaVersion: 1, ...base, releaseSource: { organization: 'o', project: 'p', query: 'q', fetchedAt: '2026-12-23T00:00:00Z', items: [item(url)] } })
  assert.ok(validateBackup(backup('https://dev.azure.com/o/p/_workitems/edit/1')))
  assert.throws(() => validateBackup(backup('javascript:1')), /Invalid release data/)
})

test('OND-103: the Excel template holds the rows only with the export right (TC-PERF-05)', () => {
  assert.match(readFileSync(new URL('../src/pages/OnDemandPage.tsx', import.meta.url), 'utf8'), /<TemplateDialog [^\n]*mayExport=\{can\('data\.export'\)\}/)
  const dialog = readFileSync(new URL('../src/components/BulkUploadDialogs.tsx', import.meta.url), 'utf8')
  assert.match(dialog, /useState\(mayExport && shown\.length > 0\)/)
  assert.match(dialog, /disabled=\{!mayExport \|\| !shown\.length\} checked=\{filled\}/)
})
