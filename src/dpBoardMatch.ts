import type { AzureWorkItem } from './domain'
import { isTimeWritingStory } from './azureInsights.ts'
import { fieldOf } from './fieldOf.ts'
import { matchScore, nameScore, prepareName, versionedScore, prepareTitle, releaseEntryTitle, releaseFeatureTitle, type PreparedName, type PreparedTitle } from './releaseSource.ts'

// DP row (and Windchill release, below) → QMS-0025 board: the Feature and the User Story whose title matches the row's SourceProgram and Title.
// Not everyone writes the SourceProgram into the board title, so the score is the better of Title alone and
// SourceProgram + Title. The Title holds both the name and the version, and both must match (matchScore, as NAV-26:
// name 60% — whole in the title or a "|" part, else bigram similarity — and version 40% — the exact version 1, the
// same major.minor 0.25, the same major 0.1); the version is the one in the Title, else the Release field. A board
// title without the version or with another one stays below 80%. A match needs the threshold (80% by default);
// the closest item below it is kept as a hint. Time Writing stories and removed items are not candidates.
// The names tried are the Title and, when it differs, the PsName (each with and without the SourceProgram); the
// versions are the Title's and the Release field's. A board title equal to the one Create Feature gives the row
// (dpFeatureTitle, ignoring spaces, case and punctuation) is a 100% match, so a Feature made from the row is always found.
export interface BoardHit { item: AzureWorkItem; score: number }
// featureTies (DMS-03): other Features scoring exactly as high as `feature` — present only when there are any.
export interface BoardMatch { feature?: BoardHit; story?: BoardHit; closest?: BoardHit; featureTies?: BoardHit[] }

export const dpProgramOf = (item: AzureWorkItem) => fieldOf(item, 'SourceProgram')?.trim() ?? ''
const versions = /\bv?\d+(\.\d+)+\b/gi
// The row's Title without its version, as the Service part of a new Feature title.
export const dpServiceOf = (item: AzureWorkItem) => item.title.replace(versions, ' ').replace(/\s+/g, ' ').trim()
// The row's version: the last one in its Title, else its Release field.
export const dpVersionOf = (item: Pick<AzureWorkItem, 'title' | 'fields'>) => [...item.title.matchAll(versions)].at(-1)?.[0].replace(/^v/i, '') ?? fieldOf(item, 'Release')?.trim() ?? ''

// Create Feature from a DP row: Program (SourceProgram, else DP) | Service (PsName, else the Title without its version)
// | Release (the Release field, no "v", else the Title's version).
export const dpFeatureTitle = (row: AzureWorkItem) => releaseFeatureTitle(dpProgramOf(row) || 'DP', fieldOf(row, 'PsName')?.trim() || dpServiceOf(row), fieldOf(row, 'Release')?.trim() || dpVersionOf(row))

const names = (title: string, program: string): PreparedName[] => program && !title.toLowerCase().includes(program.toLowerCase()) ? [prepareName(title), prepareName(title, program)] : [prepareName(title)]
export function dpTitleScore(boardTitle: string | PreparedTitle, title: string, program = '', version = dpVersionOf({ title, fields: {} })) {
  const ready = typeof boardTitle === 'string' ? prepareTitle(boardTitle) : boardTitle
  return Math.max(0, ...names(title, program).map((name) => matchScore(ready, name, version)))
}

// epicIds (QV-57): only Features and User Stories under these Epics are searched ([] = the whole board).
// NFR-12: the candidates of a board and Epics are worked out once and shared (the DP table, its QMS-0025 column, the
// milestone Sprints and every copy of Digital Platform searching the same Epics), while the board array is the same.
const candidateCache = new WeakMap<AzureWorkItem[], Map<string, PreparedCandidates>>()
type PreparedCandidates = { item: AzureWorkItem; ready: PreparedTitle }[]
export function dpBoardCandidates(board: AzureWorkItem[], epicIds: readonly number[] = []): PreparedCandidates {
  const key = [...new Set(epicIds)].sort((a, b) => a - b).join(',')
  let byEpics = candidateCache.get(board)
  if (!byEpics) { byEpics = new Map(); candidateCache.set(board, byEpics) }
  let found = byEpics.get(key)
  if (!found) { found = boardCandidates(board, epicIds); byEpics.set(key, found) }
  return found
}
function boardCandidates(board: AzureWorkItem[], epicIds: readonly number[]): PreparedCandidates {
  const wanted = new Set(epicIds)
  const byId = wanted.size ? new Map(board.map((item) => [item.id, item])) : undefined
  const inEpics = (item: AzureWorkItem) => { if (!byId) return true; const seen = new Set<number>(); for (let current: AzureWorkItem | undefined = item; current && !seen.has(current.id); current = current.parentId == null ? undefined : byId.get(current.parentId)) { if (current.workItemType === 'Epic') return wanted.has(current.id); seen.add(current.id) } return false }
  return board.filter((item) => (item.workItemType === 'Feature' || item.workItemType === 'User Story') && item.state.trim().toLowerCase() !== 'removed' && !isTimeWritingStory(item) && inEpics(item)).map((item) => ({ item, ready: prepareTitle(item.title) }))
}
export type DpBoardCandidates = ReturnType<typeof dpBoardCandidates>

const squashed = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
// The shared board search (DP rows, Windchill releases): every name tried, with and without the program, against
// every version tried; a board title equal to the one Create Feature gives (created) is a 100% match.
// alsoCreated (QV-46, SE-13): earlier Create Feature titles of the same release that are 100% too.
// stripPrefix (CMR-08): a leading part removed from a board title before it is compared with created (Content / Model
// Releases: "Content | " or "Content / Model Releases | "), so a Feature an earlier version titled with it stays 100%.
export interface BoardQuery { names: string[]; versions: string[]; program?: string; created: string; alsoCreated?: string[]; stripPrefix?: RegExp }
export function boardMatch(query: BoardQuery, candidates: DpBoardCandidates, threshold = 80): BoardMatch {
  const program = query.program?.trim() ?? '', seen = new Set<string>()
  const wanted = query.names.map((name) => name.trim()).filter((name) => name && !seen.has(squashed(name)) && seen.add(squashed(name))).flatMap((name) => names(name, program))
  const versionsTried = [...new Set(query.versions.map((version) => version.trim().replace(/^v/i, '')).filter(Boolean))]
  const created = new Set([query.created, ...(query.alsoCreated ?? [])].map(squashed).filter(Boolean))
  const strip = query.stripPrefix
  const isCreated = (item: AzureWorkItem, ready: PreparedTitle) => created.has(ready.flat) || Boolean(strip && strip.test(item.title) && created.has(squashed(item.title.replace(strip, ''))))
  // The name is scored once and then weighed with each version tried (as matchScore).
  const score = (item: AzureWorkItem, ready: PreparedTitle) => isCreated(item, ready) ? 100 : Math.max(0, ...wanted.flatMap((name) => { const named = nameScore(ready, name); return (versionsTried.length ? versionsTried : ['']).map((version) => versionedScore(ready, named, version)) }))
  // Only items sharing a telling word (or the squashed name) with the query are scored.
  const keys = [...new Set(wanted.flatMap((name) => name.words.length ? name.words : name.wanted.length >= 2 ? [name.wanted] : []))]
  if (!keys.length) return {}
  const hits = candidates.filter(({ item, ready }) => isCreated(item, ready) || keys.some((key) => ready.flat.includes(key)))
    .map(({ item, ready }) => ({ item, score: score(item, ready) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.item.id - b.item.id)
  const best = (type: string) => hits.find((hit) => hit.item.workItemType === type && hit.score >= threshold)
  const feature = best('Feature'), story = best('User Story')
  const featureTies = feature ? hits.filter((hit) => hit.item.workItemType === 'Feature' && hit.item.id !== feature.item.id && hit.score === feature.score) : []
  return { ...(feature ? { feature } : {}), ...(story ? { story } : {}), ...(!feature && !story && hits[0] ? { closest: hits[0] } : {}), ...(featureTies.length ? { featureTies } : {}) }
}

// NFR-12: each DP row is matched once per candidates (board and Epics) and threshold, by what the search reads of it —
// its Title, PsName, Release and SourceProgram — so the page, its QMS-0025 column, Create Features and the milestone
// Sprints share one search, and opening the page again, or the same rows read again (a refresh, the copy saved to Git)
// reuse it instead of searching the board again (seconds, KB-361).
const matchCache = new WeakMap<DpBoardCandidates, Map<number, Map<string, BoardMatch>>>()
const rowKey = (row: AzureWorkItem) => [row.title, fieldOf(row, 'PsName') ?? '', fieldOf(row, 'Release') ?? '', fieldOf(row, 'SourceProgram') ?? ''].join('\u0001')
export function dpBoardMatch(row: AzureWorkItem, candidates: DpBoardCandidates, threshold = 80): BoardMatch {
  let byThreshold = matchCache.get(candidates)
  if (!byThreshold) { byThreshold = new Map(); matchCache.set(candidates, byThreshold) }
  let byRow = byThreshold.get(threshold)
  if (!byRow) { byRow = new Map(); byThreshold.set(threshold, byRow) }
  const key = rowKey(row)
  let found = byRow.get(key)
  if (!found) { found = dpBoardMatchNow(row, candidates, threshold); byRow.set(key, found) }
  return found
}
// The search itself, without the cache (the tests compare both).
export const dpBoardMatchNow = (row: AzureWorkItem, candidates: DpBoardCandidates, threshold = 80): BoardMatch =>
  boardMatch({ names: [row.title, fieldOf(row, 'PsName') ?? ''], versions: [dpVersionOf(row), fieldOf(row, 'Release') ?? ''], program: dpProgramOf(row), created: dpFeatureTitle(row) }, candidates, threshold)

export const boardMatchText = (match: BoardMatch) => [match.feature && `Feature ${match.feature.item.id} (${match.feature.score}%)`, match.story && `User Story ${match.story.item.id} (${match.story.score}%)`].filter(Boolean).join('; ') || (match.closest ? `No match (closest ${match.closest.item.workItemType} ${match.closest.item.id}, ${match.closest.score}%)` : 'No match')

// A Windchill release (S&S IT) → QMS-0025, by the same search: the release name (and each part of a clubbed release)
// with its number; Create Feature titles it "{stream} | {release name} | v{release}" — a clubbed release
// "{stream} | {its name as written}", which already holds the numbers.
// An ECP project (CON-83): "ECP | PJ-1234 Name" — the project number and name as written, never "v<number>".
const isProject = (release: { release: string; project?: boolean }) => Boolean(release.project) || /^PJ-\d+$/i.test(release.release)
export const windchillFeatureTitle = (stream: string, release: { name: string; release: string; parts?: unknown[]; project?: boolean }) => isProject(release) ? `${stream.trim()} | ${`${release.release} ${release.name}`.trim()}` : releaseFeatureTitle(stream, release.name, (release.parts?.length ?? 0) > 1 ? '' : release.release)
export const windchillBoardMatch = (release: { name: string; release: string; parts?: { name: string; release: string }[]; project?: boolean }, stream: string, candidates: DpBoardCandidates, threshold = 80): BoardMatch =>
  isProject(release) || !release.release.trim()
    ? boardMatch({ names: [`${release.release} ${release.name}`.trim(), release.release].filter(Boolean), versions: [], program: stream, created: windchillFeatureTitle(stream, release) }, candidates, threshold)
    : boardMatch({ names: [release.name, ...(release.parts ?? []).map((part) => part.name)], versions: [release.release, ...(release.parts ?? []).map((part) => part.release)], program: stream, created: windchillFeatureTitle(stream, release) }, candidates, threshold)

// A release of a Release Details view (IOCC, Content, Tool Validations) → QMS-0025, by the same search (QV-46): the
// release name — and, with a group (IOCC's Type of Release), the group and name together — with its number, the stream
// as the program; created is the title Create Feature gives the release, a 100% match when found on the board.
// stream: the stream's name (QV-46, SE-13), never the connection's view name; viewName: the page's view name, whose
// titles (written by earlier versions) still count as 100%.
// CMR-08: Content / Model Releases (prefixFree) titles new Features with the release name only; a board title starting
// "Content | " or "Content / Model Releases | " is compared without it, and the earlier titles ("Content | <name>",
// "Content | <name> | <release>", and the view name's) still count as 100%, so nothing already created is made twice.
export const contentTitlePrefix = /^\s*content(?:\s*\/\s*model\s+releases)?\s*\|\s*/i
export const releaseBoardMatch = (release: { name: string; release: string; group?: string }, stream: string, created: string, candidates: DpBoardCandidates, threshold = 80, viewName?: string, prefixFree = false): BoardMatch =>
  boardMatch({ names: [release.name, [release.group, release.name].filter(Boolean).join(' ')], versions: [release.release], program: stream, created, ...(prefixFree ? { stripPrefix: contentTitlePrefix } : {}),
    alsoCreated: [...(viewName && viewName.trim() !== stream.trim() ? [releaseEntryTitle(viewName, release)] : []), ...(prefixFree ? [releaseEntryTitle(stream, release)] : [])] }, candidates, threshold)
