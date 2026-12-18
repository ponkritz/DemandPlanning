





import { type NamingPattern } from './namingPatterns.ts'
import type { AppState, AzureWorkItem } from './domain'



import { releaseFor } from './releasePath.ts'
import { type ReleaseRule } from './streams.ts'
import { isMonthTask, timeWritingStoryIds } from './azureInsights.ts'
import { normalizeReleaseSourceSettings, type ReleaseEntry, type ToolValidationsSettings } from './releaseSettings.ts'
import { approvalMonthOf, viewMonthOf } from './releaseQuery.ts'
export * from './releaseSettings.ts'
export * from './releaseQuery.ts'

// QV-64: the releases of a month as a stream's Releases table lists them and Pulse Check counts them (Content: one per
// Title or naming pattern; Tool Validations: one per tool) — its documents approved in the month, else changed in it.
export function monthReleaseCount(items: AzureWorkItem[], month: string, rule?: ReleaseRule, patterns?: NamingPattern[], timeZone?: string, area?: string[]) {
  return releaseRegister(items.filter((item) => viewMonthOf(item, timeZone) === month), [], { rule, patterns, area }).length
}

// Releases completed in a month: those whose approval date falls in it.
export function completedReleases(register: ReleaseEntry[], month: string) {
  return register.filter((release) => release.approvalMonth === month).sort((a, b) => (a.approvalDate ?? '').localeCompare(b.approvalDate ?? '') || a.key.localeCompare(b.key, undefined, { numeric: true }))
}

// One row per release (name + release from the documents' paths), no grouping by stream: document count, the latest
// approval date, and whether the Time Writing backlog tracks it: a Feature whose title names it (see tracksRelease).
// A Feature whose title matches several releases goes to the one with the longest name ("Dose Planning Lite 1.0"
// tracks Dose Planning Lite, not Dose Planning); stories and tasks do not attach releases to Features.
// Planned and booked hours: Original Estimate and Completed Work, all months, on the Time Writing Tasks (month Tasks
// or Tasks under a Time Writing story) under the Features that track the release; each Task is counted once.
// A Feature tracks a release when its title, in any order and format, names the release's name as whole words and its
// exact version: "Art-A, Dose Planning, v.1.1.0.1", "DP | Dose Planning | v1.1.0.1" or "Dose Planning Release 1.1.0.1".
// The version may carry "v", "v." or "Rel"/"Release" in front but no other digits around it, so 1.1.0.1 never matches
// 1.1.0.2, 1.1.0.10 or 11.1.0.1; trailing zero parts do not count (3.1 = 3.1.0.0). Extra words (an Art, a program)
// are allowed.
const words = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Versions are equal when they differ only by trailing zero parts: 3 = 3.0.0.0, 3.1 = 3.1.0.0, 3.1.1 = 3.1.1.0.
// A version with other characters (e.g. 1.0-beta) is compared as written.
export function normalizeVersion(version: string) {
  const text = version.trim().toLowerCase().replace(/^v\.?\s*/, '')
  if (!/^\d+(\.\d+)*$/.test(text)) return text
  const parts = text.split('.').map((part) => String(Number(part)))
  while (parts.length > 1 && parts.at(-1) === '0') parts.pop()
  return parts.join('.')
}
const versionToken = /(^|[^\d.])(?:v\.?\s*|rel(?:ease)?\s*[-_:.]?\s*)?(\d+(?:\.\d+)*)(?![\d.]*\d)/gi
export function tracksRelease(title: string, name: string, release: string) {
  // QV-52: a release named by a Title alone (Content) is tracked by a Feature whose title holds that Title.
  if (name.trim() && !release.trim()) return words(title).includes(words(name))
  if (!name.trim() || !release.trim() || !words(title).includes(words(name))) return false
  const wanted = normalizeVersion(release)
  if (!/^\d+(\.\d+)*$/.test(wanted)) return new RegExp(`(^|[^\\d.])(?:v\\.?\\s*|rel(?:ease)?\\s*[-_:.]?\\s*)?${escapeRegExp(release.trim())}(?![\\d.]*\\d)`, 'i').test(title)
  return [...title.matchAll(versionToken)].some((match) => normalizeVersion(match[2]) === wanted)
}
// The Feature title the app creates for a release, in the exact form tracksRelease maps back.
// CP's Create Feature title holds only the release name and number: "Care Pathways | 3.2" (QV-40). The number is
// written as it is, without a "v" in front (BKL-24); Features titled with "v" still match (tracksRelease).
export const releaseOnlyTitle = (name: string, release: string) => release.trim() ? `${name.trim()} | ${release.trim()}` : name.trim()
export const releaseFeatureTitle = (stream: string, name: string, release: string) => release.trim() ? `${stream.trim()} | ${name.trim()} | ${release.trim()}` : `${stream.trim()} | ${name.trim()}`
// QV-46: the Create Feature title of a release of a release table — stream: the stream's name (SE-13), e.g. "Content".
export const releaseEntryTitle = (stream: string, release: { group?: string; name: string; release: string }) => releaseFeatureTitle(stream, [release.group, release.name].filter(Boolean).join(' '), release.release)
// CMR-08: the Create Feature title of a release of Content / Model Releases — the release name only, then its number
// when it has one ("<release name>", "<model folder> <number>"), no stream prefix (the Feature sits under its Epic).
export const plainReleaseTitle = (release: { name: string; release: string }) => [release.name.trim(), release.release.trim()].filter(Boolean).join(' ')

// Fuzzy match of a QMS-0025 Feature title to a release, 0–100. Name score: 1 when the name is found whole in the title
// or one of its "|" parts ignoring spaces and punctuation ("RSGMS" in "RS GMS Viewer", "RS-GMS" in "RSGMS"), else the
// best bigram similarity to the title or a part; then scaled by the share of the name's telling words found in the
// title, so a name with words the title lacks ("Dose Planning Lite" vs "Dose Planning") cannot score as a full match.
// Weighed 60/40 with the version: the exact version 1, the same major.minor 0.25, the same major 0.1 — a Feature of
// the right name but another version stays below the threshold. The version only counts when the name scores at
// least 50%; without a release number only the name counts.
const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '')
const bigrams = (text: string) => { const clean = squash(text); const list: string[] = []; for (let index = 0; index < clean.length - 1; index += 1) list.push(clean.slice(index, index + 2)); return list }
// The bigrams of a text counted once (PERF: a title or name is compared with many others).
interface Pairs { counts: Map<string, number>; total: number }
const pairsOf = (list: string[]): Pairs => { const counts = new Map<string, number>(); for (const pair of list) counts.set(pair, (counts.get(pair) ?? 0) + 1); return { counts, total: list.length } }
// Dice coefficient of two counted bigram lists: the pairs both have (each as often as the one with fewer has it).
function pairSimilarity(x: Pairs, y: Pairs) {
  const [small, large] = x.counts.size <= y.counts.size ? [x.counts, y.counts] : [y.counts, x.counts]
  let both = 0; for (const [pair, count] of small) { const other = large.get(pair); if (other) both += Math.min(count, other) }
  return 2 * both / (x.total + y.total)
}
export function similarity(a: string | string[], b: string) {
  const x = Array.isArray(a) ? a : bigrams(a), y = bigrams(b)
  if (!x.length || !y.length) return typeof a === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase() && a.trim() ? 1 : 0
  return pairSimilarity(pairsOf(x), pairsOf(y))
}
const commonWords = new Set(['release', 'releases', 'notes', 'note', 'project', 'name', 'version', 'the', 'and', 'for', 'of', 'verification', 'specification', 'report', 'document', 'design', 'history', 'file', 'index', 'dhfi', 'time', 'writing', 'feature'])
// Words that tell releases apart: not numbers, not one or two letters, not common words of document and Feature titles.
const tellingWords = (text: string) => words(text).trim().split(' ').filter((word) => word.length > 2 && !/^\d+$/.test(word) && !commonWords.has(word))
const versionPattern = /\bv?\d+(\.\d+)+\b/gi
// A Feature title prepared once for matching against many releases: its "|" parts without versions (squashed and as
// telling words), the squashed title and its versions.
export interface PreparedTitle { title: string; parts: { text: string; flat: string; words: string[]; pairs: Pairs }[]; flat: string; versions: string[][] }
export function prepareTitle(title: string): PreparedTitle {
  const parts = [title, ...title.split('|')].map((part) => part.replace(versionPattern, ' ').trim()).filter(Boolean).map((text) => ({ text, flat: squash(text), words: tellingWords(text), pairs: pairsOf(bigrams(text)) }))
  return { title, parts, flat: squash(title), versions: [...title.matchAll(versionToken)].map((match) => normalizeVersion(match[2]).split('.')) }
}
const prepared = (title: string | PreparedTitle) => typeof title === 'string' ? prepareTitle(title) : title
// A release name (with its group) prepared once: its telling words, squashed form and bigrams.
export interface PreparedName { label: string; words: string[]; wanted: string; bigrams: string[]; pairs: Pairs }
export function prepareName(name: string, group?: string): PreparedName {
  const label = [group, name].filter(Boolean).join(' ')
  const list = bigrams(label)
  return { label, words: tellingWords(label), wanted: squash(label.replace(versionPattern, ' ')), bigrams: list, pairs: pairsOf(list) }
}
const preparedName = (name: string | PreparedName) => typeof name === 'string' ? prepareName(name) : name
export function nameScore(title: string | PreparedTitle, name: string | PreparedName) {
  const ready = prepared(title), readyName = preparedName(name), { words: nameWords, wanted } = readyName
  // A name of numbers, common words or one or two letters ("PM") identifies a Feature only as a whole "|" part.
  if (!nameWords.length) return wanted.length >= 2 && ready.parts.some((part) => part.flat === wanted) ? 1 : 0
  const coverage = nameWords.filter((word) => ready.flat.includes(word)).length / nameWords.length
  if (!coverage) return 0
  const whole = wanted.length >= 3 && ready.parts.some((part) => part.flat.includes(wanted))
  // As similarity(name bigrams, part text): an empty side scores 0 (a name with bigrams never equals an empty part).
  const base = whole ? 1 : Math.max(...ready.parts.map((part) => readyName.pairs.total && part.pairs.total ? pairSimilarity(readyName.pairs, part.pairs) : 0))
  // Extra telling words in the title's closest part count a little against it: "Dose Planning Lite" is not the first
  // choice for Dose Planning when a plain "Dose Planning" Feature exists.
  const holding = whole ? ready.parts.filter((part) => part.flat.includes(wanted)) : ready.parts
  const extra = Math.min(...holding.map((part) => part.words.filter((word) => !wanted.includes(word)).length))
  return base * coverage * Math.max(0.8, 1 - 0.05 * extra)
}
export function matchScore(title: string | PreparedTitle, name: string | PreparedName, release: string, group?: string) {
  const ready = prepared(title)
  return versionedScore(ready, nameScore(ready, typeof name === 'string' ? prepareName(name, group) : name), release)
}
// matchScore from a name score already worked out (the same name is tried with several versions).
export function versionedScore(ready: PreparedTitle, score: number, release: string) {
  if (!release.trim()) return Math.round(score * 100)
  // The version only counts once the name matches: a shared version number alone never makes a match.
  if (score < 0.5) return Math.round(score * 60)
  const wanted = normalizeVersion(release).split('.')
  const versionScore = Math.max(0, ...ready.versions.map((found) => found.join('.') === wanted.join('.') ? 1 : found[0] === wanted[0] && (found[1] ?? '0') === (wanted[1] ?? '0') ? 0.25 : found[0] === wanted[0] ? 0.1 : 0))
  return Math.round((score * 0.6 + versionScore * 0.4) * 100)
}

// rule: how the stream reads its releases (streams.ts); fuzzy: match Features by matchScore, the best one tracking the
// release when it reaches the threshold (%), instead of the exact rule.
// area: a custom stream “Like IOCC” groups by the Area Path segment after its own name (STR-03).
export interface RegisterOptions { rule?: ReleaseRule; fuzzy?: boolean; threshold?: number; patterns?: NamingPattern[]; area?: string[] }
export function releaseRegister(source: AzureWorkItem[] | undefined, backlog: AzureWorkItem[], options: RegisterOptions = {}): ReleaseEntry[] {
  const entries = new Map<string, ReleaseEntry>()
  for (const item of source ?? []) {
    const found = releaseFor(item, options.rule, options.patterns, options.area)
    if (!found) continue
    const key = `${found.group ?? ''}\u0000${found.name}\u0000${normalizeVersion(found.release)}`.toLowerCase()
    const entry = entries.get(key) ?? { key: [found.group, found.name, found.release].filter(Boolean).join(' '), ...(found.group ? { group: found.group } : {}), name: found.name, release: found.release, documents: 0, items: [], tracked: false, trackedBy: [], features: [], planned: 0, booked: 0, hourTasks: 0 }
    entry.documents += 1; entry.items.push(item)
    if (item.approvalDate && (!entry.approvalDate || item.approvalDate > entry.approvalDate)) { entry.approvalDate = item.approvalDate; entry.approvalMonth = approvalMonthOf(item.approvalDate) }
    entries.set(key, entry)
  }
  return attachFeatures([...entries.values()], backlog, options)
}

// Planned and booked hours of Features (QV-65): Original Estimate and Completed Work, all months, on the Time Writing
// Tasks (month Tasks, or Tasks under a Time Writing story) whose nearest Feature above them is one of the Features;
// each Task once; removed items do not count. The board is read once: the result answers for any list of Feature IDs.
// Used for the releases matched by name (attachFeatures) and for the releases matched on QMS-0025 (DP, CP, Windchill).
export interface FeatureHours { planned: number; booked: number; hourTasks: number }
export function timeWritingHours(backlog: AzureWorkItem[]): (featureIds: readonly number[]) => FeatureHours {
  const live = backlog.filter((item) => item.state.trim().toLowerCase() !== 'removed')
  const byId = new Map(live.map((item) => [item.id, item]))
  const featureOf = (item: AzureWorkItem) => { let current: AzureWorkItem | undefined = item; for (let depth = 0; current && depth < 8; depth += 1) { if (current.workItemType === 'Feature') return current; current = current.parentId == null ? undefined : byId.get(current.parentId) } return undefined }
  const storyIds = timeWritingStoryIds(live)
  const hours = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
  const byFeature = new Map<number, Map<number, AzureWorkItem>>()
  for (const task of live) {
    if (task.workItemType !== 'Task' || !(isMonthTask(task) || (task.parentId != null && storyIds.has(task.parentId)))) continue
    const feature = featureOf(task)
    if (!feature) continue
    const tasks = byFeature.get(feature.id) ?? new Map<number, AzureWorkItem>()
    tasks.set(task.id, task); byFeature.set(feature.id, tasks)
  }
  return (featureIds: readonly number[]): FeatureHours => {
    const tasks = new Map<number, AzureWorkItem>()
    for (const id of new Set(featureIds)) for (const [key, task] of byFeature.get(id) ?? []) tasks.set(key, task)
    let planned = 0, booked = 0
    for (const task of tasks.values()) { planned += hours(task.originalEstimate); booked += hours(task.completedWork) }
    return { planned, booked, hourTasks: tasks.size }
  }
}

// The Features tracking each release (exact rule, or the best fuzzy match at the threshold) and their Time Writing
// hours, for release entries read from any source (document paths, or the Pedestal register — see dpReleases).
export function attachFeatures(entries: ReleaseEntry[], backlog: AzureWorkItem[], options: RegisterOptions = {}): ReleaseEntry[] {
  // Exact match: a Feature title in segments split by "|" with one segment equal to the name and one equal to the
  // release ("v", "Release" or "Rel" in front allowed), e.g. "DP | Dose Planning | v1.1.0.1". No partial or nearby
  // numbers, and stories or tasks naming a release do not attach it to whatever Feature they sit under.
  const names = (text: string, entry: ReleaseEntry) => tracksRelease(text, entry.name, entry.release)
  const live = backlog.filter((item) => item.state.trim().toLowerCase() !== 'removed')
  const hoursOf = timeWritingHours(backlog)
  // Each Feature counts for the release(s) with the longest name its title matches.
  const features = live.filter((item) => item.workItemType === 'Feature')
  const bestNameLength = new Map<number, number>()
  if (!options.fuzzy) for (const feature of features) for (const entry of entries) if (names(feature.title, entry)) bestNameLength.set(feature.id, Math.max(bestNameLength.get(feature.id) ?? 0, entry.name.trim().length))
  const threshold = options.threshold ?? 80
  // Fuzzy: each Feature title is prepared once; only Features sharing a word (or the squashed name) with a release are scored.
  const readyFeatures = options.fuzzy ? features.map((feature) => ({ feature, ready: prepareTitle(feature.title) })) : []
  const candidates = (name: PreparedName) => { const whole = name.wanted.length >= 3 ? readyFeatures.filter(({ ready }) => ready.flat.includes(name.wanted)) : []; return whole.length ? whole : readyFeatures.filter(({ ready }) => name.words.length ? name.words.some((word) => ready.flat.includes(word)) : ready.parts.some((part) => part.flat === name.wanted)) }
  return entries.map((entry) => {
    const name = options.fuzzy ? prepareName(entry.name, entry.group) : undefined
    const best = name ? candidates(name).map(({ feature, ready }) => ({ feature, score: matchScore(ready, name, entry.release) })).sort((a, b) => b.score - a.score || a.feature.id - b.feature.id)[0] : undefined
    const tracking = options.fuzzy ? best && best.score >= threshold ? [best.feature] : [] : features.filter((feature) => names(feature.title, entry) && bestNameLength.get(feature.id) === entry.name.trim().length).sort((a, b) => a.id - b.id)
    const trackedBy = tracking
    const { planned, booked, hourTasks } = hoursOf(tracking.map((feature) => feature.id))
    return { ...entry, ...(best ? { match: best } : {}), tracked: trackedBy.length > 0, trackedBy, features: tracking, planned, booked, hourTasks }
  }).sort((a, b) => a.name.localeCompare(b.name) || b.release.localeCompare(a.release, undefined, { numeric: true }))
}

// TVL-20, TVL-33: the Tool Validations queries settings changed (Stream mapping → Tool Validations queries, or Add query
// with its category confirmed), with an audit entry; an empty value removes the setting (Automatic / the default).
export function withToolValidationsSettings(state: AppState, next: ToolValidationsSettings, detail: string): AppState {
  const current = normalizeReleaseSourceSettings(state.releaseSourceSettings)
  const merged = { ...(current.toolValidations ?? {}), ...next }
  const clean = Object.fromEntries(Object.entries(merged).filter(([, value]) => value)) as ToolValidationsSettings
  state.releaseSourceSettings = { ...current, toolValidations: Object.keys(clean).length ? clean : undefined }
  state.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings', entityId: 'tool-validations', detail })
  return state
}
