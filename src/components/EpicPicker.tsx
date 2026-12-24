import { epicOptions, typedEpic, type EpicChoice } from '../epicChoices'
import { MultiSelect } from './MultiSelect'
import { SearchSelect } from './SearchSelect'

// UI-85 (UI-STANDARDS §3): the one Epic picker — one Epic (EpicSelect) or several (EpicsSelect), searchable, "#id title".

/** One Epic. clear: the line that chooses none. anyId: an ID typed that is not in the list is offered as such. */
export function EpicSelect({ label, epics, value, onChange, clear, anyId = false, disabled, title }: { label: string; epics: readonly EpicChoice[]; value?: number; onChange: (id?: number) => void; clear?: string; anyId?: boolean; disabled?: boolean; title?: string }) {
  const known = epicOptions(epics, value ? [value] : []), options = known.map(([key, text]) => ({ value: key, label: text }))
  return <SearchSelect label={label} listLabel={`${label}: Epics`} value={value ? String(value) : ''} options={[...(clear ? [{ value: '', label: clear }] : []), ...options]} disabled={disabled} title={title}
    placeholder={epics.length || anyId ? 'Search the Epics…' : 'Load the QMS-0025 board to list its Epics'} empty="No Epic matches" onChange={(key) => onChange(Number(key) || undefined)}
    extra={anyId ? (typed) => { const found = typedEpic(typed, known); return found && { value: found[0], label: found[1] } } : undefined} />
}

/** Several Epics. emptyLabel: what none chosen means. */
export function EpicsSelect({ label, epics, value, onChange, emptyLabel, disabled, title }: { label: string; epics: readonly EpicChoice[]; value: readonly number[]; onChange: (ids: number[]) => void; emptyLabel: string; disabled?: boolean; title?: string }) {
  return <MultiSelect label={label} search selectAll={false} emptyLabel={emptyLabel} options={epicOptions(epics, value)} value={value.map(String)} onChange={(keys) => onChange(keys.map(Number))} disabled={disabled} title={title} />
}
