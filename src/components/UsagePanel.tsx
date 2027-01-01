import { useState } from 'react'
import { loadUsage } from '../usageCounts'
import { setUsageEnabled, usageDays, usageRows } from '../usageView'
import { Panel } from './ui'

// NAV-45 My settings → My page usage: on by default, the last 45 days, this browser only.
export function UsagePanel() {
  const [usage, setUsage] = useState(() => loadUsage(localStorage))
  const rows = usageRows(usage)
  const total = rows.reduce((sum, row) => sum + row.count, 0)
  return <Panel className="connection-panel usage-panel" eyebrow="ONLY YOU · THIS BROWSER" title="My page usage" info="Counts the pages you open and keeps the last 45 days. Only you can see it: nothing leaves this browser. Turning it off deletes the counts.">
    <label className="check"><input type="checkbox" checked={usage.enabled} onChange={(event) => setUsage(setUsageEnabled(event.target.checked))} /> Count the pages I open (this browser only)</label>
    {usage.enabled && <>
      <p className="muted">{total ? `${total} opening${total === 1 ? '' : 's'} of ${rows.length} page${rows.length === 1 ? '' : 's'}` : 'Nothing counted yet'} in the last {usageDays} days.</p>
      {rows.length > 0 && <table className="azure-table usage-table"><thead><tr><th scope="col">Page</th><th scope="col">Opened</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}><th scope="row">{row.label}</th><td>{row.count}</td></tr>)}</tbody></table>}
      <div className="button-row"><button type="button" className="ghost" onClick={() => setUsage(setUsageEnabled(true))} disabled={!total}>Start again from zero</button></div>
    </>}
  </Panel>
}
