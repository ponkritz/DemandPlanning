const fs = require('fs')
const path = require('path')

// MOV-05: where this computer's desktop app takes its updates from — the built-in repository, or one the person
// confirmed in the app's own dialog after the Tool Owner set a new one (app-location.json). Only a GitHub repository
// (owner/name) is ever kept, and only its fixed desktop-latest release is used; the installer is still verified against
// that release's SHA-256 (desktop-update.cjs).
const builtInRepo = 'ponkritz/DemandPlanning'
const repoPattern = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/
const isRepo = (value) => typeof value === 'string' && repoPattern.test(value)
const releaseBaseOf = (repo) => `https://github.com/${isRepo(repo) ? repo : builtInRepo}/releases/download/desktop-latest/`
const fileOf = (dir) => path.join(dir, 'update-source.json')
function readSource(dir) {
  try { const value = JSON.parse(fs.readFileSync(fileOf(dir), 'utf8')); return isRepo(value?.repo) ? value.repo : builtInRepo } catch { return builtInRepo }
}
function writeSource(dir, repo) {
  if (!isRepo(repo)) throw new Error('Not a GitHub repository (owner/name).')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(fileOf(dir), `${JSON.stringify({ repo, at: new Date().toISOString() })}\n`)
}
module.exports = { builtInRepo, isRepo, releaseBaseOf, readSource, writeSource }
