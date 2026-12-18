import { streamLabel } from '../streams'
import { useState } from 'react'
import { monthName } from '../format'
import { countStreams, normalizeReleaseSourceSettings } from '../releaseSettings'
import type { PageProps } from '../pages/types'
import { fixedCountsStream } from '../pageSettings'
import { Panel } from './ui'

// QV-58: Admin → Streams → Stream mapping → Release counts. An Admin enters Completed / Supported per stream and
// month; they are used only while the stream has no data for that month. Shared in the planning data (setup/release-sources.json, GIT-41), audited.
// SET-47, SET-51: `fixed` — the counts of one stream and month only (the item ⚙ of a stream's counts): the stream and the
// month are shown, not chosen, and the list below holds that stream's entries; a stream without Release counts shows
// nothing (never the counts of another stream).
export function ReleaseCountsAdmin({ store, canManage, month, initialStream, fixed = false }: { store: PageProps['store']; canManage: boolean; month: string; initialStream?: string; fixed?: boolean }) {
  const saved = normalizeReleaseSourceSettings(store.state.releaseSourceSettings).countOverrides ?? {}
  // SET-34: a Release Details page's ⚙ settings open on its own stream.
  const [stream, setStream] = useState<string>(() => fixedCountsStream(initialStream) ?? countStreams[0])
  const [at, setAt] = useState(month)
  const current = saved[stream]?.[at]
  const [draft, setDraft] = useState<{ key: string; completed: string; supported: string } | null>(null)
  const key = `${stream}:${at}`
  const values = draft?.key === key ? draft : { key, completed: current?.completed != null ? String(current.completed) : '', supported: current?.supported != null ? String(current.supported) : '' }
  const valid = (text: string) => text.trim() === '' || (/^\d+$/.test(text.trim()) && Number(text) <= 10000)
  const save = (next: { completed?: number; supported?: number } | undefined) => store.update((state) => {
    const settings = normalizeReleaseSourceSettings(state.releaseSourceSettings)
    const all = { ...(settings.countOverrides ?? {}) }, byMonth = { ...(all[stream] ?? {}) }
    if (next && (next.completed != null || next.supported != null)) byMonth[at] = next; else delete byMonth[at]
    if (Object.keys(byMonth).length) all[stream] = byMonth; else delete all[stream]
    state.releaseSourceSettings = { ...settings, countOverrides: Object.keys(all).length ? all : undefined }
    state.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'ReleaseSourceSettings', entityId: `counts:${stream}:${at}`, detail: next ? `${stream} ${at}: Completed ${next.completed ?? '—'}, Supported ${next.supported ?? '—'} entered` : `${stream} ${at}: entered counts removed` })
    return state
  })
  if (fixed && !fixedCountsStream(initialStream)) return null
  const entries = countStreams.filter((name) => !fixed || name === stream).flatMap((name) => Object.entries(saved[name] ?? {}).map(([entryMonth, counts]) => ({ name, month: entryMonth, counts }))).sort((a, b) => b.month.localeCompare(a.month) || a.name.localeCompare(b.name))
  return <Panel className="connection-panel release-counts-admin" eyebrow="RELEASE COUNTS" title="Release counts (entered)" info={<ul><li>Completed and Supported releases of Clinical Platform, Digital Platform and Interoperability for a month, used only while the stream has no data for that month (not set up or not fetched); real counts replace them once the data is there.</li><li>Shown marked as entered on My dashboard, Pulse Check, the stream pages and in the Monthly pack.</li><li>Shared with everyone in the planning data: Save to Git after a change.</li></ul>}>
    <div className="form-row">
      <label>Stream<select aria-label="Stream for entered counts" value={stream} disabled={fixed} onChange={(event) => { setStream(event.target.value); setDraft(null) }}>{countStreams.map((name) => <option key={name} value={name}>{streamLabel(name)}</option>)}</select></label>
      <label>Month<input type="month" aria-label="Month for entered counts" value={at} disabled={fixed} onChange={(event) => { if (event.target.value) { setAt(event.target.value); setDraft(null) } }} /></label>
      <label>Completed<input aria-label="Entered Completed releases" inputMode="numeric" disabled={!canManage} value={values.completed} onChange={(event) => setDraft({ ...values, completed: event.target.value })} /></label>
      <label>Supported<input aria-label="Entered Supported releases" inputMode="numeric" disabled={!canManage} value={values.supported} onChange={(event) => setDraft({ ...values, supported: event.target.value })} /></label>
    </div>
    {(!valid(values.completed) || !valid(values.supported)) && <p className="negative">Enter whole numbers from 0 to 10,000 (or leave a box empty).</p>}
    {canManage && <div className="button-row">
      <button type="button" className="primary" disabled={!draft || !valid(values.completed) || !valid(values.supported)} onClick={() => { save({ ...(values.completed.trim() ? { completed: Number(values.completed) } : {}), ...(values.supported.trim() ? { supported: Number(values.supported) } : {}) }); setDraft(null) }}>Save counts</button>
      {current && <button type="button" className="ghost" onClick={() => { save(undefined); setDraft(null) }}>Remove for {monthName(at)}</button>}
    </div>}
    {entries.length > 0 && <div className="azure-table"><table aria-label="Entered release counts"><thead><tr><th>Stream</th><th>Month</th><th>Completed</th><th>Supported</th></tr></thead><tbody>{entries.map((entry) => <tr key={`${entry.name}:${entry.month}`}><td>{streamLabel(entry.name)}</td><td>{monthName(entry.month)}</td><td>{entry.counts.completed ?? '—'}</td><td>{entry.counts.supported ?? '—'}</td></tr>)}</tbody></table></div>}
  </Panel>
}
