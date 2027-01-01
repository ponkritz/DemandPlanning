import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { promises as fsp } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { isDue, lastOccurrence, nextOccurrence, parseSchedules } from '../src/publishSchedule.ts'
import { applyTheme } from '../src/theme.ts'

const require = createRequire(import.meta.url), root = fileURLToPath(new URL('../', import.meta.url))
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n')
const light = (hex) => { const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex; const [r, g, b] = [1, 3, 5].map((at) => parseInt(full.slice(at, at + 2), 16) / 255).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a, b) => { const [low, high] = [light(a), light(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05) }
const { checkForUpdate, downloadUpdate, releaseBase } = require('../electron/desktop-update.cjs')
const { withTimeout, queryWindchill } = require('../electron/windchill.cjs')
const { mergeManifest } = require('../scripts/desktop-manifest.cjs')
const folder = () => mkdtempSync(join(tmpdir(), 'dph-edges-'))
const bytes = Buffer.from('installer bytes '.repeat(500)), sha256 = createHash('sha256').update(bytes).digest('hex')
const latest = (buildNumber) => ({ app: 'demandplanning', formatVersion: 1, buildNumber, revision: 'abcdef1234567', files: { win32: { name: 'Demand-Planning-Hub-Setup.exe', size: bytes.length, sha256 } } })
const dist = (info) => { const dir = folder(); if (info) writeFileSync(join(dir, 'build-info.json'), JSON.stringify(info)); return dir }
const served = (body) => async (url, options) => url.startsWith(`${releaseBase}latest.json`) ? Response.json(latest(60)) : body(options)

test('DSK-07: an app that does not know its own build is offered no update', async () => {
  const found = await checkForUpdate(served(() => new Response(bytes)), dist(), 'win32')
  assert.equal(found.available, false)
  await assert.rejects(downloadUpdate(served(() => new Response(bytes)), dist(), folder(), undefined, 'win32'), /does not know its own build number/)
})

test('DSK-08: a download that stalls or cannot be written ends with its reason and leaves no file', async () => {
  const stalled = folder()
  const silent = () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(bytes.subarray(0, 100))) } }))
  await assert.rejects(downloadUpdate(served(silent), dist({ buildNumber: 5 }), stalled, undefined, 'win32', releaseBase, 50), /no data arrived/)
  assert.deepEqual(readdirSync(stalled), [])
  // The target is a folder: the file cannot be opened. It ends at once, without an unhandled error.
  const locked = folder()
  mkdirSync(join(locked, 'Demand-Planning-Hub-Setup.exe'))
  await assert.rejects(downloadUpdate(served(() => new Response(bytes)), dist({ buildNumber: 5 }), locked, undefined, 'win32'))
})

test('DSK-08: an older build never replaces a newer one in latest.json, and an unreadable latest.json is kept', () => {
  const entry = (buildNumber) => ({ size: 5, sha256, buildNumber, revision: 'b'.repeat(40), builtAt: '' })
  const newer = mergeManifest(null, 'win32', entry(101))
  assert.equal(mergeManifest(newer, 'win32', entry(100)), null)
  assert.equal(mergeManifest(newer, 'win32', entry(101)).files.win32.buildNumber, 101, 'the same run again')
  const dir = folder()
  writeFileSync(join(dir, 'latest.json'), '{ cut off'); writeFileSync(join(dir, 'Demand-Planning-Hub-Setup.exe'), 'x')
  const run = spawnSync(process.execPath, [join(root, 'scripts/desktop-manifest.cjs'), 'win32', join(dir, 'Demand-Planning-Hub-Setup.exe'), join(dir, 'latest.json'), join(dir, 'out.json')], { encoding: 'utf8', env: { ...process.env, GITHUB_RUN_NUMBER: '5', GITHUB_SHA: 'c'.repeat(40) } })
  assert.notEqual(run.status, 0)
  assert.equal(readdirSync(dir).includes('out.json'), false)
  const workflow = read('.github/workflows/build-and-deploy.yml')
  assert.equal(workflow.match(/BUILD_SHA: \$\{\{ needs\.release-commit\.outputs\.sha \|\| github\.sha \}\}/g).length, 2)
  assert.doesNotMatch(workflow, /--pattern latest\.json --dir current \|\| true/)
})

test('CON-28: a Windchill page larger than the limit is refused with its message, and a silent server ends the request', async () => {
  const many = { value: Array.from({ length: 130_000 }, (_, index) => ({ ID: index })) }
  await assert.rejects(queryWindchill({ host: 'https://windchill.example.com', servicePath: '/Windchill/servlet/odata/', path: 'ProdMgmt/Parts' }, async () => Response.json(many)), /more than 20,000 results/)
  const never = withTimeout((_, options) => new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason))), 30)
  const alive = setTimeout(() => {}, 2000)
  await assert.rejects(never('https://windchill.example.com', {}), /timeout/i)
  clearTimeout(alive)
})

test('DSK-03: every request of the page is checked by one rule, and only one app runs per profile', () => {
  const main = read('electron/main.cjs')
  assert.match(main, /const trustedSender = \(event\) => event\.senderFrame === event\.sender\.mainFrame && ownPage\(event\.senderFrame\?\.url\)/)
  assert.doesNotMatch(main, /source === bundledUrl/, 'no second copy of the rule')
  assert.match(main, /if \(!app\.requestSingleInstanceLock\(\)\) app\.exit\(\)/)
  assert.match(main, /installer\.once\('error'/, 'an installer that does not start is said')
})

test('OND-76: a publish that cannot be written leaves the last file whole and no half file', async () => {
  const { publishTargets } = require('../electron/html-publish.cjs')
  const dir = folder(), storeFile = join(dir, 'targets.json'), file = join(dir, 'Page.html')
  let full = false, locked = false
  const fs = { ...fsp, readFile: (...args) => locked ? Promise.reject(Object.assign(new Error('busy'), { code: 'EBUSY' })) : fsp.readFile(...args), writeFile: async (target, text, encoding) => { if (full) { await fsp.writeFile(target, text.slice(0, 5), encoding); throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }) } return fsp.writeFile(target, text, encoding) }, rename: fsp.rename, stat: fsp.stat, unlink: fsp.unlink }
  const targets = publishTargets({ storeFile, fs, documentsDir: dir, showSaveDialog: async () => ({ canceled: false, filePath: file }) })
  await Promise.all([targets.choose('one', 'Page'), targets.choose('two', 'Page')])
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(storeFile, 'utf8'))).sort(), ['one', 'two'], 'two choices at once are both kept')
  await targets.write('one', '<!doctype html><p>first</p>')
  full = true
  await assert.rejects(targets.write('one', '<!doctype html><p>second</p>'), /disk full/)
  assert.equal(readFileSync(file, 'utf8'), '<!doctype html><p>first</p>')
  assert.deepEqual(readdirSync(dir).filter((name) => name.endsWith('.tmp')), [])
  full = false; locked = true
  await assert.rejects(targets.choose('three', 'Page'), /could not be read/)
  locked = false
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(storeFile, 'utf8'))).sort(), ['one', 'two'])
})

test('OND-79: a schedule keeps its hour over a clock change and its repository', () => {
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { lastOccurrence } from ${JSON.stringify(new URL('../src/publishSchedule.ts', import.meta.url).href)}
    // Berlin, 29 March 2026: 02:30 does not exist. Asked at 00:10 that day: the run of the day before was at 02:30.
    const last = lastOccurrence({ mode: 'daily', day: 0, time: '02:30', setAt: '2026-03-01T00:00:00Z' }, new Date(2026, 2, 29, 0, 10))
    process.stdout.write([last.getDate(), last.getHours(), last.getMinutes()].join())
  `], { encoding: 'utf8', env: { ...process.env, TZ: 'Europe/Berlin' } })
  assert.equal(run.stdout, '28,2,30', run.stderr)
  const setAt = new Date(2026, 11, 1, 6).toISOString()
  const read2 = parseSchedules(JSON.stringify({ a: { mode: 'weekly', day: 1, time: '07:30', setAt, repo: 'example/storage/main' }, b: { mode: 'daily', day: 1, time: '07:30', setAt, repo: 7 } }))
  assert.equal(read2.a.repo, 'example/storage/main'); assert.equal('repo' in read2.b, false)
  const next = nextOccurrence(read2.a, new Date(2026, 11, 9)), last = lastOccurrence(read2.a, new Date(2026, 11, 9))
  assert.deepEqual([last.getDate(), next.getDate(), next.getHours(), next.getMinutes()], [7, 14, 7, 30])
  assert.equal(isDue(read2.a, new Date(2026, 11, 9)), true)
})

test('OND-79: a scheduled publish waits for Git, takes the page as saved and never another repository', () => {
  const run = read('src/publishRun.ts'), app = read('src/App.tsx')
  assert.match(run, /if \(current\.errors\.length\) return/)
  assert.match(run, /isRunning\(`publish:\$\{id\}`\)\) continue/)
  assert.match(run, /current\.stored\(id\)/)
  assert.match(run, /schedule\.repo && repo && schedule\.repo !== repo \? otherRepoReason/)
  assert.match(app, /menu\.loaded && access\.loaded && !access\.viewingAs/)
  assert.match(app, /The dashboard could not be read from Git/)
})

test('PUB-05: figures of a table are numbers, and an ID or a year stays as it is shown', () => {
  const collect = read('src/publishCollect.ts')
  const source = /const cellOf = \(text: string, figures: boolean\): ReportCell => ([^\n]+)\n/.exec(collect)
  assert.ok(source)
  const cellOf = new Function('text', 'figures', `return ${source[1]}`)
  assert.deepEqual([cellOf('1,250', true), cellOf('2026', false), cellOf('007', false), cellOf('12 h', true)], [1250, '2026', '007', '12 h'])
  assert.match(collect, /cellOf\(values\[index\] \?\? '', column\.align === 'right'\)/)
  assert.match(collect, /data-publish-all/)
})

test('CHT-65: a period without a figure is not said to be unchanged', () => {
  const narratives = read('src/narratives.ts')
  assert.match(narratives, /if \(current\.value == null\) return `\$\{current\.label\}: no value to compare with \$\{previous\.label\}\.`/)
})

test('UI-01: Auto takes the theme of the computer by name, so both dark themes look the same', () => {
  const set = {}, listeners = [], media = { matches: true, addEventListener: (_, run) => listeners.push(run) }
  const element = { setAttribute: (name, value) => { set[name] = value } }
  globalThis.window = { matchMedia: () => media }
  try {
    applyTheme('system', element); assert.equal(set['data-theme'], 'dark')
    media.matches = false; listeners.forEach((run) => run()); assert.equal(set['data-theme'], 'light')
    applyTheme('dark', element); listeners.forEach((run) => run()); assert.equal(set['data-theme'], 'dark', 'a chosen theme stays')
  } finally { delete globalThis.window }
})

test('UI-98: text, borders and focus rings have enough contrast in both themes', () => {
  const css = read('src/index.css'), app = read('src/App.css'), fresh = read('src/fresh.css')
  const block = (text, dark) => dark ? text.split(':root[data-theme="dark"]')[1] : text.split(':root[data-theme="dark"]')[0]
  const token = (name, dark) => new RegExp(`${name}:(#[0-9a-f]{6}|#[0-9a-f]{3})[;} ]`).exec(block(css, dark))[1]
  const surface = [token('--surface', false), token('--surface', true)]
  for (const dark of [false, true]) {
    const on = surface[Number(dark)]
    assert.ok(contrast(token('--text-3', dark), on) >= 4.5, '--text-3')
    assert.ok(contrast(token('--accent', dark), on) >= 3, 'the focus ring')
    assert.ok(contrast(token('--field-border', dark), on) >= 3, 'the field border')
  }
  const other = [...app.matchAll(/--viz-other:(#[0-9a-f]{6})/g)].map((match) => match[1])
  assert.equal(other.length, 3)
  assert.ok(contrast(other[0], surface[0]) >= 3); assert.ok(contrast(other[1], surface[1]) >= 3); assert.equal(other[1], other[2])
  assert.doesNotMatch(app + fresh, /outline:\dpx solid var\(--focus\)/, 'the pale halo colour is never the only focus ring')
  assert.doesNotMatch(fresh, /#773b93|#c62828|#11132b/)
  assert.match(fresh, /\.sidebar :is\(button,a,input,summary\):focus-visible\{outline:2px solid var\(--on-dark\)/)
  assert.doesNotMatch(fresh, /\.segmented\{[^}]*border:1px solid var\(--line\)[^}]*gap:3px/)
})

test('CI-09: a change note with a byte-order mark is read, and a bump written twice is refused', async () => {
  const { parseChange } = await import('../scripts/release-changes.mjs')
  assert.equal(parseChange('\uFEFF---\nbump: patch\n---\n\n- Text (CI-09).\n', 'docs/changes/a.md').bump, 'patch')
  assert.throws(() => parseChange('---\nbump: patch\nbump: minor\n---\n\n- Text (CI-09).\n', 'docs/changes/a.md'), /bump once/)
})
