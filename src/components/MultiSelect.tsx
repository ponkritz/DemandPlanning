import { useEffect, useId, useRef, useState } from 'react'
import { isActivePerson } from '../activePeople'
import { RequiredMark } from './ui'

// A filter that takes any number of values: a button showing the choice ("All", one value, or "3 selected") that opens
// a list of checkboxes. Nothing ticked = all.
// emptyLabel: what nothing ticked means (default "All"); disabled/title: a control the viewer may not change, with why.
// search (PGB-18): a box at the top of the list filters the options as you type; disabledReason: an option that cannot
// be ticked, shown greyed with why (a ticked one can still be unticked); selectAll: false hides "Select every one".
// inlineLabel (UI-40): the label inside the button, before the choice ("Status: All"), for a toolbar on one line.
// required (UIS §3): the red * after the label — the caller checks the choice.
// people (NAV-116): the options are people: active ones only, and those already ticked.
// The list is a named group of checkboxes, so a screen reader reads each one with its state.
export function MultiSelect({ label, options: all, people = false, value, onChange, emptyLabel = 'All', disabled = false, title, search = false, disabledReason, selectAll = true, inlineLabel = false, required = false }: { label: string; options: [string, string][]; people?: boolean; value: string[]; onChange: (value: string[]) => void; emptyLabel?: string; disabled?: boolean; title?: string; search?: boolean; disabledReason?: (key: string) => string; selectAll?: boolean; inlineLabel?: boolean; required?: boolean }) {
  const options = people ? all.filter(([key, name]) => value.includes(key) || isActivePerson(name)) : all
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const listId = useId()
  useEffect(() => {
    if (!open) return
    // KB-91: in the capture phase, so a click elsewhere inside a pop-up (whose box stops the click from bubbling to the
    // page) still closes the list; Escape closes the list (not the pop-up) and gives the focus back to its button.
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) { if (event.key === 'Escape') { setOpen(false); button.current?.focus() } }
      else if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('click', close, true); document.addEventListener('keydown', close)
    return () => { document.removeEventListener('click', close, true); document.removeEventListener('keydown', close) }
  }, [open])
  // A chosen value that is not (or not yet) an option still filters: it is counted, listed and kept until it is unticked.
  const missing: [string, string][] = value.filter((entry) => !options.some(([key]) => key === entry)).map((entry) => [entry, `${entry} (not in the list)`])
  const chosen = value, listed = missing.length ? [...options, ...missing] : options
  const summary = !chosen.length ? emptyLabel : chosen.length === 1 ? listed.find(([key]) => key === chosen[0])?.[1] ?? chosen[0] : `${chosen.length} selected`
  const toggle = (key: string) => onChange(chosen.includes(key) ? chosen.filter((entry) => entry !== key) : [...chosen, key])
  return <div className={inlineLabel ? 'multi-select multi-select-inline' : 'multi-select'} ref={box} data-filter-active={chosen.length > 0 ? 'true' : undefined}>
    {!inlineLabel && <span className="multi-label">{label}{required && <RequiredMark />}</span>}
    <button ref={button} type="button" className="multi-button" aria-expanded={open} aria-controls={open ? listId : undefined} aria-label={`${label}: ${summary}`} disabled={disabled} title={title} onClick={() => setOpen(!open)}><span>{inlineLabel && <span className="multi-inline-label">{label}: </span>}{summary}</span><span aria-hidden="true">▾</span></button>
    {open && <div id={listId} className="multi-list" role="group" aria-label={label}>
      {search && <input type="search" className="multi-search" aria-label={`Filter ${label}`} placeholder="Type to filter" autoFocus value={typed} onChange={(event) => setTyped(event.target.value)} />}
      <div className="multi-actions"><button type="button" className="text-button" onClick={() => onChange([])}>{emptyLabel}</button>{selectAll && options.length > 1 && <button type="button" className="text-button" onClick={() => onChange(options.map(([key]) => key))}>Select every one</button>}</div>
      {(() => {
        const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean)
        const shown = listed.filter(([, text]) => words.every((word) => text.toLowerCase().includes(word)))
        return shown.length ? shown.map(([key, text]) => { const reason = chosen.includes(key) ? '' : disabledReason?.(key) ?? ''; return <label key={key} className={`multi-option${reason ? ' multi-option-disabled' : ''}`} title={reason || undefined}><input type="checkbox" checked={chosen.includes(key)} disabled={Boolean(reason)} onChange={() => toggle(key)} />{text}{reason && <small className="muted"> — {reason}</small>}</label> }) : <span className="muted">{options.length ? 'Nothing matches.' : 'Nothing to choose'}</span>
      })()}
    </div>}
  </div>
}
