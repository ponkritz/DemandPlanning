import { assertNotViewingAs } from './viewAs.ts'
import { fileSha, GitConflictError, listEntries, planningData, readPlanningFile, readTextFile, type Fetch, type GitConfig, type PlanningData, gitFetch } from './gitStorage.ts'
import { commitFiles } from './gitTrees.ts'
import type { BaselineRule, ReleaseScope } from './baseline.ts'
import { replacedCapacityValues, type ReplacedValue, type ResourceProfile } from './capacity.ts'
import type { AppState } from './domain'
import type { Action } from './access.ts'

// GIT-41…GIT-45: the shared planning data kept as one JSON file per part, in the folder `setup/` next to the configured
// data file (Git storage → Data file, `planning-data.json` by default). Each part file has a small header (schema 1 and
// its part) and the same field the single file had, written with sorted keys and 2-space indents, so a Git diff shows
// exactly what changed. The single file is read only while no part file exists; the first save writes every part in one
// commit and leaves the single file as it is (a stale backup for older apps); later saves write only the parts that
// changed. Nothing of a token or PAT is ever in a part: each holds only its normalised field of the planning data.

export type PlanningPart = 'people' | 'capacity' | 'baseline-rules' | 'release-scopes' | 'setup-links' | 'table-defaults' | 'release-sources'
type PartKey = Exclude<keyof PlanningData, 'schema'>
export interface PartFile { part: PlanningPart; file: string; key: PartKey; label: string }
export const planningParts: readonly PartFile[] = [
  { part: 'people', file: 'people.json', key: 'resourceProfiles', label: 'People' },
  { part: 'capacity', file: 'capacity.json', key: 'capacitySettings', label: 'Capacity settings' },
  { part: 'baseline-rules', file: 'baseline-rules.json', key: 'baselineRules', label: 'Baseline rules' },
  { part: 'release-scopes', file: 'release-scopes.json', key: 'releaseScopes', label: 'Release scopes' },
  { part: 'setup-links', file: 'setup-links.json', key: 'setupLinks', label: 'Setup links' },
  { part: 'table-defaults', file: 'table-defaults.json', key: 'tableDefaults', label: 'Table defaults' },
  { part: 'release-sources', file: 'release-sources.json', key: 'releaseSourceSettings', label: 'Release-source settings' },
]
// GIT-69: the rights of which a person needs one to save a part — those of the Admin sections that change it. A part no page
// changes any more (Baseline rules, Release scopes) needs the right of the shared setup in Git.
export const partRights: Record<PlanningPart, readonly Action[]> = {
  people: ['people.edit'],
  capacity: ['capacity.settings', 'capacity.rules', 'capacity.time', 'capacity.periods', 'people.capacityRoles'],
  'baseline-rules': ['storage.shared'],
  'release-scopes': ['storage.shared'],
  'setup-links': ['layout.defaults', 'streams.manage'],
  'table-defaults': ['layout.defaults'],
  'release-sources': ['streams.manage', 'streams.options'],
}
const blankPlanning = (): PlanningData => planningData({ baselineRules: [], releaseScopes: [], resourceProfiles: {} })
// The planning data a save may write: each part the person may not change as it was loaded (loaded; null: nothing in Git).
export function keepAllowed(data: PlanningData, loaded: PlanningData | null, may: (part: PlanningPart) => boolean): PlanningData {
  const base = loaded ?? blankPlanning(), next = { ...data } as Record<string, unknown>
  for (const { part, key } of planningParts) if (!may(part)) { if (base[key] === undefined) delete next[key]; else next[key] = base[key] }
  return planningData(next as unknown as PlanningData)
}
// The changed parts a save leaves out, and whether a changed part is left to save.
export function changedParts(data: PlanningData, loaded: PlanningData | null, may: (part: PlanningPart) => boolean) {
  const base = loaded ?? blankPlanning()
  const changed = planningParts.map(({ part }) => part).filter((part) => serializePart(data, part) !== serializePart(base, part))
  return { allowed: changed.filter(may), leftOut: changed.filter((part) => !may(part)) }
}
export const setupFolderName = 'setup'
const folderOfPath = (path: string = '') => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
// The part files' folder: `setup` in the folder of the configured data file.
export function setupFolderOf(planningPath: string) { const folder = folderOfPath(planningPath); return folder ? `${folder}/${setupFolderName}` : setupFolderName }
export const partPath = (planningPath: string, part: PlanningPart) => `${setupFolderOf(planningPath)}/${planningParts.find((entry) => entry.part === part)!.file}`
export const partPaths = (planningPath: string) => planningParts.map((entry) => partPath(planningPath, entry.part))
export function partOfPath(path: string, planningPath?: string): PartFile | null {
  if (planningPath == null) return null
  const folder = setupFolderOf(planningPath)
  if (!path.startsWith(`${folder}/`)) return null
  return planningParts.find((entry) => entry.file === path.slice(folder.length + 1)) ?? null
}
// A file of the planning data: a part file, or the single file (read while there are no part files).
export const isPlanningPath = (path: string, planningPath: string) => path === planningPath || partOfPath(path, planningPath) != null

// Objects with their keys sorted (arrays keep their order: the order of rules, scopes and holidays is the data's).
export function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]))
}
// One part of the planning data as its file's text: the header first, then the part's field (left out when unset,
// as in the single file).
export function serializePart(data: PlanningData, part: PlanningPart): string {
  const { key } = planningParts.find((entry) => entry.part === part)!
  const value = data[key]
  return `${JSON.stringify({ schema: 1, part, ...(value === undefined ? {} : { [key]: sortKeys(value) }) }, null, 2)}\n`
}
export function splitPlanning(data: PlanningData): Record<PlanningPart, string> {
  return Object.fromEntries(planningParts.map(({ part }) => [part, serializePart(data, part)])) as Record<PlanningPart, string>
}
// A part file's field; a file that is not JSON or not this part (schema 1) loads nothing (GIT-05).
export function parsePart(text: string, part: PlanningPart): unknown {
  const { key, file } = planningParts.find((entry) => entry.part === part)!
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new Error(`${setupFolderName}/${file} in Git is not valid JSON. Fix or revert it in the repository; nothing was loaded.`) }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || (raw as { schema?: unknown }).schema !== 1 || (raw as { part?: unknown }).part !== part) throw new Error(`${setupFolderName}/${file} in Git is not a Demand Planning ${part} file (schema 1). Nothing was loaded.`)
  return (raw as Record<string, unknown>)[key]
}
// The planning data from its part files (a missing part: null). The same normalisers as the single file (planningData);
// a missing part is that part's default — empty rules, scopes and people; capacity settings and Table defaults left
// as this browser has them; no setup links and no release-source settings (GIT-14: always the shared copy's).
export function joinPlanning(texts: Partial<Record<PlanningPart, string | null>>): { data: PlanningData; missing: PlanningPart[]; replaced: ReplacedValue[] } {
  const value = (part: PlanningPart) => { const text = texts[part]; return text == null ? undefined : parsePart(text, part) }
  const missing = planningParts.filter(({ part }) => texts[part] == null).map(({ part }) => part)
  const rules = value('baseline-rules'), capacity = value('capacity'), tableDefaults = value('table-defaults')
  const data = planningData({ baselineRules: (Array.isArray(rules) ? rules : []) as BaselineRule[], releaseScopes: value('release-scopes') as ReleaseScope[], resourceProfiles: value('people') as Record<string, ResourceProfile>, capacitySettings: capacity == null ? undefined : capacity as AppState['capacitySettings'], setupLinks: value('setup-links'), tableDefaults: tableDefaults ?? undefined, releaseSourceSettings: value('release-sources') })
  return { data, missing, replaced: replacedCapacityValues(capacity) }
}
export const partLabels = (parts: PlanningPart[]) => parts.map((part) => planningParts.find((entry) => entry.part === part)!.label)

// What was read: where the planning data came from and the version of each of its files, the base of the next save.
// mode 'split': the part files (versions by part path, texts as read); 'single': the single file (no part file yet);
// 'none': neither exists.
export interface PlanningBase { mode: 'split' | 'single' | 'none'; versions: Record<string, string | null>; texts: Partial<Record<PlanningPart, string>>; singleSha: string | null }
// replaced (SET-81): the capacity values read from Git that were not valid, with the value used instead.
export interface PlanningRead extends PlanningBase { data: PlanningData | null; missing: PlanningPart[]; replaced: ReplacedValue[] }
export const emptyBase = (): PlanningBase => ({ mode: 'none', versions: {}, texts: {}, singleSha: null })

// GIT-42: the part files when there is at least one (one folder listing, then each part file); else the single file.
export async function readPlanning(config: GitConfig, token: string, fetchImpl: Fetch = gitFetch): Promise<PlanningRead> {
  const folder = setupFolderOf(config.path)
  const listing = (await listEntries({ ...config, path: folder }, token, fetchImpl)).filter((entry) => entry.type === 'file')
  const present = planningParts.filter((entry) => listing.some((file) => file.path === `${folder}/${entry.file}`))
  if (!present.length) {
    const single = await readPlanningFile(config, token, fetchImpl)
    return { mode: single.data ? 'single' : 'none', data: single.data, singleSha: single.sha, versions: Object.fromEntries(partPaths(config.path).map((path) => [path, null])), texts: {}, missing: [], replaced: single.replaced ?? [] }
  }
  const versions: Record<string, string | null> = Object.fromEntries(partPaths(config.path).map((path) => [path, null]))
  const texts: Partial<Record<PlanningPart, string>> = {}
  await Promise.all(present.map(async ({ part }) => {
    const path = partPath(config.path, part)
    const file = await readTextFile({ ...config, path }, token, fetchImpl)
    versions[path] = file.sha
    if (file.text != null) texts[part] = file.text
  }))
  const { data, missing, replaced } = joinPlanning(texts)
  return { mode: 'split', data, versions, texts, singleSha: null, missing, replaced }
}

// The version (blob sha) Git gives a text: the version of a part file just written, without reading it back.
export async function blobSha(text: string): Promise<string> {
  const body = new TextEncoder().encode(text)
  const all = new Uint8Array([...new TextEncoder().encode(`blob ${body.length}\0`), ...body])
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
const conflict = () => new GitConflictError('The planning data changed in Git since it was loaded here. Load the latest version, then make your change again.')

// The parts a save writes: all on the first save, then those whose text changed or whose file is missing.
const partsToWrite = (path: string, next: Record<PlanningPart, string>, base: PlanningBase): PlanningPart[] =>
  planningParts.map(({ part }) => part).filter((part) => base.mode !== 'split' || base.versions[partPath(path, part)] == null || base.texts[part] !== next[part])
export const unsavedParts = (path: string, data: PlanningData, base: PlanningBase) => partsToWrite(path, splitPlanning(data), base)

// GIT-43, GIT-44: Save to Git as ONE commit (Git Data API, gitTrees.commitFiles) of the part files to write — every part
// on the first save (from the single file, or when nothing exists yet), afterwards only the parts whose text changed
// (and a part file that is missing). The single file is never written. Conflict check at the commit the save is made on:
// a part to write must still have the version loaded here; on the first save no part file may exist yet (someone else
// moved first) and the single file must still be the version loaded here. Null when nothing differs.
export async function writePlanning(config: GitConfig, token: string, data: PlanningData, base: PlanningBase, message: string | ((written: PlanningPart[]) => string), fetchImpl: Fetch = gitFetch, rights?: { loaded: PlanningData | null; may: (part: PlanningPart) => boolean }): Promise<{ commitUrl: string; base: PlanningBase; written: PlanningPart[] } | null> {
  assertNotViewingAs()
  // GIT-69: a part the person may not change is written only by the move from the single file, as it was loaded.
  const next = splitPlanning(rights ? keepAllowed(data, rights.loaded, rights.may) : data)
  const folder = setupFolderOf(config.path)
  const written = partsToWrite(config.path, next, base).filter((part) => !rights || rights.may(part) || (base.mode === 'single' && planningParts.some((entry) => rights.may(entry.part))))
  if (!written.length) return null
  const result = await commitFiles({ ...config, path: '' }, token, async (commit) => {
    const at = { ...config, branch: commit }
    const listing = await listEntries({ ...at, path: folder }, token, fetchImpl)
    const now = (path: string) => listing.find((entry) => entry.path === path && entry.type === 'file')?.sha ?? null
    if (base.mode === 'split') {
      if (written.some((part) => now(partPath(config.path, part)) !== (base.versions[partPath(config.path, part)] ?? null))) throw conflict()
    } else {
      if (partPaths(config.path).some((path) => now(path) != null)) throw conflict()
      if ((await fileSha(at, token, fetchImpl)) !== base.singleSha) throw conflict()
    }
    return { files: Object.fromEntries(written.map((part) => [partPath(config.path, part), next[part]])), message: (typeof message === 'string' ? message : message(written)).trim() || 'Update planning data' }
  }, fetchImpl)
  const versions = { ...base.versions }, texts = { ...base.texts }
  for (const part of written) { versions[partPath(config.path, part)] = await blobSha(next[part]); texts[part] = next[part] }
  return { commitUrl: result.commitUrl, base: { mode: 'split', versions, texts, singleSha: base.singleSha }, written }
}
