import type { AzureConnectionProfileSummary } from './azureCredentials.ts'
import type { StreamRole } from './streamRoles.ts'
import { streamLabel } from './streams.ts'

// CON-156…CON-158 Clean up duplicates (Admin → Streams → Stream mapping): the connections of the shared setup that are
// not needed — (copy) an exact copy of another connection (the same server, collection, project and query, letter case
// and spaces aside), the one a stream reads (or the first) being kept; (unused) a further connection of a stream that the
// stream does not read ("Other — not used by the stream", Tool Validations' "Not used"). Clinical Platform's further
// connections are offered only once the connection its release names are read from is known (cpNamesKnown), so the
// Names connection is never offered. Time Writing connections have their own clean-up; a person's own views are never
// offered. Pure: no storage, no React (tests/connection-cleanup.test.mjs).
type Profile = AzureConnectionProfileSummary
export interface CleanupCandidate<P extends Profile = Profile> { profile: P; reason: 'copy' | 'unused'; stream: string; of?: string }
const nameOf = (profile: Pick<Profile, 'viewName' | 'reason'>) => profile.viewName?.trim() || profile.reason
const normal = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
export const connectionKey = (profile: Pick<Profile, 'url' | 'query'>) => `${normal(profile.url).replace(/\/+$/, '')}|${normal(profile.query)}`
// kept (STR-43): the connections a stream reads as a further source (releaseSourceSettings.streamSources) — never offered.
export function cleanupCandidates<P extends Profile>(profiles: P[], roles: StreamRole<P>[], cpNamesKnown: boolean, kept: readonly string[] = []): CleanupCandidate<P>[] {
  const shared = profiles.filter((profile) => profile.role !== 'time-tracking' && !profile.mine)
  const keptName = (profile: P) => kept.some((name) => normal(name) && [profile.viewName, profile.reason].some((entry) => normal(entry) === normal(name)))
  const roleOf = (profile: P) => roles.find((entry) => entry.profile.id === profile.id)
  const reads = (profile: P) => { const found = roleOf(profile); return Boolean(found) && found!.role !== 'other' && found!.role !== 'unused' }
  const out: CleanupCandidate<P>[] = []
  const groups = new Map<string, P[]>()
  for (const profile of shared) { const key = connectionKey(profile); groups.set(key, [...(groups.get(key) ?? []), profile]) }
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const keep = group.find(reads) ?? group[0]
    for (const profile of group) if (profile !== keep && !reads(profile)) out.push({ profile, reason: 'copy', stream: roleOf(profile)?.stream.name ?? '', of: nameOf(keep) })
  }
  for (const entry of roles) {
    if ((entry.role !== 'other' && entry.role !== 'unused') || out.some((found) => found.profile.id === entry.profile.id) || entry.profile.mine) continue
    if (entry.stream.rule === 'cp' && !cpNamesKnown) continue
    out.push({ profile: entry.profile, reason: 'unused', stream: entry.stream.name })
  }
  return out.filter((entry) => !keptName(entry.profile))
}
export const cleanupReasonText = (candidate: CleanupCandidate) => candidate.reason === 'copy' ? `A copy of “${candidate.of}” (same server, project and query)` : `Not read by ${candidate.stream ? streamLabel(candidate.stream) : 'its stream'}`
