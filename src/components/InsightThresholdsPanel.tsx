import { useState } from 'react'
import { Notice, Panel } from './ui'
import { defaultInsightThresholds, thresholdFields, thresholdsOf, type InsightThresholds, type ThresholdKey } from '../insightThresholds'
import { mergeThresholdGroups, thresholdFieldsOf, thresholdProblems, thresholdSave } from '../settingSaves'
import type { CapacitySettings } from '../capacity'

// CAP-47: Admin → Capacity & time → Thresholds. The limits behind the Team overview insights, changed by
// roles that manage shared settings, shared in Git and audited.
// SET-47: `groups` — the thresholds of these insights only (the item ⚙ of a Team overview insight): only they are
// shown and edited, and a save keeps every other threshold as saved; "Use built-in values" fills only them.
export function InsightThresholdsPanel({ settings, canEdit, onSave, groups }: { settings: CapacitySettings; canEdit: boolean; onSave: (thresholds: InsightThresholds | undefined, detail: string) => void; groups?: string[] }) {
  const saved = thresholdsOf(settings)
  const fields = thresholdFieldsOf(groups)
  const name = groups ? `Insight thresholds: ${groups.join(' and ')}` : 'Insight thresholds'
  const [draft, setDraft] = useState<Partial<Record<ThresholdKey, string>> | null>(null)
  const [message, setMessage] = useState('')
  const merged = draft ? mergeThresholdGroups(saved, groups, Object.fromEntries(fields.map(({ key }) => [key, (draft[key] ?? '').trim() === '' ? NaN : Number(draft[key])]))) : null
  const problems = merged ? thresholdProblems(merged, groups) : { wrong: [], amberAboveGreen: false }
  const wrong = fields.filter(({ key }) => problems.wrong.includes(key))
  const start = (from: InsightThresholds) => setDraft(Object.fromEntries(fields.map(({ key }) => [key, String(from[key])])))
  return <Panel eyebrow="CAPACITY" title={name} info={groups ? 'The limits this Team overview insight uses. The other insights keep their thresholds (Admin → Capacity & time → Thresholds). Saved with the planning data in Git; every change is in the audit log.' : 'The limits the Team overview insights use: month-end forecast, plan accuracy, stream momentum, resilience, unusual months, plan health, persistent overload and concentration. The Overloaded and Has capacity bands are under Capacity and absence. Saved with the planning data in Git; every change is in the audit log.'}>
    <div className="azure-table"><table aria-label={name}><thead><tr><th>Insight</th><th>Threshold</th><th className="num">Value</th></tr></thead><tbody>
      {fields.map((field, index) => {
        // Each insight is named once, on its first threshold; the built-in value shows only where it differs (or while editing).
        const first = index === 0 || fields[index - 1].group !== field.group
        const span = thresholdFields.filter((entry) => entry.group === field.group).length
        const builtIn = defaultInsightThresholds[field.key], changed = saved[field.key] !== builtIn
        return <tr key={field.key}>{first && <td rowSpan={span}><strong>{field.group}</strong></td>}<td>{field.label}<small>{field.min}–{field.max} {field.unit}</small></td>
          <td className="num">{draft ? <input aria-label={`${field.group}: ${field.label}`} type="number" min={field.min} max={field.max} step={field.unit === 'months' ? 1 : 0.5} value={draft[field.key] ?? ''} onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} /> : `${saved[field.key]} ${field.unit}`}
            {(draft || changed) && <small className="muted">built-in {builtIn} {field.unit}</small>}</td></tr>
      })}
    </tbody></table></div>
    {!draft && (canEdit ? <div className="button-row"><button type="button" className="ghost" onClick={() => { setMessage(''); start(saved) }}>Edit insight thresholds</button></div> : <p className="muted">Changed by roles that manage shared settings.</p>)}
    {draft && merged && <>
      {wrong.length > 0 && <p className="warning-text">Out of range: {wrong.map((field) => `${field.group} — ${field.label}`).join('; ')}.</p>}
      {problems.amberAboveGreen && <p className="warning-text">Plan health: amber must be below green.</p>}
      <div className="button-row">
        <button type="button" className="primary" disabled={wrong.length > 0 || problems.amberAboveGreen} onClick={() => { const { stored, detail } = thresholdSave(merged, groups); onSave(stored, detail); setDraft(null); setMessage('Insight thresholds saved here. Save to Git so everyone gets them.') }}>Save insight thresholds</button>
        <button type="button" className="ghost" onClick={() => start(defaultInsightThresholds)}>Use built-in values</button>
        <button type="button" className="ghost" onClick={() => setDraft(null)}>Cancel</button>
      </div>
    </>}
    {message && <Notice tone="success">{message}</Notice>}
  </Panel>
}
