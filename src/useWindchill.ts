import { useState } from 'react'
import { cleanSetup, loadWindchillViews, setWindchillRemoved, saveWindchillViews, type WindchillLogic, type WindchillView } from './windchillViews'
import type { WindchillSource } from './windchillSnapshots'
import { parseWindchillExport } from './windchillExport'
import type { GitStorage } from './useGitStorage'
import type { PageProps } from './pages/types'
import { assertCanImportWindchill, mayImportWindchill, windchillBlockedText } from './accessSave'
import { recordJob } from './backgroundJobs'
import { labelForView } from './streams'
// STR-15: a job names the export as shown (S&S IT → Service Platform); the stored name is kept.
const shownName = (view: { name: string }) => labelForView(view.name, 'windchill')

// The imported Windchill exports: their views (this browser) and results. The results are stored with the app data and,
// with Git storage connected, saved to Git for everyone.
// QV-63, UI-STANDARDS §8: every import is also an entry in the top-bar Background jobs, named after the view
// ("Import Windchill export · S&S IT").
export function useWindchill(store: PageProps['store'], git: GitStorage) {
  const [views, setViews] = useState<WindchillView[]>(loadWindchillViews)
  const sources = store.state.windchillSources ?? []

  function removeView(id: string) {
    setWindchillRemoved(id, true)
    const next = views.filter((entry) => entry.id !== id)
    saveWindchillViews(next); setViews(next)
    store.update((draft) => { draft.windchillSources = (draft.windchillSources ?? []).filter((source) => source.viewId !== id); return draft })
  }
  function saveResults(view: WindchillView, query: string, rows: Record<string, unknown>[]) {
    const source: WindchillSource = { viewId: view.id, name: view.name, fetchedAt: new Date().toISOString(), query, columns: view.columns, rows }
    store.update((draft) => { draft.windchillSources = [...(draft.windchillSources ?? []).filter((entry) => entry.viewId !== view.id), source]; return draft })
    if (git.connected) void git.pushWindchill(view, source)
  }
  // A Windchill export (CSV) under Release Details: a new export, or a newer file for an existing one. Throws when the
  // file is not an export; returns the export's id. nameNote: what to say about the name column — given by the caller,
  // so that reading releases stays out of the start file. merged: the file added to the results so far (CON-279).
  function importExport(text: string, fileName: string, nameNote: (columns: string[]) => string, name: string, id?: string, setup?: { logic: WindchillLogic; projectLevel?: number }, merged?: { columns: string[]; rows: Record<string, unknown>[]; text: string }) {
    assertCanImportWindchill()
    const parsed = parseWindchillExport(text), { wide } = parsed, { columns, rows } = merged ?? parsed
    const existing = id ? views.find((entry) => entry.id === id) : undefined
    const title = name.trim() || existing?.name || fileName.replace(/\.[^.]+$/, '') || 'Windchill export'
    // A new export takes the chosen setup (Standard / ECP and its project folder, CON-87); a newer file keeps its export's.
    const view: WindchillView = cleanSetup({ ...(existing ?? { id: crypto.randomUUID().replaceAll('-', ''), entitySet: '', filters: [], showInMenu: true, ...(setup ? { logic: setup.logic, ...(setup.logic === 'ecp' ? { projectLevel: setup.projectLevel ?? 2 } : {}) } : {}) }), name: title, columns, exportFile: fileName })
    const next = [...views.filter((entry) => entry.id !== view.id), view]
    setWindchillRemoved(view.id, false)
    saveWindchillViews(next); setViews(next)
    const message = `${merged?.text ?? `${rows.length} result${rows.length === 1 ? '' : 's'} imported from ${fileName}.`}${wide ? ` ${wide} row${wide === 1 ? ' has' : 's have'} more values than the header has columns: the extra values are left out. Check these rows in the file.` : ''}${nameNote(columns)}`
    saveResults(view, `file:${fileName}`, rows)
    // A file that is not an export throws above; the caller records that (the import form also keeps it, §8).
    recordJob(`windchill:${view.id}`, `Import Windchill export · ${shownName(view)}`, { text: message })
    return view.id
  }
  // How an export is read (CON-87): Standard or ECP, and the ECP project folder; saved here and, with Git, with its results.
  function setSetup(id: string, setup: { logic: WindchillLogic; projectLevel?: number }) {
    const existing = views.find((entry) => entry.id === id)
    if (!existing) return
    if (!mayImportWindchill()) { recordJob(`windchill:${id}`, `Setup of ${shownName(existing)}`, { text: windchillBlockedText, failed: true }); return }
    const rest: WindchillView = { ...existing }; delete rest.logic; delete rest.projectLevel
    const view: WindchillView = cleanSetup({ ...rest, logic: setup.logic, ...(setup.logic === 'ecp' ? { projectLevel: setup.projectLevel ?? 2 } : {}) })
    const next = views.map((entry) => entry.id === id ? view : entry)
    saveWindchillViews(next); setViews(next)
    const source = sources.find((entry) => entry.viewId === id)
    if (source && git.connected) void git.pushWindchill(view, source)
  }
  return { views, sources, importExport, setSetup, reload: () => setViews(loadWindchillViews()), removeView }
}
export type WindchillWorkspace = ReturnType<typeof useWindchill>
