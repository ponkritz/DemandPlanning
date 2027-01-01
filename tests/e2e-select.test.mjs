import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { componentAreas, coreFiles, importers, selectE2e, shardOf } from '../scripts/e2e-select.mjs'

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const files = readdirSync(new URL('../e2e/', import.meta.url)).filter((name) => name.endsWith('.e2e.mjs')).sort().map((name) => `e2e/${name}`)
const areas = componentAreas(read('docs/SOFTWARE-COMPONENTS.md'))
const pick = (...changed) => selectE2e(changed, { areas, files, imported: new Map([['src/format', 40]]) })

test('CI-24: a change runs the browser scenarios of its areas and the core ones (TC-CI-18)', () => {
  const picked = pick('src/components/GitHistoryPanel.tsx', 'tests/format.test.mjs')
  assert.equal(picked.full, false)
  assert.ok(picked.files.includes('e2e/servers-and-git-history.e2e.mjs'))
  for (const file of coreFiles) assert.ok(picked.files.includes(file), file)
  assert.ok(!picked.files.includes('e2e/pulse-yoy.e2e.mjs'), 'another area is left out')
  assert.ok(pick('e2e/pulse-yoy.e2e.mjs').files.includes('e2e/pulse-yoy.e2e.mjs'), 'a changed scenario runs itself')
  assert.ok(pick('docs/USER-GUIDE.md').files.includes('e2e/ask-the-app.e2e.mjs'), 'the documents are part of the app')
  assert.deepEqual(pick('tests/format.test.mjs', 'docs/changes/x.md', 'AGENTS.md').files, [])
  assert.deepEqual(files.filter((file) => !areas.get(file)?.length), [], 'every scenario file has its areas')
  assert.deepEqual(coreFiles.filter((file) => !files.includes(file)), [])
})

test('CI-24: in doubt every scenario runs — shared code, start-up, menu, styles, dependencies, unknown files (TC-CI-18)', () => {
  for (const file of ['src/format.ts', 'src/App.tsx', 'src/pages/registry.ts', 'src/index.css', 'e2e/helpers.mjs', 'package.json', 'pnpm-lock.yaml', 'vite.config.ts', 'index.html', 'electron/main.cjs', '.github/workflows/build-and-deploy.yml', 'src/notListed.ts']) {
    const picked = pick(file)
    assert.equal(picked.full, true, file); assert.equal(picked.files.length, files.length)
  }
  const count = importers([['src/a.ts', "import { b } from './b.ts'\nimport type { B } from './b'"], ['src/pages/c.tsx', "import { b } from '../b'\nconst d = lazy(() => import('./d'))"]])
  assert.deepEqual([count.get('src/b'), count.get('src/pages/d')], [2, 1])
})

test('CI-24: the quick run before a pull request takes the areas and the core files, never everything (TC-CI-18)', () => {
  const env = { files: ['e2e/a.e2e.mjs', 'e2e/b.e2e.mjs', ...coreFiles], areas: new Map([['src/App.tsx', ['NAV']], ['e2e/a.e2e.mjs', ['NAV']], ['e2e/b.e2e.mjs', ['QV']]]), imported: new Map([['src/App', 40]]) }
  assert.equal(selectE2e(['src/App.tsx'], env).full, true)
  const quick = selectE2e(['src/App.tsx', 'src/unknown.ts'], env, true)
  assert.equal(quick.full, false); assert.deepEqual([...quick.files].sort(), ['e2e/a.e2e.mjs', ...coreFiles].sort())
  assert.deepEqual(selectE2e(['tests/a.test.mjs', 'scripts/e2e-select.mjs'], env, true).files, [])
})

test('CI-24: the parts hold every file once (TC-CI-18)', () => {
  const parts = (scenarios) => ['1/6', '2/6', '3/6', '4/6', '5/6', '6/6'].map((part) => shardOf(files, part, scenarios))
  assert.deepEqual(parts().flat().sort(), files)
  assert.deepEqual(shardOf(['a'], '2/3'), []); assert.deepEqual([...shardOf(files, '')].sort(), files)
  assert.deepEqual([1, 2].map((at) => shardOf(['a', 'b', 'c', 'd'], `${at}/2`, (file) => file === 'd' ? 9 : 3)), [['d'], ['a', 'b', 'c']], 'a file with many scenarios gets a part of its own')
  assert.throws(() => shardOf(files, '4/3'), /Not a shard/)
})

test('CI-04, CI-06, CI-24: pull requests run the selection; main runs everything before the web app, installers and release go out (TC-CI-18)', () => {
  const jobs = read('.github/workflows/build-and-deploy.yml').split(/\n(?=  [a-z-]+:\n)/), job = (name) => jobs.find((part) => part.startsWith(`  ${name}:\n`)) ?? ''
  assert.match(job('end-to-end'), /SCOPE: \$\{\{ github\.event_name == 'pull_request' && '--merge' \|\| '--all' \}\}/)
  assert.match(job('end-to-end'), /part: \['1\/6', '2\/6', '3\/6', '4\/6', '5\/6', '6\/6'\]/)
  assert.match(job('end-to-end'), /fetch-depth: 2/, 'the merge commit and its parent')
  for (const name of ['deploy-web-site', 'publish-windows', 'publish-macos', 'publish-tagged-release']) assert.match(job(name), /needs: \[[^\]]*\bend-to-end\b/, name)
  for (const name of ['deploy-web-site', 'publish-windows', 'publish-macos']) assert.doesNotMatch(job(name), /cancelled\(\)|always\(\)/, `${name} does not run after a failure`)
})
