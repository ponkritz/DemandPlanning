// DMS-21: the Feature of each DP release, matched once a day per person and kept in this browser. Matching every DP
// release to the Time Writing data's Features by title is the slow step of DP milestone Sprints (seconds on a large
// board, KB-253), so it is done once a day; every fetch after that works out the plan from the kept matches and the
// current States, Sprints and Tasks, which is fast. Kept: the day, the match threshold, the Epics searched, the number
// of Features on the board, and per release key the ID of its Feature (or of the Features tied, or none) — release
// names and work-item IDs only, in local storage of this browser or desktop app; never in Git or a backup.
import type { AzureWorkItem } from './domain'
import { dpBoardCandidates, dpBoardMatch, type BoardMatch, type DpBoardCandidates } from './dpBoardMatch.ts'

export const dpMilestoneMatchesKey = 'demand-planning-dp-milestone-matches-v1'
// f: the matched Feature's ID; t: the other Features tied with it (DMS-03); neither: no Feature matched.
interface Kept { f?: number; t?: number[] }
interface Stored { day: string; threshold: number; epics: string; features: number; last: number; scope: string; matches: Record<string, Kept> }
type Store = Pick<Storage, 'getItem' | 'setItem'>
const localStore = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
const ids = (value: unknown): value is number[] => Array.isArray(value) && value.every((id) => Number.isSafeInteger(id) && id > 0)
// STR-28: a copy of Digital Platform keeps its own record (key suffixed with its name); DP keeps the key above.
const keyOf = (key: string, stream: string) => stream === 'DP' ? key : `${key}:${stream}`
function read(storage: Store | null, stream: string): Stored | null {
  try {
    const raw = JSON.parse(storage?.getItem(keyOf(dpMilestoneMatchesKey, stream)) ?? 'null') as Partial<Stored> | null
    if (!raw || typeof raw !== 'object' || typeof raw.day !== 'string' || typeof raw.threshold !== 'number' || typeof raw.epics !== 'string' || typeof raw.features !== 'number' || !raw.matches || typeof raw.matches !== 'object' || Array.isArray(raw.matches)) return null
    const matches: Record<string, Kept> = Object.create(null)
    for (const [key, value] of Object.entries(raw.matches)) {
      if (!value || typeof value !== 'object') continue
      const { f, t } = value as Kept
      matches[key] = { ...(Number.isSafeInteger(f) && f! > 0 ? { f } : {}), ...(ids(t) && t.length ? { t } : {}) }
    }
    return { day: raw.day, threshold: raw.threshold, epics: raw.epics, features: raw.features, last: Number(raw.last) || 0, scope: String(raw.scope ?? ''), matches }
  } catch { return null }
}

// The matcher for one plan: kept matches of today are used while the Feature they name is still a Feature on the board
// (not Removed); a release without one — new today, its Feature gone, or no Feature matched while Features were added
// to the board since that match it — is matched now. save() keeps the result; it writes only when something was matched now.
export function dailyFeatureMatcher({ board, epicIds, threshold, today, storage = localStore(), stream = 'DP', scope = '' }: { board: AzureWorkItem[]; epicIds: readonly number[]; threshold: number; today: string; storage?: Store | null; stream?: string; scope?: string }) {
  const epics = [...epicIds].sort((a, b) => a - b).join(',')
  const byId = new Map(board.map((item) => [item.id, item]))
  const isFeature = (id: number | undefined) => { const item = id == null ? undefined : byId.get(id); return item?.workItemType === 'Feature' && item.state.trim().toLowerCase() !== 'removed' ? item : undefined }
  const featureIds = board.filter((item) => item.workItemType === 'Feature').map((item) => item.id)
  const features = featureIds.length, last = featureIds.reduce((most, id) => Math.max(most, id), 0)
  const stored = read(storage, stream)
  const valid = stored && stored.day === today && stored.threshold === threshold && stored.epics === epics && stored.scope === scope ? stored : null
  // DMS-03: a Feature added since the matches were kept can tie with a kept one or be the first match. Only the new
  // Features are searched for that (fast); more Features than the new ones explain — some came back — ends the kept matches.
  const added = valid ? new Set(featureIds.filter((id) => id > valid.last)) : new Set<number>()
  const known = valid ? features - valid.features <= added.size : false
  let news: DpBoardCandidates | undefined
  const newHit = (row: AzureWorkItem) => added.size > 0 && Boolean(dpBoardMatch(row, news ??= dpBoardCandidates(board.filter((item) => item.workItemType !== 'Feature' || added.has(item.id)), epicIds), threshold).feature)
  const matches: Record<string, Kept> = Object.create(null)
  let candidates: DpBoardCandidates | undefined, matchedNow = 0
  const featureOf = (key: string, rows: AzureWorkItem[]): BoardMatch => {
    const kept = valid?.matches[key]
    if (kept) {
      const feature = isFeature(kept.f), ties = (kept.t ?? []).map(isFeature)
      const usable = known && (kept.f == null || (feature && ties.every(Boolean))) && !newHit(rows[0])
      if (usable) {
        matches[key] = kept
        return feature ? { feature: { item: feature, score: 100 }, ...(ties.length ? { featureTies: ties.map((item) => ({ item: item!, score: 100 })) } : {}) } : {}
      }
    }
    const match = dpBoardMatch(rows[0], candidates ??= dpBoardCandidates(board, epicIds), threshold)
    matches[key] = { ...(match.feature ? { f: match.feature.item.id } : {}), ...(match.featureTies?.length ? { t: match.featureTies.map((hit) => hit.item.id) } : {}) }
    matchedNow++
    return match
  }
  const save = () => {
    if (!matchedNow && valid && valid.last === last && valid.features === features) return true
    try { storage?.setItem(keyOf(dpMilestoneMatchesKey, stream), JSON.stringify({ day: today, threshold, epics, features, last, scope, matches })); return true } catch { return false }
  }
  return { featureOf, save, matchedNow: () => matchedNow }
}

// DMS-21: the job runs once a day per person: the day it last ran (or found nothing due) on this computer.
export const dpMilestoneJobDayKey = 'demand-planning-dp-milestone-job-day-v1'
// STR-28: stream — 'DP' (the key above) or a copy of Digital Platform (its own day, the key suffixed with its name).
export function jobRanToday(today: string, storage: Store | null = localStore(), stream = 'DP') { try { return storage?.getItem(keyOf(dpMilestoneJobDayKey, stream)) === today } catch { return false } }
export function markJobDay(today: string, storage: Store | null = localStore(), stream = 'DP') { try { storage?.setItem(keyOf(dpMilestoneJobDayKey, stream), today) } catch { /* not kept: it runs again at the next fetch */ } }
