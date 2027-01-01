import { useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { isChanged, moveVisual, orderVisuals, readVisualChange, visualDef, visualHeights, visualKey, visualOrderKey, visualRows, visualWidths, type VisualChange, type VisualHeight, type VisualId, type VisualWidth } from '../capacityVisuals'
import { blankBlock, emptyDashboard, narrowRows, type Dataset } from '../dashboardPages'
import { builtInCharts, sameSize, stackFactory, type ChartSize } from '../chartSize'
import { recordJob } from '../backgroundJobs'
import { useChartSizes } from '../useChartSize'
import { VisualContext, VisualStoreContext, type VisualStore } from '../useVisuals'
import { VisualSlotContext } from '../visualSlot'
import { BuiltInGrid, SizeFields } from './ChartSize'
import { BlockDialog, BlockPanel, KpiTile } from './DashboardBlocks'
import { Metrics, Modal, Notice } from './ui'
import { ViewActions, type ViewAction } from './ViewActions'

// CAP-127…CAP-130: every visual of Team Capacity's tabs is edited by the Tool Owner in the same way — one ⋯ menu, for
// everyone. The tabs give their visuals to VisualGrid; the tables, tile rows and lists inside read what is left out.
export function VisualsProvider({ datasets, offscreen = false, children }: { datasets: () => Dataset[]; offscreen?: boolean; children: ReactNode }) {
  const { env } = useChartSizes()
  const views = env.views
  const parts = useRef<VisualStore['parts']>(new Map())
  const run = async (id: string, label: string, text: string, action: () => Promise<unknown>) => {
    try { await action(); recordJob(`visual:${id}`, label, { text }) }
    catch (failure) { recordJob(`visual:${id}`, label, { text: failure instanceof Error ? failure.message : String(failure), failed: true }); throw failure }
  }
  const store: VisualStore = {
    editable: Boolean(views && env.canSetDefault && !env.viewOnly && !offscreen),
    change: (id) => readVisualChange(views?.sharedFilter?.(visualKey(id))),
    order: (group) => views?.sharedFilter?.(visualOrderKey(group)),
    save: (id, change, label) => run(id, `${label} · ${visualDef(id).title}`, 'Saved to Git for everyone.', () => views!.saveDefaults({ [visualKey(id)]: isChanged(change) ? change : undefined }, `Team Capacity: ${label.toLowerCase()} — ${visualDef(id).title}`)),
    saveOrder: (group, order) => run(`order-${group}`, 'Move visual · Team Capacity', 'Saved to Git for everyone.', () => views!.saveDefaults({ [visualOrderKey(group)]: order }, 'Team Capacity: move a visual')),
    datasets, parts: parts.current,
  }
  return <VisualStoreContext.Provider value={store}>{children}</VisualStoreContext.Provider>
}

export interface VisualItem { id: VisualId; node: ReactNode; bare?: boolean }
// One group of visuals on 12 columns, in the Tool Owner's order. bare: a visual without a panel (the tiles), its ⋯ above it.
export function VisualGrid({ group, items }: { group: string; items: VisualItem[] }) {
  const store = useContext(VisualStoreContext)!, sizes = useChartSizes()
  const [editing, setEditing] = useState<VisualId | null>(null), [charting, setCharting] = useState<VisualId | null>(null)
  const byId = new Map(items.map((item) => [item.id, item]))
  const order = orderVisuals(items.map((item) => item.id), store.order(group))
  const off = (id: VisualId) => Boolean(store.change(id).off)
  const shown = order.filter((id) => !off(id)), hidden = order.filter(off)
  const quiet = (action: Promise<void>) => { void action.catch(() => undefined) }
  const chartId = (id: VisualId) => builtInCharts[id as keyof typeof builtInCharts]
  const onGrid = (id: VisualId) => Boolean(visualDef(id).sized && !store.change(id).chart)
  const nameOf = (id: VisualId) => { const change = store.change(id); return change.chart?.title || change.title || visualDef(id).title }
  const menu = (id: VisualId): ReactNode => {
    if (!store.editable) return undefined
    const change = store.change(id), sized = Boolean(visualDef(id).sized && sizes.shared(chartId(id)))
    const move = (step: -1 | 1) => quiet(store.saveOrder(group, moveVisual(order, id, step, off)))
    const list: ViewAction[] = [
      { key: 'edit', label: 'Edit…', onClick: () => setEditing(id) },
      ...(visualDef(id).chart ? [{ key: 'chart', label: change.chart ? 'Edit chart…' : 'Change to another chart…', onClick: () => setCharting(id) }] : []),
      { key: 'up', label: 'Move up', disabled: shown[0] === id, onClick: () => move(-1) },
      { key: 'down', label: 'Move down', disabled: shown[shown.length - 1] === id, onClick: () => move(1) },
      { key: 'hide', label: 'Hide for everyone', onClick: () => quiet(store.save(id, { ...change, off: true }, 'Hide visual')) },
      { key: 'reset', label: 'Reset to the original', disabled: !isChanged(change) && !sized, title: isChanged(change) || sized ? undefined : 'Nothing was changed on it.', onClick: () => quiet((async () => { if (sized) await sizes.saveShared(chartId(id), null); await store.save(id, {}, 'Reset visual') })()) },
    ]
    return <span data-publish-skip><ViewActions label={nameOf(id)} items={list} /></span>
  }
  const inside = (id: VisualId) => {
    const change = store.change(id), item = byId.get(id)!
    if (change.chart) {
      const chart = change.chart, dataset = store.datasets().find((entry) => entry.key === chart.source)
      if (dataset) return chart.type === 'kpi'
        ? <>{bar(id)}<Metrics><KpiTile dataset={dataset} block={chart} narrowed={narrowRows(dataset, chart, null)} /></Metrics></>
        : <VisualSlotContext.Provider value={{ menu: menu(id) }}><BlockPanel dataset={dataset} block={chart} narrowed={narrowRows(dataset, chart, null)} size={stackFactory} /></VisualSlotContext.Provider>
    }
    return item.bare ? <>{bar(id, change.title)}{item.node}</> : <VisualSlotContext.Provider value={{ title: change.title, menu: menu(id) }}>{item.node}</VisualSlotContext.Provider>
  }
  const bar = (id: VisualId, title?: string) => title || store.editable ? <div className="visual-bar">{title ? <h2>{title}</h2> : <span />}{menu(id)}</div> : null
  const own = (id: VisualId) => <VisualContext.Provider key={id} value={id}>{inside(id)}</VisualContext.Provider>
  // Charts with a size of their own that follow each other share one chart grid, so that two half-width ones stand side by side.
  const cells: VisualId[][] = []
  for (const id of shown) { const last = cells[cells.length - 1]; if (last && onGrid(id) && onGrid(last[0])) last.push(id); else cells.push([id]) }
  return <>
    <div className="visual-grid">{cells.map((ids) => { const id = ids[0], change = store.change(id)
      return onGrid(id) ? <div key={id} className="visual-cell"><BuiltInGrid sizes={sizes} ids={ids.map(chartId)} titles={Object.fromEntries(ids.map((entry) => [chartId(entry), nameOf(entry)]))}>{ids.map(own)}</BuiltInGrid></div>
        : <div key={id} data-visual={id} className={`visual-cell visual-w${change.width ?? visualDef(id).width ?? 12}${change.height ? ` visual-h-${change.height}` : ''}`}>{own(id)}</div> })}</div>
    {store.editable && hidden.length > 0 && <p className="muted visual-hidden" data-publish-skip>Hidden for everyone: {hidden.map((id) => <span key={id}>{nameOf(id)} <button type="button" className="text-button" aria-label={`Show ${nameOf(id)}`} onClick={() => { const { off: _off, ...rest } = store.change(id); quiet(store.save(id, rest, 'Show visual')) }}>Show</button></span>)}</p>}
    {editing && <VisualDialog id={editing} store={store} size={onGrid(editing) ? sizes.resolve(chartId(editing), stackFactory, sizes.shared(chartId(editing))).base : undefined}
      onSize={(size) => sizes.saveShared(chartId(editing), sameSize(size, stackFactory) ? null : size)} onClose={() => setEditing(null)} />}
    {charting && <ChartDialog id={charting} store={store} onClose={() => setCharting(null)} />}
  </>
}

function ChartDialog({ id, store, onClose }: { id: VisualId; store: VisualStore; onClose: () => void }) {
  const datasets = useMemo(() => store.datasets(), []) // eslint-disable-line react-hooks/exhaustive-deps
  const change = store.change(id), start = visualDef(id).chart!
  const first = datasets.find((entry) => entry.key === start.source) ?? datasets[0]
  const block = change.chart ?? { ...blankBlock(first, id, start.type), title: visualDef(id).title, ...start }
  return <BlockDialog datasets={datasets} dashboard={{ ...emptyDashboard('visual'), blocks: [block] }} block={block} isNew={false} heading={{ eyebrow: 'TEAM CAPACITY', title: `Chart in place of ${visualDef(id).title}` }} preview={(dataset, draft) => narrowRows(dataset, draft, null)}
    saveNote="Everyone sees this chart in place of the original. Reset to the original brings the first one back." onCancel={onClose}
    onSave={async (next) => { const { title: _title, hidden: _hidden, ...rest } = change; await store.save(id, { ...rest, chart: next }, 'Change chart'); onClose() }} />
}

function VisualDialog({ id, store, size, onSize, onClose }: { id: VisualId; store: VisualStore; size?: ChartSize; onSize: (size: ChartSize) => Promise<void>; onClose: () => void }) {
  const def = visualDef(id), change = store.change(id)
  const [draft, setDraft] = useState<VisualChange>(change), [own, setOwn] = useState(size)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const parts = change.chart ? [] : [...(store.parts.get(id)?.values() ?? [])]
  const flip = (name: string, key: string) => setDraft((current) => { const list = current.hidden?.[name] ?? [], next = list.includes(key) ? list.filter((entry) => entry !== key) : [...list, key]
    const { [name]: _old, ...rest } = current.hidden ?? {}, hidden = next.length ? { ...rest, [name]: next } : rest
    const { hidden: _hidden, ...others } = current; return Object.keys(hidden).length ? { ...others, hidden } : others })
  const save = async () => {
    setBusy(true); setError('')
    try {
      if (size && own && !sameSize(size, own)) await onSize(own)
      await store.save(id, readVisualChange({ ...draft, width: draft.width === (def.width ?? 12) ? undefined : draft.width, rows: draft.rows === def.rows ? undefined : draft.rows }), 'Edit visual')
      onClose()
    } catch (failure) { setBusy(false); setError(failure instanceof Error ? failure.message : String(failure)) }
  }
  return <Modal eyebrow="TEAM CAPACITY" title={`Edit ${change.chart?.title || change.title || def.title}`} onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); void save() }}>
      <p className="muted">Everyone sees the change. The calculation stays the same.</p>
      {!change.chart && <label>Title<input value={draft.title ?? ''} maxLength={120} placeholder={def.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /><small className="muted">Empty: the title the app writes, with its month where it has one.</small></label>}
      {own ? <SizeFields size={own} onChange={setOwn} /> : <div className="form-row">
        <label>Width<select value={draft.width ?? def.width ?? 12} onChange={(event) => setDraft({ ...draft, width: Number(event.target.value) as VisualWidth })}>{visualWidths.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        <label>Height<select value={draft.height ?? ''} onChange={(event) => setDraft({ ...draft, height: (event.target.value || undefined) as VisualHeight | undefined })}><option value="">As high as its content</option>{visualHeights.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
      </div>}
      {def.rows && !change.chart && <label>Lines shown before “Show all”<select value={draft.rows ?? def.rows} onChange={(event) => setDraft({ ...draft, rows: Number(event.target.value) })}>{visualRows.map((count) => <option key={count} value={count}>{count}</option>)}</select></label>}
      {parts.map((part) => <fieldset key={part.name} className="visual-parts"><legend>{part.kind}{part.kind === 'Columns' && parts.filter((entry) => entry.kind === 'Columns').length > 1 ? ` · ${part.name}` : ''}</legend>
        {part.items.map((item, index) => { const gone = draft.hidden?.[part.name]?.includes(item.key) ?? false, last = !gone && part.items.filter((entry) => !draft.hidden?.[part.name]?.includes(entry.key)).length === 1
          const first = part.kind === 'Columns' && index === 0
          return <label key={item.key} className="checkbox-label"><input type="checkbox" checked={!gone} disabled={first || last} title={first ? 'The first column names the line: it stays.' : last ? 'At least one tile stays. Use Hide for everyone to hide the visual.' : undefined} onChange={() => flip(part.name, item.key)} />{item.text}</label> })}
      </fieldset>)}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="modal-actions"><button type="button" className="ghost" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving to Git…' : 'Save to Git'}</button></div>
    </form>
  </Modal>
}
