import { useId, useState, type ReactNode } from 'react'
import { askConfirm } from '../confirm'
import { leaveAsks, leaveDiscard, leaveEyebrow, leaveGuardSnapshot, leaveQuestion, leaveTitle } from '../leaveGuard'
import { moveTab } from '../tabKeys'
import { ScopeChip, type Scope } from './ScopeChip'
import { pickSection, rememberedSection, saveSettingsSection, type SettingsTab, type SubSectionsKey } from '../settingsTabs'

// A Settings page's sections, one at a time (SET-14): a row of section buttons and the chosen section. A page with one
// section shows it without the row. The section shown last on each page is remembered in this browser (a remembered
// section that has moved opens where it lives now, SET-28). remember={false}: not remembered (a page's ⚙ settings
// pop-up, SET-32, opens on its first tab and leaves the Admin pages' choice alone); label: the tab list's name.
// SET-43: a section with sub-sections nests a second SectionTabs (page 'page:section', remembered apart) as its node.
export type Section = { key: string; label: string; node: ReactNode; scope?: Scope }
export function SectionTabs({ page, sections, chosen, onChoose, remember = true, label = 'Sections' }: { page: SettingsTab | SubSectionsKey; sections: Section[]; chosen?: string; onChoose?: (key: string) => void; remember?: boolean; label?: string }) {
  const [own, setOwn] = useState(() => remember ? rememberedSection(page) : undefined)
  const current = pickSection(sections.map((section) => section.key), chosen ?? own)
  const open = (key: string) => { setOwn(key); if (remember) saveSettingsSection(page, key); onChoose?.(key) }
  // CAP-152: unsaved leave days in this tab ask first. A guard without a name is the one of Time Writing, behind a pop-up.
  const choose = (key: string) => {
    const guard = leaveGuardSnapshot()
    if (key === current || !guard?.where || !leaveAsks(guard)) return open(key)
    void askConfirm({ eyebrow: leaveEyebrow(guard.monthLabel, guard.where), title: leaveTitle(guard.where), body: leaveQuestion(guard.count, guard.monthLabel, 'tab', guard.where), action: leaveDiscard, danger: true }).then((yes) => { if (yes) open(key) })
  }
  const row = useId(), tabOf = (key: string) => `${row}-tab-${key}`, panel = `${row}-panel`
  const shown = sections.find((section) => section.key === current)
  const body = <>{shown?.scope && <div className="scope-line"><ScopeChip scope={shown.scope} /></div>}{shown?.node}</>
  return <>
    {sections.length > 1 && <div className="overview-tabs settings-sections" role="tablist" aria-label={label}>{sections.map((section) => <button key={section.key} id={tabOf(section.key)} type="button" role="tab" aria-selected={section.key === current} aria-controls={panel} tabIndex={section.key === current ? 0 : -1} onKeyDown={(event) => moveTab(event, sections.map((entry) => entry.key), section.key, tabOf, choose)} className={`backlog-tab${section.key === current ? ' backlog-tab-active' : ''}`} onClick={() => choose(section.key)}>{section.label}</button>)}</div>}
    {sections.length > 1 ? <div className="section-panel" role="tabpanel" id={panel} aria-labelledby={shown && tabOf(shown.key)}>{body}</div> : body}
  </>
}
