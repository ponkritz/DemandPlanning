import { parseViews, serializeViews, type PersonalViews } from './personalViews.ts'
import { GitConflictError } from './gitStorage.ts'

// GIT-77 (M02-038): one save of a person's own views. When someone (the same person on another computer) saved them
// meanwhile, the changes made here are made again on the newer views, never the whole older file written over them.
export type ViewEdit = (views: PersonalViews) => PersonalViews
export const applyEdits = (views: PersonalViews, edits: readonly ViewEdit[]) => edits.reduce((now, edit) => edit(now), views)
export async function savePersonalViews(views: PersonalViews, edits: readonly ViewEdit[], sha: string | null, files: { read: () => Promise<{ text: string | null; sha: string | null }>; write: (text: string, sha: string | null) => Promise<{ sha: string | null }> }) {
  let next = views, version = sha
  for (let attempt = 0; ; attempt += 1) {
    try { return { views: next, sha: (await files.write(serializeViews(next), version)).sha } } catch (failure) {
      if (!(failure instanceof GitConflictError) || attempt >= 2) throw failure
      const fresh = await files.read()
      version = fresh.sha; next = applyEdits(fresh.text == null ? views : parseViews(fresh.text), edits)
    }
  }
}

// GIT-77: what was changed here and not yet saved to Git when the window closed, made again on the newer views: only the
// pages, filters and menu that differ from the copy the changes started from.
export function changedSince(before: PersonalViews, after: PersonalViews): ViewEdit | null {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const differing = (a: Record<string, unknown>, b: Record<string, unknown>) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => !same(a[key], b[key]))
  const sections = differing(before.sections, after.sections), filters = differing(before.filters, after.filters), menu = !same(before.menu, after.menu)
  if (!sections.length && !filters.length && !menu) return null
  const take = <T,>(now: Record<string, T>, from: Record<string, T>, keys: string[]) => { const next = { ...now }; for (const key of keys) { if (key in from) next[key] = from[key]; else delete next[key] } return next }
  return (views) => ({ ...views, sections: take(views.sections, after.sections, sections), filters: take(views.filters, after.filters, filters), ...(menu ? { menu: after.menu } : {}) })
}
