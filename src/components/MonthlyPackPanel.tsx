import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useCan } from '../useCan'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { GitStorage } from '../useGitStorage'
import type { MonthlyPackStore } from '../useMonthlyPack'
import type { WindchillWorkspace } from '../useWindchill'
import type { PageProps } from '../pages/types'
import { formatInteger } from '../format'
import { buildMonthlyPack, maxBoxText, maxKpiText, monthLabel, noteLabels, packFill, packSlides, serializePackNotes, slideText, typedBullets, withBullets, type MonthlyPackNotes, type NoteKey, type Slide, type SlideBox, type StreamMonth, type TypedBullet, type Utilization } from '../monthlyPack'
import { packStreamsOf, packUtilization } from '../packInputs'
import { capacityContext } from '../capacity'
import { writePptx, type PptxSlide } from '../pptx'
import { downloadPptx } from '../download'
import { Notice, Panel } from './ui'
import { fillTemplate, notSetStatus, overallStatuses } from '../pptxTemplate'
import { useSettingGear } from '../usePageSettingsGear'

// Pulse Check → Monthly pack: the two slides for the month (2x2 and Performance Pulse), each box with its generated
// lines (releases per line from the setup, utilisation, YoY, Epic KPIs) and the text typed for the month, saved to
// Git. Copy a box or a slide as text, or download both slides as .pptx: page 1 the Performance Pulse (Summary), page 2
// the 2x2 — in the team's PowerPoint template when one is in Storage (pptxTemplate.ts), else a plain layout (pptx.ts).

export function MonthlyPackPanel({ month, azure, store, git, pack, windchill }: { month: string; azure: AzureWorkspace; store: PageProps['store']; git: GitStorage; pack: MonthlyPackStore; windchill: WindchillWorkspace }) {
  // SET-46: the item ⚙ of the figure a shared setting drives (null on other pages and without the right, SET-53).
  const gear = useSettingGear()
  // Keyed by content: the store rebuilds the settings object on every render, which would redo the capacity model per keystroke.
  const settingsKey = JSON.stringify([store.state.capacitySettings ?? null, store.state.resourceProfiles ?? null])
  const settings = useMemo(() => capacityContext(store.state), [settingsKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState<MonthlyPackNotes>(pack.notes)
  const [status, setStatus] = useState<{ tone: 'info' | 'success' | 'error'; text: string; url?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  // When the month's text arrives from Git (or the month changes), the draft follows it.
  const [seen, setSeen] = useState(pack.notes)
  if (pack.notes !== seen) { setSeen(pack.notes); setDraft(pack.notes); setStatus(null) }
  // CON-94: the text needs "Monthly pack: edit the text".
  const can = useCan()
  // The text is typed only on what was read: a read that ends later would replace it.
  const fromGit = git.connected && !git.isSample
  const canType = git.connected && !git.readOnly && !git.isSample && can('pack.text')
  const editable = canType && pack.notesLoaded && !pack.notesError
  // Without the month's text or the setup the file would look complete and is not.
  const wait = !fromGit ? '' : pack.notesError || pack.setupError ? 'The text or the setup of the pack could not be read, so nothing can be downloaded.' : !pack.notesLoaded || !pack.setupLoaded ? 'Reading the text and the setup of the pack…' : ''
  const running = month >= new Date().toISOString().slice(0, 7)
  // Empty bullets being typed are not saved, so they do not count as a change.
  const dirty = serializePackNotes(draft) !== serializePackNotes(pack.notes)

  const streamsOf = useMemo(() => (at: string): StreamMonth[] => packStreamsOf(store.state, azure.connectionProfiles, windchill, at, azure.items), [store.state, azure.connectionProfiles, windchill, azure.items])
  const utilization = useMemo((): Utilization => packUtilization(azure.items, month, settings), [azure.items, month, settings])
  // The boxes follow the keyboard at once; the pack (generated lines, KPIs, slide text) follows the typed text a moment
  // later, so typing never waits for it (the data part is also kept between keystrokes, monthlyPack.packBase).
  const typed = useDeferredValue(draft)
  const built = useMemo(() => buildMonthlyPack({ month, setup: pack.setup, notes: typed, items: azure.items, streamsOf, utilization, running }), [month, pack.setup, typed, azure.items, streamsOf, utilization, running])
  const slides = useMemo(() => packSlides(built), [built])
  // Download takes what is typed now, not the text the page shows a moment later.
  const packNow = () => buildMonthlyPack({ month, setup: pack.setup, notes: draft, items: azure.items, streamsOf, utilization, running })

  // PCK-10: every bullet of a box has a + that adds a typed bullet right below it; typed bullets are edited in place and
  // removed with ✕; "+ Add bullet" adds one at the end. The new bullet's field takes the focus.
  // The bullet to focus after the next render (a ref, so focusing needs no extra render).
  const focusNext = useRef<string | null>(null)
  const setFocus = (target: string) => { focusNext.current = target }
  // Before paint (so typing right away lands in it), and kept until the bullet is on the page: with the deferred
  // render the new bullet can appear one render later (KB-50).
  useLayoutEffect(() => { if (!focusNext.current) return; const target = document.querySelector<HTMLTextAreaElement>(`[data-bullet="${focusNext.current}"]`); if (!target) return; target.focus(); focusNext.current = null })
  const setBullets = (key: NoteKey, change: (bullets: TypedBullet[]) => TypedBullet[]) => setDraft((current) => withBullets(current, key, change(typedBullets(current, key))))
  const addBullet = (key: NoteKey, at: number, after: number) => { setBullets(key, (bullets) => [...bullets.slice(0, at), { text: '', after }, ...bullets.slice(at)]); setFocus(`${key}:${at}`) }
  const setText = (key: NoteKey, value: string) => setDraft((current) => ({ ...current, text: { ...current.text, [key]: value } }))
  const setKpi = (id: string, value: string) => setDraft((current) => ({ ...current, kpiValues: { ...current.kpiValues, [id]: value } }))
  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); setStatus({ tone: 'success', text: `${what} copied.` }) } catch { setStatus({ tone: 'error', text: 'Copy failed: the browser refused clipboard access.' }) } }
  async function save() {
    const long = Object.entries(draft.text).filter(([, value]) => (value ?? '').length > maxBoxText)
    if (long.length) { setStatus({ tone: 'error', text: `Not saved: a box holds more than ${formatInteger(maxBoxText)} characters. Shorten it first.` }); return }
    setBusy(true); setStatus({ tone: 'info', text: 'Saving to Git…' })
    try { const result = await pack.saveNotes(draft, `Monthly pack ${month}`); setStatus({ tone: 'success', text: `Saved to Git (${monthLabel(month)}).`, url: result.commitUrl }) }
    catch (failure) { setStatus({ tone: 'error', text: failure instanceof Error ? failure.message : String(failure) }) }
    finally { setBusy(false) }
  }
  async function download() {
    // The team's template from Storage, filled with the pack: the exact design. Without one, the plain layout below.
    if (git.connected && !git.isSample) {
      setStatus({ tone: 'info', text: 'Filling the PowerPoint template…' })
      try {
        const template = await git.readPackTemplate()
        if (template) {
          const filled = await fillTemplate(template, packFill(packNow(), pack.setup.department ?? ''))
          downloadPptx(filled.bytes, `pulse-check-${month}.pptx`)
          const notes = [...(filled.missing.length ? [`the template has no place for: ${filled.missing.join(', ')}`] : []), ...(filled.tight.length ? [`the text is too long for its box in: ${filled.tight.join(', ')}`] : [])]
          setStatus(notes.length ? { tone: 'error', text: `Downloaded in the template, but ${notes.join('; ')}.` } : { tone: 'success', text: 'Downloaded in the team template (Admin → Pages & reports → Monthly pack).' })
          return
        }
        setStatus(null)
      } catch (failure) { setStatus({ tone: 'error', text: `The template could not be used (${failure instanceof Error ? failure.message : String(failure)}); the plain layout was downloaded instead.` }) }
    }
    plainDownload()
  }
  const plainDownload = () => {
    const [first, second] = packSlides(packNow())
    const by = (slide: Slide, key: string) => slide.boxes.find((box) => box.key === key)!
    const grid = (slide: Slide, place: [string, number, number, number?][]): PptxSlide['boxes'] => place.map(([key, col, row, colSpan]) => ({ title: by(slide, key).title, lines: by(slide, key).lines.length ? by(slide, key).lines : [key === 'status' ? notSetStatus : '—'], col, row, ...(colSpan ? { colSpan } : {}) }))
    const takeaways = { ...by(second, 'takeaways'), lines: [...by(second, 'takeaways').lines, ...(by(second, 'next').lines.length ? ['Key next steps:', ...by(second, 'next').lines] : [])] }
    const risks = { ...by(second, 'risks'), lines: [...by(second, 'risks').lines, ...(by(second, 'mitigation').lines.length ? ['Proposed mitigation:', ...by(second, 'mitigation').lines] : [])] }
    // Page 1 the Performance Pulse (Summary), page 2 the 2x2.
    const deck: PptxSlide[] = [
      { title: second.title, subtitle: second.subtitle, columns: 3, rows: 3, boxes: [...grid(second, [['summary', 0, 0, 2], ['status', 2, 0]]), { title: takeaways.title, lines: takeaways.lines.length ? takeaways.lines : ['—'], col: 0, row: 1 }, ...grid(second, [['decision', 1, 1]]), { title: risks.title, lines: risks.lines.length ? risks.lines : ['—'], col: 2, row: 1 }, ...grid(second, [['leadership', 0, 2], ['kpi', 1, 2, 2]])] },
      { title: first.title, subtitle: first.subtitle, columns: 2, rows: 2, boxes: grid(first, [['deliverables', 0, 0], ['observations', 1, 0], ['focus', 0, 1], ['support', 1, 1]]) },
    ]
    downloadPptx(writePptx(deck), `pulse-check-${month}.pptx`)
  }

  // The bullets of a box in slide order: each generated bullet (from the data) followed by the typed bullets placed after
  // it, then the typed bullets at the end. Without a Git token that can save, the typed bullets are shown read-only.
  // PCK-10: a typed bullet wraps like the text around it and grows with it (one line per bullet: Enter adds the next).
  const grow = (element: HTMLTextAreaElement | null) => { if (!element) return; element.style.height = 'auto'; element.style.height = `${element.scrollHeight + 2}px` }
  const bulletList = (entry: SlideBox, key: NoteKey) => {
    const bullets = typedBullets(draft, key)
    const label = noteLabels[key]
    const plus = (at: number, after: number, what: string) => editable && <button type="button" className="pack-plus" aria-label={`Add a bullet below ${what}`} title="Add a bullet below" disabled={busy} onClick={() => addBullet(key, at, after)}>+</button>
    const typed = (index: number) => { const bullet = bullets[index]; return <li key={`t${index}`} className="pack-typed">
      {editable ? <textarea rows={1} ref={grow} data-bullet={`${key}:${index}`} aria-label={`${label}: bullet ${index + 1}`} value={bullet.text} maxLength={500} placeholder="Type the bullet…" disabled={busy} onChange={(event) => { const text = event.target.value.replace(/\n/g, ' '); grow(event.target); setBullets(key, (now) => now.map((item, at) => at === index ? { ...item, text } : item)) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addBullet(key, index + 1, bullet.after) } else if (event.key === 'Backspace' && !bullet.text) { event.preventDefault(); setBullets(key, (now) => now.filter((_, at) => at !== index)); if (index > 0) setFocus(`${key}:${index - 1}`) } }} /> : <span>{bullet.text}</span>}
      {editable && <button type="button" className="pack-remove" aria-label={`Remove ${label} bullet ${index + 1}`} title="Remove this bullet" disabled={busy} onClick={() => setBullets(key, (now) => now.filter((_, at) => at !== index))}>✕</button>}
      {plus(index + 1, bullet.after, `${label} bullet ${index + 1}`)}
    </li> }
    const indexes = bullets.map((_, index) => index)
    const after = (anchor: number) => indexes.filter((index) => bullets[index].after === anchor)
    const atEnd = indexes.filter((index) => bullets[index].after < 0 || bullets[index].after >= entry.generated.length)
    // + on a generated bullet: the new bullet goes right below it, before the typed bullets already placed there.
    const insertAt = (anchor: number) => after(anchor)[0] ?? (indexes.find((index) => bullets[index].after > anchor || bullets[index].after < 0) ?? bullets.length)
    return <>
      <ul className="pack-bullets" aria-label={`${entry.title} bullets`}>
        {entry.generated.map((line, anchor) => [<li key={`g${anchor}`} className="pack-gen"><span>{line}</span>{plus(insertAt(anchor), anchor, `“${line.slice(0, 40)}”`)}</li>, ...after(anchor).map(typed)])}
        {atEnd.map(typed)}
      </ul>
      {!entry.generated.length && !bullets.length && <p className="muted pack-empty">No bullets yet.</p>}
      {editable && <button type="button" className="ghost pack-add" disabled={busy} onClick={() => addBullet(key, bullets.length, -1)}>+ Add bullet</button>}
    </>
  }

  const box = (slide: Slide, entry: SlideBox) => <div key={entry.key} className="pack-box">
    <div className="pack-box-head"><h4>{entry.title}</h4><button type="button" className="text-button" onClick={() => void copy(entry.lines.map((line) => `• ${line}`).join('\n'), entry.title)}>Copy</button></div>
    {entry.key !== 'kpi' && !entry.note && entry.generated.length > 0 && <ul className="pack-generated">{entry.generated.map((line, index) => <li key={index}>{line}</li>)}</ul>}
    {entry.key === 'kpi' && <table className="pack-kpi"><tbody>{built.kpis.map((row) => <tr key={row.id}><td>{row.label}</td><td><input maxLength={maxKpiText} aria-label={`${row.label} value`} value={draft.kpiValues[row.id] ?? ''} placeholder={row.computed || '—'} disabled={!editable || busy} onChange={(event) => setKpi(row.id, event.target.value)} />{!row.manual && <small className="muted pack-kpi-calc">{row.overridden ? <>Overridden · calculated {row.computed || '—'} <button type="button" className="text-button" disabled={!editable || busy} onClick={() => setKpi(row.id, '')}>Use calculated</button></> : `Calculated ${row.computed || '—'}; type to override`}</small>}</td></tr>)}</tbody></table>}
    {entry.key === 'status' && <select aria-label={`Overall status for ${monthLabel(month)}`} value={draft.text.overallStatus ?? ''} disabled={!editable || busy} onChange={(event) => setText('overallStatus', event.target.value)}><option value="">Not set</option>{overallStatuses.map((value) => <option key={value} value={value}>{value}</option>)}</select>}
    {entry.note && entry.key !== 'status' && bulletList(entry, entry.note)}
    {entry.key === 'kpi' && !canType && <small className="muted">Values are typed with a Git token that can save.</small>}
    {slide.title && null}
  </div>

  return <>
    <Panel className="pack-panel" eyebrow="MONTHLY PACK" title={`${monthLabel(month)} · two slides`} setting={gear('pack')} info={<p>The slides for the month before the header month. Generated lines come from the app's data. Type the rest here: it is saved for everyone.</p>}
      action={<div className="button-row">
        <button type="button" className="ghost" disabled={Boolean(wait)} title={wait || undefined} onClick={() => void download()}>Download .pptx</button>
        {editable && <button type="button" className="primary" disabled={!dirty || busy} onClick={() => void save()}>Save to Git</button>}
        {pack.notesHistory && <a className="text-button" href={pack.notesHistory} target="_blank" rel="noreferrer">History</a>}
      </div>}>
      {wait && <p className="muted" role="status">{wait}</p>}
      {running && <Notice tone="info">{monthLabel(month)} is not over: the figures are those up to today.</Notice>}
      {built.utilization.problem && <Notice tone="warning">Utilisation not worked out: {built.utilization.problem}</Notice>}
      {built.overall.lastYtd === 0 && built.overall.ytd > 0 && <Notice tone="info">No year-on-year line: last year has no figures for these months.</Notice>}
      {!pack.hasSetup && (!fromGit || pack.setupLoaded && !pack.setupError) && <Notice tone="info">No Monthly pack setup yet: the default lines and KPI rows apply. Set them in Admin → Pages & reports → Monthly pack.</Notice>}
      {pack.setupError && <Notice tone="warning">Monthly pack setup: {pack.setupError} <button type="button" className="text-button" onClick={() => void pack.reloadSetup()}>↻ Try again</button></Notice>}
      {pack.notesError && <Notice tone="warning">Monthly pack text: {pack.notesError} <button type="button" className="text-button" onClick={() => void pack.reloadNotes()}>↻ Try again</button></Notice>}
      {!canType && <p className="muted">{!can('pack.text') ? 'View only: your role is not allowed “Monthly pack: edit the text”.' : git.isSample ? 'Synthetic sample data is loaded: the text cannot be saved.' : git.connected ? 'View only: your Git token can read but not save.' : 'Connect Git storage (My settings → Connections) to type and save the slide text.'}</p>}
      {status && <Notice tone={status.tone === 'error' ? 'warning' : 'info'}><span role="status">{status.text}</span>{status.url && <> <a href={status.url} target="_blank" rel="noreferrer">View commit</a></>}</Notice>}
      {[...slides].reverse().map((slide) => <section key={slide.title} className="pack-slide" aria-label={slide.title}>
        <div className="pack-slide-head"><h3>{slide.title} <small className="muted">{slide.subtitle}</small></h3><button type="button" className="ghost" onClick={() => void copy(slideText(slide), slide.title)}>Copy slide as text</button></div>
        <div className={`pack-grid ${slide.boxes.length > 4 ? 'pack-grid-3' : 'pack-grid-2'}`}>{slide.boxes.map((entry) => box(slide, entry))}</div>
      </section>)}
    </Panel>
  </>
}
