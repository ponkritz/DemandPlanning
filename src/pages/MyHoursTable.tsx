import { useMemo } from 'react'
import { DataTable, type DataColumn } from '../components/DataTable'
import { monthName } from '../format'
import { myHoursRows, type MyHoursRow } from '../myHours'
import { bandsOf } from '../teamCapacityColumnSpecs'
import { teamCapacityColumns } from '../teamCapacityColumns'
import type { CapacitySettings } from '../capacity'
import type { AzureWorkItem } from '../domain'

// MYD-33, MYD-34: the table of the My hours section — Month, then the columns of Team Capacity's table without Team
// member (the same builder, teamCapacityColumns), one row per month, the header month first.
export function MyHoursTable({ items, month, settings, names }: { items: readonly AzureWorkItem[]; month: string; settings: CapacitySettings; names: string[] }) {
  const key = names.join('\u0000')
  const { rows, context } = useMemo(() => myHoursRows({ items, month, settings, names }), [items, month, settings, key]) // eslint-disable-line react-hooks/exhaustive-deps
  const columns = useMemo((): DataColumn<MyHoursRow>[] => [
    // A month without a row says why (CAP-56): the reason under the month, the figure cells "—".
    { id: 'month', label: 'Month', value: entry => entry.month, firstSortDesc: true, render: entry => <>{monthName(entry.month)}{entry.name && <small className="muted"> {entry.name}</small>}{entry.reason && <small className="muted"> Not counted: {entry.reason}</small>}</>, exportValue: entry => entry.reason ? `${monthName(entry.month)} (not counted: ${entry.reason})` : entry.name ? `${monthName(entry.month)} (${entry.name})` : monthName(entry.month) },
    ...teamCapacityColumns(context, bandsOf(settings)).map((column): DataColumn<MyHoursRow> => ({
      id: column.id, label: column.label,
      ...(column.hint ? { hint: column.hint } : {}), ...(column.align ? { align: column.align } : {}), ...(column.groupable === false ? { groupable: false } : {}),
      value: entry => entry.row ? column.value?.(entry.row) ?? '' : '—',
      ...(column.render ? { render: (entry: MyHoursRow) => entry.row ? column.render!(entry.row) : <span className="muted">—</span> } : {}),
      ...(column.exportValue ? { exportValue: (entry: MyHoursRow) => entry.row ? column.exportValue!(entry.row) : '—' } : {}),
      ...(column.cellClassName ? { cellClassName: (entry: MyHoursRow) => entry.row ? column.cellClassName!(entry.row) : undefined } : {}),
      ...(column.shown ? { shown: (entry: MyHoursRow) => entry.row ? column.shown!(entry.row) : '' } : {}),
    })),
  ], [context, settings])
  return <DataTable className="my-hours-table team-capacity-striped" id="my-hours" groupFilter={false} columns={columns} rows={rows} rowKey={entry => `${entry.month}|${entry.name ?? ''}`} exportName="My hours" defaultSort={{ id: 'month', desc: true }}
    rowClassName={entry => [entry.month === month ? 'row-current' : '', entry.row?.planningNotCompleted ? 'tvl-hl tvl-hl-amber' : ''].filter(Boolean).join(' ') || undefined} empty="No months." />
}
