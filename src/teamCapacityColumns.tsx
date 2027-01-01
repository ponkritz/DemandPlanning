import { Util } from './components/Util'
import { Pill, type BandTint } from './components/ui'
import type { DataColumn } from './components/DataTable'
import { bandOf, type Bands } from './dashboard'
import { monthOpenText, showsMonthOpen, teamCapacityColumnSpecs, statusTone, utilOf, type ColumnContext, type TeamCapacityRow } from './teamCapacityColumnSpecs'
import type { TeamCapacityStatus } from './teamCapacity'

// MYD-33, MYD-34: the columns of Team Capacity's table except Team member, built once for both pages (Team Capacity and the
// My hours table of My dashboard). The figures and texts are in teamCapacityColumns.ts.
export const adhocCell = (text: string) => <span className="adhoc-figure">{text}</span>

// CAP-83: the tint of the actual-hours figures — amber while the actuals are not completed (CAP-82, CAP-85), else the band of the
// actual utilization (over red, balanced green; spare: blue on the tile, none in a row, so the table stays calm).
export const actualTint = (notCompleted: boolean, actual: number, capacity: number, spare: boolean, bands: Bands): BandTint | undefined => {
  if (notCompleted) return 'warning'
  const band = bandOf(utilOf(actual, capacity), bands)
  return band === 'over' ? 'over' : band === 'balanced' ? 'balanced' : band === 'spare' && spare ? 'spare' : undefined
}

export function teamCapacityColumns(context: ColumnContext, bands: Bands): DataColumn<TeamCapacityRow>[] {
  const actualBlock = (row: TeamCapacityRow) => { const tint = actualTint(row.actualStatus === 'Actuals not completed', row.actualHours, row.capacityHours, false, bands); return tint ? `band-tint band-tint-${tint}` : undefined }
  return teamCapacityColumnSpecs(context).map((spec): DataColumn<TeamCapacityRow> => {
    const column: DataColumn<TeamCapacityRow> = { id: spec.id, label: spec.label, value: spec.value, ...(spec.hint ? { hint: spec.hint } : {}), ...(spec.align ? { align: spec.align } : {}), ...(spec.groupable === false ? { groupable: false } : {}), ...(spec.shown ? { shown: spec.shown } : {}), ...(spec.actualBlock ? { cellClassName: actualBlock } : {}) }
    if (spec.kind === 'util') return { ...column, render: row => { const [hours, capacity] = spec.util!(row); return <Util value={utilOf(hours, capacity)} bands={bands} unit={false} /> } }
    if (spec.kind === 'status') return { ...column, render: row => <><Pill tone={statusTone[spec.value(row) as TeamCapacityStatus]}>{spec.text(row)}</Pill>{spec.id === 'actualStatus' && showsMonthOpen(row) && <small className="muted"> {monthOpenText}</small>}</> }
    if (spec.kind === 'counted') return { ...column, render: row => <span className={row.countedFromSource === 'own' ? undefined : 'muted'}>{spec.text(row)}</span>, exportValue: spec.text }
    if (spec.kind === 'adhoc') return { ...column, render: row => adhocCell(String(spec.text(row))), exportValue: row => spec.value(row) ?? '—' }
    return column
  })
}
