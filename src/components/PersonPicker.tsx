import { useId, useState } from 'react'
import { isActivePerson } from '../activePeople'

// A person list you can type into: clicking shows the whole list (with "me" first), typing narrows it, and a click,
// Enter or the arrow keys pick a name. Enter never submits the form around it while the list is open. Empty value = me. disabled: shown but not changeable (the caller shows why).
// Active people only (NAV-116); the one already chosen stays listed.
// required (UIS §3): aria-required, for a field whose label carries the red *.
export function PersonPicker({ value, people: everyone, onChange, meLabel, label, disabled = false, title, required = false }: { value: string; people: string[]; onChange: (name: string) => void; meLabel: string; label: string; disabled?: boolean; title?: string; required?: boolean }) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const text = query.trim().toLowerCase(), people = open ? everyone.filter((person) => person === value || isActivePerson(person)) : []
  const options = text ? people.filter((person) => person.toLowerCase().includes(text)) : ['', ...people]
  const choose = (name: string) => { onChange(name); setOpen(false); setQuery('') }
  const show = (index: number) => setActive(Math.max(0, Math.min(options.length - 1, index)))
  function keyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) setOpen(true); else show(active + 1) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); show(active - 1) }
    else if (event.key === 'Enter' && open) { event.preventDefault(); if (options.length) choose(options[active]) }
    else if (event.key === 'Escape') { setOpen(false); setQuery('') }
  }
  return <span className="person-picker">
    <input type="text" role="combobox" aria-label={label} aria-required={required || undefined} aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={open && options.length ? `${listId}-${active}` : undefined}
      value={open ? query : value} placeholder={open ? value || 'Type to search…' : meLabel} disabled={disabled} title={title}
      onFocus={() => { setOpen(true); setQuery(''); setActive(0) }} onClick={() => { if (!open) { setOpen(true); setQuery(''); setActive(0) } }} onBlur={() => { setOpen(false); setQuery('') }}
      onChange={(event) => { setQuery(event.target.value); setOpen(true); setActive(0) }} onKeyDown={keyDown} />
    {open && <ul id={listId} role="listbox" className="person-options">
      {options.length ? options.map((name, index) => <li key={name || 'me'} id={`${listId}-${index}`} role="option" aria-selected={name === value} className={index === active ? 'active' : ''} onMouseDown={(event) => { event.preventDefault(); choose(name) }} onMouseEnter={() => setActive(index)}>{name || meLabel}</li>)
        : <li className="muted" role="option" aria-selected={false} aria-disabled>No one matches “{query}”</li>}
    </ul>}
  </span>
}
