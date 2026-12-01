import { useMemo, useState } from 'react'
import { capacityContext, type Region, type ResourceRole } from '../capacity'
import { DataTable, type DataColumn } from '../components/DataTable'
import { MultiSelect } from '../components/MultiSelect'
import { EmptyState, Metric, Metrics, Page, TablePanel } from '../components/ui'
import type { EpicSetupFile } from '../epicSetup'
import { formatHours } from '../format'
import { teamCapacity, type TeamCapacityFilter, type TeamCapacityTask } from '../teamCapacity'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { PageProps } from './types'

type Props = { azure: AzureWorkspace; store: PageProps['store']; month: string; setMonth: PageProps['setMonth']; epicFile?: EpicSetupFile | null }
const pct = (hours: number, capacity: number) => capacity > 0 ? `${(hours / capacity * 100).toFixed(1)}%` : '—'
const hours = (value: number | undefined) => value == null ? '—' : formatHours(value)
type Row = ReturnType<typeof teamCapacity>['rows'][number]

export function TeamCapacityPage({ azure, store, month, setMonth, epicFile }: Props) {
  const [filter, setFilter] = useState<TeamCapacityFilter>({})
  const settings = capacityContext(store.state)
  const model = useMemo(() => teamCapacity({ items: azure.items, month, settings, epicFile }, filter), [azure.items, month, settings, epicFile, filter])
  const year = Number(month.slice(0, 4)), monthNo = Number(month.slice(5, 7)), quarter = Math.ceil(monthNo / 3)
  const chooseMonth = (y: number, m: number) => setMonth(`${y}-${String(m).padStart(2, '0')}`)
  const columns: DataColumn<Row>[] = [
    { id: 'person', label: 'Team member', value: row => row.name },
    { id: 'role', label: 'Role', value: row => row.role ?? '—' },
    { id: 'region', label: 'Region', value: row => row.region ?? '—' },
    { id: 'gross', label: 'Full capacity (h)', value: row => row.grossHours, align: 'right' },
    { id: 'pto', label: 'PTO (h)', value: row => row.ptoHours, align: 'right' },
    { id: 'holiday', label: 'Holiday (h)', value: row => row.holidayHours, align: 'right' },
    { id: 'deductions', label: 'Standard deductions (h)', value: row => row.sharedHours, align: 'right' },
    { id: 'available', label: 'Available (h)', value: row => row.capacityHours, align: 'right' },
    { id: 'planned', label: 'Planned work (h)', value: row => row.plannedHours, align: 'right' },
    { id: 'planUtil', label: 'Plan utilization', value: row => pct(row.plannedHours, row.capacityHours), align: 'right' },
    { id: 'gap', label: 'Free / gap (h)', value: row => row.remainingHours, align: 'right' },
    { id: 'actual', label: 'Actual work (h)', value: row => row.actualHours, align: 'right' },
    { id: 'actualUtil', label: 'Actual utilization', value: row => pct(row.actualHours, row.capacityHours), align: 'right' },
    { id: 'actualFree', label: 'Actual free (h)', value: row => row.capacityHours - row.actualHours, align: 'right' },
    { id: 'status', label: 'Status', value: row => row.capacityHours <= 0 ? 'No capacity' : row.plannedHours > row.capacityHours ? 'Overloaded' : row.plannedHours / row.capacityHours >= settings.availableBelow / 100 ? 'Balanced' : 'Capacity' },
  ]
  const taskColumns: DataColumn<TeamCapacityTask>[] = [
    { id: 'task', label: 'Task', value: task => task.title, render: task => task.url ? <a href={task.url} target="_blank" rel="noreferrer">{task.title}</a> : task.title },
    { id: 'epic', label: 'Epic ID', value: task => task.epicId ?? '—' },
    { id: 'feature', label: 'Feature ID', value: task => task.featureId ?? '—' },
    { id: 'story', label: 'User Story ID', value: task => task.storyId ?? '—' },
    { id: 'type', label: 'Type', value: task => task.kind },
    { id: 'plan', label: 'Original estimate (h)', value: task => task.originalEstimate ?? '', align: 'right' },
    { id: 'actual', label: 'Completed work (h)', value: task => task.completedWork ?? '', align: 'right' },
  ]
  if (!azure.items.length) return <Page><EmptyState title="No work items yet." detail="Fetch the Time Writing data from Azure DevOps to see team capacity." /></Page>
  const options = (values: readonly string[]): [string, string][] => values.map(value => [value, value])
  const selected = filter.people?.length === 1 ? model.rows.find(row => row.name === filter.people?.[0]) : undefined
  const { totals } = model
  return <Page intro="Monthly capacity after PTO, regional holidays and standard deductions, alongside planned and actual work.">
    <Metrics>
      <Metric label="Full capacity (h)" value={hours(totals.grossHours)} />
      <Metric label="PTO (h)" value={hours(totals.ptoHours)} hint="Actual when recorded, otherwise planned" />
      <Metric label="Holidays (h)" value={hours(totals.holidayHours)} />
      <Metric label="Standard deductions (h)" value={hours(totals.sharedHours)} />
      <Metric label="Available (h)" value={hours(totals.capacityHours)} />
      <Metric label="Planned work (h)" value={hours(totals.plannedHours)} hint={pct(totals.plannedHours, totals.capacityHours)} />
      <Metric label="Actual work (h)" value={hours(totals.actualHours)} hint={pct(totals.actualHours, totals.capacityHours)} />
    </Metrics>
    <TablePanel title="Team workload" count={`${model.rows.length} of ${model.rows.length} people`} info="PTO uses completed work when recorded, including zero, otherwise the original estimate. Stream and Product Owner filters narrow work hours; capacity remains the person's own.">
      <div className="button-row" role="group" aria-label="Team capacity filters">
        <label>Year <select aria-label="Year" value={year} onChange={event => chooseMonth(Number(event.target.value), monthNo)}>{Array.from({ length: 11 }, (_, i) => year - 5 + i).map(value => <option key={value}>{value}</option>)}</select></label>
        <label>Quarter <select aria-label="Quarter" value={quarter} onChange={event => chooseMonth(year, (Number(event.target.value) - 1) * 3 + 1)}>{[1, 2, 3, 4].map(value => <option value={value} key={value}>Q{value}</option>)}</select></label>
        <label>Month <select aria-label="Month" value={monthNo} onChange={event => chooseMonth(year, Number(event.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{new Intl.DateTimeFormat('en', { month: 'long' }).format(new Date(2020, i, 1))}</option>)}</select></label>
        <MultiSelect label="Region" options={options(model.options.regions)} value={[...(filter.regions ?? [])]} onChange={values => setFilter(current => ({ ...current, regions: values as Region[] }))} />
        <MultiSelect label="Role" options={options(model.options.roles)} value={[...(filter.roles ?? [])]} onChange={values => setFilter(current => ({ ...current, roles: values as ResourceRole[] }))} />
        <MultiSelect label="Team member" options={options(model.options.people)} value={[...(filter.people ?? [])]} onChange={values => setFilter(current => ({ ...current, people: values }))} search />
        <MultiSelect label="Stream" options={model.options.streams} value={[...(filter.streams ?? [])]} onChange={values => setFilter(current => ({ ...current, streams: values }))} search />
        <MultiSelect label="Product owner" options={model.options.owners} value={[...(filter.owners ?? [])]} onChange={values => setFilter(current => ({ ...current, owners: values }))} search />
        <button type="button" className="ghost" onClick={() => setFilter({})}>Reset filters</button>
      </div>
      <DataTable className="team-capacity-striped" id="team-capacity" columns={columns} rows={model.rows} rowKey={row => row.name} exportName="Team capacity" totals={{ label: 'Total / team', values: {
        gross: totals.grossHours, pto: totals.ptoHours, holiday: totals.holidayHours, deductions: totals.sharedHours,
        available: totals.capacityHours, planned: totals.plannedHours, planUtil: pct(totals.plannedHours, totals.capacityHours),
        gap: totals.remainingHours, actual: totals.actualHours, actualUtil: pct(totals.actualHours, totals.capacityHours),
        actualFree: totals.capacityHours - totals.actualHours,
      }, exportValues: {
        gross: totals.grossHours, pto: totals.ptoHours, holiday: totals.holidayHours, deductions: totals.sharedHours,
        available: totals.capacityHours, planned: totals.plannedHours, planUtil: pct(totals.plannedHours, totals.capacityHours),
        gap: totals.remainingHours, actual: totals.actualHours, actualUtil: pct(totals.actualHours, totals.capacityHours),
        actualFree: totals.capacityHours - totals.actualHours,
      } }} empty="No people match the selected filters." />
    </TablePanel>
    {selected && <TablePanel title={`${selected.name} · Time Writing`} count={`${selected.tasks.length} of ${selected.tasks.length} tasks`} info="Original Estimate and Completed Work from the selected month's Tasks.">
      <DataTable className="team-capacity-striped" id="team-capacity-person" columns={taskColumns} rows={selected.tasks} rowKey={task => task.key} exportName="Team member Time Writing" empty="No Tasks were found for this month." />
    </TablePanel>}
  </Page>
}
