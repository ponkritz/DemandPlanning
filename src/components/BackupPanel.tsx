import { useState } from 'react'
import { Notice, Panel, Pill } from './ui'
import { exportStateJson } from '../download'
import { replacedCapacityValues, replacedText } from '../capacity'
import type { AppState } from '../domain'
import type { useAppStore } from '../store'
import { validateBackup } from '../browserState'
import { planningData } from '../gitStorage'
import { changedParts, partLabels } from '../planningSplit'

// STO-06…STO-08: Admin → Data & history → Backup and restore — the app data of this browser as a JSON file, and back.
// It was on the page Snapshots, which is retired (NAV-100).
export function BackupPanel({ store }: { store: ReturnType<typeof useAppStore> }) {
  const [backup, setBackup] = useState<AppState | null>(null)
  const [backupName, setBackupName] = useState('')
  const [restoreMessage, setRestoreMessage] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  async function inspectBackup(file?: File) {
    setBackup(null); setConfirmed(false); setRestoreMessage('')
    if (!file) return
    try {
      if (file.size > 200 * 1024 * 1024) throw new Error('Backup exceeds the 200 MB restore limit.')
      setBackup(validateBackup(JSON.parse(await file.text()))); setBackupName(file.name)
    } catch (error) { setRestoreMessage(error instanceof Error ? error.message : 'Unable to read backup.') }
  }
  // SET-81: the capacity values of the backup that are not valid.
  const replaced = replacedCapacityValues(backup?.capacitySettings)
  // STO-12: the shared parts the backup changes, named before it is restored.
  const shared = backup ? partLabels(changedParts(planningData(backup), planningData(store.state), () => true).allowed) : []
  function restore() {
    if (!backup || !confirmed) return
    try { store.restoreBackup(backup); setBackup(null); setConfirmed(false); setRestoreMessage('Backup loaded into the app. Wait for the browser save confirmation below before closing.') }
    catch (error) { setRestoreMessage(error instanceof Error ? error.message : 'Unable to restore backup.') }
  }
  return <Panel className="connection-panel" eyebrow="THIS COMPUTER" title="Backup and restore" info="IndexedDB stores the app data in this browser. This is not team-shared storage. PATs are excluded from JSON backups." action={<Pill tone={store.cache.status === 'saved' ? 'open' : store.cache.status === 'error' ? 'danger' : 'neutral'}>{store.cache.status}</Pill>}>
    <p role="status">{store.cache.message}</p>
    <div className="button-row"><button className="ghost" onClick={() => exportStateJson(store.state)}>Export current JSON backup</button><button className="ghost" onClick={store.retrySave}>Retry browser save</button></div>
    <label>Choose a Demand Planning JSON backup<input type="file" accept=".json,application/json" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void inspectBackup(file) }} /></label>
    {backup && <Notice tone="warning"><p>{backupName}: {backup.azureWorkItems?.length ?? 0} Azure work items.</p>{replaced.length > 0 && <p>Values that are not valid: {replacedText(replaced)}.</p>}<p>Restore replaces the current app dataset. Azure DevOps itself is not modified. Export your current data first.</p>{shared.length > 0 && <p><strong>Shared data in this backup that differs:</strong> {shared.join(', ')}. The next <strong>Save to Git</strong> gives it to everyone who uses the shared setup.</p>}<label className="checkbox-label"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />I have backed up current data and want to replace it with this backup.</label><div className="button-row"><button className="primary" disabled={!confirmed} onClick={restore}>Restore this backup</button><button className="ghost" onClick={() => setBackup(null)}>Cancel</button></div></Notice>}
    {restoreMessage && <Notice>{restoreMessage}</Notice>}
  </Panel>
}
