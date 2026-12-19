// NAV-65, GIT-03: the Baselines page was removed (18 Dec 2026). Its data — the estimation rules (baselineRules) and the
// release scopes (releaseScopes) — stays in the shared planning data, read and written as before, so that an older app
// version still shows it; only these normalisers and types are left.
// Baseline = one estimation rule per stream, the same formula for every stream:
//   hours per unit × (base units + units per driver × driver count), capped at an optional maximum
// e.g. CP: 2h × (14 + 11 × assets), Serviceability: 2h × (0 + 1 × documents), max 60h.
// A release's scope (its driver count) is kept as a dated history, so a re-baseline after items are scoped in is
// visible as growth rather than overwriting the original estimate.
export interface BaselineRule { stream: string; hoursPerUnit: number; baseUnits: number; driver: string; unitsPerDriver: number; cap?: number }
export interface ScopeEntry { at: string; drivers: Record<string, number>; reason?: string }
export interface ReleaseScope { release: string; stream: string; history: ScopeEntry[] }

// Illustrative values from the planning conversation; replaced by the exact baseline when it is shared. DP's values
// are placeholders: the uniform formula has no release types (Major/MLD/PU).
export const exampleBaselineRules: BaselineRule[] = [
  { stream: 'DP', hoursPerUnit: 2, baseUnits: 10, driver: 'documents', unitsPerDriver: 1 },
  { stream: 'Serviceability', hoursPerUnit: 2, baseUnits: 0, driver: 'documents', unitsPerDriver: 1, cap: 60 },
  { stream: 'CP', hoursPerUnit: 2, baseUnits: 14, driver: 'assets', unitsPerDriver: 11 },
]

const finite = (value: unknown, min = 0) => { const number = Number(value); return Number.isFinite(number) && number >= min ? number : undefined }
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''

// Rules saved in the earlier shape ({ types, items[] }) are read as the uniform formula: the first line item is kept;
// a rule that only had release types becomes 0h per document, so the editor asks for its formula.
export function normalizeRules(value: unknown): BaselineRule[] {
  if (!Array.isArray(value)) return exampleBaselineRules
  const seen = new Set<string>()
  return value.flatMap((raw): BaselineRule[] => {
    if (!raw || typeof raw !== 'object') return []
    const input = raw as Record<string, unknown>
    const stream = text(input.stream)
    if (!stream || seen.has(stream.toLowerCase())) return []
    seen.add(stream.toLowerCase())
    const legacy = Array.isArray(input.items) ? input.items.find((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && finite((item as Record<string, unknown>).hoursPerUnit) != null) : undefined
    const from = input.hoursPerUnit != null || !legacy ? input : legacy
    const driver = text(from.driver)
    const cap = finite(input.cap)
    return [{ stream, hoursPerUnit: finite(from.hoursPerUnit) ?? 0, baseUnits: finite(from.baseUnits) ?? 0, driver: driver || 'documents', unitsPerDriver: driver ? finite(from.unitsPerDriver) ?? 0 : finite(from.unitsPerDriver) ?? 1, ...(cap ? { cap } : {}) }]
  })
}

export function normalizeScopes(value: unknown): ReleaseScope[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((raw): ReleaseScope[] => {
    if (!raw || typeof raw !== 'object') return []
    const input = raw as Record<string, unknown>
    const release = text(input.release), stream = text(input.stream)
    const history = (Array.isArray(input.history) ? input.history : []).flatMap((item): ScopeEntry[] => {
      if (!item || typeof item !== 'object') return []
      const entry = item as Record<string, unknown>
      if (!Number.isFinite(Date.parse(text(entry.at)))) return []
      const drivers: Record<string, number> = {}
      if (entry.drivers && typeof entry.drivers === 'object' && !Array.isArray(entry.drivers)) for (const [name, count] of Object.entries(entry.drivers)) { const value = finite(count); if (name.trim() && value != null) drivers[name.trim()] = value }
      return [{ at: text(entry.at), drivers, ...(text(entry.reason) ? { reason: text(entry.reason) } : {}) }]
    }).sort((a, b) => a.at.localeCompare(b.at))
    return release && stream && history.length ? [{ release, stream, history }] : []
  })
}
