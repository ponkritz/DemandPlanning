// MOV-01…MOV-06 (product owner, 18 Dec 2026: "when the repo is transferred to a different person … we will need to
// re-direct it through the app or whatever is already deployed … give a provision in the UI to point to the new link";
// chose "Also the updater" and "Tool Owner only"): where the app now lives — one shared file in the Git data repository,
// app-location.json next to the planning data, read by every copy of the app, written by the Tool Owner only.
//   webUrl  the app's new web address (https only): every copy shows "This app has moved to …" with that link.
//   repo    the GitHub repository (owner/name) the app is now built and released from: the desktop download links and
//           the desktop app's updates follow its fixed desktop-latest release — after the person confirms the new
//           source once on their computer (the desktop app asks, in its own window).
// Every value is checked when read; anything else is ignored (no notice, no new source).
export const appLocationFile = 'app-location.json'
export const appLocationKind = 'app-location'
export interface AppLocation { webUrl: string; repo: string; by: string; at: string }
export const emptyAppLocation = (): AppLocation => ({ webUrl: '', repo: '', by: '', at: '' })

// GitHub: owner 1-39 letters, digits or single dashes; repository 1-100 letters, digits, '.', '_' or '-' (not "." or "..").
const repoPattern = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/
export const isRepo = (value: unknown): value is string => typeof value === 'string' && repoPattern.test(value)
// The web address: https, a host, no user name or password, at most 300 characters; kept as written (normalised by URL).
export function safeWebUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 300) return ''
  try { const url = new URL(value.trim()); return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : '' } catch { return '' }
}
const cleanName = (value: unknown) => typeof value === 'string' && !value.includes('@') ? value.trim().slice(0, 120) : ''
const isTime = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value)

export function parseAppLocation(text: string): AppLocation {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error(`${appLocationFile} is not valid JSON.`) }
  const value = raw as Record<string, unknown> | null
  if (!value || typeof value !== 'object' || value.schema !== 1 || value.kind !== appLocationKind) throw new Error(`${appLocationFile} is not an app location file (schema 1, kind “${appLocationKind}”).`)
  return { webUrl: safeWebUrl(value.webUrl), repo: isRepo(value.repo) ? value.repo : '', by: cleanName(value.by), at: isTime(value.at) ? value.at : '' }
}
export function serializeAppLocation(location: AppLocation) {
  return `${JSON.stringify({ schema: 1, kind: appLocationKind, ...(location.webUrl ? { webUrl: location.webUrl } : {}), ...(location.repo ? { repo: location.repo } : {}), by: location.by, at: location.at }, null, 2)}\n`
}
// MOV-02: what the Tool Owner typed — the reason it cannot be saved, or ''.
export function appLocationProblem(input: { webUrl: string; repo: string }): string {
  if (input.webUrl.trim() && !safeWebUrl(input.webUrl)) return 'The new web address must start with https:// and name a host (at most 300 characters).'
  if (input.repo.trim() && !isRepo(input.repo.trim())) return 'The repository is owner/name as on GitHub, e.g. new-owner/DemandPlanning.'
  return ''
}
// MOV-03: the notice is shown while this copy runs somewhere else than the new address.
export function hasMoved(location: AppLocation, here: string): boolean {
  if (!location.webUrl) return false
  let current: URL
  try { current = new URL(here) } catch { return true }
  if (current.protocol !== 'https:' && current.protocol !== 'http:') return true
  const base = location.webUrl.endsWith('/') ? location.webUrl : `${location.webUrl}/`
  const at = `${current.origin}${current.pathname}`
  return !(at === location.webUrl || at === base || at.startsWith(base))
}
// MOV-04: the desktop installers of a repository — its fixed desktop-latest release (the file names never change).
export const builtInRepo = 'ponkritz/DemandPlanning'
export function desktopDownloadsFor(repo: string) {
  const release = `https://github.com/${isRepo(repo) ? repo : builtInRepo}/releases`
  return { windows: `${release}/download/desktop-latest/Demand-Planning-Hub-Setup.exe`, mac: `${release}/download/desktop-latest/Demand-Planning-Hub-mac.dmg`, checksums: `${release}/tag/desktop-latest` }
}
