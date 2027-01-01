import type { AzureWorkItem } from './domain'
import { capacityContext } from './capacity.ts'
import type { HomeFigures } from './homeCards.ts'
import type { Page } from './pages/registry.ts'
import { featuresWithoutDoD, unassignedItems } from './backlogHealth.ts'
import { splitCounted } from './azureInsights.ts'
import { isPending, myNames, stateChecks, underEpic, type Me } from './myWork.ts'
import { formatHours, monthName } from './format.ts'
import { teamCapacity } from './teamCapacity.ts'

// NAV-107: the live figures of the Home cards, counted by the same functions as the pages they open, from what the app
// has loaded. Loaded after Home is drawn (NFR-08). Without loaded work items there are no figures.
export interface HomeFiguresInput { pages: readonly Page[]; items: AzureWorkItem[]; reportItems: AzureWorkItem[]; month: string; state: Parameters<typeof capacityContext>[0]; team?: readonly { name: string }[]; me: Me; known: boolean; pending: number; absenceEpicId?: number; now?: Date }

const many = (count: number, one: string, more = `${one}s`) => `${count} ${count === 1 ? one : more}`

export function homeFigures({ pages, items, reportItems, month, state, team, me, known, pending, absenceEpicId, now }: HomeFiguresInput): HomeFigures {
  const figures: HomeFigures = {}
  if (!items.length) return figures
  const settings = capacityContext(state), names = known ? myNames(items, me) : []
  if (pages.includes('activities') && names.length) {
    const rows = teamCapacity({ items: reportItems, month, settings, people: names, now }, { people: names }).rows
    const row = rows.length === 1 ? rows[0] : undefined
    if (row && row.capacityHours > 0) figures.activities = { line: `${formatHours(row.actualHours)} of ${formatHours(row.capacityHours)} h booked for ${monthName(month)}`, done: Math.min(row.actualHours, row.capacityHours), of: row.capacityHours }
  }
  if (pages.includes('mywork') && known) figures.mywork = { chip: `${pending} open` }
  if (pages.includes('bulk') && known) {
    const checks = stateChecks(items, me, absenceEpicId).length
    if (checks) figures.bulk = { chip: `${many(checks, 'state')} to check`, warn: true }
  }
  if (pages.includes('teamcapacity')) {
    const { rows, totals } = teamCapacity({ items: reportItems, month, settings, people: team?.map((person) => person.name), now })
    if (totals.capacityHours > 0) {
      const over = rows.filter((row) => row.planStatus === 'Overloaded').length, open = rows.filter((row) => row.planningNotCompleted).length
      figures.teamcapacity = { chip: `${Math.round(totals.plannedHours / totals.capacityHours * 100)} % planned`, warn: over > 0, line: `${many(over, 'person', 'people')} overloaded, ${open} with planning not completed in ${monthName(month)}` }
    }
  }
  if (pages.includes('board')) {
    const features = items.filter((item) => item.workItemType === 'Feature' && isPending(item)), absence = underEpic(items, absenceEpicId)
    figures.board = { chip: many(features.filter((item) => !absence(item)).length, 'open Feature') }
  }
  if (pages.includes('health')) {
    const dod = splitCounted(featuresWithoutDoD(items, true, absenceEpicId)).counted.length, nobody = splitCounted(unassignedItems(items, absenceEpicId)).counted.length
    figures.health = { ...(dod + nobody ? { chip: `${dod + nobody} to fix`, warn: true } : {}), line: `${many(dod, 'Feature')} without DoD, ${many(nobody, 'item')} unassigned` }
  }
  return figures
}
