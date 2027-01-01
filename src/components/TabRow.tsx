import { useId, type ReactNode } from 'react'
import { moveTab } from '../tabKeys'

// UI-STANDARDS §7: a tab row the page itself controls (its choice is kept by the page): one tab in the Tab order, the
// arrow keys, Home and End. With children, they are the panel of the open tab.
export function TabRow<K extends string>({ label, tabs, current, onChoose, className = '', children }: { label: string; tabs: { key: K; label: ReactNode }[]; current: K; onChoose: (key: K) => void; className?: string; children?: ReactNode }) {
  const row = useId(), idOf = (key: K) => `${row}-tab-${key}`, panel = `${row}-panel`
  const keys = tabs.map((tab) => tab.key)
  return <>
    <div className={`overview-tabs ${className}`.trim()} role="tablist" aria-label={label}>{tabs.map((tab) => <button key={tab.key} id={idOf(tab.key)} type="button" role="tab" aria-selected={tab.key === current} aria-controls={children === undefined ? undefined : panel} tabIndex={tab.key === current ? 0 : -1} onKeyDown={(event) => moveTab(event, keys, tab.key, idOf, onChoose)} className={`backlog-tab ${tab.key === current ? 'backlog-tab-active' : ''}`} onClick={() => onChoose(tab.key)}>{tab.label}</button>)}</div>
    {children !== undefined && <div className="section-panel" role="tabpanel" id={panel} aria-labelledby={idOf(current)}>{children}</div>}
  </>
}
