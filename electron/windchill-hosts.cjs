const fs = require('fs')
const path = require('path')

// CON-268 (M08-009): the Windchill hosts this computer's desktop app may send Windows single sign-on to. A host is on the
// list only after the person allowed it in the app's own dialog; until then no request, sign-in window or single sign-on
// goes to it. So an address that came into the app from elsewhere can never receive the person's Windows sign-in by itself.
const maxHosts = 5
const hostPattern = /^[a-z0-9.-]{1,253}(:\d{1,5})?$/
const fileOf = (dir) => path.join(dir, 'windchill-hosts.json')
function readHosts(dir) {
  try {
    const value = JSON.parse(fs.readFileSync(fileOf(dir), 'utf8'))
    return Array.isArray(value?.hosts) ? value.hosts.filter((host) => typeof host === 'string' && hostPattern.test(host)).slice(0, maxHosts) : []
  } catch { return [] }
}
function writeHosts(dir, hosts) {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(fileOf(dir), `${JSON.stringify({ hosts })}\n`)
}
const refusedText = (host) => `${host} is not allowed as the Windchill host of this computer, so nothing was sent to it. Try again and choose Allow if this is your company's Windchill.`

// ask(host) → true when the person allows it. One question per host at a time: a second request waits for the same answer.
function windchillHostGate(dirOf, ask) {
  const asking = new Map()
  return async function allow(url) {
    const host = url.host.toLowerCase()
    if (!hostPattern.test(host)) throw new Error('The Windchill host name is not valid.')
    if (readHosts(dirOf()).includes(host)) return
    if (!asking.has(host)) asking.set(host, Promise.resolve().then(() => ask(host)).finally(() => asking.delete(host)))
    if (!(await asking.get(host))) throw new Error(refusedText(host))
    const hosts = readHosts(dirOf())
    if (!hosts.includes(host)) writeHosts(dirOf(), [host, ...hosts].slice(0, maxHosts))
  }
}
module.exports = { readHosts, windchillHostGate }
