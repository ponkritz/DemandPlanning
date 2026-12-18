import { Suspense, useEffect, useRef, type ReactNode } from 'react'
import { Modal, Notice } from './ui'
import { ScopeChip } from './ScopeChip'
import { pageSettingsLabel, settingsEyebrow, type SettingDef, type SettingId } from '../pageSettings'

// SET-46…SET-54: targeted settings — the ⚙ buttons of a page and the pop-up they open. The app decides who sees which
// (pageSettings.ts: a right that changes the setting; in View as the viewed rights) and gives the buttons to the page
// through SettingsGearContext (usePageSettingsGear.ts). Every ⚙ that opens settings carries the class `settings-gear`
// (SET-54: drawn in orange, the settings-icon tokens).

// The item ⚙ (UI-STANDARDS §6 "Setting of an item"): right after the label of a tile or the title of a panel whose value
// depends on a shared setting; named "Change <setting>"; opens SettingsDialog with only that setting.
export function SettingGear({ label, onOpen }: { label: string; onOpen: () => void }) {
  // The ⚙ glyph is drawn by CSS (.setting-gear::before), so the text of the tile or title it follows stays exactly its
  // label — for assistive technology (the button has its own name), for copied text and for tests that read the tile.
  return <button type="button" className="ghost settings-gear setting-gear" aria-label={label} title={label} onClick={onOpen} />
}

// The page ⚙ (UI-STANDARDS §6 "Settings of a page"): last in the page actions, named "Settings for <page>".
export function PageSettingsButton({ pageName, onOpen }: { pageName: string; onOpen: () => void }) {
  const label = pageSettingsLabel(pageName)
  return <button type="button" className="ghost settings-gear pir-setup-gear page-settings-gear" aria-label={label} title={label} onClick={onOpen}><span aria-hidden="true">⚙</span></button>
}

export interface SettingRow { setting: SettingDef; title: string; value: string; where: string }

// The pop-up (UI-STANDARDS §4). list = the page ⚙: titled "Settings for <page>", it lists the page's settings (name,
// current value, where it counts); choosing one shows that setting's editor in the same pop-up, with "← All settings for
// <page>" back to the list. Without list = an item ⚙: titled with the setting, only that setting. The editor (children)
// is the one Admin uses (AdminPage `only`); it comes with the scope chip, the "Also used by" line and Open in Admin →.
// Escape, × and Close close it and the focus goes back to the ⚙ (Modal). ownActions: the editor has its own
// Cancel / Save footer (a form), so no second footer with Close is shown.
export function SettingsDialog({ pageName, list, shown, title, alsoUsed, readOnly, ownActions, onChoose, onOpenAdmin, onClose, children }: {
  pageName: string; list?: SettingRow[]; shown: SettingDef | null; title: string; alsoUsed: string; readOnly: string; ownActions: boolean
  onChoose: (id: SettingId | null) => void; onOpenAdmin: () => void; onClose: () => void; children: ReactNode
}) {
  const back = useRef<HTMLButtonElement>(null), table = useRef<HTMLTableElement>(null), last = useRef<SettingId | null>(null)
  // Keyboard: after a choice the focus is on "← All settings"; back in the list, on the row that was opened.
  useEffect(() => {
    if (!list) return
    if (shown) { last.current = shown.id; back.current?.focus() }
    else if (last.current) table.current?.querySelector<HTMLElement>(`[data-setting="${last.current}"]`)?.focus()
  }, [shown, list])
  // UI-48: guard={false} — the editors shown here are the Admin panels, which keep their own changes (saved as they are
  // made, or in their own Edit… pop-up with its own question), so closing this pop-up loses nothing.
  return <Modal title={list ? pageSettingsLabel(pageName) : title} eyebrow={settingsEyebrow(pageName)} wide={Boolean(list) || Boolean(shown?.wide)} guard={false} onClose={onClose}>
    {readOnly && <Notice tone="warning" className="setting-read-only">{readOnly}</Notice>}
    {list && !shown && <>
      <p className="muted page-settings-intro">The shared settings used on this page that your role may change. Each opens here with the same editor as Admin, is saved the same way and applies to everyone.</p>
      <div className="azure-table"><table ref={table} className="settings-list" aria-label={pageSettingsLabel(pageName)}><thead><tr><th>Setting</th><th>Now</th><th>Where it counts on this page</th></tr></thead><tbody>
        {list.map((entry) => <tr key={entry.setting.id}><td><button type="button" className="text-button" data-setting={entry.setting.id} onClick={() => onChoose(entry.setting.id)}>{entry.title}</button></td><td>{entry.value || '—'}</td><td>{entry.where}</td></tr>)}
      </tbody></table></div>
    </>}
    {shown && <>
      {list && <p className="setting-back"><button ref={back} type="button" className="text-button" onClick={() => onChoose(null)}>← All settings for {pageName}</button></p>}
      <div className="setting-head">
        <div>{list && <h3>{title}</h3>}<p className="muted"><ScopeChip scope={shown.scope} />{alsoUsed && <> {alsoUsed}</>}</p></div>
        <button type="button" className="text-button" onClick={onOpenAdmin}>Open in Admin →</button>
      </div>
      <div className="page-settings-body"><Suspense fallback={<p className="muted page-settings-loading" role="status">Loading the setting…</p>}>{children}</Suspense></div>
    </>}
    {!(shown && ownActions) && <div className="modal-actions"><button type="button" className="ghost" onClick={onClose}>Close</button></div>}
  </Modal>
}
