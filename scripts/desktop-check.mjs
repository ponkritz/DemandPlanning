// CI-14 (TC-CI-11): start the desktop app and check that it shows the app, without building an installer.
//   node scripts/desktop-check.mjs                 starts Electron on this folder (needs `pnpm build:web` first)
//   node scripts/desktop-check.mjs <program file>  starts a packaged, unpacked app (electron-builder --dir)
// Fails (exit code 1) when the window does not open, the page does not render, the page reports an error, the
// desktop bridges are missing, or the page can reach Node.js.
import { _electron as electron } from 'playwright'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const program = process.argv[2]
const profile = mkdtempSync(path.join(tmpdir(), 'desktop-check-'))
const extra = process.platform === 'linux' ? ['--no-sandbox'] : []
const app = await electron.launch({
  ...(program ? { executablePath: path.resolve(program), args: [`--user-data-dir=${profile}`, ...extra] } : { args: ['.', `--user-data-dir=${profile}`, ...extra] }),
  timeout: 120_000,
})
const problems = []
try {
  const page = await app.firstWindow({ timeout: 120_000 })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.waitForFunction(() => (document.getElementById('root')?.childElementCount ?? 0) > 0, null, { timeout: 120_000 })
  await page.getByRole('navigation').first().waitFor({ timeout: 120_000 })
  const seen = await page.evaluate(() => ({
    protocol: location.protocol,
    bridges: ['azureDevOps', 'windchill', 'sharePointFile', 'desktopZoom', 'appUpdates', 'desktopUpdate'].filter((name) => !(name in window)),
    node: typeof globalThis.require !== 'undefined' || typeof globalThis.process !== 'undefined',
    policy: document.querySelector('meta[http-equiv="Content-Security-Policy"]') !== null,
  }))
  if (seen.protocol !== 'file:') problems.push(`The page was loaded from ${seen.protocol}, not from the app's own files.`)
  if (seen.bridges.length) problems.push(`Missing desktop bridges: ${seen.bridges.join(', ')}.`)
  if (seen.node) problems.push('The page can reach Node.js.')
  if (!seen.policy) problems.push('The page has no Content-Security-Policy.')
  if (errors.length) problems.push(`The page reported: ${errors.join(' | ')}`)
} catch (error) {
  problems.push(String(error))
} finally {
  await app.close().catch(() => {})
  rmSync(profile, { recursive: true, force: true })
}
if (problems.length) { console.error(`Desktop check failed:\n- ${problems.join('\n- ')}`); process.exit(1) }
console.log(`Desktop check passed${program ? ` (${path.basename(program)})` : ''}: the window opens, the app renders, the bridges are there, the page cannot reach Node.js.`)
