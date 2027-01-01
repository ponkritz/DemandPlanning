// CI-14 (TC-CI-11): start the desktop app and check that it shows the app, without building an installer.
//   node scripts/desktop-check.mjs                 starts Electron on this folder (needs `pnpm build:web` first)
//   node scripts/desktop-check.mjs <program file>  starts a packaged, unpacked app (electron-builder --dir)
// Fails (exit code 1) when the window does not open, the page does not render, the page reports an error, the
// desktop bridges are missing, or the page can reach Node.js. CI-14: the check never waits without end — each step is
// printed, the whole check stops after `checkLimit` naming the step it was on, and closing the app is given `closeLimit`
// before the app (and, on Windows, its child processes) is killed; the check always ends with an exit code.
import { _electron as electron } from 'playwright'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const limit = (name, value) => Number(process.env[name]) > 0 ? Number(process.env[name]) : value
// DESKTOP_CHECK_LIMIT_MS (whole check) and DESKTOP_CHECK_CLOSE_MS (closing) shorten the limits, for the check's own test.
const checkLimit = limit('DESKTOP_CHECK_LIMIT_MS', 300_000), closeLimit = limit('DESKTOP_CHECK_CLOSE_MS', 15_000), stepLimit = 120_000

const program = process.argv[2]
const profile = mkdtempSync(path.join(tmpdir(), 'desktop-check-'))
const extra = process.platform === 'linux' ? ['--no-sandbox'] : []
let app, step = 'starting the app'
const at = (name) => { step = name; console.log(`Desktop check: ${name}…`) }
// A promise that gives up after `limit` ms with an error naming what it waited for.
const within = (promise, limit, what) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} took longer than ${limit / 1000} s`)), limit).unref())])
// Kills the app's process (on Windows with its child processes: the renderer and GPU processes keep a killed main process'
// handles open).
function kill() {
  let child
  try { child = app?.process() } catch { return } // the connection is gone: the app has closed
  if (!child?.pid || child.exitCode !== null) return
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else child.kill('SIGKILL')
}
function finish(problems) {
  // A stopped process may still hold the temporary folder: a folder that stays is no failure of the app.
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch (error) { console.log(`Desktop check: the temporary folder stays (${error.code}).`) }
  if (problems.length) { console.error(`Desktop check failed:\n- ${problems.join('\n- ')}`); process.exit(1) }
  console.log(`Desktop check passed${program ? ` (${path.basename(program)})` : ''}: the window opens, the app renders, the bridges are there, the page cannot reach Node.js.`)
  process.exit(0)
}
const watchdog = setTimeout(() => { kill(); finish([`The check stopped after ${checkLimit / 1000} s while ${step}.`]) }, checkLimit)

const problems = []
try {
  at('starting the app')
  app = await electron.launch({
    ...(program ? { executablePath: path.resolve(program), args: [`--user-data-dir=${profile}`, ...extra] } : { args: ['.', `--user-data-dir=${profile}`, ...extra] }),
    timeout: stepLimit,
  })
  at('waiting for the window')
  const page = await app.firstWindow({ timeout: stepLimit })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  // The page may have started before the line above: it is loaded once more, so an error while it starts is seen.
  await page.reload({ timeout: stepLimit })
  at('waiting for the app to render')
  await page.waitForFunction(() => (document.getElementById('root')?.childElementCount ?? 0) > 0, null, { timeout: stepLimit })
  await page.getByRole('navigation').first().waitFor({ timeout: stepLimit })
  at('reading the page')
  const seen = await within(page.evaluate(() => ({
    protocol: location.protocol,
    bridges: ['azureDevOps', 'windchill', 'desktopZoom', 'appUpdates', 'desktopUpdate'].filter((name) => !(name in window)),
    node: typeof globalThis.require !== 'undefined' || typeof globalThis.process !== 'undefined',
    policy: document.querySelector('meta[http-equiv="Content-Security-Policy"]') !== null,
  })), stepLimit, 'Reading the page')
  if (seen.protocol !== 'file:') problems.push(`The page was loaded from ${seen.protocol}, not from the app's own files.`)
  if (seen.bridges.length) problems.push(`Missing desktop bridges: ${seen.bridges.join(', ')}.`)
  if (seen.node) problems.push('The page can reach Node.js.')
  if (!seen.policy) problems.push('The page has no Content-Security-Policy.')
  if (errors.length) problems.push(`The page reported: ${errors.join(' | ')}`)
} catch (error) {
  problems.push(String(error))
} finally {
  at('closing the app')
  if (app) await within(app.close(), closeLimit, 'Closing the app').catch((error) => console.log(`Desktop check: ${error.message}; the app is killed.`))
  kill()
  clearTimeout(watchdog)
}
finish(problems)
