import { asDate } from './tableDefaults.ts'
import { countedMonth } from './pulseYoy.ts'
import { columnLetter, excelSerial, sheetName, sheetRef, type XlsxCell, type XlsxChart, type XlsxSheet } from './xlsx.ts'
import type { DayRange } from './businessTime.ts'
import type { AzureWorkItem } from './domain'
import type { ReleaseStream } from './releaseOverview.ts'
import { closedOn } from './pulseCheck.ts'
import { periodComparison, periodStreams, periodWorkFlow } from './pulsePeriods.ts'
import { periodReleaseRows, type CountedReleaseRow, type SourceProfile, type WindchillData } from './pulseReleaseRows.ts'
import { windchillLinesOf } from './cumulativeReleases.ts'
import { streamLabel } from './streams.ts'
import { monthName, pad2 } from './format.ts'

// QV-105, QV-108 Pulse Check → Download (Excel): one workbook of a Quarter / Half-year / Year, PI or Date range view —
// one sheet per period, "Releases <period>" for this period and for the period compared with, holding exactly the rows
// behind its counts (periodReleaseRows, the rows of the page's Counted releases table: the streams counted, then the
// streams not counted under a marker row); Work items data (the Features and User Stories periodWorkFlow counted); and
// the Summary BUILT FROM THEM: every count of its tiles and tables is an Excel formula (COUNTIFS) over the data sheets,
// with the app's own number as the cached value and beside it (In the app) and Matches, and a line chart of the Completed
// releases per month of both periods. The app's numbers come from its own functions (periodComparison over
// periodStreams, periodReleaseRows, periodWorkFlow) with the page's inputs. CON-69: every value read from a source is a
// text cell (inlineStr), never a formula; the only formulas are the app's fixed templates, whose sole inputs are cell
// references and fixed texts. Built only when the person asks for it; nothing is read or written.

export interface PulsePeriodSlices { label: string; months: string[]; days: (DayRange | undefined)[]; perMonth: ReleaseStream[][] }
export interface PulseWorkbookInput {
  current: PulsePeriodSlices
  // The period compared with; previousWhy: why there is none (its counts are "—" and it has no rows).
  previous: PulsePeriodSlices
  previousWhy?: string
  running?: string
  windchill: WindchillData
  profiles?: readonly SourceProfile[]
  items: AzureWorkItem[]
  absenceEpicId?: number
  counted: (stream: string) => boolean
  // The streams the Streams filter leaves out, as their labels.
  notCounted?: string[]
  made: Date
}

const text = (value: unknown): XlsxCell => value == null ? '' : String(value)
const dateCell = (value: string | undefined): XlsxCell => (value ? asDate(value) : undefined) ?? ''
const day = (iso: string): XlsxCell => { const [y, m, d] = iso.split('-').map(Number); return { date: new Date(y, m - 1, d), time: false } }
const lastDay = (month: string) => { const [y, m] = month.split('-').map(Number); return `${month}-${pad2(new Date(Date.UTC(y, m, 0)).getUTCDate())}` }
// The first and last day a period counts: a Date range's days, else its months from the 1st to the last day.
export function periodBounds(period: Pick<PulsePeriodSlices, 'months' | 'days'>) {
  if (!period.months.length) return undefined
  const last = period.months.length - 1
  return { from: period.days[0]?.from ?? `${period.months[0]}-01`, to: period.days[last]?.to ?? lastDay(period.months[last]) }
}

// The page's own counts for a period (`of` in PulseCheckPage): periodStreams over the month's streams and Windchill lines.
type WithWindchill = PulsePeriodSlices & { windchill: WindchillData }
const streamsOf = (period: WithWindchill) => periodStreams(period.perMonth, period.months.map((month, index) => windchillLinesOf(period.windchill, month, period.days[index])))

// The chart colours of the light theme (App.css --viz-series-1, --viz-series-2): this period, the period compared with.
export const vizSeries1 = '#2a78d6', vizSeries2 = '#eb6834'
// Month: the latest month the release was counted in (a date, the 1st), which the Summary's per-month table counts by.
export const releaseDataHeadings = ['Stream', 'Counted as', 'Release', 'Release type', 'Counted on', 'Month', 'Months', 'Source', 'Source type', 'Data from', 'State', 'ID', 'Link', 'Documents', 'Details', 'Counted']
export const workDataHeadings = ['Counted as', 'Month', 'ID', 'Title', 'Type', 'State', 'Stream (Epic)', 'Epic ID', 'Assigned to', 'Created', 'Closed Date', 'Closed date from', 'Changed', 'Counted on', 'Link']
const closedFrom: Record<NonNullable<AzureWorkItem['closedDateFrom']>, string> = { 'state-change': 'State Change Date', resolved: 'Resolved Date', history: 'History' }

// Everything the workbook holds, worked out once: the table's rows, the tiles, the release rows and the work items.
export function pulseWorkbookData(input: PulseWorkbookInput) {
  const current: WithWindchill = { ...input.current, windchill: input.windchill }, previous: WithWindchill = { ...input.previous, windchill: input.windchill }
  const rows = periodComparison(streamsOf(current), streamsOf(previous))
  const countedRows = rows.filter((row) => input.counted(row.name))
  const total = countedRows.reduce((sum, row) => sum + row.releases, 0), totalBefore = countedRows.reduce((sum, row) => sum + row.previousReleases, 0)
  const releaseRows = (period: PulsePeriodSlices) => periodReleaseRows(period.months, period.perMonth, input.windchill, input.profiles ?? [], period.days)
  const flow = periodWorkFlow(input.items, input.current.months, input.absenceEpicId, undefined, input.current.days)
  return { rows, total, totalBefore, current: releaseRows(input.current), previous: input.previousWhy ? [] : releaseRows(input.previous), flow }
}

// The marker row of a period sheet above the rows of the streams not counted (QV-66): left out of every figure.
export const notCountedSection = 'Not counted — the rows below are left out of the Summary’s figures (Streams not counted)'
// A period sheet's name: "Releases <period>", "Rel. <period>" when that is longer than Excel's 31 characters, else cut;
// characters Excel refuses in a sheet name become spaces and a name already used gets " (2)" (sheetName).
export function periodSheetName(label: string, used: Set<string>) {
  const clean = (name: string) => name.replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim()
  const long = clean(`Releases ${label}`)
  return sheetName(long.length <= 31 ? long : clean(`Rel. ${label}`), used)
}
// The rows of a period sheet: the streams counted first, then the streams not counted under their marker row.
function periodRows(rows: CountedReleaseRow[], counted: (stream: string) => boolean) {
  return { counted: rows.filter((row) => counted(row.stream)), notCounted: rows.filter((row) => !counted(row.stream)) }
}

// data: pulseWorkbookData(input) when the caller already has it (counted once per click).
export function pulseWorkbookSheets(input: PulseWorkbookInput, data = pulseWorkbookData(input)): XlsxSheet[] {
  const { label } = input.current, previous = input.previous.label, why = input.previousWhy
  const bounds = periodBounds(input.current), before = why ? undefined : periodBounds(input.previous)
  const none: XlsxCell[] = []
  const flow = data.flow
  // The sheets' final names (writeXlsx keeps them as they are): every formula below refers to these.
  const used = new Set(['summary', 'work items data'])
  const nowSheet = periodSheetName(label, used), thenSheet = why ? '' : periodSheetName(previous, used), workSheet = 'Work items data'
  // The rows each period sheet holds — written below and counted for the cached values from these same lists.
  const now = periodRows(data.current, input.counted), then = periodRows(data.previous, input.counted)
  const written = { current: [...now.counted, ...now.notCounted], previous: [...then.counted, ...then.notCounted] }
  // QV-108: COUNTIFS over a data sheet; a criterion from a Summary cell is matched exactly (its ~ * ? escaped, "=" first,
  // so a label is never read as a wildcard or an operator); every other criterion is one of the fixed texts below.
  const col = (heading: string) => `$${columnLetter(releaseDataHeadings.indexOf(heading))}:$${columnLetter(releaseDataHeadings.indexOf(heading))}`
  const wcol = (heading: string) => `$${columnLetter(workDataHeadings.indexOf(heading))}:$${columnLetter(workDataHeadings.indexOf(heading))}`
  const exact = (ref: string) => `"="&SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(${ref},"~","~~"),"*","~*"),"?","~?")`
  const countifs = (sheet: string, pairs: [string, string][]) => `COUNTIFS(${pairs.map(([range, criterion]) => `${sheetRef(sheet)}!${range},${criterion}`).join(',')})`
  const f = (formula: string, cached: number | string): XlsxCell => ({ formula, cached })
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const countRows = (rows: CountedReleaseRow[], test: (row: CountedReleaseRow) => boolean) => rows.filter(test).length
  // The same month as the Year view's line chart (QV-110): the latest month the release is counted in.
  const monthOf = (row: CountedReleaseRow) => countedMonth(row.months)
  const monthCell = (month: string): XlsxCell => month ? day(`${month}-01`) : ''
  // The layout: the period block, the tiles, the per-stream table, Work closed and opened, the per-month table.
  const head: XlsxCell[][] = [
    [text('Pulse Check'), text(label)],
    [text('Period'), text(label)],
    [text('From'), bounds ? day(bounds.from) : ''],
    [text('To'), bounds ? day(bounds.to) : ''],
    [text('Months'), text(input.current.months.map(monthName).join(', '))],
    [text('Compared with'), text(why ? `${previous} (${why})` : previous)],
    [text('Compared from'), before ? day(before.from) : ''],
    [text('Compared to'), before ? day(before.to) : ''],
    [text('Streams not counted'), text(input.notCounted?.length ? input.notCounted.join(', ') : 'None — every stream counts')],
    [text('Made on'), { date: input.made, time: true }],
    ...(input.running ? [[text('Note'), text(input.running)]] : []),
    [text('How to read'), text('Every count is a formula over the data sheets: edit or delete a row there and the Summary follows. In the app: the number Pulse Check showed; Matches compares both.')],
  ]
  const comparedRow = 6
  const tilesAt = head.length + 2, tableAt = tilesAt + 5 + 2 // 1-based rows of the tiles' heading and the table's heading
  const firstStream = tableAt + 1, totalRow = firstStream + data.rows.length
  const workAt = totalRow + 3, firstEpic = workAt + 1, workTotal = firstEpic + flow.streams.length
  const monthAt = workTotal + 3, firstMonth = monthAt + 1
  const monthCount = Math.max(input.current.months.length, why ? 0 : input.previous.months.length), monthTotal = firstMonth + monthCount
  // The per-stream table: the counts as formulas, the app's numbers beside them (In the app) and Matches.
  const completedOf = (rows: CountedReleaseRow[], name: string, kind: CountedReleaseRow['kind']) => countRows(rows, (row) => same(streamLabel(row.stream), streamLabel(name)) && row.kind === kind)
  const totalOf = (rows: CountedReleaseRow[]) => countRows(rows, (row) => row.kind === 'Completed' && input.counted(row.stream))
  const streamRows = data.rows.map((row, index): XlsxCell[] => {
    const r = firstStream + index, stream = exact(`$A${r}`)
    const nowCount = completedOf(written.current, row.name, 'Completed'), thenCount = completedOf(written.previous, row.name, 'Completed')
    const supported = row.supported != null ? completedOf(written.current, row.name, 'Supported') : undefined
    const matches = nowCount === row.releases && (Boolean(why) || thenCount === row.previousReleases) && (supported == null || supported === row.supported)
    const conditions = [`B${r}=H${r}`, ...(why ? [] : [`C${r}=I${r}`]), ...(supported != null ? [`E${r}=J${r}`] : [])]
    return [text(streamLabel(row.name)),
      f(countifs(nowSheet, [[col('Stream'), stream], [col('Counted as'), '"Completed"']]), nowCount),
      why ? text('—') : f(countifs(thenSheet, [[col('Stream'), stream], [col('Counted as'), '"Completed"']]), thenCount),
      why ? text('—') : f(`B${r}-C${r}`, nowCount - thenCount),
      supported != null ? f(countifs(nowSheet, [[col('Stream'), stream], [col('Counted as'), '"Supported"']]), supported) : row.documents,
      text(supported != null ? 'Supported' : 'Documents (the stream’s figure)'), text(input.counted(row.name) ? 'Counted' : 'Not counted'),
      row.releases, why ? text('—') : row.previousReleases, row.supported ?? '',
      f(`IF(AND(${conditions.join(',')}),"Yes","No")`, matches ? 'Yes' : 'No')]
  })
  const nowTotal = totalOf(written.current), thenTotal = totalOf(written.previous)
  const totalMatches = nowTotal === data.total && (Boolean(why) || thenTotal === data.totalBefore)
  const totalLine: XlsxCell[] = [text('Total'),
    f(countifs(nowSheet, [[col('Counted as'), '"Completed"'], [col('Counted'), '"Counted"']]), nowTotal),
    why ? text('—') : f(countifs(thenSheet, [[col('Counted as'), '"Completed"'], [col('Counted'), '"Counted"']]), thenTotal),
    why ? text('—') : f(`B${totalRow}-C${totalRow}`, nowTotal - thenTotal), '', '', text('Streams counted'),
    data.total, why ? text('—') : data.totalBefore, '', f(`IF(AND(${[`B${totalRow}=H${totalRow}`, ...(why ? [] : [`C${totalRow}=I${totalRow}`])].join(',')}),"Yes","No")`, totalMatches ? 'Yes' : 'No')]
  // Features and User Stories: COUNTIFS over Work items data, per Epic by its ID ("" for the items under no Epic).
  const workCount = (change: 'Opened' | 'Closed', type: string, epic?: string) => countifs(workSheet, [[wcol('Counted as'), `"${change}"`], [wcol('Type'), `"${type}"`], ...(epic ? [[wcol('Epic ID'), epic] as [string, string]] : [])])
  const itemsOf = (change: 'created' | 'closed', type: string, key?: string) => flow.items.filter((entry) => entry.change === change && entry.item.workItemType === type && (key == null || entry.streamKey === key)).length
  const epicRows = flow.streams.map((stream, index): XlsxCell[] => {
    const r = firstEpic + index, epic = stream.epic ? `$B${r}` : '""'
    return [text(stream.title), stream.epic?.id ?? '', f(workCount('Opened', 'Feature', epic), itemsOf('created', 'Feature', stream.key)), f(workCount('Closed', 'Feature', epic), itemsOf('closed', 'Feature', stream.key)), f(workCount('Opened', 'User Story', epic), itemsOf('created', 'User Story', stream.key)), f(workCount('Closed', 'User Story', epic), itemsOf('closed', 'User Story', stream.key))]
  })
  // The per-month table of the line chart: the Completed releases of the streams counted by the latest month each was
  // counted in (the sheets' Month column), so the months add up to the period's Releases.
  const monthRows = Array.from({ length: monthCount }, (_, index): XlsxCell[] => {
    const r = firstMonth + index, nowMonth = input.current.months[index] ?? '', thenMonth = why ? '' : input.previous.months[index] ?? ''
    const monthly = (sheet: string, ref: string) => countifs(sheet, [[col('Counted as'), '"Completed"'], [col('Counted'), '"Counted"'], [col('Month'), ref]])
    const cached = (rows: CountedReleaseRow[], month: string) => countRows(rows, (row) => row.kind === 'Completed' && input.counted(row.stream) && monthOf(row) === month)
    return [monthCell(nowMonth), nowMonth ? f(monthly(nowSheet, `$A${r}`), cached(written.current, nowMonth)) : '', ...(why ? [] : [monthCell(thenMonth), thenMonth ? f(monthly(thenSheet, `$C${r}`), cached(written.previous, thenMonth)) : ''])]
  })
  const summary: XlsxCell[][] = [
    ...head,
    none,
    [text('Tile'), text('Value'), text('Comparison')],
    [text(`Releases · ${label}`), f(`B${totalRow}`, nowTotal), why ? text(why) : f(`$B$${comparedRow}&": "&C${totalRow}`, `${previous}: ${thenTotal}`)],
    [text('Change'), why ? text('—') : f(`D${totalRow}`, nowTotal - thenTotal), why ? text(why) : f(`"against "&$B$${comparedRow}`, `against ${previous}`)],
    [text('Features closed'), f(workCount('Closed', 'Feature'), itemsOf('closed', 'Feature')), f(`${workCount('Opened', 'Feature')}&" opened"`, `${itemsOf('created', 'Feature')} opened`)],
    [text('User Stories closed'), f(workCount('Closed', 'User Story'), itemsOf('closed', 'User Story')), f(`${workCount('Opened', 'User Story')}&" opened"`, `${itemsOf('created', 'User Story')} opened`)],
    none,
    [text(`Releases · ${label} vs ${previous}`)],
    [text('Stream'), text(`Releases ${label}`), text(`Releases ${previous}`), text('Change'), text(`Documents / supported ${label}`), text('Documents or supported'), text('Counted'), text(`In the app: Releases ${label}`), text(`In the app: Releases ${previous}`), text(`In the app: supported ${label}`), text('Matches')],
    ...streamRows,
    totalLine,
    none,
    [text(`Work closed and opened · ${label}`)],
    [text('Stream (Epic)'), text('Epic ID'), text('Features opened'), text('Features closed'), text('Stories opened'), text('Stories closed')],
    ...epicRows,
    [text('Total'), '', f(workCount('Opened', 'Feature'), itemsOf('created', 'Feature')), f(workCount('Closed', 'Feature'), itemsOf('closed', 'Feature')), f(workCount('Opened', 'User Story'), itemsOf('created', 'User Story')), f(workCount('Closed', 'User Story'), itemsOf('closed', 'User Story'))],
    none,
    [text(`Completed releases per month · ${label}${why ? '' : ` vs ${previous}`}`)],
    [text('Month'), text(`Releases ${label}`), ...(why ? [] : [text(`Month of ${previous}`), text(`Releases ${previous}`)])],
    ...monthRows,
    [text('Total'), monthCount ? f(`SUM(B${firstMonth}:B${monthTotal - 1})`, nowTotal) : 0, ...(why ? [] : ['', monthCount ? f(`SUM(D${firstMonth}:D${monthTotal - 1})`, thenTotal) : 0])],
  ]
  // The layout above and the rows' places must agree (a formula refers to them by row number).
  if (summary[tableAt - 1]?.[0] !== 'Stream' || summary[workAt - 1]?.[0] !== 'Stream (Epic)' || summary[monthAt - 1]?.[0] !== 'Month') throw new Error('Pulse Check workbook: the Summary layout is out of step.')
  const serial = (month: string) => excelSerial(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1))
  const cachedColumn = (column: number) => monthRows.map((row) => { const cell = row[column]; return cell && typeof cell === 'object' && 'cached' in cell && typeof cell.cached === 'number' ? cell.cached : 0 })
  const summaryRef = (range: string) => `${sheetRef('Summary')}!${range}`
  const chart: XlsxChart = {
    title: `Completed releases per month · ${label}${why ? '' : ` vs ${previous}`}`, axisTitles: ['Month', 'Releases'],
    categories: summaryRef(`$A$${firstMonth}:$A$${monthTotal - 1}`), categoryFormat: 'mmm yyyy', categoryCache: input.current.months.map(serial),
    series: [
      { nameRef: summaryRef(`$B$${monthAt}`), name: `Releases ${label}`, values: summaryRef(`$B$${firstMonth}:$B$${monthTotal - 1}`), cached: cachedColumn(1), color: vizSeries1 },
      ...(why ? [] : [{ nameRef: summaryRef(`$D$${monthAt}`), name: `Releases ${previous}`, values: summaryRef(`$D$${firstMonth}:$D$${monthTotal - 1}`), cached: cachedColumn(3), color: vizSeries2 }]),
    ],
    from: [12, 1], to: [21, 20],
  }
  const releaseLine = (row: CountedReleaseRow): XlsxCell[] => [text(streamLabel(row.stream)), text(row.kind), text(row.release), text(row.type), dateCell(row.date), monthCell(monthOf(row)), text(row.months.map(monthName).join(', ')), text(row.source), text(row.sourceKind), dateCell(row.fetchedAt), text(row.state), row.id ?? '', text(row.url), row.documents ?? '', text(row.details), text(input.counted(row.stream) ? 'Counted' : 'Not counted')]
  const periodSheet = (rows: ReturnType<typeof periodRows>): XlsxCell[][] => [releaseDataHeadings.map(text), ...rows.counted.map(releaseLine), ...(rows.notCounted.length ? [[text(notCountedSection)], ...rows.notCounted.map(releaseLine)] : [])]
  const widths = [24, 12, 32, 16, 18, 12, 22, 22, 18, 12, 10, 30, 11, 40, 12]
  const epicOf = new Map(flow.streams.map((stream) => [stream.key, stream.epic?.id]))
  const work: XlsxCell[][] = [workDataHeadings.map(text), ...flow.items.map(({ item, stream, streamKey, change, month }): XlsxCell[] => {
    const closed = closedOn(item)
    return [text(change === 'closed' ? 'Closed' : 'Opened'), text(monthName(month)), item.id, text(item.title), text(item.workItemType), text(item.state), text(stream), (streamKey ? epicOf.get(streamKey) : undefined) ?? '', text(item.assignedTo), dateCell(item.createdDate), dateCell(item.closedDate), text(item.closedDate ? item.closedDateFrom ? closedFrom[item.closedDateFrom] : 'Closed Date' : closed ? 'Changed Date' : ''), dateCell(item.changedDate), dateCell(change === 'closed' ? closed : item.createdDate), text(/^https:\/\//i.test(item.url ?? '') ? item.url : '')]
  })]
  return [
    { name: 'Summary', rows: summary, widths: [34, 22, 22, 12, 24, 26, 14, 22, 22, 22, 10], charts: monthCount ? [chart] : [] },
    { name: nowSheet, rows: periodSheet(now), freeze: true, widths },
    ...(why ? [] : [{ name: thenSheet, rows: periodSheet(then), freeze: true, widths }]),
    { name: workSheet, rows: work, freeze: true, widths: [11, 16, 9, 44, 12, 12, 28, 9, 22, 18, 18, 18, 18, 18, 30] },
  ]
}


// The file's name: Pulse-Check-<the period as its Export names it>.xlsx ("Pulse-Check-Q4-2026.xlsx").
export const pulseWorkbookName = (exportLabel: string) => `Pulse-Check-${exportLabel}`.replace(/[^\w.-]+/g, '-') + '.xlsx'
