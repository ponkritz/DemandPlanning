import type { OnDemandColumn, OnDemandPage, OnDemandRow, OnDemandValue } from './onDemand.ts'
import { entryValue, valueText, type FieldDef, type FieldSetup } from './recordFields.ts'
import { featureLabel, type AnyRecords, type RecordInsights, type RecordItem } from './records.ts'

// REC-13 The Insights tab of a records page (Risks, Improvements, AI Initiatives) is the On-Demand Insights tab over the
// kind's entries: this adapter makes the entries an On-Demand page in memory — one column per field shown (a Fixed or
// Adaptive dropdown, Assigned To and the Status as a Dropdown of the values in use; Features as a Multi-select of
// "#id title"; Date, Number, Text and Long text as they are) and Recorded by, Recorded, Last changed (and Closed for a
// kind with Close) — and the charts, colours and filter row of the kind's file as the page's. Nothing of the page is
// written: a change of the charts goes back to the kind's file (records.ts, setCharts). Pure; loaded on demand.
export const recordsPageId = (key: string) => `records-${key}`
const metaIds = { by: 'recorded-by', at: 'recorded-on', changed: 'changed-on', closed: 'closed-on' } as const
const sortedTexts = (texts: Iterable<string>) => [...new Set([...texts].filter(Boolean))].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()) || a.localeCompare(b))
const day = (time: string | undefined) => time ? time.slice(0, 10) : ''

export function recordsInsightPage(kind: AnyRecords, file: object, setup: FieldSetup, view: RecordInsights | null, sample = false): OnDemandPage {
  const { spec } = kind
  const entries = kind.inOrder(file)
  const shown = setup.fields.filter((field) => field.mode !== 'hidden')
  const cellOf = (field: FieldDef, entry: RecordItem): OnDemandValue => {
    if (field.key === 'features') return entry.features.map(featureLabel)
    if (field.key === 'status') return kind.statusLabel(entry.status, file, setup)
    if (field.type === 'date' || field.type === 'number') { const value = entryValue(entry, field.key); return value === undefined || value === null ? '' : String(value) }
    return valueText(field, entryValue(entry, field.key))
  }
  const columns: OnDemandColumn[] = shown.map((field) => {
    const used = () => sortedTexts(entries.flatMap((entry) => { const value = cellOf(field, entry); return Array.isArray(value) ? value : [value] }))
    if (field.key === 'features') return { id: field.key, name: field.label, type: 'multi', options: used(), required: false }
    if (field.key === 'status' || field.type === 'fixed') return { id: field.key, name: field.label, type: 'dropdown', options: field.key === 'status' ? (field.values ?? []).map((value) => kind.statusLabel(value.key, file, setup)) : (field.values ?? []).map((value) => value.label), required: false }
    if (field.type === 'adaptive' || field.type === 'person') return { id: field.key, name: field.label, type: 'dropdown', options: sortedTexts([...used(), ...(field.values ?? []).map((value) => value.label)]), required: false }
    return { id: field.key, name: field.label, type: field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : field.type === 'longtext' ? 'longtext' : 'text', options: [], required: false }
  })
  columns.push(
    { id: metaIds.by, name: 'Recorded by', type: 'dropdown', options: sortedTexts(entries.map((entry) => entry.by)), required: false },
    { id: metaIds.at, name: 'Recorded', type: 'date', options: [], required: false },
    { id: metaIds.changed, name: 'Last changed', type: 'date', options: [], required: false },
    ...(spec.statuses ? [] : [{ id: metaIds.closed, name: 'Closed', type: 'date' as const, options: [], required: false }]),
  )
  const rows: OnDemandRow[] = entries.map((entry) => {
    const cells: Record<string, OnDemandValue> = {}
    for (const field of shown) { const value = cellOf(field, entry); if (Array.isArray(value) ? value.length : value) cells[field.key] = value }
    cells[metaIds.by] = entry.by
    cells[metaIds.at] = day(entry.at)
    const changed = day(entry.changedAt), closed = day(entry.closedAt)
    if (changed) cells[metaIds.changed] = changed
    if (closed && !spec.statuses) cells[metaIds.closed] = closed
    return { id: entry.id, addedBy: entry.by, addedAt: entry.at, cells }
  })
  return {
    schema: 1, kind: 'on-demand-page', id: recordsPageId(spec.key), name: spec.Many, description: '', keyPrefix: spec.prefix.toUpperCase(), columns, rows,
    insights: view?.charts ?? [], ...(view?.colors ? { colors: view.colors } : {}), ...(view?.filters ? { insightFilters: view.filters } : {}), ...(sample ? { sample: true as const } : {}),
  }
}
