import { pageMemory } from '../pageMemory'
import { useMemo, useState, type ReactNode } from 'react'
import { Notice } from './ui'
import { usePiIterations } from '../pages/usePiChoice'
import { useNow } from '../useNow'
import { defaultPi, piLabel, piOptions, samePi } from '../piReview'
import { piMonths, piSpanOf, type PiSpan } from '../piSpan'
import { monthRange, rangeDays, rangeProblem } from '../pulseRange'
import { readReleasePeriod, releasePeriodKey, releasePeriodOf, selectedMonth, type ReleasePeriod, type ReleasePeriodChoice, type ReleasePeriodKind } from '../releasePeriod'
import { formatShortDate, monthName, formatInteger } from '../format'
import type { DayRange } from '../businessTime'
import type { AzureWorkspace } from '../useAzureWorkspace'

// The PI and Date range controls of Pulse Check (QV-80…QV-82) and of the Release pages (QV-84…QV-86): one PI picker with
// Use the PI's dates, one pair of From / To fields with their check — the same controls and rules on every page.

export type PiAzure = Pick<AzureWorkspace, 'config' | 'pat' | 'isSample' | 'items'>
const noAzure: PiAzure = { config: null, pat: '', isSample: false, items: [] }
export interface PiEntry { pi: string; span?: PiSpan; why: string }

// QV-82, SM-740: the PIs and their dates — the Time Writing connection's iteration tree, read (read only, the viewer's own
// PAT, as PI Review reads it) only while `enabled` (Period / Show is PI); otherwise nothing is read. chosen: the PI of
// `key`, else (no key) the current PI, else the first; undefined when a saved PI is no longer listed.
export function usePiSpans(azure: PiAzure | undefined, enabled: boolean, key: string) {
  const { config, pat, isSample, items } = azure ?? noAzure
  const iterations = usePiIterations({ config, pat, isSample }, enabled)
  const now = useNow(3_600_000)
  const pis = useMemo<PiEntry[]>(() => !enabled ? [] : piOptions(iterations.list ?? [], items).map((pi) => ({ pi, ...piSpanOf(iterations.list, pi) })), [enabled, iterations.list, items])
  const current = useMemo(() => !enabled || !iterations.done ? '' : defaultPi(iterations.list, items, now, iterations.problem).pi, [enabled, iterations.done, iterations.list, items, iterations.problem, now])
  const chosen = !enabled ? undefined : pis.find((entry) => samePi(entry.pi, key)) ?? (key ? undefined : pis.find((entry) => samePi(entry.pi, current)) ?? pis[0])
  return { iterations, pis, chosen }
}

// The From / To fields as typed: the range counted is the last valid one; why — the reason under them ('' when valid).
export function useRangeDraft(initial: () => DayRange, onValid: (range: DayRange) => void) {
  const [draft, setDraft] = useState<DayRange>(initial)
  const setRange = (next: DayRange) => { setDraft(next); if (!rangeProblem(next.from, next.to)) onValid(next) }
  return { draft, setDraft, setRange, why: rangeProblem(draft.from, draft.to) }
}

const piText = (entry: PiEntry) => `${piLabel(entry.pi)} · ${entry.span ? `${formatShortDate(entry.span.start)} – ${formatShortDate(entry.span.end)}` : 'dates not known'}`
// The PI select (each PI with its dates) and Use the PI's dates (a Date range over the PI's exact days).
export function PiPicker({ pis, chosen, done, onChoose, onUseDates }: { pis: PiEntry[]; chosen?: PiEntry; done: boolean; onChoose: (pi: string) => void; onUseDates: (range: DayRange) => void }) {
  return <>
    {pis.length > 0
      ? <label className="inline-select">PI<select aria-label="PI" value={chosen?.pi ?? ''} onChange={(event) => onChoose(event.target.value)}>{pis.map((entry) => <option key={entry.pi} value={entry.pi}>{piText(entry)}</option>)}</select></label>
      : <span className="muted" role="status">{done ? 'No PI is known yet.' : 'Loading the PIs…'}</span>}
    <button type="button" className="ghost" disabled={!chosen?.span} title={chosen?.span ? `Count ${formatShortDate(chosen.span.start)} – ${formatShortDate(chosen.span.end)} by day, as a Date range` : 'The PI’s dates are not known.'} onClick={() => { if (chosen?.span) onUseDates({ from: chosen.span.start, to: chosen.span.end }) }}>Use the PI’s dates</button>
  </>
}
// From and To (both included); a wrong range is marked and described by the notice `whyId`.
export function RangeFields({ draft, why, whyId, onChange }: { draft: DayRange; why: string; whyId: string; onChange: (next: DayRange) => void }) {
  const invalid = why ? { 'aria-invalid': true, 'aria-describedby': whyId } : {}
  return <>
    <label className="inline-select">From<input type="date" aria-label="From" value={draft.from} max={draft.to || undefined} {...invalid} onChange={(event) => onChange({ from: event.target.value, to: draft.to })} /></label>
    <label className="inline-select">To<input type="date" aria-label="To" value={draft.to} min={draft.from || undefined} {...invalid} onChange={(event) => onChange({ from: draft.from, to: event.target.value })} /></label>
  </>
}

// CAP-131, QV-134: the selected month (the same on every page) as a field of the page's own filter row.
export function MonthField({ month, setMonth }: { month: string; setMonth: (month: string) => void }) {
  return <label className="dash-select">Month<input type="month" aria-label="Month" value={month} onChange={(event) => /^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value) && setMonth(event.target.value)} /></label>
}

// QV-84, QV-134: the period of a Release page and of Team Capacity — one drop-down, Period (Month | PI | Date range | All
// months), in the page's filter row with only the fields of the choice beside it; remembered per person and page in this
// browser (default Month). A new Date range starts as the selected month. Returns the period shown, the controls, the
// notice about the period (a wrong range, a PI that cannot be counted) and the ⓘ line that names the period and its rule
// (QV-86). monthField: the page's MonthField (CAP-131). CAP-91: allMonths false leaves All months out (Team Capacity adds
// hours up, so a period must have an end); a saved All months then opens Month.
// CAP-123: months — the page's own Year / Quarter / Month choice (its months, its name, its controls); initial — the choice
// of the person's saved view, before the one this browser remembers; onChange — the choice kept elsewhere too.
interface ReleasePeriodOptions { monthField: ReactNode; allMonths?: boolean; months?: { label: string; months: string[]; controls: ReactNode }; initial?: ReleasePeriodChoice; onChange?: (choice: ReleasePeriodChoice) => void }
export function useReleasePeriod(page: string, month: string, azure: PiAzure | undefined, { allMonths = true, months, initial, onChange, monthField }: ReleasePeriodOptions) {
  const key = releasePeriodKey(page)
  const [choice, setChoiceState] = useState<ReleasePeriodChoice>(() => { try { const saved = initial ?? readReleasePeriod(JSON.parse(pageMemory.getItem(key) ?? 'null')); return (saved.kind === 'all' && !allMonths) || (saved.kind === 'months' && !months) ? selectedMonth : saved } catch { return selectedMonth } })
  // quiet: the caller keeps the change itself.
  const setChoice = (next: ReleasePeriodChoice, quiet = false) => { setChoiceState(next); if (next.kind === 'range' && next.from && next.to) range.setDraft({ from: next.from, to: next.to }); if (!quiet) onChange?.(next); try { pageMemory.setItem(key, JSON.stringify(next)) } catch { /* convenience only */ } }
  const range = useRangeDraft(() => choice.kind === 'range' && choice.from && choice.to ? { from: choice.from, to: choice.to } : monthRange(month), (next) => setChoice({ kind: 'range', key: '', ...next }))
  const pi = usePiSpans(azure, choice.kind === 'pi', choice.key)
  const piState = choice.kind !== 'pi' ? undefined : !pi.iterations.done ? 'loading' as const : pi.chosen ? { label: piLabel(pi.chosen.pi), span: pi.chosen.span, why: `${pi.chosen.why}${pi.iterations.problem ? ` (${pi.iterations.problem})` : ''}` } : pi.pis.length ? { label: piLabel(choice.key), why: 'It is not among the PIs read from Azure DevOps.' } : undefined
  const shown: ReleasePeriod = choice.kind === 'months' && months ? { kind: 'months', label: months.label, slices: months.months.map((at) => ({ month: at })) } : releasePeriodOf(choice, month, piState)
  const choose = (kind: ReleasePeriodKind) => {
    if (kind !== 'range') { setChoice({ kind, key: '' }); return }
    const start = choice.kind === 'range' && choice.from && choice.to ? { from: choice.from, to: choice.to } : monthRange(month)
    range.setDraft(start); setChoice({ kind: 'range', key: '', ...start })
  }
  const whyId = `release-range-why-${page.replace(/[^\w-]+/g, '-')}`
  const allOptions: { key: ReleasePeriodKind; label: string; title: string }[] = [
    { key: 'month', label: 'Month', title: `Only ${monthName(month)} (the month beside Period)` },
    { key: 'months', label: 'Year / Quarter / Month', title: 'The months of the years and quarters you choose' },
    { key: 'pi', label: 'PI', title: 'A PI’s months — each month whose 15th day is inside the PI’s dates, as the PI deck counts' },
    { key: 'range', label: 'Date range', title: 'From and To, by the UTC day of each date' },
    { key: 'all', label: 'All months', title: 'Every month (the counts stay the selected month’s)' },
  ]
  const options = allOptions.filter((option) => (allMonths || option.key !== 'all') && (months || option.key !== 'months'))
  const bar = <>
    <label className="dash-select">Period<select aria-label="Period" value={choice.kind} onChange={(event) => choose(event.target.value as ReleasePeriodKind)}>{options.map((option) => <option key={option.key} value={option.key} title={option.title}>{option.label}</option>)}</select></label>
    {choice.kind === 'month' && monthField}
    {choice.kind === 'months' && months?.controls}
    {choice.kind === 'pi' && <PiPicker pis={pi.pis} chosen={pi.chosen} done={pi.iterations.done} onChoose={(next) => setChoice({ kind: 'pi', key: next })} onUseDates={(next) => range.setRange(next)} />}
    {choice.kind === 'range' && <RangeFields draft={range.draft} why={range.why} whyId={whyId} onChange={range.setRange} />}
  </>
  const notice: ReactNode = choice.kind === 'range' && range.why ? <div id={whyId}><Notice tone="error">{range.why} Still showing the last valid range.</Notice></div>
    : shown.problem ? <Notice tone="warning">{shown.problem} Showing {monthName(month)} (the selected month) instead; a Date range still counts by day.</Notice>
    : piState === 'loading' ? <p className="muted" role="status">Loading the PIs and their dates…</p> : null
  const about: ReactNode = shown.kind === 'range' && shown.range ? <li><strong>Period</strong>: {shown.label} ({formatInteger(rangeDays(shown.range))} day{rangeDays(shown.range) === 1 ? '' : 's'}, both included), by the UTC day of each date, each release once. Below, “the month” means these days.</li>
    : shown.kind === 'pi' && piState && piState !== 'loading' && piState.span ? <li><strong>Period</strong>: {shown.label}, {formatShortDate(piState.span.start)} – {formatShortDate(piState.span.end)}. A PI counts each month whose 15th day is inside its dates: {piMonths(piState.span).map(monthName).join(', ')}, each release once. Use the PI’s dates counts its exact days. Below, “the month” means these months.</li>
    : undefined
  return { choice, setChoice, shown, bar, notice, about }
}
