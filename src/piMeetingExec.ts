// PIR-51…PIR-57, PIR-62 The executive slides of the PI Review Meeting — each one small slide
// maker in the one slideOrder list of piMeeting.ts: Executive summary, Review completion, PI-over-PI trend, Repeat
// carry-overs, Releases in the PI, Hours per Epic, Utilization, Trends / peaks / spikes and
// Long-running Features. The figures come from piMeetingData.ts (worked out when the meeting is built); a figure that
// cannot be worked out shows "—" with the reason. Charts are inline SVG drawn here (no library, no request), in light,
// print-friendly colours, each with a table of the same numbers; every value goes through text().
// PIR-64…PIR-66: every slide is a 16:9 canvas — each maker gives blocks (piMeetingLayout.ts) that run on to "(n of N)"
// slides; the charts are drawn at the canvas width in CSS px (a viewBox of the same size, so 1 unit = 1 px).
// PIR-108, PIR-109: every analytics slide starts with a row of
// KPI cards (the slide's 2–4 key numbers, the tiles of the group dividers), then its chart (left) and its table (right)
// side by side, split together by rows over "(n of N)" slides; no frame or shading around a chart — its axis, axis name,
// values and legend only.
import { movedLabel } from './piMeetingMoved.ts'
import { streamLabel } from './streams.ts'
import { carriedForward, carriedTo, classLabel, closedInPi, epicGroups, historicalTag, historyNote, inSpan, monthLabel, ownerOfEpic, piMonths, repeatRows, showsOwners, spikeFactor, typeLabel, type EpicGroup, type MeetingExec, type Trend } from './piMeetingData.ts'
import { defaultMeetingSettings, isHexColour, monthsLabel, repeatCarryPisOf, type MeetingSettings } from './piMeetingSettings.ts'
import { shownKinds } from './piMeetingSlides.ts'
import { assignedName, plural, text } from './piMeetingText.ts'
import { charWidth, cellOf, contentWidth, fixed, flowSlides, gap, paragraph, table, tiles, type Block, type Cell, type Column, type Piece, type TableSpec, type Tile } from './piMeetingLayout.ts'
import type { Meeting, MeetingFeature, Slide, SlideKind } from './piMeeting.ts'
import { formatNumber } from './format.ts'

// Light, print-friendly series colours (validated categorical slots 1 and 2, a neutral grey for "other"; PIR-98: slot 3
// for Created during the PI and a darker grey for In the PI).
export const chartColours = { closed: '#257de0', carried: '#f47230', created: '#1baf7a', total: '#8a96a8', other: '#c4ccd6', bar: '#257de0', line: '#257de0', spike: '#c62828', grid: '#e3e7ec', axis: '#8a96a8' }
const settingsOf = (meeting: Meeting): MeetingSettings => meeting.settings ?? defaultMeetingSettings()
export const noData = 'Not worked out: the executive figures were not given to this meeting.'
const execOf = (meeting: Meeting): MeetingExec | undefined => meeting.exec
const number = (value: number, digits = 0) => formatNumber(value, { maxDecimals: digits })
const hours = (value: number) => `${number(value, 1)} h`
const percent = (value: number | null) => value == null ? '—' : `${number(value, 1)} %`
const clip = (value: string, max: number) => [...value].length > max ? `${[...value].slice(0, Math.max(1, max - 1)).join('')}…` : value
// How many characters of 12 px chart text fit in `width` px (the same generous width as the layout).
const fits = (width: number) => Math.max(3, Math.floor(width / (12 * charWidth)))

// PIR-61: "—" with the reason, for a value that cannot be worked out (never an invented figure); at most 3 lines.
export const missingBlock = (why: string) => paragraph('missing', `—— ${why}`, { html: `<strong>—</strong> <span>${text(why)}</span>`, padding: 16 })
const note = (value: string) => paragraph('note', value, { font: 13, lineHeight: 18, max: 3 })
const single = (kind: SlideKind, eyebrow: string, title: string, blocks: Block[]): Slide[] => flowSlides(kind, eyebrow, title, blocks)
// PIR-151: the one sentence of a slide whose hours hold Historical hours ('' when they do not), at the start of its note.
const historyLead = (cutoff: string | undefined, holds: boolean) => cutoff && holds ? `${historyNote(cutoff)}; from ${monthLabel(cutoff)} on, Azure DevOps — never both for a month. ` : ''

// ---- inline SVG charts, as wide as the canvas ----
const W = contentWidth
const legendHeight = 24
function legendSvg(series: { name: string; colour: string }[]) {
  let x = 0
  return series.map((entry) => { const at = x; x += 18 + [...entry.name].length * 12 * charWidth + 22; return `<rect x="${at}" y="5" width="12" height="12" rx="2" fill="${entry.colour}"></rect><text x="${at + 18}" y="15" class="label">${text(entry.name)}</text>` }).join('')
}
// Horizontal bars, one row a label: stacked parts (series) or one value. 2px gaps between parts; the total at the end.
// PIR-66: split by bars — as many as fit on the slide, the next ones on the next (the same scale on every part).
// PIR-109: width — narrower beside its table (halfWidth); axis — the axis name under the bars.
export const barRow = 28
// The space between the chart and the table, and the width of each.
export const sideGap = 24
export const halfWidth = (contentWidth - sideGap) / 2
const chartFoot = 22
type BarRow = { label: string; parts: number[]; total?: string }
type Series = { name: string; colour: string }[]
function barDrawer(label: string, rows: readonly BarRow[], series: Series, opts: { width?: number; axis?: string } = {}) {
  const width = opts.width ?? W, narrow = width < W
  const left = narrow ? 150 : 300, right = narrow ? 120 : 170, area = width - left - right, legend = series.length > 1 ? legendHeight : 0, foot = opts.axis ? chartFoot : 0
  const max = Math.max(1, ...rows.map((entry) => entry.parts.reduce((sum, value) => sum + value, 0)))
  const heightOf = (count: number) => legend + count * barRow + 6 + foot
  const draw = (part: readonly BarRow[]): Piece => {
    const height = heightOf(part.length)
    const bars = part.map((entry, at) => {
      const y = legend + 2 + at * barRow
      let x = left
      const parts = entry.parts.map((value, index) => {
        if (value <= 0) return ''
        const width = Math.max(2, value / max * area - 2)
        const rect = `<rect x="${x.toFixed(1)}" y="${y + 5}" width="${width.toFixed(1)}" height="18" rx="3" fill="${series[index]?.colour ?? chartColours.bar}"><title>${text(`${entry.label}: ${series[index]?.name ?? ''} ${number(value, 1)}`)}</title></rect>`
        x += width + 2
        return rect
      }).join('')
      const sum = entry.parts.reduce((total, value) => total + value, 0)
      return `<text x="${left - 8}" y="${y + 19}" text-anchor="end" class="label">${text(clip(entry.label, fits(left - 12)))}<title>${text(entry.label)}</title></text>${parts}<text x="${(x + 4).toFixed(1)}" y="${y + 19}" class="value">${text(clip(entry.total ?? number(sum, 1), fits(right - 8)))}</text>`
    }).join('')
    const axis = opts.axis ? `<text x="${(left + area / 2).toFixed(1)}" y="${height - 6}" text-anchor="middle" class="label">${text(opts.axis)}</text>` : ''
    return { html: `<figure class="chart"><svg class="chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${text(label)}">${legend ? legendSvg(series) : ''}<line x1="${left}" y1="${legend}" x2="${left}" y2="${height - foot}" stroke="${chartColours.axis}" stroke-width="1"></line>${bars}${axis}</svg></figure>`, height }
  }
  return { draw, heightOf, fixedHeight: legend + 6 + foot }
}
export function barChart(label: string, rows: BarRow[], series: Series, opts: { width?: number; axis?: string } = {}): Block {
  const { draw, fixedHeight } = barDrawer(label, rows, series, opts)
  const from = (start: number): Block => ({
    take(room, alone) {
      let count = Math.min(rows.length - start, Math.floor((room - fixedHeight) / barRow))
      if (count < 1) { if (!alone) return {}; count = 1 }
      return { piece: draw(rows.slice(start, start + count)), ...(start + count < rows.length ? { rest: from(start + count) } : {}) }
    },
  })
  return from(0)
}
// A line chart of a trend: the points, the peak labelled, the spikes marked, and the spike line (spikeFactor × average).
export const lineHeight = 240
// PIR-109: width — narrower beside the table of the spikes (halfWidth).
export function lineChart(trend: Trend, width = W): Block {
  const left = 56, right = 64, top = 30, bottom = 44, height = lineHeight, plotW = width - left - right, plotH = height - top - bottom
  const values = trend.points.map((point) => point.value)
  const limit = spikeFactor * trend.average
  const max = Math.max(1, ...values, limit) * 1.1
  const x = (at: number) => left + (trend.points.length === 1 ? plotW / 2 : at / (trend.points.length - 1) * plotW)
  const y = (value: number) => top + plotH - value / max * plotH
  const path = trend.points.map((point, at) => `${x(at).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')
  const unit = trend.unit ? ` ${trend.unit}` : ''
  const room = fits(trend.points.length > 1 ? plotW / (trend.points.length - 1) - 8 : plotW)
  const marks = trend.points.map((point, at) => {
    const spike = trend.spikes.includes(at), peak = trend.peak === at
    const dot = spike ? `<circle cx="${x(at).toFixed(1)}" cy="${y(point.value).toFixed(1)}" r="7" fill="${chartColours.spike}" stroke="#ffffff" stroke-width="2"><title>${text(`${point.label}: ${number(point.value, 1)}${unit} — spike`)}</title></circle>` : `<circle cx="${x(at).toFixed(1)}" cy="${y(point.value).toFixed(1)}" r="4" fill="${chartColours.line}" stroke="#ffffff" stroke-width="2"><title>${text(`${point.label}: ${number(point.value, 1)}${unit}`)}</title></circle>`
    const tag = peak ? `<text x="${x(at).toFixed(1)}" y="${(y(point.value) - 12).toFixed(1)}" text-anchor="middle" class="value">${text(`Peak ${number(point.value, 1)}${unit}`)}</text>` : ''
    return `${dot}${tag}<text x="${x(at).toFixed(1)}" y="${height - 22}" text-anchor="middle" class="label">${text(clip(point.label, Math.min(14, room)))}</text>`
  }).join('')
  const spikeLine = trend.average > 0 ? `<line x1="${left}" y1="${y(limit).toFixed(1)}" x2="${width - right}" y2="${y(limit).toFixed(1)}" stroke="${chartColours.spike}" stroke-width="1" stroke-dasharray="4 4"></line><text x="${left + 4}" y="${(y(limit) - 4).toFixed(1)}" class="label">${text(`${spikeFactor} × average = ${number(limit, 1)}${unit}`)}</text>` : ''
  return fixed(`<figure class="chart"><svg class="chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${text(`${trend.measure}: line chart`)}"><line x1="${left}" y1="${top + plotH}" x2="${width - right}" y2="${top + plotH}" stroke="${chartColours.axis}" stroke-width="1"></line><text x="${left - 8}" y="${top + plotH + 4}" text-anchor="end" class="label">0</text><text x="${left - 8}" y="${top + 4}" text-anchor="end" class="label">${text(number(max, 0))}</text>${spikeLine}<polyline points="${path}" fill="none" stroke="${chartColours.line}" stroke-width="2"></polyline>${marks}</svg></figure>`, height)
}

// ---- PIR-109: the chart (left) and the table (right) side by side ----
// count rows shared by both; chart(start, n) and sheet(start, n, last) draw rows start…start+n−1 (the table's totals row
// with the last part); after — what follows the last part (the note). As many rows as fit, the next ones on the next
// slide, each slide the same rows in both.
export const pieceOfBlock = (block: Block): Piece => block.take(Number.MAX_SAFE_INTEGER, true).piece!
export function sideBySide(count: number, chart: (start: number, size: number) => Piece, sheet: (start: number, size: number, last: boolean) => Piece, after?: Block): Block {
  const tail = after ? pieceOfBlock(after) : undefined
  const pieceOf = (start: number, size: number): Piece => {
    const last = start + size >= count, left = chart(start, size), right = sheet(start, size, last)
    return { html: `<div class="side-by-side"><div class="side-chart">${left.html}</div><div class="side-table">${right.html}</div></div>${last && tail ? tail.html : ''}`, height: Math.max(left.height, right.height) + (last && tail ? gap + tail.height : 0) }
  }
  const from = (start: number): Block => ({
    take(room, alone) {
      let size = 0
      while (start + size < count && pieceOf(start, size + 1).height <= room) size += 1
      if (!size) { if (!alone) return {}; size = 1 }
      return { piece: pieceOf(start, size), ...(start + size < count ? { rest: from(start + size) } : {}) }
    },
  })
  return from(0)
}
// A bar chart beside its table: the same rows (bars and table rows), the table at half the width.
function barsBesideTable(chart: { label: string; rows: BarRow[]; series: Series; axis: string }, spec: TableSpec, after?: Block): Block {
  const bars = barDrawer(chart.label, chart.rows, chart.series, { width: halfWidth, axis: chart.axis })
  return sideBySide(chart.rows.length, (start, size) => bars.draw(chart.rows.slice(start, start + size)),
    (start, size, last) => { const { foot, ...rest } = spec; return pieceOfBlock(table({ ...rest, width: halfWidth, rows: spec.rows.slice(start, start + size), ...(last && foot ? { foot } : {}) })) }, after)
}

// ---- the Epics in the chosen order ----
const groupsOf = (meeting: Meeting) => epicGroups(meeting.features, settingsOf(meeting).epicOrder)
const orderNote = (meeting: Meeting) => `Epics by ${settingsOf(meeting).epicOrder === 'features' ? 'number of Features (most first)' : 'Epic ID'}; click a column header to re-sort.`
const html = (value: string, plain: string, sort?: number | string): Cell => ({ html: value, plain, ...(sort != null ? { value: sort } : {}) })
// PIR-92: a Feature's title in a table, with the label "Moved to PI 27.1" when it was moved to a later PI (sorted by title).
export const movedTag = (movedTo: string) => `<span class="moved">${text(movedLabel(movedTo))}</span>`
export const featureTitleCell = (title: string, movedTo?: string): Cell => movedTo ? { html: `${text(title)} ${movedTag(movedTo)}`, plain: `${title} ${movedLabel(movedTo)}`, value: title } : cellOf(title)
const sortableSpec = (label: string, columns: Column[], rows: Cell[][], foot = ''): TableSpec => ({ label, columns, rows, sortable: true, ...(foot ? { foot } : {}) })
const sortable = (label: string, columns: Column[], rows: Cell[][], foot = ''): Block => table(sortableSpec(label, columns, rows, foot))
// PIR-68: the Product Owner column of a per-Epic table (display names only; "—" for an Epic without one) — only when the
// meeting has Product Owners; the other columns then give it their share (the widths still add up to 100).
const ownerColumn: Column = { label: 'Product Owner', width: 16 }
const ownerCell = (meeting: Meeting, epicId: number | undefined) => cellOf(ownerOfEpic(meeting, epicId) || '—')
// PIR-207: the Assigned To column of the risk slides (Repeat carry-overs, Long-running Features) — always shown; the
// Feature's display name only, never the e-mail ("—" when none or only an e-mail, or in a meeting built before PIR-207).
const assignedColumn: Column = { label: 'Assigned To', width: 12 }
const assignedCell = (value: string | undefined) => cellOf(assignedName(value) || '—')

// PIR-51: Executive summary — per Epic: Features, Closed in the PI, Carried forward, Ad-hoc; a stacked bar per Epic.
interface EpicLine { group: EpicGroup<MeetingFeature>; features: number; closed: number | null; carried: number; adhoc: number }
export function executiveLines(meeting: Meeting): EpicLine[] {
  const span = execOf(meeting)?.span
  return groupsOf(meeting).map((group) => ({ group, features: group.features.length, closed: span ? group.features.filter((feature) => closedInPi(feature, span)).length : null, carried: group.features.filter(carriedForward).length, adhoc: group.features.filter((feature) => feature.adhoc).length }))
}
export function executiveSlides(meeting: Meeting): Slide[] {
  const exec = execOf(meeting), list = executiveLines(meeting)
  const sum = (pick: (line: EpicLine) => number) => list.reduce((total, line) => total + pick(line), 0)
  const closedTotal = exec?.span ? sum((line) => line.closed ?? 0) : null
  const next = new Map<string, number>()
  for (const feature of meeting.features.filter(carriedForward)) { const pi = carriedTo(feature); next.set(pi, (next.get(pi) ?? 0) + 1) }
  const nextText = [...next].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([pi, count]) => `${count} to ${pi}`).join(', ')
  const why = !exec ? noData : exec.span ? '' : exec.spanWhy
  const head = tiles([{ label: 'Features in the PI', value: number(meeting.features.length) }, { label: 'Closed in the PI', value: closedTotal == null ? '—' : number(closedTotal), detail: closedTotal == null ? why : 'Finished with the Closed Date in the PI' }, { label: 'Carried forward', value: number(sum((line) => line.carried)), detail: nextText || 'Move to next PI = Yes: none' }, { label: 'Ad-hoc Features covered', value: number(sum((line) => line.adhoc)), detail: 'tagged ad-hoc' }])
  if (!list.length) return single('executive', 'EXECUTIVE SUMMARY', 'Executive summary', [head, ...(why ? [missingBlock(`Closed in the PI: ${why}`)] : []), paragraph('muted', 'No Features in the PI.')])
  const chart = { label: 'Features per Epic: closed in the PI, carried forward, other', axis: 'Number of Features', rows: list.map((line) => { const closed = line.closed ?? 0, carried = line.group.features.filter((feature) => carriedForward(feature) && !(line.closed != null && closedInPi(feature, exec?.span))).length; return { label: line.group.name, parts: [closed, carried, Math.max(0, line.features - closed - carried)], total: `${line.features}` } }), series: [{ name: 'Closed in the PI', colour: chartColours.closed }, { name: 'Carried forward', colour: chartColours.carried }, { name: 'Other', colour: chartColours.other }] }
  const po = showsOwners(meeting)
  // PIR-109: the columns at half the width — the number columns wider, so their headings take at most two lines.
  const rows = sortableSpec('Executive summary per Epic', [{ label: 'Epic', width: po ? 20 : 28 }, ...(po ? [{ ...ownerColumn, width: 14 }] : []), { label: 'Epic ID', width: po ? 10 : 12, num: true }, { label: 'Features', width: po ? 12 : 14, num: true }, { label: 'Closed in the PI', width: 16, num: true }, { label: 'Carried forward', width: 16, num: true }, { label: 'Ad-hoc', width: po ? 12 : 14, num: true }],
    list.map((line) => [cellOf(line.group.name), ...(po ? [ownerCell(meeting, line.group.epicId)] : []), cellOf(line.group.epicId != null ? `#${line.group.epicId}` : '—', line.group.epicId ?? Number.MAX_SAFE_INTEGER), cellOf(line.features), line.closed == null ? cellOf('—', -1) : cellOf(line.closed), cellOf(line.carried), cellOf(line.adhoc)]),
    `<tr><th scope="row">All Epics</th>${po ? '<td></td>' : ''}<td></td><td class="num">${list.reduce((total, line) => total + line.features, 0)}</td><td class="num">${closedTotal == null ? '—' : closedTotal}</td><td class="num">${sum((line) => line.carried)}</td><td class="num">${sum((line) => line.adhoc)}</td></tr>`)
  return single('executive', 'EXECUTIVE SUMMARY', 'Executive summary', [head, ...(why ? [missingBlock(`Closed in the PI: ${why}`)] : []), barsBesideTable(chart, rows, note(`${orderNote(meeting)} A Feature both closed and carried forward counts as closed in the chart. Carried forward: the latest review headed for ${meeting.pi} says Move to next PI = Yes, or the Feature was moved to a later PI in Azure DevOps (counted once).`))])
}

// PIR-60: Review completion per Epic — % reviewed (a review headed for the PI), the not reviewed count linking to the
// Features not reviewed slide.
export function completionSlides(meeting: Meeting): Slide[] {
  const groups = groupsOf(meeting)
  const reviewedOf = (group: EpicGroup<MeetingFeature>) => group.features.filter((feature) => feature.status === 'reviewed').length
  const share = (done: number, all: number) => all ? Math.round(done / all * 1000) / 10 : 0
  const total = meeting.features.length, done = meeting.features.filter((feature) => feature.status === 'reviewed').length, po = showsOwners(meeting)
  // PIR-106: the number opens the list only while that slide is shown.
  const listed = shownKinds(meeting.settings).includes('not-reviewed')
  const goto = (count: number) => count && listed ? `<button type="button" class="goto" data-goto="not-reviewed">${text(count)}</button>` : text(count)
  const head = tiles([{ label: 'Reviewed', value: total ? `${number(share(done, total), 1)} %` : '—', detail: total ? `${done} of ${total} Features have a review headed for ${meeting.pi}` : 'No Features in the PI' }, { label: 'Not reviewed', value: number(total - done), detail: listed ? 'listed on “Features not reviewed”' : 'the list of them is hidden in this deck' }])
  if (!groups.length) return single('completion', 'REVIEW COMPLETION', 'Review completion per Epic', [head, paragraph('muted', 'No Features in the PI.')])
  return single('completion', 'REVIEW COMPLETION', 'Review completion per Epic', [head,
    barsBesideTable({ label: 'Share of Features reviewed per Epic (%)', axis: 'Features reviewed (%)', rows: groups.map((group) => ({ label: group.name, parts: [share(reviewedOf(group), group.features.length)], total: `${number(share(reviewedOf(group), group.features.length), 1)} %` })), series: [{ name: 'Reviewed %', colour: chartColours.bar }] },
    sortableSpec('Review completion per Epic', [{ label: 'Epic', width: po ? 32 : 44 }, ...(po ? [ownerColumn] : []), { label: 'Features', width: po ? 13 : 14, num: true }, { label: 'Reviewed', width: po ? 13 : 14, num: true }, { label: 'Reviewed %', width: po ? 13 : 14, num: true }, { label: 'Not reviewed', width: po ? 13 : 14, num: true }],
      groups.map((group) => { const count = reviewedOf(group), left = group.features.length - count; return [cellOf(group.name), ...(po ? [ownerCell(meeting, group.epicId)] : []), cellOf(group.features.length), cellOf(count), cellOf(`${number(share(count, group.features.length), 1)} %`, share(count, group.features.length)), html(goto(left), String(left), left)] })),
    note(`${orderNote(meeting)}${listed ? ' A Not reviewed number opens the list of the Features not reviewed.' : ''}`))])
}

// PIR-52: PI-over-PI trend — closed, carried forward, ad-hoc and hours vs the previous PI, worked out the same way.
export function piTrendSlides(meeting: Meeting): Slide[] {
  const exec = execOf(meeting)
  if (!exec) return single('pi-trend', 'PI-OVER-PI TREND', 'PI-over-PI trend', [missingBlock(noData)])
  const list = executiveLines(meeting)
  const now = { closed: exec.span ? list.reduce((sum, line) => sum + (line.closed ?? 0), 0) : null, carried: list.reduce((sum, line) => sum + line.carried, 0), adhoc: list.reduce((sum, line) => sum + line.adhoc, 0), hours: exec.hours.why || exec.hours.missingWhy ? null : exec.hours.total }
  const before = exec.previous
  if (!before) return single('pi-trend', 'PI-OVER-PI TREND', 'PI-over-PI trend', [missingBlock(`No previous PI to compare with: ${exec.previousWhy}`)])
  const row = (label: string, current: number | null, previous: number | null, why: string, format: (value: number) => string = (value) => number(value)): Cell[] => {
    const change = current == null || previous == null ? '' : current > previous ? `<span class="up">▲ ${text(format(current - previous))}</span>` : current < previous ? `<span class="down">▼ ${text(format(previous - current))}</span>` : '<span class="same">= no change</span>'
    const changeText = current == null || previous == null ? '' : current > previous ? `▲ ${format(current - previous)}` : current < previous ? `▼ ${format(previous - current)}` : '= no change'
    const spike = current != null && previous != null && previous > 0 && current > spikeFactor * previous
    return [{ html: text(label), plain: label, head: true }, cellOf(previous == null ? '—' : format(previous)), cellOf(current == null ? '—' : format(current)),
      html(`${change}${spike ? ' <span class="spike-tag">spike</span>' : ''}${why ? ` <small class="muted">${text(why)}</small>` : ''}`, `${changeText}${spike ? ' spike' : ''}${why ? ` ${why}` : ''}`)]
  }
  // PIR-108: the four measures of this PI as KPI cards, each with the previous PI's value and the change.
  const card = (label: string, current: number | null, previous: number | null, format: (value: number) => string = (value) => number(value)): Tile => ({ label, value: current == null ? '—' : format(current), detail: `${before.pi}: ${previous == null ? '—' : format(previous)}${current != null && previous != null ? ` · ${current > previous ? `▲ ${format(current - previous)}` : current < previous ? `▼ ${format(previous - current)}` : '= no change'}` : ''}` })
  const cards = tiles([card('Features closed in the PI', now.closed, before.closed), card('Carried forward', now.carried, before.carried), card('Ad-hoc Features', now.adhoc, before.adhoc), card('Actual hours', now.hours, before.hours, hours)])
  return single('pi-trend', 'PI-OVER-PI TREND', `PI-over-PI trend: ${before.pi} → ${meeting.pi}`, [cards, table({ label: 'PI-over-PI trend', columns: [{ label: 'Measure', width: 26 }, { label: before.pi, width: 14, num: true }, { label: meeting.pi, width: 14, num: true }, { label: 'Change', width: 46, lines: 3 }], rows: [
    row('Features closed in the PI', now.closed, before.closed, now.closed == null ? exec.spanWhy : before.why.closed),
    row('Carried forward', now.carried, before.carried, before.why.carried),
    row('Ad-hoc Features', now.adhoc, before.adhoc, ''),
    row('Actual hours', now.hours, before.hours, now.hours == null ? exec.hours.why || exec.hours.missingWhy || '' : before.why.hours, hours),
  ] }), note(`${historyLead(exec.historyCutoff, Boolean(exec.hours.history?.months.length || before.historical))}${before.pi} is worked out the same way from the same data: its Features, its dates, its reviews (headed for ${before.pi}) and its Time Writing months. A spike: this PI above ${spikeFactor} × the previous PI.`)])
}

// PIR-53: Repeat carry-overs — carried forward in two or more PIs in a row: a risk. PIR-206: in at least N PIs in a row
// (N: the setting, 2…8, default 2) OR long-running (PIR-85's rule, every Feature of the PI), each Feature once, with why it
// is listed; PIR-207: the Assigned To instead of the Product Owner.
export function repeatSlides(meeting: Meeting): Slide[] {
  const exec = execOf(meeting)
  if (!exec) return single('repeat', 'RISK', 'Repeat carry-overs', [missingBlock(noData)])
  const min = repeatCarryPisOf(meeting.settings), inRow = `${min} or more PIs in a row`
  const rows = repeatRows(exec, meeting.settings)
  const rule = `carried forward (Move to next PI = Yes, or moved to a later PI in Azure DevOps) in ${inRow}, or long-running (not finished and created more than N months ago, N per Epic, set in PI setup)${meeting.settings?.repeatEpics?.length ? ', for the Epics chosen' : ''}`
  const left = leftOutNote(exec, meeting.settings)
  if (!rows.length) return single('repeat', 'RISK', 'Repeat carry-overs', [exec.streakWhy && !exec.longInPi ? missingBlock(exec.streakWhy) : paragraph('', `None: no Feature of the PI was carried forward in ${inRow}, and none is long-running.${exec.streakWhy ? ` ${exec.streakWhy}` : ''}`), ...left])
  const listed = (row: typeof rows[number]) => row.carried && row.long ? 'Both' : row.carried ? 'Carry-overs' : 'Long-running'
  return single('repeat', `RISK · ${plural(rows.length, 'FEATURE')}`, 'Repeat carry-overs', [paragraph('warning', `Risk: these Features were ${rule}.`, { padding: 16, max: 3 }),
    sortable('Repeat carry-overs', [{ label: 'ID', width: 7, num: true }, { label: 'Title', width: 19 }, { label: 'Epic', width: 11 }, assignedColumn, { label: 'Listed for', width: 10 }, { label: 'PIs in a row', width: 8, num: true }, { label: 'Carried forward in', width: 15 }, { label: 'Created', width: 9 }, { label: 'Open (months · limit)', width: 9, num: true }],
      rows.map((row) => [cellOf(row.id), featureTitleCell(row.title, row.movedTo), cellOf(row.epic), assignedCell(row.assignedTo), cellOf(listed(row)), row.pis.length ? cellOf(row.pis.length) : cellOf('—', 0), cellOf(row.pis.length ? [...row.pis].reverse().join(' → ') : '—'), cellOf(row.long?.created ?? '—'), row.long ? cellOf(`${number(row.long.months, 1)} · ${monthsLabel(row.long.threshold)}`, row.long.days) : cellOf('—', -1)])),
    ...left, ...(exec.streakWhy ? [note(exec.streakWhy)] : [])])
}
// PIR-241: what the Epics that count and the tag left out — only the Features the slide would list under the current N, a
// Feature caught by both counted under the Epics (meetingExec); no note for a meeting built before (no repeatLeftOut).
export function leftOutNote(exec: MeetingExec, settings: MeetingSettings | undefined): Block[] {
  const left = exec.repeatLeftOut
  if (!left || typeof left !== 'object') return []
  const count = (part: unknown) => part && typeof part === 'object' && Array.isArray((part as MeetingExec).streaks) ? repeatRows(part as MeetingExec, settings).length : 0
  const epics = count(left.epic), tagged = count(left.tag)
  const parts = [...(epics ? [`${plural(epics, 'Feature')} of Epics not chosen for Repeat carry-overs (or without an Epic)`] : []), ...(tagged ? [`${plural(tagged, 'Feature')} tagged “${settings?.repeatSkipTag ?? ''}”`] : [])]
  return parts.length ? [note(`Left out: ${parts.join('; ')}. The Epics and the tag are set in PI Review → Setup → Meeting presentation.`)] : []
}

// ---- PIR-98: Features per group ----
// The four numbers of a group (the Features per group slide and each group's divider): In the PI — every Feature of the
// group in the PI, moved ones included (PIR-94); Created during the PI — the Created Date within the PI's dates; Closed —
// Finished with the Closed Date within the PI (the executive summary's rule, PIR-51); Carried forward — moved to a
// later PI OR Move to next PI = Yes, counted once (PIR-94). Created and Closed are null without the PI's dates.
export interface GroupCounts { inPi: number; created: number | null; closed: number | null; carried: number }
export const groupCounts = (features: readonly MeetingFeature[], span: { start: string; end: string } | undefined): GroupCounts => ({
  inPi: features.length,
  created: span ? features.filter((feature) => inSpan(span, feature.createdDate)).length : null,
  closed: span ? features.filter((feature) => closedInPi(feature, span)).length : null,
  carried: features.filter(carriedForward).length,
})
const spanWhyOf = (meeting: Meeting) => { const exec = execOf(meeting); return !exec ? noData : exec.span ? '' : exec.spanWhy }
// PIR-98: the KPI cards of a group's divider — the same four numbers.
// PIR-158: whose — whose Features the cards count (a group's, or a person's on their divider).
export function groupTiles(meeting: Meeting, features: readonly MeetingFeature[], moved = features.filter((feature) => feature.movedTo).length, whose = 'the team'): Tile[] {
  const counts = groupCounts(features, execOf(meeting)?.span), why = spanWhyOf(meeting)
  return [
    { label: 'In the PI', value: number(counts.inPi), detail: moved ? `${moved} moved to a later PI` : `Features of ${whose}` },
    { label: 'Created during the PI', value: counts.created == null ? '—' : number(counts.created), detail: counts.created == null ? why : 'Created Date in the PI' },
    { label: 'Closed', value: counts.closed == null ? '—' : number(counts.closed), detail: counts.closed == null ? why : 'Finished, Closed Date in the PI' },
    { label: 'Carried forward', value: number(counts.carried), detail: 'moved, or Move to next PI = Yes' },
  ]
}
// PIR-279: a pie chart — the one pie drawer of the deck (the Insights slides, PIS-05, and Features per group). Slices are the
// parts with a value above 0, in order, sized by value / sum (never a division by 0: no slice, no figure without a sum);
// the legend lists them. Default (the Insights pie): the full content width, at most 8 legend entries, the legend text and
// slice titles as given. all: half width beside a table, EVERY slice in the legend (in up to 3 columns, clipped to the
// column, the full text in a tooltip). Every text goes through text().
// suffix — the end of the legend text that is never clipped (the count and the percentage): only the name before it is cut.
export interface PiePart { category: string; value: number; legend?: string; title?: string; suffix?: string }
export interface PieOptions { colour: (at: number) => string; all?: boolean }
export function pieChart(label: string, chartParts: readonly PiePart[], opts: PieOptions): Piece {
  const compact = opts.all === true, width = compact ? halfWidth : contentWidth, r = 84, cx = compact ? r + 8 : 110
  const parts = chartParts.filter((part) => part.value > 0)
  const sum = parts.reduce((total, part) => total + part.value, 0)
  const rowH = compact ? 20 : 22, columns = compact ? Math.min(3, Math.max(1, Math.ceil(parts.length / 12))) : 1, perColumn = Math.max(1, Math.ceil(parts.length / columns))
  const height = compact ? Math.max(200, 14 + perColumn * rowH + 6) : 200, cy = height / 2
  let angle = -Math.PI / 2
  const slices = parts.map((part, at) => {
    const share = sum > 0 ? part.value / sum : 0, next = angle + share * 2 * Math.PI, large = share > 0.5 ? 1 : 0
    const point = (a: number) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`
    const title = text(part.title ?? part.category)
    const path = parts.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${opts.colour(at)}"><title>${text(part.category)}</title></circle>` : `<path d="M ${cx} ${cy} L ${point(angle)} A ${r} ${r} 0 ${large} 1 ${point(next)} Z" fill="${opts.colour(at)}" stroke="#ffffff" stroke-width="1"><title>${title}</title></path>`
    angle = next
    return path
  }).join('')
  const legendX = compact ? 2 * r + 24 : 240, columnWidth = compact ? (width - legendX) / columns : 0
  const chars = compact ? fits(columnWidth - 26) : 0
  const legend = (compact ? parts : parts.slice(0, 8)).map((part, at) => {
    const column = Math.floor(at / perColumn), row = at % perColumn, x = legendX + column * columnWidth, y = 14 + row * rowH
    const shown = part.legend ?? part.category
    const suffix = compact ? part.suffix ?? '' : '', clipped = compact ? `${clip(shown.slice(0, shown.length - suffix.length), Math.max(1, chars - [...suffix].length))}${suffix}` : shown
    return `<rect x="${x}" y="${y}" width="12" height="12" rx="2" fill="${opts.colour(at)}"></rect><text x="${x + 20}" y="${y + 10}" class="label">${text(clipped)}${compact && clipped !== shown ? `<title>${text(shown)}</title>` : ''}</text>`
  }).join('')
  return { html: `<figure class="chart"><svg class="chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${text(label)}">${slices}${legend}</svg></figure>`, height }
}
// PIR-279: the shares of a group in whole per cent — the largest remainder: each share rounded down, the points left over
// (100 − the sum) go one each to the largest remainders (the earlier group first on a tie), so the shares always add up
// to 100. The pie, its legend and the table use these same numbers. A total of 0: every share 0 (never a division by 0).
export function wholeShares(counts: readonly number[]): number[] {
  const total = counts.reduce((sum, value) => sum + Math.max(0, value), 0)
  if (total <= 0) return counts.map(() => 0)
  const floors = counts.map((value) => Math.floor(Math.max(0, value) * 100 / total))
  const order = counts.map((value, at) => ({ at, rest: Math.max(0, value) * 100 % total })).sort((a, b) => b.rest - a.rest || a.at - b.at)
  let left = 100 - floors.reduce((sum, value) => sum + value, 0)
  for (const entry of order) { if (left <= 0) break; floors[entry.at] += 1; left -= 1 }
  return floors
}
// Twelve distinct, print-friendly slice colours (the deck's categorical colours first, then more hues); beyond twelve, a hue
// stepped round the colour wheel by the golden angle.
const pieColours = [chartColours.bar, chartColours.carried, chartColours.created, '#8e5bb5', '#d9a400', '#2a9bb8', '#c2406e', '#7a8a2e', '#5a6bd6', '#a0522d', chartColours.total, chartColours.other]
export const pieColourOf = (at: number) => pieColours[at] ?? `hsl(${Math.round((at * 137.508) % 360)} 55% 45%)`
// PIR-279: the Features per group slide — after the Agenda, with groups only. One KPI card In the PI; a pie of In the PI per
// group (one slice per group with Features) beside the table Group | In the PI | Share (%) with an "All groups" row; no
// note at the bottom. The pie cannot be split: it is on the first of the "(n of N)" slides, the table runs on.
export function featuresPerGroupSlides(meeting: Meeting, sections: readonly { label: string; team?: { short: string }; features: MeetingFeature[] }[]): Slide[] {
  if (!sections.length) return []
  const rows = sections.map((section) => ({ label: section.label, name: section.team?.short || section.label, count: section.features.length }))
  const total = rows.reduce((sum, row) => sum + row.count, 0), withFeatures = rows.filter((row) => row.count > 0).length
  const shares = wholeShares(rows.map((row) => row.count)), shareOf = (at: number) => total > 0 ? shares[at] : null
  const cards = tiles([{ label: 'In the PI', value: number(total), detail: 'Features of all teams' }])
  const cell = (value: number | null) => value == null ? cellOf('—', -1) : cellOf(value)
  const foot = `<tr><th scope="row">All teams</th><td class="num">${number(total)}</td><td class="num">${total > 0 ? 100 : '—'}</td></tr>`
  const columns: Column[] = [{ label: 'Team', width: 50 }, { label: 'In the PI', width: 25, num: true }, { label: 'Share (%)', width: 25, num: true }]
  const tableOf = (start: number, size: number, last: boolean, width?: number) => pieceOfBlock(table({ label: 'Features per team', ...(width ? { width } : {}), columns, rows: rows.slice(start, start + size).map((row, at) => [cellOf(row.label), cellOf(row.count), cell(shareOf(start + at))]), ...(last ? { foot } : {}) }))
  const title = `FEATURES PER TEAM · ${plural(sections.length, 'TEAM', 'TEAMS')}`
  if (withFeatures < 2) {
    const sentence = total === 0 ? `No team has Features in ${meeting.pi}.` : `A pie chart needs at least two teams with Features: one team holds all ${plural(total, 'Feature')}.`
    return single('groups', title, 'Features per team', [cards, paragraph('', sentence, { font: 15, lineHeight: 21, max: 2 }), table({ label: 'Features per team', columns, rows: rows.map((row, at) => [cellOf(row.label), cellOf(row.count), cell(shareOf(at))]), foot })])
  }
  const pie = pieChart('Features per team: In the PI per team — pie chart', rows.map((row, at) => ({ category: row.name, value: row.count, legend: `${row.name} — ${row.count} (${shares[at]} %)`, suffix: ` — ${row.count} (${shares[at]} %)`, title: `${row.label}: ${row.count} (${shares[at]} %)` })), { colour: pieColourOf, all: true })
  // The pie's colour is the position among the groups with Features (the order of its slices).
  const none: Piece = { html: '', height: 0 }
  return single('groups', title, 'Features per team', [cards, sideBySide(rows.length, (start) => start === 0 ? pie : none, (start, size, last) => tableOf(start, size, last, halfWidth))])
}
// PIR-54, PIR-242…PIR-245, PIR-248: Releases in the PI — per ticked stream its Completed and Supported releases, a column
// per month of the PI ("C / S") and its breakdown by its own category; a total row. Layout exception (PIR-109): the
// table (up to 9 columns, a 3-line Breakdown) does not fit at half width, so the chart is full width above it.
export const releasesNote = 'Completed and Supported as each stream’s Release page and Pulse Check count them, each release once over the PI, in the first month of the PI it is counted in; a release counts in a month of the PI — a month whose 15th day is inside the PI’s dates. Supported “—”: the stream has no Supported count. Breakdown: the Completed releases by the stream’s own category — Release Classification or Type of Release (Interoperability); a stream without one, such as Tool Validations, shows “—”.'
export const unnumberedNote = 'A release without a number x.y.z.w cannot be classified and counts as not classified.'
export const oldReleasesWhy = 'Built before 13 Dec 2026: rebuild the meeting for Supported and the months.'
type StreamRow = MeetingExec['releases'][number]
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
// PIR-248: "{category}: {value} {n} · …" — a stream without one "—" (with why when there is one); a meeting built before
// 13 Dec 2026: its Release Classification counts as before.
function breakdownText(entry: StreamRow): string {
  if (entry.releases == null) return entry.why ? `— (${entry.why})` : '—'
  const found = entry.breakdown && typeof entry.breakdown === 'object' ? entry.breakdown : undefined
  if (!found) return entry.classWhy && !entry.classWhy.startsWith('Periodic Review / New Validation') ? `— (${entry.classWhy})` : [...(Array.isArray(entry.classes) ? entry.classes : []).map(([name, count]) => `${name} ${count}`), ...(entry.unclassified ? [`not classified ${entry.unclassified}`] : [])].join(' · ') || '—'
  // A meeting built before Tool Validations had only its count says that the kind was not known: "—" now.
  if (!found.label) return found.why && !found.why.startsWith('Periodic Review / New Validation') ? `— (${found.why})` : '—'
  const values = [...found.counts.map(([name, count]) => `${name} ${count}`), ...(found.unclassified ? [`${found.label === typeLabel ? 'no type' : 'not classified'} ${found.unclassified}`] : [])]
  return values.length ? `${found.label}: ${values.join(' · ')}` : '—'
}
export function releaseSlides(meeting: Meeting): Slide[] {
  const exec = execOf(meeting)
  if (!exec) return single('releases', 'RELEASES', 'Releases in the PI', [missingBlock(noData)])
  if (!exec.releases.length) return single('releases', 'RELEASES', 'Releases in the PI', [paragraph('', `${exec.releasesWhy || 'No release-based streams chosen'}.`), paragraph('muted', 'The streams are ticked in PI Review → Setup → Meeting presentation.')])
  const rows = exec.releases, known = rows.filter((entry) => isCount(entry.releases))
  const old = rows.some((entry) => !Array.isArray(entry.months))
  const months = exec.span ? piMonths(exec.span) : []
  const monthOf = (entry: StreamRow, month: string) => Array.isArray(entry.months) ? entry.months.find((item) => item?.month === month) : undefined
  const withSupported = known.filter((entry) => isCount(entry.supported))
  const sum = (list: readonly StreamRow[], pick: (entry: StreamRow) => number | null | undefined) => list.reduce((total, entry) => total + (pick(entry) ?? 0), 0)
  // PIR-68: a stream's Product Owners — those of its Epics (Admin → Streams → Bulk creation, a custom stream's Epics).
  const streamPo = rows.some((entry) => meeting.streamOwners?.[entry.stream])
  const dates = exec.span ? `${exec.span.start} – ${exec.span.end}` : exec.spanWhy
  const head: Tile[] = [
    { label: 'Completed in the PI', value: known.length ? number(sum(known, (entry) => entry.releases)) : '—', detail: dates },
    { label: 'Supported in the PI', value: withSupported.length ? number(sum(withSupported, (entry) => entry.supported)) : '—', detail: dates },
    { label: 'Streams', value: number(rows.length), detail: rows.map((entry) => streamLabel(entry.stream)).join(', ') },
  ]
  const pair = (completed: number, supported: number | null | undefined) => `${number(completed)} / ${isCount(supported) ? number(supported) : '—'}`
  const monthCell = (entry: StreamRow, month: string): Cell => {
    const found = monthOf(entry, month)
    if (!isCount(entry.releases) || !found || !isCount(found.completed)) return cellOf('—', -1)
    const value = pair(found.completed, found.supported)
    // A meeting saved while typed-in counts were used keeps its mark.
    return found.entered ? html(`${text(value)} <small class="muted">(entered)</small>`, `${value} (entered)`, found.completed) : cellOf(value, found.completed)
  }
  // A narrow column: the reason as plain text (cut with its tooltip); an old snapshot's reason is in the note.
  const supportedCell = (entry: StreamRow): Cell => isCount(entry.releases) && isCount(entry.supported) ? cellOf(entry.supported) : cellOf(isCount(entry.releases) && entry.supportedWhy ? `— ${entry.supportedWhy}` : '—', -1)
  // Widths in % of the full content width: the months share what Stream, Product Owner, the counts and Breakdown leave.
  const fixedWidth = streamPo ? 13 + 12 + 8 + 8 + 23 : 17 + 9 + 9 + 23
  const monthWidth = months.length ? (100 - fixedWidth) / months.length : 0
  const columns: Column[] = [{ label: 'Stream', width: streamPo ? 13 : 17 }, ...(streamPo ? [{ label: 'Product Owner', width: 12 }] : []), { label: 'Completed', width: streamPo ? 8 : 9, num: true }, { label: 'Supported', width: streamPo ? 8 : 9, num: true, lines: 3 }, ...months.map((month) => ({ label: monthLabel(month), width: monthWidth, num: true, lines: 3 })), { label: 'Breakdown', width: months.length ? 23 : 100 - fixedWidth + 23, lines: 3 }]
  const foot = `<tr><th scope="row">All streams</th>${streamPo ? '<td></td>' : ''}<td class="num">${known.length ? text(number(sum(known, (entry) => entry.releases))) : '—'}</td><td class="num">${withSupported.length ? text(number(sum(withSupported, (entry) => entry.supported))) : '—'}</td>${months.map((month) => { const list = known.filter((entry) => isCount(monthOf(entry, month)?.completed)); const supported = list.filter((entry) => isCount(monthOf(entry, month)?.supported)); return `<td class="num">${list.length ? text(pair(sum(list, (entry) => monthOf(entry, month)?.completed), supported.length ? sum(supported, (entry) => monthOf(entry, month)?.supported) : null)) : '—'}</td>` }).join('')}<td></td></tr>`
  const spec = sortableSpec('Releases per stream', columns, rows.map((entry) => [cellOf(streamLabel(entry.stream)), ...(streamPo ? [cellOf(meeting.streamOwners?.[entry.stream] || '—')] : []), cellOf(isCount(entry.releases) ? entry.releases : '—', isCount(entry.releases) ? entry.releases : -1), supportedCell(entry), ...months.map((month) => monthCell(entry, month)), cellOf(breakdownText(entry))]), foot)
  const unnumbered = rows.some((entry) => entry.breakdown?.label === classLabel && entry.breakdown.unclassified > 0)
  const notes = note(`${releasesNote}${unnumbered ? ` ${unnumberedNote}` : ''}${old ? ` ${oldReleasesWhy}` : ''}`)
  // PIR-245: a bar per stream (a stream without a figure "—", no bar), the same scale on every part; then the table.
  return single('releases', 'RELEASES', 'Releases in the PI', [tiles(head),
    ...(known.length ? [barChart('Completed releases per stream', rows.map((entry) => ({ label: streamLabel(entry.stream), parts: [entry.releases ?? 0], total: isCount(entry.releases) ? number(entry.releases) : '—' })), [{ name: 'Completed', colour: chartColours.bar }], { axis: 'Completed releases' })] : []),
    table(spec), notes])
}

// PIR-55: Hours per Epic — actual hours (Completed Work of the month Tasks in the PI's months, by the Feature's Epic) and
// the Allocation %; Utilization — actual ÷ available capacity, the Dashboard's formula.
export function hoursSlides(meeting: Meeting): Slide[] {
  const exec = execOf(meeting)
  if (!exec) return single('hours', 'HOURS', 'Hours per Epic', [missingBlock(noData)])
  const figures = exec.hours
  if (figures.why) return single('hours', 'HOURS', 'Hours per Epic', [missingBlock(figures.why)])
  const featureCount = new Map(groupsOf(meeting).map((group) => [group.epicId, group.features.length]))
  const order = settingsOf(meeting).epicOrder, po = showsOwners(meeting)
  const list = [...figures.byEpic].sort((a, b) => (a.key === 'unmapped' ? 1 : 0) - (b.key === 'unmapped' ? 1 : 0) || (order === 'features' ? (featureCount.get(b.epicId) ?? 0) - (featureCount.get(a.epicId) ?? 0) : 0) || (a.epicId ?? Infinity) - (b.epicId ?? Infinity) || a.title.localeCompare(b.title))
  // PIR-151, PIR-153: an Epic with Historical hours is marked "incl. historical"; a month before the cut-off without them
  // is "—" with the reason (its hours are not in the total).
  const past = Boolean(figures.history?.months.length)
  const epicCell = (entry: (typeof list)[number]) => entry.historical ? html(`${text(entry.title)} <small class="muted">${text(historicalTag)}</small>`, `${entry.title} (${historicalTag})`, entry.title) : cellOf(entry.title)
  return single('hours', `HOURS · ${figures.months.map(monthLabel).join(', ').toUpperCase()}`, 'Hours per Epic', [tiles([{ label: 'Actual hours', value: hours(figures.total), detail: `booked on Epics in the PI’s months${past ? `, ${historicalTag}` : ''}` }, { label: 'Epics', value: number(list.length), detail: 'with hours' }]),
    ...(figures.missingWhy ? [missingBlock(figures.missingWhy)] : []),
    barsBesideTable({ label: 'Actual hours per Epic', axis: 'Actual hours', rows: list.map((entry) => ({ label: entry.title, parts: [entry.hours], total: `${hours(entry.hours)} · ${number(entry.share, 1)} %` })), series: [{ name: 'Actual hours', colour: chartColours.bar }] },
      sortableSpec('Hours per Epic', [{ label: 'Epic', width: po ? 30 : 40 }, ...(po ? [{ ...ownerColumn, width: 19 }] : []), { label: 'Epic ID', width: po ? 15 : 18, num: true }, { label: 'Actual hours', width: po ? 18 : 21, num: true }, { label: 'Allocation %', width: po ? 18 : 21, num: true }], list.map((entry) => [epicCell(entry), ...(po ? [ownerCell(meeting, entry.epicId)] : []), cellOf(entry.epicId != null ? `#${entry.epicId}` : '—', entry.epicId ?? Number.MAX_SAFE_INTEGER), cellOf(hours(entry.hours), entry.hours), cellOf(`${number(entry.share, 1)} %`, entry.share)]), `<tr><th scope="row">All Epics</th>${po ? '<td></td>' : ''}<td></td><td class="num">${text(hours(figures.total))}</td><td class="num">100 %</td></tr>`),
      note(`${historyLead(figures.history?.cutoff, past)}Actuals only: the Completed Work of the Time Writing month Tasks in the PI’s months (a month belongs to the PI that holds its 15th day), by the Feature’s Epic, as Team Capacity counts them. Allocation % = the Epic’s hours ÷ the hours of all Epics.`))])
}
export function utilizationSlides(meeting: Meeting): Slide[] {
  const exec = execOf(meeting)
  if (!exec) return single('utilization', 'UTILIZATION', 'Utilization', [missingBlock(noData)])
  const figures = exec.utilization
  if (figures.why && !figures.byMonth.length) return single('utilization', 'UTILIZATION', 'Utilization', [missingBlock(figures.why)])
  // PIR-151, PIR-153: a month with Historical hours is marked "incl. historical"; a month before the cut-off without them
  // shows "—" (actual and utilization) with the reason and is left out of the team figure.
  const past = Boolean(figures.history?.months.length)
  const monthCell = (entry: (typeof figures.byMonth)[number]) => entry.historical ? html(`${text(monthLabel(entry.month))} <small class="muted">${text(historicalTag)}</small>`, `${monthLabel(entry.month)} (${historicalTag})`, entry.month) : cellOf(monthLabel(entry.month), entry.month)
  const left = figures.history?.missing.length ? ` (${figures.history.missing.map(monthLabel).join(', ')} left out: no Historical hours)` : ''
  return single('utilization', 'UTILIZATION', 'Utilization', [tiles([{ label: 'Team utilization', value: percent(figures.percent), detail: figures.why || `${hours(figures.actual)} actual ÷ ${hours(figures.capacity)} available${left}` }, { label: 'People', value: number(figures.people), detail: 'with Time Writing in the PI’s months' }]),
    ...(figures.missingWhy && !figures.why ? [missingBlock(figures.missingWhy)] : []),
    barsBesideTable({ label: 'Utilization per month (%)', axis: 'Utilization (%)', rows: figures.byMonth.map((entry) => ({ label: monthLabel(entry.month), parts: [entry.percent ?? 0], total: percent(entry.percent) })), series: [{ name: 'Utilization %', colour: chartColours.bar }] },
      sortableSpec('Utilization per month', [{ label: 'Month', width: 28 }, { label: 'Actual hours', width: 24, num: true }, { label: 'Available capacity', width: 24, num: true }, { label: 'Utilization', width: 24, num: true }], figures.byMonth.map((entry) => [monthCell(entry), entry.missing ? cellOf('—', -1) : cellOf(hours(entry.actual), entry.actual), cellOf(hours(entry.capacity), entry.capacity), cellOf(percent(entry.percent), entry.percent ?? -1)])),
      note(`${historyLead(figures.history?.cutoff, past)}The Dashboard’s formula: actual (utilized) hours ÷ available capacity (Funded Hours less absence) for the PI’s months, the team as a whole.`))])
}

// PIR-56: Trends, peaks and spikes — one slide per measure: the line, the peak labelled, the spikes marked and listed.
export function trendSlides(meeting: Meeting): Slide[] {
  const exec = execOf(meeting)
  if (!exec) return single('trends', 'TRENDS, PEAKS AND SPIKES', 'Trends, peaks and spikes', [missingBlock(noData)])
  return exec.trends.flatMap((trend) => {
    const unit = trend.unit ? ` ${trend.unit}` : ''
    if (trend.why) return single('trends', 'TRENDS, PEAKS AND SPIKES', trend.measure, [missingBlock(trend.why)])
    const spikes = trend.spikes.map((at) => trend.points[at])
    // PIR-108: the average, the peak and the number of spikes as KPI cards; PIR-109: the line chart beside the spikes.
    const peak = trend.peak != null ? trend.points[trend.peak] : undefined
    const cards = tiles([{ label: 'Average', value: `${number(trend.average, 1)}${unit}`, detail: `of the ${plural(trend.points.length, 'point')}` }, { label: 'Peak', value: peak ? `${number(peak.value, 1)}${unit}` : '—', detail: peak ? peak.label : 'no point above 0' }, { label: 'Spikes', value: number(spikes.length), detail: `above ${number(spikeFactor * trend.average, 1)}${unit} (${spikeFactor} × the average)` }])
    const chart = pieceOfBlock(lineChart(trend, halfWidth))
    const right = pieceOfBlock(spikes.length ? table({ label: 'Spikes', width: halfWidth, columns: [{ label: 'Spike', width: 24 }, { label: 'Value', width: 20, num: true }, { label: 'Top contributors', width: 56, lines: 3 }], rows: spikes.map((point) => [cellOf(point.label), cellOf(`${number(point.value, 1)}${unit}`), cellOf(point.detail || '—')]) }) : paragraph('muted', 'No spike in this PI.', { width: halfWidth }))
    // PIR-151, PIR-154: the months left out of the line, "—" with the reason; the Historical hours note.
    return single('trends', 'TRENDS, PEAKS AND SPIKES', trend.measure, [cards, ...(trend.missing ? [missingBlock(trend.missing)] : []), fixed(`<div class="side-by-side"><div class="side-chart">${chart.html}</div><div class="side-table">${right.html}</div></div>`, Math.max(chart.height, right.height)), paragraph('rule', `Rule: a spike is a point above ${spikeFactor} × the PI’s average (average ${number(trend.average, 1)}${unit}; spike above ${number(spikeFactor * trend.average, 1)}${unit}).${peak ? ` Peak: ${peak.label}, ${number(peak.value, 1)}${unit}.` : ''}`, { font: 13, lineHeight: 18, max: 3 }), ...(trend.source ? [note(historyLead(exec.historyCutoff, true).trim() || `${trend.source}.`)] : [])])
  })
}

// PIR-57, PIR-85: Long-running Features of the ticked streams — oldest first, each with its Epic's limit in months.
export function longRunningSlides(meeting: Meeting): Slide[] {
  const exec = execOf(meeting)
  if (!exec) return single('long-running', 'LONG-RUNNING', 'Long-running Features', [missingBlock(noData)])
  const figures = exec.long
  if (figures.why) return single('long-running', 'LONG-RUNNING', 'Long-running Features', [missingBlock(figures.why)])
  const counts = sortable('Long-running Features by stream', [{ label: 'Stream', width: 70 }, { label: 'Long-running', width: 30, num: true }], figures.byStream.map((entry) => [cellOf(streamLabel(entry.stream)), entry.why ? html(`— <small class="muted">${text(entry.why)}</small>`, `— ${entry.why}`, -1) : cellOf(entry.count)]))
  const head = note(`Not finished and created more than N months ago (N per Epic, set in PI setup). Age from the Created Date to the build, in months · years · PIs (${figures.piDays ? `one PI = ${figures.piDays} days, the length of ${meeting.pi}` : `PIs —: the dates of ${meeting.pi} are not known`}).`)
  if (!figures.rows.length) return single('long-running', 'LONG-RUNNING', 'Long-running Features', [counts, head, paragraph('', 'None: no open Feature of these streams is older than its limit.')])
  // PIR-207: the Assigned To (always shown) instead of the Product Owner.
  return single('long-running', `LONG-RUNNING · ${plural(figures.rows.length, 'FEATURE')}`, 'Long-running Features', [counts, head, sortable('Long-running Features, oldest first', [{ label: 'ID', width: 7, num: true }, { label: 'Title', width: 19 }, { label: 'Epic', width: 11 }, assignedColumn, { label: 'State', width: 8 }, { label: 'Created', width: 10 }, { label: 'Age (months · years · PIs)', width: 12, num: true }, { label: 'Limit', width: 9, num: true }, { label: 'Move to next PI', width: 12 }],
    figures.rows.map((entry) => [cellOf(entry.id), cellOf(entry.title), cellOf(entry.epic), assignedCell(entry.assignedTo), cellOf(entry.state), cellOf(entry.created), cellOf(`${number(entry.months, 1)} · ${number(entry.years, 1)} · ${entry.pis == null ? '—' : number(entry.pis, 1)}`, entry.days), cellOf(monthsLabel(entry.threshold), entry.threshold), cellOf(entry.move || '—')]))])
}

// The accent colour of the file (validated; the default otherwise).
export const accentOf = (settings: MeetingSettings | undefined) => settings && isHexColour(settings.accent) ? settings.accent.toLowerCase() : defaultMeetingSettings().accent
// Executive slides' styles (the charts, the sortable headers, the dark title slide); `accent` set per build.
// PIR-67: the dark title slide keeps its colours in print too (print-color-adjust: exact).
export const execStyle = (accent: string) => `.slide-title.dark{background:${accent};color:#fff}
.slide-title.dark h1,.slide-title.dark .eyebrow,.slide-title.dark .muted,.slide-title.dark footer,.slide-title.dark .org,.slide-title.dark .qms,.slide-title.dark .title-meta dt,.slide-title.dark .title-meta dd{color:#fff}
.slide-title.dark footer{border-top-color:rgba(255,255,255,.4)}
figure.chart{margin:0}
svg.chart{display:block}
svg.chart .label{font-size:12px;fill:#3b4757}
svg.chart .value{font-size:12px;font-weight:600;fill:#1b2430}
svg.chart .value.small{font-size:11px}
.side-by-side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 ${sideGap}px;align-items:start}
.side-chart,.side-table{min-width:0}
.up{color:#1b5e20;font-weight:600}.down{color:#b71c1c;font-weight:600}.same{color:#56657a}
.spike-tag{display:inline-block;padding:0 6px;border-radius:8px;line-height:17px;background:#fdecea;color:#b71c1c;font-size:12px;font-weight:700}
th button.sort{all:unset;cursor:pointer;display:inline-flex;gap:4px;align-items:flex-start;max-width:100%;vertical-align:top}
th button.sort:focus-visible{outline:2px solid ${accent};outline-offset:2px}
th[aria-sort="ascending"] .arrow::after{content:"▲"}
th[aria-sort="descending"] .arrow::after{content:"▼"}
button.goto{font:inherit;line-height:17px;padding:0 8px;border:1px solid #c4ccd6;border-radius:6px;background:#fff;color:${accent};cursor:pointer;text-decoration:underline;vertical-align:top}
button.goto:focus-visible{outline:2px solid ${accent};outline-offset:2px}
table.t tfoot th,table.t tfoot td{font-weight:700;border-top:2px solid #c4ccd6}
@media print{th button.sort .arrow{display:none}}
`
