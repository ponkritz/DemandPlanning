import { useEffect, useState } from 'react'
import type { AzureWorkItem } from '../domain'
import type { GitStorage } from '../useGitStorage'
import type { MonthlyPackStore } from '../useMonthlyPack'
import { defaultCapabilitiesLabel, kpiMetrics, linesStream, type KpiMetric, type KpiRow, type MonthlyPackSetup, type PackLine } from '../monthlyPack'
import { allStreams, streamLabel } from '../streams'
import { boardEpics } from '../epicChoices'
import { EpicSelect, EpicsSelect } from './EpicPicker'
import { FileButton, Notice, Panel, SaveQueueStatus } from './ui'
import { checkTemplate, maxTemplateBytes, packTemplateFile } from '../pptxTemplate'
import { askConfirm } from '../confirm'

// Admin → Pages & reports → Monthly pack: which streams and Epics feed each slide line, and which Epic (with which metric) each KPI
// row reads. Shared in Git as monthly-pack-setup.json. Also the department name of the exported title and the team's
// PowerPoint template (PCK-08), kept only in Storage as monthly-pack-template.pptx — never in the app's source.
const newId = (prefix: string, taken: string[]) => { let index = taken.length + 1; while (taken.includes(`${prefix}-${index}`)) index += 1; return `${prefix}-${index}` }

export function MonthlyPackSetupPanel({ pack, git, items }: { pack: MonthlyPackStore; git: GitStorage; items: AzureWorkItem[] }) {
  const epics = boardEpics(items)
  // STR-02: the built-in streams, then the custom ones.
  const streamNames = allStreams().map((stream) => stream.name)
  const [draft, setDraft] = useState<MonthlyPackSetup>(pack.setup)
  const [status, setStatus] = useState<{ tone: 'info' | 'success' | 'error'; text: string; url?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [seen, setSeen] = useState(pack.setup)
  if (pack.setup !== seen) { setSeen(pack.setup); setDraft(pack.setup); setStatus(null) }
  const editable = git.connected && !git.readOnly && !git.isSample
  const dirty = JSON.stringify(draft) !== JSON.stringify(pack.setup)
  const setLine = (id: string, patch: Partial<PackLine>) => setDraft((current) => ({ ...current, lines: current.lines.map((line) => line.id === id ? { ...line, ...patch } : line) }))
  const setKpi = (id: string, patch: Partial<KpiRow>) => setDraft((current) => ({ ...current, kpis: current.kpis.map((row) => row.id === id ? { ...row, ...patch } : row) }))
  const move = <T extends { id: string }>(list: T[], id: string, by: number) => { const at = list.findIndex((entry) => entry.id === id), to = at + by; if (at < 0 || to < 0 || to >= list.length) return list; const next = [...list]; const [entry] = next.splice(at, 1); next.splice(to, 0, entry); return next }
  // The PowerPoint template in Storage: whether there is one (and its size), upload a new one, or remove it.
  const [template, setTemplate] = useState<{ state: 'unknown' | 'none' | 'present' | 'error'; size?: number; error?: string }>({ state: 'unknown' })
  const [templateRead, setTemplateRead] = useState(0)
  const { connected, readPackTemplate } = git
  useEffect(() => {
    if (!connected) return
    let live = true
    readPackTemplate().then((bytes) => { if (live) setTemplate(bytes ? { state: 'present', size: bytes.length } : { state: 'none' }) }).catch((failure: unknown) => { if (live) setTemplate({ state: 'error', error: failure instanceof Error ? failure.message : String(failure) }) })
    return () => { live = false }
  }, [connected, readPackTemplate, templateRead])
  async function uploadTemplate(file: File | undefined) {
    if (!file) return
    setBusy(true); setStatus({ tone: 'info', text: 'Checking the template…' })
    try {
      if (file.size > maxTemplateBytes) throw new Error(`The template is larger than ${maxTemplateBytes / 1024 / 1024} MB.`)
      const bytes = new Uint8Array(await file.arrayBuffer())
      const check = await checkTemplate(bytes)
      if (check.problems.length) throw new Error(check.problems.join(' '))
      if (template.state !== 'none' && !(await askConfirm({ eyebrow: 'MONTHLY PACK · SHARED IN GIT', title: 'Replace the PowerPoint template?', body: `${file.name} replaces the template in Storage for everyone, at once. Save to Git is not needed for it.`, action: 'Replace template' }))) { setStatus(null); return }
      setStatus({ tone: 'info', text: 'Saving the template to Storage…' })
      const result = await git.writePackTemplate(bytes, 'Monthly pack template')
      // GIT-17: a template saved by someone else after this one was chosen is newer: it is kept, never replaced.
      if (result.keptNewer) { setTemplate({ state: 'unknown' }); setTemplateRead((value) => value + 1); setStatus({ tone: 'error', text: 'Not replaced: a newer template saved by someone else is in Storage and is kept.', url: git.packTemplateHistory }); return }
      setTemplate({ state: 'present', size: bytes.length })
      setStatus({ tone: check.warnings.length ? 'error' : 'success', text: `Template saved to Storage.${check.warnings.length ? ` ${check.warnings.join(' ')} Those boxes stay as in the template.` : ''}`, url: result?.commitUrl })
    } catch (failure) { setStatus({ tone: 'error', text: failure instanceof Error ? failure.message : String(failure) }) }
    finally { setBusy(false) }
  }
  async function removeTemplate() {
    if (!(await askConfirm({ eyebrow: 'SETTINGS · MONTHLY PACK', title: 'Remove the PowerPoint template?', body: 'The PowerPoint template is removed from Storage. The export then uses the plain layout.', action: 'Remove template', danger: true }))) return
    setBusy(true)
    try {
      const result = await git.writePackTemplate(null, 'Remove Monthly pack template')
      if (result.keptNewer) setStatus({ tone: 'error', text: 'Not removed: a newer template saved by someone else is in Storage and is kept.', url: git.packTemplateHistory })
      else { setTemplate({ state: 'none' }); setStatus({ tone: 'success', text: 'Template removed; the export uses the plain layout.' }) }
    }
    catch (failure) { setStatus({ tone: 'error', text: failure instanceof Error ? failure.message : String(failure) }) }
    finally { setBusy(false) }
  }
  async function save() {
    setBusy(true); setStatus({ tone: 'info', text: 'Saving to Git…' })
    try { const result = await pack.saveSetup(draft, 'Monthly pack setup'); setStatus({ tone: 'success', text: 'Saved to Git.', url: result.commitUrl }) }
    catch (failure) { setStatus({ tone: 'error', text: failure instanceof Error ? failure.message : String(failure) }) }
    finally { setBusy(false) }
  }
  return <Panel className="admin-section" eyebrow="PULSE CHECK" title="Monthly pack setup" info={<p>What feeds each slide line: its streams’ releases of the month, and the Features closed under its Epics. Each KPI row reads an Epic or the utilisation, or is typed per month. Shared with everyone.</p>}
    action={editable ? <button type="button" className="primary" disabled={!dirty || busy} onClick={() => void save()}>Save to Git</button> : undefined}>
    {pack.setupError && <Notice tone="warning">{pack.setupError}</Notice>}
    {!editable && <p className="muted">{git.connected && !git.isSample ? 'View only: your Git token can read but not save.' : git.isSample ? 'Synthetic sample data is loaded: the setup cannot be saved.' : 'Connect Git storage to change the setup.'}</p>}
    {status && <Notice tone={status.tone === 'error' ? 'warning' : 'info'}><span role="status">{status.text}</span>{status.url && <> <a href={status.url} target="_blank" rel="noreferrer">View commit</a></>}</Notice>}
    <SaveQueueStatus state={git.queueState(packTemplateFile)} onRetry={() => void git.retryQueued(packTemplateFile)} />
    <fieldset className="plain-fieldset" disabled={!editable || busy}>
      <h3>PowerPoint template</h3>
      <p className="muted">The .pptx the export fills: page 1 the Performance Pulse (Summary), page 2 the 2x2, with the template's own design. It is kept only in Storage ({git.config ? `${git.config.owner}/${git.config.repo}` : 'the data repository'}), never in the app. {template.state === 'present' ? `In Storage (${Math.round((template.size ?? 0) / 1024)} KB).` : template.state === 'none' ? 'None yet: the export uses the plain layout.' : template.state === 'error' ? `Could not be read: ${template.error}` : ''}</p>
      <div className="button-row">
        {/* KB-220: a real button, reachable with the keyboard (FileButton). */}
        <FileButton label={template.state === 'none' ? 'Upload template…' : 'Replace template…'} inputLabel="Upload a Monthly pack template (.pptx)" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" onFile={(file) => void uploadTemplate(file)} />
        {template.state === 'error' && <button type="button" className="text-button" onClick={() => setTemplateRead((value) => value + 1)}>↻ Try again</button>}
        {(template.state === 'present' || template.state === 'error') && <button type="button" className="text-button" onClick={() => void removeTemplate()}>Remove template</button>}
        {git.packTemplateHistory && (template.state === 'present' || template.state === 'error') && <a className="text-button" href={git.packTemplateHistory} target="_blank" rel="noreferrer">History</a>}
      </div>
      <label className="pack-department">Department name (title: “… | Performance Pulse update”)<input value={draft.department ?? ''} maxLength={80} placeholder="e.g. I&D Quality" onChange={(event) => setDraft((current) => ({ ...current, department: event.target.value }))} /></label>
      <h3>Slide lines</h3>
      <div className="azure-table"><table className="pack-setup"><thead><tr><th>Line</th><th>Streams</th><th>Epics (Features closed in the month)</th><th /></tr></thead><tbody>
        {draft.lines.map((line) => <tr key={line.id}>
          <td><input aria-label={`Line ${line.id} label`} value={line.label} maxLength={80} onChange={(event) => setLine(line.id, { label: event.target.value })} /></td>
          <td>{streamNames.map((name) => <label key={name} className="check"><input type="checkbox" checked={linesStream(line, name)} onChange={(event) => setLine(line.id, { streams: event.target.checked ? [...line.streams, name] : line.streams.filter((entry) => !linesStream({ streams: [entry] }, name)) })} />{streamLabel(name)}</label>)}</td>
          <td>
            <EpicsSelect label={`Epics of ${line.label}`} epics={epics} value={line.epicIds} emptyLabel="No Epic" onChange={(epicIds) => setLine(line.id, { epicIds })} />
          </td>
          <td className="pack-row-actions"><button type="button" className="text-button" aria-label={`Move ${line.label} up`} onClick={() => setDraft((current) => ({ ...current, lines: move(current.lines, line.id, -1) }))}>↑</button><button type="button" className="text-button" aria-label={`Move ${line.label} down`} onClick={() => setDraft((current) => ({ ...current, lines: move(current.lines, line.id, 1) }))}>↓</button><button type="button" className="text-button danger-text" aria-label={`Remove ${line.label}`} onClick={() => setDraft((current) => ({ ...current, lines: current.lines.filter((entry) => entry.id !== line.id) }))}>Remove</button></td>
        </tr>)}
      </tbody></table></div>
      <div className="button-row"><button type="button" className="ghost" onClick={() => setDraft((current) => ({ ...current, lines: [...current.lines, { id: newId('line', current.lines.map((line) => line.id)), label: 'New line', streams: [], epicIds: [] }] }))}>＋ Add line</button></div>
      {/* PCK-11: Capabilities (Projects & Services) — the unique Features under these Epics with hours recorded in the month. */}
      <h3>Capabilities bullet</h3>
      <p className="muted">One bullet in Actions/Deliverables Realized: the Features under these Epics with hours recorded in the month, as “{draft.capabilities?.label || defaultCapabilitiesLabel} [n]: Feature, Feature, …”. No Epics: no bullet.</p>
      <div className="pack-capabilities">
        <label>Bullet label<input aria-label="Capabilities bullet label" value={draft.capabilities?.label ?? defaultCapabilitiesLabel} maxLength={80} onChange={(event) => setDraft((current) => ({ ...current, capabilities: { label: event.target.value, epicIds: current.capabilities?.epicIds ?? [] } }))} /></label>
        <EpicsSelect label="Epics of Capabilities" epics={epics} value={draft.capabilities?.epicIds ?? []} emptyLabel="No Epic" onChange={(epicIds) => setDraft((current) => ({ ...current, capabilities: { label: current.capabilities?.label ?? defaultCapabilitiesLabel, epicIds } }))} />
      </div>
      <h3>KPI Pulse rows</h3>
      <div className="azure-table"><table className="pack-setup"><thead><tr><th>KPI</th><th>Reads</th><th>Epic</th><th /></tr></thead><tbody>
        {draft.kpis.map((row) => <tr key={row.id}>
          <td><input aria-label={`KPI ${row.id} label`} value={row.label} maxLength={80} onChange={(event) => setKpi(row.id, { label: event.target.value })} /></td>
          <td><select aria-label={`KPI ${row.label} metric`} value={row.metric} onChange={(event) => setKpi(row.id, { metric: event.target.value as KpiMetric })}>{(Object.keys(kpiMetrics) as KpiMetric[]).map((metric) => <option key={metric} value={metric}>{kpiMetrics[metric]}</option>)}</select></td>
          <td>{['open', 'closed-month', 'closed-ytd', 'percent-closed'].includes(row.metric) ? <EpicSelect label={`KPI ${row.label} Epic`} epics={epics} clear="No Epic" value={row.epicId} onChange={(epicId) => setKpi(row.id, { epicId })} /> : <span className="muted">—</span>}</td>
          <td className="pack-row-actions"><button type="button" className="text-button" aria-label={`Move ${row.label} up`} onClick={() => setDraft((current) => ({ ...current, kpis: move(current.kpis, row.id, -1) }))}>↑</button><button type="button" className="text-button" aria-label={`Move ${row.label} down`} onClick={() => setDraft((current) => ({ ...current, kpis: move(current.kpis, row.id, 1) }))}>↓</button><button type="button" className="text-button danger-text" aria-label={`Remove ${row.label}`} onClick={() => setDraft((current) => ({ ...current, kpis: current.kpis.filter((entry) => entry.id !== row.id) }))}>Remove</button></td>
        </tr>)}
      </tbody></table></div>
      <div className="button-row"><button type="button" className="ghost" onClick={() => setDraft((current) => ({ ...current, kpis: [...current.kpis, { id: newId('kpi', current.kpis.map((row) => row.id)), label: 'New KPI', metric: 'manual' }] }))}>＋ Add KPI row</button>{pack.setupHistory && <a className="text-button" href={pack.setupHistory} target="_blank" rel="noreferrer">History in GitHub</a>}</div>
    </fieldset>
  </Panel>
}
