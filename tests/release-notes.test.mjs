import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { releaseEntry } from '../scripts/release-entry.mjs'

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
// "## v1.3.0 — 2026-11-01" headings, newest first.
export const releaseHeadings = (markdown) => [...markdown.matchAll(/^## v(\d+)\.(\d+)\.(\d+) — (\d{4}-\d{2}-\d{2})\s*$/gm)].map((match) => ({ version: `${match[1]}.${match[2]}.${match[3]}`, parts: [Number(match[1]), Number(match[2]), Number(match[3])], date: match[4], at: match.index }))
const newer = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

test('release notes: the newest version is the package version; versions unique, descending, each with an entry (TC-CI-05)', () => {
  const notes = read('docs/RELEASE-NOTES.md')
  const { version } = JSON.parse(read('package.json'))
  const releases = releaseHeadings(notes)
  assert.ok(releases.length > 0, 'RELEASE-NOTES.md lists at least one version')
  assert.equal(releases[0].version, version, `bump package.json and add "## v${version} — date" at the top of RELEASE-NOTES.md together`)
  for (let index = 1; index < releases.length; index += 1) {
    assert.ok(newer(releases[index - 1].parts, releases[index].parts) > 0, `v${releases[index - 1].version} comes before (is newer than) v${releases[index].version}`)
    assert.ok(releases[index - 1].date >= releases[index].date, `v${releases[index - 1].version} is not dated before v${releases[index].version}`)
  }
  releases.forEach((release, index) => {
    const end = releases[index + 1]?.at ?? notes.indexOf('\n## ', release.at + 1)
    const body = notes.slice(release.at, end > 0 ? end : undefined)
    assert.match(body, /^- \S/m, `v${release.version} has at least one change listed`)
  })
})

test('release-notes headings are read exactly (TC-CI-05)', () => {
  const sample = '# Release notes\n\n## v2.0.0 — 2026-12-01\n\n- A\n\n## v1.10.1 — 2026-11-02\n\n- B\n\n## Before v1.3.0 — summary\n'
  assert.deepEqual(releaseHeadings(sample).map((release) => [release.version, release.date]), [['2.0.0', '2026-12-01'], ['1.10.1', '2026-11-02']])
  assert.ok(newer([1, 10, 1], [1, 9, 9]) > 0, '1.10.1 is newer than 1.9.9 (numbers, not text)')
})

test('the versioned release takes its notes from the release-notes entry of its version (TC-CI-06)', () => {
  const sample = '# Release notes\n\nIntro.\n\n## v1.4.0 — 2026-11-02\n\n**Added**\n- Tagging (CI-10).\n\n## v1.3.0 — 2026-11-01\n\n- Notes (CI-09).\n\n## Before v1.3.0 — summary\n\n- Old.\n'
  assert.equal(releaseEntry(sample, '1.4.0'), '**Added**\n- Tagging (CI-10).')
  assert.equal(releaseEntry(sample, '1.3.0'), '- Notes (CI-09).')
  assert.equal(releaseEntry(sample, '1.3'), undefined, 'a partial version does not match')
  assert.equal(releaseEntry(sample, '1.2.2'), undefined, 'a version without its own entry has none')
  const { version } = JSON.parse(read('package.json'))
  assert.match(releaseEntry(read('docs/RELEASE-NOTES.md'), version) ?? '', /^- \S/m, `the entry of v${version} is published with its release`)
})

test('CI tags every version on main and publishes its release; nobody tags by hand (TC-CI-06)', () => {
  const workflow = read('.github/workflows/build-and-deploy.yml').replace(/\r\n/g, '\n') // a Windows checkout has CRLF line ends
  const job = workflow.slice(workflow.indexOf('  publish-tagged-release:'), workflow.indexOf('\n  end-to-end:'))
  assert.match(job, /\(github\.ref == 'refs\/heads\/main' \|\| startsWith\(github\.ref, 'refs\/tags\/v'\)\)/, 'runs on main and on a pushed tag')
  assert.match(job, /needs: \[release-commit, validate-and-package, package-macos, end-to-end\]/, 'only after Windows, macOS and the end-to-end suite pass')
  for (const name of ['validate-and-package', 'package-macos', 'end-to-end']) assert.match(job, new RegExp(`needs\\.${name}\\.result == 'success'`), `${name} must pass`)
  assert.match(job, /gh release view "\$tag"[^\n]*\n[^\n]*exit 0/, 'an existing release is left alone')
  assert.match(job, /node scripts\/release-entry\.mjs "\$version" > release-notes\.md/, 'notes from RELEASE-NOTES.md')
  assert.match(job, /--target "\$RELEASE_SHA"/, 'the tag is the commit that was built: the release commit (CI-11)')
  assert.match(job, /release\/\*\.exe[\s\S]*release\/\*\.dmg/, 'both installers are attached where they are built')
  assert.doesNotMatch(job, /pnpm (install|test|build)/, 'the job that can write releases runs no dependency code (CI-07)')
  assert.doesNotMatch(job.split('run: |')[1] ?? '', /\$\{\{/, 'the script reads environment variables, not expressions (CI-07)')
})

test("CI-14: the Windows installer is built and published only where BUILD_WINDOWS_INSTALLER is 'true' and the macOS disk image only where BUILD_MACOS_INSTALLER is 'true'; the release is still tagged and published with what was built (TC-CI-10)", () => {
  const workflow = read('.github/workflows/build-and-deploy.yml').replace(/\r\n/g, '\n') // a Windows checkout has CRLF line ends
  const jobOf = (name) => workflow.split(/\n(?=  [a-z-]+:\n)/).find((part) => part.startsWith(`  ${name}:\n`)) ?? ''
  const win = "vars.BUILD_WINDOWS_INSTALLER == 'true'"
  const mac = "vars.BUILD_MACOS_INSTALLER == 'true'"
  assert.doesNotMatch(workflow, /BUILD_INSTALLERS/, 'the one shared variable is gone')
  const validate = jobOf('validate-and-package')
  assert.ok(validate.includes('runs-on: windows-latest\n'), 'validation stays on Windows')
  for (const step of ['Package Windows installer', 'Record installer checksum', 'Upload Windows installer']) assert.ok(validate.includes(`- name: ${step}\n        if: ${win}\n`), `${step} only where the Windows installer is asked for`)
  for (const step of ['Static analysis', 'Run unit tests', 'Build web application']) assert.match(validate, new RegExp(`- name: ${step}\n        (run|env):`), `${step} always runs`)
  assert.ok(jobOf('package-macos').includes(`github.event_name != 'pull_request' && ${mac} }}`), 'the macOS image only where asked for')
  assert.ok(jobOf('publish-windows').includes(`if: github.ref == 'refs/heads/main' && ${win}\n`), 'publish-windows only where asked for')
  assert.ok(jobOf('publish-macos').includes(`if: github.ref == 'refs/heads/main' && ${mac}\n`), 'publish-macos only where asked for')
  const release = jobOf('publish-tagged-release')
  assert.ok(release.includes("(needs.package-macos.result == 'success' || vars.BUILD_MACOS_INSTALLER != 'true')"), 'the release does not wait for a macOS image that is not built')
  assert.ok(release.includes(`- name: Download Windows installer\n        if: ${win}\n`), 'the Windows installer is downloaded only where it is built')
  assert.ok(release.includes(`- name: Download macOS disk image\n        if: ${mac}\n`), 'the macOS image is downloaded only where it is built')
  assert.match(release, /files=\(\)\n\s+if \[ "\$BUILD_WINDOWS_INSTALLER" = 'true' \]; then\n\s+files\+=\(release\/\*\.exe release\/\*\.blockmap release\/SHA256SUMS\.txt\)\n\s+fi\n\s+if \[ "\$BUILD_MACOS_INSTALLER" = 'true' \]; then\n\s+files\+=\(release\/\*\.dmg release\/SHA256SUMS-mac\.txt\)\n\s+fi[\s\S]*?gh release create "\$tag" "\$\{files\[@\]\}"/, 'each installer is attached only where it is built')
})

test('CI-15: the validation job packages the desktop app without an installer and starts it (TC-CI-11)', () => {
  const workflow = read('.github/workflows/build-and-deploy.yml').replace(/\r\n/g, '\n') // a Windows checkout has CRLF line ends
  const validate = workflow.split(/\n(?=  [a-z-]+:\n)/).find((part) => part.startsWith('  validate-and-package:\n')) ?? ''
  assert.ok(validate.includes("- name: Package desktop application without an installer\n        if: vars.BUILD_WINDOWS_INSTALLER != 'true'\n        run: pnpm exec electron-builder --win dir --publish never\n"), 'an unpacked folder, no installer')
  const start = validate.indexOf('- name: Start the packaged desktop application\n        run: node scripts/desktop-check.mjs "release/win-unpacked/Demand Planning Hub.exe"\n')
  assert.ok(start > validate.indexOf('- name: Package Windows installer') && start > validate.indexOf('- name: Build web application'), 'started after the build and either packaging step, on every run')
  assert.equal(JSON.parse(read('package.json')).build.productName, 'Demand Planning Hub', 'the program file is named after the product')
  const check = read('scripts/desktop-check.mjs')
  for (const part of ["seen.protocol !== 'file:'", 'seen.bridges.length', 'seen.node', '!seen.policy', 'errors.length', 'process.exit(1)']) assert.ok(check.includes(part), `the check fails on ${part}`)
  const preload = read('electron/preload.cjs')
  for (const bridge of check.match(/bridges: \[([^\]]+)\]/)[1].split(',').map((name) => name.trim().replace(/'/g, ''))) assert.ok(preload.includes(`exposeInMainWorld('${bridge}'`), `${bridge} is a bridge of the desktop app`)
})

test('CI-15: the desktop check never waits without end — it stops after its limit naming the step, bounds closing the app and always exits (TC-CI-12)', { skip: process.platform === 'win32' && 'needs a POSIX shell script as the stuck program' }, async () => {
  const { spawnSync } = await import('node:child_process')
  const { mkdtempSync, writeFileSync, chmodSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const path = await import('node:path')
  // A "program" that never starts the app, as a desktop app stuck on CI would: the check gives up after its limit.
  const folder = mkdtempSync(path.join(tmpdir(), 'desktop-check-test-')), stuck = path.join(folder, 'stuck.sh')
  writeFileSync(stuck, '#!/bin/sh\nexec sleep 20\n'); chmodSync(stuck, 0o755)
  const started = Date.now()
  const run = spawnSync(process.execPath, ['scripts/desktop-check.mjs', stuck], { env: { ...process.env, DESKTOP_CHECK_LIMIT_MS: '2000' }, encoding: 'utf8', timeout: 60_000 })
  spawnSync('pkill', ['-f', stuck]); rmSync(folder, { recursive: true, force: true })
  assert.equal(run.status, 1, `exit code 1 (stdout ${run.stdout}, stderr ${run.stderr})`)
  assert.match(run.stderr, /Desktop check failed:\n- The check stopped after 2 s while starting the app\./)
  assert.ok(Date.now() - started < 30_000, 'it stopped at its limit, not at the step limits')
  // Each step is printed; closing the app is bounded and followed by killing it (with its child processes on Windows).
  const check = read('scripts/desktop-check.mjs')
  for (const part of ["at('starting the app')", "at('waiting for the window')", "at('reading the page')", "at('closing the app')", "within(app.close(), closeLimit", "within(page.evaluate(", "'taskkill', ['/pid', String(child.pid), '/T', '/F']", 'process.exit(0)']) assert.ok(check.includes(part), part)
  assert.match(check, /checkLimit = limit\('DESKTOP_CHECK_LIMIT_MS', 300_000\), closeLimit = limit\('DESKTOP_CHECK_CLOSE_MS', 15_000\)/)
})
