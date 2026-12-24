import { useState } from 'react'
import type { Action } from '../access'
import { designGroups, designTabs, type DesignTab } from '../designTabs'
import { openDocs } from '../docsLink'
import { slug } from '../markdown'
import { pickSection, rememberedSection, saveSettingsSection, sectionsFor } from '../settingsTabs'
import type { useAppStore } from '../store'
import { normalizeTableDefaults, tableDefaults, type TableDefaults } from '../tableDefaults'
import type { GitStorage } from '../useGitStorage'
import { DesignPreview } from './DesignPreview'
import { tabEditors, type TabEditor } from './DesignTabs'
import { GitSyncBar } from './GitStorage'
import { ScopeChip } from './ScopeChip'
import { SectionIndex } from './SectionIndex'
import { Modal, Panel, SettingsSummary, WriteBlocked } from './ui'

// UI-52 (product owner, 18 Dec 2026: "Make design defaults as a separate page in Admin and move sections as tabs";
// "Every UI / UX design is there — put it in Design Defaults"): Admin → Design defaults — the team's shared design
// defaults, an entry per kind of component of UI-STANDARDS in the index on the left (UI-63). A settable one is a summary with Edit… — a pop-up with Cancel and
// Save (Save only after a change), so nothing shared changes on a single tick (UI-STANDARDS §3) —, its live preview
// (UI-50) and its fixed rules; the other tabs show their fixed rules only, each with its section in Documentation (UI-59).
// One Reset to the built-in defaults… for the whole page asks first. Every save names the person in the change log and is
// shared with the app data (Save to Git).
export function DesignDefaultsPage({ store, git, canEdit, by, can }: { store: ReturnType<typeof useAppStore>; git: GitStorage; canEdit: boolean; by: string; can: (action: Action) => boolean }) {
  const current = normalizeTableDefaults(store.state.tableDefaults)
  const [resetting, setResetting] = useState(false)
  const reason = canEdit ? '' : 'Changing the design defaults needs “Table, chart and page defaults” (Admin → People & access → Role rights).'
  const save = (next: TableDefaults, detail: string) => store.update((draft) => {
    draft.tableDefaults = normalizeTableDefaults(next)
    draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: 'u-owner', action: 'Update', entity: 'DesignDefaults', entityId: 'design', detail: `${detail} — by ${by || 'someone'}`.slice(0, 2000) })
    return draft
  })
  const shown = sectionsFor('design', can)
  const [asked, setAsked] = useState(() => rememberedSection('design'))
  const chosen = pickSection(shown.map((section) => section.key), asked)
  const section = shown.find((entry) => entry.key === chosen), tab = designTabs.find((entry) => entry.key === chosen)
  const groups = designGroups.map((group) => ({ label: group.label, items: shown.filter((entry) => group.keys.some((key) => key === entry.key)).map((entry) => ({ key: entry.key, label: entry.label })) }))
  return <div className="design-page">
    <div className="design-actions"><GitSyncBar git={git} /><button type="button" className="ghost" disabled={!canEdit} title={reason || undefined} onClick={() => setResetting(true)}>Reset to the built-in defaults…</button></div>
    <WriteBlocked reason={reason} />
    <SectionIndex id="design" label="Design defaults" groups={groups} chosen={chosen} onChoose={(key) => { setAsked(key); saveSettingsSection('design', key) }}>
      {section?.scope && <div className="scope-line"><ScopeChip scope={section.scope} /></div>}
      {tab && <DesignTabView key={tab.key} tab={tab} current={current} canEdit={canEdit} reason={reason} onSave={save} />}
    </SectionIndex>
    {resetting && <Modal eyebrow="SETTINGS · DESIGN DEFAULTS" title="Reset every design default?" form={false} onClose={() => setResetting(false)}>
      <p>Every tab of Design defaults — tables, charts, pop-ups, drawers, KPI cards, filters, dates and numbers and the page layout — goes back to the built-in defaults <strong>for everyone</strong> (after Save to Git). Each person's own choices (per table, their own page layout) stay.</p>
      <div className="modal-actions"><button type="button" className="ghost" onClick={() => setResetting(false)}>Cancel</button><button type="button" className="danger-button" onClick={() => { save(tableDefaults, 'Reset to the built-in defaults'); setResetting(false) }}>Reset for everyone</button></div>
    </Modal>}
  </div>
}

function DesignTabView({ tab, current, canEdit, reason, onSave }: { tab: DesignTab; current: TableDefaults; canEdit: boolean; reason: string; onSave: (next: TableDefaults, detail: string) => void }) {
  const editor = tabEditors[tab.key]
  const [editing, setEditing] = useState(false)
  return <>
    {editor && <Panel className="admin-section" eyebrow="SHARED" title={tab.label} info="Saved for everyone (after Save to Git). A person's own choice and a page's view for everyone win over it (UI-STANDARDS §12)."
      action={<button type="button" className="ghost" disabled={!canEdit} title={reason || undefined} onClick={() => setEditing(true)}>Edit…</button>}>
      <SettingsSummary rows={editor.summary(current)} />
    </Panel>}
    {editor && <Panel className="admin-section" eyebrow="PREVIEW" title="How it looks" info="Drawn with the real building blocks and synthetic data, with the saved values. The Edit… pop-up shows it with the values you are choosing, before Save.">
      <DesignPreview defaults={current} parts={editor.preview} />
    </Panel>}
    <Panel className="admin-section design-rules-panel" eyebrow="FIXED RULES" title="Fixed rules" detail={editor ? 'The same for everyone, never a setting.' : 'Nothing here is a setting: these rules are the same for everyone.'}
      action={<button type="button" className="text-button" onClick={() => openDocs('UI-STANDARDS.md', slug(tab.heading))}>Read §{tab.heading.split('.')[0]} in Documentation →</button>}>
      <ul className="design-rules">{tab.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
    </Panel>
    {editing && editor && <EditTab tab={tab} editor={editor} current={current} onClose={() => setEditing(false)} onSave={(next, detail) => { onSave(next, detail); setEditing(false) }} />}
  </>
}

function EditTab({ tab, editor, current, onClose, onSave }: { tab: DesignTab; editor: TabEditor; current: TableDefaults; onClose: () => void; onSave: (next: TableDefaults, detail: string) => void }) {
  const [draft, setDraft] = useState<TableDefaults>(current)
  const set = (patch: Partial<TableDefaults>) => setDraft({ ...draft, ...patch })
  const changed = (Object.keys(draft) as (keyof TableDefaults)[]).filter((key) => JSON.stringify(draft[key]) !== JSON.stringify(current[key]))
  const invalid = editor.invalid?.(draft) ?? ''
  const blocked = invalid || (changed.length ? '' : 'Nothing is changed yet.')
  return <Modal eyebrow="SETTINGS · DESIGN DEFAULTS" title={editor.title} wide onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (!blocked) onSave(draft, `${tab.label}: ${changed.join(', ')}`) }}>
      {editor.fields(draft, set)}
      <DesignPreview defaults={normalizeTableDefaults(draft)} parts={editor.preview} />
      <p className="muted">Saved for everyone (after Save to Git).</p>
      <div className="modal-actions"><WriteBlocked reason={blocked} /><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={Boolean(blocked)}>Save</button></div>
    </form>
  </Modal>
}
