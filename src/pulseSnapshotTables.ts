import { timeWritingGaps, timeWritingMonth } from './azureInsights.ts'
import { capacityContext, capacityModel, type CapacitySettings } from './capacity.ts'
import type { AppState, AzureWorkItem } from './domain.ts'
import { monthName } from './format.ts'
import { ienCounting, withIenStream } from './ienEpics.ts'
import { previousMonth } from './monthMath.ts'
import { tableRows, type OnDemandPage } from './onDemand.ts'
import { ongoingWork, workFlow } from './pulseCheck.ts'
import { isCounted } from './pulseStreams.ts'
import { monthReleaseRows, supportedLinesOf, type WindchillData } from './pulseReleaseRows.ts'
import { snapshotKind, waitingFor, type PulseSnapshot, type SnapshotCell, type SnapshotColumn, type SnapshotPage, type SnapshotTable, type SnapshotWait } from './pulseSnapshot.ts'
import { defaultStreamReleases, type ReleaseStream } from './releaseOverview.ts'
import { streamLabel, windchillStreamExports } from './streams.ts'
import { teamCapacity } from './teamCapacity.ts'
import { teamCapacityColumnSpecs } from './teamCapacityColumnSpecs.ts'
import { writeXlsx, type XlsxCell, type XlsxSheet } from './xlsx.ts'

// PSN-02, PSN-04: the tables of a month's snapshot, worked out by the functions of the pages themselves (Pulse Check's
// Releases, Last month and Ongoing activities; Team Capacity's Team workload), so a snapshot shows what the pages showed.
// Loaded on demand (NFR-08).
// A records or On-Demand page as a table; null: it could not be read here (it is waited for, never left out silently).
export interface SnapshotExtra { key: string; name: string; page: OnDemandPage | null }
export interface SnapshotInput {
  state: AppState
  items: AzureWorkItem[] // with the imported Historical hours, as the pages read them
  profiles: Parameters<typeof defaultStreamReleases>[1]
  windchill: WindchillData
  people?: string[] // the Time Writing team's names
  excluded: string[] // the team's Streams not counted (QV-67)
  pages: SnapshotPage[] // PSN-09: the pages chosen
  extras: SnapshotExtra[] // the records and On-Demand pages among them, as read
}
const hours = (value: number | null | undefined) => value == null ? null : Math.round(value * 100) / 100
const clip = (value: string) => value.length > 10_000 ? value.slice(0, 10_000) : value
const n = (label: string): SnapshotColumn => ({ label, type: 'number' }), d = (label: string): SnapshotColumn => ({ label, type: 'date' }), t = (label: string): SnapshotColumn => ({ label })
const linkOf = (url: string) => /^https:\/\//i.test(url) ? url : ''
const day = (value: string | undefined) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString().slice(0, 10) : ''

// What the snapshot waits for (PSN-03): the Time Writing data, every stream with a connection and every imported export.
export function snapshotWaits(input: Omit<SnapshotInput, 'items'>, month: string): SnapshotWait[] {
  const { windchill } = ienCounting(input.state, [], input.windchill)
  const streams = defaultStreamReleases(input.state, input.profiles, month).filter((stream) => !stream.notSetUp).map((stream) => ({ name: streamLabel(stream.name), fetchedAt: stream.fetchedAt }))
  const exports = windchillStreamExports(windchill.views).flatMap(({ name, view }) => { const source = view && windchill.sources.find((entry) => entry.viewId === view.id); return view ? [{ name: streamLabel(name), fetchedAt: source?.fetchedAt ?? '' }] : [] })
  const needs = (key: string) => input.pages.some((page) => page.key === key)
  const hoursNeeded = ['work', 'utilization', 'members', 'gaps', 'ongoing'].some(needs)
  const waits = waitingFor(month, { name: 'Time Writing', fetchedAt: input.state.azureBacklogScope?.fetchedAt ?? '' }, needs('releases') ? [...streams, ...exports] : []).filter((wait) => !wait.hours || hoursNeeded)
  return [...waits, ...input.extras.filter((extra) => !extra.page).map((extra) => ({ name: extra.name, fetchedAt: '' }))]
}

export function buildSnapshot(input: SnapshotInput, month: string, by: { name: string; at: string }): PulseSnapshot {
  const { state, items, profiles, excluded } = input
  const before = previousMonth(month), label = monthName(month), savedDay = by.at.slice(0, 10)
  const { ien, windchill } = ienCounting(state, items, input.windchill)
  const streamsAt = (at: string) => withIenStream(defaultStreamReleases(state, profiles, at), ien, at)
  const settings: CapacitySettings = capacityContext(state)
  const tables: SnapshotTable[] = []
  const add = (key: string, id: string, title: string, columns: SnapshotColumn[], rows: SnapshotCell[][], note?: string) => { tables.push({ id, tab: input.pages.find((page) => page.key === key)?.name ?? title, title, ...(note ? { note } : {}), columns, rows: rows.map((row) => row.map((cell) => typeof cell === 'string' ? clip(cell) : cell)) }) }
  const holds = (key: string) => input.pages.some((page) => page.key === key)

  // ---- Releases: per stream, and the releases behind the counts ----
  if (holds('releases')) {
    const now = streamsAt(month), earlier = streamsAt(before)
    const rows = monthReleaseRows(now, windchill, month, profiles), rowsBefore = monthReleaseRows(earlier, windchill, before, profiles)
    const lines = supportedLinesOf(now, windchill, month, profiles), linesBefore = supportedLinesOf(earlier, windchill, before, profiles)
    const names = [...new Set([...now, ...earlier, ...lines, ...linesBefore].map((entry) => entry.name))]
    // A Windchill export not imported, and a stream without data, has no count: it is not a 0 (QV-133).
    const missing = (name: string, streams: ReleaseStream[], found: typeof lines) => {
      const stream = streams.find((entry) => entry.name === name)
      if (stream) return stream.notSetUp ? 'not set up' : stream.noData ?? (stream.fetchedAt ? '' : 'no data')
      return found.find((entry) => entry.name === name)?.why ?? ''
    }
    const count = (list: typeof rows, name: string, kind: string) => list.filter((row) => row.stream === name && row.kind === kind).length
    const perStream = names.map((name) => {
      const stream = now.find((entry) => entry.name === name), why = missing(name, now, lines), whyBefore = missing(name, earlier, linesBefore)
      const of = (list: typeof rows, kind: string, reason: string) => { const found = count(list, name, kind); return reason && !found ? null : found }
      const completed = of(rows, 'Completed', why), supported = of(rows, 'Supported', why), completedBefore = of(rowsBefore, 'Completed', whyBefore), supportedBefore = of(rowsBefore, 'Supported', whyBefore)
      const source = windchillStreamExports(windchill.views).find((entry) => entry.name === name)?.view
      const read = stream?.fetchedAt || (source ? windchill.sources.find((entry) => entry.viewId === source.id)?.fetchedAt : '') || ''
      return [streamLabel(name), isCounted(excluded, name) ? 'Yes' : 'No', completed, completedBefore, supported, supportedBefore, stream && !why ? stream.documents : null, day(read), why] satisfies SnapshotCell[]
    })
    add('releases', 'streams', `Releases per stream · ${label}`, [t('Stream'), t('Counted'), n('Completed'), n('Completed the month before'), n('Supported'), n('Supported the month before'), n('Documents'), d('Data from'), t('No count because')], perStream, 'Counted: No — the team left this stream out of Pulse Check’s totals.')
    add('releases', 'releases', `Counted releases · ${label}`, [t('Stream'), t('Counted as'), t('Release'), t('Release type'), d('Counted on'), t('Source'), t('State'), n('ID'), n('Documents'), t('Details'), { label: 'Link', type: 'link' }],
      rows.map((row) => [streamLabel(row.stream), row.kind, row.release, row.type, day(row.date), row.source, row.state, row.id ?? null, row.documents ?? null, row.details, linkOf(row.url)]))
  }

  // ---- Work opened and closed ----
  if (holds('work')) {
    const flow = workFlow(items, month, settings.absenceEpicId)
    const flowColumns = [n('Features opened'), n('Features closed'), n('Stories opened'), n('Stories closed')]
    add('work', 'work-streams', `Work closed and opened · ${label}`, [t('Stream (Epic)'), n('Epic ID'), ...flowColumns], flow.streams.map((stream) => [stream.title, stream.epic?.id ?? null, stream.counts.Feature.created, stream.counts.Feature.closed, stream.counts['User Story'].created, stream.counts['User Story'].closed]))
    add('work', 'work-items', `Features and User Stories · ${label}`, [t('Change'), n('ID'), t('Title'), t('Type'), t('State'), t('Stream (Epic)'), t('Assigned to'), { label: 'Link', type: 'link' }],
      flow.items.map(({ item, stream, change }) => [change === 'created' ? 'Opened' : 'Closed', item.id, item.title, item.workItemType, item.state, stream, item.assignedTo, linkOf(item.url)]))
  }

  // ---- Utilization: the team, by name, and by name and stream ----
  if (holds('utilization')) {
    const model = capacityModel(items, month, settings), profile = `Calculation profile: ${model.profile.name}.`
    add('utilization', 'team', `Team utilization · ${label}`, [t('Figure'), n('Value')], [
      ['Utilization (%)', hours(model.totals.utilization)], ['Funded (h)', hours(model.totals.funded)], ['Absence (h)', hours(model.totals.absence)], ['Work (h)', hours(model.totals.work)], ['NPRA (h)', hours(model.totals.npra)],
      ['People', model.people.length], ['Overloaded', model.counts.overloaded]], profile)
    add('utilization', 'people', `Utilization by name · ${label}`, [t('Person'), t('Role'), t('Region'), t('Status'), n('Funded (h)'), n('Absence (h)'), n('Available (h)'), n('Work (h)'), n('Training (h)'), n('Other NPRA (h)'), n('Common activities (h)'), n('Total planned (h)'), n('Total actual (h)'), n('Actual utilization (%)')],
      model.people.map((person) => [person.name, settings.profiles?.[person.name]?.role ?? '', settings.profiles?.[person.name]?.region ?? '', person.status, hours(person.funded), hours(person.absence), hours(person.available), hours(person.work), hours(person.training), hours(person.npraOther), hours(person.reservedActual), hours(person.utilizedPlanned), hours(person.utilized), hours(person.utilization)]), profile)
    add('utilization', 'people-streams', `Hours by name and stream · ${label}`, [t('Person'), t('Stream (Epic)'), n('Planned (h)'), n('Actual (h)')], model.people.flatMap((person) => person.streams.map((stream) => [person.name, stream.title, hours(stream.planned), hours(stream.work)])))
    add('utilization', 'stream-hours', `Hours by stream · ${label}`, [t('Stream (Epic)'), n('Planned (h)'), n('Actual (h)'), n('People')], model.streams.map((stream) => [stream.title, hours(stream.planned), hours(stream.work), model.people.filter((person) => person.streams.some((entry) => entry.key === stream.key)).length]))
  }

  // ---- Team members: Team Capacity's Team workload, every column ----
  if (holds('members')) {
    const team = teamCapacity({ items, month, settings, people: input.people, now: new Date(by.at) })
    const specs = teamCapacityColumnSpecs({ settings, planBelow: team.planBelow, actualsBelow: team.actualsBelow, actualsWindow: team.actualsWindow })
    add('members', 'members', `Team members · ${label}`, [t('Team member'), ...specs.map((spec) => spec.align === 'right' ? n(spec.label) : t(spec.label))],
      team.rows.map((row) => [row.name, ...specs.map((spec): SnapshotCell => { const value = spec.text(row); return typeof value === 'number' ? hours(value) : value === '—' ? (spec.align === 'right' ? null : '') : value })]))
  }

  // ---- Time Writing gaps ----
  if (holds('gaps')) {
    const gaps = timeWritingGaps(items, month)
    const gap = (kind: string, item: AzureWorkItem): SnapshotCell[] => [kind, item.id, item.title, item.assignedTo, linkOf(item.url)]
    add('gaps', 'gaps', `Time Writing gaps · ${label}`, [t('Gap'), n('ID'), t('Title'), t('Assigned to'), { label: 'Link', type: 'link' }],
      [...gaps.storiesWithoutTask.map((item) => gap('User Story without a Task', item)), ...gaps.tasksWithoutMonth.map((item) => gap('Task without a month', item)), ...gaps.tasksWithoutFeature.map(({ task }) => gap('Task without a Feature', task))])
  }

  // ---- Ongoing activities: as they were on the day of the snapshot ----
  if (holds('ongoing')) {
    const ongoing = ongoingWork(items, savedDay.slice(0, 7), savedDay, timeWritingMonth, settings.absenceEpicId)
    add('ongoing', 'ongoing', `Ongoing activities on ${savedDay}`, [t('Stream'), n('ID'), t('Title'), t('Type'), t('State'), t('Assigned to'), t('Iteration'), d('Target date'), t('Past Target Date'), n('Booked (h)'), { label: 'Link', type: 'link' }],
      ongoing.items.map(({ item, stream, booked, overdue }) => [stream, item.id, item.title, item.workItemType, item.state, item.assignedTo, item.iterationPath, day(item.targetDate), overdue ? 'Yes' : '', hours(booked), linkOf(item.url)]), 'In progress on the day the snapshot was saved, not at the end of the month.')
  }

  // ---- PSN-09: the records and On-Demand pages chosen, as their export shows them (formulas as computed that day) ----
  for (const { key, page } of input.extras) {
    if (!page) continue
    const [headers, ...cells] = tableRows(page, page.rows, savedDay)
    add(key, key.replace(':', '-'), page.name, headers.map((header) => t(String(header))), cells.map((row) => row.map((cell) => cell === undefined ? null : typeof cell === 'string' || typeof cell === 'number' ? cell : cell === null ? null : String(cell))), `As it was on ${savedDay}.`)
  }

  const notes = snapshotWaits(input, month).map((wait) => `${wait.name}: ${wait.fetchedAt ? `the data was read on ${day(wait.fetchedAt)}` : 'no data was found'}.`)
  return { schema: 1, kind: snapshotKind, month, savedAt: by.at, savedBy: by.name || 'Unknown', notes, tables }
}

// PSN-07: Download (Excel) — one sheet per table, texts as text cells (CON-69).
export function snapshotSheets(snapshot: PulseSnapshot): XlsxSheet[] {
  const used = new Set<string>()
  const name = (table: SnapshotTable) => { const base = table.title.split(' · ')[0].replace(/[[\]:*?/\\]/g, ' ').slice(0, 31); let out = base; for (let at = 2; used.has(out.toLowerCase()); at++) out = `${base.slice(0, 27)} ${at}`; used.add(out.toLowerCase()); return out }
  const cell = (value: SnapshotCell, column: SnapshotColumn): XlsxCell => column.type === 'date' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? { date: new Date(`${value}T00:00:00`) } : value
  used.add('snapshot')
  return [{ name: 'Snapshot', rows: [['Pulse Check snapshot', monthName(snapshot.month)], ['Saved (UTC)', snapshot.savedAt.replace('T', ' ').slice(0, 16)], ['Saved by', snapshot.savedBy], ...snapshot.notes.map((note) => ['Older data', note])], widths: [24, 60] },
    ...snapshot.tables.map((table): XlsxSheet => ({ name: name(table), freeze: true, rows: [table.columns.map((column) => column.label), ...table.rows.map((row) => row.map((value, at) => cell(value, table.columns[at])))] }))]
}
export const snapshotWorkbook = (snapshot: PulseSnapshot, dateFormat?: string) => writeXlsx(snapshotSheets(snapshot), dateFormat)
