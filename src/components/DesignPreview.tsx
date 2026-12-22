import { useState } from 'react'
import { epicColors } from '../chartUtils'
import { formatCurrency, formatDate, formatDateTime, formatHours, formatInteger, formatPercent, formatShortDate } from '../format'
import { referenceScreen, widthOn, type TableDefaults, type WidthSize } from '../tableDefaults'
import { DataTable, type DataColumn } from './DataTable'
import { TableDefaultsContext } from './tableDesign'
import { Metric, Metrics } from './ui'
import { ParetoChart, type ParetoItem } from './WorkloadCharts'

// UI-50, UI-52 (product owner, 18 Dec 2026: "Create Design defaults.. In UI itself", chose live preview): what the design
// defaults look like, drawn with the real building blocks — a sample table (the shared DataTable, also with its Filter by
// column row), sample KPI tiles (Metrics), a sample chart (ChartFrame with its Data labels), the pop-up and drawer widths
// to scale on a chosen screen, the page margins and sample dates and numbers — under the values given: the saved ones on
// the page, the ones being edited in an Edit… pop-up (before Save). The values reach only this preview
// (TableDefaultsContext around it; widths and margins drawn as scaled boxes, never as the CSS variables of the app; the
// formats passed to the helpers), so nothing else changes until Save. Synthetic sample data only. data-guard="off":
// trying the preview's controls is no unsaved change (UI-48).
export type PreviewPart = 'layout' | 'popups' | 'drawers' | 'tables' | 'filters' | 'kpi' | 'charts' | 'formats'
interface SampleRow { id: string; release: string; owner: string; due: string; hours: number; note: string }
const sampleRows: SampleRow[] = [
  { id: 'r1', release: 'Sample release 4.2', owner: 'Ana Costa', due: '2027-01-15', hours: 120, note: 'A longer note that shows how Wrap text changes the rows of a table.' },
  { id: 'r2', release: 'Sample release 4.3', owner: 'Ben Ito', due: '2027-02-12', hours: 86.5, note: 'Short note' },
  { id: 'r3', release: 'Sample release 5.0', owner: 'Cleo Ruiz', due: '2027-03-26', hours: 42, note: '' },
]
const sampleColumns: DataColumn<SampleRow>[] = [
  { id: 'release', label: 'Release', value: (row) => row.release },
  { id: 'owner', label: 'Owner', value: (row) => row.owner },
  { id: 'due', label: 'Due date', value: (row) => row.due, render: (row) => formatShortDate(row.due), firstSortDesc: true },
  { id: 'hours', label: 'Planned (h)', value: (row) => row.hours, render: (row) => formatHours(row.hours), align: 'right', firstSortDesc: true },
  { id: 'note', label: 'Note', value: (row) => row.note },
]
const sampleWork: ParetoItem[] = [{ key: 'a', title: 'Sample A', work: 48 }, { key: 'b', title: 'Sample B', work: 30 }, { key: 'c', title: 'Sample C', work: 14 }, { key: 'd', title: 'Sample D', work: 8 }]
export const widthName: Record<WidthSize, string> = { popupWidth: 'Pop-up', popupWideWidth: 'Wide pop-up', popupLargeWidth: 'Large editor', drawerWidth: 'Drawer' }
// The screens the widths are drawn against: a small laptop, the reference screen of the built-in values, a wide monitor.
export const previewScreens = [1024, 1280, referenceScreen, 1920, 2560]
const sampleTiles = ['Planned', 'Actual', 'Available', 'Utilization', 'Open items', 'Closed items']

export function DesignPreview({ defaults, parts }: { defaults: TableDefaults; parts: PreviewPart[] }) {
  // Remounted when the values change, so the sample table starts as a new table would (density, wrap, filter row).
  const [colors] = useState(() => epicColors([]))
  const [screen, setScreen] = useState(referenceScreen)
  const key = JSON.stringify(defaults)
  const widths = (sizes: WidthSize[]) => <div className="design-preview-part">
    <div className="segmented" role="radiogroup" aria-label="Screen width">{previewScreens.map((value) => <button key={value} type="button" role="radio" aria-checked={screen === value} className={screen === value ? 'active' : ''} onClick={() => setScreen(value)}>{value} px</button>)}</div>
    <div className="design-preview-screen" role="list" aria-label={`Widths on a ${screen} px screen`}>
      {sizes.map((size) => { const width = widthOn(defaults[size], screen); return <div key={size} role="listitem" className="design-preview-popup" data-size={size} data-width={width}>
        <span className="design-preview-box" style={{ inlineSize: `${Math.min(100, (width / screen) * 100)}%` }} />
        <small>{widthName[size]} · {width} px ({defaults[size].pct}% of the window, at least {defaults[size].min} px, at most {defaults[size].max} px)</small>
      </div> })}
    </div>
  </div>
  const layout = defaults.pageLayout
  return <TableDefaultsContext.Provider value={defaults}>
    <div className="design-preview" data-guard="off" aria-label="Preview" role="region">
      {parts.includes('layout') && <div className="design-preview-part" data-layout={`${layout.top} ${layout.right} ${layout.bottom} ${layout.left} ${layout.border ? 'border' : 'none'}`}>
        <p className="field-label">A page in the window (margins to scale)</p>
        <div className="design-preview-window" style={{ padding: `${layout.top}px ${layout.right}px ${layout.bottom}px ${layout.left}px` }}><span className="design-preview-page" data-border={layout.border ? 'on' : 'off'} /></div>
      </div>}
      {parts.includes('popups') && widths(['popupWidth', 'popupWideWidth', 'popupLargeWidth'])}
      {parts.includes('drawers') && widths(['drawerWidth'])}
      {(parts.includes('tables') || parts.includes('filters')) && <div className="design-preview-part" key={`tables:${key}`}>
        <p className="field-label">Sample table</p>
        <DataTable id="design-defaults-preview" columns={sampleColumns} rows={sampleRows} rowKey={(row) => row.id} exportName="Sample table" caption="A sample table with the design defaults" groupFilter={parts.includes('filters')} toolbar={parts.includes('filters') ? <input type="search" className="search" aria-label="Search the sample" placeholder="Search the sample" /> : undefined} />
      </div>}
      {parts.includes('kpi') && <div className="design-preview-part">
        <p className="field-label">Sample KPI tiles</p>
        <Metrics>{sampleTiles.map((label, index) => <Metric key={label} label={label} value={formatHours(1200 / (index + 1), defaults)} hint="sample" />)}</Metrics>
      </div>}
      {parts.includes('charts') && <div className="design-preview-part" key={`charts:${defaults.chartDataLabels}`}>
        <p className="field-label">Sample chart</p>
        <ParetoChart items={sampleWork} colors={colors} noun="item" measure="sample hours" />
      </div>}
      {parts.includes('formats') && <div className="design-preview-part">
        <p className="field-label">Sample dates and numbers</p>
        <dl className="design-preview-values">
          <dt>A date in a sentence</dt><dd data-sample="date">{formatDate('2026-12-18', '—', undefined, defaults)}</dd>
          <dt>A date in a table</dt><dd data-sample="short">{formatShortDate('2026-12-18', '—', defaults)}</dd>
          <dt>Fetched at</dt><dd data-sample="datetime">{formatDateTime('2026-12-18T09:05:00Z', '—', 'UTC', defaults)}</dd>
          <dt>Hours</dt><dd data-sample="hours">{formatHours(1234.567, defaults)}</dd>
          <dt>A count</dt><dd data-sample="count">{formatInteger(12345, defaults)}</dd>
          <dt>A share</dt><dd data-sample="percent">{formatPercent(87.5, 1, defaults)}</dd>
          <dt>An amount</dt><dd data-sample="currency">{formatCurrency(1950, 'EUR', defaults)}</dd>
        </dl>
      </div>}
    </div>
  </TableDefaultsContext.Provider>
}
