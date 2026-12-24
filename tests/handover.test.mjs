// CI-17: docs/HANDOVER.md tells a new owner what to set up again. It must stay true to the code: every file it names
// exists, it names every file that holds the built-in repository name and every Actions variable the workflow reads,
// and it holds no secret and not the current owner's repository name (so it stays right after a transfer).
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n')
const doc = read('docs/HANDOVER.md')

test('CI-17: every file the handover names exists (TC-CI-14)', () => {
  const named = [...doc.matchAll(/`((?:src|electron|e2e|tests|scripts|\.claude|docs)\/[A-Za-z0-9_./*-]+)`/g)].map(([, path]) => path)
  assert.ok(named.length >= 5, 'the handover names the files to change')
  for (const path of named.filter((p) => !p.includes('*'))) assert.ok(existsSync(join(root, path)), `${path} exists`)
})

test('CI-17: the handover names each file with the built-in repository name and each Actions variable (TC-CI-14)', () => {
  const holders = ['src', 'electron'].flatMap((dir) => readdirSync(join(root, dir), { recursive: true })
    .map((file) => `${dir}/${String(file).split('\\').join('/')}`)
    .filter((file) => /\.(ts|tsx|cjs)$/.test(file) && /\bbuiltInRepo\s*=\s*'/.test(read(file))))
  assert.ok(holders.length >= 2, 'the web app and the desktop app each hold the built-in name')
  for (const file of holders) assert.ok(doc.includes(`\`${file}\``), `HANDOVER.md names ${file}`)
  const variables = [...new Set([...read('.github/workflows/build-and-deploy.yml').matchAll(/\bvars\.([A-Z_]+)/g)].map(([, name]) => name))]
  for (const name of variables) assert.ok(doc.includes(`\`${name}\``), `HANDOVER.md names the Actions variable ${name}`)
})

test('CI-17: the handover holds no secret and not the current repository name (TC-CI-14)', () => {
  const current = /builtInRepo\s*=\s*'([^']+)'/.exec(read('src/appLocation.ts'))?.[1]
  assert.ok(current, 'the built-in repository name is found')
  assert.equal(doc.includes(current), false, 'the handover does not name the current repository')
  assert.doesNotMatch(doc, /ghp_|github_pat_|-----BEGIN|password\s*[:=]/i)
})

test('MOV-08: the guide for the move names every step the app and the workflow need, and no secret (TC-MOV-05)', () => {
  const guide = read('docs/MOVE-GUIDE.md')
  for (const [, name] of read('.github/workflows/build-and-deploy.yml').matchAll(/\bvars\.([A-Z_]+)/g)) assert.ok(guide.includes(`\`${name}\``), `names the Actions variable ${name}`)
  // The labels it sends people to are those of the app.
  const panel = read('src/components/AppLocationPanel.tsx'), backup = read('src/components/BackupPanel.tsx')
  for (const label of ['Web address', 'GitHub repository', 'Save to Git']) assert.ok(guide.includes(`**${label}**`) && panel.includes(label), label)
  assert.ok(backup.includes('Export current JSON backup') && guide.replace(/\s+/g, ' ').includes('Export current JSON backup'))
  // An installed desktop app updates only to a higher build number, which starts again in a new repository.
  assert.match(read('electron/desktop-update.cjs'), /file\.buildNumber > current\.buildNumber/)
  assert.match(guide, /build numbers start\s+again at 1/)
  assert.match(read('src/docs/list.ts'), /file: 'MOVE-GUIDE\.md'/, 'shown on the Documentation page')
  assert.equal(guide.includes(/builtInRepo\s*=\s*'([^']+)'/.exec(read('src/appLocation.ts'))[1]), false)
  assert.doesNotMatch(guide, /ghp_|github_pat_|-----BEGIN|password\s*[:=]/i)
})
