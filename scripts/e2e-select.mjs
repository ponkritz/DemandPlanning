// CI-06, CI-24: which end-to-end files a change needs, and running them.
//   node scripts/e2e-select.mjs                     lists the files for this branch against origin/main, with the reason
//   node scripts/e2e-select.mjs --run               runs them (pnpm test:e2e:changed); needs `pnpm build:web` first
//   node scripts/e2e-select.mjs --run --all         runs every file
//   … --merge                                       CI: the pull request's merge commit against its first parent
//   … --quick                                       before a pull request: shared code runs its own areas and the core files,
//                                                   not everything; the pull request and main run the rest
//   … --shard 2/6                                   only the second of six parts (CI runs the parts side by side)
// A file is selected when docs/SOFTWARE-COMPONENTS.md gives it a requirement area of a changed file. When in doubt the
// whole suite is run: shared code, build and start-up files, or a changed file the document does not list.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, posix } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Run for every change that touches the app: start and menu, the sample, Time Writing, saving to Git, roles.
export const coreFiles = ['shell', 'sample-data', 'month-task-states', 'planning-split', 'edit-work-item-rights', 'documents-and-data'].map((name) => `e2e/${name}.e2e.mjs`)
// Everything the app needs to start, the menu, styles and what every scenario uses.
const everything = [/^src\/(main|App|AppPages|AppSidebar)\.tsx$/, /^src\/(appModules|useStartupSync|useGitStorage|useAccess|access|store)\.tsx?$/, /^src\/pages\/registry\.ts$/, /\.css$/, /^e2e\/(?!.*\.e2e\.mjs$)/, /^electron\//, /^public\//, /^scripts\/e2e-select\.mjs$/]
// Files the browser scenarios cannot notice.
const notInTheApp = [/^tests\//, /^\.claude\//, /^docs\/(changes|reviews)\//, /^(scripts\/|(?!README)[A-Z]+\.md$|\.gitignore|\.github\/dependabot\.yml)/]
export const manyImporters = 15

export const componentAreas = (text) => new Map(text.split('\n').flatMap((line) => { const row = /^\| [^|]+ \| `([^`]+)` \|.*\| ([^|]*) \|\s*$/.exec(line); return row ? [[row[1], row[2].split(/[,\s]+/).filter(Boolean)]] : [] }))
// How many source files import each source file (without its extension).
export function importers(sources) {
  const count = new Map()
  for (const [file, text] of sources) for (const found of new Set([...text.matchAll(/(?:from|import\()\s*['"](\.[^'"]+)['"]/g)].map((entry) => posix.join(dirname(file), entry[1]).replace(/\.tsx?$/, '')))) count.set(found, (count.get(found) ?? 0) + 1)
  return count
}

export function selectE2e(changed, { areas, imported, files }, quick = false) {
  const all = (why) => ({ files, full: true, why })
  const chosen = new Set(), wanted = new Set()
  for (const file of changed) {
    if (quick && notInTheApp.some((rule) => rule.test(file))) continue
    if (quick && !/^(e2e\/.*\.e2e\.mjs|docs\/.*|README\.md)$/.test(file)) {
      for (const name of coreFiles) chosen.add(name)
      for (const area of areas.get(file) ?? []) wanted.add(area)
      continue
    }
    if (everything.some((rule) => rule.test(file))) return all(`${file} is used by the whole app`)
    if (notInTheApp.some((rule) => rule.test(file))) continue
    if (/^e2e\/.*\.e2e\.mjs$/.test(file)) { if (files.includes(file)) chosen.add(file); continue }
    // The documents are bundled in the app: Documentation and Ask the app read them.
    if (/^(docs\/.*|README\.md)$/.test(file)) { for (const name of ['documents-and-data', 'ask-the-app']) chosen.add(`e2e/${name}.e2e.mjs`); continue }
    if (!file.startsWith('src/') || !areas.get(file)?.length) return all(`${file} belongs to no known area`)
    if ((imported.get(file.replace(/\.tsx?$/, '')) ?? 0) >= manyImporters) return all(`${file} is imported by ${manyImporters} or more files`)
    for (const area of areas.get(file)) wanted.add(area)
  }
  for (const file of files) if (areas.get(file)?.some((area) => wanted.has(area))) chosen.add(file)
  if (chosen.size) for (const file of coreFiles) chosen.add(file)
  if (!quick && chosen.size > files.length * 0.6) return all(`${chosen.size} of ${files.length} files are needed anyway`)
  return { files: files.filter((file) => chosen.has(file)), full: false, why: wanted.size ? `areas ${[...wanted].sort().join(', ')}` : chosen.size ? 'documents or scenarios only' : 'nothing the browser tests can notice' }
}
// The files with the most scenarios first, each to the part with the fewest so far: the parts end at about the same time.
export function shardOf(files, shard, scenarios = () => 1) {
  const [at, of] = (shard || '1/1').split('/').map(Number)
  if (!Number.isInteger(at) || !Number.isInteger(of) || at < 1 || at > of) throw new Error(`Not a shard: ${shard}`)
  const parts = Array.from({ length: of }, () => ({ load: 0, files: [] }))
  const counted = files.map((file) => ({ file, count: Math.max(1, scenarios(file)) })).sort((a, b) => b.count - a.count || (a.file < b.file ? -1 : 1))
  for (const { file, count } of counted) {
    const part = parts.reduce((least, next) => next.load < least.load ? next : least)
    part.load += count; part.files.push(file)
  }
  return parts[at - 1].files
}

function main(args) {
  const root = fileURLToPath(new URL('..', import.meta.url)), read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
  const git = (...rest) => execFileSync('git', rest, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean)
  const files = readdirSync(new URL('../e2e/', import.meta.url)).filter((name) => name.endsWith('.e2e.mjs')).sort().map((name) => `e2e/${name}`)
  let picked = { files, full: true, why: 'asked for' }
  if (!args.includes('--all')) {
    const base = args.includes('--merge') ? 'HEAD^1' : git('merge-base', 'origin/main', 'HEAD')[0]
    // --no-renames: a moved file counts under its old and its new name.
    const changed = [...git('diff', '--name-only', '--no-renames', base), ...args.includes('--merge') ? [] : git('ls-files', '--others', '--exclude-standard')].filter((file) => file !== 'node_modules')
    const sources = git('ls-files', 'src').filter((file) => /\.tsx?$/.test(file) && existsSync(new URL(`../${file}`, import.meta.url))).map((file) => [file, read(file)])
    picked = selectE2e(changed, { areas: componentAreas(read('docs/SOFTWARE-COMPONENTS.md')), imported: importers(sources), files }, args.includes('--quick'))
  }
  const shard = args.includes('--shard') ? args[args.indexOf('--shard') + 1] : ''
  const mine = shard ? shardOf(picked.files, shard, (file) => read(file).match(/^\s*test\(/gm)?.length ?? 1) : picked.files
  console.log(`End-to-end tests: ${picked.full ? `all ${files.length} files` : `${picked.files.length} of ${files.length} files`} (${picked.why})${shard ? `; part ${shard}: ${mine.length}` : ''}`)
  if (!args.includes('--run')) { for (const file of mine) console.log(file); return 0 }
  return mine.length ? spawnSync(process.execPath, ['--test', ...mine], { cwd: root, stdio: 'inherit' }).status ?? 1 : 0
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)))
