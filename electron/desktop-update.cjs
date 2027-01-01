const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { Readable } = require('stream')
const { pipeline } = require('stream/promises')

// Desktop self-update from the rolling "desktop-latest" GitHub release. CI publishes latest.json next to the
// installers; the app compares build numbers, downloads only the installer for this platform from the fixed
// release address, verifies its SHA-256 against latest.json, then starts it (Windows) or opens it (macOS).
// MOV-05: the release address of the source this computer confirmed (update-source.cjs); the built-in one by default.
const { releaseBaseOf } = require('./update-source.cjs')
const defaultBase = releaseBaseOf('')
const installerNames = { win32: 'Demand-Planning-Hub-Setup.exe', darwin: 'Demand-Planning-Hub-mac.dmg' }

function validateManifest(value) {
  if (!value || typeof value !== 'object' || value.app !== 'demandplanning' || value.formatVersion !== 1) throw new Error('The update information is not recognised.')
  if (!Number.isSafeInteger(value.buildNumber) || value.buildNumber < 1) throw new Error('The update information has no valid build number.')
  if (typeof value.revision !== 'string' || !/^[0-9a-f]{7,40}$/.test(value.revision)) throw new Error('The update information has no valid revision.')
  const files = {}
  for (const [platform, name] of Object.entries(installerNames)) {
    const file = value.files?.[platform]
    if (!file) continue
    if (file.name !== name || typeof file.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(file.sha256) || !Number.isSafeInteger(file.size) || file.size < 1) throw new Error(`The update information for ${platform} is invalid.`)
    // Optional per-platform build number and revision (installers are published per platform); else the manifest's.
    if ((file.buildNumber !== undefined && (!Number.isSafeInteger(file.buildNumber) || file.buildNumber < 1)) || (file.revision !== undefined && (typeof file.revision !== 'string' || !/^[0-9a-f]{7,40}$/.test(file.revision)))) throw new Error(`The update information for ${platform} is invalid.`)
    files[platform] = { name, sha256: file.sha256, size: file.size, buildNumber: file.buildNumber ?? value.buildNumber, revision: file.revision ?? value.revision, builtAt: typeof file.builtAt === 'string' ? file.builtAt : (typeof value.builtAt === 'string' ? value.builtAt : '') }
  }
  return { buildNumber: value.buildNumber, revision: value.revision, version: typeof value.version === 'string' ? value.version : '', builtAt: typeof value.builtAt === 'string' ? value.builtAt : '', files }
}

function currentBuild(distDir) {
  try { const info = JSON.parse(fs.readFileSync(path.join(distDir, 'build-info.json'), 'utf8')); return { buildNumber: Number(info.buildNumber) || 0, revision: String(info.revision || ''), version: String(info.version || '') } }
  // Build 0: this app does not know its own number, so no build counts as newer (an older one could be offered).
  catch { return { buildNumber: 0, revision: '', version: '' } }
}

// A stalled connection never leaves the updater waiting: the check gets 30 s, the download 60 s without new data.
const checkTimeout = 30_000, idleTimeout = 60_000

async function checkForUpdate(fetch, distDir, platform = process.platform, releaseBase = defaultBase) {
  const response = await fetch(`${releaseBase}latest.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(checkTimeout) })
  if (response.status === 404) throw new Error('No published desktop build was found (or the repository is private). Download the installer from the website instead.')
  if (!response.ok) throw new Error(`Could not check for updates (${response.status}).`)
  const latest = validateManifest(await response.json())
  const current = currentBuild(distDir)
  const file = latest.files[platform]
  return { current, latest: { buildNumber: file?.buildNumber ?? latest.buildNumber, revision: file?.revision ?? latest.revision, version: latest.version, builtAt: file?.builtAt || latest.builtAt }, supported: Boolean(file), available: Boolean(file) && current.buildNumber > 0 && file.buildNumber > current.buildNumber }
}

// Streams the installer to disk while hashing it; the file is removed unless size and SHA-256 both match.
async function downloadUpdate(fetch, distDir, targetDir, onProgress = () => {}, platform = process.platform, releaseBase = defaultBase, idle = idleTimeout) {
  const response = await fetch(`${releaseBase}latest.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(checkTimeout) })
  if (!response.ok) throw new Error(`Could not read the update information (${response.status}).`)
  const latest = validateManifest(await response.json())
  const file = latest.files[platform]
  if (!file) throw new Error('No installer is published for this operating system.')
  const installed = currentBuild(distDir).buildNumber
  if (!installed) throw new Error('This app does not know its own build number. Download the installer from the website instead.')
  if (file.buildNumber <= installed) throw new Error('This is already the latest build.')
  const stalled = new AbortController()
  let timer
  const wait = () => { clearTimeout(timer); timer = setTimeout(() => stalled.abort(new Error('The download stopped: no data arrived for a minute. Nothing was installed; try again.')), idle) }
  wait()
  try { return await fetchInstaller(fetch, file, targetDir, releaseBase, onProgress, stalled.signal, wait) }
  catch (error) { throw stalled.signal.aborted ? stalled.signal.reason : error }
  finally { clearTimeout(timer) }
}

async function fetchInstaller(fetch, file, targetDir, releaseBase, onProgress, signal, wait) {
  const download = await fetch(releaseBase + file.name, { cache: 'no-store', signal })
  if (!download.ok || !download.body) throw new Error(`The installer could not be downloaded (${download.status}).`)
  fs.mkdirSync(targetDir, { recursive: true })
  const target = path.join(targetDir, file.name)
  const hash = crypto.createHash('sha256')
  let received = 0
  try {
    // pipeline: a full disk, a locked file or a broken connection ends the download with its error.
    await pipeline(Readable.fromWeb(download.body), async function* (source) {
      for await (const chunk of source) {
        wait()
        received += chunk.length
        if (received > file.size) throw new Error('The installer is larger than expected.')
        hash.update(chunk)
        yield chunk
        onProgress(received, file.size)
      }
    }, fs.createWriteStream(target), { signal })
    if (received !== file.size || hash.digest('hex') !== file.sha256) throw new Error('The downloaded installer failed its checksum. Nothing was installed.')
  } catch (error) {
    try { fs.rmSync(target, { force: true, maxRetries: 5, retryDelay: 100 }) } catch { /* the next download overwrites it */ }
    throw error
  }
  return { path: target, buildNumber: file.buildNumber }
}

module.exports = { releaseBase: defaultBase, installerNames, validateManifest, currentBuild, checkForUpdate, downloadUpdate }
