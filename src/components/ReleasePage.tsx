import { useState, type ReactNode } from 'react'
import type { CountedAs, CountedRelease } from '../releaseOverview'
import type { DataColumn } from './DataTable'
import { monthName } from '../format'
import { Info, Metric, Metrics, Modal } from './ui'
import { ViewActions, type ViewAction } from './ViewActions'
import { useSettingGear } from '../usePageSettingsGear'

// UI-STANDARDS §10 (QV-62): the parts every stream's Release page (DP, CP, IOCC, Content, Tool Validations, S&S IT,
// ECP) shows in the same order — (1) the source bar, (2) the counts, (3) the Releases | Source data tabs
// (ResultTabs) and (4) the Releases table. A stream leaves out a part it cannot have.

// The period of a Release page (§7): the header month, or every month — a toggle **Selected month | All months**
// (QV-71); the month itself is in the top bar, so it is not repeated here (named in the Selected month tooltip).
export type ReleaseScope = 'month' | 'all'
export function PeriodSelect({ month, value, onChange }: { month: string; value: ReleaseScope; onChange: (next: ReleaseScope) => void }) {
  const options: [ReleaseScope, string, string][] = [['month', 'Selected month', `Only ${monthName(month)} (the month in the top bar)`], ['all', 'All months', 'Every month']]
  return <div className="segmented" role="radiogroup" aria-label="Show">{options.map(([key, label, title]) => <button key={key} type="button" role="radio" aria-checked={value === key} className={value === key ? 'active' : ''} title={title} onClick={() => onChange(key)}>{label}</button>)}</div>
}

// (1) The source bar (QV-62, QV-70): only the controls, right-aligned — Show, ↻ and ⋯ (the page title already names
// the view). Where the data comes from and when it was fetched or imported is the first line of the ⋯ menu (not an
// action); the details of the view (month filter rule, items fetched, milestone names, the Git copy) are behind
// ⋯ → About this source…, a pop-up with the same source line.
// QV-73, UI-33: the bar is the page's `bar` (Page), so it shares one row with the page actions (⚙ last); the warnings
// about the data shown (fetch failed, other columns) are the page's first children, under that row.
// `last`: destructive items after About this source… (SET-19, CON-116: an Other view's Delete…).
export function ReleaseSourceBar({ name, source, fetched, about, period, primary, menu, last = [] }: { name: string; source: string; fetched?: string; about?: ReactNode; period?: ReactNode; primary?: ReactNode; menu: ViewAction[]; last?: ViewAction[] }) {
  const [open, setOpen] = useState(false)
  const line = fetched ? `${source} · ${fetched}` : source
  const items: ViewAction[] = [
    { key: 'source', label: line, render: () => <p className="view-actions-note">{line}</p> },
    ...menu,
    ...(about ? [{ key: 'about', label: 'About this source…', onClick: () => setOpen(true) }] : []),
    ...last,
  ]
  return <div className="release-source">
    <div className="view-source-bar"><div className="button-row compact-filters">{period}<ViewActions label={name} primary={primary} items={items} /></div></div>
    {open && <Modal eyebrow={`RELEASE PAGE · ${name.toUpperCase()}`} title="About this source" form={false} onClose={() => setOpen(false)}>
      <div className="release-source-about"><p className="muted">{line}</p>{about}</div>
      <div className="modal-actions"><button type="button" className="primary" onClick={() => setOpen(false)}>Close</button></div>
    </Modal>}
  </div>
}

// (2) The counts of the header month: Releases in the month (as the Releases table lists them), Completed and
// Supported (as the stream counts them, QV-58, QV-64), with ⓘ "What was counted". A stream without a sound rule for
// a count leaves its tile out (Content: no Completed or Supported; Tool Validations, S&S IT, ECP: no Completed).
export interface CountValue { value: number | string; hint?: ReactNode }
// `noun` names what is counted (TVL-23: Tool Validations counts Validations, not Releases).
// TVL-64: `inline` — compact tiles (the number and a short label) for the page's header row, beside ↻ and Publish; each
// tile's sentence goes with "What was counted" into one ⓘ next to them (the Tool Validations page).
// pick: Completed and Supported filter the Releases table (a second click, or Clear, shows every row again).
export function ReleaseCounts({ month, releases, completed, supported, counted, noun, inline = false, pick, children }: { month: string; releases: CountValue; completed?: CountValue; supported?: CountValue; counted: ReactNode; noun?: 'validations'; inline?: boolean; pick?: CountedPick; children?: ReactNode }) {
  // SET-46: the item ⚙ of the figure a shared setting drives (null on other pages and without the right, SET-53).
  const gear = useSettingGear()
  const label = monthName(month)
  const tool = noun === 'validations'
  if (inline) {
    const tiles = [[`${tool ? 'Validations' : 'Releases'} in ${label}`, releases], ...(completed ? [['Completed', completed]] : []), ...(supported ? [['Supported', supported]] : [])] as [string, CountValue][]
    const full = (short: string) => tool && short !== tiles[0][0] ? `${short} validations` : short
    return <div className="release-counts release-counts-inline" role="group" aria-label={`Counts of ${label}`}>
      <Metrics>{tiles.map(([short, count], index) => <Metric key={short} label={short} setting={index === 1 && completed ? gear('counts', { month }) : undefined} value={count.value} />)}</Metrics>
      <Info label="What was counted" iconOnly><ul>{tiles.map(([short, count]) => <li key={short}><strong>{full(short)}</strong>: {count.value}{count.hint ? <> — {count.hint}</> : null}</li>)}</ul>{counted}</Info>
      {children}
    </div>
  }
  return <div className="release-counts">
    <Metrics>
      <Metric label={`${tool ? 'Validations' : 'Releases'} in ${label}`} value={releases.value} hint={releases.hint} />
      {completed && <Metric label={tool ? 'Completed validations' : 'Completed'} setting={gear('counts', { month })} value={completed.value} hint={completed.hint} {...pressOf(pick, 'completed')} />}
      {supported && <Metric label={tool ? 'Supported validations' : 'Supported'} value={supported.value} hint={supported.hint} {...pressOf(pick, 'supported')} />}
    </Metrics>
    <p className="release-counts-info"><Info label="What was counted">{counted}</Info></p>
    {children}
  </div>
}

// The Releases table's "Counted as" column and its filter by the Completed / Supported tiles: counted — the releases
// behind the tiles (ReleaseStream.counted, the tiles' own counting), only — the tile pressed ('' none).
export type CountedPick = { only: CountedAs | ''; onPick: (next: CountedAs | '') => void }
export interface CountingView extends CountedPick { month: string; counted: readonly CountedRelease[] }
const pickNames: Record<CountedAs, string> = { completed: 'Completed', supported: 'Supported' }
const pressOf = (pick: CountedPick | undefined, as: CountedAs) => pick ? { pressed: pick.only === as, onPress: () => pick.onPick(pick.only === as ? '' : as), pressLabel: pick.only === as ? `Show every release again` : `Show only the ${pickNames[as]} releases in the Releases table` } : {}
// Whether a row stays with the tile pressed: Completed — the Completed rows; Supported — the Completed and the Supported only.
export const countedKeeps = (only: CountedAs | '', as: CountedAs | undefined) => !only || (only === 'completed' ? as === 'completed' : Boolean(as))
const countedText = (as: CountedAs | undefined, reason: string) => as === 'completed' ? 'Completed' : as === 'supported' ? 'Supported' : `Listed only — not counted${reason ? ` (${reason})` : ''}`
export function countedColumn<R>(as: (row: R) => CountedAs | undefined, reason: (row: R) => string = () => ''): DataColumn<R> {
  return { id: 'counted', label: 'Counted as', value: (row) => countedText(as(row), as(row) ? '' : reason(row)), title: () => 'How the Completed and Supported tiles above counted this release in the header month; Supported = Supported only (not Completed)',
    render: (row) => { const found = as(row); if (found) return pickNames[found]; const why = reason(row); return <>Listed only — not counted{why && <small>{why}</small>}</> } }
}
// Under the table: the tile pressed ("Showing: Completed · Clear") and the counted releases without a row of their own.
export function CountedFilterLine({ view }: { view: CountingView }) {
  return view.only ? <p className="counted-filter">Showing: {pickNames[view.only]}{view.only === 'supported' ? ' (Completed and Supported only)' : ''} in {monthName(view.month)} · <button type="button" className="text-button" onClick={() => view.onPick('')}>Clear</button></p> : null
}
export function CountedMissing({ missing }: { missing: readonly CountedRelease[] }) {
  return missing.length ? <p className="muted counted-filter">{missing.length} counted release{missing.length === 1 ? ' is' : 's are'} not in this list as a row of {missing.length === 1 ? 'its' : 'their'} own: {missing.map((release) => `${release.label} (${release.completed ? 'Completed' : 'Supported'})`).join('; ')}.</p> : null
}
