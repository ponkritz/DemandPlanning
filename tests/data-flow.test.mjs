import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// DOC-29 (TC-DOC-14): docs/DATA-FLOW.md and its chart, docs/diagrams/data-flow.svg.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const doc = read('docs/DATA-FLOW.md'), chart = read('docs/diagrams/data-flow.svg')

test('DOC-29: every numbered arrow of the data flow chart is a row of the table, and the chart loads nothing (TC-DOC-14)', () => {
  const arrows = [...chart.matchAll(/class="flow"[^>]*>(\d+)</g)].map((m) => Number(m[1])).sort((a, b) => a - b)
  const rows = [...doc.matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]))
  assert.ok(rows.length >= 10)
  assert.deepEqual(arrows, rows)
  assert.match(doc, /!\[[^\]]+\]\(diagrams\/data-flow\.svg\)/)
  assert.match(read('src/docs/index.ts'), /docs\/diagrams\/\*\.svg/, 'bundled with the build')
  assert.doesNotMatch(chart, /<script|<image|<foreignObject|\bon\w+=|href=|@import|url\((?!#)/i)
})

test('DOC-29: every outside service the code reads or writes is named in the data flow (TC-DOC-14)', () => {
  const sources = ['src/azureClient.ts', 'src/gitStorage.ts', 'src/windchillBrowser.ts', 'src/publishTarget.ts', 'electron/azure-devops.cjs', 'electron/windchill.cjs', 'electron/desktop-update.cjs'].map(read).join('\n')
  for (const [inCode, inDoc] of [[/dev\.azure\.com/, 'dev.azure.com'], [/api\.github\.com/, 'Git storage (GitHub)'], [/Windchill/, 'Windchill'], [/desktop-latest/, 'GitHub Releases']]) {
    assert.match(sources, inCode); assert.ok(doc.includes(inDoc), inDoc)
  }
  // A new channel to the desktop app's main process is a possible new flow: add it to the chart, then here.
  const channels = [...new Set([...read('electron/main.cjs').matchAll(/ipcMain\.handle\('([a-z-]+):/g)].map((m) => m[1]))].sort()
  assert.deepEqual(channels, ['app-update', 'azure-devops', 'desktop-update', 'html-publish', 'pdf-export', 'windchill', 'zoom'])
})
