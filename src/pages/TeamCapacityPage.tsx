import { useMemo, useState } from 'react'
import { azureEmailsVersion, capacityContext, normalizeProfiles, profileKeyOf, profileOf, type Region, type ResourceRole } from '../capacity'
import { DataTable, type DataColumn } from '../components/DataTable'
import { MultiSelect } from '../components/MultiSelect'
import { SamePersonDialog } from '../components/SamePersonDialog'
import { GitSyncBar } from '../components/GitStorage'
import { EmptyState, Metric, Metrics, Notice, Page, Pill, TablePanel, WriteBlocked } from '../components/ui'
import { recordJob } from '../backgroundJobs'
import type { EpicSetupFile } from '../epicSetup'
import { formatDate, formatHours, monthName } from '../format'
import { linkProfile } from '../people'
import { teamCapacity, teamCapacityStatuses, type TeamCapacityFilter, type TeamCapacityStatus, type TeamCapacityTask } from '../teamCapacity'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { GitStorage } from '../useGitStorage'
import { useWriteBlock } from '../useCan'
import type { PageProps } from './types'
import { usePageSettingsGear, useSettingGear } from '../usePageSettingsGear'

// CAP-65…CAP-67: Team Capacity — the month of the top bar (UI-STANDARDS §7: one period control), the people's capacity
// after PTO, regional holidays and the shared monthly deductions, beside their planned and actual work.
// CAP-71: team — the members of the Time Writing connection's team, read once per session by the app (none with the sample).
// CAP-79: azure — the report pages' items (the Historical hours merged in before historyCutoff by HIS-05, once in App);
// historyCutoff — the first month from Azure DevOps when a history file exists.
type Props = { azure: AzureWorkspace; store: PageProps['store']; month: string; epicFile?: EpicSetupFile | null; git?: GitStorage; team?: readonly { name: string }[]; historyCutoff?: string }
const pct = (hours: number, capacity: number) => capacity > 0 ? `${(hours / capacity * 100).toFixed(1)}%` : '—'
// A table cell: the unit is in the header (UI-STANDARDS §5) — the share with one decimal, '—' without capacity.
const share = (hours: number, capacity: number) => capacity > 0 ? Math.round(hours / capacity * 1000) / 10 : '—'
const hours = (value: number | undefined) => value == null ? '—' : formatHours(value)
const kindLabel: Record<TeamCapacityTask['kind'], string> = { work: 'Work', pto: 'PTO', holiday: 'Holiday', shared: 'Common activity', other: 'Other (NPRA, training)' }
type Row = ReturnType<typeof teamCapacity>['rows'][number]
// CAP-69: the day the capacity is counted from and where it comes from — the person's own Time tracking started (and the
// name it is saved under when CAP-68 found it under another), "(default)" for the default one.
const countedFromText = (row: Pick<Row, 'countedFrom' | 'countedFromSource' | 'profileName'>) => row.countedFromSource === 'none' ? 'Not set (no default)'
  : `${formatDate(row.countedFrom)} (${row.countedFromSource === 'default' ? 'default' : row.profileName ? `saved as ${row.profileName}` : 'own'})`
const datesText = (entry: { joinedOn?: string; leftOn?: string }) => [entry.joinedOn && `from ${formatDate(entry.joinedOn)}`, entry.leftOn && `left on ${formatDate(entry.leftOn)}`].filter(Boolean).join(', ')
export function TeamCapacityPage({ azure, store, month, epicFile, git, team, historyCutoff }: Props) {
  // SET-50, SET-52: the page ⚙ and the item ⚙s of the tiles a shared setting drives (null without the right, SET-53).
  const settingsGear = usePageSettingsGear(), gear = useSettingGear()
  const [filter, setFilter] = useState<TeamCapacityFilter>({})
  const [linking, setLinking] = useState<string | null>(null)
  const [linked, setLinked] = useState(false)
  // CAP-70: linking changes the People profiles, as the People drawer does (Edit people).
  const blocked = useWriteBlock().noteFor('in People', 'people.edit')
  // KB-237: recomputed when the Azure DevOps e-mails change (the team's members are read after the start fetch).
  const emailsVersion = azureEmailsVersion()
  const settings = useMemo(() => capacityContext(store.state), [store.state, emailsVersion]) // eslint-disable-line react-hooks/exhaustive-deps
  const people = useMemo(() => team?.map(member => member.name), [team])
  const model = useMemo(() => teamCapacity({ items: azure.items, month, settings, people, epicFile }, filter), [azure.items, month, settings, people, epicFile, filter])
  const columns: DataColumn<Row>[] = [
    { id: 'person', label: 'Team member', value: row => row.name },
    { id: 'role', label: 'Role', value: row => row.role ?? '—' },
    { id: 'region', label: 'Region', value: row => row.region ?? '—' },
    { id: 'countedFrom', label: 'Counted from', value: row => row.countedFrom ?? '', render: row => <span className={row.countedFromSource === 'own' ? undefined : 'muted'}>{countedFromText(row)}</span>, exportValue: row => countedFromText(row) },
    { id: 'gross', label: 'Full capacity (h)', value: row => row.grossHours, align: 'right' },
    { id: 'pto', label: 'PTO (h)', value: row => row.ptoHours, align: 'right' },
    { id: 'holiday', label: 'Holiday (h)', value: row => row.holidayHours, align: 'right' },
    { id: 'deductions', label: 'Standard deductions (h)', value: row => row.sharedHours, align: 'right' },
    { id: 'available', label: 'Available (h)', value: row => row.capacityHours, align: 'right' },
    { id: 'planned', label: 'Planned work (h)', value: row => row.plannedHours, align: 'right' },
    { id: 'planUtil', label: 'Plan utilization (%)', value: row => share(row.plannedHours, row.capacityHours), align: 'right' },
    { id: 'gap', label: 'Free / gap (h)', value: row => row.remainingHours, align: 'right' },
    { id: 'actual', label: 'Actual work (h)', value: row => row.actualHours, align: 'right' },
    { id: 'actualUtil', label: 'Actual utilization (%)', value: row => share(row.actualHours, row.capacityHours), align: 'right' },
    { id: 'actualFree', label: 'Actual free (h)', value: row => row.capacityHours - row.actualHours, align: 'right' },
    // CAP-72: "Planning not updated" in the warning pill (the row is highlighted too); the other statuses as text.
    { id: 'status', label: 'Status', value: row => row.status, render: row => row.planningNotUpdated ? <Pill tone="warning">{row.status}</Pill> : row.status },
  ]
  const taskColumns: DataColumn<TeamCapacityTask>[] = [
    // CAP-79: an imported row is plain text marked (Historical hours) — it is not in Azure DevOps.
    { id: 'task', label: 'Task', value: task => task.title, render: task => task.imported ? <>{task.title} <span className="muted">(Historical hours)</span></> : task.url ? <a href={task.url} target="_blank" rel="noreferrer">{task.title}</a> : task.title,
      exportValue: task => task.imported ? `${task.title} (Historical hours)` : task.title },
    { id: 'epic', label: 'Epic ID', value: task => task.epicId ?? '—' },
    { id: 'feature', label: 'Feature ID', value: task => task.featureId ?? '—' },
    { id: 'story', label: 'User Story ID', value: task => task.storyId ?? '—' },
    { id: 'type', label: 'Type', value: task => kindLabel[task.kind] },
    { id: 'plan', label: 'Original estimate (h)', value: task => task.originalEstimate ?? '', align: 'right' },
    { id: 'actual', label: 'Completed work (h)', value: task => task.completedWork ?? '', align: 'right' },
  ]
  if (!azure.items.length) return <Page><EmptyState title="No work items yet." detail="Fetch the Time Writing data from Azure DevOps to see the team's capacity." /></Page>
  const options = (values: readonly string[]): [string, string][] => values.map(value => [value, value])
  const selected = filter.people?.length === 1 ? model.rows.find(row => row.name === filter.people?.[0]) : undefined
  const { totals } = model
  // CAP-79: the months before the cut-off of the Historical hours count the imported hours (HIS-05).
  const historicalUntil = historyCutoff && month < historyCutoff ? monthName(historyCutoff) : ''
  const historyInfo = historyCutoff ? ` Hours before ${monthName(historyCutoff)} from Historical hours (Admin → Data & history → Historical hours); from ${monthName(historyCutoff)} on, Azure DevOps — never both for a month.` : ''
  const source = linking ? settings.profiles?.[linking] : undefined
  // CAP-70: the same change of the profiles as Admin's People drawer — one change of the planning data, one History entry;
  // Save to Git shares it with everyone.
  function link(from: string, to: string) {
    try {
      const targetKey = profileKeyOf(to, settings) ?? to
      const { detail } = linkProfile(normalizeProfiles(store.state.resourceProfiles), from, to, targetKey)
      store.update((draft) => {
        draft.resourceProfiles = linkProfile(normalizeProfiles(draft.resourceProfiles), from, to, targetKey).profiles
        draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'Resource', entityId: to, detail: detail.slice(0, 2000) })
        return draft
      })
      recordJob('people-profile', `Same person · ${to}`, { text: `${detail} Saved with the planning data; Save to Git shares it with everyone.` })
      setLinked(true)
    } catch (failure) {
      recordJob('people-profile', `Same person · ${to}`, { text: `Not linked: ${failure instanceof Error ? failure.message : String(failure)}`, failed: true })
    }
    setLinking(null)
  }
  return <Page intro={`Capacity in ${monthName(month)} after PTO, regional holidays and standard deductions, beside the planned and actual work${historicalUntil ? ` — from Historical hours, as every month before ${historicalUntil}` : ''}.`} actions={settingsGear ?? undefined}>
    <Metrics>
      <Metric label="Full capacity (h)" setting={gear('fullCapacity')} value={hours(totals.grossHours)} />
      <Metric label="PTO (h)" setting={gear('pto')} value={hours(totals.ptoHours)} hint="Actual when recorded, otherwise planned" />
      <Metric label="Holidays (h)" setting={gear('holidays')} value={hours(totals.holidayHours)} />
      <Metric label="Standard deductions (h)" setting={gear('deductions')} value={hours(totals.sharedHours)} />
      <Metric label="Available (h)" value={hours(totals.capacityHours)} />
      <Metric label="Planned work (h)" value={hours(totals.plannedHours)} hint={pct(totals.plannedHours, totals.capacityHours)} />
      <Metric label="Actual work (h)" value={hours(totals.actualHours)} hint={pct(totals.actualHours, totals.capacityHours)} />
      <Metric label="Planning not updated (people)" value={String(totals.planningNotUpdated)} hint={`of ${totals.people} · available hours, no planned work`} />
    </Metrics>
    <TablePanel title="Team workload" count={`${model.rows.length} of ${model.options.people.length} people`} info={`Everyone in the team for the month: the members of the Time Writing connection's team, the people with Tasks in the month and the people added in People — not those marked Not part of the team, in a role not counted, or not employed in the month (Time tracking started, Left on). PTO uses completed work when recorded, including zero, otherwise the original estimate. Stream and Product Owner filters narrow work hours; capacity remains the person's own. Planning not updated (highlighted): the person has available hours in the month but no planned work — no Original Estimate on a month Task of any stream, whatever the Stream and Product Owner filters; someone with no available hours (e.g. a month of leave) is not flagged.${historyInfo}`}>
      <div className="button-row" role="group" aria-label="Team capacity filters">
        <MultiSelect label="Region" options={options(model.options.regions)} value={[...(filter.regions ?? [])]} onChange={values => setFilter(current => ({ ...current, regions: values as Region[] }))} />
        <MultiSelect label="Role" options={options(model.options.roles)} value={[...(filter.roles ?? [])]} onChange={values => setFilter(current => ({ ...current, roles: values as ResourceRole[] }))} />
        <MultiSelect label="Team member" options={options(model.options.people)} value={[...(filter.people ?? [])]} onChange={values => setFilter(current => ({ ...current, people: values }))} search />
        <MultiSelect label="Stream" options={model.options.streams} value={[...(filter.streams ?? [])]} onChange={values => setFilter(current => ({ ...current, streams: values }))} search />
        <MultiSelect label="Product owner" options={model.options.owners} value={[...(filter.owners ?? [])]} onChange={values => setFilter(current => ({ ...current, owners: values }))} search />
        <MultiSelect label="Status" options={options(teamCapacityStatuses)} value={[...(filter.statuses ?? [])]} onChange={values => setFilter(current => ({ ...current, statuses: values as TeamCapacityStatus[] }))} />
        <button type="button" className="ghost" onClick={() => setFilter({})}>Reset filters</button>
      </div>
      {model.unmatchedProfiles.length > 0 && <Notice tone="warning" className="team-capacity-unmatched">
        <p>Dates saved for names with no work in Azure DevOps: {model.unmatchedProfiles.map(entry => `${entry.name} (${datesText(entry)})`).join(', ')}. They count for no one: a person Azure DevOps lists under another name is counted from the default (see Counted from). Link the saved name to that person with Same person as… (also in Admin → People & access → People, Status Not in Azure DevOps).</p>
        <WriteBlocked reason={blocked} />
        <ul className="team-capacity-unmatched-list">{model.unmatchedProfiles.map(entry => <li key={entry.name}><strong>{entry.name}</strong> ({datesText(entry)}){' '}
          <button type="button" className="ghost" disabled={Boolean(blocked)} title={blocked || undefined} aria-label={`Same person as… ${entry.name}`} onClick={() => setLinking(entry.name)}>Same person as…</button></li>)}</ul>
      </Notice>}
      {linked && git?.connected && git.dirty && <GitSyncBar git={git} />}
      <DataTable className="team-capacity-striped" id="team-capacity" columns={columns} rows={model.rows} rowKey={row => row.name} exportName="Team capacity"
        rowClassName={row => row.planningNotUpdated ? 'tvl-hl tvl-hl-amber' : undefined} totals={{ label: 'Total / team', values: {
        gross: totals.grossHours, pto: totals.ptoHours, holiday: totals.holidayHours, deductions: totals.sharedHours,
        available: totals.capacityHours, planned: totals.plannedHours, planUtil: share(totals.plannedHours, totals.capacityHours),
        gap: totals.remainingHours, actual: totals.actualHours, actualUtil: share(totals.actualHours, totals.capacityHours),
        actualFree: totals.capacityHours - totals.actualHours,
      }, exportValues: {
        gross: totals.grossHours, pto: totals.ptoHours, holiday: totals.holidayHours, deductions: totals.sharedHours,
        available: totals.capacityHours, planned: totals.plannedHours, planUtil: share(totals.plannedHours, totals.capacityHours),
        gap: totals.remainingHours, actual: totals.actualHours, actualUtil: share(totals.actualHours, totals.capacityHours),
        actualFree: totals.capacityHours - totals.actualHours,
      } }} empty="No people match the selected filters." />
    </TablePanel>
    {selected && <TablePanel title={`${selected.name} · Time Writing`} detail={`Counted from ${countedFromText(selected)}`} count={`${selected.tasks.length} of ${selected.tasks.length} tasks`} info={`Original Estimate and Completed Work from the selected month's Tasks.${historicalUntil ? ` Before ${historicalUntil} these are the rows of the imported Historical hours, marked (Historical hours): no link (they are not in Azure DevOps), and an Epic or Feature ID only where the row names one in the fetched data.` : ''}`}>
      <DataTable className="team-capacity-striped" id="team-capacity-person" columns={taskColumns} rows={selected.tasks} rowKey={task => task.key} exportName="Team member Time Writing" empty={`No Tasks in ${monthName(month)}.`} />
    </TablePanel>}
    {linking && source && <SamePersonDialog eyebrow="TEAM CAPACITY · SAME PERSON" from={linking} profile={source} blocked={blocked}
      targets={model.linkTargets.filter(name => name !== linking).map(name => ({ name, profile: profileOf(name, settings) }))}
      onClose={() => setLinking(null)} onLink={to => link(linking, to)} />}
  </Page>
}
