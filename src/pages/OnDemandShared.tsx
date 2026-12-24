import { recordJob, runInBackground } from '../backgroundJobs'
import { cellText, type OnDemandColumn, type OnDemandPage as PageFile, type OnDemandRow, type OnDemandValue } from '../onDemand'

// What the parts of an On-Demand page share: names of a row and the page, and the work done in the background.

// OND-28 (UI-STANDARDS §8): a save as a Background job — "Saving to Git…" while it runs, then its result (or the error);
// the caller gets the value or the error as well, to keep a form open with it. Each save is its own job.
let jobCount = 0
export function inBackground<T>(label: string, work: () => Promise<{ value: T; text: string }>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    runInBackground(`ondemand:${jobCount++}`, label, async (progress) => {
      progress('Saving to Git…')
      try { const done = await work(); resolve(done.value); return { text: done.text } }
      catch (failure) { reject(failure); throw failure }
    })
  })
}
export const recordRemoved = (page: PageFile, path: string) => recordJob(`ondemand:${page.id}`, `Delete page · ${page.name}`, { text: `Deleted ${path} with its ${page.rows.length} row${page.rows.length === 1 ? '' : 's'}; its history stays in GitHub.` })
export const rowLabel = (page: PageFile, row: OnDemandRow) => { const first = page.columns.find((column) => cellText(row.cells[column.id])); return first ? cellText(row.cells[first.id]).slice(0, 60) : row.id }
export const eyebrowOf = (page: PageFile) => `ON-DEMAND · ${page.name.toUpperCase()}`
export const sameCells = (columns: OnDemandColumn[], a: Record<string, OnDemandValue>, b: Record<string, OnDemandValue>) => columns.every((column) => cellText(a[column.id]) === cellText(b[column.id]))
