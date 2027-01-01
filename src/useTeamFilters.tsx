import { useMemo, useState, type ReactNode } from 'react'
import { FilterBar } from './components/FilterBar'
import { MultiSelect } from './components/MultiSelect'
import { MonthField, useReleasePeriod, type PiAzure } from './components/PeriodPickers'
import { ProductOwnerFilter } from './components/ProductOwnerFilter'
import { PageViewForEveryone } from './components/ViewForEveryone'
import { timeWritingMonth } from './azureInsights'
import { utcToday } from './businessTime'
import { regions, resourceRoles, type Region, type ResourceRole } from './capacity'
import { narrowPeriod, noFilter, offeredMonths, offeredQuarters, periodMonths, periodOf, periodQuarters, periodYears, quarterOf, type DashboardFilter, type Period } from './dashboard'
import { ownerStreamKeys } from './epicOwners'
import { formatShortDate, monthName } from './format'
import { pageMemory } from './pageMemory'
import { readReleasePeriod, type ReleasePeriodChoice } from './releasePeriod'
import { teamCapacityActualStatuses, teamCapacityPlanStatuses, wholeMonths, wholeMonthsText, type TeamCapacityActualStatus, type TeamCapacityFilter, type TeamCapacityPlanStatus } from './teamCapacity'
import type { AzureWorkspace } from './useAzureWorkspace'
import { useOwnerFilter } from './useOwnerFilter'
import type { PersonalViewsStore } from './usePersonalViews'

// CAP-123, CAP-124: Team Capacity's one period and one set of filters, above the tabs and used by every tab. The period:
// Show Selected month (default) | Year / Quarter / Month | PI | Date range, whole months only (CAP-92). The filters:
// Region, Role, Team member, Stream, Product Owner and Status.
interface Saved { period: Period; filter: DashboardFilter; statuses: string[] }
const storageKey = 'demand-planning-dashboard-v3'
const pageKey = 'teamcapacity'
// CAP-84: one Status filter for both statuses: "Plan: …" and "Actual: …"; a row matches when it has one of the chosen
// Plan statuses (any without) and one of the chosen Actual statuses.
const statusOptions: [string, string][] = [...teamCapacityPlanStatuses.map((status): [string, string] => [`plan:${status}`, `Plan: ${status}`]), ...teamCapacityActualStatuses.map((status): [string, string] => [`actual:${status}`, `Actual: ${status}`])]
const list = <T extends string>(value: unknown, allowed?: readonly T[]) => Array.isArray(value) ? value.filter((entry): entry is T => typeof entry === 'string' && (!allowed || allowed.includes(entry as T))) : []
// OV-15: Year / Quarter / Month starts on the year and quarter of the month picked in the header.
const defaultPeriod = (month: string): Period => ({ years: [Number(month.slice(0, 4))], quarters: [`${month.slice(0, 4)}-Q${quarterOf(month)}`], months: [] })
// The choice is remembered in this browser; a period saved in the earlier format ({ year, … }) still loads (periodOf).
// MYD-08: with personal views the choice follows the person (Git), else this browser keeps it.
const readSaved = (month: string, stored?: unknown): Saved => {
  const fallback: Saved = { period: defaultPeriod(month), filter: noFilter, statuses: [] }
  try {
    const saved = (stored && typeof stored === 'object' ? stored : JSON.parse(pageMemory.getItem(storageKey) ?? 'null')) as Partial<Saved> | null
    if (!saved) return fallback
    return {
      period: periodOf(saved.period, fallback.period),
      filter: { regions: list(saved.filter?.regions, regions), roles: list(saved.filter?.roles, resourceRoles), people: list(saved.filter?.people), streams: list(saved.filter?.streams) },
      statuses: list(saved.statuses, statusOptions.map(([key]) => key)),
    }
  } catch { return fallback }
}
const showOf = (stored: unknown): ReleasePeriodChoice | undefined => { const show = (stored as { show?: unknown } | null | undefined)?.show; return show ? readReleasePeriod(show) : undefined }
const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const shortMonth = (month: string) => `${monthLabels[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`

export function useTeamFilters({ month, setMonth, azure, views }: { month: string; setMonth: (month: string) => void; azure: PiAzure & Pick<AzureWorkspace, 'items'>; views?: PersonalViewsStore }) {
  const [stored] = useState(() => views?.filter('dashboard', (entry) => entry))
  const [saved, setSaved] = useState(() => readSaved(month, stored))
  const owners = useOwnerFilter('dashboard')
  const currentYear = Number(utcToday().slice(0, 4))
  // OV-16: Year → Quarter → Month. Nothing ticked in Year = the current year; changing a level drops what no longer fits.
  const { period } = saved
  const countingYears = periodYears(period, currentYear), several = countingYears.length > 1
  const months = periodMonths(period, currentYear)
  const label = months.length === 1 ? monthName(months[0])
    : months.length === countingYears.length * 12 ? `${countingYears.join(', ')} (whole ${several ? 'years' : 'year'})`
      : period.months.length || !period.quarters.length ? months.map(shortMonth).join(', ')
        : periodQuarters(period, currentYear).map((quarter) => `Q${quarter.slice(6)} ${quarter.slice(0, 4)}`).join(', ')
  // The years offered: those in the Time Writing data, this year, the header month's year and any chosen (OV-15).
  const years = [...new Set([...azure.items.map((item) => Number(timeWritingMonth(item.title)?.slice(0, 4))).filter((year) => year > 2000), ...period.years, currentYear, Number(month.slice(0, 4))])].sort((a, b) => a - b)
  const keep = (value: Saved, show: ReleasePeriodChoice) => {
    try { pageMemory.setItem(storageKey, JSON.stringify(value)) } catch { /* convenience only */ }
    views?.setFilter('dashboard', { ...value, show })
  }
  const setPeriod = (next: Period) => update({ period: narrowPeriod(next, currentYear) })
  const show = useReleasePeriod(pageKey, month, azure, {
    allMonths: false, monthField: <MonthField month={month} setMonth={setMonth} />, initial: showOf(stored), onChange: (choice) => keep(saved, choice),
    months: { label, months, controls: <span className="team-period-months" role="group" aria-label="Year, quarter and month">
      <MultiSelect label="Year" options={years.map((year) => [String(year), String(year)])} value={period.years.map(String)} onChange={(value) => setPeriod({ ...period, years: value.map(Number) })} />
      <MultiSelect label="Quarter" options={offeredQuarters(countingYears).map((quarter) => [quarter, several ? `Q${quarter.slice(6)} ${quarter.slice(0, 4)}` : `Q${quarter.slice(6)}`])} value={period.quarters} onChange={(value) => setPeriod({ ...period, quarters: value })} />
      <MultiSelect label="Month" options={offeredMonths(periodQuarters(period, currentYear)).map((entry) => [entry, several ? shortMonth(entry) : monthLabels[Number(entry.slice(5)) - 1]])} value={period.months} onChange={(value) => setPeriod({ ...period, months: value })} />
    </span> },
  })
  function update(next: Partial<Saved>) { const value = { ...saved, ...next }; setSaved(value); keep(value, show.choice) }
  const setFilter = (change: Partial<DashboardFilter>) => update({ filter: { ...saved.filter, ...change } })

  // CAP-92: whole months only — a month only partly in a Date range is left out of every tab.
  const { kind } = show.shown, ranged = kind !== 'month'
  const whole = wholeMonths(show.shown.slices), wholeText = ranged ? wholeMonthsText(show.shown.slices, monthName, (day) => formatShortDate(day)) : ''
  const counted = whole.counted, nothingCounted = !counted.length
  const name = kind === 'month' ? monthName(month) : whole.left.length && counted.length ? (counted.length === 1 ? monthName(counted[0]) : `${monthName(counted[0])} – ${monthName(counted[counted.length - 1])}`) : show.shown.label
  const slicesKey = ranged && !nothingCounted ? JSON.stringify(show.shown.slices) : ''
  const slices = useMemo(() => slicesKey ? JSON.parse(slicesKey) as typeof show.shown.slices : undefined, [slicesKey])

  // PIR-69: the Product Owner filter narrows the streams (Epics) to those of the chosen Product Owners, with the Stream
  // filter (both: the streams in both).
  const filterOf = (streamKeys: readonly string[]) => {
    const ofOwners = ownerStreamKeys(owners.file, azure.items, streamKeys, owners.value)
    const streams = ofOwners ? (saved.filter.streams.length ? saved.filter.streams.filter((key) => ofOwners.includes(key)) : ofOwners) : saved.filter.streams
    return { ...saved.filter, streams: ofOwners && !streams.length ? ['@no-stream'] : streams }
  }
  const epicKeys = azure.items.filter((item) => item.workItemType === 'Epic').map((item) => item.key)
  const filterKey = JSON.stringify([filterOf(epicKeys), saved.statuses])
  const [filter, members] = useMemo((): [DashboardFilter, TeamCapacityFilter] => {
    const [own, statuses] = JSON.parse(filterKey) as [DashboardFilter, string[]]
    return [own, { ...own,
      planStatuses: statuses.filter((value) => value.startsWith('plan:')).map((value) => value.slice(5) as TeamCapacityPlanStatus),
      actualStatuses: statuses.filter((value) => value.startsWith('actual:')).map((value) => value.slice(7) as TeamCapacityActualStatus),
    }]
  }, [filterKey])
  const inUse = [saved.filter.regions.length && 'region', saved.filter.roles.length && 'role', saved.filter.people.length && 'team member', saved.filter.streams.length && 'stream', owners.active && 'Product Owner', saved.statuses.length && 'status'].filter((entry): entry is string => Boolean(entry))
  const changed = inUse.length > 0 || show.choice.kind !== 'month'
  const reset = () => { const value = { period: defaultPeriod(month), filter: noFilter, statuses: [] }; setSaved(value); show.setChoice({ kind: 'month', key: '' }, true); keep(value, { kind: 'month', key: '' }); owners.change([]) }

  // CAP-131: one row — the period, the filters and what the page adds (extra: the calculation profile).
  const partly = wholeText && <small className="muted team-capacity-counted">{wholeText}</small>
  const filters = (options: { people: readonly string[]; streams: readonly [string, string][] }, me: string, extra?: ReactNode) => <>
    <FilterBar id="page:team-capacity" className="dash-filters" label="Team capacity filters" active={inUse.length}>
      {show.bar}
      <MultiSelect label="Region" options={regions.map((region) => [region, region])} value={saved.filter.regions} onChange={(value) => setFilter({ regions: value as Region[] })} />
      <MultiSelect label="Role" options={resourceRoles.map((role) => [role, role])} value={saved.filter.roles} onChange={(value) => setFilter({ roles: value as ResourceRole[] })} />
      <MultiSelect label="Team member" people options={options.people.map((person) => [person, person === me ? `${person} (me)` : person])} value={saved.filter.people} onChange={(value) => setFilter({ people: value })} search />
      <MultiSelect label="Stream" options={[...options.streams]} value={saved.filter.streams} onChange={(value) => setFilter({ streams: value })} search />
      <ProductOwnerFilter filter={owners} />
      <MultiSelect label="Status" options={statusOptions} value={saved.statuses} onChange={(value) => update({ statuses: value })} />
      {extra}
      <button type="button" className="ghost" disabled={!changed} onClick={reset}>Reset filters</button>
    </FilterBar>
    {partly}
  </>
  const viewForEveryone = <PageViewForEveryone entryKey="dashboard" what="Team Capacity: period and filters" value={{ ...saved, show: show.choice }} onUse={(value) => { setSaved(readSaved(month, value)); show.setChoice(showOf(value) ?? { kind: 'month', key: '' }, true) }} />
  // PUB-09, PUB-11: the period and the filters, written once in a published file (the team member names only with names).
  const published = (streams: readonly [string, string][]) => { const titles = new Map(streams); return [{ label: 'Period', values: [name] }, { label: 'Region', values: [...saved.filter.regions] }, { label: 'Role', values: [...saved.filter.roles] }, { label: 'Team member', values: [...saved.filter.people], person: true }, { label: 'Stream', values: saved.filter.streams.map((key) => titles.get(key) ?? key) }, { label: 'Product Owner', values: owners.active ? ['filtered'] : [] }, { label: 'Status', values: [...saved.statuses] }] }
  return { viewForEveryone, filters, published, notice: show.notice, shown: show.shown, ranged, whole, wholeText, months: counted, nothingCounted, name, slices, filter, members, inUse }
}
export type TeamFilters = ReturnType<typeof useTeamFilters>
