// The PI's dates and months (PIR-55, PIR-243), read from the Time Writing connection's iteration tree. Pure and small,
// so Pulse Check (QV-82) reads them without pulling in the PI Review Meeting's code; piMeetingData.ts re-exports them.
import { piName } from './myWork.ts'
import { samePiName } from './piNumber.ts'
import type { AzureIteration } from './azureRead.ts'

// start / end: YYYY-MM-DD (UTC days, both included); sprints: the PI's dated child iterations, in date order.
export interface PiSpan { start: string; end: string; sprints: { name: string; start: string; end: string }[] }
const day = (value: string | undefined) => { const found = value?.slice(0, 10); return found && /^\d{4}-\d{2}-\d{2}$/.test(found) ? found : undefined }
const lower = (value: string) => value.trim().toLowerCase()
// The folder above ("Sprint 1 of PI 26.4" under "PI 26.4" is a Sprint, not the PI).
const parentOf = (path: string) => path.split('\\').slice(0, -1).join('\\')
// The PI's dates from the iteration tree: its own start and finish, else the first Sprint's start and the last Sprint's
// finish. why: the reason when they cannot be read.
export function piSpanOf(iterations: readonly AzureIteration[] | null | undefined, pi: string): { span?: PiSpan; why: string } {
  if (!iterations?.length) return { why: 'The PI’s dates are not known: the iterations were not read from Azure DevOps.' }
  const exact = iterations.filter((iteration) => lower(iteration.name || piName(iteration.path)) === lower(piName(pi)))
  const nodes = exact.length ? exact : iterations.filter((iteration) => samePiName(iteration.name || iteration.path, pi) && !samePiName(parentOf(iteration.path), pi))
  if (!nodes.length) return { why: `The PI’s dates are not known: ${piName(pi)} is not in the iterations read.` }
  const under = (child: string) => nodes.some((node) => lower(child).startsWith(`${lower(node.path)}\\`))
  const sprints = iterations.filter((iteration) => under(iteration.path) && day(iteration.attributes?.startDate) && day(iteration.attributes?.finishDate))
    .map((iteration) => ({ name: iteration.name || piName(iteration.path), start: day(iteration.attributes!.startDate)!, end: day(iteration.attributes!.finishDate)! }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name))
  const own = nodes.find((node) => day(node.attributes?.startDate) && day(node.attributes?.finishDate))
  const start = own ? day(own.attributes!.startDate)! : sprints[0]?.start
  const end = own ? day(own.attributes!.finishDate)! : sprints.reduce<string | undefined>((last, sprint) => !last || sprint.end > last ? sprint.end : last, undefined)
  if (!start || !end || end < start) return { why: `The PI’s dates are not known: ${piName(pi)} and its Sprints have no start and finish dates in Azure DevOps.` }
  return { span: { start, end, sprints }, why: '' }
}
export const inSpan = (span: Pick<PiSpan, 'start' | 'end'>, date: string | undefined) => { const at = day(date); return Boolean(at && span.start <= at && at <= span.end) }
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000
export const spanDays = (span: Pick<PiSpan, 'start' | 'end'>) => dayNumber(span.end) - dayNumber(span.start) + 1
// PIR-55: the PI's months — each month belongs to the PI that holds its 15th day, so a month is counted for one PI only.
export function piMonths(span: Pick<PiSpan, 'start' | 'end'>): string[] {
  const months: string[] = []
  const at = new Date(`${span.start.slice(0, 7)}-01T00:00:00Z`)
  while (at.toISOString().slice(0, 7) <= span.end.slice(0, 7)) {
    const month = at.toISOString().slice(0, 7)
    if (inSpan(span, `${month}-15`)) months.push(month)
    at.setUTCMonth(at.getUTCMonth() + 1)
  }
  return months
}
// PIS-13: every month the PI's dates touch, from its start month to its finish month — the months the PI Review Insights'
// release sources are built for, each counted only on the PI's own days (so a PI ending on 9 Dec keeps 1–9 Dec).
export function spanMonths(span: Pick<PiSpan, 'start' | 'end'>): string[] {
  const months: string[] = []
  const at = new Date(`${span.start.slice(0, 7)}-01T00:00:00Z`)
  while (at.toISOString().slice(0, 7) <= span.end.slice(0, 7)) { months.push(at.toISOString().slice(0, 7)); at.setUTCMonth(at.getUTCMonth() + 1) }
  return months
}
