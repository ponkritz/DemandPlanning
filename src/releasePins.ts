import { allStreams, profileForStream, releaseMenuEntries, type ReleaseMenuEntry, type StreamDef } from './streams.ts'

// MYD-36: the entries of Release Details (and Other views) the Customize menu offers a Pinned box for, and what a pin
// of one opens. One list for the Customize menu (App) and the Pinned section of the menu (AppSidebar), so the two cannot
// drift. Pin ids stay inside the personal-views id pattern (/^[\w:.-]{1,80}$/) and hold no URL or secret:
//   release:<stream key>   a stream's Azure DevOps view or its Windchill export (survives a reconnect or a re-import)
//   view:<view id>         an Azure DevOps view under Other views
//   windchill:<view id>    a Windchill export of its own name (ECP, CON-87) or under Other views
export type ReleasePinTarget = { page: 'board' | 'windchill'; viewId: string }
export interface ReleasePin { id: string; label: string; group: 'Release Details' | 'Other views'; target?: ReleasePinTarget }

export const streamKey = (stream: Pick<StreamDef, 'name'>) => stream.name.toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 70) || 'stream'
export const streamPinId = (stream: Pick<StreamDef, 'name'>) => `release:${streamKey(stream)}`
// DF-1293: two streams whose names give the same key ("S&S IT" and "S S IT") must not share a pin id. In the order of the
// stream list the first keeps `release:<key>`, a later one gets `release:<key>-2`, `-3` …, so the ids stay stable as long as
// the list keeps its order (a built-in stream always comes first). Keyed by the stream's name.
export function streamPinIds(streams: Pick<StreamDef, 'name'>[]): Map<string, string> {
  const ids = new Map<string, string>(), used = new Set<string>()
  for (const stream of streams) {
    if (ids.has(stream.name)) continue
    const base = streamPinId(stream)
    let id = base, n = 1
    while (used.has(id)) id = `${base}-${++n}`
    used.add(id); ids.set(stream.name, id)
  }
  return ids
}
// DF-1291: a view or export id that would not survive parseViews (over 80 characters with its prefix, or a character outside
// \w : . -) is shortened the same way every time: its first 50 safe characters, a dash and a hash of the whole id.
const fnv = (text: string) => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 } return h.toString(16).padStart(8, '0') }
export function viewPinId(prefix: 'view' | 'windchill', id: string) {
  const raw = `${prefix}:${id}`
  return /^[\w:.-]{1,80}$/.test(raw) ? raw : `${prefix}:${id.replace(/[^\w.-]/g, '-').slice(0, 50)}-${fnv(id)}`
}
export const isReleasePinId = (id: string) => /^(release|view|windchill):/.test(id)

type Profiles = Parameters<typeof profileForStream>[1]
type WindchillSetup = { id: string; name: string; exportFile?: string; logic?: 'standard' | 'ecp'; projectLevel?: number }
export interface ReleasePinInput<W extends WindchillSetup> {
  windchillViews: W[]
  profiles: Profiles
  views: { id: string }[]
  others: { azure: { id: string; name: string; onPrem: boolean }[]; windchill: { id: string; name: string }[]; tool?: { azure: { id: string; name: string; onPrem: boolean }[]; windchill: { id: string; name: string }[] } }
  sees: (area: 'release' | 'board') => boolean
}

// One resolution for the menu group (AppSidebar) and the pins, so they cannot drift (DF-1296): what a stream's entry opens.
export function releaseEntryTarget<T extends { id: string }>(entry: ReleaseMenuEntry<T>, profiles: Profiles, views: { id: string }[]): ReleasePinTarget | undefined {
  if (entry.kind === 'azure') { const profile = profileForStream(entry.stream, profiles), found = profile && views.find((item) => item.id === profile.id); return found ? { page: 'board', viewId: found.id } : undefined }
  if (entry.kind === 'windchill' && entry.view) return { page: 'windchill', viewId: entry.view.id }
  return undefined
}

// target is undefined for an entry that is not set up (a stream without connection or export): shown "not set up".
export function releasePins<W extends WindchillSetup>({ windchillViews, profiles, views, others, sees }: ReleasePinInput<W>): ReleasePin[] {
  const out: ReleasePin[] = []
  const ids = streamPinIds(allStreams())
  const idOf = (stream: StreamDef) => ids.get(stream.name) ?? streamPinId(stream)
  if (sees('release')) for (const entry of releaseMenuEntries(windchillViews)) {
    if (entry.kind === 'azure') out.push({ id: idOf(entry.stream), label: entry.label, group: 'Release Details', target: releaseEntryTarget(entry, profiles, views) })
    else if (entry.kind === 'windchill') {
      if (entry.stream.project) { if (entry.view) out.push({ id: viewPinId('windchill', entry.view.id), label: entry.label, group: 'Release Details', target: releaseEntryTarget(entry, profiles, views) }) }
      else out.push({ id: idOf(entry.stream), label: entry.label, group: 'Release Details', target: releaseEntryTarget(entry, profiles, views) })
    }
  }
  // NAV-63: the views that are sources of Tool Validations are under Release Details (same pin ids as before).
  for (const entry of others.tool?.azure ?? []) if (sees(entry.onPrem ? 'release' : 'board')) out.push({ id: viewPinId('view', entry.id), label: entry.name, group: 'Release Details', target: { page: 'board', viewId: entry.id } })
  if (sees('release')) for (const entry of others.tool?.windchill ?? []) out.push({ id: viewPinId('windchill', entry.id), label: entry.name, group: 'Release Details', target: { page: 'windchill', viewId: entry.id } })
  for (const entry of others.azure) if (sees(entry.onPrem ? 'release' : 'board')) out.push({ id: viewPinId('view', entry.id), label: entry.name, group: 'Other views', target: { page: 'board', viewId: entry.id } })
  if (sees('release')) for (const entry of others.windchill) out.push({ id: viewPinId('windchill', entry.id), label: entry.name, group: 'Other views', target: { page: 'windchill', viewId: entry.id } })
  return out
}
