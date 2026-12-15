import { capacityGap, capacityModel, type CapacitySettings } from './capacity.ts'
import { monthRange } from './dashboard.ts'
import { teamCapacity } from './teamCapacity.ts'
import type { AzureWorkItem } from './domain.ts'
import type { ColumnContext, TeamCapacityRow } from './teamCapacityColumnSpecs.ts'

// MYD-33, MYD-34: the rows of the My hours table of My dashboard — the header month first, then the six months before it
// (7 rows), each the row Team Capacity builds for the person and month (teamCapacity(), live figures — no locked figures,
// LIM-585). A month the person is not counted in has no row but the reason of CAP-56 / CAP-71 / CAP-72.
// A person who goes by two names that Team Capacity does not fold into one row (DF-1311) gets one row per name in the month, the name
// named on each: no name's hours are dropped or understated.
export interface MyHoursRow { month: string; name?: string; row?: TeamCapacityRow; reason?: string }
export const myHoursSpan = 7
export function myHoursRows({ items, month, settings, names, now }: { items: readonly AzureWorkItem[]; month: string; settings: CapacitySettings; names: readonly string[]; now?: Date }): { rows: MyHoursRow[]; context: ColumnContext } {
  const months = monthRange(month, myHoursSpan).reverse()
  const models = new Map(months.map((entry) => [entry, teamCapacity({ items, month: entry, settings, people: names, now }, { people: names })]))
  const rows = months.flatMap((entry): MyHoursRow[] => {
    const found = models.get(entry)!.rows
    if (found.length === 1) return [{ month: entry, row: found[0] }]
    if (found.length > 1) return found.map((row) => ({ month: entry, name: row.name, row }))
    return [{ month: entry, reason: capacityGap(capacityModel([...items], entry, settings), [...names]) ?? 'Not counted in the month' }]
  })
  // The hints of the two status columns describe the header month's window and thresholds.
  const head = models.get(month)!
  return { rows, context: { settings, planBelow: head.planBelow, actualsBelow: head.actualsBelow, actualsWindow: head.actualsWindow } }
}
