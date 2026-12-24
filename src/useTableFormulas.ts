import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { recordJob } from './backgroundJobs'
import { outcomeText } from './gitSaveQueue'
import { emptyTableFormulas, parseTableFormulas, secretProblem, serializeTableFormulas, tableFormulasFile, withTable, type FormulaSetup, type ReadTableFormulas } from './tableFormulas'
import type { GitStorage } from './useGitStorage'
import type { LookupPages } from './onDemandFormula'

// QFC-05, QFC-06: the Formula columns of the view and Release tables from Git (table-formulas.json), read when Git
// storage is connected and by Load from Git (quietly when the watch sees a newer file); the last good file read is kept
// in this browser so the columns stay while Git cannot be reached. A file that cannot be used as a whole is refused with
// the reason and the columns stay as they were. Saved queued and merged (GIT-17); the result goes to Background jobs.
const cacheKey = 'demand-planning-table-formulas-v1'
const emptyRead = (): ReadTableFormulas => ({ ...emptyTableFormulas(), cut: [] })
function cached(): ReadTableFormulas | null { try { const text = localStorage.getItem(cacheKey); return text ? parseTableFormulas(text) : null } catch { return null } }
function remember(text: string | null) { try { if (text) localStorage.setItem(cacheKey, text); else localStorage.removeItem(cacheKey) } catch { /* this visit only */ } }

export function useTableFormulas(git: GitStorage) {
  const scope = git.accessScope
  const { readTableFormulas } = git
  const [state, setState] = useState<{ scope: string; file: ReadTableFormulas | null; error: string; loaded: boolean }>(() => ({ scope: '', file: cached(), error: '', loaded: false }))
  const load = useCallback(async () => {
    if (!scope) return
    try {
      const read = await readTableFormulas()
      const file = read.text == null ? emptyRead() : parseTableFormulas(read.text)
      remember(read.text)
      setState({ scope, file, error: '', loaded: true })
    } catch (failure) { setState((current) => ({ ...current, scope, loaded: true, error: failure instanceof Error ? failure.message : String(failure) })) }
  }, [scope, readTableFormulas])
  const gitLoading = git.status === 'loading'
  useEffect(() => { if (scope && !gitLoading) void Promise.resolve().then(load) }, [scope, gitLoading, load])
  const fresh = state.scope === scope && Boolean(scope)

  // QFC-03, QFC-05: one table's columns saved as one change — the file is read again first, so the other tables are kept
  // (and a save by someone else meanwhile is merged by column, GIT-17); the version written is the one used.
  const save = useCallback(async (key: string, columns: FormulaSetup[], what: string) => {
    const label = `Formula columns · ${what} · Save to Git`
    try {
      // QFC-18: refused here too, whatever called the save — nothing is written.
      const secret = columns.map(secretProblem).find(Boolean)
      if (secret) throw new Error(secret)
      const read = await readTableFormulas()
      const current = read.text == null ? emptyTableFormulas() : parseTableFormulas(read.text)
      const result = await git.writeTableFormulas(serializeTableFormulas(withTable(current, key, columns)), `Formula columns: ${what}`)
      const file = parseTableFormulas(result.text)
      remember(result.text)
      setState((now) => ({ ...now, file, error: '' }))
      recordJob('table-formulas', label, { text: `${outcomeText(result)} ${what}.` })
      return file
    } catch (failure) {
      recordJob('table-formulas', label, { text: failure instanceof Error ? failure.message : String(failure), failed: true })
      throw failure
    }
  }, [git, readTableFormulas])

  return {
    file: state.file, error: fresh ? state.error : '', loaded: fresh && state.loaded, connected: Boolean(scope),
    save, reload: load, queue: git.queueState(tableFormulasFile), retry: () => git.retryQueued(tableFormulasFile),
  }
}
export type TableFormulasStore = ReturnType<typeof useTableFormulas>

// QFC-03, QFC-04: what a table needs to show and change its Formula columns. canChange: the right of Save view for
// everyone, Git storage that can be written, not the sample, not View as, no save waiting; why: the reason otherwise
// (the tooltip and the visible text of the disabled button). Without a provider nothing is shown and nothing is allowed.
export interface TableFormulasEnv {
  setupsOf: (key: string) => FormulaSetup[]
  canChange: boolean
  why: string
  save: (key: string, columns: FormulaSetup[], what: string) => Promise<unknown>
  problem: string
  // QFC-19: the On-Demand pages XLOOKUP and VLOOKUP look in.
  lookups?: LookupPages
}
const none: FormulaSetup[] = []
export const TableFormulasContext = createContext<TableFormulasEnv>({ setupsOf: () => none, canChange: false, why: 'Formula columns are not available here.', save: () => Promise.reject(new Error('Formula columns are not available here.')), problem: '' })
export const useTableFormulasEnv = () => useContext(TableFormulasContext)
// The environment the app provides: the file, the rights and the save.
export function useTableFormulasEnvOf(store: TableFormulasStore, rights: { allowed: boolean; viewingAs: boolean; connected: boolean; readOnly: boolean; sample: boolean }, lookups?: LookupPages): TableFormulasEnv {
  const { file } = store
  const queued = store.queue
  const why = rights.viewingAs ? 'Not available in View as: nothing is saved.'
    : rights.sample ? 'Synthetic sample data is loaded. Saving to Git is disabled.'
    : !rights.connected ? 'Connect Git storage first (Admin → Data & history).'
    : rights.readOnly ? 'Your Git token is read-only: it cannot save the Formula columns.'
    : !rights.allowed ? 'Your role does not allow “Table, chart and page defaults”. An Admin can change this in Admin → People & access → Role rights.'
    : queued.waiting > 0 || queued.failed > 0 ? 'A save of the Formula columns is waiting for Retry or for Git.' : ''
  const setupsOf = useCallback((key: string) => file?.tables[key] ?? none, [file])
  return useMemo(() => ({ setupsOf, canChange: !why, why, save: store.save, problem: store.error, lookups }), [setupsOf, why, store.save, store.error, lookups])
}
