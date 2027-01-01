import { csvCell } from './csv.ts'
import type { XlsxCell } from './xlsx.ts'
import { pad2 } from './format.ts'

// The team's design defaults (UI-07…12, UI-45…UI-60): what every table offers and how it starts, chart data labels, the
// sizes of pop-ups and drawers, KPI tiles, the Filter by column row, the on-screen date and number formats and the page
// layout. One shared setting (Admin → Design defaults, saved with the shared app data as table-defaults.json — the name
// kept so older files and versions still read it); a change here changes every page. Each viewer's own choices per
// table — widths, column order, hidden columns, wrap, density — and their own page layout are kept in their browser and win.
export type TableDensity = 'compact' | 'comfortable'
export type ExportFormat = 'xlsx' | 'csv'
export const excelDateFormats = ['yyyy-mm-dd hh:mm', 'dd-mmm-yyyy hh:mm', 'dd/mm/yyyy hh:mm', 'mm/dd/yyyy hh:mm'] as const
export type ExcelDateFormat = typeof excelDateFormats[number]
// UI-53: a width as a share of the window with a lower and an upper limit — CSS clamp(min px, pct vw, max px).
export interface WidthRule { pct: number; min: number; max: number }
// UI-55: KPI tiles per row ('auto': the count rule of UI-STANDARDS §9) and the room inside a tile.
export type KpiPerRow = 'auto' | '4' | '5' | '6'
export type KpiSize = 'compact' | 'roomy'
// UI-57: the on-screen date format ('builtin': as before — long dates in text, "5 Dec 2026" in tables).
export const dateFormats = ['builtin', 'd MMM yyyy', 'yyyy-mm-dd', 'dd/mm/yyyy'] as const
export type DateFormat = typeof dateFormats[number]
// UI-80: the marks of a number on screen — 'comma' 1,234.5 · 'dot' 1.234,5 · 'space' 1 234,5 (a no-break space).
export const numberStyles = ['comma', 'dot', 'space'] as const
export type NumberStyle = typeof numberStyles[number]
// UI-58: the team's page layout (the person's own in Look & feel wins).
export interface TeamPageLayout { top: number; right: number; bottom: number; left: number; border: boolean }
// UI-86: the rows a table draws at most; the others are found with search or a filter and are in the export.
export const rowLimits = [200, 500, 1000, 2000] as const
export type RowLimit = typeof rowLimits[number]
export interface TableDefaults {
  resize: boolean // drag a heading's edge to size a column
  reorder: boolean // drag a heading, or ↑ ↓ in Column options, to move a column
  chooseColumns: boolean // tick columns on or off in Column options
  wrapToggle: boolean // offer Wrap text
  densityToggle: boolean // offer Compact / Comfortable
  exportFormats: ExportFormat[] // the formats Export offers (none: no Export)
  defaultDensity: TableDensity
  defaultWrap: boolean
  stripedRows: boolean // UI-51: every table's rows in alternating colours (off: as before)
  rowLimit: RowLimit // UI-86
  excelDateFormat: ExcelDateFormat // how dates are shown in an Excel export (they are real date-times either way)
  chartDataLabels: boolean // UI-17: whether charts start with their values written on them (each chart can switch its own)
  // UI-47, UI-53: the widths of the three pop-up sizes (Modal default, wide, and the large editors) — % of the window
  // with limits in px (a number from an older file is read as that width on a 1440 px screen).
  popupWidth: WidthRule
  popupWideWidth: WidthRule
  popupLargeWidth: WidthRule
  drawerWidth: WidthRule // UI-54
  kpiPerRow: KpiPerRow // UI-55
  kpiSize: KpiSize // UI-55
  filterRowOpen: boolean // UI-56: the Filter by column row of a table starts shown
  filterBarFolded: boolean // UI-56: every filter row (FilterBar, UI-49) starts folded until the person opens or folds it
  dateFormat: DateFormat // UI-57
  hoursDecimals: 0 | 1 | 2 // UI-57: hours shown with at most this many decimals
  thousands: boolean // UI-57: hours and counts grouped in thousands (1,234)
  numberStyle: NumberStyle // UI-80: the thousands separator and decimal mark (thousands false: no separator, the mark kept)
  pageLayout: TeamPageLayout // UI-58
}
export type PopupSize = 'popupWidth' | 'popupWideWidth' | 'popupLargeWidth'
export type WidthSize = PopupSize | 'drawerWidth'
export const widthSizes: WidthSize[] = ['popupWidth', 'popupWideWidth', 'popupLargeWidth', 'drawerWidth']
// UI-53: the short lists an Admin chooses from.
export const widthChoices = {
  pct: [30, 40, 50, 60, 70, 80, 90, 100],
  min: [320, 400, 480, 560, 640, 720, 800],
  max: [520, 560, 620, 680, 720, 840, 980, 1040, 1180, 1400, 1600],
} as const
// The screen the built-in values are measured against (today's look on it stays as before the % widths).
export const referenceScreen = 1440
export const pageMarginRange = { min: 0, max: 64 } as const
export const builtInPageLayout: TeamPageLayout = { top: 10, right: 20, bottom: 10, left: 20, border: true }
export const tableDefaults: TableDefaults = {
  resize: true, reorder: true, chooseColumns: true, wrapToggle: true, densityToggle: true, exportFormats: ['xlsx', 'csv'], defaultDensity: 'comfortable', defaultWrap: false, stripedRows: false, rowLimit: 1000, excelDateFormat: 'yyyy-mm-dd hh:mm', chartDataLabels: false,
  // On a 1440 px screen: 620, 680 and 1180 px (the fixed widths before UI-53), the drawer 520 px.
  popupWidth: { pct: 50, min: 480, max: 620 }, popupWideWidth: { pct: 50, min: 560, max: 680 }, popupLargeWidth: { pct: 90, min: 720, max: 1180 }, drawerWidth: { pct: 40, min: 400, max: 520 },
  kpiPerRow: 'auto', kpiSize: 'compact', filterRowOpen: false, filterBarFolded: false, dateFormat: 'builtin', hoursDecimals: 2, thousands: true, numberStyle: 'comma', pageLayout: builtInPageLayout,
}

// The width a rule gives on a screen this wide (px), as CSS clamp() does.
export const widthOn = (rule: WidthRule, screen: number) => Math.min(rule.max, Math.max(rule.min, Math.round((rule.pct / 100) * screen)))
// The CSS value of a rule, for the variables on the page root.
export const widthCss = (rule: WidthRule) => `clamp(${rule.min}px, ${rule.pct}vw, ${rule.max}px)`
export const widthVariable: Record<WidthSize, string> = { popupWidth: '--popup-width', popupWideWidth: '--popup-wide-width', popupLargeWidth: '--popup-large-width', drawerWidth: '--drawer-width' }
const nearest = (list: readonly number[], value: number) => list.reduce((best, entry) => Math.abs(entry - value) < Math.abs(best - value) ? entry : best, list[0])
// A fixed width of an older file (px): the same width on a 1440 px screen — at most that width (the nearest limit), the
// smallest share of the window that reaches it, at least the built-in lower limit (never more than the upper one).
export function widthFromPx(px: number, fallback: WidthRule): WidthRule {
  const max = nearest(widthChoices.max, px)
  const pct = widthChoices.pct.find((entry) => (entry / 100) * referenceScreen >= max) ?? 100
  const min = [...widthChoices.min].reverse().find((entry) => entry <= Math.min(fallback.min, max)) ?? widthChoices.min[0]
  return { pct, min, max }
}
function normalizeWidth(raw: unknown, fallback: WidthRule): WidthRule {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 200 && raw <= 4000 ? widthFromPx(raw, fallback) : fallback
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback
  const value = raw as Record<string, unknown>
  const pick = (key: 'pct' | 'min' | 'max') => (widthChoices[key] as readonly number[]).includes(value[key] as number) ? value[key] as number : fallback[key]
  const pct = pick('pct'), min = pick('min'), max = pick('max')
  // The lower limit is never above the upper one (then the largest lower limit that fits).
  return { pct, min: min > max ? [...widthChoices.min].reverse().find((entry) => entry <= max) ?? widthChoices.min[0] : min, max }
}
const margin = (raw: unknown, fallback: number) => typeof raw === 'number' && Number.isFinite(raw) ? Math.round(Math.min(pageMarginRange.max, Math.max(pageMarginRange.min, raw))) : fallback
export function normalizeTeamPageLayout(raw: unknown): TeamPageLayout {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  return { top: margin(value.top, builtInPageLayout.top), right: margin(value.right, builtInPageLayout.right), bottom: margin(value.bottom, builtInPageLayout.bottom), left: margin(value.left, builtInPageLayout.left), border: value.border !== false }
}

// Only known values are kept (a shared setting read from Git is checked like any other input).
export function normalizeTableDefaults(raw: unknown): TableDefaults {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {}
  const flag = (key: keyof TableDefaults) => typeof value[key] === 'boolean' ? value[key] as boolean : tableDefaults[key] as boolean
  const oneOf = <T,>(list: readonly T[], entry: unknown, fallback: T): T => list.includes(entry as T) ? entry as T : fallback
  const formats = Array.isArray(value.exportFormats) ? [...new Set(value.exportFormats.filter((entry): entry is ExportFormat => entry === 'xlsx' || entry === 'csv'))] : tableDefaults.exportFormats
  return {
    resize: flag('resize'), reorder: flag('reorder'), chooseColumns: flag('chooseColumns'), wrapToggle: flag('wrapToggle'), densityToggle: flag('densityToggle'), defaultWrap: flag('defaultWrap'), stripedRows: flag('stripedRows'), chartDataLabels: flag('chartDataLabels'),
    rowLimit: oneOf(rowLimits, value.rowLimit, tableDefaults.rowLimit),
    exportFormats: formats,
    defaultDensity: oneOf(['compact', 'comfortable'] as const, value.defaultDensity, tableDefaults.defaultDensity),
    excelDateFormat: oneOf(excelDateFormats, value.excelDateFormat, tableDefaults.excelDateFormat),
    popupWidth: normalizeWidth(value.popupWidth, tableDefaults.popupWidth), popupWideWidth: normalizeWidth(value.popupWideWidth, tableDefaults.popupWideWidth),
    popupLargeWidth: normalizeWidth(value.popupLargeWidth, tableDefaults.popupLargeWidth), drawerWidth: normalizeWidth(value.drawerWidth, tableDefaults.drawerWidth),
    kpiPerRow: oneOf(['auto', '4', '5', '6'] as const, value.kpiPerRow, tableDefaults.kpiPerRow),
    kpiSize: oneOf(['compact', 'roomy'] as const, value.kpiSize, tableDefaults.kpiSize),
    filterRowOpen: flag('filterRowOpen'), filterBarFolded: flag('filterBarFolded'),
    dateFormat: oneOf(dateFormats, value.dateFormat, tableDefaults.dateFormat),
    hoursDecimals: oneOf([0, 1, 2] as const, value.hoursDecimals, tableDefaults.hoursDecimals),
    thousands: flag('thousands'),
    numberStyle: oneOf(numberStyles, value.numberStyle, tableDefaults.numberStyle),
    pageLayout: normalizeTeamPageLayout(value.pageLayout),
  }
}

// A cell's value for sorting and export: text, a number, a date, or empty.
export type CellValue = string | number | Date | null | undefined
// ISO dates as Azure DevOps and the app write them ("2026-10-03", "2026-10-03T09:15:00Z", "2026-10-03 09:15").
const isoDate = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/
export function asDate(value: CellValue): { date: Date; time: boolean } | undefined {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : { date: value, time: true }
  if (typeof value !== 'string') return undefined
  const match = isoDate.exec(value.trim())
  if (!match) return undefined
  const [, y, m, d, hh, mm, ss, zone] = match
  // With a zone (Azure's UTC times) the viewer's local time; without one, the wall-clock time as written.
  const date = zone ? new Date(value.trim()) : new Date(Number(y), Number(m) - 1, Number(d), Number(hh ?? 0), Number(mm ?? 0), Number(ss ?? 0))
  if (Number.isNaN(date.getTime()) || date.getFullYear() < 1900 || date.getFullYear() > 9999) return undefined
  return { date, time: hh != null }
}
// A date as Excel reads it from a CSV file as a date-time: "2026-10-03 09:15:00" (date only: "2026-10-03").
export const csvDate = ({ date, time }: { date: Date; time: boolean }) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}${time ? ` ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}` : ''}`

export const exportText = (value: CellValue) => { const date = asDate(value); return date ? csvDate(date) : value == null ? '' : String(value) }
export function exportCell(value: CellValue): XlsxCell {
  if (typeof value === 'number') return Number.isFinite(value) ? value : ''
  const date = asDate(value)
  if (date) return date
  return value == null ? '' : String(value)
}
// The CSV of the shown columns and rows: headings, then each cell formula-safe (CON-69) with dates as date-times.
export const tableCsv = (headings: string[], rows: CellValue[][]) => [headings.map(csvCell).join(','), ...rows.map((row) => row.map((value) => csvCell(exportText(value))).join(','))].join('\r\n')
export const tableSheet = (headings: string[], rows: CellValue[][]): XlsxCell[][] => [headings, ...rows.map((row) => row.map(exportCell))]
// DSH-14: a table's Total row as Export writes it (after every data row): the value of each exported column that has
// one, the label ("Total") in the first exported column without one.
export function totalsRow(columnIds: string[], values: Record<string, CellValue>, label = 'Total'): CellValue[] {
  const first = columnIds.findIndex((id) => !(id in values))
  return columnIds.map((id, index) => id in values ? values[id] : index === first ? label : '')
}

// The per-table choices of this viewer, by table id.
export interface TableLayout { order?: string[]; hidden?: string[]; density?: TableDensity }
const layoutKey = (id: string) => `demand-planning-table-layout-v1:${id}`
export function readLayout(id: string, storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): TableLayout {
  try {
    const raw = JSON.parse(storage?.getItem(layoutKey(id)) ?? '{}') as Record<string, unknown>
    const list = (entry: unknown) => Array.isArray(entry) ? entry.filter((item): item is string => typeof item === 'string') : undefined
    return { order: list(raw.order), hidden: list(raw.hidden), density: raw.density === 'compact' || raw.density === 'comfortable' ? raw.density : undefined }
  } catch { return {} }
}
export function saveLayout(id: string, layout: TableLayout, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) { try { storage?.setItem(layoutKey(id), JSON.stringify(layout)) } catch { /* this visit only */ } }

// The columns in the viewer's order: their saved order first, then any column not in it (a new one) at the end.
export function orderedIds(ids: string[], order: string[] = []) {
  const known = order.filter((id, index) => ids.includes(id) && order.indexOf(id) === index)
  return [...known, ...ids.filter((id) => !known.includes(id))]
}
export const moveIdTo = (ids: string[], id: string, target: string) => { const from = ids.indexOf(id), to = ids.indexOf(target); if (from < 0 || to < 0 || from === to) return ids; const next = [...ids]; next.splice(from, 1); next.splice(to, 0, id); return next }
export function compareCells(a: CellValue, b: CellValue) {
  const empty = (value: CellValue) => value == null || value === ''
  if (empty(a) || empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1
  const da = asDate(a), db = asDate(b)
  if (da && db) return da.date.getTime() - db.date.getTime()
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}
