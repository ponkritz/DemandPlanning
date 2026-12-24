import { useState, type ReactNode } from 'react'

// UI-63 (UI-STANDARDS §7): the sections of a page with more than 7, as an index on the left instead of a tab row — the
// items in groups, a filter box on top. Up to 20 items every group is open, above 20 only the group of the item shown;
// the groups the person opened or closed are remembered per page in this browser.
export interface IndexGroup { label: string; items: { key: string; label: string }[] }
const storageKey = 'demand-planning-section-index-v1'
const openAll = 20
type Choices = Record<string, boolean>
const readAll = (): Record<string, Choices> => { try { const raw = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as unknown; return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, Choices> : {} } catch { return {} } }

export function SectionIndex({ id, label, groups, chosen, onChoose, children }: { id: string; label: string; groups: IndexGroup[]; chosen: string; onChoose: (key: string) => void; children: ReactNode }) {
  const [query, setQuery] = useState('')
  const [choices, setChoices] = useState<Choices>(() => readAll()[id] ?? {})
  // The groups used in this visit stay open, so the list does not jump when an item of another group is chosen.
  const [visited, setVisited] = useState<string[]>([])
  const choose = (key: string) => { const from = groups.find((group) => group.items.some((item) => item.key === chosen)); if (from) setVisited((now) => now.includes(from.label) ? now : [...now, from.label]); onChoose(key) }
  const total = groups.reduce((sum, group) => sum + group.items.length, 0)
  const text = query.trim().toLowerCase()
  const shown = groups.map((group) => ({ ...group, holds: group.items.some((item) => item.key === chosen), items: !text || group.label.toLowerCase().includes(text) ? group.items : group.items.filter((item) => item.label.toLowerCase().includes(text)) })).filter((group) => group.items.length)
  const isOpen = (group: { label: string; holds: boolean }) => Boolean(text) || (choices[group.label] ?? (total <= openAll || group.holds || visited.includes(group.label)))
  const toggle = (group: { label: string; holds: boolean }) => {
    const next = { ...choices, [group.label]: !isOpen(group) }
    setChoices(next)
    try { localStorage.setItem(storageKey, JSON.stringify({ ...readAll(), [id]: next })) } catch { /* this visit only */ }
  }
  return <div className="section-index-layout">
    <nav className="section-index" aria-label={label}>
      <input type="search" className="search" aria-label={`Filter ${label}`} placeholder="Filter…" value={query} onChange={(event) => setQuery(event.target.value)} />
      {shown.map((group) => { const open = isOpen(group); return <div key={group.label} className="section-index-section">
        <button type="button" className="section-index-group" aria-expanded={open} disabled={Boolean(text)} onClick={() => toggle(group)}><span aria-hidden="true">{open ? '▾' : '▸'}</span>{group.label}</button>
        {open && <ul>{group.items.map((item) => <li key={item.key}><button type="button" className="section-index-item" aria-current={item.key === chosen ? 'page' : undefined} onClick={() => choose(item.key)}>{item.label}</button></li>)}</ul>}
      </div> })}
      {!shown.length && <p className="muted" role="status">Nothing matches “{query.trim()}”.</p>}
    </nav>
    <div className="section-index-content">{children}</div>
  </div>
}
