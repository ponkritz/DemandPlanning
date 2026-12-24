// FET-22: what Refresh fetches and in which order — the Time Writing connection in use first, then every read-only
// connection in their saved order; other Time Writing connections (duplicates) are left out.
export function fetchAllOrder<T extends { id: string; role?: string }>(profiles: T[], timeWritingId: string | undefined): T[] {
  const main = profiles.filter((profile) => profile.id === timeWritingId && (profile.role ?? 'reference') === 'time-tracking')
  return [...main, ...profiles.filter((profile) => (profile.role ?? 'reference') !== 'time-tracking')]
}

// FET-25: the Background jobs result of fetching several connections (↻ Refresh, Fetch all, the fetch at start) —
// failed when one of them was not fetched (partly done counts as failed, UI-STANDARDS §8).
// FET-26: names the connections not fetched (by their view name, else their name), so the count and the list agree.
export function fetchAllResult(ok: number, total: number, notFetched: readonly string[] = []): { text: string; failed: boolean } {
  const missing = total - ok, names = notFetched.filter(Boolean)
  const which = !missing ? '' : names.length ? ` Not fetched: ${names.join(', ')} — see Admin → Streams for the reason.` : ` See Admin → Streams for the ${missing === 1 ? 'one' : `${missing}`} that failed.`
  return { text: `${ok} of ${total} connection${total === 1 ? '' : 's'} fetched and saved.${which}`, failed: ok < total }
}

// FET-29: the on-premises stream connections read at start, by server — with a PAT here, and whose data here (fetched
// or loaded from Git) is older than an hour, so opening the app often, or by many people, does not read (and save to
// Git) the same data again and again.
export const onPremFreshMs = 60 * 60 * 1000
export interface OnPremCandidate { id: string; server: string; stream: boolean; hasPat: boolean; fetchedAt?: string }
export function onPremAtStart(candidates: readonly OnPremCandidate[], now: number): { server: string; ids: string[] }[] {
  const servers = new Map<string, string[]>()
  for (const entry of candidates) {
    if (!entry.stream || !entry.hasPat || now - (Date.parse(entry.fetchedAt ?? '') || 0) < onPremFreshMs) continue
    servers.set(entry.server, [...servers.get(entry.server) ?? [], entry.id])
  }
  return [...servers].map(([server, ids]) => ({ server, ids }))
}
// A server that did not answer at all (no VPN, or it refuses requests from web pages): not a failure at start.
export const notReached = (message: string) => /could not (?:be )?reach(?:ed)?\b/i.test(message)
// The Background jobs result: what was fetched, and the servers not reached (their data here or from Git stays).
export function onPremResult(ok: number, total: number, notFetched: readonly string[], unreached: readonly string[]): { text: string; failed: boolean } {
  const away = unreached.length ? `Not reached: ${unreached.join(', ')} (VPN?). The data already here or saved in Git is shown.` : ''
  if (!total) return { text: away || 'Nothing to fetch.', failed: false }
  const fetched = fetchAllResult(ok, total, notFetched)
  return { text: [fetched.text, away].filter(Boolean).join(' '), failed: fetched.failed }
}
