import { useId, useRef, useState } from 'react'

// A drop-down list you can type into (ACT-04): clicking shows every option, typing narrows them (by label and hint),
// and a click, Enter or the arrow keys pick one. Escape closes it and keeps the choice.
// own (RSK-03, "or type your own"): the field is a text line whose text is the value, whether or not it is an option —
// the options are suggestions. Focus, a click or ↓ opens the list with all of them; typing narrows it to those that
// hold every word typed; ↑ ↓ move, Enter or a click puts the option's value in the field; Escape closes the list and
// keeps what is typed; Tab leaves with what is typed. The list always ends with the `own` line ("Other — type your
// own"), which closes the list and leaves the field for typing. listLabel names the list for screen readers.
// detail (RCF-19): a second line under the option, in smaller muted text (a dropdown value's Examples); typing also
// finds it. describedBy: the ids of the texts under the field (its Examples, its count) for screen readers.
// extra (UI-85): an option made from what is typed, after those that match (an Epic ID that is not in the loaded data).
export interface SearchOption { value: string; label: string; hint?: string; detail?: string }
export function SearchSelect({ value, options, onChange, label, placeholder, empty = 'Nothing matches', own, listLabel, maxLength, required, describedBy, disabled, title, extra }: { value: string; options: SearchOption[]; onChange: (value: string) => void; label: string; placeholder: string; empty?: string; own?: string; listLabel?: string; maxLength?: number; required?: boolean; describedBy?: string; disabled?: boolean; title?: string; extra?: (typed: string) => SearchOption | undefined }) {
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  // own: -1 = no line is marked, so Enter keeps what is typed; narrowed = the person typed since the list opened.
  const [active, setActive] = useState(0)
  const [narrowed, setNarrowed] = useState(false)
  const free = own !== undefined
  const text = (free ? (narrowed ? value : '') : query).trim().toLowerCase()
  const words = text.split(/\s+/).filter(Boolean)
  const holds = (option: SearchOption) => { const all = `${option.label} ${option.hint ?? ''} ${option.detail ?? ''}`.toLowerCase(); return free ? words.every((word) => all.includes(word)) : all.includes(text) }
  const typedOption = text ? extra?.(text) : undefined
  const matches = text ? options.filter(holds) : options
  const shown = typedOption ? [...matches, typedOption] : matches
  const chosen = options.find((option) => option.value === value)
  const choose = (next: string) => { onChange(next); setOpen(false); setQuery('') }
  // A value that is no longer offered stays visible, never an empty box.
  const chosenLabel = chosen?.label ?? (value ? `${value} (not available)` : '')
  // own: the lines are the suggestions and, last, the `own` line.
  const lines = shown.length + (free ? 1 : 0)
  const show = (index: number) => setActive(Math.max(free ? -1 : 0, Math.min(lines - 1, index)))
  const start = () => { setOpen(true); setQuery(''); setNarrowed(false); setActive(free ? -1 : 0) }
  const pick = (index: number) => { if (index < shown.length) choose(shown[index].value); else { setOpen(false); input.current?.focus() } }
  function keyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') { event.preventDefault(); if (!open) start(); else show(active + 1) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); show(active - 1) }
    else if (event.key === 'Enter' && open && free) { event.preventDefault(); if (active >= 0) pick(active); else setOpen(false) }
    else if (event.key === 'Enter' && open && shown.length) { event.preventDefault(); choose(shown[Math.min(active, shown.length - 1)].value) }
    // own: Escape closes the list only (a second Escape acts on the pop-up around the field).
    else if (event.key === 'Escape') { if (free && open) event.preventDefault(); setOpen(false); setQuery('') }
  }
  const marked = open && active >= 0 && active < lines ? `${listId}-${active}` : undefined
  return <span className="person-picker search-select">
    <input ref={input} type="text" role="combobox" aria-label={label} aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-describedby={describedBy || undefined} aria-activedescendant={free ? marked : open && shown.length ? `${listId}-${active}` : undefined}
      value={free ? value : open ? query : chosenLabel} placeholder={free ? placeholder : open ? chosenLabel || 'Type to search…' : placeholder} maxLength={maxLength} required={required} disabled={disabled} title={title}
      onFocus={start} onClick={() => { if (!open) start() }} onBlur={() => { setOpen(false); setQuery('') }}
      onChange={(event) => { if (free) { onChange(event.target.value); setNarrowed(true); setActive(-1) } else { setQuery(event.target.value); setActive(0) } setOpen(true) }} onKeyDown={keyDown} />
    <span className="search-select-caret" aria-hidden="true">▾</span>
    {open && <ul id={listId} role="listbox" aria-label={listLabel ?? label} className="person-options">
      {shown.length ? shown.map((option, index) => <li key={option.value} id={`${listId}-${index}`} role="option" aria-selected={option.value === value} className={index === active ? 'active' : ''} onMouseDown={(event) => { event.preventDefault(); choose(option.value) }} onMouseEnter={() => setActive(index)}>{option.label}{option.hint ? <small>{option.hint}</small> : null}{option.detail ? <small className="search-select-detail">{option.detail}</small> : null}</li>)
        : !free && <li className="muted" role="option" aria-selected={false} aria-disabled>{text ? `${empty} “${query}”` : empty}</li>}
      {free && <li id={`${listId}-${shown.length}`} role="option" aria-selected={false} className={`search-select-own${active === shown.length ? ' active' : ''}`} onMouseDown={(event) => { event.preventDefault(); pick(shown.length) }} onMouseEnter={() => setActive(shown.length)}>{own}</li>}
    </ul>}
  </span>
}
