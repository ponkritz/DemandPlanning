import { useMemo, useState, type ReactNode } from 'react'
import { DataTable, type DataColumn } from '../components/DataTable'
import { PiPicker, RangeFields, usePiSpans, useRangeDraft, type PiAzure } from '../components/PeriodPickers'
import { FilterBar } from '../components/FilterBar'
import { EmptyState, Metric, Metrics, Notice, Segmented, TablePanel } from '../components/ui'
import { completedWork, inOrder, newWorkPeriod, workDays, type WorkPeriod, type WorkRow } from '../completedWork'
import type { AzureWorkItem } from '../domain'
import { formatDate, formatInteger } from '../format'
import { myNames, type Me } from '../myWork'
import { piLabel } from '../piReview'

// MYD-66: the period of a tab with Completed work — Year, PI (its dates from Azure DevOps, read while PI is chosen) or a
// Date range, with the controls and rules of the Release pages (PeriodPickers).
export function useWorkPeriod(work: WorkPeriod | null, change: (next: WorkPeriod) => void, azure: PiAzure, currentYear: number) {
  const pi = usePiSpans(azure, work?.kind === 'pi', work?.pi ?? '')
  const shown = work ?? newWorkPeriod(currentYear)
  const range = useRangeDraft(() => ({ from: shown.from, to: shown.to }), (next) => change({ ...shown, kind: 'range', ...next }))
  const span = shown.kind === 'pi' ? pi.chosen?.span : undefined
  const days = workDays(shown, span)
  const choose = (kind: WorkPeriod['kind']) => { if (kind === 'range') range.setDraft({ from: shown.from, to: shown.to }); change({ ...shown, kind }) }
  const years = [...new Set([...Array.from({ length: 6 }, (_, index) => currentYear - index), shown.year])].sort((a, b) => b - a)
  const bar = <>
    <Segmented label="Period" value={shown.kind} onChange={choose} options={[{ key: 'year', label: 'Year' }, { key: 'pi', label: 'PI' }, { key: 'range', label: 'Date range' }]} />
    {shown.kind === 'year' && <label className="inline-select">Year<select aria-label="Year" value={shown.year} onChange={(event) => change({ ...shown, year: Number(event.target.value) })}>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>}
    {shown.kind === 'pi' && <PiPicker pis={pi.pis} chosen={pi.chosen} done={pi.iterations.done} onChoose={(next) => change({ ...shown, pi: next })} onUseDates={(next) => { range.setRange(next) }} />}
    {shown.kind === 'range' && <RangeFields draft={range.draft} why={range.why} whyId="completed-work-range-why" onChange={range.setRange} />}
  </>
  const label = shown.kind === 'year' ? String(shown.year) : shown.kind === 'pi' ? pi.chosen ? piLabel(pi.chosen.pi) : 'PI' : `${formatDate(shown.from)} – ${formatDate(shown.to)}`
  const notice: ReactNode = shown.kind === 'range' && range.why ? <div id="completed-work-range-why"><Notice tone="error">{range.why} Still showing the last valid range.</Notice></div>
    : shown.kind === 'pi' && !days ? (pi.iterations.done ? <Notice tone="warning">{pi.chosen ? pi.chosen.why || 'The dates of this PI are not known.' : pi.iterations.problem || 'No PI is known yet.'} Choose Year or Date range instead.</Notice> : <p className="muted" role="status">Loading the PIs and their dates…</p>) : null
  return { bar, label, notice, days, span }
}

const count = (value: number, one: string, many: string) => `${formatInteger(value)} ${value === 1 ? one : many}`

export function CompletedWorkPanel({ items, me, work, period, problem, ownOnly, action, name }: { items: AzureWorkItem[]; me: Me; work: WorkPeriod; period: ReturnType<typeof useWorkPeriod>; problem?: string; ownOnly: boolean; action?: ReactNode; name: string }) {
  const [opened, setOpened] = useState<string[]>([])
  const from = period.days?.from ?? '', to = period.days?.to ?? ''
  const found = useMemo(() => problem || !from ? null : completedWork(items, me, myNames(items, me), { from, to }, ownOnly), [items, me, problem, from, to, ownOnly])
  const parents = found?.rows.filter((row) => row.children.length).map((row) => row.item.key) ?? []
  const allOpen = parents.length > 0 && parents.every((key) => opened.includes(key))
  const toggle = (key: string) => setOpened(opened.includes(key) ? opened.filter((entry) => entry !== key) : [...opened, key])
  const columns: DataColumn<WorkRow>[] = [
    { id: 'item', label: 'Title', value: (row) => row.item.title, render: (row) => {
      const open = opened.includes(row.item.key)
      return <>{row.level === 1 && <span className="work-indent" aria-hidden="true" />}{row.children.length > 0
        ? <button type="button" className="tree-toggle work-toggle" aria-expanded={open} aria-label={`${open ? 'Collapse' : 'Expand'} Feature #${row.item.id}: ${count(row.children.length, 'User Story', 'User Stories')}`} onClick={() => toggle(row.item.key)}>{open ? '−' : '+'}</button>
        : <span className="work-toggle work-toggle-empty" aria-hidden="true" />}<span className={`type-dot type-${row.item.workItemType.replace(/\s/g, '').toLowerCase()}`} aria-hidden="true" /><strong className="inline">{row.item.title}</strong>{!row.counted && <small>Not counted: {row.level === 0 ? 'shown for its User Stories' : 'not yours, or not closed in the period'}</small>}</>
    } },
    { id: 'id', label: 'ID', value: (row) => `#${row.item.id}`, render: (row) => <a href={row.item.url} target="_blank" rel="noreferrer">#{row.item.id}</a> },
    { id: 'type', label: 'Type', value: (row) => row.item.workItemType },
    { id: 'feature', label: 'Feature', value: (row) => row.feature?.title ?? '', defaultHidden: true, export: 'always' },
    { id: 'description', label: 'Description', value: (row) => row.description, render: (row) => <div className="completed-description">{row.description || '—'}</div> },
    { id: 'epic', label: 'Epic', value: (row) => row.epic },
    { id: 'state', label: 'State', value: (row) => row.item.state },
    { id: 'closed', label: 'Closed', value: (row) => row.item.closedDate?.slice(0, 10) ?? '', render: (row) => row.item.closedDate ? formatDate(row.item.closedDate) : '—', firstSortDesc: true },
    { id: 'assigned', label: 'Assigned to', value: (row) => row.item.assignedTo || 'Unassigned', defaultHidden: true },
    { id: 'counted', label: 'Counted', value: (row) => row.counted ? 'Yes' : 'No', defaultHidden: true, export: 'always' },
  ]
  return <>
    <div className="ins-bar"><FilterBar id="page:my-dashboard-work" className="dash-filters compact-filters" label="Period of this tab">{period.bar}</FilterBar></div>
    {period.notice}
    {problem ? <Notice tone="warning">{problem} {action}</Notice> : found && <>
      <Metrics>
        <Metric label="Features closed" value={formatInteger(found.features)} hint={`yours · ${period.label}`} />
        <Metric label="User Stories closed" value={formatInteger(found.stories)} hint={`yours · ${period.label}`} />
        <Metric label="Epics" value={formatInteger(found.epics.length)} hint="with work of yours closed" />
      </Metrics>
      <TablePanel title={`Summary per Epic · ${period.label}`} count={count(found.epics.length, 'Epic', 'Epics')}>
        <DataTable id="my-completed-summary" rows={found.epics} rowKey={(row) => row.epic} exportName={`${name} summary ${period.label}`} empty={<EmptyState title="Nothing of yours was closed in this period." />}
          columns={[{ id: 'epic', label: 'Epic', value: (row) => row.epic }, { id: 'features', label: 'Features closed', align: 'right', value: (row) => row.features, firstSortDesc: true }, { id: 'stories', label: 'User Stories closed', align: 'right', value: (row) => row.stories, firstSortDesc: true }]}
          totals={found.epics.length > 1 ? { label: 'Total', values: { features: formatInteger(found.features), stories: formatInteger(found.stories) }, exportValues: { features: found.features, stories: found.stories } } : undefined} />
      </TablePanel>
      <TablePanel title={`Completed work · ${period.label}`} count={`${count(found.features, 'Feature', 'Features')} · ${count(found.stories, 'User Story', 'User Stories')}`}
        info={<ul><li>Features and User Stories <strong>assigned to you</strong> with a closed State and a Closed date in the period (UTC day, both ends included).</li><li>A Feature of yours lists {ownOnly ? 'your' : 'all its'} User Stories. A User Story of yours under somebody else’s Feature is listed under that Feature, which is not counted.</li><li>Time Writing User Stories, Removed and Cut items are left out.</li><li>The export holds every User Story under its Feature, open or not.</li></ul>}
        action={parents.length > 0 && <button type="button" className="ghost" onClick={() => setOpened(allOpen ? [] : parents)}>{allOpen ? 'Collapse all' : 'Expand all'}</button>}>
        <DataTable id="my-completed-work" className="work-table completed-work" rows={found.rows} rowKey={(row) => row.item.key} columns={columns} subRows={(row) => opened.includes(row.item.key) ? row.children : undefined}
          exportName={`${name} ${period.label}`} exportOrder={inOrder} empty={<EmptyState title={`Nothing of yours was closed in ${work.kind === 'year' ? period.label : 'this period'}.`} detail="Choose another period. Only fetched Azure DevOps items are counted." />} />
      </TablePanel>
    </>}
  </>
}
