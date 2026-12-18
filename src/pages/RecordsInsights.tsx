import { useMemo, useRef, useState } from 'react'
import { runInBackground } from '../backgroundJobs'
import { SaveQueueStatus } from '../components/ui'
import type { OnDemandPage } from '../onDemand'
import type { FieldSetup } from '../recordFields'
import { recordReason, recordStamp, type AnyRecords, type RecordInsights } from '../records'
import { recordsInsightPage } from '../recordsInsights'
import type { GitStorage } from '../useGitStorage'
import type { PersonalViewsStore } from '../usePersonalViews'
import type { RecordsStore } from '../useRecords'
import { InsightsTab } from './OnDemandInsights'

// REC-13 The Insights tab of a records page: the On-Demand Insights tab (charts, summary tables, pivots, narratives,
// the filter row, sizes, Export PDF) over the kind's entries (recordsInsights.ts). Everyone who sees the page sees the
// charts; the holders of the kind's Insights right (RIN-01; a role, or named in People & access, RIN-03) add, edit, arrange and remove them — each change saved to Git at
// once in the kind's own data file (schema 3, `insights`; queued and merged, REC-15). A change shows at once and stays
// while its save runs; a save that fails goes back to the charts in Git, with the reason in Background jobs. Loaded on
// demand with the tab (NFR-08).
export interface RecordsInsightsProps {
  kind: AnyRecords; store: RecordsStore; git: GitStorage; name: string; setup: FieldSetup
  // Why the charts cannot be changed here ('' = they can): what stops a save, then the manage permission.
  setupReason: string; views?: PersonalViewsStore
}
export default function RecordsInsights({ kind, store, git, name, setup, setupReason, views }: RecordsInsightsProps) {
  const { spec } = kind
  const saved = useMemo(() => kind.chartsOf(store.file), [kind, store.file])
  const [pending, setPending] = useState<{ view: Omit<RecordInsights, 'changedAt' | 'changedBy'>; count: number } | null>(null)
  const counter = useRef(0)
  const view = pending?.view ?? saved
  const page = useMemo(() => recordsInsightPage(kind, store.file, setup, view ? { changedAt: '', changedBy: '', ...view } : null), [kind, store.file, setup, view])
  function change(next: OnDemandPage, message?: string) {
    if (setupReason) return
    const charts = { charts: next.insights, ...(next.colors ? { colors: next.colors } : {}), ...(next.insightFilters ? { filters: next.insightFilters } : {}) }
    setPending((current) => ({ view: charts, count: (current?.count ?? 0) + 1 }))
    const done = () => setPending((current) => !current || current.count <= 1 ? null : { ...current, count: current.count - 1 })
    counter.current += 1
    runInBackground(`${spec.key}:charts:${counter.current}`, `Change the Insights · ${spec.Many}`, async (progress) => {
      progress('Saving to Git…')
      try {
        // REC-13: the right is checked again before the write.
        if (setupReason) throw new Error(setupReason)
        await store.save('charts', 1, (file) => kind.setCharts(file, charts, name, recordStamp()), () => `${(message ?? `${spec.Many}: charts and tables changed`).slice(0, 300)} by ${name.replace(/[[\]<>]/g, ' ').trim()}`)
        done()
        return { text: 'Saved to Git storage for everyone.' }
      } catch (failure) { setPending(null); return { text: recordReason(failure), failed: true } }
    })
  }
  // RIN-02: who adds them — the holders of the kind's Insights right (Role rights) and the people named in People & access.
  const owners = `the people with “${spec.Many}: add and change Insights” (by role, or named in Admin → People & access)`
  return <InsightsTab page={page} canSetup={!setupReason} setupReason={setupReason} blockNote={setupReason} views={views} onChange={change}
    texts={{ eyebrow: `${spec.Many.toUpperCase()} · INSIGHTS`, owners, savedWith: `in ${spec.file} with the ${spec.many}` }}
    saveBar={<SaveQueueStatus state={git.queueState(spec.file)} onRetry={() => void git.retryQueued(spec.file)} />} />
}
