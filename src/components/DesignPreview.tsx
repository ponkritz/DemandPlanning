import { useState } from 'react'
import { epicColors } from '../chartUtils'
import { popupWidths, type PopupSize, type TableDefaults } from '../tableDefaults'
import { DataTable, type DataColumn } from './DataTable'
import { TableDefaultsContext } from './tableDesign'
import { ParetoChart, type ParetoItem } from './WorkloadCharts'

// UI-50 (product owner, 18 Dec 2026: "Create Design defaults.. In UI itself", chose live preview): what the design defaults
// look like, drawn with the real building blocks — a sample table (the shared DataTable), a sample chart (ChartFrame with
// its Data labels) and the pop-up widths to scale — under the values given: the saved ones on the page, the ones being
// edited in an Edit… pop-up (before Save). The values reach only this preview (TableDefaultsContext around it; the
// pop-up widths drawn as scaled boxes, never as the CSS variables of the app), so nothing else changes until Save.
// Synthetic sample data only. data-guard="off": trying the sample table's controls is no unsaved change (UI-48).
export type PreviewPart = 'tables' | 'charts' | 'popups'
interface SampleRow { id: string; release: string; owner: string; due: string; hours: number; note: string }
const sampleRows: SampleRow[] = [
  { id: 'r1', release: 'Sample release 4.2', owner: 'Ana Costa', due: '2027-01-15', hours: 120, note: 'A longer note that shows how Wrap text changes the rows of a table.' },
  { id: 'r2', release: 'Sample release 4.3', owner: 'Ben Ito', due: '2027-02-12', hours: 86.5, note: 'Short note' },
  { id: 'r3', release: 'Sample release 5.0', owner: 'Cleo Ruiz', due: '2027-03-26', hours: 42, note: '' },
]
const sampleColumns: DataColumn<SampleRow>[] = [
  { id: 'release', label: 'Release', value: (row) => row.release },
  { id: 'owner', label: 'Owner', value: (row) => row.owner },
  { id: 'due', label: 'Due date', value: (row) => row.due, firstSortDesc: true },
  { id: 'hours', label: 'Planned (h)', value: (row) => row.hours, align: 'right', firstSortDesc: true },
  { id: 'note', label: 'Note', value: (row) => row.note },
]
const sampleWork: ParetoItem[] = [{ key: 'a', title: 'Sample A', work: 48 }, { key: 'b', title: 'Sample B', work: 30 }, { key: 'c', title: 'Sample C', work: 14 }, { key: 'd', title: 'Sample D', work: 8 }]
const sizeName: Record<PopupSize, string> = { popupWidth: 'Pop-up', popupWideWidth: 'Wide pop-up', popupLargeWidth: 'Large editor' }
// The screen the widths are drawn against (a common laptop width); a pop-up wider than it uses the whole screen.
const screen = 1440

export function DesignPreview({ defaults, parts = ['tables', 'charts', 'popups'] }: { defaults: TableDefaults; parts?: PreviewPart[] }) {
  // Remounted when the values change, so the sample table starts as a new table would (density, wrap) with each change.
  const [colors] = useState(() => epicColors([]))
  const key = JSON.stringify(defaults)
  return <TableDefaultsContext.Provider value={defaults}>
    <div className="design-preview" data-guard="off" aria-label="Preview" role="region">
      {parts.includes('tables') && <div className="design-preview-part" key={`tables:${key}`}>
        <p className="field-label">Sample table</p>
        <DataTable id="design-defaults-preview" columns={sampleColumns} rows={sampleRows} rowKey={(row) => row.id} exportName="Sample table" caption="A sample table with the design defaults" />
      </div>}
      {parts.includes('charts') && <div className="design-preview-part" key={`charts:${defaults.chartDataLabels}`}>
        <p className="field-label">Sample chart</p>
        <ParetoChart items={sampleWork} colors={colors} noun="item" measure="sample hours" />
      </div>}
      {parts.includes('popups') && <div className="design-preview-part">
        <p className="field-label">Pop-up widths on a {screen} px screen</p>
        <div className="design-preview-screen" role="list" aria-label={`Pop-up widths on a ${screen} px screen`}>
          {(Object.keys(popupWidths) as PopupSize[]).map((size) => <div key={size} role="listitem" className="design-preview-popup" data-width={defaults[size]}>
            <span className="design-preview-box" style={{ inlineSize: `${Math.min(100, (defaults[size] / screen) * 100)}%` }} />
            <small>{sizeName[size]} · {defaults[size]} px</small>
          </div>)}
        </div>
      </div>}
    </div>
  </TableDefaultsContext.Provider>
}
