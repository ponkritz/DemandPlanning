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
