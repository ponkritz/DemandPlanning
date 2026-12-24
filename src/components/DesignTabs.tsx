import type { ReactNode } from 'react'
import type { DesignTabKey } from '../designTabs'
import { builtInDisplay, formatDate, formatInteger, formatNumber } from '../format'
import { dateFormats, excelDateFormats, numberStyles, rowLimits, type NumberStyle, pageMarginRange, widthChoices, type DateFormat, type ExcelDateFormat, type ExportFormat, type TableDefaults, type WidthSize } from '../tableDefaults'
import { widthName, type PreviewPart } from './DesignPreview'

// UI-52…UI-58: what each settable tab of Admin → Design defaults shows in its summary, the fields of its Edit… pop-up
// and the part of the preview it draws. The tabs without an entry here hold fixed rules only (designTabs.ts).
type SetPatch = (patch: Partial<TableDefaults>) => void
export interface TabEditor { title: string; preview: PreviewPart[]; summary: (value: TableDefaults) => [string, string][]; fields: (draft: TableDefaults, set: SetPatch) => ReactNode; invalid?: (draft: TableDefaults) => string }
const yes = (value: boolean) => value ? 'On' : 'Off'
type Flag = { [K in keyof TableDefaults]: TableDefaults[K] extends boolean ? K : never }[keyof TableDefaults]
const flag = (draft: TableDefaults, set: SetPatch, key: Flag, label: string, hint: string) =>
  <label className="check" key={key}><input type="checkbox" checked={draft[key]} onChange={(event) => set({ [key]: event.target.checked })} /><span><strong>{label}</strong> <small className="muted">{hint}</small></span></label>
export const widthText = (rule: TableDefaults[WidthSize]) => `${rule.pct}% of the window, at least ${rule.min} px, at most ${rule.max} px`
const widthFields = (draft: TableDefaults, set: SetPatch, size: WidthSize) => {
  const rule = draft[size], change = (key: 'pct' | 'min' | 'max', value: number) => set({ [size]: { ...rule, [key]: value } })
  const pick = (key: 'pct' | 'min' | 'max', label: string, unit: string) => <label>{label}<select aria-label={`${widthName[size]}: ${label}`} value={rule[key]} onChange={(event) => change(key, Number(event.target.value))}>{widthChoices[key].map((value) => <option key={value} value={value}>{value}{unit}</option>)}</select></label>
  return <fieldset className="plain-fieldset" key={size}><legend className="field-label">{widthName[size]}</legend><div className="design-width-row">{pick('pct', 'Share of the window', '%')}{pick('min', 'At least', ' px')}{pick('max', 'At most', ' px')}</div></fieldset>
}
const widthInvalid = (sizes: WidthSize[]) => (draft: TableDefaults) => { const bad = sizes.find((size) => draft[size].min > draft[size].max); return bad ? `${widthName[bad]}: “At least” is more than “At most”.` : '' }
const popupSizes: WidthSize[] = ['popupWidth', 'popupWideWidth', 'popupLargeWidth']
const dateLabel = (format: DateFormat) => format === 'builtin' ? 'As built in (18 December 2026 in text, 18 Dec 2026 in tables)' : formatDate('2026-12-18', '—', undefined, { ...builtInDisplay, dateFormat: format })
// UI-80: each number style shown by its sample (1,234.5 · 1.234,5 · 1 234,5).
const numberLabel = (style: NumberStyle) => formatNumber(1234.5, {}, { ...builtInDisplay, numberStyle: style })
const sides = [['top', 'Top'], ['right', 'Right'], ['bottom', 'Bottom'], ['left', 'Left']] as const

export const tabEditors: Partial<Record<DesignTabKey, TabEditor>> = {
  layout: {
    title: 'Edit the team page layout', preview: ['layout'],
    summary: ({ pageLayout: layout }) => [['Margins (top / right / bottom / left)', `${layout.top} / ${layout.right} / ${layout.bottom} / ${layout.left} px`], ['Border around the page', layout.border ? 'Shown' : 'Hidden'], ['A person\'s own layout', 'Wins (Look & feel → Page layout)']],
    fields: (draft, set) => <>
      <div className="look-margins" role="group" aria-label="Page margins">{sides.map(([key, label]) => <label key={key}>{label} (px)<input type="number" min={pageMarginRange.min} max={pageMarginRange.max} step={1} inputMode="numeric" value={draft.pageLayout[key]} onChange={(event) => set({ pageLayout: { ...draft.pageLayout, [key]: Math.round(Math.min(pageMarginRange.max, Math.max(pageMarginRange.min, Number(event.target.value) || 0))) } })} /></label>)}</div>
      <label className="check"><input type="checkbox" checked={draft.pageLayout.border} onChange={(event) => set({ pageLayout: { ...draft.pageLayout, border: event.target.checked } })} /><span><strong>Show a border around the page</strong></span></label>
      <small className="muted">Everyone who has not set their own page layout in Look & feel gets this one.</small>
    </>,
  },
  popups: {
    title: 'Edit the pop-up sizes', preview: ['popups'], invalid: widthInvalid(popupSizes),
    summary: (value) => popupSizes.map((size) => [widthName[size], widthText(value[size])]),
    fields: (draft, set) => <>{popupSizes.map((size) => widthFields(draft, set, size))}<small className="muted">A pop-up takes this share of the window, never less than “At least” and never more than “At most”; a screen narrower than that uses its whole width.</small></>,
  },
  drawers: {
    title: 'Edit the drawer width', preview: ['drawers'], invalid: widthInvalid(['drawerWidth']),
    summary: (value) => [['Drawer', widthText(value.drawerWidth)]],
    fields: (draft, set) => <>{widthFields(draft, set, 'drawerWidth')}<small className="muted">On a phone a drawer uses the whole width.</small></>,
  },
  tables: {
    title: 'Edit the table defaults', preview: ['tables'],
    summary: (value) => [['Every table offers', [value.resize && 'Resize', value.reorder && 'Move', value.chooseColumns && 'Choose columns', value.wrapToggle && 'Wrap text', value.densityToggle && 'Compact / Comfortable'].filter(Boolean).join(', ') || 'Nothing'], ['Export', value.exportFormats.map((entry) => entry === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.csv)').join(', ') || 'No Export'], ['Date format in Excel', value.excelDateFormat], ['Rows start', `${value.defaultDensity === 'compact' ? 'Compact' : 'Comfortable'}, ${value.defaultWrap ? 'wrapped' : 'one line'}`], ['Alternating row colours', yes(value.stripedRows)], ['Rows drawn at most', formatInteger(value.rowLimit)]],
    fields: (draft, set) => {
      const format = (entry: ExportFormat, label: string) => <label className="check" key={entry}><input type="checkbox" checked={draft.exportFormats.includes(entry)} onChange={(event) => set({ exportFormats: event.target.checked ? [...draft.exportFormats, entry] : draft.exportFormats.filter((item) => item !== entry) })} />{label}</label>
      return <>
        <fieldset className="plain-fieldset"><legend className="field-label">Every table offers</legend>
          {flag(draft, set, 'resize', 'Resize columns', 'drag the edge of a heading; double-click resets it')}
          {flag(draft, set, 'reorder', 'Move columns', 'drag a heading onto another, or ↑ ↓ in Column options')}
          {flag(draft, set, 'chooseColumns', 'Choose columns', 'tick columns on or off in Column options')}
          {flag(draft, set, 'wrapToggle', 'Wrap text', 'a switch between wrapped and one-line cells')}
          {flag(draft, set, 'densityToggle', 'Compact / Comfortable', 'a switch between tight and roomy rows')}
        </fieldset>
        <fieldset className="plain-fieldset"><legend className="field-label">Export</legend>
          {format('xlsx', 'Excel (.xlsx)')}{format('csv', 'CSV (.csv)')}
          <small className="muted">One Export button per table offers the formats ticked here (none: no Export).</small>
          <label>Date format in Excel<select value={draft.excelDateFormat} onChange={(event) => set({ excelDateFormat: event.target.value as ExcelDateFormat })}>{excelDateFormats.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label>
        </fieldset>
        <label>Row density<select value={draft.defaultDensity} onChange={(event) => set({ defaultDensity: event.target.value as TableDefaults['defaultDensity'] })}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
        {flag(draft, set, 'defaultWrap', 'Rows start wrapped', 'text wraps until someone switches it off for a table')}
        {flag(draft, set, 'stripedRows', 'Alternating row colours', 'every second row of every table is tinted, to follow a row across')}
        <label>Rows drawn at most<select value={draft.rowLimit} onChange={(event) => set({ rowLimit: Number(event.target.value) as TableDefaults['rowLimit'] })}>{rowLimits.map((entry) => <option key={entry} value={entry}>{formatInteger(entry)}</option>)}</select><small className="muted">Search or filter to see the others; Export has every row.</small></label>
      </>
    },
  },
  filters: {
    title: 'Edit the filter defaults', preview: ['filters'],
    summary: (value) => [['Filter rows', value.filterBarFolded ? 'Start folded' : 'Start open'], ['Filter by column row', value.filterRowOpen ? 'Starts shown' : 'Starts hidden']],
    fields: (draft, set) => <>
      {flag(draft, set, 'filterBarFolded', 'Filter rows start folded', 'every filter row of a table or page starts as one ▸ Filters button; each person\'s own fold or open of a row is remembered on their computer and wins')}
      {flag(draft, set, 'filterRowOpen', 'The Filter by column row starts shown', 'on every table that offers Filter by column; Hide filters closes it for that visit')}
    </>,
  },
  kpi: {
    title: 'Edit the KPI card defaults', preview: ['kpi'],
    summary: (value) => [['Tiles per row', value.kpiPerRow === 'auto' ? 'Auto (by the number of tiles)' : `${value.kpiPerRow} on a wide screen`], ['Room inside a tile', value.kpiSize === 'roomy' ? 'Roomy' : 'Compact']],
    fields: (draft, set) => <>
      <label>Tiles per row<select value={draft.kpiPerRow} onChange={(event) => set({ kpiPerRow: event.target.value as TableDefaults['kpiPerRow'] })}><option value="auto">Auto (by the number of tiles)</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label>
      <small className="muted">On a screen narrower than 1000 px two tiles per row, on a phone one.</small>
      <label>Room inside a tile<select value={draft.kpiSize} onChange={(event) => set({ kpiSize: event.target.value as TableDefaults['kpiSize'] })}><option value="compact">Compact</option><option value="roomy">Roomy</option></select></label>
    </>,
  },
  charts: {
    title: 'Edit the chart defaults', preview: ['charts'],
    summary: (value) => [['Data labels', yes(value.chartDataLabels)]],
    fields: (draft, set) => flag(draft, set, 'chartDataLabels', 'Data labels', 'every chart shows its values on the bars, lines and slices; each chart has its own Data labels box, kept per computer'),
  },
  formats: {
    title: 'Edit the dates and numbers', preview: ['formats'],
    summary: (value) => [['Dates on screen', dateLabel(value.dateFormat)], ['Hours', `At most ${value.hoursDecimals} decimal${value.hoursDecimals === 1 ? '' : 's'}`], ['Thousands separator', yes(value.thousands)], ['Number style', numberLabel(value.numberStyle)]],
    fields: (draft, set) => <>
      <label>Dates on screen<select value={draft.dateFormat} onChange={(event) => set({ dateFormat: event.target.value as DateFormat })}>{dateFormats.map((entry) => <option key={entry} value={entry}>{dateLabel(entry)}</option>)}</select></label>
      <label>Decimals for hours<select value={draft.hoursDecimals} onChange={(event) => set({ hoursDecimals: Number(event.target.value) as TableDefaults['hoursDecimals'] })}><option value={0}>0 (1,235)</option><option value={1}>1 (1,234.6)</option><option value={2}>2 (1,234.57)</option></select></label>
      {flag(draft, set, 'thousands', 'Thousands separator', 'hours and counts grouped in thousands (1,234)')}
      <label>Number style<select value={draft.numberStyle} onChange={(event) => set({ numberStyle: event.target.value as NumberStyle })}>{numberStyles.map((entry) => <option key={entry} value={entry}>{numberLabel(entry)}</option>)}</select></label>
      <small className="muted">Applies wherever the app formats dates and numbers with its shared helpers; exports, Git files and Azure DevOps keep their own formats (real dates and plain numbers in Excel and CSV, file names YYYY-MM-DD).</small>
    </>,
  },
}
