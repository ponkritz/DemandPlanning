import { useState, type ReactNode } from 'react'
import { excelDateFormats, normalizeTableDefaults, popupWidths, tableDefaults, type ExcelDateFormat, type ExportFormat, type PopupSize, type TableDefaults } from '../tableDefaults'
import type { useAppStore } from '../store'
import type { GitStorage } from '../useGitStorage'
import { DesignPreview } from './DesignPreview'
import { GitSyncBar } from './GitStorage'
import { Modal, Panel, SettingsSummary, WriteBlocked } from './ui'

// UI-45…UI-47 (product owner, 18 Dec 2026: the three decisions on design defaults): Admin → Pages & reports → Design
// defaults (earlier Table & chart defaults, UI-12) — the team's shared design defaults, one section per kind of component
// (Tables, Charts, Pop-ups so far). Each section is a summary with Edit… — a pop-up with Cancel and Save, so nothing shared
// changes on a single tick (UI-STANDARDS §3) —, and Reset to the built-in defaults… asks first. Every save names the
// person in the change log and is shared with the app data (Save to Git). Fixed rules (UI-STANDARDS §12) are not here.
type Section = 'tables' | 'charts' | 'popups'
const sizeLabel: Record<PopupSize, string> = { popupWidth: 'Pop-up', popupWideWidth: 'Wide pop-up', popupLargeWidth: 'Large editor' }
const yes = (value: boolean) => value ? 'On' : 'Off'
export function DesignDefaultsPanel({ store, git, canEdit, by }: { store: ReturnType<typeof useAppStore>; git: GitStorage; canEdit: boolean; by: string }) {
  const current = normalizeTableDefaults(store.state.tableDefaults)
  const [editing, setEditing] = useState<Section | null>(null)
  const [resetting, setResetting] = useState(false)
  const reason = canEdit ? '' : 'Changing the design defaults needs “Table, chart and page defaults” (Admin → People & access → Role rights).'
  const save = (next: TableDefaults, detail: string) => store.update((draft) => {
    draft.tableDefaults = normalizeTableDefaults(next)
    draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'DesignDefaults', entityId: 'design', detail: `${detail} — by ${by || 'someone'}`.slice(0, 2000) })
    return draft
  })
  const edit = (section: Section) => <button type="button" className="ghost" disabled={!canEdit} title={reason || undefined} onClick={() => setEditing(section)}>Edit…</button>
  const offers = [current.resize && 'Resize', current.reorder && 'Move', current.chooseColumns && 'Choose columns', current.wrapToggle && 'Wrap text', current.densityToggle && 'Compact / Comfortable'].filter(Boolean).join(', ') || 'Nothing'
  return <>
    <GitSyncBar git={git} />
    <Panel className="admin-section" eyebrow="SHARED" title="Tables" info="Every table built on the shared table follows these. Each person's own widths, column order, hidden columns, wrap and density per table stay in their browser and win over these (then a page's view for everyone, then these, then the built-in values)." action={edit('tables')}>
      <SettingsSummary rows={[['Every table offers', offers], ['Export', current.exportFormats.map((entry) => entry === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.csv)').join(', ') || 'No Export'], ['Date format in Excel', current.excelDateFormat], ['Rows start', `${current.defaultDensity === 'compact' ? 'Compact' : 'Comfortable'}, ${current.defaultWrap ? 'wrapped' : 'one line'}`], ['Alternating row colours', yes(current.stripedRows)]]} />
    </Panel>
    <Panel className="admin-section" eyebrow="SHARED" title="Charts" info="Every chart starts with these; each chart can change its own (kept per computer)." action={edit('charts')}>
      <SettingsSummary rows={[['Data labels', yes(current.chartDataLabels)]]} />
    </Panel>
    <Panel className="admin-section" eyebrow="SHARED" title="Pop-ups" info="The width of each pop-up size on a wide screen (smaller screens use the whole width). Pop-ups always ask before unsaved changes are lost, Cancel first: those are fixed rules, not defaults." action={edit('popups')}>
      <SettingsSummary rows={(Object.keys(popupWidths) as PopupSize[]).map((key) => [sizeLabel[key], `${current[key]} px`])} />
    </Panel>
    <Panel className="admin-section" eyebrow="PREVIEW" title="How it looks" info="A sample table, a sample chart and the pop-up widths with the saved design defaults (synthetic data). Each Edit… pop-up shows its part with the values you are choosing, before Save.">
      <DesignPreview defaults={current} />
    </Panel>
    <div className="button-row"><button type="button" className="ghost" disabled={!canEdit} title={reason || undefined} onClick={() => setResetting(true)}>Reset to the built-in defaults…</button></div>
    <WriteBlocked reason={reason} />
    {editing && <EditDefaults section={editing} current={current} onClose={() => setEditing(null)} onSave={(next, detail) => { save(next, detail); setEditing(null) }} />}
    {resetting && <Modal eyebrow="SETTINGS · DESIGN DEFAULTS" title="Reset every design default?" form={false} onClose={() => setResetting(false)}>
      <p>Every table, chart and pop-up goes back to the built-in defaults <strong>for everyone</strong> (after Save to Git). Each person's own choices per table stay.</p>
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setResetting(false)}>Cancel</button><button type="button" className="danger-button" onClick={() => { save(tableDefaults, 'Reset to the built-in defaults'); setResetting(false) }}>Reset for everyone</button></div>
    </Modal>}
  </>
}

function EditDefaults({ section, current, onClose, onSave }: { section: Section; current: TableDefaults; onClose: () => void; onSave: (next: TableDefaults, detail: string) => void }) {
  const [draft, setDraft] = useState<TableDefaults>(current)
  const set = (patch: Partial<TableDefaults>) => setDraft({ ...draft, ...patch })
  const flag = (key: 'resize' | 'reorder' | 'chooseColumns' | 'wrapToggle' | 'densityToggle' | 'defaultWrap' | 'stripedRows' | 'chartDataLabels', label: string, hint: string) =>
    <label className="check" key={key}><input type="checkbox" checked={draft[key]} onChange={(event) => set({ [key]: event.target.checked })} /><span><strong>{label}</strong> <small className="muted">{hint}</small></span></label>
  const format = (entry: ExportFormat, label: string) => <label className="check" key={entry}><input type="checkbox" checked={draft.exportFormats.includes(entry)} onChange={(event) => set({ exportFormats: event.target.checked ? [...draft.exportFormats, entry] : draft.exportFormats.filter((item) => item !== entry) })} />{label}</label>
  const changed = (Object.keys(draft) as (keyof TableDefaults)[]).filter((key) => JSON.stringify(draft[key]) !== JSON.stringify(current[key]))
  const title: Record<Section, string> = { tables: 'Edit the table defaults', charts: 'Edit the chart defaults', popups: 'Edit the pop-up sizes' }
  let body: ReactNode
  if (section === 'tables') body = <>
    <fieldset className="plain-fieldset"><legend className="field-label">Every table offers</legend>
      {flag('resize', 'Resize columns', 'drag the edge of a heading; double-click resets it')}
      {flag('reorder', 'Move columns', 'drag a heading onto another, or ↑ ↓ in the Columns list')}
      {flag('chooseColumns', 'Choose columns', 'tick columns on or off in the Columns list')}
      {flag('wrapToggle', 'Wrap text', 'a switch between wrapped and one-line cells')}
      {flag('densityToggle', 'Compact / Comfortable', 'a switch between tight and roomy rows')}
    </fieldset>
    <fieldset className="plain-fieldset"><legend className="field-label">Export</legend>
      {format('xlsx', 'Excel (.xlsx)')}{format('csv', 'CSV (.csv)')}
      <small className="muted">One Export button per table offers the formats ticked here (none: no Export).</small>
      <label>Date format in Excel<select value={draft.excelDateFormat} onChange={(event) => set({ excelDateFormat: event.target.value as ExcelDateFormat })}>{excelDateFormats.map((entry) => <option key={entry} value={entry}>{entry}</option>)}</select></label>
    </fieldset>
    <label>Row density<select value={draft.defaultDensity} onChange={(event) => set({ defaultDensity: event.target.value as TableDefaults['defaultDensity'] })}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
    {flag('defaultWrap', 'Rows start wrapped', 'text wraps until someone switches it off for a table')}
    {flag('stripedRows', 'Alternating row colours', 'every second row of every table is tinted, to follow a row across')}
  </>
  else if (section === 'charts') body = flag('chartDataLabels', 'Data labels', 'every chart shows its values on the bars, lines and slices; each chart has its own Data labels box, kept per computer')
  else body = (Object.keys(popupWidths) as PopupSize[]).map((key) => <label key={key}>{sizeLabel[key]}<select value={draft[key]} onChange={(event) => set({ [key]: Number(event.target.value) })}>{popupWidths[key].map((width) => <option key={width} value={width}>{width} px</option>)}</select></label>)
  return <Modal eyebrow="SETTINGS · DESIGN DEFAULTS" title={title[section]} wide onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (changed.length) onSave(draft, `${title[section].replace('Edit the ', '')}: ${changed.join(', ')}`) }}>
      {body}
      <DesignPreview defaults={normalizeTableDefaults(draft)} parts={[section]} />
      <p className="muted">Saved for everyone (after Save to Git).</p>
      <div className="modal-actions"><WriteBlocked reason={changed.length ? '' : 'Nothing is changed yet.'} /><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={!changed.length}>Save</button></div>
    </form>
  </Modal>
}
