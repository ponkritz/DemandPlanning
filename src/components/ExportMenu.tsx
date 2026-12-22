import { useEffect, useRef, useState } from 'react'
import { recordJob } from '../backgroundJobs'
import { downloadCsv, downloadXlsx } from '../download'
import { tableCsv, tableSheet, type CellValue } from '../tableDefaults'
import { useCan } from '../useCan'
import { writeXlsx } from '../xlsx'
import { useTableDefaults } from './tableDesign'

// QV-131 Export of a table that is not a DataTable (a chart's Table view, Pulse Check's period tables): the same menu,
// formats and permission as DataTable's Export (UI-10: the team's export formats; CON-94: "Export tables") — Excel and
// CSV through tableCsv / tableSheet (every text cell neutralised against formulas, csvSafe) — plus, for a chart, its
// image (extra). The result goes to Background jobs. No permission or no format: no button.
export interface ExportTable { headers: string[]; rows: CellValue[][] }
export interface ExportExtra { label: string; disabled?: string; run: () => Promise<string> }

const safeName = (name: string) => name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '')

export function ExportMenu({ name, table, extra }: { name: string; table: () => ExportTable; extra?: ExportExtra }) {
  const defaults = useTableDefaults()
  const can = useCan()
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: MouseEvent) => { if (menu.current && !menu.current.contains(event.target as Node)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape) }
  }, [open])
  if (!can('data.export')) return null
  const formats = defaults.exportFormats
  if (!formats.length && !extra) return null
  const file = safeName(name)
  const job = `Export · ${name}`
  const save = (format: 'xlsx' | 'csv') => {
    setOpen(false)
    const { headers, rows } = table()
    if (format === 'csv') downloadCsv(tableCsv(headers, rows), `${file}.csv`)
    else downloadXlsx(writeXlsx([{ name: name.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '), rows: tableSheet(headers, rows) }], defaults.excelDateFormat), `${file}.xlsx`)
    recordJob('export:table', job, { text: `${file}.${format} saved: ${rows.length} row${rows.length === 1 ? '' : 's'}.` })
  }
  const image = () => {
    setOpen(false)
    if (!extra) return
    void extra.run().then((text) => recordJob('export:chart', job, { text })).catch((error: unknown) => { recordJob('export:chart', job, { text: `Not saved: ${error instanceof Error ? error.message : String(error)}`, failed: true }) })
  }
  return <span className="data-table-export" ref={menu}>
    <button type="button" className="ghost data-table-button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>Export ▾</button>
    {open && <span className="view-actions-menu" role="menu">
      {extra && <button type="button" role="menuitem" disabled={Boolean(extra.disabled)} title={extra.disabled} onClick={image}>{extra.label}</button>}
      {formats.map((format) => <button key={format} type="button" role="menuitem" onClick={() => save(format)}>{format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.csv)'}</button>)}
    </span>}
  </span>
}
