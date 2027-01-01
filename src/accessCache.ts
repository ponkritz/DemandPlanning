import { parseAccess, type AccessPolicy } from './access.ts'

// CON-101: the last policy read from Git, kept in this browser so it still applies while Git storage is not connected here.
// It belongs to one repository, branch and file (scope): another repository never gets its roles — until that one's own
// file is read, the app is read-only there. Without a scope (Git storage not connected) the last one read applies.
const cacheKey = 'demand-planning-access-v1', scopeKey = 'demand-planning-access-scope-v1'
export function cachedPolicy(scope: string): AccessPolicy | null {
  try {
    const text = localStorage.getItem(cacheKey)
    return text && (!scope || localStorage.getItem(scopeKey) === scope) ? parseAccess(text) : null
  } catch { return null }
}
export function cachePolicy(scope: string, text: string | null) {
  try {
    if (text == null) { localStorage.removeItem(cacheKey); localStorage.removeItem(scopeKey); return }
    localStorage.removeItem(scopeKey) // never the new roles under the old scope, also when the next write fails
    localStorage.setItem(cacheKey, text); localStorage.setItem(scopeKey, scope)
  } catch { /* storage unavailable */ }
}
