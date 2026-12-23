import { useState } from 'react'
import type { ToolValidationsEnv } from '../useToolValidations'
import type { ToolValidationsFile } from '../toolValidations'
import { WriteBlocked } from './ui'

// The saving helpers of the Tool Validations dialogs: one save at a time with its error, the stamp of now, and the footer
// (Cancel, the main action; disabled with the reason, UI-STANDARDS §3, §4).
export function useSaving(env: ToolValidationsEnv, onClose: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (next: ToolValidationsFile, message: string, label: string) => {
    setBusy(true); setError('')
    try { await env.store.save(next, message, label); onClose() } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) } finally { setBusy(false) }
  }
  return { busy, error, setError, run }
}
export const stampNow = () => new Date().toISOString().slice(0, 19) + 'Z'
export const Actions = ({ busy, onCancel, label, why, danger = false }: { busy: boolean; onCancel: () => void; label: string; why?: string; danger?: boolean }) => <div className="modal-actions">{why && <WriteBlocked reason={why} />}<button type="button" className="ghost" disabled={busy} onClick={onCancel}>Cancel</button><button className={danger ? 'danger-button' : 'primary'} disabled={busy || Boolean(why)}>{busy ? 'Saving to Git…' : label}</button></div>

