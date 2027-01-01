import type { AzureWorkItem } from './domain'
import type { ReleaseEntry } from './releaseSettings.ts'
import { fieldOf } from './fieldOf.ts'
import { dpFeatureTitle, dpServiceOf, dpVersionOf, type BoardHit } from './dpBoardMatch.ts'
import { bulkSetFor, type EpicSetup, type ReleaseTypeSetup } from './featureSetup.ts'
import { detectClassification, type ClassRule } from './epicSetup.ts'

// DP releases (Release Details → DP, under the DP bulk creation Epic, QV-59): the release type from the version and the
// plan for creating their Features in bulk. Who each Feature is assigned to is chosen in the pop-up (DPF-06).

// DPF-01: x.y.z.a — X.0.0.0 Major, x.y.0.0 Minor (both a Release), x.y.z.0 MLD and x.y.z.a Platform Update (both a PU).
// Missing parts count as 0 ("4.2" is 4.2.0.0); a leading "v" is ignored; anything else has no type.
export type DpReleaseType = 'Major' | 'Minor' | 'MLD' | 'Platform Update'
export function dpReleaseType(version: string): { type: DpReleaseType; kind: 'release' | 'pu' } | null {
  const text = version.trim().replace(/^v/i, '')
  if (!/^\d+(\.\d+){0,3}$/.test(text)) return null
  const [, y = 0, z = 0, a = 0] = text.split('.').map(Number)
  const type: DpReleaseType = a ? 'Platform Update' : z ? 'MLD' : y ? 'Minor' : 'Major'
  return { type, kind: type === 'Major' || type === 'Minor' ? 'release' : 'pu' }
}
export const dpRowVersion = (row: AzureWorkItem) => fieldOf(row, 'Release')?.trim() || dpVersionOf(row)
// DPF-12: the release name of a DP row — its PsName, else the Title without its version.
export const dpRowName = (row: AzureWorkItem) => fieldOf(row, 'PsName')?.trim() || dpServiceOf(row)

// QV-59: IOCC releases in bulk, by the DP rules: the release type from the release number (x.y.z.a), its set (Release or
// PU) from the bulk Epic's Feature setup, a 100% match skipped.
export interface IoccLine { release: ReleaseEntry; title: string; type?: DpReleaseType; classification: string; detected: string; set?: ReleaseTypeSetup; skip: string; note: string }
// DPF-08: classes — the Release Classification picked per row (by release key); classValues — the Epic's list, from
// which the value detected from the release number is prefilled (DPF-11: by the field's rules, classRules; without
// rules by the type's name). The set follows the classification (DPF-07).
export function ioccPlan(releases: ReleaseEntry[], options: { setup?: EpicSetup; featureTitle: (release: ReleaseEntry) => string; featureMatch: (release: ReleaseEntry) => BoardHit | undefined; epicId?: number; classes?: Record<string, string>; classValues?: string[]; classRules?: ClassRule[] }): IoccLine[] {
  return releases.map((release) => {
    const typed = dpReleaseType(release.release), detected = detectClassification({ values: options.classValues ?? [], rules: options.classRules ?? [] }, release.release), classification = options.classes?.[release.key] ?? detected
    const hit = options.featureMatch(release)
    const skip = !options.epicId ? 'no Interoperability bulk Epic is set (Admin → Streams → Bulk creation)'
      : fullMatch(hit) ? `Feature #${hit!.item.id} on QMS-0025 matches it 100%`
      : !options.setup ? 'the Interoperability bulk Epic has no Feature setup (Admin → Feature setup)' : ''
    const set = bulkSetFor(options.setup, classification)
    return { release, title: options.featureTitle(release), classification, detected, ...(typed ? { type: typed.type } : {}), ...(set ? { set } : {}), skip, note: skip ? '' : similarNote(hit) }
  })
}

// DPF-04: what Create Features does for each selected release — or why it is skipped.
// BLK-01: a release whose QMS-0025 Feature matches 100% cannot be selected (and is skipped if it is); a closer-than-the-
// threshold but not exact Feature is named as a note, and the release is still created.
export const fullMatch = (hit: BoardHit | undefined) => Boolean(hit && hit.score >= 100)
export const similarNote = (hit: BoardHit | undefined) => hit && hit.score < 100 ? `a similar Feature #${hit.item.id} (${hit.score}%) exists` : ''
export interface BulkLine { row: AzureWorkItem; title: string; name: string; version: string; type?: DpReleaseType; classification: string; detected: string; set?: ReleaseTypeSetup; skip: string; note: string; hit?: BoardHit }
export function bulkPlan(rows: AzureWorkItem[], options: { setup?: EpicSetup; featureMatch: (row: AzureWorkItem) => BoardHit | undefined; classes?: Record<string, string>; classValues?: string[]; classRules?: ClassRule[] }): BulkLine[] {
  return rows.map((row) => {
    const version = dpRowVersion(row), typed = dpReleaseType(version), detected = detectClassification({ values: options.classValues ?? [], rules: options.classRules ?? [] }, version), classification = options.classes?.[String(row.id)] ?? detected
    const hit = options.featureMatch(row)
    const skip = fullMatch(hit) ? `Feature #${hit!.item.id} on QMS-0025 matches it 100%`
      : !options.setup ? 'the Digital Platform bulk Epic has no Feature setup (Admin → Feature setup)' : ''
    const set = bulkSetFor(options.setup, classification)
    return { row, title: dpFeatureTitle(row), name: dpRowName(row), version, classification, detected, ...(typed ? { type: typed.type } : {}), ...(set ? { set } : {}), skip, note: skip ? '' : similarNote(hit), ...(hit ? { hit } : {}) }
  })
}
