import { useId, useState, type ReactNode } from 'react'
import { moveTab } from '../tabKeys'

// Release pages (QV-47, UI-STANDARDS §7 and §10): the Releases table and the source data — the raw query output or
// the imported rows — are two tabs of the page, "Releases | Source data (n)", not one long page with the raw rows at
// the bottom. The Releases tab opens first; the choice is kept per page in this browser tab.
// TVL-08: a page may add tabs of its own after the main one; a page without source data leaves its tab out.
// TVL-14: a page may name its main tab's key and choose which tab a remembered key opens (open) — the Tool Validations
// page opens its Expiry list and maps the tabs it had before.
// TVL-52, TVL-53, TVL-58: a tab's body may nest a second ResultTabs row (a source's Table | Source) — then `label` names it (the page's own
// row keeps "Result").
// CMR-06: after — tabs after Source data (Content / Model Releases: Releases | Source data (n) | Windchill documents (n)).
const storageKey = 'demand-planning-result-tab-v1'
export interface ExtraTab { key: string; label: string; node: ReactNode }
export function remembered(id: string): string { try { const value = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}')[id]; return typeof value === 'string' ? value : '' } catch { return '' } }
export function remember(id: string, tab: string) { try { const all = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}'); sessionStorage.setItem(storageKey, JSON.stringify({ ...all, [id]: tab })) } catch { /* this visit only */ } }
const firstKnown = (chosen: string, keys: string[]) => keys.includes(chosen) ? chosen : keys[0]

export function ResultTabs({ id, main, raw, mainKey = 'main', mainLabel = 'Releases', rawLabel = 'Source data', rawCount, extra = [], after = [], open = firstKnown, label = 'Result' }: { id: string; label?: string; main: ReactNode; raw?: ReactNode; mainKey?: string; mainLabel?: string; rawLabel?: string; rawCount?: number; extra?: ExtraTab[]; after?: ExtraTab[]; open?: (chosen: string, keys: string[]) => string }) {
  const [chosen, setTab] = useState<string>(() => remembered(id))
  const keys = [mainKey, ...extra.map((tab) => tab.key), ...(raw !== undefined ? ['raw'] : []), ...after.map((tab) => tab.key)]
  const tab = open(chosen, keys)
  const row = useId(), tabOf = (key: string) => `${row}-tab-${key}`, panel = `${row}-panel`
  const choose = (next: string) => { setTab(next); remember(id, next) }
  const button = (key: string, label: string) => <button key={key} id={tabOf(key)} type="button" role="tab" aria-selected={tab === key} aria-controls={panel} tabIndex={tab === key ? 0 : -1} onKeyDown={(event) => moveTab(event, keys, key, tabOf, choose)} className={`backlog-tab ${tab === key ? 'backlog-tab-active' : ''}`} onClick={() => choose(key)}>{label}</button>
  return <>
    <div className="overview-tabs result-tabs" role="tablist" aria-label={label}>
      {button(mainKey, mainLabel)}
      {extra.map((entry) => button(entry.key, entry.label))}
      {raw !== undefined && button('raw', `${rawLabel}${rawCount != null ? ` (${rawCount})` : ''}`)}
      {after.map((entry) => button(entry.key, entry.label))}
    </div>
    <div role="tabpanel" id={panel} aria-labelledby={tabOf(tab)}>{tab === mainKey ? main : tab === 'raw' ? raw : [...extra, ...after].find((entry) => entry.key === tab)?.node}</div>
  </>
}
