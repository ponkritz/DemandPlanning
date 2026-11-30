import { useEffect, useRef } from 'react'
import { useCan } from './useCan'
import { checkOwnFeatureTitles } from './timeWritingTitleScan.ts'
import type { AzureWorkspace } from './useAzureWorkspace'

// BKL-54: when the Time Writing page loads, the Time Writing titles of the person's own Features follow their titles
// (BKL-36), also for a Feature renamed directly in Azure DevOps — silently, at most 10 Features per page load and only
// those whose titles look out of line in the loaded data. Needs "Edit the fields of a work item" (work.edit), a PAT and
// live data (not the synthetic sample); renamed items are merged into the data (with an audit entry).
export function useTimeWritingTitleCheck(azure: AzureWorkspace, featureIds: ReadonlySet<number>, absenceEpicId?: number) {
  const can = useCan()
  const allowed = can('work.edit') && Boolean(azure.config && azure.pat.trim()) && !azure.isSample
  const key = [...featureIds].sort((a, b) => a - b).join(',')
  const latest = useRef({ azure, featureIds, absenceEpicId })
  useEffect(() => { latest.current = { azure, featureIds, absenceEpicId } })
  useEffect(() => {
    if (!allowed || !key) return
    const { azure: workspace, featureIds: ids, absenceEpicId: absence } = latest.current
    void checkOwnFeatureTitles({ config: workspace.config!, pat: workspace.pat, items: workspace.items, featureIds: ids, absenceEpicId: absence }).then((renamed) => {
      if (renamed.length) latest.current.azure.applyWorkItems(renamed, 'Time Writing titles', `${renamed.length} Time Writing title${renamed.length === 1 ? '' : 's'} updated to the Feature name when Time Writing loaded (BKL-54): ${renamed.map((item) => `#${item.id}`).join(', ')}.`)
    })
  }, [allowed, key])
}
