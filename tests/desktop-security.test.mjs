import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')

test('DSK-02, DSK-17: Windows sign-on is offered to Windchill only, and browser permissions are denied unless the app uses them (TC-NAV-67)', () => {
  const main = read('electron/main.cjs')
  assert.deepEqual(main.match(/allowNTLMCredentialsForDomains\([^\n]*/g), ['allowNTLMCredentialsForDomains(windchillUrl(request).hostname)'])
  assert.match(main, /const appPermissions = \['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'\]/)
  assert.equal(main.match(/setPermissionRequestHandler/g).length, 2)
  assert.match(main, /limitPermissions\(\)\n  createWindow\(\)/)
})

test('NAV-101: the desktop app has no SharePoint sign-in, download or channel left (TC-NAV-67)', () => {
  for (const file of ['electron/main.cjs', 'electron/preload.cjs']) assert.doesNotMatch(read(file), /sharepoint/i, file)
  assert.equal(existsSync(new URL('../electron/sharepoint-file.cjs', import.meta.url)), false)
})
