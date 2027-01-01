import type { ReactNode } from 'react'
import type { LinkPage } from '../broadcasts'
import { SearchSelect } from './SearchSelect'

// NAV-109, NAV-110, NAV-112: an ordered list of pages — the cards of Home or the pins of the menu — with ↑ ↓ ✕ and a field that adds
// one. Used per role (RoleHomePanel) and by a person for their own Home (HomeCardsDialog).
export const sizeOf = (index: number) => index === 0 ? 'Large' : index < 3 ? 'Medium' : 'Small'
export const sameOrder = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((entry, index) => entry === b[index])

export function PageOrder({ title, one, tag, max, value, onChange, pages, nameOf, opens, help, action }: { title: string; one: string; tag?: (index: number) => string; max: number; value: string[]; onChange: (value: string[]) => void; pages: LinkPage[]; nameOf: (key: string) => string; opens: (key: string) => boolean; help: string; action?: ReactNode }) {
  const move = (at: number, by: -1 | 1) => { const next = [...value]; [next[at], next[at + by]] = [next[at + by], next[at]]; onChange(next) }
  return <fieldset className="role-pages"><legend>{title}</legend>
    <small className="muted">{help}</small>
    {value.length ? <ol>{value.map((key, index) => { const name = nameOf(key); return <li key={key}>
      <span>{name}{tag && <small className="muted"> · {tag(index)}</small>}{!opens(key) && <><br /><small className="muted">This role may not open it, so it is not shown.</small></>}</span>
      <span className="button-row nowrap"><button type="button" className="ghost" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button><button type="button" className="ghost" aria-label={`Move ${name} down`} disabled={index === value.length - 1} onClick={() => move(index, 1)}>↓</button><button type="button" className="ghost" aria-label={`Remove ${name}`} onClick={() => onChange(value.filter((entry) => entry !== key))}>✕</button></span>
    </li> })}</ol> : <small className="muted">None.</small>}
    {value.length < max ? <SearchSelect key={value.join()} value="" label={`Add a ${one}`} placeholder={`＋ Add a ${one}…`} options={pages.filter((page) => !value.includes(page.key)).map((page) => ({ value: page.key, label: page.label, hint: page.group, ...(opens(page.key) ? {} : { detail: 'This role may not open it' }) }))} onChange={(key) => { if (key) onChange([...value, key]) }} /> : <small className="muted">At most {max}. Remove one to add another.</small>}
    {action}
  </fieldset>
}
